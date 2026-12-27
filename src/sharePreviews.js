// v2.22 Link previews for shared Deen links, so WhatsApp, X, Facebook and Telegram show a rich card instead of the
// app's general one:
//   /deen/videos/:id           the video's title, summary, thumbnail and og:video (YouTube / Vimeo player or the file)
//   /deen/quran/:n?a=:ayah     the surah and ayah, with the translation when the surah is cached on the server
//   /deen/books/:col/h/:ref    the hadith's citation and text
// Crawlers don't sign in, so everything here reads public, non-personal data only. Nothing throws: a missing row
// keeps the general card.
import { config } from "./config.js";
import { db } from "./db.js";
import { linkCard } from "./settings.js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SURAHS } from "../public/js/deen/quran.js";

const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const clip = (t, n) => { const s = String(t || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, s.lastIndexOf(" ", n - 1) > n * 0.6 ? s.lastIndexOf(" ", n - 1) : n - 1) + "…" : s; };

/** Replaces (or adds) one meta tag. */
function put(html, attr, name, value) {
  const re = new RegExp(`<meta ${attr}="${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}" content="[^"]*">`);
  const tag = `<meta ${attr}="${name}" content="${esc(value)}">`;
  return re.test(html) ? html.replace(re, tag) : html.replace("</head>", `${tag}\n</head>`);
}
function card(html, { title, description, url, image, imageW, imageH, imageAlt, type = "article", video = null }) {
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  for (const [a, n, v] of [["name", "description", description], ["property", "og:title", title], ["name", "twitter:title", title], ["property", "og:description", description], ["name", "twitter:description", description], ["property", "og:url", url], ["property", "og:type", type]]) html = put(html, a, n, v);
  if (image) {
    for (const [a, n] of [["property", "og:image"], ["property", "og:image:secure_url"], ["name", "twitter:image"]]) html = put(html, a, n, image);
    html = put(html, "property", "og:image:type", /\.png(\?|$)/.test(image) ? "image/png" : "image/jpeg");
    if (imageW && imageH) { html = put(html, "property", "og:image:width", String(imageW)); html = put(html, "property", "og:image:height", String(imageH)); }
    else html = html.replace(/<meta property="og:image:(?:width|height)" content="[^"]*">\n?/g, "");
    if (imageAlt) { html = put(html, "property", "og:image:alt", imageAlt); html = put(html, "name", "twitter:image:alt", imageAlt); }
  }
  if (video) {
    html = put(html, "property", "og:video", video.url);
    html = put(html, "property", "og:video:secure_url", video.url);
    html = put(html, "property", "og:video:type", video.type);
    html = put(html, "property", "og:video:width", "1280");
    html = put(html, "property", "og:video:height", "720");
    if (video.player) { html = put(html, "name", "twitter:player", video.player); html = put(html, "name", "twitter:player:width", "1280"); html = put(html, "name", "twitter:player:height", "720"); }
  }
  html = put(html, "property", "og:site_name", config.appName);
  html = put(html, "name", "twitter:card", "summary_large_image");
  return html;
}

function videoCard(html, id, origin) {
  let v;
  try { v = db.get("SELECT id, url, provider, vid, title, channel, thumb, summary, speaker, topic, status FROM deen_videos WHERE id=?", String(id)); } catch { return html; }
  if (!v || (v.status && v.status !== "listed")) return html;
  const title = `${v.title || "An Islamic video"}${v.speaker ? ` · ${v.speaker}` : ""}`;
  const description = clip(v.summary || `Watch “${v.title}”${v.channel ? ` from ${v.channel}` : ""} in My Deen on ${config.appName}: Islamic videos, the Qur'an, hadith and Deen Academy in one app.`, 200);
  const image = v.provider === "youtube" && v.vid ? `https://i.ytimg.com/vi/${encodeURIComponent(v.vid)}/hqdefault.jpg` : /^https:\/\//.test(v.thumb || "") ? v.thumb : `${origin}${linkCard("faith").path}`;
  const video = v.provider === "youtube" && v.vid ? { url: `https://www.youtube.com/embed/${encodeURIComponent(v.vid)}`, type: "text/html", player: `https://www.youtube.com/embed/${encodeURIComponent(v.vid)}` }
    : v.provider === "vimeo" && v.vid ? { url: `https://player.vimeo.com/video/${encodeURIComponent(v.vid)}`, type: "text/html", player: `https://player.vimeo.com/video/${encodeURIComponent(v.vid)}` }
      : /^https:\/\/.+\.(mp4|webm)(\?|$)/i.test(v.url || "") ? { url: v.url, type: /webm/i.test(v.url) ? "video/webm" : "video/mp4" } : null;
  return card(html, { title, description, url: `${origin}/deen/videos/${encodeURIComponent(v.id)}`, image, imageW: v.provider === "youtube" ? 480 : 0, imageH: v.provider === "youtube" ? 360 : 0, imageAlt: v.title, type: "video.other", video });
}

