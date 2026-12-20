import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createTelemetryStore, toUtcDateKey } = require('./telemetry-store.js');

function tempFile(name) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tv-telemetry-'));
    return path.join(dir, name);
}

test('backfills historical payments from paymentStore idempotently and deduplicates by txRef', () => {
    const file = tempFile('telemetry.json');
    let nowMs = Date.UTC(2026, 11, 10, 12, 0, 0);
    const store = createTelemetryStore({ filePath: file, now: () => nowMs });

    const snapshot = {
        pending: [
            { txRef: 'TVJ-PEND-1', userId: 'u-pend', email: 'pend@example.com', amount: 1500, currency: 'ETB', billingCycle: 'monthly', createdAt: nowMs - 3600_000 }
        ],
        entitled: [
            { userId: 'u-1', email: 'buyer1@example.com', plan: 'pro', billingCycle: 'monthly', txRef: 'TVJ-PAID-1', amount: 1500, currency: 'ETB', gateway: 'bg-gateway', verifiedAt: nowMs - 7200_000 },
            { userId: 'u-2', email: 'code@example.com', plan: 'pro', billingCycle: 'monthly', txRef: 'TVJ-CODE-AAAA', amount: 0, currency: 'ETB', gateway: 'access-code', verifiedAt: nowMs - 1800_000 }
        ]
    };

    const first = store.backfillFromPaymentStore(snapshot);
    assert.equal(first.addedPayments, 2);
    assert.equal(first.addedCheckouts, 1);

    // Running backfill again does not double count
    const second = store.backfillFromPaymentStore(snapshot);
    assert.equal(second.addedPayments, 0);
    assert.equal(second.addedCheckouts, 0);

    const report = store.getAnalyticsReport({ rangeDays: 30, paymentSnapshot: snapshot, nowMs });
    assert.equal(report.summary.totalRevenueEtb, 1500);
    assert.equal(report.summary.paidTransactionsCount, 1);
    assert.equal(report.summary.activePayingUsers, 1);
    assert.equal(report.summary.accessCodeUsers, 1);
    assert.equal(report.summary.totalRegisteredUsers, 3);
});

test('tracks auth, client events, DAU/WAU/MAU, live 15m users, conversion, and persists cleanly', () => {
    const file = tempFile('telemetry2.json');
    const baseNow = Date.UTC(2026, 11, 18, 10, 0, 0);
    let nowMs = baseNow;
    const store = createTelemetryStore({ filePath: file, now: () => nowMs });

    // Rejected unknown event
    const bad = store.recordClientEvent({ event: 'malicious_hack', vid: 'v1' });
    assert.equal(bad.accepted, false);

    // User 1 signs up 10 days ago on desktop
    nowMs = baseNow - 10 * 24 * 60 * 60 * 1000;
    store.recordAuthEvent({ type: 'signup', userId: 'u1', email: 'one@trade.io', deviceType: 'desktop', ts: nowMs });
    store.recordClientEvent({ event: 'page_view', vid: 'vid-1', userId: 'u1', email: 'one@trade.io', section: 'dashboard', deviceType: 'desktop', ts: nowMs });

    // User 2 visits today on mobile, views paywall, starts checkout, completes payment, logs trade
    nowMs = baseNow - 5 * 60 * 1000; // 5 mins ago (live 15m)
    store.recordClientEvent({ event: 'page_view', vid: 'vid-2', section: 'landing', deviceType: 'mobile', ts: nowMs });
    store.recordAuthEvent({ type: 'signup', userId: 'u2', email: 'two@trade.io', deviceType: 'mobile', vid: 'vid-2', ts: nowMs });
    store.recordClientEvent({ event: 'paywall_view', vid: 'vid-2', userId: 'u2', email: 'two@trade.io', section: 'dashboard', deviceType: 'mobile', ts: nowMs });
    store.recordCheckoutStarted({ txRef: 'TVJ-NEW-2', userId: 'u2', email: 'two@trade.io', amount: 3900, currency: 'ETB', billingCycle: 'quarterly', ts: nowMs });
    store.recordPaymentCompleted({ txRef: 'TVJ-NEW-2', userId: 'u2', email: 'two@trade.io', amount: 3900, currency: 'ETB', billingCycle: 'quarterly', gateway: 'bg-gateway', paidAt: nowMs });
    store.recordClientEvent({ event: 'trade_logged', vid: 'vid-2', userId: 'u2', email: 'two@trade.io', section: 'journal', deviceType: 'mobile', meta: { symbol: 'XAUUSD' }, ts: nowMs });

    // Duplicate txRef should be ignored
    store.recordPaymentCompleted({ txRef: 'TVJ-NEW-2', userId: 'u2', email: 'two@trade.io', amount: 3900, currency: 'ETB', billingCycle: 'quarterly', paidAt: nowMs });

    // Reload from disk into new instance
    const reloaded = createTelemetryStore({ filePath: file, now: () => baseNow });
    const report = reloaded.getAnalyticsReport({ rangeDays: 30, nowMs: baseNow });

    assert.equal(report.summary.totalRegisteredUsers, 2);
    assert.equal(report.summary.liveNow15m, 1);
    assert.equal(report.summary.activeUsers24h, 1);
    assert.equal(report.summary.activeUsers7d, 1);
    assert.equal(report.summary.activeUsers30d, 2);
    assert.equal(report.summary.totalRevenueEtb, 3900);
    assert.equal(report.summary.periodRevenueEtb, 3900);
    assert.equal(report.summary.paidTransactionsCount, 1);
    assert.equal(report.summary.checkoutConversionPct, 100);
    assert.equal(report.summary.tradesLoggedTotal, 1);
    assert.equal(report.deviceBreakdown.mobile, 1);
    assert.equal(report.deviceBreakdown.desktop, 1);
    assert.equal(report.cycleBreakdown.quarterly.count, 1);
    assert.equal(report.cycleBreakdown.quarterly.revenueEtb, 3900);

    const todayKey = toUtcDateKey(baseNow);
    const todaySeries = report.series.find(d => d.date === todayKey);
    assert.ok(todaySeries);
    assert.equal(todaySeries.revenueEtb, 3900);
    assert.equal(todaySeries.dau, 1);
    assert.equal(todaySeries.tradesLogged, 1);
});

