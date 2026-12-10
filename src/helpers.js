import { completeJsonFull } from "./engine/ai.js";
import { readProfile } from "./engine/profile.js";
import { persona, spend } from "./future.js";
import { getSetting, putSetting } from "./settings.js";
import { randomUUID } from "node:crypto";

/*
 * v1.15 Simrah Helpers: ready-made helpers for the rest of a learner's life (letters, applications, money, health,
 * time and decisions), the way general AI chat apps offer "an assistant for everything", but already knowing who the
 * learner is, so they never have to explain themselves. Each answer is a few short sections, written once and not
 * stored. Every helper counts towards the same 8 new pieces a day as the My Path toolkit (future.js spend).
 *
 * A helper has: the area it sits in, who sees it (`for`, the studio groups from persona()), the fields it asks for,
 * the prompt, the JSON keys it wants back, and `view`, which turns the reply into sections the page draws:
 *   { title, kind: "text" | "list" | "steps" | "copy" | "table" | "warn", body?, items?, head?, rows? }
 */
export const AREAS = [
  { id: "study", name: "Study and research", icon: "book" },
  { id: "write", name: "Letters and applications", icon: "mail" },
  { id: "money", name: "Money and business", icon: "trend" },
  { id: "life", name: "Health, time and decisions", icon: "heart" },
  { id: "law", name: "Law and your rights", icon: "scale" },
];

