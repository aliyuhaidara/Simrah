// v3.0 Insight Studio and Audit House inside Simrah. v3.4 Office Desk too, with the meeting room.
//
// The applications are written and kept by Haidar IT Solutions as ordinary pages (the "apps" folder of the site). This
// copies the pages they need into public/suite/, so Simrah serves them itself and they work offline:
//   - scripts and styles that both Insight pages carry inline are moved into shared files (which Simrah Work also loads);
//   - web fonts come from the phone, never from another website;
//   - the PDF and scan readers are the ones Simrah already ships in public/vendor (about 10 MB not sent twice);
//   - simrah.js and simrah.css (written by hand, never replaced here) join each page to Simrah.
//
//   node tools/suites/build.mjs <folder of the site that holds apps/ and assets/>
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const site = resolve(process.argv[2] || "");
if (!process.argv[2] || !existsSync(join(site, "apps", "audit.html"))) { console.error("Give the folder that holds apps/audit.html and assets/."); process.exit(1); }
const out = join(root, "public", "suite", "apps"), pics = join(root, "public", "suite", "assets");
mkdirSync(out, { recursive: true }); mkdirSync(pics, { recursive: true });
const OURS = new Set(["simrah.js", "simrah.css"]);
for (const f of readdirSync(out)) if (!OURS.has(f)) rmSync(join(out, f));

const PAGES = ["insight-studio", "audit", "audit-insight", "practice", "auditor", "evidence", "ledgercore", "control-center", "cashahead", "datalab", "taxaudit", "oversight", "file-connect", "fileguard", "connect", "guide",
  "office-desk", "tasks", "documents", "letters", "office", "people", "paycheck", "talk", "meet"]; // v3.4
const OURS_TOO = new Set(["studio", "compress"]); // Office Desk's menu sends these to Simrah Docs (simrah.js)
const PICTURES = ["haidar-badge-256.webp", "haidar-logo-wide.webp", "haidar-logo.png", "favicon.png"];
const read = (f) => readFileSync(join(site, "apps", f), "utf8");
const files = new Map(); // name -> text
const mark = (s) => createHash("sha256").update(s).digest("hex").slice(0, 8);

/** Parts that a page asks for only when it makes a PDF: letters with Nigerian names need these typefaces. */
const LATE = ["fontkit.min.js", "type-sans.js", "type-serif.js"];
const OFFICE = PAGES.slice(PAGES.indexOf("office-desk"));

