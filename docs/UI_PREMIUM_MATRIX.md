# Simrah premium mobile UI/UX — feature-preservation matrix

Baseline for the 3.16.1 premium mobile UI/UX track (Section 16 of `docs/SIMRAH_UI_UX_SPEC.md`).
The redesign is additive: **no route, navigation destination, permission, feature flag, API contract or data source
was removed, renamed or hidden**. The client route table in `public/js/main.js` remains the single source of truth
(405 registered route entries at audit time, including aliases/parameterised paths).

## Environments and their navigation identity

| Environment | Shell / navigation | Route owner (`found.opts.tab` in `main.js`) | Primary destinations (unchanged) | Secondary destinations (unchanged) |
|---|---|---|---|---|
| Learner / School | Desktop: `sideNav`; Mobile: `dock` (Home · Chat · Deen/Faith · Apps · Docs · Me) + contextual sheets; topbar with contextual back/title/actions | `home`, `library`, `school`, `ijmb`, `records`, `solve`, `focus`, `grow`, `career`, `library`/`reads`/`encyclopedia`/`news`, `studio`, `apps`, `chat`, `me` | Home, Chat, Library/Courses, School hub / IJMB, Study records, Solve, Projects, Profile | Deen/Faith, Docs, Apps, Studio, Grow/Career tools, Library readers, Player, Recall/Gizmo, Chef, Health/Law/Helpers, games/translate/identify, promotion, CV, circles, modules, admin (admins only) |
| My Deen | Same shell with Deen route tab + gold tone; Qur'an shortcut FAB | `deen` (60 routes: Qur'an, hadith, Ramadan, Deen Academy/School, knowledge, together, library) | `dock` Deen place, Deen home, Qur'an, Deen Academy | Ramadan, tasbih/azkar, qibla, knowledge lessons, Deen Library, Usrah/Together |
| My Faith | Same shell with Faith tab | `faith` (28 routes) | `dock` Faith place, Faith home, Bible reader | Plans, marks, prayer, search |
| Business | Own shell `.bw` + `.bw-nav` (retains Adire identity, gold/indigo accent, Business header/chat/tools) | `business` (`/business`, `/business/:page`, `/business/chat`) + `awayBar("business")` when outside | Business home, business tools/dashboard, Business Chat, Profile | All business sub-pages/tools (`/business/:page`), allowed Simrah features via feature hub, My Deen when allowed |
| Academic Research | Own shell `researchShell` + `rw-tray` / project tabs + hosted research frame | `research` (19 routes) | Chat, Projects, Research home, Discover, Lab, Docs (provided apps), Tools | Setup/profile, Simrah hosted frame, SimGrab, journey, resources, plans, critique, humanize, plagiarism, gaps, per-project Plan/Library/Write/Analyse/Simrah |
| Organization programme | Short organization nav (`.organization-tabbar` / org `places()` bar) | `organization`, `services` (`/p/:code`, `/p/:code/services`) | Home, Courses/IJMB, Services, AI credit, Profile | Organization admin workspace (`/o/:code`), allowed library/record/cert routes |
| Organization Admin | Organization workspace (`/o/:code` + org admin pages), own permission checks | `organization` | Org home/dashboard and allowed org workflows | Organization-only routes guarded by `organizationPathAllowed` |
| Super Admin | Learner shell + Administration routes/tabs (`adminTabs.js`: Monitor, People, Simrah, App, Plans, Developer) + archived Architecture & Workflow Control Centre | `grow`/`admin` (routes under `/admin/*`, `/admin/architecture`) | Administration home, Monitor, People, Simrah, App, Plans, Developer; Architecture & Workflows | Every existing admin tab (see `public/js/adminTabs.js` `ADMIN_TAB_GROUPS`) and admin area permissions (`src/adminAccess.js`) |
| Public / auth | Bare layout on `/login`, `/join`, `/research/*login|join`, `/business/*login|join`, `/forgot`, `/reset/:token`, landing at `/` | `public` (11 routes) + landing | Sign-in/join/forgot/reset, landing | Landing app list, plans, install, guide, android |

## Core capability preservation

