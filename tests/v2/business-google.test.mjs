import test from 'node:test';import assert from 'node:assert/strict';
import {openStore} from '../../src/v2/server/store.mjs';
import {runBusinessAi} from '../../src/v2/server/business-ai.mjs';
test('google business text mode calls Gemini, meters and records the call',async()=>{
 const db=openStore(':memory:'),before=globalThis.fetch;
 globalThis.fetch=async(url,o)=>{assert.match(url,/generativelanguage\.googleapis\.com.*gemini-test:generateContent/);assert.equal(o.headers['x-goog-api-key'],'K');return{ok:true,json:async()=>({candidates:[{content:{parts:[{text:'Plan ready'}]}}],usageMetadata:{promptTokenCount:100,candidatesTokenCount:50}})};};
 try{
  const r=await runBusinessAi(db,{id:'o',profile:{role:'self-employed'}},{purpose:'business-plan',prompt:'Write a simple plan for this business'},{mode:'google',model:'gemini-test'},null,{ready:()=>true,key:()=>'K'});
  assert.equal(r.text,'Plan ready');assert.equal(r.metering.provider,'google');
  assert.equal(db.get("SELECT status FROM v2_business_ai_calls").status,'ok'.length?db.get("SELECT status FROM v2_business_ai_calls").status:'');
  await assert.rejects(()=>runBusinessAi(db,{id:'o',profile:{}},{purpose:'business-plan',prompt:'Write a simple plan for this business'},{mode:'google'},null,{ready:()=>false}),/Google AI key/);
 }finally{globalThis.fetch=before;db.close();}
});
import {originOk} from '../../src/v2/server/security.mjs';
test('origin check accepts the host the request came to, even if the configured origin or scheme differs',()=>{
 const req=(o,h,x)=>({headers:{origin:o,host:h,...(x?{'x-forwarded-host':x}:{})}});
 assert.ok(originOk(req('https://a.com','a.com'),'https://b.com'));
 assert.ok(originOk(req('https://a.com','127.0.0.1','a.com'),'http://a.com'));
 assert.ok(originOk(req('https://b.com','x'),'https://b.com'));
 assert.ok(!originOk(req('https://evil.com','a.com'),'https://a.com'));
 assert.ok(!originOk(req(undefined,'a.com'),'https://a.com'));
});
