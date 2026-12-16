import test from 'node:test';
import assert from 'node:assert/strict';
import polishLogic from './polish-logic.js';

const { parseFormattedMetric, formatInterpolatedMetric } = polishLogic;

test('parses and interpolates positive currency with thousands separators', () => {
    const parsed = parseFormattedMetric('$14,567.67');
    assert.ok(parsed);
    assert.equal(parsed.target, 14567.67);
    assert.equal(parsed.decimals, 2);
    assert.equal(parsed.useCommas, true);
    assert.equal(formatInterpolatedMetric(parsed, 0), '$0.00');
    assert.equal(formatInterpolatedMetric(parsed, 0.5), '$7,283.84');
    assert.equal(formatInterpolatedMetric(parsed, 1), '$14,567.67');
});

test('parses and interpolates negative currency strings', () => {
    const parsed = parseFormattedMetric('-$156.25');
    assert.ok(parsed);
    assert.equal(parsed.sign, '-');
    assert.equal(parsed.prefix, '$');
    assert.equal(parsed.target, 156.25);
    assert.equal(formatInterpolatedMetric(parsed, 0), '$0.00');
    assert.equal(formatInterpolatedMetric(parsed, 0.5), '-$78.13');
    assert.equal(formatInterpolatedMetric(parsed, 1), '-$156.25');

    const alt = parseFormattedMetric('$-42.50');
    assert.ok(alt);
    assert.equal(formatInterpolatedMetric(alt, 0.5), '-$21.25');
    assert.equal(formatInterpolatedMetric(alt, 1), '$-42.50');
});

test('parses percentages, R-multiples, streaks, and plain integers', () => {
    const pct = parseFormattedMetric('69.6%');
    assert.ok(pct);
    assert.equal(formatInterpolatedMetric(pct, 0.5), '34.8%');
    assert.equal(formatInterpolatedMetric(pct, 1), '69.6%');

    const r = parseFormattedMetric('+1.36R');
    assert.ok(r);
    assert.equal(formatInterpolatedMetric(r, 0.5), '+0.68R');
    assert.equal(formatInterpolatedMetric(r, 1), '+1.36R');

    const streak = parseFormattedMetric('7 wins');
    assert.ok(streak);
    assert.equal(formatInterpolatedMetric(streak, 0.5), '4 wins');
    assert.equal(formatInterpolatedMetric(streak, 1), '7 wins');

    const count = parseFormattedMetric('84');
    assert.ok(count);
    assert.equal(formatInterpolatedMetric(count, 0.5), '42');
    assert.equal(formatInterpolatedMetric(count, 1), '84');
});

test('ignores dates, compound ratios, and symbolic placeholders', () => {
    assert.equal(parseFormattedMetric('—'), null);
    assert.equal(parseFormattedMetric('∞'), null);
    assert.equal(parseFormattedMetric('▼ worse'), null);
    assert.equal(parseFormattedMetric('7W / 3L'), null);
    assert.equal(parseFormattedMetric('2.50 : 1'), null);
    assert.equal(parseFormattedMetric('Mar 14, 2026'), null);
});
