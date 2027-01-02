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


---

# 16. Premium mobile experience — 3.16.1 execution extension

This section strengthens the mobile experience requirements above. It is additive to the existing product and architecture requirements. It does not authorise removal, replacement or simplification of existing Simrah features.

## 16.1 Mobile-first design direction

Treat the phone experience as the reference experience. Desktop and tablet layouts must adapt intelligently from the same design system; do not design a desktop interface first and merely compress it.

The target is a premium, contemporary, calm and confident interface:
- Strong content hierarchy with generous but efficient spacing.
- Clear typography, readable line lengths and consistent text scale.
- Refined surfaces, restrained depth, subtle borders and deliberate elevation.
- Consistent icon family, stroke weight, optical alignment and icon sizing.
- High-quality states for loading, empty, error, success, offline and disabled content.
- Purposeful use of colour; avoid excessive gradients, glow, blur, glass effects or decorative effects that reduce readability.
- Support the established Simrah brand and existing user familiarity. Do not introduce an unrelated visual identity.

The result should feel polished and lightweight on everyday Android phones, not merely attractive on a high-end desktop.

## 16.2 Navigation system

Audit the actual route tree, active navigation, feature flags, role permissions and existing environment boundaries before changing navigation.

### Mobile primary navigation
- Use a compact, safe-area-aware bottom navigation pattern for the most important destinations in each environment where the current information architecture supports it.
- Keep the primary destination count deliberately small. Put less-frequent destinations in a clearly labelled More/Explore sheet or contextual drawer rather than squeezing every module into the bottom bar.
- A floating or elevated bottom dock may be used only when it remains stable, legible and unobtrusive while scrolling, opening the keyboard, viewing sheets and using the device in landscape.
- Make the active destination unmistakable without relying on colour alone.
- Ensure navigation never covers the final content, composer, primary action or system gesture area. Apply environment-appropriate safe-area insets.
- Preserve direct links, deep links, browser history and the ability to return to the correct previous screen.
- Do not hide important destinations exclusively behind gestures.

### Environment-specific identity
School/Learner, Business, Academic Research, Organization Admin and other existing environments may have different primary destinations and workflows. Preserve those differences. They should share the same design language and interaction quality, not be forced into one identical menu.

- Learner/School: retain all existing learning, examination, study, progress, library and learner-support destinations.
- Business: retain its existing business capabilities and Adire identity while aligning its layout, typography, component quality and navigation polish with the wider Simrah experience.
- Academic Research: retain research-specific tools, sources, saved work and project context.
- Organization Admin and Super Admin: retain role-specific controls, permissions and workflows; do not expose administrative features in learner navigation.
- Profile, notifications and account actions should be reachable consistently without displacing high-priority task navigation.

Do not change route names, route guards, feature flags, permission logic or persisted navigation preferences as part of a visual-only change unless a separately tested migration is essential.

## 16.3 Navigation interactions

Use interactions that improve discoverability and speed:
- Bottom sheets for contextual secondary navigation, filters and lightweight actions.
- Drawers for deeper navigation where a sheet is not appropriate.
- Swipe between adjacent content only when the relationship is obvious and a visible alternative control remains available.
- Pull-to-refresh only on views where refresh has a real supported action.
- Long-press only for discoverable, reversible shortcuts; never make it the sole path to an action.
- Back behaviour must respect the current sheet, nested page, conversation and browser history.
- Use clear pressed, selected, loading and disabled feedback.
- Provide keyboard and assistive-technology equivalents for all gesture interactions.

Do not introduce gestures that conflict with Android system navigation, browser edge gestures, horizontal carousels, text selection, document reading or scrolling.

## 16.4 Shared motion and animation system

Create or consolidate a small motion system rather than adding unrelated transitions page by page.

Define reusable durations, easing curves and motion patterns for:
- Navigation and page transitions.
- Bottom dock active-state changes.
- Bottom sheets, drawers, dialogs and menus.
- Tabs, segmented controls and expandable sections.
- Card press/selection feedback.
- Toasts and status changes.
- Loading placeholders and progress indicators.
- Success and error feedback.

Motion must communicate cause and effect, preserve spatial continuity and remain quick. Prefer opacity and transform animations over layout-triggering animation. Avoid animating large areas, expensive blur, constant shimmer or decorative movement.

