const { test } = require('node:test');
const assert = require('node:assert/strict');
const c = require('../lib/core');
const support = require('../api/support');

test('support requires verified session, correct origin and bounded request; stores only account-owned message',async()=>{
  const oldUser=c.user,oldDb=c.db; const calls=[];
  let signedIn=true,allowed=true;
  try {
    c.user=async()=>{if(!signedIn)throw c.httpError(401,'Sign in');return {id:'fixture-owner'}};
    c.db=async(path,opts)=>{calls.push([path,JSON.parse(opts.body)]);return allowed};
    async function run(message,origin='https://fixture.example'){
      let status,data;
      await support({method:'POST',headers:{host:'fixture.example',origin},body:{message}},{setHeader(){},status(n){status=n;return this},json(v){data=v;return this}});
      return {status,data};
    }
    assert.equal((await run('a valid support message','https://attacker.invalid')).status,403);
    signedIn=false;assert.equal((await run('a valid support message')).status,401);signedIn=true;
    assert.equal((await run('short')).status,400);assert.equal((await run('a'.repeat(2001))).status,400);
    assert.deepEqual(calls,[]);
    assert.deepEqual(await run('a valid support message'),{status:200,data:{received:true}});
    assert.deepEqual(calls[0],['rpc/bb_submit_support',{p_user_id:'fixture-owner',p_message:'a valid support message'}]);
    allowed=false;assert.equal((await run('another valid message')).status,429);
  } finally{c.user=oldUser;c.db=oldDb;}
});
