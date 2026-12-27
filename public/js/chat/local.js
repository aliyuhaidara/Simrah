// v2.41 More of Simrah Chat answered on the phone, free and instant (no AI, works offline): greetings and small talk,
// everyday money and date sums, documents drafted by her Writer engine, text rewritten by it, and slides from notes.
// Pure functions (no DOM), tested in tests/v241.test.mjs. Anything they don't recognise returns null and goes on.
import { draft, edit } from "../docs/writebrain.js";
import { deckFromText } from "../docs/slidesbrain.js";

const norm = (s) => String(s || "").toLowerCase().replace(/[’']/g, "'").replace(/[!?.,]+/g, " ").replace(/\s+/g, " ").trim();
const pick = (list, seed) => list[Math.abs([...String(seed)].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % list.length];
const fmt = (v, d = 2) => Number(v).toLocaleString("en-NG", { maximumFractionDigits: d });
const naira = (v) => `₦${fmt(Math.round(v * 100) / 100)}`;
const num = (s) => { const t = String(s).toLowerCase().replace(/[₦$,\s]/g, ""); const m = /^(-?[\d.]+)(k|m)?$/.exec(t); return m ? Number(m[1]) * (m[2] === "k" ? 1e3 : m[2] === "m" ? 1e6 : 1) : NaN; };
const N = "([₦$]?\\s?[\\d,]+(?:\\.\\d+)?\\s?[km]?)";

/* ---------- greetings and small talk ---------- */
const CAN = {
  "": "answer questions, write letters and documents, make slides, Word and Excel files, scan and convert files to PDF, compress photos, translate, do sums and find what you need in the app",
  business: "write invoices, receipts and quotations, make sales and stock sheets, write WhatsApp ads, work out profit and margins, draft business letters and plans",
  research: "find papers, review and critique your writing, work out sample sizes, explain methods and statistics, and turn your work into slides or Word",
  student: "explain topics simply, quiz you, make notes and slides, scan your notes into a PDF, and help with assignments",
};
export function smallTalk(text, { first = "", env = "", hour = new Date().getHours() } = {}) {
  const t = norm(text), name = first ? `, ${first}` : "";
  if (!t || t.split(" ").length > 7) return null;
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  if (/^(hi|hello|hey|hey there|hi there|hello there|hiya|yo|good (morning|afternoon|evening|day)|salam|salaam|assalamu? ?alaikum|as-salamu alaykum|howdy)( simrah)?$/.test(t)) {
    const reply = /salam|alaikum|alaykum/.test(t) ? `Wa alaikum assalam${name}! 😊` : `${greet}${name}! 😊`;
    return { md: `${reply} What can I do for you?`, followups: env === "business" ? ["Invoice for a customer", "Write a WhatsApp ad"] : env === "research" ? ["Find papers on a topic", "Sample size for my study"] : ["Make slides on a topic", "Draft a letter for me", "Scan a document"] };
  }
  if (/^(how are you|how are you doing|how's it going|how do you do|how is your day|you good|how body)( simrah)?$/.test(t)) return { md: pick([`I'm doing great, thanks for asking${name}! How can I help you today?`, `All good here${name}, ready when you are. What are we working on?`], t) };
  if (/^(thanks|thank you|thank you so much|thanks a lot|thanks simrah|thank you simrah|thx|ty|jazakallah( khair)?|much appreciated|great thanks|ok thanks|okay thanks)$/.test(t)) return { md: pick([`You're welcome${name}! 😊`, `Any time${name}!`, `Glad I could help${name}!`], t) + " Anything else?" };
  if (/^(ok|okay|alright|cool|nice|great|good|perfect|awesome|wow|i see|got it|noted|fine|amazing|excellent)$/.test(t)) return { md: pick(["👍 Tell me whenever you need something else.", "Great! What's next?", "👌 I'm here if you need anything."], t) };
  if (/^(bye|goodbye|good night|goodnight|see you|see you later|later|ciao)( simrah)?$/.test(t)) return { md: `${/night/.test(t) ? "Good night" : "Bye for now"}${name}! Your chats are saved here whenever you come back. 👋` };
  if (/^(?:who|which (?:company|person)) (?:made|created|built|developed|owns|designed|is behind) (?:you|simrah|this app)$|^who is your (?:maker|creator|developer|owner)$/.test(t)) return { md: `I'm **Simrah**, made by **Haidar IT Solutions** in Nigeria. I ${CAN[env] || CAN[""]}, and much of that works right here on your phone with no internet.`, followups: ["What can you do?"] };
  if (/^(who are you|what are you|what is your name|what's your name|are you (a )?(robot|human|ai|bot))$/.test(t)) return { md: `I'm **Simrah**, your assistant in this app. I chat about anything, and I can ${CAN[env] || CAN[""]}. Many things I do right here on your phone, free and even offline.` };
  if (/^(what can you do|what do you do|help|how can you help( me)?|what are your (features|abilities)|menu)$/.test(t)) return { md: `Here's some of what I can do:\n\n- **Make files:** slides, Word documents, Excel sheets, PDFs\n- **Files:** scan, compress a photo to a size, convert to PDF or Word, read and summarise documents\n- **Write:** letters, memos, minutes, notices, CVs, WhatsApp ads\n- **Sums:** percentages, VAT, discounts, profit, dates, unit and dollar conversions\n- **Ask me anything:** explanations, advice, translation\n\nJust tell me what you need.`, followups: ["Make slides on a topic", "Compress a photo to 100 KB", "Draft a formal letter"] };
  return null;
}

/* ---------- everyday sums ---------- */
export function moreMath(text, now = new Date()) {
  const t = norm(String(text).replace(/(\d),(\d{3})/g, "$1$2"));
  let m;
  // VAT (Nigeria 7.5% unless a rate is given)
  if ((m = new RegExp(`\\b(?:vat|tax)\\b.*?${N}|${N}.*?\\b(?:vat|tax)\\b`).exec(t)) && !/\b(what is vat|explain)\b/.test(t)) {
    const v = num(m[1] || m[2]), rate = Number((/(\d+(?:\.\d+)?)\s*%/.exec(t) || [])[1] || 7.5);
    if (Number.isFinite(v) && v > 0) {
      if (/\b(inclusive|includes|including|remove|extract|without|exclusive of|before)\b/.test(t)) { const base = v / (1 + rate / 100); return `**Price before VAT: ${naira(base)}**\n\n- VAT at ${rate}%: ${naira(v - base)}\n- Total with VAT: ${naira(v)}`; }
      return `**Total with ${rate}% VAT: ${naira(v * (1 + rate / 100))}**\n\n- Price: ${naira(v)}\n- VAT: ${naira(v * rate / 100)}`;
    }
  }
  // "20% off 5000", "5000 with 15% discount"
  if ((m = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*%\\s*(?:off|discount)\\s*(?:on|of|from)?\\s*${N}|${N}\\s*(?:with|at|less|minus)\\s*(?:a\\s*)?(\\d+(?:\\.\\d+)?)\\s*%\\s*(?:off|discount)`).exec(t))) {
    const p = Number(m[1] || m[4]), v = num(m[2] || m[3]);
    if (Number.isFinite(v)) return `**${naira(v * (1 - p / 100))} after ${p}% off**\n\n- You save ${naira(v * p / 100)} on ${naira(v)}`;
  }
  // "increase from 4000 to 5000", "percentage change 4000 to 5000"
  if ((m = new RegExp(`\\b(?:from)\\s*${N}\\s*to\\s*${N}`).exec(t)) && /\b(percent|percentage|%|increase|decrease|change|growth|grew|rose|fell|drop)/.test(t)) {
    const a = num(m[1]), b = num(m[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && a !== 0) { const c = ((b - a) / Math.abs(a)) * 100; return `**${c >= 0 ? "Up" : "Down"} ${fmt(Math.abs(c))}%**\n\n- From ${fmt(a)} to ${fmt(b)}: a change of ${fmt(b - a)}`; }
  }
  // "split 45000 between 4 people", "45000 shared among 3"
  if ((m = new RegExp(`\\b(?:split|share|divide)\\s*${N}\\s*(?:between|among|by|for)\\s*(\\d+)|${N}\\s*(?:split|shared|divided)\\s*(?:between|among|by)\\s*(\\d+)`).exec(t))) {
    const v = num(m[1] || m[3]), n = Number(m[2] || m[4]);
    if (Number.isFinite(v) && n > 0) return `**${naira(v / n)} each**\n\n- ${naira(v)} shared by ${n}`;
  }
  // simple interest: "interest on 500000 at 10% for 2 years"
  if ((m = new RegExp(`\\binterest\\b.*?${N}.*?(\\d+(?:\\.\\d+)?)\\s*%.*?(\\d+(?:\\.\\d+)?)\\s*(years?|months?)`).exec(t)) && !/\bcompound\b/.test(t)) {
    const P = num(m[1]), r = Number(m[2]) / 100, yrs = Number(m[3]) / (/month/.test(m[4]) ? 12 : 1);
    if (Number.isFinite(P)) return `**Interest: ${naira(P * r * yrs)}** (simple interest)\n\n- Total to repay: ${naira(P * (1 + r * yrs))}\n- ${naira(P)} at ${fmt(r * 100)}% a year for ${fmt(yrs)} year${yrs === 1 ? "" : "s"}`;
  }
  // age: "how old am i if i was born in 1995", "age of someone born on 4 march 2001"
  if ((m = /\b(?:born (?:in|on)|birth ?(?:day|date)?(?: is)?|dob)\s+(.{4,30})$/.exec(t)) && /\b(old|age)\b/.test(t)) {
    const s = m[1].trim(), d = /^\d{4}$/.test(s) ? new Date(Number(s), 0, 1) : new Date(s);
    if (!Number.isNaN(d.getTime()) && d < now) { let y = now.getFullYear() - d.getFullYear(); if (!/^\d{4}$/.test(s) && (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate()))) y--; return /^\d{4}$/.test(s) ? `**${y - 1} or ${y} years old** (depending on the birthday this year)` : `**${y} years old**`; }
  }
  // "days between 1 March and 25 December 2026"
  if ((m = /\b(?:days?|weeks?) (?:between|from) (.+?) (?:and|to|until|till) (.+?)$/.exec(t))) {
    const yr = now.getFullYear(), A = new Date(/\d{4}/.test(m[1]) ? m[1] : `${m[1]} ${yr}`), B = new Date(/\d{4}/.test(m[2]) ? m[2] : `${m[2]} ${yr}`);
    if (!Number.isNaN(A.getTime()) && !Number.isNaN(B.getTime())) { const days = Math.round(Math.abs(B - A) / 86400000); return `**${days.toLocaleString()} day${days === 1 ? "" : "s"}**${days >= 14 ? ` (about ${fmt(days / 7, 1)} weeks)` : ""} between ${A.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} and ${B.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.`; }
  }
  // "what day is 25 december 2026"
  if ((m = /^what day (?:is|was|will be) (.+?)$/.exec(t))) { const d = new Date(m[1]); if (!Number.isNaN(d.getTime())) return `**${d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}**`; }
  // "time in london", "what time is it in dubai"
  const ZONES = { london: "Europe/London", uk: "Europe/London", lagos: "Africa/Lagos", abuja: "Africa/Lagos", kano: "Africa/Lagos", nigeria: "Africa/Lagos", accra: "Africa/Accra", ghana: "Africa/Accra", nairobi: "Africa/Nairobi", johannesburg: "Africa/Johannesburg", cairo: "Africa/Cairo", dubai: "Asia/Dubai", makkah: "Asia/Riyadh", mecca: "Asia/Riyadh", riyadh: "Asia/Riyadh", jeddah: "Asia/Riyadh", "new york": "America/New_York", washington: "America/New_York", toronto: "America/Toronto", "los angeles": "America/Los_Angeles", paris: "Europe/Paris", berlin: "Europe/Berlin", istanbul: "Europe/Istanbul", beijing: "Asia/Shanghai", china: "Asia/Shanghai", tokyo: "Asia/Tokyo", india: "Asia/Kolkata", delhi: "Asia/Kolkata", sydney: "Australia/Sydney" };
  if ((m = /\btime (?:is it )?(?:now )?in ([a-z ]{2,20})$/.exec(t)) && ZONES[m[1].trim()]) {
    const z = ZONES[m[1].trim()];
    return `It's **${now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: z })}** in ${m[1].trim().replace(/\b\w/g, (c) => c.toUpperCase())} (${now.toLocaleDateString("en-GB", { weekday: "long", timeZone: z })}).`;
  }
  return null;
}

/* ---------- writing: drafts and rewrites from her Writer engine ---------- */
const CONTENT_HEAVY = new Set(["essay", "report", "proposal"]);
/** "write a resignation letter…", "draft minutes of meeting" → a document; null when the AI should write it. */
export function draftDoc(text) {
  const t = String(text || "").trim();
  if (t.length > 400 || !/\b(write|draft|create|make|prepare|compose|generate|give me|need|template|sample)\b/i.test(t)) return null;
  const d = draft(t); if (!d) return null;
  const q = t.toLowerCase();
  const id = (d.title || "").toLowerCase();
  if ([...CONTENT_HEAVY].some((k) => id.includes(k) || new RegExp(`\\b${k}`).test(q)) && !/\b(outline|template|plan|format|sample|structure)\b/.test(q)) return null;
  return d;
}
/** "fix the grammar: …", "make this formal: …", "shorten this:\n…" → the rewritten text; null otherwise. */
export function rewrite(text) {
  const m = /^\s*([^:\n]{3,80}?)\s*[:\n]\s*([\s\S]{25,})$/.exec(String(text || "")) || /^\s*(.{3,80}?)\s*["“]([\s\S]{25,})["”]\s*$/.exec(String(text || ""));
  if (!m) return null;
  const instruction = m[1], body = m[2].trim();
  if (!/\b(fix|correct|proofread|grammar|spelling|formal|professional|simpl|easier|shorten|shorter|condense|summari[sz]e|bullet|list|checklist|numbered|title case|sentence case|upper ?case|lower ?case|capital|sort|alphabeti[sz]e|duplicate|word count|how many words|table)\b/i.test(instruction)) return null;
  const e = edit(instruction, body); if (!e) return null;
  return e.mode === "say" ? { md: e.say, say: "" } : e.md ? { md: e.md, say: e.say || "" } : null;
}
/** "make slides from this: <notes>" → a deck built from the notes (no AI); null otherwise. */
export function notesToSlides(text) {
  const m = /^\s*(?:please\s+)?(?:make|turn|create|convert|build|prepare)[^:\n]{0,60}\b(?:slides?|presentation|powerpoint|deck)\b[^:\n]{0,40}[:\n]\s*([\s\S]{120,})$/i.exec(String(text || ""));
  if (!m) return null;
  const deck = deckFromText(m[1]);
  if (!deck || deck.slides.length < 3) return null;
  const first = deck.slides[0];
  if (/^#|…$/.test(first.title) && deck.slides[1]) first.title = deck.slides[1].title; // a heading, not a cut-off sentence
  deck.topic = first.title;
  return deck;
}

/** v2.42 "where is my file?" — the real places, not a guess (the AI used to invent menus and folders). */
export function whereFiles(text) {
  const t = norm(text);
  if (!/\b(where|how (do|can) i (find|get|see|open)|can'?t find|cannot find|lost)\b/.test(t) || !/\b(file|files|pdf|document|documents|doc|photo|picture|image|download|downloads|slides|presentation|spreadsheet|excel|word|scan|scans|it)\b/.test(t)) return null;
  return { md: "Here's where your files are:\n\n- **In this chat:** each file Simrah makes is a card in the chat. Scroll up and tap **Open**, **Download** or **Share**.\n- **Downloads:** tapping **Download** saves a copy in your phone's **Downloads** folder (open your phone's Files app).\n- **Simrah Docs:** scans and PDFs are in **Docs → Your documents**; Word, Excel and PowerPoint files are in **Docs → Create and edit**.\n\nFiles are kept on this phone, not online, so they don't appear on another phone.", followups: ["Open Simrah Docs"] };
}
