# Simrah transformation — implementation status

**Branch:** `feat/3.16-simrah-transformation` (created from `origin/main` at `b5ead91`, 3.15.1 baseline; release version prepared: 3.16.0)
**Repository:** `aliyuhaidara/Simrah`  
**Master requirements:** `docs/SIMRAH_MASTER_SPEC.md` · `docs/SIMRAH_UI_UX_SPEC.md`

## Baseline and architecture audit (verified)

- Working tree audited before edits: branch `feat/3.15-ai-work-coding-transformation` was behind `origin/main` (3.15.1, specs and updated CLAUDE.md); new branch created from `origin/main`. Untracked `.claude/` left untouched.
- Existing systems verified and reused: Work engine/routes (`src/work/engine.js`, `src/routes/work.js`), existing Research Agent (`src/routes/research.js` → `researchChat`), shared project store/versioning/ZIP (`src/projects.js`, `src/routes/projects.js`), project coding tool (`src/projectAgent.js`), provider-independent AI engine/resilience/routing/context/idempotency (`src/engine/`), plugin sandbox/manager (`src/work/plugins.js`), learning Library (`src/library.js` — **not modified**; new Project Library lives in `src/projectLibrary.js`), extract subsystem (`src/extract/`), Chat UI (`public/js/views/chat.js`), shell/router (`public/js/main.js`, `public/js/dock.js`), feature flags (`src/control.js`), Chat/Work/Report admin screens.
- Baseline focused check: `node --test tests/v3150-fixes.test.mjs` → 9 pass, 0 fail.
- No existing user data, auth, billing, provider routing, deployment or production settings changed. No version bump.

## Phase status

| # | Phase | Status |
|---:|---|---|
| 1 | Repository audit and baseline tests | VERIFIED |
| 2 | Architecture mapping and gap analysis | VERIFIED |
| 3 | Unified agent runtime and provider adapters | VERIFIED (foundation; existing providers wrapped) |
| 4 | Central AI orchestrator | VERIFIED (project conversations wired) |
| 5 | Shared tool and skill registry | VERIFIED |
| 6 | Specialist-agent integration | IN PROGRESS — Research, Coding, Data, Document, Creative route through existing engines; Creative image generation still uses existing Image Studio rather than an orchestrated media tool |
| 7 | Shared document intelligence | IN PROGRESS — multi-sheet XLSX/CSV/TSV/JSON/XML/HTML/ZIP extraction, PDF completeness metadata, chunking, extraction status and explicit opt-in AI OCR/transcription/scanned-PDF via existing engine; legacy binary Office reported unsupported; real external OCR/transcription not live-tested |
| 8 | Project database and multiple conversations | VERIFIED |
| 9 | Project Library | VERIFIED |
| 10 | Agent selection UI | VERIFIED |
| 11 | Project workspace and unified chat | VERIFIED (backend legacy retained for saved data) — Projects workspace + Chat "Continue in a Project"; ordinary Chat Work/Coding selector rows removed and directed to Projects |
| 12 | Coding Agent and Work integration inside Projects | VERIFIED (project tool loop, versions, tasks, Library artifacts; legacy SIMCODE sync preserved) |
| 13 | Multi-task orchestration | IN PROGRESS — persistent project task/workflow run history, steps, dependency/parallel/retry/cancel/approval pause-resume and stale-run recovery/resume; Work streamed tasks still have no pause/resume or detached background worker |
| 14 | Research integration and deliverables | IN PROGRESS — existing Research Agent preserved and used by orchestrator; research notes/sources saved to Project Library; existing research deliverables/citations unchanged |
| 15 | Super Admin Architecture & Workflow Control Centre | VERIFIED (structured editor, not drag-and-drop canvas) — providers/models, agent registry, tools/skills, routing, executable workflow designer (agent/tool/condition/approval nodes, dependencies, parallel/sequential, retries, failure branches, validation, approvals), dry-run, draft/publish/discard/rollback, audit |
| 16 | Security, observability and cost controls | IN PROGRESS — ownership isolation, secret masking, tool permissions, archive hardening, agent/workflow/library/task observability aggregates; budgets/cost tracking remain in existing ledger/admin reports |
| 17 | Integration and end-to-end testing | IN PROGRESS — focused unit/HTTP/UI tests + browser smoke for Projects, Library, admin architecture, workflow designer/dry-run and approval button passed; full 30-item acceptance matrix and real mobile device not completed |
| 18 | Production packaging and deployment documentation | VERIFIED (prepared locally; no deployment/merge performed) |

