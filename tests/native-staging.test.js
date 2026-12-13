const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../lib/core');
const account = require('../api/account');
const generate = require('../api/generate');
const billing = require('../api/billing');
const webhook = require('../api/stripe-webhook');
const originalFetch = global.fetch;
function res(){return {code:200,body:null,setHeader(){},status(n){this.code=n;return this;},json(v){this.body=v;return this;}}}
function req(body){return {method:'POST',headers:{origin:'https://native.invalid',host:'native.invalid',cookie:'__Host-bb_session=abc'},body}}
function config(){
process.env.BB_NATIVE_SUPABASE_URL='https://muccrboplnjkpgiioaxu.supabase.co';
process.env.BB_NATIVE_SUPABASE_SECRET_KEY='sb_secret_mock';
process.env.BB_NATIVE_SUPABASE_PUBLISHABLE_KEY='sb_publishable_mock';
process.env.BB_NATIVE_TEST_EMAIL='tester@example.invalid';
process.env.BB_NATIVE_TEST_PRO='false';
}
test('native backend safety, membership, generation and quota',async()=>{
config();let calls=[];
global.fetch=async(url,opts)=>{calls.push({url,opts});assert.ok(url.startsWith('https://muccrboplnjkpgiioaxu.supabase.co/'));return {ok:true,json:async()=>url.endsWith('/auth/v1/user')?{id:'user-id',email:'tester@example.invalid',email_confirmed_at:'yes'}:url.includes('bb_reserve_generation')?4:[]};};
try {
process.env.BB_NATIVE_SUPABASE_URL='https://production.invalid';
await assert.rejects(core.supa('/auth/v1/user'),/not configured/);
assert.equal(calls.length,0);config();
let r=res();await account(req({action:'request',email:'outsider@example.invalid'}),r);assert.equal(r.code,403);assert.equal(calls.length,0);
r=res();await billing(req({action:'checkout'}),r);assert.equal(r.code,503);
r=res();await webhook(req({}),r);assert.equal(r.code,503);assert.equal(calls.length,0);
assert.equal((await core.membership({email:'tester@example.invalid'})).pro,false);
r=res();await generate(req({tool:'calendar',text:'example'}),r);assert.equal(r.code,403);assert.equal(calls.length,1);
r=res();await generate(req({tool:'caption',text:'example'}),r);assert.equal(r.code,200);assert.match(r.body.result,/TEST EXAMPLE/);assert.equal(r.body.remaining,4);
process.env.BB_NATIVE_TEST_PRO='true';r=res();await generate(req({tool:'calendar',text:'example'}),r);assert.equal(r.code,200);assert.ok(calls.some(c=>c.url.endsWith('/bb_history')));assert.ok(calls.every(c=>c.opts.redirect==='error'));
} finally {global.fetch=originalFetch;}
});