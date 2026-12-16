// ============ TradeVault Upgrade Pack: grade analytics + pro calculator ============
(function () {
    let gradeSeq = 0;
    async function gradeChart() {
        const sec = document.getElementById('analytics');
        const grid = sec ? sec.querySelector('.analytics-full-grid') : null;
        if (!sec || !sec.classList.contains('active') || !grid || typeof Chart === 'undefined' || typeof db === 'undefined') return;
        const seq = ++gradeSeq;
        const prevCanvas = document.getElementById('gradeCanvas');
        if (prevCanvas && typeof Chart.getChart === 'function') {
            const prevChart = Chart.getChart(prevCanvas);
            if (prevChart) prevChart.destroy();
        }
        const existingGrade = document.getElementById('gradeChartCard');
        if (existingGrade) existingGrade.remove();
        const trades = (await db.getAllTrades()).filter(t => t.tradeGrade);
        if (seq !== gradeSeq || !trades.length || !sec.classList.contains('active')) return;
        const stale = document.getElementById('gradeChartCard');
        if (stale) stale.remove();
        const grades = ['A', 'B', 'C', 'D', 'F'];
        const stats = grades.map(g => {
            const ts = trades.filter(t => t.tradeGrade === g);
            const w = ts.filter(t => t.profitLoss > 0).length;
            return { g, n: ts.length, wr: ts.length ? Math.round(w / ts.length * 100) : 0 };
        });
        grid.insertAdjacentHTML('beforeend', '<div class="chart-container" id="gradeChartCard"><h3>Win Rate by Trade Grade</h3><div class="chart-canvas-wrap"><canvas id="gradeCanvas"></canvas></div></div>');
        const light = document.documentElement.getAttribute('data-theme') === 'light';
        const dpr = typeof tvChartDpr === 'function' ? tvChartDpr() : Math.min(3, Math.max(2, window.devicePixelRatio || 1));
        const axisFont = { family: "'Inter', -apple-system, sans-serif", size: 12, weight: '600' };
        const canvas = document.getElementById('gradeCanvas');
        if (!canvas) return;
        new Chart(canvas, {
            type: 'bar',
            data: {
                labels: stats.map(s => 'Grade ' + s.g),
                datasets: [{ data: stats.map(s => s.wr), backgroundColor: light ? ['#047857', '#0F172A', '#334155', '#475569', '#B91C1C'] : ['#34D399', '#E2E8F0', '#94A3B8', '#64748B', '#F87171'], borderRadius: 9, borderSkipped: false }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                devicePixelRatio: dpr,
                plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${c.parsed.y}% win rate · ${stats[c.dataIndex].n} trades` } } },
                scales: {
                    x: { grid: { display: false }, border: { display: false }, ticks: { color: light ? '#0F172A' : '#CBD5E1', font: axisFont, padding: 8 } },
                    y: { beginAtZero: true, max: 100, border: { display: false }, ticks: { color: light ? '#0F172A' : '#CBD5E1', font: axisFont, padding: 8, callback: v => v + '%' }, grid: { color: light ? 'rgba(15,23,42,0.12)' : 'rgba(217,224,231,0.085)' } }
                }
            }
        });
    }

    function proCalc() {
        const sec = document.getElementById('calculators');
        if (!sec) return;
        const startBal = (typeof window.tvGetStartingBalance === 'function' && window.tvGetStartingBalance() > 0) ? window.tvGetStartingBalance() : '';
        const existing = document.getElementById('proCalcCard');
        if (existing) {
            const b = existing.querySelector('#pcBal');
            if (b && !b.dataset.edited) b.value = startBal;
            return;
        }
        const card = document.createElement('div');
        card.id = 'proCalcCard'; card.className = 'card calculator-card';
        card.innerHTML = `<h3>Pro Position Size Calculator</h3>
          <div class="form-group"><label>Instrument</label><select class="form-control" id="pcInst">
            <option value="100000">Forex — Standard Lot (100,000)</option>
            <option value="100">Gold / XAUUSD (100 oz)</option>
            <option value="1">Index / US100 (×1)</option>
            <option value="1c">Crypto — BTC/ETH (×1)</option>
            <option value="custom">Custom contract size</option>
          </select></div>
          <div class="form-group" id="pcCustomWrap" style="display:none;"><label>Contract Size</label><input class="form-control" type="number" id="pcCustom" value="10"></div>
          <div class="form-grid">
            <div class="form-group"><label>Balance ($)</label><input class="form-control" type="number" id="pcBal" placeholder="10000" value="${startBal}"></div>
            <div class="form-group"><label>Risk %</label><input class="form-control" type="number" step="0.1" id="pcRisk" value="1"></div>
            <div class="form-group"><label>Entry Price</label><input class="form-control" type="number" step="any" id="pcEntry"></div>
            <div class="form-group"><label>Stop Loss</label><input class="form-control" type="number" step="any" id="pcStop"></div>
            <div class="form-group"><label>Take Profit (optional)</label><input class="form-control" type="number" step="any" id="pcTp"></div>
          </div>
          <div class="tf-calc" id="pcOut" style="margin:.7rem 0;">Position size: — enter entry & stop loss</div>
          <div style="display:flex;gap:.5rem;flex-wrap:wrap;">
            <button class="btn btn-primary" id="pcCalc">Calculate</button>
            <button class="btn btn-secondary" id="pcUse">Use in Add Trade</button>
          </div>`;
        const hdr = sec.querySelector('.section-header, .dash-header');
        if (hdr) hdr.after(card); else sec.prepend(card);
        card.querySelector('#pcBal').addEventListener('input', (e) => { e.target.dataset.edited = '1'; });
        const inst = card.querySelector('#pcInst');
        inst.onchange = () => { card.querySelector('#pcCustomWrap').style.display = (inst.value === 'custom') ? '' : 'none'; };
        const calc = () => {
            const cs = inst.value === 'custom' ? (parseFloat(card.querySelector('#pcCustom').value) || 1) : parseFloat(inst.value);
            const bal = parseFloat(card.querySelector('#pcBal').value) || 0;
            const rp = parseFloat(card.querySelector('#pcRisk').value) || 0;
            const e = parseFloat(card.querySelector('#pcEntry').value);
            const s = parseFloat(card.querySelector('#pcStop').value);
            const tp = parseFloat(card.querySelector('#pcTp').value);
            const out = card.querySelector('#pcOut');
            if (!(bal > 0 && rp > 0 && e > 0 && s > 0 && e !== s)) {
                out.innerHTML = 'Position size: — enter balance, risk %, entry & stop loss';
                return null;
            }
            const risk$ = bal * rp / 100;
            const dist = Math.abs(e - s);
            const lots = risk$ / (dist * cs);
            const units = lots * cs;
            const rr = tp ? (Math.abs(tp - e) / dist).toFixed(2) : null;
            out.innerHTML = `Risk: <strong>${formatCurrency(risk$)}</strong> · Size: <strong>${lots.toFixed(2)} lots</strong> (${formatNumber(units, 0)} units) · Reward: <strong>${rr ? rr + 'R' : '—'}</strong>`;
            return { lots, e, s, tp };
        };
        card.querySelector('#pcCalc').onclick = calc;
        card.querySelector('#pcUse').onclick = () => {
            const r = calc();
            if (!r) return showToast('Enter entry & stop first', 'warning');
            trades.showTradeModal();
            setTimeout(() => {
                const f = document.getElementById('tradeForm'); if (!f) return;
                const set = (n, val) => { const el = f.querySelector(`[name="${n}"]`); if (el) { el.value = val; el.dispatchEvent(new Event('input')); } };
                set('positionSize', r.lots.toFixed(2));
                set('entryPrice', r.e); set('stopLoss', r.s);
                if (r.tp) set('takeProfit', r.tp);
                showToast('Size applied to trade form');
            }, 300);
        };
    }

    function boot() {
        proCalc();
        if (typeof dashboard !== 'undefined' && !dashboard.__upgradeHooked && dashboard.loadAnalytics) {
            dashboard.__upgradeHooked = true;
            const oa = dashboard.loadAnalytics.bind(dashboard);
            dashboard.loadAnalytics = async function () { const r = await oa(); gradeChart(); return r; };
        }
    }
    window.addEventListener('tv-scope-changed', () => {
        const b = document.getElementById('pcBal');
        if (b) delete b.dataset.edited;
        proCalc();
    });
    const mo = new MutationObserver(() => {
        const c = document.getElementById('calculators');
        if (c && c.classList.contains('active')) proCalc();
    });
    const calcEl = document.getElementById('calculators');
    if (calcEl) mo.observe(calcEl, { attributes: true, attributeFilter: ['class'] });
    if (document.readyState === 'complete') setTimeout(boot, 700);
    else window.addEventListener('load', () => setTimeout(boot, 700));
})();
