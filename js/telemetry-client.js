// ============ TradeVault Client Telemetry Tracker ============
(function () {
    if (window.tvTrack) return;

    const VID_KEY = 'tv_visitor_id';
    const HEARTBEAT_MS = 4 * 60 * 1000;
    let lastHeartbeatAt = 0;

    function getVisitorId() {
        try {
            let vid = localStorage.getItem(VID_KEY);
            if (!vid) {
                vid = 'v_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
                localStorage.setItem(VID_KEY, vid);
            }
            return vid;
        } catch (e) {
            return 'v_anon';
        }
    }

    function getDeviceType() {
        return (typeof window !== 'undefined' && window.innerWidth <= 768) ? 'mobile' : 'desktop';
    }

    function getActiveSection() {
        const active = document.querySelector('.section.active');
        if (active && active.id) return active.id;
        const hash = (location.hash || '').replace(/^#/, '').toLowerCase();
        return hash || (location.pathname.includes('auth') ? 'auth' : (location.pathname.includes('profile') ? 'profile' : 'landing'));
    }

    function resolveApiEndpoint(path) {
        if (typeof window.tvApiUrl === 'function') return window.tvApiUrl(path);
        return path;
    }

    async function getAccessToken() {
        try {
            if (!window.tvClient || !window.tvClient.auth) return '';
            const res = await window.tvClient.auth.getSession();
            return (res && res.data && res.data.session && res.data.session.access_token) || '';
        } catch (e) {
            return '';
        }
    }

    async function tvTrack(event, meta = {}) {
        const ev = String(event || '').trim().toLowerCase();
        if (!ev) return;
        try {
            const headers = { 'Content-Type': 'application/json' };
            const token = await getAccessToken();
            if (token) headers.Authorization = 'Bearer ' + token;

            const payload = {
                event: ev,
                vid: getVisitorId(),
                path: location.pathname || '/',
                section: (meta && meta.section) ? String(meta.section) : getActiveSection(),
                deviceType: getDeviceType(),
                meta: (meta && typeof meta === 'object') ? meta : {}
            };

            await fetch(resolveApiEndpoint('/api/telemetry/track'), {
                method: 'POST',
                headers,
                body: JSON.stringify(payload),
                keepalive: true
            });
        } catch (e) {
            // Silent fail — analytics never block user actions
        }
    }

    window.tvTrack = tvTrack;

    function sendHeartbeatIfDue() {
        if (document.visibilityState && document.visibilityState !== 'visible') return;
        const cur = Date.now();
        if (cur - lastHeartbeatAt < HEARTBEAT_MS - 10000) return;
        lastHeartbeatAt = cur;
        tvTrack('heartbeat');
    }

    function bootTelemetry() {
        setTimeout(() => {
            lastHeartbeatAt = Date.now();
            tvTrack('page_view');
        }, 450);

        setInterval(sendHeartbeatIfDue, HEARTBEAT_MS);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                sendHeartbeatIfDue();
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootTelemetry);
    } else {
        bootTelemetry();
    }
})();
