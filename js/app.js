// Main Application Controller — onclick bindings + collapsible sidebar

class App {
    constructor() { this.currentSection = 'dashboard'; }

    async init() {
        const initialSec = this.currentSection || 'dashboard';
        const skel = window.tvSkeleton;
        if (skel && typeof skel.show === 'function' && !skel.isLoaded(initialSec)) {
            skel.show(initialSec, initialSec);
        }
        try {
            await db.init();
            await db.ensureActiveAccount();
            this.guardModals();
            this.applyProfile();
            this.setupNavigation();
            this.setupDashboardFilters();
            this.setupTradeFilters();
            this.setupSettings();
            initCalculators();
            reviews.init();

            const runPrimary = async () => {
                if (this.currentSection === 'analytics') return dashboard.loadAnalytics();
                if (this.currentSection === 'journal' || this.currentSection === 'trades') return trades.loadTrades();
                if (this.currentSection === 'strategies') return strategies.loadStrategies();
                if (this.currentSection === 'psychology') return psychology.loadPsychology();
                if (this.currentSection === 'goals') return goals.loadGoals();
                if (this.currentSection === 'reviews') return reviews.refresh();
                if (this.currentSection === 'news' && window.tvNews && typeof window.tvNews.loadNews === 'function') return window.tvNews.loadNews();
                if (this.currentSection === 'themes' && window.tvThemeStudio && typeof window.tvThemeStudio.renderPage === 'function') {
                    window.tvThemeStudio.renderPage();
                    return Promise.resolve();
                }
                if (this.currentSection === 'platform' && window.tvOwnerAnalytics && typeof window.tvOwnerAnalytics.load === 'function') return window.tvOwnerAnalytics.load();
                return dashboard.loadDashboard();
            };

            if (skel && typeof skel.wrapAsync === 'function') {
                await skel.wrapAsync(initialSec, runPrimary, { minHoldMs: 240 });
            } else {
                await runPrimary();
            }

            if (typeof window.tvFinishBootLoader === 'function') window.tvFinishBootLoader();

            await Promise.allSettled([
                (this.currentSection !== 'journal' && this.currentSection !== 'trades') ? trades.loadTrades() : Promise.resolve(),
                this.currentSection !== 'strategies' ? strategies.loadStrategies() : Promise.resolve(),
                this.currentSection !== 'psychology' ? psychology.loadPsychology() : Promise.resolve(),
                this.currentSection !== 'goals' ? goals.loadGoals() : Promise.resolve()
            ]);
        } catch (error) {
            if (skel && typeof skel.hide === 'function') skel.hide(initialSec, false);
            if (typeof window.tvFinishBootLoader === 'function') window.tvFinishBootLoader();
            console.error('App initialization error:', error);
            showToast('Error initializing app', 'error');
        }
    }

