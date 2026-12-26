// v3.4 Reading what was typed: Pidgin, text-speak, voice typing, number words and common misspellings are turned into the
// plain question behind them, so every engine after this sees the same clean words. Pure (phone and server).
import { MISSPELT } from "./data/tables.js";

const FIX = new Map(MISSPELT.replace(/\n/g, ",").split(",").map((p) => p.trim().split(" ")).filter((p) => p.length === 2 && !/^(dey|cos|na|dem|sin|tan)$/.test(p[0])));
const SHORT = { pls: "please", plz: "please", plss: "please", abeg: "please", biko: "please", ejoo: "please", ejo: "please", wat: "what", wht: "what", wats: "what is", whats: "what is", hw: "how", ur: "your", wen: "when", wia: "where", dis: "this", dat: "that", dem: "them", bcos: "because", becos: "because", btw: "between", diff: "difference", diffrence: "difference", govt: "government", gov: "government", defn: "definition", def: "define", eg: "example", wit: "with", thier: "their", sch: "school", maths: "mathematics", bio: "biology", chem: "chemistry", econs: "economics", govs: "governors", naija: "nigeria", "9ja": "nigeria", nd: "and", hv: "have", hav: "have", wud: "would", shud: "should", cud: "could", abt: "about", knw: "know", ppl: "people", tnx: "thanks", exlain: "explain", explian: "explain", whos: "who is", hows: "how is", wheres: "where is" };
const PIDGIN = [
  [/\bwetin (?:dey|de|dem dey) cause\b/g, "what causes"], [/\bwetin (?:be|na|is|mean)\b/g, "what is"], [/\bwetin (?:i|person) go do\b/g, "what do i do"], [/\bwetin\b/g, "what"],
  [/\bhow much (?:be|na)\b/g, "how much is"], [/\bhow many (.{2,40}?) dey (?:for|inside|in)\b/g, "how many $1 are in"], [/\bwho (?:be|na)\b/g, "who is"], [/\bwhich (?:kain|kind|day) (?:be|na)\b/g, "what is"], [/\bwhen (?:be|na)\b/g, "when is"],
  [/\bhow (?:i|person|we) (?:go|fit|for)(?: take| fit| dey)?\b/g, "how do i"], [/\bhow (?:to|dem) dey\b/g, "how to"], [/\bwhere (.{2,40}?) dey\b/g, "where is $1"], [/\bi (?:wan|wan make i)\b/g, "i want to"], [/\bwhy (.{2,30}?) dey\b/g, "why does $1"], [/\bdey\b/g, "is"],
  [/\bmene ?ne\b|\bmenene\b|\bme ?ce ?ce\b/g, "what is"], [/\bwane ?ne\b|\bwanene\b/g, "who is"], [/\bnawa ne\b/g, "how much is"], [/\bkini\b/g, "what is"], [/\bgini bu\b/g, "what is"],
];
const LEAD = /^(?:(?:hi|hello|hey|dear|ok|okay|so|and|but|well|now|good (?:morning|afternoon|evening))[, ]+)?(?:simrah[, ]+)?(?:please[, ]+)?(?:(?:can|could|will|would) you (?:please )?(?:(?:tell|help|teach|show|explain to|remind) me(?: with| to (?:solve|find|calculate|know))?|help me|explain|solve|calculate|work out|find|define|list)|(?:kindly |just )?tell me(?: about)?(?= (?:what|how|who|when|where|why|which|the (?:meaning|difference|causes?|types?)))|do you know|i (?:want|need|would like|wish|wanted) to (?:know|ask|understand|learn)(?: about)?|i'm asking|help me (?:solve|with|find|calculate|work out)?|let me know|i don'?t (?:know|understand)|(?:in (?:your own|simple) words|briefly|in brief|in short|quickly|simply)[, ]+|question[: ]+|my question is[: ]*)\s*/;
const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const BIG = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 };

