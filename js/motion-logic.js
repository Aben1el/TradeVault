// ============ TradeVault Pure Motion, Number Count-Up & Stagger Logic ============
(function (root) {
    function clamp01(t) {
        const n = Number(t);
        if (!Number.isFinite(n)) return 0;
        if (n <= 0) return 0;
        if (n >= 1) return 1;
        return n;
    }

    function easeOutCubic(t) {
        const p = clamp01(t);
        return 1 - Math.pow(1 - p, 3);
    }

    function easeOutQuart(t) {
        const p = clamp01(t);
        return 1 - Math.pow(1 - p, 4);
    }

    function formatWithCommas(fixedStr) {
        const parts = String(fixedStr).split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return parts.join('.');
    }

    /**
     * Parses a rendered metric string into count-up parts.
     * Supports positive/negative currency ("-$450.25", "$1,250.50", "-CA$1,250.00"),
     * percentages ("62.5%"), R multiples ("+1.84R", "-0.75R"), counts ("14", "4 wins").
     * Rejects compound / non-numeric labels ("3W / 2L", "1.85 : 1", "Apr 24, 2026", "—", "∞").
     */
    function parseAnimatedMetric(raw) {
        if (raw === null || raw === undefined) return null;
        const text = String(raw).trim();
        if (!text) return null;

        // Compound or comparison values should never attempt numeric interpolation
        if (/[\/:|•·—∞▲▼]/.test(text)) return null;

        const m = text.match(/^([+-]?)([^\d+-]*?)([+-]?)(\d[\d,]*(?:\.\d+)?)(.*)$/);
        if (!m) return null;

        const sign = m[1] || m[3] || '';
        // Reject when both leading and inner signs appear (e.g. "+-5")
        if (m[1] && m[3]) return null;

        const prefix = m[2] || '';
        const numStr = m[4] || '';
        const suffix = m[5] || '';

        // Disallow dates or multi-word labels before numbers (e.g. "Apr 24, 2026", "Grade A 10")
        const cleanPrefix = prefix.replace(/\s+/g, '');
        if (/[A-Za-z]/.test(cleanPrefix) && !/^(?:[A-Z]{1,3}\$|[A-Z]{3})$/.test(cleanPrefix)) {
            return null;
        }

        // Disallow any extra numbers in suffix (e.g. "Apr 24, 2026" or "10 of 20")
        if (/\d/.test(suffix)) return null;

        // Suffix may only be empty, %, R, x, or a short unit word like " win" / " wins" / " loss" / " losses"
        if (suffix && !/^(?:[%Rx]|pts?|\s+(?:wins?|losses?|trades?|days?))$/i.test(suffix)) {
            return null;
        }

        const target = parseFloat(numStr.replace(/,/g, ''));
        if (!Number.isFinite(target)) return null;

        const decMatch = numStr.match(/\.(\d+)/);
        const decimals = decMatch ? decMatch[1].length : 0;
        const hasCommas = numStr.indexOf(',') !== -1 || Math.abs(target) >= 1000;

        return {
            raw: text,
            sign,
            prefix,
            target,
            decimals,
            hasCommas,
            suffix
        };
    }

    function formatAnimatedMetric(parsed, progress) {
        if (!parsed) return '';
        const p = clamp01(progress);
        if (p >= 1) return parsed.raw;

        const eased = easeOutCubic(p);
        const cur = parsed.target * eased;
        const fixed = cur.toFixed(parsed.decimals);
        const numericFormatted = parsed.hasCommas ? formatWithCommas(fixed) : fixed;

        // Avoid awkward "-$0.00" while still counting cleanly from 0
        const isVisiblyZero = Number(fixed) === 0;
        const signOut = isVisiblyZero ? '' : parsed.sign;

        return `${signOut}${parsed.prefix}${numericFormatted}${parsed.suffix}`;
    }

    function computeStaggerDelay(index, stepMs, maxMs) {
        const idx = Math.max(0, Number(index) || 0);
        const step = Number.isFinite(stepMs) ? Math.max(0, stepMs) : 45;
        const cap = Number.isFinite(maxMs) ? Math.max(0, maxMs) : 360;
        return Math.min(cap, Math.round(idx * step));
    }

    function computeChartStaggerDelay(index, totalItems, totalSweepMs) {
        const count = Math.max(1, Number(totalItems) || 1);
        const idx = Math.max(0, Math.min(count - 1, Number(index) || 0));
        if (count <= 1) return 0;
        const sweep = Number.isFinite(totalSweepMs) ? Math.max(0, totalSweepMs) : 560;
        return Math.round((idx / (count - 1)) * sweep);
    }

    /**
     * Maps pointer coordinates relative to viewport into top-left light-ray deflection.
     * Ray source sits slightly off-canvas top-left, beaming across the diagonal.
     */
    function computeRayPointerTarget(clientX, clientY, viewportW, viewportH) {
        const w = Math.max(320, Number(viewportW) || 1440);
        const h = Math.max(320, Number(viewportH) || 900);
        const u = clamp01(Number(clientX) / w);
        const v = clamp01(Number(clientY) / h);

        // Centered coordinates in [-1, 1]
        const nx = (u - 0.5) * 2;
        const ny = (v - 0.5) * 2;

        // Angle relative to top-left corner vs main diagonal (~45deg)
        // Moving toward bottom-left (v > u) bends rays clockwise (+deg); toward top-right (u > v) bends rays counter-clockwise (-deg)
        const angle = Math.atan2(Math.max(0.05, v + 0.04), Math.max(0.05, u + 0.04));
        const baseDiag = Math.PI / 4;
        const rawDeg = ((angle - baseDiag) / (Math.PI / 4)) * 11.5 + (ny - nx) * 2.5;
        const rot = Math.max(-14, Math.min(14, Number(rawDeg.toFixed(3))));

        // Corona shift follows cursor gently from top-left anchor
        const shiftX = Math.max(-34, Math.min(44, Number((nx * 26 + 8).toFixed(2))));
        const shiftY = Math.max(-26, Math.min(36, Number((ny * 20 + 6).toFixed(2))));

        // Subtle intensity boost when cursor interacts across the hero/upper diagonal
        const diagDist = Math.hypot(u - 0.35, v - 0.35);
        const boost = clamp01(0.32 + (1 - clamp01(diagDist / 0.95)) * 0.68);

        return { rot, shiftX, shiftY, boost };
    }

    function stepRayPointerState(current, target, alpha) {
        const cur = current || { rot: 0, shiftX: 0, shiftY: 0, boost: 0.35 };
        const tgt = target || { rot: 0, shiftX: 0, shiftY: 0, boost: 0.35 };
        const a = Math.max(0.02, Math.min(1, Number(alpha) || 0.12));

        const next = {
            rot: cur.rot + (tgt.rot - cur.rot) * a,
            shiftX: cur.shiftX + (tgt.shiftX - cur.shiftX) * a,
            shiftY: cur.shiftY + (tgt.shiftY - cur.shiftY) * a,
            boost: cur.boost + (tgt.boost - cur.boost) * a
        };

        const settled =
            Math.abs(tgt.rot - next.rot) < 0.03 &&
            Math.abs(tgt.shiftX - next.shiftX) < 0.08 &&
            Math.abs(tgt.shiftY - next.shiftY) < 0.08 &&
            Math.abs(tgt.boost - next.boost) < 0.005;

        return { next: settled ? { ...tgt } : next, settled };
    }

    /**
     * Maps normalized pointer coordinates (px, py in [0, 1]) into a smooth 3D tilt,
     * vertical lift, scale, and specular spotlight coordinate target.
     */
    function computePointerTiltTarget(px, py, maxTiltDeg, maxLiftPx, maxScale) {
        const u = clamp01(px);
        const v = clamp01(py);
        const tilt = Number.isFinite(Number(maxTiltDeg)) ? Math.max(0, Number(maxTiltDeg)) : 4;
        const lift = Number.isFinite(Number(maxLiftPx)) ? Number(maxLiftPx) : 3;
        const sc = Number.isFinite(Number(maxScale)) && Number(maxScale) > 0 ? Number(maxScale) : 1.02;

        return {
            cx: Number((u * 100).toFixed(2)),
            cy: Number((v * 100).toFixed(2)),
            rx: Number(((0.5 - v) * tilt * 2).toFixed(3)),
            ry: Number(((u - 0.5) * tilt * 2).toFixed(3)),
            lift: lift,
            scale: sc
        };
    }

    /**
     * Frame-rate-independent exponential smoothing step for fluid 60/120Hz cursor response.
     * Uses alpha = 1 - exp(-speed * dtSec) with dt clamped to [1ms, 50ms] so tab switches never jump.
     */
    function stepPointerSurfaceState(current, target, dtMs, speed) {
        const cur = current || { cx: 50, cy: 50, rx: 0, ry: 0, lift: 0, scale: 1 };
        const tgt = target || { cx: 50, cy: 50, rx: 0, ry: 0, lift: 0, scale: 1 };
        const dtSec = Math.max(0.001, Math.min(0.05, (Number(dtMs) || 16.67) / 1000));
        const k = Number.isFinite(Number(speed)) && Number(speed) > 0 ? Number(speed) : 14;
        const a = 1 - Math.exp(-k * dtSec);

        const next = {
            cx: cur.cx + (tgt.cx - cur.cx) * a,
            cy: cur.cy + (tgt.cy - cur.cy) * a,
            rx: cur.rx + (tgt.rx - cur.rx) * a,
            ry: cur.ry + (tgt.ry - cur.ry) * a,
            lift: cur.lift + (tgt.lift - cur.lift) * a,
            scale: cur.scale + (tgt.scale - cur.scale) * a
        };

        const settled =
            Math.abs(tgt.cx - next.cx) < 0.08 &&
            Math.abs(tgt.cy - next.cy) < 0.08 &&
            Math.abs(tgt.rx - next.rx) < 0.025 &&
            Math.abs(tgt.ry - next.ry) < 0.025 &&
            Math.abs(tgt.lift - next.lift) < 0.03 &&
            Math.abs(tgt.scale - next.scale) < 0.0004;

        return { next: settled ? { ...tgt } : next, settled };
    }

    const api = {
        clamp01,
        easeOutCubic,
        easeOutQuart,
        formatWithCommas,
        parseAnimatedMetric,
        formatAnimatedMetric,
        computeStaggerDelay,
        computeChartStaggerDelay,
        computeRayPointerTarget,
        stepRayPointerState,
        computePointerTiltTarget,
        stepPointerSurfaceState
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.tvMotionLogic = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
