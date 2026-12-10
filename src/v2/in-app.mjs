import {resolve} from "node:path";
import {chmodSync} from "node:fs";
import {createHash,scryptSync,timingSafeEqual,randomUUID} from "node:crypto";
import {config as hostConfig} from "../config.js";
import {db as hostDB} from "../db.js";
import {currentUser,hashPassword,validatePassword} from "../auth.js";
import {parseCookies,requestOrigin,sameOrigin} from "../http.js";
import {maintenance} from "../ops.js";
import {billingOn} from "../control.js";
import {organizationApiAllowed} from "../organizationAccess.js";
import {readDeen} from "../deen.js";
import {notifyUser} from '../inbox.js';
import {completeFull} from '../engine/ai.js';
import {aiEnabled} from '../config.js';
import {googleImage,googleKeySet,googleTextKey} from '../googleAi.js';
import {seal,unseal} from '../secretBox.js';
import {prayerTimes,zoneOffset} from "../../public/js/deen/prayer.js";
import {openStore,Fault,now} from "./server/store.mjs";
import {inviteDetails,acceptInvite} from './server/business-governance.mjs';
import {readBody,rateLimit,originOk} from './server/security.mjs';
import {seedProducts,releaseJob} from "./server/products.mjs";
import {paystackGateway,paymentService,startPaymentWorker} from "./server/payments.mjs";
import {createHandler} from "./server/http.mjs";
import {assignBusinessSubscription,businessAccess} from "./server/business.mjs";
import {appForPath} from "../../public/js/simrahFeatures.js";
import {decorateHostResponse,observeInProcess} from "./response-layer.mjs";
import {executeHostTool} from "./host-tools.mjs";
export async function createInAppLayer(){
  const path=resolve(hostConfig.dataDir,"v2","v2.sqlite"),store=openStore(path);seedProducts(store);
  store.signatureSeal=value=>seal(hostConfig.dataDir,value);store.signatureUnseal=value=>unseal(hostConfig.dataDir,value);
  for(const suffix of["","-wal","-shm"])try{chmodSync(path+suffix,0o600);}catch{}
  // v2.31 Administration → Users gives business plans directly (the main app's admin check already applies).
  globalThis.__simrahBusinessAdmin={assign:(actor,userId,input)=>assignBusinessSubscription(store,actor,userId,input,"users-"+crypto.randomUUID().replaceAll("-","")),status:(userId)=>businessAccess(store,{id:userId,profile:{role:"self-employed"}},{startTrial:false}),
    // v2.33 an administrator sets one business owner's free trial: `days` from now (0 ends it).
    setTrial:(userId,days)=>{const n=Number(days);if(!Number.isFinite(n)||n<0||n>365)throw new Fault(400,"Trial days must be from 0 to 365.");const at=now(),end=at+n*86400000;if(store.get("SELECT 1 FROM v2_business_trials WHERE user_id=?",userId))store.run("UPDATE v2_business_trials SET ends_at=? WHERE user_id=?",end,userId);else store.run("INSERT INTO v2_business_trials VALUES(?,?,?,?)",userId,at,end,at);return businessAccess(store,{id:userId,profile:{role:"self-employed"}},{startTrial:false}).trial;}};
  const developerIds=(process.env.V2_DEVELOPER_IDS||"").split(",").filter(Boolean);
  const allFeatures=["cv_review","exam_sprint","business_kit","grant_studio"];
  const planFeatures={pro:["cv_review","business_kit"],school:["exam_sprint"],...(JSON.parse(process.env.V2_LEGACY_PLAN_FEATURES||"{}"))};
  const auth={
    authenticate(req){
      const u=currentUser(req);if(!u||u.acting_admin)return null;
      const settings=maintenance();if(u.role!=="admin"&&settings.on)throw new Fault(503,settings.message||"Simrah is undergoing maintenance.");
      const path=new URL(req.url,"http://localhost").pathname;
      const mapped=/\/planner/.test(path)?"/api/deen":/\/tools\/exam_sprint|\/work\/courses/.test(path)?"/api/school":/\/work|\/tools|\/checkout|\/orders|\/sync/.test(path)?"/api/future":"/api/me";
      if(u.role!=="admin"&&!organizationApiAllowed(u,mapped,req.method))throw new Fault(403,"Your organization programme does not include this tool. Ask its administrator about access.");
      const token=parseCookies(req).sl_session,key=createHash("sha256").update(token).digest("hex");
      const s=hostDB.get("SELECT expires_at FROM sessions WHERE token_hash=?",key),row=hostDB.get("SELECT plan,plan_until FROM users WHERE id=?",u.id);
      if(!s)return null;
      let profile={};try{profile=typeof u.profile==="string"?JSON.parse(u.profile||"{}"):u.profile||{};}catch{}
      return {...u,profile,sessionKey:key,expiresAt:Date.parse(s.expires_at),isDeveloper:u.role==="admin"&&(!developerIds.length||developerIds.includes(u.id)),subscription:u.role==="admin"?{expiresAt:Date.parse(s.expires_at),features:allFeatures}:{expiresAt:row?.plan_until?Date.parse(row.plan_until):0,features:planFeatures[row?.plan]||[]}};
    },
    verifyStepUp(user,password){
      if(typeof password!=="string"||password.length<8||password.length>128)return false;
      const row=hostDB.get("SELECT password_hash FROM users WHERE id=? AND COALESCE(suspended,0)=0",user.id),[salt,hash]=String(row?.password_hash||"").split(":");
      if(!/^[a-f0-9]{32}$/.test(salt||"")||!/^[a-f0-9]{128}$/.test(hash||""))return false;
      return timingSafeEqual(scryptSync(password,salt,64),Buffer.from(hash,"hex"));
    },
    async changePassword(user,{current,next,confirm}){
      if(!this.verifyStepUp(user,current))throw new Fault(400,"Your current password is incorrect.");
      validatePassword(next);if(confirm!==next)throw new Fault(400,"The two new passwords don't match.");
      hostDB.run("UPDATE users SET password_hash=? WHERE id=?",await hashPassword(next),user.id);
    },
    userExists:id=>!!hostDB.get("SELECT id FROM users WHERE id=? AND COALESCE(suspended,0)=0",id),
    profileOf:id=>{const r=hostDB.get("SELECT profile FROM users WHERE id=? AND COALESCE(suspended,0)=0",id);try{return JSON.parse(r?.profile||"{}");}catch{return{};}}
  };
  const config={environment:hostConfig.production?"production":"development",publicDir:resolve(hostConfig.root,"public","v2"),hostPublicDir:resolve(hostConfig.root,"public"),allowBypass:process.env.V2_ALLOW_TEST_BYPASS==="true",paymentMode:"off",businessAi:hostConfig.businessAi};
  let activeKey,activeGateway;
  function gateway(origin){
    const secret=hostConfig.paystack?.secretKey||"";
    if(!secret)return null;
    if(activeKey!==secret){activeKey=secret;activeGateway=paystackGateway({secretKey:secret,origin:hostConfig.origin||origin||"https://study.haidar.com.ng"});}
    return activeGateway;
  }
  const adapter={get mode(){return gateway()?.mode||"off";},initialize(order){if(!billingOn())throw new Fault(409,"Payments are disabled in the existing Simrah billing settings.");const g=gateway();if(!g)throw new Fault(503,"Configure Paystack in the existing service settings.");return g.initialize(order);},verify(reference){const g=gateway();if(!g)throw new Fault(503,"Paystack is not configured.");return g.verify(reference);}};
  const payments=paymentService(store,adapter),handlers=new Map();
  function prayers(user,date){
    const s=readDeen(user),timeZone=s.place.zone;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Fault(400,"Invalid local date.");
    const [y,m,d]=date.split("-").map(Number),at=new Date(`${date}T12:00:00Z`);
    if(at.toISOString().slice(0,10)!==date)throw new Fault(400,"Invalid local date.");
    const times=prayerTimes({y,m,d},s.place.lat,s.place.lng,{method:s.method,asr:s.asr,adjust:s.adjust,offset:zoneOffset(timeZone,at)});
    const five=Object.fromEntries(["fajr","dhuhr","asr","maghrib","isha"].map(k=>[k,Math.round(times[k])]));
    if(Object.values(five).some(v=>!Number.isFinite(v)||v<0||v>1439))throw new Fault(422,"The current prayer method needs review for this location/date. Check My Deen settings.");
    return{date,timeZone,place:s.place.name||s.place.id||"Your location",method:s.method,prayerTimes:five};
  }
  function handler(req){
    const origin=new URL(hostConfig.origin||requestOrigin(req)).origin;gateway(origin);config.paymentMode=adapter.mode;
    if(!handlers.has(origin)){
      if(handlers.size>=4)handlers.clear();
      handlers.set(origin,createHandler({store,auth,payments,config:{...config,origin},notifyMember:notifyUser,executeMeta:(user,prompt,task='')=>{if(!aiEnabled())throw new Fault(503,"The app's main AI isn't switched on. Add its key in Administration → Keys & services.");return completeFull({system:'You are Simrah, a practical business assistant. Use the supplied business data as context only.',messages:[{role:'user',parts:[{text:prompt}]}],userId:user.id,purpose:'business',task:task||'companion',maxTokens:2500});},google:{ready:googleKeySet,image:googleImage,key:googleTextKey},executeTool:args=>executeHostTool({...args,store}),getPrayers:prayers,getCourses:user=>hostDB.all("SELECT id,title FROM packs WHERE user_id=? AND status='ready' ORDER BY updated_at DESC LIMIT 100",user.id)}));
    }
    return handlers.get(origin);
  }
  const stopPayments=startPaymentWorker(store,payments);
  const recovery=setInterval(()=>{for(const row of store.all("SELECT id FROM v2_jobs WHERE state='reserved' AND lease_until<?",now()))releaseJob(store,row.id,"Expired tool reservation recovered");},30000);recovery.unref();
  return{
    async dispatch(req,res,legacy){
      const path=new URL(req.url,"http://localhost").pathname;
      const publicInvite=/^\/api\/v2\/public\/business-invites\/([A-Za-z0-9_-]{43})$/.exec(path);
      if(publicInvite&&req.method==='GET'){
        try{const {name,title,email,role}=inviteDetails(store,publicInvite[1]);res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({name,title,email,role}));}
        catch(e){res.writeHead(e.status||404,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}));}return;
      }
      const invite=/^\/business\/invite\/([A-Za-z0-9_-]{43})$/.exec(path);
      if(invite){
        const origin=new URL(hostConfig.origin||requestOrigin(req)).origin;
        if(req.method==='GET'){
          try{inviteDetails(store,invite[1]);}catch{res.writeHead(410,{'Content-Type':'text/plain'});res.end('This invitation is no longer available.');return;}
          res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; base-uri 'none'; object-src 'none'"});res.end('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Business team invitation</title><link rel="stylesheet" href="/css/business.css"><main class="bw" id="business-invite"></main><script type="module" src="/js/business/invite.js"></script></html>');return;
        }
        if(req.method==='POST'){
          try{
            if(!originOk(req,origin)||req.headers['sec-fetch-site']==='cross-site')throw new Fault(403,'Same-origin request required.');
            rateLimit(store,`business-invite:${req.socket.remoteAddress}`,10,3600000);
            const invited=inviteDetails(store,invite[1]),body=await readBody(req,4096);let id;
            const signed=currentUser(req);
            if(signed){if(signed.email.toLowerCase()!==invited.email)throw new Fault(403,'Sign in with the invited email address.');id=signed.id;}
            else{
              if(hostDB.get('SELECT id FROM users WHERE email=?',invited.email))throw new Fault(409,'Sign in with the invited account before accepting.');
              validatePassword(body.password);if(body.password!==body.confirm)throw new Fault(400,'Passwords do not match.');
              id='u_'+randomUUID();const password=await hashPassword(body.password);
              hostDB.run("INSERT INTO users (id,email,name,password_hash,role,plan,created_at,profile) VALUES (?,?,?,?,'learner','free',?,?)",id,invited.email,invited.name,password,now(),JSON.stringify({role:'self-employed',businessOwnerId:invited.owner_id,phone:invited.phone,businessTeamTitle:invited.title}));
            }
            const result=acceptInvite(store,invite[1],id);res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({ok:true,...result,loginRequired:!signed}));return;
          }catch(e){res.writeHead(e.status||400,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error:e.message}));return;}
        }
      }
      // Route isolation is applied before legacy HTML is rendered, without changing its APIs.
      if(req.method==="GET" && req.headers.accept?.includes("text/html") && !path.startsWith("/api/") && !path.startsWith("/admin") && !path.startsWith("/business") && !["/login","/logout"].includes(path) && !/\.[a-z0-9]{2,6}$/i.test(path)) {
        const user=currentUser(req);let profile={};try{profile=typeof user?.profile==="string"?JSON.parse(user.profile):user?.profile||{};}catch{}
        // v2.32 Simrah features the administrator allows for Business (CV Studio, Recall, Medical Desk, Deen…) open directly too.
        const app=appForPath(path),allowed=/^\/(?:deen|islamic)(?:\/|$)/.test(path)||(app&&(()=>{try{return globalThis.__simrahEnvApps?.()?.business?.[app.id]===true;}catch{return false;}})());
        if(profile.role==="self-employed"&&!allowed) {const target=({"/me":"/profile","/plans":"/plans","/billing/return":"/plans","/support":"/support","/welcome":"/profile"})[path]||"";res.writeHead(302,{Location:"/business"+target+new URL(req.url,"http://localhost").search,"Cache-Control":"no-store"});res.end();return;}
      }
      if((path==="/v2/admin"||path.startsWith("/v2/admin/"))&&req.method==="GET"){res.writeHead(302,{Location:"/admin","Cache-Control":"no-store"});res.end();return;}
      if(path.startsWith("/v2/")||path.startsWith("/api/v2/"))return handler(req)(req,res);
      if(path==="/v2"){res.writeHead(302,{Location:"/v2/","Cache-Control":"no-store"});res.end();return;}
      if(path==="/paystack/webhook"&&req.method==="POST")return observeInProcess(req,res,legacy,store);
      if(path==="/sw.js"&&req.method==="GET")decorateHostResponse(res,{worker:true});
      else if(req.method==="GET"&&req.headers.accept?.includes("text/html")&&!path.startsWith("/api/")&&!/\.[a-z0-9]{2,5}$/i.test(path))decorateHostResponse(res,{html:true});
      return legacy(req,res);
    },
    close(){stopPayments();clearInterval(recovery);store.close();}
  };
}
