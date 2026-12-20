// Dashboard Module — crisp high-DPI chart system (Obsidian & Smoked Mist palettes)
const CHART_COLORS = {
    green: '#34D399',
    red: '#F87171',
    gray: '#94A3B8',
    accent: '#E2E8F0',
    indigo: ['#E2E8F0', '#CBD5E1', '#94A3B8', '#64748B', '#475569', '#334155']
};

function tvChartPalette() {
    const light = document.documentElement.getAttribute('data-theme') === 'light';
    return {
        light,
        green: light ? '#047857' : CHART_COLORS.green,
        red: light ? '#B91C1C' : CHART_COLORS.red,
        gray: light ? '#64748B' : '#6B7280',
        accent: light ? '#0F172A' : CHART_COLORS.accent,
        indigo: light
            ? ['#0F172A', '#1E293B', '#334155', '#475569', '#3B4A5E', '#526071']
            : CHART_COLORS.indigo,
        text: light ? '#0B111E' : '#F1F5F9',
        axisText: light ? '#0F172A' : '#CBD5E1',
        axisSub: light ? '#334155' : '#94A3B8',
        muted: light ? '#1E293B' : '#94A3B8',
        grid: light ? 'rgba(15, 23, 42, 0.12)' : 'rgba(217, 224, 231, 0.085)',
        zeroGrid: light ? 'rgba(15, 23, 42, 0.34)' : 'rgba(217, 224, 231, 0.24)',
        crosshair: light ? 'rgba(15, 23, 42, 0.24)' : 'rgba(226, 232, 240, 0.24)',
        eqTop: light ? 'rgba(15, 23, 42, 0.22)' : 'rgba(217, 224, 231, 0.24)',
        eqBottom: light ? 'rgba(15, 23, 42, 0)' : 'rgba(217, 224, 231, 0)',
        eqPosStroke: light ? '#047857' : '#34D399',
        eqPosTop: light ? 'rgba(4, 120, 87, 0.26)' : 'rgba(52, 211, 153, 0.28)',
        eqPosMid: light ? 'rgba(4, 120, 87, 0.08)' : 'rgba(52, 211, 153, 0.09)',
        eqPosBottom: light ? 'rgba(4, 120, 87, 0.0)' : 'rgba(52, 211, 153, 0.0)',
        eqNegStroke: light ? '#B91C1C' : '#F87171',
        eqNegTop: light ? 'rgba(185, 28, 28, 0.22)' : 'rgba(248, 113, 113, 0.25)',
        eqNegMid: light ? 'rgba(185, 28, 28, 0.07)' : 'rgba(248, 113, 113, 0.08)',
        eqNegBottom: light ? 'rgba(185, 28, 28, 0.0)' : 'rgba(248, 113, 113, 0.0)',
        barPosTop: light ? '#059669' : '#34D399',
        barPosBottom: light ? 'rgba(4, 120, 87, 0.78)' : 'rgba(16, 185, 129, 0.48)',
        barNegTop: light ? '#DC2626' : '#F87171',
        barNegBottom: light ? 'rgba(185, 28, 28, 0.78)' : 'rgba(239, 68, 68, 0.48)',
        barNeuTop: light ? '#1E293B' : '#E2E8F0',
        barNeuBottom: light ? 'rgba(15, 23, 42, 0.78)' : 'rgba(148, 163, 184, 0.52)',
        pointRing: light ? '#F8FAFC' : '#0B0D11',
        tooltipBg: light ? '#FFFFFF' : '#10141E',
        tooltipTitle: light ? '#0B111E' : '#F8FAFC',
        tooltipBody: light ? '#1E293B' : '#CBD5E1',
        tooltipBorder: light ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.18)'
    };
}

function tvChartDpr() {
    return Math.min(3, Math.max(2, window.devicePixelRatio || 1));
}

function tvAxisMoney(v) {
    if (typeof window !== 'undefined' && window.tvTradesLogic && typeof window.tvTradesLogic.formatAxisCurrency === 'function') {
        return window.tvTradesLogic.formatAxisCurrency(v, '$');
    }
    const n = Number(v) || 0;
    if (Math.abs(n) < 1e-9) return '$0';
    const abs = Math.abs(n);
    const clean = Math.abs(abs - Math.round(abs)) < 1e-6
        ? Math.round(abs).toLocaleString('en-US')
        : abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (n < 0 ? '-$' : '$') + clean;
}

