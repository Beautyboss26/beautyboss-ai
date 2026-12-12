const c = require('../lib/core');
module.exports = async function handler(req, res) {
  c.secure(res);
  try {
    if (req.method === 'GET') {
      if (String(req.query?.verify || '') !== '1') return res.status(200).json({ enabled: process.env.BILLING_ENABLED === 'true' });
      const owner = await c.user(req);
      if (!process.env.BILLING_ADMIN_EMAIL || owner.email?.toLowerCase() !== process.env.BILLING_ADMIN_EMAIL.toLowerCase()) throw c.httpError(403, 'Not authorized.');
      // Read-only owner preflight. Never return credentials, account data or create charges.
      const stripe = c.payments();
      const expectedAccount = c.required('STRIPE_ACCOUNT_ID');
      const [price, account, portals] = await Promise.all([
        stripe.prices.retrieve(c.required('STRIPE_PRICE_ID')),
        stripe.accounts.retrieve(expectedAccount),
        stripe.billingPortal.configurations.list({ active: true, limit: 100 })
      ]);
      const checks = {
        liveMode: c.stripeMode() === 'live' && price.livemode === true,
        monthlyPrice: price.active && price.currency === 'usd' && price.unit_amount === 999 && price.recurring?.interval === 'month' && price.recurring?.interval_count === 1,
        correctAccount: account.id === expectedAccount,
        chargesEnabled: account.charges_enabled === true,
        payoutsEnabled: account.payouts_enabled === true,
        cancellationEnabled: portals.data.some(p => p.is_default && p.features?.subscription_cancel?.enabled === true)
      };
      return res.status(200).json({ ready: Object.values(checks).every(Boolean), billingEnabled: process.env.BILLING_ENABLED === 'true', checks });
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
      const portal = await stripe.billingPortal.sessions.create({ customer: plan.customer, return_url: appUrl.href });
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
