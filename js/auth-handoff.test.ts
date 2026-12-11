import test from 'node:test';
import assert from 'node:assert/strict';
import handoffMod from './auth-handoff.js';

const { createAuthHandoffStore } = handoffMod;

test('auth handoff creates pending challenge, completes on verified email, and consumes tokens once', () => {
    let now = 1_000_000;
    const store = createAuthHandoffStore({ now: () => now });

    const created = store.createChallenge('  Trader@Example.COM ');
    assert.ok(created && created.challengeId.length === 32);
    assert.ok(created && created.pollSecret.length === 64);

    // Wrong secret is rejected
    assert.equal(store.pollChallenge(created.challengeId, 'wrong-secret').status, 'unauthorized');

    // Valid secret while pending
    assert.equal(store.pollChallenge(created.challengeId, created.pollSecret).status, 'pending');

    // Mismatched verified email cannot complete another user's challenge
    const badComplete = store.completeChallenge({
        challengeId: created.challengeId,
        verifiedEmail: 'other@example.com',
        accessToken: 'a'.repeat(40),
        refreshToken: 'refresh-token-123'
    });
    assert.equal(badComplete.matched, false);

    // Matching verified email completes the challenge
    const okComplete = store.completeChallenge({
        challengeId: created.challengeId,
        verifiedEmail: 'trader@example.com',
        accessToken: 'jwt-access-token-1234567890',
        refreshToken: 'refresh-token-123'
    });
    assert.equal(okComplete.matched, true);

    // First valid poll returns tokens and atomically deletes entry
    const polled = store.pollChallenge(created.challengeId, created.pollSecret);
    assert.equal(polled.status, 'confirmed');
    assert.equal(polled.access_token, 'jwt-access-token-1234567890');
    assert.equal(polled.refresh_token, 'refresh-token-123');

    // Second poll cannot replay tokens
    assert.equal(store.pollChallenge(created.challengeId, created.pollSecret).status, 'expired');
});

test('auth handoff falls back to matching latest pending challenge by verified email when query param is omitted', () => {
    let now = 2_000_000;
    const store = createAuthHandoffStore({ now: () => now });
    const first = store.createChallenge('user@example.com');
    now += 1000;
    const second = store.createChallenge('user@example.com');
    assert.ok(first && second);

    const res = store.completeChallenge({
        verifiedEmail: 'USER@example.com',
        accessToken: 'jwt-verified-token-abcdefghij',
        refreshToken: 'refresh-xyz-999'
    });
    assert.equal(res.matched, true);
    assert.equal(res.challengeId, second.challengeId);

    const polled = store.pollChallenge(second.challengeId, second.pollSecret);
    assert.equal(polled.status, 'confirmed');
    assert.equal(polled.access_token, 'jwt-verified-token-abcdefghij');
});

test('auth handoff expires challenges cleanly after TTL', () => {
    let now = 3_000_000;
    const store = createAuthHandoffStore({ now: () => now, challengeTtlMs: 5000 });
    const created = store.createChallenge('user@example.com');
    assert.ok(created);

    now += 6000;
    assert.equal(store.pollChallenge(created.challengeId, created.pollSecret).status, 'expired');
});
