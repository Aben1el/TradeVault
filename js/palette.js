// ============ TradeVault Moonstone + Liquid Glass + Cloud Backdrop v7 ============
(function () {
    if (window.__tvPaletteLoaded) return;   // never run twice
    window.__tvPaletteLoaded = 1;

    // ---- 0. Load plans + upgrade + mobile packs ----
    ['js/plans.js', 'js/upgrade.js?v=3', 'js/mobile.js', 'js/loader.js'].forEach(function (src) {
        var s = document.createElement('script'); s.src = src; s.async = false; document.head.appendChild(s);
    });

    // ---- 1. Favicon sync (relative path) ----
    (function fixFavicon() {
        var link = document.querySelector('link[rel="icon"][type="image/svg+xml"]') || document.querySelector('link[rel~="icon"]');
        if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
        link.type = 'image/svg+xml';
        link.href = 'Images/favicon.svg?v=9';
    })();

    // ---- 2. LIQUID GLASS + CLOUD BACKDROP LAYER ----
    var gl = document.createElement('style');
    gl.dataset.tvPalette = '1';
    gl.textContent = `
        /* cloud artwork as fixed backdrop (smooth on iOS — no background-attachment) */
        html:not([data-theme="light"]),
        html:not([data-theme="light"]) select,
        html:not([data-theme="light"]) .form-control,
        html:not([data-theme="light"]) .filter-select { color-scheme: dark; }
        html:not([data-theme="light"]).tv-has-bg body { background: #07080B !important; }
        html:not([data-theme="light"]):not(.tv-has-bg) body {
          overflow-x: clip;
          background-color: #07080B !important;
          background-image:
            radial-gradient(62% 50% at 15% 4%, rgba(212, 219, 228, 0.20), transparent 64%),
            radial-gradient(50% 44% at 86% 16%, rgba(168, 176, 188, 0.15), transparent 64%),
            radial-gradient(46% 40% at 50% 48%, rgba(202, 208, 218, 0.085), transparent 66%),
            radial-gradient(60% 48% at 52% 96%, rgba(182, 190, 202, 0.18), transparent 68%),
            linear-gradient(180deg, #0D0F13 0%, #050608 52%, #0B0D11 100%) !important;
          color: #F5F7FA;
        }
        select option, select optgroup { background-color: #15181C !important; color: #F1F5F9 !important; }
        html[data-theme="light"],
        html[data-theme="light"] select,
        html[data-theme="light"] .form-control,
        html[data-theme="light"] .filter-select { color-scheme: light; }
        html[data-theme="light"] select option, html[data-theme="light"] select optgroup { background-color: #E2E8F0 !important; color: #0B111E !important; }
        body::after { content: ''; position: fixed; inset: 0; z-index: -3; pointer-events: none;
          background: url('Images/bg-clouds.jpg') center / cover no-repeat; }
        /* readability veil between custom user background and glass */
        html::before { content: ''; position: fixed; inset: 0; z-index: -2; pointer-events: none;
          background: linear-gradient(180deg, rgba(8,11,15,.58), rgba(8,11,15,.68) 55%, rgba(8,11,15,.78)); }
        html:not([data-theme="light"]):not(.tv-has-bg)::before {
          background: transparent !important;
          opacity: 0 !important;
        }
        /* ambient orbs drifting softly behind glass */
        body::before { content: ''; position: fixed; inset: -25%; z-index: -1; pointer-events: none;
          background:
            radial-gradient(38% 34% at 22% 18%, rgba(235,240,246,.14), transparent 60%),
            radial-gradient(32% 30% at 78% 30%, rgba(176,184,196,.14), transparent 60%),
            radial-gradient(36% 38% at 50% 84%, rgba(224,230,238,.11), transparent 60%);
          filter: blur(42px);
          animation: tvDrift 26s ease-in-out infinite alternate; }
        @keyframes tvDrift {
          0%   { transform: translate3d(-2%, -1%, 0) scale(1); }
          50%  { transform: translate3d(2%, 2%, 0) scale(1.07); }
          100% { transform: translate3d(-1%, 2%, 0) scale(1.02); } }
        @keyframes tvFadeUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
        .section { animation: tvFadeUp .45s cubic-bezier(.22,1,.36,1); }

        /* Obsidian Liquid Glass Frames (unified across every dark card & surface) */
        html:not([data-theme="light"]) .card,
        html:not([data-theme="light"]) .stat-card,
        html:not([data-theme="light"]) .today-card,
        html:not([data-theme="light"]) .trade-card,
        html:not([data-theme="light"]) .chart-container,
        html:not([data-theme="light"]) .calculator-card,
        html:not([data-theme="light"]) .settings-card,
        html:not([data-theme="light"]) .strategy-card,
        html:not([data-theme="light"]) .goal-card,
        html:not([data-theme="light"]) .review-form-card,
        html:not([data-theme="light"]) .review-item,
        html:not([data-theme="light"]) .review-card,
        html:not([data-theme="light"]) .insights-container,
        html:not([data-theme="light"]) .emotion-stats,
        html:not([data-theme="light"]) .table-container,
        html:not([data-theme="light"]) .tv-cal,
        html:not([data-theme="light"]) .funded-card,
        html:not([data-theme="light"]) .score-card,
        html:not([data-theme="light"]) .coach-card,
        html:not([data-theme="light"]) .onb-card,
        html:not([data-theme="light"]) .quote-card,
        html:not([data-theme="light"]) .plan-card,
        html:not([data-theme="light"]) .plan-card2,
        html:not([data-theme="light"]) .week-card,
        html:not([data-theme="light"]) .profile-card,
        html:not([data-theme="light"]) .edit-card,
        html:not([data-theme="light"]) .pstat,
        html:not([data-theme="light"]) .auth-card,
        html:not([data-theme="light"]) .profile-fallback-card,
        html:not([data-theme="light"]) .badge-grid-wrap,
        html:not([data-theme="light"]) .journal-plan-card,
        html:not([data-theme="light"]) .news-stat-card,
        html:not([data-theme="light"]) .news-day-group,
        html:not([data-theme="light"]) .news-empty-card,
        html:not([data-theme="light"]) .empty-state,
        html:not([data-theme="light"]) #trades .filters-bar {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.125) 0%, rgba(255, 255, 255, 0.036) 50%, rgba(236, 240, 246, 0.082) 100%) !important;
          backdrop-filter: blur(26px) saturate(180%) !important;
          -webkit-backdrop-filter: blur(26px) saturate(180%) !important;
          border: 1px solid rgba(255, 255, 255, 0.16) !important;
          box-shadow:
            0 14px 36px rgba(0, 0, 0, 0.48),
            inset 0 1px 0 rgba(255, 255, 255, 0.28),
            inset 1px 0 0 rgba(255, 255, 255, 0.09),
            inset 0 -1px 0 rgba(0, 0, 0, 0.38) !important;
          border-radius: 18px;
          transition: transform .35s cubic-bezier(.22,1,.36,1), border-color .35s ease, box-shadow .35s ease, background .35s ease; }
        html:not([data-theme="light"]) .card:hover,
        html:not([data-theme="light"]) .stat-card:hover,
        html:not([data-theme="light"]) .today-card:hover,
        html:not([data-theme="light"]) .trade-card:hover,
        html:not([data-theme="light"]) .chart-container:hover,
        html:not([data-theme="light"]) .strategy-card:hover,
        html:not([data-theme="light"]) .goal-card:hover,
        html:not([data-theme="light"]) .funded-card:hover,
        html:not([data-theme="light"]) .profile-card:hover,
        html:not([data-theme="light"]) .edit-card:hover,
        html:not([data-theme="light"]) .pstat:hover,
        html:not([data-theme="light"]) .news-stat-card:hover {
          transform: translateY(-2px);
          border-color: rgba(255, 255, 255, 0.27) !important;
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.165) 0%, rgba(255, 255, 255, 0.056) 50%, rgba(242, 246, 252, 0.112) 100%) !important;
          box-shadow:
            0 18px 44px rgba(0, 0, 0, 0.56),
            inset 0 1px 0 rgba(255, 255, 255, 0.38),
            inset 1px 0 0 rgba(255, 255, 255, 0.13),
            inset 0 -1px 0 rgba(0, 0, 0, 0.42) !important; }
        html:not([data-theme="light"]) .today-card.today-card--balance {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.175) 0%, rgba(16, 185, 129, 0.085) 52%, rgba(236, 244, 242, 0.11) 100%) !important;
          border: 1px solid rgba(52, 211, 153, 0.30) !important;
          box-shadow:
            0 16px 40px rgba(0, 0, 0, 0.54),
            0 0 0 1px rgba(52, 211, 153, 0.08),
            inset 0 1px 0 rgba(255, 255, 255, 0.36),
            inset 0 -1px 0 rgba(0, 0, 0, 0.38) !important; }
        html:not([data-theme="light"]) .today-card.today-card--balance:has(.today-value.text-danger) {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.165) 0%, rgba(239, 68, 68, 0.085) 52%, rgba(244, 236, 238, 0.10) 100%) !important;
          border-color: rgba(248, 113, 113, 0.30) !important;
          box-shadow:
            0 16px 40px rgba(0, 0, 0, 0.54),
            0 0 0 1px rgba(248, 113, 113, 0.08),
            inset 0 1px 0 rgba(255, 255, 255, 0.34),
            inset 0 -1px 0 rgba(0, 0, 0, 0.38) !important; }
        html:not([data-theme="light"]) .today-card.today-card--balance:hover {
          border-color: rgba(52, 211, 153, 0.44) !important;
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.21) 0%, rgba(16, 185, 129, 0.115) 52%, rgba(240, 248, 246, 0.135) 100%) !important; }
        html:not([data-theme="light"]) .today-card.today-card--balance:has(.today-value.text-danger):hover {
          border-color: rgba(248, 113, 113, 0.44) !important; }
        html:not([data-theme="light"]) .monthly-item,
        html:not([data-theme="light"]) .smart-insight,
        html:not([data-theme="light"]) .band-card,
        html:not([data-theme="light"]) .emotion-item,
        html:not([data-theme="light"]) .calculator-result,
        html:not([data-theme="light"]) .trade-detail-section,
        html:not([data-theme="light"]) .tf-calc,
        html:not([data-theme="light"]) .tf-more,
        html:not([data-theme="light"]) .conn-block,
        html:not([data-theme="light"]) .settings-acc-item,
        html:not([data-theme="light"]) .acc-type,
        html:not([data-theme="light"]) .ach,
        html:not([data-theme="light"]) .insight-item,
        html:not([data-theme="light"]) .jp-check-item {
          background: rgba(8, 12, 18, 0.38) !important;
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
          border: 1px solid rgba(255, 255, 255, 0.10) !important;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.10), inset 0 -1px 0 rgba(0, 0, 0, 0.28) !important;
        }
        html:not([data-theme="light"]) .recent-row {
          background: rgba(255, 255, 255, 0.045) !important;
          border: 1px solid rgba(255, 255, 255, 0.10) !important;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.10) !important;
        }
        html:not([data-theme="light"]) .recent-row:hover,
        html:not([data-theme="light"]) .recent-row.is-open {
          background: rgba(255, 255, 255, 0.095) !important;
          border-color: rgba(255, 255, 255, 0.22) !important;
        }

        /* LIQUID GLASS SIDEBAR */
        html:not([data-theme="light"]) .sidebar { background: rgba(12,16,24,.46) !important;
          backdrop-filter: blur(26px) saturate(175%); -webkit-backdrop-filter: blur(26px) saturate(175%);
          border-right: 1px solid rgba(255,255,255,.14) !important;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.14), 8px 0 32px rgba(0,0,0,.38); }
        .sidebar .nav-item { backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); border-radius: 12px; }
        .sidebar .nav-item:hover { background: rgba(255,255,255,.08) !important; }
        .sidebar .nav-item.active { background: rgba(255,255,255,.14) !important;
          border: 1px solid rgba(255,255,255,.22);
          box-shadow: inset 0 1px 0 rgba(255,255,255,.20), 0 4px 16px rgba(0,0,0,.28);
          backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }
        .sidebar-footer { background: rgba(10,14,20,.30); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
          border-top: 1px solid rgba(255,255,255,.10); }
        .sidebar select, .sidebar .acc-current, .sync-pill, .live-sync, .account-switcher {
          background: rgba(255,255,255,.07) !important; border: 1px solid rgba(255,255,255,.14) !important;
          backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); border-radius: 12px; }

        /* glass shell: modals, navs */
        html:not([data-theme="light"]) .modal,
        html:not([data-theme="light"]) .acc-modal {
          background: linear-gradient(145deg, rgba(24, 31, 42, 0.88) 0%, rgba(14, 19, 27, 0.84) 55%, rgba(20, 27, 37, 0.87) 100%) !important;
          backdrop-filter: blur(16px) saturate(155%) !important;
          -webkit-backdrop-filter: blur(16px) saturate(155%) !important;
          border: 1px solid rgba(255, 255, 255, 0.18) !important; border-radius: 20px;
          box-shadow: 0 28px 72px rgba(0,0,0,.62), inset 0 1px 0 rgba(255,255,255,.22), inset 0 -1px 0 rgba(0,0,0,.32) !important; }
        html:not([data-theme="light"]) .modal-overlay { background: rgba(4,6,10,.62) !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
        html:not([data-theme="light"]) .toast {
          background: linear-gradient(135deg, rgba(28, 36, 48, 0.80) 0%, rgba(16, 21, 30, 0.74) 100%) !important;
          backdrop-filter: blur(26px) saturate(175%) !important; -webkit-backdrop-filter: blur(26px) saturate(175%) !important;
          border: 1px solid rgba(255, 255, 255, 0.18) !important;
          box-shadow: 0 16px 40px rgba(0,0,0,.50), inset 0 1px 0 rgba(255,255,255,.22) !important; }
        #tvBottomNav { background: rgba(11,14,20,.62) !important; backdrop-filter: blur(24px) saturate(175%); -webkit-backdrop-filter: blur(24px) saturate(175%); border-top: 1px solid rgba(255,255,255,.14) !important; }
        #tvSheet { background: rgba(12,16,24,.76) !important; backdrop-filter: blur(30px) saturate(175%); -webkit-backdrop-filter: blur(30px) saturate(175%); }
        .navbar, .landing-nav { background: rgba(11,14,20,.42) !important; backdrop-filter: blur(22px); -webkit-backdrop-filter: blur(22px); border-bottom: 1px solid rgba(255,255,255,.10); }

        /* liquid buttons */
        .btn { position: relative; overflow: hidden; backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }
        .btn::after { content: ''; position: absolute; top: 0; left: -60%; width: 40%; height: 100%;
          background: linear-gradient(100deg, transparent, rgba(255,255,255,.28), transparent);
          transform: skewX(-18deg); transition: left .55s ease; pointer-events: none; }
        .btn:hover::after { left: 120%; }
        html:not([data-theme="light"]) .btn-secondary,
        html:not([data-theme="light"]) .filter-btn,
        html:not([data-theme="light"]) .month-btn,
        html:not([data-theme="light"]) .tv-cal-btn,
        html:not([data-theme="light"]) .pagination-btn,
        html:not([data-theme="light"]) .table-action-btn,
        html:not([data-theme="light"]) .back-btn,
        html:not([data-theme="light"]) .profile-back,
        html:not([data-theme="light"]) .profile-theme-btn,
        html:not([data-theme="light"]) .jp-toggle-btn,
        html:not([data-theme="light"]) .news-nearest-chip {
          background: linear-gradient(135deg, rgba(255,255,255,.115) 0%, rgba(196,212,232,.048) 100%) !important;
          border: 1px solid rgba(255,255,255,.16) !important;
          color: #F0F4F9 !important;
          backdrop-filter: blur(16px) saturate(165%) !important;
          -webkit-backdrop-filter: blur(16px) saturate(165%) !important;
          box-shadow: 0 4px 14px rgba(0,0,0,.26), inset 0 1px 0 rgba(255,255,255,.22) !important;
        }
        html:not([data-theme="light"]) .btn-secondary:hover,
        html:not([data-theme="light"]) .filter-btn:hover,
        html:not([data-theme="light"]) .month-btn:hover,
        html:not([data-theme="light"]) .tv-cal-btn:hover,
        html:not([data-theme="light"]) .pagination-btn:hover,
        html:not([data-theme="light"]) .table-action-btn:hover,
        html:not([data-theme="light"]) .back-btn:hover,
        html:not([data-theme="light"]) .profile-back:hover,
        html:not([data-theme="light"]) .profile-theme-btn:hover,
        html:not([data-theme="light"]) .jp-toggle-btn:hover,
        html:not([data-theme="light"]) .news-nearest-chip:hover {
          background: linear-gradient(135deg, rgba(255,255,255,.175) 0%, rgba(210,224,240,.085) 100%) !important;
          border-color: rgba(255,255,255,.28) !important;
          color: #FFFFFF !important;
          box-shadow: 0 8px 20px rgba(0,0,0,.34), inset 0 1px 0 rgba(255,255,255,.32) !important;
        }
        html:not([data-theme="light"]) .btn-primary {
          background: linear-gradient(135deg, #F4F7FB 0%, #C8D3E0 100%) !important;
          color: #090C12 !important;
          border: 1px solid rgba(255,255,255,.65) !important;
          box-shadow: 0 8px 24px rgba(0,0,0,.34), inset 0 1px 0 rgba(255,255,255,.92) !important;
        }
        html:not([data-theme="light"]) .filter-btn.active,
        html:not([data-theme="light"]) .month-btn.active,
        html:not([data-theme="light"]) .pagination-btn.active,
        html:not([data-theme="light"]) .news-seg-btn.active {
          background: linear-gradient(135deg, #F3F6FA 0%, #CBD5E1 100%) !important;
          color: #090C12 !important;
          border-color: rgba(255,255,255,.70) !important;
          box-shadow: 0 6px 18px rgba(0,0,0,.32), inset 0 1px 0 rgba(255,255,255,.90) !important;
        }

        /* glass inputs */
        html:not([data-theme="light"]) input:not([type="checkbox"]):not([type="radio"]):not([type="range"]),
        html:not([data-theme="light"]) select,
        html:not([data-theme="light"]) textarea,
        html:not([data-theme="light"]) .form-control {
          background-color: rgba(12, 16, 24, 0.46) !important; border: 1px solid rgba(255, 255, 255, 0.14) !important;
          backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border-radius: 12px;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.10), inset 0 1px 3px rgba(0,0,0,.30) !important; }
        html:not([data-theme="light"]) input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):focus,
        html:not([data-theme="light"]) select:focus,
        html:not([data-theme="light"]) textarea:focus,
        html:not([data-theme="light"]) .form-control:focus {
          background-color: rgba(18, 24, 34, 0.66) !important; border-color: rgba(255, 255, 255, 0.34) !important;
          box-shadow: 0 0 0 3px rgba(217, 228, 242, 0.14), inset 0 1px 0 rgba(255,255,255,.16) !important; }

        /* glass scrollbar */
        ::-webkit-scrollbar { width: 8px; height: 8px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(217,224,231,.20); border-radius: 8px; }
        ::-webkit-scrollbar-thumb:hover { background: rgba(217,224,231,.34); }

        /* phone: keep liquid glass smooth */
        @media (max-width: 768px) {
          html:not([data-theme="light"]) .card,
          html:not([data-theme="light"]) .stat-card,
          html:not([data-theme="light"]) .today-card,
          html:not([data-theme="light"]) .trade-card,
          html:not([data-theme="light"]) .chart-container,
          html:not([data-theme="light"]) .calculator-card,
          html:not([data-theme="light"]) .settings-card,
          html:not([data-theme="light"]) .journal-plan-card,
          html:not([data-theme="light"]) .news-stat-card,
          html:not([data-theme="light"]) .news-day-group,
          html:not([data-theme="light"]) .empty-state { backdrop-filter: blur(18px) saturate(165%) !important; -webkit-backdrop-filter: blur(18px) saturate(165%) !important; }
          .sidebar { backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); }
        }
        @media (prefers-reduced-motion: reduce) {
          body::before { animation: none; }
          .btn::after { display: none; }
        }

        /* Daylight: Smoked Mist Liquid Glass (calm cool-mist canvas + see-through frosted glass, zero eye-strain white glare) */
        html[data-theme="light"] {
          --bg-primary: #BCC8D6;
          --bg-secondary: rgba(214, 224, 236, 0.72);
          --bg-tertiary: rgba(15, 23, 42, 0.06);
          --bg-card: linear-gradient(135deg, rgba(255, 255, 255, 0.34) 0%, rgba(226, 234, 244, 0.18) 52%, rgba(240, 246, 252, 0.28) 100%);
          --bg-glass: rgba(255, 255, 255, 0.26);
          --text-primary: #0B111E;
          --text-secondary: #1E293B;
          --text-tertiary: #334155;
          --border-color: rgba(15, 23, 42, 0.14);
          --border-hover: rgba(15, 23, 42, 0.26);
          --accent-primary: #0F172A;
          --accent-secondary: #1E293B;
          --accent-gradient: linear-gradient(135deg, #1E293B 0%, #0F172A 100%);
          --success: #047857;
          --danger: #B91C1C;
          --warning: #92400E;
          --success-bg: rgba(4, 120, 87, 0.12);
          --danger-bg: rgba(185, 28, 28, 0.10);
          --shadow-md: 0 10px 28px rgba(15, 23, 42, 0.11);
        }
        html[data-theme="light"]:not(.tv-has-bg) body {
          background: #BCC8D6 !important;
          background-image:
            radial-gradient(62% 48% at 16% 6%, rgba(126, 144, 168, 0.32), transparent 65%),
            radial-gradient(52% 45% at 86% 18%, rgba(110, 128, 152, 0.26), transparent 65%),
            radial-gradient(58% 48% at 50% 96%, rgba(138, 154, 176, 0.34), transparent 68%),
            linear-gradient(180deg, #C6D1DE 0%, #AEBCCE 100%) !important;
          color: #0B111E !important;
        }
        html[data-theme="light"]:not(.tv-has-bg)::before {
          background: transparent !important;
          opacity: 0 !important;
        }
        html[data-theme="light"]:not(.tv-has-bg) body::before {
          opacity: 0.48 !important;
          background:
            radial-gradient(38% 34% at 22% 18%, rgba(255, 255, 255, 0.26), transparent 60%),
            radial-gradient(30% 30% at 78% 32%, rgba(100, 118, 142, 0.24), transparent 60%),
            radial-gradient(36% 38% at 50% 84%, rgba(255, 255, 255, 0.20), transparent 60%);
        }
        /* When a custom background is active in light mode: subtle mist scrim for glass depth */
        html[data-theme="light"].tv-has-bg body {
          background: #BCC8D6 !important;
          color: #0B111E !important;
        }
        html[data-theme="light"].tv-has-bg::before {
          background: linear-gradient(180deg, rgba(203, 213, 225, 0.34), rgba(203, 213, 225, 0.14) 55%, rgba(203, 213, 225, 0.36)) !important;
        }
        html[data-theme="light"].tv-has-bg body::before {
          opacity: 0 !important;
        }

        /* Translucent Liquid Glass Frames */
        html[data-theme="light"] .card,
        html[data-theme="light"] .stat-card,
        html[data-theme="light"] .today-card,
        html[data-theme="light"] .trade-card,
        html[data-theme="light"] .chart-container,
        html[data-theme="light"] .calculator-card,
        html[data-theme="light"] .settings-card,
        html[data-theme="light"] .strategy-card,
        html[data-theme="light"] .goal-card,
        html[data-theme="light"] .review-form-card,
        html[data-theme="light"] .review-item,
        html[data-theme="light"] .insights-container,
        html[data-theme="light"] .emotion-stats,
        html[data-theme="light"] .table-container,
        html[data-theme="light"] .tv-cal,
        html[data-theme="light"] .funded-card,
        html[data-theme="light"] .score-card,
        html[data-theme="light"] .coach-card,
        html[data-theme="light"] .onb-card,
        html[data-theme="light"] .quote-card,
        html[data-theme="light"] .plan-card,
        html[data-theme="light"] .plan-card2,
        html[data-theme="light"] .week-card,
        html[data-theme="light"] .profile-card,
        html[data-theme="light"] .edit-card,
        html[data-theme="light"] .pstat,
        html[data-theme="light"] .auth-card,
        html[data-theme="light"] .profile-fallback-card,
        html[data-theme="light"] .badge-grid-wrap,
        html[data-theme="light"] .empty-state,
        html[data-theme="light"] #trades .filters-bar {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.34) 0%, rgba(226, 234, 244, 0.18) 52%, rgba(240, 246, 252, 0.28) 100%) !important;
          backdrop-filter: blur(22px) saturate(160%) !important;
          -webkit-backdrop-filter: blur(22px) saturate(160%) !important;
          border: 1px solid rgba(255, 255, 255, 0.42) !important;
          box-shadow:
            0 10px 28px rgba(15, 23, 42, 0.10),
            inset 0 1px 0 rgba(255, 255, 255, 0.56),
            inset 0 -1px 0 rgba(15, 23, 42, 0.06) !important;
          color: #0B111E;
        }
        html[data-theme="light"] .card:hover,
        html[data-theme="light"] .stat-card:hover,
        html[data-theme="light"] .today-card:hover,
        html[data-theme="light"] .trade-card:hover,
        html[data-theme="light"] .chart-container:hover,
        html[data-theme="light"] .strategy-card:hover,
        html[data-theme="light"] .goal-card:hover,
        html[data-theme="light"] .funded-card:hover,
        html[data-theme="light"] .profile-card:hover,
        html[data-theme="light"] .edit-card:hover,
        html[data-theme="light"] .pstat:hover {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.46) 0%, rgba(232, 239, 248, 0.28) 52%, rgba(244, 248, 253, 0.38) 100%) !important;
          border-color: rgba(255, 255, 255, 0.58) !important;
          box-shadow:
            0 14px 34px rgba(15, 23, 42, 0.14),
            inset 0 1px 0 rgba(255, 255, 255, 0.68),
            inset 0 -1px 0 rgba(15, 23, 42, 0.08) !important;
        }
        html[data-theme="light"] .today-card.today-card--balance {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.78) 0%, rgba(238, 247, 244, 0.62) 55%, rgba(244, 250, 252, 0.72) 100%) !important;
          border: 1px solid rgba(15, 138, 98, 0.28) !important;
          box-shadow:
            0 14px 32px rgba(15, 23, 42, 0.13),
            0 0 0 1px rgba(255, 255, 255, 0.68) inset,
            inset 0 1px 0 rgba(255, 255, 255, 0.94) !important;
        }
        html[data-theme="light"] .today-card.today-card--balance:has(.today-value.text-danger) {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.78) 0%, rgba(252, 240, 242, 0.62) 55%, rgba(250, 244, 246, 0.72) 100%) !important;
          border-color: rgba(220, 38, 38, 0.26) !important;
        }
        html[data-theme="light"] .today-card.today-card--balance:hover {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.86) 0%, rgba(240, 249, 246, 0.72) 55%, rgba(246, 251, 253, 0.82) 100%) !important;
          border-color: rgba(15, 138, 98, 0.40) !important;
          box-shadow:
            0 16px 36px rgba(15, 23, 42, 0.16),
            0 0 0 1px rgba(255, 255, 255, 0.75) inset,
            inset 0 1px 0 rgba(255, 255, 255, 0.98) !important;
        }
        html[data-theme="light"] .today-card.today-card--balance:has(.today-value.text-danger):hover {
          border-color: rgba(220, 38, 38, 0.38) !important;
        }
        html[data-theme="light"] .monthly-item,
        html[data-theme="light"] .smart-insight,
        html[data-theme="light"] .band-card,
        html[data-theme="light"] .emotion-item,
        html[data-theme="light"] .calculator-result,
        html[data-theme="light"] .trade-detail-section,
        html[data-theme="light"] .tf-calc,
        html[data-theme="light"] .tf-more,
        html[data-theme="light"] .conn-block,
        html[data-theme="light"] .settings-acc-item,
        html[data-theme="light"] .acc-type,
        html[data-theme="light"] .ach,
        html[data-theme="light"] .insight-item {
          background: rgba(15, 23, 42, 0.055) !important;
          border: 1px solid rgba(15, 23, 42, 0.13) !important;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45) !important;
        }
        html[data-theme="light"] .conn-cred {
          background: rgba(15, 23, 42, 0.09) !important;
          border: 1px solid rgba(15, 23, 42, 0.17) !important;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.30) !important;
        }
        html[data-theme="light"] .recent-row {
          background: rgba(15, 23, 42, 0.045) !important;
          border: 1px solid rgba(15, 23, 42, 0.11) !important;
          border-radius: 12px !important;
          box-shadow: none !important;
        }
        html[data-theme="light"] .recent-row:hover,
        html[data-theme="light"] .recent-row.is-open {
          background: rgba(255, 255, 255, 0.34) !important;
          border-color: rgba(15, 23, 42, 0.22) !important;
        }
        html[data-theme="light"] .recent-detail { border-top-color: rgba(15, 23, 42, 0.11) !important; }
        html[data-theme="light"] .recent-detail-label,
        html[data-theme="light"] .recent-chevron { color: #475569 !important; }
        html[data-theme="light"] .recent-detail-val,
        html[data-theme="light"] .recent-row.is-open .recent-chevron { color: #0B111E !important; }
        html[data-theme="light"] .recent-detail-note { color: #1E293B !important; }
        html[data-theme="light"] .recent-full-btn {
          background: rgba(255, 255, 255, 0.36) !important;
          border-color: rgba(15, 23, 42, 0.14) !important;
          color: #0B111E !important;
        }
        html[data-theme="light"] .recent-full-btn:hover {
          background: rgba(255, 255, 255, 0.60) !important;
          border-color: rgba(15, 23, 42, 0.24) !important;
          color: #0B111E !important;
        }
        html[data-theme="light"] .recent-detail-chip {
          background: rgba(15, 23, 42, 0.06) !important;
          border-color: rgba(15, 23, 42, 0.13) !important;
          color: #1E293B !important;
        }

        /* Liquid Glass Headers & Empty states over custom background */
        html[data-theme="light"].tv-has-bg .dash-header,
        html[data-theme="light"].tv-has-bg .section-header {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.66) 0%, rgba(235, 241, 248, 0.44) 100%);
          backdrop-filter: blur(20px) saturate(155%);
          -webkit-backdrop-filter: blur(20px) saturate(155%);
          border: 1px solid rgba(15, 23, 42, 0.14);
          border-radius: 20px;
          padding: 1.25rem 1.5rem;
          box-shadow:
            0 10px 26px rgba(15, 23, 42, 0.09),
            inset 0 1px 0 rgba(255, 255, 255, 0.70);
        }
        html[data-theme="light"] #statsGrid .empty-state,
        html[data-theme="light"] #journalGrid .empty-state {
          border-radius: 20px;
        }

        /* High-contrast Light Mode Typography */
        html[data-theme="light"] .dash-header h1,
        html[data-theme="light"] #greetingTitle,
        html[data-theme="light"] .section-header h1 {
          background: none !important;
          -webkit-background-clip: border-box !important;
          -webkit-text-fill-color: #0B111E !important;
          color: #0B111E !important;
          text-shadow: none !important;
        }
        html[data-theme="light"] .dash-subtitle,
        html[data-theme="light"] .empty-state p {
          color: #1E293B !important;
          text-shadow: none !important;
        }
        html[data-theme="light"] .stat-card,
        html[data-theme="light"] .today-card,
        html[data-theme="light"] .chart-container,
        html[data-theme="light"] .onb-card,
        html[data-theme="light"] .quote-card,
        html[data-theme="light"] .score-card,
        html[data-theme="light"] .week-card,
        html[data-theme="light"] .settings-card {
          text-shadow: none !important;
        }
        html[data-theme="light"] .today-label,
        html[data-theme="light"] .stat-label,
        html[data-theme="light"] .m-label,
        html[data-theme="light"] .today-sub,
        html[data-theme="light"] .stat-sub,
        html[data-theme="light"] .recent-meta,
        html[data-theme="light"] .band-label,
        html[data-theme="light"] .band-sub,
        html[data-theme="light"] .sbar small,
        html[data-theme="light"] .score-gauge .num span,
        html[data-theme="light"] .score-right p,
        html[data-theme="light"] .week-card small,
        html[data-theme="light"] .week-card span,
        html[data-theme="light"] .pstat-label,
        html[data-theme="light"] .prof-meta {
          color: #1E293B !important;
        }
        html[data-theme="light"] .today-value,
        html[data-theme="light"] .stat-value,
        html[data-theme="light"] .m-value,
        html[data-theme="light"] .recent-symbol,
        html[data-theme="light"] .month-label,
        html[data-theme="light"] .band-value,
        html[data-theme="light"] .empty-state h3,
        html[data-theme="light"] .chart-container h3,
        html[data-theme="light"] .chart-header h2,
        html[data-theme="light"] .trade-symbol,
        html[data-theme="light"] .trade-info-value,
        html[data-theme="light"] .strategy-name,
        html[data-theme="light"] .goal-title,
        html[data-theme="light"] .strategy-stat-value,
        html[data-theme="light"] .insights-container h3,
        html[data-theme="light"] .emotion-stats h3,
        html[data-theme="light"] .emotion-name,
        html[data-theme="light"] .calculator-card h3,
        html[data-theme="light"] .result-value,
        html[data-theme="light"] .settings-card h3,
        html[data-theme="light"] .trade-detail-grid strong,
        html[data-theme="light"] .review-form-card h3,
        html[data-theme="light"] .review-item h4,
        html[data-theme="light"] .tv-cal-title,
        html[data-theme="light"] .tv-cal-cell:not(.win):not(.loss) .tv-cal-pl,
        html[data-theme="light"] .funded-firm,
        html[data-theme="light"] .score-right h4,
        html[data-theme="light"] .coach-head strong,
        html[data-theme="light"] .week-card h4,
        html[data-theme="light"] .plan-card h4,
        html[data-theme="light"] .onb-head strong,
        html[data-theme="light"] .quote-card b,
        html[data-theme="light"] .profile-card h2,
        html[data-theme="light"] .pstat-value,
        html[data-theme="light"] .edit-card h3,
        html[data-theme="light"] .form-group label {
          color: #0B111E !important;
        }
        html[data-theme="light"] .text-success,
        html[data-theme="light"] .today-value.text-success,
        html[data-theme="light"] .stat-value.text-success,
        html[data-theme="light"] .m-value.text-success,
        html[data-theme="light"] .f-value.text-success,
        html[data-theme="light"] .pstat-value.text-success {
          color: #047857 !important;
        }
        html[data-theme="light"] .text-danger,
        html[data-theme="light"] .today-value.text-danger,
        html[data-theme="light"] .stat-value.text-danger,
        html[data-theme="light"] .m-value.text-danger,
        html[data-theme="light"] .f-value.text-danger,
        html[data-theme="light"] .pstat-value.text-danger {
          color: #B91C1C !important;
        }
        html[data-theme="light"] .trade-info-label,
        html[data-theme="light"] .trade-date,
        html[data-theme="light"] .strategy-stat-label,
        html[data-theme="light"] .result-label,
        html[data-theme="light"] .progress-text,
        html[data-theme="light"] .goal-meta,
        html[data-theme="light"] .trade-detail-section h4,
        html[data-theme="light"] .about-info p,
        html[data-theme="light"] .insight-text,
        html[data-theme="light"] .trade-detail-grid div,
        html[data-theme="light"] .trades-table th,
        html[data-theme="light"] .broker-note,
        html[data-theme="light"] .tv-studio-note,
        html[data-theme="light"] .prof-email,
        html[data-theme="light"] .prof-regional,
        html[data-theme="light"] .edit-sub {
          color: #334155 !important;
        }
        html[data-theme="light"] .trades-table thead {
          background: rgba(15, 23, 42, 0.055) !important;
        }
        html[data-theme="light"] .trades-table th {
          border-bottom-color: rgba(15, 23, 42, 0.13) !important;
          color: #1E293B !important;
        }
        html[data-theme="light"] .trades-table td {
          color: #0B111E !important;
          border-bottom-color: rgba(15, 23, 42, 0.09) !important;
        }
        html[data-theme="light"] .trades-table tbody tr:hover {
          background: rgba(15, 23, 42, 0.05) !important;
        }
        html[data-theme="light"] .tv-cal-dow {
          background: rgba(15, 23, 42, 0.06) !important;
          color: #1E293B !important;
        }
        html[data-theme="light"] .tv-cal-cell:not(.win):not(.loss):not(.empty) {
          background: rgba(255, 255, 255, 0.24) !important;
          border-color: rgba(15, 23, 42, 0.12) !important;
        }
        html[data-theme="light"] .tv-cal-cell:not(.win):not(.loss) .tv-cal-day,
        html[data-theme="light"] .tv-cal-cell:not(.win):not(.loss) .tv-cal-n {
          color: #1E293B !important;
        }
        html[data-theme="light"] .tv-cal-cell.win *,
        html[data-theme="light"] .tv-cal-cell.loss * {
          color: #FFFFFF !important;
          text-shadow: none !important;
        }
        html[data-theme="light"] .onb-step.done {
          color: #047857 !important;
        }
        html[data-theme="light"] .progress-bar,
        html[data-theme="light"] .f-bar,
        html[data-theme="light"] .sbar .track {
          background: rgba(15, 23, 42, 0.12) !important;
        }

        /* Light Modals, Drawers & Translucent Frosted Controls */
        html[data-theme="light"] .modal {
          background: linear-gradient(145deg, rgba(232, 238, 246, 0.84) 0%, rgba(214, 224, 236, 0.78) 55%, rgba(224, 232, 242, 0.82) 100%) !important;
          backdrop-filter: blur(16px) saturate(155%) !important;
          -webkit-backdrop-filter: blur(16px) saturate(155%) !important;
          border: 1px solid rgba(255, 255, 255, 0.58) !important;
          box-shadow: 0 24px 60px rgba(15, 23, 42, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.75) !important;
          color: #0B111E !important;
        }
        html[data-theme="light"] .modal-overlay {
          background: rgba(15, 23, 42, 0.28) !important;
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
        }
        html[data-theme="light"] .toast {
          background: rgba(224, 232, 242, 0.76) !important;
          backdrop-filter: blur(24px) saturate(165%) !important;
          -webkit-backdrop-filter: blur(24px) saturate(165%) !important;
          color: #0B111E !important;
          border: 1px solid rgba(255, 255, 255, 0.55) !important;
          box-shadow: 0 12px 30px rgba(15, 23, 42, 0.16) !important;
        }
        html[data-theme="light"] .sidebar,
        html[data-theme="light"] #tvBottomNav,
        html[data-theme="light"] #tvSheet {
          background: rgba(208, 218, 230, 0.72) !important;
          backdrop-filter: blur(26px) saturate(165%) !important;
          -webkit-backdrop-filter: blur(26px) saturate(165%) !important;
          border-color: rgba(15, 23, 42, 0.15) !important;
        }
        html[data-theme="light"] .btn-secondary,
        html[data-theme="light"] .filter-btn,
        html[data-theme="light"] .month-btn,
        html[data-theme="light"] .tv-cal-btn,
        html[data-theme="light"] .pagination-btn,
        html[data-theme="light"] .table-action-btn,
        html[data-theme="light"] .back-btn,
        html[data-theme="light"] .profile-back,
        html[data-theme="light"] .profile-theme-btn {
          background: rgba(255, 255, 255, 0.34) !important;
          backdrop-filter: blur(14px) saturate(155%) !important;
          -webkit-backdrop-filter: blur(14px) saturate(155%) !important;
          color: #0B111E !important;
          border: 1px solid rgba(15, 23, 42, 0.15) !important;
          box-shadow: 0 3px 10px rgba(15, 23, 42, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.56) !important;
        }
        html[data-theme="light"] .btn-secondary:hover,
        html[data-theme="light"] .filter-btn:hover,
        html[data-theme="light"] .month-btn:hover,
        html[data-theme="light"] .tv-cal-btn:hover,
        html[data-theme="light"] .pagination-btn:hover,
        html[data-theme="light"] .table-action-btn:hover,
        html[data-theme="light"] .back-btn:hover,
        html[data-theme="light"] .profile-back:hover,
        html[data-theme="light"] .profile-theme-btn:hover {
          background: rgba(255, 255, 255, 0.54) !important;
          color: #0B111E !important;
          border-color: rgba(15, 23, 42, 0.26) !important;
        }
        html[data-theme="light"] .filter-btn.active,
        html[data-theme="light"] .month-btn.active,
        html[data-theme="light"] .pagination-btn.active {
          background: #0F172A !important;
          color: #FFFFFF !important;
          border-color: #0F172A !important;
          box-shadow: 0 4px 14px rgba(15, 23, 42, 0.18) !important;
        }
        html[data-theme="light"] .btn-primary,
        html[data-theme="light"] .btn-primary:hover {
          background: linear-gradient(135deg, #1E293B 0%, #0F172A 100%) !important;
          color: #FFFFFF !important;
          box-shadow: 0 6px 18px rgba(15, 23, 42, 0.18) !important;
        }
        html[data-theme="light"] .btn-text {
          color: #1E293B !important;
        }
        html[data-theme="light"] .btn-text:hover {
          color: #0B111E !important;
        }
        /* Keep Landing Page hero & pricing cards in their intended dark-hero contrast */
        html[data-theme="light"] .landing-section .plan-card2 {
          background: rgba(217, 224, 231, 0.035) !important;
          border: 1px solid rgba(217, 224, 231, 0.09) !important;
          box-shadow: 0 10px 34px rgba(0, 0, 0, .30), inset 0 1px 0 rgba(255, 255, 255, .09) !important;
          color: #D9E0E7 !important;
        }
        html[data-theme="light"] .landing-section .btn-primary,
        html[data-theme="light"] .landing-section .btn-primary:hover {
          background: #FFFFFF !important;
          color: #0A0A0A !important;
        }
        html[data-theme="light"] .landing-section .btn-secondary {
          background: rgba(255, 255, 255, 0.05) !important;
          color: #FFFFFF !important;
          border-color: rgba(255, 255, 255, 0.12) !important;
        }
        html[data-theme="light"] input,
        html[data-theme="light"] select,
        html[data-theme="light"] textarea,
        html[data-theme="light"] .form-control,
        html[data-theme="light"] .search-input,
        html[data-theme="light"] .filter-select,
        html[data-theme="light"] #trades .filters-bar input[type="text"],
        html[data-theme="light"] #trades .filters-bar select,
        html[data-theme="light"] #trades .filters-bar input[type="date"] {
          background-color: rgba(255, 255, 255, 0.48) !important;
          backdrop-filter: blur(10px) saturate(140%) !important;
          -webkit-backdrop-filter: blur(10px) saturate(140%) !important;
          color: #0B111E !important;
          border: 1px solid rgba(15, 23, 42, 0.16) !important;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65) !important;
        }
        html[data-theme="light"] input:focus,
        html[data-theme="light"] select:focus,
        html[data-theme="light"] textarea:focus,
        html[data-theme="light"] .form-control:focus,
        html[data-theme="light"] .search-input:focus {
          background-color: rgba(255, 255, 255, 0.78) !important;
          border-color: rgba(15, 23, 42, 0.36) !important;
          box-shadow: 0 0 0 3px rgba(15, 23, 42, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.80) !important;
        }
        html[data-theme="light"] input::placeholder,
        html[data-theme="light"] textarea::placeholder,
        html[data-theme="light"] .search-input::placeholder {
          color: #334155 !important;
        }
    `;
    document.head.appendChild(gl);

    // ---- 3. Overrides + Daylight base ----
    var ov = document.createElement('style');
    ov.dataset.tvPalette = '1';
    ov.textContent = [
        '.btn-primary, .btn-primary:hover { color: #0B0D10 !important; }',
        '::selection { background: rgba(217,224,231,.25); color: #0B0D10; }',
        'html[data-theme="light"] .btn-primary, html[data-theme="light"] .btn-primary:hover { color: #FFFFFF !important; }',
        'html[data-theme="light"] .landing-section .btn-primary, html[data-theme="light"] .landing-section .btn-primary:hover { color: #0A0A0A !important; }',
        'html[data-theme="light"] ::selection { background: rgba(15,23,42,.20); color: #0B111E; }'
    ].join('\n');
    document.head.appendChild(ov);

    // ---- 4. Color mapping -> Moonstone ----
    var PAIRS = [
        [/rgba\(\s*99\s*,\s*102\s*,\s*241/gi, 'rgba(217, 224, 231'],
        [/rgba\(\s*139\s*,\s*92\s*,\s*246/gi, 'rgba(107, 115, 125'],
        [/rgba\(\s*95\s*,\s*180\s*,\s*196/gi, 'rgba(217, 224, 231'],
        [/rgba\(\s*74\s*,\s*159\s*,\s*176/gi, 'rgba(107, 115, 125'],
        [/rgba\(\s*124\s*,\s*127\s*,\s*242/gi, 'rgba(217, 224, 231'],
        [/rgba\(\s*17\s*,\s*33\s*,\s*45/gi, 'rgba(21, 24, 28'],
        [/rgba\(\s*37\s*,\s*55\s*,\s*69/gi, 'rgba(34, 38, 43'],
        [/#7c7ff2/gi, '#D9E0E7'], [/#6366f1/gi, '#D9E0E7'],
        [/#8b5cf6/gi, '#AEB6BF'], [/#9aa0f5/gi, '#C3CBD4'],
        [/#6f74e8/gi, '#99A1AA'], [/#a78bfa/gi, '#C3CBD4'],
        [/#5f64d6/gi, '#848C95'], [/#5FB4C4/gi, '#D9E0E7'],
        [/#4A9FB0/gi, '#AEB6BF'], [/#7FC8D4/gi, '#C3CBD4'],
        [/#3A8A9A/gi, '#848C95'], [/#6BA4C4/gi, '#99A1AA'],
        [/#8BB8C8/gi, '#C3CBD4'],
        [/#06141B/gi, '#0B0D10'], [/#11212D/gi, '#15181C'],
        [/#253745/gi, '#22262B'], [/#4A5C6A/gi, '#6B737D'],
        [/#5A6E7E/gi, '#6B737D'], [/#6B7A84/gi, '#6B737D'],
        [/#9BA8AB/gi, '#A6AEB6'], [/#CCD0CF/gi, '#D9E0E7']
    ];
    var QUICK_RE = /rgba\s*\(\s*(?:99|139|95|74|124|17|37)\s*,|#(?:7c7ff2|6366f1|8b5cf6|9aa0f5|6f74e8|a78bfa|5f64d6|5fb4c4|4a9fb0|7fc8d4|3a8a9a|6ba4c4|8bb8c8|06141b|11212d|253745|4a5c6a|5a6e7e|6b7a84|9ba8ab|ccd0cf)/i;
    function fix(s) {
        if (!s || !QUICK_RE.test(s)) return s;
        return PAIRS.reduce(function (out, p) { return out.replace(p[0], p[1]); }, s);
    }
    function walk(rules) {
        for (var i = 0; i < rules.length; i++) {
            var r = rules[i];
            if (r.style && r.style.cssText) {
                var nt = fix(r.style.cssText);
                if (nt !== r.style.cssText) { try { r.style.cssText = nt; } catch (e) {} }
            }
            if (r.cssRules && r.cssRules.length) { try { walk(r.cssRules); } catch (e) {} }
        }
    }
    function patchSheet(sh) {
        if (!sh || sh.__tvPatched) return;
        if (sh.ownerNode && sh.ownerNode.dataset && sh.ownerNode.dataset.tvPalette) { sh.__tvPatched = true; return; }
        try { walk(sh.cssRules); sh.__tvPatched = true; } catch (e) {}
    }
    function patchAll() { for (var i = 0; i < document.styleSheets.length; i++) patchSheet(document.styleSheets[i]); }
    function patchInline() {
        document.querySelectorAll('[style]').forEach(function (el) {
            var cur = el.getAttribute('style'); var nt = fix(cur);
            if (nt !== cur) el.setAttribute('style', nt);
        });
        document.querySelectorAll('stop').forEach(function (s) {
            var v = s.getAttribute('stop-color');
            if (v) { var nt = fix(v); if (nt !== v) s.setAttribute('stop-color', nt); }
        });
    }
    function run() { patchAll(); patchInline(); }
    var ranAfterLoader = false;
    function scheduleAfterLoader() {
        if (ranAfterLoader) return;
        ranAfterLoader = true;
        setTimeout(run, 60);
    }
    if (document.body && document.body.classList.contains('tv-loaded')) {
        setTimeout(scheduleAfterLoader, 100);
    } else {
        window.addEventListener('tv-loader-done', scheduleAfterLoader, { once: true });
        setTimeout(function () {
            var ls = document.getElementById('loading-screen');
            if (!ls || ls.style.display === 'none' || document.body.classList.contains('tv-loaded')) scheduleAfterLoader();
        }, 2500);
    }
    new MutationObserver(function (muts) {
        muts.forEach(function (m) {
            m.addedNodes.forEach(function (n) {
                if (n.tagName === 'STYLE' && !(n.dataset && n.dataset.tvPalette)) setTimeout(function () {
                    for (var i = 0; i < document.styleSheets.length; i++)
                        if (document.styleSheets[i].ownerNode === n) patchSheet(document.styleSheets[i]);
                }, 50);
            });
        });
    }).observe(document.head, { childList: true });

    // ---- 5. Chart defaults ----
    if (window.Chart) {
        var isLightInit = document.documentElement.getAttribute('data-theme') === 'light';
        Chart.defaults.color = isLightInit ? '#0B111E' : '#A6AEB6';
        Chart.defaults.borderColor = isLightInit ? 'rgba(15,23,42,0.16)' : 'rgba(107,115,125,0.25)';
    }
})();