/** Changes every file needs, whichever page it came from. */
function fit(name, s) {
  if (name === "haidar-pdf.js") {
    s = swap(name, s, /try \{ const m = await import\(here \+ 'pdf\.min\.js'\);[\s\S]*?\}\n(?=  \}\)\(\);)/, `const m = await import('/vendor/business/pdfjs.mjs'); m.GlobalWorkerOptions.workerSrc = '/vendor/business/pdf.worker.mjs'; return m;\n`);
    s = swap(name, s, /await Promise\.all\(\[self\.Tesseract \|\| js\('ocr\.min\.js'\), self\.HPDF_ENG \|\| js\('ocr\.eng\.js'\)\]\); const data = [^;]+;/, `self.Tesseract || await js('/vendor/tesseract/tesseract.min.js');`);
    s = swap(name, s, "s.src = here + f;", "s.src = f;");
    s = swap(name, s, /self\.Tesseract\.createWorker\(\[\{ code: 'eng', data \}\], 1, \{[^}]*?errorHandler: e => halt\(e\) \}\)\]\); self\.HPDF_ENG = null;/, `self.Tesseract.createWorker('eng', 1, { workerPath: '/vendor/tesseract/worker.min.js', corePath: '/vendor/tesseract/core', langPath: '/vendor/tesseract/lang', gzip: true, workerBlobURL: false, cacheMethod: 'none', errorHandler: e => halt(e) })]);`);
  }
  if (name === "catalogue.js") s = trimCatalogue(s);
  if (name === "documents.js") {
    s = swap(name, s, /const m = await import\('\.\/pdf\.min\.js'\); m\.GlobalWorkerOptions\.workerSrc = new URL\('pdf\.worker\.min\.js', location\.href\)\.href;/, "const m = await import('/vendor/business/pdfjs.mjs'); m.GlobalWorkerOptions.workerSrc = '/vendor/business/pdf.worker.mjs';");
    s = swap(name, s, /const lib = \(\) => PL \|\|= new Promise\(.*?\}\);/, "const lib = () => PL ||= import('/vendor/business/pdf-lib.js').then(m => window.PDFLib = m, () => { PL = 0; throw Error('The PDF writer could not load. Check your connection.'); });"); // Simrah carries it as a module
  }
  if (name === "papers.js") s = swap(name, s, "J = await import('./pdf.min.js'); J.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.js', location.href).href;", "J = await import('/vendor/business/pdfjs.mjs'); J.GlobalWorkerOptions.workerSrc = '/vendor/business/pdf.worker.mjs';");
  if (name === "papers.js") s = swap(name, s, "js('pdf-lib.min.js?v=1.17.1', () => window.PDFLib)", "import('/vendor/business/pdf-lib.js').then(m => window.PDFLib = m)");
  if (name === "letters.js") s = swap(name, s, "'../assets/studio/js/docs/officeio.js'", "'/js/docs/officeio.js'"); // Simrah Docs reads and writes Word files the same way
  if (name === "line.js") {
    s = swap(name, s, "'../gateway/billing/meet.php?do='", "'/api/suite/meet?do='");
    s = swap(name, s, "Nobody else has opened Office Desk yet. You can still invite people by email below.", "Nobody else is in your office yet. Press the two people at the top of the page for the code they join with.");
  }
  if (name === "office-store.js") { s = swap(name, s, "Ask Haidar IT Solutions to switch it on.", "Ask an administrator to switch it on."); s = swap(name, s, "Haidar server", "Simrah server"); }
  return s;
}
function swap(name, s, from, to) {
  const next = s.replace(from, () => to);
  if (next === s) throw new Error(`${name}: the text to change was not found (${String(from).slice(0, 70)})`);
  return next;
}
/** The menu, guide and access rules for these applications only. */
function trimCatalogue(s) {
  const i = s.indexOf("/* Which application"); if (i < 0) throw new Error("catalogue.js has changed shape");
  const box = { window: {} }; vm.runInNewContext(s.slice(0, i), box);
  const C = box.window.HCAT, keep = new Set(["audit", "insight", "office"]);
  C.apps = C.apps.filter((a) => keep.has(a.id));
  for (const k of ["keys", "only"]) for (const p of Object.keys(C[k])) if (!PAGES.includes(p) && !OURS_TOO.has(p)) delete C[k][p];
  for (const a of Object.keys(C.demo)) if (!keep.has(a)) delete C.demo[a];
  return `/* Menus, page names, guides and access. Made from build/catalogue.txt; only the applications inside Simrah are kept. */\nwindow.HCAT=${JSON.stringify(C)};\n${s.slice(i)}`;
}

/* ---------- the Insight pages carry their code inline: give the shared parts one home ---------- */
const NAMES = [["window.INSIGHT_LOGO=", "insight-logo.js"], ["Insight Studio engine", "insight-engine.js"], ["statistical models and audit tests", "insight-models.js"], ["window.GUIDE = ", "insight-guide.js"], ["live connections", "insight-connect.js"], ["figures as solid shapes", "insight-solid.js"], ["the statistics and audit test pages", "insight-stats.js"], ["say what you need in your own words", "insight-tell.js"], ["presentation designs", "insight-show.js"], ["The same data tool inside Audit House", "insight-house.js"], ["Insight Studio screens", "insight-ui.js"]];
function split(page, html) {
  let css = 0;
  html = html.replace(/<style>([\s\S]*?)<\/style>/g, (m, body) => { if (body.length < 4000) return m; if (css++) throw new Error(`${page}: more than one long style`); const f = "insight.css"; share(f, body); return `<link rel="stylesheet" href="${f}">`; });
  html = html.replace(/<script>([\s\S]*?)<\/script>/g, (m, body) => {
    if (body.length < 4000) return m;
    const f = NAMES.find(([start]) => body.slice(0, 300).includes(start))?.[1];
    if (!f) throw new Error(`${page}: a script has no name yet (${body.trim().slice(0, 90)})`);
    share(f, body);
    return `<script src="${f}"></script>`;
  });
  return html;
}
function share(f, body) { if (files.has(f) && files.get(f) !== body) throw new Error(`${f} is not the same in both pages`); files.set(f, body); }

/** v3.3 the moving badge and scenes are Simrah's own copies (public/brand), light or dark as the page needs. simrah.js tells scenes.js the same. */
const DRAWN = "?v=330";
function badge(s) {
  return s.replace(/\.\.\/assets\/live\/haidar(-dark)?\.svg\?v=[\w.]+/g, (m, dark) => `/brand/live/haidar${dark || ""}.svg?v=360`)
    .replace(/\.\.\/assets\/live\/scenes\/([a-z]+)\.svg\?v=[\w.]+/g, (m, n) => `/brand/scenes/${n}.svg${DRAWN}`);
}

