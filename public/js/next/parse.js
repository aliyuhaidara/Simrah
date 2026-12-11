// v2.64 Simrah Next: plain-speech understanding that runs the same on the phone and on the server (and for WhatsApp),
// with no AI. Pure functions only: no DOM, no network. Each returns null when the words are not for it, so the chat can
// try them in turn and fall through to the AI.

const NUM_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100 };

/** "45k", "₦45,000", "N 2.5m", "45 thousand", "1,200.50" → a number of naira, or NaN. */
export function amountOf(raw) {
  const s = String(raw ?? "").toLowerCase().replace(/naira|ngn|₦/g, " ").replace(/^\s*n(?=\s*\d)/, "").trim();
  const m = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*(k|m|b|thousand|million|billion)?\b/.exec(s);
  if (!m) return NaN;
  let n = Number(m[1].replace(/,/g, "") + (m[2] ? `.${m[2]}` : ""));
  const unit = m[3] || "";
  if (unit === "k" || unit === "thousand") n *= 1e3;
  else if (unit === "m" || unit === "million") n *= 1e6;
  else if (unit === "b" || unit === "billion") n *= 1e9;
  return Math.round(n * 100) / 100;
}
const AMT = String.raw`(?:₦|ngn\s*|n\s?)?\d[\d,]*(?:\.\d+)?\s*(?:k|m|thousand|million)?(?:\s*naira)?`;
const amt = new RegExp(AMT, "i");
const qtyOf = (w) => { const s = String(w || "").toLowerCase(); return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NUM_WORDS[s] ?? null; };
const tidy = (s) => String(s || "").replace(/\s+/g, " ").replace(/^(?:of|some|the|my)\s+/i, "").replace(/[.,!?;:]+$/, "").trim();

/**
 * The trader's book, in plain words:
 *   "sold 3 bags of rice for 45k" · "sale 12,000 shoes" · "I sold soap 2500"            → { kind: "sale" }
 *   "spent 2000 on transport" · "bought 10 cartons of indomie for 85k" · "paid rent 50k" → { kind: "expense" }
 *   "Musa owes me 5000" · "gave Musa 5k on credit"                                      → { kind: "owed", who }
 *   "Musa paid 2000" · "Musa paid me back 2k"                                           → { kind: "repaid", who }
 *   "I owe Ada 3000"                                                                    → { kind: "owe", who }
 *   "sales today" · "my profit this week" · "who owes me" · "how much did I spend this month" → { report }
 */
