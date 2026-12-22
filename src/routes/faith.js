// v2.92 My Faith, for Christian learners (src/faith.js has the rules). The Bible, prayer, plans, lessons and games work with no AI.
import { HttpError, readJson } from "../http.js";
import { db, json, now, parse } from "../db.js";
import { aiEnabled } from "../config.js";
import { vapidKeys } from "../notify/webpush.js";
import { featureOn } from "../control.js";
import { assertCanAskDeen, deenLeft } from "../plans.js";
import { chapter, packed, passage, search, versions } from "../bible.js";
import * as F from "../faith.js";

const PACK = "_faith";
export function registerFaith(router, { requireUser, requireAdmin, adminLog, assertBudget }) {
  const me = (ctx) => F.faithUser(requireUser(ctx)), q = (ctx, k) => ctx.url.searchParams.get(k) || "";
  const get = (path, fn) => router.get(`/api/faith${path}`, (ctx) => fn(me(ctx), ctx));
  const write = (method, path, fn) => router[method](`/api/faith${path}`, async (ctx) => { const user = me(ctx); return fn(user, await readJson(ctx.req), ctx); });
  // What asks the AI counts toward the plan's faith questions; what was already written for someone is free.
  const withAi = async (user, title, run) => {
    if (!aiEnabled()) throw new HttpError(503, "Simrah's answers need the AI, which isn't switched on. The Bible, prayers, plans and courses still work.");
    assertCanAskDeen(user, "faith"); assertBudget(); let r;
    try { r = await run(); } catch (e) { throw new HttpError(e.status || 503, e.status ? e.message : "Simrah couldn't answer just now. Please try again in a moment."); }
    db.run("INSERT INTO tutor_messages (user_id, pack_id, role, content, created_at) VALUES (?,?,?,?,?)", user.id, PACK, "user", title, now()); return r;
  };

  get("", (user, ctx) => ({ ...F.hub(user, q(ctx, "day")), ai: aiEnabled(), asksLeft: deenLeft(user, "faith"), pushKey: vapidKeys().publicKey, subscribed: !!db.get("SELECT 1 AS x FROM push_subs WHERE user_id=?", user.id), videos: featureOn("videos", user) }));
  write("put", "/settings", (user, b) => ({ settings: F.saveSettings(user, b) }));
  write("post", "/day", (user, b) => ({ today: F.logDay(user, b.day, b), streak: F.streak(user.id, F.isDay(b.day) ? b.day : now().slice(0, 10)) }));

  get("/versions", async () => ({ versions: await versions() }));
  get("/bible/:v/:book/:ch", async (user, ctx) => { try { return { ...(await chapter(ctx.params.v, ctx.params.book, ctx.params.ch)), notes: !!F.savedNotes(ctx.params.book, Number(ctx.params.ch), 0) }; } catch (e) { throw new HttpError(e.status || 503, e.message); } });
  get("/marks/:book/:ch", (user, ctx) => ({ marks: F.marks(user, { book: ctx.params.book, chapter: ctx.params.ch }) }));
  get("/marks", (user) => ({ marks: F.marks(user) }));
  write("put", "/marks", (user, b) => F.mark(user, b));
  get("/search", (user, ctx) => search(q(ctx, "q"), q(ctx, "v")));
  get("/verses", (user, ctx) => ({ verses: q(ctx, "refs").slice(0, 3000).split("|").slice(0, 60).map((r) => passage(r, q(ctx, "v"))) }));
  router.get("/api/faith/download/:v", (ctx) => {
    me(ctx); const file = packed(ctx.params.v); if (!file) throw new HttpError(404, "Only the King James and World English Bibles can be kept whole.");
    ctx.res.writeHead(200, { "content-type": "application/gzip", "content-length": file.length, "cache-control": "private, max-age=2592000" }); ctx.res.end(file);
  });

  get("/plans", (user, ctx) => ({ plans: F.plansOf(user, q(ctx, "day") || now().slice(0, 10)) }));
  write("post", "/plans/:id", (user, b, ctx) => ({ plans: F.setPlan(user, ctx.params.id, b) }));
  get("/prayers", (user) => ({ prayers: F.prayers(user) }));
  write("post", "/prayers", (user, b) => ({ prayers: F.savePrayer(user, b) }));
  write("patch", "/prayers/:id", (user, b, ctx) => ({ prayers: F.savePrayer(user, b, ctx.params.id) }));
  router.delete("/api/faith/prayers/:id", (ctx) => ({ prayers: F.dropPrayer(me(ctx), ctx.params.id) }));
  get("/notes", (user) => ({ notes: F.notes(user) }));
  write("post", "/notes", (user, b) => F.saveNote(user, b));
  write("patch", "/notes/:id", (user, b, ctx) => F.saveNote(user, b, ctx.params.id));
  router.delete("/api/faith/notes/:id", (ctx) => F.dropNote(me(ctx), ctx.params.id));
  write("post", "/lessons/:id", (user, b, ctx) => F.lessonDone(user, ctx.params.id, b.score, b.day));
  write("post", "/memory", (user, b) => ({ memory: F.memorise(user, b) }));
  write("post", "/games/:id", (user, b, ctx) => ({ best: F.bestScore(user, ctx.params.id, b.score) }));

  get("/groups", (user) => ({ groups: F.myGroups(user) }));
  write("post", "/groups", (user, b) => F.makeGroup(user, b));
  write("post", "/groups/join", (user, b) => F.joinGroup(user, b.code));
  get("/groups/:id", (user, ctx) => F.group(user, ctx.params.id));
  write("patch", "/groups/:id", (user, b, ctx) => F.editGroup(user, ctx.params.id, b));
  write("post", "/groups/:id/leave", (user, b, ctx) => F.leaveGroup(user, ctx.params.id, String(b.who || "")));
  write("post", "/groups/:id/posts", (user, b, ctx) => F.post(user, ctx.params.id, b));
  write("post", "/posts/:id/amen", (user, b, ctx) => F.amen(user, ctx.params.id, b.day));
  write("patch", "/posts/:id", (user, b, ctx) => F.editPost(user, ctx.params.id, b));
  router.delete("/api/faith/posts/:id", (ctx) => F.dropPost(me(ctx), ctx.params.id));

  write("post", "/ask", async (user, b) => {
    const question = String(b.question || "").trim().slice(0, 1200); if (question.length < 6) throw new HttpError(400, "Tell Simrah a little more: what would you like to know?");
    const r = await withAi(user, question, () => F.ask(user, { question, history: (Array.isArray(b.history) ? b.history : []).slice(-3) }));
    db.run("INSERT INTO tutor_messages (user_id, pack_id, role, content, citations, created_at) VALUES (?,?,?,?,?,?)", user.id, PACK, "assistant", r.answer, json(r), now());
    return { ...r, asksLeft: deenLeft(user, "faith") };
  });
  get("/asked", (user) => ({ asked: db.all("SELECT content, citations, created_at AS at FROM tutor_messages WHERE user_id=? AND pack_id=? AND role='assistant' ORDER BY id DESC LIMIT 20", user.id, PACK).map((m) => ({ ...parse(m.citations, {}), at: m.at })) }));
  write("post", "/explain", async (user, b) => { const had = F.savedNotes(b.book, Number(b.chapter), Number(b.verse) || 0); return had || withAi(user, `Explain ${b.book} ${b.chapter}${b.verse ? `:${b.verse}` : ""}`.slice(0, 80), () => F.explain(user, b)); });
  write("post", "/study", (user, b) => F.savedStudy(user, b) || withAi(user, `Study: ${String(b.topic || "").slice(0, 140)}`, () => F.study(user, b)));

  const admin = (ctx) => { const a = requireAdmin(ctx); F.ensure(); return a; };
  router.get("/api/admin/faith", (ctx) => { admin(ctx); return { stats: F.stats(), devotions: F.adminDevotions() }; });
  router.put("/api/admin/faith/devotions/:day", async (ctx) => { const a = admin(ctx), b = await readJson(ctx.req); const devotions = F.saveDevotion(a, ctx.params.day, b); adminLog(a, "faith-devotion", null, ctx.params.day); return { devotions }; });
  router.delete("/api/admin/faith/devotions/:day", (ctx) => { const a = admin(ctx); adminLog(a, "faith-devotion-removed", null, ctx.params.day); return { devotions: F.saveDevotion(a, ctx.params.day, null) }; });
}
