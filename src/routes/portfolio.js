// v3.12.2 Portfolio application: a learner's project/showcase collections (portfolios)
// and the items in them. Every portfolio belongs to the signed-in user who made it.
import { randomUUID } from "node:crypto";
import { db, now } from "../db.js";
import { HttpError, readJson } from "../http.js";

const STATUS = new Set(["draft", "published", "archived"]);
const KINDS = new Set(["note", "link", "file", "image", "video"]);
const slugOf = (title) => String(title || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-+$)/g, "") || "portfolio";
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function ownPortfolio(user, id) {
  const p = db.get("SELECT * FROM portfolios WHERE id=? AND user_id=?", id, user.id);
  if (!p) throw new HttpError(404, "Portfolio not found.");
  return p;
}
function ownItem(user, portfolioId, itemId) {
  const item = db.get("SELECT * FROM portfolio_items WHERE id=? AND portfolio_id=? AND user_id=?", itemId, portfolioId, user.id);
  if (!item) throw new HttpError(404, "Item not found.");
  return item;
}

export function registerPortfolio(router, { requireUser, requireAdmin, adminLog } = {}) {
  const authed = (ctx) => requireUser(ctx);

  /* ---------- portfolios ---------- */

  router.get("/api/portfolios", (ctx) => {
    const user = authed(ctx);
    const portfolios = db.all(
      `SELECT p.*, (SELECT COUNT(*) FROM portfolio_items i WHERE i.portfolio_id = p.id) AS item_count
       FROM portfolios p WHERE p.user_id = ? ORDER BY p.updated_at DESC`,
      user.id);
    return { portfolios };
  });

  /** Create a portfolio. */
  router.post("/api/portfolios", async (ctx) => {
    const user = authed(ctx);
    const b = await readJson(ctx.req);
    const title = str(b.title, 200);
    if (!title) throw new HttpError(400, "Give the portfolio a title.");
    const status = b.status && STATUS.has(b.status) ? b.status : "draft";
    const summary = str(b.summary, 2000);
    const cover = str(b.cover, 500);
    let slug = slugOf(b.slug || title);
    while (db.get("SELECT id FROM portfolios WHERE user_id=? AND slug=?", user.id, slug)) slug = slug + "-" + randomUUID().slice(0, 4);
    const id = randomUUID();
    const stamp = now();
    db.run("INSERT INTO portfolios (id, user_id, title, slug, summary, cover, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)",
      id, user.id, title, slug, summary, cover, status, stamp, stamp);
    if (adminLog) adminLog(user, "portfolio.create", id, title);
    return { id, slug, status };
  });

  /** One portfolio, with its items. */
  router.get("/api/portfolios/:id", (ctx) => {
    const user = authed(ctx);
    const p = ownPortfolio(user, ctx.params.id);
    const items = db.all("SELECT * FROM portfolio_items WHERE portfolio_id=? AND user_id=? ORDER BY position, created_at", p.id, user.id);
    return { portfolio: p, items };
  });

  /** Rename, re-summarise, re-cover or re-status a portfolio. */
  router.patch("/api/portfolios/:id", async (ctx) => {
    const user = authed(ctx);
    const p = ownPortfolio(user, ctx.params.id);
    const b = await readJson(ctx.req);
    const fields = [];
    const params = [];
    if (b.title !== undefined) { const title = str(b.title, 200); if (!title) throw new HttpError(400, "Title cannot be empty."); fields.push("title=?"); params.push(title); }
    if (b.slug !== undefined) { const slug = slugOf(b.slug); if (!slug) throw new HttpError(400, "Slug cannot be empty."); const clash = db.get("SELECT id FROM portfolios WHERE user_id=? AND slug=? AND id<>?", user.id, slug, p.id); if (clash) throw new HttpError(409, "That slug is already in use."); fields.push("slug=?"); params.push(slug); }
    if (b.summary !== undefined) { fields.push("summary=?"); params.push(str(b.summary, 2000)); }
    if (b.cover !== undefined) { fields.push("cover=?"); params.push(str(b.cover, 500)); }
    if (b.status !== undefined) { if (!STATUS.has(b.status)) throw new HttpError(400, "Status must be draft, published or archived."); fields.push("status=?"); params.push(b.status); }
    if (fields.length) { fields.push("updated_at=?"); params.push(now()); db.run(`UPDATE portfolios SET ${fields.join(",")} WHERE id=? AND user_id=?`, ...params, p.id, user.id); if (adminLog) adminLog(user, "portfolio.update", p.id, fields.join(",")); }
    return { ok: true };
  });

  /** Delete a portfolio and everything in it. */
  router.delete("/api/portfolios/:id", (ctx) => {
    const user = authed(ctx);
    const p = ownPortfolio(user, ctx.params.id);
    db.tx(() => {
      db.run("DELETE FROM portfolio_items WHERE portfolio_id=? AND user_id=?", p.id, user.id);
      db.run("DELETE FROM portfolios WHERE id=? AND user_id=?", p.id, user.id);
    });
    if (adminLog) adminLog(user, "portfolio.delete", p.id, p.title);
    return { ok: true };
  });

  /* ---------- items ---------- */

  router.get("/api/portfolios/:id/items", (ctx) => {
    const user = authed(ctx);
    ownPortfolio(user, ctx.params.id);
    return { items: db.all("SELECT * FROM portfolio_items WHERE portfolio_id=? AND user_id=? ORDER BY position, created_at", ctx.params.id, user.id) };
  });

  /** Add an item to a portfolio. */
  router.post("/api/portfolios/:id/items", async (ctx) => {
    const user = authed(ctx);
    const p = ownPortfolio(user, ctx.params.id);
    const b = await readJson(ctx.req);
    const title = str(b.title, 200);
    if (!title) throw new HttpError(400, "Give the item a title.");
    const kind = b.kind && KINDS.has(b.kind) ? b.kind : "note";
    const body = str(b.body, 10000);
    const url = str(b.url, 1000);
    const image = str(b.image, 1000);
    const position = Number.isFinite(Number(b.position)) ? Number(b.position) : 0;
    const id = randomUUID();
    const stamp = now();
    db.run("INSERT INTO portfolio_items (id, portfolio_id, user_id, title, body, kind, url, image, position, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      id, p.id, user.id, title, body, kind, url, image, position, stamp, stamp);
    if (adminLog) adminLog(user, "portfolio.item.create", id, title);
    return { id };
  });

  router.patch("/api/portfolios/:id/items/:itemId", async (ctx) => {
    const user = authed(ctx);
    ownPortfolio(user, ctx.params.id);
    const item = ownItem(user, ctx.params.id, ctx.params.itemId);
    const b = await readJson(ctx.req);
    const fields = [];
    const params = [];
    if (b.title !== undefined) { const title = str(b.title, 200); if (!title) throw new HttpError(400, "Title cannot be empty."); fields.push("title=?"); params.push(title); }
    if (b.body !== undefined) { fields.push("body=?"); params.push(str(b.body, 10000)); }
    if (b.kind !== undefined) { if (!KINDS.has(b.kind)) throw new HttpError(400, "kind must be note, link, file, image or video."); fields.push("kind=?"); params.push(b.kind); }
    if (b.url !== undefined) { fields.push("url=?"); params.push(str(b.url, 1000)); }
    if (b.image !== undefined) { fields.push("image=?"); params.push(str(b.image, 1000)); }
    if (b.position !== undefined) { fields.push("position=?"); params.push(Number(b.position) || 0); }
    if (fields.length) { fields.push("updated_at=?"); params.push(now()); db.run(`UPDATE portfolio_items SET ${fields.join(",")} WHERE id=?`, ...params, item.id); if (adminLog) adminLog(user, "portfolio.item.update", item.id, fields.join(",")); }
    return { ok: true };
  });

  router.delete("/api/portfolios/:id/items/:itemId", (ctx) => {
    const user = authed(ctx);
    ownPortfolio(user, ctx.params.id);
    const item = ownItem(user, ctx.params.id, ctx.params.itemId);
    db.run("DELETE FROM portfolio_items WHERE id=? AND portfolio_id=? AND user_id=?", item.id, ctx.params.id, user.id);
    if (adminLog) adminLog(user, "portfolio.item.delete", item.id, item.title);
    return { ok: true };
  });
}
