import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "../config.js";
import { db } from "../db.js";
import { HttpError, readJson, securityHeaders, send } from "../http.js";
import { FEATURES } from "../control.js";
import { BLOCKS, ICONS, PLACES, RELIGION_OPTS, TEMPLATES, TONES, answerQuiz, askBlock, duplicateModule, exportModule, fromTemplate, getModule, importModule, moduleEntries, moduleForLearner, moduleStats, removeModule, saveModule, sendForm, tickChecklist, toCsv } from "../modules.js";
import { betaTesters, cleanRule, rolloutRules, saveRolloutRules, setBetaTester } from "../rollout.js";
import { exportCustom, getCustom, importCustom, saveCustom, FONT_KEYS, NAV_IDS } from "../customize.js";
import { EVENTS, deliveries, emitEvent, publicHooks, redeliver, removeHook, saveHook } from "../webhooks.js";
import { SCOPES, apiLearners, apiStats, createKey, keyFrom, publicKeys, removeKey } from "../apiKeys.js";
import { getQueries, removeQuery, saveQuery, sendReport } from "../devReports.js";
import { runSql } from "./dev.js";
import { perfReport, resetPerf } from "../perf.js";
import { applyBlueprint, blueprintBackups, exportBlueprint, previewBlueprint, restoreBackup } from "../blueprint.js";
import { whoList, whoOverview } from "../who.js";

/*
 * v1.34 Advanced developer tools. Build new parts of the app, customise it, connect it to other tools, and look after it:
 *
 * Modules (Administration → Modules), pages built from blocks with no code:
 *   GET    /api/admin/modules                 every module with views, learners and answers; templates; the choices
 *   POST   /api/admin/modules                 { template } or { ...module } a new module (a draft)
 *   GET/PUT/DELETE /api/admin/modules/:id     one module
 *   POST   /api/admin/modules/:id/duplicate · GET /api/admin/modules/:id/export · POST /api/admin/modules/import
 *   GET    /api/admin/modules/:id/entries[?block=&format=csv]   what learners sent
 *   POST   /api/admin/modules/media           a picture for a module (the body is the image)
 *   GET    /api/m/:slug                       a module for a learner;  POST /api/m/:slug/:block   tick, answer, send or ask
 *   GET    /api/modules/media/:file           a module's picture
 * Customise (Administration → Customise):
 *   GET/PUT /api/admin/customize              { css, words, on }
 *   GET/PUT /api/admin/rollout                { rules: { feature: { mode, percent, from, until } } }
 *   POST   /api/admin/beta                    { email | user, on } beta testers
 * Integrations (Administration → Integrations):
 *   GET    /api/admin/integrations            webhooks, events, recent deliveries, API keys, scopes
 *   POST/PUT/DELETE /api/admin/webhooks[/:id] · POST /api/admin/webhooks/:id/test · POST /api/admin/webhooks/deliveries/:id/retry
 *   POST   /api/admin/api-keys                { name, scopes } the key is shown once · DELETE /api/admin/api-keys/:id
 *   GET    /api/v1/…                          read-only API (see apiKeys.js)
 * Developer:
 *   GET/POST/PUT/DELETE /api/admin/dev/queries[/:id] · POST /api/admin/dev/queries/:id/run · POST /api/admin/dev/queries/:id/send
 *   GET    /api/admin/dev/perf  (DELETE resets)
 *   GET    /api/admin/dev/blueprint (download) · POST /api/admin/dev/blueprint/preview · POST /api/admin/dev/blueprint/apply
 *   POST   /api/admin/dev/blueprint/restore/:name
 */
