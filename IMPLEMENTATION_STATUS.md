# Simrah 3.15 implementation status

Branch: `feat/3.15-ai-work-coding-transformation` (started from `main` at `fe63614`, 3.14.1).

## Phase 0 — repository audit (completed)

Architecture verified from targeted reads:

- Node 22 ESM server (`server.js`, `src/routes/*`), SQLite (`src/db.js`), no npm dependencies.
- One chat (`public/js/views/chat.js`); Work/Coding Agent stream via `POST /api/chat/work/stream` (`src/routes/work.js`) → `src/work/engine.js` (routes cheapest-first: starter → builtin tool → plugin → own document → free source → AI).
- Capability catalogue `src/work/catalogue.js`; skill discovery `src/work/discovery.js`; plugin manager + sandbox `src/work/plugins.js`; offline job queue `public/js/chat/pending.js`; split workspace `public/js/work/splitview.js`.
- Existing billing ledger (`src/engine/ai.js` → `ai_usage`, budgets `src/cost.js`), plugin sandbox (Node `--permission`, fails closed), admin-gated plugin lifecycle.

Confirmed defects (all fixed in Phase 1):

1. `public/js/work/splitview.js`: initial `md` never updated after edit (stale editor/preview), pending 400 ms save not flushed on Done editing/tab switch, file-tab edits never saved or reflected in preview, static toolbar labels never refreshed, async tab-load race.
2. `src/work/discovery.js`: manifest fetch/parse failure fell through to `declared = null` → classified `playbook`/`safe-to-review`; `MAX_TREE` declared but tree fetch used `MAX_META`; redirects followed before host validation (SSRF).
3. `src/work/plugins.js`: `fetchEccFiles` and `searchGithub` followed redirects without per-hop host validation; `filesFromTarball` accepted path traversal/symlink entries/duplicate paths and enforced no raw-tar size or entry limits.
4. `public/js/chat/pending.js`: `queueJobs` deduplicated only against the stored list, so duplicates within one submitted batch were both queued.
5. `src/work/catalogue.js`: `simcode` entry claimed `offline: true`, `network: false`, `cost: "free"` while the Coding Agent loop consumes AI tokens over the network.
6. `.github/workflows/simrah-tests.yml`: checked/uploaded hard-coded `simrah-3.8.0-in-app-update.tar.gz` while `tools/build-in-app-update.mjs` writes `simrah-<package version>-in-app-update.tar.gz` (3.14.1).

## Phase 1 — persistence, security and CI fixes (completed)

Changes:

- `public/js/work/splitview.js`: edits kept in component state (`answerMd`, edited-file map); debounced saves flushed on Done editing and tab switch; `onFile(name, text)` callback; static toolbar redrawn each render; async render/load race guarded by sequence token.
- `public/js/views/chat.js`: split view passes `onFile` which replaces the conversation file blob and saves the conversation.
- `src/work/discovery.js`: manifest read/parse failure now classified `executable` / `requires-code-review` with warning; tree request bounded by `MAX_TREE`; manual redirect loop validating scheme + host on every hop.
- `src/work/plugins.js`: manual redirect loops with per-hop host allowlists for ECC import and GitHub search; `filesFromTarball` rejects links, traversal paths, duplicate paths, >5000 entries, >20-deep paths, oversized raw/compressed archives, and counts stored files against `LIMITS.files`/`LIMITS.stored`.
- `src/work/catalogue.js`: `simcode` metadata now `offline: false`, `network: true`, `cost: "model"`.
- `public/js/chat/pending.js`: `queueJobs` tracks a per-batch `seen` set of waiting job contents, so repeats in one batch queue once.
- `.github/workflows/simrah-tests.yml`: archive name derived from `package.json` version via `GITHUB_ENV`; verify and upload steps use `$ARCHIVE`.
- `tests/v3150-fixes.test.mjs`: 9 tests covering all of the above.

## Tests actually run

- `node --test tests/v3150-fixes.test.mjs` → 9 pass, 0 fail.
- `node --test tests/v2590.test.mjs tests/v263plugins.test.mjs tests/v340-work.test.mjs tests/v410-capability.test.mjs tests/v420-splitview.test.mjs` → 45 pass; 1 file-level failure in `v2590` (Windows `EPERM` removing temp dir in `after`, pre-existing per `docs/releases/3.13.0-work.md`).
- Later targeted suites (13 files: `v263plugins`, `v276`, `v280agent`, `v3100`, `v3120`, `v3150-fixes`, `v340-work`, `v340`, `v390-agent`, `v392-zip`, `v410-capability`, `v420-splitview`, `visualLab`) → 78 pass, 4 fail: `v276` / `v280agent` file-level Windows `EPERM` temp cleanup; two `v340` assertions failing on Windows double-drive path (`C:\\C:\\...`) / brand asset check — all unrelated to changed modules.
- `node --check` on all modified JS files → OK.
- CI archive step simulated locally: `ARCHIVE=simrah-3.14.1-in-app-update.tar.gz`; `SIMRAH_UPDATE_BASE=8dbd146… SIMRAH_UPDATE_EXPECTED_BASE_VERSION=3.7.7 node tools/build-in-app-update.mjs` → built 138 files, gzip valid; generated archive removed.
- Full `npm test`: ran through `v262pocket`, 381 passing assertions and only pre-existing Windows environment failures (EPERM temp cleanup / double-drive path). The suite then stalls inside `v262pocket.test.mjs` child process on this Windows machine (unrelated to changed files); background run was stopped. Remaining files were covered by the targeted runs above.

