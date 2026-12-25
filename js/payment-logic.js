(function (root) {
    const DEFAULT_GATEWAY_BASE = 'https://birrgate.onrender.com/api/v1';
    const DEFAULT_INIT_PATH = '/api/v1/transaction/initialize';
    const DEFAULT_VERIFY_PATH = '/api/v1/transaction/verify';
    const DEFAULT_PRICE_ETB = 3;
    const CURRENCY = 'ETB';
    const PAID_PLANS = new Set(['pro', 'owner', 'paid', 'active']);
    const PAID_STATUSES = new Set(['success', 'completed', 'paid', 'settled', 'verified']);
    const FULL_ACCESS_EMAILS = ['abenielllll@gmail.com'];
    const DAY_MS = 24 * 60 * 60 * 1000;

    const PLAN_TIERS = {
        monthly: {
            cycle: 'monthly',
            label: '1 Month',
            shortLabel: '1 mo',
            periodText: 'per month',
            months: 1,
            durationDays: 30,
            discountPct: 0,
            gatewayDescription: '1-Month Journal Access'
        },
        quarterly: {
            cycle: 'quarterly',
            label: '3 Months',
            shortLabel: '3 mo',
            periodText: 'for 3 months',
            months: 3,
            durationDays: 90,
            discountPct: 15,
            gatewayDescription: '3-Month Journal Access (15% off)'
        },
        yearly: {
            cycle: 'yearly',
            label: '1 Year',
            shortLabel: '1 yr',
            periodText: 'per year',
            months: 12,
            durationDays: 365,
            discountPct: 30,
            gatewayDescription: '12-Month Journal Access (30% off)'
        }
    };

    function roundEtb(val) {
        const n = Number(val);
        if (!Number.isFinite(n) || n <= 0) return 0;
        return Math.round(n * 100) / 100;
    }

    function normalizeBillingCycle(raw) {
        const s = String(raw || '').trim().toLowerCase();
        if (s === 'quarterly' || s === '3m' || s === '3mo' || s === '3_months' || s === '3months' || s === '3') {
            return 'quarterly';
        }
        if (s === 'yearly' || s === 'annual' || s === 'annually' || s === '12m' || s === '1y' || s === '1yr' || s === '12') {
            return 'yearly';
        }
        return 'monthly';
    }

    function calculatePlanPricing(monthlyPriceEtb, rawCycle = 'monthly') {
        const baseMonthly = parsePriceEtb(monthlyPriceEtb, DEFAULT_PRICE_ETB);
        const cycle = normalizeBillingCycle(rawCycle);
        const tier = PLAN_TIERS[cycle];
        const fullPriceEtb = roundEtb(baseMonthly * tier.months);
        const factor = (100 - tier.discountPct) / 100;
        const totalEtb = Math.max(0.01, roundEtb(fullPriceEtb * factor));
        const perMonthEtb = roundEtb(totalEtb / tier.months);
        const savingsEtb = Math.max(0, roundEtb(fullPriceEtb - totalEtb));
        return {
            cycle: tier.cycle,
            label: tier.label,
            shortLabel: tier.shortLabel,
            periodText: tier.periodText,
            months: tier.months,
            durationDays: tier.durationDays,
            discountPct: tier.discountPct,
            gatewayDescription: tier.gatewayDescription,
            monthlyBaseEtb: baseMonthly,
            fullPriceEtb,
            totalEtb,
            perMonthEtb,
            savingsEtb
        };
    }

    function getAllPlanOptions(monthlyPriceEtb) {
        return ['monthly', 'quarterly', 'yearly'].map((cycle) => calculatePlanPricing(monthlyPriceEtb, cycle));
    }

    function computeExpiryTimestamp(durationDays, startMs = Date.now()) {
        const days = Number(durationDays);
        if (!Number.isFinite(days) || days <= 0) return null;
        const base = Number.isFinite(Number(startMs)) && Number(startMs) > 0 ? Number(startMs) : Date.now();
        return Math.round(base + days * DAY_MS);
    }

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

    function resolveGatewayEndpointUrl(apiBase, rawPath, fallbackPath = DEFAULT_INIT_PATH) {
        const validBase = validateGatewayBaseUrl(apiBase, DEFAULT_GATEWAY_BASE);
        if (!validBase) return '';
        let rel = String(rawPath || fallbackPath || '').trim();
        if (!rel || /^https?:/i.test(rel) || rel.startsWith('//') || rel.includes('..') || /[?#\s]/.test(rel)) {
            rel = String(fallbackPath || '').trim();
        }
        if (!rel.startsWith('/')) rel = '/' + rel;
        rel = rel.replace(/\/+$/, '');
        try {
            const parsed = new URL(validBase);
            const basePath = parsed.pathname.replace(/\/+$/, '');
            if (basePath && (rel === basePath || rel.startsWith(basePath + '/'))) {
                return parsed.origin + rel;
            }
            if (rel.startsWith('/api/')) {
                return parsed.origin + rel;
            }
            return validBase + rel;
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

    function isStaticHostWithoutApi(hostname, apiBase) {
        const base = String(apiBase || '').trim();
        if (base) return false;
        const host = String(hostname || '').trim().toLowerCase();
        if (!host) return false;
        return /\.(github\.io|gitlab\.io|bitbucket\.io|netlify\.app|vercel\.app|pages\.dev|web\.app|firebaseapp\.com|surge\.sh|neocities\.org)$/.test(host);
    }

    function extractCheckoutUrl(payload, baseUrl = DEFAULT_GATEWAY_BASE) {
        if (!payload || typeof payload !== 'object') return '';
        let baseOrigin = '';
        const safeBase = validateGatewayBaseUrl(baseUrl, DEFAULT_GATEWAY_BASE);
        if (safeBase) {
            try { baseOrigin = new URL(safeBase).origin; } catch (e) {}
        }
        const dataObj = (payload.data && typeof payload.data === 'object') ? payload.data : null;
        const candidates = [
            dataObj && dataObj.checkout_url,
            payload.checkout_url,
            dataObj && dataObj.checkoutUrl,
            payload.checkoutUrl,
            dataObj && dataObj.payment_url,
            payload.payment_url,
            dataObj && dataObj.paymentUrl,
            payload.paymentUrl,
            dataObj && dataObj.redirect_url,
            payload.redirect_url,
            dataObj && dataObj.redirectUrl,
            payload.redirectUrl,
            dataObj && dataObj.authorization_url,
            payload.authorization_url,
            dataObj && dataObj.link,
            payload.link,
            dataObj && dataObj.url,
            payload.url
        ];
        for (const c of candidates) {
            let candidate = String(c || '').trim();
            if (!candidate) continue;
            if (candidate.startsWith('/') && !candidate.startsWith('//') && baseOrigin) {
                candidate = baseOrigin + candidate;
            } else if (baseOrigin) {
                try {
                    const parsed = new URL(candidate);
                    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && isBlockedHost(parsed.hostname)) {
                        candidate = baseOrigin + parsed.pathname + parsed.search + parsed.hash;
                    }
                } catch (e) {}
            }
            const valid = validateCheckoutUrl(candidate);
            if (valid) return valid;
        }
        return '';
    }

    function classifyCheckoutResponse({ httpOk, status, data, staticHostWithoutApi = false, validateUrl = validateCheckoutUrl } = {}) {
        if (data && data.alreadyUnlocked) {
            return { ok: true, alreadyUnlocked: true, plan: normalizePlan(data.plan || 'pro') };
        }
        const rawCheckout = data && (data.checkout_url || data.checkoutUrl || (data.data && (data.data.checkout_url || data.data.checkoutUrl)));
        const safeUrl = rawCheckout && typeof validateUrl === 'function' ? validateUrl(rawCheckout) : '';

        if (httpOk && data && data.ok && safeUrl) {
            return {
                ok: true,
                checkoutUrl: safeUrl,
                txRef: String(data.tx_ref || '')
            };
        }

        if (data && typeof data.error === 'string' && data.error.trim()) {
            return { ok: false, error: data.error.trim(), suggestCode: status === 503 || status === 404 };
        }

        if (httpOk && data && data.ok && rawCheckout && !safeUrl) {
            return {
                ok: false,
                error: 'The payment gateway returned an unsafe or invalid checkout link. Please contact support.',
                suggestCode: false
            };
        }

        if (staticHostWithoutApi || status === 404 || status === 405) {
            return {
                ok: false,
                error: 'Online Telebirr checkout needs the TradeVault payment server (this static site cannot reach /api/payments). Enter an access code below or open the hosted TradeVault app.',
                suggestCode: true
            };
        }

        if (status === 401) {
            return { ok: false, error: 'Your session expired. Please sign in again to continue.', suggestCode: false };
        }

        if (status === 502 || status === 503 || status === 504) {
            return {
                ok: false,
                error: 'The payment server is waking up or temporarily unavailable. Wait a few seconds and try again.',
                suggestCode: false
            };
        }

        return {
            ok: false,
            error: status ? `Checkout request failed (HTTP ${status}). Please try again.` : 'Could not start payment checkout. Please try again.',
            suggestCode: false
        };
    }

    function parseGatewayVerifyStatus(payload, expectedAmountEtb, expectedCurrency = CURRENCY, expectedTxRef = '') {
        if (!payload || typeof payload !== 'object') {
            return { verified: false, status: 'invalid', reason: 'Missing gateway verification response.' };
        }
        const data = (payload.data && typeof payload.data === 'object') ? payload.data : payload;
        const topStatus = String(payload.status || '').trim().toLowerCase();
        const txStatus = String(data.status || '').trim().toLowerCase();
        const gwStatus = String(data.gateway_status || '').trim().toLowerCase();
        const effectiveStatus = (txStatus === 'pending' && PAID_STATUSES.has(gwStatus))
            ? gwStatus
            : (txStatus || gwStatus || topStatus);

        if (!PAID_STATUSES.has(effectiveStatus)) {
            return {
                verified: false,
                status: effectiveStatus || 'pending',
                reason: 'Payment is not marked complete yet.'
            };
        }

        const returnedRef = String(data.tx_ref || data.reference || payload.tx_ref || payload.reference || '').trim();
        if (expectedTxRef && (!returnedRef || returnedRef !== expectedTxRef)) {
            return {
                verified: false,
                status: 'mismatch',
                reason: 'Transaction reference does not match.'
            };
        }

        const rawCurrency = data.currency !== undefined ? data.currency : payload.currency;
        const returnedCurrency = String(rawCurrency || '').trim().toUpperCase();
        if (expectedCurrency && (!returnedCurrency || returnedCurrency !== String(expectedCurrency).toUpperCase())) {
            return {
                verified: false,
                status: 'currency_mismatch',
                reason: 'Payment currency mismatch.'
            };
        }

        const rawAmount = data.amount !== undefined ? data.amount : payload.amount;
        const paidAmount = Number(rawAmount);
        if (expectedAmountEtb > 0) {
            if (rawAmount === undefined || rawAmount === null || rawAmount === '' || !Number.isFinite(paidAmount) || paidAmount <= 0 || paidAmount + 0.001 < expectedAmountEtb) {
                return {
                    verified: false,
                    status: (rawAmount !== undefined && rawAmount !== null && rawAmount !== '' && Number.isFinite(paidAmount) && paidAmount >= 0) ? 'underpaid' : 'invalid_amount',
                    reason: (rawAmount !== undefined && rawAmount !== null && rawAmount !== '' && Number.isFinite(paidAmount) && paidAmount >= 0)
                        ? 'Paid amount is below the required amount.'
                        : 'Missing or invalid payment amount.'
                };
            }
        }

        return {
            verified: true,
            status: effectiveStatus,
            txRef: returnedRef || expectedTxRef,
            amount: Number.isFinite(paidAmount) && paidAmount > 0 ? paidAmount : expectedAmountEtb,
            currency: returnedCurrency || String(expectedCurrency || CURRENCY).toUpperCase()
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

    function buildGatewayInitPayload({
        amountEtb,
        currency = CURRENCY,
        email,
        firstName,
        lastName,
        txRef,
        title = 'TradeVault Journal',
        description = '',
        returnUrl = '',
        callbackUrl = '',
        projectId = '',
        projectName = 'TradeVault',
        telebirrNumber = '',
        telebirrName = ''
    } = {}) {
        const payload = {
            amount: String(amountEtb),
            currency: String(currency || CURRENCY).trim().toUpperCase() || CURRENCY,
            email: String(email || '').trim().toLowerCase(),
            first_name: String(firstName || 'TradeVault').trim(),
            last_name: String(lastName || 'Trader').trim(),
            tx_ref: String(txRef || '').trim(),
            customization: {
                title: String(title || 'TradeVault Journal').trim(),
                description: String(description || '').trim()
            }
        };
        const cleanProjId = String(projectId || '').trim();
        const cleanProjName = String(projectName || '').trim();
        const cleanNumber = String(telebirrNumber || '').trim();
        const cleanName = String(telebirrName || '').trim();
        if (cleanProjId) payload.project_id = cleanProjId;
        if (cleanProjName) payload.project_name = cleanProjName;
        if (cleanNumber) payload.telebirr_number = cleanNumber;
        if (cleanName) payload.telebirr_name = cleanName;
        if (returnUrl) payload.return_url = returnUrl;
        if (callbackUrl) payload.callback_url = callbackUrl;
        return payload;
    }

    const exported = {
        DEFAULT_GATEWAY_BASE,
        DEFAULT_INIT_PATH,
        DEFAULT_VERIFY_PATH,
        DEFAULT_PRICE_ETB,
        CURRENCY,
        FULL_ACCESS_EMAILS,
        PLAN_TIERS,
        normalizeBillingCycle,
        calculatePlanPricing,
        getAllPlanOptions,
        computeExpiryTimestamp,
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
        isStaticHostWithoutApi,
        validateGatewayBaseUrl,
        resolveGatewayEndpointUrl,
        validateCheckoutUrl,
        extractCheckoutUrl,
        classifyCheckoutResponse,
        parseGatewayVerifyStatus,
        splitDisplayName,
        buildGatewayInitPayload
    };

    if (typeof window !== 'undefined') {
        window.tvPaymentLogic = exported;
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = exported;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
