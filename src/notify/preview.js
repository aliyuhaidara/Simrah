// v2.98 An email as it will look, for the administrator's preview. The app's own security policy (rightly) blocks the inline
// styling every email needs, and a frame filled from the page inherits that policy, so previews came out bare. Here each one
// is kept for ten minutes under an address nobody can guess, and served with a policy of its own: styling and pictures, no scripts.
import { randomUUID } from "node:crypto";
import { HttpError } from "../http.js";
import { mailOrigin } from "./letter.js";

const kept = new Map();
export function keepPreview(html, admin) {
  const t = Date.now(); for (const [k, v] of kept) if (t - v.at > 600_000 || kept.size > 60) kept.delete(k);
  const id = randomUUID(); kept.set(id, { at: t, by: admin.id, html: html.replaceAll(`${mailOrigin()}/brand/`, "/brand/") });
  return `/api/admin/emails/view/${id}`;
}
export function registerPreview(router, { requireAdmin }) {
  router.get("/api/admin/emails/view/:id", (ctx) => {
    const v = kept.get(ctx.params.id); if (!v || v.by !== requireAdmin(ctx).id) throw new HttpError(404, "That preview has gone. Open it again.");
    ctx.res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' https: data:; sandbox; frame-ancestors 'self'" });
    ctx.res.end(v.html);
  });
}
