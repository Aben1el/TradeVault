import test from 'node:test';
import assert from 'node:assert/strict';
import paymentLogic from './payment-logic.js';

const {
    isPrivilegedEmail,
    normalizePlan,
    isPaidPlan,
    shouldGateJournalAccess,
    parsePriceEtb,
    formatEtbPrice,
    isValidTxRef,
    buildTxRef,
    txRefMatchesUser,
    validateGatewayBaseUrl,
    validateCheckoutUrl,
    extractCheckoutUrl,
    parseGatewayVerifyStatus,
    splitDisplayName
} = paymentLogic;

test('plan normalization, privileged email allowlist, and journal gating enforce auth and access', () => {
    assert.equal(normalizePlan('FREE'), 'free');
    assert.equal(normalizePlan('pro'), 'pro');
    assert.equal(normalizePlan('owner'), 'owner');
    assert.equal(normalizePlan('paid'), 'pro');

    assert.equal(isPaidPlan('free'), false);
    assert.equal(isPaidPlan('pro'), true);
    assert.equal(isPaidPlan('owner'), true);

    assert.equal(isPrivilegedEmail('ABENIELLLLL@gmail.com'), true);
    assert.equal(isPrivilegedEmail('  abenielllll@gmail.com  '), true);
    assert.equal(isPrivilegedEmail('other@gmail.com'), false);
    assert.equal(isPrivilegedEmail(''), false);

    assert.deepEqual(
        shouldGateJournalAccess({ isAuthenticated: false, plan: 'pro', serverEntitled: true, email: 'abenielllll@gmail.com' }),
        { allowed: false, reason: 'unauthenticated' }
    );
    assert.deepEqual(
        shouldGateJournalAccess({ isAuthenticated: true, plan: 'free', serverEntitled: false, email: 'abenielllll@gmail.com' }),
        { allowed: true, reason: 'granted' }
    );
    assert.deepEqual(
        shouldGateJournalAccess({ isAuthenticated: true, plan: 'free', serverEntitled: false, email: 'other@gmail.com' }),
        { allowed: false, reason: 'payment_required' }
    );
    assert.deepEqual(
        shouldGateJournalAccess({ isAuthenticated: true, plan: 'pro', serverEntitled: false }),
        { allowed: true, reason: 'granted' }
    );
    assert.deepEqual(
        shouldGateJournalAccess({ isAuthenticated: true, plan: 'free', serverEntitled: true }),
        { allowed: true, reason: 'granted' }
    );
});

test('tx_ref generation binds deterministically to user and passes validation', () => {
    const uid = 'a9c4b211-8899-4d33-9900-112233445566';
    const ref = buildTxRef(uid, 1734300000000, 'abcdef123456');
    assert.equal(isValidTxRef(ref), true);
    assert.equal(txRefMatchesUser(ref, uid), true);
    assert.equal(txRefMatchesUser(ref, 'ffffffff-0000-0000-0000-000000000000'), false);
    assert.equal(isValidTxRef('../bad'), false);
    assert.equal(isValidTxRef('short'), false);
});

test('SSRF and checkout URL validators reject non-HTTPS and private targets', () => {
    assert.equal(validateGatewayBaseUrl(''), 'https://birrgate.onrender.com/api/v1');
    assert.equal(validateGatewayBaseUrl('https://api.birrgate.com/v1/'), 'https://api.birrgate.com/v1');
    assert.equal(validateGatewayBaseUrl('http://api.chapa.co/v1'), '');
    assert.equal(validateGatewayBaseUrl('https://127.0.0.1/v1'), '');
    assert.equal(validateGatewayBaseUrl('https://169.254.169.254/latest'), '');
    assert.equal(validateGatewayBaseUrl('https://localhost:3000/api'), '');
    assert.equal(validateGatewayBaseUrl('https://10.0.0.5/api'), '');
    assert.equal(validateGatewayBaseUrl('https://user:pass@api.chapa.co/v1'), '');

    assert.equal(validateCheckoutUrl('https://checkout.chapa.co/checkout/payment/abc'), 'https://checkout.chapa.co/checkout/payment/abc');
    assert.equal(validateCheckoutUrl('javascript:alert(1)'), '');
    assert.equal(validateCheckoutUrl('http://checkout.chapa.co/pay'), '');
    assert.equal(validateCheckoutUrl('https://192.168.1.10/pay'), '');

    assert.equal(
        extractCheckoutUrl({ status: 'success', data: { checkout_url: 'https://birrgate.onrender.com/pay/chk_123' } }),
        'https://birrgate.onrender.com/pay/chk_123'
    );
    assert.equal(
        extractCheckoutUrl({ status: 'success', data: { checkout_url: '/pay/chk_456' } }, 'https://birrgate.onrender.com/api/v1'),
        'https://birrgate.onrender.com/pay/chk_456'
    );
    assert.equal(
        extractCheckoutUrl({ status: 'success', data: { checkout_url: '//evil.example/pay' } }),
        ''
    );
    assert.equal(
        extractCheckoutUrl({ status: 'success', data: { checkout_url: 'javascript:alert(1)' } }),
        ''
    );
});

test('parseGatewayVerifyStatus enforces completed status, currency, tx_ref, and minimum amount', () => {
    const ok = parseGatewayVerifyStatus(
        { status: 'success', data: { status: 'success', tx_ref: 'tvj-a9c4b211-abc', amount: 3, currency: 'ETB' } },
        3,
        'ETB',
        'tvj-a9c4b211-abc'
    );
    assert.equal(ok.verified, true);
    assert.equal(ok.amount, 3);

    const pending = parseGatewayVerifyStatus(
        { status: 'success', data: { status: 'pending', tx_ref: 'tvj-a9c4b211-abc', amount: 3, currency: 'ETB' } },
        3,
        'ETB',
        'tvj-a9c4b211-abc'
    );
    assert.equal(pending.verified, false);

    const underpaid = parseGatewayVerifyStatus(
        { status: 'success', data: { status: 'success', tx_ref: 'tvj-a9c4b211-abc', amount: 1, currency: 'ETB' } },
        3,
        'ETB',
        'tvj-a9c4b211-abc'
    );
    assert.equal(underpaid.verified, false);
    assert.equal(underpaid.status, 'underpaid');

    const wrongCurrency = parseGatewayVerifyStatus(
        { status: 'success', data: { status: 'success', tx_ref: 'tvj-a9c4b211-abc', amount: 3, currency: 'USD' } },
        3,
        'ETB',
        'tvj-a9c4b211-abc'
    );
    assert.equal(wrongCurrency.verified, false);

    const wrongRef = parseGatewayVerifyStatus(
        { status: 'success', data: { status: 'success', tx_ref: 'other-ref', amount: 3, currency: 'ETB' } },
        3,
        'ETB',
        'tvj-a9c4b211-abc'
    );
    assert.equal(wrongRef.verified, false);
});

test('price parsing and name splitting produce safe defaults', () => {
    assert.equal(parsePriceEtb('150'), 150);
    assert.equal(parsePriceEtb('-5', 3), 3);
    assert.equal(formatEtbPrice(3), '3 ETB');
    assert.deepEqual(splitDisplayName({ full_name: 'Abeniel Tesfaye', email: 'a@b.com' }, {}), {
        email: 'a@b.com',
        firstName: 'Abeniel',
        lastName: 'Tesfaye'
    });
});
