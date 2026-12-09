import test from 'node:test';
import assert from 'node:assert/strict';
import tradesLogic from './trades-logic.js';

const {
    computeTradeMetrics, computeTradeGrade, extractUnsupportedColumn,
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
    assert.equal(res.autoPL, 50);
    assert.equal(res.autoRMultiple, 2.5);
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
