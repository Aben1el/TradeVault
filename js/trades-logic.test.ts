import test from 'node:test';
import assert from 'node:assert/strict';
import tradesLogic from './trades-logic.js';

const { computeTradeMetrics, computeTradeGrade, extractUnsupportedColumn } = tradesLogic;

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
