// v2.85 Anchor papers. For a Master's or PhD study Simrah chooses the three best recent journal articles to build the
// work around: published in the last three years, in a peer-reviewed journal, closest to the study's question and
// complementary (not three versions of the same paper). They are real records from the literature database, never
// invented; the choice is stored on the library entry (data.anchor) so the library, the Plan page and the whole-paper
// writer all see the same three. Used by the Research project routes and by "Write my whole thesis".
import { db, now, parse } from "./db.js";
import { HttpError, readJson } from "./http.js";

export const ANCHOR_COUNT = 3;
export const ANCHOR_YEARS = 3;
const GRAD = /master|m\.?sc\b|mba\b|m\.?ed\b|m\.?phil|ph\.?d|doctor/i;
/** Master's and doctoral levels, however the project names them ("masters", "PhD", "Master's dissertation (M.Sc.)"). */
export const isGradLevel = (level) => GRAD.test(String(level || ""));
/** The oldest publication date an anchor may have: exactly three years before today. */
export function anchorCutoff(from = new Date()) {
  const d = new Date(from); d.setFullYear(d.getFullYear() - ANCHOR_YEARS);
  return d.toISOString().slice(0, 10);
}
const clip = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const norm = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
const doiOf = (v) => String(v || "").toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, "").trim();

/** The anchors of a project, in rank order, as library entries. */
export function anchorsOf(projectId) {
  return db.all("SELECT * FROM research_items WHERE project_id=? AND kind='source'", projectId)
    .map((r) => ({ ...r, data: parse(r.data, {}) })).filter((r) => r.data.anchor)
    .sort((a, b) => (a.data.anchor.rank || 9) - (b.data.anchor.rank || 9));
}

/** A line for the writer: the anchors as "S3 (rank 1): …", so the chapters lean on them. */
export function anchorBrief(projectId) {
  const all = db.all("SELECT id,title,data FROM research_items WHERE project_id=? AND kind='source' ORDER BY position, created_at", projectId);
  return all.map((r, i) => ({ n: i + 1, title: r.title, d: parse(r.data, {}) })).filter((s) => s.d.anchor)
    .sort((a, b) => a.d.anchor.rank - b.d.anchor.rank);
}

function findSource(projectId, w) {
  const d = doiOf(w.doi), t = norm(w.title);
  return db.all("SELECT * FROM research_items WHERE project_id=? AND kind='source'", projectId).find((r) => {
    const x = parse(r.data, {});
    return (d && doiOf(x.doi) === d) || (w.id && x.id === w.id) || (t.length > 12 && norm(r.title) === t);
  }) || null;
}

/**
 * Chooses and stores the anchors.
 *   deps: { alexJson, mapWork, SELECT, insertItem }  (from the research routes)
 *   askJson(prompt) → the model's JSON, or throws
 * Returns { anchors: [{ id, title, rank, role, why }], pool, cutoff } — empty when the database has nothing recent.
 */
