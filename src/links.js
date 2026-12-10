import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { db, json, now, parse } from "./db.js";

/*
 * v1.15 Link to lesson: a learner pastes a web article, a YouTube video or a link to a PDF, and it becomes a course
 * like any upload (lessons, flashcards, quizzes, mock exams). Articles are read without AI (the page's main text);
 * YouTube videos use their captions. What a link gave is kept in link_cache for a week, so the same link pasted again,
 * by anyone, is not fetched again; and because the text is the same, a course already built from it and shared in the
 * catalogue is offered straight away (catalogue.matchUpload, by the file's fingerprint).
 */
const MAX_BYTES = 6 * 1048576;
const MIN_WORDS = 150;
const KEEP_MS = 7 * 86400000;
const UA = "Mozilla/5.0 (compatible; LearnWithSimrah/1.15; +https://haidar.com.ng)";

/** What the link reader uses to reach the web; tests swap these for fakes. */
const deps = { fetch: (...a) => fetch(...a), lookup: (...a) => lookup(...a) };
export const setLinkDeps = (d) => Object.assign(deps, d);

export class LinkError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

/** Addresses a learner's link may never reach: this server and private networks. */
export function privateAddress(ip) {
  const a = String(ip).toLowerCase().replace(/^::ffff:/, "");
  if (isIP(a) === 4) return /^(127\.|10\.|192\.168\.|169\.254\.|0\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a) || a === "255.255.255.255";
  return a === "::1" || a === "::" || /^(fc|fd|fe8|fe9|fea|feb)/.test(a);
}
async function assertPublic(url) {
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || /\.(localhost|local|internal|lan|home)$/.test(host)) throw new LinkError("That link points to a private address.");
  let addrs;
  try { addrs = isIP(host) ? [{ address: host }] : await deps.lookup(host, { all: true }); } catch { throw new LinkError("That website couldn't be found. Check the link and try again."); }
  if (!addrs.length || addrs.some((x) => privateAddress(x.address))) throw new LinkError("That link points to a private address.");
}

