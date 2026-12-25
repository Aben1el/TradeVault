import test from 'node:test';
import assert from 'node:assert/strict';
import paymentLogic from './payment-logic.js';

const {
    isPrivilegedEmail,
    normalizePlan,
    isPaidPlan,
    shouldGateJournalAccess,
    parsePriceEtb,
    formatEtbPrice,
    isValidTxRef,
    buildTxRef,
    txRefMatchesUser,
    validateGatewayBaseUrl,
    resolveGatewayEndpointUrl,
    validateCheckoutUrl,
    extractCheckoutUrl,
    isStaticHostWithoutApi,
    classifyCheckoutResponse,
    parseGatewayVerifyStatus,
    splitDisplayName,
    buildGatewayInitPayload,
    normalizeBillingCycle,
    calculatePlanPricing,
    getAllPlanOptions,
    computeExpiryTimestamp
} = paymentLogic;

test('plan normalization, privileged email allowlist, and journal gating enforce auth and access', () => {
    assert.equal(normalizePlan('FREE'), 'free');
    assert.equal(normalizePlan('pro'), 'pro');
    assert.equal(normalizePlan('owner'), 'owner');
    assert.equal(normalizePlan('paid'), 'pro');

    assert.equal(isPaidPlan('free'), false);
    assert.equal(isPaidPlan('pro'), true);
    assert.equal(isPaidPlan('owner'), true);

    assert.equal(isPrivilegedEmail('ABENIELLLLL@gmail.com'), true);
    assert.equal(isPrivilegedEmail('  abenielllll@gmail.com  '), true);
    assert.equal(isPrivilegedEmail('other@gmail.com'), false);
    assert.equal(isPrivilegedEmail(''), false);

    assert.deepEqual(
        shouldGateJournalAccess({ isAuthenticated: false, plan: 'pro', serverEntitled: true, email: 'abenielllll@gmail.com' }),
        { allowed: false, reason: 'unauthenticated' }
    );
    assert.deepEqual(
        shouldGateJournalAccess({ isAuthenticated: true, plan: 'free', serverEntitled: false, email: 'abenielllll@gmail.com' }),
        { allowed: true, reason: 'granted' }
    );
    assert.deepEqual(
        shouldGateJournalAccess({ isAuthenticated: true, plan: 'free', serverEntitled: false, email: 'other@gmail.com' }),
        { allowed: false, reason: 'payment_required' }
    );
    assert.deepEqual(
        shouldGateJournalAccess({ isAuthenticated: true, plan: 'pro', serverEntitled: false }),
        { allowed: true, reason: 'granted' }
    );
    assert.deepEqual(
        shouldGateJournalAccess({ isAuthenticated: true, plan: 'free', serverEntitled: true }),
        { allowed: true, reason: 'granted' }
    );
});

test('tx_ref generation binds deterministically to user and passes validation', () => {
    const uid = 'a9c4b211-8899-4d33-9900-112233445566';
    const ref = buildTxRef(uid, 1734300000000, 'abcdef123456');
    assert.equal(isValidTxRef(ref), true);
    assert.equal(txRefMatchesUser(ref, uid), true);
    assert.equal(txRefMatchesUser(ref, 'ffffffff-0000-0000-0000-000000000000'), false);
    assert.equal(isValidTxRef('../bad'), false);
    assert.equal(isValidTxRef('short'), false);
});

