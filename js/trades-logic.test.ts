import test from 'node:test';
import assert from 'node:assert/strict';
import tradesLogic from './trades-logic.js';

const {
    SETUP_CHECKLIST_ITEMS,
    computeTradeMetrics, computeTradeGrade, parseChecklist,
    computeEdgeAnalytics, computeDailyGuardrails, extractUnsupportedColumn,
    formatAxisCurrency, computeEquityCurveSummary, computeDoughnutTooltipPosition,
    parseLocalDate, getLocalDateKey, LIGHT_TRADE_COLUMNS,
    stripUnsupportedSelectColumn, createQueryCache
} = tradesLogic;

test('computeTradeMetrics computes Long risk, reward, R:R, risk%, auto P&L, and R multiple', () => {
    const res = computeTradeMetrics({
        entryPrice: 2650,
        stopLoss: 2640,
        takeProfit: 2680,
        exitPrice: 2675,
        positionSize: 2,
        direction: 'long',
        startingBalance: 10000
    });
    assert.equal(res.risk, 20);
    assert.equal(res.reward, 60);
    assert.equal(res.rrRatio, 3);
    assert.equal(res.riskPct, 0.2);
    assert.equal(res.grossPL, 50);
    assert.equal(res.fees, 0);
    assert.equal(res.autoPL, 50);
    assert.equal(res.autoRMultiple, 2.5);
});

test('computeTradeMetrics deducts fees from net autoPL and updates R multiple', () => {
    const res = computeTradeMetrics({
        entryPrice: 2650,
        stopLoss: 2640,
        takeProfit: 2670,
        exitPrice: 2665,
        positionSize: 1,
        fees: 5,
        direction: 'long'
    });
    assert.equal(res.grossPL, 15);
    assert.equal(res.fees, 5);
    assert.equal(res.autoPL, 10);
    assert.equal(res.autoRMultiple, 1);
});

test('computeTradeMetrics computes Short direction P&L and respects manual overrides', () => {
    const resShort = computeTradeMetrics({
        entryPrice: 1.1000,
        stopLoss: 1.1050,
        exitPrice: 1.0900,
        positionSize: 1000,
        direction: 'short'
    });
    assert.equal(resShort.risk, 5);
    assert.equal(resShort.autoPL, 10);
    assert.equal(resShort.autoRMultiple, 2);

    const resManual = computeTradeMetrics({
        entryPrice: 2650,
        stopLoss: 2640,
        exitPrice: 2675,
        positionSize: 2,
        profitLoss: 42,
        manualPL: true
    });
    assert.equal(resManual.autoPL, null);
    assert.equal(resManual.autoRMultiple, 2.1);

    const resManualBoth = computeTradeMetrics({
        entryPrice: 2650,
        stopLoss: 2640,
        exitPrice: 2675,
        positionSize: 2,
        profitLoss: 42,
        manualPL: true,
        manualR: true
    });
    assert.equal(resManualBoth.autoPL, null);
    assert.equal(resManualBoth.autoRMultiple, null);
});

test('computeTradeGrade starts clean forms at A (100) and deducts accurately', () => {
    assert.deepEqual(computeTradeGrade({}), { score: 100, grade: 'A' });
    assert.deepEqual(computeTradeGrade({ mistakes: ['FOMO'] }), { score: 85, grade: 'B' });
    assert.deepEqual(computeTradeGrade({ ruleBroken: true }), { score: 70, grade: 'C' });
    assert.deepEqual(computeTradeGrade({ emotionBefore: 'FOMO' }), { score: 85, grade: 'B' });
    assert.deepEqual(computeTradeGrade({ discipline: 4 }), { score: 90, grade: 'A' });
    assert.deepEqual(
        computeTradeGrade({ mistakes: ['FOMO', 'Revenge', 'Overtrading'], ruleBroken: true, emotionBefore: 'Fear', discipline: 2 }),
        { score: 0, grade: 'F' }
    );
});