Requirements:
- Honour `prefers-reduced-motion` and provide an app-level reduced-motion preference if the existing settings architecture supports it.
- Keep essential state changes understandable with motion disabled.
- Do not block interaction until an animation completes.
- Do not fake progress or simulate agent activity. Execution indicators must reflect actual backend events.
- Ensure rapid repeated taps do not create duplicate actions or broken transition states.
- Test on low- and mid-range Android devices or realistic throttled browser profiles where physical devices are unavailable.

## 16.5 Touch, layout and mobile ergonomics

- Use comfortably sized touch targets, aiming for approximately 44–48 CSS pixels for primary controls where layout permits.
- Keep frequently used actions near natural thumb-reach areas without hiding content.
- Avoid dense toolbars; group secondary actions in contextual menus or sheets.
- Prevent sticky headers, bottom docks, banners and composers from stacking over the same content.
- Keep form labels, validation messages and field focus visible when the virtual keyboard opens.
- Support portrait and landscape layouts where the feature makes sense.
- Ensure text resizing and browser zoom do not break core workflows.
- Avoid hover-only interactions.
- Keep reader controls, media controls, file actions and save/share tools accessible on touch screens.

## 16.6 Feature and experience preservation — non-negotiable

This UI/UX work is a strict additive expansion. Do not remove, disable, replace, rename, hide permanently, merge destructively or reduce the capability of an existing feature to simplify the interface.

Before changing a screen, record its current visible controls, routes, permissions, actions, data dependencies and feature-flag conditions. After the change, map every existing capability to its new location and verify that it still works.

Specific preservation rules:
- Keep all existing learner modules, course/subject paths, lessons, tests, examinations, study records, mastery/progress, timetables, practical labs, Deen Academy and library resources available according to their current permissions and rollout state.
- Keep all existing chat, Simrah AI, Work, Coding/SIMCODE, Research, document, file, data, creative and project capabilities intact.
- Keep PDF/Word/image reading, preview, save, download, sharing and other currently supported reader actions available in the context where they are useful.
- Keep Business tools, business dashboard, profile, assistant/chat and existing business workflows. Retain Adire identity.
- Keep every existing Organization Admin and Super Admin workflow, permission boundary and audit trail.
- Preserve offline/PWA behaviour, installability, update flow, authentication, session handling and notification preferences.
- Preserve existing deep links, saved records, user data and API contracts.
- A redesigned navigation menu must provide an accessible destination for every previously available feature. A feature may be reorganised, but not silently discarded.
- If a feature is broken before the UI change, record it as a pre-existing issue; do not claim the redesign fixed it unless it is actually repaired and tested.

Any proposed feature removal, route retirement, data migration or backend contract change is outside this UI-only scope and requires a separately documented reason, compatibility plan and explicit approval.

## 16.7 Screen and component quality

Create reusable patterns for:
- Environment-aware app headers and contextual page titles.
- Bottom navigation and More/Explore sheets.
- Cards, list rows, grouped lists and section headers.
- Bottom sheets, dialogs, drawers and action menus.
- Buttons, icon buttons, form controls and switches.
- Search, filters, sorting and segmented controls.
- Tabs and expandable/collapsible sections.
- Toasts, banners, alerts and inline validation.
- Skeletons, empty states, offline states and retry states.
- Media/document preview surfaces and action toolbars.

A shared component must support the actual roles, themes, states and responsive needs of its consumers. Avoid a one-size-fits-all component that removes environment-specific information or actions.

## 16.8 Mobile screen audit and responsive verification

At minimum, verify these viewport sizes:
- 320 × 640
- 360 × 800
- 393 × 873
- 430 × 932
- 768 × 1024
- 1440 × 900

For each major environment and critical workflow, inspect:
- No horizontal page overflow or clipped controls.
- No overlap with status/navigation bars, notches, safe areas or the virtual keyboard.
- Bottom navigation and sticky composers do not obscure content.
- Sheets and dialogs fit, scroll and dismiss predictably.
- Forms remain usable with the keyboard open.
- Readers, tables, code blocks and long filenames remain usable.
- Touch targets, spacing and typography remain legible.
- Dark and light themes maintain contrast when supported.
- Loading, empty, error, offline, permission and success states are coherent.
- Landscape mode remains usable where supported.
- Screen readers and keyboard navigation can reach all important actions.

Use browser-level tests and screenshots where the repository's tooling supports them. Where automated device/browser testing is unavailable, state the limitation and provide a reproducible manual verification record. Do not claim real-device testing without performing it.

## 16.9 Performance and resilience

