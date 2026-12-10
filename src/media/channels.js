// v2.51 Free live TV and radio for the Simrah player.
// TV: the iptv-org public database (https://github.com/iptv-org/api), which lists channels that their broadcasters stream
// openly on the internet (free-to-air and official web streams). Only https streams that play in a browser without special
// headers are kept, adult channels and channels on iptv-org's blocklist (removed at a rights holder's request) are left out.
// Radio: radio-browser.info, a free, open directory of internet radio stations.
// Administrators can add their own channels (Simrah picks) and hide any channel (Administration → Live → Media).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "../config.js";
import { getSetting, putSetting } from "../settings.js";
import { cleanLink, HAUSA_RE, SPORT_RE } from "./guide.js";

const BASE = "https://iptv-org.github.io/api";
const TTL = 12 * 3600_000, UA = "Simrah-Player/1.0 (+https://study.haidar.com.ng)";
export const TV_CATEGORIES = [
  ["news", "News"], ["sports", "Sports"], ["documentary", "Documentary"], ["kids", "Kids"], ["education", "Education"], ["music", "Music"],
  ["movies", "Movies"], ["entertainment", "Entertainment"], ["religious", "Faith"], ["general", "General"], ["culture", "Culture"],
  ["science", "Science"], ["business", "Business"], ["lifestyle", "Lifestyle"], ["cooking", "Cooking"], ["travel", "Travel"], ["weather", "Weather"],
];
const CAT_IDS = new Set(TV_CATEGORIES.map((c) => c[0]));
let tv = { at: 0, list: [], loading: null, error: "" };
const cacheFile = () => resolve(config.dataDir, "cache", "tv-channels.json");

async function getJson(url, ms = 20000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal, headers: { accept: "application/json", "user-agent": UA } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); }
  finally { clearTimeout(t); }
}
const qualityOf = (s) => { const q = String(s.quality || s.title || "").match(/(\d{3,4})p/i); return q ? Number(q[1]) : 0; };

