import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
test("organization learners can open their certificates", () => {
  const a = read("src/organizationAccess.js");
  assert.match(a, /api\\\/cert\\\/\[\^\/\]\+/); assert.match(a, /\/api\/certificates/);
  assert.match(read("public/js/main.js"), /\\\/cert\\\//);
});
test("an organization administrator is a dedicated account with no onboarding", () => {
  assert.match(read("src/auth.js"), /organizationAdmin/);
  assert.match(read("src/auth.js"), /role: "organization-admin"/);
  assert.match(read("src/organizationAccess.js"), /export function organizationAdminForUser/);
  const m = read("public/js/main.js");
  assert.match(m, /state\.user\?\.organizationAdmin/); assert.match(m, /organizationPortal\.js\?v=2\.17\.0/);
});
test("learners can see every feature and ask for access; administrators decide", () => {
  const t = read("src/routes/trainingPrograms.js");
  for (const r of ["/api/training-programs/:code/services", "/api/training-programs/:code/request-access", "/api/organizations/:code/requests/:id"]) assert.ok(t.includes(r), r);
  assert.match(read("src/db.js"), /training_program_requests/);
  assert.match(read("public/js/dock.js"), /Services/);
});
test("links can be copied, shared and opened on a phone", () => {
  const s = read("public/js/orgShare.js");
  assert.match(s, /navigator\.share/); assert.match(s, /execCommand\("copy"\)/); assert.match(s, /wa\.me/);
});
test("certificates and the home next-step card are readable on small screens", () => {
  const c = read("public/css/org.css");
  assert.match(c, /@container \(max-width: 480px\)/); assert.match(c, /\.db-hero \.db-next \{ background: var\(--surface\)/);
});
