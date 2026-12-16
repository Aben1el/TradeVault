// ============ TradeVault Data Alive ============
(function () {
    const SYM = { USD: '$', EUR: '€', GBP: '£', JPY: '¥', CHF: '₣', AUD: 'A$', CAD: 'C$' };

    // ---------- 1. account currency everywhere ----------
    function activeCurrencyCode() {
        try {
            const id = localStorage.getItem('tv_active_account_id');
            const acc = (window.tvAccountsList || []).find(a => String(a.id) === String(id));
            return (acc && acc.currency) || 'USD';
        } catch (e) { return 'USD'; }
    }
    if (typeof formatCurrency === 'function' && !window.__curWrapped) {
        window.__curWrapped = true;
        const orig = formatCurrency;
        formatCurrency = function (v, d) {
            if (d) return orig(v, d);
            return orig(v, activeCurrencyCode());
        };
    }

    // ---------- 2. tag chips on journal cards ----------
    async function tagChips() {
        if (typeof db === 'undefined') return;
        const esc = s => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s ?? ''));
        const trades = await db.getAllTrades();
        const byId = {};
        trades.forEach(t => byId[String(t.id)] = t.tags);
        document.querySelectorAll('.trade-card').forEach(card => {
            const oc = card.getAttribute('onclick') || '';
            const m = oc.match(/showTradeDetail\(['"]?([^'")]+)['"]?\)/);
            if (!m || card.querySelector('.tag-chip')) return;
            const tags = (byId[m[1]] || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 2);
            if (!tags.length) return;
            const foot = card.querySelector('.trade-card-footer');
            if (foot) foot.insertAdjacentHTML('afterbegin', tags.map(t => `<span class="tag-chip">#${esc(t)}</span>`).join(''));
        });
    }

    // ---------- 3. sample data explorer ----------
    async function seedDemo() {
        let accId = localStorage.getItem('tv_active_account_id');
        if (!accId) {
            const uid = (typeof tvUid === 'function') ? await tvUid() : null;
            if (uid && window.tvClient) {
                const { data: created, error } = await tvClient.from('trading_accounts').insert({
                    user_id: uid,
                    name: 'Demo Account',
                    type: 'demo',
                    currency: 'USD',
                    starting_balance: 10000
                }).select().single();
                if (!error && created) {
                    accId = String(created.id);
                    localStorage.setItem('tv_active_account_id', accId);
                    if (typeof window.tvAccountsEnsure === 'function') await window.tvAccountsEnsure();
                } else {
                    return showToast('Create/select an account first', 'warning');
                }
            } else {
                const localAccs = JSON.parse(localStorage.getItem('tv_local_accounts') || '[]');
                const demoAcc = { id: 'local_' + Date.now(), name: 'Demo Account', type: 'demo', currency: 'USD', starting_balance: 10000 };
                localAccs.push(demoAcc);
                localStorage.setItem('tv_local_accounts', JSON.stringify(localAccs));
                localStorage.setItem('tv_active_account_id', demoAcc.id);
                window.tvAccountsList = localAccs;
                if (typeof window.tvRenderAccountUI === 'function') window.tvRenderAccountUI();
            }
        }
        const symbols = [['XAUUSD', 4500, 'indices'], ['EURUSD', 1.085, 'forex'], ['BTCUSD', 64000, 'crypto'], ['US30', 39000, 'indices'], ['GBPJPY', 191.2, 'forex']];
        const strats = ['Breakout', 'Pullback', 'Liquidity Sweep'];
        const emotions = ['Confident', 'Calm', 'Patient', 'FOMO'];
        const sessions = ['London', 'New York', 'Asian'];
        const now = Date.now();

        for (let i = 0; i < 28; i++) {
            const s = symbols[i % symbols.length];
            const win = Math.random() < 0.58;
            const pl = +((win ? 40 + Math.random() * 220 : -(30 + Math.random() * 130)).toFixed(2));
            const dir = Math.random() > 0.5 ? 'long' : 'short';
            const size = +(1 + Math.random() * 4).toFixed(1);
            const entry = +(s[1] * (1 + (Math.random() - 0.5) * 0.01)).toFixed(5);
            const exit = +(entry + (pl / size) * (dir === 'long' ? 1 : -1) * (s[1] > 100 ? 0.01 : 0.001)).toFixed(5);
            const dateKey = typeof getLocalDateKey === 'function' ? getLocalDateKey : (d => new Date(d).toISOString().split('T')[0]);
            await db.addTrade({
                symbol: s[0], market: s[2], direction: dir,
                entryDate: dateKey(new Date(now - (i * 2 + 1) * 864e5)),
                entryPrice: entry, exitPrice: exit,
                stopLoss: +(entry * (dir === 'long' ? 0.995 : 1.005)).toFixed(5),
                positionSize: size, profitLoss: pl,
                rMultiple: +(pl / 60).toFixed(2),
                strategy: strats[i % strats.length],
                session: sessions[i % sessions.length],
                emotionBefore: emotions[i % emotions.length],
                discipline: 5 + Math.floor(Math.random() * 6),
                confidence: 5 + Math.floor(Math.random() * 6),
                notes: 'Sample trade for exploring TradeVault.',
                tags: 'DEMO'
            });
        }
        showToast('Sample data loaded');
        if (typeof app !== 'undefined') app.init();
    }

    function injectDemoBtn() {
        const empty = document.querySelector('#statsGrid .empty-state, #journalGrid .empty-state');
        if (!empty || document.getElementById('demoBtn')) return;
        const b = document.createElement('button');
        b.id = 'demoBtn';
        b.className = 'btn btn-secondary demo-btn';
        const SPARK_ICO = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>';
        b.innerHTML = `${SPARK_ICO}<span>Explore with sample data</span>`;
        b.onclick = seedDemo;
        empty.appendChild(b);
    }

    // ---------- boot + hooks ----------
    function hook() {
        if (typeof trades !== 'undefined' && !trades.__aliveHooked) {
            trades.__aliveHooked = true;
            const ol = trades.loadTrades.bind(trades);
            trades.loadTrades = async function () { const r = await ol(); tagChips(); injectDemoBtn(); return r; };
        }
        if (typeof dashboard !== 'undefined' && !dashboard.__aliveHooked2) {
            dashboard.__aliveHooked2 = true;
            const od = dashboard.loadDashboard.bind(dashboard);
            dashboard.loadDashboard = async function () { const r = await od(); injectDemoBtn(); return r; };
        }
    }
    function boot() { hook(); tagChips(); injectDemoBtn(); }
    if (document.readyState !== 'loading') boot();
    else window.addEventListener('DOMContentLoaded', boot);
})();
