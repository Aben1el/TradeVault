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
    return o;
}

async function tvUid() {
    if (!window.tvClient) return null;
    try {
        const { data } = await tvClient.auth.getSession();
        return data && data.session ? data.session.user.id : null;
    } catch (e) {
        return null;
    }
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
    async init() { await tvUid(); return true; }

    // ---------- TRADES ----------
    async getAllTrades() {
        const uid = await tvUid(); const acc = tvActiveId();
        if (uid && window.tvClient) {
            if (!acc) return [];
            const { data } = await tvClient.from('trades').select('*')
                .eq('user_id', uid).eq('account_id', acc)
                .order('entry_date', { ascending: true });
            return (data || []).map(r => _toCamel(r, T_MAP));
        }
        const scopeAcc = acc || 'default';
        const store = _getLocalStore();
        return store.trades
            .filter(t => String(t.account_id || 'default') === String(scopeAcc))
            .sort((a, b) => new Date(a.entryDate) - new Date(b.entryDate));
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
    async addTrade(trade) {
        const uid = await tvUid(); const acc = tvActiveId();
        if (uid && window.tvClient) {
            if (!acc) throw new Error('No account selected');
            const row = _toSnake(trade, T_MAP);
            if (row.screenshot_url && row.screenshot_url.startsWith('data:')) {
                row.screenshot_url = await _resizeDataUrl(row.screenshot_url, 1280);
            }
            delete row.id;
            row.user_id = uid; row.account_id = acc;
            const { error } = await tvClient.from('trades').insert(row);
            if (error) throw error;
            return true;
        }
        const store = _getLocalStore();
        const item = Object.assign({}, trade);
        if (item.screenshot && item.screenshot.startsWith('data:')) {
            item.screenshot = await _resizeDataUrl(item.screenshot, 1280);
        }
        item.id = _nextId();
        item.account_id = acc || 'default';
        item.created_at = new Date().toISOString();
        store.trades.push(item);
        _saveLocalStore(store);
        return true;
    }
    async updateTrade(trade) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const row = _toSnake(trade, T_MAP);
            if (row.screenshot_url && row.screenshot_url.startsWith('data:')) {
                row.screenshot_url = await _resizeDataUrl(row.screenshot_url, 1280);
            }
            const id = row.id; delete row.id; delete row.user_id; delete row.account_id;
            const { error } = await tvClient.from('trades').update(row).eq('id', id).eq('user_id', uid);
            if (error) throw error;
            return true;
        }
        const store = _getLocalStore();
        const idx = store.trades.findIndex(x => String(x.id) === String(trade.id));
        if (idx >= 0) {
            const next = Object.assign({}, store.trades[idx], trade);
            if (next.screenshot && next.screenshot.startsWith('data:')) {
                next.screenshot = await _resizeDataUrl(next.screenshot, 1280);
            }
            store.trades[idx] = next;
            _saveLocalStore(store);
        }
        return true;
    }
    async deleteTrade(id) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const { error } = await tvClient.from('trades').delete().eq('id', id).eq('user_id', uid);
            if (error) throw error;
            return;
        }
        const store = _getLocalStore();
        store.trades = store.trades.filter(x => String(x.id) !== String(id));
        _saveLocalStore(store);
    }

    // ---------- STRATEGIES ----------
    async getAllStrategies() {
        const uid = await tvUid(); const acc = tvActiveId();
        if (uid && window.tvClient) {
            if (!acc) return [];
            const { data } = await tvClient.from('strategies').select('*')
                .eq('user_id', uid).eq('account_id', acc).order('created_at');
            return data || [];
        }
        const scopeAcc = acc || 'default';
        const store = _getLocalStore();
        return store.strategies.filter(s => String(s.account_id || 'default') === String(scopeAcc));
    }
    async addStrategy(s) {
        const uid = await tvUid(); const acc = tvActiveId();
        if (uid && window.tvClient) {
            if (!acc) throw new Error('No account selected');
            const { error } = await tvClient.from('strategies').insert({ user_id: uid, account_id: acc, name: s.name, description: s.description || '' });
            if (error) throw error;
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
    }
    async updateStrategy(s) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const { error } = await tvClient.from('strategies').update({ name: s.name, description: s.description }).eq('id', s.id).eq('user_id', uid);
            if (error) throw error;
            return;
        }
        const store = _getLocalStore();
        const idx = store.strategies.findIndex(x => String(x.id) === String(s.id));
        if (idx >= 0) {
            store.strategies[idx] = Object.assign({}, store.strategies[idx], { name: s.name, description: s.description || '' });
            _saveLocalStore(store);
        }
    }
    async deleteStrategy(id) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const { error } = await tvClient.from('strategies').delete().eq('id', id).eq('user_id', uid);
            if (error) throw error;
            return;
        }
        const store = _getLocalStore();
        store.strategies = store.strategies.filter(x => String(x.id) !== String(id));
        _saveLocalStore(store);
    }

    // ---------- REVIEWS ----------
    async getAllReviews() {
        const uid = await tvUid(); const acc = tvActiveId();
        if (uid && window.tvClient) {
            if (!acc) return [];
            const { data } = await tvClient.from('reviews').select('*')
                .eq('user_id', uid).eq('account_id', acc).order('date', { ascending: false });
            return (data || []).map(r => Object.assign({ id: r.id, type: r.type, date: r.date, createdAt: r.created_at || r.date }, r.content));
        }
        const scopeAcc = acc || 'default';
        const store = _getLocalStore();
        return store.reviews
            .filter(r => String(r.account_id || 'default') === String(scopeAcc))
            .sort((a, b) => new Date(b.createdAt || b.date || 0) - new Date(a.createdAt || a.date || 0));
    }
    async addReview(review) {
        const uid = await tvUid(); const acc = tvActiveId();
        if (uid && window.tvClient) {
            if (!acc) throw new Error('No account selected');
            const { type, date } = review;
            const content = Object.assign({}, review);
            delete content.id; delete content.type; delete content.date; delete content.createdAt;
            const { error } = await tvClient.from('reviews').insert({ user_id: uid, account_id: acc, type, date: date || new Date().toISOString().split('T')[0], content });
            if (error) throw error;
            return;
        }
        const store = _getLocalStore();
        store.reviews.unshift(Object.assign({}, review, {
            id: _nextId(),
            account_id: acc || 'default',
            date: review.date || new Date().toISOString().split('T')[0],
            createdAt: new Date().toISOString()
        }));
        _saveLocalStore(store);
    }
    async updateReview(review) { return this.addReview(review); }
    async deleteReview(id) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const { error } = await tvClient.from('reviews').delete().eq('id', id).eq('user_id', uid);
            if (error) throw error;
            return;
        }
        const store = _getLocalStore();
        store.reviews = store.reviews.filter(x => String(x.id) !== String(id));
        _saveLocalStore(store);
    }

    // ---------- GOALS ----------
    async getAllGoals() {
        const uid = await tvUid(); const acc = tvActiveId();
        if (uid && window.tvClient) {
            if (!acc) return [];
            const { data } = await tvClient.from('goals').select('*')
                .eq('user_id', uid).eq('account_id', acc).order('created_at', { ascending: false });
            return data || [];
        }
        const scopeAcc = acc || 'default';
        const store = _getLocalStore();
        return store.goals.filter(g => String(g.account_id || 'default') === String(scopeAcc)).reverse();
    }
    async addGoal(g) {
        const uid = await tvUid(); const acc = tvActiveId();
        if (uid && window.tvClient) {
            if (!acc) throw new Error('No account selected');
            const row = Object.assign({}, g); delete row.id;
            row.user_id = uid; row.account_id = acc;
            const { error } = await tvClient.from('goals').insert(row);
            if (error) throw error;
            return;
        }
        const store = _getLocalStore();
        store.goals.push(Object.assign({}, g, {
            id: _nextId(),
            account_id: acc || 'default',
            created_at: new Date().toISOString()
        }));
        _saveLocalStore(store);
    }
    async updateGoal(g) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const row = Object.assign({}, g); const id = row.id; delete row.id; delete row.user_id; delete row.account_id;
            const { error } = await tvClient.from('goals').update(row).eq('id', id).eq('user_id', uid);
            if (error) throw error;
            return;
        }
        const store = _getLocalStore();
        const idx = store.goals.findIndex(x => String(x.id) === String(g.id));
        if (idx >= 0) {
            store.goals[idx] = Object.assign({}, store.goals[idx], g);
            _saveLocalStore(store);
        }
    }
    async deleteGoal(id) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const { error } = await tvClient.from('goals').delete().eq('id', id).eq('user_id', uid);
            if (error) throw error;
            return;
        }
        const store = _getLocalStore();
        store.goals = store.goals.filter(x => String(x.id) !== String(id));
        _saveLocalStore(store);
    }

    async deleteAccountData(accountId) {
        const uid = await tvUid();
        if (uid && window.tvClient) return;
        const store = _getLocalStore();
        const sid = String(accountId);
        store.trades = store.trades.filter(x => String(x.account_id) !== sid);
        store.strategies = store.strategies.filter(x => String(x.account_id) !== sid);
        store.reviews = store.reviews.filter(x => String(x.account_id) !== sid);
        store.goals = store.goals.filter(x => String(x.account_id) !== sid);
        _saveLocalStore(store);
    }

    // ---------- SETTINGS / DATA MGMT ----------
    async clear(storeName) {
        const uid = await tvUid();
        if (uid && window.tvClient) {
            const table = storeName === 'journal' ? 'reviews' : storeName;
            const { error } = await tvClient.from(table).delete().eq('user_id', uid);
            if (error) throw error;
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
        const uid = await tvUid(); const acc = tvActiveId();
        if (uid && window.tvClient) {
            for (const t of data.trades || []) {
                const row = _toSnake(t, T_MAP); delete row.id; row.user_id = uid; row.account_id = acc;
                await tvClient.from('trades').insert(row);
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

// auto-load the Accounts UI module
(function () {
    ['js/accounts.js?v=2', 'js/funded.js?v=2', 'js/calendar.js', 'js/polish.js', 'js/share.js', 'js/palette.js?v=6', 'js/extra.js', 'js/momentum.js', 'js/report.js', 'js/level.js', 'js/round.js', 'js/alive.js', 'js/fix2.js', 'js/pro.js', 'js/sync.js', 'js/conn.js', 'js/score.js'].forEach(src => {
        const s = document.createElement('script');
        s.src = src;
        document.body.appendChild(s);
    });
})();
