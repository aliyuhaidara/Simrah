// v2.24 Free depth for lessons. A lesson page asks for its topic once; the server finds the matching encyclopedia
// article (Wikipedia, CC BY-SA, no AI and no cost), keeps its explanation section by section and its real labelled
// diagrams from Wikimedia Commons, and stores the result for 30 days so every learner of that lesson shares one
// lookup. Nothing is sent but the lesson's title and subject.
//   GET /api/lessons/encyclopedia?title=&subject=
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "../config.js";
import { HttpError } from "../http.js";

const TTL = 30 * 86400_000;
const dir = () => { const d = resolve(config.dataDir, "lesson-wiki"); mkdirSync(d, { recursive: true }); return d; };
// Wikimedia's policy: a descriptive client name with a way to reach the site's owner (the site's own address).
const agent = () => `LearnWithSimrah/2.25 (${config.origin ? `${config.origin}; ` : ""}lesson encyclopedia lookups) node-fetch`;
const STOP = new Set(["the", "and", "of", "in", "a", "an", "to", "for", "on", "with", "its", "their", "how", "what", "why", "part", "introduction", "lesson", "topic", "basic", "meaning", "types", "uses", "importance", "nigeria", "nigerian", "waec", "neco", "jamb", "ijmb", "ss1", "ss2", "ss3", "jss1", "jss2", "jss3"]);
const words = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
// v2.25 every school subject (WAEC, NECO, JAMB, IJMB, JSS) has a hint, so its lessons find the right article.
const SUBJECT_HINT = { "literature": "literature", "further mathematics": "mathematics", "use of english": "English grammar", "english": "English grammar", biology: "biology", physics: "physics", chemistry: "chemistry", geography: "geography", mathematics: "mathematics", maths: "mathematics", economics: "economics", agric: "agriculture", agricultural: "agriculture", "animal husbandry": "livestock", fisheries: "fisheries", government: "government", "literature": "literature", commerce: "commerce", "financial accounting": "accounting", accounting: "accounting", "book keeping": "bookkeeping", "data processing": "computing", computer: "computer science", ict: "computer science", civic: "civics", "social studies": "society", "security education": "security", history: "history", "basic science": "science", "basic technology": "technology", "technical drawing": "technical drawing", "christian religious": "Bible", crs: "Bible", "islamic": "Islam", irs: "Islam", hausa: "Hausa language", yoruba: "Yoruba language", igbo: "Igbo language", french: "French language", arabic: "Arabic language", "home economics": "home economics", "food and nutrition": "nutrition", "physical and health": "health", "physical education": "physical education", "health education": "health", "fine art": "art", "visual art": "art", "creative arts": "art", music: "music", insurance: "insurance", marketing: "marketing", "office practice": "office", statistics: "statistics", tourism: "tourism", "business studies": "business", psychology: "psychology", sociology: "sociology", philosophy: "philosophy" };
const hintFor = (subject) => { const s = String(subject || "").toLowerCase(); for (const [k, v] of Object.entries(SUBJECT_HINT)) if (s.includes(k)) return v; return ""; };
const SKIP = /^(see also|references|external links|notes|further reading|bibliography|sources|citations|footnotes|gallery|works cited)$/i;
const BAD_IMG = /(icon|logo|flag|commons-logo|wiki|edit-clear|symbol|question|stub|portal|ambox|padlock|nuvola|crystal|disambig|signature|map of|locator|stamp|coat of arms|\.gif$)/i;
const GOOD_IMG = /(diagram|structure|cycle|anatomy|scheme|labell?ed|cross.?section|section|parts|model|system|process|graph|chart|apparatus|setup|circuit|layers|classification|tree|kingdom|cell|organ|mechanism|formula|illustration|svg$)/i;

