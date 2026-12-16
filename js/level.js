// ============ TradeVault Level Up ============
(function () {
    const wait = () => new Promise(r => {
        if (window.tvClient || window.__tvClientResolved) return r();
        const done = () => r();
        window.addEventListener('tv-client-ready', done, { once: true });
        window.addEventListener('tv-client-done', done, { once: true });
        setTimeout(done, 950);
    });
    const sum = a => a.reduce((s, t) => s + (t.profitLoss || 0), 0);

    // Helper: rounded rect path
    function rr(ctx, x, y, w, h, r) {
        const radius = Math.min(r, w / 2, h / 2);
        if (ctx.roundRect) {
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, radius);
            return;
        }
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + w, y, x + w, y + h, radius);
        ctx.arcTo(x + w, y + h, x, y + h, radius);
        ctx.arcTo(x, y + h, x, y, radius);
        ctx.arcTo(x, y, x + w, y, radius);
        ctx.closePath();
    }

    // Helper: crisp top specular highlight line for Liquid Glass surfaces
    function topHighlight(ctx, x, y, w, r, alpha) {
        const inset = Math.max(r, 24);
        const hg = ctx.createLinearGradient(x + inset, y, x + w - inset, y);
        hg.addColorStop(0, 'rgba(255,255,255,0)');
        hg.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
        hg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = hg;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + inset, y + 1.5);
        ctx.lineTo(x + w - inset, y + 1.5);
        ctx.stroke();
    }

    // Helper: clean vector geometric trophy icon (avoids platform emoji mismatches)
    function drawTrophy(ctx, cx, cy, color) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Cup bowl
        ctx.beginPath();
        ctx.moveTo(cx - 10, cy - 11);
        ctx.lineTo(cx + 10, cy - 11);
        ctx.lineTo(cx + 8, cy - 1);
        ctx.arc(cx, cy - 1, 8, 0, Math.PI, false);
        ctx.lineTo(cx - 10, cy - 11);
        ctx.stroke();
        // Handles
        ctx.beginPath();
        ctx.moveTo(cx - 10, cy - 8);
        ctx.arc(cx - 11, cy - 5, 4, -Math.PI / 2, Math.PI / 2, true);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + 10, cy - 8);
        ctx.arc(cx + 11, cy - 5, 4, -Math.PI / 2, Math.PI / 2, false);
        ctx.stroke();
        // Stem & base
        ctx.beginPath();
        ctx.moveTo(cx, cy + 7);
        ctx.lineTo(cx, cy + 13);
        ctx.moveTo(cx - 7, cy + 13);
        ctx.lineTo(cx + 7, cy + 13);
        ctx.stroke();
        ctx.restore();
    }

    function fitFont(ctx, text, weight, startSize, maxWidth, family) {
        let size = startSize;
        while (size > 26) {
            ctx.font = `${weight} ${size}px ${family}`;
            if (ctx.measureText(text).width <= maxWidth) break;
            size -= 3;
        }
        return `${weight} ${size}px ${family}`;
    }

    // ================= 1. ANALYTICS EQUITY CURVE =================
    let eqSeq = 0;
    async function analyticsEquity() {
        const sec = document.getElementById('analytics');
        const grid = sec ? sec.querySelector('.analytics-full-grid') : null;
        if (!sec || !sec.classList.contains('active') || !grid || typeof db === 'undefined' || typeof Chart === 'undefined') return;
        const seq = ++eqSeq;
        const prevCanvas = document.getElementById('eqCanvas');
        if (prevCanvas && typeof Chart.getChart === 'function') {
            const prevChart = Chart.getChart(prevCanvas);
            if (prevChart) prevChart.destroy();
        }
        const old = document.getElementById('eqCard');
        if (old) old.remove();
        const trades = await db.getAllTrades();
        if (seq !== eqSeq || !trades.length || !sec.classList.contains('active')) return;
        const stale = document.getElementById('eqCard');
        if (stale) stale.remove();

        const pal = typeof tvChartPalette === 'function'
            ? tvChartPalette()
            : {
                light: false,
                accent: '#D9E0E7',
                eqTop: 'rgba(217,224,231,0.22)',
                eqBottom: 'rgba(217,224,231,0)',
                text: '#A6AEB6',
                grid: 'rgba(217,224,231,0.06)'
            };

        const parseDate = typeof parseLocalDate === 'function' ? parseLocalDate : (d => new Date(d));
        const sorted = [...trades].sort((a, b) => parseDate(a.entryDate) - parseDate(b.entryDate));
        let run = 0;
        const data = sorted.map(t => run += t.profitLoss || 0);
        const labels = sorted.map(t => formatDate(t.entryDate));
        const allZero = data.every(v => v === 0);
        grid.insertAdjacentHTML('beforeend', '<div class="chart-container large" id="eqCard"><h3>Equity Curve (All Time)</h3><div class="chart-canvas-wrap"><canvas id="eqCanvas"></canvas></div></div>');
        const canvas = document.getElementById('eqCanvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const g = ctx.createLinearGradient(0, 0, 0, 320);
        g.addColorStop(0, pal.eqTop);
        g.addColorStop(1, pal.eqBottom);
        new Chart(ctx, {
            type: 'line',
            data: {
                labels,
                datasets: [{
                    data,
                    borderColor: pal.accent,
                    backgroundColor: g,
                    fill: true,
                    tension: 0.35,
                    pointRadius: data.length <= 2 ? 4 : 0,
                    pointBackgroundColor: pal.accent,
                    borderWidth: 2.5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 580, easing: 'easeOutQuart' },
                plugins: {
                    legend: { display: false },
                    tooltip: { callbacks: { label: c => ' ' + formatCurrency(c.parsed.y) } }
                },
                scales: {
                    x: { grid: { display: false }, ticks: { color: pal.text, maxTicksLimit: 6, font: { size: 10 } } },
                    y: {
                        grid: { color: pal.grid },
                        suggestedMin: allZero ? -10 : undefined,
                        suggestedMax: allZero ? 10 : undefined,
                        ticks: { color: pal.text, callback: v => (v < 0 ? '-$' : '$') + Math.abs(v), font: { size: 10 } }
                    }
                }
            }
        });
    }

    // ================= 2. SHARE PROFILE CARD =================
    async function loadProfileCardTrades() {
        const uid = (typeof tvUid === 'function') ? await tvUid() : null;
        if (uid && window.tvClient) {
            try {
                const { data } = await tvClient.from('trades')
                    .select('*')
                    .eq('user_id', uid)
                    .order('entry_date', { ascending: true });
                if (Array.isArray(data)) {
                    return data.map(r => Object.assign({}, r, {
                        profitLoss: Number(r.profit_loss != null ? r.profit_loss : (r.profitLoss || 0)),
                        entryDate: r.entry_date || r.entryDate || r.created_at
                    }));
                }
            } catch (e) {}
        }
        return typeof db !== 'undefined' ? await db.getAllTrades() : [];
    }

    function renderProfileCardCanvas({ trades, user, fullName, memberSince, currency, ach }) {
        const wins = trades.filter(t => (t.profitLoss || 0) > 0).length;
        const wr = trades.length ? Math.round((wins / trades.length) * 100) : 0;
        const pl = sum(trades);
        const parseDate = typeof parseLocalDate === 'function' ? parseLocalDate : (d => new Date(d));
        const sorted = [...trades].sort((a, b) => parseDate(a.entryDate) - parseDate(b.entryDate));
        let maxStreak = 0, cur = 0;
        sorted.forEach(t => { cur = (t.profitLoss || 0) > 0 ? cur + 1 : 0; maxStreak = Math.max(maxStreak, cur); });

        const cv = document.createElement('canvas');
        cv.width = 1080;
        cv.height = 1080;
        const x = cv.getContext('2d');

        // 1. Deep obsidian backdrop + Moonstone ambient illumination
        const bgGrad = x.createLinearGradient(0, 0, 0, 1080);
        bgGrad.addColorStop(0, '#080A0D');
        bgGrad.addColorStop(0.5, '#0C0F14');
        bgGrad.addColorStop(1, '#090B0E');
        x.fillStyle = bgGrad;
        x.fillRect(0, 0, 1080, 1080);

        const g1 = x.createRadialGradient(170, 150, 0, 170, 150, 780);
        g1.addColorStop(0, 'rgba(217, 224, 231, 0.14)');
        g1.addColorStop(0.5, 'rgba(174, 182, 191, 0.05)');
        g1.addColorStop(1, 'rgba(217, 224, 231, 0)');
        x.fillStyle = g1;
        x.fillRect(0, 0, 1080, 1080);

        const g2 = x.createRadialGradient(900, 920, 0, 900, 920, 680);
        g2.addColorStop(0, 'rgba(107, 115, 125, 0.14)');
        g2.addColorStop(1, 'rgba(107, 115, 125, 0)');
        x.fillStyle = g2;
        x.fillRect(0, 0, 1080, 1080);

        // Diagonal frosted light sweep
        x.save();
        x.translate(320, -120);
        x.rotate(0.42);
        const sweep = x.createLinearGradient(0, 0, 440, 0);
        sweep.addColorStop(0, 'rgba(255, 255, 255, 0)');
        sweep.addColorStop(0.45, 'rgba(255, 255, 255, 0.055)');
        sweep.addColorStop(1, 'rgba(255, 255, 255, 0)');
        x.fillStyle = sweep;
        x.fillRect(-260, -200, 460, 1800);
        x.restore();

        // 2. Outer Liquid Glass frame
        const frameGrad = x.createLinearGradient(32, 32, 1048, 1048);
        frameGrad.addColorStop(0, 'rgba(217, 224, 231, 0.045)');
        frameGrad.addColorStop(0.5, 'rgba(217, 224, 231, 0.018)');
        frameGrad.addColorStop(1, 'rgba(217, 224, 231, 0.035)');
        x.fillStyle = frameGrad;
        rr(x, 32, 32, 1016, 1016, 42);
        x.fill();

        x.strokeStyle = 'rgba(217, 224, 231, 0.20)';
        x.lineWidth = 2;
        rr(x, 32, 32, 1016, 1016, 42);
        x.stroke();
        topHighlight(x, 32, 32, 1016, 42, 0.28);

        // 3. Header: Liquid Glass TrV Emblem + TradeVault Wordmark + Pill
        x.save();
        const badgeGrad = x.createLinearGradient(80, 76, 180, 176);
        badgeGrad.addColorStop(0, '#1A1F26');
        badgeGrad.addColorStop(1, '#101318');
        x.fillStyle = badgeGrad;
        rr(x, 80, 76, 100, 100, 26);
        x.fill();
        x.strokeStyle = 'rgba(217, 224, 231, 0.24)';
        x.lineWidth = 2;
        rr(x, 80, 76, 100, 100, 26);
        x.stroke();
        topHighlight(x, 80, 76, 100, 26, 0.30);

        const tg = x.createLinearGradient(80, 82, 180, 170);
        tg.addColorStop(0, '#FFFFFF');
        tg.addColorStop(0.6, '#D9E0E7');
        tg.addColorStop(1, '#848C95');
        x.fillStyle = tg;
        x.font = '800 40px Syne, Inter, Arial, sans-serif';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText('TrV', 130, 128);
        x.restore();

        x.fillStyle = '#F1F5F9';
        x.font = '700 40px Inter, Arial, sans-serif';
        x.textAlign = 'left';
        x.textBaseline = 'middle';
        x.fillText('TradeVault', 204, 126);

        const pillLabel = memberSince || 'Verified Journal';
        x.font = '500 24px Inter, Arial, sans-serif';
        const pillTextW = x.measureText(pillLabel).width;
        const pillW = Math.min(400, Math.round(pillTextW + 52));
        const pillX = 1000 - pillW;
        x.fillStyle = 'rgba(217, 224, 231, 0.055)';
        rr(x, pillX, 98, pillW, 56, 28);
        x.fill();
        x.strokeStyle = 'rgba(217, 224, 231, 0.16)';
        x.lineWidth = 1.5;
        rr(x, pillX, 98, pillW, 56, 28);
        x.stroke();
        x.fillStyle = '#AEB6BF';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(pillLabel, pillX + pillW / 2, 126);
        x.textAlign = 'left';
        x.textBaseline = 'alphabetic';

        // 4. Hero Identity (@username in Moonstone metallic gradient)
        const handle = '@' + user;
        x.font = fitFont(x, handle, '800', 88, 900, 'Inter, Arial, sans-serif');
        const nameGrad = x.createLinearGradient(80, 240, 80, 345);
        nameGrad.addColorStop(0, '#FFFFFF');
        nameGrad.addColorStop(0.65, '#E2E8EE');
        nameGrad.addColorStop(1, '#9BA5B0');
        x.fillStyle = nameGrad;
        x.fillText(handle, 80, 326);

        const dateLabel = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
        const subtitle = fullName ? `${fullName}  ·  Trader statistics · ${dateLabel}` : `Trader statistics · ${dateLabel}`;
        x.fillStyle = '#8B949E';
        x.font = fitFont(x, subtitle, '500', 30, 910, 'Inter, Arial, sans-serif');
        x.fillText(subtitle, 80, 382);

        // Hairline divider
        const divGrad = x.createLinearGradient(80, 426, 1000, 426);
        divGrad.addColorStop(0, 'rgba(217, 224, 231, 0.22)');
        divGrad.addColorStop(1, 'rgba(217, 224, 231, 0.04)');
        x.strokeStyle = divGrad;
        x.lineWidth = 1.5;
        x.beginPath();
        x.moveTo(80, 426);
        x.lineTo(1000, 426);
        x.stroke();

        // 5. 2x2 Frosted Liquid Glass Metric Tiles
        const wrColor = trades.length ? (wr >= 50 ? '#3FA87A' : '#D9E0E7') : '#AEB6BF';
        const plColor = pl > 0 ? '#3FA87A' : pl < 0 ? '#D66A6A' : '#F1F5F9';
        const tiles = [
            ['TRADES', String(trades.length), '#F1F5F9'],
            ['WIN RATE', wr + '%', wrColor],
            ['TOTAL P&L', formatCurrency(pl, currency), plColor],
            ['BEST STREAK', `${maxStreak} ${maxStreak === 1 ? 'win' : 'wins'}`, '#D9E0E7']
        ];
        const tileW = 446, tileH = 186, gap = 28;
        tiles.forEach((t, i) => {
            const tx = 80 + (i % 2) * (tileW + gap);
            const ty = 464 + Math.floor(i / 2) * (tileH + gap);

            const tileGrad = x.createLinearGradient(tx, ty, tx, ty + tileH);
            tileGrad.addColorStop(0, 'rgba(217, 224, 231, 0.068)');
            tileGrad.addColorStop(1, 'rgba(217, 224, 231, 0.022)');
            x.fillStyle = tileGrad;
            rr(x, tx, ty, tileW, tileH, 26);
            x.fill();

            x.strokeStyle = 'rgba(217, 224, 231, 0.14)';
            x.lineWidth = 1.5;
            rr(x, tx, ty, tileW, tileH, 26);
            x.stroke();
            topHighlight(x, tx, ty, tileW, 26, 0.24);

            x.fillStyle = '#8B949E';
            x.font = '600 24px Inter, Arial, sans-serif';
            x.fillText(t[0], tx + 34, ty + 56);

            x.fillStyle = t[2];
            x.font = fitFont(x, t[1], '800', 60, tileW - 68, 'Inter, Arial, sans-serif');
            x.fillText(t[1], tx + 34, ty + 138);
        });

        // 6. Footer: Frosted Achievement Pill + Brand Tagline
        const achText = `${ach} achievement${ach === 1 ? '' : 's'} unlocked`;
        x.font = '600 26px Inter, Arial, sans-serif';
        const achPillW = Math.min(540, Math.round(x.measureText(achText).width + 116));
        x.fillStyle = 'rgba(217, 224, 231, 0.055)';
        rr(x, 80, 916, achPillW, 72, 36);
        x.fill();
        x.strokeStyle = 'rgba(217, 224, 231, 0.16)';
        x.lineWidth = 1.5;
        rr(x, 80, 916, achPillW, 72, 36);
        x.stroke();
        topHighlight(x, 80, 916, achPillW, 36, 0.18);

        drawTrophy(x, 124, 951, ach > 0 ? '#D9E0E7' : '#8B949E');
        x.fillStyle = '#E6ECF2';
        x.textAlign = 'left';
        x.textBaseline = 'middle';
        x.fillText(achText, 156, 952);

        x.fillStyle = '#6B737D';
        x.font = '500 26px Inter, Arial, sans-serif';
        x.textAlign = 'right';
        x.fillText('Master Your Trading Edge', 1000, 952);
        x.textAlign = 'left';
        x.textBaseline = 'alphabetic';

        return cv;
    }

    window.tvRenderProfileCard = renderProfileCardCanvas;

    function profileShare() {
        const card = document.querySelector('.profile-card');
        if (!card || document.getElementById('shareProfileBtn')) return;
        const b = document.createElement('button');
        b.id = 'shareProfileBtn';
        b.className = 'btn btn-secondary btn-small';
        b.style.marginTop = '1rem';
        b.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="margin-right:.35rem;vertical-align:-2px;"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>Share Profile Card';
        card.appendChild(b);

        b.onclick = async () => {
            await wait();
            const trades = await loadProfileCardTrades();
            const profUsernameEl = document.getElementById('profUsername');
            const sidebarUserEl = document.getElementById('sidebarUserName');
            const user = (window.tvProfile && window.tvProfile.username)
                || (profUsernameEl && profUsernameEl.textContent.replace(/^@/, '').trim())
                || (sidebarUserEl && sidebarUserEl.textContent.trim())
                || 'Trader';
            const fullName = (window.tvProfile && window.tvProfile.full_name)
                || ((document.getElementById('profName') || {}).textContent || '').trim()
                || '';
            const createdAt = window.tvProfile && window.tvProfile.created_at;
            const sinceEl = document.getElementById('profSince');
            const memberSince = createdAt
                ? 'Member since ' + new Date(createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
                : (sinceEl && sinceEl.textContent.trim()) || '';
            const currency = (window.tvProfile && window.tvProfile.preferred_currency) || 'USD';
            let storedAch = 0;
            try { storedAch = JSON.parse(localStorage.getItem('tv_ach') || '[]').length; } catch (e) {}
            const ach = Math.max(storedAch, document.querySelectorAll('.ach.unlocked').length);

            const cv = renderProfileCardCanvas({ trades, user, fullName, memberSince, currency, ach });
            cv.toBlob(bl => {
                if (!bl) return;
                const url = URL.createObjectURL(bl);
                const a = document.createElement('a');
                a.href = url;
                a.download = ('TradeVault-' + user).replace(/[^a-z0-9\-_.$]/gi, '') + '.png';
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                if (typeof showToast !== 'undefined') showToast('Profile card downloaded!');
            });
        };
    }

    // ================= BOOT =================
    function boot() {
        profileShare();
        if (typeof dashboard !== 'undefined' && !dashboard.__lvlHooked) {
            dashboard.__lvlHooked = true;
            if (dashboard.loadAnalytics) {
                const oa = dashboard.loadAnalytics.bind(dashboard);
                dashboard.loadAnalytics = async function () { const r = await oa(); analyticsEquity(); return r; };
            }
        }
    }
    window.addEventListener('tv-scope-changed', () => {
        const eq = document.getElementById('eqCard');
        if (eq) eq.remove();
        analyticsEquity();
    });
    if (document.readyState !== 'loading') boot();
    else window.addEventListener('DOMContentLoaded', boot);
})();
