// ============ TradeVault Landing Showcase, Silky Eased Nav Scroll, Active Spy, Parallax & FAQ ============
(function () {
    if (window.__tvLandingShowcaseLoaded) return;
    window.__tvLandingShowcaseLoaded = true;

    let activeScrollRaf = 0;

    function cancelActiveScroll() {
        if (activeScrollRaf) {
            cancelAnimationFrame(activeScrollRaf);
            activeScrollRaf = 0;
        }
    }

    // Silky cubic-eased smooth scroll with floating pill navbar offset + destination arrival glow
    function smoothScrollToTarget(targetOrTop) {
        cancelActiveScroll();
        const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
        const startY = window.scrollY || document.documentElement.scrollTop || 0;
        const navOffset = 84;
        const el = typeof targetOrTop === 'string'
            ? document.querySelector(targetOrTop)
            : (targetOrTop && targetOrTop.nodeType === 1 ? targetOrTop : null);

        let endY = 0;
        if (typeof targetOrTop === 'number') {
            endY = targetOrTop;
        } else if (el) {
            endY = Math.max(0, el.getBoundingClientRect().top + startY - navOffset);
        } else {
            return;
        }

        const distance = endY - startY;
        if (reduced || Math.abs(distance) < 4) {
            window.scrollTo(0, endY);
            if (el) triggerArrival(el);
            return;
        }

        const duration = Math.max(520, Math.min(980, 420 + Math.abs(distance) * 0.22));
        const startTime = performance.now();
        const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

        function step(now) {
            const elapsed = now - startTime;
            const progress = Math.min(1, elapsed / duration);
            const eased = easeInOutCubic(progress);
            window.scrollTo(0, startY + distance * eased);

            if (progress < 1) {
                activeScrollRaf = requestAnimationFrame(step);
            } else {
                activeScrollRaf = 0;
                if (el) triggerArrival(el);
            }
        }

        activeScrollRaf = requestAnimationFrame(step);
    }

    function triggerArrival(el) {
        if (!el) return;
        document.querySelectorAll('#landing-page .lp-section-arrived').forEach(n => n.classList.remove('lp-section-arrived'));
        void el.offsetWidth; // restart keyframe cleanly
        el.classList.add('lp-section-arrived');
        setTimeout(() => el.classList.remove('lp-section-arrived'), 950);
    }

    // Cancel automated scroll immediately if the user scrolls manually
    window.addEventListener('wheel', cancelActiveScroll, { passive: true });
    window.addEventListener('touchstart', cancelActiveScroll, { passive: true });

    // Expose globally so dropdown/CTA buttons can share the exact same transition
    window.tvSmoothScrollTo = smoothScrollToTarget;

    function initLandingInteractive() {
        const landing = document.getElementById('landing-page');
        if (!landing) return;

        // 1. Showcase tabs (Scorecard / P&L Calendar / Themes)
        const tabs = [...landing.querySelectorAll('.lp-showcase-tab[data-lp-tab]')];
        const panels = [...landing.querySelectorAll('.lp-showcase-panel[data-lp-panel]')];
        if (tabs.length && panels.length) {
            function activate(id) {
                tabs.forEach(t => {
                    const on = t.dataset.lpTab === id;
                    t.classList.toggle('is-active', on);
                    t.setAttribute('aria-selected', on ? 'true' : 'false');
                });
                panels.forEach(p => {
                    const on = p.dataset.lpPanel === id;
                    p.classList.toggle('is-active', on);
                    p.hidden = !on;
                });
            }
            tabs.forEach(t => t.addEventListener('click', () => activate(t.dataset.lpTab)));
        }

        // 2. Clean FAQ accordion
        landing.querySelectorAll('.lp-faq-q').forEach(btn => {
            btn.addEventListener('click', () => {
                const item = btn.closest('.lp-faq-item');
                const answer = item && item.querySelector('.lp-faq-a');
                if (!item || !answer) return;
                const willOpen = !item.classList.contains('is-open');
                landing.querySelectorAll('.lp-faq-item.is-open').forEach(openItem => {
                    openItem.classList.remove('is-open');
                    const ob = openItem.querySelector('.lp-faq-q');
                    const oa = openItem.querySelector('.lp-faq-a');
                    if (ob) ob.setAttribute('aria-expanded', 'false');
                    if (oa) oa.hidden = true;
                });
                item.classList.toggle('is-open', willOpen);
                btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
                answer.hidden = !willOpen;
            });
        });

        // 3. Silky eased scroll for all landing navbar & footer anchor links
        const navLinks = [...landing.querySelectorAll('.lp-nav-link[href^="#"]')];
        const navTargets = navLinks
            .map(link => ({ link, el: document.querySelector(link.getAttribute('href')) }))
            .filter(item => item.el);

        landing.querySelectorAll('a[href^="#"]').forEach(link => {
            link.addEventListener('click', (e) => {
                const href = link.getAttribute('href');
                if (!href || href.length < 2) return;
                const target = document.querySelector(href);
                if (!target) return;
                e.preventDefault();
                navLinks.forEach(n => n.classList.toggle('is-active', n === link));
                smoothScrollToTarget(target);
            });
        });

        // Active navbar pill spy while scrolling
        function updateActiveNav() {
            if (!navTargets.length || getComputedStyle(landing).display === 'none') return;
            let active = null;
            for (const item of navTargets) {
                if (item.el.getBoundingClientRect().top <= 190) active = item.link;
            }
            navLinks.forEach(link => link.classList.toggle('is-active', link === active));
        }

        // 4. Cursor-reactive emerald sheen on hero & closing CTA buttons
        landing.querySelectorAll('.landing-buttons .btn, .lp-closing-actions .btn').forEach(btn => {
            btn.addEventListener('pointermove', (e) => {
                const r = btn.getBoundingClientRect();
                btn.style.setProperty('--bx', `${(e.clientX - r.left).toFixed(1)}px`);
                btn.style.setProperty('--by', `${(e.clientY - r.top).toFixed(1)}px`);
            });
        });

        // 5. Damped Smooth Multi-Speed Scroll Parallax Engine (hero, rays, money video + section layers)
        const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
        const videoBand = landing.querySelector('.cinematic-divider');

        // Assign tasteful multi-speed vertical depth (in px travel from viewport top to bottom)
        const parallaxDefs = [
            ['#lp-showcase .lp-section-head', -22],
            ['#lp-showcase .lp-showcase-frame', 20],
            ['#lp-showcase .lp-vis-card', -34],
            ['#lp-showcase .lp-theme-duo', -32],
            ['#lp-workflow .lp-section-head', -20],
            ['#lp-workflow .lp-step-card:nth-child(1)', 22],
            ['#lp-workflow .lp-step-card:nth-child(2)', -14],
            ['#lp-workflow .lp-step-card:nth-child(3)', 32],
            ['#features-section .lp-section-head', -22],
            ['#features-section .feature-card:nth-child(3n+1)', 22],
            ['#features-section .feature-card:nth-child(3n+2)', -16],
            ['#features-section .feature-card:nth-child(3n)', 28],
            ['#features-section .lp-funded-banner > div:first-child', 14],
            ['#features-section .lp-acct-pills', -32],
            ['.lp-studio-grid .lp-studio-card:nth-child(1)', 28],
            ['.lp-studio-grid .lp-studio-card:nth-child(2)', -28],
            ['#lp-reviews .lp-section-head', -20],
            ['#lp-reviews .t-card:nth-child(1)', 22],
            ['#lp-reviews .t-card:nth-child(2)', -16],
            ['#lp-reviews .t-card:nth-child(3)', 22],
            ['#lp-faq .lp-section-head', -18],
            ['.lp-closing-cta', -26]
        ];

        const parallaxLayers = [];
        parallaxDefs.forEach(([sel, speed]) => {
            landing.querySelectorAll(sel).forEach(el => {
                el.setAttribute('data-lp-px', String(speed));
                parallaxLayers.push({ el, speed, cur: 0 });
            });
        });

        let curHero = 0, curRays = 0, curVid = 0.5;
        let rafPending = false;
        let hasPrimed = false;

        function computeTargets() {
            const vh = window.innerHeight || 900;
            const y = window.scrollY || document.documentElement.scrollTop || 0;
            const heroP = Math.max(0, Math.min(1, y / Math.max(1, vh * 0.92)));
            const raysX = Math.max(0, Math.min(1, y / Math.max(1, document.documentElement.scrollHeight - vh)));
            let vidP = 0.5;
            if (videoBand) {
                const rect = videoBand.getBoundingClientRect();
                vidP = Math.max(0, Math.min(1, (vh - rect.top) / Math.max(1, vh + rect.height)));
            }
            return { vh, heroP, raysX, vidP };
        }

        function tickParallax() {
            rafPending = false;
            if (getComputedStyle(landing).display === 'none') return;

            updateActiveNav();
            if (reduced) return;

            const isMobile = (window.innerWidth || 1440) <= 720;
            const { vh, heroP, raysX, vidP } = computeTargets();
            const ease = hasPrimed ? 0.14 : 1;
            hasPrimed = true;

            curHero += (heroP - curHero) * ease;
            curRays += (raysX - curRays) * ease;
            curVid += (vidP - curVid) * ease;

            let moving =
                Math.abs(heroP - curHero) > 0.0008 ||
                Math.abs(raysX - curRays) > 0.0008 ||
                Math.abs(vidP - curVid) > 0.0008;

            landing.style.setProperty('--lp-hero-p', curHero.toFixed(4));
            landing.style.setProperty('--lp-rays-x', curRays.toFixed(4));
            landing.style.setProperty('--lp-vid-p', curVid.toFixed(4));

            if (!isMobile) {
                const halfVh = vh * 0.5;
                for (let i = 0; i < parallaxLayers.length; i++) {
                    const layer = parallaxLayers[i];
                    const rect = layer.el.getBoundingClientRect();
                    if (rect.width === 0 && rect.height === 0) continue;
                    // Normalized -1..+1 relative to viewport center (0 when element sits dead-center!)
                    const center = rect.top + rect.height * 0.5 - layer.cur;
                    const norm = Math.max(-1.25, Math.min(1.25, (center - halfVh) / Math.max(1, vh * 0.65)));
                    const targetPy = norm * layer.speed;
                    layer.cur += (targetPy - layer.cur) * ease;
                    if (Math.abs(targetPy - layer.cur) > 0.08) moving = true;
                    layer.el.style.setProperty('--py', `${layer.cur.toFixed(2)}px`);
                }
            }

            if (moving) {
                rafPending = true;
                requestAnimationFrame(tickParallax);
            }
        }

        function onScroll() {
            if (rafPending) return;
            rafPending = true;
            requestAnimationFrame(tickParallax);
        }

        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });
        tickParallax();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initLandingInteractive);
    else initLandingInteractive();
})();
