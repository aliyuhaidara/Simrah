// v2.33 Write: designated sections. Simrah's outputs used to land in the section list in the order they were made
// ("Deep literature search", "Autopilot draft", "Your research, built on the gap" between Introduction and Methodology).
// Now every item belongs to a designated place:
//   - a section of the paper (Abstract, Introduction, Literature review, ... Conclusion), in paper order; or
//   - one of Simrah's resource shelves (Literature and searches, Plans and proposals, Whole-paper drafts, Other material).
// `data.slot` records where an item was filed (by Simrah when it saves, or by the researcher); items made before
// this update are read from their title and shape. The researcher's own sections always stay in the paper.

// v2.77 one list for both layouts: the Nigerian five-chapter thesis (front pages, Chapters 1 to 5 with Summary,
// Conclusion and Recommendations as Chapter Five, References, Appendices) and the international thesis or journal
// article (IMRaD, Discussion before Conclusion, Declarations). The first matching row wins, so the more specific
// titles come first: "Chapter Five: Summary, Conclusion and Recommendations" is a conclusion, not a discussion, and a
// plain "Recommendations" section is its own place. The list is in paper order.
export const PAPER_SLOTS = [
  ["front", "Title page and front pages", /^(title page|cover page|declaration( of (originality|authorship))?|certification|approval( page)?|dedication|acknowledg(e)?ments?|preface|table of contents|contents|list of (tables|figures|abbreviations|acronyms|plates)|abbreviations|operational definition)\b/i],
  ["abstract", "Abstract", /\babstract\b|executive summary/i],
  ["introduction", "Introduction", /\bintro(duction)?\b|\bbackground\b|chapter\s*(1|one)\b|statement of the problem|\bcontext\b|aim and objectives|research questions?|significance of the study|scope and delimitation/i],
  ["literature", "Literature review", /literature review|\blit\.? review|review of (the )?(related )?literature|related (work|literature)|empirical review|chapter\s*(2|two)\b/i],
  ["framework", "Theoretical framework", /(theoretical|conceptual)( and (theoretical|conceptual))? framework|\bframework\b/i],
  ["methodology", "Methodology", /\bmethod(s|ology)?\b|research design|chapter\s*(3|three)\b|data collection|population and sampl|ethical considerations/i],
  ["results", "Results", /\bresults?\b|\bfindings\b|data (presentation|analysis)|chapter\s*(4|four)\b/i],
  ["discussion", "Discussion", /^(?!.*(conclusion|summary|recommendation)).*\bdiscussion\b/i],
  ["conclusion", "Summary and conclusion", /\bconclusions?\b|summary (of|and|,)|chapter\s*(5|five|6|six)\b/i],
  ["recommendations", "Recommendations and contribution", /recommendations?|contributions? to knowledge|suggestions? for (further|future)|implications/i],
  ["limitations", "Limitations and future research", /\blimitations?\b|future research|future work/i],
  ["declarations", "Declarations", /^declarations$|ethics (approval|statement)|funding|conflicts? of interest|competing interests?|data availability|author contributions?|use of ai/i],
  ["references", "References", /^(references?|bibliography|works cited|reference list)\b/i],
  ["appendices", "Appendices", /^(appendi(x|ces)|annex(e|es|ure)?)\b/i],
];
export const RESOURCE_SHELVES = [
  ["search", "Literature and searches", "search", /deep (literature )?search|scoping|search strategy|literature (search|map|scan)|state of (the )?(knowledge|evidence)|compare my sources|weigh the evidence|claim|related papers/i],
  ["gap", "Gaps and study design", "target", /gap|built on the gap|your research, built|research question|topic/i],
  ["plan", "Plans and proposals", "list", /proposal|plan|outline|objectives|timeline|budget|sampling|ethics|strategy|data management/i],
  ["whole", "Whole-paper drafts", "bolt", /autopilot|pipeline|full (draft|paper)|thesis draft|chapters? 1/i],
  ["other", "Other Simrah material", "sparkle", null],
];
export const SLOT_IDS = new Set([...PAPER_SLOTS.map((s) => s[0]), ...RESOURCE_SHELVES.map((s) => s[0])]);
const paperIds = new Set(PAPER_SLOTS.map((s) => s[0]));
export const slotLabel = (id) => (PAPER_SLOTS.find((s) => s[0] === id) || RESOURCE_SHELVES.find((s) => s[0] === id) || [])[1] || "";
export const headings = (body) => [...String(body || "").matchAll(/^#{1,3}\s+(.+)$/gm)].map((m) => m[1].trim());

/** The slot of one item: where it is filed (paper section or resource shelf). */
export function slotOf(item) {
  const saved = item?.data?.slot;
  if (saved && SLOT_IDS.has(saved)) return saved;
  const title = String(item?.title || "");
  // The researcher's own sections are always part of the paper.
  if (item?.author === "learner") return PAPER_SLOTS.find(([, , re]) => re.test(title))?.[0] || "own";
  const hs = headings(item?.body).filter((x) => x.length < 90);
  const multi = hs.filter((x) => PAPER_SLOTS.some(([, , re]) => re.test(x))).length >= 3 || hs.length >= 6;
  if (multi || /autopilot|pipeline|full proposal|research proposal/i.test(title)) return /proposal/i.test(title) && !/autopilot/i.test(title) ? "plan" : "whole";
  const direct = PAPER_SLOTS.find(([, , re]) => re.test(title));
  if (direct && !/(search|proposal|plan|outline|gap)/i.test(title)) return direct[0];
  for (const [id, , , re] of RESOURCE_SHELVES) if (re && re.test(title)) return id;
  return direct ? direct[0] : "other";
}
export const inPaper = (item) => paperIds.has(slotOf(item)) || slotOf(item) === "own";

/** Paper sections in the researcher's own order, but with any unordered Simrah section placed by its slot. */
export function paperSections(all) { return all.filter(inPaper); }
export function resourceShelves(all) {
  const res = all.filter((i) => !inPaper(i));
  return RESOURCE_SHELVES.map(([id, label, ic]) => ({ id, label, ic, items: res.filter((i) => slotOf(i) === id) })).filter((s) => s.items.length);
}

/** Split a long Simrah draft into [{ title, slot, body }] by its headings. Text before the first heading is dropped when empty. */
export function splitByHeadings(body) {
  const lines = String(body || "").split("\n"), out = [];
  let cur = null;
  const flush = () => { if (cur && cur.body.trim()) out.push({ ...cur, body: cur.body.trim() }); };
  // Use the shallowest heading level that actually splits the text into 2+ parts.
  const levels = [1, 2, 3].filter((l) => lines.filter((x) => new RegExp(`^#{${l}}\\s+\\S`).test(x)).length >= 2);
  const lvl = levels[0] || 2;
  const re = new RegExp(`^#{${lvl}}\\s+(.+)$`);
  for (const line of lines) {
    const m = re.exec(line);
    if (m) { flush(); const title = m[1].replace(/\*+/g, "").trim(); cur = { title, slot: PAPER_SLOTS.find(([, , r]) => r.test(title))?.[0] || "own", body: "" }; }
    else if (cur) cur.body += line + "\n";
  }
  flush();
  return out;
}