// v2.25 Wikimedia asks for one request at a time and slows down busy callers (429): calls queue one after another,
// and after a 429 the server waits (the lesson simply shows without the extra section) instead of asking again.
let quietUntil = 0, chain = Promise.resolve();
async function wiki(params) {
  if (Date.now() < quietUntil) { const e = new HttpError(503, "The free encyclopedia asked us to slow down."); e.status = 429; throw e; }
  const url = new URL("https://en.wikipedia.org/w/api.php");
  for (const [k, v] of Object.entries({ action: "query", format: "json", formatversion: "2", redirects: "1", maxlag: "5", ...params })) url.searchParams.set(k, v);
  const go = chain.then(() => fetch(url, { headers: { accept: "application/json", "user-agent": agent(), "api-user-agent": agent() }, signal: AbortSignal.timeout(12000) }));
  chain = go.then(() => new Promise((r) => setTimeout(r, 120)), () => {});
  const r = await go;
  if (r.status === 429) { quietUntil = Date.now() + 2 * 60_000; const e = new HttpError(503, "The free encyclopedia asked us to slow down."); e.status = 429; throw e; }
  if (!r.ok) throw new HttpError(502, "The free encyclopedia is unavailable right now.");
  return r.json();
}

/** Finds the article that fits the lesson, or null when nothing fits well enough (better nothing than the wrong page). */
// v2.25 matching rewritten. The subject's own name no longer counts as a match (a Biology lesson on the scientific
// method found "Philosophy of biology" because both say "biology"); an article whose title brings in words the lesson
// never uses loses points; two searches (with and without the subject) are compared; the title's own phrase is tried
// first ("Classification of living things" → "Taxonomy (biology)" through Wikipedia's redirects).
const same = (a, b) => a.startsWith(b.slice(0, 5)) || b.startsWith(a.slice(0, 5));
async function findArticle(title, subject) {
  const hint = hintFor(subject);
  const hintWords = new Set(words(`${hint} ${subject}`));
  const all = words(title);
  const key = all.filter((w) => !hintWords.has(w)).length ? all.filter((w) => !hintWords.has(w)) : all;
  if (!key.length) return null;
  const clean = String(title).replace(/\s*[:(–—-].*$/, "").replace(/^(introduction to|the|meaning of|types of|uses of)\s+/i, "").trim();
  // The lesson's own short title first (it often is the article's name), then its key words with the subject.
  const short = clean.length > 3 && clean.split(/\s+/).length <= 6 ? clean : "";
  const queries = [...new Set([short, `${key.slice(0, 7).join(" ")}${hint ? ` ${hint}` : ""}`, short ? "" : key.slice(0, 7).join(" ")].filter(Boolean))];
  // The lesson's title may be an article's own name, or a redirect to one ("Figures of speech" → "Figure of speech").
  if (short) {
    const d = await wiki({ titles: short, prop: "pageprops", ppprop: "disambiguation" }).catch((e) => { if (e.status === 429) throw e; return null; });
    const p = d?.query?.pages?.[0];
    if (p && !p.missing && !p.invalid && !p.pageprops?.hasOwnProperty("disambiguation")) return p.title;
  }
  const seen = new Map();
  let answered = 0;
  for (const [qi, q] of queries.entries()) {
    // A clear match from the first search is enough: fewer calls to the encyclopedia.
    if (qi > 0 && [...seen.values()].some((x) => x.score >= 13)) break;
    const d = await wiki({ list: "search", srsearch: q, srlimit: "8", srprop: "snippet" }).catch((e) => { if (e.status === 429) throw e; return null; });
    if (d) answered++;
    for (const [i, h] of (d?.query?.search || []).entries()) {
      const tw = words(h.title.replace(/\s*\(.*\)$/, ""));
      const overlap = tw.filter((w) => key.some((k) => same(k, w))).length;
      const extra = tw.filter((w) => !all.some((k) => same(k, w)) && ![...hintWords].some((k) => same(k, w))).length;
      const snip = words(String(h.snippet).replace(/<[^>]+>/g, " "));
      const snipHits = key.filter((k) => snip.some((w) => same(k, w))).length;
      const inSubject = hint && `${h.title} ${h.snippet}`.toLowerCase().includes(hint.toLowerCase().split(" ")[0]) ? 1.5 : 0;
      const sing = (s) => String(s).toLowerCase().replace(/\s*\(.*\)$/, "").split(/\s+/).map((w) => w.replace(/(ies)$/, "y").replace(/s$/, "")).join(" ");
      const exact = clean && sing(h.title) === sing(clean) ? 6 : 0;
      const score = overlap * 3 + Math.min(snipHits, 5) + inSubject + exact - extra * 3 - i * 0.4 - qi * 0.3
        - (/\b(list of|disambiguation|film|album|song|band|novel|company|episode|video game|philosophy of|history of)\b/i.test(h.title) && !/\b(philosophy|history)\b/i.test(`${title} ${subject}`) ? 9 : 0);
      // Wikipedia's first answer to the lesson's own title counts even when its name differs ("Classification of
      // living things" → "Taxonomy (biology)"), as long as its summary is about the lesson's words.
      const trusted = qi === 0 && i === 0 && short && snipHits >= Math.min(2, key.length) ? 1 : 0;
      const s2 = score + (trusted && !overlap ? 4 : 0);
      if (!seen.has(h.title) || seen.get(h.title).score < s2) seen.set(h.title, { title: h.title, score: s2, overlap: overlap || trusted });
    }
  }
  if (!answered) throw new HttpError(502, "The free encyclopedia is unavailable right now.");
  const best = [...seen.values()].filter((x) => x.overlap > 0).sort((a, b) => b.score - a.score)[0];
  return best && best.score >= 3 ? best.title : null;
}

async function articleFor(title, subject) {
  const topic = words(title).map((w) => w.slice(0, 6));
  const page = await findArticle(title, subject);
  if (!page) return { found: false };
  const d = await wiki({ titles: page, prop: "extracts|info|pageimages|images", explaintext: "1", exsectionformat: "wiki", inprop: "url", piprop: "original", imlimit: "40" });
  const p = d.query?.pages?.[0];
  if (!p || p.missing) return { found: false };
  // Sections: the lead, then each "== Heading ==" section that teaches (not references or lists of links).
  const sections = [];
  let cur = { heading: "Overview", text: "" };
  for (const line of String(p.extract || "").split("\n")) {
    const m = /^(=+)\s*(.+?)\s*\1$/.exec(line.trim());
    if (m) { if (cur.text.trim()) sections.push(cur); cur = { heading: m[2], text: "", level: m[1].length }; continue; }
    cur.text += line + "\n";
  }
  if (cur.text.trim()) sections.push(cur);
  let budget = 9000;
  const kept = [];
  for (const s of sections) {
    if (SKIP.test(s.heading) || budget <= 0) continue;
    const text = s.text.replace(/\n{3,}/g, "\n\n").trim().slice(0, Math.min(2200, budget));
    if (text.length < 60) continue;
    // v2.25 the lead is "Introduction"; a section with a heading already used joins the one before it (no two "Overview"s).
    const heading = kept.length === 0 && s.heading === "Overview" ? "Introduction" : s.heading;
    const twin = kept.find((k) => k.heading.toLowerCase() === heading.toLowerCase());
    if (twin) twin.text = `${twin.text}\n\n${text}`; else kept.push({ heading, text });
    budget -= text.length;
  }
  // Pictures: the article's own lead image, and its diagrams, from Wikimedia Commons with their licence.
  const lead = p.original?.source ? `File:${decodeURIComponent(p.original.source.split("?")[0].split("/").pop()).replace(/_/g, " ")}` : "";
  const names = [...new Set([...(lead ? [lead] : []), ...(p.images || []).map((x) => x.title)])].filter((n) => !BAD_IMG.test(n)).sort((a, b) => Number(GOOD_IMG.test(b)) - Number(GOOD_IMG.test(a))).slice(0, 10);
  let images = [];
  if (names.length) {
    const info = await wiki({ titles: names.join("|"), prop: "imageinfo", iiprop: "url|extmetadata|size", iiurlwidth: "900" }).catch(() => null);
    images = (info?.query?.pages || []).map((x) => ({ name: x.title, ii: x.imageinfo?.[0] })).filter((x) => x.ii?.thumburl && /^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(x.ii.thumburl) && (x.ii.width || 0) >= 200)
      .map((x) => ({
        src: x.ii.thumburl.replace(/\?.*$/, ""), page: x.ii.descriptionurl,
        caption: String(x.ii.extmetadata?.ImageDescription?.value || x.name.replace(/^File:/, "").replace(/\.[a-z]+$/i, "").replace(/_/g, " ")).replace(/<[^>]+>/g, "").trim().slice(0, 220),
        license: String(x.ii.extmetadata?.LicenseShortName?.value || "").slice(0, 40), artist: String(x.ii.extmetadata?.Artist?.value || "").replace(/<[^>]+>/g, "").trim().slice(0, 80),
        diagram: GOOD_IMG.test(x.name),
        // v2.24 a picture must be about the lesson: its name or description shares the lesson's words, or it is the
        // article's own lead picture; old engravings, paintings and portraits are left out.
        score: (GOOD_IMG.test(x.name) ? 2 : 0) + 2 * topic.filter((w) => `${x.name} ${x.ii.extmetadata?.ImageDescription?.value || ""}`.toLowerCase().includes(w)).length + (lead && x.name === lead ? 2 : 0) - (/(charta|engraving|portrait|painting|statue|drawing by|manuscript|\b1[4-8]\d\d\b|\.tiff?$)/i.test(x.name) ? 5 : 0),
      })).filter((x) => x.score >= 3).sort((a, b) => b.score - a.score).slice(0, 3);
  }
  return { found: true, title: p.title, url: p.fullurl, sections: kept, images, attribution: "From Wikipedia, the free encyclopedia (CC BY-SA 4.0). Pictures from Wikimedia Commons, each under its own licence." };
}

export const findArticleForTest = findArticle;

/**
 * v2.47 Free pictures for lessons: up to three real diagrams and illustrations from Wikimedia Commons (through the
 * matching Wikipedia article), each with its licence and author. No article text and no AI. One lookup per lesson
 * title is kept for 30 days and shared by every learner; a failed lookup is remembered for a day.
 */
const inFlight = new Map();
export async function lessonPictures(title, subject = "") {
  const t = String(title || "").trim().slice(0, 160), sub = String(subject || "").trim().slice(0, 120);
  if (t.length < 3) return { images: [] };
  const file = resolve(dir(), `pics-${createHash("sha1").update(`${t.toLowerCase()}|${hintFor(sub)}`).digest("hex")}.json`);
  try {
    if (existsSync(file)) {
      const saved = JSON.parse(readFileSync(file, "utf8"));
      if (Date.now() - statSync(file).mtimeMs < (saved.images?.length ? TTL : 86400_000)) return saved;
    }
  } catch { /* unreadable: look again */ }
  if (inFlight.has(file)) return inFlight.get(file);
  const job = (async () => {
    let out = { images: [] };
    try {
      const a = await articleFor(t, sub);
      out = a.found ? { images: a.images.map(({ score, ...x }) => x), article: a.title, url: a.url, attribution: "Pictures from Wikimedia Commons, each under its own licence." } : { images: [] };
    } catch (e) { if (e.status === 429) return { images: [], later: true }; }
    try { writeFileSync(file, JSON.stringify(out)); } catch { /* the lesson still shows */ }
    return out;
  })().finally(() => inFlight.delete(file));
  inFlight.set(file, job);
  return job;
}

export function registerLessonPlus(router, { requireUser }) {
  // v2.45 lessons no longer show Wikipedia articles. Older app versions still ask: they get nothing.
  router.get("/api/lessons/encyclopedia", (ctx) => { requireUser(ctx); return { found: false, off: true }; });
  // v2.47 pictures only, from Wikimedia Commons.
  router.get("/api/lessons/pictures", async (ctx) => {
    requireUser(ctx);
    const q = ctx.url.searchParams;
    return lessonPictures(q.get("title"), q.get("subject"));
  });
}
