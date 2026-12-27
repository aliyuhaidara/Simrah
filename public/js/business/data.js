import { openBook } from '../everyday/book.js';
let dbPromise;
function db(){return dbPromise??=new Promise((yes,no)=>{const r=indexedDB.open('business-workspace-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('records',{keyPath:'key'});r.onsuccess=()=>yes(r.result);r.onerror=()=>no(r.error);});}
async function transaction(mode,fn){const d=await db();return new Promise((yes,no)=>{const tx=d.transaction('records',mode),s=tx.objectStore('records');let value;const r=fn(s);if(r){r.onsuccess=()=>value=r.result;r.onerror=()=>no(r.error);}tx.oncomplete=()=>yes(value);tx.onerror=()=>no(tx.error);});}
// v2.96 one client for each account, so opening page after page doesn't ask the server to start a session again each time
const clients=new Map();
export function client(owner){if(!clients.has(owner))clients.set(owner,make(owner));return clients.get(owner);}
function make(owner){let session=null,running=null;const prefix=owner+':';
 const get0=async key=>(await transaction('readonly',s=>s.get(prefix+key)))?.value;
 const put0=(key,value)=>transaction('readwrite',s=>s.put({key:prefix+key,value}));
 const remove0=key=>transaction('readwrite',s=>s.delete(prefix+key));
 const rows0=async kind=>(await transaction('readonly',s=>s.getAll())).filter(r=>r.key.startsWith(prefix+kind));
 // v2.96 the shop's own books (sales, spending, debts, targets, the till) are also copied to the account, so a lost or changed phone doesn't lose them
 const shop=openBook(owner,'shop'),inShop=key=>key.startsWith('kit:');let opened=null;
 const books=()=>opened??=(async()=>{for(const r of await rows0('kit:')){const key=r.key.slice(prefix.length);if((await shop.get(key))==null)await shop.put(key,r.value);await transaction('readwrite',s=>s.delete(r.key));}
  const first=shop.sync().catch(()=>{});if(!(await shop.all()).length)await Promise.race([first,new Promise(y=>setTimeout(y,5000))]);return shop;})().catch(e=>{opened=null;throw e;});
 const get=async key=>inShop(key)?(await (await books()).get(key))??undefined:get0(key);
 const put=async(key,value)=>inShop(key)?(await books()).put(key,value):put0(key,value);
 const remove=async key=>inShop(key)?(await books()).remove(key):remove0(key);
 const all=async kind=>inShop(kind)?(await (await books()).all()).filter(r=>r.key.startsWith(kind)):(await rows0(kind)).map(r=>r.value);
 async function boot(){let r;for(let n=0;n<3;n++){try{r=await fetch('/api/v2/bootstrap',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});}catch{r=null;}if(r&&r.status<500&&r.status!==429)break;await new Promise(y=>setTimeout(y,600*(n+1)));}if(!r)throw Object.assign(Error('Connection unavailable. Changes are saved on this device.'),{offline:true});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(Error(r.status===401?'Please sign in again.':r.status>=500||r.status===429?'The server is busy. Try again in a minute: you are still signed in.':(d.error||'Could not start. Reload and try again.')),{status:r.status===401?401:r.status});if(d.user.id!==owner)throw Object.assign(Error('This device is signed into a different account. Reload before syncing.'),{status:401});session=d;return d;}
 async function request(path,{method='GET',body,id,timeout=45000,again=false}={}){id||=crypto.randomUUID();if(!session)await boot();let r;try{r=await fetch('/api/v2'+path,{method,credentials:'same-origin',headers:{'Content-Type':'application/json',...(method==='GET'?{}:{'X-V2-CSRF':session.csrf,'Idempotency-Key':id||crypto.randomUUID()})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(timeout)});}catch(e){throw Object.assign(Error('Connection unavailable. Changes are saved on this device.'),{offline:true});}const d=await r.json();if(!r.ok){if(!again&&(r.status===401||r.status===403&&/CSRF|session/i.test(d.error||''))){session=null;return request(path,{method,body,id,timeout,again:true});}if(r.status===401)session=null;if(d.pass&&method!=='GET')dispatchEvent(new CustomEvent('simrah:pass',{detail:d.error}));throw Object.assign(Error(d.error||'Request failed.'),{status:r.status,data:d});}return d;}
 async function read(path){try{const value=await request(path);await put('cache:'+path,value);return value;}catch(e){if(e.status)throw e;const saved=await get('cache:'+path);if(saved!==undefined)return saved;throw e;}}
 async function sync(){if(running)return running;running=(async()=>{if(navigator.onLine===false)return;const entries=(await all('queue:')).filter(x=>x.state!=='failed').sort((a,b)=>a.at-b.at);for(const q of entries){try{const result=await request(q.path,{method:'POST',body:q.body,id:q.id});await put('ack:'+q.id,result);if(q.path==='/business/documents')await put('document:'+q.body.id,result);if(q.path==='/business/settings'){await put('cache:/business/settings',result);await remove('brand-draft');}await remove('queue:'+q.id);}catch(e){if(!e.status||e.status>=500||e.status===401||e.status===429)throw e;await put('queue:'+q.id,{...q,state:'failed',error:e.message});}}})().finally(()=>running=null);return running;}
 async function mutate(path,body,id=crypto.randomUUID()){
  if(!['/business/settings','/business/documents','/business/catalog/item','/business/catalog/sell','/business/catalog/import','/business/customers','/business/tasks','/work/cashbook'].includes(path))throw Error('This operation cannot be queued.');
  const ack=await get('ack:'+id);if(ack)return {value:ack,queued:false};
  await put('queue:'+id,{id,path,body,at:Date.now(),state:'pending'});
  try{await sync();}catch(e){if(e.status===401)throw e;}
  const failed=await get('queue:'+id);if(failed?.state==='failed')throw Object.assign(Error(failed.error),{queueId:id});const value=await get('ack:'+id);return {value,queued:!value};
 }
 return {owner,shop,get,put,remove,all,read,request,mutate,sync,boot};
}
