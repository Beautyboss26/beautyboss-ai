const { test } = require('node:test');
const assert = require('node:assert/strict');
const c = require('../lib/core');
const billing = require('../api/billing');

const validPrice = { livemode: false, active: true, currency: 'usd',
  unit_amount: 999, recurring: { interval: 'month', interval_count: 1 } };

async function simulate({ enabled = 'true', price = validPrice,
  plan = { customer: 'cus_fixture', pro: false }, open = [],
  action = 'checkout', env = 'preview', portalId } = {}) {
  const names = ['BILLING_ENABLED', 'STRIPE_PRICE_ID', 'APP_URL', 'VERCEL_ENV', 'STRIPE_PORTAL_CONFIGURATION_ID'];
  const beforeEnv = Object.fromEntries(names.map(n => [n, process.env[n]]));
  const before = Object.fromEntries(['user','membership','payments'].map(n => [n,c[n]]));
  const calls = [];
  let code, result;
  try {
    Object.assign(process.env, { BILLING_ENABLED: enabled, STRIPE_PRICE_ID: 'price_fixture',
      APP_URL: 'https://fixture.example', VERCEL_ENV: env });
    if (portalId) process.env.STRIPE_PORTAL_CONFIGURATION_ID = portalId;
    else delete process.env.STRIPE_PORTAL_CONFIGURATION_ID;
    c.user = async () => ({ id: 'fixture_user', email: 'test@example.invalid' });
    c.membership = async () => plan;
    c.payments = () => ({
      prices: { retrieve: async (id) => { calls.push(['price',id]); return price; } },
      checkout: { sessions: {
        list: async (params) => { calls.push(['list',params]); return { data: open }; },
        create: async (params, options) => { calls.push(['checkout',params,options]); return { url:'https://checkout.stripe.test/fixture' }; },
      } },
      billingPortal: { sessions: { create: async (params) => { calls.push(['portal',params]); return {url:'https://billing.stripe.test/fixture'}; } } },
    });
    const req = { method: 'POST', headers: { host: 'fixture.example', origin: 'https://fixture.example' }, body: { action } };
    const res = { setHeader() {}, status(n) { code=n; return this; }, json(v) { result=v; return this; } };
    await billing(req,res);
    return { code, result, calls };
  } finally {
    Object.assign(c, before);
    for (const name of names) if (beforeEnv[name] === undefined) delete process.env[name]; else process.env[name] = beforeEnv[name];
  }
}

