// ============ TradeVault Weekly Auto-Review v2 ============
(function () {
    function getKey() {
        return window.tvScope ? window.tvScope.getAccountKey('tv_weekly_reviews') : 'tv_weekly_reviews';
    }

    function generateReview() {
        if (typeof db === 'undefined') return;
        const now = new Date();
        const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
        const parseDate = typeof parseLocalDate === 'function' ? parseLocalDate : (d => new Date(d));
        db.getAllTrades().then(trades => {
            const weekTrades = trades.filter(t => parseDate(t.entryDate) >= cutoff);
            if (weekTrades.length === 0) return showToast('No trades recorded in the last 7 days.', 'warning');

            const wins = weekTrades.filter(t => t.profitLoss > 0);
            const losses = weekTrades.filter(t => t.profitLoss < 0);
            const winRate = Math.round((wins.length / weekTrades.length) * 100);
            const netPnL = weekTrades.reduce((sum, t) => sum + t.profitLoss, 0);
            const gradeCounts = {};
            weekTrades.forEach(t => { const g = t.tradeGrade || 'N/A'; gradeCounts[g] = (gradeCounts[g] || 0) + 1; });
            const bestGrade = ['A', 'B', 'C', 'D', 'F'].find(g => gradeCounts[g]) || 'N/A';
            const mistakes = {};
            weekTrades.forEach(t => {
                if (t.profitLoss < 0 && t.mistakes) {
                    const rawMs = Array.isArray(t.mistakes) ? t.mistakes : String(t.mistakes).split(',');
                    rawMs.forEach(m => {
                        const c = String(m || '').trim(); if (c) mistakes[c] = (mistakes[c] || 0) + Math.abs(t.profitLoss);
                    });
                }
            });
            const topMistake = Object.entries(mistakes).sort((a, b) => b[1] - a[1])[0];

            let text = `WEEKLY TRADING REVIEW\n\n`;
            text += `You took ${weekTrades.length} trades over the last 7 days.\n`;
            text += `- Win Rate: ${winRate}% (${wins.length}W / ${losses.length}L)\n`;
            text += `- Net P&L: ${formatCurrency(netPnL)}\n\n`;
            text += `EXECUTION QUALITY\nYour most common trade grade was ${bestGrade}.\n\n`;
            if (topMistake) text += `AREA FOR IMPROVEMENT\nYour most expensive mistake was "${topMistake[0]}", costing ${formatCurrency(topMistake[1])} this week.\n\n`;
            else text += `AREA FOR IMPROVEMENT\nNo major mistakes recorded this week. Excellent discipline!\n\n`;
            text += `FOCUS FOR NEXT WEEK\n`;
            if (winRate < 40) text += `Focus on trade selection. Wait for A+ setups only.`;
            else if (netPnL < 0 && winRate > 50) text += `Your winners are too small. Let winning trades run longer.`;
            else if (netPnL > 0) text += `You are profitable. Stick to the exact routine that got you here.`;
            else text += `Review your trading plan and reduce position size until confidence returns.`;

            showReviewModal(text);
        });
    }

    function showReviewModal(text) {
        const ov = document.getElementById('modalOverlay');
        if (!ov) return;
        const esc = s => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s ?? ''));
        ov.innerHTML = `
            <div class="modal" style="max-width: 620px;">
                <div class="modal-header"><h2>Weekly Auto-Review</h2><button class="modal-close" onclick="app.closeModal()">✕</button></div>
                <div class="modal-body">
                    <div style="white-space:pre-wrap;font-size:.88rem;line-height:1.7;color:var(--text-secondary);" id="reviewText">${esc(text)}</div>
                    <div style="margin-top:1rem;border-top:1px solid var(--border-color);padding-top:.8rem;">
                        <h5 style="margin-bottom:.5rem;">Saved Reviews</h5>
                        <div id="wkHistory" style="max-height:140px;overflow-y:auto;font-size:.8rem;color:var(--text-secondary);"></div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-text" onclick="navigator.clipboard.writeText(document.getElementById('reviewText').innerText); showToast('Copied to clipboard!')">Copy</button>
                    <button class="btn btn-secondary" id="wkSave">Save</button>
                    <button class="btn btn-secondary" id="wkPdf">PDF</button>
                    <button class="btn btn-primary" onclick="app.closeModal()">Done</button>
                </div>
            </div>`;
        ov.classList.add('active');
        renderHistory();
        document.getElementById('wkSave').onclick = () => {
            const key = getKey();
            const arr = JSON.parse(localStorage.getItem(key) || '[]');
            arr.unshift({ ts: Date.now(), text });
            localStorage.setItem(key, JSON.stringify(arr.slice(0, 30)));
            showToast('Review saved to history');
            renderHistory();
        };
        document.getElementById('wkPdf').onclick = () => toPdf(text);
    }

    function renderHistory() {
        const el = document.getElementById('wkHistory');
        if (!el) return;
        const arr = JSON.parse(localStorage.getItem(getKey()) || '[]');
        const esc = s => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s ?? ''));
        el.innerHTML = arr.length ? arr.map((r, i) =>
            `<div class="wk-hist-item" data-wk-idx="${i}" style="display:flex;align-items:center;gap:.45rem;padding:.4rem .55rem;border-radius:8px;cursor:pointer;margin-bottom:.3rem;background:var(--bg-glass);color:var(--text-primary);border:1px solid var(--border-color);">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;opacity:.75;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                <span>${esc(new Date(r.ts).toLocaleDateString())} — ${esc(r.text.split('\n')[2] || 'Weekly review')}</span>
            </div>`).join('') : '<div style="color:var(--text-tertiary);">No saved reviews yet.</div>';
        el.querySelectorAll('.wk-hist-item').forEach(item => {
            item.addEventListener('click', () => {
                const idx = parseInt(item.dataset.wkIdx, 10);
                const latest = JSON.parse(localStorage.getItem(getKey()) || '[]');
                const rt = document.getElementById('reviewText');
                if (rt && latest[idx]) rt.innerText = latest[idx].text;
            });
        });
    }

    function toPdf(text) {
        if (!(window.jspdf && window.jspdf.jsPDF)) return showToast('PDF library not loaded on this page', 'warning');
        const doc = new jspdf.jsPDF();
        const lines = doc.splitTextToSize(text, 180);
        doc.setFontSize(11);
        doc.text(lines, 15, 20);
        doc.save('TradeVault-Weekly-Review.pdf');
        showToast('PDF downloaded');
    }

    function injectButton() {
        const dashHeader = document.querySelector('#dashboard .dash-header') || document.querySelector('.dash-header');
        if (!dashHeader || document.getElementById('weeklyReviewBtn')) return;
        const btn = document.createElement('button');
        btn.id = 'weeklyReviewBtn'; btn.className = 'btn btn-secondary';
        btn.textContent = 'Weekly Review';
        btn.onclick = generateReview;
        const host = dashHeader.querySelector('.dash-header-tools') || dashHeader.querySelector('.dash-header-right') || dashHeader;
        const reportBtn = document.getElementById('reportBtn') || document.getElementById('monthlyReportBtn');
        if (reportBtn && reportBtn.parentElement === host) reportBtn.after(btn); else host.appendChild(btn);
    }

    function boot() {
        injectButton();
        if (typeof dashboard !== 'undefined' && !dashboard.__wkHooked) {
            dashboard.__wkHooked = true;
            const orig = dashboard.loadDashboard.bind(dashboard);
            dashboard.loadDashboard = async function () { const r = await orig(); injectButton(); return r; };
        }
    }
    if (document.readyState === 'complete') setTimeout(boot, 500);
    else window.addEventListener('load', () => setTimeout(boot, 500));
})();
