// Renders the app icons and favicon from the SVG logo (public/brand/mark.svg, public/icons/maskable.svg).
// Dev-only: PLAYWRIGHT_PATH=<path to playwright> node tools/make-brand.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const pub = new URL("../public/", import.meta.url);
const svg = (f) => readFileSync(new URL(f, pub), "utf8");
const JOBS = [
  ["brand/mark.svg", 256, "brand/favicon.png", true],
  ["brand/mark.svg", 192, "icons/icon-192.png", true],
  ["brand/mark.svg", 512, "icons/icon-512.png", true],
  ["icons/maskable.svg", 512, "icons/maskable-512.png", false],
  // iPhone home-screen icons are cut to shape by iOS, so this one is a full square with no transparent corners.
  ["icons/maskable.svg", 180, "icons/apple-touch-icon.png", false, 0.9],
];
const b = await chromium.launch();
for (const [src, size, out, transparent, zoom = 1] of JOBS) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  const art = svg(src).replace("<svg ", `<svg width="${size}" height="${size}" `).replace("scale(.74)", `scale(${(0.74 / zoom).toFixed(3)})`);
  await p.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${art}</body></html>`);
  await p.screenshot({ path: new URL(out, pub).pathname, omitBackground: transparent });
  await p.close();
  console.log(out);
}
await b.close();
