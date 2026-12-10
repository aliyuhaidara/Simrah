import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from '../../src/v2/server/store.mjs';
import {falImage,submitVideo,videoStatus,videoDownload} from '../../src/v2/server/business-fal.mjs';
import {businessAiSpend} from '../../src/v2/server/business-ai.mjs';

const user={id:'business-owner',profile:{role:'self-employed'}};
const cfg={falApiKey:'secret-key',falImageUsd:.003,falEditUsd:.02,falVideoUsdPerSecond:.02,usdNgn:1500,monthlyNgnCap:1000};
test('fal image uses the dedicated key and logs separately from Meta',async()=>{
 const db=openStore(':memory:'),before=globalThis.fetch;
 const bytes=Buffer.concat([Buffer.from([137,80,78,71]),Buffer.alloc(160)]);
 globalThis.fetch=async(url,options)=>{assert.equal(url,'https://fal.run/fal-ai/flux/schnell');assert.equal(options.headers.Authorization,'Key secret-key');assert.equal(JSON.parse(options.body).num_images,1);return{ok:true,json:async()=>({images:[{url:'data:image/png;base64,'+bytes.toString('base64')}]})};};
 try{const r=await falImage(db,user,{kind:'generate',prompt:'A clean professional graphic'},cfg);assert.match(r.image,/^data:image\/png;base64,/);assert.equal(db.get('SELECT provider,cost_ngn FROM v2_business_ai_calls').provider,'fal');assert.equal(businessAiSpend(db,cfg).ngn,4.5);}finally{globalThis.fetch=before;db.close();}
});
test('video queue reserves budget, is idempotent, and only owner can download result',async()=>{
 const db=openStore(':memory:'),before=globalThis.fetch;
 let calls=0;
 globalThis.fetch=async(url,options)=>{calls++;if(url==='https://queue.fal.run/heygen/heygen-video/text-to-video'){assert.equal(options.headers.Authorization,'Key secret-key');return{ok:true,json:async()=>({request_id:'remote-request-123',status_url:'https://queue.fal.run/heygen/heygen-video/requests/remote-request-123/status',response_url:'https://queue.fal.run/heygen/heygen-video/requests/remote-request-123'})};}if(url.endsWith('/status'))return{ok:true,json:async()=>({status:'COMPLETED'})};return{ok:true,json:async()=>({video:{url:'https://v3b.fal.media/files/result.mp4'}})};};
 try{
  const job=await submitVideo(db,user,{prompt:'Show an elegant product showcase in motion'},cfg,'video-operation-12345');assert.equal(job.state,'queued');assert.equal(job.estimatedCostNgn,150);assert.equal(businessAiSpend(db,cfg).reservedNgn,150);
  assert.equal((await submitVideo(db,user,{prompt:'Show an elegant product showcase in motion'},cfg,'video-operation-12345')).id,job.id);assert.equal(calls,1);
  const complete=await videoStatus(db,user,job.id,cfg);assert.equal(complete.state,'complete');assert.equal(complete.downloadUrl,`/api/v2/business/ai/video/${job.id}/file`);assert.equal(videoDownload(db,user,job.id),'https://v3b.fal.media/files/result.mp4');
  assert.equal(businessAiSpend(db,cfg).reservedNgn,0);assert.equal(businessAiSpend(db,cfg).ngn,150);assert.throws(()=>videoDownload(db,{id:'other-user'},job.id),{status:404});
 }finally{globalThis.fetch=before;db.close();}
});
test('cap rejects new video before contacting fal',async()=>{const db=openStore(':memory:');try{await assert.rejects(submitVideo(db,user,{prompt:'An elegant new product campaign'}, {...cfg,monthlyNgnCap:100},'video-operation-54321'),{status:429});}finally{db.close();}});
