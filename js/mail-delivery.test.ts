import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  stripWrappingQuotes,
  normalizeGmailUser,
  normalizeGmailAppPassword,
  buildMailPlans,
  getPrimaryMailSummary,
  isAuthCredentialError,
  isTransientMailError,
  buildSubscriptionEmail,
  sendMailWithFailover,
  verifyMailPlans,
  triggerSupabaseOtp
} = require('./mail-delivery.js');

test('normalizes Gmail Secrets with quotes, spaces, and hyphens cleanly', () => {
  assert.equal(stripWrappingQuotes(' "hello@gmail.com" '), 'hello@gmail.com');
  assert.equal(normalizeGmailUser(" 'Trader@Gmail.com' "), 'trader@gmail.com');
  assert.equal(normalizeGmailAppPassword(' "abcd efgh-ijkl mnop" '), 'abcdefghijklmnop');
});

test('buildMailPlans orders Gmail 465 SSL then Gmail 587 STARTTLS, then SMTP, then Resend', () => {
  const plans = buildMailPlans({
    GMAIL_USER: 'sender@gmail.com',
    GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
    SMTP_HOST: 'smtp.example.com',
    SMTP_USER: 'user@example.com',
    SMTP_PASS: 'secret',
    SMTP_PORT: '587',
    RESEND_API_KEY: 're_123456'
  });

  assert.equal(plans.length, 4);
  assert.deepEqual(
    plans.map((p: { id: string }) => p.id),
    ['gmail-465', 'gmail-587', 'smtp-587', 'resend-api']
  );
  assert.equal(plans[0].secure, true);
  assert.equal(plans[1].secure, false);
  assert.equal(plans[1].requireTLS, true);
  assert.equal(plans[0].pass, 'abcdefghijklmnop');

  const summary = getPrimaryMailSummary({ GMAIL_USER: 'a@gmail.com', GMAIL_APP_PASSWORD: 'xxxx xxxx xxxx xxxx' });
  assert.deepEqual(summary, { configured: true, provider: 'gmail', planCount: 2 });
  assert.deepEqual(getPrimaryMailSummary({}), { configured: false, provider: null, planCount: 0 });
});

test('sendMailWithFailover retries transient errors and fails over from port 465 to port 587', async () => {
  const triedPorts: number[] = [];
  const res = await sendMailWithFailover({
    to: 'trader@example.com',
    subject: 'Code',
    text: '123456',
    html: '<p>123456</p>',
    env: {
      GMAIL_USER: 'sender@gmail.com',
      GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop'
    },
    sleep: async () => {},
    createTransporter: (cfg: { port: number }) => ({
      sendMail: async () => {
        triedPorts.push(cfg.port);
        if (cfg.port === 465) {
          const err = new Error('Connection timeout') as Error & { code?: string };
          err.code = 'ETIMEDOUT';
          throw err;
        }
        return { messageId: 'ok-587' };
      },
      close: () => {}
    })
  });

  assert.equal(res.provider, 'gmail');
  assert.equal(res.planId, 'gmail-587');
  assert.deepEqual(triedPorts, [465, 465, 587]);
});

test('sendMailWithFailover skips redundant Gmail port on explicit EAUTH and fails over to Resend', async () => {
  const triedPlans: string[] = [];
  const res = await sendMailWithFailover({
    to: 'trader@example.com',
    subject: 'Code',
    text: '123456',
    html: '<p>123456</p>',
    env: {
      GMAIL_USER: 'sender@gmail.com',
      GMAIL_APP_PASSWORD: 'bad-password',
      RESEND_API_KEY: 're_backup_key'
    },
    sleep: async () => {},
    createTransporter: (cfg: { port: number }) => ({
      sendMail: async () => {
        triedPlans.push(`gmail-${cfg.port}`);
        const err = new Error('535-5.7.8 Username and Password not accepted') as Error & {
          code?: string;
          responseCode?: number;
        };
        err.code = 'EAUTH';
        err.responseCode = 535;
        assert.equal(isAuthCredentialError(err), true);
        assert.equal(isTransientMailError(err), false);
        throw err;
      },
      close: () => {}
    }),
    fetchImpl: async (url: string) => {
      triedPlans.push(`fetch:${url}`);
      return new Response(JSON.stringify({ id: 'resend_ok' }), { status: 200 });
    }
  });

  assert.equal(res.provider, 'resend');
  assert.equal(res.planId, 'resend-api');
  assert.deepEqual(triedPlans, ['gmail-465', 'fetch:https://api.resend.com/emails']);
});

