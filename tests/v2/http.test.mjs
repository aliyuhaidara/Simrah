import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {once} from "node:events";
import {openStore,now} from "../../src/v2/server/store.mjs";
import {createHandler} from "../../src/v2/server/http.mjs";
import {paymentService,observeExistingWebhook} from "../../src/v2/server/payments.mjs";
import {seedProducts} from "../../src/v2/server/products.mjs";
async function setup(t){
  const store=openStore(":memory:");seedProducts(store);
  const users={learner:{id:"learner",name:"Learner",email:"u@example.test",role:"learner",sessionKey:"learner-session",expiresAt:now()+3600000},admin:{id:"admin",name:"Admin",email:"a@example.test",role:"admin",isDeveloper:true,sessionKey:"admin-session",expiresAt:now()+3600000}};
  const auth={authenticate:req=>users[req.headers["x-test-user"]],verifyStepUp:async(_,pw)=>pw==="correct-password",userExists:id=>Object.hasOwn(users,id)};
  const config={origin:"https://study.example.test",environment:"production",legacyOrigin:"http://127.0.0.1:3000",allowBypass:false,paymentMode:"test"};
  const server=createServer(createHandler({store,auth,payments:paymentService(store,null),config}));server.listen(0,"127.0.0.1");await once(server,"listening");
  const base=`http://127.0.0.1:${server.address().port}`;
  t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));store.close();});
  const request=async(path,{user="learner",method="GET",body,csrf,origin=config.origin,operation="operation-id-0000001"}={})=>fetch(base+path,{method,headers:{"x-test-user":user,Origin:origin,"Content-Type":"application/json","X-V2-CSRF":csrf||"","Idempotency-Key":operation},body:body?JSON.stringify(body):undefined});
  return{store,request,base};
}
test("HTTP auth, CSRF, roles, step-up, owner partition and 402 metadata fail closed",async t=>{
  const {request}=await setup(t);
  assert.equal((await request("/api/v2/session",{user:"none"})).status,401);
  const learner=await(await request("/api/v2/session")).json();
  assert.equal((await request("/api/v2/work/quotes",{method:"POST",body:{}})).status,403);
  assert.equal((await request("/api/v2/work/quotes",{method:"POST",csrf:learner.csrf,origin:"https://evil.test",body:{}})).status,403);
  assert.equal((await request("/api/v2/admin/products")).status,403);
  let res=await request("/api/v2/tools/cv_review",{method:"POST",csrf:learner.csrf,body:{documentId:"owned"}});assert.equal(res.status,402);assert.equal((await res.json()).checkout.provider,"paystack");
  assert.equal((await request("/api/v2/sync",{method:"POST",csrf:learner.csrf,body:{id:"operation-offline-1234",ownerId:"admin",type:"cash",payload:{amountKobo:100,direction:"in",note:"x"}}})).status,403);
  const admin=await(await request("/api/v2/session",{user:"admin"})).json();
  assert.equal((await request("/api/v2/admin/passes",{user:"admin",method:"POST",csrf:admin.csrf,body:{}})).status,403);
  assert.equal((await request("/api/v2/admin/step-up",{user:"admin",method:"POST",csrf:admin.csrf,body:{password:"correct-password"}})).status,200);
  assert.equal((await request("/api/v2/admin/passes",{user:"admin",method:"POST",csrf:admin.csrf,body:{userId:"learner",feature:"cv_review",reason:"Support adjustment"}})).status,201);
});
test("offline replay is exactly-once and progress conflicts are visible",async t=>{
  const {request,store}=await setup(t),s=await(await request("/api/v2/session")).json();
  const cash={id:"offline-cash-0000001",ownerId:"learner",type:"cash",payload:{amountKobo:1250,direction:"in",note:"Cash sale"}};
  for(let i=0;i<2;i++)assert.equal((await request("/api/v2/sync",{method:"POST",csrf:s.csrf,body:cash})).status,200);
  assert.equal(store.get("SELECT COUNT(*) AS n FROM v2_cash_entries").n,1);
  assert.equal((await request("/api/v2/sync",{method:"POST",csrf:s.csrf,body:{...cash,payload:{...cash.payload,amountKobo:1300}}})).status,409);
  const progress={id:"offline-progress-001",ownerId:"learner",type:"progress",payload:{resource:"v2:task:algebra",percent:50,expectedVersion:0}};
  assert.equal((await request("/api/v2/sync",{method:"POST",csrf:s.csrf,body:progress})).status,200);
  assert.equal((await request("/api/v2/sync",{method:"POST",csrf:s.csrf,body:{...progress,id:"offline-progress-002"}})).status,409);
});
test("webhook observer forwards exact bytes/signature and persists only redacted accepted fields",async t=>{
  const store=openStore(":memory:");let received,signature;
  const legacy=createServer(async(req,res)=>{const chunks=[];for await(const c of req)chunks.push(c);received=Buffer.concat(chunks);signature=req.headers["x-paystack-signature"];res.writeHead(signature==="valid-test-signature"?200:401);res.end('{"ok":true}');});legacy.listen(0,"127.0.0.1");await once(legacy,"listening");
  const observer=createServer((req,res)=>observeExistingWebhook(req,res,{store,legacyOrigin:`http://127.0.0.1:${legacy.address().port}`}).catch(()=>{res.writeHead(500);res.end();}));observer.listen(0,"127.0.0.1");await once(observer,"listening");
  t.after(async()=>{for(const server of[observer,legacy]){server.closeAllConnections();await new Promise(r=>server.close(r));}store.close();});
  const body=Buffer.from('{ "event": "charge.success", "data": {"amount": 50000,"currency":"NGN","reference":"a-ref","customer":{"email":"private@example.test"},"authorization":{"authorization_code":"SECRET"}} }');
  const base=`http://127.0.0.1:${observer.address().port}`;
  assert.equal((await fetch(base,{method:"POST",body,headers:{"x-paystack-signature":"valid-test-signature"}})).status,200);
  assert.deepEqual(received,body);assert.equal(signature,"valid-test-signature");
  const log=store.get("SELECT payload FROM v2_webhook_logs").payload;assert.ok(!log.includes("private"));assert.ok(!log.includes("SECRET"));assert.ok(log.includes("50000"));
  await fetch(base,{method:"POST",body,headers:{"x-paystack-signature":"bad"}});assert.equal(JSON.parse(store.get("SELECT payload FROM v2_webhook_logs ORDER BY id DESC LIMIT 1").payload).event,"rejected");
});