const mediaDir = () => resolve(config.dataDir, "module-media");
const MAX_MEDIA = 3 * 1048576;
const sniff = (b) => (b[0] === 0xff && b[1] === 0xd8 ? "jpg" : b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? "png" : b.slice(0, 4).toString() === "RIFF" && b.slice(8, 12).toString() === "WEBP" ? "webp" : b.slice(0, 3).toString() === "GIF" ? "gif" : null);
const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
const wrap = (fn) => { try { return fn(); } catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(e.status || 400, e.message); } };
const wrapAsync = async (fn) => { try { return await fn(); } catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(e.status || 400, e.message); } };
const csv = (ctx, name, columns, rows) => {
  send(ctx.res, 200, "﻿" + toCsv(columns, rows), { ...securityHeaders(ctx.req), "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name.replace(/[^\w.-]+/g, "-")}.csv"` });
};
async function readBody(req, max) {
  if (Number(req.headers["content-length"] || 0) > max) throw new HttpError(413, `That file is too large (${Math.round(max / 1048576)} MB at most).`);
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > max) throw new HttpError(413, `That file is too large (${Math.round(max / 1048576)} MB at most).`); chunks.push(c); }
  return Buffer.concat(chunks);
}

export function registerAdvanced(router, { requireUser, requireAdmin, adminLog, assertBudget }) {
  /* ---------- modules: administrators ---------- */
  router.get("/api/admin/modules", (ctx) => {
    requireAdmin(ctx);
    return { modules: moduleStats(), templates: Object.entries(TEMPLATES).map(([id, t]) => ({ id, name: t.name, blurb: t.blurb, icon: t.icon })), blocks: BLOCKS, icons: ICONS, places: PLACES, tones: TONES, religions: RELIGION_OPTS };
  });
  router.post("/api/admin/modules", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const m = wrap(() => (b.template ? fromTemplate(b.template, admin.id) : saveModule(b, null, admin.id)));
    adminLog(admin, "module-add", m.id, m.name);
    return { module: m };
  });
  router.post("/api/admin/modules/import", async (ctx) => {
    const admin = requireAdmin(ctx);
    const body = await readJson(ctx.req, 4 * 1048576);
    const m = wrap(() => importModule(body, admin.id));
    adminLog(admin, "module-import", m.id, m.name);
    return { module: m };
  }, );
  router.post("/api/admin/modules/media", async (ctx) => {
    const admin = requireAdmin(ctx);
    const buf = await readBody(ctx.req, MAX_MEDIA);
    const ext = sniff(buf);
    if (!ext) throw new HttpError(415, "Choose a picture (JPG, PNG, WebP or GIF).");
    mkdirSync(mediaDir(), { recursive: true });
    const file = `mm_${randomBytes(8).toString("hex")}.${ext}`;
    writeFileSync(resolve(mediaDir(), file), buf);
    adminLog(admin, "module-media", null, `${file} ${Math.round(buf.length / 1024)} KB`);
    return { file };
  });
  router.get("/api/admin/modules/:id", (ctx) => {
    requireAdmin(ctx);
    const m = getModule(ctx.params.id);
    if (!m) throw new HttpError(404, "That module isn't there any more.");
    return { module: m, origin: config.origin || "" };
  });
  router.put("/api/admin/modules/:id", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req, 1024 * 1024);
    const before = getModule(ctx.params.id);
    const m = wrap(() => saveModule(b, ctx.params.id, admin.id));
    if (before?.status !== m.status || b.status !== undefined) adminLog(admin, "module-save", m.id, `${m.name} (${m.status})`);
    return { module: m };
  });
  router.delete("/api/admin/modules/:id", (ctx) => {
    const admin = requireAdmin(ctx);
    const m = getModule(ctx.params.id);
    if (!m || !removeModule(m.id)) throw new HttpError(404, "That module isn't there any more.");
    adminLog(admin, "module-remove", m.id, m.name);
    return { ok: true };
  });
  router.post("/api/admin/modules/:id/duplicate", (ctx) => {
    const admin = requireAdmin(ctx);
    const m = wrap(() => duplicateModule(ctx.params.id, admin.id));
    adminLog(admin, "module-add", m.id, `${m.name} (copy)`);
    return { module: m };
  });
  router.get("/api/admin/modules/:id/export", (ctx) => {
    requireAdmin(ctx);
    const file = wrap(() => exportModule(ctx.params.id));
    send(ctx.res, 200, JSON.stringify(file, null, 1), { ...securityHeaders(ctx.req), "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="module-${file.module.slug}.json"` });
  });
  router.get("/api/admin/modules/:id/entries", (ctx) => {
    requireAdmin(ctx);
    const block = ctx.url.searchParams.get("block") || "";
    const out = wrap(() => moduleEntries(ctx.params.id, block));
    if (ctx.url.searchParams.get("format") === "csv") {
      const b = out.blocks[0];
      if (!b) throw new HttpError(404, "Nothing to download yet.");
      return csv(ctx, `${out.module.slug}-${b.title}`, b.columns, b.rows);
    }
    return out;
  });

  /* ---------- modules: learners ---------- */
  router.get("/api/m/:slug", (ctx) => wrap(() => moduleForLearner(ctx.params.slug, requireUser(ctx))));
  router.post("/api/m/:slug/:block", async (ctx) => {
    const user = requireUser(ctx);
    const b = await readJson(ctx.req, 64 * 1024);
    const m = getModule(ctx.params.slug);
    const block = m?.blocks.find((x) => x.id === ctx.params.block);
    switch (block?.type) {
      case "checklist": return wrap(() => tickChecklist(ctx.params.slug, ctx.params.block, user, b));
      case "quiz": return wrap(() => answerQuiz(ctx.params.slug, ctx.params.block, user, b));
      case "form": return wrap(() => sendForm(ctx.params.slug, ctx.params.block, user, b));
      case "ask": return wrapAsync(() => askBlock(ctx.params.slug, ctx.params.block, user, b, { assertBudget }));
      default: throw new HttpError(404, "That part of the page has changed. Open it again.");
    }
  });
  router.get("/api/modules/media/:file", (ctx) => {
    requireUser(ctx);
    const f = ctx.params.file;
    const m = /^mm_[a-f0-9]{16}\.(jpg|png|webp|gif)$/.exec(f);
    const path = m && resolve(mediaDir(), f);
    if (!m || !existsSync(path)) throw new HttpError(404, "That picture isn't there.");
    send(ctx.res, 200, readFileSync(path), { ...securityHeaders(ctx.req), "Content-Type": MIME[m[1]], "Cache-Control": "private, max-age=2592000, immutable" });
  });

  /* ---------- customise ---------- */
  router.get("/api/admin/customize", (ctx) => { requireAdmin(ctx); return getCustom(); });
  router.put("/api/admin/customize", async (ctx) => {
    const admin = requireAdmin(ctx);
    const body = await readJson(ctx.req);
    const out = wrap(() => saveCustom(body));
    adminLog(admin, "customize", null, `${out.css.length} characters of CSS, ${out.words.length} word changes${out.on ? "" : " (off)"}`);
    return out;
  });
  router.get("/api/admin/customize/export", (ctx) => { requireAdmin(ctx); return exportCustom(); });
  router.post("/api/admin/customize/import", async (ctx) => {
    const admin = requireAdmin(ctx);
    const body = await readJson(ctx.req);
    const out = wrap(() => importCustom(body));
    adminLog(admin, "customize", null, "imported a customise file");
    return out;
  });
  router.get("/api/admin/customize/options", (ctx) => { requireAdmin(ctx); return { fonts: FONT_KEYS, nav: NAV_IDS }; });
  router.get("/api/admin/rollout", (ctx) => {
    requireAdmin(ctx);
    const ids = betaTesters();
    const testers = ids.length ? db.all(`SELECT id, name, email FROM users WHERE id IN (${ids.map(() => "?").join(",")})`, ...ids) : [];
    return { features: Object.entries(FEATURES).map(([id, f]) => ({ id, label: f.label })), rules: rolloutRules(), testers };
  });
  router.put("/api/admin/rollout", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const rules = wrap(() => { for (const r of Object.values(b.rules || {})) cleanRule(r || {}); return saveRolloutRules(b.rules, Object.keys(FEATURES)); });
    adminLog(admin, "rollout", null, JSON.stringify(rules).slice(0, 280));
    return { rules };
  });
  router.post("/api/admin/beta", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const u = b.user ? db.get("SELECT id, name, email FROM users WHERE id=?", String(b.user)) : db.get("SELECT id, name, email FROM users WHERE email=?", String(b.email || "").trim().toLowerCase());
    if (!u) throw new HttpError(404, "No learner has that email.");
    wrap(() => setBetaTester(u.id, b.on !== false));
    adminLog(admin, b.on !== false ? "beta-add" : "beta-remove", u.id, u.email);
    return { tester: u, on: b.on !== false };
  });

  /* ---------- integrations ---------- */
  router.get("/api/admin/integrations", (ctx) => {
    requireAdmin(ctx);
    return { hooks: publicHooks(), events: EVENTS, deliveries: deliveries({ limit: 60 }), keys: publicKeys(), scopes: SCOPES, origin: config.origin || "", lists: whoOverview().groups.flatMap((g) => g.lists.map((l) => ({ key: l.key, title: l.title }))) };
  });
  router.post("/api/admin/webhooks", async (ctx) => {
    const admin = requireAdmin(ctx);
    const body = await readJson(ctx.req);
    const h = wrap(() => saveHook(body));
    adminLog(admin, "webhook-add", h.id, h.url);
    return { hook: h }; // the whole secret, this once
  });
  router.put("/api/admin/webhooks/:id", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = (await readJson(ctx.req));
    const h = wrap(() => saveHook(b, ctx.params.id));
    adminLog(admin, "webhook-save", h.id, h.url);
    return { hook: b.newSecret ? h : { ...h, secret: `${h.secret.slice(0, 6)}…` } };
  });
  router.delete("/api/admin/webhooks/:id", (ctx) => {
    const admin = requireAdmin(ctx);
    if (!removeHook(ctx.params.id)) throw new HttpError(404, "That webhook isn't there any more.");
    adminLog(admin, "webhook-remove", ctx.params.id, "");
    return { ok: true };
  });
  router.post("/api/admin/webhooks/:id/test", async (ctx) => {
    const admin = requireAdmin(ctx);
    const hook = publicHooks().find((x) => x.id === ctx.params.id);
    if (!hook) throw new HttpError(404, "That webhook isn't there any more.");
    const saved = JSON.parse(JSON.stringify(hook));
    // A test goes to this webhook only, whatever events it listens for.
    const { getHooks } = await import("../webhooks.js");
    const real = getHooks().find((x) => x.id === hook.id);
    const id = "whd_test_" + randomBytes(6).toString("hex");
    db.run("INSERT INTO webhook_deliveries (id, hook_id, event, url, payload, status, tries, created_at, updated_at) VALUES (?,?,?,?,?,'pending',0,?,?)", id, real.id, "test.ping", real.url, JSON.stringify({ id, event: "test.ping", at: new Date().toISOString(), app: config.appName, data: { message: "This is a test from Administration → Integrations.", name: admin.name } }), new Date().toISOString(), new Date().toISOString());
    const r = await redeliver(id);
    adminLog(admin, "webhook-test", saved.id, `${r.status} ${r.code || ""}`);
    return { delivery: r };
  });
  router.post("/api/admin/webhooks/deliveries/:id/retry", async (ctx) => {
    requireAdmin(ctx);
    return { delivery: await wrapAsync(() => redeliver(ctx.params.id)) };
  });
  router.post("/api/admin/api-keys", async (ctx) => {
    const admin = requireAdmin(ctx);
    const body = await readJson(ctx.req);
    const k = wrap(() => createKey(body));
    adminLog(admin, "api-key-add", k.id, `${k.name}: ${k.scopes.join(", ")}`);
    return k;
  });
  router.delete("/api/admin/api-keys/:id", (ctx) => {
    const admin = requireAdmin(ctx);
    if (!removeKey(ctx.params.id)) throw new HttpError(404, "That key isn't there any more.");
    adminLog(admin, "api-key-remove", ctx.params.id, "");
    return { ok: true };
  });

  /* ---------- the read-only API ---------- */
  const v1 = (path, scope, fn) => router.get(path, (ctx) => {
    let key;
    try { key = keyFrom(ctx.req, ctx.url, scope); } catch (e) { throw new HttpError(e.status || 401, e.message); }
    const out = fn(ctx, key);
    if (ctx.url.searchParams.get("format") === "csv" && out?.csv) return csv(ctx, out.csv.name, out.csv.columns, out.csv.rows);
    return out?.json ?? out;
  });
  v1("/api/v1", null, (_ctx, k) => ({ app: config.appName, key: k.name, scopes: k.scopes, endpoints: ["/api/v1/stats", "/api/v1/learners", "/api/v1/who", "/api/v1/who/:list", "/api/v1/modules/:slug/entries"] }));
  v1("/api/v1/stats", "stats", () => { const s = apiStats(); return { json: s, csv: { name: "stats", columns: Object.keys(s), rows: [Object.values(s)] } }; });
  v1("/api/v1/learners", "learners", (ctx) => {
    const list = apiLearners({ since: ctx.url.searchParams.get("since") || "", limit: ctx.url.searchParams.get("limit") });
    const cols = ["id", "name", "email", "phone", "type", "state", "plan", "joined", "lastSeen"];
    return { json: { count: list.length, learners: list }, csv: { name: "learners", columns: cols, rows: list.map((l) => cols.map((c) => l[c])) } };
  });
  v1("/api/v1/who", "who", () => { const o = whoOverview(); const rows = o.groups.flatMap((g) => g.lists.map((l) => [g.name, l.key, l.title, l.count])); return { json: o, csv: { name: "who-uses-what", columns: ["Group", "List", "Title", "Learners"], rows } }; });
  v1("/api/v1/who/:list", "who", (ctx) => {
    const w = whoList(ctx.params.list);
    if (!w) throw new HttpError(404, "There's no such list. GET /api/v1/who gives their names.");
    const cols = ["name", "email", "phone", "type", "at", "detail", "joined", "lastSeen"];
    return { json: w, csv: { name: w.key, columns: cols, rows: w.learners.map((l) => cols.map((c) => l[c])) } };
  });
  v1("/api/v1/modules/:slug/entries", "modules", (ctx) => {
    const m = getModule(ctx.params.slug);
    if (!m) throw new HttpError(404, "There's no module at that address.");
    const out = moduleEntries(m.id, ctx.url.searchParams.get("block") || "");
    const b = out.blocks[0];
    return { json: out, csv: b ? { name: `${m.slug}-${b.title}`, columns: b.columns, rows: b.rows } : { name: m.slug, columns: ["Nothing yet"], rows: [] } };
  });

  /* ---------- developer: saved queries, speed, blueprint ---------- */
  router.get("/api/admin/dev/queries", (ctx) => { requireAdmin(ctx); return { queries: getQueries() }; });
  router.post("/api/admin/dev/queries", async (ctx) => {
    const admin = requireAdmin(ctx);
    const body = await readJson(ctx.req);
    const q = wrap(() => saveQuery(body));
    adminLog(admin, "dev-query-save", q.id, q.name);
    return { query: q };
  });
  router.put("/api/admin/dev/queries/:id", async (ctx) => {
    const admin = requireAdmin(ctx);
    const body = await readJson(ctx.req);
    const q = wrap(() => saveQuery(body, ctx.params.id));
    adminLog(admin, "dev-query-save", q.id, `${q.name} (${q.every})`);
    return { query: q };
  });
  router.delete("/api/admin/dev/queries/:id", (ctx) => {
    const admin = requireAdmin(ctx);
    if (!removeQuery(ctx.params.id)) throw new HttpError(404, "That query isn't saved any more.");
    adminLog(admin, "dev-query-remove", ctx.params.id, "");
    return { ok: true };
  });
  router.post("/api/admin/dev/queries/:id/run", (ctx) => {
    requireAdmin(ctx);
    const q = getQueries().find((x) => x.id === ctx.params.id);
    if (!q) throw new HttpError(404, "That query isn't saved any more.");
    return runSql(q.sql);
  });
  router.get("/api/admin/dev/queries/:id/csv", (ctx) => {
    requireAdmin(ctx);
    const q = getQueries().find((x) => x.id === ctx.params.id);
    if (!q) throw new HttpError(404, "That query isn't saved any more.");
    const r = runSql(q.sql);
    return csv(ctx, q.name, r.columns, r.rows.map((row) => r.columns.map((c) => row[c])));
  });
  router.post("/api/admin/dev/queries/:id/send", async (ctx) => {
    const admin = requireAdmin(ctx);
    const r = await wrapAsync(() => sendReport(ctx.params.id));
    adminLog(admin, "dev-report-send", ctx.params.id, `${r.rows} rows to ${r.to}`);
    return r;
  });
  router.get("/api/admin/dev/perf", (ctx) => { requireAdmin(ctx); return perfReport(); });
  router.delete("/api/admin/dev/perf", (ctx) => { requireAdmin(ctx); resetPerf(); return { ok: true }; });

  router.get("/api/admin/dev/blueprint", (ctx) => {
    const admin = requireAdmin(ctx);
    adminLog(admin, "blueprint-export", null, "");
    if (ctx.url.searchParams.get("view") === "1") return { blueprint: exportBlueprint(), backups: blueprintBackups() };
    send(ctx.res, 200, JSON.stringify(exportBlueprint(), null, 1), { ...securityHeaders(ctx.req), "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="learn-with-simrah-blueprint-${new Date().toISOString().slice(0, 10)}.json"` });
  });
  router.post("/api/admin/dev/blueprint/preview", async (ctx) => {
    requireAdmin(ctx);
    const body = await readJson(ctx.req, 4 * 1048576);
    return wrap(() => previewBlueprint(body));
  });
  router.post("/api/admin/dev/blueprint/apply", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = (await readJson(ctx.req, 4 * 1048576));
    if (b?.confirm !== "IMPORT") throw new HttpError(400, "Type IMPORT to confirm.");
    const r = wrap(() => applyBlueprint(b.blueprint, { modules: b.modules !== false, by: admin.id }));
    adminLog(admin, "blueprint-import", null, `${r.changes.length} settings, ${r.modules.length} modules; copy kept: ${r.backup}`);
    return r;
  });
  router.post("/api/admin/dev/blueprint/restore/:name", (ctx) => {
    const admin = requireAdmin(ctx);
    const r = wrap(() => restoreBackup(ctx.params.name));
    adminLog(admin, "blueprint-restore", null, ctx.params.name);
    return r;
  });

  /* Events from the rest of the app, for webhooks. */
  return { emitEvent };
}
