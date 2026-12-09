// ============ TradeVault Daily Plan & Risk Guardrails ============
(function () {
    const PRE_SESSION_CHECKS = [
        'Checked economic news',
        'Defined max risk & stop',
        'Trading A+ setups only'
    ];

    const esc = s => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s ?? ''));
    const fmtMoney = v => (typeof formatCurrency === 'function' ? formatCurrency(v) : '$' + (Number(v) || 0).toFixed(2));

    function todayDateKey() {
        if (typeof getLocalDateKey === 'function') return getLocalDateKey(new Date());
        if (window.tvTradesLogic && typeof window.tvTradesLogic.getLocalDateKey === 'function') {
            return window.tvTradesLogic.getLocalDateKey(new Date());
        }
        const d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    function scopedKey(base) {
        if (window.tvScope && typeof window.tvScope.getAccountKey === 'function') {
            return window.tvScope.getAccountKey(base);
        }
        const acc = localStorage.getItem('tv_active_account_id') || 'default';
        return base + '_' + acc;
    }

    function readJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function writeJSON(key, val) {
        try {
            localStorage.setItem(key, JSON.stringify(val));
        } catch (e) {}
    }

    function getRules() {
        const key = scopedKey('tv_plan_daily_rules');
        let saved = readJSON(key, null);
        if (!saved && key !== 'tv_plan_daily_rules_default') {
            const fallback = readJSON('tv_plan_daily_rules_default', null);
            if (fallback && typeof fallback === 'object') {
                saved = fallback;
                writeJSON(key, saved);
                try { localStorage.removeItem('tv_plan_daily_rules_default'); } catch (e) {}
            }
        }
        if (!saved || typeof saved !== 'object') {
            return { maxTrades: 3, dailyLossLimit: 300, collapsed: false };
        }
        return {
            maxTrades: saved.maxTrades != null && saved.maxTrades !== '' ? Number(saved.maxTrades) : 3,
            dailyLossLimit: saved.dailyLossLimit != null && saved.dailyLossLimit !== '' ? Number(saved.dailyLossLimit) : 300,
            collapsed: !!saved.collapsed
        };
    }

    function saveRules(patch) {
        const next = Object.assign(getRules(), patch);
        writeJSON(scopedKey('tv_plan_daily_rules'), next);
        return next;
    }

    function getDayPlan(dateKey) {
        const key = scopedKey('tv_plan_daily_day') + '_' + dateKey;
        const defaultKey = 'tv_plan_daily_day_default_' + dateKey;
        let saved = readJSON(key, null);
        if (!saved && key !== defaultKey) {
            const fallback = readJSON(defaultKey, null);
            if (fallback && typeof fallback === 'object') {
                saved = fallback;
                writeJSON(key, saved);
                try { localStorage.removeItem(defaultKey); } catch (e) {}
            }
        }
        if (!saved || typeof saved !== 'object') return { checks: [], bias: '' };
        return {
            checks: Array.isArray(saved.checks) ? saved.checks : [],
            bias: typeof saved.bias === 'string' ? saved.bias : ''
        };
    }

    function saveDayPlan(dateKey, patch) {
        const next = Object.assign(getDayPlan(dateKey), patch);
        writeJSON(scopedKey('tv_plan_daily_day') + '_' + dateKey, next);
        return next;
    }

    function calcGuardrails(tradeList, rules, dateKey) {
        if (window.tvTradesLogic && typeof window.tvTradesLogic.computeDailyGuardrails === 'function') {
            return window.tvTradesLogic.computeDailyGuardrails(tradeList, rules, dateKey);
        }
        return {
            tradesToday: 0, maxTrades: rules.maxTrades || 0, tradesExceeded: false, tradesOver: false, tradesRemaining: rules.maxTrades || 0,
            todayPL: 0, dailyLossLimit: rules.dailyLossLimit || 0, lossUsed: 0, lossRemaining: rules.dailyLossLimit || 0, lossExceeded: false,
            tradePct: 0, lossPct: 0
        };
    }

    let cachedTrades = [];
    let renderSeq = 0;

    function statusHTML(g) {
        const tradeLimitText = g.maxTrades > 0
            ? `${g.tradesToday} / ${g.maxTrades} trades`
            : `${g.tradesToday} ${g.tradesToday === 1 ? 'trade' : 'trades'} today`;
        const tradeCls = g.tradesOver ? 'is-danger' : g.tradesExceeded ? 'is-warn' : '';
        const tradeFlag = g.tradesOver ? ' · Over limit' : g.tradesExceeded ? ' · Limit reached' : '';

        const lossText = g.dailyLossLimit > 0
            ? `Loss ${fmtMoney(g.lossUsed)} / ${fmtMoney(g.dailyLossLimit)}`
            : `Today ${fmtMoney(g.todayPL)}`;
        const lossCls = g.lossExceeded ? 'is-danger' : (g.lossPct >= 80 ? 'is-warn' : '');
        const lossFlag = g.lossExceeded ? ' · Stop for today' : '';

        return `
            <span class="jp-stat ${tradeCls}" data-jp-stat="trades">Today: <strong>${esc(tradeLimitText)}</strong>${esc(tradeFlag)}</span>
            <span class="jp-sep" aria-hidden="true">·</span>
            <span class="jp-stat ${lossCls}" data-jp-stat="loss"><strong>${esc(lossText)}</strong>${esc(lossFlag)}</span>
        `;
    }

    function updateMeters(host, g) {
        const summary = host.querySelector('#jpGuardrailSummary');
        if (summary) summary.innerHTML = statusHTML(g);

        const tFill = host.querySelector('#jpTradeFill');
        const tMeta = host.querySelector('#jpTradeMeta');
        if (tFill) {
            tFill.style.width = g.tradePct + '%';
            tFill.className = 'jp-meter-fill' + (g.tradesOver ? ' is-danger' : g.tradesExceeded ? ' is-warn' : '');
        }
        if (tMeta) {
            if (g.maxTrades <= 0) tMeta.textContent = 'No cap set';
            else if (g.tradesOver) tMeta.textContent = `${g.tradesToday - g.maxTrades} over limit — step back`;
            else if (g.tradesExceeded) tMeta.textContent = 'Daily trade cap reached';
            else tMeta.textContent = `${g.tradesRemaining} remaining today`;
        }

        const lFill = host.querySelector('#jpLossFill');
        const lMeta = host.querySelector('#jpLossMeta');
        if (lFill) {
            lFill.style.width = g.lossPct + '%';
            lFill.className = 'jp-meter-fill' + (g.lossExceeded ? ' is-danger' : g.lossPct >= 80 ? ' is-warn' : '');
        }
        if (lMeta) {
            if (g.dailyLossLimit <= 0) lMeta.textContent = 'No loss limit set';
            else if (g.lossExceeded) lMeta.textContent = 'Daily loss limit reached — pause trading';
            else tMeta && (lMeta.textContent = `${fmtMoney(g.lossRemaining)} buffer remaining`);
        }

        const alertEl = host.querySelector('#jpAlertBanner');
        if (alertEl) {
            const warnings = [];
            if (g.tradesOver) warnings.push(`You are past your ${g.maxTrades}-trade daily limit (${g.tradesToday} taken).`);
            else if (g.tradesExceeded) warnings.push(`Daily trade limit reached (${g.tradesToday} / ${g.maxTrades}). Only A+ setups or wrap up for the day.`);
            if (g.lossExceeded) warnings.push(`Daily loss limit of ${fmtMoney(g.dailyLossLimit)} reached (${fmtMoney(g.todayPL)} today). Protect your capital.`);

            if (warnings.length) {
                alertEl.textContent = warnings.join(' ');
                alertEl.className = 'jp-alert ' + ((g.tradesOver || g.lossExceeded) ? 'is-danger' : 'is-warn');
                alertEl.hidden = false;
            } else {
                alertEl.hidden = true;
                alertEl.textContent = '';
            }
        }
    }

    function flashSaved(host) {
        const note = host.querySelector('#jpSaveNote');
        if (!note) return;
        note.textContent = 'Saved';
        note.classList.add('is-visible');
        clearTimeout(note.__t);
        note.__t = setTimeout(() => note.classList.remove('is-visible'), 1600);
    }

    function renderMarkup(host, dateKey, rules, dayPlan, g) {
        const dateLabel = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
        const checkedSet = new Set(dayPlan.checks || []);
        const doneCount = PRE_SESSION_CHECKS.filter(c => checkedSet.has(c)).length;

        host.innerHTML = `
        <div class="journal-plan-card${rules.collapsed ? ' is-collapsed' : ''}">
            <div class="jp-head">
                <div class="jp-title-group">
                    <h2 class="jp-title">Daily Plan &amp; Guardrails</h2>
                    <span class="jp-date">${esc(dateLabel)}</span>
                </div>
                <div class="jp-head-right">
                    <div class="jp-summary" id="jpGuardrailSummary">${statusHTML(g)}</div>
                    <button type="button" class="jp-toggle-btn" id="jpToggleBtn" aria-expanded="${rules.collapsed ? 'false' : 'true'}">${rules.collapsed ? 'Expand' : 'Collapse'}</button>
                </div>
            </div>
            <div class="jp-body" ${rules.collapsed ? 'hidden' : ''}>
                <div class="jp-alert" id="jpAlertBanner" hidden></div>
                <div class="jp-grid">
                    <div class="jp-col">
                        <div class="jp-col-head">Risk Limits</div>
                        <div class="jp-limits-row">
                            <div class="jp-field">
                                <label for="jpMaxTrades">Max Trades / Day</label>
                                <input id="jpMaxTrades" type="number" min="0" step="1" class="form-control" value="${rules.maxTrades || ''}" placeholder="3">
                                <div class="jp-meter"><div class="jp-meter-fill" id="jpTradeFill"></div></div>
                                <div class="jp-meter-meta" id="jpTradeMeta"></div>
                            </div>
                            <div class="jp-field">
                                <label for="jpDailyLoss">Daily Loss Limit ($)</label>
                                <input id="jpDailyLoss" type="number" min="0" step="10" class="form-control" value="${rules.dailyLossLimit || ''}" placeholder="300">
                                <div class="jp-meter"><div class="jp-meter-fill" id="jpLossFill"></div></div>
                                <div class="jp-meter-meta" id="jpLossMeta"></div>
                            </div>
                        </div>
                    </div>
                    <div class="jp-col">
                        <div class="jp-col-head">Pre-Session Checklist <span class="jp-check-count" id="jpCheckCount">${doneCount}/${PRE_SESSION_CHECKS.length}</span></div>
                        <div class="jp-checks">
                            ${PRE_SESSION_CHECKS.map((item, idx) => `
                                <label class="jp-check-item">
                                    <input type="checkbox" class="jp-check-input" data-check="${esc(item)}" id="jpCheck_${idx}" ${checkedSet.has(item) ? 'checked' : ''}>
                                    <span>${esc(item)}</span>
                                </label>
                            `).join('')}
                        </div>
                    </div>
                    <div class="jp-col">
                        <div class="jp-col-head">
                            <label for="jpBiasInput" class="jp-bias-lbl">Today's Bias &amp; Watchlist</label>
                            <span class="jp-save-note" id="jpSaveNote" aria-live="polite">Saved</span>
                        </div>
                        <textarea id="jpBiasInput" class="form-control jp-bias-input" rows="3" placeholder="Key levels, bias, pairs to watch today...">${esc(dayPlan.bias)}</textarea>
                    </div>
                </div>
            </div>
        </div>`;

        updateMeters(host, g);

        const toggleBtn = host.querySelector('#jpToggleBtn');
        const body = host.querySelector('.jp-body');
        const card = host.querySelector('.journal-plan-card');
        if (toggleBtn && body && card) {
            toggleBtn.onclick = () => {
                const nextCollapsed = !card.classList.contains('is-collapsed');
                card.classList.toggle('is-collapsed', nextCollapsed);
                body.hidden = nextCollapsed;
                toggleBtn.setAttribute('aria-expanded', nextCollapsed ? 'false' : 'true');
                toggleBtn.textContent = nextCollapsed ? 'Expand' : 'Collapse';
                saveRules({ collapsed: nextCollapsed });
            };
        }

        const maxInput = host.querySelector('#jpMaxTrades');
        const lossInput = host.querySelector('#jpDailyLoss');
        const onLimitEdit = () => {
            const maxVal = maxInput ? parseInt(maxInput.value, 10) : 0;
            const lossVal = lossInput ? parseFloat(lossInput.value) : 0;
            const nextRules = saveRules({
                maxTrades: Number.isFinite(maxVal) && maxVal > 0 ? maxVal : 0,
                dailyLossLimit: Number.isFinite(lossVal) && lossVal > 0 ? lossVal : 0
            });
            updateMeters(host, calcGuardrails(cachedTrades, nextRules, todayDateKey()));
            flashSaved(host);
        };
        if (maxInput) maxInput.addEventListener('input', onLimitEdit);
        if (lossInput) lossInput.addEventListener('input', onLimitEdit);

        host.querySelectorAll('.jp-check-input').forEach(cb => {
            cb.addEventListener('change', () => {
                const selected = [...host.querySelectorAll('.jp-check-input:checked')].map(el => el.dataset.check);
                saveDayPlan(todayDateKey(), { checks: selected });
                const cnt = host.querySelector('#jpCheckCount');
                if (cnt) cnt.textContent = `${selected.length}/${PRE_SESSION_CHECKS.length}`;
                flashSaved(host);
            });
        });

        const biasEl = host.querySelector('#jpBiasInput');
        if (biasEl) {
            let biasTimer = null;
            const persistBias = () => {
                saveDayPlan(todayDateKey(), { bias: biasEl.value });
                flashSaved(host);
            };
            biasEl.addEventListener('input', () => {
                clearTimeout(biasTimer);
                biasTimer = setTimeout(persistBias, 220);
            });
            biasEl.addEventListener('blur', () => {
                clearTimeout(biasTimer);
                persistBias();
            });
        }
    }

    async function refreshDailyPlan() {
        const host = document.getElementById('journalPlanCard');
        if (!host) return;
        const seq = ++renderSeq;
        let list = [];
        try {
            if (typeof db !== 'undefined' && typeof db.getAllTrades === 'function') {
                list = await db.getAllTrades();
            }
        } catch (e) {}
        if (seq !== renderSeq) return;
        cachedTrades = Array.isArray(list) ? list : [];

        const key = todayDateKey();
        const rules = getRules();
        const dayPlan = getDayPlan(key);
        const guardrails = calcGuardrails(cachedTrades, rules, key);

        if (host.querySelector('.journal-plan-card') && host.contains(document.activeElement)) {
            updateMeters(host, guardrails);
            return;
        }
        renderMarkup(host, key, rules, dayPlan, guardrails);
    }

    function hookTrades() {
        if (typeof trades !== 'undefined' && typeof trades.loadTrades === 'function' && !trades.__dailyPlanHooked) {
            trades.__dailyPlanHooked = true;
            const origLoad = trades.loadTrades.bind(trades);
            trades.loadTrades = async function (...args) {
                const res = await origLoad(...args);
                await refreshDailyPlan();
                return res;
            };
        }
    }

    function boot() {
        hookTrades();
        refreshDailyPlan();
    }

    if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
    else boot();
    window.addEventListener('load', hookTrades);
    window.addEventListener('tv-scope-changed', () => refreshDailyPlan());
    window.addEventListener('tv-theme-changed', () => refreshDailyPlan());
    window.tvDailyPlan = { refresh: refreshDailyPlan };
})();
