import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("Library dashboard has no flashcards or streak", () => {
  const lib = read("public/js/views/library.js");
  for (const s of ["ld-kpis", "ld-acts", "ld-side", "ld-overall"]) assert.ok(lib.includes(s), s);
  for (const s of ["day streak", "cards due", "to revise", "Most due", "/review"]) assert.ok(!lib.includes(s), s);
});
test("Research tray: Chat, Projects, Docs, Tools, Profile; Apps live in Tools", () => {
  const r = read("public/js/views/researchShell.js");
  assert.match(r, /\["more", "\/research\/more", "Tools", "sliders"\], \["profile", "\/research\/setup\?edit=1", "Profile", "user"\]/);
  assert.ok(!/\["apps", null, "Apps"/.test(r));
  assert.match(r, /\["Simrah apps", \["simrah"/);
  const css = read("public/css/v246.css");
  assert.match(css, /rw-tray[^{]*\{[^}]*z-index:80/);
});
test("chat is the default everywhere, on phones and computers", () => {
  assert.match(read("public/js/wsMode.js"), /: "chat"; \/\/ v2\.46/);
  assert.ok(!/isPhone\(\)\) \{ landed/.test(read("public/js/main.js")));
  assert.match(read("public/js/views/chat.js"), /const fallback = "chat"/);
  assert.match(read("public/js/dock.js"), /return "chat"; \}; \/\/ v2\.46/);
});
