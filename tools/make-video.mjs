// Builds the compact welcome/quick-guide video: public/media/welcome.mp4 (+ poster).
// Scenes are rendered as stills with Playwright, then joined with soft cross-fades and a gentle zoom by ffmpeg.
// Dev-only: PLAYWRIGHT_PATH=<path to playwright> node tools/make-video.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");

const root = new URL("..", import.meta.url).pathname;
const W = 540, H = 960;
const b64 = (p, type = "image/jpeg") => `data:${type};base64,` + readFileSync(join(root, p)).toString("base64");
const face = b64("public/brand/companion-512.jpg");
const mark = readFileSync(join(root, "public/brand/mark.svg"), "utf8");

const css = `
*{box-sizing:border-box}body{margin:0;width:${W}px;height:${H}px;overflow:hidden;font-family:Inter,'Segoe UI',Roboto,Arial,sans-serif;color:#fff;
background:radial-gradient(440px 440px at 92% 6%,rgba(22,201,194,.42),transparent 65%),radial-gradient(400px 400px at 0% 100%,rgba(237,171,114,.26),transparent 60%),linear-gradient(160deg,#0b4f86,#062a4a 55%,#041a30)}
.brand{position:absolute;top:30px;left:0;right:0;display:flex;justify-content:center;align-items:center;gap:10px;font-weight:800;font-size:18px;letter-spacing:-.01em}
.kicker{position:absolute;top:84px;left:0;right:0;text-align:center;color:#7fe3de;font-weight:800;letter-spacing:.2em;font-size:13px;text-transform:uppercase}
.title{position:absolute;top:108px;left:30px;right:30px;text-align:center;font-size:34px;font-weight:800;letter-spacing:-.03em;line-height:1.1}
.cap{position:absolute;left:26px;right:26px;bottom:44px;padding:16px 18px;border-radius:18px;background:rgba(2,16,30,.72);border:1px solid rgba(255,255,255,.14);font-size:21px;font-weight:700;line-height:1.38;text-align:center;box-shadow:0 14px 40px rgba(0,0,0,.35)}
.cap .who{display:flex;align-items:center;justify-content:center;gap:8px;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#7fe3de;margin-bottom:6px}
.cap .who img{width:22px;height:22px;border-radius:50%}
.stage{position:absolute;left:30px;right:30px;top:178px;bottom:250px;display:flex;align-items:center;justify-content:center}
.card{background:#fff;color:#18242e;border-radius:24px;padding:18px;box-shadow:0 30px 70px rgba(0,0,0,.45);width:100%}
.pill{display:inline-block;padding:6px 11px;border-radius:99px;font-weight:700;font-size:14px}
.face{width:42px;height:42px;border-radius:50%;object-fit:cover}
.row{display:flex;gap:10px;align-items:center}
small{color:#63717d}
.tag{font-size:12px;font-weight:800;letter-spacing:.1em;color:#0879b9}
.pip{position:absolute;right:30px;top:150px;width:86px;height:86px;border-radius:50%;padding:4px;background:conic-gradient(#16c9c2,#edab72,#0879b9,#16c9c2);box-shadow:0 14px 34px rgba(0,0,0,.4)}
.pip img{width:100%;height:100%;border-radius:50%;object-fit:cover;border:3px solid #062a4a}
`;
const brand = `<div class="brand">${mark.replace("<svg ", '<svg width="32" height="32" ')}<span>Learn with Simrah</span></div>`;
const cap = (text) => `<div class="cap"><div class="who"><img src="${face}">Simrah</div>${text}</div>`;
const portrait = (size, top) => `<div style="position:absolute;top:${top}px;left:0;right:0;display:flex;justify-content:center"><div style="width:${size}px;height:${size}px;border-radius:50%;padding:8px;background:conic-gradient(#16c9c2,#7fe3de,#edab72,#0879b9,#16c9c2);box-shadow:0 0 0 14px rgba(22,201,194,.1),0 30px 70px rgba(0,0,0,.5)"><img src="${face}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;border:6px solid #062a4a"></div></div>`;
const LINES = [
  "Hello, I'm Simrah, your personal study companion at Learn with Simrah.",
  "Upload your course material, and I'll turn it into clear, focused lessons.",
  "Each lesson helps you understand the concept, see it in practice, and apply it with confidence.",
  "Revise with smart flashcards and mock exams, ask me questions anytime, and follow a study plan built around you.",
  "For students and professionals alike: learn with purpose. Learn with Simrah.",
  "Ask me a question, or ask me for work. No internet? I still answer what I know.",
  "Make videos in Simcut from several pictures and clips, and turn your figures into slides in Insight Studio.",
  "On Android, I ring for prayers, study and reminders, and you can tick a prayer from the notification.",
];
const head = (kicker, title) => `${brand}<div class="kicker">${kicker}</div><div class="title">${title}</div>`;
const item = (t, d) => `<div class="card" style="padding:14px 16px"><b style="font-size:17px">${t}</b><small style="display:block;margin-top:3px;font-size:13.5px">${d}</small></div>`;
const stack = (items) => `<div class="stage"><div style="width:100%;display:grid;gap:10px">${items.map(([t, d]) => item(t, d)).join("")}</div></div>`;
const NEW = [
  [`${head("Simrah AI", "One chat, answers and work")}${stack([["Ask anything", "Lessons, homework, everyday questions"], ["Get work done", "Documents, tables, plans and web pages"], ["Works offline", "She answers from her own knowledge"], ["Office Desk", "Letters, signatures, messages and meetings"]])}${cap(LINES[5])}`],
  [`${head("Create · Analyse", "Videos and dashboards")}${stack([["Simcut", "Several pictures and videos, no watermark"], ["Simrah Player", "Trim, subtitles and sound, on your phone"], ["Insight Studio", "Clean data, charts, dashboards and slides"], ["Docs and CV Studio", "Scan, sign, convert and apply"]])}${cap(LINES[6])}`],
  [`${head("On your phone", "Reminders that ring")}<div class="stage"><div style="width:100%;display:grid;gap:12px">
      <div class="card"><div class="row"><img class="face" src="${face}"><div><b style="font-size:17px">Time for Asr</b><small style="display:block">Simrah</small></div></div><div class="row" style="margin-top:14px"><span class="pill" style="background:#0f9d6b;color:#fff">✓ I've prayed</span><span class="pill" style="background:#eef5f9;color:#0879b9">Open My Deen</span></div></div>
      ${item("My Deen and My Faith", "Qur'an, duas and prayer times, or Bible and devotions")}</div></div>${cap(LINES[7])}`],
];

