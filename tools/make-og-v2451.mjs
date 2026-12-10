// v2.45.1 Link-preview cards. Simrah's portrait sits in a circular frame with her name beside it on every card.
//   node tools/make-og-v2451.mjs        (needs Playwright; dev machine only)
// Writes:
//   brand/og-simrah-best-1200x630-v2452.jpg, og-simrah-best-1200x1200-v2452.jpg   the best apps and features (new card)
//   brand/og-simrah-1200x630-v2452.jpg, og-simrah-1200x1200-v2452.jpg  every app (the launcher's list)
// and redraws the older card files still linked from elsewhere (og-simrah-1200x630.jpg, og-card-*, og-simrah-chat-*,
// og.jpg) as the best-apps card, so no preview anywhere shows the old cropped portrait.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { appsFromCatalog } from "./make-og-v244.mjs";
const require = createRequire(import.meta.url);
const pub = fileURLToPath(new URL("../public", import.meta.url));
const ui = readFileSync(`${pub}/js/ui.js`, "utf8");
const path = (n, d = 0) => {
  const m = new RegExp(`(?:^  ${n}: |ICONS\\.${n} \\?\\?= )(?:"([^"]+)"|ICONS\\.(\\w+))`, "m").exec(ui);
  return !m ? undefined : m[1] || (d < 3 ? path(m[2], d + 1) : undefined);
};
const svg = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path(n) || path("sparkle")}"/></svg>`;

/** The best of Simrah: what people install her for. [name, what it does, icon, colour] */
export const BEST = [
  ["Simrah Chat", "Ask anything, English or Hausa", "chat", "#1f6fb2"],
  ["Courses & exams", "Notes to lessons, WAEC to ICAN", "cap", "#7c3aed"],
  ["Quick Solve", "Snap a question, get the working", "scan", "#be123c"],
  ["Simrah Gizmo", "Flashcards, quizzes, live games", "bolt", "#9333ea"],
  ["Docs & PDF", "Scan, sign, Word, Excel", "paper", "#0891b2"],
  ["CV Studio", "CVs, cover letters, interviews", "file", "#0f766e"],
  ["Promotion exams", "Civil service and job tests", "trend", "#0e7490"],
  ["Medical Desk", "Symptoms, medicines, labs", "heart", "#e11d48"],
  ["Simrah Law", "Your rights and legal letters", "scale", "#334155"],
  ["Deen & Qur'an", "Prayer, Qur'an, Deen Academy", "crescent", "#0b6b4f"],
  ["Research", "Theses, papers, Discover, Lab", "book", "#1e3a8a"],
  ["Business", "Invoices, stock, sales, brand", "briefcase", "#b45309"],
];

const CSS = `
*{box-sizing:border-box;margin:0}
body{width:var(--w);height:var(--h);overflow:hidden;font-family:Inter,"Segoe UI",system-ui,sans-serif;color:#fff}
.card{position:relative;width:100%;height:100%;padding:var(--pad);display:flex;flex-direction:column;gap:var(--gap);
  background:radial-gradient(900px 520px at 88% -10%,#1f6fb255,transparent 60%),radial-gradient(700px 500px at -10% 110%,#7c3aed40,transparent 60%),linear-gradient(150deg,#07142b,#0b2a45 55%,#0a1f3a)}
.card:before{content:"";position:absolute;inset:0;background-image:radial-gradient(#ffffff14 1px,transparent 1px);background-size:22px 22px;mask:linear-gradient(180deg,#000,transparent 70%)}
.top{position:relative;display:flex;align-items:center;gap:var(--idgap)}
.face{flex:none;width:var(--face);height:var(--face);border-radius:50%;padding:calc(var(--face)*.035);background:conic-gradient(from 200deg,#c9a227,#f5d76e,#c9a227,#8a6d12,#c9a227);box-shadow:0 14px 40px #0008}
.face img{display:block;width:100%;height:100%;border-radius:50%;object-fit:cover;border:calc(var(--face)*.025) solid #0b2a45}
.who{display:flex;flex-direction:column;min-width:0}
.who small{font-size:var(--s1);font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#7fe3de}
.who b{font-size:var(--name);font-weight:900;letter-spacing:-.03em;line-height:1}
.who span{font-size:var(--s2);color:#c7d5ee;margin-top:4px}
.badge{margin-left:auto;width:var(--badge);filter:drop-shadow(0 8px 18px #0007)}
h1{position:relative;font-size:var(--h1);line-height:1.02;letter-spacing:-.035em;font-weight:900}
h1 em{font-style:normal;background:linear-gradient(90deg,#f5d76e,#ffb347);-webkit-background-clip:text;color:transparent}
.grid{position:relative;display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:var(--tg)}
.t{display:flex;align-items:center;gap:var(--ig);padding:var(--tp);border-radius:var(--tr);background:#ffffff0f;border:1px solid #ffffff1c;min-width:0}
.t i{flex:none;display:grid;place-items:center;width:var(--ic);height:var(--ic);border-radius:calc(var(--ic)*.3);box-shadow:inset 0 0 0 1px #ffffff33}
.t i svg{width:calc(var(--ic)*.55);height:calc(var(--ic)*.55);color:#fff}
.t div{display:flex;flex-direction:column;min-width:0}
.t b{font-size:var(--tb);font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.t small{font-size:var(--ts);color:#b9c6e0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.foot{position:relative;margin-top:auto;display:flex;align-items:center;gap:18px;font-size:var(--s2);font-weight:700;color:#d9e4f7}
.foot span{display:flex;align-items:center;gap:7px}.foot svg{width:1.1em;height:1.1em;color:#7fe3de}
.foot .cta{margin-left:auto;padding:8px 16px;border-radius:999px;background:linear-gradient(90deg,#f5d76e,#ffb347);color:#1b1300}
.apps .t{padding:var(--tp) calc(var(--tp)*.8)}
`;
const SIZES = {
  wide: "--w:1200px;--h:630px;--pad:34px 42px 30px;--gap:16px;--face:108px;--idgap:20px;--name:54px;--s1:14px;--s2:17px;--badge:96px;--h1:46px;--cols:3;--tg:10px;--tp:10px 14px;--tr:16px;--ic:42px;--ig:12px;--tb:18.5px;--ts:14px",
  square: "--w:1200px;--h:1200px;--pad:60px 60px 54px;--gap:34px;--face:190px;--idgap:30px;--name:92px;--s1:22px;--s2:24px;--badge:150px;--h1:70px;--cols:2;--tg:14px;--tp:14px 18px;--tr:22px;--ic:60px;--ig:18px;--tb:28px;--ts:20px",
  appsWide: "--w:1200px;--h:630px;--pad:28px 38px 26px;--gap:14px;--face:96px;--idgap:18px;--name:46px;--s1:13px;--s2:16px;--badge:84px;--h1:36px;--cols:7;--tg:8px;--tp:9px 8px;--tr:11px;--ic:30px;--ig:7px;--tb:13.4px;--ts:0px",
  appsSquare: "--w:1200px;--h:1200px;--pad:54px 54px 48px;--gap:28px;--face:170px;--idgap:28px;--name:84px;--s1:21px;--s2:23px;--badge:140px;--h1:66px;--cols:4;--tg:10px;--tp:11px 12px;--tr:14px;--ic:44px;--ig:12px;--tb:21px;--ts:0px",
};
const check = svg("check");
const top = (sub) => `<div class="top"><div class="face"><img src="file://${pub}/brand/companion-512.jpg"></div>
<div class="who"><b>Simrah</b><span>${sub}</span></div><img class="badge" src="file://${pub}/brand/haidar-badge-256.webp" alt=""></div>`;
const foot = (cta) => `<div class="foot"><span>${check}Free to start</span><span>${check}Works offline</span><span>${check}Made in Nigeria</span><span class="cta">${cta}</span></div>`;
const page = (vars, body, cls = "") => `<!doctype html><meta charset="utf-8"><style>:root{${vars}}${CSS}</style><div class="card ${cls}">${body}</div>`;

