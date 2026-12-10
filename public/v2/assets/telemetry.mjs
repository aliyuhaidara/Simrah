import {api,el,action,message} from "./api.mjs";
import {flushOutbox} from "./outbox.mjs";
let cls=0;
try{new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)cls+=e.value;}).observe({type:"layout-shift",buffered:true});}catch{}
export function footprint(){
  const resources=performance.getEntriesByType("resource").filter(e=>new URL(e.name).pathname.startsWith("/v2/")&&/\.(?:m?js|css)$/.test(new URL(e.name).pathname));
  return {observedResourceCount:resources.length,observedTransferredBytes:resources.reduce((n,e)=>n+e.transferSize,0),observedDecodedBytes:resources.reduce((n,e)=>n+e.decodedBodySize,0),observedCLS:cls,note:"Observed v2 resources only. Warm caches can report zero transfer; this is not a measurement of the complete host framework."};
}
async function cacheMode(enabled){
  await api("/admin/debug/lease",{method:"POST",body:{}});
  const worker=(await navigator.serviceWorker.getRegistration("/v2/")).active;
  if(!worker)throw new Error("Open a controlled v2 page after the service worker activates.");
  const channel=new MessageChannel();
  return new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error("Worker did not answer.")),8000);channel.port1.onmessage=event=>{clearTimeout(timeout);channel.port1.close();event.data.error?reject(new Error(event.data.error)):resolve(event.data);};worker.postMessage({type:"V2_DEBUG_CACHE",enabled},[channel.port2]);});
}
export function telemetryPanel(){
  const pre=el("pre"),logs=el("ol",{class:"v2-log"}),section=el("section",{class:"v2-card"},el("h2",{},"Developer telemetry"),pre);
  const refresh=()=>{pre.textContent=JSON.stringify(footprint(),null,2);};refresh();
  const tools=el("div",{class:"v2-row"});
  tools.append(action(el("button",{type:"button"},"Measure host static assets"),async()=>{pre.textContent=JSON.stringify(await api("/admin/debug/footprint"),null,2);}));
  for(const[label,fn]of [["Refresh footprint",async()=>refresh()],["Disable v2 cache",async()=>{await cacheMode(false);message("v2 cache disabled for this browser.");}],["Enable v2 cache",async()=>{await cacheMode(true);message("v2 cache enabled.");}],["Synchronise this account",async()=>message(JSON.stringify(await flushOutbox()))]])tools.append(action(el("button",{type:"button"},label),fn));
  section.append(tools,el("h3",{},"Accepted webhook payload fields — live, redacted"),logs);
  let cursor=0,busy=false;
  async function poll(){if(busy||!section.isConnected||document.hidden)return;busy=true;try{const data=await api(`/admin/debug/logs?after=${cursor}`);for(const row of data.logs){cursor=row.id;logs.append(el("li",{},`${new Date(row.at).toLocaleTimeString()} · HTTP ${row.upstream_status} · ${JSON.stringify(row.payload)}`));while(logs.children.length>100)logs.firstChild.remove();}}catch(error){message(error.message);}finally{busy=false;}}
  const timer=setInterval(poll,2500);setTimeout(poll,0);
  return {element:section,dispose:()=>clearInterval(timer)};
}
