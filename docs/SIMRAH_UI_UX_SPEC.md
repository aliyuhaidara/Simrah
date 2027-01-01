# SIMRAH — UI/UX DESIGN AND IMPLEMENTATION SPECIFICATION
## Mandatory companion to the master architecture specification

**Repository:** `aliyuhaidara/Simrah`  
**Applies to:** ordinary chat, Projects, project conversations, agent selection, Project Library, research, coding, documents, data, administration and responsive mobile/PWA experiences.

This document defines the interface and interaction expectations for the Simrah transformation. It supplements `docs/SIMRAH_MASTER_SPEC.md`; it does not replace backend, security, accessibility or acceptance requirements.

## 1. Product experience

Build a polished, modern, calm, premium AI workspace. Use ChatGPT as a reference for interaction quality and clarity, not as a pixel-for-pixel clone. Preserve Simrah's own brand identity, design tokens and existing user familiarity where those patterns remain effective.

The experience must feel like one product. Chat, Projects, agents, files and specialist capabilities must not look like unrelated applications stitched together.

### Experience principles
- Mobile-first, responsive and touch-friendly.
- Clear visual hierarchy and predictable navigation.
- Fast initial rendering and progressive loading.
- Consistent typography, spacing, icons, controls and feedback.
- Minimal clutter; reveal advanced controls when relevant.
- Accessible contrast, keyboard navigation, focus states and screen-reader labels.
- No dead controls, decorative actions pretending to work, or placeholder screens presented as finished features.
- Reuse existing design-system components and styles before creating new ones.
- Avoid broad visual rewrites unrelated to this specification.

## 2. Global application shell

Create a consistent application shell with:
- Persistent primary navigation appropriate to viewport size.
- Main content region with clear page titles and contextual actions.
- User/account menu and settings access.
- Notifications and useful status feedback.
- Responsive sidebar/drawer behaviour.
- Consistent loading, empty, error, permission-denied and success states.

Desktop may use a collapsible sidebar. Mobile should use a compact navigation pattern and drawers/sheets for secondary navigation. Do not squeeze a desktop sidebar onto a phone.

Navigation labels and placement must be consistent. Avoid duplicate links to the same feature in competing menus.

## 3. Ordinary AI chat

Ordinary chat is for conversation and lightweight assistance. It must not expose separate Work or Coding modes.

### Chat layout
- Conversation history/navigation area.
- Clear new-chat action.
- Main message timeline.
- Composer fixed near the bottom and usable with the mobile keyboard.
- Attachment control.
- Send/stop-generation controls.
- Account/settings access.
- Responsive layout that preserves readable message width.

### Composer
Support multiline text, attachments and clear send/stop states. Show selected attachments with filename, type, size where available, remove action and upload/processing status. Prevent accidental submission while an upload is incomplete where required.

Support keyboard shortcuts on desktop, but never make shortcuts the only way to use an action.

### Message experience
- Distinguish user and assistant messages clearly.
- Render Markdown, code, tables, citations and supported rich content safely.
- Provide copy, feedback and other currently supported message actions.
- Support editing user messages and regenerating responses where backend semantics permit.
- Show errors and retry options without losing the user's input.
- Show tool/agent activity only when real execution events are available.
- Keep long answers readable with sensible line length and spacing.

### Lightweight work versus Projects
Simple questions and small conversational tasks remain in ordinary chat. When a request needs persistent files, multi-step execution, coding, research projects or coordinated agents, Simrah should offer to start or continue that work in a Project. Do not silently move a conversation or lose context.

## 4. Projects workspace

Projects are the primary workspace for substantial, persistent work.

### Project entry
Provide a clear Projects landing page with:
- Create project.
- Search and filter.
- Recent and pinned projects where supported.
- Project title, short description and recent activity.
- Empty state explaining the value of Projects.
- Archive and management actions with confirmation for destructive operations.

### Project layout
Use a project-specific navigation structure:
1. Overview
2. Chats
3. Library
4. Tasks
5. Activity
6. Settings

The layout should make the active project obvious and keep project actions scoped to that project.

### Project overview
Show project description/instructions, recent conversations, active tasks, recent files and meaningful activity. Do not fill the overview with fabricated metrics or empty decorative cards.

