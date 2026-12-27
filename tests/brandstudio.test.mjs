import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
test("Brand Studio has one tool per brand item and the AI accepts its purposes", () => {
  const bs = read("public/js/business/brandstudio.js");
  for (const id of ["logo", "letterhead", "card", "stamp", "flyer", "social", "ad"]) assert.match(bs, new RegExp(`id: "${id}"`));
  const ai = read("src/v2/server/business-ai.mjs");
  assert.match(ai, /"brand-item"/); assert.match(ai, /"brand-questions"/);
});
test("the Business view routes the coach and every make-* tool", () => {
  const v = read("public/js/views/business.js");
  assert.match(v, /coach:async/); assert.match(v, /isBrandItem\(page\)/); assert.match(v, /identity:async\(\)=>\{await brandDetails\(/); assert.match(v, /marketing:async\(\)=>/);
  assert.doesNotMatch(read("src/v2/server/business.mjs"), /Self-employed accounts/);
});
test("the share card and page copy carry the new positioning", () => {
  assert.match(read("src/settings.js"), /tell Simrah what you need, and get it done/); // v3.4 the words travel with the card
  assert.match(read("public/manifest.webmanifest"), /Ask\. Create\. Done\./);
});
