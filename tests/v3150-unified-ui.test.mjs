// 3.15 Phase 8: unified navigation between Chat, Work and Coding Agent, coding project status/history sheet, mobile CSS and PWA preservation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("Chat project bar renders its buttons and opens a shared project by URL", () => {
  const chat = read("public/js/views/chat.js");
  assert.match(chat, /const codeProjBar = [^\n]*h\("div", \{ class: "ch-projbar", hidden: true \}, codeProjBtn, codeDlBtn\)/, "project bar contains both its project button and download button");
  assert.match(chat, /const wantProject = !envOverride \? new URLSearchParams\(location\.search\)\.get\("project"\)/);
  assert.match(chat, /api\.get\(`\/api\/projects\/\$\{encodeURIComponent\(wantProject\)\}`\)/);
  assert.match(chat, /setCodeProject\(r\.project\)/);
  assert.match(chat, /u\.searchParams\.delete\("project"\)/);
});

test("Chat and SIMCODE share navigation and Work/Coding Agent continue actions", () => {
  const chat = read("public/js/views/chat.js");
  const studio = read("public/js/views/codeStudio.js");
  assert.match(chat, /Continue in Work/);
  assert.match(chat, /openJobs\(\)/);
  assert.match(chat, /Open in SIMCODE/);
  assert.match(chat, /\/code-studio\?project=\$\{encodeURIComponent\(p\.id\)\}/);
  assert.match(chat, /Continue in Coding Agent/);
  assert.match(chat, /go\(`\/code-studio\?project=\$\{encodeURIComponent\(convo\.codeProject\.id\)\}`\)/);
  assert.match(studio, /href: `\/chat\?project=\$\{encodeURIComponent\(p\.serverId\)\}`/);
  assert.match(studio, /Open in Chat/);
});

test("coding workspace project sheet exposes status, pending diff/changes, version history and download", () => {
  const studio = read("public/js/views/codeStudio.js");
  assert.match(studio, /import \{ h, icon, sheet, toast \} from "\.\.\/ui\.js"/);
  assert.match(studio, /import \{ fetchProjectZip \} from "\.\.\/chat\/projectChat\.js"/);
  assert.match(studio, /const openProjectSheet = async \(\) =>/);
  assert.match(studio, /changesBetween\(p\.files, p\.serverBaseline \|\| \{\}\)/);
  assert.match(studio, /Pending changes/);
  assert.match(studio, /Version history/);
  assert.match(studio, /Account sync/);
  assert.match(studio, /Download ZIP/);
  assert.match(studio, /\/archive\?version=\$\{v\.version\}/);
  assert.match(studio, /Check for updates/);
  assert.match(studio, /const projectBtn = h\("button", \{ type: "button", class: "btn soft small"/);
  assert.match(studio, /projectBtn, addBtn/);
  assert.match(studio, /static PHP\/JavaScript\/composer diagnostics are available from Simrah's project tool in Chat/);
});

test("mobile and PWA safeguards: project bar wraps without overflow, responsive rules and service worker intact", () => {
  const css = read("public/css/chat.css");
  assert.match(css, /\.ch-projbar \{[^}]*flex-wrap: wrap/);
  assert.match(css, /\.ch-projbar \{[^}]*max-width: 100%/);
  assert.match(css, /\.ch-proj \{[^}]*min-width: 0/);
  assert.match(css, /@media \(max-width: 520px\) \{ \.ch-proj \{ font-size: 12px; padding: 5px 10px; \} \}/);
  assert.match(css, /@media \(max-width: 520px\) \{ \.ch-tools button\.lbl:not\(\.keep\)/, "existing mobile tool buttons still collapse to icons");
  assert.equal(existsSync(new URL("../public/sw.js", import.meta.url)), true);
  assert.equal(existsSync(new URL("../public/manifest.webmanifest", import.meta.url)), true);
  const manifest = JSON.parse(read("public/manifest.webmanifest"));
  assert.equal(manifest.display, "standalone"); assert.equal(manifest.start_url, "/?source=app");
  const sw = read("public/sw.js");
  assert.match(sw, /lwm-shell-/); assert.match(sw, /__VERSION__/);
  assert.ok(sw.includes("outboxSend.js"), "offline outbox replay remains wired");
});