import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {createServer} from "node:http";
import {once} from "node:events";
import {gzipSync} from "node:zlib";
import {ROOT_WORKER_GUARD,decorateHostResponse} from "../../src/v2/response-layer.mjs";
test("worker guard leaves private v2 APIs network-only while preserving existing route dispatch",async()=>{
  let guard,legacy=0;
  const cache=new Map();
  const context={URL,Response,self:{location:{origin:"https://study.example.test"},addEventListener:(_,fn)=>guard=fn},caches:{open:async()=>({put:async(k,v)=>cache.set(k,v),match:async k=>cache.get(k)}),keys:async()=>[]},fetch:async()=>new Response("static module")};
  vm.runInNewContext(ROOT_WORKER_GUARD,context);
  function dispatch(path){let stopped=false,response;const event={request:{url:`https://study.example.test${path}`,method:"GET"},stopImmediatePropagation(){stopped=true;},respondWith(value){response=value;}};guard(event);if(!stopped)legacy++;return{stopped,response};}
  assert.equal(dispatch("/api/v2/session").stopped,true);assert.equal(dispatch("/api/v2/admin/products").response,undefined);assert.equal(legacy,0);
  dispatch("/api/packs");assert.equal(legacy,1);
  const asset=dispatch("/js/v2/bootstrap.mjs?v=2.0.0");assert.equal(asset.stopped,true);assert.equal(await(await asset.response).text(),"static module");
});
test("compressed HTML overlay preserves headers and injects only external resources",async t=>{
  const server=createServer((req,res)=>{decorateHostResponse(res,{html:true});const body=gzipSync(Buffer.from('<html><head><title>Existing</title></head><body>Existing body</body></html>'));res.writeHead(200,{"Content-Type":"text/html","Content-Encoding":"gzip","Content-Length":body.length,"Content-Security-Policy":"script-src 'self'"});res.end(body);});
  server.listen(0,"127.0.0.1");await once(server,"listening");t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
  const response=await fetch(`http://127.0.0.1:${server.address().port}`),html=await response.text();
  assert.ok(html.includes("Existing body"));assert.ok(!html.includes("/js/v2/bootstrap.mjs"));assert.ok(html.includes("/v2/assets/ui.css"));assert.equal(response.headers.get("Content-Security-Policy"),"script-src 'self'");assert.equal(response.headers.get("Content-Encoding"),"gzip");
});
