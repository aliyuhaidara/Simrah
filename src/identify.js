// v1.60 Identify with Simrah: a learner snaps or uploads a photo of a plant, insect, fish, bird, animal or mushroom
// and Simrah says what it is (common, scientific and Nigerian names, how sure she is, lookalikes), whether it is
// dangerous, and what to know about it for Biology and Agric. Every find
// is kept in their collection.
// Kept cheap on purpose:
//   - the phone shrinks the photo to 768 px JPEG before sending (about 60 to 120 KB);
//   - one short AI call per photo on the fast model (no web search), and the same photo again is free (by its hash);
//   - the study facts are written once per species for everyone (a short text-only call), so a mango tree or a
//     housefly costs the facts only the first time anyone finds one;
//   - a daily number of new photos per plan (Plans → "Photo identifications a day");
//   - follow-up questions are short answers on the fast model and count as questions to Simrah.
import { createHash, randomUUID } from "node:crypto";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { complete, completeJson } from "./engine/ai.js";

export const KINDS = { plant: "Plant", tree: "Tree", insect: "Insect", spider: "Spider or scorpion", fish: "Fish", bird: "Bird", reptile: "Reptile", amphibian: "Frog or toad", mammal: "Mammal", fungus: "Mushroom or fungus", mollusc: "Snail or shellfish", crustacean: "Crab or shrimp", worm: "Worm", other: "Other living thing" };
const str = (v, max) => (typeof v === "string" ? v.trim().replace(/[ \t]+/g, " ").slice(0, max) : "");
const arr = (v, n = 6, max = 300) => (Array.isArray(v) ? v : []).map((x) => str(typeof x === "string" ? x : "", max)).filter(Boolean).slice(0, n);
const MAX_IMAGE = 1.6 * 1048576; // base64 characters; the phone sends ~150 KB, a desktop upload that skipped shrinking is refused
const MAX_THUMB = 90_000;

let ready = false;
export function ensureIdentify() {
  if (ready) return;
  db.exec(`CREATE TABLE IF NOT EXISTS identify_cache (hash TEXT PRIMARY KEY, result TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS identify_species (key TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS identify_reference_images (key TEXT PRIMARY KEY, data TEXT NOT NULL, expires_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS identify_finds (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, hash TEXT NOT NULL, kind TEXT, common TEXT, scientific TEXT, result TEXT NOT NULL, thumb TEXT, place TEXT, paid INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS identify_finds_user ON identify_finds (user_id, created_at);`);
  ready = true;
}

/* ---------- one photo, one short AI call ---------- */

const SEE = `You are Simrah, a careful naturalist and Biology/Agricultural Science teacher in Nigeria. You identify living things from photos for students: plants, trees, crops, weeds, insects, spiders, fish, birds, reptiles, frogs, mammals, mushrooms, snails, crabs and worms. You know West African species well, and their Hausa, Yoruba and Igbo names.
Rules: be honest about uncertainty and never guess with false confidence. If the photo shows a person, a body part or no living thing, say so and do not identify anyone. Safety comes first: say plainly if something can sting, bite, is venomous or poisonous, and never say a wild plant, mushroom or animal is safe to eat unless it is a well-known food species, and even then add that it must be identified by an expert.`;
const SEE_SCHEMA = `{
 "status": "identified" | "unsure" | "not_living" | "person",
 "kind": one of ${Object.keys(KINDS).join(", ")},
 "common": "common English name",
 "scientific": "Genus species (or Genus sp. if only the genus is clear)",
 "local": { "hausa": "", "yoruba": "", "igbo": "", "other": "Igala, Pidgin or another common Nigerian name, with the language in brackets, only if you are sure of it" },
 "confidence": 0 to 100,
 "seen": ["up to 4 features in THIS photo that point to it"],
 "lookalikes": [ { "name": "a similar species", "tell": "how to tell them apart" } ],
 "danger": { "level": "none" | "caution" | "danger", "what": "stings, bites, venom, poison, allergy, spines (empty if none)" },
 "edible": "yes" | "no" | "parts" | "unknown",
 "edible_note": "one sentence",
 "better_photo": "if unsure: what photo would help (leaf underside, the flower, the whole fish side-on...), else empty",
 "topics": ["2 to 4 syllabus topics this connects to, like 'Classification of insects', 'Pests of crops', 'Monocotyledons'"]
}
At most 3 lookalikes.`;

