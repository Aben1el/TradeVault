import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  createAuthCodeStore,
  isValidSixDigitCode,
  normalizeSixDigitCode
} = require('./auth-code-store.js');

test('createAuthCodeStore generates 6-digit codes, rejects bad secrets, and verifies once atomically', () => {
  let now = 1_700_000_000_000;
  const store = createAuthCodeStore({
    now: () => now,
    generateCode: () => '482915'
  });

  const created = store.createChallenge({
    verifiedEmail: 'Trader@Example.com',
    accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid_payload_token',
    refreshToken: 'refresh_token_123456',
    purpose: 'login'
  });

  assert.equal(created.ok, true);
  assert.equal(created.email, 'trader@example.com');
  assert.equal(created.code, '482915');
  assert.equal(isValidSixDigitCode(created.code), true);
  assert.equal(normalizeSixDigitCode('482-915 '), '482915');

  // Wrong challenge secret is unauthorized
  assert.equal(
    store.verifyChallenge(created.challengeId, 'wrong_secret', '482915').status,
    'unauthorized'
  );

  // Wrong code returns mismatch with attemptsRemaining
  const badAttempt = store.verifyChallenge(created.challengeId, created.challengeSecret, '111111');
  assert.equal(badAttempt.status, 'mismatch');
  assert.equal(badAttempt.attemptsRemaining, 4);

  // Correct code succeeds and atomically consumes challenge
  const ok = store.verifyChallenge(created.challengeId, created.challengeSecret, '482 915');
  assert.equal(ok.status, 'verified');
  assert.equal(ok.access_token, 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid_payload_token');
  assert.equal(ok.refresh_token, 'refresh_token_123456');

  // Replay attempt fails because entry was deleted
  assert.equal(
    store.verifyChallenge(created.challengeId, created.challengeSecret, '482915').status,
    'expired'
  );
  assert.equal(store.size(), 0);
});

test('createAuthCodeStore locks and deletes challenge after 5 wrong guesses', () => {
  let now = 1_700_000_000_000;
  const store = createAuthCodeStore({
    now: () => now,
    generateCode: () => '903412'
  });

  const created = store.createChallenge({
    verifiedEmail: 'user@example.com',
    accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.token_for_lockout',
    refreshToken: 'refresh_lockout_123'
  });

  for (let i = 1; i <= 4; i++) {
    const r = store.verifyChallenge(created.challengeId, created.challengeSecret, '000000');
    assert.equal(r.status, 'mismatch');
    assert.equal(r.attemptsRemaining, 5 - i);
  }

  const fifth = store.verifyChallenge(created.challengeId, created.challengeSecret, '000000');
  assert.equal(fifth.status, 'locked');
  assert.equal(store.size(), 0);

  // Even the real code now fails because challenge was purged
  assert.equal(
    store.verifyChallenge(created.challengeId, created.challengeSecret, '903412').status,
    'expired'
  );
});

test('createAuthCodeStore enforces resend cooldown, invalidates old code on resend, and honors TTL', () => {
  let now = 1_700_000_000_000;
  let seq = 0;
  const codes = ['123456', '654321'];
  const store = createAuthCodeStore({
    now: () => now,
    ttlMs: 10 * 60 * 1000,
    resendCooldownMs: 45 * 1000,
    generateCode: () => codes[seq++] || '999999'
  });

  const created = store.createChallenge({
    verifiedEmail: 'trader@example.com',
    accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.token_for_resend',
    refreshToken: 'refresh_resend_123'
  });
  assert.equal(created.code, '123456');

  // Immediate resend hits cooldown
  const tooSoon = store.rotateCodeForResend(created.challengeId, created.challengeSecret);
  assert.equal(tooSoon.ok, false);
  assert.equal(tooSoon.status, 'cooldown');
  assert.equal(tooSoon.retryAfterSec, 45);

  // After 46 seconds, resend succeeds and rotates code
  now += 46_000;
  const rotated = store.rotateCodeForResend(created.challengeId, created.challengeSecret);
  assert.equal(rotated.ok, true);
  assert.equal(rotated.code, '654321');

  // Old code no longer works
  assert.equal(
    store.verifyChallenge(created.challengeId, created.challengeSecret, '123456').status,
    'mismatch'
  );

  // Advance past 10-minute TTL -> expires
  now += 10 * 60 * 1000 + 1;
  assert.equal(
    store.verifyChallenge(created.challengeId, created.challengeSecret, '654321').status,
    'expired'
  );
});

test('createAuthCodeStore rollbackResend preserves prior code and avoids cooldown lock on send failure', () => {
  let now = 1_700_000_000_000;
  let seq = 0;
  const codes = ['111222', '333444', '555666'];
  const store = createAuthCodeStore({
    now: () => now,
    resendCooldownMs: 45 * 1000,
    generateCode: () => codes[seq++] || '999999'
  });

  const created = store.createChallenge({
    verifiedEmail: 'trader@example.com',
    accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.token_rollback',
    refreshToken: 'refresh_rollback_123'
  });

  now += 46_000;
  const rotated = store.rotateCodeForResend(created.challengeId, created.challengeSecret);
  assert.equal(rotated.ok, true);
  assert.equal(rotated.code, '333444');

  // Simulate mailer failure -> roll back
  assert.equal(store.rollbackResend(created.challengeId, rotated.rollbackSnapshot), true);

  // User can retry immediately without hitting 45s cooldown lock
  const retry = store.rotateCodeForResend(created.challengeId, created.challengeSecret);
  assert.equal(retry.ok, true);
  assert.equal(retry.code, '555666');

  // And rolling back before verifying keeps old code valid if user cancels resend
  assert.equal(store.rollbackResend(created.challengeId, retry.rollbackSnapshot), true);
  const verified = store.verifyChallenge(created.challengeId, created.challengeSecret, '111222');
  assert.equal(verified.status, 'verified');
});

