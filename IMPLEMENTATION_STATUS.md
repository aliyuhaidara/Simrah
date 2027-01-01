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

## Phases 3–10 (not started)

Direct Chat/ZIP upload/download wiring in the chat UI (Phase 3 uses the Phase 2 service/API), first-class PHP support, deeper Coding Agent/Work/Chat orchestration, unified UI, consolidated billing analytics, full regression/release preparation are **not implemented**.

## Exact next action

Phase 3: wire Chat attachment upload to `POST /api/projects/import` (conversation-scoped), add project selection + context injection + project-aware chat, and in-chat "Download project" using `GET /api/projects/:id/archive`; keep SIMCODE optional.