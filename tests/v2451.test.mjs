// v2.45.1 navigation, Grow, My courses drawer, practice tools, lessons, portrait and preview cards.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("research phone tray: Chat, Projects, Docs, Tools, Profile (v2.46); Home only on the computer rail", () => {
  const rs = read("public/js/views/researchShell.js");
  assert.match(rs, /\["home", "\/research", "Home", "home", "desk"\]/);
  for (const k of ['"chat", "/research/chat"', '"projects", "/research/projects"', '"docs", "/docs"', '"profile", "/research/setup?edit=1", "Profile"', '"more", "/research/more", "Tools"']) assert.ok(rs.includes(k), k);
  assert.match(read("public/css/v245.css"), /\.rw-deskonly\{display:none\}/);
});

test("professionals and (since v2.50) students start on Grow; the tray says Apps", () => {
  const d = read("public/js/dock.js");
  assert.match(d, /const first = growHome;/); // v2.53 Home for everyone
  assert.match(d, /const appsTab = \{ id: "apps", href: "\/apps",[^\n]*label: "Apps"/);
  assert.match(read("public/js/main.js"), /\["\/home", \(\) => import\("\.\/views\/homeHub\.js"\)/);
  const g = read("public/js/views/grow.js"); // kept for its tool lists
  for (const s of ["/promotion", "/certs", "/library", "/law", "/health", "/cv", "/helpers", "/docs"]) assert.ok(g.includes(s), s);
});

test("course code and course of study on one page", () => {
  const f = read("public/js/views/findCourses.js");
  assert.match(f, /By course of study/);
});

test("My courses: one drawer for new things, filters in a dropdown; Gizmo is a practice tool", () => {
  const lib = read("public/js/views/library.js");
  assert.match(lib, /sheet\("Start something new"/);
  assert.doesNotMatch(lib, /"\/recall"/);
  const pack = read("public/js/views/pack.js");
  assert.match(pack, /class: "ptools cp-tools", "aria-label": "Practice tools"/);
  assert.match(pack, /tool\("bolt", "Gizmo"/);
});

test("lessons: no 'In my language' or 'Another angle'; admin video panel; pictures in the PDF", () => {
  const t = read("public/js/views/topic.js");
  assert.doesNotMatch(t, /languageCard\(|explainChips|langCard/);
  assert.match(t, /function courseLessonVideos/);
  assert.match(t, /t: "photo", src, w: 440/);
  assert.match(read("src/routes/aiStudio.js"), /router\.get\("\/api\/lesson-videos"/);
});

test("all pending lesson builds can be cancelled, and were cleared once", () => {
  const p = read("src/pipeline.js");
  assert.match(p, /export function cancelAllLessonJobs/);
  assert.match(p, /v247_cancel_lessons/); // v2.47 cleared once more
  assert.match(read("src/routes/simrah.js"), /\/api\/admin\/builds\/cancel-all/);
});

test("Simrah's portrait in a circle: icons, brand mark, splash and preview cards", () => {
  for (const f of ["brand/portrait-circle-160.png", "brand/portrait-circle-512.png", "brand/og-simrah-best-1200x630-v2750.jpg", "brand/og-simrah-best-1200x1200-v2750.jpg", "brand/og-simrah-1200x630-v2750.jpg", "brand/og-simrah-1200x1200-v2750.jpg"]) assert.ok(existsSync(new URL(`../public/${f}`, import.meta.url)), f);
  assert.match(read("public/index.html"), /splash-id.*portrait-circle-512\.png/);
  assert.match(read("public/js/ui.js"), /portrait-circle-160\.png/);
  const s = read("src/settings.js");
  assert.match(s, /best: \{ path: "\/brand\/og-simrah-best-1200x630-v2750\.jpg"/);
});
