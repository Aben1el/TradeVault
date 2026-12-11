const crypto = require('crypto');

const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 45 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;
const MAX_CHALLENGES = 500;

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

function isValidEmail(raw) {
  const email = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function normalizeSixDigitCode(raw) {
  return String(raw || '').replace(/[\s-]+/g, '').trim();
}

function isValidSixDigitCode(raw) {
  return /^\d{6}$/.test(normalizeSixDigitCode(raw));
}

function sha256Hex(raw) {
  return crypto.createHash('sha256').update(String(raw || '')).digest('hex');
}

function hmacCodeHash(salt, code) {
  return crypto.createHmac('sha256', String(salt)).update(String(code)).digest('hex');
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

function generateSixDigitCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function createAuthCodeStore(options = {}) {
  const nowFn = typeof options.now === 'function' ? options.now : () => Date.now();
  const ttlMs = options.ttlMs || CODE_TTL_MS;
  const resendCooldownMs = options.resendCooldownMs || RESEND_COOLDOWN_MS;
  const maxAttempts = options.maxAttempts || MAX_VERIFY_ATTEMPTS;
  const maxEntries = options.maxEntries || MAX_CHALLENGES;
  const codeGen = typeof options.generateCode === 'function' ? options.generateCode : generateSixDigitCode;
  const entries = new Map();
  const lastEmailSendAt = new Map();

  function prune() {
    const now = nowFn();
    for (const [id, entry] of entries.entries()) {
      if (!entry || entry.expiresAt <= now) {
        entries.delete(id);
      }
    }
    for (const [email, sentAt] of lastEmailSendAt.entries()) {
      if (now - sentAt > ttlMs) {
        lastEmailSendAt.delete(email);
      }
    }
    while (entries.size >= maxEntries) {
      const oldestKey = entries.keys().next().value;
      if (!oldestKey) break;
      entries.delete(oldestKey);
    }
  }

  function createChallenge({ verifiedEmail, accessToken, refreshToken, purpose }) {
    const email = normalizeEmail(verifiedEmail);
    if (!isValidEmail(email)) return { ok: false, reason: 'invalid_email' };
    if (typeof accessToken !== 'string' || accessToken.length < 20 || accessToken.length > 8192) {
      return { ok: false, reason: 'invalid_token' };
    }
    if (typeof refreshToken !== 'string' || refreshToken.length < 6 || refreshToken.length > 4096) {
      return { ok: false, reason: 'invalid_token' };
    }

    prune();
    const now = nowFn();

    // Remove any superseded active challenges for the same email to keep store tight
    for (const [id, existing] of entries.entries()) {
      if (existing.email === email) {
        entries.delete(id);
      }
    }

    const challengeId = crypto.randomBytes(16).toString('hex');
    const challengeSecret = crypto.randomBytes(32).toString('hex');
    const codeSalt = crypto.randomBytes(16).toString('hex');
    const code = String(codeGen()).padStart(6, '0').slice(0, 6);

    entries.set(challengeId, {
      challengeId,
      email,
      purpose: purpose === 'signup' ? 'signup' : 'login',
      secretHash: sha256Hex(challengeSecret),
      codeSalt,
      codeHash: hmacCodeHash(codeSalt, code),
      attempts: 0,
      createdAt: now,
      lastSentAt: now,
      expiresAt: now + ttlMs,
      session: {
        access_token: accessToken,
        refresh_token: refreshToken
      }
    });
    lastEmailSendAt.set(email, now);

    return {
      ok: true,
      challengeId,
      challengeSecret,
      email,
      code,
      expiresAt: now + ttlMs
    };
  }

  function rotateCodeForResend(challengeId, challengeSecret) {
    if (typeof challengeId !== 'string' || typeof challengeSecret !== 'string') {
      return { ok: false, status: 'invalid' };
    }
    prune();
    const entry = entries.get(challengeId.trim());
    if (!entry) return { ok: false, status: 'expired' };
    if (!safeEqualHex(sha256Hex(challengeSecret), entry.secretHash)) {
      return { ok: false, status: 'unauthorized' };
    }

    const now = nowFn();
    const lastSent = Math.max(entry.lastSentAt || 0, lastEmailSendAt.get(entry.email) || 0);
    const remainingMs = resendCooldownMs - (now - lastSent);
    if (remainingMs > 0) {
      return {
        ok: false,
        status: 'cooldown',
        retryAfterSec: Math.ceil(remainingMs / 1000)
      };
    }

    const prevLastEmailSentAt = lastEmailSendAt.get(entry.email);
    const rollbackSnapshot = {
      codeSalt: entry.codeSalt,
      codeHash: entry.codeHash,
      attempts: entry.attempts,
      lastSentAt: entry.lastSentAt,
      expiresAt: entry.expiresAt,
      prevLastEmailSentAt
    };

    const newSalt = crypto.randomBytes(16).toString('hex');
    const newCode = String(codeGen()).padStart(6, '0').slice(0, 6);
    entry.codeSalt = newSalt;
    entry.codeHash = hmacCodeHash(newSalt, newCode);
    entry.attempts = 0;
    entry.lastSentAt = now;
    entry.expiresAt = now + ttlMs;
    lastEmailSendAt.set(entry.email, now);

    return {
      ok: true,
      status: 'rotated',
      email: entry.email,
      purpose: entry.purpose,
      code: newCode,
      expiresAt: entry.expiresAt,
      rollbackSnapshot
    };
  }

  function rollbackResend(challengeId, snapshot) {
    if (typeof challengeId !== 'string' || !snapshot) return false;
    const entry = entries.get(challengeId.trim());
    if (!entry) return false;
    entry.codeSalt = snapshot.codeSalt;
    entry.codeHash = snapshot.codeHash;
    entry.attempts = snapshot.attempts;
    entry.lastSentAt = snapshot.lastSentAt;
    entry.expiresAt = snapshot.expiresAt;
    if (typeof snapshot.prevLastEmailSentAt === 'number') {
      lastEmailSendAt.set(entry.email, snapshot.prevLastEmailSentAt);
    } else {
      lastEmailSendAt.delete(entry.email);
    }
    return true;
  }

  function verifyChallenge(challengeId, challengeSecret, rawCode) {
    if (typeof challengeId !== 'string' || typeof challengeSecret !== 'string') {
      return { status: 'invalid' };
    }
    const code = normalizeSixDigitCode(rawCode);
    if (!isValidSixDigitCode(code)) {
      return { status: 'invalid_code' };
    }
    prune();
    const entry = entries.get(challengeId.trim());
    if (!entry) return { status: 'expired' };
    if (!safeEqualHex(sha256Hex(challengeSecret), entry.secretHash)) {
      return { status: 'unauthorized' };
    }

    const candidateHash = hmacCodeHash(entry.codeSalt, code);
    if (!safeEqualHex(candidateHash, entry.codeHash)) {
      entry.attempts += 1;
      if (entry.attempts >= maxAttempts) {
        entries.delete(entry.challengeId);
        return { status: 'locked' };
      }
      return {
        status: 'mismatch',
        attemptsRemaining: maxAttempts - entry.attempts
      };
    }

    const session = entry.session;
    entries.delete(entry.challengeId);
    return {
      status: 'verified',
      email: entry.email,
      access_token: session.access_token,
      refresh_token: session.refresh_token
    };
  }

  function deleteChallenge(challengeId) {
    if (typeof challengeId === 'string') {
      entries.delete(challengeId.trim());
    }
  }

  return {
    createChallenge,
    rotateCodeForResend,
    rollbackResend,
    verifyChallenge,
    deleteChallenge,
    size: () => entries.size
  };
}

module.exports = {
  createAuthCodeStore,
  normalizeEmail,
  isValidEmail,
  normalizeSixDigitCode,
  isValidSixDigitCode,
  generateSixDigitCode
};
