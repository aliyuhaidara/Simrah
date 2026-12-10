// The practical-lab catalogue: which practicals each subject has, for which exam bodies, and the wording for each.
// Pure data and functions (no DOM), so the browser hub and the tests use the same source of truth.
import { TIERS, pick } from "./labs-core.js";
import * as science from "./labs-science.js";
import * as skills from "./labs-skills.js";
import * as humanities from "./labs-humanities.js";

export { TIERS };
export const EXAM_LABEL = { bece: "BECE", waec: "WAEC", neco: "NECO", jamb: "JAMB", ijmb: "IJMB" };
export const examLabel = (tier) => EXAM_LABEL[tier] || String(tier || "").toUpperCase();

const SAFE = {
  chem: "Wear eye protection, never taste or directly smell chemicals, wash your hands afterwards and follow your teacher’s instructions.",
  bio: "Wear gloves where needed, never taste specimens or reagents, wash your hands afterwards and follow your teacher’s instructions.",
  phys: "Keep water away from electrical equipment, use low voltages only, clamp stands securely and follow your teacher’s instructions.",
  field: "Work in pairs, keep away from deep or fast water and follow your teacher’s field-work instructions.",
  farm: "Wear gloves and boots where needed, wash your hands after handling soil or animals and store tools safely.",
  work: "Wear protective equipment, keep tools sharp and stored safely, and follow your teacher’s workshop rules.",
  food: "Wash your hands, keep raw and cooked food apart, take care with heat and sharp tools, and mind allergies.",
  care: "Wash your hands, follow product labels, never share applicators and stop at once if skin is irritated.",
  elec: "Switch off and disconnect power before touching a circuit, use low-voltage supplies only and never open a swollen battery.",
  safe: "Follow your teacher’s instructions and the school rules, and work carefully with a partner.",
};

const pool = (...lists) => lists.flat();
const COMMERCE = humanities.commercial;
const t = (list, ...titles) => pick(list, ...titles);

