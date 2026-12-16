// Utility Functions

function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function tvSafeAvatarUrl(url) {
    if (typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return trimmed;
    if (/^Images\/[A-Za-z0-9_./-]+$/i.test(trimmed)) return trimmed;
    return '';
}

function formatCurrency(amount, currency) {
    if (amount === null || amount === undefined || isNaN(amount)) amount = 0;
    const prefCur = (typeof window !== 'undefined' && window.tvProfile && window.tvProfile.preferred_currency)
        || (typeof localStorage !== 'undefined' ? localStorage.getItem('tv_currency') : '')
        || 'USD';
    const rawCur = (currency === undefined || currency === null || currency === '') ? prefCur : currency;
    const code = (typeof rawCur === 'string' && /^[A-Z]{3}$/.test(rawCur.trim().toUpperCase()))
        ? rawCur.trim().toUpperCase()
        : 'USD';
    try {
        return new Intl.NumberFormat('en-US', {
            style: 'currency', currency: code, minimumFractionDigits: 2, maximumFractionDigits: 2
        }).format(amount);
    } catch (e) {
        return new Intl.NumberFormat('en-US', {
            style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2
        }).format(amount);
    }
}

function formatNumber(num, decimals = 2) {
    if (num === null || num === undefined || isNaN(num)) return '0';
    return num.toFixed(decimals);
}

function formatPercentage(num, decimals = 1) {
    if (num === null || num === undefined || isNaN(num)) return '0%';
    return `${num.toFixed(decimals)}%`;
}

function parseLocalDate(val) {
    if (val instanceof Date) return new Date(val.getTime());
    if (typeof val === 'number') return new Date(val);
    const s = String(val || '').trim();
    if (!s) return new Date(NaN);
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00:00(?:\.000)?Z?$)/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return new Date(s);
}