test('parseChecklist parses arrays, JSON strings, and comma-separated items cleanly', () => {
    assert.equal(SETUP_CHECKLIST_ITEMS.length, 4);
    assert.deepEqual(parseChecklist('With HTF trend, Clear SL & TP'), ['With HTF trend', 'Clear SL & TP']);
    assert.deepEqual(parseChecklist(['At key level', '  News checked  ']), ['At key level', 'News checked']);
    assert.deepEqual(parseChecklist('["With HTF trend","At key level"]'), ['With HTF trend', 'At key level']);
    assert.deepEqual(parseChecklist(''), []);
});

test('computeEdgeAnalytics calculates expectancyR, payoffRatio, streaks, fees, and symbol breakdown', () => {
    const empty = computeEdgeAnalytics([]);
    assert.equal(empty.totalTrades, 0);
    assert.equal(empty.symbolStats.length, 0);

    const res = computeEdgeAnalytics([
        { symbol: 'XAUUSD', entryDate: '2026-12-01', profitLoss: 100, rMultiple: 2, fees: 4 },
        { symbol: 'XAUUSD', entryDate: '2026-12-02', profitLoss: 200, rMultiple: 4, fees: 6 },
        { symbol: 'EURUSD', entryDate: '2026-12-03', profitLoss: -50, rMultiple: -1, fees: 2 },
        { symbol: 'EURUSD', entryDate: '2026-12-04', profitLoss: -50, riskAmount: 50, fees: 3 },
        { symbol: 'EURUSD', entryDate: '2026-12-05', profitLoss: 150, rMultiple: 3, fees: 5 }
    ]);

    assert.equal(res.totalTrades, 5);
    assert.equal(res.expectancyR, 1.4); // (2 + 4 - 1 - 1 + 3) / 5 = 7 / 5 = 1.4
    assert.equal(res.payoffRatio, 3); // avgWin = 450 / 3 = 150; avgLoss = 100 / 2 = 50; 150 / 50 = 3
    assert.equal(res.bestWinStreak, 2);
    assert.equal(res.worstLossStreak, 2);
    assert.equal(res.totalFees, 20);
    assert.equal(res.netPL, 350);
    assert.equal(res.symbolStats.length, 2);
    assert.equal(res.symbolStats[0].symbol, 'XAUUSD');
    assert.equal(res.symbolStats[0].winRate, 100);
    assert.equal(res.symbolStats[0].netPL, 300);
    assert.equal(res.symbolStats[0].avgR, 3);
    assert.equal(res.symbolStats[0].profitFactor, Infinity);
    assert.equal(res.symbolStats[1].symbol, 'EURUSD');
    assert.equal(res.symbolStats[1].netPL, 50);
    assert.equal(res.symbolStats[1].profitFactor, 1.5);
    assert.equal(res.symbolStats[1].best, 150);
    assert.equal(res.symbolStats[1].worst, -50);
});

test('computeDailyGuardrails tracks today trades, daily loss, and threshold breaches', () => {
    const res = computeDailyGuardrails(
        [
            { entryDate: '2026-12-09', profitLoss: -120 },
            { entryDate: '2026-12-09', profitLoss: -130 },
            { entryDate: '2026-12-08', profitLoss: 500 }
        ],
        { maxTrades: 2, dailyLossLimit: 250 },
        '2026-12-09'
    );
    assert.equal(res.tradesToday, 2);
    assert.equal(res.tradesRemaining, 0);
    assert.equal(res.tradesExceeded, true);
    assert.equal(res.tradesOver, false);
    assert.equal(res.todayPL, -250);
    assert.equal(res.lossUsed, 250);
    assert.equal(res.lossRemaining, 0);
    assert.equal(res.lossExceeded, true);
    assert.equal(res.tradePct, 100);
    assert.equal(res.lossPct, 100);
});

test('extractUnsupportedColumn handles PostgREST PGRST204 and Postgres 42703 messages', () => {
    assert.equal(
        extractUnsupportedColumn({ message: "Could not find the 'takeProfit' column of 'trades' in the schema cache" }),
        'takeProfit'
    );
    assert.equal(
        extractUnsupportedColumn({ message: 'column "tradeGrade" of relation "trades" does not exist' }),
        'tradeGrade'
    );
    assert.equal(extractUnsupportedColumn({ message: 'duplicate key value violates unique constraint' }), null);
});

