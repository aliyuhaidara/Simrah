import { Fault,uid,now } from "./store.mjs";
import { readBody,reply } from "./security.mjs";
import { randomUUID } from "node:crypto";
export function paystackGateway({secretKey,origin}) {
  if(!/^sk_(test|live)_/.test(secretKey||""))throw new Error("Use the existing Paystack server secret through a shared secret store.");
  const mode=secretKey.startsWith("sk_live_")?"live":"test";
  async function call(path,body) {
    const response=await fetch(`https://api.paystack.co${path}`,{method:body?"POST":"GET",headers:{Authorization:`Bearer ${secretKey}`,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15_000)});
    const json=await response.json().catch(()=>null);
    if(!response.ok||json?.status!==true)throw new Fault(502,"Payment provider request failed. Check payment status before trying another payment.");
    return json.data;
  }
  return {
    mode,
    initialize(order) {
      return call("/transaction/initialize",{email:order.email,amount:order.amount_kobo,currency:"NGN",reference:order.reference,callback_url:`${origin}${JSON.parse(order.features).includes("business_suite")?"/business/plans":"/v2/"}?payment=${encodeURIComponent(order.reference)}`,metadata:{namespace:"simrah.v2",orderId:order.id,ownerId:order.user_id,productVersion:order.product_version}});
    },
    verify(reference) {return call(`/transaction/verify/${encodeURIComponent(reference)}`);}
  };
}
export function paymentService(store,gateway) {
  const inFlight=new Map();
  return {
    async checkout(user,input,opId) {
      if(!gateway)throw new Fault(503,"The existing payment gateway adapter is not configured.");
      const order=store.once(user.id,opId,{action:"checkout",productId:input.productId,expectedVersion:input.expectedVersion},()=>{
        const p=store.get("SELECT * FROM v2_products WHERE id=? AND active=1",input.productId);
        if(!p)throw new Fault(404,"Product unavailable.");
        if(p.version!==input.expectedVersion)throw new Fault(409,"Price changed. Refresh the offer before paying.");
        const id=uid(),reference=`simrah_v2_${uid().replaceAll("-","")}`;
        store.run("INSERT INTO v2_orders VALUES(?,?,?,?,?,?,?,?,?,?,?,?,NULL,?,NULL)",id,reference,user.id,user.email,p.id,p.version,p.kind,p.features,p.duration_days,p.price_kobo,p.currency,"pending",now());
        store.run("INSERT INTO v2_webhook_jobs(reference,next_at,state,created_at) VALUES(?,?,'pending',?)",reference,now()+30000,now());
        return {id,reference};
      });
      const saved=store.get("SELECT * FROM v2_orders WHERE id=?",order.id);
      if(saved.status!=="pending")return {reference:saved.reference,status:saved.status};
      if(saved.checkout_url)return {reference:saved.reference,url:saved.checkout_url};
      if(!inFlight.has(saved.id)) {
        inFlight.set(saved.id,(async()=>{
          const out=await gateway.initialize(saved),url=new URL(out.authorization_url);
          if(url.protocol!=="https:"||url.hostname!=="checkout.paystack.com")throw new Fault(502,"Unexpected checkout destination.");
          store.run("UPDATE v2_orders SET checkout_url=? WHERE id=?",url.href,saved.id);
          return {reference:saved.reference,url:url.href};
        })().finally(()=>inFlight.delete(saved.id)));
      }
      return inFlight.get(saved.id);
    },
    async reconcile(reference) {
      const order=store.get("SELECT * FROM v2_orders WHERE reference=?",reference);
      if(!order)return {ignored:true};
      const job=store.get("SELECT * FROM v2_webhook_jobs WHERE reference=?",reference);
      if(job?.revoke_requested) {
        store.tx(()=>{
          store.run("UPDATE v2_orders SET status='refunded' WHERE id=?",order.id);
          store.run("UPDATE v2_grants SET revoked=1 WHERE source_key=?",`payment:${reference}`);
          store.audit("paystack","payment.revoke",reference,"Verified upstream refund/dispute event",{userId:order.user_id});
        });return {revoked:true};
      }
      if(order.status==="refunded")return {revoked:true};
      const data=await gateway.verify(reference);
      const metadata=data?.metadata;
      if(data?.reference!==reference||data.amount!==order.amount_kobo||data.currency!==order.currency||data.domain!==gateway.mode||metadata?.namespace!=="simrah.v2"||metadata.orderId!==order.id||metadata.ownerId!==order.user_id)throw new Fault(409,"Payment verification mismatch.");
      if(data.status!=="success")return {pending:true};
      const paidAt=Date.parse(data.paid_at||data.paidAt||"");
      if(!Number.isFinite(paidAt)||paidAt>now()+300000)throw new Fault(409,"Invalid provider payment date.");
      return store.tx(()=>{
        const fresh=store.get("SELECT status FROM v2_orders WHERE id=?",order.id);
        if(fresh.status==="paid")return {paid:true};
        if(fresh.status==="refunded")return {revoked:true};
        let expires=paidAt+order.duration_days*86400000;
        for(const tool of JSON.parse(order.features)){
          const prior=order.kind==="subscription"?store.get("SELECT MAX(expires_at) AS expiry FROM v2_grants WHERE user_id=? AND feature=? AND kind='subscription' AND revoked=0",order.user_id,tool):null;
          const until=Math.max(paidAt,prior?.expiry||0)+order.duration_days*86400000;
          expires=until;
          store.run("INSERT OR IGNORE INTO v2_grants VALUES(?,?,?,?,?,?,0,?,?,?)",uid(),order.user_id,tool,order.kind,order.kind==="outcome"?1:0,until,"payment",`payment:${reference}`,now());
        }
        store.run("UPDATE v2_orders SET status='paid',paid_at=? WHERE id=?",paidAt,order.id);
        store.audit("paystack","payment.apply",reference,"Provider verification matched immutable order snapshot",{userId:order.user_id,amountKobo:order.amount_kobo,productVersion:order.product_version});
        // v2.22 business and workspace purchases reach the administrators (after this transaction, in the background).
        (globalThis.__simrahEnvApps?import("../../notify/alerts.js"):Promise.reject()).then(({notifyAdmin})=>notifyAdmin("subscription",{title:`Business purchase: ₦${Math.round(order.amount_kobo/100).toLocaleString("en-NG")}`,lines:["A Business environment payment was verified with Paystack."],facts:[["Order",order.id],["Product",order.product_id||""],["Kind",order.kind],["Amount",`₦${Math.round(order.amount_kobo/100).toLocaleString("en-NG")}`],["Access until",new Date(expires).toISOString().slice(0,10)],["Reference",reference]],href:"/admin/business"})).catch(()=>{});
        // v2.30 a business plan payment is emailed to the owner with everything the plan includes.
        if(JSON.parse(order.features).includes("business_suite"))try{globalThis.__simrahEnvMail?.({userId:order.user_id,env:"business",planId:order.product_id,until:new Date(expires).toISOString(),by:"payment",amount:Math.round(order.amount_kobo/100)});}catch{}
        return {paid:true,expiresAt:expires};
      });
    }
  };
}
function safePayload(event) {
  const data=event?.data||{};
  return {event:typeof event?.event==="string"?event.event.slice(0,80):"unknown",reference:typeof data.reference==="string"?data.reference.slice(0,100):undefined,amountKobo:Number.isSafeInteger(data.amount)?data.amount:undefined,currency:data.currency==="NGN"?"NGN":undefined,status:typeof data.status==="string"?data.status.slice(0,40):undefined,namespace:data.metadata?.namespace==="simrah.v2"?"simrah.v2":undefined};
}
/**
 * Transparent observer, NOT a second webhook verifier or replacement processor.
 * v1 receives the unchanged bytes/signature first. Only its successful response
 * admits a payload into v2. Persist before acknowledgement so retries are safe.
 */
