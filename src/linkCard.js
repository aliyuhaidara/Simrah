// v3.4 The link card: Administration → App → Link card. Which picture and words a link to Simrah shows when it is shared.
//   GET /api/admin/link-card     PUT { use, title, text }     POST …/picture { image }     DELETE …/picture
// The administrator's own picture is one file in the data folder; its name is its fingerprint, so a changed one is fetched afresh.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "./config.js";
import { HttpError, readJson } from "./http.js";
import { siteOrigin } from "./seo.js";
import { SHARE_CARDS, getShareCard, linkCard, linkCardSaved, saveLinkCard, saveShareCard } from "./settings.js";

const dir = () => resolve(config.dataDir, "link-card");
export function ownCardFile(name) { const f = resolve(dir(), name); return /^[a-f0-9]{16}\.(jpg|png)$/.test(name) && existsSync(f) ? readFileSync(f) : null; }

/** Width and height, read from the file itself. */
export function pictureSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { type: "png", w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { type: "jpg", h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) }; if (m === 0xff || (m >= 0xd0 && m <= 0xd9) || m === 1) { i += m === 0xff ? 1 : 2; continue; } i += 2 + b.readUInt16BE(i + 2); }
  return null;
}
const line = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export function registerLinkCard(router, { requireAdmin, adminLog }) {
  const view = (ctx) => {
    const s = linkCardSaved(), origin = siteOrigin(`${ctx.req.headers["x-forwarded-proto"] || "http"}://${ctx.req.headers.host || ""}`), ids = [...Object.keys(SHARE_CARDS), ...(s.own ? ["own"] : [])];
    return { use: getShareCard(), app: config.appName, origin, title: s.title || "", text: s.text || "", cards: ids.map((id) => { const c = linkCard(id); return { id, name: c.name, path: c.path, width: c.width, height: c.height, title: SHARE_CARDS[id]?.title || c.title, text: SHARE_CARDS[id]?.text || c.text, link: `${origin}/?card=${id}` }; }) };
  };
  router.get("/api/admin/link-card", (ctx) => { requireAdmin(ctx); return view(ctx); });
  router.put("/api/admin/link-card", async (ctx) => {
    const a = requireAdmin(ctx), b = await readJson(ctx.req);
    if (b.use !== undefined) try { saveShareCard(String(b.use)); } catch (e) { throw new HttpError(400, e.message); }
    if (b.title !== undefined || b.text !== undefined) saveLinkCard({ ...(b.title !== undefined ? { title: line(b.title, 90) } : {}), ...(b.text !== undefined ? { text: line(b.text, 300) } : {}) });
    adminLog?.(a, "link-card", null, getShareCard()); return view(ctx);
  });
  router.post("/api/admin/link-card/picture", async (ctx) => {
    const a = requireAdmin(ctx), b = await readJson(ctx.req, 2_000_000), m = /^data:image\/(?:jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.image || ""));
    if (!m) throw new HttpError(400, "Choose a JPG or PNG picture."); const buf = Buffer.from(m[1], "base64"), size = pictureSize(buf);
    if (!size) throw new HttpError(400, "That picture could not be read."); if (size.w < 300 || size.h < 157) throw new HttpError(400, "That picture is too small. Use one at least 1200 by 630.");
    const v = createHash("sha256").update(buf).digest("hex").slice(0, 16); mkdirSync(dir(), { recursive: true });
    for (const f of readdirSync(dir())) if (/^[a-f0-9]{16}\.(jpg|png)$/.test(f) && !f.startsWith(v)) unlinkSync(resolve(dir(), f));
    writeFileSync(resolve(dir(), `${v}.${size.type}`), buf); saveLinkCard({ own: { v, type: size.type, w: size.w, h: size.h } }); saveShareCard("own"); adminLog?.(a, "link-card", null, "own picture"); return view(ctx);
  });
  router.delete("/api/admin/link-card/picture", (ctx) => {
    const a = requireAdmin(ctx), was = linkCardSaved().own; if (getShareCard() === "own") saveShareCard("wide");
    saveLinkCard({ own: null }); if (was) try { unlinkSync(resolve(dir(), `${was.v}.${was.type}`)); } catch { /* already gone */ } adminLog?.(a, "link-card", null, "own picture removed"); return view(ctx);
  });
}
