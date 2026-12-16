const express = require('express');
const compression = require('compression');
const path = require('path');

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = '0.0.0.0';

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(compression({ threshold: 1024 }));

app.get(['/healthz', '/health'], (req, res) => {
  res.status(200).json({ ok: true });
});

const fs = require('fs');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { createAuthHandoffStore } = require('./js/auth-handoff.js');
const { createAuthCodeStore } = require('./js/auth-code-store.js');
const {
  getPrimaryMailSummary,
  sendMailWithFailover,
  verifyMailPlans,
  triggerSupabaseOtp
} = require('./js/mail-delivery.js');
const paymentLogic = require('./js/payment-logic.js');
const { createPaymentStore, verifyWebhookHmac } = require('./js/payment-store.js');

function resolveSupabasePublicConfig() {
  let url = process.env.SUPABASE_URL || '';
  let anonKey = process.env.SUPABASE_ANON_KEY || '';
  if (!url || !anonKey) {
    try {
      const cfg = fs.readFileSync(path.join(__dirname, 'js', 'config.js'), 'utf8');
      if (!url) {
        const um = cfg.match(/const\s+TV_SUPABASE_URL\s*=\s*['"]([^'"]+)['"]/);
        if (um) url = um[1];
      }
      if (!anonKey) {
        const km = cfg.match(/const\s+TV_SUPABASE_ANON_KEY\s*=\s*['"]([^'"]+)['"]/);
        if (km) anonKey = km[1];
      }
    } catch (e) {}
  }
  return {
    url: String(url || '').replace(/\/+$/, ''),
    anonKey: String(anonKey || '')
  };
}

const SUPABASE_CONFIG = resolveSupabasePublicConfig();
const authHandoffStore = createAuthHandoffStore({ challengeTtlMs: 10 * 60 * 1000 });
const handoffCreateRate = new Map();

function checkHandoffCreateRate(ip) {
  const key = String(ip || 'unknown');
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  const maxPerWindow = 40;
  const entry = handoffCreateRate.get(key);
  if (!entry || now - entry.windowStart >= windowMs) {
    if (handoffCreateRate.size > 1000) handoffCreateRate.clear();
    handoffCreateRate.set(key, { windowStart: now, count: 1 });
    return true;
  }
  if (entry.count >= maxPerWindow) return false;
  entry.count += 1;
  return true;
}

