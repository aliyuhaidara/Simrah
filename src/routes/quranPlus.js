// v2.22 the revamped Qur'an reader's server side. Each is fetched once and kept in the data folder, so the outside
// services are asked at most once per surah (or font), and phones only ever talk to this server (the app's
// Content-Security-Policy allows fonts and fetches from 'self' only).
//   GET /api/deen/quran/:n/indopak         the surah in IndoPak (South Asian) script, from api.quran.com
//   GET /api/deen/quran-timing/:read/:n    ayah start/end times for a full-surah recitation, from mp3quran.net
//   GET /api/deen/font/:name               a Qur'an typeface (Amiri Quran, Scheherazade New, Noto Naskh Arabic) as woff2
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "../config.js";
import { HttpError, securityHeaders } from "../http.js";

const dir = (sub) => { const d = resolve(config.dataDir, sub); mkdirSync(d, { recursive: true }); return d; };
const inflight = new Map();
const once = (key, fn) => { if (inflight.has(key)) return inflight.get(key); const p = fn().finally(() => inflight.delete(key)); inflight.set(key, p); return p; };
const surahNo = (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 114) throw new HttpError(404, "There are 114 surahs."); return n; };

const FONTS = {
  "amiri-quran": "Amiri Quran",
  "scheherazade": "Scheherazade New",
  "naskh": "Noto Naskh Arabic",
};
// A current browser's user agent, so Google answers with woff2.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

async function indopak(n) {
  const file = resolve(dir("quran"), `indopak-${n}.json`);
  if (existsSync(file)) { try { return JSON.parse(readFileSync(file, "utf8")); } catch { /* fetch again */ } }
  return once(`ip:${n}`, async () => {
    const r = await fetch(`https://api.quran.com/api/v4/quran/verses/indopak?chapter_number=${n}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new HttpError(503, "The IndoPak text couldn't be fetched just now. The Uthmani text is still here.");
    const d = await r.json();
    const ayahs = (d.verses || []).map((v) => ({ a: Number(String(v.verse_key).split(":")[1]), ar: String(v.text_indopak || "").trim() })).filter((x) => x.a && x.ar);
    if (!ayahs.length) throw new HttpError(503, "The IndoPak text came back empty. Try again later.");
    const out = { n, script: "indopak", ayahs };
    writeFileSync(file, JSON.stringify(out));
    return out;
  });
}

async function timing(read, n) {
  const file = resolve(dir("quran-timing"), `${read}-${n}.json`);
  if (existsSync(file)) { try { return JSON.parse(readFileSync(file, "utf8")); } catch { /* fetch again */ } }
  return once(`t:${read}:${n}`, async () => {
    const r = await fetch(`https://www.mp3quran.net/api/v3/ayat_timing?surah=${n}&read=${read}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new HttpError(503, "The ayah timings couldn't be fetched just now.");
    const d = await r.json();
    const ayahs = (Array.isArray(d) ? d : []).map((x) => ({ a: +x.ayah, s: +x.start_time, e: +x.end_time })).filter((x) => x.a > 0 && x.e > x.s);
    const out = { read, n, ayahs };
    if (ayahs.length) writeFileSync(file, JSON.stringify(out));
    return out;
  });
}

async function font(name) {
  const family = FONTS[name];
  if (!family) throw new HttpError(404, "Not found.");
  const file = resolve(dir("fonts"), `${name}.woff2`);
  if (existsSync(file)) return readFileSync(file);
  return once(`f:${name}`, async () => {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, "+")}&display=swap`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15000) })).text();
    // Google splits a family into subsets; take the Arabic one (its unicode-range covers U+0600).
    const blocks = css.split("@font-face").filter((b) => /url\(/.test(b));
    const pick = blocks.find((b) => /\/\*\s*arabic\s*\*\//.test(b) || /U\+06/i.test(b)) || blocks[0];
    const url = pick && /url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.woff2)\)/.exec(pick)?.[1];
    if (!url) throw new HttpError(503, "The font isn't available just now.");
    const buf = Buffer.from(await (await fetch(url, { signal: AbortSignal.timeout(20000) })).arrayBuffer());
    if (buf.length < 1000 || buf.length > 6 * 1048576) throw new HttpError(503, "The font file looked wrong.");
    writeFileSync(file, buf);
    return buf;
  });
}

export function registerQuranPlus(router, { requireUser }) {
  router.get("/api/deen/quran/:n/indopak", async (ctx) => { requireUser(ctx); ctx.res.setHeader("Cache-Control", "private, max-age=604800"); return indopak(surahNo(ctx.params.n)); });
  router.get("/api/deen/quran-timing/:read/:n", async (ctx) => {
    requireUser(ctx);
    const read = Number(ctx.params.read);
    if (!Number.isInteger(read) || read < 1 || read > 100000) throw new HttpError(400, "Choose a reciter.");
    ctx.res.setHeader("Cache-Control", "private, max-age=2592000");
    return timing(read, surahNo(ctx.params.n));
  });
  // Fonts are public (they are open-licensed typefaces) and cached for a year.
  router.get("/api/deen/font/:name", async (ctx) => {
    const buf = await font(String(ctx.params.name).replace(/\.woff2$/, ""));
    ctx.res.writeHead(200, { ...securityHeaders(ctx.req), "Content-Type": "font/woff2", "Content-Length": buf.length, "Cache-Control": "public, max-age=31536000, immutable", "Access-Control-Allow-Origin": "*" });
    ctx.res.end(buf);
  });
}
