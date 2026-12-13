// ============ TradeVault Live Auto-Sync ============
(function () {
    const st = document.createElement('style');
    st.textContent = `
        .sync-pill { display:flex; align-items:center; gap:.4rem; margin:.5rem .6rem 0; padding:.35rem .7rem; border-radius:100px; font-size:.65rem; font-weight:700; letter-spacing:.04em; background:rgba(46,189,133,.1); border:1px solid rgba(46,189,133,.35); color:#2ebd85; text-transform:uppercase; }
        .sync-pill .dot { width:7px; height:7px; border-radius:50%; background:#2ebd85; animation:syncPulse 1.6s ease infinite; }
        .sync-pill.off { background:rgba(255,255,255,.04); border-color:var(--border-color); color:var(--text-tertiary); }
        .sync-pill.off .dot { background:var(--text-tertiary); animation:none; }
        @keyframes syncPulse { 0%,100%{ box-shadow:0 0 0 0 rgba(46,189,133,.5);} 50%{ box-shadow:0 0 0 5px rgba(46,189,133,0);} }
    `;
    document.head.appendChild(st);

    const wait = () => new Promise(r => {
        if (window.tvClient || window.__tvClientResolved) return r();
        const done = () => r();
        window.addEventListener('tv-client-ready', done, { once: true });
        window.addEventListener('tv-client-done', done, { once: true });
        setTimeout(done, 950);
    });

    let pill = null;
    function setPill(on, text) {
        const host = document.querySelector('.acc-switcher');
        if (!host) return;
        if (!pill) { pill = document.createElement('div'); pill.className = 'sync-pill'; host.appendChild(pill); }
        pill.classList.toggle('off', !on);
        pill.innerHTML = `<span class="dot"></span>${text}`;
    }

    async function autoImport() {
        if (!window.tvClient) return { signedIn: false, count: 0 };
        const uid = (typeof tvUid === 'function') ? await tvUid() : null;
        if (!uid) return { signedIn: false, count: 0 };
        if (!localStorage.getItem('tv_active_account_id')) return { signedIn: true, count: 0 };
        const { data } = await tvClient.from('broker_trades').select('*').eq('user_id', uid).eq('imported', false);
        if (!data || !data.length) return { signedIn: true, count: 0 };
        let n = 0;
        const dateKey = typeof getLocalDateKey === 'function' ? getLocalDateKey : (d => new Date(d).toISOString().split('T')[0]);
        for (const r of data) {
            await db.addTrade({
                symbol: r.symbol, direction: r.direction, profitLoss: parseFloat(r.profit),
                entryDate: r.closed_at ? dateKey(new Date(r.closed_at * 1000)) : dateKey(new Date()),
                entryPrice: 0, exitPrice: 0, strategy: 'Broker Sync', notes: 'Auto-synced from broker', tags: 'SYNC'
            });
            await tvClient.from('broker_trades').update({ imported: true }).eq('id', r.id).eq('user_id', uid);
            n++;
        }
        return { signedIn: true, count: n };
    }

    async function tick() {
        if (document.hidden) return;
        await wait();
        if (!window.tvClient) { setPill(false, 'Sync off'); return; }
        try {
            const res = await autoImport();
            if (!res.signedIn) { setPill(false, 'Sync off'); return; }
            setPill(true, 'Live sync on');
            if (res.count > 0) {
                showToast(`🔄 ${res.count} trade${res.count > 1 ? 's' : ''} synced from your broker!`);
                if (typeof app !== 'undefined') app.init();
            }
        } catch (e) { setPill(false, 'Sync off'); }
    }

    function boot() { tick(); setInterval(() => { if (!document.hidden) tick(); }, 30000); }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
    window.addEventListener('tv-scope-changed', () => tick());
    if (document.readyState !== 'loading') boot();
    else window.addEventListener('DOMContentLoaded', boot);
})();
