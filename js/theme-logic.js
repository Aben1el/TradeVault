// ============ TradeVault Theme Studio Pure Logic (UMD) ============
(function (root) {
    const THEME_MODES = [
        {
            id: 'dark',
            name: 'Dark',
            subtitle: 'Deep glass canvas for low-glare sessions',
            previewBg: 'linear-gradient(145deg, #0D1015 0%, #050608 100%)',
            previewCard: 'rgba(255, 255, 255, 0.09)',
            previewInk: '#F5F7FA'
        },
        {
            id: 'light',
            name: 'White',
            subtitle: 'Crisp daylight surface for high clarity',
            previewBg: 'linear-gradient(145deg, #F6F8FB 0%, #DDE5EF 100%)',
            previewCard: 'rgba(255, 255, 255, 0.85)',
            previewInk: '#0B111E'
        }
    ];

    const THEME_PALETTES = [
        {
            id: 'obsidian',
            name: 'Obsidian',
            tagline: 'Signature monochrome glass',
            darkSwatch: ['#07080B', '#181C24', '#EAEFF5'],
            lightSwatch: ['#F4F6F9', '#DCE3EC', '#0F172A'],
            accentDark: '#EAEFF5',
            accentLight: '#0F172A'
        },
        {
            id: 'emerald',
            name: 'Desk Emerald',
            tagline: 'Institutional pine & jade',
            darkSwatch: ['#060D0B', '#0F261F', '#34D399'],
            lightSwatch: ['#F2F8F5', '#D2E5DC', '#047857'],
            accentDark: '#34D399',
            accentLight: '#047857'
        },
        {
            id: 'midnight',
            name: 'Midnight Blue',
            tagline: 'Deep terminal navy & ice',
            darkSwatch: ['#060A12', '#101F36', '#60A5FA'],
            lightSwatch: ['#F2F6FC', '#D3E0F2', '#1D4ED8'],
            accentDark: '#60A5FA',
            accentLight: '#1D4ED8'
        },
        {
            id: 'amber',
            name: 'Warm Amber',
            tagline: 'Espresso desk & burnished gold',
            darkSwatch: ['#0D0A06', '#261C0E', '#F59E0B'],
            lightSwatch: ['#FAF6EF', '#EAE0CE', '#B45309'],
            accentDark: '#F59E0B',
            accentLight: '#B45309'
        },
        {
            id: 'slate',
            name: 'Steel Graphite',
            tagline: 'Architectural cool gunmetal',
            darkSwatch: ['#0A0D12', '#1B2430', '#94A3B8'],
            lightSwatch: ['#F5F7FA', '#D9E0E8', '#334155'],
            accentDark: '#CBD5E1',
            accentLight: '#334155'
        },
        {
            id: 'burgundy',
            name: 'Oxblood Noir',
            tagline: 'Velvet wine & muted rose',
            darkSwatch: ['#0E0608', '#291118', '#FB7185'],
            lightSwatch: ['#FAF3F4', '#EBD5DA', '#9F1239'],
            accentDark: '#FB7185',
            accentLight: '#9F1239'
        },
        {
            id: 'violet',
            name: 'Dusk Indigo',
            tagline: 'Night indigo & soft periwinkle',
            darkSwatch: ['#090712', '#1D1736', '#A78BFA'],
            lightSwatch: ['#F5F3FC', '#DFD9F2', '#5B21B6'],
            accentDark: '#A78BFA',
            accentLight: '#5B21B6'
        },
        {
            id: 'sand',
            name: 'Desert Bronze',
            tagline: 'Warm taupe & champagne stone',
            darkSwatch: ['#0D0B09', '#241E18', '#D6B99A'],
            lightSwatch: ['#F9F6F1', '#E7DED2', '#785A3D'],
            accentDark: '#D6B99A',
            accentLight: '#785A3D'
        }
    ];

    const VALID_MODES = new Set(THEME_MODES.map(m => m.id));
    const VALID_PALETTES = new Set(THEME_PALETTES.map(p => p.id));

    function normalizeMode(raw) {
        const s = String(raw || '').trim().toLowerCase();
        if (s === 'white') return 'light';
        if (s === 'auto') {
            try {
                if (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches) {
                    return 'light';
                }
            } catch (e) {}
            return 'dark';
        }
        return VALID_MODES.has(s) ? s : 'dark';
    }

    function normalizePalette(raw) {
        const s = String(raw || '').trim().toLowerCase();
        return VALID_PALETTES.has(s) ? s : 'obsidian';
    }

    function clampVeil(raw) {
        const n = parseInt(raw, 10);
        if (!Number.isFinite(n)) return 70;
        return Math.max(20, Math.min(100, n));
    }

    function getPaletteById(id) {
        const clean = normalizePalette(id);
        return THEME_PALETTES.find(p => p.id === clean) || THEME_PALETTES[0];
    }

    function getAccentColor(paletteId, mode) {
        const p = getPaletteById(paletteId);
        return normalizeMode(mode) === 'light' ? p.accentLight : p.accentDark;
    }

    function formatSafeBgUrl(raw) {
        const s = String(raw || '').trim();
        if (!s || s === 'none') return null;
        if (/^https?:\/\//i.test(s) || /^data:image\//i.test(s) || /^blob:/i.test(s)) return s;
        return null;
    }

    const api = {
        THEME_MODES,
        THEME_PALETTES,
        normalizeMode,
        normalizePalette,
        clampVeil,
        getPaletteById,
        getAccentColor,
        formatSafeBgUrl
    };

    root.tvThemeLogic = api;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