## Important decisions

- No version bump, database migration, billing change or production/deployment change in Phase 1.
- Manifest discovery fails closed (unreadable manifest = executable/code review), matching the installer's code-never-runs-without-manifest rule.
- File edits in the split view persist through the conversation's existing `convo.files` blob storage rather than a new store.

## Phase 2 — shared project and file infrastructure (completed)

Added additive tables in `src/db.js` (SCHEMA, `CREATE TABLE IF NOT EXISTS`): `projects`, `project_files`, `project_versions`, `project_audit`. No migration of existing data; existing tables untouched.

New code:

- `src/projects.js`: shared service used by Chat/Work/Coding Agent/SIMCODE:
  - ownership-checked project CRUD (`createProject`, `getProject`, `listProjects`, `deleteProject`, `projectUsage`, `projectAudit`);
  - current files stored in SQLite BLOB (private, no filesystem path exposure), validated paths, secret/junk exclusion (`isSecretPath` skips `.env`, keys, certificates, credentials, tokens; `.env.example` kept);
  - atomic `commitChanges` ops (`write`, `delete`, `rename`), single transaction + version snapshot (`writeTarball` gzip tar) per change, no version on identical save, version pruning to 50, rollback on any failure;
  - `readFile`/`readFileRaw`/`listFiles`, `listVersions`, `versionChanges`, `restoreVersion`;
  - `buildIndex`: languages, frameworks (PHP/Laravel/Symfony/CodeIgniter/WordPress/React/Next/Express/Django/Flask etc.), dependencies (composer/npm/pip), entry points, route files/counts, database files, configuration, tests, docs, structure — metadata only;
  - `describeProject` and `projectContext` (relevant-file retrieval with byte budget, never whole-project);
  - safe ZIP extraction `extractZip` (wrapper-folder stripping only for project-root markers; skips secrets/junk; rejects traversal, duplicates, symlinks, oversize entries/archives, too many entries) and atomic `importArchive`/`importFiles`;
  - `buildArchive` builds fresh ZIP per request (latest or version), excludes secrets/ignored, returns bytes (never a stale link);
  - quota enforcement: per-file 10 MB, per-project 40 MB / 2000 files, per-user bytes default 200 MB (or `PROJECT_QUOTA_MB`), counts current files + version snapshots; `cleanupOrphans`.
- `src/zip.js`: dependency-free ZIP writer (deflate, UTF-8, CRC32).
- `src/extract/zip.js`: hardened reader — bounds checks, duplicate-name rejection, UNIX symlink rejection, max entry count; still reads DOCX/PPTX.
- `src/routes/projects.js`: authenticated `/api/projects` API — list/create, raw ZIP import (new or existing project), inspect, file read/download, PUT file (utf8/base64), delete file, rename, atomic multi-file changes, versions, diff, restore, ZIP archive download, context retrieval, audit. Registered in `src/routes.js` with `requireUser`.
- `tests/v3150-projects.test.mjs`: 9 tests (ZIP roundtrip, indexing including Laravel/CodeIgniter/WordPress, version/diff/restore/ownership, path/secret/rollback validation, quota, version pruning/orphan cleanup, safe ZIP import with secret/junk skipping, unsafe archive rejections, HTTP auth/ownership/edit/restore/download/delete/audit).

Tests run after Phase 2:

- `node --test tests/v3150-projects.test.mjs tests/v3150-fixes.test.mjs` → 18 pass, 0 fail.
- Broader affected set (`api`, `v3150-projects`, `v3150-fixes`, `v2590`, `v263plugins`, `v340-work`, `v390-agent`, `v410-capability`, `v420-splitview`, `v392-zip`, `v3100`, `v3120`) → 88 pass; 2 file-level failures in `api.test.mjs` and `v2590.test.mjs` are the pre-existing Windows `EPERM` temp-dir cleanup (all inner tests passed).

Decisions:

