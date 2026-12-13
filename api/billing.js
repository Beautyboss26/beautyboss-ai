const c = require('../lib/core');
module.exports = async function handler(req, res) {
  c.secure(res);
  try {
    if (req.method === 'GET') {
      if (String(req.query?.verify || '') !== '1') return res.status(200).json({ enabled: process.env.BILLING_ENABLED === 'true' });
      const owner = await c.user(req);
      if (!process.env.BILLING_ADMIN_EMAIL || owner.email?.toLowerCase() !== process.env.BILLING_ADMIN_EMAIL.toLowerCase()) throw c.httpError(403, 'Not authorized.');
      // Read-only owner preflight. Never return credentials, account data or create charges.
      const billingEnabled = process.env.BILLING_ENABLED === 'true';
      const failures = {};
      const classify = error => {
        const status = error?.statusCode ?? error?.status;
        if ([400, 401, 403, 404, 429, 500, 502, 503, 504].includes(status)) return 'http_' + status;
        if (error?.type === 'StripeConnectionError') return 'connection_error';
        if (error?.type === 'StripeAuthenticationError') return 'authentication_error';
        if (error?.type === 'StripePermissionError') return 'permission_error';
        return 'unexpected_error';
      };
      const check = async (name, operation) => {
        try { return await operation(); }
        catch (error) { failures[name] = classify(error); return null; }
      };
      const stripe = await check('stripeClient', () => c.payments());
      if (!stripe) return res.status(200).json({ ready: false, billingEnabled, failures });
      const expectedAccount = await check('accountConfiguration', () => c.required('STRIPE_ACCOUNT_ID'));
      const priceId = await check('priceConfiguration', () => c.required('STRIPE_PRICE_ID'));
      const portalId = await check('portalConfiguration', () => c.required('STRIPE_PORTAL_CONFIGURATION_ID'));
      const [price, account, portal] = await Promise.all([
        priceId ? check('price', () => stripe.prices.retrieve(priceId)) : null,
        check('account', () => stripe.accounts.retrieve()),
        portalId ? check('portal', () => stripe.billingPortal.configurations.retrieve(portalId)) : null
      ]);
      const portalChecks = {
        correctConfiguration: Boolean(portalId && portal?.id === portalId),
        active: portal?.active === true,
        liveMode: portal?.livemode === true,
        cancellationEnabled: portal?.features?.subscription_cancel?.enabled === true,
        cancellationAtPeriodEnd: portal?.features?.subscription_cancel?.mode === 'at_period_end'
      };
      const checks = {
        liveMode: c.stripeMode() === 'live' && price?.livemode === true,
        monthlyPrice: Boolean(price?.active && price.currency === 'usd' && price.unit_amount === 999 && price.recurring?.interval === 'month' && price.recurring?.interval_count === 1),
        correctAccount: Boolean(expectedAccount && account?.id === expectedAccount),
        chargesEnabled: account?.charges_enabled === true,
        payoutsEnabled: account?.payouts_enabled === true,
        cancellationEnabled: Boolean(portal?.id === portalId && portal?.active === true && portal?.livemode === true && portal?.features?.subscription_cancel?.enabled === true && portal?.features?.subscription_cancel?.mode === 'at_period_end')
      };
      return res.status(200).json({ ready: Object.keys(failures).length === 0 && Object.values(checks).every(Boolean), billingEnabled, checks, portalChecks, failures });
    }
    if (req.method !== 'POST') throw c.httpError(405, 'Method not allowed.');
    c.sameOrigin(req);
    const account = await c.user(req);
    const { action } = c.body(req);
    // Fail closed before initializing any Stripe client or reading billing configuration.
    if (action === 'checkout' && process.env.BILLING_ENABLED !== 'true') throw c.httpError(503, 'Pro subscriptions are coming soon.');
    const stripe = c.payments();
    const priceId = c.required('STRIPE_PRICE_ID');
    const appUrl = new URL(c.required('APP_URL'));
    if (appUrl.protocol !== 'https:') throw c.httpError(503, 'Checkout is not configured.');
    let plan = await c.membership(account);
    if (action === 'portal') {
      if (!plan.customer) throw c.httpError(400, 'No billing account yet.');
      const portalParams = { customer: plan.customer, return_url: appUrl.href };
      if (c.stripeMode() === 'live') portalParams.configuration = c.required('STRIPE_PORTAL_CONFIGURATION_ID');
      const portal = await stripe.billingPortal.sessions.create(portalParams);
      return res.status(200).json({ url: portal.url });
    }
    if (action !== 'checkout') throw c.httpError(400, 'Invalid billing action.');
    if (plan.hasSubscription) throw c.httpError(409, 'You already have a subscription. Manage billing instead.');
    const price = await stripe.prices.retrieve(priceId);
    if (price.livemode !== (c.stripeMode() === 'live') || !price.active || price.currency !== 'usd' || price.unit_amount !== 999 || price.recurring?.interval !== 'month' || price.recurring?.interval_count !== 1) throw c.httpError(503, 'The subscription price is not configured correctly.');
    if (!plan.customer) {
      const customer = await stripe.customers.create({ email: account.email, metadata: { bb_user_id: account.id } }, { idempotencyKey: 'bb-customer-' + account.id });
      await c.db(c.profileTable() + '?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ user_id: account.id, stripe_customer_id: customer.id }) });
      plan = await c.membership(account);
      if (!plan.customer) throw c.httpError(503, 'Could not prepare billing.');
      if (plan.hasSubscription) throw c.httpError(409, 'You already have a subscription.');
    }
    const open = await stripe.checkout.sessions.list({ customer: plan.customer, status: 'open', limit: 10 });
    if (open.data.some(s => s.mode === 'subscription' && s.url)) return res.status(200).json({ url: open.data.find(s => s.mode === 'subscription' && s.url).url });
    const success = new URL(appUrl.href); success.searchParams.set('billing', 'success');
    const session = await stripe.checkout.sessions.create({ mode: 'subscription', customer: plan.customer,
      client_reference_id: account.id, line_items: [{ price: priceId, quantity: 1 }],
      subscription_data: { metadata: { bb_user_id: account.id } },
      success_url: success.href, cancel_url: appUrl.href
    }, { idempotencyKey: 'bb-checkout-' + account.id + '-' + Math.floor(Date.now() / 3600000) });
    return res.status(200).json({ url: session.url });
  } catch (error) { return c.fail(res, error); }
};
