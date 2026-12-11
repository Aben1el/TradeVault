function stripWrappingQuotes(raw) {
  const s = String(raw || '').trim();
  if (
    (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    return s.slice(1, -1).trim();
  }
  return s;
}

function normalizeGmailUser(raw) {
  return stripWrappingQuotes(raw).toLowerCase();
}

function normalizeGmailAppPassword(raw) {
  return stripWrappingQuotes(raw).replace(/[\s-]+/g, '').trim();
}

function buildMailPlans(env = process.env) {
  const source = env || {};
  const plans = [];
  const customFrom = stripWrappingQuotes(source.EMAIL_FROM || '');

  const gmailUser = normalizeGmailUser(source.GMAIL_USER);
  const gmailPass = normalizeGmailAppPassword(source.GMAIL_APP_PASSWORD);
  if (gmailUser && gmailPass) {
    const from = customFrom || `TradeVault <${gmailUser}>`;
    plans.push({
      id: 'gmail-465',
      provider: 'gmail',
      transport: 'smtp',
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      requireTLS: false,
      user: gmailUser,
      pass: gmailPass,
      from
    });
    plans.push({
      id: 'gmail-587',
      provider: 'gmail',
      transport: 'smtp',
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      requireTLS: true,
      user: gmailUser,
      pass: gmailPass,
      from
    });
  }

  const smtpHost = stripWrappingQuotes(source.SMTP_HOST || '');
  const smtpUser = stripWrappingQuotes(source.SMTP_USER || '');
  const smtpPass = stripWrappingQuotes(source.SMTP_PASS || '');
  if (smtpHost && smtpUser && smtpPass) {
    const port = parseInt(String(source.SMTP_PORT || '465'), 10) || 465;
    plans.push({
      id: `smtp-${port}`,
      provider: 'smtp',
      transport: 'smtp',
      host: smtpHost,
      port,
      secure: port === 465,
      requireTLS: port === 587,
      user: smtpUser,
      pass: smtpPass,
      from: customFrom || `TradeVault <${smtpUser}>`
    });
  }

  const resendKey = stripWrappingQuotes(source.RESEND_API_KEY || '');
  if (resendKey) {
    plans.push({
      id: 'resend-api',
      provider: 'resend',
      transport: 'resend',
      apiKey: resendKey,
      from: customFrom || 'TradeVault <onboarding@resend.dev>'
    });
  }

  return plans;
}

function getPrimaryMailSummary(env = process.env) {
  const plans = buildMailPlans(env);
  return {
    configured: plans.length > 0,
    provider: plans.length > 0 ? plans[0].provider : null,
    planCount: plans.length
  };
}

function isAuthCredentialError(err) {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const respCode = Number(err.responseCode || 0);
  const msg = String(err.message || '').toLowerCase();
  return (
    code === 'EAUTH' ||
    respCode === 535 ||
    respCode === 534 ||
    msg.includes('username and password not accepted') ||
    msg.includes('invalid login') ||
    msg.includes('badcredentials') ||
    msg.includes('application-specific password required')
  );
}

function isTransientMailError(err) {
  if (!err) return false;
  if (isAuthCredentialError(err)) return false;
  const code = String(err.code || '').toUpperCase();
  const respCode = Number(err.responseCode || 0);
  const msg = String(err.message || '').toLowerCase();
  if (['ETIMEDOUT', 'ECONNRESET', 'ESOCKET', 'EAI_AGAIN', 'ENOTFOUND', 'EHOSTUNREACH', 'ECONNREFUSED', 'EPIPE'].includes(code)) {
    return true;
  }
  if (respCode >= 400 && respCode < 500) {
    return true;
  }
  return (
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('socket') ||
    msg.includes('abort') ||
    msg.includes('temporarily') ||
    msg.includes('try again') ||
    msg.includes('rate limit') ||
    msg.includes('http 429') ||
    msg.includes('http 5')
  );
}

function classifyMailError(err) {
  if (!err) return 'Email delivery unavailable';
  if (err.code === 'MAILER_NOT_CONFIGURED') return 'Email sender not configured';
  if (isAuthCredentialError(err)) return 'Email sender credentials rejected';
  const msg = String(err.message || '').toLowerCase();
  if (msg.includes('daily user sending quota') || msg.includes('limit exceeded') || Number(err.responseCode) === 550) {
    return 'Daily email sending quota reached';
  }
  if (isTransientMailError(err)) return 'Temporary mail network timeout';
  return String(err.message || 'Failed to send verification email');
}

async function sendViaPlan(plan, { to, subject, text, html }, deps) {
  if (plan.transport === 'resend') {
    const fetchImpl = deps.fetchImpl;
    if (typeof fetchImpl !== 'function') {
      throw new Error('Fetch implementation unavailable for Resend.');
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
    try {
      const resp = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        signal: controller ? controller.signal : undefined,
        headers: {
          Authorization: `Bearer ${plan.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: plan.from,
          to: [to],
          subject,
          text,
          html
        })
      });
      if (!resp.ok) {
        let detail = `Resend HTTP ${resp.status}`;
        try {
          const body = await resp.json();
          if (body && body.message) detail = String(body.message);
        } catch (e) {}
        const err = new Error(detail);
        err.responseCode = resp.status;
        throw err;
      }
      return { provider: plan.provider, planId: plan.id };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  const createTransporter = deps.createTransporter;
  if (typeof createTransporter !== 'function') {
    throw new Error('SMTP transporter unavailable.');
  }
  const transporter = createTransporter({
    host: plan.host,
    port: plan.port,
    secure: plan.secure,
    requireTLS: !!plan.requireTLS,
    auth: {
      user: plan.user,
      pass: plan.pass
    },
    connectionTimeout: 9000,
    greetingTimeout: 9000,
    socketTimeout: 11000
  });
  try {
    await transporter.sendMail({
      from: plan.from,
      to,
      subject,
      text,
      html
    });
    return { provider: plan.provider, planId: plan.id };
  } finally {
    if (transporter && typeof transporter.close === 'function') {
      try { transporter.close(); } catch (e) {}
    }
  }
}

async function sendMailWithFailover(options) {
  const {
    to,
    subject,
    text,
    html,
    env = process.env,
    createTransporter,
    fetchImpl = typeof fetch === 'function' ? fetch : null,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  } = options || {};

  const plans = buildMailPlans(env);
  if (plans.length === 0) {
    const err = new Error('Email sender is not configured yet.');
    err.code = 'MAILER_NOT_CONFIGURED';
    throw err;
  }

  const attempts = [];
  let skipGmailAuth = false;

  for (const plan of plans) {
    if (skipGmailAuth && plan.provider === 'gmail') {
      continue;
    }

    const maxTriesForPlan = plan.transport === 'smtp' ? 2 : 2;
    for (let attempt = 1; attempt <= maxTriesForPlan; attempt++) {
      try {
        const res = await sendViaPlan(
          plan,
          { to, subject, text, html },
          { createTransporter, fetchImpl }
        );
        return {
          ...res,
          attempts: attempts.length + 1
        };
      } catch (err) {
        attempts.push({ planId: plan.id, attempt, reason: classifyMailError(err) });
        if (isAuthCredentialError(err)) {
          if (plan.provider === 'gmail') skipGmailAuth = true;
          break;
        }
        if (attempt < maxTriesForPlan && isTransientMailError(err)) {
          await sleep(250 * attempt);
          continue;
        }
        break;
      }
    }
  }

  const lastReason = attempts.length ? attempts[attempts.length - 1].reason : 'Failed to deliver email';
  const err = new Error(lastReason);
  err.code = 'MAIL_SEND_FAILED';
  err.attempts = attempts;
  throw err;
}

async function triggerSupabaseOtp({
  supabaseUrl,
  anonKey,
  email,
  redirectTo,
  fetchImpl = typeof fetch === 'function' ? fetch : null
}) {
  const cleanUrl = String(supabaseUrl || '').replace(/\/+$/, '');
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanUrl || !anonKey || !cleanEmail || typeof fetchImpl !== 'function') {
    return { ok: false, status: 503, error: 'Backup verification service is not configured.' };
  }

  const endpoint = redirectTo
    ? `${cleanUrl}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`
    : `${cleanUrl}/auth/v1/otp`;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
  try {
    const resp = await fetchImpl(endpoint, {
      method: 'POST',
      signal: controller ? controller.signal : undefined,
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        email: cleanEmail,
        create_user: false
      })
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok) {
      const msg = (data && (data.error_description || data.msg || data.message || data.error))
        || `Verification email service returned HTTP ${resp.status}`;
      return {
        ok: false,
        status: resp.status,
        rateLimited: resp.status === 429 || String(msg).toLowerCase().includes('rate limit') || String(msg).toLowerCase().includes('security purposes'),
        error: String(msg)
      };
    }
    return { ok: true, email: cleanEmail };
  } catch (e) {
    return {
      ok: false,
      status: 502,
      error: 'Could not reach verification email service. Please try again.'
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function verifyMailPlans({
  env = process.env,
  createTransporter
} = {}) {
  const plans = buildMailPlans(env);
  if (plans.length === 0) {
    return { ok: false, configured: false, reason: 'Email sender not configured' };
  }

  const attempts = [];
  for (const plan of plans) {
    if (plan.transport === 'resend') {
      return { ok: true, configured: true, provider: plan.provider, planId: plan.id };
    }
    if (typeof createTransporter !== 'function') {
      attempts.push({ planId: plan.id, reason: 'SMTP transporter unavailable' });
      continue;
    }
    const transporter = createTransporter({
      host: plan.host,
      port: plan.port,
      secure: plan.secure,
      requireTLS: !!plan.requireTLS,
      auth: {
        user: plan.user,
        pass: plan.pass
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 9000
    });
    try {
      await transporter.verify();
      return {
        ok: true,
        configured: true,
        provider: plan.provider,
        planId: plan.id
      };
    } catch (err) {
      const reason = classifyMailError(err);
      attempts.push({ planId: plan.id, reason });
      if (isAuthCredentialError(err) && plan.provider === 'gmail') {
        break;
      }
    } finally {
      if (transporter && typeof transporter.close === 'function') {
        try { transporter.close(); } catch (e) {}
      }
    }
  }

  return {
    ok: false,
    configured: true,
    provider: plans[0].provider,
    reason: attempts.length ? attempts[attempts.length - 1].reason : 'Verification failed',
    attempts
  };
}

module.exports = {
  stripWrappingQuotes,
  normalizeGmailUser,
  normalizeGmailAppPassword,
  buildMailPlans,
  getPrimaryMailSummary,
  isAuthCredentialError,
  isTransientMailError,
  classifyMailError,
  sendMailWithFailover,
  verifyMailPlans,
  triggerSupabaseOtp
};
