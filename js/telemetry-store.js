const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ALLOWED_CLIENT_EVENTS = new Set([
    'page_view',
    'heartbeat',
    'signup',
    'login',
    'paywall_view',
    'checkout_start',
    'trade_logged'
]);

const MAX_EVENTS = 1500;
const MAX_DAILY_BUCKET_IDS = 5000;
const MAX_VISITORS = 25000;

function toUtcDateKey(ms) {
    const d = new Date(Number(ms) || Date.now());
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function formatShortDateLabel(dateKey) {
    const parts = String(dateKey || '').split('-');
    if (parts.length !== 3) return String(dateKey || '');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
    const dayNum = parseInt(parts[2], 10) || 1;
    return `${months[mIdx]} ${dayNum}`;
}

function cleanEmail(raw) {
    const v = String(raw || '').trim().toLowerCase();
    return v && v.includes('@') && v.length <= 254 ? v : '';
}

function cleanId(raw, maxLen = 128) {
    return String(raw || '').trim().slice(0, maxLen);
}

function cleanDevice(raw) {
    const v = String(raw || '').trim().toLowerCase();
    if (v === 'mobile' || v === 'tablet' || v === 'desktop') return v;
    return 'desktop';
}

function cleanSection(raw) {
    const v = String(raw || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
    return v || '';
}

function cleanPath(raw) {
    const v = String(raw || '').trim().slice(0, 140);
    return v.replace(/[\r\n\t<>]/g, '') || '/';
}

function createTelemetryStore({ filePath = '', now = () => Date.now() } = {}) {
    const visitors = new Map();
    const users = new Map();
    const checkouts = new Map();
    const payments = [];
    const paymentTxIndex = new Set();
    const events = [];
    const daily = new Map();

    function ensureDailyBucket(dateKey) {
        let bucket = daily.get(dateKey);
        if (!bucket) {
            bucket = {
                date: dateKey,
                visitors: [],
                activeUsers: [],
                signups: 0,
                logins: 0,
                paywallViews: 0,
                checkouts: 0,
                paidCount: 0,
                revenueEtb: 0,
                tradesLogged: 0
            };
            daily.set(dateKey, bucket);
        }
        return bucket;
    }

    function addUniqueBounded(arr, value) {
        if (!value || !Array.isArray(arr)) return;
        if (!arr.includes(value) && arr.length < MAX_DAILY_BUCKET_IDS) {
            arr.push(value);
        }
    }

    function load() {
        if (!filePath) return;
        try {
            if (!fs.existsSync(filePath)) return;
            const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
            if (!raw || typeof raw !== 'object') return;
            if (Array.isArray(raw.visitors)) {
                for (const v of raw.visitors) {
                    if (v && v.vid) visitors.set(String(v.vid), v);
                }
            }
            if (Array.isArray(raw.users)) {
                for (const u of raw.users) {
                    const key = u && (u.userId || (u.email ? `email:${cleanEmail(u.email)}` : ''));
                    if (key) users.set(String(key), u);
                }
            }
            if (Array.isArray(raw.checkouts)) {
                for (const c of raw.checkouts) {
                    if (c && c.txRef) checkouts.set(String(c.txRef), c);
                }
            }
            if (Array.isArray(raw.payments)) {
                for (const p of raw.payments) {
                    if (p && p.txRef && !paymentTxIndex.has(String(p.txRef))) {
                        paymentTxIndex.add(String(p.txRef));
                        payments.push(p);
                    }
                }
            }
            if (Array.isArray(raw.events)) {
                for (const ev of raw.events.slice(-MAX_EVENTS)) {
                    if (ev && ev.event) events.push(ev);
                }
            }
            if (Array.isArray(raw.daily)) {
                for (const b of raw.daily) {
                    if (b && b.date) {
                        daily.set(String(b.date), {
                            date: String(b.date),
                            visitors: Array.isArray(b.visitors) ? b.visitors.slice(0, MAX_DAILY_BUCKET_IDS) : [],
                            activeUsers: Array.isArray(b.activeUsers) ? b.activeUsers.slice(0, MAX_DAILY_BUCKET_IDS) : [],
                            signups: Number(b.signups) || 0,
                            logins: Number(b.logins) || 0,
                            paywallViews: Number(b.paywallViews) || 0,
                            checkouts: Number(b.checkouts) || 0,
                            paidCount: Number(b.paidCount) || 0,
                            revenueEtb: Number(b.revenueEtb) || 0,
                            tradesLogged: Number(b.tradesLogged) || 0
                        });
                    }
                }
            }
        } catch (e) {
            // Corrupt file ignored; starts clean in memory
        }
    }

    function persist() {
        if (!filePath) return;
        try {
            const dir = path.dirname(filePath);
            fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
            while (visitors.size > MAX_VISITORS) {
                const firstKey = visitors.keys().next().value;
                if (!firstKey) break;
                visitors.delete(firstKey);
            }
            const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
            const snapshot = {
                updatedAt: now(),
                visitors: Array.from(visitors.values()),
                users: Array.from(users.values()),
                checkouts: Array.from(checkouts.values()),
                payments,
                events: events.slice(-MAX_EVENTS),
                daily: Array.from(daily.values())
            };
            fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2), { encoding: 'utf8', mode: 0o600 });
            fs.renameSync(tmp, filePath);
        } catch (e) {
            // Non-fatal persistence failure
        }
    }

    function pushEvent(entry) {
        events.push({
            id: entry.id || crypto.randomBytes(6).toString('hex'),
            event: String(entry.event || 'activity'),
            vid: cleanId(entry.vid, 80),
            userId: cleanId(entry.userId, 80),
            email: cleanEmail(entry.email),
            path: cleanPath(entry.path),
            section: cleanSection(entry.section),
            deviceType: cleanDevice(entry.deviceType),
            amount: Number(entry.amount) || 0,
            currency: entry.currency ? String(entry.currency).toUpperCase().slice(0, 8) : '',
            txRef: cleanId(entry.txRef, 80),
            label: String(entry.label || '').slice(0, 140),
            ts: Number(entry.ts) || now()
        });
        if (events.length > MAX_EVENTS) {
            events.splice(0, events.length - MAX_EVENTS);
        }
    }

    function resolveUserRecord(userId, email) {
        const uid = cleanId(userId, 80);
        const em = cleanEmail(email);
        if (!uid && !em) return null;

        let rec = uid ? users.get(uid) : null;
        if (!rec && em) {
            // Look up existing record by email and upgrade key if userId is now known
            for (const [k, candidate] of users.entries()) {
                if (candidate.email && candidate.email === em) {
                    rec = candidate;
                    if (uid && k !== uid) {
                        users.delete(k);
                        rec.userId = uid;
                        users.set(uid, rec);
                    }
                    break;
                }
            }
        }
        if (!rec) {
            const key = uid || `email:${em}`;
            const cur = now();
            rec = {
                userId: uid || '',
                email: em,
                firstSeenAt: cur,
                signedUpAt: null,
                lastLoginAt: null,
                lastActiveAt: cur,
                loginCount: 0,
                tradesCount: 0,
                totalPaidEtb: 0,
                deviceType: 'desktop',
                lastSection: '',
                plan: 'free'
            };
            users.set(key, rec);
        } else {
            if (uid && !rec.userId) rec.userId = uid;
            if (em && !rec.email) rec.email = em;
        }
        return rec;
    }

    function touchUser({ userId = '', email = '', section = '', deviceType = '', plan = '', ts = now() } = {}) {
        const rec = resolveUserRecord(userId, email);
        if (!rec) return null;
        rec.lastActiveAt = Math.max(Number(rec.lastActiveAt) || 0, Number(ts) || now());
        if (section) rec.lastSection = cleanSection(section);
        if (deviceType) rec.deviceType = cleanDevice(deviceType);
        if (plan) rec.plan = String(plan).toLowerCase();
        const key = toUtcDateKey(rec.lastActiveAt);
        const bucket = ensureDailyBucket(key);
        addUniqueBounded(bucket.activeUsers, rec.userId || rec.email);
        persist();
        return rec;
    }

    function recordAuthEvent({ type = 'login', userId = '', email = '', deviceType = 'desktop', section = '', vid = '', ts = now() } = {}) {
        const cleanType = type === 'signup' ? 'signup' : 'login';
        const rec = resolveUserRecord(userId, email);
        const dateKey = toUtcDateKey(ts);
        const bucket = ensureDailyBucket(dateKey);

        if (rec) {
            rec.lastActiveAt = Math.max(Number(rec.lastActiveAt) || 0, ts);
            rec.deviceType = cleanDevice(deviceType || rec.deviceType);
            if (section) rec.lastSection = cleanSection(section);
            if (cleanType === 'signup') {
                if (!rec.signedUpAt) {
                    rec.signedUpAt = ts;
                    bucket.signups += 1;
                }
            } else {
                rec.lastLoginAt = ts;
                rec.loginCount = (Number(rec.loginCount) || 0) + 1;
                bucket.logins += 1;
            }
            addUniqueBounded(bucket.activeUsers, rec.userId || rec.email);
        } else if (cleanType === 'signup') {
            bucket.signups += 1;
        } else {
            bucket.logins += 1;
        }

        pushEvent({
            event: cleanType,
            vid,
            userId,
            email,
            section,
            deviceType,
            label: cleanType === 'signup' ? 'New account registered' : 'User signed in',
            ts
        });
        persist();
        return rec;
    }

    function recordCheckoutStarted({ txRef, userId = '', email = '', amount = 0, currency = 'ETB', billingCycle = 'monthly', ts = now() } = {}) {
        const ref = cleanId(txRef, 80);
        if (!ref) return null;
        const already = checkouts.get(ref);
        if (already) return already;

        const entry = {
            txRef: ref,
            userId: cleanId(userId, 80),
            email: cleanEmail(email),
            amount: Math.max(0, Number(amount) || 0),
            currency: String(currency || 'ETB').toUpperCase(),
            billingCycle: String(billingCycle || 'monthly').toLowerCase(),
            startedAt: Number(ts) || now(),
            completedAt: null,
            status: 'pending'
        };
        checkouts.set(ref, entry);
        resolveUserRecord(userId, email);

        const bucket = ensureDailyBucket(toUtcDateKey(entry.startedAt));
        bucket.checkouts += 1;
        if (entry.userId || entry.email) {
            addUniqueBounded(bucket.activeUsers, entry.userId || entry.email);
        }

        pushEvent({
            event: 'checkout_start',
            userId: entry.userId,
            email: entry.email,
            amount: entry.amount,
            currency: entry.currency,
            txRef: ref,
            label: `Started ${entry.billingCycle} checkout (${entry.amount} ${entry.currency})`,
            ts: entry.startedAt
        });
        persist();
        return entry;
    }

    function recordPaymentCompleted({
        txRef,
        userId = '',
        email = '',
        amount = 0,
        currency = 'ETB',
        billingCycle = 'monthly',
        gateway = 'bg-gateway',
        isAccessCode = false,
        paidAt = now(),
        silent = false
    } = {}) {
        const ref = cleanId(txRef, 80);
        if (!ref) return null;
        if (paymentTxIndex.has(ref)) {
            return payments.find(p => p.txRef === ref) || null;
        }

        const cleanAmount = Math.max(0, Number(amount) || 0);
        const ts = Number(paidAt) || now();
        const cycle = isAccessCode ? 'access-code' : String(billingCycle || 'monthly').toLowerCase();
        const record = {
            txRef: ref,
            userId: cleanId(userId, 80),
            email: cleanEmail(email),
            amount: cleanAmount,
            currency: String(currency || 'ETB').toUpperCase(),
            billingCycle: cycle,
            gateway: String(gateway || 'bg-gateway'),
            isAccessCode: Boolean(isAccessCode || gateway === 'access-code'),
            paidAt: ts
        };
        paymentTxIndex.add(ref);
        payments.push(record);

        const existingCheckout = checkouts.get(ref);
        if (existingCheckout) {
            existingCheckout.status = 'completed';
            existingCheckout.completedAt = ts;
        } else if (!record.isAccessCode) {
            checkouts.set(ref, {
                txRef: ref,
                userId: record.userId,
                email: record.email,
                amount: record.amount,
                currency: record.currency,
                billingCycle: record.billingCycle,
                startedAt: ts,
                completedAt: ts,
                status: 'completed'
            });
        }

        const rec = resolveUserRecord(record.userId, record.email);
        if (rec) {
            rec.plan = 'pro';
            rec.totalPaidEtb = (Number(rec.totalPaidEtb) || 0) + cleanAmount;
            rec.lastActiveAt = Math.max(Number(rec.lastActiveAt) || 0, ts);
        }

        const bucket = ensureDailyBucket(toUtcDateKey(ts));
        if (!record.isAccessCode && cleanAmount > 0) {
            bucket.paidCount += 1;
            bucket.revenueEtb += cleanAmount;
        }
        if (record.userId || record.email) {
            addUniqueBounded(bucket.activeUsers, record.userId || record.email);
        }

        if (!silent) {
            pushEvent({
                event: record.isAccessCode ? 'access_code_redeemed' : 'payment_completed',
                userId: record.userId,
                email: record.email,
                amount: record.amount,
                currency: record.currency,
                txRef: ref,
                label: record.isAccessCode
                    ? 'Pro access code redeemed'
                    : `Paid ${record.amount} ${record.currency} (${record.billingCycle})`,
                ts
            });
        }
        persist();
        return record;
    }

    function backfillFromPaymentStore(snapshot) {
        if (!snapshot || typeof snapshot !== 'object') return { addedPayments: 0, addedCheckouts: 0 };
        let addedPayments = 0;
        let addedCheckouts = 0;
        let changed = false;

        if (Array.isArray(snapshot.pending)) {
            for (const p of snapshot.pending) {
                if (!p || !p.txRef || checkouts.has(String(p.txRef))) continue;
                checkouts.set(String(p.txRef), {
                    txRef: String(p.txRef),
                    userId: cleanId(p.userId, 80),
                    email: cleanEmail(p.email),
                    amount: Math.max(0, Number(p.amount) || 0),
                    currency: String(p.currency || 'ETB').toUpperCase(),
                    billingCycle: String(p.billingCycle || 'monthly').toLowerCase(),
                    startedAt: Number(p.createdAt) || now(),
                    completedAt: null,
                    status: 'pending'
                });
                const bucket = ensureDailyBucket(toUtcDateKey(p.createdAt || now()));
                bucket.checkouts += 1;
                resolveUserRecord(p.userId, p.email);
                addedCheckouts += 1;
                changed = true;
            }
        }

        if (Array.isArray(snapshot.entitled)) {
            for (const ent of snapshot.entitled) {
                if (!ent) continue;
                const ref = ent.txRef ? String(ent.txRef) : `BACKFILL-${String(ent.userId || ent.email || 'user')}`;
                const already = paymentTxIndex.has(ref);
                if (!already) {
                    const isCode = ent.gateway === 'access-code';
                    recordPaymentCompleted({
                        txRef: ref,
                        userId: ent.userId,
                        email: ent.email,
                        amount: ent.amount || 0,
                        currency: ent.currency || 'ETB',
                        billingCycle: ent.billingCycle || 'monthly',
                        gateway: ent.gateway || 'bg-gateway',
                        isAccessCode: isCode,
                        paidAt: ent.verifiedAt || now(),
                        silent: true
                    });
                    addedPayments += 1;
                    changed = true;
                }
            }
        }

        if (changed) persist();
        return { addedPayments, addedCheckouts };
    }

    function recordClientEvent({
        event = 'page_view',
        vid = '',
        userId = '',
        email = '',
        path: pagePath = '/',
        section = '',
        deviceType = 'desktop',
        meta = {},
        ts = now()
    } = {}) {
        const cleanEv = String(event || '').trim().toLowerCase();
        if (!ALLOWED_CLIENT_EVENTS.has(cleanEv)) {
            return { accepted: false, reason: 'invalid_event' };
        }

        const cleanVid = cleanId(vid, 80);
        const dev = cleanDevice(deviceType);
        const sec = cleanSection(section);
        const cleanP = cleanPath(pagePath);
        const curTs = Number(ts) || now();
        const dateKey = toUtcDateKey(curTs);
        const bucket = ensureDailyBucket(dateKey);

        if (cleanVid) {
            let v = visitors.get(cleanVid);
            if (!v) {
                v = {
                    vid: cleanVid,
                    firstSeenAt: curTs,
                    lastSeenAt: curTs,
                    deviceType: dev,
                    lastPath: cleanP,
                    lastSection: sec,
                    visits: 1
                };
                visitors.set(cleanVid, v);
            } else {
                v.lastSeenAt = Math.max(Number(v.lastSeenAt) || 0, curTs);
                v.deviceType = dev;
                if (cleanP) v.lastPath = cleanP;
                if (sec) v.lastSection = sec;
                if (cleanEv === 'page_view') v.visits = (Number(v.visits) || 0) + 1;
            }
            addUniqueBounded(bucket.visitors, cleanVid);
        }

        const rec = resolveUserRecord(userId, email);
        if (rec) {
            rec.lastActiveAt = Math.max(Number(rec.lastActiveAt) || 0, curTs);
            rec.deviceType = dev;
            if (sec) rec.lastSection = sec;
            addUniqueBounded(bucket.activeUsers, rec.userId || rec.email);
        }

        let label = cleanEv;
        if (cleanEv === 'paywall_view') {
            bucket.paywallViews += 1;
            label = 'Viewed pricing / paywall';
        } else if (cleanEv === 'trade_logged') {
            bucket.tradesLogged += 1;
            if (rec) rec.tradesCount = (Number(rec.tradesCount) || 0) + 1;
            const sym = meta && typeof meta.symbol === 'string' ? meta.symbol.trim().toUpperCase().slice(0, 16) : '';
            label = sym ? `Logged trade (${sym})` : 'Logged a trade';
        } else if (cleanEv === 'signup') {
            if (rec && !rec.signedUpAt) {
                rec.signedUpAt = curTs;
                bucket.signups += 1;
            } else if (!rec) {
                bucket.signups += 1;
            }
            label = 'New account registered';
        } else if (cleanEv === 'login') {
            if (rec) {
                rec.lastLoginAt = curTs;
                rec.loginCount = (Number(rec.loginCount) || 0) + 1;
            }
            bucket.logins += 1;
            label = 'User signed in';
        } else if (cleanEv === 'checkout_start') {
            label = 'Clicked Subscribe checkout';
        } else if (cleanEv === 'page_view') {
            label = sec ? `Opened ${sec}` : `Visited ${cleanP}`;
        } else if (cleanEv === 'heartbeat') {
            label = sec ? `Active in ${sec}` : 'Active session';
        }

        // Avoid flooding live movement feed with routine heartbeats
        if (cleanEv !== 'heartbeat') {
            pushEvent({
                event: cleanEv,
                vid: cleanVid,
                userId: rec ? rec.userId : '',
                email: rec ? rec.email : '',
                path: cleanP,
                section: sec,
                deviceType: dev,
                label,
                ts: curTs
            });
        }

        persist();
        return { accepted: true };
    }

    function getAnalyticsReport({
        rangeDays = 30,
        paymentSnapshot = null,
        supabaseUsers = null,
        supabaseProfiles = null,
        supabaseTrades = null,
        gatewayPayments = null,
        privilegedEmails = null,
        monthlyPriceEtb = 0,
        nowMs = now()
    } = {}) {
        const cur = Number(nowMs) || Date.now();
        const isAll = rangeDays === 'all' || Number(rangeDays) <= 0 || !Number.isFinite(Number(rangeDays));
        const daysCount = isAll ? 0 : Math.min(365, Math.max(1, Math.round(Number(rangeDays))));
        const periodStartMs = isAll ? 0 : cur - daysCount * 24 * 60 * 60 * 1000;
        const ownerEmailSet = new Set(['abenielllll@gmail.com']);
        if (Array.isArray(privilegedEmails)) {
            for (const em of privilegedEmails) {
                const c = cleanEmail(em);
                if (c) ownerEmailSet.add(c);
            }
        }
        const isOwnerEmail = (em) => ownerEmailSet.has(cleanEmail(em));
        const isPaidPlanName = (plan) => {
            const p = String(plan || '').trim().toLowerCase();
            return p === 'pro' || p === 'paid' || p === 'active';
        };

        // Build unified user directory across telemetry, paymentStore, Supabase Auth, and Supabase profiles
        const unifiedUsers = new Map();
        const upsertUnified = (candidate) => {
            const em = cleanEmail(candidate.email);
            const uid = cleanId(candidate.userId || candidate.id, 80);
            if (!uid && !em) return;
            const lookupKey = uid || `email:${em}`;
            let existing = unifiedUsers.get(lookupKey);
            if (!existing && em) {
                for (const [k, row] of unifiedUsers.entries()) {
                    if (row.email && row.email === em) {
                        existing = row;
                        if (uid && k !== uid) {
                            unifiedUsers.delete(k);
                            unifiedUsers.set(uid, existing);
                        }
                        break;
                    }
                }
            }
            const nextPlan = String(candidate.plan || 'free').trim().toLowerCase();
            if (!existing) {
                existing = {
                    userId: uid,
                    email: em,
                    plan: isOwnerEmail(em) ? 'owner' : (nextPlan || 'free'),
                    deviceType: cleanDevice(candidate.deviceType),
                    lastSection: cleanSection(candidate.lastSection),
                    loginCount: Number(candidate.loginCount) || 0,
                    tradesCount: Number(candidate.tradesCount) || 0,
                    totalPaidEtb: Number(candidate.totalPaidEtb) || 0,
                    signedUpAt: Number(candidate.signedUpAt) || 0,
                    lastActiveAt: Number(candidate.lastActiveAt) || 0,
                    planUpdatedAt: Number(candidate.planUpdatedAt) || 0
                };
                unifiedUsers.set(lookupKey, existing);
            } else {
                if (uid && !existing.userId) existing.userId = uid;
                if (em && !existing.email) existing.email = em;
                if (isOwnerEmail(existing.email)) {
                    existing.plan = 'owner';
                } else if (nextPlan === 'owner') {
                    existing.plan = 'owner';
                } else if (isPaidPlanName(nextPlan) && existing.plan !== 'owner') {
                    existing.plan = 'pro';
                }
                if (candidate.deviceType) existing.deviceType = cleanDevice(candidate.deviceType);
                if (candidate.lastSection) existing.lastSection = cleanSection(candidate.lastSection);
                existing.loginCount = Math.max(existing.loginCount, Number(candidate.loginCount) || 0);
                existing.tradesCount = Math.max(existing.tradesCount, Number(candidate.tradesCount) || 0);
                existing.totalPaidEtb = Math.max(existing.totalPaidEtb, Number(candidate.totalPaidEtb) || 0);
                if (candidate.signedUpAt && (!existing.signedUpAt || candidate.signedUpAt < existing.signedUpAt)) {
                    existing.signedUpAt = Number(candidate.signedUpAt);
                }
                existing.lastActiveAt = Math.max(existing.lastActiveAt, Number(candidate.lastActiveAt) || 0);
                if (candidate.planUpdatedAt) {
                    existing.planUpdatedAt = Math.max(existing.planUpdatedAt || 0, Number(candidate.planUpdatedAt));
                }
            }
        };

        // Merge all verified payments from durable & local sources (deduplicated strictly by txRef)
        const mergedPaymentsMap = new Map();
        const addMergedPayment = (raw) => {
            if (!raw || !raw.txRef) return;
            const ref = cleanId(raw.txRef, 80);
            if (!ref) return;
            const isCode = Boolean(raw.isAccessCode || raw.gateway === 'access-code' || ref.toUpperCase().startsWith('TVJ-CODE-'));
            const amt = Math.max(0, Number(raw.amount) || 0);
            const paidTs = Number(raw.paidAt || raw.verifiedAt) || 0;
            const existing = mergedPaymentsMap.get(ref);
            if (existing) {
                if (!existing.email && raw.email) existing.email = cleanEmail(raw.email);
                if (!existing.userId && raw.userId) existing.userId = cleanId(raw.userId, 80);
                if (!existing.paidAt && paidTs) existing.paidAt = paidTs;
                if (existing.amount <= 0 && amt > 0) existing.amount = amt;
                return;
            }
            mergedPaymentsMap.set(ref, {
                txRef: ref,
                userId: cleanId(raw.userId, 80),
                email: cleanEmail(raw.email),
                amount: amt,
                currency: String(raw.currency || 'ETB').toUpperCase(),
                billingCycle: isCode ? 'access-code' : String(raw.billingCycle || 'monthly').toLowerCase(),
                gateway: String(raw.gateway || (isCode ? 'access-code' : 'bg-gateway')),
                isAccessCode: isCode,
                paidAt: paidTs || cur,
                expiresAt: Number(raw.expiresAt) || 0
            });
        };

        for (const p of payments) addMergedPayment(p);
        if (paymentSnapshot && Array.isArray(paymentSnapshot.entitled)) {
            for (const ent of paymentSnapshot.entitled) {
                if (!ent || !ent.txRef) continue;
                addMergedPayment({
                    txRef: ent.txRef,
                    userId: ent.userId,
                    email: ent.email,
                    amount: ent.amount,
                    currency: ent.currency,
                    billingCycle: ent.billingCycle,
                    gateway: ent.gateway,
                    isAccessCode: ent.gateway === 'access-code',
                    paidAt: ent.verifiedAt,
                    expiresAt: ent.expiresAt
                });
            }
        }
        if (Array.isArray(gatewayPayments)) {
            for (const gp of gatewayPayments) addMergedPayment(gp);
        }

        for (const u of users.values()) upsertUnified(u);
        if (paymentSnapshot && Array.isArray(paymentSnapshot.entitled)) {
            for (const ent of paymentSnapshot.entitled) {
                if (!ent) continue;
                upsertUnified({
                    userId: ent.userId,
                    email: ent.email,
                    plan: ent.plan || 'pro',
                    totalPaidEtb: Number(ent.amount) || 0,
                    lastActiveAt: Number(ent.verifiedAt) || 0
                });
            }
        }
        if (Array.isArray(supabaseUsers)) {
            for (const su of supabaseUsers) {
                if (!su) continue;
                const createdMs = su.created_at ? Date.parse(su.created_at) : 0;
                const lastSignInMs = su.last_sign_in_at ? Date.parse(su.last_sign_in_at) : 0;
                const appMeta = (su.app_metadata && typeof su.app_metadata === 'object') ? su.app_metadata : {};
                const subMeta = (appMeta.tv_subscription && typeof appMeta.tv_subscription === 'object') ? appMeta.tv_subscription : null;
                if (Array.isArray(appMeta.tv_payments)) {
                    for (const mp of appMeta.tv_payments) {
                        if (!mp) continue;
                        addMergedPayment({
                            ...mp,
                            userId: mp.userId || su.id,
                            email: mp.email || su.email
                        });
                    }
                }
                if (subMeta && subMeta.txRef && Number(subMeta.amount) > 0) {
                    addMergedPayment({
                        ...subMeta,
                        userId: subMeta.userId || su.id,
                        email: subMeta.email || su.email
                    });
                }
                const subActive = subMeta && isPaidPlanName(subMeta.plan) && (!subMeta.expiresAt || Number(subMeta.expiresAt) > cur);
                upsertUnified({
                    userId: su.id,
                    email: su.email,
                    plan: subActive ? 'pro' : undefined,
                    signedUpAt: Number.isFinite(createdMs) ? createdMs : 0,
                    lastActiveAt: Number.isFinite(lastSignInMs) ? lastSignInMs : 0,
                    planUpdatedAt: subMeta && subMeta.paidAt ? Number(subMeta.paidAt) : 0
                });
            }
        }
        if (Array.isArray(supabaseProfiles)) {
            for (const prof of supabaseProfiles) {
                if (!prof) continue;
                const profCreatedMs = prof.created_at ? Date.parse(prof.created_at) : 0;
                const profUpdatedMs = prof.updated_at ? Date.parse(prof.updated_at) : 0;
                const pPlan = String(prof.plan || '').trim().toLowerCase();
                upsertUnified({
                    userId: prof.id,
                    email: prof.email,
                    plan: isPaidPlanName(pPlan) || pPlan === 'owner' ? pPlan : undefined,
                    signedUpAt: Number.isFinite(profCreatedMs) ? profCreatedMs : 0,
                    lastActiveAt: Number.isFinite(profUpdatedMs) ? profUpdatedMs : 0,
                    planUpdatedAt: Number.isFinite(profUpdatedMs) ? profUpdatedMs : 0
                });
            }
        }

        // Compute payment totals & per-user totalPaidEtb strictly from merged verified payments
        const mergedPayments = Array.from(mergedPaymentsMap.values());
        let totalRevenueEtb = 0;
        let periodRevenueEtb = 0;
        let paidTransactionsCount = 0;
        let periodPaidTransactionsCount = 0;
        let accessCodeRedemptions = 0;
        const paidByUserKey = new Map();
        const accessCodeUserKeys = new Set();
        const cycleBreakdown = {
            monthly: { count: 0, revenueEtb: 0 },
            quarterly: { count: 0, revenueEtb: 0 },
            yearly: { count: 0, revenueEtb: 0 },
            accessCode: { count: 0, revenueEtb: 0 }
        };
        const paymentDailyAgg = new Map();

        for (const p of mergedPayments) {
            const amt = Number(p.amount) || 0;
            const paidTs = Number(p.paidAt) || cur;
            const inPeriod = isAll || paidTs >= periodStartMs;
            const uKey = p.userId || (p.email ? `email:${p.email}` : '');
            if (p.isAccessCode) {
                accessCodeRedemptions += 1;
                if (uKey) accessCodeUserKeys.add(uKey);
                if (inPeriod) cycleBreakdown.accessCode.count += 1;
                continue;
            }
            if (amt > 0) {
                totalRevenueEtb += amt;
                paidTransactionsCount += 1;
                if (uKey) {
                    paidByUserKey.set(uKey, (paidByUserKey.get(uKey) || 0) + amt);
                }
                const dayKey = toUtcDateKey(paidTs);
                const dayAgg = paymentDailyAgg.get(dayKey) || { revenueEtb: 0, paidCount: 0 };
                dayAgg.revenueEtb += amt;
                dayAgg.paidCount += 1;
                paymentDailyAgg.set(dayKey, dayAgg);

                if (inPeriod) {
                    periodRevenueEtb += amt;
                    periodPaidTransactionsCount += 1;
                    const cyc = p.billingCycle === 'quarterly' || p.billingCycle === 'yearly' ? p.billingCycle : 'monthly';
                    cycleBreakdown[cyc].count += 1;
                    cycleBreakdown[cyc].revenueEtb += amt;
                }
            }
        }

        // Attach summed verified payments back onto unifiedUsers & make sure payer is marked pro
        for (const [k, amt] of paidByUserKey.entries()) {
            const u = unifiedUsers.get(k);
            if (u) {
                u.totalPaidEtb = Math.max(u.totalPaidEtb, Math.round(amt * 100) / 100);
                if (u.plan !== 'owner') u.plan = 'pro';
            } else {
                const emailKey = k.startsWith('email:') ? k.slice(6) : '';
                for (const row of unifiedUsers.values()) {
                    if (emailKey && row.email === emailKey) {
                        row.totalPaidEtb = Math.max(row.totalPaidEtb, Math.round(amt * 100) / 100);
                        if (row.plan !== 'owner') row.plan = 'pro';
                    }
                }
            }
        }

        // Merge Supabase trades into per-user & period counters
        const tradesDailyAgg = new Map();
        const dbTradesByUser = new Map();
        let dbTradesTotal = 0;
        let dbTradesPeriod = 0;
        if (Array.isArray(supabaseTrades)) {
            for (const tr of supabaseTrades) {
                if (!tr) continue;
                dbTradesTotal += 1;
                const uid = cleanId(tr.user_id, 80);
                if (uid) dbTradesByUser.set(uid, (dbTradesByUser.get(uid) || 0) + 1);
                const rawDate = tr.created_at || tr.entry_date || tr.date || '';
                const parsedMs = rawDate ? Date.parse(rawDate) : NaN;
                if (Number.isFinite(parsedMs)) {
                    if (isAll || parsedMs >= periodStartMs) dbTradesPeriod += 1;
                    const dKey = toUtcDateKey(parsedMs);
                    tradesDailyAgg.set(dKey, (tradesDailyAgg.get(dKey) || 0) + 1);
                    if (uid && unifiedUsers.has(uid)) {
                        const row = unifiedUsers.get(uid);
                        if (parsedMs > row.lastActiveAt) row.lastActiveAt = parsedMs;
                    }
                } else if (isAll) {
                    dbTradesPeriod += 1;
                }
            }
            for (const [uid, cnt] of dbTradesByUser.entries()) {
                const row = unifiedUsers.get(uid);
                if (row) row.tradesCount = Math.max(row.tradesCount, cnt);
            }
        }

        const allUserRows = Array.from(unifiedUsers.values());

        const ms15m = cur - 15 * 60 * 1000;
        const ms24h = cur - 24 * 60 * 60 * 1000;
        const ms7d = cur - 7 * 24 * 60 * 60 * 1000;
        const ms30d = cur - 30 * 24 * 60 * 60 * 1000;

        let liveActiveUsers = 0;
        let activeUsers24h = 0;
        let activeUsers7d = 0;
        let activeUsers30d = 0;
        let totalSignupsTracked = 0;
        let periodSignups = 0;
        let tradesLoggedTotal = 0;

        const payingUserIds = new Set();
        const unlinkedProUsersList = [];
        for (const u of allUserRows) {
            if (u.lastActiveAt >= ms15m) liveActiveUsers += 1;
            if (u.lastActiveAt >= ms24h) activeUsers24h += 1;
            if (u.lastActiveAt >= ms7d) activeUsers7d += 1;
            if (u.lastActiveAt >= ms30d) activeUsers30d += 1;
            const createdRef = u.signedUpAt || 0;
            if (createdRef > 0) {
                totalSignupsTracked += 1;
                if (isAll || createdRef >= periodStartMs) periodSignups += 1;
            }
            tradesLoggedTotal += Number(u.tradesCount) || 0;

            const uKey = u.userId || (u.email ? `email:${u.email}` : '');
            const hasPaidReceipt = (Number(u.totalPaidEtb) || 0) > 0 || (uKey && paidByUserKey.has(uKey));
            const isAccessCodeOnly = uKey && accessCodeUserKeys.has(uKey) && !hasPaidReceipt;
            if (hasPaidReceipt) {
                payingUserIds.add(uKey);
                u.isUnlinkedPro = false;
                u.estimatedPaidEtb = 0;
            } else if (u.plan === 'pro' && !isOwnerEmail(u.email) && !isAccessCodeOnly) {
                payingUserIds.add(uKey);
                u.isUnlinkedPro = true;
                u.estimatedPaidEtb = Number(monthlyPriceEtb) > 0 ? Number(monthlyPriceEtb) : 0;
                unlinkedProUsersList.push({
                    userId: u.userId,
                    email: u.email,
                    signedUpAt: u.signedUpAt,
                    lastActiveAt: u.lastActiveAt,
                    planUpdatedAt: u.planUpdatedAt
                });
            } else {
                u.isUnlinkedPro = false;
                u.estimatedPaidEtb = 0;
            }
        }
        tradesLoggedTotal = Math.max(tradesLoggedTotal, dbTradesTotal);

        let liveVisitors15m = 0;
        let uniqueVisitorsPeriod = 0;
        const deviceBreakdown = { mobile: 0, desktop: 0 };
        for (const v of visitors.values()) {
            if (Number(v.lastSeenAt) >= ms15m) liveVisitors15m += 1;
            if (isAll || Number(v.lastSeenAt) >= periodStartMs) {
                uniqueVisitorsPeriod += 1;
                if (v.deviceType === 'mobile') deviceBreakdown.mobile += 1;
                else deviceBreakdown.desktop += 1;
            }
        }

        let totalCheckoutsPeriod = 0;
        for (const c of checkouts.values()) {
            if (isAll || Number(c.startedAt) >= periodStartMs) {
                totalCheckoutsPeriod += 1;
            }
        }

        let paywallViewsPeriod = 0;
        let telemetryTradesPeriod = 0;
        const sectionCounts = new Map();
        for (const ev of events) {
            if (ev.event === 'page_view' && ev.section && (isAll || Number(ev.ts) >= periodStartMs)) {
                sectionCounts.set(ev.section, (sectionCounts.get(ev.section) || 0) + 1);
            }
        }

        // Daily time-series construction
        const series = [];
        let dateKeys = [];
        if (isAll) {
            const keySet = new Set([
                ...daily.keys(),
                ...paymentDailyAgg.keys(),
                ...tradesDailyAgg.keys()
            ]);
            const allKeys = Array.from(keySet).sort();
            dateKeys = allKeys.length ? allKeys : [toUtcDateKey(cur)];
        } else {
            for (let i = daysCount - 1; i >= 0; i--) {
                dateKeys.push(toUtcDateKey(cur - i * 24 * 60 * 60 * 1000));
            }
        }

        for (const key of dateKeys) {
            const b = daily.get(key);
            const pAgg = paymentDailyAgg.get(key);
            const dbDayTrades = tradesDailyAgg.get(key) || 0;
            const bRev = b ? (Number(b.revenueEtb) || 0) : 0;
            const bPaid = b ? (Number(b.paidCount) || 0) : 0;
            const mergedRev = Math.max(bRev, pAgg ? pAgg.revenueEtb : 0);
            const mergedPaid = Math.max(bPaid, pAgg ? pAgg.paidCount : 0);
            const bTrades = b ? (Number(b.tradesLogged) || 0) : 0;
            const mergedTrades = Math.max(bTrades, dbDayTrades);

            if (b) {
                paywallViewsPeriod += Number(b.paywallViews) || 0;
                telemetryTradesPeriod += bTrades;
            }
            series.push({
                date: key,
                label: formatShortDateLabel(key),
                revenueEtb: Math.round(mergedRev * 100) / 100,
                paidCount: mergedPaid,
                dau: b && Array.isArray(b.activeUsers) ? b.activeUsers.length : 0,
                visitors: b && Array.isArray(b.visitors) ? b.visitors.length : 0,
                signups: b ? (Number(b.signups) || 0) : 0,
                logins: b ? (Number(b.logins) || 0) : 0,
                tradesLogged: mergedTrades
            });
        }

        // Fallback if payment was completed outside the explicit event buckets
        if (totalRevenueEtb > 0 && series.every(d => d.revenueEtb === 0)) {
            const latestBucket = series[series.length - 1];
            if (latestBucket) {
                latestBucket.revenueEtb = periodRevenueEtb;
                latestBucket.paidCount = periodPaidTransactionsCount;
            }
        }

        const totalRegisteredUsers = allUserRows.length;
        const activePayingFromEntitled = paymentSnapshot && Array.isArray(paymentSnapshot.entitled)
            ? paymentSnapshot.entitled.filter(e => e && e.gateway !== 'access-code' && !isOwnerEmail(e.email) && (!e.expiresAt || Number(e.expiresAt) > cur)).length
            : 0;
        const activePayingUsers = Math.max(payingUserIds.size, activePayingFromEntitled);
        const accessCodeUsers = Math.max(
            accessCodeUserKeys.size,
            paymentSnapshot && Array.isArray(paymentSnapshot.entitled)
                ? paymentSnapshot.entitled.filter(e => e && e.gateway === 'access-code' && (!e.expiresAt || Number(e.expiresAt) > cur)).length
                : 0,
            accessCodeRedemptions
        );

        const unlinkedProUsers = unlinkedProUsersList.length;
        const cleanMonthlyPrice = Number(monthlyPriceEtb) > 0 ? Number(monthlyPriceEtb) : 0;
        const estimatedUnlinkedCashEtb = cleanMonthlyPrice > 0
            ? Math.round(unlinkedProUsers * cleanMonthlyPrice * 100) / 100
            : 0;
        const totalEstimatedCashEtb = Math.round((totalRevenueEtb + estimatedUnlinkedCashEtb) * 100) / 100;
        let unlinkedInPeriodCount = 0;
        for (const up of unlinkedProUsersList) {
            const refTs = Number(up.planUpdatedAt) || Number(up.signedUpAt) || Number(up.lastActiveAt) || cur;
            if (isAll || refTs >= periodStartMs) unlinkedInPeriodCount += 1;
        }
        const periodEstimatedUnlinkedEtb = cleanMonthlyPrice > 0
            ? Math.round(unlinkedInPeriodCount * cleanMonthlyPrice * 100) / 100
            : 0;
        const periodEstimatedCashEtb = Math.round((periodRevenueEtb + periodEstimatedUnlinkedEtb) * 100) / 100;
        cycleBreakdown.unlinkedPro = {
            count: unlinkedProUsers,
            revenueEtb: estimatedUnlinkedCashEtb
        };
        const tradesLoggedPeriod = Math.max(telemetryTradesPeriod, dbTradesPeriod);

        const avgOrderEtb = paidTransactionsCount > 0 ? Math.round(totalRevenueEtb / paidTransactionsCount) : 0;
        const effectiveCheckouts = Math.max(totalCheckoutsPeriod, periodPaidTransactionsCount);
        const checkoutConversionPct = effectiveCheckouts > 0
            ? Math.min(100, Math.round((periodPaidTransactionsCount / effectiveCheckouts) * 1000) / 10)
            : 0;
        const paidConversionPct = totalRegisteredUsers > 0
            ? Math.min(100, Math.round((activePayingUsers / totalRegisteredUsers) * 1000) / 10)
            : 0;

        const topSections = Array.from(sectionCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([section, views]) => ({ section, views }));

        const recentPayments = mergedPayments
            .slice()
            .sort((a, b) => (Number(b.paidAt) || 0) - (Number(a.paidAt) || 0))
            .slice(0, 50);

        const recentEvents = events
            .slice()
            .sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0))
            .slice(0, 60);

        const recentUsers = allUserRows
            .slice()
            .sort((a, b) => {
                const rank = (p) => (p === 'pro' ? 2 : (p === 'owner' ? 1 : 0));
                const byTime = (Number(b.lastActiveAt) || 0) - (Number(a.lastActiveAt) || 0);
                if (byTime !== 0) return byTime;
                return rank(b.plan) - rank(a.plan);
            })
            .slice(0, 60);

        return {
            summary: {
                totalRegisteredUsers,
                totalSignupsTracked,
                periodSignups,
                liveNow15m: Math.max(liveActiveUsers, liveVisitors15m),
                liveActiveUsers15m: liveActiveUsers,
                liveVisitors15m,
                activeUsers24h,
                activeUsers7d,
                activeUsers30d,
                uniqueVisitorsPeriod,
                totalRevenueEtb: Math.round(totalRevenueEtb * 100) / 100,
                totalEstimatedCashEtb,
                periodRevenueEtb: Math.round(periodRevenueEtb * 100) / 100,
                periodEstimatedCashEtb,
                paidTransactionsCount,
                periodPaidTransactionsCount,
                averageOrderValueEtb: avgOrderEtb,
                activePayingUsers,
                unlinkedProUsers,
                unlinkedInPeriodCount,
                estimatedUnlinkedCashEtb,
                monthlyPriceEtb: cleanMonthlyPrice,
                accessCodeUsers,
                checkoutConversionPct,
                paidConversionPct,
                tradesLoggedTotal,
                tradesLoggedPeriod
            },
            funnel: {
                visitors: Math.max(uniqueVisitorsPeriod, totalRegisteredUsers),
                paywallViews: paywallViewsPeriod,
                checkoutsStarted: effectiveCheckouts,
                paymentsCompleted: periodPaidTransactionsCount
            },
            series,
            cycleBreakdown,
            deviceBreakdown,
            topSections,
            recentPayments,
            unlinkedProUsersList,
            recentEvents,
            recentUsers
        };
    }

    load();

    return {
        ALLOWED_CLIENT_EVENTS,
        touchUser,
        recordAuthEvent,
        recordCheckoutStarted,
        recordPaymentCompleted,
        backfillFromPaymentStore,
        recordClientEvent,
        getAnalyticsReport
    };
}

module.exports = {
    ALLOWED_CLIENT_EVENTS,
    toUtcDateKey,
    createTelemetryStore
};
