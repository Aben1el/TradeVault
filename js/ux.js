// ============ TradeVault UX: Unified Skeleton Manager + Balance Sync ============
(function () {
    const loadedSections = new Set();
    const activeTokens = new Map();
    const sectionShownAt = new Map();
    const MIN_HOLD_MS = 220;

    function logic() {
        return window.tvSkeletonLogic || null;
    }

    function html(sectionId) {
        const L = logic();
        if (L && typeof L.buildSectionSkeletonHTML === 'function') {
            return L.buildSectionSkeletonHTML(sectionId);
        }
        return '<div class="tv-skel-wrap"><div class="tv-skel-card"><div class="tv-skel tv-skel-md" style="width:45%;"></div><div class="tv-skel tv-skel-sm" style="width:80%;"></div></div></div>';
    }

    function resolveSection(target) {
        if (!target) return null;
        return typeof target === 'string' ? document.getElementById(target) : target;
    }

    function show(target, sectionId) {
        const sec = resolveSection(target);
        if (!sec) return;
        const key = sectionId || sec.id || 'generic';

        let wrap = sec.querySelector(':scope > .tv-skel-wrap');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.className = 'tv-skel-wrap';
            const header = sec.querySelector(':scope > .section-header, :scope > .dash-header');
            if (header) header.after(wrap);
            else sec.prepend(wrap);
        }
        wrap.innerHTML = html(key);
        sectionShownAt.set(sec.id || key, Date.now());
        sec.setAttribute('aria-busy', 'true');

        const header = sec.querySelector(':scope > .section-header, :scope > .dash-header');
        [...sec.children].forEach(child => {
            if (child !== header && child !== wrap && !child.classList.contains('tv-skel-wrap')) {
                if (child.dataset.skelHidden !== '1') {
                    child.dataset.skelPrevDisplay = child.style.display || '';
                }
                child.dataset.skelHidden = '1';
                child.style.display = 'none';
            }
        });
    }

    function hide(target, animate = true) {
        const sec = resolveSection(target);
        if (!sec) return;
        sec.removeAttribute('aria-busy');
        sec.querySelectorAll(':scope > .tv-skel-wrap, :scope > .skel-wrap').forEach(w => w.remove());
        const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
        sec.querySelectorAll(':scope > [data-skel-hidden="1"]').forEach(el => {
            const prev = el.dataset.skelPrevDisplay;
            el.style.display = prev != null ? prev : '';
            delete el.dataset.skelHidden;
            delete el.dataset.skelPrevDisplay;
            if (animate && !reduced) {
                el.classList.remove('tv-skel-reveal');
                void el.offsetWidth;
                el.classList.add('tv-skel-reveal');
            }
        });
    }

    function showIn(container, sectionId) {
        const el = resolveSection(container);
        if (!el) return;
        el.setAttribute('aria-busy', 'true');
        el.innerHTML = html(sectionId);
    }

    function clearIn(container) {
        const el = resolveSection(container);
        if (!el) return;
        el.removeAttribute('aria-busy');
    }

    function markDirty(sectionId) {
        if (!sectionId) {
            loadedSections.clear();
            return;
        }
        loadedSections.delete(String(sectionId));
    }

    function markLoaded(sectionId) {
        if (sectionId) loadedSections.add(String(sectionId));
    }

    function isLoaded(sectionId) {
        return loadedSections.has(String(sectionId));
    }

    function sleep(ms) {
        return ms > 0 ? new Promise(r => setTimeout(r, ms)) : Promise.resolve();
    }

    async function wrapAsync(sectionId, taskFn, opts = {}) {
        const sec = resolveSection(sectionId);
        const key = (sec && sec.id) || String(sectionId || '');
        const L = logic();
        const force = !!opts.force;
        const shouldShow = sec && (L ? L.shouldShowSkeleton(loadedSections.has(key), force) : (!loadedSections.has(key) || force));
        const minHold = opts.minHoldMs != null ? opts.minHoldMs : MIN_HOLD_MS;
        const token = (activeTokens.get(key) || 0) + 1;
        activeTokens.set(key, token);

        const startedAt = Date.now();
        if (shouldShow) {
            show(sec, opts.template || key);
        }

        try {
            const result = await taskFn();
            const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
            if (isOffline && key === 'journal' && !loadedSections.has(key)) {
                show(sec, opts.template || key);
                return result;
            }
            return result;
        } catch (err) {
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                show(sec, opts.template || key);
                return undefined;
            }
            throw err;
        } finally {
            if (activeTokens.get(key) === token) {
                const isOfflineHold = typeof navigator !== 'undefined' && navigator.onLine === false && key === 'journal';
                if (shouldShow && !isOfflineHold) {
                    const remain = L
                        ? L.computeRemainingHoldMs(startedAt, Date.now(), minHold)
                        : Math.max(0, minHold - (Date.now() - startedAt));
                    if (remain > 0) await sleep(remain);
                    if (activeTokens.get(key) === token) {
                        hide(sec, true);
                    }
                }
                if (!isOfflineHold) loadedSections.add(key);
            }
        }
    }

    window.addEventListener('offline', () => {
        const activeSec = document.querySelector('.section.active');
        if (activeSec && (activeSec.id === 'journal' || activeSec.id === 'trades') && !document.querySelectorAll('#journalGrid .trade-card').length) {
            show(activeSec, activeSec.id);
        }
    });

    window.addEventListener('online', () => {
        loadedSections.clear();
        const activeSec = document.querySelector('.section.active');
        if (activeSec && typeof app !== 'undefined' && typeof app.navigateTo === 'function') {
            app.navigateTo(activeSec.id);
        }
    });

    window.tvSkeleton = {
        html,
        show,
        hide,
        showIn,
        clearIn,
        markDirty,
        markLoaded,
        isLoaded,
        wrapAsync
    };

    /* ================= BALANCE SYNC ================= */
    async function syncBalance() {
        const main = document.getElementById('mainContent');
        if (!(main && main.style.display === 'block') || typeof db === 'undefined') return;
        const accId = localStorage.getItem('tv_active_account_id');
        let start = null;
        if (accId) {
            const localAcc = (window.tvAccountsList || []).find(a => String(a.id) === String(accId));
            if (localAcc && localAcc.starting_balance != null) {
                start = parseFloat(localAcc.starting_balance) || 0;
            } else if (window.tvClient) {
                try {
                    const u = (typeof tvUid === 'function') ? await tvUid() : null;
                    if (u) {
                        const { data: a } = await tvClient.from('trading_accounts').select('starting_balance').eq('id', accId).eq('user_id', u).maybeSingle();
                        if (a) start = parseFloat(a.starting_balance) || 0;
                    }
                } catch (e) {}
            }
        }
        if (start === null) {
            const saved = parseFloat(localStorage.getItem('tv_starting_balance'));
            if (!isNaN(saved) && saved > 0) start = saved;
            else return;
        }
        const trades = await db.getAllTrades();
        const bal = start + trades.reduce((s, t) => s + (t.profitLoss || 0), 0);
        const formattedBal = formatCurrency(bal);
        document.querySelectorAll('.today-card, .stat-card').forEach(card => {
            const label = ((card.querySelector('.stat-label, .today-label') || {}).textContent || '').toUpperCase();
            if (!label.includes('CURRENT BALANCE')) return;
            const val = card.querySelector('.today-value, .stat-value');
            if (val) {
                val.className = (val.className.replace(/text-success|text-danger/g, '') + ' ' + (bal >= start ? 'text-success' : 'text-danger')).trim();
                const currentTarget = (val.dataset.tvCountTarget || val.textContent || '').trim();
                if (currentTarget !== formattedBal) {
                    if (typeof window.tvResetCountUps === 'function') window.tvResetCountUps(val);
                    else {
                        delete val.dataset.tvCounted;
                        delete val.dataset.tvCountTarget;
                    }
                    val.textContent = formattedBal;
                    if (typeof window.tvRunCountUps === 'function') window.tvRunCountUps(card);
                }
            }
            const sub = [...card.querySelectorAll('*')].find(el => el.children.length === 0 && (/starting:/i.test(el.textContent || '') || /no account yet/i.test(el.textContent || '')));
            if (sub) sub.textContent = 'Starting: ' + formatCurrency(start);
        });
    }

    function boot() {
        syncBalance();
        if (typeof dashboard !== 'undefined' && typeof dashboard.loadDashboard === 'function' && !dashboard.__uxHooked) {
            dashboard.__uxHooked = true;
            const od = dashboard.loadDashboard.bind(dashboard);
            dashboard.loadDashboard = async function () { const r = await od(); syncBalance(); return r; };
        }
    }
    if (document.readyState !== 'loading') boot();
    else window.addEventListener('DOMContentLoaded', boot);

    window.addEventListener('tv-scope-changed', () => {
        loadedSections.clear();
        syncBalance();
    });
    const mc = document.getElementById('mainContent');
    if (mc) new MutationObserver(() => {
        if (mc.style.display === 'block' && !(typeof dashboard !== 'undefined' && dashboard._isLoading)) syncBalance();
    }).observe(mc, { attributes: true, attributeFilter: ['style'] });
})();
