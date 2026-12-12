const c = require('../lib/core');
module.exports = async function handler(req, res) {
  c.secure(res);
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const parts = [];
    let size = 0;
    if (Buffer.isBuffer(req.body)) parts.push(req.body);
    else if (typeof req.body === 'string') parts.push(Buffer.from(req.body));
    else {
      for await (const chunk of req) {
        const part = Buffer.from(chunk); size += part.length;
        if (size > 1000000) throw Error('Too large');
        parts.push(part);
      }
    }
    c.payments().webhooks.constructEvent(Buffer.concat(parts), req.headers['stripe-signature'], c.required('STRIPE_WEBHOOK_SECRET'));
    // Access is determined directly from Stripe on every protected request;
    // webhook delivery ordering or stale events cannot grant access.
    return res.status(200).json({ received: true });
  } catch { return res.status(400).json({ error: 'Webhook verification failed' }); }
};
module.exports.config = { api: { bodyParser: false } };
