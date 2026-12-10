import test from 'node:test';import assert from 'node:assert/strict';
import {openStore} from '../../src/v2/server/store.mjs';
import {runBusinessImage,runBusinessAi} from '../../src/v2/server/business-ai.mjs';
test('business image provider uses its own model and meters output without storing the image',async()=>{
 const db=openStore(':memory:'),fetchBefore=globalThis.fetch;
 const png=Buffer.from([137,80,78,71,13,10,26,10,0,0]).toString('base64');
 globalThis.fetch=async(url,options)=>{assert.equal(url,'https://example.com/v1/images/generations');assert.equal(JSON.parse(options.body).model,'image-model');return{ok:true,json:async()=>({data:[{b64_json:png}],usage:{input_tokens:12,output_tokens:42}})};};
 try{
  const result=await runBusinessImage(db,{id:'test-owner',profile:{role:'self-employed'}},{kind:'generate',prompt:'A blue company graphic'},{apiKey:'test',imageModel:'image-model',baseUrl:'https://example.com/v1',imageUsd:.01,usdNgn:1500});
  assert.ok(result.image.startsWith('data:image/png;base64,'));const row=db.get('SELECT purpose,cost_ngn,input_tokens,output_tokens FROM v2_business_ai_calls');assert.equal(row.purpose,'image-generate');assert.equal(row.cost_ngn,15);assert.equal(row.input_tokens,12);assert.equal(row.output_tokens,42);
 }finally{globalThis.fetch=fetchBefore;db.close();}
});
test('existing Meta mode returns through core billing without double counting business spend',async()=>{
 const db=openStore(':memory:');try{const r=await runBusinessAi(db,{id:'owner',profile:{role:'self-employed'}},{purpose:'business-plan',prompt:'Write a simple plan for this business'},{mode:'meta'},async()=>({text:'Draft business plan'}));assert.equal(r.metering.costRecordedIn,'core');assert.equal(db.get('SELECT COUNT(*) n FROM v2_business_ai_calls').n,0);}finally{db.close();}
});
