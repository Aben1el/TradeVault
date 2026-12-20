// ============ TradeVault Journal Paywall & Plan Verification v7 ============
(function () {
    if (window.__tvPlansLoaded) return;
    window.__tvPlansLoaded = true;

    const LOGIC = window.tvPaymentLogic || {
        isPrivilegedEmail: (e) => String(e || '').trim().toLowerCase() === 'abenielllll@gmail.com',
        normalizePlan: (p) => {
            const s = String(p || '').trim().toLowerCase();
            if (s === 'owner') return 'owner';
            return (s === 'pro' || s === 'paid' || s === 'active') ? 'pro' : 'free';
        },
        isPaidPlan: (p) => {
            const s = String(p || '').trim().toLowerCase();
            return s === 'pro' || s === 'owner' || s === 'paid' || s === 'active';
        },
        normalizeBillingCycle: (c) => {
            const s = String(c || '').trim().toLowerCase();
            if (s === 'quarterly' || s === '3m' || s === '3mo' || s === '3') return 'quarterly';
            if (s === 'yearly' || s === 'annual' || s === '12m' || s === '1y' || s === '12') return 'yearly';
            return 'monthly';
        },
        calculatePlanPricing: (monthlyAmt, cycle) => {
            const base = Number(monthlyAmt) > 0 ? Math.round(Number(monthlyAmt) * 100) / 100 : 3;
            const norm = cycle === 'quarterly' || cycle === 'yearly' ? cycle : 'monthly';
            const months = norm === 'yearly' ? 12 : (norm === 'quarterly' ? 3 : 1);
            const discountPct = norm === 'yearly' ? 30 : (norm === 'quarterly' ? 15 : 0);
            const fullPriceEtb = Math.round(base * months * 100) / 100;
            const totalEtb = Math.max(0.01, Math.round(fullPriceEtb * ((100 - discountPct) / 100) * 100) / 100);
            const perMonthEtb = Math.round((totalEtb / months) * 100) / 100;
            const savingsEtb = Math.max(0, Math.round((fullPriceEtb - totalEtb) * 100) / 100);
            const labels = {
                monthly: { label: '1 Month', periodText: 'per month', durationDays: 30 },
                quarterly: { label: '3 Months', periodText: 'for 3 months', durationDays: 90 },
                yearly: { label: '1 Year', periodText: 'per year', durationDays: 365 }
            };
            return {
                cycle: norm,
                label: labels[norm].label,
                periodText: labels[norm].periodText,
                months,
                durationDays: labels[norm].durationDays,
                discountPct,
                monthlyBaseEtb: base,
                fullPriceEtb,
                totalEtb,
                perMonthEtb,
                savingsEtb
            };
        },
        formatEtbPrice: (amt) => {
            const n = Number(amt) > 0 ? Math.round(Number(amt) * 100) / 100 : 3;
            return (Number.isInteger(n) ? String(n) : n.toFixed(2)) + ' ETB';
        },
        isStaticHostWithoutApi: (hostname, apiBase) => {
            if (String(apiBase || '').trim()) return false;
            return /\.(github\.io|gitlab\.io|bitbucket\.io|netlify\.app|vercel\.app|pages\.dev|web\.app|firebaseapp\.com|surge\.sh|neocities\.org)$/.test(String(hostname || '').trim().toLowerCase());
        },
        validateCheckoutUrl: (u) => {
            try {
                const p = new URL(String(u || ''));
                return p.protocol === 'https:' && !p.username && !p.password ? p.href : '';
            } catch (e) {
                return '';
            }
        },
        classifyCheckoutResponse: ({ httpOk, status, data, staticHostWithoutApi }) => {
            if (data && data.alreadyUnlocked) return { ok: true, alreadyUnlocked: true, plan: data.plan || 'pro' };
            const rawUrl = data && (data.checkout_url || data.checkoutUrl || (data.data && (data.data.checkout_url || data.data.checkoutUrl)));
            let safeUrl = '';
            try {
                const p = new URL(String(rawUrl || ''));
                if (p.protocol === 'https:' && !p.username && !p.password) safeUrl = p.href;
            } catch (e) {}
            if (httpOk && data && data.ok && safeUrl) return { ok: true, checkoutUrl: safeUrl, txRef: data.tx_ref || '' };
            if (data && data.error) return { ok: false, error: data.error, suggestCode: status === 503 || status === 404 };
            if (staticHostWithoutApi || status === 404 || status === 405) {
                return { ok: false, error: 'Online Telebirr checkout needs the TradeVault payment server (this static site cannot reach /api/payments). Enter an access code below or open the hosted TradeVault app.', suggestCode: true };
            }
            return { ok: false, error: status ? `Checkout request failed (HTTP ${status}). Please try again.` : 'Could not start payment checkout. Please try again.', suggestCode: false };
        }
    };

    const PENDING_TX_KEY = 'tv_bg_tx';
    const LEGACY_TX_KEY = 'tv_chapa_tx';

    const styleEl = document.createElement('style');
    styleEl.textContent = `
        .pro-badge { background: linear-gradient(135deg,#F3F6FA,#C5D0DD); color: #090C12; font-size: .62rem; font-weight: 800; padding: .15rem .55rem; border-radius: 999px; letter-spacing: .08em; margin-left: .45rem; vertical-align: middle; display: inline-flex; align-items: center; }
        .owner-badge { background: transparent; border: 1px solid rgba(226,232,240,.55); color: #E2E8F0; font-size: .62rem; font-weight: 800; padding: .15rem .55rem; border-radius: 999px; letter-spacing: .08em; margin-left: .45rem; vertical-align: middle; display: inline-flex; align-items: center; }
        html[data-theme="light"] .pro-badge { background: #0F172A; color: #FFFFFF; }
        html[data-theme="light"] .owner-badge { border-color: rgba(15,23,42,.38); color: #0F172A; }

        body.tv-pricing-open {
            overflow: hidden !important;
        }
        .tv-gate-overlay {
            position: fixed;
            inset: 0;
            z-index: 1245;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 1.25rem;
            background: rgba(3, 5, 9, 0.34);
            animation: tvPayFadeIn 0.2s ease-out;
        }
        html[data-theme="light"] .tv-gate-overlay {
            background: rgba(15, 23, 42, 0.16);
        }
        .tv-gate-card {
            position: relative;
            width: min(460px, 100%);
            border-radius: 28px;
            padding: 1.85rem 1.8rem 1.65rem;
            background:
                radial-gradient(120% 80% at 10% 0%, rgba(255, 255, 255, 0.18) 0%, rgba(255, 255, 255, 0) 54%),
                radial-gradient(95% 70% at 92% 100%, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0) 60%),
                linear-gradient(150deg, rgba(255, 255, 255, 0.10) 0%, rgba(12, 17, 26, 0.22) 52%, rgba(255, 255, 255, 0.04) 100%);
            backdrop-filter: blur(24px) saturate(195%) brightness(1.08);
            -webkit-backdrop-filter: blur(24px) saturate(195%) brightness(1.08);
            border: 1px solid rgba(255, 255, 255, 0.28);
            box-shadow:
                0 28px 80px rgba(0, 0, 0, 0.48),
                inset 0 1.5px 0 rgba(255, 255, 255, 0.56),
                inset 1px 0 0 rgba(255, 255, 255, 0.22),
                inset 0 -1px 0 rgba(255, 255, 255, 0.14);
            color: #F8FAFC;
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
            text-align: left;
            animation: tvPayRiseIn 0.24s cubic-bezier(0.22, 1, 0.36, 1);
        }
        html[data-theme="light"] .tv-gate-card {
            background:
                radial-gradient(120% 80% at 10% 0%, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0) 54%),
                linear-gradient(150deg, rgba(255, 255, 255, 0.56) 0%, rgba(235, 243, 252, 0.44) 54%, rgba(255, 255, 255, 0.52) 100%);
            backdrop-filter: blur(24px) saturate(185%) brightness(1.1);
            -webkit-backdrop-filter: blur(24px) saturate(185%) brightness(1.1);
            border-color: rgba(255, 255, 255, 0.88);
            box-shadow:
                0 24px 68px rgba(15, 23, 42, 0.18),
                inset 0 1.5px 0 #FFFFFF,
                inset 1px 0 0 rgba(255, 255, 255, 0.68);
            color: #0B111E;
        }
        .tv-gate-top {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 1rem;
        }
        .tv-gate-eyebrow {
            margin: 0 0 0.45rem;
            font-size: 0.6875rem;
            font-weight: 700;
            letter-spacing: 0.14em;
            text-transform: uppercase;
            color: rgba(226, 232, 240, 0.72);
        }
        html[data-theme="light"] .tv-gate-eyebrow { color: #475569; }
        .tv-gate-title {
            margin: 0;
            font-size: 1.55rem;
            font-weight: 800;
            letter-spacing: -0.03em;
            line-height: 1.18;
        }
        .tv-gate-close {
            width: 38px;
            height: 38px;
            border-radius: 50%;
            border: 1px solid rgba(255, 255, 255, 0.22);
            background: rgba(255, 255, 255, 0.08);
            box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28);
            color: rgba(241, 245, 249, 0.88);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            font-size: 0.95rem;
            transition: background 0.18s ease, transform 0.18s ease;
        }
        .tv-gate-close:hover {
            background: rgba(255, 255, 255, 0.18);
            transform: scale(1.04);
        }
        html[data-theme="light"] .tv-gate-close {
            background: rgba(255, 255, 255, 0.64);
            border-color: rgba(15, 23, 42, 0.14);
            color: #0F172A;
        }
        .tv-gate-desc {
            margin: 0.7rem 0 0;
            font-size: 0.9rem;
            line-height: 1.5;
            color: rgba(226, 232, 240, 0.78);
        }
        html[data-theme="light"] .tv-gate-desc { color: #334155; }
        .tv-gate-perks {
            list-style: none;
            padding: 1rem 0 0;
            margin: 1.05rem 0 1.45rem;
            border-top: 1px solid rgba(255, 255, 255, 0.12);
            display: grid;
            gap: 0.72rem;
            font-size: 0.85rem;
            line-height: 1.38;
            color: rgba(241, 245, 249, 0.90);
        }
        html[data-theme="light"] .tv-gate-perks {
            border-top-color: rgba(15, 23, 42, 0.10);
            color: #1E293B;
        }
        .tv-gate-perks li {
            display: flex;
            align-items: center;
            gap: 0.65rem;
        }
        .tv-gate-actions {
            display: grid;
            gap: 0.55rem;
        }
        .tv-gate-primary {
            width: 100%;
            min-height: 48px;
            border-radius: 999px;
            border: 1px solid #FFFFFF;
            background: linear-gradient(135deg, #FFFFFF 0%, #DCE5EF 100%);
            color: #05070A;
            font-size: 0.92rem;
            font-weight: 700;
            letter-spacing: -0.01em;
            font-family: inherit;
            cursor: pointer;
            box-shadow: 0 12px 30px rgba(0, 0, 0, 0.30), inset 0 1px 0 #FFFFFF;
            transition: transform 0.16s ease, box-shadow 0.18s ease;
        }
        .tv-gate-primary:hover {
            transform: translateY(-1px);
            box-shadow: 0 16px 34px rgba(255, 255, 255, 0.18), inset 0 1px 0 #FFFFFF;
        }
        html[data-theme="light"] .tv-gate-primary {
            background: #0B111E;
            border-color: #0B111E;
            color: #FFFFFF;
            box-shadow: 0 12px 26px rgba(15, 23, 42, 0.22);
        }
        .tv-gate-secondary {
            width: 100%;
            min-height: 40px;
            border-radius: 999px;
            border: 1px solid transparent;
            background: transparent;
            color: rgba(226, 232, 240, 0.66);
            font-size: 0.83rem;
            font-weight: 500;
            font-family: inherit;
            cursor: pointer;
            transition: color 0.18s ease, background 0.18s ease;
        }
        .tv-gate-secondary:hover {
            color: #FFFFFF;
            background: rgba(255, 255, 255, 0.06);
        }
        html[data-theme="light"] .tv-gate-secondary { color: #475569; }
        html[data-theme="light"] .tv-gate-secondary:hover {
            color: #0B111E;
            background: rgba(15, 23, 42, 0.06);
        }
        @media (max-width: 540px) {
            .tv-gate-card { padding: 1.45rem; border-radius: 24px; }
            .tv-gate-close { width: 44px; height: 44px; }
            .tv-gate-secondary { min-height: 44px; }
        }

        .tv-paywall-overlay {
            position: fixed;
            inset: 0;
            z-index: 1250;
            overflow-y: auto;
            overflow-x: hidden;
            display: flex;
            flex-direction: column;
            padding: 1.15rem 1.25rem 2.25rem;
            background: #030407;
            color: #F8FAFC;
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
            animation: tvPayFadeIn 0.22s ease-out;
        }
        html[data-theme="light"] .tv-paywall-overlay {
            background: #EDF1F7;
            color: #0B111E;
        }
        .tv-pg-atmosphere {
            position: fixed;
            inset: 0;
            pointer-events: none;
            z-index: 0;
            overflow: hidden;
            background:
                radial-gradient(62% 52% at 14% 4%, rgba(255, 255, 255, 0.095) 0%, rgba(255, 255, 255, 0) 68%),
                radial-gradient(54% 46% at 86% 68%, rgba(203, 213, 225, 0.075) 0%, rgba(255, 255, 255, 0) 70%),
                radial-gradient(48% 36% at 32% 76%, rgba(255, 255, 255, 0.065) 0%, rgba(255, 255, 255, 0) 72%);
        }
        .tv-pg-atmosphere::before {
            content: '';
            position: absolute;
            inset: -25% -15%;
            background:
                linear-gradient(122deg, rgba(255, 255, 255, 0) 24%, rgba(255, 255, 255, 0.055) 36%, rgba(255, 255, 255, 0) 48%),
                linear-gradient(132deg, rgba(255, 255, 255, 0) 52%, rgba(255, 255, 255, 0.045) 62%, rgba(255, 255, 255, 0) 74%);
            filter: blur(22px);
        }
        html[data-theme="light"] .tv-pg-atmosphere {
            background:
                radial-gradient(62% 52% at 14% 4%, rgba(15, 23, 42, 0.07) 0%, rgba(15, 23, 42, 0) 68%),
                radial-gradient(54% 46% at 86% 68%, rgba(51, 65, 85, 0.08) 0%, rgba(15, 23, 42, 0) 70%),
                radial-gradient(48% 36% at 32% 76%, rgba(30, 41, 59, 0.06) 0%, rgba(15, 23, 42, 0) 72%);
        }
        html[data-theme="light"] .tv-pg-atmosphere::before {
            background:
                linear-gradient(122deg, rgba(15, 23, 42, 0) 24%, rgba(15, 23, 42, 0.045) 36%, rgba(15, 23, 42, 0) 48%),
                linear-gradient(132deg, rgba(15, 23, 42, 0) 52%, rgba(15, 23, 42, 0.035) 62%, rgba(15, 23, 42, 0) 74%);
        }
        @keyframes tvPayFadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
        }
        @keyframes tvPayRiseIn {
            from { opacity: 0; transform: translateY(14px) scale(0.985); }
            to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .tv-pg-topbar {
            width: 100%;
            margin: 0;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1rem;
            position: relative;
            z-index: 5;
            flex-shrink: 0;
        }
        .tv-pg-corner-left,
        .tv-pg-corner-right {
            display: flex;
            align-items: center;
            gap: 0.75rem;
            min-width: 0;
        }
        .tv-pg-corner-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 0.45rem;
            min-height: 40px;
            padding: 0 1.05rem;
            border-radius: 999px;
            border: 1px solid rgba(255, 255, 255, 0.22);
            background: rgba(255, 255, 255, 0.065);
            backdrop-filter: blur(18px) saturate(180%);
            -webkit-backdrop-filter: blur(18px) saturate(180%);
            box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.30);
            color: rgba(248, 250, 252, 0.92);
            font-size: 0.8125rem;
            font-weight: 600;
            font-family: inherit;
            cursor: pointer;
            white-space: nowrap;
            transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease, transform 0.18s ease;
        }
        .tv-pg-corner-btn:hover {
            background: rgba(255, 255, 255, 0.14);
            border-color: rgba(255, 255, 255, 0.36);
            color: #FFFFFF;
            transform: translateY(-1px);
        }
        html[data-theme="light"] .tv-pg-corner-btn {
            background: rgba(255, 255, 255, 0.56);
            border-color: rgba(255, 255, 255, 0.86);
            box-shadow: inset 0 1px 0 #FFFFFF, 0 4px 12px rgba(15, 23, 42, 0.08);
            color: #0F172A;
        }
        html[data-theme="light"] .tv-pg-corner-btn:hover {
            background: rgba(255, 255, 255, 0.84);
        }
        .tv-pg-account {
            font-size: 0.8rem;
            color: rgba(226, 232, 240, 0.58);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            max-width: 240px;
        }
        html[data-theme="light"] .tv-pg-account {
            color: #475569;
        }
        .tv-pg-stage {
            width: 100%;
            max-width: 1060px;
            margin: auto;
            padding: 1.25rem 0 0.5rem;
            display: flex;
            flex-direction: column;
            align-items: center;
            position: relative;
            z-index: 2;
        }
        .tv-pg-wordmark {
            position: relative;
            z-index: 1;
            margin: 0 auto -0.30em;
            font-size: clamp(4.6rem, 14.8vw, 11.4rem);
            font-weight: 800;
            letter-spacing: -0.048em;
            line-height: 0.88;
            text-align: center;
            user-select: none;
            pointer-events: none;
            white-space: nowrap;
            background: linear-gradient(180deg, #FFFFFF 0%, rgba(241, 245, 249, 0.90) 52%, rgba(148, 163, 184, 0.28) 100%);
            -webkit-background-clip: text;
            background-clip: text;
            color: transparent;
        }
        html[data-theme="light"] .tv-pg-wordmark {
            background: linear-gradient(180deg, #0B111E 0%, rgba(15, 23, 42, 0.78) 54%, rgba(15, 23, 42, 0.18) 100%);
            -webkit-background-clip: text;
            background-clip: text;
            color: transparent;
        }
        .tv-pg-grid {
            position: relative;
            z-index: 2;
            width: 100%;
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 1.25rem;
            align-items: stretch;
            animation: tvPayRiseIn 0.28s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .tv-pg-card {
            position: relative;
            display: flex;
            flex-direction: column;
            border-radius: 28px;
            padding: 2.1rem 1.55rem 1.45rem;
            min-height: 454px;
            overflow: hidden;
            background:
                radial-gradient(125% 52% at 14% 0%, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0) 56%),
                radial-gradient(100% 48% at 88% 100%, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0) 60%),
                linear-gradient(180deg, rgba(255, 255, 255, 0.07) 0%, rgba(16, 22, 32, 0.18) 38%, rgba(8, 12, 18, 0.30) 100%);
            backdrop-filter: blur(22px) saturate(190%) brightness(1.08);
            -webkit-backdrop-filter: blur(22px) saturate(190%) brightness(1.08);
            border: 1px solid rgba(255, 255, 255, 0.22);
            box-shadow:
                0 28px 70px rgba(0, 0, 0, 0.50),
                inset 0 1.5px 0 rgba(255, 255, 255, 0.56),
                inset 1px 0 0 rgba(255, 255, 255, 0.22),
                inset -1px 0 0 rgba(255, 255, 255, 0.12),
                inset 0 -1px 0 rgba(255, 255, 255, 0.18);
            transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
        }
        .tv-pg-card:hover {
            transform: translateY(-3px);
            border-color: rgba(255, 255, 255, 0.36);
        }
        .tv-pg-card.is-featured {
            background:
                radial-gradient(125% 54% at 15% 0%, rgba(255, 255, 255, 0.24) 0%, rgba(255, 255, 255, 0) 58%),
                radial-gradient(100% 48% at 88% 100%, rgba(255, 255, 255, 0.11) 0%, rgba(255, 255, 255, 0) 60%),
                linear-gradient(180deg, rgba(255, 255, 255, 0.10) 0%, rgba(18, 24, 34, 0.20) 38%, rgba(8, 12, 18, 0.34) 100%);
            border-color: rgba(255, 255, 255, 0.36);
            box-shadow:
                0 32px 78px rgba(0, 0, 0, 0.56),
                inset 0 1.5px 0 rgba(255, 255, 255, 0.72),
                inset 1px 0 0 rgba(255, 255, 255, 0.28),
                inset -1px 0 0 rgba(255, 255, 255, 0.16),
                inset 0 -1px 0 rgba(255, 255, 255, 0.22);
        }
        html[data-theme="light"] .tv-pg-card {
            background:
                radial-gradient(125% 52% at 14% 0%, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0) 56%),
                linear-gradient(180deg, rgba(255, 255, 255, 0.24) 0%, rgba(255, 255, 255, 0.42) 48%, rgba(255, 255, 255, 0.56) 100%);
            backdrop-filter: blur(22px) saturate(180%) brightness(1.06);
            -webkit-backdrop-filter: blur(22px) saturate(180%) brightness(1.06);
            border-color: rgba(255, 255, 255, 0.88);
            box-shadow:
                0 24px 60px rgba(15, 23, 42, 0.10),
                inset 0 1.5px 0 #FFFFFF,
                inset 1px 0 0 rgba(255, 255, 255, 0.72),
                inset 0 -1px 0 rgba(15, 23, 42, 0.06);
        }
        html[data-theme="light"] .tv-pg-card.is-featured {
            background:
                radial-gradient(125% 52% at 14% 0%, rgba(255, 255, 255, 0.84) 0%, rgba(255, 255, 255, 0) 56%),
                linear-gradient(180deg, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0.54) 48%, rgba(255, 255, 255, 0.68) 100%);
            border-color: #FFFFFF;
            box-shadow:
                0 28px 68px rgba(15, 23, 42, 0.14),
                inset 0 1.5px 0 #FFFFFF;
        }
        .tv-pg-price {
            display: flex;
            align-items: baseline;
            flex-wrap: nowrap;
            white-space: nowrap;
            gap: 0.28rem;
            font-size: 2.22rem;
            font-weight: 800;
            letter-spacing: -0.04em;
            line-height: 1.05;
            font-variant-numeric: tabular-nums;
            color: #FFFFFF;
        }
        .tv-pg-price small {
            font-size: 1.05rem;
            font-weight: 700;
            letter-spacing: -0.02em;
            color: rgba(241, 245, 249, 0.86);
        }
        html[data-theme="light"] .tv-pg-price {
            color: #0B111E;
        }
        html[data-theme="light"] .tv-pg-price small {
            color: #334155;
        }
        .tv-pg-sub {
            margin-top: 0.45rem;
            font-size: 0.8125rem;
            line-height: 1.4;
            color: rgba(226, 232, 240, 0.64);
            font-variant-numeric: tabular-nums;
        }
        .tv-pg-sub strong {
            color: #F1F5F9;
            font-weight: 600;
        }
        .tv-pg-sub del {
            color: rgba(226, 232, 240, 0.40);
            margin-right: 0.25rem;
            white-space: nowrap;
        }
        .tv-pg-save {
            color: #6EE7B7;
            font-weight: 600;
        }
        html[data-theme="light"] .tv-pg-sub {
            color: #475569;
        }
        html[data-theme="light"] .tv-pg-sub strong {
            color: #0B111E;
        }
        html[data-theme="light"] .tv-pg-sub del {
            color: #64748B;
        }
        html[data-theme="light"] .tv-pg-save {
            color: #047857;
        }
        .tv-pg-divider {
            margin: 1.35rem 0 1.45rem;
            border: 0;
            height: 1px;
            background: rgba(255, 255, 255, 0.12);
        }
        html[data-theme="light"] .tv-pg-divider {
            background: rgba(15, 23, 42, 0.10);
        }
        .tv-pg-list {
            list-style: none;
            padding: 0;
            margin: 0 0 1.75rem;
            display: grid;
            gap: 0.95rem;
            font-size: 0.825rem;
            line-height: 1.38;
            color: rgba(241, 245, 249, 0.82);
        }
        html[data-theme="light"] .tv-pg-list {
            color: #1E293B;
        }
        .tv-pg-list li {
            display: flex;
            align-items: center;
            gap: 0.75rem;
        }
        .tv-pg-check {
            width: 22px;
            height: 22px;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.08);
            border: 1px solid rgba(255, 255, 255, 0.14);
            color: rgba(248, 250, 252, 0.88);
            flex-shrink: 0;
            display: inline-flex;
            align-items: center;
            justify-content: center;
        }
        html[data-theme="light"] .tv-pg-check {
            background: rgba(15, 23, 42, 0.06);
            border-color: rgba(15, 23, 42, 0.14);
            color: #0F172A;
        }
        .tv-pg-cta {
            margin-top: auto;
            width: 100%;
            min-height: 48px;
            border-radius: 999px;
            font-size: 0.875rem;
            font-weight: 700;
            letter-spacing: -0.01em;
            justify-content: center;
            display: inline-flex;
            align-items: center;
            white-space: nowrap;
            cursor: pointer;
            font-family: inherit;
            background: rgba(255, 255, 255, 0.045);
            color: rgba(248, 250, 252, 0.92);
            border: 1px solid rgba(255, 255, 255, 0.16);
            box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
            transition: transform 0.16s ease, background 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
        }
        .tv-pg-cta:hover:not(:disabled) {
            transform: translateY(-1px);
            background: rgba(255, 255, 255, 0.12);
            border-color: rgba(255, 255, 255, 0.30);
            color: #FFFFFF;
        }
        .tv-pg-cta.is-featured {
            background: #FFFFFF;
            color: #05070A;
            border-color: #FFFFFF;
            box-shadow: 0 12px 30px rgba(255, 255, 255, 0.16);
        }
        .tv-pg-cta.is-featured:hover:not(:disabled) {
            background: #E2E8F0;
            border-color: #E2E8F0;
            color: #05070A;
        }
        .tv-pg-cta:disabled {
            opacity: 0.65;
            cursor: wait;
        }
        html[data-theme="light"] .tv-pg-cta {
            background: rgba(15, 23, 42, 0.05);
            color: #0B111E;
            border-color: rgba(15, 23, 42, 0.16);
            box-shadow: none;
        }
        html[data-theme="light"] .tv-pg-cta:hover:not(:disabled) {
            background: rgba(15, 23, 42, 0.10);
            border-color: rgba(15, 23, 42, 0.28);
        }
        html[data-theme="light"] .tv-pg-cta.is-featured {
            background: #0B111E;
            color: #FFFFFF;
            border-color: #0B111E;
            box-shadow: 0 12px 26px rgba(15, 23, 42, 0.22);
        }
        html[data-theme="light"] .tv-pg-cta.is-featured:hover:not(:disabled) {
            background: #1E293B;
        }
        .tv-pg-bottom {
            width: 100%;
            max-width: 560px;
            margin: 1.5rem auto 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 0.75rem;
            text-align: center;
        }
        .tv-pw-alert {
            width: 100%;
            border-radius: 14px;
            padding: 0.75rem 1rem;
            font-size: 0.82rem;
            line-height: 1.45;
            display: none;
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
        }
        .tv-pw-alert.is-visible { display: block; }
        .tv-pw-alert.is-info {
            background: rgba(255, 255, 255, 0.08);
            border: 1px solid rgba(255, 255, 255, 0.18);
            color: #E2E8F0;
        }
        .tv-pw-alert.is-error {
            background: rgba(248, 113, 113, 0.12);
            border: 1px solid rgba(248, 113, 113, 0.30);
            color: #FECACA;
        }
        .tv-pw-alert.is-success {
            background: rgba(52, 211, 153, 0.12);
            border: 1px solid rgba(52, 211, 153, 0.30);
            color: #A7F3D0;
        }
        html[data-theme="light"] .tv-pw-alert.is-info {
            background: rgba(255, 255, 255, 0.78);
            border-color: rgba(15, 23, 42, 0.14);
            color: #0F172A;
        }
        html[data-theme="light"] .tv-pw-alert.is-error {
            background: rgba(185, 28, 28, 0.10);
            border-color: rgba(185, 28, 28, 0.28);
            color: #991B1B;
        }
        html[data-theme="light"] .tv-pw-alert.is-success {
            background: rgba(4, 120, 87, 0.10);
            border-color: rgba(4, 120, 87, 0.28);
            color: #065F46;
        }
        .tv-pw-actions {
            width: 100%;
            display: flex;
            flex-wrap: wrap;
            justify-content: center;
            gap: 0.65rem;
        }
        .tv-pw-btn-secondary {
            min-height: 44px;
            padding: 0 1.25rem;
            border-radius: 999px;
            font-size: 0.875rem;
            font-weight: 600;
            justify-content: center;
            text-decoration: none;
            display: inline-flex;
            align-items: center;
            gap: 0.4rem;
            white-space: nowrap;
            background: rgba(255, 255, 255, 0.08) !important;
            border: 1px solid rgba(255, 255, 255, 0.20) !important;
            color: #F1F5F9 !important;
        }
        .tv-pw-btn-secondary:hover {
            background: rgba(255, 255, 255, 0.16) !important;
        }
        html[data-theme="light"] .tv-pw-btn-secondary {
            background: rgba(255, 255, 255, 0.80) !important;
            border-color: rgba(15, 23, 42, 0.16) !important;
            color: #0B111E !important;
        }
        .tv-pw-code-row {
            width: 100%;
            max-width: 420px;
            display: flex;
            gap: 0.5rem;
        }
        .tv-pw-code-row input {
            flex: 1;
            min-width: 0;
            min-height: 42px;
            border-radius: 999px;
            padding: 0 1rem;
            background: rgba(255, 255, 255, 0.06);
            border: 1px solid rgba(255, 255, 255, 0.18);
            color: #F8FAFC;
        }
        html[data-theme="light"] .tv-pw-code-row input {
            background: rgba(255, 255, 255, 0.85);
            border-color: rgba(15, 23, 42, 0.16);
            color: #0B111E;
        }
        .tv-pw-code-row button {
            min-height: 42px;
            padding: 0 1.15rem;
            border-radius: 999px;
            white-space: nowrap;
            flex-shrink: 0;
            background: rgba(255, 255, 255, 0.14) !important;
            border: 1px solid rgba(255, 255, 255, 0.24) !important;
            color: #F8FAFC !important;
        }
        html[data-theme="light"] .tv-pw-code-row button {
            background: #0F172A !important;
            border-color: #0F172A !important;
            color: #FFFFFF !important;
        }
        .tv-pw-note {
            margin: 0;
            font-size: 0.78rem;
            color: rgba(226, 232, 240, 0.54);
            line-height: 1.4;
        }
        html[data-theme="light"] .tv-pw-note {
            color: #475569;
        }
        @media (prefers-reduced-motion: reduce) {
            .tv-paywall-overlay, .tv-pg-grid { animation: none; }
        }
        @media (max-width: 900px) {
            .tv-paywall-overlay { padding: 1.1rem 1.15rem 2rem; }
            .tv-pg-wordmark { font-size: clamp(2.9rem, 13.8vw, 4.9rem); margin-bottom: -0.24em; }
            .tv-pg-grid { grid-template-columns: 1fr; gap: 1rem; max-width: 440px; }
            .tv-pg-card { min-height: 0; padding: 1.75rem 1.35rem 1.35rem; }
            .tv-pg-sub { font-size: 0.78rem; }
            .tv-pg-list { margin-bottom: 1.35rem; gap: 0.78rem; }
            .tv-pg-corner-btn { min-height: 44px; padding: 0 0.9rem; }
            .tv-pg-account { display: none; }
            .tv-pw-code-row { flex-direction: column; }
            .tv-pw-code-row input, .tv-pw-code-row button { width: 100%; min-height: 44px; }
        }
    `;
    document.head.appendChild(styleEl);

    function apiUrl(path) {
        if (typeof window.tvApiUrl === 'function') return window.tvApiUrl(path);
        return path;
    }

    function escapeSafe(str) {
        if (typeof escapeHtml === 'function') return escapeHtml(str);
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function notify(msg, type = 'info') {
        if (typeof showToast === 'function') showToast(msg, type);
    }

    function getPendingTxRef() {
        return localStorage.getItem(PENDING_TX_KEY) || localStorage.getItem(LEGACY_TX_KEY) || '';
    }

    function setPendingTxRef(ref) {
        if (ref) {
            localStorage.setItem(PENDING_TX_KEY, ref);
        } else {
            localStorage.removeItem(PENDING_TX_KEY);
            localStorage.removeItem(LEGACY_TX_KEY);
        }
    }

    const tvPlan = {
        plan: 'free',
        entitled: false,
        verifiedAt: 0,
        expiresAt: null,
        billingCycle: null,
        expired: false,
        selectedCycle: 'monthly',
        hasSession: false,
        userEmail: '',
        priceEtb: 3,
        currency: 'ETB',
        gatewayConfigured: true,
        serverReachable: null,
        _statusInFlight: null,
        _activeTargetSection: 'dashboard',

        _getSelectedPricing() {
            const cycle = LOGIC.normalizeBillingCycle ? LOGIC.normalizeBillingCycle(this.selectedCycle) : 'monthly';
            return LOGIC.calculatePlanPricing
                ? LOGIC.calculatePlanPricing(this.priceEtb, cycle)
                : { cycle: 'monthly', label: '1 Month', periodText: 'per month', months: 1, durationDays: 30, discountPct: 0, monthlyBaseEtb: this.priceEtb, fullPriceEtb: this.priceEtb, totalEtb: this.priceEtb, perMonthEtb: this.priceEtb, savingsEtb: 0 };
        },

        _isStaticHostWithoutApi() {
            const host = typeof window !== 'undefined' && window.location ? window.location.hostname : '';
            const base = typeof window !== 'undefined' ? window.TV_API_BASE : '';
            return Boolean(LOGIC.isStaticHostWithoutApi && LOGIC.isStaticHostWithoutApi(host, base));
        },

        isPro() {
            return this.entitled === true || LOGIC.isPaidPlan(this.plan);
        },

        async fetchPublicConfig() {
            if (this._isStaticHostWithoutApi()) {
                this.serverReachable = false;
                this.gatewayConfigured = false;
                return null;
            }
            try {
                const resp = await fetch(apiUrl('/api/payments/config'), { cache: 'no-store' });
                if (!resp.ok) {
                    this.serverReachable = false;
                    if (resp.status === 404 || resp.status === 405) this.gatewayConfigured = false;
                    return null;
                }
                const data = await resp.json().catch(() => null);
                if (data && data.ok) {
                    this.serverReachable = true;
                    if (Number(data.priceEtb) > 0) this.priceEtb = Number(data.priceEtb);
                    if (typeof data.currency === 'string' && data.currency) this.currency = data.currency;
                    this.gatewayConfigured = data.configured !== false;
                } else {
                    this.serverReachable = false;
                }
                return data;
            } catch (e) {
                this.serverReachable = false;
                return null;
            }
        },

        async _getSessionInfo() {
            if (!window.tvClient || !tvClient.auth) return null;
            try {
                const { data } = await tvClient.auth.getSession();
                return data && data.session ? data.session : null;
            } catch (e) {
                return null;
            }
        },

        async refresh() {
            if (!window.tvClient) {
                this.hasSession = false;
                this.entitled = false;
                this.plan = 'free';
                this.expiresAt = null;
                this.expired = false;
                this.paint();
                return { entitled: false, plan: 'free', hasSession: false };
            }
            if (this._statusInFlight) return this._statusInFlight;
            this._statusInFlight = (async () => {
                try {
                    const session = await this._getSessionInfo();
                    this.hasSession = !!(session && session.user && session.access_token);
                    this.userEmail = (session && session.user && session.user.email) || '';
                    if (!this.hasSession) {
                        this.entitled = false;
                        this.plan = 'free';
                        this.expiresAt = null;
                        this.expired = false;
                        localStorage.removeItem('tv_plan');
                        this.paint();
                        return { entitled: false, plan: 'free', hasSession: false };
                    }

                    const [serverRes, profileRes] = await Promise.allSettled([
                        fetch(apiUrl('/api/payments/status'), {
                            method: 'GET',
                            cache: 'no-store',
                            headers: { Authorization: 'Bearer ' + session.access_token }
                        }).then(async r => ({ ok: r.ok, status: r.status, json: await r.json().catch(() => null) })),
                        tvClient.from('profiles').select('plan').eq('id', session.user.id).maybeSingle()
                    ]);

                    let resolvedEntitled = false;
                    let resolvedPlan = 'free';
                    this.expiresAt = null;
                    this.billingCycle = null;
                    this.expired = false;

                    if (typeof LOGIC.isPrivilegedEmail === 'function' && LOGIC.isPrivilegedEmail(this.userEmail)) {
                        resolvedEntitled = true;
                        resolvedPlan = 'owner';
                    }

                    if (profileRes.status === 'fulfilled' && profileRes.value && profileRes.value.data) {
                        const profPlan = LOGIC.normalizePlan(profileRes.value.data.plan);
                        if (LOGIC.isPaidPlan(profPlan)) {
                            resolvedEntitled = true;
                            if (resolvedPlan !== 'owner') resolvedPlan = profPlan;
                        }
                    }

                    if (serverRes.status === 'fulfilled' && serverRes.value && serverRes.value.ok && serverRes.value.json) {
                        const srv = serverRes.value.json;
                        if (Number(srv.priceEtb) > 0) this.priceEtb = Number(srv.priceEtb);
                        if (typeof srv.configured === 'boolean') this.gatewayConfigured = srv.configured;
                        if (srv.expiresAt) this.expiresAt = Number(srv.expiresAt);
                        if (srv.billingCycle) this.billingCycle = String(srv.billingCycle);
                        if (srv.expired) this.expired = true;
                        if (srv.txRef && !srv.entitled && !getPendingTxRef()) {
                            setPendingTxRef(srv.txRef);
                        }
                        if (srv.entitled || LOGIC.isPaidPlan(srv.plan)) {
                            resolvedEntitled = true;
                            resolvedPlan = (resolvedPlan === 'owner' || LOGIC.normalizePlan(srv.plan) === 'owner') ? 'owner' : 'pro';
                        } else if (srv.expired && resolvedPlan !== 'owner') {
                            resolvedEntitled = false;
                            resolvedPlan = 'free';
                        }
                    }

                    this.entitled = resolvedEntitled;
                    this.plan = resolvedPlan;
                    this.verifiedAt = Date.now();
                    if (this.entitled) {
                        localStorage.setItem('tv_plan', this.plan);
                    } else {
                        localStorage.removeItem('tv_plan');
                    }
                    this.paint();
                    return { entitled: this.entitled, plan: this.plan, hasSession: true };
                } finally {
                    this._statusInFlight = null;
                }
            })();
            return this._statusInFlight;
        },

        async ensureJournalAccess(targetSection) {
            this._activeTargetSection = targetSection || 'dashboard';
            const status = await this.refresh();
            if (!status.hasSession) {
                return { allowed: false, reason: 'unauthenticated', plan: 'free' };
            }
            if (status.entitled || LOGIC.isPaidPlan(status.plan) || (typeof LOGIC.isPrivilegedEmail === 'function' && LOGIC.isPrivilegedEmail(this.userEmail))) {
                return { allowed: true, reason: 'granted', plan: status.plan || 'owner' };
            }
            return { allowed: false, reason: 'payment_required', plan: 'free' };
        },

        async syncIdentity() {
            if (window.__tvSigningOut || !window.tvClient) return;
            try {
                const session = await this._getSessionInfo();
                if (window.__tvSigningOut || !session || !session.user) {
                    this.paintName('Trader');
                    return;
                }
                const { data: p } = await tvClient.from('profiles').select('full_name, username').eq('id', session.user.id).maybeSingle();
                if (window.__tvSigningOut) return;
                const emailPrefix = session.user.email ? session.user.email.split('@')[0] : '';
                const live = (p && (p.full_name || p.username)) || emailPrefix;
                if (live) {
                    if (live !== localStorage.getItem('tv_name')) localStorage.setItem('tv_name', live);
                    this.paintName(live);
                }
            } catch (e) {}
        },

        paintName(name) {
            document.querySelectorAll('.sidebar-footer strong, .sidebar-footer .user-name, #userNameLabel').forEach(el => {
                if (el) el.textContent = name;
            });
            const g = document.getElementById('greetingTitle');
            if (g && typeof getGreeting === 'function') g.textContent = getGreeting() + ', ' + name;
        },

        hookIdentity() {
            document.addEventListener('click', (e) => {
                if (e.target.closest('.acc-menu, .acc-option, .account-switcher, #accCurrentBtn')) {
                    setTimeout(() => this.syncSwitcher(), 500);
                }
            }, true);
        },

        async syncSwitcher() {
            if (!window.tvClient) return;
            const id = localStorage.getItem('tv_active_account_id');
            if (!id) return;
            try {
                const uid = (typeof tvUid === 'function') ? await tvUid() : null;
                if (!uid) return;
                const { data: a } = await tvClient.from('trading_accounts').select('name').eq('id', id).eq('user_id', uid).maybeSingle();
                if (a && a.name) {
                    document.querySelectorAll('.acc-current, #accCurrentBtn, .account-switcher .acc-label').forEach(el => {
                        if (el) el.textContent = a.name;
                    });
                }
            } catch (e) {}
        },

        paint() {
            const foot = document.querySelector('.sidebar-footer');
            if (foot) {
                const existing = foot.querySelector('.pro-badge, .owner-badge');
                const targetClass = this.plan === 'owner' ? 'owner-badge' : 'pro-badge';
                if (existing && !existing.classList.contains(targetClass)) existing.remove();
                if (this.isPro() && !foot.querySelector('.pro-badge, .owner-badge')) {
                    const nameEl = foot.querySelector('strong, .user-name');
                    if (nameEl) {
                        const badge = document.createElement('span');
                        badge.className = targetClass;
                        badge.textContent = this.plan === 'owner' ? 'OWNER' : 'PRO';
                        nameEl.after(badge);
                    }
                }
            }
            const about = [...document.querySelectorAll('#settings h3')].find(h => /about/i.test(h.textContent));
            if (about && about.parentElement) {
                let line = document.getElementById('planLine');
                let label = this.plan === 'owner' ? 'Owner Access' : (this.isPro() ? 'Journal Unlocked (Pro)' : (this.expired ? 'Subscription Expired' : 'Locked'));
                if (this.isPro() && this.plan !== 'owner' && this.expiresAt && Number(this.expiresAt) > Date.now()) {
                    try {
                        const expStr = new Date(this.expiresAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
                        label = `Pro · active until ${expStr}`;
                    } catch (e) {}
                }
                if (!line) {
                    line = document.createElement('p');
                    line.id = 'planLine';
                    line.style.cssText = 'font-size:.78rem;color:var(--text-secondary);margin-top:.4rem;';
                    about.parentElement.appendChild(line);
                }
                line.textContent = 'Access status: ';
                const strong = document.createElement('strong');
                strong.textContent = label;
                line.appendChild(strong);
            }
            if (typeof window.tvSyncNavbar === 'function') window.tvSyncNavbar();
        },

        _setPaywallAlert(msg, kind = 'info') {
            const box = document.getElementById('tvPaywallAlert');
            if (!box) return;
            if (!msg) {
                box.className = 'tv-pw-alert';
                box.textContent = '';
                return;
            }
            box.className = `tv-pw-alert is-visible is-${kind}`;
            box.textContent = String(msg);
        },

        closeUpgradePrompt() {
            if (this._onGateEscKeyDown) {
                document.removeEventListener('keydown', this._onGateEscKeyDown);
                this._onGateEscKeyDown = null;
            }
            const el = document.getElementById('tvPromptOverlay');
            if (el) el.remove();
        },

        closePaywall(opts = {}) {
            this.closeUpgradePrompt();
            if (this._onEscKeyDown) {
                document.removeEventListener('keydown', this._onEscKeyDown);
                this._onEscKeyDown = null;
            }
            const el = document.getElementById('tvPaywallOverlay');
            if (el) el.remove();
            document.body.classList.remove('tv-pricing-open');
            if (!opts.skipHashRestore && typeof location !== 'undefined' && location.hash === '#pricing' && typeof history !== 'undefined' && history.replaceState) {
                history.replaceState({ view: 'landing' }, '', location.pathname);
            }
        },

        showUpgradePrompt(opts = {}) {
            if (opts.targetSection) this._activeTargetSection = opts.targetSection;
            this.closePaywall({ skipHashRestore: true });
            if (typeof window.tvTrack === 'function') window.tvTrack('paywall_view', { surface: 'upgrade_prompt' });

            const checkSvg = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
            const baseStr = LOGIC.formatEtbPrice(this.priceEtb);

            const overlay = document.createElement('div');
            overlay.id = 'tvPromptOverlay';
            overlay.className = 'tv-gate-overlay';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            overlay.setAttribute('aria-labelledby', 'tvGateTitle');

            overlay.innerHTML = `
                <div class="tv-gate-card">
                    <div class="tv-gate-top">
                        <div>
                            <p class="tv-gate-eyebrow">TradeVault Pro</p>
                            <h2 class="tv-gate-title" id="tvGateTitle">Step Into TradeVault Pro</h2>
                        </div>
                        <button type="button" class="tv-gate-close" id="tvGateCloseBtn" aria-label="Close prompt">✕</button>
                    </div>
                    <p class="tv-gate-desc" id="tvGateDesc"></p>
                    <ul class="tv-gate-perks">
                        <li><span class="tv-pg-check">${checkSvg}</span><span>Full trade journal, chart screenshots &amp; A–F grading</span></li>
                        <li><span class="tv-pg-check">${checkSvg}</span><span>Funded challenge tracker &amp; 12+ performance charts</span></li>
                        <li><span class="tv-pg-check">${checkSvg}</span><span id="tvGatePricePerk"></span></li>
                    </ul>
                    <div class="tv-gate-actions">
                        <button type="button" class="tv-gate-primary" id="tvGateGoPricingBtn">Be a Pro Member · View Plans →</button>
                        <button type="button" class="tv-gate-secondary" id="tvGateLaterBtn">Maybe Later</button>
                    </div>
                </div>
            `;

            document.body.appendChild(overlay);

            const descEl = document.getElementById('tvGateDesc');
            if (descEl) {
                descEl.textContent = this.expired
                    ? 'Your previous Pro subscription ended. Renew your plan to unlock your trading journal and analytics.'
                    : 'Upgrade to Pro to unlock your personal trading journal, funded tracker, and live market calendar.';
            }
            const perkEl = document.getElementById('tvGatePricePerk');
            if (perkEl) {
                perkEl.textContent = `Plans starting at ${baseStr}/mo · Save up to 30%`;
            }

            const dismiss = () => this.closeUpgradePrompt();
            this._onGateEscKeyDown = (e) => {
                if (e.key === 'Escape') dismiss();
            };
            document.addEventListener('keydown', this._onGateEscKeyDown);

            document.getElementById('tvGateCloseBtn').onclick = dismiss;
            document.getElementById('tvGateLaterBtn').onclick = dismiss;
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) dismiss();
            });
            document.getElementById('tvGateGoPricingBtn').onclick = () => {
                this.closeUpgradePrompt();
                this.showPricingPage({ ...opts, directPricing: true });
            };

            this.fetchPublicConfig().then(() => {
                const livePerk = document.getElementById('tvGatePricePerk');
                if (livePerk) {
                    livePerk.textContent = `Plans starting at ${LOGIC.formatEtbPrice(this.priceEtb)}/mo · Save up to 30%`;
                }
            });
        },

        _syncPaywallPlanUi() {
            const overlay = document.getElementById('tvPaywallOverlay');
            if (!overlay) return;

            const plans = (LOGIC.getAllPlanOptions
                ? LOGIC.getAllPlanOptions(this.priceEtb)
                : ['monthly', 'quarterly', 'yearly'].map(c => LOGIC.calculatePlanPricing(this.priceEtb, c)));

            const periodSuffixMap = {
                monthly: '/mo',
                quarterly: '/3mo',
                yearly: '/yr'
            };

            plans.forEach((pricing) => {
                const card = overlay.querySelector(`.tv-pg-card[data-plan-cycle="${pricing.cycle}"]`);
                if (!card) return;

                const totalStr = LOGIC.formatEtbPrice(pricing.totalEtb);
                const perMonthStr = LOGIC.formatEtbPrice(pricing.perMonthEtb);
                const fullStr = LOGIC.formatEtbPrice(pricing.fullPriceEtb);

                const priceEl = card.querySelector('.tv-pg-price');
                if (priceEl) {
                    priceEl.textContent = '';
                    priceEl.append(totalStr);
                    const sm = document.createElement('small');
                    sm.textContent = periodSuffixMap[pricing.cycle] || '';
                    priceEl.appendChild(sm);
                }

                const subEl = card.querySelector('.tv-pg-sub');
                if (subEl) {
                    subEl.textContent = '';
                    if (pricing.discountPct > 0) {
                        const labelEl = document.createElement('strong');
                        labelEl.textContent = pricing.label;
                        const saveEl = document.createElement('span');
                        saveEl.className = 'tv-pg-save';
                        saveEl.textContent = `Save ${pricing.discountPct}%`;
                        const delEl = document.createElement('del');
                        delEl.textContent = fullStr;
                        const rateSpan = document.createElement('span');
                        rateSpan.style.whiteSpace = 'nowrap';
                        rateSpan.textContent = `${perMonthStr}/mo`;
                        subEl.append(labelEl, ' · ', saveEl, ' · ', delEl, rateSpan);
                    } else {
                        const labelEl = document.createElement('strong');
                        labelEl.textContent = pricing.label;
                        subEl.append(labelEl, ` · Billed monthly · ${pricing.durationDays} days`);
                    }
                }

                const btn = card.querySelector('.tv-pg-cta');
                if (btn && !btn.disabled) {
                    btn.textContent = `Pay ${totalStr}`;
                }
            });
        },

        async showJournalPaywall(opts = {}) {
            if (opts.fromHash || opts.directPricing || opts.message || this.expired) {
                return this.showPricingPage(opts);
            }
            return this.showUpgradePrompt(opts);
        },

        async showPricingPage(opts = {}) {
            if (opts.targetSection) this._activeTargetSection = opts.targetSection;
            if (opts.cycle && LOGIC.normalizeBillingCycle) {
                this.selectedCycle = LOGIC.normalizeBillingCycle(opts.cycle);
            } else if (!this.selectedCycle) {
                this.selectedCycle = 'monthly';
            }

            this.closePaywall({ skipHashRestore: true });
            if (typeof window.tvTrack === 'function') window.tvTrack('paywall_view', { surface: 'pricing_page' });

            const pendingRef = getPendingTxRef();
            const safeEmail = this.userEmail || 'Signed-in account';
            const checkSvg = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

            const staticNoApi = this._isStaticHostWithoutApi();
            const footerNoteText = () => {
                if (staticNoApi || this.serverReachable === false) {
                    return 'Static site without payment server — enter an access code or use the live server';
                }
                return this.gatewayConfigured
                    ? 'Manual renewal · No auto-charge · Instant unlock'
                    : 'Gateway secret key (BG_SECRET_KEY) required on server';
            };

            const overlay = document.createElement('div');
            overlay.id = 'tvPaywallOverlay';
            overlay.className = 'tv-paywall-overlay';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            overlay.setAttribute('aria-labelledby', 'tvPaywallTitle');

            overlay.innerHTML = `
                <div class="tv-pg-atmosphere" aria-hidden="true"></div>
                <header class="tv-pg-topbar">
                    <div class="tv-pg-corner-left">
                        <button type="button" class="tv-pg-corner-btn" id="tvPaywallHomeBtn">← Back to Home</button>
                    </div>
                    <div class="tv-pg-corner-right">
                        <span class="tv-pg-account" id="tvPaywallAccount"></span>
                        <button type="button" class="tv-pg-corner-btn" id="tvPaywallCodeToggle">Access Code</button>
                    </div>
                </header>

                <main class="tv-pg-stage">
                    <h1 class="tv-pg-wordmark" id="tvPaywallTitle">TradeVault</h1>

                    <div class="tv-pg-grid" aria-label="Subscription plans">
                        <article class="tv-pg-card" data-plan-cycle="monthly">
                            <div class="tv-pg-price"></div>
                            <div class="tv-pg-sub"></div>
                            <hr class="tv-pg-divider">
                            <ul class="tv-pg-list">
                                <li><span class="tv-pg-check">${checkSvg}</span><span>Full trade journal &amp; chart screenshots</span></li>
                                <li><span class="tv-pg-check">${checkSvg}</span><span>Execution grading (A–F) &amp; notes</span></li>
                                <li><span class="tv-pg-check">${checkSvg}</span><span>Funded account tracker &amp; equity curve</span></li>
                                <li><span class="tv-pg-check">${checkSvg}</span><span>Weekly high-impact market calendar</span></li>
                                <li><span class="tv-pg-check">${checkSvg}</span><span>Cloud-synced journal for 30 days</span></li>
                            </ul>
                            <button type="button" class="tv-pg-cta" data-pay-cycle="monthly">Pay</button>
                        </article>

                        <article class="tv-pg-card" data-plan-cycle="quarterly">
                            <div class="tv-pg-price"></div>
                            <div class="tv-pg-sub"></div>
                            <hr class="tv-pg-divider">
                            <ul class="tv-pg-list">
                                <li><span class="tv-pg-check">${checkSvg}</span><span>Everything in Monthly Journal Access</span></li>
                                <li><span class="tv-pg-check">${checkSvg}</span><span>15% quarterly savings locked in</span></li>
                                <li><span class="tv-pg-check">${checkSvg}</span><span>12+ analytics &amp; session heatmaps</span></li>
                                <li><span class="tv-pg-check">${checkSvg}</span><span>Position sizing &amp; R-multiple suite</span></li>
                                <li><span class="tv-pg-check">${checkSvg}</span><span>Full 90 days uninterrupted access</span></li>
                            </ul>
                            <button type="button" class="tv-pg-cta" data-pay-cycle="quarterly">Pay</button>
                        </article>

                        <article class="tv-pg-card is-featured" data-plan-cycle="yearly">
                            <div class="tv-pg-price"></div>
                            <div class="tv-pg-sub"></div>
                            <hr class="tv-pg-divider">
                            <ul class="tv-pg-list">
                                <li><span class="tv-pg-check">${checkSvg}</span><span>Complete TradeVault Suite for 365 days</span></li>
                                <li><span class="tv-pg-check">${checkSvg}</span><span>Best rate — save 30% vs monthly</span></li>
                                <li><span class="tv-pg-check">${checkSvg}</span><span>Multi-account &amp; prop-firm analytics</span></li>
                                <li><span class="tv-pg-check">${checkSvg}</span><span>Psychology metrics &amp; strategy tracker</span></li>
                                <li><span class="tv-pg-check">${checkSvg}</span><span>All updates &amp; cloud backup included</span></li>
                            </ul>
                            <button type="button" class="tv-pg-cta is-featured" id="tvPaywallPayBtn" data-pay-cycle="yearly">Pay</button>
                        </article>
                    </div>

                    <div class="tv-pg-bottom">
                        <div class="tv-pw-alert" id="tvPaywallAlert" role="status"></div>

                        <div class="tv-pw-actions" id="tvPaywallActions">
                            <a href="#" class="btn btn-secondary tv-pw-btn-secondary" id="tvPaywallCheckoutLink" target="_blank" rel="noopener noreferrer" style="display:none;">Open Payment Page →</a>
                            <button type="button" class="btn btn-secondary tv-pw-btn-secondary" id="tvPaywallVerifyBtn" style="${pendingRef ? '' : 'display:none;'}">I've Paid — Verify &amp; Open Dashboard</button>
                        </div>

                        <div class="tv-pw-code-row" id="tvPaywallCodeWrap" style="display:${staticNoApi ? 'flex' : 'none'};">
                            <label for="tvPaywallCodeInput" class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);">Access code</label>
                            <input type="text" class="form-control" id="tvPaywallCodeInput" placeholder="TV-PRO-XXXX-XXXX-XXXX" autocomplete="off" style="text-transform:uppercase;">
                            <button type="button" class="btn btn-secondary" id="tvPaywallRedeemBtn">Activate</button>
                        </div>

                        <p class="tv-pw-note" id="tvPaywallNote"></p>
                    </div>
                </main>
            `;

            document.body.classList.add('tv-pricing-open');
            document.body.appendChild(overlay);
            if (!opts.fromHash && typeof history !== 'undefined' && history.pushState && location.hash !== '#pricing') {
                history.pushState({ view: 'pricing' }, '', '#pricing');
            }

            const accountEl = document.getElementById('tvPaywallAccount');
            if (accountEl) {
                accountEl.textContent = safeEmail;
                accountEl.title = safeEmail;
            }
            const noteInitEl = document.getElementById('tvPaywallNote');
            if (noteInitEl) noteInitEl.textContent = footerNoteText();

            this._syncPaywallPlanUi();

            if (opts.message) {
                this._setPaywallAlert(opts.message, opts.messageKind || 'info');
            } else if (this.expired) {
                this._setPaywallAlert('Your previous subscription ended. Choose a plan below to renew access.', 'info');
            }

            overlay.querySelectorAll('[data-pay-cycle]').forEach((payBtn) => {
                payBtn.onclick = () => {
                    const cycle = payBtn.getAttribute('data-pay-cycle');
                    this.startPayment(cycle, payBtn);
                };
            });

            const closeAndReturnHome = () => this.closePaywall();
            this._onEscKeyDown = (e) => {
                if (e.key === 'Escape') closeAndReturnHome();
            };
            document.addEventListener('keydown', this._onEscKeyDown);

            document.getElementById('tvPaywallHomeBtn').onclick = closeAndReturnHome;
            document.getElementById('tvPaywallVerifyBtn').onclick = () => this.verifyPayment(getPendingTxRef(), { autoEnter: true });

            const codeToggle = document.getElementById('tvPaywallCodeToggle');
            const codeWrap = document.getElementById('tvPaywallCodeWrap');
            codeToggle.onclick = () => {
                const shown = codeWrap.style.display !== 'none';
                codeWrap.style.display = shown ? 'none' : 'flex';
                if (!shown) {
                    const inp = document.getElementById('tvPaywallCodeInput');
                    if (inp) inp.focus();
                }
            };

            document.getElementById('tvPaywallRedeemBtn').onclick = () => this.redeemCode();

            this.fetchPublicConfig().then(() => {
                if (!document.getElementById('tvPaywallOverlay')) return;
                this._syncPaywallPlanUi();
                const noteEl = document.getElementById('tvPaywallNote');
                const wrapEl = document.getElementById('tvPaywallCodeWrap');
                if (noteEl) {
                    noteEl.textContent = footerNoteText();
                }
                if (wrapEl && (this.serverReachable === false || this._isStaticHostWithoutApi())) {
                    wrapEl.style.display = 'flex';
                }
            });
        },

        async startPayment(cycleOverride, triggerBtn) {
            const overlay = document.getElementById('tvPaywallOverlay');
            const allPayBtns = overlay ? [...overlay.querySelectorAll('[data-pay-cycle]')] : [];
            const activeBtn = triggerBtn || document.getElementById('tvPaywallPayBtn');
            const verifyBtn = document.getElementById('tvPaywallVerifyBtn');
            const checkoutLink = document.getElementById('tvPaywallCheckoutLink');
            const codeWrap = document.getElementById('tvPaywallCodeWrap');
            const activeCycle = LOGIC.normalizeBillingCycle
                ? LOGIC.normalizeBillingCycle(cycleOverride || this.selectedCycle)
                : (cycleOverride || this.selectedCycle || 'monthly');
            this.selectedCycle = activeCycle;

            const session = await this._getSessionInfo();
            if (!session || !session.access_token) {
                location.href = 'auth.html?next=' + encodeURIComponent('index.html#dashboard');
                return;
            }

            if (this._isStaticHostWithoutApi()) {
                const staticOutcome = LOGIC.classifyCheckoutResponse({
                    httpOk: false,
                    status: 405,
                    data: null,
                    staticHostWithoutApi: true
                });
                if (codeWrap) codeWrap.style.display = 'flex';
                this._setPaywallAlert(staticOutcome.error, 'error');
                if (!document.getElementById('tvPaywallAlert')) notify(staticOutcome.error, 'error');
                return;
            }

            allPayBtns.forEach((b) => { b.disabled = true; });
            if (activeBtn) {
                activeBtn.textContent = 'Preparing…';
            }
            this._setPaywallAlert('', 'info');
            if (typeof window.tvTrack === 'function') window.tvTrack('checkout_start', { cycle: activeCycle });

            try {
                const resp = await fetch(apiUrl('/api/payments/init'), {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: 'Bearer ' + session.access_token
                    },
                    body: JSON.stringify({
                        section: 'dashboard',
                        billingCycle: activeCycle
                    })
                });
                const data = await resp.json().catch(() => null);
                const outcome = LOGIC.classifyCheckoutResponse({
                    httpOk: resp.ok,
                    status: resp.status,
                    data,
                    staticHostWithoutApi: this._isStaticHostWithoutApi(),
                    validateUrl: LOGIC.validateCheckoutUrl
                });

                if (outcome.alreadyUnlocked) {
                    this.entitled = true;
                    this.plan = outcome.plan || 'pro';
                    localStorage.setItem('tv_plan', this.plan);
                    this.closePaywall();
                    notify('Dashboard access already active!', 'success');
                    if (typeof window.tvEnterJournalAfterPayment === 'function') {
                        window.tvEnterJournalAfterPayment('dashboard');
                    }
                    return;
                }

                if (!outcome.ok || !outcome.checkoutUrl) {
                    if (outcome.suggestCode && codeWrap) codeWrap.style.display = 'flex';
                    const errMsg = outcome.error || 'Could not start payment checkout. Please try again.';
                    this._setPaywallAlert(errMsg, 'error');
                    if (!document.getElementById('tvPaywallAlert')) notify(errMsg, 'error');
                    return;
                }

                if (outcome.txRef) setPendingTxRef(outcome.txRef);
                if (verifyBtn) verifyBtn.style.display = '';
                if (checkoutLink) {
                    checkoutLink.href = outcome.checkoutUrl;
                    checkoutLink.style.display = 'inline-flex';
                    checkoutLink.click();
                }

                this._setPaywallAlert(
                    'Checkout ready! Complete payment in the opened tab (or click "Open Payment Page →" below), then click "I\'ve Paid — Verify & Open Dashboard".',
                    'info'
                );
            } catch (e) {
                const msg = 'Network error reaching the payment server. Check your connection and try again.';
                this._setPaywallAlert(msg, 'error');
                if (!document.getElementById('tvPaywallAlert')) notify(msg, 'error');
            } finally {
                allPayBtns.forEach((b) => { b.disabled = false; });
                this._syncPaywallPlanUi();
            }
        },

        async verifyPayment(explicitTxRef, opts = {}) {
            const txRef = String(explicitTxRef || getPendingTxRef() || '').trim();
            if (!txRef) {
                this._setPaywallAlert('Start checkout first before verifying payment.', 'error');
                notify('No pending payment reference found', 'warning');
                return false;
            }

            const session = await this._getSessionInfo();
            if (!session || !session.access_token) {
                location.href = 'auth.html?next=' + encodeURIComponent('index.html#dashboard');
                return false;
            }

            const verifyBtn = document.getElementById('tvPaywallVerifyBtn');
            if (verifyBtn) {
                verifyBtn.disabled = true;
                verifyBtn.textContent = 'Verifying payment…';
            }

            try {
                const resp = await fetch(apiUrl('/api/payments/verify'), {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: 'Bearer ' + session.access_token
                    },
                    body: JSON.stringify({ tx_ref: txRef })
                });
                const data = await resp.json().catch(() => null);

                if (resp.ok && data && data.ok && data.entitled) {
                    this.lastVerifyMessage = '';
                    setPendingTxRef('');
                    this.entitled = true;
                    this.expired = false;
                    this.plan = LOGIC.normalizePlan(data.plan || 'pro');
                    if (data.expiresAt) this.expiresAt = Number(data.expiresAt);
                    if (data.billingCycle) this.billingCycle = String(data.billingCycle);
                    localStorage.setItem('tv_plan', this.plan);
                    this.paint();
                    this.closePaywall();
                    notify('Payment verified — opening your TradeVault Dashboard!', 'success');
                    if (opts.autoEnter && typeof window.tvEnterJournalAfterPayment === 'function') {
                        window.tvEnterJournalAfterPayment('dashboard');
                    }
                    return true;
                }

                const waitMsg = (data && data.error) || 'Payment is not confirmed yet. Wait a few seconds and try verifying again.';
                this.lastVerifyMessage = waitMsg;
                this._setPaywallAlert(waitMsg, 'error');
                notify(waitMsg, 'warning');
                return false;
            } catch (e) {
                const msg = 'Unable to confirm payment right now. Please try again.';
                this.lastVerifyMessage = msg;
                this._setPaywallAlert(msg, 'error');
                notify(msg, 'error');
                return false;
            } finally {
                if (verifyBtn) {
                    verifyBtn.disabled = false;
                    verifyBtn.textContent = "I've Paid — Verify & Open Dashboard";
                }
            }
        },

        async redeemCode() {
            const input = document.getElementById('tvPaywallCodeInput');
            const btn = document.getElementById('tvPaywallRedeemBtn');
            const code = input ? input.value.trim().toUpperCase() : '';
            if (!code) {
                this._setPaywallAlert('Enter an access code first.', 'error');
                return;
            }
            const session = await this._getSessionInfo();
            if (!session || !session.access_token) {
                location.href = 'auth.html?next=' + encodeURIComponent('index.html#dashboard');
                return;
            }
            if (btn) {
                btn.disabled = true;
                btn.textContent = 'Checking…';
            }
            this._setPaywallAlert('', 'info');
            try {
                let serverHandled = false;
                try {
                    const resp = await fetch(apiUrl('/api/payments/redeem'), {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            Authorization: 'Bearer ' + session.access_token
                        },
                        body: JSON.stringify({ code })
                    });
                    const srv = await resp.json().catch(() => null);
                    if (resp.ok && srv && srv.ok && srv.entitled) {
                        this.entitled = true;
                        this.plan = LOGIC.normalizePlan(srv.plan || 'pro');
                        localStorage.setItem('tv_plan', this.plan);
                        this.paint();
                        this.closePaywall();
                        notify('Access activated — opening Dashboard!', 'success');
                        if (typeof window.tvEnterJournalAfterPayment === 'function') {
                            window.tvEnterJournalAfterPayment('dashboard');
                        }
                        return;
                    }
                    if (srv && srv.code === 'ALREADY_USED') {
                        this._setPaywallAlert(srv.error || 'This access code has already been redeemed.', 'error');
                        return;
                    }
                    if (resp.status === 429) {
                        this._setPaywallAlert((srv && srv.error) || 'Too many attempts. Wait a moment and try again.', 'error');
                        return;
                    }
                    if (srv && srv.code && srv.code !== 'CODE_NOT_FOUND') {
                        serverHandled = true;
                        this._setPaywallAlert(srv.error || 'Invalid or already-used access code.', 'error');
                        return;
                    }
                } catch (e) {}

                if (!serverHandled && window.tvClient) {
                    const { data, error } = await tvClient.rpc('redeem_pro_code', { p_code: code });
                    if (error) {
                        this._setPaywallAlert('Invalid or already-used access code.', 'error');
                        return;
                    }
                    if (data === 'ok') {
                        const check = await this.refresh();
                        if (check.entitled) {
                            this.closePaywall();
                            notify('Access activated — opening Dashboard!', 'success');
                            if (typeof window.tvEnterJournalAfterPayment === 'function') {
                                window.tvEnterJournalAfterPayment('dashboard');
                            }
                            return;
                        }
                    }
                }
                this._setPaywallAlert('Invalid or already-used access code.', 'error');
            } catch (e) {
                this._setPaywallAlert('Could not redeem code right now.', 'error');
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = 'Activate';
                }
            }
        },

        showUpgrade(feature) {
            return this.showJournalPaywall({
                message: feature ? `${feature} requires Journal access.` : ''
            });
        }
    };

    window.tvPlan = tvPlan;

    function boot() {
        tvPlan.syncIdentity();
        tvPlan.hookIdentity();
        tvPlan.syncSwitcher();
        tvPlan.fetchPublicConfig();
        tvPlan.refresh();
    }

    window.addEventListener('tv-scope-changed', () => {
        tvPlan.entitled = false;
        tvPlan.plan = 'free';
        tvPlan.verifiedAt = 0;
        tvPlan.syncIdentity();
        tvPlan.syncSwitcher();
        tvPlan.refresh();
    });

    if (document.readyState === 'complete') setTimeout(boot, 120);
    else window.addEventListener('load', () => setTimeout(boot, 120));

    if (typeof dashboard !== 'undefined' && !dashboard.__planHooked) {
        dashboard.__planHooked = 1;
        const od = dashboard.loadDashboard.bind(dashboard);
        dashboard.loadDashboard = async function () {
            const r = await od();
            tvPlan.paint();
            tvPlan.syncSwitcher();
            return r;
        };
    }
})();