export function parseLink(raw) {
  let s = String(raw || "").trim();
  if (s && !/^[a-z]+:\/\//i.test(s)) s = "https://" + s;
  let url;
  try { url = new URL(s); } catch { throw new LinkError("Paste the full link, starting with https://"); }
  if (!/^https?:$/.test(url.protocol)) throw new LinkError("Only web links (https://) can be used.");
  if (url.username || url.password) throw new LinkError("Links with a username or password can't be used.");
  if (url.port && !["80", "443"].includes(url.port)) throw new LinkError("That link uses an unusual port and can't be opened.");
  url.hash = "";
  return url;
}

export function youtubeId(url) {
  const h = url.hostname.replace(/^(www\.|m\.|music\.)/, "");
  if (h === "youtu.be") return /^\/([\w-]{11})/.exec(url.pathname)?.[1] || null;
  if (h !== "youtube.com" && h !== "youtube-nocookie.com") return null;
  if (url.pathname === "/watch") return /^[\w-]{11}$/.test(url.searchParams.get("v") || "") ? url.searchParams.get("v") : null;
  return /^\/(shorts|embed|live|v)\/([\w-]{11})/.exec(url.pathname)?.[2] || null;
}

/** Fetches a public link, following redirects one by one so none of them can lead somewhere private. */
async function safeFetch(url, { accept = "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8" } = {}) {
  let at = url;
  for (let hop = 0; hop < 5; hop++) {
    await assertPublic(at);
    let res;
    try {
      res = await deps.fetch(at, { redirect: "manual", signal: AbortSignal.timeout(30_000), headers: { "User-Agent": UA, Accept: accept, "Accept-Language": "en-GB,en;q=0.9" } });
    } catch (e) { throw new LinkError(`Couldn't open that link: ${e.name === "TimeoutError" ? "the site took too long" : "the site didn't answer"}.`, 502); }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) { at = parseLink(new URL(res.headers.get("location"), at).href); continue; }
    if (res.status === 401 || res.status === 403) throw new LinkError("That page is behind a sign-in or paywall, so it can't be read. Copy the text into a document and upload it instead.", 422);
    if (!res.ok) throw new LinkError(`Couldn't open that link: the site answered ${res.status}.`, 502);
    const declared = Number(res.headers.get("content-length") || 0);
    if (declared > MAX_BYTES) throw new LinkError("That page or file is too large. Download it and upload the file instead.", 413);
    const chunks = [];
    let size = 0;
    for await (const c of res.body || []) {
      size += c.byteLength;
      if (size > MAX_BYTES) throw new LinkError("That page or file is too large. Download it and upload the file instead.", 413);
      chunks.push(c);
    }
    return { url: at, type: (res.headers.get("content-type") || "").toLowerCase(), body: Buffer.concat(chunks) };
  }
  throw new LinkError("That link redirects too many times.", 502);
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…", copy: "©", naira: "₦" };
export const decode = (s) => String(s).replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()] ?? m));
const words = (s) => (String(s).match(/\S+/g) || []).length;
const tidy = (s) => decode(String(s).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/**
 * The readable text of an article: headings and paragraphs from the page's main part, without menus, adverts,
 * comments and footers. Returns { title, text } with "## " headings, so the course is split into lessons by them.
 */
export function articleText(html) {
  let s = String(html);
  const meta = (name) => tidy(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']*)["']`, "i").exec(s)?.[1] || new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${name}["']`, "i").exec(s)?.[1] || "");
  const title = meta("og:title") || tidy(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(s)?.[1] || "") || tidy(/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(s)?.[1] || "");
  s = s.replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|iframe|template|form|button|select|canvas|video|audio|figure)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(div|section|ul|ol)\b[^>]*(?:class|id)=["'][^"']*\b(comment|share|social|related|newsletter|subscribe|advert|ads?|promo|cookie|sidebar|menu|breadcrumb|footer|popup)[^"']*["'][^>]*>[\s\S]*?<\/\1>/gi, " ");
  const main = /<article\b[\s\S]*?<\/article>/i.exec(s)?.[0] || /<main\b[\s\S]*?<\/main>/i.exec(s)?.[0] || s;
  const out = [];
  const re = /<(h[1-4]|p|li|blockquote|pre|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  for (let m; (m = re.exec(main));) {
    const t = tidy(m[2]);
    if (!t) continue;
    const tag = m[1].toLowerCase();
    if (/^h[1-4]$/.test(tag)) { if (t.length <= 140 && t !== title) out.push(`## ${t}`); continue; }
    if (tag === "li" ? words(t) >= 4 : words(t) >= 8 || (tag === "p" && /[.!?:]$/.test(t) && words(t) >= 4)) out.push(tag === "li" ? `- ${t}` : t);
  }
  // Pages without paragraph tags: fall back to the visible text, a sentence block at a time.
  if (words(out.join(" ")) < MIN_WORDS) {
    const flat = tidy(main.replace(/<\/(div|br|tr|section)>|<br\s*\/?>/gi, "\n").replace(/\n/g, " ¶ "));
    return { title, text: flat.split(" ¶ ").map((x) => x.trim()).filter((x) => words(x) >= 8).join("\n\n") };
  }
  // Drop repeated lines (cookie notes, author boxes shown twice) and trailing headings with nothing under them.
  const seen = new Set();
  const blocks = out.filter((x) => (seen.has(x) ? false : seen.add(x)));
  while (blocks.length && blocks[blocks.length - 1].startsWith("## ")) blocks.pop();
  return { title, text: blocks.join("\n\n") };
}

/** The captions of a YouTube video, as paragraphs of about 120 words, with the video's title. */
export async function youtubeText(id) {
  const page = await safeFetch(new URL(`https://www.youtube.com/watch?v=${id}&hl=en`), { accept: "text/html" });
  const html = page.body.toString("utf8");
  const title = decode(/<meta name="title" content="([^"]*)"/.exec(html)?.[1] || /"title":"((?:[^"\\]|\\.)*)"/.exec(html)?.[1]?.replace(/\\(.)/g, "$1") || "YouTube video");
  const tracksJson = /"captionTracks":(\[.*?\])/.exec(html)?.[1];
  let tracks = [];
  try { tracks = JSON.parse(tracksJson || "[]"); } catch { tracks = []; }
  if (!tracks.length) throw new LinkError("This video has no captions Simrah can read. On YouTube, open the video's description, tap “Show transcript”, copy it into a document and upload that instead.", 422);
  const pick = tracks.find((t) => /^en/.test(t.languageCode) && t.kind !== "asr") || tracks.find((t) => /^en/.test(t.languageCode)) || tracks[0];
  const capUrl = new URL(String(pick.baseUrl).replace(/\\u0026/g, "&"));
  if (!/(^|\.)youtube\.com$/.test(capUrl.hostname)) throw new LinkError("This video's captions couldn't be read.", 422);
  capUrl.searchParams.set("fmt", "json3");
  const cap = await safeFetch(capUrl, { accept: "application/json,text/xml,*/*" });
  const raw = cap.body.toString("utf8");
  let pieces = [];
  try {
    pieces = (JSON.parse(raw).events || []).map((e) => (e.segs || []).map((x) => x.utf8 || "").join("")).filter(Boolean);
  } catch {
    pieces = [...raw.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)].map((m) => decode(m[1]));
  }
  const all = pieces.join(" ").replace(/\[(music|applause|laughter)\]/gi, " ").replace(/\s+/g, " ").trim();
  if (words(all) < MIN_WORDS) throw new LinkError("This video's captions are too short to build lessons from.", 422);
  // Captions have no paragraphs: group sentences (or, without punctuation, every ~120 words).
  let sentences = all.match(/[^.!?]+[.!?]+|\S[^.!?]*$/g) || [all];
  if (sentences.length <= 3) {
    const w = all.split(" ");
    sentences = Array.from({ length: Math.ceil(w.length / 40) }, (_, i) => w.slice(i * 40, i * 40 + 40).join(" "));
  }
  const paras = [];
  let cur = [];
  for (const sen of sentences) {
    cur.push(sen.trim());
    if (words(cur.join(" ")) >= 120) { paras.push(cur.join(" ")); cur = []; }
  }
  if (cur.length) paras.push(cur.join(" "));
  return { title, text: paras.join("\n\n"), lang: pick.languageCode || "" };
}

const cacheKey = (url) => { const u = new URL(url); u.hostname = u.hostname.replace(/^www\./, ""); for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|si$|feature$)/.test(k)) u.searchParams.delete(k); return u.href; };

