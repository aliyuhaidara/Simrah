// v2.50 Skill Hub: free ways to learn a skill.
//   GET    /api/skills?q=&cat=&cost=&ng=     the hand-picked database (src/skillHub/catalog.js), searched by the title, about and tags
//   GET    /api/skills/live?q=                live results from open sources: ESCO (the EU skills and occupations taxonomy),
//                                             Coursera's public catalogue and Wikiversity (free, open lessons). No keys, no AI.
//   GET    /api/skills/saved                  the signed-in learner's saved list
//   POST   /api/skills/saved                  { id | title+url }  save one      DELETE /api/skills/saved/:key  remove it
import { createHash } from "node:crypto";
import { db, now } from "../db.js";
import { featureOn } from "../control.js";
import { HttpError, readJson } from "../http.js";
import { SKILLS, SKILL_CATEGORIES, skillById } from "../skillHub/catalog.js";

const TTL = 6 * 3600_000, cache = new Map();
const clean = (s, n) => String(s || "").replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim().slice(0, n);
const key = (url) => createHash("sha1").update(String(url)).digest("hex").slice(0, 16);

async function getJson(url, ms = 6000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal, headers: { accept: "application/json", "user-agent": "Simrah-SkillHub/1.0" } }); if (!r.ok) throw new Error(`${r.status}`); return await r.json(); }
  finally { clearTimeout(t); }
}
const sources = {
  // ESCO: official skills taxonomy of the European Commission (free, no key). Gives the skill's name and a description.
  async esco(q) {
    const j = await getJson(`https://ec.europa.eu/esco/api/search?text=${encodeURIComponent(q)}&type=skill&language=en&limit=6`);
    return (j?._embedded?.results || []).map((x) => ({ title: clean(x.title, 120), about: clean(x.description?.en?.literal || x.preferredLabel?.en || "", 220), url: x.uri ? `https://esco.ec.europa.eu/en/classification/skill?uri=${encodeURIComponent(x.uri)}` : "", provider: "ESCO skills" })).filter((x) => x.title);
  },
  // Coursera's public catalogue search (courses you can usually audit for free).
  async coursera(q) {
    const j = await getJson(`https://api.coursera.org/api/courses.v1?q=search&query=${encodeURIComponent(q)}&limit=8&fields=name,slug,description,photoUrl`);
    return (j?.elements || []).map((x) => ({ title: clean(x.name, 140), about: clean(x.description, 220), url: x.slug ? `https://www.coursera.org/learn/${x.slug}` : "", provider: "Coursera (audit free)", image: x.photoUrl || "" })).filter((x) => x.title && x.url);
  },
  // Wikiversity: free learning materials written by volunteers.
  async wikiversity(q) {
    const j = await getJson(`https://en.wikiversity.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=6&format=json&origin=*`);
    return (j?.query?.search || []).map((x) => ({ title: clean(x.title, 120), about: clean(x.snippet, 220), url: `https://en.wikiversity.org/wiki/${encodeURIComponent(String(x.title).replace(/ /g, "_"))}`, provider: "Wikiversity (open lessons)" }));
  },
};
export async function liveSearch(q) {
  const k = q.toLowerCase();
  const hit = cache.get(k);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  const names = Object.keys(sources), out = { esco: [], coursera: [], wikiversity: [], failed: [] };
  await Promise.all(names.map(async (n) => { try { out[n] = await sources[n](q); } catch { out.failed.push(n); } }));
  if (out.failed.length < names.length) { if (cache.size > 200) cache.delete(cache.keys().next().value); cache.set(k, { at: Date.now(), data: out }); }
  return out;
}
export function searchCatalog({ q = "", cat = "", cost = "", ng = false } = {}) {
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  const score = (s) => { if (!words.length) return 1; const hay = `${s.title} ${s.provider} ${s.about} ${s.tags.join(" ")} ${s.cat}`.toLowerCase(); let n = 0; for (const w of words) { if (s.tags.some((t) => t === w)) n += 4; else if (s.title.toLowerCase().includes(w)) n += 3; else if (hay.includes(w)) n += 1; else return 0; } return n; };
  return SKILLS.filter((s) => (!cat || s.cat === cat) && (!cost || s.cost === cost) && (!ng || s.ng)).map((s) => [s, score(s)]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([s]) => s);
}

export function registerSkillHub(router, { requireUser }) {
  const open = (ctx) => { const u = requireUser(ctx); if (!featureOn("skillHub", u)) throw new HttpError(403, "Skill Hub is switched off at the moment."); return u; };
  router.get("/api/skills", (ctx) => {
    open(ctx);
    const p = ctx.url.searchParams;
    return { categories: SKILL_CATEGORIES.map(([id, label, icon]) => ({ id, label, icon })), total: SKILLS.length, skills: searchCatalog({ q: String(p.get("q") || "").slice(0, 80), cat: p.get("cat") || "", cost: p.get("cost") || "", ng: p.get("ng") === "1" }) };
  });
  router.get("/api/skills/live", async (ctx) => {
    open(ctx);
    const q = String(ctx.url.searchParams.get("q") || "").trim().slice(0, 80);
    if (q.length < 2) throw new HttpError(400, "Type a skill, like “data analysis” or “welding”.");
    return { q, ...(await liveSearch(q)) };
  });
  router.get("/api/skills/saved", (ctx) => {
    const u = open(ctx);
    return { saved: db.all("SELECT key, title, url, provider, about, created_at FROM skill_saves WHERE user_id=? ORDER BY created_at DESC LIMIT 200", u.id) };
  });
  router.post("/api/skills/saved", async (ctx) => {
    const u = open(ctx), b = await readJson(ctx.req);
    const s = skillById[b.id] || null;
    const title = clean(s?.title || b.title, 140), url = String(s?.url || b.url || "");
    if (!title || !/^https:\/\/[^\s]+$/.test(url) || url.length > 500) throw new HttpError(400, "That resource can't be saved.");
    if (db.get("SELECT COUNT(*) n FROM skill_saves WHERE user_id=?", u.id).n >= 200) throw new HttpError(409, "Your list is full (200). Remove some first.");
    db.run("INSERT OR REPLACE INTO skill_saves (user_id, key, title, url, provider, about, created_at) VALUES (?,?,?,?,?,?,?)", u.id, key(url), title, url, clean(s?.provider || b.provider, 80), clean(s?.about || b.about, 240), now());
    return { ok: true, key: key(url) };
  });
  router.delete("/api/skills/saved/:key", (ctx) => { const u = open(ctx); db.run("DELETE FROM skill_saves WHERE user_id=? AND key=?", u.id, ctx.params.key); return { ok: true }; });
}
