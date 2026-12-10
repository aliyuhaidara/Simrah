import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "simrah-seo-"));
const { openDatabase, db } = await import("../src/db.js");
openDatabase();
const seo = await import("../src/seo.js");
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const O = "https://simrah.example";
const u = (p) => new URL(O + p);

test("robots.txt allows public pages, keeps private ones out and names the sitemap", () => {
  const r = seo.seoRoute("/robots.txt", u("/robots.txt"), O);
  assert.match(r.type, /text\/plain/);
  assert.match(r.body, /Disallow: \/api\//);
  assert.match(r.body, /Sitemap: https:\/\/simrah\.example\/sitemap\.xml/);
});

test("sitemap lists home, every feature and every listed course", () => {
  db.run("INSERT INTO catalogue (id, owner_id, title, blurb, status, lessons, outline, listed_at, updated_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
    "cat_seo-test-1234", "system", "CSC 201: Data Structures", "Lists, stacks and trees.", "listed", 2,
    JSON.stringify([{ title: "Arrays and lists", summary: "How memory holds a list." }, { title: "Stacks", summary: "Last in, first out." }]),
    "2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z", "2026-11-01T00:00:00Z");
  const xml = seo.sitemapXml(O);
  assert.match(xml, /<loc>https:\/\/simrah\.example\/<\/loc>/);
  for (const f of seo.FEATURES) assert.ok(xml.includes(`/features/${f.slug}</loc>`), f.slug);
  assert.ok(xml.includes("/courses/cat_seo-test-1234/csc-201-data-structures</loc>"));
  assert.ok(seo.FEATURES.length >= 20);
});

test("feature pages are complete documents with title, canonical, logo and structured data", () => {
  const r = seo.seoRoute("/features/waec-neco-jamb", u("/features/waec-neco-jamb"), O);
  assert.match(r.body, /<title>WAEC, NECO and JAMB/);
  assert.match(r.body, /<link rel="canonical" href="https:\/\/simrah\.example\/features\/waec-neco-jamb">/);
  assert.match(r.body, /application\/ld\+json/);
  assert.match(r.body, /"FAQPage"/);
  assert.match(r.body, /portrait-circle-512\.png/);
  assert.equal(seo.seoRoute("/features/nope", u("/features/nope"), O), null);
  const idx = seo.seoRoute("/features", u("/features"), O).body;
  assert.match(idx, /"ItemList"/);
  assert.match(seo.seoRoute("/features", u("/features?q=pdf"), O).body, /noindex/);
});

test("course page shows its lessons with Course schema; unknown course is 404", () => {
  const r = seo.seoRoute("/courses/cat_seo-test-1234/x", u("/courses/cat_seo-test-1234/x"), O);
  assert.match(r.body, /Arrays and lists/);
  assert.match(r.body, /"@type":"Course"/);
  assert.match(r.body, /canonical" href="https:\/\/simrah\.example\/courses\/cat_seo-test-1234\/csc-201-data-structures"/);
  assert.equal(seo.seoRoute("/courses/cat_missing-0000", u("/courses/cat_missing-0000"), O).status, 404);
  assert.match(seo.seoRoute("/courses", u("/courses"), O).body, /CSC 201/);
});

test("the app shell gets its own title, canonical and robots rule per page", () => {
  const shell = read("public/index.html");
  const home = seo.seoShell(shell, "/", O);
  assert.match(home, /<meta name="robots" content="index/);
  assert.match(home, /"SoftwareApplication"/);
  assert.match(home, /"SearchAction"/);
  assert.match(home, /<noscript>.*\/features\/ai-chat/s);
  assert.match(seo.seoShell(shell, "/join", O), /<title>Create your free account/);
  assert.match(seo.seoShell(shell, "/admin", O), /noindex, nofollow/);
  assert.ok(!/rel="canonical"/.test(seo.seoShell(shell, "/me", O)));
});

test("verification codes appear when set", () => {
  seo.saveSeoSettings({ google: '<meta name="google-site-verification" content="abc_123-X" />' });
  assert.match(seo.seoShell(read("public/index.html"), "/", O), /google-site-verification" content="abc_123-X"/);
  seo.saveSeoSettings({ google: "" });
});

test("server, worker and landing are wired", () => {
  const app = read("src/app.v1.99.14.js");
  assert.match(app, /seoRoute\(path, url/);
  assert.match(app, /seoShell\(withPreview/);
  assert.match(read("public/sw.js"), /features\|courses\|passport/);
  assert.match(read("public/js/views/landing.js"), /href: "\/features" \}, "All features"/);
});
