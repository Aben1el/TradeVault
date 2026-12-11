// Dashboard Module — professional chart system (Moonstone palette)
const CHART_COLORS = {
    green: '#3FA87A',
    red: '#D66A6A',
    gray: '#6B737D',
    accent: '#D9E0E7',
    indigo: ['#D9E0E7', '#C3CBD4', '#AEB6BF', '#99A1AA', '#848C95', '#6B737D']
};

function tvChartPalette() {
    const light = document.documentElement.getAttribute('data-theme') === 'light';
    return {
        light,
        green: light ? '#047857' : CHART_COLORS.green,
        red: light ? '#B91C1C' : CHART_COLORS.red,
        gray: light ? '#475569' : CHART_COLORS.gray,
        accent: light ? '#0B111E' : CHART_COLORS.accent,
        indigo: light
            ? ['#0F172A', '#1E293B', '#334155', '#475569', '#3B4A5E', '#526071']
            : CHART_COLORS.indigo,
        text: light ? '#0B111E' : '#A6AEB6',
        muted: light ? '#1E293B' : '#6B737D',
        grid: light ? 'rgba(15, 23, 42, 0.13)' : 'rgba(217,224,231,0.06)',
        eqTop: light ? 'rgba(15, 23, 42, 0.20)' : 'rgba(217, 224, 231, 0.22)',
        eqBottom: light ? 'rgba(15, 23, 42, 0)' : 'rgba(217, 224, 231, 0)',
        tooltipBg: light ? 'rgba(241, 245, 250, 0.96)' : 'rgba(11, 13, 16, 0.95)',
        tooltipTitle: light ? '#0B111E' : '#D9E0E7',
        tooltipBody: light ? '#1E293B' : '#A6AEB6',
        tooltipBorder: light ? 'rgba(15, 23, 42, 0.16)' : 'rgba(217, 224, 231, 0.12)'
    };
}

function tvChartDpr() {
    return Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
}

// TradeVault chart defaults
if (window.Chart) {
    const pal = tvChartPalette();
    Chart.defaults.color = pal.text;
    Chart.defaults.borderColor = pal.light ? 'rgba(15,23,42,0.14)' : 'rgba(107,115,125,0.25)';
    Chart.defaults.devicePixelRatio = tvChartDpr();
}

// Draws win-rate % in the middle of the doughnut
const centerTextPlugin = {
    id: 'centerText',
    afterDraw(chart) {
        if (chart.config.type !== 'doughnut') return;
        const meta = chart.getDatasetMeta(0);
        if (!meta.data.length) return;
        const { ctx } = chart;
        const pal = tvChartPalette();
        const x = meta.data[0].x, y = meta.data[0].y;
        const data = chart.data.datasets[0].data;
        const total = data.reduce((a, b) => a + b, 0);
        const pct = total ? Math.round(((data[0] || 0) / total) * 100) : 0;
        ctx.save();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = "800 22px Inter, sans-serif"; ctx.fillStyle = pal.accent;
        ctx.fillText(pct + '%', x, y - 8);
        ctx.font = "600 9px Inter, sans-serif"; ctx.fillStyle = pal.muted;
        ctx.fillText('WIN RATE', x, y + 12);
        ctx.restore();
    }
};

class Dashboard {
    constructor() {
        this.currentFilter = 'all';
        this.charts = {};
        this.analyticsCharts = {};
        this._dashSeq = 0;
        this._analyticsSeq = 0;
        this.viewMonth = getMonthKey(new Date());
        if (window.Chart) {
            Chart.defaults.font.family = "'Inter', -apple-system, sans-serif";
            Chart.defaults.color = tvChartPalette().text;
            Chart.defaults.devicePixelRatio = tvChartDpr();
            Chart.defaults.animation.duration = 900;
            Chart.defaults.animation.easing = 'easeOutQuart';
        }
        this._bindMonthNav();
    }

    setFilter(f) { this.currentFilter = f; this.loadDashboard(); }

