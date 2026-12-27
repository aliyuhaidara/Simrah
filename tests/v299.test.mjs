// v2.99 the seven transitions: the parts that can be checked without a browser, and that nothing is left unwired.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const root = new URL("..", import.meta.url).pathname, read = (f) => readFileSync(join(root, f), "utf8");
const walk = (d) => readdirSync(join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : e.name.endsWith(".js") ? [`${d}/${e.name}`] : []));

test("the lean follows the speed and never passes 9 degrees", async () => {
  const { leanFor } = await import("../public/js/craft.js");
  assert.equal(leanFor(0), 0); assert.ok(leanFor(1) > leanFor(0.3)); assert.ok(leanFor(50) <= 9); assert.equal(leanFor(-2), -leanFor(2));
});

test("the request pulse counts what is open, how much has gone, and what failed", async () => {
  const { portion, pulse, sent } = await import("../public/js/netPulse.js");
  const a = sent(), b = sent(); assert.equal(pulse.open, 2);
  portion(0.4); assert.equal(pulse.part, 0.4);
  a(true); assert.equal(pulse.open, 1); b(false); assert.equal(pulse.open, 0); assert.ok(pulse.failed);
  b(false); assert.equal(pulse.open, 0, "ending twice counts once");
  const c = sent(); assert.ok(!pulse.failed, "a new request starts clean"); c(true);
});

test("the layer, its styles and the search panel are wired in", () => {
  assert.match(read("public/index.html"), /css\/craft\.css\?v=/);
  assert.match(read("public/js/main.js"), /^initCraft\(\);/m);
  assert.match(read("public/js/main.js"), /searchPop\.js/);
  assert.match(read("public/js/api.js"), /netPulse\.js/);
  assert.match(read("public/css/craft.css"), /prefers-reduced-motion/);
});

test("what can't be undone is held, and an SOS never is", () => {
  const all = walk("public/js").map((f) => [f, read(f)]);
  assert.ok(all.filter(([, s]) => /, "hold"\)/.test(s)).length >= 20);
  for (const f of ["pack", "history", "knowme", "docs", "adminPro", "adminLive"]) assert.match(read(`public/js/views/${f}.js`), /"hold"\)/, f);
  assert.match(read("public/js/views/wallet.js"), /"send"\)/);
  assert.match(read("public/js/views/safe.js"), /"Send SOS", true\)/);
});

test("every page that draws a skeleton imports it", () => {
  for (const f of walk("public/js")) { const s = read(f); if (f.endsWith("/ui.js") || !/\bskeleton\(/.test(s)) continue; assert.match(s, /import \{[^}]*\bskeleton\b[^}]*\} from "[^"]*ui\.js/, f); }
});
