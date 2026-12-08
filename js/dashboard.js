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
        gray: light ? '#64748B' : CHART_COLORS.gray,
        accent: light ? '#0F172A' : CHART_COLORS.accent,
        indigo: light
            ? ['#1E293B', '#334155', '#475569', '#64748B', '#94A3B8', '#CBD5E1']
            : CHART_COLORS.indigo,
        text: light ? '#1E293B' : '#A6AEB6',
        muted: light ? '#334155' : '#6B737D',
        grid: light ? 'rgba(15, 23, 42, 0.14)' : 'rgba(217,224,231,0.06)',
        eqTop: light ? 'rgba(15, 23, 42, 0.14)' : 'rgba(217, 224, 231, 0.22)',
        eqBottom: light ? 'rgba(15, 23, 42, 0)' : 'rgba(217, 224, 231, 0)',
        tooltipBg: light ? 'rgba(255, 255, 255, 0.96)' : 'rgba(11, 13, 16, 0.95)',
        tooltipTitle: light ? '#0B111E' : '#D9E0E7',
        tooltipBody: light ? '#1E293B' : '#A6AEB6',
        tooltipBorder: light ? 'rgba(15, 23, 42, 0.14)' : 'rgba(217, 224, 231, 0.12)'
    };
}

// TradeVault chart defaults
if (window.Chart) {
    const pal = tvChartPalette();
    Chart.defaults.color = pal.text;
    Chart.defaults.borderColor = pal.light ? 'rgba(15,23,42,0.10)' : 'rgba(107,115,125,0.25)';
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
        this.viewMonth = getMonthKey(new Date());
        if (window.Chart) {
            Chart.defaults.font.family = "'Inter', -apple-system, sans-serif";
            Chart.defaults.color = tvChartPalette().text;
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

    _bar(ctx, { labels, data, colors, horizontal = false, money = true, allLabels = false }) {
        const pal = tvChartPalette();
        return new Chart(ctx, {
            type: 'bar',
            data: {
                labels,
                datasets: [{
                    data, backgroundColor: colors,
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
                    x: { grid: { color: pal.grid }, border: { display: false }, ticks: { color: pal.muted, font: { size: 10 }, callback: v => '$' + v, maxTicksLimit: 6 } },
                    y: { grid: { display: false }, border: { display: false }, ticks: { color: pal.text, font: { size: 11 } } }
                } : {
                    x: { grid: { display: false }, border: { display: false }, ticks: { color: pal.muted, font: { size: 10 }, maxRotation: 0, autoSkip: !allLabels } },
                    y: { grid: { color: pal.grid }, border: { display: false }, ticks: { color: pal.muted, font: { size: 10 }, maxTicksLimit: 5, callback: v => '$' + v } }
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
        const trades = await db.getAllTrades();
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
        el.innerHTML = `
            <div class="today-card"><div class="today-label">Today's P&L</div><div class="today-value ${s.todayPL >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(s.todayPL)}</div><div class="today-sub">${s.todayTrades} ${s.todayTrades === 1 ? 'trade' : 'trades'} today</div></div>
            <div class="today-card"><div class="today-label">Current Balance</div><div class="today-value">${formatCurrency(s.currentBalance)}</div><div class="today-sub">${balSub}</div></div>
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

    renderRecent(trades) {
        const el = document.getElementById('recentTradesList');
        if (!el) return;
        const viewAll = document.getElementById('viewAllTradesBtn');
        if (viewAll) viewAll.onclick = () => app.navigateTo('trades');
        if (!trades || trades.length === 0) {
            el.innerHTML = `<div class="empty-state">
                <h3>No trades yet</h3>
                <p>Start building your trading history and your performance insights will appear here.</p>
                <button class="btn btn-primary" onclick="trades.showTradeModal()">+ Add Your First Trade</button>
            </div>`;
            return;
        }
        const parseDate = typeof parseLocalDate === 'function' ? parseLocalDate : (d => new Date(d));
        const esc = typeof escapeHtml === 'function' ? escapeHtml : (s => String(s ?? ''));
        const recent = [...trades].sort((a, b) => parseDate(b.entryDate) - parseDate(a.entryDate)).slice(0, 5);
        el.innerHTML = recent.map(t => `
            <div class="recent-row" onclick="trades.showTradeDetail('${String(t.id).replace(/'/g, "\\'")}')">
                <div class="recent-left">
                    <span class="badge ${String(t.direction || '').toLowerCase() === 'long' ? 'badge-long' : 'badge-short'}">${esc(t.direction || 'N/A')}</span>
                    <div>
                        <div class="recent-symbol">${esc(t.symbol || 'Unknown')}</div>
                        <div class="recent-meta">${formatDate(t.entryDate)} · ${esc(t.strategy || 'No strategy')} · ${formatNumber(t.rMultiple, 2)}R</div>
                    </div>
                </div>
                <div class="recent-pl ${t.profitLoss >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(t.profitLoss)}</div>
            </div>`).join('');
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
        if (!trades || trades.length === 0) return;
        const pal = tvChartPalette();
        const eq = document.getElementById('equityChart');
        if (eq) {
            const ctx = eq.getContext('2d');
            const { labels, data } = analytics.getEquityCurveData(trades);
            const gradient = ctx.createLinearGradient(0, 0, 0, 380);
            gradient.addColorStop(0, pal.eqTop);
            gradient.addColorStop(1, pal.eqBottom);
            this.charts.equity = new Chart(ctx, {
                type: 'line',
                data: { labels, datasets: [{ data, borderColor: pal.accent, backgroundColor: gradient, borderWidth: 2.5, fill: true, tension: 0.35, pointRadius: 0, pointHoverRadius: 5, pointHoverBackgroundColor: pal.accent, pointHoverBorderColor: pal.light ? '#0F172A' : '#fff' }] },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    interaction: { intersect: false, mode: 'index' },
                    plugins: { legend: { display: false }, tooltip: this._tooltip() },
                    scales: {
                        x: { grid: { display: false }, border: { display: false }, ticks: { color: pal.muted, font: { size: 10 }, maxTicksLimit: 6, maxRotation: 0 } },
                        y: { grid: { color: pal.grid }, border: { display: false }, ticks: { color: pal.muted, font: { size: 10 }, maxTicksLimit: 5, callback: v => '$' + v } }
                    }
                }
            });
        }
        const wl = document.getElementById('winLossChart');
        if (wl) {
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
    }

    // ---------- ANALYTICS PAGE CHARTS ----------
    async loadAnalytics() {
        const trades = await db.getAllTrades();
        Object.values(this.analyticsCharts).forEach(c => c && c.destroy());
        this.analyticsCharts = {};
        const grid = document.querySelector('#analytics .analytics-full-grid');
        const oldEmpty = document.getElementById('analyticsEmptyState');
        if (oldEmpty) oldEmpty.remove();
        if (!trades || trades.length === 0) {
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
    }
}

const dashboard = new Dashboard();
