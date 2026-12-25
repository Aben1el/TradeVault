import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import storeMod from './payment-store.js';

const { createPaymentStore, verifyWebhookHmac, hashAccessCode } = storeMod;

test('payment store persists verified entitlements and enforces transaction ownership', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tv-pay-test-'));
    const storeFile = path.join(tmpDir, 'payments.json');
    try {
        let now = 1_000_000;
        const store = createPaymentStore({ filePath: storeFile, now: () => now });

        store.recordPending({
            txRef: 'tvj-user1111-1000-aaaa',
            userId: 'user-1',
            email: 'user1@example.com',
            amount: 3,
            currency: 'ETB',
            checkoutUrl: 'https://checkout.chapa.co/test'
        });

        assert.equal(store.verifyOwnership('tvj-user1111-1000-aaaa', 'user-1').ok, true);
        assert.equal(store.verifyOwnership('tvj-user1111-1000-aaaa', 'user-2').ok, false);
        assert.equal(store.getEntitlement('user-1'), null);

        store.grantEntitlement({
            userId: 'user-1',
            email: 'user1@example.com',
            plan: 'pro',
            txRef: 'tvj-user1111-1000-aaaa',
            amount: 3,
            currency: 'ETB'
        });

        assert.equal(store.getPending('tvj-user1111-1000-aaaa'), null);
        assert.equal(store.getEntitlement('user-1')?.plan, 'pro');

        // Reload from disk to verify persistence across restarts
        const reloaded = createPaymentStore({ filePath: storeFile, now: () => now });
        assert.equal(reloaded.getEntitlement('user-1')?.txRef, 'tvj-user1111-1000-aaaa');
        assert.equal(reloaded.verifyOwnership('tvj-user1111-1000-aaaa', 'user-2').ok, false);
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('payment store redeems single-use hashed access codes and prevents reuse across reload', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tv-code-test-'));
    const storeFile = path.join(tmpDir, 'payments.json');
    try {
        const sampleCode = 'TV-PRO-TEST-CODE-1234';
        const sampleHash = hashAccessCode(sampleCode);
        const store = createPaymentStore({
            filePath: storeFile,
            allowedCodeHashes: [sampleHash]
        });

        assert.equal(store.redeemAccessCode({ code: 'TV-PRO-WRONG-CODE', userId: 'u1', email: 'u1@example.com' }).status, 'invalid');

        const first = store.redeemAccessCode({
            code: '  tv-pro-test-code-1234 ',
            userId: 'u1',
            email: 'u1@example.com'
        });
        assert.equal(first.ok, true);
        assert.equal(store.getEntitlement('u1')?.plan, 'pro');

        const second = store.redeemAccessCode({
            code: sampleCode,
            userId: 'u2',
            email: 'u2@example.com'
        });
        assert.equal(second.ok, false);
        assert.equal(second.status, 'already_used');

        const reloaded = createPaymentStore({
            filePath: storeFile,
            allowedCodeHashes: [sampleHash]
        });
        assert.equal(reloaded.getEntitlement('u1')?.plan, 'pro');
        assert.equal(reloaded.redeemAccessCode({ code: sampleCode, userId: 'u3', email: 'u3@example.com' }).status, 'already_used');
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('verifyWebhookHmac validates SHA-256 HMAC signatures safely', () => {
    const secret = 'test-webhook-secret';
    const rawBody = Buffer.from('{"tx_ref":"tvj-abc","status":"success"}', 'utf8');
    const validSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

    assert.equal(verifyWebhookHmac(rawBody, validSig, secret), true);
    assert.equal(verifyWebhookHmac(rawBody, '0'.repeat(64), secret), false);
    assert.equal(verifyWebhookHmac(rawBody, 'short', secret), false);
    assert.equal(verifyWebhookHmac(rawBody, validSig, ''), false);
});

test('payment store enforces subscription duration expiration and renewal extension', () => {
    let now = 10_000_000;
    const store = createPaymentStore({ now: () => now });
    const dayMs = 24 * 60 * 60 * 1000;

    store.grantEntitlement({
        userId: 'sub-user',
        email: 'sub@example.com',
        plan: 'pro',
        billingCycle: 'quarterly',
        durationDays: 90,
        txRef: 'tvj-sub-90d',
        amount: 2.55,
        currency: 'ETB'
    });

    assert.equal(store.isEntitlementActive('sub-user'), true);
    now += 89 * dayMs;
    assert.equal(store.isEntitlementActive('sub-user'), true);
    now += 2 * dayMs;
    assert.equal(store.isEntitlementActive('sub-user'), false);

    // Renew with 1-year plan starts fresh from current now since old expired
    store.grantEntitlement({
        userId: 'sub-user',
        email: 'sub@example.com',
        plan: 'pro',
        billingCycle: 'yearly',
        durationDays: 365,
        txRef: 'tvj-sub-1y',
        amount: 8.4,
        currency: 'ETB'
    });
    assert.equal(store.isEntitlementActive('sub-user'), true);
    assert.equal(store.getEntitlement('sub-user')?.billingCycle, 'yearly');
    assert.equal(store.getEntitlement('sub-user')?.expiresAt, now + 365 * dayMs);

    assert.equal(store.claimSubscriptionEmailDispatch('sub-user', 'tvj-sub-1y'), true);
    assert.equal(store.claimSubscriptionEmailDispatch('sub-user', 'tvj-sub-1y'), false);
    assert.equal(store.clearSubscriptionEmailDispatch('sub-user', 'tvj-sub-1y'), true);
    assert.equal(store.claimSubscriptionEmailDispatch('sub-user', 'tvj-sub-1y'), true);
    assert.equal(store.claimSubscriptionEmailDispatch('sub-user', 'tvj-sub-renew-2'), true);
});

test('payment store blocks txRef replay stacking and cross-account reuse even after renewal and reload', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tv-replay-test-'));
    const storeFile = path.join(tmpDir, 'payments.json');
    try {
        const dayMs = 24 * 60 * 60 * 1000;
        let now = 50_000_000;
        const store = createPaymentStore({ filePath: storeFile, now: () => now });

        const firstGrant = store.grantEntitlement({
            userId: 'alice',
            email: 'alice@example.com',
            plan: 'pro',
            billingCycle: 'monthly',
            durationDays: 30,
            txRef: 'tvj-alice-tx1',
            amount: 500,
            currency: 'ETB'
        });
        const initialExpiry = firstGrant.expiresAt;
        assert.equal(initialExpiry, now + 30 * dayMs);

        // Replaying the same txRef must NOT extend expiry (zero stacking)
        const replaySameUser = store.grantEntitlement({
            userId: 'alice',
            email: 'alice@example.com',
            plan: 'pro',
            billingCycle: 'monthly',
            durationDays: 30,
            txRef: 'tvj-alice-tx1',
            amount: 500,
            currency: 'ETB'
        });
        assert.equal(replaySameUser.expiresAt, initialExpiry);

        // Another user must NOT be able to claim alice's consumed txRef
        assert.equal(store.verifyOwnership('tvj-alice-tx1', 'mallory').ok, false);
        assert.equal(store.grantEntitlement({
            userId: 'mallory',
            email: 'mallory@example.com',
            plan: 'pro',
            billingCycle: 'monthly',
            durationDays: 30,
            txRef: 'tvj-alice-tx1',
            amount: 500,
            currency: 'ETB'
        }), null);

        // Even after alice renews with a newer txRef2, old txRef1 remains consumed & locked
        now += 31 * dayMs;
        store.grantEntitlement({
            userId: 'alice',
            email: 'alice@example.com',
            plan: 'pro',
            billingCycle: 'monthly',
            durationDays: 30,
            txRef: 'tvj-alice-tx2',
            amount: 500,
            currency: 'ETB'
        });
        const reloaded = createPaymentStore({ filePath: storeFile, now: () => now });
        assert.equal(reloaded.verifyOwnership('tvj-alice-tx1', 'mallory').ok, false);
        assert.equal(reloaded.verifyOwnership('tvj-alice-tx1', 'alice').alreadyConsumed, true);
        assert.equal(reloaded.getConsumedTxRef('tvj-alice-tx1')?.userId, 'alice');
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});