const ALL = ["work", "campus", "school"];
export const HELPERS = {
  assignment: {
    area: "study", name: "Assignment and research planner", for: ALL, max: 6000,
    fields: { text: "The assignment question or brief", extra: "When is it due?" },
    ask: (b, who) => `Plan this assignment, term paper or research task for ${who}${b.extra ? `. It is due: ${b.extra}` : ""}. Guide them to do it well themselves; never write it for them.\n<brief>\n${b.text}\n</brief>`,
    schema: `{"whatTheyWant": "2 sentences: what the question is really asking and what the marker will look for", "plan": [{"step": "a step, in order", "when": "a day or date to finish it by, worked back from the due date, or an empty string"}], "outline": ["the sections or headings their answer should have"], "sources": ["where to look and what to search for"], "pitfalls": ["mistakes that lose marks"], "honestAi": "one or two sentences on using AI honestly for this"}
4–8 plan steps.`,
    view: (r) => [text("What they want", r.whatTheyWant), steps("Your plan", r.plan, (x) => [x.step, x.when]), list("Outline", r.outline), list("Where to look", r.sources), warn("Avoid", r.pitfalls), note(r.honestAi)],
  },
  letter: {
    area: "write", name: "Letter and email writer", for: ALL, max: 3000,
    fields: { text: "What do you need to say, and to whom?", extra: "How should it sound?", extraPh: "e.g. polite and firm, very formal, friendly" },
    ask: (b, who) => `Write a letter or email for ${who}. What they need, in their words:\n${b.text}\n${b.extra ? `How it should sound: ${b.extra}\n` : ""}Write it the way a respected Nigerian professional would: clear, polite and to the point. Use [placeholders] for names, dates and numbers they haven't given; never invent them.`,
    schema: `{"subject": "a subject line, or an empty string for a printed letter", "letter": "the full letter or email, ready to send", "short": "a short version to send by WhatsApp or SMS", "tips": ["what to check or attach before sending"]}`,
    view: (r) => [copy("Subject", r.subject), copy("Your letter", r.letter), copy("Short version for WhatsApp", r.short), list("Before you send", r.tips)],
  },
  application: {
    area: "write", name: "Scholarships, admissions and grants", for: ALL, max: 6000,
    fields: { text: "The opportunity, and a little about you", extra: "Deadline (optional)" },
    ask: (b, who) => `Help ${who} apply for this scholarship, admission, fellowship, grant or programme${b.extra ? ` (deadline: ${b.extra})` : ""}. The opportunity and their background, in their words:\n${b.text}\nUse only facts they gave; put [placeholders] where something is missing. It must sound like them, not like AI.`,
    schema: `{"fit": "2 sentences: how strong a fit they are and why", "statement": "a tailored personal statement or motivation letter, 300–450 words, in their voice", "documents": ["documents they will probably need"], "timeline": [{"step": "what to do", "when": "when to do it, worked back from the deadline, or an empty string"}], "interview": ["questions they may be asked if shortlisted"], "watchOut": ["scam signs or common reasons applications fail"]}`,
    view: (r) => [text("How you fit", r.fit), copy("Your statement", r.statement), list("Documents to get ready", r.documents), steps("Timeline", r.timeline, (x) => [x.step, x.when]), list("If you're shortlisted", r.interview), warn("Watch out", r.watchOut)],
  },
  budget: {
    area: "money", name: "Budget planner", for: ALL, max: 3000,
    fields: { text: "Your money each month, and what you spend on", ph: "e.g. Salary ₦250,000. Rent ₦60,000, transport ₦30,000, food ₦50,000, data ₦8,000, family support ₦20,000…" },
    ask: (b, who) => `Make a realistic monthly budget for ${who}. Their money and spending, in their words:\n${b.text}\nWork in Naira. Use their own figures; where one is missing, suggest a sensible amount and say it's a suggestion. For a secondary school student, it's pocket money and saving, kept simple.`,
    schema: `{"summary": "2 sentences on where their money goes", "budget": [{"item": "a budget line", "amount": "₦ amount a month", "note": "why, or a tip to cut it"}], "leaks": ["where money is quietly leaking"], "savings": "a savings plan: how much a month, where to keep it, and an emergency fund target", "thisMonth": ["3 things to do this month"]}`,
    view: (r) => [text("Where it goes", r.summary), table("Your monthly budget", ["Item", "Amount", "Note"], r.budget, (x) => [x.item, x.amount, x.note]), warn("Money leaks", r.leaks), text("Saving", r.savings), list("This month", r.thisMonth)],
  },
  business: {
    area: "money", name: "Side hustle and small business planner", for: ["work", "campus"], max: 3000,
    fields: { text: "Your idea, and the money and time you have", ph: "e.g. Selling small chops to offices near my school. I have ₦80,000 and weekends free." },
    ask: (b, who) => `Turn this business or side-hustle idea of ${who} into a simple, practical plan for Nigeria:\n${b.text}\nBe honest about the risks. Keep it lean: start small and test before spending.`,
    schema: `{"verdict": "2 honest sentences on the idea", "customers": "who will buy and why", "costs": [{"item": "a start-up or monthly cost", "amount": "₦ estimate"}], "pricing": "how to price it, with an example", "first30Days": [{"step": "a concrete step", "when": "week 1, week 2…"}], "risks": ["what could go wrong and how to limit it"], "formal": "one or two sentences on registration (CAC), tax or permits, only where it applies"}`,
    view: (r) => [text("Honest verdict", r.verdict), text("Your customers", r.customers), table("Costs", ["Item", "Estimate"], r.costs, (x) => [x.item, x.amount]), text("Pricing", r.pricing), steps("Your first 30 days", r.first30Days, (x) => [x.step, x.when]), warn("Risks", r.risks), note(r.formal)],
  },
  balance: {
    area: "life", name: "Life-balance planner", for: ALL, max: 3000,
    fields: { text: "Everything on your plate", ph: "e.g. Work 8–5, evening classes Tue and Thu, two children, Friday Jumu'ah, I sleep at 1am and feel tired…" },
    ask: (b, who) => `Help ${who} balance study, work, family, faith and rest. Everything on their plate, in their words:\n${b.text}\nBe realistic about Nigerian life (traffic, power cuts, family duties). Respect their faith and prayer times if they mention them. Never shame them.`,
    schema: `{"honest": "2 kind, honest sentences on their load", "week": [{"day": "a day or group of days", "plan": "how the day could flow"}], "protect": ["things to protect: sleep, prayer, family time, rest"], "drop": ["things to drop, delegate or shrink"], "smallWin": "one small change to make this week"}`,
    view: (r) => [text("Your load", r.honest), table("A week that works", ["When", "Plan"], r.week, (x) => [x.day, x.plan]), list("Protect", r.protect), warn("Drop or shrink", r.drop), text("This week", r.smallWin)],
  },
  fitness: {
    area: "life", name: "Health and fitness routine", for: ALL, max: 2000,
    fields: { text: "Your goal, and anything that limits you", ph: "e.g. Lose some weight, more energy for study. No gym, 20 minutes in the morning, bad knee." },
    ask: (b, who) => `Make a simple, safe weekly fitness and healthy-eating routine for ${who}. Their goal and limits, in their words:\n${b.text}\nNo gym needed unless they have one. Use affordable Nigerian foods. This is general wellbeing advice, not medical advice: if they mention pain, illness, pregnancy or medication, tell them to see a doctor first. For a secondary school student, keep it age-appropriate and never about dieting.`,
    schema: `{"approach": "2 sentences", "routine": [{"day": "a day or days", "do": "what to do, with times or reps"}], "food": ["simple meal ideas and swaps"], "sleepAndStudy": "a tip on sleep, water and energy for studying", "safety": "when to stop and see a doctor"}`,
    view: (r) => [text("The approach", r.approach), table("Your week", ["When", "What to do"], r.routine, (x) => [x.day, x.do]), list("Food", r.food), text("Energy for study", r.sleepAndStudy), warn("Safety", r.safety ? [r.safety] : [])],
  },
  decision: {
    area: "life", name: "Decision helper", for: ALL, max: 3000,
    fields: { text: "The decision you're facing", ph: "e.g. Take a job offer in Lagos or stay in Kano and finish my master's?" },
    ask: (b, who) => `Help ${who} think through this decision clearly, like a wise mentor. Don't decide for them; help them decide well.\n${b.text}`,
    schema: `{"really": "one sentence: the real question underneath", "options": [{"option": "an option", "for": ["reasons for"], "against": ["reasons against"]}], "askYourself": ["questions that would settle it"], "lean": "which way the reasons lean, and what would change that", "firstStep": "one small step to take this week"}`,
    view: (r) => [text("The real question", r.really), ...(Array.isArray(r.options) ? r.options : []).slice(0, 4).map((o) => ({ title: clip(o?.option, 120), kind: "list", items: [...arr(o?.for).map((x) => `For: ${x}`), ...arr(o?.against).map((x) => `Against: ${x}`)] })), list("Ask yourself", r.askYourself), text("Which way it leans", r.lean), text("This week", r.firstStep)],
  },
};

