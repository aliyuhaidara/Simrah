import { announceStart, watchCrashes } from "./notify/incidents.js"; // v2.98
import { nextShortcuts } from "./simrahNext.js";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "./config.js";
import { answered, doneAt, offlineId, remember } from "./offlineOnce.js";
import { db, openDatabase } from "./db.js";
import { loadSubjects } from "./deenSubjects.js";
import { confirmReminderEmail, readNotify, startReminderTimer } from "./reminders.js";
import { timetableIcs, zoneOf } from "./timetable.js";
import { prayerIcs } from "./deen.js";
import { touchSession } from "./devices.js";
import { HttpError, requestOrigin, sameOrigin, securityHeaders, send, serveStatic } from "./http.js";
import { currentUser } from "./auth.js";
import { router } from "./routes.js";
import { startWorker } from "./pipeline.js";
import { applyEngine } from "./character.js";
import { applyServices } from "./services.js";
import { handleEvent, signatureValid } from "./paystack.js";
import { linkCard } from "./settings.js";
import { ownCardFile } from "./linkCard.js";
import { organizationApiAllowed } from "./organizationAccess.js";
import { billingOn, companyName, planLockHit } from "./control.js";
import { getPlan } from "./plans.js";
import { attentionList, loadSwitches, maintenance, noteServerVersion, recordRequest, refreshAt, touchSeen } from "./ops.js";
import { alertAdmins, startAlertTimer } from "./notify/alerts.js";
import { passSettings, startPassTimer } from "./passes.js";
import { startStorageCare } from "./storage.js"; // v3.4
import { startMind } from "./mind.js"; // v3.4
import { assertAdminPath } from "./adminAccess.js";
import { handleWebhook as handleWhatsApp, webhookSignatureValid } from "./whatsapp.js";
import { stopParentReports } from "./parents.js";
import { passportData, passportHtml } from "./careerkit.js";
import { countTraffic } from "./traffic.js";
import { hookConsole, noteRequest } from "./serverLog.js";
import { recordRoute } from "./perf.js";
import { cssVersion, fullCss, getCustom } from "./customize.js";
import { appleAssociation, assetLinks } from "./nativeApps.js";
import { startDevTimer } from "./devReports.js";
import { deenPreview, isDeenShare, envAuthPreview, isEnvAuth } from "./sharePreviews.js";
import { seoRoute, seoShell, siteOrigin } from "./seo.js";
import { canHandOff, maybeHandOff, collect } from "./handoff.js";
import { noteServerError } from "./liveLog.js";

const publicDir = resolve(config.root, "public");
const VERSION = JSON.parse(readFileSync(resolve(config.root, "package.json"), "utf8")).version;

/** Files the app needs to open with no connection (the service worker saves them when it installs). */
const LAZY_ASSET = /^\/js\/views\/admin[A-Z][A-Za-z]*\.js$|^\/js\/views\/admin\.js$|^\/js\/games\/rules\/words\.js$|^\/js\/v2\/|^\/js\/cut\/(?!(icons|dsp|media|model|caps)\.js$)|^\/js\/player\/(edit|cuts|strip|save|copy)\.js$/; // v3.5 Simcut, and v3.6 the Player's editor, are fetched when first opened, then kept (public/js/cut/keep.js); the Player itself is saved with the app
let assets;
/** v3.0 the pages of Insight Studio and Audit House carry their own scripts and are shown in a frame, by Simrah only. They
 *  may talk to this server and nowhere else, so nothing a file or an AI answer carries can send figures away. */
const SUITE_PAGE = { frameable: true, headers: { "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; frame-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'" } };
function assetList() {
  if (assets) return assets;
  const out = ["/"];
  const walk = (dir, rel) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(resolve(dir, e.name), `${rel}/${e.name}`);
      // v2.22 a lighter first install: administrator screens and the 460 KB word list are fetched (and kept) the
      // first time they are opened instead of with every update. Everything a learner uses offline is still saved.
      else if (/\.(js|css)$/.test(e.name) && e.name !== "sw.js" && !LAZY_ASSET.test(`${rel}/${e.name}`)) out.push(`${rel}/${e.name}`);
    }
  };
  walk(resolve(publicDir, "js"), "/js");
  walk(resolve(publicDir, "css"), "/css");
  out.push("/manifest.webmanifest", "/brand/mark.svg?v=3", "/brand/favicon.png?v=6", "/brand/favicon-192.png?v=7", "/brand/portrait-circle-160.png?v=6", "/brand/portrait-circle-512.png?v=6", "/brand/portrait-circle-288.webp?v=1", "/brand/companion-128.jpg?v=6", "/brand/companion-256.jpg?v=6", "/brand/companion-512.jpg?v=6", "/brand/companion-portrait.jpg?v=3", "/brand/live/haidar.svg?v=360", "/brand/live/haidar-dark.svg?v=360", "/brand/haidar-mark-400.png?v=330", "/brand/haidar-logo-tab.png?v=330", ...["offline", "loading", "processing", "problem", "searching", "writing"].map((n) => `/brand/scenes/${n}.svg?v=330`), "/brand/simrah-portrait-doc.png?v=2730", "/icons/icon-192.png?v=6", "/icons/apple-touch-icon.png?v=6");
  return (assets = out);
}
/** v1.28 a fingerprint of each file, so a phone downloads only what changed in an update (see sw.js). */
let assetHashes;
function assetHash() {
  if (assetHashes) return assetHashes;
  assetHashes = {};
  // v2.42.4 the screens left out of the first install (administration, the word list) get fingerprints too, so the
  // phone fetches them by fingerprint and never keeps an old copy from the browser's cache in a new release.
  const lazy = [];
  const walk = (dir, rel) => { try { for (const e of readdirSync(dir, { withFileTypes: true })) { if (e.isDirectory()) walk(resolve(dir, e.name), `${rel}/${e.name}`); else if (/\.js$/.test(e.name) && LAZY_ASSET.test(`${rel}/${e.name}`)) lazy.push(`${rel}/${e.name}`); } } catch { /* no folder */ } };
  walk(resolve(publicDir, "js"), "/js");
  for (const f of [...assetList(), ...lazy]) {
    if (f === "/" || f === "/manifest.webmanifest") continue;
    try { assetHashes[f] = createHash("sha1").update(readFileSync(resolve(publicDir, "." + f.split("?")[0]))).digest("hex").slice(0, 16); } catch { /* missing: fetched fresh */ }
  }
  return assetHashes;
}

