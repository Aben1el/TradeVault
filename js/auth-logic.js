// ============ TradeVault Pure Auth Logic (shared by auth.js + unit tests) ============
(function (root) {
    const ALLOWED_NEXT_TARGETS = new Set([
        'index.html',
        'index.html#dashboard',
        'index.html#journal',
        'profile.html'
    ]);

    function sanitizeNextTarget(raw) {
        if (!raw || typeof raw !== 'string') return 'index.html#dashboard';
        const val = raw.trim();
        if (ALLOWED_NEXT_TARGETS.has(val)) return val;
        return 'index.html#dashboard';
    }

    function normalizeEmail(raw) {
        return String(raw || '').trim().toLowerCase();
    }

    function isValidEmail(raw) {
        const email = normalizeEmail(raw);
        return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
    }

    function isValidPassword(raw) {
        const v = String(raw || '');
        return v.length >= 8 && /\d/.test(v);
    }

    function normalizeOtpCode(raw) {
        return String(raw || '').replace(/[\s-]+/g, '').trim();
    }

    function isValidOtpCode(raw) {
        const code = normalizeOtpCode(raw);
        return /^[A-Za-z0-9]{6,8}$/.test(code);
    }

    function isDuplicateSignupUser(user) {
        return !!(user && Array.isArray(user.identities) && user.identities.length === 0);
    }

    function isOAuthCallbackUrl(search, hash) {
        const s = String(search || '');
        const h = String(hash || '');
        return /(?:^|[?&])code=/.test(s) || /(?:^|[#&])access_token=/.test(h) || /(?:^|[?&])error_description=/.test(s) || /(?:^|[#&])error_description=/.test(h);
    }

    function buildOAuthRedirectUrl(origin, pathname) {
        const cleanOrigin = String(origin || '').replace(/\/+$/, '');
        const cleanPath = String(pathname || '/auth.html').startsWith('/') ? String(pathname || '/auth.html') : '/' + String(pathname || 'auth.html');
        return `${cleanOrigin}${cleanPath}`;
    }

    function getResendRemainingSeconds(lastSentMs, nowMs, cooldownSec = 60) {
        if (!Number.isFinite(lastSentMs) || lastSentMs <= 0) return 0;
        const elapsedSec = Math.floor((nowMs - lastSentMs) / 1000);
        if (elapsedSec < 0) return cooldownSec;
        return Math.max(0, cooldownSec - elapsedSec);
    }

    function mapAuthErrorMessage(err) {
        const msg = err && err.message ? String(err.message) : String(err || '');
        const low = msg.toLowerCase();
        if (!msg) return 'Authentication failed. Please try again.';
        if (low.includes('unsupported provider') || low.includes('provider is not enabled')) {
            return 'Google sign-in is not enabled in Supabase Auth Providers yet. Enable Google under Authentication → Providers and add this page URL.';
        }
        if (low.includes('rate limit') || low.includes('security purposes') || low.includes('only request this after')) {
            return 'Please wait a moment before requesting another verification email.';
        }
        if (low.includes('token has expired') || low.includes('otp_expired') || (low.includes('invalid') && low.includes('otp'))) {
            return 'That verification code is invalid or expired. Request a new code and try again.';
        }
        if (low.includes('invalid login credentials')) {
            return 'Incorrect email or password.';
        }
        if (low.includes('email not confirmed')) {
            return 'Please verify your email with the code sent to your inbox first.';
        }
        if (low.includes('nonce')) {
            return 'Google sign-in security check failed. Refresh the page and try again.';
        }
        if (low.includes('unacceptable audience') || low.includes('client_id')) {
            return 'Google Client ID mismatch in Supabase. Check your Google provider Client IDs setting.';
        }
        return msg;
    }

    function bytesToHex(bytes) {
        return Array.from(bytes || [], (b) => b.toString(16).padStart(2, '0')).join('');
    }

    function generateRawNonce(cryptoApi) {
        const c = cryptoApi || (typeof globalThis !== 'undefined' ? globalThis.crypto : null);
        if (c && typeof c.randomUUID === 'function') {
            return c.randomUUID();
        }
        const arr = new Uint8Array(16);
        if (c && typeof c.getRandomValues === 'function') {
            c.getRandomValues(arr);
        } else {
            for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
        }
        return bytesToHex(arr);
    }

    async function sha256Hex(raw) {
        const input = String(raw || '');
        const c = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
        if (c && c.subtle && typeof c.subtle.digest === 'function' && typeof TextEncoder !== 'undefined') {
            const buf = await c.subtle.digest('SHA-256', new TextEncoder().encode(input));
            return bytesToHex(new Uint8Array(buf));
        }
        return input;
    }

    function isEmbeddedWindow(win) {
        try {
            if (!win) return false;
            return win.self !== win.top;
        } catch (e) {
            return true;
        }
    }

    function isStaticOnlyHost(hostname) {
        const host = String(hostname || '').trim().toLowerCase();
        return host === 'github.io' || host.endsWith('.github.io');
    }

    function buildApiUrl(path, apiBase) {
        const cleanPath = String(path || '').startsWith('/') ? String(path || '') : '/' + String(path || '');
        const base = String(apiBase || '').trim().replace(/\/+$/, '');
        return base ? `${base}${cleanPath}` : cleanPath;
    }

    function shouldAttemptServerOtp(hostname, apiBase) {
        if (String(apiBase || '').trim()) return true;
        return !isStaticOnlyHost(hostname);
    }

    function shouldFallbackToSupabaseOtp(sendResult) {
        if (!sendResult) return true;
        if (sendResult.ok) return false;
        return !!(sendResult.unavailable || sendResult.code === 'MAILER_NOT_CONFIGURED');
    }

    function getOtpPromptCopy(flow, mode) {
        const isServerCode = mode === 'server-code';
        const hint = isServerCode
            ? 'Enter the 6-digit code from your inbox. Expires in 10 minutes.'
            : 'Enter the 6\u20138 digit code from your inbox, or click the sign-in link inside the email.';
        if (flow === 'login') {
            return {
                title: "Confirm it\u2019s you",
                subPrefix: isServerCode ? 'We sent a 6-digit code to' : 'We sent a verification email to',
                hint,
                submitLabel: 'Verify & Log In',
                backLabel: '\u2190 Back to Log In'
            };
        }
        return {
            title: 'Verify your email',
            subPrefix: isServerCode ? 'We sent a 6-digit code to' : 'We sent a verification email to',
            hint,
            submitLabel: 'Verify & Continue',
            backLabel: '\u2190 Use a different email'
        };
    }

    function resolveOtpVerifyTypes(primaryType) {
        if (primaryType === 'signup') return ['signup', 'email'];
        return ['email', 'magiclink', 'signup'];
    }

    function isMatchingConfirmedSession(session, expectedEmail) {
        if (!session || !session.user || !session.user.email || !expectedEmail) return false;
        return normalizeEmail(session.user.email) === normalizeEmail(expectedEmail);
    }

    function shouldUseClientOtpFallback(res) {
        if (!res || res.ok) return false;
        if (res.networkError) return true;
        if (res.hasJsonBody === false) return true;
        const st = Number(res.httpStatus || 0);
        return st === 404 || st === 405 || st === 501 || st >= 500;
    }

    const api = {
        sanitizeNextTarget,
        normalizeEmail,
        isValidEmail,
        isValidPassword,
        normalizeOtpCode,
        isValidOtpCode,
        isDuplicateSignupUser,
        isOAuthCallbackUrl,
        buildOAuthRedirectUrl,
        getResendRemainingSeconds,
        mapAuthErrorMessage,
        bytesToHex,
        generateRawNonce,
        sha256Hex,
        isEmbeddedWindow,
        isStaticOnlyHost,
        buildApiUrl,
        shouldAttemptServerOtp,
        shouldFallbackToSupabaseOtp,
        getOtpPromptCopy,
        resolveOtpVerifyTypes,
        isMatchingConfirmedSession,
        shouldUseClientOtpFallback
    };

    if (typeof window !== 'undefined') {
        root.tvAuthLogic = api;
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