test('SSRF and checkout URL validators reject non-HTTPS and private targets', () => {
    assert.equal(validateGatewayBaseUrl(''), 'https://birrgate.onrender.com/api/v1');
    assert.equal(validateGatewayBaseUrl('https://api.birrgate.com/v1/'), 'https://api.birrgate.com/v1');
    assert.equal(validateGatewayBaseUrl('http://api.chapa.co/v1'), '');
    assert.equal(validateGatewayBaseUrl('https://127.0.0.1/v1'), '');
    assert.equal(validateGatewayBaseUrl('https://169.254.169.254/latest'), '');
    assert.equal(validateGatewayBaseUrl('https://localhost:3000/api'), '');
    assert.equal(validateGatewayBaseUrl('https://10.0.0.5/api'), '');
    assert.equal(validateGatewayBaseUrl('https://user:pass@api.chapa.co/v1'), '');

    assert.equal(
        resolveGatewayEndpointUrl('https://birrgate.onrender.com/api/v1', '/api/v1/transaction/initialize'),
        'https://birrgate.onrender.com/api/v1/transaction/initialize'
    );
    assert.equal(
        resolveGatewayEndpointUrl('https://birrgate.onrender.com/api/v1', '/transaction/verify', '/api/v1/transaction/verify'),
        'https://birrgate.onrender.com/api/v1/transaction/verify'
    );
    assert.equal(
        resolveGatewayEndpointUrl('https://birrgate.onrender.com', '/api/v1/transaction/verify', '/api/v1/transaction/verify'),
        'https://birrgate.onrender.com/api/v1/transaction/verify'
    );

    assert.equal(validateCheckoutUrl('https://checkout.chapa.co/checkout/payment/abc'), 'https://checkout.chapa.co/checkout/payment/abc');
    assert.equal(validateCheckoutUrl('javascript:alert(1)'), '');
    assert.equal(validateCheckoutUrl('http://checkout.chapa.co/pay'), '');
    assert.equal(validateCheckoutUrl('https://192.168.1.10/pay'), '');

    assert.equal(
        extractCheckoutUrl({ status: 'success', data: { checkout_url: 'https://birrgate.onrender.com/pay/chk_123' } }),
        'https://birrgate.onrender.com/pay/chk_123'
    );
    assert.equal(
        extractCheckoutUrl({ status: 'success', data: { checkout_url: '/pay/chk_456' } }, 'https://birrgate.onrender.com/api/v1'),
        'https://birrgate.onrender.com/pay/chk_456'
    );
    assert.equal(
        extractCheckoutUrl({ status: 'success', data: { checkout_url: '//evil.example/pay' } }),
        ''
    );
    assert.equal(
        extractCheckoutUrl({ status: 'success', data: { checkout_url: 'javascript:alert(1)' } }),
        ''
    );
    assert.equal(
        extractCheckoutUrl({ status: 'success', data: { checkoutUrl: 'https://birrgate.onrender.com/pay/chk_camel' } }),
        'https://birrgate.onrender.com/pay/chk_camel'
    );
    assert.equal(
        extractCheckoutUrl({ status: 'success', redirect_url: 'https://birrgate.onrender.com/pay/chk_redir' }),
        'https://birrgate.onrender.com/pay/chk_redir'
    );
    assert.equal(
        extractCheckoutUrl(
            { status: 'success', data: { checkout_url: 'https://localhost:10000/pay/tvj-abc?session=tok123' } },
            'https://birrgate.onrender.com/api/v1'
        ),
        'https://birrgate.onrender.com/pay/tvj-abc?session=tok123'
    );
});

test('static host detection and checkout response classification report accurate actionable states', () => {
    assert.equal(isStaticHostWithoutApi('aben1el.github.io', ''), true);
    assert.equal(isStaticHostWithoutApi('aben1el.github.io', 'https://api.tradevault.example'), false);
    assert.equal(isStaticHostWithoutApi('localhost', ''), false);

    const staticFail = classifyCheckoutResponse({ httpOk: false, status: 405, data: null, staticHostWithoutApi: true });
    assert.equal(staticFail.ok, false);
    assert.equal(staticFail.suggestCode, true);
    assert.match(staticFail.error, /static site|payment server/i);

    const badUrl = classifyCheckoutResponse({
        httpOk: true,
        status: 200,
        data: { ok: true, checkout_url: 'http://insecure.example/pay' }
    });
    assert.equal(badUrl.ok, false);
    assert.match(badUrl.error, /invalid checkout link/i);

    const ready = classifyCheckoutResponse({
        httpOk: true,
        status: 200,
        data: { ok: true, tx_ref: 'tvj-1234-abc', checkout_url: 'https://birrgate.onrender.com/pay/ok' }
    });
    assert.equal(ready.ok, true);
    assert.equal(ready.checkoutUrl, 'https://birrgate.onrender.com/pay/ok');
});

test('parseGatewayVerifyStatus enforces completed status, currency, tx_ref, and minimum amount', () => {
    const ok = parseGatewayVerifyStatus(
        { status: 'success', data: { status: 'success', tx_ref: 'tvj-a9c4b211-abc', amount: 3, currency: 'ETB' } },
        3,
        'ETB',
        'tvj-a9c4b211-abc'
    );
    assert.equal(ok.verified, true);
    assert.equal(ok.amount, 3);

    const pending = parseGatewayVerifyStatus(
        { status: 'success', data: { status: 'pending', tx_ref: 'tvj-a9c4b211-abc', amount: 3, currency: 'ETB' } },
        3,
        'ETB',
        'tvj-a9c4b211-abc'
    );
    assert.equal(pending.verified, false);

    const underpaid = parseGatewayVerifyStatus(
        { status: 'success', data: { status: 'success', tx_ref: 'tvj-a9c4b211-abc', amount: 1, currency: 'ETB' } },
        3,
        'ETB',
        'tvj-a9c4b211-abc'
    );
    assert.equal(underpaid.verified, false);
    assert.equal(underpaid.status, 'underpaid');

    const wrongCurrency = parseGatewayVerifyStatus(
        { status: 'success', data: { status: 'success', tx_ref: 'tvj-a9c4b211-abc', amount: 3, currency: 'USD' } },
        3,
        'ETB',
        'tvj-a9c4b211-abc'
    );
    assert.equal(wrongCurrency.verified, false);

    const wrongRef = parseGatewayVerifyStatus(
        { status: 'success', data: { status: 'success', tx_ref: 'other-ref', amount: 3, currency: 'ETB' } },
        3,
        'ETB',
        'tvj-a9c4b211-abc'
    );
    assert.equal(wrongRef.verified, false);

    const missingAmount = parseGatewayVerifyStatus(
        { status: 'success', data: { status: 'success', tx_ref: 'tvj-a9c4b211-abc', currency: 'ETB' } },
        3,
        'ETB',
        'tvj-a9c4b211-abc'
    );
    assert.equal(missingAmount.verified, false);
    assert.equal(missingAmount.status, 'invalid_amount');

    const missingCurrency = parseGatewayVerifyStatus(
        { status: 'success', data: { status: 'success', tx_ref: 'tvj-a9c4b211-abc', amount: 3 } },
        3,
        'ETB',
        'tvj-a9c4b211-abc'
    );
    assert.equal(missingCurrency.verified, false);
    assert.equal(missingCurrency.status, 'currency_mismatch');

    const missingRef = parseGatewayVerifyStatus(
        { status: 'success', data: { status: 'success', amount: 3, currency: 'ETB' } },
        3,
        'ETB',
        'tvj-a9c4b211-abc'
    );
    assert.equal(missingRef.verified, false);
    assert.equal(missingRef.status, 'mismatch');
});

