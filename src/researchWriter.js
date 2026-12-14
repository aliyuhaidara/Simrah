// v2.77 The whole-paper writer: one engine for "Write my whole thesis / article" and the old "Run the whole pipeline".
// The manuscript lives in its OWN table (research_manuscript), apart from the Write tab and the paper preview, so a run
// never replaces what the researcher has written. "Send to Write" copies chapters across, only when asked.
//   brief → harvest sources → (themes) → chapters in small batches → front matter → abstract → examiner's read → citation check
// Every step is saved as it finishes, so a run can be stopped, paused (daily allowance) or interrupted and then resumed.
import { db, now, parse } from "./db.js";
import { pickAnchors, anchorBrief } from "./researchAnchors.js";
import { HttpError, readJson } from "./http.js";
import { completeFull, completeJson } from "./engine/ai.js";
import { webSearchEnabled } from "./config.js";
import { buildStructure, batchesOf, estimateCalls, STRUCTURES, DEPTHS, LEVELS, QUALITIES, defaultStructure } from "./researchStructure.js";
import { writerAdmin, writerAllowed } from "./researchWriterAccess.js";
import { loadDataset, TITLES } from "./thesisJob.js";
import { DATASETS, suggestDataset, runExperiment, resultTables, datasetTable, pythonScript } from "./experiment.js";
import { SPEC_GUIDE, cleanSpec, simulateData, statsTables, designTable, csvOf, instrumentTables } from "./simulate.js";

const jobs = new Map(); // projectId -> { stop, state }
const clip = (v, n) => String(v || "").trim().slice(0, n);
const words = (t) => String(t || "").split(/\s+/).filter(Boolean).length;
const DEPTH_ORDER = ["concise", "standard", "thorough", "exhaustive"];
class Pause extends Error {}
class Stopped extends Error {}

export const defaultSettings = (kind = "research") => ({
  structure: defaultStructure(kind), level: "masters", depth: "standard", quality: "high", language: "",
  wordLimit: 0, includeLit: true, notes: "", objectives: "",
  // v2.81 more of the study, all optional: where and with whom, the theory, the analysis, the reference style, and the
  // words wanted for any chapter or section (0 = Simrah decides from "How long and deep")
  studyArea: "", population: "", theory: "", analysis: "", citeStyle: "", words: {},
  sources: { mode: "library+search", minLibrary: 0, perSection: 6, maxNew: 40, fromYear: 0, nigeria: true, openOnly: false },
  data: { mode: "shell", dataset: { id: "" }, findings: "", sampleSize: 0, design: "" },
  steps: { brief: true, harvest: true, themes: true, front: true, abstract: true, review: false, citecheck: true },
  front: { author: "", regNo: "", department: "", faculty: "", institution: "", degree: "", supervisor: "", month: "", year: "", dedication: "", acknowledgements: "", funding: "", ethics: "", competing: "", dataAvailability: "", aiUse: "", affiliation: "", corresponding: "", orcid: "" },
});

/* ---------- storage ---------- */
const rowsOf = (pid) => db.all("SELECT * FROM research_manuscript WHERE project_id=? AND key NOT IN ('_state','_titles') ORDER BY ord", pid).map((r) => ({ ...r, data: parse(r.data, {}) }));
const getRow = (pid, key) => { const r = db.get("SELECT * FROM research_manuscript WHERE project_id=? AND key=?", pid, key); return r ? { ...r, data: parse(r.data, {}) } : null; };
const putRow = (pid, r) => db.run("INSERT INTO research_manuscript (project_id,key,grp,ord,title,body,status,data,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(project_id,key) DO UPDATE SET grp=excluded.grp, ord=excluded.ord, title=excluded.title, body=excluded.body, status=excluded.status, data=excluded.data, updated_at=excluded.updated_at",
  pid, r.key, r.grp || "body", r.ord || 0, clip(r.title, 300), String(r.body || "").slice(0, 400_000), r.status || "todo", JSON.stringify(r.data || {}), now());
export function stateOf(pid, kind = "research") {
  const row = db.get("SELECT data FROM research_manuscript WHERE project_id=? AND key='_state'", pid);
  const d = parse(row?.data, {}); const def = defaultSettings(kind);
  const s = d.settings || {};
  return { settings: { ...def, ...s, sources: { ...def.sources, ...(s.sources || {}) }, data: { ...def.data, ...(s.data || {}) }, steps: { ...def.steps, ...(s.steps || {}) }, front: { ...def.front, ...(s.front || {}) } }, run: d.run || { status: "idle" } };
}
const saveState = (pid, st) => putRow(pid, { key: "_state", grp: "meta", ord: -1, title: "state", body: "", status: "meta", data: { settings: st.settings, run: st.run } });

/** Keeps only what the engine understands, and the administrator's ceilings. */
export function cleanSettings(b, cur, user) {
  const adm = writerAdmin(), def = defaultSettings();
  const pick = (v, list, d) => (list.includes(v) ? v : d);
  const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : d);
  const bool = (v, d) => (typeof v === "boolean" ? v : d);
  const s = { ...cur }, x = b || {};
  if (x.structure !== undefined) s.structure = pick(x.structure, Object.keys(STRUCTURES), cur.structure);
  if (x.level !== undefined) s.level = pick(x.level, Object.keys(LEVELS), cur.level);
  if (x.depth !== undefined) { const d = pick(x.depth, DEPTH_ORDER, cur.depth); s.depth = DEPTH_ORDER.indexOf(d) > DEPTH_ORDER.indexOf(adm.maxDepth) && user?.role !== "admin" ? adm.maxDepth : d; }
  if (x.quality !== undefined) s.quality = pick(x.quality, Object.keys(QUALITIES), cur.quality);
  if (x.language !== undefined) s.language = clip(x.language, 30);
  if (x.wordLimit !== undefined) s.wordLimit = num(x.wordLimit, 0, 20000, 0);
  if (x.includeLit !== undefined) s.includeLit = bool(x.includeLit, true);
  if (x.notes !== undefined) s.notes = clip(x.notes, 3000);
  if (x.objectives !== undefined) s.objectives = clip(x.objectives, 3000);
  for (const k of ["studyArea", "population", "theory", "analysis"]) if (x[k] !== undefined) s[k] = clip(x[k], 600);
  if (x.citeStyle !== undefined) s.citeStyle = CITE_STYLES.includes(x.citeStyle) ? x.citeStyle : "";
  if (x.words && typeof x.words === "object") { const w = { ...(cur.words || {}) }; for (const [k, v] of Object.entries(x.words).slice(0, 60)) { const n = num(v, 0, 40000, 0); if (n) w[clip(k, 40)] = n; else delete w[clip(k, 40)]; } s.words = w; }
  if (x.sources) {
    const o = x.sources, c = cur.sources, t = { ...c };
    if (o.mode !== undefined) t.mode = pick(o.mode, ["library", "library+search", "library+search+web"], c.mode);
    if (t.mode === "library+search+web" && !adm.allowWeb && user?.role !== "admin") t.mode = "library+search";
    if (o.minLibrary !== undefined) t.minLibrary = num(o.minLibrary, 0, 200, 0);
    if (o.perSection !== undefined) t.perSection = num(o.perSection, 2, 14, 6);
    if (o.maxNew !== undefined) t.maxNew = Math.min(num(o.maxNew, 0, 300, 40), user?.role === "admin" ? 300 : adm.maxNewSources);
    if (o.fromYear !== undefined) t.fromYear = num(o.fromYear, 0, 2100, 0);
    if (o.nigeria !== undefined) t.nigeria = bool(o.nigeria, true);
    if (o.openOnly !== undefined) t.openOnly = bool(o.openOnly, false);
    s.sources = t;
  }
  if (x.data) {
    const o = x.data, t = { ...cur.data };
    if (o.mode !== undefined) t.mode = pick(o.mode, ["shell", "findings", "experiment", "simulate"], cur.data.mode);
    if (o.sampleSize !== undefined) t.sampleSize = num(o.sampleSize, 0, 1500, 0);
    if (o.design !== undefined) t.design = clip(o.design, 2000);
    if (t.mode === "experiment" && !adm.allowExperiment && user?.role !== "admin") t.mode = "shell";
    if (o.findings !== undefined) t.findings = clip(o.findings, 12000);
    if (o.dataset && typeof o.dataset === "object") t.dataset = { id: clip(o.dataset.id, 40), url: clip(o.dataset.url, 600), target: clip(o.dataset.target, 120), name: clip(o.dataset.name, 120), csv: typeof o.dataset.csv === "string" ? o.dataset.csv.slice(0, 15_000_000) : cur.data.dataset?.csv, drop: Array.isArray(o.dataset.drop) ? o.dataset.drop.map(String).slice(0, 60) : cur.data.dataset?.drop };
    s.data = t;
  }
  if (x.steps) { s.steps = { ...cur.steps }; for (const k of Object.keys(def.steps)) if (typeof x.steps[k] === "boolean") s.steps[k] = x.steps[k]; }
  if (x.front) { s.front = { ...cur.front }; for (const k of Object.keys(def.front)) if (x.front[k] !== undefined) s.front[k] = clip(x.front[k], k === "dedication" || k === "acknowledgements" ? 2000 : 300); }
  return s;
}

