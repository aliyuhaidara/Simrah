# Simrah — Claude Code project guidance

## Working principles
- Preserve existing behaviour, architecture, data formats, API contracts, and mobile/PWA compatibility.
- Make the smallest complete change that solves the stated task. Do not perform opportunistic refactors or broad formatting.
- Before editing, identify the owning module and trace only the relevant call path, tests, and configuration.
- If the task is ambiguous, inspect the narrowest relevant code first and ask one focused question rather than scanning the repository.

## Repository navigation and context budget
- This repository is large: most tracked files are under `public/`; `src/`, `tests/`, `mobile/`, and `vendor/` are separate areas.
- Start with `git status --short` and a targeted path search (for example, `rg -n "symbol|route|setting" src/routes tests`). Limit searches to likely directories and file types.
- Do not recursively dump the repository, enumerate every file, or read broad directories just to gain familiarity.
- Do not read all of `README.md`, `PLAN.md`, or `CHANGELOG.md` by default. Read only the relevant section or a bounded line range when needed.
- Avoid opening minified bundles, source maps, WASM, trained-data files, media, generated output, databases, and large vendored files unless the task specifically concerns them.
- Treat `vendor/` and `public/vendor/` as third-party dependencies: do not inspect or modify them for ordinary application work.
- Prefer source files under `src/` and `public/js/`, then inspect the matching test(s) under `tests/`.
- Never include secrets, environment files, user data, database contents, or production logs in prompts or summaries.

## Change and verification workflow
1. Confirm the working tree state; do not overwrite or discard unrelated user changes.
2. Locate the relevant implementation, callers, and tests with targeted searches.
3. State a brief hypothesis before making a non-trivial change.
4. Edit only files required for the task; preserve naming and local conventions.
5. Run the narrowest relevant test first. The project uses Node.js 22.13+ and has no npm runtime dependencies.
6. Run `npm test` when a change is cross-cutting or the focused tests do not provide adequate coverage.
7. Report exactly what changed, tests run, results, and any remaining uncertainty. Do not claim tests passed unless they were run.

## Token and agent efficiency
- Do not repeat file reads or searches when the relevant content is already available and has not changed.
- Prefer concise command output: use targeted paths, line ranges, filters, and summaries rather than dumping full files or logs.
- Do not load the changelog or product roadmap to answer a code question unless the task depends on release history or product intent.
- Avoid spawning subagents for sequential, tightly coupled work. Use them only for genuinely independent tasks with clear file boundaries; ask for short findings, not copied source dumps.
- Keep progress updates brief and decision-oriented. Do not restate the full task or repository instructions in every update.
- If context is becoming crowded, summarise verified decisions, touched files, test results, and the next action before continuing in a fresh context.

## Safety boundaries
- Do not change deployment configuration, production data, credentials, billing, or external service settings unless explicitly requested.
- Do not change AI provider/model routing as part of an ordinary feature task.
- Do not weaken authentication, authorisation, rate limits, privacy controls, or input validation to make tests pass.
- Preserve existing user work and avoid destructive git commands.
