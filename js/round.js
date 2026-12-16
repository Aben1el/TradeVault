// ============ TradeVault Round: layout fix + quote + streak ============
(function () {
    const wait = () => new Promise(r => {
        if (window.tvClient || window.__tvClientResolved) return r();
        const done = () => r();
        window.addEventListener('tv-client-ready', done, { once: true });
        window.addEventListener('tv-client-done', done, { once: true });
        setTimeout(done, 950);
    });

    // ---------- 1. achievements: move to the middle, centered ----------
    function fixAch() {
        const right = document.querySelector('.profile-right');
        if (!right) return;
        let ach = document.querySelector('.badge-grid-wrap');
        if (!ach) {
            const h = [...document.querySelectorAll('h3')].find(x => x.textContent.trim() === 'Achievements');
            if (h) { ach = h.parentElement; ach.classList.add('badge-grid-wrap'); }
        }
        if (!ach || ach.dataset.fixed) return;
        ach.dataset.fixed = '1';
        const edit = right.querySelector('.edit-card');
        if (edit && ach.parentElement !== right) right.insertBefore(ach, edit);
        else if (!edit) right.appendChild(ach);
        else if (ach.parentElement === right) right.insertBefore(ach, edit);
    }

    // ---------- 2. daily quote ----------
    const QUOTES = [
        ['The market transfers money from the impatient to the patient.', 'Warren Buffett'],
        ['Risk comes from not knowing what you are doing.', 'Warren Buffett'],
        ['Plan the trade, trade the plan.', 'Trading Wisdom'],
        ['Amateurs think about how much they can make. Professionals think about how much they can lose.', 'Jack Schwager'],
        ['Discipline is choosing between what you want now and what you want most.', 'Abraham Lincoln'],
        ['The goal is not to be right. The goal is to be profitable over time.', 'Trading Wisdom'],
        ['Journaling turns experience into edge.', 'TradeVault'],
        ['Losses are tuition — every red trade teaches, if you listen.', 'Trading Wisdom'],
        ['Consistency beats intensity in trading.', 'Trading Wisdom'],
        ['Your best trade setup is a rested mind.', 'Trading Wisdom']
    ];
    function quoteCard() {
        const dash = document.getElementById('dashboard');
        const main = document.getElementById('mainContent');
        if (!dash || document.getElementById('quoteCard')) return;
        if (!(main && main.style.display === 'block')) return;
        const d = new Date();
        const idx = (d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()) % QUOTES.length;
        const el = document.createElement('div');
        el.id = 'quoteCard'; el.className = 'quote-card';
        el.innerHTML = `“${QUOTES[idx][0]}” — <b>${QUOTES[idx][1]}</b>`;
        const week = document.getElementById('weekCard');
        const today = document.getElementById('todayGrid');
        if (week) week.after(el);
        else if (today) today.before(el);
        else dash.querySelector('.dash-header').after(el);
    }

    // ---------- 3. streak flame in sidebar ----------
    let streakSeq = 0;
    async function streakChip() {
        const nameEl = document.getElementById('sidebarUserName');
        if (!nameEl || typeof db === 'undefined') return;
        const seq = ++streakSeq;
        const existing = document.getElementById('streakChip');
        if (existing) existing.remove();
        const trades = await db.getAllTrades();
        if (seq !== streakSeq || !trades.length) return;
        const parseDate = typeof parseLocalDate === 'function' ? parseLocalDate : (d => new Date(d));
        const s = [...trades].sort((a, b) => parseDate(a.entryDate) - parseDate(b.entryDate));
        let cur = 0;
        for (const t of s) { cur = t.profitLoss > 0 ? cur + 1 : 0; }
        const stale = document.getElementById('streakChip');
        if (stale) stale.remove();
        if (cur >= 2) {
            const c = document.createElement('span');
            c.id = 'streakChip'; c.className = 'streak-chip';
            c.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-1px;margin-right:3px;"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>' + cur;
            nameEl.after(c);
        }
    }

    function boot() { fixAch(); quoteCard(); streakChip(); }
    if (document.readyState !== 'loading') boot();
    else window.addEventListener('DOMContentLoaded', boot);
    window.addEventListener('tv-scope-changed', () => streakChip());

    const mc = document.getElementById('mainContent');
    if (mc) new MutationObserver(() => {
        if (mc.style.display === 'block') {
            quoteCard();
            if (!(typeof dashboard !== 'undefined' && dashboard._isLoading)) streakChip();
        }
    }).observe(mc, { attributes: true, attributeFilter: ['style'] });
})();
