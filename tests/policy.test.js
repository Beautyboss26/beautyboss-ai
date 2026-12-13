const {test}=require('node:test');
const assert=require('node:assert/strict');
const c=require('../lib/core');
test('free and Pro have server-side quotas',()=>{assert.equal(c.quota(false),5);assert.equal(c.quota(true),100)});
test('only Pro can use enhanced tools',()=>{for(const tool of ['calendar','bio']){assert.equal(c.allowedTool(tool,false),false);assert.equal(c.allowedTool(tool,true),true)}});
test('free core tools and unknown tool rejection',()=>{for(const tool of ['caption','promo','reply','price'])assert.equal(c.allowedTool(tool,false),true);assert.equal(c.allowedTool('__proto__',true),false)});
test('Stripe entitlement requires matching price and active or trialing status',()=>{const sub=status=>({status,items:{data:[{price:{id:'price_1'}}]}});for(const s of ['active','trialing'])assert.equal(c.matchingSubscription(sub(s),'price_1'),true);for(const s of ['canceled','past_due','unpaid','incomplete','paused'])assert.equal(c.matchingSubscription(sub(s),'price_1'),false);assert.equal(c.matchingSubscription(sub('active'),'price_2'),false)});
test('cross-origin mutation rejected',()=>{assert.doesNotThrow(()=>c.sameOrigin({headers:{origin:'https://example.com',host:'example.com'}}));assert.throws(()=>c.sameOrigin({headers:{origin:'https://evil.example',host:'example.com'}}));assert.throws(()=>c.sameOrigin({headers:{host:'example.com'}}))});
test('cookie is secure and HttpOnly',()=>{const res={setHeader:(key,value)=>{assert.equal(key,'Set-Cookie');assert.match(value,/HttpOnly; Secure; SameSite=Lax/);assert.match(value,/Max-Age=3600/);}};c.setSession(res,'abc.def.ghi',7200)});
test('Supabase opaque keys are sent only in apikey, retaining explicit user bearer tokens', async()=>{
  const oldFetch=global.fetch, oldUrl=process.env.SUPABASE_URL, oldService=process.env.SUPABASE_SERVICE_ROLE_KEY, oldAnon=process.env.SUPABASE_ANON_KEY;
  const seen=[];
  try {
    process.env.SUPABASE_URL='https://example.invalid';
    process.env.SUPABASE_SERVICE_ROLE_KEY=' sb_secret_test_only ';
    process.env.SUPABASE_ANON_KEY='sb_publishable_test_only';
    global.fetch=async(url,opts)=>{seen.push(opts.headers);return {ok:true,json:async()=>[]}};
    await c.db('bb_profiles');
    await c.supa('/auth/v1/user',{headers:{Authorization:'Bearer user.jwt.token'}});
    process.env.SUPABASE_SERVICE_ROLE_KEY='legacy.jwt.test';
    await c.db('bb_profiles');
    assert.equal(seen[0].apikey,'sb_secret_test_only');assert.equal(seen[0].Authorization,undefined);
    assert.equal(seen[1].apikey,'sb_publishable_test_only');assert.equal(seen[1].Authorization,'Bearer user.jwt.token');
    assert.equal(seen[2].Authorization,'Bearer legacy.jwt.test');
  } finally {
    global.fetch=oldFetch;
    for(const [name,value] of Object.entries({SUPABASE_URL:oldUrl,SUPABASE_SERVICE_ROLE_KEY:oldService,SUPABASE_ANON_KEY:oldAnon})){if(value===undefined)delete process.env[name];else process.env[name]=value;}
  }
});
test('Stripe sandbox and live customer records and API keys are isolated',()=>{
 const oldEnv=process.env.VERCEL_ENV, oldKey=process.env.STRIPE_SECRET_KEY, oldLiveKey=process.env.LIVE_STRIPE_SECRET_KEY;
 try{
  process.env.LIVE_STRIPE_SECRET_KEY='rk_live_marketplace';
  process.env.VERCEL_ENV='preview';process.env.STRIPE_SECRET_KEY='sk_test_example';assert.equal(c.profileTable(),'bb_test_profiles');assert.equal(c.stripeKey(),'sk_test_example');
  process.env.STRIPE_SECRET_KEY='sk_live_example';assert.throws(()=>c.stripeKey());
  process.env.VERCEL_ENV='production';assert.equal(c.profileTable(),'bb_profiles');assert.equal(c.stripeKey(),'rk_live_marketplace');
  process.env.LIVE_STRIPE_SECRET_KEY='sk_test_example';assert.throws(()=>c.stripeKey());
  delete process.env.LIVE_STRIPE_SECRET_KEY;assert.throws(()=>c.stripeKey());
 }finally{for(const [name,value] of Object.entries({VERCEL_ENV:oldEnv,STRIPE_SECRET_KEY:oldKey,LIVE_STRIPE_SECRET_KEY:oldLiveKey})){if(value===undefined)delete process.env[name];else process.env[name]=value;}}
});
