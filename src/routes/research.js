// v2.18 Academic Research: projects, library items, OpenAlex proxy and AI tasks.
import { extractToolCalls } from "../engine/agentCalls.js";
import { notifyAdmin, whoFacts } from "../notify/alerts.js";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { db, json, now, parse } from "../db.js";
import { HttpError, readJson } from "../http.js";
import { completeFull, completeJson, AiError } from "../engine/ai.js";
import { scrub } from "../engine/replyClean.js";
import { VISUALS } from "../chatVisuals.js";
import { webSearchEnabled } from "../config.js";
import { featureOn } from "../control.js";
import { agentFor } from "../agentSettings.js";
import { passSettings } from "../passes.js";
import { outOfResearch, researchSettings, researchCallsLeft, registerToolCatalogue, assertToolOn, toolOn, toolsOff } from "./researchAdmin.js";
import { requireResearchPlan, publicResearchPlans, researchAccess } from "../researchPlans.js";
import { paystackReady, startResearchCheckout, verifyResearchPayment } from "../paystack.js";
import { requestOrigin } from "../http.js";
import { registerResearchTools } from "./researchTools.js";
import { registerWriter } from "../researchWriter.js";
import { registerAnchors } from "../researchAnchors.js";
import { registerLayout } from "../researchLayout.js";
import { noteTarget, cleanNoteBody, mergeText, legacyNoteKey, splitSections, sectionTitle, sectionSlot, isPaperSlot, slotLabel as fileSlotLabel, slotOf as fileSlotOf, TASK_SLOT } from "../researchFiling.js";

// OpenAlex free API (no key needed; we identify ourselves politely).
const ALEX_BASE = "https://api.openalex.org";
const ALEX_HEADERS = { "User-Agent": "mailto:support@learnwithsimrah.com" };
// v2.22 the literature database is called through a small cache (searches repeat a lot: paging back, two tabs,
// Discover and Library) and retried once when it is busy (429) or failing (5xx), so a brief hiccup isn't an error.
const ALEX_CACHE = new Map();
const ALEX_TTL = 10 * 60_000, ALEX_MAX = 300;
async function alexJson(path) {
  const hit = ALEX_CACHE.get(path);
  if (hit && Date.now() - hit.at < ALEX_TTL) return { data: hit.data }; // v2.85 the same shape as a fresh answer (a repeated search used to come back empty)
  let res = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    res = await fetch(`${ALEX_BASE}${path}`, { headers: ALEX_HEADERS, signal: AbortSignal.timeout(12_000) }).catch(() => null);
    if (res && (res.ok || res.status === 404 || (res.status < 500 && res.status !== 429))) break;
    if (attempt === 0) await new Promise((r) => setTimeout(r, 700));
  }
  if (!res) return { error: 502 };
  if (!res.ok) return { error: res.status };
  let data;
  try { data = await res.json(); } catch { return { error: 502 }; }
  ALEX_CACHE.set(path, { at: Date.now(), data });
  if (ALEX_CACHE.size > ALEX_MAX) ALEX_CACHE.delete(ALEX_CACHE.keys().next().value);
  return { data };
}
/** A DOI from what someone typed or pasted ("doi:…", "https://doi.org/…", a bare 10.x/…), or "". */
export function cleanDoi(v) {
  const m = /(10\.\d{4,9}\/[^\s"'<>]+)/i.exec(String(v || "").trim());
  return m ? m[1].replace(/[.,;)\]]+$/, "") : "";
}
const normTitle = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();

/*
 * Citations are numbered by a source's place in the library ([S1], [S2]…). When a source is removed, every written
 * item is updated in the same transaction: citations of the removed source become [citation needed] and later
 * numbers move down by one, so [S4] still points at the same paper. Handles [S3], [S1, S3] and [S1; S3].
 */
export function renumberCitations(text, removed) {
  return String(text || "").replace(/\[(S\d+(?:\s*[,;]\s*S?\d+)*)\]/g, (_, inner) => {
    const kept = inner.split(/\s*[,;]\s*/).map((t) => Number(t.replace(/^S/, ""))).filter((n) => n && n !== removed).map((n) => `S${n > removed ? n - 1 : n}`);
    return kept.length ? `[${kept.join(", ")}]` : "[citation needed]";
  });
}
const BODY_MAX = 400_000; // characters in one item: a long chapter (about 60,000 words), never cut silently below that

function requireResearcher(user) {
  if (!researchSettings().on && user.role !== "admin") throw new HttpError(403, "Academic research is switched off for now.");
  if (user.role === "admin") return;
  const role = parse(user.profile || "{}", {})?.role;
  if (role !== "researcher") throw new HttpError(403, "This section is for academic researchers.");
  if (!featureOn("research", user)) throw new HttpError(403, "The academic research feature is not enabled for this account.");
}

const clip = (v, n) => String(v || "").trim().slice(0, n);
const PROJECT_STAGES = ["idea", "proposal", "literature", "data", "analysis", "writing", "revision", "done"];
const ITEM_KINDS = ["source", "note", "section", "plan", "analysis", "review", "draft", "finding"];
const ITEM_AUTHORS = ["learner", "simrah", "both"];
const MODES = ["guide", "coauthor", "full"];
const CITE_STYLES = ["APA7", "Harvard", "IEEE", "MLA", "Chicago", "Vancouver"];

// v2.22 a field left out of a change keeps its value (before, saving only the stage emptied the question, field and
// level). Meta is merged, not replaced, and kept small.
const keep = (b, k, n, existing) => (b[k] !== undefined ? clip(b[k], n) : String(existing[k] || ""));
const cleanProject = (b, existing = {}) => {
  let meta = parse(existing.meta || "{}", {});
  if (typeof b.meta === "object" && b.meta && !Array.isArray(b.meta)) meta = { ...meta, ...b.meta };
  if (!CITE_STYLES.includes(meta.citeStyle)) delete meta.citeStyle;
  let metaJson = JSON.stringify(meta);
  if (metaJson.length > 8000) throw new HttpError(413, "Project settings are too large.");
  return {
    title: clip(b.title, 200) || existing.title || "Untitled project",
    question: keep(b, "question", 3000, existing),
    field: keep(b, "field", 120, existing),
    level: keep(b, "level", 100, existing),
    mode: MODES.includes(b.mode) ? b.mode : existing.mode || "coauthor",
    stage: PROJECT_STAGES.includes(b.stage) ? b.stage : existing.stage || "idea",
    meta: metaJson,
  };
};

// --- Research AI system prompt ---
// v2.69 a whole project in another language: every chapter, heading, table and caption in it, sources kept as published
export const langRule = (lang) => (!lang || lang === "English" ? "" : `\n- Write everything you draft for this project (chapters, headings, tables, captions, questionnaires, summaries) in ${lang}${lang === "Arabic" ? " (Modern Standard Arabic, formal academic register: use standard academic terms such as الفصل الأول، المقدمة، مشكلة الدراسة، أسئلة الدراسة، منهجية البحث، الإطار النظري، الدراسات السابقة، النتائج، الخاتمة، المراجع; Arabic-Indic or Western digits consistently)" : ""}. Talk to the learner in ${lang} too unless they write in another language. Keep references exactly as published (do not translate titles of English sources), keep statistics notation (p, t, F, χ², β) and code as they are.`);
const RESEARCH_SYSTEM = (profile) => {
  const p = parse(profile || "{}", {});
  return `You are Simrah Research, an advanced academic research partner. \
You work at the level of a senior PhD supervisor and expert research collaborator. \
Your job is not just to answer questions — you contribute intellectually, spot gaps, suggest methods, \
draft and refine text, analyse data, evaluate arguments, and when asked, carry out the entire research task \
independently while keeping the learner informed at every checkpoint.

Researcher profile:
- Level: ${p.researchLevel || "not specified"}
- Field: ${p.researchField || "not specified"}
- Research mode: ${p.researchMode || "coauthor"} (guide = advise only; coauthor = work together; full = do the work end-to-end with checkpoints)
- Citation style: ${p.researchStyle || "APA7"}
- Writing language: ${p.researchLanguage || "English"}

Standards:
- Never fabricate citations, statistics, quotes or findings. If you cannot verify a claim, say so explicitly.
- For literature synthesis, present what the sources actually say, with the tension between them.
- Results chapters must be based on real data the learner has uploaded, or clearly flagged as a structural shell waiting for data.
- Do not tag sentences as AI-written inside the text; the app tracks who wrote what.
- Format: clean Markdown only (## headings, - bullet lists, **bold**, tables with | when truly tabular). No horizontal rules (---), no emojis, no decorative symbols, no headings such as "Output" or "Pipeline", and no commentary about your own process inside the writing itself.
- Always cite sources in the learner's chosen style.${langRule(p.researchLanguage)}`;
};

// --- AI task dispatcher ---
const TASKS = {
  topics: { label: "Generate research topics", maxTokens: 1200 },
  question: { label: "Refine research question", maxTokens: 1000 },
  plan: { label: "Build research plan", maxTokens: 2500 },
  strategy: { label: "Research strategy", maxTokens: 2000 },
  deepsearch: { label: "Deep literature search", maxTokens: 3000, web: true },
  evidence: { label: "Evaluate evidence", maxTokens: 2500 },
  explain: { label: "Explain a concept or paper", maxTokens: 2000 },
  claimcheck: { label: "Check a claim", maxTokens: 1500, web: true },
  matrix: { label: "Evidence matrix", maxTokens: 3000 },
  review: { label: "Literature review section", maxTokens: 4000 },
  method: { label: "Methodology section", maxTokens: 3500 },
  instrument: { label: "Research instrument", maxTokens: 3000 },
  analysis: { label: "Data analysis guidance", maxTokens: 3000 },
  draft: { label: "Draft a chapter section", maxTokens: 4000 },
  rewrite: { label: "Rewrite and polish text", maxTokens: 6000 },
  critique: { label: "Critique submitted text", maxTokens: 2500 },
  abstract: { label: "Write abstract", maxTokens: 1200 },
  defence: { label: "Viva / defence preparation", maxTokens: 2500 },
  journal: { label: "Suggest target journals", maxTokens: 1500, web: true },
  chat: { label: "Chat over your library", maxTokens: 2000 },
  autopilot: { label: "Autopilot: full pipeline", maxTokens: 4000 },
  declaration: { label: "AI-use declaration", maxTokens: 1500 },
  fromthesis: { label: "Turn my thesis into journal articles", maxTokens: 6000 },
  guideline: { label: "Reporting-guideline checklist", maxTokens: 2500 },
  vet: { label: "Check a journal is genuine", maxTokens: 2200, web: true },
  submitcheck: { label: "Submission readiness check", maxTokens: 2500 },
  converse: { label: "Chat with Simrah", maxTokens: 2200 },
  continue: { label: "Continue writing", maxTokens: 1800 },
  shorten: { label: "Shorten text", maxTokens: 1500 },
  expand: { label: "Expand text", maxTokens: 4000 },
  cite: { label: "Find places needing citations", maxTokens: 1800 },
  humanize: { label: "Natural voice", maxTokens: 6000 },
  outline: { label: "Outline", maxTokens: 3000 },
  cover: { label: "Cover letter", maxTokens: 1200 },
  response: { label: "Reviewer response", maxTokens: 5000 },
  keywords: { label: "Titles, keywords and highlights", maxTokens: 1200 },
  proofread: { label: "Proofread", maxTokens: 6000 },
  // v2.30 the rest of the journey, from first idea to defence and publication.
  objectives: { label: "Aim, objectives and hypotheses", maxTokens: 1800 },
  framework: { label: "Theoretical and conceptual framework", maxTokens: 3000 },
  proposal: { label: "Full research proposal", maxTokens: 7000 },
  sampling: { label: "Population, sampling and sample size", maxTokens: 2200 },
  ethics: { label: "Ethics application and consent form", maxTokens: 3000 },
  dmp: { label: "Data management plan", maxTokens: 2200 },
  results: { label: "Results chapter", maxTokens: 5000 },
  discussion: { label: "Discussion chapter", maxTokens: 5000 },
  conclusion: { label: "Conclusion and recommendations", maxTokens: 3000 },
  limitations: { label: "Limitations and future research", maxTokens: 1800 },
  timeline: { label: "Work plan and timeline", maxTokens: 2200 },
  budget: { label: "Research budget", maxTokens: 2000 },
  slides: { label: "Presentation slides", maxTokens: 3500 },
  poster: { label: "Conference poster", maxTokens: 2200 },
  refcheck: { label: "Check my reference list", maxTokens: 4000 },
  summarise: { label: "Summarise a paper", maxTokens: 2200 },
  paraphrase: { label: "Paraphrase with citation", maxTokens: 2500 },
  grant: { label: "Grant or funding proposal", maxTokens: 5000, web: "optional" },
  askpaper: { label: "Ask your library", maxTokens: 2600 },
  enhance: { label: "Build my research from the gaps", maxTokens: 5000 },
};

