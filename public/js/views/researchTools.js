// v2.33 Research tools: Critique, Natural voice (humanizer) and the Plagiarism check. Three pages that open inside
// the research shell. The offline checks (writing metrics, AI-pattern meter, a careful rewrite) run in the browser
// from the same engine the server uses, so they work with no connection and no AI; Simrah's AI adds the examiner's
// read, a deeper rewrite and the scholarly-index lookups.
import { api } from "../api.js";
import { h, icon, toast, sheet } from "../ui.js";
import { analyseWriting, aiPatterns, humanizeLocal, preservation, countWords, LENSES, SECTIONS, CRITERIA, MAX_TEXT } from "../research/writingTools.js";
import { exportBar } from "../research/exportBar.js";
import { uploadInto, readFileText, TEXT_ACCEPT } from "../research/fileText.js";

const clip = (s, n) => (String(s || "").length > n ? String(s || "").slice(0, n - 1) + "…" : String(s || ""));
const working = (t) => h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), t);
const tone = (n) => (n >= 75 ? "good" : n >= 50 ? "mid" : "bad");

/** The text box every tool starts with: type or paste, or load one of the researcher's own sections. */
function inputCard({ min = 40, placeholder, onInput, query }) {
  const ta = h("textarea", { class: "input rt-text", rows: 11, placeholder, "aria-label": "Your text", spellcheck: "true" });
  const count = h("small", { class: "muted" }, "0 words");
  const pick = h("select", { class: "input rt-pick", "aria-label": "Load one of my sections" }, h("option", { value: "" }, "Load one of my sections…"));
  let item = null, sections = [];
  const update = () => { const n = countWords(ta.value); count.textContent = `${n.toLocaleString("en-NG")} word${n === 1 ? "" : "s"}${n && n < min ? ` · at least ${min} needed` : ""}`; onInput?.(); };
  ta.addEventListener("input", () => { if (item && ta.value !== item.body) item = null; update(); });
  api.get("/api/research/tools/sections").then((r) => {
    sections = r.sections || [];
    const by = new Map(); for (const s of sections) { if (!by.has(s.projectId)) by.set(s.projectId, []); by.get(s.projectId).push(s); }
    for (const [, list] of by) { const g = h("optgroup", { label: clip(list[0].project, 48) }); for (const s of list) g.append(h("option", { value: s.id }, `${clip(s.title, 40)} · ${s.words.toLocaleString("en-NG")} words`)); pick.append(g); }
    if (!sections.length) pick.hidden = true;
    const want = query?.get("item"); if (want && sections.some((s) => s.id === want)) { pick.value = want; pick.dispatchEvent(new Event("change")); }
  }).catch(() => { pick.hidden = true; });
  pick.addEventListener("change", async () => {
    if (!pick.value) return;
    try {
      const s = sections.find((x) => x.id === pick.value);
      const d = await api.get(`/api/research/projects/${s.projectId}`);
      const it = (d.items || []).find((x) => x.id === s.id);
      ta.value = it?.body || ""; item = { id: s.id, projectId: s.projectId, body: ta.value }; update(); toast(`Loaded “${clip(s.title, 40)}”.`);
    } catch (e) { toast(e.message); }
  });
  const clear = h("button", { class: "btn ghost small", type: "button", onclick: () => { ta.value = ""; item = null; fileNote.textContent = ""; update(); ta.focus(); } }, icon("close"), "Clear");
  // v2.33 upload the document to check: Word, PDF, text or Markdown. It is read on this device and replaces the text in the box.
  const fileNote = h("small", { class: "muted rt-file" });
  const up = uploadInto(h, icon, toast, ta, { label: "Upload a file", multiple: false, onText: (text, files) => {
    let t = text.trim();
    if (t.length > MAX_TEXT) { t = t.slice(0, MAX_TEXT); toast(`Only the first ${Math.round(MAX_TEXT / 6).toLocaleString("en-NG")} words fit in one check. Check the rest in a second file.`); }
    ta.value = t; item = null; fileNote.textContent = `${files[0].name} · ${countWords(t).toLocaleString("en-NG")} words read`; update();
  } });
  const el = h("section", { class: "rt-card" }, h("div", { class: "rt-bar" }, up, h("span", { class: "muted small" }, "Word, PDF, text or Markdown"), h("span", { class: "grow" })), fileNote, ta, h("div", { class: "rt-bar" }, count, h("span", { class: "grow" }), pick, clear));
  return { el, ta, get: () => ta.value, words: () => countWords(ta.value), payload: () => (item && item.body === ta.value ? { itemId: item.id, projectId: item.projectId } : {}), set: (t) => { ta.value = t; item = null; update(); } };
}