- Files kept in SQLite BLOB so storage is private and ownership-scoped without exposing filesystem paths; snapshots compressed with existing `writeTarball`.
- ZIP wrapper stripping requires a project-root marker (`composer.json`, `package.json`, `index.php`, `artisan`, etc.) so re-importing a Simrah archive does not lose a real top folder.
- Quota includes stored version snapshots to bound total storage.

## Phase 3 — direct Chat project upload/download (completed; SIMCODE sync not implemented)

Implemented:

- `src/projects.js`: `searchProject` (bounded case-insensitive grep); `buildArchive` now verifies the generated ZIP with the hardened reader before returning it (no unverified download).
- `src/projectAgent.js` (new): `projectBrief` (summary + relevant files, bounded) and `makeProjectTool` — server-side project actions `list`, `read`, `grep`, `write`, `edit` (exact/`all`), `apply` (atomic multi-file), `delete`, `rename`, `diff`, `versions`, `restore`; read-only `/plan` mode; ownership checked on creation; errors returned as `{ok:false,error}`.
- `src/work/engine.js`: project mode — whole message kept for the agent loop, `project` tool advertised and dispatched, up to 8 rounds, project rules, duplicate-read guard, step narration; builtin/plugin routes preserved when clearly not project work.
- `src/routes/work.js`: accepts `projectId`; ownership validated before streaming (404 for other users); project mode uses Work/Coding Agent feature gate, AI coding model/fast settings, `makeProjectTool` + `projectBrief` injected, no SIMCODE bridge started; end event carries updated project metadata (`id,name,version,fileCount,bytes,updatedAt`); `chatFiles` allowance applies to project reading.
- `src/routes/chat.js`: `/api/chat` and `/api/chat/stream` accept `projectId`; ownership validated (404), project brief injected into system prompt, free-source shortcut skipped for project messages, `chatFiles` allowance applies.
- `public/js/chat/projectChat.js` (new, tested): `isProjectZip`, `compactProject`, `wantsProjectDownload`, `uploadProjectZip`, `fetchProjectZip` (rejects non-ZIP responses; reads server filename).
- `public/js/views/chat.js`: ZIP attachment now uploads through `POST /api/projects/import` (conversation-scoped, source `chat`) and becomes `convo.codeProject` (offline ZIP text fallback preserved); project bar (name/files dropdown + direct ZIP download); project sheet with fresh ZIP download, per-file download, version history ZIP download, project switching, detach; project messages route to Work with `projectId`; end-event metadata updates the chip; download intent builds and returns a real file card; SIMCODE start skipped for project mode.

Tests run:

- `tests/v3150-project-chat.test.mjs` (4 tests): project tool full lifecycle/plan mode/ownership, Work engine tool loop writing a file + version + archive content, client helper upload/download validation/intent, HTTP ownership 404 + project metadata end event + chat stream.
- `tests/v3150-project-chat.test.mjs` + `tests/v3150-projects.test.mjs` → 13 pass, 0 fail.
- Broader affected set (`v3150-project-chat`, `v3150-projects`, `v3150-fixes`, `v2590`, `v263plugins`, `v340-work`, `v390-agent`, `v410-capability`, `v420-splitview`, `v276`, `v280agent`) → 91 pass; 3 file-level failures all pre-existing Windows `EPERM` temp-dir cleanup (`v2590`, `v276`, `v280agent`). `v3100` + `v390-agent` → 18 pass.

Not done in Phase 3: SIMCODE two-way shared-state integration (§6.5 — upload through Chat open in SIMCODE, edit in SIMCODE continue in Chat). SIMCODE remains functional and optional but separate; no conflicting sync was faked. Chat UI glue (bar/sheet/upload flow) is unit/HTTP verified, not browser E2E verified.

## Phase 4 — first-class PHP support (completed; static-only validation)

Implemented:

- `src/php.js` (new):
  - `buildPhpIndex`: PHP file counts, Blade templates, PHP frameworks (Laravel, Symfony, CodeIgniter, WordPress, Slim, CakePHP, plain PHP) detected from composer requirements and paths; controllers, models, views, migrations, config; PHP route extraction (`Route::get/post/...`, `#[Route]`, `$router/$app/$routes->get` etc. with methods and paths); database access scan (PDO, mysqli, mysql_*, $wpdb, SQLite3); risky-call observations (`eval`, `exec`, `shell_exec`, `system`, `passthru`, `proc_open`, `popen`); PHPUnit/PHPStan/Psalm/PHP_CodeSniffer/PHP-CS-Fixer config detection; composer metadata (name, PHP requirement, test script); composer lock package count.
  - `phpGuidance`: PHP working guidance for prompts (PHP 8.0–8.4 target, framework conventions, PDO prepared statements, use `validate`, tests/analysers not executed).
  - `validatePhp`: static report — composer.json/lock JSON checks, PHP 7 compatibility warning, bounded `php -l` syntax lint in a separate child process (`-n` disables php.ini, clean env, timeout, temp copy, sequential process, no project code run) only when a PHP CLI is available, otherwise states clearly that syntax was not checked; detects tool configs and reports `tools.ran: []`; `tests.configured` vs `tests.run: false`; `execution.ran: false`; dependency vulnerability check unavailable offline; observations are flagged as review notes, not verdicts.
  - `lintPhpSource`, `findPhpBin` (PHP_BIN or `php` on PATH, probe cached).