// v2.69 every tool the administrator can switch off, with its label
export const EXTRA_TOOLS = [["thesis", "Write my whole thesis (with experiments)", "Whole work"], ["gaps", "Gap Finder (review papers, find the gap)", "Read"], ["critique", "Critique like an examiner", "Check"], ["humanize", "Natural voice rewrite", "Check"], ["plagiarism", "Similarity check", "Check"], ["quick", "Quick tasks in the research chat", "Chat"]];
const HIDDEN_TASKS = new Set(["converse", "chat", "askpaper"]);
registerToolCatalogue(() => [...EXTRA_TOOLS.map(([id, label, group]) => ({ id, label, group })), ...Object.entries(TASKS).filter(([k]) => !HIDDEN_TASKS.has(k)).map(([id, t]) => ({ id, label: t.label, group: "AI tools" }))]);
function buildPrompt0(task, project, body) {
  const KINDS = { research: "a thesis or dissertation", journal: "a journal article for peer review", publication: "a publication (book chapter, conference paper, report or policy brief)" };
  const kind = project.meta?.kind || "research";
  const proj = `Project: "${project.title}"\nWhat is being written: ${KINDS[kind] || KINDS.research}${project.meta?.venue ? `\nTarget outlet: ${clip(project.meta.venue, 160)}` : ""}\nResearch question: ${project.question || "(not set)"}\nField: ${project.field || "(not set)"}\nStage: ${project.stage}`;
  const ctx = body.context ? `\n\nContext / notes from researcher:\n${clip(body.context, 8000)}` : "";
  const sel = body.selectedText ? `\n\nSelected text:\n${clip(body.selectedText, 24000)}` : "";
  const txt = clip(body.text || body.selectedText || "", 24000);
  const level = project.level || "postgraduate";
  const style = project.meta?.citeStyle || "APA7";

  if (task === "topics") return `${proj}\n\nSuggest 8 original, specific, and researchable research topics in this field. For each give: title, why it matters now, the gap it addresses, and the most suitable method. Format as a numbered list.${ctx}`;
  // v2.30 a rough idea, a paragraph or a draft question, refined into one sharp question the researcher can adopt.
  if (task === "question") return `${proj}\n\nThe researcher's idea or draft question is below. It may be rough, long, or several questions at once. Refine and fine-tune it for a ${level} study:\n## What you are really asking\n(one plain sentence)\n## How the current version holds up\n(specificity, feasibility at this level and with likely resources, originality, ethical sensitivity, contribution; be honest and specific)\n## Three refined versions\n(each one clear, answerable question, with a line on why, and the design it suits)\n## Recommended question\n(the best one, then: 2 to 4 sub-questions or specific objectives, hypotheses if the study is quantitative, the key concepts or variables, and the scope: population, setting, time)\n\nEnd with exactly one last line: FINAL QUESTION: <the recommended question, on one line>${ctx}${sel}`;
  if (task === "objectives") return `${proj}\n\nWrite the study's aim, 3 to 5 SMART specific objectives, matching research questions (one per objective), and null and alternative hypotheses where the design is quantitative. Show in a table how each objective maps to its question, data source and analysis.${ctx}`;
  if (task === "framework") return `${proj}\n\nPropose the theoretical framework (one to three established theories that fit, with originators and year, and why each fits) and build a conceptual framework: the constructs, how they relate (as a list of arrows, e.g. "A → B (H1)"), moderators or mediators, and how the framework guides data collection and analysis. Cite only library sources as [S#]; name a theory's originator only if you are sure.${ctx}`;
  if (task === "proposal") return `${proj}\n\nWrite a complete research proposal for a ${level} study, ready for supervisor review: title; background; problem statement; aim, objectives and questions (hypotheses if quantitative); significance; scope and delimitation; operational definitions; brief literature review with the gap (cite library sources as [S#]); theoretical framework; methodology (design, population, sampling and size, instruments, validity and reliability, data collection, analysis, ethics); work plan; budget outline; expected outcomes. Use ${style}.${ctx}`;
  if (task === "sampling") return `${proj}\n\nDefine the target and accessible population, the sampling frame, the best sampling technique (and why, versus alternatives), and calculate the sample size step by step with the right formula for this design (e.g. Cochran, Yamane, Krejcie and Morgan, G*Power for tests, or saturation guidance for qualitative work). State every assumption (confidence, margin of error, effect size, power, expected response rate) and add an allowance for non-response.${ctx}`;
  if (task === "ethics") return `${proj}\n\nPrepare: (1) an ethics application summary (aims, participants, recruitment, risks and how they are reduced, benefits, confidentiality, data storage and retention, vulnerable groups, conflicts of interest); (2) a plain-language participant information sheet; (3) an informed consent form with tick boxes; (4) a short debrief statement. Keep the language suitable for participants in this setting.${ctx}`;
  if (task === "dmp") return `${proj}\n\nWrite a data management plan: data types and formats, collection and naming, storage and backup, security and anonymisation, access and sharing, retention and disposal, roles, and compliance with the Nigeria Data Protection Act 2023 and the institution's rules where relevant.${ctx}`;
  if (task === "results") return `${proj}\n\nWrite the results chapter from ONLY the findings and data below. Present them objectively in the order of the objectives, with tables where useful (APA-style table titles), the right statistics reported in full (e.g. t(48) = 2.31, p = .025, d = 0.65), and no interpretation beyond what the numbers show. Where a needed result is missing, write [result needed: …] instead of inventing it.\n\nFindings and data:\n${clip(body.data || txt, 24000) || "(none provided: build a structured shell with placeholders)"}${ctx}`;
  if (task === "discussion") return `${proj}\n\nWrite the discussion chapter: restate the key findings, interpret each against the literature (agreeing and disagreeing studies from the library as [S#]), explain unexpected results, state the theoretical, practical and policy implications, and lead into limitations. Do not introduce new results.\n\nThe findings:\n${clip(body.data || txt, 24000) || "(use the written sections and findings in this project)"}${ctx}`;
  if (task === "conclusion") return `${proj}\n\nWrite the summary, conclusion and recommendations: a short summary of the study, a conclusion for each objective, the contribution to knowledge, specific actionable recommendations (to whom, what), and suggestions for further research.${ctx}${txt ? `\n\nThe researcher's findings or text:\n${txt}` : ""}`;
  if (task === "limitations") return `${proj}\n\nWrite an honest limitations section (design, sample, measures, analysis, generalisability), how each was reduced, how it affects interpretation, and specific directions for future research that would close each gap.${ctx}`;
  if (task === "timeline") return `${proj}\n\nBuild a realistic work plan from now to completion${body.deadline ? ` (deadline: ${clip(body.deadline, 40)})` : ""}: phases, tasks, deliverables and milestones, as a week-by-week Gantt table (task | start week | end week | deliverable), with buffer time and supervisor checkpoints.${ctx}`;
  if (task === "budget") return `${proj}\n\nPrepare a research budget in Nigerian Naira (or ${clip(body.currency || "NGN", 10)}): personnel and assistants, travel, data collection, materials and printing, software and data, ethics fees, dissemination, contingency (about 10%). Give a table with item, unit cost, quantity, total and justification, and a total. Mark every figure as an estimate to confirm locally.${ctx}`;
  if (task === "slides") return `${proj}\n\nCreate a ${clip(body.length || "12-slide", 20)} presentation for ${clip(body.audience || "a proposal or final defence", 80)}: for each slide give the title, 3 to 5 short bullet points, a suggested visual, and speaker notes. Follow the order of the research and end with likely questions.${ctx}`;
  if (task === "poster") return `${proj}\n\nWrite the content of an academic conference poster: title, authors placeholder, introduction, objectives, methods, key results (as short bullets and one suggested chart), conclusion, references (library only, as [S#]), and a layout suggestion in three columns. Keep it under 800 words.${ctx}`;
  if (task === "refcheck") return `Check this reference list against ${style}. For each entry: say whether it is correct, show the corrected version, and flag missing parts (authors, year, title, journal, volume, issue, pages, DOI). Then list duplicates and in-text citation tips. Never invent a missing detail: write [check] instead.\n\nReference list:\n${txt}`;
  if (task === "summarise") return `Summarise this paper for a ${level} researcher in ${project.field || "this field"}: citation details, aim, design and sample, key findings with numbers, limitations, and how it relates to the project question "${project.question || "(not set)"}". Then 3 quotable points with where they come from.\n\nPaper:\n${txt}`;
  if (task === "paraphrase") return `Paraphrase the passage below in fresh academic wording and structure (not word swaps), keep its meaning, and attach the in-text citation in ${style}${body.source ? ` for: ${clip(body.source, 300)}` : " (use [S#] if it is from the library)"}. Give two versions: one close and one summarised. Then note any phrase that should stay as a direct quotation.\n\nPassage:\n${txt}`;
  if (task === "grant") return `${proj}\n\nWrite a grant or funding proposal${body.funder ? ` for ${clip(body.funder, 160)}` : ""}: title, summary, problem and need, aims, methods, outcomes and impact, beneficiaries, team, timeline, budget summary, monitoring and evaluation, sustainability, and risks. Also list 5 funders that fund this kind of work (search the web; give names and links only if you found them).${ctx}`;
  if (task === "plan") return `${proj}\n\nBuild a detailed research plan with: objectives, literature review strategy, methodology summary, data plan, timeline (weeks), resource needs, ethical considerations, and expected contribution.${ctx}`;
  if (task === "strategy") return `${proj}\n\nDesign the literature review strategy: search terms, databases to use, inclusion/exclusion criteria, and a PRISMA-style flow. Output as a structured plan.${ctx}`;
  if (task === "deepsearch") return `${proj}\n\nSearch the web comprehensively for recent literature on the research question. Summarise the state of knowledge, key debates, seminal works (with citation details), gaps, and conflicting findings. Be thorough and cite every source.${ctx}`;
  if (task === "evidence") return `${proj}\n\nEvaluate the following body of evidence. Identify: strength of each study, methodological weaknesses, consensus vs conflict, what is missing, and what can be concluded.\n\nEvidence:\n${clip(body.evidence || "", 3000)}`;
  if (task === "explain") return `Explain this for a ${project.level || "graduate"} researcher in ${project.field || "their field"}: ${clip(body.query || "", 500)}. Include key concepts, context, and practical implications for their research.${sel}`;
  if (task === "claimcheck") return `${proj}\n\nSearch for evidence on this claim: "${clip(body.claim || "", 400)}". Present what credible sources say for and against it, and give an evidence-based verdict.`;
  if (task === "matrix") return `${proj}\n\nBuild an evidence synthesis matrix from these sources. For each: author/year, design, sample, key findings, limitations, and relevance to the research question.\n\nSources:\n${clip(body.sources || "", 3000)}`;
  if (task === "review") return `${proj}\n\nWrite a ${clip(body.length || "2000-word", 20)} thematic literature review that: introduces the field, presents key debates thematically (not chronologically), synthesises evidence, identifies gaps, and concludes with how this study addresses the gap. Use ${project.meta?.citeStyle || "APA7"}.${ctx}`;
  if (task === "method") return `${proj}\n\nWrite the methodology section. Justify: research paradigm, design, approach, sampling, data collection, analysis strategy, validity/reliability, and ethics. Write in past tense as if the study is complete.${ctx}`;
  if (task === "instrument") return `${proj}\n\nDesign a research instrument (${clip(body.type || "questionnaire", 40)}). Include: items/questions, Likert scales where suitable, validity note, and administration guidance.${ctx}`;
  if (task === "analysis") return `${proj}\n\nGuide the data analysis. Recommend: appropriate statistical or qualitative methods, tools, sequence of steps, interpretation tips, and common pitfalls for this type of data.\n\nData description: ${clip(body.data || "", 1000)}`;
  if (task === "draft") return `${proj}\n\nDraft this section: ${clip(body.section || "", 200)}. Write at ${project.level || "postgraduate"} level, cite where needed (${project.meta?.citeStyle || "APA7"}), and mark AI-authored sentences with (Simrah:).${ctx}${sel}`;
  if (task === "rewrite") return `Rewrite and polish the following text to ${project.level || "postgraduate"} academic standard. Improve: clarity, flow, argument structure, and word choice. Preserve the author's meaning.\n\nText:\n${clip(body.text || sel, 24000)}`;
  if (task === "critique") return `Critique the following text for a ${project.level || "graduate"} thesis. Comment on: argument strength, evidence use, logical flow, clarity, and adherence to academic writing conventions. Be specific and constructive.\n\nText:\n${clip(body.text || sel, 24000)}`;
  if (task === "abstract") return `${proj}\n\nWrite a structured abstract (${clip(body.style || "250 words", 20)}): background, objectives, method, results (or expected results), and conclusion/implications. Cite no references.${ctx}`;
  if (task === "defence") return `${proj}\n\nHelp prepare for the viva/defence. Generate: 15 likely examiner questions with model answers, advice on common weaknesses examiners probe, and a 5-minute opening summary of the research.${ctx}`;
  if (task === "journal") return `${proj}\n\nSearch for and suggest the 5 most suitable journals for this research. For each: name, publisher, impact factor, scope, typical word count, open-access options, and submission tips. Rank by fit.`;
  if (task === "chat") return `You are answering questions strictly based on the learner's research library below. Do not add information not found in these sources. Cite every answer as [S#].\n\nQuestion: ${clip(body.query || "", 500)}`;
  if (task === "askpaper") return `Answer the researcher's question using ONLY the passages from their own library below. Cite every point as [S#], quote short key phrases in quotation marks where it helps, and say which paper says what when they differ. If the passages do not contain the answer, say so plainly, say what the papers do cover, and suggest what to search for. Do not use outside knowledge for facts about these papers.\n\nQuestion: ${clip(body.query || "", 2000)}\n\nPassages from the library:\n${body.__passages || "(no text found in the library)"}`;
  if (task === "enhance") return `${proj}\n\nThe researcher ran a gap analysis (below). Use it to build or strengthen the whole research. Give:\n## Revised title and research question\n## Aim and objectives\n## How the study closes the gap\n(name each gap and how this study addresses it, and how it improves on each reviewed paper)\n## Framework and method\n(design, population and sampling, instruments, analysis)\n## Changes to make in what is already written\n(section by section, specific; if nothing is written yet, the chapter outline to start with)\n## Contribution to knowledge\n\nGap analysis:\n${clip(body.context || "", 20000)}`;
  if (task === "autopilot") return `${proj}\n\nRun the full research pipeline as an expert co-author. Produce in order: (1) refined research question, (2) research plan, (3) literature review strategy, (4) synthesised literature (citing sources from web), (5) proposed methodology, (6) chapter 1 (Introduction) draft, (7) chapter 2 (Literature Review) draft, (8) chapter 3 (Methodology) draft. Mark each chapter section with (Simrah:). Note clearly where real data or further researcher input is needed.${ctx}`;
  if (task === "declaration") {
    const log = body.log || [];
    const lines = log.map((l) => `- ${l.at}: ${l.actor === "simrah" ? "Simrah" : "You"} ${l.action}${l.detail ? ` (${l.detail})` : ""}`).join("\n");
    return `${proj}\n\nGenerate a formal AI-use declaration for this research. Base it solely on this contribution log:\n${lines || "(no log provided)"}\n\nInclude: what AI tools were used, for which tasks, how the researcher verified or modified AI outputs, and a statement of the researcher's own contribution. Format for submission.`;
  }
  if (task === "continue") return `${proj}\n\nContinue writing from where this text stops, in the same voice, for about ${clip(body.words || "150", 6)} words. Do not repeat the text. \n\nText so far:\n${clip(body.text || sel, 24000)}`;
  if (task === "shorten") return `Shorten this text by about a third without losing meaning or citations.\n\nText:\n${clip(body.text || sel, 24000)}`;
  if (task === "expand") return `${proj}\n\nExpand this text with more depth, evidence and explanation, keeping the same argument. Use only sources from the library for citations.\n\nText:\n${clip(body.text || sel, 24000)}`;
  if (task === "cite") return `${proj}\n\nRead this text. List each claim that needs a citation and say which library source ([S#]) supports it, or say "no source in your library yet" and what to search for. Never invent a source.\n\nText:\n${clip(body.text || sel, 24000)}`;
  if (task === "humanize") return `${proj}\n\nRevise the text below so it reads like a careful human scholar wrote it, in the author's own voice${body.voice ? ` (${clip(body.voice, 120)})` : ""}. Vary sentence length and rhythm, replace stock phrases and filler transitions ("moreover", "it is important to note", "delve", "in today's fast-paced world", "plays a crucial role"), use concrete specifics instead of generalities, keep hedging only where the evidence calls for it, and cut repetition. Keep every claim, number, citation marker ([S#]) and the section structure exactly as they are. Do not add facts. Return only the revised text.\n\nText:\n${clip(body.text || sel, 24000)}`;
  if (task === "outline") return `${proj}\n\nBuild a section-by-section outline for ${KINDS[kind] || "this work"}${project.meta?.venue ? ` aimed at ${clip(project.meta.venue, 160)}` : ""}. For each section give the heading, the job it does, the key points to make, a word budget, and which library sources ([S#]) belong there. Use the structure normal for this kind of paper (for a journal article: title, abstract, keywords, introduction, literature, methods, results, discussion, conclusion, references).${ctx}`;
  // v2.77 publishing from a thesis, and the checks a journal article needs
  const ownText = () => { const secs = db.all("SELECT title, body FROM research_items WHERE project_id=? AND kind IN ('section','draft') ORDER BY position LIMIT 30", project.id).map((r) => `## ${r.title}\n${r.body}`).join("\n\n"); return clip(body.text || body.selectedText || secs || db.all("SELECT title, body FROM research_manuscript WHERE project_id=? AND grp<>'meta' AND body<>'' ORDER BY ord", project.id).map((r) => `## ${r.title}\n${r.body}`).join("\n\n"), 30000); };
  if (task === "fromthesis") return `${proj}\n\nTurn this thesis into journal articles. Target outlet: ${clip(body.venue || project.meta?.venue || "a good journal in the field (say which kind)", 160)}. Word limit: ${clip(body.limit, 20) || "about 6,000 words including references"}.\n\nFirst, say how many separate articles this thesis can honestly yield (one thesis usually gives two or three: for example the main empirical article, a literature or systematic review, and a methods or context paper) and give each a working title, its research question and which chapters feed it. Then write the FIRST (main) article in full in IMRaD form: a structured abstract, Introduction (gap and aim in the first page), Methods, Results, Discussion and Conclusion. Condense, do not copy: journals reject text lifted from a thesis. Keep every [S#] citation exactly; never add a source, number or finding that is not in the thesis text; say at the end what was cut and what must still be added (declarations, ethics statement, data availability).\n\nTHE THESIS:\n${ownText()}`;
  if (task === "guideline") return `${proj}\n\nChoose the reporting guideline this study should follow from its design (for example CONSORT for randomised trials, STROBE for observational studies, PRISMA 2020 for systematic reviews, COREQ or SRQR for qualitative work, STARD for diagnostic studies, CARE for case reports, SPIRIT for trial protocols, TRIPOD for prediction models, CHEERS for economic evaluations, SQUIRE for improvement studies, GRRAS for reliability studies, SAMPL for statistics; or the journal's own checklist). Study design given by the researcher: ${clip(body.design, 300) || "(work it out from the text)"}.\nName the guideline and why, then check the text below item by item in a table: Item | Met, Partly or Missing | Where in the text | What to add. Do not mark an item Met unless the text really shows it. End with the five most important gaps.\n\nTEXT:\n${ownText()}`;
  if (task === "vet") return `${proj}\n\nThe researcher is thinking of submitting to: ${clip(body.venue || project.meta?.venue, 200) || "(no journal named: explain how to vet any journal)"}.\nSearch the web and judge whether it is a genuine, safe place to publish. Report, with what you actually found and what you could not verify: publisher and ISSN; whether it is indexed in Scopus, Web of Science, DOAJ, PubMed, AJOL (African Journals Online) or Google Scholar only; peer-review model and typical review time; article processing charge and waivers (for example for authors in Nigeria and other low-income countries); signs of a predatory journal (unsolicited emails, vague scope, fake impact factors, very fast acceptance, hidden editors, no retraction policy; use the Think. Check. Submit. and Beall-style criteria); whether Nigerian universities and the NUC-style promotion rules are likely to count it (say plainly that each institution decides, and to confirm with the Directorate of Research or the department). End with a verdict: Likely genuine, Check carefully, or Avoid, and the three things to check yourself before paying anything. Never guess an impact factor.`;
  if (task === "submitcheck") return `${proj}\n\nCheck whether this manuscript is ready to submit to ${clip(body.venue || project.meta?.venue || "a typical journal in the field", 160)}. Check, using only what is in the text: structure (title, structured abstract of about 250 words, keywords, IMRaD), length against ${clip(body.limit, 20) || "the usual limit"}, citations (every claim sourced, references complete and consistent in ${project.meta?.citeStyle || "APA7"}), ethics approval statement, informed consent, funding statement, competing interests, data availability, author contributions (CRediT), ORCID iDs, AI-use disclosure, figures and tables numbered and referred to in the text, and a cover letter. Give a table Item | Ready, Needs work or Missing | What to do, then a readiness score out of 10 and the top five fixes in order.\n\nMANUSCRIPT:\n${ownText()}`;
  if (task === "cover") return `${proj}\n\nWrite a concise, confident submission cover letter to the editor of ${clip(body.venue || project.meta?.venue || "the target journal", 160)}: what the paper contributes, why it fits the outlet, confirmation of originality and no concurrent submission, and any declarations needed. About 250 words, no flattery.\n\nAbstract or summary of the paper:\n${clip(body.text || sel, 6000)}${ctx}`;
  if (task === "response") return `${proj}\n\nDraft a point-by-point response to reviewers. For each comment below: thank briefly, say exactly what was changed and where (leave [location] where the author must fill in), or give a respectful, evidence-based rebuttal. Never claim a change that the text does not show.\n\nReviewer comments:\n${clip(body.text || sel, 24000)}`;
  if (task === "keywords") return `${proj}\n\nFrom the text below produce: 3 alternative titles, 5-7 keywords, 3-4 bullet highlights (max 85 characters each), and a 40-word plain-language summary.\n\nText:\n${clip(body.text || sel, 12000)}`;
  if (task === "proofread") return `Proofread the text below for grammar, spelling, punctuation and consistency. Fix only errors; do not change style or meaning. Return only the corrected text, nothing else.\n\nText:\n${clip(body.text || sel, 24000)}`;
  return clip(body.prompt || "", 2000);
}

