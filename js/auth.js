// ============ TradeVault Auth (Multi-User Supabase: Password & Email Code OTP) ============
(function () {
    const $ = (id) => document.getElementById(id);
    const L = window.tvAuthLogic || {};

    function sanitizeNextTarget(raw) {
        if (typeof L.sanitizeNextTarget === 'function') return L.sanitizeNextTarget(raw);
        if (!raw || typeof raw !== 'string') return 'index.html#journal';
        const val = raw.trim();
        if (val === 'profile.html' || val === 'index.html' || val === 'index.html#journal') return val;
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
        let storedNext = '';
        try {
            storedNext = sessionStorage.getItem('tv_oauth_next') || '';
        } catch (e) {}
        const nextTarget = sanitizeNextTarget(params.get('next') || storedNext);
        let activeSession = null;
        let inRecovery = isRecoveryUrl();
        let inOtpStep = false;
        let emailCodeMode = false;
        let isSubmittingAuth = false;
        let oauthCallbackPending = typeof L.isOAuthCallbackUrl === 'function'
            ? L.isOAuthCallbackUrl(location.search, location.hash)
            : (location.search.includes('code=') || location.hash.includes('access_token='));

        let pendingOtp = null; // { email, type: 'signup'|'email', returnTab: 'login'|'signup', allowCreate: boolean, profileFields: object|null }
        let lastOtpSentAt = 0;
        let resendTimer = null;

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

        const syncLoginModeUI = () => {
            const pwGroup = $('loginPwGroup');
            const metaRow = $('loginMetaRow');
            const loginBtn = $('loginBtn');
            const toggleBtn = $('emailCodeToggleBtn');
            if (pwGroup) pwGroup.style.display = emailCodeMode ? 'none' : '';
            if ($('loginPassword')) $('loginPassword').required = !emailCodeMode;
            if (metaRow) metaRow.style.display = emailCodeMode ? 'none' : 'flex';
            if (loginBtn && !loginBtn.disabled) {
                loginBtn.dataset.label = emailCodeMode ? 'Send Verification Code' : 'Log In';
                loginBtn.textContent = loginBtn.dataset.label;
            }
            if (toggleBtn) {
                toggleBtn.textContent = emailCodeMode
                    ? 'Use email & password instead'
                    : 'Use a one-time email code instead';
            }
        };

        const showTab = (which) => {
            inRecovery = false;
            inOtpStep = false;
            if ($('authTabs')) $('authTabs').style.display = 'flex';
            if ($('recoveryForm')) $('recoveryForm').style.display = 'none';
            if ($('otpForm')) $('otpForm').style.display = 'none';
            if ($('tabLogin')) $('tabLogin').classList.toggle('active', which === 'login');
            if ($('tabSignup')) $('tabSignup').classList.toggle('active', which === 'signup');
            if ($('loginForm')) $('loginForm').style.display = which === 'login' ? 'flex' : 'none';
            if ($('signupForm')) $('signupForm').style.display = which === 'signup' ? 'flex' : 'none';
            syncLoginModeUI();
            hideAlerts();
        };

        const showRecoveryForm = () => {
            inRecovery = true;
            inOtpStep = false;
            if ($('activeSessionCard')) $('activeSessionCard').style.display = 'none';
            if ($('authTabs')) $('authTabs').style.display = 'none';
            if ($('loginForm')) $('loginForm').style.display = 'none';
            if ($('signupForm')) $('signupForm').style.display = 'none';
            if ($('otpForm')) $('otpForm').style.display = 'none';
            if ($('recoveryForm')) $('recoveryForm').style.display = 'flex';
            hideAlerts();
        };

        const updateResendButton = () => {
            const btn = $('resendOtpBtn');
            if (!btn) return;
            const rem = typeof L.getResendRemainingSeconds === 'function'
                ? L.getResendRemainingSeconds(lastOtpSentAt, Date.now(), 60)
                : 0;
            if (rem > 0) {
                btn.disabled = true;
                btn.textContent = `Resend code in ${rem}s`;
            } else {
                btn.disabled = false;
                btn.textContent = 'Resend code';
            }
        };

        const startResendCooldown = () => {
            lastOtpSentAt = Date.now();
            updateResendButton();
            if (resendTimer) clearInterval(resendTimer);
            resendTimer = setInterval(() => {
                const rem = typeof L.getResendRemainingSeconds === 'function'
                    ? L.getResendRemainingSeconds(lastOtpSentAt, Date.now(), 60)
                    : 0;
                updateResendButton();
                if (rem <= 0 && resendTimer) {
                    clearInterval(resendTimer);
                    resendTimer = null;
                }
            }, 1000);
        };

        const showOtpForm = (config) => {
            pendingOtp = config;
            inOtpStep = true;
            inRecovery = false;
            if ($('authTabs')) $('authTabs').style.display = 'none';
            if ($('loginForm')) $('loginForm').style.display = 'none';
            if ($('signupForm')) $('signupForm').style.display = 'none';
            if ($('recoveryForm')) $('recoveryForm').style.display = 'none';
            if ($('otpForm')) $('otpForm').style.display = 'flex';
            if ($('otpEmailDisplay')) $('otpEmailDisplay').textContent = config.email;
            if ($('otpCode')) {
                $('otpCode').value = '';
                setTimeout(() => { try { $('otpCode').focus(); } catch (e) {} }, 40);
            }
            startResendCooldown();
        };

        if ($('tabLogin')) $('tabLogin').onclick = () => showTab('login');
        if ($('tabSignup')) $('tabSignup').onclick = () => showTab('signup');
        if ($('recCancelBtn')) $('recCancelBtn').onclick = () => showTab('login');
        if ($('emailCodeToggleBtn')) {
            $('emailCodeToggleBtn').onclick = () => {
                emailCodeMode = !emailCodeMode;
                hideAlerts();
                syncLoginModeUI();
            };
        }
        if ($('otpBackBtn')) {
            $('otpBackBtn').onclick = () => {
                const backTab = pendingOtp && pendingOtp.returnTab ? pendingOtp.returnTab : 'login';
                pendingOtp = null;
                isSubmittingAuth = false;
                showTab(backTab);
            };
        }

        if (params.get('mode') === 'signup' || location.hash === '#signup') {
            showTab('signup');
        }
        if (inRecovery) {
            showRecoveryForm();
        }

        const urlErrDesc = params.get('error_description') || new URLSearchParams((location.hash || '').replace(/^#/, '')).get('error_description');
        if (urlErrDesc) {
            showError(urlErrDesc);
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

        const emailOk = (v) => typeof L.isValidEmail === 'function' ? L.isValidEmail(v) : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
        const pwOk = (v) => typeof L.isValidPassword === 'function' ? L.isValidPassword(v) : (v.length >= 8 && /\d/.test(v));
        const mapErr = (e) => typeof L.mapAuthErrorMessage === 'function' ? L.mapAuthErrorMessage(e) : ((e && e.message) || 'Authentication failed.');

        function setLoading(btn, on) {
            if (!btn) return;
            btn.disabled = on;
            if (on) {
                btn.dataset.label = btn.textContent;
                btn.textContent = 'Please wait…';
            } else {
                btn.textContent = btn.dataset.label || btn.textContent;
            }
        }

        async function bestEffortUpsertProfile(client, user, fields) {
            if (!client || !user) return;
            const meta = user.user_metadata || {};
            const prefix = user.email ? user.email.split('@')[0] : 'trader';
            const tz = (typeof Intl !== 'undefined' && Intl.DateTimeFormat)
                ? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
                : 'UTC';
            const payload = {
                id: user.id,
                email: user.email || (fields && fields.email) || '',
                username: (fields && fields.username) || meta.username || meta.preferred_username || prefix,
                full_name: (fields && fields.full_name) || meta.full_name || meta.name || '',
                preferred_currency: (fields && fields.preferred_currency) || 'USD',
                timezone: (fields && fields.timezone) || tz
            };
            const avUrl = (fields && fields.avatar_url) || meta.avatar_url || meta.picture || '';
            if (avUrl) payload.avatar_url = avUrl;
            try {
                for (let i = 0; i < 6; i++) {
                    const res = await client.from('profiles').upsert(payload, { onConflict: 'id' });
                    if (!res || !res.error) break;
                    const msg = String(res.error.message || '');
                    const m = msg.match(/Could not find the '([^']+)' column|column "([^"]+)" of relation "profiles" does not exist/i);
                    const badCol = m ? (m[1] || m[2]) : null;
                    if (badCol && Object.prototype.hasOwnProperty.call(payload, badCol)) {
                        delete payload[badCol];
                        continue;
                    }
                    break;
                }
            } catch (e) {}
        }

        async function completeAuthenticatedRedirect(client, user, profileFields) {
            if (user) {
                if (window.tvScope) window.tvScope.syncUser(user.id);
                const meta = user.user_metadata || {};
                const display = (profileFields && (profileFields.full_name || profileFields.username))
                    || meta.full_name || meta.name || meta.username
                    || (user.email ? user.email.split('@')[0] : '');
                if (display) localStorage.setItem('tv_name', display);
                await bestEffortUpsertProfile(client, user, profileFields || {});
            }
            applyPersistencePreference(!$('rememberMe') || $('rememberMe').checked);
            try { sessionStorage.removeItem('tv_oauth_next'); } catch (e) {}
            location.href = nextTarget;
        }

        async function renderActiveSession(client, session) {
            activeSession = session || null;
            const card = $('activeSessionCard');
            if (!card) return;
            if (!session || !session.user || inRecovery || inOtpStep) {
                card.style.display = 'none';
                return;
            }
            if (oauthCallbackPending) {
                oauthCallbackPending = false;
                await completeAuthenticatedRedirect(client, session.user, null);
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

            const displayName = (prof && (prof.full_name || prof.username)) || meta.full_name || meta.name || meta.username || (user.email ? user.email.split('@')[0] : 'Trader');
            const handle = (prof && prof.username) || meta.username || '';
            const labelName = handle && handle !== displayName ? `${displayName} (@${handle})` : displayName;

            if ($('activeSessName')) $('activeSessName').textContent = labelName;
            if ($('activeSessEmail')) $('activeSessEmail').textContent = user.email || '';
            if ($('continueSessionBtn')) $('continueSessionBtn').textContent = `Continue as ${displayName}`;

            const av = $('activeSessAvatar');
            if (av) {
                av.replaceChildren();
                const rawUrl = (prof && prof.avatar_url) || meta.avatar_url || meta.picture || '';
                const safeUrl = (typeof tvSafeAvatarUrl === 'function') ? tvSafeAvatarUrl(rawUrl) : '';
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
                showSuccess('Signed out. Enter credentials below.');
            };
        }

        // ---- Login (Password OR One-Time Email Code) ----
        $('loginForm').onsubmit = async (e) => {
            e.preventDefault();
            hideAlerts();
            const btn = $('loginBtn');
            const email = typeof L.normalizeEmail === 'function' ? L.normalizeEmail($('loginEmail').value) : $('loginEmail').value.trim();
            if (!emailOk(email)) return showError('Enter a valid email address.');

            if (emailCodeMode) {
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
                const { error } = await client.auth.signInWithOtp({
                    email,
                    options: {
                        shouldCreateUser: true,
                        emailRedirectTo: typeof L.buildOAuthRedirectUrl === 'function'
                            ? L.buildOAuthRedirectUrl(location.origin, location.pathname)
                            : undefined
                    }
                });
                setLoading(btn, false);
                if (error) {
                    isSubmittingAuth = false;
                    return showError(mapErr(error));
                }
                showOtpForm({
                    email,
                    type: 'email',
                    returnTab: 'login',
                    allowCreate: true,
                    profileFields: null
                });
                showSuccess(`Verification code sent to ${email}.`);
                return;
            }

            const password = $('loginPassword').value;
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
                if (String(error.message || '').toLowerCase().includes('email not confirmed')) {
                    try {
                        await client.auth.resend({ type: 'signup', email });
                    } catch (resendErr) {}
                    showOtpForm({
                        email,
                        type: 'signup',
                        returnTab: 'login',
                        allowCreate: false,
                        profileFields: null
                    });
                    showSuccess(`Your email isn't verified yet. We sent a fresh code to ${email}.`);
                    return;
                }
                isSubmittingAuth = false;
                return showError(mapErr(error));
            }

            await completeAuthenticatedRedirect(client, data ? data.user : null, null);
        };

        // ---- Sign Up (always sends verification code to a new email) ----
        $('signupForm').onsubmit = async (e) => {
            e.preventDefault();
            hideAlerts();
            const btn = $('signupBtn');
            const fullName = $('suName').value.trim();
            const username = $('suUsername').value.trim();
            const email = typeof L.normalizeEmail === 'function' ? L.normalizeEmail($('suEmail').value) : $('suEmail').value.trim();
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
            const profileFields = {
                email,
                username,
                full_name: fullName,
                timezone: tz,
                preferred_currency: 'USD'
            };

            isSubmittingAuth = true;
            const { data, error } = await client.auth.signUp({
                email,
                password,
                options: {
                    data: { username, full_name: fullName },
                    emailRedirectTo: typeof L.buildOAuthRedirectUrl === 'function'
                        ? L.buildOAuthRedirectUrl(location.origin, location.pathname)
                        : undefined
                }
            });
            if (error) {
                setLoading(btn, false);
                isSubmittingAuth = false;
                return showError(mapErr(error));
            }

            const isDuplicate = typeof L.isDuplicateSignupUser === 'function'
                ? L.isDuplicateSignupUser(data && data.user)
                : (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0);
            if (isDuplicate) {
                setLoading(btn, false);
                isSubmittingAuth = false;
                return showError('An account with this email already exists. Log in instead.');
            }

            if (data && data.session && data.user) {
                // Auto-confirm was active on the server; still send an email OTP code before entering
                await bestEffortUpsertProfile(client, data.user, profileFields);
                try { await client.auth.signOut(); } catch (err) {}
                const { error: otpErr } = await client.auth.signInWithOtp({
                    email,
                    options: { shouldCreateUser: false }
                });
                setLoading(btn, false);
                if (otpErr) {
                    isSubmittingAuth = false;
                    return showError(mapErr(otpErr));
                }
                showOtpForm({
                    email,
                    type: 'email',
                    returnTab: 'signup',
                    allowCreate: false,
                    profileFields
                });
                showSuccess(`Verification code sent to ${email}. Enter it below to finish signing in.`);
                return;
            }

            setLoading(btn, false);
            showOtpForm({
                email,
                type: 'signup',
                returnTab: 'signup',
                allowCreate: false,
                profileFields
            });
            showSuccess(`Verification code sent to ${email}.`);
        };

        // ---- OTP Verification Submit ----
        if ($('otpForm')) {
            $('otpForm').onsubmit = async (e) => {
                e.preventDefault();
                hideAlerts();
                if (!pendingOtp) return showTab('login');
                const code = typeof L.normalizeOtpCode === 'function'
                    ? L.normalizeOtpCode($('otpCode').value)
                    : $('otpCode').value.replace(/[\s-]+/g, '').trim();
                const codeValid = typeof L.isValidOtpCode === 'function'
                    ? L.isValidOtpCode(code)
                    : /^[A-Za-z0-9]{6,8}$/.test(code);
                if (!codeValid) return showError('Enter the 6-digit verification code sent to your email.');

                const btn = $('verifyOtpBtn');
                setLoading(btn, true);
                const client = await waitForClient(3000);
                if (!client) {
                    setLoading(btn, false);
                    return showError('Authentication service unavailable right now. Refresh and try again.');
                }

                isSubmittingAuth = true;
                let res = await client.auth.verifyOtp({
                    email: pendingOtp.email,
                    token: code,
                    type: pendingOtp.type || 'signup'
                });
                if (res && res.error && pendingOtp.type === 'signup') {
                    const fallbackRes = await client.auth.verifyOtp({
                        email: pendingOtp.email,
                        token: code,
                        type: 'email'
                    });
                    if (fallbackRes && !fallbackRes.error) res = fallbackRes;
                }

                setLoading(btn, false);
                if (!res || res.error) {
                    isSubmittingAuth = false;
                    return showError(mapErr(res ? res.error : new Error('Invalid code')));
                }

                const user = res.data && res.data.user ? res.data.user : null;
                await completeAuthenticatedRedirect(client, user, pendingOtp.profileFields || null);
            };
        }

        // ---- Resend OTP Code ----
        if ($('resendOtpBtn')) {
            $('resendOtpBtn').onclick = async () => {
                hideAlerts();
                if (!pendingOtp) return;
                const client = await waitForClient(3000);
                if (!client) return showError('Authentication service unavailable right now. Refresh and try again.');

                const btn = $('resendOtpBtn');
                btn.disabled = true;
                let err = null;
                if (pendingOtp.type === 'signup') {
                    const r = await client.auth.resend({ type: 'signup', email: pendingOtp.email });
                    err = r && r.error ? r.error : null;
                } else {
                    const r = await client.auth.signInWithOtp({
                        email: pendingOtp.email,
                        options: { shouldCreateUser: !!pendingOtp.allowCreate }
                    });
                    err = r && r.error ? r.error : null;
                }
                if (err) {
                    btn.disabled = false;
                    return showError(mapErr(err));
                }
                startResendCooldown();
                showSuccess(`New verification code sent to ${pendingOtp.email}.`);
            };
        }

        $('forgotBtn').onclick = async () => {
            hideAlerts();
            const email = typeof L.normalizeEmail === 'function' ? L.normalizeEmail($('loginEmail').value) : $('loginEmail').value.trim();
            if (!emailOk(email)) return showError('Type your email in the field first, then tap "Forgot password?".');
            const client = await waitForClient(3000);
            if (!client) return showError('Authentication service unavailable right now. Refresh and try again.');
            const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/auth.html' });
            if (error) return showError(mapErr(error));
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
                if (error) return showError(mapErr(error));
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
                } else if (session && !inRecovery && !inOtpStep) {
                    renderActiveSession(client, session);
                }
            });

            try {
                const { data } = await client.auth.getSession();
                if (data && data.session && !inRecovery && !inOtpStep) {
                    await renderActiveSession(client, data.session);
                } else if (window.tvScope && !inRecovery && !inOtpStep) {
                    window.tvScope.syncUser(null);
                }
            } catch (e) {}
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', authPageInit);
    else authPageInit();
})();
