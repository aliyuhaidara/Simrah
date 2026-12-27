import {createHash} from 'node:crypto';
import {Fault,now,uid} from './store.mjs';
import {settings} from './business-workspace.mjs';

const IMAGE='fal-ai/flux/schnell', EDIT='fal-ai/flux-2/klein/4b/edit', VIDEO='heygen/heygen-video/text-to-video';
const mediaUrl=value=>{try{const u=new URL(value);if(u.protocol==='https:' && (u.hostname==='fal.media'||u.hostname.endsWith('.fal.media')))return u.href;}catch{}throw new Error('invalid_media_url');};
const queueUrl=(value,id)=>{try{const u=new URL(value);if(u.protocol==='https:'&&u.hostname==='queue.fal.run'&&u.pathname.includes(`/requests/${id}`))return u.href;}catch{}throw Error('invalid_queue_url');};
const auth=cfg=>({Authorization:`Key ${cfg.falApiKey}`});
const monthStart=()=>{const d=new Date();return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1);};
function spendSince(store){const payment=store.get('SELECT paid_at FROM v2_business_ai_payments ORDER BY paid_at DESC LIMIT 1');const since=Number(payment?.paid_at||store.get('SELECT MIN(created_at) at FROM v2_business_ai_calls')?.at||monthStart());return Number(store.get('SELECT COALESCE(SUM(cost_ngn),0) n FROM v2_business_ai_calls WHERE created_at>=?',since)?.n||0)+Number(store.get("SELECT COALESCE(SUM(cost_ngn),0) n FROM v2_business_media_jobs WHERE created_at>=? AND state IN('submitting','queued')",since)?.n||0);}
function assertBudget(store,cfg,estimated){if(!cfg.falApiKey||!(cfg.usdNgn>0)||!(estimated>0))throw new Fault(503,'Ask an administrator to set the fal.ai key, estimated prices and exchange rate in Business AI settings.');if(cfg.monthlyNgnCap>0&&spendSince(store)+estimated*cfg.usdNgn>cfg.monthlyNgnCap)throw new Fault(429,'Business AI spending cap would be exceeded. Ask your administrator to review the budget.');}
async function falJson(url,cfg,options={}){const response=await fetch(url,{...options,headers:{...auth(cfg),...(options.body?{'Content-Type':'application/json'}:{})},signal:AbortSignal.timeout(options.body?120000:30000)});if(!response.ok)throw Error(`fal_http_${response.status}`);return response.json();}
function validImage(value){return typeof value==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)&&value.length<=2_800_000;}
export async function falImage(store,user,input,cfg){
 const kind=input.kind,prompt=typeof input.prompt==='string'?input.prompt.trim():'';
 if(!['generate','edit'].includes(kind)||prompt.length<8||prompt.length>6000)throw new Fault(400,'Describe a supported image request in 8–6,000 characters.');
 if(kind==='edit'&&!validImage(input.image))throw new Fault(400,'Choose a PNG, JPG or WebP image under 2 MB.');
 const cost=kind==='edit'?cfg.falEditUsd:cfg.falImageUsd;assertBudget(store,cfg,cost);
 const brand=settings(store,user).brand,id=uid(),model=kind==='edit'?EDIT:IMAGE;
 const fullPrompt=`Professional business visual for ${brand.name} (${brand.industry||'business'}). Accent ${brand.accent}. ${prompt}. Preserve supplied factual text; do not invent addresses, prices or official claims. Leave space for editable type.`;
 try{
  const output=await falJson(`https://fal.run/${model}`,cfg,{method:'POST',body:JSON.stringify(kind==='edit'?{prompt:fullPrompt,image_urls:[input.image],output_format:'png',num_images:1,sync_mode:true}:{prompt:fullPrompt,image_size:'square',num_images:1,output_format:'jpeg',sync_mode:true})});
  const url=output?.images?.[0]?.url;let bytes;
  if(typeof url==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url)&&url.length<=8_000_000)bytes=Buffer.from(url.split(',')[1],'base64');
  else{const r=await fetch(mediaUrl(url),{redirect:'error',signal:AbortSignal.timeout(30000)});if(!r.ok||Number(r.headers.get('content-length')||0)>6_000_000)throw Error('image_fetch_failed');bytes=Buffer.from(await r.arrayBuffer());}
  if(bytes.length>6_000_000||bytes.length<100)throw Error('invalid_image_size');
  const mime=bytes.subarray(0,4).toString('ascii')==='RIFF'?'image/webp':bytes.subarray(0,4).equals(Buffer.from([137,80,78,71]))?'image/png':bytes.subarray(0,2).equals(Buffer.from([255,216]))?'image/jpeg':null;
  if(!mime)throw Error('invalid_image_format');
  store.run('INSERT INTO v2_business_ai_calls(id,user_id,provider,model,purpose,input_tokens,output_tokens,cost_usd,cost_ngn,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',id,user.id,'fal',model,`image-${kind}`,0,0,cost,cost*cfg.usdNgn,'ok',now());
  store.audit(user.id,'business.ai.image',id,'fal image generated',{kind,model,estimatedCostUsd:cost});
  return{image:`data:${mime};base64,${bytes.toString('base64')}`,metering:{provider:'fal',estimatedCostNgn:cost*cfg.usdNgn,separateFromCoreAi:true}};
 }catch{store.run('INSERT INTO v2_business_ai_calls(id,user_id,provider,model,purpose,input_tokens,output_tokens,cost_usd,cost_ngn,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',id,user.id,'fal',model,`image-${kind}`,0,0,0,0,'error',now());throw new Fault(502,'fal.ai could not complete this image. Please try again later.');}
}
const getJob=(store,user,id)=>{const job=store.get('SELECT * FROM v2_business_media_jobs WHERE id=? AND user_id=?',id,user.id);if(!job)throw new Fault(404,'Video job not found.');return job;};
const view=job=>({id:job.id,state:job.state,estimatedCostNgn:job.cost_ngn,...(job.state==='complete'?{downloadUrl:`/api/v2/business/ai/video/${job.id}/file`}:{})});
export async function submitVideo(store,user,input,cfg,opId){
 const prompt=typeof input?.prompt==='string'?input.prompt.trim():'';
 if(prompt.length<12||prompt.length>3000)throw new Fault(400,'Describe the video in 12–3,000 characters.');
 if(typeof opId!=='string'||opId.length<16||opId.length>100)throw new Fault(400,'A unique request ID is required.');
 const id=createHash('sha256').update(user.id+'\0'+opId).digest('hex').slice(0,32),existing=store.get('SELECT * FROM v2_business_media_jobs WHERE id=?',id);
 if(existing){if(existing.user_id!==user.id)throw new Fault(409,'Request ID already used.');return view(existing);}
 const cost=5*Number(cfg.falVideoUsdPerSecond);assertBudget(store,cfg,cost);
 const brand=settings(store,user).brand;
 store.tx(()=>{assertBudget(store,cfg,cost);store.run('INSERT INTO v2_business_media_jobs VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',id,user.id,'','','','submitting',VIDEO,cost,cost*cfg.usdNgn,'',now(),now());});
 try{
  const result=await falJson(`https://queue.fal.run/${VIDEO}`,cfg,{method:'POST',body:JSON.stringify({prompt:`A polished 5-second visual for ${brand.name}, ${brand.industry||'business'}. ${prompt}. Brand accent ${brand.accent}. Avoid invented logos, prices or readable factual text.`,duration:5,resolution:'768p',aspect_ratio:'9:16',prompt_enhancement:'turbo'})});
  if(!/^[A-Za-z0-9_-]{8,100}$/.test(result?.request_id||''))throw Error('bad_request_id');
  const statusUrl=queueUrl(result.status_url,result.request_id),responseUrl=queueUrl(result.response_url,result.request_id);
  store.run("UPDATE v2_business_media_jobs SET provider_request_id=?,status_url=?,response_url=?,state='queued',updated_at=? WHERE id=?",result.request_id,statusUrl,responseUrl,now(),id);
  store.audit(user.id,'business.ai.video.submit',id,'fal video request queued',{model:VIDEO,estimatedCostUsd:cost});return view(getJob(store,user,id));
 }catch{ // An ambiguous upstream failure may still have been billed; retain the budget reservation.
  store.audit(user.id,'business.ai.video.uncertain',id,'fal video submission could not be confirmed');
  throw new Fault(502,'Video submission could not be confirmed. The reserved budget remains until an administrator reviews this attempt. Do not submit the same request again.');
 }
}
export async function videoStatus(store,user,id,cfg){
 let job=getJob(store,user,id);if(job.state!=='queued')return view(job);
 if(!cfg.falApiKey)throw new Fault(503,'fal.ai key is unavailable.');
 try{
  const state=await falJson(queueUrl(job.status_url,job.provider_request_id),cfg);
  if(state.status==='COMPLETED'){
   if(state.error){store.run("UPDATE v2_business_media_jobs SET state='failed',updated_at=? WHERE id=?",now(),id);return view(getJob(store,user,id));}
   const result=await falJson(queueUrl(job.response_url,job.provider_request_id),cfg),url=mediaUrl(result?.video?.url);
   store.tx(()=>{const current=getJob(store,user,id);if(current.state!=='queued')return;store.run("UPDATE v2_business_media_jobs SET state='complete',media_url=?,updated_at=? WHERE id=?",url,now(),id);store.run('INSERT INTO v2_business_ai_calls(id,user_id,provider,model,purpose,input_tokens,output_tokens,cost_usd,cost_ngn,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',id,user.id,'fal',VIDEO,'video',0,0,job.cost_usd,job.cost_ngn,'ok',now());store.audit(user.id,'business.ai.video.complete',id,'fal video generated',{estimatedCostUsd:job.cost_usd});});
  }
 }catch{throw new Fault(502,'Video status is temporarily unavailable. Check again shortly.');}
 job=getJob(store,user,id);if(job.state==='complete')globalThis.__simrahPasses?.videoDone(user.id,id,job.cost_ngn);return view(job);
}
export function videoDownload(store,user,id){const job=getJob(store,user,id);if(job.state!=='complete')throw new Fault(409,'Video is not ready.');return mediaUrl(job.media_url);}
export function pendingMediaNgn(store,since){return Number(store.get("SELECT COALESCE(SUM(cost_ngn),0) n FROM v2_business_media_jobs WHERE created_at>=? AND state IN('submitting','queued')",since)?.n||0);}
export function closeUnconfirmedVideo(store,admin,id,reason){
 if(typeof reason!=='string'||reason.trim().length<8)throw new Fault(400,'Enter a reason of at least 8 characters.');
 const job=store.get('SELECT * FROM v2_business_media_jobs WHERE id=?',id);
 if(!job||job.state!=='submitting'||now()-job.created_at<5*60_000)throw new Fault(409,'Only unconfirmed submissions older than five minutes can be released.');
 store.tx(()=>{store.run("UPDATE v2_business_media_jobs SET state='failed',updated_at=? WHERE id=? AND state='submitting'",now(),id);store.audit(admin.id,'business.ai.video.release',id,reason.trim().slice(0,200),{userId:job.user_id,estimatedCostNgn:job.cost_ngn});});return{ok:true};
}
