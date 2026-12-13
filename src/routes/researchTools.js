// v2.33 Research tools: Critique, Humanizer and Plagiarism check (routes).
// The engine (src/engine/researchTools.js) does the measuring offline. Here we add Simrah's AI where it is allowed
// (critique and rewrite), the researcher's own library and other projects, and the scholarly index (OpenAlex) for
// the plagiarism check. Each tool works without AI and says so.
import { db, parse } from "../db.js";
import { HttpError, readJson } from "../http.js";
import { completeFull, AiError } from "../engine/ai.js";
import { webSearchEnabled } from "../config.js";
import {
  MAX_TEXT, analyseWriting, aiPatterns, humanizeLocal, preservation, comparePlagiarism, selfRepeats, probes, abstractFromIndex,
  critiquePrompt, humanizePrompt, parseJsonReply, cleanCritique, LENSES, SECTIONS, CRITERIA, countWords, tokens,
} from "../engine/researchTools.js";

const clip = (v, n) => String(v ?? "").slice(0, n);
const SELECT = "id,doi,title,publication_year,authorships,primary_location,abstract_inverted_index";

import { assertToolOn } from "./researchAdmin.js";
export function registerResearchTools(router, { requireUser, requireResearcher, requireResearchPlan, assertCanAsk, assertBudget, noteAsk, researchSettings, researchCallsLeft, alexJson, system }) {
  /** Text from the request: pasted, or one of the researcher's own sections. */
  const textFrom = (user, b, { min = 40 } = {}) => {
    let text = typeof b.text === "string" ? b.text : "";
    let project = null;
    if (b.itemId) {
      const row = db.get("SELECT i.title, i.body, i.project_id FROM research_items i WHERE i.id=? AND i.user_id=?", String(b.itemId), user.id);
      if (!row) throw new HttpError(404, "That section no longer exists.");
      text = row.body || ""; project = row.project_id;
    }
    if (b.projectId && !project) { if (db.get("SELECT id FROM research_projects WHERE id=? AND user_id=?", String(b.projectId), user.id)) project = String(b.projectId); }
    if (text.length > MAX_TEXT) throw new HttpError(413, `That is too long for one check (about ${Math.round(MAX_TEXT / 6)} words). Check it a chapter at a time.`);
    if (countWords(text) < min) throw new HttpError(400, `Paste at least ${min} words so there is something to check.`);
    return { text, project };
  };
  const aiGate = (user) => {
    requireResearchPlan(user); if (!user.__researchChat) assertCanAsk(user); assertBudget(); // v2.41.2 research chat: no daily limits
    if (user.role !== "admin" && !user.__researchChat && researchCallsLeft(user.id) <= 0) throw new HttpError(429, "You have used today's research AI allowance. It resets tomorrow. The offline checks still work.");
  };
  const ask = async (user, prompt, { maxTokens = 3500, web = false, smart = true, task = "" } = {}) => {
    try {
      return await completeFull({ system: system(user.profile), messages: [{ role: "user", content: prompt }], maxTokens, purpose: "research", task, userId: user.id, smart, web });
    } catch (e) { throw new HttpError(e.status || 502, e instanceof AiError ? e.message : "Research AI is not available right now."); }
  };

  /* ---------------- what the tools offer (lenses, sections, criteria) ---------------- */
  router.get("/api/research/tools", (ctx) => {
    const user = requireUser(ctx); requireResearcher(user);
    return {
      lenses: Object.entries(LENSES).map(([id, l]) => ({ id, label: l.label })),
      sections: Object.entries(SECTIONS).map(([id, label]) => ({ id, label: label.replace(/\s*\(.*$/, "").replace(/^an? /, "") })),
      criteria: CRITERIA.map(([id, label]) => ({ id, label })),
    };
  });

  /* ---------------- Critique ---------------- */
  router.post("/api/research/tools/critique", async (ctx) => {
    const user = requireUser(ctx); requireResearcher(user); assertToolOn(user, "critique", "Critique");
    const b = await readJson(ctx.req, 700_000);
    const { text, project } = textFrom(user, b, { min: 60 });
    const lens = LENSES[b.lens] ? b.lens : "examiner", section = SECTIONS[b.section] ? b.section : "general";
    const local = analyseWriting(text);
    const out = { words: local.metrics.words, lens, section, local, ai: null, aiUsed: false };
    if (b.offline === true) return out;
    aiGate(user);
    let ctxLine = "";
    if (project) { const p = db.get("SELECT title, question, field, level FROM research_projects WHERE id=?", project); if (p) ctxLine = `"${p.title}". Question: ${p.question || "not set"}. Field: ${p.field || "not set"}. Level: ${p.level || "not set"}.`; }
    const r = await ask(user, critiquePrompt({ text, lens, section, context: ctxLine }), { maxTokens: 4200, task: "critique" });
    noteAsk(user.id);
    const j = cleanCritique(parseJsonReply(r?.text), text);
    out.aiUsed = true;
    out.ai = j || { verdict: clip(r?.text, 1500), overall: null, scores: {}, strengths: [], issues: [], questions: [], fixFirst: [], unstructured: true };
    if (project) db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", project, new Date().toISOString(), "simrah", "Critique", `${LENSES[lens].label} · ${local.metrics.words} words`);
    return out;
  });

  /* ---------------- Humanizer ---------------- */
  router.post("/api/research/tools/humanize", async (ctx) => {
    const user = requireUser(ctx); requireResearcher(user); assertToolOn(user, "humanize", "Natural voice rewrite");
    const b = await readJson(ctx.req, 700_000);
    const { text, project } = textFrom(user, b, { min: 25 });
    const strength = ["light", "standard", "strong"].includes(b.strength) ? b.strength : "standard";
    const before = aiPatterns(text);
    if (b.analyseOnly === true) return { before, words: countWords(text) };
    let rewritten = "", engine = "offline", changes = null, note = "";
    if (b.offline !== true) {
      let allowed = true;
      try { aiGate(user); } catch (e) { if (b.offline === false) throw e; allowed = false; note = e.message; }
      if (allowed) {
        const r = await ask(user, humanizePrompt({ text, strength, tone: clip(b.tone, 12), dialect: clip(b.dialect, 12), voice: clip(b.voice, 3000), keep: clip(b.keep, 400) }), { maxTokens: Math.min(9000, 1200 + Math.round(countWords(text) * 2.2)), task: "humanize" });
        rewritten = String(r?.text || "").trim().replace(/^```[a-z]*\n?|```$/g, "").trim();
        if (rewritten) { engine = "ai"; noteAsk(user.id); }
      }
    }
    if (!rewritten) { const l = humanizeLocal(text, { strength }); rewritten = l.text; changes = l.changes; }
    let kept = preservation(text, rewritten);
    // If the AI dropped a citation, number or quotation, fall back to the careful offline rewrite rather than hand back damaged text.
    if (engine === "ai" && !kept.ok && (kept.lost.citations.length || kept.lost.numbers.length > 1)) {
      const l = humanizeLocal(text, { strength }); rewritten = l.text; changes = l.changes; engine = "offline"; kept = preservation(text, rewritten);
      note = "Simrah's rewrite dropped a citation or number, so the careful offline rewrite was used instead.";
    }
    const after = aiPatterns(rewritten);
    if (project) db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", project, new Date().toISOString(), "simrah", "Natural voice", `${strength} · ${engine}`);
    return { text: rewritten, engine, before, after, kept, changes, note, words: { before: countWords(text), after: countWords(rewritten) } };
  });

  /* ---------------- Plagiarism ---------------- */
  /** The researcher's own saved text: sources in the library (full text or abstract), and, optionally, their other projects. */
  const libraryTexts = (user, projectId, { others }) => {
    const out = [];
    if (projectId) {
      for (const r of db.all("SELECT id, title, body, data FROM research_items WHERE project_id=? AND kind='source' ORDER BY position, created_at", projectId)) {
        const d = parse(r.data, {});
        const text = [r.body, d.abstract].filter(Boolean).join("\n");
        if (text.length > 80) out.push({ id: r.id, label: r.title || "Untitled source", kind: "library", doi: d.doi || "", url: d.doi ? `https://doi.org/${d.doi}` : "", text });
      }
    }
    if (others) {
      const rows = db.all("SELECT i.id, i.title, i.body, i.kind, p.title AS ptitle FROM research_items i JOIN research_projects p ON p.id=i.project_id WHERE i.user_id=? AND i.kind IN ('section','draft','source') AND (? IS NULL OR i.project_id<>?) ORDER BY i.updated_at DESC LIMIT 120", user.id, projectId || null, projectId || null);
      for (const r of rows) if (String(r.body || "").length > 200) out.push({ id: r.id, label: `${r.title || "Untitled"} (your project: ${clip(r.ptitle, 50)})`, kind: "mine", text: r.body });
    }
    return out;
  };
  const alexMatches = async (text, max) => {
    const out = [], seen = new Set();
    const ps = probes(text, max);
    // Look up the distinctive passages in parallel, a few at a time.
    for (let i = 0; i < ps.length; i += 4) {
      await Promise.all(ps.slice(i, i + 4).map(async (p) => {
        if (!p.query) return;
        const r = await alexJson(`/works?search=${encodeURIComponent(p.query)}&per-page=4&select=${SELECT}`).catch(() => ({ error: 502 }));
        for (const w of r?.data?.results || []) {
          if (seen.has(w.id)) continue; seen.add(w.id);
          const abs = abstractFromIndex(w.abstract_inverted_index);
          if (abs.length < 120) continue;
          const authors = (w.authorships || []).slice(0, 3).map((a) => a.author?.display_name).filter(Boolean).join(", ");
          out.push({ id: w.id, label: `${clip(w.title, 140)}${authors ? ` · ${authors}` : ""}${w.publication_year ? ` (${w.publication_year})` : ""}`, kind: "scholarly", doi: (w.doi || "").replace(/^https?:\/\/doi\.org\//, ""), url: w.doi || w.primary_location?.landing_page_url || w.id, text: `${w.title}. ${abs}` });
        }
      }));
    }
    return out;
  };
  /** Leads from a web-grounded AI search for the same passages. These are leads to verify, never proof. */
  const webLeads = async (user, text, ps) => {
    const list = ps.slice(0, 5).map((p, i) => `${i + 1}. "${clip(p.text, 220)}"`).join("\n");
    const prompt = `Search the web for pages that contain these passages word for word or very nearly. For each passage, list any real pages you actually found (title and URL) and quote the matching words from the page. If you found nothing for a passage, say so. Never invent a page or URL.\n\n${list}\n\nReturn ONLY JSON: {"leads":[{"passage":1,"title":"...","url":"https://...","match":"the words that match","strength":"exact|close"}]}`;
    const r = await ask(user, prompt, { maxTokens: 1600, web: true, smart: false, task: "plagiarism" });
    noteAsk(user.id);
    const j = parseJsonReply(r?.text);
    return (j?.leads || []).filter((l) => /^https?:\/\//.test(String(l?.url || ""))).slice(0, 10).map((l) => ({ passage: Number(l.passage) || 0, title: clip(l.title, 160), url: clip(l.url, 400), match: clip(l.match, 300), strength: l.strength === "exact" ? "exact" : "close" }));
  };

  router.post("/api/research/tools/plagiarism", async (ctx) => {
    const user = requireUser(ctx); requireResearcher(user); assertToolOn(user, "plagiarism", "The similarity check");
    const b = await readJson(ctx.req, 700_000);
    const { text, project } = textFrom(user, b, { min: 30 });
    requireResearchPlan(user);
    const scope = { library: b.library !== false, mine: b.mine !== false, scholarly: b.scholarly !== false, web: b.web === true };
    const rset = researchSettings();
    const checked = { library: 0, mine: 0, scholarly: 0, web: false, pastedSources: 0, notes: [] };
    let sources = [];
    // Texts the writer pasted to compare against (a paper they are summarising, a classmate's draft they were given, a web page).
    if (Array.isArray(b.compare)) for (const [i, c] of b.compare.slice(0, 6).entries()) { const t = clip(c?.text, 200_000); if (tokens(t).length >= 15) { sources.push({ id: `paste${i}`, label: clip(c.label, 120) || `Pasted text ${i + 1}`, kind: "pasted", text: t }); checked.pastedSources++; } }
    if (scope.library || scope.mine) {
      const own = libraryTexts(user, project, { others: scope.mine }).filter((s) => (s.kind === "library" ? scope.library : scope.mine));
      // The text being checked is itself one of the researcher's items: never compare it with itself.
      const self = b.itemId ? String(b.itemId) : null;
      for (const s of own) { if (s.id === self) continue; sources.push(s); if (s.kind === "library") checked.library++; else checked.mine++; }
    }
    if (scope.scholarly && b.offline !== true) {
      if (rset.openAlex === false && user.role !== "admin") checked.notes.push("Paper search is switched off by the administrator, so the scholarly index was not checked.");
      else {
        const found = await alexMatches(text, Math.max(3, Math.min(10, Number(b.depth) || 8))).catch(() => []);
        sources = sources.concat(found); checked.scholarly = found.length;
        if (!found.length) checked.notes.push("The scholarly index returned no similar papers (or could not be reached).");
      }
    }
    const report = comparePlagiarism(text, sources);
    report.repeats = selfRepeats(text);
    let leads = [];
    if (scope.web && rset.web !== false && webSearchEnabled() && b.offline !== true) {
      try { aiGate(user); leads = await webLeads(user, text, probes(text, 5)); checked.web = true; } catch (e) { checked.notes.push(`Web leads were not checked: ${e.message}`); }
    } else if (scope.web) checked.notes.push("Web search is not switched on, so web pages were not checked.");
    checked.sources = sources.length;
    checked.words = report.words;
    report.limits = [
      "This compares your text with your own library and projects, any text you pasted, and open scholarly abstracts. It cannot see paywalled papers, other students' work or the whole web.",
      "A low score is not a guarantee. Your institution's software (Turnitin, iThenticate) checks far more. Use this report to fix problems early.",
    ];
    if (project) db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", project, new Date().toISOString(), "simrah", "Plagiarism check", `${report.ratios.overall}% similar · ${report.ratios.uncited}% uncited`);
    return { ...report, checked, leads, scope };
  });

  /* ---------------- the researcher's saved text, for the pickers ---------------- */
  router.get("/api/research/tools/sections", (ctx) => {
    const user = requireUser(ctx); requireResearcher(user);
    const rows = db.all("SELECT i.id, i.title, i.project_id, p.title AS project, LENGTH(i.body) AS chars, i.author FROM research_items i JOIN research_projects p ON p.id=i.project_id WHERE i.user_id=? AND i.kind IN ('section','draft') AND LENGTH(i.body)>100 ORDER BY p.updated_at DESC, i.position LIMIT 150", user.id);
    return { sections: rows.map((r) => ({ id: r.id, title: r.title || "Untitled", projectId: r.project_id, project: r.project, words: Math.round(r.chars / 6), author: r.author })) };
  });
}
