import {flushOutbox} from "./assets/outbox.mjs";
import {getSetting,setSetting} from "./assets/idb.mjs";
const PREFIX="simrah-v2-",CACHE=`${PREFIX}2.0.7`,SHELL="/v2/index.html";
const ASSETS=[SHELL,"/v2/assets/ui.css","/v2/assets/app.mjs","/v2/assets/shell.mjs","/v2/assets/api.mjs","/v2/assets/admin.mjs","/v2/assets/idb.mjs","/v2/assets/outbox.mjs","/v2/assets/telemetry.mjs","/v2/assets/diagrams.mjs","/v2/shared/money.mjs","/v2/shared/invoice-parser.mjs","/v2/shared/planner.mjs"];
const PUBLIC_API=new Set(["/api/v2/public/config"]);
const ASSET_SET=new Set(ASSETS);
let enabled=true;
self.addEventListener("install",event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  for(const url of ASSETS){const response=await fetch(url,{cache:"reload"});if(!response.ok||response.redirected)throw new Error("v2 precache failed");await cache.put(url,response);}
  // No skipWaiting: open clients and pending entries retain a coherent release.
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  enabled=(await getSetting("cacheEnabled"))!==false;
  // Preserve earlier v2 releases for open clients; never touch any v1 cache.
  await self.clients.claim();
})()));
async function mayCache(response){return response.ok&&!response.redirected&&!/no-store|private/i.test(response.headers.get("Cache-Control")||"");}
async function networkFirst(request){
  const cache=await caches.open(CACHE);
  try{
    const response=await fetch(request,{signal:AbortSignal.timeout(8000)});
    if(await mayCache(response))try{await cache.put(request,response.clone());}catch{/* quota: network response still wins */}
    return response; // 401/403/500 never become cached successful data
  }catch{
    return await cache.match(request)||new Response(JSON.stringify({error:"Offline; no public cached response."}),{status:503,headers:{"Content-Type":"application/json"}});
  }
}
self.addEventListener("fetch",event=>{
  const request=event.request,url=new URL(request.url);
  if(!enabled||request.method!=="GET"||url.origin!==self.location.origin)return;
  // Exact query-free allowlists. Financial, identity, admin and entitlement APIs
  // always use the network; no authenticated API response enters CacheStorage.
  if(PUBLIC_API.has(url.pathname)&&!url.search){event.respondWith(networkFirst(request));return;}
  if(url.pathname.startsWith("/v2/")&&request.mode==="navigate"){
    event.respondWith(fetch(request,{signal:AbortSignal.timeout(8000)}).catch(async()=>await(await caches.open(CACHE)).match(SHELL)||Response.error()));return;
  }
  if(ASSET_SET.has(url.pathname)&&!url.search)event.respondWith((async()=>{
    const cache=await caches.open(CACHE),cached=await cache.match(url.pathname);return cached||fetch(request);
  })());
});
self.addEventListener("sync",event=>{if(event.tag==="simrah-v2-outbox")event.waitUntil(flushOutbox().then(async()=>{
  // Browsers without Background Sync still flush on online/focus/open in app.mjs.
  const clients=await self.clients.matchAll({type:"window"});for(const client of clients)client.postMessage({type:"V2_SYNC_FINISHED"});
}));});
self.addEventListener("message",event=>{
  event.waitUntil((async()=>{
    const source=event.source&&await self.clients.get(event.source.id),port=event.ports?.[0];
    if(!source||!source.url.startsWith(`${self.location.origin}/v2/`))return;
    const answer=value=>port?.postMessage(value);
    try{
      if(event.data?.type==="V2_SYNC_NOW"){answer(await flushOutbox());return;}
      if(event.data?.type!=="V2_DEBUG_CACHE")return;
      const response=await fetch("/api/v2/session",{credentials:"same-origin",cache:"no-store"});
      if(!response.ok)throw new Error("Sign in as a developer.");
      const user=await response.json();if(!user.capabilities.includes("developer")||!user.stepUp)throw new Error("Recent developer confirmation required.");
      enabled=event.data.enabled===true;await setSetting("cacheEnabled",enabled);answer({enabled,scope:"v2-only"});
    }catch(error){answer({error:error.message});}
  })());
});