/* ---------- pages ---------- */
const HEAD_OUT = [/<link rel="canonical"[^>]*>\s*/g, /<link rel="(?:icon|preconnect|manifest|apple-touch-icon)"[^>]*>\s*/g, /<link[^>]*fonts\.googleapis\.com[^>]*>\s*/g, /<meta (?:property|name)="(?:og|twitter):[^>]*>\s*/g];
const pages = {};
for (const p of PAGES) {
  let h = read(`${p}.html`);
  for (const re of HEAD_OUT) h = h.replace(re, "");
  h = h.replace(/<script src="getapp\.js[^>]*><\/script>|<link[^>]*getapp\.css[^>]*>/g, ""); // Simrah is the application that is saved, so its parts have no button of their own
  h = h.replace(/<script src="(?:fine|bar)\.js[^>]*><\/script>|<link[^>]*"fine\.css[^>]*>/g, ""); // Simrah has a search bar and notices of her own
  if (p === "file-connect") h = swap(p, h, "$('sv').hidden=self!==top;", ""); // always in a frame here, and saving works in it
  if (p === "connect") {
    h = swap(p, h, '<a href="../developers.html">Read the full API guide</a>, with examples in Python, Node.js and PHP.', "Give this page to whoever looks after your partner’s system.");
    h = swap(p, h, 'GATEWAY = "https://haidar.com.ng/gateway/"', 'GATEWAY = "${location.origin}/api/suite/partner"');
    h = swap(p, h, "Match your GL codes to the CBN template in Bank Shield, download the filled file, and submit it yourself.','regos.html#map'", "Fill the CBN template from the figures in your books, check it here, and submit it yourself.',''");
    h = swap(p, h, "Money laundering watch drafts the report, and you file it yourself on the NFIU’s portal. We do not make its XML file yet.','aml.html'", "Red flags lists the transactions to look at, and you file the report yourself on the NFIU’s portal. We do not make its XML file yet.','control-center.html#red-flags'");
    h = swap(p, h, "the way NDIC has told you to.','regos.html#map'", "the way NDIC has told you to.',''");
    h = swap(p, h, "'revenue.html#compute'", "'taxaudit.html#case'");
    h = swap(p, h, "Tax offices can load bank files here and match them in Revenue Desk.','revenueos.html'", "Tax offices can load bank files here and match them in Reconcile.','control-center.html#reconcile'");
    h = swap(p, h, "Haidar IT Solutions switches this on for your workspace, through OpenRouter. Your question and the figures needed to answer it are sent there.','../workspace.html'", "Simrah answers from the open work. Your question and the figures needed to answer it are sent to the AI that Simrah uses.',''");
  }
  if (/insight/.test(p)) h = split(p, h);
  if (p === "insight-studio" || p === "audit-insight") files.set("craft-insight.css", readFileSync(join(site, "craft.css"), "utf8"));
  h = h.replace(/\.\.\/craft\.css/g, "craft-insight.css");
  for (const [, f] of h.matchAll(/(?:src|href)="([\w.-]+\.(?:js|css))(?:\?v=[\w.]+)?"/g)) if (!files.has(f)) files.set(f, read(f));
  pages[p] = badge(h);
}
// v3.4 the meeting room is a page of its own: a guest opens it with a link and no account
for (const f of LATE) files.set(f, read(f));
files.set("room.js", read("room.js")); files.set("room.css", read("room.css"));
files.set("shell.js", files.get("shell.js").replace(/\n *if \('serviceWorker' in navigator[^\n]*navigator\.serviceWorker\.register\([^\n]*/, "")); // Simrah starts her own page keeper, with the version in its address
if (/serviceWorker/.test(files.get("shell.js"))) throw new Error("shell.js still starts a page keeper");
for (const [f, s] of files) files.set(f, badge(fit(f, s)));
const version = mark([...files].map(([f, s]) => f + s).join("") + Object.values(pages).join("") + ["simrah.js", "simrah.css", "insight-howto.js"].map((f) => (existsSync(join(out, f)) ? readFileSync(join(out, f), "utf8") : "")).join(""));
for (const [f, s] of files) writeFileSync(join(out, f), s);
for (const p of PAGES) {
  let h = pages[p].replace(/((?:src|href)=")([\w.-]+\.(?:js|css))(?:\?v=[\w.]+)?"/g, `$1$2?v=${version}"`);
  // simrah.js comes before every other script; simrah.css after every other style
  const at = h.search(/<script|<link rel="stylesheet"|<style/);
  h = `${h.slice(0, at)}<script src="simrah.js?v=${version}"></script>\n${h.slice(at)}`;
  // Simrah's longer guide and its PDF, straight after the guide pages (public/suite/apps/insight-howto.js)
  h = h.replace(/(<script src="insight-guide\.js[^"]*"><\/script>)/, `$1\n<script src="insight-howto.js?v=${version}"></script>`);
  h = h.replace(/<\/head>|(?=<body)/, `<link rel="stylesheet" href="simrah.css?v=${version}">\n$&`);
  writeFileSync(join(out, `${p}.html`), h);
}
{
  let h = readFileSync(join(site, "meeting.html"), "utf8");
  for (const re of HEAD_OUT) h = h.replace(re, "");
  h = swap("meeting.html", h, "<title>Meeting | Haidar IT Solutions</title>", "<title>Meeting | __APP__</title>");
  h = swap("meeting.html", h, '<link rel="stylesheet" href="apps/room.css?v=20.5">', `<meta property="og:type" content="website"><meta property="og:site_name" content="__APP__"><meta property="og:title" content="You are invited to a meeting"><meta property="og:description" content="Open the link to join by video or audio. There is nothing to install."><meta property="og:image" content="__ORIGIN__/brand/og-meeting-1200x630-v340.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">\n<link rel="icon" type="image/png" href="/icons/icon-192.png">\n<link rel="stylesheet" href="/css/portal-fonts.css?v=3.0.0">\n<link rel="stylesheet" href="/suite/apps/room.css?v=${version}">`);
  h = swap("meeting.html", h, 'src="apps/room.js?v=20.5"', `src="/suite/apps/room.js?v=${version}"`);
  h = swap("meeting.html", h, "'gateway/billing/meet.php?do='", "'/api/suite/meet?do='");
  h = swap("meeting.html", h, "'apps/meet.html#today'", "'/office/meet#today'");
  h = swap("meeting.html", h, "'apps/meet.html?minutes='", "'/office/meet?minutes='");
  writeFileSync(join(root, "public", "suite", "meeting.html"), h);
}
for (const f of PICTURES) copyFileSync(join(site, "assets", f), join(pics, f));
for (const f of ["haidar-badge-256.webp", "haidar-badge-256.png"]) copyFileSync(join(root, "public", "brand", f), join(pics, f)); // v3.1 the new badge, for a page or a report that asks for the picture
// what a phone saves so that both applications open with no connection
const all = readdirSync(out).sort();
const list = { version, insight: [], audit: [], office: [] };
const needs = (p) => [`/suite/apps/${p}.html`, ...[...readFileSync(join(out, `${p}.html`), "utf8").matchAll(/(?:src|href)="([\w.-]+\.(?:js|css)\?v=\w+)"/g)].map((m) => `/suite/apps/${m[1]}`)];
list.insight = [...new Set([...needs("insight-studio"), `/suite/apps/haidar-pdf.js?v=${version}`])]; // the reader of PDF tables and photos is asked for only when it is needed
list.insight.push("/suite/apps/insight-studio-guide.pdf");
list.audit = [...new Set(PAGES.filter((p) => p !== "insight-studio" && !OFFICE.includes(p)).flatMap(needs))];
list.office = [...new Set([...OFFICE, "oversight", "file-connect", "fileguard", "guide"].flatMap(needs)), ...LATE.map((f) => `/suite/apps/${f}`)];
for (const k of ["insight", "audit", "office"]) list[k].push(...PICTURES.map((f) => `/suite/assets/${f}`));
writeFileSync(join(root, "public", "suite", "files.json"), JSON.stringify(list));
// the engines themselves, as modules for Simrah Work (public/js/work/core.js): saved with the app, so they run with no connection
const eng = join(root, "public", "js", "work", "engine"); mkdirSync(eng, { recursive: true });
const NOTE = "// Written by tools/suites/build.mjs from the applications in public/suite. Change it there, not here.\n";
for (const [from, to, name] of [["insight-engine.js", "insight-engine.js"], ["insight-models.js", "insight-models.js"], ["lists-b.js", "recon.js", "RX"], ["haidar-pdf.js", "statement.js", "HPDF"]]) writeFileSync(join(eng, to), NOTE + files.get(from) + (name ? `\nexport default ${name};\n` : "\n"));
console.log(`${PAGES.length} pages, ${all.length} files, version ${version}`);
