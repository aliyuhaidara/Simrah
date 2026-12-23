import { Fault, now, uid } from "./store.mjs";
import { text } from "./security.mjs";
export const DEFAULT_BUSINESS_FEATURES=["invoices","cashbook","customers","inventory","marketing","insights","flyer_studio","ad_video","letterhead","signature","bank_reconcile","ngo_tools","tasks","documents","ai_tools"];
export const EXTENDED_BUSINESS_FEATURES=['deen','work','school_hub','courses','past_questions','simrah_reads','encyclopedia','daily_hadith','verse_of_day','study_circles','whatsapp_quiz','brain_training','build_lab','jobs','certifications','projects','cv_tools','cgpa_planner','promotion_exams','professional_learning'];
const ALL_BUSINESS_FEATURES=[...DEFAULT_BUSINESS_FEATURES,...EXTENDED_BUSINESS_FEATURES];
const DEFAULT_FEATURES=DEFAULT_BUSINESS_FEATURES;
// v2.97 what every business keeps for free, for good: the daily record-keeping, which costs nothing to run. "ai_tools" is
// open too, with a few requests a day. A Business pass (src/passes.js) or an older plan opens the rest.
export const FREE_BUSINESS_FEATURES=["invoices","cashbook","customers","inventory","tasks","ai_tools"];
const bridge=()=>globalThis.__simrahPasses;
// v2.22 Deen is part of every business plan unless an administrator hides it (Administration → Features → Business & Research access).
const envDeen=()=>{try{return globalThis.__simrahEnvApps?.()?.business?.deen!==false;}catch{return true;}};
// v2.33 the length of the free trial is set in Administration → Free trials (default 14 days).
export const TRIAL_MS_DEFAULT=14*86400000;
const trialMs=()=>{try{const d=globalThis.__simrahTrialDays?.("business");return Number.isFinite(d)?d*86400000:TRIAL_MS_DEFAULT;}catch{return TRIAL_MS_DEFAULT;}};
const TIERS={
  "biz-starter-month":{name:"Starter",monthlyNaira:2500,features:["invoices","cashbook","customers"]},
  "biz-growth-month":{name:"Growth",monthlyNaira:6500,features:["invoices","cashbook","customers","inventory","marketing","insights","flyer_studio","letterhead","tasks"]},
  "biz-scale-month":{name:"Scale",monthlyNaira:15000,features:DEFAULT_FEATURES},
  "biz-starter-year":{name:"Starter",monthlyNaira:2500,features:["invoices","cashbook","customers"]},
  "biz-growth-year":{name:"Growth",monthlyNaira:6500,features:["invoices","cashbook","customers","inventory","marketing","insights","flyer_studio","letterhead","tasks"]},
  "biz-scale-year":{name:"Scale",monthlyNaira:15000,features:DEFAULT_FEATURES}
};
export function businessAccess(store,user,{startTrial=true}={}){
  if(user?.role==="admin")return {allowed:true,sellPlans:bridge()?.passSettings().sellPlans??true,adminUnlimited:true,trial:{active:false,daysLeft:0,startsAt:null,endsAt:null},subscription:{active:true,tier:"admin",expiresAt:null},features:ALL_BUSINESS_FEATURES,overrides:Object.fromEntries(ALL_BUSINESS_FEATURES.map(f=>[f,true])),tiers:Object.entries(TIERS).filter(([id])=>id.endsWith("month")).map(([id,x])=>({id,...x,annualId:id.replace("-month","-year"),annualNaira:x.monthlyNaira*10})),checkoutRequired:false};
  if(user?.profile?.role!=="self-employed")throw new Fault(403,"This business workspace is available to Business accounts.");
  const at=now();
  let trial=store.get("SELECT * FROM v2_business_trials WHERE user_id=?",user.id);
  // v2.33 every new business gets a free trial whose length an administrator sets; a trial already running keeps its end date.
  if(!trial&&startTrial){store.run("INSERT OR IGNORE INTO v2_business_trials VALUES(?,?,?,?)",user.id,at,at+trialMs(),at);trial=store.get("SELECT * FROM v2_business_trials WHERE user_id=?",user.id);store.audit(user.id,"business.trial.start",user.id,"Business free trial started",{endsAt:trial.ends_at});(globalThis.__simrahEnvApps?import("../../notify/alerts.js"):Promise.reject()).then(({notifyAdmin,whoFacts})=>notifyAdmin("workspace",{title:`New Business workspace: ${user.name||user.email||"a business owner"}`,lines:["A business owner opened their workspace for the first time. Their free trial has started."],facts:[...whoFacts(user),["Trial ends",new Date(trial.ends_at).toISOString().slice(0,10)]],href:"/admin/business"})).catch(()=>{});}
  const paid=store.get("SELECT g.*,o.product_id FROM v2_grants g LEFT JOIN v2_orders o ON g.source_key='payment:'||o.reference WHERE g.user_id=? AND g.feature='business_suite' AND g.revoked=0 AND g.expires_at>? AND g.kind='subscription' ORDER BY g.expires_at DESC LIMIT 1",user.id,at);
  const paidLegacy=user.subscription?.expiresAt>at&&user.subscription.features?.includes("business_suite");
  const active=!!paid||!!paidLegacy;
  const trialActive=!!trial&&trial.ends_at>at;
  const overrides=Object.fromEntries(store.all("SELECT feature,enabled FROM v2_business_features WHERE user_id=?",user.id).map(x=>[x.feature,!!x.enabled]));
  const tier=paid?.source_key?.match(/^tier:(.+):/)?.[1]||paid?.product_id?.match(/^biz-(starter|growth|scale)-/)?.[1]||"starter";
  const pass=bridge()?.passRunning(user.id,"business")||null;
  const tierFeatures=[...new Set([...FREE_BUSINESS_FEATURES,...(pass||(active&&tier==="scale")?DEFAULT_FEATURES:active&&tier==="growth"?TIERS["biz-growth-month"].features:[])])];
  return {allowed:true,sellPlans:bridge()?.passSettings().sellPlans??true,pass:pass?{tokens:pass.tokens,until:pass.until}:null,trial:{startsAt:trial?.starts_at||null,endsAt:trial?.ends_at||null,daysLeft:trialActive?Math.ceil((trial.ends_at-at)/86400000):0,active:trialActive},subscription:{active,tier:active?tier:null,expiresAt:paid?.expires_at||user.subscription?.expiresAt||null},features:ALL_BUSINESS_FEATURES.filter(f=>overrides[f]??(f==='deen'?envDeen():trialActive||tierFeatures.includes(f))),overrides,tiers:Object.entries(TIERS).filter(([id])=>id.endsWith("month")).map(([id,x])=>({id,...x,annualId:id.replace("-month","-year"),annualNaira:x.monthlyNaira*10})),checkoutRequired:false};
}
export function assignBusinessSubscription(store,actor,userId,input,opId){
  const plan=String(input.plan||""),tier=TIERS[plan];if(!tier)throw new Fault(400,"Choose a supported business plan.");
  const days=input.days??(plan.endsWith("year")?365:30);if(!Number.isInteger(days)||days<1||days>366)throw new Fault(400,"Subscription duration must be 1–366 days.");
  const reason=text(input.reason,"assignment reason",300);
  return store.once(actor.id,opId,{action:"business.subscription.assign",userId,plan,days,reason},()=>{
    const expires=now()+days*86400000,id=uid(),name=tier.name.toLowerCase();
    store.run("INSERT INTO v2_grants VALUES(?,?,?,?,?,?,0,?,?,?)",id,userId,"business_suite","subscription",0,expires,"admin",`tier:${name}:${id}`,now());
    store.audit(actor.id,"business.subscription.assign",userId,reason,{plan,days,expiresAt:expires});
    // v2.30 the owner is emailed the plan and everything it includes.
    try{globalThis.__simrahEnvMail?.({userId,env:"business",planId:plan,until:new Date(expires).toISOString(),by:"admin"});}catch{}
    return{id,userId,tier:tier.name,expiresAt:expires};
  });
}
export function setBusinessFeature(store,actor,userId,feature,enabled,reason){
  if(!ALL_BUSINESS_FEATURES.includes(feature)||typeof enabled!=="boolean")throw new Fault(400,"Choose a supported business feature and status.");
  reason=text(reason,"change reason",300);
  store.run("INSERT INTO v2_business_features VALUES(?,?,?,?,?) ON CONFLICT(user_id,feature) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=excluded.updated_at",userId,feature,enabled?1:0,actor.id,now());
  store.audit(actor.id,"business.feature.set",userId,reason,{feature,enabled});return{userId,feature,enabled};
}

