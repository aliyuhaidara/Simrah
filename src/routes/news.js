import { HttpError } from "../http.js";

const CACHE_TTL = 20 * 60_000;
const STALE_TTL = 72 * 60 * 60_000;
const CACHE_LIMIT = 48;
const cache = new Map();
const pending = new Map();
const TOPICS = new Set(["all", "business", "technology", "education", "health", "science", "sports", "climate"]);
const TERMS = {
  all: "",
  business: "(business OR economy OR market OR company)",
  technology: "(technology OR software OR internet OR artificial intelligence)",
  education: "(education OR university OR school OR student)",
  health: "(health OR medicine OR hospital OR public health)",
  science: "(science OR research OR discovery OR innovation)",
  sports: "(sports OR football OR athletics OR tournament)",
  climate: "(climate OR environment OR flooding OR renewable energy)",
};
const RSS_TERMS = {
  all: "top news",
  business: "business economy markets companies",
  technology: "technology software internet artificial intelligence",
  education: "education university school students",
  health: "health medicine hospitals public health",
  science: "science research discovery innovation",
  sports: "sports football athletics tournament",
  climate: "climate environment flooding renewable energy",
};

function entry(key) {
  const item = cache.get(key);
  if (!item || item.staleUntil <= Date.now()) { cache.delete(key); return null; }
  cache.delete(key); cache.set(key, item);
  return item;
}

function cached(key) {
  const item = entry(key);
  return item && item.until > Date.now() ? item.value : null;
}

function remember(key, value) {
  cache.delete(key);
  cache.set(key, { value, until: Date.now() + CACHE_TTL, staleUntil: Date.now() + STALE_TTL });
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  return value;
}

function secureLink(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" ? url.toString() : "";
  } catch { return ""; }
}

function cleanQuery(value) {
  return String(value || "").normalize("NFC").replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 100);
}

function dateOf(value) {
  const raw = String(value || "");
  if (/^\d{8}T\d{6}Z$/.test(raw)) return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}T${raw.slice(9, 11)}:${raw.slice(11, 13)}:${raw.slice(13, 15)}Z`;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function articlesFromGdelt(data) {
  return data.articles.map((item) => {
    const url = secureLink(item.url);
    if (!url || !item.title) return null;
    let image = secureLink(item.socialimage);
    if (image.length > 1200) image = "";
    let source = "";
    try { source = new URL(url).hostname.replace(/^www\./, ""); } catch { /* validated above */ }
    return { title: String(item.title).replace(/\s+/g, " ").trim().slice(0, 260), url, date: dateOf(item.seendate), source, image };
  }).filter(Boolean);
}

function xmlText(xml, tag) {
  const match = String(xml || "").match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  if (!match) return "";
  return match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/\s+/g, " ").trim();
}

function articlesFromRss(xml) {
  return [...String(xml || "").matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, 14).map(([, item]) => {
    const url = secureLink(xmlText(item, "link"));
    const title = xmlText(item, "title");
    if (!url || !title) return null;
    return { title: title.slice(0, 260), url, date: dateOf(xmlText(item, "pubDate")), source: xmlText(item, "source") || "Google News", image: "" };
  }).filter(Boolean);
}

async function fetchGdelt(query) {
  const url = new URL("https://api.gdeltproject.org/api/v2/doc/doc");
  for (const [name, value] of Object.entries({ query, mode: "artlist", format: "json", maxrecords: "14", sort: "datedesc", timespan: "24h" })) url.searchParams.set(name, value);
  const response = await fetch(url, { headers: { accept: "application/json", "user-agent": "LearnWithSimrah/1.68.17 (+https://haidar.com.ng/)" }, signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new Error(`GDELT returned HTTP ${response.status}`);
  const data = await response.json().catch(() => null);
  if (!data || data.error || !Array.isArray(data.articles)) throw new Error("GDELT returned an unreadable response");
  return articlesFromGdelt(data);
}

async function fetchGoogleNews({ region, topic, q }) {
  const local = region === "nigeria";
  const country = local ? "NG" : "US";
  const language = local ? "en-NG" : "en-US";
  const query = [local ? "Nigeria" : "world", RSS_TERMS[topic], q, "when:1d"].filter(Boolean).join(" ");
  const url = new URL("https://news.google.com/rss/search");
  for (const [name, value] of Object.entries({ q: query, hl: language, gl: country, ceid: `${country}:en` })) url.searchParams.set(name, value);
  const response = await fetch(url, { headers: { accept: "application/rss+xml, application/xml, text/xml", "user-agent": "LearnWithSimrah/1.68.17 (+https://haidar.com.ng/)" }, signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new Error(`Google News returned HTTP ${response.status}`);
  const xml = await response.text();
  if (xml.length > 1_000_000 || !/<rss\b/i.test(xml)) throw new Error("Google News returned an unreadable feed");
  return articlesFromRss(xml);
}

export async function searchNews({ region, topic, q, fresh = false }) {
  const regionFilter = region === "nigeria" ? "sourcecountry:nigeria" : "-sourcecountry:nigeria";
  const fallback = region === "nigeria" ? "Nigeria" : "world";
  const query = [q, TERMS[topic], regionFilter].filter(Boolean).join(" ") || `${fallback} ${regionFilter}`;
  const key = `${region}|${topic}|${q.toLocaleLowerCase()}`;
  const hit = fresh ? null : cached(key);
  if (hit) return hit;
  if (pending.has(key)) return pending.get(key);

  const task = (async () => {
    let articles = [], source = "GDELT", gdeltError = null;
    try { articles = await fetchGdelt(query); }
    catch (error) { gdeltError = error; }
    if (!articles.length) {
      try { articles = await fetchGoogleNews({ region, topic, q }); source = "Google News RSS"; }
      catch (rssError) {
        const saved = entry(key);
        if (saved) return { ...saved.value, stale: true, source: `${saved.value.source || "News feed"} · saved copy` };
        const detail = gdeltError?.message || rssError?.message || "Unknown provider error";
        throw new HttpError(502, "Both free news feeds are temporarily unavailable. Please try again shortly.", { detail });
      }
    }
    if (!articles.length) {
      const saved = entry(key);
      if (saved) return { ...saved.value, stale: true, source: `${saved.value.source || "News feed"} · saved copy` };
    }
    return remember(key, { region, topic, query: q, articles, updatedAt: new Date().toISOString(), source });
  })();
  pending.set(key, task);
  try { return await task; }
  finally { pending.delete(key); }
}

export function registerNews(router, { requireUser }) {
  router.get("/api/news", async (ctx) => {
    requireUser(ctx);
    const region = String(ctx.url.searchParams.get("region") || "nigeria").toLowerCase();
    const topic = String(ctx.url.searchParams.get("topic") || "all").toLowerCase();
    if (!["nigeria", "international"].includes(region)) throw new HttpError(400, "Choose Nigeria or international news.");
    if (!TOPICS.has(topic)) throw new HttpError(400, "Choose a valid news topic.");
    ctx.res.setHeader("Cache-Control", "private, max-age=300, stale-while-revalidate=3600");
    return searchNews({ region, topic, q: cleanQuery(ctx.url.searchParams.get("q")), fresh: ctx.url.searchParams.get("fresh") === "1" });
  });
}
