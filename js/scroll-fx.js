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
        document.querySelectorAll('.profile-card, .pstat, .badge-grid-wrap, .edit-card, .auth-card').forEach((el, idx) => {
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

    function boot() {
        ensureProgressBar();
        bindCardSpotlights();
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
