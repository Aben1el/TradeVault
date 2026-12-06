const TV_SUPABASE_URL = 'https://lwdegtvvlwcrocjajzvd.supabase.co';
const TV_SUPABASE_ANON_KEY = 'sb_publishable_fVqLhHfCZcDg66ZBM-AXow_8VM9bzqr';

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
    }
    const s = document.createElement('script');
    s.src = 'js/theme.js?v=3';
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
  if (tvClient || !window.supabase || !tvConfigured) return;
  tvEnforceSessionOnlyGuard();
  try {
    tvClient = window.supabase.createClient(TV_SUPABASE_URL, TV_SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
    window.tvClient = tvClient;
    window.dispatchEvent(new Event('tv-client-ready'));
  } catch (e) { console.warn('Supabase client error', e); }
}

(async () => {
  if (!tvConfigured) return;
  if (window.supabase && typeof window.supabase.createClient === 'function') {
    tvBootClient();
    return;
  }
  const sources = [
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm',
    'https://esm.sh/@supabase/supabase-js@2',
    'https://cdn.skypack.dev/@supabase/supabase-js@2'
  ];
  for (const url of sources) {
    try {
      const m = await import(url);
      if (m && m.createClient) { window.supabase = { createClient: m.createClient }; break; }
    } catch (e) { console.warn('CDN failed:', url); }
  }
  tvBootClient();
  window.dispatchEvent(new Event('tv-supabase-ready'));
})();

window.addEventListener('tv-supabase-ready', tvBootClient);
