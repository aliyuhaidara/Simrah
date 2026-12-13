// v2.79 Paper layout: the institution's logo, a header, a footer, page numbers and a watermark for a research paper.
// Stored apart from the project settings (a logo is far bigger than the 8 KB the settings allow). The last layout a person
// saves is also kept as their default ("user:<id>"), so the next project starts with the same logo and header.
import { db, now, parse } from "./db.js";
import { HttpError, readJson } from "./http.js";

const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, n);
const pick = (v, list, d) => (list.includes(v) ? v : d);
const LOGO_MAX = 360000; // characters of base64: a logo resized to about 600 px is far below this
export const LOGO_RE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;

export const EMPTY_LAYOUT = {
  logo: "", logoW: 0, logoH: 0,
  institution: "", department: "",
  titleLogo: "center", titleLogoSize: "medium",            // where the logo sits on the title page: left | center | right | off
  headerLogo: false, headerLogoSide: "left",                 // a small logo in the page header
  headerText: "", headerAlign: "center",
  footerText: "", footerAlign: "center",
  pageNumbers: true, pageNumberAlign: "center",
  skipTitlePage: true,                                       // no header or footer on the title page
  watermark: "none", watermarkText: "DRAFT", watermarkStrength: "light", // none | text | logo
};

/** Cleans whatever the browser sent into a layout that is safe to store and to put in a document. */
export function cleanLayout(b = {}) {
  const l = { ...EMPTY_LAYOUT };
  const logo = String(b.logo || "");
  if (logo) {
    if (logo.length > LOGO_MAX) throw new HttpError(413, "That logo file is too large. Use a smaller picture.");
    if (!LOGO_RE.test(logo)) throw new HttpError(400, "The logo must be a PNG or JPG picture.");
    l.logo = logo; l.logoW = Math.min(4000, Math.max(1, Math.round(Number(b.logoW) || 0))); l.logoH = Math.min(4000, Math.max(1, Math.round(Number(b.logoH) || 0)));
    if (!Number(b.logoW) || !Number(b.logoH)) { l.logoW = 300; l.logoH = 300; }
  }
  l.institution = clip(b.institution, 160); l.department = clip(b.department, 160);
  l.titleLogo = pick(b.titleLogo, ["left", "center", "right", "off"], "center");
  l.titleLogoSize = pick(b.titleLogoSize, ["small", "medium", "large"], "medium");
  l.headerLogo = !!b.headerLogo && !!l.logo; l.headerLogoSide = pick(b.headerLogoSide, ["left", "center", "right"], "left");
  l.headerText = clip(b.headerText, 140); l.headerAlign = pick(b.headerAlign, ["left", "center", "right"], "center");
  l.footerText = clip(b.footerText, 140); l.footerAlign = pick(b.footerAlign, ["left", "center", "right"], "center");
  l.pageNumbers = b.pageNumbers !== false; l.pageNumberAlign = pick(b.pageNumberAlign, ["left", "center", "right"], "center");
  l.skipTitlePage = b.skipTitlePage !== false;
  l.watermark = pick(b.watermark, ["none", "text", "logo"], "none");
  if (l.watermark === "logo" && !l.logo) l.watermark = "none";
  l.watermarkText = clip(b.watermarkText, 40) || "DRAFT";
  l.watermarkStrength = pick(b.watermarkStrength, ["light", "medium"], "light");
  return l;
}

export function registerLayout(router, { requireUser, requireResearcher }) {
  const own = (ctx) => {
    const user = requireUser(ctx); requireResearcher(user);
    const proj = db.get("SELECT id FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!proj) throw new HttpError(404, "Project not found.");
    return { user, proj };
  };
  const read = (key) => { const r = db.get("SELECT data FROM research_layout WHERE project_id=?", key); return r ? { ...EMPTY_LAYOUT, ...parse(r.data, {}) } : null; };

  // The project's own layout; if it has none yet, the person's last one (flagged `inherited`) so a new project starts ready.
  router.get("/api/research/projects/:id/layout", (ctx) => {
    const { user, proj } = own(ctx);
    const mine = read(proj.id);
    if (mine) return { layout: mine, inherited: false };
    const base = read(`user:${user.id}`);
    return { layout: base || { ...EMPTY_LAYOUT }, inherited: !!base };
  });
  router.put("/api/research/projects/:id/layout", async (ctx) => {
    const { user, proj } = own(ctx);
    const layout = cleanLayout(await readJson(ctx.req, 700_000));
    const json = JSON.stringify(layout), at = now();
    db.tx(() => {
      for (const key of [proj.id, `user:${user.id}`]) db.run("INSERT INTO research_layout (project_id, data, updated_at) VALUES (?,?,?) ON CONFLICT(project_id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at", key, json, at);
    });
    return { layout, inherited: false };
  });
  router.delete("/api/research/projects/:id/layout", (ctx) => {
    const { proj } = own(ctx);
    // An explicit empty layout, so this paper does not fall back to the person's last one; new papers still start from it.
    db.run("INSERT INTO research_layout (project_id, data, updated_at) VALUES (?,?,?) ON CONFLICT(project_id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at", proj.id, JSON.stringify({ ...EMPTY_LAYOUT }), now());
    return { ok: true };
  });
}