// v1.20 Law and your rights: two helpers beside Simrah Law (/law), which answers questions about Nigerian law.
Object.assign(HELPERS, {
  legaldoc: {
    area: "law", name: "Explain a legal document", for: ALL, max: 12000,
    fields: { text: "Paste the document, or the part that worries you", extra: "What do you want to know? (optional)", extraPh: "e.g. Can they increase my rent? Is this fair?" },
    ask: (b, who) => `Explain this legal document (a tenancy agreement, employment contract, loan or app terms, a court paper, letter or similar) in plain words for ${who}, under Nigerian law.${b.extra ? ` What they want to know: ${b.extra}` : ""}
<document>
${b.text}
</document>
Be accurate: only say what the document says, and name the Nigerian law where a clause may be unlawful or unenforceable (for example tenancy law in their state, the Labour Act, the FCCPA, the Nigeria Data Protection Act). Never invent clauses or sections.`,
    schema: `{"what": "2 sentences: what this document is and what it does", "keyPoints": ["the important terms in plain words: money, dates, duties, penalties"], "redFlags": ["clauses that are unfair, risky or possibly unlawful, and why"], "deadlines": [{"step": "anything they must do", "when": "the date or time limit, or an empty string"}], "ask": ["questions to ask or changes to request before signing or replying"], "lawyer": "one sentence on whether a lawyer should look at it"}`,
    view: (r) => [text("What this is", r.what), list("The key terms", r.keyPoints), warn("Watch out", r.redFlags), steps("Deadlines", r.deadlines, (x) => [x.step, x.when]), list("Ask or negotiate", r.ask), note(r.lawyer)],
  },
  legalletter: {
    area: "law", name: "Legal letter, complaint or petition", for: ALL, max: 4000,
    fields: { text: "What happened, and what you want", ph: "e.g. My landlord in Ibadan locked my shop while I still have 4 months' rent paid. I want it opened today.", extra: "Who is it to?", extraPh: "e.g. landlord, employer, bank, police commissioner, FCCPC, school" },
    ask: (b, who) => `Write a firm, polite letter, complaint or petition for ${who} under Nigerian law. What happened and what they want, in their words:
${b.text}
${b.extra ? `It is addressed to: ${b.extra}
` : ""}Name the law that supports them only where you are sure of it (never invent section numbers). Ask for a clear remedy and a deadline. Use [placeholders] for names, dates, addresses and amounts they haven't given. Keep it calm: no threats or insults.`,
    schema: `{"letter": "the full letter, ready to send", "short": "a short version for WhatsApp or email", "where": ["where and how to send it, and to whom to copy it (e.g. a regulator)"], "evidence": ["what to keep or attach as evidence"], "next": "one or two sentences on what to do if there is no reply by the deadline"}`,
    view: (r) => [copy("Your letter", r.letter), copy("Short version", r.short), list("Where to send it", r.where), list("Keep as evidence", r.evidence), text("If they don't reply", r.next)],
  },
});

