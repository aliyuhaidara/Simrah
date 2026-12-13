// v2.77 What a thesis or a journal article is made of. One place for the section lists, so the whole-paper writer, the
// Write tab and the checks all agree. Two thesis layouts and three article layouts:
//   ng-thesis      the Nigerian university thesis / dissertation / project (NUC-style five chapters, with the
//                  preliminary pages a Nigerian department expects: title page, declaration, certification, dedication,
//                  acknowledgements, abstract, contents and lists)
//   intl-thesis    the international (UK / US / Commonwealth) thesis: Introduction, Literature review, Methodology,
//                  Results, Discussion, Conclusion, with a declaration of originality
//   article        an original research article in IMRaD form (what most journals, including Nigerian and African
//                  journals indexed in AJOL, Scopus and Web of Science, ask for)
//   review-article a narrative or systematic review article (PRISMA 2020 style)
//   short-article  a short communication / research letter
// Every structure is plain data: a list of items (front matter, chapters, back matter). A chapter has sections with a
// word target (at the "standard" depth for a master's dissertation) and a guide telling the writer what the section must do.

export const DEPTHS = {
  concise: { label: "Concise", mult: 0.6, about: "Shorter sections: a solid first draft to build on." },
  standard: { label: "Standard", mult: 1, about: "The usual length of a master's dissertation or a full journal article." },
  thorough: { label: "Thorough", mult: 1.5, about: "Fuller sections with more evidence and discussion. More AI requests." },
  exhaustive: { label: "Exhaustive", mult: 2.2, about: "As long and deep as the format allows. The most AI requests." },
};
export const LEVELS = {
  project: { label: "Undergraduate project (B.Sc., B.A., HND)", mult: 0.7, library: 18, degree: "Bachelor's degree" },
  masters: { label: "Master's dissertation (M.Sc., M.A., MBA, M.Ed.)", mult: 1, library: 32, degree: "Master's degree" },
  phd: { label: "Doctoral thesis (Ph.D.)", mult: 1.5, library: 55, degree: "Doctor of Philosophy" },
};
export const QUALITIES = {
  standard: { label: "Standard", effort: "medium", expand: false, review: false },
  high: { label: "High: deeper reasoning and a second look at short sections", effort: "high", expand: true, review: false },
  max: { label: "Maximum: high, plus an examiner's read of every chapter", effort: "high", expand: true, review: true },
};

export const STRUCTURES = {
  "ng-thesis": { kind: "thesis", label: "Nigerian thesis, dissertation or project (Chapters 1 to 5)", about: "The layout Nigerian universities and the NUC expect: preliminary pages, five chapters, references and appendices." },
  "intl-thesis": { kind: "thesis", label: "International thesis (Introduction to Conclusion)", about: "The UK / US / Commonwealth layout with a Discussion chapter and a declaration of originality." },
  "article": { kind: "article", label: "Journal article (IMRaD)", about: "An original research article: Abstract, Introduction, Methods, Results, Discussion, Conclusion and the declarations journals ask for." },
  "review-article": { kind: "article", label: "Review article (narrative or systematic)", about: "A literature or systematic review: search strategy, selection, synthesis, discussion." },
  "short-article": { kind: "article", label: "Short communication / research letter", about: "A brief report of about 2,500 words with a short Introduction, Methods, Results and Discussion." },
};
export const defaultStructure = (kind) => (kind === "journal" || kind === "publication" ? "article" : "ng-thesis");

const S = (n, title, words, guide) => ({ n, title, words, guide });