- `src/projects.js`: indexing includes `index.php` metadata; `describeProject` adds PHP files/version/frameworks/controllers/models/routes/database access/migrations/tool configs.
- `src/projectAgent.js`: `projectBrief` appends PHP guidance; `validateProject` (bounded text-file read, no execution); tool action `validate` (allowed in read-only plan mode); project tool description and engine guide updated.
- `src/routes/projects.js`: `POST /api/projects/:id/validate` (auth + ownership; optional `lint:false`).
- `src/work/engine.js`: project tool action list includes `validate`; PHP guidance flows into Work/Chat prompts through `projectBrief`.

Security/execution boundary: uploaded PHP is **never executed** in the app process. No isolated worker (container/sandbox) exists on this shared-hosting-style setup, so PHPUnit and PHPStan/Psalm/PHP_CodeSniffer are not run; the report says so. `php -l` (parse only) is the only PHP tool invoked, and only when a PHP CLI exists.

Tests run:

- `tests/v3150-php.test.mjs`: 5 pass, 1 skipped (real `php -l` test is skipped because this machine has no PHP CLI). Covers representative fixtures: plain PHP, PHP/MySQL mysqli CRUD, PHP REST API, PHP auth, Composer app, Laravel, CodeIgniter; injected-linter validation; missing-CLI honesty; composer/lock errors; PHP 7 warning; risky-call observations; lint bounding; project tool validate + plan mode + PHP brief.
- PHP + project suites (`v3150-php`, `v3150-project-chat`, `v3150-projects`, `v3150-fixes`) → 27 pass, 0 fail, 1 skipped.
- Broader affected set (11 suites incl. `v2590`, `v263plugins`, `v340-work`, `v390-agent`, `v410-capability`, `v420-splitview`, `v3100`) → 90 pass, 1 skipped, 1 known Windows `EPERM` file-level failure (`v2590`).

Limitations: real `php -l` child-process path was not runtime-verified here (no PHP CLI in this environment; covered only by the skipped conditional test and injected-runner tests). No PHP tests/analysers/vulnerability audit run by design.

## Phase 5 — Coding Agent depth, recovery, diagnostics and SIMCODE sync (completed; SIMCODE browser sync not E2E verified)

Implemented:

- `src/projects.js`: `commitChanges` accepts optional `baseVersion` (atomic 409 conflict when the project changed elsewhere, no overwrite); `readAllTextFiles` (all text files for clients; binary listed as skipped).
- `src/projectDiagnose.js` (new): `checkJsSyntax` (`node --check` in separate process, parse only, timeout, temp file, clean env), `diagnoseProject` — PHP/composer validation, JSON syntax, JS syntax (bounded), duplicate PHP routes, composer.lock vs require gaps, suspected missing local asset/CSS/PHP-include references (marked static observations, ignored routes/vendor), explicit `execution.ran: false` note.
- `src/projectAgent.js`: tool actions `glob` (bounded glob→RegExp), `undo` (restore previous version as new version), `diagnose` (static diagnostics; read-only/plan-mode allowed), `validate`/`diagnose` keep tool-level `ok: true` with report `healthy` flag so findings are not mistaken for tool failures.
- `src/routes/projects.js`: `GET /api/projects/:id/files?content=1` bulk text read; `POST /api/projects/:id/undo`; `POST /api/projects/:id/diagnose`; `baseVersion` passed through on file/changes saves.
- `public/js/code/projectSync.js` (new): `changesBetween`, `fetchProjectVersion`, `loadLinkedProject`, `syncLinkedProject` (atomic changes with base-version conflict handling, baseline update).
- `public/js/views/codeStudio.js`: SIMCODE loads `/code-studio?project=prj_…` linked projects from the shared store as linked local projects (`serverId`, `serverVersion`, `serverBaseline`), saves local edits then syncs via `/changes`, shows saved/version/conflict status, reloads server changes on focus/visibility when no unsynced local edits, and removing a linked project warns it only removes the device copy. Legacy offline/local SIMCODE projects are unchanged.
- `public/js/views/chat.js`: project sheet has “Open in SIMCODE” linking to `/code-studio?project=<id>` (when coding feature is on).
- `src/work/engine.js`: project tool guide description includes `glob`, `undo`, `diagnose` and updated `validate`.

Tests run:

