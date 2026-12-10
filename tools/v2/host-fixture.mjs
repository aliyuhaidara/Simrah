// TEST FIXTURE ONLY. Runs exclusively against a copied host and throwaway data.
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
if(!process.env.SIMRAH_TEST_HOST||!process.env.SIMRAH_TEST_DATA_DIR||!process.send)throw new Error("Use validate-updater.mjs; never run this fixture against production.");
process.env.DATA_DIR=process.env.SIMRAH_TEST_DATA_DIR;process.env.APP_ORIGIN="";process.env.PORT="0";process.env.HOST="127.0.0.1";process.env.NODE_ENV="test";process.env.BILLING="on";process.env.PAYSTACK_SECRET_KEY="sk_test_simrah_fixture";
const realFetch=globalThis.fetch,transactions=new Map();
globalThis.fetch=async(input,init)=>{
  const url=String(input);
  if(url==="https://api.paystack.co/transaction/initialize"){
    const data=JSON.parse(init.body);transactions.set(data.reference,data);return Response.json({status:true,data:{authorization_url:"https://checkout.paystack.com/simrah-fixture",reference:data.reference}});
  }
  if(url.startsWith("https://api.paystack.co/transaction/verify/")){
    const reference=decodeURIComponent(url.split("/").at(-1)),tx=transactions.get(reference);
    if(!tx)return Response.json({status:false,message:"Unknown fixture transaction"},{status:404});
    return Response.json({status:true,data:{reference,amount:tx.amount,currency:tx.currency,status:"success",domain:"test",paid_at:new Date().toISOString(),metadata:tx.metadata}});
  }
  return realFetch(input,init);
};
const root=process.env.SIMRAH_TEST_HOST,from=rel=>import(pathToFileURL(resolve(root,rel)));
const app=await from("src/app.js"),server=app.start();
await new Promise(resolve=>server.listening?resolve():server.once("listening",resolve));
const {db,now}=await from("src/db.js"),{hashPassword,sha256}=await from("src/auth.js");
const hash=await hashPassword("fixture-password-123");
for(const[id,role,token,profile]of[["fixture-admin","admin","a".repeat(64),{role:"professional",religion:"islam",onboarded:true}],["fixture-learner","learner","b".repeat(64),{role:"professional",religion:"islam",jobTitle:"Designer",onboarded:true}],["fixture-other","learner","c".repeat(64),{role:"professional",religion:"islam",onboarded:true}],["fixture-business","learner","d".repeat(64),{role:"self-employed",religion:"islam",businessName:"Test Business",onboarded:true}]]){
  db.run("INSERT OR IGNORE INTO users(id,email,name,password_hash,role,profile,created_at) VALUES(?,?,?,?,?,?,?)",id,`${id}@example.test`,id,hash,role,JSON.stringify(profile),now());
  db.run("INSERT OR REPLACE INTO sessions(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)",sha256(token),id,new Date(Date.now()+3600000).toISOString(),now());
}
db.run("INSERT OR IGNORE INTO packs(id,user_id,title,status,created_at,updated_at) VALUES(?,?,?,'ready',?,?)","fixture-course","fixture-learner","Fixture mathematics",now(),now());
db.run("INSERT OR IGNORE INTO questions(id,topic_id,pack_id,type,prompt,answer,explanation,created_at) VALUES(?,?,?,?,?,?,?,?)","fixture-question","fixture-topic","fixture-course","written","What is 2+2?","4","Add two pairs.",now());
process.send({port:server.address().port});
process.on("message",async message=>{
  if(message.type==="stop"){server.close(()=>process.exit(0));setTimeout(()=>process.exit(1),5000).unref();}
});
