// v2.40 Simrah's own presentation skills: she plans a deck, builds slides from a document, picks layouts and designs,
// writes speaker notes and edits the deck on request, on the phone, with no AI. AI is only for writing fresh content.
import { sentences, summarize } from "../chat/brain.js";
import { fixText } from "./writebrain.js";

/** Every layout. `base` is the layout PowerPoint export and the editor fall back to. */
export const LAYOUT_INFO = [
  { id: "title", label: "Title", base: "title", hint: "Subtitle" },
  { id: "bullets", label: "Title and points", base: "bullets", hint: "One point per line" },
  { id: "two", label: "Two columns", base: "two", hint: "One point per line (split in two columns)" },
  { id: "image", label: "Picture and points", base: "image", hint: "One point per line" },
  { id: "section", label: "Section", base: "section", hint: "Subtitle" },
  { id: "quote", label: "Quote", base: "quote", hint: "The quote" },
  { id: "agenda", label: "Agenda", base: "bullets", hint: "One agenda item per line" },
  { id: "three", label: "Three columns", base: "bullets", hint: "Three lines: Heading: short text" },
  { id: "cards", label: "Cards", base: "bullets", hint: "Up to four lines: Heading: short text" },
  { id: "stats", label: "Big numbers", base: "bullets", hint: "Up to four lines: 95% | Customers satisfied" },
  { id: "timeline", label: "Timeline", base: "bullets", hint: "One step per line: 2024: What happened" },
  { id: "compare", label: "Compare", base: "two", hint: "Left heading, its points, a blank line, then the right side" },
  { id: "statement", label: "Big statement", base: "quote", hint: "Optional small line under the statement" },
  { id: "thanks", label: "Thank you", base: "title", hint: "Contact details" },
];
export const baseLayout = (id) => LAYOUT_INFO.find((l) => l.id === id)?.base || "bullets";

/** The deck the way PowerPoint export understands it (new layouts become their closest basic layout). */
export function flatDeck(deck) {
  return { ...deck, slides: deck.slides.map((s) => {
    const b = baseLayout(s.layout), lines = String(s.body || "").split("\n").filter((l) => l.trim());
    if (s.layout === "agenda") return { ...s, layout: "bullets", body: lines.map((l, i) => `${i + 1}. ${l.replace(/^\d+[.)]\s*/, "")}`).join("\n") };
    if (s.layout === "stats") return { ...s, layout: "bullets", body: lines.map((l) => l.replace(/\s*[|]\s*/, " — ")).join("\n") };
    if (s.layout === "statement") return { ...s, layout: "quote", title: "", body: s.title || s.body };
    if (s.layout === "thanks") return { ...s, layout: "title", title: s.title || "Thank you" };
    return b === s.layout ? s : { ...s, layout: b };
  }) };
}