- `tests/v3150-agent.test.mjs` (5 tests): sync helpers (load/changes/conflict/success/no-change), real `node --check` diagnostic, `diagnoseProject` findings (JSON/JS/duplicate routes/composer.lock/missing refs/no execution), project tool glob/undo chain/readAllTextFiles/diagnose/plan mode, baseVersion conflict.
- `tests/v3150-project-chat.test.mjs` HTTP test extended: content listing, 409 conflict, undo route, diagnose route, ownership 404s.
- All 3.15 suites (`v3150-agent`, `v3150-project-chat`, `v3150-projects`, `v3150-php`, `v3150-fixes`) → 33 pass, 0 fail, 1 skipped (real PHP CLI lint).
- Broader affected set (11 suites incl. `v2590`, `v263plugins`, `v340-work`, `v390-agent`, `v410-capability`, `v420-splitview`) → 89 pass, 1 skipped, 1 known pre-existing Windows `EPERM` file-level failure (`v2590`).

Limitations: SIMCODE linked-project loading/editing/sync and focus reload are implemented and helper/static-wiring tested, but not browser E2E verified. Conflict resolution keeps local edits and asks for reload (no automatic merge). Runtime debugging (SQL/API/auth/redirect/build execution) remains unexecuted by design.

## Phase 6 — Work task orchestration (completed; detached server background jobs not implemented)

Implemented:

- `src/work/lifecycle.js` (new): explicit task states `pending → planning → running → waiting → validating → completed | failed | cancelled` with guarded transitions (`setTaskState`), legacy `status` compatibility, `taskStateOf`, `isTerminalTask`, `retryableWorkError` (transient provider/network only), bounded backoff (`nextRetryPause`).
- `src/work/files.js`: `validateArtifact` structural validation for doc/deck/sheet artifacts (title, minimum content, slides/points, sheet cells and cell value types, unsupported kinds).
- `src/work/engine.js`: tasks start `pending`, route through `planning`/`waiting`, expose `state`, `retries`, `cancelled`, `after`, `waitingFor` on task events and final tasks; dependencies stay waiting and downstream tasks fail/cancel when the predecessor fails/cancels; bounded per-task retries (policy `taskRetries`, default 1, max 3) for non-agent AI tasks with step narration and no retry for allowance/499/agent-mode (prevents duplicate tool execution); cancellation (pre-abort or mid-AI-call) marks tasks `cancelled` (never completed) and returns status 499; artifact tasks pass through `validating`, are validated before `completed`, and fail if verification fails; batch fallback resets waiting/running state properly; final stats include `retries`, `failed`, `cancelled` and states.
- `src/work/policy.js`: `taskRetries` clamped 0–3 in policy save.
- `public/js/work/cards.js`: shows explicit states/labels (pending, planning, running, waiting, validating, completed, failed, cancelled), retries/cancelled summary counts, preserves legacy status handling/classes.
- `public/js/views/chat.js`: stream `plan` carries `state`; stop/cancel marks unfinished client Work tasks cancelled with stats so the live view settles instead of spinning.

Tests run:

- `tests/v3150-orchestration.test.mjs` (9 tests): state machine transitions, retry policy, artifact validation, builtin tasks states/events, artifact `validating → completed` and dependency chain, transient retry recovers with retry count, bounded retries + non-retryable allowance, pre-abort and mid-flight cancellation, client cards/chat wiring.
- All 3.15 suites + related (`v3150-orchestration`, `v3150-agent`, `v3150-project-chat`, `v3150-projects`, `v3150-php`, `v3150-fixes`, `v2590`, `v2591`, `v340-work`, `v390-agent`, `v410-capability`, `v420-splitview`) → 108 pass, 1 skipped; the 2 file-level failures (`v2590`, `v2591`) are the known pre-existing Windows `EPERM` temp-dir cleanup.

Limitations: Work still runs inside the streamed request (client abort stops it); detached server-side background job persistence/worker polling is not implemented. Work UI changes are static/helper-tested, not browser E2E verified. Existing document generation formats (PDF/DOCX/XLSX/CSV/PPTX/ZIP/MD/TXT) are unchanged; artifact descriptors are validated before completion, actual office-file creation remains client-side.

## Phase 7 — AI Chat and model routing resilience (completed)

Implemented:

