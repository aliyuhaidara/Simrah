// 3.16.1 premium mobile UI/UX regression tests: design tokens, final-layer loading order, environment-aware shell,
// mobile dock/tray interactions, sheet grip, touch targets/safe areas, reduced motion and feature-preservation guards.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { environmentOf } from "../public/js/shellEnv.js";

const rd = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("premium design layer is loaded last and defines consolidated tokens, safe areas and reduced motion", () => {
  const index = rd("public/index.html");
  const premiumAt = index.indexOf("/css/premium.css");
  assert.ok(premiumAt > 0, "premium stylesheet is linked");
  assert.ok(premiumAt > index.indexOf("/css/makeover.css"), "premium layer loads after makeover");
  assert.ok(premiumAt > index.indexOf("/css/fine.css"), "premium layer loads after fine");
  assert.ok(premiumAt < index.indexOf("{{PRELOAD}}"), "premium layer is part of the initial stylesheet order");
  const css = rd("public/css/premium.css");
  for (const token of ["--pr-space-1", "--pr-text-base", "--pr-tap: 44px", "--pr-radius-lg", "--pr-dur-2", "--pr-ease", "--pr-spring", "--pr-safe-t", "--pr-safe-b", "--pr-warning", "--pr-danger", "--pr-shadow-2"]) assert.ok(css.includes(token), token);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /:root\[data-lite\][\s\S]*transition-duration:\s*\.001ms/);
  assert.match(css, /env\(safe-area-inset-bottom/);
  assert.match(css, /forced-colors:\s*active/);
  assert.match(css, /dock-btn\.active::after/, "active navigation has shape/indicator, not colour alone");
  assert.match(css, /html\.kb-open \.dock-root/, "keyboard open hides the dock so it cannot overlap the composer");
});