// TradeVault chart defaults & doughnut outer tooltip positioner
if (window.Chart) {
    const pal = tvChartPalette();
    Chart.defaults.color = pal.axisText;
    Chart.defaults.borderColor = pal.grid;
    Chart.defaults.devicePixelRatio = tvChartDpr();
    if (Chart.Tooltip && Chart.Tooltip.positioners && !Chart.Tooltip.positioners.tvDoughnutOuter) {
        Chart.Tooltip.positioners.tvDoughnutOuter = function (items) {
            if (!items || !items.length || !items[0].element) return false;
            const el = items[0].element;
            const chart = this.chart;
            const area = (chart && chart.chartArea) || {};
            const canvasWidth = (chart && chart.width) || 0;
            if (window.tvTradesLogic && typeof window.tvTradesLogic.computeDoughnutTooltipPosition === 'function') {
                const pos = window.tvTradesLogic.computeDoughnutTooltipPosition({
                    cx: el.x,
                    cy: el.y,
                    outerRadius: el.outerRadius,
                    startAngle: el.startAngle,
                    endAngle: el.endAngle,
                    canvasWidth,
                    top: area.top,
                    bottom: area.bottom,
                    tooltipWidth: 175
                });
                return { x: pos.x, y: pos.y, xAlign: pos.xAlign, yAlign: pos.yAlign };
            }
            return { x: el.x, y: el.y };
        };
    }
}

// Draws win-rate % and trade breakdown strictly BEFORE Chart.js draws tooltips
const centerTextPlugin = {
    id: 'centerText',
    afterDatasetsDraw(chart) {
        if (chart.config.type !== 'doughnut') return;
        const meta = chart.getDatasetMeta(0);
        if (!meta.data.length) return;
        const { ctx } = chart;
        const pal = tvChartPalette();
        const arc = meta.data[0];
        const x = arc.x, y = arc.y;
        const data = chart.data.datasets[0].data || [];
        const total = data.reduce((a, b) => a + b, 0);
        const wins = data[0] || 0;
        const losses = data[1] || 0;
        const pct = total ? Math.round((wins / total) * 100) : 0;

        let alpha = 1;
        const active = chart.tooltip && chart.tooltip._active;
        if (active && active.length) {
            const tt = chart.tooltip;
            const ttWidth = Number(tt.width) || 0;
            const ttX = Number(tt.x);
            const holeR = Number(arc.innerRadius) || 70;
            const overlapsHole = !ttWidth || (Number.isFinite(ttX) && ttX < x + holeR * 0.85 && (ttX + ttWidth) > x - holeR * 0.85);
            if (overlapsHole) alpha = 0.14;
        }

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = "800 26px 'Inter', -apple-system, sans-serif";
        ctx.fillStyle = pal.text;
        ctx.fillText(pct + '%', x, y - 10);
        ctx.font = "700 10.5px 'Inter', -apple-system, sans-serif";
        ctx.fillStyle = pal.axisSub;
        ctx.fillText('WIN RATE', x, y + 11);
        if (total > 0) {
            ctx.font = "600 10.5px 'Inter', -apple-system, sans-serif";
            ctx.fillStyle = pal.axisText;
            ctx.fillText(`${wins}W · ${losses}L`, x, y + 27);
        }
        ctx.restore();
    }
};

// Draws crisp vertical crosshair guide on line charts during hover
const tvCrosshairPlugin = {
    id: 'tvCrosshair',
    beforeDatasetsDraw(chart) {
        if (chart.config.type !== 'line' || !chart.tooltip || !chart.tooltip._active || !chart.tooltip._active.length) return;
        const active = chart.tooltip._active[0];
        if (!active || !active.element) return;
        const { ctx, chartArea } = chart;
        if (!chartArea) return;
        const pal = tvChartPalette();
        const x = active.element.x;
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.25;
        ctx.strokeStyle = pal.crosshair;
        ctx.moveTo(x, chartArea.top);
        ctx.lineTo(x, chartArea.bottom);
        ctx.stroke();
        ctx.restore();
    }
};