/** "one hundred and fifty thousand" → 150000; "5k" → 5000; "2.5 million" → 2500000; "half of 60" → "0.5 × 60". */
export function digits(text) {
  let t = String(text).replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/(\d)\s*(k|bn)\b(?!\s*(?:\/|²|2|3|³))/gi, (_, d, s) => (/k/i.test(s) ? `${d}#e3` : `${d}#e9`)).replace(/([₦$]\s?\d+(?:\.\d+)?)\s?m\b/gi, "$1#e6").replace(/(\d)m naira\b/gi, "$1#e6 naira");
  t = t.replace(/(\d+(?:\.\d+)?)#e(\d)/g, (_, d, e) => String(Number((Number(d) * 10 ** Number(e)).toPrecision(12))));
  t = t.replace(/(\d+(?:\.\d+)?)\s+(hundred|thousand|million|billion|trillion)\b/gi, (_, d, b) => String(Number((Number(d) * BIG[b.toLowerCase()]).toPrecision(12))));
  t = t.replace(/\bhalf (?:of )?(?=[₦$]?\d)/gi, "0.5 × ").replace(/\b(?:a |one )?quarter of (?=[₦$]?\d)/gi, "0.25 × ").replace(/\b(?:a |one )?third of (?=[₦$]?\d)/gi, "1/3 × ").replace(/\b(?:a|one) dozen\b|\bdozen\b/gi, "12");
  const words = t.split(/(\s+|-)/); const out = []; let run = null;
  const flush = () => { if (run) { out.push(String(run.total + run.cur), run.gap); run = null; } };
  for (let i = 0; i < words.length; i++) {
    const w = words[i], lw = w.toLowerCase().replace(/[.,?!]$/, ""), end = w.slice(lw.length);
    if (/^(\s+|-)$/.test(w) || w === "") { if (run) run.gap += w; else out.push(w); continue; }
    const prev = out.filter((x) => x.trim()).slice(-1)[0]?.toLowerCase() || "", next = (words[i + 2] || "").toLowerCase();
    const lone = lw === "one" && !run && !(next.replace(/[.,?!]$/, "") in BIG || /^(plus|minus|times|divided|over|and|half|kg|km|m|litre|hour|day|week|month|year|naira|acre|mile|metre|g|kilo\w*)$/.test(next) && prev !== "which" || /^(plus|minus|times|by|equals)$/.test(prev));
    if (lw in ONES && !lone) { run ||= { total: 0, cur: 0, gap: "" }; run.cur += ONES[lw]; run.gap = ""; }
    else if (lw in BIG && run) { if (lw === "hundred") run.cur = (run.cur || 1) * 100; else { run.total += (run.cur || 1) * BIG[lw]; run.cur = 0; } run.gap = ""; }
    else if (lw in BIG && /^(a|an)$/.test(prev)) { while (out.length && !/^(a|an)$/i.test(out[out.length - 1])) out.pop(); out.pop(); run = lw === "hundred" ? { total: 0, cur: 100, gap: "" } : { total: BIG[lw], cur: 0, gap: "" }; }
    else if (lw === "and" && run && (run.total || run.cur >= 100) && next.replace(/[.,?!]$/, "") in ONES) { run.gap = ""; continue; }
    else { flush(); out.push(w); continue; }
    if (end) { const g = run; run = null; out.push(String(g.total + g.cur) + end); }
  }
  flush();
  return out.join("");
}

/** The plain question behind what was typed. → lower case, no politeness, no question mark. */
export function tidy(text) {
  let t = String(text || "").normalize("NFC").replace(/[０-９٠-٩۰-۹]/g, (c) => String.fromCharCode(48 + ((c.charCodeAt(0) - (c < "۰" ? 0x660 : c < "０" ? 0x6f0 : 0xff10))))).replace(/٪/g, "%").toLowerCase().replace(/[’‘`]/g, "'").replace(/[“”]/g, '"').replace(/\p{Extended_Pictographic}/gu, " ").replace(/\s+/g, " ").trim();
  const sum = /[=^√]|\d\s*[a-z]\b/.test(t); // in an equation a lone letter is a letter
  if (!sum) t = t.replace(/\bu\b/g, "you").replace(/\br\b/g, "are").replace(/(\w{3,}) n (?=\w{3,})/g, "$1 and ").replace(/\bcos (?=i|it|he|she|they|we|my)\b/g, "because ");
  t = t.replace(/\b[\w']+\b/g, (w) => SHORT[w] ?? FIX.get(w) ?? w).replace(/\bwhat's\b/g, "what is").replace(/\bwho's\b/g, "who is").replace(/\bwhere's\b/g, "where is").replace(/\bhow's\b/g, "how is").replace(/\bwhen's\b/g, "when is");
  t = t.replace(/\b(what is|the|define|and|of|is) d (?=[a-z]{3})/g, "$1 the ").replace(/^d (?=[a-z]{3})/, "the ");
  for (const [a, b] of PIDGIN) t = t.replace(a, b);
  for (let i = 0; i < 3; i++) { const u = t.replace(LEAD, ""); if (u === t || u.length < 3) break; t = u; }
  t = t.replace(/^please[, ]+/, "").replace(/[, ]+(?:please|simrah|abeg|o|oo|sef|na|thanks|thank you)(?=[?.! ]*$)/g, "").replace(/(?<=\d)!\s*[?.]*$/, "‼").replace(/\s*[?!.]+$/, "").replace("‼", "!");
  t = t.replace(/((?:\d\s?|\/|\bsquare |\bcubic |\bin |\bto )(?:cm|mm|km|m|s|ft))\s?\^?\s?([23])\b/g, (_, u, p) => u + (p === "2" ? "²" : "³"));
  return digits(t).replace(/\s+/g, " ").trim();
}
