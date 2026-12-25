// v3.2.1 The link preview cards: Simrah herself, large, beside her best screens.
//   node tools/make-og-v321.mjs   (needs Playwright; writes public/brand/og-simrah-*-v321.jpg, og-research and og-business)
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright"), at = (p) => fileURLToPath(new URL(p, import.meta.url));
const b = await chromium.launch();
const open = async (w, h, cls) => { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.goto(`file://${at("./og/card-v321.html")}`); await p.evaluate(async (c) => { document.body.className = c; await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode())); }, cls); return p; };
for (const [cls, w, h] of [["", 1200, 630], ["sq", 1200, 1200]]) await (await open(w, h, cls)).screenshot({ path: at(`../public/brand/og-simrah-${w}x${h}-v321.jpg`), type: "jpeg", quality: 86 });
// the sign-up links of the two workspaces carry their own words, screens and colour
const ENV = [["research", "Your thesis, from question to defence", "Research", "#3a1c55", ["research", "docs", "insight"]],
  ["business", "Run your business from your phone", "Business", "#4a1725", ["till", "insight", "docs"]]];
for (const [id, say, name, tone, shots] of ENV) {
  const p = await open(1200, 630, "");
  await p.evaluate(async ([say, name, tone, shots]) => {
    document.body.style.setProperty("--bg", tone); document.querySelector("h1").textContent = say; document.querySelector(".say b").textContent = name;
    document.querySelectorAll(".ph img").forEach((x, i) => { x.src = `../../public/brand/shots/v3/${shots[i]}.webp`; });
    await Promise.all([...document.images].map((i) => i.decode()));
  }, [say, name, tone, shots]);
  await p.screenshot({ path: at(`../public/brand/og-${id}-1200x630.jpg`), type: "jpeg", quality: 86 });
}
await b.close();
