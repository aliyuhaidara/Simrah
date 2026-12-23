import { readFile } from "node:fs/promises";
import { resolve,extname,sep } from "node:path";
import { Fault,now,uid } from "./store.mjs";
import { session,requireAdmin,requireDeveloper,requireStepUp,sameOriginMutation,originOk,rateLimit,readBody,reply,text,isAdmin,isDeveloper } from "./security.mjs";
import { catalog,saveProduct,grantPass,createBypass,redeemBypass,revokeBypass,runPremium,releaseJob } from "./products.mjs";
import { workService } from "./work.mjs";
import { observeExistingWebhook } from "./payments.mjs";
import { assetFootprint } from "./footprint.mjs";
import { businessAccess,assignBusinessSubscription,revokeBusinessSubscription,setBusinessFeature,listBusinessCustomers,createBusinessCustomer,listInventory,saveInventoryItem } from "./business.mjs";
import {importBankStatement,listBankStatements,bankStatementRows} from "./bank-reconcile.mjs";
import {businessAiSpend,runBusinessAi,runBusinessImage,runGoogleImage,recordBusinessAiPayment} from "./business-ai.mjs";
import {falImage,submitVideo,videoStatus,videoDownload,closeUnconfirmedVideo} from './business-fal.mjs';
import * as workspace from "./business-workspace.mjs";
import {availableFeatures,requestFeature,featureRequests,reviewFeature,saveSignature,getSignature,createInvite,listTeam,approvals,createApproval,signApproval,approvalSignatures} from './business-governance.mjs';
// v2.97 every business AI request goes through here: a pass pays in tokens, or the day's free requests are counted. Before
// this, only the app-wide spending cap stood in the way. Text on the app's main AI is charged by the main engine itself.
async function metered(store,user,{media=false,video=false,ngn=0},run){
  const P=globalThis.__simrahPasses;if(!P)return run();
  const access=businessAccess(store,user,{startTrial:false}),at=now();let how;
  try{how=P.businessAi(user,{plan:access.subscription?.active?access.subscription.tier:"",trial:!!access.trial?.active,media,ngn});}
  catch(e){throw new Fault(e.status||402,e.message,{...(e.extra||{}),upgrade:true,pass:"business"});}
  const out=await run();
  if(how==="free")P.noteBusinessFree(user.id,media?5:1);
  if(how==="pass"&&video)P.videoOnPass(out.id);
  if(how==="pass"&&!video)for(const c of store.all("SELECT id,purpose,input_tokens,output_tokens,cost_ngn FROM v2_business_ai_calls WHERE user_id=? AND created_at>=? AND status='ok' AND purpose<>'video'",user.id,at))P.chargeOnce(user.id,"business","biz:"+c.id,{ngn:c.cost_ngn,input:c.input_tokens,output:c.output_tokens,purpose:c.purpose});
  return out;
}
export function createHandler({store,auth,payments,config,executeTool,calculatePrayers,getPrayers,getCourses,notifyMember,executeMeta,google}) {
  const work=workService(store),publicRoot=config.publicDir||resolve(new URL("../public/",import.meta.url).pathname),sharedRoot=resolve(new URL("../shared/",import.meta.url).pathname);
  const headers={"Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'self'","Referrer-Policy":"same-origin","X-Content-Type-Options":"nosniff","Permissions-Policy":"camera=(), microphone=(), geolocation=(self)"};
  // Fetch completed queue results while they are still retained upstream, even if the learner leaves the page.
  let polling=false;
  const mediaPoll=setInterval(async()=>{if(polling||!config.businessAi.falApiKey)return;polling=true;try{for(const job of store.all("SELECT id,user_id FROM v2_business_media_jobs WHERE state='queued' ORDER BY created_at LIMIT 10"))await videoStatus(store,{id:job.user_id},job.id,config.businessAi).catch(()=>{});}finally{polling=false;}},20000);
  mediaPoll.unref?.();
  return async(req,res)=>{
    const requestId=uid();
    res.setHeader("X-Request-ID",requestId);
    try{
      const url=new URL(req.url,config.origin),path=url.pathname;
      if(req.method==="GET"&&path==="/health")return reply(res,200,{ok:true,version:"2.2.1"});
      if(req.method==="POST"&&path==="/_v2/observe/paystack") {
        rateLimit(store,`webhook:${req.socket.remoteAddress}`,300,60_000);
        return await observeExistingWebhook(req,res,{store,legacyOrigin:config.legacyOrigin});
      }
      if(["GET","HEAD"].includes(req.method)&&path.startsWith("/v2/")) {
        const shared=path.startsWith("/v2/shared/"),root=shared?sharedRoot:publicRoot;
        const relative=decodeURIComponent(path.slice(shared?"/v2/shared/".length:"/v2/".length));
        const requested=relative||"index.html";
        let file=resolve(root,requested);
        if(!file.startsWith(root+sep))throw new Fault(404,"Not found.");
        if(!shared&&["work","admin","learn","deen","projects"].includes(relative.replace(/\/$/,"")))file=resolve(publicRoot,"index.html");
        if(!/\.(?:html|css|js|mjs|json|webmanifest|svg|webp|avif|png)$/.test(file))throw new Fault(404,"Not found.");
        const data=await readFile(file).catch(()=>{throw new Fault(404,"Not found.");});
        const mime={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".webmanifest":"application/manifest+json",".svg":"image/svg+xml",".webp":"image/webp",".avif":"image/avif",".png":"image/png"}[extname(file)];
        res.writeHead(200,{...headers,"Content-Type":mime,"Cache-Control":/sw\.js$|\.html$/.test(file)?"no-cache":"public, max-age=3600"});return res.end(req.method==="HEAD"?undefined:data);
      }
      if(!path.startsWith("/api/v2/"))throw new Fault(404,"Not found.");
      if(req.method==="GET"&&path==="/api/v2/public/config")return reply(res,200,{version:"2.2.1",currency:"NGN",features:["work","planner","project-grant-studio","business-suite","business-studio"]},{"Cache-Control":"public,max-age=60"});
      let user=await auth.authenticate(req);
      if(!user)throw new Fault(401,"Please sign in through the existing Simrah account.");
      const state=session(store,user);
      rateLimit(store,`user:${user.id}`,240,60_000);
      if(req.method==="POST"&&path==="/api/v2/bootstrap"){
        if(!originOk(req,config.origin)||req.headers["sec-fetch-site"]==="cross-site")throw new Fault(403,"Same-origin request required.");
        await readBody(req,4096);
        return reply(res,200,{user:{id:user.id,name:user.name,role:user.role},csrf:state.csrf,stepUp:now()-state.step_up_at<=300000,capabilities:[...(isAdmin(user)?["admin"]:[]),...(isDeveloper(user)?["developer"]:[])]});
      }
      if(!["GET","HEAD"].includes(req.method))sameOriginMutation(req,config.origin,state);
      const opId=req.headers["idempotency-key"];
      if(req.method==="POST"&&path==="/api/v2/account/password") {
        rateLimit(store,`password:${user.id}`,5,15*60_000);
        await auth.changePassword(user,await readBody(req,4096));
        store.audit(user.id,"account.password.changed",user.id,"Password changed from signed-in account settings");
        return reply(res,200,{ok:true});
      }
      if(req.method==="GET"&&path==="/api/v2/session")return reply(res,200,{user:{id:user.id,name:user.name,role:user.role},csrf:state.csrf,stepUp:now()-state.step_up_at<=300000,capabilities:[...(isAdmin(user)?["admin"]:[]),...(isDeveloper(user)?["developer"]:[])]});
      if(req.method==="GET"&&path==="/api/v2/products")return reply(res,200,{products:catalog(store,true)});
      const invitedOwner=user.profile?.businessOwnerId;
      const membership=invitedOwner?store.get('SELECT id,role FROM v2_business_invites WHERE owner_id=? AND accepted_by=?',invitedOwner,user.id):null;
      const ownerUser=membership?{...user,id:invitedOwner,profile:{role:'self-employed'},subscription:{expiresAt:0,features:[]}}:user;
      if(path.startsWith('/api/v2/business/')&&user.role!=='admin'&&user.profile?.role!=='self-employed')throw new Fault(403,'Business workspace access required.');
      if(membership&&req.method==='POST'&&membership.role==='approver'&&!['/api/v2/business/signature','/api/v2/business/feature-requests',`/api/v2/business/approvals/`].some(p=>p.endsWith('/')?path.startsWith(p):path===p))throw new Fault(403,'Approvers may review and sign; an initiator records business changes.');
      if(membership&&req.method==='POST'&&path==='/api/v2/business/settings')throw new Fault(403,'Only the owner can change the business identity.');
      if(req.method==="GET"&&path==="/api/v2/business/access")return reply(res,200,businessAccess(store,ownerUser));
      if(req.method==='GET'&&path==='/api/v2/business/available-features')return reply(res,200,{features:availableFeatures});
      if(req.method==='GET'&&path==='/api/v2/business/feature-requests')return reply(res,200,{requests:featureRequests(store,ownerUser)});
      if(req.method==='POST'&&path==='/api/v2/business/feature-requests'){const result=requestFeature(store,user,await readBody(req,2048),ownerUser.id);return reply(res,201,result);}
      if(req.method==='GET'&&path==='/api/v2/business/signature')return reply(res,200,getSignature(store,user));
      if(req.method==='POST'&&path==='/api/v2/business/signature')return reply(res,200,saveSignature(store,user,await readBody(req,250000)));
      if(req.method==='GET'&&path==='/api/v2/business/team')return reply(res,200,{members:listTeam(store,ownerUser)});
      if(req.method==='POST'&&path==='/api/v2/business/team'){if(membership)throw new Fault(403,'Only the business owner can invite members.');return reply(res,201,createInvite(store,user,await readBody(req,2048),config.origin));}
      if(req.method==='GET'&&path==='/api/v2/business/approvals')return reply(res,200,{approvals:approvals(store,user)});
      if(req.method==='POST'&&path==='/api/v2/business/approvals')return reply(res,201,createApproval(store,user,await readBody(req,2048),ownerUser.id));
      let approvalMatch=/^\/api\/v2\/business\/approvals\/([a-f0-9-]{36})\/sign$/.exec(path);
      if(req.method==='POST'&&approvalMatch){await readBody(req,1024);const result=signApproval(store,user,approvalMatch[1]);if(notifyMember){const target=result.status==='awaiting_approver'?result.approver_id:result.initiator_id;notifyMember(target,{kind:'business',title:result.status==='awaiting_approver'?'Document awaiting your approval':'Document approved',body:'Open your business profile to review the approval workflow.',url:'/business/profile'}).catch(()=>{});}return reply(res,200,result);}
      approvalMatch=/^\/api\/v2\/business\/approvals\/([a-f0-9-]{36})\/signatures$/.exec(path);
      if(req.method==='GET'&&approvalMatch)return reply(res,200,{signatures:approvalSignatures(store,user,approvalMatch[1])});
      if(membership&&(path.startsWith('/api/v2/business/')||path.startsWith('/api/v2/work/')))user=ownerUser;
      if((path.startsWith("/api/v2/business/")&&path!=="/api/v2/business/access")||user.profile?.role==="self-employed"&&(path.startsWith("/api/v2/work/")||path==="/api/v2/sync")){
        const access=businessAccess(store,user);
        let feature=null;
        if(path.includes("/business/customers"))feature="customers";
        else if(path.includes("/business/inventory")||path.includes("/business/catalog"))feature="inventory";
        else if(path.includes("/business/documents"))feature="invoices";
        else if(path.includes("/business/tasks"))feature="tasks";
        else if(path.includes("/business/statements"))feature="bank_reconcile";
        else if(path.includes("/business/ai/"))feature="ai_tools";
        else if(path.includes("/work/cashbook")||path==="/api/v2/sync")feature="cashbook";
        else if(path.startsWith("/api/v2/work/"))feature="invoices";
        if(feature&&!access.features.includes(feature))throw new Fault(403,"This business feature is not enabled for your account.",{code:"BUSINESS_FEATURE_DISABLED",feature});
      }
      if(req.method==="GET"&&path==="/api/v2/business/settings")return reply(res,200,workspace.settings(store,user));
      if(req.method==="POST"&&path==="/api/v2/business/settings")return reply(res,200,workspace.saveSettings(store,user,await readBody(req,5*1024*1024),opId));
      if(req.method==="GET"&&path==="/api/v2/business/catalog")return reply(res,200,{items:workspace.catalog(store,user)});
      if(req.method==="POST"&&path==="/api/v2/business/catalog/item")return reply(res,200,workspace.saveItem(store,user,await readBody(req,1024*1024),opId));
      if(req.method==="POST"&&path==="/api/v2/business/catalog/sell")return reply(res,200,workspace.sellStock(store,user,await readBody(req,64*1024),opId));
      if(req.method==="POST"&&path==="/api/v2/business/catalog/import")return reply(res,200,workspace.importItems(store,user,await readBody(req,8*1024*1024),opId));
      if(req.method==="GET"&&path==="/api/v2/business/documents")return reply(res,200,{documents:workspace.documents(store,user)});
      if(req.method==="POST"&&path==="/api/v2/business/documents")return reply(res,201,workspace.issueDocument(store,user,await readBody(req,5*1024*1024),opId));
      if(req.method==="GET"&&path==="/api/v2/business/tasks")return reply(res,200,{tasks:workspace.tasks(store,user)});
      if(req.method==="POST"&&path==="/api/v2/business/tasks")return reply(res,200,workspace.saveTask(store,user,await readBody(req),opId));
      if(req.method==="GET"&&path==="/api/v2/business/summary") {const access=businessAccess(store,user);return reply(res,200,{access,invoices:access.features.includes("invoices")?work.list(user):[],cashbook:access.features.includes("cashbook")?work.cashbook(user):null,customers:access.features.includes("customers")?listBusinessCustomers(store,user.id):[],inventory:access.features.includes("inventory")?listInventory(store,user.id):[]});}
      if(req.method==="GET"&&path==="/api/v2/business/customers")return reply(res,200,{customers:listBusinessCustomers(store,user.id)});
      if(req.method==="POST"&&path==="/api/v2/business/customers")return reply(res,201,createBusinessCustomer(store,user,await readBody(req),opId));
      if(req.method==="GET"&&path==="/api/v2/business/inventory")return reply(res,200,{items:listInventory(store,user.id)});
      if(req.method==="POST"&&path==="/api/v2/business/inventory")return reply(res,201,saveInventoryItem(store,user,await readBody(req),opId));
      if(req.method==="GET"&&path==="/api/v2/business/statements")return reply(res,200,listBankStatements(store,user));
      if(req.method==="POST"&&path==="/api/v2/business/statements")return reply(res,201,importBankStatement(store,user,await readBody(req,8*1024*1024),opId));
      if(req.method==="POST"&&path==="/api/v2/business/ai/creative")return reply(res,200,await metered(store,user,{},async()=>runBusinessAi(store,user,await readBody(req,2600*1024),config.businessAi,executeMeta,google)));
      if(req.method==='POST'&&path==='/api/v2/business/ai/image')return reply(res,200,await metered(store,user,{media:true,ngn:Number((config.businessAi.imageProvider==='fal'?Math.max(config.businessAi.falImageUsd||0,config.businessAi.falEditUsd||0):config.businessAi.imageUsd)||0)*Number(config.businessAi.usdNgn||0)},async()=>config.businessAi.imageProvider==='fal'?falImage(store,user,await readBody(req,3*1024*1024),config.businessAi):config.businessAi.imageProvider==='google'?runGoogleImage(store,user,await readBody(req,3*1024*1024),config.businessAi,google):runBusinessImage(store,user,await readBody(req,3*1024*1024),config.businessAi)));
      if(req.method==='POST'&&path==='/api/v2/business/ai/video')return reply(res,202,await metered(store,user,{media:true,video:true,ngn:5*Number(config.businessAi.falVideoUsdPerSecond||0)*Number(config.businessAi.usdNgn||0)},async()=>submitVideo(store,user,await readBody(req,8*1024),config.businessAi,opId)));
      const videoMatch=/^\/api\/v2\/business\/ai\/video\/([a-f0-9]{32})(\/file)?$/.exec(path);
      if(req.method==='GET'&&videoMatch){if(videoMatch[2]){res.writeHead(302,{'Location':videoDownload(store,user,videoMatch[1]),'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});return res.end();}return reply(res,200,await videoStatus(store,user,videoMatch[1],config.businessAi));}
      const statementMatch=/^\/api\/v2\/business\/statements\/([a-f0-9-]{36})$/.exec(path);
      if(req.method==="GET"&&statementMatch)return reply(res,200,bankStatementRows(store,user,statementMatch[1]));
      if(user.profile?.role==="self-employed"&&(path.startsWith("/api/v2/projects/")||path.startsWith("/api/v2/planner")||path.startsWith("/api/v2/tools/")))throw new Fault(403,"This account uses the business workspace. Open the business workspace to manage its tools.");
      if(req.method==="POST"&&path==="/api/v2/checkout"){const b=await readBody(req);if(/^biz-/.test(b?.productId||"")&&globalThis.__simrahPasses&&!globalThis.__simrahPasses.passSettings().sellPlans)throw new Fault(410,"Business plans are now passes. Choose one on the Plans page.",{pass:"business"});return reply(res,200,await payments.checkout(user,b,opId));}
      let m=/^\/api\/v2\/orders\/([A-Za-z0-9_-]{1,100})$/.exec(path);
      if(req.method==="GET"&&m){const order=store.get("SELECT reference,status,amount_kobo,currency FROM v2_orders WHERE reference=? AND user_id=?",m[1],user.id);if(!order)throw new Fault(404,"Order not found.");return reply(res,200,order);}
      m=/^\/api\/v2\/orders\/([A-Za-z0-9_-]{1,100})\/verify$/.exec(path);
      if(req.method==="POST"&&m){if(!store.get("SELECT id FROM v2_orders WHERE reference=? AND user_id=?",m[1],user.id))throw new Fault(404,"Order not found.");rateLimit(store,`verify:${user.id}`,10,60000);return reply(res,200,await payments.reconcile(m[1]));}
      if(req.method==="POST"&&path==="/api/v2/bypass/redeem")return reply(res,200,redeemBypass(store,user,(await readBody(req)).token,config));
      if(req.method==="GET"&&path==="/api/v2/work/invoices")return reply(res,200,{invoices:work.list(user)});
      if(req.method==="GET"&&path==="/api/v2/work/cashbook")return reply(res,200,work.cashbook(user));
      if(req.method==="POST"&&path==="/api/v2/work/cashbook"){const body=await readBody(req);return reply(res,201,work.cash(user,user.id,{amountKobo:body.amountKobo,direction:body.direction,note:body.note},opId));}
      if(req.method==="GET"&&path==="/api/v2/work/courses")return reply(res,200,{courses:getCourses?getCourses(user):[]});
      if(req.method==="GET"&&path==="/api/v2/projects/drafts")return reply(res,200,{drafts:store.all("SELECT id,title,input_json,result_json,created_at,updated_at FROM v2_project_drafts WHERE user_id=? ORDER BY updated_at DESC LIMIT 50",user.id).map(x=>({...x,input:JSON.parse(x.input_json),result:JSON.parse(x.result_json)}))});
      m=/^\/api\/v2\/projects\/drafts\/([a-f0-9-]{36})$/.exec(path);
      if(req.method==="DELETE"&&m){const result=store.run("DELETE FROM v2_project_drafts WHERE id=? AND user_id=?",m[1],user.id);if(!result.changes)throw new Fault(404,"Project draft not found.");return reply(res,200,{deleted:true});}
      if(req.method==="GET"&&path==="/api/v2/planner/prayers"){
        if(!getPrayers)throw new Fault(503,"Prayer settings are unavailable.");
        return reply(res,200,getPrayers(user,url.searchParams.get("date")||""));
      }
      if(req.method==="POST"&&path==="/api/v2/work/quotes")return reply(res,201,work.createQuote(user,await readBody(req),opId));
      m=/^\/api\/v2\/work\/quotes\/([a-f0-9-]{36})\/invoice$/.exec(path);
      if(req.method==="POST"&&m)return reply(res,201,work.issueInvoice(user,m[1],opId));
      m=/^\/api\/v2\/work\/invoices\/([a-f0-9-]{36})\/payments$/.exec(path);
      if(req.method==="POST"&&m){const body=await readBody(req);return reply(res,200,work.payment(user,user.id,m[1],body.amountKobo,body.reason,opId));}
      if(req.method==="POST"&&path==="/api/v2/sync") {
        const event=await readBody(req),eventId=text(event.id,"offline operation ID",100);
        if(event.ownerId!==user.id)throw new Fault(403,"Offline entry belongs to a different account.",{code:"OWNER_MISMATCH"});
        if(event.type==="cash")return reply(res,200,work.cash(user,user.id,event.payload,eventId));
        if(event.type==="progress") {
          const p=event.payload,resource=text(p?.resource,"resource",100);
          if(!resource.startsWith("v2:"))throw new Fault(400,"Offline progress is isolated to v2 resources.");
          if(!Number.isInteger(p.percent)||p.percent<0||p.percent>100||!Number.isInteger(p.expectedVersion)||p.expectedVersion<0)throw new Fault(400,"Invalid progress version or percent.");
          return reply(res,200,store.once(user.id,eventId,{action:"progress",...p},()=>{
            const current=store.get("SELECT version FROM v2_progress WHERE user_id=? AND resource=?",user.id,resource);
            if((current?.version??0)!==p.expectedVersion)throw new Fault(409,"Progress changed on another device.",{code:"SYNC_CONFLICT",currentVersion:current?.version??0});
            const version=p.expectedVersion+1;
            store.run("INSERT INTO v2_progress VALUES(?,?,?,?,?) ON CONFLICT(user_id,resource) DO UPDATE SET percent=excluded.percent,version=excluded.version,updated_at=excluded.updated_at",user.id,resource,p.percent,version,now());return{resource,percent:p.percent,version};
          }));
        }
        throw new Fault(400,"Only cash entries and v2 progress may be queued.");
      }
      if(req.method==="POST"&&path==="/api/v2/planner") {
        const {scheduleDay}=await import("../shared/planner.mjs");
        const body=await readBody(req);
        // Browser-supplied times are accepted for a user draft; no religious ruling or canonical time is written.
        return reply(res,200,scheduleDay({...body,calculatePrayers}));
      }
      m=/^\/api\/v2\/tools\/([a-z_]+)$/.exec(path);
      if(req.method==="POST"&&m)return reply(res,200,await runPremium(store,user,m[1],await readBody(req),opId,executeTool));
      if(path.startsWith("/api/v2/admin/")) {
        const debug=path.startsWith("/api/v2/admin/debug/");
        if(path==="/api/v2/admin/step-up") {if(!isAdmin(user)&&!isDeveloper(user))throw new Fault(403,"Control-layer access required.");}
        else if(debug)requireDeveloper(user);else requireAdmin(user);
        if(req.method==="GET"&&path==="/api/v2/admin/business-ai/spend")return reply(res,200,businessAiSpend(store,config.businessAi));
        if(req.method==="POST"&&path==="/api/v2/admin/step-up") {
          rateLimit(store,`stepup:${user.id}`,5,15*60_000);
          const body=await readBody(req,4096);
          if(!await auth.verifyStepUp(user,body.password)){store.audit(user.id,"stepup.denied",user.id,"Reauthentication failed");throw new Fault(403,"Password confirmation failed.");}
          store.run("UPDATE v2_sessions SET step_up_at=? WHERE session_key=?",now(),user.sessionKey);
          store.audit(user.id,"stepup.ok",user.id,"Recent account confirmation");return reply(res,200,{ok:true,validForSeconds:300});
        }
        if(req.method==="GET"&&path==="/api/v2/admin/products")return reply(res,200,{products:catalog(store)});
        // v2.30 every business owner's trial and plan, for the Users list in Administration (read-only).
        if(req.method==="GET"&&path==="/api/v2/admin/business/summary"){const at=now(),out={};for(const t of store.all("SELECT user_id,ends_at FROM v2_business_trials"))out[t.user_id]={trialEnds:t.ends_at,trialActive:t.ends_at>at};for(const g of store.all("SELECT g.user_id,g.expires_at,g.source_key,o.product_id FROM v2_grants g LEFT JOIN v2_orders o ON g.source_key='payment:'||o.reference WHERE g.feature='business_suite' AND g.kind='subscription' AND g.revoked=0 AND g.expires_at>? ORDER BY g.expires_at",at))out[g.user_id]={...(out[g.user_id]||{}),tier:g.source_key?.match(/^tier:(.+?):/)?.[1]||g.product_id?.match(/^biz-(starter|growth|scale)-/)?.[1]||"starter",until:g.expires_at};return reply(res,200,{users:out});}
        if(req.method==='GET'&&path==='/api/v2/admin/business/feature-requests')return reply(res,200,{requests:featureRequests(store,user,true)});
        if(req.method==="GET"&&path==="/api/v2/admin/audit")return reply(res,200,{audit:store.all("SELECT * FROM v2_audit ORDER BY id DESC LIMIT 100")});
        requireStepUp(state);
        const releaseMedia=/^\/api\/v2\/admin\/business-ai\/jobs\/([a-f0-9]{32})\/release$/.exec(path);
        if(req.method==='POST'&&releaseMedia)return reply(res,200,closeUnconfirmedVideo(store,user,releaseMedia[1],(await readBody(req,1024)).reason));
        const featureReview=/^\/api\/v2\/admin\/business\/feature-requests\/([a-f0-9-]{36})$/.exec(path);
        if(req.method==='POST'&&featureReview)return reply(res,200,reviewFeature(store,user,featureReview[1],await readBody(req,2048)));
        if(req.method==="POST"&&path==="/api/v2/admin/business-ai/payment")return reply(res,201,recordBusinessAiPayment(store,user,await readBody(req),opId));
        if(req.method==="GET"&&path==="/api/v2/admin/debug/footprint")return reply(res,200,await assetFootprint(config.hostPublicDir));
        if(req.method==="GET"&&path==="/api/v2/admin/debug/logs") {
          const after=Number(url.searchParams.get("after")||0);if(!Number.isSafeInteger(after)||after<0)throw new Fault(400,"Invalid cursor.");
          return reply(res,200,{logs:store.all("SELECT * FROM v2_webhook_logs WHERE id>? ORDER BY id LIMIT 100",after).map(x=>({...x,payload:JSON.parse(x.payload)}))});
        }
        if(req.method==="POST"&&path==="/api/v2/admin/debug/lease")return reply(res,200,{expiresAt:state.step_up_at+300000,scope:"v2-browser-cache-and-sync"});
        const body=req.method==="POST"?await readBody(req):{};
        const owner=body.userId;
        const assertOwner=async()=>{if(typeof owner!=="string"||!owner||owner.length>100||!await auth.userExists(owner))throw new Fault(404,"Target user unavailable.");};
        m=/^\/api\/v2\/admin\/business\/users\/([^/]+)$/.exec(path);
        if(req.method==="GET"&&m){const userId=decodeURIComponent(m[1]);if(!await auth.userExists(userId)||auth.profileOf?.(userId)?.role!=="self-employed")throw new Fault(404,"Self-employed account unavailable.");return reply(res,200,{access:businessAccess(store,{id:userId,profile:{role:"self-employed"}},{startTrial:false}),grants:store.all("SELECT id,feature,kind,expires_at,revoked,source_key FROM v2_grants WHERE user_id=? AND feature='business_suite' ORDER BY created_at DESC LIMIT 20",userId)});}
        m=/^\/api\/v2\/admin\/business\/users\/([^/]+)\/subscription$/.exec(path);
        if(req.method==="POST"&&m){const userId=decodeURIComponent(m[1]);if(!await auth.userExists(userId)||auth.profileOf?.(userId)?.role!=="self-employed")throw new Fault(404,"Self-employed account unavailable.");return reply(res,201,assignBusinessSubscription(store,user,userId,body,opId));}
        m=/^\/api\/v2\/admin\/business\/users\/([^/]+)\/subscription\/([a-f0-9-]{36})\/revoke$/.exec(path);
        if(req.method==="POST"&&m){const userId=decodeURIComponent(m[1]);if(!await auth.userExists(userId)||auth.profileOf?.(userId)?.role!=="self-employed")throw new Fault(404,"Self-employed account unavailable.");return reply(res,200,revokeBusinessSubscription(store,user,userId,m[2],body.reason));}
        m=/^\/api\/v2\/admin\/business\/users\/([^/]+)\/features$/.exec(path);
        if(req.method==="POST"&&m){const userId=decodeURIComponent(m[1]);if(!await auth.userExists(userId)||auth.profileOf?.(userId)?.role!=="self-employed")throw new Fault(404,"Self-employed account unavailable.");return reply(res,200,setBusinessFeature(store,user,userId,body.feature,body.enabled,body.reason));}
        m=/^\/api\/v2\/admin\/products\/([a-z0-9-]{1,60})$/.exec(path);
        if(req.method==="POST"&&m)return reply(res,200,saveProduct(store,user,m[1],body,opId));
        if(req.method==="POST"&&path==="/api/v2/admin/passes"){await assertOwner();return reply(res,201,grantPass(store,user,body,opId));}
        if(req.method==="POST"&&path==="/api/v2/admin/cashbook"){await assertOwner();return reply(res,201,work.cash(user,owner,{amountKobo:body.amountKobo,direction:body.direction,note:body.reason},opId,true));}
        m=/^\/api\/v2\/admin\/invoices\/([a-f0-9-]{36})\/paid$/.exec(path);
        if(req.method==="POST"&&m){await assertOwner();return reply(res,200,work.payment(user,owner,m[1],body.amountKobo,body.reason,opId));}
        if(req.method==="POST"&&path==="/api/v2/admin/bypass"){requireDeveloper(user);await assertOwner();return reply(res,201,createBypass(store,user,body,config));}
        m=/^\/api\/v2\/admin\/bypass\/([a-f0-9-]{36})\/revoke$/.exec(path);
        if(req.method==="POST"&&m){requireDeveloper(user);return reply(res,200,revokeBypass(store,user,m[1],body.reason));}
        m=/^\/api\/v2\/admin\/grants\/([a-f0-9-]{36})\/revoke$/.exec(path);
        if(req.method==="POST"&&m){const reason=text(body.reason,"reason",400);const result=store.once(user.id,opId,{action:"grant.revoke",id:m[1],reason},()=>{store.run("UPDATE v2_grants SET revoked=1 WHERE id=?",m[1]);store.audit(user.id,"pass.revoke",m[1],reason);return{ok:true};});return reply(res,200,result);}
        m=/^\/api\/v2\/admin\/debug\/webhooks\/([A-Za-z0-9_-]{1,100})\/retry$/.exec(path);
        if(req.method==="POST"&&m){const reason=text(body.reason,"reason",400);store.tx(()=>{store.run("UPDATE v2_webhook_jobs SET state='pending',attempts=0,next_at=? WHERE reference=?",now(),m[1]);store.audit(user.id,"payment.retry",m[1],reason);});return reply(res,200,{ok:true});}
      }
      throw new Fault(404,"v2 endpoint not found.");
    }catch(error){
      if(res.headersSent){res.destroy();return;}
      const status=error instanceof Fault?error.status:error instanceof TypeError||error instanceof RangeError?400:500;
      if(status===500)console.error(JSON.stringify({requestId,code:"V2_INTERNAL_ERROR"}));
      reply(res,status,{error:status===500?"The v2 operation failed.":error.message,...(error instanceof Fault?error.extra:{}),requestId});
    }
  };
}