- Keep the design system dependency-light and compatible with the repository's supported Node.js/runtime and cPanel deployment model.
- Do not add a UI framework or animation package when existing CSS and JavaScript can deliver the required behaviour safely.
- Avoid loading large icon sets or animation libraries for a small number of interactions.
- Avoid excessive DOM nesting, forced reflows, large shadows, heavy blur and long-running animations.
- Keep scrolling smooth and input response immediate.
- Lazy-load non-critical previews and content using existing loading patterns.
- Preserve offline fallbacks and recoverable states.
- Avoid redundant API requests introduced by navigation remounts or animation state.
- No design change may weaken authentication, permissions, tenant isolation, validation, data protection or auditability.

## 16.10 Implementation sequence and gates

Implement in small, reviewable stages. Do not redesign every module in one uncontrolled pass.

**Stage A — Audit and baseline**
1. Inspect current branch, working tree and project instructions.
2. Read `CLAUDE.md`, `docs/SIMRAH_MASTER_SPEC.md`, this document and `docs/IMPLEMENTATION_STATUS.md`.
3. Map current routes, environments, navigation, design tokens, reusable components and feature flags.
4. Capture baseline screenshots or a written screen inventory for key mobile flows.
5. Run the existing focused test suite and record the baseline.
6. Create a feature-preservation matrix before moving or hiding navigation items.

**Gate A:** No implementation begins until the current navigation and feature inventory is understood. Do not spend tokens dumping the whole repository; inspect relevant files and call paths only.

**Stage B — Design foundation**
1. Consolidate existing design tokens; do not create a competing design system.
2. Standardise typography, spacing, icon sizes, surfaces, borders, radius, elevation and focus states.
3. Build or refine shared buttons, icon buttons, cards, list rows, sheets, dialogs, toasts, skeletons and empty states.
4. Define motion tokens and reduced-motion behaviour.
5. Verify light/dark themes and narrow-screen behaviour if both themes are supported.

**Gate B:** Shared components must be usable in at least two different environments without breaking their distinct workflows.

**Stage C — Mobile application shell**
1. Implement the mobile header and environment-aware primary navigation.
2. Implement More/Explore navigation, contextual sheets and safe-area behaviour.
3. Verify back handling, active states, deep links and history.
4. Verify keyboard, scroll and landscape behaviour.
5. Confirm every prior navigation destination is still reachable.

**Gate C:** Navigation is accepted only when the feature-preservation matrix has no unexplained missing destinations.

**Stage D — Core daily workflows**
Refine the most-used screens in focused slices: Home/dashboard, chat and composer, Projects, project conversations, task views and account/profile navigation. Connect every control to existing APIs and permissions. Do not add speculative controls.

**Stage E — Specialist and environment workflows**
Refine School/Learner, Deen Academy, Library/readers, Business (preserving Adire), Academic Research, Organization Admin and Super Admin. Retain existing environment-specific navigation and capabilities. Work one environment at a time and run its focused regression tests.

**Stage F — Motion, accessibility and performance**
Apply the shared motion system, reduced-motion behaviour, keyboard and screen-reader support, touch ergonomics and performance checks. Remove unnecessary effects that harm responsiveness.

**Stage G — Regression and release readiness**
1. Run unit, integration and API tests relevant to the changed paths.
2. Run browser/E2E tests where configured.
3. Test all required viewport sizes and critical workflows.
4. Compare before/after feature-preservation matrices.
5. Review `git diff` for accidental route, API, permission, feature-flag or data changes.
6. Record screenshots and exact test results where available.
7. Update `docs/IMPLEMENTATION_STATUS.md` with verified work, changed files, tests actually run, known gaps and next steps.

Do not advance past a gate with unexplained failures. Fix regressions before expanding scope.

## 16.11 Definition of done

The premium mobile UI/UX track is complete only when:
- The phone is the reference experience and desktop adapts cleanly.
- Primary and secondary navigation are clear, compact, safe-area-aware and environment-specific.
- Every pre-existing feature remains available and functional under its existing permissions and rollout state.
- Business retains Adire identity while sharing consistent design quality.
- Interactions are responsive, discoverable, accessible and not gesture-dependent.
- Motion is consistent, purposeful, performant and reduced-motion aware.
- Critical mobile workflows work at the defined viewport sizes.
- Existing PWA/offline, auth, routes, data, APIs and permissions are not regressed.
- Tests and browser/device verification are reported truthfully.
- No visible control is decorative or disconnected from real application behaviour.

**Execution principle:** improve the experience around Simrah's existing capability. Do not reduce Simrah's capability to fit the design.
