// ============ TradeVault Trades Module v3 — grades + unified flow ============
(function () {
    const st = document.createElement('style');
    st.textContent = `
        .tf-sec { margin: 1.1rem 0 .6rem; font-size: .72rem; text-transform: uppercase; letter-spacing: .06em; color: var(--text-secondary); }
        .tf-sec small { color: var(--text-tertiary); text-transform: none; letter-spacing: 0; }
        .tf-calc { padding: .6rem .9rem; border-radius: 12px; background: rgba(217,224,231,.06); border: 1px solid rgba(107,115,125,.35); font-size: .78rem; color: var(--text-secondary); margin-bottom: .9rem; }
        .tf-mistakes { display: flex; gap: .9rem; flex-wrap: wrap; margin: .4rem 0 .2rem; }
        .tf-mk { display: flex; align-items: center; gap: .4rem; font-size: .78rem; color: var(--text-secondary); cursor: pointer; }
        .tf-mk input { accent-color: #D9E0E7; }
        .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: .9rem; }
        @media (max-width: 640px) { .form-grid { grid-template-columns: 1fr; } }
    `;
    document.head.appendChild(st);

    const trades = {
        filters: { search: '', asset: 'all', strategy: 'all', result: 'all', session: 'all', dir: 'all', grade: 'all', from: '', to: '' },
        page: 1, perPage: 10,

        async all() { let t = await db.getAllTrades(); if (window.tvTradeFilterFn) t = t.filter(window.tvTradeFilterFn); return t; },

        applyFilters(list) {
            const f = this.filters;
            return list.filter(t => {
                if (f.search && !((t.symbol || '') + ' ' + (t.strategy || '') + ' ' + (t.tags || '')).toLowerCase().includes(f.search.toLowerCase())) return false;
                if (f.asset && f.asset !== 'all' && t.symbol !== f.asset) return false;
                if (f.strategy && f.strategy !== 'all' && t.strategy !== f.strategy) return false;
                if (f.result === 'win' && !(t.profitLoss > 0)) return false;
                if (f.result === 'loss' && !(t.profitLoss < 0)) return false;
                if (f.session && f.session !== 'all' && t.session !== f.session) return false;
                if (f.dir && f.dir !== 'all' && t.direction !== f.dir) return false;
                if (f.grade && f.grade !== 'all' && (t.tradeGrade || '') !== f.grade) return false;
                if (f.from && new Date(t.entryDate) < new Date(f.from)) return false;
                if (f.to && new Date(t.entryDate) > new Date(f.to + 'T23:59:59')) return false;
                return true;
            });
        },

        async loadTrades() {
            this.ensureFilters();
            this.ensureHeader();
            const rawAll = await this.all();
            await this.populateFilterOptions(rawAll);
            const list = this.applyFilters(rawAll).sort((a, b) => new Date(b.entryDate) - new Date(a.entryDate));
            const jg = document.getElementById('journalGrid');
            if (jg) jg.innerHTML = list.length ? list.slice(0, 12).map(t => this.cardHTML(t)).join('') : '<div class="empty-state"><h3>No trades yet</h3><p>Start building your trading history and your performance insights will appear here.</p></div>';
            const tb = document.querySelector('#tradesTableBody') || document.querySelector('.trades-table tbody');
            const pages = Math.max(1, Math.ceil(list.length / this.perPage));
            if (this.page > pages) this.page = pages;
            const slice = list.slice((this.page - 1) * this.perPage, this.page * this.perPage);
            if (tb) tb.innerHTML = slice.length ? slice.map(t => this.rowHTML(t)).join('') : '<tr><td colspan="11" style="text-align:center;padding:2rem;color:var(--text-tertiary);">No trades match your filters.</td></tr>';
            const pg = document.getElementById('pagination') || document.getElementById('tradesPagination');
            if (pg) pg.innerHTML = pages > 1 ? `<button class="btn btn-text" ${this.page === 1 ? 'disabled' : ''} onclick="trades.goto(${this.page - 1})">←</button><span style="font-size:.8rem;color:var(--text-secondary);">Page ${this.page} / ${pages}</span><button class="btn btn-text" ${this.page === pages ? 'disabled' : ''} onclick="trades.goto(${this.page + 1})">→</button>` : '';
        },
        goto(p) { this.page = p; this.loadTrades(); },

        ensureHeader() {
            const thr = document.querySelector('.trades-table thead tr');
            if (!thr || thr.querySelector('th[data-grade]')) return;
            const res = [...thr.children].find(th => /result/i.test(th.textContent));
            const th = document.createElement('th'); th.textContent = 'Grade'; th.dataset.grade = '1';
            if (res) thr.insertBefore(th, res); else thr.appendChild(th);
        },

        cardHTML(t) {
            const g = t.tradeGrade ? `<span class="grade-badge grade-${t.tradeGrade}">${t.tradeGrade}</span>` : '';
            const qid = `'${String(t.id).replace(/'/g, "\\'")}'`;
            return `<div class="trade-card ${t.profitLoss >= 0 ? 'win' : 'loss'}" onclick="trades.showTradeDetail(${qid})">
                <div class="trade-card-header"><span class="trade-symbol">${t.symbol} ${g}</span><span class="trade-pl ${t.profitLoss >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(t.profitLoss)}</span></div>
                <div class="trade-card-body"><div class="trade-meta"><span class="badge ${t.direction === 'long' ? 'badge-long' : 'badge-short'}">${t.direction}</span><span>${t.strategy || 'No strategy'}</span><span>${t.session || ''}</span></div></div>
                <div class="trade-card-footer"><span>${formatDate(t.entryDate)}</span><span class="${t.profitLoss >= 0 ? 'text-success' : 'text-danger'}">${t.profitLoss >= 0 ? 'WIN' : 'LOSS'}</span></div></div>`;
        },
        rowHTML(t) {
            const g = t.tradeGrade || '';
            const qid = `'${String(t.id).replace(/'/g, "\\'")}'`;
            return `<tr style="cursor:pointer" onclick="trades.showTradeDetail(${qid})">
                <td>${formatDate(t.entryDate)}</td><td><strong>${t.symbol}</strong></td>
                <td><span class="badge ${t.direction === 'long' ? 'badge-long' : 'badge-short'}">${t.direction}</span></td>
                <td>${t.entryPrice ?? '—'}</td><td>${t.exitPrice ?? '—'}</td>
                <td class="${t.profitLoss >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(t.profitLoss)}</td>
                <td>${t.rMultiple ?? '—'}R</td><td>${t.strategy || '—'}</td>
                <td>${g ? `<span class="grade-badge grade-${g}">${g}</span>` : '—'}</td>
                <td><span class="badge ${t.profitLoss >= 0 ? 'badge-long' : 'badge-short'}">${t.profitLoss >= 0 ? 'WIN' : 'LOSS'}</span></td>
                <td><button class="table-action-btn" title="Edit" onclick="event.stopPropagation();trades.showTradeModal(${qid})">✎</button> <button class="table-action-btn" title="Delete" onclick="event.stopPropagation();trades.deleteTrade(${qid})">🗑</button></td></tr>`;
        },

        async populateFilterOptions(all) {
            const assetSel = document.getElementById('filterAsset');
            if (assetSel) {
                const cur = this.filters.asset || 'all';
                const syms = [...new Set((all || []).map(t => t.symbol).filter(Boolean))].sort();
                assetSel.innerHTML = `<option value="all">All Assets</option>` + syms.map(s => `<option value="${s}">${s}</option>`).join('');
                assetSel.value = syms.includes(cur) ? cur : 'all';
                this.filters.asset = assetSel.value;
            }
            const stratSel = document.getElementById('filterStrategy');
            if (stratSel) {
                const cur = this.filters.strategy || 'all';
                const savedStrats = (typeof db !== 'undefined' && db.getAllStrategies) ? await db.getAllStrategies() : [];
                const strs = [...new Set([
                    ...(all || []).map(t => t.strategy).filter(Boolean),
                    ...(savedStrats || []).map(s => s.name).filter(Boolean)
                ])].sort();
                stratSel.innerHTML = `<option value="all">All Strategies</option>` + strs.map(s => `<option value="${s}">${s}</option>`).join('');
                stratSel.value = strs.includes(cur) ? cur : 'all';
                this.filters.strategy = stratSel.value;
            }
        },

        ensureFilters() {
            const bar = document.querySelector('#trades .filters-bar');
            if (!bar) return;
            if (!bar.dataset.v2) {
                bar.dataset.v2 = '1';
                const tagBar = document.getElementById('tvTagBar');
                bar.innerHTML = '';
                if (tagBar) bar.appendChild(tagBar);
                bar.insertAdjacentHTML('beforeend', `
                    <select class="filter-select" id="filterAsset"><option value="all">All Assets</option></select>
                    <select class="filter-select" id="filterStrategy"><option value="all">All Strategies</option></select>
                    <select class="filter-select" id="filterResult"><option value="all">Win & Loss</option><option value="win">Wins only</option><option value="loss">Losses only</option></select>
                    <select class="filter-select" id="filterGrade"><option value="all">All Grades</option><option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option><option value="F">F</option></select>
                    <select class="filter-select" id="filterSession"><option value="all">All Sessions</option><option value="London">London</option><option value="New York">New York</option><option value="Asian">Asian</option></select>
                    <select class="filter-select" id="filterDirection"><option value="all">Long & Short</option><option value="long">Long</option><option value="short">Short</option></select>
                    <input type="date" id="filterFrom" title="From date">
                    <input type="date" id="filterTo" title="To date">
                    <button type="button" class="btn btn-text" id="clearFiltersBtn">Clear Filters</button>`);
                const bind = (id, key) => {
                    const el = document.getElementById(id);
                    if (!el) return;
                    const ev = el.tagName === 'INPUT' && el.type === 'text' ? 'oninput' : 'onchange';
                    el[ev] = () => { this.filters[key] = el.value || 'all'; this.page = 1; this.loadTrades(); };
                };
                const searchEl = document.getElementById('tradeSearch');
                if (searchEl) searchEl.oninput = () => { this.filters.search = searchEl.value; this.page = 1; this.loadTrades(); };
                bind('filterAsset', 'asset');
                bind('filterStrategy', 'strategy');
                bind('filterResult', 'result');
                bind('filterGrade', 'grade');
                bind('filterSession', 'session');
                bind('filterDirection', 'dir');
                const fromEl = document.getElementById('filterFrom');
                if (fromEl) fromEl.onchange = () => { this.filters.from = fromEl.value; this.page = 1; this.loadTrades(); };
                const toEl = document.getElementById('filterTo');
                if (toEl) toEl.onchange = () => { this.filters.to = toEl.value; this.page = 1; this.loadTrades(); };

                const clearBtn = document.getElementById('clearFiltersBtn');
                if (clearBtn) clearBtn.onclick = () => {
                    this.filters = { search: '', asset: 'all', strategy: 'all', result: 'all', session: 'all', dir: 'all', grade: 'all', from: '', to: '' };
                    window.tvTagFilter = null;
                    window.tvTradeFilterFn = null;
                    if (searchEl) searchEl.value = '';
                    ['filterAsset', 'filterStrategy', 'filterResult', 'filterGrade', 'filterSession', 'filterDirection'].forEach(id => {
                        const el = document.getElementById(id);
                        if (el) el.value = 'all';
                    });
                    if (fromEl) fromEl.value = '';
                    if (toEl) toEl.value = '';
                    this.page = 1;
                    if (typeof app !== 'undefined' && typeof app.init === 'function') app.init();
                    else this.loadTrades();
                };
            }
        },

        async showTradeModal(id) {
            const ov = document.getElementById('modalOverlay');
            if (!ov || ov.classList.contains('active')) return;
            let t = null;
            if (id) t = (await db.getAllTrades()).find(x => String(x.id) === String(id)) || null;
            const em = ['Confident', 'Calm', 'Patient', 'FOMO', 'Fear', 'Greedy', 'Anxious', 'Disciplined'];
            const opt = (arr, cur) => `<option value=""></option>` + arr.map(o => `<option ${o === cur ? 'selected' : ''}>${o}</option>`).join('');
            const v = k => t ? (t[k] ?? '') : '';
            ov.innerHTML = `<div class="modal"><div class="modal-header"><h2>${t ? 'Edit' : 'Add'} Trade</h2><button class="modal-close" onclick="app.closeModal()">✕</button></div>
            <div class="modal-body"><form id="tradeForm">
              <h5 class="tf-sec">Basic</h5>
              <div class="form-grid">
                <div class="form-group"><label>Symbol *</label><input class="form-control" name="symbol" required value="${v('symbol')}" placeholder="XAUUSD"></div>
                <div class="form-group"><label>Direction</label><select class="form-control" name="direction"><option value="long" ${t && t.direction === 'long' ? 'selected' : ''}>Long</option><option value="short" ${t && t.direction === 'short' ? 'selected' : ''}>Short</option></select></div>
                <div class="form-group"><label>Date *</label><input class="form-control" type="date" name="entryDate" required value="${t ? t.entryDate : new Date().toISOString().split('T')[0]}"></div>
                <div class="form-group"><label>Session</label><select class="form-control" name="session">${opt(['London', 'New York', 'Asian'], t && t.session)}</select></div>
                <div class="form-group"><label>Timeframe</label><select class="form-control" name="timeframe">${opt(['M5', 'M15', 'M30', 'H1', 'H4', 'D1'], t && t.timeframe)}</select></div>
                <div class="form-group"><label>Leverage</label><input class="form-control" type="number" step="any" name="leverage" value="${v('leverage')}" placeholder="100"></div>
                <div class="form-group"><label>Entry Price</label><input class="form-control" type="number" step="any" name="entryPrice" value="${v('entryPrice')}"></div>
                <div class="form-group"><label>Stop Loss</label><input class="form-control" type="number" step="any" name="stopLoss" value="${v('stopLoss')}"></div>
                <div class="form-group"><label>Take Profit</label><input class="form-control" type="number" step="any" name="takeProfit" value="${v('takeProfit')}"></div>
                <div class="form-group"><label>Exit Price</label><input class="form-control" type="number" step="any" name="exitPrice" value="${v('exitPrice')}"></div>
                <div class="form-group"><label>Position Size</label><input class="form-control" type="number" step="any" name="positionSize" value="${v('positionSize')}"></div>
              </div>
              <h5 class="tf-sec">Financial <small>(auto-calculated)</small></h5>
              <div class="tf-calc" id="tfCalc">Risk: — · Reward: — · R:R: — · Risk %: —</div>
              <div class="form-grid">
                <div class="form-group"><label>Fees / Commission</label><input class="form-control" type="number" step="any" name="fees" value="${v('fees')}"></div>
                <div class="form-group"><label>Swap</label><input class="form-control" type="number" step="any" name="swap" value="${v('swap')}"></div>
                <div class="form-group"><label>Actual P&L ($) *</label><input class="form-control" type="number" step="any" name="profitLoss" required value="${v('profitLoss')}"></div>
                <div class="form-group"><label>R Multiple</label><input class="form-control" type="number" step="any" name="rMultiple" value="${v('rMultiple')}"></div>
              </div>
              <h5 class="tf-sec">Strategy & Setup</h5>
              <div class="form-grid">
                <div class="form-group"><label>Strategy</label><input class="form-control" name="strategy" list="tvStratList" value="${v('strategy')}"><datalist id="tvStratList"></datalist></div>
                <div class="form-group"><label>Setup Type</label><input class="form-control" name="setupType" value="${v('setupType')}" placeholder="Breakout, Pullback…"></div>
                <div class="form-group"><label>Market Condition</label><select class="form-control" name="marketCondition">${opt(['Trending', 'Ranging', 'Volatile', 'Quiet'], t && t.marketCondition)}</select></div>
                <div class="form-group"><label>Entry Reason</label><input class="form-control" name="entryReason" value="${v('entryReason')}"></div>
                <div class="form-group"><label>Exit Reason</label><input class="form-control" name="exitReason" value="${v('exitReason')}"></div>
              </div>
              <h5 class="tf-sec">Psychology</h5>
              <div class="form-grid">
                <div class="form-group"><label>Emotion Before</label><select class="form-control" name="emotionBefore">${opt(em, t && t.emotionBefore)}</select></div>
                <div class="form-group"><label>Emotion During</label><select class="form-control" name="emotionDuring">${opt(em, t && t.emotionDuring)}</select></div>
                <div class="form-group"><label>Emotion After</label><select class="form-control" name="emotionAfter">${opt(em, t && t.emotionAfter)}</select></div>
                <div class="form-group"><label>Confidence (1-10)</label><input class="form-control" type="number" min="1" max="10" name="confidence" value="${v('confidence')}"></div>
                <div class="form-group"><label>Discipline (1-10)</label><input class="form-control" type="number" min="1" max="10" name="discipline" value="${v('discipline')}"></div>
              </div>
              <div class="tf-mistakes">
                ${['FOMO', 'Revenge', 'Overtrading', 'Fear', 'Greed', 'Impatience'].map(m => `<label class="tf-mk"><input type="checkbox" value="${m}" ${t && (t.mistakes || '').includes(m) ? 'checked' : ''}> ${m}</label>`).join('')}
                <label class="tf-mk"><input type="checkbox" name="ruleBroken" ${t && t.ruleBroken ? 'checked' : ''}> ⚠️ Broke my rules</label>
              </div>
              <h5 class="tf-sec">Screenshots</h5>
              <div class="form-group"><input type="file" accept="image/*" multiple id="tfShots" style="font-size:.8rem;"><div id="tfShotPrev" style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.5rem;"></div></div>
              <h5 class="tf-sec">Journal</h5>
              <div class="form-group"><textarea class="form-control" name="notes" rows="5" placeholder="Why did I enter? What did I expect? What happened?">${v('notes')}</textarea>
              <button type="button" class="btn btn-text" id="tfTemplate" style="min-height:auto;padding:.3rem .6rem;margin-top:.4rem;">📝 Use 6-question template</button></div>
            </form></div>
            <div class="modal-footer"><button class="btn btn-secondary" onclick="app.closeModal()">Cancel</button><button class="btn btn-primary" id="tfSave">${t ? 'Save Changes' : 'Add Trade'}</button></div></div>`;
            ov.classList.add('active');
            this.bindForm(t);
        },

        bindForm(t) {
            const form = document.getElementById('tradeForm');
            const calc = async () => {
                const g = n => { const val = parseFloat(form.querySelector(`[name="${n}"]`)?.value); return isNaN(val) ? null : val; };
                const entry = g('entryPrice'), stop = g('stopLoss'), tp = g('takeProfit'), size = g('positionSize'), pl = g('profitLoss');
                let bal = typeof window.tvGetStartingBalance === 'function' ? window.tvGetStartingBalance() : (parseFloat(localStorage.getItem('tv_starting_balance')) || 0);
                const accId = localStorage.getItem('tv_active_account_id');
                if (accId && window.tvClient && typeof tvUid === 'function' && await tvUid()) {
                    try {
                        const { data: a } = await tvClient.from('trading_accounts').select('starting_balance').eq('id', accId).single();
                        if (a) bal = parseFloat(a.starting_balance) || bal;
                    } catch (e) {}
                }
                const risk = (entry != null && stop != null && size != null) ? Math.abs(entry - stop) * size : null;
                const rew = (entry != null && tp != null && size != null) ? Math.abs(tp - entry) * size : null;
                const rr = (risk && rew) ? (rew / risk).toFixed(2) : null;
                const rp = (risk && bal > 0) ? (risk / bal * 100).toFixed(2) : null;
                const el = document.getElementById('tfCalc');
                if (el) el.innerHTML = `Risk: <strong>${risk != null ? formatCurrency(risk) : '—'}</strong> · Reward: <strong>${rew != null ? formatCurrency(rew) : '—'}</strong> · R:R: <strong>${rr ?? '—'}</strong> · Risk: <strong>${rp != null ? rp + '%' : '—'}</strong>`;
                form.dataset.risk = risk ?? ''; form.dataset.reward = rew ?? ''; form.dataset.riskPct = rp ?? '';
                const rIn = form.querySelector('[name="rMultiple"]');
                if (risk && pl != null && document.activeElement !== rIn) rIn.value = (pl / risk).toFixed(2);
            };
            ['entryPrice', 'stopLoss', 'takeProfit', 'positionSize', 'profitLoss'].forEach(n => { const el = form.querySelector(`[name="${n}"]`); if (el) el.oninput = calc; });
            calc();
            (async () => { if (typeof db !== 'undefined') { const s = await db.getAllStrategies(); const dl = document.getElementById('tvStratList'); if (dl) (s || []).forEach(x => dl.insertAdjacentHTML('beforeend', `<option value="${x.name}">`)); } })();
            document.getElementById('tfTemplate').onclick = () => {
                const ta = form.querySelector('[name="notes"]');
                if (ta.value.trim()) return showToast('Notes already has content', 'warning');
                ta.value = 'Why did I enter?\n\nWhat did I expect?\n\nWhat actually happened?\n\nWhat did I do correctly?\n\nWhat did I do wrong?\n\nWhat will I do differently next time?\n';
            };
            const prev = document.getElementById('tfShotPrev');
            const existing = (t && t.screenshots) || [];
            const thumbs = existing.map(u => `<img src="${u}" style="width:64px;height:48px;object-fit:cover;border-radius:8px;">`).join('');
            prev.innerHTML = thumbs;
            document.getElementById('tfShots').onchange = e => { prev.innerHTML = thumbs + [...e.target.files].map(() => `<div class="skel" style="width:64px;height:48px;"></div>`).join(''); };
            const btn = document.getElementById('tfSave');
            btn.onclick = async () => {
                if (btn.disabled) return;
                btn.disabled = true; btn.textContent = 'Saving…';
                try { await this.save(form, t, existing); } finally { btn.disabled = false; btn.textContent = t ? 'Save Changes' : 'Add Trade'; }
            };
        },

        readFileAsDataURL(file) {
            return new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => resolve(null);
                reader.readAsDataURL(file);
            });
        },

        async save(form, t, existingShots) {
            if (!form.reportValidity()) return;
            const fd = new FormData(form);
            const d = Object.fromEntries(fd.entries());
            ['entryPrice', 'exitPrice', 'stopLoss', 'takeProfit', 'positionSize', 'leverage', 'fees', 'swap', 'profitLoss', 'rMultiple', 'confidence', 'discipline'].forEach(k => { if (d[k] !== '' && d[k] != null) d[k] = parseFloat(d[k]); else delete d[k]; });
            d.mistakes = [...form.querySelectorAll('.tf-mk input:checked:not([name="ruleBroken"])')].map(i => i.value).join(', ');
            d.ruleBroken = form.querySelector('[name="ruleBroken"]').checked;
            d.riskAmount = parseFloat(form.dataset.risk) || null;
            d.riskPct = parseFloat(form.dataset.riskPct) || null;
            d.potentialProfit = parseFloat(form.dataset.reward) || null;
            const files = [...document.getElementById('tfShots').files];
            let shots = [...existingShots];
            const uid = typeof tvUid === 'function' ? await tvUid() : null;
            for (const f of files) {
                try {
                    if (uid && window.tvClient) {
                        const path = `${Date.now()}-${Math.random().toString(36).slice(2)}-${f.name}`;
                        const { error } = await tvClient.storage.from('screenshots').upload(path, f);
                        if (!error) {
                            shots.push(tvClient.storage.from('screenshots').getPublicUrl(path).data.publicUrl);
                            continue;
                        }
                    }
                    const dataUrl = await this.readFileAsDataURL(f);
                    if (dataUrl) shots.push(dataUrl);
                } catch (e) { console.warn(e); }
            }
            d.screenshots = shots;
            if (t) await db.updateTrade(Object.assign({}, d, { id: t.id }));
            else await db.addTrade(d);
            app.closeModal();
            showToast(t ? 'Trade updated ✅' : 'Trade added ✅');
            if (typeof app !== 'undefined') app.init();
        },

        async showTradeDetail(id) {
            const ov = document.getElementById('modalOverlay');
            if (!ov || ov.classList.contains('active')) return;
            const t = (await db.getAllTrades()).find(x => String(x.id) === String(id));
            if (!t) return;
            const qid = `'${String(t.id).replace(/'/g, "\\'")}'`;
            const row = (k, val) => `<div><strong>${k}:</strong> ${val ?? '—'}</div>`;
            ov.innerHTML = `<div class="modal"><div class="modal-header"><h2>${t.symbol} · ${t.direction}</h2><button class="modal-close" onclick="app.closeModal()">✕</button></div>
            <div class="modal-body"><div class="trade-detail">
              <div class="trade-detail-section"><h4>Trade</h4><div class="trade-detail-grid">
                ${row('Date', formatDate(t.entryDate))}${row('Session', t.session)}${row('Timeframe', t.timeframe)}${row('Entry', t.entryPrice)}${row('Stop', t.stopLoss)}${row('Target', t.takeProfit)}${row('Exit', t.exitPrice)}${row('Size', t.positionSize)}${row('Leverage', t.leverage)}${row('Fees', t.fees)}${row('Swap', t.swap)}${row('P&L', `<span class="${t.profitLoss >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(t.profitLoss)}</span>`)}${row('R', t.rMultiple)}
              </div></div>
              <div class="trade-detail-section"><h4>Strategy & Mind</h4><div class="trade-detail-grid">
                ${row('Strategy', t.strategy)}${row('Setup', t.setupType)}${row('Condition', t.marketCondition)}${row('Entry reason', t.entryReason)}${row('Exit reason', t.exitReason)}${row('Before', t.emotionBefore)}${row('During', t.emotionDuring)}${row('After', t.emotionAfter)}${row('Confidence', t.confidence)}${row('Discipline', t.discipline)}${row('Mistakes', t.mistakes || 'None')}${row('Rules broken', t.ruleBroken ? '⚠️ YES' : '✅ No')}${row('Grade', t.tradeGrade || '—')}
              </div></div>
              ${t.notes ? `<div class="trade-detail-section"><h4>Journal</h4><p style="white-space:pre-wrap;font-size:.85rem;color:var(--text-secondary);">${t.notes}</p></div>` : ''}
              ${t.screenshots && t.screenshots.length ? `<div class="trade-detail-section"><h4>Screenshots</h4><div style="display:flex;gap:.6rem;flex-wrap:wrap;">${t.screenshots.map(u => `<img src="${u}" class="trade-screenshot" style="width:110px;height:80px;object-fit:cover;border-radius:10px;cursor:zoom-in;">`).join('')}</div></div>` : ''}
            </div></div>
            <div class="modal-footer"><button class="btn btn-danger" onclick="trades.deleteTrade(${qid})">Delete</button><button class="btn btn-secondary" onclick="trades.editFromDetail(${qid})">Edit</button><button class="btn btn-primary" onclick="app.closeModal()">Close</button></div></div>`;
            ov.classList.add('active');
        },
        editFromDetail(id) { app.closeModal(); setTimeout(() => this.showTradeModal(id), 60); },
        async deleteTrade(id) {
            if (!(await confirmDialog('Delete this trade?'))) return;
            await db.deleteTrade(id);
            app.closeModal();
            showToast('Trade deleted');
            if (typeof app !== 'undefined') app.init();
        },

        async exportCSV() {
            const list = await this.all();
            const cols = ['entryDate', 'symbol', 'direction', 'entryPrice', 'exitPrice', 'stopLoss', 'takeProfit', 'positionSize', 'profitLoss', 'rMultiple', 'tradeGrade', 'strategy', 'session', 'timeframe', 'emotionBefore', 'discipline', 'tags'];
            const csv = [cols.join(',')].concat(list.map(t => cols.map(c => `"${(t[c] ?? '').toString().replace(/"/g, '""')}"`).join(','))).join('\n');
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
            a.download = 'tradevault-trades.csv'; a.click();
        },
        importCSV() {
            const i = document.createElement('input'); i.type = 'file'; i.accept = '.csv';
            i.onchange = async () => {
                const text = await i.files[0].text();
                const lines = text.replace(/\r\n?/g, '\n').trim().split('\n').filter(l => l.trim());
                if (lines.length < 2) return showToast('No trade rows found in CSV', 'warning');
                const parseRow = (line) => {
                    const out = []; let cur = '', q = false;
                    for (let idx = 0; idx < line.length; idx++) {
                        const ch = line[idx];
                        if (ch === '"') { if (q && line[idx + 1] === '"') { cur += '"'; idx++; } else q = !q; }
                        else if (ch === ',' && !q) { out.push(cur); cur = ''; }
                        else cur += ch;
                    }
                    out.push(cur);
                    return out;
                };
                const head = parseRow(lines[0]).map(h => h.trim());
                let n = 0;
                for (let r = 1; r < lines.length; r++) {
                    const vals = parseRow(lines[r]);
                    const o = {}; head.forEach((h, k) => o[h] = (vals[k] || '').trim());
                    if (!o.symbol || !o.entryDate) continue;
                    await db.addTrade({ symbol: o.symbol, direction: o.direction || 'long', entryDate: o.entryDate, entryPrice: parseFloat(o.entryPrice) || 0, exitPrice: parseFloat(o.exitPrice) || 0, positionSize: parseFloat(o.positionSize) || 1, profitLoss: parseFloat(o.profitLoss) || 0, strategy: o.strategy || '', session: o.session || '', notes: 'CSV import' });
                    n++;
                }
                showToast(`Imported ${n} trades ✅`);
                if (typeof app !== 'undefined') app.init();
            };
            i.click();
        },

        bindButtons() {
            const e = document.getElementById('exportTradesBtn'); if (e && !e.__b) { e.__b = 1; e.onclick = () => this.exportCSV(); }
            const m = document.getElementById('importTradesBtn'); if (m && !m.__b) { m.__b = 1; m.onclick = () => this.importCSV(); }
            const a = document.getElementById('addTradeBtn2'); if (a && !a.__b) { a.__b = 1; a.onclick = () => this.showTradeModal(); }
        }
    };
    window.trades = trades;
    if (document.readyState === 'complete') trades.bindButtons();
    else window.addEventListener('load', () => trades.bindButtons());
})();
