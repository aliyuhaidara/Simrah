import { totalLines, kobo } from "../shared/money.mjs";
import { Fault, uid, now } from "./store.mjs";
import { text } from "./security.mjs";
export function workService(store) {
  const ownInvoice = (owner, id) => {
    const invoice = store.get("SELECT * FROM v2_invoices WHERE id=? AND user_id=?", id, owner);
    if (!invoice) throw new Fault(404, "Invoice not found.");
    // Each invoice is bounded at MAX_KOBO; payment sums are checked before insertion.
    const paid = store.get("SELECT COALESCE(SUM(amount_kobo),0) AS n FROM v2_cash_entries WHERE invoice_id=?", id).n;
    return { ...invoice, lines: JSON.parse(invoice.lines), paidKobo: paid, remainingKobo: invoice.total_kobo-paid, status: paid === invoice.total_kobo ? "paid" : paid ? "partial" : "unpaid" };
  };
  return {
    createQuote(user, input, operationId) {
      const customer = text(input.customer,"customer",100), amounts = totalLines(input.lines);
      return store.once(user.id, operationId, { action:"quote",customer,...amounts }, () => {
        const id = uid(); store.run("INSERT INTO v2_quotes VALUES(?,?,?,?,?,?,?)", id,user.id,customer,JSON.stringify(amounts.lines),amounts.totalKobo,"NGN",now());
        store.audit(user.id,"quote.create",id,"User created quotation",{ totalKobo:amounts.totalKobo });
        return { id,customer,...amounts,currency:"NGN" };
      });
    },
    issueInvoice(user, quoteId, operationId) {
      return store.once(user.id, operationId, { action:"issue",quoteId }, () => {
        const quote = store.get("SELECT * FROM v2_quotes WHERE id=? AND user_id=?",quoteId,user.id);
        if (!quote) throw new Fault(404,"Quotation not found.");
        const existing = store.get("SELECT id FROM v2_invoices WHERE quote_id=?",quote.id);
        if (existing) return ownInvoice(user.id,existing.id);
        const id = uid(); store.run("INSERT INTO v2_invoices VALUES(?,?,?,?,?,?,?,?)",id,user.id,quote.id,quote.customer,quote.lines,quote.total_kobo,quote.currency,now());
        store.audit(user.id,"invoice.issue",id,"User issued invoice",{ quoteId });
        return ownInvoice(user.id,id);
      });
    },
    invoice: ownInvoice,
    list(user) { return store.all("SELECT id FROM v2_invoices WHERE user_id=? ORDER BY created_at DESC LIMIT 100",user.id).map(row => ownInvoice(user.id,row.id)); },
    payment(actor, ownerId, invoiceId, amountKobo, reason, operationId) {
      reason = text(reason,"payment reference/reason",400);
      if (amountKobo !== undefined) kobo(amountKobo,{positive:true});
      return store.once(actor.id,operationId,{ action:"payment",ownerId,invoiceId,amountKobo:amountKobo??null,reason },() => {
        const invoice = ownInvoice(ownerId,invoiceId), amount = amountKobo ?? invoice.remainingKobo;
        if (amount === 0) return invoice;
        if (amount > invoice.remainingKobo) throw new Fault(409,"Payment exceeds the invoice balance.");
        store.run("INSERT INTO v2_cash_entries VALUES(?,?,?,?,?,?,?,?,?)",uid(),ownerId,invoiceId,amount,"in","payment",reason,actor.id,now());
        store.audit(actor.id,"invoice.payment",invoiceId,reason,{ ownerId,amountKobo:amount });
        return ownInvoice(ownerId,invoiceId);
      });
    },
    cash(actor, ownerId, input, operationId, adjustment=false) {
      kobo(input.amountKobo,{positive:true});
      if (!["in","out"].includes(input.direction)) throw new Fault(400,"Choose inflow or outflow.");
      const note = text(input.note,"entry note",400);
      return store.once(actor.id,operationId,{ action:adjustment?"adjustment":"cash",ownerId,amountKobo:input.amountKobo,direction:input.direction,note },() => {
        const id=uid(); store.run("INSERT INTO v2_cash_entries VALUES(?,?,NULL,?,?,?,?,?,?)",id,ownerId,input.amountKobo,input.direction,adjustment?"adjustment":"cash",note,actor.id,now());
        store.audit(actor.id,adjustment?"cash.adjust":"cash.create",id,note,{ ownerId,amountKobo:input.amountKobo,direction:input.direction });
        return { id,amountKobo:input.amountKobo,direction:input.direction };
      });
    },
    cashbook(user) {
      // Aggregate with BigInt so a long-lived business never silently loses precision.
      let balance=0n;
      for (const entry of store.all("SELECT amount_kobo,direction FROM v2_cash_entries WHERE user_id=?",user.id)) balance += BigInt(entry.amount_kobo)*(entry.direction==="in"?1n:-1n);
      return { balanceKobo: balance.toString(), integerEncoding:"decimal-string-for-unbounded-aggregate", entries:store.all("SELECT * FROM v2_cash_entries WHERE user_id=? ORDER BY created_at DESC LIMIT 100",user.id) };
    }
  };
}
