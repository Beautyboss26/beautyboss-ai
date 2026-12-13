
function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}
function required(name) {
  if (!process.env[name]) throw httpError(503, 'BeautyBoss is not configured yet.');
  return process.env[name];
}
function body(req) {
  try { return typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); }
  catch { throw httpError(400, 'Invalid request.'); }
}
function sameOrigin(req) {
  let origin;
  try { origin = new URL(req.headers.origin); } catch { throw httpError(403, 'Invalid origin.'); }
  if (origin.protocol !== 'https:' || origin.host !== req.headers.host)
    throw httpError(403, 'Invalid origin.');
}
function secure(res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}
function fail(res, error) {
  const status = error.status >= 400 && error.status < 600 ? error.status : 500;
  if (status >= 500) console.error('BeautyBoss request failed:', status);
  return res.status(status).json({ error: status === 500 ? 'Something went wrong. Please try again.' : error.message });
}
async function supa(path, options = {}, service = false) {
  const url = required('SUPABASE_URL').replace(/\/$/, '');
  const key = required(service ? 'SUPABASE_SERVICE_ROLE_KEY' : 'SUPABASE_ANON_KEY').trim();
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  // The newer opaque API keys belong only in apikey; JWT-based legacy keys remain supported.
  if (!key.startsWith('sb_secret_') && !key.startsWith('sb_publishable_')) headers.Authorization = 'Bearer ' + key;
  Object.assign(headers, options.headers);
  const response = await fetch(url + path, { ...options, headers, signal: AbortSignal.timeout(12000) });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (service) throw httpError(503, 'Account storage is temporarily unavailable.');
    throw httpError(response.status === 429 ? 429 : 401, response.status === 429 ? 'Please wait before requesting another code.' : 'Sign-in failed or expired. Please try again.');
  }
  return data;
}
function sessionToken(req) {
  const item = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith('__Host-bb_session='));
  return item ? item.slice('__Host-bb_session='.length) : '';
}
function setSession(res, token, seconds) {
  if (token && !/^[A-Za-z0-9._-]+$/.test(token)) throw httpError(500, 'Invalid session.');
  res.setHeader('Set-Cookie', '__Host-bb_session=' + (token || '') + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + Math.max(0, Math.min(3600, seconds || 0)));
}
async function user(req) {
  const token = sessionToken(req);
  if (!token) throw httpError(401, 'Sign in to BeautyBoss first.');
  const account = await supa('/auth/v1/user', { headers: { Authorization: 'Bearer ' + token } });
  if (!account?.id || !account.email_confirmed_at) throw httpError(401, 'Verify your email to continue.');
  return account;
}
async function db(path, options = {}) { return supa('/rest/v1/' + path, options, true); }
function stripeMode() { return process.env.VERCEL_ENV === 'production' ? 'live' : 'test'; }
function profileTable() { return stripeMode() === 'live' ? 'bb_profiles' : 'bb_test_profiles'; }
async function profile(id) {
  const rows = await db(profileTable() + '?user_id=eq.' + encodeURIComponent(id) + '&select=stripe_customer_id');
  return rows?.[0] || null;
}
function stripeKey() {
  // The Vercel Marketplace live connection is production-only. Never use it in previews.
  const key = required(stripeMode() === 'live' ? 'LIVE_STRIPE_SECRET_KEY' : 'STRIPE_SECRET_KEY').trim();
  if (!key.startsWith('sk_' + stripeMode() + '_') && !key.startsWith('rk_' + stripeMode() + '_')) throw httpError(503, 'Billing environment is not configured correctly.');
  return key;
}
function payments() { return new (require('stripe'))(stripeKey()); }
function matchingSubscription(subscription, price) {
  return ['active', 'trialing'].includes(subscription.status) && subscription.items.data.some(i => i.price.id === price);
}
async function membership(account) {
  const p = await profile(account.id);
  if (!p?.stripe_customer_id) return { pro: false, customer: null };
  const stripe = payments();
  const price = required('STRIPE_PRICE_ID');
  const list = await stripe.subscriptions.list({ customer: p.stripe_customer_id, status: 'all', limit: 100 });
  return { pro: list.data.some(s => matchingSubscription(s, price)), customer: p.stripe_customer_id,
    hasSubscription: list.data.some(s => !['canceled', 'incomplete_expired'].includes(s.status) && s.items.data.some(i => i.price.id === price)) };
}
function quota(pro) { return pro ? 100 : 5; }
const instructions = Object.freeze({
  caption: 'Write an engaging social media caption with a clear call to action.',
  promo: 'Create a practical promotion and calculate any stated discounts accurately.',
  reply: 'Write a professional, friendly reply to a beauty client.',
  price: 'Give practical service pricing guidance; clearly label estimates.',
  calendar: 'Create a 30-day beauty business marketing calendar.',
  bio: 'Create a compelling professional business bio and service description.'
});
function allowedTool(tool, pro) {
  return Object.hasOwn(instructions, tool) && (pro || !['calendar', 'bio'].includes(tool));
}
module.exports = { httpError, required, body, sameOrigin, secure, fail, supa, sessionToken, setSession, user, db, profile, profileTable, stripeMode, stripeKey, payments, matchingSubscription, membership, quota, instructions, allowedTool };
