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
        document.body.classList.remove('is-profile-loading');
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

    let currentUser = sess.user;
    let isSigningOut = false;
    if (window.tvScope) window.tvScope.syncUser(currentUser.id);
    syncThemeBtn();

    // Keep multi-tab / multi-user switches in sync
    client.auth.onAuthStateChange((event, nextSession) => {
        if (isSigningOut) return;
        if (event === 'SIGNED_OUT' || !nextSession) {
            if (window.tvScope) window.tvScope.handleLogout();
            location.href = 'auth.html?next=profile.html';
        } else if (nextSession.user && nextSession.user.id !== currentUser.id) {
            if (window.tvScope) window.tvScope.syncUser(nextSession.user.id);
            location.reload();
        } else if (nextSession.user) {
            currentUser = nextSession.user;
        }
    });

    const L = window.tvProfileLogic || {};
    const CURRENCIES = L.CURRENCY_OPTIONS || [{ code: 'USD', label: 'USD ($) — US Dollar' }];
    const TIMEZONES = L.TIMEZONE_OPTIONS || [{ value: 'UTC', label: 'UTC' }];

    function populateSelectors(currentTz, currentCur) {
        const tzSel = $('editTimezone');
        if (tzSel) {
            const browserTz = (typeof Intl !== 'undefined' && Intl.DateTimeFormat)
                ? (Intl.DateTimeFormat().resolvedOptions().timeZone || '')
                : '';
            const opts = [...TIMEZONES];
            [browserTz, currentTz].filter(Boolean).forEach((z) => {
                if (!opts.some(o => o.value === z)) {
                    opts.push({ value: z, label: `${z} (Custom / Local)` });
                }
            });
            tzSel.innerHTML = '';
            opts.forEach((o) => {
                const opt = document.createElement('option');
                opt.value = o.value;
                opt.textContent = o.label;
                tzSel.appendChild(opt);
            });
        }

        const curSel = $('editCurrency');
        if (curSel) {
            const curList = [...CURRENCIES];
            const up = String(currentCur || '').trim().toUpperCase();
            if (up && !curList.some(c => c.code === up)) {
                curList.push({ code: up, label: `${up} — Custom Currency` });
            }
            curSel.innerHTML = '';
            curList.forEach((c) => {
                const opt = document.createElement('option');
                opt.value = c.code;
                opt.textContent = c.label;
                curSel.appendChild(opt);
            });
        }
    }

    function readLocalProfileMeta() {
        try {
            const raw = localStorage.getItem('tv_profile_meta');
            const parsed = raw ? JSON.parse(raw) : null;
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (e) { return {}; }
    }

    function writeLocalProfileMeta(meta) {
        try {
            localStorage.setItem('tv_profile_meta', JSON.stringify({
                primary_markets: meta.primary_markets || ''
            }));
        } catch (e) {}
    }

    function buildFallbackProfile() {
        const meta = currentUser.user_metadata || {};
        const localMeta = readLocalProfileMeta();
        const emailPrefix = currentUser.email ? currentUser.email.split('@')[0] : 'trader';
        const tz = (typeof Intl !== 'undefined' && Intl.DateTimeFormat)
            ? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
            : 'UTC';
        return {
            id: currentUser.id,
            email: currentUser.email || '',
            username: meta.username || emailPrefix || 'trader',
            full_name: meta.full_name || meta.name || '',
            timezone: meta.timezone || tz,
            preferred_currency: meta.preferred_currency || 'USD',
            primary_markets: meta.primary_markets !== undefined ? meta.primary_markets : (localMeta.primary_markets || ''),
            avatar_url: meta.avatar_url || null,
            created_at: currentUser.created_at || new Date().toISOString()
        };
    }

    let profile = buildFallbackProfile();
    let savedSnapshot = null;

    function getFormState() {
        return {
            fullName: $('editName') ? $('editName').value : '',
            username: $('editUsername') ? $('editUsername').value : '',
            timezone: $('editTimezone') ? $('editTimezone').value : 'UTC',
            currency: $('editCurrency') ? $('editCurrency').value : 'USD',
            primaryMarkets: $('editMarkets') ? $('editMarkets').value : '',
            password: $('editPassword') ? $('editPassword').value : '',
            confirmPassword: $('editPasswordConfirm') ? $('editPasswordConfirm').value : ''
        };
    }

    function getSavedStateFromProfile(p) {
        return {
            fullName: p.full_name || '',
            username: p.username || '',
            timezone: p.timezone || 'UTC',
            currency: p.preferred_currency || 'USD',
            primaryMarkets: p.primary_markets || ''
        };
    }

    function syncLiveFormUI() {
        const state = getFormState();
        const uname = L.normalizeUsername ? L.normalizeUsername(state.username) : state.username.trim();
        if ($('usernameHandleHint')) {
            $('usernameHandleHint').textContent = `Appears as @${uname || 'trader'}`;
        }
        if ($('tzClockPreview')) {
            const clk = L.formatTimezoneClock ? L.formatTimezoneClock(state.timezone, new Date()) : '';
            $('tzClockPreview').textContent = clk ? `Local time: ${clk}` : '';
        }

        const pwBox = $('pwRulesBox');
        const pwRules = L.checkPasswordRules
            ? L.checkPasswordRules(state.password, state.confirmPassword)
            : { active: !!(state.password || state.confirmPassword), minLength: state.password.length >= 8, hasNumber: /\d/.test(state.password), matches: !!state.password && state.password === state.confirmPassword };

        if (pwBox) pwBox.style.display = pwRules.active ? 'flex' : 'none';
        if ($('pwRuleLen')) {
            $('pwRuleLen').classList.toggle('met', pwRules.minLength);
            $('pwRuleLen').textContent = (pwRules.minLength ? '✓ ' : '') + '8+ characters';
        }
        if ($('pwRuleNum')) {
            $('pwRuleNum').classList.toggle('met', pwRules.hasNumber);
            $('pwRuleNum').textContent = (pwRules.hasNumber ? '✓ ' : '') + 'Contains a number';
        }
        if ($('pwRuleMatch')) {
            $('pwRuleMatch').classList.toggle('met', pwRules.matches);
            $('pwRuleMatch').textContent = (pwRules.matches ? '✓ ' : '') + 'Passwords match';
        }

        const dirty = savedSnapshot && L.isProfileDirty
            ? L.isProfileDirty(savedSnapshot, state)
            : false;
        const statusEl = $('editDirtyStatus');
        if (statusEl) {
            if (dirty) {
                statusEl.textContent = 'Unsaved changes';
                statusEl.classList.add('is-dirty');
                statusEl.classList.remove('is-saved');
            } else {
                statusEl.textContent = 'Up to date';
                statusEl.classList.remove('is-dirty');
            }
        }
        if ($('resetProfileBtn')) $('resetProfileBtn').disabled = !dirty;
    }

    function clearInlineErrors() {
        const map = [
            ['editName', 'errName'],
            ['editUsername', 'errUsername'],
            ['editTimezone', 'errTimezone'],
            ['editCurrency', 'errCurrency'],
            ['editPassword', 'errPassword'],
            ['editPasswordConfirm', 'errPasswordConfirm']
        ];
        map.forEach(([inputId, errId]) => {
            if ($(inputId)) $(inputId).classList.remove('is-invalid');
            if ($(errId)) $(errId).textContent = '';
        });
    }

    function applyInlineErrors(errors) {
        clearInlineErrors();
        const keyToIds = {
            fullName: ['editName', 'errName'],
            username: ['editUsername', 'errUsername'],
            timezone: ['editTimezone', 'errTimezone'],
            currency: ['editCurrency', 'errCurrency'],
            password: ['editPassword', 'errPassword'],
            confirmPassword: ['editPasswordConfirm', 'errPasswordConfirm']
        };
        Object.entries(errors || {}).forEach(([k, msg]) => {
            const pair = keyToIds[k];
            if (!pair) return;
            if ($(pair[0])) $(pair[0]).classList.add('is-invalid');
            if ($(pair[1])) $(pair[1]).textContent = msg;
        });
    }

    function showFormFeedback(msg, kind) {
        const el = $('profileFormFeedback');
        if (!el) return;
        if (!msg) {
            el.style.display = 'none';
            el.textContent = '';
            el.className = 'edit-feedback';
            return;
        }
        el.textContent = msg;
        el.className = `edit-feedback ${kind === 'error' ? 'error' : 'success'}`;
        el.style.display = 'block';
    }

    async function safeProfileUpsert(row) {
        const payload = Object.assign({}, row);
        for (let i = 0; i < 8; i++) {
            const res = await client.from('profiles').upsert(payload, { onConflict: 'id' });
            if (!res || !res.error) return res;
            const badCol = L.extractUnsupportedColumn ? L.extractUnsupportedColumn(res.error) : null;
            if (badCol && Object.prototype.hasOwnProperty.call(payload, badCol)) {
                delete payload[badCol];
                continue;
            }
            return res;
        }
        return { error: new Error('Unable to save profile after schema reconciliation') };
    }

    async function loadProfile() {
        try {
            const { data: latestSess } = await client.auth.getSession();
            if (latestSess && latestSess.session && latestSess.session.user && latestSess.session.user.id === currentUser.id) {
                currentUser = latestSess.session.user;
            }
        } catch (e) {}

        const fallback = buildFallbackProfile();
        try {
            const { data, error } = await client.from('profiles').select('*').eq('id', currentUser.id).maybeSingle();
            if (!error && data) {
                profile = Object.assign({}, fallback, data);
            } else {
                profile = fallback;
                try {
                    const { data: seeded } = await client.from('profiles').upsert({
                        id: currentUser.id,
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

        // Preserve primary_markets from user_metadata or scoped tv_profile_meta when profiles table omits it
        const meta = currentUser.user_metadata || {};
        const localMeta = readLocalProfileMeta();
        if (!profile.primary_markets) profile.primary_markets = meta.primary_markets || localMeta.primary_markets || '';

        const preferredName = profile.full_name || profile.username;
        if (preferredName) localStorage.setItem('tv_name', preferredName);
        if (profile.preferred_currency) localStorage.setItem('tv_currency', profile.preferred_currency);
        if (profile.timezone) localStorage.setItem('tv_timezone', profile.timezone);
        window.tvProfile = profile;
        render();
    }

    function render() {
        if (!profile) return;
        const uname = profile.username || 'trader';
        $('profUsername').textContent = '@' + uname;
        $('profName').textContent = profile.full_name || '';

        const metaEl = $('profTradingMeta');
        if (metaEl) {
            if (profile.primary_markets) {
                metaEl.textContent = profile.primary_markets;
                metaEl.style.display = 'block';
            } else {
                metaEl.style.display = 'none';
            }
        }

        $('profEmail').textContent = profile.email || currentUser.email || '';

        const regEl = $('profRegional');
        if (regEl) {
            const clk = L.formatTimezoneClock ? L.formatTimezoneClock(profile.timezone || 'UTC', new Date()) : '';
            const tzLabel = (profile.timezone || 'UTC').replace(/_/g, ' ');
            const curLabel = profile.preferred_currency || 'USD';
            regEl.textContent = clk ? `${curLabel} · ${tzLabel} (${clk})` : `${curLabel} · ${tzLabel}`;
        }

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

        populateSelectors(profile.timezone || 'UTC', profile.preferred_currency || 'USD');

        $('editName').value = profile.full_name || '';
        $('editUsername').value = profile.username || '';
        if ($('editMarkets')) $('editMarkets').value = profile.primary_markets || '';
        $('editTimezone').value = profile.timezone || 'UTC';
        $('editCurrency').value = (profile.preferred_currency || 'USD').toUpperCase();

        savedSnapshot = getSavedStateFromProfile(profile);
        clearInlineErrors();
        syncLiveFormUI();
    }

    // ---- trading stats across all user's accounts ----
    async function loadStats() {
        let trades = [];
        let accountCount = 0;

        try {
            const { data } = await client.from('trades')
                .select('*')
                .eq('user_id', currentUser.id)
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
                .eq('user_id', currentUser.id);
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
            const path = currentUser.id + '/avatar.jpg';
            const { error: uploadErr } = await client.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
            if (!uploadErr) {
                finalUrl = client.storage.from('avatars').getPublicUrl(path).data.publicUrl + '?v=' + Date.now();
            } else {
                finalUrl = await resizeImage(file, 192, 0.78, true);
            }

            const { error: dbErr } = await client.from('profiles').upsert({
                id: currentUser.id,
                email: profile.email || currentUser.email || '',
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
        try { await client.storage.from('avatars').remove([currentUser.id + '/avatar.jpg']); } catch (e) {}
        const { error } = await client.from('profiles').upsert({
            id: currentUser.id,
            email: profile.email || currentUser.email || '',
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

    // ---- live Edit Profile controls ----
    const formEl = $('profileForm');
    formEl.addEventListener('input', () => {
        showFormFeedback('', '');
        clearInlineErrors();
        syncLiveFormUI();
    });
    formEl.addEventListener('change', () => {
        showFormFeedback('', '');
        clearInlineErrors();
        syncLiveFormUI();
    });

    function wirePwToggle(btnId, inputId) {
        const btn = $(btnId);
        const inp = $(inputId);
        if (!btn || !inp) return;
        btn.onclick = () => {
            const show = inp.type === 'password';
            inp.type = show ? 'text' : 'password';
            btn.textContent = show ? 'Hide' : 'Show';
            btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        };
    }
    wirePwToggle('togglePwBtn', 'editPassword');
    wirePwToggle('togglePwConfirmBtn', 'editPasswordConfirm');

    if ($('detectTimezoneBtn')) {
        $('detectTimezoneBtn').onclick = () => {
            const detected = (typeof Intl !== 'undefined' && Intl.DateTimeFormat)
                ? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
                : 'UTC';
            populateSelectors(detected, $('editCurrency') ? $('editCurrency').value : 'USD');
            $('editTimezone').value = detected;
            syncLiveFormUI();
            showToast(`Detected timezone: ${detected}`);
        };
    }

    if ($('resetProfileBtn')) {
        $('resetProfileBtn').onclick = () => {
            if ($('editPassword')) $('editPassword').value = '';
            if ($('editPasswordConfirm')) $('editPasswordConfirm').value = '';
            showFormFeedback('', '');
            render();
            showToast('Changes discarded', 'warning');
        };
    }

    setInterval(() => {
        if ($('tzClockPreview') && $('editTimezone')) {
            const clk = L.formatTimezoneClock ? L.formatTimezoneClock($('editTimezone').value, new Date()) : '';
            $('tzClockPreview').textContent = clk ? `Local time: ${clk}` : '';
        }
    }, 30000);

    // ---- save profile ----
    formEl.onsubmit = async (e) => {
        e.preventDefault();
        showFormFeedback('', '');
        const state = getFormState();
        const check = L.validateProfileForm
            ? L.validateProfileForm(state)
            : { valid: true, errors: {}, clean: state };

        if (!check.valid) {
            applyInlineErrors(check.errors);
            const firstMsg = Object.values(check.errors)[0] || 'Please check highlighted fields.';
            showFormFeedback(firstMsg, 'error');
            showToast(firstMsg, 'error');
            return;
        }

        const btn = $('saveProfileBtn');
        btn.disabled = true; btn.textContent = 'Saving…';
        try {
            const { fullName, username, timezone, currency, primaryMarkets, password } = check.clean;

            const { error } = await safeProfileUpsert({
                id: currentUser.id,
                email: profile.email || currentUser.email || '',
                full_name: fullName,
                username,
                timezone,
                preferred_currency: currency,
                primary_markets: primaryMarkets
            });
            if (error) throw error;

            const authPatch = {
                data: {
                    full_name: fullName,
                    username,
                    timezone,
                    preferred_currency: currency,
                    primary_markets: primaryMarkets
                }
            };
            if (password) {
                authPatch.password = password;
            }
            const { data: authData, error: authErr } = await client.auth.updateUser(authPatch);
            if (password && authErr) throw authErr;
            if (authData && authData.user) {
                currentUser = authData.user;
            } else {
                currentUser = Object.assign({}, currentUser, {
                    user_metadata: Object.assign({}, currentUser.user_metadata || {}, authPatch.data)
                });
            }

            writeLocalProfileMeta({
                primary_markets: primaryMarkets
            });

            // Update local runtime & scoped storage immediately
            Object.assign(profile, {
                full_name: fullName,
                username,
                timezone,
                preferred_currency: currency,
                primary_markets: primaryMarkets
            });
            window.tvProfile = profile;
            localStorage.setItem('tv_name', fullName || username);
            localStorage.setItem('tv_currency', currency);
            localStorage.setItem('tv_timezone', timezone);

            if ($('editPassword')) $('editPassword').value = '';
            if ($('editPasswordConfirm')) $('editPasswordConfirm').value = '';
            if ($('editPassword')) $('editPassword').type = 'password';
            if ($('editPasswordConfirm')) $('editPasswordConfirm').type = 'password';
            if ($('togglePwBtn')) $('togglePwBtn').textContent = 'Show';
            if ($('togglePwConfirmBtn')) $('togglePwConfirmBtn').textContent = 'Show';

            await loadProfile();
            await loadStats();

            if ($('editDirtyStatus')) {
                $('editDirtyStatus').textContent = 'Saved';
                $('editDirtyStatus').classList.remove('is-dirty');
                $('editDirtyStatus').classList.add('is-saved');
            }
            const successMsg = password
                ? 'Profile and password updated successfully.'
                : 'Profile changes saved.';
            showFormFeedback(successMsg, 'success');
            showToast(successMsg);
        } catch (err) {
            const errMsg = err && err.message ? err.message : 'Unknown error';
            showFormFeedback('Save failed: ' + errMsg, 'error');
            showToast('Save failed: ' + errMsg, 'error');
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

    try {
        await loadProfile();
        await loadStats();
    } finally {
        document.body.classList.remove('is-profile-loading');
        const pw = $('profileWrap');
        if (pw) pw.classList.add('tv-skel-reveal');
    }
    window.dispatchEvent(new Event('tv-profile-loaded'));
})();
