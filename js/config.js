const TV_SUPABASE_URL = 'https://lwdegtvvlwcrocjajzvd.supabase.co';
const TV_SUPABASE_ANON_KEY = 'sb_publishable_fVqLhHfCZcDg66ZBM-AXow_8VM9bzqr';
// Optional Node API origin when hosting static files separately (e.g. GitHub Pages). Leave empty on server hosts.
const TV_API_BASE = (() => {
  const direct = '';
  if (direct) return direct;
  try {
    const meta = typeof document !== 'undefined' ? document.querySelector('meta[name="tv-api-base"]') : null;
    const content = meta ? String(meta.getAttribute('content') || '').trim() : '';
    if (content && /^https:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(content)) return content;
  } catch (e) {}
  return '';
})();

window.TV_API_BASE = TV_API_BASE;
window.tvApiUrl = function (p) {
  const cleanPath = String(p || '').startsWith('/') ? String(p || '') : '/' + String(p || '');
  const base = String(window.TV_API_BASE || TV_API_BASE || '').trim().replace(/\/+$/, '');
  return base ? base + cleanPath : cleanPath;
};

const tvConfigured =
  typeof TV_SUPABASE_URL === 'string' && TV_SUPABASE_URL.startsWith('https://') &&
  typeof TV_SUPABASE_ANON_KEY === 'string' && TV_SUPABASE_ANON_KEY.length > 20;

let tvClient = null;
window.tvClient = null;

// ---- THEME: apply saved theme instantly (no flash, defaults to dark without forcing storage) ----
(function () {
    if (window.tvScope && typeof window.tvScope.applyThemeFromStorage === 'function') {
        window.tvScope.applyThemeFromStorage();
    } else {
        const t = localStorage.getItem('tv_theme') || 'dark';
        document.documentElement.dataset.theme = t === 'auto'
            ? (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
            : t;
        const p = localStorage.getItem('tv_palette') || 'obsidian';
        document.documentElement.dataset.palette = p;
    }
    const s = document.createElement('script');
    s.src = 'js/theme.js?v=12';
    document.body.appendChild(s);
})();

function tvClearSupabaseTokens() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && /^sb-.*-auth-token/.test(k)) keys.push(k);
    }
    keys.forEach(k => localStorage.removeItem(k));
  } catch (e) {}
}
window.tvClearSupabaseTokens = tvClearSupabaseTokens;

function tvEnforceSessionOnlyGuard() {
  try {
    if (localStorage.getItem('tv_session_only') === '1' && sessionStorage.getItem('tv_session_alive') !== '1') {
      tvClearSupabaseTokens();
      localStorage.removeItem('tv_session_only');
      if (window.tvScope && typeof window.tvScope.handleLogout === 'function') {
        window.tvScope.handleLogout();
      }
    }
  } catch (e) {}
}

function tvBootClient() {
  if (tvClient) {
    window.__tvClientResolved = true;
    return tvClient;
  }
  if (!window.supabase || !tvConfigured) return null;
  tvEnforceSessionOnlyGuard();
  try {
    tvClient = window.supabase.createClient(TV_SUPABASE_URL, TV_SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'implicit'
      }
    });
    window.tvClient = tvClient;
    window.__tvClientResolved = true;
    window.dispatchEvent(new Event('tv-client-ready'));
    window.dispatchEvent(new Event('tv-client-done'));
    return tvClient;
  } catch (e) { console.warn('Supabase client error', e); }
  return null;
}

(async () => {
  if (!tvConfigured) {
    window.__tvClientResolved = true;
    window.dispatchEvent(new Event('tv-client-done'));
    return;
  }
  if (window.supabase && typeof window.supabase.createClient === 'function') {
    tvBootClient();
    return;
  }
  const sources = [
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm',
    'https://esm.sh/@supabase/supabase-js@2',
    'https://unpkg.com/@supabase/supabase-js@2?module',
    'https://cdn.skypack.dev/@supabase/supabase-js@2'
  ];
  try {
    const mod = await Promise.race([
      Promise.any(sources.map(url => import(url).then(m => {
        if (m && m.createClient) return m;
        throw new Error('Missing createClient');
      }))),
      new Promise((_, rej) => setTimeout(() => rej(new Error('Supabase CDN timeout')), 4000))
    ]);
    if (mod && mod.createClient && !window.supabase) {
      window.supabase = { createClient: mod.createClient };
    }
  } catch (e) {
    console.warn('CDN failed or timed out');
  }
  tvBootClient();
  window.__tvClientResolved = true;
  window.dispatchEvent(new Event('tv-supabase-ready'));
  window.dispatchEvent(new Event('tv-client-done'));
})();

window.addEventListener('tv-supabase-ready', tvBootClient);
