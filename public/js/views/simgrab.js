import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon } from "../ui.js";
const safeUrl = value => {
  const u = new URL(String(value || "").trim());
  if (!["http:","https:"].includes(u.protocol) || u.username || u.password) throw new Error("Use an HTTP(S) URL without embedded credentials.");
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g,"");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host === "::1" || host === "::" || /^(fc|fd|fe[89ab])/i.test(host)) throw new Error("Local and private-network targets are not available in this browser research tool.");
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (m) { const [a,b,c,d]=m.slice(1).map(Number); if ([a,b,c,d].some(n=>n>255) || a===0 || a===10 || a===127 || a>=224 || (a===169&&b===254) || (a===172&&b>=16&&b<=31) || (a===192&&b===168) || (a===100&&b>=64&&b<=127)) throw new Error("Local and private-network targets are blocked."); }
  return u;
};
const fmt = n => n == null || !Number.isFinite(Number(n)) ? "Unknown" : Number(n)<1024 ? Number(n)+" B" : Number(n)<1048576 ? (Number(n)/1024).toFixed(1)+" KB" : Number(n)<1073741824 ? (Number(n)/1048576).toFixed(1)+" MB" : (Number(n)/1073741824).toFixed(2)+" GB";
const filename = (u, disposition) => { const m=/filename\*?=(?:UTF-8''|["']?)([^;"']+)/i.exec(disposition||""); if(m)try{return decodeURIComponent(m[1].trim())}catch{}; return decodeURIComponent(u.pathname.split("/").pop()||"download").replace(/[^\w.() -]/g,"_") || "download.bin"; };
const el = (tag, props={}, ...children) => h(tag, props, ...children);

export async function simgrabResearch({main,setTitle}) {
  setTitle("SIMGRAB Research");
  let access;
  try { access = await api.get("/api/simgrab/access"); }
  catch { main.replaceChildren(el("section",{class:"card"},el("h2",null,"Authorised researchers only"),el("p",{class:"muted"},"SIMGRAB access is verified by the Learn with Simrah server. This account is not authorised for the research environment."))); return; }

  const url=el("input",{class:"input",type:"url",placeholder:"https://example.org/resource",spellcheck:"false"});
  const method=el("select",{class:"input"},el("option",{value:"GET"},"GET"),el("option",{value:"HEAD"},"HEAD"));
  const mode=el("select",{class:"input"},el("option",{value:"browser"},"Browser direct (CORS)"),el("option",{value:"gateway",disabled:!access.gateway},access.gateway?"Research gateway (server-side)":"Research gateway (switched off by the administrator)"));
  const headers=el("textarea",{class:"input",rows:"4",placeholder:'Optional request headers as JSON, e.g. {"Accept":"*/*"}'});
  const timeout=el("input",{class:"input",type:"number",min:"3",max:"120",value:"20"});
  const probeOut=el("div",{class:"stack","aria-live":"polite"});
  const manifestOut=el("div",{class:"stack"});
  const jobsOut=el("div",{class:"stack"});
  const queue=[];
  let running=0, jobSeq=0;
  const maxConcurrent=2;
  const button=(label,fn,cls="btn")=>{const b=el("button",{type:"button",class:cls},label);b.addEventListener("click",fn);return b};
  const row=(k,v)=>el("div",{class:"row between",style:{gap:"12px",padding:"7px 0",borderBottom:"1px solid var(--border)"}},el("span",{class:"muted small"},k),el("strong",{class:"small",style:{textAlign:"right",overflowWrap:"anywhere"}},String(v??"Not exposed")));
  const parseHeaders=()=>{let obj={}; if(headers.value.trim()){obj=JSON.parse(headers.value);if(!obj||Array.isArray(obj)||typeof obj!=="object")throw new Error("Headers must be a JSON object.");} for(const [k,v] of Object.entries(obj))if(/[\r\n]/.test(k+String(v)))throw new Error("Header names and values cannot contain line breaks."); return obj;};
  const req=async(u,opts={})=>{const {noTimeout,...fetchOpts}=opts,controller=fetchOpts.signal?null:new AbortController(),signal=fetchOpts.signal||controller.signal,t=noTimeout?null:setTimeout(()=>controller?.abort(),Math.max(3,Math.min(120,Number(timeout.value)||20))*1000);try{if(mode.value==="gateway")return await fetch("/api/simgrab/retrieve",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({url:u,method:fetchOpts.method||"GET",headers:fetchOpts.headers||{},timeoutMs:(noTimeout?600:Math.max(3,Math.min(120,Number(timeout.value)||20)))*1000}),signal,cache:"no-store"});return await fetch(u,{...fetchOpts,signal,credentials:"omit",mode:"cors",redirect:"follow",cache:"no-store"})}finally{if(t)clearTimeout(t)}};

  const probe=button("Inspect HTTP",async()=>{
    probe.disabled=true;probeOut.replaceChildren(el("p",{class:"muted"},"Inspecting…"));
    try{const u=safeUrl(url.value),hs=parseHeaders(),start=performance.now();let head=null,range=null,he="",re="";
      try{head=await req(u.href,{method:"HEAD",headers:hs})}catch(e){he=e.name==="AbortError"?"Timed out":"Browser CORS/network blocked response";}
      try{range=await req(u.href,{method:"GET",headers:{...hs,Range:"bytes=0-0"}})}catch(e){re=e.name==="AbortError"?"Timed out":"Browser CORS/network blocked response";}
      const r=range||head, data=[["Elapsed",((performance.now()-start)/1000).toFixed(2)+" s"],["HEAD",head?head.status+" "+head.statusText:he],["Range GET",range?range.status+" "+range.statusText:re],["Final URL",r?.headers.get("x-simgrab-final-url")||r?.url||u.href],["Content-Type",r?.headers.get("content-type")],["Content-Length",r?.headers.get("content-length")],["Accept-Ranges",r?.headers.get("accept-ranges")],["Content-Range",r?.headers.get("content-range")],["ETag",r?.headers.get("etag")],["Last-Modified",r?.headers.get("last-modified")],["Server",r?.headers.get("server")],["Range result",range?.status===206?"Byte ranges supported":range?.status===200?"Full response returned; range not honoured or not exposed":"Inconclusive"]];
      probeOut.replaceChildren(el("section",{class:"card flat"},el("h3",null,"HTTP inspection"),...data.map(([k,v])=>row(k,v))));
      if(range?.body)await range.body.cancel().catch(()=>{});
    }catch(e){probeOut.replaceChildren(el("p",{class:"form-error"},e.message||"Inspection failed."))}finally{probe.disabled=false;}
  });

  const inspectManifest=button("Analyse manifest",async()=>{
    manifestOut.replaceChildren(el("p",{class:"muted"},"Fetching accessible manifest…"));
    try{const u=safeUrl(url.value),r=await req(u.href,{headers:parseHeaders()});if(!r.ok)throw new Error("Manifest request returned HTTP "+r.status);const body=await r.text();if(body.length>4_000_000)throw new Error("Manifest exceeds the 4 MB analysis limit.");let lines=[];
      if(body.trimStart().startsWith("#EXTM3U")){const ls=body.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);lines.push(["Format","HLS"]);lines.push(["Lines",ls.length]);lines.push(["Live playlist",ls.includes("#EXT-X-ENDLIST")?"No":"Possibly live"]);lines.push(["Encryption",ls.some(x=>x.startsWith("#EXT-X-KEY")&&!/METHOD=NONE/.test(x))?"Encryption tag present (not decrypted)":"No encryption key tag detected"]);const refs=[];for(let i=0;i<ls.length;i++){if(ls[i].startsWith("#EXT-X-STREAM-INF")){const next=ls.slice(i+1).find(x=>!x.startsWith("#"));if(next)refs.push({kind:"Variant",url:new URL(next,u).href,meta:ls[i]});}else if(!ls[i].startsWith("#"))refs.push({kind:"Segment/resource",url:new URL(ls[i],u).href,meta:""});}lines.push(["Resources found",refs.length]);manifestOut.replaceChildren(el("section",{class:"card flat"},...lines.map(([k,v])=>row(k,v)),el("h4",null,"Manifest resources"),...refs.slice(0,150).map(x=>row(x.kind,x.url)),refs.length>150?el("p",{class:"muted small"},"Showing first 150 resources."):null));return;
      }else if(/<MPD[\s>]/i.test(body)){const doc=new DOMParser().parseFromString(body,"application/xml");if(doc.querySelector("parsererror"))throw new Error("Invalid DASH XML.");const mpd=doc.documentElement;const encrypted=!!doc.querySelector("ContentProtection");const bases=[...doc.querySelectorAll("BaseURL")].map(x=>x.textContent.trim()).filter(Boolean);const urls=[...doc.querySelectorAll("SegmentURL")].map(x=>x.getAttribute("media")).filter(Boolean);lines=[["Format","MPEG-DASH"],["Type",mpd.getAttribute("type")||"static"],["Duration",mpd.getAttribute("mediaPresentationDuration")||"Not declared"],["Representations",doc.querySelectorAll("Representation").length],["Segment references",urls.length],["Base URLs",bases.length],["Content protection",encrypted?"Present; protected content is not decrypted":"No ContentProtection element detected"]];manifestOut.replaceChildren(el("section",{class:"card flat"},...lines.map(([k,v])=>row(k,v)),...bases.map(x=>row("BaseURL",new URL(x,u).href)),...urls.slice(0,150).map(x=>row("Segment",new URL(x,u).href))));return;
      }else throw new Error("Not recognised as an HLS or DASH manifest.");
    }catch(e){manifestOut.replaceChildren(el("p",{class:"form-error"},e.message||"Manifest analysis failed."))}
  });

  const renderJobs=()=>jobsOut.replaceChildren(...queue.map(j=>el("section",{class:"card flat"},
    el("div",{class:"row between wrap"},el("strong",null,j.name),el("span",{class:"chip-xp"},j.status)),
    el("p",{class:"muted small",style:{overflowWrap:"anywhere"}},j.url),
    el("progress",{max:100,value:j.total?Math.min(100,j.loaded/j.total*100):0,style:{width:"100%"} }),
    el("div",{class:"row between"},el("span",{class:"small"},fmt(j.loaded)+(j.total?" / "+fmt(j.total):"")),el("span",{class:"small"},j.started&&j.loaded?fmt(j.loaded/Math.max(.1,(Date.now()-j.started)/1000))+"/s":"")),
    el("div",{class:"row wrap"},j.status==="running"?button("Pause",()=>{j.pauseRequested=true;j.controller?.abort();}):null,j.status==="running"?button("Cancel",()=>{j.cancelRequested=true;j.controller?.abort();},"btn secondary"):null,j.status==="paused"?button("Resume",()=>{j.pauseRequested=false;j.status="queued";pump();renderJobs();}):null,["failed","cancelled"].includes(j.status)?button("Retry",()=>{j.loaded=0;j.status="queued";j.error="";pump();renderJobs();}):null,["queued","paused","failed"].includes(j.status)?button("Remove",()=>{const i=queue.indexOf(j);if(i>=0)queue.splice(i,1);renderJobs();},"btn secondary"):null,j.error?el("p",{class:"form-error small"},j.error):null)
  )));
  const runJob=async j=>{
    j.status="running";j.started=Date.now();j.controller=new AbortController();renderJobs();
    try{
      if(!j.handle)throw new Error("No destination file was selected. Add the download again and choose a save location.");
      const writable=j.writable||(await j.handle.createWritable({keepExistingData:j.loaded>0}));
      j.writable=writable;
      if(j.loaded)await writable.seek(j.loaded);
      const hs={...j.headers};if(j.loaded){hs.Range="bytes="+j.loaded+"-";if(j.etag)hs["If-Range"]=j.etag;else if(j.lastModified)hs["If-Range"]=j.lastModified;}
      const response=await req(j.url,{method:"GET",headers:hs,signal:j.controller.signal,noTimeout:true});
      if(j.loaded&&response.status!==206){await writable.abort();j.writable=null;j.loaded=0;throw new Error("Server did not honour resume (HTTP "+response.status+"). Retry from the beginning.");}
      if(j.loaded){const m=/^bytes (\d+)-(\d+)\/(\d+|\*)$/i.exec(response.headers.get("content-range")||"");const length=Number(response.headers.get("content-length"));if(!m||Number(m[1])!==j.loaded||Number(m[2])<j.loaded||(m[3]!=="*"&&Number(m[3])<=Number(m[2]))||(Number.isFinite(length)&&length>0&&Number(m[2])-Number(m[1])+1!==length)){await writable.abort();j.writable=null;j.loaded=0;throw new Error("The resumed Content-Range or response length is inconsistent. Restart required.");}}
      if(!response.ok)throw new Error("Download returned HTTP "+response.status);
      const etag=response.headers.get("etag"),lm=response.headers.get("last-modified"),strongEtag=etag&&!/^W\//i.test(etag)?etag:null;if(j.loaded&&j.etag&&strongEtag&&strongEtag!==j.etag){await writable.abort();j.writable=null;j.loaded=0;throw new Error("Resource ETag changed; restart the download.");}if(j.loaded&&!j.etag&&j.lastModified&&lm&&lm!==j.lastModified){await writable.abort();j.writable=null;j.loaded=0;throw new Error("Resource Last-Modified validator changed; restart the download.");}
      if(j.loaded&&response.headers.get("content-encoding")&&response.headers.get("content-encoding").toLowerCase()!=="identity"){await writable.abort();j.writable=null;j.loaded=0;throw new Error("Encoded response prevents safe byte-offset resume. Restart from the beginning.");}
      j.etag=strongEtag||j.etag;j.lastModified=lm||j.lastModified;
      const cr=response.headers.get("content-range"),cl=Number(response.headers.get("content-length"));j.total=cr?Number(cr.split("/").pop()):j.loaded+(Number.isFinite(cl)?cl:0);j.name=j.name||filename(new URL(response.url||j.url),response.headers.get("content-disposition"));
      const reader=response.body.getReader();
      while(true){const {done,value}=await reader.read();if(done)break;await writable.write(value);j.loaded+=value.byteLength;renderJobs();}
      await writable.close();j.writable=null;j.status="completed";j.error="";
    }catch(e){if(j.cancelRequested){try{await j.writable?.abort();}catch{}j.writable=null;j.status="cancelled";j.error="Cancelled by researcher.";}else if(j.pauseRequested||e.name==="AbortError"){j.status="paused";j.error="Paused. Resume is available if the server supports stable byte ranges.";}else{try{await j.writable?.abort();}catch{}j.writable=null;j.status="failed";j.error=e.message||"Download failed.";}}
    finally{j.controller=null;running--;renderJobs();pump();}
  };
  const pump=()=>{while(running<maxConcurrent){const j=queue.find(x=>x.status==="queued");if(!j)break;running++;runJob(j);}};
  const addDownload=async()=>{
    try{const u=safeUrl(url.value),hs=parseHeaders();if(!window.showSaveFilePicker)throw new Error("This browser does not support direct-to-disk saving. Use Chrome or Edge on HTTPS for large-file streaming.");const handle=await window.showSaveFilePicker({suggestedName:decodeURIComponent(u.pathname.split("/").pop()||"download.bin")});const j={id:++jobSeq,url:u.href,headers:hs,name:decodeURIComponent(u.pathname.split("/").pop()||"download.bin"),status:"queued",loaded:0,total:0,started:0,controller:null,handle,etag:null,lastModified:null,pauseRequested:false,cancelRequested:false,error:""};queue.push(j);renderJobs();pump();}
    catch(e){jobsOut.replaceChildren(el("p",{class:"form-error"},e.message))}
  };

  main.replaceChildren(
    el("section",{class:"card"},el("div",{class:"row between wrap"},el("div",null,el("h2",null,"SIMGRAB Research Laboratory"),el("p",{class:"muted small"},"Protocol inspection · streaming downloads · manifest analysis")),el("span",{class:"chip-xp"},icon("microscope")," Research access")),
      el("label",{class:"field"},el("span",null,"Resource URL"),url),
      el("div",{class:"grid",style:{gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:"10px"}},el("label",{class:"field"},el("span",null,"Retrieval mode"),mode),el("label",{class:"field"},el("span",null,"Probe method"),method),el("label",{class:"field"},el("span",null,"Request timeout (seconds)"),timeout)),
      el("label",{class:"field"},el("span",null,"Optional request headers (JSON)"),headers),
      el("div",{class:"row wrap"},probe,button("Analyse HLS/DASH manifest",inspectManifest),button("Queue download",addDownload)),
      el("p",{class:"muted small"},"Browser mode follows target CORS rules. Research gateway mode retrieves public HTTP(S) resources through a researcher-authenticated, rate-limited server gateway. Login credentials and cookies are never forwarded. Protected content is not decrypted or bypassed.")),
    el("section",{class:"card"},el("h3",null,"HTTP protocol findings"),probeOut),
    el("section",{class:"card"},el("h3",null,"Media manifest analysis"),manifestOut),
    el("section",{class:"card"},el("div",{class:"row between"},el("h3",null,"Download queue"),el("span",{class:"muted small"},"Up to 2 concurrent transfers")),jobsOut)
  );
}
