// v2.45.3 an administrator puts every phone on the newest version immediately.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the server answers the update long-poll as soon as an update is forced or a new version starts", () => {
  const r = read("src/routes.js");
  assert.match(r, /router\.get\("\/api\/version\/wait"/);
  assert.match(r, /if \(\(at && at > since\) \|\| \(have && have !== VERSION\)\) break;/);
  assert.match(r, /Date\.now\(\) \+ 25_000/);
  assert.match(read("src/app.v1.99.14.js"), /"X-App-Version": VERSION, "X-Refresh-At": refreshAt\(\) \|\| ""/);
});

test("open apps wait for updates, read them from every answer, and show Updating Simrah", () => {
  const m = read("public/js/main.js");
  assert.match(m, /async function waitForUpdates\(\)/);
  assert.match(m, /\/api\/version\/wait\?since=/);
  assert.match(m, /addEventListener\("simrah:server"/);
  assert.match(m, /"Updating Simrah"/);
  assert.match(m, /localStorage\.setItem\("refresh-seen", "0"\)/); // a phone that never saw one still gets the first
  assert.match(read("public/js/api.js"), /new CustomEvent\("simrah:server"/);
});

test("Administration has Update everyone now, which spares the admin's own screen", () => {
  const a = read("public/js/views/adminControl.js");
  assert.match(a, /"Update everyone now"/);
  assert.match(a, /localStorage\.setItem\("refresh-seen", "9999"\)/);
});