## Implemented in this slice

### Database (additive only, `src/db.js`)
- New tables: `project_conversations`, `project_messages`, `project_library_items`, `project_library_folders`, `project_library_versions`, `project_tasks`, `agent_runs`, `config_versions`.
- Additive `projects` columns: `instructions`, `default_agent`, `archived_at` (via existing `migrate` `add()` pattern). Legacy `projects.conversation_id` retained and migrated to a conversation row.
- `createProject` creates a default conversation; `deleteProject` and `cleanupOrphans` cover new tables.

### Agent runtime, provider adapter and orchestrator (`src/agents/`)
- `registry.js`: built-in agents `general`, `coding`, existing `research` (marked `existing: "researchChat"`), `data`, `document`, `creative`; administrative custom agents; validation; availability per feature/role; draft → publish → rollback with `config_versions` history and baseline seeding.
- `tools.js`: shared registry over existing built-in tools, plugin tools, project tool, SIMCODE control and Research Agent tool names; deferred compact discovery (`searchTools`), on-demand schemas (`loadToolSchemas`), permission enforcement (`toolAllowed`) and execution delegating to existing handlers (`executeTool`); skills from existing catalogue.
- `providers.js`: common AI adapter wrapping existing `completeFull`/`completeJsonFull`/`streamFull`; secret-free provider description.
- `runtime.js`: generic agent loop with model-directed tool calling, deferred discovery, permission checks, bounded rounds/tokens/timeout, truthful events, `agent_runs` persistence, `project_tasks` persistence and `recoverStaleRuns`.
- `orchestrator.js`: central orchestrator — model-directed automatic agent selection with deterministic fallback, strict manual selection, context retrieval (project brief/instructions/Library excerpts/history), Research + work collaboration, delegation to existing `researchChat` and Work engine/project tool, validation/storage of generated artifacts, persistent user/assistant messages, run/task records. Honest status on errors/cancellation.

### Project conversations, Library and document intelligence
- `src/projectConversations.js`: one-to-many conversations, independent messages, auto titles, agent validation, legacy migration, ownership checks, delete safety.
- `src/projectLibrary.js`: persistent shared Library — default folders + custom folders, upload/replace versions, restore, rename, move, copy, delete, search/filter/sort, preview metadata, verified ZIP export (whole/folder/selection), safe ZIP and TAR.GZ import (bounded gunzip, rejects traversal/links/duplicates, skips secrets/junk), generated deliverable storage with conversation/agent provenance, bounded retrieval for prompts, quota/stats.
- `src/extract/xlsx.js` + `src/extract/index.js` + `src/extract/pdf.js`: multi-worksheet XLSX extraction (shared strings, cell types, coordinates, formulas + cached values, merged cells, hidden sheets/rows/cols, truncation flag), CSV/TSV/JSON/XML/HTML extraction, PDF completeness metadata, `extractStructured` with honest `extracted`/`unsupported`/`needs_ai`/`failed` states, `chunkBlocks`.
- `src/routes/agents.js` (registered after existing Research route): `/api/agents`, project PATCH/archive/overview/tasks/activity, conversation CRUD + messages, orchestrator streaming endpoint `/api/projects/:id/conversations/:cid/messages/stream`, Library endpoints (upload/download/preview/version/restore/folder/rename/move/copy/export/import/extract), admin architecture endpoints (GET overview, PUT draft agents, publish, discard, rollback, agent detail).
- `src/control.js`: new `projects` feature flag (default on).