test('parseLocalDate and getLocalDateKey avoid UTC-midnight off-by-one-day shifts', () => {
    const d = parseLocalDate('2026-12-06');
    assert.equal(d.getFullYear(), 2026);
    assert.equal(d.getMonth(), 11);
    assert.equal(d.getDate(), 6);

    const midnightIso = parseLocalDate('2026-12-06T00:00:00.000Z');
    assert.equal(midnightIso.getFullYear(), 2026);
    assert.equal(midnightIso.getMonth(), 11);
    assert.equal(midnightIso.getDate(), 6);

    assert.equal(getLocalDateKey('2026-12-06'), '2026-12-06');
    assert.equal(getLocalDateKey(new Date(2026, 11, 6, 23, 45)), '2026-12-06');
    assert.equal(Number.isNaN(parseLocalDate('').getTime()), true);
});

test('LIGHT_TRADE_COLUMNS excludes heavy screenshot blobs and supports column stripping', () => {
    assert.equal(LIGHT_TRADE_COLUMNS.includes('screenshot_url'), false);
    assert.equal(LIGHT_TRADE_COLUMNS.includes('screenshots'), false);
    assert.equal(LIGHT_TRADE_COLUMNS.includes('profit_loss'), true);
    const trimmed = stripUnsupportedSelectColumn(LIGHT_TRADE_COLUMNS, 'trade_grade');
    assert.equal(trimmed.includes('trade_grade'), false);
    assert.equal(LIGHT_TRADE_COLUMNS.includes('trade_grade'), true);
});

test('createQueryCache coalesces concurrent requests, serves TTL hits, and invalidates safely across mutations', async () => {
    let now = 1000;
    let fetches = 0;
    const cache = createQueryCache(3000);

    const [a, b, c] = await Promise.all([
        cache.getOrFetch('acc1', async () => { fetches++; return [{ id: 1 }, { id: 2 }]; }, () => now),
        cache.getOrFetch('acc1', async () => { fetches++; return [{ id: 1 }, { id: 2 }]; }, () => now),
        cache.getOrFetch('acc1', async () => { fetches++; return [{ id: 1 }, { id: 2 }]; }, () => now)
    ]);
    assert.equal(fetches, 1);
    assert.deepEqual(a, [{ id: 1 }, { id: 2 }]);
    assert.deepEqual(b, [{ id: 1 }, { id: 2 }]);
    assert.deepEqual(c, [{ id: 1 }, { id: 2 }]);

    // Returned array copy prevents caller in-place sort/splice from poisoning cache
    a.reverse();
    now = 2500;
    const cachedHit = await cache.getOrFetch('acc1', async () => { fetches++; return [{ id: 99 }]; }, () => now);
    assert.equal(fetches, 1);
    assert.deepEqual(cachedHit, [{ id: 1 }, { id: 2 }]);

    // After TTL expires, fetches fresh data
    now = 4500;
    const expiredHit = await cache.getOrFetch('acc1', async () => { fetches++; return [{ id: 3 }]; }, () => now);
    assert.equal(fetches, 2);
    assert.deepEqual(expiredHit, [{ id: 3 }]);

    // In-flight stale fetch invalidated mid-flight must not populate cache
    now = 8000;
    let resolveStale!: (v: Array<{ id: number }>) => void;
    const stalePromise = cache.getOrFetch('acc1', () => new Promise(res => { resolveStale = res; fetches++; }), () => now);
    cache.invalidate();
    resolveStale([{ id: 999 }]);
    await stalePromise;

    const freshAfterInvalidation = await cache.getOrFetch('acc1', async () => { fetches++; return [{ id: 4 }]; }, () => now);
    assert.equal(fetches, 4);
    assert.deepEqual(freshAfterInvalidation, [{ id: 4 }]);
});

test('formatAxisCurrency formats thousands separators, negatives, decimals, and zero cleanly', () => {
    assert.equal(formatAxisCurrency(0), '$0');
    assert.equal(formatAxisCurrency(-0), '$0');
    assert.equal(formatAxisCurrency(6000), '$6,000');
    assert.equal(formatAxisCurrency(-2000), '-$2,000');
    assert.equal(formatAxisCurrency(125.5), '$125.50');
    assert.equal(formatAxisCurrency(-42.25), '-$42.25');
    assert.equal(formatAxisCurrency(1500000), '$1.5M');
});