// Draws clean value callouts above/beside bars on uncrowded bar charts
const tvBarValuePlugin = {
    id: 'tvBarValues',
    afterDatasetsDraw(chart, _args, pluginOpts) {
        if (chart.config.type !== 'bar' || !pluginOpts || !pluginOpts.enabled) return;
        const meta = chart.getDatasetMeta(0);
        const raw = (chart.data.datasets[0] && chart.data.datasets[0].data) || [];
        if (!meta || !meta.data || !meta.data.length) return;
        const horizontal = !!(chart.options && chart.options.indexAxis === 'y');
        const pal = tvChartPalette();
        const { ctx, chartArea } = chart;
        if (!chartArea) return;
        ctx.save();
        ctx.font = "700 11px 'Inter', -apple-system, sans-serif";
        ctx.fillStyle = pal.axisText;
        meta.data.forEach((bar, i) => {
            const val = Number(raw[i]) || 0;
            if (Math.abs(val) < 1e-6 && !pluginOpts.showZero) return;
            const text = pluginOpts.money !== false
                ? ((val > 0 ? '+' : '') + tvAxisMoney(val))
                : String(Math.round(val));
            if (horizontal) {
                ctx.textBaseline = 'middle';
                if (val >= 0) {
                    ctx.textAlign = 'left';
                    const tx = Math.min(bar.x + 8, chartArea.right + 4);
                    ctx.fillText(text, tx, bar.y);
                } else {
                    ctx.textAlign = 'right';
                    const tx = Math.max(bar.x - 8, chartArea.left + 4);
                    ctx.fillText(text, tx, bar.y);
                }
            } else {
                ctx.textAlign = 'center';
                if (val >= 0) {
                    ctx.textBaseline = 'bottom';
                    const ty = Math.max(bar.y - 6, chartArea.top + 12);
                    ctx.fillText(text, bar.x, ty);
                } else {
                    ctx.textBaseline = 'top';
                    const ty = Math.min(bar.y + 6, chartArea.bottom - 12);
                    ctx.fillText(text, bar.x, ty);
                }
            }
        });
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
        this._resizeObs = null;
        this._resizeTimer = null;
        this.viewMonth = getMonthKey(new Date());
        if (window.Chart) {
            Chart.defaults.font.family = "'Inter', -apple-system, sans-serif";
            Chart.defaults.color = tvChartPalette().axisText;
            Chart.defaults.devicePixelRatio = tvChartDpr();
            Chart.defaults.animation.duration = 760;
            Chart.defaults.animation.easing = 'easeOutQuart';
        }
        this._bindMonthNav();
        this._bindChartResizeSync();
    }

    setFilter(f) { this.currentFilter = f; this.loadDashboard(); }

    _bindMonthNav() {
        const prev = document.getElementById('prevMonthBtn');
        const next = document.getElementById('nextMonthBtn');
        if (prev) prev.onclick = () => { this.viewMonth = shiftMonthKey(this.viewMonth, -1); this._refreshMonthly(); };
        if (next) next.onclick = () => { this.viewMonth = shiftMonthKey(this.viewMonth, 1); this._refreshMonthly(); };
    }

    _bindChartResizeSync() {
        if (typeof window === 'undefined') return;
        const schedule = () => {
            clearTimeout(this._resizeTimer);
            this._resizeTimer = setTimeout(() => this.resizeActiveCharts(), 80);
        };
        window.addEventListener('resize', schedule, { passive: true });
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => this.resizeActiveCharts()).catch(() => {});
        }
        if (typeof ResizeObserver === 'function' && !this._resizeObs) {
            this._resizeObs = new ResizeObserver(() => schedule());
            document.querySelectorAll('.chart-canvas-wrap').forEach(wrap => this._resizeObs.observe(wrap));
        }
    }

    // ---------- shared chart helpers ----------
    _tooltip(money = true, horizontal = false) {
        const pal = tvChartPalette();
        return {
            backgroundColor: pal.tooltipBg,
            titleColor: pal.tooltipTitle,
            bodyColor: pal.tooltipBody,
            borderColor: pal.tooltipBorder,
            borderWidth: 1,
            padding: 12,
            cornerRadius: 12,
            displayColors: false,
            titleFont: { family: "'Inter', -apple-system, sans-serif", size: 12, weight: '700' },
            bodyFont: { family: "'Inter', -apple-system, sans-serif", size: 12, weight: '500' },
            callbacks: money ? { label: c => ' ' + formatCurrency(horizontal ? c.parsed.x : c.parsed.y) } : {}
        };
    }

    _axisMoney(v) {
        return tvAxisMoney(v);
    }

    _destroyCanvasChart(el) {
        if (!el || !window.Chart || typeof Chart.getChart !== 'function') return;
        const existing = Chart.getChart(el);
        if (existing) existing.destroy();
    }

    _setChartHeaderMeta(canvasEl, html) {
        const card = canvasEl ? canvasEl.closest('.chart-container') : null;
        if (!card) return;
        let hdr = card.querySelector('.chart-header');
        if (!hdr) {
            const h3 = card.querySelector('h3, h2');
            hdr = document.createElement('div');
            hdr.className = 'chart-header chart-header--compact';
            if (h3) {
                h3.parentNode.insertBefore(hdr, h3);
                hdr.appendChild(h3);
            } else {
                card.prepend(hdr);
            }
        }
        let slot = hdr.querySelector('.chart-header-meta');
        if (!slot) {
            slot = document.createElement('div');
            slot.className = 'chart-header-meta';
            hdr.appendChild(slot);
        }
        slot.innerHTML = html || '';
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

    _makeBarGradients(ctx, values, pal, semantic = true, horizontal = false) {
        return (values || []).map((v, i) => {
            const grad = horizontal
                ? ctx.createLinearGradient(0, 0, 420, 0)
                : ctx.createLinearGradient(0, 0, 0, 260);
            if (semantic) {
                if ((Number(v) || 0) >= 0) {
                    grad.addColorStop(0, pal.barPosTop);
                    grad.addColorStop(1, pal.barPosBottom);
                } else {
                    grad.addColorStop(0, pal.barNegTop);
                    grad.addColorStop(1, pal.barNegBottom);
                }
            } else {
                const top = pal.indigo[i % pal.indigo.length] || pal.barNeuTop;
                grad.addColorStop(0, top);
                grad.addColorStop(1, pal.light ? 'rgba(15, 23, 42, 0.72)' : 'rgba(148, 163, 184, 0.45)');
            }
            return grad;
        });
    }

    _bar(ctx, { labels, data, colors, horizontal = false, money = true, allLabels = false, semantic = true, showValues = false, tooltipLabels = null }) {
        const pal = tvChartPalette();
        const dpr = tvChartDpr();
        const canvas = ctx && ctx.canvas ? ctx.canvas : ctx;
        this._destroyCanvasChart(canvas);
        const numeric = (data || []).map(v => Number(v) || 0);
        const allZero = numeric.length > 0 && numeric.every(v => v === 0);
        const axisFont = { family: "'Inter', -apple-system, sans-serif", size: 12, weight: '600' };
        const bg = colors || this._makeBarGradients(ctx, numeric, pal, semantic, horizontal);

        const valueScale = money ? {
            grid: {
                color: c => (c.tick && c.tick.value === 0 ? pal.zeroGrid : pal.grid),
                lineWidth: c => (c.tick && c.tick.value === 0 ? 1.4 : 1)
            },
            border: { display: false },
            grace: allZero ? undefined : (showValues ? '16%' : '12%'),
            suggestedMin: allZero ? -10 : undefined,
            suggestedMax: allZero ? 10 : undefined,
            ticks: {
                color: pal.axisText,
                font: axisFont,
                padding: 8,
                maxTicksLimit: 5,
                callback: v => this._axisMoney(v)
            }
        } : {
            grid: { color: pal.grid },
            border: { display: false },
            beginAtZero: true,
            grace: '12%',
            suggestedMax: Math.max(2, ...numeric),
            ticks: {
                color: pal.axisText,
                font: axisFont,
                padding: 8,
                precision: 0,
                stepSize: 1,
                maxTicksLimit: 5
            }
        };

        const tooltip = this._tooltip(money, horizontal);
        if (Array.isArray(tooltipLabels) && tooltipLabels.length) {
            tooltip.callbacks = Object.assign({}, tooltip.callbacks, {
                title: items => {
                    const idx = items && items[0] ? items[0].dataIndex : 0;
                    return tooltipLabels[idx] || (items && items[0] ? items[0].label : '');
                }
            });
        }

        return new Chart(ctx, {
            type: 'bar',
            data: {
                labels,
                datasets: [{
                    data: numeric,
                    backgroundColor: bg,
                    borderRadius: 9,
                    borderSkipped: false,
                    maxBarThickness: horizontal ? 36 : 48,
                    categoryPercentage: horizontal ? 0.56 : 0.72,
                    barPercentage: 0.88
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                devicePixelRatio: dpr,
                indexAxis: horizontal ? 'y' : 'x',
                layout: {
                    padding: horizontal
                        ? { top: 8, right: showValues ? 68 : 16, bottom: 4, left: 4 }
                        : { top: showValues ? 22 : 10, right: 12, bottom: 2, left: 4 }
                },
                plugins: {
                    legend: { display: false },
                    tooltip,
                    tvBarValues: { enabled: !!showValues && numeric.length <= 9, money }
                },
                scales: horizontal ? {
                    x: { ...valueScale, ticks: { ...valueScale.ticks, maxTicksLimit: 5 } },
                    y: {
                        grid: { display: false },
                        border: { display: false },
                        ticks: { color: pal.text, font: { family: "'Inter', -apple-system, sans-serif", size: 12.5, weight: '700' }, padding: 10 }
                    }
                } : {
                    x: {
                        grid: { display: false },
                        border: { display: false },
                        ticks: { color: pal.axisText, font: axisFont, padding: 8, maxRotation: 0, autoSkip: !allLabels }
                    },
                    y: valueScale
                }
            },
            plugins: [tvBarValuePlugin]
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
        const dpr = tvChartDpr();
        const axisFont = { family: "'Inter', -apple-system, sans-serif", size: 12, weight: '600' };
        const esc = typeof escapeHtml === 'function' ? escapeHtml : (s => String(s ?? ''));

        if (eq) {
            this._destroyCanvasChart(eq);
            const ctx = eq.getContext('2d');
            const eqData = analytics.getEquityCurveData(trades);
            const { labels, data, deltas = [], symbols = [], netEquity = 0, peakEquity = 0, maxDrawdown = 0, tradeCount = 0, isPositive = true } = eqData;
            const numeric = (data || []).map(v => Number(v) || 0);
            const allZero = numeric.length > 0 && numeric.every(v => v === 0);
            const strokeColor = isPositive ? pal.eqPosStroke : pal.eqNegStroke;

            const ddText = maxDrawdown > 0 ? '-' + formatCurrency(maxDrawdown) : formatCurrency(0);
            this._setChartHeaderMeta(eq, `
                <div class="eq-summary-pills" id="equitySummaryStats">
                    <div class="eq-pill">
                        <span class="eq-pill-label">Net Equity</span>
                        <span class="eq-pill-val ${netEquity >= 0 ? 'text-success' : 'text-danger'}">${netEquity > 0 ? '+' : ''}${formatCurrency(netEquity)}</span>
                    </div>
                    <div class="eq-pill">
                        <span class="eq-pill-label">Peak</span>
                        <span class="eq-pill-val">${formatCurrency(peakEquity)}</span>
                    </div>
                    <div class="eq-pill">
                        <span class="eq-pill-label">Max DD</span>
                        <span class="eq-pill-val ${maxDrawdown > 0 ? 'text-danger' : ''}">${ddText}</span>
                    </div>
                    <div class="eq-pill">
                        <span class="eq-pill-label">Trades</span>
                        <span class="eq-pill-val">${tradeCount || numeric.length}</span>
                    </div>
                </div>`);

            const makeAreaGrad = (chart) => {
                const area = chart && chart.chartArea;
                const topY = area ? area.top : 0;
                const botY = area ? area.bottom : (eq.clientHeight || 340);
                const grad = ctx.createLinearGradient(0, topY, 0, Math.max(topY + 40, botY));
                if (isPositive) {
                    grad.addColorStop(0, pal.eqPosTop);
                    grad.addColorStop(0.62, pal.eqPosMid);
                    grad.addColorStop(1, pal.eqPosBottom);
                } else {
                    grad.addColorStop(0, pal.eqNegTop);
                    grad.addColorStop(0.62, pal.eqNegMid);
                    grad.addColorStop(1, pal.eqNegBottom);
                }
                return grad;
            };

            const lastIdx = numeric.length - 1;
            const eqTooltip = this._tooltip();
            eqTooltip.callbacks = {
                title: items => {
                    const item = items && items[0];
                    if (!item) return '';
                    const sym = symbols[item.dataIndex];
                    return sym ? `${item.label} · ${sym}` : item.label;
                },
                label: item => {
                    const eqVal = Number(item.parsed.y) || 0;
                    return ` Equity: ${eqVal > 0 ? '+' : ''}${formatCurrency(eqVal)}`;
                },
                afterLabel: item => {
                    if (!deltas || deltas[item.dataIndex] === undefined) return '';
                    const d = Number(deltas[item.dataIndex]) || 0;
                    return ` Trade P/L: ${d > 0 ? '+' : ''}${formatCurrency(d)}`;
                }
            };

            this.charts.equity = new Chart(ctx, {
                type: 'line',
                data: {
                    labels,
                    datasets: [{
                        data: numeric,
                        borderColor: strokeColor,
                        backgroundColor: context => makeAreaGrad(context.chart),
                        borderWidth: 2.75,
                        fill: true,
                        tension: 0.34,
                        cubicInterpolationMode: 'monotone',
                        pointRadius: context => (numeric.length <= 2 || context.dataIndex === lastIdx ? 4.5 : 0),
                        pointBorderWidth: context => (numeric.length <= 2 || context.dataIndex === lastIdx ? 2 : 0),
                        pointBorderColor: pal.pointRing,
                        pointBackgroundColor: strokeColor,
                        pointHoverRadius: 6,
                        pointHoverBorderWidth: 2.5,
                        pointHoverBackgroundColor: strokeColor,
                        pointHoverBorderColor: pal.pointRing
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    devicePixelRatio: dpr,
                    interaction: { intersect: false, mode: 'index' },
                    layout: { padding: { top: 8, right: 12, bottom: 2, left: 2 } },
                    plugins: { legend: { display: false }, tooltip: eqTooltip },
                    scales: {
                        x: {
                            grid: { display: false },
                            border: { display: false },
                            ticks: {
                                color: pal.axisText,
                                font: axisFont,
                                padding: 10,
                                maxTicksLimit: 7,
                                maxRotation: 0
                            }
                        },
                        y: {
                            grid: {
                                color: c => (c.tick && c.tick.value === 0 ? pal.zeroGrid : pal.grid),
                                lineWidth: c => (c.tick && c.tick.value === 0 ? 1.5 : 1)
                            },
                            border: { display: false },
                            grace: allZero ? undefined : '12%',
                            suggestedMin: allZero ? -10 : undefined,
                            suggestedMax: allZero ? 10 : undefined,
                            ticks: {
                                color: pal.axisText,
                                font: axisFont,
                                padding: 10,
                                maxTicksLimit: 6,
                                callback: v => this._axisMoney(v)
                            }
                        }
                    }
                },
                plugins: [tvCrosshairPlugin]
            });
        }

        const wl = document.getElementById('winLossChart');
        if (wl) {
            this._destroyCanvasChart(wl);
            const d = analytics.getWinLossDistribution(trades);
            const rawCounts = d.data || [0, 0, 0];
            const wins = rawCounts[0] || 0;
            const losses = rawCounts[1] || 0;
            const be = rawCounts[2] || 0;
            const wlLabels = be > 0 ? ['Wins', 'Losses', 'Breakeven'] : ['Wins', 'Losses'];
            const wlData = be > 0 ? [wins, losses, be] : [wins, losses];
            const wlColors = be > 0 ? [pal.green, pal.red, pal.gray] : [pal.green, pal.red];
            const ratio = losses > 0 ? `${(wins / losses).toFixed(2)} W/L` : (wins > 0 ? 'Unbeaten' : '0 trades');
            this._setChartHeaderMeta(wl, `<span class="chart-header-badge">${wins}W · ${losses}L${be > 0 ? ` · ${be}BE` : ''} · ${ratio}</span>`);
            this.charts.wl = new Chart(wl.getContext('2d'), {
                type: 'doughnut',
                data: {
                    labels: wlLabels,
                    datasets: [{
                        data: wlData,
                        backgroundColor: wlColors,
                        borderColor: pal.light ? 'rgba(241, 245, 250, 0.7)' : 'rgba(13, 15, 19, 0.7)',
                        borderWidth: 2,
                        borderRadius: 7,
                        spacing: 3,
                        hoverOffset: 8
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    devicePixelRatio: dpr,
                    cutout: '74%',
                    layout: { padding: { top: 6, bottom: 2 } },
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: {
                                usePointStyle: true,
                                pointStyle: 'circle',
                                boxWidth: 8,
                                boxHeight: 8,
                                padding: 18,
                                color: pal.axisText,
                                font: { family: "'Inter', -apple-system, sans-serif", size: 12, weight: '600' },
                                generateLabels: chart => {
                                    const ds = chart.data.datasets[0];
                                    return (chart.data.labels || []).map((lbl, idx) => ({
                                        text: `${lbl} (${ds.data[idx] || 0})`,
                                        fillStyle: ds.backgroundColor[idx],
                                        strokeStyle: ds.backgroundColor[idx],
                                        fontColor: pal.axisText,
                                        hidden: !chart.getDataVisibility(idx),
                                        index: idx
                                    }));
                                }
                            }
                        },
                        tooltip: {
                            ...this._tooltip(false),
                            position: 'tvDoughnutOuter',
                            caretPadding: 6,
                            callbacks: {
                                label: c => {
                                    const sum = (wlData || []).reduce((a, b) => a + b, 0);
                                    const share = sum ? Math.round((c.parsed / sum) * 100) : 0;
                                    return ` ${c.label}: ${c.parsed} trades (${share}%)`;
                                }
                            }
                        }
                    }
                },
                plugins: [centerTextPlugin]
            });
        }

        const st = document.getElementById('strategyChart');
        if (st) {
            const d = analytics.getPerformanceByStrategy(trades);
            let bestIdx = -1;
            (d.data || []).forEach((v, idx) => {
                if (bestIdx === -1 || v > d.data[bestIdx]) bestIdx = idx;
            });
            if (bestIdx >= 0 && d.labels[bestIdx]) {
                const bv = Number(d.data[bestIdx]) || 0;
                this._setChartHeaderMeta(st, `<span class="chart-header-badge ${bv >= 0 ? 'is-pos' : 'is-neg'}">Top: ${esc(d.labels[bestIdx])} (${bv > 0 ? '+' : ''}${this._axisMoney(bv)})</span>`);
            } else {
                this._setChartHeaderMeta(st, '');
            }
            this.charts.st = this._bar(st.getContext('2d'), {
                labels: d.labels,
                data: d.data,
                semantic: true,
                showValues: true
            });
        }

        const dw = document.getElementById('dayOfWeekChart');
        if (dw) {
            const d = analytics.getProfitByDayOfWeek(trades);
            const fullDays = d.labels || [];
            const shortDays = fullDays.map(name => String(name).slice(0, 3));
            let bestDayIdx = -1;
            (d.data || []).forEach((v, idx) => {
                if (bestDayIdx === -1 || v > d.data[bestDayIdx]) bestDayIdx = idx;
            });
            if (bestDayIdx >= 0 && fullDays[bestDayIdx]) {
                const bv = Number(d.data[bestDayIdx]) || 0;
                this._setChartHeaderMeta(dw, `<span class="chart-header-badge ${bv >= 0 ? 'is-pos' : 'is-neg'}">Best: ${esc(fullDays[bestDayIdx])} (${bv > 0 ? '+' : ''}${this._axisMoney(bv)})</span>`);
            } else {
                this._setChartHeaderMeta(dw, '');
            }
            this.charts.dw = this._bar(dw.getContext('2d'), {
                labels: shortDays,
                tooltipLabels: fullDays,
                data: d.data,
                allLabels: true,
                semantic: true,
                showValues: true
            });
        }

        const ls = document.getElementById('longShortChart');
        if (ls) {
            const d = analytics.getLongVsShortPerformance(trades);
            const longPL = Number((d.data && d.data[0]) || 0);
            const shortPL = Number((d.data && d.data[1]) || 0);
            const lead = longPL >= shortPL ? 'Long leads' : 'Short leads';
            const netBias = longPL + shortPL;
            this._setChartHeaderMeta(ls, `<span class="chart-header-badge ${netBias >= 0 ? 'is-pos' : 'is-neg'}">${lead} · Net ${netBias > 0 ? '+' : ''}${this._axisMoney(netBias)}</span>`);
            this.charts.ls = this._bar(ls.getContext('2d'), {
                labels: d.labels,
                data: d.data,
                horizontal: true,
                semantic: true,
                showValues: true
            });
        }

        this.resizeActiveCharts();
        setTimeout(() => this.resizeActiveCharts(), 650);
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
        const esc = typeof escapeHtml === 'function' ? escapeHtml : (s => String(s ?? ''));

        const mo = document.getElementById('monthlyChart');
        if (mo) {
            const d = analytics.getMonthlyPerformance(trades);
            let bestMo = -1;
            (d.data || []).forEach((v, i) => { if (bestMo === -1 || v > d.data[bestMo]) bestMo = i; });
            if (bestMo >= 0 && d.labels[bestMo]) {
                const bv = Number(d.data[bestMo]) || 0;
                this._setChartHeaderMeta(mo, `<span class="chart-header-badge ${bv >= 0 ? 'is-pos' : 'is-neg'}">Best: ${esc(d.labels[bestMo])} (${bv > 0 ? '+' : ''}${this._axisMoney(bv)})</span>`);
            }
            this.analyticsCharts.mo = this._bar(mo.getContext('2d'), { labels: d.labels, data: d.data, semantic: true, showValues: true });
        }
        const dp = document.getElementById('dailyPLChart');
        if (dp) {
            const d = analytics.getDailyPL(trades);
            const greenDays = (d.data || []).filter(v => v > 0).length;
            this._setChartHeaderMeta(dp, `<span class="chart-header-badge">${greenDays}/${(d.data || []).length} green days</span>`);
            this.analyticsCharts.dp = this._bar(dp.getContext('2d'), { labels: d.labels, data: d.data, semantic: true, showValues: false });
        }
        const se = document.getElementById('sessionChart');
        if (se) {
            const d = analytics.getPerformanceBySession(trades);
            let bestSe = -1;
            (d.data || []).forEach((v, i) => { if (bestSe === -1 || v > d.data[bestSe]) bestSe = i; });
            if (bestSe >= 0 && d.labels[bestSe]) {
                const bv = Number(d.data[bestSe]) || 0;
                this._setChartHeaderMeta(se, `<span class="chart-header-badge ${bv >= 0 ? 'is-pos' : 'is-neg'}">Top: ${esc(d.labels[bestSe])} (${bv > 0 ? '+' : ''}${this._axisMoney(bv)})</span>`);
            }
            this.analyticsCharts.se = this._bar(se.getContext('2d'), { labels: d.labels, data: d.data, semantic: true, showValues: true });
        }
        const rr = document.getElementById('rrDistributionChart');
        if (rr) {
            const d = analytics.getRRDistribution(trades);
            this.analyticsCharts.rr = this._bar(rr.getContext('2d'), {
                labels: d.labels,
                data: d.data,
                semantic: false,
                money: false,
                allLabels: true,
                showValues: true
            });
            this.analyticsCharts.rr.options.plugins.tooltip.callbacks = { label: c => ` ${c.parsed.y} trades` };
        }
        this.resizeActiveCharts();
        setTimeout(() => this.resizeActiveCharts(), 650);
    }
}

const dashboard = new Dashboard();
