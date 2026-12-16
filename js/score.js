// ============ TradeVault Trader Scorecard + Shortcuts ============
(function () {
    const st = document.createElement('style');
    st.textContent = `
        .score-card { margin: 0 0 1.5rem; padding: 1.4rem 1.6rem; border-radius: 16px; border: 1px solid var(--border-color); background: var(--bg-card); backdrop-filter: blur(14px); display: flex; gap: 2rem; align-items: center; flex-wrap: wrap; }
        .score-gauge { position: relative; width: 120px; height: 120px; flex: 0 0 auto; }
        .score-gauge svg { width: 120px; height: 120px; transform: rotate(-90deg); }
        .score-gauge svg circle.score-arc { transition: stroke-dashoffset .85s cubic-bezier(.22,1,.36,1); }
        .score-gauge .num { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
        .score-gauge .num b { font-size: 1.7rem; font-weight: 800; }
        .score-gauge .num span { font-size: .6rem; color: var(--text-tertiary); text-transform: uppercase; letter-spacing: .06em; }
        .score-right { flex: 1; min-width: 240px; }
        .score-right h4 { font-size: .95rem; margin-bottom: .2rem; }
        .score-right .grade { font-size: .7rem; font-weight: 700; padding: .15rem .6rem; border-radius: 100px; margin-left: .5rem; vertical-align: 2px; }
        .score-bars { display: grid; grid-template-columns: 1fr 1fr; gap: .7rem 1.6rem; margin-top: .9rem; }
        .sbar small { display: flex; justify-content: space-between; font-size: .68rem; color: var(--text-secondary); margin-bottom: .3rem; }
        .sbar .track { height: 6px; border-radius: 100px; background: rgba(255,255,255,.07); overflow: hidden; }
        .sbar .fill { height: 100%; border-radius: 100px; background: linear-gradient(90deg,#E2E8EE,#99A3AE); transition: width .85s cubic-bezier(.22,1,.36,1); }
        html[data-theme="light"] .sbar .fill { background: linear-gradient(90deg,#1E293B,#0F172A); }
        @media (prefers-reduced-motion: reduce) { .score-gauge svg circle.score-arc, .sbar .fill { transition: none !important; } }
        @media (max-width: 640px) { .score-bars { grid-template-columns: 1fr; } }
        .tv-keys { position: fixed; inset: 0; z-index: 1070; background: rgba(5,5,8,.75); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; animation: tvFade .2s ease; }
        .tv-keys-box { width: min(420px, 92vw); background: rgba(22,22,28,.97); border: 1px solid rgba(255,255,255,.12); border-radius: 18px; padding: 1.6rem; box-shadow: 0 40px 120px rgba(0,0,0,.6); }
        html[data-theme="light"] .tv-keys-box { background: rgba(241,245,250,.96); border-color: rgba(15,23,42,.16); backdrop-filter: blur(20px); }
        .tv-keys-box h3 { margin-bottom: 1rem; }
        html[data-theme="light"] .tv-keys-box h3 { color: #0B111E; }
        .tv-key-row { display: flex; justify-content: space-between; padding: .5rem 0; font-size: .85rem; color: var(--text-secondary); border-bottom: 1px solid rgba(255,255,255,.06); }
        html[data-theme="light"] .tv-key-row { color: #1E293B; border-bottom-color: rgba(15,23,42,.14); }
        .tv-key-row kbd { background: rgba(255,255,255,.08); border: 1px solid var(--border-color); border-radius: 6px; padding: .1rem .5rem; font-size: .72rem; font-family: ui-monospace, monospace; color: var(--text-primary); }
        html[data-theme="light"] .tv-key-row kbd { background: rgba(15,23,42,.10); border-color: rgba(15,23,42,.20); color: #0B111E; }
    `;
    document.head.appendChild(st);

    let scoreSeq = 0;
    async function scorecard() {
        const dash = document.getElementById('dashboard');
        const main = document.getElementById('mainContent');
        if (!dash || typeof db === 'undefined') return;
        if (!(main && main.style.display === 'block')) return;
        const seq = ++scoreSeq;
        const trades = await db.getAllTrades();
        if (seq !== scoreSeq) return;
        if (trades.length < 3) {
            document.querySelectorAll('#scoreCard').forEach(el => el.remove());
            return;
        }

        const wins = trades.filter(t => t.profitLoss > 0).length;
        const winRate = Math.round(wins / trades.length * 100);
        const discScores = trades.map(t => {
            if (t.discipline !== '' && t.discipline !== null && t.discipline !== undefined) {
                const n = Number(t.discipline);
                if (Number.isFinite(n)) return Math.max(0, Math.min(10, n));
                const ds = String(t.discipline).trim().toLowerCase();
                if (ds) {
                    if (ds.includes('follow') || ds.includes('plan') || ds.includes('good') || ds.includes('clean') || ds.includes('patien') || ds.includes('calm')) return 9;
                    if (ds.includes('chase') || ds.includes('move') || ds.includes('revenge') || ds.includes('broke') || ds.includes('fomo') || ds.includes('over')) return 4;
                    return 7;
                }
            }
            return null;
        }).filter(v => v !== null);
        const discipline = discScores.length ? Math.round(discScores.reduce((s, v) => s + v, 0) / discScores.length / 10 * 100) : 0;
        const journaled = trades.filter(t => t.notes || t.emotionBefore).length;
        const journaling = Math.round(journaled / trades.length * 100);
        const days = {};
        trades.forEach(t => { const k = String(t.entryDate).split('T')[0]; days[k] = (days[k] || 0) + 1; });
        const dayArr = Object.values(days);
        const control = dayArr.length ? Math.round(dayArr.filter(n => n <= 4).length / dayArr.length * 100) : 0;

        const isLight = document.documentElement.getAttribute('data-theme') === 'light';
        const score = Math.round(discipline * .3 + winRate * .3 + journaling * .2 + control * .2);
        const grade = score >= 85
            ? ['S', isLight ? '#047857' : '#2ebd85']
            : score >= 70
                ? ['A', isLight ? '#047857' : '#2ebd85']
                : score >= 55
                    ? ['B', isLight ? '#1E293B' : '#D9E0E7']
                    : score >= 40
                        ? ['C', isLight ? '#92400E' : '#f59e0b']
                        : ['D', isLight ? '#B91C1C' : '#e5536b'];

        const C = 2 * Math.PI * 52;
        const targetDash = C * (1 - score / 100);
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const card = document.createElement('div');
        card.id = 'scoreCard'; card.className = 'score-card';
        card.innerHTML = `
            <div class="score-gauge">
                <svg viewBox="0 0 120 120">
                    <defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${isLight ? '#1E293B' : '#E2E8EE'}"/><stop offset="1" stop-color="${isLight ? '#0F172A' : '#99A3AE'}"/></linearGradient></defs>
                    <circle cx="60" cy="60" r="52" stroke="${isLight ? 'rgba(15,23,42,.16)' : 'rgba(255,255,255,.08)'}" stroke-width="10" fill="none"/>
                    <circle class="score-arc" cx="60" cy="60" r="52" stroke="url(#sg)" stroke-width="10" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" style="stroke-dashoffset:${reduced ? targetDash : C}px;" data-circumference="${C}" data-target="${targetDash}"/>
                </svg>
                <div class="num"><b>${score}</b><span>Score</span></div>
            </div>
            <div class="score-right">
                <h4>Trader Scorecard<span class="grade" style="background:${grade[1]}22;color:${grade[1]};border:1px solid ${grade[1]}55;">Grade ${grade[0]}</span></h4>
                <div style="font-size:.75rem;color:var(--text-tertiary);">Computed from your real trading data.</div>
                <div class="score-bars">
                    <div class="sbar"><small><span>Discipline</span><span>${discipline}</span></small><div class="track"><div class="fill" style="width:${reduced ? discipline : 0}%" data-target="${discipline}%"></div></div></div>
                    <div class="sbar"><small><span>Win Rate</span><span>${winRate}</span></small><div class="track"><div class="fill" style="width:${reduced ? winRate : 0}%" data-target="${winRate}%"></div></div></div>
                    <div class="sbar"><small><span>Journaling</span><span>${journaling}</span></small><div class="track"><div class="fill" style="width:${reduced ? journaling : 0}%" data-target="${journaling}%"></div></div></div>
                    <div class="sbar"><small><span>Risk Control</span><span>${control}</span></small><div class="track"><div class="fill" style="width:${reduced ? control : 0}%" data-target="${control}%"></div></div></div>
                </div>
            </div>`;
        document.querySelectorAll('#scoreCard').forEach(el => el.remove());
        const anchor = document.getElementById('weekCard') || document.getElementById('quoteCard') || document.getElementById('todayGrid');
        if (anchor) anchor.before(card); else dash.querySelector('.dash-header').after(card);

        if (typeof window.tvResetCountUps === 'function') window.tvResetCountUps(card);
        if (typeof window.tvRunCountUps === 'function') window.tvRunCountUps(card);
        if (typeof window.tvAnimateMeters === 'function') {
            window.tvResetMeters && window.tvResetMeters(card);
            window.tvAnimateMeters(card);
        } else if (!reduced) {
            void card.getBoundingClientRect().width;
            requestAnimationFrame(() => requestAnimationFrame(() => {
                if (!card.isConnected) return;
                const arc = card.querySelector('.score-arc');
                if (arc) arc.style.strokeDashoffset = `${arc.dataset.target || 0}px`;
                card.querySelectorAll('.sbar .fill').forEach(fill => {
                    fill.style.width = fill.dataset.target || '0%';
                });
            }));
        }
    }

    let keysBox = null;
    function openKeys() {
        if (keysBox) return;
        keysBox = document.createElement('div');
        keysBox.className = 'tv-keys';
        const KEY_ICO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"/></svg>';
        keysBox.innerHTML = `<div class="tv-keys-box">
            <h3 style="display:flex;align-items:center;gap:.5rem;">${KEY_ICO}<span>Keyboard Shortcuts</span></h3>
            <div class="tv-key-row"><span>New trade</span><kbd>N</kbd></div>
            <div class="tv-key-row"><span>Find trade</span><kbd>F</kbd></div>
            <div class="tv-key-row"><span>Command palette</span><kbd>Ctrl / ⌘ + K</kbd></div>
            <div class="tv-key-row"><span>This cheat-sheet</span><kbd>?</kbd></div>
            <div class="tv-key-row"><span>Close any overlay</span><kbd>Esc</kbd></div>
        </div>`;
        keysBox.onclick = e => { if (e.target === keysBox) { keysBox.remove(); keysBox = null; } };
        document.body.appendChild(keysBox);
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && keysBox) { keysBox.remove(); keysBox = null; }
        if (e.key !== '?') return;
        const t = e.target;
        if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return;
        openKeys();
    });

    function boot() {
        scorecard();
        if (typeof dashboard !== 'undefined' && !dashboard.__scoreHooked) {
            dashboard.__scoreHooked = true;
            const od = dashboard.loadDashboard.bind(dashboard);
            dashboard.loadDashboard = async function () { const r = await od(); scorecard(); return r; };
        }
    }
    window.addEventListener('tv-theme-changed', () => scorecard());
    if (document.readyState !== 'loading') boot();
    else window.addEventListener('DOMContentLoaded', boot);
    const mc = document.getElementById('mainContent');
    if (mc) new MutationObserver(() => {
        if (mc.style.display === 'block' && !(typeof dashboard !== 'undefined' && dashboard._isLoading)) scorecard();
    }).observe(mc, { attributes: true, attributeFilter: ['style'] });
})();