- `src/engine/resilience.js` (new): retryable status/error classification, provider-outage classification, bounded exponential backoff with jitter (`retryDelayMs`, retry-after respect, `AI_RETRY_PAUSE_MS=0` instant in tests), per provider/model circuit breaker (`createCircuitBreaker`: open after threshold, cooldown, half-open recovery, reset). Env tuning `AI_BREAKER_THRESHOLD` (default 5), `AI_BREAKER_COOLDOWN_MS` (default 60s).
- `src/engine/routing.js` (new): deterministic `routeModel` — explicit model, research model, strong reasoning (`smart → solveModel`), fast/routine (`fast` or admin `fastFor` → fastModel, skipped for >120k-char contexts or image parts), main model, and availability fallback when the chosen model is missing or its circuit is open; all using existing configured models only.
- `src/engine/context.js` (new): token estimation (`estimateTokens`, `messageTokens`) and `fitContext` pruning/trimming (keeps newest message intact, trims long older answers, drops oldest turns, bounds message count) wired into `routes/chat.js` prepare (48k normal / 120k unrestricted input budget; reports pruning metadata).
- `src/engine/ai.js`: `post` accepts external cancellation signal (wrapped into timeout via `AbortSignal.any`), retries retryable statuses (429/500/502/503/504/529) with jittered bounded backoff, attaches `status`/`retryable`; completeOnce uses `routeModel`, circuit breaker check/record (user cancellation and provider responses do not trip it), external signal produces stopped status 499; completeFullInner fallback routing across configured models on provider outage and missing models; successful attempts logged once, failed attempts logged as ok=0 (no charge), model fallback preserves per-attempt ledger rows; `clearAiPause` resets breaker.
- `src/engine/stream.js`: routes model through `routeModel`, checks the circuit breaker and falls back to the ordinary call when open, bounded jittered retries in `go` before any output, external cancellation stops without fallback, exposes phases via `onState` (`connecting`, `thinking`, `generating`, `validating`, `completed`, `failed`).
- `src/routes/chat.js`: prepares fitted context; stream emits meaningful status lines (`Connecting…`, `Thinking…`/`Searching the web…`, `Generating…`, `Validating…`, `Failed.`), passes `onState`, friendly clear error messages for cooling/timeout/budget/paused; `/api/chat` plain path preserved.
- `src/routes/work.js`: passes the request cancellation signal into Work AI calls (`completeFull`/`completeJsonFull`) so Stop cancels in-flight provider work; friendly clear AI error messages.

Tests run:

- `tests/v3150-ai.test.mjs` (12 tests): jittered bounded backoff, retry classification, circuit breaker lifecycle, routing precedence/context/images/fallback, context pruning/trimming, transient retry success + ledger single row, outage model fallback + failed attempt logged not billed as success, circuit open rejects quickly without provider call, in-flight cancellation no retry, streaming phase order + stream retry, stream routing fallback with main circuit open, stream cancellation before first token, route wiring.
- AI + related suites (`ai`, `v274`, `v090`, `v3150-ai`, `v3150-orchestration`, `v3150-project-chat`, `v2590`, `v340-work`, `v390-agent`, `v410-capability`) → 112 pass; 3 file-level failures (`v090`, `v2590`, `v274`) are the known pre-existing Windows `EPERM` temp cleanup (inner tests passed).

Preserved: existing provider adapters/request shapes, `AI_MODEL`/`AI_FAST_MODEL`/`AI_SOLVE_MODEL`/`AI_RESEARCH_MODEL` routing, ai cache, budgets, credit ledger/wallet holds, provider pause for bad keys/credit, tool authorization and cache privacy. No new providers or dependency added.

Limitations: streaming retries only before first output (mid-stream failures fall back only when no text was shown, avoiding duplicate visible text/billing); context continuity across Chat/Work/projects relies on existing summaries/project briefs plus new fitContext; UI phase labels rely on existing `s` status rendering (no new browser E2E).

## Phase 8 — unified UI/mobile experience (completed; browser E2E not run)

Implemented:

- Fixed Phase 3 project bar wiring bug: `codeProjBar` now actually contains the project button and download icon (was an empty div, so the bar was invisible in real browsers).
- Shared navigation: `/chat?project=prj_…` opens that shared project in Chat (fetches owned project via `api.get`, sets `convo.codeProject`, saves, clears the query param); SIMCODE project sheet links back with `/chat?project=…`.
- Chat project sheet: added **Continue in Work** (opens the multi-job Work sheet with the project still attached), keeps **Open in SIMCODE**, download, per-file/version downloads, switch and detach.
- Chat assistant answer tools: when a project is open and coding feature enabled, a **Coding Agent** action navigates to `/code-studio?project=<id>` (label collapses to icon on small screens via existing `lbl` rule).
- SIMCODE coding workspace project sheet (`Project` button in the tools row): shows device file count/chars, local undo checkpoints, account sync status (in sync/pending/conflict), pending local changes list (diff vs last synced baseline), account version history with per-version ZIP downloads, Download ZIP, Open in Chat, Check for updates; note that browser preview tests run in SIMCODE and static PHP/JS/composer diagnostics are available in Chat's project tool.
- Mobile/PWA: project bar wraps and never exceeds viewport width (`flex-wrap`, `max-width:100%`, `min-width:0`, small-screen font/padding), existing mobile tool collapse rules preserved; `manifest.webmanifest` and `sw.js` untouched and verified intact (including offline outbox replay).

