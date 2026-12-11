const {test}=require('node:test');
const assert=require('node:assert/strict');
const c=require('../lib/core');
test('free and Pro have server-side quotas',()=>{assert.equal(c.quota(false),5);assert.equal(c.quota(true),100)});
test('only Pro can use enhanced tools',()=>{for(const tool of ['calendar','bio']){assert.equal(c.allowedTool(tool,false),false);assert.equal(c.allowedTool(tool,true),true)}});
test('free core tools and unknown tool rejection',()=>{for(const tool of ['caption','promo','reply','price'])assert.equal(c.allowedTool(tool,false),true);assert.equal(c.allowedTool('__proto__',true),false)});
test('Stripe entitlement requires matching price and active or trialing status',()=>{const sub=status=>({status,items:{data:[{price:{id:'price_1'}}]}});for(const s of ['active','trialing'])assert.equal(c.matchingSubscription(sub(s),'price_1'),true);for(const s of ['canceled','past_due','unpaid','incomplete','paused'])assert.equal(c.matchingSubscription(sub(s),'price_1'),false);assert.equal(c.matchingSubscription(sub('active'),'price_2'),false)});
test('cross-origin mutation rejected',()=>{assert.doesNotThrow(()=>c.sameOrigin({headers:{origin:'https://example.com',host:'example.com'}}));assert.throws(()=>c.sameOrigin({headers:{origin:'https://evil.example',host:'example.com'}}));assert.throws(()=>c.sameOrigin({headers:{host:'example.com'}}))});
test('cookie is secure and HttpOnly',()=>{const res={setHeader:(key,value)=>{assert.equal(key,'Set-Cookie');assert.match(value,/HttpOnly; Secure; SameSite=Lax/);assert.match(value,/Max-Age=3600/);}};c.setSession(res,'abc.def.ghi',7200)});