test('computeEquityCurveSummary sorts chronologically, tracks deltas, peak, trough, and maxDrawdown', () => {
    const empty = computeEquityCurveSummary([]);
    assert.equal(empty.tradeCount, 0);
    assert.equal(empty.netEquity, 0);
    assert.equal(empty.peakEquity, 0);
    assert.equal(empty.maxDrawdown, 0);
    assert.equal(empty.isPositive, true);

    const summary = computeEquityCurveSummary([
        { entryDate: '2026-10-18', symbol: 'XAUUSD', profitLoss: -600 },
        { entryDate: '2026-10-14', symbol: 'EURUSD', profitLoss: 400 },
        { entryDate: '2026-11-03', symbol: 'NAS100', profitLoss: 1500 },
        { entryDate: '2026-11-10', symbol: 'NAS100', profitLoss: -300 },
        { entryDate: '2026-12-03', symbol: 'XAUUSD', profitLoss: 3800 }
    ]);

    assert.equal(summary.tradeCount, 5);
    assert.deepEqual(summary.dates, ['2026-10-14', '2026-10-18', '2026-11-03', '2026-11-10', '2026-12-03']);
    assert.deepEqual(summary.deltas, [400, -600, 1500, -300, 3800]);
    assert.deepEqual(summary.data, [400, -200, 1300, 1000, 4800]);
    assert.deepEqual(summary.symbols, ['EURUSD', 'XAUUSD', 'NAS100', 'NAS100', 'XAUUSD']);
    assert.equal(summary.netEquity, 4800);
    assert.equal(summary.peakEquity, 4800);
    assert.equal(summary.troughEquity, -200);
    assert.equal(summary.maxDrawdown, 600);
    assert.equal(summary.isPositive, true);

    const redSummary = computeEquityCurveSummary([
        { entryDate: '2026-12-01', profitLoss: 200 },
        { entryDate: '2026-12-02', profitLoss: -500 }
    ]);
    assert.equal(redSummary.netEquity, -300);
    assert.equal(redSummary.peakEquity, 200);
    assert.equal(redSummary.maxDrawdown, 500);
    assert.equal(redSummary.isPositive, false);
});

test('computeDoughnutTooltipPosition places tooltips outside ring on wide canvases and falls back safely on narrow ones', () => {
    const rightSlice = computeDoughnutTooltipPosition({
        cx: 270,
        cy: 112,
        innerRadius: 72,
        outerRadius: 98,
        startAngle: -Math.PI / 2,
        endAngle: Math.PI * 0.72,
        canvasWidth: 540,
        top: 6,
        bottom: 224,
        tooltipWidth: 170
    });
    assert.equal(rightSlice.outside, true);
    assert.equal(rightSlice.xAlign, 'left');
    assert.equal(rightSlice.yAlign, 'center');
    assert.ok(rightSlice.x > 270 + 72, 'Right slice anchor should sit outside inner center hole');

    const leftSlice = computeDoughnutTooltipPosition({
        cx: 270,
        cy: 112,
        innerRadius: 72,
        outerRadius: 98,
        startAngle: Math.PI * 0.72,
        endAngle: Math.PI * 1.5,
        canvasWidth: 540,
        top: 6,
        bottom: 224,
        tooltipWidth: 170
    });
    assert.equal(leftSlice.outside, true);
    assert.equal(leftSlice.xAlign, 'right');
    assert.equal(leftSlice.yAlign, 'center');
    assert.ok(leftSlice.x < 270 - 72, 'Left slice anchor should sit outside inner center hole');

    const narrowSlice = computeDoughnutTooltipPosition({
        cx: 155,
        cy: 100,
        innerRadius: 56,
        outerRadius: 78,
        startAngle: Math.PI * 0.72,
        endAngle: Math.PI * 1.5,
        canvasWidth: 310,
        top: 6,
        bottom: 190,
        tooltipWidth: 170
    });
    assert.equal(narrowSlice.outside, false);
    assert.equal(narrowSlice.xAlign, 'center');
    assert.equal(narrowSlice.x, 155);
});

