import { HttpError, readJson } from "../http.js";
import { featureOn } from "../control.js";
import { db, json, now } from "../db.js";
import { linkCode, setQuiz, unlink, waAdminStatus, waStatus } from "../whatsapp.js";
import { REPORT_DEFAULTS, cleanReportBrand, getReportBrand, parentChannels, parentReportsFor, parentPublic, readParent, reportHtml, reportLines, reportSubject, sampleReport, saveParent, saveReportBrand, sendParentReport, weekSummary } from "../parents.js";
import { mailEnabled, sendMail } from "../notify/mailer.js";
import { answerBankStats } from "../answerbank.js";

/*
 * v1.9 Connections: Simrah on WhatsApp and the weekly parent report (Me screen), plus their status for administrators.
 */
export function registerConnect(router, { requireUser, requireAdmin, adminLog }) {
  const state = (user) => ({
    whatsapp: { ...waStatus(user), on: featureOn("whatsapp", user) },
    parent: parentPublic(user),
    parentOn: featureOn("parentReports", user) && parentReportsFor(user),
    parentChannels: parentChannels(),
  });
  const fresh = (user) => db.get("SELECT * FROM users WHERE id=?", user.id);

  router.get("/api/connect", (ctx) => state(requireUser(ctx)));

  router.post("/api/connect/whatsapp/code", (ctx) => {
    const user = requireUser(ctx);
    const s = waStatus(user);
    if (!s.available || !featureOn("whatsapp", user)) throw new HttpError(400, "Simrah on WhatsApp isn't available yet.");
    return linkCode(user);
  });
  router.post("/api/connect/whatsapp/quiz", async (ctx) => {
    const user = requireUser(ctx);
    const b = await readJson(ctx.req);
    setQuiz(user, !!b.on);
    return state(fresh(user));
  });
  router.delete("/api/connect/whatsapp", (ctx) => {
    const user = requireUser(ctx);
    unlink(user);
    return state(fresh(user));
  });

  router.put("/api/connect/parent", async (ctx) => {
    const user = requireUser(ctx);
    if (!featureOn("parentReports", user)) throw new HttpError(403, "Parent reports are switched off at the moment.");
    if (!parentReportsFor(user)) throw new HttpError(403, "The weekly parent report is for secondary school students.");
    const b = await readJson(ctx.req);
    try { saveParent(user, b); } catch (e) { throw new HttpError(400, e.message); }
    return state(fresh(user));
  });
  router.get("/api/connect/parent/preview", (ctx) => {
    const user = requireUser(ctx);
    return { lines: reportLines(user, weekSummary(user), readParent(user)?.name || "") };
  });
  router.post("/api/connect/parent/test", async (ctx) => {
    const user = requireUser(ctx);
    const p = readParent(user);
    if (!p) throw new HttpError(400, "Add your parent's email or WhatsApp number first.");
    if (p.testAt && Date.now() - Date.parse(p.testAt) < 3600000) throw new HttpError(429, "A report was sent less than an hour ago. Try again later.");
    db.run("UPDATE users SET parent=? WHERE id=?", json({ ...p, testAt: now() }), user.id);
    const result = await sendParentReport(fresh(user), { test: true });
    if (result.email !== "sent" && result.whatsapp !== "sent") throw new HttpError(502, result.email || result.whatsapp || "The report couldn't be sent. Email or WhatsApp may not be set up yet.");
    return { result };
  });

  router.get("/api/admin/connect", (ctx) => {
    requireAdmin(ctx);
    return { whatsapp: waAdminStatus(), parents: db.get("SELECT COUNT(*) AS n FROM users WHERE parent IS NOT NULL").n, parentChannels: parentChannels(), answers: answerBankStats() };
  });

  /* v1.11: the parent report's branding, edited in Administration → App settings → Parent report. */
  router.get("/api/admin/parent-report", (ctx) => {
    requireAdmin(ctx);
    return { brand: getReportBrand(), defaults: REPORT_DEFAULTS, email: mailEnabled() };
  });
  router.put("/api/admin/parent-report", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    let brand;
    try { brand = saveReportBrand(b); } catch (e) { throw new HttpError(400, e.message); }
    adminLog(admin, "parent-report", b.reset ? "reset" : "branding");
    return { brand };
  });
  // The preview shows a made-up week with the edits so far (?b= carries them), in a frame on the settings page.
  const draft = (raw) => {
    let input = {};
    try { input = raw ? JSON.parse(raw) : {}; } catch { /* the saved branding */ }
    try { return cleanReportBrand(input, getReportBrand()); } catch (e) { throw new HttpError(400, e.message); }
  };
  router.get("/api/admin/parent-report/preview", (ctx) => {
    requireAdmin(ctx);
    const { user, s, parentName } = sampleReport();
    const html = reportHtml(user, s, { parentName, brand: draft(ctx.url.searchParams.get("b")), stop: "#" });
    ctx.res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self' https: data:; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
    });
    ctx.res.end(html);
  });
  router.post("/api/admin/parent-report/test", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    if (!mailEnabled()) throw new HttpError(400, "Email isn't set up on this app yet, so a test can't be sent.");
    let brand;
    try { brand = cleanReportBrand(b.brand || {}, getReportBrand()); } catch (e) { throw new HttpError(400, e.message); }
    const { user, s, parentName } = sampleReport();
    const lines = reportLines(user, s, parentName, brand);
    try {
      await sendMail({ to: admin.email, subject: `[Sample] ${reportSubject(user, parentName, brand)}`, text: lines.join("\n\n"), html: reportHtml(user, s, { parentName, brand }) });
    } catch (e) { throw new HttpError(502, `The email couldn't be sent: ${e.message}`); }
    return { ok: true, to: admin.email };
  });
}
