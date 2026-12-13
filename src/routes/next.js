// v2.64 Simrah Next: the routes. Everything here answers 404 for a feature that is not on for the person (see
// src/simrahNext.js: not live until an administrator flips the switch; administrators can try everything first).
import { HttpError, readJson } from "../http.js";
import { localAsk, parseLedger, parsePay, parseRoutine } from "../../public/js/next/parse.js";
import {
  CARE, DISCOS, PERSONAS, adminPayments, checkinDue, dataPlans, debtReminder, familyCreate, familyJoin, familyLeave, familyOf,
  ledgerAdd, ledgerList, ledgerUndo, localCard, myPayments, nextAdmin, nextFor, nextOn, nextSettings, prefsOf, routineAdd,
  routineList, routineStop, saveNextAdmin, savePrefs, settle, startPay, tables,
} from "../simrahNext.js";

import { answerWord, bookCard, routinesCard, todayFor, wordCard } from "../nextDaily.js";

const tzOf = (v) => (typeof v === "string" && /^[A-Za-z_]+\/[A-Za-z_/+-]+$/.test(v) ? v.slice(0, 40) : "Africa/Lagos");

/**
 * Simrah Next's own answer to a message, without the AI, or null (the chat then carries on as before).
 * Used by the chat on the phone and by WhatsApp. Order: the trader's book, routines, payments, local information.
 */
