import {brotliDecompressSync,brotliCompressSync,gunzipSync,gzipSync} from "node:zlib";
import {Readable} from "node:stream";
import {randomUUID} from "node:crypto";
const CSS='<link rel="stylesheet" href="/v2/assets/ui.css?v=2.1.0">';
export const ROOT_WORKER_GUARD=`/* Simrah v2 structural guard: leave v1 caching/push logic intact. */
self.addEventListener("fetch",function(event){
  var url=new URL(event.request.url);
  if(url.origin!==self.location.origin)return;
  var staticV2=event.request.method==="GET" && (/^\\/v2\\/(?:assets|shared)\\/[^?]+\\.(?:mjs|js|css)$/.test(url.pathname)||url.pathname==="/js/v2/bootstrap.mjs"||url.pathname.indexOf("/vendor/business/")===0);
  if(staticV2){
    event.stopImmediatePropagation();
    event.respondWith((async function(){
      var cache=await caches.open("simrah-v2-bridge-2.1.0");
      try{var response=await fetch(event.request);if(response.ok)await cache.put(url.pathname,response.clone());return response;}
      catch(error){var saved=await cache.match(url.pathname);if(saved)return saved;var names=await caches.keys();for(var i=0;i<names.length;i++){if(names[i].indexOf("simrah-v2-")===0){saved=await(await caches.open(names[i])).match(url.pathname);if(saved)return saved;}}throw error;}
    })());return;
  }
  if(/^\\/api\\/v2(?:\\/|$)/.test(url.pathname)||/^\\/v2(?:\\/|$)/.test(url.pathname))event.stopImmediatePropagation();
});\n`;
/** Intercept simple end()-based host responses; preserve compression and headers. */
export function decorateHostResponse(res,{worker=false,html=false}={}){
  const writeHead=res.writeHead,end=res.end;let head,status=res.statusCode,ended=false;
  res.writeHead=function(code,a,b){status=code;head=typeof a==="string"?b:a;return res;};
  res.end=function(chunk,encoding,callback){
    if(ended)return res;ended=true;
    let payload=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk||"",typeof encoding==="string"?encoding:undefined);
    const headers={...res.getHeaders(),...(head||{})};
    const key=name=>Object.keys(headers).find(x=>x.toLowerCase()===name.toLowerCase());
    const contentType=String(headers[key("content-type")]||""),contentEncoding=headers[key("content-encoding")];
    try{
      if(status===200&&((worker&&/javascript/.test(contentType))||(html&&/text\/html/.test(contentType)))){
        let bytes=contentEncoding==="br"?brotliDecompressSync(payload):contentEncoding==="gzip"?gunzipSync(payload):payload;
        let source=bytes.toString("utf8");
        if(worker)source=ROOT_WORKER_GUARD+source;
        else if(!source.includes("/v2/assets/ui.css"))source=source.replace(/<\/head\s*>/i,`${CSS}\n</head>`);
        bytes=Buffer.from(source);payload=contentEncoding==="br"?brotliCompressSync(bytes):contentEncoding==="gzip"?gzipSync(bytes):bytes;
        const length=key("content-length");if(length)delete headers[length];headers["Content-Length"]=payload.length;
        const etag=key("etag");if(etag)delete headers[etag];
      }
    }catch{/* Return the unchanged v1 payload if a host response cannot be decorated. */}
    res.writeHead=writeHead;res.end=end;writeHead.call(res,status,headers);
    return end.call(res,payload,typeof encoding==="function"?encoding:callback);
  };
}
function safeEvent(event){const d=event?.data||{};return{event:typeof event?.event==="string"?event.event.slice(0,80):"unknown",reference:typeof d.reference==="string"?d.reference.slice(0,100):undefined,amountKobo:Number.isSafeInteger(d.amount)?d.amount:undefined,currency:d.currency==="NGN"?"NGN":undefined,status:typeof d.status==="string"?d.status.slice(0,40):undefined,namespace:d.metadata?.namespace==="simrah.v2"?"simrah.v2":undefined};}
/** Call the EXISTING verifier/handler with unchanged bytes and signature. */
export async function observeInProcess(req,res,legacy,store){
  const chunks=[];let size=0;
  for await(const c of req){size+=c.length;if(size>1048576){res.writeHead(413);res.end();return;}chunks.push(c);}
  const raw=Buffer.concat(chunks),replay=Readable.from([raw]);
  for(const key of["method","url","headers","socket","httpVersion","httpVersionMajor","httpVersionMinor"])replay[key]=req[key];
  replay.connection=req.socket;
  const originalHead=res.writeHead,originalEnd=res.end;let code=200,headers,ended=false;
  res.writeHead=function(status,a,b){code=status;headers=typeof a==="string"?b:a;return res;};
  res.end=function(body,encoding,callback){
    if(ended)return res;ended=true;
    try{
      const accepted=code>=200&&code<300;
      let event=null;if(accepted)event=JSON.parse(raw.toString("utf8"));
      store.tx(()=>{
        store.run("INSERT INTO v2_webhook_logs(request_id,accepted,upstream_status,payload,at) VALUES(?,?,?,?,?)",randomUUID(),accepted?1:0,code,JSON.stringify(accepted?safeEvent(event):{event:"rejected",bytes:raw.length}),Date.now());
        const reference=event?.data?.reference||event?.data?.transaction?.reference;
        const order=accepted&&typeof reference==="string"&&store.get("SELECT id FROM v2_orders WHERE reference=?",reference);
        const revoke=["refund.processed","charge.dispute.create"].includes(event?.event);
        if(order&&(event.event==="charge.success"||revoke))store.run("INSERT INTO v2_webhook_jobs(reference,next_at,state,created_at,revoke_requested) VALUES(?,?,'pending',?,?) ON CONFLICT(reference) DO UPDATE SET state='pending',next_at=excluded.next_at,revoke_requested=MAX(revoke_requested,excluded.revoke_requested)",reference,Date.now(),Date.now(),revoke?1:0);
      });
    }catch{
      // The provider retries; v1 already has its own per-reference idempotency.
      code=503;body=Buffer.from('{"error":"Retry webhook delivery"}');headers={"Content-Type":"application/json","Cache-Control":"no-store","Content-Length":body.length};
    }
    res.writeHead=originalHead;res.end=originalEnd;originalHead.call(res,code,{...res.getHeaders(),...(headers||{})});return originalEnd.call(res,body,typeof encoding==="function"?encoding:callback);
  };
  return legacy(replay,res);
}
