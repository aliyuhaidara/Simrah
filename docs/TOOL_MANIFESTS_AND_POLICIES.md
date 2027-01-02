# Tool manifests, permissions, approvals and guardrails (3.16.1)

## Single source of truth

`src/agents/tools.js` (`listTools`, `manifestOf`) produces a structured manifest for every tool known to Simrah:
existing Work built-ins, plugin tools, the project tool, SIMCODE control, Research Agent tool IDs (catalogue +
delegation metadata) and the `research` delegation tool. Discovery, schema delivery, argument validation,
permission checks, approval policy, caching, observability and the admin tool list all use this manifest.

Manifest fields:

| Field | Meaning |
|---|---|
| `id`, `name`, `description`, `category`, `version` | Identity and display |
| `schema` | Input JSON-Schema subset (`type`, `properties`, `required`, `enum`, `minLength`, `maxLength`, `minimum`, `maximum`, `items`, `additionalProperties`) |
| `outputSchema` | Expected result shape (`ok`, `text`) |
| `permissions` | Permission groups an agent must declare (`builtin`, `project`, `simcode`, `research`, `plugins`) |
| `allowedAgentTypes` | Optional restriction list (derived `agentsForTool` used for admin display) |
| `sideEffect` | `read-only` · `reversible-mutation` · `destructive` · `external-communication` · `financial` |
| `cachePolicy` | `{ reusability: "reusable" \| "short" \| "never", strategy }` |
| `timeoutMs` | Per-tool timeout hint |
| `maxExecutionSize` | Max input argument characters / output characters |
| `approvalRequirements` | `{ required: bool, when?: [actions] }` |
| `cancellationSupport` | `cooperative` (signal honoured where handler supports it) or `none` (reported honestly) |
| `externalAccess` | `none` · `plugin` · `research` · `simcode` |
| `runtimeDiscoverable` | Whether generic-runtime discovery may offer the tool |
| `delegatesTo` | Owning existing engine for delegated tools (`research`) |
| `denied` | Workspace/account deny set |

Compact discovery descriptors (`searchTools`) never include `schema`; full schemas are loaded only for selected
tools and delivered to the provider call (`toolSchemas` option + system schema block).

## Execution rules

1. Agent permission check (`toolAllowed`) before selection and again before execution; denied calls are recorded as
   permission spans and never executed.
2. Strict JSON-schema validation before execution; invalid arguments return `{ ok:false, error, validation }` with
   concise field errors and are not executed.
3. Approval policy: if `approvalRequirements` matches the call (e.g. project `delete`/`restore`/`undo`, SIMCODE
   `delete`), `toolCtx.approvalId` must reference a user-issued approval bound to the exact tool, argument hash,
   user, project, run and expiry (`tool_approvals` table, `grantToolApproval`/`consumeToolApproval`). Changed
   arguments, wrong user/project/run, expiry or reuse invalidate it. Model output can never supply an approval.
4. Cancellation signal is passed to handlers; a timed-out or cancelled call is reported as failed/cancelled, never
   as success.
5. Output guardrails redact secrets from tool text before it reaches the model or traces; tool output is wrapped in
   an explicit untrusted-data boundary with injection warnings.
6. Caching: only `cachePolicy.reusability` `reusable` (pure deterministic built-ins) or `short` tools are cached,
   keyed by tool id/version, canonical validated arguments hash, user, project, file/config version; hits are
   labelled `cached` and never imply a side effect. Artifact generators, random/UUID output, plugins, project state,
   research and destructive/external tools are never generically cached.

## Guardrails

`src/agents/guardrails.js` provides deterministic input/output checks (no AI calls): request size limits, tool
argument validation, prompt-injection boundary detection and untrusted wrapping for uploaded documents/web pages/
tool results/repository content, secret detection and redaction (provider keys, tokens, private keys, env secret
assignments), citation validation against collected sources, artifact integrity checks and truthful completion
status. Outputs with invalid citations/schemas are flagged; secret values are replaced with `[REDACTED]` and the
kinds (never values) are recorded.

## Secret and credential boundaries

- Provider credentials remain in existing server-side storage; they are never returned to prompts, logs, traces or
  browser responses.
- Tool results and trace summaries pass through redaction before storage/display.
- Permission and approval checks use the authenticated user, project and tool identity — changing agent or tool IDs
  cannot bypass them; delegated research calls run through the existing Research Agent under that user's session.
- No second secret-management system was built; tools that need credentials use the existing provider/runtime
  configuration server-side and record access metadata (not values) through spans.

## Global controls

`src/agents/control.js` (settings key `agentControls`):
`emergencyStop`, `disabledAgents`, `disabledTools`, `disabledWorkflows`, `maxConcurrency`, `budget`
(`maxModelCalls`, `maxToolCalls`, `maxTotalTokens`, `maxCostUsd`, `maxElapsedMs`) and `providerFallback`.
Emergency stop blocks new runs before any model call; in-flight work completes safely (no silent termination of
irreversible operations). Admin endpoints live under `/api/admin/architecture/controls` (admin-audited).

## Observability

`execution_spans` (`src/agents/traces.js`) stores run/workflow/node/tool/agent IDs, kind, timestamps, duration,
status, retry, token counts, estimated cost + availability, cache status, error class and redacted summary. Admin
views: `GET /api/admin/architecture/observability` (aggregates, recent spans, tool-cache stats, provider summary)
and `GET /api/admin/architecture/runs/:id/trace`. Prompts, private file contents and credentials are never stored.