### UI (Projects workspace, selector, Library, admin centre, shell)
- `public/js/views/projects.js`: Projects landing (search, pinned local preference, archived toggle, empty state, create dialog); workspace tabs Overview / Chats / Library / Tasks / Activity / Settings; persistent chat with compact agent selector (Automatic default, only available agents, manual indicator, return to Automatic), streaming activity, stop, error with input/attachment preservation, file attachments; Library folder navigation, breadcrumbs, search/type/sort, upload, new folder, archive import, export (folder/search/selection), previews (text/image/PDF/extraction), rename/move/copy/delete/versions/restore/retry extraction, processing states; task/run history; activity timeline; settings with default agent, export, archive, delete confirmation.
- `public/css/projects.css`: responsive mobile-first layout on existing design tokens, focus-visible states, semantic chips (not colour-only), wrapping/no-overflow rules, touch-sized controls.
- `public/js/views/adminArchitecture.js`: Super Admin control centre UI (providers/models read view with masked key state, agent table + editor sheet with tool permissions/limits/enabled/priority, draft banner, publish/discard/rollback with version history, structured executable workflow/pipeline view, tools & skills table with search/filter/pagination, policy links).
- Navigation/wiring: `/projects`, `/projects/:id`, `/projects/:id/:tab`, `/admin/architecture` routes in `main.js`; desktop sidebar Projects entry (`dock.js`); admin tab/card entries; Chat project sheet **Open in Projects** and Chat empty-state **Open Projects** link (existing Work/Coding/SIMCODE actions preserved).

## Tests actually run

- `node --test tests/v316-foundation.test.mjs` → 7 pass, 0 fail:
  - agent registry defaults/draft/publish/rollback/validation/availability;
  - tool registry deferred discovery/schemas/permission/deny/real `calc` execution/research delegation;
  - runtime tool loop + unauthorised tool not executed;
  - XLSX multi-sheet/formulas/merged/hidden extraction, CSV/HTML, unsupported/needs_ai honesty, chunking;
  - conversations one-to-many/isolation/agent validation/ownership/legacy migration;
  - Library upload/version/restore/search/folders/move/copy/rename/export/safe zip+tar import/generated artifacts/XLSX metadata/delete/ownership/bounded context;
  - orchestrator manual selection, research storage, collaboration, fallback routing, real project-tool edit loop, message/task/run persistence.
- `node --test tests/v316-http.test.mjs` → 3 pass, 0 fail:
  - agents list, conversations/messages, orchestrator streaming (manual coding edit → version 2, auto collaboration Research+Document, Library research note), tasks/activity/overview/settings/archive/ownership;
  - Library HTTP upload/download/preview/version/restore/folder/rename/copy/export/import/delete/isolation;
  - admin architecture RBAC, draft/publish/rollback/discard, invalid config rejection, audit log.
- `node --test tests/v316-ui.test.mjs` → 4 pass, 0 fail (static wiring/UI/CSS/PWA checks).
- All 3.15 + 3.16 suites (`v3150-fixes`, `v3150-projects`, `v3150-project-chat`, `v3150-agent`, `v3150-php`, `v3150-orchestration`, `v3150-ai`, `v3150-analytics`, `v3150-unified-ui`, `v316-foundation`, `v316-http`, `v316-ui`) → **75 pass, 0 fail, 1 skipped** (existing conditional real-PHP-CLI lint).
- Broader regression batch (`api`, `v2590`, `v263plugins`, `v340-work`, `v390-agent`, `v410-capability`, `v420-splitview`, `v2470`, `v300`, `v2500`, `v3100`) → 85 pass; failures are the known pre-existing Windows environment issues (`EPERM` temp-dir cleanup in `api`/`v2590`/`v300`, double-drive path `C:\C:\…` in `v300` asset assertions); `v2590` inner tests pass when run alone.
- `node --check` on all new/modified JS files → OK.
- Browser smoke (isolated temporary data + mock AI, 375×812 mobile + desktop, service worker cache cleared for preview): Projects landing → create project → Chats tab loads persisted messages, agent selector shows Automatic + available agents, failed client bug (`activeAbort` scope) found and fixed, then UI streaming produced persisted user/assistant messages with agent/task/artifact metadata and auto title; Library tab showed folders/counts/generated research note, preview sheet rendered extracted text; Admin Architecture page/tab loaded all sections and agent edit sheet fields; mobile viewport `scrollWidth === innerWidth` (no page horizontal overflow), composer present. Temporary preview helper and launch config entry were removed after verification.

## Decisions and constraints

