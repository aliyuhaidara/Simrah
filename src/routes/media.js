// v2.51 Simrah Player: free live TV and radio (see src/media/channels.js).
//   GET /api/media/tv?q=&cat=&country=&page=     channels with their streams (https only)
//   GET /api/media/radio?q=&country=&tag=        radio stations
//   GET/PUT /api/admin/media                     Simrah picks (admin's own channels) and hidden channels
import { featureOn } from "../control.js";
import { HttpError, readJson } from "../http.js";
import { guide } from "../media/guide.js";
import { TV_CATEGORIES, loadTv, mediaSettings, saveMediaSettings, searchRadio, searchTv } from "../media/channels.js";

export function registerMedia(router, { requireUser, requireAdmin, adminLog }) {
  const open = (ctx, ...parts) => { const u = requireUser(ctx); if (!parts.some((k) => featureOn(k, u))) throw new HttpError(403, "The player is switched off at the moment."); return u; };
  router.get("/api/media/tv", async (ctx) => {
    open(ctx, ...(ctx.url.searchParams.get("cat") === "sports" ? ["liveSports", "liveTv"] : ctx.url.searchParams.get("hausa") === "1" ? ["hausaTv"] : ["liveTv", "hausaTv", "liveSports"]));
    const p = ctx.url.searchParams;
    const tv = await loadTv();
    const r = searchTv(tv.list, { q: String(p.get("q") || "").slice(0, 60), cat: p.get("cat") || "", sport: String(p.get("sport") || "").slice(0, 20), hausa: p.get("hausa") === "1", country: String(p.get("country") || "").toUpperCase().slice(0, 2), page: Math.max(0, Math.min(200, Number(p.get("page")) || 0)) });
    return { ...r, categories: TV_CATEGORIES.map(([id, label]) => ({ id, label, n: r.counts[id] || 0 })), updated: tv.at ? new Date(tv.at).toISOString() : null, unavailable: !tv.list.length && !mediaSettings().featured.length ? (tv.error || "The channel list couldn't be loaded.") : "" };
  });
  router.get("/api/media/guide", (ctx) => { open(ctx, "liveTv", "liveSports"); return guide(); });
  router.get("/api/media/radio", async (ctx) => {
    open(ctx, "radio");
    const p = ctx.url.searchParams;
    try { return { items: await searchRadio({ q: String(p.get("q") || "").slice(0, 60), country: String(p.get("country") || "").toUpperCase().slice(0, 2), tag: String(p.get("tag") || "").slice(0, 30) }) }; }
    catch (e) { throw new HttpError(502, "The radio directory can't be reached right now. Try again in a moment."); }
  });
  router.get("/api/admin/media", async (ctx) => { requireAdmin(ctx); const tv = await loadTv().catch(() => ({ list: [] })); return { ...mediaSettings(), channels: tv.list?.length || 0, updated: tv.at ? new Date(tv.at).toISOString() : null, error: tv.error || "" }; });
  router.put("/api/admin/media", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req);
    let saved; try { saved = saveMediaSettings(b); } catch (e) { throw new HttpError(400, e.message); }
    adminLog(admin, "media", null, `${saved.featured.length} picks, ${saved.hidden.length} hidden`);
    return saved;
  });
  router.post("/api/admin/media/refresh", async (ctx) => { const admin = requireAdmin(ctx); const tv = await loadTv({ force: true }); adminLog(admin, "media-refresh", null, `${tv.list.length} channels`); return { channels: tv.list.length, error: tv.error || "" }; });
}