/** Each family is one group of related subjects: its kind of work, safety line and practicals (the first is the main one). */
export const FAMILIES = {
  physics: { type: "lab", safety: SAFE.phys, specs: science.physics },
  chemistry: { type: "lab", safety: SAFE.chem, specs: science.chemistry },
  biology: { type: "lab", safety: SAFE.bio, specs: science.biology },
  basic: { type: "lab", safety: SAFE.chem, specs: science.basicScience },
  agriculture: { type: "lab", safety: SAFE.farm, specs: science.agriculture },
  geography: { type: "lab", safety: SAFE.field, specs: science.geography },
  livestock: { type: "skills", safety: SAFE.farm, specs: skills.livestock },
  horticulture: { type: "skills", safety: SAFE.farm, specs: skills.horticulture },
  digital: { type: "skills", safety: SAFE.elec, specs: skills.digital },
  technical: { type: "skills", safety: SAFE.work, specs: skills.technical },
  basicTech: { type: "skills", safety: SAFE.work, specs: [...skills.basicTech, skills.technical[1]] },
  home: { type: "skills", safety: SAFE.food, specs: skills.home },
  art: { type: "skills", safety: SAFE.safe, specs: skills.art },
  music: { type: "skills", safety: SAFE.safe, specs: skills.music },
  health: { type: "skills", safety: SAFE.safe, specs: skills.health },
  personalCare: { type: "skills", safety: SAFE.care, specs: skills.personalCare },
  fashion: { type: "skills", safety: SAFE.work, specs: skills.fashion },
  hardware: { type: "skills", safety: SAFE.elec, specs: skills.hardware },
  solar: { type: "skills", safety: SAFE.elec, specs: skills.solar },
  officePractice: { type: "skills", safety: SAFE.safe, specs: pool(t(skills.digital, "Keyboarding speed and accuracy"), t(COMMERCE, "Petty cash book (imprest system)", "Business documents: invoice calculation", "Cash book: receipts, payments and balance")) },
  mathematics: { type: "study", safety: SAFE.safe, specs: humanities.mathematics },
  furtherMathematics: { type: "study", safety: SAFE.safe, specs: [...humanities.furtherMathematics, ...humanities.mathematics] },
  accounting: { type: "study", safety: SAFE.safe, specs: t(COMMERCE, "Ledger accounts to trial balance", "Cash book: receipts, payments and balance", "Petty cash book (imprest system)", "Break-even analysis") },
  commerce: { type: "study", safety: SAFE.safe, specs: t(COMMERCE, "Business documents: invoice calculation", "Market survey: tally and percentages", "Cash book: receipts, payments and balance") },
  marketing: { type: "study", safety: SAFE.safe, specs: t(COMMERCE, "Market survey: tally and percentages", "Demand schedule survey", "Business documents: invoice calculation") },
  economics: { type: "study", safety: SAFE.safe, specs: t(COMMERCE, "Demand schedule survey", "Market survey: tally and percentages", "Break-even analysis") },
  businessStudies: { type: "study", safety: SAFE.safe, specs: t(COMMERCE, "Class shop: revenue, cost and profit", "Petty cash book (imprest system)", "Market survey: tally and percentages") },
  businessManagement: { type: "study", safety: SAFE.safe, specs: t(COMMERCE, "Break-even analysis", "Market survey: tally and percentages", "Demand schedule survey", "Cash book: receipts, payments and balance") },
  english: { type: "study", safety: SAFE.safe, specs: humanities.english },
  languages: { type: "study", safety: SAFE.safe, specs: humanities.languages },
  literature: { type: "study", safety: SAFE.safe, specs: humanities.literature },
  government: { type: "study", safety: SAFE.safe, specs: t(humanities.civics, "Mock election: counting ballots and results", "Majority rules: calculating two-thirds", "Community survey on a civic issue") },
  civics: { type: "study", safety: SAFE.safe, specs: t(humanities.civics, "Community survey on a civic issue", "Mock election: counting ballots and results", "Majority rules: calculating two-thirds") },
  history: { type: "study", safety: SAFE.safe, specs: humanities.history },
  religion: { type: "study", safety: SAFE.safe, specs: t(humanities.religion, "Scripture study and reading plan") },
  islamic: { type: "study", safety: SAFE.safe, specs: t(humanities.religion, "Wudu (ablution) steps and recitation practice") },
  geology: { type: "lab", safety: SAFE.field, specs: humanities.geology },
  sociology: { type: "study", safety: SAFE.safe, specs: humanities.sociology },
};

/** Curriculum subject id → family. Every subject in the curriculum (and the IJMB-only ones) is listed here. */
const BY_ID = {
  "english-studies": "english", "english-language": "english", mathematics: "mathematics", "further-mathematics": "furtherMathematics",
  "basic-science": "basic", "basic-technology": "basicTech", physics: "physics", chemistry: "chemistry", biology: "biology",
  "agricultural-science": "agriculture", "social-studies": "civics", "civic-education": "civics", "citizenship-heritage-studies": "civics",
  history: "history", geography: "geography", economics: "economics", government: "government", "literature-in-english": "literature",
  "business-studies": "businessStudies", "financial-accounting": "accounting", commerce: "commerce", marketing: "marketing",
  "office-practice": "officePractice", "digital-technologies": "digital", "computer-studies": "digital", "data-processing": "digital",
  "technical-drawing": "technical", "home-economics": "home", "food-and-nutrition": "home", "catering-craft": "home",
  "physical-health-education": "health", "cultural-creative-arts": "art", "visual-arts": "art", music: "music",
  crs: "religion", irs: "islamic", french: "languages", hausa: "languages", igbo: "languages", yoruba: "languages", arabic: "languages",
  "solar-pv": "solar", "fashion-design": "fashion", "livestock-farming": "livestock", "beauty-cosmetology": "personalCare",
  "computer-hardware-gsm": "hardware", horticulture: "horticulture",
  "business-management": "businessManagement", sociology: "sociology", geology: "geology",
};