test('hydrates Pro members, durable app_metadata receipts, and trades even when local paymentStore is empty', () => {
    const file = tempFile('telemetry3.json');
    const baseNow = Date.UTC(2026, 11, 18, 12, 0, 0);
    const store = createTelemetryStore({ filePath: file, now: () => baseNow });

    const report = store.getAnalyticsReport({
        rangeDays: 30,
        paymentSnapshot: { pending: [], entitled: [], redeemedCodes: [] },
        monthlyPriceEtb: 3,
        privilegedEmails: ['owner@trade.io'],
        supabaseUsers: [
            { id: 'u-owner', email: 'owner@trade.io', created_at: '2026-12-01T10:00:00Z', last_sign_in_at: '2026-12-18T11:55:00Z', app_metadata: {} },
            {
                id: 'u-paid-1',
                email: 'payer1@trade.io',
                created_at: '2026-12-10T10:00:00Z',
                last_sign_in_at: '2026-12-18T10:00:00Z',
                app_metadata: {
                    tv_payments: [
                        { txRef: 'tvj-payer1-abc', amount: 3, currency: 'ETB', billingCycle: 'monthly', gateway: 'bg-gateway', paidAt: baseNow - 2 * 24 * 60 * 60 * 1000 }
                    ],
                    tv_subscription: { plan: 'pro', billingCycle: 'monthly', paidAt: baseNow - 2 * 24 * 60 * 60 * 1000 }
                }
            },
            { id: 'u-paid-2', email: 'payer2@trade.io', created_at: '2026-12-12T10:00:00Z', last_sign_in_at: '2026-12-17T10:00:00Z', app_metadata: {} }
        ],
        supabaseProfiles: [
            { id: 'u-owner', email: 'owner@trade.io', plan: 'owner' },
            { id: 'u-paid-1', email: 'payer1@trade.io', plan: 'pro' },
            { id: 'u-paid-2', email: 'payer2@trade.io', plan: 'pro' }
        ],
        supabaseTrades: [
            { id: 'tr-1', user_id: 'u-paid-1', symbol: 'XAUUSD', created_at: '2026-12-17T15:00:00Z' },
            { id: 'tr-2', user_id: 'u-paid-2', symbol: 'EURUSD', created_at: '2026-12-18T09:00:00Z' }
        ],
        nowMs: baseNow
    });

    assert.equal(report.summary.totalRegisteredUsers, 3);
    assert.equal(report.summary.activePayingUsers, 2);
    assert.equal(report.summary.unlinkedProUsers, 1);
    assert.equal(report.summary.unlinkedInPeriodCount, 1);
    assert.equal(report.summary.estimatedUnlinkedCashEtb, 3);
    assert.equal(report.summary.totalRevenueEtb, 3);
    assert.equal(report.summary.totalEstimatedCashEtb, 6);
    assert.equal(report.summary.periodEstimatedCashEtb, 6);
    assert.equal(report.summary.paidTransactionsCount, 1);
    assert.equal(report.summary.tradesLoggedTotal, 2);
    assert.equal(report.summary.tradesLoggedPeriod, 2);
    assert.equal(report.cycleBreakdown.monthly.count, 1);
    assert.equal(report.cycleBreakdown.unlinkedPro.count, 1);
    assert.equal(report.cycleBreakdown.unlinkedPro.revenueEtb, 3);
    assert.equal(report.recentPayments.length, 1);
    assert.equal(report.recentPayments[0].txRef, 'tvj-payer1-abc');
    const unlinkedRow = report.recentUsers.find(u => u.userId === 'u-paid-2');
    assert.ok(unlinkedRow);
    assert.equal(unlinkedRow.isUnlinkedPro, true);
    assert.equal(unlinkedRow.estimatedPaidEtb, 3);
});

test('recovers payment receipt from app_metadata.tv_subscription when tv_payments is absent', () => {
    const file = tempFile('telemetry4.json');
    const baseNow = Date.UTC(2026, 11, 18, 12, 0, 0);
    const store = createTelemetryStore({ filePath: file, now: () => baseNow });

    const report = store.getAnalyticsReport({
        rangeDays: 30,
        monthlyPriceEtb: 1500,
        supabaseUsers: [
            {
                id: 'u-sub',
                email: 'sub@trade.io',
                created_at: '2026-12-10T10:00:00Z',
                app_metadata: {
                    tv_subscription: {
                        plan: 'pro',
                        billingCycle: 'monthly',
                        txRef: 'tvj-sub-only-1',
                        amount: 1500,
                        currency: 'ETB',
                        gateway: 'bg-gateway',
                        paidAt: baseNow - 86400_000
                    }
                }
            }
        ],
        supabaseProfiles: [
            { id: 'u-sub', email: 'sub@trade.io', plan: 'pro' }
        ],
        nowMs: baseNow
    });

    assert.equal(report.summary.activePayingUsers, 1);
    assert.equal(report.summary.unlinkedProUsers, 0);
    assert.equal(report.summary.totalRevenueEtb, 1500);
    assert.equal(report.summary.totalEstimatedCashEtb, 1500);
    assert.equal(report.recentPayments.length, 1);
    assert.equal(report.recentPayments[0].txRef, 'tvj-sub-only-1');
});

