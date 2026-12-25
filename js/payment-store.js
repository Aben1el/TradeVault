const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PENDING_ENTRIES = 4000;

const DEFAULT_ACCESS_CODE_HASHES = [
    '8c90297c348a497b516dc593d30df59e60b52028e801cff288afa1b56bb8c5d7',
    '835df6531416a8770037a3acdde8733a60d16aa9d2bf3316401b5def1d5b506d',
    '30322c0f43c740dbc7f931651e9cf39226d3987ce943edbd1e8e2825056f8a9d',
    '85bf0d4912155e5c79366881fdebcfba6403ee2329e66a67e1f03a6548525efb',
    '91ce4e38317d684d4b643b91dbe878d47f24f01e087b907f8d795bd27cfc421b',
    '78a0c7a35e942361949b8382715dcace11a88a30f71408efa86a0c99d6e243ff',
    '3e811903f6d16f8f9f2e89352aa0fcd79f8b4b9151b0d56f5538f1fa32b98202',
    'ef84793a2e71bde3a3ff0038ebf082da939d967dc4a608a744faf6d7714ea9d1',
    '5fd99b0dbceb7e34e950fadf8b2bce80fa956122e444871f3769f8ec9f3b9e98',
    '230e2ff448f447f98b15bae93e46cd4532037f108816f442d0636c3337280438'
];

function normalizeAccessCode(raw) {
    return String(raw || '').trim().toUpperCase();
}

function hashAccessCode(raw) {
    const clean = normalizeAccessCode(raw);
    if (!clean) return '';
    return crypto.createHash('sha256').update(clean, 'utf8').digest('hex');
}

