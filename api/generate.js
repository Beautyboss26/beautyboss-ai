const c = require('../lib/core');
module.exports = async function handler(req, res) {
  c.secure(res);
  try {
    if (req.method !== 'POST') throw c.httpError(405, 'Method not allowed.');
    c.sameOrigin(req);
    const account = await c.user(req);
    const { tool, text } = c.body(req);
    if (typeof text !== 'string' || !text.trim() || text.length > 3000) throw c.httpError(400, 'Enter a request of 1–3000 characters.');
    const plan = await c.membership(account);
    if (!c.allowedTool(tool, plan.pro)) throw c.httpError(403, 'This tool requires Pro or is unavailable.');
    // Native staging deliberately never calls a paid AI provider.
    const remaining = await c.db('rpc/bb_reserve_generation', { method: 'POST', body: JSON.stringify({ p_user_id: account.id, p_limit: c.quota(plan.pro) }) });
    if (typeof remaining !== 'number' || remaining < 0) throw c.httpError(429, 'Daily generation limit reached. It resets at midnight UTC.');
    const result = '[TEST EXAMPLE — no AI call] ' + ({ caption:'Book your next beauty appointment today!',promo:'Offer a limited-time promotion with clearly stated terms.', reply:'Thank you for reaching out! I would be happy to help.', price:'Review your material, time and overhead costs before setting prices.', calendar:'Week 1: introduce services. Week 2: share tips. Week 3: client testimonials. Week 4: booking reminder.', bio:'Independent beauty professional focused on personalized service.' }[tool]);
    if (plan.pro) await c.db('bb_history', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: account.id, tool, result }) }).catch(() => console.error('History save failed'));
    return res.status(200).json({ result, remaining });
  } catch (error) { return c.fail(res, error); }
};
