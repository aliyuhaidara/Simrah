// 3.3.0: Haidar's own caricature is the man in the badge and in every scene, also inside Insight Studio and Audit House.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), rd = (f) => readFileSync(join(root, f), "utf8");
const SCENES = readdirSync(join(root, "public/brand/scenes")).filter((f) => f.endsWith(".svg"));

test("the man is one cut-out drawing: its parts are kept, and every scene and badge uses them", () => {
  const man = join(root, "tools/brand/man"); for (const f of ["README.md", "cut.py", "figure.webp", "place.json", "small/head.webp", "small/upper.webp", "small/fore.webp", "small/smile.webp"]) assert.ok(existsSync(join(man, f)), f);
  const head = readFileSync(join(man, "small/head.webp")).toString("base64").slice(0, 400);
  for (const f of SCENES) { assert.ok(rd(`public/brand/scenes/${f}`).includes(head), f); assert.ok(rd(`public/brand/scenes/still/${f}`).includes(head), `still ${f}`); }
  for (const f of ["haidar", "haidar-dark", "haidar-still", "haidar-still-dark", "haidar-plain", "haidar-mark"]) assert.ok(rd(`public/brand/live/${f}.svg`).includes(head), f);
  assert.ok(!existsSync(join(root, "tools/brand/head/calm.webp")), "the earlier face is gone");
});
test("the still drawings do not move, and nothing in a drawing is loaded from elsewhere", () => {
  for (const f of [...SCENES.map((s) => `scenes/still/${s}`), "live/haidar-still.svg", "live/haidar-still-dark.svg"]) assert.doesNotMatch(rd(`public/brand/${f}`), /<animate/, f);
  for (const f of [...SCENES.map((s) => `scenes/${s}`), "live/haidar.svg"]) assert.doesNotMatch(rd(`public/brand/${f}`), /href="(?!data:|#)/, f);
});
test("every page asks for this version of the drawings", () => {
  const walk = (d) => readdirSync(join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.(js|css|html)$/.test(e.name) ? [`${d}/${e.name}`] : []));
  for (const f of [...walk("public/js"), ...walk("public/css"), ...walk("public/suite"), "public/index.html", ...walk("src")]) assert.doesNotMatch(rd(f), /brand\/(live|scenes)\/[^"'`\s]*\?v=(3[012]\d)\b/, f);
});
test("Insight Studio and Audit House show Simrah's own drawings, and leave the no-internet message to Simrah", () => {
  const dir = "public/suite/apps", pages = readdirSync(join(root, dir)).filter((f) => f.endsWith(".html"));
  for (const f of pages) { const t = rd(`${dir}/${f}`); assert.ok(t.indexOf("simrah.js") < t.indexOf("scenes.js") && t.indexOf("craft.js") < t.indexOf("scenes.js"), f); assert.doesNotMatch(t, /assets\/live\/|A product of Haidar/, f); }
  assert.doesNotMatch(rd(`${dir}/shell.js`), /assets\/live\/|haidar-badge-256/);
  const join1 = rd(`${dir}/simrah.js`); for (const w of ["HSCENE_URL", "HSCENE_BADGE", "HSCENE_CALM", "HSCENE_QUIET"]) { assert.ok(join1.includes(`W.${w} =`), w); assert.ok(rd(`${dir}/scenes.js`).includes(w), w); }
  assert.match(rd("public/js/views/suites.js"), /still, badge: \(dark, at\) => liveBadge\(/);
});
test("the words on a button or status line choose the scene", () => {
  const box = {}, D = { readyState: "loading", addEventListener() {}, documentElement: {}, head: { append() {} }, createElement: () => ({}) };
  const make = new Function("window", "document", "location", "matchMedia", "localStorage", "addEventListener", `${rd("public/suite/apps/scenes.js")}\nreturn HSCENE;`);
  const S = make(box, D, { pathname: "/apps/audit.html" }, () => ({ matches: false }), { getItem: () => null }, () => {});
  for (const [w, n] of [["Thinking…", "thinking"], ["Making the PDF…", "downloading"], ["Checking every row…", "checking"], ["Reading the text…", "scanning"], ["Sending…", "sending"], ["Save the letter", "saving"], ["Sign in", "securing"], ["Writing the first half…", "writing"], ["Opening…", "loading"], ["Pay now", "payment"], ["Looking…", "searching"], ["Working…", "processing"]]) assert.equal(S.fit(w), n, w);
  assert.equal(S.names.length, 20); assert.equal(S.url("done"), "../assets/live/scenes/done.svg?v=20.4"); assert.equal(S.url("no such scene"), "../assets/live/scenes/loading.svg?v=20.4");
});
test("he is not on the link preview cards", () => assert.doesNotMatch(rd("tools/og/card-v321.html") + rd("tools/make-og-v321.mjs"), /brand\/(man|head|scenes|live)/));
