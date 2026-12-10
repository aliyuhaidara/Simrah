// Reset & Rise: recovery learning and support with Simrah (src/recovery.js).
//   GET    /api/recovery/status            any signed-in learner: do I have it, my request, the help contacts
//   POST   /api/recovery/request           { note? } ask an administrator for access
//   GET    /api/recovery?day=YYYY-MM-DD    my space: day counter, plan, check-ins
//   PUT    /api/recovery/start             { start, day } the day I stopped
//   POST   /api/recovery/restart           { start?, day } I used: start again (the longest stretch is kept)
//   PUT    /api/recovery/plan              { plan, day }
//   POST   /api/recovery/checkin           { day, mood, craving, used, triggers, note }
//   GET    /api/recovery/chat              my conversation with Simrah
//   POST   /api/recovery/chat              { q, lang, day }
//   DELETE /api/recovery/chat
//   POST   /api/recovery/call              { phone, note } ask a person to call me
//   DELETE /api/recovery                   delete everything I wrote here
//   GET    /api/admin/recovery             requests, who has it, call requests, help contacts
//   POST   /api/admin/recovery/:id/:verdict  approve | decline | remove
//   POST   /api/admin/recovery/calls/:id/done
//   PUT    /api/admin/recovery/contacts    { contacts } (null puts the checked defaults back)
import { aiEnabled } from "../config.js";
import { featureOn } from "../control.js";
import { HttpError, readJson } from "../http.js";
import {
  CHAT_PER_DAY, adminOverview, askForAccess, askForCall, callHandled, chat, chatHistory, chatToday, checkIn, clearChat, decide,
  deleteEverything, ensureRecovery, hasRecovery, mySpace, restart, saveHelpContacts, saveIntake, savePlan, setStart, statusFor,
} from "../recovery.js";

export function registerRecovery(router, { requireUser, requireAdmin, adminLog, assertBudget }) {
  const recUser = (ctx) => {
    const user = requireUser(ctx);
    if (!hasRecovery(user) || !featureOn("recovery", user)) throw new HttpError(403, "Reset & Rise is open to learners an administrator has given it to. You can ask for it from Profile → Help.");
    // An administrator signed in as this learner (Developer → sign in as) never sees their recovery space.
    if (user.acting_admin) throw new HttpError(403, "Reset & Rise is private to the learner, even when an administrator is signed in as them.");
    ensureRecovery();
    return user;
  };

  router.get("/api/recovery/status", (ctx) => statusFor(requireUser(ctx)));
  router.post("/api/recovery/request", async (ctx) => {
    const user = requireUser(ctx);
    if (user.acting_admin) throw new HttpError(403, "Only the learner can ask for this.");
    const b = await readJson(ctx.req);
    return askForAccess(user, String(b.note || ""));
  });

  router.get("/api/recovery", (ctx) => {
    const user = recUser(ctx);
    return { ...mySpace(user, ctx.url.searchParams.get("day")), ai: aiEnabled(), chatLeft: Math.max(0, CHAT_PER_DAY - chatToday(user)), contacts: statusFor(user).contacts };
  });
  router.put("/api/recovery/start", async (ctx) => { const user = recUser(ctx); const b = await readJson(ctx.req); return setStart(user, b.start, b.day); });
  router.put("/api/recovery/intake", async (ctx) => { const user = recUser(ctx); return saveIntake(user, await readJson(ctx.req)); });
  router.post("/api/recovery/restart", async (ctx) => { const user = recUser(ctx); const b = await readJson(ctx.req); return restart(user, b.start, b.day); });
  router.put("/api/recovery/plan", async (ctx) => { const user = recUser(ctx); const b = await readJson(ctx.req); return savePlan(user, b.plan || {}, b.day); });
  router.post("/api/recovery/checkin", async (ctx) => { const user = recUser(ctx); return checkIn(user, await readJson(ctx.req)); });

  router.get("/api/recovery/chat", (ctx) => { const user = recUser(ctx); return { messages: chatHistory(user), left: Math.max(0, CHAT_PER_DAY - chatToday(user)), ai: aiEnabled() }; });
  router.post("/api/recovery/chat", async (ctx) => {
    const user = recUser(ctx);
    const b = await readJson(ctx.req);
    if (!aiEnabled()) throw new HttpError(409, "Simrah's chat needs the AI, which isn't switched on yet. The tools, the guides and the helplines all work without it.");
    assertBudget();
    return chat(user, { q: b.q, lang: b.lang, day: b.day });
  });
  router.delete("/api/recovery/chat", (ctx) => clearChat(recUser(ctx)));
  router.post("/api/recovery/call", async (ctx) => { const user = recUser(ctx); return askForCall(user, await readJson(ctx.req)); });
  router.delete("/api/recovery", (ctx) => deleteEverything(recUser(ctx)));

  router.get("/api/admin/recovery", (ctx) => { requireAdmin(ctx); return adminOverview(); });
  router.post("/api/admin/recovery/calls/:id/done", (ctx) => {
    const admin = requireAdmin(ctx);
    if (!callHandled(admin, ctx.params.id)) throw new HttpError(404, "That call request is already marked done.");
    adminLog(admin, "recovery-call", ctx.params.id, "marked done");
    return { ok: true };
  });
  router.put("/api/admin/recovery/contacts", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const contacts = saveHelpContacts(b.contacts === null ? null : b.contacts);
    adminLog(admin, "recovery-contacts", "", `${contacts.length} help contacts`);
    return { contacts };
  });
  router.post("/api/admin/recovery/:id/:verdict", (ctx) => {
    const admin = requireAdmin(ctx);
    const r = decide(admin, ctx.params.id, ctx.params.verdict);
    // The log names the learner only by id, so a list of administrator actions doesn't say who is in recovery.
    adminLog(admin, "recovery-access", ctx.params.id, ctx.params.verdict);
    return r;
  });
}
