import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import authLogic from './auth-logic.js';

const {
    sanitizeNextTarget,
    normalizeEmail,
    isValidEmail,
    isValidPassword,
    normalizeOtpCode,
    isValidOtpCode,
    isDuplicateSignupUser,
    isOAuthCallbackUrl,
    buildOAuthRedirectUrl,
    getResendRemainingSeconds,
    mapAuthErrorMessage,
    bytesToHex,
    generateRawNonce,
    sha256Hex,
    isEmbeddedWindow
} = authLogic;

test('sanitizeNextTarget allows only safe internal destinations and blocks open redirects', () => {
    assert.equal(sanitizeNextTarget('profile.html'), 'profile.html');
    assert.equal(sanitizeNextTarget('index.html'), 'index.html');
    assert.equal(sanitizeNextTarget('index.html#dashboard'), 'index.html#dashboard');
    assert.equal(sanitizeNextTarget('index.html#journal'), 'index.html#journal');
    assert.equal(sanitizeNextTarget('https://evil.example/phish'), 'index.html#dashboard');
    assert.equal(sanitizeNextTarget('//evil.example'), 'index.html#dashboard');
    assert.equal(sanitizeNextTarget('javascript:alert(1)'), 'index.html#dashboard');
    assert.equal(sanitizeNextTarget(''), 'index.html#dashboard');
});

test('normalizeEmail, isValidEmail, and isValidPassword validate auth inputs', () => {
    assert.equal(normalizeEmail('  User@Example.COM '), 'user@example.com');
    assert.equal(isValidEmail('trader@domain.co'), true);
    assert.equal(isValidEmail('bad-email'), false);
    assert.equal(isValidEmail('a@b'), false);

    assert.equal(isValidPassword('Secret12'), true);
    assert.equal(isValidPassword('short1'), false);
    assert.equal(isValidPassword('longwithoutnum'), false);
});

test('normalizeOtpCode and isValidOtpCode accept 6 to 8 char codes and reject malformed codes', () => {
    assert.equal(normalizeOtpCode(' 123-456 '), '123456');
    assert.equal(isValidOtpCode('123456'), true);
    assert.equal(isValidOtpCode('123 456'), true);
    assert.equal(isValidOtpCode('12345678'), true);
    assert.equal(isValidOtpCode('12345'), false);
    assert.equal(isValidOtpCode('123456789'), false);
    assert.equal(isValidOtpCode('12$456'), false);
});

test('isDuplicateSignupUser detects Supabase empty-identities duplicate response', () => {
    assert.equal(isDuplicateSignupUser({ id: 'u1', identities: [] }), true);
    assert.equal(isDuplicateSignupUser({ id: 'u1', identities: [{ id: 'i1' }] }), false);
    assert.equal(isDuplicateSignupUser(null), false);
});

test('buildOAuthRedirectUrl and isOAuthCallbackUrl handle Google OAuth redirect & callback detection', () => {
    assert.equal(
        buildOAuthRedirectUrl('https://tradevault.app/', '/auth.html'),
        'https://tradevault.app/auth.html'
    );
    assert.equal(
        buildOAuthRedirectUrl('https://tradevault.app', 'auth.html'),
        'https://tradevault.app/auth.html'
    );

    assert.equal(isOAuthCallbackUrl('?code=abc-123', ''), true);
    assert.equal(isOAuthCallbackUrl('', '#access_token=xyz&token_type=bearer'), true);
    assert.equal(isOAuthCallbackUrl('?next=profile.html', ''), false);
});

test('getResendRemainingSeconds computes cooldown countdown accurately', () => {
    assert.equal(getResendRemainingSeconds(0, 50000, 60), 0);
    assert.equal(getResendRemainingSeconds(10000, 35000, 60), 35);
    assert.equal(getResendRemainingSeconds(10000, 75000, 60), 0);
});

test('mapAuthErrorMessage translates Supabase provider, OTP, and rate-limit errors cleanly', () => {
    assert.match(mapAuthErrorMessage({ message: 'Unsupported provider: provider is not enabled' }), /Google sign-in is not enabled/i);
    assert.match(mapAuthErrorMessage({ message: 'Token has expired or is invalid' }), /invalid or expired/i);
    assert.match(mapAuthErrorMessage({ message: 'For security purposes, you can only request this after 45 seconds' }), /wait a moment/i);
    assert.match(mapAuthErrorMessage({ message: 'Invalid login credentials' }), /Incorrect email or password/i);
});