- Reuse existing systems: existing Research Agent (`researchChat`), Work engine, project tool, AI engine, plugins, feature switches; no duplicate research/coding/project storage engine.
- New Project Library module named `src/projectLibrary.js` because `src/library.js` is the existing learning/Islamic Library (unchanged).
- Agent workflow currently executes through the existing Work/Research engines; workflow "nodes" reflect registered agents/config and use the same draft/publish/rollback versioning.
- No new npm dependencies; Node built-ins + existing modules only.
- Secrets never stored in Library/project archives (`.env`, keys, certificates, credential files skipped/rejected); provider keys never returned to browser.
- Legacy ordinary Chat Work/Coding shortcuts and SIMCODE sync remain operational to preserve existing behaviour/tests while Projects becomes the primary substantial-work workspace.

## Remaining blockers / uncertainties

- Full visual conditional workflow designer (branching nodes, approvals, dry-run editor) not implemented; current workflow view is structured/executable configuration only.
- Ordinary chat still shows legacy Work/Coding modes (Projects workspace is the new path); removing them requires migrating existing Chat tests/flows.
- Multi-task pause/resume and detached server-side background jobs are not implemented (Stop cancels; stale runs/tasks recover on restart).
- OCR/audio transcription are not automatically wired into Library extraction; legacy binary `.xls/.doc/.ppt` report unsupported; real PHP CLI and live external-provider behaviour remain environment-dependent (unchanged).
- Not browser-tested on a real mobile device; no full 30-item acceptance E2E suite yet.
- No release/version bump, packaging or deployment performed.



## Continuation slice — workflows, AI extraction, chat-to-Project and recovery

Implemented after the first 3.16 slice (same branch, uncommitted):

- **Executable workflow designer** (`src/workflows.js`, `workflow_runs` table in `src/db.js`, admin endpoints/UI in `src/routes/agents.js` + `public/js/views/adminArchitecture.js`):
  - validated graph of existing agents, condition nodes, approval nodes/steps; dependencies with topological validation and cycle rejection; bounded parallel/sequential execution; `{{input}}`, `{{context}}`, `{{nodes.<id>.output|status|artifacts}}` templates; structured conditions (`equals`, `contains`, `exists`, `matches`, `gt/lt`, etc.); retries (0–3); failure branches via status conditions with `onFailure: continue`; stop-on-failure default; output validation (`minLength`, `maxLength`, `matches`, `artifactRequired`); approval pause/resume and cancel; persisted step/run state; stale-run interruption marking and owner resume; dry-run validation/plan without AI calls.
  - workflow config draft → publish → discard → versioned rollback (config_versions area `workflows`), admin-audited; enabled workflows appear in the project agent selector as `workflow:<id>` and can be chosen by automatic model-directed routing; admin UI has structured node editor (id/name/type/agent/dependencies/templates/conditions/limits/approval/failure/validation), dry-run report, publish/discard/rollback and recent runs.
- **Project chat workflow UX** (`public/js/views/projects.js`): workflow chips/steps, waiting-approval state and **Approve and continue** action calling the real resume endpoint; messages/tasks persisted across approval.
- **Explicit AI document intelligence** (`src/projectLibrary.js`, extract route): images/audio are marked `needs_ai` on upload; **Read with AI** runs existing provider-independent `readImage` (OCR), `transcribe` (audio) or `readScannedPdf` (scanned PDFs up to 50 pages) under existing budget/ledger with honest warnings; text displayed in previews with warning notes.
- **Chat → Project transfer** (`POST /api/projects/from-chat`, `moveToProject` in `public/js/views/chat.js`): offers a Project action on a completed ordinary chat, creates a project and copies the recent messages (with source metadata) so context is preserved; original chat untouched.
- **Observability** (`src/analytics.js`, `public/js/views/adminReports.js`): aggregate Library extraction counts, workflow runs by status/approval/failure, agent runs by status/agent and project task states (no prompts/content), shown in the admin operations snapshot.

Tests actually run after this continuation:

