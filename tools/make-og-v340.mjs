// v3.4 The link preview cards an administrator can choose from (Administration → App → Link card).
//   node tools/make-og-v340.mjs [id…]     writes public/brand/cards/<id>-v340.jpg (1200×630), and apps-square-v340.jpg
// The first one follows Haidar's card: Simrah's name and promise on white with the company badge, her chat on a phone, and the
// apps as small cards. A changed drawing needs a new file name (WhatsApp keeps what it saw), so change V as well.
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ? process.env.PLAYWRIGHT_FROM + "/x.js" : import.meta.url)("playwright");
const root = fileURLToPath(new URL("../", import.meta.url)), V = "v340";
const ui = readFileSync(root + "public/js/ui.js", "utf8");
const path = (n) => new RegExp(`(?:^|[\\s{,.])${n}(?::| \\?\\?=| =(?: ICONS\\.${n} \\|\\|)?) ?"([^"]+)"`, "m").exec(ui)?.[1] || (console.error("no icon", n), "");
const mark = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${path(n)}"/></svg>`;

const CARDS = {
  apps: { say: "Tell Simrah what you need, and get it done", tone: "#0b4a6f", shot: "../tools/og/chat-v300.png", list: [["school", "School and exams", "#0a4a8f"], ["flask", "Research", "#5b2a86"], ["briefcase", "Business", "#8a1f38"], ["trend", "Insight Studio", "#0f6f86"], ["building", "Office Desk", "#4a2468"], ["check", "Audit House", "#0d6b58"], ["crescent", "My Deen", "#1d6b2f"], ["bible", "My Faith", "#3a3f9a"]] },
  study: { say: "Your subjects, your exams, your pace", tone: "#123f7c", shot: "brand/shots/v3/school.webp", list: [["school", "WAEC and NECO", "#12803c"], ["target", "JAMB", "#c2410c"], ["award", "IJMB", "#9f1f33"], ["building", "University", "#0a4a8f"], ["scan", "Snap and solve", "#5b2a86"], ["history", "Past questions", "#0f6f86"], ["flask", "Thesis writing", "#7a4a00"], ["download", "Works offline", "#1f3b57"]] },
  work: { say: "Run the office from your phone", tone: "#33204f", shot: "brand/shots/v3/insight.webp", list: [["building", "Office Desk", "#4a2468"], ["videocam", "Meetings", "#0a4a8f"], ["file", "Word, Excel, PDF", "#1f5fa8"], ["trend", "Insight Studio", "#0f6f86"], ["check", "Audit House", "#0d6b58"], ["receipt", "Invoices", "#8a1f38"], ["wallet", "Payslips", "#7a4a00"], ["pencil", "Sign and stamp", "#33415c"]] },
  faith: { say: "Qur’an, hadith and the Bible, every day", tone: "#0c4a35", shot: "brand/shots/v3/quran.webp", list: [["quran", "Read the Qur’an", "#1d6b2f"], ["mosque", "Prayer times", "#0f6f55"], ["beads", "Daily azkar", "#7a4a00"], ["book", "Hadith books", "#0a4a8f"], ["school", "The Academy", "#5b2a86"], ["bible", "Read the Bible", "#3a3f9a"], ["hands", "Prayer journal", "#8a1f38"], ["calendar", "Reading plans", "#1f3b57"]] },
  research: { say: "Your thesis, from question to defence", tone: "#3a1c55", shot: "brand/shots/v3/research.webp", list: [["search", "Find the gap", "#5b2a86"], ["paper", "Real papers", "#0a4a8f"], ["compass", "Plan the method", "#0f6f86"], ["trend", "Run the data", "#0d6b58"], ["pencil", "Chapters 1 to 5", "#8a1f38"], ["bookmark", "References", "#7a4a00"], ["mic", "Mock defence", "#3a3f9a"], ["globe", "English, Arabic", "#1f3b57"]] },
  business: { say: "Run your business from your phone", tone: "#4a1725", shot: "brand/shots/v3/till.webp", list: [["receipt", "Invoices", "#8a1f38"], ["cube", "Stock", "#0f6f86"], ["wallet", "Sales and till", "#0d6b58"], ["group", "Customers", "#0a4a8f"], ["palette", "Branding", "#5b2a86"], ["trend", "Reports", "#7a4a00"], ["bulb", "Business coach", "#3a3f9a"], ["download", "Works offline", "#1f3b57"]] },
};
const EXTRA = { bible: "M5 4.5A1.5 1.5 0 0 1 6.5 3H19v18H6.5A1.5 1.5 0 0 1 5 19.5zM5 18h14M12 6.5v7M9.5 9h5" };
const icon = (n) => (EXTRA[n] ? mark("book").replace(/d="[^"]+"/, `d="${EXTRA[n]}"`) : mark(n));

const page = (c, sq) => `<!doctype html><meta charset="utf-8"><base href="file://${root}public/"><style>
@font-face{font-family:RHD;src:url(fonts/red-hat-display-latin.woff2);font-weight:300 900}@font-face{font-family:RHT;src:url(fonts/red-hat-text-latin.woff2);font-weight:300 700}
*{box-sizing:border-box;margin:0}body{position:relative;width:1200px;height:${sq ? 1200 : 630}px;overflow:hidden;font-family:RHD;background:${c.tone};color:#062a4a}
.w{position:absolute;left:0;top:0;width:484px;height:630px;background:#fff}
.n{position:absolute;left:44px;top:38px;display:flex;align-items:center;gap:16px;font:800 54px/1 RHD;letter-spacing:-.035em}.n img{width:78px;height:78px}
h1{position:absolute;left:44px;top:${c.say.length > 38 ? 152 : 158}px;width:410px;font:800 ${c.say.length > 38 ? 53 : 56}px/1.08 RHD;letter-spacing:-.035em}
.u{position:absolute;left:44px;bottom:46px;font:600 22px/1 RHT}.b{position:absolute;right:22px;bottom:24px;width:186px;height:auto}
.p{position:absolute;left:512px;top:42px;width:289px;height:546px;padding:9px;border-radius:44px;background:#04182b;box-shadow:0 26px 50px rgba(0,0,0,.35)}.p img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 0;border-radius:36px}
.g{position:absolute;left:828px;right:28px;top:42px;bottom:42px;display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;gap:14px}
.c{background:#fff;border-radius:20px;padding:15px 14px 13px 15px;display:flex;flex-direction:column;justify-content:space-between;font:750 23px/1.1 RHD;letter-spacing:-.02em}
.c i{width:42px;height:42px;border-radius:12px;display:grid;place-items:center;color:#fff}.c svg{width:26px;height:26px}
${sq ? `.w{width:1200px;height:500px}.n{left:60px;top:52px;font-size:84px;gap:22px}.n img{width:116px;height:116px}h1{left:60px;top:200px;width:700px;font-size:74px}.u{left:60px;top:438px;bottom:auto;font-size:32px}.b{right:56px;top:74px;bottom:auto;width:350px}
.p{left:60px;top:548px;width:420px;height:798px;border-radius:58px;padding:12px}.p img{border-radius:47px}.g{left:530px;right:56px;top:548px;bottom:56px;gap:20px}.c{border-radius:28px;padding:22px;font-size:34px;flex-direction:row;align-items:center;justify-content:flex-start;gap:18px}.c i{flex:none;width:62px;height:62px;border-radius:17px}.c svg{width:38px;height:38px}` : ""}
</style><body><div class="w"><img class="b" src="brand/live/haidar-still.svg"></div><div class="n"><img src="brand/portrait-circle-512.png">Simrah</div><h1>${c.say}</h1><div class="u">study.haidar.com.ng</div>
<div class="p"><img src="${c.shot}"></div><div class="g">${c.list.map(([i, t, k]) => `<div class="c"><i style="background:${k}">${icon(i)}</i><span>${t}</span></div>`).join("")}</div>`;

mkdirSync(root + "public/brand/cards", { recursive: true });
const b = await chromium.launch(), only = process.argv.slice(2);
const { writeFileSync, rmSync } = await import("node:fs"), tmp = root + `tools/og/.card-${process.pid}.html`; // a real file, so its pictures may load
for (const [id, c] of Object.entries(CARDS)) for (const sq of id === "apps" ? [false, true] : [false]) {
  if (only.length && !only.includes(id)) continue;
  const p = await b.newPage({ viewport: { width: 1200, height: sq ? 1200 : 630 } }); writeFileSync(tmp, page(c, sq)); await p.goto("file://" + tmp);
  await p.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode())); });
  await p.screenshot({ path: `${root}public/brand/cards/${id}${sq ? "-square" : ""}-${V}.jpg`, type: "jpeg", quality: 87 }); await p.close();
}
rmSync(tmp, { force: true }); await b.close();