    _bindMonthNav() {
        const prev = document.getElementById('prevMonthBtn');
        const next = document.getElementById('nextMonthBtn');
        if (prev) prev.onclick = () => { this.viewMonth = shiftMonthKey(this.viewMonth, -1); this._refreshMonthly(); };
        if (next) next.onclick = () => { this.viewMonth = shiftMonthKey(this.viewMonth, 1); this._refreshMonthly(); };
    }

    // ---------- shared chart helpers ----------
    _tooltip(money = true, horizontal = false) {
        const pal = tvChartPalette();
        return {
            backgroundColor: pal.tooltipBg,
            titleColor: pal.tooltipTitle, bodyColor: pal.tooltipBody,
            borderColor: pal.tooltipBorder, borderWidth: 1,
            padding: 12, cornerRadius: 10, displayColors: false,
            titleFont: { size: 12, weight: '600' }, bodyFont: { size: 12 },
            callbacks: money ? { label: c => ' ' + formatCurrency(horizontal ? c.parsed.x : c.parsed.y) } : {}
        };
    }

    _axisMoney(v) {
        const n = Number(v) || 0;
        const abs = Math.abs(n);
        const clean = Math.abs(abs - Math.round(abs)) < 1e-6 ? String(Math.round(abs)) : abs.toFixed(2);
        return (n < 0 ? '-$' : '$') + clean;
    }

    _destroyCanvasChart(el) {
        if (!el || !window.Chart || typeof Chart.getChart !== 'function') return;
        const existing = Chart.getChart(el);
        if (existing) existing.destroy();
    }

    resizeActiveCharts() {
        const dpr = tvChartDpr();
        if (window.Chart) Chart.defaults.devicePixelRatio = dpr;
        requestAnimationFrame(() => {
            const syncChart = c => {
                if (!c || typeof c.resize !== 'function') return;
                if (c.options) c.options.devicePixelRatio = dpr;
                c.resize();
            };
            Object.values(this.charts).forEach(syncChart);
            Object.values(this.analyticsCharts).forEach(syncChart);
            if (window.Chart && Chart.instances) {
                Object.values(Chart.instances).forEach(c => {
                    if (c && c.canvas && c.canvas.offsetParent !== null) syncChart(c);
                });
            }
        });
    }

