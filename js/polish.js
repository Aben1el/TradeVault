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
            transition: opacity 0.38s ease-out, transform 0.58s cubic-bezier(0.16, 1, 0.3, 1) !important;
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

    // ---- 1. metric count-up animation + gauges & progress bars ----
    const COUNT_SEL = [
        '.stat-value',
        '.today-value',
        '.m-value',
        '.pstat-value',
        '.f-value',
        '.f-num',
        '.week-item b',
        '.score-gauge .num b',
        '.sbar small span:last-child',
        '.band-value',
        '.news-stat-val',
        '.goal-pct',
        '.strategy-stat-value'
    ].join(', ');

    const METER_SEL = '.score-arc[data-target], .sbar .fill[data-target], .f-fill[data-target], .progress-fill[data-target]';

    function fallbackParseMetric(rawInput) {
        const raw = String(rawInput == null ? '' : rawInput).trim();
        if (!raw) return null;
        let sign = '';
        let body = raw;
        if (body[0] === '-' || body[0] === '+') {
            sign = body[0];
            body = body.slice(1).trimStart();
        }
        const m = body.match(/^([^0-9.,+-]*)(\d[\d,]*(?:\.\d+)?)([^0-9]*)$/);
        if (!m || m[1].length > 6) return null;
        const target = parseFloat(m[2].replace(/,/g, ''));
        if (!Number.isFinite(target)) return null;
        return {
            raw,
            sign,
            prefix: m[1],
            target,
            decimals: (m[2].split('.')[1] || '').length,
            useCommas: m[2].includes(','),
            suffix: m[3]
        };
    }

    function parseMetric(raw) {
        if (window.tvPolishLogic && typeof window.tvPolishLogic.parseFormattedMetric === 'function') {
            return window.tvPolishLogic.parseFormattedMetric(raw);
        }
        return fallbackParseMetric(raw);
    }

    function formatMetric(parsed, progress) {
        if (window.tvPolishLogic && typeof window.tvPolishLogic.formatInterpolatedMetric === 'function') {
            return window.tvPolishLogic.formatInterpolatedMetric(parsed, progress);
        }
        const p = Math.max(0, Math.min(1, progress));
        if (p >= 1) return parsed.raw;
        const cur = (parsed.target * p).toFixed(parsed.decimals);
        const formatted = parsed.useCommas ? cur.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : cur;
        return (parsed.sign && p > 0 ? parsed.sign : '') + parsed.prefix + formatted + parsed.suffix;
    }

    function isMainVisible() {
        const mc = document.getElementById('mainContent');
        if (!mc) return true;
        return mc.style.display === 'block' || getComputedStyle(mc).display !== 'none';
    }

    function canCountEl(el) {
        if (!el || el.children.length > 0) return false;
        const mc = document.getElementById('mainContent');
        if (mc && mc.contains(el) && !isMainVisible()) return false;
        if (el.offsetParent === null) return false;
        if (el.closest('.tv-scroll-pending')) return false;
        return true;
    }

    function canAnimateMeter(el) {
        if (!el) return false;
        const mc = document.getElementById('mainContent');
        if (mc && mc.contains(el) && !isMainVisible()) return false;
        if (el.closest('.tv-scroll-pending')) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 || rect.height > 0;
    }

    let countObs = null;
    let meterObs = null;

    function animateValue(el, precomputedRaw) {
        const raw = (precomputedRaw !== undefined ? precomputedRaw : el.textContent).trim();
        if (!raw) return;
        const parsed = parseMetric(raw);
        if (!parsed) {
            el.dataset.tvCounted = '1';
            delete el.dataset.tvCountTarget;
            return;
        }
        if (el._tvCountingTo === raw) return;
        if (el._tvCountRaf) {
            cancelAnimationFrame(el._tvCountRaf);
            el._tvCountRaf = 0;
        }
        delete el.dataset.tvCountWaiting;
        el.dataset.tvCounted = '1';
        el.dataset.tvCountTarget = raw;
        el._tvCountingTo = raw;

        if (parsed.target === 0) {
            el.textContent = parsed.raw;
            delete el._tvCountingTo;
            return;
        }

        const start = performance.now();
        const dur = Math.abs(parsed.target) >= 1000 ? 960 : 800;
        el.textContent = formatMetric(parsed, 0);

        const step = (now) => {
            if (!el.isConnected || el.dataset.tvCountTarget !== raw) {
                el._tvCountRaf = 0;
                delete el._tvCountingTo;
                return;
            }
            const p = Math.min(1, (now - start) / dur);
            const eased = 1 - Math.pow(1 - p, 3);
            el.textContent = formatMetric(parsed, eased);
            if (p < 1) {
                el._tvCountRaf = requestAnimationFrame(step);
            } else {
                el.textContent = parsed.raw;
                el._tvCountRaf = 0;
                delete el._tvCountingTo;
            }
        };
        el._tvCountRaf = requestAnimationFrame(step);
    }

    function applyMeterZero(el) {
        if (!el) return;
        const prevTransition = el.style.transition;
        el.style.transition = 'none';
        if (el.classList.contains('score-arc')) {
            const c = el.dataset.circumference || el.getAttribute('stroke-dasharray') || '326.73';
            el.style.strokeDashoffset = `${c}px`;
        } else {
            el.style.width = '0%';
        }
        void el.getBoundingClientRect().width;
        el.style.transition = prevTransition || '';
    }

    function triggerSingleMeter(el, idx) {
        if (!el || el.dataset.tvMeterDone === '1') return;
        el.dataset.tvMeterDone = '1';
        delete el.dataset.tvMeterWaiting;
        if (meterObs) meterObs.unobserve(el);

        const delayMs = Math.min(240, (idx || 0) * 65);
        if (el.classList.contains('score-arc')) {
            const target = el.dataset.target || '0';
            if (!el.style.strokeDashoffset) applyMeterZero(el);
            else void el.getBoundingClientRect().width;
            el.style.transition = `stroke-dashoffset 1.05s cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`;
            requestAnimationFrame(() => {
                if (!el.isConnected) return;
                el.style.strokeDashoffset = `${target}px`;
            });
        } else {
            const targetW = el.dataset.target || '0%';
            if (!el.style.width || el.style.width === targetW) applyMeterZero(el);
            else void el.getBoundingClientRect().width;
            el.style.transition = `width 0.92s cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`;
            requestAnimationFrame(() => {
                if (!el.isConnected) return;
                el.style.width = targetW;
            });
        }
    }

    function resetMeters(root) {
        const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
        const list = [];
        if (root && typeof root.matches === 'function' && root.matches(METER_SEL)) list.push(root);
        scope.querySelectorAll(METER_SEL).forEach(el => list.push(el));
        list.forEach(el => {
            if (meterObs) meterObs.unobserve(el);
            delete el.dataset.tvMeterDone;
            delete el.dataset.tvMeterWaiting;
            if (!reduced) applyMeterZero(el);
        });
    }

    function animateMeters(root) {
        const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
        const vh = window.innerHeight || 900;
        const list = [];
        if (root && typeof root.matches === 'function' && root.matches(METER_SEL)) list.push(root);
        scope.querySelectorAll(METER_SEL).forEach(el => list.push(el));

        list.forEach((el, idx) => {
            if (reduced) {
                el.dataset.tvMeterDone = '1';
                if (el.classList.contains('score-arc')) {
                    el.style.strokeDashoffset = `${el.dataset.target || 0}px`;
                } else {
                    el.style.width = el.dataset.target || '0%';
                }
                return;
            }
            if (!canAnimateMeter(el)) return;
            if (el.dataset.tvMeterDone === '1' || el.dataset.tvMeterWaiting === '1') return;
            const r = el.getBoundingClientRect();
            if (r.top <= vh * 1.05 && r.bottom >= -40) {
                triggerSingleMeter(el, idx);
            } else if (meterObs) {
                applyMeterZero(el);
                el.dataset.tvMeterWaiting = '1';
                meterObs.observe(el);
            } else {
                triggerSingleMeter(el, idx);
            }
        });
    }

    function resetCountUps(root) {
        const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
        const list = [];
        if (root && typeof root.matches === 'function' && root.matches(COUNT_SEL)) list.push(root);
        scope.querySelectorAll(COUNT_SEL).forEach(el => list.push(el));
        list.forEach(el => {
            if (el._tvCountRaf) {
                cancelAnimationFrame(el._tvCountRaf);
                el._tvCountRaf = 0;
            }
            if (countObs) countObs.unobserve(el);
            const target = el.dataset.tvCountTarget;
            if (target && el._tvCountingTo) {
                el.textContent = target;
            }
            delete el._tvCountingTo;
            delete el.dataset.tvCounted;
            delete el.dataset.tvCountTarget;
            delete el.dataset.tvCountWaiting;
        });
    }

    function runCountUps(root) {
        if (reduced) return;
        const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
        const vh = window.innerHeight || 900;
        const list = [];
        if (root && typeof root.matches === 'function' && root.matches(COUNT_SEL)) list.push(root);
        scope.querySelectorAll(COUNT_SEL).forEach(el => list.push(el));

        list.forEach(el => {
            if (!canCountEl(el)) return;
            if (el._tvCountingTo || el.dataset.tvCounted === '1') return;
            const raw = (el.textContent || '').trim();
            if (!raw) return;
            if (el.dataset.tvCountWaiting === raw) return;

            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) return;

            if (r.top <= vh * 1.05 && r.bottom >= -40) {
                if (countObs) countObs.unobserve(el);
                animateValue(el, raw);
            } else if (countObs) {
                el.dataset.tvCountWaiting = raw;
                countObs.observe(el);
            } else {
                animateValue(el, raw);
            }
        });
    }

    if (!reduced && 'IntersectionObserver' in window) {
        countObs = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                const el = entry.target;
                if (!entry.isIntersecting && entry.boundingClientRect.top > (window.innerHeight || 900)) return;
                countObs.unobserve(el);
                if (!canCountEl(el)) return;
                const raw = (el.dataset.tvCountWaiting || el.textContent || '').trim();
                delete el.dataset.tvCountWaiting;
                animateValue(el, raw);
            });
        }, { threshold: 0.05 });

        meterObs = new IntersectionObserver((entries) => {
            let order = 0;
            entries.forEach(entry => {
                const el = entry.target;
                if (!entry.isIntersecting && entry.boundingClientRect.top > (window.innerHeight || 900)) return;
                meterObs.unobserve(el);
                if (!canAnimateMeter(el)) return;
                triggerSingleMeter(el, order++);
            });
        }, { threshold: 0.05 });
    }

    window.tvResetCountUps = resetCountUps;
    window.tvRunCountUps = runCountUps;
    window.tvResetMeters = resetMeters;
    window.tvAnimateMeters = animateMeters;

    // ---- 2. confetti on funded target hit ----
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

    // ---- 3. chill scroll reveal (in-app cards below the fold) ----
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

    function applyRevealTransition(el) {
        if (!el || !el.isConnected) return;
        el.classList.remove('tv-scroll-pending');
        el.classList.add('tv-scroll-in');
        runCountUps(el);
        animateMeters(el);
        const finish = () => {
            delete el.dataset.tvRevealing;
            el.classList.remove('tv-scroll-in');
            el.style.removeProperty('--tv-scroll-delay');
            el.style.removeProperty('--tv-scroll-dx');
            el.style.willChange = 'auto';
            requestAnimationFrame(() => el.style.removeProperty('will-change'));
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
        setTimeout(finish, 720);
    }

    function revealEl(el) {
        if (!el || el.dataset.tvRevealing) return;
        el.dataset.tvRevealing = '1';
        el.dataset.tvScrolled = '1';
        if (scrollObs) scrollObs.unobserve(el);

        if (el.dataset.tvJustPending === '1') {
            delete el.dataset.tvJustPending;
            requestAnimationFrame(() => requestAnimationFrame(() => applyRevealTransition(el)));
        } else {
            applyRevealTransition(el);
        }
    }

    function checkPendingInView() {
        const pending = document.querySelectorAll('.tv-scroll-pending');
        if (!pending.length) return;
        const doc = document.documentElement;
        const vh = window.innerHeight || 900;
        const scrollY = window.scrollY || doc.scrollTop || 0;
        const atBottom = scrollY + vh >= doc.scrollHeight - 48;
        const triggerY = atBottom ? vh : vh * 0.96;
        pending.forEach(el => {
            if (el.offsetParent === null) return;
            const r = el.getBoundingClientRect();
            if (r.top <= triggerY) revealEl(el);
        });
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

        let settleTimer = null;
        window.addEventListener('scroll', () => {
            if (settleTimer) clearTimeout(settleTimer);
            settleTimer = setTimeout(checkPendingInView, 140);
        }, { passive: true });
        window.addEventListener('resize', checkPendingInView, { passive: true });
    }

    function scanScrollables() {
        if (reduced || !scrollObs) return;
        if (!isMainVisible()) return;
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
            el.dataset.tvJustPending = '1';
            el.classList.add('tv-scroll-pending');
            requestAnimationFrame(() => { delete el.dataset.tvJustPending; });
            scrollObs.observe(el);
        });
        checkPendingInView();
    }

    // ---- hook into dashboard renders, filters & section navigation ----
    function hookDash() {
        if (typeof dashboard !== 'undefined' && !dashboard.__polishHooked) {
            dashboard.__polishHooked = true;
            const orig = dashboard.loadDashboard.bind(dashboard);
            dashboard.loadDashboard = async function () {
                const dashEl = document.getElementById('dashboard');
                if (dashEl) {
                    resetCountUps(dashEl);
                    resetMeters(dashEl);
                }
                const r = await orig();
                scanScrollables();
                runCountUps(dashEl || document);
                animateMeters(dashEl || document);
                if (document.querySelector('.funded-alert.success')) confetti();
                return r;
            };
            if (typeof dashboard.loadAnalytics === 'function') {
                const origAna = dashboard.loadAnalytics.bind(dashboard);
                dashboard.loadAnalytics = async function () {
                    const anaEl = document.getElementById('analytics');
                    if (anaEl) resetCountUps(anaEl);
                    const r = await origAna();
                    scanScrollables();
                    runCountUps(anaEl || document);
                    return r;
                };
            }
            if (typeof dashboard._refreshMonthly === 'function') {
                const origMonthly = dashboard._refreshMonthly.bind(dashboard);
                dashboard._refreshMonthly = function (...args) {
                    const mg = document.getElementById('monthlyGrid');
                    if (mg) resetCountUps(mg);
                    const r = origMonthly(...args);
                    if (mg) runCountUps(mg);
                    return r;
                };
            }
        }
        if (typeof psychology !== 'undefined' && typeof psychology.loadPsychology === 'function' && !psychology.__polishHooked) {
            psychology.__polishHooked = true;
            const origPsy = psychology.loadPsychology.bind(psychology);
            psychology.loadPsychology = async function (...args) {
                const psyEl = document.getElementById('psychology');
                if (psyEl) resetCountUps(psyEl);
                const r = await origPsy(...args);
                scanScrollables();
                if (psyEl) runCountUps(psyEl);
                return r;
            };
        }
        if (typeof goals !== 'undefined' && typeof goals.loadGoals === 'function' && !goals.__polishHooked) {
            goals.__polishHooked = true;
            const origGoals = goals.loadGoals.bind(goals);
            goals.loadGoals = async function (...args) {
                const goalsEl = document.getElementById('goals');
                if (goalsEl) {
                    resetCountUps(goalsEl);
                    resetMeters(goalsEl);
                }
                const r = await origGoals(...args);
                scanScrollables();
                if (goalsEl) {
                    runCountUps(goalsEl);
                    animateMeters(goalsEl);
                }
                return r;
            };
        }
        if (typeof app !== 'undefined' && typeof app.navigateTo === 'function' && !app.__polishNavHooked) {
            app.__polishNavHooked = true;
            const origNav = app.navigateTo.bind(app);
            app.navigateTo = function (secId, ...rest) {
                const targetSec = typeof secId === 'string' ? document.getElementById(secId) : null;
                if (targetSec) {
                    resetCountUps(targetSec);
                    resetMeters(targetSec);
                }
                const r = origNav(secId, ...rest);
                requestAnimationFrame(() => {
                    scanScrollables();
                    if (targetSec) {
                        runCountUps(targetSec);
                        animateMeters(targetSec);
                    }
                });
                return r;
            };
        }
    }

    function boot() {
        guardAll();
        hookDash();
        scanScrollables();
        if (isMainVisible()) {
            const active = document.querySelector('#mainContent .section.active') || document.getElementById('mainContent');
            if (active) {
                resetCountUps(active);
                resetMeters(active);
                runCountUps(active);
                animateMeters(active);
            }
        } else {
            runCountUps();
            animateMeters();
        }
    }
    if (document.readyState !== 'loading') boot();
    else addEventListener('load', boot);

    // Watch #mainContent visibility transition (Landing -> Journal/Dashboard entry)
    const mc = document.getElementById('mainContent');
    let wasMainVisible = mc ? isMainVisible() : false;
    if (mc) {
        new MutationObserver(() => {
            const visible = isMainVisible();
            if (visible && !wasMainVisible) {
                wasMainVisible = true;
                resetCountUps(mc);
                resetMeters(mc);
                requestAnimationFrame(() => {
                    scanScrollables();
                    runCountUps(mc);
                    animateMeters(mc);
                });
            } else if (!visible && wasMainVisible) {
                wasMainVisible = false;
            }
        }).observe(mc, { attributes: true, attributeFilter: ['style'] });
    }

    // Catch late-rendered stats & async injected cards inside app/profile containers only
    const obsRoot = mc || document.getElementById('profileWrap');
    if (obsRoot) {
        let queued = false;
        new MutationObserver((muts) => {
            const addedElem = muts.some(m =>
                m.addedNodes && Array.from(m.addedNodes).some(n => n.nodeType === 1)
            );
            if (!addedElem || queued) return;
            queued = true;
            requestAnimationFrame(() => {
                queued = false;
                scanScrollables();
                runCountUps(obsRoot);
                animateMeters(obsRoot);
            });
        }).observe(obsRoot, { childList: true, subtree: true });
    }
})();
