# SIMRAH AI — COMPLETE ARCHITECTURAL TRANSFORMATION
## Master Implementation & Execution Specification
### Building Simrah into a Sister Product to ChatGPT

**Repository:** https://github.com/aliyuhaidara/Simrah.git

**Mission:** Transform Simrah into a unified, intelligent, agentic AI ecosystem with the breadth of capabilities, seamless user experience and integrated workflows expected of a sister product to ChatGPT.

This is a comprehensive architectural transformation, not a cosmetic redesign. Consolidate existing capabilities, eliminate fragmented execution pathways, introduce intelligent agent orchestration, strengthen Projects, and establish comprehensive administrative control over configurable architecture.

**Critical preservation note:** Simrah Research Agent, project infrastructure, project coding tools, Work engine and other components already exist. Reuse, refactor and integrate them. Do not recreate existing capabilities as duplicate systems.

---

# 1. Architectural vision

Simrah must become one unified AI assistant with multiple capabilities, specialist agents, shared tools, persistent context and intelligent execution.

Support intelligent conversational AI, Projects, multiple project conversations, automatic and manual agent selection, deep research, coding, data analysis, document creation/editing, web search/browsing, file uploads/processing/generation, multimodal interactions, memory, connected tools/plugins, multi-agent collaboration and multi-task execution.

Core principles:
1. One central AI orchestrator.
2. One unified conversation experience.
3. Multiple specialist agents.
4. Shared tool and skill registry.
5. Persistent projects.
6. Multiple independent project conversations.
7. Shared Project Library.
8. Model-directed execution.
9. Automatic or user-selected agent routing.
10. Comprehensive administrator control.
11. Provider-independent architecture.
12. Secure, observable and cost-efficient execution.

Maintain Simrah's identity, branding, infrastructure and business logic. Use publicly documented OpenAI architectural patterns and APIs as references; do not claim to reproduce undisclosed proprietary ChatGPT internals.

# 2. Repository audit and preservation

Inspect the current repository, branch, working tree and dependencies before changes. Previously identified areas include:
- `src/routes/research.js`
- `src/researchFiling.js`
- `src/routes/chat.js`
- `src/routes/work.js`
- `src/projects.js`
- `src/projectAgent.js`
- `src/routes/projects.js`
- `src/extract/`
- `src/engine/`
- `public/js/chat/`
- `public/js/work/`
- `public/js/code/`
- `public/js/docs/`

Verify current implementation rather than assuming earlier findings remain accurate. Map Research Agent, research chat/filing/citations, project storage/versioning, project coding tools, SIMCODE, Work execution, task planning, providers, tool calling, plugins, file processing and project-conversation associations.

Preserve existing user data, authentication, project ownership, research data/permissions, conversation histories, file storage, provider configurations, SIMCODE, plugins, billing and usage controls. Use safe, backward-compatible migrations and rollback plans. Do not create duplicate Research Agents, project storage or execution engines.

# 3. Central AI orchestrator

Create or refactor one central orchestration layer for all AI execution. It must:
1. Receive and understand requests.
2. Retrieve relevant context and project resources.
3. Determine complexity and create an execution plan.
4. Select agent(s), tools and skills.
5. Delegate and execute.
6. Evaluate results and decide next actions.
7. Validate deliverables.
8. Return results with truthful execution status.

Execution loop:
USER REQUEST → CONTEXT RETRIEVAL → ORCHESTRATOR → PLAN → AGENT/TOOL EXECUTION → EVALUATION → FURTHER EXECUTION → VALIDATION → RESPONSE.

AI reasoning must drive next-action decisions; keyword matching must not be the primary routing mechanism.

Use relevant public architectural patterns: Responses API, function calling, tool orchestration, agent delegation, structured outputs, streaming and multi-agent coordination. References:
- https://developers.openai.com/api/docs/guides/migrate-to-responses
- https://developers.openai.com/api/docs/guides/function-calling
- https://developers.openai.com/api/docs/guides/agents
- https://developers.openai.com/api/docs/guides/responses-multi-agent

Maintain provider adapters and compatibility with Meta, Anthropic, Gemini, OpenAI and other supported providers. Use a common internal model and provider interface.

# 4. Agent ecosystem

Unify capabilities under one extensible agent registry.

## 4.1 General Work Agent
Complex workflows, business operations, planning, administrative work, multi-step execution, general task completion and agent collaboration.