const clean = (r) => {
  const status = ["identified", "unsure", "not_living", "person"].includes(r?.status) ? r.status : "unsure";
  const loc = r?.local || {};
  const conf = Math.max(0, Math.min(100, Math.round(Number(r?.confidence) || 0)));
  const level = ["none", "caution", "danger"].includes(r?.danger?.level) ? r.danger.level : "caution";
  return {
    status: status === "identified" && conf < 45 ? "unsure" : status,
    kind: Object.hasOwn(KINDS, r?.kind) ? r.kind : "other",
    common: str(r?.common, 100), scientific: str(r?.scientific, 100),
    local: { hausa: str(loc.hausa, 80), yoruba: str(loc.yoruba, 80), igbo: str(loc.igbo, 80), other: str(loc.other, 80) },
    confidence: conf, seen: arr(r?.seen, 4, 200),
    lookalikes: (Array.isArray(r?.lookalikes) ? r.lookalikes : []).slice(0, 3).map((x) => ({ name: str(x?.name, 100), tell: str(x?.tell, 260) })).filter((x) => x.name),
    danger: { level, what: str(r?.danger?.what, 300) },
    edible: ["yes", "no", "parts", "unknown"].includes(r?.edible) ? r.edible : "unknown",
    edible_note: str(r?.edible_note, 300), better_photo: str(r?.better_photo, 300), topics: arr(r?.topics, 4, 80),
  };
};

/* ---------- study facts, written once per species ---------- */

const speciesKey = (r) => String(r.scientific || r.common || "").toLowerCase().replace(/\([^)]*\)/g, "").replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
const FACTS_SCHEMA = `{
 "classification": { "kingdom": "", "phylum": "phylum or division", "class": "", "order": "", "family": "", "genus": "", "species": "" },
 "summary": "2 to 3 sentences a student can remember",
 "habitat": "where it lives, in Nigeria and the world",
 "life_cycle": "its life cycle or how it reproduces, in 2 to 4 sentences",
 "feeds": "what it feeds on, or how it makes its food",
 "features": ["up to 5 key features students are examined on"],
 "importance": ["up to 4 uses or economic importance (food, medicine, farming, the environment)"],
 "harm": ["up to 3 ways it can harm people, crops or animals, and how it is controlled (empty if none)"],
 "fact": "one surprising fact",
 "exam": "one WAEC/NECO-style exam tip about it"
}`;
export const speciesFacts = (key) => { ensureIdentify(); return parse(db.get("SELECT data FROM identify_species WHERE key=?", key)?.data, null); };
async function writeFacts(user, r) {
  const data = await completeJson({
    system: "You are a Biology and Agricultural Science teacher in Nigeria writing short, accurate revision notes. Answer with JSON only.",
    purpose: "identify-facts", userId: user.id, maxTokens: 1100, fast: true,
    messages: [{ role: "user", parts: [{ text: `Write study facts for the species: ${r.common}${r.scientific ? ` (${r.scientific})` : ""}, a ${KINDS[r.kind].toLowerCase()}.\nReturn ONLY a JSON object with these keys:\n${FACTS_SCHEMA}` }] }],
  });
  const c = data?.classification || {};
  return {
    classification: Object.fromEntries(["kingdom", "phylum", "class", "order", "family", "genus", "species"].map((k) => [k, str(c[k], 60)])),
    summary: str(data?.summary, 600), habitat: str(data?.habitat, 500), life_cycle: str(data?.life_cycle, 700), feeds: str(data?.feeds, 400),
    features: arr(data?.features, 5), importance: arr(data?.importance, 4), harm: arr(data?.harm, 3), fact: str(data?.fact, 300), exam: str(data?.exam, 300),
  };
}

/* ---------- limits ---------- */

const dayStart = () => new Date(Date.now() - 24 * 3600_000).toISOString(); // the last 24 hours, like the other daily limits
export const idsToday = (user) => { ensureIdentify(); return db.get("SELECT COUNT(*) AS n FROM identify_finds WHERE user_id=? AND paid=1 AND created_at>=?", user.id, dayStart()).n; };

/* ---------- identify ---------- */

const decode = (image) => {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(image || ""));
  if (!m) throw new HttpError(400, "Send a photo (JPG or PNG).");
  if (m[2].length > MAX_IMAGE) throw new HttpError(413, "That photo is too large. Take it again from the app so it can be made smaller.");
  if (m[2].length < 2000) throw new HttpError(400, "That photo is too small to see anything. Try again closer.");
  return { mime: m[1], data: m[2] };
};
/**
 * `limit` checks the plan before paying for a new photo (it's passed in by the route, which knows the plan).
 * Returns the saved find with shared study facts.
 */
