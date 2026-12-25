// v3.1: the moving Haidar IT Solutions badge, the slogan drawn in it, and the scenes for waits and messages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname, rd = (f) => readFileSync(join(root, f), "utf8"), disk = (url) => join(root, "public", url.split("?")[0]);
const P = await import("../public/js/poweredBy.js"), S = await import("../public/js/scenes.js"), { kindFor } = await import("../public/js/busyKind.js");
const page = (still) => { globalThis.matchMedia = () => ({ matches: still }); globalThis.document = { documentElement: { hasAttribute: () => false } }; };

test("the badge is one picture in every colouring, moving and still, and every picture of it is on disk", () => {
  for (const f of [P.BADGE[128], P.BADGE[256], P.BADGE[512], P.BADGE.png, P.BADGE.big, P.MARK.png, P.MARK.webp, P.LOGO.webp, P.LOGO.wide, P.LOGO.tab, P.badgePicture()]) assert.ok(existsSync(disk(f)), f);
  for (const dark of [false, true]) for (const still of [false, true]) {
    const s = readFileSync(disk(P.liveBadge({ dark, still })), "utf8");
    assert.equal(/<animate/.test(s), !still); assert.match(s, /Solve it right\. Live it well\./); assert.doesNotMatch(s, /<script|<style|href="http/);
    if (!still) assert.ok(!/repeatCount="[^i]/.test(s) && /repeatCount="indefinite"/.test(s), "it plays without end");
  }
});
test("a slogan of the company's own takes the place of the drawn one, on pages and on certificates", () => {
  assert.equal(P.CAPTION, "Powered by Haidar IT Solutions"); P.setSlogan(" "); assert.equal(P.slogan(), P.SLOGAN);
  P.setSlogan("Work, done"); const own = readFileSync(disk(P.liveBadge()), "utf8"); assert.doesNotMatch(own, /Solve it right/); assert.ok(existsSync(disk(P.badgePicture()))); assert.match(P.badgePicture(), /plain/);
  P.setSlogan(P.SLOGAN); assert.match(P.liveBadge(), /live\/haidar\.svg/);
});
test("the 3.0 slogan saved with the company name becomes the new one, and one the company wrote stays", async () => {
  const dir = mkdtempSync(join(tmpdir(), "simrah-v310-")); process.env.DATA_DIR = dir; const { openDatabase } = await import("../src/db.js"), { getContact, saveContact } = await import("../src/settings.js"); openDatabase();
  assert.equal(getContact().slogan, P.SLOGAN); saveContact({ ...getContact(), slogan: "Applications that do the work, not just record it" }); assert.equal(getContact().slogan, P.SLOGAN);
  saveContact({ ...getContact(), slogan: "Our own words" }); assert.equal(getContact().slogan, "Our own words");
  const { productBadge } = await import("../src/notify/letter.js"), m = productBadge(); assert.match(m, /Our own words/); assert.match(m, /alt="Powered by Haidar IT Solutions"/);
  const gif = m.match(/\/brand\/[^"?]+/)[0]; assert.ok(statSync(join(root, "public", gif)).size < 450_000); assert.match(rd("src/http.js"), /"\.gif": "image\/gif"/); rmSync(dir, { recursive: true, force: true });
});
test("twenty scenes, each small, moving and still, and safe to show as a picture", () => {
  assert.equal(S.SCENES.length, 20); const dir = join(root, "public/brand/scenes");
  assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith(".svg")).sort(), S.SCENES.map((n) => `${n}.svg`).sort());
  for (const n of S.SCENES) { const live = rd(`public/brand/scenes/${n}.svg`), still = rd(`public/brand/scenes/still/${n}.svg`); assert.ok(live.length < 24_000, n); assert.match(live, /<animate/); assert.doesNotMatch(still, /<animate/); assert.doesNotMatch(live + still, /<script|<style|href="http|NaN|undefined/); }
  page(false); assert.match(S.sceneUrl("offline"), /scenes\/offline\.svg/); assert.match(S.sceneUrl("no such scene"), /loading\.svg/); page(true); assert.match(S.sceneUrl("offline"), /scenes\/still\/offline\.svg/);
});
test("the scene suits the job", () => {
  for (const [words, n] of [["Confirming your payment…", "payment"], ["Saving…", "saving"], ["Uploading…", "uploading"], ["Finding your courses…", "searching"], ["Searching…", "searching"], ["Marking your paper…", "checking"], ["One moment…", "loading"]]) assert.equal(S.sceneFor(words), n, words);
  for (const [path, k] of [["/api/billing/checkout", "payment"], ["/api/wallet/send", "payment"], ["/api/admin/dev/update/apply", "update"], ["/api/admin/broadcast", "send"], ["/api/me/password", "secure"], ["/api/chat/stream", null], ["/api/billing/verify", null]]) assert.equal(kindFor("POST", path), k, path);
  const b = rd("public/js/simrahBusy.js"), W = new Function(`return ${b.match(/const WORKING = (\{[^}]+\})/)[1]}`)(); for (const [k, n] of Object.entries(W)) assert.ok(S.SCENES.includes(n), k);
  for (const k of ["payment", "update", "send", "secure", "download"]) assert.ok(W[k] && b.includes(`  ${k}: [`), k);
});
test("every scene a page asks for exists, and the old badge is not asked for by name anywhere", () => {
  const walk = (d) => readdirSync(join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.js$/.test(e.name) ? [`${d}/${e.name}`] : []));
  for (const f of walk("public/js")) { const s = rd(f); for (const [, n] of s.matchAll(/\b(?:scene|keptScene)\("([a-z]+)"/g)) assert.ok(S.SCENES.includes(n), `${f}: ${n}`);
    if (/\bscene\("/.test(s) && f !== "public/js/guide.js") assert.match(s, /import \{[^}]*\bscene\b[^}]*\} from "[^"]*(?:ui|scenes)\.js"/, f); assert.doesNotMatch(s, /A product of Haidar/, f); }
  assert.match(rd("public/index.html"), /prefers-reduced-motion: reduce\)" srcset="\/brand\/live\/haidar-still-dark\.svg/);
});