const clip = (v, max) => (typeof v === "string" ? v.trim().replace(/[ \t]+/g, " ").slice(0, max) : "");
const arr = (v, n = 10, max = 400) => (Array.isArray(v) ? v : []).map((x) => clip(typeof x === "string" ? x : "", max)).filter(Boolean).slice(0, n);
const text = (title, body) => ({ title, kind: "text", body: clip(body, 3000) });
const copy = (title, body) => ({ title, kind: "copy", body: clip(body, 6000) });
const note = (body) => ({ title: "", kind: "note", body: clip(body, 600) });
const list = (title, items) => ({ title, kind: "list", items: arr(items) });
const warn = (title, items) => ({ title, kind: "warn", items: arr(items) });
const rows = (v, fn, cols) => (Array.isArray(v) ? v : []).map((x) => (x && typeof x === "object" ? fn(x).map((c) => clip(String(c ?? ""), 400)) : null)).filter((r) => r && r[0]).slice(0, 14).map((r) => r.slice(0, cols));
const steps = (title, v, fn) => ({ title, kind: "steps", rows: rows(v, fn, 2) });
const table = (title, head, v, fn) => ({ title, kind: "table", head, rows: rows(v, fn, head.length) });
/** Sections with nothing in them are left out, so a short answer doesn't show empty boxes. */
const filled = (s) => s && (s.body || s.items?.length || s.rows?.length);

const SYSTEM = `You are Simrah, a warm, sensible helper for Nigerian learners: secondary school students, university, polytechnic and college students, and working professionals. You help with everyday life around study and work: letters, applications, money, health, time and decisions.
Be practical, specific and honest. Know Nigerian life: Naira, banks and mobile money, NYSC, JAMB, CAC, traffic, power cuts, family duties and faith. Never invent facts about the person; use [placeholders] for what they didn't say. For health, money and legal questions give general guidance and say when to see a professional. British spelling. Plain text inside JSON strings.`;

/*
 * v1.21 Helpers an administrator adds (Administration → Simrah → Add a feature): a name, who sees it, what it asks
 * the learner, and what Simrah should do with it. They sit beside the built-in helpers, in their own area or an
 * existing one, and answer with the same sections. No code: the instructions are Simrah's brief.
 */
export const GROUPS = ["school", "campus", "work"];
export const CUSTOM_ICONS = ["sparkle", "book", "mail", "trend", "heart", "scale", "briefcase", "compass", "calendar", "award", "layers", "paper", "target", "group", "bulb", "globe", "cap", "family", "palette", "laptop"];
const CUSTOM_AREA = { id: "more", name: "More from Simrah", icon: "sparkle" };
const ID = /^c_[a-z0-9]{8,12}$/;
const CUSTOM_SCHEMA = `{"answer": "the main answer, ready to use (plain text; line breaks allowed)", "steps": ["steps to take, in order (empty if not useful)"], "tips": ["short tips (empty if not useful)"], "watchOut": ["warnings or mistakes to avoid (empty if not useful)"]}`;
const customView = (r) => [copy("Your answer", r.answer), list("Steps", r.steps), list("Tips", r.tips), warn("Watch out", r.watchOut)];

export const getCustomHelpers = () => (getSetting("customHelpers", []) || []).filter((x) => x && ID.test(x.id));
const asHelper = (x) => ({
  area: x.area, name: x.name, for: x.for, max: 6000, custom: true, on: x.on !== false, icon: x.icon, blurb: x.blurb,
  fields: { text: x.field || "Tell Simrah what you need", ph: x.placeholder || "", ...(x.extra ? { extra: x.extra } : {}) },
  ask: (b, who) => `${x.instructions}\n\nThe learner is ${who}. What they wrote:\n<input>\n${b.text}\n</input>${b.extra ? `\n${x.extra}: ${b.extra}` : ""}\nNever invent facts about them; use [placeholders] for what they didn't say.`,
  schema: CUSTOM_SCHEMA, view: customView,
});
const allHelpers = () => ({ ...HELPERS, ...Object.fromEntries(getCustomHelpers().map((x) => [x.id, asHelper(x)])) });