/** Names for subjects that are not in the curriculum list (custom or renamed ones). */
const BY_NAME = [
  [/basic science|intermediate science/, "basic"], [/further math/, "furtherMathematics"], [/mathematic/, "mathematics"],
  [/physics/, "physics"], [/chemistry/, "chemistry"], [/biology/, "biology"],
  [/livestock|animal husbandry|fishery/, "livestock"], [/horticulture/, "horticulture"], [/agric|crop production/, "agriculture"],
  [/geolog/, "geology"], [/geography/, "geography"], [/computer hardware|gsm/, "hardware"], [/solar/, "solar"],
  [/computer|digital|data processing|ict/, "digital"], [/office practice|typewriting|shorthand/, "officePractice"],
  [/technical drawing/, "technical"], [/basic technology|woodwork|metalwork|workshop/, "basicTech"],
  [/food and nutrition|home economics|home management|catering|foods/, "home"], [/fashion|garment|clothing|textile/, "fashion"],
  [/beauty|cosmetology/, "personalCare"], [/visual art|fine art|creative art|art/, "art"], [/music/, "music"],
  [/physical|health education/, "health"], [/accounting|bookkeeping/, "accounting"], [/commerce/, "commerce"], [/marketing/, "marketing"],
  [/business management/, "businessManagement"], [/business studies|entrepreneur/, "businessStudies"], [/economics/, "economics"],
  [/sociology/, "sociology"], [/government/, "government"], [/civic|social studies|citizenship/, "civics"], [/history/, "history"],
  [/literature/, "literature"], [/islamic|irs|arabic studies/, "islamic"], [/christian|crs|bible/, "religion"],
  [/english/, "english"], [/french|hausa|igbo|yoruba|arabic|language/, "languages"],
];

export function familyFor(subject) {
  const id = String(subject?.id || "").toLowerCase();
  if (BY_ID[id]) return BY_ID[id];
  const name = `${id} ${subject?.name || ""}`.toLowerCase();
  const hit = BY_NAME.find(([pattern]) => pattern.test(name));
  return hit ? hit[1] : null;
}

/** The exam bodies a subject is examined by, in a fixed order. Subjects with no listed exam fall back to their stage. */
export function tiersFor(subject = {}, profile = {}) {
  const have = new Set((Array.isArray(subject.exams) ? subject.exams : []).map((x) => String(x).toLowerCase()).filter((x) => TIERS.includes(x)));
  if (subject.ijmb || subject.stage === "ijmb") have.add("ijmb");
  if (subject.jamb?.length) have.add("jamb");
  if (!have.size) (subject.stage === "junior" ? ["bece"] : subject.stage === "ijmb" ? ["ijmb"] : ["waec", "neco"]).forEach((x) => have.add(x));
  const ordered = TIERS.filter((x) => have.has(x));
  const mine = (Array.isArray(profile.exams) ? profile.exams : []).map((x) => String(x).toLowerCase()).find((x) => ordered.includes(x));
  return mine ? [mine, ...ordered.filter((x) => x !== mine)] : ordered;
}

/** The practicals for one family and exam body (the first is the main one). Never empty for a known family. */
export function specsFor(family, tier) {
  const all = FAMILIES[family]?.specs || [];
  const mine = all.filter((spec) => !spec.tiers || spec.tiers.includes(tier));
  return mine.length ? mine : all;
}

/** Titles of every practical a subject has (the admin video manager uses these as topics). */
export function practicalTitlesFor(subject) {
  const family = familyFor(subject);
  return family ? FAMILIES[family].specs.map((spec) => spec.title) : [];
}

