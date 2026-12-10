// Renders the link-preview cards (WhatsApp, Facebook, LinkedIn, X, Slack, Teams) for "Simrah: Learn. Earn. Live.":
//   public/brand/og-card-1200x630.jpg   wide (1.91:1), the size every platform documents for a large preview
//   public/brand/og-card-1200x1200.jpg  square, the alternative an administrator can switch to
// WhatsApp sometimes crops the wide card to a small square thumbnail, so the face, name and slogan sit in the centre square.
// Usage (dev machine only): PLAYWRIGHT_PATH=<path to playwright> node tools/make-og.mjs "Simrah" "simrah.app"
import { readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const name = process.argv[2] || "Simrah";
const site = process.argv[3] || "study.haidar.com.ng";
const brand = new URL("../public/brand/", import.meta.url);
const face = "data:image/jpeg;base64," + readFileSync(new URL("companion-512.jpg", brand)).toString("base64");
const mark = readFileSync(new URL("mark.svg", brand), "utf8");
const FONT = "Inter,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Liberation Sans',sans-serif";
const BG = "radial-gradient(640px 520px at 82% 6%,rgba(255,200,87,.34),transparent 62%),radial-gradient(700px 560px at 6% 0%,rgba(45,212,191,.28),transparent 60%),linear-gradient(180deg,#0a1f3a,#050b1a)";
const STARS = "radial-gradient(2px 2px at 8% 20%,#fff 50%,transparent 51%),radial-gradient(1.5px 1.5px at 30% 9%,#fff 50%,transparent 51%),radial-gradient(2px 2px at 66% 14%,#bff 50%,transparent 51%),radial-gradient(1.5px 1.5px at 92% 36%,#fff 50%,transparent 51%),radial-gradient(1.5px 1.5px at 18% 84%,#fde68a 50%,transparent 51%),radial-gradient(2px 2px at 84% 88%,#fff 50%,transparent 51%)";
const card = (tone, title, lines, s) => `<div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:${8 * s}px;padding:${20 * s}px ${22 * s}px;border-radius:${26 * s}px;background:rgba(255,255,255,.07);border:2px solid rgba(255,255,255,.16)">
  <div style="font-size:${38 * s}px;font-weight:900;letter-spacing:-.03em;color:${tone}">${title}</div>
  <div style="font-size:${22 * s}px;line-height:1.25;font-weight:600;color:#cfdcf5">${lines}</div></div>`;
const CARDS = [["#5eead4", "Learn", "School, exams,<br>skills, jobs"], ["#ffc857", "Earn", "Business, brand,<br>coach, profit"], ["#c4b5fd", "Live", "Deen, health,<br>food, family"]];
const identity = (s) => `
  <div style="width:${170 * s}px;height:${170 * s}px;border-radius:50%;padding:${6 * s}px;background:linear-gradient(140deg,#ffc857,#2dd4bf);box-shadow:0 0 ${60 * s}px rgba(255,200,87,.45)">
    <img src="${face}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;display:block;border:${5 * s}px solid #0a1f3a;box-sizing:border-box"></div>
  <div style="margin-top:${12 * s}px;font-size:${34 * s}px;font-weight:900;letter-spacing:-.02em;color:#fff">${name}</div>
  <div style="font-size:${74 * s}px;line-height:1;font-weight:900;letter-spacing:-.05em;white-space:nowrap"><span style="color:#5eead4">Learn.</span> <span style="color:#ffc857">Earn.</span> <span style="color:#fff">Live.</span></div>
  <div style="margin-top:${12 * s}px;font-size:${25 * s}px;font-weight:700;color:#cfdcf5;white-space:nowrap">One app. One world. One companion.</div>
  <div style="margin-top:${18 * s}px;padding:${9 * s}px ${26 * s}px;border-radius:999px;background:#ffc857;color:#2a1d00;font-size:${25 * s}px;font-weight:800;white-space:nowrap">${site}</div>`;
const wide = `<!doctype html><html><body style="margin:0;width:1200px;height:630px;overflow:hidden;font-family:${FONT};background:${STARS},${BG};position:relative">
<div style="position:absolute;inset:0;display:flex;gap:22px;padding:40px 36px;box-sizing:border-box;align-items:stretch">
  <div style="width:250px;display:flex;flex-direction:column;gap:18px">${card(...CARDS[0], 1)}${card(...CARDS[1], 1)}</div>
  <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;min-width:0">${identity(1)}</div>
  <div style="width:250px;display:flex;flex-direction:column;gap:18px">${card(...CARDS[2], 1)}
    <div style="flex:1;border-radius:26px;display:grid;place-items:center;background:linear-gradient(150deg,#26358a,#101a42);border:2px solid rgba(255,255,255,.16)"><div style="width:110px;height:110px">${mark.replace("<svg ", '<svg width="110" height="110" ')}</div></div></div>
</div></body></html>`;
const square = `<!doctype html><html><body style="margin:0;width:1200px;height:1200px;overflow:hidden;font-family:${FONT};background:${STARS},${BG};position:relative">
<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;padding:90px 50px 60px;box-sizing:border-box">
  <div style="display:flex;flex-direction:column;align-items:center;text-align:center">${identity(1.5)}</div>
  <div style="margin-top:auto;display:flex;gap:18px;width:100%;height:230px">${CARDS.map((c) => card(...c, 0.95)).join("")}</div>
</div></body></html>`;
const b = await chromium.launch();
for (const [html, w, h, file] of [[wide, 1200, 630, "og-card-1200x630.jpg"], [square, 1200, 1200, "og-card-1200x1200.jpg"]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.setContent(html);
  const path = new URL(file, brand).pathname;
  await p.screenshot({ path, type: "jpeg", quality: 88 });
  await p.close();
  console.log(file, Math.round(statSync(path).size / 1024) + " KB");
}
await b.close();
