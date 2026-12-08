import test from 'node:test';
import assert from 'node:assert/strict';
import scopeMod from './session-scope.js';

function createMemoryStorage(initial = {}) {
    const map = new Map(Object.entries(initial).map(([k, v]) => [k, String(v)]));
    return {
        get length() { return map.size; },
        key(i) { return Array.from(map.keys())[i] ?? null; },
        getItem(k) { return map.has(k) ? map.get(k) : null; },
        setItem(k, v) { map.set(k, String(v)); },
        removeItem(k) { map.delete(k); },
        clear() { map.clear(); }
    };
}

function createFakeDoc() {
    const classes = new Set();
    const props = {};
    return {
        documentElement: {
            dataset: { theme: 'dark' },
            classList: {
                add: (c) => classes.add(c),
                remove: (c) => classes.delete(c),
                contains: (c) => classes.has(c)
            },
            style: {
                setProperty: (k, v) => { props[k] = v; },
                getProperty: (k) => props[k]
            }
        }
    };
}

test('fresh visitor starts with no saved theme, no saved name, and no saved accounts', () => {
    const storage = createMemoryStorage();
    const doc = createFakeDoc();
    const scope = scopeMod.createScopeManager(storage, doc);

    scope.ensureCleanBoot();

    assert.equal(scope.getScopeUid(), 'anon');
    assert.equal(storage.getItem('tv_theme'), null);
    assert.equal(storage.getItem('tv_name'), null);
    assert.equal(storage.getItem('tv_starting_balance'), null);
    assert.equal(storage.getItem('tv_active_account_id'), null);
    assert.equal(storage.getItem('tv_local_accounts'), null);
    assert.equal(doc.documentElement.dataset.theme, 'dark');
});

test('legacy unscoped keys from prior builds are wiped on first clean boot', () => {
    const storage = createMemoryStorage({
        tv_theme: 'light',
        tv_name: 'OldUser',
        tv_starting_balance: '50000',
        tv_active_account_id: 'acc-1',
        tv_local_accounts: '[{"id":"acc-1","name":"Old"}]',
        tv_plan_2026_12_04: 'old plan'
    });
    const doc = createFakeDoc();
    const scope = scopeMod.createScopeManager(storage, doc);

    const wiped = scope.ensureCleanBoot();

    assert.equal(wiped, true);
    assert.equal(storage.getItem('tv_theme'), null);
    assert.equal(storage.getItem('tv_name'), null);
    assert.equal(storage.getItem('tv_active_account_id'), null);
    assert.equal(storage.getItem('tv_local_accounts'), null);
    assert.equal(storage.getItem('tv_plan_2026_12_04'), null);
    assert.equal(doc.documentElement.dataset.theme, 'dark');
});

test('switching from User A to User B gives User B a completely fresh slate and restores User A later', () => {
    const storage = createMemoryStorage();
    const doc = createFakeDoc();
    const scope = scopeMod.createScopeManager(storage, doc);
    scope.ensureCleanBoot();

    // User A signs in and customizes theme, name, and accounts
    scope.syncUser('user-a');
    storage.setItem('tv_theme', 'light');
    storage.setItem('tv_name', 'Alice');
    storage.setItem('tv_active_account_id', 'acc-a');
    scope.applyThemeFromStorage();
    assert.equal(doc.documentElement.dataset.theme, 'light');

    // User B signs in -> must NOT inherit Alice's theme, name, or active account
    const switchToB = scope.syncUser('user-b');
    assert.equal(switchToB.changed, true);
    assert.equal(storage.getItem('tv_theme'), null);
    assert.equal(storage.getItem('tv_name'), null);
    assert.equal(storage.getItem('tv_active_account_id'), null);
    assert.equal(doc.documentElement.dataset.theme, 'dark');

    // User A signs back in -> Alice's theme & name are restored cleanly
    const switchToA = scope.syncUser('user-a');
    assert.equal(switchToA.changed, true);
    assert.equal(storage.getItem('tv_theme'), 'light');
    assert.equal(storage.getItem('tv_name'), 'Alice');
    assert.equal(storage.getItem('tv_active_account_id'), 'acc-a');
    assert.equal(doc.documentElement.dataset.theme, 'light');
});

