# Background and secondary AI call audit (3.16.1)

Scope: recurring or secondary AI operations outside the user's primary answer request. Each entry records purpose,
trigger, frequency, existing safeguards, whether a deterministic/cached/deferred alternative is used, and the
decision. No user-visible capability was removed.

| Operation | Purpose / code | Trigger & frequency | Token usage (typical) | Existing suppression | Decision in 3.16.1 |
|---|---|---|---|---|---|
| Conversation title (Projects) | `src/agents/orchestrator.js` first message | First message of a project conversation | **0 tokens** — deterministic `clip(text, 60)` | Already deterministic; no AI title call | Keep deterministic (no change needed) |
| Request routing / agent selection | `planRequest` (`task: "orchestrate"` JSON) | Each automatic project request | Small (`maxTokens: 180`, fast model, minimal reasoning) | Skipped when AI disabled or only one candidate; deterministic keyword fallback on failure; identical requests answered by existing AI cache | Keep; budget-checked by shared run budget. Deferred: learned routing cache |
| Project brief / repo map | `projectBrief`, `projectRepoIndex` | Context assembly per request | **0 AI tokens** — deterministic retrieval and regex symbol index cached per project version | Repo index cached by project version; file contents never compressed by AI | Keep deterministic (new repo map is local only) |
| Project Library retrieval | `libraryContext` / chunk retrieval | Context assembly per request | **0 AI tokens** — keyword/weighted/metadata retrieval | Bounded hits and token budget; no semantic AI call | Keep deterministic; optional semantic retrieval deferred |
| Document title/author detection | `src/engine/naming.js` (`purpose: "title"`) | Upload/import of course/book material when AI naming is enabled | ~200 output tokens | Deterministic fallback (filename/heading) without AI; existing AI cache deduplicates identical openings | Keep opt-in; deterministic fallback preserved |
| Ordinary chat routing | `src/routes/chat.js` (`task: "route"`) | Chat messages needing tool routing | ~300 output tokens | Existing AI cache | Keep (unchanged in this release) |
| Research Agent chat/report | `researchChat` (`purpose: "research"`) | User research requests | User-driven | Research snapshots stored as versioned Library files; output guardrails redact secrets and verify citations | Keep; evidence/citation metadata added |
| Explicit document reading with AI | `readImage`, `transcribe`, `readScannedPdf` | **Explicit opt-in** ("Read with AI") only | OCR/transcription tokens | Never runs implicitly on upload; under existing budget and ledger | Keep opt-in (unchanged) |
| Research tool runs inside Research Agent | `run_tool` handlers | Only when the user asks for a tool | Task-dependent | Saved outputs reusable; no automatic repeat | Keep (unchanged) |
| Provider health test | `diagnoseAi` (`purpose: "test"`) | Admin opens Developer → AI engine test only | Tiny | Admin-triggered only | Keep |
| Work engine batch planning | `src/work/engine.js` / `generate` helpers | Multi-task work requests | Task-dependent | Task-level cache in existing engine | Keep (unchanged) |

## Principles applied

1. **Deterministic first:** titles, routing fallback, briefs, retrieval, chunk citations, repo maps and structured
   handoffs never call a model.
2. **Cache before call:** identical secondary prompts are already answered by `src/aiCache.js` in `completeFull`;
   durable tool results are additionally cached for pure deterministic tools (`src/agents/toolCache.js`).
3. **No hidden scheduling:** 3.16.1 adds no new background timers or recurring model calls.
4. **Deferred:** a general-purpose background-job scheduler with suppression on unchanged input was not built;
   shared hosting has no durable job runner. If added later, key on input content hash and re-use the AI cache.

## How this audit was produced

Static review of `completeFull`/`completeJson` call sites in `src/` (purpose/task inventory), plus review of
project orchestration, Project Library extraction, Research Agent and admin diagnostics. Token figures are the
requested `maxTokens`/typical sizes from source, not measured provider bills.