function createPaymentStore({ filePath = '', now = () => Date.now(), allowedCodeHashes = DEFAULT_ACCESS_CODE_HASHES } = {}) {
    const pending = new Map();
    const entitled = new Map();
    const redeemedCodes = new Map();
    const consumedTxRefs = new Map();
    const validHashes = Array.isArray(allowedCodeHashes)
        ? allowedCodeHashes.map(h => String(h || '').trim().toLowerCase()).filter(h => /^[0-9a-f]{64}$/.test(h))
        : [];

    function load() {
        if (!filePath) return;
        try {
            if (!fs.existsSync(filePath)) return;
            const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
            if (raw && Array.isArray(raw.pending)) {
                const cur = now();
                for (const item of raw.pending) {
                    if (item && item.txRef && item.userId && cur - Number(item.createdAt || 0) < PENDING_TTL_MS) {
                        pending.set(item.txRef, item);
                    }
                }
            }
            if (raw && Array.isArray(raw.entitled)) {
                for (const item of raw.entitled) {
                    if (item && item.userId && item.plan) {
                        entitled.set(String(item.userId), item);
                        if (item.txRef) {
                            consumedTxRefs.set(String(item.txRef), {
                                txRef: String(item.txRef),
                                userId: String(item.userId),
                                consumedAt: Number(item.verifiedAt) || now(),
                                amount: Number(item.amount) || 0,
                                currency: String(item.currency || 'ETB').toUpperCase(),
                                billingCycle: String(item.billingCycle || 'monthly'),
                                gateway: String(item.gateway || 'gateway')
                            });
                        }
                    }
                }
            }
            if (raw && Array.isArray(raw.consumedTxRefs)) {
                for (const item of raw.consumedTxRefs) {
                    if (item && item.txRef && item.userId) {
                        consumedTxRefs.set(String(item.txRef), item);
                    }
                }
            }
            if (raw && Array.isArray(raw.redeemedCodes)) {
                for (const item of raw.redeemedCodes) {
                    if (item && item.codeHash && item.userId) {
                        redeemedCodes.set(String(item.codeHash), item);
                    }
                }
            }
        } catch (e) {
            // Ignore corrupt store file and start clean in memory
        }
    }

    function persist() {
        if (!filePath) return;
        try {
            const dir = path.dirname(filePath);
            fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
            const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
            const snapshot = {
                updatedAt: now(),
                pending: Array.from(pending.values()),
                entitled: Array.from(entitled.values()),
                consumedTxRefs: Array.from(consumedTxRefs.values()),
                redeemedCodes: Array.from(redeemedCodes.values())
            };
            fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2), { encoding: 'utf8', mode: 0o600 });
            fs.renameSync(tmp, filePath);
        } catch (e) {
            // Non-fatal persistence failure; state remains in memory
        }
    }

    function prunePending() {
        const cur = now();
        for (const [ref, entry] of pending.entries()) {
            if (cur - Number(entry.createdAt || 0) >= PENDING_TTL_MS) {
                pending.delete(ref);
            }
        }
        while (pending.size > MAX_PENDING_ENTRIES) {
            const oldestKey = pending.keys().next().value;
            if (!oldestKey) break;
            pending.delete(oldestKey);
        }
    }

    function recordPending({ txRef, userId, email, amount, currency, billingCycle = 'monthly', durationDays = 30, checkoutUrl }) {
        prunePending();
        const entry = {
            txRef: String(txRef),
            userId: String(userId),
            email: String(email || '').trim().toLowerCase(),
            amount: Number(amount) || 0,
            currency: String(currency || 'ETB').toUpperCase(),
            billingCycle: String(billingCycle || 'monthly'),
            durationDays: Number(durationDays) > 0 ? Number(durationDays) : 30,
            checkoutUrl: String(checkoutUrl || ''),
            createdAt: now()
        };
        pending.set(entry.txRef, entry);
        persist();
        return entry;
    }

    function getPending(txRef) {
        prunePending();
        return pending.get(String(txRef || '')) || null;
    }

    function getConsumedTxRef(txRef) {
        const ref = String(txRef || '').trim();
        if (!ref) return null;
        return consumedTxRefs.get(ref) || null;
    }

    function verifyOwnership(txRef, userId) {
        const ref = String(txRef || '');
        const uid = String(userId || '');
        if (!ref || !uid) return { ok: false, reason: 'missing_identity' };

        const consumed = consumedTxRefs.get(ref);
        if (consumed) {
            if (consumed.userId !== uid) return { ok: false, reason: 'forbidden' };
            return { ok: true, entry: entitled.get(uid) || consumed, alreadyConsumed: true };
        }

        const existing = pending.get(ref);
        if (existing) {
            if (existing.userId !== uid) return { ok: false, reason: 'forbidden' };
            return { ok: true, entry: existing };
        }

        const userEnt = entitled.get(uid);
        if (userEnt && userEnt.txRef === ref) {
            return { ok: true, entry: userEnt, alreadyConsumed: true };
        }

        for (const ent of entitled.values()) {
            if (ent.txRef === ref && ent.userId !== uid) {
                return { ok: false, reason: 'forbidden' };
            }
        }

        return { ok: true, entry: null };
    }

    function grantEntitlement({ userId, email, plan = 'pro', billingCycle = 'monthly', durationDays = 0, expiresAt = null, txRef = '', amount = 0, currency = 'ETB', gateway = 'gateway' }) {
        const uid = String(userId || '').trim();
        if (!uid) return null;
        const cleanRef = String(txRef || '').trim();
        const existing = entitled.get(uid);
        if (cleanRef) {
            const consumed = consumedTxRefs.get(cleanRef);
            if (consumed) {
                if (consumed.userId !== uid) return null;
                return existing || null;
            }
        }
        const curNow = now();
        let resolvedExpiresAt = Number.isFinite(Number(expiresAt)) && Number(expiresAt) > 0 ? Number(expiresAt) : null;
        const days = Number(durationDays);
        if (!resolvedExpiresAt && Number.isFinite(days) && days > 0) {
            const baseMs = (existing && Number(existing.expiresAt) > curNow) ? Number(existing.expiresAt) : curNow;
            resolvedExpiresAt = Math.round(baseMs + days * 24 * 60 * 60 * 1000);
        }
        const record = {
            userId: uid,
            email: String(email || '').trim().toLowerCase(),
            plan: String(plan || 'pro').toLowerCase(),
            billingCycle: String(billingCycle || 'monthly'),
            durationDays: Number.isFinite(days) && days > 0 ? days : 0,
            expiresAt: resolvedExpiresAt,
            txRef: cleanRef,
            amount: Number(amount) || 0,
            currency: String(currency || 'ETB').toUpperCase(),
            gateway: String(gateway || 'gateway'),
            verifiedAt: curNow,
            subscriptionEmailSentTxRef: (existing && existing.subscriptionEmailSentTxRef) || ''
        };
        entitled.set(uid, record);
        if (cleanRef) {
            pending.delete(cleanRef);
            consumedTxRefs.set(cleanRef, {
                txRef: cleanRef,
                userId: uid,
                consumedAt: curNow,
                amount: record.amount,
                currency: record.currency,
                billingCycle: record.billingCycle,
                gateway: record.gateway
            });
        }
        persist();
        return record;
    }

    function claimSubscriptionEmailDispatch(userId, txRef) {
        const uid = String(userId || '').trim();
        const ref = String(txRef || '').trim();
        if (!uid || !ref) return false;
        const record = entitled.get(uid);
        if (!record) return false;
        if (record.subscriptionEmailSentTxRef === ref) return false;
        record.subscriptionEmailSentTxRef = ref;
        entitled.set(uid, record);
        persist();
        return true;
    }

    function clearSubscriptionEmailDispatch(userId, txRef) {
        const uid = String(userId || '').trim();
        const ref = String(txRef || '').trim();
        if (!uid || !ref) return false;
        const record = entitled.get(uid);
        if (!record || record.subscriptionEmailSentTxRef !== ref) return false;
        record.subscriptionEmailSentTxRef = '';
        entitled.set(uid, record);
        persist();
        return true;
    }

    function redeemAccessCode({ code, userId, email, extraHashes = [] }) {
        const uid = String(userId || '').trim();
        if (!uid) return { ok: false, status: 'unauthorized' };
        const cleanCode = normalizeAccessCode(code);
        if (!cleanCode || cleanCode.length > 64) return { ok: false, status: 'invalid' };
        const digestHex = hashAccessCode(cleanCode);
        const digestBuf = Buffer.from(digestHex, 'hex');

        const candidateHashes = validHashes.concat(
            Array.isArray(extraHashes)
                ? extraHashes.map(h => String(h || '').trim().toLowerCase()).filter(h => /^[0-9a-f]{64}$/.test(h))
                : []
        );

        let matchedHash = '';
        for (const candidate of candidateHashes) {
            const candBuf = Buffer.from(candidate, 'hex');
            if (candBuf.length === digestBuf.length && crypto.timingSafeEqual(candBuf, digestBuf)) {
                matchedHash = candidate;
            }
        }
        if (!matchedHash) {
            return { ok: false, status: 'invalid' };
        }

        const prior = redeemedCodes.get(matchedHash);
        if (prior) {
            return { ok: false, status: 'already_used', usedBy: prior.userId === uid ? 'self' : 'other' };
        }

        const redeemedAt = now();
        redeemedCodes.set(matchedHash, {
            codeHash: matchedHash,
            userId: uid,
            email: String(email || '').trim().toLowerCase(),
            redeemedAt
        });

        const txRef = `TVJ-CODE-${matchedHash.slice(0, 12).toUpperCase()}`;
        const ent = grantEntitlement({
            userId: uid,
            email,
            plan: 'pro',
            txRef,
            amount: 0,
            currency: 'ETB',
            gateway: 'access-code'
        });

        return { ok: true, status: 'redeemed', entitlement: ent };
    }

    function getEntitlement(userId) {
        const uid = String(userId || '').trim();
        if (!uid) return null;
        return entitled.get(uid) || null;
    }

    function isEntitlementActive(userId, atMs = now()) {
        const record = getEntitlement(userId);
        if (!record) return false;
        const plan = String(record.plan || '').trim().toLowerCase();
        if (plan !== 'pro' && plan !== 'owner' && plan !== 'paid' && plan !== 'active') return false;
        if (record.expiresAt === null || record.expiresAt === undefined) return true;
        return Number(atMs) < Number(record.expiresAt);
    }

    function getLatestPendingForUser(userId) {
        prunePending();
        const uid = String(userId || '').trim();
        if (!uid) return null;
        let latest = null;
        for (const entry of pending.values()) {
            if (entry.userId === uid) {
                if (!latest || entry.createdAt >= latest.createdAt) {
                    latest = entry;
                }
            }
        }
        return latest;
    }

    function getSnapshot() {
        prunePending();
        return {
            pending: Array.from(pending.values()),
            entitled: Array.from(entitled.values()),
            consumedTxRefs: Array.from(consumedTxRefs.values()),
            redeemedCodes: Array.from(redeemedCodes.values())
        };
    }

    load();

    return {
        recordPending,
        getPending,
        getConsumedTxRef,
        verifyOwnership,
        grantEntitlement,
        claimSubscriptionEmailDispatch,
        clearSubscriptionEmailDispatch,
        redeemAccessCode,
        getEntitlement,
        isEntitlementActive,
        getLatestPendingForUser,
        getSnapshot
    };
}

function verifyWebhookHmac(rawBody, signatureHeader, secret) {
    if (!rawBody || !signatureHeader || !secret) return false;
    const provided = String(signatureHeader || '').trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(provided)) return false;
    const expected = crypto.createHmac('sha256', String(secret)).update(rawBody).digest('hex').toLowerCase();
    const a = Buffer.from(provided, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

module.exports = {
    DEFAULT_ACCESS_CODE_HASHES,
    hashAccessCode,
    createPaymentStore,
    verifyWebhookHmac
};
