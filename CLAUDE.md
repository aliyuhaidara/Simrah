

## Simrah transformation mission

The authoritative product and architecture requirements are in `docs/SIMRAH_MASTER_SPEC.md`. Read that document before starting work that contributes to the transformation. Maintain `docs/IMPLEMENTATION_STATUS.md` as the concise source of verified progress.

Transform Simrah into a unified, highly capable AI ecosystem with the breadth and integrated experience expected of a sister product to ChatGPT. This is an architectural transformation, not a cosmetic redesign.

### Mandatory architecture outcomes
- One central AI orchestrator and shared agent runtime.
- Automatic agent routing by default, with explicit manual agent selection in Projects.
- Existing Simrah Research Agent integrated and upgraded, never duplicated.
- Existing Work engine, Coding Agent, SIMCODE, project infrastructure and provider adapters reused and integrated.
- Projects support multiple independent conversations with shared authorised context.
- Every project has a persistent shared Project Library.
- Work and Coding execution happen inside Projects, not as separate ordinary-chat modes.
- Shared tools and skills registry with deferred discovery/loading.
- Multi-agent collaboration and persistent multi-task execution.
- Super Admin Architecture and Workflow Control Centre for configurable providers, models, agents, tools, skills, routing, workflows, permissions, budgets and rollout controls.
- Shared multimodal document intelligence.
- Security, observability, cost controls, migrations and regression testing.

### Implementation rules
- Treat the master specification as the requirements source; inspect current source because the repository may have changed since earlier reviews.
- Preserve existing behaviour, user data, authentication, API contracts, mobile/PWA compatibility and working integrations.
- Do not build a disconnected prototype or stop at plans, mockups or documentation.
- Do not duplicate existing Research Agent, project storage or Work execution systems.
- Implement real backend behaviour, persistence, permissions and usable interfaces.
- Use backward-compatible migrations and provide rollback paths.
- Keep Node.js 22.13+ and cPanel compatibility; avoid unnecessary dependencies.
- Do not claim unsupported runtime capabilities. Respect actual SIMCODE and hosting limitations.
- Keep security boundaries intact: authentication, tenant/project isolation, permissions, validation, secret protection and auditability.

### Token-efficiency rules — mandatory
- Minimise unnecessary Claude Code token use without sacrificing implementation quality, security or verification.
- Start with `git status --short`, then use targeted `rg` searches and inspect only relevant files/call paths.
- Do not recursively dump the repository or read broad files/directories without a concrete need.
- Do not repeatedly read unchanged files; reuse verified findings and inspect diffs.
- Avoid reading minified bundles, source maps, vendor files, generated output, databases, logs or media unless directly relevant.
- Do not repeatedly restate the master specification or generate lengthy plans. Plan only the current phase, then implement.
- Use concise command output, bounded line ranges and filtered test logs.
- Avoid unnecessary documentation, duplicated summaries, speculative refactors and repeated AI calls for deterministic work.
- Use the least expensive suitable model for routine inspection and edits; reserve stronger reasoning for architecture, complex debugging and security.
- Use subagents only for genuinely independent work with clear file ownership. Never have agents edit the same files concurrently. Request concise findings with paths, not source dumps.
- Maintain `docs/IMPLEMENTATION_STATUS.md` with brief verified facts: phase, completed work, changed paths, tests/results, decisions, blockers and next action.
- At each session start, read the status file and inspect only the current task's relevant source.
- Do not reduce testing, validation or security to save tokens.

### Required phase workflow
1. Identify the current phase and exact acceptance criteria.
2. Inspect the minimum necessary source and tests.
3. Identify existing systems to reuse.
4. State a brief hypothesis for non-trivial changes.
5. Implement the smallest complete coherent change.
6. Run focused tests, fix failures and run relevant regression tests.
7. Review `git diff` and ensure unrelated changes remain untouched.
8. Update the implementation status.
9. Continue to the next phase where practical.

Do not ask for approval for routine, reversible implementation decisions. Ask one focused question only when a material uncertainty affects security, data integrity, irreversible changes or a major architectural choice.

### Reporting
Keep reports concise and factual:
- Completed.
- Files changed.
- Tests actually run and results.
- Remaining blockers/uncertainties.
- Next phase.

Never claim tests passed or features work unless verified.


## Mandatory UI/UX specification
- Read and implement `docs/SIMRAH_UI_UX_SPEC.md` alongside the master specification.
- UI/UX is a first-class implementation track, not optional polish. Cover the global shell, ordinary chat, Projects, multiple project conversations, agent selector, Project Library, task views, specialist experiences and Super Admin control centre.
- Audit and reuse existing Simrah design tokens/components; preserve branding and working behaviour.
- Deliver responsive, mobile-first, accessible screens with real backend-connected controls and loading/empty/error/success states.
- Do not build decorative mockups or invent backend capabilities. Verify UI interactions against actual APIs and permissions.
- Follow the UI specification's implementation workflow and acceptance checklist. Keep changes focused and token-efficient.
