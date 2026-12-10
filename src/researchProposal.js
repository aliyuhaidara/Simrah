// v2.43 An approved research proposal becomes the foundation of the project, with Simrah's built-in engine (no AI):
// the proposal is split into its parts (src/researchImport.js), each part is matched to where it belongs in the full
// work (Chapter One, Two or Three), the research questions, objectives and hypotheses are pulled out, the reference
// list goes to the library, and a "foundation" note says what the proposal already settles, what is missing and what
// to do first. An optional single AI request then reviews it (alignment, risks, a chapter plan); see the route.
import { splitDraft } from "./researchImport.js";

// Where each proposal part belongs in the full thesis. Order = the order of the foundation's sections.
export const SLOTS = [
  ["background", 1, "Background to the study", /background|introduction|preamble/i],
  ["problem", 1, "Statement of the problem", /statement of (the )?problem|problem statement|research problem/i],
  ["aims", 1, "Aim and objectives of the study", /aims?|objectives?|purpose of the study/i],
  ["questions", 1, "Research questions", /research questions?/i],
  ["hypotheses", 1, "Research hypotheses", /hypothes[ie]s/i],
  ["significance", 1, "Significance of the study", /significance|justification|rationale|contribution/i],
  ["scope", 1, "Scope and delimitation of the study", /scope|delimitation|limitation/i],
  ["terms", 1, "Operational definition of terms", /definition of (key )?terms|operational definitions?|terms/i],
  ["review", 2, "Review of related literature", /literature|review of|empirical|research gap/i],
  ["theory", 2, "Theoretical and conceptual framework", /theoretical|conceptual|framework|model/i],
  ["design", 3, "Research design", /research design|design of the study|methodology|research method|methods?$/i],
  ["area", 3, "Area of the study", /area of (the )?study|study area|setting/i],
  ["population", 3, "Population of the study", /population/i],
  ["sample", 3, "Sample and sampling technique", /sampl/i],
  ["instrument", 3, "Instrument for data collection", /instrument|questionnaire|interview guide|data collection/i],
  ["validity", 3, "Validity and reliability of the instrument", /validity|reliability|pilot/i],
  ["analysis", 3, "Method of data analysis", /data analysis|analysis|statistical/i],
  ["ethics", 3, "Ethical considerations", /ethic|consent/i],
  ["timeline", 0, "Work plan and budget", /work ?plan|time ?(line|frame|table)|gantt|budget/i],
];
const CHAPTER = { 1: "Chapter One: Introduction", 2: "Chapter Two: Review of Related Literature", 3: "Chapter Three: Research Methodology" };

const words = (s) => String(s || "").split(/\s+/).filter(Boolean).length;
/** The slot a heading belongs to, or null. Sub-headings inside a section ("## Population") are matched too. Pure. */
export function slotOf(heading) {
  const t = String(heading || "").replace(/^(chapter\s+\w+\s*[:.-]?\s*|\d+(\.\d+)*\.?\s*)/i, "").trim();
  return SLOTS.find(([, , , re]) => re.test(t)) || null;
}
/** Numbered or bulleted items under a heading ("1. To examine…", "i. What is…", "H01: There is no…"). Pure. */
export function listItems(text) {
  const lines = String(text || "").split("\n").map((l) => l.trim()).filter(Boolean);
  const items = lines.filter((l) => /^(\(?[0-9ivx]{1,4}[.)]|[-•*]|H[0-9]{1,2}[a-z]?\s*[:.]|H[oO0][0-9]?\s*[:.])\s+/.test(l)).map((l) => l.replace(/^(\(?[0-9ivx]{1,4}[.)]|[-•*])\s+/, "").trim());
  return (items.length ? items : lines.filter((l) => /\?$/.test(l))).filter((l) => l.length > 8 && l.length < 600).slice(0, 12);
}

/**
 * Reads a proposal's text: { title, parts: { slot: text }, questions, objectives, hypotheses, references, words,
 * found: [slot names], missing: [slot names], sections: the foundation sections to add to Write }. Pure.
 */