export function parseLedger(text) {
  const t = String(text || "").trim().replace(/\s+/g, " ");
  if (!t || t.length > 200) return null;
  const low = t.toLowerCase();
  // Reports first: they carry no amount.
  if (/^(?:show |what(?:'s| is| are)? |how much (?:did i |have i )?)?(?:my )?(?:sales?|sold|profit|expenses?|spent|spend|spending|book|ledger|records?|business (?:summary|report))\b.*\b(?:today|yesterday|this week|last week|this month|last month|week|month|so far|all time)\b/i.test(low)
    || /^(?:my )?(?:sales|profit|expenses|ledger|book|business summary)\s*(?:report|summary)?\??$/i.test(low)) {
    const period = /yesterday/.test(low) ? "yesterday" : /last week/.test(low) ? "lastweek" : /week/.test(low) ? "week" : /last month/.test(low) ? "lastmonth" : /month/.test(low) ? "month" : /all time|so far/.test(low) ? "all" : "today";
    const focus = /profit/.test(low) ? "profit" : /expens|spen[dt]/.test(low) ? "expense" : /sale|sold/.test(low) ? "sale" : "summary";
    return { report: focus, period };
  }
  if (/^(?:who (?:owes|is owing) me|(?:my )?debtors|(?:list|show) (?:my )?debts?|who do i owe|my debts?)\??$/i.test(low)) return { report: /who do i owe|my debts?/.test(low) ? "owe" : "owed", period: "all" };
  if (/\?\s*$/.test(t) || /^(?:how|what|why|is|should|can|could|would|do|does)\b/i.test(t)) return null; // a question about money is for the AI
  // The price is the amount after "for/at/@", else the last amount; an earlier bare number is the quantity.
  const all = [...t.matchAll(new RegExp(AMT, "gi"))].filter((x) => /\d/.test(x[0]) && !/^\d+(?:\.\d+)?\s*$/.test(x[0]) || /\d/.test(x[0]));
  if (!all.length) return null;
  const a = all.find((x) => /(?:\bfor|\bat|@|\bof)\s*$/i.test(t.slice(0, x.index))) || all[all.length - 1];
  const amount = amountOf(a[0]);
  if (!(amount > 0) || amount > 1e10) return null;
  const rest = (t.slice(0, a.index) + " " + t.slice(a.index + a[0].length)).replace(/\s+(?:for|at|@)\s*$/i, "").replace(/\s+(?:for|at|@)\s+(?=\S*$)/i, " ").replace(/\s+/g, " ").trim();
  let m;
  if ((m = /^(?:i\s+)?(?:sold|sell|sale|sales of|made a sale of)\s+(.*)$/i.exec(rest)) || (m = /^(.*?)\s+sold$/i.exec(rest))) {
    let item = tidy(m[1].replace(/\b(?:for|at|@|today|yesterday)\b\s*$/i, "").replace(/\s+(?:for|at|@)\s*$/i, ""));
    item = item.replace(/\s+(?:for|at|@)$/i, "");
    const q = /^(\d+(?:\.\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred)\s+(.+)$/i.exec(item);
    const qty = q ? qtyOf(q[1]) : null;
    return { kind: "sale", amount, item: tidy(q && qty ? q[2] : item).slice(0, 80), qty: qty || null };
  }
  if ((m = /^(?:i\s+)?(?:spent|spend|paid for|paid|bought|buy|purchased|expense|expenses)\s*(?:on|for)?\s*(.*)$/i.exec(rest)) && !/\b(?:me|back)\b/i.test(rest)) {
    const item = tidy(m[1].replace(/^(?:on|for)\s+/i, "").replace(/\s+(?:for|on)$/i, ""));
    return { kind: "expense", amount, item: item.slice(0, 80) || "expense" };
  }
  if ((m = /^([a-z][a-z .'-]{0,40}?)\s+(?:owes|is owing|still owes)\s+me\b/i.exec(rest)) || (m = /^(?:i\s+)?gave\s+([a-z][a-z .'-]{0,40}?)\s+(?:goods\s+)?on credit/i.exec(rest)))
    return { kind: "owed", amount, who: tidy(m[1]).slice(0, 60) };
  if ((m = /^(?:i\s+)?owe\s+([a-z][a-z .'-]{0,40})$/i.exec(rest))) return { kind: "owe", amount, who: tidy(m[1]).slice(0, 60) };
  if ((m = /^([a-z][a-z .'-]{0,40}?)\s+(?:paid|repaid|paid me|paid me back|has paid|returned)\b/i.exec(rest))) return { kind: "repaid", amount, who: tidy(m[1]).slice(0, 60) };
  return null;
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
/** "7am", "7:30 pm", "19:00", "noon", "morning" → "HH:MM", or "" */
export function timeOf(s) {
  const low = String(s || "").toLowerCase();
  let m = /\b(\d{1,2})(?::|\.)(\d{2})\s*(am|pm)?\b/.exec(low) || /\b(\d{1,2})\s*(am|pm)\b/.exec(low);
  if (m) {
    let h = Number(m[1]), min = m[3] !== undefined || m.length === 4 ? Number(m[2]) : 0;
    const ap = m.length === 4 ? m[3] : m[2];
    if (m.length === 3) min = 0;
    if (ap === "pm" && h < 12) h += 12; if (ap === "am" && h === 12) h = 0;
    if (h > 23 || min > 59) return "";
    return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
  }
  m = /\b(?:at|by|around)\s+(\d{1,2})\b(?![:.]\d)/.exec(low);
  if (m && Number(m[1]) <= 12) { let h = Number(m[1]); if (/\b(evening|night|tonight|afternoon)\b/.test(low) || (!/\bmorning\b/.test(low) && h < 7)) h = h % 12 + 12; return `${String(h).padStart(2, "0")}:00`; }
  if (/\bnoon|midday\b/.test(low)) return "12:00";
  if (/\bmidnight\b/.test(low)) return "00:00";
  if (/\bmorning\b/.test(low)) return "07:00";
  if (/\bafternoon\b/.test(low)) return "14:00";
  if (/\bevening\b/.test(low)) return "18:00";
  if (/\bnight\b/.test(low)) return "21:00";
  return "";
}

/**
 * Routines and reminders that repeat, in plain speech:
 *   "remind me every morning at 7 to drink water" · "every Friday at 4pm remind me to pay contributions"
 *   "every weekday at 6:30am wake me for prayer" · "remind me daily at 9pm to take my drugs"
 *   "remind me in 2 hours to call mum" · "remind me tomorrow at 5pm to send the invoice"
 * → { text, time: "HH:MM", days: [0..6] } for a routine, or { text, at: Date } for a one-off.
 * One-off reminders on a calendar date are left to the phone's calendar (chat/when.js).
 */
export function parseRoutine(text, now = new Date()) {
  const t = String(text || "").trim().replace(/\s+/g, " ");
  if (!t || t.length > 240) return null;
  const low = t.toLowerCase();
  const isRemind = /\b(remind me|wake me|alert me|notify me|tell me|routine|nudge me)\b/.test(low);
  // one-off, relative: "remind me in 2 hours / 30 minutes to …"
  let m = /^(?:please\s+)?(?:remind|alert|nudge|tell) me in (\d{1,3}|an?|one|two|three|four|five|ten|fifteen|twenty|thirty) (minutes?|mins?|hours?|hrs?)\s+(?:to\s+|that\s+|about\s+)?(.+)$/i.exec(t);
  if (m) {
    const n = qtyOf(m[1]) || 1, ms = /^h/i.test(m[2]) ? n * 3600_000 : n * 60_000;
    if (ms > 48 * 3600_000) return null;
    return { text: tidyTask(m[3]), at: new Date(now.getTime() + ms) };
  }
  // one-off, today/tomorrow at a time
  m = /^(?:please\s+)?(?:remind|alert|nudge|tell|wake) me (today|tonight|tomorrow)(?: morning| evening| night)? (?:at|by) ([^,]+?)\s+(?:to|that|about|for)\s+(.+)$/i.exec(t)
    || /^(?:please\s+)?(?:remind|alert|nudge|tell|wake) me (?:to|that|about)\s+(.+?)\s+(today|tonight|tomorrow)(?: morning| evening| night)? (?:at|by) (.+)$/i.exec(t);
  if (m) {
    const [day, when, what] = /^(today|tonight|tomorrow)$/i.test(m[1]) ? [m[1], m[2], m[3]] : [m[2], m[3], m[1]];
    const hhmm = timeOf(when); if (!hhmm) return null;
    const at = new Date(now); at.setSeconds(0, 0); at.setHours(Number(hhmm.slice(0, 2)), Number(hhmm.slice(3)));
    if (/tomorrow/i.test(day)) at.setDate(at.getDate() + 1);
    if (at <= now) return null;
    return { text: tidyTask(what), at };
  }
  if (!/\b(every|each|daily|weekdays?|weekends?)\b/.test(low) || !isRemind) return null;
  let days = null;
  if (/\b(every ?day|daily|each day|every morning|every evening|every night|every afternoon)\b/.test(low)) days = [0, 1, 2, 3, 4, 5, 6];
  else if (/\bweekdays?\b/.test(low)) days = [1, 2, 3, 4, 5];
  else if (/\bweekends?\b/.test(low)) days = [0, 6];
  else { const d = DAYS.map((n, i) => (new RegExp(`\\b${n}s?\\b`).test(low) ? i : -1)).filter((i) => i >= 0); if (d.length) days = d; }
  if (!days) return null;
  const time = timeOf(low.replace(/\b(every|each)\s+(morning|evening|night|afternoon)\b/, (x) => (/\d/.test(low) ? "" : x)));
  if (!time) return null;
  const what = /\b(?:to|that|about|for)\s+(.+)$/i.exec(t.replace(/^.*?\b(?:remind|wake|alert|notify|tell|nudge) me\b/i, "").replace(/\b(?:every|each)\s+(?:day|morning|evening|night|afternoon|weekday|weekend|sunday|monday|tuesday|wednesday|thursday|friday|saturday)s?\b/gi, "").replace(/\b(?:daily|on weekdays|on weekends)\b/gi, "").replace(/\b(?:at|by)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?/gi, "").replace(/^\s*(?:at|by)\b/i, ""));
  const task = what ? tidyTask(what[1]) : tidyTask(t.replace(/^.*?\b(?:remind|wake|alert|notify|tell|nudge) me\b/i, ""));
  if (!task || task.length < 2) return null;
  return { text: task, time, days };
}
const tidyTask = (s) => String(s || "").replace(/\s+(?:at|by)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s*$/i, "").replace(/[.!?]+$/, "").replace(/^(?:to|that|about)\s+/i, "").trim().slice(0, 140);
export const describeDays = (days) => {
  const d = [...new Set(days || [])].sort();
  if (d.length === 7) return "every day";
  if (d.join() === "1,2,3,4,5") return "on weekdays";
  if (d.join() === "0,6") return "at weekends";
  return `every ${d.map((i) => DAYS[i][0].toUpperCase() + DAYS[i].slice(1)).join(", ")}`;
};

/** Paying in the chat: "buy 1000 airtime for 0803…", "recharge my MTN 500", "buy 2GB data", "pay electricity", "send 5k to …" */
export const NETWORKS = { mtn: "MTN", glo: "Glo", airtel: "Airtel", "9mobile": "9mobile" };
export const PREFIXES = {
  mtn: ["0703", "0706", "0803", "0806", "0810", "0813", "0814", "0816", "0903", "0906", "0913", "0916", "07025", "07026", "0704"],
  glo: ["0705", "0805", "0807", "0811", "0815", "0905", "0915"],
  airtel: ["0701", "0708", "0802", "0808", "0812", "0901", "0902", "0904", "0907", "0912", "0911"],
  "9mobile": ["0809", "0817", "0818", "0908", "0909"],
};
export function phoneOf(s) {
  const m = /(?:\+?234|0)\s?([789][01]\d)\s?(\d{3})\s?(\d{4})\b/.exec(String(s || "").replace(/[-()]/g, ""));
  return m ? `0${m[1]}${m[2]}${m[3]}` : "";
}
export function networkOf(phone) {
  const p = String(phone || "");
  for (const [k, list] of Object.entries(PREFIXES)) if (list.some((x) => p.startsWith(x))) return k;
  return "";
}
export function parsePay(text) {
  const t = String(text || "").trim().replace(/\s+/g, " ");
  if (!t || t.length > 200) return null;
  const low = t.toLowerCase();
  const net = /\b(mtn|glo|airtel|9mobile|etisalat)\b/.exec(low)?.[1]?.replace("etisalat", "9mobile") || "";
  const phone = phoneOf(t), mine = /\b(my|me|myself)\b/.test(low);
  const a = amt.exec(t.replace(phone, " ").replace(/\b\d+(?:\.\d+)?\s*(?:gb|mb)\b/gi, " "));
  const amount = a && /\d/.test(a[0]) ? amountOf(a[0]) : NaN;
  // v2.64.3 TV, JAMB and WAEC: "renew my dstv 1234567890", "pay gotv", "buy jamb pin", "I want a waec result checker pin"
  if (/\?\s*$/.test(t) || /^(?:how|what|why|is|should|can|could|would|do|does|when|where|which)\b/i.test(t)) return null;
  const tv = /\b(dstv|gotv|startimes|star ?times)\b/.exec(low)?.[1];
  if (tv && /\b(pay|renew|subscribe|subscription|recharge|buy|get|need|want|fund)\b/.test(low))
    return { kind: "tv", provider: tv.replace(/\s/g, "").replace("startimes", "startimes"), card: /\b(\d{8,12})\b/.exec(t.replace(phone, " "))?.[1] || "", action: /\brenew/.test(low) ? "renew" : "change", phone };
  if (/\bjamb\b/.test(low) && /\b(pin|e-?pin|form|vending)\b/.test(low) && /\b(buy|get|need|want|pay|purchase)\b/.test(low))
    return { kind: "jamb", de: /\b(direct entry|de)\b/.test(low), phone };
  if (/\bwaec\b/.test(low) && /\b(pin|checker|scratch|result card)\b/.test(low) && /\b(buy|get|need|want|pay|purchase)\b/.test(low))
    return { kind: "waec", phone };
  if (/\b(airtime|recharge|top ?up|credit|card)\b/.test(low) && /\b(buy|get|send|recharge|top ?up|load|need|want)\b/.test(low) && !/\bdata\b/.test(low))
    return { kind: "airtime", network: net || networkOf(phone), phone, mine: mine && !phone, amount: amount > 0 ? amount : null };
  if (/\b(data|bundle|gb|mb)\b/.test(low) && /\b(buy|get|send|subscribe|load|need|want|recharge)\b/.test(low)) {
    const size = /(\d+(?:\.\d+)?)\s*(gb|mb)\b/i.exec(t);
    return { kind: "data", network: net || networkOf(phone), phone, mine: mine && !phone, size: size ? `${size[1]}${size[2].toUpperCase()}` : "", amount: amount > 0 ? amount : null };
  }
  if (/\b(electricity|light bill|nepa|phcn|prepaid meter|meter|disco|power bill)\b/.test(low) && /\b(pay|buy|recharge|load|token|units?)\b/.test(low)) {
    const meter = /\b(\d{11,13})\b/.exec(t)?.[1] || "";
    return { kind: "electricity", meter, amount: amount > 0 ? amount : null };
  }
  if (/^(?:please\s+)?(?:send|transfer|pay)\b/.test(low) && /\b(to|into)\b/.test(low) && /\b(account|bank|\d{10})\b/.test(low) && amount > 0) {
    const acct = /\b(\d{10})\b/.exec(t)?.[1] || "";
    return { kind: "transfer", account: acct, amount };
  }
  return null;
}

/** Local information people ask for every day (answered from Simrah's own sources before the AI). */
export function localAsk(text) {
  const t = String(text || "").trim(); const low = t.toLowerCase();
  if (!t || t.length > 160) return null;
  if (/\b(dollar|usd|\$)\b.*\b(rate|naira|today|now|price|exchange)\b|\b(naira|exchange)\b.*\b(dollar|rate|usd)\b|\bfx rate\b|\bblack market rate\b/.test(low)) return { kind: "fx" };
  if (/\b(petrol|fuel|pms|diesel|ago|kerosene|dpk|cooking gas|lpg)\b.*\b(price|cost|litre|liter|now|today|sell|selling)\b|\bprice of (petrol|fuel|diesel|gas)\b|\bhow much is (petrol|fuel|diesel|a litre)\b/.test(low)) return { kind: "fuel", product: /diesel|ago/.test(low) ? "diesel" : /kerosene|dpk/.test(low) ? "kerosene" : /gas|lpg/.test(low) ? "gas" : "petrol" };
  let m;
  if ((m = /\b(weather|rain|temperature|forecast|hot|sunny)\b.*?\b(?:in|at|for)\s+([a-z][a-z .'-]{1,40})\??$/i.exec(t))) return { kind: "weather", place: m[2].replace(/\b(today|tomorrow|now|this week)\b/gi, "").trim() };
  if (/^(?:what(?:'s| is) the )?(weather|forecast)(?: today| now| tomorrow)?\??$/i.test(low) || /\bwill it rain\b/.test(low)) return { kind: "weather", place: "" };
  if (/\b(jamb|utme|waec|wassce|neco|nabteb|nysc|post ?utme|bece|ssce|gce|batch [abc])\b/.test(low) && /\b(when|date|start|begin|registration|register|deadline|result|released?|timetable|portal|camp|mobili[sz]ation|close)\b/.test(low))
    return { kind: "exams", exam: /jamb|utme/.test(low) ? "jamb" : /waec|wassce|gce/.test(low) ? "waec" : /neco/.test(low) ? "neco" : /nabteb/.test(low) ? "nabteb" : /nysc|batch|camp|mobili/.test(low) ? "nysc" : /post ?utme/.test(low) ? "postutme" : /bece/.test(low) ? "bece" : "" };
  if (/\b(cbn|central bank|firs|tax|vat|levy|nimc|nin|bvn|frsc|licence|license|passport|immigration|npc|inec|pvc|voters?'? card|customs|ncc|sim registration|cac|business name)\b/.test(low) && /\b(new|latest|rule|policy|deadline|how|fee|cost|price|requirement|update|announce|news|register|renew|link)\b/.test(low)) return { kind: "notice" };
  if (/\b(traffic|go ?slow|hold ?up|road|third mainland|lekki|ojuelegba|berger|kubwa|nyanya|zuba)\b.*\b(now|today|how|bad|free|clear|update)\b/.test(low)) return { kind: "traffic" };
  return null;
}

/** "In Hausa", "in pidgin", "translate to yoruba" → language code */
export { REPLY_LANGS } from "./langs.js";
