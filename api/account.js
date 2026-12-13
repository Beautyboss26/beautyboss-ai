const c = require('../lib/core');
module.exports = async function handler(req, res) {
  c.secure(res);
  try {
    if (req.method === 'GET') {
      const account = await c.user(req);
      const plan = await c.membership(account);
      const day = new Date().toISOString().slice(0, 10);
      const rows = await c.db('bb_usage?user_id=eq.' + account.id + '&day=eq.' + day + '&select=used');
      const history = plan.pro ? await c.db('bb_history?user_id=eq.' + account.id + '&select=tool,result,created_at&order=created_at.desc&limit=20') : [];
      return res.status(200).json({ email: account.email, pro: plan.pro, hasSubscription: !!plan.hasSubscription, remaining: Math.max(0, c.quota(plan.pro) - (rows[0]?.used || 0)), history });
    }
    if (req.method !== 'POST') throw c.httpError(405, 'Method not allowed.');
    c.sameOrigin(req);
    const { action, email, code } = c.body(req);
    if (action === 'logout') {
      const token = c.sessionToken(req);
      if (token) await c.supa('/auth/v1/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } }).catch(() => {});
      c.setSession(res, '', 0);
      return res.status(200).json({ ok: true });
    }
    if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw c.httpError(400, 'Enter a valid email address.');
    c.nativeTester(email);
    if (action === 'request') {
      await c.supa('/auth/v1/otp', { method: 'POST', body: JSON.stringify({ email: email.trim(), create_user: true }) });
      return res.status(200).json({ ok: true });
    }
    if (action === 'verify') {
      if (typeof code !== 'string' || !/^\d{6,10}$/.test(code)) throw c.httpError(400, 'Enter the code from your email.');
      const data = await c.supa('/auth/v1/verify', { method: 'POST', body: JSON.stringify({ email: email.trim(), token: code, type: 'email' }) });
      if (!data?.access_token) throw c.httpError(401, 'Sign-in failed.');
      c.setSession(res, data.access_token, data.expires_in);
      return res.status(200).json({ ok: true });
    }
    throw c.httpError(400, 'Invalid action.');
  } catch (error) { return c.fail(res, error); }
};