/* ---------- the Nigerian layout ---------- */
const ngChapters = (level) => {
  const phd = level === "phd", project = level === "project";
  return [
    { key: "ch1", title: "Chapter One: Introduction", sections: [
      S("1.1", "Background to the study", 520, "Open broad (the field worldwide and in Africa), narrow to Nigeria and to the exact problem area, with cited evidence. End by leading into the problem."),
      S("1.2", "Statement of the problem", 380, "The gap or problem, the evidence it exists (cited, with figures only if a source gives them), who it affects and what follows if nothing is done. End by justifying this study."),
      S("1.3", "Aim and objectives of the study", 260, "One overall aim and 3 to 5 numbered, measurable specific objectives that match the research questions and chapters."),
      S("1.4", "Research questions", 160, "One question for each objective, numbered."),
      S("1.5", "Research hypotheses", 170, "Null hypotheses (H01, H02 …) in testable form for a quantitative study. For a qualitative or mixed design say which questions are explored without hypotheses."),
      S("1.6", "Significance of the study", 320, "Who benefits and how: the discipline, practitioners, policy makers (name real Nigerian bodies where fitting), the community and future researchers."),
      S("1.7", "Scope and delimitation of the study", 260, "The content, population, place (Nigerian state, zone or institution) and period covered, and what the study leaves out on purpose."),
      S("1.8", "Operational definition of terms", 240, "Define each key term as the study uses it, in a short list."),
      ...(project ? [] : [S("1.9", "Organisation of the study", 150, "One short paragraph on what each chapter does.")]),
    ] },
    { key: "ch2", title: "Chapter Two: Literature Review", themed: true, sections: [
      S("2.1", "Introduction", 160, "What the chapter covers and how it is organised."),
      S("2.2", "Conceptual review", 950, "Each key concept: definitions from different authors (cited), dimensions, measurement, and how the concept is used in this study. One short subsection per concept."),
      S("2.3", "Theoretical framework", 760, "Two or three theories that fit the study: origin, main ideas, criticisms, and how each underpins this study's variables."),
      S("2.4", "Empirical review", 2400, "THEMES: studies reviewed theme by theme (not one source at a time), with findings, methods, context and limits, and what each theme still leaves open."),
      S("2.5", "Conceptual framework", 300, "Describe the framework that links the study's variables, with the relationships and a Figure 2.1 caption."),
      S("2.6", "Summary of the review and gap in the literature", 420, "What the literature agrees on, where it conflicts, and the specific gap (population, place, method, variable or time) this study fills."),
    ] },
    { key: "ch3", title: "Chapter Three: Research Methodology", sections: [
      S("3.1", "Introduction", 110, "A short orientation to the chapter."),
      S("3.2", "Research design", 360, "The design and why it suits the objectives, with the philosophy or approach (positivist, interpretivist, pragmatic) and citations to methods texts."),
      S("3.3", "Population of the study", 220, "The target population, its size or source, and where in Nigeria it is."),
      S("3.4", "Sample size and sampling technique", 380, "How the sample size was fixed (a formula such as Yamane or Cochran with the working shown, or a justified qualitative sample) and the sampling technique."),
      S("3.5", "Instrument and sources of data", 380, "Primary and secondary sources; the instrument and its sections, scales and items."),
      S("3.6", "Validity and reliability of the instrument", 320, "How validity was established (face, content, expert review) and reliability (pilot, Cronbach's alpha or inter-rater checks)."),
      S("3.7", "Method of data collection", 260, "The procedure step by step, who collected data, the period, response and follow-up."),
      S("3.8", "Method of data analysis", 380, "The statistical or qualitative techniques, the software, and the model specification where there is one."),
      S("3.9", "Ethical considerations", 280, "Approval, informed consent, confidentiality and anonymity, voluntary participation, data protection (the Nigeria Data Protection Act 2023) and AI-use disclosure."),
    ] },
    { key: "ch4", title: "Chapter Four: Data Presentation, Analysis and Discussion of Findings", data: true, sections: [
      S("4.1", "Introduction and data description", 300, "The data analysed, the response or sample and the profile of respondents or the dataset."),
      S("4.2", "Presentation of results", 520, "Tables and figures with numbered captions, each followed by a plain reading of what it shows."),
      S("4.3", "Analysis by research question", 950, "Each research question answered in turn from the results."),
      S("4.4", "Testing of hypotheses", 420, "Each hypothesis tested with the statistic, the decision and the reasoning."),
      S("4.5", "Discussion of findings", 950, "Each finding set against the literature of Chapter Two: agreement, difference and likely reasons, in the Nigerian context."),
    ] },
    { key: "ch5", title: "Chapter Five: Summary, Conclusion and Recommendations", sections: [
      S("5.1", "Introduction", 90, "A short orientation."),
      S("5.2", "Summary of the study", 330, "The problem, aim, objectives, method and scope in brief."),
      S("5.3", "Summary of findings", 380, "The main findings, each tied to its objective, with the key numbers from Chapter Four only."),
      S("5.4", "Conclusion", 300, "What the findings allow us to conclude, objective by objective."),
      S("5.5", "Recommendations", 380, "Specific, actionable recommendations for practice and policy, each tied to a finding and addressed to a named actor."),
      ...(project ? [] : [S("5.6", phd ? "Contribution to knowledge" : "Contribution to knowledge", phd ? 420 : 260, "What is new: theory, method, evidence or practice. Be precise and modest.")]),
      S(project ? "5.6" : "5.7", "Limitations of the study", 210, "Honest limits of design, data and generalisation."),
      S(project ? "5.7" : "5.8", "Suggestions for further studies", 210, "Specific next studies."),
    ] },
  ];
};
/* ---------- the international layout ---------- */
const intlChapters = (level) => [
  { key: "ch1", title: "Chapter 1: Introduction", sections: [
    S("1.1", "Background and context", 520, "From the broad field to the specific context, with cited evidence."),
    S("1.2", "Problem statement", 360, "The problem, its evidence and consequences, and the gap."),
    S("1.3", "Aim, objectives and research questions", 380, "One aim, numbered objectives and the research questions that answer them (and hypotheses where the design is quantitative)."),
    S("1.4", "Significance and contribution", 300, "Why the study matters and what it adds."),
    S("1.5", "Scope and delimitations", 240, "What is in and what is left out."),
    S("1.6", "Structure of the thesis", 150, "What each chapter does."),
  ] },
  { key: "ch2", title: "Chapter 2: Literature Review", themed: true, sections: [
    S("2.1", "Introduction", 140, "The chapter's purpose and organisation."),
    S("2.2", "Key concepts", 850, "Definitions, debates and measurement of each key concept."),
    S("2.3", "Theoretical framework", 700, "The theories that frame the study and how they apply."),
    S("2.4", "Review of empirical evidence", 2400, "THEMES: the studies synthesised theme by theme, with strengths and weaknesses of the evidence."),
    S("2.5", "Conceptual framework", 280, "The study's variables and how they connect."),
    S("2.6", "Synthesis and research gap", 400, "Where the evidence leaves a gap this study fills."),
  ] },
  { key: "ch3", title: "Chapter 3: Methodology", sections: [
    S("3.1", "Research philosophy and approach", 330, "Paradigm and approach, and why they fit the questions."),
    S("3.2", "Research design", 330, "The design and its justification."),
    S("3.3", "Participants and sampling", 380, "Population, sampling frame, technique and sample size with the calculation."),
    S("3.4", "Data collection instruments", 380, "The instruments and how they were developed."),
    S("3.5", "Procedure", 240, "How data were collected, step by step."),
    S("3.6", "Data analysis", 380, "Techniques, software and decision rules."),
    S("3.7", "Validity, reliability and trustworthiness", 300, "Rigour: validity and reliability, or credibility, transferability, dependability and confirmability."),
    S("3.8", "Ethical considerations", 260, "Approval, consent, confidentiality, data protection and AI-use disclosure."),
  ] },
  { key: "ch4", title: "Chapter 4: Results", data: true, sections: [
    S("4.1", "Data and sample description", 300, "The dataset or participants."),
    S("4.2", "Results", 1100, "Results in tables and figures with numbered captions and a plain reading of each, organised by research question."),
    S("4.3", "Hypothesis tests", 400, "Each test, its statistic and its decision."),
  ] },
  { key: "ch5", title: "Chapter 5: Discussion", sections: [
    S("5.1", "Summary of key findings", 350, "The main findings only, as numbers from Chapter 4."),
    S("5.2", "Interpretation in light of the literature", 1000, "Each finding set against the Chapter 2 literature."),
    S("5.3", "Implications for theory", 320, "What the findings mean for the theories used."),
    S("5.4", "Implications for practice and policy", 380, "Actionable implications for named audiences."),
    S("5.5", "Limitations", 240, "Honest limits."),
  ] },
  { key: "ch6", title: "Chapter 6: Conclusion", sections: [
    S("6.1", "Conclusions", 320, "Conclusions objective by objective."),
    S("6.2", "Contribution to knowledge", level === "phd" ? 420 : 260, "What is new."),
    S("6.3", "Recommendations", 320, "Specific recommendations."),
    S("6.4", "Future research", 220, "Specific next studies."),
  ] },
];
/* ---------- journal articles ---------- */
const articleChapters = (type) => {
  if (type === "short-article") return [
    { key: "intro", title: "Introduction", sections: [S("", "Introduction", 380, "The problem, the gap and the aim in one tight flow, with the key citations.")] },
    { key: "methods", title: "Methods", sections: [S("", "Methods", 480, "Design, participants or data, measures and analysis, with ethics approval in one sentence.")] },
    { key: "results", title: "Results", data: true, sections: [S("", "Results", 650, "The main results with one or two tables or figures.")] },
    { key: "discussion", title: "Discussion", sections: [S("", "Discussion", 700, "Principal findings, comparison with the literature, implications and limitations, ending with a one-sentence conclusion.")] },
  ];
  if (type === "review-article") return [
    { key: "intro", title: "Introduction", sections: [S("1.1", "Background", 380, "Why the topic matters and what is known."), S("1.2", "Rationale and objectives", 320, "Why a review is needed now, the review questions or objectives (PICO or PCC where it fits).")] },
    { key: "methods", title: "Methods", sections: [S("2.1", "Search strategy", 330, "Databases, dates, search strings and other sources, written so another researcher can repeat it."), S("2.2", "Eligibility criteria", 240, "Inclusion and exclusion criteria."), S("2.3", "Study selection and data extraction", 280, "How records were screened and data extracted (PRISMA 2020 flow)."), S("2.4", "Quality appraisal and synthesis", 280, "The appraisal tool and how studies were synthesised.")] },
    { key: "results", title: "Results", themed: true, sections: [S("3.1", "Study selection", 220, "The flow of records (give numbers only from the library; do not invent counts)."), S("3.2", "Characteristics of included studies", 380, "Design, setting, sample and year across the studies."), S("3.3", "Synthesis of findings", 1500, "THEMES: findings synthesised theme by theme with the studies that support each.")] },
    { key: "discussion", title: "Discussion", sections: [S("4.1", "Principal findings", 360, "The main answers to the review questions."), S("4.2", "Comparison with earlier reviews", 340, "How this review agrees or differs."), S("4.3", "Implications for practice, policy and research", 420, "What follows for practice, policy and future research."), S("4.4", "Strengths and limitations", 280, "Of the evidence and of the review.")] },
    { key: "conclusion", title: "Conclusion", sections: [S("5", "Conclusion", 250, "The answer in a few sentences.")] },
  ];
  return [
    { key: "intro", title: "Introduction", sections: [S("1.1", "Background", 380, "From the field to the specific problem with cited evidence."), S("1.2", "Gap, aim and contribution", 340, "The gap, the aim or research questions, and what the article adds.")] },
    { key: "lit", title: "Literature review and hypotheses", themed: true, optional: true, sections: [S("2", "Literature review", 900, "THEMES: the evidence theme by theme, ending with the hypotheses or propositions the study tests.")] },
    { key: "methods", title: "Methods", sections: [S("3.1", "Design and setting", 240, "Design, setting and period."), S("3.2", "Participants and sampling", 260, "Population, sampling and sample size with the justification."), S("3.3", "Measures and procedure", 320, "Instruments, validity and reliability, and procedure."), S("3.4", "Analysis", 240, "Techniques and software."), S("3.5", "Ethics", 150, "Ethical approval (name the committee if given), consent and data protection.")] },
    { key: "results", title: "Results", data: true, sections: [S("4", "Results", 1200, "Results in tables and figures with numbered captions, organised by research question or hypothesis.")] },
    { key: "discussion", title: "Discussion", sections: [S("5.1", "Principal findings", 320, "The main findings."), S("5.2", "Comparison with the literature", 560, "Each finding against earlier work."), S("5.3", "Implications", 320, "For theory, practice and policy."), S("5.4", "Strengths and limitations", 260, "Honest limits.")] },
    { key: "conclusion", title: "Conclusion", sections: [S("6", "Conclusion", 220, "What the study shows and what should happen next.")] },
  ];
};

