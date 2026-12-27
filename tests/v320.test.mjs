// 3.2.0: the Apps page, Insight Studio's new engine as Simrah uses it, and the brand pictures.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("every scene and badge carries the new cartoon, and no page asks for an older picture", () => {
  for (const f of ["scenes/loading.svg", "scenes/still/loading.svg", "scenes/done.svg", "live/haidar.svg", "live/haidar-dark.svg", "live/haidar-still.svg"]) assert.match(read(`public/brand/${f}`), /<image[^>]*data:image\/webp/, f);
  for (const f of ["public/index.html", "src/app.v1.99.14.js", "src/sharePreviews.js", "src/seo.js", "src/settings.js", "public/js/scenes.js", "public/js/poweredBy.js"]) assert.doesNotMatch(read(f), /v=?310/, f);
});
test("link preview cards: four, new, and small enough for WhatsApp", () => {
  for (const f of ["og-simrah-1200x630-v321.jpg", "og-simrah-1200x1200-v321.jpg", "og-research-1200x630.jpg", "og-business-1200x630.jpg"]) assert.ok(readFileSync(new URL(`../public/brand/${f}`, import.meta.url)).length < 300_000, f);
});
test("the Apps page: groups to jump to, a search, two views and pins", () => {
  const s = read("public/js/views/apps.js"), css = read("public/css/apps.css");
  for (const w of ["apn-rail", "apn-mark", "simrah.apps.look", "export function rankApps"]) assert.ok(s.includes(w), w);
  assert.match(css, /\.apn-rail/); assert.doesNotMatch(s, /Deen School/);
  for (const f of ["public/js/main.js", "public/js/calls.js", "public/js/views/apps.js"]) assert.doesNotMatch(read(f), /apps\.css\?v=2\.95/, f);
});
test("Insight Studio works without a connection, PDF reader and all", () => {
  const j = JSON.parse(read("public/suite/files.json")), all = JSON.stringify(j);
  for (const f of ["insight-engine.js", "insight-tell.js", "insight-show.js", "insight.css", "haidar-pdf.js"]) { assert.ok(all.includes(f), f); assert.ok(existsSync(new URL(`../public/suite/apps/${f}`, import.meta.url)), f); }
  assert.match(read("public/suite/apps/insight-studio.html"), /Data analysis, dashboards\s*(<br>)?\s*and presentations|Data analysis, dashboards and presentations/);
});
