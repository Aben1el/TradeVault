// ============ TradeVault Trades Module v4 — streamlined + functional ============
(function () {
    const st = document.createElement('style');
    st.textContent = `
        .tf-sec { margin: .65rem 0 .4rem; font-size: .72rem; text-transform: uppercase; letter-spacing: .06em; color: var(--text-secondary); }
        .tf-sec small { color: var(--text-tertiary); text-transform: none; letter-spacing: 0; }
        .tf-calc { padding: .45rem .75rem; border-radius: 10px; background: rgba(217,224,231,.06); border: 1px solid rgba(107,115,125,.35); font-size: .76rem; color: var(--text-secondary); margin: .45rem 0; }
        html[data-theme="light"] .tf-calc { background: rgba(15,23,42,.04); border-color: rgba(15,23,42,.14); color: #1E293B; }
        .tf-mistakes { display: flex; gap: .6rem .9rem; flex-wrap: wrap; margin: .4rem 0 .2rem; }
        .tf-mk { display: flex; align-items: center; gap: .4rem; font-size: .78rem; color: var(--text-secondary); cursor: pointer; }
        .tf-mk input { accent-color: #D9E0E7; }
        html[data-theme="light"] .tf-mk input { accent-color: #0F172A; }
        .tf-checklist { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .45rem .85rem; margin: .25rem 0 .65rem; padding-bottom: .6rem; border-bottom: 1px solid var(--border-color); }
        .tf-chk-label { display: flex; align-items: center; gap: .45rem; font-size: .78rem; color: var(--text-primary); cursor: pointer; }
        .tf-chk-label input { accent-color: #D9E0E7; }
        html[data-theme="light"] .tf-chk-label input { accent-color: #0F172A; }
        .tf-more { margin: .5rem 0 .15rem; border: 1px solid var(--border-color); border-radius: 10px; padding: .45rem .75rem; background: rgba(255,255,255,.02); }
        html[data-theme="light"] .tf-more { background: rgba(15,23,42,.025); }
        .tf-more summary { cursor: pointer; font-size: .8rem; font-weight: 600; color: var(--text-secondary); list-style: none; display: flex; align-items: center; justify-content: space-between; user-select: none; }
        .tf-more summary::-webkit-details-marker { display: none; }
        .tf-more summary::after { content: '+'; font-size: 1rem; line-height: 1; opacity: .7; }
        .tf-more[open] summary::after { content: '−'; }
        .tf-more-body { padding-top: .55rem; }
        .tf-shot-grid { display: flex; gap: .45rem; flex-wrap: wrap; margin-top: .35rem; }
        .tf-shot-chip { position: relative; width: 62px; height: 46px; border-radius: 8px; overflow: hidden; border: 1px solid var(--border-color); }
        .tf-shot-chip img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .tf-shot-del { position: absolute; top: 2px; right: 2px; width: 18px; height: 18px; border-radius: 50%; border: none; background: rgba(10,12,16,.8); color: #fff; font-size: 11px; line-height: 1; cursor: pointer; display: flex; align-items: center; justify-content: center; }
        .tf-grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: .6rem; margin-bottom: .5rem; }
        .tf-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: .6rem; }
        .modal.modal-compact { max-width: 780px; }
        .modal.modal-compact .modal-header { padding: .8rem 1.25rem; }
        .modal.modal-compact .modal-header h2 { font-size: 1.25rem; display: flex; align-items: center; flex-wrap: wrap; gap: .4rem; }
        .modal.modal-compact .modal-body { padding: .8rem 1.25rem; }
        .modal.modal-compact .modal-footer { padding: .7rem 1.25rem; }
        .modal.modal-compact #tradeForm .form-group { margin-bottom: .35rem; }
        .modal.modal-compact #tradeForm .form-group label { margin-bottom: .22rem; font-size: .76rem; }
        .modal.modal-compact #tradeForm .form-control { padding: .46rem .68rem; font-size: .84rem; }
        .modal.modal-compact #tradeForm textarea.form-control { min-height: 52px; padding: .48rem .68rem; }
        .modal.modal-compact #tradeForm .tf-top-bar #planPeek { margin-bottom: .35rem !important; }
        @media (max-width: 680px) { .tf-grid-4, .tf-grid-3 { grid-template-columns: 1fr 1fr; } .tf-checklist { grid-template-columns: 1fr; } }
        @media (max-width: 460px) { .tf-grid-4, .tf-grid-3 { grid-template-columns: 1fr; } }
    `;
    document.head.appendChild(st);

    const esc = s => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s ?? ''));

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
                if (f.result === 'win' && !((Number(t.profitLoss) || 0) > 0)) return false;
                if (f.result === 'loss' && !((Number(t.profitLoss) || 0) < 0)) return false;
                if (f.result === 'be' && !((Number(t.profitLoss) || 0) === 0)) return false;
                if (f.session && f.session !== 'all' && t.session !== f.session) return false;
                if (f.dir && f.dir !== 'all' && t.direction !== f.dir) return false;
                if (f.grade && f.grade !== 'all' && (t.tradeGrade || '') !== f.grade) return false;
                if (f.from || f.to) {
                    const dk = typeof getLocalDateKey === 'function' ? getLocalDateKey(t.entryDate) : String(t.entryDate || '').split('T')[0];
                    if (f.from && (!dk || dk < f.from)) return false;
                    if (f.to && (!dk || dk > f.to)) return false;
                }
                return true;
            });
        },

        async loadTrades() {
            this.ensureFilters();
            this.ensureHeader();
            const jg = document.getElementById('journalGrid');
            const jp = document.getElementById('journalPlanCard');
            const tb = document.querySelector('#tradesTableBody') || document.querySelector('.trades-table tbody');
            const skel = window.tvSkeleton;
            const firstLoad = !this._loadedOnce;
            if (firstLoad && skel && typeof skel.html === 'function') {
                if (jp && !jp.children.length) jp.innerHTML = skel.html('journal-plan');
                if (jg && !jg.closest('[aria-busy="true"]')) jg.innerHTML = skel.html('journal-cards');
                if (tb && !tb.closest('[aria-busy="true"]')) tb.innerHTML = skel.html('trades-rows');
            }
            const rawAll = await this.all();
            const offlineEmpty = typeof navigator !== 'undefined' && navigator.onLine === false && (!rawAll || rawAll.length === 0);
            if (offlineEmpty && skel && typeof skel.html === 'function') {
                if (jp && !jp.children.length) jp.innerHTML = skel.html('journal-plan');
                if (jg) jg.innerHTML = skel.html('journal-cards');
                if (tb) tb.innerHTML = skel.html('trades-rows');
                return;
            }
            await this.populateFilterOptions(rawAll);
            const parseDate = typeof parseLocalDate === 'function' ? parseLocalDate : (d => new Date(d));
            const list = this.applyFilters(rawAll).sort((a, b) => parseDate(b.entryDate) - parseDate(a.entryDate));
            if (jg) {
                jg.innerHTML = list.length ? list.slice(0, 12).map(t => this.cardHTML(t)).join('') : '<div class="empty-state"><h3>No trades yet</h3><p>Start building your trading history and your performance insights will appear here.</p></div>';
                if (firstLoad) jg.classList.add('tv-skel-reveal');
            }
            const pages = Math.max(1, Math.ceil(list.length / this.perPage));
            if (this.page > pages) this.page = pages;
            const slice = list.slice((this.page - 1) * this.perPage, this.page * this.perPage);
            if (tb) tb.innerHTML = slice.length ? slice.map(t => this.rowHTML(t)).join('') : '<tr><td colspan="11" style="text-align:center;padding:2rem;color:var(--text-tertiary);">No trades match your filters.</td></tr>';
            const pg = document.getElementById('pagination') || document.getElementById('tradesPagination');
            if (pg) pg.innerHTML = pages > 1 ? `<button class="btn btn-text" ${this.page === 1 ? 'disabled' : ''} onclick="trades.goto(${this.page - 1})">←</button><span style="font-size:.8rem;color:var(--text-secondary);">Page ${this.page} / ${pages}</span><button class="btn btn-text" ${this.page === pages ? 'disabled' : ''} onclick="trades.goto(${this.page + 1})">→</button>` : '';
            this._loadedOnce = true;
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
            const g = t.tradeGrade ? `<span class="grade-badge grade-${esc(t.tradeGrade)}">${esc(t.tradeGrade)}</span>` : '';
            const qid = `'${String(t.id).replace(/'/g, "\\'")}'`;
            const pl = Number(t.profitLoss) || 0;
            const resText = pl > 0 ? 'WIN' : pl < 0 ? 'LOSS' : 'BE';
            const resCls = pl > 0 ? 'text-success' : pl < 0 ? 'text-danger' : 'text-secondary';
            return `<div class="trade-card ${pl >= 0 ? 'win' : 'loss'}" onclick="trades.showTradeDetail(${qid})">
                <div class="trade-card-header"><span class="trade-symbol">${esc(t.symbol)} ${g}</span><span class="trade-pl ${pl >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(pl)}</span></div>
                <div class="trade-card-body"><div class="trade-meta"><span class="badge ${String(t.direction || '').toLowerCase() === 'long' ? 'badge-long' : 'badge-short'}">${esc(t.direction)}</span><span>${esc(t.strategy) || 'No strategy'}</span><span>${esc(t.session) || ''}</span></div></div>
                <div class="trade-card-footer"><span>${formatDate(t.entryDate)}</span><span class="${resCls}">${resText}</span></div></div>`;
        },
        rowHTML(t) {
            const g = t.tradeGrade || '';
            const qid = `'${String(t.id).replace(/'/g, "\\'")}'`;
            const pl = Number(t.profitLoss) || 0;
            const resText = pl > 0 ? 'WIN' : pl < 0 ? 'LOSS' : 'BE';
            const resBadge = pl > 0 ? 'badge-long' : pl < 0 ? 'badge-short' : '';
            return `<tr style="cursor:pointer" onclick="trades.showTradeDetail(${qid})">
                <td>${formatDate(t.entryDate)}</td><td><strong>${esc(t.symbol)}</strong></td>
                <td><span class="badge ${String(t.direction || '').toLowerCase() === 'long' ? 'badge-long' : 'badge-short'}">${esc(t.direction)}</span></td>
                <td>${t.entryPrice ?? '—'}</td><td>${t.exitPrice ?? '—'}</td>
                <td class="${pl >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(pl)}</td>
                <td>${t.rMultiple ?? '—'}R</td><td>${esc(t.strategy) || '—'}</td>
                <td>${g ? `<span class="grade-badge grade-${esc(g)}">${esc(g)}</span>` : '—'}</td>
                <td><span class="badge ${resBadge}">${resText}</span></td>
                <td><button type="button" class="table-action-btn" title="Edit trade" aria-label="Edit trade" onclick="event.stopPropagation();trades.showTradeModal(${qid})"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg></button> <button type="button" class="table-action-btn delete" title="Delete trade" aria-label="Delete trade" onclick="event.stopPropagation();trades.deleteTrade(${qid})"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></td></tr>`;
        },

        async populateFilterOptions(all) {
            const assetSel = document.getElementById('filterAsset');
            if (assetSel) {
                const cur = this.filters.asset || 'all';
                const syms = [...new Set((all || []).map(t => t.symbol).filter(Boolean))].sort();
                assetSel.innerHTML = `<option value="all">All Assets</option>` + syms.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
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
                stratSel.innerHTML = `<option value="all">All Strategies</option>` + strs.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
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
                    <select class="filter-select" id="filterResult"><option value="all">Win & Loss</option><option value="win">Wins only</option><option value="loss">Losses only</option><option value="be">Breakeven</option></select>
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
                    document.querySelectorAll('#pfTradeQuickRow .pf-chip.active').forEach(c => c.classList.remove('active'));
                    if (searchEl) searchEl.value = '';
                    ['filterAsset', 'filterStrategy', 'filterResult', 'filterGrade', 'filterSession', 'filterDirection'].forEach(id => {
                        const el = document.getElementById(id);
                        if (el) el.value = 'all';
                    });
                    if (fromEl) fromEl.value = '';
                    if (toEl) toEl.value = '';
                    this.page = 1;
                    this.loadTrades();
                };
            }
        },

        async showTradeModal(id) {
            const ov = document.getElementById('modalOverlay');
            if (!ov || ov.classList.contains('active')) return;
            let t = null;
            if (id) t = (await db.getAllTrades()).find(x => String(x.id) === String(id)) || null;
            const em = ['Confident', 'Calm', 'Patient', 'Disciplined', 'FOMO', 'Fear', 'Greedy', 'Anxious'];
            const tfs = ['1m', '5m', '15m', '1H', '4H', '1D', '1W'];
            const chkItems = (window.tvTradesLogic && Array.isArray(window.tvTradesLogic.SETUP_CHECKLIST_ITEMS))
                ? window.tvTradesLogic.SETUP_CHECKLIST_ITEMS
                : ['With HTF trend', 'At key level', 'Clear SL & TP', 'News checked'];
            const parsedChk = (window.tvTradesLogic && typeof window.tvTradesLogic.parseChecklist === 'function')
                ? window.tvTradesLogic.parseChecklist(t && t.checklist)
                : [];
            const opt = (arr, cur) => `<option value=""></option>` + arr.map(o => `<option ${o === cur ? 'selected' : ''}>${esc(o)}</option>`).join('');
            const v = k => t && t[k] != null ? esc(t[k]) : '';
            const mistakesStr = t ? (Array.isArray(t.mistakes) ? t.mistakes.join(', ') : String(t.mistakes || '')) : '';
            const dirLow = t ? String(t.direction || '').toLowerCase() : 'long';
            const hasMore = !!(t && (mistakesStr.trim() || t.ruleBroken || t.confidence != null || parsedChk.length > 0));
            const todayKey = typeof getLocalDateKey === 'function' ? getLocalDateKey(new Date()) : new Date().toISOString().split('T')[0];

            ov.innerHTML = `<div class="modal modal-compact"><div class="modal-header"><h2>${t ? 'Edit' : 'Add'} Trade</h2><button type="button" class="modal-close" onclick="app.closeModal()">✕</button></div>
            <div class="modal-body"><form id="tradeForm">
              <div class="tf-top-bar"></div>
              <div class="tf-grid-4">
                <div class="form-group"><label>Symbol *</label><input class="form-control" name="symbol" list="tvSymbolList" required value="${v('symbol')}" placeholder="XAUUSD"><datalist id="tvSymbolList"></datalist></div>
                <div class="form-group"><label>Direction</label><select class="form-control" name="direction"><option value="long" ${dirLow !== 'short' ? 'selected' : ''}>Long</option><option value="short" ${dirLow === 'short' ? 'selected' : ''}>Short</option></select></div>
                <div class="form-group"><label>Date *</label><input class="form-control" type="date" name="entryDate" required value="${t && t.entryDate ? esc(typeof getLocalDateKey === 'function' ? getLocalDateKey(t.entryDate) : String(t.entryDate).split('T')[0]) : todayKey}"></div>
                <div class="form-group"><label>Session</label><select class="form-control" name="session">${opt(['London', 'New York', 'Asian'], t && t.session)}</select></div>
              </div>
              <div class="tf-grid-3">
                <div class="form-group"><label>Entry Price</label><input class="form-control" type="number" step="any" name="entryPrice" value="${v('entryPrice')}" placeholder="0.00"></div>
                <div class="form-group"><label>Stop Loss</label><input class="form-control" type="number" step="any" name="stopLoss" value="${v('stopLoss')}" placeholder="0.00"></div>
                <div class="form-group"><label>Take Profit</label><input class="form-control" type="number" step="any" name="takeProfit" value="${v('takeProfit')}" placeholder="0.00"></div>
              </div>
              <div class="tf-grid-4">
                <div class="form-group"><label>Exit Price</label><input class="form-control" type="number" step="any" name="exitPrice" value="${v('exitPrice')}" placeholder="0.00"></div>
                <div class="form-group"><label>Position Size</label><input class="form-control" type="number" step="any" name="positionSize" value="${v('positionSize')}" placeholder="1.0"></div>
                <div class="form-group"><label>Fees ($)</label><input class="form-control" type="number" step="any" min="0" name="fees" value="${v('fees')}" placeholder="0.00"></div>
                <div class="form-group"><label>Actual P&L ($) *</label><input class="form-control" type="number" step="any" name="profitLoss" required value="${v('profitLoss')}" placeholder="Auto or manual"></div>
              </div>
              <div class="tf-calc" id="tfCalc">Risk: — · Reward: — · R:R: — · Risk: —</div>
              <div class="tf-grid-4">
                <div class="form-group"><label>Timeframe</label><select class="form-control" name="timeframe">${opt(tfs, t && t.timeframe)}</select></div>
                <div class="form-group"><label>R Multiple</label><input class="form-control" type="number" step="any" name="rMultiple" value="${v('rMultiple')}" placeholder="Auto or manual"></div>
                <div class="form-group"><label>Strategy</label><input class="form-control" name="strategy" list="tvStratList" value="${v('strategy')}" placeholder="Breakout, Pullback…"><datalist id="tvStratList"></datalist></div>
                <div class="form-group"><label>Emotion</label><select class="form-control" name="emotionBefore">${opt(em, t && t.emotionBefore)}</select></div>
              </div>
              <div class="tf-grid-3">
                <div class="form-group"><label>Discipline (1-10)</label><input class="form-control" type="number" min="1" max="10" name="discipline" value="${v('discipline')}" placeholder="8"></div>
                <div class="form-group"><label>Tags</label><input class="form-control" name="tags" value="${v('tags')}" placeholder="A+, London, Setup1"></div>
                <div class="form-group"><label>Screenshots</label><input class="form-control" type="file" accept="image/*" multiple id="tfShots" style="padding:.36rem .5rem;font-size:.76rem;"></div>
              </div>
              <div id="tfShotPrev" class="tf-shot-grid"></div>
              <div class="form-group" style="margin-top:.35rem;"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:.2rem;"><label style="margin-bottom:0;">Notes</label><button type="button" class="btn btn-text" id="tfTemplate" style="min-height:auto;padding:.15rem .45rem;font-size:.74rem;display:inline-flex;align-items:center;gap:.3rem;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>Use 6-question template</button></div><textarea class="form-control" name="notes" rows="2" placeholder="Why did you take this trade? Key lesson…">${v('notes')}</textarea></div>
              <details class="tf-more"${hasMore ? ' open' : ''}>
                <summary>Setup Checklist &amp; Mistakes (optional)</summary>
                <div class="tf-more-body">
                  <div class="tf-checklist" aria-label="Pre-trade setup checklist">
                    ${chkItems.map(item => `<label class="tf-chk-label"><input type="checkbox" class="tf-chk" value="${esc(item)}" ${parsedChk.includes(item) ? 'checked' : ''}> <span>${esc(item)}</span></label>`).join('')}
                  </div>
                  <div class="form-group"><label>Confidence (1-10)</label><input class="form-control" type="number" min="1" max="10" name="confidence" value="${v('confidence')}" placeholder="8"></div>
                  <div class="tf-mistakes">
                    ${['FOMO', 'Revenge', 'Overtrading', 'Fear', 'Greed', 'Impatience'].map(m => `<label class="tf-mk"><input type="checkbox" value="${m}" ${t && (t.mistakes || '').includes(m) ? 'checked' : ''}> ${m}</label>`).join('')}
                    <label class="tf-mk"><input type="checkbox" name="ruleBroken" ${t && t.ruleBroken ? 'checked' : ''}> Broke my rules</label>
                  </div>
                </div>
              </details>
            </form></div>
            <div class="modal-footer"><button type="button" class="btn btn-secondary" onclick="app.closeModal()">Cancel</button><button type="button" class="btn btn-primary" id="tfSave">${t ? 'Save Changes' : 'Add Trade'}</button></div></div>`;
            ov.classList.add('active');
            this.bindForm(t);
        },

        bindForm(t) {
            const form = document.getElementById('tradeForm');
            const plIn = form.querySelector('[name="profitLoss"]');
            const rIn = form.querySelector('[name="rMultiple"]');
            if (t && t.profitLoss != null && t.profitLoss !== '') plIn.dataset.manual = '1';
            if (t && t.rMultiple != null && t.rMultiple !== '') rIn.dataset.manual = '1';

            plIn.addEventListener('input', () => {
                if (plIn.value.trim() === '') delete plIn.dataset.manual;
                else plIn.dataset.manual = '1';
                calc();
            });
            rIn.addEventListener('input', () => {
                if (rIn.value.trim() === '') delete rIn.dataset.manual;
                else rIn.dataset.manual = '1';
            });

            const calc = async () => {
                const g = n => { const val = parseFloat(form.querySelector(`[name="${n}"]`)?.value); return isNaN(val) ? null : val; };
                const entry = g('entryPrice'), stop = g('stopLoss'), tp = g('takeProfit'), exit = g('exitPrice'), size = g('positionSize'), fees = g('fees'), pl = g('profitLoss');
                const dir = (form.querySelector('[name="direction"]') || {}).value || 'long';
                let bal = typeof window.tvGetStartingBalance === 'function' ? window.tvGetStartingBalance() : (parseFloat(localStorage.getItem('tv_starting_balance')) || 0);
                const accId = localStorage.getItem('tv_active_account_id');
                if (accId && window.tvClient && typeof tvUid === 'function' && await tvUid()) {
                    try {
                        const { data: a } = await tvClient.from('trading_accounts').select('starting_balance').eq('id', accId).single();
                        if (a) bal = parseFloat(a.starting_balance) || bal;
                    } catch (e) {}
                }

                const cleanFees = (fees != null && fees > 0) ? +fees.toFixed(2) : 0;
                const metrics = (window.tvTradesLogic && typeof window.tvTradesLogic.computeTradeMetrics === 'function')
                    ? window.tvTradesLogic.computeTradeMetrics({
                        entryPrice: entry, stopLoss: stop, takeProfit: tp, exitPrice: exit,
                        positionSize: size, fees: cleanFees, direction: dir, profitLoss: pl, startingBalance: bal,
                        manualPL: plIn.dataset.manual === '1', manualR: rIn.dataset.manual === '1'
                    })
                    : {
                        risk: (entry != null && stop != null && size != null && size > 0) ? +(Math.abs(entry - stop) * size).toFixed(2) : null,
                        reward: (entry != null && tp != null && size != null && size > 0) ? +(Math.abs(tp - entry) * size).toFixed(2) : null,
                        rrRatio: null,
                        riskPct: null,
                        fees: cleanFees,
                        autoPL: (!plIn.dataset.manual && entry != null && exit != null && size != null && size > 0) ? +(((exit - entry) * size * (dir === 'short' ? -1 : 1)) - cleanFees).toFixed(2) : null,
                        autoRMultiple: null
                    };
                if (!metrics.rrRatio && metrics.risk && metrics.reward) metrics.rrRatio = +(metrics.reward / metrics.risk).toFixed(2);
                if (!metrics.riskPct && metrics.risk && bal > 0) metrics.riskPct = +(metrics.risk / bal * 100).toFixed(2);
                const effPL = plIn.dataset.manual === '1' ? pl : (metrics.autoPL != null ? metrics.autoPL : pl);
                if (metrics.autoRMultiple == null && rIn.dataset.manual !== '1' && effPL != null && metrics.risk > 0) {
                    metrics.autoRMultiple = +(effPL / metrics.risk).toFixed(2);
                }

                if (metrics.autoPL !== null && plIn.dataset.manual !== '1' && document.activeElement !== plIn) {
                    plIn.value = metrics.autoPL.toFixed(2);
                }
                if (metrics.autoRMultiple !== null && rIn.dataset.manual !== '1' && document.activeElement !== rIn) {
                    rIn.value = metrics.autoRMultiple.toFixed(2);
                }

                const el = document.getElementById('tfCalc');
                const feeNote = (metrics.fees && metrics.fees > 0) ? ` · Fees: <strong>${formatCurrency(metrics.fees)}</strong>` : '';
                if (el) el.innerHTML = `Risk: <strong>${metrics.risk != null ? formatCurrency(metrics.risk) : '—'}</strong> · Reward: <strong>${metrics.reward != null ? formatCurrency(metrics.reward) : '—'}</strong> · R:R: <strong>${metrics.rrRatio != null ? metrics.rrRatio.toFixed(2) : '—'}</strong> · Risk: <strong>${metrics.riskPct != null ? metrics.riskPct.toFixed(2) + '%' : '—'}</strong>${feeNote}`;
                form.dataset.risk = metrics.risk ?? '';
                form.dataset.reward = metrics.reward ?? '';
                form.dataset.riskPct = metrics.riskPct ?? '';
            };

            ['entryPrice', 'stopLoss', 'takeProfit', 'exitPrice', 'positionSize', 'fees', 'direction'].forEach(n => {
                const el = form.querySelector(`[name="${n}"]`);
                if (el) {
                    el.oninput = calc;
                    el.onchange = calc;
                }
            });
            calc();

            (async () => {
                if (typeof db === 'undefined') return;
                const [strats, hist] = await Promise.all([
                    db.getAllStrategies ? db.getAllStrategies() : [],
                    db.getAllTrades ? db.getAllTrades() : []
                ]);
                const sdl = document.getElementById('tvStratList');
                if (sdl) {
                    const names = [...new Set([...(strats || []).map(x => x.name), ...(hist || []).map(x => x.strategy)].filter(Boolean))];
                    sdl.innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
                }
                const symDl = document.getElementById('tvSymbolList');
                if (symDl) {
                    const presets = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'BTCUSD', 'ETHUSD', 'NAS100', 'US30', 'SPX500'];
                    const syms = [...new Set([...(hist || []).map(x => x.symbol).filter(Boolean), ...presets])];
                    symDl.innerHTML = syms.map(s => `<option value="${esc(s)}">`).join('');
                }
            })();

            document.getElementById('tfTemplate').onclick = () => {
                const ta = form.querySelector('[name="notes"]');
                if (ta.value.trim()) return showToast('Notes already has content', 'warning');
                ta.value = 'Why did I enter?\n\nWhat did I expect?\n\nWhat actually happened?\n\nWhat did I do correctly?\n\nWhat did I do wrong?\n\nWhat will I do differently next time?\n';
            };

            const prev = document.getElementById('tfShotPrev');
            const existingShots = [...((t && t.screenshots) || [])];
            const queuedShots = [];

            const renderShots = () => {
                const items = [
                    ...existingShots.map((u, idx) => `<div class="tf-shot-chip"><img src="${esc(u)}" alt="screenshot"><button type="button" class="tf-shot-del" data-kind="old" data-idx="${idx}" title="Remove">×</button></div>`),
                    ...queuedShots.map((q, idx) => `<div class="tf-shot-chip"><img src="${esc(q.preview)}" alt="screenshot"><button type="button" class="tf-shot-del" data-kind="new" data-idx="${idx}" title="Remove">×</button></div>`)
                ];
                prev.innerHTML = items.join('');
            };
            renderShots();

            prev.onclick = (e) => {
                const del = e.target.closest('.tf-shot-del');
                if (!del) return;
                const idx = parseInt(del.dataset.idx, 10);
                if (del.dataset.kind === 'old') existingShots.splice(idx, 1);
                else queuedShots.splice(idx, 1);
                renderShots();
            };

            document.getElementById('tfShots').onchange = async (e) => {
                const files = [...e.target.files];
                e.target.value = '';
                for (const file of files) {
                    const preview = await this.readFileAsDataURL(file);
                    if (preview) queuedShots.push({ file, preview });
                }
                renderShots();
            };

            const btn = document.getElementById('tfSave');
            btn.onclick = async () => {
                if (btn.disabled) return;
                btn.disabled = true; btn.textContent = 'Saving…';
                try {
                    await this.save(form, t, existingShots, queuedShots);
                } catch (err) {
                    showToast('Could not save trade: ' + (err && err.message ? err.message : err), 'error');
                } finally {
                    btn.disabled = false; btn.textContent = t ? 'Save Changes' : 'Add Trade';
                }
            };
            form.onsubmit = (e) => { e.preventDefault(); btn.click(); };
        },

        readFileAsDataURL(file) {
            return new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => resolve(null);
                reader.readAsDataURL(file);
            });
        },

        async save(form, t, existingShots, queuedShots = []) {
            if (!form.reportValidity()) return;
            await db.ensureActiveAccount();
            const fd = new FormData(form);
            const d = Object.fromEntries(fd.entries());
            d.symbol = (d.symbol || '').trim().toUpperCase();
            d.tags = (d.tags || '').split(',').map(s => s.trim()).filter(Boolean).join(', ');
            ['entryPrice', 'exitPrice', 'stopLoss', 'takeProfit', 'positionSize', 'fees', 'profitLoss', 'rMultiple', 'confidence', 'discipline'].forEach(k => {
                if (d[k] !== '' && d[k] != null) d[k] = parseFloat(d[k]); else delete d[k];
            });
            d.checklist = [...form.querySelectorAll('.tf-chk:checked')].map(i => i.value).join(', ');
            d.mistakes = [...form.querySelectorAll('.tf-mk input:checked:not([name="ruleBroken"])')].map(i => i.value).join(', ');
            d.ruleBroken = !!form.querySelector('[name="ruleBroken"]')?.checked;
            d.riskAmount = parseFloat(form.dataset.risk) || null;
            d.riskPct = parseFloat(form.dataset.riskPct) || null;
            d.potentialProfit = parseFloat(form.dataset.reward) || null;

            if (window.tvTradesLogic && typeof window.tvTradesLogic.computeTradeGrade === 'function') {
                const gRes = window.tvTradesLogic.computeTradeGrade({
                    mistakes: d.mistakes,
                    ruleBroken: d.ruleBroken,
                    emotionBefore: d.emotionBefore,
                    discipline: d.discipline
                });
                d.tradeGrade = gRes.grade;
                d.tradeScore = gRes.score;
            }

            const shots = [...(existingShots || [])];
            const uid = typeof tvUid === 'function' ? await tvUid() : null;
            for (const q of queuedShots) {
                try {
                    if (uid && window.tvClient && q.file) {
                        const path = `${Date.now()}-${Math.random().toString(36).slice(2)}-${q.file.name}`;
                        const { error } = await tvClient.storage.from('screenshots').upload(path, q.file);
                        if (!error) {
                            shots.push(tvClient.storage.from('screenshots').getPublicUrl(path).data.publicUrl);
                            continue;
                        }
                    }
                    if (q.preview) shots.push(q.preview);
                } catch (e) { console.warn(e); if (q.preview) shots.push(q.preview); }
            }
            d.screenshots = shots;
            if (t) await db.updateTrade(Object.assign({}, d, { id: t.id }));
            else await db.addTrade(d);
            app.closeModal();
            showToast(t ? 'Trade updated' : 'Trade added');
            if (typeof app !== 'undefined') app.init();
        },

        async showTradeDetail(id, prefetchedTrade) {
            const ov = document.getElementById('modalOverlay');
            if (!ov || ov.classList.contains('active')) return;
            const t = (prefetchedTrade && String(prefetchedTrade.id) === String(id))
                ? prefetchedTrade
                : (await db.getAllTrades()).find(x => String(x.id) === String(id));
            if (!t) return;
            const qid = `'${String(t.id).replace(/'/g, "\\'")}'`;
            const chkList = (window.tvTradesLogic && typeof window.tvTradesLogic.parseChecklist === 'function')
                ? window.tvTradesLogic.parseChecklist(t.checklist)
                : (typeof t.checklist === 'string' && t.checklist.trim() ? t.checklist.split(',').map(s => s.trim()).filter(Boolean) : []);
            const chkTotal = (window.tvTradesLogic && Array.isArray(window.tvTradesLogic.SETUP_CHECKLIST_ITEMS))
                ? window.tvTradesLogic.SETUP_CHECKLIST_ITEMS.length : 4;
            const feeDisplay = (t.fees != null && t.fees !== '' && !isNaN(Number(t.fees))) ? formatCurrency(Number(t.fees)) : null;
            const row = (k, val, raw = false) => `<div><strong>${k}:</strong> ${raw ? val : (val != null && val !== '' ? esc(val) : '—')}</div>`;
            const optRow = (k, val) => (val != null && val !== '') ? row(k, val) : '';
            ov.innerHTML = `<div class="modal"><div class="modal-header"><h2>${esc(t.symbol)} · ${esc(t.direction)}</h2><button type="button" class="modal-close" onclick="app.closeModal()">✕</button></div>
            <div class="modal-body"><div class="trade-detail">
              <div class="trade-detail-section"><h4>Trade</h4><div class="trade-detail-grid">
                ${row('Date', formatDate(t.entryDate))}${row('Session', t.session)}${optRow('Timeframe', t.timeframe)}${row('Entry', t.entryPrice)}${row('Stop', t.stopLoss)}${row('Target', t.takeProfit)}${row('Exit', t.exitPrice)}${row('Size', t.positionSize)}${optRow('Leverage', t.leverage)}${optRow('Fees', feeDisplay)}${optRow('Swap', t.swap)}${row('P&L', `<span class="${t.profitLoss >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(t.profitLoss)}</span>`, true)}${row('R', t.rMultiple)}
              </div></div>
              <div class="trade-detail-section"><h4>Strategy & Mind</h4><div class="trade-detail-grid">
                ${row('Strategy', t.strategy)}${optRow('Setup', t.setupType)}${optRow('Condition', t.marketCondition)}${row('Emotion', t.emotionBefore)}${row('Confidence', t.confidence)}${row('Discipline', t.discipline)}${chkList.length ? row('Checklist', `${chkList.length}/${chkTotal} · ${chkList.join(', ')}`) : ''}${row('Mistakes', t.mistakes || 'None')}${row('Rules broken', t.ruleBroken ? 'YES' : 'No')}${row('Grade', t.tradeGrade || '—')}${row('Tags', t.tags || '—')}
              </div></div>
              ${t.notes ? `<div class="trade-detail-section"><h4>Journal</h4><p style="white-space:pre-wrap;font-size:.85rem;color:var(--text-secondary);">${esc(t.notes)}</p></div>` : ''}
              ${t.screenshots && t.screenshots.length ? `<div class="trade-detail-section"><h4>Screenshots</h4><div style="display:flex;gap:.6rem;flex-wrap:wrap;">${t.screenshots.map(u => `<img src="${esc(u)}" class="trade-screenshot" style="width:110px;height:80px;object-fit:cover;border-radius:10px;cursor:zoom-in;">`).join('')}</div></div>` : ''}
            </div></div>
            <div class="modal-footer"><button type="button" class="btn btn-danger" onclick="trades.deleteTrade(${qid})">Delete</button><button type="button" class="btn btn-secondary" onclick="trades.editFromDetail(${qid})">Edit</button><button type="button" class="btn btn-primary" onclick="app.closeModal()">Close</button></div></div>`;
            ov.classList.add('active');
        },
        editFromDetail(id) { app.closeModal(); setTimeout(() => this.showTradeModal(id), 60); },
        async deleteTrade(id) {
            if (!(await confirmDialog('Delete this trade?'))) return;
            try {
                await db.deleteTrade(id);
                app.closeModal();
                showToast('Trade deleted');
                if (typeof app !== 'undefined') app.init();
            } catch (err) {
                showToast('Could not delete trade: ' + (err && err.message ? err.message : err), 'error');
            }
        },

        async exportCSV() {
            const list = await this.all();
            const cols = ['entryDate', 'symbol', 'direction', 'timeframe', 'entryPrice', 'exitPrice', 'stopLoss', 'takeProfit', 'positionSize', 'fees', 'profitLoss', 'rMultiple', 'tradeGrade', 'strategy', 'session', 'emotionBefore', 'discipline', 'checklist', 'tags'];
            const csv = [cols.join(',')].concat(list.map(t => cols.map(c => `"${(t[c] ?? '').toString().replace(/"/g, '""')}"`).join(','))).join('\n');
            const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = 'tradevault-trades.csv';
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        importCSV() {
            const i = document.createElement('input'); i.type = 'file'; i.accept = '.csv';
            i.onchange = async () => {
                if (!i.files || !i.files[0]) return;
                try {
                    await db.ensureActiveAccount();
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
                    const normKey = (h) => String(h || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
                    const head = parseRow(lines[0]).map(normKey);
                    const pick = (row, keys) => {
                        for (const k of keys) {
                            if (row[k] !== undefined && row[k] !== '') return row[k];
                        }
                        return '';
                    };
                    let n = 0;
                    for (let r = 1; r < lines.length; r++) {
                        const vals = parseRow(lines[r]);
                        const o = {};
                        head.forEach((h, k) => { if (h) o[h] = (vals[k] || '').trim(); });
                        const sym = pick(o, ['symbol', 'pair', 'ticker', 'instrument', 'asset']);
                        const dt = pick(o, ['entrydate', 'date', 'closetime', 'time', 'opentime']);
                        if (!sym || !dt) continue;
                        const rawDir = pick(o, ['direction', 'side', 'type']).toLowerCase();
                        const dir = rawDir.includes('short') || rawDir === 'sell' ? 'short' : 'long';
                        const numOrUndef = (keys) => {
                            const raw = pick(o, keys);
                            if (raw === '') return undefined;
                            const numVal = parseFloat(raw.replace(/[^0-9.-]/g, ''));
                            return Number.isFinite(numVal) ? numVal : undefined;
                        };
                        const trade = {
                            symbol: sym.toUpperCase(),
                            direction: dir,
                            entryDate: dt,
                            entryPrice: numOrUndef(['entryprice', 'openprice', 'entry', 'price']) ?? 0,
                            exitPrice: numOrUndef(['exitprice', 'closeprice', 'exit']) ?? 0,
                            positionSize: numOrUndef(['positionsize', 'size', 'lots', 'volume', 'qty', 'quantity']) ?? 1,
                            profitLoss: numOrUndef(['profitloss', 'pnl', 'pl', 'profit', 'netpl', 'netprofit']) ?? 0,
                            strategy: pick(o, ['strategy', 'setup']),
                            session: pick(o, ['session']),
                            tags: pick(o, ['tags', 'tag']),
                            notes: pick(o, ['notes', 'comment']) || 'CSV import'
                        };
                        const sl = numOrUndef(['stoploss', 'sl']);
                        const tp = numOrUndef(['takeprofit', 'tp']);
                        const fees = numOrUndef(['fees', 'commission', 'commissions', 'fee']);
                        const rMult = numOrUndef(['rmultiple', 'r']);
                        const disc = numOrUndef(['discipline']);
                        const tf = pick(o, ['timeframe', 'tf']);
                        const chk = pick(o, ['checklist', 'setupchecklist']);
                        const grade = pick(o, ['tradegrade', 'grade']);
                        const emotion = pick(o, ['emotionbefore', 'emotion']);
                        if (sl !== undefined) trade.stopLoss = sl;
                        if (tp !== undefined) trade.takeProfit = tp;
                        if (fees !== undefined) trade.fees = fees;
                        if (rMult !== undefined) trade.rMultiple = rMult;
                        if (disc !== undefined) trade.discipline = disc;
                        if (tf) trade.timeframe = tf;
                        if (chk) trade.checklist = chk;
                        if (grade) trade.tradeGrade = grade;
                        if (emotion) trade.emotionBefore = emotion;
                        await db.addTrade(trade);
                        n++;
                    }
                    showToast(`Imported ${n} trades`);
                    if (typeof app !== 'undefined') app.init();
                } catch (err) {
                    showToast('CSV import failed: ' + (err && err.message ? err.message : err), 'error');
                }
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
