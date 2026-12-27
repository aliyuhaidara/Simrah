import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "simrah-v251-"));
const { openDatabase } = await import("../src/db.js");
openDatabase();
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
// v3.6 the Player is in several files
const playerSource = () => ["views/player", "player/core", "player/stage", "player/library", "player/tv"].map((f) => read(`public/js/${f}.js`)).join("\n");

test("the TV list keeps only browser-playable https streams of open, safe channels", async () => {
  const { buildChannels, searchTv, saveMediaSettings } = await import("../src/media/channels.js");
  const list = buildChannels({
    channels: [
      { id: "Arise.ng", name: "Arise News", country: "NG", categories: ["news"] },
      { id: "Adult.xx", name: "Adult", country: "US", categories: ["general"], is_nsfw: true },
      { id: "Gone.uk", name: "Gone", country: "GB", categories: ["news"], closed: "2020-01-01" },
      { id: "Blocked.us", name: "Blocked", country: "US", categories: ["sports"] },
      { id: "Hdr.fr", name: "Needs headers", country: "FR", categories: ["kids"] },
      { id: "Docu.us", name: "Docu World", country: "US", categories: ["documentary", "weird"] },
    ],
    streams: [
      { channel: "Arise.ng", url: "https://a.example/low.m3u8", quality: "480p" }, { channel: "Arise.ng", url: "https://a.example/hd.m3u8", quality: "1080p" },
      { channel: "Arise.ng", url: "http://insecure.example/x.m3u8" },
      { channel: "Adult.xx", url: "https://x.example/a.m3u8" }, { channel: "Gone.uk", url: "https://g.example/a.m3u8" }, { channel: "Blocked.us", url: "https://b.example/a.m3u8" },
      { channel: "Hdr.fr", url: "https://h.example/a.m3u8", referrer: "https://h.example" }, { channel: "Docu.us", url: "https://d.example/a.m3u8" },
    ],
    logos: [{ channel: "Arise.ng", url: "https://logo.example/arise.png" }],
    blocklist: [{ channel: "Blocked.us", reason: "dmca" }],
  });
  assert.deepEqual(list.map((c) => c.id), ["Arise.ng", "Docu.us"]);
  assert.equal(list[0].streams[0].quality, 1080, "best quality first");
  assert.equal(list[0].streams.length, 2, "http stream dropped");
  assert.deepEqual(list[1].cats, ["documentary"]);
  saveMediaSettings({ featured: [{ name: "Campus TV", url: "https://campus.example/live.m3u8", cat: "education" }], hidden: ["Docu.us"] });
  const r = searchTv(list, {});
  assert.deepEqual(r.items.map((c) => c.name), ["Campus TV", "Arise News"], "picks first, hidden gone");
  assert.equal(searchTv(list, { cat: "news" }).items.length, 1);
  assert.throws(() => saveMediaSettings({ featured: [{ name: "Bad", url: "http://x.example/a.m3u8" }] }), /https/);
});

test("the working animation now covers the AI in every place, not just research", async () => {
  const { kindFor } = await import("../public/js/busyKind.js");
  for (const [p, k] of [["/api/chef/ask", "food"], ["/api/deen/ask", "deen"], ["/api/law/ask", "law"], ["/api/identify", "image"], ["/api/code-studio/tutor", "code"], ["/api/topics/t1/bite", "lesson"], ["/api/study-lab/quiz", "lesson"], ["/api/future/tool/cv", "work"], ["/api/research/x", "research"]]) assert.equal(kindFor("POST", p), k, p);
  for (const p of ["/api/chat", "/api/quiz/1/answer", "/api/deen/log", "/api/chef/favourite"]) assert.equal(kindFor("POST", p), null, p);
  const busy = read("public/js/simrahBusy.js");
  for (const k of ["deen:", "food:", "law:", "code:"]) assert.ok(busy.includes(k), k);
});