/** The item list of one paper: [{ key, group: front|body|back, title, auto, sections }]. */
export function buildStructure({ structure, level = "masters", depth = "standard", wordLimit = 0, includeLit = true, titles = {} } = {}) {
  const id = STRUCTURES[structure] ? structure : "ng-thesis", info = STRUCTURES[id], article = info.kind === "article";
  const mult = (DEPTHS[depth]?.mult || 1) * (article ? 1 : (LEVELS[level]?.mult || 1));
  const front = [], back = [];
  let chapters;
  if (id === "ng-thesis") {
    chapters = ngChapters(level);
    front.push(
      { key: "titlepage", title: "Title page", auto: "template" }, { key: "declaration", title: "Declaration", auto: "template" },
      { key: "certification", title: "Certification", auto: "template" }, { key: "dedication", title: "Dedication", auto: "template" },
      { key: "acknowledgements", title: "Acknowledgements", auto: "template" }, { key: "abstract", title: "Abstract", auto: "ai" },
      { key: "contents", title: "Table of contents", auto: "toc" }, { key: "lists", title: "List of tables, figures and abbreviations", auto: "lists" });
    back.push({ key: "references", title: "References", auto: "refs" }, { key: "appendices", title: "Appendices", auto: "appendix" });
  } else if (id === "intl-thesis") {
    chapters = intlChapters(level);
    front.push({ key: "titlepage", title: "Title page", auto: "template" }, { key: "declaration", title: "Declaration of originality", auto: "template" },
      { key: "abstract", title: "Abstract", auto: "ai" }, { key: "acknowledgements", title: "Acknowledgements", auto: "template" },
      { key: "contents", title: "Contents", auto: "toc" }, { key: "lists", title: "List of tables, figures and abbreviations", auto: "lists" });
    back.push({ key: "references", title: "References", auto: "refs" }, { key: "appendices", title: "Appendices", auto: "appendix" });
  } else {
    chapters = articleChapters(id).filter((c) => !(c.optional && !includeLit));
    front.push({ key: "titlepage", title: "Title, authors and affiliations", auto: "template" }, { key: "abstract", title: "Abstract", auto: "ai" }, { key: "keywords", title: "Keywords and highlights", auto: "ai" });
    back.push({ key: "declarations", title: "Declarations", auto: "template" }, { key: "references", title: "References", auto: "refs" });
  }
  let body = chapters.map((c) => ({ ...c, group: "body", title: titles[c.key] || c.title, sections: c.sections.map((s) => ({ ...s, title: titles[`${c.key}.${s.n || s.title}`] || s.title })) }));
  // A word limit (articles): scale every section so the body adds up to it, leaving room for the abstract.
  if (wordLimit > 0 && article) {
    const total = body.reduce((n, c) => n + c.sections.reduce((m, s) => m + s.words, 0), 0), want = Math.max(800, wordLimit - 250);
    const k = want / total; body = body.map((c) => ({ ...c, sections: c.sections.map((s) => ({ ...s, words: Math.max(80, Math.round(s.words * k / 10) * 10) })) }));
  } else body = body.map((c) => ({ ...c, sections: c.sections.map((s) => ({ ...s, words: Math.max(80, Math.round(s.words * mult / 10) * 10) })) }));
  const items = [...front.map((f) => ({ ...f, group: "front" })), ...body, ...back.map((b) => ({ ...b, group: "back" }))];
  return { id, kind: info.kind, label: info.label, items, words: body.reduce((n, c) => n + c.sections.reduce((m, s) => m + s.words, 0), 0) };
}