export function listBusinessCustomers(store,userId){return store.all("SELECT id,name,phone,notes,created_at FROM v2_business_customers WHERE user_id=? ORDER BY created_at DESC LIMIT 500",userId);}
export function createBusinessCustomer(store,user,input,opId){
  const name=text(input.name,"customer name",100),phone=typeof input.phone==="string"?input.phone.trim().slice(0,40):"",notes=typeof input.notes==="string"?input.notes.trim().slice(0,240):"";
  if(input.id){const had=String(input.id);return store.once(user.id,opId,{action:"business.customer.update",id:had,name,phone,notes},()=>{if(!store.get("SELECT id FROM v2_business_customers WHERE id=? AND user_id=?",had,user.id))throw new Fault(404,"Customer not found.");store.run("UPDATE v2_business_customers SET name=?,phone=?,notes=? WHERE id=? AND user_id=?",name,phone,notes,had,user.id);store.audit(user.id,"business.customer.update",had,"Customer changed",{});return store.get("SELECT id,name,phone,notes,created_at FROM v2_business_customers WHERE id=?",had);});}
  return store.once(user.id,opId,{action:"business.customer.create",name,phone,notes},()=>{const id=uid(),created=now();store.run("INSERT INTO v2_business_customers VALUES(?,?,?,?,?,?)",id,user.id,name,phone,notes,created);store.audit(user.id,"business.customer.create",id,"Customer added",{});return{id,name,phone,notes,created_at:created};});
}