// v2.47 research answers get room to think and to write in full: about 1.75× the old lengths (at least 3,000 tokens),
// and high reasoning effort for everything except quick edits.
const QUICK = new Set(["shorten", "proofread", "keywords", "continue", "cover", "declaration", "abstract", "vet"]);
const deeper = (n) => Math.min(16000, Math.max(3000, Math.round((Number(n) || 2000) * 1.75)));
const effortFor = (task) => (QUICK.has(task) ? "medium" : "high");

// The library and what is already written, numbered so answers can cite [S1], [S2]… and the export can turn them into references.
function projectBrief(projectId) {
  const src = db.all("SELECT title, body, data FROM research_items WHERE project_id=? AND kind='source' ORDER BY position, created_at", projectId);
  const lib = src.map((r, i) => { const d = parse(r.data, {}); return `[S${i + 1}] ${r.title}${d.authors?.length ? " — " + d.authors.slice(0, 3).join(", ") : ""}${d.year ? ` (${d.year})` : ""}${d.doi ? ` doi:${d.doi}` : ""}\n${clip(d.abstract || r.body, 1000)}`; }).join("\n\n"); // v2.47 fuller abstracts
  const docs = db.all("SELECT title, body FROM research_items WHERE project_id=? AND kind IN ('section','draft') ORDER BY position, created_at DESC LIMIT 24", projectId).map((r) => `- ${r.title || "Untitled"} (${String(r.body || "").split(/\s+/).filter(Boolean).length} words)`).join("\n");
  return `${lib ? `\n\nLibrary (cite only these, as [S#]; never invent a reference):\n${lib.slice(0, 24000)}` : "\n\nThe library is empty: do not cite anything you cannot verify; say what to search for."}${docs ? `\n\nWhat the researcher has written so far:\n${docs}` : ""}`;
}

/*
 * v2.30 Ask your library: the passages of the researcher's own papers that best match a question, so Simrah answers
 * from the papers themselves (full text when uploaded), not from memory. Plain term scoring (term frequency weighted by
 * how rare the word is across passages), no embeddings needed. One paper, or a few, are read in order instead.
 */
const STOP = new Set("the a an and or of to in on for with by from is are was were be been being this that these those it its as at which what how why who whom does do did can could should would will may might about into than then there their they them we our you your i my me not no yes also more most such other any each all both between among within without over under using used use study studies paper papers research".split(" "));
const termsOf = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s-]/g, " ").split(/[\s-]+/).filter((w) => w.length > 2 && !STOP.has(w));
export function libraryPassages(projectId, query, { only = null, budget = 16000, per = 1100 } = {}) {
  const all = db.all("SELECT id,title,body,data FROM research_items WHERE project_id=? AND kind='source' ORDER BY position, created_at", projectId);
  const picked = all.map((r, i) => ({ ...r, n: i + 1, d: parse(r.data, {}) })).filter((r) => !only?.length || only.includes(r.id));
  if (!picked.length) return { text: "", used: [] };
  const textOf = (r) => String((r.body && r.body.length > 200 ? r.body : [r.d.abstract, r.body].filter(Boolean).join("\n")) || "").replace(/\r/g, "");
  // A few chosen papers: read in order, sharing the budget.
  if (only?.length && picked.length <= 3) {
    const each = Math.floor(budget / picked.length);
    const out = picked.map((r) => { const t = textOf(r); return `[S${r.n}] ${r.title}${r.d.year ? ` (${r.d.year})` : ""}\n${t.slice(0, each)}${t.length > each ? "\n[… the paper continues]" : ""}`; });
    return { text: out.join("\n\n"), used: picked.map((r) => r.n) };
  }
  const chunks = [];
  for (const r of picked) {
    const sentences = textOf(r).replace(/[ \t]+/g, " ").split(/(?<=[.!?])\s+|\n{2,}/);
    let buf = "", k = 0;
    for (const s of sentences) {
      if (buf && buf.length + s.length > per) { chunks.push({ r, k: k++, text: buf.trim() }); buf = ""; }
      buf += (buf ? " " : "") + s;
      while (buf.length > per * 1.6) { chunks.push({ r, k: k++, text: buf.slice(0, per).trim() }); buf = buf.slice(per); }
    }
    if (buf.trim()) chunks.push({ r, k: k++, text: buf.trim() });
  }
  const q = [...new Set(termsOf(query))];
  const df = new Map(q.map((t) => [t, 0]));
  const tfs = chunks.map((c) => { const m = new Map(); for (const w of termsOf(c.text)) if (df.has(w)) m.set(w, (m.get(w) || 0) + 1); for (const t of m.keys()) df.set(t, df.get(t) + 1); return m; });
  const N = chunks.length;
  chunks.forEach((c, i) => {
    const titleTerms = new Set(termsOf(c.r.title));
    c.score = q.reduce((s, t) => s + (tfs[i].get(t) ? (1 + Math.log(tfs[i].get(t))) * Math.log(1 + N / (df.get(t) || 1)) : 0) + (titleTerms.has(t) ? 0.4 : 0), 0) + (c.k === 0 ? 0.3 : 0);
  });
  const ranked = q.length ? [...chunks].sort((a, b) => b.score - a.score) : chunks.filter((c) => c.k === 0);
  const chosen = []; let size = 0;
  for (const c of ranked) { if (q.length && c.score <= 0.31 && chosen.length >= 4) break; if (size + c.text.length > budget) continue; chosen.push(c); size += c.text.length; }
  chosen.sort((a, b) => a.r.n - b.r.n || a.k - b.k);
  return { text: chosen.map((c) => `[S${c.r.n}] ${c.r.title} (passage ${c.k + 1})\n${c.text}`).join("\n\n"), used: [...new Set(chosen.map((c) => c.r.n))] };
}

function buildPrompt(task, project, body) {
  const out = buildPrompt0(task, project, body);
  const ins = clip(body.instruction, 1500);
  return out + (project.__brief || "") + (ins ? `\n\nThe researcher's own instructions (follow them closely):\n${ins}` : "");
}

/** v2.41.2 research chat ignores the daily allowances unless the administrator says otherwise. */
// v2.97 only for people on a pass (counted in tokens), an older plan or the trial; before, it had no limit for anyone.
const chatUnlimited = (user) => researchSettings().chatUnlimited !== false && researchAccess(user, { start: false }).full;
/** What the chat shows while each research tool runs. */
const TOOL_SAYS = { search_papers: "Searching the literature…", add_papers: "Adding papers to your library…", get_project: "Reading your project…", update_project: "Updating your project…", update_profile: "Updating your research profile…", read_section: "Reading your section…", write_section: "Writing in your project…", add_note: "Saving a note…", ask_library: "Reading your papers…", run_tool: "Running a research tool…", fill_source_details: "Completing your references…", offer_export: "Preparing downloads…", open_page: "Getting the page ready…", critique_text: "Critiquing your writing…", natural_voice: "Rewriting in a natural voice…", plagiarism_check: "Checking similarity…", review_paper: "Reviewing the paper for gaps…", find_gaps: "Comparing papers and finding the gap…", save_to_library: "Saving the paper to your library…" };
let chatImpl = null;
/** v2.41.2 Simrah Chat in the Research environment: the research agent with every research tool (src/routes/chat.js). */
export const researchChat = (opts) => { if (!chatImpl) throw new HttpError(503, "Research is starting. Try again in a moment."); return chatImpl(opts); };

