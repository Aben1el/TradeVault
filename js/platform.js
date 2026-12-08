// ============ TradeVault Platform Pack ============
(function () {
    const st = document.createElement('style');
    st.textContent = `
        .acc-sum { padding: .7rem .9rem; margin-bottom: .5rem; border-radius: 12px; background: rgba(217,224,231,.06); border: 1px solid rgba(217,224,231,.16); font-size: .72rem; color: var(--text-secondary); display: flex; justify-content: space-between; gap: .5rem; flex-wrap: wrap; }
        .acc-sum b { color: var(--text-primary); }
        html[data-theme="light"] .acc-sum { background: rgba(15,23,42,.05); border-color: rgba(15,23,42,.12); color: #334155; }
        .pf-btnrow { display: flex; gap: .45rem; flex-wrap: wrap; margin: 0 0 .9rem; align-items: center; }
        .pf-chip { padding: .38rem .78rem; border-radius: 100px; font-size: .78rem; font-weight: 500; border: 1px solid var(--border-color); background: rgba(217,224,231,.04); color: var(--text-secondary); cursor: pointer; font-family: inherit; transition: all .18s ease; }
        .pf-chip:hover { color: var(--text-primary); border-color: var(--border-hover); background: rgba(217,224,231,.09); }
        .pf-chip.active { background: rgba(217,224,231,.16); color: var(--text-primary); border-color: rgba(217,224,231,.32); }
        html[data-theme="light"] .pf-chip { background: rgba(255,255,255,.42); border-color: rgba(255,255,255,.65); color: #1E293B; }
        html[data-theme="light"] .pf-chip.active { background: #0F172A; color: #FFFFFF; border-color: #0F172A; }
        .plan-view { margin-top: .6rem; padding: .7rem .9rem; border-radius: 12px; background: rgba(46,189,133,.07); border: 1px solid rgba(46,189,133,.3); font-size: .75rem; color: var(--text-secondary); white-space: pre-wrap; display: none; }
        html[data-theme="light"] .plan-view { background: rgba(4,120,87,.08); border-color: rgba(4,120,87,.32); color: #1E293B; }
    `;
    document.head.appendChild(st);
    const wait = () => new Promise(r => { if (window.tvClient) return r(); window.addEventListener('tv-client-ready', () => r(), { once: true }); setTimeout(() => r(), 2500); });

    /* ---- All Accounts overview in switcher ---- */
    async function refreshAccSummary(menu) {
        if (!menu || typeof db === 'undefined') return;
        let accs = [];
        let all = [];
        try {
            const uid = (typeof tvUid === 'function') ? await tvUid() : null;
            if (uid && window.tvClient) {
                const [accRes, trRes] = await Promise.all([
                    tvClient.from('trading_accounts').select('id,starting_balance').eq('user_id', uid),
                    tvClient.from('trades').select('account_id,profit_loss').eq('user_id', uid)
                ]);
                accs = accRes.data || [];
                all = trRes.data || [];
            } else {
                accs = Array.isArray(window.tvAccountsList) ? window.tvAccountsList : JSON.parse(localStorage.getItem('tv_local_accounts') || '[]');
                const store = JSON.parse(localStorage.getItem('tv_local_store') || '{}');
                all = Array.isArray(store.trades) ? store.trades.map(t => ({ account_id: t.account_id, profit_loss: t.profitLoss })) : [];
            }
        } catch (e) { return; }
        menu.querySelectorAll('.acc-sum').forEach(el => el.remove());
        let bal = 0, pl = 0;
        all.forEach(t => pl += parseFloat(t.profit_loss) || 0);
        accs.forEach(a => bal += parseFloat(a.starting_balance) || 0);
        const div = document.createElement('div');
        div.className = 'acc-sum';
        div.innerHTML = `<span>All accounts: <b>${accs.length}</b> · <b>${all.length}</b> trades</span><span>Combined: <b>${formatCurrency(bal + pl)}</b></span>`;
        menu.prepend(div);
    }

    document.addEventListener('click', (e) => {
        if (e.target.closest('#tvAccBtn')) {
            setTimeout(() => refreshAccSummary(document.querySelector('.acc-menu')), 20);
        }
    });
    window.addEventListener('tv-scope-changed', () => {
        window.__tvPlan = null;
        const oldDow = document.getElementById('dowCard');
        if (oldDow) oldDow.remove();
        const menu = document.querySelector('.acc-menu');
        if (menu) refreshAccSummary(menu);
    });

    /* ---- extra achievements (appended to existing grid) ---- */
    new MutationObserver(async () => {
        const grid = document.querySelector('.badge-grid');
        if (!grid || grid.dataset.pf || typeof db === 'undefined') return;
        grid.dataset.pf = '1';
        const trades = await db.getAllTrades();
        const wins = trades.filter(t => t.profitLoss > 0).length;
        const parseDate = typeof parseLocalDate === 'function' ? parseLocalDate : (d => new Date(d));
        const sorted = [...trades].sort((a, b) => parseDate(a.entryDate) - parseDate(b.entryDate));
        let maxW = 0, c = 0; sorted.forEach(t => { c = t.profitLoss > 0 ? c + 1 : 0; maxW = Math.max(maxW, c); });
        const months = {}; trades.forEach(t => { const k = typeof getMonthKey === 'function' ? getMonthKey(t.entryDate) : String(t.entryDate).slice(0, 7); if (k) months[k] = (months[k] || 0) + (t.profitLoss || 0); });
        const profMonth = Object.values(months).some(v => v > 0);
        const weekStart = new Date(); weekStart.setDate(weekStart.getDate() - 7); weekStart.setHours(0, 0, 0, 0);
        const week = trades.filter(t => parseDate(t.entryDate) >= weekStart);
        const cleanWeek = week.length > 0 && week.every(t => !t.ruleBroken);
        [['💯', '100 Trades', 'Record 100 trades', trades.length >= 100],
         ['🥇', '10 Wins', 'Book 10 winning trades', wins >= 10],
         ['🔥', '7 Streak', '7 winning trades in a row', maxW >= 7],
         ['📅', 'Green Month', 'Finish any month profitable', profMonth],
         ['🧼', 'Clean Week', '7 days trading, zero rule breaks', cleanWeek]
        ].forEach(([i, t, d, ok]) => grid.insertAdjacentHTML('beforeend', `<div class="ach ${ok ? 'unlocked' : ''}" title="${d}"><div class="ico">${i}</div><span>${t}</span></div>`));
    }).observe(document.body, { childList: true, subtree: true });

    /* ---- Trading Plan ---- */
    async function loadTradingPlan() {
        const uid = (typeof tvUid === 'function') ? await tvUid() : null;
        if (uid && window.tvClient) {
            const { data: row } = await tvClient.from('trading_plans').select('*').eq('user_id', uid).maybeSingle();
            return { uid, row, plan: (row && row.plan) || {} };
        }
        try {
            const saved = JSON.parse(localStorage.getItem('tv_trading_plan') || '{}');
            return { uid: null, row: null, plan: saved || {} };
        } catch (e) {
            return { uid: null, row: null, plan: {} };
        }
    }

    async function openPlan() {
        await wait();
        const { uid, row, plan: p } = await loadTradingPlan();
        const ov = document.createElement('div'); ov.className = 'acc-overlay';
        const escAttr = (v) => String(v || '').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        const f = (l, k, ph) => `<div class="form-group"><label>${l}</label><input class="form-control" id="pl_${k}" value="${escAttr(p[k])}" placeholder="${ph || ''}"></div>`;
        ov.innerHTML = `<div class="acc-modal"><h2>📋 My Trading Plan</h2><form id="plForm"><div class="acc-grid">
          ${f('Markets I trade', 'markets', 'XAUUSD, EURUSD…')}${f('Strategies', 'strategies', 'Breakout, Pullback…')}
          ${f('Entry rules', 'entryRules', 'Liquidity sweep + confirmation')}${f('Exit rules', 'exitRules', 'TP at structure, stop to BE')}
          ${f('Risk per trade %', 'riskPerTrade', '1%')}${f('Max daily loss %', 'maxDailyLoss', '3%')}
          ${f('Trading sessions', 'sessions', 'London only')}${f('Rules I never break', 'neverBreak', 'No trades after 2 losses')}
        </div><div class="acc-actions"><button type="button" class="btn btn-secondary" id="plCancel">Cancel</button><button class="btn btn-primary">Save Plan</button></div></form></div>`;
        document.body.appendChild(ov);
        ov.onclick = e => { if (e.target === ov) ov.remove(); };
        ov.querySelector('#plCancel').onclick = () => ov.remove();
        ov.querySelector('#plForm').onsubmit = async e => {
            e.preventDefault();
            const plan = {};
            ['markets', 'strategies', 'entryRules', 'exitRules', 'riskPerTrade', 'maxDailyLoss', 'sessions', 'neverBreak'].forEach(k => plan[k] = ov.querySelector('#pl_' + k).value.trim());
            if (uid && window.tvClient) {
                const { error } = row
                    ? await tvClient.from('trading_plans').update({ plan, updated_at: new Date().toISOString() }).eq('id', row.id).eq('user_id', uid)
                    : await tvClient.from('trading_plans').insert({ user_id: uid, plan });
                if (error) return showToast('Error: ' + error.message, 'error');
            } else {
                localStorage.setItem('tv_trading_plan', JSON.stringify(plan));
            }
            window.__tvPlan = plan; ov.remove(); showToast('Trading plan saved 📋');
        };
        window.__tvPlan = p;
    }
    function planButton() {
        const hdr = document.querySelector('#journal .section-header');
        if (!hdr || document.getElementById('planBtn')) return;
        const b = document.createElement('button'); b.id = 'planBtn'; b.className = 'btn btn-secondary';
        b.textContent = '📋 Trading Plan'; b.onclick = openPlan;
        const actions = hdr.querySelector('.header-actions');
        const addBtn = hdr.querySelector('#addTradeBtn');
        if (actions && addBtn) actions.insertBefore(b, addBtn);
        else if (actions) actions.prepend(b);
        else hdr.appendChild(b);
    }
    new MutationObserver(() => {
        const form = document.getElementById('tradeForm');
        if (!form || form.querySelector('#planPeek')) return;
        const wrap = document.createElement('div'); wrap.id = 'planPeek';
        wrap.style.cssText = 'margin-bottom:.65rem;';
        wrap.innerHTML = `<button type="button" class="btn btn-text" id="planPeekBtn" style="min-height:auto;padding:.25rem .5rem;font-size:.78rem;">📋 View my trading plan</button><div class="plan-view" id="planView"></div>`;
        const host = form.querySelector('.tf-top-bar') || form;
        host.prepend(wrap);
        wrap.querySelector('#planPeekBtn').onclick = async () => {
            const v = wrap.querySelector('#planView');
            if (v.style.display === 'block') { v.style.display = 'none'; return; }
            if (!window.__tvPlan) {
                await wait();
                const res = await loadTradingPlan();
                window.__tvPlan = res.plan || {};
            }
            const p = window.__tvPlan || {};
            v.textContent = Object.entries(p).filter(([, val]) => val).map(([k, val]) => `${k}: ${val}`).join('\n') || 'No plan yet — create one from the Journal page.';
            v.style.display = 'block';
        };
    }).observe(document.body, { childList: true, subtree: true });

    /* ---- Trades quick filters (placed cleanly inside #trades) ---- */
    function tradeQuickFilters() {
        const oldRev = document.getElementById('pfRevRow');
        if (oldRev) oldRev.remove();
        const sec = document.getElementById('trades');
        if (!sec || document.getElementById('pfTradeQuickRow')) return;
        const bar = sec.querySelector('.filters-bar');
        const hdr = sec.querySelector('.section-header');
        if (!bar && !hdr) return;
        const row = document.createElement('div');
        row.id = 'pfTradeQuickRow';
        row.className = 'pf-btnrow';
        row.innerHTML = `<button type="button" class="pf-chip" data-f="losers">Losers</button><button type="button" class="pf-chip" data-f="rules">Rule breaks</button><button type="button" class="pf-chip" data-f="fomo">FOMO trades</button><button type="button" class="pf-chip" data-f="best">Best strategy</button><button type="button" class="pf-chip" data-f="clear">Reset quick filter</button>`;
        if (bar) bar.before(row);
        else hdr.after(row);
        row.onclick = async e => {
            const b = e.target.closest('button'); if (!b) return;
            const f = b.dataset.f;
            row.querySelectorAll('.pf-chip').forEach(c => c.classList.remove('active'));
            if (f === 'clear') {
                window.tvTradeFilterFn = null;
            } else {
                if (f === 'losers') window.tvTradeFilterFn = t => t.profitLoss < 0;
                else if (f === 'rules') window.tvTradeFilterFn = t => t.ruleBroken;
                else if (f === 'fomo') window.tvTradeFilterFn = t => ((t.mistakes || '') + (t.emotionBefore || '')).toLowerCase().includes('fomo');
                else if (f === 'best') {
                    const all = await db.getAllTrades(); const by = {};
                    all.forEach(t => { by[t.strategy || '—'] = (by[t.strategy || '—'] || 0) + (t.profitLoss || 0); });
                    const top = Object.entries(by).sort((a, b2) => b2[1] - a[1])[0];
                    if (!top) return showToast('No trades recorded yet', 'warning');
                    window.tvTradeFilterFn = t => t.strategy === top[0];
                    showToast('Filtering by ' + top[0]);
                }
                b.classList.add('active');
            }
            if (typeof trades !== 'undefined') { trades.page = 1; trades.loadTrades(); }
        };
    }

    /* ---- day-of-week analytics ---- */
    let dowSeq = 0;
    async function dowChart() {
        const grid = document.querySelector('.analytics-full-grid');
        if (!grid || typeof Chart === 'undefined' || typeof db === 'undefined') return;
        const seq = ++dowSeq;
        const existing = document.getElementById('dowCard');
        if (existing) existing.remove();
        const trades = await db.getAllTrades();
        if (seq !== dowSeq || !trades.length) return;
        const stale = document.getElementById('dowCard');
        if (stale) stale.remove();
        const parseDate = typeof parseLocalDate === 'function' ? parseLocalDate : (d => new Date(d));
        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const agg = days.map(() => ({ n: 0, pl: 0 }));
        trades.forEach(t => { const dt = parseDate(t.entryDate); if (!isNaN(dt.getTime())) { const d = dt.getDay(); agg[d].n++; agg[d].pl += t.profitLoss || 0; } });
        grid.insertAdjacentHTML('beforeend', '<div class="chart-container" id="dowCard"><h3>Performance by Day of Week</h3><div class="tv-chart-wrap"><canvas id="dowCanvas"></canvas></div></div>');
        const pal = typeof tvChartPalette === 'function' ? tvChartPalette() : {
            green: '#3FA87A', red: '#D66A6A', text: '#A6AEB6', grid: 'rgba(217,224,231,0.06)'
        };
        new Chart(document.getElementById('dowCanvas'), {
            type: 'bar',
            data: { labels: days, datasets: [{ data: agg.map(a => a.n ? +(a.pl / a.n).toFixed(2) : 0), backgroundColor: agg.map(a => (a.n && a.pl >= 0) ? pal.green : pal.red), borderRadius: 6 }] },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: pal.text } }, y: { grid: { color: pal.grid }, ticks: { color: pal.text, callback: v => '$' + v } } } }
        });
    }

    /* ---- quiet once-daily notifications ---- */
    async function quietNotifs() {
        const dateKey = typeof getLocalDateKey === 'function' ? getLocalDateKey : (d => new Date(d).toISOString().split('T')[0]);
        const today = dateKey(new Date());
        const dayKey = 'tv_notif_' + today;
        const key = window.tvScope ? window.tvScope.getAccountKey(dayKey) : dayKey;
        if (localStorage.getItem(key) || typeof db === 'undefined') return;
        localStorage.setItem(key, '1');
        const trades = await db.getAllTrades();
        const tPnl = trades.filter(t => dateKey(t.entryDate) === today).reduce((s, t) => s + (t.profitLoss || 0), 0);
        const accId = localStorage.getItem('tv_active_account_id');
        if (accId) {
            let a = (window.tvAccountsList || []).find(item => String(item.id) === String(accId)) || null;
            const u = (typeof tvUid === 'function') ? await tvUid() : null;
            if (!a && window.tvClient && u) {
                const res = await tvClient.from('trading_accounts').select('max_daily_loss,type').eq('id', accId).eq('user_id', u).maybeSingle();
                a = res.data || null;
            }
            if (a && a.type === 'funded' && a.max_daily_loss && tPnl <= -parseFloat(a.max_daily_loss)) return showToast('🛑 Daily loss limit reached — stop trading today.', 'error');
        }
        const goals = (typeof db.getAllGoals === 'function') ? await db.getAllGoals().catch(() => []) : [];
        const winsCount = trades.filter(t => t.profitLoss > 0).length;
        const goalCurrent = g => {
            if (g.type === 'trades') return trades.length;
            if (g.type === 'wins') return winsCount;
            if (g.current != null) return g.current;
            return Math.round(((g.progress || 0) / 100) * (g.target || 0));
        };
        const near = (goals || []).find(g => {
            const cur = goalCurrent(g);
            return g.target && cur >= g.target * 0.8 && cur < g.target;
        });
        if (near) {
            const cur = goalCurrent(near);
            return showToast(`🎯 Goal "${near.title || near.name || 'goal'}" is ${Math.round(cur / near.target * 100)}% complete!`);
        }
        if (new Date().getDay() === 5) {
            const reviews = (typeof db.getAllReviews === 'function') ? await db.getAllReviews().catch(() => []) : [];
            const wk = (reviews || []).filter(r => new Date(r.created_at || r.entryDate || 0) > new Date(Date.now() - 7 * 864e5));
            if (!wk.length) showToast('📝 Weekend: write your weekly review to lock in this week\'s lessons.');
        }
    }

    /* ---- delete my account (custom modal, no native confirm/prompt) ---- */
    function deleteAccountBtn() {
        const card = [...document.querySelectorAll('#settings .settings-card')].find(c => c.querySelector('h3') && c.querySelector('h3').textContent.includes('Data Management'));
        if (!card || document.getElementById('delAccBtn')) return;
        const b = document.createElement('button'); b.id = 'delAccBtn'; b.className = 'btn btn-danger';
        b.style.marginTop = '.6rem'; b.textContent = 'Delete My Account';
        card.appendChild(b);
        b.onclick = () => {
            const ov = document.getElementById('modalOverlay');
            if (!ov) return;
            ov.innerHTML = '';
            const modal = document.createElement('div');
            modal.className = 'modal';
            modal.style.maxWidth = '420px';
            modal.innerHTML = `
                <div class="modal-header"><h2>Delete Account</h2><button class="modal-close" id="delAccX">✕</button></div>
                <div class="modal-body">
                    <p style="margin-bottom:.85rem;color:var(--text-secondary);">Delete your account and all trading data? This cannot be undone.</p>
                    <div class="form-group">
                        <label>Type <strong>DELETE</strong> to confirm</label>
                        <input type="text" class="form-control" id="delAccInput" placeholder="DELETE" autocomplete="off">
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" id="delAccCancel">Cancel</button>
                    <button type="button" class="btn btn-danger" id="delAccConfirm">Delete Forever</button>
                </div>`;
            ov.appendChild(modal);
            ov.classList.add('active');
            const close = () => { ov.classList.remove('active'); ov.innerHTML = ''; };
            modal.querySelector('#delAccX').onclick = close;
            modal.querySelector('#delAccCancel').onclick = close;
            modal.querySelector('#delAccConfirm').onclick = async () => {
                const val = (modal.querySelector('#delAccInput').value || '').trim();
                if (val !== 'DELETE') {
                    showToast('Type DELETE to confirm', 'warning');
                    return;
                }
                const uid = (typeof tvUid === 'function') ? await tvUid() : null;
                if (uid && window.tvClient) {
                    try { await tvClient.rpc('delete_own_account'); } catch (e) {}
                    try { await tvClient.auth.signOut(); } catch (e) {}
                }
                window.tvProfile = null;
                window.tvUser = null;
                window.tvAccountsList = [];
                if (window.tvScope) window.tvScope.handleLogout();
                if (typeof window.tvClearSupabaseTokens === 'function') window.tvClearSupabaseTokens();
                close();
                location.href = 'index.html';
            };
        };
    }

    function boot() {
        planButton(); tradeQuickFilters(); deleteAccountBtn(); dowChart(); quietNotifs();
        if (typeof dashboard !== 'undefined' && !dashboard.__pfHooked) {
            dashboard.__pfHooked = true;
            const od = dashboard.loadDashboard.bind(dashboard);
            dashboard.loadDashboard = async function () { const r = await od(); quietNotifs(); return r; };
            if (dashboard.loadAnalytics) {
                const oa = dashboard.loadAnalytics.bind(dashboard);
                dashboard.loadAnalytics = async function () {
                    const old = document.getElementById('dowCard');
                    if (old) old.remove();
                    const r = await oa(); dowChart(); return r;
                };
            }
        }
    }
    if (document.readyState === 'complete') setTimeout(boot, 400);
    else window.addEventListener('load', () => setTimeout(boot, 400));
    const mc = document.getElementById('mainContent');
    if (mc) new MutationObserver(() => { if (mc.style.display === 'block') { planButton(); tradeQuickFilters(); deleteAccountBtn(); } }).observe(mc, { attributes: true, attributeFilter: ['style'] });
})();
