// ============ TradeVault Accounts (Live / Funded / Demo) ============
(function () {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = 'css/accounts.css?v=2';
    document.head.appendChild(link);

    const EMO = { live: '🟢', funded: '🟣', demo: '🔵' };
    const LBL = { live: 'Live Account', funded: 'Funded Account', demo: 'Demo Account' };
    const LOCAL_KEY = 'tv_local_accounts';

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
    }

    async function uid() {
        if (!window.tvClient) return null;
        try {
            const { data } = await tvClient.auth.getSession();
            return data && data.session ? data.session.user.id : null;
        } catch (e) {
            return null;
        }
    }

    function getLocalAccounts() {
        try {
            const raw = localStorage.getItem(LOCAL_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    }

    function setLocalAccounts(accs) {
        try { localStorage.setItem(LOCAL_KEY, JSON.stringify(accs || [])); } catch (e) {}
    }

    async function getAccounts() {
        const u = await uid();
        if (!u || !window.tvClient) return getLocalAccounts();
        try {
            const { data } = await tvClient.from('trading_accounts').select('*').eq('user_id', u).order('created_at');
            return data || [];
        } catch (e) {
            return getLocalAccounts();
        }
    }

    const activeId = () => localStorage.getItem('tv_active_account_id');
    const setActive = (id) => {
        if (id != null) localStorage.setItem('tv_active_account_id', String(id));
        else localStorage.removeItem('tv_active_account_id');
    };
    const refreshApp = () => { if (typeof app !== 'undefined' && typeof app.init === 'function') app.init(); };

    async function switchAccount(id) {
        setActive(id);
        const dd = document.getElementById('tvAccDropdown');
        if (dd) {
            dd.classList.remove('open');
            const toggle = dd.querySelector('[aria-expanded]');
            if (toggle) toggle.setAttribute('aria-expanded', 'false');
        }
        await renderSwitcher();
        refreshApp();
    }

    async function deleteAccountById(id, accs) {
        const acc = (accs || []).find(a => String(a.id) === String(id));
        if (typeof confirmDialog !== 'undefined') {
            const ok = await confirmDialog(`Delete "${acc ? acc.name : 'account'}" and ALL of its trades, reviews and goals? This cannot be undone.`);
            if (!ok) return;
        }
        const u = await uid();
        if (u && window.tvClient) {
            const { error } = await tvClient.from('trading_accounts').delete().eq('id', id);
            if (error) { showToast('Delete failed: ' + error.message, 'error'); return; }
        } else {
            setLocalAccounts(getLocalAccounts().filter(a => String(a.id) !== String(id)));
        }
        if (String(activeId()) === String(id)) {
            const rest = (accs || []).filter(a => String(a.id) !== String(id));
            if (rest.length) setActive(rest[0].id); else setActive(null);
        }
        if (typeof showToast === 'function') showToast('Account deleted');
        await renderSwitcher();
        refreshApp();
    }

    // ---------- Switcher UI across Navbar, Settings, Mobile & Legacy Sidebar ----------
    async function renderSwitcher() {
        const accs = await getAccounts();
        window.tvAccountsList = accs;
        let act = accs.find(a => String(a.id) === String(activeId())) || accs[0] || null;
        if (act && String(act.id) !== String(activeId())) setActive(act.id);

        // 1. Floating top navbar pill + dropdown
        const navEmoji = document.getElementById('tvAccEmoji');
        const navLabel = document.getElementById('tvAccLabel');
        const navList = document.getElementById('tvAccMenuList');
        if (navEmoji) navEmoji.textContent = act ? (EMO[act.type] || '📊') : '📊';
        if (navLabel) navLabel.textContent = act ? act.name : 'Accounts';
        if (navList) {
            navList.innerHTML = accs.length ? accs.map(a => {
                const isAct = act && String(a.id) === String(act.id);
                return `
                <div class="tv-acc-row">
                    <button type="button" class="tv-dropdown-item ${isAct ? 'active' : ''}" data-acc-switch="${esc(a.id)}">
                        <span class="tv-dropdown-icon">${EMO[a.type] || '📊'}</span>
                        <span class="tv-acc-name">${esc(a.name)}</span>
                    </button>
                    <button type="button" class="tv-acc-del" data-acc-del="${esc(a.id)}" aria-label="Delete account ${esc(a.name)}" title="Delete account">🗑</button>
                </div>`;
            }).join('') : `<div class="tv-acc-empty">No trading accounts yet</div>`;

            navList.querySelectorAll('[data-acc-switch]').forEach(b => {
                b.onclick = (e) => { e.stopPropagation(); switchAccount(b.dataset.accSwitch); };
            });
            navList.querySelectorAll('[data-acc-del]').forEach(b => {
                b.onclick = (e) => { e.stopPropagation(); deleteAccountById(b.dataset.accDel, accs); };
            });
        }

        // 2. Mobile drawer accounts section
        const mobList = document.getElementById('tvMobileAccList');
        if (mobList) {
            mobList.innerHTML = accs.length ? accs.map(a => {
                const isAct = act && String(a.id) === String(act.id);
                return `
                <div class="tv-acc-row">
                    <button type="button" class="tv-mobile-link ${isAct ? 'active' : ''}" data-acc-switch="${esc(a.id)}">
                        <span class="tv-nav-icon">${EMO[a.type] || '📊'}</span>
                        <span>${esc(a.name)}</span>
                    </button>
                    <button type="button" class="tv-acc-del" data-acc-del="${esc(a.id)}" aria-label="Delete account ${esc(a.name)}" title="Delete account">🗑</button>
                </div>`;
            }).join('') : `<div class="tv-acc-empty">No trading accounts yet</div>`;

            mobList.querySelectorAll('[data-acc-switch]').forEach(b => {
                b.onclick = (e) => {
                    e.stopPropagation();
                    const menu = document.getElementById('tvMobileMenu');
                    if (menu) menu.classList.remove('open');
                    switchAccount(b.dataset.accSwitch);
                };
            });
            mobList.querySelectorAll('[data-acc-del]').forEach(b => {
                b.onclick = (e) => { e.stopPropagation(); deleteAccountById(b.dataset.accDel, accs); };
            });
        }

        // 3. Settings Trading Accounts card
        const setList = document.getElementById('settingsAccountsList');
        if (setList) {
            setList.innerHTML = accs.length ? accs.map(a => {
                const isAct = act && String(a.id) === String(act.id);
                const bal = typeof formatCurrency === 'function'
                    ? formatCurrency(a.starting_balance || 0)
                    : `$${Number(a.starting_balance || 0).toLocaleString()}`;
                return `
                <div class="settings-acc-item ${isAct ? 'active' : ''}">
                    <div class="settings-acc-info">
                        <div class="settings-acc-name"><span>${EMO[a.type] || '📊'}</span><span>${esc(a.name)}</span></div>
                        <div class="settings-acc-meta">${LBL[a.type] || 'Account'} · ${esc(a.currency || 'USD')} · Start ${bal}${a.firm_name ? ' · ' + esc(a.firm_name) : ''}</div>
                    </div>
                    <div class="settings-acc-actions">
                        ${isAct
                            ? '<span class="broker-chip">Active</span>'
                            : `<button type="button" class="btn btn-secondary settings-acc-add-btn" data-acc-switch="${esc(a.id)}">Use</button>`}
                        <button type="button" class="acc-del" data-acc-del="${esc(a.id)}" aria-label="Delete account ${esc(a.name)}" title="Delete account">🗑</button>
                    </div>
                </div>`;
            }).join('') : `<div class="settings-acc-empty">No trading accounts yet. Click <strong>+ Add Account</strong> to create your first Live, Funded, or Demo account.</div>`;

            setList.querySelectorAll('[data-acc-switch]').forEach(b => {
                b.onclick = () => switchAccount(b.dataset.accSwitch);
            });
            setList.querySelectorAll('[data-acc-del]').forEach(b => {
                b.onclick = () => deleteAccountById(b.dataset.accDel, accs);
            });
        }

        // 4. Legacy sidebar switcher (kept synced)
        const sidebar = document.querySelector('.sidebar-header');
        if (sidebar) {
            let box = document.getElementById('accSwitcher');
            if (!box) {
                box = document.createElement('div');
                box.id = 'accSwitcher';
                box.className = 'acc-switcher';
                sidebar.after(box);
            }
            box.innerHTML = act ? `
                <button class="acc-current" id="accCurrentBtn">
                    <span>${EMO[act.type] || '📊'} ${esc(act.name)}</span>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
                </button>
                <div class="acc-menu" id="accMenu" style="display:none">
                    ${accs.map(a => `
                        <div class="acc-row ${String(a.id) === String(act.id) ? 'active' : ''}">
                            <button class="acc-item" data-id="${esc(a.id)}">${EMO[a.type] || '📊'} ${esc(a.name)}</button>
                            <button class="acc-del" data-del="${esc(a.id)}" title="Delete account">🗑</button>
                        </div>`).join('')}
                    <button class="acc-item acc-add" id="accAddBtn">+ Add Account</button>
                </div>` : `<button class="acc-current" id="accAddBtn">+ Create Trading Account</button>`;

            const cur = document.getElementById('accCurrentBtn');
            const menu = document.getElementById('accMenu');
            if (cur && menu) cur.onclick = (e) => { e.stopPropagation(); menu.style.display = menu.style.display === 'none' ? 'flex' : 'none'; };
            box.querySelectorAll('.acc-item[data-id]').forEach(b => {
                b.onclick = async (e) => { e.stopPropagation(); await switchAccount(b.dataset.id); };
            });
            box.querySelectorAll('.acc-del[data-del]').forEach(b => {
                b.onclick = async (e) => { e.stopPropagation(); await deleteAccountById(b.dataset.del, accs); };
            });
            const add = document.getElementById('accAddBtn');
            if (add) add.onclick = (e) => { e.stopPropagation(); openModal(); };
        }
    }

    // ---------- Create-account modal ----------
    function openModal() {
        if (document.getElementById('accModalOverlay')) return;
        const ov = document.createElement('div');
        ov.id = 'accModalOverlay';
        ov.className = 'acc-overlay';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.setAttribute('aria-labelledby', 'accModalTitle');
        ov.innerHTML = `
        <div class="acc-modal">
            <div class="acc-modal-head">
                <div>
                    <h2 id="accModalTitle">Choose Your Trading Account</h2>
                    <p class="acc-sub">Each account keeps its own separate journal, stats and rules.</p>
                </div>
                <button type="button" class="acc-close-x" id="accCloseX" aria-label="Close modal">✕</button>
            </div>
            <div class="acc-types">
                <button type="button" class="acc-type" data-type="live"><span class="acc-emo">🟢</span><strong>Live Account</strong><small>Trade with your own capital.</small></button>
                <button type="button" class="acc-type" data-type="funded"><span class="acc-emo">🟣</span><strong>Funded Account</strong><small>Track a prop-firm challenge or funded account.</small></button>
                <button type="button" class="acc-type" data-type="demo"><span class="acc-emo">🔵</span><strong>Demo Account</strong><small>Practice and analyze simulated trading.</small></button>
            </div>
            <form id="accForm" style="display:none">
                <div class="acc-grid">
                    <div class="form-group"><label for="accName">Account Name *</label><input class="form-control" id="accName" placeholder="e.g. FTMO 100K / My Live / EURUSD Demo" required></div>
                    <div class="form-group"><label for="accCurrency">Currency</label><input class="form-control" id="accCurrency" placeholder="USD"></div>
                    <div class="form-group"><label for="accBalance">Starting Balance ($) *</label><input class="form-control" id="accBalance" type="number" step="0.01" required></div>
                    <div class="form-group funded-only" style="display:none"><label for="accFirm">Prop Firm Name</label><input class="form-control" id="accFirm" placeholder="FTMO, MFF, TopStep…"></div>
                    <div class="form-group funded-only" style="display:none"><label for="accPhase">Phase</label><select class="form-control" id="accPhase"><option>Challenge</option><option>Evaluation</option><option>Funded</option></select></div>
                    <div class="form-group funded-only" style="display:none"><label for="accSize">Account Size ($)</label><input class="form-control" id="accSize" type="number" step="0.01"></div>
                    <div class="form-group funded-only" style="display:none"><label for="accTarget">Profit Target ($)</label><input class="form-control" id="accTarget" type="number" step="0.01"></div>
                    <div class="form-group funded-only" style="display:none"><label for="accDaily">Max Daily Loss ($)</label><input class="form-control" id="accDaily" type="number" step="0.01"></div>
                    <div class="form-group funded-only" style="display:none"><label for="accMaxDD">Max Overall Drawdown ($)</label><input class="form-control" id="accMaxDD" type="number" step="0.01"></div>
                    <div class="form-group funded-only" style="display:none"><label for="accMinDays">Min Trading Days</label><input class="form-control" id="accMinDays" type="number"></div>
                    <div class="form-group funded-only" style="display:none"><label for="accStart">Start Date</label><input class="form-control" id="accStart" type="date"></div>
                </div>
                <div class="acc-actions">
                    <button type="button" class="btn btn-secondary" id="accCancel">Cancel</button>
                    <button type="submit" class="btn btn-primary" id="accSave">Create Account</button>
                </div>
            </form>
        </div>`;
        document.body.appendChild(ov);

        const closeModal = () => {
            document.removeEventListener('keydown', onEsc);
            ov.remove();
        };
        const onEsc = (e) => { if (e.key === 'Escape') closeModal(); };
        document.addEventListener('keydown', onEsc);

        ov.addEventListener('click', (e) => { if (e.target === ov) closeModal(); });
        document.getElementById('accCloseX').onclick = closeModal;
        document.getElementById('accCancel').onclick = closeModal;

        let chosenType = null;
        ov.querySelectorAll('.acc-type').forEach(btn => {
            btn.onclick = () => {
                ov.querySelectorAll('.acc-type').forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                chosenType = btn.dataset.type;
                const form = document.getElementById('accForm');
                form.style.display = 'block';
                form.querySelectorAll('.funded-only').forEach(f => f.style.display = chosenType === 'funded' ? '' : 'none');
                const nameInput = document.getElementById('accName');
                if (nameInput) nameInput.focus();
            };
        });

        document.getElementById('accForm').onsubmit = async (e) => {
            e.preventDefault();
            if (!chosenType) return;
            const u = await uid();
            const btn = document.getElementById('accSave');
            btn.disabled = true; btn.textContent = 'Creating…';
            const num = (id) => { const v = parseFloat(document.getElementById(id).value); return isNaN(v) ? null : v; };
            const row = {
                user_id: u || 'local',
                type: chosenType,
                name: document.getElementById('accName').value.trim(),
                currency: (document.getElementById('accCurrency').value.trim() || 'USD').toUpperCase(),
                starting_balance: num('accBalance') || 0,
                current_balance: num('accBalance') || 0
            };
            if (chosenType === 'funded') {
                row.firm_name = document.getElementById('accFirm').value.trim() || null;
                row.phase = document.getElementById('accPhase').value;
                row.account_size = num('accSize');
                row.profit_target = num('accTarget');
                row.max_daily_loss = num('accDaily');
                row.max_overall_drawdown = num('accMaxDD');
                row.min_trading_days = num('accMinDays');
                row.start_date = document.getElementById('accStart').value || null;
            }

            if (u && window.tvClient) {
                const { error } = await tvClient.from('trading_accounts').insert(row);
                btn.disabled = false; btn.textContent = 'Create Account';
                if (error) { showToast('Error: ' + error.message, 'error'); return; }
                const accs = await getAccounts();
                if (accs.length) setActive(accs[accs.length - 1].id);
            } else {
                row.id = 'local_' + Date.now();
                row.created_at = new Date().toISOString();
                const localAccs = getLocalAccounts();
                localAccs.push(row);
                setLocalAccounts(localAccs);
                setActive(row.id);
                btn.disabled = false; btn.textContent = 'Create Account';
            }

            closeModal();
            await renderSwitcher();
            if (typeof showToast === 'function') showToast(`${LBL[chosenType]} created! 🎉`);
            refreshApp();
        };
    }

    // ---------- Boot & auto-open ----------
    async function ensureAccounts() {
        await renderSwitcher();
        if (!window.tvClient) return;
        try {
            const { data } = await tvClient.auth.getSession();
            if (!data || !data.session) return;
            const mc = document.getElementById('mainContent');
            const appVisible = mc && mc.style.display === 'block';
            if (!appVisible) return;
            const accs = await getAccounts();
            if (accs.length === 0 && !document.getElementById('accModalOverlay')) openModal();
        } catch (e) {}
    }

    window.tvAccountsEnsure = ensureAccounts;
    window.tvRenderAccountUI = renderSwitcher;
    window.tvOpenAccountModal = openModal;

    document.addEventListener('click', () => {
        const m = document.getElementById('accMenu');
        if (m) m.style.display = 'none';
    });

    window.addEventListener('tv-client-ready', () => setTimeout(ensureAccounts, 300));
    window.addEventListener('tv-navbar-ready', () => renderSwitcher());
    const mc = document.getElementById('mainContent');
    if (mc) {
        const mo = new MutationObserver(() => { if (mc.style.display === 'block') ensureAccounts(); });
        mo.observe(mc, { attributes: true, attributeFilter: ['style'] });
    }
    if (document.readyState !== 'loading') setTimeout(ensureAccounts, 300);
    else document.addEventListener('DOMContentLoaded', () => setTimeout(ensureAccounts, 300));
})();
