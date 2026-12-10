import test from "node:test";
import assert from "node:assert/strict";
import {parseNaira,totalLines,kobo,formatKobo,MAX_KOBO} from "../../src/v2/shared/money.mjs";
import {parseInvoice} from "../../src/v2/shared/invoice-parser.mjs";
import {scheduleDay} from "../../src/v2/shared/planner.mjs";
import {openStore,now} from "../../src/v2/server/store.mjs";
import {workService} from "../../src/v2/server/work.mjs";
import {seedProducts,saveProduct,catalog,grantPass,createBypass,redeemBypass,revokeBypass,runPremium,releaseJob,eligibleGrant} from "../../src/v2/server/products.mjs";
import {paymentService} from "../../src/v2/server/payments.mjs";
const actor={id:"admin",role:"admin"},user={id:"learner",email:"learner@example.test"};
const op=n=>`operation-number-${String(n).padStart(4,"0")}`;
function db(t){const store=openStore(":memory:");t.after(()=>store.close());return store;}
test("money parses decimals with integer arithmetic and rejects ambiguous/unsafe values",()=>{
  assert.equal(parseNaira("₦25,000"),2500000);assert.equal(parseNaira("0.29"),29);assert.equal(formatKobo(29),"₦0.29");
  for(const value of["1,00","1.999","-5","1e9","Infinity","90000000000.01"])assert.throws(()=>parseNaira(value));
  assert.throws(()=>kobo(1.5));assert.throws(()=>totalLines([{description:"x",quantity:2,unitKobo:MAX_KOBO}]));
});
test("invoice grammar is narrow, rejects ambiguous amounts and requires confirmation",()=>{
  const out=parseInvoice("Invoice Tunde ₦25,000 for website fix");assert.equal(out.totalKobo,2500000);assert.equal(out.customer,"Tunde");assert.equal(out.needsConfirmation,true);
  assert.equal(parseInvoice("Invoice Tunde ₦2,50 for design").ok,false);assert.equal(parseInvoice("Pay Tunde something").ok,false);
});
const day={date:"2026-11-08",timeZone:"Africa/Lagos",prayerTimes:{fajr:"05:10",dhuhr:"12:25",asr:"15:30",maghrib:"18:10",isha:"19:20"}};
test("planner produces collision-free windows and reports fixed conflicts and no-space jobs",()=>{
  const plan=scheduleDay({...day,dayStart:"08:00",dayEnd:"20:00",commitments:[{id:"meeting",start:"12:20",end:"13:30"}],routines:[{id:"first",duration:60,earliest:"12:00",latest:"15:30"},{id:"impossible",duration:300,earliest:"18:00",latest:"20:00"}]});
  assert.equal(plan.scheduled[0].start,810);assert.equal(plan.unscheduled[0].id,"impossible");assert.ok(plan.fixedConflicts.some(x=>x.includes("dhuhr")&&x.includes("meeting")));
  const overlaps=(a,b)=>a.start<b.end&&b.start<a.end;
  for(const placed of plan.scheduled)for(const fixed of[...plan.prayers,...plan.commitments])assert.equal(overlaps(placed,fixed),false);
  assert.throws(()=>scheduleDay({...day,timeZone:"invalid"}));assert.throws(()=>scheduleDay({...day,date:"2026-02-30"}));
});
test("planner respects every routine window across a dense deterministic workload",()=>{
  const routines=Array.from({length:80},(_,i)=>({id:`r${i}`,duration:5+(i%6)*5,earliest:360+(i%7)*30,latest:1200+(i%3)*30,priority:i%5}));
  const plan=scheduleDay({...day,routines});
  const all=[...plan.prayers,...plan.scheduled];
  for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++)assert.ok(all[i].end<=all[j].start||all[j].end<=all[i].start);
  for(const placed of plan.scheduled){const job=routines.find(x=>x.id===placed.id);assert.ok(placed.start>=job.earliest&&placed.end<=job.latest);}
});
test("quote→invoice→ledger is atomic, owned, append-only and replay-safe",t=>{
  const store=db(t),work=workService(store);
  const q=work.createQuote(user,{customer:"Tunde",lines:[{description:"Website",quantity:1,unitKobo:2500000}]},op(1));
  assert.equal(work.createQuote(user,{customer:"Tunde",lines:[{description:"Website",quantity:1,unitKobo:2500000}]},op(1)).id,q.id);
  const invoice=work.issueInvoice(user,q.id,op(2));assert.equal(work.issueInvoice(user,q.id,op(3)).id,invoice.id);
  assert.throws(()=>work.invoice("other",invoice.id),e=>e.status===404);
  work.payment(user,user.id,invoice.id,1000000,"bank ref 1",op(4));work.payment(user,user.id,invoice.id,1000000,"bank ref 1",op(4));
  assert.equal(work.invoice(user.id,invoice.id).paidKobo,1000000);
  assert.throws(()=>work.payment(user,user.id,invoice.id,2000000,"overpay",op(5)),e=>e.status===409);
  const paid=work.payment(actor,user.id,invoice.id,undefined,"Verified cash payment",op(6));assert.equal(paid.status,"paid");assert.equal(work.cashbook(user).balanceKobo,"2500000");
  assert.throws(()=>store.run("UPDATE v2_cash_entries SET amount_kobo=1"));assert.throws(()=>store.run("DELETE FROM v2_audit"));
});
test("pass use is atomic; successful duplicate requests return their saved result",async t=>{
  const store=db(t);grantPass(store,actor,{userId:user.id,feature:"cv_review",reason:"Support concession"},op(10));
  let calls=0;const execute=async()=>({score:++calls});
  assert.deepEqual(await runPremium(store,user,"cv_review",{documentId:"owned"},op(11),execute),{score:1});
  assert.deepEqual(await runPremium(store,user,"cv_review",{documentId:"owned"},op(11),execute),{score:1});assert.equal(calls,1);
  await assert.rejects(runPremium(store,user,"cv_review",{},op(12),execute),e=>e.status===402);
  await assert.rejects(runPremium(store,user,"cv_review",{documentId:"different"},op(11),execute),e=>e.status===409);
});
test("concurrent consumption never spends one Outcome Pass twice; failures release it",async t=>{
  const store=db(t);grantPass(store,actor,{userId:user.id,feature:"business_kit",reason:"Pilot"},op(20));
  let resolve;const first=runPremium(store,user,"business_kit",{},op(21),()=>new Promise(r=>resolve=r));
  await assert.rejects(runPremium(store,user,"business_kit",{},op(22),async()=>({})),e=>e.status===402);
  resolve({ok:true});await first;
  grantPass(store,actor,{userId:user.id,feature:"business_kit",reason:"Retry"},op(23));
  await assert.rejects(runPremium(store,user,"business_kit",{},op(24),async()=>{throw new Error("provider down");}));
  assert.equal(eligibleGrant(store,user,"business_kit").remaining,1);
});
test("bypass is scoped, expiring, one-use and revocable; production creation fails",t=>{
  const store=db(t),config={environment:"staging",allowBypass:true,paymentMode:"test"};
  assert.throws(()=>createBypass(store,actor,{userId:user.id,feature:"cv_review",reason:"QA"},{...config,environment:"production"}),e=>e.status===403);
  const pass=createBypass(store,actor,{userId:user.id,feature:"cv_review",reason:"QA"},config);
  assert.throws(()=>redeemBypass(store,{id:"other"},pass.token,config),e=>e.status===403);
  const grant=redeemBypass(store,user,pass.token,config);assert.ok(grant.grantId);
  assert.throws(()=>redeemBypass(store,user,pass.token,config),e=>e.status===403);
  revokeBypass(store,actor,pass.id,"QA complete");assert.throws(()=>eligibleGrant(store,user,"cv_review"),e=>e.status===402);
  const expired=createBypass(store,actor,{userId:user.id,feature:"cv_review",reason:"Expiry test"},config);store.run("UPDATE v2_bypass SET expires_at=? WHERE id=?",now()-1,expired.id);
  assert.throws(()=>redeemBypass(store,user,expired.token,config),e=>e.status===403);
});
test("price versioning and payment snapshots survive price changes and duplicate delivery",async t=>{
  const store=db(t);seedProducts(store);
  saveProduct(store,actor,"cv-pass",{name:"CV",kind:"outcome",priceKobo:50000,features:["cv_review"],durationDays:30,active:true,expectedVersion:1,reason:"Launch"},op(30));
  let amount=50000,reference,order;
  const gateway={mode:"test",initialize:async o=>{order=o;reference=o.reference;return{authorization_url:"https://checkout.paystack.com/test"};},verify:async ref=>({reference:ref,amount,currency:"NGN",domain:"test",status:"success",paid_at:new Date().toISOString(),metadata:{namespace:"simrah.v2",orderId:order.id,ownerId:user.id}})};
  const payments=paymentService(store,gateway);
  await payments.checkout(user,{productId:"cv-pass",expectedVersion:2},op(31));
  saveProduct(store,actor,"cv-pass",{name:"CV",kind:"outcome",priceKobo:75000,features:["cv_review"],durationDays:30,active:true,expectedVersion:2,reason:"New price"},op(32));
  amount=75000;await assert.rejects(payments.reconcile(reference),e=>e.status===409);
  amount=50000;assert.equal((await payments.reconcile(reference)).paid,true);await payments.reconcile(reference);
  assert.equal(store.get("SELECT COUNT(*) AS n FROM v2_grants").n,1);assert.equal(store.get("SELECT amount_kobo FROM v2_orders").amount_kobo,50000);
  store.run("UPDATE v2_webhook_jobs SET revoke_requested=1 WHERE reference=?",reference);await payments.reconcile(reference);assert.throws(()=>eligibleGrant(store,user,"cv_review"),e=>e.status===402);
});
