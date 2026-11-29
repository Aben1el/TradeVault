// ============ TradeVault Premium Top Navbar ============
(function () {
    if (window.__tvNavbarLoaded) return;
    window.__tvNavbarLoaded = 1;

    const NAV_ITEMS = [
        { id: 'dashboard', label: 'Dashboard', icon: '📊', primary: true },
        { id: 'journal', label: 'Journal', icon: '📄', primary: true },
        { id: 'trades', label: 'Trades', icon: '📈', primary: true },
        { id: 'reviews', label: 'Reviews', icon: '📖' },
        { id: 'strategies', label: 'Strategies', icon: '⭐' },
        { id: 'analytics', label: 'Analytics', icon: '📉' },
        { id: 'psychology', label: 'Psychology', icon: '❤️' },
        { id: 'calculators', label: 'Calculators', icon: '🧮' },
        { id: 'goals', label: 'Goals', icon: '🎯' },
    ];

    function waitForApp(cb) {
        if (window.app && window.app.navigateTo) return cb();
        const check = setInterval(() => {
            if (window.app && window.app.navigateTo) { clearInterval(check); cb(); }
        }, 100);
        setTimeout(() => clearInterval(check), 10000);
    }

    function buildNavbar() {
        if (document.getElementById('tvNavbar')) return;

        // Hide sidebar completely
        document.querySelectorAll('.sidebar, #sidebar, aside.sidebar').forEach(el => {
            el.style.display = 'none';
        });

        const nav = document.createElement('nav');
        nav.id = 'tvNavbar';
        nav.innerHTML = `
            <div class="tv-nav-left">
                <div class="tv-logo">
                    <span class="tv-logo-mark">◆</span>
                    <span class="tv-logo-text">TradeVault</span>
                </div>
                <div class="tv-nav-links">
                    ${NAV_ITEMS.filter(i => i.primary).map(i => `
                        <a class="tv-nav-link" data-go="${i.id}">
                            <span class="tv-nav-icon">${i.icon}</span>
                            <span class="tv-nav-label">${i.label}</span>
                        </a>
                    `).join('')}
                    <div class="tv-dropdown tv-more-dropdown">
                        <button class="tv-nav-link tv-dropdown-toggle">
                            <span class="tv-nav-icon">⋯</span>
                            <span class="tv-nav-label">More</span>
                            <span class="tv-arrow">▾</span>
                        </button>
                        <div class="tv-dropdown-menu">
                            ${NAV_ITEMS.filter(i => !i.primary).map(i => `
                                <a class="tv-dropdown-item" data-go="${i.id}">
                                    <span class="tv-dropdown-icon">${i.icon}</span>
                                    <span>${i.label}</span>
                                </a>
                            `).join('')}
                        </div>
                    </div>
                </div>
            </div>
            <div class="tv-nav-right">
                <div class="tv-sync-pill">
                    <span class="tv-sync-dot"></span>
                    <span class="tv-sync-text">LIVE</span>
                </div>
                <button class="tv-icon-btn" id="tvThemeBtn" title="Toggle theme">
                    <span id="tvThemeIcon">🌙</span>
                </button>
                <div class="tv-dropdown tv-profile-dropdown">
                    <button class="tv-profile-btn" id="tvProfileBtn">
                        <div class="tv-avatar" id="tvNavAvatar">T</div>
                        <div class="tv-profile-info">
                            <span class="tv-profile-name" id="tvNavName">Trader</span>
                            <span class="tv-profile-plan" id="tvNavPlan">Pro</span>
                        </div>
                        <span class="tv-arrow">▾</span>
                    </button>
                    <div class="tv-dropdown-menu tv-profile-menu">
                        <div class="tv-profile-header">
                            <div class="tv-avatar tv-avatar-lg" id="tvProfileAvatar">T</div>
                            <div>
                                <div class="tv-profile-name" id="tvProfileName">Trader</div>
                                <div class="tv-profile-plan" id="tvProfilePlan">Pro Trader</div>
                            </div>
                        </div>
                        <div class="tv-menu-divider"></div>
                        <a class="tv-dropdown-item" data-go="settings">
                            <span>⚙️</span><span>Settings</span>
                        </a>
                        <a class="tv-dropdown-item" id="tvUpgradeLink">
                            <span>⭐</span><span>Upgrade to Pro</span>
                        </a>
                        <a class="tv-dropdown-item" id="tvInstallLink">
                            <span>📱</span><span>Install App</span>
                        </a>
                        <div class="tv-menu-divider"></div>
                        <a class="tv-dropdown-item tv-danger" id="tvLogoutLink">
                            <span>🚪</span><span>Logout</span>
                        </a>
                    </div>
                </div>
                <button class="tv-icon-btn tv-mobile-toggle" id="tvMobileToggle">
                    <span>☰</span>
                </button>
            </div>
        `;
        document.body.appendChild(nav);

        // Navigation
        nav.querySelectorAll('[data-go]').forEach(el => {
            el.addEventListener('click', (e) => {
                e.preventDefault();
                const go = el.dataset.go;
                if (window.app && window.app.navigateTo) window.app.navigateTo(go);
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
        });

        // Profile dropdown
        document.getElementById('tvProfileBtn').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleDropdown('.tv-profile-dropdown');
        });

        // More dropdown
        document.querySelector('.tv-more-dropdown .tv-dropdown-toggle').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleDropdown('.tv-more-dropdown');
        });

        // Close dropdowns on outside click
        document.addEventListener('click', closeAllDropdowns);

        // Mobile toggle
        document.getElementById('tvMobileToggle').addEventListener('click', toggleMobileMenu);

        // Upgrade link
        document.getElementById('tvUpgradeLink').addEventListener('click', (e) => {
            e.preventDefault();
            if (window.tvPlan && tvPlan.showUpgrade) tvPlan.showUpgrade();
            closeAllDropdowns();
        });

        // Install link
        document.getElementById('tvInstallLink').addEventListener('click', (e) => {
            e.preventDefault();
            if (window.showToast) showToast('Use "Add to Home Screen" in your browser menu');
            closeAllDropdowns();
        });

        // Logout
        document.getElementById('tvLogoutLink').addEventListener('click', (e) => {
            e.preventDefault();
            if (window.tvClient && tvClient.auth) {
                tvClient.auth.signOut().then(() => {
                    localStorage.clear();
                    location.href = 'auth.html';
                });
            } else {
                localStorage.clear();
                location.href = 'auth.html';
            }
        });

        updateActiveState();
        syncProfileInfo();
        updateThemeIcon();

        new MutationObserver(() => { updateActiveState(); syncProfileInfo(); }).observe(document.body, {
            childList: true, subtree: true, attributes: true, attributeFilter: ['class']
        });
    }

    function toggleDropdown(selector) {
        const dd = document.querySelector(selector);
        const isOpen = dd.classList.contains('open');
        closeAllDropdowns();
        if (!isOpen) dd.classList.add('open');
    }

    function closeAllDropdowns() {
        document.querySelectorAll('.tv-dropdown.open').forEach(d => d.classList.remove('open'));
    }

    function updateActiveState() {
        const active = document.querySelector('.section.active');
        const id = active ? active.id : 'dashboard';
        document.querySelectorAll('.tv-nav-link[data-go], .tv-dropdown-item[data-go]').forEach(el => {
            el.classList.toggle('active', el.dataset.go === id);
        });
    }

    function syncProfileInfo() {
        const name = localStorage.getItem('tv_name') || 'Trader';
        const plan = localStorage.getItem('tv_plan') || 'free';
        const planLabel = plan === 'pro' ? 'Pro' : plan === 'owner' ? 'Owner' : 'Free';
        const planFull = plan === 'pro' ? 'Pro Trader' : plan === 'owner' ? 'Owner' : 'Free Plan';
        const initial = name.charAt(0).toUpperCase();

        ['tvNavName', 'tvProfileName'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = name; });
        ['tvNavAvatar', 'tvProfileAvatar'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = initial; });
        const np = document.getElementById('tvNavPlan'); if (np) np.textContent = planLabel;
        const pp = document.getElementById('tvProfilePlan'); if (pp) pp.textContent = planFull;

        const upgradeLink = document.getElementById('tvUpgradeLink');
        if (upgradeLink) upgradeLink.style.display = (plan === 'pro' || plan === 'owner') ? 'none' : '';
    }

    function updateThemeIcon() {
        const current = document.documentElement.getAttribute('data-theme') || 'dark';
        const icon = document.getElementById('tvThemeIcon');
        if (icon) icon.textContent = current === 'light' ? '☀️' : '🌙';
        const mobileIcon = document.getElementById('tvThemeIconMobile');
        if (mobileIcon) mobileIcon.textContent = current === 'light' ? '☀️' : '🌙';
    }

    function toggleMobileMenu() {
        let menu = document.getElementById('tvMobileMenu');
        if (menu) { menu.classList.toggle('open'); return; }

        menu = document.createElement('div');
        menu.id = 'tvMobileMenu';
        menu.innerHTML = `
            <div class="tv-mobile-header">
                <div class="tv-logo"><span class="tv-logo-mark">◆</span><span>TradeVault</span></div>
                <button class="tv-mobile-close">✕</button>
            </div>
            <div class="tv-mobile-links">
                ${NAV_ITEMS.map(i => `
                    <a class="tv-mobile-link" data-go="${i.id}">
                        <span class="tv-nav-icon">${i.icon}</span>
                        <span>${i.label}</span>
                    </a>
                `).join('')}
            </div>
            <div class="tv-mobile-footer">
                <button class="tv-mobile-theme-btn" id="tvThemeBtnMobile">
                    <span id="tvThemeIconMobile">🌙</span><span>Theme</span>
                </button>
                <a class="tv-mobile-link" data-go="settings">
                    <span class="tv-nav-icon">⚙️</span><span>Settings</span>
                </a>
            </div>
        `;
        document.body.appendChild(menu);

        menu.querySelector('.tv-mobile-close').addEventListener('click', closeMobileMenu);
        menu.querySelectorAll('[data-go]').forEach(el => {
            el.addEventListener('click', (e) => {
                e.preventDefault();
                if (window.app && window.app.navigateTo) window.app.navigateTo(el.dataset.go);
                closeMobileMenu();
            });
        });
        menu.querySelector('#tvThemeBtnMobile').addEventListener('click', () => {
            document.getElementById('tvThemeBtn').click();
        });
        setTimeout(() => menu.classList.add('open'), 10);
    }

    function closeMobileMenu() {
        const menu = document.getElementById('tvMobileMenu');
        if (menu) menu.classList.remove('open');
    }

    waitForApp(buildNavbar);
})();
