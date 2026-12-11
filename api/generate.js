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
    const key = c.required('OPENAI_API_KEY').trim();
    const remaining = await c.db('rpc/bb_reserve_generation', { method: 'POST', body: JSON.stringify({ p_user_id: account.id, p_limit: c.quota(plan.pro) }) });
    if (typeof remaining !== 'number' || remaining < 0) throw c.httpError(429, 'Daily generation limit reached. It resets at midnight UTC.');
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST', signal: AbortSignal.timeout(30000),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({ model: process.env.OPENAI_MODEL || 'gpt-6-luna', input: [{ role:'system',content:'You are BeautyBoss AI, a professional beauty-business assistant. ' + c.instructions[tool] + ' Keep replies practical, concise, and ready to use. Do not invent business facts.' },{ role:'user',content:text.trim() }], max_output_tokens:1200, reasoning:{effort:'low'} })
    });
    if (!response.ok) {
      const upstream = await response.json().catch(() => null);
      const knownCodes = ['invalid_api_key', 'insufficient_quota', 'rate_limit_exceeded', 'model_not_found', 'unsupported_parameter', 'invalid_request_error', 'billing_hard_limit_reached', 'project_not_found', 'permission_denied'];
      const rawCode = upstream?.error?.code || upstream?.error?.type;
      console.error('BeautyBoss AI upstream status:', response.status, 'code:', knownCodes.includes(rawCode) ? rawCode : 'other');
      throw c.httpError(502, 'AI service is temporarily unavailable. Please try again later.');
    }
    const data = await response.json();
    const result = data.output?.filter(i => i.type === 'message').flatMap(i => i.content || []).filter(i => i.type === 'output_text').map(i => i.text).join('\n');
    if (!result) throw c.httpError(502, 'No AI response was returned. Please try again.');
    if (plan.pro) await c.db('bb_history', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: account.id, tool, result }) }).catch(() => console.error('History save failed'));
    return res.status(200).json({ result, remaining });
  } catch (error) { return c.fail(res, error); }
};