/** Builds the compact channel list from iptv-org's channels, streams, logos and blocklist. Pure, so it can be tested. */
export function buildChannels({ channels = [], streams = [], logos = [], blocklist = [] }) {
  const blocked = new Set(blocklist.map((b) => b.channel));
  const logo = new Map();
  for (const l of logos) if (l?.channel && l.url && /^https:\/\//.test(l.url) && !logo.has(l.channel)) logo.set(l.channel, l.url);
  const byChannel = new Map();
  for (const s of streams) {
    if (!s?.channel || !/^https:\/\//i.test(s.url || "") || s.referrer || s.user_agent || s.http_referrer) continue; // a browser can't send those headers
    if (!byChannel.has(s.channel)) byChannel.set(s.channel, []);
    byChannel.get(s.channel).push({ url: s.url, quality: qualityOf(s) });
  }
  const out = [];
  for (const c of channels) {
    if (!c?.id || c.is_nsfw || c.closed || blocked.has(c.id)) continue;
    const st = byChannel.get(c.id); if (!st?.length) continue;
    st.sort((a, b) => b.quality - a.quality);
    const cats = (c.categories || []).filter((x) => CAT_IDS.has(x));
    out.push({ id: c.id, name: String(c.name || c.id).slice(0, 80), country: String(c.country || "").toUpperCase().slice(0, 2), cats: cats.length ? cats : ["general"], logo: logo.get(c.id) || (/^https:\/\//.test(c.logo || "") ? c.logo : ""), langs: (Array.isArray(c.languages) ? c.languages : []).slice(0, 3).map((x) => String(x).slice(0, 3)), streams: st.slice(0, 4) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadTv({ force = false } = {}) {
  if (!force && tv.list.length && Date.now() - tv.at < TTL) return tv;
  if (!tv.list.length) { try { const saved = JSON.parse(readFileSync(cacheFile(), "utf8")); if (Array.isArray(saved.list)) tv = { ...tv, at: saved.at || 0, list: saved.list }; if (!force && Date.now() - tv.at < TTL) return tv; } catch { /* first run */ } }
  if (tv.loading) return tv.list.length ? tv : tv.loading;
  tv.loading = (async () => {
    try {
      const [channels, streams, logos, blocklist] = await Promise.all([getJson(`${BASE}/channels.json`), getJson(`${BASE}/streams.json`), getJson(`${BASE}/logos.json`).catch(() => []), getJson(`${BASE}/blocklist.json`).catch(() => [])]);
      const list = buildChannels({ channels, streams, logos, blocklist });
      if (list.length) { tv = { ...tv, at: Date.now(), list, error: "" }; try { mkdirSync(resolve(config.dataDir, "cache"), { recursive: true }); writeFileSync(cacheFile(), JSON.stringify({ at: tv.at, list })); } catch { /* read-only disk */ } }
    } catch (e) { tv.error = e.message; }
    finally { tv.loading = null; }
    return tv;
  })();
  return tv.list.length ? tv : tv.loading;
}

/** Administrators' own channels and the channels they hid. */
export const mediaSettings = () => { const s = getSetting("media", {}) || {}; return { featured: Array.isArray(s.featured) ? s.featured : [], hidden: Array.isArray(s.hidden) ? s.hidden : [], links: Array.isArray(s.links) ? s.links : [] }; };
export function saveMediaSettings(b = {}) {
  const now = mediaSettings();
  const clean = (x) => String(x || "").replace(/[<>]/g, "").trim();
  if (Array.isArray(b.featured)) now.featured = b.featured.slice(0, 60).map((f, i) => {
    const url = clean(f.url);
    if (!/^https:\/\/\S+$/.test(url)) throw new Error(`Channel ${i + 1}: the stream address must start with https://`);
    const name = clean(f.name).slice(0, 80); if (!name) throw new Error(`Channel ${i + 1} needs a name.`);
    return { id: `pick-${i}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30)}`, name, url, cats: [CAT_IDS.has(f.cat) ? f.cat : "general"], kind: f.kind === "radio" ? "radio" : "tv", logo: /^https:\/\//.test(clean(f.logo)) ? clean(f.logo) : "", note: clean(f.note).slice(0, 140), country: clean(f.country).toUpperCase().slice(0, 2) };
  });
  if (Array.isArray(b.links)) now.links = b.links.slice(0, 80).map(cleanLink);
  if (Array.isArray(b.hidden)) now.hidden = [...new Set(b.hidden.map(clean).filter(Boolean))].slice(0, 2000);
  putSetting("media", now);
  return now;
}

export function searchTv(list, { q = "", cat = "", country = "", sport = "", hausa = false, page = 0, size = 60 } = {}) {
  const { featured, hidden } = mediaSettings(), hide = new Set(hidden);
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  const picks = featured.filter((f) => f.kind !== "radio").map((f) => ({ ...f, featured: true, streams: [{ url: f.url, quality: 0 }] }));
  const isHausa = (c) => (c.langs || []).includes("hau") || HAUSA_RE.test(c.name);
  const sportRe = SPORT_RE[sport];
  const match = (c) => !hide.has(c.id) && (!cat || c.cats.includes(cat)) && (!country || c.country === country) && (!sportRe || sportRe.test(c.name)) && (!hausa || isHausa(c)) && words.every((w) => c.name.toLowerCase().includes(w));
  const home = (c) => (c.country === "NG" ? 0 : ["GH", "KE", "ZA", "EG", "SN", "CM", "CI", "UG", "TZ", "ET", "RW", "NE", "TD", "BJ", "TG", "SL", "LR", "GM"].includes(c.country) ? 1 : 2);
  const all = [...picks.filter(match), ...list.filter(match).sort((a, b) => home(a) - home(b) || a.name.localeCompare(b.name))];
  const counts = {}; for (const c of list) if (!hide.has(c.id)) for (const k of c.cats) counts[k] = (counts[k] || 0) + 1;
  const sportCounts = {}; for (const c of list) if (!hide.has(c.id) && c.cats.includes("sports")) for (const k in SPORT_RE) if (SPORT_RE[k].test(c.name)) sportCounts[k] = (sportCounts[k] || 0) + 1;
  const countries = {}; for (const c of list) if (c.country && (!cat || c.cats.includes(cat))) countries[c.country] = (countries[c.country] || 0) + 1;
  return { sportCounts, hausaCount: list.filter((c) => !hide.has(c.id) && isHausa(c)).length, total: all.length, items: all.slice(page * size, page * size + size), counts, countries: Object.entries(countries).sort((a, b) => b[1] - a[1]).slice(0, 60).map(([code, n]) => ({ code, n })) };
}

/* ---------- radio ---------- */
const radioCache = new Map();
export async function searchRadio({ q = "", country = "", tag = "" } = {}) {
  const key = `${q}|${country}|${tag}`.toLowerCase(), hit = radioCache.get(key);
  if (hit && Date.now() - hit.at < 3600_000) return hit.items;
  const p = new URLSearchParams({ hidebroken: "true", order: "clickcount", reverse: "true", limit: "80", is_https: "true" });
  if (q) p.set("name", q); if (country) p.set("countrycode", country); if (tag) p.set("tag", tag);
  const rows = await getJson(`https://all.api.radio-browser.info/json/stations/search?${p}`, 12000);
  const { featured } = mediaSettings();
  const items = [...featured.filter((f) => f.kind === "radio" && (!q || f.name.toLowerCase().includes(q.toLowerCase()))).map((f) => ({ id: f.id, name: f.name, url: f.url, logo: f.logo, tags: f.note, country: f.country, featured: true })),
    ...(Array.isArray(rows) ? rows : []).filter((r) => /^https:\/\//.test(r.url_resolved || "")).map((r) => ({ id: r.stationuuid, name: String(r.name || "").trim().slice(0, 80), url: r.url_resolved, logo: /^https:\/\//.test(r.favicon || "") ? r.favicon : "", tags: String(r.tags || "").split(",").slice(0, 3).join(", "), country: r.countrycode || "", codec: r.codec || "", bitrate: r.bitrate || 0 }))];
  if (radioCache.size > 200) radioCache.delete(radioCache.keys().next().value);
  radioCache.set(key, { at: Date.now(), items });
  return items;
}
