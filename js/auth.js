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
        let awaitingEmailConfirmation = false;
        let isSubmittingAuth = false;
        let oauthCallbackPending = typeof L.isOAuthCallbackUrl === 'function'
            ? L.isOAuthCallbackUrl(location.search, location.hash)
            : (location.search.includes('code=') || location.hash.includes('access_token='));
        const urlConfirmChallengeId = (params.get('confirm') || '').trim();

        let pendingOtp = null; // { email, flow: 'login'|'signup', type: 'signup'|'email', returnTab: 'login'|'signup', allowCreate: boolean, profileFields: object|null }
        let lastOtpSentAt = 0;
        let resendTimer = null;
        let handoffChallenge = null; // { challengeId, pollSecret } kept strictly in memory
        let handoffPollTimer = null;
        let handoffPollInFlight = false;
        let handoffCompletedOnce = false;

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

        const stopHandoffPolling = () => {
            if (handoffPollTimer) {
                clearInterval(handoffPollTimer);
                handoffPollTimer = null;
            }
            handoffPollInFlight = false;
            handoffChallenge = null;
        };

        const setOtpCodeExpanded = (expanded) => {
            const sec = $('otpCodeSection');
            const toggle = $('otpCodeToggleBtn');
            if (sec) sec.style.display = expanded ? 'flex' : 'none';
            if (toggle) {
                toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
                toggle.textContent = expanded ? 'Hide 6-digit code input' : 'Have a 6-digit code instead?';
            }
            if (expanded && $('otpCode')) {
                setTimeout(() => { try { $('otpCode').focus(); } catch (e) {} }, 40);
            }
        };

        const buildEmailRedirectWithChallenge = (challengeId) => {
            const base = typeof L.buildOAuthRedirectUrl === 'function'
                ? L.buildOAuthRedirectUrl(location.origin, location.pathname)
                : `${location.origin}${location.pathname}`;
            if (!challengeId) return base;
            const sep = base.includes('?') ? '&' : '?';
            return `${base}${sep}confirm=${encodeURIComponent(challengeId)}`;
        };

        const createAuthHandoff = async (email) => {
            try {
                const resp = await fetch('/api/auth-handoff/create', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email })
                });
                if (!resp.ok) return null;
                const data = await resp.json();
                if (data && data.ok && data.challengeId && data.pollSecret) {
                    return { challengeId: data.challengeId, pollSecret: data.pollSecret };
                }
            } catch (e) {}
            return null;
        };

        const completeAuthHandoff = async (session, challengeId) => {
            if (handoffCompletedOnce || !session || !session.access_token || !session.refresh_token) return;
            handoffCompletedOnce = true;
            const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = controller ? setTimeout(() => controller.abort(), 2500) : null;
            try {
                await fetch('/api/auth-handoff/complete', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    keepalive: true,
                    signal: controller ? controller.signal : undefined,
                    body: JSON.stringify({
                        challengeId: challengeId || '',
                        access_token: session.access_token,
                        refresh_token: session.refresh_token
                    })
                });
            } catch (e) {} finally {
                if (timer) clearTimeout(timer);
            }
        };

        const startHandoffPolling = (client, challenge) => {
            stopHandoffPolling();
            if (!challenge || !challenge.challengeId || !challenge.pollSecret) return;
            handoffChallenge = challenge;

            const pollOnce = async () => {
                if (!inOtpStep || !pendingOtp || !handoffChallenge || handoffPollInFlight) return;
                handoffPollInFlight = true;
                try {
                    const resp = await fetch('/api/auth-handoff/poll', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            challengeId: handoffChallenge.challengeId,
                            pollSecret: handoffChallenge.pollSecret
                        })
                    });
                    if (!resp.ok) {
                        if (resp.status === 401 || resp.status === 400) stopHandoffPolling();
                        return;
                    }
                    const data = await resp.json();
                    if (!data || !inOtpStep || !pendingOtp) return;
                    if (data.status === 'expired') {
                        stopHandoffPolling();
                        if ($('otpWaitLabel')) $('otpWaitLabel').textContent = 'Confirmation link expired — tap Resend email below.';
                        return;
                    }
                    if (data.status === 'confirmed' && data.access_token && data.refresh_token) {
                        stopHandoffPolling();
                        awaitingEmailConfirmation = false;
                        isSubmittingAuth = true;
                        if ($('otpWaitLabel')) $('otpWaitLabel').textContent = 'Confirmed! Signing you in…';
                        const activeClient = client || await waitForClient(3000);
                        if (!activeClient) {
                            isSubmittingAuth = false;
                            return showError('Authentication service unavailable right now. Refresh and try again.');
                        }
                        const { data: sessData, error: sessErr } = await activeClient.auth.setSession({
                            access_token: data.access_token,
                            refresh_token: data.refresh_token
                        });
                        if (sessErr) {
                            isSubmittingAuth = false;
                            return showError(mapErr(sessErr));
                        }
                        const confirmedUser = (sessData && sessData.user) || (sessData && sessData.session && sessData.session.user) || null;
                        await completeAuthenticatedRedirect(activeClient, confirmedUser, pendingOtp.profileFields || null);
                    }
                } catch (e) {
                    // Transient network hiccup — keep polling on next tick
                } finally {
                    handoffPollInFlight = false;
                }
            };

            handoffPollTimer = setInterval(pollOnce, 1800);
        };

        const sendServerVerificationCode = async (payload, purpose) => {
            const body = { purpose: purpose === 'signup' ? 'signup' : 'login' };
            if (payload && payload.email && payload.password) {
                body.email = payload.email;
                body.password = payload.password;
            } else if (payload && payload.access_token && payload.refresh_token) {
                body.access_token = payload.access_token;
                body.refresh_token = payload.refresh_token;
            } else {
                return { ok: false, error: 'Could not start verification session. Please try again.' };
            }
            try {
                const resp = await fetch('/api/auth-code/send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                });
                const data = await resp.json().catch(() => null);
                if (!resp.ok || !data || !data.ok) {
                    return {
                        ok: false,
                        code: (data && data.code) || '',
                        error: (data && data.error) || 'Could not send verification code right now.'
                    };
                }
                return {
                    ok: true,
                    challengeId: data.challengeId,
                    challengeSecret: data.challengeSecret,
                    email: data.email || ''
                };
            } catch (e) {
                return { ok: false, error: 'Unable to reach verification server. Please try again.' };
            }
        };

        const resendServerVerificationCode = async (serverChallenge) => {
            if (!serverChallenge || !serverChallenge.challengeId || !serverChallenge.challengeSecret) {
                return { ok: false, error: 'Verification session expired. Go back and log in again.' };
            }
            try {
                const resp = await fetch('/api/auth-code/resend', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        challengeId: serverChallenge.challengeId,
                        challengeSecret: serverChallenge.challengeSecret
                    })
                });
                const data = await resp.json().catch(() => null);
                if (!resp.ok || !data || !data.ok) {
                    return { ok: false, error: (data && data.error) || 'Could not resend verification code.' };
                }
                return { ok: true };
            } catch (e) {
                return { ok: false, error: 'Unable to reach verification server. Please try again.' };
            }
        };

        const verifyServerVerificationCode = async (serverChallenge, code) => {
            if (!serverChallenge || !serverChallenge.challengeId || !serverChallenge.challengeSecret) {
                return { ok: false, error: 'Verification session expired. Go back and log in again.' };
            }
            try {
                const resp = await fetch('/api/auth-code/verify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        challengeId: serverChallenge.challengeId,
                        challengeSecret: serverChallenge.challengeSecret,
                        code
                    })
                });
                const data = await resp.json().catch(() => null);
                if (!resp.ok || !data || !data.ok) {
                    return { ok: false, error: (data && data.error) || 'Invalid or expired code.' };
                }
                return {
                    ok: true,
                    access_token: data.access_token,
                    refresh_token: data.refresh_token
                };
            } catch (e) {
                return { ok: false, error: 'Unable to reach verification server. Please try again.' };
            }
        };

        const showTab = (which) => {
            inRecovery = false;
            inOtpStep = false;
            stopHandoffPolling();
            if ($('authTabs')) $('authTabs').style.display = 'flex';
            if ($('recoveryForm')) $('recoveryForm').style.display = 'none';
            if ($('otpForm')) $('otpForm').style.display = 'none';
            if ($('tabLogin')) $('tabLogin').classList.toggle('active', which === 'login');
            if ($('tabSignup')) $('tabSignup').classList.toggle('active', which === 'signup');
            if ($('loginForm')) $('loginForm').style.display = which === 'login' ? 'flex' : 'none';
            if ($('signupForm')) $('signupForm').style.display = which === 'signup' ? 'flex' : 'none';
            hideAlerts();
        };

        const showRecoveryForm = () => {
            inRecovery = true;
            inOtpStep = false;
            stopHandoffPolling();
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
                ? L.getResendRemainingSeconds(lastOtpSentAt, Date.now(), 45)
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
                    ? L.getResendRemainingSeconds(lastOtpSentAt, Date.now(), 45)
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
            awaitingEmailConfirmation = false;
            hideAlerts();
            const copy = typeof L.getOtpPromptCopy === 'function'
                ? L.getOtpPromptCopy(config.flow || config.returnTab || 'signup')
                : {
                    title: config.flow === 'login' ? "Confirm it’s you" : 'Verify your email',
                    subPrefix: config.flow === 'login' ? 'We sent a confirmation email to' : 'We sent a verification email to',
                    submitLabel: config.flow === 'login' ? 'Verify & Log In' : 'Verify & Continue',
                    backLabel: config.flow === 'login' ? '← Back to Log In' : '← Use a different email'
                };
            if ($('activeSessionCard')) $('activeSessionCard').style.display = 'none';
            if ($('authTabs')) $('authTabs').style.display = 'none';
            if ($('loginForm')) $('loginForm').style.display = 'none';
            if ($('signupForm')) $('signupForm').style.display = 'none';
            if ($('recoveryForm')) $('recoveryForm').style.display = 'none';
            if ($('otpForm')) $('otpForm').style.display = 'flex';
            if ($('otpTitle')) $('otpTitle').textContent = copy.title;
            if ($('otpSubPrefix')) $('otpSubPrefix').textContent = config.mode === 'server-code' ? 'We sent a 6-digit code to' : copy.subPrefix;
            if ($('otpEmailDisplay')) $('otpEmailDisplay').textContent = config.email;
            if ($('verifyOtpBtn')) {
                $('verifyOtpBtn').dataset.label = copy.submitLabel;
                $('verifyOtpBtn').textContent = copy.submitLabel;
            }
            if ($('otpBackBtn')) $('otpBackBtn').textContent = copy.backLabel;
            if ($('otpCode')) {
                $('otpCode').value = '';
                setTimeout(() => { try { $('otpCode').focus(); } catch (e) {} }, 40);
            }
            startResendCooldown();
            if (config.challenge) {
                startHandoffPolling(config.client || null, config.challenge);
            }
            setTimeout(() => {
                if (inOtpStep && pendingOtp && pendingOtp.email === config.email) {
                    isSubmittingAuth = false;
                    awaitingEmailConfirmation = true;
                }
            }, 250);
        };

        if ($('otpCode')) {
            $('otpCode').addEventListener('input', () => {
                const cleaned = $('otpCode').value.replace(/\D+/g, '').slice(0, 6);
                if ($('otpCode').value !== cleaned) $('otpCode').value = cleaned;
            });
        }

        window.addEventListener('beforeunload', stopHandoffPolling);

        if ($('tabLogin')) $('tabLogin').onclick = () => showTab('login');
        if ($('tabSignup')) $('tabSignup').onclick = () => showTab('signup');
        if ($('recCancelBtn')) $('recCancelBtn').onclick = () => showTab('login');
        if ($('otpBackBtn')) {
            $('otpBackBtn').onclick = () => {
                const backTab = pendingOtp && pendingOtp.returnTab ? pendingOtp.returnTab : 'login';
                pendingOtp = null;
                awaitingEmailConfirmation = false;
                isSubmittingAuth = false;
                stopHandoffPolling();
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
            if (oauthCallbackPending || urlConfirmChallengeId) {
                oauthCallbackPending = false;
                await completeAuthHandoff(session, urlConfirmChallengeId);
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

        // ---- Login (Password + Mandatory Email Confirmation Code) ----
        $('loginForm').onsubmit = async (e) => {
            e.preventDefault();
            hideAlerts();
            const btn = $('loginBtn');
            const email = typeof L.normalizeEmail === 'function' ? L.normalizeEmail($('loginEmail').value) : $('loginEmail').value.trim();
            if (!emailOk(email)) return showError('Enter a valid email address.');

            const password = $('loginPassword').value;
            if (!password) return showError('Enter your password.');

            setLoading(btn, true);
            const client = await waitForClient(3000);
            if (!client) {
                setLoading(btn, false);
                return showError('Authentication service unavailable right now. Refresh and try again.');
            }

            if (activeSession) {
                try { await client.auth.signOut({ scope: 'local' }); } catch (err) {}
                if (typeof window.tvClearSupabaseTokens === 'function') window.tvClearSupabaseTokens();
                activeSession = null;
            }
            if (window.tvScope) window.tvScope.prepareFreshAuth();

            isSubmittingAuth = true;
            const sendRes = await sendServerVerificationCode({ email, password }, 'login');
            setLoading(btn, false);
            if (!sendRes.ok) {
                if (String(sendRes.error || '').toLowerCase().includes('email not confirmed')) {
                    const resendChallenge = await createAuthHandoff(email);
                    try {
                        await client.auth.resend({
                            type: 'signup',
                            email,
                            options: {
                                emailRedirectTo: buildEmailRedirectWithChallenge(resendChallenge && resendChallenge.challengeId)
                            }
                        });
                    } catch (resendErr) {}
                    showOtpForm({
                        email,
                        flow: 'signup',
                        type: 'signup',
                        returnTab: 'login',
                        allowCreate: false,
                        profileFields: null,
                        client,
                        challenge: resendChallenge
                    });
                    showSuccess(`Your email isn't verified yet. We sent a confirmation email to ${email}.`);
                    return;
                }
                isSubmittingAuth = false;
                return showError(mapErr({ message: sendRes.error || 'Could not send verification code.' }));
            }

            showOtpForm({
                email: sendRes.email || email,
                flow: 'login',
                mode: 'server-code',
                type: 'email',
                returnTab: 'login',
                allowCreate: false,
                profileFields: null,
                client,
                serverChallenge: {
                    challengeId: sendRes.challengeId,
                    challengeSecret: sendRes.challengeSecret
                }
            });
            showSuccess(`6-digit code sent to ${sendRes.email || email}. Check your inbox.`);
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
            const signupChallenge = await createAuthHandoff(email);
            const { data, error } = await client.auth.signUp({
                email,
                password,
                options: {
                    data: { username, full_name: fullName },
                    emailRedirectTo: buildEmailRedirectWithChallenge(signupChallenge && signupChallenge.challengeId)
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
                // Auto-confirm was active on Supabase; verify & send our 6-digit code on the server,
                // and clear only browser storage (do NOT call signOut, which revokes the session on Supabase!)
                const preSession = data.session;
                await bestEffortUpsertProfile(client, data.user, profileFields);
                if (typeof window.tvClearSupabaseTokens === 'function') window.tvClearSupabaseTokens();
                activeSession = null;

                const sendRes = await sendServerVerificationCode(preSession, 'signup');
                setLoading(btn, false);
                if (!sendRes.ok) {
                    isSubmittingAuth = false;
                    return showError(sendRes.error || 'Could not send verification code.');
                }
                showOtpForm({
                    email: sendRes.email || email,
                    flow: 'signup',
                    mode: 'server-code',
                    type: 'email',
                    returnTab: 'signup',
                    allowCreate: false,
                    profileFields,
                    client,
                    serverChallenge: {
                        challengeId: sendRes.challengeId,
                        challengeSecret: sendRes.challengeSecret
                    }
                });
                showSuccess(`6-digit code sent to ${sendRes.email || email}. Enter it below to finish signing up.`);
                return;
            }

            setLoading(btn, false);
            showOtpForm({
                email,
                flow: 'signup',
                type: 'signup',
                returnTab: 'signup',
                allowCreate: false,
                profileFields,
                client,
                challenge: signupChallenge
            });
            showSuccess(`Verification email sent to ${email}.`);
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

                if (pendingOtp.mode === 'server-code') {
                    if (!/^\d{6}$/.test(code)) {
                        return showError('Enter the 6-digit code sent to your email.');
                    }
                    const btn = $('verifyOtpBtn');
                    setLoading(btn, true);
                    const client = await waitForClient(3000);
                    if (!client) {
                        setLoading(btn, false);
                        return showError('Authentication service unavailable right now. Refresh and try again.');
                    }
                    isSubmittingAuth = true;
                    const verifyRes = await verifyServerVerificationCode(pendingOtp.serverChallenge, code);
                    if (!verifyRes.ok) {
                        setLoading(btn, false);
                        isSubmittingAuth = false;
                        return showError(verifyRes.error || 'Incorrect or expired code.');
                    }
                    const { data: sessData, error: sessErr } = await client.auth.setSession({
                        access_token: verifyRes.access_token,
                        refresh_token: verifyRes.refresh_token
                    });
                    setLoading(btn, false);
                    if (sessErr) {
                        isSubmittingAuth = false;
                        return showError(mapErr(sessErr));
                    }
                    const user = (sessData && sessData.user) || (sessData && sessData.session && sessData.session.user) || null;
                    await completeAuthenticatedRedirect(client, user, pendingOtp.profileFields || null);
                    return;
                }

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
                const tryTypes = typeof L.resolveOtpVerifyTypes === 'function'
                    ? L.resolveOtpVerifyTypes(pendingOtp.type || 'email')
                    : [pendingOtp.type || 'email'];
                let res = null;
                for (const otpType of tryTypes) {
                    const attempt = await client.auth.verifyOtp({
                        email: pendingOtp.email,
                        token: code,
                        type: otpType
                    });
                    res = attempt;
                    if (attempt && !attempt.error) break;
                }

                setLoading(btn, false);
                if (!res || res.error) {
                    isSubmittingAuth = false;
                    return showError(mapErr(res ? res.error : new Error('Invalid code')));
                }

                stopHandoffPolling();
                const user = res.data && res.data.user ? res.data.user : null;
                await completeAuthenticatedRedirect(client, user, pendingOtp.profileFields || null);
            };
        }

        // ---- Resend Verification Code ----
        if ($('resendOtpBtn')) {
            $('resendOtpBtn').onclick = async () => {
                hideAlerts();
                if (!pendingOtp) return;
                const btn = $('resendOtpBtn');
                btn.disabled = true;

                if (pendingOtp.mode === 'server-code') {
                    const resendRes = await resendServerVerificationCode(pendingOtp.serverChallenge);
                    if (!resendRes.ok) {
                        btn.disabled = false;
                        return showError(resendRes.error || 'Could not resend code.');
                    }
                    startResendCooldown();
                    showSuccess(`New 6-digit code sent to ${pendingOtp.email}.`);
                    return;
                }

                const client = await waitForClient(3000);
                if (!client) {
                    btn.disabled = false;
                    return showError('Authentication service unavailable right now. Refresh and try again.');
                }

                const freshChallenge = await createAuthHandoff(pendingOtp.email);
                const redirectUrl = buildEmailRedirectWithChallenge(freshChallenge && freshChallenge.challengeId);
                let err = null;
                if (pendingOtp.type === 'signup') {
                    const r = await client.auth.resend({
                        type: 'signup',
                        email: pendingOtp.email,
                        options: { emailRedirectTo: redirectUrl }
                    });
                    err = r && r.error ? r.error : null;
                } else {
                    const r = await client.auth.signInWithOtp({
                        email: pendingOtp.email,
                        options: {
                            shouldCreateUser: !!pendingOtp.allowCreate,
                            emailRedirectTo: redirectUrl
                        }
                    });
                    err = r && r.error ? r.error : null;
                }
                if (err) {
                    btn.disabled = false;
                    return showError(mapErr(err));
                }
                if (freshChallenge) {
                    startHandoffPolling(client, freshChallenge);
                }
                startResendCooldown();
                showSuccess(`New confirmation email sent to ${pendingOtp.email}.`);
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

            const checkEmailLinkConfirmed = async (session) => {
                if (!inOtpStep || !awaitingEmailConfirmation || !pendingOtp || !session) return false;
                const matched = typeof L.isMatchingConfirmedSession === 'function'
                    ? L.isMatchingConfirmedSession(session, pendingOtp.email)
                    : (session.user && session.user.email && session.user.email.toLowerCase() === pendingOtp.email.toLowerCase());
                if (!matched) return false;
                awaitingEmailConfirmation = false;
                isSubmittingAuth = true;
                stopHandoffPolling();
                await completeAuthenticatedRedirect(client, session.user, pendingOtp.profileFields || null);
                return true;
            };

            client.auth.onAuthStateChange(async (event, session) => {
                if (isSubmittingAuth) return;
                if (event === 'PASSWORD_RECOVERY') {
                    showRecoveryForm();
                } else if (event === 'SIGNED_OUT') {
                    activeSession = null;
                    if ($('activeSessionCard')) $('activeSessionCard').style.display = 'none';
                    if (window.tvScope) window.tvScope.syncUser(null);
                } else if (event === 'SIGNED_IN' && session && inOtpStep && awaitingEmailConfirmation) {
                    await checkEmailLinkConfirmed(session);
                } else if (session && !inRecovery && !inOtpStep) {
                    renderActiveSession(client, session);
                }
            });

            window.addEventListener('storage', async (ev) => {
                if (!inOtpStep || !awaitingEmailConfirmation || !pendingOtp) return;
                if (!ev.key || !/^sb-.*-auth-token/.test(ev.key)) return;
                try {
                    const { data } = await client.auth.getSession();
                    if (data && data.session) await checkEmailLinkConfirmed(data.session);
                } catch (e) {}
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