export const VOCAB = {
  lab: { apparatus: "Apparatus", table: "Observation table", calc: "Exam-style calculation", visual: "Setup illustration", procedure: "Visual procedure", eyebrow: "PRACTICALS & VIRTUAL LAB" },
  skills: { apparatus: "Tools & materials", table: "Practice record", calc: "Key rule or formula", visual: "Task illustration", procedure: "Step-by-step method", eyebrow: "PRACTICAL SKILLS LAB" },
  study: { apparatus: "Materials & resources", table: "Data record", calc: "Key formula or method", visual: "Activity illustration", procedure: "Step-by-step method", eyebrow: "APPLIED PRACTICE LAB" },
};

export const SUBHEADING = {
  lab: { bece: "Visual stations · basic science foundations", waec: "Alternative-to-practical sheets · observation tables · calculations", neco: "Alternative-to-practical sheets · observation tables · calculations", jamb: "Fast diagram recognition · spot the practical error", ijmb: "Advanced methods · repeated data · deeper analysis" },
  skills: { bece: "Foundation skills · tools, safety and simple records", waec: "Practical test preparation · method, record and evaluation", neco: "Practical test preparation · method, record and evaluation", jamb: "Recognising tools, stages and common faults", ijmb: "Advanced practical · planning, data and evaluation" },
  study: { bece: "Guided activities · simple data and explanations", waec: "Applied tasks · tables, formulae and explanations", neco: "Applied tasks · tables, formulae and explanations", jamb: "Quick application · tables, graphs and inference", ijmb: "Advanced application · data, evidence and evaluation" },
};

export const FRAME = {
  lab: {
    bece: "Foundation station: identify each apparatus, state its function, follow a labelled visual sequence, and record simple observations using correct units.",
    waec: "Alternative to practical: inspect the setup, tabulate readings with units, identify the end point or trend, show working, and state precautions and sources of error.",
    neco: "Alternative to practical: inspect the setup, tabulate readings with units, identify the end point or trend, show working, and state precautions and sources of error.",
    jamb: "Timed recognition: read the diagram, identify the instrument or variable, spot an incorrect setup, and choose the safest accurate next step.",
    ijmb: "Advanced IJMB workflow (Practical Paper III): plan controlled repeats, record raw and processed data with units, plot an appropriate graph, determine its gradient, discuss uncertainty, and interpret the result.",
  },
  skills: {
    bece: "Foundation practical: name each tool or material, follow the safe sequence, record simple measurements with units, and check your finished work.",
    waec: "Practical test: plan the work, carry out each stage in order, record measurements or scores, and evaluate the finished product against the specification.",
    neco: "Practical test: plan the work, carry out each stage in order, record measurements or scores, and evaluate the finished product against the specification.",
    jamb: "Timed recognition: identify tools, stages and common faults from a description or diagram, and choose the correct next step or best practice.",
    ijmb: "Advanced practical: design a controlled procedure, record reliable data, analyse it and evaluate the method and its limitations.",
  },
  study: {
    bece: "Guided activity: collect or read simple data, record it in a table, calculate a result and explain it in your own words.",
    waec: "Applied task: use the data given, show your working in a table, state the formula, and explain the result with correct terms and units.",
    neco: "Applied task: use the data given, show your working in a table, state the formula, and explain the result with correct terms and units.",
    jamb: "Quick application: interpret a table or graph, apply the formula and select the correct inference.",
    ijmb: "Advanced application: handle data critically, evaluate sources of error or bias, and justify conclusions with evidence.",
  },
};

