import test from 'node:test';
import assert from 'node:assert/strict';
import profileLogic from './profile-logic.js';

const {
    normalizeUsername,
    isValidTimezone,
    formatTimezoneClock,
    checkPasswordRules,
    validateProfileForm,
    isProfileDirty,
    extractUnsupportedColumn
} = profileLogic;

test('normalizeUsername strips @, outer spaces, and inner whitespace', () => {
    assert.equal(normalizeUsername('  @Aben1el  '), 'Aben1el');
    assert.equal(normalizeUsername('trader 01'), 'trader01');
});

test('validateProfileForm validates username, currency, timezone, primary markets, and password confirmation', () => {
    const ok = validateProfileForm({
        fullName: 'Abeniel',
        username: '@Aben1el',
        timezone: 'America/New_York',
        currency: 'eur',
        primaryMarkets: 'XAUUSD, EURUSD',
        password: '',
        confirmPassword: ''
    });
    assert.equal(ok.valid, true);
    assert.equal(ok.clean.username, 'Aben1el');
    assert.equal(ok.clean.currency, 'EUR');
    assert.equal(ok.clean.primaryMarkets, 'XAUUSD, EURUSD');

    const badUser = validateProfileForm({ username: 'a', timezone: 'UTC', currency: 'USD' });
    assert.equal(badUser.valid, false);
    assert.ok(badUser.errors.username);

    const badChar = validateProfileForm({ username: 'bad!name', timezone: 'UTC', currency: 'USD' });
    assert.equal(badChar.valid, false);
    assert.ok(badChar.errors.username);

    const badPw = validateProfileForm({
        username: 'Aben1el',
        timezone: 'UTC',
        currency: 'USD',
        password: 'short',
        confirmPassword: 'short'
    });
    assert.equal(badPw.valid, false);
    assert.ok(badPw.errors.password);

    const mismatchPw = validateProfileForm({
        username: 'Aben1el',
        timezone: 'UTC',
        currency: 'USD',
        password: 'Password123',
        confirmPassword: 'Password456'
    });
    assert.equal(mismatchPw.valid, false);
    assert.ok(mismatchPw.errors.confirmPassword);

    const goodPw = validateProfileForm({
        username: 'Aben1el',
        timezone: 'UTC',
        currency: 'USD',
        password: 'Password123',
        confirmPassword: 'Password123'
    });
    assert.equal(goodPw.valid, true);
});

test('checkPasswordRules evaluates length, digit, and match checks', () => {
    assert.equal(checkPasswordRules('', '').active, false);
    assert.deepEqual(checkPasswordRules('abc', 'abc'), {
        active: true,
        minLength: false,
        hasNumber: false,
        matches: true,
        valid: false
    });
    assert.deepEqual(checkPasswordRules('Trader2026', 'Trader2026'), {
        active: true,
        minLength: true,
        hasNumber: true,
        matches: true,
        valid: true
    });
});

test('isValidTimezone and formatTimezoneClock handle valid and invalid zones', () => {
    assert.equal(isValidTimezone('UTC'), true);
    assert.equal(isValidTimezone('America/New_York'), true);
    assert.equal(isValidTimezone('Mars/Olympus'), false);
    const clk = formatTimezoneClock('UTC', new Date('2026-12-07T14:30:00Z'));
    assert.match(clk, /2:30\s*PM/i);
});

test('isProfileDirty detects edits and password changes accurately', () => {
    const base = {
        fullName: 'Abeniel',
        username: 'Aben1el',
        timezone: 'UTC',
        currency: 'USD',
        primaryMarkets: ''
    };
    assert.equal(isProfileDirty(base, { ...base, password: '', confirmPassword: '' }), false);
    assert.equal(isProfileDirty(base, { ...base, primaryMarkets: 'XAUUSD', password: '', confirmPassword: '' }), true);
    assert.equal(isProfileDirty(base, { ...base, password: 'x', confirmPassword: '' }), true);
});

test('extractUnsupportedColumn detects missing profile schema columns cleanly', () => {
    assert.equal(
        extractUnsupportedColumn({ message: "Could not find the 'primary_markets' column of 'profiles' in the schema cache" }),
        'primary_markets'
    );
    assert.equal(extractUnsupportedColumn({ message: 'duplicate key value violates unique constraint' }), null);
});
