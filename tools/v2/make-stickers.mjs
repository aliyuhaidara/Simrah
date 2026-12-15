// v2.84 Makes Simrah's stickers (public/brand/stickers/<id>.webp, 320×320, transparent) from her portrait and the
// list in public/js/stickers.js. Run: node tools/v2/make-stickers.mjs   (needs Playwright's Chromium and an emoji font)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { STICKERS } from "../../public/js/stickers.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const out = join(root, "public/brand/stickers"); mkdirSync(out, { recursive: true });
const portrait = `data:image/png;base64,${readFileSync(join(root, "public/brand/portrait-circle-512.png")).toString("base64")}`;
let playwright; try { playwright = createRequire(import.meta.url)("playwright"); } catch { playwright = (await import("/opt/node22/lib/node_modules/playwright/index.js")).default; }

// v2.87 Her face makes the expression: eyes, brows and mouth are drawn over the portrait (in its own 512×512 space)
// and the head tilts or swells a little. Each mood: eyes, brows, mouth, blush, tear, sweat, tilt, scale.
const MOODS = {
  hello: { eyes: "open", mouth: "smile", tilt: 3 }, salam: { eyes: "closed", brows: "soft", mouth: "smile", blush: 1 },
  sannu: { eyes: "happy", mouth: "smile", blush: 1, tilt: -3 }, morning: { eyes: "happy", mouth: "big", scale: 1.03 },
  night: { eyes: "closed", brows: "soft", mouth: "smile", tilt: 6 }, thanks: { eyes: "closed", brows: "soft", mouth: "smile", blush: 1 },
  nagode: { eyes: "closed", brows: "soft", mouth: "smile", blush: 1, tilt: -4 }, eseun: { eyes: "closed", brows: "soft", mouth: "smile", blush: 1, tilt: 4 },
  daalu: { eyes: "closed", brows: "soft", mouth: "smile", blush: 1, tilt: -2 }, welldone: { eyes: "happy", brows: "up", mouth: "big", scale: 1.04 },
  congrats: { eyes: "happy", brows: "up", mouth: "big", blush: 1, scale: 1.05 }, love: { eyes: "heart", mouth: "smile", blush: 1, tilt: -4 },
  haha: { eyes: "happy", brows: "up", mouth: "big", blush: 1, tear: "joy", tilt: 9 }, wow: { eyes: "wide", brows: "up", mouth: "o", scale: 1.06 },
  think: { eyes: "open", brows: "one", mouth: "smirk", tilt: -9 }, okay: { eyes: "wink", mouth: "smile", tilt: 4 },
  study: { eyes: "open", brows: "angry", mouth: "flat", scale: 1.02 }, fire: { eyes: "open", brows: "angry", mouth: "grin", scale: 1.04 },
  sorry: { eyes: "wide", brows: "worried", mouth: "frown", tear: "one", tilt: -4 }, done: { eyes: "happy", mouth: "smile", scale: 1.03 },
  yes: { eyes: "happy", brows: "up", mouth: "big", scale: 1.06 }, no: { eyes: "closed", brows: "angry", mouth: "frown", tilt: 6 },
  cool: { eyes: "shades", mouth: "smirk", tilt: 4 }, cry: { eyes: "closed", brows: "worried", mouth: "frown", tear: "flood", tilt: -3 },
  angry: { eyes: "open", brows: "angry", mouth: "frown", blush: 1, scale: 1.03 }, shy: { eyes: "open", brows: "worried", mouth: "pursed", blush: 2, tilt: 6 },
  sleepy: { eyes: "closed", brows: "soft", mouth: "o", tilt: 10 }, idea: { eyes: "wide", brows: "up", mouth: "smile", scale: 1.04 },
  bye: { eyes: "happy", mouth: "smile", tilt: -5 }, welcome: { eyes: "happy", brows: "up", mouth: "big", blush: 1, scale: 1.04 },
  wink: { eyes: "wink", mouth: "smirk", tilt: 5 }, proud: { eyes: "shiny", brows: "soft", mouth: "smile", blush: 1 },
  hungry: { eyes: "wide", brows: "up", mouth: "drool", tilt: -3 }, sick: { eyes: "closed", brows: "worried", mouth: "wavy", sweat: 1, tilt: -7 },
  mindblown: { eyes: "wide", brows: "up", mouth: "o", scale: 1.08 }, kiss: { eyes: "wink", mouth: "pursed", blush: 1, tilt: -5 },
  cheers: { eyes: "happy", brows: "up", mouth: "big", blush: 1, tilt: 8 }, serious: { eyes: "open", brows: "one", mouth: "flat", tilt: 3 },
};
const BROW = "#3a2217", INK = "#2a1510", LIP = "#a8474f", MOUTH = "#74202c";
const eyeL = [197, 232], eyeR = [322, 232];
function overlay(m, skin) {
  const o = [];
  const cover = (cx, cy, rx, ry) => o.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${skin}"/>`);
  const arc = (d, w = 9, c = INK) => o.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`);
  const heart = (cx, cy, k) => o.push(`<path transform="translate(${cx} ${cy}) scale(${k})" d="M0 22 C-36 -2 -22 -28 0 -10 C22 -28 36 -2 0 22Z" fill="#e11d48" stroke="#9f1239" stroke-width="3"/>`);
  // brows
  const b = m.brows;
  if (b) {
    cover(196, 188, 52, 16); cover(321, 188, 52, 16);
    const L = { up: "M158 172 Q197 150 236 168", soft: "M158 186 Q197 170 236 182", worried: "M156 194 Q196 180 238 164", angry: "M156 170 Q196 184 238 202", one: "M158 186 Q197 180 236 184" }[b];
    const R = { up: "M282 168 Q321 150 360 172", soft: "M282 182 Q321 170 360 186", worried: "M280 164 Q322 180 362 194", angry: "M280 202 Q322 184 362 170", one: "M282 168 Q321 142 360 170" }[b];
    arc(b === "one" ? "M158 190 Q197 184 236 188" : L, 11, BROW); arc(R, 11, BROW);
  }
  // eyes
  const e = m.eyes;
  const closedL = "M160 226 Q197 258 234 226", closedR = "M285 226 Q322 258 359 226", happyL = "M160 240 Q197 202 234 240", happyR = "M285 240 Q322 202 359 240";
  if (["closed", "happy", "wink"].includes(e)) { cover(...eyeL, 46, 28); if (e !== "wink") cover(...eyeR, 46, 28); }
  if (e === "closed") { arc(closedL); arc(closedR); }
  if (e === "happy") { arc(happyL); arc(happyR); }
  if (e === "wink") { arc(happyL); }
  if (e === "heart") { cover(...eyeL, 44, 30); cover(...eyeR, 44, 30); heart(197, 232, 1.35); heart(322, 232, 1.35); }
  if (e === "wide") for (const [cx, cy] of [eyeL, eyeR]) { cover(cx, cy, 46, 32); o.push(`<ellipse cx="${cx}" cy="${cy}" rx="36" ry="32" fill="#fff" stroke="${INK}" stroke-width="5"/><circle cx="${cx}" cy="${cy}" r="17" fill="#4a2a1c"/><circle cx="${cx}" cy="${cy}" r="8" fill="#150a06"/><circle cx="${cx - 6}" cy="${cy - 7}" r="5" fill="#fff"/>`); }
  if (e === "shiny") for (const [cx, cy] of [eyeL, eyeR]) { o.push(`<ellipse cx="${cx}" cy="${cy + 6}" rx="30" ry="9" fill="#7dd3fc" opacity=".55"/><circle cx="${cx - 9}" cy="${cy - 5}" r="7" fill="#fff"/><circle cx="${cx + 10}" cy="${cy + 4}" r="4" fill="#fff"/>`); }
  if (e === "shades") o.push(`<g fill="#111827" stroke="#000" stroke-width="4"><rect x="142" y="205" width="110" height="62" rx="24"/><rect x="267" y="205" width="110" height="62" rx="24"/></g><path d="M252 226 H267" stroke="#000" stroke-width="7"/><path d="M158 220 L190 214 M283 220 L315 214" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".55"/>`);
  // blush
  if (m.blush) for (const cx of [178, 340]) o.push(`<ellipse cx="${cx}" cy="316" rx="${m.blush > 1 ? 36 : 28}" ry="${m.blush > 1 ? 20 : 15}" fill="#ef4f6c" opacity="${m.blush > 1 ? 0.6 : 0.45}"/>`);
  // mouth
  const mo = m.mouth;
  if (mo !== undefined) cover(257, 360, 70, 34);
  const smileLips = (d, w = 9) => arc(d, w, LIP);
  if (mo === "smile") smileLips("M206 346 Q257 394 308 346");
  if (mo === "smirk") smileLips("M212 362 Q258 380 306 342");
  if (mo === "flat") smileLips("M214 362 H300");
  if (mo === "frown") smileLips("M212 384 Q257 342 302 384");
  if (mo === "wavy") smileLips("M208 366 Q226 350 244 366 T282 366 T308 362");
  if (mo === "big" || mo === "grin") o.push(`<path d="M198 338 Q257 350 316 338 Q304 ${mo === "big" ? 416 : 392} 257 ${mo === "big" ? 416 : 392} Q210 ${mo === "big" ? 416 : 392} 198 338Z" fill="${MOUTH}" stroke="${LIP}" stroke-width="6" stroke-linejoin="round"/><path d="M204 342 Q257 354 310 342 L306 362 Q257 372 208 362Z" fill="#fff"/>${mo === "big" ? `<ellipse cx="257" cy="398" rx="24" ry="11" fill="#ef6f7e"/>` : ""}`);
  if (mo === "o") o.push(`<ellipse cx="257" cy="372" rx="22" ry="${m.eyes === "closed" ? 18 : 30}" fill="${MOUTH}" stroke="${LIP}" stroke-width="6"/>`);
  if (mo === "pursed") o.push(`<ellipse cx="257" cy="364" rx="16" ry="13" fill="#c2475a" stroke="${LIP}" stroke-width="5"/>`);
  if (mo === "drool") o.push(`<path d="M206 346 Q257 394 308 346" fill="none" stroke="${LIP}" stroke-width="9" stroke-linecap="round"/><path d="M292 368 q8 14 0 30 q-9 -14 0 -30Z" fill="#7dd3fc" stroke="#38bdf8" stroke-width="2"/>`);
  // tears and sweat
  if (m.tear === "one") o.push(`<path d="M168 252 q-22 40 0 64 q22 -24 0 -64Z" fill="#7dd3fc" stroke="#38bdf8" stroke-width="3"/>`);
  if (m.tear === "flood") for (const x of [176, 338]) o.push(`<path d="M${x} 250 q-30 60 -4 120 q36 -60 4 -120Z" fill="#7dd3fc" opacity=".85" stroke="#38bdf8" stroke-width="3"/>`);
  if (m.tear === "joy") for (const [x, s] of [[150, -1], [366, 1]]) o.push(`<path d="M${x} 236 q${s * 26} 14 ${s * 26} 44 q${s * -30} -4 ${s * -26} -44Z" fill="#7dd3fc" stroke="#38bdf8" stroke-width="3"/>`);
  if (m.sweat) o.push(`<path d="M384 170 q-24 40 0 60 q24 -20 0 -60Z" fill="#7dd3fc" stroke="#38bdf8" stroke-width="3"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${o.join("")}</svg>`;
}

const css = `
*{margin:0;box-sizing:border-box} body{background:transparent;width:320px;height:320px;overflow:hidden;font-family:"Inter Display","Inter",sans-serif}
.s{position:relative;width:320px;height:320px}
.face{position:absolute;left:0;top:0;width:232px;height:232px;border-radius:50%;border:7px solid #fff;
  box-shadow:0 6px 16px rgba(6,42,74,.35);background:#fff url(${portrait}) center/cover;overflow:hidden}
.fx{position:absolute;left:0;top:0;width:512px;height:512px;transform-origin:0 0;transform:scale(.4258)}
.hd{position:absolute;left:44px;top:10px;width:232px;height:232px;transform-origin:50% 90%}
.badge{position:absolute;left:206px;top:146px;width:96px;height:96px;border-radius:50%;background:#fff;display:grid;place-items:center;
  font-size:62px;line-height:1;box-shadow:0 6px 14px rgba(6,42,74,.3);font-family:"Noto Color Emoji"}
.d{position:absolute;font-family:"Noto Color Emoji";line-height:1;filter:drop-shadow(0 2px 3px rgba(0,0,0,.25))}
.d1{left:20px;top:22px;font-size:42px;transform:rotate(-14deg)} .d2{left:248px;top:8px;font-size:36px;transform:rotate(12deg)}
.cap{position:absolute;left:50%;top:232px;transform:translateX(-50%) rotate(-4deg);white-space:nowrap;padding:9px 20px 11px;border-radius:999px;
  background:linear-gradient(120deg,#062a4a 0%,#0b4f86 55%,#08a6ad 120%);color:#fff;font-weight:800;letter-spacing:-.01em;
  border:4px solid #fff;box-shadow:0 6px 14px rgba(6,42,74,.35);text-shadow:0 1px 0 rgba(0,0,0,.2)}
.cap b{color:#edab72;font-weight:800}`;

const browser = await playwright.chromium.launch();
const page = await browser.newPage({ viewport: { width: 320, height: 320 }, deviceScaleFactor: 1 });
// the skin colour next to her eyes, so a covered eye or brow blends in
await page.setContent("<canvas id=c></canvas>");
const skin = await page.evaluate(async (src) => { const im = new Image(); im.src = src; await im.decode(); const c = document.getElementById("c"); c.width = c.height = 512; const x = c.getContext("2d"); x.drawImage(im, 0, 0); const pick = ([px, py]) => Array.from(x.getImageData(px, py, 1, 1).data.slice(0, 3)); const a = pick([215, 150]), b = pick([300, 150]), d = pick([257, 160]); return `rgb(${[0, 1, 2].map((i) => Math.round((a[i] + b[i] + d[i]) / 3)).join(",")})`; }, portrait);
console.log("skin", skin);
for (const s of STICKERS) {
  const mood = MOODS[s.id] || { eyes: "open", mouth: "smile" };
  const size = s.text.length > 12 ? 22 : s.text.length > 9 ? 27 : 32;
  await page.setContent(`<!doctype html><meta charset=utf-8><style>${css}</style><div class=s>
    <span class="d d1">${s.deco[0]}</span><span class="d d2">${s.deco[1]}</span>
    <div class=hd style="transform:rotate(${mood.tilt || 0}deg) scale(${mood.scale || 1})"><div class=face><div class=fx>${overlay(mood, skin)}</div></div></div><div class=badge>${s.emoji}</div>
    <div class=cap style="font-size:${size}px">${s.text}</div></div>`);
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot({ omitBackground: true, type: "png" });
  const webp = await page.evaluate(async (b64) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(img.width, img.height); c.getContext("2d").drawImage(img, 0, 0);
    const blob = await c.convertToBlob({ type: "image/webp", quality: 0.88 });
    return btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())));
  }, png.toString("base64"));
  writeFileSync(join(out, `${s.id}.webp`), Buffer.from(webp, "base64"));
}
await browser.close();
console.log(`${STICKERS.length} stickers in ${out}`);
