// ============ TradeVault Theme Studio v3 — Dedicated Themes Page + Custom Backgrounds ============
(function () {
    if (window.__tvThemesLoaded) return;
    window.__tvThemesLoaded = 1;

    const L = window.tvThemeLogic || {
        THEME_MODES: [
            { id: 'dark', name: 'Dark', subtitle: 'Deep glass canvas', previewBg: '#0D1015', previewCard: 'rgba(255,255,255,0.09)', previewInk: '#F5F7FA' },
            { id: 'light', name: 'White', subtitle: 'Crisp daylight surface', previewBg: '#F4F7FA', previewCard: 'rgba(255,255,255,0.85)', previewInk: '#0B111E' }
        ],
        THEME_PALETTES: [
            { id: 'obsidian', name: 'Obsidian', tagline: 'Signature monochrome glass', darkSwatch: ['#07080B', '#181C24', '#EAEFF5'], lightSwatch: ['#F4F6F9', '#DCE3EC', '#0F172A'], accentDark: '#EAEFF5', accentLight: '#0F172A' }
        ],
        normalizeMode: (v) => (String(v || '').toLowerCase() === 'light' || String(v || '').toLowerCase() === 'white') ? 'light' : 'dark',
        normalizePalette: (v) => String(v || '').trim().toLowerCase() || 'obsidian',
        clampVeil: (v) => {
            const n = parseInt(v, 10);
            return Number.isFinite(n) ? Math.max(20, Math.min(100, n)) : 70;
        },
        getPaletteById: function () { return this.THEME_PALETTES[0]; },
        getAccentColor: function (_id, mode) { return mode === 'light' ? '#0F172A' : '#EAEFF5'; },
        formatSafeBgUrl: (u) => {
            const s = String(u || '').trim();
            return (/^https?:\/\//i.test(s) || /^data:image\//i.test(s) || /^blob:/i.test(s)) ? s : null;
        }
    };

    const state = {
        mode: L.normalizeMode(safeGet('tv_theme') || 'dark'),
        palette: L.normalizePalette(safeGet('tv_palette') || 'obsidian'),
        url: null,
        veil: 70,
        uid: null
    };

    function safeGet(k) {
        try { return localStorage.getItem(k); } catch (e) { return null; }
    }
    function safeSet(k, v) {
        try { localStorage.setItem(k, v); } catch (e) {}
    }

    function notify(msg, type) {
        if (typeof showToast === 'function') return showToast(msg, type);
        return null;
    }

    function emitThemeChange() {
        if (window.Chart) {
            const isLight = state.mode === 'light';
            window.Chart.defaults.color = isLight ? '#0B111E' : '#A6AEB6';
            window.Chart.defaults.borderColor = isLight ? 'rgba(15,23,42,0.16)' : 'rgba(107,115,125,0.25)';
        }
        if (typeof window.tvUpdateThemeIcon === 'function') window.tvUpdateThemeIcon();
        try {
            window.dispatchEvent(new CustomEvent('tv-theme-changed', {
                detail: { theme: state.mode, palette: state.palette }
            }));
        } catch (e) {}
    }

    function apply() {
        const r = document.documentElement;
        state.mode = L.normalizeMode(state.mode);
        state.palette = L.normalizePalette(state.palette);
        state.veil = L.clampVeil(state.veil);
        const safeUrl = L.formatSafeBgUrl(state.url);
        state.url = safeUrl;

        r.setAttribute('data-theme', state.mode);
        r.setAttribute('data-palette', state.palette);
        r.classList.toggle('tv-has-bg', !!safeUrl);
        r.style.setProperty('--tv-bg', safeUrl ? `url("${safeUrl.replace(/"/g, '%22')}")` : 'none');
        r.style.setProperty('--tv-veil-o', String(state.veil / 100));
    }

    function setMode(nextMode, opts) {
        const norm = L.normalizeMode(nextMode);
        state.mode = norm;
        safeSet('tv_theme', norm);
        apply();
        emitThemeChange();
        syncControls();
        if (!opts || !opts.silent) {
            if (typeof dashboard !== 'undefined') {
                const active = document.querySelector('.section.active');
                if (active && active.id === 'dashboard' && typeof dashboard.loadDashboard === 'function') dashboard.loadDashboard();
                if (active && active.id === 'analytics' && typeof dashboard.loadAnalytics === 'function') dashboard.loadAnalytics();
            }
        }
        return norm;
    }

    function setPalette(nextPalette, opts) {
        const norm = L.normalizePalette(nextPalette);
        state.palette = norm;
        safeSet('tv_palette', norm);
        apply();
        emitThemeChange();
        syncControls();
        if (!opts || !opts.silent) {
            const pal = L.getPaletteById(norm);
            notify(`${pal.name} theme applied`);
        }
        return norm;
    }

    async function client() {
        for (let i = 0; i < 40; i++) {
            if (window.tvClient) return window.tvClient;
            await new Promise(res => setTimeout(res, 200));
        }
        return null;
    }

    async function save(patch) {
        const c = await client();
        if (!c || !state.uid) return;
        await c.from('profiles').update(patch).eq('id', state.uid);
    }

    function updatePreviewCard() {
        const card = document.getElementById('tvThemePreviewCard');
        if (!card) return;
        const pal = L.getPaletteById(state.palette);
        const isLight = state.mode === 'light';
        const sw = isLight ? pal.lightSwatch : pal.darkSwatch;
        const accent = isLight ? pal.accentLight : pal.accentDark;
        const ink = isLight ? '#0B111E' : '#F5F7FA';
        const subInk = isLight ? '#334155' : '#CBD5E1';

        card.style.background = `linear-gradient(145deg, ${sw[1]} 0%, ${sw[0]} 68%, ${sw[1]} 100%)`;
        card.style.color = ink;

        const bgLayer = document.getElementById('tvThemePreviewBg');
        const veilLayer = document.getElementById('tvThemePreviewVeil');
        const hasBg = !!state.url;
        if (bgLayer) {
            bgLayer.classList.toggle('has-img', hasBg);
            bgLayer.style.backgroundImage = hasBg ? `url("${state.url.replace(/"/g, '%22')}")` : 'none';
        }
        if (veilLayer) {
            const alpha = hasBg ? (state.veil / 100) : 0;
            veilLayer.style.background = isLight
                ? `rgba(241, 245, 249, ${alpha.toFixed(2)})`
                : `rgba(6, 8, 12, ${alpha.toFixed(2)})`;
        }

        const tradeBox = card.querySelector('.tv-prev-trade');
        if (tradeBox) {
            tradeBox.style.background = isLight
                ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.42), rgba(255, 255, 255, 0.16))'
                : 'rgba(255, 255, 255, 0.085)';
            tradeBox.style.borderColor = isLight
                ? 'rgba(255, 255, 255, 0.68)'
                : 'rgba(255, 255, 255, 0.18)';
            tradeBox.style.boxShadow = isLight
                ? '0 8px 24px rgba(15, 23, 42, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.88)'
                : 'none';
        }
        const metaEl = card.querySelector('.tv-prev-meta');
        if (metaEl) metaEl.style.color = subInk;

        const badge = document.getElementById('tvPrevActiveLabel');
        if (badge) badge.textContent = `${isLight ? 'White' : 'Dark'} · ${pal.name}`;

        const cta = card.querySelector('.tv-prev-cta');
        if (cta) {
            cta.style.background = accent;
            cta.style.color = isLight ? '#FFFFFF' : '#06080B';
        }
    }

    function syncBgControls() {
        const prev = document.getElementById('tvBgPrev');
        const has = !!state.url;
        if (prev) {
            if (has) {
                let img = prev.querySelector('img');
                if (!img) {
                    img = document.createElement('img');
                    img.alt = 'Uploaded background preview';
                    prev.innerHTML = '';
                    prev.appendChild(img);
                }
                if (img.getAttribute('src') !== state.url) img.src = state.url;
            } else {
                prev.textContent = 'Default';
            }
        }
        const veil = document.getElementById('tvVeil');
        const val = document.getElementById('tvVeilVal');
        const v = String(L.clampVeil(state.veil));
        if (veil && veil.value !== v) veil.value = v;
        if (val && val.textContent !== v + '%') val.textContent = v + '%';

        const resetBtn = document.getElementById('tvBgResetBtn');
        if (resetBtn) {
            const pal = L.getPaletteById(state.palette);
            resetBtn.textContent = has ? `Reset to ${pal.name}` : 'Using theme default';
            resetBtn.disabled = !has;
        }
    }

    function syncSettingsCard() {
        const label = document.getElementById('tvSettingsThemeSummary');
        if (label) {
            const pal = L.getPaletteById(state.palette);
            label.textContent = `${state.mode === 'light' ? 'White' : 'Dark'} · ${pal.name}${state.url ? ' · Custom image' : ''}`;
        }
    }

    function syncControls() {
        const isLight = state.mode === 'light';
        document.querySelectorAll('.tv-mode-card[data-mode]').forEach(btn => {
            const active = btn.dataset.mode === state.mode;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });

        document.querySelectorAll('.tv-theme-swatch-card[data-palette]').forEach(btn => {
            const pid = btn.dataset.palette;
            const pal = L.getPaletteById(pid);
            const active = pid === state.palette;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            const bar = btn.querySelector('.tv-swatch-bar');
            if (bar && pal) {
                const sw = isLight ? pal.lightSwatch : pal.darkSwatch;
                const cells = bar.children;
                if (cells.length === 3) {
                    cells[0].style.background = sw[0];
                    cells[1].style.background = sw[1];
                    cells[2].style.background = sw[2];
                }
            }
        });

        updatePreviewCard();
        syncBgControls();
        syncSettingsCard();
    }

    function bindPageHandlers(container) {
        container.querySelectorAll('.tv-mode-card[data-mode]').forEach(btn => {
            btn.addEventListener('click', () => setMode(btn.dataset.mode));
        });

        container.querySelectorAll('.tv-theme-swatch-card[data-palette]').forEach(btn => {
            btn.addEventListener('click', () => setPalette(btn.dataset.palette));
        });

        const uploadBtn = container.querySelector('#tvBgUploadBtn');
        if (uploadBtn) {
            uploadBtn.addEventListener('click', () => {
                if (!state.uid) {
                    notify('Sign in to save a custom background image to your account', 'warning');
                    return;
                }
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = 'image/*';
                input.onchange = async () => {
                    const f = input.files && input.files[0];
                    if (!f) return;
                    if (f.size > 4 * 1024 * 1024) return notify('Image too large (max 4MB)', 'warning');
                    const uploadingToast = notify('Uploading background…', 'loading');
                    const c = await client();
                    if (!c || !state.uid) {
                        if (uploadingToast && uploadingToast._tvDismiss) uploadingToast._tvDismiss();
                        return;
                    }
                    const ext = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
                    const path = `bg/${state.uid}/${Date.now()}.${ext}`;
                    const { error } = await c.storage.from('backgrounds').upload(path, f, { cacheControl: '3600' });
                    if (uploadingToast && uploadingToast._tvDismiss) uploadingToast._tvDismiss();
                    if (error) return notify('Upload failed: ' + error.message, 'error');
                    const url = c.storage.from('backgrounds').getPublicUrl(path).data.publicUrl;
                    state.url = L.formatSafeBgUrl(url);
                    apply();
                    syncControls();
                    await save({ bg_url: state.url });
                    notify('Custom background is live', 'success');
                };
                input.click();
            });
        }

        const resetBtn = container.querySelector('#tvBgResetBtn');
        if (resetBtn) {
            resetBtn.addEventListener('click', async () => {
                if (!state.url) return;
                state.url = null;
                apply();
                syncControls();
                await save({ bg_url: null });
                notify(`${L.getPaletteById(state.palette).name} background restored`);
            });
        }

        const veil = container.querySelector('#tvVeil');
        const val = container.querySelector('#tvVeilVal');
        if (veil) {
            veil.addEventListener('input', () => {
                state.veil = L.clampVeil(veil.value);
                if (val) val.textContent = state.veil + '%';
                apply();
                updatePreviewCard();
            });
            veil.addEventListener('change', () => save({ bg_veil: state.veil }));
        }
    }

    function renderPage() {
        const container = document.getElementById('themesBody');
        if (!container) return;
        const isLight = state.mode === 'light';

        const modeCardsHtml = L.THEME_MODES.map(m => `
            <button type="button" class="tv-mode-card${state.mode === m.id ? ' is-active' : ''}" data-mode="${m.id}" aria-pressed="${state.mode === m.id}">
                <div class="tv-mode-mini" style="background:${m.previewBg};color:${m.previewInk};">
                    <span class="tv-mode-mini-bar" style="background:${m.previewInk};"></span>
                    <div class="tv-mode-mini-row">
                        <span class="tv-mode-mini-box" style="background:${m.previewCard};"></span>
                        <span class="tv-mode-mini-box" style="background:${m.previewCard};"></span>
                    </div>
                </div>
                <div class="tv-mode-label-row">
                    <span class="tv-mode-name">${m.name}</span>
                    <span class="tv-check-dot" aria-hidden="true">✓</span>
                </div>
                <span class="tv-mode-desc">${m.subtitle}</span>
            </button>
        `).join('');

        const paletteCardsHtml = L.THEME_PALETTES.map(p => {
            const sw = isLight ? p.lightSwatch : p.darkSwatch;
            const active = state.palette === p.id;
            return `
                <button type="button" class="tv-theme-swatch-card${active ? ' is-active' : ''}" data-palette="${p.id}" aria-pressed="${active}">
                    <div class="tv-swatch-bar" aria-hidden="true">
                        <span style="background:${sw[0]};"></span>
                        <span style="background:${sw[1]};"></span>
                        <span style="background:${sw[2]};"></span>
                    </div>
                    <div class="tv-swatch-meta">
                        <span class="tv-swatch-name">${p.name}</span>
                        <span class="tv-check-dot" aria-hidden="true">✓</span>
                    </div>
                    <span class="tv-swatch-tag">${p.tagline}</span>
                </button>
            `;
        }).join('');

        container.innerHTML = `
            <div class="themes-page-grid">
                <div class="tv-theme-live-wrap">
                    <div class="tv-theme-preview-card" id="tvThemePreviewCard" aria-label="Live theme preview">
                        <div class="tv-theme-preview-bg" id="tvThemePreviewBg"></div>
                        <div class="tv-theme-preview-veil" id="tvThemePreviewVeil"></div>
                        <div class="tv-theme-preview-inner">
                            <div class="tv-prev-topbar">
                                <span class="tv-prev-brand">TrV Journal</span>
                                <span class="tv-prev-status" id="tvPrevActiveLabel">Dark · Obsidian</span>
                            </div>
                            <div class="tv-prev-trade">
                                <div class="tv-prev-trade-head">
                                    <span>XAUUSD · Long</span>
                                    <span class="tv-prev-pnl">+$420.00</span>
                                </div>
                                <div class="tv-prev-meta">
                                    <span>NY Session · A+ Setup · 2.4R</span>
                                    <span class="tv-prev-cta">Log Trade</span>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="tv-mode-panel tv-theme-section-card">
                        <div class="tv-theme-block-head">
                            <h3>Appearance</h3>
                            <p class="tv-theme-block-sub">Dark or White canvas</p>
                        </div>
                        <div class="tv-mode-grid">
                            ${modeCardsHtml}
                        </div>
                    </div>
                </div>

                <div class="tv-theme-section-card">
                    <div class="tv-theme-block-head">
                        <h3>Color Themes</h3>
                        <p class="tv-theme-block-sub">Tuned for trading journals — P&amp;L green &amp; red stay crisp in every mode</p>
                    </div>
                    <div class="tv-palette-grid">
                        ${paletteCardsHtml}
                    </div>
                </div>

                <div class="tv-theme-section-card">
                    <div class="tv-theme-block-head">
                        <h3>Custom Background</h3>
                        <p class="tv-theme-block-sub">Upload your own backdrop &amp; adjust veil darkness</p>
                    </div>
                    <div class="tv-studio">
                        <div class="tv-studio-row">
                            <div id="tvBgPrev" class="tv-bg-prev" aria-label="Background preview">Default</div>
                            <div class="tv-studio-actions">
                                <button type="button" class="btn btn-primary" id="tvBgUploadBtn">Upload my image</button>
                                <button type="button" class="btn btn-secondary" id="tvBgResetBtn">Using theme default</button>
                            </div>
                        </div>
                        <div class="tv-studio-slider-row">
                            <label for="tvVeil" style="font-size:.82rem;color:var(--text-secondary);">Overlay darkness</label>
                            <input type="range" id="tvVeil" min="20" max="100" step="5" value="${state.veil}">
                            <span id="tvVeilVal" style="font-size:.8rem;color:var(--text-secondary);min-width:36px;text-align:right;">${state.veil}%</span>
                        </div>
                        <p class="tv-studio-note">Your uploaded image is private to your account (max 4MB). Color themes and Dark / White mode work instantly even while signed out.</p>
                    </div>
                </div>
            </div>
        `;

        bindPageHandlers(container);
        syncControls();
    }

    function mountSettingsLinkCard() {
        const existing = document.getElementById('tvStudioCard');
        if (existing) {
            syncSettingsCard();
            return;
        }
        const settingsGrid = document.querySelector('#settings .settings-grid') || document.getElementById('settings');
        if (!settingsGrid) return;
        const about = [...settingsGrid.querySelectorAll('h3')].find(h => /about/i.test(h.textContent));
        const card = document.createElement('div');
        card.id = 'tvStudioCard';
        card.className = 'card settings-card';
        card.innerHTML = `
            <h3>Appearance &amp; Themes</h3>
            <div class="tv-settings-theme-row">
                <div class="tv-settings-theme-pill">
                    <span class="tv-settings-theme-dot" aria-hidden="true"></span>
                    <span id="tvSettingsThemeSummary">Dark · Obsidian</span>
                </div>
                <button type="button" class="btn btn-secondary" id="tvOpenThemesBtn">Open Themes →</button>
            </div>
            <p class="tv-studio-note" style="margin-top:0.65rem;">Switch between Dark and White, pick from 8 journal color themes, or upload a custom background image.</p>
        `;
        if (about && about.parentElement && about.parentElement.parentElement === settingsGrid) {
            about.parentElement.before(card);
        } else {
            settingsGrid.appendChild(card);
        }
        const openBtn = card.querySelector('#tvOpenThemesBtn');
        if (openBtn) {
            openBtn.addEventListener('click', () => {
                if (typeof app !== 'undefined' && typeof app.navigateTo === 'function') app.navigateTo('themes');
                else location.hash = '#themes';
            });
        }
        syncSettingsCard();
    }

    function resetToDefault() {
        state.mode = L.normalizeMode(safeGet('tv_theme') || 'dark');
        state.palette = L.normalizePalette(safeGet('tv_palette') || 'obsidian');
        state.url = null;
        state.veil = 70;
        state.uid = null;
        apply();
        mountSettingsLinkCard();
        if (document.getElementById('themesBody') && document.getElementById('themesBody').children.length) {
            syncControls();
        }
    }

    async function boot() {
        state.mode = L.normalizeMode(safeGet('tv_theme') || 'dark');
        state.palette = L.normalizePalette(safeGet('tv_palette') || 'obsidian');
        apply();
        mountSettingsLinkCard();
        if (document.getElementById('themes') && document.getElementById('themes').classList.contains('active')) {
            renderPage();
        }

        const c = await client();
        if (!c) {
            resetToDefault();
            return;
        }
        try {
            const { data: s } = await c.auth.getSession();
            if (!s || !s.session) {
                resetToDefault();
                return;
            }
            state.uid = s.session.user.id;
            const { data: p } = await c.from('profiles').select('bg_url, bg_veil').eq('id', state.uid).maybeSingle();
            if (p) {
                state.url = L.formatSafeBgUrl(p.bg_url);
                state.veil = L.clampVeil(p.bg_veil);
            } else {
                state.url = null;
                state.veil = 70;
            }
        } catch (e) {
            resetToDefault();
            return;
        }
        apply();
        mountSettingsLinkCard();
        syncControls();
    }

    window.tvThemeSync = boot;
    window.tvThemeStudio = {
        setMode,
        setPalette,
        renderPage,
        syncControls,
        getState: () => ({ ...state })
    };

    window.addEventListener('tv-theme-changed', (e) => {
        if (!e || !e.detail) return;
        const nextMode = e.detail.theme ? L.normalizeMode(e.detail.theme) : state.mode;
        const nextPalette = e.detail.palette ? L.normalizePalette(e.detail.palette) : state.palette;
        if (nextMode !== state.mode || nextPalette !== state.palette) {
            state.mode = nextMode;
            state.palette = nextPalette;
            apply();
            syncControls();
        }
    });
    window.addEventListener('tv-scope-changed', () => boot());
    window.addEventListener('tv-client-ready', () => {
        boot();
        if (window.tvClient && window.tvClient.auth && !window.__tvThemeAuthHooked) {
            window.__tvThemeAuthHooked = 1;
            window.tvClient.auth.onAuthStateChange((event) => {
                if (event === 'SIGNED_OUT') resetToDefault();
                else if (event === 'SIGNED_IN' || event === 'USER_UPDATED') boot();
            });
        }
    });

    if (document.readyState === 'complete') boot();
    else window.addEventListener('load', () => setTimeout(boot, 180));
})();
