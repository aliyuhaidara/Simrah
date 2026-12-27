// v2.75: the "Powered by Haidar IT Solutions" badge on every Simrah template (Word, PDF, PowerPoint, reports)
// and on every link preview card.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const { coverXml, footerXml, BADGE_TEXT, BADGE_URL } = await import("../public/js/docs/brand.js");
const { buildDocx } = await import("../public/js/research/docx.js");
const IO = await import("../public/js/docs/officeio.js");
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
const text = async (blob) => Buffer.from(await (blob instanceof Blob ? blob : new Blob([blob])).arrayBuffer()).toString("latin1");
const THEME = { name: "Simrah", bg: "#ffffff", title: "#0b2a45", text: "#111111", muted: "#666666", accent: "#0891b2", font: "Calibri" };

test("the Word cover and footer carry the Haidar IT Solutions badge", async () => {
  assert.equal(BADGE_TEXT, "Powered by Haidar IT Solutions");
  assert.ok(existsSync(new URL(`../public${BADGE_URL}`, import.meta.url)));
  const cover = coverXml("Report", { portraitRid: "rId9", badgeRid: "rId10" });
  assert.match(cover, /r:embed="rId10"/); assert.match(cover, /prst="rect"/); assert.match(cover, /Powered by Haidar IT Solutions/);
  assert.doesNotMatch(coverXml("Report", { portraitRid: "rId9" }), /rId10/); // offline: no badge picture, the cover still works
  assert.match(footerXml, /Powered by Haidar IT Solutions/);
  const doc = await text(buildDocx({ title: "T", sections: [{ title: null, md: "Hello" }], brand: true, portrait: png, badge: png }));
  assert.ok(doc.includes("word/media/brand-haidar.png")); assert.ok(doc.includes('Id="rIdB"')); // v2.81 in the header band assert.ok(doc.includes("Powered by Haidar IT Solutions"));
  const plain = await text(buildDocx({ title: "T", sections: [{ title: null, md: "Hello" }], badge: png }));
  assert.ok(!plain.includes("haidar.png")); // "No template" stays plain
});

test("PowerPoint: the badge on the title slide and in every foot", async () => {
  const deck = { slides: [{ layout: "title", title: "X", body: "" }, { layout: "bullets", title: "Y", body: "- a" }, { layout: "section", title: "Z", body: "" }] };
  const p = await text(IO.deckToPptx(deck, THEME, { portrait: png, badge: png }));
  assert.ok(p.includes("ppt/media/haidar.png"));
  assert.equal((p.match(/r:embed="rId8"/g) || []).length, 3);
  assert.ok(!(await text(IO.deckToPptx(deck, THEME, { badge: png }))).includes("haidar.png")); // no portrait = no Simrah template
});

test("PDF pages, reports and every export path pass the badge", () => {
  const img = readFileSync("public/js/docs/imaging.js", "utf8"), rep = readFileSync("public/js/reportPdf.js", "utf8"), out = readFileSync("public/js/chat/docOut.js", "utf8"), office = readFileSync("public/js/docs/office.js", "utf8"), io = readFileSync("public/js/docs/officeio.js", "utf8");
  assert.match(img, /drawBadge\(px, badge/); // v2.81 the badge is in the header band of every page
  assert.match(rep, /b\.finish\(portrait, badge\)/); assert.match(rep, /badgeBytes\(\)/);
  assert.match(out, /badgeImage\(\)/); assert.match(out, /badgeBytes\(\)/); assert.match(out, /\{ portrait, badge \}/);
  assert.equal((office.match(/badge: T\(\) === THEMES\.simrah \? await badgeBytes\(\)/g) || []).length, 2);
  assert.match(io, /brandPackage\(title, \{ forWhom, portrait: await portraitBytes\(\), badge: await badgeBytes\(\) \}\)/); // v2.81 header band
});

test("every link preview card is new (v340) and on disk", () => {
  const settings = readFileSync("src/settings.js", "utf8"), share = readFileSync("src/sharePreviews.js", "utf8"), ck = readFileSync("src/careerkit.js", "utf8"), env = readFileSync("public/js/envLinks.js", "utf8");
  for (const f of ["cards/apps-v340", "cards/apps-square-v340", "cards/study-v340", "cards/work-v340", "cards/faith-v340", "og-simrah-1200x630-v321"]) {
    assert.match(settings, new RegExp(f)); assert.ok(existsSync(new URL(`../public/brand/${f}.jpg`, import.meta.url)), f);
  }
  assert.doesNotMatch(share, /v=2750/); assert.match(share, /v340\.jpg/);
  assert.match(ck, /og-passport-1200x630\.jpg\?v=2750/); assert.match(env, /v340\.jpg/);
  assert.match(readFileSync("src/seo.js", "utf8"), /linkCard\(/);
});

test("the reply toolbar (copy, read aloud, share, Download, Edit) keeps its own styled class, not the tool picker's", () => {
  const view = readFileSync("public/js/views/chat.js", "utf8"), css = readFileSync("public/css/chat.css", "utf8");
  assert.match(view, /const tools = h\("div", \{ class: "ch-tools" \}/);
  assert.match(css, /\.ch-tools button \{[^}]*border: 0/);
  assert.match(css, /\.ch-tools button\.lbl/);
});

test("version 2.75.0", () => {
  assert.ok(JSON.parse(readFileSync("package.json", "utf8")).version >= "2.75.0");
});