/** Text with highlighted ranges, built from the original characters (never as HTML). */
function annotate(text, ranges, onPick) {
  const rs = ranges.filter((r) => Number.isInteger(r.start) && Number.isInteger(r.end) && r.end > r.start).sort((a, b) => a.start - b.start);
  const out = []; let at = 0;
  for (const r of rs) {
    if (r.start < at) continue;
    if (r.start > at) out.push(text.slice(at, r.start));
    const m = h("mark", { class: `rt-mark ${r.cls || ""}`, title: r.title || "", "data-id": r.id ?? "", onclick: () => onPick?.(r) }, text.slice(r.start, r.end));
    out.push(m); at = r.end;
  }
  if (at < text.length) out.push(text.slice(at));
  return h("div", { class: "rt-annot", role: "document" }, ...out);
}

const meterBar = (n, cls) => h("div", { class: `rt-meter ${cls || tone(n)}`, role: "meter", "aria-valuenow": String(n), "aria-valuemin": "0", "aria-valuemax": "100" }, h("i", { style: { width: `${Math.max(2, Math.min(100, n))}%` } }));
const score = (label, n, sub) => h("div", { class: "rt-score" }, h("div", { class: "rt-score-top" }, h("span", null, label), h("b", { class: tone(n ?? 0) }, n == null ? "–" : String(n))), n == null ? h("div", { class: "rt-meter none" }) : meterBar(n), sub ? h("small", null, sub) : null);
const stat = (k, v, hint) => h("div", { class: "rt-stat", title: hint || "" }, h("b", null, String(v)), h("small", null, k));

async function saveNote(title, body) {
  const projects = (await api.get("/api/research/projects")).projects || [];
  if (!projects.length) return toast("Make a project first, then save notes into it.");
  sheet("Save to a project", (close) => h("div", { class: "stack" }, h("p", { class: "small muted" }, "It is saved in that project's notes."),
    ...projects.map((p) => h("button", { class: "btn soft", type: "button", onclick: async () => { try { await api.post(`/api/research/projects/${p.id}/items`, { kind: "note", title, body, author: "simrah", data: { from: "tools" } }); close(); toast(`Saved to “${clip(p.title, 30)}”.`); } catch (e) { toast(e.message); } } }, icon("folder"), clip(p.title, 50)))));
}
const copy = async (t) => { try { await navigator.clipboard.writeText(t); toast("Copied."); } catch { toast("Select the text to copy it."); } };

function frame(main, setTitle, title, blurb, ic, cls) {
  setTitle(title);
  main.className = `main rs-main rt ${cls}`;
  const wrap = h("div", { class: "rt-wrap" });
  main.replaceChildren(wrap);
  wrap.append(h("section", { class: "rt-hero" }, h("span", { class: "rt-hero-ic" }, icon(ic)), h("div", null, h("h2", null, title), h("p", null, blurb))));
  return wrap;
}

/* ================================================================ Critique */

