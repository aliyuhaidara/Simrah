import { db } from "../db.js";
import { HttpError, readJson, securityHeaders } from "../http.js";
import { usageCsv, usageReport, userUsage } from "../usageReport.js";
import { accessList, setAccess } from "../adminAccess.js";
import { taskName } from "../../public/js/aiTasks.js";
import { analyticsReport } from "../analytics.js";
import { performanceReport } from "../performance.js";

/*
 * v2.65 Administration → Reports and Admin access.
 *   GET /api/admin/reports/usage?from=YYYY-MM-DD&to=YYYY-MM-DD&q=&kind=&everyone=1   per person: AI tasks, calls, tokens, cost
 *   GET /api/admin/reports/usage.csv?…                                                 the same as a spreadsheet
 *   GET /api/admin/reports/usage/user/:id?from&to                                     one person: day by day, tasks, recent calls, activity
 *   GET /api/admin/reports/avatar/:id                                                  their profile picture (v2.73, for the PDF report)
 *   GET /api/admin/access · PUT /api/admin/access/:id { level, areas }                 super admin only (src/adminAccess.js)
 */
const opts = (url) => ({ from: url.searchParams.get("from"), to: url.searchParams.get("to"), q: url.searchParams.get("q") || "", kind: url.searchParams.get("kind") || "", everyone: url.searchParams.get("everyone") === "1" });

export function registerReports(router, { requireAdmin, adminLog }) {
  router.get("/api/admin/reports/usage", (ctx) => { requireAdmin(ctx); return usageReport(opts(ctx.url)); });

  // v3.15 consolidated analytics (by provider/model/feature/organization; estimated vs confirmed cost; operations).
  router.get("/api/admin/reports/analytics", (ctx) => { requireAdmin(ctx); return analyticsReport(opts(ctx.url)); });

  // v3.15 measured performance from the usage ledger (chat first-token and provider call durations).
  router.get("/api/admin/reports/performance", (ctx) => { requireAdmin(ctx); return performanceReport({ days: ctx.url.searchParams.get("days") || 30 }); });

  router.get("/api/admin/reports/usage.csv", (ctx) => {
    const admin = requireAdmin(ctx);
    const r = usageReport(opts(ctx.url));
    const body = Buffer.from(usageCsv(r, taskName));
    adminLog(admin, "report-usage-csv", null, `${r.range.from} to ${r.range.to}: ${r.users.length} people`);
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": "text/csv; charset=utf-8", "Content-Length": body.length, "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="simrah-usage-${r.range.from}-to-${r.range.to}.csv"` });
    ctx.res.end(body);
    return undefined;
  });

  router.get("/api/admin/reports/usage/user/:id", (ctx) => { requireAdmin(ctx); return userUsage(ctx.params.id, opts(ctx.url)); });
  // v2.73 a person's profile picture, for their report (admins only; 404 when they have none)
  router.get("/api/admin/reports/avatar/:id", (ctx) => {
    requireAdmin(ctx);
    const row = db.get("SELECT avatar FROM users WHERE id=?", ctx.params.id);
    if (!row?.avatar) throw new HttpError(404, "No picture.");
    const buf = Buffer.from(row.avatar, "base64");
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": "image/jpeg", "Content-Length": buf.length, "Cache-Control": "private, max-age=3600" });
    ctx.res.end(buf);
    return undefined;
  });

  router.get("/api/admin/access", (ctx) => { requireAdmin(ctx); return accessList(); });
  router.put("/api/admin/access/:id", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    if (!b || typeof b !== "object") throw new HttpError(400, "Send the level and areas.");
    const out = setAccess(admin, ctx.params.id, { level: String(b.level || ""), areas: Array.isArray(b.areas) ? b.areas.map(String) : [] });
    adminLog(admin, "admin-access", ctx.params.id, b.level === "areas" ? `areas: ${(b.areas || []).join(", ")}` : String(b.level));
    return out;
  });
}
