// ============ TradeVault Market News Module (Forex Factory Weekly Calendar) ============
(function () {
    const esc = (s) => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s ?? ''));

    function getUserTimeZone() {
        const profTz = window.tvProfile && window.tvProfile.timezone;
        const localTz = localStorage.getItem('tv_timezone');
        const browserTz = (() => {
            try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ''; }
        })();
        return profTz || localTz || browserTz || 'UTC';
    }

    const newsState = {
        rawEvents: [],
        events: [],
        fetchedAt: 0,
        loading: false,
        error: '',
        warning: '',
        filters: {
            day: 'upcoming',
            impact: 'all',
            currency: 'all',
            search: ''
        },
        openId: null,
        nearestEvent: null,
        nextHighEvent: null,
        tickerId: null
    };

    function getLogic() {
        return window.tvNewsLogic;
    }

    function renderSkeletons() {
        if (window.tvSkeleton && typeof window.tvSkeleton.html === 'function') {
            return window.tvSkeleton.html('news');
        }
        return `
            <div class="news-summary-grid">
                <div class="skel news-stat-card" style="height:98px;"></div>
                <div class="skel news-stat-card" style="height:98px;"></div>
                <div class="skel news-stat-card" style="height:98px;"></div>
            </div>
            <div class="news-day-group">
                <div class="news-day-head"><div class="skel" style="width:160px;height:16px;"></div></div>
                ${[1, 2, 3, 4, 5].map(() => '<div class="skel news-skel-row"></div>').join('')}
            </div>`;
    }

    function impactMeter(impact) {
        const cls = `impact-${String(impact || 'low').toLowerCase()}`;
        return `<span class="news-impact ${cls}">
            <span class="news-impact-bars" aria-hidden="true"><i></i><i></i><i></i></span>
            <span>${esc(impact)}</span>
        </span>`;
    }

    function renderSummary(summary) {
        const next = summary.nextHigh;
        const nextTitle = next ? `${esc(next.country)} · ${esc(next.title)}` : 'No remaining high-impact events';
        const nextMeta = next
            ? `<span data-live-countdown="next-high">${esc(next.liveCountdown || next.countdownLabel)}</span><span>·</span><span>${esc(next.dayLabel)} ${esc(next.timeLabel)}</span>`
            : '<span>Week schedule clear</span>';

        return `
            <div class="news-summary-grid">
                <div class="news-stat-card">
                    <div class="news-stat-label">Next High-Impact Event</div>
                    <div class="news-stat-val" title="${next ? esc(next.title) : ''}">${nextTitle}</div>
                    <div class="news-stat-meta">${nextMeta}</div>
                </div>
                <div class="news-stat-card">
                    <div class="news-stat-label">Today's High-Impact</div>
                    <div class="news-stat-val">${summary.todayHighCount}</div>
                    <div class="news-stat-meta"><span>Major volatility releases today</span></div>
                </div>
                <div class="news-stat-card">
                    <div class="news-stat-label">This Week Total</div>
                    <div class="news-stat-val">${summary.totalCount}</div>
                    <div class="news-stat-meta"><span>${summary.highCount} high-impact scheduled</span></div>
                </div>
            </div>`;
    }

    function renderControls(currencies) {
        const f = newsState.filters;
        const dayBtn = (val, label) =>
            `<button type="button" class="news-seg-btn ${f.day === val ? 'active' : ''}" data-news-day="${val}">${label}</button>`;
        const impBtn = (val, label) =>
            `<button type="button" class="news-seg-btn ${f.impact === val ? 'active' : ''}" data-news-impact="${val}">${label}</button>`;

        return `
            <div class="news-controls">
                <div class="news-control-group">
                    <div class="news-seg" role="group" aria-label="Filter by day">
                        ${dayBtn('upcoming', 'Upcoming')}
                        ${dayBtn('today', 'Today')}
                        ${dayBtn('tomorrow', 'Tomorrow')}
                        ${dayBtn('week', 'All Week')}
                    </div>
                    <div class="news-seg" role="group" aria-label="Filter by impact">
                        ${impBtn('all', 'All Impact')}
                        ${impBtn('High', 'High')}
                        ${impBtn('Medium', 'Medium')}
                        ${impBtn('Low', 'Low')}
                    </div>
                </div>
                <div class="news-control-group">
                    <select class="filter-select" id="newsCurrencyFilter" aria-label="Filter by currency">
                        <option value="all"${f.currency === 'all' ? ' selected' : ''}>All Currencies</option>
                        ${currencies.map(c => `<option value="${esc(c)}"${f.currency === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}
                    </select>
                    <input type="search" class="search-input news-search" id="newsSearchInput" placeholder="Search event or currency…" value="${esc(f.search)}" aria-label="Search market news">
                </div>
            </div>`;
    }

    function renderGroups(groups, nowMs) {
        if (!groups.length) {
            return `
                <div class="news-empty-card">
                    <h3>No matching economic events</h3>
                    <p>Try expanding the day range or clearing currency and impact filters.</p>
                    <button type="button" class="btn btn-secondary" id="newsResetFiltersBtn">Reset Filters</button>
                </div>`;
        }

        const L = getLogic();
        return `<div class="news-feed-wrap">
            ${groups.map(g => {
                const dayNote = g.isToday ? 'Today' : (g.isTomorrow ? 'Tomorrow' : '');
                const rowsHtml = g.events.map(ev => {
                    const status = L.getEventStatus(ev.ts, nowMs);
                    const isOpen = newsState.openId === ev.id;
                    const rowCls = [
                        'news-event',
                        status === 'passed' ? 'is-passed' : '',
                        status === 'live' ? 'is-live' : '',
                        isOpen ? 'is-open' : ''
                    ].filter(Boolean).join(' ');
                    const countdown = (status === 'live' || status === 'soon') ? L.formatCountdown(ev.ts - nowMs) : '';
                    const actualVal = ev.actual || '—';
                    const forecastVal = ev.forecast || '—';
                    const prevVal = ev.previous || '—';

                    return `
                        <div class="${rowCls}" data-news-id="${esc(ev.id)}">
                            <button type="button" class="news-row-btn" aria-expanded="${isOpen ? 'true' : 'false'}">
                                <span class="news-time">${esc(ev.timeLabel)}</span>
                                <span class="news-cur">${esc(ev.country)}</span>
                                <span>${impactMeter(ev.impact)}</span>
                                <span class="news-title-cell">
                                    <span class="news-title-text">${esc(ev.title)}</span>
                                    ${countdown ? `<span class="news-status-tag">${esc(countdown)}</span>` : ''}
                                </span>
                                <span class="news-metric news-metric-actual ${ev.actual ? '' : 'is-empty'}" data-label="Actual">${esc(actualVal)}</span>
                                <span class="news-metric ${ev.forecast ? '' : 'is-empty'}" data-label="Forecast">${esc(forecastVal)}</span>
                                <span class="news-metric ${ev.previous ? '' : 'is-empty'}" data-label="Previous">${esc(prevVal)}</span>
                            </button>
                            <div class="news-detail">
                                <div class="news-detail-meta">
                                    <span>${esc(ev.currencyName)}</span>
                                    <span class="news-detail-sep" aria-hidden="true">·</span>
                                    <span>${esc(ev.dayLabel)} at ${esc(ev.timeLabel)}</span>
                                    ${ev.source ? `<span class="news-detail-sep" aria-hidden="true">·</span><span>Source: ${esc(ev.source)}</span>` : ''}
                                    ${ev.forecast || ev.previous ? `<span class="news-detail-sep" aria-hidden="true">·</span><span>Forecast ${esc(forecastVal)} vs Prior ${esc(prevVal)}</span>` : ''}
                                </div>
                                ${ev.comment ? `<p class="news-detail-note">${esc(ev.comment)}</p>` : ''}
                            </div>
                        </div>`;
                }).join('');

                return `
                    <div class="news-day-group ${g.isToday ? 'is-today' : ''}">
                        <div class="news-day-head">
                            <div class="news-day-title">
                                <span>${esc(g.label)}</span>
                                ${dayNote ? `<span class="news-day-tag">${esc(dayNote)}</span>` : ''}
                            </div>
                            <div class="news-day-meta">${g.count} event${g.count === 1 ? '' : 's'}${g.highCount ? ` · ${g.highCount} High` : ''}</div>
                        </div>
                        <div class="news-cols-head" aria-hidden="true">
                            <span>Time</span>
                            <span>Currency</span>
                            <span>Impact</span>
                            <span>Event</span>
                            <span>Actual</span>
                            <span>Forecast</span>
                            <span>Previous</span>
                        </div>
                        <div>${rowsHtml}</div>
                    </div>`;
            }).join('')}
        </div>`;
    }

    function render() {
        const root = document.getElementById('newsBody');
        const subEl = document.getElementById('newsTzSubtitle');
        const updEl = document.getElementById('newsUpdatedAt');
        if (!root) return;

        const tz = getUserTimeZone();
        if (subEl) subEl.textContent = `Live weekly economic calendar · Times in ${tz}`;
        if (updEl) {
            updEl.textContent = newsState.fetchedAt
                ? `Updated ${new Date(newsState.fetchedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
                : '';
        }

        if (newsState.loading && !newsState.events.length) {
            root.innerHTML = renderSkeletons();
            return;
        }

        if (newsState.error && !newsState.events.length) {
            root.innerHTML = `
                <div class="news-empty-card">
                    <h3>Could not load market news</h3>
                    <p>${esc(newsState.error)}</p>
                    <button type="button" class="btn btn-primary" id="newsRetryBtn">Try Again</button>
                </div>`;
            const retry = document.getElementById('newsRetryBtn');
            if (retry) retry.onclick = () => loadNews(true);
            return;
        }

        const L = getLogic();
        if (!L) return;

        const nowMs = Date.now();
        newsState.events = L.normalizeEvents(newsState.rawEvents, { timeZone: tz });
        const summary = L.computeNewsSummary(newsState.events, nowMs, tz);
        newsState.nearestEvent = summary.nextEvent;
        newsState.nextHighEvent = summary.nextHigh;
        renderNearestSlot(summary.nextEvent);
        const currencies = L.extractCurrencies(newsState.events);
        const filtered = L.filterEvents(newsState.events, newsState.filters, nowMs, tz);
        const groups = L.groupEventsByDay(filtered, nowMs, tz);

        const activeFocusId = document.activeElement && document.activeElement.id;
        const selStart = activeFocusId === 'newsSearchInput' ? document.activeElement.selectionStart : null;

        const warningHtml = newsState.warning
            ? `<div class="news-warning" role="status">${esc(newsState.warning)}</div>`
            : '';

        root.innerHTML = warningHtml + renderSummary(summary) + renderControls(currencies) + renderGroups(groups, nowMs);

        if (activeFocusId === 'newsSearchInput') {
            const inp = document.getElementById('newsSearchInput');
            if (inp) {
                inp.focus();
                if (selStart !== null) inp.setSelectionRange(selStart, selStart);
            }
        }
        ensureTicker();
    }

    function renderNearestSlot(ev) {
        const slot = document.getElementById('newsNearestSlot');
        if (!slot) return;
        if (!ev) {
            slot.innerHTML = '';
            return;
        }
        const isLive = ev.status === 'live';
        slot.innerHTML = `
            <button type="button" class="news-nearest-chip ${isLive ? 'is-live' : ''}" id="newsNearestChip" data-target-id="${esc(ev.id)}" title="Jump to nearest upcoming news (${esc(ev.country)} · ${esc(ev.title)})">
                <span class="news-nearest-dot" aria-hidden="true"></span>
                <span class="news-nearest-label">Nearest</span>
                <span class="news-nearest-title">${esc(ev.country)} · ${esc(ev.title)}</span>
                <span class="news-nearest-timer" id="newsNearestTimer">${esc(ev.liveCountdown || ev.countdownLabel)}</span>
            </button>`;
        const chip = document.getElementById('newsNearestChip');
        if (chip) chip.onclick = () => jumpToNearestEvent(ev.id);
    }

    function jumpToNearestEvent(id) {
        if (!id) return;
        const ev = newsState.events.find(e => e.id === id);
        if (!ev) return;
        newsState.filters.day = 'week';
        newsState.filters.impact = 'all';
        newsState.filters.currency = 'all';
        newsState.filters.search = '';
        newsState.openId = id;
        render();
        requestAnimationFrame(() => {
            const row = document.querySelector(`#news .news-event[data-news-id="${CSS.escape(id)}"]`);
            if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
    }

    function tickCountdowns() {
        const sec = document.getElementById('news');
        if (!sec || !sec.classList.contains('active')) {
            stopTicker();
            return;
        }
        const L = getLogic();
        if (!L) return;
        const nowMs = Date.now();
        let needsFullRollover = false;

        const nearest = newsState.nearestEvent;
        const timerEl = document.getElementById('newsNearestTimer');
        const chipEl = document.getElementById('newsNearestChip');
        if (nearest && timerEl) {
            const diff = nearest.ts - nowMs;
            if (diff < -15 * 60 * 1000) {
                needsFullRollover = true;
            } else {
                const label = L.formatLiveCountdown(diff);
                if (timerEl.textContent !== label) timerEl.textContent = label;
                if (chipEl) chipEl.classList.toggle('is-live', diff <= 0);
            }
        }

        const nextHigh = newsState.nextHighEvent;
        const highEl = document.querySelector('[data-live-countdown="next-high"]');
        if (nextHigh && highEl) {
            const diffH = nextHigh.ts - nowMs;
            if (diffH < -15 * 60 * 1000) {
                needsFullRollover = true;
            } else {
                const labelH = L.formatLiveCountdown(diffH);
                if (highEl.textContent !== labelH) highEl.textContent = labelH;
            }
        }

        if (needsFullRollover && newsState.events.length) {
            render();
        }
    }

    function ensureTicker() {
        if (newsState.tickerId) return;
        newsState.tickerId = setInterval(tickCountdowns, 1000);
    }

    function stopTicker() {
        if (newsState.tickerId) {
            clearInterval(newsState.tickerId);
            newsState.tickerId = null;
        }
    }

    function bindRoot() {
        const root = document.getElementById('newsBody');
        const refBtn = document.getElementById('newsRefreshBtn');
        if (refBtn && !refBtn.dataset.bound) {
            refBtn.dataset.bound = '1';
            refBtn.addEventListener('click', () => loadNews(true));
        }
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        root.addEventListener('click', (e) => {
            const dayBtn = e.target.closest('[data-news-day]');
            if (dayBtn) {
                newsState.filters.day = dayBtn.dataset.newsDay;
                render();
                return;
            }
            const impBtn = e.target.closest('[data-news-impact]');
            if (impBtn) {
                newsState.filters.impact = impBtn.dataset.newsImpact;
                render();
                return;
            }
            if (e.target.closest('#newsResetFiltersBtn')) {
                resetFilters();
                return;
            }
            const rowBtn = e.target.closest('.news-row-btn');
            if (rowBtn) {
                const wrap = rowBtn.closest('.news-event');
                const id = wrap ? wrap.dataset.newsId : null;
                if (id) {
                    newsState.openId = newsState.openId === id ? null : id;
                    render();
                }
            }
        });

        root.addEventListener('change', (e) => {
            if (e.target && e.target.id === 'newsCurrencyFilter') {
                newsState.filters.currency = e.target.value || 'all';
                render();
            }
        });

        root.addEventListener('input', (e) => {
            if (e.target && e.target.id === 'newsSearchInput') {
                newsState.filters.search = e.target.value || '';
                render();
            }
        });
    }

    function resetFilters() {
        newsState.filters = { day: 'week', impact: 'all', currency: 'all', search: '' };
        render();
    }

    const NEWS_CACHE_KEY = 'tv_news_cache_v1';
    const NEWS_CACHE_MAX_AGE = 48 * 60 * 60 * 1000;
    const PRIMARY_CLIENT_FEED = 'https://r.jina.ai/https://nfs.faireconomy.media/ff_calendar_thisweek.json';
    const BACKUP_CLIENT_FEEDS = [
        'https://api.allorigins.win/raw?url=' + encodeURIComponent('https://nfs.faireconomy.media/ff_calendar_thisweek.json'),
        'https://api.allorigins.win/get?url=' + encodeURIComponent('https://nfs.faireconomy.media/ff_calendar_thisweek.json'),
        'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent('https://nfs.faireconomy.media/ff_calendar_thisweek.xml'),
        'https://nfs.faireconomy.media/ff_calendar_thisweek.json'
    ];

    function readCachedNews() {
        try {
            const raw = localStorage.getItem(NEWS_CACHE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || !Array.isArray(parsed.events) || !parsed.events.length) return null;
            if (!Number.isFinite(parsed.fetchedAt) || Date.now() - parsed.fetchedAt > NEWS_CACHE_MAX_AGE) return null;
            return parsed;
        } catch (e) {
            return null;
        }
    }

    function writeCachedNews(events, fetchedAt) {
        try {
            if (!Array.isArray(events) || !events.length) return;
            localStorage.setItem(NEWS_CACHE_KEY, JSON.stringify({
                fetchedAt: fetchedAt || Date.now(),
                events
            }));
        } catch (e) {}
    }

    async function fetchWithTimeout(url, timeoutMs) {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
        try {
            return await fetch(url, controller ? { signal: controller.signal } : undefined);
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    async function tryClientFeed(sourceUrl, L, timeoutMs) {
        const resp = await fetchWithTimeout(sourceUrl, timeoutMs);
        if (!resp || !resp.ok) throw new Error('HTTP ' + (resp ? resp.status : 'error'));
        const text = await resp.text();
        const events = L.extractEventsFromFeedText(text);
        if (!Array.isArray(events) || !events.length) throw new Error('Empty feed');
        return { events, fetchedAt: Date.now() };
    }

    async function fetchLiveClientNews() {
        const L = getLogic();
        if (!L || typeof L.extractEventsFromFeedText !== 'function') return null;

        try {
            return await tryClientFeed(PRIMARY_CLIENT_FEED, L, 6500);
        } catch (e) {}

        try {
            return await Promise.any(BACKUP_CLIENT_FEEDS.map(u => tryClientFeed(u, L, 6500)));
        } catch (e) {
            return null;
        }
    }

    async function loadNews(force = false) {
        bindRoot();
        const freshEnough = newsState.events.length > 0 && (Date.now() - newsState.fetchedAt < 10 * 60 * 1000);
        if (!force && freshEnough) {
            render();
            return;
        }
        newsState.loading = true;
        newsState.error = '';
        newsState.warning = '';
        const refBtn = document.getElementById('newsRefreshBtn');
        if (refBtn) {
            refBtn.disabled = true;
            refBtn.textContent = 'Refreshing…';
        }
        render();
        try {
            const L = getLogic();
            const isFileProto = window.location && window.location.protocol === 'file:';
            const preferClient = isFileProto || (
                L
                && typeof L.shouldPreferClientNews === 'function'
                && L.shouldPreferClientNews(window.location.hostname, window.TV_API_BASE)
            );

            let loaded = null;

            if (!preferClient) {
                try {
                    const rawUrl = force ? '/api/news?force=1' : '/api/news';
                    const url = typeof window.tvApiUrl === 'function' ? window.tvApiUrl(rawUrl) : rawUrl;
                    const resp = await fetchWithTimeout(url, 8500);
                    const data = await resp.json().catch(() => null);
                    if (resp.ok && data && data.ok && Array.isArray(data.events) && data.events.length) {
                        loaded = {
                            events: data.events,
                            fetchedAt: data.fetchedAt || Date.now(),
                            warning: data.warning || ''
                        };
                    }
                } catch (e) {}
            }

            if (!loaded) {
                const clientRes = await fetchLiveClientNews();
                if (clientRes && clientRes.events.length) {
                    loaded = {
                        events: clientRes.events,
                        fetchedAt: clientRes.fetchedAt,
                        warning: ''
                    };
                }
            }

            if (loaded) {
                newsState.rawEvents = loaded.events;
                newsState.fetchedAt = loaded.fetchedAt;
                newsState.warning = loaded.warning || '';
                writeCachedNews(loaded.events, loaded.fetchedAt);
            } else {
                const cached = readCachedNews();
                if (cached) {
                    newsState.rawEvents = cached.events;
                    newsState.fetchedAt = cached.fetchedAt;
                    newsState.warning = 'Showing cached weekly schedule while live feed reconnects.';
                } else {
                    throw new Error('Unable to reach the live economic calendar right now. Please try again in a moment.');
                }
            }
        } catch (err) {
            newsState.error = err && err.message ? err.message : 'Unable to fetch market news';
        } finally {
            newsState.loading = false;
            if (refBtn) {
                refBtn.disabled = false;
                refBtn.textContent = 'Refresh';
            }
            render();
        }
    }

    window.tvNews = {
        loadNews,
        refresh: () => loadNews(true),
        resetFilters
    };

    window.addEventListener('tv-scope-changed', () => {
        const sec = document.getElementById('news');
        if (sec && sec.classList.contains('active')) render();
    });
})();
