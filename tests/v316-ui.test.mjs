// 3.16 UI/UX slices: Projects workspace, agent selector, Project Library, tasks/activity, admin architecture centre,
// shared navigation and mobile/accessibility safeguards. Static/source verification (browser E2E is separate).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("Projects workspace covers landing, project tabs, persistent chats with agent selector and streaming", () => {
  const main = read("public/js/main.js");
  assert.match(main, /\["\/projects", \(\) => import\("\.\/views\/projects\.js"\)/);
  assert.match(main, /\["\/projects\/:id", /);
  assert.match(main, /\["\/projects\/:id\/:tab", /);
  assert.match(main, /\["\/admin\/architecture", /);
  const view = read("public/js/views/projects.js");
  assert.match(view, /const TABS = \[\["overview", "Overview", "book"\], \["chats", "Chats", "chat"\], \["library", "Library", "folder"\], \["tasks", "Tasks", "check"\], \["activity", "Activity", "history"\], \["settings", "Settings", "sliders"\]\]/);
  for (const label of ["New project", "Start your first project", "Start the conversation", "Recent conversations", "Active and recent tasks", "Recent library files", "Recent activity", "No tasks recorded yet", "Archive and deletion"]) assert.ok(view.includes(label), label);
  // agent selector: Automatic default, enabled agents only from API, manual indicator and return to automatic
  assert.match(view, /api\.get\(`\/api\/agents\?projectId=/);
  assert.match(view, /Automatic — Simrah chooses/);
  assert.match(view, /Manual: /);
  assert.match(view, /Use Automatic/);
  assert.match(view, /agentSelect\.addEventListener\("change", \(\) => setAgent\(agentSelect\.value\)\)/);
  // persistent conversation operations and streaming endpoint
  assert.match(view, /\/api\/projects\/\$\{encodeURIComponent\(id\)\}\/conversations\/\$\{encodeURIComponent\(c\.id\)\}\/messages\/stream/);
  assert.match(view, /abort\(\)/);
  assert.match(view, /errBox|never lose the person's message/);
  assert.match(view, /New chat/);
  assert.match(view, /Rename conversation/);
  assert.match(view, /Delete conversation/);
  // mobile-friendly composer: Enter sends, Shift+Enter newline, textarea aria-label, attach control
  assert.match(view, /"aria-label": "Message"/);
  assert.match(view, /e\.key === "Enter" && !e\.shiftKey/);
  assert.match(view, /"aria-label": "Attach files"/);
});

test("Project Library UI exposes real file operations, previews, versions, uploads/imports, folders and selection", () => {
  const view = read("public/js/views/projects.js");
  for (const label of ["Search the Library", "New folder", "Upload files", "Import ZIP/TAR.GZ", "Export ZIP", "Download selected ZIP", "All files", "Preview isn't available", "Extract text", "Read with AI", "Versions of", "Restore", "Rename file", "Move file", "Copy file", "Delete this file?"]) assert.ok(view.includes(label), label);
  assert.match(view, /api\.get\(`\/api\/projects\/\$\{encodeURIComponent\(id\)\}\/library\?/);
  assert.match(view, /library\/upload\?/);
  assert.match(view, /library\/import\?/);
  assert.match(view, /library\/export/);
  assert.match(view, /library\/\$\{encodeURIComponent\(it\.id\)\}\/versions/);
  assert.match(view, /library\/\$\{encodeURIComponent\(item\.id\)\}\/extract/);
  assert.match(view, /download\?inline=1/);
  assert.match(view, /iframe/);
  assert.match(view, /extChip/);
  assert.match(view, /Processing…/);
});

test("admin architecture control centre has real draft/publish/rollback, provider safety, agents, tools and workflow views", () => {
  const view = read("public/js/views/adminArchitecture.js");
  const tabs = read("public/js/adminTabs.js");
  const admin = read("public/js/views/admin.js");
  assert.match(tabs, /\["\/admin\/architecture", "Architecture"\]/);
  assert.match(admin, /linkCard\("\/admin\/architecture"/);
  assert.match(view, /api\.get\("\/api\/admin\/architecture"/);
  assert.match(view, /api\.put\("\/api\/admin\/architecture\/agents"/);
  assert.match(view, /architecture\/agents\/publish/);
  assert.match(view, /architecture\/agents\/discard/);
  assert.match(view, /architecture\/agents\/rollback/);
  for (const label of ["Providers and models", "Keys are never returned to the browser", "Agents", "Register agent", "Save to draft", "Publish draft", "Discard draft", "Orchestration, routing and workflow", "Tools and skills registry", "Configuration versions", "Roll back", "Tool permissions", "Execution limits and routing", "Policies, budgets and observability"]) assert.ok(view.includes(label), label);
  // secrets masked (only boolean hasKey rendered, never key values); no fake decorative actions
  assert.match(view, /API key stored \(hidden\)/);
  assert.ok(!/apiKey\s*:/.test(view));
});

test("shared navigation, chat entry, responsive CSS, focus states and PWA integrity", () => {
  const dock = read("public/js/dock.js");
  const chat = read("public/js/views/chat.js");
  assert.match(dock, /id: "projects", href: "\/projects"/);
  assert.match(chat, /Open in Projects/);
  assert.match(chat, /Continue in a Project/);
  assert.match(chat, /\/api\/projects\/from-chat/);
  assert.match(chat, /href: "\/projects", "data-link": "",\s*\}, icon\("folder"\), "Open Projects"\)|href: "\/projects", "data-link": "" \}, icon\("folder"\), "Open Projects"/);
  const css = read("public/css/projects.css");
  assert.match(css, /\.prj-main button:focus-visible/);
  assert.match(css, /@media \(min-width: 900px\)/);
  assert.match(css, /@media \(max-width: 899px\)/);
  assert.match(css, /overflow-x: auto/);
  assert.match(css, /min-height: 40px/);
  assert.match(css, /var\(--primary\)/);
  assert.match(css, /\.prj-chip\.ok\b/);
  assert.equal(existsSync(new URL("../public/manifest.webmanifest", import.meta.url)), true);
  const manifest = JSON.parse(read("public/manifest.webmanifest"));
  assert.equal(manifest.display, "standalone");
  const sw = read("public/sw.js");
  assert.match(sw, /__VERSION__/); assert.ok(sw.includes("outboxSend.js"));
});
