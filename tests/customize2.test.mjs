import test from "node:test";
import assert from "node:assert/strict";
import { saveCustom, getCustom, fullCss, customForClient, exportCustom, importCustom } from "../src/customize.js";

test("theme, nav, brand and banner are cleaned and generate css", () => {
  saveCustom({ brand: { name: "My Academy" }, theme: { light: { primary: "#0b7a5a", bad: "red" }, font: "serif", radius: 99, scale: 110 },
    nav: { hide: ["news", "solve", "nope"], rename: { library: "Classes" }, order: ["focus", "home"] }, banner: { on: true, text: "Hello", href: "plans" } });
  const c = getCustom();
  assert.equal(c.theme.radius, 32);
  assert.deepEqual(c.nav.hide, ["news"]);
  assert.equal(c.banner.href, "https://plans");
  const css = fullCss(c);
  assert.match(css, /--primary:#0b7a5a/); assert.match(css, /\.t-news/); assert.match(css, /font-size:110%/);
  const cl = customForClient();
  assert.equal(cl.nav.rename.library, "Classes"); assert.equal(cl.banner.text, "Hello");
  assert.throws(() => saveCustom({ banner: { on: true, text: "" } }));
});
test("export and import round-trip", () => {
  const f = exportCustom();
  saveCustom({ theme: {}, nav: {} });
  importCustom(f);
  assert.equal(getCustom().brand.name, "My Academy");
  assert.throws(() => importCustom({ kind: "x" }));
});
import { cleanBlock } from "../src/modules.js";
test("new module blocks are cleaned", () => {
  assert.equal(cleanBlock({ type: "faq", items: [{ q: "a", a: "b" }, { q: "", a: "x" }] }).items.length, 1);
  assert.deepEqual(cleanBlock({ type: "table", head: ["A"], rows: [["1"], []] }).rows, [["1"]]);
  assert.equal(cleanBlock({ type: "cards", items: [{ title: "T", href: "x.com" }] }).items[0].href, "https://x.com");
});