export async function pickAnchors(deps, proj, user, { askJson, keywords = [], question = "" } = {}) {
  const { alexJson, mapWork, SELECT, insertItem } = deps;
  const cutoff = anchorCutoff(), cutYear = Number(cutoff.slice(0, 4));
  const q0 = clip(question || proj.question || proj.title, 220), t0 = clip(proj.title, 160), f0 = clip(proj.field, 80);
  const queries = [...new Set([q0, `${f0} ${t0}`.trim(), ...keywords.slice(0, 3).map((k) => clip(`${f0} ${k}`, 160))].filter((q) => q.length > 5))].slice(0, 5);
  const pool = new Map();
  for (const q of queries) {
    const r = await alexJson(`/works?search=${encodeURIComponent(q)}&per-page=25&filter=has_doi:true,type:article,primary_location.source.type:journal,from_publication_date:${cutoff}&select=${SELECT}`);
    if (r.error && !pool.size) throw new HttpError(r.error === 429 ? 503 : 502, "The literature database is busy or unreachable. Try again in a minute.");
    (r.data?.results || []).forEach((raw, order) => {
      const w = mapWork(raw);
      // not older than three years, a real article with authors, a journal and something to read
      if (!w.title || !w.authors.length || !w.venue || !w.doi) return;
      if (w.date ? w.date < cutoff : !(w.year > cutYear)) return;
      if (String(w.abstract || "").length < 120) return;
      const key = doiOf(w.doi) || norm(w.title);
      const have = pool.get(key);
      if (have) { have.hits += 1; return; }
      pool.set(key, { w, order, hits: 1 });
    });
  }
  const list = [...pool.values()];
  if (!list.length) return { anchors: [], pool: 0, cutoff };
  // the order to fall back on when the model can't be asked: found by several searches, then closest, then cited more per year
  const age = (w) => Math.max(0.5, (Date.now() - Date.parse(w.date || `${w.year}-07-01`)) / 31_557_600_000);
  const score = (c) => c.hits * 10 - c.order * 0.6 + Math.min(10, (c.w.cited || 0) / age(c.w));
  list.sort((a, b) => score(b) - score(a));
  const cand = list.slice(0, 30);

  let picks = [];
  try {
    const j = await askJson(`Choose the ${ANCHOR_COUNT} best ANCHOR papers for this ${/ph\.?d|doctor/i.test(proj.level || "") ? "doctoral" : "Master's"} study: the journal articles it should be built around and measured against.\n\nStudy: ${t0}\nResearch question: ${q0 || "(derive it from the title)"}\nField: ${f0 || "(not set)"}\n\nCandidates (all are peer-reviewed journal articles published after ${cutoff}):\n${cand.map((c, i) => `[${i + 1}] ${c.w.title} | ${c.w.authors.slice(0, 3).join(", ")} | ${c.w.venue}, ${c.w.year} | cited ${c.w.cited || 0}\n${clip(c.w.abstract, 420)}`).join("\n\n")}\n\nPick the three that together serve the study best: the closest to its question and setting, methodologically strong, from reputable journals, and complementary (for example the closest match, a strong methodological model, and the most recent evidence), not three versions of the same paper. Return ONLY JSON: {"picks":[{"n":1,"role":"Closest to your question","why":"one sentence on why it anchors this study"}]} with exactly ${ANCHOR_COUNT} picks, n being the candidate number.`);
    for (const p of Array.isArray(j?.picks) ? j.picks : []) {
      const n = Math.round(Number(p?.n));
      if (n >= 1 && n <= cand.length && !picks.some((x) => x.n === n)) picks.push({ n, role: clip(p.role, 60), why: clip(p.why, 280) });
    }
  } catch (e) { if (/paused|429|allowance|budget/i.test(String(e?.message))) throw e; /* otherwise fall back to the ranking */ }
  picks = picks.slice(0, ANCHOR_COUNT);
  for (let i = 0; picks.length < Math.min(ANCHOR_COUNT, cand.length) && i < cand.length; i++) if (!picks.some((x) => x.n === i + 1)) picks.push({ n: i + 1, role: "", why: "" });

  // forget the earlier choice, then store this one on the library entries (adding any paper that isn't in the library yet)
  for (const r of db.all("SELECT id,data FROM research_items WHERE project_id=? AND kind='source'", proj.id)) {
    const d = parse(r.data, {}); if (!d.anchor) continue;
    delete d.anchor; db.run("UPDATE research_items SET data=? WHERE id=?", JSON.stringify(d), r.id);
  }
  const out = [], roles = ["Closest to your question", "Methodological model", "Latest evidence"];
  picks.forEach((p, i) => {
    const { w } = cand[p.n - 1], rank = i + 1;
    const anchor = { rank, role: p.role || roles[i] || "Anchor paper", why: p.why || `Published ${w.year} in ${w.venue}, closely matched to your topic.`, picked: now(), since: cutoff };
    const have = findSource(proj.id, w);
    if (have) {
      const d = parse(have.data, {}); db.run("UPDATE research_items SET data=? WHERE id=?", JSON.stringify({ ...w, ...d, anchor }), have.id);
      out.push({ id: have.id, title: have.title, ...anchor });
    } else {
      const id = insertItem(proj, user, "source", w.title, [w.abstract, w.authors.join(", "), w.year].filter(Boolean).join("\n"), { ...w, anchor }, "simrah");
      out.push({ id, title: w.title, ...anchor });
    }
  });
  db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", proj.id, now(), "simrah", "Chose the anchor papers", out.map((a) => clip(a.title, 60)).join(" | ").slice(0, 200));
  return { anchors: out, pool: list.length, cutoff };
}

/**
 * The routes: GET/POST /api/research/projects/:id/anchors
 *   GET → { eligible, anchors, cutoff }
 *   POST { again } → chooses (or, when they exist and again isn't set, returns them)
 */
export function registerAnchors(router, d) {
  const { requireUser, requireResearcher, requireResearchPlan, assertCanAsk, assertBudget, researchCallsLeft, noteAsk, alexJson, mapWork, SELECT, insertItem, system, completeJson, alexOn } = d;
  const own = (ctx) => {
    const user = requireUser(ctx); requireResearcher(user);
    const proj = db.get("SELECT * FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!proj) throw new HttpError(404, "Project not found.");
    return { user, proj };
  };
  const pub = (r) => ({ id: r.id, title: r.title, ...r.data.anchor, authors: r.data.authors || [], year: r.data.year || null, venue: r.data.venue || "", doi: r.data.doi || null });
  router.get("/api/research/projects/:id/anchors", (ctx) => {
    const { proj } = own(ctx);
    return { eligible: isGradLevel(proj.level), anchors: anchorsOf(proj.id).map(pub), cutoff: anchorCutoff() };
  });
  router.post("/api/research/projects/:id/anchors", async (ctx) => {
    const { user, proj } = own(ctx); requireResearchPlan(user);
    const b = await readJson(ctx.req, 20_000).catch(() => ({}));
    if (!isGradLevel(proj.level)) throw new HttpError(400, "Anchor papers are chosen for Master's and PhD projects. Set the project's level first.");
    const have = anchorsOf(proj.id);
    if (have.length && !b.again) return { anchors: have.map(pub), cutoff: anchorCutoff(), kept: true };
    alexOn(user); assertCanAsk(user); assertBudget();
    if (user.role !== "admin" && researchCallsLeft(user.id) <= 0) throw new HttpError(429, "You have used today's research AI allowance. It resets tomorrow.");
    const r = await pickAnchors({ alexJson, mapWork, SELECT, insertItem }, proj, user, {
      keywords: parse(proj.meta, {}).keywords || [],
      askJson: async (prompt) => { const j = await completeJson({ system: system(user.profile), purpose: "research", task: "anchors", userId: user.id, smart: true, maxTokens: 900, messages: [{ role: "user", content: prompt }] }); noteAsk(user.id); return j; },
    });
    if (!r.anchors.length) throw new HttpError(404, `No recent journal article (published after ${r.cutoff}) matched this study in the literature database. Widen the title or question, then try again.`);
    return { anchors: anchorsOf(proj.id).map(pub), cutoff: r.cutoff, pool: r.pool };
  });
}