/** Four written questions for the exam drill, in the style of the chosen exam body. */
export function drillTasks(type, tier, title) {
  const lab = type === "lab";
  if (tier === "ijmb") return [
    `Describe a suitable design for ${title}. Identify the independent, dependent and controlled variables, and explain how you would obtain reliable data.`,
    `Record at least five readings or observations in a correctly headed table with units. State how you would repeat them and calculate a mean.`,
    `Choose suitable axes for the data, describe how to plot the graph, and explain how its gradient or intercept answers the question.`,
    `Evaluate the likely uncertainty and two sources of systematic error. Propose specific improvements and interpret the expected trend.`,
  ];
  if (tier === "jamb") return [
    `From the illustration for ${title}, identify the ${lab ? "apparatus" : "tools or materials"} and state what each is used for or measures.`,
    `Explain how you would arrange or carry out the task so that the result is valid. Name one incorrect arrangement and its likely effect.`,
    `State the observation, measurement or record you would make and give its appropriate unit.`,
    `Describe one error that could occur and the correction you would make.`,
  ];
  if (tier === "bece") return [
    `Name four ${lab ? "pieces of apparatus" : "tools or materials"} needed for ${title} and state the use of each.`,
    `Write the steps you would follow to carry out the activity safely.`,
    `Draw or describe the table you would use to record the results. State what you expect to find.`,
    `Give one safety precaution and explain why it is important.`,
  ];
  return [
    `You are given the ${lab ? "apparatus" : "tools and materials"} for ${title}. Describe the complete procedure and state how you would take each reading or measurement accurately.`,
    `Prepare a results table with suitable headings and units. Record or describe at least four readings or entries.`,
    `Show how you would use the results to calculate the required quantity. Write the formula, substitute values with units, and show the final result.`,
    `State two precautions, identify a likely source of error, and explain how you would improve the reliability of the result.`,
  ];
}

/** The kind of practical a subject has: "lab" (apparatus), "skills" (tools and materials) or "study" (data and applied tasks). */
export function typeFor(subject) {
  const family = familyFor(subject);
  return family ? FAMILIES[family].type : null;
}

/**
 * What a good answer to drill question `index` (0-3) contains, built from the practical's own data so the guide is specific.
 * `safety` is the family's safety line. Each item is one sentence the learner can tick off against their answer.
 */
export function markingGuide(spec, tier, index, safety = "") {
  const cols = (spec.columns || []).join(", ");
  const tail = (list, n) => (list || []).slice(0, n);
  const apparatus = `Apparatus or materials named: ${(spec.apparatus || []).join(", ")}.`;
  const steps = (spec.steps || []).map((s, i) => `${i + 1}. ${s}`);
  const table = `Table headed with units: ${cols}.`;
  const formula = `Formula and working: ${spec.formula}`;
  const error = `Error and improvement: ${spec.error}`;
  if (tier === "ijmb") return [
    [`Independent, dependent and controlled variables identified for “${spec.title}”.`, "Repeats planned, with a mean taken, to improve reliability.", apparatus],
    [table, "At least five readings, to a sensible and consistent precision, with repeats and a mean."],
    [`Axes chosen: ${spec.yLabel} against ${spec.xLabel}, with a scale that uses most of the grid.`, "Gradient or intercept linked to the quantity being found.", formula],
    [error, ...tail(spec.observation, 1), "Specific improvements, for example more repeats, a finer instrument or a control."],
  ][index] || [];
  if (tier === "jamb") return [
    [apparatus, "The use of each item, or the quantity it measures."],
    ["A valid arrangement, and one wrong arrangement with its effect.", ...tail(steps, 2)],
    [`The record to make: ${cols}.`, "The correct unit for each column."],
    [error],
  ][index] || [];
  if (tier === "bece") return [
    [apparatus, "A use stated for each of four items."],
    ["Steps in a sensible order, starting with safety and ending with a record.", ...tail(steps, 3)],
    [table, ...tail(spec.observation, 1)],
    [safety || "One precaution and the reason for it.", error],
  ][index] || [];
  return [
    ["The full procedure in order, with each reading taken carefully:", ...steps],
    [table, "At least four readings or entries, with consistent decimal places."],
    [formula, "Values substituted with units, then the final answer with its unit."],
    [error, ...tail((spec.observation || []).slice(1), 1), "One precaution and one way to make the result more reliable."],
  ][index] || [];
}