function getLocalDateKey(val) {
    if (typeof val === 'string') {
        const m = val.trim().match(/^(\d{4}-\d{2}-\d{2})/);
        if (m && val.trim().length === 10) return m[1];
    }
    const d = val == null ? new Date() : parseLocalDate(val);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

if (typeof window !== 'undefined') {
    window.parseLocalDate = parseLocalDate;
    window.getLocalDateKey = getLocalDateKey;
}

function formatDate(dateString) {
    if (!dateString) return '';
    const date = parseLocalDate(dateString);
    if (isNaN(date.getTime())) return String(dateString);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatDateTime(dateString) {
    if (!dateString) return '';
    const date = parseLocalDate(dateString);
    if (isNaN(date.getTime())) return String(dateString);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// Time-based greeting
function getGreeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
}

// Month helpers
function getMonthKey(dateInput) {
    const d = parseLocalDate(dateInput);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

function formatMonthKey(key) {
    const [y, m] = key.split('-');
    return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function shiftMonthKey(key, delta) {
    const [y, m] = key.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

// Core trading math
function calculatePL(entryPrice, exitPrice, direction, positionSize) {
    if (!entryPrice || !exitPrice || !positionSize) return 0;
    const diff = direction === 'long' ? exitPrice - entryPrice : entryPrice - exitPrice;
    return diff * positionSize;
}

function calculateRMultiple(entryPrice, exitPrice, stopLoss, direction) {
    if (!entryPrice || !exitPrice || !stopLoss) return 0;
    const risk = Math.abs(entryPrice - stopLoss);
    if (risk === 0) return 0;
    const reward = direction === 'long' ? exitPrice - entryPrice : entryPrice - exitPrice;
    return reward / risk;
}

function calculateWinRate(trades) {
    if (!trades || trades.length === 0) return 0;
    const wins = trades.filter(t => t.profitLoss > 0).length;
    return (wins / trades.length) * 100;
}

function calculateProfitFactor(trades) {
    if (!trades || trades.length === 0) return 0;
    const grossProfit = trades.filter(t => t.profitLoss > 0).reduce((s, t) => s + t.profitLoss, 0);
    const grossLoss = Math.abs(trades.filter(t => t.profitLoss < 0).reduce((s, t) => s + t.profitLoss, 0));
    if (grossLoss === 0) return grossProfit > 0 ? Infinity : 0;
    return grossProfit / grossLoss;
}

function calculateAverage(trades, field) {
    if (!trades || trades.length === 0) return 0;
    return trades.reduce((acc, t) => acc + (t[field] || 0), 0) / trades.length;
}

function calculateSum(trades, field) {
    if (!trades || trades.length === 0) return 0;
    return trades.reduce((sum, t) => sum + (t[field] || 0), 0);
}

// Expectancy: average expected P/L per trade
function calculateExpectancy(trades) {
    if (!trades || trades.length === 0) return 0;
    const wins = trades.filter(t => t.profitLoss > 0);
    const losses = trades.filter(t => t.profitLoss < 0);
    const avgWin = wins.length ? calculateSum(wins, 'profitLoss') / wins.length : 0;
    const avgLoss = losses.length ? calculateSum(losses, 'profitLoss') / losses.length : 0;
    const wr = wins.length / trades.length;
    const lr = losses.length / trades.length;
    return (wr * avgWin) + (lr * avgLoss);
}

function getCurrentStreak(trades) {
    if (!trades || trades.length === 0) return { type: 'none', count: 0 };
    const sorted = [...trades].sort((a, b) => parseLocalDate(b.entryDate) - parseLocalDate(a.entryDate));
    const first = sorted[0].profitLoss > 0 ? 'win' : 'loss';
    let count = 0;
    for (const trade of sorted) {
        const result = trade.profitLoss > 0 ? 'win' : 'loss';
        if (result === first) count++;
        else break;
    }
    return { type: first, count };
}

function calculateMaxDrawdown(trades) {
    if (!trades || trades.length === 0) return 0;
    const sorted = [...trades].sort((a, b) => parseLocalDate(a.entryDate) - parseLocalDate(b.entryDate));
    let peak = 0, maxDD = 0, running = 0;
    for (const trade of sorted) {
        running += trade.profitLoss || 0;
        peak = Math.max(peak, running);
        maxDD = Math.max(maxDD, peak - running);
    }
    return maxDD;
}

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => { clearTimeout(timeout); func(...args); };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// Toast notification
function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icons = {
        success: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>',
        error: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
        warning: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
    };
    toast.innerHTML = `<div class="toast-icon">${icons[type] || icons.success}</div><div class="toast-message">${escapeHtml(message)}</div>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-8px) scale(0.96)';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Confirm dialog
function confirmDialog(message) {
    return new Promise((resolve) => {
        const overlay = document.getElementById('modalOverlay');
        if (!overlay) return resolve(false);
        overlay.innerHTML = '';
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-header">
                <h2>Confirm</h2>
                <button class="modal-close" id="confirmClose">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                </button>
            </div>
            <div class="modal-body"><p>${escapeHtml(message)}</p></div>
            <div class="modal-footer">
                <button class="btn btn-secondary" id="confirmCancel">Cancel</button>
                <button class="btn btn-danger" id="confirmOk">Confirm</button>
            </div>
        `;
        overlay.appendChild(modal);
        overlay.classList.add('active');

        let settled = false;
        const onKey = (e) => { if (e.key === 'Escape') close(false); };
        const onBackdrop = (e) => { if (e.target === overlay) close(false); };
        const mo = new MutationObserver(() => {
            if (!overlay.contains(modal) || !overlay.classList.contains('active')) close(false);
        });
        const close = (result) => {
            if (settled) return;
            settled = true;
            document.removeEventListener('keydown', onKey);
            overlay.removeEventListener('click', onBackdrop);
            mo.disconnect();
            overlay.classList.remove('active');
            overlay.innerHTML = '';
            resolve(result);
        };
        document.addEventListener('keydown', onKey);
        overlay.addEventListener('click', onBackdrop);
        mo.observe(overlay, { childList: true, attributes: true, attributeFilter: ['class'] });
        modal.querySelector('#confirmClose').onclick = () => close(false);
        modal.querySelector('#confirmCancel').onclick = () => close(false);
        modal.querySelector('#confirmOk').onclick = () => close(true);
    });
}
