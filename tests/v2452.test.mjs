// v2.45.2 the name, a larger portrait, CV Studio on Grow and its page breaks, videos mapped to lessons by Simrah.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the app is called Simrah, not Learn with Simrah", () => {
  assert.doesNotMatch(read("public/index.html"), /Learn with/);
  assert.doesNotMatch(read("tools/make-og-v2451.mjs"), /Learn with/);
  assert.match(read("public/manifest.webmanifest"), /"name": "Simrah"/);
});

test("the portrait fills its circle", () => {
  assert.match(read("tools/make-portrait-icons.py"), /^CX, CY, SIDE = 228, 252, 410/m);
});

test("CV Studio is on the Grow home", () => {
  assert.match(read("public/js/views/grow.js"), /\["cv", "CV Studio", "CVs, cover letters and interview practice", "file", "\/cv"/);
});

test("CV pages break between entries and keep a margin on every page", () => {
  const css = read("public/css/cv.css");
  assert.match(css, /\.cvp section \{ break-inside: auto; \}/);
  assert.match(css, /@page \{ size: A4; margin: 14mm 0 12mm; \}/);
  assert.match(css, /@page :first \{ margin-top: 0; \}/);
  const js = read("public/js/views/cvStudio.js");
  assert.match(js, /const FIRST_PX = \(297 - 12\) \* MM, NEXT_PX = \(297 - 14 - 12\) \* MM;/);
  assert.doesNotMatch(js, /cv\.css\?v=2\.33\.0/);
});

test("Simrah maps course, subject and certification videos to lessons, including lessons built later", () => {
  const hub = read("src/videoHub.js");
  assert.match(hub, /export async function autoMapVideos/);
  assert.match(hub, /export function queueVideoMapping/);
  assert.match(read("src/routes/videos.js"), /queueVideoMapping\(\)/);
  assert.match(read("src/pipeline.js"), /m\.queueVideoMapping\(15_000\)/);
});
