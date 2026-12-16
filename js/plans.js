// ============ TradeVault Journal Paywall & Plan Verification v7 ============
(function () {
    if (window.__tvPlansLoaded) return;
    window.__tvPlansLoaded = true;

    const LOGIC = window.tvPaymentLogic || {
        isPrivilegedEmail: (e) => String(e || '').trim().toLowerCase() === 'abenielllll@gmail.com',
        normalizePlan: (p) => {
            const s = String(p || '').trim().toLowerCase();
            if (s === 'owner') return 'owner';
            return (s === 'pro' || s === 'paid' || s === 'active') ? 'pro' : 'free';
        },
        isPaidPlan: (p) => {
            const s = String(p || '').trim().toLowerCase();
            return s === 'pro' || s === 'owner' || s === 'paid' || s === 'active';
        },
        formatEtbPrice: (amt) => `${Number(amt) > 0 ? amt : 3} ETB`,
        validateCheckoutUrl: (u) => {
            try {
                const p = new URL(String(u || ''));
                return p.protocol === 'https:' && !p.username && !p.password ? p.href : '';
            } catch (e) {
                return '';
            }
        }
    };

    const PENDING_TX_KEY = 'tv_bg_tx';
    const LEGACY_TX_KEY = 'tv_chapa_tx';

    const styleEl = document.createElement('style');
    styleEl.textContent = `
        .pro-badge { background: linear-gradient(135deg,#F3F6FA,#C5D0DD); color: #090C12; font-size: .62rem; font-weight: 800; padding: .15rem .55rem; border-radius: 999px; letter-spacing: .08em; margin-left: .45rem; vertical-align: middle; display: inline-flex; align-items: center; }
        .owner-badge { background: transparent; border: 1px solid rgba(226,232,240,.55); color: #E2E8F0; font-size: .62rem; font-weight: 800; padding: .15rem .55rem; border-radius: 999px; letter-spacing: .08em; margin-left: .45rem; vertical-align: middle; display: inline-flex; align-items: center; }
        html[data-theme="light"] .pro-badge { background: #0F172A; color: #FFFFFF; }
        html[data-theme="light"] .owner-badge { border-color: rgba(15,23,42,.38); color: #0F172A; }

        .tv-paywall-overlay {
            position: fixed;
            inset: 0;
            z-index: 1250;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 1.25rem;
            background: rgba(4, 6, 10, 0.74);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            animation: tvPayFadeIn 0.2s ease-out;
        }
        html[data-theme="light"] .tv-paywall-overlay {
            background: rgba(15, 23, 42, 0.34);
        }
        @keyframes tvPayFadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
        }
        @keyframes tvPayPopIn {
            from { opacity: 0; transform: translateY(10px) scale(0.96); }
            to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .tv-paywall-card {
            width: min(490px, 100%);
            max-height: 92vh;
            overflow-y: auto;
            border-radius: 22px;
            padding: 1.75rem;
            background: linear-gradient(145deg, rgba(24, 30, 41, 0.94) 0%, rgba(12, 16, 24, 0.92) 55%, rgba(20, 26, 36, 0.94) 100%);
            border: 1px solid rgba(255, 255, 255, 0.16);
            box-shadow:
                0 30px 80px rgba(0, 0, 0, 0.65),
                inset 0 1px 0 rgba(255, 255, 255, 0.24),
                inset 0 -1px 0 rgba(0, 0, 0, 0.35);
            color: #F5F7FA;
            animation: tvPayPopIn 0.24s cubic-bezier(0.22, 1, 0.36, 1);
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        }
        html[data-theme="light"] .tv-paywall-card {
            background: linear-gradient(145deg, rgba(244, 248, 253, 0.94) 0%, rgba(224, 232, 242, 0.90) 55%, rgba(235, 242, 250, 0.92) 100%);
            border: 1px solid rgba(255, 255, 255, 0.80);
            box-shadow:
                0 28px 68px rgba(15, 23, 42, 0.22),
                inset 0 1px 0 rgba(255, 255, 255, 0.90);
            color: #0B111E;
        }
        .tv-pw-head {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 1rem;
            margin-bottom: 1.15rem;
        }
        .tv-pw-brand {
            display: flex;
            align-items: center;
            gap: 0.75rem;
        }
        .tv-pw-icon {
            width: 42px;
            height: 42px;
            border-radius: 12px;
            display: flex;
            align-items: center;
            justify-content: center;
            background: linear-gradient(135deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.05));
            border: 1px solid rgba(255, 255, 255, 0.20);
            color: #F8FAFC;
            flex-shrink: 0;
        }
        html[data-theme="light"] .tv-pw-icon {
            background: linear-gradient(135deg, #1E293B, #0F172A);
            border-color: rgba(15, 23, 42, 0.18);
            color: #FFFFFF;
        }
        .tv-pw-title {
            font-size: 1.25rem;
            font-weight: 700;
            letter-spacing: -0.02em;
            line-height: 1.25;
            margin: 0;
        }
        .tv-pw-sub {
            font-size: 0.84rem;
            color: #A9B4C2;
            margin: 0.22rem 0 0;
            line-height: 1.4;
        }
        html[data-theme="light"] .tv-pw-sub {
            color: #334155;
        }
        .tv-pw-close {
            width: 34px;
            height: 34px;
            border-radius: 10px;
            border: 1px solid rgba(255, 255, 255, 0.14);
            background: rgba(255, 255, 255, 0.06);
            color: #CBD5E1;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: background 0.18s ease, color 0.18s ease;
        }
        .tv-pw-close:hover {
            background: rgba(255, 255, 255, 0.14);
            color: #FFFFFF;
        }
        html[data-theme="light"] .tv-pw-close {
            background: rgba(15, 23, 42, 0.06);
            border-color: rgba(15, 23, 42, 0.14);
            color: #1E293B;
        }
        html[data-theme="light"] .tv-pw-close:hover {
            background: rgba(15, 23, 42, 0.12);
            color: #0B111E;
        }
        .tv-pw-price-box {
            border-radius: 16px;
            padding: 1.1rem 1.2rem;
            background: rgba(255, 255, 255, 0.06);
            border: 1px solid rgba(255, 255, 255, 0.14);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1rem;
            margin-bottom: 1.1rem;
        }
        html[data-theme="light"] .tv-pw-price-box {
            background: rgba(255, 255, 255, 0.62);
            border-color: rgba(15, 23, 42, 0.14);
        }
        .tv-pw-tier-label {
            font-size: 0.7rem;
            font-weight: 700;
            letter-spacing: 0.09em;
            text-transform: uppercase;
            color: #94A3B8;
            margin-bottom: 0.25rem;
        }
        html[data-theme="light"] .tv-pw-tier-label {
            color: #475569;
        }
        .tv-pw-price {
            font-size: 1.75rem;
            font-weight: 800;
            letter-spacing: -0.03em;
            line-height: 1.1;
        }
        .tv-pw-price small {
            font-size: 0.78rem;
            font-weight: 500;
            color: #A9B4C2;
            margin-left: 0.3rem;
        }
        html[data-theme="light"] .tv-pw-price small {
            color: #475569;
        }
        .tv-pw-account {
            font-size: 0.76rem;
            color: #CBD5E1;
            text-align: right;
            max-width: 190px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        html[data-theme="light"] .tv-pw-account {
            color: #1E293B;
        }
        .tv-pw-list {
            list-style: none;
            padding: 0;
            margin: 0 0 1.2rem;
            display: grid;
            gap: 0.55rem;
            font-size: 0.86rem;
            color: #D7E0EA;
        }
        html[data-theme="light"] .tv-pw-list {
            color: #1E293B;
        }
        .tv-pw-list li {
            display: flex;
            align-items: center;
            gap: 0.55rem;
        }
        .tv-pw-check {
            color: #34D399;
            flex-shrink: 0;
            display: inline-flex;
        }
        html[data-theme="light"] .tv-pw-check {
            color: #047857;
        }
        .tv-pw-alert {
            border-radius: 12px;
            padding: 0.75rem 0.9rem;
            font-size: 0.82rem;
            line-height: 1.45;
            margin-bottom: 1rem;
            display: none;
        }
        .tv-pw-alert.is-visible { display: block; }
        .tv-pw-alert.is-info {
            background: rgba(148, 163, 184, 0.14);
            border: 1px solid rgba(148, 163, 184, 0.30);
            color: #E2E8F0;
        }
        .tv-pw-alert.is-error {
            background: rgba(248, 113, 113, 0.14);
            border: 1px solid rgba(248, 113, 113, 0.34);
            color: #FCA5A5;
        }
        .tv-pw-alert.is-success {
            background: rgba(52, 211, 153, 0.14);
            border: 1px solid rgba(52, 211, 153, 0.34);
            color: #6EE7B7;
        }
        html[data-theme="light"] .tv-pw-alert.is-info {
            background: rgba(15, 23, 42, 0.06);
            border-color: rgba(15, 23, 42, 0.16);
            color: #0F172A;
        }
        html[data-theme="light"] .tv-pw-alert.is-error {
            background: rgba(185, 28, 28, 0.09);
            border-color: rgba(185, 28, 28, 0.28);
            color: #991B1B;
        }
        html[data-theme="light"] .tv-pw-alert.is-success {
            background: rgba(4, 120, 87, 0.10);
            border-color: rgba(4, 120, 87, 0.28);
            color: #065F46;
        }
        .tv-pw-actions {
            display: grid;
            gap: 0.65rem;
        }
        .tv-pw-btn-primary {
            width: 100%;
            min-height: 46px;
            border-radius: 12px;
            font-size: 0.94rem;
            font-weight: 700;
            justify-content: center;
        }
        .tv-pw-btn-secondary {
            width: 100%;
            min-height: 42px;
            border-radius: 12px;
            font-size: 0.86rem;
            font-weight: 600;
            justify-content: center;
            text-decoration: none;
            display: inline-flex;
            align-items: center;
            gap: 0.4rem;
        }
        .tv-pw-code-toggle {
            background: none;
            border: none;
            color: #A9B4C2;
            font-size: 0.8rem;
            padding: 0.25rem 0;
            cursor: pointer;
            text-decoration: underline;
            font-family: inherit;
        }
        .tv-pw-code-toggle:hover { color: #FFFFFF; }
        html[data-theme="light"] .tv-pw-code-toggle { color: #334155; }
        html[data-theme="light"] .tv-pw-code-toggle:hover { color: #0B111E; }
        .tv-pw-code-row {
            display: flex;
            gap: 0.5rem;
            margin-top: 0.55rem;
        }
        .tv-pw-code-row input {
            flex: 1;
            min-width: 0;
        }
        .tv-pw-footer {
            margin-top: 1.15rem;
            padding-top: 0.9rem;
            border-top: 1px solid rgba(255, 255, 255, 0.10);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
            flex-wrap: wrap;
        }
        html[data-theme="light"] .tv-pw-footer {
            border-top-color: rgba(15, 23, 42, 0.12);
        }
        .tv-pw-note {
            font-size: 0.75rem;
            color: #8E99A8;
            line-height: 1.4;
        }
        html[data-theme="light"] .tv-pw-note {
            color: #475569;
        }
        .tv-pw-home-link {
            background: none;
            border: none;
            color: #CBD5E1;
            font-size: 0.8rem;
            font-weight: 500;
            cursor: pointer;
            padding: 0.25rem 0;
            font-family: inherit;
        }
        .tv-pw-home-link:hover { color: #FFFFFF; }
        html[data-theme="light"] .tv-pw-home-link { color: #1E293B; }
        html[data-theme="light"] .tv-pw-home-link:hover { color: #0B111E; }
        @media (max-width: 540px) {
            .tv-paywall-card { padding: 1.35rem; border-radius: 18px; }
            .tv-pw-price-box { flex-direction: column; align-items: flex-start; }
            .tv-pw-account { text-align: left; max-width: 100%; }
            .tv-pw-code-row { flex-direction: column; }
        }
    `;
    document.head.appendChild(styleEl);

    function apiUrl(path) {
        if (typeof window.tvApiUrl === 'function') return window.tvApiUrl(path);
        return path;
    }

    function escapeSafe(str) {
        if (typeof escapeHtml === 'function') return escapeHtml(str);
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function notify(msg, type = 'info') {
        if (typeof showToast === 'function') showToast(msg, type);
    }

    function getPendingTxRef() {
        return localStorage.getItem(PENDING_TX_KEY) || localStorage.getItem(LEGACY_TX_KEY) || '';
    }

    function setPendingTxRef(ref) {
        if (ref) {
            localStorage.setItem(PENDING_TX_KEY, ref);
        } else {
            localStorage.removeItem(PENDING_TX_KEY);
            localStorage.removeItem(LEGACY_TX_KEY);
        }
    }

    const tvPlan = {
        plan: 'free',
        entitled: false,
        verifiedAt: 0,
        hasSession: false,
        userEmail: '',
        priceEtb: 3,
        currency: 'ETB',
        gatewayConfigured: true,
        _statusInFlight: null,
        _activeTargetSection: 'journal',

        isPro() {
            return this.entitled === true || LOGIC.isPaidPlan(this.plan);
        },

        async fetchPublicConfig() {
            try {
                const resp = await fetch(apiUrl('/api/payments/config'), { cache: 'no-store' });
                if (!resp.ok) return null;
                const data = await resp.json().catch(() => null);
                if (data && data.ok) {
                    if (Number(data.priceEtb) > 0) this.priceEtb = Number(data.priceEtb);
                    if (typeof data.currency === 'string' && data.currency) this.currency = data.currency;
                    this.gatewayConfigured = data.configured !== false;
                }
                return data;
            } catch (e) {
                return null;
            }
        },

        async _getSessionInfo() {
            if (!window.tvClient || !tvClient.auth) return null;
            try {
                const { data } = await tvClient.auth.getSession();
                return data && data.session ? data.session : null;
            } catch (e) {
                return null;
            }
        },

        async refresh() {
            if (!window.tvClient) {
                this.hasSession = false;
                this.entitled = false;
                this.plan = 'free';
                this.paint();
                return { entitled: false, plan: 'free', hasSession: false };
            }
            if (this._statusInFlight) return this._statusInFlight;
            this._statusInFlight = (async () => {
                try {
                    const session = await this._getSessionInfo();
                    this.hasSession = !!(session && session.user && session.access_token);
                    this.userEmail = (session && session.user && session.user.email) || '';
                    if (!this.hasSession) {
                        this.entitled = false;
                        this.plan = 'free';
                        localStorage.removeItem('tv_plan');
                        this.paint();
                        return { entitled: false, plan: 'free', hasSession: false };
                    }

                    const [serverRes, profileRes] = await Promise.allSettled([
                        fetch(apiUrl('/api/payments/status'), {
                            method: 'GET',
                            cache: 'no-store',
                            headers: { Authorization: 'Bearer ' + session.access_token }
                        }).then(async r => ({ ok: r.ok, status: r.status, json: await r.json().catch(() => null) })),
                        tvClient.from('profiles').select('plan').eq('id', session.user.id).maybeSingle()
                    ]);

                    let resolvedEntitled = false;
                    let resolvedPlan = 'free';

                    if (typeof LOGIC.isPrivilegedEmail === 'function' && LOGIC.isPrivilegedEmail(this.userEmail)) {
                        resolvedEntitled = true;
                        resolvedPlan = 'owner';
                    }

                    if (profileRes.status === 'fulfilled' && profileRes.value && profileRes.value.data) {
                        const profPlan = LOGIC.normalizePlan(profileRes.value.data.plan);
                        if (LOGIC.isPaidPlan(profPlan)) {
                            resolvedEntitled = true;
                            if (resolvedPlan !== 'owner') resolvedPlan = profPlan;
                        }
                    }

                    if (serverRes.status === 'fulfilled' && serverRes.value && serverRes.value.ok && serverRes.value.json) {
                        const srv = serverRes.value.json;
                        if (Number(srv.priceEtb) > 0) this.priceEtb = Number(srv.priceEtb);
                        if (typeof srv.configured === 'boolean') this.gatewayConfigured = srv.configured;
                        if (srv.txRef && !srv.entitled && !getPendingTxRef()) {
                            setPendingTxRef(srv.txRef);
                        }
                        if (srv.entitled || LOGIC.isPaidPlan(srv.plan)) {
                            resolvedEntitled = true;
                            resolvedPlan = (resolvedPlan === 'owner' || LOGIC.normalizePlan(srv.plan) === 'owner') ? 'owner' : 'pro';
                        } else if (resolvedPlan !== 'owner') {
                            // Server check succeeded and confirmed user is not paid
                            resolvedEntitled = resolvedEntitled || false;
                        }
                    }

                    this.entitled = resolvedEntitled;
                    this.plan = resolvedPlan;
                    this.verifiedAt = Date.now();
                    if (this.entitled) {
                        localStorage.setItem('tv_plan', this.plan);
                    } else {
                        localStorage.removeItem('tv_plan');
                    }
                    this.paint();
                    return { entitled: this.entitled, plan: this.plan, hasSession: true };
                } finally {
                    this._statusInFlight = null;
                }
            })();
            return this._statusInFlight;
        },

        async ensureJournalAccess(targetSection) {
            this._activeTargetSection = targetSection || 'journal';
            const status = await this.refresh();
            if (!status.hasSession) {
                return { allowed: false, reason: 'unauthenticated', plan: 'free' };
            }
            if (status.entitled || LOGIC.isPaidPlan(status.plan) || (typeof LOGIC.isPrivilegedEmail === 'function' && LOGIC.isPrivilegedEmail(this.userEmail))) {
                return { allowed: true, reason: 'granted', plan: status.plan || 'owner' };
            }
            return { allowed: false, reason: 'payment_required', plan: 'free' };
        },

        async syncIdentity() {
            if (window.__tvSigningOut || !window.tvClient) return;
            try {
                const session = await this._getSessionInfo();
                if (window.__tvSigningOut || !session || !session.user) {
                    this.paintName('Trader');
                    return;
                }
                const { data: p } = await tvClient.from('profiles').select('full_name, username').eq('id', session.user.id).maybeSingle();
                if (window.__tvSigningOut) return;
                const emailPrefix = session.user.email ? session.user.email.split('@')[0] : '';
                const live = (p && (p.full_name || p.username)) || emailPrefix;
                if (live) {
                    if (live !== localStorage.getItem('tv_name')) localStorage.setItem('tv_name', live);
                    this.paintName(live);
                }
            } catch (e) {}
        },

        paintName(name) {
            document.querySelectorAll('.sidebar-footer strong, .sidebar-footer .user-name, #userNameLabel').forEach(el => {
                if (el) el.textContent = name;
            });
            const g = document.getElementById('greetingTitle');
            if (g && typeof getGreeting === 'function') g.textContent = getGreeting() + ', ' + name;
        },

        hookIdentity() {
            document.addEventListener('click', (e) => {
                if (e.target.closest('.acc-menu, .acc-option, .account-switcher, #accCurrentBtn')) {
                    setTimeout(() => this.syncSwitcher(), 500);
                }
            }, true);
        },

        async syncSwitcher() {
            if (!window.tvClient) return;
            const id = localStorage.getItem('tv_active_account_id');
            if (!id) return;
            try {
                const uid = (typeof tvUid === 'function') ? await tvUid() : null;
                if (!uid) return;
                const { data: a } = await tvClient.from('trading_accounts').select('name').eq('id', id).eq('user_id', uid).maybeSingle();
                if (a && a.name) {
                    document.querySelectorAll('.acc-current, #accCurrentBtn, .account-switcher .acc-label').forEach(el => {
                        if (el) el.textContent = a.name;
                    });
                }
            } catch (e) {}
        },

        paint() {
            const foot = document.querySelector('.sidebar-footer');
            if (foot) {
                const existing = foot.querySelector('.pro-badge, .owner-badge');
                const targetClass = this.plan === 'owner' ? 'owner-badge' : 'pro-badge';
                if (existing && !existing.classList.contains(targetClass)) existing.remove();
                if (this.isPro() && !foot.querySelector('.pro-badge, .owner-badge')) {
                    const nameEl = foot.querySelector('strong, .user-name');
                    if (nameEl) {
                        const badge = document.createElement('span');
                        badge.className = targetClass;
                        badge.textContent = this.plan === 'owner' ? 'OWNER' : 'PRO';
                        nameEl.after(badge);
                    }
                }
            }
            const about = [...document.querySelectorAll('#settings h3')].find(h => /about/i.test(h.textContent));
            if (about && about.parentElement) {
                let line = document.getElementById('planLine');
                const label = this.plan === 'owner' ? 'Owner Access' : (this.isPro() ? 'Journal Unlocked (Pro)' : 'Locked');
                if (!line) {
                    line = document.createElement('p');
                    line.id = 'planLine';
                    line.style.cssText = 'font-size:.78rem;color:var(--text-secondary);margin-top:.4rem;';
                    about.parentElement.appendChild(line);
                }
                line.textContent = 'Access status: ';
                const strong = document.createElement('strong');
                strong.textContent = label;
                line.appendChild(strong);
            }
        },

        _setPaywallAlert(msg, kind = 'info') {
            const box = document.getElementById('tvPaywallAlert');
            if (!box) return;
            if (!msg) {
                box.className = 'tv-pw-alert';
                box.textContent = '';
                return;
            }
            box.className = `tv-pw-alert is-visible is-${kind}`;
            box.textContent = String(msg);
        },

        closePaywall() {
            if (this._onEscKeyDown) {
                document.removeEventListener('keydown', this._onEscKeyDown);
                this._onEscKeyDown = null;
            }
            const el = document.getElementById('tvPaywallOverlay');
            if (el) el.remove();
        },

        async showJournalPaywall(opts = {}) {
            if (opts.targetSection) this._activeTargetSection = opts.targetSection;

            this.closePaywall();

            const priceStr = LOGIC.formatEtbPrice(this.priceEtb);
            const pendingRef = getPendingTxRef();
            const safeEmail = this.userEmail ? escapeSafe(this.userEmail) : 'Signed-in account';
            const checkSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
            const lockSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';

            const overlay = document.createElement('div');
            overlay.id = 'tvPaywallOverlay';
            overlay.className = 'tv-paywall-overlay';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            overlay.setAttribute('aria-labelledby', 'tvPaywallTitle');

            overlay.innerHTML = `
                <div class="tv-paywall-card">
                    <div class="tv-pw-head">
                        <div class="tv-pw-brand">
                            <div class="tv-pw-icon">${lockSvg}</div>
                            <div>
                                <h2 class="tv-pw-title" id="tvPaywallTitle">Unlock TradeVault Journal</h2>
                                <p class="tv-pw-sub">One-time payment to enter your trading journal and performance suite.</p>
                            </div>
                        </div>
                        <button type="button" class="tv-pw-close" id="tvPaywallCloseBtn" aria-label="Close payment window">✕</button>
                    </div>

                    <div class="tv-pw-price-box">
                        <div>
                            <div class="tv-pw-tier-label">Full Journal Access</div>
                            <div class="tv-pw-price" id="tvPaywallPrice">${escapeSafe(priceStr)}<small>one-time</small></div>
                        </div>
                        <div class="tv-pw-account" id="tvPaywallAccount" title="${safeEmail}">${safeEmail}</div>
                    </div>

                    <ul class="tv-pw-list">
                        <li><span class="tv-pw-check">${checkSvg}</span><span>Full trade journal with screenshots &amp; execution grades</span></li>
                        <li><span class="tv-pw-check">${checkSvg}</span><span>Funded account tracker, equity curve &amp; 12+ charts</span></li>
                        <li><span class="tv-pw-check">${checkSvg}</span><span>Live weekly market news calendar &amp; psychology analytics</span></li>
                        <li><span class="tv-pw-check">${checkSvg}</span><span>Risk calculators, reviews, and cloud-synced history</span></li>
                    </ul>

                    <div class="tv-pw-alert" id="tvPaywallAlert" role="status"></div>

                    <div class="tv-pw-actions">
                        <button type="button" class="btn btn-primary tv-pw-btn-primary" id="tvPaywallPayBtn">Pay ${escapeSafe(priceStr)} to Enter Journal</button>
                        <a href="#" class="btn btn-secondary tv-pw-btn-secondary" id="tvPaywallCheckoutLink" target="_blank" rel="noopener noreferrer" style="display:none;">Open Payment Page →</a>
                        <button type="button" class="btn btn-secondary tv-pw-btn-secondary" id="tvPaywallVerifyBtn" style="${pendingRef ? '' : 'display:none;'}">I've Paid — Verify &amp; Enter Journal</button>
                    </div>

                    <div style="margin-top:0.85rem;">
                        <button type="button" class="tv-pw-code-toggle" id="tvPaywallCodeToggle">Have an access code?</button>
                        <div class="tv-pw-code-row" id="tvPaywallCodeWrap" style="display:none;">
                            <label for="tvPaywallCodeInput" class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);">Access code</label>
                            <input type="text" class="form-control" id="tvPaywallCodeInput" placeholder="TV-PRO-XXXX-XXXX-XXXX" autocomplete="off" style="text-transform:uppercase;">
                            <button type="button" class="btn btn-secondary" id="tvPaywallRedeemBtn">Activate</button>
                        </div>
                    </div>

                    <div class="tv-pw-footer">
                        <span class="tv-pw-note" id="tvPaywallNote">${this.gatewayConfigured ? 'Secured server-verified checkout' : 'Gateway secret key (BG_SECRET_KEY) required on server'}</span>
                        <button type="button" class="tv-pw-home-link" id="tvPaywallHomeBtn">← Back to Home</button>
                    </div>
                </div>
            `;

            document.body.appendChild(overlay);

            if (opts.message) {
                this._setPaywallAlert(opts.message, opts.messageKind || 'info');
            }

            const closeAndReturnHome = () => this.closePaywall();
            this._onEscKeyDown = (e) => {
                if (e.key === 'Escape') closeAndReturnHome();
            };
            document.addEventListener('keydown', this._onEscKeyDown);

            document.getElementById('tvPaywallCloseBtn').onclick = closeAndReturnHome;
            document.getElementById('tvPaywallHomeBtn').onclick = closeAndReturnHome;
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) closeAndReturnHome();
            });

            document.getElementById('tvPaywallPayBtn').onclick = () => this.startPayment();
            document.getElementById('tvPaywallVerifyBtn').onclick = () => this.verifyPayment(getPendingTxRef(), { autoEnter: true });

            const codeToggle = document.getElementById('tvPaywallCodeToggle');
            const codeWrap = document.getElementById('tvPaywallCodeWrap');
            codeToggle.onclick = () => {
                const shown = codeWrap.style.display !== 'none';
                codeWrap.style.display = shown ? 'none' : 'flex';
                if (!shown) {
                    const inp = document.getElementById('tvPaywallCodeInput');
                    if (inp) inp.focus();
                }
            };

            document.getElementById('tvPaywallRedeemBtn').onclick = () => this.redeemCode();

            this.fetchPublicConfig().then(() => {
                if (!document.getElementById('tvPaywallOverlay')) return;
                const nextPrice = LOGIC.formatEtbPrice(this.priceEtb);
                const priceEl = document.getElementById('tvPaywallPrice');
                const payBtn = document.getElementById('tvPaywallPayBtn');
                const noteEl = document.getElementById('tvPaywallNote');
                if (priceEl) {
                    priceEl.textContent = nextPrice;
                    const sm = document.createElement('small');
                    sm.textContent = 'one-time';
                    priceEl.appendChild(sm);
                }
                if (payBtn && !payBtn.disabled) {
                    payBtn.textContent = `Pay ${nextPrice} to Enter Journal`;
                }
                if (noteEl) {
                    noteEl.textContent = this.gatewayConfigured
                        ? 'Secured server-verified checkout'
                        : 'Gateway secret key (BG_SECRET_KEY) required on server';
                }
            });
        },

        async startPayment() {
            const btn = document.getElementById('tvPaywallPayBtn');
            const verifyBtn = document.getElementById('tvPaywallVerifyBtn');
            const checkoutLink = document.getElementById('tvPaywallCheckoutLink');

            const session = await this._getSessionInfo();
            if (!session || !session.access_token) {
                location.href = 'auth.html?next=' + encodeURIComponent('index.html#' + (this._activeTargetSection || 'journal'));
                return;
            }

            if (btn) {
                btn.disabled = true;
                btn.textContent = 'Preparing secure checkout…';
            }
            this._setPaywallAlert('', 'info');

            try {
                const resp = await fetch(apiUrl('/api/payments/init'), {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: 'Bearer ' + session.access_token
                    },
                    body: JSON.stringify({ section: this._activeTargetSection || 'journal' })
                });
                const data = await resp.json().catch(() => null);

                if (data && data.alreadyUnlocked) {
                    this.entitled = true;
                    this.plan = data.plan || 'pro';
                    localStorage.setItem('tv_plan', this.plan);
                    this.closePaywall();
                    notify('Journal access already active!', 'success');
                    if (typeof window.tvEnterJournalAfterPayment === 'function') {
                        window.tvEnterJournalAfterPayment(this._activeTargetSection || 'journal');
                    }
                    return;
                }

                const safeUrl = data && data.checkout_url ? LOGIC.validateCheckoutUrl(data.checkout_url) : '';
                if (!resp.ok || !data || !data.ok || !safeUrl) {
                    const errMsg = (data && data.error) || 'Could not start payment checkout. Please try again.';
                    this._setPaywallAlert(errMsg, 'error');
                    notify(errMsg, 'error');
                    return;
                }

                if (data.tx_ref) setPendingTxRef(data.tx_ref);
                if (verifyBtn) verifyBtn.style.display = '';
                if (checkoutLink) {
                    checkoutLink.href = safeUrl;
                    checkoutLink.style.display = 'inline-flex';
                    checkoutLink.click();
                }

                this._setPaywallAlert(
                    'Checkout opened in a new tab. After completing payment, click "I\'ve Paid — Verify & Enter Journal".',
                    'info'
                );
            } catch (e) {
                const msg = 'Network error reaching the payment server. Check your connection and try again.';
                this._setPaywallAlert(msg, 'error');
                notify(msg, 'error');
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = `Pay ${LOGIC.formatEtbPrice(this.priceEtb)} to Enter Journal`;
                }
            }
        },

        async verifyPayment(explicitTxRef, opts = {}) {
            const txRef = String(explicitTxRef || getPendingTxRef() || '').trim();
            if (!txRef) {
                this._setPaywallAlert('Start checkout first before verifying payment.', 'error');
                notify('No pending payment reference found', 'warning');
                return false;
            }

            const session = await this._getSessionInfo();
            if (!session || !session.access_token) {
                location.href = 'auth.html?next=' + encodeURIComponent('index.html#' + (this._activeTargetSection || 'journal'));
                return false;
            }

            const verifyBtn = document.getElementById('tvPaywallVerifyBtn');
            if (verifyBtn) {
                verifyBtn.disabled = true;
                verifyBtn.textContent = 'Verifying payment…';
            }

            try {
                const resp = await fetch(apiUrl('/api/payments/verify'), {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: 'Bearer ' + session.access_token
                    },
                    body: JSON.stringify({ tx_ref: txRef })
                });
                const data = await resp.json().catch(() => null);

                if (resp.ok && data && data.ok && data.entitled) {
                    this.lastVerifyMessage = '';
                    setPendingTxRef('');
                    this.entitled = true;
                    this.plan = LOGIC.normalizePlan(data.plan || 'pro');
                    localStorage.setItem('tv_plan', this.plan);
                    this.paint();
                    this.closePaywall();
                    notify('Payment verified — welcome to TradeVault Journal!', 'success');
                    if (opts.autoEnter && typeof window.tvEnterJournalAfterPayment === 'function') {
                        window.tvEnterJournalAfterPayment(opts.targetSection || this._activeTargetSection || 'journal');
                    }
                    return true;
                }

                const waitMsg = (data && data.error) || 'Payment is not confirmed yet. Wait a few seconds and try verifying again.';
                this.lastVerifyMessage = waitMsg;
                this._setPaywallAlert(waitMsg, 'error');
                notify(waitMsg, 'warning');
                return false;
            } catch (e) {
                const msg = 'Unable to confirm payment right now. Please try again.';
                this.lastVerifyMessage = msg;
                this._setPaywallAlert(msg, 'error');
                notify(msg, 'error');
                return false;
            } finally {
                if (verifyBtn) {
                    verifyBtn.disabled = false;
                    verifyBtn.textContent = "I've Paid — Verify & Enter Journal";
                }
            }
        },

        async redeemCode() {
            const input = document.getElementById('tvPaywallCodeInput');
            const btn = document.getElementById('tvPaywallRedeemBtn');
            const code = input ? input.value.trim().toUpperCase() : '';
            if (!code) {
                this._setPaywallAlert('Enter an access code first.', 'error');
                return;
            }
            const session = await this._getSessionInfo();
            if (!session || !session.access_token) {
                location.href = 'auth.html?next=' + encodeURIComponent('index.html#' + (this._activeTargetSection || 'journal'));
                return;
            }
            if (btn) {
                btn.disabled = true;
                btn.textContent = 'Checking…';
            }
            this._setPaywallAlert('', 'info');
            try {
                let serverHandled = false;
                try {
                    const resp = await fetch(apiUrl('/api/payments/redeem'), {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            Authorization: 'Bearer ' + session.access_token
                        },
                        body: JSON.stringify({ code })
                    });
                    const srv = await resp.json().catch(() => null);
                    if (resp.ok && srv && srv.ok && srv.entitled) {
                        this.entitled = true;
                        this.plan = LOGIC.normalizePlan(srv.plan || 'pro');
                        localStorage.setItem('tv_plan', this.plan);
                        this.paint();
                        this.closePaywall();
                        notify('Access activated — opening Journal!', 'success');
                        if (typeof window.tvEnterJournalAfterPayment === 'function') {
                            window.tvEnterJournalAfterPayment(this._activeTargetSection || 'journal');
                        }
                        return;
                    }
                    if (srv && srv.code === 'ALREADY_USED') {
                        this._setPaywallAlert(srv.error || 'This access code has already been redeemed.', 'error');
                        return;
                    }
                    if (resp.status === 429) {
                        this._setPaywallAlert((srv && srv.error) || 'Too many attempts. Wait a moment and try again.', 'error');
                        return;
                    }
                    if (srv && srv.code && srv.code !== 'CODE_NOT_FOUND') {
                        serverHandled = true;
                        this._setPaywallAlert(srv.error || 'Invalid or already-used access code.', 'error');
                        return;
                    }
                } catch (e) {}

                if (!serverHandled && window.tvClient) {
                    const { data, error } = await tvClient.rpc('redeem_pro_code', { p_code: code });
                    if (error) {
                        this._setPaywallAlert('Invalid or already-used access code.', 'error');
                        return;
                    }
                    if (data === 'ok') {
                        const check = await this.refresh();
                        if (check.entitled) {
                            this.closePaywall();
                            notify('Access activated — opening Journal!', 'success');
                            if (typeof window.tvEnterJournalAfterPayment === 'function') {
                                window.tvEnterJournalAfterPayment(this._activeTargetSection || 'journal');
                            }
                            return;
                        }
                    }
                }
                this._setPaywallAlert('Invalid or already-used access code.', 'error');
            } catch (e) {
                this._setPaywallAlert('Could not redeem code right now.', 'error');
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = 'Activate';
                }
            }
        },

        showUpgrade(feature) {
            return this.showJournalPaywall({
                message: feature ? `${feature} requires Journal access.` : ''
            });
        }
    };

    window.tvPlan = tvPlan;

    function boot() {
        tvPlan.syncIdentity();
        tvPlan.hookIdentity();
        tvPlan.syncSwitcher();
        tvPlan.fetchPublicConfig();
        tvPlan.refresh();
    }

    window.addEventListener('tv-scope-changed', () => {
        tvPlan.entitled = false;
        tvPlan.plan = 'free';
        tvPlan.verifiedAt = 0;
        tvPlan.syncIdentity();
        tvPlan.syncSwitcher();
        tvPlan.refresh();
    });

    if (document.readyState === 'complete') setTimeout(boot, 120);
    else window.addEventListener('load', () => setTimeout(boot, 120));

    if (typeof dashboard !== 'undefined' && !dashboard.__planHooked) {
        dashboard.__planHooked = 1;
        const od = dashboard.loadDashboard.bind(dashboard);
        dashboard.loadDashboard = async function () {
            const r = await od();
            tvPlan.paint();
            tvPlan.syncSwitcher();
            return r;
        };
    }
})();
