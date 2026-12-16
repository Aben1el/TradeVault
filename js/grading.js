// ============ TradeVault Trade Grader & Cost of Mistakes ============
(function () {
    const st = document.createElement('style');
    st.textContent = `
        .grade-badge { padding: .2rem .7rem; border-radius: 100px; font-size: .75rem; font-weight: 800; margin-left: .8rem; vertical-align: middle; }
        .grade-A { background: rgba(46,189,133,.15); color: #2ebd85; border: 1px solid rgba(46,189,133,.4); }
        html[data-theme="light"] .grade-A { background: rgba(4,120,87,.14); color: #047857; border-color: rgba(4,120,87,.36); }
        .grade-B { background: rgba(217,224,231,.14); color: #D9E0E7; border: 1px solid rgba(217,224,231,.35); }
        html[data-theme="light"] .grade-B { background: rgba(15,23,42,.09); color: #0B111E; border-color: rgba(15,23,42,.26); }
        .grade-C { background: rgba(245,158,11,.15); color: #f59e0b; border: 1px solid rgba(245,158,11,.4); }
        html[data-theme="light"] .grade-C { background: rgba(180,83,9,.14); color: #78350F; border-color: rgba(180,83,9,.36); }
        .grade-D { background: rgba(249,115,22,.15); color: #f97316; border: 1px solid rgba(249,115,22,.4); }
        html[data-theme="light"] .grade-D { background: rgba(194,65,12,.14); color: #9A3412; border-color: rgba(194,65,12,.36); }
        .grade-F { background: rgba(229,83,107,.15); color: #e5536b; border: 1px solid rgba(229,83,107,.4); }
        html[data-theme="light"] .grade-F { background: rgba(185,28,28,.12); color: #991B1B; border-color: rgba(185,28,28,.36); }
        .grade-live { position: absolute; top: 1rem; right: 1rem; }
    `;
    document.head.appendChild(st);

    const BAD_EMOTIONS = ['FOMO', 'Fear', 'Greedy', 'Anxious'];

    function calculateGrade(form) {
        const checkedMistakes = [...form.querySelectorAll('.tf-mk input[type="checkbox"]:checked:not([name="ruleBroken"])')].map(i => i.value);
        const ruleBroken = !!(form.querySelector('[name="ruleBroken"]') || {}).checked;
        const emotionBefore = (form.querySelector('[name="emotionBefore"]') || {}).value || '';
        const discipline = (form.querySelector('[name="discipline"]') || {}).value || '';

        if (window.tvTradesLogic && typeof window.tvTradesLogic.computeTradeGrade === 'function') {
            return window.tvTradesLogic.computeTradeGrade({
                mistakes: checkedMistakes,
                ruleBroken,
                emotionBefore,
                discipline
            });
        }

        let score = 100 - checkedMistakes.length * 15;
        if (ruleBroken) score -= 30;
        if (BAD_EMOTIONS.includes(emotionBefore)) score -= 15;
        const discNum = parseFloat(discipline);
        if (!isNaN(discNum) && discNum < 5) score -= 10;
        score = Math.max(0, Math.min(100, score));
        let grade = 'F';
        if (score >= 90) grade = 'A';
        else if (score >= 80) grade = 'B';
        else if (score >= 70) grade = 'C';
        else if (score >= 60) grade = 'D';
        return { score, grade };
    }

    // 1. Inject Live Grade into Add Trade Modal (scoped to #modalOverlay)
    const ovRoot = document.getElementById('modalOverlay');
    if (ovRoot) new MutationObserver(() => {
        const modal = ovRoot.querySelector('.modal');
        if (!modal || modal.dataset.graded) return;
        const form = document.getElementById('tradeForm');
        if (!form) return;
        modal.dataset.graded = '1';

        const header = modal.querySelector('.modal-header h2');
        if (!header) return;
        const badge = document.createElement('span');
        badge.className = 'grade-badge grade-A';
        badge.textContent = 'Grade: A (100)';
        header.appendChild(badge);

        const updateGrade = () => {
            const { grade, score } = calculateGrade(form);
            badge.textContent = `Grade: ${grade} (${score})`;
            badge.className = `grade-badge grade-${grade}`;
            form.dataset.tradeGrade = grade;
            form.dataset.tradeScore = String(score);
        };

        form.addEventListener('input', updateGrade);
        form.addEventListener('change', updateGrade);
        updateGrade();

        const saveBtn = document.getElementById('tfSave');
        if (saveBtn) {
            const origClick = saveBtn.onclick;
            saveBtn.onclick = async (e) => {
                updateGrade();
                if (origClick) await origClick(e);
            };
        }
    }).observe(ovRoot, { childList: true });

    // 2. Hook db.save to include grade when tradeForm is active
    if (typeof db !== 'undefined' && !db.__gradeHook) {
        db.__gradeHook = true;
        const origAdd = db.addTrade.bind(db);
        db.addTrade = async (data) => {
            const form = document.getElementById('tradeForm');
            const ov = document.getElementById('modalOverlay');
            if (form && ov && ov.classList.contains('active') && !data.tradeGrade) {
                const { grade, score } = calculateGrade(form);
                data.tradeGrade = grade;
                data.tradeScore = score;
            }
            return origAdd(data);
        };
        const origUpd = db.updateTrade.bind(db);
        db.updateTrade = async (data) => {
            const form = document.getElementById('tradeForm');
            const ov = document.getElementById('modalOverlay');
            if (form && ov && ov.classList.contains('active') && !data.tradeGrade) {
                const { grade, score } = calculateGrade(form);
                data.tradeGrade = grade;
                data.tradeScore = score;
            }
            return origUpd(data);
        };
    }

    // 3. Cost of Mistakes Chart in Analytics
    let costSeq = 0;
    async function costOfMistakes() {
        const sec = document.getElementById('analytics');
        const grid = sec ? sec.querySelector('.analytics-full-grid') : null;
        if (!sec || !sec.classList.contains('active') || !grid || typeof Chart === 'undefined' || typeof db === 'undefined') return;
        const seq = ++costSeq;
        const prevCanvas = document.getElementById('costCanvas');
        if (prevCanvas && typeof Chart.getChart === 'function') {
            const prevChart = Chart.getChart(prevCanvas);
            if (prevChart) prevChart.destroy();
        }
        const existingCost0 = document.getElementById('costCard');
        if (existingCost0) existingCost0.remove();
        const trades = await db.getAllTrades();
        if (seq !== costSeq || !trades.length || !sec.classList.contains('active')) return;

        const mistakes = {};
        trades.forEach(t => {
            if (t.profitLoss < 0) { // Only count losses
                const ms = (Array.isArray(t.mistakes) ? t.mistakes : String(t.mistakes || '').split(','))
                    .map(s => String(s || '').trim())
                    .filter(Boolean);
                ms.forEach(m => { mistakes[m] = (mistakes[m] || 0) + Math.abs(t.profitLoss); });
            }
            // Also count bad emotions as "mistakes"
            if (t.profitLoss < 0 && BAD_EMOTIONS.includes(t.emotionBefore)) {
                const key = `Emotion: ${t.emotionBefore}`;
                mistakes[key] = (mistakes[key] || 0) + Math.abs(t.profitLoss);
            }
        });

        const entries = Object.entries(mistakes).sort((a, b) => b[1] - a[1]).slice(0, 5);
        if (!entries.length) return;

        const existingCost = document.getElementById('costCard');
        if (existingCost) existingCost.remove();
        grid.insertAdjacentHTML('beforeend', `
            <div class="chart-container" id="costCard">
                <h3>Cost of Mistakes (Top 5)</h3>
                <div class="chart-canvas-wrap"><canvas id="costCanvas"></canvas></div>
            </div>`);
        const light = document.documentElement.getAttribute('data-theme') === 'light';
        const dpr = typeof tvChartDpr === 'function' ? tvChartDpr() : Math.min(3, Math.max(2, window.devicePixelRatio || 1));
        const axisFmt = typeof tvAxisMoney === 'function'
            ? tvAxisMoney
            : (v => '$' + Math.round(Math.abs(Number(v) || 0)).toLocaleString('en-US'));
        const axisFont = { family: "'Inter', -apple-system, sans-serif", size: 12, weight: '600' };
        const canvas = document.getElementById('costCanvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const bgGrad = ctx.createLinearGradient(0, 0, 400, 0);
        bgGrad.addColorStop(0, light ? 'rgba(185,28,28,0.78)' : 'rgba(239,68,68,0.52)');
        bgGrad.addColorStop(1, light ? '#DC2626' : '#F87171');
        new Chart(ctx, {
            type: 'bar',
            data: {
                labels: entries.map(e => e[0]),
                datasets: [{
                    label: 'Cost ($)',
                    data: entries.map(e => e[1]),
                    backgroundColor: bgGrad,
                    borderRadius: 9,
                    borderSkipped: false
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                devicePixelRatio: dpr,
                animation: { duration: 580, easing: 'easeOutQuart' },
                plugins: {
                    legend: { display: false },
                    tooltip: { callbacks: { label: c => ' Cost: ' + formatCurrency(c.parsed.x) } }
                },
                scales: {
                    x: {
                        border: { display: false },
                        ticks: { color: light ? '#0F172A' : '#CBD5E1', font: axisFont, padding: 8, maxTicksLimit: 5, callback: v => axisFmt(Math.abs(v)) },
                        grid: { color: light ? 'rgba(15,23,42,.12)' : 'rgba(217,224,231,.085)' }
                    },
                    y: {
                        border: { display: false },
                        ticks: { color: light ? '#0B111E' : '#F1F5F9', font: { family: "'Inter', -apple-system, sans-serif", size: 12, weight: '700' }, padding: 8 },
                        grid: { display: false }
                    }
                }
            }
        });
    }

    function boot() {
        if (typeof dashboard !== 'undefined' && !dashboard.__gradeHooked) {
            dashboard.__gradeHooked = true;
            if (dashboard.loadAnalytics) {
                const oa = dashboard.loadAnalytics.bind(dashboard);
                dashboard.loadAnalytics = async function () {
                    const old = document.getElementById('costCard');
                    if (old) old.remove();
                    const r = await oa();
                    costOfMistakes();
                    return r;
                };
            }
        }
    }
    if (document.readyState !== 'loading') boot();
    else window.addEventListener('DOMContentLoaded', boot);
})();
