// ============ TradeVault Pure Trade Logic (shared by UI + unit tests) ============
(function (root) {
    const BAD_EMOTIONS = ['FOMO', 'Fear', 'Greedy', 'Anxious'];

    function num(val) {
        if (val === '' || val === null || val === undefined) return null;
        const n = typeof val === 'number' ? val : parseFloat(val);
        return Number.isFinite(n) ? n : null;
    }

    function computeTradeMetrics(input) {
        const i = input || {};
        const entry = num(i.entryPrice);
        const stop = num(i.stopLoss);
        const tp = num(i.takeProfit);
        const exit = num(i.exitPrice);
        const size = num(i.positionSize);
        const bal = num(i.startingBalance) || 0;
        const plIn = num(i.profitLoss);
        const dir = i.direction === 'short' ? 'short' : 'long';

        const risk = (entry !== null && stop !== null && size !== null && size > 0)
            ? +(Math.abs(entry - stop) * size).toFixed(2)
            : null;
        const reward = (entry !== null && tp !== null && size !== null && size > 0)
            ? +(Math.abs(tp - entry) * size).toFixed(2)
            : null;
        const rrRatio = (risk !== null && risk > 0 && reward !== null)
            ? +(reward / risk).toFixed(2)
            : null;
        const riskPct = (risk !== null && bal > 0)
            ? +((risk / bal) * 100).toFixed(2)
            : null;
        const autoPL = (!i.manualPL && entry !== null && exit !== null && size !== null && size > 0)
            ? +((exit - entry) * size * (dir === 'short' ? -1 : 1)).toFixed(2)
            : null;
        const effectivePL = plIn !== null ? plIn : autoPL;
        const autoRMultiple = (!i.manualR && effectivePL !== null && risk !== null && risk > 0)
            ? +(effectivePL / risk).toFixed(2)
            : null;

        return { risk, reward, rrRatio, riskPct, autoPL, autoRMultiple };
    }

    function computeTradeGrade(input) {
        const i = input || {};
        let score = 100;

        let mistakeCount = 0;
        if (Array.isArray(i.mistakes)) {
            mistakeCount = i.mistakes.filter(Boolean).length;
        } else if (typeof i.mistakes === 'string') {
            mistakeCount = i.mistakes.split(',').map(s => s.trim()).filter(Boolean).length;
        } else if (typeof i.mistakeCount === 'number' && i.mistakeCount > 0) {
            mistakeCount = i.mistakeCount;
        }
        score -= mistakeCount * 15;

        if (i.ruleBroken) score -= 30;
        if (i.emotionBefore && BAD_EMOTIONS.includes(i.emotionBefore)) score -= 15;

        const disc = num(i.discipline);
        if (disc !== null && disc < 5) score -= 10;

        score = Math.max(0, Math.min(100, Math.round(score)));
        let grade = 'F';
        if (score >= 90) grade = 'A';
        else if (score >= 80) grade = 'B';
        else if (score >= 70) grade = 'C';
        else if (score >= 60) grade = 'D';
        return { score, grade };
    }

    function extractUnsupportedColumn(err) {
        if (!err) return null;
        const text = [err.message, err.details, err.hint].filter(Boolean).join(' ');
        const pgrst = text.match(/Could not find the ['"]([a-zA-Z0-9_]+)['"] column/i);
        if (pgrst) return pgrst[1];
        const pg = text.match(/column ["']?([a-zA-Z0-9_]+)["']?(?: of relation ["']?[a-zA-Z0-9_]+["']?)? does not exist/i);
        if (pg) return pg[1];
        return null;
    }

    function parseLocalDate(val) {
        if (val instanceof Date) return new Date(val.getTime());
        if (typeof val === 'number') return new Date(val);
        const s = String(val || '').trim();
        if (!s) return new Date(NaN);
        const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00:00(?:\.000)?Z?$)/);
        if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        return new Date(s);
    }

    function getLocalDateKey(val) {
        if (typeof val === 'string') {
            const m = val.trim().match(/^(\d{4}-\d{2}-\d{2})/);
            if (m && val.trim().length === 10) return m[1];
        }
        const d = val == null ? new Date() : parseLocalDate(val);
        if (isNaN(d.getTime())) return '';
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    const api = {
        BAD_EMOTIONS,
        computeTradeMetrics,
        computeTradeGrade,
        extractUnsupportedColumn,
        parseLocalDate,
        getLocalDateKey
    };

    if (typeof window !== 'undefined') {
        root.tvTradesLogic = api;
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
