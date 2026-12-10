import { Fault, uid, now, digest } from "./store.mjs";
import { text, feature, FEATURES } from "./security.mjs";
import { kobo } from "../shared/money.mjs";
import { randomBytes, createHash } from "node:crypto";
const hashToken = token => createHash("sha256").update(token).digest("hex");
export function seedProducts(store) {
  const rows = [
    ["cv-pass","CV Review Pass","outcome",50000,["cv_review"],30],
    ["exam-pass","Exam Sprint Pass","outcome",100000,["exam_sprint"],30],
    ["business-pass","Business Kit Pass","outcome",150000,["business_kit"],30],
    ["business-month","Business Desk — 30-day prepaid membership","subscription",300000,["business_kit"],30],
    ["biz-starter-month","Business Starter — monthly","subscription",250000,["business_suite"],30],
    ["biz-growth-month","Business Growth — monthly","subscription",650000,["business_suite"],30],
    ["biz-scale-month","Business Scale — monthly","subscription",1500000,["business_suite"],30],
    ["biz-starter-year","Business Starter — annual","subscription",2500000,["business_suite"],365],
    ["biz-growth-year","Business Growth — annual","subscription",6500000,["business_suite"],365],
    ["biz-scale-year","Business Scale — annual","subscription",15000000,["business_suite"],365],
    ["grant-studio-pass","Project & Grant Studio Pass","outcome",200000,["grant_studio"],30]
  ];
  for (const [id,name,kind,price,features,days] of rows) store.run("INSERT OR IGNORE INTO v2_products VALUES(?,?,?,?,?,?,?,?,?,?)",id,name,kind,price,"NGN",JSON.stringify(features),days,id.startsWith("biz-")?1:0,1,now());
}
export function catalog(store, activeOnly=false) {
  return store.all(`SELECT * FROM v2_products ${activeOnly?"WHERE active=1":""} ORDER BY id`).map(p=>({...p,features:JSON.parse(p.features)}));
}
export function saveProduct(store,actor,id,input,opId) {
  id=text(id,"product ID",60);
  if (!/^[a-z0-9-]+$/.test(id)) throw new Fault(400,"Use a lowercase product ID.");
  const name=text(input.name,"product name",100), reason=text(input.reason,"change reason",400);
  if (!["outcome","subscription"].includes(input.kind)||typeof input.active!=="boolean") throw new Fault(400,"Invalid product type or active flag.");
  kobo(input.priceKobo,{positive:true});
  if (!Array.isArray(input.features)||!input.features.length||input.features.length>FEATURES.length) throw new Fault(400,"Choose supported features.");
  const features=[...new Set(input.features.map(feature))];
  if (!Number.isInteger(input.durationDays)||input.durationDays<1||input.durationDays>366||!Number.isInteger(input.expectedVersion)) throw new Fault(400,"Invalid duration or version.");
  return store.once(actor.id,opId,{ action:"product.save",id,...input },()=>{
    const prior=store.get("SELECT * FROM v2_products WHERE id=?",id);
    if ((prior?.version??0)!==input.expectedVersion) throw new Fault(409,"Product changed. Reload before saving.");
    const version=(prior?.version??0)+1;
    store.run(`INSERT INTO v2_products VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,kind=excluded.kind,price_kobo=excluded.price_kobo,features=excluded.features,duration_days=excluded.duration_days,active=excluded.active,version=excluded.version,updated_at=excluded.updated_at`,id,name,input.kind,input.priceKobo,"NGN",JSON.stringify(features),input.durationDays,input.active?1:0,version,now());
    store.audit(actor.id,"product.save",id,reason,{before:prior?{priceKobo:prior.price_kobo,active:prior.active,version:prior.version}:null,after:{priceKobo:input.priceKobo,active:input.active,version}});
    return {id,version};
  });
}
export function grantPass(store,actor,input,opId) {
  const userId=text(input.userId,"user ID",100), tool=feature(input.feature), reason=text(input.reason,"grant reason",400);
  const days=input.days??30;
  if (!Number.isInteger(days)||days<1||days>366) throw new Fault(400,"Invalid grant lifetime.");
  return store.once(actor.id,opId,{action:"grant",userId,tool,days,reason},()=>{
    const id=uid(); store.run("INSERT INTO v2_grants VALUES(?,?,?,?,?,?,0,?,?,?)",id,userId,tool,"outcome",1,now()+days*86400000,"manual",`manual:${id}`,now());
    store.audit(actor.id,"pass.grant",id,reason,{userId,feature:tool,days}); return {id,userId,feature:tool};
  });
}
export function createBypass(store,actor,input,{environment,allowBypass,paymentMode}) {
  if (environment==="production"||!allowBypass||paymentMode!=="test") throw new Fault(403,"Test bypasses are enabled only in explicitly configured test environments.");
  const userId=text(input.userId,"user ID",100), tool=feature(input.feature), reason=text(input.reason,"test reason",400);
  const token=randomBytes(32).toString("base64url"), id=uid(), expiresAt=now()+10*60_000;
  store.tx(()=>{
    store.run("INSERT INTO v2_bypass VALUES(?,?,?,?,?,?,0,NULL,?)",id,hashToken(token),userId,tool,environment,expiresAt,actor.id);
    store.audit(actor.id,"bypass.create",id,reason,{userId,feature:tool,expiresAt});
  });
  return {id,token,expiresAt}; // returned once; never persisted or logged in plaintext
}
export function redeemBypass(store,user,token,config) {
  if (config.environment==="production"||!config.allowBypass||config.paymentMode!=="test") throw new Fault(403,"Test bypass is disabled.");
  if (typeof token!=="string"||token.length>100) throw new Fault(400,"Invalid token.");
  return store.tx(()=>{
    const row=store.get("SELECT * FROM v2_bypass WHERE token_hash=? AND user_id=?",hashToken(token),user.id);
    if (!row||row.revoked||row.used_at||row.expires_at<=now()||row.environment!==config.environment) throw new Fault(403,"Token is invalid, expired or already used.");
    store.run("UPDATE v2_bypass SET used_at=? WHERE id=?",now(),row.id);
    const id=uid(); store.run("INSERT INTO v2_grants VALUES(?,?,?,?,?,?,0,?,?,?)",id,user.id,row.feature,"outcome",1,row.expires_at,"test-bypass",`bypass:${row.id}`,now());
    store.audit(user.id,"bypass.redeem",row.id,"User redeemed scoped QA token",{grantId:id}); return {grantId:id,feature:row.feature};
  });
}
export function revokeBypass(store,actor,id,reason) {
  reason=text(reason,"revocation reason",400);
  return store.tx(()=>{
    const row=store.get("SELECT id FROM v2_bypass WHERE id=?",id);
    if (!row) throw new Fault(404,"Token not found.");
    store.run("UPDATE v2_bypass SET revoked=1 WHERE id=?",id);
    store.run("UPDATE v2_grants SET revoked=1 WHERE source_key=?",`bypass:${id}`);
    store.audit(actor.id,"bypass.revoke",id,reason);return {ok:true};
  });
}
export function paymentRequired(store,tool) {
  const products=catalog(store,true).filter(p=>p.features.includes(tool)).map(p=>({id:p.id,name:p.name,kind:p.kind,amountKobo:p.price_kobo,currency:p.currency,version:p.version}));
  return new Fault(402,"A membership or matching Outcome Pass is required.",{code:"PAYMENT_REQUIRED",feature:tool,checkout:{provider:"paystack",initializeUrl:"/api/v2/checkout",method:"POST",products}});
}
export function eligibleGrant(store,user,tool) {
  feature(tool);
  if (user.subscription?.expiresAt>now()&&user.subscription.features?.includes(tool)) return {kind:"legacy-subscription",id:null};
  const grant=store.get(`SELECT * FROM v2_grants WHERE user_id=? AND feature=? AND revoked=0 AND expires_at>? AND (kind='subscription' OR remaining>0) ORDER BY CASE kind WHEN 'subscription' THEN 0 ELSE 1 END,expires_at,id LIMIT 1`,user.id,tool,now());
  if (!grant) throw paymentRequired(store,tool);
  return grant;
}
/** Gate is read-only. Reserving/consuming an Outcome Pass happens in runPremium. */
export function premiumMiddleware(store,tool,{userOf=req=>req.user}={}) {
  return (req,res,next)=>{
    try { const user=userOf(req);if(!user)throw new Fault(401,"Please sign in.");req.v2Entitlement=eligibleGrant(store,user,tool);next(); }
    catch(error){if(error.status)res.status(error.status).json({error:error.message,...error.extra});else next(error);}
  };
}
export async function runPremium(store,user,tool,input,opId,executeTool) {
  feature(tool);
  if (typeof opId!=="string"||!/^[A-Za-z0-9_-]{16,100}$/.test(opId)) throw new Fault(400,"A stable Idempotency-Key is required.");
  const hash=digest({tool,input});
  const reservation=store.tx(()=>{
    const old=store.get("SELECT * FROM v2_jobs WHERE user_id=? AND op_id=?",user.id,opId);
    if(old){if(old.digest!==hash)throw new Fault(409,"Operation ID has different input.");if(old.state==="completed")return {cached:JSON.parse(old.result)};if(old.state==="reserved")throw new Fault(409,"This tool job is already running.");throw new Fault(409,"Previous attempt failed; retry with a new operation ID.");}
    const grant=eligibleGrant(store,user,tool), id=uid();
    if(grant.kind==="outcome")store.run("UPDATE v2_grants SET remaining=remaining-1 WHERE id=? AND remaining>0",grant.id);
    store.run("INSERT INTO v2_jobs VALUES(?,?,?,?,?,?,?,NULL,NULL,?,?)",id,user.id,opId,tool,hash,grant.id,"reserved",now()+180000,now());
    return {id,grant};
  });
  if(Object.hasOwn(reservation,"cached"))return reservation.cached;
  try {
    if (!executeTool) throw new Fault(503,"This tool has not been connected to the existing execution pipeline.");
    // Tool adapter must honor the AbortSignal and deduplicate external work by jobId.
    const controller=new AbortController();let timeout;
    const deadline=new Promise((_,reject)=>{timeout=setTimeout(()=>{controller.abort();reject(new Fault(504,"Tool execution timed out."));},90_000);timeout.unref();});
    let result;
    try {result=await Promise.race([executeTool({user,tool,input,jobId:reservation.id,signal:controller.signal}),deadline]);}
    finally{clearTimeout(timeout);}
    const encoded=JSON.stringify(result??null);
    if(Buffer.byteLength(encoded)>1_000_000)throw new Fault(502,"Tool result must use an owned document URL instead of a large inline payload.");
    store.tx(()=>{
      const changed=store.run("UPDATE v2_jobs SET state='completed',result=? WHERE id=? AND state='reserved'",encoded,reservation.id).changes;
      if(!changed)throw new Fault(409,"Tool lease expired before completion.");
      store.audit(user.id,"tool.complete",reservation.id,"Tool completed",{feature:tool});
    });
    return JSON.parse(encoded);
  } catch(error) {
    releaseJob(store,reservation.id,"Execution failed");
    throw error;
  }
}
export function releaseJob(store,id,message) {
  store.tx(()=>{
    const job=store.get("SELECT * FROM v2_jobs WHERE id=? AND state='reserved'",id);
    if(!job)return;
    store.run("UPDATE v2_jobs SET state='failed',error=? WHERE id=?",message,id);
    if(job.grant_id)store.run("UPDATE v2_grants SET remaining=remaining+1 WHERE id=? AND kind='outcome'",job.grant_id);
    store.audit(job.user_id,"tool.release",id,message,{feature:job.feature});
  });
}