/** Adds or changes one administrator-made helper. */
export function saveCustomHelper(input = {}, id = null) {
  const list = getCustomHelpers();
  const i = id ? list.findIndex((x) => x.id === id) : -1;
  if (id && i < 0) throw Object.assign(new Error("That feature isn't there any more."), { status: 404 });
  if (!id && list.length >= 40) throw new Error("There are 40 added features already. Remove one first.");
  const before = i >= 0 ? list[i] : {};
  const v = (k, n) => clip(input[k] !== undefined ? input[k] : before[k] || "", n);
  const x = {
    id: before.id || "c_" + randomUUID().replace(/-/g, "").slice(0, 10),
    name: v("name", 60), blurb: v("blurb", 240), field: v("field", 120), placeholder: v("placeholder", 200), extra: v("extra", 80), instructions: v("instructions", 3000),
    area: [...AREAS, CUSTOM_AREA].some((a) => a.id === (input.area ?? before.area)) ? input.area ?? before.area : "more",
    for: (Array.isArray(input.for) ? input.for : before.for || GROUPS).filter((g) => GROUPS.includes(g)),
    icon: CUSTOM_ICONS.includes(input.icon ?? before.icon) ? input.icon ?? before.icon : "sparkle",
    on: input.on !== undefined ? !!input.on : before.on !== false,
  };
  if (x.name.length < 3) throw new Error("Give the feature a name.");
  if (x.instructions.length < 20) throw new Error("Tell Simrah what to do: a few sentences at least.");
  if (!x.for.length) throw new Error("Choose who can use it.");
  if (i >= 0) list[i] = x; else list.push(x);
  putSetting("customHelpers", list);
  return x;
}
export function removeCustomHelper(id) {
  const list = getCustomHelpers();
  const next = list.filter((x) => x.id !== id);
  if (next.length === list.length) return false;
  putSetting("customHelpers", next);
  return true;
}

/** v1.30 the helpers that live in Simrah Law (the legal document decoder and the legal letter), not in Helpers. */
export const isLawHelper = (kind) => allHelpers()[kind]?.area === "law";

/** The helpers this learner can open, grouped by area. */
export function helperList(user) {
  const g = persona(user).group;
  const mine = Object.entries(allHelpers()).filter(([, x]) => (user?.role === "admin" || (x.for.includes(g) && x.on !== false)));
  return [...AREAS, CUSTOM_AREA].map((a) => ({ ...a, helpers: mine.filter(([, x]) => x.area === a.id).map(([id, x]) => ({ id, name: x.name, max: x.max, fields: x.fields, ...(x.custom ? { custom: true, icon: x.icon, blurb: x.blurb, off: x.on === false } : {}) })) })).filter((a) => a.helpers.length);
}

export async function runHelper(user, kind, input = {}, { assertBudget } = {}) {
  const all = allHelpers();
  const helper = Object.hasOwn(all, kind) && (all[kind].on !== false || user.role === "admin") ? all[kind] : null;
  const who = persona(user);
  if (!helper || (user.role !== "admin" && !helper.for.includes(who.group))) throw Object.assign(new Error("No such helper."), { status: 404 });
  const b = { text: clip(input.text, helper.max), extra: clip(input.extra, 200) };
  if (b.text.length < 15) throw Object.assign(new Error("Tell me a little more first: a sentence or two at least."), { status: 400 });
  assertBudget?.();
  spend(user);
  const p = readProfile(user);
  const faith = p.religion === "islam" ? " They are Muslim." : p.religion === "christianity" ? " They are Christian." : "";
  const { data } = await completeJsonFull({
    system: SYSTEM, purpose: "helper", userId: user.id, maxTokens: 3000, fast: true,
    messages: [{ role: "user", parts: [{ text: `${helper.ask(b, who.label + faith)}\n\nReturn ONLY a JSON object with exactly these keys:\n${helper.schema}` }] }],
  });
  return { kind, name: helper.name, sections: helper.view(data || {}).filter(filled) };
}