export async function answerNext(user, text, { tz = "Africa/Lagos" } = {}) {
  const t = String(text || "").trim();
  if (!t) return null;
  if (/^undo\b/i.test(t) && nextOn("business", user)) {
    const last = ledgerList(user, { limit: 1 })[0];
    if (last && Date.now() - Date.parse(last.created_at) < 3600_000) { ledgerUndo(user, last.id); return { kind: "ledger", md: `Removed: ${last.kind} of ₦${Number(last.amount).toLocaleString("en-NG")}${last.item ? ` (${last.item})` : ""}.` }; }
  }
  // v2.72 the + menu's tools answer as cards in the chat
  if (/^(?:open )?my book\??$/i.test(t) && nextOn("business", user)) return { kind: "book", card: bookCard(user, tz) };
  if (/^(?:(?:the |today'?s )?word of the day|teach me a word|a word a day)\??$/i.test(t) && nextOn("dailyWord", user)) return { kind: "word", card: wordCard(user, tz) };
  if (nextOn("business", user)) {
    const e = parseLedger(t);
    if (e) return { kind: "ledger", card: ledgerAdd(user, e, { tz }) };
  }
  if (nextOn("routines", user)) {
    if (/^(?:my |show (?:my )?|list (?:my )?)(?:routines|reminders)\??$/i.test(t)) {
      const list = routineList(user);
      if (list.length) return { kind: "routines", list, card: routinesCard(user) };
      return { kind: "routines", list, md: list.length ? `**Your routines**\n\n${list.map((r) => `- ${r.text}: ${r.days ? r.when : new Date(r.once_at).toLocaleString("en-NG", { timeZone: r.tz || tz })}`).join("\n")}` : "You have no routines yet. Try: \"remind me every weekday at 6:30am to pray\"." };
    }
    const r = parseRoutine(t);
    if (r) return { kind: "routine", card: routineAdd(user, r, { tz }) };
  }
  if (nextOn("payments", user) || nextOn("transfers", user)) {
    const p = parsePay(t);
    if (p && ((p.kind === "transfer" && nextOn("transfers", user)) || (p.kind !== "transfer" && nextOn("payments", user)))) return { kind: "pay", pay: p };
  }
  if (nextOn("localInfo", user)) {
    const ask = localAsk(t);
    if (ask) { const card = await localCard(ask, { text: t, user }); if (card) return { kind: "local", card }; }
  }
  return null;
}

let banks = null;
export function registerNext(router, { requireUser, requireAdmin, adminLog }) {
  tables();
  const gate = (ctx, k) => { const user = requireUser(ctx); if (!nextOn(k, user)) throw new HttpError(404, "This isn't available yet."); return user; };

  router.get("/api/next", (ctx) => {
    const user = requireUser(ctx), n = nextFor(user), s = nextSettings();
    return {
      ...n, prefs: prefsOf(user.id), personas: Object.entries(PERSONAS).map(([id, p]) => ({ id, label: p.label, note: p.note })),
      checkin: checkinDue(user),
      passes: n.on.passes ? Object.entries(s.passes).filter(([, p]) => p.on !== false).map(([id, p]) => ({ id, label: p.label, days: p.days, price: p.price, family: !!p.family })) : [],
      discos: n.on.payments ? Object.entries(DISCOS).map(([id, d]) => ({ id, name: d[1] })) : [],
      fees: n.on.payments || n.on.transfers ? s.fees : null,
    };
  });
  router.put("/api/next/prefs", async (ctx) => { const user = requireUser(ctx); return { prefs: savePrefs(user.id, await readJson(ctx.req)) }; });

  // One message, answered by Simrah Next if it can (the phone calls this before the AI when any Next feature is on).
  router.post("/api/next/ask", async (ctx) => {
    const user = requireUser(ctx), b = await readJson(ctx.req);
    if (!Object.keys(nextFor(user).on).length) return { answer: null };
    return { answer: await answerNext(user, String(b.text || "").slice(0, 400), { tz: tzOf(b.tz) }) };
  });

  // v2.72 the Today card and the word of the day
  router.get("/api/next/today", (ctx) => { const user = gate(ctx, "today"); return todayFor(user, tzOf(ctx.url.searchParams.get("tz"))); });
  router.post("/api/next/word", async (ctx) => { const user = gate(ctx, "dailyWord"), b = await readJson(ctx.req); return answerWord(user, b.choice, tzOf(b.tz)); });

  // The trader's book
  router.get("/api/next/ledger", (ctx) => { const user = gate(ctx, "business"); return { rows: ledgerList(user) }; });
  router.post("/api/next/ledger", async (ctx) => {
    const user = gate(ctx, "business"), b = await readJson(ctx.req);
    const e = b.text ? parseLedger(String(b.text)) : { kind: b.kind, amount: Number(b.amount), item: b.item, who: b.who, qty: Number(b.qty) || null };
    if (!e || (!e.report && (!["sale", "expense", "owed", "owe", "repaid"].includes(e.kind) || !(e.amount > 0)))) throw new HttpError(400, "Write it like: sold 3 bags of rice for 45k.");
    return { card: ledgerAdd(user, e, { tz: tzOf(b.tz) }) };
  });
  router.delete("/api/next/ledger/:id", (ctx) => { const user = gate(ctx, "business"); return ledgerUndo(user, ctx.params.id); });
  router.post("/api/next/ledger/remind", async (ctx) => {
    const user = gate(ctx, "business"), b = await readJson(ctx.req);
    return { text: debtReminder(String(b.who || "").slice(0, 60), Number(b.amount) || 0, String(user.name || "").split(" ")[0]) };
  });

  // Routines
  router.get("/api/next/routines", (ctx) => { const user = gate(ctx, "routines"); return { list: routineList(user) }; });
  router.post("/api/next/routines", async (ctx) => {
    const user = gate(ctx, "routines"), b = await readJson(ctx.req);
    const r = parseRoutine(String(b.text || "")); if (!r) throw new HttpError(400, "Say it like: remind me every weekday at 6:30am to pray.");
    return { card: routineAdd(user, r, { tz: tzOf(b.tz) }) };
  });
  router.delete("/api/next/routines/:id", (ctx) => { const user = gate(ctx, "routines"); return routineStop(user, ctx.params.id); });

  // Wellbeing
  router.post("/api/next/checkin", async (ctx) => {
    const user = gate(ctx, "wellbeing"), b = await readJson(ctx.req);
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
    if (b.skip) { savePrefs(user.id, { lastCheck: day }); return { ok: true }; }
    if (b.off) { savePrefs(user.id, { checkins: false }); return { ok: true }; }
    const { MOODS, saveMood } = await import("../wellbeing.js");
    if (!MOODS[b.mood]) throw new HttpError(400, "Choose how you feel.");
    saveMood(user.id, b.mood); savePrefs(user.id, { lastCheck: day });
    return { reply: CARE[b.mood] || "Thank you for telling me." };
  });

  // Family
  router.get("/api/next/family", (ctx) => { const user = gate(ctx, "family"); return { family: familyOf(user) }; });
  router.post("/api/next/family", async (ctx) => {
    const user = gate(ctx, "family"), b = await readJson(ctx.req);
    if (b.action === "create") return { family: familyCreate(user, b.name) };
    if (b.action === "join") return { family: familyJoin(user, b.code) };
    if (b.action === "leave") return { family: familyLeave(user, "") };
    if (b.action === "remove") return { family: familyLeave(user, String(b.member || "")) };
    throw new HttpError(400, "Choose what to do.");
  });

  // Payments: bills, transfers, passes
  router.get("/api/next/pay/plans", async (ctx) => { gate(ctx, "payments"); const { servicePlans } = await import("../simrahNext.js"); return { plans: await servicePlans(String(ctx.url.searchParams.get("service") || ctx.url.searchParams.get("network") || "")) }; });
  router.get("/api/next/banks", async (ctx) => {
    gate(ctx, "transfers");
    if (!banks || Date.now() - banks.at > 86_400_000) { const { paystackCall } = await import("../paystack.js"); const list = await paystackCall("GET", "/bank?country=nigeria&perPage=200"); banks = { at: Date.now(), list: (list || []).map((x) => ({ code: x.code, name: x.name })).filter((x) => x.code) }; }
    return { banks: banks.list };
  });
  router.post("/api/next/pay/quote", async (ctx) => { const user = requireUser(ctx), b = await readJson(ctx.req); const { quote } = await import("../simrahNext.js"); return { quote: await quote(user, b) }; });
  router.post("/api/next/pay/start", async (ctx) => {
    const user = requireUser(ctx), b = await readJson(ctx.req);
    if (b.confirm !== true) throw new HttpError(400, "Confirm the payment first.");
    const origin = `${ctx.req.headers["x-forwarded-proto"] || "https"}://${ctx.req.headers.host || ""}`;
    return await startPay(user, b, origin);
  });
  router.get("/api/next/pay/:ref", async (ctx) => { const user = requireUser(ctx); if (!/^snx_[a-z0-9_]{6,60}$/i.test(ctx.params.ref)) throw new HttpError(400, "That payment reference doesn't look right."); return await settle(ctx.params.ref, { userId: user.id }); });
  router.get("/api/next/payments", (ctx) => { const user = requireUser(ctx); return { list: myPayments(user) }; });

  // Administration → Simrah Next
  router.get("/api/admin/next", (ctx) => { requireAdmin(ctx); return nextAdmin(); });
  router.put("/api/admin/next", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req), before = nextSettings().live;
    const out = saveNextAdmin(b);
    if (typeof b.live === "boolean" && b.live !== before) adminLog(admin, "next-live", "", b.live ? "Simrah Next is LIVE for everyone" : "Simrah Next switched off (admins only)");
    else adminLog(admin, "next-settings", "", Object.keys(b).join(", "));
    return out;
  });
  // v2.64.2 sandbox purchases for VTpass's API access form (one service per call; sandbox mode only)
  router.get("/api/admin/next/sandbox", async (ctx) => { requireAdmin(ctx); const { SANDBOX_SERVICES } = await import("../simrahNext.js"); return { services: SANDBOX_SERVICES.map(({ id, name, group }) => ({ id, name, group })) }; });
  router.post("/api/admin/next/sandbox", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req);
    const { sandboxTest } = await import("../simrahNext.js");
    const r = await sandboxTest(String(b.service || ""));
    adminLog(admin, "next-vtpass-sandbox", "", `${r.service} ${r.ok ? "ok" : "failed"} ${r.requestId}`);
    return r;
  });
  router.post("/api/admin/next/vtpass-check", async (ctx) => { requireAdmin(ctx); const { checkVendKeys, vendReady } = await import("../simrahNext.js"); if (!vendReady()) throw new HttpError(409, "Save your bill-payment keys first."); return checkVendKeys(); });
  router.get("/api/admin/next/payments", (ctx) => { requireAdmin(ctx); return { list: adminPayments() }; });
}
