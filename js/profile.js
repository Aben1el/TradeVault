// ============ TradeVault Profile (Multi-User) ============
(async function () {
    const $ = (id) => document.getElementById(id);
    if (!$('profileForm')) return;

    const THEME_ICONS = {
        moon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
        sun: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>'
    };

    function syncThemeBtn() {
        const btn = $('profileThemeBtn');
        if (!btn) return;
        const t = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
        btn.innerHTML = t === 'light' ? THEME_ICONS.sun : THEME_ICONS.moon;
    }

    const themeBtn = $('profileThemeBtn');
    if (themeBtn) {
        syncThemeBtn();
        themeBtn.onclick = () => {
            const current = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
            const next = current === 'light' ? 'dark' : 'light';
            document.documentElement.dataset.theme = next;
            localStorage.setItem('tv_theme', next);
            syncThemeBtn();
        };
    }

    // wait for Supabase client (max 3s)
    const client = await new Promise((resolve) => {
        if (window.tvClient) return resolve(window.tvClient);
        window.addEventListener('tv-client-ready', () => resolve(window.tvClient), { once: true });
        setTimeout(() => resolve(window.tvClient), 3000);
    });

    if (!client) {
        if ($('profileWrap')) $('profileWrap').style.display = 'none';
        if ($('profileFallbackWrap')) $('profileFallbackWrap').style.display = 'block';
        if ($('switchAccountBtn')) $('switchAccountBtn').onclick = () => { location.href = 'auth.html?next=profile.html'; };
        if ($('logoutBtn')) $('logoutBtn').onclick = () => { location.href = 'index.html'; };
        return;
    }

    let sess = null;
    try {
        const res = await client.auth.getSession();
        sess = res && res.data ? res.data.session : null;
    } catch (e) {}

    if (!sess || !sess.user) {
        location.href = 'auth.html?next=profile.html';
        return;
    }

    const user = sess.user;
    let isSigningOut = false;
    if (window.tvScope) window.tvScope.syncUser(user.id);
    syncThemeBtn();

    // Keep multi-tab / multi-user switches in sync
    client.auth.onAuthStateChange((event, nextSession) => {
        if (isSigningOut) return;
        if (event === 'SIGNED_OUT' || !nextSession) {
            if (window.tvScope) window.tvScope.handleLogout();
            location.href = 'auth.html?next=profile.html';
        } else if (nextSession.user && nextSession.user.id !== user.id) {
            if (window.tvScope) window.tvScope.syncUser(nextSession.user.id);
            location.reload();
        }
    });

    function buildFallbackProfile() {
        const meta = user.user_metadata || {};
        const emailPrefix = user.email ? user.email.split('@')[0] : 'trader';
        const tz = (typeof Intl !== 'undefined' && Intl.DateTimeFormat)
            ? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
            : 'UTC';
        return {
            id: user.id,
            email: user.email || '',
            username: meta.username || emailPrefix || 'trader',
            full_name: meta.full_name || meta.name || '',
            timezone: meta.timezone || tz,
            preferred_currency: 'USD',
            avatar_url: meta.avatar_url || null,
            created_at: user.created_at || new Date().toISOString()
        };
    }

    let profile = buildFallbackProfile();

    async function loadProfile() {
        const fallback = buildFallbackProfile();
        try {
            const { data, error } = await client.from('profiles').select('*').eq('id', user.id).maybeSingle();
            if (!error && data) {
                profile = Object.assign({}, fallback, data);
            } else {
                profile = fallback;
                // Best-effort auto-seed missing profile row so subsequent edits persist cleanly
                try {
                    const { data: seeded } = await client.from('profiles').upsert({
                        id: user.id,
                        email: fallback.email,
                        username: fallback.username,
                        full_name: fallback.full_name,
                        timezone: fallback.timezone,
                        preferred_currency: fallback.preferred_currency
                    }, { onConflict: 'id' }).select('*').maybeSingle();
                    if (seeded) profile = Object.assign({}, fallback, seeded);
                } catch (seedErr) {}
            }
        } catch (e) {
            profile = fallback;
        }

        const preferredName = profile.full_name || profile.username;
        if (preferredName) {
            localStorage.setItem('tv_name', preferredName);
        }
        window.tvProfile = profile;
        render();
    }

    function render() {
        if (!profile) return;
        const uname = profile.username || 'trader';
        $('profUsername').textContent = '@' + uname;
        $('profName').textContent = profile.full_name || '';
        $('profEmail').textContent = profile.email || user.email || '';
        $('profSince').textContent = profile.created_at
            ? 'Member since ' + new Date(profile.created_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
            : '';

        const img = $('profileAvatar');
        const placeholder = $('avatarPlaceholder');
        const safeUrl = typeof tvSafeAvatarUrl === 'function' ? tvSafeAvatarUrl(profile.avatar_url) : '';
        if (safeUrl) {
            img.src = safeUrl;
            img.style.display = 'block';
            placeholder.style.display = 'none';
            img.onerror = () => {
                img.style.display = 'none';
                placeholder.style.display = 'flex';
                placeholder.textContent = (profile.full_name || uname || 'T').charAt(0).toUpperCase();
            };
        } else {
            img.style.display = 'none';
            placeholder.style.display = 'flex';
            placeholder.textContent = (profile.full_name || uname || 'T').charAt(0).toUpperCase();
        }

        $('editName').value = profile.full_name || '';
        $('editUsername').value = profile.username || '';
        $('editTimezone').value = profile.timezone || 'UTC';
        $('editCurrency').value = profile.preferred_currency || 'USD';
    }

    // ---- trading stats across all user's accounts ----
    async function loadStats() {
        let trades = [];
        let accountCount = 0;

        try {
            const { data } = await client.from('trades')
                .select('*')
                .eq('user_id', user.id)
                .order('entry_date', { ascending: true });
            if (Array.isArray(data)) {
                trades = data.map(r => Object.assign({}, r, {
                    profitLoss: Number(r.profit_loss != null ? r.profit_loss : (r.profitLoss || 0)),
                    entryDate: r.entry_date || r.entryDate || r.created_at
                }));
            }
        } catch (e) {
            if (typeof db !== 'undefined' && typeof db.getAllTrades === 'function') {
                trades = await db.getAllTrades().catch(() => []);
            }
        }

        try {
            const { data: accRows } = await client.from('trading_accounts')
                .select('id,type,profit_target,name,currency,starting_balance')
                .eq('user_id', user.id);
            accountCount = Array.isArray(accRows) ? accRows.length : 0;
            if (Array.isArray(accRows)) window.tvAccountsList = accRows;
        } catch (e) {}

        const total = trades.length;
        const wins = trades.filter(t => (t.profitLoss || 0) > 0).length;
        const pl = trades.reduce((s, t) => s + (t.profitLoss || 0), 0);
        const stratCount = {};
        trades.forEach(t => { if (t.strategy) stratCount[t.strategy] = (stratCount[t.strategy] || 0) + 1; });
        const fav = Object.entries(stratCount).sort((a, b) => b[1] - a[1])[0];
        const streak = typeof getCurrentStreak === 'function' ? getCurrentStreak(trades) : { type: 'none', count: 0 };
        const streakSuffix = streak.type === 'win'
            ? (streak.count === 1 ? ' win' : ' wins')
            : streak.type === 'loss'
                ? (streak.count === 1 ? ' loss' : ' losses')
                : '';
        const cur = (profile && profile.preferred_currency) || 'USD';
        const esc = typeof escapeHtml === 'function' ? escapeHtml : (s) => String(s || '');

        $('profStats').innerHTML = `
            <div class="pstat"><div class="pstat-label">Accounts</div><div class="pstat-value">${accountCount}</div></div>
            <div class="pstat"><div class="pstat-label">Trades</div><div class="pstat-value">${total}</div></div>
            <div class="pstat"><div class="pstat-label">Win Rate</div><div class="pstat-value ${total ? 'text-success' : ''}">${total ? formatPercentage((wins / total) * 100) : '—'}</div></div>
            <div class="pstat"><div class="pstat-label">Total P&amp;L</div><div class="pstat-value ${pl >= 0 ? 'text-success' : 'text-danger'}">${formatCurrency(pl, cur)}</div></div>
            <div class="pstat"><div class="pstat-label">Top Strategy</div><div class="pstat-value" style="font-size:0.95rem;">${fav ? esc(fav[0]) : '—'}</div></div>
            <div class="pstat"><div class="pstat-label">Streak</div><div class="pstat-value">${streak.count}${streakSuffix}</div></div>`;
    }

    // ---- avatar upload (resize -> storage, fallback compact data URL) ----
    function resizeImage(file, size, quality = 0.85, asDataUrl = false) {
        return new Promise((res, rej) => {
            const img = new Image();
            const url = URL.createObjectURL(file);
            img.onload = () => {
                const scale = Math.min(1, size / Math.max(img.width, img.height));
                const c = document.createElement('canvas');
                c.width = Math.max(1, Math.round(img.width * scale));
                c.height = Math.max(1, Math.round(img.height * scale));
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                URL.revokeObjectURL(url);
                if (asDataUrl) res(c.toDataURL('image/jpeg', quality));
                else c.toBlob(b => res(b), 'image/jpeg', quality);
            };
            img.onerror = (err) => {
                URL.revokeObjectURL(url);
                rej(err);
            };
            img.src = url;
        });
    }

    $('avatarInput').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (!file.type || !file.type.startsWith('image/')) {
            showToast('Please select a valid image file.', 'warning');
            e.target.value = '';
            return;
        }
        if (file.size > 8 * 1024 * 1024) {
            showToast('Image too large (max 8MB).', 'warning');
            e.target.value = '';
            return;
        }

        showToast('Uploading photo…');
        try {
            let finalUrl = '';
            const blob = await resizeImage(file, 512, 0.85, false);
            const path = user.id + '/avatar.jpg';
            const { error: uploadErr } = await client.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
            if (!uploadErr) {
                finalUrl = client.storage.from('avatars').getPublicUrl(path).data.publicUrl + '?v=' + Date.now();
            } else {
                // Storage bucket may be unavailable; compact data URL fallback
                finalUrl = await resizeImage(file, 192, 0.78, true);
            }

            const { error: dbErr } = await client.from('profiles').upsert({
                id: user.id,
                email: profile.email || user.email || '',
                username: profile.username || 'trader',
                avatar_url: finalUrl
            }, { onConflict: 'id' });
            if (dbErr) throw dbErr;

            profile.avatar_url = finalUrl;
            render();
            showToast('Profile photo updated!');
            await loadProfile();
        } catch (err) {
            showToast('Upload failed: ' + (err && err.message ? err.message : 'Unknown error'), 'error');
        }
        e.target.value = '';
    });

    $('avatarRemoveBtn').onclick = async () => {
        try { await client.storage.from('avatars').remove([user.id + '/avatar.jpg']); } catch (e) {}
        const { error } = await client.from('profiles').upsert({
            id: user.id,
            email: profile.email || user.email || '',
            username: profile.username || 'trader',
            avatar_url: null
        }, { onConflict: 'id' });
        if (error) {
            showToast('Could not remove photo: ' + error.message, 'error');
            return;
        }
        profile.avatar_url = null;
        render();
        showToast('Photo removed');
        await loadProfile();
    };

    // ---- save profile ----
    $('profileForm').onsubmit = async (e) => {
        e.preventDefault();
        const btn = $('saveProfileBtn');
        btn.disabled = true; btn.textContent = 'Saving…';
        try {
            const fullName = $('editName').value.trim();
            const username = $('editUsername').value.trim() || profile.username || 'trader';
            if (username.length < 2) throw new Error('Username must be at least 2 characters');
            const timezone = $('editTimezone').value.trim() || 'UTC';
            const rawCurrency = $('editCurrency').value.trim().toUpperCase();
            const currency = /^[A-Z]{3}$/.test(rawCurrency) ? rawCurrency : 'USD';

            const { error } = await client.from('profiles').upsert({
                id: user.id,
                email: profile.email || user.email || '',
                full_name: fullName,
                username,
                timezone,
                preferred_currency: currency
            }, { onConflict: 'id' });
            if (error) throw error;

            const newPw = $('editPassword').value;
            const authPatch = { data: { full_name: fullName, username } };
            if (newPw) {
                if (newPw.length < 8 || !/\d/.test(newPw)) throw new Error('Password must be 8+ chars with a number');
                authPatch.password = newPw;
            }
            const { error: authErr } = await client.auth.updateUser(authPatch);
            if (newPw && authErr) throw authErr;

            localStorage.setItem('tv_name', fullName || username);
            showToast('Profile saved!');
            $('editPassword').value = '';
            await loadProfile();
            await loadStats();
        } catch (err) {
            showToast('Save failed: ' + (err && err.message ? err.message : 'Unknown error'), 'error');
        }
        btn.disabled = false; btn.textContent = 'Save Changes';
    };

    // ---- switch account & logout ----
    async function signOutTo(targetUrl) {
        isSigningOut = true;
        window.__tvSigningOut = true;
        window.tvProfile = null;
        try { await client.auth.signOut(); } catch (e) {}
        if (typeof window.tvClearSupabaseTokens === 'function') window.tvClearSupabaseTokens();
        if (window.tvScope) window.tvScope.handleLogout();
        location.href = targetUrl;
    }

    if ($('switchAccountBtn')) {
        $('switchAccountBtn').onclick = () => signOutTo('auth.html?next=profile.html');
    }
    $('logoutBtn').onclick = () => signOutTo('index.html');

    await loadProfile();
    await loadStats();
    window.dispatchEvent(new Event('tv-profile-loaded'));
})();