/**
 * Reads a link: { kind: "article" | "video" | "pdf", title, text?, pdf? (a Buffer), url }. Cached for a week.
 */
export async function readLink(raw) {
  const url = parseLink(raw);
  const yt = youtubeId(url);
  const key = yt ? `yt:${yt}` : cacheKey(url.href);
  const hit = db.get("SELECT data, created_at FROM link_cache WHERE key=?", key);
  if (hit && Date.now() - Date.parse(hit.created_at) < KEEP_MS) {
    db.run("UPDATE link_cache SET hits=hits+1 WHERE key=?", key);
    return parse(hit.data, null);
  }
  let out;
  if (yt) out = { kind: "video", url: `https://www.youtube.com/watch?v=${yt}`, ...(await youtubeText(yt)) };
  else {
    const page = await safeFetch(url);
    if (page.type.includes("pdf") || page.body.subarray(0, 4).toString("latin1") === "%PDF") {
      // PDFs go through the normal file reader (which also handles scans); they aren't cached here, as they're big.
      return { kind: "pdf", url: page.url.href, title: decodeURIComponent(page.url.pathname.split("/").pop() || "document").replace(/\.pdf$/i, "") || "document", pdf: page.body };
    }
    if (!/html|xml|text\/plain/.test(page.type) && page.type) throw new LinkError("That link isn't a web page, a YouTube video or a PDF. Download the file and upload it instead.", 415);
    const body = page.body.toString("utf8");
    const a = page.type.includes("text/plain") ? { title: "", text: body } : articleText(body);
    out = { kind: "article", url: page.url.href, title: a.title || page.url.hostname, text: a.text };
  }
  if (words(out.text) < MIN_WORDS) throw new LinkError("There isn't enough text on that page to build lessons from. If it's behind a sign-in, copy the text into a document and upload it.", 422);
  out.text = out.text.slice(0, 400_000);
  db.run("INSERT OR REPLACE INTO link_cache (key, kind, data, hits, created_at) VALUES (?,?,?,0,?)", key, out.kind, json(out), now());
  return out;
}

/** The text file a link becomes: where it came from, then the content. */
export function linkDocument(r) {
  const from = r.kind === "video" ? `From the YouTube video “${r.title}”` : `From “${r.title}”`;
  return `# ${r.title}\n\n${from} (${r.url}).\n\n${r.text}\n`;
}

/** A file name for the link's text: the title, made safe. */
export const linkFilename = (r, ext = ".txt") => (String(r.title || "link").replace(/[\\/:*?"<>|\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "link") + ext;
