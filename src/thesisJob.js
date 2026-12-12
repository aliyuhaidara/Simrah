// v2.69 "Write my whole thesis". One job writes a complete thesis into a research project:
//   1. the library: if it holds fewer than 10 papers, real papers are found (OpenAlex) and added, so the review and the
//      references rest on real, citable work;
//   2. the experiment: a dataset (the researcher's own CSV, or a free public one) is downloaded, prepared and used to
//      compare several models with cross-validation and a held-out test set (src/experiment.js, on this server);
//   3. Chapters 1–5, each written by the research AI from the project, the library and (Chapter 4) ONLY the computed
//      numbers; 4. Appendices: the dataset, the full results, a Python script that repeats the experiment, the settings.
// The References list is built from the library when the project is exported, as for any project.
import { db, now, parse } from "./db.js";
import { HttpError, readJson } from "./http.js";
import { completeFull } from "./engine/ai.js";
import { DATASETS, suggestDataset, parseCsv, runExperiment, resultTables, datasetTable, pythonScript } from "./experiment.js";

const jobs = new Map(); // projectId -> live job
const clip = (v, n) => String(v || "").trim().slice(0, n);
const PRIVATE = /^(localhost|.*\.local|.*\.internal|127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1|\[?f[cd])/i;

export const THESIS_STEPS = [
  ["library", "Finding real papers for the library"],
  ["experiment", "Running the experiment"],
  ["ch1", "Chapter One: Introduction"],
  ["ch2", "Chapter Two: Literature review"],
  ["ch3", "Chapter Three: Methodology"],
  ["ch4", "Chapter Four: Results and discussion"],
  ["ch5", "Chapter Five: Summary, conclusion and recommendations"],
  ["appendix", "Appendices"],
];
const TITLES = {
  English: { ch1: "Chapter One: Introduction", ch2: "Chapter Two: Literature Review", ch3: "Chapter Three: Methodology", ch4: "Chapter Four: Results and Discussion", ch5: "Chapter Five: Summary, Conclusion and Recommendations", a: "Appendix A: Dataset", b: "Appendix B: Full Experimental Results", c: "Appendix C: Reproduction Script", d: "Appendix D: Experiment Settings" },
  Arabic: { ch1: "الفصل الأول: المقدمة", ch2: "الفصل الثاني: الإطار النظري والدراسات السابقة", ch3: "الفصل الثالث: منهجية البحث", ch4: "الفصل الرابع: النتائج ومناقشتها", ch5: "الفصل الخامس: الخلاصة والاستنتاجات والتوصيات", a: "الملحق (أ): البيانات", b: "الملحق (ب): النتائج التجريبية كاملة", c: "الملحق (ج): برنامج إعادة التجربة", d: "الملحق (د): إعدادات التجربة" },
  French: { ch1: "Chapitre 1 : Introduction", ch2: "Chapitre 2 : Revue de la littérature", ch3: "Chapitre 3 : Méthodologie", ch4: "Chapitre 4 : Résultats et discussion", ch5: "Chapitre 5 : Synthèse, conclusion et recommandations", a: "Annexe A : Données", b: "Annexe B : Résultats expérimentaux complets", c: "Annexe C : Script de reproduction", d: "Annexe D : Paramètres de l'expérience" },
};

/** Loads the dataset: the researcher's CSV text, a catalogue dataset, or an https link to a CSV. */
export async function loadDataset(spec = {}, fetcher = fetch) {
  if (spec.csv) return { name: clip(spec.name, 120) || "Researcher's dataset", data: parseCsv(String(spec.csv).slice(0, 15_000_000)), target: spec.target, cite: "", source: clip(spec.name, 120) || "data.csv" };
  const cat = DATASETS.find((d) => d.id === spec.id);
  const url = cat ? cat.url : clip(spec.url, 600);
  if (!url) throw new HttpError(400, "Choose a dataset, attach your own CSV, or paste a link to one.");
  let u; try { u = new URL(url); } catch { throw new HttpError(400, "That dataset link is not a valid address."); }
  if (u.protocol !== "https:" || PRIVATE.test(u.hostname)) throw new HttpError(400, "Use a public https link to a CSV file.");
  const res = await fetcher(u, { redirect: "follow", signal: AbortSignal.timeout(60_000), headers: { Accept: "text/csv,text/plain,*/*" } }).catch((e) => { throw new HttpError(502, `Couldn't download the dataset: ${e.message}.`); });
  if (!res.ok) throw new HttpError(502, `Couldn't download the dataset: the site answered ${res.status}.`);
  const text = await res.text();
  if (text.length > 15_000_000) throw new HttpError(413, "That dataset is larger than 15 MB. Use a smaller extract.");
  if (/^\s*<(!doctype|html)/i.test(text)) throw new HttpError(415, "That link opens a web page, not a CSV file.");
  return { name: cat?.title || u.pathname.split("/").pop(), data: parseCsv(text, { columns: cat?.columns || null }), target: spec.target || cat?.target, drop: cat?.drop || [], cite: cat?.cite || `Dataset retrieved from ${u.href}`, source: u.href, columns: cat?.columns || null };
}

export function thesisStatus(projectId) {
  const live = jobs.get(projectId);
  if (live) return { ...live.state };
  const row = db.get("SELECT meta FROM research_projects WHERE id=?", projectId);
  return parse(row?.meta, {}).thesis || { status: "none" };
}

export function registerThesis(router, d) {
  const { assertToolOn, requireUser, requireResearcher, requireResearchPlan, assertCanAsk, assertBudget, researchCallsLeft, insertItem, sourceExists, alexJson, mapWork, SELECT, system, noteAsk } = d;
  const own = (ctx) => {
    const user = requireUser(ctx); requireResearcher(user); requireResearchPlan(user); assertToolOn(user, "thesis", "Write my whole thesis");
    const proj = db.get("SELECT * FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!proj) throw new HttpError(404, "Project not found.");
    return { user, proj };
  };

  router.get("/api/research/datasets", (ctx) => { requireUser(ctx); return { datasets: DATASETS.map(({ id, title, target, topic }) => ({ id, title, target, topic })) }; });
  router.get("/api/research/projects/:id/thesis", (ctx) => { const { proj } = own(ctx); return { ...thesisStatus(proj.id), steps: THESIS_STEPS, suggested: suggestDataset(`${proj.title} ${proj.question} ${proj.field}`)?.id || "" }; });

  /** Runs only the experiment and returns the numbers (no AI): to look at a dataset before writing. */
  router.post("/api/research/projects/:id/experiment", async (ctx) => {
    const { proj } = own(ctx); const b = await readJson(ctx.req, 16_000_000);
    const ds = await loadDataset(b.dataset || {});
    if (!ds.target) throw new HttpError(400, `Say which column to predict. Columns: ${ds.data.header.join(", ")}.`);
    let R; try { R = runExperiment(ds.data, { target: ds.target, drop: [...(ds.drop || []), ...(Array.isArray(b.drop) ? b.drop : [])] }); } catch (e) { throw new HttpError(400, e.message); }
    const meta = parse(db.get("SELECT meta FROM research_projects WHERE id=?", proj.id).meta, {});
    db.run("UPDATE research_projects SET meta=?, updated_at=? WHERE id=?", JSON.stringify({ ...meta, experiment: { ...R, describe: undefined, dataset: ds.name, at: now() } }), now(), proj.id);
    return { dataset: ds.name, columns: ds.data.header, result: R, tables: resultTables(R) };
  });

  router.post("/api/research/projects/:id/thesis", async (ctx) => {
    const { user, proj } = own(ctx); const b = await readJson(ctx.req, 16_000_000);
    if (jobs.has(proj.id)) throw new HttpError(409, "Simrah is already writing this thesis. Watch its progress here.");
    assertCanAsk(user); assertBudget();
    if (user.role !== "admin" && researchCallsLeft(user.id) < 5) throw new HttpError(429, "Writing a whole thesis needs at least 5 research AI requests from today's allowance. Try again tomorrow, or ask your administrator.");
    const spec = b.dataset && (b.dataset.csv || b.dataset.url || b.dataset.id) ? b.dataset : { id: suggestDataset(`${proj.title} ${proj.question} ${proj.field}`)?.id || "diabetes" };
    const ds = await loadDataset(spec); // checked before the job starts, so a bad link is reported at once
    if (!ds.target || !ds.data.header.includes(ds.target)) throw new HttpError(400, `Say which column to predict. Columns: ${ds.data.header.slice(0, 40).join(", ")}.`);
    const state = { status: "running", step: "library", done: [], started: now(), dataset: ds.name, target: ds.target, error: "" };
    const job = { state };
    jobs.set(proj.id, job);
    run({ user, proj, ds, job, drop: Array.isArray(b.drop) ? b.drop.map(String) : [], notes: clip(b.notes, 2000) }).catch(() => {});
    return { ...state, steps: THESIS_STEPS };
  });

  const save = (projId, state) => {
    const meta = parse(db.get("SELECT meta FROM research_projects WHERE id=?", projId)?.meta, {});
    db.run("UPDATE research_projects SET meta=?, updated_at=? WHERE id=?", JSON.stringify({ ...meta, thesis: { ...state } }), now(), projId);
  };

  /** One chapter = one section (its own ## parts stay inside it); written again, it is replaced, not copied. */
  const fileSection = (proj, user, { title, body }) => {
    const ex = db.get("SELECT id FROM research_items WHERE project_id=? AND kind IN ('section','draft') AND lower(title)=lower(?)", proj.id, title);
    if (ex) db.run("UPDATE research_items SET body=?, author='simrah', updated_at=? WHERE id=?", String(body).slice(0, 400_000), now(), ex.id);
    else insertItem(proj, user, "section", title, String(body).slice(0, 400_000), { task: "thesis" }, "simrah");
  };

  async function run({ user, proj, ds, job, drop, notes }) {
    const st = job.state, step = (k) => { if (st.step && st.step !== k && !st.done.includes(st.step)) st.done.push(st.step); st.step = k; save(proj.id, st); };
    const lang = parse(user.profile, {}).researchLanguage || "English", T = TITLES[lang] || TITLES.English;
    try {
      // 1. real papers in the library
      step("library");
      const lib = () => db.all("SELECT title, data FROM research_items WHERE project_id=? AND kind='source' ORDER BY position", proj.id);
      if (lib().length < 10) {
        const q = clip(proj.question || proj.title, 200);
        for (const query of [q, `${clip(proj.field, 60)} ${clip(proj.title, 120)} machine learning`].filter((x) => x.trim())) {
          const r = await alexJson(`/works?search=${encodeURIComponent(query)}&per-page=12&filter=has_doi:true&select=${SELECT}`);
          for (const w of (r.data?.results || []).map(mapWork)) { if (lib().length >= 14) break; if (w.title && !sourceExists(proj.id, w)) insertItem(proj, user, "source", w.title, [w.abstract, w.authors.join(", "), w.year].filter(Boolean).join("\n"), w, "simrah"); }
          if (lib().length >= 10) break;
        }
        if (lib().length < 10) st.libraryNote = `Only ${lib().length} papers could be found automatically; add more under Library and run Chapter Two again for a fuller review.`;
      }
      const sources = lib().map((s, i) => { const x = parse(s.data, {}); return `S${i + 1}. ${(x.authors || []).slice(0, 3).join(", ") || "Unknown"} (${x.year || "n.d."}). ${s.title}.${x.venue ? ` ${x.venue}.` : ""}${x.doi ? ` doi:${x.doi}` : ""}${x.abstract ? `\n   Abstract: ${clip(x.abstract, 600)}` : ""}`; }).join("\n");

      // 2. the experiment
      step("experiment");
      let R; try { R = runExperiment(ds.data, { target: ds.target, drop: [...(ds.drop || []), ...drop] }); } catch (e) { throw new HttpError(400, `The experiment could not run: ${e.message}`); }
      const tables = resultTables(R), varTable = datasetTable(R);
      const numbers = JSON.stringify({ ...R, describe: undefined, models: R.models.map((m) => ({ ...m, sk: undefined })) });
      st.experiment = { task: R.task, rows: R.rows, best: R.bestName, models: R.models.length };

      const ctxText = `Project title: ${proj.title}\nResearch question: ${proj.question || "(derive one from the title)"}\nField: ${proj.field || "(not set)"}\nLevel: ${proj.level || "graduate"}${notes ? `\nThe researcher's notes: ${notes}` : ""}\n\nDataset: ${ds.name}. ${R.rows} rows, target "${R.target}" (${R.task}). Dataset citation: ${ds.cite || "the researcher's own data"}.\nModels compared: ${R.models.map((m) => m.name).join("; ")}. Evaluation: ${R.folds}-fold cross-validation on ${R.trainRows} training rows and a held-out test set of ${R.testRows} rows (stratified ${R.task === "classification" ? "" : "random "}80/20 split, seed ${R.seed}); main metric ${R.mainMetric}.\n\nLIBRARY (the ONLY works you may cite, as (Author, Year); never invent any other source):\n${sources || "(empty: do not cite any study by name; write the review conceptually and say more sources are needed)"}`;
      const written = {};
      const write = async (key, instruction, maxTokens = 6500) => {
        step(key);
        const prev = Object.entries(written).map(([k, v]) => `--- ${T[k]} (summary of what is written) ---\n${clip(v, 1800)}`).join("\n\n");
        const r = await completeFull({ system: system(user.profile), purpose: "research", task: `thesis-${key}`, userId: user.id, smart: true, maxTokens, reasoningEffort: "high",
          messages: [{ role: "user", content: `${ctxText}\n\n${prev ? `EARLIER CHAPTERS:\n${prev}\n\n` : ""}Write "${T[key]}" of this thesis in full academic prose (Markdown, ## for the chapter's sections, numbered like 1.1, 1.2). ${instruction}\nDo not write a title page, table of contents or reference list; do not repeat other chapters.` }] });
        noteAsk(user.id);
        const text = String(r.text || "").trim();
        if (!text) throw new Error(`The research AI returned nothing for ${T[key]}.`);
        written[key] = text;
        fileSection(proj, user, { title: T[key], body: key === "ch4" ? `${text}` : text, mode: "replace", task: "thesis" });
      };
      await write("ch1", "Include: background to the study; statement of the problem; aim and objectives (numbered); research questions; hypotheses if suitable; significance; scope and delimitation; definition of key terms; organisation of the thesis. About 2,500–3,500 words.");
      await write("ch2", "Include: introduction; conceptual review; theoretical framework; empirical review that discusses the library studies one theme at a time with (Author, Year) citations and their limitations; summary of the gap this study fills. About 4,000–5,000 words.", 8000);
      await write("ch3", `Include: research design (quantitative, experimental); dataset and its source (cite it); description of the variables (refer to Table 3.1 and copy this table exactly):\n\n${varTable}\n\ndata preparation (missing values filled with the training-set median, categories one-hot encoded keeping up to 15 levels, numeric columns standardised on the training rows only, columns with over 60% missing or over 50 categories left out); the models (${R.models.map((m) => m.name).join(", ")}) and why each is included; evaluation (${R.folds}-fold cross-validation, held-out test set, metrics ${R.task === "classification" ? "accuracy, macro precision, macro recall, macro F1, confusion matrix" : "MAE, RMSE, R²"}, permutation importance); tools (the experiment ran in Simrah's built-in experiment engine; Appendix C gives an equivalent Python scikit-learn script); ethical considerations of the data. About 2,500–3,500 words.`);
      await write("ch4", `Use ONLY these computed results; never change, round differently or add a number:\n${numbers}\n\nStart with the tables below exactly as given, labelled Table 4.1 (model comparison)${R.task === "classification" ? ", Table 4.2 (confusion matrix) and Table 4.3 (importance)" : " and Table 4.2 (importance)"}:\n\n${tables}\n\nThen: describe the results objective by objective; compare every model with the baseline and with each other (cross-validation mean ± SD and test scores, noting overlapping spreads); identify the best model and the most important features; discuss the findings against the library studies (agreeing and disagreeing); state the limitations of the experiment honestly (one dataset, default settings without tuning, sample size, the test set size, generalisability). About 3,000–4,000 words.`, 8000);
      await write("ch5", "Include: summary of the study; summary of the findings (with the key numbers from Chapter Four only); conclusion answering each research question; recommendations (practice, policy); contributions to knowledge; limitations; suggestions for further study. About 1,500–2,500 words.");

      // 4. appendices: from the computed results, no AI
      step("appendix");
      fileSection(proj, user, { title: T.a, body: `**Source:** ${ds.name}${ds.cite ? `\n\n**Citation:** ${ds.cite}` : ""}\n\n**Rows used:** ${R.rows} · **Target:** ${R.target} (${R.task}) · **Columns used:** ${R.columnsUsed.join(", ")}\n\n${varTable}`, mode: "replace", task: "thesis" });
      fileSection(proj, user, { title: T.b, body: `${tables}\n\n**Cross-validation (${R.folds}-fold, ${R.mainMetric}) per model:** ${R.models.map((m) => `${m.name}: ${m.cv}`).join("; ")}.\n\n**Time to train on the full training set (ms):** ${R.models.map((m) => `${m.name} ${m.fitMs}`).join("; ")}.`, mode: "replace", task: "thesis" });
      fileSection(proj, user, { title: T.c, body: "```python\n" + pythonScript(R, { source: ds.source || "data.csv", columns: ds.columns }) + "```", mode: "replace", task: "thesis" });
      fileSection(proj, user, { title: T.d, body: "```json\n" + JSON.stringify({ dataset: ds.name, source: ds.source, target: R.target, task: R.task, seed: R.seed, folds: R.folds, testShare: 0.2, models: R.models.map((m) => m.name), rows: R.rows, trainRows: R.trainRows, testRows: R.testRows, features: R.features }, null, 2) + "\n```", mode: "replace", task: "thesis" });
      db.run("UPDATE research_projects SET stage='writing' WHERE id=?", proj.id);
      st.done.push("appendix"); st.step = ""; st.status = "done"; st.finished = now();
    } catch (e) {
      Object.assign(st, { status: "error", error: clip(e.message || "Something went wrong.", 300) });
    } finally {
      save(proj.id, st); jobs.delete(proj.id);
    }
  }
}
