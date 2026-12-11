// ============ TradeVault Theme Studio v2 — Liquid Black default, per-user images ============
(function () {
    if (window.__tvThemesLoaded) return;
    window.__tvThemesLoaded = 1;

    const st = document.createElement('style');
    st.textContent = `
        /* ambient layers live again (glow only — clouds are NOT the default anymore) */
        body:not(.tv-booted)::before, body:not(.tv-booted)::after { opacity: 1 !important; }
        /* per-user background hook: none = Liquid Black */
        body::after { background-image: var(--tv-bg, none) !important; }
        html::before { opacity: var(--tv-veil-o, 1); }
        /* Liquid Black depth: dimensional obsidian mist so the glass has luminous light to refract (dark mode only) */
        html:not([data-theme="light"]):not(.tv-has-bg) body {
          background-color: #07080B !important;
          background-image:
            radial-gradient(62% 50% at 15% 4%, rgba(212, 219, 228, 0.20), transparent 64%),
            radial-gradient(50% 44% at 86% 16%, rgba(168, 176, 188, 0.15), transparent 64%),
            radial-gradient(46% 40% at 50% 48%, rgba(202, 208, 218, 0.085), transparent 66%),
            radial-gradient(60% 48% at 52% 96%, rgba(182, 190, 202, 0.18), transparent 68%),
            linear-gradient(180deg, #0D0F13 0%, #050608 52%, #0B0D11 100%) !important;
        }
        html:not([data-theme="light"]):not(.tv-has-bg)::before { background: transparent !important; opacity: 0 !important; }
        html:not([data-theme="light"]):not(.tv-has-bg) body::before { opacity: 0.76 !important; }
        /* studio UI */
        .tv-studio { display: grid; gap: .8rem; }
        .tv-studio-row { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; }
        .tv-bg-prev { width: 92px; height: 56px; border-radius: 10px; object-fit: cover; border: 1px solid var(--border-color);
          background: radial-gradient(60% 60% at 50% 0%, rgba(217,224,231,.10), #0B0D10); }
        html[data-theme="light"] .tv-bg-prev {
          background: radial-gradient(60% 60% at 50% 0%, rgba(255,255,255,.35), #D4DCE6); }
        .tv-studio input[type="range"] { flex: 1; min-width: 140px; accent-color: #D9E0E7; }
        html[data-theme="light"] .tv-studio input[type="range"] { accent-color: #0F172A; }
        .tv-studio-note { font-size: .7rem; color: var(--text-tertiary); }
    `;
    document.head.appendChild(st);

    const state = { url: null, veil: 70, uid: null };   // url null = Liquid Black

    function apply() {
        const r = document.documentElement;
        const has = !!state.url && state.url !== 'none';
        r.classList.toggle('tv-has-bg', has);
        r.style.setProperty('--tv-bg', has ? `url("${state.url}")` : 'none');
        r.style.setProperty('--tv-veil-o', String(Math.max(20, Math.min(100, state.veil || 70)) / 100));
    }

    async function client() {
        for (let i = 0; i < 40; i++) {
            if (window.tvClient) return window.tvClient;
            await new Promise(res => setTimeout(res, 200));
        }
        return null;
    }

    async function save(patch) {
        const c = await client(); if (!c || !state.uid) return;
        await c.from('profiles').update(patch).eq('id', state.uid);
    }

    function syncStudioControls() {
        const prev = document.getElementById('tvBgPrev');
        const has = !!state.url && state.url !== 'none';
        if (prev) {
            const nextDisp = has ? 'block' : 'none';
            if (prev.style.display !== nextDisp) prev.style.display = nextDisp;
            if (has) {
                if (prev.getAttribute('src') !== state.url) prev.src = state.url;
            } else if (prev.hasAttribute('src')) {
                prev.removeAttribute('src');
            }
        }
        const veil = document.getElementById('tvVeil');
        const val = document.getElementById('tvVeilVal');
        const v = String(state.veil == null ? 70 : state.veil);
        if (veil && veil.value !== v) veil.value = v;
        if (val && val.textContent !== v + '%') val.textContent = v + '%';
    }

    function studioCard() {
        if (document.getElementById('tvStudioCard')) {
            syncStudioControls();
            return;
        }
        const settings = document.getElementById('settings');
        if (!settings) return;
        const about = [...settings.querySelectorAll('h3')].find(h => /about/i.test(h.textContent));
        const card = document.createElement('div');
        card.id = 'tvStudioCard'; card.className = 'card settings-card';
        card.innerHTML = `<h3>Theme Studio</h3>
          <div class="tv-studio">
            <div class="tv-studio-row">
              <img id="tvBgPrev" class="tv-bg-prev" alt="background preview">
              <button class="btn btn-secondary" id="tvBgUploadBtn">Upload my image</button>
              <button class="btn btn-text" id="tvBgResetBtn">Reset to Liquid Black</button>
            </div>
            <div class="tv-studio-row">
              <label style="font-size:.75rem;color:var(--text-secondary);">Overlay darkness (for your image)</label>
              <input type="range" id="tvVeil" min="20" max="100" step="5" value="${state.veil}">
              <span id="tvVeilVal" style="font-size:.72rem;color:var(--text-tertiary);">${state.veil}%</span>
            </div>
            <p class="tv-studio-note">Default look is Liquid Black glass. Your uploaded background is private to your account — no one else sees it.</p>
          </div>`;
        if (about) about.parentElement.before(card); else settings.appendChild(card);

        syncStudioControls();

        card.querySelector('#tvBgUploadBtn').onclick = () => {
            if (!state.uid) { if (typeof showToast === 'function') showToast('Please sign in first', 'warning'); return; }
            const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
            i.onchange = async () => {
                const f = i.files[0]; if (!f) return;
                if (f.size > 4 * 1024 * 1024) return showToast('Image too large (max 4MB)', 'warning');
                showToast('Uploading…');
                const c = await client(); if (!c || !state.uid) return;
                const ext = (f.name.split('.').pop() || 'jpg').toLowerCase();
                const path = `bg/${state.uid}/${Date.now()}.${ext}`;
                const { error } = await c.storage.from('backgrounds').upload(path, f, { cacheControl: '3600' });
                if (error) return showToast('Upload failed: ' + error.message, 'error');
                const url = c.storage.from('backgrounds').getPublicUrl(path).data.publicUrl;
                state.url = url; apply(); syncStudioControls();
                await save({ bg_url: url });
                showToast('Your background is live 🎨');
            };
            i.click();
        };
        card.querySelector('#tvBgResetBtn').onclick = async () => {
            state.url = null; apply(); syncStudioControls();
            await save({ bg_url: null });
            showToast('Liquid Black restored 🌑');
        };
        const veil = card.querySelector('#tvVeil');
        const val = card.querySelector('#tvVeilVal');
        veil.oninput = () => { state.veil = parseInt(veil.value, 10); val.textContent = state.veil + '%'; apply(); };
        veil.onchange = () => save({ bg_veil: state.veil });
    }

    function resetToDefault() {
        state.url = null;
        state.veil = 70;
        state.uid = null;
        apply();
        syncStudioControls();
    }

    async function boot() {
        const c = await client();
        if (!c) { resetToDefault(); return; }
        try {
            const { data: s } = await c.auth.getSession();
            if (!s || !s.session) {
                resetToDefault();
                return;
            }
            state.uid = s.session.user.id;
            const { data: p } = await c.from('profiles').select('bg_url, bg_veil').eq('id', state.uid).maybeSingle();
            if (p) {
                state.url = p.bg_url || null;
                state.veil = p.bg_veil == null ? 70 : p.bg_veil;
            } else {
                state.url = null;
                state.veil = 70;
            }
        } catch (e) {
            resetToDefault();
            return;
        }
        apply();
        studioCard();
        if (!window.__tvThemeObserved) {
            window.__tvThemeObserved = 1;
            new MutationObserver(() => {
                if (document.getElementById('settings') && !document.getElementById('tvStudioCard')) {
                    studioCard();
                }
            }).observe(document.body, { childList: true, subtree: true });
        }
    }

    window.tvThemeSync = boot;
    window.addEventListener('tv-scope-changed', () => boot());
    window.addEventListener('tv-client-ready', () => {
        boot();
        if (window.tvClient && tvClient.auth && !window.__tvThemeAuthHooked) {
            window.__tvThemeAuthHooked = 1;
            tvClient.auth.onAuthStateChange((event) => {
                if (event === 'SIGNED_OUT') resetToDefault();
                else if (event === 'SIGNED_IN' || event === 'USER_UPDATED') boot();
            });
        }
    });

    if (document.readyState === 'complete') boot();
    else window.addEventListener('load', () => setTimeout(boot, 300));
})();