/** The reference styles the export knows (the same list as the project settings). */
export const CITE_STYLES = ["APA7", "Harvard", "IEEE", "MLA", "Chicago", "Vancouver"];
/** The outline; v2.81 a chapter or section the researcher gave a word count takes it (its sections share it in proportion). */
const structureOf = (settings, titles) => {
  const st = buildStructure({ structure: settings.structure, level: settings.level, depth: settings.depth, wordLimit: settings.wordLimit, includeLit: settings.includeLit, titles });
  const want = settings.words || {};
  for (const it of st.items) {
    const w = Number(want[it.key]) || 0;
    if (!w || !it.sections?.length) continue;
    const had = it.sections.reduce((n, x) => n + (x.words || 0), 0) || it.sections.length;
    it.sections = it.sections.map((x) => ({ ...x, words: Math.max(60, Math.round(((x.words || had / it.sections.length) / had) * w)) }));
  }
  return st;
};
const isArticle = (settings) => STRUCTURES[settings.structure]?.kind === "article";

/* ---------- the library as the writer sees it ---------- */
const sourcesOf = (pid) => db.all("SELECT id,title,body,data FROM research_items WHERE project_id=? AND kind='source' ORDER BY position, created_at", pid).map((r, i) => ({ n: i + 1, id: r.id, title: r.title, d: parse(r.data, {}), body: r.body }));
const shortRef = (s) => `[S${s.n}] ${(s.d.authors || []).slice(0, 3).join(", ") || "Unknown"}${(s.d.authors || []).length > 3 ? " et al." : ""} (${s.d.year || "n.d."}). ${s.title}.${s.d.venue ? ` ${s.d.venue}.` : ""}`;
/** One reference in the chosen style, for the preview and the Send step (the Word/PDF export builds the same styles). */
const refLine = (s, style = "APA7") => {
  const a = s.d.authors || [], y = s.d.year || "n.d.", t = String(s.title).replace(/\.$/, ""), j = s.d.venue || "", doi = s.d.doi ? `https://doi.org/${s.d.doi}` : "";
  const fam = (n) => { const p = String(n).trim().split(/\s+/); return p.length > 1 ? `${p[p.length - 1]}, ${p.slice(0, -1).map((x) => `${x[0]}.`).join(" ")}` : String(n); };
  const list = (max) => (a.length ? a.slice(0, max).map(fam).join(", ") + (a.length > max ? ", et al." : "") : "Unknown author");
  switch (style) {
    case "Harvard": return `${list(3)} (${y}) '${t}', *${j}*.${doi ? ` Available at: ${doi}.` : ""}`.replace(", **.", ".");
    case "MLA": return `${a.length ? fam(a[0]) + (a.length > 2 ? ", et al." : a.length === 2 ? `, and ${a[1]}` : "") : "Unknown author"}. "${t}." ${j ? `*${j}*, ` : ""}${y}${doi ? `, ${doi}` : ""}.`;
    case "Chicago": return `${list(10)}. "${t}." ${j ? `*${j}* ` : ""}(${y}).${doi ? ` ${doi}.` : ""}`;
    case "IEEE": return `[${s.n}] ${a.length ? a.slice(0, 6).join(", ") + (a.length > 6 ? ", et al." : "") : "Unknown author"}, "${t}," ${j ? `*${j}*, ` : ""}${y}.${s.d.doi ? ` doi: ${s.d.doi}.` : ""}`;
    case "Vancouver": return `${s.n}. ${a.length ? a.slice(0, 6).map((n) => { const p = String(n).trim().split(/\s+/); return p.length > 1 ? `${p[p.length - 1]} ${p.slice(0, -1).map((x) => x[0]).join("")}` : n; }).join(", ") + (a.length > 6 ? ", et al" : "") : "Unknown author"}. ${t}. ${j ? `${j}. ` : ""}${y}.${s.d.doi ? ` doi:${s.d.doi}` : ""}`;
    default: return `${a.length ? a.slice(0, 20).map(fam).join(", ") : "Unknown author"} (${y}). ${t}.${j ? ` *${j}*.` : ""}${doi ? ` ${doi}` : ""}`;
  }
};
const styleOf = (proj, st) => st.settings.citeStyle || parse(proj.meta, {}).citeStyle || "APA7";

