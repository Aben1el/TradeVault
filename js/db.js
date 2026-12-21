// ============ TradeVault Data Layer (Supabase, per-account) ============
// Same public API as before — all modules keep working unchanged.

const T_MAP = {
    entryDate: 'entry_date', entryPrice: 'entry_price', exitPrice: 'exit_price',
    stopLoss: 'stop_loss', positionSize: 'position_size', profitLoss: 'profit_loss',
    rMultiple: 'r_multiple', emotionBefore: 'emotion_before', screenshot: 'screenshot_url'
};

function _toSnake(obj, map) {
    const o = {};
    for (const k in obj) {
        if (obj[k] === undefined) continue;
        o[map && map[k] ? map[k] : k] = obj[k];
    }
    return o;
}
function _toCamel(row, map) {
    const o = Object.assign({}, row);
    for (const c in map) { if (row[map[c]] !== undefined) o[c] = row[map[c]]; }
    if (!Array.isArray(o.screenshots) || !o.screenshots.length) {
        if (o.screenshot) o.screenshots = [o.screenshot];
        else if (row.screenshot_url) o.screenshots = [row.screenshot_url];
        else o.screenshots = [];
    }
    return o;
}

function _extractUnsupportedColumn(err) {
    if (window.tvTradesLogic && typeof window.tvTradesLogic.extractUnsupportedColumn === 'function') {
        return window.tvTradesLogic.extractUnsupportedColumn(err);
    }
    if (!err) return null;
    const text = [err.message, err.details, err.hint].filter(Boolean).join(' ');
    const m1 = text.match(/Could not find the ['"]([a-zA-Z0-9_]+)['"] column/i);
    if (m1) return m1[1];
    const m2 = text.match(/column ["']?([a-zA-Z0-9_]+)["']?(?: of relation ["']?[a-zA-Z0-9_]+["']?)? does not exist/i);
    return m2 ? m2[1] : null;
}

async function _safeWrite(execFn, row) {
    const payload = Object.assign({}, row);
    for (let attempt = 0; attempt < 15; attempt++) {
        const res = await execFn(payload);
        if (!res || !res.error) return res;
        const badCol = _extractUnsupportedColumn(res.error);
        if (badCol && Object.prototype.hasOwnProperty.call(payload, badCol)) {
            delete payload[badCol];
            continue;
        }
        return res;
    }
    return { error: new Error('Unable to save after schema reconciliation') };
}

let _uidCache = { val: null, at: 0, inflight: null };
function _clearUidCache() { _uidCache = { val: null, at: 0, inflight: null }; }
async function tvUid() {
    if (!window.tvClient) return null;
    const now = Date.now();
    if (now - _uidCache.at < 2500 && _uidCache.at > 0) return _uidCache.val;
    if (_uidCache.inflight) return _uidCache.inflight;
    _uidCache.inflight = (async () => {
        try {
            const { data } = await tvClient.auth.getSession();
            const id = data && data.session ? data.session.user.id : null;
            _uidCache.val = id;
            _uidCache.at = Date.now();
            return id;
        } catch (e) {
            return null;
        } finally {
            _uidCache.inflight = null;
        }
    })();
    return _uidCache.inflight;
}
function tvActiveId() { return localStorage.getItem('tv_active_account_id'); }

const LOCAL_STORE_KEY = 'tv_local_store';
function _getLocalStore() {
    try {
        const raw = localStorage.getItem(LOCAL_STORE_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed && typeof parsed === 'object') {
            return {
                trades: Array.isArray(parsed.trades) ? parsed.trades : [],
                strategies: Array.isArray(parsed.strategies) ? parsed.strategies : [],
                reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
                goals: Array.isArray(parsed.goals) ? parsed.goals : []
            };
        }
    } catch (e) {}
    return { trades: [], strategies: [], reviews: [], goals: [] };
}
function _saveLocalStore(store) {
    try { localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(store)); } catch (e) {}
}
let _idSeq = 0;
function _nextId() {
    _idSeq = (_idSeq + 1) % 1000;
    return Date.now() * 1000 + _idSeq;
}

async function _resizeDataUrl(dataUrl, max) {
    return new Promise((res) => {
        const img = new Image();
        img.onload = () => {
            const scale = Math.min(1, max / Math.max(img.width, img.height));
            const c = document.createElement('canvas');
            c.width = Math.round(img.width * scale);
            c.height = Math.round(img.height * scale);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            res(c.toDataURL('image/jpeg', 0.8));
        };
        img.onerror = () => res(dataUrl);
        img.src = dataUrl;
    });
}

class Database {
    constructor() {
        this._readCache = new Map();
        this._inflight = new Map();
    }

    invalidateCache(table) {
        if (!table) {
            this._readCache.clear();
            this._inflight.clear();
            return;
        }
        const prefix = table + ':';
        for (const k of this._readCache.keys()) {
            if (k.startsWith(prefix)) this._readCache.delete(k);
        }
        for (const k of this._inflight.keys()) {
            if (k.startsWith(prefix)) this._inflight.delete(k);
        }
    }

    async _cachedRead(table, keySuffix, loaderFn, ttlMs = 4000) {
        const key = `${table}:${keySuffix}`;
        const now = Date.now();
        const hit = this._readCache.get(key);
        if (hit && (now - hit.at) < ttlMs) return hit.data.slice();
        if (this._inflight.has(key)) {
            const shared = await this._inflight.get(key);
            return Array.isArray(shared) ? shared.slice() : shared;
        }
        const p = (async () => {
            try {
                const rows = await loaderFn();
                const list = Array.isArray(rows) ? rows : [];
                this._readCache.set(key, { data: list, at: Date.now() });
                return list;
            } finally {
                this._inflight.delete(key);
            }
        })();
        this._inflight.set(key, p);
        const res = await p;
        return res.slice();
    }

    async init() { await tvUid(); return true; }

    async ensureActiveAccount() {
        const uid = await tvUid();
        const cur = tvActiveId();
        const balSaved = parseFloat(localStorage.getItem('tv_starting_balance'));
        const startBal = (!isNaN(balSaved) && balSaved > 0) ? balSaved : 10000;

        if (uid && window.tvClient) {
            if (cur && !String(cur).startsWith('local_')) return cur;
            const { data: accs } = await tvClient.from('trading_accounts')
                .select('*').eq('user_id', uid).order('created_at');
            if (accs && accs.length) {
                localStorage.setItem('tv_active_account_id', String(accs[0].id));
                window.tvAccountsList = accs;
                if (typeof window.tvRenderAccountUI === 'function') window.tvRenderAccountUI();
                return String(accs[0].id);
            }
            const { data: created, error } = await tvClient.from('trading_accounts').insert({
                user_id: uid,
                type: 'live',
                name: 'Main Account',
                currency: 'USD',
                starting_balance: startBal,
                current_balance: startBal
            }).select().single();
            if (error) throw error;
            localStorage.setItem('tv_active_account_id', String(created.id));
            window.tvAccountsList = [created];
            if (typeof window.tvRenderAccountUI === 'function') window.tvRenderAccountUI();
            return String(created.id);
        }

        let localAccs = [];
        try {
            const parsed = JSON.parse(localStorage.getItem('tv_local_accounts') || '[]');
            if (Array.isArray(parsed)) localAccs = parsed;
        } catch (e) {}
        if (cur && localAccs.some(a => String(a.id) === String(cur))) return cur;
        if (localAccs.length) {
            localStorage.setItem('tv_active_account_id', String(localAccs[0].id));
            window.tvAccountsList = localAccs;
            if (typeof window.tvRenderAccountUI === 'function') window.tvRenderAccountUI();
            return String(localAccs[0].id);
        }
        const createdLocal = {
            id: (cur && String(cur).startsWith('local_')) ? cur : ('local_' + Date.now()),
            user_id: 'local',
            type: 'live',
            name: 'Main Account',
            currency: 'USD',
            starting_balance: startBal,
            current_balance: startBal,
            created_at: new Date().toISOString()
        };
        localAccs.push(createdLocal);
        try { localStorage.setItem('tv_local_accounts', JSON.stringify(localAccs)); } catch (e) {}
        localStorage.setItem('tv_active_account_id', String(createdLocal.id));
        window.tvAccountsList = localAccs;
        if (typeof window.tvRenderAccountUI === 'function') window.tvRenderAccountUI();
        return String(createdLocal.id);
    }

    // ---------- TRADES ----------
    async getAllTrades() {
        const uid = await tvUid(); const acc = tvActiveId();
        return this._cachedRead('trades', `${uid || 'local'}:${acc || 'default'}`, async () => {
            if (uid && window.tvClient) {
                if (!acc) return [];
                const { data } = await tvClient.from('trades').select('*')
                    .eq('user_id', uid).eq('account_id', acc)
                    .order('entry_date', { ascending: true });
                return (data || []).map(r => _toCamel(r, T_MAP));
            }
            const scopeAcc = acc || 'default';
            const store = _getLocalStore();
            const parseDate = typeof parseLocalDate === 'function' ? parseLocalDate : (d => new Date(d));
            return store.trades
                .filter(t => String(t.account_id || 'default') === String(scopeAcc))
                .sort((a, b) => parseDate(a.entryDate) - parseDate(b.entryDate));
        });
    }
    async getTrade(id) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const { data } = await tvClient.from('trades').select('*').eq('id', id).eq('user_id', uid).single();
            return data ? _toCamel(data, T_MAP) : null;
        }
        const store = _getLocalStore();
        return store.trades.find(t => String(t.id) === String(id)) || null;
    }
    async _prepareScreenshots(trade) {
        const out = Object.assign({}, trade);
        if (Array.isArray(out.screenshots)) {
            const resized = [];
            for (const s of out.screenshots.slice(0, 6)) {
                if (typeof s === 'string' && s.startsWith('data:')) resized.push(await _resizeDataUrl(s, 1280));
                else if (typeof s === 'string' && s) resized.push(s);
            }
            out.screenshots = resized;
            out.screenshot = resized[0] || null;
        } else if (typeof out.screenshot === 'string' && out.screenshot.startsWith('data:')) {
            out.screenshot = await _resizeDataUrl(out.screenshot, 1280);
            out.screenshots = [out.screenshot];
        }
        return out;
    }
    async addTrade(trade) {
        const uid = await tvUid();
        const acc = await this.ensureActiveAccount();
        const prepared = await this._prepareScreenshots(trade);
        if (uid && window.tvClient) {
            const row = _toSnake(prepared, T_MAP);
            delete row.id;
            row.user_id = uid; row.account_id = acc;
            const { error } = await _safeWrite(p => tvClient.from('trades').insert(p), row);
            if (error) throw error;
            this.invalidateCache('trades');
            if (typeof window.tvTrack === 'function') {
                window.tvTrack('trade_logged', { symbol: prepared && prepared.symbol ? String(prepared.symbol) : '' });
            }
            return true;
        }
        const store = _getLocalStore();
        const item = Object.assign({}, prepared);
        item.id = _nextId();
        item.account_id = acc || 'default';
        item.created_at = new Date().toISOString();
        store.trades.push(item);
        _saveLocalStore(store);
        this.invalidateCache('trades');
        if (typeof window.tvTrack === 'function') {
            window.tvTrack('trade_logged', { symbol: prepared && prepared.symbol ? String(prepared.symbol) : '' });
        }
        return true;
    }
    async updateTrade(trade) {
        const uid = await tvUid();
        const prepared = await this._prepareScreenshots(trade);
        if (uid && window.tvClient) {
            const row = _toSnake(prepared, T_MAP);
            const id = row.id; delete row.id; delete row.user_id; delete row.account_id;
            const { error } = await _safeWrite(p => tvClient.from('trades').update(p).eq('id', id).eq('user_id', uid), row);
            if (error) throw error;
            this.invalidateCache('trades');
            return true;
        }
        const store = _getLocalStore();
        const idx = store.trades.findIndex(x => String(x.id) === String(trade.id));
        if (idx >= 0) {
            store.trades[idx] = Object.assign({}, store.trades[idx], prepared);
            _saveLocalStore(store);
        }
        this.invalidateCache('trades');
        return true;
    }
    async deleteTrade(id) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const { error } = await tvClient.from('trades').delete().eq('id', id).eq('user_id', uid);
            if (error) throw error;
            this.invalidateCache('trades');
            return;
        }
        const store = _getLocalStore();
        store.trades = store.trades.filter(x => String(x.id) !== String(id));
        _saveLocalStore(store);
        this.invalidateCache('trades');
    }

    // ---------- STRATEGIES ----------
    async getAllStrategies() {
        const uid = await tvUid(); const acc = tvActiveId();
        return this._cachedRead('strategies', `${uid || 'local'}:${acc || 'default'}`, async () => {
            if (uid && window.tvClient) {
                if (!acc) return [];
                const { data } = await tvClient.from('strategies').select('*')
                    .eq('user_id', uid).eq('account_id', acc).order('created_at');
                return data || [];
            }
            const scopeAcc = acc || 'default';
            const store = _getLocalStore();
            return store.strategies.filter(s => String(s.account_id || 'default') === String(scopeAcc));
        });
    }
    async addStrategy(s) {
        const uid = await tvUid(); const acc = await this.ensureActiveAccount();
        if (uid && window.tvClient) {
            const { error } = await tvClient.from('strategies').insert({ user_id: uid, account_id: acc, name: s.name, description: s.description || '' });
            if (error) throw error;
            this.invalidateCache('strategies');
            return;
        }
        const store = _getLocalStore();
        store.strategies.push({
            id: _nextId(),
            account_id: acc || 'default',
            name: s.name,
            description: s.description || '',
            created_at: new Date().toISOString()
        });
        _saveLocalStore(store);
        this.invalidateCache('strategies');
    }
    async updateStrategy(s) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const { error } = await tvClient.from('strategies').update({ name: s.name, description: s.description }).eq('id', s.id).eq('user_id', uid);
            if (error) throw error;
            this.invalidateCache('strategies');
            return;
        }
        const store = _getLocalStore();
        const idx = store.strategies.findIndex(x => String(x.id) === String(s.id));
        if (idx >= 0) {
            store.strategies[idx] = Object.assign({}, store.strategies[idx], { name: s.name, description: s.description || '' });
            _saveLocalStore(store);
        }
        this.invalidateCache('strategies');
    }
    async deleteStrategy(id) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const { error } = await tvClient.from('strategies').delete().eq('id', id).eq('user_id', uid);
            if (error) throw error;
            this.invalidateCache('strategies');
            return;
        }
        const store = _getLocalStore();
        store.strategies = store.strategies.filter(x => String(x.id) !== String(id));
        _saveLocalStore(store);
        this.invalidateCache('strategies');
    }

    // ---------- REVIEWS ----------
    async getAllReviews() {
        const uid = await tvUid(); const acc = tvActiveId();
        return this._cachedRead('reviews', `${uid || 'local'}:${acc || 'default'}`, async () => {
            if (uid && window.tvClient) {
                if (!acc) return [];
                const { data } = await tvClient.from('reviews').select('*')
                    .eq('user_id', uid).eq('account_id', acc).order('date', { ascending: false });
                return (data || []).map(r => Object.assign({ id: r.id, type: r.type, date: r.date, createdAt: r.created_at || r.date }, r.content));
            }
            const scopeAcc = acc || 'default';
            const store = _getLocalStore();
            const parseDate = typeof parseLocalDate === 'function' ? parseLocalDate : (d => new Date(d));
            return store.reviews
                .filter(r => String(r.account_id || 'default') === String(scopeAcc))
                .sort((a, b) => parseDate(b.createdAt || b.date || 0) - parseDate(a.createdAt || a.date || 0));
        });
    }
    async addReview(review) {
        const uid = await tvUid(); const acc = await this.ensureActiveAccount();
        const dateKey = typeof getLocalDateKey === 'function' ? getLocalDateKey : (d => new Date(d).toISOString().split('T')[0]);
        if (uid && window.tvClient) {
            const { type, date } = review;
            const content = Object.assign({}, review);
            delete content.id; delete content.type; delete content.date; delete content.createdAt;
            const { error } = await tvClient.from('reviews').insert({ user_id: uid, account_id: acc, type, date: date || dateKey(new Date()), content });
            if (error) throw error;
            this.invalidateCache('reviews');
            return;
        }
        const store = _getLocalStore();
        store.reviews.unshift(Object.assign({}, review, {
            id: _nextId(),
            account_id: acc || 'default',
            date: review.date || dateKey(new Date()),
            createdAt: new Date().toISOString()
        }));
        _saveLocalStore(store);
        this.invalidateCache('reviews');
    }
    async updateReview(review) { return this.addReview(review); }
    async deleteReview(id) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const { error } = await tvClient.from('reviews').delete().eq('id', id).eq('user_id', uid);
            if (error) throw error;
            this.invalidateCache('reviews');
            return;
        }
        const store = _getLocalStore();
        store.reviews = store.reviews.filter(x => String(x.id) !== String(id));
        _saveLocalStore(store);
        this.invalidateCache('reviews');
    }

    // ---------- GOALS ----------
    async getAllGoals() {
        const uid = await tvUid(); const acc = tvActiveId();
        return this._cachedRead('goals', `${uid || 'local'}:${acc || 'default'}`, async () => {
            if (uid && window.tvClient) {
                if (!acc) return [];
                const { data } = await tvClient.from('goals').select('*')
                    .eq('user_id', uid).eq('account_id', acc).order('created_at', { ascending: false });
                return data || [];
            }
            const scopeAcc = acc || 'default';
            const store = _getLocalStore();
            return store.goals.filter(g => String(g.account_id || 'default') === String(scopeAcc)).reverse();
        });
    }
    async addGoal(g) {
        const uid = await tvUid(); const acc = await this.ensureActiveAccount();
        if (uid && window.tvClient) {
            const row = Object.assign({}, g); delete row.id;
            row.user_id = uid; row.account_id = acc;
            const { error } = await tvClient.from('goals').insert(row);
            if (error) throw error;
            this.invalidateCache('goals');
            return;
        }
        const store = _getLocalStore();
        store.goals.push(Object.assign({}, g, {
            id: _nextId(),
            account_id: acc || 'default',
            created_at: new Date().toISOString()
        }));
        _saveLocalStore(store);
        this.invalidateCache('goals');
    }
    async updateGoal(g) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const row = Object.assign({}, g); const id = row.id; delete row.id; delete row.user_id; delete row.account_id;
            const { error } = await tvClient.from('goals').update(row).eq('id', id).eq('user_id', uid);
            if (error) throw error;
            this.invalidateCache('goals');
            return;
        }
        const store = _getLocalStore();
        const idx = store.goals.findIndex(x => String(x.id) === String(g.id));
        if (idx >= 0) {
            store.goals[idx] = Object.assign({}, store.goals[idx], g);
            _saveLocalStore(store);
        }
        this.invalidateCache('goals');
    }
    async deleteGoal(id) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const { error } = await tvClient.from('goals').delete().eq('id', id).eq('user_id', uid);
            if (error) throw error;
            this.invalidateCache('goals');
            return;
        }
        const store = _getLocalStore();
        store.goals = store.goals.filter(x => String(x.id) !== String(id));
        _saveLocalStore(store);
        this.invalidateCache('goals');
    }

    async deleteAccountData(accountId) {
        const uid = await tvUid();
        if (uid && window.tvClient) { this.invalidateCache(); return; }
        const store = _getLocalStore();
        const sid = String(accountId);
        store.trades = store.trades.filter(x => String(x.account_id) !== sid);
        store.strategies = store.strategies.filter(x => String(x.account_id) !== sid);
        store.reviews = store.reviews.filter(x => String(x.account_id) !== sid);
        store.goals = store.goals.filter(x => String(x.account_id) !== sid);
        _saveLocalStore(store);
        this.invalidateCache();
    }

    // ---------- SETTINGS / DATA MGMT ----------
    async clear(storeName) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const table = storeName === 'journal' ? 'reviews' : storeName;
            const { error } = await tvClient.from(table).delete().eq('user_id', uid);
            if (error) throw error;
            this.invalidateCache();
            return;
        }
        const key = storeName === 'journal' ? 'reviews' : storeName;
        const store = _getLocalStore();
        if (Array.isArray(store[key])) {
            const acc = tvActiveId();
            if (acc) store[key] = store[key].filter(x => String(x.account_id || 'default') !== String(acc));
            else store[key] = [];
            _saveLocalStore(store);
        }
        this.invalidateCache();
    }

    async exportAllData() {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const [trades, strategies, goals, reviews] = await Promise.all([
                tvClient.from('trades').select('*').eq('user_id', uid),
                tvClient.from('strategies').select('*').eq('user_id', uid),
                tvClient.from('goals').select('*').eq('user_id', uid),
                tvClient.from('reviews').select('*').eq('user_id', uid)
            ]);
            return {
                trades: (trades.data || []).map(r => _toCamel(r, T_MAP)),
                strategies: strategies.data || [],
                goals: goals.data || [],
                reviews: (reviews.data || []).map(r => Object.assign({ id: r.id, type: r.type, date: r.date }, r.content)),
                exportDate: new Date().toISOString(),
                version: '3.0.0'
            };
        }
        const store = _getLocalStore();
        return {
            trades: store.trades,
            strategies: store.strategies,
            goals: store.goals,
            reviews: store.reviews,
            exportDate: new Date().toISOString(),
            version: '3.0.0'
        };
    }

    async importAllData(data) {
        await this.clear('trades'); await this.clear('strategies'); await this.clear('goals'); await this.clear('journal');
        const uid = await tvUid(); const acc = await this.ensureActiveAccount();
        if (uid && window.tvClient) {
            for (const t of data.trades || []) {
                const row = _toSnake(t, T_MAP); delete row.id; row.user_id = uid; row.account_id = acc;
                await _safeWrite(p => tvClient.from('trades').insert(p), row);
            }
            for (const s of data.strategies || []) {
                await tvClient.from('strategies').insert({ user_id: uid, account_id: acc, name: s.name, description: s.description || '' });
            }
            for (const g of data.goals || []) {
                const row = Object.assign({}, g); delete row.id; row.user_id = uid; row.account_id = acc;
                await tvClient.from('goals').insert(row);
            }
            for (const r of data.reviews || []) {
                const content = Object.assign({}, r); delete content.id; delete content.type; delete content.date;
                await tvClient.from('reviews').insert({ user_id: uid, account_id: acc, type: r.type, date: r.date, content });
            }
            return;
        }
        const targetAcc = acc || 'default';
        for (const t of data.trades || []) await this.addTrade(Object.assign({}, t, { account_id: targetAcc }));
        for (const s of data.strategies || []) await this.addStrategy(Object.assign({}, s, { account_id: targetAcc }));
        for (const g of data.goals || []) await this.addGoal(Object.assign({}, g, { account_id: targetAcc }));
        for (const r of data.reviews || []) await this.addReview(Object.assign({}, r, { account_id: targetAcc }));
    }
}

const db = new Database();
window.addEventListener('tv-scope-changed', () => {
    _clearUidCache();
    db.invalidateCache();
});

// auto-load the Accounts UI module
(function () {
    ['js/accounts.js?v=9', 'js/funded.js?v=5', 'js/calendar.js?v=14', 'js/polish.js?v=13', 'js/share.js?v=2', 'js/palette.js?v=26', 'js/extra.js?v=2', 'js/momentum.js?v=5', 'js/report.js?v=4', 'js/level.js?v=5', 'js/round.js?v=2', 'js/alive.js?v=2', 'js/fix2.js?v=2', 'js/pro.js?v=8', 'js/sync.js?v=3', 'js/conn.js?v=2', 'js/score.js?v=6'].forEach(src => {
        const s = document.createElement('script');
        s.src = src;
        s.async = false;
        document.body.appendChild(s);
    });
})();
