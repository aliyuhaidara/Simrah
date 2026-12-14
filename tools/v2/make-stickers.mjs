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

const css = `
*{margin:0;box-sizing:border-box} body{background:transparent;width:320px;height:320px;overflow:hidden;font-family:"Inter Display","Inter",sans-serif}
.s{position:relative;width:320px;height:320px}
.face{position:absolute;left:44px;top:10px;width:232px;height:232px;border-radius:50%;border:7px solid #fff;
  box-shadow:0 6px 16px rgba(6,42,74,.35);background:#fff url(${portrait}) center/cover}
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
for (const s of STICKERS) {
  const size = s.text.length > 12 ? 22 : s.text.length > 9 ? 27 : 32;
  await page.setContent(`<!doctype html><meta charset=utf-8><style>${css}</style><div class=s>
    <span class="d d1">${s.deco[0]}</span><span class="d d2">${s.deco[1]}</span>
    <div class=face></div><div class=badge>${s.emoji}</div>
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