export function revokeBusinessSubscription(store,actor,userId,grantId,reason){
  reason=text(reason,"revocation reason",300);
  return store.tx(()=>{const row=store.get("SELECT id FROM v2_grants WHERE id=? AND user_id=? AND feature='business_suite' AND kind='subscription' AND revoked=0",grantId,userId);if(!row)throw new Fault(404,"Active business subscription not found.");store.run("UPDATE v2_grants SET revoked=1 WHERE id=?",grantId);store.audit(actor.id,"business.subscription.revoke",userId,reason,{grantId});return{ok:true,userId,grantId};});
}

export function listInventory(store,userId){return store.all("SELECT id,name,sku,quantity,unit_price_kobo,created_at,updated_at FROM v2_business_inventory WHERE user_id=? ORDER BY name LIMIT 500",userId);}
export function saveInventoryItem(store,user,input,opId){
  const name=text(input.name,"item name",100),sku=typeof input.sku==="string"?input.sku.trim().slice(0,40):"",quantity=input.quantity,price=input.unitPriceKobo;
  if(!Number.isSafeInteger(quantity)||quantity<0||quantity>100000000||!Number.isSafeInteger(price)||price<0||price>9000000000000)throw new Fault(400,"Enter a valid whole-number stock count and price in kobo.");
  return store.once(user.id,opId,{action:"business.inventory.save",name,sku,quantity,price},()=>{const prior=store.get("SELECT id FROM v2_business_inventory WHERE user_id=? AND sku=? AND sku<>''",user.id,sku);const id=prior?.id||uid(),at=now();store.run("INSERT INTO v2_business_inventory VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,sku=excluded.sku,quantity=excluded.quantity,unit_price_kobo=excluded.unit_price_kobo,updated_at=excluded.updated_at",id,user.id,name,sku,quantity,price,at,at);store.audit(user.id,prior?"business.inventory.update":"business.inventory.create",id,"Inventory item saved",{quantity});return{id,name,sku,quantity,unit_price_kobo:price,updated_at:at};});
}