Tests run:

- `tests/v3150-unified-ui.test.mjs` (4 tests): project bar children + URL project restore, shared Chat/SIMCODE navigation and Continue actions, SIMCODE project sheet contents (status/diff/history/download), mobile CSS and PWA manifest/service worker integrity.
- Phase 8 + all 3.15 suites + related (`unified-ui`, `agent`, `orchestration`, `ai`, `project-chat`, `projects`, `php`, `fixes`, `v410-capability`, `v420-splitview`, `v340-work`, `v390-agent`, `v241`) → 116 pass, 1 skipped; 1 file-level failure (`v241`) is the known pre-existing Windows `EPERM` temp cleanup.

Limitations: UI changes are static/source-tested and syntax-checked, **not browser E2E verified**; real DOM behaviour of sheets/links/bar layout relies on existing UI helpers (`sheet`, `data-link`, `go`). No new screens or navigation congestion added; existing split-view, Work cards, PWA and CODING theme retained.

## Phase 9 — billing, monitoring, performance and chargeable idempotency (completed)

Implemented:

- `src/analytics.js` (new) + routes in `src/routes/reports.js`:
  - `GET /api/admin/reports/analytics?from=&to=` (admin "reports" area permission): consolidated AI usage by provider, model, coarse feature (Chat / Work / Coding Agent / Research / Business / Docs & files / Learning / other areas), organization (training-programme enrolments) and top users; tokens, calls, failures, estimated cost; **estimated** cost (from token ledger + price table, frozen per-call costs respected) and **confirmed** cost (administrator-recorded provider payments in range with paid/estimated/variance and recent payments) reported separately and clearly labelled.
  - Operations snapshot: active projects/owners/files/bytes, version count/history bytes, PHP projects and coding AI calls, upload/download/import/export failure counts (new audit events), project denials, blocked chat messages, admin actions, work/coding daily totals and route outcomes from `work_route_log`, queue counts from `jobs`, credit wallet balances/holds, provider error counts by model.
  - Privacy: aggregates only — no prompts, file contents, project paths or errors bodies; verified by test.
- `src/performance.js` (new) + `GET /api/admin/reports/performance?days=30`: nearest-rank percentile helper; chat first-token p50/p95/avg/max from new additive `ai_usage.first_ms` (recorded by streaming success/failure), targets 2s/5s with pass flags, sample counts; provider/call duration percentiles from `duration_ms` reported separately with clear notes; bounded 1–365 days, max 5000 samples.
- `src/engine/idempotency.js` (new) + route-level idempotency for chargeable operations: hashed scoped key per user (24h TTL, pruned); Chat plain/stream and Work stream store the finished result and replay it (text + end payload, `replayed: true`) without another provider call, usage row, credit deduction or task re-execution; Chat client now sends a stable per-message `reqId` (kept across offline resend) and refreshes it only on explicit retry / Ask-AI-instead.
- Work route tags coding/project AI calls as `coding-agent-*` ledger tasks so analytics distinguishes Coding Agent from Work; existing task names for ordinary Work unchanged.
- `src/projects.js` / `src/routes/projects.js`: records `project.denied` audit events for cross-user project IDs and `project.import.failed` / `project.export.failed` / `project.file.failed` events (metadata only) for observability; successful behavior unchanged.
- `public/js/views/adminReports.js`: Reports page now fetches the analytics endpoint and shows an "Operations snapshot" card (projects, work tasks, PHP projects, credit balance/holds, confirmed-vs-estimated payment note, failures/denials/provider errors) alongside existing per-person reports.
- `src/engine/ai.js` / `src/engine/stream.js`: streaming records `first_ms` in `ai_usage` (additive column `add("ai_usage","first_ms","INTEGER")` in `src/db.js`); existing `duration_ms`, frozen costs and wallet ledger untouched.

Performance measurements (actual, run via `node tools/perf-v3150.mjs`, Node v26.15.1 on win32, in-memory SQLite, no external provider):

| Check | Samples | Result | Target | Status |
|---|---:|---|---|---:|
| Project metadata retrieval (`getProject` + `listFiles`, 50-file PHP project) | 50 | p50 0.5 ms, p95 1.3 ms, max 3.5 ms | < 1 s | pass |
| Confirmed save + immediate read-back | 20 | p50 12.6 ms, p95 15.3 ms, lost saves 0 | 0 lost | pass |
| Unauthorized project access attempts (`getProject`/`readFile`/`buildArchive` by another user) | 60 | allowed 0 | 0 | pass |
| Task status event merge (5 tasks/event batch, client model) | 200 | p95 ~0 ms (max 3 ms) | < 500 ms | pass |
| Duplicate task execution on idempotent replay | route tests | 0 re-executions / no new usage rows | 0 | pass |

