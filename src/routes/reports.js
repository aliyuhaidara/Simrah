import { HttpError, readJson, securityHeaders } from "../http.js";
import { usageCsv, usageReport, userUsage } from "../usageReport.js";
import { accessList, setAccess } from "../adminAccess.js";
import { taskName } from "../../public/js/aiTasks.js";

/*
 * v2.65 Administration → Reports and Admin access.
 *   GET /api/admin/reports/usage?from=YYYY-MM-DD&to=YYYY-MM-DD&q=&kind=&everyone=1   per person: AI tasks, calls, tokens, cost
 *   GET /api/admin/reports/usage.csv?…                                                 the same as a spreadsheet
 *   GET /api/admin/reports/usage/user/:id?from&to                                     one person: day by day, tasks, recent calls
 *   GET /api/admin/access · PUT /api/admin/access/:id { level, areas }                 super admin only (src/adminAccess.js)
 */
const opts = (url) => ({ from: url.searchParams.get("from"), to: url.searchParams.get("to"), q: url.searchParams.get("q") || "", kind: url.searchParams.get("kind") || "", everyone: url.searchParams.get("everyone") === "1" });

export function registerReports(router, { requireAdmin, adminLog }) {
  router.get("/api/admin/reports/usage", (ctx) => { requireAdmin(ctx); return usageReport(opts(ctx.url)); });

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