## 4.2 Coding Agent
Repository inspection, code generation, file creation/modification, debugging, refactoring, testing, code review, software/application development, project export and deployment preparation. Reuse project coding tools and SIMCODE; respect actual execution limitations.

## 4.3 Existing Simrah Research Agent
**This agent already exists. Preserve and upgrade the existing implementation. Do not create a replacement.**

Integrate its current research capabilities into central orchestration. Preserve academic research, research workflows, citations, filing, permissions and data.

Support deep/web/academic/scientific/business/market/financial/regulatory/technical research, competitive intelligence, document research, evidence verification, source comparison, research synthesis and cited reporting.

Research workflow:
1. Understand the question and scope.
2. Create a research plan.
3. Discover and retrieve relevant sources.
4. Inspect and extract evidence.
5. Compare independent sources.
6. Verify claims and identify conflicts.
7. Assess credibility.
8. Synthesise findings.
9. Generate cited deliverables.
10. Save materials in Project Library.

Never invent citations, authors, URLs, DOI numbers or publications. Distinguish verified facts, estimates, interpretations and conflicting evidence. Support research briefs, literature reviews, academic reports, market reports, policy analysis, evidence matrices and annotated bibliographies.

## 4.4 Data Agent
Excel, CSV, extraction, reconciliation, cleaning, financial/statistical analysis, validation, dashboards, visualisations and reporting.

## 4.5 Document Agent
Word, PDF, Excel, PowerPoint, reports, editing, conversion, formatting, templates and deliverable generation.

## 4.6 Creative Agent
Image generation/editing, graphic design and supported media generation.

Allow additional agents to be registered administratively without redesigning the application.

Every agent needs a unique ID, name, description, instructions, capabilities, model assignment, tool permissions, skills, input/output schemas, execution limits, timeout, status and version. Use a common execution interface.

# 5. User agent selection

Every project conversation supports:

**Automatic mode (default):** Simrah chooses suitable agent(s). Examples: spreadsheet analysis → Data; PHP application → Coding; Nigerian banking regulation research → Research; management report → Research + Document; research plus implementation → Research + Coding.

**Manual mode:** users can select Automatic, General Work, Coding, Research, Data, Documents, Creative or other registered agents. Support project defaults, conversation-level selection, switching back to Automatic and requests for collaboration.

Respect explicit selection. If another specialist is needed, recommend collaboration and delegate only under the applicable permission/policy. Do not silently replace the user's selected agent.

Provide a compact, responsive agent selector and meaningful execution activity without clutter.

# 6. Project workspace

Projects are the primary environment for substantial work. Each project supports name, description, instructions, multiple conversations, shared Library, tasks, agent execution, dependencies, activity, deliverables, versions, settings, import/export, archive and deletion.

## 6.1 Multiple conversations
Do not constrain a project to one `conversationId`. Implement proper one-to-many project/conversation relationships with migrations and compatibility.

Each conversation has independent message and execution history, agent settings and task associations, while sharing authorised project context and resources. Preserve independent conversation identity.

## 6.2 Navigation
Provide Overview, Chats, Library, Tasks, Activity and Settings. Make the workspace mobile-first and responsive.

# 7. Project Library

Every project has a persistent organised Library and shared source of truth.

Default categories:
- Uploaded Files
- Generated Files
- Research Materials
- Reference Materials
- Working Documents
- Archives

Support custom folders/subfolders.

Operations: upload, download, preview, rename, move, copy, delete, search, filter, sort, metadata, version history, restore, ZIP/TAR.GZ import, selected export and complete Library export.

All authorised project conversations and agents access the same Library. A file uploaded in one conversation must be retrievable from another without re-uploading, subject to permissions.

Index metadata: file ID, project ID, name, MIME type, size, checksum, category/folder, upload date, version, extraction status, searchable content, summary and permissions. Support keyword and semantic retrieval where available. Do not inject every file into every model request.

Every generated deliverable must be validated, saved in the Library, associated with originating conversation and creating agent, timestamped, versioned where appropriate and downloadable.

# 8. Super Admin Architecture & Workflow Control Centre

Build comprehensive application-level control over configurable architecture. Do not hardcode operational configurations that should be configurable.

