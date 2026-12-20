import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const themeLogic = require('./theme-logic.js');

test('THEME_MODES contains dark and light (white)', () => {
    const ids = themeLogic.THEME_MODES.map((m: { id: string }) => m.id);
    assert.deepEqual(ids, ['dark', 'light']);
});

test('THEME_PALETTES has 8 unique curated palettes with complete swatches', () => {
    assert.equal(themeLogic.THEME_PALETTES.length, 8);
    const ids = new Set(themeLogic.THEME_PALETTES.map((p: { id: string }) => p.id));
    assert.equal(ids.size, 8);
    for (const p of themeLogic.THEME_PALETTES) {
        assert.ok(p.name.length > 0);
        assert.ok(p.tagline.length > 0);
        assert.equal(p.darkSwatch.length, 3);
        assert.equal(p.lightSwatch.length, 3);
        assert.match(p.accentDark, /^#[0-9A-Fa-f]{6}$/);
        assert.match(p.accentLight, /^#[0-9A-Fa-f]{6}$/);
    }
});

test('normalizeMode handles white, light, dark, and invalid inputs', () => {
    assert.equal(themeLogic.normalizeMode('light'), 'light');
    assert.equal(themeLogic.normalizeMode('white'), 'light');
    assert.equal(themeLogic.normalizeMode('DARK'), 'dark');
    assert.equal(themeLogic.normalizeMode('invalid'), 'dark');
    assert.equal(themeLogic.normalizeMode(''), 'dark');
});

test('normalizePalette and getPaletteById fall back to obsidian', () => {
    assert.equal(themeLogic.normalizePalette('emerald'), 'emerald');
    assert.equal(themeLogic.normalizePalette('MIDNIGHT'), 'midnight');
    assert.equal(themeLogic.normalizePalette('neon-pink'), 'obsidian');
    assert.equal(themeLogic.getPaletteById('amber').name, 'Warm Amber');
    assert.equal(themeLogic.getPaletteById('unknown').id, 'obsidian');
});

test('clampVeil clamps values between 20 and 100 with default 70', () => {
    assert.equal(themeLogic.clampVeil(5), 20);
    assert.equal(themeLogic.clampVeil(150), 100);
    assert.equal(themeLogic.clampVeil(65), 65);
    assert.equal(themeLogic.clampVeil('NaN'), 70);
});

test('formatSafeBgUrl allows http(s), data:image, blob and rejects unsafe schemes', () => {
    assert.equal(themeLogic.formatSafeBgUrl('https://cdn.example.com/bg.jpg'), 'https://cdn.example.com/bg.jpg');
    assert.equal(themeLogic.formatSafeBgUrl('data:image/png;base64,abc'), 'data:image/png;base64,abc');
    assert.equal(themeLogic.formatSafeBgUrl('javascript:alert(1)'), null);
    assert.equal(themeLogic.formatSafeBgUrl('none'), null);
    assert.equal(themeLogic.formatSafeBgUrl(''), null);
});