export function registerWriter(router, d) {
  const { libraryPassages, requireUser, requireResearcher, requireResearchPlan, assertCanAsk, assertBudget, researchCallsLeft, insertItem, sourceExists, alexJson, mapWork, SELECT, system, noteAsk, toolsOff } = d;

  const own = (ctx) => {
    const user = requireUser(ctx); requireResearcher(user); requireResearchPlan(user);
    const off = toolsOff(); // the two older switches (Write my whole thesis, Run the whole pipeline) still count unless the person has been granted
    if (!writerAllowed(user, off.has("thesis") || off.has("autopilot"))) throw new HttpError(403, "Writing a whole thesis or article is switched off for your account by the administrator.");
    const proj = db.get("SELECT * FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!proj) throw new HttpError(404, "Project not found.");
    return { user, proj, kind: parse(proj.meta, {}).kind || "research" };
  };

  /* ---------- reading ---------- */
  const view = (proj, kind) => {
    const st = stateOf(proj.id, kind), live = jobs.get(proj.id);
    let run = live ? { ...live.state } : st.run;
    if (!live && run.status === "running") run = { ...run, status: "interrupted", note: "The server restarted while this was running. Resume to carry on from where it stopped." };
    const struct = structureOf(st.settings, parse(db.get("SELECT data FROM research_manuscript WHERE project_id=? AND key='_titles'", proj.id)?.data, {}).t || {});
    const rows = rowsOf(proj.id).map((r) => ({ key: r.key, grp: r.grp, ord: r.ord, title: r.title, status: r.status, words: words(r.body), edited: !!r.data.edited, review: r.data.review || null, auto: r.data.auto || "" }));
    const lib = Number(db.get("SELECT COUNT(*) n FROM research_items WHERE project_id=? AND kind='source'", proj.id)?.n || 0);
    const a = writerAdmin();
    return { settings: { ...st.settings, citeStyle: styleOf(proj, st) }, citeStyles: CITE_STYLES, simulated: st.run?.simulation ? { n: st.run.simulation.n, outcome: st.run.simulation.spec?.outcome, variables: st.run.simulation.spec?.variables?.length } : null, run, rows, library: lib, kind, article: isArticle(st.settings), limits: { maxNewSources: a.maxNewSources, maxDepth: a.maxDepth, allowWeb: a.allowWeb && webSearchEnabled(), allowExperiment: a.allowExperiment },
      outline: struct.items.map((i) => ({ key: i.key, group: i.group, title: i.title, auto: i.auto || "", sections: (i.sections || []).map((s) => ({ n: s.n, title: s.title, words: s.words })) })), targetWords: struct.words,
      estimate: estimateCalls(struct, { quality: st.settings.quality, web: st.settings.sources.mode.includes("web"), themes: st.settings.steps.themes }),
      callsLeft: researchCallsLeft(proj.user_id), suggested: suggestDataset(`${proj.title} ${proj.question} ${proj.field}`)?.id || "" };
  };

  router.get("/api/research/writer/structures", (ctx) => {
    requireUser(ctx);
    return { structures: Object.entries(STRUCTURES).map(([id, s]) => ({ id, ...s })), levels: Object.entries(LEVELS).map(([id, v]) => ({ id, label: v.label })), depths: Object.entries(DEPTHS).map(([id, v]) => ({ id, label: v.label, about: v.about })), qualities: Object.entries(QUALITIES).map(([id, v]) => ({ id, label: v.label })), datasets: DATASETS.map(({ id, title, target, topic }) => ({ id, title, target, topic })) };
  });
  router.get("/api/research/datasets", (ctx) => { requireUser(ctx); return { datasets: DATASETS.map(({ id, title, target, topic }) => ({ id, title, target, topic })) }; });
  router.get("/api/research/projects/:id/writer", (ctx) => { const { proj, kind } = own(ctx); return view(proj, kind); });

  router.put("/api/research/projects/:id/writer/settings", async (ctx) => {
    const { user, proj, kind } = own(ctx); const b = await readJson(ctx.req, 20_000_000);
    if (jobs.has(proj.id)) throw new HttpError(409, "Wait for the run to finish (or stop it) before changing its settings.");
    const st = stateOf(proj.id, kind); st.settings = cleanSettings(b, st.settings, user); saveState(proj.id, st);
    // v2.81 the reference style chosen here is the project's style too, so the export, Write and the preview agree
    if (b.citeStyle !== undefined && st.settings.citeStyle) { const m = parse(proj.meta, {}); m.citeStyle = st.settings.citeStyle; db.run("UPDATE research_projects SET meta=? WHERE id=?", JSON.stringify(m), proj.id); }
    return view(proj, kind);
  });

  router.get("/api/research/projects/:id/writer/manuscript", (ctx) => {
    const { proj, kind } = own(ctx); const st = stateOf(proj.id, kind), src = sourcesOf(proj.id);
    const rows = rowsOf(proj.id).map((r) => ({ key: r.key, grp: r.grp, ord: r.ord, title: r.title, status: r.status, body: r.body, review: r.data.review || null, auto: r.data.auto || "" }));
    return { rows, sources: src.map((s) => ({ n: s.n, id: s.id, title: s.title, data: s.d })), references: src.map((x) => refLine(x, styleOf(proj, st))), citeStyle: styleOf(proj, st), settings: st.settings, project: { title: proj.title, field: proj.field, level: proj.level }, run: view(proj, kind).run };
  });

  router.put("/api/research/projects/:id/writer/section/:key", async (ctx) => {
    const { proj } = own(ctx); const b = await readJson(ctx.req, 2_000_000);
    const row = getRow(proj.id, ctx.params.key);
    if (!row || row.key === "_state") throw new HttpError(404, "Section not found.");
    if (jobs.get(proj.id)?.state.step === row.key) throw new HttpError(409, "Simrah is writing this part right now.");
    putRow(proj.id, { ...row, body: String(b.body ?? row.body), title: b.title ? clip(b.title, 300) : row.title, status: "done", data: { ...row.data, edited: true } });
    return { ok: true };
  });

  /* ---------- sending to Write ---------- */
  const fileSection = (proj, user, { title, body }) => {
    const ex = db.get("SELECT id FROM research_items WHERE project_id=? AND kind IN ('section','draft') AND lower(title)=lower(?)", proj.id, title);
    if (ex) { db.run("UPDATE research_items SET body=?, author='simrah', updated_at=? WHERE id=?", String(body).slice(0, 400_000), now(), ex.id); return "replaced"; }
    insertItem(proj, user, "section", title, String(body).slice(0, 400_000), { task: "writer" }, "simrah"); return "added";
  };
  router.post("/api/research/projects/:id/writer/send", async (ctx) => {
    const { user, proj } = own(ctx); const b = await readJson(ctx.req, 100_000);
    const want = Array.isArray(b.keys) && b.keys.length ? new Set(b.keys.map(String)) : null;
    const rows = rowsOf(proj.id).filter((r) => r.status === "done" && r.body.trim() && (!want || want.has(r.key)));
    if (!rows.length) throw new HttpError(400, "Nothing written yet to send.");
    const out = { added: 0, replaced: 0 };
    db.tx(() => { for (const r of rows) out[fileSection(proj, user, { title: r.title, body: r.body })]++; db.run("UPDATE research_projects SET updated_at=? WHERE id=?", now(), proj.id); });
    db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", proj.id, now(), "simrah", "Sent the written paper to Write", `${out.added} added, ${out.replaced} replaced`);
    return { ok: true, ...out };
  });

  /* ---------- running ---------- */
  router.post("/api/research/projects/:id/writer/stop", (ctx) => {
    const { proj } = own(ctx); const job = jobs.get(proj.id);
    if (!job) return { ok: true, running: false };
    job.stop = true; job.state.note = "Stopping after the part being written…"; return { ok: true, running: true };
  });

  router.post("/api/research/projects/:id/writer/start", async (ctx) => {
    const { user, proj, kind } = own(ctx); const b = await readJson(ctx.req, 20_000_000);
    if (jobs.has(proj.id)) throw new HttpError(409, "Simrah is already writing this paper. Watch its progress here.");
    assertCanAsk(user); assertBudget();
    if (user.role !== "admin" && researchCallsLeft(user.id) < 4) throw new HttpError(429, "Writing a paper needs several research AI requests from today's allowance, and you have fewer than 4 left. Try again tomorrow, or ask your administrator.");
    const st = stateOf(proj.id, kind);
    if (b.settings) st.settings = cleanSettings(b.settings, st.settings, user);
    const only = Array.isArray(b.only) && b.only.length ? b.only.map(String) : null;
    const force = b.force === true, instruction = clip(b.instruction, 1500);
    if (st.settings.data.mode === "experiment") { // checked now so a bad dataset is reported at once, not half-way through
      const spec = st.settings.data.dataset?.csv || st.settings.data.dataset?.url || st.settings.data.dataset?.id ? st.settings.data.dataset : { id: suggestDataset(`${proj.title} ${proj.question} ${proj.field}`)?.id || "diabetes" };
      const ds = await loadDataset(spec);
      if (!ds.target || !ds.data.header.includes(ds.target)) throw new HttpError(400, `Say which column to predict. Columns: ${ds.data.header.slice(0, 40).join(", ")}.`);
      st.__ds = ds;
    }
    const state = { status: "running", step: "", stepLabel: "Getting ready", started: now(), error: "", note: "", done: 0, total: 0, log: [], report: {}, brief: st.run?.brief || null, themes: st.run?.themes || null, experiment: st.run?.experiment || null, calls: 0 };
    const job = { stop: false, state };
    jobs.set(proj.id, job);
    st.run = state; const ds = st.__ds; delete st.__ds; saveState(proj.id, st);
    run({ user, proj, kind, st, ds, job, only, force, instruction }).catch(() => {});
    return view(proj, kind);
  });

  async function run({ user, proj, kind, st, ds, job, only, force, instruction }) {
    const S = st.settings, run = job.state, article = isArticle(S);
    const quality = QUALITIES[S.quality] || QUALITIES.high;
    const lang = S.language || parse(user.profile, {}).researchLanguage || "English";
    const T = TITLES[lang] || TITLES.English;
    const sys = system(user.profile) + `\n- You are writing a complete ${article ? "journal article" : "thesis"} for a ${LEVELS[S.level]?.degree || "graduate"} researcher${S.sources.nigeria ? ", where the setting is Nigeria or Africa unless the topic says otherwise: use Nigerian and African institutions, regulators, laws, currency (₦) and examples where they fit, alongside international evidence" : ""}.\n- Cite ONLY with the markers [S#] given in the library list (for example [S3] or [S2, S7]). Never write an author-year citation from memory and never invent a source, statistic, quote, table of data or p-value.\n- Follow the section headings you are given exactly. Write polished academic prose, not bullet lists, except where a list is the right form (objectives, hypotheses, recommendations).`;
    const log = (m) => { run.log = [...run.log.slice(-11), `${new Date().toISOString().slice(11, 16)} ${m}`]; };
    const commit = () => { st.run = run; saveState(proj.id, st); };
    const step = (key, label) => { run.step = key; run.stepLabel = label; log(label); commit(); };
    const check = () => { if (job.stop) throw new Stopped(); if (user.role !== "admin" && researchCallsLeft(user.id) <= 0) throw new Pause(); };
    const ai = async (task, prompt, { json = false, maxTokens = 4500, web = false, effort = quality.effort } = {}) => {
      check();
      const opts = { system: sys, purpose: "research", task: `writer-${task}`, userId: user.id, smart: true, maxTokens, reasoningEffort: effort, web, messages: [{ role: "user", content: prompt }] };
      let out;
      for (let i = 0; i < 2; i++) {
        try {
          out = json ? await completeJson(opts) : await completeFull(opts);
          break;
        } catch (e) {
          if (json && /valid JSON/i.test(e.message)) { log("A planning answer could not be read; carrying on with defaults."); return {}; } // planning steps never stop a run
          if (i === 1 || /paused|429|allowance/i.test(e.message)) throw e; await new Promise((r) => setTimeout(r, 1500));
        }
      }
      noteAsk(user.id); run.calls++;
      if (!json && !String(out?.text || "").trim()) throw new Error("The research AI returned nothing for this part.");
      return json ? out : String(out.text).trim();
    };
    // v2.85 a Master's or PhD study is built around three recent anchor papers (chosen below, or earlier in Research)
    const anchorLine = () => {
      const a = anchorBrief(proj.id); if (!a.length) return "";
      return `\nANCHOR PAPERS (three recent journal articles, published in the last three years, that this study is built around). Cite them wherever they bear on the point: use them in the literature review as the core of the current evidence, in the methodology as models of design and measures, and in the discussion as the main comparison for the findings:\n${a.map((x) => `${shortRef({ n: x.n, title: x.title, d: x.d })}${x.d.anchor.why ? ` Why it anchors this study: ${x.d.anchor.why}` : ""}`).join("\n")}`;
    };
    const blocks = [], ctxLine = () => `Title: ${proj.title}\nResearch question: ${run.brief?.question || proj.question || "(derive it from the title)"}\nField: ${proj.field || "(not set)"}\nLevel: ${LEVELS[S.level]?.label || ""}${S.studyArea ? `\nStudy area / setting: ${S.studyArea}` : ""}${S.population ? `\nPopulation and sample: ${S.population}` : ""}${S.theory ? `\nTheory or framework to use: ${S.theory}` : ""}${S.analysis ? `\nAnalysis the researcher wants: ${S.analysis}` : ""}${S.data.sampleSize ? `\nSample size: ${S.data.sampleSize}` : ""}${anchorLine()}`;

    try {
      /* 0. the outline, and rows for every part */
      const titles = (parse(db.get("SELECT data FROM research_manuscript WHERE project_id=? AND key='_titles'", proj.id)?.data, {}).t) || {};
      let struct = structureOf(S, titles);
      if (lang !== "English" && !TITLES[lang]) { // other languages: the chapter titles are translated in one request
        step("titles", "Translating the headings");
        const list = struct.items.flatMap((i) => [[i.key, i.title], ...(i.sections || []).map((s) => [`${i.key}.${s.n || s.title}`, s.title])]);
        try { const r = await ai("titles", `Translate these thesis headings into ${lang}, keeping any numbering. Return JSON { "t": { "<key>": "<translation>" } } for exactly these keys:\n${JSON.stringify(Object.fromEntries(list))}`, { json: true, maxTokens: 2500, effort: "low" }); const tt = r.t || r; putRow(proj.id, { key: "_titles", grp: "meta", ord: -2, title: "titles", status: "meta", data: { t: tt } }); struct = structureOf(S, tt); } catch (e) { if (e instanceof Pause || e instanceof Stopped) throw e; }
      } else if (TITLES[lang] && lang !== "English") {
        const tt = {}; for (const c of ["ch1", "ch2", "ch3", "ch4", "ch5"]) if (T[c]) tt[c] = T[c]; struct = structureOf(S, tt);
      }
      const existing = new Map(rowsOf(proj.id).map((r) => [r.key, r]));
      struct.items.forEach((it, i) => { const ex = existing.get(it.key); putRow(proj.id, { key: it.key, grp: it.group, ord: i, title: it.title, body: ex?.body || "", status: ex?.status || "todo", data: { ...(ex?.data || {}), auto: it.auto || "" } }); });
      for (const ex of existing.values()) if (!struct.items.some((i) => i.key === ex.key) && !/^appendix-/.test(ex.key)) db.run("DELETE FROM research_manuscript WHERE project_id=? AND key=?", proj.id, ex.key);
      const wanted = (key) => {
        const r = getRow(proj.id, key); if (!r) return false;
        if (only && !only.includes(key)) return false;
        if (r.status !== "done") return true;
        return only ? true : force && !r.data.edited; // a finished part is rewritten only when asked: by name, or "start again" (your own edits are kept)
      };
      const total = struct.items.filter((i) => wanted(i.key)).length; run.total = total; commit();
      const finish = (key, patch) => { const r = getRow(proj.id, key); putRow(proj.id, { ...r, ...patch, data: { ...r.data, ...(patch.data || {}) } }); run.done++; commit(); };

      /* 1. the brief: aim, objectives, questions, hypotheses, search queries */
      if (S.steps.brief && (!run.brief || force) && !only) {
        step("brief", "Planning the study");
        const mine = S.objectives ? `\nThe researcher's own objectives or questions (keep them, tidy the wording): ${S.objectives}` : "";
        run.brief = await ai("brief", `${ctxLine()}${S.notes ? `\nThe researcher's notes: ${S.notes}` : ""}${mine}\n\nReturn JSON: { "question": "one clear research question", "aim": "one overall aim", "objectives": ["3 to 5 measurable objectives"], "questions": ["one research question per objective"], "hypotheses": ["null hypotheses H01… if the design is quantitative, else []"], "concepts": ["the 3 to 6 key concepts"], "theories": ["2 or 3 fitting theories"], "keywords": ["5 to 8 keywords"], "queries": ["6 to 10 distinct academic database search queries covering the concepts, the context${S.sources.nigeria ? " (including Nigeria and Africa)" : ""}, the methods and the closest earlier studies"], "design": "the research design this study should use" }`, { json: true, maxTokens: 2500, effort: "low" });
        commit();
      }

      /* 2. sources: the library first, then the literature database (and optionally the web) */
      const lib = () => sourcesOf(proj.id);
      if (S.steps.harvest && S.sources.mode !== "library" && !only) {
        step("harvest", "Finding real papers for the library");
        const queries = [...new Set([...(run.brief?.queries || []), clip(run.brief?.question || proj.question || proj.title, 200), `${clip(proj.field, 60)} ${clip(proj.title, 140)}`.trim()].map((q) => clip(q, 220)).filter((q) => q.length > 5))].slice(0, 12);
        if (S.sources.nigeria) queries.push(`${clip(proj.title, 120)} Nigeria`, `${clip(proj.field, 60)} ${clip((run.brief?.keywords || [])[0] || "", 60)} Africa`);
        const fromYear = S.sources.fromYear ? `,from_publication_date:${S.sources.fromYear}-01-01` : "", oa = S.sources.openOnly ? ",is_oa:true" : "";
        const adm = writerAdmin(), cap = user.role === "admin" ? S.sources.maxNew : Math.min(S.sources.maxNew, adm.maxNewSources);
        let added = 0; const minLib = S.sources.minLibrary;
        for (const q of queries) {
          if (added >= cap || job.stop) break;
          if (added >= cap || (lib().length >= Math.max(minLib, 0) + cap + 10)) break;
          const r = await alexJson(`/works?search=${encodeURIComponent(q)}&per-page=15&filter=has_doi:true${fromYear}${oa}&select=${SELECT}`);
          for (const w of (r.data?.results || []).map(mapWork)) {
            if (added >= cap) break;
            if (!w.title || !w.authors.length || sourceExists(proj.id, w)) continue;
            if (!w.abstract && !w.venue) continue; // nothing to read or cite from
            insertItem(proj, user, "source", w.title, [w.abstract, w.authors.join(", "), w.year].filter(Boolean).join("\n"), w, "simrah"); added++;
          }
        }
        if (S.sources.mode.includes("web") && webSearchEnabled() && added < cap) { // the web proposes; the literature database confirms, so no reference is invented
          try {
            const r = await ai("webrefs", `${ctxLine()}\nSearch the web for the most relevant, citable scholarly works (journal articles, books, reports) for this study${S.sources.nigeria ? ", including Nigerian and African studies" : ""}. Return JSON { "refs": [ { "title": "exact title", "year": 2020 } ] } with up to 15 real works.`, { json: true, maxTokens: 2000, web: true, effort: "low" });
            for (const ref of (r.refs || []).slice(0, 15)) {
              if (added >= cap) break;
              const t = clip(ref.title, 220); if (t.length < 12) continue;
              const res = await alexJson(`/works?search=${encodeURIComponent(t)}&per-page=3&select=${SELECT}`);
              const norm = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
              const hit = (res.data?.results || []).map(mapWork).find((w) => w.title && (norm(w.title) === norm(t) || (norm(w.title).includes(norm(t).slice(0, 40)) && norm(t).length > 25)));
              if (hit && hit.authors.length && !sourceExists(proj.id, hit)) { insertItem(proj, user, "source", hit.title, [hit.abstract, hit.authors.join(", "), hit.year].filter(Boolean).join("\n"), hit, "simrah"); added++; }
            }
          } catch (e) { if (e instanceof Pause || e instanceof Stopped) throw e; log("Web search was skipped."); }
        }
        run.report.added = added; run.report.library = lib().length;
        if (lib().length < Math.max(8, minLib)) run.note = lib().length === 0 ? "Your library is empty. Add papers under Library, then rewrite the chapters that cite them." : `Only ${lib().length} paper${lib().length === 1 ? " is" : "s are"} in the library. Add more under Library, then rewrite the chapters that cite them.`;
        commit();
      }
      /* 2b. anchor papers: for a Master's or PhD, the three best recent journal articles (kept if already chosen) */
      if (["masters", "phd"].includes(S.level) && !only && !job.stop) {
        let have = anchorBrief(proj.id);
        if (!have.length && S.sources.mode !== "library") {
          step("anchors", "Choosing three recent anchor papers");
          try {
            await pickAnchors({ alexJson, mapWork, SELECT, insertItem }, { ...proj, level: proj.level || S.level }, user, { question: run.brief?.question, keywords: run.brief?.keywords || [], askJson: (prompt) => ai("anchors", prompt, { json: true, maxTokens: 900, effort: "low" }) });
            have = anchorBrief(proj.id);
          } catch (e) { if (e instanceof Pause || e instanceof Stopped) throw e; log("Anchor papers couldn't be chosen just now; carrying on without them."); }
        }
        run.report.anchors = have.map((x) => ({ n: x.n, title: x.title, year: x.d.year, venue: x.d.venue, doi: x.d.doi || null, role: x.d.anchor.role }));
        if (have.length) log(`Anchor papers: ${have.map((x) => `S${x.n}`).join(", ")}`);
        commit();
      }
      const libN = lib().length; run.report.library = libN;

      /* 3. the experiment (only for a run with data) */
      const hasData = struct.items.some((i) => i.data);
      let numbers = "", tables = "", varTable = "", R = null;
      if (hasData && S.data.mode === "experiment" && ds && (!only || only.some((k) => struct.items.find((i) => i.key === k)?.data))) {
        step("experiment", "Running the experiment");
        try { R = runExperiment(ds.data, { target: ds.target, drop: [...(ds.drop || []), ...(S.data.dataset?.drop || [])] }); } catch (e) { throw new HttpError(400, `The experiment could not run: ${e.message}`); }
        tables = resultTables(R); varTable = datasetTable(R);
        numbers = JSON.stringify({ ...R, describe: undefined, models: R.models.map((m) => ({ ...m, sk: undefined })) });
        run.experiment = { dataset: ds.name, task: R.task, rows: R.rows, best: R.bestName, models: R.models.length, target: R.target };
        commit();
        // appendices from the computed results (no AI)
        const apps = [`### ${T.a}\n\n**Source:** ${ds.name}${ds.cite ? `\n\n**Citation:** ${ds.cite}` : ""}\n\n**Rows used:** ${R.rows} · **Target:** ${R.target} (${R.task}) · **Columns used:** ${R.columnsUsed.join(", ")}\n\n${varTable}`,
          `### ${T.b}\n\n${tables}\n\n**Cross-validation (${R.folds}-fold, ${R.mainMetric}) per model:** ${R.models.map((m) => `${m.name}: ${m.cv}`).join("; ")}.`,
          `### ${T.c}\n\n\`\`\`python\n${pythonScript(R, { source: ds.source || "data.csv", columns: ds.columns })}\`\`\``,
          `### ${T.d}\n\n\`\`\`json\n${JSON.stringify({ dataset: ds.name, source: ds.source, target: R.target, task: R.task, seed: R.seed, folds: R.folds, testShare: 0.2, models: R.models.map((m) => m.name), rows: R.rows, trainRows: R.trainRows, testRows: R.testRows }, null, 2)}\n\`\`\``];
        const ap = getRow(proj.id, "appendices"); if (ap) putRow(proj.id, { ...ap, body: apps.join("\n\n"), status: "done", data: { ...ap.data, auto: "appendix" } });
      } else if (S.data.mode === "experiment" && run.experiment) { /* an earlier run's numbers are kept in the chapter already written */ }
      // v2.81 simulated data: Simrah designs the dataset from the study (its variables, scales, sample and the effects the
      // hypotheses expect), generates it with a fixed seed and analyses it for real. The same design is kept for later
      // runs, so rewriting one chapter never changes the numbers in another.
      let simNote = "";
      // v2.83 the statement that the data are simulated is made once, in Chapter Three, and recorded in Appendix A:
      // other chapters don't repeat it, but none may describe fieldwork that never happened.
      const ONCE = "If this is Chapter Three (the methodology), state once, plainly, in its data-collection section that the data were simulated by Simrah from the study design to demonstrate the analysis and are to be replaced with field data. In every other chapter do not repeat that statement or keep mentioning simulation; simply report the data and results. Never describe fieldwork, dates, places or respondents as if the data had been collected from real people.";
      if (hasData && S.data.mode === "simulate" && (!only || only.some((k) => struct.items.find((i) => i.key === k)?.data))) {
        step("simulate", "Designing and simulating the study's data");
        let spec = run.simulation?.spec && !force ? run.simulation.spec : null;
        if (!spec) {
          const study = `${ctxLine()}\n${run.brief ? `Objectives:\n${(run.brief.objectives || []).join("\n")}\nHypotheses:\n${(run.brief.hypotheses || []).join("\n") || "(none)"}\nDesign: ${run.brief.design || ""}` : ""}${S.data.design ? `\nThe researcher's wishes for the data: ${S.data.design}` : ""}${S.data.sampleSize ? `\nUse exactly n = ${S.data.sampleSize}.` : ""}`;
          // v2.82 think first: what this population really looks like, and where each figure comes from, before any number is made
          step("simulate", "Thinking through the study before simulating its data");
          const webOk = S.sources.mode.includes("web") && webSearchEnabled();
          const thinking = await ai("data-think", `${study}\n\nNo data exist yet. Before any are simulated, think this study through as an experienced researcher in this field and country would, and write your working notes (plain text, at most 450 words):\n1. The population, setting and year, and what is realistic for them.\n2. The instrument, and how each variable would be measured (units, scale, number of items).\n3. A realistic sample size for this design and level (show the formula you would use, e.g. Yamane or Cochran) and the response rate to expect.\n4. For each variable: realistic mean and SD, or shares, for THIS population, and the source they come from (national surveys such as NDHS, MICS, NBS or DHS, WHO, World Bank, UNICEF, or published studies in this field${webOk ? "; look up current figures on the web" : ""}). If you are not sure of a figure, give a cautious value and say it is an estimate. Never invent a precise citation.\n5. The relationships theory and earlier studies predict, with realistic strengths, and which hypotheses would probably NOT be supported.`, { maxTokens: 2200, effort: "high", web: webOk }).catch((e) => { if (e instanceof Stopped || e instanceof Pause) throw e; return ""; });
          step("simulate", "Designing and simulating the study's data");
          const raw = await ai("design", `${study}${thinking ? `\n\nYour working notes on this study (use these figures and reasons):\n${thinking}` : ""}\n\nDesign the dataset this study would collect, so it can be simulated and analysed. ${SPEC_GUIDE}`, { json: true, maxTokens: 3200, effort: "low" });
          if (thinking && raw && typeof raw === "object") raw.thinking = thinking;
          try { spec = cleanSpec(raw); } catch (e) { throw new HttpError(400, `Simrah couldn't design the simulated data (${e.message}). Try again, or choose "I have no data yet".`); }
          if (S.data.sampleSize) { spec.distributed = Math.max(spec.n, Math.round(S.data.sampleSize * (spec.distributed / spec.n || 1))); spec.n = S.data.sampleSize; } // the same response rate at the size asked for
        }
        const seed = run.simulation?.seed || 2081, data = simulateData(spec, seed), st2 = statsTables(spec, data), inst = instrumentTables(spec, data);
        try { R = runExperiment(data, { target: spec.outcome }); } catch { R = null; }
        tables = `${inst.response}\n\n${st2.md}${R ? `\n\n**Table 4.4: Predicting ${spec.variables.find((v) => v.name === spec.outcome)?.label} (models compared on a held-out test set)**\n\n${resultTables(R)}` : ""}`;
        varTable = `${designTable(spec)}${inst.reliability ? `\n\n${inst.reliability}` : ""}`;
        numbers = JSON.stringify({ n: data.rows.length, distributed: data.distributed, responseRate: inst.rate, unit: spec.unit, alphas: inst.alphas, tests: st2.tests, ...(R ? { task: R.task, best: R.bestName, models: R.models.map((m) => ({ name: m.name, test: m.test })), importance: R.importance } : {}) });
        run.simulation = { spec, seed, n: data.rows.length };
        run.experiment = { dataset: "Simulated by Simrah", task: R?.task || "statistics", rows: data.rows.length, best: R?.bestName || "", models: R?.models.length || 0, target: spec.outcome, simulated: true };
        commit();
        simNote = `\nDATA NOTE: this study uses a SIMULATED dataset of ${data.rows.length} ${spec.unit} that Simrah generated from the study design (a fixed seed, so it can be reproduced). ${ONCE}${spec.instrument ? ` The instrument it stands for: ${spec.instrument}.` : ""}\n${inst.response} Use this response rate in Chapter Three's sample section and at the start of Chapter Four.\nThe variables and the reliability of the instrument (copy these tables where the variables and the instrument's reliability are described):\n${varTable}`;
        const apps = [`### ${T.a}\n\n**Simulated dataset** (generated by Simrah from the study design, seed ${seed}; replace with field data before submission)\n\n**${spec.unit[0].toUpperCase() + spec.unit.slice(1)}:** ${data.rows.length}${spec.instrument ? ` · **Instrument it stands for:** ${spec.instrument}` : ""}\n\n${varTable}\n\n**Hypothesised effects used in the simulation:** ${spec.effects.map((e) => `${e.from} → ${spec.outcome} (${e.strength})${e.why ? `: ${e.why}` : ""}`).join("; ") || "none"}.${spec.thinking ? `\n\n**How Simrah reasoned about realistic values before simulating:**\n\n${spec.thinking}` : ""}`,
          `### ${T.b}\n\n${tables}`,
          `### ${T.c}\n\nThe first 40 rows of the simulated data (CSV):\n\n\`\`\`csv\n${csvOf(data, 40)}\n\`\`\``,
          ...(R ? [`### ${T.d}\n\n\`\`\`python\n${pythonScript(R, { source: "simulated_data.csv" })}\`\`\``] : [])];
        const ap = getRow(proj.id, "appendices"); if (ap) putRow(proj.id, { ...ap, body: apps.join("\n\n"), status: "done", data: { ...ap.data, auto: "appendix" } });
      } else if (S.data.mode === "simulate" && run.simulation?.spec) {
        const sp = run.simulation.spec; simNote = `\nDATA NOTE: this study uses a SIMULATED dataset of ${run.simulation.n} ${sp.unit} that Simrah generated from the study design. ${ONCE}\nThe variables:\n${designTable(sp)}`;
      }

      /* 4. themes for the literature review */
      if (S.steps.themes && struct.items.some((i) => i.themed && wanted(i.key)) && libN >= 3 && (!run.themes || force)) {
        step("themes", "Grouping the studies into themes");
        const r = await ai("themes", `${ctxLine()}\n\nLibrary:\n${lib().slice(0, 120).map((s) => `${shortRef(s)} ${clip(s.d.abstract || s.body, 200)}`).join("\n")}\n\nGroup the library studies into 4 to 7 themes for the review of empirical evidence, ordered from foundational to most specific to this study. Return JSON { "themes": [ { "title": "short theme heading", "about": "what this theme covers in one sentence", "sources": [source numbers that belong in it] } ] }. Use only the numbers shown.`, { json: true, maxTokens: 3000, effort: "low" });
        run.themes = (r.themes || []).filter((t) => t?.title).slice(0, 7).map((t) => ({ title: clip(t.title, 90), about: clip(t.about, 240), sources: (t.sources || []).map(Number).filter((n) => n >= 1 && n <= libN).slice(0, 14) }));
        commit();
      }

      /* 5. the body, batch by batch */
      const bodyItems = struct.items.filter((i) => i.group === "body" && wanted(i.key));
      const digest = () => rowsOf(proj.id).filter((r) => r.grp === "body" && r.status === "done" && r.body).map((r) => `--- ${r.title} (what is already written) ---\n${clip(r.body, 700)}`).join("\n\n");
      const dataRule = (item) => !item.data ? (/^(ch3|methods|abstract|ch5|conclusion|discussion)$/.test(item.key) ? simNote : "") : S.data.mode === "simulate" && tables
        ? `${simNote}\nCHAPTER DATA RULE: use ONLY these computed results from the simulated data; never change, round differently or add a number.\n${numbers}\nPresent the results with these tables exactly as given, each followed by its interpretation:\n\n${tables}\n\nThen test each hypothesis with the p-values above (reject or fail to reject at α = .05), discuss each finding against the library studies, and state the limits honestly.`
        : S.data.mode === "experiment" && R
        ? `\nCHAPTER DATA RULE: use ONLY these computed results; never change, round differently or add a number.\n${numbers}\nStart the results with these tables exactly as given:\n\n${tables}\n\nThe variables table (copy exactly): \n${varTable}\nDescribe the results, compare the models with the baseline and each other, name the best model and the most important features, and state the limits of the experiment honestly.`
        : S.data.mode === "findings" && S.data.findings
          ? `\nCHAPTER DATA RULE: the researcher supplied these findings. Present and discuss ONLY what they contain; never add a figure, table of numbers, percentage or p-value that is not in them. Where something needed is missing, write a bracketed note such as [Insert Table 4.2: …] instead of inventing it.\n--- THE RESEARCHER'S FINDINGS ---\n${clip(S.data.findings, 12000)}`
          : `\nCHAPTER DATA RULE: no data has been supplied. Write this chapter as a STRUCTURAL SHELL: for every table, figure and test describe exactly what will be shown and how it will be read, with bracketed placeholders such as [Insert Table 4.1: demographic profile of respondents] and [Insert the Cronbach alpha value]. Never invent any number, percentage, mean or p-value.`;

      for (const item of bodyItems) {
        check(); step(item.key, item.title);
        let sections = item.sections;
        if (item.themed && run.themes?.length) { // the themed section becomes an overview plus one subsection per theme
          sections = item.sections.flatMap((s) => {
            if (!/THEMES/.test(s.guide)) return [s];
            const per = Math.max(180, Math.round(s.words / run.themes.length));
            return [{ ...s, words: 140, guide: "A one-paragraph overview of how the studies are grouped and what the themes are." }, ...run.themes.map((t, k) => ({ n: `${s.n}.${k + 1}`, title: t.title, sub: true, words: per, guide: `Synthesise the studies on this theme (${t.about}): what they found, how they differ in design, context and result, and what the theme leaves open. Prefer these sources: ${t.sources.map((n) => `[S${n}]`).join(", ") || "any that fit"}.` }))];
          });
        } else if (item.themed) sections = item.sections.map((s) => (/THEMES/.test(s.guide) ? { ...s, guide: s.guide.replace("THEMES:", "Group the studies into themes and review them theme by theme.") } : s));
        const batches = batchesOf(sections);
        const row = getRow(proj.id, item.key); const parts = (row.status === "writing" && !force ? row.data.parts : null) || [];
        for (let bi = 0; bi < batches.length; bi++) {
          if (parts[bi]) continue;
          check();
          const bt = batches[bi], q = `${proj.title} ${run.brief?.question || ""} ${bt.map((s) => `${s.title} ${s.guide}`).join(" ")}`;
          const pas = libraryPassages(proj.id, q, { budget: 13000, per: 900 });
          const heading = (s) => (s.sub ? `### ${s.n} ${s.title}` : article && item.sections.length === 1 ? "" : `## ${s.n ? s.n + " " : ""}${s.title}`);
          const secList = bt.map((s) => `${heading(s) || "(no heading: this is the whole chapter)"}  —  about ${s.words} words. ${s.guide}`).join("\n");
          const must = Math.min(libN, Math.max(2, Math.round(S.sources.perSection * bt.reduce((n, s) => n + s.words, 0) / 600)));
          const prompt = `${ctxLine()}\n${run.brief ? `Aim: ${run.brief.aim}\nObjectives:\n${(run.brief.objectives || []).map((o, i) => `${i + 1}. ${o}`).join("\n")}\nResearch questions:\n${(run.brief.questions || []).map((o, i) => `${i + 1}. ${o}`).join("\n")}\nHypotheses:\n${(run.brief.hypotheses || []).map((o, i) => `H0${i + 1}: ${o}`).join("\n") || "(none)"}\nKey concepts: ${(run.brief.concepts || []).join("; ")}. Theories: ${(run.brief.theories || []).join("; ")}. Design: ${run.brief.design || ""}` : ""}${S.notes ? `\nThe researcher's notes: ${S.notes}` : ""}${instruction ? `\nFor this run the researcher also asks: ${instruction}` : ""}\n\nLIBRARY (the ONLY works you may cite, as [S#]):\n${lib().slice(0, 140).map(shortRef).join("\n") || "(empty: do not cite anything; say what evidence is still needed)"}\n\n${pas.text ? `PASSAGES FROM THE LIBRARY THAT MATCH THESE SECTIONS (read them and use what they actually say):\n${pas.text}\n\n` : ""}${digest() ? `WHAT IS ALREADY WRITTEN (do not repeat it; stay consistent with it):\n${digest()}\n\n` : ""}Chapter: ${item.title}\nWrite exactly these sections, in this order, with these headings and no others (Markdown):\n${secList}\n${libN ? `Support the claims with the library: cite at least ${must} different works across these sections where they fit, each as [S#], and say what each work found rather than only naming it.` : ""}${dataRule(item)}\nDo not write the chapter title, a reference list, a summary of the whole paper, or notes about your process.`;
          let text = await ai(`${item.key}-${bi + 1}`, prompt, { maxTokens: Math.min(9000, 2200 + Math.round(bt.reduce((n, s) => n + s.words, 0) * 2.6)) });
          const target = bt.reduce((n, s) => n + s.words, 0);
          if (quality.expand && S.depth !== "concise" && words(text) < target * 0.62) { // too short: one fuller pass
            text = await ai(`${item.key}-${bi + 1}-expand`, `The draft below is too short for ${item.title}: it has ${words(text)} words and about ${target} are needed. Rewrite it fuller, keeping every heading, every [S#] citation and every fact, and adding depth: more evidence from the library passages, explanation of why, comparison between studies, and a link back to the study's aim. Do not pad. Return only the rewritten text.\n\n${pas.text ? `PASSAGES:\n${pas.text}\n\n` : ""}DRAFT:\n${text}`, { maxTokens: Math.min(9000, 2200 + target * 3) });
          }
          parts[bi] = text; putRow(proj.id, { ...row, status: "writing", body: parts.filter(Boolean).join("\n\n"), data: { ...row.data, parts } });
          commit();
        }
        const full = parts.filter(Boolean).join("\n\n");
        finish(item.key, { body: full, status: "done", data: { parts: undefined, edited: false } });
        log(`${item.title}: ${words(full)} words`);
      }

      /* 6. abstract, keywords and highlights (written last, from what was written) */
      if (S.steps.abstract) {
        const absKey = struct.items.find((i) => i.key === "abstract");
        if (absKey && wanted("abstract")) {
          step("abstract", "Writing the abstract");
          const dg = rowsOf(proj.id).filter((r) => r.grp === "body" && r.body).map((r) => `--- ${r.title} ---\n${clip(r.body, 1400)}`).join("\n\n");
          const r = await ai("abstract", `${ctxLine()}\n\n${dg}\n\nWrite the abstract of this ${article ? "article" : "thesis"} from the text above and nothing else: ${article ? "a structured abstract of about 220 words with the headings Background, Methods, Results and Conclusion" : "one unstructured paragraph of 250 to 300 words covering the problem, aim, method, main findings and conclusion"}. Use only numbers that appear above${S.data.mode === "shell" ? "; no data was supplied, so describe what the study does and expects, not findings" : ""}. Also give 5 to 7 keywords${article ? " and 3 to 4 one-sentence highlights" : ""}. Return JSON { "abstract": "...", "keywords": ["..."], "highlights": ["..."] }.`, { json: true, maxTokens: 2500, effort: "low" });
          if (!String(r.abstract || "").trim()) r.abstract = await ai("abstract-text", `${ctxLine()}\n\n${dg}\n\nWrite only the abstract of this ${article ? "article, about 220 words" : "thesis, one paragraph of 250 to 300 words"}, using only what is above.`, { maxTokens: 1500, effort: "low" });
          finish("abstract", { body: `${String(r.abstract || "").trim()}\n\n**Keywords:** ${(r.keywords || []).join("; ")}`, status: "done" });
          const kw = getRow(proj.id, "keywords");
          if (kw && wanted("keywords")) finish("keywords", { body: `**Keywords:** ${(r.keywords || []).join("; ")}${r.highlights?.length ? `\n\n**Highlights**\n\n${r.highlights.map((h) => `- ${h}`).join("\n")}` : ""}`, status: "done" });
        }
      }

      /* 7. front matter and back matter from templates */
      if (S.steps.front) {
        step("front", "Preparing the front and back matter");
        const F = S.front, author = F.author || user.name || "[Author's name]", inst = F.institution || "[Name of institution]", dept = F.department || "[Department]", fac = F.faculty || "[Faculty]";
        const degree = F.degree || `[Degree, e.g. ${LEVELS[S.level]?.degree || "Master of Science"}]`, date = [F.month, F.year].filter(Boolean).join(" ") || "[Month, Year]", sup = F.supervisor || "[Supervisor's name]";
        const body = bodyAll();
        const T2 = {
          titlepage: article ? `# ${proj.title}\n\n**${author}**${F.orcid ? ` (ORCID: ${F.orcid})` : ""}\n\n${F.affiliation || `${dept}, ${inst}`}\n\n${F.corresponding ? `Corresponding author: ${F.corresponding}` : "Corresponding author: [email address]"}`
            : S.structure === "ng-thesis" ? `# ${String(proj.title).toUpperCase()}\n\nBY\n\n**${String(author).toUpperCase()}**\n${F.regNo ? `(${F.regNo})\n` : "([Registration / Matriculation number])\n"}\nBeing a ${S.level === "phd" ? "thesis" : S.level === "project" ? "project" : "dissertation"} submitted to the Department of ${dept.replace(/^department of /i, "")}, ${fac}, ${inst}, in partial fulfilment of the requirements for the award of ${degree}.\n\n${date}`
            : `# ${proj.title}\n\n**${author}**\n\n${S.level === "phd" ? "A thesis" : "A dissertation"} submitted in partial fulfilment of the requirements for the degree of ${degree}\n\n${dept}, ${inst}\n\n${date}`,
          declaration: S.structure === "ng-thesis" ? `I, **${author}**${F.regNo ? ` (${F.regNo})` : ""}, hereby declare that this ${S.level === "phd" ? "thesis" : S.level === "project" ? "project" : "dissertation"} titled "${proj.title}" is my own original work, carried out under the supervision of ${sup}. It has not been presented, in whole or in part, for any other degree or award in this or any other institution. All sources used have been duly acknowledged.\n\n______________________________\n${author}\nDate: ____________________`
            : `I declare that this ${S.level === "phd" ? "thesis" : "dissertation"} is my own work, that it has not been submitted for any other degree or award, and that every source I used is acknowledged in the text and the reference list. Use of AI tools in preparing it is declared below.\n\n${F.aiUse ? `**Use of AI tools:** ${F.aiUse}` : "**Use of AI tools:** [State which tools were used and for what, as your institution requires.]"}\n\n______________________________\n${author}\nDate: ____________________`,
          certification: `This is to certify that this ${S.level === "phd" ? "thesis" : S.level === "project" ? "project" : "dissertation"} titled **"${proj.title}"** was carried out by **${author}** in the Department of ${dept.replace(/^department of /i, "")}, ${inst}, and meets the regulations governing the award of ${degree}.\n\n| | Name | Signature | Date |\n|---|---|---|---|\n| Supervisor | ${sup} | | |\n| Head of Department | [Name] | | |\n| External Examiner | [Name] | | |\n| Dean, School of Postgraduate Studies | [Name] | | |`,
          dedication: F.dedication ? F.dedication : "*[Dedication: to whom or what this work is dedicated.]*",
          acknowledgements: F.acknowledgements ? F.acknowledgements : `I thank Almighty God for the grace to complete this work. I am grateful to my supervisor, ${sup}, for guidance, patience and constructive criticism, and to the staff of the Department of ${dept.replace(/^department of /i, "")}, ${inst}. I thank the respondents and institutions that gave their time and information, my family and friends for their support, and everyone whose work I cite.\n\n*[Edit this to name the people who helped you.]*`,
          declarations: `**Ethics approval.** ${F.ethics || "[State the ethics committee, approval number and date, or say why approval was not required.]"}\n\n**Funding.** ${F.funding || "[State the funder and grant number, or: This research received no external funding.]"}\n\n**Competing interests.** ${F.competing || "[State any, or: The author declares no competing interests.]"}\n\n**Data availability.** ${F.dataAvailability || "[Say where the data can be found, or why they cannot be shared.]"}\n\n**Author contributions (CRediT).** [Conceptualisation, Methodology, Writing – original draft, Writing – review and editing: ${author}.]\n\n**Use of AI tools.** ${F.aiUse || "[State which AI tools were used, for what, and that the authors reviewed and take responsibility for the content, as the journal requires.]"}\n\n**Acknowledgements.** ${F.acknowledgements || "[Thank people who helped but are not authors.]"}`,
          contents: contentsOf(struct, bodyRowsHeadings()),
          lists: listsOf(body),
          references: "",
        };
        for (const it of struct.items) {
          if (!["template", "toc", "lists", "refs"].includes(it.auto) || !(it.key in T2) || !wanted(it.key)) continue;
          if (it.auto === "refs") { finish(it.key, { body: "", status: "done" }); continue; }
          const r = getRow(proj.id, it.key); if (r.data.edited && !only) { run.done++; continue; }
          finish(it.key, { body: T2[it.key], status: "done" });
        }
        const ap = getRow(proj.id, "appendices");
        if (ap && wanted("appendices") && !ap.body.trim()) putRow(proj.id, { ...ap, status: "done", body: "*[Add questionnaires, interview guides, consent forms, ethics approval letters and extra tables here, each as Appendix A, B, C …]*" });
        else if (ap && ap.body.trim() && ap.status !== "done") putRow(proj.id, { ...ap, status: "done" });
      }

      /* 8. an examiner's read of each chapter (maximum quality) */
      if (quality.review && S.steps.review) {
        for (const item of bodyItems) {
          const r = getRow(proj.id, item.key); if (!r || !r.body) continue;
          step("review", `Examiner's read: ${item.title}`);
          const out = await ai(`review-${item.key}`, `${ctxLine()}\n\nYou are an external examiner at a ${S.structure === "ng-thesis" ? "Nigerian university" : "university"}. Read this ${article ? "article section" : "chapter"} and list at most 6 specific weaknesses an examiner would raise (missing evidence, weak argument, vague method, inconsistency with the aims, claims without a [S#] source), each with a one-line fix. Return JSON { "issues": [ { "where": "section heading", "problem": "...", "fix": "..." } ] }.\n\n${clip(r.body, 14000)}`, { json: true, maxTokens: 2000, effort: "low" });
          putRow(proj.id, { ...r, data: { ...r.data, review: (out.issues || []).slice(0, 6).map((x) => ({ where: clip(x.where, 120), problem: clip(x.problem, 300), fix: clip(x.fix, 300) })) } });
        }
      }

      /* 9. citation check (no AI): unknown markers become [citation needed]; sources never cited are reported */
      if (S.steps.citecheck) {
        step("citecheck", "Checking every citation");
        const n = lib().length; const cited = new Set(); let bad = 0;
        for (const r of rowsOf(proj.id).filter((r) => r.grp === "body" && r.body)) {
          const fixed = r.body.replace(/\[(S\d+(?:\s*[,;]\s*S?\d+)*)\]/g, (m, inner) => { const keep = inner.split(/\s*[,;]\s*/).map((t) => Number(t.replace(/^S/, ""))).filter((k) => { if (k >= 1 && k <= n) { cited.add(k); return true; } bad++; return false; }); return keep.length ? `[${keep.map((k) => `S${k}`).join(", ")}]` : "[citation needed]"; });
          if (fixed !== r.body) putRow(proj.id, { ...r, body: fixed });
        }
        run.report.cited = cited.size; run.report.library = n; run.report.removedMarkers = bad; run.report.uncited = lib().filter((s) => !cited.has(s.n)).slice(0, 40).map((s) => ({ n: s.n, title: clip(s.title, 120) }));
      }

      db.run("UPDATE research_projects SET stage=CASE WHEN stage IN ('idea','proposal','literature','data','analysis') THEN 'writing' ELSE stage END, updated_at=? WHERE id=?", now(), proj.id);
      run.status = "done"; run.step = ""; run.stepLabel = "Finished"; run.finished = now(); log("Finished");
    } catch (e) {
      if (e instanceof Stopped) { run.status = "stopped"; run.note = "Stopped. Resume to carry on from where it stopped."; }
      else if (e instanceof Pause) { run.status = "paused"; run.note = "Today's research AI allowance is used up. Resume tomorrow, or ask your administrator for more."; }
      else { run.status = "error"; run.error = clip(e.message || "Something went wrong.", 300); }
      log(run.status === "error" ? `Error: ${run.error}` : run.note);
    } finally {
      // a part that was being written when the run ended is marked to resume
      for (const r of rowsOf(proj.id)) if (r.status === "writing") putRow(proj.id, r);
      st.run = run; saveState(proj.id, st); jobs.delete(proj.id);
    }

    function bodyAll() { return rowsOf(proj.id).filter((r) => r.grp === "body").map((r) => r.body).join("\n\n"); }
    function bodyRowsHeadings() { return rowsOf(proj.id).filter((r) => r.grp === "body").map((r) => ({ title: r.title, heads: [...r.body.matchAll(/^(#{2,3})\s+(.+)$/gm)].map((m) => ({ level: m[1].length, text: m[2].trim() })) })); }
  }

  /* ---------- the pages that are built from the text ---------- */
  function contentsOf(struct, chapters) {
    const out = [];
    for (const it of struct.items) {
      if (it.group === "body") { const c = chapters.find((x) => x.title === it.title); out.push(`**${it.title}**`); for (const h of c?.heads || []) out.push(`${h.level === 3 ? "    " : "  "}${h.text}`); }
      else if (it.key !== "contents" && it.key !== "lists") out.push(`**${it.title}**`);
    }
    return `${out.join("  \n")}\n\n*Page numbers are added when you export to Word or PDF.*`;
  }
  function listsOf(text) {
    const tabs = [...new Set([...String(text).matchAll(/^\**\s*(Table\s+\d+(?:\.\d+)?)\s*[:.]\s*(.+?)\**\s*$/gim)].map((m) => `${m[1]}: ${m[2].replace(/\*+/g, "")}`))];
    const figs = [...new Set([...String(text).matchAll(/^\**\s*(Figure\s+\d+(?:\.\d+)?)\s*[:.]\s*(.+?)\**\s*$/gim)].map((m) => `${m[1]}: ${m[2].replace(/\*+/g, "")}`))];
    const abbr = new Map(); for (const m of String(text).matchAll(/([A-Z][A-Za-z-]+(?:\s+(?:of|and|for|the|in|on)?\s*[A-Za-z-]+){1,6})\s+\(([A-Z]{2,8}s?)\)/g)) if (!abbr.has(m[2])) abbr.set(m[2], m[1].trim());
    return `**List of tables**\n\n${tabs.length ? tabs.map((t) => `- ${t}`).join("\n") : "*None captioned yet.*"}\n\n**List of figures**\n\n${figs.length ? figs.map((t) => `- ${t}`).join("\n") : "*None captioned yet.*"}\n\n**List of abbreviations**\n\n${abbr.size ? [...abbr].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `- **${k}**: ${v}`).join("\n") : "*None.*"}`;
  }

  /* ---------- the older endpoints: they now start the same engine ---------- */
  router.get("/api/research/projects/:id/thesis", (ctx) => {
    const { proj, kind } = own(ctx); const v = view(proj, kind);
    return { status: v.run.status === "idle" ? "none" : v.run.status === "stopped" || v.run.status === "paused" || v.run.status === "interrupted" ? "error" : v.run.status, step: v.run.step, done: [], error: v.run.error || v.run.note || "", steps: v.outline.map((o) => [o.key, o.title]), suggested: v.suggested, library: v.library, rows: v.rows };
  });
  router.post("/api/research/projects/:id/thesis", async (ctx) => {
    const { user, proj, kind } = own(ctx); const b = await readJson(ctx.req, 16_000_000);
    if (jobs.has(proj.id)) throw new HttpError(409, "Simrah is already writing this thesis. Watch its progress here.");
    const st = stateOf(proj.id, kind);
    const dataset = b.dataset && (b.dataset.csv || b.dataset.url || b.dataset.id) ? b.dataset : { id: suggestDataset(`${proj.title} ${proj.question} ${proj.field}`)?.id || "diabetes" };
    st.settings = cleanSettings({ structure: "ng-thesis", notes: b.notes, data: { mode: "experiment", dataset: { ...dataset, drop: Array.isArray(b.drop) ? b.drop : [] } } }, st.settings, user);
    saveState(proj.id, st);
    return startFromSettings({ user, proj, kind });
  });
  async function startFromSettings({ user, proj, kind }) {
    assertCanAsk(user); assertBudget();
    if (user.role !== "admin" && researchCallsLeft(user.id) < 5) throw new HttpError(429, "Writing a whole thesis needs at least 5 research AI requests from today's allowance. Try again tomorrow, or ask your administrator.");
    const st = stateOf(proj.id, kind);
    const spec = st.settings.data.dataset;
    const ds = await loadDataset(spec);
    if (!ds.target || !ds.data.header.includes(ds.target)) throw new HttpError(400, `Say which column to predict. Columns: ${ds.data.header.slice(0, 40).join(", ")}.`);
    const state = { status: "running", step: "", stepLabel: "Getting ready", started: now(), error: "", note: "", done: 0, total: 0, log: [], report: {}, brief: null, themes: null, experiment: null, calls: 0 };
    const job = { stop: false, state }; jobs.set(proj.id, job); st.run = state; saveState(proj.id, st);
    run({ user, proj, kind, st, ds, job, only: null, force: true, instruction: "" }).catch(() => {});
    return { ...state, steps: view(proj, kind).outline.map((o) => [o.key, o.title]) };
  }
}