Manage:
- Providers, models, priorities, fallbacks, capabilities, context limits, token budgets, usage limits and cost policies.
- Agent creation/registration, instructions, models, capabilities, tools, skills, permissions, enable/disable, collaboration, limits, priorities and versions.
- Automatic routing, priorities, delegation, collaboration, parallel/sequential workflows, dependencies, retries, failures, context sharing, tool selection and approvals.
- Tool registration, schemas, permissions, availability, agent associations, skill registration, instructions, versions and activation.
- Project features, agent availability, Library/storage policies, file processing, context, permissions and execution limits.

Existing Simrah Research Agent must be registered and managed here, not duplicated.

## 8.1 Workflow designer
Support agent/tool nodes, conditions, delegation, dependencies, parallel and sequential execution, approvals, retries, failure branches and output validation. Administrators can create, edit, test, publish, version, roll back, enable and disable workflows.

Validate and appropriately approve configuration changes before publishing.

## 8.2 Security
Super Admin has highest application-level configuration authority, but cannot bypass authentication, tenant isolation, essential security boundaries or data protection. Enforce role-based access, audit trails and protected changes.

# 9. Shared tools and skills

Create one shared registry integrating existing built-in tools, plugins, research integrations, SIMCODE, document/data tools, web search, file operations and connected capabilities.

Each tool requires ID, description, input/output schema, handler, permissions, applicable agents, timeout, retry policy, risk and cost classification.

Orchestrator discovers tools dynamically. Use deferred discovery/loading; do not inject every tool schema into every request. Tools and skills must collaborate with agents rather than remain isolated alternatives.

# 10. Multimodal document intelligence

Build a shared file-processing subsystem for supported:
XLSX, XLS, CSV, TSV, PDF, DOCX, supported DOC/PPT, PPTX, TXT, Markdown, JSON, XML, HTML, JPEG/JPG, PNG, WEBP, supported HEIC, scanned documents/OCR, supported audio/video transcription, ZIP and TAR.GZ.

Spreadsheet extraction must handle multiple worksheets, shared strings, cell values, formulas, cached values, merged cells, hidden sheets and row/column coordinates.

Document extraction should preserve paragraphs, tables, page references and structure. Implement batching/chunking for large files, track extraction completeness, and never silently truncate or fabricate information. Share this subsystem across agents and conversations.

# 11. Coding and Work execution

Remove separate Work and Coding modes from ordinary chat. Move substantial work into Projects. Preserve existing Work engine, project coding tools and SIMCODE.

Orchestrator chooses General Work, Coding, Research, Data, Document or collaborating agents. Coding Agent operates in the supported project execution environment and supports repository inspection, file editing, project/application creation, debugging, testing, review, refactoring, export/download and deployment preparation.

Respect SIMCODE and hosting limitations. Do not claim unsupported execution environments. Use existing supported coding and file-transfer mechanisms.

# 12. Multi-task execution

Implement persistent project task management: planning, delegation, parallel tasks, dependencies, progress, cancellation, pause/resume, retry, recovery, history, intermediate results and final validation.

Persist task state. Preserve successful task results when another task fails. Use bounded concurrency and prevent conflicting simultaneous file modifications. Coordinate agents toward shared deliverables.

# 13. Unified chat experience

Create a cohesive ChatGPT-inspired experience with new chat, conversation sidebar, Projects, project creation/conversations, attachments, streaming, agent selection, tool/research/coding activity, file previews, downloads, message editing, regeneration and conversation management.

Remove separate Work selector and Coding mode from ordinary chat. Substantial work happens inside Projects.

Show activity only when real execution events occur, e.g. researching official sources, reviewing documents, analysing spreadsheets, implementing changes or validating reports. Maintain consistent ordinary and project conversation UX.

# 14. Memory and context

Coordinate user memory, conversation history, project instructions, Project Library, project conversations, research sources, agent state and task dependencies.

Retrieve relevant information instead of injecting everything. Isolate projects. Treat uploaded and external content as untrusted; protect against prompt injection.

# 15. Cost and performance

Implement deferred tool loading, relevant skill loading, compact prompts, context retrieval, safe caching, deduplication, batching, provider-aware model selection, execution limits, token budgets, cost tracking, bounded concurrency and cancellation.

Track consumption by user, project, conversation, agent, provider, model and task. Avoid expensive AI calls for deterministic operations. Preserve reasoning and research quality.

# 16. Security and reliability

Preserve and strengthen authentication, project ownership, role-based access, file restrictions, tool permissions, upload validation, archive extraction safety, API key protection, rate limits, audit trails, prompt-injection protection, external-action approval and isolated code execution.

