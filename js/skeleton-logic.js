// Pure skeleton layout & timing helpers shared by browser and Node unit tests
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.tvSkeletonLogic = api;
    }
})(typeof window !== 'undefined' ? window : globalThis, function () {
    const KNOWN_SECTIONS = new Set([
        'dashboard',
        'journal',
        'reviews',
        'trades',
        'strategies',
        'analytics',
        'psychology',
        'calculators',
        'goals',
        'settings',
        'news',
        'platform',
        'profile',
        'journal-cards',
        'journal-plan',
        'trades-rows',
        'settings-accounts',
        'review-list'
    ]);

    function normalizeSkeletonSection(sectionId) {
        const key = String(sectionId || '').trim().toLowerCase();
        if (KNOWN_SECTIONS.has(key)) return key;
        return 'generic';
    }

    function computeRemainingHoldMs(shownAtMs, nowMs, minHoldMs = 220) {
        const hold = Number(minHoldMs);
        if (!Number.isFinite(hold) || hold <= 0) return 0;
        const start = Number(shownAtMs);
        const now = Number(nowMs);
        if (!Number.isFinite(start) || !Number.isFinite(now)) return 0;
        const elapsed = Math.max(0, now - start);
        return elapsed >= hold ? 0 : Math.ceil(hold - elapsed);
    }

    function shouldShowSkeleton(hasLoadedOnce, force) {
        if (force) return true;
        return !hasLoadedOnce;
    }

    function repeat(count, fn) {
        let out = '';
        for (let i = 0; i < count; i++) out += fn(i);
        return out;
    }

    function journalPlanCardHTML() {
        return `<div class="tv-skel-card tv-skel-card--hero" aria-hidden="true">
            <div class="tv-skel-row">
                <div class="tv-skel-row-start" style="flex:1;">
                    <div class="tv-skel tv-skel-md" style="width:185px;"></div>
                    <div class="tv-skel tv-skel-sm tv-skel-pill" style="width:86px;"></div>
                </div>
                <div class="tv-skel-row-start">
                    <div class="tv-skel tv-skel-sm tv-skel-pill" style="width:128px;"></div>
                    <div class="tv-skel tv-skel-sm tv-skel-pill" style="width:74px;"></div>
                </div>
            </div>
            <div class="tv-skel-divider"></div>
            <div class="tv-skel-plan-grid">
                <div class="tv-skel-plan-col">
                    <div class="tv-skel tv-skel-sm" style="width:88px;"></div>
                    <div class="tv-skel-plan-limits">
                        <div class="tv-skel-stack">
                            <div class="tv-skel" style="height:36px;border-radius:10px;"></div>
                            <div class="tv-skel tv-skel-pill" style="height:6px;width:100%;"></div>
                            <div class="tv-skel tv-skel-sm" style="width:62%;"></div>
                        </div>
                        <div class="tv-skel-stack">
                            <div class="tv-skel" style="height:36px;border-radius:10px;"></div>
                            <div class="tv-skel tv-skel-pill" style="height:6px;width:100%;"></div>
                            <div class="tv-skel tv-skel-sm" style="width:58%;"></div>
                        </div>
                    </div>
                </div>
                <div class="tv-skel-plan-col">
                    <div class="tv-skel tv-skel-sm" style="width:136px;"></div>
                    ${repeat(3, (i) => `<div class="tv-skel-check-row">
                        <div class="tv-skel" style="width:16px;height:16px;border-radius:5px;flex-shrink:0;"></div>
                        <div class="tv-skel tv-skel-sm" style="width:${i === 1 ? '68%' : i === 2 ? '56%' : '74%'};"></div>
                    </div>`)}
                </div>
                <div class="tv-skel-plan-col">
                    <div class="tv-skel tv-skel-sm" style="width:138px;"></div>
                    <div class="tv-skel" style="height:78px;border-radius:10px;width:100%;"></div>
                </div>
            </div>
        </div>`;
    }

    function journalCardsHTML(count = 6) {
        const symWidths = ['38%', '42%', '34%', '46%', '36%', '40%'];
        const metaWidths = ['28%', '34%', '24%', '30%', '26%', '32%'];
        return repeat(count, (i) => `<div class="tv-skel-card tv-skel-card--trade${i % 3 === 1 ? ' is-loss' : ''}" aria-hidden="true">
            <div class="tv-skel-row">
                <div class="tv-skel-row-start" style="flex:1;">
                    <div class="tv-skel tv-skel-md" style="width:${symWidths[i % symWidths.length]};"></div>
                    <div class="tv-skel tv-skel-pill" style="width:28px;height:18px;"></div>
                </div>
                <div class="tv-skel tv-skel-lg" style="width:26%;"></div>
            </div>
            <div class="tv-skel-row-start">
                <div class="tv-skel tv-skel-pill" style="width:54px;height:22px;"></div>
                <div class="tv-skel tv-skel-pill" style="width:${metaWidths[i % metaWidths.length]};height:22px;"></div>
                <div class="tv-skel tv-skel-pill" style="width:48px;height:22px;"></div>
            </div>
            <div class="tv-skel-divider"></div>
            <div class="tv-skel-row">
                <div class="tv-skel tv-skel-sm" style="width:30%;"></div>
                <div class="tv-skel tv-skel-sm" style="width:16%;"></div>
            </div>
        </div>`);
    }

    function tradesTableRowsHTML(count = 7) {
        const widths = [72, 68, 52, 58, 58, 66, 44, 78, 32, 48, 56];
        return repeat(count, () => `<tr class="tv-skel-tr" aria-hidden="true">
            ${widths.map((w, idx) => `<td><div class="tv-skel ${idx === 2 || idx === 9 ? 'tv-skel-pill' : ''}" style="height:${idx === 2 || idx === 9 ? 20 : 12}px;width:${w}%;"></div></td>`).join('')}
        </tr>`);
    }

    function chartCardHTML(tall) {
        const lineSvg = `<svg viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0,145 C80,130 120,115 190,122 C260,129 310,72 390,78 C460,84 520,38 600,26" fill="none" stroke="currentColor" stroke-opacity="0.22" stroke-width="3" stroke-linecap="round"/>
        </svg>`;
        const bars = [42, 68, 54, 82, 49, 75, 62, 88].map((h) =>
            `<div class="tv-skel tv-skel-bar" style="height:${h}%;"></div>`
        ).join('');
        return `<div class="tv-skel-card tv-skel-chart${tall ? ' is-tall' : ''}" aria-hidden="true">
            <div class="tv-skel-row">
                <div class="tv-skel tv-skel-md" style="width:150px;"></div>
                <div class="tv-skel tv-skel-sm tv-skel-pill" style="width:72px;"></div>
            </div>
            <div class="tv-skel-chart-area">${tall ? lineSvg : bars}</div>
        </div>`;
    }

    function statRowHTML(count = 4) {
        return `<div class="tv-skel-grid-${count === 3 ? '3' : '4'}" aria-hidden="true">
            ${repeat(count, () => `<div class="tv-skel-card">
                <div class="tv-skel tv-skel-sm" style="width:48%;"></div>
                <div class="tv-skel tv-skel-xl" style="width:66%;"></div>
                <div class="tv-skel tv-skel-sm" style="width:36%;"></div>
            </div>`)}
        </div>`;
    }

    function buildSectionSkeletonHTML(sectionId) {
        const key = normalizeSkeletonSection(sectionId);
        switch (key) {
            case 'journal-plan':
                return journalPlanCardHTML();

            case 'journal-cards':
                return journalCardsHTML(6);

            case 'journal':
                return `<div class="tv-skel-wrap" data-skel-section="journal" role="status" aria-label="Loading trade journal">
                    ${journalPlanCardHTML()}
                    <div class="tv-skel-grid-3">
                        ${journalCardsHTML(6)}
                    </div>
                </div>`;

            case 'dashboard':
                return `<div class="tv-skel-wrap" data-skel-section="dashboard" role="status" aria-label="Loading dashboard">
                    ${statRowHTML(4)}
                    ${statRowHTML(4)}
                    ${chartCardHTML(true)}
                    <div class="tv-skel-card" aria-hidden="true">
                        <div class="tv-skel-row">
                            <div class="tv-skel tv-skel-md" style="width:170px;"></div>
                            <div class="tv-skel tv-skel-pill" style="width:140px;height:28px;"></div>
                        </div>
                        <div class="tv-skel-cal-grid">
                            ${repeat(16, () => '<div class="tv-skel tv-skel-cal-day"></div>')}
                        </div>
                    </div>
                    <div class="tv-skel-grid-2">
                        <div class="tv-skel-card" aria-hidden="true">
                            <div class="tv-skel tv-skel-md" style="width:130px;"></div>
                            ${repeat(4, () => `<div class="tv-skel-list-item">
                                <div class="tv-skel tv-skel-sm" style="width:38%;"></div>
                                <div class="tv-skel tv-skel-sm" style="width:20%;"></div>
                            </div>`)}
                        </div>
                        <div class="tv-skel-card" aria-hidden="true">
                            <div class="tv-skel tv-skel-md" style="width:130px;"></div>
                            ${repeat(3, () => `<div class="tv-skel-stack">
                                <div class="tv-skel tv-skel-sm" style="width:82%;"></div>
                                <div class="tv-skel tv-skel-sm" style="width:58%;"></div>
                            </div>`)}
                        </div>
                    </div>
                </div>`;

            case 'trades':
                return `<div class="tv-skel-wrap" data-skel-section="trades" role="status" aria-label="Loading trade history">
                    <div class="tv-skel-row-start">
                        ${repeat(4, () => '<div class="tv-skel tv-skel-pill" style="height:36px;width:132px;"></div>')}
                    </div>
                    <div class="tv-skel-table" aria-hidden="true">
                        <div class="tv-skel-trow tv-skel-trow--head">
                            ${repeat(10, () => '<div class="tv-skel tv-skel-sm" style="width:72%;"></div>')}
                        </div>
                        ${repeat(8, () => `<div class="tv-skel-trow">
                            ${repeat(10, (i) => `<div class="tv-skel ${i === 2 || i === 9 ? 'tv-skel-pill' : ''}" style="height:${i === 2 || i === 9 ? 20 : 12}px;width:${i === 7 ? 84 : 68}%;"></div>`)}
                        </div>`)}
                    </div>
                </div>`;

            case 'trades-rows':
                return tradesTableRowsHTML(7);

            case 'reviews':
                return `<div class="tv-skel-wrap" data-skel-section="reviews" role="status" aria-label="Loading reviews">
                    <div class="tv-skel-review-layout">
                        <div class="tv-skel-card" aria-hidden="true">
                            <div class="tv-skel tv-skel-lg" style="width:45%;"></div>
                            ${repeat(4, () => `<div class="tv-skel-stack">
                                <div class="tv-skel tv-skel-sm" style="width:36%;"></div>
                                <div class="tv-skel" style="height:40px;border-radius:10px;"></div>
                            </div>`)}
                            <div class="tv-skel tv-skel-pill" style="height:40px;width:138px;margin-top:0.3rem;"></div>
                        </div>
                        <div class="tv-skel-stack">
                            ${repeat(3, () => `<div class="tv-skel-card" aria-hidden="true">
                                <div class="tv-skel-row">
                                    <div class="tv-skel tv-skel-md" style="width:120px;"></div>
                                    <div class="tv-skel" style="width:28px;height:28px;border-radius:8px;"></div>
                                </div>
                                <div class="tv-skel tv-skel-sm" style="width:92%;"></div>
                                <div class="tv-skel tv-skel-sm" style="width:76%;"></div>
                            </div>`)}
                        </div>
                    </div>
                </div>`;

            case 'review-list':
                return repeat(3, () => `<div class="tv-skel-card" aria-hidden="true" style="margin-bottom:0.85rem;">
                    <div class="tv-skel-row">
                        <div class="tv-skel tv-skel-md" style="width:120px;"></div>
                        <div class="tv-skel" style="width:28px;height:28px;border-radius:8px;"></div>
                    </div>
                    <div class="tv-skel tv-skel-sm" style="width:92%;"></div>
                    <div class="tv-skel tv-skel-sm" style="width:70%;"></div>
                </div>`);

            case 'strategies':
                return `<div class="tv-skel-wrap" data-skel-section="strategies" role="status" aria-label="Loading strategies">
                    <div class="tv-skel-table" aria-hidden="true">
                        <div class="tv-skel-trow tv-skel-trow--head">
                            ${repeat(6, () => '<div class="tv-skel tv-skel-sm" style="width:70%;"></div>')}
                        </div>
                        ${repeat(3, () => `<div class="tv-skel-trow">
                            ${repeat(6, () => '<div class="tv-skel tv-skel-sm" style="width:64%;"></div>')}
                        </div>`)}
                    </div>
                    <div class="tv-skel-grid-3">
                        ${repeat(3, () => `<div class="tv-skel-card" aria-hidden="true">
                            <div class="tv-skel-row">
                                <div class="tv-skel tv-skel-md" style="width:52%;"></div>
                                <div class="tv-skel" style="width:28px;height:28px;border-radius:8px;"></div>
                            </div>
                            <div class="tv-skel-grid-3">
                                ${repeat(3, () => `<div class="tv-skel-stack"><div class="tv-skel tv-skel-sm" style="width:70%;"></div><div class="tv-skel tv-skel-md" style="width:88%;"></div></div>`)}
                            </div>
                        </div>`)}
                    </div>
                </div>`;

            case 'analytics':
                return `<div class="tv-skel-wrap" data-skel-section="analytics" role="status" aria-label="Loading analytics">
                    ${statRowHTML(4)}
                    <div class="tv-skel-grid-2">
                        ${chartCardHTML(false)}
                        ${chartCardHTML(false)}
                    </div>
                    <div class="tv-skel-grid-2">
                        ${chartCardHTML(false)}
                        ${chartCardHTML(false)}
                    </div>
                </div>`;

            case 'psychology':
                return `<div class="tv-skel-wrap" data-skel-section="psychology" role="status" aria-label="Loading psychology">
                    <div class="tv-skel-card" aria-hidden="true">
                        <div class="tv-skel tv-skel-md" style="width:210px;"></div>
                        ${statRowHTML(3)}
                    </div>
                    <div class="tv-skel-grid-2">
                        <div class="tv-skel-card" aria-hidden="true">
                            <div class="tv-skel tv-skel-md" style="width:165px;"></div>
                            ${repeat(4, () => `<div class="tv-skel-stack"><div class="tv-skel tv-skel-sm" style="width:86%;"></div><div class="tv-skel tv-skel-sm" style="width:62%;"></div></div>`)}
                        </div>
                        <div class="tv-skel-card" aria-hidden="true">
                            <div class="tv-skel tv-skel-md" style="width:150px;"></div>
                            ${repeat(4, () => `<div class="tv-skel-row"><div class="tv-skel tv-skel-sm" style="width:26%;"></div><div class="tv-skel tv-skel-pill" style="height:12px;width:54%;"></div></div>`)}
                        </div>
                    </div>
                </div>`;

            case 'calculators':
                return `<div class="tv-skel-wrap" data-skel-section="calculators" role="status" aria-label="Loading calculators">
                    <div class="tv-skel-grid-3">
                        ${repeat(3, () => `<div class="tv-skel-card" aria-hidden="true">
                            <div class="tv-skel tv-skel-lg" style="width:66%;"></div>
                            ${repeat(3, () => `<div class="tv-skel-stack"><div class="tv-skel tv-skel-sm" style="width:42%;"></div><div class="tv-skel" style="height:40px;border-radius:10px;"></div></div>`)}
                            <div class="tv-skel tv-skel-pill" style="height:40px;width:120px;margin-top:0.4rem;"></div>
                        </div>`)}
                    </div>
                </div>`;

            case 'goals':
                return `<div class="tv-skel-wrap" data-skel-section="goals" role="status" aria-label="Loading goals">
                    <div class="tv-skel-grid-3">
                        ${repeat(3, () => `<div class="tv-skel-card" aria-hidden="true">
                            <div class="tv-skel-row">
                                <div class="tv-skel tv-skel-md" style="width:58%;"></div>
                                <div class="tv-skel tv-skel-pill" style="width:52px;height:20px;"></div>
                            </div>
                            <div class="tv-skel tv-skel-sm" style="width:74%;"></div>
                            <div class="tv-skel tv-skel-pill" style="height:10px;width:100%;"></div>
                            <div class="tv-skel-row">
                                <div class="tv-skel tv-skel-sm" style="width:32%;"></div>
                                <div class="tv-skel tv-skel-sm" style="width:24%;"></div>
                            </div>
                        </div>`)}
                    </div>
                </div>`;

            case 'news':
                return `<div class="tv-skel-wrap" data-skel-section="news" role="status" aria-label="Loading market news">
                    ${statRowHTML(3)}
                    <div class="tv-skel-row-start">
                        ${repeat(4, () => '<div class="tv-skel tv-skel-pill" style="height:34px;width:110px;"></div>')}
                    </div>
                    <div class="tv-skel-card" aria-hidden="true">
                        <div class="tv-skel tv-skel-md" style="width:165px;"></div>
                        ${repeat(5, () => `<div class="tv-skel-list-item">
                            <div class="tv-skel tv-skel-sm" style="width:58px;"></div>
                            <div class="tv-skel tv-skel-pill" style="width:48px;height:18px;"></div>
                            <div class="tv-skel tv-skel-sm" style="flex:1;"></div>
                            <div class="tv-skel tv-skel-sm" style="width:68px;"></div>
                        </div>`)}
                    </div>
                </div>`;

            case 'platform':
                return `<div class="tv-skel-wrap" data-skel-section="platform" role="status" aria-label="Loading platform analytics">
                    ${statRowHTML(4)}
                    <div class="tv-skel-grid-2">
                        ${chartCardHTML(true)}
                        ${chartCardHTML(false)}
                    </div>
                    <div class="tv-skel-table" aria-hidden="true">
                        ${repeat(4, () => `<div class="tv-skel-trow">
                            ${repeat(6, () => '<div class="tv-skel tv-skel-sm" style="width:68%;"></div>')}
                        </div>`)}
                    </div>
                </div>`;

            case 'settings-accounts':
                return repeat(2, () => `<div class="tv-skel-acc-item" aria-hidden="true">
                    <div class="tv-skel-row">
                        <div class="tv-skel-row-start" style="flex:1;">
                            <div class="tv-skel tv-skel-circle" style="width:28px;height:28px;"></div>
                            <div class="tv-skel tv-skel-md" style="width:130px;"></div>
                        </div>
                        <div class="tv-skel tv-skel-pill" style="width:56px;height:24px;"></div>
                    </div>
                    <div class="tv-skel tv-skel-sm" style="width:68%;"></div>
                </div>`);

            default:
                return `<div class="tv-skel-wrap" data-skel-section="${key}" role="status" aria-label="Loading">
                    <div class="tv-skel-grid-2">
                        <div class="tv-skel-card" aria-hidden="true">
                            <div class="tv-skel tv-skel-md" style="width:48%;"></div>
                            <div class="tv-skel tv-skel-sm" style="width:86%;"></div>
                            <div class="tv-skel tv-skel-sm" style="width:72%;"></div>
                        </div>
                        <div class="tv-skel-card" aria-hidden="true">
                            <div class="tv-skel tv-skel-md" style="width:42%;"></div>
                            <div class="tv-skel tv-skel-sm" style="width:80%;"></div>
                            <div class="tv-skel tv-skel-sm" style="width:64%;"></div>
                        </div>
                    </div>
                </div>`;
        }
    }

    return {
        normalizeSkeletonSection,
        computeRemainingHoldMs,
        shouldShowSkeleton,
        buildSectionSkeletonHTML
    };
});