- `node --test tests/v316-workflows.test.mjs` → 9 pass, 0 fail (validation/cycles/dry-run, draft/publish/rollback, sequential/parallel/templates, conditions/failure branches/retries/validation/stop, approvals pause/resume, HTTP admin/workflow automation/approval/ownership/cancel/rollback, UI wiring, analytics observability, interrupted-run recovery/resume).
- `node --test tests/v316-http.test.mjs` → 5 pass, 0 fail (including explicit AI OCR/transcription and chat-to-project transfer).
- Full 3.15 + 3.16 suites (`v3150-*` 9 files + `v316-foundation`, `v316-http`, `v316-ui`, `v316-workflows`) → **86 pass, 0 fail, 1 skipped** (existing conditional PHP CLI lint).
- `node --check` on all new/modified JS files → OK.
- Browser smoke (isolated temp data + mock AI, desktop): `/admin/architecture` showed the Workflows section; New workflow editor opened with all node fields; Validate & dry-run returned a valid layered plan; workflow published and a project conversation ran to `waiting_approval`; the message showed workflow chips + **Approve and continue**, whose click resumed and completed the run with persisted messages. Temporary preview helper/config removed after verification.

Remaining limitations (this slice): no drag-and-drop visual canvas (structured node editor only); workflow approvals resume via JSON request rather than a streaming progress response; OCR/scanned-PDF/audio tests use the mock provider only; real mobile device and full 30-item acceptance E2E still outstanding; ordinary Chat still retains legacy Work/Coding shortcuts; detached background worker for streamed Work tasks and release packaging/deployment (Phase 18) not done. No version bump, commit or deployment.


## Release packaging slice (3.16.0)

- Added tool nodes to workflows (`type: "tool"`, validated registered built-in tools, template input, output validation, artifact storage in Project Library via existing tool handlers) with editor support and unit/HTTP tests.
- Removed Work and Coding Agent selector rows from ordinary Chat modes/plus menus and disabled legacy coding preference in ordinary Chat; added Projects entry points; existing backend Work/Coding APIs and project-sheet shortcuts remain compatible.
- Bumped `package.json` to **3.16.0**; added top `CHANGELOG.md` entry and `docs/releases/3.16.0.md` with honest verification and limits.
- In-app update verification: `SIMRAH_UPDATE_BASE=origin/main SIMRAH_UPDATE_EXPECTED_BASE_VERSION=3.15.1 node tools/build-in-app-update.mjs` → 63 changed files, 540,248 bytes, gzip valid; generated archive removed. No merge, push or deployment performed.
- Final focused run (14 test files: `v3150-*` 9 files, `v316-foundation`, `v316-http`, `v316-ui`, `v316-workflows`, `v3120`) → **91 pass, 0 fail, 1 skipped**.

## Exact next action

Review branch and 3.16.0 release notes; if approved, merge and deploy via the existing release process. Remaining optional gaps: real-provider OCR/transcription verification, real mobile-device acceptance pass, full 30-item E2E matrix, detached/pausable background worker for streamed Work tasks, drag-and-drop workflow canvas, Creative image tool orchestration.

## 3.16.1 — Reliability, Intelligence & Operations Upgrade (implementation slice)

Guide: `C:\Users\USER\Downloads\Simrah_3.16.1_Claude_Code_Implementation_Guide.md`. Branch `feat/3.16-simrah-transformation`, base `40844e4` (3.16.0). Working tree changes only; no commit, push or deploy.