let template;
const shells = new Map();
/** v3.6.1 every script main.js needs before it can run, named in the page so a phone asks for them all at once instead of
 *  finding them one layer at a time (several seconds on a slow line). */
function preloads() {
  const seen = new Set(), todo = ["/js/main.js"];
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    let code = "";
    try { code = readFileSync(resolve(publicDir, "." + f), "utf8"); } catch { continue; }
    for (const m of code.matchAll(/^\s*(?:import|export)\s(?:[^"';]*?\sfrom\s)?["'](\.{1,2}\/[^"'?]+\.js)["']/gm)) todo.push(new URL(m[1], "http://x" + f).pathname);
  }
  seen.delete("/js/main.js");
  return [...seen].sort().map((f) => `<link rel="modulepreload" href="${f}">`).join("\n");
}
/**
 * The app shell (index.html) with the link-preview card stamped in. `?card=study` (any id in SHARE_CARDS) on any address
 * forces that card: a different address per card, so each can be sent in WhatsApp without another's
 * saved preview getting in the way. Without it, the card the administrator chose is used.
 */
function appShell(url, req) {
  // index.html is small; cache it with the version stamped into asset URLs for cache-busting.
  template ??= readFileSync(resolve(publicDir, "index.html"), "utf8").replaceAll("{{VERSION}}", VERSION).replaceAll("{{APP_NAME}}", config.appName).replaceAll("{{ORIGIN}}", config.origin || "").replace("{{PRELOAD}}", preloads);
  const asked = url.searchParams.get("card") || "", card = linkCard(asked);
  const forced = asked && card.id === asked ? asked : null;
  // Preview images must be full addresses. APP_ORIGIN is the reliable source; without it, use the address asked for.
  const origin = config.origin || requestOrigin(req);
  const company = companyName();
  const key = `${forced ? "?" : ""}${card.path} ${card.title} ${card.text} ${origin} ${company}`;
  if (shells.size > 40) shells.clear();
  if (!shells.has(key)) {
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const title = card.ownTitle ? card.title : `${config.appName}: ${card.title}`;
    shells.set(key, template.replaceAll("{{OG_TITLE}}", () => esc(title)).replaceAll("{{OG_TEXT}}", () => esc(card.text)).replaceAll("{{OG_ALT}}", () => esc(card.alt || title)).replaceAll("{{OG_TYPE}}", /\.png$/.test(card.path) ? "image/png" : "image/jpeg").replaceAll("{{COMPANY}}", esc(company.toUpperCase())).replaceAll("{{COMPANY_NAME}}", esc(company)).replaceAll("{{OG_IMAGE}}", origin + card.path).replaceAll("{{OG_W}}", String(card.width)).replaceAll("{{OG_H}}", String(card.height)).replaceAll("{{OG_URL}}", `${origin}/${forced ? "?card=" + forced : ""}`));
  }
  return shells.get(key);
}

/** A challenge link (/c/CODE) previews as the challenge itself in WhatsApp: "Can you beat Amina? 5 questions on …". */
function organizationPreview(html, code, req) {
  try {
    const key = String(code || "").toUpperCase();
    const row = db.get(`SELECT p.code,p.name,p.organization,p.logo,p.preview_title,p.preview_description,p.updated_at
      FROM training_programs p LEFT JOIN training_program_code_aliases a ON a.program_id=p.id
      WHERE (p.code=? OR a.code=?) AND p.status='published' LIMIT 1`, key, key);
    if (!row) return html;
    const origin = config.origin || requestOrigin(req);
    const esc = (value) => String(value || "").replace(/[&<>\"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const title = row.preview_title || `${row.organization} · ${row.name}`;
    const description = row.preview_description || `Join ${row.organization} on ${config.appName} for ${row.name}. Explore the programme's selected subjects, learning modules and certificate.`;
    const putMeta = (attribute, name, value) => {
      const pattern = new RegExp(`(<meta ${attribute}="${name}" content=")[^"]*(">)`);
      html = html.replace(pattern, (_match, before, after) => `${before}${esc(value)}${after}`);
    };
    putMeta("property", "og:title", title);
    putMeta("name", "twitter:title", title);
    putMeta("property", "og:description", description);
    putMeta("name", "twitter:description", description);
    putMeta("name", "description", description);
    putMeta("property", "og:url", `${origin}/p/${encodeURIComponent(row.code)}?share=${encodeURIComponent(row.updated_at || "1")}`);
    const image = /^data:image\/(png|jpeg|webp);base64,/.exec(row.logo || "");
    if (image) {
      const ext = image[1] === "jpeg" ? "jpg" : image[1];
      const imageUrl = `${origin}/org-assets/${encodeURIComponent(row.code)}/logo.${ext}?v=${encodeURIComponent(row.updated_at || "1")}`;
      putMeta("property", "og:image", imageUrl);
      putMeta("property", "og:image:secure_url", imageUrl);
      putMeta("name", "twitter:image", imageUrl);
      putMeta("property", "og:image:type", image[1] === "jpeg" ? "image/jpeg" : `image/${image[1]}`);
      putMeta("property", "og:image:alt", `${row.organization} logo`);
      putMeta("name", "twitter:image:alt", `${row.organization} logo`);
      html = html.replace(/<meta property="og:image:(?:width|height)" content="[^"]*">\n?/g, "");
    }
    html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
    return html;
  } catch { return html; }
}

function withPreview(html, path, req) {
  // Organization portal links may also be shared in WhatsApp. They should carry the same
  // branded preview as learner links, even though the fragment capability is client-side.
  const program = /^\/(?:p|program|o|organization)\/([A-Za-z0-9-]{3,20})\/?$/.exec(path);
  if (program) return organizationPreview(html, program[1], req);
  const cert = /^\/cert\/([A-Za-z0-9]{8,14})\/?$/.exec(path);
  if (cert) return certPreview(html, cert[1]);
  const game = /^\/games\/(challenge|live)\/([A-Za-z0-9]{5,8})\/?$/.exec(path);
  if (game) return gamePreview(html, game[1], game[2]);
  const m = /^\/c\/([A-Za-z0-9]{6,12})\/?$/.exec(path);
  if (!m) return html;
  try {
    const c = db.get("SELECT c.title, c.questions, c.owner_score, u.name FROM challenges c LEFT JOIN users u ON u.id=c.user_id WHERE c.id=?", m[1].toUpperCase());
    if (!c) return html;
    const esc = (t) => String(t).replace(/[&<>"]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[x]);
    const who = String(c.name || "A friend").trim().split(/\s+/)[0];
    const n = JSON.parse(c.questions).length;
    const title = esc(`Can you beat ${who}? ${n} quick questions on ${c.title}`);
    const desc = esc(`${who}${c.owner_score != null ? ` scored ${c.owner_score}/${n}` : " sent you a challenge"}. Take it in under a minute, no account needed, on ${config.appName}.`);
    return html
      .replace(/(<meta (?:property="og|name="twitter):title" content=")[^"]*"/g, `$1${title}"`)
      .replace(/(<meta (?:property="og|name="twitter):description" content=")[^"]*"/g, `$1${desc}"`)
      .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
  } catch { return html; }
}

/** v1.61 A brain-training challenge or live session link previews as the challenge: "Amina challenged you: beat 820 in Sudoku". */
const GAME_NAMES = { whot: "Whot", wordgrid: "Word Grid", chess: "Chess", ludo: "Ludo", draughts: "Draughts", picwords: "Picture Words", codebreak: "Code Breaker", nonogram: "Nonogram", trivia: "General Knowledge", ayo: "Ayo", sudoku: "Sudoku", sequence: "Number Sequences", memory: "Spatial Memory", quickmaths: "Mental Arithmetic", word: "Word of the Day", colour: "the Stroop Test", schulte: "the Schulte Table", merge: "Number Merge", riddles: "Reasoning Puzzles" };
function gamePreview(html, kind, code) {
  try {
    const esc = (t) => String(t).replace(/[&<>"]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[x]);
    const table = kind === "live" ? "games_rooms" : "games_challenges";
    const r = db.get(`SELECT g.game, ${kind === "live" ? "NULL" : "g.from_score"} AS score, u.name FROM ${table} g LEFT JOIN users u ON u.id=${kind === "live" ? "g.host" : "g.from_user"} WHERE g.code=?`, code.toUpperCase());
    if (!r) return html;
    const who = String(r.name || "A friend").trim().split(/\s+/)[0], game = GAME_NAMES[r.game] || "Brain training";
    const title = esc(kind === "live" ? `${who} invites you to a live session of ${game}` : `${who} challenged you: beat ${r.score} in ${game}`);
    const desc = esc(kind === "live" ? `Join with code ${code.toUpperCase()} in Brain training on ${config.appName}. Free, on any phone.` : `The same puzzle, your turn. Brain training on ${config.appName}: general knowledge, Ayo, Sudoku, reasoning puzzles and more. Free, on any phone.`);
    return html
      .replace(/(<meta (?:property="og|name="twitter):title" content=")[^"]*"/g, `$1${title}"`)
      .replace(/(<meta (?:property="og|name="twitter):description" content=")[^"]*"/g, `$1${desc}"`)
      .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
  } catch { return html; }
}

/** A shared certificate link shows who earned it, and for what. */
function certPreview(html, code) {
  try {
    const c = db.get("SELECT name, title, kind, revoked FROM certificates WHERE id=?", code.toUpperCase());
    if (!c || c.revoked) return html;
    const esc = (t) => String(t).replace(/[&<>"]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[x]);
    const title = esc(`${c.name}: certificate for ${c.title}`);
    const desc = esc(c.kind === "nikahdip" ? `${c.name} completed the Nikah Academy with Simrah on ${config.appName}: every subject of Islam for husband and wife, studied together lesson by lesson, with every exam passed.` : c.kind === "usrahdip" ? `${c.name} completed the Usrah Academy with Simrah on ${config.appName}: every subject of Islam for the family, studied together lesson by lesson, with every exam passed.` : c.kind === "nikah" ? `${c.name} completed a year of learning the deen together as husband and wife with Simrah on ${config.appName}: 52 Nikah sessions of Mawaddah wa Rahmah.` : c.kind === "usrah" ? `${c.name} completed a family year of learning the deen together with Simrah on ${config.appName}: 52 Usrah sessions.` : c.kind === "deen" ? `${c.name} graduated from Deen Academy with Simrah on ${config.appName}: every subject of Islam, from 'aqidah and fiqh to the seerah and the Qur'an, with the classic books.` : c.kind === "book" ? `${c.name} read, understood and passed the book exam on ${c.title} with Simrah on ${config.appName}.` : c.kind === "bece" ? `${c.name} finished every JSS 1 to 3 lesson and passed the mock BECE with Simrah on ${config.appName}.` : c.kind === "ijmb" ? `${c.name} finished the IJMB A-Level syllabus in three subjects and passed the mock IJMB exams with Simrah on ${config.appName}${c.points ? `: ${c.points} points` : ""}.` : c.kind === "ssce" ? `${c.name} finished SS 1 to 3 and passed the mock WAEC, NECO and JAMB exams with Simrah on ${config.appName}: five credits with English and Mathematics.` : `${c.name} finished the whole curriculum and passed the mock WAEC, NECO and JAMB exams on ${config.appName}.`);
    return html
      .replace(/(<meta (?:property="og|name="twitter):title" content=")[^"]*"/g, `$1${title}"`)
      .replace(/(<meta (?:property="og|name="twitter):description" content=")[^"]*"/g, `$1${desc}"`)
      .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
  } catch { return html; }
}

export async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;
  const t0 = performance.now();
  let reqUser = null; // v2.49 for the error answer (plan-locked features say so)
  if (path.startsWith("/api/")) res.once("finish", () => { const ms = performance.now() - t0; recordRequest(res.statusCode, ms); noteRequest(req.method, path, res.statusCode, Math.round(ms)); });
  // v1.28 compression and the data dashboard: what was asked for, and how many bytes went out.
  res.acceptEncoding = req.headers["accept-encoding"];
  res.once("finish", () => countTraffic(path, res));
  try {
    const organizationLogo = /^\/org-assets\/([A-Za-z0-9-]{3,20})\/logo(?:\.(?:png|jpe?g|webp))?$/.exec(path);
    if (organizationLogo && (req.method === "GET" || req.method === "HEAD")) {
      const code = organizationLogo[1].toUpperCase();
      const row = db.get(`SELECT p.logo FROM training_programs p LEFT JOIN training_program_code_aliases a ON a.program_id=p.id
        WHERE (p.code=? OR a.code=?) AND p.status<>'deleted' LIMIT 1`, code, code);
      const logo = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(row?.logo || "");
      if (!logo) return send(res, 404, "Not found", { "Cache-Control": "no-store", ...securityHeaders(req) });
      const type = logo[1] === "jpeg" ? "image/jpeg" : `image/${logo[1]}`;
      return send(res, 200, Buffer.from(logo[2], "base64"), { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", ...securityHeaders(req) });
    }
    const cal = /^\/cal\/([a-f0-9]{32})\.ics$/.exec(path);
    if (cal && (req.method === "GET" || req.method === "HEAD")) return calendarFeed(res, cal[1]);
    const pcal = /^\/cal\/deen\/([a-f0-9]{32})\.ics$/.exec(path);
    if (pcal && (req.method === "GET" || req.method === "HEAD")) return prayerFeed(res, pcal[1], url.searchParams.has("download"));
    if (path === "/verify-email" && req.method === "GET") {
      const ok = confirmReminderEmail(url.searchParams.get("t"));
      res.writeHead(302, { Location: `/timetable?email=${ok ? "confirmed" : "invalid"}`, ...securityHeaders(req) });
      return res.end();
    }
    // v3.6.1 the Android app file, kept beside the code (it arrives in the update package, not in git)
    if (path === "/download/simrah.apk" && (req.method === "GET" || req.method === "HEAD")) {
      if (serveStatic(req, res, resolve(publicDir, "../tools/android"), "/simrah.apk", { cacheControl: "no-cache", headers: { "Content-Disposition": 'attachment; filename="Simrah.apk"' } })) return;
      return send(res, 404, "The app file is not on this server yet.");
    }
    if (path === "/healthz") return send(res, 200, { ok: true, version: VERSION });
    // v1.41 the phone apps: Android checks assetlinks.json before opening the site full screen; iPhone checks the
    // apple-app-site-association file before opening shared links in the app (Administration → Phone apps).
    if (path === "/.well-known/assetlinks.json" && (req.method === "GET" || req.method === "HEAD"))
      return send(res, 200, JSON.stringify(assetLinks()), { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600", ...securityHeaders(req) });
    if ((path === "/.well-known/apple-app-site-association" || path === "/apple-app-site-association") && (req.method === "GET" || req.method === "HEAD"))
      return send(res, 200, JSON.stringify(appleAssociation()), { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600", ...securityHeaders(req) });
    // v1.34 the administrator's own stylesheet (Administration → Customise), after the app's own.
    if (path === "/custom.css" && (req.method === "GET" || req.method === "HEAD")) {
      const c = getCustom();
      const css = c.on ? fullCss(c) : "";
      return send(res, 200, css, { "Content-Type": "text/css; charset=utf-8", "Cache-Control": url.searchParams.get("v") === cssVersion(css) && css ? "public, max-age=31536000, immutable" : "no-cache", ...securityHeaders(req) });
    }
    // Paystack's server calls this (no browser, no cookie): checked by its signature instead.
    if (path === "/paystack/webhook" && req.method === "POST") return paystackWebhook(req, res);
    // WhatsApp (Meta) checks the address once with a GET, then posts messages to it, signed with the app secret.
    if (path === "/whatsapp/webhook" && req.method === "GET") {
      const ok = config.whatsapp.verifyToken && url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === config.whatsapp.verifyToken;
      return send(res, ok ? 200 : 403, ok ? String(url.searchParams.get("hub.challenge") || "") : "Forbidden", { "Content-Type": "text/plain" });
    }
    if (path === "/whatsapp/webhook" && req.method === "POST") return whatsappWebhook(req, res);
    if (path === "/parent/stop" && req.method === "GET") {
      const who = stopParentReports(url.searchParams.get("t"));
      return send(res, who ? 200 : 404, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${config.appName}</title><body style="font-family:system-ui,sans-serif;max-width:480px;margin:60px auto;padding:0 20px;color:#18242e"><h2>${who ? "Weekly reports stopped" : "That link didn't work"}</h2><p>${who ? `You won't get ${who.replace(/[<>&"]/g, "")}'s weekly study report any more. ${who.replace(/[<>&"]/g, "")} can turn it back on in the app.` : "The link may be old. If the reports keep coming, reply to one and we'll stop them."}</p></body>`, { "Content-Type": "text/html; charset=utf-8", ...securityHeaders(req) });
    }
    // A learner's public Skill Passport (v1.12): its own small page with inline styles, so it opens fast from WhatsApp or LinkedIn.
    const pass = /^\/passport\/([A-Za-z0-9_-]{8,20})\/?$/.exec(path);
    if (pass && (req.method === "GET" || req.method === "HEAD")) {
      const d = passportData(pass[1]);
      const page = d ? passportHtml(d, config.origin || requestOrigin(req)) : `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${config.appName}</title><body style="font-family:system-ui,sans-serif;max-width:480px;margin:60px auto;padding:0 20px;color:#18242e"><h2>This passport isn't available</h2><p>The link may be wrong, or its owner has made it private.</p><p><a href="/">Go to ${config.appName}</a></p></body>`;
      return send(res, d ? 200 : 404, page, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache", ...securityHeaders(req), "Content-Security-Policy": "default-src 'none'; img-src 'self' https: data:; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" });
    }
    // The service worker carries the version, so every release installs a fresh worker and a fresh offline copy of the app.
    if (path === "/sw.js") return send(res, 200, readFileSync(resolve(publicDir, "sw.js"), "utf8").replaceAll("__VERSION__", VERSION), { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache", "Service-Worker-Allowed": "/", ...securityHeaders(req) });
    if (path === "/asset-manifest.json") return send(res, 200, { version: VERSION, files: assetList(), hashes: assetHash() }, { "Cache-Control": "no-cache", ...securityHeaders(req) });
    // v2.51 the Share sheet before the service worker is running: the files can't be kept, so open the reader to pick them.
    if (path === "/share-target" && req.method === "POST") { req.resume(); return send(res, 303, "", { Location: "/open?shared=0", ...securityHeaders(req) }); }
    if (path === "/manifest.webmanifest") {
      const manifest = JSON.parse(readFileSync(resolve(publicDir, "manifest.webmanifest"), "utf8"));
      manifest.name = config.appName;
      manifest.short_name = config.shortName;
      try { nextShortcuts(manifest); } catch { /* v2.64 Simrah Next shortcuts are optional */ }
      return send(res, 200, JSON.stringify(manifest), { "Content-Type": "application/manifest+json", "Cache-Control": "no-cache", ...securityHeaders(req) });
    }
    // v3.4 the administrator's own link card (its name changes with every new picture, so it can be kept for good)
    const own = /^\/link-card\/([a-f0-9]{16}\.(?:jpg|png))$/.exec(path);
    if (own && (req.method === "GET" || req.method === "HEAD")) { const f = ownCardFile(own[1]); return f ? send(res, 200, f, { "Content-Type": own[1].endsWith("png") ? "image/png" : "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable", ...securityHeaders(req) }) : send(res, 404, "Not found", securityHeaders(req)); }
    // v2.48 search engines: robots.txt, sitemap.xml and the public feature and course pages, readable without the app.
    if ((req.method === "GET" || req.method === "HEAD") && /^\/(robots\.txt|sitemap\.xml|features|courses)(\/|$)|^\/[a-f0-9]{32}\.txt$/.test(path)) {
      const r = seoRoute(path, url, siteOrigin(requestOrigin(req)));
      if (r) return send(res, r.status || 200, r.body, { "Content-Type": r.type || "text/html; charset=utf-8", "Cache-Control": r.cache || "public, max-age=600", ...securityHeaders(req) });
    }
    if (path.startsWith("/api/")) {
      if (req.method !== "GET" && req.method !== "HEAD" && !sameOrigin(req) && path !== "/api/email-prefs" && path !== "/api/suite/partner") // v2.98 a mail app's Unsubscribe button has no origin; the link itself is signed. v3.0 nor has a partner's system, which signs every request
        throw new HttpError(403, "Please use the app to make this request.");
      // v2.49 the app collects an answer that was handed off because it took long (src/handoff.js)
      const ho = /^\/api\/handoff\/(ho_[0-9a-f-]{36})$/.exec(path);
      if (ho && req.method === "POST") { const r = collect(ho[1], currentUser(req)); return send(res, r.status, r.body, { ...securityHeaders(req), "Cache-Control": "no-store" }); }
      const found = router.match(req.method, path);
      if (!found) throw new HttpError(404, "Not found.");
      if (found.methodNotAllowed) throw new HttpError(405, "Method not allowed.");
      // v1.34 how fast each route answers (Developer → Speed).
      res.once("finish", () => recordRoute(found.route.label || (found.route.label = `${found.route.method} ${found.route.regex.source.replace(/^\^|\/\?\$$/g, "").replace(/\(\[\^\/\]\+\)/g, ":x").replace(/\\\//g, "/")}`), res.statusCode, performance.now() - t0));
      const ctx = { req, res, url, params: found.params, user: currentUser(req) };
      ctx.doneAt = doneAt(req); // v3.4 when a change made offline was really made
      reqUser = ctx.user;
      if (ctx.user && !organizationApiAllowed(ctx.user, path, req.method))
        throw new HttpError(403, "This account is set up for its organization programme. Add Simrah AI credit or ask an administrator for an allowance to unlock other features.");
      // v2.65 each administrator only reaches the admin areas their access includes (src/adminAccess.js).
      if (path.startsWith("/api/admin/")) assertAdminPath(ctx.user, path);
      if (!ctx.user?.acting_admin) touchSeen(ctx.user);
      if (ctx.user) touchSession(req, res); // v3.6 when this device was last used
      // v1.24: an administrator signed in as a learner can look and try things, but not touch their account or money.
      if (ctx.user?.acting_admin && req.method !== "GET" && /^\/api\/(me\/(password|email|delete|sessions|passkeys|twostep)|auth\/(?!logout)|billing|paystack|parents|whatsapp|connect)/.test(path))
        throw new HttpError(403, "You're signed in as this learner to look around. Their password, email, payments and connections stay theirs.");
      // Maintenance mode: everyone but administrators gets a "back soon" answer (sign-in and the app's settings still work, so admins can get in).
      if (ctx.user?.role !== "admin" && !/^\/api\/(config|auth\/|files\/|v1(\/|$))/.test(path)) { const m = maintenance(); if (m.on) throw new HttpError(503, m.message || "We're making a quick improvement. Please check back shortly.", { maintenance: true }); }
      // v3.4 a change made offline that has already been applied gets the same answer again (src/offlineOnce.js).
      const once = ctx.user && offlineId(req), before = once && answered(ctx.user.id, once);
      if (before) return send(res, 200, before.answer, { ...securityHeaders(req), "X-App-Version": VERSION });
      // v2.49 a slow answer is handed off after 25 s instead of being cut by the web host (the old "500" in Research).
      let out;
      if (canHandOff(req, path, ctx.user)) {
        const r = await maybeHandOff(Promise.resolve().then(() => found.route.handler(ctx)), { res, user: ctx.user, path, describeError: (e) => errorAnswer(e, req, path, ctx.user) });
        if (r.ticket) return send(res, 202, r.ticket, { ...securityHeaders(req), "Cache-Control": "no-store" });
        out = r.value;
      } else out = await found.route.handler(ctx);
      if (once) remember(ctx.user.id, once, out);
      // v2.45.3 every answer says which version is live and when an administrator last forced an update, so an open
      // app updates the moment it next talks to the server (the long-poll below makes that seconds, not minutes).
      return send(res, 200, out ?? { ok: true }, { ...securityHeaders(req), "X-App-Version": VERSION, "X-Refresh-At": refreshAt() || "" });
    }
    // v3.4 the meeting room of Office Desk: a page of its own, which a guest opens with a link and no account
    if ((req.method === "GET" || req.method === "HEAD") && /^\/(meeting\/?|suite\/meeting\.html)$/.test(path)) {
      const escapeHtml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
      const page = readFileSync(resolve(publicDir, "suite/meeting.html"), "utf8").replaceAll("__APP__", () => escapeHtml(config.appName)).replaceAll("__ORIGIN__", () => escapeHtml(siteOrigin(requestOrigin(req))));
      return send(res, 200, page, { ...securityHeaders(req), ...SUITE_PAGE.headers, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
    }
    if ((req.method === "GET" || req.method === "HEAD") && path !== "/" && path !== "/index.html" && serveStatic(req, res, publicDir, path, path.startsWith("/suite/") ? SUITE_PAGE : undefined)) return;
    if (req.method !== "GET" && req.method !== "HEAD") throw new HttpError(405, "Method not allowed.");
    if (/\.[a-z0-9]{2,5}$/i.test(path)) return send(res, 404, "Not found", securityHeaders(req));
    // Single-page app: every other path renders the app shell.
    // v2.22 shared Deen links (videos, ayahs, hadith) get their own rich preview card (src/sharePreviews.js).
    let shellHtml = seoShell(withPreview(appShell(url, req), path, req), path, siteOrigin(requestOrigin(req)));
    if (isEnvAuth(path)) shellHtml = envAuthPreview(shellHtml, path, config.origin || requestOrigin(req));
    if (isDeenShare(path)) shellHtml = await deenPreview(shellHtml, path, url, config.origin || requestOrigin(req)).catch(() => shellHtml);
    return send(res, 200, shellHtml, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache", ...securityHeaders(req) });
  } catch (error) {
    if (res.headersSent) { console.error("[request after reply]", req.method, path, error?.message); try { res.end(); } catch { /* gone */ } return; }
    const { status, body } = errorAnswer(error, req, path, reqUser);
    return send(res, status, body, securityHeaders(req));
  }
}

/** How a failed request is answered (also used for answers that were handed off, src/handoff.js). */
function errorAnswer(error, req, path, user = null) {
  // v2.49 a part of the app that isn't in the person's plan says so (and offers Plans), instead of "switched off".
  if (error instanceof HttpError && (error.status === 403 || error.status === 404) && user && user.role !== "admin") {
    const lock = planLockHit(user);
    if (lock) {
      const names = lock.plans.map((id) => getPlan(id)?.name || id);
      return { status: 402, body: { error: passSettings().sellPlans ? `${lock.label} is part of ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0] || "a higher plan"}. See Plans to upgrade.` : `${lock.label} comes with a Simrah pass.`, upgrade: true, pass: "auto", feature: lock.feature } };
    }
  }
  if (error instanceof HttpError) return { status: error.status, body: { error: error.message, ...(error.extra?.upgrade ? { upgrade: true } : {}), ...(error.extra?.pass || (error.extra?.upgrade && error.status === 402 && billingOn()) ? { pass: error.extra.pass || "auto" } : {}), ...(error.extra?.schoolTime ? { schoolTime: error.extra.schoolTime } : {}), ...(error.extra?.quota ? { quota: error.extra.quota } : {}), ...(error.extra?.budget ? { budget: true } : {}), ...(error.extra?.maintenance ? { maintenance: true } : {}), ...(error.extra?.wait ? { wait: error.extra.wait } : {}), ...(Number.isInteger(error.extra?.left) ? { left: error.extra.left } : {}), ...(error.extra?.password ? { password: true } : {}) } };
  console.error("[request]", req.method, path, error);
  noteServerError(req.method, path, error);
  alertAdmins("error", { title: "A server error", lines: [`${req.method} ${path} failed: ${String(error?.message || error).slice(0, 300)}`, "The learner was told something went wrong. If it keeps happening, send this email to whoever looks after the app."], href: "/admin/live", key: `err:${path.replace(/[0-9a-f-]{8,}/gi, ":id")}:${String(error?.message).slice(0, 60)}`, every: 6 * 3_600_000 });
  return { status: 500, body: { error: "Something went wrong on our side. Please try again." } };
}

/** Answers Meta at once (it retries slow answers), then handles the messages. */
async function whatsappWebhook(req, res) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 1048576) return send(res, 413, { error: "Too large" });
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks);
  if (!webhookSignatureValid(raw, req.headers["x-hub-signature-256"])) return send(res, 401, { error: "Bad signature" });
  let payload;
  try { payload = JSON.parse(raw.toString("utf8")); } catch { return send(res, 400, { error: "Bad JSON" }); }
  send(res, 200, { ok: true });
  handleWhatsApp(payload).catch((e) => console.error("[whatsapp] webhook", e));
}

/** Reads the exact bytes Paystack sent (the signature covers them), answers 200 at once, then acts on the event. */
async function paystackWebhook(req, res) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 1048576) return send(res, 413, { error: "Too large" });
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks);
  if (!signatureValid(raw, req.headers["x-paystack-signature"])) return send(res, 401, { error: "Bad signature" });
  let event;
  try { event = JSON.parse(raw.toString("utf8")); } catch { return send(res, 400, { error: "Bad JSON" }); }
  // The work is done before answering, so a failure gets a 500 and Paystack sends the event again later.
  try {
    const r = await handleEvent(event);
    console.log("[paystack]", event.event, JSON.stringify(r).slice(0, 200));
    return send(res, 200, { ok: true });
  } catch (e) {
    console.error("[paystack] webhook", event?.event, e);
    return send(res, 500, { error: "Try again" });
  }
}

function prayerFeed(res, token, download = false) {
  const user = db.get("SELECT * FROM users WHERE cal_token=? AND COALESCE(suspended,0)=0", token);
  if (!user) return send(res, 404, "Not found");
  // v1.25.1 ?download: 30 days as a file to import (Samsung, Huawei, Outlook), in place of a calendar that follows the link.
  return send(res, 200, prayerIcs(user, { appName: config.appName, origin: config.origin, days: download ? 30 : 60 }), { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `${download ? "attachment" : "inline"}; filename="prayer-times.ics"`, "Cache-Control": "no-cache" });
}

function calendarFeed(res, token) {
  const user = db.get("SELECT * FROM users WHERE cal_token=? AND COALESCE(suspended,0)=0", token);
  if (!user) return send(res, 404, "Not found");
  const slots = db.all("SELECT * FROM study_slots WHERE user_id=? ORDER BY day, start", user.id);
  const titles = new Map(db.all("SELECT id, title FROM packs WHERE user_id=?", user.id).map((p) => [p.id, p.title]));
  const body = timetableIcs(slots, { tz: zoneOf(user), lead: readNotify(user).lead, appName: config.appName, origin: config.origin, packTitles: titles });
  return send(res, 200, body, { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="study-timetable.ics"', "Cache-Control": "no-cache" });
}

/**
 * An update is unpacked over the old files, so files a release renamed or dropped would otherwise stay on the server
 * (and keep being served). These are the ones from before the app became Simrah.
 */
const RETIRED = ["js/maryam.js", "js/views/adminMaryam.js", "brand/maryam-128.jpg", "brand/maryam-256.jpg", "brand/maryam-512.jpg", "brand/maryam-portrait.jpg", "brand/og-maryam-1200x1200.jpg"];
function removeRetiredFiles() {
  for (const f of RETIRED) {
    try { rmSync(resolve(publicDir, f), { force: true }); } catch { /* read-only folder: they are harmless, just untidy */ }
  }
}

export function start() {
  hookConsole(); // v1.28 the server log in Administration → Developer
  removeRetiredFiles();
  openDatabase();
  noteServerVersion(); // v1.39.1: signal clients left open on the previous release to refresh once.
  try { applyServices(); } catch (e) { console.error("[services]", e.message); } // v1.41 keys and services set in the app
  try { applyEngine(); } catch (e) { console.error("[engine]", e.message); } // v1.21: the AI models an administrator chose
  loadSwitches();
  try { oneChat(); } catch (e) { console.error("[one chat]", e.message); } // v3.6 Chat and Work are one
  try { loadSubjects(); } catch (e) { console.error("[deen subjects]", e.message); } // v1.54 the administrator's own Deen Academy subjects
  const server = createServer({ requestTimeout: 15 * 60_000, headersTimeout: 60_000 }, handle);
  server.listen(config.port, config.host, () => console.log(`[${config.appName}] v${VERSION} listening on http://${config.host}:${config.port}`));
  startWorker();
  startReminderTimer();
  watchCrashes(); announceStart().catch(() => {}); // v2.98
  startAlertTimer(attentionList); startPassTimer(); // v2.97 AI pass reminders
  startStorageCare(); // v3.4 the weekly tidy-up
  startMind(); // v3.4 Simrah learns from new lessons and, if allowed, from questions she couldn't answer
  startDevTimer(); // v1.34 scheduled reports and webhook retries
  return server;
}