### Project conversations
- List conversations with meaningful titles and recent activity.
- Create, rename and manage conversations.
- Keep conversation histories independent.
- Make shared project files and instructions available without confusing them with conversation-local attachments.
- Show which agent mode is active for the current conversation.
- Support returning to previous conversations without losing task or file context.

## 5. Agent selection and execution transparency

Agent selection belongs in the project conversation composer/header area and must remain compact.

### Selector
- Default: **Automatic**.
- Manual options: only agents that are enabled and available to that user/project.
- Display selected agent name and a short description on demand.
- Support project default and conversation-level choice.
- Make it easy to return to Automatic.
- Clearly communicate when manual selection is active.
- Do not display unavailable or unauthorised agents as selectable.

### Execution activity
Show concise, truthful status such as:
- Planning the task.
- Researching sources.
- Reviewing project files.
- Analysing a workbook.
- Implementing code changes.
- Validating a deliverable.

Where appropriate, show delegated agents, tool activity, progress, approvals and task outcomes. Do not expose secrets, hidden reasoning or sensitive tool payloads. Activity should reflect backend events, not simulated animations.

## 6. Project Library

Design a file workspace, not merely a basic upload list.

### Main view
Include:
- Breadcrumbs and current folder.
- Search.
- Upload/import action.
- New folder action.
- Sort and filter controls.
- List/grid view where practical.
- File name, type, size, modified date and relevant status.
- Selection and bulk actions where safe.
- Clear empty, loading, extraction-failed and permission states.

### File preview
Use an appropriate preview for supported file types. Show filename, metadata and available actions. For unsupported formats, provide a clear download option rather than a broken preview.

### File actions
Expose only actions the user is authorised to perform: download, rename, move, copy, delete, version history, restore and export. Confirm destructive actions. Make generated files and research materials distinguishable from uploads without creating separate incompatible storage systems.

### Upload and extraction
Show progress and processing state. Explain extraction errors and allow retry when supported. Never imply that a file is searchable or fully processed before the backend confirms it.

## 7. Tasks and multi-agent work

Provide a task view with:
- Task title and concise description.
- Status: queued, running, waiting, completed, failed or cancelled, as appropriate.
- Assigned agent(s).
- Dependencies.
- Progress where measurable.
- Start/update time.
- Output and related files.
- Pause, resume, cancel or retry only when supported by the execution engine.

Task detail should show useful milestones and errors, not hidden chain-of-thought. Preserve task state across refreshes and sessions.

## 8. Specialist experiences

Specialist agents should share the same product shell and interaction conventions. Do not build separate mini-apps.

### Research
Provide research brief, source list, citations, evidence and deliverables. Distinguish verified sources from unverified or conflicting evidence. Make source links usable and show citation context. Provide clear research progress and save research materials into the Project Library.

### Coding
Provide a project-aware coding workspace with file tree, editor/diff or change review where supported, execution output, test results and project file actions. Preserve SIMCODE's actual capabilities and constraints. Show changed files and validation results. Require confirmation for destructive or high-impact operations according to policy.

### Data and documents
Provide suitable previews for tables, spreadsheets, reports and presentations. Make generated outputs easy to inspect, download and save in the Project Library. Show calculation or extraction limitations clearly.

### Creative
Use the same project context, Library and delivery patterns for generated assets. Show previews and supported save/download actions.

## 9. Super Admin Architecture & Workflow Control Centre

This is a specialised administration interface, not part of ordinary user navigation.

Use a structured admin shell with clear sections:
- Overview.
- Providers and models.
- Agents.
- Tools and skills.
- Orchestration and routing.
- Workflow designer.
- Project policies.
- Budgets and usage.
- Permissions and roles.
- Audit log.
- Observability and failures.

### Admin interaction requirements
- Tables need search, filters, sorting, pagination and clear status.
- Forms need labels, validation, help text and safe defaults.
- High-impact changes need clear impact summaries and confirmation.
- Secrets must be masked and never returned to the browser unnecessarily.
- Provide test/dry-run before publishing workflows where feasible.
- Show configuration versions, who changed them and rollback options.
- Separate draft from published configuration.
- Do not expose controls the current administrator is not authorised to use.