test('price parsing, subscription multi-month discounts, expiry timestamps, and name splitting', () => {
    assert.equal(parsePriceEtb('150'), 150);
    assert.equal(parsePriceEtb('-5', 3), 3);
    assert.equal(formatEtbPrice(3), '3 ETB');
    assert.equal(formatEtbPrice(2.55), '2.55 ETB');
    assert.equal(formatEtbPrice(8.4), '8.40 ETB');

    assert.equal(normalizeBillingCycle('3m'), 'quarterly');
    assert.equal(normalizeBillingCycle('annual'), 'yearly');
    assert.equal(normalizeBillingCycle('unknown'), 'monthly');

    const m1 = calculatePlanPricing(500, 'monthly');
    assert.equal(m1.totalEtb, 500);
    assert.equal(m1.discountPct, 0);
    assert.equal(m1.savingsEtb, 0);
    assert.equal(m1.durationDays, 30);

    const m3 = calculatePlanPricing(500, 'quarterly');
    assert.equal(m3.fullPriceEtb, 1500);
    assert.equal(m3.discountPct, 15);
    assert.equal(m3.totalEtb, 1275);
    assert.equal(m3.perMonthEtb, 425);
    assert.equal(m3.savingsEtb, 225);
    assert.equal(m3.durationDays, 90);

    const y1 = calculatePlanPricing(500, 'yearly');
    assert.equal(y1.fullPriceEtb, 6000);
    assert.equal(y1.discountPct, 30);
    assert.equal(y1.totalEtb, 4200);
    assert.equal(y1.perMonthEtb, 350);
    assert.equal(y1.savingsEtb, 1800);
    assert.equal(y1.durationDays, 365);

    const unitPlans = getAllPlanOptions(1);
    assert.equal(unitPlans.length, 3);
    assert.equal(unitPlans[0].totalEtb, 1);
    assert.equal(unitPlans[1].totalEtb, 2.55);
    assert.equal(unitPlans[2].totalEtb, 8.4);

    assert.equal(computeExpiryTimestamp(30, 1_000_000), 1_000_000 + 30 * 86_400_000);
    assert.equal(computeExpiryTimestamp(0, 1_000_000), null);

    assert.deepEqual(splitDisplayName({ full_name: 'Abeniel Tesfaye', email: 'a@b.com' }, {}), {
        email: 'a@b.com',
        firstName: 'Abeniel',
        lastName: 'Tesfaye'
    });

    const gwPayload = buildGatewayInitPayload({
        amountEtb: 1275,
        email: 'Trader@Example.com',
        firstName: 'Abeniel',
        lastName: 'Tesfaye',
        txRef: 'tvj-1234-abc-999',
        description: '3-Month Journal Access (15% off)',
        returnUrl: 'https://tradevault.app/index.html?payment=verify',
        callbackUrl: 'https://tradevault.app/api/payments/webhook',
        projectName: 'TradeVault',
        telebirrNumber: '0987083605',
        telebirrName: 'Abenezer'
    });
    assert.equal(gwPayload.amount, '1275');
    assert.equal(gwPayload.currency, 'ETB');
    assert.equal(gwPayload.email, 'trader@example.com');
    assert.equal(gwPayload.project_name, 'TradeVault');
    assert.equal(gwPayload.telebirr_number, '0987083605');
    assert.equal(gwPayload.telebirr_name, 'Abenezer');
    assert.equal('project_id' in gwPayload, false);
    assert.equal(gwPayload.customization.title, 'TradeVault Journal');
    assert.equal(gwPayload.customization.description, '3-Month Journal Access (15% off)');
});
