// ============ TradeVault Floating Centered Glass Navbar ============
(function () {
    if (window.__tvNavbarLoaded) return;
    window.__tvNavbarLoaded = 1;

    const ICONS = {
        dashboard: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.2"/><rect x="14" y="3" width="7" height="7" rx="1.2"/><rect x="14" y="14" width="7" height="7" rx="1.2"/><rect x="3" y="14" width="7" height="7" rx="1.2"/></svg>',
        journal: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
        trades: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/></svg>',
        reviews: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
        strategies: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
        analytics: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>',
        news: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8V6Z"/></svg>',
        psychology: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
        calculators: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="16" y1="14" x2="16" y2="18"/><line x1="8" y1="10" x2="8.01" y2="10"/><line x1="12" y1="10" x2="12.01" y2="10"/><line x1="16" y1="10" x2="16.01" y2="10"/><line x1="8" y1="14" x2="8.01" y2="14"/><line x1="12" y1="14" x2="12.01" y2="14"/><line x1="8" y1="18" x2="8.01" y2="18"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',
        goals: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>',
        themes: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>',
        settings: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
        platform: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><rect x="7" y="10" width="3" height="7" rx="0.5"/><rect x="12" y="6" width="3" height="11" rx="0.5"/><rect x="17" y="13" width="3" height="4" rx="0.5"/></svg>',
        moon: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
        sun: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>',
        profile: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
        home: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
        logout: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
        chevron: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
        menu: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>',
        accounts: '<span class="tv-acc-badge tv-acc-badge--default tv-acc-badge--sm"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg></span>',
        plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>'
    };

    const NAV_ITEMS = [
        { id: 'dashboard', label: 'Dashboard', tier: 'primary' },
        { id: 'journal', label: 'Journal', tier: 'primary' },
        { id: 'trades', label: 'Trades', tier: 'primary' },
        { id: 'reviews', label: 'Reviews', tier: 'mid' },
        { id: 'strategies', label: 'Strategies', tier: 'mid' },
        { id: 'analytics', label: 'Analytics', tier: 'mid' },
        { id: 'news', label: 'News', tier: 'mid' },
        { id: 'psychology', label: 'Psychology', tier: 'more' },
        { id: 'calculators', label: 'Calculators', tier: 'more' },
        { id: 'goals', label: 'Goals', tier: 'more' },
        { id: 'themes', label: 'Themes', tier: 'more' },
        { id: 'settings', label: 'Settings', tier: 'more' }
    ];

    function syncAppActiveClass() {
        const mc = document.getElementById('mainContent');
        const active = !!(mc && mc.style.display === 'block');
        document.body.classList.toggle('tv-app-active', active);
    }

    function navigateToSection(sectionId) {
        if (!sectionId) return;
        if (typeof app !== 'undefined' && typeof app.navigateTo === 'function') {
            app.navigateTo(sectionId);
        } else {
            document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
            const sec = document.getElementById(sectionId);
            if (sec) sec.classList.add('active');
        }
        updateActiveState();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function buildNavbar() {
        if (document.getElementById('tvNavbar')) return;

        // Keep legacy sidebar & mobile hamburger hidden
        document.querySelectorAll('.sidebar, #sidebar, aside.sidebar, #mobileMenuToggle').forEach(el => {
            el.style.display = 'none';
        });

        const nav = document.createElement('nav');
        nav.id = 'tvNavbar';
        nav.setAttribute('aria-label', 'Journal navigation');
        nav.innerHTML = `
            <div class="tv-nav-left">
                <button type="button" class="tv-logo" id="tvLogoHomeBtn" title="Back to Home" aria-label="TradeVault">
                    <span class="tv-brand-mark">TrV</span>
                </button>
                <div class="tv-nav-divider"></div>
                <div class="tv-nav-links">
                    ${NAV_ITEMS.filter(i => i.tier === 'primary' || i.tier === 'mid').map(i => `
                        <button type="button" class="tv-nav-link ${i.tier === 'mid' ? 'tv-nav-mid' : ''}" data-go="${i.id}">
                            <span class="tv-nav-icon">${ICONS[i.id]}</span>
                            <span class="tv-nav-label">${i.label}</span>
                        </button>
                    `).join('')}
                    <div class="tv-dropdown tv-more-dropdown">
                        <button type="button" class="tv-nav-link tv-dropdown-toggle" id="tvMoreBtn">
                            <span class="tv-nav-label" id="tvMoreLabel">More</span>
                            <span class="tv-arrow">${ICONS.chevron}</span>
                        </button>
                        <div class="tv-dropdown-menu" id="tvMoreMenu">
                            ${NAV_ITEMS.filter(i => i.tier === 'mid').map(i => `
                                <button type="button" class="tv-dropdown-item tv-dropdown-mid" data-go="${i.id}">
                                    <span class="tv-dropdown-icon">${ICONS[i.id]}</span>
                                    <span>${i.label}</span>
                                </button>
                            `).join('')}
                            <div class="tv-menu-divider tv-dropdown-mid-divider"></div>
                            ${NAV_ITEMS.filter(i => i.tier === 'more').map(i => `
                                <button type="button" class="tv-dropdown-item" data-go="${i.id}">
                                    <span class="tv-dropdown-icon">${ICONS[i.id]}</span>
                                    <span>${i.label}</span>
                                </button>
                            `).join('')}
                        </div>
                    </div>
                </div>
            </div>
            <div class="tv-nav-right">
                <div class="tv-dropdown tv-acc-dropdown" id="tvAccDropdown">
                    <button type="button" class="tv-acc-btn" id="tvAccBtn" aria-expanded="false" aria-haspopup="true" title="Switch or Add Trading Account">
                        <span class="tv-acc-dot" id="tvAccEmoji">${ICONS.accounts}</span>
                        <span class="tv-acc-label" id="tvAccLabel">Accounts</span>
                        <span class="tv-arrow">${ICONS.chevron}</span>
                    </button>
                    <div class="tv-dropdown-menu tv-acc-menu acc-menu" id="tvAccMenu">
                        <div id="tvAccMenuList"><div class="tv-acc-empty">No accounts yet</div></div>
                        <div class="tv-menu-divider"></div>
                        <button type="button" class="tv-dropdown-item tv-acc-add acc-add" id="tvNavAddAccBtn">
                            <span class="tv-dropdown-icon">${ICONS.plus}</span>
                            <span>Add Account</span>
                        </button>
                    </div>
                </div>
                <button type="button" class="tv-icon-btn" id="tvThemeBtn" title="Toggle theme">
                    <span id="tvThemeIcon">${ICONS.moon}</span>
                </button>
                <div class="tv-dropdown tv-profile-dropdown">
                    <button type="button" class="tv-profile-btn" id="tvProfileBtn" title="Account & Profile">
                        <div class="tv-avatar" id="tvNavAvatar">T</div>
                        <span class="tv-profile-name" id="tvNavName">Trader</span>
                        <span class="tv-arrow">${ICONS.chevron}</span>
                    </button>
                    <div class="tv-dropdown-menu tv-profile-menu">
                        <div class="tv-profile-header">
                            <div class="tv-avatar tv-avatar-lg" id="tvProfileAvatar">T</div>
                            <div>
                                <div class="tv-profile-name" id="tvProfileName">Trader</div>
                                <div class="tv-profile-plan" id="tvProfilePlan">Trading Journal</div>
                            </div>
                        </div>
                        <div class="tv-menu-divider"></div>
                        <button type="button" class="tv-dropdown-item" id="tvProfileAddAccBtn">
                            <span class="tv-dropdown-icon">+</span><span>Add Trading Account</span>
                        </button>
                        <a class="tv-dropdown-item" href="profile.html" id="tvProfileLink">
                            <span class="tv-dropdown-icon">${ICONS.profile}</span><span>Profile</span>
                        </a>
                        <button type="button" class="tv-dropdown-item" data-go="themes">
                            <span class="tv-dropdown-icon">${ICONS.themes}</span><span>Themes</span>
                        </button>
                        <button type="button" class="tv-dropdown-item" data-go="settings">
                            <span class="tv-dropdown-icon">${ICONS.settings}</span><span>Settings</span>
                        </button>
                        <button type="button" class="tv-dropdown-item" id="tvHomeLink">
                            <span class="tv-dropdown-icon">${ICONS.home}</span><span>Back to Home</span>
                        </button>
                        <a class="tv-dropdown-item" href="auth.html" id="tvSignInLink" style="display:none;">
                            <span class="tv-dropdown-icon">${ICONS.profile}</span><span>Sign In / Create Account</span>
                        </a>
                        <div class="tv-menu-divider" id="tvLogoutDivider" style="display:none;"></div>
                        <button type="button" class="tv-dropdown-item" id="tvSwitchAccLink" style="display:none;">
                            <span class="tv-dropdown-icon">${ICONS.profile}</span><span>Switch Account</span>
                        </button>
                        <button type="button" class="tv-dropdown-item tv-danger" id="tvLogoutLink" style="display:none;">
                            <span class="tv-dropdown-icon">${ICONS.logout}</span><span>Log Out</span>
                        </button>
                    </div>
                </div>
                <button type="button" class="tv-icon-btn tv-mobile-toggle" id="tvMobileToggle" aria-label="Menu">
                    ${ICONS.menu}
                </button>
            </div>
        `;
        document.body.appendChild(nav);

        // Logo click -> Home (Landing screen)
        document.getElementById('tvLogoHomeBtn').addEventListener('click', (e) => {
            e.preventDefault();
            closeAllDropdowns();
            closeMobileMenu();
            if (typeof window.tvShowLanding === 'function') window.tvShowLanding();
            else {
                const back = document.getElementById('backToHomeBtn');
                if (back) back.click();
            }
        });

        // Navigation clicks
        nav.querySelectorAll('[data-go]').forEach(el => {
            el.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                navigateToSection(el.dataset.go);
                closeAllDropdowns();
                closeMobileMenu();
            });
        });

        // Theme toggle
        document.getElementById('tvThemeBtn').addEventListener('click', () => {
            const html = document.documentElement;
            const current = html.getAttribute('data-theme') || 'dark';
            const next = current === 'light' ? 'dark' : 'light';
            html.setAttribute('data-theme', next);
            localStorage.setItem('tv_theme', next);
            updateThemeIcon();
            if (window.Chart) {
                Chart.defaults.color = next === 'light' ? '#0B111E' : '#A6AEB6';
                Chart.defaults.borderColor = next === 'light' ? 'rgba(15,23,42,0.16)' : 'rgba(107,115,125,0.25)';
            }
            const activePalette = html.getAttribute('data-palette') || localStorage.getItem('tv_palette') || 'obsidian';
            window.dispatchEvent(new CustomEvent('tv-theme-changed', { detail: { theme: next, palette: activePalette } }));
            if (typeof dashboard !== 'undefined') {
                const active = document.querySelector('.section.active');
                if (active && active.id === 'dashboard' && dashboard.loadDashboard) dashboard.loadDashboard();
                if (active && active.id === 'analytics' && dashboard.loadAnalytics) dashboard.loadAnalytics();
            }
        });

        // Account switcher dropdown + Add Account triggers
        function triggerAddAccount(e) {
            if (e) { e.preventDefault(); e.stopPropagation(); }
            closeAllDropdowns();
            closeMobileMenu();
            if (typeof window.tvOpenAccountModal === 'function') window.tvOpenAccountModal();
        }
        const accBtn = document.getElementById('tvAccBtn');
        if (accBtn) {
            accBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleDropdown('.tv-acc-dropdown');
            });
        }
        ['tvNavAddAccBtn', 'tvProfileAddAccBtn', 'journalAddAccountBtn', 'settingsAddAccountBtn'].forEach(id => {
            const btn = document.getElementById(id);
            if (btn) btn.addEventListener('click', triggerAddAccount);
        });

        // More dropdown
        document.getElementById('tvMoreBtn').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleDropdown('.tv-more-dropdown');
        });

        // Profile dropdown
        document.getElementById('tvProfileBtn').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleDropdown('.tv-profile-dropdown');
        });

        // Back to home
        document.getElementById('tvHomeLink').addEventListener('click', (e) => {
            e.preventDefault();
            closeAllDropdowns();
            if (typeof window.tvShowLanding === 'function') window.tvShowLanding();
            else {
                const back = document.getElementById('backToHomeBtn');
                if (back) back.click();
            }
        });

        function signOutAndGo(target) {
            closeAllDropdowns();
            closeMobileMenu();
            if (typeof window.tvSignOutTo === 'function') {
                window.tvSignOutTo(target);
                return;
            }
            window.__tvSigningOut = true;
            window.tvProfile = null;
            window.tvUser = null;
            if (window.tvClient && tvClient.auth) {
                tvClient.auth.signOut().finally(() => {
                    if (typeof window.tvClearSupabaseTokens === 'function') window.tvClearSupabaseTokens();
                    if (window.tvScope) window.tvScope.handleLogout();
                    location.href = target;
                });
            } else {
                if (typeof window.tvClearSupabaseTokens === 'function') window.tvClearSupabaseTokens();
                if (window.tvScope) window.tvScope.handleLogout();
                location.href = target;
            }
        }

        // Switch Account
        const switchLink = document.getElementById('tvSwitchAccLink');
        if (switchLink) {
            switchLink.addEventListener('click', (e) => {
                e.preventDefault();
                signOutAndGo('auth.html');
            });
        }

        // Logout (shown only if signed in)
        document.getElementById('tvLogoutLink').addEventListener('click', (e) => {
            e.preventDefault();
            signOutAndGo('index.html');
        });

        // Mobile toggle
        document.getElementById('tvMobileToggle').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleMobileMenu();
        });

        // Close dropdowns on outside click
        document.addEventListener('click', closeAllDropdowns);

        syncAppActiveClass();
        updateActiveState();
        syncProfileInfo();
        updateThemeIcon();
        window.dispatchEvent(new Event('tv-navbar-ready'));
        if (typeof window.tvRenderAccountUI === 'function') window.tvRenderAccountUI();

        const mc = document.getElementById('mainContent');
        if (mc) {
            new MutationObserver(() => {
                syncAppActiveClass();
                syncProfileInfo();
            }).observe(mc, { attributes: true, attributeFilter: ['style'] });
        }

        const sectionObserver = new MutationObserver(() => {
            updateActiveState();
        });
        document.querySelectorAll('.section').forEach(sec => {
            sectionObserver.observe(sec, { attributes: true, attributeFilter: ['class'] });
        });

        const sideName = document.getElementById('sidebarUserName');
        if (sideName) {
            new MutationObserver(syncProfileInfo).observe(sideName, {
                childList: true, characterData: true, subtree: true
            });
        }
        window.addEventListener('tv-client-ready', () => setTimeout(syncProfileInfo, 300));
        window.addEventListener('tv-scope-changed', () => {
            syncProfileInfo();
            updateThemeIcon();
            if (typeof window.tvRenderAccountUI === 'function') window.tvRenderAccountUI();
        });
    }

    function toggleDropdown(selector) {
        const dd = document.querySelector(selector);
        if (!dd) return;
        const isOpen = dd.classList.contains('open');
        closeAllDropdowns();
        if (!isOpen) {
            dd.classList.add('open');
            const toggle = dd.querySelector('[aria-expanded]');
            if (toggle) toggle.setAttribute('aria-expanded', 'true');
        }
    }

    function closeAllDropdowns() {
        document.querySelectorAll('.tv-dropdown.open').forEach(d => {
            d.classList.remove('open');
            const toggle = d.querySelector('[aria-expanded]');
            if (toggle) toggle.setAttribute('aria-expanded', 'false');
        });
    }

    function updateActiveState() {
        const active = document.querySelector('.section.active');
        const id = active ? active.id : 'dashboard';
        document.querySelectorAll('#tvNavbar [data-go], #tvMobileMenu [data-go]').forEach(el => {
            const shouldActive = el.dataset.go === id;
            if (el.classList.contains('active') !== shouldActive) {
                el.classList.toggle('active', shouldActive);
            }
        });
        const moreIds = ['psychology', 'calculators', 'goals', 'themes', 'settings', 'platform'];
        const midIds = ['reviews', 'strategies', 'analytics', 'news'];
        const isNarrow = window.innerWidth <= 1080;
        const inMore = moreIds.includes(id) || (isNarrow && midIds.includes(id));
        const moreBtn = document.getElementById('tvMoreBtn');
        const moreLabel = document.getElementById('tvMoreLabel');
        if (moreBtn && moreBtn.classList.contains('active') !== inMore) {
            moreBtn.classList.toggle('active', inMore);
        }
        if (moreLabel) {
            const match = id === 'platform'
                ? { label: 'Platform' }
                : NAV_ITEMS.find(i => i.id === id);
            const nextLabel = (inMore && match) ? match.label : 'More';
            if (moreLabel.textContent !== nextLabel) moreLabel.textContent = nextLabel;
        }
    }

    function isOwnerUser() {
        if (window.tvPlan && window.tvPlan.plan === 'owner') return true;
        const email = String((window.tvUser && window.tvUser.email) || '').trim().toLowerCase();
        return email === 'abenielllll@gmail.com';
    }

    function syncOwnerNavItems() {
        const showOwner = isOwnerUser();
        const moreMenu = document.getElementById('tvMoreMenu');
        if (moreMenu) {
            let desktopBtn = document.getElementById('tvOwnerPlatformBtn');
            if (showOwner && !desktopBtn) {
                desktopBtn = document.createElement('button');
                desktopBtn.type = 'button';
                desktopBtn.id = 'tvOwnerPlatformBtn';
                desktopBtn.className = 'tv-dropdown-item';
                desktopBtn.dataset.go = 'platform';
                desktopBtn.innerHTML = `<span class="tv-dropdown-icon">${ICONS.platform}</span><span>Platform Analytics</span>`;
                desktopBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    navigateToSection('platform');
                    closeAllDropdowns();
                    closeMobileMenu();
                });
                moreMenu.appendChild(desktopBtn);
            } else if (!showOwner && desktopBtn) {
                desktopBtn.remove();
            }
        }
        const mobileLinks = document.querySelector('#tvMobileMenu .tv-mobile-links');
        if (mobileLinks) {
            let mobBtn = document.getElementById('tvMobilePlatformBtn');
            if (showOwner && !mobBtn) {
                mobBtn = document.createElement('button');
                mobBtn.type = 'button';
                mobBtn.id = 'tvMobilePlatformBtn';
                mobBtn.className = 'tv-mobile-link';
                mobBtn.dataset.go = 'platform';
                mobBtn.innerHTML = `<span class="tv-nav-icon">${ICONS.platform}</span><span>Platform Analytics</span>`;
                mobBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    navigateToSection('platform');
                    closeMobileMenu();
                });
                mobileLinks.appendChild(mobBtn);
            } else if (!showOwner && mobBtn) {
                mobBtn.remove();
            }
        }
    }

    function renderAvatarNode(el, avatarUrl, initial) {
        if (!el) return;
        const safeUrl = (typeof tvSafeAvatarUrl === 'function') ? tvSafeAvatarUrl(avatarUrl) : '';
        if (safeUrl) {
            const existingImg = el.querySelector('img');
            if (existingImg && existingImg.getAttribute('src') === safeUrl) return;
            el.innerHTML = '';
            const img = document.createElement('img');
            img.src = safeUrl;
            img.alt = 'avatar';
            img.onerror = () => { el.textContent = initial; };
            el.appendChild(img);
        } else {
            if (el.querySelector('img') || el.textContent !== initial) {
                el.textContent = initial;
            }
        }
    }

    function syncProfileInfo() {
        const prof = window.tvProfile;
        const user = window.tvUser;
        const hasAuth = !!(window.tvClient && (user || prof));
        const savedLocalName = localStorage.getItem('tv_name') || '';
        const name = hasAuth
            ? ((prof && (prof.full_name || prof.username || prof.name))
                || (user && user.email ? user.email.split('@')[0] : '')
                || savedLocalName
                || 'Trader')
            : (savedLocalName || 'Trader');
        const initial = (name.charAt(0) || 'T').toUpperCase();
        const planText = hasAuth
            ? ((prof && prof.username ? '@' + prof.username : (user && user.email ? user.email : 'Signed in')))
            : 'Trading Journal';

        ['tvNavName', 'tvProfileName'].forEach(id => {
            const el = document.getElementById(id);
            if (el && el.textContent !== name) el.textContent = name;
        });
        const planEl = document.getElementById('tvProfilePlan');
        if (planEl && planEl.textContent !== planText) planEl.textContent = planText;

        ['tvNavAvatar', 'tvProfileAvatar'].forEach(id => {
            renderAvatarNode(document.getElementById(id), hasAuth && prof ? prof.avatar_url : '', initial);
        });

        const authDisplay = hasAuth ? '' : 'none';
        const guestDisplay = hasAuth ? 'none' : '';
        const ld = document.getElementById('tvLogoutDivider');
        const ll = document.getElementById('tvLogoutLink');
        const sa = document.getElementById('tvSwitchAccLink');
        const si = document.getElementById('tvSignInLink');
        const pl = document.getElementById('tvProfileLink');
        if (ld && ld.style.display !== authDisplay) ld.style.display = authDisplay;
        if (ll && ll.style.display !== authDisplay) ll.style.display = authDisplay;
        if (sa && sa.style.display !== authDisplay) sa.style.display = authDisplay;
        if (si && si.style.display !== guestDisplay) si.style.display = guestDisplay;
        if (pl) pl.href = hasAuth ? 'profile.html' : 'auth.html?next=profile.html';

        const mSwitch = document.getElementById('tvMobileSwitchBtn');
        const mLogout = document.getElementById('tvMobileLogoutBtn');
        const mSignIn = document.getElementById('tvMobileSignInBtn');
        const mProf = document.getElementById('tvMobileProfileLink');
        if (mSwitch) mSwitch.style.display = authDisplay;
        if (mLogout) mLogout.style.display = authDisplay;
        if (mSignIn) mSignIn.style.display = guestDisplay;
        if (mProf) mProf.href = hasAuth ? 'profile.html' : 'auth.html?next=profile.html';
        syncOwnerNavItems();
    }
    window.tvSyncNavbar = syncProfileInfo;

    function updateThemeIcon() {
        const current = document.documentElement.getAttribute('data-theme') || 'dark';
        const svg = current === 'light' ? ICONS.sun : ICONS.moon;
        const icon = document.getElementById('tvThemeIcon');
        if (icon) icon.innerHTML = svg;
        const mobileIcon = document.getElementById('tvThemeIconMobile');
        if (mobileIcon) mobileIcon.innerHTML = svg;
    }
    window.tvUpdateThemeIcon = updateThemeIcon;

    function toggleMobileMenu() {
        let menu = document.getElementById('tvMobileMenu');
        if (menu) { menu.classList.toggle('open'); return; }

        menu = document.createElement('div');
        menu.id = 'tvMobileMenu';
        menu.innerHTML = `
            <div class="tv-mobile-header">
                <button type="button" class="tv-logo" id="tvMobileLogoHomeBtn" title="Back to Home" aria-label="TradeVault">
                    <span class="tv-brand-mark">TrV</span>
                </button>
                <button type="button" class="tv-mobile-close" aria-label="Close">✕</button>
            </div>
            <div class="tv-mobile-accounts">
                <div class="tv-mobile-acc-title">Trading Accounts</div>
                <div id="tvMobileAccList"></div>
                <button type="button" class="tv-mobile-link tv-acc-add acc-add" id="tvMobileAddAccBtn">
                    <span class="tv-nav-icon">${ICONS.plus}</span><span>Add Account</span>
                </button>
            </div>
            <div class="tv-mobile-links">
                ${NAV_ITEMS.map(i => `
                    <button type="button" class="tv-mobile-link" data-go="${i.id}">
                        <span class="tv-nav-icon">${ICONS[i.id]}</span>
                        <span>${i.label}</span>
                    </button>
                `).join('')}
            </div>
            <div class="tv-mobile-footer">
                <a class="tv-mobile-link" href="profile.html" id="tvMobileProfileLink">
                    <span class="tv-nav-icon">${ICONS.profile}</span><span>Profile</span>
                </a>
                <a class="tv-mobile-link" href="auth.html" id="tvMobileSignInBtn" style="display:none;">
                    <span class="tv-nav-icon">${ICONS.profile}</span><span>Sign In / Create Account</span>
                </a>
                <button type="button" class="tv-mobile-link" id="tvMobileSwitchBtn" style="display:none;">
                    <span class="tv-nav-icon">${ICONS.profile}</span><span>Switch Account</span>
                </button>
                <button type="button" class="tv-mobile-link" id="tvMobileHomeBtn">
                    <span class="tv-nav-icon">${ICONS.home}</span><span>Back to Home</span>
                </button>
                <button type="button" class="tv-mobile-link tv-danger" id="tvMobileLogoutBtn" style="display:none;">
                    <span class="tv-nav-icon">${ICONS.logout}</span><span>Log Out</span>
                </button>
                <button type="button" class="tv-mobile-theme-btn" id="tvThemeBtnMobile">
                    <span id="tvThemeIconMobile">${ICONS.moon}</span><span>Switch Theme</span>
                </button>
            </div>
        `;
        document.body.appendChild(menu);

        menu.querySelector('.tv-mobile-close').addEventListener('click', closeMobileMenu);
        menu.querySelector('#tvMobileAddAccBtn').addEventListener('click', (e) => {
            e.preventDefault();
            closeMobileMenu();
            if (typeof window.tvOpenAccountModal === 'function') window.tvOpenAccountModal();
        });
        menu.querySelectorAll('[data-go]').forEach(el => {
            el.addEventListener('click', (e) => {
                e.preventDefault();
                navigateToSection(el.dataset.go);
                closeMobileMenu();
            });
        });
        menu.querySelector('#tvMobileLogoHomeBtn').addEventListener('click', () => {
            closeMobileMenu();
            if (typeof window.tvShowLanding === 'function') window.tvShowLanding();
            else {
                const back = document.getElementById('backToHomeBtn');
                if (back) back.click();
            }
        });
        menu.querySelector('#tvMobileHomeBtn').addEventListener('click', () => {
            closeMobileMenu();
            if (typeof window.tvShowLanding === 'function') window.tvShowLanding();
        });
        menu.querySelector('#tvMobileSwitchBtn').addEventListener('click', () => {
            closeMobileMenu();
            if (typeof window.tvSignOutTo === 'function') window.tvSignOutTo('auth.html');
            else location.href = 'auth.html';
        });
        menu.querySelector('#tvMobileLogoutBtn').addEventListener('click', () => {
            closeMobileMenu();
            if (typeof window.tvSignOutTo === 'function') window.tvSignOutTo('index.html');
            else location.href = 'index.html';
        });
        menu.querySelector('#tvThemeBtnMobile').addEventListener('click', () => {
            document.getElementById('tvThemeBtn').click();
        });
        updateActiveState();
        updateThemeIcon();
        syncProfileInfo();
        if (typeof window.tvRenderAccountUI === 'function') window.tvRenderAccountUI();
        setTimeout(() => menu.classList.add('open'), 10);
    }

    function closeMobileMenu() {
        const menu = document.getElementById('tvMobileMenu');
        if (menu) menu.classList.remove('open');
    }

    window.addEventListener('resize', updateActiveState);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildNavbar);
    else buildNavbar();
})();
