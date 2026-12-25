// ============ TradeVault Platform Pack ============
(function () {
    const st = document.createElement('style');
    st.textContent = `
        .acc-sum { padding: .7rem .9rem; margin-bottom: .5rem; border-radius: 12px; background: rgba(217,224,231,.06); border: 1px solid rgba(217,224,231,.16); font-size: .72rem; color: var(--text-secondary); display: flex; justify-content: space-between; gap: .5rem; flex-wrap: wrap; }
        .acc-sum b { color: var(--text-primary); }
        .pf-btnrow { display: flex; gap: .5rem; flex-wrap: wrap; margin: .8rem 0; }
        .plan-view { margin-top: .6rem; padding: .7rem .9rem; border-radius: 12px; background: rgba(46,189,133,.07); border: 1px solid rgba(46,189,133,.3); font-size: .75rem; color: var(--text-secondary); white-space: pre-wrap; display: none; }
    `;
    document.head.appendChild(st);
    const wait = () => new Promise(r => {
        if (window.tvClient || window.__tvClientResolved) return r();
        const done = () => r();
        window.addEventListener('tv-client-ready', done, { once: true });
        window.addEventListener('tv-client-done', done, { once: true });
        setTimeout(done, 950);
    });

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

    /* ---- extra achievements (appended to existing grid on profile page only) ---- */
    const profileRight = document.querySelector('.profile-right');
    if (profileRight) new MutationObserver(async () => {
        const grid = profileRight.querySelector('.badge-grid');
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
        const PF_SVG = {
            hundred: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/><circle cx="6" cy="6" r="2"/></svg>',
            medal: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>',
            flame: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
            cal: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="m9 16 2 2 4-4"/></svg>',
            shield: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>'
        };
        [[PF_SVG.hundred, '100 Trades', 'Record 100 trades', trades.length >= 100],
         [PF_SVG.medal, '10 Wins', 'Book 10 winning trades', wins >= 10],
         [PF_SVG.flame, '7 Streak', '7 winning trades in a row', maxW >= 7],
         [PF_SVG.cal, 'Green Month', 'Finish any month profitable', profMonth],
         [PF_SVG.shield, 'Clean Week', '7 days trading, zero rule breaks', cleanWeek]
        ].forEach(([i, t, d, ok]) => grid.insertAdjacentHTML('beforeend', `<div class="ach ${ok ? 'unlocked' : ''}" title="${d}"><div class="ico">${i}</div><span>${t}</span></div>`));
    }).observe(profileRight, { childList: true });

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
        const PLAN_ICO = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6"/><path d="M9 16h6"/></svg>';
        ov.innerHTML = `<div class="acc-modal"><h2 style="display:flex;align-items:center;gap:.5rem;">${PLAN_ICO}<span>My Trading Plan</span></h2><form id="plForm"><div class="acc-grid">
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
            window.__tvPlan = plan; ov.remove(); showToast('Trading plan saved');
        };
        window.__tvPlan = p;
    }
    function planButton() {
        const hdr = document.querySelector('#journal .section-header');
        if (!hdr || document.getElementById('planBtn')) return;
        const PLAN_ICO = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6"/><path d="M9 16h6"/></svg>';
        const b = document.createElement('button'); b.id = 'planBtn'; b.className = 'btn btn-secondary';
        b.innerHTML = `${PLAN_ICO}<span>Trading Plan</span>`; b.onclick = openPlan;
        const actions = hdr.querySelector('.header-actions');
        const addBtn = hdr.querySelector('#addTradeBtn');
        if (actions && addBtn) actions.insertBefore(b, addBtn);
        else if (actions) actions.prepend(b);
        else hdr.appendChild(b);
    }
    const ovModalRoot = document.getElementById('modalOverlay');
    if (ovModalRoot) new MutationObserver(() => {
        const form = document.getElementById('tradeForm');
        if (!form || form.querySelector('#planPeek')) return;
        const PLAN_ICO = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6"/><path d="M9 16h6"/></svg>';
        const wrap = document.createElement('div'); wrap.id = 'planPeek';
        wrap.style.cssText = 'margin-bottom:.65rem;';
        wrap.innerHTML = `<button type="button" class="btn btn-text" id="planPeekBtn" style="min-height:auto;padding:.25rem .5rem;font-size:.78rem;display:inline-flex;align-items:center;gap:.35rem;">${PLAN_ICO}<span>View my trading plan</span></button><div class="plan-view" id="planView"></div>`;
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
    }).observe(ovModalRoot, { childList: true });

    /* ---- Review quick filters ---- */
    function reviewFilters() {
        const sec = document.getElementById('reviews');
        if (!sec || document.getElementById('pfRevRow')) return;
        const row = document.createElement('div'); row.id = 'pfRevRow'; row.className = 'pf-btnrow';
        row.innerHTML = `<button class="btn btn-secondary" data-f="losers">My losers</button><button class="btn btn-secondary" data-f="rules">Rule breaks</button><button class="btn btn-secondary" data-f="fomo">FOMO trades</button><button class="btn btn-secondary" data-f="best">Best strategy</button><button class="btn btn-secondary" data-f="clear">Clear filter</button>`;
        sec.querySelector('.section-header').after(row);
        row.onclick = async e => {
            const b = e.target.closest('button'); if (!b) return;
            const f = b.dataset.f;
            if (f === 'clear') window.tvTradeFilterFn = null;
            else if (f === 'losers') window.tvTradeFilterFn = t => t.profitLoss < 0;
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
            if (typeof app !== 'undefined' && typeof app.navigateTo === 'function') {
                app.navigateTo('trades');
            } else {
                const nav = document.querySelector('.nav-item[data-section="trades"]');
                if (nav) nav.click();
            }
            setTimeout(() => { if (typeof trades !== 'undefined') trades.loadTrades(); }, 80);
        };
    }

    /* ---- day-of-week analytics ---- */
    let dowSeq = 0;
    async function dowChart() {
        const sec = document.getElementById('analytics');
        const grid = sec ? sec.querySelector('.analytics-full-grid') : null;
        if (!sec || !sec.classList.contains('active') || !grid || typeof Chart === 'undefined' || typeof db === 'undefined') return;
        const seq = ++dowSeq;
        const existingCanvas = document.getElementById('dowCanvas');
        if (existingCanvas && typeof Chart.getChart === 'function') {
            const prevChart = Chart.getChart(existingCanvas);
            if (prevChart) prevChart.destroy();
        }
        const existing = document.getElementById('dowCard');
        if (existing) existing.remove();
        const trades = await db.getAllTrades();
        if (seq !== dowSeq || !trades.length || !sec.classList.contains('active')) return;
        const stale = document.getElementById('dowCard');
        if (stale) stale.remove();
        const parseDate = typeof parseLocalDate === 'function' ? parseLocalDate : (d => new Date(d));
        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const agg = days.map(() => ({ n: 0, pl: 0 }));
        trades.forEach(t => { const dt = parseDate(t.entryDate); if (!isNaN(dt.getTime())) { const d = dt.getDay(); agg[d].n++; agg[d].pl += t.profitLoss || 0; } });
        const values = agg.map(a => a.n ? +(a.pl / a.n).toFixed(2) : 0);
        const allZero = values.every(v => v === 0);
        grid.insertAdjacentHTML('beforeend', '<div class="chart-container" id="dowCard"><h3>Avg P/L by Day of Week</h3><div class="chart-canvas-wrap"><canvas id="dowCanvas"></canvas></div></div>');
        const pal = typeof tvChartPalette === 'function' ? tvChartPalette() : {
            green: '#34D399', red: '#F87171', barPosTop: '#34D399', barPosBottom: 'rgba(16,185,129,0.48)',
            barNegTop: '#F87171', barNegBottom: 'rgba(239,68,68,0.48)', axisText: '#CBD5E1',
            grid: 'rgba(217,224,231,0.085)', zeroGrid: 'rgba(217,224,231,0.24)'
        };
        const dpr = typeof tvChartDpr === 'function' ? tvChartDpr() : Math.min(3, Math.max(2, window.devicePixelRatio || 1));
        const axisFmt = typeof tvAxisMoney === 'function'
            ? tvAxisMoney
            : (v => (Number(v) < 0 ? '-$' : '$') + Math.round(Math.abs(Number(v) || 0)).toLocaleString('en-US'));
        const axisFont = { family: "'Inter', -apple-system, sans-serif", size: 12, weight: '600' };
        const canvas = document.getElementById('dowCanvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const bg = agg.map(a => {
            const grad = ctx.createLinearGradient(0, 0, 0, 260);
            if (!a.n || a.pl >= 0) {
                grad.addColorStop(0, pal.barPosTop || pal.green);
                grad.addColorStop(1, pal.barPosBottom || pal.green);
            } else {
                grad.addColorStop(0, pal.barNegTop || pal.red);
                grad.addColorStop(1, pal.barNegBottom || pal.red);
            }
            return grad;
        });
        new Chart(ctx, {
            type: 'bar',
            data: { labels: days, datasets: [{ data: values, backgroundColor: bg, borderRadius: 9, borderSkipped: false }] },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                devicePixelRatio: dpr,
                animation: { duration: 580, easing: 'easeOutQuart' },
                plugins: {
                    legend: { display: false },
                    tooltip: { callbacks: { label: c => ' Avg: ' + formatCurrency(c.parsed.y) } }
                },
                scales: {
                    x: { grid: { display: false }, border: { display: false }, ticks: { color: pal.axisText || pal.text, font: axisFont, padding: 8 } },
                    y: {
                        grid: {
                            color: c => (c.tick && c.tick.value === 0 ? (pal.zeroGrid || pal.grid) : pal.grid),
                            lineWidth: c => (c.tick && c.tick.value === 0 ? 1.4 : 1)
                        },
                        border: { display: false },
                        grace: '12%',
                        suggestedMin: allZero ? -10 : undefined,
                        suggestedMax: allZero ? 10 : undefined,
                        ticks: { color: pal.axisText || pal.text, font: axisFont, padding: 8, maxTicksLimit: 5, callback: v => axisFmt(v) }
                    }
                }
            }
        });
    }

    /* ---- quiet once-daily notifications ---- */
    async function quietNotifs() {
        const mc = document.getElementById('mainContent');
        if (!mc || mc.style.display === 'none' || typeof db === 'undefined') return;
        const uidCheck = (typeof tvUid === 'function') ? await tvUid() : null;
        if (!uidCheck) return;
        const dateKey = typeof getLocalDateKey === 'function' ? getLocalDateKey : (d => new Date(d).toISOString().split('T')[0]);
        const today = dateKey(new Date());
        const dayKey = 'tv_notif_' + today;
        const key = window.tvScope ? window.tvScope.getAccountKey(dayKey) : dayKey;
        if (localStorage.getItem(key)) return;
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
            if (a && a.type === 'funded' && a.max_daily_loss && tPnl <= -parseFloat(a.max_daily_loss)) return showToast('Daily loss limit reached — stop trading today.', 'error');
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
            return showToast(`Goal "${near.title || near.name || 'goal'}" is ${Math.round(cur / near.target * 100)}% complete`);
        }
        if (new Date().getDay() === 5) {
            const reviews = (typeof db.getAllReviews === 'function') ? await db.getAllReviews().catch(() => []) : [];
            const wk = (reviews || []).filter(r => new Date(r.created_at || r.entryDate || 0) > new Date(Date.now() - 7 * 864e5));
            if (!wk.length) showToast('Weekend: write your weekly review to lock in this week\'s lessons.');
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
        planButton(); reviewFilters(); deleteAccountBtn(); quietNotifs();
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
    if (document.readyState !== 'loading') boot();
    else window.addEventListener('DOMContentLoaded', boot);
    const mc = document.getElementById('mainContent');
    if (mc) new MutationObserver(() => { if (mc.style.display === 'block') { planButton(); reviewFilters(); deleteAccountBtn(); } }).observe(mc, { attributes: true, attributeFilter: ['style'] });
})();
