// ============ TradeVault Pure Trade Logic (shared by UI + unit tests) ============
(function (root) {
    const BAD_EMOTIONS = ['FOMO', 'Fear', 'Greedy', 'Anxious'];

    const SETUP_CHECKLIST_ITEMS = [
        'With HTF trend',
        'At key level',
        'Clear SL & TP',
        'News checked'
    ];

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
        const feesRaw = num(i.fees);
        const fees = feesRaw !== null && feesRaw > 0 ? +feesRaw.toFixed(2) : 0;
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
        const grossPL = (!i.manualPL && entry !== null && exit !== null && size !== null && size > 0)
            ? +((exit - entry) * size * (dir === 'short' ? -1 : 1)).toFixed(2)
            : null;
        const autoPL = grossPL !== null ? +(grossPL - fees).toFixed(2) : null;
        const effectivePL = plIn !== null ? plIn : autoPL;
        const autoRMultiple = (!i.manualR && effectivePL !== null && risk !== null && risk > 0)
            ? +(effectivePL / risk).toFixed(2)
            : null;

        return { risk, reward, rrRatio, riskPct, grossPL, fees, autoPL, autoRMultiple };
    }

    function parseChecklist(raw) {
        if (Array.isArray(raw)) return raw.map(s => String(s || '').trim()).filter(Boolean);
        if (typeof raw !== 'string') return [];
        const s = raw.trim();
        if (!s) return [];
        if (s.startsWith('[')) {
            try {
                const arr = JSON.parse(s);
                if (Array.isArray(arr)) return arr.map(x => String(x || '').trim()).filter(Boolean);
            } catch (e) {}
        }
        return s.split(',').map(x => x.trim()).filter(Boolean);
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

    function computeEdgeAnalytics(trades) {
        const list = Array.isArray(trades) ? trades : [];
        if (!list.length) {
            return {
                totalTrades: 0,
                expectancyR: 0,
                payoffRatio: null,
                bestWinStreak: 0,
                worstLossStreak: 0,
                totalFees: 0,
                netPL: 0,
                symbolStats: []
            };
        }

        const sorted = list.slice().sort((a, b) => {
            const da = parseLocalDate(a.entryDate).getTime() || 0;
            const db = parseLocalDate(b.entryDate).getTime() || 0;
            return da - db;
        });

        let curWin = 0, curLoss = 0, bestWinStreak = 0, worstLossStreak = 0;
        let totalFees = 0, netPL = 0;
        let rSum = 0, rCount = 0;
        let winSum = 0, winCount = 0, lossSum = 0, lossCount = 0;
        const symMap = Object.create(null);

        for (const t of sorted) {
            const pl = num(t.profitLoss) || 0;
            const fee = Math.max(0, num(t.fees) || 0);
            netPL += pl;
            totalFees += fee;

            if (pl > 0) {
                curWin++;
                curLoss = 0;
                if (curWin > bestWinStreak) bestWinStreak = curWin;
                winSum += pl;
                winCount++;
            } else if (pl < 0) {
                curLoss++;
                curWin = 0;
                if (curLoss > worstLossStreak) worstLossStreak = curLoss;
                lossSum += Math.abs(pl);
                lossCount++;
            } else {
                curWin = 0;
                curLoss = 0;
            }

            let rVal = num(t.rMultiple);
            if (rVal === null) {
                const riskAmt = num(t.riskAmount);
                if (riskAmt !== null && riskAmt > 0) rVal = pl / riskAmt;
            }
            if (rVal !== null) {
                rSum += rVal;
                rCount++;
            }

            const sym = String(t.symbol || 'UNKNOWN').trim().toUpperCase() || 'UNKNOWN';
            if (!symMap[sym]) {
                symMap[sym] = {
                    symbol: sym,
                    trades: 0,
                    wins: 0,
                    losses: 0,
                    netPL: 0,
                    grossProfit: 0,
                    grossLoss: 0,
                    rSum: 0,
                    rCount: 0,
                    totalFees: 0,
                    best: -Infinity,
                    worst: Infinity
                };
            }
            const g = symMap[sym];
            g.trades++;
            if (pl > 0) { g.wins++; g.grossProfit += pl; }
            else if (pl < 0) { g.losses++; g.grossLoss += Math.abs(pl); }
            g.netPL += pl;
            g.totalFees += fee;
            if (rVal !== null) { g.rSum += rVal; g.rCount++; }
            if (pl > g.best) g.best = pl;
            if (pl < g.worst) g.worst = pl;
        }

        const avgWin = winCount ? winSum / winCount : 0;
        const avgLoss = lossCount ? lossSum / lossCount : 0;
        const payoffRatio = (winCount > 0 && lossCount > 0 && avgLoss > 0) ? +(avgWin / avgLoss).toFixed(2) : null;

        const symbolStats = Object.values(symMap).map(g => ({
            symbol: g.symbol,
            trades: g.trades,
            wins: g.wins,
            losses: g.losses,
            winRate: g.trades ? +((g.wins / g.trades) * 100).toFixed(1) : 0,
            netPL: +g.netPL.toFixed(2),
            avgR: g.rCount ? +(g.rSum / g.rCount).toFixed(2) : 0,
            profitFactor: g.grossLoss > 0 ? +(g.grossProfit / g.grossLoss).toFixed(2) : (g.grossProfit > 0 ? Infinity : 0),
            totalFees: +g.totalFees.toFixed(2),
            best: g.best === -Infinity ? 0 : +g.best.toFixed(2),
            worst: g.worst === Infinity ? 0 : +g.worst.toFixed(2)
        })).sort((a, b) => b.netPL - a.netPL);

        return {
            totalTrades: sorted.length,
            expectancyR: rCount ? +(rSum / rCount).toFixed(2) : 0,
            payoffRatio,
            bestWinStreak,
            worstLossStreak,
            totalFees: +totalFees.toFixed(2),
            netPL: +netPL.toFixed(2),
            symbolStats
        };
    }

    function computeDailyGuardrails(trades, limits, todayKey) {
        const list = Array.isArray(trades) ? trades : [];
        const lim = limits || {};
        const key = todayKey || getLocalDateKey(new Date());
        const maxTradesRaw = num(lim.maxTrades);
        const maxTrades = maxTradesRaw !== null && maxTradesRaw > 0 ? Math.round(maxTradesRaw) : 0;
        const dailyLossRaw = num(lim.dailyLossLimit);
        const dailyLossLimit = dailyLossRaw !== null && dailyLossRaw > 0 ? +dailyLossRaw.toFixed(2) : 0;

        let tradesToday = 0;
        let todayPL = 0;
        for (const t of list) {
            if (getLocalDateKey(t.entryDate) === key) {
                tradesToday++;
                todayPL += num(t.profitLoss) || 0;
            }
        }
        todayPL = +todayPL.toFixed(2);
        const lossUsed = +Math.max(0, -todayPL).toFixed(2);
        const tradesRemaining = maxTrades > 0 ? Math.max(0, maxTrades - tradesToday) : null;
        const lossRemaining = dailyLossLimit > 0 ? +Math.max(0, dailyLossLimit - lossUsed).toFixed(2) : null;

        return {
            tradesToday,
            maxTrades,
            tradesExceeded: maxTrades > 0 && tradesToday >= maxTrades,
            tradesOver: maxTrades > 0 && tradesToday > maxTrades,
            tradesRemaining,
            todayPL,
            dailyLossLimit,
            lossUsed,
            lossRemaining,
            lossExceeded: dailyLossLimit > 0 && lossUsed >= dailyLossLimit,
            tradePct: maxTrades > 0 ? Math.min(100, Math.round((tradesToday / maxTrades) * 100)) : 0,
            lossPct: dailyLossLimit > 0 ? Math.min(100, Math.round((lossUsed / dailyLossLimit) * 100)) : 0
        };
    }

    const LIGHT_TRADE_COLUMNS = [
        'id', 'user_id', 'account_id', 'symbol', 'market', 'direction',
        'entry_date', 'entry_price', 'exit_price', 'stop_loss', 'take_profit',
        'position_size', 'leverage', 'fees', 'swap', 'profit_loss', 'r_multiple',
        'strategy', 'setup_type', 'timeframe', 'session', 'market_condition',
        'emotion_before', 'discipline', 'confidence', 'mistakes', 'rule_broken',
        'trade_grade', 'trade_score', 'risk_amount', 'risk_pct', 'potential_profit',
        'notes', 'tags', 'checklist', 'created_at'
    ];

    function stripUnsupportedSelectColumn(columns, colName) {
        const list = Array.isArray(columns) ? columns.slice() : [];
        if (!colName) return list;
        return list.filter(c => c !== colName);
    }

    function createQueryCache(ttlMs = 4000) {
        let entries = Object.create(null);
        let inFlight = Object.create(null);
        let generation = 0;

        async function getOrFetch(key, fetcher, nowFn) {
            const now = typeof nowFn === 'function' ? nowFn() : Date.now();
            const cached = entries[key];
            if (cached && (now - cached.ts) < ttlMs) {
                return Array.isArray(cached.value) ? cached.value.slice() : cached.value;
            }
            if (inFlight[key]) {
                const shared = await inFlight[key];
                return Array.isArray(shared) ? shared.slice() : shared;
            }
            const reqGen = generation;
            const promise = new Promise((resolve, reject) => {
                try {
                    Promise.resolve(fetcher()).then(resolve, reject);
                } catch (err) {
                    reject(err);
                }
            }).then((val) => {
                if (reqGen === generation) {
                    const ts = typeof nowFn === 'function' ? nowFn() : Date.now();
                    entries[key] = { value: val, ts };
                }
                if (inFlight[key] === promise) delete inFlight[key];
                return val;
            }).catch((err) => {
                if (inFlight[key] === promise) delete inFlight[key];
                throw err;
            });
            inFlight[key] = promise;
            const result = await promise;
            return Array.isArray(result) ? result.slice() : result;
        }

        function invalidate(key) {
            if (key !== undefined) {
                delete entries[key];
                delete inFlight[key];
                generation++;
            } else {
                entries = Object.create(null);
                inFlight = Object.create(null);
                generation++;
            }
        }

        return { getOrFetch, invalidate, getGeneration: () => generation };
    }

    function formatAxisCurrency(value, currencySymbol) {
        const sym = (typeof currencySymbol === 'string' && currencySymbol.length > 0) ? currencySymbol : '$';
        const n = Number(value) || 0;
        if (Math.abs(n) < 1e-9) return sym + '0';
        const neg = n < 0;
        const abs = Math.abs(n);
        let formatted;
        if (abs >= 1e6) {
            const m = abs / 1e6;
            formatted = (Math.abs(m - Math.round(m)) < 0.05 ? String(Math.round(m)) : m.toFixed(1)) + 'M';
        } else if (Math.abs(abs - Math.round(abs)) < 1e-6) {
            formatted = Math.round(abs).toLocaleString('en-US');
        } else {
            formatted = abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }
        return (neg ? '-' : '') + sym + formatted;
    }

    function computeEquityCurveSummary(trades) {
        const list = Array.isArray(trades) ? trades : [];
        if (!list.length) {
            return {
                dates: [],
                data: [],
                deltas: [],
                symbols: [],
                netEquity: 0,
                peakEquity: 0,
                troughEquity: 0,
                maxDrawdown: 0,
                tradeCount: 0,
                isPositive: true
            };
        }

        const indexed = list.map((t, idx) => ({ t, idx }));
        indexed.sort((a, b) => {
            const da = parseLocalDate(a.t && a.t.entryDate).getTime() || 0;
            const db = parseLocalDate(b.t && b.t.entryDate).getTime() || 0;
            if (da !== db) return da - db;
            const ca = a.t && a.t.createdAt ? new Date(a.t.createdAt).getTime() : 0;
            const cb = b.t && b.t.createdAt ? new Date(b.t.createdAt).getTime() : 0;
            if (ca !== cb) return ca - cb;
            return a.idx - b.idx;
        });

        const dates = [];
        const data = [];
        const deltas = [];
        const symbols = [];
        let cumulative = 0;
        let peak = 0;
        let trough = 0;
        let maxDrawdown = 0;

        for (const item of indexed) {
            const t = item.t || {};
            const delta = +(num(t.profitLoss) || 0).toFixed(2);
            cumulative = +(cumulative + delta).toFixed(2);
            peak = Math.max(peak, cumulative);
            trough = Math.min(trough, cumulative);
            maxDrawdown = Math.max(maxDrawdown, +(peak - cumulative).toFixed(2));
            dates.push(t.entryDate || '');
            data.push(cumulative);
            deltas.push(delta);
            symbols.push(String(t.symbol || '').trim());
        }

        return {
            dates,
            data,
            deltas,
            symbols,
            netEquity: cumulative,
            peakEquity: +peak.toFixed(2),
            troughEquity: +trough.toFixed(2),
            maxDrawdown: +maxDrawdown.toFixed(2),
            tradeCount: indexed.length,
            isPositive: cumulative >= 0
        };
    }

    function computeDoughnutTooltipPosition(opts = {}) {
        const cx = Number(opts.cx) || 0;
        const cy = Number(opts.cy) || 0;
        const outerRadius = Math.max(0, Number(opts.outerRadius) || 0);
        const startAngle = Number(opts.startAngle) || 0;
        const endAngle = Number(opts.endAngle) || 0;
        const canvasWidth = Math.max(0, Number(opts.canvasWidth) || 0);
        const top = Number.isFinite(Number(opts.top)) ? Number(opts.top) : 0;
        const bottom = Number.isFinite(Number(opts.bottom)) ? Number(opts.bottom) : (cy + outerRadius);
        const tooltipWidth = Math.max(120, Number(opts.tooltipWidth) || 170);

        const midAngle = (startAngle + endAngle) / 2;
        const dx = Math.cos(midAngle);
        const dy = Math.sin(midAngle);
        const isRight = dx >= 0;

        const sideOffset = Math.max(outerRadius * 0.88, Math.abs(dx) * (outerRadius + 8));
        const anchorRightX = cx + sideOffset;
        const anchorLeftX = cx - sideOffset;
        const rightRoom = canvasWidth - anchorRightX;
        const leftRoom = anchorLeftX;

        const minY = top + 28;
        const maxY = Math.max(minY, bottom - 28);
        const rawY = cy + dy * (outerRadius * 0.55);
        const clampedY = Math.min(maxY, Math.max(minY, rawY));

        if (isRight && rightRoom >= tooltipWidth) {
            return { x: anchorRightX, y: clampedY, xAlign: 'left', yAlign: 'center', outside: true };
        }
        if (!isRight && leftRoom >= tooltipWidth) {
            return { x: anchorLeftX, y: clampedY, xAlign: 'right', yAlign: 'center', outside: true };
        }

        // Fallback on narrow cards: place cleanly near top/bottom rim so caret stays inside canvas
        const preferTop = dy < 0;
        return {
            x: cx,
            y: preferTop ? Math.max(top + 8, cy - outerRadius * 0.88) : Math.min(bottom - 8, cy + outerRadius * 0.88),
            xAlign: 'center',
            yAlign: preferTop ? 'top' : 'bottom',
            outside: false
        };
    }

    const api = {
        BAD_EMOTIONS,
        SETUP_CHECKLIST_ITEMS,
        LIGHT_TRADE_COLUMNS,
        computeTradeMetrics,
        computeTradeGrade,
        parseChecklist,
        computeEdgeAnalytics,
        computeDailyGuardrails,
        formatAxisCurrency,
        computeEquityCurveSummary,
        computeDoughnutTooltipPosition,
        extractUnsupportedColumn,
        stripUnsupportedSelectColumn,
        createQueryCache,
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
