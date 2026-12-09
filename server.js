const express = require('express');
const path = require('path');

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = '0.0.0.0';

app.disable('x-powered-by');

app.get(['/healthz', '/health'], (req, res) => {
  res.status(200).json({ ok: true });
});

const fs = require('fs');

const NEWS_JSON_URL = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';
const NEWS_XML_URL = 'https://nfs.faireconomy.media/ff_calendar_thisweek.xml';
const NEWS_CACHE_DIR = path.join(__dirname, '.cache');
const NEWS_CACHE_FILE = path.join(NEWS_CACHE_DIR, 'ff_calendar_thisweek.json');
const NEWS_CACHE_TTL_MS = 20 * 60 * 1000;
const NEWS_REFRESH_COOLDOWN_MS = 3 * 60 * 1000;
const NEWS_RATE_LIMIT_BACKOFF_MS = 5 * 60 * 1000;

let newsCache = loadNewsDiskCache();
let newsInFlight = null;
let rateLimitedUntil = 0;

function loadNewsDiskCache() {
  try {
    if (!fs.existsSync(NEWS_CACHE_FILE)) return { data: null, fetchedAt: 0 };
    const raw = JSON.parse(fs.readFileSync(NEWS_CACHE_FILE, 'utf8'));
    if (raw && Array.isArray(raw.events) && raw.events.length > 0 && Number.isFinite(raw.fetchedAt)) {
      if (Date.now() - raw.fetchedAt < 7 * 24 * 60 * 60 * 1000) {
        return { data: raw.events, fetchedAt: raw.fetchedAt };
      }
    }
  } catch (e) {}
  return { data: null, fetchedAt: 0 };
}

function saveNewsDiskCache(events, fetchedAt) {
  try {
    fs.mkdirSync(NEWS_CACHE_DIR, { recursive: true });
    fs.writeFileSync(NEWS_CACHE_FILE, JSON.stringify({ fetchedAt, events }), 'utf8');
  } catch (e) {}
}

function decodeXml(str) {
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
  const m = block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? decodeXml(m[1]) : '';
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

async function fetchUrlWithTimeout(url, accept) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'TradeVault/1.0 (+economic-calendar)',
        Accept: accept
      }
    });
    const text = await resp.text();
    return { status: resp.status, ok: resp.ok, text };
  } finally {
    clearTimeout(timer);
  }
}

function formatMetricVal(val, unit, scale) {
  if (val === null || val === undefined || val === '') return '';
  const num = Number(val);
  const s = Number.isFinite(num) ? String(val) : String(val).trim();
  const sc = scale ? String(scale).trim() : '';
  const u = unit ? String(unit).trim() : '';
  if (u === '%') return `${s}${sc}%`;
  if (u === '$' || u === '€' || u === '£' || u === '¥') return `${u}${s}${sc}`;
  if (u) return `${s}${sc} ${u}`;
  return `${s}${sc}`;
}

function getCurrentWeekUtcRange(nowMs) {
  const d = new Date(nowMs);
  const day = d.getUTCDay();
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day, 0, 0, 0));
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000 - 1000);
  return { from: start.toISOString(), to: end.toISOString() };
}