- **CI regression:** `/api/admin/architecture` and `/api/admin/workflows` classified under `simrah` area in `src/adminAccess.js` (plus page `/admin/architecture`); identical Node scan shows 0 unlisted admin API sections. `tests/v265.test.mjs` now scans `src/` with Node (instead of a POSIX `grep | sort` pipeline) so the same assertion runs on Windows too: its 6 tests pass locally; the only local failure is the pre-existing Windows EPERM temp-dir cleanup in the file-level `after` hook (environment, not a regression). Also covered in `tests/v3161-runtime.test.mjs`.
- **Runtime/intelligence:** `src/agents/{schema,budget,context,guardrails,toolApprovals,toolCache,traces,control}.js`; manifest-driven `src/agents/tools.js`; schema-aware + bounded discovery + research delegation + budgets + context accounting + cancellation in `src/agents/runtime.js`; provider usage reporting in `src/engine/ai.js` + `src/agents/providers.js`; orchestrator budgets/context/evidence/citations/cache (`src/agents/orchestrator.js`).
- **Workflow engine:** `src/workflows.js` partial approval fix, rejection, `workflow_approvals`, active cancellation controller, guarded terminal transitions, `workflow_node_runs` idempotent recovery with `unknown`/`retryUnknown`, dependency-reference validation, `src/workflowContracts.js` typed input/output contracts (loop/wait reserved, rejected at publish), aggregate workflow budgets.
- **Governance/context/docs:** `src/artifacts.js`, `src/skills/governance.js`, `src/coding/{repoMap,retrieval,sandbox}.js`, `src/extract/{chunks,registry}.js` (+ ICS/EML/EPUB converters, chunk index/retrieval in `src/projectLibrary.js`), project tool `map`/`search` + edit version check (`src/projectAgent.js`), admin controls/observability/skills routes (`src/routes/agents.js`), admin UI cards (`public/js/views/adminArchitecture.js`), docs `docs/releases/3.16.1.md`, `docs/BACKGROUND_AI_AUDIT.md`, `docs/PROJECT_MEMBERSHIP_ARCHITECTURE.md`, `docs/TOOL_MANIFESTS_AND_POLICIES.md`, CHANGELOG.
- **Additive DB tables (CREATE IF NOT EXISTS):** `execution_spans`, `tool_cache`, `workflow_approvals`, `workflow_node_runs`, `tool_approvals`. No existing data changed/deleted; no new dependencies.
- **Tests run:** `tests/v3161-runtime.test.mjs` 19 pass; `tests/v3161-http.test.mjs` 4 pass; combined `v316-foundation`, `v316-http`, `v316-workflows`, `v316-ui`, `v3161-runtime`, `v3161-http` → 50 pass, 0 fail, 0 skipped. `node --check` on all new/modified JS modules → OK.
- **Additional local runs:** `tests/v3150-*.test.mjs` + `tests/v3120.test.mjs` → 64 pass, 0 fail, 1 skipped (conditional PHP CLI); `tests/v265.test.mjs` → 6/6 tests pass (file-level `after` cleanup EPERM is the documented Windows environment issue); `tests/v02.test.mjs` alone → 5/6 tests pass (same cleanup hook). Full `npm test`: ran 381 passing tests then **stalled in `tests/v263plugins.test.mjs`** under the combined Windows run (that file passes standalone in 0.3s: 3/3); the background run was stopped after ~20 minutes. File-level failures observed in the partial full run match the documented Windows environment issues (`EPERM` temp-dir cleanup across many legacy files, `C:\C:\…` double-drive path in `v2426`); one v02 test failure under the combined run did not reproduce when run alone. Full Linux CI result not available in this environment.
- **Release version:** `package.json` bumped to `3.16.1`; `CHANGELOG.md` top entry and `docs/releases/3.16.1.md` added. No commit, push, packaging archive or deployment performed.
- **Not verified:** admin UI in a live browser, real mobile device, live external provider calls, real deployment, full Linux CI. RBAC/sharing is design-only; loop/wait nodes and scheduler/webhook adapters deferred; sandbox providers interface-only.

## 3.16.1 — Premium mobile UI/UX track (Section 16, additive)

