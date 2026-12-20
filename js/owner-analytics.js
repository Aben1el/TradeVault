// ============ TradeVault Owner Business Analytics Controller ============
(function () {
    const OWNER_EMAIL_FALLBACK = 'abenielllll@gmail.com';
    let currentRange = '30';
    let lastReport = null;
    let trendChart = null;
    let cycleChart = null;
    let loading = false;
    let lastReconcileNotice = '';

    const esc = (v) => (typeof escapeHtml === 'function' ? escapeHtml(v) : String(v ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'));

    function isOwnerActive() {
        if (window.tvPlan && window.tvPlan.plan === 'owner') return true;
        const em = String((window.tvUser && window.tvUser.email) || '').trim().toLowerCase();
        return em === OWNER_EMAIL_FALLBACK;
    }

    function fmtNum(v) {
        return Number(v || 0).toLocaleString('en-US');
    }

    function fmtEtb(v) {
        const n = Number(v || 0);
        return `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} ETB`;
    }

    function fmtTime(ms) {
        if (!ms) return '—';
        try {
            return new Date(Number(ms)).toLocaleString(undefined, {
                month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
            });
        } catch (e) {
            return '—';
        }
    }

    function fmtRelative(ms) {
        if (!ms) return '—';
        const diff = Math.max(0, Date.now() - Number(ms));
        const mins = Math.floor(diff / 60000);
        if (mins < 1) return 'Just now';
        if (mins < 60) return `${mins}m ago`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `${hrs}h ago`;
        const days = Math.floor(hrs / 24);
        return `${days}d ago`;
    }

    function resolveApiEndpoint(path) {
        if (typeof window.tvApiUrl === 'function') return window.tvApiUrl(path);
        return path;
    }

    async function getAuthToken() {
        if (!window.tvClient || !window.tvClient.auth) return '';
        const res = await window.tvClient.auth.getSession();
        return (res && res.data && res.data.session && res.data.session.access_token) || '';
    }

    function setActiveRangeButtons() {
        document.querySelectorAll('#platformRangeFilter .filter-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.range === currentRange);
        });
    }

    function renderCharts(report) {
        if (!window.Chart) return;
        const isLight = document.documentElement.getAttribute('data-theme') === 'light';
        const textColor = isLight ? '#0f172a' : '#cbd5e1';
        const gridColor = isLight ? 'rgba(15, 23, 42, 0.10)' : 'rgba(255, 255, 255, 0.06)';
        const revColor = isLight ? '#047857' : '#2ebd85';
        const revBg = isLight ? 'rgba(4, 120, 87, 0.24)' : 'rgba(46, 189, 133, 0.30)';
        const dauColor = isLight ? '#0f172a' : '#d9e0e7';

        const trendCanvas = document.getElementById('ownerRevenueActivityChart');
        if (trendCanvas) {
            if (trendChart) trendChart.destroy();
            const rows = Array.isArray(report.series) ? report.series : [];
            const labels = rows.map(r => r.label);
            const revData = rows.map(r => r.revenueEtb);
            const dauData = rows.map(r => r.dau);
            const maxRev = Math.max(0, ...revData.map(v => Number(v) || 0));
            const maxDau = Math.max(0, ...dauData.map(v => Number(v) || 0));

            trendChart = new Chart(trendCanvas, {
                type: 'bar',
                data: {
                    labels,
                    datasets: [
                        {
                            label: 'Revenue (ETB)',
                            data: revData,
                            backgroundColor: revBg,
                            borderColor: revColor,
                            borderWidth: 1.5,
                            borderRadius: 6,
                            yAxisID: 'yRev'
                        },
                        {
                            label: 'Active Users (DAU)',
                            data: dauData,
                            type: 'line',
                            borderColor: dauColor,
                            backgroundColor: 'transparent',
                            borderWidth: 2,
                            tension: 0.32,
                            pointRadius: rows.length > 35 ? 0 : 2.5,
                            yAxisID: 'yUsers'
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    interaction: { mode: 'index', intersect: false },
                    plugins: {
                        legend: {
                            labels: { color: textColor, boxWidth: 12, font: { size: 11, weight: '600' } }
                        }
                    },
                    scales: {
                        x: {
                            grid: { display: false },
                            ticks: { color: textColor, maxTicksLimit: 8, font: { size: 11 } }
                        },
                        yRev: {
                            position: 'left',
                            beginAtZero: true,
                            suggestedMax: maxRev > 0 ? undefined : 10,
                            grid: { color: gridColor },
                            ticks: {
                                color: textColor,
                                precision: 0,
                                font: { size: 11 },
                                callback: (val) => {
                                    const n = Number(val);
                                    if (!Number.isFinite(n) || Math.abs(n - Math.round(n)) > 0.001) return '';
                                    return `${Math.round(n).toLocaleString()} ETB`;
                                }
                            }
                        },
                        yUsers: {
                            position: 'right',
                            beginAtZero: true,
                            suggestedMax: maxDau > 0 ? undefined : 5,
                            grid: { display: false },
                            ticks: {
                                color: textColor,
                                precision: 0,
                                font: { size: 11 }
                            }
                        }
                    }
                }
            });
        }

        const cycleCanvas = document.getElementById('ownerCycleChart');
        if (cycleCanvas) {
            if (cycleChart) cycleChart.destroy();
            const cb = report.cycleBreakdown || {};
            const unlinkedCount = (cb.unlinkedPro && cb.unlinkedPro.count) || 0;
            const labels = unlinkedCount > 0
                ? ['Monthly', 'Quarterly', 'Yearly', 'Pro (Unlinked)', 'Access Code']
                : ['Monthly', 'Quarterly', 'Yearly', 'Access Code'];
            const vals = unlinkedCount > 0
                ? [
                    (cb.monthly && cb.monthly.count) || 0,
                    (cb.quarterly && cb.quarterly.count) || 0,
                    (cb.yearly && cb.yearly.count) || 0,
                    unlinkedCount,
                    (cb.accessCode && cb.accessCode.count) || 0
                ]
                : [
                    (cb.monthly && cb.monthly.count) || 0,
                    (cb.quarterly && cb.quarterly.count) || 0,
                    (cb.yearly && cb.yearly.count) || 0,
                    (cb.accessCode && cb.accessCode.count) || 0
                ];
            const palette = unlinkedCount > 0
                ? ['#2ebd85', '#3b82f6', '#a855f7', '#f59e0b', '#64748b']
                : ['#2ebd85', '#3b82f6', '#a855f7', '#64748b'];
            const hasAny = vals.some(v => v > 0);
            cycleChart = new Chart(cycleCanvas, {
                type: 'doughnut',
                data: {
                    labels,
                    datasets: [{
                        data: hasAny ? vals : [1],
                        backgroundColor: hasAny
                            ? palette
                            : (isLight ? ['rgba(15,23,42,0.12)'] : ['rgba(148,163,184,0.22)']),
                        borderWidth: 0
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: '66%',
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: { color: textColor, boxWidth: 10, padding: 14, font: { size: 11, weight: '600' } }
                        }
                    }
                }
            });
        }
    }

    function renderReport(report) {
        lastReport = report;
        const root = document.getElementById('platformAnalyticsBody');
        if (!root) return;

        const s = report.summary || {};
        const f = report.funnel || {};
        const dev = report.deviceBreakdown || { mobile: 0, desktop: 0 };
        const devTotal = Math.max(1, (dev.mobile || 0) + (dev.desktop || 0));
        const mobilePct = Math.round(((dev.mobile || 0) / devTotal) * 100);
        const desktopPct = 100 - mobilePct;

        const funnelSteps = [
            { label: 'Visitors & Users', count: f.visitors || 0 },
            { label: 'Paywall Views', count: f.paywallViews || 0 },
            { label: 'Checkouts Started', count: f.checkoutsStarted || 0 },
            { label: 'Paid Unlocks', count: f.paymentsCompleted || 0 }
        ];
        const maxFunnel = Math.max(1, ...funnelSteps.map(x => x.count));

        const topSecHtml = (report.topSections && report.topSections.length)
            ? report.topSections.map(item => `
                <div class="oa-mini-row">
                    <span>${esc(item.section)}</span>
                    <strong>${fmtNum(item.views)}</strong>
                </div>
            `).join('')
            : '<div class="oa-empty-note">Section views will appear as users navigate TradeVault.</div>';

        const paymentsRows = (report.recentPayments && report.recentPayments.length)
            ? report.recentPayments.map(p => `
                <tr>
                    <td><code>${esc(p.txRef || '—')}</code></td>
                    <td>${esc(p.email || p.userId || '—')}</td>
                    <td>${esc(p.billingCycle || 'monthly')}</td>
                    <td class="num">${p.isAccessCode ? 'Code (0 ETB)' : esc(fmtEtb(p.amount))}</td>
                    <td>${esc(p.gateway || 'bg-gateway')}</td>
                    <td class="num">${esc(fmtTime(p.paidAt))}</td>
                </tr>
            `).join('')
            : `<tr><td colspan="6" class="oa-empty-cell">${
                Number((report.summary && report.summary.unlinkedProUsers) || 0) > 0
                    ? `${fmtNum(report.summary.unlinkedProUsers)} active Pro account${report.summary.unlinkedProUsers === 1 ? '' : 's'} counted in the estimate above — verify each BirrGate tx_ref above to add exact receipts here.`
                    : 'No verified payments recorded yet.'
            }</td></tr>`;

        const userRows = (report.recentUsers && report.recentUsers.length)
            ? report.recentUsers.map(u => {
                const paidCell = (Number(u.totalPaidEtb) || 0) > 0
                    ? esc(fmtEtb(u.totalPaidEtb))
                    : (u.isUnlinkedPro && Number(u.estimatedPaidEtb) > 0
                        ? `<span title="Estimated from active Pro plan — verify BirrGate tx_ref for exact receipt">~${esc(fmtEtb(u.estimatedPaidEtb))}</span>`
                        : esc(fmtEtb(0)));
                return `
                <tr>
                    <td>${esc(u.email || u.userId || '—')}</td>
                    <td><span class="oa-plan-tag is-${esc(u.plan || 'free')}">${esc((u.plan || 'free').toUpperCase())}</span></td>
                    <td>${esc(u.deviceType || 'desktop')}</td>
                    <td>${esc(u.lastSection || '—')}</td>
                    <td class="num">${fmtNum(u.loginCount)}</td>
                    <td class="num">${fmtNum(u.tradesCount)}</td>
                    <td class="num">${paidCell}</td>
                    <td class="num" title="${esc(fmtTime(u.lastActiveAt))}">${esc(fmtRelative(u.lastActiveAt))}</td>
                </tr>
            `;
            }).join('')
            : '<tr><td colspan="8" class="oa-empty-cell">No user activity tracked yet.</td></tr>';

        const feedRows = (report.recentEvents && report.recentEvents.length)
            ? report.recentEvents.map(ev => `
                <div class="oa-feed-item">
                    <div class="oa-feed-main">
                        <strong>${esc(ev.label || ev.event)}</strong>
                        <span class="oa-feed-who">${esc(ev.email || (ev.vid ? `Visitor ${ev.vid.slice(0, 8)}` : 'System'))} · ${esc(ev.deviceType || 'desktop')}</span>
                    </div>
                    <span class="oa-feed-time" title="${esc(fmtTime(ev.ts))}">${esc(fmtRelative(ev.ts))}</span>
                </div>
            `).join('')
            : '<div class="oa-empty-note">Waiting for live user movement…</div>';

        const updatedStr = report.generatedAt ? fmtTime(report.generatedAt) : 'now';
        const unlinkedCount = Number(s.unlinkedProUsers) || 0;
        const estUnlinkedEtb = Number(s.estimatedUnlinkedCashEtb) || 0;
        const verifiedTotalEtb = Number(s.totalRevenueEtb) || 0;
        const monthlyPrice = Number(s.monthlyPriceEtb) || 0;
        const hasUnlinkedEstimate = unlinkedCount > 0 && estUnlinkedEtb > 0;
        const totalCashHeadline = hasUnlinkedEstimate
            ? `~${fmtEtb(s.totalEstimatedCashEtb != null ? s.totalEstimatedCashEtb : (verifiedTotalEtb + estUnlinkedEtb))}`
            : fmtEtb(verifiedTotalEtb);
        const totalCashSub = hasUnlinkedEstimate
            ? (verifiedTotalEtb > 0
                ? `${esc(fmtEtb(verifiedTotalEtb))} verified · +${fmtNum(unlinkedCount)} unlinked Pro (${esc(fmtEtb(monthlyPrice))}/mo)`
                : `Est. from ${fmtNum(unlinkedCount)} Pro × ${esc(fmtEtb(monthlyPrice))}/mo · ${fmtNum(s.paidTransactionsCount)} receipt${s.paidTransactionsCount === 1 ? '' : 's'} linked`)
            : `${fmtNum(s.paidTransactionsCount)} verified checkout${s.paidTransactionsCount === 1 ? '' : 's'}`;

        const unlinkedInPeriod = Number(s.unlinkedInPeriodCount) || 0;
        const verifiedPeriodEtb = Number(s.periodRevenueEtb) || 0;
        const periodEstTotalEtb = s.periodEstimatedCashEtb != null
            ? Number(s.periodEstimatedCashEtb)
            : (verifiedPeriodEtb + (unlinkedInPeriod * monthlyPrice));
        const hasPeriodEstimate = unlinkedInPeriod > 0 && monthlyPrice > 0 && periodEstTotalEtb > verifiedPeriodEtb;
        const periodCashHeadline = hasPeriodEstimate ? `~${fmtEtb(periodEstTotalEtb)}` : fmtEtb(verifiedPeriodEtb);
        const periodCashSub = hasPeriodEstimate
            ? `Est. at ${esc(fmtEtb(monthlyPrice))}/mo · verify tx_ref for exact`
            : `Avg ticket: ${esc(fmtEtb(s.averageOrderValueEtb))}`;

        const payingSub = unlinkedCount > 0
            ? `${fmtNum(unlinkedCount)} active Pro missing receipt · ${fmtNum(s.accessCodeUsers)} code`
            : `${fmtNum(s.accessCodeUsers)} via access code`;
        const reconcileNoticeHtml = lastReconcileNotice
            ? `<div class="oa-reconcile-msg is-ok" id="oaReconcileNotice" role="status">${esc(lastReconcileNotice)}</div>`
            : '';
        const unlinkedBannerHtml = unlinkedCount > 0
            ? `
                <div class="oa-reconcile-bar">
                    <div class="oa-reconcile-copy">
                        <strong>${fmtNum(unlinkedCount)} active Pro account${unlinkedCount === 1 ? '' : 's'} found without a saved receipt.</strong>
                        <span>Total cash shows an estimate at ${esc(fmtEtb(monthlyPrice))}/mo. Paste each BirrGate <code>tx_ref</code> to verify and lock in the exact amount.</span>
                    </div>
                    <form class="oa-reconcile-form" id="oaReconcileForm">
                        <input type="text" class="form-control oa-reconcile-input" id="oaTxRefInput" placeholder="e.g. tvj-..." autocomplete="off" spellcheck="false">
                        <button type="submit" class="btn btn-secondary" id="oaReconcileBtn">Verify Receipt</button>
                    </form>
                    <div class="oa-reconcile-msg${lastReconcileNotice ? ' is-ok' : ''}" id="oaReconcileMsg" aria-live="polite">${esc(lastReconcileNotice)}</div>
                </div>
            `
            : (reconcileNoticeHtml ? `<div class="oa-reconcile-bar">${reconcileNoticeHtml}</div>` : '');

        root.innerHTML = `
            <div class="oa-meta-bar">
                <span>Updated ${esc(updatedStr)}</span>
                <span aria-hidden="true">·</span>
                <span>Checkout conversion: <strong>${esc(s.checkoutConversionPct || 0)}%</strong></span>
                <span aria-hidden="true">·</span>
                <span>Paid share: <strong>${esc(s.paidConversionPct || 0)}%</strong></span>
                ${!report.supabaseAdminConnected ? '<span aria-hidden="true">·</span><span class="oa-note-muted">Add SUPABASE_SERVICE_ROLE_KEY in Secrets to import historical pre-tracker Supabase signups</span>' : ''}
            </div>

            <div class="oa-kpi-grid">
                <div class="today-card">
                    <div class="today-label">Total Cash Collected</div>
                    <div class="today-value positive">${esc(totalCashHeadline)}</div>
                    <div class="oa-kpi-sub">${totalCashSub}</div>
                </div>
                <div class="today-card">
                    <div class="today-label">Period Revenue</div>
                    <div class="today-value">${esc(periodCashHeadline)}</div>
                    <div class="oa-kpi-sub">${periodCashSub}</div>
                </div>
                <div class="today-card">
                    <div class="today-label">Registered Users</div>
                    <div class="today-value">${fmtNum(s.totalRegisteredUsers)}</div>
                    <div class="oa-kpi-sub">${fmtNum(s.periodSignups)} signup${s.periodSignups === 1 ? '' : 's'} in range</div>
                </div>
                <div class="today-card">
                    <div class="today-label">Live Now (15m)</div>
                    <div class="today-value">${fmtNum(s.liveNow15m)}</div>
                    <div class="oa-kpi-sub">${fmtNum(s.activeUsers24h)} DAU · ${fmtNum(s.activeUsers7d)} WAU · ${fmtNum(s.activeUsers30d)} MAU</div>
                </div>
                <div class="today-card">
                    <div class="today-label">Paying Pro Members</div>
                    <div class="today-value">${fmtNum(s.activePayingUsers)}</div>
                    <div class="oa-kpi-sub">${payingSub}</div>
                </div>
                <div class="today-card">
                    <div class="today-label">Trades Logged</div>
                    <div class="today-value">${fmtNum(s.tradesLoggedTotal)}</div>
                    <div class="oa-kpi-sub">${fmtNum(s.tradesLoggedPeriod)} logged in period</div>
                </div>
            </div>
            ${unlinkedBannerHtml}

            <div class="dash-two-col oa-charts-row">
                <div class="chart-container large">
                    <div class="chart-header">
                        <h3>Revenue (ETB) &amp; Daily Active Users</h3>
                    </div>
                    <div class="chart-canvas-wrap">
                        <canvas id="ownerRevenueActivityChart"></canvas>
                    </div>
                </div>
                <div class="chart-container">
                    <div class="chart-header">
                        <h3>Subscription Mix</h3>
                    </div>
                    <div class="chart-canvas-wrap">
                        <canvas id="ownerCycleChart"></canvas>
                    </div>
                </div>
            </div>

            <div class="oa-mid-grid">
                <div class="chart-container">
                    <div class="chart-header"><h3>Conversion Funnel</h3></div>
                    <div class="oa-funnel">
                        ${funnelSteps.map(step => {
                            const pct = Math.max(4, Math.round((step.count / maxFunnel) * 100));
                            return `
                                <div class="oa-funnel-row">
                                    <div class="oa-funnel-labels">
                                        <span>${esc(step.label)}</span>
                                        <strong>${fmtNum(step.count)}</strong>
                                    </div>
                                    <div class="oa-funnel-track">
                                        <div class="oa-funnel-bar" style="width:${step.count > 0 ? pct : 0}%"></div>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>

                <div class="chart-container">
                    <div class="chart-header"><h3>Device Split &amp; Top Sections</h3></div>
                    <div class="oa-split-stats">
                        <div class="oa-mini-row"><span>Desktop traffic</span><strong>${desktopPct}% (${fmtNum(dev.desktop)})</strong></div>
                        <div class="oa-mini-row"><span>Mobile traffic</span><strong>${mobilePct}% (${fmtNum(dev.mobile)})</strong></div>
                    </div>
                    <div class="oa-subhead">Most Visited App Sections</div>
                    <div class="oa-mini-list">${topSecHtml}</div>
                </div>
            </div>

            <div class="chart-container oa-panel">
                <div class="chart-header">
                    <h3>Verified Cash &amp; Subscription Ledger</h3>
                    <span class="symbol-perf-sub">${fmtNum((report.recentPayments || []).length)} latest entries</span>
                </div>
                <div class="symbol-table-wrap">
                    <table class="trades-table symbol-perf-table">
                        <thead>
                            <tr>
                                <th>Tx Reference</th>
                                <th>User</th>
                                <th>Cycle</th>
                                <th class="num">Amount</th>
                                <th>Gateway</th>
                                <th class="num">Paid At</th>
                            </tr>
                        </thead>
                        <tbody>${paymentsRows}</tbody>
                    </table>
                </div>
            </div>

            <div class="oa-bottom-grid">
                <div class="chart-container oa-panel">
                    <div class="chart-header">
                        <h3>Users &amp; Engagement</h3>
                        <span class="symbol-perf-sub">${fmtNum((report.recentUsers || []).length)} shown</span>
                    </div>
                    <div class="symbol-table-wrap">
                        <table class="trades-table symbol-perf-table">
                            <thead>
                                <tr>
                                    <th>User</th>
                                    <th>Plan</th>
                                    <th>Device</th>
                                    <th>Last View</th>
                                    <th class="num">Logins</th>
                                    <th class="num">Trades</th>
                                    <th class="num">Paid</th>
                                    <th class="num">Last Active</th>
                                </tr>
                            </thead>
                            <tbody>${userRows}</tbody>
                        </table>
                    </div>
                </div>

                <div class="chart-container oa-panel">
                    <div class="chart-header">
                        <h3>Live Movement Feed</h3>
                    </div>
                    <div class="oa-feed-list">${feedRows}</div>
                </div>
            </div>
        `;

        const recForm = document.getElementById('oaReconcileForm');
        if (recForm && !recForm.__bound) {
            recForm.__bound = true;
            recForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const input = document.getElementById('oaTxRefInput');
                const btn = document.getElementById('oaReconcileBtn');
                const msg = document.getElementById('oaReconcileMsg');
                const txRef = input ? input.value.trim() : '';
                if (!txRef) {
                    if (msg) { msg.textContent = 'Enter a BirrGate tx_ref first.'; msg.className = 'oa-reconcile-msg is-err'; }
                    return;
                }
                if (btn) { btn.disabled = true; btn.textContent = 'Verifying…'; }
                if (msg) { msg.textContent = ''; msg.className = 'oa-reconcile-msg'; }
                try {
                    const token = await getAuthToken();
                    const resp = await fetch(resolveApiEndpoint('/api/admin/reconcile-tx'), {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            Authorization: 'Bearer ' + token
                        },
                        body: JSON.stringify({ tx_ref: txRef })
                    });
                    const data = await resp.json().catch(() => null);
                    if (!resp.ok || !data || !data.ok) {
                        if (msg) {
                            msg.textContent = (data && data.error) || 'Could not verify that receipt.';
                            msg.className = 'oa-reconcile-msg is-err';
                        }
                        return;
                    }
                    lastReconcileNotice = `Verified ${fmtEtb(data.amount)} (${data.email || data.txRef}) and added permanently.`;
                    if (msg) {
                        msg.textContent = lastReconcileNotice;
                        msg.className = 'oa-reconcile-msg is-ok';
                    }
                    if (input) input.value = '';
                    await loadOwnerAnalytics(true);
                } catch (err) {
                    if (msg) { msg.textContent = 'Network error while checking BirrGate.'; msg.className = 'oa-reconcile-msg is-err'; }
                } finally {
                    if (btn) { btn.disabled = false; btn.textContent = 'Verify Receipt'; }
                }
            });
        }

        renderCharts(report);
    }

    async function loadOwnerAnalytics(force = false) {
        const root = document.getElementById('platformAnalyticsBody');
        if (!root) return;
        if (loading) return;

        if (!isOwnerActive()) {
            root.innerHTML = '<div class="oa-error-box">This area is restricted to the TradeVault owner account.</div>';
            return;
        }

        loading = true;
        setActiveRangeButtons();
        if (!lastReport) {
            root.innerHTML = (window.tvSkeleton && typeof window.tvSkeleton.html === 'function')
                ? window.tvSkeleton.html('platform')
                : '<div class="oa-loading-box">Loading TradeVault platform telemetry…</div>';
        }

        try {
            const token = await getAuthToken();
            if (!token) {
                root.innerHTML = '<div class="oa-error-box">Sign in with the owner account to load analytics.</div>';
                return;
            }
            const qs = `range=${encodeURIComponent(currentRange)}${force ? '&force=1' : ''}`;
            const resp = await fetch(resolveApiEndpoint(`/api/admin/analytics?${qs}`), {
                method: 'GET',
                headers: {
                    Authorization: 'Bearer ' + token,
                    Accept: 'application/json'
                }
            });
            const data = await resp.json().catch(() => null);
            if (!resp.ok || !data || !data.ok) {
                root.innerHTML = `<div class="oa-error-box">${esc((data && data.error) || 'Could not load analytics.')}</div>`;
                return;
            }
            renderReport(data);
        } catch (err) {
            root.innerHTML = '<div class="oa-error-box">Unable to reach the analytics server right now.</div>';
        } finally {
            loading = false;
        }
    }

    function exportAnalyticsCsv() {
        if (!lastReport) return;
        const rows = [['Type', 'Date/Time', 'User', 'Cycle/Event', 'Amount_ETB', 'Reference']];
        for (const p of (lastReport.recentPayments || [])) {
            rows.push([
                p.isAccessCode ? 'access_code' : 'payment',
                new Date(p.paidAt || 0).toISOString(),
                p.email || p.userId || '',
                p.billingCycle || '',
                String(p.amount || 0),
                p.txRef || ''
            ]);
        }
        for (const u of (lastReport.recentUsers || [])) {
            rows.push([
                'user',
                u.lastActiveAt ? new Date(u.lastActiveAt).toISOString() : '',
                u.email || u.userId || '',
                `plan:${u.plan || 'free'}|trades:${u.tradesCount || 0}`,
                String(u.totalPaidEtb || 0),
                u.lastSection || ''
            ]);
        }
        const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `tradevault-analytics-${currentRange}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function bindUi() {
        const rangeWrap = document.getElementById('platformRangeFilter');
        if (rangeWrap && !rangeWrap.__bound) {
            rangeWrap.__bound = true;
            rangeWrap.addEventListener('click', (e) => {
                const btn = e.target.closest('.filter-btn');
                if (!btn || !btn.dataset.range) return;
                currentRange = btn.dataset.range;
                setActiveRangeButtons();
                loadOwnerAnalytics();
            });
        }
        const refreshBtn = document.getElementById('platformRefreshBtn');
        if (refreshBtn && !refreshBtn.__bound) {
            refreshBtn.__bound = true;
            refreshBtn.addEventListener('click', () => {
                lastReconcileNotice = '';
                loadOwnerAnalytics(true);
            });
        }
        const exportBtn = document.getElementById('platformExportBtn');
        if (exportBtn && !exportBtn.__bound) {
            exportBtn.__bound = true;
            exportBtn.addEventListener('click', exportAnalyticsCsv);
        }
        window.addEventListener('tv-theme-changed', () => {
            if (lastReport) renderCharts(lastReport);
        });
    }

    window.tvOwnerAnalytics = {
        load: () => {
            bindUi();
            return loadOwnerAnalytics();
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindUi);
    } else {
        bindUi();
    }
})();