export async function identify(user, { image, thumb = "", place = "", hint = "", limit = () => {} }) {
  ensureIdentify();
  const img = decode(image);
  const hash = createHash("sha256").update(img.data).digest("hex");
  let result = parse(db.get("SELECT result FROM identify_cache WHERE hash=?", hash)?.result, null);
  let paid = 0;
  if (!result) {
    limit();
    const raw = await completeJson({
      system: SEE, purpose: "identify", userId: user.id, maxTokens: 800, fast: true,
      messages: [{ role: "user", parts: [{ image: img }, { text: `Identify the living thing in this photo.${place ? ` Found: ${str(place, 120)}.` : ""}${hint ? ` The student thinks it is a ${str(hint, 40)}.` : ""}\nReturn ONLY a JSON object with these keys:\n${SEE_SCHEMA}` }] }],
    });
    result = clean(raw || {});
    db.run("INSERT OR REPLACE INTO identify_cache (hash, result, created_at) VALUES (?,?,?)", hash, json(result), now());
    paid = 1;
  }
  let facts = null;
  const key = speciesKey(result);
  if (result.status !== "person" && result.status !== "not_living" && key) {
    facts = speciesFacts(key);
    if (!facts && result.confidence >= 45) {
      try { facts = await writeFacts(user, result); db.run("INSERT OR REPLACE INTO identify_species (key, data, created_at) VALUES (?,?,?)", key, json(facts), now()); } catch { facts = null; }
    }
  }
  const t = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(String(thumb)) && thumb.length <= MAX_THUMB ? thumb : null;
  const id = "f_" + randomUUID();
  // A photo of a person is never identified or shown in the collection; its row is kept (without the picture) only so
  // it counts towards the day's limit.
  const person = result.status === "person";
  db.run("INSERT INTO identify_finds (id, user_id, hash, kind, common, scientific, result, thumb, place, paid, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
    id, user.id, hash, person ? "person" : result.kind, person ? null : result.common || null, person ? null : result.scientific || null, json(result), person ? null : t, person ? null : str(place, 120) || null, paid, now());
  if (person) return { id: null, result, facts: null, cached: !paid };
  return { ...publicFind(db.get("SELECT * FROM identify_finds WHERE id=?", id)), facts, cached: !paid };
}
export function publicFind(row, { full = true } = {}) {
  if (!row) return null;
  const r = parse(row.result, {});
  return { id: row.id, kind: row.kind, common: row.common, scientific: row.scientific, thumb: row.thumb, place: row.place, at: row.created_at, ...(full ? { result: r } : { status: r.status, confidence: r.confidence, danger: r.danger?.level }) };
}
export function findOf(user, id) {
  ensureIdentify();
  const row = db.get("SELECT * FROM identify_finds WHERE id=? AND user_id=? AND kind IS NOT 'person'", String(id), user.id);
  if (!row) throw new HttpError(404, "Not found.");
  const f = publicFind(row);
  const facts = speciesFacts(speciesKey(f.result));
  return { ...f, facts };
}
export function finds(user, { kind = "" } = {}) {
  ensureIdentify();
  const rows = db.all(`SELECT * FROM identify_finds WHERE user_id=? AND kind IS NOT 'person' ${kind ? "AND kind=?" : ""} ORDER BY created_at DESC LIMIT 300`, ...(kind ? [user.id, kind] : [user.id]));
  const all = db.all("SELECT kind, lower(coalesce(scientific, common, '')) AS sp FROM identify_finds WHERE user_id=? AND kind IS NOT 'person'", user.id);
  const species = new Set(all.filter((x) => x.sp).map((x) => x.sp));
  const byKind = {};
  for (const x of all) byKind[x.kind] = (byKind[x.kind] || 0) + 1;
  return { finds: rows.map((r) => publicFind(r, { full: false })), total: all.length, species: species.size, byKind };
}
export function removeFind(user, id) { ensureIdentify(); return db.run("DELETE FROM identify_finds WHERE id=? AND user_id=?", String(id), user.id).changes; }

/* ---------- free, attributed reference photos from Wikimedia Commons ---------- */