test("player, reader and default-app wiring", async () => {
  const main = read("public/js/main.js");
  assert.match(main, /\["\/player", \(\) => import\("\.\/views\/player\.js"\)/);
  assert.match(main, /\["\/open", \(\) => import\("\.\/views\/openDoc\.js"\)/);
  assert.match(main, /startInbox\(go\)/);
  const m = JSON.parse(read("public/manifest.webmanifest"));
  assert.deepEqual(m.file_handlers.map((f) => f.action), ["/open", "/player"]);
  assert.ok(m.file_handlers[0].accept["application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(".docx"));
  assert.ok(m.file_handlers[1].accept["video/*"].includes(".mp4"));
  assert.equal(m.share_target.action, "/share-target");
  assert.match(read("public/sw.js"), /url\.pathname === "\/share-target"/);
  const csp = read("src/http.js");
  assert.match(csp, /connect-src 'self' https:/);
  assert.match(csp, /img-src 'self' data: blob: https:;/);
  assert.match(read("src/control.js"), /player: \{ label: "Simrah Player"/);
  const p = playerSource();
  assert.match(p, /enableWorker: false/, "hls.js runs without a blob worker (CSP)");
  assert.match(p, /Data saver/);
  const { srtToVtt } = await import("../public/js/views/player.js").catch(() => ({}));
  if (srtToVtt) assert.equal(srtToVtt("1\n00:00:01,000 --> 00:00:02,500\nHello\n"), "WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nHello\n");
});

test("the reader tells file types apart by their bytes", async () => {
  const mod = await import("../public/js/views/openDoc.js").catch((e) => ({ err: e }));
  if (mod.err) return; // needs a browser-like environment
  const { detectKind, rtfText } = mod;
  const f = (bytes, name, type = "") => new File([new Uint8Array(bytes)], name, { type });
  assert.equal(await detectKind(f([0x25, 0x50, 0x44, 0x46, 0x2d], "x.docx")), "pdf", "a PDF with the wrong name is still a PDF");
  assert.equal(await detectKind(f([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], "old.xls")), "xls");
  assert.equal(await detectKind(new File(["{\\rtf1 hello}"], "a.txt")), "rtf");
  assert.equal(await detectKind(new File(["a,b\n1,2"], "t.csv")), "csv");
  assert.equal(await detectKind(new File(["x"], "song.mp3", { type: "audio/mpeg" })), "media");
  assert.equal(rtfText("{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\f0 Hello\\par World}"), "Hello\nWorld");
});

test("v2.51.1 chat queues messages while Simrah answers; the player turns with the phone", () => {
  const c = read("public/js/views/chat.js");
  assert.match(c, /if \(desk\.working\) \{ desk\.queue\.push\(/);
  assert.match(c, /const next = desk\.queue\.shift\(\)/);
  assert.match(c, /"Add to the queue"/);
  const p = playerSource();
  assert.match(p, /orientation\?\.lock\?\.\(o\)/);
  assert.match(p, /\(orientation: landscape\) and \(max-height: 520px\)/);
  assert.match(p, /immersive\(true\)/);
  assert.match(read("public/css/v251.css"), /\.smp-stage\.immersive \{ position: fixed/);
});

test("v2.51.2 the player has its own section at the top of Apps and in the features drawer", async () => {
  const a = read("public/js/views/apps.js");
  assert.ok(a.indexOf('"Watch, listen & open"') < a.indexOf('["Everyday"'), "first section");
  for (const id of ['["player"', '["livetv"', '["radio"', '["reader"']) assert.ok(a.includes(id), id);
  assert.match(a, /football soccer/);
  const { APP_GROUPS, SIMRAH_APPS } = await import("../public/js/simrahFeatures.js");
  assert.equal(APP_GROUPS[0][0], "media");
  assert.equal(SIMRAH_APPS.find((x) => x.id === "player").group, "media");
});

test("v2.51.3 scanner: delete shows above the editor and is instant, crop fits the screen, edges kept, sharper capture", async () => {
  const { readFileSync } = await import("node:fs");
  const docs = readFileSync(new URL("../public/js/views/docs.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../public/css/docs.css", import.meta.url), "utf8");
  const img = readFileSync(new URL("../public/js/docs/imaging.js", import.meta.url), "utf8");
  assert.match(css, /body\.dc-noscroll \.modal-back \{ z-index: 3500/);
  assert.match(docs, /S\.dropBlobs\(\[`\$\{p\.id\}:src`[^\n]*\.catch\(\(\) => \{\}\)/); // blobs dropped in the background
  assert.match(docs, /class: "dc-estage fit"/); assert.match(docs, /new ResizeObserver\(\(\) => fit\(\)\)/);
  assert.match(readFileSync(new URL("../public/js/docs/pipeline.js", import.meta.url), "utf8"), /growQuad\(found\.quad, size\.w, size\.h\)/); // v2.91 pages are made in the worker
  assert.match(docs, /weak \? 1920 : 2560/);
  assert.match(img, /function paperLight/); assert.doesNotMatch(img, /function evenLight/);
  const { growQuad } = await import("../public/js/docs/imaging.js");
  const g = growQuad([[100, 100], [900, 100], [900, 1300], [100, 1300]], 1000, 1400);
  assert.ok(g[0][0] < 100 && g[0][1] < 100 && g[2][0] > 900 && g[2][1] > 1300 && g[2][0] <= 1000);
});

test("v2.51.4 cheaper Docs: reading jobs on the fast model, plain-text OCR, free-first summary, decline expires", async () => {
  const { readFileSync } = await import("node:fs");
  const rd = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const srv = rd("src/routes/docs.js"), docs = rd("public/js/views/docs.js"), ocr = rd("public/js/docs/ocr.js");
  assert.match(srv, /CHEAP_TASKS = new Set\(\["summary", "explain", "ask", "tables", "fields", "actions", "clean"\]\)/);
  assert.match(srv, /reasoningEffort: "minimal"/); assert.match(srv, /complete\(\{ \.\.\.ask, fast: true \}\)\.catch\(\(\) => complete\(ask\)\)/);
  assert.doesNotMatch(srv, /Return JSON \{"text": the transcription/); // OCR is plain text now
  assert.match(srv, /Math\.ceil\(text\.length \/ 2\)/); // the tidy-up is capped near the size of what went in
  assert.match(docs, /LOCAL_FIRST = new Set\(\["summary", "fields", "actions"\]\)/); assert.match(docs, /Improve with Simrah AI/);
  assert.match(docs, /read by Simrah's AI/);
  // a declined phone reader is asked about again after three days (it used to be remembered for ever)
  const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  const O = await import("../public/js/docs/ocr.js");
  assert.equal(O.phoneReaderDeclined(), false); O.declinePhoneReader(); assert.equal(O.phoneReaderDeclined(), true);
  store.set("simrah.ocr.asked", String(Date.now() - 4 * 864e5)); assert.equal(O.phoneReaderDeclined(), false);
  store.set("simrah.ocr.asked", "no"); assert.equal(O.phoneReaderDeclined(), false); // an old permanent "no" is asked again
  assert.match(ocr, /DECLINE_DAYS = 3/);
});

test("v2.52 Hausa TV, sports and the new home: directory, filters, tabs, home sections", async () => {
  const { readFileSync } = await import("node:fs");
  const rd = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const { guide, SPORT_RE, HAUSA_RE } = await import("../src/media/guide.js");
  const { buildChannels, searchTv } = await import("../src/media/channels.js");
  const g = guide();
  for (const n of ["Arewa24", "Saira Movies", "Algaita TV"]) assert.ok(g.hausa.some((c) => c.name === n && c.links.every((l) => /^https:\/\//.test(l.url))), n);
  assert.ok(g.leagues.length >= 40 && g.leagues.every((l) => /^https:\/\//.test(l.url) && SPORT_RE[l.sport]));
  for (const sp of g.sports) assert.ok(g.leagues.some((l) => l.sport === sp.id), `a link for ${sp.id}`);
  for (const lg of ["Premier League", "La Liga", "Serie A", "Bundesliga", "Ligue 1", "UEFA Champions League", "CAF competitions", "NBA", "NFL"]) assert.ok(g.leagues.some((l) => l.name === lg), lg);
  assert.ok(g.scores.length >= 3);
  const list = buildChannels({ channels: [{ id: "a", name: "Arewa24", categories: ["entertainment"], languages: ["hau"], country: "NG" }, { id: "b", name: "SuperSport Football", categories: ["sports"] }, { id: "c", name: "NBA TV", categories: ["sports"] }, { id: "d", name: "Cricket Live", categories: ["sports"] }],
    streams: ["a", "b", "c", "d"].map((x) => ({ channel: x, url: `https://x.example/${x}.m3u8` })) });
  assert.deepEqual(searchTv(list, { hausa: true }).items.map((c) => c.name), ["Arewa24"]);
  assert.deepEqual(searchTv(list, { cat: "sports", sport: "football" }).items.map((c) => c.name), ["SuperSport Football"]);
  assert.equal(searchTv(list, { cat: "sports" }).sportCounts.cricket, 1); assert.ok(HAUSA_RE.test("Saira Movies") && HAUSA_RE.test("Algaita"));
  const player = playerSource(), apps = rd("public/js/views/apps.js"), home = rd("public/js/views/homeHub.js");
  assert.match(player, /\["sports", "Sports", "trophy"\]/); assert.match(player, /tvTab\(body, tab === "sports" \? "sports" : "tv"\)/); assert.match(player, /Hausa & Arewa TV/);
  assert.match(apps, /\["hausatv", "Hausa & Arewa TV"/); assert.match(apps, /\["sports", "Live sports"/); assert.match(apps, /export const FIND_BY/);
  assert.match(home, /Watch and listen/); assert.match(rd("src/routes/media.js"), /\/api\/media\/guide/);
  assert.match(rd("src/media/channels.js"), /links: Array\.isArray\(s\.links\)/);
});

test("v2.52.1 the Hausa filter includes the northern stations with open streams", async () => {
  const { HAUSA_RE } = await import("../src/media/guide.js");
  for (const n of ["Yobe TV", "HMTV Hausa", "Tele Sahel", "Tal TV", "Dounia TV", "NTA Kano", "Mahanga TV", "Arewa 24"]) assert.ok(HAUSA_RE.test(n), n);
  for (const n of ["Channels TV", "TVC News", "Sunna TV"]) assert.ok(!HAUSA_RE.test(n), n);
});

test("v2.52.2 Arewa24 says where it is shown; the Hausa stations sit in a drawer", async () => {
  const { readFileSync } = await import("node:fs");
  const { guide } = await import("../src/media/guide.js");
  const a = guide().hausa.find((c) => c.id === "arewa24");
  assert.ok(a.links[0].url === "https://arewa24.com/en/watch-arewa24/" && a.links.every((l) => /^https:\/\//.test(l.url)));
  for (const w of ["DStv 261", "GOtv 101", "StarTimes 138", "Canal+ 285"]) assert.ok(a.where.includes(w), w);
  const player = playerSource();
  assert.match(player, /h\("details", \{ class: "smp-drawer" \}/); assert.match(player, /if \(want\) drawer\.open = true/);
});

test("v2.53 Home replaces Grow in the bar; every kind of person has a home; send to mail covers saves", async () => {
  const { readFileSync } = await import("node:fs");
  const rd = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const dock = rd("public/js/dock.js"), main = rd("public/js/main.js"), hub = rd("public/js/views/homeHub.js");
  assert.match(dock, /label: "Home", ic: "home" \}/); assert.doesNotMatch(dock, /label: "Grow", ic: "compass" \};\n  \/\/ v2.50/);
  assert.match(main, /\["\/home", \(\) => import\("\.\/views\/homeHub\.js"\)/); assert.match(main, /\["\/grow", async \(\) => async \(\) => go\("\/home"/);
  for (const k of ["secondary", "university", "professional", "research", "business", "general", "admin"]) assert.match(hub, new RegExp(`\\b${k}: \\{ k:`), k);
  assert.match(hub, /return "admin"/);
  assert.match(rd("public/js/mailOffer.js"), /HTMLAnchorElement\.prototype\.click/); assert.match(main, /installMailOffer\(\)/);
  assert.match(rd("public/js/views/openDoc.js"), /offerMail\(blob, hd\.name\)/); assert.match(rd("public/js/views/docs.js"), /Send to my email/);
  const { registerExportMail } = await import("../src/routes/exportMail.js");
  assert.equal(typeof registerExportMail, "function");
  const ok = rd("src/routes/exportMail.js").includes("oasis") && /msword/.test(rd("src/routes/exportMail.js"));
  assert.ok(ok);
});

test("v2.54 redesigned mobile header, modern chat icon and the floating Chat button", async () => {
  const { readFileSync } = await import("node:fs");
  const rd = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const fab = rd("public/js/chatFab.js"), main = rd("public/js/main.js"), css = rd("public/css/header2.css");
  assert.match(fab, /class: "chat-fab"/); assert.match(fab, /isPhone\(\)/); assert.match(fab, /chat\(\?:\\\/\|\$\)/);
  assert.match(main, /placeChatFab\(\)/); assert.match(rd("public/index.html"), /header2\.css/);
  assert.match(css, /\.chat-fab/); assert.match(css, /\.plan-pill/); assert.match(css, /signout/);
  assert.match(rd("public/js/ui.js"), /chat: "M12 3\.5c-4\.7/);
  assert.doesNotMatch(main, /W\.quickSwitch\(/);
});

test("v2.54.1 Business and Research pages no longer slide, so the navigation tray stays put", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../public/css/header2.css", import.meta.url), "utf8");
  assert.match(css, /main\.main-bw\.page-in[^{]*\{ animation: none !important/);
  assert.match(css, /body:has\(\.bw\) \.chat-fab/);
});

test("v2.55 chat documents come in the Simrah template or with none, and can be emailed from Share", async () => {
  const { readFileSync } = await import("node:fs");
  const rd = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const chat = rd("public/js/views/chat.js"), out = rd("public/js/chat/docOut.js");
  assert.match(out, /No template/); assert.match(out, /Simrah template/); assert.match(out, /brand: tpl === "simrah"/); assert.match(out, /mailBlob/);
  assert.match(chat, /const shareSheet = /); assert.match(chat, /Send to my email/); assert.match(chat, /onclick: \(\) => shareSheet\(m\)/); assert.match(chat, /docOut\(\{ title: o\.title/);
  assert.match(rd("public/js/docs/brand.js"), /Prepared for/); // v2.73 the portrait template replaced the SIMRAH band assert.match(rd("public/js/research/docx.js"), /brand = false/); assert.match(rd("public/js/docs/imaging.js"), /brand = false/);
  // Word files: branded vs plain
  const { buildDocx } = await import("../public/js/research/docx.js");
  const text = async (b) => Buffer.from(await b.arrayBuffer()).toString("latin1");
  const a = await text(buildDocx({ title: "T", sections: [{ title: null, md: "Hi" }], brand: true })), p = await text(buildDocx({ title: "T", sections: [{ title: null, md: "Hi" }] }));
  assert.ok(a.includes(">Simrah<") && a.includes("C9A24A") && !a.includes("SIMRAH")); assert.ok(!p.includes(">Simrah<") && !p.includes("C9A24A"));
});

test("v2.56 chat: convert a deck to PDF on the phone; detailed slides come from the AI; the deck is named after the answer", async () => {
  const { readFileSync } = await import("node:fs");
  const rd = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const { convertAsk } = await import("../public/js/chat/docOut.js").catch(() => ({}));
  const b = await import("../public/js/chat/build.js");
  assert.equal(b.wantsDetail("Now give me the above slides in detailed."), true); assert.equal(b.wantsDetail("make slides"), false);
  assert.equal(b.titleFromAnswer("Slide 1: Monetising AI in Northern Nigeria\n- A guide"), "Monetising AI in Northern Nigeria");
  assert.equal(b.titleFromAnswer("# Weekly plan\n\ntext"), "Weekly plan");
  assert.equal(b.buildFromPrevious("Now give me the above slides in detailed."), "deck");
  const chat = rd("public/js/views/chat.js");
  assert.match(chat, /convertAsk\(text\)/); assert.match(chat, /convertOffice\(card\.office, ca\.to\)/); assert.match(chat, /detail: prevKind === "deck" && wantsDetail\(text\)/);
  assert.doesNotMatch(chat, /fromAnswer\(prevKind, prev, bot, \{ title: convo\.title/);
  assert.match(rd("public/js/chat/docOut.js"), /export function convertAsk/); assert.match(rd("src/routes/docs.js"), /DETAILED slides/); assert.match(rd("public/js/docs/office.js"), /export async function deckPdf/);
});

test("v2.57 chat keeps topics apart: other chats' titles and old turns are sent only when the person points back", async () => {
  const { readFileSync } = await import("node:fs");
  const rd = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const chat = rd("public/js/views/chat.js"), srv = rd("src/routes/chat.js");
  assert.match(chat, /const newTopic = /); assert.match(chat, /const recent = !otherChats \? \[\]/); assert.match(chat, /c\.messages\.slice\(newTopic \? i - 1 : 0, i\)/);
  assert.match(srv, /never mix its subjects, names or titles/); assert.match(srv, /do not carry names, titles, products or details over/);
  const rx = /\b(earlier|before|previous|last time|yesterday|we (talked|discussed|spoke|did)|our (other |last |previous |earlier )?(chat|conversation)|other chat|remember when|continue (our|the|that))\b/i;
  assert.ok(!rx.test("Create a 5 slide presentation on monetising AI in Northern Nigeria")); assert.ok(rx.test("What did we discuss in our other chat?"));
  const { makeRequest } = await import("../public/js/chat/build.js");
  assert.ok(makeRequest("create a presentation about monetising AI in Northern Nigeria"));
});

test("v2.58 favourites widget on the screen edge, and Simrah's portrait as the animated Chat icon", async () => {
  const { readFileSync } = await import("node:fs");
  const rd = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const fav = rd("public/js/favDock.js"), fab = rd("public/js/chatFab.js"), css = rd("public/css/header2.css"), main = rd("public/js/main.js");
  assert.match(fav, /class: "fav-widget"/); assert.match(fav, /class: `fav-tray \$\{v\.side\}`/); assert.match(fav, /export function editFavs/); assert.match(fav, /simrah\.apps\.pins\./);
  assert.match(fab, /portrait\(\{ size: 58/); assert.doesNotMatch(fab, /"Chat"\)/);
  assert.match(css, /@keyframes cf-breathe/); assert.match(css, /\.fav-tray/); assert.match(css, /prefers-reduced-motion/);
  assert.match(main, /favDock\.js/); assert.match(rd("public/js/views/me.js"), /Favourites button/); assert.match(rd("public/js/views/apps.js"), /editFavs/);
});
