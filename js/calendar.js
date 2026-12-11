// ============ TradeVault P&L Calendar (heatmap) ============
(function () {
    if (!document.querySelector('link[href*="css/calendar.css"]')) {
        const css = document.createElement('link');
        css.rel = 'stylesheet'; css.href = 'css/calendar.css?v=14';
        document.head.appendChild(css);
    }

    let view = new Date(); view.setDate(1);
    let renderSeq = 0;
    let calState = { y: 0, m: 0, byDay: {}, byWeek: {} };
    const esc = (s) => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s ?? ''));
    const fmtCur = (v) => (typeof formatCurrency === 'function' ? formatCurrency(v) : ('$' + Number(v || 0).toFixed(2)));
    const fmtNum = (v) => {
        if (v === null || v === undefined || v === '' || isNaN(Number(v))) return null;
        const n = Number(v);
        return Number.isInteger(n) ? String(n) : String(parseFloat(n.toFixed(5)));
    };

    function compact(v) {
        const sign = v < 0 ? '-' : '';
        const a = Math.abs(v);
        if (a >= 1000) return sign + '$' + (a / 1000).toFixed(a < 10000 ? 1 : 0) + 'K';
        return sign + '$' + a.toFixed(0);
    }

    function weekCell(pl, n, has, weekIdx) {
        if (!has || !n) return '<div class="tv-cal-cell empty"></div>';
        const cls = pl > 0 ? 'win' : pl < 0 ? 'loss' : '';
        return `<div class="tv-cal-cell week has-trades ${cls}" role="button" tabindex="0" data-cal-week="${weekIdx}" aria-label="View ${n} trade${n === 1 ? '' : 's'} for week">
            <div class="tv-cal-pl">${compact(pl)}</div>
            <div class="tv-cal-n">${n} trade${n === 1 ? '' : 's'}</div>
        </div>`;
    }

    function closePopup(immediate = false) {
        const ov = document.getElementById('tvCalPopupOverlay');
        if (!ov) return;
        if (immediate) {
            ov.remove();
            return;
        }
        if (ov.classList.contains('is-closing')) return;
        ov.classList.add('is-closing');
        const pop = ov.querySelector('.tv-cal-popup');
        const finish = () => { if (ov.parentNode) ov.remove(); };
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!reduced && pop && typeof pop.animate === 'function') {
            const dx = Math.round((ov.__tvDx || 0) * 0.45);
            const dy = Math.round((ov.__tvDy || 0) * 0.45);
            ov.animate([{ opacity: 1 }, { opacity: 0 }], {
                duration: 155,
                easing: 'ease-in',
                fill: 'forwards'
            });
            const anim = pop.animate(
                [
                    { opacity: 1, transform: 'translate3d(0, 0, 0) scale3d(1, 1, 1)' },
                    { opacity: 0, transform: `translate3d(${dx}px, ${dy}px, 0) scale3d(0.68, 0.68, 1)` }
                ],
                { duration: 165, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }
            );
            anim.onfinish = finish;
            setTimeout(finish, 220);
        } else {
            finish();
        }
    }

    function openPopup(title, list, sourceRect) {
        if (!list || !list.length) return;
        const old = document.getElementById('tvCalPopupOverlay');
        if (old) old.remove();

        const tradeById = new Map();
        const totalPl = list.reduce((s, t) => s + (Number(t.profitLoss) || 0), 0);
        const netCls = totalPl > 0 ? 'win' : totalPl < 0 ? 'loss' : 'flat';
        const itemsHtml = list.map((t) => {
            const dir = String(t.direction || '').toLowerCase();
            const pl = Number(t.profitLoss) || 0;
            const levels = [
                ['Entry', fmtNum(t.entryPrice)],
                ['Exit', fmtNum(t.exitPrice)],
                ['Stop', fmtNum(t.stopLoss)],
                ['Size', fmtNum(t.positionSize)],
                ['R', fmtNum(t.rMultiple) !== null ? fmtNum(t.rMultiple) + 'R' : null]
            ].filter(([, val]) => val !== null);
            const chips = [
                t.session ? esc(t.session) : '',
                t.emotionBefore ? esc(t.emotionBefore) : '',
                t.tradeGrade ? `Grade ${esc(t.tradeGrade)}` : ''
            ].filter(Boolean);
            const note = (t.notes || '').trim();
            const idStr = String(t.id ?? '');
            if (idStr) tradeById.set(idStr, t);
            return `
            <div class="tv-cal-pop-item">
                <div class="tv-cal-pop-top">
                    <div class="tv-cal-pop-left">
                        <span class="badge ${dir === 'long' ? 'badge-long' : 'badge-short'}">${esc(t.direction || 'N/A')}</span>
                        <span class="tv-cal-pop-sym">${esc(t.symbol || 'Unknown')}</span>
                        ${t.strategy ? `<span class="tv-cal-pop-strat">· ${esc(t.strategy)}</span>` : ''}
                    </div>
                    <div class="tv-cal-pop-pl ${pl >= 0 ? 'text-success' : 'text-danger'}">${fmtCur(pl)}</div>
                </div>
                ${levels.length ? `<div class="tv-cal-pop-stats">${levels.map(([k, v]) => `
                    <div class="tv-cal-pop-stat"><small>${k}</small><span>${esc(v)}</span></div>`).join('')}</div>` : ''}
                ${note ? `<div class="tv-cal-pop-note">${esc(note)}</div>` : ''}
                <div class="tv-cal-pop-foot">
                    <div class="tv-cal-pop-chips">${chips.map(c => `<span class="tv-cal-pop-chip">${c}</span>`).join('')}</div>
                    ${idStr ? `<button type="button" class="tv-cal-pop-full" data-full-id="${esc(idStr)}">Full details →</button>` : ''}
                </div>
            </div>`;
        }).join('');

        const ov = document.createElement('div');
        ov.id = 'tvCalPopupOverlay';
        ov.className = 'tv-cal-pop-overlay';
        let dx = 0, dy = 0;
        if (sourceRect && window.innerWidth > 0 && window.innerHeight > 0) {
            const cellCx = sourceRect.left + sourceRect.width / 2;
            const cellCy = sourceRect.top + sourceRect.height / 2;
            dx = Math.max(-110, Math.min(110, Math.round((cellCx - window.innerWidth / 2) * 0.34)));
            dy = Math.max(-84, Math.min(84, Math.round((cellCy - window.innerHeight / 2) * 0.34)));
            const cxPct = (cellCx / window.innerWidth) * 100;
            const cyPct = (cellCy / window.innerHeight) * 100;
            const ox = Math.max(22, Math.min(78, Math.round(cxPct)));
            const oy = Math.max(22, Math.min(78, Math.round(cyPct)));
            ov.style.setProperty('--tv-pop-ox', ox + '%');
            ov.style.setProperty('--tv-pop-oy', oy + '%');
        }
        ov.__tvDx = dx;
        ov.__tvDy = dy;
        ov.innerHTML = `
            <div class="tv-cal-popup" role="dialog" aria-modal="true" aria-label="${esc(title)}">
                <div class="tv-cal-pop-head">
                    <div>
                        <div class="tv-cal-pop-title">${esc(title)}</div>
                        <div class="tv-cal-pop-sub">${list.length} trade${list.length === 1 ? '' : 's'}</div>
                    </div>
                    <div class="tv-cal-pop-head-right">
                        <span class="tv-cal-pop-net ${netCls}">${fmtCur(totalPl)}</span>
                        <button type="button" class="tv-cal-pop-close" aria-label="Close">✕</button>
                    </div>
                </div>
                <div class="tv-cal-pop-list">${itemsHtml}</div>
            </div>`;

        document.body.appendChild(ov);
        const popEl = ov.querySelector('.tv-cal-popup');
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!reduced && popEl && typeof popEl.animate === 'function') {
            ov.animate([{ opacity: 0 }, { opacity: 1 }], {
                duration: 200,
                easing: 'ease-out',
                fill: 'both'
            });
            popEl.animate(
                [
                    { opacity: 0, transform: `translate3d(${dx}px, ${dy}px, 0) scale3d(0.45, 0.45, 1)` },
                    { opacity: 1, transform: 'translate3d(0, 0, 0) scale3d(1, 1, 1)' }
                ],
                { duration: 260, easing: 'cubic-bezier(0.25, 0.9, 0.3, 1)', fill: 'both' }
            );
        }
        const onKey = (e) => { if (e.key === 'Escape') { document.removeEventListener('keydown', onKey); closePopup(); } };
        document.addEventListener('keydown', onKey);
        ov.addEventListener('click', (e) => {
            if (e.target === ov || e.target.closest('.tv-cal-pop-close')) {
                document.removeEventListener('keydown', onKey);
                closePopup();
                return;
            }
            const fullBtn = e.target.closest('.tv-cal-pop-full');
            if (fullBtn) {
                const tid = fullBtn.dataset.fullId;
                const tradeObj = tradeById.get(tid) || null;
                document.removeEventListener('keydown', onKey);
                closePopup(true);
                if (window.trades && typeof window.trades.showTradeDetail === 'function') {
                    window.trades.showTradeDetail(tid, tradeObj);
                }
            }
        });
    }

    function triggerCell(cell) {
        if (!cell || !cell.classList.contains('has-trades')) return;
        const { y, m, byDay, byWeek } = calState;
        const parseDate = typeof parseLocalDate === 'function' ? parseLocalDate : (d => new Date(d));
        const rect = cell.getBoundingClientRect();
        if (cell.dataset.calDay) {
            const dayNum = Number(cell.dataset.calDay);
            const info = byDay[dayNum];
            if (!info || !info.trades.length) return;
            const dObj = new Date(y, m, dayNum);
            const label = dObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
            openPopup(label, info.trades, rect);
        } else if (cell.dataset.calWeek !== undefined) {
            const wk = byWeek[Number(cell.dataset.calWeek)];
            if (!wk || !wk.trades.length) return;
            const sLbl = new Date(y, m, wk.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            const eLbl = new Date(y, m, wk.end).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            const sorted = [...wk.trades].sort((a, b) => parseDate(b.entryDate) - parseDate(a.entryDate));
            openPopup(`Week · ${sLbl} – ${eLbl}`, sorted, rect);
        }
    }

    function bindBox(box) {
        if (!box || box.dataset.calBound === '1') return;
        box.dataset.calBound = '1';
        box.addEventListener('click', (e) => {
            const el = e.target instanceof Element ? e.target : e.target.parentElement;
            if (!el) return;
            if (el.closest('#tvCalPrev')) {
                e.stopPropagation();
                view = new Date(view.getFullYear(), view.getMonth() - 1, 1);
                render();
                return;
            }
            if (el.closest('#tvCalNext')) {
                e.stopPropagation();
                view = new Date(view.getFullYear(), view.getMonth() + 1, 1);
                render();
                return;
            }
            const cell = el.closest('.tv-cal-cell.has-trades');
            if (cell) triggerCell(cell);
        });
        box.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const el = e.target instanceof Element ? e.target : e.target.parentElement;
            if (!el) return;
            const cell = el.closest('.tv-cal-cell.has-trades');
            if (cell) {
                e.preventDefault();
                triggerCell(cell);
            }
        });
    }

    async function render() {
        const dash = document.getElementById('dashboard');
        if (!dash || typeof db === 'undefined') return;

        let box = document.getElementById('tvCalendar');
        if (!box) {
            const anchor = document.getElementById('monthlyGrid');
            if (!anchor) return;
            box = document.createElement('div');
            box.id = 'tvCalendar';
            anchor.closest('.chart-container').after(box);
        }
        bindBox(box);

        const seq = ++renderSeq;
        const tradeList = await db.getAllTrades();
        if (seq !== renderSeq) return;
        const y = view.getFullYear(), m = view.getMonth();
        const monthName = view.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

        const byDay = {};
        const parseDate = typeof parseLocalDate === 'function' ? parseLocalDate : (d => new Date(d));
        tradeList.forEach(t => {
            const d = parseDate(t.entryDate);
            if (!isNaN(d.getTime()) && d.getFullYear() === y && d.getMonth() === m) {
                const k = d.getDate();
                byDay[k] = byDay[k] || { pl: 0, n: 0, trades: [] };
                byDay[k].pl += t.profitLoss || 0;
                byDay[k].n++;
                byDay[k].trades.push(t);
            }
        });
        const monthTotal = Object.values(byDay).reduce((s, d) => s + d.pl, 0);
        const maxAbs = Math.max(1, ...Object.values(byDay).map(d => Math.abs(d.pl)));

        const firstDow = new Date(y, m, 1).getDay();
        const dim = new Date(y, m + 1, 0).getDate();
        const today = new Date();

        let html = '<div class="tv-cal-grid">';
        ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Week'].forEach(d => html += `<div class="tv-cal-dow">${d}</div>`);

        for (let i = 0; i < firstDow; i++) html += '<div class="tv-cal-cell empty"></div>';

        const isLight = document.documentElement.getAttribute('data-theme') === 'light';
        const byWeek = {};
        let dow = firstDow, wPl = 0, wN = 0, rowHas = false, weekIdx = 0, wTrades = [], wStartDay = 1, wEndDay = 1;
        for (let day = 1; day <= dim; day++) {
            if (dow === 0 || day === 1) wStartDay = day;
            wEndDay = day;
            const info = byDay[day];
            const isFuture = new Date(y, m, day) > today;
            if (info && info.n > 0) {
                wPl += info.pl; wN += info.n; rowHas = true;
                wTrades.push(...info.trades);
                const cls = info.pl > 0 ? 'win' : info.pl < 0 ? 'loss' : '';
                const t = Math.abs(info.pl) / maxAbs;
                const op = isLight ? (0.90 + 0.10 * t).toFixed(2) : (0.75 + 0.25 * t).toFixed(2);
                html += `<div class="tv-cal-cell has-trades ${cls}" role="button" tabindex="0" data-cal-day="${day}" aria-label="View ${info.n} trade${info.n === 1 ? '' : 's'} on ${monthName} ${day}" style="${cls ? `opacity:${op}` : ''}">
                    <div class="tv-cal-day">${day}</div>
                    <div class="tv-cal-pl">${compact(info.pl)}</div>
                    <div class="tv-cal-n">${info.n} trade${info.n === 1 ? '' : 's'}</div>
                </div>`;
            } else {
                html += `<div class="tv-cal-cell ${isFuture ? 'future' : ''}"><div class="tv-cal-day">${day}</div></div>`;
            }
            dow++;
            if (dow === 7) {
                if (rowHas && wN > 0) {
                    byWeek[weekIdx] = { start: wStartDay, end: wEndDay, trades: wTrades.slice() };
                }
                html += weekCell(wPl, wN, rowHas, weekIdx);
                weekIdx++; dow = 0; wPl = 0; wN = 0; rowHas = false; wTrades = [];
            }
        }
        if (dow !== 0) {
            for (let i = dow; i < 7; i++) html += '<div class="tv-cal-cell empty"></div>';
            if (rowHas && wN > 0) {
                byWeek[weekIdx] = { start: wStartDay, end: wEndDay, trades: wTrades.slice() };
            }
            html += weekCell(wPl, wN, rowHas, weekIdx);
        }
        html += '</div>';

        calState = { y, m, byDay, byWeek };

        box.innerHTML = `
        <div class="tv-cal">
            <div class="tv-cal-head">
                <div style="display:flex;align-items:center;gap:.75rem;">
                    <button type="button" class="tv-cal-btn" id="tvCalPrev" aria-label="Previous month">←</button>
                    <div class="tv-cal-title">${monthName}</div>
                    <button type="button" class="tv-cal-btn" id="tvCalNext" aria-label="Next month">→</button>
                </div>
                <div class="tv-cal-total ${monthTotal >= 0 ? 'text-success' : 'text-danger'}">${compact(monthTotal)}</div>
            </div>
            ${html}
        </div>`;
    }

    function hook() {
        if (typeof dashboard !== 'undefined' && !dashboard.__calHooked) {
            dashboard.__calHooked = true;
            const orig = dashboard.loadDashboard.bind(dashboard);
            dashboard.loadDashboard = async function () { const r = await orig(); render(); return r; };
        }
    }
    function boot() { hook(); render(); }

    if (document.readyState !== 'loading') boot();
    else window.addEventListener('DOMContentLoaded', boot);
    window.addEventListener('tv-client-ready', () => {
        if (!(typeof dashboard !== 'undefined' && dashboard._isLoading)) boot();
    });
    window.addEventListener('tv-theme-changed', () => render());
})();