Prevent cross-user/project access. Protect sensitive configuration. Implement safe migrations and rollback.

# 17. Administration and observability

Provide dashboards for agent execution, research, tool calls, project activity, file processing, failed tasks, token consumption, AI costs, model usage, execution duration, error rates and task history.

Provide administrator controls for architecture, agents, tools, skills, providers, budgets, permissions and workflows.

# 18. Implementation phases

Execute in this sequence, adapting only when dependencies require:
1. Repository audit and baseline tests.
2. Architecture mapping and gap analysis.
3. Unified agent runtime and provider adapters.
4. Central AI orchestrator.
5. Shared tool and skill registry.
6. Integrate existing specialist agents, especially Research Agent.
7. Shared document intelligence.
8. Project database and multiple conversations.
9. Project Library, storage, indexing and retrieval.
10. User-selectable agent interface.
11. Project workspace and unified chat redesign.
12. Coding Agent and Work engine integration.
13. Multi-task orchestration and recovery.
14. Research integration and deliverables.
15. Super Admin Architecture & Workflow Control Centre.
16. Security, observability and cost controls.
17. Integration and end-to-end testing.
18. Production packaging and deployment documentation.

# 19. Mandatory acceptance tests

At minimum verify:
1. Ordinary conversational chat.
2. Automatic agent selection.
3. Manual agent selection.
4. Switching between automatic/manual.
5. Agent collaboration.
6. Model-directed tool calling.
7. Multi-step tool execution.
8. Existing Research Agent functionality.
9. Deep research with genuine citations.
10. Research document storage.
11. Multiple conversations per project.
12. Shared project file access.
13. Library upload/download.
14. Library search.
15. Folder organisation.
16. Generated artifact storage.
17. Multiple-worksheet XLSX extraction.
18. Large-file completeness.
19. Parallel tasks.
20. Dependent tasks.
21. Task recovery after restart.
22. Coding Agent execution.
23. Work Agent execution.
24. Administrative agent configuration.
25. Administrative workflow modification.
26. Workflow versioning/rollback.
27. Tool permission enforcement.
28. Project access isolation.
29. Token/budget enforcement.
30. Existing functionality regression tests.

A UI is not proof of completion. Verify backend execution, persistence, permissions and actual deliverables.

# 20. Execution rules

- Work directly in the existing repository and inspect current source first.
- Do not create a disconnected prototype.
- Do not duplicate Research Agent, project storage or Work engine.
- Preserve working functionality and user data.
- Implement real migrations and backward compatibility.
- Maintain Node.js/cPanel compatibility.
- Avoid unnecessary dependencies.
- Use feature flags where appropriate.
- Ensure controls perform real actions.
- Never fabricate tool results or claim unverified completion.
- Keep implementation token-efficient: targeted inspection, no repeated reads of unchanged files, concise logs, judicious subagents and no redundant documentation.
- Do not compromise tests or security to save tokens.
- Run focused tests after each stage and regression tests at integration milestones.
- Maintain a deployable state and document decisions.

# 21. Final acceptance criteria

Complete only when:
- Simrah operates through one unified AI experience.
- Users can select an agent or use automatic selection.
- Orchestrator coordinates agents and tools intelligently.
- Existing Research Agent is integrated.
- Projects support multiple independent conversations.
- Each project has a persistent shared Library.
- Authorised agents/conversations share resources.
- Work and Coding operate inside Projects.
- Multi-task execution is reliable.
- Super Admin controls configurable architecture/workflows.
- Administrative changes are validated, versioned and auditable.
- Existing functionality remains operational.
- New features pass meaningful end-to-end tests.
- Application is packaged for deployment.

# 22. Mandatory UI/UX specification

The detailed screen-by-screen interface, responsive behaviour, design-system, accessibility, interaction and UI acceptance requirements are defined in `docs/SIMRAH_UI_UX_SPEC.md`. Read and implement that companion specification alongside this master document. UI implementation is mandatory; do not stop at backend architecture or visual mockups.

**FINAL DIRECTIVE:** Build Simrah into a sister product to ChatGPT: a unified, capable, extensible AI ecosystem rather than disconnected AI features. Preserve and evolve existing infrastructure. Implement actual backend, orchestration, database changes, interfaces, integrations, security and testing. Do not stop at planning, documentation, frontend mockups or partial features.

**BUILD. INTEGRATE. TEST. FIX. VERIFY.**
