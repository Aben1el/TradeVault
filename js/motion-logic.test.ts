import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const motion = require('./motion-logic.js');

test('parseAnimatedMetric handles negative currency, positive commas, percentages, R-multiples, and streaks', () => {
    const negUsd = motion.parseAnimatedMetric('-$450.25');
    assert.deepEqual(negUsd, {
        raw: '-$450.25',
        sign: '-',
        prefix: '$',
        target: 450.25,
        decimals: 2,
        hasCommas: false,
        suffix: ''
    });

    const bigUsd = motion.parseAnimatedMetric('$12,480.50');
    assert.deepEqual(bigUsd, {
        raw: '$12,480.50',
        sign: '',
        prefix: '$',
        target: 12480.5,
        decimals: 2,
        hasCommas: true,
        suffix: ''
    });

    const eurNeg = motion.parseAnimatedMetric('-€1,020.00');
    assert.equal(eurNeg?.sign, '-');
    assert.equal(eurNeg?.prefix, '€');
    assert.equal(eurNeg?.target, 1020);
    assert.equal(eurNeg?.hasCommas, true);

    const rMult = motion.parseAnimatedMetric('+1.84R');
    assert.equal(rMult?.sign, '+');
    assert.equal(rMult?.target, 1.84);
    assert.equal(rMult?.decimals, 2);
    assert.equal(rMult?.suffix, 'R');

    const pct = motion.parseAnimatedMetric('64.5%');
    assert.equal(pct?.target, 64.5);
    assert.equal(pct?.decimals, 1);
    assert.equal(pct?.suffix, '%');

    const streak = motion.parseAnimatedMetric('4 wins');
    assert.equal(streak?.target, 4);
    assert.equal(streak?.decimals, 0);
    assert.equal(streak?.suffix, ' wins');
});

test('parseAnimatedMetric rejects compound strings, ratios, symbols, and calendar dates', () => {
    for (const s of ['—', '∞', '3W / 2L', '1.85 : 1', '3 / 10', 'Apr 24, 2026', '▲ better', '▼ worse', '$1,250.00 / $10,000.00', '']) {
        assert.equal(motion.parseAnimatedMetric(s), null, `Expected null for "${s}"`);
    }
});

test('formatAnimatedMetric preserves sign, commas, prefix, decimals, avoids -$0.00, and returns exact raw at progress 1', () => {
    const negUsd = motion.parseAnimatedMetric('-$450.25');
    assert.equal(motion.formatAnimatedMetric(negUsd, 0), '$0.00');
    const midNeg = motion.formatAnimatedMetric(negUsd, 0.5);
    assert.ok(midNeg.startsWith('-$'), `Expected negative currency mid-animation, got "${midNeg}"`);
    assert.equal(motion.formatAnimatedMetric(negUsd, 1), '-$450.25');

    const bigUsd = motion.parseAnimatedMetric('$12,480.50');
    assert.equal(motion.formatAnimatedMetric(bigUsd, 0), '$0.00');
    const midBig = motion.formatAnimatedMetric(bigUsd, 0.5);
    assert.ok(midBig.includes(','), `Expected comma formatting at midpoint, got "${midBig}"`);
    assert.equal(motion.formatAnimatedMetric(bigUsd, 1), '$12,480.50');

    const rMult = motion.parseAnimatedMetric('+1.84R');
    assert.equal(motion.formatAnimatedMetric(rMult, 0), '0.00R');
    assert.equal(motion.formatAnimatedMetric(rMult, 0.5).startsWith('+'), true);
    assert.equal(motion.formatAnimatedMetric(rMult, 1), '+1.84R');
});

test('stagger delay calculations ramp monotonically and obey caps', () => {
    assert.equal(motion.computeStaggerDelay(0, 45, 360), 0);
    assert.equal(motion.computeStaggerDelay(4, 45, 360), 180);
    assert.equal(motion.computeStaggerDelay(20, 45, 360), 360);

    assert.equal(motion.computeChartStaggerDelay(0, 1, 560), 0);
    assert.equal(motion.computeChartStaggerDelay(0, 10, 560), 0);
    assert.equal(motion.computeChartStaggerDelay(9, 10, 560), 560);
    assert.ok(motion.computeChartStaggerDelay(4, 10, 560) < motion.computeChartStaggerDelay(5, 10, 560));
});

test('computeRayPointerTarget steers top-left rays smoothly with cursor position and clamps bounds', () => {
    const upperRight = motion.computeRayPointerTarget(1320, 120, 1440, 900);
    const lowerLeft = motion.computeRayPointerTarget(160, 820, 1440, 900);
    assert.ok(upperRight.rot < 0, `Expected upper-right pointer to tilt counter-clockwise, got ${upperRight.rot}`);
    assert.ok(lowerLeft.rot > 0, `Expected lower-left pointer to tilt clockwise, got ${lowerLeft.rot}`);
    assert.ok(upperRight.shiftX > lowerLeft.shiftX);
    assert.ok(lowerLeft.shiftY > upperRight.shiftY);
    assert.ok(upperRight.rot >= -14 && upperRight.rot <= 14);
    assert.ok(lowerLeft.rot >= -14 && lowerLeft.rot <= 14);
    assert.ok(upperRight.boost >= 0 && upperRight.boost <= 1);
});

test('stepRayPointerState lerps smoothly and settles cleanly at target', () => {
    const start = { rot: 0, shiftX: 0, shiftY: 0, boost: 0.35 };
    const target = { rot: 10, shiftX: 20, shiftY: -10, boost: 0.9 };
    const step1 = motion.stepRayPointerState(start, target, 0.25);
    assert.equal(step1.settled, false);
    assert.equal(step1.next.rot, 2.5);
    assert.equal(step1.next.shiftX, 5);

    const near = { rot: 9.99, shiftX: 19.99, shiftY: -9.99, boost: 0.899 };
    const step2 = motion.stepRayPointerState(near, target, 0.25);
    assert.equal(step2.settled, true);
    assert.deepEqual(step2.next, target);
});

