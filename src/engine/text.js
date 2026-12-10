export const STOPWORDS = new Set(
  `a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each either else ever every few for from further had has have having he her here hers herself him himself his how however i if in into is it its itself just least less let like may me might more most much must my myself neither no nor not now of off often on once one only or other others our ours ourselves out over own per perhaps rather same shall she should since so some such than that the their theirs them themselves then there these they this those though through thus to too under until up upon us very was we were what whatever when where whereas whether which while who whom whose why will with within without would yet you your yours yourself yourselves etc eg ie via e.g i.e among amongst already always another anyone anything become becomes became been being cannot certain could describe described each enough especially even example examples first following follows given gives however including include includes instance less many means mostly namely need needs new next often onto otherwise part particular particularly possible provide provided provides really regarding second several simply since something sometimes still therefore third together toward towards type types usually various way ways well whole will within also used use uses using called known see seen shown figure fig table chapter unit section module lesson page activity exercise answer question questions note notes`.split(/\s+/),
);

const ABBREV = /\b(?:e\.g|i\.e|etc|vs|cf|al|approx|dept|fig|figs|no|nos|vol|pp|p|ed|eds|mr|mrs|ms|dr|prof|sr|jr|st|inc|ltd|co|corp|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|u\.s|u\.k)\.$/i;

/** Splits text into sentences without breaking on common abbreviations, initials or decimals. */
export function sentences(text) {
  const out = [];
  const src = String(text).replace(/\s+/g, " ").trim();
  let start = 0;
  const re = /[.!?]+["')\]]*(?=\s+["'(\[]?[A-Z0-9•])/g;
  let m;
  while ((m = re.exec(src))) {
    const end = m.index + m[0].length;
    const candidate = src.slice(start, end).trim();
    const lastWord = candidate.split(" ").pop();
    if (ABBREV.test(lastWord) || /^[A-Z]\.$/.test(lastWord) || /\d\.$/.test(lastWord) && /^\s*\d/.test(src.slice(end))) continue;
    if (candidate) out.push(candidate);
    start = end;
  }
  const tail = src.slice(start).trim();
  if (tail) out.push(tail);
  return out.filter((s) => /[A-Za-z]/.test(s));
}

export const words = (s) => String(s).toLowerCase().match(/[a-z][a-z'-]*[a-z]|[a-z]/g) || [];
export const contentWords = (s) => words(s).filter((w) => w.length > 2 && !STOPWORDS.has(w));

export function stem(w) {
  return w
    .replace(/(ies)$/, "y")
    .replace(/(sses)$/, "ss")
    .replace(/([^s])s$/, "$1")
    .replace(/(ational)$/, "ate")
    .replace(/(ing|ed|ly)$/, "")
    .replace(/(.)\1$/, "$1");
}

/** Document frequencies across a list of documents (each a string). */
export function buildIdf(docs) {
  const df = new Map();
  for (const d of docs) for (const w of new Set(contentWords(d).map(stem))) df.set(w, (df.get(w) || 0) + 1);
  const n = docs.length || 1;
  return (w) => Math.log(1 + n / (1 + (df.get(w) || 0)));
}

export function jaccard(a, b) {
  const A = new Set(contentWords(a).map(stem));
  const B = new Set(contentWords(b).map(stem));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

export function wordCount(s) {
  return (String(s).match(/\S+/g) || []).length;
}

export function clip(s, max) {
  s = String(s).trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.6)).replace(/[,;:]$/, "") + "…";
}

/** Light simplification: drop parentheticals, citations and filler, split very long sentences. */
export function simplifySentence(s) {
  let t = String(s)
    .replace(/\s*\[[^\]]{1,40}\]/g, "")
    .replace(/\s*\((?:[^()]{0,60}\d{4}[^()]{0,20}|see [^()]{0,60}|e\.g\.[^()]{0,80}|i\.e\.[^()]{0,80})\)/gi, "")
    .replace(/\b(in other words|it is important to note that|it should be noted that|it is worth noting that|basically|essentially)\b,?\s*/gi, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .trim();
  t = t.charAt(0).toUpperCase() + t.slice(1);
  if (!/[.!?]$/.test(t)) t += ".";
  return t;
}

export function normalizeAnswer(s) {
  return String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\b(the|a|an)\b/g, " ").replace(/\s+/g, " ").trim();
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/** Lenient answer check for typed answers: ignores case, articles, punctuation and small typos. */
export function answersMatch(given, expected) {
  const g = normalizeAnswer(given);
  const alts = String(expected).split("|").map(normalizeAnswer).filter(Boolean);
  return alts.some((e) => g === e || (e.length >= 5 && levenshtein(g, e) <= Math.floor(e.length * 0.2)));
}

export function shuffle(arr, rand = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Deterministic PRNG so generated content is reproducible for a given topic. */
export function seeded(seedStr) {
  let h = 2166136261;
  for (const c of String(seedStr)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