test("environment tag is presentational and maps each environment for shared premium polish", () => {
  assert.equal(environmentOf("/home"), "learner");
  assert.equal(environmentOf("/admin/architecture"), "admin");
  assert.equal(environmentOf("/business/tools"), "business");
  assert.equal(environmentOf("/research/projects"), "research");
  assert.equal(environmentOf("/research/chat"), "research");
  assert.equal(environmentOf("/deen/quran"), "deen");
  assert.equal(environmentOf("/islamic/1"), "deen");
  assert.equal(environmentOf("/school"), "school");
  assert.equal(environmentOf("/ijmb"), "school");
  assert.equal(environmentOf("/p/abc"), "organization");
  assert.equal(environmentOf("/o/abc"), "organization");
  assert.equal(environmentOf("/faith", { tab: "faith" }), "faith");
  assert.equal(environmentOf("/login", { public: true }), "public");
  const main = rd("public/js/main.js");
  assert.match(main, /document\.documentElement\.dataset\.env = environmentOf\(pathname/);
  assert.match(main, /markEnvironment\(url\.pathname, found\)/);
  // the tag must not be involved in routing/permission decisions
  assert.doesNotMatch(rd("public/js/shellEnv.js"), /fetch\(|api\.|state\.user|role/i);
});

test("mobile dock and More sheet: focus trap, swipe dismissal and existing controls remain", () => {
  const dock = rd("public/js/dock.js");
  assert.match(dock, /e\.key === "Tab"/);
  assert.match(dock, /ring\[\(at < 0 \? 0 : at \+ \(e\.shiftKey \? -1 : 1\) \+ ring\.length\) % ring\.length\]\.focus\(\)/);
  assert.match(dock, /pointerdown[\s\S]*pointermove[\s\S]*pointerup/);
  assert.match(dock, /if \(dismiss\) close\(\{ focus: true \}\)/);
  assert.match(dock, /tray\.setAttribute\("aria-label", p\.label\)/);
  // supplementary swipe never replaces visible controls / Escape / scrim
  assert.match(dock, /e\.key === "Escape"/);
  assert.match(dock, /scrim\.addEventListener\("click", \(\) => close\(\)\)/);
  // every primary destination and More/Apps entry is still built
  for (const label of ['label: "Home"', 'label: "Chat"', 'label: "Apps"', 'label: "Profile"', 'label: "Docs"']) assert.ok(dock.includes(label), label);
});

test("shared sheet components include grip and retain dialog semantics; CSS gives mobile sheets safe-area and scroll containment", () => {
  const ui = rd("public/js/ui.js");
  // the shared dialogOpened() helper prepends one decorative grip for every modal()/sheet(); no duplicate markup is added
  assert.match(ui, /if \(dialog && !dialog\.querySelector\("\.modal-grip"\)\) dialog\.prepend\(h\("span", \{ class: "modal-grip", "aria-hidden": "true" \}\)\)/);
  assert.match(ui, /"aria-modal": "true"/);
  const css = rd("public/css/premium.css");
  assert.match(css, /\.modal \{ border-radius: 26px 26px 0 0;[\s\S]*?padding-bottom: calc\(16px \+ var\(--pr-safe-b\)\)/);
  assert.match(css, /\.modal-body \{ overflow-y: auto; overscroll-behavior: contain/);
});

test("Chat side panel navigation includes Projects when the feature is on", () => {
  const chat = rd("public/js/views/chat.js");
  assert.match(chat, /state\.config\?\.features\?\.projects !== false \? \[\["folder", "Projects", "\/projects"\]\] : \[\]/, "Projects is a first-class destination in the chat side panel");
  assert.match(chat, /h\("nav", \{ class: "ch-dplaces v245", "aria-label": "Go to" \}, PLACES\.map/);
});

test("core screens keep touch targets and wrap long content without changing routes or APIs", () => {
  const projects = rd("public/css/projects.css");
  assert.match(projects, /\.prj-btn, \.prj-input, \.prj-select \{ min-height: 44px/);
  assert.match(projects, /\.prj-tabs a \{ min-height: 44px/);
  assert.match(projects, /overflow-wrap: anywhere/);
  assert.match(projects, /-webkit-overflow-scrolling: touch/);
  const chat = rd("public/css/chat.css");
  assert.match(chat, /\.ch-box \{ border-radius: 24px/);
  assert.match(chat, /\.ch-plus, \.ch-mic, \.ch-send \{ width: 44px; height: 44px; \}/);
  assert.match(chat, /\.ch-status \{ background: none !important/);
  const projectsJs = rd("public/js/views/projects.js");
  assert.match(projectsJs, /projects\.css\?v=3\.16\.1/);
  // business identity is untouched: business CSS was not edited by this layer
  assert.ok(existsSync(new URL("../public/css/business.css", import.meta.url)));
  const premium = rd("public/css/premium.css");
  assert.doesNotMatch(premium, /\.bw\s*\{[^}]*--bw-accent/, "Adire business accent is not overridden");
  assert.doesNotMatch(premium, /--bw-accent\s*:/, "Adire business accent token is not redefined");
});

test("feature-preservation matrix exists and key destinations across environments remain registered", () => {
  assert.ok(existsSync(new URL("../docs/UI_PREMIUM_MATRIX.md", import.meta.url)));
  const matrix = rd("docs/UI_PREMIUM_MATRIX.md");
  for (const env of ["Learner / School", "My Deen", "My Faith", "Business", "Academic Research", "Organization", "Super Admin"]) assert.ok(matrix.includes(env), env);
  const main = rd("public/js/main.js");
  for (const route of ['"/projects"', '"/chat"', '"/library"', '"/deen"', '"/school"', '"/research"', '"/business"', '"/admin/architecture"', '"/faith"', '"/open"', '"/player"', '"/simrah"', '"/docs"']) assert.ok(main.includes(route), route);
  assert.match(rd("src/routes/agents.js"), /"\/api\/admin\/workflows"/, "admin workflows route remains");
  // Section 16 spec present in the working tree
  assert.match(rd("docs/SIMRAH_UI_UX_SPEC.md"), /#+ 16\.\s+Premium mobile experience/);
});

test("premium CSS respects light/dark themes and avoids heavy blur/gradient effects in the new layer", () => {
  const css = rd("public/css/premium.css");
  assert.match(css, /prefers-color-scheme:\s*dark/);
  assert.match(css, /:root\[data-theme="dark"\]/);
  assert.ok(!/backdrop-filter:\s*blur\((?:[2-9]\d|\d{3,})px\)/.test(css), "no heavy blur in the premium layer");
  assert.ok((css.match(/linear-gradient\(/g) || []).length === 0, "no new decorative gradients in the premium layer");
});