    _bar(ctx, { labels, data, colors, horizontal = false, money = true, allLabels = false }) {
        const pal = tvChartPalette();
        const canvas = ctx && ctx.canvas ? ctx.canvas : ctx;
        this._destroyCanvasChart(canvas);
        const numeric = (data || []).map(v => Number(v) || 0);
        const allZero = numeric.length > 0 && numeric.every(v => v === 0);
        const valueScale = money ? {
            grid: { color: pal.grid },
            border: { display: false },
            grace: allZero ? undefined : '10%',
            suggestedMin: allZero ? -10 : undefined,
            suggestedMax: allZero ? 10 : undefined,
            ticks: { color: pal.muted, font: { size: 10 }, maxTicksLimit: 5, callback: v => this._axisMoney(v) }
        } : {
            grid: { color: pal.grid },
            border: { display: false },
            beginAtZero: true,
            suggestedMax: Math.max(2, ...numeric),
            ticks: { color: pal.muted, font: { size: 10 }, precision: 0, stepSize: 1, maxTicksLimit: 5 }
        };
        return new Chart(ctx, {
            type: 'bar',
            data: {
                labels,
                datasets: [{
                    data: numeric, backgroundColor: colors,
                    borderRadius: 8, borderSkipped: false,
                    maxBarThickness: horizontal ? 34 : 46,
                    categoryPercentage: 0.7, barPercentage: 0.9
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                indexAxis: horizontal ? 'y' : 'x',
                plugins: { legend: { display: false }, tooltip: this._tooltip(money, horizontal) },
                scales: horizontal ? {
                    x: { ...valueScale, ticks: { ...valueScale.ticks, maxTicksLimit: 6 } },
                    y: { grid: { display: false }, border: { display: false }, ticks: { color: pal.text, font: { size: 11 } } }
                } : {
                    x: { grid: { display: false }, border: { display: false }, ticks: { color: pal.muted, font: { size: 10 }, maxRotation: 0, autoSkip: !allLabels } },
                    y: valueScale
                }
            }
        });
    }

    _signColors(values) {
        const pal = tvChartPalette();
        return values.map(v => v >= 0 ? pal.green : pal.red);
    }

    // ---------- page rendering ----------
    async loadDashboard() {
        const seq = ++this._dashSeq;
        const trades = await db.getAllTrades();
        if (seq !== this._dashSeq) return;
        const filtered = analytics.filterTradesByDate(trades, this.currentFilter);
        this.renderGreeting();
        this.renderToday(trades);
        this.renderStats(filtered);
        this.renderMonthly(trades);
        this.renderRecent(trades);
        this.renderInsights(trades);
        this.renderCharts(filtered);
    }

    renderGreeting() {
        const el = document.getElementById('greetingTitle');
        const prof = window.tvProfile;
        const user = window.tvUser;
        const name = (prof && (prof.full_name || prof.username))
            || (user && user.email ? user.email.split('@')[0] : '')
            || localStorage.getItem('tv_name')
            || 'Trader';
        if (el) el.textContent = `${getGreeting()}, ${name}`;
    }

    renderToday(trades) {
        const el = document.getElementById('todayGrid');
        if (!el) return;
        const s = analytics.getTodayStats(trades);
        const actAcc = typeof window.tvGetActiveAccount === 'function' ? window.tvGetActiveAccount() : null;
        const savedBal = parseFloat(localStorage.getItem('tv_starting_balance'));
        const starting = (typeof window.tvGetStartingBalance === 'function')
            ? window.tvGetStartingBalance()
            : ((!isNaN(savedBal) && savedBal > 0) ? savedBal : 0);
        const hasAccountOrBal = !!actAcc || (!isNaN(savedBal) && savedBal > 0);
        const balSub = hasAccountOrBal ? `Starting: ${formatCurrency(starting)}` : 'No account yet';
        const balCls = hasAccountOrBal ? (s.currentBalance >= starting ? 'text-success' : 'text-danger') : '';
        el.innerHTML = `
            <div class="today-card"><div class="today-label">Today's P&L</div><div class="today-value ${s.todayPL >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(s.todayPL)}</div><div class="today-sub">${s.todayTrades} ${s.todayTrades === 1 ? 'trade' : 'trades'} today</div></div>
            <div class="today-card today-card--balance"><div class="today-label">Current Balance</div><div class="today-value ${balCls}">${formatCurrency(s.currentBalance)}</div><div class="today-sub">${balSub}</div></div>
            <div class="today-card"><div class="today-label">Total P&L</div><div class="today-value ${s.totalPL >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(s.totalPL)}</div><div class="today-sub">All time</div></div>
            <div class="today-card"><div class="today-label">Trading Streak</div><div class="today-value ${s.streak.type === 'win' ? 'text-success' : s.streak.type === 'loss' ? 'text-danger' : ''}">${s.streak.count}${s.streak.type !== 'none' ? ' ' + (s.streak.type === 'win' ? (s.streak.count === 1 ? 'win' : 'wins') : (s.streak.count === 1 ? 'loss' : 'losses')) : ''}</div><div class="today-sub">Current streak</div></div>`;
    }

    renderStats(trades) {
        const el = document.getElementById('statsGrid');
        if (!el) return;
        if (!trades || trades.length === 0) {
            el.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
                <h3>No trades yet</h3>
                <p>Start building your trading history and your performance insights will appear here.</p>
                <button class="btn btn-primary" onclick="trades.showTradeModal()">+ Add Your First Trade</button>
            </div>`;
            return;
        }
        const s = analytics.calculateStats(trades);
        const pf = s.profitFactor === Infinity ? '∞' : formatNumber(s.profitFactor, 2);
        el.innerHTML = `
            <div class="stat-card"><div class="stat-label">Total Trades</div><div class="stat-value">${s.totalTrades}</div></div>
            <div class="stat-card"><div class="stat-label">Win Rate</div><div class="stat-value text-success">${formatPercentage(s.winRate)}</div></div>
            <div class="stat-card"><div class="stat-label">Loss Rate</div><div class="stat-value text-danger">${formatPercentage(s.lossRate)}</div></div>
            <div class="stat-card"><div class="stat-label">Net P/L</div><div class="stat-value ${s.netPL >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(s.netPL)}</div></div>
            <div class="stat-card"><div class="stat-label">Profit Factor</div><div class="stat-value">${pf}</div></div>
            <div class="stat-card"><div class="stat-label">Expectancy</div><div class="stat-value ${s.expectancy >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(s.expectancy)}</div></div>
            <div class="stat-card"><div class="stat-label">Average R</div><div class="stat-value">${formatNumber(s.averageRR, 2)}R</div></div>
            <div class="stat-card"><div class="stat-label">Best Trade</div><div class="stat-value text-success">${formatCurrency(s.bestTrade)}</div></div>
            <div class="stat-card"><div class="stat-label">Worst Trade</div><div class="stat-value text-danger">${formatCurrency(s.worstTrade)}</div></div>
            <div class="stat-card"><div class="stat-label">Average Win</div><div class="stat-value text-success">${formatCurrency(s.averageWin)}</div></div>
            <div class="stat-card"><div class="stat-label">Average Loss</div><div class="stat-value text-danger">${formatCurrency(Math.abs(s.averageLoss))}</div></div>
            <div class="stat-card"><div class="stat-label">Max Drawdown</div><div class="stat-value text-danger">${formatCurrency(s.maxDrawdown)}</div></div>`;
    }

    renderMonthly(trades) { this._trades = trades; this._refreshMonthly(); }

    _refreshMonthly() {
        const label = document.getElementById('monthLabel');
        const grid = document.getElementById('monthlyGrid');
        const nextBtn = document.getElementById('nextMonthBtn');
        if (!label || !grid) return;
        label.textContent = formatMonthKey(this.viewMonth);
        if (nextBtn) nextBtn.disabled = this.viewMonth >= getMonthKey(new Date());
        const m = analytics.getMonthlyDetail(this._trades || [], this.viewMonth);
        if (m.trades === 0) {
            grid.innerHTML = `<div class="monthly-item" style="grid-column:1/-1;"><div class="m-label">No trades recorded in this month</div></div>`;
            return;
        }
        grid.innerHTML = `
            <div class="monthly-item"><div class="m-label">Monthly P&L</div><div class="m-value ${m.pl >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(m.pl)}</div></div>
            <div class="monthly-item"><div class="m-label">Trades</div><div class="m-value">${m.trades}</div></div>
            <div class="monthly-item"><div class="m-label">Win Rate</div><div class="m-value">${formatPercentage(m.winRate)}</div></div>
            <div class="monthly-item"><div class="m-label">Biggest Win</div><div class="m-value text-success">${formatCurrency(m.biggestWin)}</div></div>
            <div class="monthly-item"><div class="m-label">Biggest Loss</div><div class="m-value text-danger">${formatCurrency(m.biggestLoss)}</div></div>
            <div class="monthly-item"><div class="m-label">Best Day</div><div class="m-value text-success">${m.bestDay ? formatDate(m.bestDay.k) : '—'}</div></div>
            <div class="monthly-item"><div class="m-label">Worst Day</div><div class="m-value text-danger">${m.worstDay ? formatDate(m.worstDay.k) : '—'}</div></div>`;
    }

    renderRecent(tradeList) {
        const el = document.getElementById('recentTradesList');
        if (!el) return;
        const viewAll = document.getElementById('viewAllTradesBtn');
        if (viewAll) viewAll.onclick = () => app.navigateTo('trades');
        if (!tradeList || tradeList.length === 0) {
            el.innerHTML = `<div class="empty-state">
                <h3>No trades yet</h3>
                <p>Start building your trading history and your performance insights will appear here.</p>
                <button class="btn btn-primary" onclick="trades.showTradeModal()">+ Add Your First Trade</button>
            </div>`;
            return;
        }
        const parseDate = typeof parseLocalDate === 'function' ? parseLocalDate : (d => new Date(d));
        const esc = typeof escapeHtml === 'function' ? escapeHtml : (s => String(s ?? ''));
        const fmtLevel = (v) => {
            if (v === null || v === undefined || v === '' || isNaN(Number(v))) return null;
            const n = Number(v);
            return Number.isInteger(n) ? String(n) : String(parseFloat(n.toFixed(5)));
        };
        const recent = [...tradeList].sort((a, b) => {
            const diff = parseDate(b.entryDate) - parseDate(a.entryDate);
            if (diff !== 0) return diff;
            const ca = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const cb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            if (cb !== ca) return cb - ca;
            return String(b.id ?? '').localeCompare(String(a.id ?? ''));
        }).slice(0, 5);
        el.innerHTML = recent.map(t => {
            const idStr = String(t.id ?? '');
            const dir = String(t.direction || '').toLowerCase();
            const dirLabel = dir === 'long' ? 'LONG' : dir === 'short' ? 'SHORT' : (t.direction || 'N/A');
            const levels = [
                ['Entry', fmtLevel(t.entryPrice)],
                ['Exit', fmtLevel(t.exitPrice)],
                ['Stop', fmtLevel(t.stopLoss)],
                ['Target', fmtLevel(t.takeProfit)],
                ['Size', fmtLevel(t.positionSize)]
            ].filter(([, val]) => val !== null);
            const chips = [
                t.session ? esc(t.session) : '',
                t.emotionBefore ? esc(t.emotionBefore) : '',
                t.tradeGrade ? `Grade ${esc(t.tradeGrade)}` : ''
            ].filter(Boolean);
            const note = (t.notes || '').trim();
            return `
            <div class="recent-row" role="button" tabindex="0" aria-expanded="false" data-trade-id="${esc(idStr)}">
                <div class="recent-main">
                    <div class="recent-left">
                        <span class="badge ${dir === 'long' ? 'badge-long' : 'badge-short'}">${esc(dirLabel)}</span>
                        <div class="recent-info">
                            <div class="recent-symbol">${esc(t.symbol || 'Unknown')}</div>
                            <div class="recent-meta">${formatDate(t.entryDate)} · ${esc(t.strategy || 'No strategy')} · ${formatNumber(t.rMultiple, 2)}R</div>
                        </div>
                    </div>
                    <div class="recent-right">
                        <div class="recent-pl ${t.profitLoss >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(t.profitLoss)}</div>
                        <span class="recent-chevron" aria-hidden="true">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                        </span>
                    </div>
                </div>
                <div class="recent-detail" hidden>
                    ${levels.length ? `<div class="recent-detail-grid">${levels.map(([k, v]) => `
                        <div class="recent-detail-item">
                            <span class="recent-detail-label">${k}</span>
                            <span class="recent-detail-val">${esc(v)}</span>
                        </div>`).join('')}</div>` : ''}
                    ${note ? `<div class="recent-detail-note">${esc(note)}</div>` : ''}
                    <div class="recent-detail-foot">
                        <div class="recent-detail-tags">${chips.map(c => `<span class="recent-detail-chip">${c}</span>`).join('')}</div>
                        <button type="button" class="recent-full-btn" data-full-id="${esc(idStr)}">Full details →</button>
                    </div>
                </div>
            </div>`;
        }).join('');

        if (!el.__recentBound) {
            el.__recentBound = true;
            const toggleRow = (row) => {
                if (!row) return;
                const willOpen = !row.classList.contains('is-open');
                el.querySelectorAll('.recent-row.is-open').forEach(r => {
                    if (r !== row) {
                        r.classList.remove('is-open');
                        r.setAttribute('aria-expanded', 'false');
                        const det = r.querySelector('.recent-detail');
                        if (det) det.hidden = true;
                    }
                });
                row.classList.toggle('is-open', willOpen);
                row.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
                const detail = row.querySelector('.recent-detail');
                if (detail) detail.hidden = !willOpen;
            };
            el.addEventListener('click', (e) => {
                const fullBtn = e.target.closest('.recent-full-btn');
                if (fullBtn) {
                    e.stopPropagation();
                    if (window.trades && typeof window.trades.showTradeDetail === 'function') {
                        window.trades.showTradeDetail(fullBtn.dataset.fullId);
                    }
                    return;
                }
                const row = e.target.closest('.recent-row');
                if (row) toggleRow(row);
            });
            el.addEventListener('keydown', (e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                if (e.target.closest('.recent-full-btn')) return;
                const row = e.target.closest('.recent-row');
                if (row) {
                    e.preventDefault();
                    toggleRow(row);
                }
            });
        }
    }

    renderInsights(trades) {
        const el = document.getElementById('smartInsights');
        if (!el) return;
        el.innerHTML = analytics.getSmartInsights(trades).map(i => `<div class="smart-insight ${i.type}">${i.text}</div>`).join('');
    }

    // ---------- DASHBOARD CHARTS ----------
    renderCharts(trades) {
        Object.values(this.charts).forEach(c => c && c.destroy());
        this.charts = {};
        const eq = document.getElementById('equityChart');
        const eqCard = eq ? eq.closest('.chart-container') : null;
        const dashGrid = document.querySelector('#dashboard .analytics-grid');
        if (!trades || trades.length === 0) {
            if (eqCard) eqCard.style.display = 'none';
            if (dashGrid) dashGrid.style.display = 'none';
            return;
        }
        if (eqCard) eqCard.style.display = '';
        if (dashGrid) dashGrid.style.display = '';
        const pal = tvChartPalette();
        if (eq) {
            this._destroyCanvasChart(eq);
            const ctx = eq.getContext('2d');
            const { labels, data } = analytics.getEquityCurveData(trades);
            const numeric = (data || []).map(v => Number(v) || 0);
            const allZero = numeric.length > 0 && numeric.every(v => v === 0);
            const gradient = ctx.createLinearGradient(0, 0, 0, 320);
            gradient.addColorStop(0, pal.eqTop);
            gradient.addColorStop(1, pal.eqBottom);
            this.charts.equity = new Chart(ctx, {
                type: 'line',
                data: {
                    labels,
                    datasets: [{
                        data: numeric,
                        borderColor: pal.accent,
                        backgroundColor: gradient,
                        borderWidth: 2.5,
                        fill: true,
                        tension: 0.35,
                        pointRadius: numeric.length <= 2 ? 4 : 0,
                        pointHoverRadius: 5,
                        pointBackgroundColor: pal.accent,
                        pointHoverBackgroundColor: pal.accent,
                        pointHoverBorderColor: pal.light ? '#0F172A' : '#fff'
                    }]
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    interaction: { intersect: false, mode: 'index' },
                    plugins: { legend: { display: false }, tooltip: this._tooltip() },
                    scales: {
                        x: { grid: { display: false }, border: { display: false }, ticks: { color: pal.muted, font: { size: 10 }, maxTicksLimit: 6, maxRotation: 0 } },
                        y: {
                            grid: { color: pal.grid },
                            border: { display: false },
                            grace: allZero ? undefined : '10%',
                            suggestedMin: allZero ? -10 : undefined,
                            suggestedMax: allZero ? 10 : undefined,
                            ticks: { color: pal.muted, font: { size: 10 }, maxTicksLimit: 5, callback: v => this._axisMoney(v) }
                        }
                    }
                }
            });
        }
        const wl = document.getElementById('winLossChart');
        if (wl) {
            this._destroyCanvasChart(wl);
            const d = analytics.getWinLossDistribution(trades);
            this.charts.wl = new Chart(wl.getContext('2d'), {
                type: 'doughnut',
                data: { labels: d.labels, datasets: [{ data: d.data, backgroundColor: [pal.green, pal.red, pal.gray], borderWidth: 0, borderRadius: 6, spacing: 2, hoverOffset: 8 }] },
                options: {
                    responsive: true, maintainAspectRatio: false, cutout: '76%',
                    plugins: {
                        legend: { position: 'bottom', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 6, boxHeight: 6, padding: 16, color: pal.text, font: { size: 11 } } },
                        tooltip: { ...this._tooltip(false), callbacks: { label: c => ` ${c.label}: ${c.parsed} trades` } }
                    }
                },
                plugins: [centerTextPlugin]
            });
        }
        const st = document.getElementById('strategyChart');
        if (st) {
            const d = analytics.getPerformanceByStrategy(trades);
            this.charts.st = this._bar(st.getContext('2d'), { labels: d.labels, data: d.data, colors: d.data.map((_, i) => pal.indigo[i % pal.indigo.length]) });
        }
        const dw = document.getElementById('dayOfWeekChart');
        if (dw) {
            const d = analytics.getProfitByDayOfWeek(trades);
            this.charts.dw = this._bar(dw.getContext('2d'), { labels: d.labels, data: d.data, colors: this._signColors(d.data), allLabels: true });
        }
        const ls = document.getElementById('longShortChart');
        if (ls) {
            const d = analytics.getLongVsShortPerformance(trades);
            this.charts.ls = this._bar(ls.getContext('2d'), { labels: d.labels, data: d.data, colors: this._signColors(d.data), horizontal: true });
        }
        this.resizeActiveCharts();
    }

    renderAnalyticsBreakdown(tradeList) {
        const edgeEl = document.getElementById('analyticsEdgeStrip');
        const symBody = document.getElementById('symbolPerformanceBody');
        const symSub = document.getElementById('symbolPerfSub');
        if (!tradeList || tradeList.length === 0) {
            if (edgeEl) { edgeEl.innerHTML = ''; edgeEl.style.display = 'none'; }
            if (symBody) symBody.innerHTML = '';
            if (symSub) symSub.textContent = '';
            return;
        }
        const edge = (window.tvTradesLogic && typeof window.tvTradesLogic.computeEdgeAnalytics === 'function')
            ? window.tvTradesLogic.computeEdgeAnalytics(tradeList)
            : null;
        if (!edge) return;

        if (edgeEl) {
            edgeEl.style.display = '';
            const expClass = edge.expectancyR > 0 ? 'text-success' : edge.expectancyR < 0 ? 'text-danger' : '';
            const expPrefix = edge.expectancyR > 0 ? '+' : '';
            const payoffText = edge.payoffRatio !== null ? `${edge.payoffRatio.toFixed(2)} : 1` : '—';
            edgeEl.innerHTML = `
                <div class="stat-card"><div class="stat-label">Expectancy (R)</div><div class="stat-value ${expClass}">${expPrefix}${edge.expectancyR.toFixed(2)}R</div></div>
                <div class="stat-card"><div class="stat-label">Payoff Ratio</div><div class="stat-value">${payoffText}</div></div>
                <div class="stat-card"><div class="stat-label">Best / Worst Streak</div><div class="stat-value">${edge.bestWinStreak}W / ${edge.worstLossStreak}L</div></div>
                <div class="stat-card"><div class="stat-label">Total Fees</div><div class="stat-value">${formatCurrency(edge.totalFees)}</div></div>`;
        }

        if (symSub) {
            symSub.textContent = `${edge.symbolStats.length} ${edge.symbolStats.length === 1 ? 'symbol' : 'symbols'} · Net ${formatCurrency(edge.netPL)}`;
        }
        if (symBody) {
            const esc = typeof escapeHtml === 'function' ? escapeHtml : (s => String(s ?? ''));
            symBody.innerHTML = `
                <table class="trades-table symbol-perf-table">
                    <thead>
                        <tr>
                            <th>Symbol</th>
                            <th class="num">Trades</th>
                            <th class="num">Win Rate</th>
                            <th class="num">Net P/L</th>
                            <th class="num">Avg R</th>
                            <th class="num">Profit Factor</th>
                            <th class="num">Best</th>
                            <th class="num">Worst</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${edge.symbolStats.map(s => {
                            const pfText = s.profitFactor === Infinity ? '∞' : Number(s.profitFactor || 0).toFixed(2);
                            const rPrefix = s.avgR > 0 ? '+' : '';
                            return `<tr>
                                <td><strong>${esc(s.symbol)}</strong></td>
                                <td class="num">${s.trades}</td>
                                <td class="num">${s.winRate.toFixed(1)}%</td>
                                <td class="num ${s.netPL >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(s.netPL)}</td>
                                <td class="num ${s.avgR >= 0 ? 'text-success' : 'text-danger'}">${rPrefix}${s.avgR.toFixed(2)}R</td>
                                <td class="num">${pfText}</td>
                                <td class="num text-success">${formatCurrency(s.best)}</td>
                                <td class="num text-danger">${formatCurrency(s.worst)}</td>
                            </tr>`;
                        }).join('')}
                    </tbody>
                </table>`;
        }
    }

    // ---------- ANALYTICS PAGE CHARTS ----------
    async loadAnalytics() {
        const sec = document.getElementById('analytics');
        if (!sec || !sec.classList.contains('active')) return;
        const seq = ++this._analyticsSeq;
        const trades = await db.getAllTrades();
        if (seq !== this._analyticsSeq) return;
        Object.values(this.analyticsCharts).forEach(c => c && c.destroy());
        this.analyticsCharts = {};
        const grid = document.querySelector('#analytics .analytics-full-grid');
        const oldEmpty = document.getElementById('analyticsEmptyState');
        if (oldEmpty) oldEmpty.remove();
        if (!trades || trades.length === 0) {
            this.renderAnalyticsBreakdown([]);
            if (grid) {
                grid.querySelectorAll('.chart-container').forEach(c => { c.style.display = 'none'; });
                const empty = document.createElement('div');
                empty.id = 'analyticsEmptyState';
                empty.className = 'empty-state';
                empty.style.gridColumn = '1 / -1';
                empty.innerHTML = `<h3>No analytics yet</h3><p>Add your first trade to unlock monthly P&amp;L, session, R-multiple, and grade analytics.</p><button class="btn btn-primary" onclick="trades.showTradeModal()">+ Add Your First Trade</button>`;
                grid.prepend(empty);
            }
            return;
        }
        if (grid) {
            grid.querySelectorAll('.chart-container').forEach(c => { c.style.display = ''; });
        }
        this.renderAnalyticsBreakdown(trades);
        const pal = tvChartPalette();
        const mo = document.getElementById('monthlyChart');
        if (mo) {
            const d = analytics.getMonthlyPerformance(trades);
            this.analyticsCharts.mo = this._bar(mo.getContext('2d'), { labels: d.labels, data: d.data, colors: this._signColors(d.data) });
        }
        const dp = document.getElementById('dailyPLChart');
        if (dp) {
            const d = analytics.getDailyPL(trades);
            this.analyticsCharts.dp = this._bar(dp.getContext('2d'), { labels: d.labels, data: d.data, colors: this._signColors(d.data) });
        }
        const se = document.getElementById('sessionChart');
        if (se) {
            const d = analytics.getPerformanceBySession(trades);
            this.analyticsCharts.se = this._bar(se.getContext('2d'), { labels: d.labels, data: d.data, colors: d.data.map((_, i) => pal.indigo[i % pal.indigo.length]) });
        }
        const rr = document.getElementById('rrDistributionChart');
        if (rr) {
            const d = analytics.getRRDistribution(trades);
            this.analyticsCharts.rr = this._bar(rr.getContext('2d'), {
                labels: d.labels, data: d.data, colors: pal.accent, money: false,
                allLabels: true
            });
            this.analyticsCharts.rr.options.plugins.tooltip.callbacks = { label: c => ` ${c.parsed.y} trades` };
        }
        this.resizeActiveCharts();
    }
}

const dashboard = new Dashboard();
