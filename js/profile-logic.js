// ============ TradeVault Pure Profile Logic (shared by UI + unit tests) ============
(function (root) {
    const CURRENCY_OPTIONS = [
        { code: 'USD', label: 'USD ($) — US Dollar' },
        { code: 'EUR', label: 'EUR (€) — Euro' },
        { code: 'GBP', label: 'GBP (£) — British Pound' },
        { code: 'JPY', label: 'JPY (¥) — Japanese Yen' },
        { code: 'CHF', label: 'CHF — Swiss Franc' },
        { code: 'AUD', label: 'AUD (A$) — Australian Dollar' },
        { code: 'CAD', label: 'CAD (C$) — Canadian Dollar' },
        { code: 'NZD', label: 'NZD (NZ$) — New Zealand Dollar' },
        { code: 'SGD', label: 'SGD (S$) — Singapore Dollar' },
        { code: 'AED', label: 'AED — UAE Dirham' },
        { code: 'ETB', label: 'ETB — Ethiopian Birr' },
        { code: 'INR', label: 'INR (₹) — Indian Rupee' },
        { code: 'ZAR', label: 'ZAR (R) — South African Rand' }
    ];

    const TIMEZONE_OPTIONS = [
        { value: 'UTC', label: 'UTC — Universal Time' },
        { value: 'America/New_York', label: 'New York (NY Session)' },
        { value: 'America/Chicago', label: 'Chicago (CME)' },
        { value: 'America/Los_Angeles', label: 'Los Angeles (Pacific)' },
        { value: 'Europe/London', label: 'London (LDN Session)' },
        { value: 'Europe/Frankfurt', label: 'Frankfurt (EU)' },
        { value: 'Europe/Paris', label: 'Paris (CET)' },
        { value: 'Asia/Dubai', label: 'Dubai (GST)' },
        { value: 'Africa/Addis_Ababa', label: 'Addis Ababa (EAT)' },
        { value: 'Asia/Kolkata', label: 'Mumbai / India (IST)' },
        { value: 'Asia/Singapore', label: 'Singapore (SGT)' },
        { value: 'Asia/Tokyo', label: 'Tokyo (Asian Session)' },
        { value: 'Australia/Sydney', label: 'Sydney (AEST)' }
    ];

    function normalizeUsername(raw) {
        return String(raw == null ? '' : raw)
            .trim()
            .replace(/^@+/, '')
            .replace(/\s+/g, '');
    }

    function isValidTimezone(tz) {
        if (!tz || typeof tz !== 'string') return false;
        const trimmed = tz.trim();
        if (!trimmed) return false;
        try {
            new Intl.DateTimeFormat('en-US', { timeZone: trimmed });
            return true;
        } catch (e) {
            return false;
        }
    }

    function formatTimezoneClock(tz, date) {
        const safeTz = isValidTimezone(tz) ? tz.trim() : 'UTC';
        const d = date instanceof Date ? date : new Date();
        try {
            return new Intl.DateTimeFormat('en-US', {
                timeZone: safeTz,
                hour: 'numeric',
                minute: '2-digit',
                hour12: true
            }).format(d);
        } catch (e) {
            return '';
        }
    }

    function checkPasswordRules(password, confirmPassword) {
        const pw = String(password == null ? '' : password);
        const conf = String(confirmPassword == null ? '' : confirmPassword);
        const active = pw.length > 0 || conf.length > 0;
        const minLength = pw.length >= 8;
        const hasNumber = /\d/.test(pw);
        const matches = pw.length > 0 && pw === conf;
        return {
            active,
            minLength,
            hasNumber,
            matches,
            valid: !active || (minLength && hasNumber && matches)
        };
    }

    function validateProfileForm(input) {
        const src = input || {};
        const errors = {};

        const fullName = String(src.fullName == null ? '' : src.fullName).trim();
        if (fullName.length > 60) {
            errors.fullName = 'Display name must be 60 characters or fewer.';
        }

        const username = normalizeUsername(src.username);
        if (username.length < 2 || username.length > 30) {
            errors.username = 'Username must be 2 to 30 characters.';
        } else if (!/^[A-Za-z0-9_.-]+$/.test(username)) {
            errors.username = 'Use letters, numbers, underscores, dots, or hyphens only.';
        }

        const timezone = String(src.timezone == null ? '' : src.timezone).trim() || 'UTC';
        if (!isValidTimezone(timezone)) {
            errors.timezone = 'Select or enter a valid IANA timezone.';
        }

        const currency = String(src.currency == null ? '' : src.currency).trim().toUpperCase() || 'USD';
        if (!/^[A-Z]{3}$/.test(currency)) {
            errors.currency = 'Choose a valid 3-letter currency code.';
        }

        const primaryMarkets = String(src.primaryMarkets == null ? '' : src.primaryMarkets).trim().slice(0, 80);

        const pw = String(src.password == null ? '' : src.password);
        const conf = String(src.confirmPassword == null ? '' : src.confirmPassword);
        const pwCheck = checkPasswordRules(pw, conf);
        if (pwCheck.active) {
            if (!pwCheck.minLength || !pwCheck.hasNumber) {
                errors.password = 'Password must be at least 8 characters and include a number.';
            } else if (!pwCheck.matches) {
                errors.confirmPassword = 'Passwords do not match.';
            }
        }

        return {
            valid: Object.keys(errors).length === 0,
            errors,
            pwCheck,
            clean: {
                fullName,
                username,
                timezone,
                currency,
                primaryMarkets,
                password: pw
            }
        };
    }

    function isProfileDirty(saved, current) {
        const a = saved || {};
        const b = current || {};
        const fields = ['fullName', 'username', 'timezone', 'currency', 'primaryMarkets'];
        for (const f of fields) {
            if (String(a[f] || '').trim() !== String(b[f] || '').trim()) return true;
        }
        if (String(b.password || '') !== '' || String(b.confirmPassword || '') !== '') return true;
        return false;
    }

    function extractUnsupportedColumn(err) {
        if (!err) return null;
        const text = [err.message, err.details, err.hint].filter(Boolean).join(' ');
        const m1 = text.match(/Could not find the ['"]([a-zA-Z0-9_]+)['"] column/i);
        if (m1) return m1[1];
        const m2 = text.match(/column ["']?([a-zA-Z0-9_]+)["']?(?: of relation ["']?[a-zA-Z0-9_]+["']?)? does not exist/i);
        return m2 ? m2[1] : null;
    }

    const api = {
        CURRENCY_OPTIONS,
        TIMEZONE_OPTIONS,
        normalizeUsername,
        isValidTimezone,
        formatTimezoneClock,
        checkPasswordRules,
        validateProfileForm,
        isProfileDirty,
        extractUnsupportedColumn
    };

    if (typeof window !== 'undefined') {
        root.tvProfileLogic = api;
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