/* ---------- blueprints ---------- */
const B = (rows) => rows.map(([layout, title, body, notes]) => ({ layout, title, body: body || "", notes: notes || "" }));
const BLUEPRINTS = [
  ["pitch", /pitch|startup|investor|business idea|fundrais/, (t) => B([
    ["title", t, "Pitch deck · [your name]", "Open with one sentence that says what you do and for whom."],
    ["statement", "The problem is real and costly", "Who feels it, how often, and what it costs them", "Tell a short true story of one customer."],
    ["bullets", "Our solution", "What we built\nHow it works in three steps\nWhy it is better than what people use today", ""],
    ["stats", "The market", "₦0B | Size of the market\n0% | Yearly growth\n0M | People who need this", "Use numbers you can source."],
    ["three", "How we make money", "Sales: What customers pay for\nSubscriptions: Repeat income\nPartners: Extra income", ""],
    ["timeline", "Progress so far", "2025: Idea tested\n2026: First customers\nNext: Growth", ""],
    ["cards", "The team", "Founder: Role and experience\nOperations: Role and experience\nAdviser: Role and experience", ""],
    ["bullets", "What we are asking for", "₦0 to reach [goal]\nUse of funds: product, marketing, people\nWhat you will see in 12 months", "End with a clear ask."],
    ["thanks", "Thank you", "[phone] · [email]", ""],
  ])],
  ["defence", /defen[cs]e|thesis|dissertation|research (project|presentation)|seminar|project presentation/, (t) => B([
    ["title", t, "[Your name] · [Department] · [Supervisor]", "Greet the panel, state your topic and your supervisor."],
    ["agenda", "Outline", "Background and problem\nAims and objectives\nMethodology\nResults\nConclusion and recommendations", ""],
    ["bullets", "Background of the study", "The setting and why the topic matters\nWhat earlier studies found\nThe gap this study fills", ""],
    ["bullets", "Statement of the problem", "The problem in one clear sentence\nWho it affects\nWhy it needs study now", ""],
    ["two", "Aim and objectives", "Aim: the overall purpose\nObjective 1\nObjective 2\nObjective 3\nResearch questions or hypotheses", ""],
    ["timeline", "Methodology", "Design: type of study\nSample: who and how many\nTools: questionnaire, interview, test\nAnalysis: methods used", ""],
    ["stats", "Key results", "0% | Main finding\n0 | Second finding\n0.00 | Third finding", "Show the table or chart that proves it."],
    ["bullets", "Discussion", "What the results mean\nHow they compare with earlier studies", ""],
    ["bullets", "Conclusion and recommendations", "What the study concludes\nRecommendation 1\nRecommendation 2\nSuggestions for further research", ""],
    ["thanks", "Thank you. Questions?", "[Your name] · [email]", ""],
  ])],
  ["proposal", /proposal|project plan|funding request|grant/, (t) => B([
    ["title", t, "Project proposal · [organisation] · [date]", ""],
    ["bullets", "Summary", "What we will do\nWho will benefit\nWhat it costs\nWhen it will be done", ""],
    ["bullets", "The need", "The problem today\nFacts and figures that prove it", ""],
    ["three", "Our plan", "Phase 1: What happens first\nPhase 2: What happens next\nPhase 3: How it ends", ""],
    ["timeline", "Timeline", "Month 1: Start\nMonth 3: Midpoint review\nMonth 6: Completion", ""],
    ["compare", "Budget", "Item\nPeople\nMaterials\nTransport\n\nCost (₦)\n0\n0\n0", ""],
    ["bullets", "Expected results", "What will change\nHow we will measure it", ""],
    ["thanks", "Thank you", "[name] · [phone] · [email]", ""],
  ])],
  ["lesson", /lesson|teach|class\b|students?|pupils?|tutorial|course/, (t) => B([
    ["title", t, "[Class] · [Subject] · [Teacher]", ""],
    ["bullets", "Today we will learn", "What the topic is\nWhy it matters\nWhat you will be able to do at the end", ""],
    ["bullets", "Key words", "Word 1: meaning\nWord 2: meaning\nWord 3: meaning", ""],
    ["bullets", "The main idea", "Explain it simply\nGive a clear rule or definition", "Ask: who can tell me in their own words?"],
    ["two", "Examples", "Example 1\nExample 2\nExample 3\nExample 4", ""],
    ["bullets", "Let us practise", "Question 1\nQuestion 2\nQuestion 3", ""],
    ["bullets", "Remember", "The three most important points", ""],
    ["thanks", "Well done!", "Homework: [task] · Due: [date]", ""],
  ])],
  ["launch", /launch|new product|introduc(e|ing) (our|the|a)|unveil/, (t) => B([
    ["title", t, "Introducing something new", ""],
    ["statement", "A simpler way to [do the thing]", "", ""],
    ["cards", "Features", "Fast: Why it saves time\nSimple: Why it is easy\nAffordable: Why it costs less\nReliable: Why people trust it", ""],
    ["stats", "Why customers choose us", "0% | Faster\n₦0 | Saved each month\n0 | Happy customers", ""],
    ["bullets", "Pricing", "Package 1: price\nPackage 2: price\nLaunch offer: details", ""],
    ["timeline", "How to get it", "Today: Order online\nThis week: Delivery\nAlways: Support", ""],
    ["thanks", "Get yours today", "[phone] · [website]", ""],
  ])],
  ["profile", /company profile|about (us|our)|who we are|organisation profile|school profile/, (t) => B([
    ["title", t, "Company profile", ""],
    ["bullets", "Who we are", "What we do\nWhen and where we started\nOur mission", ""],
    ["three", "Our values", "Integrity: What it means for us\nQuality: What it means for us\nCare: What it means for us", ""],
    ["cards", "Our services", "Service 1: Short description\nService 2: Short description\nService 3: Short description\nService 4: Short description", ""],
    ["stats", "In numbers", "0 | Years of experience\n0 | Customers served\n0 | Staff", ""],
    ["bullets", "Clients and partners", "Names of key clients\nAwards and certificates", ""],
    ["thanks", "Contact us", "[address] · [phone] · [email]", ""],
  ])],
  ["training", /training|workshop|orientation|onboarding|induction|webinar/, (t) => B([
    ["title", t, "Training session · [facilitator] · [date]", ""],
    ["agenda", "Today's plan", "Welcome and introductions\nWhy this training\nMain content\nPractice and discussion\nQuestions and next steps", ""],
    ["bullets", "By the end you will", "Know …\nBe able to …\nFeel confident to …", ""],
    ["three", "Three key lessons", "Lesson 1: Short explanation\nLesson 2: Short explanation\nLesson 3: Short explanation", ""],
    ["compare", "Do and don't", "Do\nGood practice\nGood practice\n\nDon't\nBad practice\nBad practice", ""],
    ["bullets", "Activity", "Instructions\nTime: 10 minutes\nShare back", ""],
    ["thanks", "Thank you", "Resources and contacts: [details]", ""],
  ])],
  ["marketing", /marketing|campaign|brand(ing)?|social media|advert/, (t) => B([
    ["title", t, "Marketing plan · [period]", ""],
    ["bullets", "Goals", "Reach: how many people\nSales: how much\nFollowers or leads", ""],
    ["three", "Our customers", "Who: age, place, job\nNeeds: what they want\nChannels: where they spend time", ""],
    ["cards", "Channels", "WhatsApp: What we post\nInstagram: What we post\nFacebook: What we post\nOffline: Flyers, events, referrals", ""],
    ["timeline", "Calendar", "Week 1: Teaser\nWeek 2: Launch\nWeek 3: Offers\nWeek 4: Review", ""],
    ["stats", "Budget and target", "₦0 | Budget\n0 | Leads target\n0% | Conversion target", ""],
    ["thanks", "Questions?", "", ""],
  ])],
  ["report", /report|review|performance|quarter|annual|progress|update/, (t) => B([
    ["title", t, "[Period] · [Prepared by]", ""],
    ["stats", "At a glance", "0% | Target reached\n₦0 | Income\n0 | Key achievements", ""],
    ["bullets", "What went well", "Achievement 1\nAchievement 2\nAchievement 3", ""],
    ["bullets", "Challenges", "Challenge 1 and its cause\nChallenge 2 and its cause", ""],
    ["timeline", "Next steps", "This month: Action\nNext month: Action\nThis quarter: Action", ""],
    ["bullets", "Support needed", "Decisions\nResources\nPeople", ""],
    ["thanks", "Thank you", "", ""],
  ])],
  ["event", /event|conference|wedding|party|fundraiser|ceremony|programme/, (t) => B([
    ["title", t, "[Date] · [Venue]", ""],
    ["agenda", "Programme", "Arrival and registration\nOpening prayer and welcome\nMain session\nRefreshments\nClosing remarks", ""],
    ["timeline", "Schedule", "9:00: Doors open\n10:00: Start\n12:00: Break\n1:00: Close", ""],
    ["cards", "Roles", "Host: Name\nSpeakers: Names\nLogistics: Name\nSecurity: Name", ""],
    ["stats", "Budget", "₦0 | Total\n0 | Guests\n₦0 | Per guest", ""],
    ["thanks", "See you there", "[phone]", ""],
  ])],
  ["health", /health|awareness|safety|malaria|hygiene|nutrition|first aid|wellness/, (t) => B([
    ["title", t, "Health talk · [presenter] · [date]", ""],
    ["statement", "Why this matters to you and your family", "", ""],
    ["three", "Signs and symptoms", "Early: What to look for\nSerious: When to worry\nEmergency: Go to the hospital", ""],
    ["compare", "Prevent it", "Do\nAction\nAction\n\nAvoid\nHabit\nHabit", ""],
    ["bullets", "What to do if it happens", "First step\nWhere to get help\nWho to call", ""],
    ["thanks", "Stay safe. Questions?", "", ""],
  ])],
  ["sales", /sales|sell|customer presentation|offer to/, (t) => B([
    ["title", t, "[Company] · [Presenter]", ""],
    ["bullets", "What we understand about you", "Your goals\nYour challenges", ""],
    ["three", "How we help", "Save time: How\nSave money: How\nGrow: How", ""],
    ["stats", "Proof", "0% | Improvement\n0 | Customers\n0★ | Rating", ""],
    ["bullets", "Our offer", "What is included\nPrice\nStart date", ""],
    ["thanks", "Let's begin", "[phone] · [email]", ""],
  ])],
];
const GENERAL = (t) => B([
  ["title", t, "[Your name] · [date]", ""],
  ["agenda", "What we will cover", "Background\nMain points\nWhat it means\nNext steps", ""],
  ["bullets", "Background", "Why this topic\nWhat we know so far", ""],
  ["three", "Main points", "Point 1: Short explanation\nPoint 2: Short explanation\nPoint 3: Short explanation", ""],
  ["stats", "Key facts", "0% | A key figure\n0 | Another figure\n0 | One more", ""],
  ["bullets", "Next steps", "Step 1\nStep 2\nStep 3", ""],
  ["thanks", "Thank you", "Questions?", ""],
]);