export async function observeExistingWebhook(req,res,{store,legacyOrigin,legacyWebhookPath="/paystack/webhook"}) {
  const raw=await readBody(req,1_048_576,true),requestId=randomUUID();
  const upstream=await fetch(new URL(legacyWebhookPath,legacyOrigin),{method:"POST",headers:{"Content-Type":req.headers["content-type"]||"application/json","x-paystack-signature":req.headers["x-paystack-signature"]||""},body:raw,redirect:"error",signal:AbortSignal.timeout(30_000)});
  const accepted=upstream.status>=200&&upstream.status<300;
  let event=null;
  if(accepted){try{event=JSON.parse(raw.toString("utf8"));}catch{throw new Fault(502,"Existing webhook accepted malformed JSON.");}}
  store.tx(()=>{
    store.run("INSERT INTO v2_webhook_logs(request_id,accepted,upstream_status,payload,at) VALUES(?,?,?,?,?)",requestId,accepted?1:0,upstream.status,JSON.stringify(accepted?safePayload(event):{event:"rejected",bytes:raw.length}),now());
    if(accepted) {
      const reference=event?.data?.reference||event?.data?.transaction?.reference;
      const order=typeof reference==="string"&&store.get("SELECT reference FROM v2_orders WHERE reference=?",reference);
      const revoke=["refund.processed","charge.dispute.create"].includes(event.event);
      if(order&&(event.event==="charge.success"||revoke))store.run(`INSERT INTO v2_webhook_jobs(reference,next_at,state,created_at,revoke_requested) VALUES(?,?,'pending',?,?) ON CONFLICT(reference) DO UPDATE SET state='pending',next_at=excluded.next_at,revoke_requested=MAX(revoke_requested,excluded.revoke_requested)`,reference,now(),now(),revoke?1:0);
    }
  });
  const body=await upstream.text();
  res.writeHead(upstream.status,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(body);
}
export function startPaymentWorker(store,payments) {
  let running=false,stopped=false;
  async function tick(){
    if(running||stopped)return;running=true;
    try {
      for(const row of store.all("SELECT * FROM v2_webhook_jobs WHERE state='pending' AND next_at<=? ORDER BY next_at LIMIT 10",now())){
        try {
          const result=await payments.reconcile(row.reference);
          if(result.pending)throw new Error("Payment not final yet");
          store.run("UPDATE v2_webhook_jobs SET state='done',last_error=NULL WHERE reference=?",row.reference);
        } catch(error){
          const tries=row.attempts+1;
          store.run("UPDATE v2_webhook_jobs SET attempts=?,state=?,next_at=?,last_error=? WHERE reference=?",tries,tries>=12?"blocked":"pending",now()+Math.min(3600000,1000*2**tries),error.status===409?"Verification mismatch":"Provider verification unavailable",row.reference);
        }
      }
      store.run("DELETE FROM v2_webhook_logs WHERE at<?",now()-7*86400000);
      store.run("DELETE FROM v2_rate WHERE until_ms<?",now()-86400000);
      store.run("DELETE FROM v2_sessions WHERE expires_at<=?",now());
    } finally {running=false;}
  }
  const timer=setInterval(()=>tick().catch(()=>{}),3000);timer.unref();
  return ()=>{stopped=true;clearInterval(timer);};
}
