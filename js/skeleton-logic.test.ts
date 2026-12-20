import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
    normalizeSkeletonSection,
    computeRemainingHoldMs,
    shouldShowSkeleton,
    buildSectionSkeletonHTML
} = require('./skeleton-logic.js');

test('normalizeSkeletonSection maps known sections and falls back to generic', () => {
    assert.equal(normalizeSkeletonSection('journal'), 'journal');
    assert.equal(normalizeSkeletonSection('  DASHBOARD '), 'dashboard');
    assert.equal(normalizeSkeletonSection('journal-plan'), 'journal-plan');
    assert.equal(normalizeSkeletonSection('journal-cards'), 'journal-cards');
    assert.equal(normalizeSkeletonSection('platform'), 'platform');
    assert.equal(normalizeSkeletonSection('unknown-route'), 'generic');
    assert.equal(normalizeSkeletonSection(''), 'generic');
});

test('computeRemainingHoldMs enforces smooth minimum hold without hanging past elapsed', () => {
    assert.equal(computeRemainingHoldMs(1000, 1050, 220), 170);
    assert.equal(computeRemainingHoldMs(1000, 1220, 220), 0);
    assert.equal(computeRemainingHoldMs(1000, 1800, 220), 0);
    assert.equal(computeRemainingHoldMs(1000, 1050, 0), 0);
    assert.equal(computeRemainingHoldMs(NaN, 1200, 220), 0);
});

test('shouldShowSkeleton only gates first load unless forced', () => {
    assert.equal(shouldShowSkeleton(false, false), true);
    assert.equal(shouldShowSkeleton(true, false), false);
    assert.equal(shouldShowSkeleton(true, true), true);
});

test('buildSectionSkeletonHTML renders rich tailored markup for journal and all core sections', () => {
    const journal = buildSectionSkeletonHTML('journal');
    assert.match(journal, /data-skel-section="journal"/);
    assert.match(journal, /tv-skel-plan-grid/);
    assert.match(journal, /tv-skel-card--trade/);
    assert.equal((journal.match(/tv-skel-card--trade/g) || []).length, 6);

    for (const sec of ['dashboard', 'trades', 'reviews', 'strategies', 'analytics', 'psychology', 'calculators', 'goals', 'news', 'platform']) {
        const html = buildSectionSkeletonHTML(sec);
        assert.match(html, new RegExp(`data-skel-section="${sec}"`));
        assert.match(html, /tv-skel/);
    }

    assert.match(buildSectionSkeletonHTML('trades-rows'), /<tr class="tv-skel-tr"/);
    assert.match(buildSectionSkeletonHTML('settings-accounts'), /tv-skel-acc-item/);
});
