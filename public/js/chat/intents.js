// v2.36 Simrah Chat: the phone answers first. Each message is matched against the app's own tools and quick answers
// (no AI, works offline): calculations, percentages, unit conversions, date and time, opening a tool, and running file
// tools on attachments (compress, convert, scan, sign, merge). Only when nothing fits — or the person asks for
// information — does the chat call Simrah's AI. Pure functions: no DOM, so they can be tested.
import { workbook } from "../docs/sheetcalc.js";
import { docEditAsk } from "../docs/editplan.js";

const norm = (s) => String(s || "").toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
const has = (t, re) => re.test(t);

/* ---------- quick answers ---------- */
function calc(t) {
  let s = t.replace(/^(please\s+)?(calculate|compute|what('s| is)|solve|find|how much is|evaluate)\s+/i, "").replace(/\?+$/, "").trim();
  s = s.replace(/×|x(?=\s*\d)/g, "*").replace(/÷/g, "/").replace(/\bplus\b/g, "+").replace(/\bminus\b/g, "-").replace(/\btimes\b|\bmultiplied by\b/g, "*").replace(/\bdivided by\b|\bover\b/g, "/").replace(/\bsquared\b/g, "^2").replace(/\bcubed\b/g, "^3").replace(/\bsquare root of\s*(\d+(\.\d+)?)/g, "SQRT($1)").replace(/₦|\bnaira\b|,(?=\d{3})/g, "");
  const pct = /^(\d+(\.\d+)?)\s*%\s*of\s*(\d+(\.\d+)?)$/.exec(s);
  if (pct) { const v = (Number(pct[1]) / 100) * Number(pct[3]); return `**${pct[1]}% of ${Number(pct[3]).toLocaleString("en-NG")} = ${fmt(v)}**`; }
  const ofPct = /^(\d+(\.\d+)?)\s+(?:is )?what (?:percent|percentage|%) of\s+(\d+(\.\d+)?)$/.exec(s);
  if (ofPct) return `**${ofPct[1]} is ${fmt((Number(ofPct[1]) / Number(ofPct[3])) * 100)}% of ${ofPct[3]}**`;
  if (!/^[\d\s+\-*/^().%,A-Z]+$/i.test(s) || !/\d/.test(s) || !/[+\-*/^%(]|SQRT/i.test(s) || /[a-z]{2,}/i.test(s.replace(/SQRT|ROUND|ABS|PI|POWER|MOD|INT/gi, ""))) return null;
  try { const v = workbook([{ name: "S", cells: { A1: "=" + s } }]).value(0, "A1"); if (typeof v === "number" && Number.isFinite(v)) return `**${s.replace(/\*/g, "×").replace(/\//g, "÷")} = ${fmt(v)}**`; } catch { /* not maths */ }
  return null;
}
const fmt = (v) => (Number.isInteger(v) ? v.toLocaleString("en-NG") : Number(v.toFixed(6)).toLocaleString("en-NG", { maximumFractionDigits: 6 }));
const UNITS = { km: ["m", 1000], m: ["m", 1], cm: ["m", 0.01], mm: ["m", 0.001], mile: ["m", 1609.344], miles: ["m", 1609.344], ft: ["m", 0.3048], feet: ["m", 0.3048], foot: ["m", 0.3048], inch: ["m", 0.0254], inches: ["m", 0.0254], yard: ["m", 0.9144], yards: ["m", 0.9144],
  kg: ["g", 1000], g: ["g", 1], lb: ["g", 453.592], lbs: ["g", 453.592], pound: ["g", 453.592], pounds: ["g", 453.592], oz: ["g", 28.3495], tonne: ["g", 1e6], ton: ["g", 1e6],
  l: ["l", 1], litre: ["l", 1], liter: ["l", 1], litres: ["l", 1], ml: ["l", 0.001], gallon: ["l", 3.78541], gallons: ["l", 3.78541], acre: ["a", 4046.86], acres: ["a", 4046.86], hectare: ["a", 10000], hectares: ["a", 10000], plot: ["a", 464.5], plots: ["a", 464.5] };
function convert(t) {
  const temp = /(-?\d+(?:\.\d+)?)\s*°?\s*(c|f|celsius|fahrenheit)\s+(?:to|in)\s+°?\s*(c|f|celsius|fahrenheit)\b/.exec(t);
  if (temp) { const v = Number(temp[1]), from = temp[2][0], to = temp[3][0]; if (from === to) return null; const r = from === "c" ? v * 9 / 5 + 32 : (v - 32) * 5 / 9; return `**${v}°${from.toUpperCase()} = ${fmt(Math.round(r * 10) / 10)}°${to.toUpperCase()}**`; }
  const m = /(-?\d+(?:\.\d+)?)\s*([a-z]+)\s+(?:to|in|into)\s+([a-z]+)\b/.exec(t);
  if (!m || !UNITS[m[2]] || !UNITS[m[3]] || UNITS[m[2]][0] !== UNITS[m[3]][0]) return null;
  return `**${fmt(Number(m[1]))} ${m[2]} = ${fmt(Number(m[1]) * UNITS[m[2]][1] / UNITS[m[3]][1])} ${m[3]}**`;
}
function datetime(t, now = new Date()) {
  if (/^(what('s| is) (the )?time( now)?|time now|current time)\??$/.test(t)) return `It's **${now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}**.`;
  if (/^(what('s| is) (the )?(date|day)( today)?|today'?s date|what day is (it|today))\??$/.test(t)) return `Today is **${now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}**.`;
  const d = /^(how many days|days) (until|till|to|before) (.+?)\??$/.exec(t);
  if (d) { const target = new Date(/\b\d{4}\b/.test(d[3]) ? d[3] : `${d[3]} ${now.getFullYear()}`); if (!Number.isNaN(target.getTime())) { if (target < now) target.setFullYear(target.getFullYear() + 1); const days = Math.ceil((target - now) / 86400000); return `**${days} day${days === 1 ? "" : "s"}** until ${target.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}.`; } }
  return null;
}

/* ---------- v2.39 research and business sums, on the phone ---------- */
const naira = (v) => `₦${Math.round(v).toLocaleString("en-NG")}`;
const num = (s) => Number(String(s).replace(/[₦,\s]/g, "").replace(/k$/i, "000"));
/** "sample size for 95% confidence, 5% margin, population 2000" (Cochran, with the finite-population correction). */
export function sampleSize(t) {
  if (!/\bsample size\b/.test(t)) return null;
  const conf = Number((/(\d{2}(?:\.\d+)?)\s*%?\s*(?:confidence|ci|level)/.exec(t) || /confidence (?:of |level of )?(\d{2})/.exec(t) || [])[1] || 95);
  const z = { 90: 1.645, 95: 1.96, 98: 2.326, 99: 2.576 }[Math.round(conf)] || 1.96;
  const e = Number((/(\d+(?:\.\d+)?)\s*%?\s*(?:margin|error|precision)/.exec(t) || /margin (?:of error )?(?:of )?(\d+(?:\.\d+)?)/.exec(t) || [])[1] || 5) / 100;
  const p = Number((/(?:proportion|prevalence|p\s*=)\s*(?:of\s*)?(\d+(?:\.\d+)?)\s*%?/.exec(t) || [])[1] || 50) / 100;
  const N = num((/population(?: size)?(?: of| is|=)?\s*([\d,]+k?)/.exec(t) || [])[1] || 0);
  const n0 = (z * z * p * (1 - p)) / (e * e), n = N > 0 ? n0 / (1 + (n0 - 1) / N) : n0;
  return `**Sample size: ${Math.ceil(n)}**\n\n- Confidence ${Math.round(conf)}% (z = ${z}), margin of error ${+(e * 100).toFixed(2)}%, expected proportion ${Math.round(p * 100)}%${N ? `, population ${N.toLocaleString("en-NG")}` : ""}.\n- Formula: n₀ = z²·p(1−p)/e² = ${n0.toFixed(1)}${N ? `; corrected for the population: n = n₀ / (1 + (n₀−1)/N)` : ""}.\n- Add 10% for non-response: **${Math.ceil(n * 1.1)}**.`;
}
/** "profit if I buy at 4500 and sell at 6000, 20 pieces" */
export function profit(t) {
  const m = /\b(?:buy|bought|cost(?: price)?)\s*(?:at|for|is|=)?\s*₦?\s*([\d,]+k?)\b.*?\b(?:sell|sold|selling(?: price)?)\s*(?:at|for|is|=)?\s*₦?\s*([\d,]+k?)/.exec(t);
  if (!m || !/\b(profit|margin|gain|markup|loss|make)\b/.test(t)) return null;
  const cost = num(m[1]), price = num(m[2]), qty = num((/(\d[\d,]*)\s*(?:pieces|pcs|units|items|bags|cartons|packs|tins|crates|pairs|of them)\b/.exec(t) || /\b(?:qty|quantity)\s*(?:of\s*)?(\d+)/.exec(t) || [])[1] || 1) || 1;
  const each = price - cost, margin = price ? (each / price) * 100 : 0, markup = cost ? (each / cost) * 100 : 0;
  return `**${each >= 0 ? "Profit" : "Loss"}: ${naira(Math.abs(each * qty))}**${qty > 1 ? ` on ${qty} (${naira(Math.abs(each))} each)` : ""}\n\n- Margin: **${margin.toFixed(1)}%** of the selling price\n- Markup: **${markup.toFixed(1)}%** on the cost\n- To make a 30% margin, sell at ${naira(cost / 0.7)}.`;
}
/** "invoice for Amina Bello: 3 bags of rice at 45000, delivery 5000" → { customer, items: [{ name, qty, price }] } */
export function parseInvoice(text) {
  const m = /^\s*(?:make |create |prepare |write |send )?(?:an? |the )?(?:invoice|bill|quote|quotation|receipt)\s+(?:for|to)\s+([^:,\n]+?)\s*(?:[:,\n-]|$)([\s\S]*)$/i.exec(text);
  if (!m) return null;
  const kind = /receipt/i.test(text) ? "Receipt" : /quot/i.test(text) ? "Quotation" : "Invoice";
  const items = [];
  for (const part of m[2].split(/[,;\n]|\band\b/i).map((s) => s.trim()).filter(Boolean)) {
    const a = /^(\d+(?:\.\d+)?)\s*(?:x\s*)?(.+?)\s+(?:at|@|for|each at)\s*₦?\s*([\d,]+(?:\.\d+)?k?)(?:\s*each)?$/i.exec(part) || /^(.+?)\s*[-:]?\s*₦?\s*([\d,]+(?:\.\d+)?k?)$/.exec(part);
    if (!a) continue;
    if (a.length === 4) items.push({ name: a[2].replace(/^of\s+/i, ""), qty: Number(a[1]), price: num(a[3]) }); else items.push({ name: a[1], qty: 1, price: num(a[2]) });
  }
  return { kind, customer: m[1].trim(), items: items.filter((i) => i.name && Number.isFinite(i.price)) };
}
/** "find papers on malaria vaccines in children" → the topic */
export function paperTopic(t) {
  const m = /\b(?:find|search|look for|get|show me|recent|latest)\b(?: me)?(?: (?:some|recent|the latest|new|good))?(?: (?:research|academic|journal|scholarly))? (?:papers?|articles?|studies|literature|publications|research)\b(?: (?:on|about|for|regarding|into|in))?\s+(.{3,200})$/.exec(t);
  return m ? m[1].replace(/[?.]+$/, "").trim() : null;
}

/* ---------- tools ---------- */
// [id, test, path or null, what Simrah says]. Tests run on the lower-cased message.
const OPEN = [
  ["scan", /\b(scan|scanner)\b/, "/docs?scan=1", "Opening the scanner. Hold the phone over the page; it takes the picture when steady."],
  ["passport", /passport (photo|picture|size)/, "/docs/image?tool=passport", "Here's the passport photo maker: 35 × 45 mm with a white background."],
  ["bg", /remove (the )?background/, "/docs/image?tool=bg", "Here's background removal for pictures."],
  ["imgsize", /(compress|reduce|resize|shrink).*(image|photo|picture|pic)|(image|photo|picture).*(kb|smaller|compress|resize)/, "/docs/image?tool=size", "Image tools will make it the size you need."],
  ["image-tools", /image tools?|edit (a |my |this )?(photo|picture|image)|crop (a |my |this )?(photo|picture|image)|watermark/, "/docs/image", "Opening Image tools."],
  // v3.5 the video editor (a video made from a description belongs to Video Studio, so "make a video about …" is left alone)
  ["simcut", /\bsim ?cut\b|\bcap ?cut\b|\bvideo (editor|editing)\b|\b(edit|cut|trim|join|merge|combine|split|shorten|crop|rotate|caption|subtitle|compress) (?:(?:a|an|my|this|the|some|these|two|our) )?(?:[a-z]+ )?(videos?|clips?|reels?)\b|\b(add|put) (music|captions?|subtitles?|text|words|a voice ?over) (to|on|in) (?:(?:a|my|this|the|our) )?(?:[a-z]+ )?(video|clip|reel)\b|\b(slow ?motion|reverse|speed up) (?:(?:a|my|this|the) )?(video|clip)\b/, "/simcut", "Opening Simcut, the video editor. Your video stays on your phone."],
  ["letter", /(write|draft|create|make|new) (me )?(a |an )?(formal |official |application )?letter/, null, null],
  ["write", /\b(new|create|open|start) (a |an )?(?:[a-z]+ ){0,2}(word )?(document|doc|docx)\b|\bword processor\b/, "/docs/write", "A new document is ready."],
  ["sheet", /\b(new|create|make|open|start|build) (a |an |my )?(?:[a-z0-9-]+ ){0,3}(spreadsheet|excel|sheet|budget)\b/, null, null],
  ["slides", /\b(new|create|make|start|build) (a |an |my )?(?:[a-z0-9-]+ ){0,3}(presentation|slides?|powerpoint|ppt|slide deck|deck)\b/, "/docs/slides", "A new presentation is ready."],
  ["office-open", /\bopen (a |my )?(word|excel|powerpoint|docx|xlsx|pptx) file\b/, "/docs/file", "Choose the file to open and edit."],
  ["docs", /\b(my documents|my files|simrah docs|pdf tools?|sign (a |this |my )?(document|pdf|form)|merge (pdfs?|files)|split (a |the )?pdf)\b/, "/docs", "Opening Simrah Docs."],
  ["signature", /\b(my signature|save (my )?signature|upload (my )?signature)\b/, "/docs?sig=1", "Here you can draw, type or upload your signature and keep it on this phone."],
  ["cv", /\b(cv|resume|résumé|curriculum vitae|cover letter)\b/, "/cv", "CV Studio builds a professional CV, tailored to the job, with a cover letter."],
  ["gizmo", /\b(flash ?cards?|quiz me|gizmo|test me on)\b/, "/recall", "Simrah Gizmo turns any topic or notes into flashcards and quizzes."],
  ["pro", /\b(pro cent(re|er)|professional exams?|my certification|exam readiness|cpd (hours|points)|career map|licen[cs]e renewal)\b/, "/pro", "Opening the Professional Center."],
  ["faith", /\b(my faith|open (the |my )?bible|read (the |my )?bible|daily devotion|prayer journal)\b/, "/faith", "Opening My Faith."],
  ["deen", /\b(prayer times?|salah times?|qibla|azkar|adhkar|my deen)\b/, "/deen", "Opening My Deen."],
  ["quran", /\b(open|read) (the )?qur'?an\b/, "/deen/quran", "Opening the Qur'an."],
  ["imagegen", /\b(generate|create|draw|make|design) (an? |me an? )?(image|picture|logo|flyer|poster|illustration)\b/, null, null],
  ["code", /\b(coding studio|write (some )?code|html page|build a website)\b/, "/code-studio", "Coding Studio has a live preview, and I can help you there."],
  ["news", /\b(latest news|headlines|simrah news|news today)\b/, "/library/news", "Here are today's headlines."],
  ["identify", /\b(identify|what (plant|animal|insect|bird) is (this|that))\b/, "/identify", "Snap it and Simrah will identify it."],
  ["plans", /\b(my plan|subscription|upgrade|pricing|billing)\b/, "/plans", "Here are the plans and your billing."],
  ["support", /\b(contact support|talk to (a )?human|report a (problem|bug)|customer care)\b/, "/support", "Here's Help and support."],
  ["settings", /\b(settings|my profile|my account|change (my )?password)\b/, "/me", "Opening your profile and settings."],
  ["timetable", /\b(timetable|study plan|reminders?)\b/, "/timetable", "Opening your timetable and reminders."],
  ["research", /\b(find (research )?papers|literature search|research project)\b/, "/research/discover", "Research Discover searches millions of papers."],
  ["medical", /\bopen (the )?(medical|health) desk\b/, "/health", "Opening the Medical Desk."],
  ["safe", /\b(open (simrah )?safe|safe journey|emergency card|share my (trip|journey)|fake call)\b/, "/safe", "Opening Simrah Safe."],
  ["scam", /\b(scam (shield|check(er)?)|open scam shield|check (this|a) (message|link|offer) for (a )?scams?|is this (message |link |offer |job )?a scam)\b/, "/scam", "Paste it into Scam Shield. The check happens on your phone."],
  ["handshake", /\b(open handshake|loan agreement|sign an agreement|iou)\b/, "/handshake", "Opening Handshake, where both of you sign."],
  ["ajo", /\b(ajo|esusu|adashe|adashi|savings circle)\b/, "/ajo", "Opening Ajo."],
  ["power", /\b(power planner|solar calculator|what size (of )?(inverter|solar|battery))\b/, "/power", "Opening Power Planner."],
  ["classcount", /\b(class count|(my )?(lecture|class) attendance|how many (classes|lectures) can i (still )?miss)\b/, "/classes", "Opening Class Count."],
  ["logbook", /\b((siwes|nysc|teaching practice|it) log ?book|open (my )?log ?book|work diary)\b/, "/logbook", "Opening your Logbook."],
  ["fieldwork", /\b(open fieldwork|(create|make|build) (a |my )?(questionnaire|survey))\b/, "/fieldwork", "Opening Fieldwork, where you make it and collect answers."],
  ["payslip", /\b(payslip( check)?|check my (paye|salary tax)|paye calculator|take[- ]home pay)\b/, "/payslip", "Opening Payslip Check."],
  ["recorder", /\b(open (the )?recorder|record (a|my|this|the) (lecture|class|meeting))\b/, "/recorder", "Opening the Recorder."],
  ["law", /\bopen (simrah )?law\b/, "/law", "Opening Simrah Law."],
  ["chef", /\bopen chef\b/, "/chef", "Opening Chef Simrah."],
  ["translate", /\bopen translate\b|\btranslate (a |this )?(photo|picture|sign)\b/, "/translate", "Opening Simrah Translate."],
];
/** Things worth sending to the AI even when a word matches (questions, explanations, writing). */
const wantsAi = (t) => /^(what|why|how|who|when|where|which|explain|tell me|describe|is it|are there|can you explain|should i|compare|summari[sz]e|write|draft|help me (write|understand)|give me)\b/.test(t) && !/\b(open|go to|take me|start|launch)\b/.test(t);
/** Needs current information from the web. */
// v2.41 narrower: each web search is billed on top of the answer. News and the dollar rate are answered free by the
// server first; "today" or "current" alone ("what should I cook today") no longer searches the web.
export const wantsWeb = (t) => { const x = norm(t); return /\b(latest|breaking|news|headlines?|weather|forecast|who won|scores?|live score|election results?|fixtures?)\b/.test(x) || (/\b(today|now|current|currently|this week|this month|recent|recently|20\d\d)\b/.test(x) && /\b(price|prices|cost of|rate|petrol|fuel|president|governor|minister|ceo|happening|result|results|match|game|released|launch|update|policy|law|ban|strike)\b/.test(x)); };

/**
 * route(text, { attachments: [{ kind: 'image'|'pdf'|'doc'|'office' }], env, isStudent }) →
 *   { kind: 'answer', md } | { kind: 'open', path, say, id } | { kind: 'file', op, args, say } | null (→ AI)
 */
export function route(text, ctx = {}) {
  const t = norm(text), att = ctx.attachments || [];
  if (!t && !att.length) return null;
  // file tools on attachments
  if (att.length) {
    const imgs = att.filter((a) => a.kind === "image"), kb = /(\d{1,5})\s*(kb|k\b)/.exec(t), mb = /(\d+(\.\d+)?)\s*mb/.exec(t);
    // v2.64 fill a spreadsheet template from the other attached sheets ("populate the attached salary template")
    const sheetsAtt = att.filter((a) => /\.(xlsx?|xlsm|csv|tsv)$/i.test(a.name || ""));
    if (sheetsAtt.length >= 2 && sheetsAtt.length === att.length && /\b(populat|fill|complete|prepare|merge|match|combine|put|enter|transfer|map|update|use)\w*\b/.test(t) && /\b(template|format|form|schedule|sheet|excel|layout|payroll|salary)\b/.test(t) || sheetsAtt.length >= 2 && /\bfor (everyone|everybody|all)\b/.test(t)) return { kind: "file", op: "fillsheet", args: { instruction: String(text).trim() }, say: "Reading your sheets and filling the template…" };
    // v2.61 write on the document itself: names, signatures, dates, ticks ("add my name and signature as no. 4")
    const de = docEditAsk(text, att);
    if (de) return { kind: "file", op: "docedit", args: { ...de, instruction: String(text).trim() }, say: de.sign ? "Looking at the page and signing it for you…" : "Looking at the page and writing it in…" };
    // v2.42 picture jobs done right here (passport, background, rotate, filters, crop, resize, watermark, collage…)
    const ia = imgs.length ? imageAsk(text) : null;
    if (ia) return { kind: "file", op: "image", args: ia, say: { passport: "Making your passport photo…", bg: "Removing the background…", collage: "Joining the pictures…" }[ia.act] || "Working on the picture…" };
    // v2.42 PDFs get smaller in the chat too (Simrah used to say she had done it without doing it)
    const pdfs = att.filter((a) => a.kind === "pdf");
    if (pdfs.length && !imgs.length && /(compress|reduce|shrink|smaller|lighter|size|under|below|less than|kb|mb)/.test(t) && !/\b(word|docx|summar|explain|translate)\b/.test(t)) return { kind: "file", op: "pdfsmall", args: { level: /smallest|tiny|whatsapp|as small|very small|even smaller|\d+\s*kb/.test(t) ? "small" : "standard" }, say: "Making the PDF smaller…" };
    if (imgs.length && /(compress|reduce|resize|shrink|smaller|under|below|less than|kb|mb)/.test(t) && !/pdf/.test(t)) return { kind: "file", op: "compress", args: { kb: kb ? Number(kb[1]) : mb ? Math.round(Number(mb[1]) * 1024) : 200 }, say: `Compressing to under ${kb ? kb[1] + " KB" : mb ? mb[1] + " MB" : "200 KB"}…` };
    if (/\b(to|into|as) (a |one )?pdf\b|\bmake (it|them|this|these|that) (into )?(a |one )?pdf\b|\bmerge\b|\bcombine\b|\bjoin (them|these)\b/.test(t)) return { kind: "file", op: "pdf", args: {}, say: att.length > 1 ? "Joining them into one PDF…" : "Making a PDF…" };
    if (/\b(to|into|as) (a )?(word|docx)\b/.test(t)) return { kind: "file", op: "word", args: {}, say: "Turning it into an editable Word document…" };
    if (/\b(to|into|as) (jpe?g|png|webp)\b/.test(t)) { const f = /(jpe?g|png|webp)/.exec(t)[1]; return { kind: "file", op: "convert", args: { type: f.startsWith("jp") ? "image/jpeg" : `image/${f}` }, say: `Converting to ${f.toUpperCase()}…` }; }
    if (/\b(sign|signature)\b/.test(t)) return { kind: "file", op: "docs", args: { do: "sign" }, say: "Opening it in Simrah Docs so you can sign it…" };
    if (/\b(edit|open in docs|scan|clean|crop)\b/.test(t)) return { kind: "file", op: "docs", args: {}, say: "Opening it in Simrah Docs…" };
    return null; // questions about the attachment go to the AI
  }
  // v2.42.6 "search my notes for photosynthesis", "find invoice in my documents": the phone's own search (MiniSearch)
  // v2.90.4 Simrah Maps: directions, "take me to", "nearest pharmacy", "where is"
  const mp = /^(?:please\s+)?(?:(?:give me |show me |get me )?(?:the )?directions? (?:to|for) (.+)|navigate (?:me )?to (.+)|take me to (.+)|how (?:do|can) i (?:get|go|drive|walk) to (.+)|route to (.+)|(?:find|show|where(?:'s| is)) (?:me )?(?:the )?(nearest|closest|nearby) (.+)|where is (.+) on (?:the )?map|open (?:the )?map|show (?:me )?(?:the )?map|map of (.+))\??$/.exec(t);
  if (mp) { const place = (mp[1] || mp[2] || mp[3] || mp[4] || mp[5] || (mp[6] ? `${mp[6]} ${mp[7]}` : "") || mp[8] || mp[9] || "").replace(/[?.!]+$/, "").trim(); const near = !!mp[6]; return { kind: "answer", md: `${place ? (near ? `Here is what is ${place.replace(/^(nearest|closest|nearby)\s+/i, "")} around you.` : `Finding the way to **${place}**. Tap Directions to start.`) : "Here is the map."}\n\n[[map${place ? `: ${near ? "near " : ""}${place.replace(/^(nearest|closest|nearby)\s+/i, "").replace(/[\]\[]/g, "")}` : ""}]]` }; }
  const fm = /^(?:search|find|look for|look up)\s+(?:my\s+(?:notes|courses|lessons|docs|documents|files|chats|phone|flashcards)\s+for\s+(.+)|(.+?)\s+in\s+my\s+(?:notes|courses|lessons|docs|documents|files|chats|phone|flashcards))\??$/.exec(t);
  if (fm) { const what = (fm[1] || fm[2]).replace(/^["'“]|["'”]$/g, "").trim(); if (what) return { kind: "open", path: `/find?q=${encodeURIComponent(what)}`, say: `Searching your phone for “${what}”: courses, documents and chats.`, id: "find", auto: true }; }
  const q = sampleSize(t) || profit(t) || calc(t) || convert(t) || datetime(t);
  if (q) return { kind: "answer", md: q };
  const inv = parseInvoice(text);
  if (inv) return { kind: "make", what: "invoice", data: inv, id: "invoice" };
  const topic = ctx.env === "research" ? paperTopic(t) : null;
  if (topic) return { kind: "papers", q: topic, id: "papers" };
  const explicit = /^(open|go to|take me to|launch|start|show( me)?)\b/.test(t);
  if (!explicit && wantsAi(t)) return null;
  for (const [id, re, path, say] of OPEN) {
    if (!re.test(t)) continue;
    if (id === "letter") return { kind: "open", path: "/docs/write?t=letter", say: "A formal letter template is ready in Writer. Tell me who it's to and what it's about and I'll draft it here, or edit the template.", id };
    if (id === "sheet") return { kind: "open", path: /budget/.test(t) ? "/docs/sheet?t=budget" : "/docs/sheet", say: /budget/.test(t) ? "A monthly budget sheet is ready; the totals work them out for you." : "A new spreadsheet is ready.", id };
    if (id === "imagegen") { const m = /(?:of|showing|with|for)\s+(.+)$/.exec(t); return { kind: "open", path: `/image-studio${m ? `?prompt=${encodeURIComponent(m[1].slice(0, 300))}` : ""}`, say: "Image Studio will create it. Each picture shows its price before it's made.", id }; }
    if (id === "timetable" && !ctx.isStudent) continue;
    if (id === "research" && ctx.env !== "research") continue;
    return { kind: "open", path, say, id, auto: explicit };
  }
  return null;
}

/* ---------- v2.42 image jobs the chat does itself (public/js/chat/imageops.js) ---------- */
/**
 * "make it a passport photo", "remove the background", "rotate it left", "make it black and white", "crop it square",
 * "resize to 600x600", "add watermark CONFIDENTIAL", "join these side by side", "remove location data", "enhance it"
 * → { act, args } or null. Only used when pictures are attached (or the last files in the chat are pictures).
 */
export function imageAsk(text) {
  const t = norm(text);
  if (/\bpassport\b|\bvisa photo\b|\b35 ?x ?45\b|\bid (card )?photo\b/.test(t)) return { act: "passport", args: { white: !/\bkeep (my |the )?background\b/.test(t), sheet: /\b(a4|sheet|print|several|many|copies)\b/.test(t) ? (/4 ?x ?6|postcard/.test(t) ? "4x6" : "a4") : "single" } };
  if (/\b(remove|delete|erase|cut out|clear|take out|white(n)?)\b.{0,20}\bbackground\b|\bbackground\b.{0,12}\b(white|remove|transparent)\b|\bno background\b|\btransparent\b/.test(t)) return { act: "bg", args: { white: !/\btransparent\b|\bpng\b/.test(t) } };
  const rot = /\brotate\b.*?\b(left|right|anti-?clockwise|counter-?clockwise|clockwise|180|upside down|90)\b|\bupside down\b|\bturn (it |them )?(left|right|around)\b/.exec(t);
  if (rot) { const w = rot[1] || rot[2] || "right"; return { act: "rotate", args: { deg: /180|upside|around/.test(w) || /upside down/.test(t) ? 180 : /left|anti|counter/.test(w) ? -90 : 90 } }; }
  if (/\b(flip|mirror)\b/.test(t)) return { act: "flip", args: { vertical: /\bvertical|upside|top to bottom\b/.test(t) } };
  if (/\b(black and white|black & white|b ?& ?w|grey ?scale|gray ?scale|greyscale|monochrome)\b/.test(t)) return { act: "filter", args: { preset: "bw" } };
  const pre = /\b(vintage|warm(er)?|cool(er)?|vivid|bright(er|en)?)\b/.exec(t);
  if (pre && /\b(filter|make|look|effect|tone|colou?r|photo|picture|image|it)\b/.test(t)) return { act: "filter", args: { preset: pre[1].replace(/er$|en$/, "").replace(/^warm$/, "warm").replace(/^cool$/, "cool").replace(/^bright$/, "bright") } };
  if (/\b(enhance|improve|sharpen|fix (the )?(quality|lighting)|make (it )?(clear|clearer|sharper)|brighten|too dark)\b/.test(t)) return { act: "enhance", args: {} };
  const ratio = /\bcrop\b.*?\b(square|1:1|4:3|3:4|16:9|9:16|portrait|landscape|instagram|whatsapp dp|profile pic(ture)?)\b|\b(square|1:1) (crop|it|photo|picture)\b/.exec(t);
  if (ratio) { const r = ratio[1] || ratio[3] || "square"; return { act: "crop", args: { ratio: /square|1:1|instagram|whatsapp|profile/.test(r) ? "1:1" : /16:9|landscape/.test(r) ? "16:9" : /9:16/.test(r) ? "9:16" : /4:3/.test(r) ? "4:3" : "3:4" } }; }
  const dim = /\b(\d{2,5}) ?(?:x|by|×) ?(\d{2,5})\b/.exec(t);
  if (dim && /\b(resize|size|make|scale|dimension|pixels?|px)\b/.test(t)) return { act: "resize", args: { w: Number(dim[1]), h: Number(dim[2]) } };
  const pct = /\b(?:resize|scale|reduce|shrink)\b.*?\b(\d{1,3}) ?%/.exec(t);
  if (pct) return { act: "resize", args: { pct: Number(pct[1]) } };
  const raw = String(text || "").trim().replace(/[.!]+$/, "");
  const wm = /\b(?:watermark|stamp|write|put|add)\b(?: (?:the )?(?:text|word|words))?\s+["“']?([^"”']{2,40}?)["”']?\s+(?:on|across|over|to)\s+(?:it|this|them|the (?:photo|picture|image)s?)\b/i.exec(raw)
    || /\b(?:add (?:a |the )?)?watermark\b(?:\s+(?:it|this|them))?(?:\s+(?:with|saying|that says|reading))?[:\s]+["“']?([^"”']{2,40}?)["”']?$/i.exec(raw);
  if (wm && /watermark|stamp|write|put|add/i.test(raw)) return { act: "watermark", args: { text: wm[1].trim() } };
  if (/\b(collage|stitch|join|combine|merge|put)\b.{0,30}\b(side by side|together|one (image|picture|photo)|grid|collage|vertically|horizontally|on top)\b|\bcollage\b|\bstitch\b/.test(t) && !/\bpdf\b/.test(t)) return { act: "collage", args: { layout: /side by side|horizontal/.test(t) ? "row" : /vertical|on top|stitch|screenshot/.test(t) ? "column" : "grid" } };
  if (/\b(remove|strip|delete|clear)\b.{0,20}\b(location|gps|metadata|exif|hidden (details|data|info)|camera details)\b/.test(t)) return { act: "strip", args: {} };
  return null;
}