const tcase = (s) => s.replace(/\b([a-z])([a-z']*)/gi, (m, a, b, off) => (off > 0 && /^(a|an|the|and|or|of|in|on|for|to|at|by)$/i.test(m) ? m.toLowerCase() : a.toUpperCase() + b));
export function topicOf(instruction) {
  return String(instruction).replace(/\b(please|can you|could you|i want|i need|simrah)\b/gi, "").replace(/\b(make|create|build|prepare|generate|write|draft|give me|design)\b\s*(me\s*)?(a|an|the)?\s*(\d+[- ]?(slide|page)s?)?\s*(power ?point|presentation|slides?|slide ?show|deck|pitch deck)?\s*(of|on|about|for|to)?\s*/i, "").replace(/\b(with|in)\s+\d+\s+slides?\b/i, "").replace(/\s+(slides?|presentation|deck)\s*$/i, "").replace(/^[\s,:-]+|[\s.]+$/g, "").trim();
}
const wantCount = (q) => { const m = /(\d{1,2})[- ]?(?:slides?|pages?)/i.exec(q); return m ? Math.max(3, Math.min(20, Number(m[1]))) : 0; };
/** A whole deck from a topic: slides [{layout,title,body,notes}] with an outline suited to the kind of talk. */
export function buildDeck(instruction) {
  const topic = topicOf(instruction), q = String(instruction).toLowerCase();
  const t = tcase(topic || "Untitled presentation").slice(0, 90);
  const hit = BLUEPRINTS.find(([, re]) => re.test(q)) || [null, null, GENERAL];
  let slides = hit[2](t);
  const n = wantCount(q);
  if (n && slides.length > n) { const mid = slides.slice(1, -1).slice(0, n - 2); slides = [slides[0], ...mid, slides[slides.length - 1]]; }
  else if (n && slides.length < n) { for (let i = 0; i < n - slides.length + (n - slides.length < 0 ? 0 : 0); ) { slides.splice(slides.length - 1, 0, { layout: "bullets", title: `Point ${slides.length - 1}`, body: "Key idea\nSupporting fact\nExample", notes: "" }); if (slides.length >= n) break; } }
  return { kind: hit[0] || "general", topic: t, theme: themeFor(q), slides };
}

/* ---------- from a document ---------- */
const short = (s, n = 16) => { const w = String(s).replace(/^[-*•\d.)\s]+/, "").replace(/\s+/g, " ").trim().split(" "); return w.length > n ? w.slice(0, n).join(" ").replace(/[,;:]$/, "") + "…" : w.join(" "); };
/** Turns text (a document, notes, an essay) into slides: headings become slides and sentences become short points. */
export function deckFromText(text, max = 12) {
  const raw = String(text).replace(/\r/g, "").trim(); if (raw.length < 40) return null;
  const blocks = raw.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean), secs = [];
  let cur = null;
  for (const b of blocks) {
    const first = b.split("\n")[0];
    const h = /^(#{1,3})\s+(.+)$/.exec(first) || (b.split("\n").length === 1 && b.length < 70 && !/[.!?:]$/.test(b) ? [null, "#", b] : null);
    if (h) { cur = { title: h[2].replace(/[*_`]/g, ""), body: b.split("\n").slice(1).join("\n") }; secs.push(cur); }
    else if (cur && !cur.body) cur.body = b; else if (cur) cur.body += "\n" + b; else { cur = { title: "", body: b }; secs.push(cur); }
  }
  const title = (secs[0]?.title && secs.length > 1 && !secs[0].body ? secs.shift().title : "") || short(sentences(raw)[0] || "Presentation", 8);
  const slides = [{ layout: "title", title: tcase(title), body: "", notes: "" }];
  for (const s of secs.slice(0, max - 2)) {
    const lines = s.body.split("\n").map((l) => l.trim()).filter(Boolean), listy = lines.length >= 2 && lines.every((l) => /^([-*•]|\d+[.)])\s/.test(l));
    const pts = listy ? lines.map((l) => short(l)) : summarize(s.body, Math.min(5, Math.max(2, Math.ceil(sentences(s.body).length / 2)))).map((x) => short(x));
    if (!pts.length) continue;
    slides.push({ layout: pts.length === 3 && pts.every((p) => /:/.test(p)) ? "three" : "bullets", title: tcase(s.title || short(pts[0], 6)), body: pts.join("\n"), notes: sentences(s.body).slice(0, 4).join(" ") });
  }
  slides.push({ layout: "thanks", title: "Thank you", body: "Questions?", notes: "" });
  return { topic: title, theme: "simrah", slides };
}

/** Speaker notes for a slide, from its own points (no AI): what to say, in order. */
export function notesFor(s) {
  const pts = String(s.body || "").split("\n").map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim()).filter(Boolean);
  if (!pts.length) return `Say a few words about "${s.title}".`;
  return [`Introduce: ${s.title}.`, ...pts.map((p, i) => `${["First", "Next", "Then", "Also", "Finally"][Math.min(i, 4)]}, ${p[0].toLowerCase()}${p.slice(1).replace(/[.!?]$/, "")}.`), "Pause for questions, then move on."].join(" ");
}

/* ---------- themes by mood ---------- */
const MOODS = [[/dark|night|black|modern|tech|cool/, ["midnight", "charcoal", "neon", "ocean"]], [/warm|orange|sunset|friendly|energetic|bold/, ["sunrise", "coral", "gold"]], [/green|nature|health|eco|fresh|farm|agri/, ["forest", "mint", "emerald"]], [/blue|corporate|business|bank|finance|professional|formal/, ["corporate", "simrah", "ocean", "sky"]], [/royal|luxury|gold|elegant|wedding|premium/, ["royal", "gold", "rose"]], [/pink|rose|beauty|fashion|girl|love/, ["rose", "lavender"]], [/purple|lavender|creative|art|design/, ["lavender", "royal"]], [/simple|clean|minimal|plain|white/, ["minimal", "paper", "simrah"]], [/school|class|lesson|kids|children|teach/, ["sky", "sunrise", "mint"]], [/islam|quran|mosque|faith|deen|ramadan/, ["emerald", "forest", "royal"]]];
/** A design to suit the words (a mood or the subject); asked again, it offers the next one. */
export function themeFor(q, current) {
  const m = MOODS.find(([re]) => re.test(String(q).toLowerCase())); if (!m) return current || "simrah";
  const k = m[1].indexOf(current); return m[1][(k + 1) % m[1].length];
}

/* ---------- commands ---------- */
const LAYOUT_WORDS = [[/\btitle slide|cover\b/, "title"], [/\bagenda|outline|contents\b/, "agenda"], [/\bthree columns?|3 columns?\b/, "three"], [/\bcards?|tiles?|grid\b/, "cards"], [/\b(big )?numbers?|stats?|statistics|kpis?|figures\b/, "stats"], [/\btimeline|roadmap|steps|process\b/, "timeline"], [/\bcompar(e|ison)|versus|vs\b|pros and cons\b/, "compare"], [/\bstatement\b/, "statement"], [/\bquote\b/, "quote"], [/\bsection|divider\b/, "section"], [/\btwo columns?|2 columns?\b/, "two"], [/\bpicture|image|photo\b/, "image"], [/\bthank|closing|end slide|last slide\b/, "thanks"], [/\bbullets?|points?|list\b/, "bullets"]];
/**
 * Edits the deck. ctx: { i: current slide, id: () => new id, themes: THEMES, text: document text }.
 * Returns { say, wrote?, goto?, theme?, replaced?, title? } or null when only AI can do it.
 */
export function slideCommand(instruction, deck, ctx = {}) {
  const q = String(instruction).toLowerCase().replace(/\s+/g, " ").trim(), i = Math.min(ctx.i || 0, deck.slides.length - 1), id = ctx.id || (() => Math.random().toString(36).slice(2, 10)), S = deck.slides;
  const cur = S[i], themeKeys = Object.keys(ctx.themes || {});
  const fix = (o) => ({ id: id(), image: "", notes: "", body: "", title: "", ...o });
  const blank = S.length <= 2 && !S.some((x) => String(x.body || "").length > 40 && !/^(A short subtitle|First point)/.test(x.body));
  if (/\b(make|create|build|prepare|generate|design)\b.*\b(presentation|slides?|deck|power ?point)\b/.test(q) && blank) {
    const d = buildDeck(instruction); deck.slides = d.slides.map(fix); deck.theme = d.theme;
    return { say: `Built a ${d.slides.length}-slide ${d.kind === "general" ? "" : d.kind + " "}deck on "${d.topic}" with a suited design. Replace the guide lines with your own words.`, wrote: true, goto: 0, replaced: true, title: d.topic };
  }
  if (/\b(turn|convert|make)\b.*\b(document|text|notes|essay|writing)\b.*\b(into|to)\b.*\b(slides?|presentation|deck)\b/.test(q) && ctx.text) {
    const d = deckFromText(ctx.text); if (d) { deck.slides = d.slides.map(fix); return { say: `Turned the text into ${d.slides.length} slides: headings became slides and sentences became short points.`, wrote: true, goto: 0, replaced: true, title: d.topic }; }
  }
  if (/\b(theme|design|style|look|colou?rs?|colou?rful|background|template)\b/.test(q) && /\b(change|use|make|switch|try|apply|set|give|another|different|more|new|dark|light|professional|modern|simple|elegant|bright|warm|green|blue|pink|gold)\b/.test(q)) {
    const named = themeKeys.find((k) => new RegExp(`\\b${k}\\b`).test(q) || q.includes(String(ctx.themes[k].name).toLowerCase()));
    let next = named || themeFor(q, deck.theme);
    if (next === deck.theme && themeKeys.length) next = themeKeys[(themeKeys.indexOf(next) + 1) % themeKeys.length];
    deck.theme = next; return { say: `Switched to the ${ctx.themes?.[next]?.name || next} design.`, wrote: true, theme: next };
  }
  if (/\b(add|insert|put|create)\b.*\bagenda\b/.test(q)) { const items = S.filter((x) => !["title", "thanks", "agenda"].includes(x.layout) && x.title).map((x) => x.title).slice(0, 8); S.splice(Math.min(1, S.length), 0, fix({ layout: "agenda", title: "Agenda", body: items.join("\n") })); return { say: `Added an agenda slide from your ${items.length} slide titles.`, wrote: true, goto: Math.min(1, S.length - 1) }; }
  if (/\b(add|insert|put|create)\b.*\b(thank|closing|end slide)\b/.test(q)) { S.push(fix({ layout: "thanks", title: "Thank you", body: "Questions?" })); return { say: "Added a thank-you slide at the end.", wrote: true, goto: S.length - 1 }; }
  if (/\b(add|insert|put|create)\b.*\bsection (slides?|dividers?|headers?)\b/.test(q)) { let n = 0; const out = []; S.forEach((x, k) => { if (k > 0 && k < S.length - 1 && (k - 1) % 3 === 0 && x.title) { out.push(fix({ layout: "section", title: x.title, body: "" })); n++; } out.push(x); }); deck.slides = out; return { say: `Added ${n} section divider${n === 1 ? "" : "s"}.`, wrote: true, goto: 0 }; }
  const addM = /\b(add|insert|new|create|put)\b (?:a |an |another )?(?:new )?(?:slide|page)(?: (?:with|using|in))?\s*(.*)$/.exec(q);
  if (addM) { const rest = addM[2] || ""; const lay = LAYOUT_WORDS.find(([re]) => re.test(rest))?.[1] || "bullets"; const tm = /\b(?:titled|called|named|about|on|for)\s+["“']?(.+?)["”']?$/.exec(rest); const at = /\b(first|beginning|start)\b/.test(q) ? 0 : /\b(last|end)\b/.test(q) ? S.length : i + 1; S.splice(at, 0, fix({ layout: lay, title: tm ? tcase(tm[1]) : "", body: "" })); return { say: `Added a ${LAYOUT_INFO.find((l) => l.id === lay).label.toLowerCase()} slide${tm ? ` titled "${tcase(tm[1])}"` : ""}. Tap it to type.`, wrote: true, goto: at }; }
  if (/\b(delete|remove)\b.*\bslide\b/.test(q) && S.length > 1) { const n = /\bslide (\d+)\b/.exec(q), k = n ? Number(n[1]) - 1 : i; if (k < 0 || k >= S.length) return { say: `There is no slide ${k + 1}.` }; S.splice(k, 1); return { say: `Deleted slide ${k + 1}.`, wrote: true, goto: Math.max(0, Math.min(k, S.length - 1)) }; }
  if (/\b(duplicate|copy|clone)\b.*\bslide\b/.test(q)) { S.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(cur)), id: id() }); return { say: "Duplicated the slide.", wrote: true, goto: i + 1 }; }
  const mv = /\bmove\b.*\bslide\b.*\b(up|down|earlier|later|first|last|to (?:position |slide )?(\d+))\b|\bmove (?:slide )?(\d+) to (?:position |slide )?(\d+)\b/.exec(q);
  if (mv) { const from = mv[3] ? Number(mv[3]) - 1 : i; let to = mv[4] ? Number(mv[4]) - 1 : mv[2] ? Number(mv[2]) - 1 : /up|earlier/.test(mv[1]) ? from - 1 : /down|later/.test(mv[1]) ? from + 1 : /first/.test(mv[1]) ? 0 : S.length - 1; to = Math.max(0, Math.min(S.length - 1, to)); if (from < 0 || from >= S.length) return { say: `There is no slide ${from + 1}.` }; const [x] = S.splice(from, 1); S.splice(to, 0, x); return { say: `Moved the slide to position ${to + 1}.`, wrote: true, goto: to }; }
  const lm = /\b(change|make|turn|use|switch|set|convert)\b.*\b(slide|layout)\b|\blayout\b/.test(q) && LAYOUT_WORDS.find(([re]) => re.test(q))?.[1];
  if (lm) { const all = /\ball (the )?slides\b/.test(q); (all ? S : [cur]).forEach((x) => { x.layout = lm; }); const info = LAYOUT_INFO.find((l) => l.id === lm); return { say: `Changed ${all ? "every slide" : "this slide"} to the ${info.label.toLowerCase()} layout. Write it like this: ${info.hint}.`, wrote: true }; }
  if (/\bnotes\b/.test(q) && /\b(add|write|create|generate|fill)\b/.test(q)) { const all = /\b(all|every|each)\b/.test(q); (all ? S : [cur]).forEach((x) => { x.notes = notesFor(x); }); return { say: `Wrote speaker notes for ${all ? `all ${S.length} slides` : "this slide"}. Open Notes to read or edit.`, wrote: true }; }
  if (/\b(bigger|larger|increase|enlarge)\b.*\b(text|font|words|letters)\b|\b(text|font)\b.*\b(bigger|larger)\b/.test(q)) { S.forEach((x) => { x.ts = Math.min(1.45, Math.round(((x.ts || 1) + 0.2) * 100) / 100); }); return { say: "Made the text bigger on every slide.", wrote: true }; }
  if (/\b(smaller|reduce|decrease|shrink)\b.*\b(text|font|words|letters)\b|\b(text|font)\b.*\bsmaller\b/.test(q)) { S.forEach((x) => { x.ts = Math.max(0.8, Math.round(((x.ts || 1) - 0.2) * 100) / 100); }); return { say: "Made the text smaller on every slide.", wrote: true }; }
  if (/\b(shorten|shorter|condense|trim|simplify)\b.*\b(bullets?|points?|text|slides?)\b/.test(q)) { let n = 0; (/\ball|every|each|deck|presentation/.test(q) ? S : [cur]).forEach((x) => { const nb = String(x.body || "").split("\n").map((l) => short(l, 9)).join("\n"); if (nb !== x.body) { x.body = nb; n++; } }); return { say: n ? `Shortened the points on ${n} slide${n === 1 ? "" : "s"} to nine words or fewer.` : "The points are already short.", wrote: n > 0 }; }
  if (/\b(fix|correct|proofread|check)\b.*\b(spelling|grammar|typos?|mistakes|slides?|text)\b/.test(q)) { let n = 0; S.forEach((x) => { const t = fixText(x.title || ""), b = fixText(x.body || ""); n += t.changes + b.changes; x.title = t.text.replace(/\.$/, ""); x.body = b.text.split("\n").map((l) => l.replace(/\.$/, "")).join("\n"); }); return { say: n ? `Fixed ${n} spelling, spacing and capital-letter mistakes across the deck.` : "I found nothing to fix.", wrote: n > 0 }; }
  if (/\b(title case|capitali[sz]e)\b.*\b(titles?|headings?)\b/.test(q)) { S.forEach((x) => { x.title = tcase(x.title || ""); }); return { say: "Titles are in Title Case.", wrote: true }; }
  if (/\b(number|count)\b.*\b(points?|bullets?)\b|\bnumbered list\b/.test(q)) { const L = String(cur.body || "").split("\n").filter(Boolean); cur.body = L.map((l, k) => `${k + 1}. ${l.replace(/^\d+[.)]\s*/, "")}`).join("\n"); return { say: "Numbered the points on this slide.", wrote: true }; }
  if (/\b(how many)\b.*\bslides\b/.test(q)) return { say: `Your deck has ${S.length} slides.` };
  if (/\b(summary|summari[sz]e|outline|list)\b.*\b(deck|presentation|slides)\b/.test(q)) return { say: S.map((x, k) => `${k + 1}. ${x.title || "(untitled)"}`).join("\n") };
  return null;
}
