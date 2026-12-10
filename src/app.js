// v2 structural facade. The original v1 request handler/startup is preserved
// byte-for-byte in the adjacent versioned module; its business logic is reused.
import {start as startV1, handle as legacyHandle} from "./app.v1.99.14.js";
export * from "./app.v1.99.14.js";
export function start(...args){
  const server=startV1(...args);
  // Wrap Simrah's known v1 route handler, preserving any host telemetry or
  // instrumentation listeners installed alongside it.
  const original=server.listeners("request").filter(listener=>listener===legacyHandle||listener.listener===legacyHandle);
  if(original.length!==1){console.error("[v2] Could not identify the v1 request handler; v1 retained.");return server;}
  let runtime=null;
  const loading=import("./v2/in-app.mjs").then(m=>m.createInAppLayer()).then(layer=>runtime=layer).catch(error=>{console.error("[v2] Extension unavailable:",error.message);return null;});
  const legacy=original[0];server.removeListener("request",legacy);
  server.on("request",(req,res)=>{
    loading.then(layer=>{
      if(layer)return layer.dispatch(req,res,(a,b)=>legacy.call(server,a,b));
      if(/^\/(?:api\/v2(?:\/|$)|v2(?:\/|$))/.test(req.url||"")){res.writeHead(503,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end('{"error":"The v2 layer could not start. Existing Simrah remains available."}');return;}
      return legacy.call(server,req,res);
    }).catch(()=>{if(!res.headersSent){res.writeHead(500,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end('{"error":"The request could not be completed."}');}else res.destroy();});
  });
  server.once("close",()=>{loading.then(()=>runtime?.close()).catch(()=>{});});
  return server;
}