Chat first-token and provider latency: no live external AI provider is available in this test environment, so real external-provider latency was **not measured**; the ledger endpoint (`/api/admin/reports/performance`) computes p50/p95 from recorded `first_ms`/`duration_ms` samples when production traffic exists, and reports provider latency separately from app first-token latency (app tests use local mock providers only).

Tests run:

- `tests/v3150-analytics.test.mjs` (4 tests): analytics grouping + org/provider/model/feature + estimated vs confirmed + privacy, performance percentiles/report/targets/clamping, idempotency store scoping/TTL/clear, HTTP idempotency replays for `/api/chat`, `/api/chat/stream`, `/api/chat/work/stream` (no new usage rows; per-user scoping; client key wiring).
- Phase 9 + all 3.15 suites + related (`v3150-analytics`, `v3150-ai`, `v3150-orchestration`, `v3150-project-chat`, `v3150-projects`, `v3150-php`, `v3150-agent`, `v3150-unified-ui`, `v3150-fixes`, `ai`, `v340-work`, `v410-capability`) → 97 pass, 0 fail, 1 skipped (real PHP CLI lint).

Limitations: confirmed cost is only as complete as administrator-recorded provider payments (per-provider/per-model confirmed costs are not available from the app without provider invoices); idempotency replays only when a request supplies an idempotency key (Chat client does; older clients do not) and stores the final answer for 24h; no live external provider latency measurement was possible here.

## Phase 10 — release preparation and regression (completed as far as this host allows)

Release prep:

- `package.json` version bumped **3.14.1 → 3.15.0**.
- `CHANGELOG.md` top entry `## 3.15.0 — Projects in Chat, PHP support, resilient AI and measured Work`; `docs/releases/3.15.0.md` written with included features, honest verification summary and known limitations.
- In-app update build verified for 3.15.0: resolves `simrah-3.15.0-in-app-update.tar.gz`, built against base 3.7.7 (168 files, 3,044,367 bytes), `gzip -t` valid; generated archive removed.
- Preserved the legacy v2.47 missing-model fallback source contract (`return completeOnce(opts); // the model that failed is now skipped`) so `tests/v2470.test.mjs` passes alongside the Phase 7 fallback routing.
- No merge to `main`, push, deployment, credential, billing-provider or production data change was performed; no commit secrets present.

Regression run (actual):

- Focused suites: `v3150-*` (all 9 Phase test files) + related legacy suites (`ai`, `v274`, `v090`, `v2470`, `v2590`, `v2591`, `v340-work`, `v390-agent`, `v410-capability`, `v420-splitview`, `v241`, `v3100`) — all inner tests pass; file-level failures are the known Windows environment issues.
- Per-file batch over all 130 test files (each with a 45s timeout, excluding `v262pocket.test.mjs` whose child hangs on this Windows host): **65 pass, 64 fail, 1 skipped**. Failure classification:
  - 59 are Windows `EPERM` temp-directory cleanup (or `ENOENT`/shell quoting) file-level failures where the reports show only cleanup errors;
  - 5 non-EPERM failures are pre-existing environment/asset/timing issues unrelated to 3.15 changed modules: `v265` (`grep | sort` executed through Windows shell without sh), `v310`/`v340`/`v350-cut` brand/asset disk-path assertions, `v024` build-stop timing (topics present after cancel; pipeline code untouched by 3.15; not re-confirmed on unmodified main because creating a temporary main worktree was blocked by the permission classifier).
- The 3.15-owned suites and the AI/Work/project/analysis suites pass; `v2470` was caught in the batch and fixed before the final run.
- Browser E2E was not run; real PHP CLI lint and live external-provider latency were not measurable in this environment.

## Final classification (3.15.0)

- Implemented and unit/HTTP-test verified: project store, Chat upload/download/project-aware edits, PHP detection/static validation, PHP/project tool, SIMCODE sync helpers, Work states/retries/cancel/artifact validation, AI resilience/routing/context/stream phases, analytics/idempotency/performance, Phase 1 reliability/security/CI fixes.
- Implemented but not browser-E2E verified: Chat project bar/sheet, Chat→SIMCODE navigation, SIMCODE project sheet/auto-sync.
- Blocked by infrastructure: real `php -l` runtime verification (no PHP CLI here), PHPUnit/PHPStan/Psalm/PHPCS execution (no isolated worker), live provider latency measurement, detached background Work jobs (not built).
- Not implemented: detached server-side background job worker; any production deployment/merge (explicitly out of scope without approval).

## Exact next action

User review of the branch and 3.15.0 release notes; if approved, merge `feat/3.15-ai-work-coding-transformation`, then deploy via the existing release process (not performed here).