    // ONE modal at a time — forever — for EVERY modal opener
    guardModals() {
        const ov = document.getElementById('modalOverlay');
        if (ov && !ov.__tvBoundClose) {
            ov.__tvBoundClose = true;
            ov.addEventListener('click', (e) => {
                if (e.target === ov) this.closeModal();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && ov.classList.contains('active')) {
                    this.closeModal();
                }
            });
        }
        const busy = () => {
            return ov && (ov.classList.contains('active') || ov.children.length > 0);
        };
        const wrap = (obj, fn) => {
            if (!obj || obj['__g_' + fn]) return;
            obj['__g_' + fn] = true;
            const orig = obj[fn].bind(obj);
            obj[fn] = function (...a) { if (busy()) return; return orig(...a); };
        };
        if (typeof trades !== 'undefined') { wrap(trades, 'showTradeModal'); wrap(trades, 'showTradeDetail'); }
        if (typeof strategies !== 'undefined') wrap(strategies, 'showStrategyModal');
        if (typeof goals !== 'undefined') wrap(goals, 'showGoalModal');
    }

    applyProfile() {
        const prof = window.tvProfile;
        const user = window.tvUser;
        const hasAuth = !!(window.tvClient && (user || prof));
        const savedLocalName = localStorage.getItem('tv_name') || '';
        const name = hasAuth
            ? ((prof && (prof.full_name || prof.username))
                || (user && user.email ? user.email.split('@')[0] : '')
                || savedLocalName
                || 'Trader')
            : (savedLocalName || 'Trader');
        const nameEl = document.getElementById('sidebarUserName');
        const avatarEl = document.getElementById('userAvatarLetter');
        if (nameEl) nameEl.textContent = name;
        if (avatarEl) {
            const safeUrl = (hasAuth && prof && typeof tvSafeAvatarUrl === 'function') ? tvSafeAvatarUrl(prof.avatar_url) : '';
            if (safeUrl) {
                const existing = avatarEl.querySelector('img');
                if (!existing || existing.getAttribute('src') !== safeUrl) {
                    avatarEl.innerHTML = '';
                    const img = document.createElement('img');
                    img.src = safeUrl;
                    img.className = 'user-avatar-img';
                    img.alt = 'avatar';
                    img.onerror = () => { avatarEl.textContent = (name.charAt(0) || 'T').toUpperCase(); };
                    avatarEl.appendChild(img);
                }
            } else {
                avatarEl.textContent = (name.charAt(0) || 'T').toUpperCase();
            }
        }
        if (typeof window.tvSyncNavbar === 'function') window.tvSyncNavbar();
    }

    setupNavigation() {
        document.querySelectorAll('.nav-item').forEach(item => {
            item.onclick = (e) => {
                e.preventDefault();
                this.navigateTo(item.dataset.section);
            };
            const s = item.querySelector('span');
            if (s) item.title = s.textContent;
        });

        const toggle = document.getElementById('mobileMenuToggle');
        const sidebar = document.getElementById('sidebar');
        if (toggle && sidebar) {
            let backdrop = document.getElementById('sidebarBackdrop');
            if (!backdrop) {
                backdrop = document.createElement('div');
                backdrop.id = 'sidebarBackdrop';
                backdrop.className = 'sidebar-backdrop';
                document.body.appendChild(backdrop);
            }
            toggle.onclick = () => {
                const opening = !sidebar.classList.contains('open');
                sidebar.classList.toggle('open');
                document.body.classList.remove('sb-push', 'sb-overlay');
                if (opening) document.body.classList.add(window.innerWidth >= 768 ? 'sb-push' : 'sb-overlay');
            };
            backdrop.onclick = () => {
                sidebar.classList.remove('open');
                document.body.classList.remove('sb-push', 'sb-overlay');
            };
            window.addEventListener('resize', () => {
                if (window.innerWidth > 1024) {
                    sidebar.classList.remove('open');
                    document.body.classList.remove('sb-push', 'sb-overlay');
                }
            });
        }

        this.setupSidebarCollapse();
    }

    // ---------- collapsible icon-rail sidebar ----------
    setupSidebarCollapse() {
        const st = document.getElementById('sbCollapseCss');
        if (!st) {
            const s = document.createElement('style');
            s.id = 'sbCollapseCss';
            s.textContent = `
                .sidebar { transition: width .3s cubic-bezier(.22,1,.36,1); }
                .main-content { transition: margin-left .3s cubic-bezier(.22,1,.36,1); }
                .sidebar-header { position: relative; }
                .sb-head-btns { position: absolute; right: .8rem; top: 50%; transform: translateY(-50%); display: flex; gap: .4rem; z-index: 5; }
                .sb-head-btns .tv-theme-side { position: static; transform: none; width: 32px; height: 32px; }
                .sb-collapse-btn { width: 32px; height: 32px; border-radius: 50%; background: var(--bg-glass);
                    border: 1px solid var(--border-color); color: var(--text-secondary);
                    display: flex; align-items: center; justify-content: center; cursor: pointer; transition: all .2s ease; }
                .sb-collapse-btn:hover { color: var(--text-primary); transform: scale(1.06); }
                .sb-collapse-btn svg { transition: transform .3s ease; }

                body.sb-collapsed .sidebar { width: 78px; }
                body.sb-collapsed .main-content { margin-left: 78px; }
                body.sb-collapsed .logo-text, body.sb-collapsed .nav-item span, body.sb-collapsed .user-details,
                body.sb-collapsed .acc-current > span, body.sb-collapsed .acc-current > svg { display: none; }
                body.sb-collapsed .sidebar-header { display: flex; flex-direction: column; align-items: center; gap: .6rem; padding: 1.1rem .5rem; }
                body.sb-collapsed .logo { justify-content: center; }
                body.sb-collapsed .logo-img { width: 36px; height: 36px; }
                body.sb-collapsed .sb-head-btns { position: static; transform: none; }
                body.sb-collapsed .sb-collapse-btn svg { transform: rotate(180deg); }
                body.sb-collapsed .nav-item { justify-content: center; padding: .9rem 0; }
                body.sb-collapsed .nav-item:hover { padding-left: 0; }
                body.sb-collapsed .sidebar-nav { padding: .75rem 0; }
                body.sb-collapsed .sidebar-footer { padding: 1rem .5rem; }
                body.sb-collapsed .user-info { justify-content: center; }
                body.sb-collapsed .user-avatar { width: 36px; height: 36px; }
                body.sb-collapsed .user-avatar-img { width: 36px; height: 36px; }
                body.sb-collapsed .acc-switcher { padding: .5rem .6rem; }
                body.sb-collapsed .acc-current { justify-content: center; padding: .6rem; }
                body.sb-collapsed .acc-menu { left: 72px; right: auto; top: -6px; width: 230px; }

                @media (max-width: 1024px) {
                    .sb-collapse-btn { display: none; }
                    body.sb-collapsed .sidebar { width: var(--sidebar-width); }
                    body.sb-collapsed .main-content { margin-left: 0; }
                    body.sb-collapsed .logo-text { display: inline; }
                    body.sb-collapsed .nav-item span { display: inline; }
                    body.sb-collapsed .user-details { display: block; }
                    body.sb-collapsed .acc-current > span, body.sb-collapsed .acc-current > svg { display: inline; }
                    body.sb-collapsed .acc-current::before { content: none; }
                    body.sb-collapsed .nav-item { justify-content: flex-start; padding: .875rem 1.5rem; }
                    body.sb-collapsed .sidebar-header { flex-direction: row; padding: 1.5rem; }
                    body.sb-collapsed .acc-menu { left: 1rem; right: 1rem; width: auto; top: calc(100% - .4rem); }
                }
            `;
            document.head.appendChild(s);
        }

        const header = document.querySelector('.sidebar-header');
        if (!header || document.querySelector('.sb-collapse-btn')) return;

        const wrap = document.createElement('div');
        wrap.className = 'sb-head-btns';
        const btn = document.createElement('button');
        btn.className = 'sb-collapse-btn';
        btn.title = 'Collapse / expand';
        btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="11 17 6 12 11 7"/><polyline points="18 17 13 12 18 7"/></svg>';
        btn.onclick = () => {
            const c = document.body.classList.toggle('sb-collapsed');
            localStorage.setItem('tv_sb_collapsed', c ? '1' : '');
            if (typeof dashboard !== 'undefined' && typeof dashboard.resizeActiveCharts === 'function') {
                setTimeout(() => dashboard.resizeActiveCharts(), 320);
            }
        };
        wrap.appendChild(btn);
        header.appendChild(wrap);

        // pull the theme button into the same cluster (whenever it appears)
        const pullTheme = () => {
            const t = header.querySelector('.sidebar-header > .tv-theme-side');
            if (t) wrap.insertBefore(t, btn);
        };
        pullTheme();
        setTimeout(pullTheme, 900);

        if (localStorage.getItem('tv_sb_collapsed') === '1') document.body.classList.add('sb-collapsed');
    }

    navigateTo(section) {
        this.currentSection = section;
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        const activeNav = document.querySelector(`.nav-item[data-section="${section}"]`);
        if (activeNav) activeNav.classList.add('active');

        document.querySelectorAll('.section').forEach(s => {
            s.classList.remove('active');
            s.classList.remove('tv-section-enter');
        });
        const activeSection = document.getElementById(section);
        if (activeSection) {
            activeSection.classList.add('active');
            if (!(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
                void activeSection.offsetWidth;
                activeSection.classList.add('tv-section-enter');
            }
        }

        document.getElementById('sidebar').classList.remove('open');
        document.body.classList.remove('sb-push', 'sb-overlay');
        window.scrollTo(0, 0);

        const skel = window.tvSkeleton;
        const loadWithSkel = (secId, fn, minHoldMs = 220) => {
            if (skel && typeof skel.wrapAsync === 'function') {
                return skel.wrapAsync(secId, fn, { minHoldMs });
            }
            return fn();
        };

        if (section === 'dashboard') loadWithSkel('dashboard', () => dashboard.loadDashboard());
        if (section === 'journal') loadWithSkel('journal', () => trades.loadTrades(), 260);
        if (section === 'trades') loadWithSkel('trades', () => trades.loadTrades());
        if (section === 'reviews') loadWithSkel('reviews', () => Promise.resolve(reviews.refresh()));
        if (section === 'strategies') loadWithSkel('strategies', () => strategies.loadStrategies());
        if (section === 'analytics') loadWithSkel('analytics', () => dashboard.loadAnalytics());
        if (section === 'news' && window.tvNews && typeof window.tvNews.loadNews === 'function') window.tvNews.loadNews();
        if (section === 'psychology') loadWithSkel('psychology', () => psychology.loadPsychology());
        if (section === 'goals') loadWithSkel('goals', () => goals.loadGoals());
        if (section === 'themes' && window.tvThemeStudio && typeof window.tvThemeStudio.renderPage === 'function') {
            window.tvThemeStudio.renderPage();
        }
        if (section === 'platform' && window.tvOwnerAnalytics && typeof window.tvOwnerAnalytics.load === 'function') {
            window.tvOwnerAnalytics.load();
        }
        if (typeof window.tvTrack === 'function') {
            window.tvTrack('page_view', { section });
        }
    }

    setupDashboardFilters() {
        document.querySelectorAll('.date-filter .filter-btn').forEach(btn => {
            btn.onclick = (e) => {
                document.querySelectorAll('.date-filter .filter-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                dashboard.setFilter(e.target.dataset.filter);
            };
        });
    }

    setupTradeFilters() {
        if (typeof trades !== 'undefined' && typeof trades.ensureFilters === 'function') {
            trades.ensureFilters();
        }
        const addTradeBtn = document.getElementById('addTradeBtn');
        if (addTradeBtn) addTradeBtn.onclick = () => trades.showTradeModal();
    }

    setupSettings() {
        const exportBtn = document.getElementById('exportDataBtn');
        if (exportBtn) exportBtn.onclick = async () => {
            const data = await db.exportAllData();
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            const dateKey = typeof getLocalDateKey === 'function' ? getLocalDateKey(new Date()) : new Date().toISOString().split('T')[0];
            a.download = `tradevault-backup-${dateKey}.json`;
            a.click();
            URL.revokeObjectURL(url);
            showToast('Data exported successfully!');
        };

        const importBtn = document.getElementById('importDataBtn');
        if (importBtn) importBtn.onclick = () => {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json';
            input.onchange = async (e) => {
                const file = e.target.files[0];
                if (!file) return;
                try {
                    const data = JSON.parse(await file.text());
                    if (await confirmDialog('This will replace all current data. Continue?')) {
                        await db.importAllData(data);
                        showToast('Data imported successfully!');
                        this.init();
                    }
                } catch (err) {
                    showToast('Invalid file format', 'error');
                }
            };
            input.click();
        };

        const clearBtn = document.getElementById('clearDataBtn');
        if (clearBtn) clearBtn.onclick = async () => {
            if (await confirmDialog('Are you sure? This will delete ALL data permanently!')) {
                await db.clear('trades');
                await db.clear('strategies');
                await db.clear('goals');
                await db.clear('journal');
                showToast('All data cleared');
                this.init();
            }
        };
    }

    closeModal() {
        const overlay = document.getElementById('modalOverlay');
        overlay.classList.remove('active');
        overlay.innerHTML = '';
    }
}

const app = new App();
