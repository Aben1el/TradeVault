// ============ TradeVault Polish Pack ============
(function () {
    const st = document.createElement('style');
    st.textContent = `
        ::selection { background: rgba(217, 224, 231, 0.25); }
        /* ONE modal visible — forever */
        .modal-overlay { flex-direction: column !important; }
        .modal-overlay > .modal:not(:last-child) { display: none !important; }
        @keyframes tvFade { from { opacity: 0; } to { opacity: 1; } }
        .tv-confetti { position: fixed; top: -14px; z-index: 650; width: 8px; height: 14px; border-radius: 2px;
            pointer-events: none; animation: tvFall linear forwards; }
        @keyframes tvFall { to { transform: translateY(110vh) rotate(720deg); opacity: .9; } }
        .tv-scroll-pending {
            opacity: 0 !important;
            transform: translate3d(var(--tv-scroll-dx, 0px), 44px, 0) scale(0.94) !important;
            animation: none !important;
            will-change: transform, opacity;
        }
        .chart-container.tv-scroll-pending {
            transform: translate3d(var(--tv-scroll-dx, 0px), 32px, 0) !important;
        }
        .tv-scroll-in {
            opacity: 1 !important;
            transform: translate3d(0, 0, 0) scale(1) !important;
            transition: opacity 0.36s ease-out, transform 0.56s cubic-bezier(0.16, 1, 0.3, 1) !important;
            transition-delay: var(--tv-scroll-delay, 0ms) !important;
        }
        .chart-container.tv-scroll-in {
            transform: translate3d(0, 0, 0) !important;
        }
        @media (prefers-reduced-motion: reduce) {
            .tv-confetti { display: none; }
            .tv-scroll-pending, .tv-scroll-in {
                opacity: 1 !important;
                filter: none !important;
                transform: none !important;
                transition: none !important;
            }
        }
    `;
    document.head.appendChild(st);

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ---- 0. ONE modal at a time (guards EVERY opener) ----
    const busy = () => {
        const o = document.getElementById('modalOverlay');
        return o && (o.classList.contains('active') || o.children.length > 0);
    };
    function guard(obj, fn) {
        if (!obj || obj['__tv_' + fn]) return;
        obj['__tv_' + fn] = true;
        const orig = obj[fn].bind(obj);
        obj[fn] = function (...a) { if (busy()) return; return orig(...a); };
    }
    function guardAll() {
        if (typeof trades !== 'undefined') { guard(trades, 'showTradeDetail'); guard(trades, 'showTradeModal'); }
        if (typeof strategies !== 'undefined') guard(strategies, 'showStrategyModal');
        if (typeof goals !== 'undefined') guard(goals, 'showGoalModal');
    }

    // ---- 1. scroll progress handled site-wide by scroll-fx.js ----

    // ---- 2. feature card 3D tilt ----
    document.querySelectorAll('.feature-card').forEach(card => {
        card.addEventListener('mousemove', (e) => {
            if (reduced) return;
            const r = card.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width - 0.5;
            const y = (e.clientY - r.top) / r.height - 0.5;
            card.style.transform = `translateY(-6px) rotateX(${-y * 6}deg) rotateY(${x * 6}deg)`;
        });
        card.addEventListener('mouseleave', () => { card.style.transform = ''; });
    });

    // ---- 3. count-up numbers ----
    function animateValue(el) {
        const raw = el.textContent.trim();
        const m = raw.match(/^([^0-9-]*)(-?\d[\d,]*(?:\.\d+)?)(.*)$/);
        if (!m) return;
        const num = parseFloat(m[2].replace(/,/g, ''));
        if (isNaN(num)) return;
        const decimals = (m[2].split('.')[1] || '').length;
        const start = performance.now(), dur = 700;
        (function frame(t) {
            const p = Math.min(1, (t - start) / dur);
            const eased = 1 - Math.pow(1 - p, 3);
            el.textContent = m[1] + (num * eased).toFixed(decimals) + m[3];
            if (p < 1) requestAnimationFrame(frame); else el.textContent = raw;
        })(start);
    }
    function runCountUps() {
        if (reduced) return;
        document.querySelectorAll('.stat-value, .today-value, .pstat-value, .f-value').forEach(el => {
            if (el.dataset.tvCounted) return;
            el.dataset.tvCounted = '1';
            animateValue(el);
        });
    }

    // ---- 4. confetti on funded target hit ----
    function confetti() {
        if (reduced || sessionStorage.getItem('tv_confetti')) return;
        sessionStorage.setItem('tv_confetti', '1');
        const colors = ['#D9E0E7', '#AEB6BF', '#2ebd85', '#f59e0b', '#e5536b', '#ffffff'];
        for (let i = 0; i < 26; i++) {
            const c = document.createElement('div');
            c.className = 'tv-confetti';
            c.style.left = Math.random() * 100 + 'vw';
            c.style.background = colors[i % colors.length];
            c.style.animationDuration = (1.2 + Math.random() * 1.4) + 's';
            c.style.animationDelay = (Math.random() * 0.3) + 's';
            document.body.appendChild(c);
            setTimeout(() => c.remove(), 3200);
        }
    }

    // ---- 5. chill scroll reveal (in-app cards below the fold) ----
    const SCROLL_SEL = [
        '#mainContent .section.active .today-card',
        '#mainContent .section.active .stat-card',
        '#mainContent .section.active .quote-card',
        '#mainContent .section.active .chart-container',
        '#mainContent .section.active .tv-cal',
        '#mainContent .section.active .week-card',
        '#mainContent .section.active .score-card',
        '#mainContent .section.active .funded-card',
        '#mainContent .section.active .journal-plan-card',
        '#mainContent .section.active .trade-card',
        '#mainContent .section.active .strategy-card',
        '#mainContent .section.active .calculator-card',
        '#mainContent .section.active .goal-card',
        '#mainContent .section.active .settings-card',
        '#mainContent .section.active .review-form-card',
        '#mainContent .section.active .review-item',
        '#mainContent .section.active .insights-container',
        '#mainContent .section.active .emotion-stats',
        '#mainContent .section.active .table-container',
        '#mainContent .section.active .onb-card',
        '#mainContent .section.active .news-stat-card',
        '#mainContent .section.active .news-day-group'
    ].join(',');

    let scrollObs = null;
    function applyGridSlideOffset(el, idx) {
        const parent = el.parentElement;
        if (!parent) return;
        const isTwoCol = parent.classList.contains('analytics-grid')
            || parent.classList.contains('dash-two-col')
            || parent.classList.contains('analytics-full-grid');
        if (isTwoCol && !el.classList.contains('large') && window.innerWidth > 900) {
            el.style.setProperty('--tv-scroll-dx', (idx % 2 === 0 ? -28 : 28) + 'px');
        } else {
            el.style.removeProperty('--tv-scroll-dx');
        }
    }

    function revealEl(el) {
        if (!el || el.dataset.tvRevealing) return;
        el.dataset.tvRevealing = '1';
        el.dataset.tvScrolled = '1';
        if (scrollObs) scrollObs.unobserve(el);
        void el.offsetWidth;
        el.classList.remove('tv-scroll-pending');
        el.classList.add('tv-scroll-in');
        const finish = () => {
            delete el.dataset.tvRevealing;
            el.classList.remove('tv-scroll-in');
            el.style.removeProperty('--tv-scroll-delay');
            el.style.removeProperty('--tv-scroll-dx');
            if (window.Chart && typeof Chart.getChart === 'function') {
                el.querySelectorAll('canvas').forEach(cv => {
                    const ch = Chart.getChart(cv);
                    if (ch && typeof ch.resize === 'function') ch.resize();
                });
            }
        };
        el.addEventListener('transitionend', (e) => {
            if (e.target === el && e.propertyName === 'transform') finish();
        }, { once: true });
        setTimeout(finish, 680);
    }

    function restageBelowFold(el) {
        if (!el || el.dataset.tvRevealing || el.classList.contains('tv-scroll-pending')) return;
        if (!el.dataset.tvScrolled || el.dataset.tvFoldInit === '1') return;
        if (el.contains(document.activeElement)) return;
        const colIdx = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
        const modIdx = Math.max(0, colIdx) % 3;
        if (modIdx > 0) el.style.setProperty('--tv-scroll-delay', `${modIdx * 45}ms`);
        applyGridSlideOffset(el, Math.max(0, colIdx));
        delete el.dataset.tvScrolled;
        el.classList.remove('tv-scroll-in');
        el.classList.add('tv-scroll-pending');
        if (scrollObs) scrollObs.observe(el);
    }

    function checkPendingInView() {
        const doc = document.documentElement;
        const vh = window.innerHeight || 900;
        const scrollY = window.scrollY || doc.scrollTop || 0;
        const atBottom = scrollY + vh >= doc.scrollHeight - 48;
        const triggerY = atBottom ? vh : vh * 0.96;
        const resetY = vh * 1.18;
        document.querySelectorAll('.tv-scroll-pending').forEach(el => {
            if (el.offsetParent === null) return;
            const r = el.getBoundingClientRect();
            if (r.top <= triggerY) revealEl(el);
        });
        if (!atBottom) {
            document.querySelectorAll(SCROLL_SEL).forEach(el => {
                if (el.offsetParent === null || el.classList.contains('tv-scroll-pending')) return;
                const r = el.getBoundingClientRect();
                if ((r.width > 0 || r.height > 0) && r.top > resetY) restageBelowFold(el);
            });
        }
    }

    if (!reduced && 'IntersectionObserver' in window) {
        scrollObs = new IntersectionObserver((entries) => {
            const doc = document.documentElement;
            const vh = window.innerHeight || 900;
            const scrollY = window.scrollY || doc.scrollTop || 0;
            const triggerY = (scrollY + vh >= doc.scrollHeight - 48) ? vh : vh * 0.96;
            entries.forEach(entry => {
                if (entry.isIntersecting || entry.boundingClientRect.top <= triggerY) {
                    revealEl(entry.target);
                }
            });
        }, { threshold: 0.01, rootMargin: '0px 0px -2% 0px' });

        let scrollTick = 0;
        let settleTimer = null;
        const onViewportMove = () => {
            if (!scrollTick) {
                scrollTick = requestAnimationFrame(() => {
                    scrollTick = 0;
                    checkPendingInView();
                });
            }
            if (settleTimer) clearTimeout(settleTimer);
            settleTimer = setTimeout(checkPendingInView, 100);
        };
        window.addEventListener('scroll', onViewportMove, { passive: true });
        window.addEventListener('resize', onViewportMove, { passive: true });
    }

    function scanScrollables() {
        if (reduced || !scrollObs) return;
        const mc = document.getElementById('mainContent');
        if (!mc || getComputedStyle(mc).display === 'none') return;
        const cutoff = (window.innerHeight || 900) * 0.92;
        document.querySelectorAll(SCROLL_SEL).forEach(el => {
            if (el.dataset.tvScrolled || el.classList.contains('tv-scroll-pending') || el.offsetParent === null) return;
            const r = el.getBoundingClientRect();
            if (r.height === 0 && r.width === 0) return;
            if (r.top <= cutoff) {
                el.dataset.tvScrolled = '1';
                el.dataset.tvFoldInit = '1';
                return;
            }
            const colIdx = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
            const modIdx = Math.max(0, colIdx) % 3;
            if (modIdx > 0) el.style.setProperty('--tv-scroll-delay', `${modIdx * 45}ms`);
            applyGridSlideOffset(el, Math.max(0, colIdx));
            el.classList.add('tv-scroll-pending');
            scrollObs.observe(el);
        });
        checkPendingInView();
    }

    // ---- hook into dashboard renders & section navigation ----
    function hookDash() {
        if (typeof dashboard !== 'undefined' && !dashboard.__polishHooked) {
            dashboard.__polishHooked = true;
            const orig = dashboard.loadDashboard.bind(dashboard);
            dashboard.loadDashboard = async function () {
                const r = await orig();
                runCountUps();
                scanScrollables();
                if (document.querySelector('.funded-alert.success')) confetti();
                return r;
            };
            if (typeof dashboard.loadAnalytics === 'function') {
                const origAna = dashboard.loadAnalytics.bind(dashboard);
                dashboard.loadAnalytics = async function () {
                    const r = await origAna();
                    scanScrollables();
                    return r;
                };
            }
        }
        if (typeof app !== 'undefined' && typeof app.navigateTo === 'function' && !app.__polishNavHooked) {
            app.__polishNavHooked = true;
            const origNav = app.navigateTo.bind(app);
            app.navigateTo = function (...args) {
                const r = origNav(...args);
                requestAnimationFrame(scanScrollables);
                return r;
            };
        }
    }
    function boot() { guardAll(); hookDash(); runCountUps(); scanScrollables(); }
    if (document.readyState === 'complete') boot();
    else addEventListener('load', boot);

    // catch late-rendered profile stats & async injected cards
    let queued = false;
    new MutationObserver((muts) => {
        const relevant = muts.some(m => {
            if (m.type === 'childList') return true;
            const t = m.target;
            return t && (t.id === 'mainContent' || (t.classList && t.classList.contains('section')));
        });
        if (!relevant || queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; runCountUps(); scanScrollables(); });
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
})();