test('preview checkout creates subscription for exactly the configured monthly price',async()=>{
  const { code,result,calls }=await simulate();
  assert.equal(code,200);
  assert.equal(result.url,'https://checkout.stripe.test/fixture');
  const checkout = calls.find(x=>x[0]==='checkout');
  assert.equal(checkout[1].mode,'subscription');
  assert.deepEqual(checkout[1].line_items,[{price:'price_fixture',quantity:1}]);
  assert.equal(checkout[1].customer,'cus_fixture');
  assert.equal(checkout[1].client_reference_id,'fixture_user');
  assert.equal(checkout[1].success_url,'https://fixture.example/?billing=success');
  assert.match(checkout[2].idempotencyKey,/^bb-checkout-fixture_user-/);
});
test('disabled billing makes no Stripe checkout or price requests',async()=>{
  const {code,calls}=await simulate({enabled:'false'});
  assert.equal(code,503);
  assert.deepEqual(calls,[]);
});
test('checkout refuses wrong price, recurrence, currency, and live price in test mode',async()=>{
  for (const patch of [{unit_amount:1000},{currency:'eur'},{livemode:true},{active:false},{recurring:{interval:'year',interval_count:1}},{recurring:{interval:'month',interval_count:2}}]) {
    const {code,calls}=await simulate({price:{...validPrice,...patch}});
    assert.equal(code,503);
    assert.deepEqual(calls,[['price','price_fixture']]);
  }
});
test('checkout refuses an existing subscription and reuses open checkout',async()=>{
  const existing=await simulate({plan:{customer:'cus_fixture',hasSubscription:true}});
  assert.equal(existing.code,409);
  assert.deepEqual(existing.calls,[]);
  const reused=await simulate({open:[{mode:'subscription',url:'https://checkout.stripe.test/already-open'}]});
  assert.equal(reused.code,200);
  assert.equal(reused.result.url,'https://checkout.stripe.test/already-open');
  assert.equal(reused.calls.some(x=>x[0]==='checkout'),false);
});
test('billing portal uses the signed-in customer and configured return URL',async()=>{
  const {code,calls}=await simulate({action:'portal'});
  assert.equal(code,200);
  assert.deepEqual(calls,[['portal',{customer:'cus_fixture',return_url:'https://fixture.example/'}]]);
});
test('live customer portal uses the verified configuration, never leaking it into preview',async()=>{
  const live=await simulate({action:'portal',env:'production',portalId:'bpc_fixture'});
  assert.equal(live.code,200);
  assert.deepEqual(live.calls,[['portal',{customer:'cus_fixture',return_url:'https://fixture.example/',configuration:'bpc_fixture'}]]);
  const missing=await simulate({action:'portal',env:'production'});
  assert.equal(missing.code,503);assert.deepEqual(missing.calls,[]);
  const preview=await simulate({action:'portal',portalId:'bpc_fixture'});
  assert.deepEqual(preview.calls,[['portal',{customer:'cus_fixture',return_url:'https://fixture.example/'}]]);
});
test('mis-pasted variable names and publishable keys cannot authorize billing',()=>{
  const set = process.env.STRIPE_SECRET_KEY, env = process.env.VERCEL_ENV;
  try {
    process.env.VERCEL_ENV='preview';
    for(const key of ['STRIPE_SECRET_KEY','pk_test_fixture','sk_live_fixture','rk_live_fixture']) {
      process.env.STRIPE_SECRET_KEY=key;
      assert.throws(()=>c.stripeKey(), /Billing environment is not configured correctly/);
    }
    for(const key of ['sk_test_fixture','rk_test_fixture']) {
      process.env.STRIPE_SECRET_KEY=' '+key+' ';
      assert.equal(c.stripeKey(),key);
    }
  } finally {
    if(set===undefined) delete process.env.STRIPE_SECRET_KEY; else process.env.STRIPE_SECRET_KEY=set;
    if(env===undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV=env;
  }
});

test('public billing availability exposes only an explicit enabled flag and defaults off', async()=>{
  const old=process.env.BILLING_ENABLED;
  try {
    for(const flag of [undefined,'false','true']) {
      if(flag===undefined) delete process.env.BILLING_ENABLED; else process.env.BILLING_ENABLED=flag;
      let status,data;
      await billing({method:'GET',headers:{}},{setHeader(){},status(n){status=n;return this},json(v){data=v;return this}});
      assert.equal(status,200);
      assert.deepEqual(data,{enabled:flag==='true'});
    }
  } finally {if(old===undefined) delete process.env.BILLING_ENABLED; else process.env.BILLING_ENABLED=old}
});

test('disabled production checkout fails closed even without any Stripe configuration',async()=>{
  const names=['BILLING_ENABLED','STRIPE_PRICE_ID','STRIPE_SECRET_KEY','APP_URL','VERCEL_ENV'];
  const old=Object.fromEntries(names.map(n=>[n,process.env[n]]));
  const user=c.user,payments=c.payments;
  try {
    for(const n of names) delete process.env[n];
    process.env.VERCEL_ENV='production';
    c.user=async()=>({id:'fixture-user'});
    let attempted=false;
    c.payments=()=>{attempted=true;throw Error('Stripe must not be initialized')};
    let status,data;
    await billing({method:'POST',headers:{host:'fixture.example',origin:'https://fixture.example'},body:{action:'checkout'}},{setHeader(){},status(n){status=n;return this},json(v){data=v;return this}});
    assert.equal(status,503);
    assert.equal(attempted,false);
    assert.match(data.error,/coming soon/i);
  } finally {
    c.user=user;c.payments=payments;
    for(const n of names) if(old[n]===undefined) delete process.env[n]; else process.env[n]=old[n];
  }
});

test('live readiness preflight is owner-only, read-only and checks all billing flags',async()=>{
  const names=['VERCEL_ENV','STRIPE_PRICE_ID','STRIPE_ACCOUNT_ID','BILLING_ADMIN_EMAIL','BILLING_ENABLED','STRIPE_PORTAL_CONFIGURATION_ID'];
  const old=Object.fromEntries(names.map(n=>[n,process.env[n]]));
  const user=c.user,payments=c.payments;
  try {
    Object.assign(process.env,{VERCEL_ENV:'production',STRIPE_PRICE_ID:'price_fixture',STRIPE_ACCOUNT_ID:'acct_fixture',BILLING_ADMIN_EMAIL:'owner@example.invalid',BILLING_ENABLED:'false',STRIPE_PORTAL_CONFIGURATION_ID:'bpc_fixture'});
    let who='other@example.invalid', calls=[];
    let portal={id:'bpc_fixture',active:true,livemode:true,features:{subscription_cancel:{enabled:true,mode:'at_period_end'}}};
    c.user=async()=>({id:'fixture',email:who});
    c.payments=()=>({
      prices:{retrieve:async(id)=>{calls.push('price');return {...validPrice,livemode:true}}},
      accounts:{retrieve:async()=>{calls.push('account');return {id:'acct_fixture',charges_enabled:true,payouts_enabled:true}}},
      billingPortal:{configurations:{retrieve:async(id)=>{assert.equal(id,'bpc_fixture');calls.push('portal config');return portal}}}
    });
    const req={method:'GET',query:{verify:'1'},headers:{}};
    async function invoke(){let status,data;await billing(req,{setHeader(){},status(n){status=n;return this},json(v){data=v;return this}});return {status,data}}
    let response=await invoke();
    assert.equal(response.status,403);assert.deepEqual(calls,[]);
    who='owner@example.invalid';response=await invoke();
    assert.equal(response.status,200);assert.equal(response.data.ready,true);assert.equal(response.data.billingEnabled,false);
    assert.deepEqual(calls.sort(),['account','portal config','price']);
    assert.ok(Object.values(response.data.checks).every(Boolean));
    for (const patch of [{active:false},{livemode:false},{id:'bpc_wrong'},{features:{subscription_cancel:{enabled:false,mode:'at_period_end'}}},{features:{subscription_cancel:{enabled:true,mode:'immediately'}}}]) {
      const original=portal;portal={...portal,...patch};response=await invoke();assert.equal(response.data.ready,false);assert.equal(response.data.checks.cancellationEnabled,false);portal=original;
    }
  } finally {
    c.user=user;c.payments=payments;
    for(const n of names) if(old[n]===undefined) delete process.env[n]; else process.env[n]=old[n];
  }
});
