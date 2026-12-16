// ============ TradeVault Site-Wide Scroll Choreography & Home Motion ============
(function () {
    if (window.__tvScrollFxLoaded) return;
    window.__tvScrollFxLoaded = true;

    const reducedMotion = () =>
        typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ---- 1. Top Scroll Progress Hairline (site-wide) ----
    let progressBar = null;
    function ensureProgressBar() {
        if (progressBar || reducedMotion()) return;
        progressBar = document.createElement('div');
        progressBar.className = 'tv-progress-line';
        progressBar.setAttribute('aria-hidden', 'true');
        if (document.body) document.body.appendChild(progressBar);
    }

    function updateProgress() {
        if (!progressBar) return;
        const doc = document.documentElement;
        const max = Math.max(0, doc.scrollHeight - window.innerHeight);
        if (max <= 40) {
            progressBar.style.opacity = '0';
            progressBar.style.transform = 'scaleX(0)';
            return;
        }
        const y = window.scrollY || doc.scrollTop || 0;
        const ratio = Math.min(1, Math.max(0, y / max));
        progressBar.style.opacity = y > 4 ? '1' : '0';
        progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }

    // ---- 2. Scroll-Linked Parallax & Navbar Depth (Home + App Shell) ----
    let tickPending = false;
    function applyScrollParallax() {
        tickPending = false;
        updateProgress();

        const doc = document.documentElement;
        const y = window.scrollY || doc.scrollTop || 0;

        const topNav = document.querySelector('.tv-top-nav');
        if (topNav) topNav.classList.toggle('is-scrolled', y > 24);

        const landing = document.getElementById('landing-page');
        const landingVisible = landing && !document.body.classList.contains('tv-app-active') && landing.style.display !== 'none';
        if (!landingVisible) return;

        const nav = landing.querySelector('.landing-navbar');
        if (nav) nav.classList.toggle('is-scrolled', y > 36);

        const cue = document.getElementById('heroScrollCue');
        if (cue) cue.classList.toggle('is-hidden', y > 60);

        if (reducedMotion()) return;

        const hero = landing.querySelector('.hero-container');
        if (hero) {
            const heroH = Math.max(480, hero.offsetHeight || window.innerHeight);
            const p = Math.min(1, Math.max(0, y / (heroH * 0.72)));
            hero.style.setProperty('--tv-hero-p', p.toFixed(4));
        }

        const divider = landing.querySelector('.cinematic-divider');
        if (divider) {
            const rect = divider.getBoundingClientRect();
            const vh = window.innerHeight || 900;
            if (rect.bottom >= -120 && rect.top <= vh + 120) {
                const total = vh + rect.height;
                const raw = total > 0 ? (vh - rect.top) / total : 0.5;
                const clamped = Math.min(1, Math.max(0, raw));
                const centerPeak = Math.max(0, 1 - Math.abs(clamped - 0.5) * 2);
                divider.style.setProperty('--tv-div-p', clamped.toFixed(4));
                divider.style.setProperty('--tv-div-c', centerPeak.toFixed(4));
            }
        }
    }

    function onScroll() {
        if (tickPending) return;
        tickPending = true;
        requestAnimationFrame(applyScrollParallax);
    }

    // ---- 3. Animated Stat Strip Counters (Home Page) ----
    function animateStatCounters(strip) {
        if (!strip || strip.dataset.tvCounted) return;
        strip.dataset.tvCounted = '1';
        const nums = strip.querySelectorAll('strong');
        if (reducedMotion()) return;
        nums.forEach((el, idx) => {
            if (!el.dataset.tvTargetText) {
                el.dataset.tvTargetText = (el.textContent || '').trim();
            }
            const raw = el.dataset.tvTargetText;
            const m = raw.match(/^([^0-9]*)(\d+(?:\.\d+)?)(.*)$/);
            if (!m) return;
            const target = parseFloat(m[2]);
            if (!Number.isFinite(target) || target <= 0) return;
            const prefix = m[1];
            const suffix = m[3];
            const dur = 1050 + idx * 120;
            const start = performance.now();
            el.textContent = `${prefix}0${suffix}`;
            const step = (now) => {
                if (!strip.classList.contains('revealed')) {
                    el.textContent = raw;
                    return;
                }
                const p = Math.min(1, (now - start) / dur);
                const eased = 1 - Math.pow(1 - p, 3);
                const cur = Math.round(target * eased);
                el.textContent = `${prefix}${cur}${suffix}`;
                if (p < 1) requestAnimationFrame(step);
                else el.textContent = raw;
            };
            requestAnimationFrame(step);
        });
    }

    function resetStatCounters(strip) {
        if (!strip) return;
        delete strip.dataset.tvCounted;
        strip.querySelectorAll('strong').forEach((el) => {
            if (el.dataset.tvTargetText) el.textContent = el.dataset.tvTargetText;
        });
    }

    // ---- 4. Delegated Pointer Spotlight Glow (Site-Wide Glass Cards) ----
    const SPOT_SELECTOR = [
        '.feature-card', '.t-card', '.plan-card2',
        '.today-card:not(.today-card--balance)', '.stat-card',
        '.trade-card', '.strategy-card', '.goal-card',
        '.calculator-card', '.settings-card', '.score-card',
        '.week-card', '.quote-card', '.funded-card', '.plan-card',
        '.profile-card', '.edit-card', '.pstat', '.auth-card',
        '.profile-fallback-card', '.badge-grid-wrap',
        '.journal-plan-card', '.review-form-card', '.review-item',
        '.news-stat-card', '.onb-card'
    ].join(', ');

    let spotQueued = false;
    let spotTarget = null;
    let spotRect = null;
    let spotRectTime = 0;
    let spotX = 0;
    let spotY = 0;

    function flushCardSpotlight() {
        spotQueued = false;
        const card = spotTarget;
        if (!card || !card.isConnected) return;
        const now = performance.now();
        if (!spotRect || (now - spotRectTime) > 250) {
            spotRect = card.getBoundingClientRect();
            spotRectTime = now;
        }
        const r = spotRect;
        if (!r || !r.width || !r.height) return;
        const x = Math.max(0, Math.min(100, ((spotX - r.left) / r.width) * 100));
        const y = Math.max(0, Math.min(100, ((spotY - r.top) / r.height) * 100));
        card.style.setProperty('--mx', `${x.toFixed(1)}%`);
        card.style.setProperty('--my', `${y.toFixed(1)}%`);
    }

    function bindCardSpotlights() {
        if (reducedMotion() || window.__tvSpotDelegated) return;
        window.__tvSpotDelegated = true;
        document.addEventListener('pointermove', (e) => {
            if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
            const target = e.target && e.target.closest ? e.target.closest(SPOT_SELECTOR) : null;
            if (!target) {
                spotTarget = null;
                spotRect = null;
                return;
            }
            if (target !== spotTarget) {
                spotTarget = target;
                spotRect = null;
            }
            spotX = e.clientX;
            spotY = e.clientY;
            if (!spotQueued) {
                spotQueued = true;
                requestAnimationFrame(flushCardSpotlight);
            }
        }, { passive: true });
    }

    // ---- 5. Site-Wide Reveal Observer (.reveal + profile/auth auto-tag) ----
    let revealObs = null;

    function autoTagSubpageReveals() {
        document.querySelectorAll('.profile-card, .badge-grid-wrap, .edit-card, .auth-card').forEach((el, idx) => {
            if (!el.classList.contains('reveal') && !el.classList.contains('revealed')) {
                el.classList.add('reveal');
                el.style.transitionDelay = `${Math.min(idx, 5) * 70}ms`;
            }
        });
    }

    function revealNode(el) {
        if (!el || el.classList.contains('revealed')) return;
        if (!el.dataset.tvDelay) {
            el.dataset.tvDelay = el.style.transitionDelay || getComputedStyle(el).transitionDelay || '0ms';
        }
        el.classList.add('revealed');
        if (el.classList.contains('stats-strip')) animateStatCounters(el);
        if (el._tvDelayTimer) clearTimeout(el._tvDelayTimer);
        el._tvDelayTimer = setTimeout(() => {
            if (el.classList.contains('revealed')) {
                el.style.transitionDelay = '0ms';
            }
        }, 780);
    }

    function resetNodeBelowFold(el) {
        if (!el || !el.classList.contains('revealed')) return;
        if (el.closest('.hero-container')) return;
        if (el._tvDelayTimer) {
            clearTimeout(el._tvDelayTimer);
            el._tvDelayTimer = null;
        }
        if (el.dataset.tvDelay) {
            el.style.transitionDelay = el.dataset.tvDelay;
        }
        el.classList.remove('revealed');
        if (el.classList.contains('stats-strip')) resetStatCounters(el);
    }

    function syncViewportReveals() {
        const doc = document.documentElement;
        const vh = window.innerHeight || 900;
        const scrollY = window.scrollY || doc.scrollTop || 0;
        const atBottom = scrollY + vh >= doc.scrollHeight - 48;
        const triggerY = atBottom ? vh : vh * 0.94;
        const resetY = vh * 1.18;
        const nodes = document.querySelectorAll('.reveal');
        nodes.forEach((el) => {
            if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return;
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) return;
            if (el.closest('.hero-container') || r.top <= triggerY) {
                revealNode(el);
            } else if (r.top > resetY && el.closest('#landing-page')) {
                resetNodeBelowFold(el);
            }
        });
    }

    function refreshReveals() {
        autoTagSubpageReveals();
        const nodes = [...document.querySelectorAll('.reveal')];
        if (!nodes.length) return;

        if (reducedMotion() || !('IntersectionObserver' in window)) {
            nodes.forEach(revealNode);
            return;
        }

        if (!revealObs) {
            revealObs = new IntersectionObserver((entries) => {
                const doc = document.documentElement;
                const vh = window.innerHeight || 900;
                const scrollY = window.scrollY || doc.scrollTop || 0;
                const atBottom = scrollY + vh >= doc.scrollHeight - 48;
                const triggerY = atBottom ? vh : vh * 0.94;
                entries.forEach((entry) => {
                    if (entry.isIntersecting || entry.boundingClientRect.top <= triggerY) {
                        revealNode(entry.target);
                    } else if (entry.boundingClientRect.top > vh * 1.18 && entry.target.closest('#landing-page')) {
                        resetNodeBelowFold(entry.target);
                    }
                });
            }, { threshold: 0.02, rootMargin: '0px 0px -4% 0px' });
        }

        const doc = document.documentElement;
        const vh = window.innerHeight || 900;
        const scrollY = window.scrollY || doc.scrollTop || 0;
        const triggerY = (scrollY + vh >= doc.scrollHeight - 48) ? vh : vh * 0.94;
        nodes.forEach((el) => {
            if (!el.dataset.tvObserved) {
                el.dataset.tvObserved = '1';
                revealObs.observe(el);
            }
            const style = getComputedStyle(el);
            if (style.display === 'none') return;
            const rect = el.getBoundingClientRect();
            if ((rect.width > 0 || rect.height > 0) && (el.closest('.hero-container') || rect.top <= triggerY)) {
                revealNode(el);
            }
        });
        applyScrollParallax();
    }

    window.tvRefreshReveals = refreshReveals;

    // ---- 6. Hero Scroll Cue Button ----
    function bindHeroCue() {
        const cue = document.getElementById('heroScrollCue');
        if (!cue || cue.dataset.tvBound) return;
        cue.dataset.tvBound = '1';
        cue.addEventListener('click', () => {
            const target = document.querySelector('.cinematic-divider') || document.getElementById('features-section');
            if (target) target.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
        });
    }

    function bindVideoPause() {
        if (!('IntersectionObserver' in window) || window.__tvVidObs) return;
        const vid = document.querySelector('.cinematic-divider video');
        if (!vid) return;
        window.__tvVidObs = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.target) return;
                if (entry.isIntersecting && !document.body.classList.contains('tv-app-active')) {
                    if (entry.target.paused) entry.target.play().catch(() => {});
                } else {
                    if (!entry.target.paused) entry.target.pause();
                }
            });
        }, { threshold: 0.05 });
        window.__tvVidObs.observe(vid);
    }

    // ---- 7. Cursor-Responsive Volumetric Light Rays (Landing, Auth & Profile) ----
    const RAY_DEFAULT_TARGET = { rot: 0, shiftX: 0, shiftY: 0, boost: 0.35 };
    let rayCurrent = { ...RAY_DEFAULT_TARGET };
    let rayTarget = { ...RAY_DEFAULT_TARGET };
    let rayRaf = 0;

    function clampNum(n, min, max) {
        return n < min ? min : (n > max ? max : n);
    }

    function computeRayTargetFallback(x, y, vw, vh) {
        const w = Math.max(320, vw || 1440);
        const h = Math.max(320, vh || 900);
        const u = clampNum(x / w, 0, 1);
        const v = clampNum(y / h, 0, 1);
        const nx = (u - 0.5) * 2;
        const ny = (v - 0.5) * 2;
        const angle = Math.atan2(Math.max(0.05, v + 0.04), Math.max(0.05, u + 0.04));
        const rawDeg = ((angle - Math.PI / 4) / (Math.PI / 4)) * 11.5 + (ny - nx) * 2.5;
        const diagDist = Math.hypot(u - 0.35, v - 0.35);
        return {
            rot: clampNum(rawDeg, -14, 14),
            shiftX: clampNum(nx * 26 + 8, -34, 44),
            shiftY: clampNum(ny * 20 + 6, -26, 36),
            boost: clampNum(0.32 + (1 - clampNum(diagDist / 0.95, 0, 1)) * 0.68, 0, 1)
        };
    }

    function applyRayVars(state) {
        const containers = document.querySelectorAll('.ambient-rays');
        if (!containers.length) return;
        const rotVal = `${state.rot.toFixed(2)}deg`;
        const sxVal = `${state.shiftX.toFixed(1)}px`;
        const syVal = `${state.shiftY.toFixed(1)}px`;
        const boostVal = state.boost.toFixed(3);
        containers.forEach((el) => {
            el.style.setProperty('--ray-rot', rotVal);
            el.style.setProperty('--ray-sx', sxVal);
            el.style.setProperty('--ray-sy', syVal);
            el.style.setProperty('--ray-boost', boostVal);
        });
    }

    function tickRayPointer() {
        rayRaf = 0;
        if (reducedMotion() || document.body.classList.contains('tv-app-active')) return;
        const ml = window.tvMotionLogic;
        let settled = false;
        if (ml && typeof ml.stepRayPointerState === 'function') {
            const res = ml.stepRayPointerState(rayCurrent, rayTarget, 0.14);
            rayCurrent = res.next;
            settled = res.settled;
        } else {
            const a = 0.14;
            rayCurrent = {
                rot: rayCurrent.rot + (rayTarget.rot - rayCurrent.rot) * a,
                shiftX: rayCurrent.shiftX + (rayTarget.shiftX - rayCurrent.shiftX) * a,
                shiftY: rayCurrent.shiftY + (rayTarget.shiftY - rayCurrent.shiftY) * a,
                boost: rayCurrent.boost + (rayTarget.boost - rayCurrent.boost) * a
            };
            settled =
                Math.abs(rayTarget.rot - rayCurrent.rot) < 0.03 &&
                Math.abs(rayTarget.shiftX - rayCurrent.shiftX) < 0.08 &&
                Math.abs(rayTarget.shiftY - rayCurrent.shiftY) < 0.08 &&
                Math.abs(rayTarget.boost - rayCurrent.boost) < 0.005;
            if (settled) rayCurrent = { ...rayTarget };
        }
        applyRayVars(rayCurrent);
        if (!settled) rayRaf = requestAnimationFrame(tickRayPointer);
    }

    function scheduleRayTick() {
        if (!rayRaf && !reducedMotion()) rayRaf = requestAnimationFrame(tickRayPointer);
    }

    function bindRayPointer() {
        if (reducedMotion() || window.__tvRayPointerBound) return;
        if (!document.querySelector('.ambient-rays')) return;
        window.__tvRayPointerBound = true;

        document.addEventListener('pointermove', (e) => {
            if (document.body.classList.contains('tv-app-active')) return;
            if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
            const ml = window.tvMotionLogic;
            const vw = window.innerWidth || 1440;
            const vh = window.innerHeight || 900;
            rayTarget = (ml && typeof ml.computeRayPointerTarget === 'function')
                ? ml.computeRayPointerTarget(e.clientX, e.clientY, vw, vh)
                : computeRayTargetFallback(e.clientX, e.clientY, vw, vh);
            scheduleRayTick();
        }, { passive: true });

        const relax = () => {
            rayTarget = { ...RAY_DEFAULT_TARGET };
            scheduleRayTick();
        };
        document.addEventListener('pointerleave', relax, { passive: true });
        window.addEventListener('blur', relax, { passive: true });
    }

    function boot() {
        ensureProgressBar();
        bindCardSpotlights();
        bindRayPointer();
        bindHeroCue();
        bindVideoPause();
        refreshReveals();
        applyScrollParallax();
    }

    let scrollSettleTimer = null;
    window.addEventListener('scroll', () => {
        spotRect = null;
        onScroll();
        if (scrollSettleTimer) clearTimeout(scrollSettleTimer);
        scrollSettleTimer = setTimeout(syncViewportReveals, 180);
    }, { passive: true });

    window.addEventListener('resize', () => {
        spotRect = null;
        onScroll();
        refreshReveals();
    }, { passive: true });
    window.addEventListener('tv-loader-done', () => setTimeout(boot, 20));

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
