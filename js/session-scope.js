// ============ TradeVault Per-User & Per-Account Storage Isolation ============
(function (root) {
    const SCOPED_KEYS = [
        'tv_theme',
        'tv_palette',
        'tv_name',
        'tv_starting_balance',
        'tv_active_account_id',
        'tv_local_accounts',
        'tv_local_store',
        'tv_plan',
        'tv_plan_chosen',
        'tv_ach',
        'tv_onb_dismissed',
        'tv_eq_high',
        'tv_weekly_reviews',
        'tv_sb_collapsed',
        'tv_trading_plan',
        'tv_chapa_tx',
        'tv_bg_tx',
        'tv_currency',
        'tv_timezone',
        'tv_profile_meta'
    ];
    const SCOPED_PREFIXES = ['tv_plan_', 'tv_notif_', 'tv_eq_high_'];
    const ARCHIVE_PREFIX = 'tv_u:';
    const SCOPE_UID_KEY = 'tv_scope_uid';
    const MIGRATION_KEY = 'tv_scope_v2';

    function isScopedKey(k) {
        if (SCOPED_KEYS.includes(k)) return true;
        return SCOPED_PREFIXES.some(p => k.startsWith(p));
    }

    function listActiveScopedKeys(storage) {
        const out = [];
        for (let i = 0; i < storage.length; i++) {
            const k = storage.key(i);
            if (k && isScopedKey(k)) out.push(k);
        }
        return out;
    }

    function archiveUserState(storage, uid) {
        if (!uid || uid === 'anon') return;
        const prefix = ARCHIVE_PREFIX + uid + ':';
        // Remove previous archive for this uid first
        const toRemove = [];
        for (let i = 0; i < storage.length; i++) {
            const k = storage.key(i);
            if (k && k.startsWith(prefix)) toRemove.push(k);
        }
        toRemove.forEach(k => storage.removeItem(k));

        listActiveScopedKeys(storage).forEach(k => {
            const val = storage.getItem(k);
            if (val !== null) storage.setItem(prefix + k, val);
        });
    }

    function clearActiveState(storage) {
        listActiveScopedKeys(storage).forEach(k => storage.removeItem(k));
    }

    function restoreUserState(storage, uid) {
        if (!uid || uid === 'anon') return;
        const prefix = ARCHIVE_PREFIX + uid + ':';
        const archivedKeys = [];
        for (let i = 0; i < storage.length; i++) {
            const k = storage.key(i);
            if (k && k.startsWith(prefix)) archivedKeys.push(k);
        }
        archivedKeys.forEach(k => {
            const origKey = k.slice(prefix.length);
            const val = storage.getItem(k);
            if (val !== null) storage.setItem(origKey, val);
        });
    }

    function createScopeManager(storage, doc) {
        function ensureCleanBoot() {
            if (!storage.getItem(MIGRATION_KEY)) {
                clearActiveState(storage);
                storage.setItem(SCOPE_UID_KEY, 'anon');
                storage.setItem(MIGRATION_KEY, '1');
                applyThemeFromStorage();
                return true;
            }
            return false;
        }

        function applyThemeFromStorage() {
            if (!doc || !doc.documentElement) return;
            const saved = storage.getItem('tv_theme');
            const theme = saved || 'dark';
            doc.documentElement.dataset.theme = theme === 'auto'
                ? (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
                : theme;
            const pal = storage.getItem('tv_palette') || 'obsidian';
            doc.documentElement.dataset.palette = pal;
        }

        function resetVisualTheme() {
            if (!doc || !doc.documentElement) return;
            doc.documentElement.dataset.theme = 'dark';
            doc.documentElement.dataset.palette = 'obsidian';
            doc.documentElement.classList.remove('tv-has-bg');
            doc.documentElement.style.setProperty('--tv-bg', 'none');
            doc.documentElement.style.setProperty('--tv-veil-o', '0.7');
        }

        function getScopeUid() {
            return storage.getItem(SCOPE_UID_KEY) || 'anon';
        }

        function emitScopeChanged(detail) {
            try {
                if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
                    window.dispatchEvent(new CustomEvent('tv-scope-changed', { detail }));
                }
            } catch (e) {}
        }

        function resetRuntimeState() {
            try {
                if (typeof window !== 'undefined') {
                    window.tvProfile = null;
                    window.tvAccountsList = [];
                    window.__tvPlan = null;
                    window.tvTradeFilterFn = null;
                }
                if (doc && doc.body && doc.body.classList) {
                    doc.body.classList.toggle('sb-collapsed', storage.getItem('tv_sb_collapsed') === '1');
                }
            } catch (e) {}
        }

        function syncUser(uid) {
            ensureCleanBoot();
            const target = uid ? String(uid) : 'anon';
            const current = getScopeUid();

            if (target === 'anon') {
                if (current !== 'anon') {
                    archiveUserState(storage, current);
                    clearActiveState(storage);
                    storage.setItem(SCOPE_UID_KEY, 'anon');
                    resetRuntimeState();
                    resetVisualTheme();
                    const res = { changed: true, from: current, to: 'anon' };
                    emitScopeChanged(res);
                    return res;
                }
                applyThemeFromStorage();
                return { changed: false, from: current, to: 'anon' };
            }

            if (current !== target) {
                if (current !== 'anon') archiveUserState(storage, current);
                clearActiveState(storage);
                restoreUserState(storage, target);
                storage.setItem(SCOPE_UID_KEY, target);
                resetRuntimeState();
                applyThemeFromStorage();
                const res = { changed: true, from: current, to: target };
                emitScopeChanged(res);
                return res;
            }

            applyThemeFromStorage();
            return { changed: false, from: current, to: target };
        }

        function clearSessionOnlyMarkers() {
            storage.removeItem('tv_session_only');
            try {
                if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem('tv_session_alive');
            } catch (e) {}
        }

        function handleLogout() {
            const current = getScopeUid();
            if (current !== 'anon') archiveUserState(storage, current);
            clearActiveState(storage);
            clearSessionOnlyMarkers();
            storage.setItem(SCOPE_UID_KEY, 'anon');
            storage.setItem(MIGRATION_KEY, '1');
            resetRuntimeState();
            resetVisualTheme();
            emitScopeChanged({ changed: true, from: current, to: 'anon' });
        }

        function prepareFreshAuth() {
            const current = getScopeUid();
            if (current !== 'anon') archiveUserState(storage, current);
            clearActiveState(storage);
            clearSessionOnlyMarkers();
            storage.setItem(SCOPE_UID_KEY, 'anon');
            storage.setItem(MIGRATION_KEY, '1');
            resetRuntimeState();
            resetVisualTheme();
            emitScopeChanged({ changed: true, from: current, to: 'anon' });
        }

        function getAccountKey(baseKey) {
            const accId = storage.getItem('tv_active_account_id') || 'default';
            return `${baseKey}_${accId}`;
        }

        function getJSON(key, fallback) {
            try {
                const raw = storage.getItem(key);
                return raw ? JSON.parse(raw) : fallback;
            } catch (e) {
                return fallback;
            }
        }

        function setJSON(key, value) {
            try {
                storage.setItem(key, JSON.stringify(value));
            } catch (e) {}
        }

        return {
            SCOPED_KEYS,
            SCOPED_PREFIXES,
            ensureCleanBoot,
            applyThemeFromStorage,
            resetVisualTheme,
            getScopeUid,
            syncUser,
            handleLogout,
            prepareFreshAuth,
            getAccountKey,
            getJSON,
            setJSON
        };
    }

    const exported = { createScopeManager, isScopedKey };

    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        const manager = createScopeManager(localStorage, typeof document !== 'undefined' ? document : null);
        manager.ensureCleanBoot();
        window.tvScope = Object.assign(manager, exported);
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = exported;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
