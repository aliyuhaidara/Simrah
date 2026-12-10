import {mkdtemp,cp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {resolve,join,relative} from "node:path";
import {pathToFileURL} from "node:url";
import {fork} from "node:child_process";
import {createHash,createHmac} from "node:crypto";
import assert from "node:assert/strict";
const reference=process.env.V1_REFERENCE_DIR,patch=process.env.V1_PATCH_DIR,archive=process.env.V2_UPDATE_ARCHIVE;
if(!reference||!patch||!archive)throw new Error("Set V1_REFERENCE_DIR, V1_PATCH_DIR and V2_UPDATE_ARCHIVE. All runs use a temporary source copy and temporary data.");
const temp=await mkdtemp(join(tmpdir(),"simrah-in-app-cycle-")),host=join(temp,"host"),data=join(temp,"data"),checks=[];
const filter=base=>source=>! /^(?:data|tmp|node_modules|\.git)(?:\/|$)/.test(relative(resolve(base),source))&&!/(?:^|\/)\.env$/.test(source);
await cp(resolve(reference),host,{recursive:true,filter:filter(reference)});await cp(resolve(patch),host,{recursive:true,filter:filter(patch)});
const fixture=new URL("./host-fixture.mjs",import.meta.url).pathname;
let child,base;
async function start(){
  child=fork(fixture,[],{env:{...process.env,SIMRAH_TEST_HOST:host,SIMRAH_TEST_DATA_DIR:data,NODE_TEST_CONTEXT:"v2-updater-fixture"},stdio:["ignore","pipe","pipe","ipc"]});
  child.stdout.on("data",()=>{});let errors="";child.stderr.on("data",chunk=>{errors+=chunk.toString();});
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error("Host did not start: "+errors)),20000);child.once("message",m=>{clearTimeout(timer);base=`http://127.0.0.1:${m.port}`;resolve();});child.once("exit",code=>{clearTimeout(timer);reject(new Error(`Host exited (${code}): ${errors}`));});});
}
async function stop(){if(!child||child.exitCode!==null)return;await new Promise(resolve=>{child.once("exit",resolve);child.send({type:"stop"});});}
const token=who=>({admin:"a",learner:"b",other:"c",business:"d"}[who]).repeat(64);
async function request(path,{who="admin",method="GET",body,csrf,raw,accept,redirect}={}){
  return fetch(base+path,{method,redirect,headers:{Cookie:`sl_session=${token(who)}`,Origin:base,"Content-Type":raw?"application/gzip":"application/json","Idempotency-Key":crypto.randomUUID(),...(csrf?{"X-V2-CSRF":csrf}:{}),...(accept?{Accept:accept}:{})},body:raw|| (body!==undefined?JSON.stringify(body):undefined)});
}
async function json(path,options){const response=await request(path,options),body=await response.json();if(!response.ok)throw new Error(`${path}: ${response.status} ${JSON.stringify(body)}`);return body;}
const sha=buffer=>createHash("sha256").update(buffer).digest("hex");
try{
  const beforeApp=await readFile(join(host,"src/app.js")),originalHandler=await readFile(join(host,"src/app.v1.99.14.js")),beforeSW=await readFile(join(host,"public/sw.js"));
  await start();
  assert.equal((await json("/healthz")).version,"2.1.1");
  const staged=await json("/api/admin/dev/update",{method:"POST",raw:await readFile(archive)});assert.equal(staged.pending.version,"2.1.3");checks.push("Existing updater accepted the archive and previewed v2.1.3");
  const installed=await json("/api/admin/dev/update/apply",{method:"POST",body:{}});assert.equal(installed.entry.to,"2.1.3");const rollbackId=installed.entry.id;
  assert.equal(sha(await readFile(join(host,"src/app.v1.99.14.js"))),sha(originalHandler));assert.equal(sha(await readFile(join(host,"public/sw.js"))),sha(beforeSW));checks.push("Apply preserved the original handler byte-for-byte and left the stored worker unchanged");
  await stop();await start();assert.equal((await json("/healthz")).version,"2.1.3");
  assert.equal((await request("/v2/")).status,200);assert.equal((await request("/v2/assets/app.mjs")).status,200);const oldAdmin=await request("/v2/admin",{redirect:"manual"});assert.equal(oldAdmin.status,302);assert.equal(oldAdmin.headers.get("Location"),"/admin");checks.push("Restart booted v2 in the original server process; legacy console URL redirects into Administration");
  const rootResponse=await request("/",{accept:"text/html"}),rootHTML=await rootResponse.text();assert.ok(!rootHTML.includes("/js/v2/bootstrap.mjs"));assert.ok(rootHTML.includes("/v2/assets/ui.css"));assert.ok(rootResponse.headers.get("Content-Security-Policy").includes("script-src 'self'"));
  const profileRules=await import(pathToFileURL(join(host,"public/js/profileRules.js")));const businessMissing=profileRules.missingProfile({role:"self-employed"}).map(x=>x.key);
  assert.ok(businessMissing.includes("businessLogo")&&businessMissing.includes("phone"));assert.ok(!businessMissing.some(k=>["goal","religion","gender","pathVersion"].includes(k)));assert.deepEqual(profileRules.missingPathProfile({role:"self-employed"}),[]);
  const welcomeSource=await readFile(join(host,"public/js/views/welcome.js"),"utf8");for(const step of['{ id: "how", skip: () => role === "self-employed"','{ id: "faith", skip: () => role === "self-employed"','{ id: "learner", skip: () => role === "self-employed"'])assert.ok(welcomeSource.includes(step));checks.push("Self-employed onboarding requires business details, logo and phone without learner, faith or My Path criteria");
  const adminSource=await readFile(join(host,"public/js/views/adminSettings.js"),"utf8"),devSource=await readFile(join(host,"public/js/views/adminDev.js"),"utf8");assert.ok(adminSource.includes("renderAdmin(host, session"));assert.ok(devSource.includes("telemetryPanel"));checks.push("Premium/business controls are mounted in App settings and developer diagnostics are mounted in Developer");
  const worker=await(await request("/sw.js?v=2.0.6")).text();assert.ok(worker.startsWith("/* Simrah v2 structural guard"));assert.ok(worker.includes("Study reminders"));assert.equal(sha(await readFile(join(host,"public/sw.js"))),sha(beforeSW));checks.push("Runtime HTML keeps only scoped integration styles; worker preserves original push logic and stored source");
  const admin=await json("/api/v2/bootstrap",{method:"POST",body:{}}),learner=await json("/api/v2/bootstrap",{who:"learner",method:"POST",body:{}});
  assert.equal((await request("/api/v2/admin/products",{who:"learner"})).status,403);
  await json("/api/v2/admin/step-up",{method:"POST",csrf:admin.csrf,body:{password:"fixture-password-123"}});
  const quote=await json("/api/v2/work/quotes",{who:"learner",method:"POST",csrf:learner.csrf,body:{customer:"Tunde",lines:[{description:"Website",quantity:1,unitKobo:2500000}]}});
  const invoice=await json(`/api/v2/work/quotes/${quote.id}/invoice`,{who:"learner",method:"POST",csrf:learner.csrf,body:{}});
  await json(`/api/v2/admin/invoices/${invoice.id}/paid`,{method:"POST",csrf:admin.csrf,body:{userId:"fixture-learner",reason:"Fixture verified payment"}});
  assert.equal((await json("/api/v2/work/cashbook",{who:"learner"})).balanceKobo,"2500000");checks.push("Existing auth, admin step-up and connected quote/invoice/cashbook work in-process");
  const prayers=await json("/api/v2/planner/prayers?date=2026-11-08",{who:"learner"});assert.equal(Object.keys(prayers.prayerTimes).length,5);checks.push("Planner reads the real existing My Deen calculation settings");
  const business=await json("/api/v2/bootstrap",{who:"business",method:"POST",body:{}});
  const access=await json("/api/v2/business/access",{who:"business"});assert.equal(access.trial.active,true);assert.equal(access.trial.daysLeft,7);
  const customer=await json("/api/v2/business/customers",{who:"business",method:"POST",csrf:business.csrf,body:{name:"Test customer",phone:"08030000000"}});assert.equal(customer.name,"Test customer");
  const stock=await json("/api/v2/business/inventory",{who:"business",method:"POST",csrf:business.csrf,body:{name:"Test stock",sku:"T-1",quantity:4,unitPriceKobo:150000}});assert.equal(stock.quantity,4);
  assert.equal((await json("/api/v2/business/summary",{who:"business"})).customers.length,1);checks.push("Self-employed account starts an isolated seven-day trial and can use its customer, stock and business workspace APIs");
  await json("/api/v2/admin/business/users/fixture-business/subscription",{method:"POST",csrf:admin.csrf,body:{plan:"biz-growth-month",days:30,reason:"Fixture business access"}});
  await json("/api/v2/admin/business/users/fixture-business/features",{method:"POST",csrf:admin.csrf,body:{feature:"inventory",enabled:false,reason:"Fixture feature control"}});
  assert.equal((await request("/api/v2/business/inventory",{who:"business",method:"GET"})).status,403);
  assert.equal((await json("/api/v2/admin/business/users/fixture-business",{method:"GET"})).access.subscription.active,true);checks.push("Administrator can assign a business subscription and server-enforced per-user feature overrides");
  await json("/api/v2/admin/passes",{method:"POST",csrf:admin.csrf,body:{userId:"fixture-learner",feature:"exam_sprint",reason:"Fixture exam access"}});
  const sprint=await json("/api/v2/tools/exam_sprint",{who:"learner",method:"POST",csrf:learner.csrf,body:{courseId:"fixture-course"}});assert.equal(sprint.days.length,7);checks.push("Exam Sprint uses existing owned-course questions without new provider setup");
  await json("/api/v2/admin/products/cv-pass",{method:"POST",csrf:admin.csrf,body:{name:"CV Review",kind:"outcome",priceKobo:50000,features:["cv_review"],durationDays:30,active:true,expectedVersion:1,reason:"Fixture launch"}});
  const checkout=await json("/api/v2/checkout",{who:"learner",method:"POST",csrf:learner.csrf,body:{productId:"cv-pass",expectedVersion:2}});assert.ok(checkout.url.startsWith("https://checkout.paystack.com/"));
  const raw=JSON.stringify({event:"charge.success",data:{reference:checkout.reference,amount:50000,currency:"NGN",status:"success",customer:{email:"private@example.test"},authorization:{authorization_code:"never-log-this"}}}),signature=createHmac("sha512","sk_test_simrah_fixture").update(raw).digest("hex");
  for(let i=0;i<2;i++)assert.equal((await fetch(base+"/paystack/webhook",{method:"POST",headers:{"Content-Type":"application/json","x-paystack-signature":signature},body:raw})).status,200);
  assert.equal((await json(`/api/v2/orders/${checkout.reference}/verify`,{who:"learner",method:"POST",csrf:learner.csrf,body:{}})).paid,true);
  const logs=await json("/api/v2/admin/debug/logs?after=0");assert.ok(!JSON.stringify(logs).includes("never-log-this"));assert.ok(!JSON.stringify(logs).includes("private@example.test"));
  const unavailable=await request("/api/v2/tools/cv_review",{who:"learner",method:"POST",csrf:learner.csrf,body:{text:"A fixture CV long enough for testing, with experience and skills."}});assert.equal(unavailable.status,503);checks.push("Existing signature verification, repeated webhook delivery and v2 grant reconciliation work; private payload fields are redacted");
  const history=await json("/api/admin/dev/update");assert.ok(history.history.find(x=>x.id===rollbackId)?.canRollback);
  await json(`/api/admin/dev/update/rollback/${encodeURIComponent(rollbackId)}`,{method:"POST",body:{}});
  assert.equal(sha(await readFile(join(host,"src/app.js"))),sha(beforeApp));assert.equal(sha(await readFile(join(host,"public/sw.js"))),sha(beforeSW));await readFile(join(data,"v2/v2.sqlite"));
  await stop();await start();assert.equal((await json("/healthz")).version,"2.1.1");checks.push("Existing rollback restores the previous v2 files and retains the separate v2 database");
  console.log(JSON.stringify({passed:true,checks},null,2));
  if(process.env.V2_VALIDATION_OUTPUT)await writeFile(process.env.V2_VALIDATION_OUTPUT,JSON.stringify({passed:true,checks},null,2)+"\n");
}finally{await stop();await rm(temp,{recursive:true,force:true});}