async function verifySupabaseAccessToken(accessToken) {
  if (!SUPABASE_CONFIG.url || !SUPABASE_CONFIG.anonKey) return null;
  if (typeof accessToken !== 'string' || accessToken.length < 20 || accessToken.length > 8192) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(`${SUPABASE_CONFIG.url}/auth/v1/user`, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: SUPABASE_CONFIG.anonKey,
        Accept: 'application/json'
      }
    });
    if (!resp.ok) return null;
    const user = await resp.json();
    if (!user || typeof user.email !== 'string' || !user.email.trim()) return null;
    return { id: user.id || '', email: user.email.trim().toLowerCase() };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function signInSupabaseWithPassword(email, password) {
  if (!SUPABASE_CONFIG.url || !SUPABASE_CONFIG.anonKey) {
    return { ok: false, status: 503, error: 'Authentication service is not configured.' };
  }
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');
  if (!cleanEmail || !rawPassword || rawPassword.length > 512) {
    return { ok: false, status: 400, error: 'Enter a valid email and password.' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const resp = await fetch(`${SUPABASE_CONFIG.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        apikey: SUPABASE_CONFIG.anonKey,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        email: cleanEmail,
        password: rawPassword
      })
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data || !data.access_token || !data.refresh_token) {
      const msg = (data && (data.error_description || data.msg || data.message || data.error)) || 'Incorrect email or password.';
      return { ok: false, status: resp.status === 400 ? 401 : resp.status, error: String(msg) };
    }
    const verifiedEmail = (data.user && typeof data.user.email === 'string' && data.user.email.trim())
      ? data.user.email.trim().toLowerCase()
      : cleanEmail;
    return {
      ok: true,
      email: verifiedEmail,
      accessToken: data.access_token,
      refreshToken: data.refresh_token
    };
  } catch (e) {
    return { ok: false, status: 502, error: 'Could not reach authentication service. Please try again.' };
  } finally {
    clearTimeout(timer);
  }
}

function resolveAllowedPaymentOrigin(req) {
  const origin = String(req.get('origin') || '').trim();
  if (!origin) return '';
  const host = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  try {
    const parsed = new URL(origin);
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && host && parsed.host === host) {
      return parsed.origin;
    }
  } catch (e) {}
  const allowedList = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  if (allowedList.includes(origin)) return origin;
  return '';
}

app.use('/api/payments', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  const reqOrigin = String(req.get('origin') || '').trim();
  if (req.path === '/webhook') {
    return next();
  }
  if (reqOrigin) {
    const allowedOrigin = resolveAllowedPaymentOrigin(req);
    if (!allowedOrigin) {
      if (req.method === 'OPTIONS') return res.status(403).end();
      return res.status(403).json({ ok: false, error: 'Cross-origin access is not allowed for payment endpoints.' });
    }
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
});

app.use('/api', (req, res, next) => {
  if (req.path === '/payments' || req.path.startsWith('/payments/')) {
    return next();
  }
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
});

app.use('/api/auth-handoff', express.json({ limit: '16kb' }));

app.post('/api/auth-handoff/create', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!checkHandoffCreateRate(req.ip)) {
    return res.status(429).json({ ok: false, error: 'Too many confirmation requests. Wait a moment and try again.' });
  }
  const email = req.body && typeof req.body.email === 'string' ? req.body.email : '';
  const created = authHandoffStore.createChallenge(email);
  if (!created) {
    return res.status(400).json({ ok: false, error: 'Valid email required.' });
  }
  return res.status(200).json({
    ok: true,
    challengeId: created.challengeId,
    pollSecret: created.pollSecret,
    expiresAt: created.expiresAt
  });
});

app.post('/api/auth-handoff/complete', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const challengeId = req.body && typeof req.body.challengeId === 'string' ? req.body.challengeId : '';
  const accessToken = req.body && typeof req.body.access_token === 'string' ? req.body.access_token : '';
  const refreshToken = req.body && typeof req.body.refresh_token === 'string' ? req.body.refresh_token : '';
  if (!accessToken || !refreshToken) {
    return res.status(400).json({ ok: false, error: 'Session tokens required.' });
  }
  const verifiedUser = await verifySupabaseAccessToken(accessToken);
  if (!verifiedUser) {
    return res.status(401).json({ ok: false, error: 'Could not verify session token.' });
  }
  const result = authHandoffStore.completeChallenge({
    challengeId,
    verifiedEmail: verifiedUser.email,
    accessToken,
    refreshToken
  });
  return res.status(200).json({ ok: true, matched: !!result.matched });
});

app.post('/api/auth-handoff/poll', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const challengeId = req.body && typeof req.body.challengeId === 'string' ? req.body.challengeId : '';
  const pollSecret = req.body && typeof req.body.pollSecret === 'string' ? req.body.pollSecret : '';
  const result = authHandoffStore.pollChallenge(challengeId, pollSecret);
  if (result.status === 'invalid') {
    return res.status(400).json({ ok: false, status: 'invalid' });
  }
  if (result.status === 'unauthorized') {
    return res.status(401).json({ ok: false, status: 'unauthorized' });
  }
  if (result.status === 'confirmed') {
    return res.status(200).json({
      ok: true,
      status: 'confirmed',
      access_token: result.access_token,
      refresh_token: result.refresh_token
    });
  }
  return res.status(200).json({ ok: true, status: result.status });
});

// ---- 6-Digit Email Verification Code Sender (Gmail App Password / SMTP / Resend) ----
const authCodeStore = createAuthCodeStore();
const authCodeIpRate = new Map();

function checkAuthCodeRate(key, maxPerWindow = 25, windowMs = 5 * 60 * 1000) {
  const bucketKey = String(key || 'unknown');
  const now = Date.now();
  const entry = authCodeIpRate.get(bucketKey);
  if (!entry || now - entry.windowStart >= windowMs) {
    if (authCodeIpRate.size > 1500) authCodeIpRate.clear();
    authCodeIpRate.set(bucketKey, { windowStart: now, count: 1 });
    return true;
  }
  if (entry.count >= maxPerWindow) return false;
  entry.count += 1;
  return true;
}

function getMailProviderConfig() {
  const summary = getPrimaryMailSummary(process.env);
  return summary.configured ? summary : null;
}

function resolveSafeRedirectUrl(req, challengeId) {
  const host = String(req.get('host') || '').trim();
  const proto = String(req.protocol || 'http').toLowerCase() === 'https' ? 'https' : 'http';
  let origin = host ? `${proto}://${host}` : '';
  const requested = req.body && typeof req.body.redirectOrigin === 'string' ? req.body.redirectOrigin.trim() : '';
  if (requested && host) {
    try {
      const parsed = new URL(requested);
      if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.host === host) {
        origin = parsed.origin;
      }
    } catch (e) {}
  }
  if (!origin) return '';
  return challengeId
    ? `${origin}/auth.html?confirm=${encodeURIComponent(challengeId)}`
    : `${origin}/auth.html`;
}

async function sendVerificationCodeEmail({ to, code, purpose }) {
  if (!/^\d{6}$/.test(String(code || ''))) {
    throw new Error('Invalid verification code format.');
  }

  const actionLabel = purpose === 'signup' ? 'create your TradeVault account' : 'sign in to TradeVault';
  const subject = `TradeVault verification code: ${code}`;
  const text = [
    `Your TradeVault verification code is: ${code}`,
    '',
    `Enter this 6-digit code in TradeVault to ${actionLabel}.`,
    'This code expires in 10 minutes and can only be used once.',
    '',
    'If you did not request this code, you can safely ignore this email.'
  ].join('\n');

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:460px;margin:0 auto;padding:28px 24px;background:#0f1115;color:#f3f4f6;border-radius:16px;border:1px solid #262a33;">
      <div style="font-size:20px;font-weight:800;letter-spacing:-0.04em;color:#ffffff;margin-bottom:18px;">TrV · TradeVault</div>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#d1d5db;">Use this 6-digit code to ${actionLabel}:</p>
      <div style="margin:20px 0;padding:18px 16px;background:#171a21;border:1px solid #2e3440;border-radius:12px;text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:32px;font-weight:800;letter-spacing:0.32em;color:#ffffff;">${code}</div>
      <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#9ca3af;">This code expires in 10 minutes and can only be used once.</p>
      <p style="margin:0;font-size:12px;line-height:1.5;color:#6b7280;">If you didn’t try to sign in, you can safely ignore this email.</p>
    </div>
  `.trim();

  return sendMailWithFailover({
    to,
    subject,
    text,
    html,
    env: process.env,
    createTransporter: (cfg) => nodemailer.createTransport(cfg)
  });
}

async function sendSupabaseBackupOtp(req, verifiedEmail) {
  const handoff = authHandoffStore.createChallenge(verifiedEmail);
  const redirectTo = resolveSafeRedirectUrl(req, handoff ? handoff.challengeId : '');
  const backupRes = await triggerSupabaseOtp({
    supabaseUrl: SUPABASE_CONFIG.url,
    anonKey: SUPABASE_CONFIG.anonKey,
    email: verifiedEmail,
    redirectTo
  });
  return { handoff, backupRes };
}

app.use('/api/auth-code', express.json({ limit: '16kb' }));

app.get('/api/auth-code/status', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const summary = getPrimaryMailSummary(process.env);
  const backupAvailable = !!(SUPABASE_CONFIG.url && SUPABASE_CONFIG.anonKey);
  const payload = {
    ok: true,
    configured: summary.configured,
    provider: summary.provider,
    backupAvailable,
    ready24x7: summary.configured || backupAvailable
  };
  const rawRemote = String((req.socket && req.socket.remoteAddress) || '');
  const isDirectLoopback = !req.headers['x-forwarded-for'] &&
    (rawRemote === '127.0.0.1' || rawRemote === '::1' || rawRemote === '::ffff:127.0.0.1');
  if (req.query.check === '1' && isDirectLoopback) {
    const verification = await verifyMailPlans({
      env: process.env,
      createTransporter: (cfg) => nodemailer.createTransport(cfg)
    });
    payload.verified = !!verification.ok;
    payload.planId = verification.planId || null;
    if (!verification.ok && verification.reason) {
      payload.reason = verification.reason;
    }
  }
  return res.status(200).json(payload);
});

app.post('/api/auth-code/send', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const purpose = req.body && req.body.purpose === 'signup' ? 'signup' : 'login';
  const reqEmail = req.body && typeof req.body.email === 'string' ? req.body.email : '';
  const reqPassword = req.body && typeof req.body.password === 'string' ? req.body.password : '';
  const rateEmailKey = reqEmail.trim().toLowerCase() || 'token';
  if (!checkAuthCodeRate(`send:${req.ip}:${rateEmailKey}`, 25, 5 * 60 * 1000)) {
    return res.status(429).json({ ok: false, error: 'Too many code requests. Wait a few minutes and try again.' });
  }

  let accessToken = req.body && typeof req.body.access_token === 'string' ? req.body.access_token : '';
  let refreshToken = req.body && typeof req.body.refresh_token === 'string' ? req.body.refresh_token : '';
  let verifiedEmail = '';

  if (reqEmail && reqPassword) {
    const authRes = await signInSupabaseWithPassword(reqEmail, reqPassword);
    if (!authRes.ok) {
      return res.status(authRes.status || 401).json({ ok: false, error: authRes.error });
    }
    verifiedEmail = authRes.email;
    accessToken = authRes.accessToken;
    refreshToken = authRes.refreshToken;
  } else {
    if (!accessToken || !refreshToken) {
      return res.status(400).json({ ok: false, error: 'Valid login credentials required.' });
    }
    const verifiedUser = await verifySupabaseAccessToken(accessToken);
    if (!verifiedUser) {
      return res.status(401).json({ ok: false, error: 'Could not verify your login session. Please try again.' });
    }
    verifiedEmail = verifiedUser.email;
  }

  let primaryError = '';
  if (getMailProviderConfig()) {
    const created = authCodeStore.createChallenge({
      verifiedEmail,
      accessToken,
      refreshToken,
      purpose
    });
    if (!created.ok) {
      return res.status(400).json({ ok: false, error: 'Unable to start verification.' });
    }

    try {
      const sent = await sendVerificationCodeEmail({
        to: created.email,
        code: created.code,
        purpose
      });
      return res.status(200).json({
        ok: true,
        delivery: 'server-code',
        provider: sent.provider,
        challengeId: created.challengeId,
        challengeSecret: created.challengeSecret,
        email: created.email,
        expiresAt: created.expiresAt
      });
    } catch (err) {
      authCodeStore.deleteChallenge(created.challengeId);
      primaryError = err && err.message ? String(err.message) : 'Primary mail delivery failed';
      console.warn('[auth-code] primary mail send failed, falling back to backup OTP:', primaryError);
    }
  }

  // Backup 24/7 Email OTP via Supabase Auth (tokens above are NEVER returned before OTP verification)
  const { handoff, backupRes } = await sendSupabaseBackupOtp(req, verifiedEmail);
  if (backupRes.ok) {
    return res.status(200).json({
      ok: true,
      delivery: 'supabase-otp',
      email: verifiedEmail,
      challengeId: handoff ? handoff.challengeId : '',
      pollSecret: handoff ? handoff.pollSecret : '',
      expiresAt: handoff ? handoff.expiresAt : Date.now() + 10 * 60 * 1000,
      fallbackUsed: true
    });
  }

  if (backupRes.rateLimited) {
    return res.status(429).json({
      ok: false,
      code: 'OTP_RATE_LIMITED',
      error: getMailProviderConfig()
        ? `Too many verification emails sent right now. Wait a minute and try again.`
        : 'Email limit reached right now. Wait a minute and try again, or add GMAIL_USER and GMAIL_APP_PASSWORD in Secrets for instant 24/7 codes.'
    });
  }

  const detail = primaryError || backupRes.error || 'Email service temporarily unavailable.';
  return res.status(502).json({
    ok: false,
    code: 'MAIL_SEND_FAILED',
    error: `Could not send verification email (${detail}).`
  });
});

app.post('/api/auth-code/resend', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const challengeId = req.body && typeof req.body.challengeId === 'string' ? req.body.challengeId : '';
  const challengeSecret = req.body && typeof req.body.challengeSecret === 'string' ? req.body.challengeSecret : '';
  if (!checkAuthCodeRate(`resend:${req.ip}:${challengeId.slice(0, 16) || 'anon'}`, 20, 5 * 60 * 1000)) {
    return res.status(429).json({ ok: false, error: 'Too many resend requests. Wait a moment and try again.' });
  }

  const rotated = authCodeStore.rotateCodeForResend(challengeId, challengeSecret);

  if (!rotated.ok) {
    if (rotated.status === 'cooldown') {
      return res.status(429).json({
        ok: false,
        error: `Please wait ${rotated.retryAfterSec || 45}s before requesting another code.`
      });
    }
    if (rotated.status === 'unauthorized') {
      return res.status(401).json({ ok: false, error: 'Invalid verification session.' });
    }
    return res.status(410).json({ ok: false, error: 'Verification session expired. Go back and log in again.' });
  }

  let primaryError = '';
  if (getMailProviderConfig()) {
    try {
      const sent = await sendVerificationCodeEmail({
        to: rotated.email,
        code: rotated.code,
        purpose: rotated.purpose
      });
      return res.status(200).json({
        ok: true,
        delivery: 'server-code',
        provider: sent.provider,
        expiresAt: rotated.expiresAt
      });
    } catch (err) {
      primaryError = err && err.message ? String(err.message) : 'Failed to send verification email.';
      console.warn('[auth-code] primary mail resend failed, attempting backup OTP:', primaryError);
    }
  }

  // Try backup Supabase Email OTP if primary SMTP fails during resend
  const { handoff, backupRes } = await sendSupabaseBackupOtp(req, rotated.email);
  if (backupRes.ok) {
    authCodeStore.deleteChallenge(challengeId);
    return res.status(200).json({
      ok: true,
      delivery: 'supabase-otp',
      email: rotated.email,
      challengeId: handoff ? handoff.challengeId : '',
      pollSecret: handoff ? handoff.pollSecret : '',
      expiresAt: handoff ? handoff.expiresAt : rotated.expiresAt
    });
  }

  // Both failed: restore prior code & cooldown so user isn't locked out
  authCodeStore.rollbackResend(challengeId, rotated.rollbackSnapshot);
  const msg = backupRes.rateLimited
    ? 'Please wait a minute before requesting another code.'
    : (primaryError || backupRes.error || 'Failed to resend verification email.');
  return res.status(backupRes.rateLimited ? 429 : 502).json({
    ok: false,
    error: `Could not resend verification email (${msg}).`
  });
});

app.post('/api/auth-code/verify', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const challengeId = req.body && typeof req.body.challengeId === 'string' ? req.body.challengeId : '';
  if (!checkAuthCodeRate(`verify:${req.ip}:${challengeId.slice(0, 16) || 'anon'}`, 35, 5 * 60 * 1000)) {
    return res.status(429).json({ ok: false, error: 'Too many verification attempts. Please wait and try again.' });
  }

  const challengeSecret = req.body && typeof req.body.challengeSecret === 'string' ? req.body.challengeSecret : '';
  const code = req.body && typeof req.body.code === 'string' ? req.body.code : '';
  const result = authCodeStore.verifyChallenge(challengeId, challengeSecret, code);

  if (result.status === 'verified') {
    return res.status(200).json({
      ok: true,
      access_token: result.access_token,
      refresh_token: result.refresh_token
    });
  }
  if (result.status === 'invalid_code') {
    return res.status(400).json({ ok: false, error: 'Enter the 6-digit code sent to your email.' });
  }
  if (result.status === 'unauthorized' || result.status === 'invalid') {
    return res.status(401).json({ ok: false, error: 'Invalid verification session. Go back and log in again.' });
  }
  if (result.status === 'locked') {
    return res.status(429).json({ ok: false, error: 'Too many incorrect codes. Go back and log in again.' });
  }
  if (result.status === 'expired') {
    return res.status(410).json({ ok: false, error: 'Code expired. Go back and log in again for a fresh code.' });
  }
  return res.status(400).json({
    ok: false,
    error: `Incorrect code. ${result.attemptsRemaining} attempt${result.attemptsRemaining === 1 ? '' : 's'} remaining.`
  });
});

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

const PAYMENT_STORE_FILE = path.join(__dirname, '.cache', 'journal-payments.json');
const paymentStore = createPaymentStore({ filePath: PAYMENT_STORE_FILE });
const paymentRateMap = new Map();

function checkPaymentRate(key, maxPerWindow = 30, windowMs = 5 * 60 * 1000) {
  const bucketKey = String(key || 'unknown');
  const now = Date.now();
  const entry = paymentRateMap.get(bucketKey);
  if (!entry || now - entry.windowStart >= windowMs) {
    if (paymentRateMap.size > 1500) paymentRateMap.clear();
    paymentRateMap.set(bucketKey, { windowStart: now, count: 1 });
    return true;
  }
  if (entry.count >= maxPerWindow) return false;
  entry.count += 1;
  return true;
}

function getPaymentGatewayConfig() {
  const secretKey = String(
    process.env.BG_SECRET_KEY ||
    process.env.PAYMENT_SECRET_KEY ||
    process.env.CHAPA_SECRET_KEY ||
    ''
  ).trim();
  const webhookSecret = String(process.env.BG_WEBHOOK_SECRET || secretKey || '').trim();
  const rawBase = String(process.env.BG_API_BASE || '').trim();
  const apiBase = paymentLogic.validateGatewayBaseUrl(rawBase, paymentLogic.DEFAULT_GATEWAY_BASE);
  const priceEtb = paymentLogic.parsePriceEtb(process.env.BG_PRICE_ETB, paymentLogic.DEFAULT_PRICE_ETB);
  return {
    secretKey,
    webhookSecret,
    apiBase,
    priceEtb,
    currency: paymentLogic.CURRENCY,
    configured: !!(secretKey && apiBase)
  };
}

function extractBearerToken(req) {
  const authHeader = String(req.get('authorization') || '').trim();
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function resolveSafePaymentUrls(req, txRef) {
  const host = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  const rawProto = String(req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim().toLowerCase();
  const proto = rawProto === 'https' ? 'https' : 'http';
  if (!host || !/^[A-Za-z0-9.:-]+$/.test(host)) {
    return { returnUrl: '', callbackUrl: '' };
  }
  const origin = `${proto}://${host}`;
  return {
    returnUrl: `${origin}/index.html?payment=verify&tx_ref=${encodeURIComponent(txRef)}#journal`,
    callbackUrl: `${origin}/api/payments/webhook`
  };
}

async function fetchSupabaseProfileRecord(userId, userAccessToken) {
  if (!SUPABASE_CONFIG.url || !SUPABASE_CONFIG.anonKey || !userId) return null;
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const bearer = serviceKey || userAccessToken;
  const apiKey = serviceKey || SUPABASE_CONFIG.anonKey;
  if (!bearer) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const url = `${SUPABASE_CONFIG.url}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=id,email,username,full_name,plan`;
    const resp = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${bearer}`,
        Accept: 'application/json'
      }
    });
    if (!resp.ok) return null;
    const rows = await resp.json().catch(() => null);
    return Array.isArray(rows) && rows.length ? rows[0] : null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function syncSupabaseProfilePlan(userId, plan, userAccessToken) {
  if (!SUPABASE_CONFIG.url || !SUPABASE_CONFIG.anonKey || !userId) return false;
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const bearer = serviceKey || userAccessToken;
  const apiKey = serviceKey || SUPABASE_CONFIG.anonKey;
  if (!bearer) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const url = `${SUPABASE_CONFIG.url}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`;
    const resp = await fetch(url, {
      method: 'PATCH',
      signal: controller.signal,
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${bearer}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({ plan })
    });
    return resp.ok;
  } catch (e) {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function callGatewayJson(url, { method = 'GET', secretKey, body = null }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const headers = {
      Authorization: `Bearer ${secretKey}`,
      Accept: 'application/json'
    };
    if (body !== null) headers['Content-Type'] = 'application/json';
    const resp = await fetch(url, {
      method,
      signal: controller.signal,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined
    });
    const text = await resp.text();
    let json = null;
    try { json = JSON.parse(text); } catch (e) {}
    return { ok: resp.ok, status: resp.status, json, raw: text.slice(0, 400) };
  } finally {
    clearTimeout(timer);
  }
}

app.get('/api/payments/config', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const cfg = getPaymentGatewayConfig();
  return res.status(200).json({
    ok: true,
    configured: cfg.configured,
    priceEtb: cfg.priceEtb,
    currency: cfg.currency
  });
});

function isServerPrivilegedUser(email) {
  const extra = String(process.env.TV_FULL_ACCESS_EMAILS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  return paymentLogic.isPrivilegedEmail(email, extra);
}

app.get('/api/payments/status', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ ok: false, error: 'Authentication required.' });
  }
  const user = await verifySupabaseAccessToken(token);
  if (!user || !user.id) {
    return res.status(401).json({ ok: false, error: 'Invalid or expired session.' });
  }
  const cfg = getPaymentGatewayConfig();
  const profile = await fetchSupabaseProfileRecord(user.id, token);
  const profilePlan = paymentLogic.normalizePlan(profile && profile.plan);
  const serverEnt = paymentStore.getEntitlement(user.id);
  const privileged = isServerPrivilegedUser(user.email);
  const entitled = privileged || !!(serverEnt && paymentLogic.isPaidPlan(serverEnt.plan)) || paymentLogic.isPaidPlan(profilePlan);
  const effectivePlan = (privileged || profilePlan === 'owner')
    ? 'owner'
    : (entitled ? 'pro' : 'free');
  const latestPending = paymentStore.getLatestPendingForUser(user.id);

  return res.status(200).json({
    ok: true,
    entitled,
    plan: effectivePlan,
    configured: cfg.configured,
    priceEtb: cfg.priceEtb,
    currency: cfg.currency,
    txRef: (serverEnt && serverEnt.txRef) || (latestPending && latestPending.txRef) || '',
    verifiedAt: (serverEnt && serverEnt.verifiedAt) || null
  });
});

app.post('/api/payments/init', express.json({ limit: '16kb' }), async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!checkPaymentRate(`init:${req.ip}`, 25, 5 * 60 * 1000)) {
    return res.status(429).json({ ok: false, error: 'Too many checkout requests. Please wait a moment and try again.' });
  }
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ ok: false, error: 'Sign in first to unlock the journal.' });
  }
  const user = await verifySupabaseAccessToken(token);
  if (!user || !user.id) {
    return res.status(401).json({ ok: false, error: 'Session expired. Please sign in again.' });
  }

  const profile = await fetchSupabaseProfileRecord(user.id, token);
  const profilePlan = paymentLogic.normalizePlan(profile && profile.plan);
  const existingEnt = paymentStore.getEntitlement(user.id);
  const privileged = isServerPrivilegedUser(user.email);
  if (privileged || (existingEnt && paymentLogic.isPaidPlan(existingEnt.plan)) || paymentLogic.isPaidPlan(profilePlan)) {
    return res.status(200).json({
      ok: true,
      alreadyUnlocked: true,
      entitled: true,
      plan: (privileged || profilePlan === 'owner') ? 'owner' : 'pro'
    });
  }

  const cfg = getPaymentGatewayConfig();
  if (!cfg.secretKey) {
    return res.status(503).json({
      ok: false,
      code: 'PAYMENT_NOT_CONFIGURED',
      error: 'Payment gateway secret key (BG_SECRET_KEY) is not set on the server yet.'
    });
  }
  if (!cfg.apiBase) {
    return res.status(503).json({
      ok: false,
      code: 'GATEWAY_URL_INVALID',
      error: 'Payment gateway base URL (BG_API_BASE) must be a valid public HTTPS endpoint.'
    });
  }

  const randHex = crypto.randomBytes(6).toString('hex');
  const txRef = paymentLogic.buildTxRef(user.id, Date.now(), randHex);
  const { returnUrl, callbackUrl } = resolveSafePaymentUrls(req, txRef);
  const identity = paymentLogic.splitDisplayName(profile, user);

  const initPayload = {
    amount: String(cfg.priceEtb),
    currency: cfg.currency,
    email: identity.email,
    first_name: identity.firstName,
    last_name: identity.lastName,
    tx_ref: txRef,
    customization: {
      title: 'TradeVault Journal',
      description: 'Lifetime Journal Access'
    }
  };
  if (returnUrl) initPayload.return_url = returnUrl;
  if (callbackUrl) initPayload.callback_url = callbackUrl;

  try {
    const gwRes = await callGatewayJson(`${cfg.apiBase}/transaction/initialize`, {
      method: 'POST',
      secretKey: cfg.secretKey,
      body: initPayload
    });
    const checkoutUrl = paymentLogic.extractCheckoutUrl(gwRes.json, cfg.apiBase);
    if (!gwRes.ok || !checkoutUrl) {
      const gwMsg = (gwRes.json && (gwRes.json.message || gwRes.json.error)) || `Gateway HTTP ${gwRes.status}`;
      return res.status(502).json({
        ok: false,
        code: 'GATEWAY_INIT_FAILED',
        error: `Could not start checkout (${String(gwMsg).slice(0, 140)}).`
      });
    }

    paymentStore.recordPending({
      txRef,
      userId: user.id,
      email: identity.email,
      amount: cfg.priceEtb,
      currency: cfg.currency,
      checkoutUrl
    });

    return res.status(200).json({
      ok: true,
      tx_ref: txRef,
      checkout_url: checkoutUrl,
      amount: cfg.priceEtb,
      currency: cfg.currency
    });
  } catch (err) {
    return res.status(502).json({
      ok: false,
      code: 'GATEWAY_UNREACHABLE',
      error: 'Unable to reach the payment gateway right now. Please try again.'
    });
  }
});

app.post('/api/payments/verify', express.json({ limit: '16kb' }), async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!checkPaymentRate(`verify:${req.ip}`, 40, 5 * 60 * 1000)) {
    return res.status(429).json({ ok: false, error: 'Too many verification checks. Wait a moment and try again.' });
  }
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ ok: false, error: 'Authentication required.' });
  }
  const user = await verifySupabaseAccessToken(token);
  if (!user || !user.id) {
    return res.status(401).json({ ok: false, error: 'Session expired. Please sign in again.' });
  }

  const rawRef = req.body && typeof req.body.tx_ref === 'string' ? req.body.tx_ref.trim() : '';
  const pendingLatest = !rawRef ? paymentStore.getLatestPendingForUser(user.id) : null;
  const txRef = rawRef || (pendingLatest ? pendingLatest.txRef : '');
  if (!paymentLogic.isValidTxRef(txRef)) {
    return res.status(400).json({ ok: false, error: 'Valid transaction reference is required.' });
  }

  const ownership = paymentStore.verifyOwnership(txRef, user.id);
  if (!ownership.ok) {
    return res.status(403).json({ ok: false, error: 'Transaction reference does not belong to this account.' });
  }
  if (!ownership.entry && !paymentLogic.txRefMatchesUser(txRef, user.id)) {
    return res.status(403).json({ ok: false, error: 'Transaction reference cannot be verified for this account.' });
  }

  const existingEnt = paymentStore.getEntitlement(user.id);
  if (existingEnt && paymentLogic.isPaidPlan(existingEnt.plan)) {
    return res.status(200).json({
      ok: true,
      entitled: true,
      plan: existingEnt.plan,
      tx_ref: existingEnt.txRef || txRef
    });
  }

  const cfg = getPaymentGatewayConfig();
  if (!cfg.secretKey || !cfg.apiBase) {
    return res.status(503).json({
      ok: false,
      code: 'PAYMENT_NOT_CONFIGURED',
      error: 'Payment gateway is not configured on the server.'
    });
  }

  try {
    const gwRes = await callGatewayJson(`${cfg.apiBase}/transaction/verify/${encodeURIComponent(txRef)}`, {
      method: 'GET',
      secretKey: cfg.secretKey
    });
    const expectedAmount = (ownership.entry && ownership.entry.amount) || cfg.priceEtb;
    const check = paymentLogic.parseGatewayVerifyStatus(gwRes.json, expectedAmount, cfg.currency, txRef);
    if (!gwRes.ok || !check.verified) {
      return res.status(402).json({
        ok: false,
        entitled: false,
        status: check.status || 'pending',
        error: check.reason || 'Payment is not confirmed yet.'
      });
    }

    const gwEmail = String(
      (gwRes.json && gwRes.json.data && gwRes.json.data.email) ||
      (gwRes.json && gwRes.json.email) ||
      ''
    ).trim().toLowerCase();
    if (!ownership.entry && gwEmail && user.email && gwEmail !== user.email) {
      return res.status(403).json({ ok: false, error: 'Verified receipt email does not match your account.' });
    }

    paymentStore.grantEntitlement({
      userId: user.id,
      email: user.email,
      plan: 'pro',
      txRef,
      amount: check.amount,
      currency: check.currency,
      gateway: 'bg-gateway'
    });
    await syncSupabaseProfilePlan(user.id, 'pro', token);

    return res.status(200).json({
      ok: true,
      entitled: true,
      plan: 'pro',
      tx_ref: txRef
    });
  } catch (err) {
    return res.status(502).json({
      ok: false,
      error: 'Unable to confirm payment with gateway right now. Please try again.'
    });
  }
});

app.post('/api/payments/redeem', express.json({ limit: '16kb' }), async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!checkPaymentRate(`redeem:${req.ip}`, 20, 5 * 60 * 1000)) {
    return res.status(429).json({ ok: false, error: 'Too many access code attempts. Wait a moment and try again.' });
  }
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ ok: false, error: 'Sign in first to activate an access code.' });
  }
  const user = await verifySupabaseAccessToken(token);
  if (!user || !user.id) {
    return res.status(401).json({ ok: false, error: 'Session expired. Please sign in again.' });
  }

  const code = req.body && typeof req.body.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!code || code.length > 64) {
    return res.status(400).json({ ok: false, code: 'INVALID_CODE', error: 'Enter a valid access code.' });
  }

  const extraHashes = String(process.env.TV_ACCESS_CODE_HASHES || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  const result = paymentStore.redeemAccessCode({
    code,
    userId: user.id,
    email: user.email,
    extraHashes
  });

  if (result.ok) {
    await syncSupabaseProfilePlan(user.id, 'pro', token);
    return res.status(200).json({
      ok: true,
      entitled: true,
      plan: 'pro'
    });
  }

  if (result.status === 'already_used') {
    return res.status(409).json({
      ok: false,
      code: 'ALREADY_USED',
      error: 'This access code has already been redeemed.'
    });
  }

  return res.status(404).json({
    ok: false,
    code: 'CODE_NOT_FOUND',
    error: 'Invalid or already-used access code.'
  });
});

app.post('/api/payments/webhook', express.raw({ type: 'application/json', limit: '64kb' }), async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const cfg = getPaymentGatewayConfig();
  if (!cfg.webhookSecret || !cfg.secretKey || !cfg.apiBase) {
    return res.status(503).json({ ok: false, error: 'Payment gateway not configured.' });
  }
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  const sig = req.get('chapa-signature') || req.get('x-chapa-signature') || req.get('x-bg-signature') || '';
  if (!verifyWebhookHmac(rawBody, sig, cfg.webhookSecret)) {
    return res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
  }
  let payload = null;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch (e) {
    return res.status(400).json({ ok: false, error: 'Invalid webhook payload.' });
  }
  const txRef = String((payload && (payload.tx_ref || (payload.data && payload.data.tx_ref))) || '').trim();
  if (!paymentLogic.isValidTxRef(txRef)) {
    return res.status(400).json({ ok: false, error: 'Invalid tx_ref.' });
  }
  const pendingEntry = paymentStore.getPending(txRef);
  if (!pendingEntry) {
    return res.status(200).json({ ok: true, ignored: true });
  }

  try {
    const gwRes = await callGatewayJson(`${cfg.apiBase}/transaction/verify/${encodeURIComponent(txRef)}`, {
      method: 'GET',
      secretKey: cfg.secretKey
    });
    const check = paymentLogic.parseGatewayVerifyStatus(gwRes.json, pendingEntry.amount || cfg.priceEtb, cfg.currency, txRef);
    if (gwRes.ok && check.verified) {
      paymentStore.grantEntitlement({
        userId: pendingEntry.userId,
        email: pendingEntry.email,
        plan: 'pro',
        txRef,
        amount: check.amount,
        currency: check.currency,
        gateway: 'bg-gateway'
      });
      await syncSupabaseProfilePlan(pendingEntry.userId, 'pro', '');
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(502).json({ ok: false, error: 'Gateway verification failed.' });
  }
});

app.use('/api', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(404).json({ ok: false, error: 'API route not found.' });
});

app.use('/api', (err, req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ ok: false, error: 'Invalid request payload.' });
  }
  const status = err && Number.isInteger(err.status) && err.status >= 400 ? err.status : 500;
  return res.status(status).json({
    ok: false,
    error: status >= 500 ? 'Server verification error. Please try again.' : (err.message || 'Bad request.')
  });
});

const BLOCKED_BASENAMES = new Set([
  'server.js',
  'auth-handoff.js',
  'auth-code-store.js',
  'mail-delivery.js',
  'payment-store.js',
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
