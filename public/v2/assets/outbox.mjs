import {transaction,entries} from "./idb.mjs";
export async function enqueue(ownerId,type,payload){
  if(typeof ownerId!=="string"||!ownerId||!["cash","progress"].includes(type))throw new Error("Only owned cash/progress events can be queued.");
  if(JSON.stringify(payload).length>16000)throw new Error("Offline entry is too large.");
  const event={id:crypto.randomUUID(),ownerId,type,payload,createdAt:Date.now(),state:"pending",attempts:0,nextAt:0,leaseUntil:0};
  await transaction("outbox","readwrite",s=>{
    const count=s.count();count.onsuccess=()=>{if(count.result>=500)throwQuota();else s.add(event);};
    function throwQuota(){s.transaction.abort();}
  }).catch(error=>{throw new Error(`Could not save offline entry; sync or export pending entries before retrying. ${error.name||""}`);});
  return event;
}
async function claim(id){
  return transaction("outbox","readwrite",(s,set)=>{
    s.get(id).onsuccess=e=>{const row=e.target.result;if(row&&row.state==="pending"&&row.nextAt<=Date.now()&&row.leaseUntil<Date.now()){row.leaseUntil=Date.now()+30000;s.put(row);set(row);}};
  });
}
async function update(id,change){await transaction("outbox","readwrite",s=>{s.get(id).onsuccess=e=>{const row=e.target.result;if(row)s.put({...row,...change,leaseUntil:0});};});}
let flushing;
export function flushOutbox(){
  if(flushing)return flushing;
  flushing=flush().finally(()=>{flushing=undefined;});return flushing;
}
async function flush(){
  const response=await fetch("/api/v2/session",{credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(!response.ok)return {stopped:"authentication",synced:0};
  const session=await response.json(),ownerId=session.user.id;
  let synced=0,conflicts=0;
  for(const candidate of (await entries(ownerId)).sort((a,b)=>a.createdAt-b.createdAt)){
    const row=await claim(candidate.id);if(!row)continue;
    try{
      const res=await fetch("/api/v2/sync",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json","X-V2-CSRF":session.csrf,"Idempotency-Key":row.id},body:JSON.stringify({id:row.id,ownerId,type:row.type,payload:row.payload}),signal:AbortSignal.timeout(15000)});
      if(res.ok){await transaction("outbox","readwrite",s=>s.delete(row.id));synced++;continue;}
      if(res.status===401||res.status===403){await update(row.id,{lastError:"Sign in to the owning account before synchronising."});return{synced,stopped:"authentication"};}
      if(res.status===409){await update(row.id,{state:"conflict",lastError:"Review conflict before retrying."});conflicts++;continue;}
      if([400,402,404,413,415].includes(res.status)){await update(row.id,{state:"blocked",lastError:`Entry needs review (HTTP ${res.status}).`});continue;}
      throw new Error("Temporary server or connection problem");
    }catch{
      const attempts=row.attempts+1,blocked=attempts>=12;
      await update(row.id,{attempts,state:blocked?"blocked":"pending",nextAt:Date.now()+Math.min(3600000,1000*2**attempts)+Math.floor(Math.random()*1000),lastError:blocked?"Retry limit reached. Review this entry.":"Waiting to retry."});
      break;
    }
  }
  return {synced,conflicts};
}
export async function reviewEntry(ownerId,id,{discard=false,payload}={}){
  await transaction("outbox","readwrite",s=>{s.get(id).onsuccess=e=>{
    const row=e.target.result;if(!row||row.ownerId!==ownerId||row.leaseUntil>Date.now())return;
    if(discard){s.delete(id);return;}
    // Changed inputs require a NEW idempotency key. Retrying identical inputs keeps it.
    if(payload){s.delete(id);s.add({...row,id:crypto.randomUUID(),payload,state:"pending",attempts:0,nextAt:0,leaseUntil:0});}
    else s.put({...row,state:"pending",attempts:0,nextAt:0,leaseUntil:0});
  };});
}
export function installSyncTriggers({onResult=()=>{}}={}){
  const attempt=()=>flushOutbox().then(onResult).catch(()=>{});
  const visible=()=>{if(document.visibilityState==="visible")attempt();};
  addEventListener("online",attempt);document.addEventListener("visibilitychange",visible);
  const timer=setInterval(()=>{if(navigator.onLine&&document.visibilityState==="visible")attempt();},30000);
  navigator.serviceWorker?.ready.then(reg=>reg.sync?.register("simrah-v2-outbox")).catch(()=>{});
  attempt();return()=>{removeEventListener("online",attempt);document.removeEventListener("visibilitychange",visible);clearInterval(timer);};
}
