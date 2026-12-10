// v2.62 Pocket Simrah: the small on-phone language model.
//   GET    /api/pocket/status        { on, ready, bytes, label }   what this learner can do
//   GET    /api/pocket/:version/model.gguf   the model file (byte ranges), only while the feature is on for this learner
//   GET|POST|DELETE /api/admin/pocket   status / download the model to the data folder / remove it
import { HttpError, readJson, serveStatic } from "../http.js";
import { featureOn } from "../control.js";
import { installPocket, installState, modelOf, pocketDir, pocketStatus, removePocket } from "../pocket.js";

export function registerPocket(router, { requireUser, requireAdmin, adminLog }) {
  router.get("/api/pocket/status", (ctx) => {
    const user = requireUser(ctx), s = pocketStatus(), on = featureOn("pocketAi", user);
    const models = Object.fromEntries(Object.entries(s.models).map(([k, m]) => [k, { id: m.id, ready: on && m.ready, bytes: m.bytes, updated: m.updated, label: m.label, mb: m.mb, name: m.name }]));
    return { on, ready: on && s.ready, bytes: s.bytes, updated: s.updated, label: s.label, models };
  });
  router.get("/api/pocket/:v/model.gguf", (ctx) => { // the version is in the address so a new model is a new download; the loader needs it to end in .gguf
    const user = requireUser(ctx);
    if (!featureOn("pocketAi", user)) throw new HttpError(403, "Pocket Simrah isn't switched on for your account.");
    if (!pocketStatus().ready) throw new HttpError(404, "The pocket model isn't on this server yet. Ask your administrator.");
    if (!serveStatic(ctx.req, ctx.res, pocketDir(), "model.gguf", { contentType: "application/octet-stream", cacheControl: "private, max-age=31536000" })) throw new HttpError(404, "The pocket model isn't on this server yet.");
  });
  router.get("/api/pocket/small/:v/model.gguf", (ctx) => { // the lighter model
    const user = requireUser(ctx);
    if (!featureOn("pocketAi", user)) throw new HttpError(403, "Pocket Simrah isn't switched on for your account.");
    if (!pocketStatus().models.small.ready || !serveStatic(ctx.req, ctx.res, pocketDir(), modelOf("small").file, { contentType: "application/octet-stream", cacheControl: "private, max-age=31536000" })) throw new HttpError(404, "The lighter pocket model isn't on this server yet. Ask your administrator.");
  });
  router.get("/api/admin/pocket", (ctx) => { requireAdmin(ctx); return pocketStatus(); });
  router.post("/api/admin/pocket", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 4_000).catch(() => ({}));
    try { const r = installPocket({ model: b.model === "small" ? "small" : "big", url: typeof b.url === "string" && b.url.trim() ? b.url.trim() : undefined }); adminLog(admin, "pocket-ai", "", "Download the pocket model"); return { ...pocketStatus(), install: r }; }
    catch (e) { throw new HttpError(400, e.message); }
  });
  router.delete("/api/admin/pocket", (ctx) => { const admin = requireAdmin(ctx); if (installState().state === "running") throw new HttpError(409, "The download is still running."); removePocket(ctx.url.searchParams.get("model") === "small" ? "small" : "big"); adminLog(admin, "pocket-ai", "", "Removed the pocket model"); return pocketStatus(); });
}
