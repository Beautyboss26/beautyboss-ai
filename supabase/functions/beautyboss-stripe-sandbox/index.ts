// BeautyBoss AI: sandbox-only Stripe webhook receiver.
// Does not modify memberships, access the database, or call Stripe APIs.
const MAX = 1024 * 1024;
const enc = new TextEncoder();
const allowed = new Set(["checkout.session.completed", "customer.subscription.updated", "customer.subscription.deleted"]);
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: {"Content-Type":"application/json","Cache-Control":"no-store"} });
async function rawBody(req) {
  const declared = Number(req.headers.get("Content-Length") || 0);
  if (declared > MAX) throw new Error("too large");
  const reader = req.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const chunks = [];
  let n = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > MAX) { await reader.cancel(); throw new Error("too large"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const data = new Uint8Array(n);
  let offset = 0;
  for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length; }
  return data;
}
async function handler(req) {
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });
  const header = req.headers.get("Stripe-Signature");
  if (!header || header.length > 2048) return reply(400, { error: "Invalid signature" });
  const secret = Deno.env.get("BEAUTYBOSS_STRIPE_TEST_WEBHOOK_SECRET");
  if (!secret || !secret.startsWith("whsec_")) return reply(503, { error: "Webhook not configured" });
  try {
    const fields = header.split(",").map(v => v.trim().split("="));
    const ts = fields.filter(([k])=>k === "t").map(([,v])=>v);
    const sigs = fields.filter(([k,v]) => k === "v1" && /^[a-f0-9]{64}$/i.test(v)).map(([,v])=>v);
    if (ts.length !== 1 || !/^\d+$/.test(ts[0]) || !sigs.length || sigs.length > 16) throw new Error("signature");
    const seconds = Number(ts[0]);
    if (!Number.isSafeInteger(seconds) || Math.abs(Date.now()/1000 - seconds) > 300) throw new Error("timestamp");
    const body = await rawBody(req);
    const prefix = enc.encode(ts[0] + ".");
    const signed = new Uint8Array(prefix.length + body.length);
    signed.set(prefix); signed.set(body, prefix.length);
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), {name:"HMAC",hash:"SHA-256"}, false, ["verify"]);
    const verified = await Promise.all(sigs.map(s => crypto.subtle.verify("HMAC", key, Uint8Array.from(s.match(/../g), x=>parseInt(x,16)), signed)));
    if (!verified.some(Boolean)) throw new Error("signature");
    const event = JSON.parse(new TextDecoder("utf-8", {fatal:true}).decode(body));
    if (event?.object !== "event" || event?.livemode !== false || !allowed.has(event?.type)) return reply(400, {error:"Unexpected event"});
    return reply(200, { received: true });
  } catch { return reply(400, { error:"Webhook verification failed" }); }
}
Deno.serve(handler);