/** Group a chapter's sections into writing batches of at most `cap` words (one AI request each). */
export function batchesOf(sections, cap = 1150) {
  const out = []; let cur = [], words = 0;
  for (const s of sections) {
    if (cur.length && words + s.words > cap) { out.push(cur); cur = []; words = 0; }
    cur.push(s); words += s.words;
  }
  if (cur.length) out.push(cur);
  return out;
}

/** About how many research AI requests a run will make (so the page can say so before it starts). */
export function estimateCalls(structure, { quality = "standard", web = false, search = true, themes = true, translate = false } = {}) {
  let n = 1; // the brief
  if (web) n += 1;
  for (const c of structure.items.filter((i) => i.group === "body")) {
    if (c.themed && themes) n += 1;
    const sections = c.themed ? c.sections.flatMap((s) => (/THEMES/.test(s.guide) ? [s, s, s, s, s] : [s])) : c.sections;
    n += batchesOf(sections.map((s) => ({ ...s, words: Math.min(s.words, 1150 / 1.4) }))).length;
    if (QUALITIES[quality]?.review) n += 1;
  }
  n += structure.items.filter((i) => i.auto === "ai").length;
  if (translate) n += 1;
  return n;
}

/** Where Write files a manuscript item: the slot ids of public/js/research/sections.js. */
export const SLOT_OF_KEY = { abstract: "abstract", titlepage: "front", declaration: "front", certification: "front", dedication: "front", acknowledgements: "front", keywords: "front", lists: "front", contents: "front", declarations: "back", references: "back", appendices: "back" };
