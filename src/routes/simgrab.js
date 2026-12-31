// SIMGRAB researcher-only access and bounded public-resource retrieval gateway.
// This is deliberately not an open proxy: authenticated researchers/admins, public IPs, standard ports,
// a strict request-header allowlist and per-user transfer/concurrency quotas are enforced server-side.
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { HttpError, readJson, securityHeaders } from "../http.js";
import { db, parse } from "../db.js";
import { getSetting, putSetting } from "../settings.js";
import { featureOn } from "../control.js";
import { researchSettings } from "./researchAdmin.js";

// One list per family: in a shared list the IPv4-mapped rule below also matches every plain IPv4 address.
const blocked4 = new BlockList(), blocked = new BlockList();
for (const [network,bits] of [["0.0.0.0",8],["10.0.0.0",8],["100.64.0.0",10],["127.0.0.0",8],["169.254.0.0",16],["172.16.0.0",12],["192.0.0.0",24],["192.0.2.0",24],["192.88.99.0",24],["192.168.0.0",16],["198.18.0.0",15],["198.51.100.0",24],["203.0.113.0",24],["224.0.0.0",4],["240.0.0.0",4]]) blocked4.addSubnet(network,bits,"ipv4");
for (const [network,bits] of [["::",96],["64:ff9b:1::",48],["::ffff:0:0",96],["64:ff9b::",96],["100::",64],["2001::",23],["2001:db8::",32],["2002::",16],["3fff::",20],["fc00::",7],["fe80::",10],["ff00::",8]]) blocked.addSubnet(network,bits,"ipv6");
const active=new Map(), usage=new Map();
const ALLOWED_HEADERS=new Set(["accept","accept-language","accept-encoding","range","if-range","if-none-match","if-modified-since","cache-control","pragma","user-agent"]);
const RESPONSE_HEADERS=["accept-ranges","cache-control","content-disposition","content-encoding","content-length","content-range","content-type","date","etag","expires","last-modified","server","vary"];
const USER_DAY_BYTES=2*1024*1024*1024, TRANSFER_MAX=1024*1024*1024;
const dayKey=()=>new Date().toISOString().slice(0,10);
try{db.run("CREATE TABLE IF NOT EXISTS simgrab_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, target_host TEXT NOT NULL, method TEXT NOT NULL, status INTEGER NOT NULL DEFAULT 0, bytes INTEGER NOT NULL DEFAULT 0, elapsed_ms INTEGER NOT NULL DEFAULT 0, outcome TEXT NOT NULL, created_at TEXT NOT NULL)");}catch(error){console.error("[SIMGRAB] audit table unavailable:",error.message);}
function researcher(ctx){const user=ctx.user;if(!user)throw new HttpError(401,"Please sign in.");if(!researchSettings().on&&user.role!=="admin")throw new HttpError(403,"Academic research is switched off.");if(user.role!=="admin"){const profile=parse(user.profile||"{}",{});if(profile?.role!=="researcher")throw new HttpError(403,"SIMGRAB is available to authorised academic researchers.");if(!featureOn("research",user))throw new HttpError(403,"Academic research is not enabled for this account.");}return user;}
// The gateway makes this server fetch addresses that people type. Researcher is a role people choose for themselves,
// so for everyone but administrators it stays off until an administrator switches it on.
const gatewayFor=(user)=>user.role==="admin"||getSetting("simgrabGateway",false)===true;
export function isBlocked(address,family){try{return family===4?blocked4.check(address,"ipv4"):blocked.check(address,"ipv6");}catch{return true;}}
async function pinPublicAddress(host){const clean=host.replace(/^\[|\]$/g,"").replace(/%.*$/,"");const family=isIP(clean);if(family){if(isBlocked(clean,family))throw new HttpError(403,"Private, reserved and non-public network destinations are blocked.");return {address:clean,family};}let rows;try{rows=await Promise.race([lookup(clean,{all:true,verbatim:true}),new Promise((_,reject)=>setTimeout(()=>reject(new Error("DNS timeout")),5000))]);}catch{throw new HttpError(502,"Could not safely resolve the target host.");}if(!rows?.length||rows.some(x=>isBlocked(x.address,x.family)))throw new HttpError(403,"The target resolves to a private, reserved or non-public address.");return rows[0];}
export function targetUrl(value){let u;try{u=new URL(String(value||""));}catch{throw new HttpError(400,"Enter a valid HTTP or HTTPS URL.");}if(!["http:","https:"].includes(u.protocol)||u.username||u.password)throw new HttpError(400,"Only HTTP(S) URLs without embedded credentials are supported.");if(u.port&&!((u.protocol==="http:"&&u.port==="80")||(u.protocol==="https:"&&u.port==="443")))throw new HttpError(403,"Only standard HTTP and HTTPS ports are allowed.");if(!u.hostname||u.hostname==="localhost"||u.hostname.endsWith(".localhost")||u.hostname.endsWith(".local")||u.hostname.endsWith(".internal"))throw new HttpError(403,"Local network targets are blocked.");u.hash="";return u;}
export function cleanHeaders(input){if(!input||typeof input!=="object"||Array.isArray(input))throw new HttpError(400,"Request headers must be a JSON object.");const out={};for(const [raw,value] of Object.entries(input)){const key=raw.toLowerCase();if(!ALLOWED_HEADERS.has(key))throw new HttpError(400,"The "+raw+" header is not allowed by the research gateway.");if(typeof value!=="string"||value.length>2048||/[\r\n]/.test(value))throw new HttpError(400,"Request header values must be short strings without line breaks.");out[raw]=value;}return out;}
function remoteOnce(u,method,headers,pin,timeoutMs){return new Promise((resolve,reject)=>{const lib=u.protocol==="https:"?httpsRequest:httpRequest;const hostname=u.hostname.replace(/^\[|\]$/g,"");const opts={protocol:u.protocol,hostname,port:u.port||undefined,path:u.pathname+u.search,method,headers,agent:false,lookup(_host,options,cb){if(options?.all)cb(null,[pin]);else cb(null,pin.address,pin.family);}};if(u.protocol==="https:"&&!isIP(hostname))opts.servername=hostname;const req=lib(opts,res=>resolve({req,res}));req.setTimeout(timeoutMs,()=>req.destroy(new Error("Target response timed out.")));req.once("error",reject);req.end();});}
async function remoteFetch(initial,method,headers,timeoutMs){let u=initial;for(let hop=0;hop<=5;hop++){const pin=await pinPublicAddress(u.hostname);const pair=await remoteOnce(u,method,headers,pin,timeoutMs);const res=pair.res;if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location){const next=targetUrl(new URL(res.headers.location,u).href);res.resume();if(u.protocol==="https:"&&next.protocol!=="https:"){pair.req.destroy();throw new HttpError(403,"HTTPS-to-HTTP redirect downgrade is blocked.");}u=next;continue;}return {req:pair.req,res,url:u};}throw new HttpError(502,"The target exceeded the five-redirect research limit.");}
function takeSlot(id){const n=active.get(id)||0;if(n>=2)throw new HttpError(429,"This researcher already has two gateway transfers running.");if([...active.values()].reduce((a,b)=>a+b,0)>=20)throw new HttpError(503,"The research gateway is busy. Try again shortly.");const minute=Math.floor(Date.now()/60000),old=usage.get(id),u=old?.day===dayKey()?old:{day:dayKey(),bytes:0,minute,requests:0};if(u.minute!==minute){u.minute=minute;u.requests=0;}if(u.requests>=30)throw new HttpError(429,"Research gateway request rate limit reached. Try again in a minute.");if(u.bytes>=USER_DAY_BYTES)throw new HttpError(429,"The daily research gateway transfer allowance has been reached.");u.requests++;usage.set(id,u);active.set(id,n+1);return u;}
export function registerSimgrab(router,{requireAdmin}={}){
  router.get("/api/simgrab/access",(ctx)=>{const user=researcher(ctx);return {allowed:true,environment:"research",engine:"browser-and-gateway",gateway:gatewayFor(user),limits:{concurrent:2,perMinute:30,perTransferBytes:TRANSFER_MAX,perDayBytes:USER_DAY_BYTES}};});
  if(requireAdmin)router.get("/api/admin/research/simgrab-audit",(ctx)=>{requireAdmin(ctx);return {events:db.all("SELECT u.name,u.email,a.target_host,a.method,a.status,a.bytes,a.elapsed_ms,a.outcome,a.created_at FROM simgrab_audit a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 100"),gatewayOn:getSetting("simgrabGateway",false)===true};});
  if(requireAdmin)router.put("/api/admin/research/simgrab-gateway",async(ctx)=>{requireAdmin(ctx);const b=await readJson(ctx.req,1000);putSetting("simgrabGateway",b.on===true);return {gatewayOn:b.on===true};});
  router.post("/api/simgrab/retrieve",async(ctx)=>{
    const user=researcher(ctx);if(!gatewayFor(user))throw new HttpError(403,"The research gateway is switched off. Use Browser direct, or ask an administrator to switch it on.");
    const daily=takeSlot(user.id),started=Date.now();
    let upstream=null,totalTimer=null,targetHost="unknown",method="GET",status=0,bytes=0,outcome="error";
    try{
      const body=await readJson(ctx.req,16*1024),target=targetUrl(body.url);
      targetHost=target.hostname;method=String(body.method||"GET").toUpperCase();
      if(!["GET","HEAD"].includes(method))throw new HttpError(405,"The research gateway supports GET and HEAD only.");
      const headers=cleanHeaders(body.headers||{});
      const maxBytes=Math.max(1,Math.min(TRANSFER_MAX,Number(body.maxBytes)||512*1024*1024,USER_DAY_BYTES-daily.bytes));
      const timeoutMs=Math.max(3000,Math.min(600000,Number(body.timeoutMs)||120000));
      upstream=await remoteFetch(target,method,headers,timeoutMs);
      totalTimer=setTimeout(()=>upstream?.req?.destroy(new Error("SIMGRAB transfer time limit reached.")),timeoutMs);
      const remote=upstream.res,declared=Number(remote.headers["content-length"]||0);status=Number(remote.statusCode)||502;
      if(declared>maxBytes){remote.destroy();throw new HttpError(413,"The target resource exceeds this experiment transfer limit.");}
      const out={};for(const key of RESPONSE_HEADERS){const value=remote.headers[key];if(value!==undefined)out[key]=value;}
      out["Cache-Control"]="no-store";out["X-Simgrab-Gateway"]="1";out["X-Simgrab-Final-URL"]=upstream.url.href;
      // whatever the other site sends is a file to save, never a page of ours
      if(!/^attachment/i.test(out["content-disposition"]||""))out["content-disposition"]="attachment";
      ctx.res.writeHead(status,{...securityHeaders(ctx.req),...out,"Content-Security-Policy":"default-src 'none'; sandbox"});
      if(method==="HEAD"||[204,304].includes(status)){remote.resume();ctx.res.end();outcome=status<400?"completed":"http_error";return;}
      const meter=new Transform({transform(chunk,_enc,cb){bytes+=chunk.length;daily.bytes+=chunk.length;if(bytes>maxBytes||daily.bytes>USER_DAY_BYTES){cb(new Error("SIMGRAB gateway transfer quota exceeded."));return;}cb(null,chunk);}});
      await pipeline(remote,meter,ctx.res);outcome=status<400?"completed":"http_error";
    }catch(error){
      if(upstream?.req&&!upstream.res?.complete)upstream.req.destroy();
      if(ctx.res.headersSent){if(!ctx.res.destroyed)ctx.res.destroy(error);return;}
      throw error instanceof HttpError?error:new HttpError(502,error?.message||"The research gateway could not retrieve this resource.");
    }finally{
      if(totalTimer)clearTimeout(totalTimer);
      try{db.run("INSERT INTO simgrab_audit (user_id,target_host,method,status,bytes,elapsed_ms,outcome,created_at) VALUES (?,?,?,?,?,?,?,?)",user.id,targetHost,method,status,bytes,Date.now()-started,outcome,new Date().toISOString());db.run("DELETE FROM simgrab_audit WHERE id NOT IN (SELECT id FROM simgrab_audit ORDER BY id DESC LIMIT 5000)");}catch(error){console.error("[SIMGRAB] audit write failed:",error.message);}
      const n=active.get(user.id)||1;if(n<=1)active.delete(user.id);else active.set(user.id,n-1);
    }
  });
}