test('logout clears active session state and restores fresh dark default for next visitor', () => {
    const storage = createMemoryStorage();
    const doc = createFakeDoc();
    const scope = scopeMod.createScopeManager(storage, doc);
    scope.ensureCleanBoot();

    scope.syncUser('user-a');
    storage.setItem('tv_theme', 'light');
    storage.setItem('tv_name', 'Alice');
    storage.setItem('tv_active_account_id', 'acc-a');
    storage.setItem('tv_local_accounts', '[{"id":"acc-a"}]');
    doc.documentElement.classList.add('tv-has-bg');

    scope.handleLogout();

    assert.equal(scope.getScopeUid(), 'anon');
    assert.equal(storage.getItem('tv_theme'), null);
    assert.equal(storage.getItem('tv_name'), null);
    assert.equal(storage.getItem('tv_active_account_id'), null);
    assert.equal(storage.getItem('tv_local_accounts'), null);
    assert.equal(doc.documentElement.dataset.theme, 'dark');
    assert.equal(doc.documentElement.classList.contains('tv-has-bg'), false);
});

test('restores all user keys even when storage.key() order shifts on setItem (real localStorage behavior)', () => {
    const map = new Map();
    const reshufflingStorage = {
        get length() { return map.size; },
        key(i) { return Array.from(map.keys()).sort()[i] ?? null; },
        getItem(k) { return map.has(k) ? map.get(k) : null; },
        setItem(k, v) { map.set(k, String(v)); },
        removeItem(k) { map.delete(k); },
        clear() { map.clear(); }
    };
    const doc = createFakeDoc();
    const scope = scopeMod.createScopeManager(reshufflingStorage, doc);
    scope.ensureCleanBoot();

    scope.syncUser('user-a');
    reshufflingStorage.setItem('tv_theme', 'light');
    reshufflingStorage.setItem('tv_name', 'Alex');
    reshufflingStorage.setItem('tv_starting_balance', '5000');
    reshufflingStorage.setItem('tv_active_account_id', 'local_1');
    reshufflingStorage.setItem('tv_local_accounts', '[{"id":"local_1","name":"Apex"}]');
    reshufflingStorage.setItem('tv_local_store', '{"trades":[{"id":"t1"}]}');

    scope.syncUser('user-b');
    assert.equal(reshufflingStorage.getItem('tv_name'), null);

    scope.syncUser('user-a');
    assert.equal(reshufflingStorage.getItem('tv_theme'), 'light');
    assert.equal(reshufflingStorage.getItem('tv_name'), 'Alex');
    assert.equal(reshufflingStorage.getItem('tv_starting_balance'), '5000');
    assert.equal(reshufflingStorage.getItem('tv_active_account_id'), 'local_1');
    assert.ok(reshufflingStorage.getItem('tv_local_accounts')?.includes('Apex'));
    assert.ok(reshufflingStorage.getItem('tv_local_store')?.includes('t1'));
});

test('logout and prepareFreshAuth clear ephemeral session-only markers so next person gets clean login', () => {
    const storage = createMemoryStorage();
    const doc = createFakeDoc();
    const scope = scopeMod.createScopeManager(storage, doc);
    scope.ensureCleanBoot();

    scope.syncUser('user-a');
    storage.setItem('tv_session_only', '1');
    storage.setItem('tv_theme', 'light');
    scope.handleLogout();
    assert.equal(storage.getItem('tv_session_only'), null);
    assert.equal(scope.getScopeUid(), 'anon');

    scope.syncUser('user-b');
    storage.setItem('tv_session_only', '1');
    scope.prepareFreshAuth();
    assert.equal(storage.getItem('tv_session_only'), null);
    assert.equal(scope.getScopeUid(), 'anon');
});

test('per-account equity high watermarks (tv_eq_high_*) isolate cleanly between users', () => {
    const storage = createMemoryStorage();
    const doc = createFakeDoc();
    const scope = scopeMod.createScopeManager(storage, doc);
    scope.ensureCleanBoot();

    scope.syncUser('user-a');
    storage.setItem('tv_eq_high_acc-1', '12500');

    scope.syncUser('user-b');
    assert.equal(storage.getItem('tv_eq_high_acc-1'), null);

    scope.syncUser('user-a');
    assert.equal(storage.getItem('tv_eq_high_acc-1'), '12500');

    scope.handleLogout();
    assert.equal(storage.getItem('tv_eq_high_acc-1'), null);
});

test('preferred currency and timezone isolate cleanly across users', () => {
    const storage = createMemoryStorage();
    const doc = createFakeDoc();
    const scope = scopeMod.createScopeManager(storage, doc);
    scope.ensureCleanBoot();

    scope.syncUser('user-a');
    storage.setItem('tv_currency', 'EUR');
    storage.setItem('tv_timezone', 'Europe/London');

    scope.syncUser('user-b');
    assert.equal(storage.getItem('tv_currency'), null);
    assert.equal(storage.getItem('tv_timezone'), null);

    scope.syncUser('user-a');
    assert.equal(storage.getItem('tv_currency'), 'EUR');
    assert.equal(storage.getItem('tv_timezone'), 'Europe/London');
});