const commonsText = (value, max = 220) => String(value || "")
  .replace(/<br\s*\/?\s*>/gi, " · ").replace(/<[^>]*>/g, " ")
  .replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, "\"")
  .replace(/&#39;|&apos;|&#x27;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
  .replace(/&#(\d+);/g, (_m, n) => { const cp = Number(n); return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ""; })
  .replace(/&#x([\da-f]+);/gi, (_m, n) => { const cp = Number.parseInt(n, 16); return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ""; })
  .replace(/\s+/g, " ").trim().slice(0, max);

const normalWords = (value) => String(value || "").normalize("NFKD").replace(/\p{Diacritic}/gu, "")
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function photoMatchScore(title, description, result) {
  const fileText = `${normalWords(title)} ${normalWords(description)}`;
  const exact = (phrase) => phrase && (` ${fileText} `).includes(` ${phrase} `);
  const scientific = normalWords(result.scientific);
  const common = normalWords(result.common);
  if (exact(scientific)) return 100;
  if (exact(common)) return 95;
  const coverage = (phrase) => {
    const words = [...new Set(phrase.split(" ").filter((w) => w.length > 2))];
    return words.length ? words.filter((w) => (` ${fileText} `).includes(` ${w} `)).length / words.length : 0;
  };
  return Math.round(Math.max(coverage(scientific), coverage(common)) * 70);
}

function commonsUrl(value, host) {
  try {
    const u = new URL(String(value || ""));
    return u.protocol === "https:" && u.hostname === host ? u.toString() : "";
  } catch { return ""; }
}

async function searchCommonsPhoto(term, result) {
  const q = String(term || "").replace(/[^\p{L}\p{N}\s'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 100);
  if (!q) return null;
  const params = new URLSearchParams({
    action: "query", format: "json", formatversion: "2", generator: "search", gsrsearch: q,
    gsrnamespace: "6", gsrlimit: "4", prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: "640",
    iiextmetadatalanguage: "en", iiextmetadatafilter: "ImageDescription|Artist|Credit|LicenseShortName|LicenseUrl|UsageTerms", maxlag: "5",
  });
  const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
    headers: { Accept: "application/json", "User-Agent": "LearnWithSimrah/1.68.14 (https://haidar.com.ng/)" },
    signal: AbortSignal.timeout(4500),
  });
  if (!response.ok) return null;
  const body = await response.json();
  const pages = Array.isArray(body?.query?.pages) ? body.query.pages : [];
  const candidates = pages.flatMap((page) => {
    const ii = page.imageinfo?.[0];
    if (!ii || !String(ii.mime || "").startsWith("image/")) return [];
    const meta = ii.extmetadata || {};
    const description = commonsText(meta.ImageDescription?.value || "", 400);
    const score = photoMatchScore(page.title, description, result);
    const imageUrl = commonsUrl(ii.thumburl, "upload.wikimedia.org");
    const sourceUrl = commonsUrl(ii.descriptionurl, "commons.wikimedia.org");
    const license = commonsText(meta.LicenseShortName?.value || meta.UsageTerms?.value || "", 80);
    if (!imageUrl || !sourceUrl || !license || score < 55) return [];
    const creator = commonsText(meta.Artist?.value || meta.Credit?.value || "Wikimedia Commons contributor", 160);
    const licenseUrl = (() => {
      try {
        const u = new URL(String(meta.LicenseUrl?.value || ""));
        return u.protocol === "https:" && ["creativecommons.org", "www.creativecommons.org", "gnu.org", "www.gnu.org"].includes(u.hostname) ? u.toString() : "";
      }
      catch { return ""; }
    })();
    return [{ score, image: {
      title: String(page.title || "").replace(/^File:/i, "").slice(0, 160), imageUrl, sourceUrl,
      creator, license, licenseUrl, attribution: `${creator} · ${license} · Wikimedia Commons`,
    } }];
  }).sort((a, b) => b.score - a.score);
  return candidates[0]?.image || null;
}

/** Fetch and cache a small freely licensed reference thumbnail; the image bytes are not stored by Simrah. */
export async function referenceImageFor(result) {
  ensureIdentify();
  if (!result || !["identified", "unsure"].includes(result.status) || (!result.common && !result.scientific)) return null;
  const key = speciesKey(result);
  if (!key) return null;
  const cached = db.get("SELECT data, expires_at FROM identify_reference_images WHERE key=?", key);
  if (cached && cached.expires_at > now()) return parse(cached.data, null);

  try {
    let found = null;
    for (const term of [result.scientific, result.common].filter(Boolean)) {
      found = await searchCommonsPhoto(term, result);
      if (found) break;
    }
    db.run("INSERT OR REPLACE INTO identify_reference_images (key, data, expires_at) VALUES (?,?,?)", key, json(found), new Date(Date.now() + (found ? 30 : 1) * 86400_000).toISOString());
    return found;
  } catch { return null; }
}

/** A short follow-up question about one find. No web search, the fast model, a short answer. */
export async function askAboutFind(user, id, q) {
  const f = findOf(user, id);
  const question = str(q, 400);
  if (question.length < 3) throw new HttpError(400, "Type your question.");
  const r = f.result;
  const text = await complete({
    system: `${SEE}\nAnswer briefly about this living thing (under 120 words), in simple words for a student. If the question is about eating, touching or medicine, put safety first.`,
    messages: [{ role: "user", parts: [{ text: `It is ${r.common || "unknown"}${r.scientific ? ` (${r.scientific})` : ""}, identified with ${r.confidence}% confidence.\nQuestion: ${question}` }] }],
    maxTokens: 320, purpose: "identify-ask", userId: user.id, fast: true,
  });
  return { answer: String(text || "").trim().slice(0, 1500) };
}
