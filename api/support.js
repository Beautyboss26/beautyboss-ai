const c = require('../lib/core');
module.exports = async function handler(req, res) {
  c.secure(res);
  try {
    if (req.method !== 'POST') throw c.httpError(405, 'Method not allowed.');
    c.sameOrigin(req);
    const account = await c.user(req);
    const { message } = c.body(req);
    if (typeof message !== 'string' || message.trim().length < 10 || message.trim().length > 2000)
      throw c.httpError(400, 'Enter a support message of 10–2000 characters.');
    const accepted = await c.db('rpc/bb_submit_support', {
      method: 'POST', body: JSON.stringify({ p_user_id: account.id, p_message: message.trim() })
    });
    if (accepted !== true) throw c.httpError(429, 'You have reached your daily support message limit. Please try again tomorrow.');
    return res.status(200).json({ received: true });
  } catch (error) { return c.fail(res, error); }
};
