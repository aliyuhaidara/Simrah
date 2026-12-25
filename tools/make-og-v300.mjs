// v3.0 The link preview cards, in the composition of the Haidar IT Solutions portal's card.
//   node tools/make-og-v300.mjs      (needs Playwright; writes public/brand/og-simrah-*-v310.jpg, og-research and og-business)
// tools/og/chat-v300.png is a photograph of the real chat (390 × 760 at 2x).
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright"), at = (p) => fileURLToPath(new URL(p, import.meta.url));
const b = await chromium.launch();
for (const [cls, w, h] of [["", 1200, 630], ["sq", 1200, 1200]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto(`file://${at("./og/card-v300.html")}`); await p.evaluate(async (c) => { document.body.className = c; await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode())); }, cls);
  await p.screenshot({ path: at(`../public/brand/og-simrah-${w}x${h}-v310.jpg`), type: "jpeg", quality: 88 });
}
// the sign-up links of the two workspaces carry their own words, picture and colours
const ENV = [["research", "Your thesis, from question to defence", "Simrah Research", "#4a2268", "#371850", ["Find papers", "Write chapters", "Analyse data", "Cite", "Arabic and English", "Defend"]],
  ["business", "Run your business from your phone", "Simrah Business", "#5c1f30", "#451622", ["Sales and stock", "Invoices", "Customers", "Money", "Posts and flyers", "Insight Studio"]]];
const TONES = ["#0b3d6b", "#0b5d7a", "#0f5a52", "#17522b", "#062a4a", "#0b4a6f"];
for (const [id, say, name, tone, deep, spines] of ENV) {
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.goto(`file://${at("./og/card-v300.html")}`);
  await p.evaluate(async ([id, say, name, tone, deep, spines, TONES]) => {
    document.querySelector("h1").textContent = say; document.querySelector(".who").lastChild.textContent = name; document.querySelector(".who").style.fontSize = "41px";
    document.querySelector(".open").style.background = tone; document.querySelector(".phone").style.boxShadow = `-26px 34px 0 ${deep}`; document.querySelector(".phone img").src = `../../public/brand/shots/v3/${id === "business" ? "till" : id}.webp`;
    document.querySelectorAll(".sp").forEach((x, i) => { x.style.background = TONES[i]; x.firstChild.textContent = spines[i]; });
    await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode()));
  }, [id, say, name, tone, deep, spines, TONES]);
  await p.screenshot({ path: at(`../public/brand/og-${id}-1200x630.jpg`), type: "jpeg", quality: 88 });
}
await b.close();
