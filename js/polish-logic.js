// ============ Pure Metric Formatting & Interpolation Logic ============
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.tvPolishLogic = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const CURRENCY_PREFIX_RE = /^(?:[+-])?(?:[A-Z]{1,3}\$|\$|€|£|¥|₣|₹|CHF\s*|[+-])/;
    const PURE_METRIC_RE = /^([+-]?(?:[^0-9.,+-]*?[+-]?)?)(\d[\d,]*(?:\.\d+)?)([^0-9]*)$/;

    function addThousandsSeparators(numStr) {
        const parts = String(numStr).split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return parts.join('.');
    }

    /**
     * Parses a formatted single metric string into interpolatable parts.
     * Rejects multi-number strings (e.g. "7W / 3L", "Mar 14, 2026", "2.50 : 1")
     * and non-numeric placeholders ("—", "∞").
     */
    function parseFormattedMetric(rawInput) {
        const raw = String(rawInput == null ? '' : rawInput).trim();
        if (!raw) return null;

        // Handle sign before currency symbol (e.g. "-$156.25", "+$419.96", "-€42.10")
        let sign = '';
        let body = raw;
        if (body[0] === '-' || body[0] === '+') {
            sign = body[0];
            body = body.slice(1).trimStart();
        }

        // Handle sign after currency symbol (e.g. "$-156.25")
        const innerMatch = body.match(/^([^0-9.,+-]*)([+-])(\d[\d,]*(?:\.\d+)?)([^0-9]*)$/);
        if (innerMatch) {
            if (!sign) sign = innerMatch[2];
            const prefix = innerMatch[1];
            const numToken = innerMatch[3];
            const suffix = innerMatch[4];
            if (prefix.length > 6) return null;
            const target = parseFloat(numToken.replace(/,/g, ''));
            if (!Number.isFinite(target)) return null;
            const decimals = (numToken.split('.')[1] || '').length;
            const useCommas = numToken.includes(',');
            return { raw, sign, prefix, target, decimals, useCommas, suffix };
        }

        const m = body.match(/^([^0-9.,+-]*)(\d[\d,]*(?:\.\d+)?)([^0-9]*)$/);
        if (!m) return null;

        const prefix = m[1];
        const numToken = m[2];
        const suffix = m[3];

        // Reject prose or date-like prefixes/suffixes (e.g. "Mar 14, 2026" has ", 2026" with digits so rejected already;
        // also reject overly long text labels before numbers)
        if (prefix.length > 6 && !CURRENCY_PREFIX_RE.test(prefix)) return null;

        const target = parseFloat(numToken.replace(/,/g, ''));
        if (!Number.isFinite(target)) return null;

        const decimals = (numToken.split('.')[1] || '').length;
        const useCommas = numToken.includes(',') || Math.abs(target) >= 1000 && (prefix.includes('$') || prefix.includes('€') || prefix.includes('£') || prefix.includes('¥') || prefix.includes('₣'));

        return {
            raw,
            sign,
            prefix,
            target,
            decimals,
            useCommas,
            suffix
        };
    }

    function formatInterpolatedMetric(parsed, progress) {
        if (!parsed) return '';
        const p = Math.max(0, Math.min(1, Number(progress) || 0));
        if (p >= 1) return parsed.raw;
        const current = parsed.target * p;
        let numText = current.toFixed(parsed.decimals);
        if (parsed.useCommas) {
            numText = addThousandsSeparators(numText);
        }
        // Preserve sign only when non-zero (avoids "-$0.00" flash at p === 0 if desired, or keep clean "-$0.00")
        const showSign = parsed.sign && (current > 0 || p > 0) ? parsed.sign : '';
        return `${showSign}${parsed.prefix}${numText}${parsed.suffix}`;
    }

    return {
        parseFormattedMetric,
        formatInterpolatedMetric,
        addThousandsSeparators,
        PURE_METRIC_RE
    };
});