test('triggerSupabaseOtp sends create_user=false with redirect_to and surfaces rate limits', async () => {
  let seenUrl = '';
  let seenBody = '';
  const okRes = await triggerSupabaseOtp({
    supabaseUrl: 'https://demo.supabase.co/',
    anonKey: 'anon-key-123',
    email: 'Trader@Example.com',
    redirectTo: 'https://app.example.com/auth.html?confirm=abc',
    fetchImpl: async (url: string, init?: RequestInit) => {
      seenUrl = url;
      seenBody = String(init && init.body ? init.body : '');
      return new Response('{}', { status: 200 });
    }
  });

  assert.equal(okRes.ok, true);
  assert.equal(
    seenUrl,
    'https://demo.supabase.co/auth/v1/otp?redirect_to=https%3A%2F%2Fapp.example.com%2Fauth.html%3Fconfirm%3Dabc'
  );
  assert.deepEqual(JSON.parse(seenBody), {
    email: 'trader@example.com',
    create_user: false
  });

  const limitedRes = await triggerSupabaseOtp({
    supabaseUrl: 'https://demo.supabase.co',
    anonKey: 'anon-key-123',
    email: 'trader@example.com',
    fetchImpl: async () =>
      new Response(JSON.stringify({ msg: 'For security purposes, you can only request this after 45 seconds' }), {
        status: 429
      })
  });
  assert.equal(limitedRes.ok, false);
  assert.equal(limitedRes.rateLimited, true);
});

test('verifyMailPlans verifies working port on failover and stops on explicit EAUTH', async () => {
  const checkedPorts: number[] = [];
  const okCheck = await verifyMailPlans({
    env: { GMAIL_USER: 'sender@gmail.com', GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop' },
    createTransporter: (cfg: { port: number }) => ({
      verify: async () => {
        checkedPorts.push(cfg.port);
        if (cfg.port === 465) {
          const err = new Error('Timed out') as Error & { code?: string };
          err.code = 'ETIMEDOUT';
          throw err;
        }
        return true;
      },
      close: () => {}
    })
  });
  assert.equal(okCheck.ok, true);
  assert.equal(okCheck.planId, 'gmail-587');
  assert.deepEqual(checkedPorts, [465, 587]);

  const badCredCheck = await verifyMailPlans({
    env: { GMAIL_USER: 'sender@gmail.com', GMAIL_APP_PASSWORD: 'wrong' },
    createTransporter: () => ({
      verify: async () => {
        const err = new Error('Username and Password not accepted') as Error & {
          code?: string;
          responseCode?: number;
        };
        err.code = 'EAUTH';
        err.responseCode = 535;
        throw err;
      },
      close: () => {}
    })
  });
  assert.equal(badCredCheck.ok, false);
  assert.match(badCredCheck.reason || '', /credentials rejected/i);
});

test('buildSubscriptionEmail formats clean escaped HTML and no-reply envelope sends Auto-Submitted + Reply-To headers', async () => {
  const emailContent = buildSubscriptionEmail({
    firstName: 'Abenezer <VIP>',
    email: 'abenielllll@gmail.com',
    billingCycle: 'quarterly',
    amount: 2.55,
    currency: 'ETB',
    expiresAt: Date.UTC(2027, 2, 17),
    txRef: 'tvj-1234-abc',
    appUrl: 'https://tradevault.example/#dashboard'
  });

  assert.equal(emailContent.subject, 'Welcome to TradeVault Pro — Subscription Active');
  assert.match(emailContent.html, /Abenezer &lt;VIP&gt;/);
  assert.doesNotMatch(emailContent.html, /<VIP>/);
  assert.match(emailContent.html, /3 Months · Pro Access \(15% off\)/);
  assert.match(emailContent.html, /2\.55 ETB/);
  assert.match(emailContent.html, /Mar 17, 2027 \(UTC\)/);
  assert.match(emailContent.html, /tvj-1234-abc/);
  assert.match(emailContent.html, /Open TradeVault Dashboard/);
  assert.match(emailContent.html, /#dashboard/);
  assert.match(emailContent.html, /no-reply/i);
  assert.match(emailContent.text, /do not reply/i);

  let sentMsg: Record<string, unknown> | null = null;
  await sendMailWithFailover({
    to: 'abenielllll@gmail.com',
    subject: emailContent.subject,
    text: emailContent.text,
    html: emailContent.html,
    noReply: true,
    env: {
      GMAIL_USER: 'sender@gmail.com',
      GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop'
    },
    createTransporter: () => ({
      sendMail: async (msg: Record<string, unknown>) => {
        sentMsg = msg;
        return { messageId: 'sub-1' };
      },
      close: () => {}
    })
  });

  assert.ok(sentMsg);
  assert.equal((sentMsg as Record<string, unknown>).from, 'TradeVault (No-Reply) <sender@gmail.com>');
  assert.equal((sentMsg as Record<string, unknown>).replyTo, 'no-reply@tradevault.app');
  assert.deepEqual((sentMsg as Record<string, unknown>).headers, {
    'Auto-Submitted': 'auto-generated',
    'X-Auto-Response-Suppress': 'All'
  });
});

