// ============ TradeVault Pure Market News Logic (shared by UI + unit tests) ============
(function (root) {
    const IMPACT_RANK = { High: 3, Medium: 2, Low: 1, Holiday: 0 };

    const CURRENCY_NAMES = {
        USD: 'US Dollar',
        EUR: 'Euro',
        GBP: 'British Pound',
        JPY: 'Japanese Yen',
        AUD: 'Australian Dollar',
        CAD: 'Canadian Dollar',
        CHF: 'Swiss Franc',
        NZD: 'New Zealand Dollar',
        CNY: 'Chinese Yuan'
    };

    function safeTimeZone(tz) {
        if (!tz || typeof tz !== 'string') return undefined;
        try {
            new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
            return tz;
        } catch (e) {
            return undefined;
        }
    }

    function normalizeImpact(raw) {
        const s = String(raw || '').trim().toLowerCase();
        if (s === 'high' || s === '3') return 'High';
        if (s === 'medium' || s === 'med' || s === '2') return 'Medium';
        if (s === 'holiday' || s === 'non-economic' || s === '0') return 'Holiday';
        return 'Low';
    }

    function getDateKeyInTz(ts, timeZone) {
        if (!Number.isFinite(ts)) return '';
        const tz = safeTimeZone(timeZone);
        try {
            const opts = { year: 'numeric', month: '2-digit', day: '2-digit' };
            if (tz) opts.timeZone = tz;
            const parts = new Intl.DateTimeFormat('en-CA', opts).formatToParts(new Date(ts));
            const map = {};
            parts.forEach(p => { map[p.type] = p.value; });
            if (map.year && map.month && map.day) return `${map.year}-${map.month}-${map.day}`;
        } catch (e) {}
        const d = new Date(ts);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function formatDayLabel(ts, timeZone) {
        if (!Number.isFinite(ts)) return '';
        const tz = safeTimeZone(timeZone);
        try {
            const opts = { weekday: 'short', month: 'short', day: 'numeric' };
            if (tz) opts.timeZone = tz;
            return new Intl.DateTimeFormat('en-US', opts).format(new Date(ts));
        } catch (e) {
            return new Date(ts).toDateString();
        }
    }

    function formatTimeLabel(ts, rawDate, impact, timeZone, timeNote) {
        if (timeNote) return timeNote;
        if (impact === 'Holiday' && /T00:00:00/.test(String(rawDate || ''))) {
            return 'All Day';
        }
        if (!Number.isFinite(ts)) return 'Tentative';
        const tz = safeTimeZone(timeZone);
        try {
            const opts = { hour: 'numeric', minute: '2-digit', hour12: true };
            if (tz) opts.timeZone = tz;
            return new Intl.DateTimeFormat('en-US', opts).format(new Date(ts));
        } catch (e) {
            return new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
        }
    }

    function formatCountdown(diffMs) {
        if (!Number.isFinite(diffMs)) return '';
        if (diffMs <= 60 * 1000 && diffMs >= -15 * 60 * 1000) return 'Live now';
        if (diffMs < 0) return 'Released';
        const totalMin = Math.round(diffMs / 60000);
        if (totalMin < 60) return `In ${totalMin}m`;
        const hours = Math.floor(totalMin / 60);
        const mins = totalMin % 60;
        if (hours < 24) return mins > 0 ? `In ${hours}h ${mins}m` : `In ${hours}h`;
        const days = Math.floor(hours / 24);
        const remH = hours % 24;
        return remH > 0 ? `In ${days}d ${remH}h` : `In ${days}d`;
    }

    function formatLiveCountdown(diffMs) {
        if (!Number.isFinite(diffMs)) return '';
        if (diffMs <= 0 && diffMs >= -15 * 60 * 1000) return 'Live now';
        if (diffMs < -15 * 60 * 1000) return 'Released';
        const totalSec = Math.max(0, Math.floor(diffMs / 1000));
        const days = Math.floor(totalSec / 86400);
        const hours = Math.floor((totalSec % 86400) / 3600);
        const mins = Math.floor((totalSec % 3600) / 60);
        const secs = totalSec % 60;
        const pad = (n) => String(n).padStart(2, '0');
        if (days > 0) return `${days}d ${pad(hours)}:${pad(mins)}:${pad(secs)}`;
        if (hours > 0) return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
        return `${pad(mins)}:${pad(secs)}`;
    }

    function getEventStatus(ts, nowMs) {
        if (!Number.isFinite(ts)) return 'upcoming';
        const diff = ts - nowMs;
        if (diff >= -15 * 60 * 1000 && diff <= 5 * 60 * 1000) return 'live';
        if (diff > 5 * 60 * 1000 && diff <= 60 * 60 * 1000) return 'soon';
        if (diff > 60 * 60 * 1000) return 'upcoming';
        return 'passed';
    }

    function normalizeEvents(rawList, options) {
        const opts = options || {};
        const tz = safeTimeZone(opts.timeZone);
        if (!Array.isArray(rawList)) return [];

        const normalized = [];
        rawList.forEach((raw, idx) => {
            if (!raw || typeof raw !== 'object') return;
            const title = String(raw.title || '').trim();
            if (!title) return;
            const country = String(raw.country || '').trim().toUpperCase() || 'GLOBAL';
            const impact = normalizeImpact(raw.impact);
            const rawDate = String(raw.date || '').trim();
            const ts = Date.parse(rawDate);
            if (!Number.isFinite(ts)) return;
            const dateKey = getDateKeyInTz(ts, tz);
            normalized.push({
                id: `${country}-${rawDate}-${idx}`,
                title,
                country,
                currencyName: CURRENCY_NAMES[country] || country,
                impact,
                impactRank: IMPACT_RANK[impact] ?? 1,
                date: rawDate,
                ts,
                dateKey,
                dayLabel: formatDayLabel(ts, tz),
                timeLabel: formatTimeLabel(ts, rawDate, impact, tz, raw.timeNote),
                actual: raw.actual != null ? String(raw.actual).trim() : '',
                forecast: raw.forecast != null ? String(raw.forecast).trim() : '',
                previous: raw.previous != null ? String(raw.previous).trim() : '',
                source: raw.source != null ? String(raw.source).trim() : '',
                comment: raw.comment != null ? String(raw.comment).trim() : ''
            });
        });

        normalized.sort((a, b) => a.ts - b.ts || b.impactRank - a.impactRank);
        return normalized;
    }

    function filterEvents(events, filters, nowMs, timeZone) {
        const f = filters || {};
        const list = Array.isArray(events) ? events : [];
        const tz = safeTimeZone(timeZone);
        const refNow = Number.isFinite(nowMs) ? nowMs : Date.now();
        const todayKey = getDateKeyInTz(refNow, tz);
        const tomorrowKey = getDateKeyInTz(refNow + 86400000, tz);
        const query = String(f.search || '').trim().toLowerCase();
        const impact = f.impact && f.impact !== 'all' ? normalizeImpact(f.impact) : 'all';
        const currency = f.currency && f.currency !== 'all' ? String(f.currency).trim().toUpperCase() : 'all';
        const day = f.day || 'week';

        return list.filter(ev => {
            if (day === 'today' && ev.dateKey !== todayKey) return false;
            if (day === 'tomorrow' && ev.dateKey !== tomorrowKey) return false;
            if (day === 'upcoming' && ev.dateKey < todayKey) return false;
            if (impact !== 'all' && ev.impact !== impact) return false;
            if (currency !== 'all' && ev.country !== currency) return false;
            if (query) {
                const hay = `${ev.title} ${ev.country} ${ev.currencyName}`.toLowerCase();
                if (!hay.includes(query)) return false;
            }
            return true;
        });
    }

    function groupEventsByDay(events, nowMs, timeZone) {
        const list = Array.isArray(events) ? events : [];
        const tz = safeTimeZone(timeZone);
        const refNow = Number.isFinite(nowMs) ? nowMs : Date.now();
        const todayKey = getDateKeyInTz(refNow, tz);
        const tomorrowKey = getDateKeyInTz(refNow + 86400000, tz);

        const groups = [];
        const byKey = Object.create(null);

        list.forEach(ev => {
            const k = ev.dateKey;
            if (!byKey[k]) {
                const g = {
                    dateKey: k,
                    label: ev.dayLabel || k,
                    isToday: k === todayKey,
                    isTomorrow: k === tomorrowKey,
                    highCount: 0,
                    count: 0,
                    events: []
                };
                byKey[k] = g;
                groups.push(g);
            }
            byKey[k].events.push(ev);
            byKey[k].count++;
            if (ev.impact === 'High') byKey[k].highCount++;
        });

        return groups;
    }

    function findNearestEvent(events, nowMs) {
        const list = Array.isArray(events) ? events : [];
        const refNow = Number.isFinite(nowMs) ? nowMs : Date.now();
        let best = null;
        for (const ev of list) {
            if (!ev || !Number.isFinite(ev.ts)) continue;
            if (ev.timeLabel === 'All Day' || ev.timeLabel === 'Tentative') continue;
            if (ev.ts >= refNow - 15 * 60 * 1000) {
                best = ev;
                break;
            }
        }
        if (!best) return null;
        const diff = best.ts - refNow;
        return Object.assign({}, best, {
            countdownLabel: formatCountdown(diff),
            liveCountdown: formatLiveCountdown(diff),
            status: getEventStatus(best.ts, refNow)
        });
    }

    function computeNewsSummary(events, nowMs, timeZone) {
        const list = Array.isArray(events) ? events : [];
        const tz = safeTimeZone(timeZone);
        const refNow = Number.isFinite(nowMs) ? nowMs : Date.now();
        const todayKey = getDateKeyInTz(refNow, tz);

        let highCount = 0;
        let todayHighCount = 0;
        let nextHigh = null;

        for (const ev of list) {
            if (ev.impact === 'High') {
                highCount++;
                if (ev.dateKey === todayKey) todayHighCount++;
                if (!nextHigh && ev.ts >= refNow - 15 * 60 * 1000) {
                    const diff = ev.ts - refNow;
                    nextHigh = Object.assign({}, ev, {
                        countdownLabel: formatCountdown(diff),
                        liveCountdown: formatLiveCountdown(diff),
                        status: getEventStatus(ev.ts, refNow)
                    });
                }
            }
        }

        const nextEvent = findNearestEvent(list, refNow) || nextHigh;

        return {
            totalCount: list.length,
            highCount,
            todayHighCount,
            nextHigh,
            nextEvent
        };
    }

    function extractCurrencies(events) {
        const set = new Set();
        (Array.isArray(events) ? events : []).forEach(ev => {
            if (ev && ev.country) set.add(ev.country);
        });
        const priority = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD', 'CNY'];
        return [...set].sort((a, b) => {
            const ia = priority.indexOf(a);
            const ib = priority.indexOf(b);
            if (ia !== -1 && ib !== -1) return ia - ib;
            if (ia !== -1) return -1;
            if (ib !== -1) return 1;
            return a.localeCompare(b);
        });
    }

    function decodeXmlText(str) {
        return String(str || '')
            .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#0*39;|&apos;/g, "'")
            .trim();
    }

    function readXmlTag(block, tag) {
        const m = String(block || '').match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i'));
        return m ? decodeXmlText(m[1]) : '';
    }

    function parseXmlEventTimestamp(dateStr, timeStr) {
        const dm = String(dateStr || '').trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
        if (!dm) return { iso: '', timeNote: '' };
        const mm = parseInt(dm[1], 10);
        const dd = parseInt(dm[2], 10);
        const yyyy = parseInt(dm[3], 10);
        const tRaw = String(timeStr || '').trim().toLowerCase();
        const tm = tRaw.match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/);
        if (tm) {
            let hh = parseInt(tm[1], 10) % 12;
            if (tm[3] === 'pm') hh += 12;
            const min = parseInt(tm[2], 10);
            return {
                iso: new Date(Date.UTC(yyyy, mm - 1, dd, hh, min, 0)).toISOString(),
                timeNote: ''
            };
        }
        return {
            iso: new Date(Date.UTC(yyyy, mm - 1, dd, 0, 0, 0)).toISOString(),
            timeNote: tRaw.includes('tentative') ? 'Tentative' : (tRaw.includes('all day') ? 'All Day' : '')
        };
    }

    function parseForexFactoryXml(xmlText) {
        const blocks = String(xmlText || '').match(/<event>[\s\S]*?<\/event>/gi) || [];
        const events = [];
        for (const block of blocks) {
            const title = readXmlTag(block, 'title');
            const country = readXmlTag(block, 'country');
            const dateStr = readXmlTag(block, 'date');
            const timeStr = readXmlTag(block, 'time');
            const impact = readXmlTag(block, 'impact');
            const forecast = readXmlTag(block, 'forecast');
            const previous = readXmlTag(block, 'previous');
            const actual = readXmlTag(block, 'actual');
            const url = readXmlTag(block, 'url');
            const { iso, timeNote } = parseXmlEventTimestamp(dateStr, timeStr);
            if (!title || !iso) continue;
            events.push({ title, country, date: iso, impact, forecast, previous, actual, url, timeNote });
        }
        return events;
    }

    function isValidRawEventList(arr) {
        return Array.isArray(arr) && arr.length > 0 && arr.some(item => item && typeof item === 'object' && item.title && item.date);
    }

    /**
     * Parses economic calendar events from direct JSON, CORS relay wrappers
     * (allorigins /get, r.jina.ai markdown wrapper), or Forex Factory XML.
     */
    function extractEventsFromFeedText(rawText) {
        const text = String(rawText || '').trim();
        if (!text) return null;

        // 1. Direct JSON parse (array or { contents } / { events } wrapper)
        try {
            const parsed = JSON.parse(text);
            if (isValidRawEventList(parsed)) return parsed;
            if (parsed && typeof parsed === 'object') {
                if (isValidRawEventList(parsed.events)) return parsed.events;
                if (typeof parsed.contents === 'string') {
                    const inner = extractEventsFromFeedText(parsed.contents);
                    if (isValidRawEventList(inner)) return inner;
                }
            }
        } catch (e) {}

        // 2. JSON array embedded inside text/markdown relay (e.g. r.jina.ai)
        const arrStart = text.indexOf('[{');
        const arrEnd = text.lastIndexOf(']');
        if (arrStart !== -1 && arrEnd > arrStart) {
            try {
                const sliced = text.slice(arrStart, arrEnd + 1);
                const parsedArr = JSON.parse(sliced);
                if (isValidRawEventList(parsedArr)) return parsedArr;
            } catch (e) {}
        }

        // 3. Forex Factory XML feed (direct or wrapped)
        if (/<event>[\s\S]*?<\/event>/i.test(text)) {
            const xmlEvents = parseForexFactoryXml(text);
            if (isValidRawEventList(xmlEvents)) return xmlEvents;
        }

        return null;
    }

    function shouldPreferClientNews(hostname, apiBase) {
        const base = String(apiBase || '').trim();
        if (base) return false;
        const host = String(hostname || '').trim().toLowerCase();
        return /\.(github\.io|gitlab\.io|bitbucket\.io|netlify\.app|vercel\.app|pages\.dev|web\.app|firebaseapp\.com|surge\.sh|neocities\.org)$/.test(host);
    }

    const api = {
        IMPACT_RANK,
        CURRENCY_NAMES,
        normalizeImpact,
        getDateKeyInTz,
        formatCountdown,
        formatLiveCountdown,
        getEventStatus,
        normalizeEvents,
        filterEvents,
        groupEventsByDay,
        findNearestEvent,
        computeNewsSummary,
        extractCurrencies,
        parseForexFactoryXml,
        extractEventsFromFeedText,
        shouldPreferClientNews
    };

    if (typeof window !== 'undefined') {
        root.tvNewsLogic = api;
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
