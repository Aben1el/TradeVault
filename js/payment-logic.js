(function (root) {
    const DEFAULT_GATEWAY_BASE = 'https://birrgate.onrender.com/api/v1';
    const DEFAULT_PRICE_ETB = 3;
    const CURRENCY = 'ETB';
    const PAID_PLANS = new Set(['pro', 'owner', 'paid', 'active']);
    const PAID_STATUSES = new Set(['success', 'completed', 'paid', 'settled', 'verified']);
    const FULL_ACCESS_EMAILS = ['abenielllll@gmail.com'];

    function isPrivilegedEmail(email, extraEmails = []) {
        const clean = String(email || '').trim().toLowerCase();
        if (!clean || !clean.includes('@')) return false;
        if (FULL_ACCESS_EMAILS.includes(clean)) return true;
        if (Array.isArray(extraEmails)) {
            for (const item of extraEmails) {
                if (String(item || '').trim().toLowerCase() === clean) return true;
            }
        }
        return false;
    }

    function normalizePlan(plan) {
        const clean = String(plan || '').trim().toLowerCase();
        if (!clean) return 'free';
        if (clean === 'owner') return 'owner';
        if (PAID_PLANS.has(clean)) return 'pro';
        return 'free';
    }

    function isPaidPlan(plan) {
        const norm = normalizePlan(plan);
        return norm === 'pro' || norm === 'owner';
    }

    function shouldGateJournalAccess({ isAuthenticated, plan, serverEntitled, email } = {}) {
        if (!isAuthenticated) {
            return { allowed: false, reason: 'unauthenticated' };
        }
        if (serverEntitled === true || isPaidPlan(plan) || isPrivilegedEmail(email)) {
            return { allowed: true, reason: 'granted' };
        }
        return { allowed: false, reason: 'payment_required' };
    }

    function parsePriceEtb(raw, fallback = DEFAULT_PRICE_ETB) {
        const n = Number(raw);
        if (!Number.isFinite(n) || n <= 0 || n > 1000000) return fallback;
        return Math.round(n * 100) / 100;
    }

    function formatEtbPrice(amount) {
        const n = parsePriceEtb(amount);
        return (Number.isInteger(n) ? String(n) : n.toFixed(2)) + ' ' + CURRENCY;
    }

    function isValidTxRef(txRef) {
        return typeof txRef === 'string' && /^[A-Za-z0-9_-]{8,96}$/.test(txRef);
    }

    function shortUserTag(userId) {
        const clean = String(userId || '').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
        return (clean.slice(0, 8) || 'user').padEnd(4, '0');
    }

    function buildTxRef(userId, nowMs = Date.now(), randHex = '') {
        const tag = shortUserTag(userId);
        const ts = Math.max(0, Math.floor(Number(nowMs) || Date.now())).toString(36);
        const rand = String(randHex || Math.random().toString(16).slice(2, 10))
            .replace(/[^A-Za-z0-9]/g, '')
            .slice(0, 12) || '000000';
        return `tvj-${tag}-${ts}-${rand}`;
    }

    function txRefMatchesUser(txRef, userId) {
        if (!isValidTxRef(txRef) || !userId) return false;
        const tag = shortUserTag(userId);
        return txRef.toLowerCase().startsWith(`tvj-${tag}-`);
    }

    function isBlockedHost(hostname) {
        const host = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
        if (!host) return true;
        if (
            host === 'localhost' ||
            host === '0.0.0.0' ||
            host === '::1' ||
            host === '::' ||
            host.endsWith('.localhost') ||
            host.endsWith('.local') ||
            host.endsWith('.internal')
        ) {
            return true;
        }
        if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
            return true;
        }
        const m172 = host.match(/^172\.(\d+)\./);
        if (m172) {
            const second = parseInt(m172[1], 10);
            if (second >= 16 && second <= 31) return true;
        }
        if (/^fc00:|^fd[0-9a-f]{2}:|^fe80:/i.test(host)) return true;
        return false;
    }

    function validateGatewayBaseUrl(rawUrl, fallback = DEFAULT_GATEWAY_BASE) {
        const input = String(rawUrl || '').trim();
        if (!input) return fallback;
        try {
            const parsed = new URL(input);
            if (parsed.protocol !== 'https:') return '';
            if (parsed.username || parsed.password) return '';
            if (isBlockedHost(parsed.hostname)) return '';
            return parsed.origin + parsed.pathname.replace(/\/+$/, '');
        } catch (e) {
            return '';
        }
    }

    function validateCheckoutUrl(rawUrl) {
        const input = String(rawUrl || '').trim();
        if (!input) return '';
        try {
            const parsed = new URL(input);
            if (parsed.protocol !== 'https:') return '';
            if (parsed.username || parsed.password) return '';
            if (isBlockedHost(parsed.hostname)) return '';
            return parsed.href;
        } catch (e) {
            return '';
        }
    }

    function extractCheckoutUrl(payload, baseUrl = DEFAULT_GATEWAY_BASE) {
        if (!payload || typeof payload !== 'object') return '';
        let baseOrigin = '';
        const safeBase = validateGatewayBaseUrl(baseUrl, DEFAULT_GATEWAY_BASE);
        if (safeBase) {
            try { baseOrigin = new URL(safeBase).origin; } catch (e) {}
        }
        const candidates = [
            payload.data && payload.data.checkout_url,
            payload.checkout_url,
            payload.data && payload.data.payment_url,
            payload.payment_url,
            payload.data && payload.data.url
        ];
        for (const c of candidates) {
            let candidate = String(c || '').trim();
            if (!candidate) continue;
            if (candidate.startsWith('/') && !candidate.startsWith('//') && baseOrigin) {
                candidate = baseOrigin + candidate;
            }
            const valid = validateCheckoutUrl(candidate);
            if (valid) return valid;
        }
        return '';
    }

    function parseGatewayVerifyStatus(payload, expectedAmountEtb, expectedCurrency = CURRENCY, expectedTxRef = '') {
        if (!payload || typeof payload !== 'object') {
            return { verified: false, status: 'invalid', reason: 'Missing gateway verification response.' };
        }
        const data = (payload.data && typeof payload.data === 'object') ? payload.data : payload;
        const topStatus = String(payload.status || '').trim().toLowerCase();
        const txStatus = String(data.status || '').trim().toLowerCase();
        const effectiveStatus = txStatus || topStatus;

        if (!PAID_STATUSES.has(effectiveStatus)) {
            return {
                verified: false,
                status: effectiveStatus || 'pending',
                reason: 'Payment is not marked complete yet.'
            };
        }

        const returnedRef = String(data.tx_ref || data.reference || payload.tx_ref || '').trim();
        if (expectedTxRef && returnedRef && returnedRef !== expectedTxRef) {
            return {
                verified: false,
                status: 'mismatch',
                reason: 'Transaction reference does not match.'
            };
        }

        const returnedCurrency = String(data.currency || expectedCurrency || CURRENCY).trim().toUpperCase();
        if (expectedCurrency && returnedCurrency !== String(expectedCurrency).toUpperCase()) {
            return {
                verified: false,
                status: 'currency_mismatch',
                reason: 'Payment currency mismatch.'
            };
        }

        const rawAmount = data.amount !== undefined ? data.amount : payload.amount;
        if (expectedAmountEtb > 0 && rawAmount !== undefined && rawAmount !== null && rawAmount !== '') {
            const paidAmount = Number(rawAmount);
            if (!Number.isFinite(paidAmount) || paidAmount + 0.001 < expectedAmountEtb) {
                return {
                    verified: false,
                    status: 'underpaid',
                    reason: 'Paid amount is below the required amount.'
                };
            }
        }

        return {
            verified: true,
            status: effectiveStatus,
            txRef: returnedRef || expectedTxRef,
            amount: Number(rawAmount) || expectedAmountEtb,
            currency: returnedCurrency
        };
    }

    function splitDisplayName(profile, user) {
        const email = String((profile && profile.email) || (user && user.email) || 'trader@tradevault.app').trim().toLowerCase();
        const full = String(
            (profile && (profile.full_name || profile.username)) ||
            (user && user.user_metadata && (user.user_metadata.full_name || user.user_metadata.name)) ||
            email.split('@')[0] ||
            'TradeVault Trader'
        ).trim().replace(/\s+/g, ' ');
        const parts = full.split(' ').filter(Boolean);
        return {
            email,
            firstName: (parts[0] || 'TradeVault').slice(0, 40),
            lastName: (parts.slice(1).join(' ') || 'Trader').slice(0, 40)
        };
    }

    const exported = {
        DEFAULT_GATEWAY_BASE,
        DEFAULT_PRICE_ETB,
        CURRENCY,
        FULL_ACCESS_EMAILS,
        isPrivilegedEmail,
        normalizePlan,
        isPaidPlan,
        shouldGateJournalAccess,
        parsePriceEtb,
        formatEtbPrice,
        isValidTxRef,
        shortUserTag,
        buildTxRef,
        txRefMatchesUser,
        validateGatewayBaseUrl,
        validateCheckoutUrl,
        extractCheckoutUrl,
        parseGatewayVerifyStatus,
        splitDisplayName
    };

    if (typeof window !== 'undefined') {
        window.tvPaymentLogic = exported;
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = exported;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
