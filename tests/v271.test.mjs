// v2.71: the approved Administration merges (ADMIN_AUDIT.md). One Plans & prices screen, a person's allowance,
// pathway and uploads as tabs in Users, one Requests list, the retired Admin-home panels, and a fix for styles that
// stayed old after an update (the offline copy of a ?v= file was never checked).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const { areaOfPage } = await import("../src/adminAccess.js");

test("Plans & prices is one tab group, each tab in the area that owns its prices", () => {
  const tabs = read("public/js/adminTabs.js");
  assert.match(tabs, /id: "plans", title: "Plans & prices"/);
  for (const p of ["/admin/plans", "/admin/plans/business", "/admin/plans/research"]) assert.ok(tabs.includes(`["${p}"`), p);
  assert.equal(areaOfPage("/admin/plans"), "app");
  assert.equal(areaOfPage("/admin/plans/business"), "business");
  assert.equal(areaOfPage("/admin/plans/research"), "research");
  assert.match(tabs, /\["\/admin\/settings", "Settings"\]/);
  const main = read("public/js/main.js");
  assert.ok(main.indexOf('"/admin/plans/research"') < main.indexOf('["/admin/plans",'), "the longer addresses come first");
  assert.match(main, /only: "learner"/); assert.match(main, /only: "business"/); assert.match(main, /only: "plans"/);
});

test("a person's allowance, pathway and uploads are tabs of the person; Requests is one list", () => {
  const panel = read("public/js/views/adminLearner.js");
  for (const t of ['box("Allowance", later("allowance"))', 'box("Pathway", later("pathway"))', 'box("Files they uploaded", later("uploads"))']) assert.ok(panel.includes(t), t);
  assert.match(panel, /\/api\/admin\/uploads\?user=/);
  const tabs = read("public/js/adminTabs.js");
  assert.ok(tabs.includes('["/admin/requests", "Requests"]'));
  assert.ok(!tabs.includes('"/admin/allowances", "Allowances"'), "allowances left the People tabs");
  assert.equal(areaOfPage("/admin/requests"), "people");
  const req = read("public/js/views/adminRequests.js");
  for (const api of ["/api/admin/quota", "/api/admin/recovery", "/api/admin/support"]) assert.ok(req.includes(api), api);
});

test("the retired Admin-home panels are gone, and invitations live beside the sign-up setting", () => {
  const home = read("public/js/views/admin.js");
  assert.ok(!home.includes('"Invitations"'));
  assert.ok(!home.includes("Link preview card"));
  assert.ok(!home.includes("/api/admin/ai-usage/clear-others"));
  const settings = read("public/js/views/adminSettings.js");
  assert.match(settings, /d\.signup === "invite" \? inviteRow\(\)/);
  assert.match(settings, /\/api\/admin\/invites/);
});

test("a ?v= file is checked against its path's fingerprint, so an old offline copy can't stay", () => {
  const sw = read("public/sw.js");
  assert.match(sw, /knownHashes\?\.\[key\] \|\| knownHashes\?\.\[key\.split\("\?"\)\[0\]\]/);
  assert.match(sw, /if \(saved && savedHash && hash && savedHash === hash\)/);
  assert.match(read("public/js/views/chat.js"), /chat\.css\?v=\$\{encodeURIComponent\(state\.config\?\.version/);
});

test("the quick start asks a secondary-school learner JSS, SS or IJMB, and IJMB saves the IJMB class and exam", async () => {
  const start = read("public/js/views/start.js");
  assert.match(start, /\["ijmb", "IJMB", "A-Level after SS 3"\]/);
  assert.match(start, /ijmb: \{ schoolClass: "IJMB A-Level \(after SS 3\)", exams: \["IJMB"\] \}/);
  const profile = read("src/engine/profile.js");
  assert.ok(profile.includes('"IJMB A-Level (after SS 3)"') && profile.includes('"IJMB"]'), "the profile accepts the IJMB class and exam");
});