const SCENES = [
  [`${brand}${portrait(300, 120)}
    <div style="position:absolute;top:470px;left:0;right:0;text-align:center"><div style="font-size:15px;letter-spacing:.22em;color:#7fe3de;font-weight:800">YOUR STUDY COMPANION</div><div style="font-size:42px;font-weight:800;letter-spacing:-.03em;margin-top:8px">Meet Simrah</div></div>
    ${cap(LINES[0])}`],
  [`${brand}<div class="kicker">Upload</div><div class="title">Your material, organised</div><div class="pip"><img src="${face}"></div>
    <div class="stage"><div style="width:100%">
      <div class="row" style="gap:10px;margin-bottom:16px">${[["PDF", "#fde7ec", "#e11d48", "Module.pdf"], ["PPT", "#fdf0e2", "#c2410c", "Slides.pptx"], ["DOC", "#e3f1f9", "#0879b9", "Notes.docx"]].map(([k, bg, c, n]) => `<div class="card" style="padding:12px;text-align:center;flex:1"><span class="pill" style="background:${bg};color:${c}">${k}</span><div style="font-size:12.5px;margin-top:8px;font-weight:700">${n}</div></div>`).join("")}</div>
      <div style="text-align:center;font-size:30px;margin:-4px 0 10px;color:#7fe3de">↓</div>
      <div class="card" style="padding:14px">${["The Accounting Equation", "Double-Entry Bookkeeping", "Depreciation", "Inventory Valuation"].map((t, i) => `<div class="row" style="padding:9px 4px;${i ? "border-top:1px solid #eef2f5" : ""}"><span style="width:28px;height:28px;border-radius:9px;background:#e3f1f9;color:#0879b9;display:grid;place-items:center;font-weight:800;font-size:13px">${i + 1}</span><b style="font-size:15.5px">${t}</b><small style="margin-left:auto">6 min</small></div>`).join("")}</div>
    </div></div>${cap(LINES[1])}`],
  [`${brand}<div class="kicker">Understand · Apply</div><div class="title">Learning that sticks</div>
    <div class="stage"><div class="card">
      <div class="tag">WHY IT MATTERS</div><p style="font-size:16px;margin:6px 0 12px;line-height:1.45">Spreading an asset's cost keeps profit accurate every year.</p>
      <div style="background:#e3f1f9;border-radius:14px;padding:12px"><b style="font-size:15px">In practice</b><p style="margin:4px 0 0;font-size:15px;line-height:1.45">A ₦12m van used for 5 years costs ₦2.4m per year.</p></div>
      <p style="font-size:15.5px;font-weight:700;margin:12px 0 8px">Apply it: the van lasts 4 years. Annual cost?</p>
      <div class="row" style="gap:8px"><span class="pill" style="background:#def5ec;color:#0f9d6b">₦3m ✓</span><span class="pill" style="background:#eef5f9;color:#63717d">₦2.4m</span><span class="pill" style="background:#eef5f9;color:#63717d">₦4m</span></div>
    </div></div>${cap(LINES[2])}`],
  [`${brand}<div class="kicker">Revise · Ask · Plan</div><div class="title">Everything in one place</div>
    <div class="stage"><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;width:100%">
      <div class="card" style="padding:14px;text-align:center"><div class="tag">FLASHCARD</div><div style="font-size:15px;font-weight:700;margin:8px 0">What is depreciation?</div><span class="pill" style="background:#def5ec;color:#0f9d6b">Good</span></div>
      <div class="card" style="padding:14px;text-align:center"><div class="tag">MOCK EXAM</div><div style="width:70px;height:70px;margin:8px auto 0;border-radius:50%;background:conic-gradient(#0f9d6b 0 82%,#e5edf2 0);display:grid;place-items:center"><div style="width:54px;height:54px;border-radius:50%;background:#fff;display:grid;place-items:center;font-weight:800">82%</div></div></div>
      <div class="card" style="padding:14px"><div class="row" style="gap:6px"><img class="face" style="width:26px;height:26px" src="${face}"><b style="font-size:13px">Simrah</b></div><div style="background:#eef5f9;border-radius:12px;padding:8px;font-size:12.5px;margin-top:8px;line-height:1.4">Today: 12 cards, then “Inventory”.</div></div>
      <div class="card" style="padding:14px"><div class="tag">YOUR WEEK</div><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:3px;margin-top:10px">${["M", "T", "W", "T", "F", "S", "S"].map((d, i) => `<div style="text-align:center;font-size:11px;font-weight:800;padding:6px 0;border-radius:6px;background:${[0, 2, 3, 5].includes(i) ? "#0879b9" : "#eef2f5"};color:${[0, 2, 3, 5].includes(i) ? "#fff" : "#9aa8b4"}">${d}</div>`).join("")}</div><small style="display:block;margin-top:8px;font-size:12px">Next: 7:00pm</small></div>
    </div></div>${cap(LINES[3])}`],
  [`${portrait(220, 110)}
    <div style="position:absolute;top:370px;left:0;right:0;text-align:center;padding:0 30px">
      <div style="width:64px;height:64px;margin:0 auto">${mark.replace("<svg ", '<svg width="64" height="64" ')}</div>
      <div style="font-size:44px;font-weight:800;letter-spacing:-.03em;margin-top:12px;line-height:1.05">Learn with Simrah</div>
      <div style="font-size:22px;margin-top:12px;font-weight:800;background:linear-gradient(100deg,#7fe3de,#edab72);-webkit-background-clip:text;color:transparent">Understand it. Apply it. Teach it back.</div>
      <div style="margin-top:14px;font-size:12.5px;letter-spacing:.2em;color:#9fbcd2;font-weight:700">BY HAIDAR IT SOLUTIONS</div></div>
    ${cap(LINES[4])}`],
];
SCENES.splice(4, 0, ...NEW); // v3.7 what Simrah does today, before the closing card
// Seconds on screen per scene (≈50 s in total after the cross-fades), paced for reading the captions.
const DUR = [5.4, 6.0, 7.2, 7.6, 7.4, 7.4, 7.4, 5.6];
const FADE = 0.45;

const work = join(tmpdir(), "lwm-video");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: W, height: H } });
for (const [i, [html]] of SCENES.entries()) {
  await p.setContent(`<!doctype html><html><head><style>${css}</style></head><body>${html}</body></html>`);
  await p.screenshot({ path: join(work, `s${i}.png`) });
}
await b.close();

// Each still → a clip with a slow 4% zoom; then cross-fade them together.
const outDir = join(root, "public/media");
mkdirSync(outDir, { recursive: true });
const inputs = [];
const filters = [];
SCENES.forEach((_, i) => {
  inputs.push("-i", join(work, `s${i}.png`)); // one frame; zoompan turns it into DUR seconds
  const frames = Math.round(DUR[i] * 24);
  filters.push(`[${i}:v]scale=${W * 2}:${H * 2},zoompan=z='1+0.04*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${W}x${H}:fps=24,format=yuv420p,setsar=1[v${i}]`);
});
let last = "v0";
let offset = DUR[0] - FADE;
for (let i = 1; i < SCENES.length; i++) {
  const out = i === SCENES.length - 1 ? "vout" : `x${i}`;
  filters.push(`[${last}][v${i}]xfade=transition=${i % 2 ? "slideleft" : "fade"}:duration=${FADE}:offset=${offset.toFixed(2)}[${out}]`);
  last = out;
  offset += DUR[i] - FADE;
}
execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", filters.join(";"), "-map", "[vout]",
  "-c:v", "libx264", "-profile:v", "main", "-preset", "slow", "-crf", "30", "-tune", "stillimage", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an",
  join(outDir, "welcome.mp4")], { stdio: "inherit" });
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", join(work, "s0.png"), "-vf", "scale=360:-1", "-q:v", "5", join(outDir, "welcome-poster.jpg")]);
console.log("public/media/welcome.mp4 written");