test('isEmbeddedWindow detects iframes and cross-origin top access safely', () => {
    const selfWin: Record<string, unknown> = {};
    selfWin.self = selfWin;
    selfWin.top = selfWin;
    assert.equal(isEmbeddedWindow(selfWin), false);

    const iframeWin = { self: { id: 1 }, top: { id: 2 } };
    assert.equal(isEmbeddedWindow(iframeWin), true);

    const crossOriginWin = {
        get self() { return this; },
        get top() { throw new Error('Blocked cross-origin frame access'); }
    };
    assert.equal(isEmbeddedWindow(crossOriginWin), true);
});

test('generateRawNonce, bytesToHex, and sha256Hex produce valid SHA-256 hex nonces', async () => {
    assert.equal(bytesToHex(new Uint8Array([0, 15, 255])), '000fff');
    const raw = generateRawNonce();
    assert.ok(typeof raw === 'string' && raw.length >= 16);
    const digest = await sha256Hex('test-nonce-123');
    const expected = createHash('sha256').update('test-nonce-123').digest('hex');
    assert.equal(digest, expected);
    assert.match(mapAuthErrorMessage(new Error('Passed nonce and nonce in id_token')), /security check failed/i);
});

test('getOtpPromptCopy and resolveOtpVerifyTypes differentiate login confirmation vs signup verification', () => {
    const loginCopy = authLogic.getOtpPromptCopy('login');
    assert.match(loginCopy.title, /confirm it/i);
    assert.equal(loginCopy.submitLabel, 'Verify & Log In');
    assert.match(loginCopy.backLabel, /Back to Log In/i);

    const signupCopy = authLogic.getOtpPromptCopy('signup');
    assert.equal(signupCopy.title, 'Verify your email');
    assert.equal(signupCopy.submitLabel, 'Verify & Continue');

    assert.deepEqual(authLogic.resolveOtpVerifyTypes('email'), ['email', 'magiclink', 'signup']);
    assert.deepEqual(authLogic.resolveOtpVerifyTypes('signup'), ['signup', 'email']);

    assert.equal(authLogic.isMatchingConfirmedSession({ user: { email: 'Trader@Example.com' } }, 'trader@example.com'), true);
    assert.equal(authLogic.isMatchingConfirmedSession({ user: { email: 'other@example.com' } }, 'trader@example.com'), false);
    assert.equal(authLogic.isMatchingConfirmedSession(null, 'trader@example.com'), false);
});

test('shouldUseClientOtpFallback falls back on static-host 405/404/HTML/network errors without bypassing real JSON 400/401/429 errors', () => {
    assert.equal(authLogic.shouldUseClientOtpFallback({ ok: true }), false);
    assert.equal(authLogic.shouldUseClientOtpFallback({ ok: false, httpStatus: 405, hasJsonBody: false, networkError: false }), true);
    assert.equal(authLogic.shouldUseClientOtpFallback({ ok: false, httpStatus: 404, hasJsonBody: false, networkError: false }), true);
    assert.equal(authLogic.shouldUseClientOtpFallback({ ok: false, httpStatus: 501, hasJsonBody: false, networkError: false }), true);
    assert.equal(authLogic.shouldUseClientOtpFallback({ ok: false, httpStatus: 502, hasJsonBody: false, networkError: false }), true);
    assert.equal(authLogic.shouldUseClientOtpFallback({ ok: false, httpStatus: 200, hasJsonBody: false, networkError: false }), true);
    assert.equal(authLogic.shouldUseClientOtpFallback({ ok: false, httpStatus: 0, hasJsonBody: false, networkError: true }), true);

    assert.equal(authLogic.shouldUseClientOtpFallback({ ok: false, httpStatus: 401, hasJsonBody: true, networkError: false }), false);
    assert.equal(authLogic.shouldUseClientOtpFallback({ ok: false, httpStatus: 400, hasJsonBody: true, networkError: false }), false);
    assert.equal(authLogic.shouldUseClientOtpFallback({ ok: false, httpStatus: 429, hasJsonBody: true, networkError: false }), false);
});

