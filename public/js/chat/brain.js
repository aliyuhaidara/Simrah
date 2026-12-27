// v2.39 Simrah's on-phone reading engine: understands a document without AI.
// What kind of document it is, an extractive summary, key points, every date, amount, email, phone, link and
// "Label: value" detail, a table of contents from its headings, and answers to questions by ranking passages
// (BM25). When it isn't sure, the AI gets only the few passages that matter, not the whole file — far cheaper.
// Pure functions (no DOM), so they run offline and can be tested.

const STOP = new Set("a an the and or but if then so of to in on at by for with from as is are was were be been being it its this that these those i you he she we they me him her us them my your our their his not no yes do does did done have has had will would can could should may might must shall about into over under than too very just also only more most such what which who whom whose when where why how all any each both few other some own same there here out up down off again further once".split(" "));
const words = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []);
const stem = (w) => w.replace(/['’]s$/, "").replace(/(ing|edly|ed|ly|es|s)$/, (m, _x, i) => (i > 3 ? "" : m));
const terms = (s) => words(s).filter((w) => !STOP.has(w) && w.length > 1).map(stem);

/** Splits text into sentences, keeping them readable. */
export function sentences(text) {
  return String(text).replace(/\r/g, "").split(/\n{2,}|(?<=[.!?])\s+(?=[A-Z0-9“"(])|\n(?=[-•*\d]+[.)]?\s)/).map((s) => s.replace(/\s+/g, " ").trim()).filter((s) => s.length > 2);
}
/** Paragraph-sized passages for search (about 60 words each, overlapping a little). */
export function passages(text, size = 60) {
  const out = [], paras = String(text).replace(/\r/g, "").split(/\n{2,}/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
  for (const p of paras) { const w = p.split(" "); if (w.length <= size * 1.5) { out.push(p); continue; } for (let i = 0; i < w.length; i += size - 10) out.push(w.slice(i, i + size).join(" ")); }
  return out;
}

/* ---------- details ---------- */
const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const RE = {
  email: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  url: /\bhttps?:\/\/[^\s)>\]]+|\bwww\.[^\s)>\]]+/gi,
  phone: /(?:\+?234|0)[789][01]\d[\s-]?\d{3}[\s-]?\d{4}\b|\+\d{1,3}[\s-]?\(?\d{2,4}\)?[\s-]?\d{3,4}[\s-]?\d{3,4}\b/g,
  money: /(?:₦|NGN|N(?=\d)|\$|USD|£|GBP|€|EUR)\s?\d[\d,]*(?:\.\d{1,2})?(?:\s?(?:k|m|million|billion))?|\b\d[\d,]*(?:\.\d{1,2})?\s?(?:naira|dollars?|pounds?|euros?|NGN|USD)\b/gi,
  date: new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${MONTHS}),?\\s+\\d{4}\\b|\\b(?:${MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}\\b|\\b\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b`, "gi"),
  percent: /\b\d+(?:\.\d+)?\s?%/g,
};
const uniq = (a) => [...new Set(a.map((x) => x.trim().replace(/[.,;:]$/, "")))].filter(Boolean);
const amountOf = (s) => { const m = /(\d[\d,]*(?:\.\d+)?)\s?(k|m|million|billion)?/i.exec(s.replace(/\s/g, " ")); if (!m) return 0; const n = Number(m[1].replace(/,/g, "")); return n * ({ k: 1e3, m: 1e6, million: 1e6, billion: 1e9 }[String(m[2] || "").toLowerCase()] || 1); };

/** Every useful detail in the text. */
export function extract(text) {
  const t = String(text);
  const fields = [];
  for (const line of t.split(/\n/)) {
    const m = /^\s*([A-Z][A-Za-z0-9 ./&()'-]{1,38}?)\s*[:：]\s*(.{1,160})$/.exec(line);
    if (m && !/^https?$/i.test(m[1]) && m[2].trim()) fields.push({ label: m[1].trim(), value: m[2].trim() });
  }
  const money = uniq(t.match(RE.money) || []);
  const totalLine = t.split(/\n/).reverse().find((l) => /\b(grand total|total|amount due|balance due|amount paid|net pay|sum)\b/i.test(l) && /\d/.test(l));
  const total = totalLine ? (totalLine.match(RE.money) || totalLine.match(/\d[\d,]*(?:\.\d{1,2})?/g) || []).pop() : null;
  return {
    emails: uniq(t.match(RE.email) || []), phones: uniq(t.match(RE.phone) || []), links: uniq(t.match(RE.url) || []),
    dates: uniq(t.match(RE.date) || []), money, percents: uniq(t.match(RE.percent) || []), total: total || null,
    largest: money.length ? money.slice().sort((a, b) => amountOf(b) - amountOf(a))[0] : null,
    fields: fields.slice(0, 40), headings: headings(t),
  };
}
function headings(t) {
  return t.split(/\n/).map((l) => l.trim()).filter((l) => /^#{1,3}\s/.test(l) || (l.length > 3 && l.length < 70 && /^[A-Z0-9][^.!?]*$/.test(l) && (l === l.toUpperCase() || /^(\d+(\.\d+)*\.?|[IVX]+\.)\s+[A-Z]/.test(l)) && /[A-Za-z]{3}/.test(l))).map((l) => l.replace(/^#+\s*/, "")).slice(0, 30);
}

/* ---------- what kind of document ---------- */
const KINDS = [
  ["invoice", /\b(invoice|bill to|amount due|due date|invoice no)\b/gi], ["receipt", /\b(receipt|paid|payment received|cashier|change due|thank you for your purchase)\b/gi],
  ["CV", /\b(curriculum vitae|résumé|resume|work experience|education|skills|referees|career objective)\b/gi], ["letter", /\b(dear (sir|madam|mr|mrs|ms|dr)|yours (faithfully|sincerely)|to whom it may concern)\b/gi],
  ["contract", /\b(agreement|hereby|party|parties|terms and conditions|witness whereof|clause|shall)\b/gi], ["research paper", /\b(abstract|methodology|literature review|references|findings|hypothesis|et al)\b/gi],
  ["lab result", /\b(haemoglobin|hemoglobin|wbc|platelet|reference range|specimen|mmol\/l|g\/dl)\b/gi], ["bank statement", /\b(statement|opening balance|closing balance|debit|credit|account number)\b/gi],
  ["minutes", /\b(minutes of|in attendance|apologies|agenda|any other business|adjourned)\b/gi], ["exam paper", /\b(answer all|question \d|marks?\)|time allowed|instructions to candidates)\b/gi],
];
export function kindOf(text) {
  let best = ["document", 0];
  for (const [k, re] of KINDS) { const n = (String(text).match(re) || []).length; if (n > best[1]) best = [k, n]; }
  return best[1] >= 2 ? best[0] : "document";
}

/* ---------- summary ---------- */
/** The most informative sentences, in their original order. */
export function summarize(text, n = 5) {
  const ss = sentences(text).filter((s) => s.split(" ").length >= 5 && s.length < 400);
  if (!ss.length) return [];
  const tf = new Map(); for (const s of ss) for (const w of new Set(terms(s))) tf.set(w, (tf.get(w) || 0) + 1);
  const scored = ss.map((s, i) => { const ws = terms(s); if (!ws.length) return { s, i, v: 0 }; let v = 0; for (const w of ws) v += Math.log(1 + (tf.get(w) || 0)); v /= Math.pow(ws.length, 0.6); if (i < 3) v *= 1.25; if (/\d/.test(s)) v *= 1.1; if (/\b(conclusion|in summary|overall|therefore|we found|results show|must|deadline|total)\b/i.test(s)) v *= 1.3; return { s, i, v }; });
  const pick = []; for (const c of scored.sort((a, b) => b.v - a.v)) { if (pick.length >= n) break; if (pick.some((p) => overlap(p.s, c.s) > 0.6)) continue; pick.push(c); }
  // v3.4 "It approved the market": a sentence that leans on the one before it keeps the name that "it" stands for
  const out = pick.sort((a, b) => a.i - b.i), lean = (s) => /^(?:it|they|he|she|this|these|those|its|their|his|her)\b/i.test(s);
  for (let i = 0; i < out.length; i++) if (lean(out[i].s) && out[i].i > 0 && (!i || out[i - 1].i !== out[i].i - 1)) { const before = ss[out[i].i - 1], last = [...out].filter((x) => x.i > out[i].i).sort((a, b) => a.v - b.v)[0]; if (last && out.length >= n) out.splice(out.indexOf(last), 1); out.splice(i, 0, { s: before, i: out[i].i - 1, v: 0 }); i++; }
  return out.map((p) => p.s);
}
const overlap = (a, b) => { const A = new Set(terms(a)), B = new Set(terms(b)); let k = 0; for (const w of A) if (B.has(w)) k++; return k / Math.max(1, Math.min(A.size, B.size)); };

/* ---------- search and answers ---------- */
/** Ranks passages for a question (BM25). */
export function rank(text, question, list = passages(text)) {
  const q = [...new Set(terms(question))]; if (!q.length || !list.length) return [];
  const docs = list.map((p) => terms(p)), avg = docs.reduce((a, d) => a + d.length, 0) / docs.length || 1;
  const df = new Map(); for (const d of docs) for (const w of new Set(d)) df.set(w, (df.get(w) || 0) + 1);
  return list.map((p, i) => {
    const d = docs[i]; let s = 0, hit = 0;
    for (const w of q) { const f = d.filter((x) => x === w).length; if (!f) continue; hit++; const idf = Math.log(1 + (list.length - (df.get(w) || 0) + 0.5) / ((df.get(w) || 0) + 0.5)); s += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * d.length / avg)); }
    return { p, i, s, cover: hit / q.length };
  }).filter((r) => r.s > 0).sort((a, b) => b.s - a.s);
}
/** The passages worth sending to the AI for this question, within a character budget. */
export function relevant(text, question, budget = 6000) {
  const t = String(text); if (t.length <= budget) return t;
  const r = rank(t, question); if (!r.length) return t.slice(0, budget);
  const out = []; let len = 0;
  for (const x of r.slice(0, 30)) { if (len + x.p.length > budget) continue; out.push(x); len += x.p.length + 8; }
  return out.sort((a, b) => a.i - b.i).map((x) => x.p).join("\n…\n");
}

/** Answers a question about the text on the phone, or returns null when the AI should answer. */
export function answer(text, question) {
  const q = String(question).toLowerCase(), x = extract(text);
  const list = (label, a) => (a.length ? `**${label}:**\n${a.map((v) => `- ${v}`).join("\n")}` : `I couldn't find any ${label.toLowerCase()} in it.`);
  // several things asked at once ("the total and the contact email") get one answer with every part
  const parts = [];
  if (/\b(total|amount due|how much (did|was|is)|grand total|sum)\b/.test(q) && x.total) parts.push(`The total is **${x.total}**.`);
  if (/\b(e-?mails?)\b/.test(q)) parts.push(list("Emails", x.emails));
  if (/\b(phone|telephone|mobile|contact) (numbers?|details?)\b|\bphone\b/.test(q)) parts.push(list("Phone numbers", x.phones));
  if (/\b(links?|urls?|websites?)\b/.test(q)) parts.push(list("Links", x.links));
  if (/\b(dates?|deadlines?|when)\b/.test(q) && x.dates.length && /\b(all|list|what|which|dates|deadlines?)\b/.test(q)) parts.push(list("Dates", x.dates));
  if (!parts.length && /\b(amounts?|prices?|money|figures?|costs?)\b/.test(q)) parts.push(list("Amounts", x.money));
  if (parts.length) return parts.join("\n\n");
  if (/\bhow many (words|pages|characters)\b/.test(q)) { const w = words(text).length; return `It has **${w.toLocaleString()} words** (${String(text).length.toLocaleString()} characters).`; }
  if (/\b(what (kind|type) of document|what is (this|it))\b/.test(q)) return `It looks like a **${kindOf(text)}**.`;
  // "what is the X" where the document has a "X: value" line
  const f = x.fields.find((fl) => { const l = fl.label.toLowerCase(); return l.length > 2 && q.includes(l); });
  if (f) return `**${f.label}:** ${f.value}`;
  const best = rank(text, question)[0];
  if (best && best.cover >= 0.75 && best.s > 4 && /^(where|which|who|what|when)\b/.test(q)) return `From the document:\n\n> ${best.p.slice(0, 500)}`;
  return null;
}

/** A full on-phone report: kind, summary, key points and details, as Markdown. */
export function report(text, name = "the document") {
  const t = String(text).trim(); if (!t) return null;
  const x = extract(t), k = kindOf(t), sum = summarize(t, 5), w = words(t).length;
  const lines = [`**${name}** looks like ${/^[aeiou]/i.test(k) ? "an" : "a"} **${k}** · ${w.toLocaleString()} words · about ${Math.max(1, Math.round(w / 230))} min to read.`, ""];
  if (sum.length) lines.push("**Summary**", ...sum.map((s) => `- ${s.length > 260 ? s.slice(0, 257) + "…" : s}`), "");
  const det = [];
  if (x.total) det.push(`Total: **${x.total}**`);
  if (x.dates.length) det.push(`Dates: ${x.dates.slice(0, 6).join(", ")}`);
  if (x.money.length && !x.total) det.push(`Amounts: ${x.money.slice(0, 6).join(", ")}`);
  if (x.emails.length) det.push(`Emails: ${x.emails.slice(0, 4).join(", ")}`);
  if (x.phones.length) det.push(`Phones: ${x.phones.slice(0, 4).join(", ")}`);
  if (x.links.length) det.push(`Links: ${x.links.slice(0, 3).join(", ")}`);
  for (const fl of x.fields.slice(0, 8)) det.push(`${fl.label}: ${fl.value}`);
  if (det.length) lines.push("**Key details**", ...det.map((d) => `- ${d}`), "");
  if (x.headings.length > 2) lines.push("**Sections**", x.headings.slice(0, 12).join(" · "), "");
  lines.push("_Read on your phone, no AI used. Ask me anything about it, or tap **Deeper review** for Simrah's AI._");
  return lines.join("\n");
}

/** Is this message asking to analyse or pull information out of a document? */
export const wantsAnalysis = (t) => /\b(summar(y|ise|ize)|analy[sz]e|analysis|review|key (points|details|facts)|extract|pull out|details|overview|main points|tl;?dr|what('s| is) (in )?(it|this) about|read (it|this))\b/i.test(t);
