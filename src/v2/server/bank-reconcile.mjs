import {Fault,now,uid,digest as hashValue} from "./store.mjs";
import {text} from "./security.mjs";
import {kobo} from "../shared/money.mjs";

const validDate=value=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(`${value}T00:00:00Z`))&&new Date(`${value}T00:00:00Z`).toISOString().slice(0,10)===value;
const daysBetween=(a,b)=>Math.floor((Date.parse(`${b}T00:00:00Z`)-Date.parse(`${a}T00:00:00Z`))/86400000);
export function importBankStatement(store,user,input,opId){
  const accountName=text(input.accountName,"bank account name",100),fileName=text(input.fileName,"statement file name",160),digest=text(input.digest,"statement digest",100);
  if(!/^[a-f0-9]{64}$/i.test(digest))throw new Fault(400,"The statement checksum is invalid.");
  if(!Array.isArray(input.transactions)||!input.transactions.length||input.transactions.length>10000)throw new Fault(400,"Provide 1 to 10,000 reviewed bank transactions.");
  const transactions=input.transactions.map((row,i)=>{
    if(!validDate(row.date))throw new Fault(400,`Transaction ${i+1} has an invalid date.`);
    const description=text(row.description||`Statement row ${i+1}`,"transaction description",300);
    const amountKobo=kobo(row.amountKobo,{positive:true});
    const direction=row.direction;if(!["in","out"].includes(direction))throw new Fault(400,`Transaction ${i+1} needs an inflow or outflow direction.`);
    const balanceKobo=row.balanceKobo===null||row.balanceKobo===undefined||row.balanceKobo===""?null:kobo(row.balanceKobo,{signed:true});
    return{date:row.date,description,amountKobo,direction,balanceKobo,rowNumber:i+1};
  });
  const start=transactions.reduce((m,x)=>x.date<m?x.date:m,transactions[0].date),end=transactions.reduce((m,x)=>x.date>m?x.date:m,transactions[0].date);
  if(daysBetween(start,end)<89)throw new Fault(422,"Upload statement data covering at least 90 days (three months). Your file is not stored; only reviewed transaction rows are kept.",{code:"STATEMENT_PERIOD_TOO_SHORT",periodStart:start,periodEnd:end});
  return store.once(user.id,opId,{action:"bank.statement.import",accountName,fileName,digest,reviewedRowsDigest:hashValue(transactions),count:transactions.length,start,end},()=>{
    const prior=store.get("SELECT id,transaction_count FROM v2_bank_uploads WHERE user_id=? AND digest=?",user.id,digest);
    if(prior)return{uploadId:prior.id,duplicate:true,transactionCount:prior.transaction_count};
    const uploadId=uid(),at=now();
    store.run("INSERT INTO v2_bank_uploads VALUES(?,?,?,?,?,?,?,?,?)",uploadId,user.id,accountName,fileName,digest,start,end,transactions.length,at);
    const from=Date.parse(`${start}T00:00:00Z`)-4*86400000,to=Date.parse(`${end}T23:59:59Z`)+4*86400000;
    const cash=store.all("SELECT id,amount_kobo,direction,created_at FROM v2_cash_entries WHERE user_id=? AND created_at BETWEEN ? AND ?",user.id,from,to);
    const already=new Set(store.all("SELECT matched_cash_id FROM v2_bank_transactions WHERE user_id=? AND matched_cash_id IS NOT NULL",user.id).map(x=>x.matched_cash_id));
    let matched=0;
    for(const tx of transactions){
      const target=Date.parse(`${tx.date}T12:00:00Z`);
      const candidates=cash.filter(c=>!already.has(c.id)&&Number(c.amount_kobo)===tx.amountKobo&&c.direction===tx.direction&&Math.abs(c.created_at-target)<=3*86400000).sort((a,b)=>Math.abs(a.created_at-target)-Math.abs(b.created_at-target));
      const found=candidates[0]||null;if(found){already.add(found.id);matched++;}
      store.run("INSERT INTO v2_bank_transactions(id,user_id,upload_id,row_number,transaction_date,description,amount_kobo,direction,balance_kobo,matched_cash_id,match_status) VALUES(?,?,?,?,?,?,?,?,?,?,?)",uid(),user.id,uploadId,tx.rowNumber,tx.date,tx.description,tx.amountKobo,tx.direction,tx.balanceKobo,found?.id||null,found?"matched":"unmatched");
    }
    store.audit(user.id,"business.bank_statement.import",uploadId,"Statement parsed and reconciled",{accountName,fileName,periodStart:start,periodEnd:end,transactionCount:transactions.length,matched,unmatched:transactions.length-matched});
    return{uploadId,duplicate:false,accountName,periodStart:start,periodEnd:end,transactionCount:transactions.length,matched,unmatched:transactions.length-matched,importedAt:at};
  });
}
export function listBankStatements(store,user){
  const uploads=store.all("SELECT id,account_name,file_name,period_start,period_end,transaction_count,imported_at FROM v2_bank_uploads WHERE user_id=? ORDER BY imported_at DESC LIMIT 50",user.id);
  return{uploads:uploads.map(u=>({...u,...store.get("SELECT SUM(CASE WHEN match_status='matched' THEN 1 ELSE 0 END) matched,SUM(CASE WHEN match_status='unmatched' THEN 1 ELSE 0 END) unmatched FROM v2_bank_transactions WHERE user_id=? AND upload_id=?",user.id,u.id)}))};
}
export function bankStatementRows(store,user,uploadId){
  const upload=store.get("SELECT id,account_name,file_name,period_start,period_end,transaction_count,imported_at FROM v2_bank_uploads WHERE id=? AND user_id=?",uploadId,user.id);
  if(!upload)throw new Fault(404,"Statement not found.");
  return{upload,transactions:store.all("SELECT transaction_date,description,amount_kobo,direction,balance_kobo,matched_cash_id,match_status FROM v2_bank_transactions WHERE user_id=? AND upload_id=? ORDER BY transaction_date,row_number",user.id,uploadId)};
}