async function fetchTradingViewCalendar() {
  const { from, to } = getCurrentWeekUtcRange(Date.now());
  const url = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&countries=US,EU,GB,JP,AU,CA,CH,NZ,CN`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        Origin: 'https://www.tradingview.com',
        Referer: 'https://www.tradingview.com/',
        'User-Agent': 'Mozilla/5.0',
        Accept: 'application/json'
      }
    });
    if (!resp.ok) throw new Error(`Calendar HTTP ${resp.status}`);
    const data = await resp.json();
    const list = Array.isArray(data && data.result) ? data.result : [];
    return list
      .filter(ev => ev && ev.title && ev.date)
      .map(ev => ({
        title: String(ev.title).trim(),
        country: String(ev.currency || ev.country || 'GLOBAL').trim().toUpperCase(),
        date: String(ev.date),
        impact: ev.importance === 1 ? 'High' : (ev.importance === 0 ? 'Medium' : 'Low'),
        actual: formatMetricVal(ev.actual, ev.unit, ev.scale),
        forecast: formatMetricVal(ev.forecast, ev.unit, ev.scale),
        previous: formatMetricVal(ev.previous, ev.unit, ev.scale),
        source: ev.source ? String(ev.source).trim() : '',
        comment: ev.comment ? String(ev.comment).trim() : ''
      }));
  } finally {
    clearTimeout(timer);
  }
}

async function fetchForexFactoryNews(force) {
  const now = Date.now();
  const age = now - newsCache.fetchedAt;
  if (newsCache.data && (!force ? age < NEWS_CACHE_TTL_MS : age < NEWS_REFRESH_COOLDOWN_MS)) {
    return { events: newsCache.data, fetchedAt: newsCache.fetchedAt, cached: true, stale: false };
  }
  if (now < rateLimitedUntil && newsCache.data && !force) {
    return {
      events: newsCache.data,
      fetchedAt: newsCache.fetchedAt,
      cached: true,
      stale: true,
      warning: 'Serving cached calendar while upstream rate limit resets'
    };
  }
  if (newsInFlight) return newsInFlight;

  newsInFlight = (async () => {
    try {
      let events = null;
      let lastErr = null;

      if (now >= rateLimitedUntil) {
        // Primary: Forex Factory JSON feed
        try {
          const resJson = await fetchUrlWithTimeout(NEWS_JSON_URL, 'application/json');
          if (resJson.status === 429) {
            rateLimitedUntil = Date.now() + NEWS_RATE_LIMIT_BACKOFF_MS;
            throw new Error('JSON feed rate-limited (429)');
          }
          if (!resJson.ok) throw new Error(`JSON HTTP ${resJson.status}`);
          const parsed = JSON.parse(resJson.text);
          if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('Unexpected JSON shape');
          events = parsed;
        } catch (e) {
          lastErr = e;
        }

        // Secondary: Official Forex Factory XML feed
        if (!events && Date.now() >= rateLimitedUntil) {
          try {
            const resXml = await fetchUrlWithTimeout(NEWS_XML_URL, 'application/xml, text/xml');
            if (resXml.status === 429) {
              rateLimitedUntil = Date.now() + NEWS_RATE_LIMIT_BACKOFF_MS;
              throw new Error('XML feed rate-limited (429)');
            }
            if (!resXml.ok) throw new Error(`XML HTTP ${resXml.status}`);
            const parsedXml = parseForexFactoryXml(resXml.text);
            if (!parsedXml.length) throw new Error('Empty XML feed');
            events = parsedXml;
          } catch (e) {
            lastErr = e;
          }
        }
      }

      // Tertiary: Live global economic calendar feed (includes real-time Actual, Forecast, Previous)
      if (!events) {
        try {
          const tvEvents = await fetchTradingViewCalendar();
          if (tvEvents.length > 0) {
            events = tvEvents;
          }
        } catch (e) {
          lastErr = e;
        }
      }

      if (!events) throw lastErr || new Error('Unable to load economic calendar right now');

      const fetchedAt = Date.now();
      newsCache = { data: events, fetchedAt };
      saveNewsDiskCache(events, fetchedAt);
      return { events, fetchedAt, cached: false, stale: false };
    } catch (err) {
      if (newsCache.data) {
        return {
          events: newsCache.data,
          fetchedAt: newsCache.fetchedAt,
          cached: true,
          stale: true,
          warning: err && err.message ? err.message : 'Using cached news'
        };
      }
      throw err;
    } finally {
      newsInFlight = null;
    }
  })();

  return newsInFlight;
}

app.get('/api/news', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const force = req.query.force === '1';
    const result = await fetchForexFactoryNews(force);
    res.status(200).json({ ok: true, ...result });
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: err && err.message ? err.message : 'Unable to load economic calendar right now',
      events: []
    });
  }
});

const BLOCKED_BASENAMES = new Set([
  'server.js',
  'package.json',
  'package-lock.json',
  'bun.lock',
  'metadata.json'
]);

app.use((req, res, next) => {
  let decoded = '';
  try {
    decoded = decodeURIComponent(req.path || '/');
  } catch (e) {
    return res.status(400).sendFile(path.join(__dirname, '404.html'));
  }
  const normalized = path.posix.normalize(decoded);
  const segments = normalized.split('/').filter(Boolean);
  const base = segments.length ? segments[segments.length - 1].toLowerCase() : '';
  const hasDotSegment = segments.some(seg => seg.startsWith('.'));
  const hasBlockedDir = segments.some(seg => seg.toLowerCase() === 'node_modules');

  if (
    hasDotSegment ||
    hasBlockedDir ||
    BLOCKED_BASENAMES.has(base) ||
    base.startsWith('.env') ||
    base.endsWith('.md') ||
    base.endsWith('.ts')
  ) {
    return res.status(404).sendFile(path.join(__dirname, '404.html'));
  }
  return next();
});

app.use(express.static(__dirname, {
  dotfiles: 'deny',
  setHeaders(res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const base = path.basename(filePath).toLowerCase();
    if (ext === '.html' || ext === '.js' || ext === '.css' || base === 'sw.js' || ext === '.webmanifest') {
      res.setHeader('Cache-Control', 'no-cache');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }
  }
}));

app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, '404.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`TradeVault server listening at http://${HOST}:${PORT}`);
});
