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
        btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="margin-right:.35rem;vertical-align:-2px;"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>Share Card';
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
        let badgeSize = 33;
        while (badgeSize > 20) {
            x.font = `800 ${badgeSize}px Syne, Inter, Arial, sans-serif`;
            if (x.measureText('TrV').width <= 78) break;
            badgeSize -= 2;
        }
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText('TrV', cx + 54, cy + 55);
        x.restore();
    }

    async function buildCard(modal) {
        if (document.fonts && document.fonts.ready) {
            try { await document.fonts.ready; } catch (e) {}
        }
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

        // ---- draw (Moonstone + Liquid Glass) ----
        const c = document.createElement('canvas'); c.width = 1080; c.height = 1080;
        const x = c.getContext('2d');

        const bgGrad = x.createLinearGradient(0, 0, 0, 1080);
        bgGrad.addColorStop(0, '#080A0D'); bgGrad.addColorStop(0.5, '#0C0F14'); bgGrad.addColorStop(1, '#090B0E');
        x.fillStyle = bgGrad; x.fillRect(0, 0, 1080, 1080);

        let g = x.createRadialGradient(170, 150, 0, 170, 150, 760);
        g.addColorStop(0, 'rgba(217,224,231,0.14)'); g.addColorStop(1, 'rgba(217,224,231,0)');
        x.fillStyle = g; x.fillRect(0, 0, 1080, 1080);
        let g2 = x.createRadialGradient(900, 920, 0, 900, 920, 680);
        g2.addColorStop(0, 'rgba(107,115,125,0.14)'); g2.addColorStop(1, 'rgba(107,115,125,0)');
        x.fillStyle = g2; x.fillRect(0, 0, 1080, 1080);

        x.save(); x.translate(300, -100); x.rotate(0.4);
        const rg = x.createLinearGradient(0, 0, 420, 0);
        rg.addColorStop(0, 'rgba(255,255,255,0)'); rg.addColorStop(0.5, 'rgba(255,255,255,0.06)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = rg; x.fillRect(-260, -200, 460, 1700); x.restore();

        x.fillStyle = 'rgba(217,224,231,0.032)';
        rr(x, 32, 32, 1016, 1016, 42); x.fill();
        x.strokeStyle = 'rgba(217,224,231,0.20)'; x.lineWidth = 2;
        rr(x, 32, 32, 1016, 1016, 42); x.stroke();

        drawBrandBadge(x, 80, 76);
        x.fillStyle = '#F1F5F9'; x.font = '700 42px Inter, Arial, sans-serif';
        x.fillText('TradeVault', 208, 142);

        x.fillStyle = '#8B949E'; x.font = '500 32px Inter, Arial, sans-serif';
        x.textAlign = 'right'; x.fillText(cells['Date'] || '', 1000, 138); x.textAlign = 'left';

        const fitFont = (text, weight, startSize, maxW, family = 'Inter, Arial, sans-serif') => {
            let sz = startSize;
            while (sz > 28) {
                x.font = `${weight} ${sz}px ${family}`;
                if (x.measureText(text).width <= maxW) break;
                sz -= 4;
            }
            return `${weight} ${sz}px ${family}`;
        };

        x.fillStyle = '#F1F5F9'; x.font = fitFont(symbol, '800', 112, 920);
        x.fillText(symbol, 80, 396);

        const long = dir.includes('LONG');
        x.fillStyle = long ? 'rgba(63,168,122,0.14)' : 'rgba(214,106,106,0.14)';
        rr(x, 80, 440, 240, 76, 38); x.fill();
        x.strokeStyle = long ? 'rgba(63,168,122,0.45)' : 'rgba(214,106,106,0.45)'; x.lineWidth = 2; rr(x, 80, 440, 240, 76, 38); x.stroke();
        x.fillStyle = long ? '#3FA87A' : '#D66A6A'; x.font = '700 38px Inter, Arial, sans-serif';
        x.textAlign = 'center'; x.fillText(dir, 200, 492); x.textAlign = 'left';

        const priceLine = `Entry ${cells['Entry'] || '—'}   →   Exit ${cells['Exit'] || '—'}`;
        x.fillStyle = '#AEB6BF'; x.font = fitFont(priceLine, '500', 38, 920);
        x.fillText(priceLine, 80, 610);

        const plText = pl || '$0.00';
        x.save();
        x.shadowColor = positive ? 'rgba(63,168,122,0.42)' : 'rgba(214,106,106,0.42)';
        x.shadowBlur = 52;
        x.fillStyle = positive ? '#3FA87A' : '#D66A6A';
        x.font = fitFont(plText, '800', 162, 920);
        x.fillText(plText, 80, 806);
        x.restore();

        const metaLine = `${rVal ? rVal + '  •  ' : ''}${cells['Strategy'] && cells['Strategy'] !== 'N/A' && cells['Strategy'] !== '—' ? cells['Strategy'] + '  •  ' : ''}Discipline of a pro`;
        x.fillStyle = '#8B949E'; x.font = fitFont(metaLine, '500', 34, 920);
        x.fillText(metaLine, 80, 896);

        x.strokeStyle = 'rgba(217,224,231,0.12)'; x.lineWidth = 1.5;
        x.beginPath(); x.moveTo(80, 956); x.lineTo(1000, 956); x.stroke();
        x.fillStyle = '#D9E0E7'; x.font = '600 34px Inter, Arial, sans-serif';
        x.fillText('@' + user, 80, 1008);
        x.fillStyle = '#6B737D'; x.font = '500 30px Inter, Arial, sans-serif';
        x.textAlign = 'right';
        x.fillText('Master Your Trading Edge', 1000, 1008); x.textAlign = 'left';

        c.toBlob(b => {
            if (!b) return;
            const url = URL.createObjectURL(b);
            const a = document.createElement('a');
            a.href = url;
            a.download = ('TradeVault-' + symbol + '-' + (pl || 'trade')).replace(/[^a-z0-9\-_.$]/gi, '') + '.png';
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            if (typeof showToast !== 'undefined') showToast('Share card downloaded!');
        });
    }
})();
