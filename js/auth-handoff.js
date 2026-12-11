const crypto = require('crypto');

const CHALLENGE_TTL_MS = 3 * 60 * 1000;
const CONFIRMED_TTL_MS = 60 * 1000;
const MAX_PENDING_ENTRIES = 500;

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

function isValidEmail(raw) {
  const email = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function sha256Hex(raw) {
  return crypto.createHash('sha256').update(String(raw || '')).digest('hex');
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch (e) {
    return false;
  }
}

function createAuthHandoffStore(options = {}) {
  const nowFn = typeof options.now === 'function' ? options.now : () => Date.now();
  const challengeTtlMs = options.challengeTtlMs || CHALLENGE_TTL_MS;
  const confirmedTtlMs = options.confirmedTtlMs || CONFIRMED_TTL_MS;
  const maxEntries = options.maxEntries || MAX_PENDING_ENTRIES;
  const entries = new Map();

  function prune() {
    const now = nowFn();
    for (const [id, entry] of entries.entries()) {
      if (!entry || entry.expiresAt <= now) {
        entries.delete(id);
      }
    }
    while (entries.size >= maxEntries) {
      const oldestKey = entries.keys().next().value;
      if (!oldestKey) break;
      entries.delete(oldestKey);
    }
  }

  function createChallenge(rawEmail) {
    const email = normalizeEmail(rawEmail);
    if (!isValidEmail(email)) return null;
    prune();
    const challengeId = crypto.randomBytes(16).toString('hex');
    const pollSecret = crypto.randomBytes(32).toString('hex');
    const now = nowFn();
    entries.set(challengeId, {
      challengeId,
      email,
      pollSecretHash: sha256Hex(pollSecret),
      status: 'pending',
      createdAt: now,
      expiresAt: now + challengeTtlMs,
      session: null
    });
    return { challengeId, pollSecret, expiresAt: now + challengeTtlMs };
  }

  function completeChallenge({ challengeId, verifiedEmail, accessToken, refreshToken }) {
    const email = normalizeEmail(verifiedEmail);
    if (!isValidEmail(email)) return { matched: false, reason: 'invalid_email' };
    if (typeof accessToken !== 'string' || accessToken.length < 20 || accessToken.length > 8192) {
      return { matched: false, reason: 'invalid_token' };
    }
    if (typeof refreshToken !== 'string' || refreshToken.length < 6 || refreshToken.length > 4096) {
      return { matched: false, reason: 'invalid_token' };
    }
    prune();

    let target = null;
    if (challengeId && typeof challengeId === 'string') {
      const candidate = entries.get(challengeId.trim());
      if (candidate && candidate.status === 'pending' && candidate.email === email) {
        target = candidate;
      }
    }

    if (!target) {
      // Fallback if redirect stripped query param: match newest pending challenge for this exact verified email
      let newest = null;
      for (const entry of entries.values()) {
        if (entry.status === 'pending' && entry.email === email) {
          if (!newest || entry.createdAt >= newest.createdAt) {
            newest = entry;
          }
        }
      }
      target = newest;
    }

    if (!target) {
      return { matched: false, reason: 'not_found' };
    }

    const now = nowFn();
    target.status = 'confirmed';
    target.session = {
      access_token: accessToken,
      refresh_token: refreshToken
    };
    target.expiresAt = Math.min(target.expiresAt, now + confirmedTtlMs);
    return { matched: true, challengeId: target.challengeId };
  }

  function pollChallenge(challengeId, pollSecret) {
    if (typeof challengeId !== 'string' || typeof pollSecret !== 'string') {
      return { status: 'invalid' };
    }
    prune();
    const entry = entries.get(challengeId.trim());
    if (!entry) return { status: 'expired' };
    const providedHash = sha256Hex(pollSecret);
    if (!safeEqualHex(providedHash, entry.pollSecretHash)) {
      return { status: 'unauthorized' };
    }
    if (entry.status !== 'confirmed' || !entry.session) {
      return { status: 'pending' };
    }
    const session = entry.session;
    entries.delete(entry.challengeId);
    return {
      status: 'confirmed',
      access_token: session.access_token,
      refresh_token: session.refresh_token
    };
  }

  return {
    createChallenge,
    completeChallenge,
    pollChallenge,
    size: () => entries.size
  };
}

module.exports = {
  createAuthHandoffStore,
  normalizeEmail,
  isValidEmail
};
