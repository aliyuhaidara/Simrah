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

## Phases 2–10 (not started)

Shared project/file service, direct Chat ZIP upload/download, first-class PHP support, deeper Coding Agent/Work/Chat orchestration, unified UI, consolidated billing analytics, full regression/release preparation are **not implemented**; see the directive's phase table. The directive's target of uploading/editing/downloading full projects directly in Chat (Phases 2–3) remains the next priority.

## Exact next action

Start Phase 2: design the shared project/file storage service on the existing SQLite + private data-dir conventions, then Phase 3 direct Chat ZIP upload/index/edit/download.