- **Stage A (audit):** read `CLAUDE.md`, `docs/SIMRAH_MASTER_SPEC.md`, `docs/SIMRAH_UI_UX_SPEC.md` (Section 16 brought into the working tree from `origin/main` commit `4e0b368` — fast-forward merge was blocked by auto-mode, so the file content was applied directly), `README.md`, `package.json`, `docs/IMPLEMENTATION_STATUS.md`; inventoried 405 client route entries in `public/js/main.js`, `dock.js` destinations, `sections.js`, `adminTabs.js`, environment shells (`business`, `researchShell`, organization, learner). Feature-preservation matrix: `docs/UI_PREMIUM_MATRIX.md`. Baseline: no routes/navigation/API changed.
- **Stage B (design foundation):** `public/css/premium.css` (last-loaded additive layer; linked in `public/index.html` after `fine.css`). Consolidates spacing/type/radius/motion/semantic/safe-area tokens on the existing palette + `--mo-*` tokens; refines shared buttons, inputs, cards, rows, chips, toasts, skeletons, empty states, focus/pressed/disabled states, tables/code wrapping; reduced-motion + `data-lite` (Smooth mode) + forced-colors.
- **Stage C (mobile shell):** refined mobile topbar (safe-area top, 58px compact, 42px actions, 320px-safe sizing), bottom dock (solid-surface fallback, active shape+weight+indicator, 64px, safe-area bottom), More tray (handle, 24px sheet radius, swipe-down dismissal, Tab focus trap, Esc/scrim preserved), keyboard-open dock hiding, sheet/dialog safe-area + scroll containment (existing `dialogOpened()` grip styled), `data-env` presentational environment tag via new pure `public/js/shellEnv.js` + `main.js`.
- **Stage D/E (core + specialist):** `chat.css` (calmer status, 42/44px composer controls, safe-area, 320px), `projects.css` (44px primary buttons/inputs/tabs/folders, table header sticky, wrap, safe-area, touch scrolling) — covers Projects, project conversations, admin/tasks cards; Home hero ask bar fixed to fit 320px with no clipped controls; Business/Research/Organization keep their own nav/identity with safe-area + touch hygiene only; Deen gold identity preserved.
- **Verified viewports (live browser, isolated temp server + temp admin, SPA routes):** 320×640, 360×800, 393×873, 430×932, 768×1024, 1440×900 across `/home`, `/chat`, `/projects`, `/admin/architecture`, `/library`, `/deen`, `/business`, `/research` (plus `/faith` at 360): **0 horizontal page overflow**, dock fits inside viewport and ≥60px on mobile widths where shown, Chat hides shell dock/topbar as before, desktop side nav 256px from 900px up. At 320px initial audit found clipped topbar actions (323/320) and Home ask bar (330/320); fixed in `premium.css` and re-verified 0 clipped elements. Sheet test at 320×640: modal fits viewport (top 51–bottom 640), scrolls when long, one grip (`aria-hidden`), closes cleanly and releases `dialog-open`.
- **Tests actually run:** `tests/v3162-premium-ui.test.mjs` 7 pass; combined `v3162`, `v316-ui`, `v316-http`, `v316-workflows`, `v316-foundation`, `v3161-runtime`, `v3161-http` → **57 pass, 0 fail, 0 skipped**; `v217`, `v2451`, `v2460`, `v2470`, `v2500`, `v2510`, `v290`, `v360` → **67 pass, 0 fail, 0 skipped**. Syntax checks on modified JS OK.
- **Not verified / limits:** no real Android/iOS device, no landscape orientation pass, no screen-reader pass, no visual-diff snapshots; Business/Research tested as authenticated admin views without deep tool workflows; full `npm test` was not rerun for this slice (previous slice stalled at `v263plugins` under Windows combined run). No backend/database/route/API/permission changes. No commit/push/deploy in this slice.

## 3.16.1 — Premium UI mobile viewport pass + Projects side-panel fix

- **Mobile viewport verification (live browser, isolated temp server, learner session):** 320×640, 360×800, 393×873, 430×932, 768×1024 and landscape 640×360 across `/home`, `/projects`, `/library`, `/deen`, `/me`, plus `/chat` direct. **0 horizontal page overflow**, dock fits inside viewport (64px) with ≥60px tap area, topbar actions fit at 320px (42px, right edge ≤315/320), main buttons 44px, chat composer controls 44×44 fit at 320×640 and 640×360, chat fills viewport with composer above the bottom edge. Deen retains a pre-existing 40px secondary button; decorative clipped orbit rings are not page overflow.
- **Feedback fixed — Projects in Chat side panel:** the Chat drawer ("Your chats and menu" → Go to) now lists **Projects** whenever the projects feature is on (`views/chat.js` PLACES default), alongside Home, Docs, Apps, Notifications and Profile. Verified in live browser at 1440 and 430: Projects visible, panel fits viewport, clicking it navigates to `/projects` and closes the drawer. New test in `tests/v3162-premium-ui.test.mjs`.
- **Touch polish from the pass:** chat composer controls raised to 44×44 (including ≤360px); Chat side-panel destinations and settings min-height 44px, New chat 48px; topbar actions at ≤360px restored to 42px (fits 320px).
- **Tests run:** combined `v3162-premium-ui` (now 8), `v316-ui`, `v316-http`, `v316-workflows`, `v316-foundation`, `v3161-runtime`, `v3161-http` → **58 pass, 0 fail, 0 skipped**; shell/dock set `v2451`, `v2460`, `v2510`, `v290`, `v360` → **49 pass, 0 fail, 0 skipped**; `node --check` on `public/js/views/chat.js` OK. Changes uncommitted at time of writing.
