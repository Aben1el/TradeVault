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

// Toast notification (TradeVault Frosted Liquid Glass)
function showToast(message, type = 'success', options) {
    const container = document.getElementById('toastContainer');
    if (!container) return null;
    const normType = ['success', 'error', 'warning', 'info', 'loading'].includes(type) ? type : 'success';
    const toast = document.createElement('div');
    toast.className = `toast tv-toast ${normType}`;
    toast.setAttribute('role', normType === 'error' ? 'alert' : 'status');
    toast.setAttribute('aria-live', normType === 'error' ? 'assertive' : 'polite');

    const icons = {
        success: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
        error: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        warning: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
        info: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
        loading: '<span class="tv-toast-spinner" aria-hidden="true"></span>'
    };

    const opts = options && typeof options === 'object' ? options : {};
    const duration = typeof opts.duration === 'number'
        ? opts.duration
        : (normType === 'loading' ? 0 : (normType === 'error' || normType === 'warning' ? 4200 : 3200));

    toast.innerHTML = `
        <div class="toast-icon" aria-hidden="true">${icons[normType]}</div>
        <div class="toast-message">${escapeHtml(message)}</div>
        ${normType !== 'loading' ? '<button type="button" class="toast-close" aria-label="Dismiss notification"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>' : ''}
        ${duration > 0 ? `<span class="toast-progress" style="animation-duration:${duration}ms;"></span>` : ''}
    `;

    // Cap visible stack gracefully at 4 pills
    const existing = container.querySelectorAll('.toast');
    if (existing.length >= 4 && existing[0]) existing[0].remove();

    container.appendChild(toast);

    let dismissed = false;
    let timer = 0;
    let remaining = duration;
    let startedAt = Date.now();

    function dismiss() {
        if (dismissed) return;
        dismissed = true;
        if (timer) clearTimeout(timer);
        toast.classList.add('is-leaving');
        setTimeout(() => toast.remove(), 260);
    }

    toast._tvDismiss = dismiss;

    const closeBtn = toast.querySelector('.toast-close');
    if (closeBtn) closeBtn.onclick = dismiss;

    if (duration > 0) {
        timer = setTimeout(dismiss, remaining);
        toast.addEventListener('pointerenter', () => {
            if (dismissed) return;
            clearTimeout(timer);
            remaining = Math.max(400, remaining - (Date.now() - startedAt));
            toast.classList.add('is-paused');
        });
        toast.addEventListener('pointerleave', () => {
            if (dismissed) return;
            startedAt = Date.now();
            toast.classList.remove('is-paused');
            timer = setTimeout(dismiss, remaining);
        });
    } else if (normType === 'loading') {
        // Failsafe auto-clear if an async task hangs unexpectedly
        timer = setTimeout(dismiss, 20000);
    }

    return toast;
}

// Confirm dialog (TradeVault Frosted Liquid Glass)
function confirmDialog(message, options) {
    return new Promise((resolve) => {
        const overlay = document.getElementById('modalOverlay');
        if (!overlay) return resolve(false);
        const msg = String(message == null ? '' : message);
        const opts = options && typeof options === 'object' ? options : {};
        const isDanger = typeof opts.danger === 'boolean'
            ? opts.danger
            : /\b(delete|remove|reset|permanently|cannot be undone|wipe|destroy|clear all)\b/i.test(msg);

        let title = opts.title || '';
        if (!title) {
            if (/delete all data/i.test(msg)) title = 'Delete all data?';
            else if (/delete this trade/i.test(msg)) title = 'Delete trade?';
            else if (/delete this goal/i.test(msg)) title = 'Delete goal?';
            else if (/delete this strategy/i.test(msg)) title = 'Delete strategy?';
            else if (/delete this review/i.test(msg)) title = 'Delete review?';
            else if (/delete\s+".+?"/i.test(msg)) title = 'Delete account?';
            else if (/replace all current data/i.test(msg)) title = 'Replace current data?';
            else if (isDanger) title = 'Confirm deletion';
            else title = 'Confirm action';
        }

        const confirmText = opts.confirmText || (isDanger ? (/replace/i.test(msg) ? 'Replace' : 'Delete') : 'Confirm');
        const cancelText = opts.cancelText || 'Cancel';
        const iconSvg = isDanger
            ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>'
            : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';

        overlay.innerHTML = '';
        overlay.classList.add('tv-confirm-backdrop');
        const modal = document.createElement('div');
        modal.className = `modal tv-confirm-modal ${isDanger ? 'is-danger' : 'is-neutral'}`;
        modal.setAttribute('role', 'alertdialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-labelledby', 'tvConfirmTitle');
        modal.setAttribute('aria-describedby', 'tvConfirmMsg');
        modal.innerHTML = `
            <button type="button" class="tv-confirm-close" id="confirmClose" aria-label="Close">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
            <div class="tv-confirm-body">
                <div class="tv-confirm-badge" aria-hidden="true">${iconSvg}</div>
                <div class="tv-confirm-copy">
                    <h2 id="tvConfirmTitle">${escapeHtml(title)}</h2>
                    <p id="tvConfirmMsg">${escapeHtml(msg)}</p>
                </div>
            </div>
            <div class="tv-confirm-actions">
                <button type="button" class="tv-confirm-btn tv-confirm-cancel" id="confirmCancel">${escapeHtml(cancelText)}</button>
                <button type="button" class="tv-confirm-btn ${isDanger ? 'tv-confirm-danger' : 'tv-confirm-primary'}" id="confirmOk">${escapeHtml(confirmText)}</button>
            </div>
        `;
        overlay.appendChild(modal);
        overlay.classList.add('active');

        const cancelBtn = modal.querySelector('#confirmCancel');
        modal.setAttribute('tabindex', '-1');
        modal.focus({ preventScroll: true });
        void cancelBtn;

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
            modal.classList.add('is-closing');
            overlay.classList.add('is-closing');
            setTimeout(() => {
                overlay.classList.remove('active', 'tv-confirm-backdrop', 'is-closing');
                overlay.innerHTML = '';
                resolve(result);
            }, 160);
        };
        document.addEventListener('keydown', onKey);
        overlay.addEventListener('click', onBackdrop);
        mo.observe(overlay, { childList: true, attributes: true, attributeFilter: ['class'] });
        modal.querySelector('#confirmClose').onclick = () => close(false);
        modal.querySelector('#confirmCancel').onclick = () => close(false);
        modal.querySelector('#confirmOk').onclick = () => close(true);
    });
}