export function readProposal(text, { fileName = "" } = {}) {
  const draft = splitDraft(text, { fileName });
  const parts = {};
  const put = (slot, body) => { if (!slot || !body.trim()) return; parts[slot[0]] = parts[slot[0]] ? `${parts[slot[0]]}\n\n${body.trim()}` : body.trim(); };
  for (const s of draft.sections) {
    // A chapter holds sub-headings ("## Statement of the problem"): each goes to its own slot.
    const chunks = s.body.split(/\n(?=## )/);
    const lead = chunks[0].startsWith("## ") ? "" : chunks.shift();
    if (lead.trim()) put(slotOf(s.title) || (/chapter\s+(one|1|i)\b/i.test(s.title) ? SLOTS[0] : null), lead);
    for (const c of chunks) { const m = /^## (.+)\n?([\s\S]*)$/.exec(c); if (m) put(slotOf(m[1]) || slotOf(s.title), m[2] || ""); }
  }
  const questions = listItems(parts.questions), objectives = listItems(parts.aims), hypotheses = listItems(parts.hypotheses);
  const found = SLOTS.filter(([k]) => parts[k] && words(parts[k]) >= 8).map(([k]) => k);
  const core = ["background", "problem", "aims", "questions", "review", "design", "population", "sample", "instrument", "analysis"];
  const missing = core.filter((k) => !found.includes(k));
  // The foundation: chapters 1–3 from the proposal (in the order a thesis uses), and 4–5 ready for the results.
  const sections = [];
  for (const ch of [1, 2, 3]) {
    const body = SLOTS.filter(([k, c]) => c === ch).map(([k, , label]) => `## ${label}\n\n${parts[k] || ""}`).join("\n\n");
    sections.push({ title: CHAPTER[ch], body: ch === 3 ? `> From your approved proposal. After data collection, change the future tense ("will be used") to the past ("was used") and report what you actually did.\n\n${body}` : body });
  }
  sections.push({ title: "Chapter Four: Data Presentation, Analysis and Results", body: `## Introduction\n\n_Present the results in the order of your ${questions.length ? "research questions" : "objectives"}:_\n\n${(questions.length ? questions : objectives).map((q, i) => `## ${questions.length ? "Research question" : "Objective"} ${i + 1}\n\n_${q}_\n\nTable / figure, then what it shows.`).join("\n\n")}${hypotheses.length ? `\n\n## Test of hypotheses\n\n${hypotheses.map((x, i) => `- H${i + 1}: ${x}`).join("\n")}` : ""}\n\n## Discussion of findings` });
  sections.push({ title: "Chapter Five: Summary, Conclusion and Recommendations", body: "## Summary of the study\n\n## Conclusion\n\n## Recommendations\n\n## Contributions to knowledge\n\n## Suggestions for further studies" });
  return { title: draft.title, parts, questions, objectives, hypotheses, references: draft.references, words: draft.words, found, missing, sections };
}

const GUIDE = {
  background: "Set the context: the field, what is known, and the gap that leads to your problem.",
  problem: "State what is wrong or unknown, who it affects and what happens if it is not studied.",
  aims: "One general aim, then specific objectives that start with a verb (to examine, to determine…).",
  questions: "One question per objective, answerable with your data.",
  hypotheses: "Null hypotheses (H0) for the relationships you will test statistically.",
  significance: "Who gains from the findings and how.",
  scope: "What is included and excluded: place, people, period, variables.",
  terms: "Define your key terms as you use them in this study.",
  review: "Group the literature by theme; for each, what was found, how, and what is still missing.",
  theory: "Name the theory or model, its main ideas and how it frames your variables.",
  design: "Name the design (survey, experimental, case study…) and why it suits the questions.",
  area: "Describe where the study takes place.",
  population: "Who or what is studied, and how many.",
  sample: "The sample size, how it was decided, and the sampling technique.",
  instrument: "The questionnaire, test, interview guide or other tool, and its parts.",
  validity: "How the instrument was checked (experts, pilot test) and its reliability coefficient.",
  analysis: "Which statistics answer each question and test each hypothesis.",
  ethics: "Approval, consent, confidentiality and how data are kept.",
};
const LABEL = Object.fromEntries(SLOTS.map(([k, , l]) => [k, l]));

/** The foundation note, in Markdown: what the proposal settles, what is missing, and the first steps. Pure. */
export function foundationNote(p, fileName = "") {
  const list = (a) => a.map((x, i) => `${i + 1}. ${x}`).join("\n");
  return [
    `## The foundation from your approved proposal`,
    `Simrah read **${fileName || "your proposal"}** (${p.words.toLocaleString("en-NG")} words) with her built-in engine and set up Chapters One to Five in Write. ${p.references.length ? `${p.references.length} references are now in your library.` : ""}`,
    p.questions.length ? `### Your research questions\n${list(p.questions)}` : "",
    p.objectives.length ? `### Your objectives\n${list(p.objectives)}` : "",
    p.hypotheses.length ? `### Your hypotheses\n${list(p.hypotheses)}` : "",
    `### Already settled by the proposal\n${p.found.length ? p.found.map((k) => `- ${LABEL[k]}`).join("\n") : "- Nothing could be matched. Check that the proposal has headings."}`,
    p.missing.length ? `### Still to write\n${p.missing.map((k) => `- **${LABEL[k]}**: ${GUIDE[k]}`).join("\n")}` : "",
    `### First steps\n1. Keep the title, objectives and questions exactly as approved; change them only with your supervisor.\n2. Grow Chapter Two: add 20 to 40 recent sources in Discover, one theme at a time.\n3. Finalise the instrument in Chapter Three and pilot it for reliability.\n4. Collect the data, then fill Chapter Four question by question.\n5. Turn the methodology into the past tense once the fieldwork is done.`,
  ].filter(Boolean).join("\n\n");
}