### Workflow designer
Provide a readable visual or structured workflow editor. Nodes and connections must represent real executable configuration. Include validation errors, unsatisfied dependencies, test results and publish/rollback controls. A visual canvas without a working execution model is not acceptable.

## 10. Design system and visual consistency

Before introducing new styles, audit existing Simrah design tokens, components and responsive patterns.

Establish or consolidate reusable tokens for:
- Brand and semantic colours.
- Surface/background layers.
- Text hierarchy.
- Borders and separators.
- Spacing scale.
- Typography and line heights.
- Radius and elevation.
- Focus and interaction states.
- Responsive breakpoints.

Use semantic colours for success, warning, error and informational states. Maintain readable contrast in light and dark themes if both are supported. Do not hardcode scattered one-off colours or spacing values.

Use consistent components for buttons, inputs, menus, dialogs, cards, tabs, badges, tooltips, toasts, skeletons and empty states.

## 11. Mobile and PWA requirements

Mobile is a first-class experience, not a compressed desktop page.

Verify at common narrow viewport widths:
- Navigation is reachable and does not overlap content.
- Composer remains usable when the keyboard opens.
- Modals and sheets fit the viewport and scroll correctly.
- Tables and code blocks remain usable.
- File upload and preview work with touch.
- Project navigation does not consume excessive screen space.
- Long titles and filenames wrap or truncate safely.
- No horizontal overflow.
- Tap targets are comfortably sized.
- Existing PWA/offline behaviour is not regressed.

Test on real mobile browser behaviour where available, not only desktop responsive emulation.

## 12. Accessibility and interaction states

Every interactive component must have:
- Accessible name/label.
- Keyboard support where relevant.
- Visible focus.
- Disabled and loading states.
- Error feedback.
- Appropriate confirmation for destructive actions.

Provide skeleton/loading, empty, success, partial-success, error, offline and permission-denied states. Do not use colour alone to convey status.

## 13. Performance

- Reuse shared components and existing assets.
- Avoid loading every project file, conversation or admin record at once.
- Use pagination or virtualisation for large lists where appropriate.
- Lazy-load heavy previews and specialist panels.
- Avoid unnecessary animation and large client bundles.
- Keep mobile interactions responsive.
- Do not fetch data repeatedly when cached state remains valid.
- Ensure loading indicators correspond to real requests.

## 14. Implementation and verification rules

1. Audit the existing UI architecture, routes, components, CSS, design tokens and mobile/PWA patterns before changing screens.
2. Identify the owning page/component and data/API contract for each change.
3. Reuse existing components and preserve current working behaviour.
4. Implement in coherent slices: shell/design system, chat, Projects, project conversations, Library, agent controls, task views, specialist surfaces, admin.
5. Ensure each UI control is connected to a real backend action.
6. Verify loading, empty, error, permission, success and mobile states.
7. Test keyboard navigation and responsive layouts.
8. Run relevant existing tests and add focused tests for new behaviour.
9. Review screenshots or browser behaviour when a browser/testing environment is available.
10. Update `docs/IMPLEMENTATION_STATUS.md` with verified progress.

Do not perform a broad cosmetic rewrite before understanding the current UI. Do not remove useful existing functionality merely to make the interface look simpler. Do not invent backend capabilities to complete a visual design.

## 15. UI acceptance checklist

The UI is accepted only when:
- Ordinary chat is clean, responsive and fully functional.
- Work and Coding are no longer separate ordinary-chat modes.
- Projects are easy to discover and manage.
- A project supports multiple independent conversations.
- Agent selection supports Automatic and authorised manual choices.
- Agent activity reflects actual execution.
- Project Library supports real file operations and previews.
- Tasks show persistent, truthful execution state.
- Research, coding, data, document and creative experiences feel integrated.
- Super Admin has a coherent, permission-aware control centre.
- Mobile/PWA usability is verified.
- Accessibility and interaction states are implemented.
- Existing Simrah functionality and branding are preserved.
- No visible control is merely decorative or non-functional.

**Final principle:** deliver a cohesive Simrah experience, not a collection of visually disconnected feature pages. Design and implementation must follow the actual capabilities, permissions and state of the backend.