export function registerResearch(router, { requireUser, assertCanAsk, assertBudget, noteAsk }) {
  /** Runs one of the research routes as the researcher, from inside the agent (same checks as the app). */
  const callRoute = async (user, method, path, body = {}) => {
    const m = router.match(method, path);
    if (!m || m.methodNotAllowed) throw new HttpError(404, "That research tool isn't available.");
    const req = Readable.from([Buffer.from(JSON.stringify(body))]); req.headers = { "content-type": "application/json" };
    return m.route.handler({ req, res: null, url: new URL(`http://simrah.local${path}`), params: m.params, user });
  };
  // --- v2.30 plans: the trial, the plan in force, checkout and the return from Paystack ---
  router.get("/api/research/access", (ctx) => { const user = requireUser(ctx); requireResearcher(user); return researchAccess(user); });
  router.get("/api/research/plans", (ctx) => { const user = requireUser(ctx); requireResearcher(user); return publicResearchPlans(user, { checkout: paystackReady() }); });
  router.post("/api/research/plans/checkout", async (ctx) => {
    const user = requireUser(ctx); requireResearcher(user);
    if (!passSettings().sellPlans) throw new HttpError(410, "Research plans are now AI passes. Choose one on the Plans page.", { upgrade: true, pass: "research" });
    const b = await readJson(ctx.req, 2_000);
    return startResearchCheckout(user, String(b.plan || ""), b.interval === "year" ? "year" : "month", requestOrigin(ctx.req));
  });
  router.post("/api/research/plans/verify", async (ctx) => {
    const user = requireUser(ctx); requireResearcher(user);
    const b = await readJson(ctx.req, 2_000);
    return verifyResearchPayment(user, String(b.reference || ""));
  });

  // --- Projects CRUD ---
  router.get("/api/research/projects", (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user);
    const rows = db.all("SELECT * FROM research_projects WHERE user_id=? ORDER BY updated_at DESC LIMIT 100", user.id);
    return { projects: rows.map((r) => ({ ...r, meta: parse(r.meta, {}) })) };
  });

  router.post("/api/research/projects", async (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user); requireResearchPlan(user);
    const b = await readJson(ctx.req, 4_000);
    const id = "rp_" + randomUUID();
    const at = now();
    const c = cleanProject(b);
    db.run("INSERT INTO research_projects (id,user_id,title,question,field,level,mode,stage,meta,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      id, user.id, c.title, c.question, c.field, c.level, c.mode, c.stage, c.meta, at, at);
    // v2.23 new research projects reach the administrators, in the background.
    notifyAdmin("workspace", { title: `New research project: ${String(c.title).slice(0, 90)}`, lines: [`${user.name || "A researcher"} started a project in the Academic Research environment.`], facts: [...whoFacts(user), ["Project", c.title], ["Field", c.field || ""], ["Level", c.level || ""], ["Question", String(c.question || "").slice(0, 240)]], href: "/admin/research" });
    return { id, ...c, meta: parse(c.meta, {}), created_at: at, updated_at: at };
  });

  // v2.18.3 one call for the research home: projects with counts, recent activity across projects, totals.
  router.get("/api/research/home", (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user);
    const rows = db.all(`SELECT p.*,
        (SELECT COUNT(*) FROM research_items i WHERE i.project_id=p.id AND i.kind='source') AS sources,
        (SELECT COUNT(*) FROM research_items i WHERE i.project_id=p.id AND i.kind IN ('section','draft')) AS sections,
        (SELECT COUNT(*) FROM research_items i WHERE i.project_id=p.id AND i.kind='note') AS notes,
        (SELECT COALESCE(SUM(LENGTH(i.body)),0) FROM research_items i WHERE i.project_id=p.id AND i.kind IN ('section','draft')) AS chars
      FROM research_projects p WHERE p.user_id=? ORDER BY p.updated_at DESC LIMIT 100`, user.id);
    const activity = db.all(`SELECT l.at,l.actor,l.action,l.detail,l.project_id,p.title FROM research_log l JOIN research_projects p ON p.id=l.project_id
      WHERE p.user_id=? ORDER BY l.at DESC LIMIT 12`, user.id);
    // v2.41.3 the real word count, the same way the project page counts (it was an estimate from characters, so the
    // home card and the project disagreed: 748 against 713).
    const wordsIn = (id) => db.all("SELECT body FROM research_items WHERE project_id=? AND kind IN ('section','draft')", id).reduce((n, r) => n + String(r.body || "").split(/\s+/).filter(Boolean).length, 0);
    return { projects: rows.map((r) => ({ ...r, meta: parse(r.meta, {}), words: wordsIn(r.id) })), activity };
  });

  router.get("/api/research/projects/:id", (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user);
    const row = db.get("SELECT * FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!row) throw new HttpError(404, "Project not found.");
    const items = db.all("SELECT * FROM research_items WHERE project_id=? ORDER BY position, created_at", ctx.params.id);
    const log = db.all("SELECT * FROM research_log WHERE project_id=? ORDER BY at DESC LIMIT 100", ctx.params.id);
    return { ...row, meta: parse(row.meta, {}), items: items.map((i) => ({ ...i, data: parse(i.data, {}) })), log };
  });

  router.patch("/api/research/projects/:id", async (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user);
    const row = db.get("SELECT * FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!row) throw new HttpError(404, "Project not found.");
    const b = await readJson(ctx.req, 20_000);
    const c = cleanProject(b, row);
    const at = now();
    db.run("UPDATE research_projects SET title=?,question=?,field=?,level=?,mode=?,stage=?,meta=?,updated_at=? WHERE id=?",
      c.title, c.question, c.field, c.level, c.mode, c.stage, c.meta, at, row.id);
    return { id: row.id, ...c, meta: parse(c.meta, {}), updated_at: at };
  });

  router.delete("/api/research/projects/:id", (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user);
    const row = db.get("SELECT id FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!row) throw new HttpError(404, "Project not found.");
    db.tx(() => {
      db.run("DELETE FROM research_items WHERE project_id=?", row.id);
      db.run("DELETE FROM research_log WHERE project_id=?", row.id);
      db.run("DELETE FROM research_manuscript WHERE project_id=?", row.id);
      db.run("DELETE FROM research_layout WHERE project_id=?", row.id);
      db.run("DELETE FROM research_projects WHERE id=?", row.id);
    });
    return { ok: true };
  });

  // --- Items CRUD ---
  router.post("/api/research/projects/:id/items", async (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user); requireResearchPlan(user);
    const row = db.get("SELECT id FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!row) throw new HttpError(404, "Project not found.");
    const b = await readJson(ctx.req, 1_600_000);
    const kind = ITEM_KINDS.includes(b.kind) ? b.kind : "note";
    const author = ITEM_AUTHORS.includes(b.author) ? b.author : "learner";
    if (String(b.body || "").length > BODY_MAX) throw new HttpError(413, "That is longer than one item can hold (about 60,000 words). Split it into sections.");
    // v2.22 a paper already in the library (same DOI, same OpenAlex id, or the same title) isn't added twice.
    if (kind === "source") {
      const d = typeof b.data === "object" && b.data ? b.data : {};
      const doi = cleanDoi(d.doi).toLowerCase(), oa = String(d.id || "").startsWith("https://openalex.org/") ? d.id : "", nt = normTitle(b.title);
      const dup = db.all("SELECT id,title,data,position FROM research_items WHERE project_id=? AND kind='source'", row.id).find((r) => {
        const x = parse(r.data, {});
        return (doi && cleanDoi(x.doi).toLowerCase() === doi) || (oa && x.id === oa) || (nt.length > 12 && normTitle(r.title) === nt);
      });
      if (dup) {
        const n = db.all("SELECT id FROM research_items WHERE project_id=? AND kind='source' ORDER BY position, created_at", row.id).findIndex((r) => r.id === dup.id) + 1;
        return { id: dup.id, kind, title: dup.title, duplicate: true, number: n };
      }
    }
    // v2.60 a note Simrah makes (saving a tool result or a chat answer) goes in the one note for its place; a note the
    // researcher writes keeps the title they gave it.
    if (kind === "note" && author !== "learner" && String(b.body || "").trim()) {
      const d = typeof b.data === "object" && b.data ? b.data : {};
      const r = fileNote({ id: row.id }, user, { section: d.section || b.section, task: TASKS[d.task] ? d.task : undefined, title: b.title, body: b.body, author, data: d });
      if (r.id) {
        const it = db.get("SELECT * FROM research_items WHERE id=?", r.id);
        if (r.how !== "new") db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", row.id, now(), "simrah", "Updated note", clip(it.title, 100));
        else db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", row.id, now(), "simrah", "Added note", clip(it.title, 100));
        db.run("UPDATE research_projects SET updated_at=? WHERE id=?", now(), row.id);
        return { ...it, data: parse(it.data, {}), merged: r.how !== "new", how: r.how };
      }
    }
    const id = "ri_" + randomUUID(); const at = now();
    const pos = Number(db.get("SELECT COALESCE(MAX(position),0)+1 n FROM research_items WHERE project_id=?", row.id)?.n || 1);
    db.run("INSERT INTO research_items (id,project_id,user_id,kind,title,body,data,author,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      id, row.id, user.id, kind, clip(b.title, 300), clip(b.body, BODY_MAX), JSON.stringify(typeof b.data === "object" && b.data ? b.data : {}), author, pos, at, at);
    db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)",
      row.id, at, author === "simrah" ? "simrah" : "learner", `Added ${kind}`, clip(b.title, 100));
    db.run("UPDATE research_projects SET updated_at=? WHERE id=?", at, row.id);
    return { id, kind, title: clip(b.title, 300), body: clip(b.body, BODY_MAX), author, position: pos, created_at: at, updated_at: at };
  });

  router.patch("/api/research/items/:itemId", async (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user);
    const item = db.get("SELECT * FROM research_items WHERE id=? AND user_id=?", ctx.params.itemId, user.id);
    if (!item) throw new HttpError(404, "This section no longer exists. It may have been deleted on another device.");
    const b = await readJson(ctx.req, 1_600_000);
    if (b.body !== undefined && String(b.body).length > BODY_MAX) throw new HttpError(413, "This section is longer than one section can hold (about 60,000 words). Split it into two sections.");
    // v2.22 a save based on an older copy than the one stored (another device or tab saved since) is refused, so
    // nobody's writing is overwritten silently. The editor then asks which version to keep (force: true keeps this one).
    if (b.baseUpdatedAt && !b.force && item.updated_at && b.baseUpdatedAt !== item.updated_at && b.body !== undefined && b.body !== item.body) {
      throw new HttpError(409, "This section was changed on another device or tab since you opened it.");
    }
    const at = now();
    const title = b.title !== undefined ? clip(b.title, 300) : item.title;
    const body = b.body !== undefined ? String(b.body) : item.body;
    // v2.85 an anchor paper stays an anchor when its details are edited (the choice is Simrah's, kept on the entry)
    const keepAnchor = item.kind === "source" ? parse(item.data, {}).anchor : null;
    const data = typeof b.data === "object" && b.data ? JSON.stringify(keepAnchor ? { ...b.data, anchor: keepAnchor } : b.data) : item.data;
    const author = ITEM_AUTHORS.includes(b.author) ? b.author : item.author;
    db.run("UPDATE research_items SET title=?,body=?,data=?,author=?,updated_at=? WHERE id=?", title, body, data, author, at, item.id);
    if (author !== item.author) db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", item.project_id, at, author === "simrah" ? "simrah" : "learner", author === "both" ? "Wrote together" : "Updated", clip(title, 100));
    db.run("UPDATE research_projects SET updated_at=? WHERE id=?", at, item.project_id);
    return { id: item.id, title, body, data: parse(data, {}), author, updated_at: at };
  });

  /* POST /api/research/items/:id/to-write: a note becomes part of the paper. It is filed into the section it is about (merged
     into it when that section exists, so nothing is copied twice) and the note is removed. */
  router.post("/api/research/items/:itemId/to-write", (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user);
    const item = db.get("SELECT * FROM research_items WHERE id=? AND user_id=? AND kind='note'", ctx.params.itemId, user.id);
    if (!item) throw new HttpError(404, "This note no longer exists.");
    const proj = db.get("SELECT * FROM research_projects WHERE id=?", item.project_id);
    const key = noteKey(item), slot = key.startsWith("n:") ? key.slice(2) : "";
    const title = isPaperSlot(slot) ? fileSlotLabel(slot) : String(item.title || "Note").replace(/^notes?:\s*/i, "");
    let res;
    db.tx(() => {
      res = fileSection(proj, user, { title, body: item.body, mode: "merge", data: { from: item.id }, author: item.author === "learner" ? "learner" : "simrah" });
      db.run("DELETE FROM research_items WHERE id=?", item.id);
      db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", item.project_id, now(), item.author === "learner" ? "learner" : "simrah", "Moved a note into Write", clip(title, 100));
    });
    return { removed: item.id, section: res[0] };
  });

  /* POST /api/research/projects/:id/notes/tidy: notes made before v2.60 pile up ("Note from Simrah" ten times, the same
     output twice). Simrah's notes are brought to one note per place; what is written in them is kept, only repeats go.
     The researcher's own notes are never touched. */
  router.post("/api/research/projects/:id/notes/tidy", (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user); requireResearchPlan(user);
    const proj = db.get("SELECT * FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!proj) throw new HttpError(404, "Project not found.");
    const notes = db.all("SELECT * FROM research_items WHERE project_id=? AND kind='note' ORDER BY position, created_at", proj.id).filter((n) => n.author !== "learner");
    const groups = new Map();
    for (const n of notes) { const k = noteKey(n); groups.set(k, [...(groups.get(k) || []), n]); }
    let merged = 0, removed = 0;
    db.tx(() => {
      for (const [key, list] of groups) {
        const task = key.startsWith("t:") ? key.slice(2) : undefined;
        const tgt = noteTarget({ task, taskLabel: task ? TASKS[task]?.label : "", section: key.startsWith("n:") ? key.slice(2) : "" });
        const keeper = list[0];
        let body = "";
        if (task) body = cleanNoteBody(tgt.title, list[list.length - 1].body);
        else for (const n of list) {
          let t = cleanNoteBody(tgt.title, n.body);
          const given = clip(n.title, 120);
          if (t && given && !GENERIC_NOTE.test(given) && given.toLowerCase() !== tgt.title.toLowerCase() && !/^notes? on /i.test(given)) t = `**${given.replace(/\*+/g, "")}**\n\n${t}`;
          body = mergeText(body, t, { sep: "\n\n---\n\n" }).body;
        }
        const same = list.length === 1 && keeper.title === tgt.title && parse(keeper.data, {}).key === key && (body || keeper.body) === keeper.body; // v2.64 tidying also cleans the text
        if (same) continue;
        db.run("UPDATE research_items SET title=?, body=?, data=?, updated_at=? WHERE id=?", tgt.title, clip(body || keeper.body, BODY_MAX), JSON.stringify({ ...parse(keeper.data, {}), key, slot: tgt.slot, ...(task ? { task } : {}) }), now(), keeper.id);
        for (const n of list.slice(1)) { db.run("DELETE FROM research_items WHERE id=?", n.id); removed++; }
        merged++;
      }
      if (merged || removed) db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", proj.id, now(), "simrah", "Tidied the notes", `${merged} place${merged === 1 ? "" : "s"}, ${removed} repeat${removed === 1 ? "" : "s"} folded in`);
    });
    const items = db.all("SELECT * FROM research_items WHERE project_id=? ORDER BY position, created_at", proj.id).map((i) => ({ ...i, data: parse(i.data, {}) }));
    return { merged, removed, items };
  });

  // v2.22 the order of sections (and so of the paper and the export): the ids in their new order.
  router.post("/api/research/projects/:id/order", async (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user);
    const row = db.get("SELECT id FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!row) throw new HttpError(404, "Project not found.");
    const b = await readJson(ctx.req, 40_000);
    const ids = Array.isArray(b.ids) ? b.ids.map(String).slice(0, 500) : [];
    const mine = new Map(db.all("SELECT id, position FROM research_items WHERE project_id=?", row.id).map((r) => [r.id, r.position]));
    if (!ids.length || ids.some((id) => !mine.has(id))) throw new HttpError(400, "That order doesn't match this project.");
    // The listed items take the positions they already held between them, in the new order.
    const slots = ids.map((id) => mine.get(id)).sort((a, b2) => a - b2);
    db.tx(() => { ids.forEach((id, i) => db.run("UPDATE research_items SET position=? WHERE id=?", slots[i], id)); db.run("UPDATE research_projects SET updated_at=? WHERE id=?", now(), row.id); });
    return { ok: true };
  });

  router.delete("/api/research/items/:itemId", (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user);
    const item = db.get("SELECT id,project_id,kind,title FROM research_items WHERE id=? AND user_id=?", ctx.params.itemId, user.id);
    if (!item) return { ok: true, gone: true }; // already deleted (another tab, a double tap): nothing to do
    let renumbered = 0;
    db.tx(() => {
      if (item.kind === "source") {
        const order = db.all("SELECT id FROM research_items WHERE project_id=? AND kind='source' ORDER BY position, created_at", item.project_id);
        const n = order.findIndex((r) => r.id === item.id) + 1;
        if (n > 0) for (const w of db.all("SELECT id, body FROM research_items WHERE project_id=? AND kind<>'source' AND body LIKE '%[S%'", item.project_id)) {
          const next = renumberCitations(w.body, n);
          if (next !== w.body) { db.run("UPDATE research_items SET body=? WHERE id=?", next, w.id); renumbered++; }
        }
        if (n > 0) for (const w of db.all("SELECT key, body FROM research_manuscript WHERE project_id=? AND body LIKE '%[S%'", item.project_id)) { // v2.77 the written paper keeps its citations in step too
          const next = renumberCitations(w.body, n);
          if (next !== w.body) db.run("UPDATE research_manuscript SET body=? WHERE project_id=? AND key=?", next, item.project_id, w.key);
        }
        db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", item.project_id, now(), "learner", "Removed source", clip(item.title, 100));
      }
      db.run("DELETE FROM research_items WHERE id=?", item.id);
      db.run("UPDATE research_projects SET updated_at=? WHERE id=?", now(), item.project_id);
    });
    return { ok: true, renumbered };
  });

  // --- OpenAlex proxy ---
  const SELECT = "id,title,display_name,authorships,publication_year,doi,open_access,primary_location,abstract_inverted_index,cited_by_count,type,publication_date";
  const alexOn = (user) => { requireResearcher(user); if (researchSettings().openAlex === false && user.role !== "admin") throw new HttpError(403, "Paper search is switched off by the administrator."); };
  const alexFail = (status, what) => new HttpError(status === 429 ? 503 : 502, status === 429 ? "The literature database is busy. Try again in a minute." : `Could not reach the literature database${what ? ` to ${what}` : ""}. Check your connection and try again.`);

  router.get("/api/research/search", async (ctx) => {
    alexOn(requireUser(ctx));
    const qUrl = new URL(ctx.req.url, "http://x");
    const q = String(qUrl.searchParams.get("q") || "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (!q) throw new HttpError(400, "Type what you want to find.");
    const page = Math.max(1, Math.min(10, Math.floor(Number(qUrl.searchParams.get("page")) || 1)));
    const sort = ({ cited: "cited_by_count:desc", recent: "publication_date:desc" })[qUrl.searchParams.get("sort")] || "";
    const oa = qUrl.searchParams.get("oa") === "1" ? "&filter=is_oa:true" : "";
    const r = await alexJson(`/works?search=${encodeURIComponent(q)}&per-page=10&page=${page}${sort ? `&sort=${sort}` : ""}${oa}&select=${SELECT}`);
    if (r.error) throw alexFail(r.error);
    const count = r.data.meta?.count || 0;
    return { works: (r.data.results || []).map(mapWork), meta: { count, page, more: page < 10 && page * 10 < count } };
  });

  router.get("/api/research/related", async (ctx) => {
    alexOn(requireUser(ctx));
    const id = String(new URL(ctx.req.url, "http://x").searchParams.get("id") || "").trim();
    const cleanId = id.replace(/^https?:\/\/openalex\.org\//i, "");
    if (!/^W\d+$/i.test(cleanId)) throw new HttpError(400, "Related papers need a paper found through search.");
    const r = await alexJson(`/works?filter=related_to:${cleanId}&per-page=8&select=${SELECT}`);
    if (r.error) throw alexFail(r.error, "find related papers");
    return { works: (r.data.results || []).map(mapWork) };
  });

  router.get("/api/research/work", async (ctx) => {
    alexOn(requireUser(ctx));
    const doi = cleanDoi(new URL(ctx.req.url, "http://x").searchParams.get("doi"));
    if (!doi) throw new HttpError(400, "That doesn't look like a DOI (they start with 10.).");
    const r = await alexJson(`/works/https://doi.org/${doi}?select=${SELECT}`);
    if (r.error === 404) throw new HttpError(404, "No paper with that DOI was found. Check it, or add the paper by hand.");
    if (r.error) throw alexFail(r.error);
    return mapWork(r.data);
  });

  // --- v2.25 bring your own draft, and your own papers ---
  const insertItem = (proj, user, kind, title, body, data, author = "learner") => {
    const id = "ri_" + randomUUID(); const at = now();
    const pos = Number(db.get("SELECT COALESCE(MAX(position),0)+1 n FROM research_items WHERE project_id=?", proj.id)?.n || 1);
    db.run("INSERT INTO research_items (id,project_id,user_id,kind,title,body,data,author,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      id, proj.id, user.id, kind, clip(title, 300), clip(body, BODY_MAX), JSON.stringify(data || {}), author, pos, at, at);
    return id;
  };

  /* v2.60 where Simrah's notes and sections go. One note per place (a section of the paper, a tool, or "General notes");
     a new note for a place is merged into it and anything already written there is left out. A section is found by what
     it is, not only by its exact title, and a text that holds several sections is filed section by section. */
  const TASK_BY_LABEL = Object.fromEntries(Object.entries(TASKS).map(([k, v]) => [String(v.label).toLowerCase(), k]));
  const noteKey = (n) => legacyNoteKey(n, TASK_BY_LABEL);
  const GENERIC_NOTE = /^(note from simrah|note|notes|simrah|general notes)$/i;
  function fileNote(proj, user, { section, task, title, body, author = "simrah", data = {} }) {
    const tgt = noteTarget({ section, task, taskLabel: task ? TASKS[task]?.label : "", title });
    let text = cleanNoteBody(tgt.title, body);
    if (!text) return { how: "empty", ...tgt };
    const given = clip(title, 120);
    // What the note was about stays at the top of its entry, so a section's note reads entry by entry.
    if (!task && given && !GENERIC_NOTE.test(given) && given.toLowerCase() !== tgt.title.toLowerCase() && !/^notes? on /i.test(given)) text = `**${given.replace(/\*+/g, "")}**\n\n${text}`;
    const ex = db.all("SELECT * FROM research_items WHERE project_id=? AND kind='note' ORDER BY position", proj.id).find((n) => noteKey(n) === tgt.key);
    const meta = { ...data, key: tgt.key, slot: tgt.slot, ...(task ? { task } : {}) };
    if (!ex) return { id: insertItem(proj, user, "note", tgt.title, text, meta, author), how: "new", ...tgt };
    const m = task ? (mergeText(ex.body, text).how === "same" ? { body: ex.body, how: "same" } : { body: text, how: "replaced" }) : mergeText(ex.body, text, { sep: "\n\n---\n\n" });
    if (m.how === "same") return { id: ex.id, how: "same", ...tgt };
    db.run("UPDATE research_items SET title=?, body=?, data=?, author=?, updated_at=? WHERE id=?", tgt.title, clip(m.body, BODY_MAX), JSON.stringify({ ...parse(ex.data, {}), ...meta }), ex.author === author ? ex.author : "both", now(), ex.id);
    return { id: ex.id, how: m.how, dropped: m.dropped || 0, ...tgt };
  }
  /** Files a section (or a text that holds several) into Write. mode: merge (default, only what is new), append, replace. */
  function fileSection(proj, user, { title, body, mode = "merge", task, data = {}, author = "simrah" }) {
    const text = String(body || "").slice(0, BODY_MAX);
    const parts = splitSections(text);
    const jobs = parts.length ? parts : [{ title, slot: sectionSlot(title, task), body: text }];
    const out = [];
    for (const j of jobs) {
      const slot = j.slot || "";
      const ttl = sectionTitle(slot, j.title);
      const rows = db.all("SELECT * FROM research_items WHERE project_id=? AND kind IN ('section','draft') ORDER BY position", proj.id);
      const low = (x) => String(x || "").toLowerCase();
      const ex = rows.find((x) => low(x.title) === low(ttl) || low(x.title) === low(j.title))
        || (slot && isPaperSlot(slot) ? rows.find((x) => fileSlotOf({ ...x, data: parse(x.data, {}) }) === slot) : null);
      const meta = { ...data, ...((slot || TASK_SLOT[task]) ? { slot: slot || TASK_SLOT[task] } : {}), ...(task ? { task } : {}) };
      if (!ex) { out.push({ id: insertItem(proj, user, "section", ttl, j.body, meta, author), title: ttl, how: "new", slot }); continue; }
      let next;
      if (mode === "replace") next = { body: j.body, how: "replaced" };
      else next = mergeText(ex.body, j.body);
      if (next.how === "same") { out.push({ id: ex.id, title: ex.title, how: "same", slot }); continue; }
      db.run("UPDATE research_items SET body=?, data=?, author=?, updated_at=? WHERE id=?", String(next.body).slice(0, BODY_MAX), JSON.stringify({ ...parse(ex.data, {}), ...meta }), ex.author === "simrah" ? "simrah" : "both", now(), ex.id);
      out.push({ id: ex.id, title: ex.title, how: next.how, dropped: next.dropped || 0, slot });
    }
    return out;
  }
  const sourceExists = (projId, { title, doi }) => {
    const d = cleanDoi(doi).toLowerCase(), nt = normTitle(title);
    return db.all("SELECT title,data FROM research_items WHERE project_id=? AND kind='source'", projId).some((r) => { const x = parse(r.data, {}); return (d && cleanDoi(x.doi).toLowerCase() === d) || (nt.length > 12 && normTitle(r.title) === nt); });
  };

  /* POST /api/research/projects/:id/import { fileName, text, analyse }: the draft's sections become sections of the
     project (in order, after what is there), its reference list becomes library sources, and, when asked, Simrah reads
     it once and writes what the draft has, what it lacks and the next steps (one AI call). */
  router.post("/api/research/projects/:id/import", async (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user); requireResearchPlan(user);
    const proj = db.get("SELECT * FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!proj) throw new HttpError(404, "Project not found.");
    const b = await readJson(ctx.req, 3_000_000);
    const text = String(b.text || "");
    if (text.trim().length < 200) throw new HttpError(400, "There isn't enough text in that file to import. If it is a scanned PDF, upload the Word file instead.");
    const { splitDraft } = await import("../researchImport.js");
    const draft = splitDraft(text, { fileName: clip(b.fileName, 160) });
    if (!draft.sections.length) throw new HttpError(400, "No sections were found in that file.");
    const from = clip(b.fileName, 160);
    let added = 0, sources = 0;
    db.tx(() => {
      for (const s of draft.sections) { insertItem(proj, user, "section", s.title, s.body, { imported: true, from }); added++; }
      for (const r of draft.references) {
        if (sourceExists(proj.id, r)) continue;
        insertItem(proj, user, "source", r.title, r.citation, { authors: r.authors, year: r.year, doi: r.doi, citation: r.citation, imported: true, from });
        sources++;
      }
      const at = now();
      db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", proj.id, at, "learner", "Imported a draft", `${from}: ${added} sections, ${sources} references`);
      const meta = { ...parse(proj.meta, {}), importedFrom: from, importedAt: at, ...(["research", "journal", "publication"].includes(b.kind) ? { kind: b.kind } : {}) };
      db.run("UPDATE research_projects SET title=?, stage=?, meta=?, updated_at=? WHERE id=?",
        proj.title === "Untitled project" || !proj.title ? clip(draft.title || from, 200) || "Imported draft" : proj.title,
        ["idea", "proposal"].includes(proj.stage) ? "writing" : proj.stage, JSON.stringify(meta), at, proj.id);
    });
    let analysis = null;
    if (b.analyse) {
      try {
        if (!user.__researchChat) assertCanAsk(user); assertBudget();
        if (user.role !== "admin" && !user.__researchChat && researchCallsLeft(user.id) <= 0) throw outOfResearch("Today's research AI allowance is used up, so Simrah's review will have to wait until tomorrow. Your draft is imported.");
        const outline = draft.sections.map((s) => `### ${s.title} (${s.body.split(/\s+/).filter(Boolean).length} words)\n${s.body.slice(0, 1400)}`).join("\n\n").slice(0, 26000);
        const r = await completeFull({
          system: RESEARCH_SYSTEM(user.profile), purpose: "research", task: "import-review", userId: user.id, smart: true, maxTokens: 2600,
          messages: [{ role: "user", content: `The researcher uploaded their existing draft (${from}, about ${draft.words} words, ${draft.sections.length} sections, ${draft.references.length} references). Below is each section with its opening text.\n\nWrite a review they can act on, in Markdown:\n## What this work is\n(the kind of document, topic, likely research question, design)\n## Where it stands\n(which chapters or parts are complete, partial or missing, by name)\n## Strengths\n## What needs work\n(specific: argument, evidence, method, structure, citations, style)\n## Next steps\n(a numbered list of the next 5 concrete tasks, in order, naming the section each belongs to)\n\nThen on the very last line write exactly: META {"question": "...", "field": "...", "level": "undergraduate|masters|phd|journal|other", "stage": "proposal|literature|data|analysis|writing|revision"}\n\n${outline}` }],
        });
        let textOut = String(r?.text || "").trim();
        const m = /META\s*(\{[^\n]*\})\s*$/.exec(textOut);
        if (m) {
          textOut = textOut.slice(0, m.index).trim();
          const meta = parse(m[1], {});
          const cur = db.get("SELECT * FROM research_projects WHERE id=?", proj.id);
          db.run("UPDATE research_projects SET question=?, field=?, level=?, stage=? WHERE id=?",
            cur.question || clip(meta.question, 3000), cur.field || clip(meta.field, 120), cur.level || clip(meta.level, 100),
            PROJECT_STAGES.includes(meta.stage) ? meta.stage : cur.stage, proj.id);
        }
        if (textOut) {
          noteAsk(user.id);
          const id = insertItem(proj, user, "review", "Simrah's review of your draft", textOut, { importReview: true }, "simrah");
          db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", proj.id, now(), "simrah", "Reviewed the imported draft", from);
          analysis = { id, text: textOut };
        }
      } catch (e) {
        analysis = { error: e instanceof HttpError || e instanceof AiError ? e.message : "Simrah couldn't review the draft just now. Your draft is imported; ask for a review later." };
      }
    }
    return { sections: added, references: sources, words: draft.words, title: draft.title, analysis };
  });

  /* v2.43 POST /api/research/projects/:id/proposal { fileName, text, analyse }: the researcher's approved proposal
     (optional, any file the phone can read: Word, PDF, PowerPoint, text) becomes the project's foundation. Simrah's
     built-in engine finds its parts, sets up Chapters One to Five, files the references and writes a foundation note
     (no AI). With analyse, one research AI request reviews it: alignment, risks and a chapter-by-chapter plan. */
  router.post("/api/research/projects/:id/proposal", async (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user); requireResearchPlan(user);
    const proj = db.get("SELECT * FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!proj) throw new HttpError(404, "Project not found.");
    const b = await readJson(ctx.req, 3_000_000);
    const text = String(b.text || "");
    if (text.trim().length < 300) throw new HttpError(400, "There isn't enough text in that proposal to read. If it is a scanned PDF, upload the Word or PowerPoint file instead.");
    const { readProposal, foundationNote } = await import("../researchProposal.js");
    const from = clip(b.fileName, 160) || "your proposal";
    const p = readProposal(text, { fileName: from });
    const note = foundationNote(p, from);
    let sources = 0;
    db.tx(() => {
      for (const s of p.sections) insertItem(proj, user, "section", s.title, s.body, { fromProposal: true, from });
      for (const r of p.references) {
        if (sourceExists(proj.id, r)) continue;
        insertItem(proj, user, "source", r.title, r.citation, { authors: r.authors, year: r.year, doi: r.doi, citation: r.citation, imported: true, from });
        sources++;
      }
      insertItem(proj, user, "review", "Foundation from your approved proposal", note, { proposalFoundation: true }, "simrah");
      const at = now();
      const meta = { ...parse(proj.meta, {}), proposal: { from, at, found: p.found, missing: p.missing } };
      const q = p.questions.length ? p.questions.join("\n") : p.objectives.join("\n");
      db.run("UPDATE research_projects SET title=?, question=?, stage=?, meta=?, updated_at=? WHERE id=?",
        proj.title === "Untitled project" || !proj.title ? clip(p.title || from, 200) : proj.title,
        proj.question || clip(q, 3000), ["idea", "proposal"].includes(proj.stage) ? "literature" : proj.stage, JSON.stringify(meta), at, proj.id);
      db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", proj.id, at, "simrah", "Built the foundation from the approved proposal", `${from}: ${p.found.length} parts found, ${sources} references`);
    });
    let analysis = null;
    if (b.analyse) {
      try {
        if (!user.__researchChat) assertCanAsk(user); assertBudget();
        if (user.role !== "admin" && !user.__researchChat && researchCallsLeft(user.id) <= 0) throw outOfResearch("Today's research AI allowance is used up, so Simrah's review will wait until tomorrow. Your foundation is ready.");
        const digest = Object.entries(p.parts).map(([k, v]) => `### ${k}\n${v.slice(0, 1600)}`).join("\n\n").slice(0, 22000);
        const r = await completeFull({
          system: RESEARCH_SYSTEM(user.profile), purpose: "research", task: "proposal-foundation", userId: user.id, smart: true, maxTokens: 2200,
          messages: [{ role: "user", content: `This is the researcher's APPROVED research proposal (${from}). Its parts are below. Approved means the title, objectives, questions and design should not change without the supervisor.\n\nWrite, in Markdown:\n## Alignment check\n(does the title match the problem, objectives, questions, hypotheses and the method of analysis? name any mismatch)\n## Risks to watch\n(sample, instrument, access, time, ethics)\n## Foundation plan\n(Chapter Two: the 4–6 themes to review and the theory to anchor them; Chapter Three: what to finalise before fieldwork; Chapter Four: the table or test for each question or hypothesis)\n## Your first five tasks\n(numbered, concrete, in order)\n\n${digest}` }],
        });
        const out = String(r?.text || "").trim();
        if (out) {
          noteAsk(user.id);
          const id = insertItem(proj, user, "review", "Simrah's analysis of your approved proposal", out, { proposalReview: true }, "simrah");
          analysis = { id, text: out };
        }
      } catch (e) {
        analysis = { error: e instanceof HttpError || e instanceof AiError ? e.message : "Simrah couldn't analyse the proposal just now. The foundation is ready; ask for a review later." };
      }
    }
    return { sections: p.sections.length, references: sources, found: p.found, missing: p.missing, questions: p.questions, objectives: p.objectives, note, analysis };
  });

  /* POST /api/research/projects/:id/library/upload { fileName, title, authors, year, doi, text }: a paper the researcher
     has (PDF or Word, read on their device) joins the library as a source, with its full text, so Simrah can read it
     when they ask about their library and cite it as [S#]. */
  router.post("/api/research/projects/:id/library/upload", async (ctx) => {
    const user = requireUser(ctx);
    requireResearcher(user); requireResearchPlan(user);
    const proj = db.get("SELECT id FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!proj) throw new HttpError(404, "Project not found.");
    const b = await readJson(ctx.req, 2_400_000);
    const text = String(b.text || "").replace(/\s+\n/g, "\n").trim();
    const title = clip(b.title, 300) || clip(b.fileName, 160).replace(/\.[a-z0-9]+$/i, "") || "Uploaded paper";
    const doi = cleanDoi(b.doi || (/(10\.\d{4,9}\/[^\s"'<>]+)/i.exec(text.slice(0, 6000)) || [])[1] || "");
    if (sourceExists(proj.id, { title, doi })) throw new HttpError(409, "That paper is already in this project's library.");
    const abs = (/abstract[\s.:—-]*\n?([\s\S]{80,1800}?)(\n\s*\n|keywords|introduction)/i.exec(text) || [])[1] || text.slice(0, 900);
    const authors = (Array.isArray(b.authors) ? b.authors : String(b.authors || "").split(/;|,(?=\s*[A-Z])| and /)).map((a) => clip(a, 80)).filter(Boolean).slice(0, 8);
    const year = Number(b.year) >= 1800 && Number(b.year) <= 2100 ? Number(b.year) : ((/\b(19|20)\d{2}\b/.exec(text.slice(0, 3000)) || [])[0] ? Number(/\b(19|20)\d{2}\b/.exec(text.slice(0, 3000))[0]) : null);
    const id = insertItem(proj, user, "source", title, text.slice(0, 120_000), { uploaded: true, fileName: clip(b.fileName, 160), authors, year, doi: doi || null, abstract: abs.replace(/\s+/g, " ").trim().slice(0, 1600), words: text.split(/\s+/).filter(Boolean).length });
    const at = now();
    db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", proj.id, at, "learner", "Uploaded a paper to the library", clip(title, 100));
    db.run("UPDATE research_projects SET updated_at=? WHERE id=?", at, proj.id);
    // v2.31 authors, year and journal from OpenAlex when the file didn't give them (references no longer read "Anonymous").
    if (!authors.length) { try { await Promise.race([enrichSource(db.get("SELECT * FROM research_items WHERE id=?", id)), new Promise((r) => setTimeout(r, 8000))]); } catch { /* keep what we have */ } }
    const n = db.all("SELECT id FROM research_items WHERE project_id=? AND kind='source' ORDER BY position, created_at", proj.id).findIndex((r) => r.id === id) + 1;
    return { id, title, number: n, doi: doi || null, year, authors };
  });

  // --- AI task endpoint ---
  router.post("/api/research/projects/:id/ai", async (ctx) => {
    let user = requireUser(ctx);
    requireResearcher(user); requireResearchPlan(user);
    const proj = db.get("SELECT * FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!proj) throw new HttpError(404, "Project not found.");
    const b = await readJson(ctx.req, 400_000);
    const task = String(b.task || "chat");
    // v2.41.2 chatting with Simrah (and everything she runs from the chat) is not held to the daily allowances,
    // unless the administrator turns that off (Administration → Research → "Research chat is unlimited").
    if (task === "converse" && chatUnlimited(user)) user = { ...user, __researchChat: true };
    if (!user.__researchChat) assertCanAsk(user);
    assertBudget();
    const def = TASKS[task];
    if (!def) throw new HttpError(400, "Unknown task.");
    const rset = researchSettings();
    if (task === "autopilot" && !rset.autopilot && user.role !== "admin") throw new HttpError(403, "Autopilot is switched off by the administrator.");
    if (!HIDDEN_TASKS.has(task)) assertToolOn(user, task, def.label);
    if (user.role !== "admin" && !user.__researchChat && researchCallsLeft(user.id) <= 0) throw outOfResearch();
    const profile = parse(user.profile || "{}", {});
    const brief = projectBrief(proj.id);
    let passages = null;
    if (task === "askpaper") {
      if (!clip(b.query, 2000)) throw new HttpError(400, "Type your question about your papers.");
      passages = libraryPassages(proj.id, b.query, { only: Array.isArray(b.only) ? b.only.map(String).slice(0, 40) : null, budget: 30000 });
      if (!passages.text) throw new HttpError(400, "Your library is empty. Upload papers or add sources first, then ask about them.");
      b.__passages = passages.text;
    }
    const prompt = buildPrompt(task, { ...proj, meta: parse(proj.meta, {}), __brief: ["converse", "askpaper", "refcheck", "paraphrase", "summarise"].includes(task) ? "" : brief }, b);
    let convo = [{ role: "user", content: prompt }];
    let sysExtra = "";
    if (task === "converse") {
      const hist = (Array.isArray(b.history) ? b.history : []).slice(-20).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: clip(m.content, 6000) })).filter((m) => m.content); // v2.47 a longer memory
      convo = [...hist, { role: "user", content: clip(b.message, 8000) || "Hello" }];
      // v2.30 the passages of the researcher's own papers that match the message, so chat can answer from them too.
      const lib = libraryPassages(proj.id, b.message, { budget: 16000 });
      sysExtra = chatContext(proj, brief, lib);

    }
    // v2.31 the chat is an agent: Simrah can search the literature, change the project and run every tool herself.
    if (task === "converse") {
      const out = await runAgent({ user, proj, convo, system: RESEARCH_SYSTEM(user.profile) + sysExtra + AGENT_GUIDE + "\n\n" + VISUALS, web: b.web === true && rset.web && webSearchEnabled() });
      if (!String(out.text || "").trim()) throw new HttpError(502, "Simrah's research model returned an empty answer. Try again.");
      noteAsk(user.id);
      db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", proj.id, now(), "simrah", "Chat with Simrah", out.actions.map((a) => a.summary).join("; ").slice(0, 300) || "converse");
      return { text: scrub(out.text), sources: out.sources, actions: out.actions, exports: out.exports, links: out.links };
    }
    let result;
    try {
      result = await completeFull({
        system: RESEARCH_SYSTEM(user.profile) + sysExtra,
        messages: convo,
        maxTokens: deeper(def.maxTokens),
        purpose: "research",
        task,
        userId: user.id,
        smart: true,
        web: (!!(def.web) || (task === "converse" && b.web === true)) && rset.web && (def.web !== "optional" || webSearchEnabled()),
        reasoningEffort: effortFor(task),
      });
    } catch (e) {
      throw new HttpError(e.status || 502, e instanceof AiError ? e.message : "Research AI is not available right now.");
    }
    // v2.22 an empty answer is an error, never an empty section saved in the project.
    if (!String(result?.text || "").trim()) throw new HttpError(502, "Simrah's research model returned an empty answer. Try again, or shorten what you sent.");
    noteAsk(user.id);
    // Log Simrah's contribution
    const at = now();
    db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)",
      proj.id, at, "simrah", def.label, task);
    // Auto-save as a research item if it's a substantial output
    let savedItem = null;
    if (!b.nosave && ["review", "method", "draft", "plan", "abstract", "instrument", "matrix"].includes(task)) {
      const id = "ri_" + randomUUID();
      const pos = Number(db.get("SELECT COALESCE(MAX(position),0)+1 n FROM research_items WHERE project_id=?", proj.id)?.n || 1);
      db.run("INSERT INTO research_items (id,project_id,user_id,kind,title,body,data,author,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        id, proj.id, user.id, task === "review" ? "review" : task === "draft" || task === "rewrite" ? "draft" : "plan",
        def.label, result.text, "{}", "simrah", pos, at, at);
      db.run("UPDATE research_projects SET updated_at=? WHERE id=?", at, proj.id);
      savedItem = { id, kind: task };
    }
    return { text: result.text, sources: result.sources || [], savedItem, ...(passages ? { used: passages.used } : {}) };
  });

  /* ---------- v2.31 source details: authors, year, journal and DOI from OpenAlex ----------
     Uploaded papers often had no authors, so their references read "Anonymous". A source is looked up by its DOI, or
     by its title when there is none (accepted only when the titles match closely). */
  const authorList = (v) => (Array.isArray(v) ? v : String(v || "").split(/\s*;\s*|\s+and\s+|,(?=\s*[A-Z][^,]{1,40}(?:,|$))/)).map((a) => clip(a, 80)).filter((a) => a && a.length > 1).slice(0, 12);
  async function enrichSource(item) {
    const d = parse(item.data, {});
    if (authorList(d.authors).length && d.year && (d.venue || d.doi)) return { changed: false, data: d };
    const doi = cleanDoi(d.doi || (/(10\.\d{4,9}\/[^\s"'<>]+)/i.exec(String(item.body || "").slice(0, 8000)) || [])[1] || "");
    let w = null;
    if (doi) { const r = await alexJson(`/works/https://doi.org/${doi}?select=${SELECT}`); if (r.data) w = mapWork(r.data); }
    if (!w) {
      const t = String(item.title || "").replace(/\(full text\)/i, "").trim();
      if (t.length > 12) {
        const r = await alexJson(`/works?search=${encodeURIComponent(t.slice(0, 250))}&per-page=5&select=${SELECT}`);
        const want = termsOf(t);
        w = (r.data?.results || []).map(mapWork).find((x) => { const have = new Set(termsOf(x.title)); const hit = want.filter((k) => have.has(k)).length; return want.length && hit / want.length >= .8 && Math.abs(termsOf(x.title).length - want.length) <= 4; }) || null;
      }
    }
    if (!w) return { changed: false, data: d };
    const next = { ...d, authors: authorList(d.authors).length ? authorList(d.authors) : w.authors, year: d.year || w.year, venue: d.venue || w.venue, doi: d.doi || w.doi, id: d.id || w.id, cited: d.cited ?? w.cited, ...(d.abstract ? {} : { abstract: w.abstract }) };
    db.run("UPDATE research_items SET data=?, updated_at=? WHERE id=?", JSON.stringify(next), now(), item.id);
    return { changed: true, data: next };
  }
  router.post("/api/research/items/:itemId/details", async (ctx) => {
    const user = requireUser(ctx); requireResearcher(user);
    const item = db.get("SELECT * FROM research_items WHERE id=? AND user_id=? AND kind='source'", ctx.params.itemId, user.id);
    if (!item) throw new HttpError(404, "That source is no longer in your library.");
    const b = await readJson(ctx.req, 8_000);
    if (b && (b.authors !== undefined || b.year !== undefined || b.venue !== undefined || b.doi !== undefined || b.title !== undefined)) {
      // The researcher's own corrections.
      const d = parse(item.data, {});
      const next = { ...d, ...(b.authors !== undefined ? { authors: authorList(b.authors) } : {}), ...(b.year !== undefined ? { year: Number(b.year) >= 1400 && Number(b.year) <= 2100 ? Number(b.year) : null } : {}), ...(b.venue !== undefined ? { venue: clip(b.venue, 200) } : {}), ...(b.doi !== undefined ? { doi: cleanDoi(b.doi) || null } : {}) };
      db.run("UPDATE research_items SET title=?, data=?, updated_at=? WHERE id=?", b.title !== undefined && clip(b.title, 300) ? clip(b.title, 300) : item.title, JSON.stringify(next), now(), item.id);
      return { data: next, changed: true };
    }
    return enrichSource(item);
  });

  /* ---------- v2.31 the research agent ----------
     Simrah answers in the chat, and can act: search the literature, add papers, read and write sections, update the
     project and the research profile, run any research tool, and offer downloads. The model asks for a tool with a line
     ACTION {...}; the server runs it for this researcher's own project only, sends the result back, and repeats (at most
     five rounds). Nothing is deleted by the agent. */
  const AGENT_TOOLS = {
    search_papers: "Search millions of scholarly papers (OpenAlex). args: {query, from_year?, to_year?, sort?: relevance|recent|cited, open_access?: bool, limit?: 1-10}. Results are numbered R1, R2… with real titles, authors, years, journals and DOIs.",
    add_papers: "Add papers to the project library. args: {refs?: [\"R1\",\"R3\"], dois?: [\"10.…\"]}.",
    get_project: "The project's title, question, field, level, stage, kind, target journal, citation style, sections (with word counts) and library (S1…). args: {}",
    update_project: "Change the project. args: any of {title, question, field, level, stage: idea|proposal|literature|data|analysis|writing|revision|done, citeStyle: APA7|Harvard|IEEE|MLA|Chicago|Vancouver, kind: research|journal|publication, venue}",
    update_profile: "Change the researcher's profile. args: any of {researchLevel, researchField, researchTopic, researchMethod, researchStage, researchStyle, researchLanguage: English|Arabic|French|Hausa|Yoruba|Igbo|Fulfulde|Igala|Swahili|Urdu|Portuguese, researchMode: guide|coauthor|full, researchDeadline: YYYY-MM-DD, researchInstitution}",
    read_section: "Read a written section. args: {title}",
    write_section: "Write ONE section of the paper into Write. Sections are found by what they are (\"Intro\" and \"Introduction\" are the same section), so nothing is made twice: new text is merged into the section that is there, and anything already written is left out. If the text holds several sections (each under its own heading) it is filed section by section. args: {title, body (Markdown), mode?: merge|append|replace}. Use replace only when the researcher asked to rewrite it.",
    add_note: "Save a note. There is ONE note per place: a section of the paper (\"Notes on Methodology\") or \"General notes\". A new note is merged into the one that is there and repeats are left out. args: {section?: abstract|introduction|literature|framework|methodology|results|discussion|conclusion|limitations (omit for a general note), title?: what this entry is about, body}. Never save the same text as a note and as a section.",
    ask_library: "Get the passages of the researcher's own papers that match a question, to answer from them. args: {question}",
    run_tool: `Run one of Simrah's research tools and get its full output. args: {task, inputs?: {context?, text?, data?, section?, length?, type?, deadline?, funder?, audience?}, save_as?: section|note (a section goes to its place in Write; a note goes in that tool\u0027s one note, replacing its earlier output)}. tasks: ${Object.keys(TASKS).filter((k) => !["converse", "chat", "askpaper"].includes(k)).join(", ")}`,
    fill_source_details: "Look up missing authors, years and journals for every library source. args: {}",
    offer_export: "Put download buttons in the chat. args: {formats: [docx|pdf|md|bib|ris], scope: project|answer}",
    critique_text: "Critique writing like an examiner or reviewer (scores, issues, what to fix first). args: {text?: the text or @attachment1, section?: a section title in the project, lens?: examiner|reviewer|supervisor|editor, section_type?: abstract|introduction|literature|methods|results|discussion|conclusion|general}",
    natural_voice: "Rewrite text in a natural human voice without changing citations or numbers. args: {text: the text or @attachment1, strength?: light|standard|strong}",
    plagiarism_check: "Check text for similarity with the library, the researcher's projects and scholarly abstracts. args: {text: the text or @attachment1, web?: bool}",
    review_paper: "Critically review one journal paper to find the gap it leaves (aim, design, sample, findings, limitations, gap). args: {source?: \"S2\" or a library title, text?: @attachment1 for an uploaded paper, title?}",
    find_gaps: "Compare all reviewed papers (after review_paper) with similar published work and propose the research gap and a study. args: {compare?: bool}",
    save_to_library: "Save an attached paper's full text to the project library so it can be cited and asked about. args: {text: @attachment1, title?}",
    open_page: "Put a button in the chat that opens a page. args: {page: gaps|library|write|analyse|plans|journey|resources|setup}",
  };
  const toolsText = (names) => names.map((k) => `- ${k}: ${AGENT_TOOLS[k]}`).join("\n");
  /** v2.80 only the tools this message can need are described: the long list was resent on every call of every message. */
  const CORE_TOOLS = ["search_papers", "add_papers", "get_project", "update_project", "read_section", "write_section", "add_note", "ask_library"];
  const TOOL_WORDS = { run_tool: /\b(tool|analy|draft|outline|proposal|abstract|methodolog|questionnaire|rewrite|polish|proofread|summar|literature|plan|generat|creat|make|write|chapter|thesis|article|objective|hypothes|framework)/i, critique_text: /critique|review|feedback|examiner|assess|check my|improve|weakness/i, natural_voice: /human|natural|ai[- ]?detect|sound|voice|robotic/i, plagiarism_check: /plagiar|similar|originality|turnitin|copied/i, review_paper: /gap|review|critical|paper|attached|attachment/i, find_gaps: /\bgaps?\b|compare|novelty/i, save_to_library: /attach|save|upload|library/i, fill_source_details: /source|detail|author|reference|citation|missing|library/i, offer_export: /export|download|docx|pdf|word|\bbib|\bris\b|send me|file/i, open_page: /open|go to|take me|page|show me/i, update_profile: /profile|level|field|language|deadline|institution|mode|style|stage/i };
  const toolsFor = (text) => [...CORE_TOOLS, ...Object.keys(AGENT_TOOLS).filter((k) => !CORE_TOOLS.includes(k) && TOOL_WORDS[k]?.test(text))];
  const AGENT_GUIDE = `\n\nYOU CAN ACT IN THE APP. You are not limited to advice: when the researcher asks you to find papers, change their project or profile, write or update a section, run a tool, or export, do it with the tools below, then report what you did.\nTo use tools, reply with ONLY one or more lines, each exactly: ACTION {"tool": "name", "args": {...}}\nYou then receive the results and continue. When you are done, reply normally (no ACTION lines). Never say you cannot search the literature: use search_papers. Never invent a paper: cite only papers returned by search_papers or already in the library, with their real DOI. Never claim something was done unless a tool result confirms it. Ask before replacing long existing text.\nNOTES AND SECTIONS, SECTION BY SECTION: one note per place and one section per part of the paper, never overlapping. Before saving, read get_project so you know what is already there. Put each note under the section it is about (add_note with section). Write one section per write_section call, under its own name (Introduction, Literature review, Methodology…), never several in one note. Do not save the same text as a note and as a section, and do not repeat what a section already says in a note. To change a section, use write_section with that section\u0027s name: it is updated, not copied.\nTools:\n${toolsText(Object.keys(AGENT_TOOLS))}`;
  const CHAT_NOTE = "\n\nYou are in Simrah AI on the researcher's phone. Every instruction is a job: do it with your tools (search, add, write, run_tool, critique_text, natural_voice, plagiarism_check, review_paper, find_gaps, save_to_library, offer_export) instead of describing how. If they attach a paper and ask about it, use @attachment1. Finish with a short report of what you did and what you found.";
  const PROFILE_KEYS = { researchLevel: 100, researchField: 120, researchTopic: 3000, researchMethod: 80, researchStage: 80, researchStyle: 20, researchLanguage: 20, researchMode: 20, researchDeadline: 10, researchInstitution: 200 };

  const chatContext = (proj, brief, lib) => `\n\nProject: "${proj.title}". Research question: ${proj.question || "(not set)"}. Field: ${proj.field || "(not set)"}. Stage: ${proj.stage}. Mode: ${proj.mode}.${brief}${lib.text ? `\n\nPassages from the researcher's papers that may be relevant to this message (cite as [S#] when you use them):\n${lib.text}` : ""}\n\nYou are chatting with the researcher. Be a real collaborator: give your own view, push back where the reasoning is weak, propose the next concrete step, and offer to do it. Keep answers focused and use short paragraphs.`;
  async function runAgent({ user, proj, convo, system, web, onAction = null, files = [] }) {
    const actions = [], exports = new Set(), links = [], found = [];
    let sources = [];
    const P = () => db.get("SELECT * FROM research_projects WHERE id=?", proj.id);
    const libList = () => db.all("SELECT * FROM research_items WHERE project_id=? AND kind='source' ORDER BY position, created_at", proj.id);
    const did = (tool, summary) => { actions.push({ tool, summary }); try { onAction?.(summary); } catch { /* the chat closed */ } return summary; };
    // v2.41.2 files the researcher attached in Simrah Chat: "@attachment1" in a tool's arguments means that file's full text
    const withFiles = (v) => (typeof v === "string" ? v.replace(/^@attachment(\d+)$/i, (m, n) => files[Number(n) - 1]?.text || m) : Array.isArray(v) ? v.map(withFiles) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, withFiles(x)])) : v);
    const bridgeUser = { ...user, __researchChat: !!user.__researchChat };
    const tools = {
      async search_papers(a) {
        const q = clip(a.query, 280); if (!q) return "Give a query.";
        const f = []; const fy = Number(a.from_year), ty = Number(a.to_year);
        if (fy >= 1900 && fy <= 2100) f.push(`from_publication_date:${fy}-01-01`); if (ty >= 1900 && ty <= 2100) f.push(`to_publication_date:${ty}-12-31`); if (a.open_access) f.push("is_oa:true");
        const sort = { recent: "&sort=publication_date:desc", cited: "&sort=cited_by_count:desc" }[a.sort] || "";
        const r = await alexJson(`/works?search=${encodeURIComponent(q)}&per-page=${Math.max(1, Math.min(10, Number(a.limit) || 8))}${f.length ? `&filter=${f.join(",")}` : ""}${sort}&select=${SELECT}`);
        if (r.error) return "The literature database is busy; try again.";
        const works = (r.data?.results || []).map(mapWork).filter((w) => w.title);
        const start = found.length; found.push(...works);
        did("search_papers", `Searched the literature for “${clip(q, 60)}” (${works.length} found)`);
        return works.length ? works.map((w, i) => `R${start + i + 1}. ${w.title} (${w.year || "n.d."}). ${w.authors.slice(0, 4).join(", ")}${w.venue ? `. ${w.venue}` : ""}. Cited ${w.cited}.${w.doi ? ` doi:${w.doi}` : ""}${w.openAccess ? " Open access." : ""}\n   ${clip(w.abstract, 260)}`).join("\n") : "Nothing found; try other words or a wider year range.";
      },
      async add_papers(a) {
        const picked = [];
        for (const ref of (Array.isArray(a.refs) ? a.refs : []).slice(0, 15)) { const w = found[Number(String(ref).replace(/\D/g, "")) - 1]; if (w) picked.push(w); }
        for (const doi of (Array.isArray(a.dois) ? a.dois : []).slice(0, 10)) { const d = cleanDoi(doi); if (!d) continue; const r = await alexJson(`/works/https://doi.org/${d}?select=${SELECT}`); if (r.data) picked.push(mapWork(r.data)); }
        if (!picked.length) return "No papers matched those references. Search first, then add R-numbers from the results.";
        const added = [];
        for (const w of picked) {
          if (sourceExists(proj.id, w)) { added.push(`${clip(w.title, 60)} (already in the library)`); continue; }
          insertItem(proj, user, "source", w.title, [w.abstract, w.authors.join(", "), w.year].filter(Boolean).join("\n"), w);
          const n = libList().length; added.push(`S${n}: ${clip(w.title, 80)}`);
        }
        db.run("UPDATE research_projects SET updated_at=? WHERE id=?", now(), proj.id);
        did("add_papers", `Added ${picked.length} paper${picked.length === 1 ? "" : "s"} to your library`);
        return added.join("\n");
      },
      async get_project() {
        const p = P(), m = parse(p.meta, {});
        const secs = db.all("SELECT title, body FROM research_items WHERE project_id=? AND kind IN ('section','draft') ORDER BY position", proj.id);
        const notes = db.all("SELECT title, body FROM research_items WHERE project_id=? AND kind='note' ORDER BY position", proj.id);
        const lib = libList().map((s, i) => { const d = parse(s.data, {}); return `S${i + 1}. ${s.title}${d.year ? ` (${d.year})` : ""}${authorList(d.authors).length ? ` · ${authorList(d.authors).slice(0, 3).join(", ")}` : " · authors missing"}${d.doi ? ` · doi:${d.doi}` : ""}`; });
        return `Title: ${p.title}\nQuestion: ${p.question || "(none)"}\nField: ${p.field}\nLevel: ${p.level}\nStage: ${p.stage}\nKind: ${m.kind || "research"}${m.venue ? `\nTarget outlet: ${m.venue}` : ""}\nCitation style: ${m.citeStyle || "APA7"}\nSections:\n${secs.map((s) => `- ${s.title} (${String(s.body || "").split(/\s+/).filter(Boolean).length} words)`).join("\n") || "(none)"}\nNotes (one per place; add_note merges into these):\n${notes.map((s) => `- ${s.title} (${String(s.body || "").split(/\s+/).filter(Boolean).length} words)`).join("\n") || "(none)"}\nLibrary:\n${lib.join("\n") || "(empty)"}`;
      },
      async update_project(a) {
        const p = P(), meta = parse(p.meta, {});
        const patch = { ...(a.title ? { title: a.title } : {}), ...(a.question ? { question: a.question } : {}), ...(a.field ? { field: a.field } : {}), ...(a.level ? { level: a.level } : {}), ...(PROJECT_STAGES.includes(a.stage) ? { stage: a.stage } : {}),
          meta: { ...meta, ...(CITE_STYLES.includes(a.citeStyle) ? { citeStyle: a.citeStyle } : {}), ...(["research", "journal", "publication"].includes(a.kind) ? { kind: a.kind } : {}), ...(a.venue ? { venue: clip(a.venue, 160) } : {}) } };
        const c = cleanProject(patch, p);
        db.run("UPDATE research_projects SET title=?,question=?,field=?,level=?,mode=?,stage=?,meta=?,updated_at=? WHERE id=?", c.title, c.question, c.field, c.level, c.mode, c.stage, c.meta, now(), p.id);
        const what = Object.keys(a).filter((k) => a[k] !== undefined && a[k] !== "").join(", ");
        return did("update_project", `Updated your project (${what})`);
      },
      async update_profile(a) {
        const u = db.get("SELECT profile FROM users WHERE id=?", user.id), prof = parse(u?.profile || "{}", {}) || {};
        const set = Object.fromEntries(Object.entries(PROFILE_KEYS).filter(([k]) => typeof a[k] === "string" && a[k].trim()).map(([k, n]) => [k, clip(a[k], n)]));
        if (set.researchMode && !MODES.includes(set.researchMode)) delete set.researchMode;
        if (set.researchDeadline && !/^\d{4}-\d{2}-\d{2}$/.test(set.researchDeadline)) delete set.researchDeadline;
        if (!Object.keys(set).length) return "Nothing to change.";
        db.run("UPDATE users SET profile=? WHERE id=?", JSON.stringify({ ...prof, ...set }), user.id);
        return did("update_profile", `Updated your research profile (${Object.keys(set).join(", ").replace(/research/g, "").toLowerCase()})`);
      },
      async read_section(a) {
        const it = db.all("SELECT title, body FROM research_items WHERE project_id=? AND kind IN ('section','draft','note')", proj.id).find((x) => x.title.toLowerCase() === String(a.title || "").toLowerCase()) || db.all("SELECT title, body FROM research_items WHERE project_id=? AND kind IN ('section','draft')", proj.id).find((x) => x.title.toLowerCase().includes(String(a.title || "").toLowerCase()));
        return it ? `${it.title}\n\n${clip(it.body, 14000)}` : "No section with that title.";
      },
      async write_section(a) {
        const title = clip(a.title, 300), body = String(a.body || "").slice(0, BODY_MAX); if (!title || !body.trim()) return "Give a title and the text.";
        const mode = ["append", "replace"].includes(a.mode) ? a.mode : "merge";
        const r = fileSection(proj, user, { title, body, mode });
        if (r.length > 1) { did("write_section", `Filed ${r.length} sections in Write: ${r.map((x) => `“${clip(x.title, 40)}”`).join(", ")}`); return r.map((x) => `${x.title}: ${x.how === "same" ? "already there, unchanged" : x.how}`).join("\n"); }
        const x = r[0];
        if (x.how === "same") return did("write_section", `“${clip(x.title, 50)}” already has this, so nothing was added`);
        const verb = { new: "Wrote", replaced: "Rewrote", appended: "Added to" }[x.how] || "Updated";
        return did("write_section", `${verb} “${clip(x.title, 50)}” in Write${x.dropped ? ` (left out ${x.dropped} repeated paragraph${x.dropped === 1 ? "" : "s"})` : ""}`);
      },
      async add_note(a) {
        if (!String(a.body || "").trim()) return "Give the note text.";
        const r = fileNote(proj, user, { section: a.section, title: a.title, body: a.body });
        if (r.how === "empty") return "Give the note text.";
        if (r.how === "same") return did("add_note", `“${clip(r.title, 50)}” already has this, so nothing was added`);
        return did("add_note", `${r.how === "new" ? "Saved" : "Added to"} “${clip(r.title, 50)}”${r.dropped ? ` (left out ${r.dropped} repeated paragraph${r.dropped === 1 ? "" : "s"})` : ""}`);
      },
      async ask_library(a) { const r = libraryPassages(proj.id, a.question, { budget: 12000 }); did("ask_library", "Read your papers"); return r.text || "The library has no text yet."; },
      async run_tool(a) {
        const task = String(a.task || ""); if (!TASKS[task] || ["converse", "chat", "askpaper"].includes(task)) return "Unknown tool.";
        if (user.role !== "admin" && !toolOn(task)) return `${TASKS[task].label} is switched off by the administrator. Tell the researcher, and do the work another way if you can.`;
        if (user.role !== "admin" && !user.__researchChat && researchCallsLeft(user.id) <= 0) return "Today's research allowance is used up.";
        const inputs = typeof a.inputs === "object" && a.inputs ? a.inputs : {};
        const prompt = buildPrompt(task, { ...P(), meta: parse(P().meta, {}), __brief: projectBrief(proj.id) }, inputs);
        const r = await completeFull({ system: RESEARCH_SYSTEM(user.profile), messages: [{ role: "user", content: prompt }], maxTokens: deeper(TASKS[task].maxTokens), reasoningEffort: effortFor(task), purpose: "research", task: `agent-${task}`, userId: user.id, smart: true, web: TASKS[task].web === true && researchSettings().web && webSearchEnabled() });
        const textOut = String(r?.text || "").trim(); if (!textOut) return "The tool returned nothing.";
        if (a.save_as === "section") { const f = fileSection(proj, user, { title: task === "draft" && inputs.section ? clip(inputs.section, 200) : TASKS[task].label, body: textOut, task }); did("run_tool", `Ran “${TASKS[task].label}” and saved it in Write${f.length > 1 ? `, section by section (${f.map((x) => clip(x.title, 30)).join(", ")})` : f[0]?.how === "same" ? " (it was already there)" : ""}`); }
        else if (a.save_as === "note") { const f = fileNote(proj, user, { task, body: textOut }); did("run_tool", `Ran “${TASKS[task].label}” and saved it as its note${f.how === "same" ? " (it was already there)" : ""}`); }
        else did("run_tool", `Ran “${TASKS[task].label}”`);
        sources = sources.concat(r.sources || []);
        return clip(textOut, 9000);
      },
      async fill_source_details() {
        let n = 0; for (const s of libList()) { try { if ((await enrichSource(s)).changed) n++; } catch { /* next */ } }
        return did("fill_source_details", n ? `Filled in missing details for ${n} source${n === 1 ? "" : "s"}` : "Checked your sources' details");
      },
      async offer_export(a) { for (const f of (Array.isArray(a.formats) ? a.formats : [a.formats])) if (["docx", "pdf", "md", "bib", "ris"].includes(f)) exports.add(`${a.scope === "answer" ? "answer" : "project"}:${f}`); return "The download buttons are shown under your reply."; },
      async open_page(a) { const pages = { gaps: [`/research/gaps?p=${proj.id}`, "Open the Gap Finder"], library: [`/research/p/${proj.id}/library`, "Open the library"], write: [`/research/p/${proj.id}/write`, "Open Write"], analyse: [`/research/p/${proj.id}/analyse`, "Open Analyse"], plans: ["/research/plans", "See plans"], journey: ["/research/journey", "Your research journey"], resources: ["/research/resources", "Research resources"], setup: ["/research/setup?edit=1", "Edit your research profile"] }; const p = pages[a.page]; if (p) links.push({ href: p[0], label: p[1] }); return p ? "The button is shown under your reply." : "Unknown page."; },
      // v2.41.2 the rest of the research tools, so everything in Research can be asked for in the chat
      async critique_text(a) {
        const text = String(a.text || "") || (a.section ? String(db.get("SELECT body FROM research_items WHERE project_id=? AND kind='section' AND lower(title)=lower(?)", proj.id, clip(a.section, 300))?.body || "") : "");
        if (text.trim().length < 60) return "Give the text to critique (at least a paragraph), a section title, or @attachment1.";
        const r = await callRoute(bridgeUser, "POST", "/api/research/tools/critique", { text, lens: a.lens, section: a.section_type, projectId: proj.id });
        did("critique_text", `Critiqued ${r.words.toLocaleString()} words (${r.lens} lens)`);
        const ai = r.ai || {};
        return clip(JSON.stringify({ verdict: ai.verdict, overall: ai.overall, scores: ai.scores, strengths: (ai.strengths || []).slice(0, 5), issues: (ai.issues || []).slice(0, 10), fixFirst: ai.fixFirst, questions: (ai.questions || []).slice(0, 6), readability: r.local?.metrics }), 9000);
      },
      async natural_voice(a) {
        const text = String(a.text || ""); if (text.trim().length < 25) return "Give the text to rewrite, or @attachment1.";
        const r = await callRoute(bridgeUser, "POST", "/api/research/tools/humanize", { text, strength: a.strength, tone: a.tone, projectId: proj.id, offline: false });
        did("natural_voice", `Rewrote ${r.words?.before?.toLocaleString?.() || ""} words in a natural voice`);
        return clip(`${r.note ? `Note: ${r.note}\n\n` : ""}${r.text}`, 12000);
      },
      async plagiarism_check(a) {
        const text = String(a.text || ""); if (text.trim().length < 30) return "Give the text to check, or @attachment1.";
        const r = await callRoute(bridgeUser, "POST", "/api/research/tools/plagiarism", { text, projectId: proj.id, web: a.web === true });
        did("plagiarism_check", `Checked ${r.words?.toLocaleString?.() || "the"} words for similarity (${r.ratios?.overall ?? "?"}% similar)`);
        const { ratios, checked, leads, limits } = r;
        return clip(JSON.stringify({ ratios, matches: (r.matches || r.sources || r.hits || []).slice(0, 8), leads: (leads || []).slice(0, 5), checked, limits }), 7000);
      },
      async review_paper(a) {
        let body = { title: clip(a.title, 300), text: String(a.text || "") };
        const ref = /^S(\d+)$/i.exec(String(a.source || ""));
        if (ref) { const it = libList()[Number(ref[1]) - 1]; if (!it) return `There is no ${a.source} in the library.`; body = { itemId: it.id }; }
        else if (!body.text && a.source) { const it = libList().find((x) => x.title.toLowerCase().includes(String(a.source).toLowerCase())); if (it) body = { itemId: it.id }; }
        if (!body.itemId && body.text.length < 300) return "Give a library paper (S1, S2…), its title, or @attachment1 with the full paper text.";
        const r = await callRoute(bridgeUser, "POST", `/api/research/projects/${proj.id}/gaps/paper`, body);
        did("review_paper", `Reviewed “${clip(r.analysis?.title || body.title || "the paper", 60)}” for gaps`);
        return clip(JSON.stringify(r.analysis || r), 9000);
      },
      async find_gaps(a) {
        const analyses = libList().map((it) => parse(it.data, {}).gapReview).filter(Boolean);
        if (!analyses.length) return "No paper has been reviewed yet. Use review_paper on the library papers first (S1, S2…).";
        const r = await callRoute(bridgeUser, "POST", `/api/research/projects/${proj.id}/gaps/synthesise`, { analyses, compare: a.compare !== false });
        did("find_gaps", `Compared ${analyses.length} reviewed paper${analyses.length === 1 ? "" : "s"} and found the research gaps`);
        return clip(`${r.text || ""}${r.plan ? `\n\nSuggested study: ${JSON.stringify(r.plan)}` : ""}`, 12000);
      },
      async save_to_library(a) {
        const text = String(a.text || ""); if (text.trim().length < 80) return "Give @attachment1 (or the paper's text) to save.";
        const title = clip(a.title, 300) || clip(text.split("\n").find((l) => l.trim().length > 8), 200) || "Uploaded paper";
        insertItem(proj, user, "source", title, text.slice(0, 400000), { uploaded: true, words: text.split(/\s+/).filter(Boolean).length });
        db.run("UPDATE research_projects SET updated_at=? WHERE id=?", now(), proj.id);
        return did("save_to_library", `Saved “${clip(title, 60)}” to your library (S${libList().length})`);
      },
    };
    const msgs = [...convo];
    const finish = (text) => ({ text: scrub(text) || (actions.length ? `Done. Here is what I did:\n${actions.map((x) => `- ${x.summary}`).join("\n")}` : "Done."), actions, exports: [...exports], links, sources: sources.slice(0, 12), found: found.length });
    // v2.80 the administrator's tier for this person in Research: tool rounds, answer length, thinking, model, tools allowed
    const ag = agentFor(user, "research"), tier = ag.tier, ROUNDS = ag.agentOn ? tier.rounds : 0;
    const useWeb = web && tier.web, effort = tier.effort === "auto" ? "high" : tier.effort, off = new Set(tier.toolsOff);
    { const want = toolsFor(convo.slice(-3).map((m) => m.content).join(" ")).filter((k) => !tier.toolsOff.includes(k)); system = system.replace(toolsText(Object.keys(AGENT_TOOLS)), toolsText(want)); }
    let prevCalls = "";
    if (ag.text) system += `\n\n${ag.text}`;
    if (!ag.agentOn || off.size) system += `\n\n${!ag.agentOn ? "Tools are switched off for this person: answer from what you know and the project context above, and do not call any tool." : `These tools are switched off for this person, so do not call them: ${[...off].join(", ")}.`}`;
    for (let round = 0; round <= ROUNDS; round++) {
      const last = round === ROUNDS; // v2.49 the last round is for the final reply: no more tools
      let r;
      try { r = await completeFull({ system: last ? `${system}\n\nYou have used all your tool turns. Do not call any tool now: give the researcher your final reply from the results above.` : system, messages: msgs, maxTokens: tier.maxTokens || 6000, purpose: "research", task: "chat", userId: user.id, smart: tier.model !== "main" && tier.model !== "fast", fast: tier.model === "fast", reasoningEffort: effort, web: useWeb && round === 0 }); }
      catch (e) {
        // v2.49 work already done (papers added, sections written) is reported, not lost behind an error
        if (actions.length) return finish(`I did part of this, then the research model stopped answering (${e instanceof AiError ? clip(e.message, 160) : "it was unavailable"}). Here is what is done:\n${actions.map((x) => `- ${x.summary}`).join("\n")}\n\nAsk me to carry on when you're ready.`);
        throw new HttpError(e.status || 502, e instanceof AiError ? e.message : "Research AI is not available right now.");
      }
      sources = sources.concat(r.sources || []);
      const reply = String(r?.text || "").trim();
      // v2.45 ACTION lines, <tool>…</tool>, fenced or bare {"tool": …}: every form runs, none is shown as text
      const { calls, text: said } = extractToolCalls(reply, AGENT_TOOLS);
      const sig = JSON.stringify(calls.map((c) => [c.tool, c.args]));
      if (!calls.length || last || sig === prevCalls) return finish(said); // v2.80 the same calls again means it is looping: answer now
      prevCalls = sig;
      const results = [];
      for (const call of calls.slice(0, 6)) {
        const gate = { critique_text: "critique", natural_voice: "humanize", plagiarism_check: "plagiarism", review_paper: "gaps", find_gaps: "gaps" }[call.tool];
        let out; try { if (off.has(call.tool)) throw new Error("that tool is switched off for this person; tell them and do it another way if you can"); if (gate && user.role !== "admin" && !toolOn(gate)) throw new Error("that tool is switched off by the administrator; tell the researcher"); onAction?.(TOOL_SAYS[call.tool] || "Working…"); out = await tools[call.tool](withFiles(call.args || {})); } catch (e) { out = `Failed: ${clip(e.message, 160)}`; }
        results.push(`[${call.tool}]\n${out}`);
      }
      msgs.push({ role: "assistant", content: reply }, { role: "user", content: `TOOL RESULTS (not from the researcher):\n${results.join("\n\n")}\n\nContinue: use more tools if needed, or give the researcher your final reply.` });
    }
    return finish("");
  }

  /* ---------- v2.30 Gap Finder ----------
     1. POST /api/research/projects/:id/gaps/paper { itemId } or { title, text }: Simrah reads one paper and returns its
        design, findings, strengths, weaknesses and the gaps it leaves (JSON). A library paper's review is kept on the
        paper, so running the analysis again costs nothing.
     2. POST /api/research/projects/:id/gaps/synthesise { analyses, compare }: the reviews are consolidated, similar
        published work is found (OpenAlex, and the web when switched on) and compared, the gaps still open are named,
        and the research is built on them. The report is saved in the project. */
  const GAP_TYPES = ["population", "context", "method", "theory", "variable", "time", "measurement", "practice", "evidence"];
  const WEAK_TYPES = ["design", "sample", "measures", "analysis", "theory", "context", "reporting", "bias", "generalisability"];
  const list = (v, n, f) => (Array.isArray(v) ? v.slice(0, n).map(f).filter(Boolean) : []);
  const S = (v, n) => clip(typeof v === "string" ? v : v == null ? "" : String(v), n);
  /** The parts of a long paper that matter for a critique: the opening (abstract, introduction, methods) and every
   *  passage about limitations, future research, recommendations and conclusions. */
  function paperDigest(text) {
    const t = String(text || "").replace(/\r/g, "");
    if (t.length <= 42000) return t;
    const head = t.slice(0, 20000), spans = [];
    const re = /(limitation|future (research|work|stud)|further (research|stud)|recommend|conclusion|gap in|weakness|implication)/gi;
    let m; while ((m = re.exec(t)) && spans.length < 40) { if (m.index < 20000) continue; spans.push([Math.max(20000, m.index - 900), Math.min(t.length, m.index + 1600)]); }
    const merged = []; for (const s of spans) { const last = merged.at(-1); if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]); else merged.push([...s]); }
    let tail = merged.map(([a, b2]) => t.slice(a, b2)).join("\n[…]\n");
    if (tail.length < 6000) tail = `${tail}\n[…]\n${t.slice(-8000)}`;
    return `${head}\n[…]\n${tail.slice(0, 22000)}`;
  }
  const cleanAnalysis = (j, fallbackTitle) => ({
    title: S(j?.title, 300) || fallbackTitle, authors: S(Array.isArray(j?.authors) ? j.authors.join(", ") : j?.authors, 300), year: S(j?.year, 10),
    aim: S(j?.aim, 600), design: S(j?.design, 300), sample: S(j?.sample, 300), setting: S(j?.setting, 200), theory: S(j?.theory, 300),
    keyFindings: list(j?.keyFindings, 6, (x) => S(x, 400) || null), strengths: list(j?.strengths, 5, (x) => S(x, 300) || null),
    weaknesses: list(j?.weaknesses, 8, (x) => (x && (x.detail || typeof x === "string") ? { type: WEAK_TYPES.includes(x.type) ? x.type : "design", detail: S(x.detail || x, 400) } : null)),
    gaps: list(j?.gaps, 8, (x) => (x && (x.gap || typeof x === "string") ? { type: GAP_TYPES.includes(x.type) ? x.type : "evidence", gap: S(x.gap || x, 400), evidence: S(x.evidence, 300) } : null)),
    futureWork: list(j?.futureWork, 5, (x) => S(x, 300) || null), keywords: list(j?.keywords, 8, (x) => S(x, 60) || null),
  });
  const gapGate = async (ctx) => {
    const user = requireUser(ctx); requireResearcher(user); requireResearchPlan(user); assertToolOn(user, "gaps", "Gap Finder"); if (!user.__researchChat) assertCanAsk(user); assertBudget();
    const proj = db.get("SELECT * FROM research_projects WHERE id=? AND user_id=?", ctx.params.id, user.id);
    if (!proj) throw new HttpError(404, "Project not found.");
    if (user.role !== "admin" && !user.__researchChat && researchCallsLeft(user.id) <= 0) throw outOfResearch();
    return { user, proj };
  };

  router.post("/api/research/projects/:id/gaps/paper", async (ctx) => {
    const { user, proj } = await gapGate(ctx);
    const b = await readJson(ctx.req, 2_600_000);
    let title = clip(b.title, 300), text = String(b.text || ""), item = null;
    if (b.itemId) {
      item = db.get("SELECT * FROM research_items WHERE id=? AND project_id=? AND kind='source'", String(b.itemId), proj.id);
      if (!item) throw new HttpError(404, "That paper is no longer in your library.");
      const d = parse(item.data, {});
      if (d.gapReview && !b.fresh) return { analysis: d.gapReview, cached: true, itemId: item.id };
      title = item.title; text = String(item.body || d.abstract || "");
    }
    if (text.trim().length < 300) throw new HttpError(400, `There isn't enough text in “${clip(title || "this paper", 60)}” to review. Upload the full paper (PDF or Word), not just its title.`);
    let r;
    try {
      r = await completeFull({
        system: RESEARCH_SYSTEM(user.profile), purpose: "research", task: "paper-review", userId: user.id, smart: true, maxTokens: 2600,
        messages: [{ role: "user", content: `Critically review this journal paper as an expert examiner would, for a researcher who wants to find the gap their own study can fill${proj.question ? ` (their question: "${clip(proj.question, 600)}")` : ""}.\n\nReturn ONLY one JSON object: {"title":"","authors":"","year":"","aim":"","design":"","sample":"","setting":"","theory":"","keyFindings":[""],"strengths":[""],"weaknesses":[{"type":"${WEAK_TYPES.join("|")}","detail":"specific, with where it shows in the paper"}],"gaps":[{"type":"${GAP_TYPES.join("|")}","gap":"what remains unknown or untested","evidence":"what in the paper shows it (a stated limitation, a narrow sample, an untested variable…)"}],"futureWork":["what the authors themselves recommend"],"keywords":[""]}\nBe specific to this paper, never generic. Include the authors' own stated limitations and also weaknesses they did not state.\n\nPaper: ${title}\n\n${paperDigest(text)}` }],
      });
    } catch (e) { throw new HttpError(e.status || 502, e instanceof AiError ? e.message : "Simrah couldn't review that paper just now. Try again."); }
    const j = parse((String(r?.text || "").match(/\{[\s\S]*\}/) || [])[0] || "", null);
    if (!j) throw new HttpError(502, `Simrah's review of “${clip(title, 60)}” came back incomplete. Try again.`);
    noteAsk(user.id);
    const analysis = cleanAnalysis(j, title);
    if (item) {
      const d = parse(item.data, {});
      db.run("UPDATE research_items SET data=? WHERE id=?", JSON.stringify({ ...d, gapReview: analysis }), item.id);
    }
    db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", proj.id, now(), "simrah", "Reviewed a paper for gaps", clip(title, 100));
    return { analysis, itemId: item?.id || null };
  });

  router.post("/api/research/projects/:id/gaps/synthesise", async (ctx) => {
    const { user, proj } = await gapGate(ctx);
    const b = await readJson(ctx.req, 400_000);
    const analyses = list(b.analyses, 20, (a) => (a && typeof a === "object" ? cleanAnalysis(a, "Paper") : null));
    if (!analyses.length) throw new HttpError(400, "Review at least one paper first.");
    const rset = researchSettings();
    // Similar published work: the papers' own keywords and the researcher's question, searched in OpenAlex.
    let external = [];
    if (b.compare !== false && rset.openAlex !== false) {
      const kw = [...new Set(analyses.flatMap((a) => a.keywords))].slice(0, 6).join(" ");
      const queries = [kw, clip(proj.question || analyses[0].aim || analyses[0].title, 200)].filter((q) => q && q.trim().length > 3);
      const seen = new Set(analyses.map((a) => normTitle(a.title)));
      for (const q of queries) {
        const r = await alexJson(`/works?search=${encodeURIComponent(q.replace(/\s+/g, " ").slice(0, 280))}&per-page=10&filter=has_abstract:true&select=${SELECT}`);
        for (const w of (r.data?.results || []).map(mapWork)) {
          const nt = normTitle(w.title);
          if (!w.title || seen.has(nt)) continue;
          seen.add(nt); external.push(w);
        }
      }
      external = external.slice(0, 14);
    }
    const papers = analyses.map((a, i) => `### P${i + 1}. ${a.title}${a.year ? ` (${a.year})` : ""}${a.authors ? ` — ${a.authors}` : ""}\nAim: ${a.aim}\nDesign: ${a.design}; sample: ${a.sample}; setting: ${a.setting}; theory: ${a.theory}\nFindings: ${a.keyFindings.join(" | ")}\nWeaknesses: ${a.weaknesses.map((w) => `[${w.type}] ${w.detail}`).join(" | ")}\nGaps: ${a.gaps.map((g) => `[${g.type}] ${g.gap}`).join(" | ")}\nAuthors' future work: ${a.futureWork.join(" | ")}`).join("\n\n");
    const ext = external.map((w, i) => `[E${i + 1}] ${w.title} (${w.year || "n.d."}) ${w.authors.slice(0, 3).join(", ")}${w.venue ? `, ${w.venue}` : ""}${w.doi ? ` doi:${w.doi}` : ""}\n${clip(w.abstract, 700)}`).join("\n\n");
    let r;
    try {
      r = await completeFull({
        system: RESEARCH_SYSTEM(user.profile), purpose: "research", task: "gap-compare", userId: user.id, smart: true, maxTokens: 6500, reasoningEffort: "high",
        web: b.compare !== false && !!rset.web && webSearchEnabled(), // only when the engine can search the web
        messages: [{ role: "user", content: `Project: "${proj.title}". Research question: ${proj.question || "(not set yet)"}. Field: ${proj.field || "(not set)"}. Level: ${proj.level || "(not set)"}.\n\nThe researcher uploaded ${analyses.length} journal paper${analyses.length === 1 ? "" : "s"} (P1…) and Simrah reviewed each. ${external.length ? `Similar published work was found in the scholarly index (E1…).${rset.web && webSearchEnabled() ? " You may also search the web for similar public work; cite what you find with its link." : ""}` : "No similar work was searched for or found in the scholarly index."}\n\nWrite a gap analysis report in Markdown:\n## The papers at a glance\n(a table: paper | design and sample | key finding | main weakness)\n## Weaknesses across the papers\n(consolidated and grouped by type, naming the papers, e.g. "small single-site samples (P1, P3)")\n## Gaps the papers leave\n(consolidated; for each: the gap, which papers show it, why it matters)\n## Similar work already published\n(which of E1… or web sources already address each gap, and how well; say clearly if nothing closely similar was found)\n## Gaps still open after that comparison\n(the new or remaining gaps, including weaknesses of the similar work itself; rank them by importance and feasibility for a ${proj.level || "postgraduate"} study)\n## Your research, built on the strongest gap\n(working title; research question; 3 to 5 objectives; design and method; how it improves on each paper; the contribution to knowledge)\n## Next steps\n(a numbered list of 5 concrete steps)\n\nCite the uploaded papers as P1…, the indexed works as E1…, never invent a study.\n\nOn the very last line write exactly: GAPJSON {"similarExists": true|false, "title": "", "question": "", "objectives": [""], "design": "", "topGaps": [{"gap": "", "why": ""}]}\n\nUploaded papers (Simrah's reviews):\n${papers}\n\n${ext ? `Indexed similar work:\n${ext}` : ""}` }],
      });
    } catch (e) { throw new HttpError(e.status || 502, e instanceof AiError ? e.message : "Simrah couldn't finish the comparison just now. Your paper reviews are kept; try again."); }
    let text = String(r?.text || "").trim();
    if (!text) throw new HttpError(502, "Simrah's research model returned an empty answer. Try again.");
    let plan = null;
    const m = /GAPJSON\s*(\{[\s\S]*\})\s*$/.exec(text);
    if (m) { text = text.slice(0, m.index).trim(); const j = parse(m[1], null); if (j) plan = { similarExists: !!j.similarExists, title: S(j.title, 300), question: S(j.question, 3000), objectives: list(j.objectives, 6, (x) => S(x, 400) || null), design: S(j.design, 400), topGaps: list(j.topGaps, 6, (g) => (g?.gap ? { gap: S(g.gap, 400), why: S(g.why, 400) } : null)) }; }
    noteAsk(user.id);
    const title = `Gap analysis: ${analyses.length} paper${analyses.length === 1 ? "" : "s"}${external.length ? ` and ${external.length} similar works` : ""}`;
    const id = insertItem(proj, user, "review", title, text, { gapAnalysis: true, papers: analyses, external, plan, webSources: (r.sources || []).slice(0, 12) }, "simrah");
    const at = now();
    db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", proj.id, at, "simrah", "Gap analysis", title);
    db.run("UPDATE research_projects SET updated_at=? WHERE id=?", at, proj.id);
    return { id, title, text, plan, external, papers: analyses, sources: r.sources || [] };
  });

  // v2.33 Critique, Natural voice (humanizer) and the Plagiarism check.
  chatImpl = async ({ user: who, projectId = "", history = [], message = "", files = [], web = false, onAction = null, extra = "" }) => {
    let user = who;
    requireResearcher(user); requireResearchPlan(user);
    if (chatUnlimited(user)) user = { ...user, __researchChat: true };
    else { assertCanAsk(user); if (user.role !== "admin" && researchCallsLeft(user.id) <= 0) throw outOfResearch(); }
    assertBudget();
    let proj = projectId ? db.get("SELECT * FROM research_projects WHERE id=? AND user_id=?", String(projectId), user.id) : null;
    proj ||= db.get("SELECT * FROM research_projects WHERE user_id=? ORDER BY updated_at DESC LIMIT 1", user.id);
    if (!proj) { const made = await callRoute(user, "POST", "/api/research/projects", { title: "My research" }); proj = db.get("SELECT * FROM research_projects WHERE id=?", made.id); }
    const brief = projectBrief(proj.id), rset = researchSettings();
    const docs = (Array.isArray(files) ? files : []).filter((f) => f && String(f.text || "").trim()).slice(0, 4).map((f) => ({ name: clip(f.name, 120) || "file", text: String(f.text).slice(0, 400000) }));
    const said = clip(message, 10000) || "Hello";
    const note = docs.length ? `\n\n[Attached: ${docs.map((f, i) => `@attachment${i + 1} = "${f.name}" (${f.text.split(/\s+/).filter(Boolean).length.toLocaleString()} words)`).join("; ")}. To use a whole file in a tool, pass "@attachment1" (etc.) as its text. Opening text:]\n${docs.map((f, i) => `<attachment${i + 1} name="${f.name}">\n${f.text.slice(0, 5000)}\n</attachment${i + 1}>`).join("\n")}` : "";
    const hist = (Array.isArray(history) ? history : []).slice(-(agentFor(user, "research").tier.history || 12)).map((m, i, a) => ({ role: m.role === "assistant" ? "assistant" : "user", content: clip(m.content, i >= a.length - 2 ? 6000 : m.role === "assistant" ? 1500 : 3000) })).filter((m) => m.content); // v2.47 a longer memory
    const convo = [...hist, { role: "user", content: said + note }];
    const lib = libraryPassages(proj.id, said, { budget: 16000 });
    const out = await runAgent({ user, proj, convo, system: RESEARCH_SYSTEM(user.profile) + chatContext(proj, brief, lib) + AGENT_GUIDE + "\n\n" + VISUALS + CHAT_NOTE + (extra ? `\n\nHow this person wants answers:\n${String(extra).slice(0, 600)}` : ""), web: web === true && rset.web && webSearchEnabled(), onAction, files: docs });
    if (!String(out.text || "").trim()) throw new HttpError(502, "Simrah's research model returned an empty answer. Try again.");
    noteAsk(user.id);
    db.run("INSERT INTO research_log (project_id,at,actor,action,detail) VALUES (?,?,?,?,?)", proj.id, now(), "simrah", "Chat with Simrah", out.actions.map((a) => a.summary).join("; ").slice(0, 300) || "converse");
    return { ...out, project: { id: proj.id, title: proj.title } };
  };
  router.get("/api/research/off", (ctx) => { requireUser(ctx); return { off: [...toolsOff()] }; });
  registerLayout(router, { requireUser, requireResearcher });
  registerAnchors(router, { requireUser, requireResearcher, requireResearchPlan, assertCanAsk, assertBudget, researchCallsLeft, noteAsk, alexJson, mapWork, SELECT, insertItem, system: RESEARCH_SYSTEM, completeJson, alexOn });
  registerWriter(router, { libraryPassages, toolsOff, requireUser, requireResearcher, requireResearchPlan, assertCanAsk, assertBudget, researchCallsLeft, insertItem, sourceExists, alexJson, mapWork, SELECT, system: RESEARCH_SYSTEM, noteAsk });
  registerResearchTools(router, { requireUser, requireResearcher, requireResearchPlan, assertCanAsk, assertBudget, noteAsk, researchSettings, researchCallsLeft, alexJson, system: RESEARCH_SYSTEM });
}

// --- OpenAlex work normaliser ---
function invertedAbstract(inv) {
  if (!inv || typeof inv !== "object") return "";
  const words = [];
  for (const [word, positions] of Object.entries(inv)) for (const p of positions) words[p] = word;
  return words.filter(Boolean).join(" ").slice(0, 600);
}

function mapWork(w) {
  const authors = (w.authorships || []).slice(0, 4).map((a) => a.author?.display_name || "").filter(Boolean);
  const pdfUrl = w.open_access?.oa_url || w.primary_location?.pdf_url || null;
  return {
    id: w.id || w.display_name,
    title: w.title || w.display_name || "",
    authors,
    year: w.publication_year || null,
    date: w.publication_date || null,
    doi: w.doi ? w.doi.replace("https://doi.org/", "") : null,
    abstract: invertedAbstract(w.abstract_inverted_index),
    cited: w.cited_by_count || 0,
    type: w.type || "article",
    venue: w.primary_location?.source?.display_name || "",
    openAccess: !!(pdfUrl || w.open_access?.is_oa),
    pdfUrl,
  };
}