export const bestPage = (kind) => page(SIZES[kind], `${top("Your AI tutor and assistant")}
<h1>The best of Simrah, <em>in one app.</em></h1>
<div class="grid">${BEST.map(([n, s, ic, c]) => `<div class="t"><i style="background:${c}">${svg(ic)}</i><div><b>${n}</b><small>${s}</small></div></div>`).join("")}</div>
${foot("Open Simrah")}`);
export const appsPage = (kind, apps) => page(SIZES[kind === "wide" ? "appsWide" : "appsSquare"], `${top(`${apps.length} apps in one, on less data`)}
<h1>Ask. Learn. Create. <em>Done.</em></h1>
<div class="grid">${apps.map((a) => `<div class="t"><i style="background:${a.color}">${svg(a.icon)}</i><div><b>${a.name}</b></div></div>`).join("")}</div>
${foot("Why install " + apps.length + " apps?")}`, "apps");

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
  const apps = appsFromCatalog().filter((a) => a.id !== "admin");
  const b = await chromium.launch();
  const shot = async (html, w, h, out) => {
    const tmp = fileURLToPath(new URL(`og-card-v2451.render.html`, import.meta.url));
    writeFileSync(tmp, html);
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await p.goto(`file://${tmp}`); await p.waitForTimeout(500);
    const over = await p.evaluate(() => document.querySelector(".foot").getBoundingClientRect().bottom - innerHeight);
    if (over > 0) console.warn(`${out}: ${Math.ceil(over)}px too tall`);
    await p.screenshot({ path: `${pub}/brand/${out}`, type: "jpeg", quality: 88 });
    await p.close();
    console.log("wrote", out);
  };
  await shot(bestPage("wide"), 1200, 630, "og-simrah-best-1200x630-v2452.jpg");
  await shot(bestPage("square"), 1200, 1200, "og-simrah-best-1200x1200-v2452.jpg");
  await shot(appsPage("wide", apps), 1200, 630, "og-simrah-1200x630-v2452.jpg");
  await shot(appsPage("square", apps), 1200, 1200, "og-simrah-1200x1200-v2452.jpg");
  await b.close();
  // Older file names still linked from shares made before (and from a few pages): the same new picture.
  const wide = `${pub}/brand/og-simrah-best-1200x630-v2452.jpg`, sq = `${pub}/brand/og-simrah-best-1200x1200-v2452.jpg`;
  for (const f of ["og-simrah-1200x630.jpg", "og-card-1200x630.jpg", "og-simrah-chat-1200x630.jpg", "og-simrah-1200x630-v244.jpg"]) copyFileSync(wide, `${pub}/brand/${f}`);
  for (const f of ["og.jpg", "og-card-1200x1200.jpg", "og-simrah-chat-1200x1200.jpg", "og-simrah-1200x1200-v244.jpg"]) copyFileSync(sq, `${pub}/brand/${f}`);
}