export async function researchCritique({ main, setTitle, query }) {
  const wrap = frame(main, setTitle, "Critique", "An examiner's read of your writing: scores, the exact sentences that cost you marks, the questions you will be asked and what to fix first.", "eye", "rt-critique");
  let lens = "examiner", section = "general", last = null;
  const input = inputCard({ min: 60, placeholder: "Paste a section, chapter or abstract here, or load one of your sections.", query });
  const lensRow = h("div", { class: "rt-chips", role: "radiogroup", "aria-label": "Who is reading" }, Object.entries(LENSES).map(([id, l]) => h("button", { type: "button", role: "radio", "aria-checked": String(id === lens), class: "rs-chip" + (id === lens ? " on" : ""), onclick: (e) => { lens = id; for (const b of lensRow.children) { b.classList.toggle("on", b === e.currentTarget); b.setAttribute("aria-checked", String(b === e.currentTarget)); } } }, l.label)));
  const sec = h("select", { class: "input", "aria-label": "What kind of text" }, Object.entries(SECTIONS).map(([id, t]) => h("option", { value: id }, id === "general" ? "Any academic text" : id[0].toUpperCase() + id.slice(1))));
  sec.addEventListener("change", () => { section = sec.value; });
  const out = h("div", { class: "rt-out" });
  const go1 = h("button", { class: "btn big", type: "button" }, icon("sparkle"), "Critique with Simrah");
  const go2 = h("button", { class: "btn soft", type: "button" }, icon("check"), "Quick check (works offline)");
  wrap.append(input.el, h("section", { class: "rt-card rt-opts" }, h("label", { class: "field" }, h("span", null, "Who should read it?"), lensRow), h("label", { class: "field" }, h("span", null, "What is it?"), sec)), h("div", { class: "rt-actions" }, go1, go2), out);

  const localView = (L, text, aiIssues = []) => {
    const m = L.metrics;
    const ranges = [
      ...L.uncitedClaims.map((c) => ({ ...c, cls: "claim", title: "Claim with no citation" })),
      ...L.longSentences.map((c) => ({ ...c, cls: "long", title: `${c.words} words: split it` })),
      ...aiIssues.filter((i) => i.start != null).map((i, n) => ({ start: i.start, end: i.end, cls: `ai ${i.severity}`, title: i.problem, id: n })),
    ];
    // AI issue ranges win where they overlap a local one.
    ranges.sort((a, b) => a.start - b.start || (b.cls.startsWith("ai") ? 1 : -1));
    return h("div", { class: "stack" },
      h("h3", null, "Reading checks"),
      h("div", { class: "rt-scores" }, score("Clarity", L.scores.clarity), score("Evidence", L.scores.evidence), score("Scholarly tone", L.scores.tone), score("Structure", L.scores.structure), score("Concision", L.scores.concision)),
      h("div", { class: "rt-stats" }, stat("words", m.words.toLocaleString("en-NG")), stat("avg sentence", `${m.avgSentence}`, "Words per sentence"), stat("reading ease", m.readingEase, "Flesch. Academic writing usually sits at 20 to 50."), stat("passive", `${Math.round(m.passivePct)}%`), stat("citations / 100 words", m.citationsPer100), stat("uncited claims", m.uncitedClaims)),
      L.flags.length ? h("ul", { class: "rt-flags" }, L.flags.map((f) => h("li", { class: f.level }, h("span", { class: "rt-dot" }), f.text))) : h("p", { class: "small muted" }, "No reading problems found."),
      h("h3", null, "Your text, marked"), h("p", { class: "small muted" }, "Orange: a claim with no citation. Grey: a very long sentence. Red and amber: Simrah's issues."),
      annotate(text, ranges));
  };
  const aiView = (A) => {
    const sev = { high: "Fix first", medium: "Should fix", low: "Polish" };
    return h("div", { class: "stack" },
      h("section", { class: "rt-verdict" }, h("div", { class: `rt-big ${tone(A.overall ?? 0)}` }, h("b", null, A.overall == null ? "–" : String(A.overall)), h("small", null, "overall")), h("div", null, h("small", { class: "muted" }, `${LENSES[last.lens].label}'s verdict`), h("p", null, A.verdict || "No verdict returned."))),
      CRITERIA.some(([k]) => A.scores?.[k] != null) ? h("div", { class: "rt-scores" }, CRITERIA.filter(([k]) => A.scores?.[k] != null).map(([k, l]) => score(l, A.scores[k]))) : null,
      A.fixFirst?.length ? h("section", { class: "rt-card" }, h("h3", null, "Fix these first"), h("ol", { class: "rt-ol" }, A.fixFirst.map((x) => h("li", null, x)))) : null,
      A.strengths?.length ? h("section", { class: "rt-card good" }, h("h3", null, "What works"), h("ul", { class: "rt-ul" }, A.strengths.map((x) => h("li", null, icon("check"), x)))) : null,
      A.issues?.length ? h("section", { class: "stack" }, h("h3", null, `Issues · ${A.issues.length}`), A.issues.map((i) => h("article", { class: `rt-issue ${i.severity}` }, h("span", { class: "rt-sev" }, sev[i.severity]), i.quote ? h("blockquote", null, `“${i.quote}”`) : null, h("p", null, h("b", null, "Problem: "), i.problem), i.fix ? h("p", null, h("b", null, "Fix: "), i.fix) : null))) : null,
      A.questions?.length ? h("section", { class: "rt-card" }, h("h3", null, "Questions you should be ready for"), h("ul", { class: "rt-ul q" }, A.questions.map((x) => h("li", null, icon("help"), x)))) : null);
  };
  const report = (r, text) => {
    const A = r.ai, L = r.local;
    return [`# Critique: ${LENSES[r.lens].label}`, "", A ? `**Overall ${A.overall ?? "–"}/100.** ${A.verdict}` : "", "", A?.fixFirst?.length ? "## Fix first\n" + A.fixFirst.map((x, i) => `${i + 1}. ${x}`).join("\n") : "", A?.issues?.length ? "\n## Issues\n" + A.issues.map((i) => `- **${i.severity}**: “${i.quote}” ${i.problem} _Fix:_ ${i.fix}`).join("\n") : "", A?.questions?.length ? "\n## Questions\n" + A.questions.map((x) => `- ${x}`).join("\n") : "", "\n## Reading checks", ...L.flags.map((f) => `- ${f.text}`)].filter((x) => x !== "").join("\n");
  };
  const show = (r, text) => {
    last = r;
    const bar = h("div", { class: "rt-actions" }, h("button", { class: "btn soft small", type: "button", onclick: () => copy(report(r, text)) }, icon("copy"), "Copy report"), h("button", { class: "btn soft small", type: "button", onclick: () => saveNote(`Critique: ${LENSES[r.lens].label}`, report(r, text)).catch((e) => toast(e.message)) }, icon("folder"), "Save to a project"), exportBar({ title: `Critique: ${LENSES[r.lens].label}`, text: report(r, text), compact: true }));
    out.replaceChildren(h("div", { class: "stack" }, r.ai ? aiView(r.ai) : h("p", { class: "notice small" }, "This is the quick check: measurements only. Run “Critique with Simrah” for the examiner's judgement."), localView(r.local, text, r.ai?.issues || []), bar));
    out.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const run = async (offline) => {
    if (input.words() < 60) return toast("Paste at least 60 words to critique.");
    const text = input.get(), btn = offline ? go2 : go1;
    go1.disabled = go2.disabled = true; out.replaceChildren(working(offline ? "Checking…" : "Simrah is reading it as your " + LENSES[lens].label.toLowerCase() + "…"));
    try {
      if (offline) show({ words: countWords(text), lens, section, local: analyseWriting(text), ai: null }, text);
      else { const r = await api.post("/api/research/tools/critique", { text, lens, section, ...input.payload() }); show(r, text); }
    } catch (e) {
      // Out of allowance or no AI: the offline check still runs.
      out.replaceChildren(h("p", { class: "rs-ai-err" }, e.message), h("button", { class: "btn soft", type: "button", onclick: () => run(true) }, icon("check"), "Run the quick check instead"));
    } finally { go1.disabled = go2.disabled = false; }
  };
  go1.addEventListener("click", () => run(false)); go2.addEventListener("click", () => run(true));
}

/* ================================================================ Natural voice (humanizer) */

export async function researchHumanize({ main, setTitle, query }) {
  const wrap = frame(main, setTitle, "Natural voice", "Make your draft read like you wrote it: no stock phrases, a human rhythm, your citations and numbers untouched. See the AI-pattern meter before and after.", "user", "rt-human");
  let strength = "standard";
  const meterBox = h("section", { class: "rt-card rt-live" });
  const draw = () => {
    const t = input.get();
    if (countWords(t) < 25) { meterBox.replaceChildren(h("p", { class: "small muted" }, "Paste at least 25 words and the meter shows how AI-patterned it reads.")); return; }
    meterBox.replaceChildren(patternView(aiPatterns(t), "Your text now", t));
  };
  let timer; const input = inputCard({ min: 25, placeholder: "Paste the paragraph or section to polish. Citations like [S1] or (Bello, 2020) are kept exactly.", onInput: () => { clearTimeout(timer); timer = setTimeout(draw, 350); }, query });
  const seg = h("div", { class: "rx-switch", role: "tablist" }, [["light", "Light"], ["standard", "Standard"], ["strong", "Strong"]].map(([k, l]) => h("button", { type: "button", role: "tab", "aria-selected": String(k === strength), class: k === strength ? "on" : "", onclick: (e) => { strength = k; for (const b of seg.children) { b.classList.toggle("on", b === e.currentTarget); b.setAttribute("aria-selected", String(b === e.currentTarget)); } } }, l)));
  const toneSel = h("select", { class: "input", "aria-label": "Tone" }, h("option", { value: "formal" }, "Formal academic"), h("option", { value: "plain" }, "Plain and clear"), h("option", { value: "confident" }, "Confident and direct"));
  const dialect = h("select", { class: "input", "aria-label": "Spelling" }, h("option", { value: "british" }, "British spelling"), h("option", { value: "american" }, "American spelling"));
  const voice = h("textarea", { class: "input", rows: 4, maxlength: 3000, placeholder: "Optional: paste a few paragraphs you wrote yourself. Simrah matches your sentence length and word choice.", "aria-label": "A sample of your own writing" });
  const keep = h("input", { class: "input", maxlength: 400, placeholder: "Optional: words or phrases to keep exactly, separated by commas", "aria-label": "Keep exactly" });
  const out = h("div", { class: "rt-out" });
  const go1 = h("button", { class: "btn big", type: "button" }, icon("wand"), "Make it sound natural");
  const go2 = h("button", { class: "btn soft", type: "button" }, icon("check"), "Careful offline rewrite");
  wrap.append(input.el, meterBox, h("section", { class: "rt-card rt-opts" }, h("label", { class: "field" }, h("span", null, "How much to change"), seg), h("div", { class: "rt-two" }, h("label", { class: "field" }, h("span", null, "Tone"), toneSel), h("label", { class: "field" }, h("span", null, "Spelling"), dialect)), h("details", { class: "rt-more" }, h("summary", null, "Match my own voice (optional)"), uploadInto(h, icon, toast, voice, { label: "Upload something I wrote", multiple: false, max: 3000 }), voice, keep)),
    h("div", { class: "rt-actions" }, go1, go2), h("p", { class: "small muted rt-integrity" }, icon("shield"), "Use this on your own drafts to improve how they read. Follow your institution's rules on AI use and declare it where required: Simrah adds an AI-use declaration to your export."), out);
  draw();

  function patternView(p, title, text) {
    const phrases = p.phrases;
    const ranges = phrases.map((x) => ({ start: x.start, end: x.end, cls: "claim", title: x.suggest ? `Try: ${x.suggest}` : "Cut this" }));
    return h("div", { class: "stack" }, h("div", { class: "rt-pattern" }, h("div", { class: `rt-big ${p.score < 25 ? "good" : p.score < 50 ? "mid" : "bad"}` }, h("b", null, String(p.score)), h("small", null, "AI-pattern")), h("div", null, h("small", { class: "muted" }, title), h("b", { class: "rt-plabel" }, p.label), h("p", { class: "small muted" }, "A guide to writing patterns, not proof of who wrote it. Detectors disagree with each other and with people."))),
      h("div", { class: "rt-signals" }, p.signals.filter((s) => s.note).map((s) => h("div", { class: "rt-signal" }, h("div", { class: "rt-score-top" }, h("span", null, s.label), h("small", null, `${s.value} ${s.unit}`)), meterBar(Math.round((s.weight / ({ phrases: 38, rhythm: 24, openers: 16, lists: 10, sameness: 8, paragraphs: 4 }[s.key] || 10)) * 100), "risk"), h("small", null, s.note)))),
      phrases.length ? h("details", { class: "rt-more" }, h("summary", null, `${phrases.length} stock phrase${phrases.length === 1 ? "" : "s"} found`), annotate(text, ranges)) : null);
  }
  const compare = (r, original) => {
    const lost = r.kept?.lost || {};
    const issues = [...(lost.citations || []).map((c) => `citation ${c}`), ...(lost.numbers || []).map((c) => `number ${c}`), ...(lost.quotes || []).map((c) => `quotation ${clip(c, 40)}`)];
    return h("div", { class: "stack" },
      h("section", { class: "rt-ba" }, h("div", null, h("small", null, "Before"), h("b", { class: r.before.score < 25 ? "good" : r.before.score < 50 ? "mid" : "bad" }, String(r.before.score)), h("small", null, r.before.label)), h("span", { class: "rt-arrow" }, icon("next")), h("div", null, h("small", null, "After"), h("b", { class: r.after.score < 25 ? "good" : r.after.score < 50 ? "mid" : "bad" }, String(r.after.score)), h("small", null, r.after.label))),
      r.note ? h("p", { class: "notice small" }, r.note) : null,
      issues.length ? h("p", { class: "notice error small" }, `Check these against your original: ${issues.slice(0, 6).join(", ")}${issues.length > 6 ? "…" : ""}.`) : h("p", { class: "small good-text" }, icon("check"), ` Every citation (${r.kept.total.citations}), number (${r.kept.total.numbers}) and quotation (${r.kept.total.quotes}) is still there.`),
      h("section", { class: "rt-card" }, h("div", { class: "rt-bar" }, h("b", null, r.engine === "ai" ? "Rewritten by Simrah" : "Careful offline rewrite"), h("span", { class: "grow" }), h("small", { class: "muted" }, `${r.words.before} → ${r.words.after} words`)), h("div", { class: "rt-result" }, r.text)),
      h("div", { class: "rt-actions" }, h("button", { class: "btn small", type: "button", onclick: () => copy(r.text) }, icon("copy"), "Copy"), h("button", { class: "btn soft small", type: "button", onclick: () => { input.set(r.text); draw(); window.scrollTo({ top: 0, behavior: "smooth" }); } }, icon("refresh"), "Use as my text"), h("button", { class: "btn soft small", type: "button", onclick: () => saveNote("Natural voice rewrite", r.text).catch((e) => toast(e.message)) }, icon("folder"), "Save to a project"), exportBar({ title: "Natural voice rewrite", text: r.text, compact: true })));
  };
  const run = async (offline) => {
    if (input.words() < 25) return toast("Paste at least 25 words.");
    const text = input.get();
    go1.disabled = go2.disabled = true; out.replaceChildren(working(offline ? "Rewriting…" : "Simrah is rewriting it in a natural voice…"));
    try {
      if (offline) {
        const l = humanizeLocal(text, { strength });
        out.replaceChildren(compare({ text: l.text, engine: "offline", before: aiPatterns(text), after: aiPatterns(l.text), kept: preservation(text, l.text), words: { before: countWords(text), after: countWords(l.text) } }, text));
      } else {
        const r = await api.post("/api/research/tools/humanize", { text, strength, tone: toneSel.value, dialect: dialect.value, voice: voice.value, keep: keep.value, ...input.payload() });
        out.replaceChildren(compare(r, text));
      }
      out.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) { out.replaceChildren(h("p", { class: "rs-ai-err" }, e.message), h("button", { class: "btn soft", type: "button", onclick: () => run(true) }, icon("check"), "Use the careful offline rewrite")); }
    finally { go1.disabled = go2.disabled = false; }
  };
  go1.addEventListener("click", () => run(false)); go2.addEventListener("click", () => run(true));
}

/* ================================================================ Plagiarism */

export async function researchPlagiarism({ main, setTitle, query }) {
  const wrap = frame(main, setTitle, "Plagiarism check", "Find passages that match your library, your other projects, text you paste and open scholarly papers. See what is copied, what is a close paraphrase and what is properly cited.", "shield", "rt-plag");
  const input = inputCard({ min: 30, placeholder: "Paste the text to check, or load one of your sections.", query });
  const opt = (label, note, on = true) => { const c = h("input", { type: "checkbox", checked: on }); return { c, el: h("label", { class: "rs-check rt-opt" }, c, h("span", null, h("b", null, label), h("small", null, note))) }; };
  const oLib = opt("My project library", "Papers and sources you saved, with their full text or abstract."), oMine = opt("My other projects", "Catches reusing your own earlier writing."), oSch = opt("Scholarly papers", "Searches open papers (OpenAlex) for your most distinctive sentences."), oWeb = opt("Web leads (AI search)", "Simrah searches the web for exact passages. Leads to verify, never proof.", false);
  let projects = []; const projSel = h("select", { class: "input", "aria-label": "Project whose library to compare with" }, h("option", { value: "" }, "No project library"));
  api.get("/api/research/projects").then((r) => { projects = r.projects || []; const want = query?.get("p"); for (const p of projects) projSel.append(h("option", { value: p.id }, clip(p.title, 56))); projSel.value = projects.some((p) => p.id === want) ? want : projects[0]?.id || ""; }).catch(() => {});
  const pasted = []; const pasteBox = h("div", { class: "stack" });
  const addPaste = (name = "", text = "") => { const label = h("input", { class: "input", maxlength: 120, placeholder: "Name of this text (for example: Ibrahim 2021, page 4)" }); const ta = h("textarea", { class: "input", rows: text ? 3 : 4, placeholder: "Paste text to compare against, or upload a file." }); label.value = name; ta.value = text; const rec = { label, ta }; pasted.push(rec); const row = h("div", { class: "rt-pasted" }, label, ta, h("button", { class: "btn ghost small", type: "button", onclick: () => { pasted.splice(pasted.indexOf(rec), 1); row.remove(); } }, icon("trash"), "Remove")); pasteBox.append(row); };
  // v2.33 upload the papers or drafts to compare against (up to six, Word, PDF or text); each becomes a named source.
  const srcPick = h("input", { type: "file", accept: TEXT_ACCEPT, multiple: true, hidden: true });
  const srcBtn = h("button", { class: "btn soft small", type: "button", onclick: () => srcPick.click() }, icon("upload"), "Upload files to compare with");
  srcPick.addEventListener("change", async () => {
    const files = [...srcPick.files].slice(0, 6); srcPick.value = ""; if (!files.length) return;
    srcBtn.disabled = true; const was = srcBtn.lastChild.textContent; let added = 0;
    try {
      for (const [i, f] of files.entries()) {
        srcBtn.lastChild.textContent = `Reading ${i + 1} of ${files.length}…`;
        try {
          const r = await readFileText(f), t = r.text.trim().slice(0, 200_000);
          if (countWords(t) < 15) { toast(`${f.name}: too little text to compare.`); continue; }
          const blank = pasted.find((p) => !p.ta.value.trim() && !p.label.value.trim());
          if (blank) { blank.label.value = f.name.replace(/\.[a-z0-9]+$/i, ""); blank.ta.value = t; } else { if (pasted.length >= 6) { toast("Six texts is the most to compare with at once."); break; } addPaste(f.name.replace(/\.[a-z0-9]+$/i, ""), t); }
          added++;
        } catch (e) { toast(`${f.name}: ${e.message}`); }
      }
      if (added) { toast(`${added} file${added === 1 ? "" : "s"} added to compare with.`); pasteBox.closest("details")?.setAttribute("open", ""); }
    } finally { srcBtn.disabled = false; srcBtn.lastChild.textContent = was; }
  });
  const out = h("div", { class: "rt-out" });
  const go1 = h("button", { class: "btn big", type: "button" }, icon("search"), "Check for plagiarism");
  const go2 = h("button", { class: "btn soft", type: "button" }, icon("check"), "Check my own text only (offline)");
  wrap.append(input.el, h("section", { class: "rt-card rt-opts" }, h("b", null, "Compare with"), h("label", { class: "field" }, h("span", null, "Library of project"), projSel), oLib.el, oMine.el, oSch.el, oWeb.el,
    h("details", { class: "rt-more" }, h("summary", null, "Compare with files or text I add"), h("div", { class: "rt-bar" }, srcBtn, srcPick, h("button", { class: "btn ghost small", type: "button", onclick: () => addPaste() }, icon("plus"), "Paste a text")), pasteBox)),
    h("div", { class: "rt-actions" }, go1, go2), out);
  addPaste();

  const LEVEL = { copied: ["Copied", "bad"], close: ["Close paraphrase", "mid"], overlap: ["Overlap", "low"] };
  const view = (r, text) => {
    const R = r.ratios, v = r.verdict;
    const ranges = r.passages.map((p, i) => ({ start: p.start, end: p.end, cls: `${p.level}${p.cited ? " cited" : ""}`, title: `${LEVEL[p.level][0]}${p.cited ? " · cited" : " · no citation"} · ${r.sources[0] ? "" : ""}${(r.sources.find((s) => s.id === p.sourceId) || {}).label || ""}`, id: i }));
    const srcBox = h("div", { class: "stack" });
    const detail = h("div", { class: "rt-detail" }, h("small", { class: "muted" }, "Tap a highlighted passage to see where it matches."));
    const pick = (rng) => {
      const p = r.passages[rng.id], s = r.sources.find((x) => x.id === p.sourceId);
      detail.replaceChildren(h("article", { class: `rt-issue ${p.level === "copied" ? "high" : p.level === "close" ? "medium" : "low"}` }, h("span", { class: "rt-sev" }, `${LEVEL[p.level][0]} · ${p.cited ? (p.cited === "quote" ? "quoted" : "cited") : "no citation"}`), h("p", null, h("b", null, "Matches: "), s ? (s.url ? h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.label) : s.label) : "a source"), h("p", { class: "small muted" }, `${p.exact}% of the exact wording and ${p.sem}% of the key terms match${p.run ? `; the longest identical stretch is ${p.run} words` : ""}.`),
        h("p", { class: "small" }, p.cited ? "Make sure the citation is complete and, for a quotation, that it has quotation marks and a page number." : p.level === "copied" ? "Put this in your own words, or quote it exactly and cite it." : "Rewrite the structure as well as the words, and cite the source.")));
      detail.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    const reps = r.repeats?.map((x) => ({ start: x.start, end: x.end, cls: "overlap self", title: "Repeated in this text" })) || [];
    const all = [...ranges, ...reps.filter((x) => !ranges.some((y) => x.start < y.end && x.end > y.start))];
    srcBox.replaceChildren(...(r.sources.length ? r.sources.map((s) => h("div", { class: "rt-src" }, h("div", { class: "rt-score-top" }, h("span", null, s.url ? h("a", { href: s.url, target: "_blank", rel: "noopener" }, clip(s.label, 90)) : clip(s.label, 90), h("small", { class: "rt-kind" }, { library: "your library", mine: "your project", scholarly: "scholarly", pasted: "pasted" }[s.kind] || s.kind)), h("b", null, `${s.percent}%`)), meterBar(Math.min(100, s.percent * 3), "risk"), h("small", null, `${s.passages} passage${s.passages === 1 ? "" : "s"}${s.copied ? ` · ${s.copied} copied` : ""}${s.close ? ` · ${s.close} close` : ""}`))) : [h("p", { class: "small muted" }, "No source matched.")]));
    const rep = `# Plagiarism check\n\nSimilarity ${R.overall}% · uncited ${R.uncited}% · copied ${R.copied}%\n\n${v.text}\n\n${v.advice.map((a) => `- ${a}`).join("\n")}\n\n## Sources\n${r.sources.map((s) => `- ${s.label}: ${s.percent}% (${s.passages} passages)`).join("\n") || "None"}\n\nChecked: ${r.checked.library} library sources, ${r.checked.mine} from your projects, ${r.checked.scholarly} scholarly abstracts, ${r.checked.pastedSources} pasted texts.`;
    return h("div", { class: "stack" },
      h("section", { class: `rt-verdict risk-${v.risk}` }, h("div", { class: `rt-big ${v.risk === "clear" || v.risk === "low" ? "good" : v.risk === "medium" ? "mid" : "bad"}` }, h("b", null, `${R.overall}%`), h("small", null, "similar")), h("div", null, h("b", { class: "rt-plabel" }, { clear: "Clear", low: "Low risk", medium: "Needs attention", high: "High risk" }[v.risk]), h("p", null, v.text))),
      h("div", { class: "rt-stats" }, stat("uncited match", `${R.uncited}%`, "Matching text with no citation or quotation marks"), stat("copied", `${R.copied}%`, "Almost word-for-word"), stat("passages", r.passages.length), stat("words checked", r.words.toLocaleString("en-NG"))),
      h("section", { class: "rt-card" }, h("h3", null, "What to do"), h("ul", { class: "rt-ul" }, v.advice.map((a) => h("li", null, icon("check"), a)))),
      h("h3", null, "Your text, marked"), h("p", { class: "small muted rt-legend" }, h("span", { class: "k copied" }, "Copied"), h("span", { class: "k close" }, "Close paraphrase"), h("span", { class: "k overlap" }, "Overlap"), h("span", { class: "k cited" }, "Dotted: cited or quoted")),
      annotate(text, all, (rng) => { if (rng.id != null) pick(rng); }), detail,
      h("h3", null, `Sources that matched · ${r.sources.length}`), srcBox,
      r.leads?.length ? h("section", { class: "rt-card" }, h("h3", null, "Web leads to verify"), h("p", { class: "small muted" }, "Found by an AI web search. Open each page and compare before you act."), r.leads.map((l) => h("p", null, h("a", { href: l.url, target: "_blank", rel: "noopener" }, clip(l.title || l.url, 80)), l.match ? h("small", { class: "muted" }, ` · “${clip(l.match, 100)}”`) : null))) : null,
      r.repeats?.length ? h("p", { class: "small muted" }, `${r.repeats.length} sentence${r.repeats.length === 1 ? " is" : "s are"} repeated inside this text (underlined in grey).`) : null,
      h("section", { class: "rt-card rt-limits" }, h("b", null, "What was checked"), h("p", { class: "small" }, `${r.checked.library} library sources · ${r.checked.mine} from your other projects · ${r.checked.scholarly} scholarly abstracts · ${r.checked.pastedSources} pasted texts${r.checked.web ? " · web leads" : ""}.`), ...(r.checked.notes || []).map((n) => h("p", { class: "small muted" }, n)), ...r.limits.map((n) => h("p", { class: "small muted" }, n))),
      h("div", { class: "rt-actions" }, h("button", { class: "btn small", type: "button", onclick: () => copy(rep) }, icon("copy"), "Copy report"), h("button", { class: "btn soft small", type: "button", onclick: () => saveNote("Plagiarism check", rep).catch((e) => toast(e.message)) }, icon("folder"), "Save to a project"), exportBar({ title: "Plagiarism check", text: rep, compact: true })));
  };
  const run = async (offline) => {
    if (input.words() < 30) return toast("Paste at least 30 words to check.");
    const text = input.get();
    go1.disabled = go2.disabled = true; out.replaceChildren(working(offline ? "Checking against your library…" : "Checking your library, your projects and open scholarly papers…"));
    try {
      const compare = pasted.map((p) => ({ label: p.label.value, text: p.ta.value })).filter((p) => countWords(p.text) >= 15);
      const r = await api.post("/api/research/tools/plagiarism", { text, library: oLib.c.checked, mine: oMine.c.checked, scholarly: offline ? false : oSch.c.checked, web: offline ? false : oWeb.c.checked, offline, compare, projectId: projSel.value || undefined, ...input.payload() });
      out.replaceChildren(view(r, text)); out.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) { out.replaceChildren(h("p", { class: "rs-ai-err" }, e.message)); }
    finally { go1.disabled = go2.disabled = false; }
  };
  go1.addEventListener("click", () => run(false)); go2.addEventListener("click", () => run(true));
}
