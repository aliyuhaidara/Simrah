// v2.44 Link-preview cards listing every Simrah app with its own icon and colour, read straight from the Apps
// launcher (public/js/views/apps.js), so the card never drifts from the app. Parts of another app (Writer inside
// Docs, Qibla inside My Deen…) and account pages are left out: only the apps themselves. Dev machine only:
//   node tools/make-og-v244.mjs        (needs Playwright)
// writes public/brand/og-simrah-1200x630-v244.jpg and og-simrah-1200x1200-v244.jpg (named in src/settings.js).
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const pub = fileURLToPath(new URL("../public", import.meta.url));
const ui = readFileSync(`${pub}/js/ui.js`, "utf8");
const path = (n, d = 0) => {
  const m = new RegExp(`(?:^  ${n}: |ICONS\\.${n} \\?\\?= )(?:"([^"]+)"|ICONS\\.(\\w+))`, "m").exec(ui);
  return !m ? undefined : m[1] || (d < 3 ? path(m[2], d + 1) : undefined);
};
const svg = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path(n)}"/></svg>`;

// Pages that belong to an app shown already (Library's catalogue, Study records' timetable…), and account pages.
const NOT_APPS = new Set(["history", "knowme", "catalogue", "newpack", "timetable", "progress", "mistakes", "review", "savedq"]);
const RENAME = { deen: "Deen & Qur'an", docs: "Docs & PDF", games: "Brain games", chef: "Chef Simrah" };

/** Every app in the launcher, in its order: { id, name, icon, color }. Exported for the tests. */
export function appsFromCatalog(src = readFileSync(`${pub}/js/views/apps.js`, "utf8")) {
  const cat = src.slice(src.indexOf("const CATALOG"), src.indexOf("const APP_FOR_ENV"));
  const rows = [];
  for (const g of cat.matchAll(/\["([^"]+)", "[^"]+", \[([\s\S]*?)\]\],/g)) {
    if (g[1] === "Account") continue;
    for (const m of g[2].matchAll(/\["(\w+)", "([^"]+)", "[^"]*", "(\w+)", "([^"]+)", (null|"\w+"), "(#\w+)"/g)) rows.push({ id: m[1], name: m[2], icon: m[3], route: m[4], flag: m[5], color: m[6] });
  }
  // v2.45 Simrah Chat lives in the navigation, not in Tools; the card still lists it first.
  if (!rows.some((r) => r.id === "chat")) rows.unshift({ id: "chat", name: "Simrah Chat", icon: "chat", route: "/chat", flag: '"chat"', color: "#0b2a45" });
  return rows.filter((r) => !NOT_APPS.has(r.id) && !rows.some((p) => p !== r && r.route.startsWith(p.route + "/") && p.flag === r.flag))
    .map((r) => ({ id: r.id, name: RENAME[r.id] || r.name, icon: r.icon, color: r.color }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
  const APPS = appsFromCatalog();
  for (const a of APPS) if (!path(a.icon)) throw new Error(`No icon called ${a.icon} (${a.name})`);
  const css = readFileSync(fileURLToPath(new URL("og-card-v243/card.css", import.meta.url)), "utf8") + readFileSync(fileURLToPath(new URL("og-card-v244/apps.css", import.meta.url)), "utf8");
  const page = (kind) => `<!doctype html><meta charset="utf-8"><style>${css.replaceAll("{{PUBLIC}}", `file://${pub}`)}</style>
<div class="card apps ${kind}"><div class="bg"></div><div class="dots"></div>
<div class="side"><div class="arch"><div class="in"><img src="file://${pub}/brand/companion-portrait.jpg"></div></div>
<div class="live"><i></i>Simrah</div><img class="badge" src="file://${pub}/brand/haidar-badge-256.webp" alt=""></div>
<div class="main"><div class="brand">${svg("sparkle")}SIMRAH · ${APPS.length} APPS IN ONE</div>
<h1>Ask. Learn. Create. <span class="g">Done.</span></h1>
<p class="sub">Your tutor, research lab, office and business desk in one light app. <b>Works offline.</b></p>
<div class="grid">${APPS.map((a) => `<div class="f"><span class="ic" style="background:${a.color}">${svg(a.icon)}</span><b>${a.name}</b></div>`).join("")}</div>
<div class="claim">Why install ${APPS.length} apps? One Simrah does it all, on less data.</div>
<div class="foot"><span>${svg("check")}Free to start</span><i></i><span>${svg("check")}No app store needed</span><i></i><span>${svg("check")}Made in Nigeria</span></div></div></div>`;
  const b = await chromium.launch();
  for (const [n, w, h] of [["wide", 1200, 630], ["square", 1200, 1200]]) {
    const out = fileURLToPath(new URL(`og-card-v244/${n}.render.html`, import.meta.url));
    writeFileSync(out, page(n));
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await p.goto(`file://${out}`); await p.waitForTimeout(700);
    const over = await p.evaluate(() => { const m = document.querySelector(".main"); return m.getBoundingClientRect().bottom - innerHeight; });
    if (over > 0) console.warn(`${n}: ${Math.ceil(over)}px too tall`);
    await p.screenshot({ path: `${pub}/brand/og-simrah-${w}x${h}-v244.jpg`, type: "jpeg", quality: 86 });
  }
  await b.close();
  console.log(`${APPS.length} apps: ${APPS.map((a) => a.name).join(", ")}`);
}
