// ============ TradeVault Moonstone + Liquid Glass + Cloud Backdrop v7 ============
(function () {
    if (window.__tvPaletteLoaded) return;   // never run twice
    window.__tvPaletteLoaded = 1;

    // ---- 0. Load plans + upgrade + mobile packs (journal app only) ----
    if (document.getElementById('mainContent')) {
        ['js/plans.js?v=2', 'js/upgrade.js?v=2', 'js/mobile.js', 'js/loader.js'].forEach(function (src) {
            var s = document.createElement('script'); s.src = src; s.async = false; document.head.appendChild(s);
        });
    }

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
        html:not([data-theme="light"]) { color-scheme: dark; }
        body { background: #0B0D10 !important; }
        select option, select optgroup { background-color: #15181C; color: #E6ECF2; }
        html[data-theme="light"] select option, html[data-theme="light"] select optgroup { background-color: #F8FAFC; color: #0B111E; }
        body::after { content: ''; position: fixed; inset: 0; z-index: -3; pointer-events: none;
          background: url('Images/bg-clouds.jpg') center / cover no-repeat; }
        /* readability veil between clouds and glass */
        html::before { content: ''; position: fixed; inset: 0; z-index: -2; pointer-events: none;
          background: linear-gradient(180deg, rgba(8,11,15,.62), rgba(8,11,15,.74) 55%, rgba(8,11,15,.84)); }
        /* ambient orbs drifting above the veil */
        body::before { content: ''; position: fixed; inset: -25%; z-index: -1; pointer-events: none;
          background:
            radial-gradient(38% 34% at 22% 18%, rgba(217,224,231,.11), transparent 60%),
            radial-gradient(30% 30% at 78% 32%, rgba(107,115,125,.14), transparent 60%),
            radial-gradient(36% 38% at 50% 84%, rgba(217,224,231,.08), transparent 60%);
          filter: blur(40px);
          animation: tvDrift 26s ease-in-out infinite alternate; }
        @keyframes tvDrift {
          0%   { transform: translate3d(-2%, -1%, 0) scale(1); }
          50%  { transform: translate3d(2%, 2%, 0) scale(1.07); }
          100% { transform: translate3d(-1%, 2%, 0) scale(1.02); } }
        @keyframes tvFadeUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
        .section { animation: tvFadeUp .45s cubic-bezier(.22,1,.36,1); }

        /* see-through glass surfaces */
        .card, .stat-card, .today-card, .trade-card, .chart-container, .calculator-card,
        .monthly-item, .recent-row, .smart-insight, .plan-card2, .review-card, .goal-card, .strategy-card {
          background: rgba(217, 224, 231, 0.035) !important;
          backdrop-filter: blur(20px) saturate(150%);
          -webkit-backdrop-filter: blur(20px) saturate(150%);
          border: 1px solid rgba(217, 224, 231, 0.09) !important;
          box-shadow: 0 10px 34px rgba(0,0,0,.30), inset 0 1px 0 rgba(255,255,255,.09), inset 0 0 0 1px rgba(255,255,255,.02);
          border-radius: 18px;
          transition: transform .35s cubic-bezier(.22,1,.36,1), border-color .35s ease, box-shadow .35s ease, background .35s ease; }
        .card:hover, .stat-card:hover, .today-card:hover, .trade-card:hover, .chart-container:hover {
          transform: translateY(-3px);
          border-color: rgba(217,224,231,.20) !important;
          background: rgba(217,224,231,.06) !important;
          box-shadow: 0 16px 44px rgba(0,0,0,.38), inset 0 1px 0 rgba(255,255,255,.12); }

        /* LIQUID GLASS SIDEBAR */
        .sidebar { background: rgba(10,14,18,.30) !important;
          backdrop-filter: blur(26px) saturate(160%); -webkit-backdrop-filter: blur(26px) saturate(160%);
          border-right: 1px solid rgba(217,224,231,.10) !important;
          box-shadow: inset 0 1px 0 rgba(255,255,255,.06), 8px 0 32px rgba(0,0,0,.28); }
        .sidebar .nav-item { backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); border-radius: 12px; }
        .sidebar .nav-item:hover { background: rgba(217,224,231,.07) !important; }
        .sidebar .nav-item.active { background: rgba(217,224,231,.12) !important;
          border: 1px solid rgba(217,224,231,.18);
          box-shadow: inset 0 1px 0 rgba(255,255,255,.10), 0 4px 16px rgba(0,0,0,.25);
          backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }
        .sidebar-footer { background: rgba(10,14,18,.25); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
          border-top: 1px solid rgba(217,224,231,.08); }
        .sidebar select, .sidebar .acc-current, .sync-pill, .live-sync, .account-switcher {
          background: rgba(217,224,231,.06) !important; border: 1px solid rgba(217,224,231,.12) !important;
          backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); border-radius: 12px; }

        /* glass shell: modals, navs */
        .modal { background: rgba(15,18,22,.60) !important; backdrop-filter: blur(30px) saturate(150%); -webkit-backdrop-filter: blur(30px) saturate(150%);
          border: 1px solid rgba(217,224,231,.12) !important; border-radius: 20px;
          box-shadow: 0 40px 100px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.10); }
        .modal-overlay { background: rgba(6,8,10,.45) !important; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
        #tvBottomNav { background: rgba(11,13,16,.50) !important; backdrop-filter: blur(22px) saturate(160%); -webkit-backdrop-filter: blur(22px) saturate(160%); border-top: 1px solid rgba(217,224,231,.09) !important; }
        #tvSheet { background: rgba(11,13,16,.66) !important; backdrop-filter: blur(28px) saturate(160%); -webkit-backdrop-filter: blur(28px) saturate(160%); }
        .navbar, .landing-nav { background: rgba(11,13,16,.35) !important; backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); border-bottom: 1px solid rgba(217,224,231,.07); }

        /* liquid buttons */
        .btn { position: relative; overflow: hidden; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
        .btn::after { content: ''; position: absolute; top: 0; left: -60%; width: 40%; height: 100%;
          background: linear-gradient(100deg, transparent, rgba(255,255,255,.28), transparent);
          transform: skewX(-18deg); transition: left .55s ease; pointer-events: none; }
        .btn:hover::after { left: 120%; }
        .btn-secondary { background: rgba(217,224,231,.06) !important; border: 1px solid rgba(217,224,231,.12) !important; }
        .btn-primary { box-shadow: 0 6px 22px rgba(217,224,231,.20), inset 0 1px 0 rgba(255,255,255,.40); }
        .filter-btn, .month-btn { background: rgba(217,224,231,.04) !important; border: 1px solid rgba(217,224,231,.09) !important; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
        .filter-btn.active, .month-btn.active { background: rgba(217,224,231,.12) !important; border-color: rgba(217,224,231,.24) !important; box-shadow: inset 0 1px 0 rgba(255,255,255,.12); }

        /* glass inputs */
        input, select, textarea, .form-control {
          background-color: rgba(217,224,231,.04) !important; border: 1px solid rgba(217,224,231,.10) !important;
          backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); border-radius: 12px; }
        input:focus, select:focus, textarea:focus, .form-control:focus {
          background-color: rgba(217,224,231,.08) !important; border-color: rgba(217,224,231,.28) !important;
          box-shadow: 0 0 0 3px rgba(217,224,231,.12), inset 0 1px 0 rgba(255,255,255,.06); }

        /* glass scrollbar */
        ::-webkit-scrollbar { width: 8px; height: 8px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(217,224,231,.16); border-radius: 8px; }
        ::-webkit-scrollbar-thumb:hover { background: rgba(217,224,231,.28); }

        /* phone: keep it smooth */
        @media (max-width: 768px) {
          .card, .stat-card, .today-card, .trade-card, .chart-container, .calculator-card,
          .monthly-item, .recent-row, .smart-insight, .plan-card2 { backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }
          .sidebar { backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); }
        }
        @media (prefers-reduced-motion: reduce) {
          body::before { animation: none; }
          .btn::after { display: none; }
        }

        /* Daylight: liquid white glass frames with clear background visibility */
        html[data-theme="light"] {
          --bg-primary: #E8EEF5;
          --bg-secondary: rgba(255, 255, 255, 0.55);
          --bg-tertiary: rgba(255, 255, 255, 0.36);
          --bg-card: linear-gradient(135deg, rgba(255, 255, 255, 0.50) 0%, rgba(255, 255, 255, 0.28) 55%, rgba(255, 255, 255, 0.40) 100%);
          --bg-glass: rgba(255, 255, 255, 0.34);
          --text-primary: #0B111E;
          --text-secondary: #1E293B;
          --text-tertiary: #334155;
          --border-color: rgba(255, 255, 255, 0.62);
          --border-hover: rgba(255, 255, 255, 0.85);
          --accent-primary: #0F172A;
          --accent-secondary: #1E293B;
          --accent-gradient: linear-gradient(135deg, #1E293B 0%, #0F172A 100%);
          --success: #047857;
          --danger: #B91C1C;
          --warning: #B45309;
          --success-bg: rgba(4, 120, 87, 0.12);
          --danger-bg: rgba(185, 28, 28, 0.10);
          --shadow-md: 0 10px 32px rgba(15, 23, 42, 0.10);
        }
        html[data-theme="light"]:not(.tv-has-bg) body {
          background: #E8EEF5 !important;
          background-image:
            radial-gradient(62% 48% at 14% 4%, rgba(191, 219, 254, 0.62), transparent 65%),
            radial-gradient(52% 45% at 88% 14%, rgba(203, 213, 225, 0.65), transparent 65%),
            radial-gradient(58% 48% at 50% 96%, rgba(226, 232, 240, 0.72), transparent 68%),
            linear-gradient(180deg, #F1F5F9 0%, #DFE7F0 100%) !important;
          color: #0B111E !important;
        }
        html[data-theme="light"]:not(.tv-has-bg)::before {
          background: transparent !important;
          opacity: 0 !important;
        }
        html[data-theme="light"]:not(.tv-has-bg) body::before {
          opacity: 0.45 !important;
          background:
            radial-gradient(38% 34% at 22% 18%, rgba(255,255,255,.85), transparent 60%),
            radial-gradient(30% 30% at 78% 32%, rgba(148,163,184,.25), transparent 60%),
            radial-gradient(36% 38% at 50% 84%, rgba(191,219,254,.30), transparent 60%);
        }
        /* When a custom background is active in light mode: let the image show sharply with no milky sheet */
        html[data-theme="light"].tv-has-bg body {
          background: #E8EEF5 !important;
          color: #0B111E !important;
        }
        html[data-theme="light"].tv-has-bg::before {
          background: linear-gradient(180deg, rgba(255,255,255,.06), rgba(255,255,255,.01) 55%, rgba(255,255,255,.08)) !important;
        }
        html[data-theme="light"].tv-has-bg body::before {
          opacity: 0 !important;
        }

        /* Translucent Liquid White Glass Frames (matching dark liquid glass feel) */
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
        html[data-theme="light"] #trades .filters-bar {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.50) 0%, rgba(255, 255, 255, 0.26) 52%, rgba(255, 255, 255, 0.40) 100%) !important;
          backdrop-filter: blur(18px) saturate(165%) !important;
          -webkit-backdrop-filter: blur(18px) saturate(165%) !important;
          border: 1px solid rgba(255, 255, 255, 0.64) !important;
          box-shadow:
            0 12px 34px rgba(15, 23, 42, 0.12),
            0 0 0 0.5px rgba(15, 23, 42, 0.06),
            inset 0 1px 0 rgba(255, 255, 255, 0.94),
            inset 0 -1px 0 rgba(255, 255, 255, 0.28),
            inset 0 0 22px rgba(255, 255, 255, 0.16) !important;
          color: #0B111E;
        }
        html[data-theme="light"] .card:hover,
        html[data-theme="light"] .stat-card:hover,
        html[data-theme="light"] .today-card:hover,
        html[data-theme="light"] .trade-card:hover,
        html[data-theme="light"] .chart-container:hover,
        html[data-theme="light"] .strategy-card:hover,
        html[data-theme="light"] .goal-card:hover,
        html[data-theme="light"] .funded-card:hover {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.60) 0%, rgba(255, 255, 255, 0.34) 52%, rgba(255, 255, 255, 0.48) 100%) !important;
          border-color: rgba(255, 255, 255, 0.84) !important;
          box-shadow:
            0 16px 40px rgba(15, 23, 42, 0.15),
            0 0 0 0.5px rgba(15, 23, 42, 0.08),
            inset 0 1px 0 #FFFFFF,
            inset 0 -1px 0 rgba(255, 255, 255, 0.35),
            inset 0 0 26px rgba(255, 255, 255, 0.22) !important;
        }
        html[data-theme="light"] .monthly-item,
        html[data-theme="light"] .smart-insight,
        html[data-theme="light"] .band-card,
        html[data-theme="light"] .emotion-item,
        html[data-theme="light"] .calculator-result,
        html[data-theme="light"] .trade-detail-section,
        html[data-theme="light"] .tf-calc,
        html[data-theme="light"] .conn-block,
        html[data-theme="light"] .conn-cred {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.30) 0%, rgba(255, 255, 255, 0.15) 100%) !important;
          border: 1px solid rgba(255, 255, 255, 0.52) !important;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.78), 0 2px 10px rgba(15, 23, 42, 0.05) !important;
        }
        html[data-theme="light"] .recent-row {
          background: transparent !important;
          border: none !important;
          border-bottom: 1px solid rgba(15, 23, 42, 0.12) !important;
          border-radius: 8px !important;
          box-shadow: none !important;
        }
        html[data-theme="light"] .recent-row:hover {
          background: rgba(255, 255, 255, 0.28) !important;
        }

        /* Liquid Glass Headers & Empty states over custom background */
        html[data-theme="light"].tv-has-bg .dash-header,
        html[data-theme="light"].tv-has-bg .section-header {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.48) 0%, rgba(255, 255, 255, 0.26) 100%);
          backdrop-filter: blur(20px) saturate(165%);
          -webkit-backdrop-filter: blur(20px) saturate(165%);
          border: 1px solid rgba(255, 255, 255, 0.65);
          border-radius: 20px;
          padding: 1.25rem 1.5rem;
          box-shadow:
            0 12px 32px rgba(15, 23, 42, 0.11),
            0 0 0 0.5px rgba(15, 23, 42, 0.06),
            inset 0 1px 0 rgba(255, 255, 255, 0.92),
            inset 0 -1px 0 rgba(255, 255, 255, 0.24);
        }
        html[data-theme="light"] #statsGrid .empty-state,
        html[data-theme="light"] #journalGrid .empty-state {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.48) 0%, rgba(255, 255, 255, 0.26) 100%);
          backdrop-filter: blur(20px) saturate(165%);
          -webkit-backdrop-filter: blur(20px) saturate(165%);
          border: 1px solid rgba(255, 255, 255, 0.64);
          border-radius: 20px;
          box-shadow:
            0 12px 32px rgba(15, 23, 42, 0.11),
            inset 0 1px 0 rgba(255, 255, 255, 0.92);
        }

        /* High-contrast Light Mode Typography with crisp glass legibility */
        html[data-theme="light"] .dash-header h1,
        html[data-theme="light"] #greetingTitle,
        html[data-theme="light"] .section-header h1 {
          background: none !important;
          -webkit-background-clip: border-box !important;
          -webkit-text-fill-color: #0B111E !important;
          color: #0B111E !important;
          text-shadow: 0 1px 0 rgba(255, 255, 255, 0.45);
        }
        html[data-theme="light"] .dash-subtitle,
        html[data-theme="light"] .empty-state p {
          color: #1E293B !important;
          text-shadow: 0 1px 0 rgba(255, 255, 255, 0.35);
        }
        html[data-theme="light"] .stat-card,
        html[data-theme="light"] .today-card,
        html[data-theme="light"] .chart-container,
        html[data-theme="light"] .onb-card,
        html[data-theme="light"] .quote-card,
        html[data-theme="light"] .score-card,
        html[data-theme="light"] .week-card,
        html[data-theme="light"] .settings-card {
          text-shadow: 0 1px 0 rgba(255, 255, 255, 0.32);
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
        html[data-theme="light"] .week-card span {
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
        html[data-theme="light"] .tv-studio-note {
          color: #334155 !important;
        }
        html[data-theme="light"] .trades-table thead {
          background: rgba(255, 255, 255, 0.24) !important;
        }
        html[data-theme="light"] .trades-table th {
          border-bottom-color: rgba(15, 23, 42, 0.12) !important;
        }
        html[data-theme="light"] .trades-table td:not(.text-success):not(.text-danger) {
          color: #0F172A !important;
        }
        html[data-theme="light"] .trades-table td {
          border-bottom-color: rgba(15, 23, 42, 0.10) !important;
        }
        html[data-theme="light"] .trades-table td.text-success {
          color: #047857 !important;
        }
        html[data-theme="light"] .trades-table td.text-danger {
          color: #B91C1C !important;
        }
        html[data-theme="light"] .trades-table tbody tr:hover {
          background: rgba(255, 255, 255, 0.26) !important;
        }
        html[data-theme="light"] .tv-cal-dow {
          background: rgba(255, 255, 255, 0.24) !important;
          color: #1E293B !important;
        }
        html[data-theme="light"] .tv-cal-cell:not(.win):not(.loss):not(.empty) {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.30), rgba(255, 255, 255, 0.16)) !important;
          border-color: rgba(255, 255, 255, 0.48) !important;
        }
        html[data-theme="light"] .tv-cal-cell:not(.win):not(.loss) .tv-cal-day,
        html[data-theme="light"] .tv-cal-cell:not(.win):not(.loss) .tv-cal-n {
          color: #334155 !important;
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

        /* Light Modals, Drawers & Translucent Liquid Controls */
        html[data-theme="light"] .modal {
          background: rgba(255, 255, 255, 0.88) !important;
          backdrop-filter: blur(28px) saturate(165%) !important;
          -webkit-backdrop-filter: blur(28px) saturate(165%) !important;
          border: 1px solid rgba(255, 255, 255, 0.80) !important;
          box-shadow: 0 32px 80px rgba(15, 23, 42, 0.22), inset 0 1px 0 #FFFFFF !important;
          color: #0B111E !important;
        }
        html[data-theme="light"] .modal-overlay {
          background: rgba(15, 23, 42, 0.28) !important;
        }
        html[data-theme="light"] .toast {
          background: rgba(255, 255, 255, 0.86) !important;
          backdrop-filter: blur(22px) saturate(160%) !important;
          -webkit-backdrop-filter: blur(22px) saturate(160%) !important;
          color: #0B111E !important;
          border: 1px solid rgba(255, 255, 255, 0.78) !important;
        }
        html[data-theme="light"] .sidebar,
        html[data-theme="light"] #tvBottomNav,
        html[data-theme="light"] #tvSheet {
          background: rgba(255, 255, 255, 0.65) !important;
          backdrop-filter: blur(24px) saturate(170%) !important;
          -webkit-backdrop-filter: blur(24px) saturate(170%) !important;
        }
        html[data-theme="light"] .btn-secondary,
        html[data-theme="light"] .filter-btn,
        html[data-theme="light"] .month-btn,
        html[data-theme="light"] .tv-cal-btn,
        html[data-theme="light"] .pagination-btn,
        html[data-theme="light"] .table-action-btn,
        html[data-theme="light"] .back-btn {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.46) 0%, rgba(255, 255, 255, 0.24) 100%) !important;
          backdrop-filter: blur(14px) saturate(155%) !important;
          -webkit-backdrop-filter: blur(14px) saturate(155%) !important;
          color: #0F172A !important;
          border: 1px solid rgba(255, 255, 255, 0.66) !important;
          box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.88) !important;
        }
        html[data-theme="light"] .btn-secondary:hover,
        html[data-theme="light"] .filter-btn:hover,
        html[data-theme="light"] .month-btn:hover,
        html[data-theme="light"] .tv-cal-btn:hover,
        html[data-theme="light"] .table-action-btn:hover,
        html[data-theme="light"] .back-btn:hover {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.66) 0%, rgba(255, 255, 255, 0.42) 100%) !important;
          color: #0B111E !important;
          border-color: rgba(255, 255, 255, 0.88) !important;
        }
        html[data-theme="light"] .filter-btn.active,
        html[data-theme="light"] .month-btn.active,
        html[data-theme="light"] .pagination-btn.active {
          background: #0F172A !important;
          color: #FFFFFF !important;
          border-color: #0F172A !important;
          box-shadow: 0 4px 14px rgba(15, 23, 42, 0.20) !important;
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
          background-color: rgba(255, 255, 255, 0.44) !important;
          backdrop-filter: blur(12px) saturate(150%) !important;
          -webkit-backdrop-filter: blur(12px) saturate(150%) !important;
          color: #0B111E !important;
          border: 1px solid rgba(255, 255, 255, 0.64) !important;
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.78), 0 2px 8px rgba(15, 23, 42, 0.05) !important;
        }
        html[data-theme="light"] input:focus,
        html[data-theme="light"] select:focus,
        html[data-theme="light"] textarea:focus,
        html[data-theme="light"] .form-control:focus,
        html[data-theme="light"] .search-input:focus {
          background-color: rgba(255, 255, 255, 0.72) !important;
          border-color: rgba(15, 23, 42, 0.28) !important;
          box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.35), inset 0 1px 0 #FFFFFF !important;
        }
        html[data-theme="light"] input::placeholder,
        html[data-theme="light"] textarea::placeholder,
        html[data-theme="light"] .search-input::placeholder {
          color: #475569 !important;
        }
        html[data-theme="light"] .badge,
        html[data-theme="light"] .badge-neutral {
          background: rgba(15, 23, 42, 0.08) !important;
          color: #1E293B !important;
          border: 1px solid rgba(15, 23, 42, 0.14) !important;
        }
        html[data-theme="light"] .badge-long,
        html[data-theme="light"] .badge-success {
          background: rgba(4, 120, 87, 0.12) !important;
          color: #047857 !important;
          border: 1px solid rgba(4, 120, 87, 0.28) !important;
        }
        html[data-theme="light"] .badge-short,
        html[data-theme="light"] .badge-danger {
          background: rgba(185, 28, 28, 0.10) !important;
          color: #B91C1C !important;
          border: 1px solid rgba(185, 28, 28, 0.26) !important;
        }
        html[data-theme="light"] .btn-danger {
          background: #B91C1C !important;
          color: #FFFFFF !important;
          border-color: #B91C1C !important;
        }
        html[data-theme="light"] .btn-danger:hover {
          background: #991B1B !important;
          border-color: #991B1B !important;
        }
        html[data-theme="light"] .modal-header,
        html[data-theme="light"] .modal-footer {
          border-color: rgba(15, 23, 42, 0.12) !important;
        }
        html[data-theme="light"] .modal-close {
          color: #1E293B !important;
        }
        html[data-theme="light"] .modal-body p {
          color: #334155 !important;
        }
        html[data-theme="light"] .trade-card-footer {
          border-top-color: rgba(15, 23, 42, 0.10) !important;
          color: #334155 !important;
        }
        html[data-theme="light"] .trade-meta {
          color: #334155 !important;
        }
        html[data-theme="light"] .streak-chip {
          background: rgba(180, 83, 9, 0.12) !important;
          border-color: rgba(180, 83, 9, 0.34) !important;
          color: #92400E !important;
        }
        html[data-theme="light"] .conn-ico {
          background: rgba(15, 23, 42, 0.06) !important;
          border-color: rgba(15, 23, 42, 0.16) !important;
          color: #0F172A !important;
        }
        html[data-theme="light"] .conn-block-head strong {
          color: #0B111E !important;
        }
        html[data-theme="light"] .conn-block-head small {
          color: #334155 !important;
        }
        html[data-theme="light"] .conn-cred code {
          color: #0F172A !important;
        }
        html[data-theme="light"] .conn-mini {
          background: rgba(15, 23, 42, 0.06) !important;
          border-color: rgba(15, 23, 42, 0.16) !important;
          color: #0F172A !important;
        }
        html[data-theme="light"] .conn-mini:hover {
          background: rgba(15, 23, 42, 0.12) !important;
          color: #0B111E !important;
        }
        html[data-theme="light"] .conn-stat strong {
          color: #0B111E !important;
        }
        html[data-theme="light"] .conn-stat em.ok {
          background: rgba(4, 120, 87, 0.12) !important;
          color: #047857 !important;
          border-color: rgba(4, 120, 87, 0.34) !important;
        }
        html[data-theme="light"] .conn-stat em.warn {
          background: rgba(180, 83, 9, 0.12) !important;
          color: #92400E !important;
          border-color: rgba(180, 83, 9, 0.34) !important;
        }
        html[data-theme="light"] .conn-stat small {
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
        'html[data-theme="light"] ::selection { background: rgba(15,23,42,.15); color: #0F172A; }'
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
        Chart.defaults.color = isLightInit ? '#334155' : '#A6AEB6';
        Chart.defaults.borderColor = isLightInit ? 'rgba(15,23,42,0.10)' : 'rgba(107,115,125,0.25)';
    }
})();