| Capability | Existing location/owner | Premium UI change | Preservation check |
|---|---|---|---|
| Ordinary Simrah chat + composer + files/voice | `/chat`, `views/chat.js`, `chat.css` | Composer surface/motion polish, status text restrained, touch sizes; no behavior change | Route/JS untouched except CSS; chat tests + browser |
| Projects, conversations, agent selector, tasks/activity, Project Library | `/projects`, `/projects/:id/:tab`, `views/projects.js`, `projects.css` | Touch targets ≥44px for primary controls, safer wrap/tables, radii/elevation tokens | Same routes/API/JS; Projects HTTP/UI tests + browser |
| Work / Coding / SIMCODE / Research / Data / Document / Creative | Existing engines and routes (`/simcode`, `/research`, `/docs`, `/studio`, project tools) | Not removed; shared tokens apply; shell only | Route inventory + existing suites |
| Deen Academy, Qur'an, hadith, Islamic Library | `/deen/*`, Deen views/CSS | Shared shell/token polish only; gold identity untouched | Existing Deen tests + route inventory |
| Library/books/PDF/Word readers/save/download/share | `/library`, `/library/books`, `/open`, `/player`, `docs/*` | Reader/table/code overflow and touch refinements | Existing reader tests + browser |
| Business tools, dashboard, chat, Adire identity | `/business/*`, `business.css`, `business-v3.css` | No identity change; premium layer only adds safe-area/touch hygiene and shared tokens; browser checks | Business views/CSS untouched |
| Research Agent/projects/tools | `/research/*`, `researchShell.js`, `research*.css`, `researchChat` | Shared tokens; research shell untouched (its own tray/identity) | Existing research tests |
| Super Admin Architecture & Workflow Control Centre + all admin tabs | `/admin/*`, `adminArchitecture.js`, `adminTabs.js`, `adminAccess.js` | Shared card/table/button/input touch polish via `projects.css` + premium layer | Admin HTTP/UI tests + browser |
| Auth, permissions, feature flags, offline/PWA, notifications, updates | `src/routes/auth*`, `appSwitches.js`, `dock.js` (`hrefOn`, `on`, `places`), service worker | No change to guards/flags/routes; `data-env` attribute is presentational only | Existing auth/feature/PWA tests |

## Shared components reused (no second design system)

- Existing token base in `public/css/app.css` (`--bg`, `--surface`, `--surface-2`, `--border`, `--text`, `--muted`,
  `--primary`, `--accent`, semantic softs, radii, shadows) and the final-layer convention of `makeover.css`
  (`--mo-*` motion/elevation tokens).
- `public/js/ui.js` primitives: `h`, `icon`, `toast`, `modal`, `sheet`, `confirmDialog`, `skeleton`, scenes.
- `public/js/dock.js` (`places`, `dock`, `sideNav`, tray/More sheets), `public/js/main.js` shell
  (`topbar`, `sectionTabs`, `tabbar`, `setTitle`), `public/js/sections.js` contextual tabs.
- Environment shells: `views/business.js` + `business*.css`, `views/researchShell.js` + `research*.css`,
  `views/adminArchitecture.js` + `projects.css`, `views/projects.js` + `projects.css`, `views/chat.js` + `chat.css`.

## Known pre-existing issues recorded (not introduced by this work)

- Legacy tests that call `rmSync` on a Windows temp dir can report a file-level EPERM cleanup failure; their inner
  tests pass.
- `[one chat] oneChat is not defined` appears in server startup logs (pre-existing, unrelated).
- The mobile app's "Home" first tab differs by learner type by design (`growHome` in `dock.js`); unchanged.

## Change log for this track

- Added the Section 16 specification text to this working tree (`docs/SIMRAH_UI_UX_SPEC.md`, already on `main`).
- Added `public/css/premium.css` as the last-loaded additive layer (tokens, shell, dock/tray, sheets, shared
  components, motion/reduced-motion, touch/safe-area, environment-safe overrides).
- `public/js/main.js`: sets `document.documentElement.dataset.env` per rendered route for environment-aware polish.
- `public/js/dock.js`: keyboard focus trap inside the More tray, swipe-down dismissal (supplementary; scrim, Escape
  and buttons remain), safe-area/sheet polish hooks.
- `public/js/ui.js`: not changed — the existing `dialogOpened()` already adds the single `aria-hidden` `.modal-grip`
  (verified live); premium CSS styles it for mobile bottom sheets.
- `public/css/projects.css`, `public/css/chat.css`: targeted touch-target, wrap, radius and composer polish; no
  functional selectors removed.
- Navigation destinations were not moved, renamed or hidden; every previous destination remains reachable.
- Mobile pass follow-up: Chat side panel ("Your chats and menu" → Go to) now includes **Projects** when the feature
  is on; composer controls and side-panel destinations raised to 44px touch targets; topbar actions restored to
  42px at ≤360px after verifying they still fit 320px. Verified live at 320×640, 360×800, 393×873, 430×932,
  768×1024 and landscape 640×360 with zero horizontal overflow.