function ayahCard(html, n, ayah, origin) {
  const s = SURAHS[+n - 1];
  if (!s) return html;
  const a = Math.max(0, Math.min(s.ayahs, +ayah || 0));
  let en = "";
  if (a) try {
    const d = JSON.parse(readFileSync(resolve(config.dataDir, "quran", `${s.n}.json`), "utf8"));
    en = d?.ayahs?.find((x) => +x.a === a)?.en || "";
  } catch { /* the surah isn't cached: the card still names the ayah */ }
  const ref = a ? `Qur'an ${s.n}:${a}` : `Surah ${s.name}`;
  const title = a ? `${ref} · ${s.name} (${s.en})` : `Surah ${s.name} (${s.en}) · ${s.ayahs} ayahs`;
  const description = clip(en ? `“${en}” (${ref}). Read and listen with 30+ reciters on ${config.appName}.` : `Read ${s.name}, ${s.ayahs} ayahs, in Uthmani or IndoPak script with English and Hausa meanings, and listen to 30+ world-renowned reciters on ${config.appName}.`, 220);
  return card(html, { title, description, url: `${origin}/deen/quran/${s.n}${a ? `?a=${a}` : ""}`, image: `${origin}${linkCard("faith").path}`, imageW: 1200, imageH: 630, imageAlt: title });
}

async function hadithCard(html, col, ref, origin) {
  try {
    const { hadithByRef } = await import("./hadithBooks.js");
    const x = hadithByRef(col, ref);
    if (!x) return html;
    return card(html, { title: `${x.cite}${x.chapterTitle ? ` · ${x.chapterTitle}` : ""}`, description: clip(x.en, 230), url: `${origin}${x.link}`, image: `${origin}${linkCard("faith").path}`, imageW: 1200, imageH: 630, imageAlt: x.cite });
  } catch { return html; }
}

/** Called for every app-shell page; returns the html with a better card when the address is a shared Deen link. */
/* v2.69 the Research and Business sign-in and sign-up links carry their own card (title, words and picture). */
const ENV_CARDS = {
  research: { title: "Simrah Research: your thesis, from question to defence", join: "Join Simrah Research", description: "Write your project, thesis or journal paper with real, citable papers: find the gap, plan the method, run experiments on data and write Chapters 1 to 5, in English or Arabic. Free trial.", alt: "Simrah Research: real papers, a full thesis with experiments, Arabic and English" },
  business: { title: "Simrah Business: run your business from your phone", join: "Join Simrah Business", description: "Invoices and receipts in Naira, stock and sales, customers, branding and posts, and a business coach. Free to start and it works offline.", alt: "Simrah Business: invoices, stock and sales, branding and a coach" },
};
export const isEnvAuth = (path) => /^\/(research|business)\/(join|login)\/?$/.test(path);
export function envAuthPreview(html, path, origin) {
  const m = /^\/(research|business)\/(join|login)\/?$/.exec(path); if (!m) return html;
  const c = ENV_CARDS[m[1]];
  return card(html, { title: m[2] === "join" ? `${c.join} · ${c.title.split(": ")[1]}` : c.title, description: c.description, url: `${origin}/${m[1]}/${m[2]}`, image: `${origin}/brand/cards/${m[1]}-v340.jpg`, imageW: 1200, imageH: 630, imageAlt: c.alt, type: "website" });
}

export async function deenPreview(html, path, url, origin) {
  const v = /^\/deen\/videos\/([A-Za-z0-9_-]{4,64})\/?$/.exec(path);
  if (v) return videoCard(html, v[1], origin);
  const q = /^\/deen\/quran\/(\d{1,3})\/?$/.exec(path);
  if (q) return ayahCard(html, q[1], url.searchParams.get("a"), origin);
  const hb = /^\/deen\/books\/([a-z]{3,12})\/h\/([^/]{1,40})\/?$/.exec(path);
  if (hb) return hadithCard(html, hb[1], decodeURIComponent(hb[2]), origin);
  return html;
}
export const isDeenShare = (path) => /^\/deen\/(?:videos\/[^/]+|quran\/\d+|books\/[a-z]+\/h\/[^/]+)\/?$/.test(path);
