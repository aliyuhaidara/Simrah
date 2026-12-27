// v3.4 The picture a chat shows for a meeting link (Office Desk).
//   node tools/make-og-meeting.mjs                      public/brand/og-meeting-1200x630-v340.jpg, for Simrah
//   node tools/make-og-meeting.mjs haidar FILE.jpg      the same for haidar.com.ng
import { mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ? process.env.PLAYWRIGHT_FROM + "/x.js" : import.meta.url)("playwright");
const root = fileURLToPath(new URL("../", import.meta.url)), haidar = process.argv[2] === "haidar", out = process.argv[3] || root + "public/brand/og-meeting-1200x630-v340.jpg";
const face = (c, d) => `<svg viewBox="0 0 100 100" class="f"><circle cx="50" cy="39" r="17" fill="${c}"/><path d="M17 100c1-24 14-36 33-36s32 12 33 36z" fill="${c}"/>${d || ""}</svg>`;
const P = [["Amina", "#0f766e", "#99e5dc"], ["John", "#8a1f5b", "#f5bfdc"], ["Ngozi", "#8a4b0f", "#fbd9a8"], ["You", "#1d4ea8", "#c3d8ff"]];
const ic = { mic: "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.500 6.500 0 0 0 13 0M12 17.500V21", cam: "M3 6h12v12H3zM15 10.500l6-3.500v10l-6-3.500z", chat: "M4 4h16v12H10l-5 4v-4H4z" };
const btn = (d) => `<i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg></i>`;
const html = `<!doctype html><meta charset="utf-8"><base href="file://${root}public/"><style>
@font-face{font-family:RHD;src:url(fonts/red-hat-display-latin.woff2);font-weight:300 900}@font-face{font-family:RHT;src:url(fonts/red-hat-text-latin.woff2);font-weight:300 700}
*{box-sizing:border-box;margin:0}body{position:relative;width:1200px;height:630px;overflow:hidden;background:#0c1822;color:#fff;font-family:RHD}
.l{position:absolute;left:56px;top:0;bottom:0;width:470px;display:flex;flex-direction:column;justify-content:center}
h1{font:800 72px/1.02 RHD;letter-spacing:-.035em}p{margin-top:22px;font:500 29px/1.35 RHT;color:#b7cad6}
.b{position:absolute;left:56px;bottom:44px;display:flex;align-items:center;gap:14px;font:700 27px/1 RHD}.b img{height:52px}
.t{position:absolute;left:56px;top:46px;font:700 27px/1 RHD;color:#5fe0d6}
.m{position:absolute;left:560px;right:44px;top:44px;bottom:44px;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr 76px;gap:16px}
.p{position:relative;border-radius:26px;overflow:hidden}.f{position:absolute;left:50%;bottom:0;height:88%;transform:translateX(-50%)}
.p b{position:absolute;left:14px;bottom:12px;padding:8px 14px;border-radius:12px;background:rgba(5,14,22,.72);font:600 21px/1 RHT}.p.on{box-shadow:0 0 0 5px #2dd4c8}
.c{grid-column:1/-1;display:flex;justify-content:center;gap:18px;align-items:center}.c i{width:70px;height:70px;border-radius:50%;background:#1d3344;display:grid;place-items:center}.c svg{width:32px}.c u{height:70px;padding:0 34px;border-radius:35px;background:#e2483d;display:grid;place-items:center;text-decoration:none;font:700 25px/1 RHT}
</style><body><div class="t">Office Desk</div><div class="l"><h1>You are invited to a meeting</h1><p>Press the link, write your name and join by video or voice. There is nothing to install.</p></div>
<div class="b">${haidar ? `<img src="brand/haidar-logo-wide.webp" style="background:#fff;border-radius:12px;padding:8px 12px;height:64px">` : `<img src="brand/portrait-circle-512.png">Simrah`}</div>
<div class="m">${P.map(([n, a, b], i) => `<div class="p${i === 1 ? " on" : ""}" style="background:${a}">${face(b)}<b>${n}</b></div>`).join("")}<div class="c">${btn(ic.mic)}${btn(ic.cam)}${btn(ic.chat)}<u>Join</u></div></div>`;
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } }); const page = join(mkdtempSync(join(tmpdir(), "og-")), "card.html"); writeFileSync(page, html); await p.goto(`file://${page}`); await p.waitForTimeout(500);
await p.screenshot({ path: out, type: "jpeg", quality: 84 }); await b.close(); console.log(out);
