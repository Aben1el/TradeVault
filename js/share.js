// ============ TradeVault Share Cards ============
(function () {
    const ov = document.getElementById('modalOverlay');
    if (!ov) return;

    new MutationObserver(inject).observe(ov, { childList: true, subtree: true });

    function inject() {
        const modal = ov.querySelector('.modal');
        if (!modal || !modal.querySelector('.trade-detail')) return;
        const footer = modal.querySelector('.modal-footer');
        if (!footer || footer.querySelector('#tvShareBtn')) return;
        const btn = document.createElement('button');
        btn.className = 'btn btn-secondary';
        btn.id = 'tvShareBtn';
        btn.innerHTML = '📤 Share Card';
        btn.onclick = () => buildCard(modal);
        footer.insertBefore(btn, footer.firstChild);
    }

    function rr(x, a, b, w, h, r) {
        if (x.roundRect) { x.beginPath(); x.roundRect(a, b, w, h, r); }
        else { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
    }

    function drawBrandBadge(x, cx, cy) {
        x.save();
        x.fillStyle = '#11141a';
        rr(x, cx, cy, 108, 108, 28);
        x.fill();
        x.strokeStyle = 'rgba(255,255,255,0.2)';
        x.lineWidth = 2.5;
        rr(x, cx, cy, 108, 108, 28);
        x.stroke();
        const tg = x.createLinearGradient(cx, cy, cx + 108, cy + 108);
        tg.addColorStop(0, '#ffffff');
        tg.addColorStop(1, '#94a3b8');
        x.fillStyle = tg;
        x.font = '800 44px Syne, Inter, Arial, sans-serif';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText('TrV', cx + 54, cy + 56);
        x.restore();
    }

    async function buildCard(modal) {
        // ---- parse trade from modal ----
        const head = (modal.querySelector('.modal-header h2') || {}).textContent || 'TRADE';
        const parts = head.split(/[·\-]/).map(s => s.trim()).filter(Boolean);
        const symbol = parts[0] || 'TRADE';
        const dir = (parts[1] || 'LONG').toUpperCase();
        const cells = {};
        let pl = '', positive = true;
        modal.querySelectorAll('.trade-detail-grid div').forEach(d => {
            const m = d.textContent.match(/^(.+?):\s*(.*)$/);
            if (!m) return;
            const key = m[1].trim();
            const val = m[2].trim();
            cells[key] = val;
            if (key === 'P&L' || key === 'P/L') {
                const span = d.querySelector('span');
                positive = span ? span.classList.contains('text-success') : !val.includes('-');
                pl = val;
            }
        });
        const rVal = cells['R Multiple'] || (cells['R'] && cells['R'] !== '—' ? `${cells['R']}R` : '');
        const user = (window.tvProfile && window.tvProfile.username) ||
            (document.getElementById('sidebarUserName') || {}).textContent || 'Trader';

        // ---- draw ----
        const c = document.createElement('canvas'); c.width = 1080; c.height = 1080;
        const x = c.getContext('2d');

        x.fillStyle = '#0a0a0a'; x.fillRect(0, 0, 1080, 1080);
        let g = x.createRadialGradient(160, 140, 0, 160, 140, 760);
        g.addColorStop(0, 'rgba(99,102,241,0.28)'); g.addColorStop(1, 'rgba(99,102,241,0)');
        x.fillStyle = g; x.fillRect(0, 0, 1080, 1080);
        x.save(); x.translate(300, -100); x.rotate(0.4);
        const rg = x.createLinearGradient(0, 0, 420, 0);
        rg.addColorStop(0, 'rgba(255,255,255,0.10)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = rg; x.fillRect(-260, -200, 460, 1700); x.restore();

        x.strokeStyle = 'rgba(146,156,176,0.55)'; x.lineWidth = 3;
        rr(x, 28, 28, 1024, 1024, 40); x.stroke();

        drawBrandBadge(x, 66, 74);
        x.fillStyle = '#ffffff'; x.font = '700 44px Inter, Arial, sans-serif';
        x.fillText('TradeVault', 196, 144);

        x.fillStyle = '#8a8a93'; x.font = '500 34px Inter, Arial, sans-serif';
        x.textAlign = 'right'; x.fillText(cells['Date'] || '', 1000, 140); x.textAlign = 'left';

        x.fillStyle = '#ffffff'; x.font = '800 116px Inter, Arial, sans-serif';
        x.fillText(symbol, 80, 400);

        const long = dir.includes('LONG');
        x.fillStyle = long ? 'rgba(46,189,133,0.15)' : 'rgba(229,83,107,0.15)';
        rr(x, 80, 440, 240, 76, 38); x.fill();
        x.strokeStyle = long ? 'rgba(46,189,133,0.5)' : 'rgba(229,83,107,0.5)'; x.lineWidth = 2; rr(x, 80, 440, 240, 76, 38); x.stroke();
        x.fillStyle = long ? '#2ebd85' : '#e5536b'; x.font = '700 40px Inter, Arial, sans-serif';
        x.textAlign = 'center'; x.fillText(dir, 200, 492); x.textAlign = 'left';

        x.fillStyle = '#a0a0a0'; x.font = '500 40px Inter, Arial, sans-serif';
        x.fillText(`Entry ${cells['Entry'] || '—'}   →   Exit ${cells['Exit'] || '—'}`, 80, 610);

        x.save();
        x.shadowColor = positive ? 'rgba(46,189,133,0.55)' : 'rgba(229,83,107,0.55)';
        x.shadowBlur = 60;
        x.fillStyle = positive ? '#2ebd85' : '#e5536b';
        x.font = '800 168px Inter, Arial, sans-serif';
        x.fillText(pl || '$0.00', 80, 810);
        x.restore();

        x.fillStyle = '#8a8a93'; x.font = '500 36px Inter, Arial, sans-serif';
        x.fillText(`${rVal ? rVal + '  •  ' : ''}${cells['Strategy'] && cells['Strategy'] !== 'N/A' && cells['Strategy'] !== '—' ? cells['Strategy'] + '  •  ' : ''}Discipline of a pro`, 80, 900);

        x.strokeStyle = 'rgba(255,255,255,0.12)'; x.lineWidth = 2;
        x.beginPath(); x.moveTo(80, 960); x.lineTo(1000, 960); x.stroke();
        x.fillStyle = '#a78bfa'; x.font = '600 36px Inter, Arial, sans-serif';
        x.fillText('@' + user, 80, 1016);
        x.fillStyle = '#5b5b66'; x.textAlign = 'right';
        x.fillText('Master Your Trading Edge', 1000, 1016); x.textAlign = 'left';

        c.toBlob(b => {
            const url = URL.createObjectURL(b);
            const a = document.createElement('a');
            a.href = url;
            a.download = ('TradeVault-' + symbol + '-' + (pl || 'trade')).replace(/[^a-z0-9\-_.$]/gi, '') + '.png';
            a.click();
            URL.revokeObjectURL(url);
            if (typeof showToast !== 'undefined') showToast('Share card downloaded! 📤');
        });
    }
})();
