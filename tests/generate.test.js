const { test }=require('node:test');
const assert=require('node:assert/strict');
const c=require('../lib/core');
const generate=require('../api/generate');

test('generation never reaches OpenAI for unauthorized, locked, or exhausted requests',async()=>{
  const saved=Object.fromEntries(['user','membership','db','required'].map(n=>[n,c[n]]));
  const savedFetch=global.fetch;
  let signedIn=true, pro=false, reservation=-1, dbCalls=0, aiCalls=0;
  try{
    c.user=async()=>{if(!signedIn)throw c.httpError(401,'Sign in');return{id:'test-user'}};
    c.membership=async()=>({pro});
    c.db=async()=>{dbCalls++;return reservation};
    c.required=()=> 'test-fixture';
    global.fetch=async()=>{aiCalls++;return{ok:true,json:async()=>({output:[{type:'message',content:[{type:'output_text',text:'Test content'}]}]})}};
    async function invoke(tool='caption',text='Create a caption'){
      let status,data;
      await generate({method:'POST',headers:{host:'fixture.example',origin:'https://fixture.example'},body:{tool,text}},{setHeader(){},status(n){status=n;return this},json(v){data=v;return this}});
      return {status,data};
    }
    signedIn=false;assert.equal((await invoke()).status,401);signedIn=true;
    assert.equal((await invoke('calendar')).status,403);
    assert.equal((await invoke('caption','   ')).status,400);
    assert.equal(aiCalls,0);assert.equal(dbCalls,0);
    assert.equal((await invoke()).status,429);assert.equal(aiCalls,0);assert.equal(dbCalls,1);
    reservation=4;assert.equal((await invoke()).status,200);assert.equal(aiCalls,1);
    pro=true;reservation=-1;assert.equal((await invoke('calendar')).status,429);assert.equal(aiCalls,1);
  }finally{Object.assign(c,saved);global.fetch=savedFetch}
});
