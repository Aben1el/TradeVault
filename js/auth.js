// ============ TradeVault Auth (Multi-User Supabase) ============
(function () {
    const $ = (id) => document.getElementById(id);

    function sanitizeNextTarget(raw) {
        if (!raw || typeof raw !== 'string') return 'index.html#journal';
        const val = raw.trim();
        if (val === 'profile.html') return 'profile.html';
        if (val === 'index.html' || val === 'index.html#journal') return val;
        return 'index.html#journal';
    }

    function waitForClient(timeoutMs = 3000) {
        if (window.tvClient) return Promise.resolve(window.tvClient);
        return new Promise((resolve) => {
            const onReady = () => {
                clearTimeout(timer);
                resolve(window.tvClient || null);
            };
            const timer = setTimeout(() => {
                window.removeEventListener('tv-client-ready', onReady);
                resolve(window.tvClient || null);
            }, timeoutMs);
            window.addEventListener('tv-client-ready', onReady, { once: true });
        });
    }

    function applyPersistencePreference(remember) {
        try {
            if (!remember) {
                localStorage.setItem('tv_session_only', '1');
                sessionStorage.setItem('tv_session_alive', '1');
            } else {
                localStorage.removeItem('tv_session_only');
                sessionStorage.removeItem('tv_session_alive');
            }
        } catch (e) {}
    }

    function isRecoveryUrl() {
        const hash = location.hash || '';
        const search = location.search || '';
        return hash.includes('type=recovery') || search.includes('type=recovery');
    }

    function authPageInit() {
        if (authPageInit.done) return;
        if (!$('loginForm')) return;
        authPageInit.done = true;

        const params = new URLSearchParams(location.search);
        const nextTarget = sanitizeNextTarget(params.get('next'));
        let activeSession = null;
        let inRecovery = isRecoveryUrl();
        let isSubmittingAuth = false;

        const showError = (msg) => {
            const errEl = $('authError');
            const okEl = $('authSuccess');
            if (errEl) { errEl.textContent = msg; errEl.style.display = 'block'; }
            if (okEl) okEl.style.display = 'none';
        };
        const showSuccess = (msg) => {
            const errEl = $('authError');
            const okEl = $('authSuccess');
            if (okEl) { okEl.textContent = msg; okEl.style.display = 'block'; }
            if (errEl) errEl.style.display = 'none';
        };
        const hideAlerts = () => {
            if ($('authError')) $('authError').style.display = 'none';
            if ($('authSuccess')) $('authSuccess').style.display = 'none';
        };

        const showTab = (which) => {
            inRecovery = false;
            if ($('authTabs')) $('authTabs').style.display = 'flex';
            if ($('recoveryForm')) $('recoveryForm').style.display = 'none';
            if ($('tabLogin')) $('tabLogin').classList.toggle('active', which === 'login');
            if ($('tabSignup')) $('tabSignup').classList.toggle('active', which === 'signup');
            if ($('loginForm')) $('loginForm').style.display = which === 'login' ? 'flex' : 'none';
            if ($('signupForm')) $('signupForm').style.display = which === 'signup' ? 'flex' : 'none';
            hideAlerts();
        };

        const showRecoveryForm = () => {
            inRecovery = true;
            if ($('activeSessionCard')) $('activeSessionCard').style.display = 'none';
            if ($('authTabs')) $('authTabs').style.display = 'none';
            if ($('loginForm')) $('loginForm').style.display = 'none';
            if ($('signupForm')) $('signupForm').style.display = 'none';
            if ($('recoveryForm')) $('recoveryForm').style.display = 'flex';
            hideAlerts();
        };

        if ($('tabLogin')) $('tabLogin').onclick = () => showTab('login');
        if ($('tabSignup')) $('tabSignup').onclick = () => showTab('signup');
        if ($('recCancelBtn')) $('recCancelBtn').onclick = () => showTab('login');

        if (params.get('mode') === 'signup' || location.hash === '#signup') {
            showTab('signup');
        }
        if (inRecovery) {
            showRecoveryForm();
        }

        document.querySelectorAll('.pw-toggle').forEach((btn) => {
            btn.onclick = () => {
                const input = $(btn.dataset.target);
                if (!input) return;
                const showing = input.type === 'text';
                input.type = showing ? 'password' : 'text';
                btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
            };
        });

        const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
        const pwOk = (v) => v.length >= 8 && /\d/.test(v);

        function setLoading(btn, on) {
            if (!btn) return;
            btn.disabled = on;
            btn.dataset.label = btn.dataset.label || btn.textContent;
            btn.textContent = on ? 'Please wait…' : btn.dataset.label;
        }

        async function renderActiveSession(client, session) {
            activeSession = session || null;
            const card = $('activeSessionCard');
            if (!card) return;
            if (!session || !session.user || inRecovery) {
                card.style.display = 'none';
                return;
            }
            const user = session.user;
            if (window.tvScope) window.tvScope.syncUser(user.id);

            const meta = user.user_metadata || {};
            let prof = null;
            try {
                const { data } = await client.from('profiles').select('username, full_name, avatar_url').eq('id', user.id).maybeSingle();
                prof = data;
            } catch (e) {}

            const displayName = (prof && (prof.full_name || prof.username)) || meta.full_name || meta.username || (user.email ? user.email.split('@')[0] : 'Trader');
            const handle = (prof && prof.username) || meta.username || '';
            const labelName = handle && handle !== displayName ? `${displayName} (@${handle})` : displayName;

            if ($('activeSessName')) $('activeSessName').textContent = labelName;
            if ($('activeSessEmail')) $('activeSessEmail').textContent = user.email || '';
            if ($('continueSessionBtn')) $('continueSessionBtn').textContent = `Continue as ${displayName}`;

            const av = $('activeSessAvatar');
            if (av) {
                av.innerHTML = '';
                const safeUrl = (prof && typeof tvSafeAvatarUrl === 'function') ? tvSafeAvatarUrl(prof.avatar_url) : '';
                if (safeUrl) {
                    const img = document.createElement('img');
                    img.src = safeUrl;
                    img.alt = displayName;
                    img.onerror = () => { av.textContent = displayName.charAt(0).toUpperCase(); };
                    av.appendChild(img);
                } else {
                    av.textContent = displayName.charAt(0).toUpperCase();
                }
            }
            card.style.display = 'block';
        }

        if ($('continueSessionBtn')) {
            $('continueSessionBtn').onclick = () => {
                location.href = nextTarget;
            };
        }

        if ($('switchSessionBtn')) {
            $('switchSessionBtn').onclick = async () => {
                hideAlerts();
                const btn = $('switchSessionBtn');
                setLoading(btn, true);
                const client = await waitForClient(2500);
                if (window.tvScope) window.tvScope.handleLogout();
                if (client) {
                    try { await client.auth.signOut(); } catch (e) {}
                }
                if (typeof window.tvClearSupabaseTokens === 'function') window.tvClearSupabaseTokens();
                activeSession = null;
                if ($('activeSessionCard')) $('activeSessionCard').style.display = 'none';
                setLoading(btn, false);
                showSuccess('Signed out. Enter credentials below to sign in or create another account.');
            };
        }

        async function bestEffortUpsertProfile(client, user, fields) {
            if (!client || !user) return;
            try {
                await client.from('profiles').upsert({
                    id: user.id,
                    email: user.email || fields.email || '',
                    username: fields.username,
                    full_name: fields.full_name,
                    preferred_currency: fields.preferred_currency || 'USD',
                    timezone: fields.timezone || 'UTC'
                }, { onConflict: 'id' });
            } catch (e) {}
        }

        $('loginForm').onsubmit = async (e) => {
            e.preventDefault();
            hideAlerts();
            const btn = $('loginBtn');
            const email = $('loginEmail').value.trim();
            const password = $('loginPassword').value;
            if (!emailOk(email)) return showError('Enter a valid email address.');
            if (!password) return showError('Enter your password.');

            setLoading(btn, true);
            const client = await waitForClient(3000);
            if (!client) {
                setLoading(btn, false);
                return showError('Authentication service unavailable right now. Refresh and try again.');
            }

            if (activeSession) {
                try { await client.auth.signOut(); } catch (err) {}
                if (typeof window.tvClearSupabaseTokens === 'function') window.tvClearSupabaseTokens();
                activeSession = null;
            }
            if (window.tvScope) window.tvScope.prepareFreshAuth();

            isSubmittingAuth = true;
            const { data, error } = await client.auth.signInWithPassword({ email, password });
            setLoading(btn, false);
            if (error) {
                isSubmittingAuth = false;
                return showError(error.message && error.message.includes('Invalid') ? 'Incorrect email or password.' : (error.message || 'Sign in failed.'));
            }

            if (data && data.user) {
                if (window.tvScope) window.tvScope.syncUser(data.user.id);
                const meta = data.user.user_metadata || {};
                if (meta.full_name || meta.username) {
                    localStorage.setItem('tv_name', meta.full_name || meta.username);
                }
            }
            applyPersistencePreference(!$('rememberMe') || $('rememberMe').checked);
            location.href = nextTarget;
        };

        $('signupForm').onsubmit = async (e) => {
            e.preventDefault();
            hideAlerts();
            const btn = $('signupBtn');
            const fullName = $('suName').value.trim();
            const username = $('suUsername').value.trim();
            const email = $('suEmail').value.trim();
            const password = $('suPassword').value;
            const confirm = $('suConfirm').value;

            if (fullName.length < 2) return showError('Please enter your full name.');
            if (username.length < 3) return showError('Username must be at least 3 characters.');
            if (!emailOk(email)) return showError('Enter a valid email address.');
            if (!pwOk(password)) return showError('Password must be 8+ characters and include a number.');
            if (password !== confirm) return showError('Passwords do not match.');

            setLoading(btn, true);
            const client = await waitForClient(3000);
            if (!client) {
                setLoading(btn, false);
                return showError('Authentication service unavailable right now. Refresh and try again.');
            }

            if (activeSession) {
                try { await client.auth.signOut(); } catch (err) {}
                if (typeof window.tvClearSupabaseTokens === 'function') window.tvClearSupabaseTokens();
                activeSession = null;
            }
            if (window.tvScope) window.tvScope.prepareFreshAuth();

            const tz = (typeof Intl !== 'undefined' && Intl.DateTimeFormat)
                ? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
                : 'UTC';

            isSubmittingAuth = true;
            const { data, error } = await client.auth.signUp({
                email,
                password,
                options: { data: { username, full_name: fullName } }
            });
            setLoading(btn, false);
            if (error) {
                isSubmittingAuth = false;
                return showError(error.message || 'Could not create account.');
            }

            if (data && data.session && data.user) {
                if (window.tvScope) window.tvScope.syncUser(data.user.id);
                localStorage.setItem('tv_name', fullName || username);
                applyPersistencePreference(true);
                await bestEffortUpsertProfile(client, data.user, {
                    email,
                    username,
                    full_name: fullName,
                    timezone: tz,
                    preferred_currency: 'USD'
                });
                location.href = nextTarget;
            } else {
                isSubmittingAuth = false;
                showTab('login');
                if ($('loginEmail')) $('loginEmail').value = email;
                showSuccess('Account created! Check your email to confirm, then log in.');
            }
        };

        $('forgotBtn').onclick = async () => {
            hideAlerts();
            const email = $('loginEmail').value.trim();
            if (!emailOk(email)) return showError('Type your email in the field first, then tap "Forgot password?".');
            const client = await waitForClient(3000);
            if (!client) return showError('Authentication service unavailable right now. Refresh and try again.');
            const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/auth.html' });
            if (error) return showError(error.message);
            showSuccess('Password reset email sent. Check your inbox.');
        };

        if ($('recoveryForm')) {
            $('recoveryForm').onsubmit = async (e) => {
                e.preventDefault();
                hideAlerts();
                const pw = $('recPassword').value;
                const conf = $('recConfirm').value;
                if (!pwOk(pw)) return showError('Password must be 8+ characters and include a number.');
                if (pw !== conf) return showError('Passwords do not match.');
                const btn = $('recoveryBtn');
                setLoading(btn, true);
                const client = await waitForClient(3000);
                if (!client) {
                    setLoading(btn, false);
                    return showError('Authentication service unavailable right now. Refresh and try again.');
                }
                const { error } = await client.auth.updateUser({ password: pw });
                setLoading(btn, false);
                if (error) return showError(error.message || 'Could not update password.');
                inRecovery = false;
                if (history.replaceState) history.replaceState(null, '', location.pathname + (params.get('next') ? `?next=${encodeURIComponent(params.get('next'))}` : ''));
                showTab('login');
                showSuccess('Password updated! You can continue to your journal now.');
                const { data } = await client.auth.getSession();
                if (data && data.session) renderActiveSession(client, data.session);
            };
        }

        // Bind auth session state once Supabase client is ready
        waitForClient(3500).then(async (client) => {
            if (!client) {
                if ($('configWarning')) $('configWarning').style.display = 'block';
                if (window.tvScope) window.tvScope.syncUser(null);
                return;
            }
            if ($('configWarning')) $('configWarning').style.display = 'none';

            client.auth.onAuthStateChange((event, session) => {
                if (isSubmittingAuth) return;
                if (event === 'PASSWORD_RECOVERY') {
                    showRecoveryForm();
                } else if (event === 'SIGNED_OUT') {
                    activeSession = null;
                    if ($('activeSessionCard')) $('activeSessionCard').style.display = 'none';
                    if (window.tvScope) window.tvScope.syncUser(null);
                } else if (session && !inRecovery) {
                    renderActiveSession(client, session);
                }
            });

            try {
                const { data } = await client.auth.getSession();
                if (data && data.session && !inRecovery) {
                    await renderActiveSession(client, data.session);
                } else if (window.tvScope && !inRecovery) {
                    window.tvScope.syncUser(null);
                }
            } catch (e) {}
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', authPageInit);
    else authPageInit();
})();
