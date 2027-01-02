## 3.16.1 — Reliability, Intelligence & Operations Upgrade

- **Premium mobile UI/UX (Section 16):** additive final layer `public/css/premium.css` with consolidated spacing/type/radius/motion/semantic/safe-area tokens and refined buttons, inputs, cards, rows, toasts, skeletons, empty states and focus/pressed/disabled states; mobile topbar and bottom dock polish (safe areas, clearer active destination with shape+weight+indicator, keyboard-open hiding, 320px-safe sizing); More tray swipe-down dismissal and Tab focus trap; mobile sheet/dialog safe-area, grip and scroll containment; calmer chat status and 42–44px composer controls; Projects/admin touch targets, sticky table headers and wrap polish; environment-aware `data-env` tag; Home hero ask bar no longer clips at 320px; Business Adire identity, Research shell and all routes/features preserved unchanged (matrix in `docs/UI_PREMIUM_MATRIX.md`). Verified live at 320/360/393/430/768/1440 viewports with zero horizontal overflow.
- **CI regression fixed:** `/api/admin/architecture` and `/api/admin/workflows` now belong to the Simrah & chat admin area (`src/adminAccess.js`), so every admin API section maps to an area again.
- **Unified agent runtime:** structured tool manifests are the source of truth; full tool schemas reach provider calls; strict argument validation and unknown-tool rejection; bounded iterative `discover_tools` (2 rounds, 12 selected tools, 20 executions, dedupe); Research tool IDs delegate to the existing Research Agent through a `research` tool instead of duplicating handlers; shared aggregate run budgets (tokens, estimated cost only when priced, model/tool/discovery calls, elapsed time) inherited by child agents; deterministic context economy with per-section accounting; cancellation/timeout propagation with terminal-state guards; deterministic guardrails (injection boundaries, secret redaction, citation validation, artifact integrity); explicit approvals bound to exact tool, arguments, user, project, run and expiry.
- **Durable workflow engine:** correct partial approvals (only explicitly waiting gates resume; unapproved gates stay waiting; pending/future nodes cannot be pre-approved), rejection decisions, persisted approval metadata (`workflow_approvals`); active cancellation controller with guarded transitions and preserved checkpoints; idempotent recovery records (`workflow_node_runs`) with explicit `unknown` state requiring `retryUnknown` for unsafe interrupted nodes and auto-retry for read-only tools; dependency validation for node references; versioned typed node contracts with input/output validation (loop/wait reserved and rejected until supported); aggregate workflow budgets.
- **Tool governance and token economy:** per-manifest cache policy; durable safe tool-result cache (`tool_cache`) for pure deterministic tools with version/user/project scoping and TTL; per-run and per-node/tool accounting; execution spans (`execution_spans`) with redacted summaries only; background AI audit documented.
- **Coding context:** deterministic repository map (symbols, imports/exports, test associations, approximate flag), symbol-aware retrieval with exact line ranges, project tool `map`/`search` actions, optimistic `version` check on edit, structured handoffs, static-only sandbox-provider interface and truthful coding task reports.
- **Document intelligence and research:** chunk records linked to file version with page/section/sheet/cell-range/citation metadata, bounded hybrid retrieval with strict token budget, converter registry with additive ICS/email/EPUB support, evidence records and citation verification status from the existing Research Agent output.
- **Admin operations and governance:** global controls with emergency stop/concurrency/budgets, admin observability and run-trace endpoints, admin UI cards for skill governance/global controls/execution trace, artifact completion validation, skill manifest approval/installation/rollback governance, and project membership architecture/threat model documentation (RBAC implementation deferred).
- **Verified:** new `v3161-runtime` (19) and `v3161-http` (4) behavioural suites plus existing 3.16 suites pass; full `npm test` recorded in `docs/IMPLEMENTATION_STATUS.md`. Not browser-tested, not live-provider-tested, not deployed.

## 3.16.0 — Unified orchestration, Projects workspace, shared Library and executable workflows

- **Central orchestration and agent registry:** one orchestrator routes each request automatically with model-directed agent selection (deterministic fallback when unavailable), honours manual agent/workflow selection, retrieves bounded project brief/instructions/Library context, and delegates to existing engines — the existing Research Agent (`researchChat`), Work engine, Coding Agent project tool, plugins and built-in tools. Agent registry supports built-ins, custom admin-registered agents, validation, tool permissions, limits and draft → publish → rollback with version history.
- **Shared tool and skill registry:** deferred compact tool discovery, on-demand schemas, per-agent permission enforcement and execution through existing handlers (built-ins, plugins, project tool, SIMCODE control, Research tools); skills/starters from the existing catalogue.
- **Projects workspace:** multiple persistent conversations per project with independent messages, titles, manual/automatic agent selection, streaming activity, Stop/retry, attachments, overview, task history, activity timeline and settings (instructions, default agent, archive, export, delete). Chat can move a completed conversation into a Project with its recent context preserved.
- **Project Library:** persistent shared per-project file store with default + custom folders, upload, versions/restore, rename, move, copy, delete, search/filter/sort, previews, verified ZIP export (all/folder/selection), hardened ZIP/TAR.GZ import, quota enforcement, generated-deliverable storage with conversation/agent provenance, and bounded retrieval for prompts.
- **Executable workflows + Super Admin Architecture Control Centre:** admin UI/API for providers/models (masked keys), agents, shared tools/skills, routing and structured workflow designer — agent/tool/condition/approval nodes, dependencies, bounded parallel/sequential execution, templates, conditions, retries, failure branches, output validation, approvals, cancellation, dry-run, draft/publish/discard/versioned rollback and recent runs. Interrupted workflow runs recover and resume.
- **Shared document intelligence:** multi-sheet XLSX extraction (formulas, cached values, merged cells, hidden sheets/rows/cols, coordinates), CSV/TSV/JSON/XML/HTML/ZIP extraction, PDF completeness metadata, chunking and honest extraction statuses; explicit opt-in AI OCR, audio transcription and scanned-PDF reading using existing helpers under budget/ledger controls.
- **Unified ordinary chat:** ordinary Chat no longer exposes separate Work or Coding Agent selectors; substantial work is guided to Projects (with a real context-transfer action), while existing Work/Coding APIs remain compatible for saved data and project shortcuts.
- **Observability and recovery:** admin analytics operations snapshot now includes Library extraction counts, workflow runs by status/approval/failure, agent runs by status/agent and task states (aggregates only, no prompts/content).
- **Known limits:** structured workflow editor (no drag-and-drop canvas); approvals resume via JSON request; real external OCR/transcription and scanned-PDF paths tested with mock providers only; no detached pausable worker for streamed Work tasks; full 30-item acceptance E2E and real mobile-device testing not completed; deployment/merge not performed.

## 3.15.1 — Chat message box stays at the bottom

- **Fixed on phones:** the message box floated in the middle of a new chat, and stayed behind when the keyboard opened. A hidden project bar was shifting the screen layout. The box now sits at the bottom, just above the keyboard.

## 3.15.0 — Projects in Chat, PHP support, resilient AI and measured Work

- **Projects in Chat:** attach a project ZIP in Simrah Chat to store it securely (secrets and junk files excluded), see its structure and languages, ask Simrah to review, debug or change it, and download the updated project ZIP — all without opening SIMCODE. Project context carries across messages, Work and Coding Agent, with automatic secret filtering, quotas, version history, diff, restore and undo.
- **Shared projects in SIMCODE:** open a Chat project in SIMCODE (`Project` sheet), edit with automatic versioned sync, conflict protection, project status, pending changes, account version history and downloads; Open in Chat returns with the project restored.
- **First-class PHP support:** recognises plain PHP, Composer, Laravel, CodeIgniter, WordPress and related projects (frameworks, controllers, models, routes, migrations, PDO/MySQL access, tool configs); adds PHP working guidance and a static validation action (composer/lock checks, `php -l` syntax lint only where a PHP CLI exists, JSON/JS syntax, duplicate routes, missing-reference observations). Uploaded PHP and tests are never executed in the app process; reports say exactly what was checked and what was not run.
- **Coding Agent depth:** glob, undo, base-version conflict-safe saves, static diagnosis, reliable save confirmation, split-view edit persistence fixes (answers, files, pin notes).
- **Work orchestration:** explicit task states (pending, planning, running, waiting, validating, completed, failed, cancelled), dependency handling, bounded transient retries, cancellation, and artifact validation before a task reports completion.
- **AI reliability and context:** bounded jittered retries, per-provider/model circuit breaker, outage fallback routing, cancellation-aware calls, deterministic model routing using existing configured models, context budgeting/pruning, and meaningful streaming phases (Connecting, Thinking, Generating, Validating, Completed, Failed).
- **Billing, monitoring and performance:** admin analytics by provider, model, feature and organisation with estimated vs confirmed provider cost kept separate; operations snapshot (projects, storage, PHP, Work, queues, credits, failures, denied access, blocked messages); idempotent replay of chargeable Chat/Work requests (no duplicate provider call or deduction); streamed first-token latency recorded and reported with provider durations separately.
- **Security fixes:** split-view persistence, discovery fail-closed manifest handling, enforced `MAX_TREE`, per-hop redirect host validation, safe ZIP extraction (traversal, duplicates, links, bombs, limits), duplicate offline job dedupe, accurate Coding Agent cost metadata, CI in-app update archive naming.
- **Known limits:** PHP tests/analysers are not executed on this hosting setup (no isolated worker); detached server-side background Work jobs are not implemented; SIMCODE sync and UI changes are tested by static/helper tests and HTTP tests, not browser E2E; confirmed AI cost is only as complete as administrator-recorded provider payments.

## 3.14.1 — Admin Coding Agent page works

- **Fixed:** the Administration → Coding agent page now loads correctly. The route was registered but the page file was missing from the update archive.

## 3.14.1 — Coding Agent admin page access fixed

- **Fixed:** the Coding Agent administration page now appears in the Developer tab and is accessible to administrators with Developer access. Previously it redirected to home because the route was not mapped to the Developer area in the admin access control.

## 3.14.0 — The Coding Agent chat is built for developers

- **Developer start screen** with Build, Review, Debug and Explain, and a command bar above the message box.
- **Commands in the chat, with no AI:** /files, /read, /grep, /glob, /diff, /undo, /todos, /new, /init, /rename, /delete, /skills, /help. Typing / lists them.
- **Changes card:** after a job, each file the agent changed with lines added and removed, the difference, Undo changes and Open in SIMCODE.
- **Code blocks:** syntax colours, line count, copy, save into the project, and run on the device (JavaScript and HTML) with the output beside the chat.
- **Fixed:** loose "Split", "Preview" and "ready" text on ordinary chats; the output panel could not be closed on phones; the administration button covered Send on computers; a tool call written without "args" ran as an empty call.

## 3.13.1 — Coding theme follows the app; Work results are cards

- **Fixed:** the Coding Agent theme stayed on ordinary chats after the mode was switched off or left — its stylesheet now leaves again the moment the mode goes off.
- **The coding theme matches Simrah:** light surfaces in the light app, ocean dark in the dark app, instead of a separate dark-first palette; code windows keep their editor-dark look on purpose.
- **Finished Work reads as its own results:** each job answers in its own themed card — status, title and the route that did it — inside the Work panel, instead of a numbered list in ordinary chat text.

## 3.13.0 — Work gets its own room

- **Work:** the capability formerly shown as "several jobs at once" is called Work everywhere a person sees it — chat, administration, access labels and the landing page. Nothing inside changed.
- **Work environment:** while Simrah works, the jobs appear as their own themed space — a band, a progress rail, one card per job and a live step ticker — instead of a plain list in the reply; finished work folds back into the same summary line.
- **Split workspace:** a Split action on Work messages opens the answer and made files beside the conversation (desktop) or above it (phones): tabs per file, HTML previews live in a sandboxed frame, editing in place saves to the conversation, and numbered comment pins can be dropped on what you see.
- **Measured routes:** every finished job records the route that did it, whether it worked and how long it took — no personal content — so Administration shows success, failures and speed per route with honest suggestions.
- **Capability catalogue:** one view of everything Simrah can do (tools, plugins and skills, free sources, documents she writes herself, starters, SIMCODE, Pocket Simrah, the AI) with what each needs, derived from the definitions themselves.
- **Skill checks:** before installing a GitHub project, administrators can see its risk class, age, licence, network claims and anything similar Simrah already does — read from metadata only; installs stay switched off until reviewed.
- **Offline continuity:** jobs a phone could not finish now wait in the outbox — kept whole, never sent twice, delivered by themselves when the connection returns.
- **Notifications ask:** "Not now" is remembered between visits, and a browser that blocked notifications outright is never asked again.
- Coding Agent preview: apps that save data no longer crash (browser storage now works in the preview), forms can be submitted, and confirm, alert and prompt answer instead of doing nothing.
- Coding Agent uses fewer AI tokens: its instructions on each step are about 60% smaller, and a starter now returns its page files so no extra step is spent reading them.
- A file change without "run" is no longer reported as a failed run.

## 3.12.0 — New charts, expert guides, and the Coding Agent fix

- **Insight Studio** has six more chart types, drawn with Apache ECharts from our own server: donut, tree map, funnel, heat map, radar and gauge (with a target you type). They work on the dashboard, in slides, reports and saved pictures.
- **Coding Agent guides:** expert guides from addyosmani/agent-skills, ponytail, taste-skill, open-code-review and two from scientific-agent-skills. Only the guide a job needs is sent to the AI. Licences are in vendor/agent-skills.
- **Fixed:** the Coding Agent was hidden from students, business and research accounts even after an administrator gave it to them.
- **Fixed:** the SIMCODE tab and button no longer show when SIMCODE is switched off.

## 3.11.0 — Server tools kit and charts library

- `tools/vps`: one script installs Watchman (sanctions screening) and DocuSeal (signing) on a VPS, open to that server only.
- Apache ECharts 6.1.0 added under `public/vendor/echarts` (not used by a screen yet).

## 3.10.1 — The Coding Agent stops repeating itself

- The agent is stopped from checking the same files again and again, and older results are trimmed less.

## 3.10.0 — Less AI, more ready-made; a new SimBrowser

- **Starters:** modern dashboard, landing page, mobile app, 3D scene and animation. Ask "build me a dashboard" (no AI used), type `/new dashboard` in SIMCODE, or pick one under New project.
- **Fewer tokens:** older tool results and file contents are no longer re-sent on every step, and at most one plugin playbook is added to a coding job.
- **Skills:** the Coding Agent can save notes on how to do things and reuse them on this device. The AI model itself is not retrained.
- **SimBrowser:** new look, suggestions as you type, sums in the address bar, choice of search engine.

## 3.9.3 — Coding Agent fixes found by testing

- **`/plan` now really changes nothing.** Before, a plan request could still edit or delete files.
- A slightly malformed or cut-off request from the AI is repaired or asked for again, instead of showing you raw code.
- Exact edits work on files with Windows line endings; over-long files are refused instead of being cut.
- The step-by-step progress stays visible after the job finishes.
- The chat header stays on one line, and the waiting-messages box is smaller.
- Search and terminal lines such as `grep -n button style.css` or `wc -l` now work.

## 3.9.2 — Zip files in chat

- Attach a .zip and Simrah lists what is inside and reads the text, code, PDF, Word and Excel files in it, up to a size limit. Keys and `.env` files are not read.

## 3.9.1 — SIMCODE works inside the chat

- The Coding Agent runs SIMCODE out of sight in the chat, on the web and in the Android app. No second tab.
- It can use terminal commands (ls, cat, grep, run, test, python, sql, diff, undo, rm, mv). This is not a real shell.
- While it works, each step is shown in plain language.

## 3.9.0 — The Coding Agent works on a project the way a coding assistant does

- **Project tools in SIMCODE:** list, read by line, find files, search inside files, exact-text edits (one or several at once), write, rename, delete, a task list, changes view and undo.
- **Project notes:** a `SIMRAH.md` file holds the rules of a project; the agent reads it first.
- **Plan first:** start a message with `/plan` and nothing is changed until you approve.
- **Up to 8 tool rounds** for a coding job, so it can read, edit, run and fix. A long job uses more AI than before.
- **Free commands** in the SIMCODE terminal: `/files`, `/read`, `/grep`, `/glob`, `/diff`, `/undo`, `/todos`, `/init`, `/delete`, `/rename`.
- The browser sandbox has no shell, git or package installer.

## 3.8.0 — The 3.7.x releases together with Android notifications, "Open with Simrah" and Simrah learning by herself

- **SIMGRAB Research** (from pull request 3): protocol checks, resumable downloads and HLS/DASH analysis in the Research environment. Fixed before release: the server gateway refused every normal IPv4 website. The gateway is now off for researchers until an administrator switches it on (Administration → Research), and what it fetches is always saved as a file, never shown as a page of Simrah.
- **Simcut:** 14 more ready-made videos (now open, hiring, price list, services, savings offer, fraud alert, public notice, birthday, anniversary, condolences, Ramadan, admission, three tips, thank you). **Import from elsewhere:** Drive and other apps, clipboard, SIMFILES, a direct link, and free pictures.

- **More that Simrah does herself, with no AI cost.** New desk skills: Excel and Google Sheets formulas, common regex and SQL, action items from notes, comparing two texts, a status report from your points, and starter documents (SWOT, risk assessment, incident report, project plan, password policy, account-opening checklist, reply to a query). They work on the phone, offline too.
- **Her Work tools now answer in Chat.** Percentages, sums, averages, units, dates, loans, savings, break-even, GPA, time zones, passwords and more are answered by the tool, without first asking the AI what you meant.

- **Android app 1.6.0:** Simrah appears under "Open with" and "Share" for documents, PDFs, pictures and videos, up to 250 MB a file. Words and links shared to her go to the chat. This needs the new APK.
- **Simrah for Android notifications** now carry her picture and buttons. A prayer alarm can be ticked "I've prayed" from the notification. This needs the new APK.
- **Simcut on Android** takes several pictures and videos at once. This needs the new APK.
- **Android app 1.5.0:** the app icon shows her whole face on round and square launchers.
- **Insight Studio** has a fuller guide, also as a PDF to download.
- **Simrah learns without waiting for approval.** On first start, what was waiting is put to use, except answers people marked wrong. The AI also writes answers for questions she could not answer, up to the daily limit, which spends AI credit. Administrators get an email of what was added, at most once an hour. All of this can be changed under Administration, Her mind.
- **The quick tour and the welcome video** show what Simrah does today.

## 3.7.7 — Editable Coding Agent model

- **Coding Agent model:** administrators can now type a provider model ID directly instead of being limited to a dropdown of configured Main/Fast/Solve models. The saved selection is used for Coding Agent requests; leaving the field blank restores the configured main model.

## 3.7.6 — Advanced graphic design skills and spreadsheet templates

- **Advanced graphic design:** Simrah's Brand Studio, Business AI image tools, and Image Studio now use stronger design guidance for visual hierarchy, composition, typography, contrast, brand fit, safe margins, and accurate supplied copy. Design prompts preserve the requested output schema and do not invent business facts.
- **Spreadsheet template population:** the built-in filler handles compact NIP headers, supplied bank-code references, multiple payment tabs, total-paid columns, text identifiers, and incomplete payment rows. Simrah's spreadsheet AI guidance now covers general template matching and reconciliation.
- **Chat and Coding Agent:** selecting Coding Agent keeps Chat in place. A separate workspace button opens SIMCODE on request. The plugins icon is removed from Chat.

## 3.7.5 — Coding Agent controls SIMCODE, Python, SQL and model

- **Coding Agent to SIMCODE:** while Coding Agent mode is active, Simrah can inspect the open project, open the terminal, write project files, run the browser preview, and return runtime output through a user-scoped bridge.
- **Python:** SIMCODE runs Python in a lazy-loaded Pyodide worker. Code stays in the browser; the dedicated sandbox can fetch runtime assets and built-in packages from the pinned jsDelivr Pyodide distribution only.
- **SQL:** scripts run in a temporary in-memory SQLite worker with a strict time limit and no extension loading or file-backed database access.
- **Coding Agent model:** administrators can choose one of the configured Main, Fast or Solve model slots independently from ordinary chat.

## 3.7.4 — Custom app folders and premium app landing screens

- **Apps screen folders:** administrators can create, rename and delete folders, and move apps into them from Administration → Apps and features. Folder settings are shared; search, pins, featured apps and access rules continue to work.
- **Premium app landing screens:** app homepages now show a restrained, animated 3D accent made with CSS. It adds no model downloads or rendering engine and stops moving when reduced motion is requested.
- **Coding Agent:** administrators can enable or disable the chat mode from Apps and features. Coding requests use enabled Chat plugins and matching skill playbooks.
- **Android APK:** the GitHub Actions cloud build now runs for app source updates as well as Android project changes and labels the build 3.7.4.

## 3.7.3 — ECC import no longer downloads the full repository

- **ECC skills and agents import** now reads only the skill and agent Markdown files from a pinned GitHub commit, so the repository's full archive no longer hits the 15 MB plugin download limit.

## 3.7.2 — SIMBROWSE, SIMCODE and ECC skills

- **SIMBROWSE** adds an in-app search and browsing workspace, saved and recent links, external open, and handoff to Simrah AI and Simrah apps.
- **SIMCODE** adds contextual AI follow-ups and a GitHub skills and plugins entry point.
- **ECC import** brings ECC skill files and agent role prompts into the GitHub playbook manager. Agent prompts guide Simrah as playbooks; they do not start separate agents or run repository scripts.
- **Simrah Docs** improves the mobile layouts for Writer, Sheets and Slides while retaining local editing and existing Simrah assistance.
- **SIMGRAB** remains for direct public file URLs accepted by their source; it does not extract protected streams or bypass access controls.

## 3.7.1 — Creator Workspace, Automations, SIMGRAB and SIMFILES

- **Creator Workspace** connects Image Studio, Simcut, Simrah Player and Simrah Docs, with per-project publishing checklists.
- **Automations** adds starter routines and a builder for saved multi-step workflows with repeat preferences. Steps are opened by the user; background scheduling is not enabled in this release.
- **SIMGRAB** saves public direct file URLs when the source permits browser downloads. It does not extract protected streams or bypass sign-in and site access controls.
- **SIMFILES** adds a local file workspace for files and folders the user selects, with search, previews, sorting, favorites, rename, export, trash, restore and bulk actions.
- **Search** now includes SIMFILES names, creator projects, saved workflows and SIMGRAB history.
- **Simcut and Player** include the recent multi-file selection and viewer improvements.

## 3.6.1 — Faster on phones, fingerprint sign-in in the Android app, and a download address for it

- The first opening asks for all of the app's scripts at once, and the opening picture is far smaller.
- Phones no longer blur behind the top and bottom bars, which made scrolling drag.
- On a slow line, saved screens appear after a few seconds instead of after twelve (not straight after a change).
- Android app 1.4.0: fingerprint sign-in (Android 9 and newer). Set it up under Profile, Sign-in and devices.
- `/android` is a page to share: one button downloads the app file, with the install steps.

## 3.6.0 — One Simrah AI chat, a stronger sign-in, a Player that edits, new designs, and Simrah for Android

- **Chat and Work are one.** There is one Simrah AI chat. She sees by herself whether you want an answer or a piece of work (a document, a table worked out, a plan, a web page), also when one message asks for several things, and keeps the work beside the chat. Old Work jobs open from the same list. With the AI off, or with no internet, she still writes documents, answers questions about a table and answers from her own knowledge. The administrator's switches stay as they were set.
- **A stronger sign-in page.** The form is there at once. Sign in with email, phone number or user ID; with a password, a six-digit code by email, or a fingerprint or face. Two-step sign-in with backup codes. Profile → Sign-in and devices shows where the account is open and closes any of them. Too many wrong tries make a wait that counts down. The page never tells a stranger whether an account exists. The administrator chooses the ways in under Administration → Sign-in & security.
- **Simrah Player: a new playing screen.** Swipe for sound, light and place in the video, tap twice to jump, hold for double speed, pinch to fill the screen, lock the screen, repeat a part, equaliser, sleep timer, subtitles, and a small window over other pages. It starts again where you stopped, and files can be kept for use with no internet.
- **Simrah Player: an editor for video and sound.** Trim, cut a part out, join files, crop, turn, mirror, shapes for WhatsApp status and others, looks and colour, speed, noise taken out, silent parts taken out, louder, equaliser, change of voice and pitch, karaoke, music that goes down when somebody speaks, titles and subtitles, undo and redo. Save as video, MP3, M4A, WAV or a picture. Everything is worked out on the phone: nothing is uploaded, no AI is used, and the original file is never changed.
- **New designs, on phones and computers.** A side menu that folds to its icons (Ctrl B) and shows what was used lately. Ctrl K opens a search over the page: applications, things to do, settings and the pages of Administration. Notices stand in a small pile, with an undo, and can be swiped away. Pull a page down to load it again, and pull a sheet down to close it. Home shows what you were doing in every application, the next prayer with the time left, and the last seven days of study. Pictures in chat open over the whole screen and follow the finger. Profile stands in two parts on computers.
- **The badge** stands once on each page, and opens with its lights on.
- **Simrah for Android,** an application of its own (mobile/android) that does not need Chrome. Prayer alarms, azkar, study sessions, reminders asked for in chat and My Faith ring from the phone itself, also after a restart. With the Firebase key saved under Administration → Phone apps → Android app notifications, the server sends every reminder, also when the application has been closed for a long time, and the phone's own alarms are taken away so nothing rings twice. Without the key, the phone goes back to ringing by itself.
- **Office Desk, Insight Studio and Audit House** come from version 20.6 of the haidar.com.ng site.

## 3.5.0 — Simcut, a video editor with no watermark that works without AI and without internet

- **Simcut is a new application inside Simrah,** at Apps → Create → Simcut. It was planned from a review of CapCut and of what its users complain about: tools that turn out to be paid when the video is ready, exports that are blocked or fail, and wide rights over what people upload.
- **Nothing is locked and nothing is added.** No watermark, no paid tools, no account elsewhere. Videos stay on the phone: they are opened, edited and exported there, also with no internet.
- **The engine works without AI.** Cut, join, trim, speed and slow motion, backwards, freeze, pictures on top, crop, turn, mirror, shapes for WhatsApp status, TikTok, YouTube and more, 24 looks and colour by hand, 24 transitions, effects, words, stickers, green screen, cutting a person out, hiding a face or number plate, following a face or an object, steadying a shaky video, finding the shots in a long video, and mending light and colour.
- **Sound.** 21 pieces of music and nature sounds made by the app itself, so nobody can claim them, hand-drum pieces among them, and sound effects. Noise taken away, clearer voice, voice changes, music that goes down when somebody speaks, pauses cut out, and cuts on the beat.
- **Captions in any language without AI.** Write or paste what is said, and Simcut listens for the speech and lays the words along it. SRT and VTT files can be opened and saved.
- **Tell Simcut what to do,** by writing or speaking: "cut the pauses, add calm music and make it for TikTok". It understands orders in English, Hausa, Yoruba, Igbo, Pidgin, French and Arabic without AI, and says which part it did not understand.
- **Make it for me** chooses the best moments, puts them on the beat, mends the light and adds music. **18 ready-made videos** for shops, food, houses, weddings, naming days, Eid, Jumu'ah, lessons, results, news, thanks and more: add your pictures and write your words.
- **Camera with words to read** beside the lens, and voice-over while the video plays.
- **An export that stops goes on** from where it was. Choose WhatsApp (under 16 MB), status in parts of 30, 60 or 90 seconds, high quality up to 4K, or little data. The time left is shown.
- **A project can move to another phone** as one file.
- **Optional AI, off until you allow it.** Apps and features → "AI in Simcut" adds captions written from the speech, captions in another language, words read by Simrah's voice, and help with unusual orders. Only sound or words are sent, never the picture. Everybody has a daily share.
- **Switches.** Simcut has its own switch on Apps and features, and can be given to one person from their page.
- **Lighter updates for what you use.** Simcut is fetched when it is first opened (about 0.8 MB), then kept for use with no internet, and an update brings along what the phone already had. It can also be fetched ahead under Profile → Device → My data and offline.
- **More languages heard.** Speech in Arabic, French, Swahili and Urdu that is sent to the server is now written down in its own language. Before, the server took it for Hausa.

## 3.4.0 — Office Desk inside Simrah, her own mind without the AI, and work that goes on offline

- **Simrah thinks for herself.** With the AI off, or with no internet, she answers from her own knowledge: school subjects, meanings of words, sums and problems worked out step by step, spelling and grammar, everyday advice, and questions about the app. She says so when she does not know, and keeps the question (without the person's name) so that she can be taught.
- **She learns, and you decide.** Administration → Simrah → Her mind: teach her an answer, bring in a list, see what she did not know, approve or refuse what she has learned, and try her with the AI off.
- **More languages, not only Hausa.** Chat, voice, recipes, Reset & Rise and the family pages offer Hausa, Yoruba, Igbo, Pidgin, Fulfulde, Igala, French, Arabic, Swahili and more. Some languages need the AI for a full answer.
- **When somebody may be in danger,** the help lines and the call buttons come first, at once, also with no internet.
- **Simrah Work without the AI.** Ask a table a plain question ("total for Kano", "and Jos?", "who owes me the most", "best month", "how many failed maths") and get the figure with the rows it counted. She writes finished memos, letters, leave applications, minutes, invoices, quotations, receipts, budgets, work plans, proposals, essays, messages and slides from the facts you give, in Word, Excel or PowerPoint. What you did not tell her stays in [brackets]; tell her and she fills it in. Sheets above 120,000 rows no longer stop her.
- **Office Desk is an application inside Simrah,** with documents on letterhead, review, signature and stamp, tasks, **messages**, and **video and voice meetings with a calendar**: invite by link, waiting room, shared screen, chat and recording. A document that needs you, a new task and a planned meeting come as a notification and by email. Calls go directly between the people in them: about 8 with video, 16 at most.
- **Compress files** in Docs: PDF, photos, Word, PowerPoint and Excel are made smaller on the phone itself, by quality or under a size you choose. ZIP files too.
- **User IDs follow the order of registration:** SIM-00001 is the first account. Everybody's ID is given again once, by the date and time they registered.
- **Alerts open in the app.** An administrator taps an alert or incident and sees all of it, with what to do about it, and can mark it as dealt with.
- **The link card can be chosen** under Administration → App → Link card: six designs with small cards for the apps and the new badge, your own picture, and your own words.
- **Switches show when they are on:** a green track with a lit lamp, in every page.
- **Profile is simpler.** Five tabs (You, Plan, Simrah, Device, Help), a search box, and one page for each thing. The administrator's page about a user follows the same way.
- **Storage.** Administration → Developer → Storage shows where the space goes. Tidy up packs long texts, compresses backups, stores repeated files once and gives back the space, by hand or by itself every week. Nothing a person wrote or uploaded is removed.
- **Stronger offline.** Profile → Device → My data and offline makes every part ready in one tap. Changes made with no internet are kept and sent once when it is back, and a check repairs what is missing.
- **Fixed.** Debts by age counted money already paid. A budget in naira was answered with the dollar rate. A new document on a blank page took the look of its title. The message box in Reset & Rise was covered by floating buttons.

## 3.3.0 — The caricature, animated, in the badge and every scene

- **Haidar's own caricature is now the man in the badge and in all twenty scenes.** He was cut into parts and rigged, so he breathes, blinks, looks at what he is doing, smiles or frowns, and uses natural arms, in the same ink and colours as the original drawing.
- **Every scene is redrawn in that style:** welcome, loading, processing, uploading, downloading, searching, no connection, saving, analysing, writing, thinking, checking, scanning, sending, payment, securing, updating, done, problem and empty.
- **The badge** shows him mending the three lights of the H with a screwdriver, then giving a thumbs-up as "Powered by", the name and the slogan light up. It has one version for light pages and one for dark, a still one, and a moving picture for emails.
- **Insight Studio and Audit House show him too:** on their front pages, while a longer job runs, when it is finished or did not work, and where a list is empty.
- **Size.** With his picture inside, each scene is now 60 to 73 KB. It is still fetched only when it is shown, and kept on the phone after that.
- **The link preview cards stay as they were,** without him.
- **Fixed.** In Audit House the button on a coloured band could have dark words on a dark button.

## 3.2.1 — A larger link preview card

- **The link preview cards show Simrah herself, large,** beside three of her best screens. The cartoon and the row of coloured spines are gone. Simrah, Simrah Research and Simrah Business each have their own.

## 3.2.0 — Insight Studio for very large data, a new likeness, a new Apps page and link cards

- **Insight Studio opens about a million rows.** The old engine stopped at about 150,000. The new one opened a file of 1,000,040 rows in about 5 seconds on a computer, and 300,040 rows in about 2 seconds at the speed of a mid-range phone. Finding, sorting, charts, 3D, forecasts and statistics answer in under a second or two, with progress shown for the longer jobs.
- **It reads untidy files.** Several tables on one sheet, titles above the headings, closing totals, naira amounts, Nigerian dates, percentages, other separators and old encodings, in Excel, OpenDocument, CSV, JSON, zip, a PDF table or a clear photo of a table.
- **It explains more.** Percentages stay percentages everywhere. A few wrong amounts no longer spoil a regression or hide what drives a figure. "Prepare it for me" builds the dashboard and the slides from the data, and the last slide says what to check.
- **Find and sort in every table,** over all the rows, and the unusual rows are shown when Insight mentions them.
- **A front page with movement and a clear description:** data analysis, dashboards and presentations. On a phone the answer comes first, with one row of tabs.
- **The cartoon in the badge and the twenty scenes looks like Haidar,** with natural proportions, arms and posture.
- **New link preview cards** for Simrah, Simrah Research and Simrah Business, with the same man.
- **A new Apps page.** A rail of groups follows as you scroll and takes you to any group; choose icons or details; search opens out of its icon; press and hold an app for its menu.
- **Fixed.** A presentation saved as a web page from Insight Studio had lost its design inside Simrah. Audit House's front page is shorter on a phone.

## 3.1.0 — The badge that mends its own lights, and twenty moving scenes

- **A new Haidar IT Solutions badge.** The man in the badge mends the three lights of the H one after another; the light runs back into the letter, then "Powered by", the name and the slogan light up under it. It plays over and over, in one version for light pages and one for dark, and it takes the place of the old badge everywhere: the front page, sign-in, Home, Profile, the side menu, the opening screen, Insight Studio, Audit House, emails, documents, slides, certificates and link preview cards.
- **A new slogan: "Solve it right. Live it well."** It can be changed under Administration, App settings, Company. A slogan of your own is set under the badge in the same place.
- **Twenty moving scenes with the same man.** Welcome, loading, processing, uploading, downloading, searching, no connection, saving, analysing, writing, thinking, checking, scanning, sending, payment, securing, updating, done, problem and empty. Simrah's waiting screen shows the one that suits the job, and so do slow pages, a long answer in the chat, Simrah Work, payments, updates, courses saved for offline, switched-off pages and lists with nothing in them.
- **Light and considerate.** Each scene is a drawing of 11 to 18 KB, fetched only when it is shown and kept for offline use. With reduced motion on the phone, or Smooth mode switched on, the still version is shown.

## 3.0.0 — Insight Studio, Audit House and a new front page

- **Insight Studio and Audit House are Simrah applications.** Both open inside Simrah with every tool they have on the Haidar IT Solutions portal, fitted to the phone, signed in as the same person, in light and dark, and with or without a connection. Audit House keeps shared practice work, partners and sealed packs. A sheet in Simrah Docs opens in Insight Studio from its download menu.
- **Simrah Work analyses data by itself.** Send it a sheet, a trial balance or a table and it cleans it, tests it, charts it, forecasts, checks it as an auditor would, answers the next question, and writes the Word report, the PowerPoint and the Excel file. None of this needs AI or a connection. An administrator can allow the same in ordinary chat, for everyone or for one person.
- **A switch for every app.** Administration, Simrah, Apps and features lists all 69 apps, each with its own switch, and the features inside them. A person's own page lets you give or remove any of them for that person, even when it is off for everyone.
- **A new front page and Home.** Both follow the Haidar IT Solutions portal. The four squares in the chat now open this Home; the old dashboard is a page called Study plan.
- **Powered by Haidar IT Solutions.** The new badge, the logo and the slogan are on key pages, documents, slides, certificates, emails and share pictures. The slogan can be changed under Administration, App settings, Company. CVs, letters and a shop's own invoices stay free of it.
- **New link preview cards** for Simrah, Simrah Research and Simrah Business.
- **Movement where people spend their time.** An app opens out of its own icon from Apps, Home, Profile and Docs. A message leaves from the box it was typed in, in the chat and in Simchat. A person's picture travels to the top of the conversation. The small player grows into the big one and shrinks back. Tabs in the player, Medical Desk and the spreadsheet bring their page in from their side. Nothing moves with reduced motion or Smooth mode.
- **Fixed.** The spreadsheet editor was wider than the phone, which cut off its download button. The research top bar cut off the profile picture on small phones.

## 2.99.0 — Seven small movements

- **Switches.** The colour washes across a switch from its knob, and the knob stretches as it travels.
- **Hold to confirm.** Deleting a course, a CV, a document, all your chats and other things that can't be brought back now needs the button held until it fills. So does sending money or paying from the wallet, drawing an ajo, signing everyone out, and restoring a database. A quick tap does nothing. It works with a keyboard and with screen readers. An SOS is still one tap and a yes.
- **Tabs.** The marker slides to the tab you tapped, also on the bottom bar and the side menu.
- **Loading.** Pages show the shape of what is coming in place of an empty screen or the word Loading, and the shape dissolves into the real page.
- **Buttons.** A button whose work takes a moment shows it on the button itself. Uploads, the app update included, fill it by how much has gone.
- **Search from every page.** A search icon at the top opens out into a search box: apps, your own things, or ask Simrah. On a keyboard, press /. Menus, and dialogs on a computer, grow out of what opened them.
- **Shelves lean.** Rows of cards that slide sideways lean with the speed of the swipe, then settle.
- **Still when it should be.** With reduced motion on the phone, or Smooth mode in Make it yours (Auto turns it on for slower phones), nothing moves; holding and progress still work.

## 2.98.1 — Two faults the old tests had been pointing at

- **A stopped course can be built again.** Pressing Stop while Simrah was still reading the file could leave it stuck: it could not be built or removed. That no longer happens, and files already stuck are freed when the server starts.
- **More of the questions Simrah can't answer reach you.** One word in common with a help note counted as an answer, so the question never showed in the list for administrators. It does now.
- **Tests.** Every old test that was failing now passes. One whole file had not been running because of a typing mistake.

## 2.98.0 — Nobody misses what matters

- **Administrators hear about everything that goes wrong.** An email when something starts, a reminder every 12 hours while it lasts, and another when it's over: AI failing, payments failing, support waiting over a day, email not going out, the app stopping by accident, a new version running. A summary comes every morning at 7. Up to five other addresses can get them too.
- **People hear from Simrah by email.** Unread messages (at most one email every 4 hours), a daily round-up of circles, agreements and ajo, and money, plan and support news at once. Nobody is emailed about something they are looking at. Reset & Rise is never emailed.
- **Each person chooses.** Profile → Emails and notifications, or the link at the foot of the email, without signing in. Receipts, support replies and password emails always come.
- **Write to one person.** Administration → Emails, or a person's account: eight ready starts, a preview, the answer address you choose, and a record of what was sent.
- **Friday and Sunday.** Muslims get a Qur'an verse and a hadith on Friday at 9 am and Jumu'at Mubarak at 12. Christians get a message and a Bible reading on Sunday at 7 am. In the app and by email, in each person's own time, new every week. Times, words and each greeting can be changed or switched off.
- **New email design.** One look for the emails Simrah sends, with pictures for Friday and Sunday, made for phones and for dark mode.
- **Emails are not lost.** One that can't go is tried again, and past the mail server's hourly limit (200 until you change it) they wait their turn. Administration → Emails → Sent shows what went and what didn't, and why.
- **Tokens per AI credit.** Administration → AI passes: set how many tokens one credit (₦1) gives for Learn, Research and Business. New buyers get the new size; tokens people already have stay.

## 2.97.0 — Pay only for the AI you use, and a steadier chat

- **AI passes instead of subscriptions.** Buy tokens when they are needed: a week from ₦1,000 for 500,000 tokens. Nothing renews by itself. Buying again before a pass ends, or within 48 hours, carries the rest over. Learn, Research and Business each have their own tokens and prices, and tokens work only where they were bought.
- **Free without a pass.** Every tool that uses no AI, a daily allowance of questions, and 3 research and 3 business requests a day. Research and business pages no longer close when the trial ends.
- **Secondary school students** read every lesson already written, in all subjects, free: 90 minutes a day and 7 hours a week. The time left is shown on the lesson.
- **Your profit is protected.** When an answer costs more to make, it takes more tokens, so at least 65% of the price is left after the AI's cost. An answer that fails takes nothing. Business AI and Simrah Next had no limit for each person; they do now.
- **Administration → AI passes.** Change prices, sizes, limits and lesson time, give or take back tokens, and see income, cost and tokens used. People who already pay for a monthly plan keep it; a switch sells those plans again.
- **Chat: nothing gets lost.** Opening another chat while Simrah was answering could save the answer in the wrong chat, or lose it. Each chat now finishes on its own, its waiting messages go on, and you are told when it is ready.
- **Chat: getting around.** Back closes an open menu or sheet first, then returns to the chat before. Chats can be renamed and pinned. A half-written message is kept. A chat that no longer exists says so.
- **Chat: weak network.** An answer cut off half way is kept, with a Continue button. A connection that dies silently is noticed instead of waiting for ever.
- **Dark mode.** The list of waiting messages in the chat can be read.

## 2.96.0 — Everyday tools that work without AI, and a shop till

- **For everyone.** Safe Journey tells the people you trust if you don't say you arrived, and has an SOS button. Scam Check reads a message or link and shows what is wrong with it. Handshake lets two people sign an agreement on their own phones, and shows if a word was changed later. Ajo runs a savings circle with a draw anyone can check. Power Planner sizes an inverter, battery and panels for a home.
- **For students and workers, with no AI.** Class Count says how many classes you can still miss. Logbook keeps SIWES, teaching practice, NYSC and work diaries, with the supervisor's signature. Payslip Check works out PAYE on the 2026 tax bands, pension and take-home pay. Recorder marks the important moments of a lecture or meeting while it records. They work offline and are copied, encrypted, to the person's account.
- **For research: Fieldwork.** Build a questionnaire, collect answers with no internet or by link and QR code, and get Chapter Four tables: frequencies, means, reliability, and the right test for two questions, with the sentence to write. Answers are anonymous and encrypted.
- **For business: Shop Till.** Tap what was sold, change a haggled price, see the change to give, sell on credit straight into the debt book, send a WhatsApp receipt, undo a mistake, count the drawer at closing and get a list of what to buy. It sells with no internet, and stock catches up later.
- **Business tools made practical.** The debt book groups debts by person and takes part payments. The daily log has categories, a month summary and an Excel file. Pricing starts from the carton and transport. Reminders fill themselves from the debt book. Customers can be searched, called and corrected. The business chat opens with the till, debt book and today's money one tap away. These books are now backed up to the account.
- **Clearer figures.** The business home no longer calls sales minus expenses "profit": it says "Left after spending today", and the till shows profit on goods whose cost is known.
- **Dark mode.** "Match my phone" now gives the full dark look on every page; many pages stayed half light. Business cards that were white on white in dark mode, and faint tabs and chips, are fixed.
- **On phones.** Simrah's floating button moves aside while you read, forms use one column, text boxes no longer zoom the page, and research pages show their shape while they load. "Research apps" now starts from the job you need done.
- **Fixed.** Image Studio stopped with an error when no picture service was set up. The CGPA planner opened the jobs page for working people.
- New switches are under Administration → Features.

## 2.95.0 — Simrah remembers, and your chats are safe

- **Your chats come back.** Simrah AI chats are now also kept in the person's account, compressed and encrypted. If Chrome's data is cleared or the phone is changed, signing in brings them back. A chat continued on two phones keeps both sides.
- **You can delete it all.** Deleting one chat, or all of them, removes them from the account and from every phone. Chat settings → Your chats shows how much is saved and has a switch to keep chats only on this phone. Deleting an account deletes its chats and memory.
- **Simrah remembers.** What Simrah knows about a person is encrypted too, and only what matters to the question is used. Ask "what did you tell me last time about my farm?" and Simrah looks through earlier chats. Memory can be read, corrected, switched off or erased.
- **Simrah understands better.** Simrah works out what is meant behind short forms, spelling mistakes and Pidgin mixed with English, and answers at the length the question needs: a line for a small one, a full explanation with an example for "explain". When told "that's not what I meant", Simrah starts afresh on the stronger model.
- **AI cost in chat.** Long chats send less of the earlier answers, small questions get short answers, and only real problem-solving goes to the main model.
- **Chat fits every screen.** A long message uses the full width while it is typed, nothing is cut off on small phones, a phone held sideways keeps room to read, and the empty space under the message box on computers is gone.
- **Pro Centre is now the Professional Center.**
- **Professional lessons cost far less.** A lesson is written once, the first time a learner opens it, and kept for everyone; the next one is prepared while they read. The economical model writes first, and the main model steps in when a lesson isn't full enough, and always for tax, law and calculations. A lesson's own questions also fill the practice bank, and a question already asked about a lesson is answered without the AI. Administration → Professional Center can still write everything at once.
- **Calls:** voice calls start at the ear and video calls on the loudspeaker, with a button to change it. A voice call can become a video call and go back, and the other person is asked before their own camera turns on. Group calls have the loudspeaker button too.

## 2.94.0 — Simchat grows up, and Igala joins Simrah

- **Simchat messages:** hold a message (or swipe it right) to reply with a quote, react with any emoji, forward, star, pin, edit for 15 minutes, be reminded about it, see who has read it, or delete it for yourself or everyone. *Bold*, _italic_, lists and links show as they should.
- **Groups and channels:** up to 500 people in a group, admins, rules on who can write, add and edit, an invitation link, @names, description and photo. In a channel only admins post and readers don't see each other.
- **Group calls:** voice or video for up to 8 people, with a small window that keeps the call going while Simrah is used.
- **Status:** words, photos, videos and voice notes for 24 hours, who has seen them, likes and replies, and a choice of who can see them.
- **More to send:** polls, events with Going / Maybe / Can't, your location, contacts, several photos with a caption, view-once photos and voice notes, full quality photos, and messages sent later by themselves.
- **Privacy:** last seen and online, read receipts, who can add you to groups, disappearing messages (24 hours, 7 or 90 days), blocked people, and chats locked behind a PIN.
- **Chat list:** unread, favourites and groups filters, pinned, muted, archived and locked chats, drafts, typing, and search through every message. Broadcast lists, starred messages, a gallery of media, files and links, wallpapers and saving a chat as text.
- **Works with poor network:** a message typed offline waits with a clock and goes by itself, once, when the network is back.
- **Simrah in the chat, only when asked:** catch me up, suggest a reply, correct or change the tone of what is typed, translate a message, and write down a voice note.
- **Igala** can be chosen across Simrah: Translate, language lessons, Simrah's replies, lessons in my language, My Deen, research, documents, the encyclopedia and voice typing. A new "In my language" button on Bible verses and Qur'an meanings puts them into Igala and the other languages, with a link to the published Igala Bible.
- Fixed: the answer language chosen for Simrah was forgotten for Fulfulde, Kanuri, Tiv, Efik and others.
- Deleting an account now also removes it from groups and takes down its status.

## 2.93.4 — One cumulative update for the in-app updater

- Cumulative update that installs from Administration → Developer on any version from 2.90.14 to 2.93.3.
- The 2.93.2 package contained a file (.gitignore) that the in-app updater refuses, so it could not be installed. It is left out now, and packages are checked with the updater's own rules before they are released.
- Includes everything since 2.90.14: the fast document scanner, language learning, My Faith with the Bible text, Pro Centre with the career skills lessons, and profile editing for everyone.

## 2.93.3 — Editing your profile works for everyone

- "Edit profile" would not save unless every required detail was filled in, even to change one thing. Each section can now be opened from the top and saved on its own.
- Accounts from before 2.89 that share a phone number with another account were refused on every save, even when the number was not being changed. Only a new number is checked now.
- Accounts with no phone number could not change their name. They can now.
- Working professionals, business owners and researchers had no way to edit most of their details: "Who I am" opened the first-time welcome page. Professionals now get the full form, researchers get the research profile, and business owners get "Business details" and "My name and phone".
- In the Business and Research workspaces, the bottom bar covered the Save button of pop-up sheets. Sheets now sit above it.
- If one detail is refused, nothing is half saved. A qualification saved in older wording is kept.
- Moving between Learning, Research and Business still needs an administrator's approval.

## 2.93.2 — Missing files restored: the Bible text and the career skills lessons

- The 2.92.0 package left out the Bible text (King James and World English), so the Bible could not open. It is included now.
- The 2.93.0 and 2.93.1 packages left out the career skills lessons, and the server could not start without that file. It is included now.
- A test now stops a release if a file the app needs is not saved with the code.

## 2.93.1 — My Faith in light mode, Nigerian Bibles checked, and 56 more professional bodies

**My Faith**
- Light mode: the main buttons in My Faith, such as "Start a fellowship" on Together, were dark on dark for working professionals and could not be read. They are now white or purple with clear words, with any colour theme. Verse numbers are darker too.
- An answered prayer now shows "Amen" in place of "I'll pray".
- Bibles in Hausa, Yoruba, Igbo, Ibibio, Efik, Gbagyi and Tarok were checked against the live Bible service. Each chapter now credits its translators. Bibles whose licence forbids commercial use are left out.
- A Bible with only the New Testament now says so when an Old Testament chapter is opened.
- Choosing a Bible works when a chapter is opened from a link before My Faith was ever visited.

**Pro Centre**
- 56 more professional bodies and certifications: 202 in all. New in Nigeria: project managers, safety professionals, risk managers, forensic investigators, chemists, public analysts, librarians, statisticians, social workers, mining engineers and geoscientists, health information managers, optometrists, dental therapists and technologists, credit managers, insurance brokers, soil scientists, administrators and more. CITN was already there.

## 2.93.0 — Pro Centre: careers, certifications and exam readiness

**For learners: Pro Centre**
- One home for working people, first on their Home page: certifications, licences, memberships, career skills, promotion exams, jobs, CV and the other career tools.
- Every course follows the certifying body's papers and topics. Lessons are short steps with a worked example, plain meanings of hard words, easy mistakes and quick questions. Simrah can read a lesson aloud or explain it more simply.
- Practice by topic, mixed, missed, written or past questions. Written answers are marked point by point against a marking scheme, by Simrah or by the learner.
- Timed mock exams with the paper's own time, pass mark and number of questions. Answers are saved during the exam, and a dropped connection or closed page does not lose them.
- Readiness: a figure for each topic, weighted by its share of the marks, from lessons, latest answers and mocks. Nobody is called ready without passing a timed mock. It is Simrah's estimate, not a promise.
- Today's steps and a lesson pace to the exam date, starting with the topics that gain the most marks.
- 8 career skills courses with 32 lessons, which work without the AI.
- A career route from the present job to the one wanted, and a record of licences, memberships and CPD with reminders at 90, 30, 7 and 1 days.
- Simrah's certificate for finishing a course says clearly that it is not the certifying body's certificate.

**For administrators: Administration → Pro Centre**
- Choose from the certification directory or create your own. Upload or paste the body's syllabus and marking scheme (PDF, Word, PowerPoint, text or photo). Simrah maps the papers, topics and marks, writes the lessons and sets questions in the background.
- Without a syllabus, Simrah searches the body's website. A course not built from an official source is labelled provisional.
- Edit every paper, topic, lesson, question and marking point. Nothing reaches learners until you publish.
- Add past papers with their answers. Questions whose answers Simrah had to work out wait for you to check them.
- Add videos, files and links, bring over certification courses built earlier, and see requests, reported mistakes, each learner's readiness and weakest topic.
- It can be switched off in Features, and is its own area for staff permissions.

## 2.92.0 — My Faith: a home for Christians, with the whole Bible

**My Faith, for Christians**
- A new home for the Christian faith, shown only to people who chose Christianity in their profile. It takes the place My Deen has for Muslims: a button in the middle of the phone bar, a card on Today and its own apps.
- The page changes colour with the church season: Advent, Christmas, Lent, Holy Week, Easter and ordinary days.
- Every day has a verse, a devotion with a prayer and one thing to do, and a gentle record of the days kept.

**The Bible**
- The whole Bible in the King James Version and the World English Bible, in the app itself. Either can be kept on the phone and read with no signal.
- Highlights in four colours, notes, search, comparing translations, larger print, reading aloud, and Simrah's explanation of any verse or chapter.
- Bibles in Nigerian languages are listed when the open Bible service (bible.helloao.org) has them and the server can reach it.
- 14 reading plans, from a week of peace to the whole Bible in a year.

**Prayer**
- Guided prayer for 3, 5, 10 or 20 minutes, prayers for what is on your heart, the historic prayers, the Rosary, and a private journal that remembers answered prayers.

**Learning and games**
- School of Faith: 8 courses and 40 short lessons, each with questions, and a certificate for each course.
- Memory verses that fade as you learn them, people of the Bible, the big story in order, and five games.

**Together and tools**
- Fellowships: join with a code, share prayer requests and thanksgiving, and read a plan together. Only members can see them.
- Ask Simrah, a study maker for sermons, cell groups and Sunday school, sermon notes, 22 hymns, the church calendar, a giving planner and reminders.
- Scripture is always taken from the Bible text in the app. A verse the AI names that does not exist is left out.

**Administration**
- My Faith: write the devotion for any day, add videos, see how it is used. It can be switched off in Features, and is its own area for staff permissions.

## 2.91.0 — A fast scanner, Simrah's voice stays on, and learning languages

**Document scanner, rebuilt for speed**
- Pages are straightened and cleaned in the background, so the camera never freezes and the next page can be taken at once.
- The page outline is moved onto the paper's real edges, so the crop is tight and straight.
- Automatic capture now works when pages are turned in the same place, and tells you when it is too dark or moving.
- A tray shows the pages taken, each with its own remove button. The mode picked in the camera is the one used.
- The page editor has a magnifier for the corners, and filters show almost at once.

**Simrah's own voice**
- Igbo is read in Simrah's voice. The speech service was refusing the Igbo language code, so every Igbo line went to the phone's voice.
- A busy or slow speech service is tried again, and one failure no longer switches her voice off. Long texts start sooner.
- Another language is never read in the phone's English voice: the app says so instead.

**Simrah Translate**
- Learn a language: 11 short lessons with games, listening, speaking, stars, points and daily streaks. Hausa, Yoruba, Igbo and Pidgin are built in and need no AI; Fulfulde, Kanuri, Tiv, Efik and 16 world languages are written by Simrah's AI once and shared.
- Gist with Simrah in the language, by typing or talking, with corrections, meanings and suggested answers. Each person gets two gist messages for every new translation their plan allows a day.
- Two people: one phone, two microphones, each hears the other's language.
- Choose who it is for (an elder, a friend, a letter). See other ways to say it, word meanings, a slow reading, and "Check it", which translates the answer back.
- Common phrases and recent translations appear at once, without the internet and without being counted.

## 2.90.15 — Come-back emails: "Send due emails now" works again

- **Fix.** Tapping **Send now** in the confirmation popup did nothing at all: the button's code looked up the button after the popup closed, when the browser has already cleared it, so it stopped with a hidden error before sending anything or showing any message. It now keeps the button first. Tested on an emulated phone: the request goes out and the page shows "Sent 12. 27 still due."

## 2.90.14 — Come-back emails: a stuck send can no longer block every later one

- **Fix.** If the mail server dropped or stopped answering mid-send, the send waited forever, held the "already running" lock, and every later press quietly did nothing (no log, no error). Sends now fail within a minute with the reason (shown in Recent sends), the lock frees itself after 5 minutes, a press during a run says so, sends are paced 0.4 s apart for shared mail hosts, and a run stops after 3 failures.

## 2.90.13 — Recent sends list

- **Come-back emails** now lists the last 25 sends (who, when, how long away, and the error if one failed) under the counts, and refreshes it after "Send due emails now".

## 2.90.12 — Send now: live counts, 12 at a time

- **Send due emails now** updates the Sent / Due now / Failed numbers straight after sending (they stayed stale before, which looked like nothing happened) and sends 12 per press so the request can't time out on slow mail servers; press again for the next batch.

## 2.90.11 — "Send due emails now" says what happened; Simrah no longer sticks to Pidgin

- **Come-back emails.** Pressing "Send due emails now" now shows a result right beside the buttons that stays on screen: how many were sent, how many failed, or "Nothing was sent: email isn't set up" with what to add (SMTP_HOST, SMTP_USER, SMTP_PASS). A warning is also shown at the top of the page whenever email isn't set up (it was built but never displayed).
- **Chat language.** Simrah answers in clear English by default and only uses Pidgin, Hausa, Yoruba or Igbo when the latest message is written in it or the person asks. A remembered "language" note no longer locks her into one language, and she switches straight back to English.

## 2.90.10 — Come-back email: "We miss you"

- **"We miss you."** The come-back email headline is now "We miss you, {name}" (Muslims still open with "Assalamu Alaikum, {name}"), the subject is "{name}, we miss you on Simrah", and the masthead says "We miss you, and your work is saved". Reset to defaults under Administration → People → Come-back emails if you saved wording earlier.

## 2.90.9 — Come-back email: a warmer opening, Assalamu Alaikum for Muslims

- **No more "Welcome back".** The come-back email now opens "Your place is saved, {name}" and says in the first line that they have been missed. Muslim users are greeted **"Assalamu Alaikum, {name}"** as the headline. Both are editable under Administration → People → Come-back emails (a new "Headline for Muslims" field). If you saved wording there earlier, press Reset to defaults to see the new text.

## 2.90.8 — The come-back email fits phones

- **The come-back email now fits a phone screen.** The margins no longer stack (they used to squeeze the text into a narrow column), the button spans the width for easy tapping, and the layout no longer depends on style rules that Gmail's app ignores for some accounts. It looks the same in Gmail, Outlook and Apple Mail.
- If you saved the come-back email wording in the editor before 2.90.7, your saved words still show. Press **Reset to defaults** under Administration → People → Come-back emails to use the new wording.

## 2.90.7 — Mark all contacts, a more mature, redesigned come-back email (includes 2.90.6)

- **Mark all contacts.** Find friends from my contacts now offers "Mark all my contacts": export your contacts from the phone's Contacts app (one .vcf file) and choose it once, and everyone is checked against Simchat. The phone's own picker still works for choosing one by one. (Browsers cannot tick everyone in the phone's picker, so the file is the way to do it.)
- **A shorter, more mature come-back email.** Plainer, professional wording for every kind of user (students, professionals, business owners, researchers), no "flashcards" or "quizzes", a shorter offline list, and a new "The best of Simrah" block with four highlights (chat that does the work, courses from your material, Docs, Maps, Pocket Simrah, ringing reminders, Simchat; Qur'an together and the Deen library for Muslims). The heading is editable.
- **A redesigned come-back email.** A navy masthead with Simrah's portrait and a serif headline, a calm welcome card with one clear button, a cream My Deen card for Muslims, a deep-blue "talk to Simrah" panel, numbered highlights, a gold-edged exams panel for professionals, a checklist of what works offline, and a quiet footer with the Haidar badge. It reads well on phones and in Gmail, Apple Mail and Outlook. The admin preview shows the same design.
- **Fix:** an administrator can now switch come-back emails on (they stay off until you do).

## 2.90.6 — Promotional exams for professionals in the come-back email

- **Promotional exams for professionals** in the come-back email: a new block (heading editable) that professionals, and anyone with a certification on their profile, see. Each exam has a title, a sentence, a page to open, the certifications it is for, and optional offer wording. People preparing for a listed certification (ICAN, ACCA, CIMA, CFA…) see theirs first; students never see it. Edit it under Administration → People → Come-back emails → "Promotional exams for professionals".

## 2.90.5 — Join a game straight from Simchat

- **Send in Simchat.** The live-session and challenge screens have a new "Send in Simchat" button next to WhatsApp: pick a conversation and it drops a card with a **Join** (or Play) button. Tapping it opens the session and puts the person straight in, with no code to type.
- **Readable cards in your own messages.** The invitation card's title and text were white on white inside your own (green) bubbles. Fixed.

## 2.90.4 — Calls that connect, Simchat apps together, ringing reminders, come-back emails

- **Simchat does more together.** From any conversation, "Do something together" opens: play a live game (Chess, Ludo, Draughts, Whot, Ayo and more), challenge a friend to the same puzzle, a shared study room (one focus timer, tasks, quiz each other), the Qur'an together, share a card, or share any page. The Qur'an room has Listen, Read, Turns, and Together (everyone recites or reads the same ayah aloud at the same time).
- **Voice and video calls connect.** The callee's early network candidates were being dropped, which stopped many calls from connecting. Fixed, with more STUN servers, a 30-second connect timeout with a clear message, a polling fallback when a network buffers live connections, and a **loudspeaker button** on voice and video calls. Calls ring through repeating high-priority notifications when the app is closed; "Answer" on the notification answers the call. Web apps cannot ring exactly like a native call, and some mobile networks need a TURN relay (Administration → Keys & services).
- **Notifications clear when you read.** Opening a Simchat conversation marks its messages read and removes their notifications from the phone and the bell. No notification is shown for the conversation that is open.
- **Reminders ring.** A reminder you ask Simrah for now arrives as a repeating high-priority notification on every phone (even if general notifications were never switched on), with Stop. An open app shows a full-screen alarm with a tone, Stop and Snooze 10 min. Each reminder has an "Add to my phone calendar as an alarm" link (.ics with an alarm) and a Google Calendar link, so the phone's own calendar can ring it too.
- **Voice-note mic no longer disappears** after sending a message.
- **Pocket Simrah downloads in the background** on browsers that support Background Fetch (Chrome, Edge); elsewhere it resumes where it stopped.
- **Come-back emails** to people away for more than a week, written for their profile, with a My Deen reminder for Muslims, "just chat with Simrah" and what works offline, and other features. Administration → People → Come-back emails edits every part, previews, sends a test, and sets frequency. Every email has an unsubscribe link. **They are off until you switch them on** (Administration → People → Come-back emails), so nothing is sent before you have read the wording.
- **Simrah Maps.** A new Maps page (and a live map right inside Simrah's chat: ask "directions to Wuse Market" or "nearest pharmacy"): OpenStreetMap, your live position with its accuracy, place search, nearby shortcuts (pharmacy, hospital, fuel, ATM, food, mosque, market), turn-by-turn directions by car or on foot with "In 300 m turn left" from your position, and Open in Google or Apple Maps. Search and routes come from free OpenStreetMap services and need a connection.
- **Share screen in Simchat calls** on computers (phone browsers don't allow screen capture). Either person can share in a voice or video call; the other sees it full screen.
- **A calmer chat.** The starter suggestions are tucked behind one "Ideas" chip (remembered), and the badge no longer crowds the empty chat.
- **"A product of Haidar IT Solutions" badge** on the updating screen, the maintenance and error screens and the processing cards.
- Contacts sync is unchanged: Simchat already matches your contacts (picker, contacts file or typed numbers) and re-checks them every 30 minutes; the browser only lets a page read contacts that you choose.
- Fixes from review: a pinch-zoomed page is no longer mistaken for an open keyboard, the Juz tab no longer shows an empty search box, the page no longer jumps back to the field while you scroll with the keyboard open, and "Back to the recitation" disappears when you scroll back yourself.
- The Today card (days in a row, word, sales) was removed from Simrah Chat.

## 2.90.3 — Recitation that stays with the reader, a simpler player, and a new Qur'an home

- **Recitation now follows the right ayah.** Some reciters (Okasha Kameny, for one) divide ayahs the Makki way, so their recording has a different number of verses from the Qur'an text on screen in 52 surahs (e.g. 2:285–286), and in others they join one pair and split another, which pushed the highlight one ayah ahead from Al 'Imran 3:73 onward. Simrah now matches each part of the recording to the on-screen ayah by length, shares a part that spans two ayahs, and leaves reciters whose timing already matches exactly as they were. The highlight is read from the audio clock on every frame instead of a few times a second.
- **New minimal full-screen player.** Big, calm text of the current ayah (previous and next ayah faint above and below), swipe left/right for next/previous, a seek bar, and four controls: repeat, previous, play, next, speed. Reciter, sleep timer and a More sheet (ayah range, follow, next surah, save offline, reading settings) sit at the bottom. The word being recited lights up and the words already recited soften, in the full player and in the reader. Within an ayah the word position is estimated from word length. The screen no longer jumps back while you are scrolling; a "Back to the recitation" button appears instead.
- **Lighter.** Off-screen ayahs aren't drawn, the mini player no longer blurs, the surah audio only loads its metadata until you press play, and following the recitation pauses when the page is hidden.
- **Reading settings** use proper switches instead of check boxes.
- **New Qur'an home.** A greeting and Arabic title, a "Continue" card with a progress ring and play button, today's reading and khatm progress, your reciter, "Popular today" cards, then Surahs / Juz with search, Makki/Madani filter and a "Last read" mark.
- **Keyboard no longer hides search results.** Sheets (Choose a reciter and others) follow the visible area above the keyboard, and the floating bubbles hide while typing.

## 2.90.2 — A cleaner full-screen Qur'an player, and only one sound at a time

- **Full-screen player fixed on phones.** The surah picture no longer sits on top of the ayah, the ayah has room at the sides instead of running to the edge, and the stray bar beside the text is gone. The picture shrinks on small phones and for long ayahs (like 2:282), which now fade out at the bottom and scroll smoothly. The reciter's note says "full surah" once and is kept to two lines. The data-use pill and Simrah's bubble stay out of the way while the player is open. Tested on 320, 360 and 412-pixel-wide phones.
- **No more two recitations at once.** Whatever starts sounding (a recitation, a reciter preview, a lesson, azkar, a voice note, Simrah's voice) pauses whatever else was playing. Listening to a reciter in "Choose a reciter" pauses the recitation, and it carries on when the sheet closes if you keep the same reciter. A call that connects also pauses a recitation. Previews stop downloading as soon as the sheet closes, to save data.
- The "End of surah" sleep timer now also works with full-surah reciters (it stopped the next surah but stayed switched on).

## 2.90.1 — The Qur'an opens after an update, and Simrah's portrait is back on notifications

- **Fixed: "This screen couldn't be opened … '../datameter.js' does not provide an export named 'dataMode'".** A phone that still held some of 2.89's saved files (or got one from a cache on the way) mixed them with 2.90's new Qur'an reader. The new reader, Data use and the reciter moods now take their new features only from new files (dataMode.js, deen/reciterMoods.js), which can't exist anywhere in an older copy, so a stale file can no longer stop a screen from opening.
- Simrah's floating bubble moves above the Qur'an mini player instead of covering its Play button.
- **Simrah's portrait is back on notifications**, round, with a small coloured badge for the kind (study, Qur'an, prayer, azkar, messages, calls, payments…). The same pictures are used in the Notifications screen.

## 2.90.0 — Qur'an reader makeover, 103 reciters with moods, Encyclopedia of Islam, data modes in chat, new notifications

- **Reciters: 103, browsable by mood.** On top of 2.89.5's new voices, more emotional and melodious reciters (Haram imams, Egyptian mujawwad masters, West African and Sudanese reciters, Warsh recitations). Every reciter is tagged, and the picker has moods (Emotional, Melodious, Calm, Haram imams, Mujawwad, For learning, West Africa, Warsh, Women's voices, Translations), search, favourites and recently played. The ids 2.89.5 introduced are kept, so saved choices still work.
- **Women's voices:** Dr. Farhat Hashmi's Urdu translation recitation is included. No source of women's Arabic recitation could be verified, so administrators can add any reciter (including qāri'āt) from **Admin → My Deen → Add reciters**: a folder of 001.mp3 … 114.mp3 on any https server, tested with al-Fātiḥah before saving.
- **New Qur'an reader:** a surah header (Makki/Madani, ayahs, juz, minutes, continue where you stopped), a sticky toolbar, reading progress, ayah medallions and an end-of-surah card. **New player:** a mini bar and a full-screen player with seek, speed, repeat, range repeat, sleep timer, next surah, follow-along and Save offline. 2.89.5's gapless ayah-to-ayah playback is kept (and pauses for a repeat range or the sleep timer). Saved surahs play without data.
- **Encyclopedia of Islam** in the Islamic Library: 18 sciences, 85 articles with Qur'an and hadith evidence, a study path for each science (Maliki texts first), 106 classical books and a 72-term glossary. Works offline and is searchable from the library.
- **Simrah chat uses less AI and less data.** Choose Automatic, Full, Data saver or Offline first from the top of the chat or Data use. Islamic questions are answered from the Encyclopedia on the phone; AI answers are saved on the phone and reused for the same question (only with the same tool, answer language, style and environment); Data saver sends fewer earlier messages and asks for a short answer on the fast model (an administrator's tier that asks for the main or smart model still wins); Offline first calls the AI only when you tap *Ask the AI instead* and lets Pocket Simrah answer. Each answer says where it came from.
- **Notifications, redesigned.** Titles no longer start or end with emoji (phones cut them to "📖 Time for…"), quotes are removed, long titles move into the body, and each kind (study, prayer, Qur'an, azkar, deen, messages, calls, business, money, news) has its own small round icon and a monochrome Simrah badge instead of a large portrait. Useful buttons: Start now / Not now, Read / Listen, Begin / Later, Reply; calls keep Answer / Decline. The inbox is rebuilt with filters, day groups and a "Turn on" card that uses the same push state as the sign-in card.

## 2.89.5 — Recitation flows ayah to ayah, and 18 more reciters

- **No more stop after each ayah:** ayah-by-ayah reciters now hand over to the next ayah (already loaded) a split second before the current one ends, so the recitation flows without a pause and the highlight moves in step. Repeat, speed, pause and the Lock-screen buttons still work.
- **18 new reciters** (62 in all), including **Okasha Kameny** (reads al-Bazzi 'an Ibn Kathir, so a few words differ from the on-screen Hafs text), Islam Sobhi, Nabil Ar-Rifai, Majed Al-Enezi, Yaser Salamah, Ali Hajjaj Al-Suesy, Muhammad AbdulKareem, Ayman Sowaid and more. Whole-surah reciters keep ayah-synced highlighting from their timing data.

## 2.89.4 — Contacts book that updates itself, import all contacts from a file, minimize a call

- **Contacts:** every contact you add is kept on your phone (never uploaded as a list). People on Simrah sit at the top, everyone else below with an Invite button, and when someone joins Simrah they move up by themselves (checked at most every 30 minutes). "Add more" adds to the book instead of replacing it.
- **Select all:** the phone's own contact picker cannot be told to tick everyone, so there is now "Import all from a contacts file" (.vcf or .csv: Contacts app → Export or Share all).
- **Minimize a call:** a down-arrow on the call screen shrinks it to a bar at the top (name, timer, mute, end) so you can keep using Simrah; tap the bar to open it again.

## 2.89.3 — Attached photos show a preview and merge into a PDF without hanging

- Photos from the phone's gallery are copied into memory the moment they are attached (a gallery file can stop being readable a moment later, which left blank thumbnails and a merge that never finished). If a phone refuses a file, Simrah now says so.
- Merging pictures into one PDF reads each at 1800 px (less memory on phones), and stops with a clear message instead of waiting forever if a picture can't be read.
- A thumbnail that can't load falls back to the file's name.

## 2.89.2 — The notification card stops nagging on phones that can't reach Google's push service

- After a push-service failure the card waits 6 hours before asking again (in-app message and call alerts keep working while Simrah is open).

## 2.89.1 — Turning on notifications no longer fails with "push service error"

- Stale or half-broken push registrations are dropped and redone (once more on failure), and a failure now explains what to check on the phone.

## 2.89.0 — Simchat, calls that ring, contact sync and invites, one phone number per person, faith and prayer setup, Deen on the main bar

- **Simchat** (Messages renamed; Simrah Chat is now **Simrah AI Chat**): fixed the conversation header (a long name now shows on one line with "…"), a WhatsApp-style revamp with Chats / Calls / Contacts tabs, search, date separators, bubble tails, voice notes, a call history and a round new-chat button.
- **Contacts and invites:** "Find friends" reads your phone contacts (Android Chrome; other browsers can paste numbers), matches them to Simrah accounts and opens a chat; people not on Simrah get an invite link (WhatsApp, SMS or copy) that opens sign-up. Only a name and photo are returned for a match, and people who stopped taking messages are skipped.
- **One phone number per person.** Numbers are stored in one international form (08031234567 = +2348031234567). Sign-up, Me, and organisation learners all refuse a number another account has. Existing duplicates: the earliest account keeps it, the others have it cleared (listed in the `phoneDuplicates` setting).
- **Calls ring even when Simrah is closed:** the ring is sent to every signed-in phone as a high-urgency notification with Answer and Decline buttons, repeated while ringing, and replaced by a silent "Missed call" note. In the app a louder melody plays (audio unlocks on the first tap). A web app cannot show a full-screen native call screen when fully closed; the phone's notification sound and vibration are used.
- **Video filters:** 24 (black & white, neon, heat camera, cartoon, pixels, jelly, twins, kaleidoscope, glitch, heartbeat, upside down, party hat, shades, clown nose, moustache, crown, confetti, hearts, snow, stars). **Low-data calls:** 480p/15 fps video and a 16-kbit/s voice codec by default, with a live "MB used" counter and a Standard quality switch.
- **Everyone chooses a faith** (all environments) and Muslims **set a prayer place anywhere in the world** (country and town, or exact location) before carrying on. **My Deen** (with its Library and Academy) is a gold featured button in the middle of the phone bar.
- **Notification card:** "Not now" returns after 10 minutes, and when you come back to Simrah.
- **Azkar notifications** no longer show Arabic: each says why the session matters, what it is, and its reward (with the hadith reference), with **Let's do it together** and **I've done it** buttons; "I've done it" ticks it in My Deen and answers with a dua. New evening **Qur'an recitation** reminder (only if you have not read that day); hadith and verse of the day continue.
- **Picture card** moved out of Simrah Next into a standard button under every reply, on a redesigned paper-and-navy template. A **Continue** button appears when a reply was stopped.
- Nothing to set up. The database gains `users.phone_key` and a unique index on first start.

## 2.88.1 — Switching to a live paid AI provider keeps every learner's usage and cost history

- **Nothing is deleted when you change provider.** "Settle earlier providers' calls" used to erase every AI call logged under another provider, which wiped those learners' usage and cost from their pages. It now only marks them as settled: they stop counting as *owed* to the current provider (and stop counting toward the spending cap), but each call, its tokens and its cost stay in the learner's history.
- **A call's cost is fixed when it is made.** Each call is now priced the moment it is logged (tokens, search and pictures) and that figure is kept. Changing the provider, model, base URL or price later no longer re-prices what a learner has already used, for example a free-trial call being re-priced at the new paid model's rate. Calls made before this update are still priced from their tokens as before. Research calls through OpenRouter keep the exact cost OpenRouter reported.
- **Learner pages:** Administration → a learner → Spend shows *unpaid*, *last 30 days* and *all time*; the last two always include every provider. The per-learner usage report and the live AI monitor also use the kept cost.
- **OpenRouter Activity no longer shows "Unknown".** OpenRouter names each request's App from two headers (`HTTP-Referer`, `X-Title`). Simrah's main AI and chat-streaming calls sent neither, so those calls were listed as Unknown, and the Research route read a setting that doesn't exist and always sent a fixed domain. All OpenRouter calls now send your site address (`APP_ORIGIN`) and the title "Simrah" (Research: "Simrah Research"). Other providers are sent nothing extra. Earlier calls already logged as Unknown stay that way on OpenRouter's side. If `APP_ORIGIN` is not set, the fixed domain is sent; set it to your site's address so the app is listed under it.
- Nothing to set up. The database gains four columns on first start; existing rows are untouched. Includes 2.88.0.

## 2.88.0 — Simrah Gist in Apps, every app listed, notifications requested for everyone

- **Messages is now "Simrah Gist"** (gist: Nigerian for a friendly chat), a tile at the very top of Apps under "Chat, people & money", with the Simrah Wallet and Simrah Chat, which were missing from Apps. Search finds it by "messages", "call", "chat", "video"; the Profile list and the page title use the new name. If an administrator switches Messages or the Wallet off, the tile disappears.
- **Apps review:** also added CGPA calculator and Certificates (for students). Every Simrah app is now in Apps for learners; **Business and Research stay out of sight** unless the person is a member of that environment (which now needs an administrator's approval to join or leave). Their "All Simrah features" list also includes Gist and the Wallet, and administrators can switch each off per environment.
- **Administrators choose how and to whom apps are visible** (Administration → Features):
  - **Apps screen:** every app has a Show switch (taken off everyone's Apps screen but still reachable from links and search) and a Feature button (up to 8 apps lead the screen in a "Featured" row). Administrators always see everything.
  - **Who can use an app:** Simrah Gist and the Simrah Wallet are now ordinary feature switches, so they get the same controls as every other feature: on or off for everyone, by learner type (Who sees what), by plan, and per person. A person who is switched off sees no tile and a plain "not available" on the page.
  - **Business and Research:** their "All Simrah features" access settings are unchanged, and now include Gist and the Wallet.
- **Notifications for everyone:** after signing in, Simrah asks each person on every visit to turn on phone notifications (messages, calls, reminders), with a clear one-tap button and, when the browser has blocked them, the steps to allow them; on iPhone it explains adding Simrah to the Home Screen first. "Not now" lasts only that visit. A browser only allows notifications after the person taps, so Simrah can ask every time but can't switch them on by itself. Administrators can turn the request off in Administration → People → Chats. The bell inside the app already works for everyone without any setting.

## 2.87.0 — Admin-approved profile changes, Messages back button and photos, profile pictures in Messages

- **Changing profile type needs an administrator.** A learner can't move between Learning, Research and Business on their own any more: choosing Academic research or Business account (or moving out of them) opens "Ask for a change", with an optional reason. The profile stays as it is until an administrator approves. Administrators see waiting requests at the top of Administration → Users, with Approve and Decline (and a note to the person), get the usual alert in the bell and email, and the person is notified of the decision. The Profile page and the "Which describes you" step show "waiting for an administrator" or the decision. Enforced on the server too, so no screen or older app can skip it. First-time setup, and changes inside Learning (school, university, working professional), stay open; administrators can still change anyone directly.
- **Messages back button.** The arrow in a conversation (and the phone's back button) now returns to the page you came from, instead of adding another "Messages" page to the history. Opened from a notification with nothing before it, it shows your conversations. Deleting a conversation no longer leaves the deleted one in the history.
- **Photos in Messages open inside Simrah** in a full-screen viewer (close with the X, tap, or Esc; download button) instead of a bare browser tab with no way back. A photo that can't be shown becomes a download card. Phone photo formats the server doesn't store (HEIC/HEIF, AVIF, BMP) are converted to JPEG before sending, with a clear message when a browser can't read one.
- **Read receipts in Messages:** a single tick on your message when sent, and two blue ticks once the other person has opened the conversation (in the Simrah team conversation, once any administrator has). Updates while the conversation is open.
- **18 more Simrah stickers, and her face makes the expression.** New: Yes, No no no, Cool (sunglasses), So sad, Hmph, Shy, So sleepy, Idea, Bye, Welcome, Wink, So proud, Hungry, Not well, Mind blown, Muah, Cheers and Focus (38 in all). Every sticker, old and new, now shows her portrait reacting like its emoji: smiling or laughing eyes, raised or worried brows, open mouth, blush, tears, a sweat drop, heart eyes, a wink, and a tilt of the head. Simrah can use the new ones in her own chat replies too.
- **Profile pictures in Messages:** a person's picture shows in the conversation list, the conversation header, the people search and on call screens, with initials when there is none. A picture is shown only to people who share a conversation with its owner (and to administrators).

## 2.86.0 — Voice and video calls in Messages

- **Call from any conversation.** Two buttons in the conversation header start a voice call or a video call. The other person's app rings wherever they are in Simrah (a banner at the top with Answer and Decline, a ring tone and vibration). If their app is closed, a phone notification "📞 Voice call from …" opens the call when tapped, while it is still ringing (45 seconds).
- **The call screen** stays on top while moving between pages: the other person's video full screen with your own picture in the corner, name and timer, and buttons to mute, turn the camera off, switch between front and back camera (phones), and end. The screen stays awake during a call.
- **Private by design:** sound and picture go directly between the two devices, encrypted by the browsers; the server only rings the other side and passes the connection details. Nothing is recorded.
- **Every call is written into the conversation:** "Voice call · 2:05", "Missed video call", "Voice call declined", or "couldn't connect", with a "Call back" button. A missed call shows in the bell and on the phone like a message.
- **The Simrah team conversation rings every administrator**; the first to answer takes the call and the others stop ringing.
- **Safe:** blocked people can't call, a person can start at most 12 calls in 10 minutes, and someone already on a call shows as busy.
- **Administration → People → Chats → Voice and video calls:** switch calls on or off, and set the STUN server and an optional relay (TURN) server for networks that block direct connections.
- **Fixed:** update packages left out the `src/data` folder (the institutions and other built-in lists). Installs already had it from the full install, so nothing was broken, but a package now carries it.

## 2.85.0 — Anchor papers for Master's and PhD research

- **Simrah chooses three anchor papers.** For a Master's or PhD project she searches the literature database for journal articles published in the last three years, then picks the three best to build the study around: the closest to the question and setting, methodologically strong, from reputable journals, and complementary (for example the closest match, a methodological model and the latest evidence), never three versions of the same paper. Each comes with a one-line reason. Only real records are used: peer-reviewed journal articles with authors, a journal, a DOI and an abstract, published after the date exactly three years ago. If the model can't be asked, a ranking (found by several searches, closest, cited most per year) chooses instead.
- **Highlighted in Research:** a gold "Anchor papers" card on the Plan page, at the top of the Library and on the Whole paper tab, with rank, journal, role, reason, its library number (S#) and a link to the paper. In the library list they carry a gold "Anchor 1/2/3" tag. The first time a Master's or PhD project is opened, Simrah chooses by herself (once a day at most); "Choose again" picks afresh, and re-choosing never duplicates papers. Editing a paper's details keeps it an anchor.
- **Write my whole thesis uses them:** for a Master's or PhD the writer chooses the anchors in its own step (or reuses ones already chosen in Research), and every chapter is written with them in front of it: the literature review treats them as the core of the current evidence, the methodology as models of design and measures, the discussion as the main comparison. The run report lists them.
- **Fixed:** a paper search repeated within ten minutes (paging back, two tabs) was answered from a cache in the wrong shape and silently came back empty.

## 2.84.1 — Notifications for messages

- **Every message now notifies.** Before, a message was silent for three minutes after any earlier notification, even one already read, and nothing told a person that phone notifications were off. Now each new message reaches the other person's phone (when phone notifications are on), with one notification per conversation that the newest message replaces, and the bell keeps one unread entry per conversation showing the latest message. Stickers, files and money show as "Simrah sticker: Hello", "📷 Photo", "💸 ₦500".
- **New message while the app is open:** every 25 seconds (while the page is showing) the app checks; a banner at the top shows who wrote and what, and opens the conversation when tapped. The bell number updates too.
- **Opening a conversation clears its bell entry.**
- **Turn on phone notifications from Messages:** a prompt in the conversation list, with one button, shows until notifications are on (or "Not now").
- A message that fails to notify is now logged on the server instead of failing silently.

## 2.84.0 — Simrah stickers, and a roomier message box

- **Simrah stickers:** 20 stickers made from Simrah's portrait, each with an expression badge, small touches and a word: Hello, Assalamu alaikum, Sannu, Good morning, Good night, Thank you, Na gode, Ẹ ṣeun, Daalụ, Well done, Congrats, Love it, Haha, Wow, Let me think, Okay, Study time, On fire, Sorry and Done. They are small pictures (about 32 KB each), so they load quickly on mobile data.
- **In Messages:** send one with a single tap from the new "+" menu. A sticker shows large, without a bubble, and the conversation list reads "Simrah sticker: Thank you".
- **In Simrah's chat:** in friendly moments (a greeting, thanks, praise, congratulations, a joke, good morning or good night) Simrah may end her reply with one of her stickers, in Hausa, Yoruba or Igbo when you write in that language. She never uses them in serious, sad, medical, legal or formal answers, documents or exams. Copying, reading aloud and downloads turn a sticker into its emoji.
- **One "+" button in Messages:** photo or file, From Simrah Docs, Simrah stickers and Send money are now in one menu, so the message box keeps its width on a phone.
- To change the stickers, edit `public/js/stickers.js` and run `node tools/v2/make-stickers.mjs`.

## 2.83.0 — One conversation per person, delete conversation, share Simrah documents, send money in Messages

- **One conversation per person:** an administrator and a person now always talk in that person's single conversation with the Simrah team, whichever side starts it and however (search, email, phone or the team button). Two administrators still talk privately. Separate private conversations made by 2.82 are merged into the team conversation, oldest messages first, when the server starts.
- **Delete conversation:** the ⋯ menu in any conversation (team conversations included) has Delete conversation, beside Block for people. It is removed from your list and your history only; the other side keeps theirs. If a new message arrives, the conversation comes back showing only the new messages.
- **Share documents made in Simrah:** the paperclip now offers "A document from Simrah Docs": scans and PDFs are sent as PDF; Write, Sheets and Slides files as real Word (.docx), Excel (.xlsx) and PowerPoint (.pptx) files.
- **Send money in a conversation:** the ₦ button beside the message box sends money from your Simrah wallet to the person you're talking to, with an optional note and your wallet PIN. Both sides see a money card in the conversation, and the receiver also gets the usual wallet notification. Money can't be sent to "the Simrah team"; an administrator can send to the person in a team conversation. The wallet's own limits, PIN lock and switches apply.
- **Write my whole thesis:** the statement that the data were simulated is now made once, plainly, in Chapter Three's data-collection section, and recorded in Appendix A with the dataset and Simrah's reasoning. The abstract and the other chapters no longer repeat it, but no chapter describes fieldwork that didn't happen.

## 2.82.0 — Messages on phones, sharing files, everyone in reach for admins, pictures and diagrams in chat, realistic simulated data

- **Messages on phones:** an open conversation now fills the screen, so the app's top and bottom bars (including Simrah Research's) no longer cover it or hide the message box, and the box stays above the keyboard. One back button returns to the list. The New message sheet has its button beside the box (and Enter/Go works), so the keyboard never hides it.
- **Share photos and files in Messages:** pictures, voice notes, videos, PDFs, Word, Excel, PowerPoint and text files, up to 15 MB, with an optional caption. Big photos are made smaller on the phone first. Pictures, audio and video play in the conversation; documents open or download. A file's type is checked from its contents, so web pages and scripts can't be shared. Only the people in the conversation (or the Simrah team, for team conversations) can open a file, and deleting the message deletes the file. Administrators can switch file sharing off (People → Chats).
- **Administrators see everyone in Messages:** New message lists every person on Simrah, with a search by name, email or phone, and opens a conversation with anyone, even someone who has closed their inbox to other people.
- **Pictures and diagrams in Simrah's answers:** she no longer says "I can't draw". In any chat (including Research chat) she can show openly licensed pictures and labelled diagrams from Wikimedia Commons, or draw a clear labelled diagram herself (cells side by side, cycles, flowcharts, processes). A drawn diagram can be saved. Diagrams are shown as pictures and checked first, so a reply can never run code. Copying, reading aloud and saving an answer as Word or PDF keep the words and leave out the drawing code.
- **Simulated data that look like real field data** (Write my whole thesis):
  - Simrah **thinks the study through first**: the population and setting, the instrument, a realistic sample size (Yamane or Cochran) and response rate, realistic figures for each variable and where they come from (NDHS, MICS, NBS, WHO, World Bank or published studies, looked up on the web when web sources are on), and which hypotheses probably won't be supported. The dataset is designed from these notes, and the notes are in the appendix.
  - Incomes, costs and times are skewed like real ones; counts (household size, visits) are whole numbers; questionnaire scales are built from answers to each item, so Chapter Three gets a **Cronbach's alpha reliability table**; the main predictors are related to each other as they are in life; and some questionnaires are not returned, giving a **response rate** for Chapters Three and Four.
  - The variables table says what each variable's values are based on.

## 2.81.0 — Simrah Wallet, messages between people, real reminders, a new document template, a fuller thesis writer

- **Simrah Wallet** (Me → Wallet). Top up by card or bank transfer (Paystack), pay airtime, data, electricity and TV from the balance, send money to another Simrah user by email or phone, and send to a bank account. A 4-digit PIN protects spending (five wrong tries pause spending for 30 minutes). If a bill or a bank transfer fails, the money goes back to the wallet at once. History of every top-up, payment and transfer.
  - **Admin → Plans → Wallet:** switch the wallet, sending, bank transfers and bills on or off, set limits, see balances, hold (freeze) a wallet, and credit or debit one with a reason (written to the audit log).
  - Needs the Paystack keys; bills also need the bill-payment keys already used by Simrah Next.
- **Messages** (Me → Messages). People message each other by exact email or phone number, and anyone can message **the Simrah team**: every administrator sees team messages and can reply. Block a person, delete your own message, report a message, or close your inbox to new people. New messages ring the bell (and the phone, if notifications are on).
  - **Admin → People → Chats:** switch messages between people on or off (the team inbox always works) and deal with reports.
- **Reminders from chat really remind you.** "Remind me to call my mum at 7pm" (also "Simrah, remind me…", "tomorrow 7 a.m.", "every Monday at 8") is saved and sent as a notification at that time; "adjust the time to 7:30" moves the last one; "what are my reminders" lists them. If the phone isn't set up for notifications, the reply has a button to turn them on. Times in the past are refused. Before, such a message could be saved as a memory note and never sent.
- **Simrah Pocket only answers when you are offline.** Online, every message goes to Simrah herself.
- **Research chat** can open Simrah's built-in tools, and reads photos and files you attach (by Research plan, not the learner plan).
- **Pictures with the data saver on.** Instead of refusing, Simrah finds free pictures (Wikimedia Commons, with credit) and offers to make her own instead.
- **Administrators get alerts in the bell** as well as by email: errors, security, AI, builds and anything needing attention also go to the phone. Works even without email set up.
- **Write my whole thesis:**
  - **Reference style:** APA 7, Harvard, MLA, Chicago, IEEE or Vancouver, used for every citation and the reference list.
  - **More inputs:** study area, population, theory, analysis method, and (optional) number of words for each chapter.
  - **Simulated study data:** Simrah designs the dataset the study would collect, generates realistic values for your sample size, and runs the analysis (descriptive tables, correlation, ANOVA or chi-square with p-values), so Chapter 4 is complete. The thesis says clearly that the data are simulated; replace them with your real data before submission.
- **New document template (Word and PDF).** The branding is in the header and footer, not the body: a navy header band with Simrah's portrait and name and the Haidar IT Solutions badge, over a gold strip; a footer with "Simrah · A product of Haidar IT Solutions", the slogan "Ask. Create. Done." and "Page n of N". The body opens with the title and who it was prepared for.

## 2.80.3 — AI & agent control is easier to use; models are tried before saving

- **AI & agent control (Simrah → Agent):**
  - **What applies where:** a short card explaining how this page, Chat rules and Voice & rules fit together. For example, web search needs both the tier's switch and Chat rules' web switch; a memory of 0 means Chat rules' number.
  - **Tiers and environments are folded.** Each shows its settings in one line (tool rounds and AI calls a message, memory, answer length, thinking, model, web), so you can compare them without opening each one.
  - **Warnings** when a setting can't take effect: a tier that may search the web while web search is off in Chat rules, or a tier set to the fast model when no fast model is set.
  - **Reset to default** on each tier, and **Use one tier everywhere** to set all four environments in one step.
  - **A save bar** appears as soon as something changes and stays in view (Save changes or Discard). Leaving the page with unsaved changes asks first.
  - Giving a person a tier now has quick end dates (1 week, 1 month, 3 months, no end), and it no longer throws away unsaved tier or environment edits.
  - "0 = the app's usual" now says the real number from Chat rules.
- **Voice & rules → AI engine:** "Check and save" tries every model with the provider before saving, so a typo can't stop lessons for everyone. If a model doesn't answer you see why and choose whether to save anyway. "Try these models" also lists the models your key can use, to pick from in each box.
- Work: the tool-rounds setting now says it is for Work jobs only (Research uses its tier).

## 2.80.2
- A Research or Business tool Simrah imitates in plain chat now follows that environment's tier and rules from AI & agent control (before, it used the General ones).

## 2.80.1
- Research agent cost cuts (see 2.80.0 notes): 4 tool rounds with a loop guard, short tool list, shorter memory of older answers.

## 2.80.0 — AI and agent control for administrators
- **New admin page: AI & agent control** (Simrah → Agent). Administrators now decide how the AI and the Research agent behave.
- **Agent tiers.** Lite, Standard (how Simrah has always worked), Enhanced and Premium, each editable: tool rounds for the Research agent (so the most AI calls per message), earlier messages remembered, longest answer, thinking depth, which model, web search, and which agent tools it may use.
- **Each environment answers its own way.** For General, Study, Research and Business: the tier everyone there gets, tone, answer length, format, a fixed reply language, and your own rules the AI always follows. In Research the agent can be switched off so chat answers in words only.
- **A higher agent for chosen people.** Search a person, give them a tier (for ever or until a date) and their own extra instructions. Their tier applies in every environment and falls back to the environment default when the date passes.
- **Preview.** Pick an environment and a person to see the tier that applies, the most AI calls a message can cost, and the exact lines added to the AI's instructions.
- **The Research agent now costs less by default** (Standard tier, all editable): at most 4 tool rounds instead of 6 (and it stops early if it asks for the same tools twice); only the tools a message can need are described to the AI instead of all 19 every time; and it remembers the last 12 messages instead of 20, with older answers shortened (the latest two stay whole).
- Changes apply from the next message and are written to the admin audit log.

## 2.79.1
- **Clear layout stays cleared.** After "Clear layout for this paper" the paper no longer picked up your last layout again; new papers still start from it.
- **Header and footer alignment buttons are always shown,** so you can pick the side before typing the text.

## 2.79.0 — Paper layout: institution logo, headers, footers, watermark
- **Upload your institution's logo and Simrah places it for you.** Paper preview now has "Set up layout" (also in the Export sheet). Upload a PNG or JPG once; it is resized in the browser and placed on the title page at the position and size you choose (left, centre or right; small, medium or large), above the institution and department names, with the title, question and author below.
- **Headers, footers, page numbers.** A header text (left, centre or right), an optional small logo in the header, a footer text, and page numbers placed left, centre or right. Title page can be left clear (the default), as in a thesis.
- **Watermark.** Text (DRAFT, CONFIDENTIAL, anything up to 40 characters) or your logo, light or medium, behind the text on every page.
- **A live two-page preview** (title page and a body page) follows every change in the sheet and stays pinned at the top on a phone. The Paper preview shows the same logo, header, footer and watermark.
- **Real Word output.** The .docx has a proper title page, header and footer parts, a different first page (no header or footer on the title page), a PAGE field, and Word's own watermark shapes (text or washed-out picture), so it can still be edited in Word under Design > Watermark and Insert > Header. Checked by rendering the file in LibreOffice.
- **PDF output.** The header, footer and page numbers are printed as page margin boxes (so they repeat on every page and stay clear of the text); the title page has none. In the print dialog turn on "Background graphics" so the header logo prints.
- **Remembered.** The layout is saved per paper and also becomes the starting point for your next paper, so the logo and header are ready each time. "Clear layout" removes it from one paper. It is deleted with the paper. A paper with no layout exports exactly as before.
- Safety: logos must be PNG or JPG data under about 260 KB after resizing; the header and footer words never become markup in the HTML or the PDF stylesheet.
- Tests: `tests/v279layout.test.mjs`.

## 2.78.10
- **Export sheet on phones.** The "Send to mail" block no longer sits between the download options: all the downloads (Word, PDF, Markdown, BibTeX, RIS) come first, then Send to mail with the format list and a full-width Send button, with proper spacing.

## 2.78.9
- **Paper order fixed.** Paper preview and exports put Appendices before Declarations and References. The order is now Declarations, References, then Appendices, as in a Nigerian thesis and a journal article.

## 2.78.8
- Whole paper: the References row no longer shows a tick with "0 words" when the library is empty (it says "Nothing to list yet. Add papers to your library."), and the library note reads "Your library is empty." or "Only 1 paper is in the library." instead of "Only 0 papers".

## 2.78.7 — Paper cleaner review
- **Applying the clean-up no longer deletes empty sections.** Sections you had added but not written yet (References, Appendices, Declarations...) were counted as "empty headings" and removed by "Apply to my sections". They are now left alone, kept in paper order, left out of the preview and exports only, and no longer trigger the cleaner card.
- **A longer copy is no longer lost.** When Simrah and you had two copies of a section and the second was much longer, the cleaner could drop all of it as "repeated". It now judges by how much of the new copy is already there.
- **Figure and table captions survive.** `[Figure 1: …]`, `[Table 2 …]` and bracketed citations such as `[Smith, 2020]` were removed as placeholders.
- **Questionnaire items survive.** Lines such as "Your age?" or "Your gender: Male ( ) Female ( )" are no longer taken for notes to the researcher, and a real "Next steps" heading in a conclusion is kept (only "next steps for you" style notes go).
- Tests: `tests/v2786cleaner.test.mjs`.

## 2.78.6
- **"Other" in Write now offers the rest of the paper.** Tapping Other lists one-tap sections: for a thesis, Title page and front pages, Theoretical framework, Recommendations, Limitations, Declarations, References and Appendices; for an article, Keywords, Highlights, Limitations, Acknowledgements, References and Appendices. Sections already in the paper are left out, and you can still type your own title.

## 2.78.5
- The "Analyse your data" card on the Simrah tab now has the same arrow as the Chat card.

## 2.78.4
- **Paper takes Analyse's place on the phone bar.** The bar is Plan, Library, Write, Paper, Simrah again (six slots). Analyse now lives under the Simrah tab as an "Analyse your data" card, and the Simrah icon stays highlighted while you are on Analyse.

## 2.78.3
- **Whole paper on the phone bar.** Inside a research project the bottom bar now has a "Paper" icon (between Write and Analyse) that opens the whole-paper writer, and it is highlighted while you are on that tab instead of "Plan".

## 2.78.2 — Whole-paper tab on a phone

- When you open a written part, its buttons (Edit, Rewrite this part, Send to Write, Copy) now sit above the text, so a long chapter no longer pushes them off the screen.

## 2.78.1 — The writer card in Administration → Research on a phone

- The who-can-use-it choices are now proper full-width buttons, the limits fit on one screen, and granted people are listed cleanly.

## 2.78.0 — Monnify bills replace VTpass

- **Monnify Bills Payment** is now the bill provider for airtime, data, electricity, cable TV and JAMB and WAEC PINs in the chat. Administration → Simrah Next has a Provider choice (Monnify or VTpass), keeps the keys encrypted, and "Check my Monnify keys" confirms Monnify accepts them and lists what the account offers (it buys nothing).
- Installs that already have VTpass keys stay on VTpass until you switch. VTpass remains available.
- Billers and products are found by name at run time, because Monnify's codes differ by account. A purchase is never retried by Simrah: an unclear answer is asked again by reference, so nobody served is flagged for refund.
- Not verified against Monnify's live service (their docs site could not be read from the build environment): the JSON field names for vend (`productCode`, `customerId`, `vendAmount`, `vendReference`, `validationReference`) and requery (`reference`), and amounts in naira. Run the key check and one small sandbox purchase of each kind before going live. Cable-TV "renew" is not offered with Monnify; people choose a bouquet.

## 2.77.0 — Write my whole thesis or article gets its own page; journal-article mode; Write sections for Nigeria and abroad

- **A page of its own.** Projects have a new "Whole paper" tab. The written thesis or article lives there, apart from Write, so a run never replaces your sections or the paper preview. "Send to Write" copies chapters across only when you press it (a chapter with the same title is replaced, nothing else is touched).
- **One engine, not two.** "Run the whole pipeline" and "Write my whole thesis" are merged. It plans the study (aim, objectives, questions, hypotheses), finds real papers and adds them to your library (optionally Nigerian and African studies, a web search that is confirmed against the literature database so no reference is invented), groups the studies into themes, writes each chapter in small batches from the matching passages of your library, writes the abstract last, fills the front pages, can add an examiner's read of every chapter, and finally checks every citation (unknown ones are removed, uncited library papers are listed).
- **You set the engine.** Layout (Nigerian Chapters 1 to 5, international, journal article, review article, short communication), level, length and depth, language, your own objectives and notes, where evidence comes from, how many papers to add, how many works to cite, results mode (no data yet: a shell with placeholders; your own findings: only those numbers; or a real experiment), which steps run, and quality. A cost estimate is shown first.
- **Resumable.** Stop, pause (when the day's allowance runs out) or interrupt, then resume where it stopped. Rewrite one chapter with an instruction. Your own edits are kept when the rest is written again. Download Word, PDF, Markdown, BibTeX or RIS, or email the Word file.
- **Administration → Research** has a card for it: on for everyone, only for people you grant (search and grant by name or email), or off; ceilings for new papers and depth; switches for the web option and the experiment. The older "Write my whole thesis" and autopilot switches still count.
- **Journal articles and publications.** A project that is a journal article or other publication now has its own stage names, tools, section buttons ("Add all article sections") and a Whole-article layout (IMRaD, with a word limit). New tools: turn a thesis into journal articles, reporting-guideline checklist (CONSORT, STROBE, PRISMA and others), check a journal is genuine (indexing, fees, predatory signs, AJOL and Nigerian context), and a submission readiness check.
- **Write sections.** Front pages (title page, declaration, certification, dedication, acknowledgements, contents and lists), Declarations, References and Appendices now have places in order; Recommendations and contribution to knowledge are their own place; "Chapter Five: Summary, Conclusion and Recommendations" is no longer mistaken for a discussion. Both the Nigerian five-chapter layout and the international one are recognised.
- Deleting a source also renumbers the citations in the written paper.

## 2.76.0 — Simrah Work follows the workspace rule

- **Work now keeps the Business tools for people with Business access.** Accounts set up for another workspace, without a paid Business plan, no longer get these from Work:
  - the invoice, payroll, cash-flow, stock, sales and expense workbooks;
  - the break-even and ROI calculators.

  Those tasks go to the ordinary AI step instead, as in Simrah Chat. The same applies to the tools the AI may call on its own while working, and the Work status list marks them as locked. Everything else in Work stays open to everyone: calculators, units, dates, GPA, loans and savings, Word and Excel conversion, text tools, and the school and everyday workbooks (budget, gradebook, attendance, timetable, task tracker). Administrators and unlimited accounts are not held back.
- Plugins are not tied to a workspace, so they are not affected.

## 2.75.1 — Reply buttons look right again

- The buttons under each reply (copy, read aloud, share, try again, Download, Edit) had lost their styling in 2.73 and showed as plain boxes. They are back to the soft round look.

## 2.75.0 — The Haidar IT Solutions badge on every template and preview card

- **Every Simrah template now carries the "A product of Haidar IT Solutions" badge:**
  - **PDF:** on the cover under *Prepared for …*, like a seal, and small in the middle of every later page's foot.
  - **Word:** on the cover under *Prepared for …*, and the footer reads *Simrah · Page n · A product of Haidar IT Solutions*.
  - **PowerPoint:** in the corner of the title and section slides, and small at the end of every other slide's foot.
  - **Usage, cost & activity reports:** at the top right of every PDF page, and on the Word report's cover.
  - *No template* still gives plain files.
- **Every link preview card has the badge:** main, best tools, Research, Business and the Skill passport. The Skill passport card is also redrawn without the old S symbol. The cards have new image addresses (`v2750`) so WhatsApp and others fetch the new pictures.
- The badge and the document portrait are saved for offline use, so templates keep them without a connection.

## 2.74.0 — Tools stay in their workspace; Alibaba Cloud (Qwen) AI provider

- **Tools now stay in their own workspace.** Everyone keeps the tools of the workspace their account is set up for:
  - school and university learners: Learning;
  - researchers: Research;
  - the self-employed: Business.

  The everyday, career and Deen tools stay open to all. Research and Business tools outside your own workspace need a **paid** plan for them; a free trial counts only in its own workspace. Administrators and unlimited accounts can use everything. This applies to:
  - *Use a tool* in chat: locked groups show a lock and a "Research plan" or "Business plan" tag. Tapping one explains what's needed, and the server refuses it too.
  - The chat's own tool picking: paper search, invoices and sales sheets.
  - A Research or Business chat workspace sent from another kind of account: it is answered as general chat.
  - The trader's book in Simrah Next (sales, expenses, who owes).
- **New AI provider: Alibaba Cloud Model Studio (Qwen).** Choose it in Keys & services, under *Provider → Alibaba Cloud Model Studio (Qwen)*, with a Model Studio API key and a model such as `qwen-plus`, `qwen-flash` or `qwen-max`.
  - Streaming chat, JSON answers and pictures (with vision models) work.
  - It uses the international address by default. The address box switches to the China or US region.
  - Qwen3's thinking is off for everyday answers to save cost, and on for Quick Solve or when *Reasoning effort* is set.
  - List prices for the main Qwen models are built in.

## 2.73.0 — The Simrah template with her portrait; reports with photos; "Use a tool" in chat

- **The S symbol is retired.** Simrah's mark is now just the word **Simrah** and her portrait in a gold ring:
  - the app mark and lockup;
  - every link preview card (main, best tools, Research, Business), with new `?v=2730` image addresses so WhatsApp picks them up.
- **Link preview cards now show every top Research tool:** Full thesis writer, Experiments on data, Discover real papers, Gap Finder, Literature review, Methods & sampling, Statistics lab, Full proposal, Examiner critique, Plagiarism check, Natural voice, Every citation style, Viva & defence prep, Slides & poster, and Arabic plus 9 more languages.
- **A new Simrah template for Word, PDF and PowerPoint.** The Simrah template now has:
  - **PDF:** a soft teal cover with her portrait, the word *Simrah*, a short gold rule, the title in a serif and *Prepared for {name} · date*. Teal headings have a gold accent and tables have a navy header with striped rows. Later pages carry a slim header with a small portrait, and every page has a *Simrah · n / N* foot.
  - **Word:** the same cover with her real portrait as a picture, serif title, gold rule and a *Simrah · Page n* footer. Both chat answers and Simrah Docs files use it.
  - **PowerPoint:** the title slide has her portrait, *Simrah* and a gold rule; section slides are navy; every other slide has a quiet foot with a small portrait, *Simrah* and the slide number.
  - *No template* still gives plain files.
- **Usage, cost & activity reports in the Simrah template** (Administration → Usage & cost):
  - **Simrah report** for everyone: totals, top tasks, and a table of people with their profile pictures;
  - **Their report** for one person:
    - their photo, account, plan and dates;
    - cost, AI-task, token and active-day tiles;
    - chat questions, practice and accuracy, flashcard reviews and XP;
    - cost (or tasks) per day, and the hours they use Simrah;
    - where the cost went by part of the app;
    - every task, and their most recent activity.
  - Each report is a PDF, or a Word file with the same figures as tables.
- **"Use a tool" in Simrah Chat:** pick from 30 tools under + → *Use a tool*. Groups:
  - Learning: Lesson Tutor, Exam Practice, Flashcards, Essay Marker, Maths Solver, Language Teacher;
  - Research: Thesis Writer, Literature Review, Gap Finder, Methods & Sampling, Statistics Lab, Proposal Writer, Examiner Critique, Viva & Defence, Citation Styles, Natural Voice, Slides & Poster;
  - Business: Invoice & Receipt, Cashbook, Marketing Copy, Business Plan, Customer Replies, Pricing Advisor;
  - Career: CV Writer, Interview Coach;
  - Everyday: Letters, Translator, Summariser, Kitchen;
  - Deen: Deen Study Companion.

  Simrah doesn't send you to the tool: she *becomes* it, answering exactly as that tool would, in its format, until you tap ✕ on the *Simrah is acting as…* bar.
- **Premium design pass:**
  - serif page titles with a gold accent;
  - deeper navy-to-teal buttons;
  - cards that lift when tappable;
  - gold focus rings;
  - refined tables, sheets, toasts and scrollbars;
  - a readable sub-line on the dark report header.

## 2.72.0 — New link preview cards; Simrah Next becomes a daily habit

- **New Research and Business link preview cards:** a cleaner design under the app's current name, **Simrah**. Each card shows:
  - four of its best features, each with its own icon;
  - a sample result: *Chapter 4 · Results* for Research, *Today's sales* for Business;
  - a *Start free* button.
  - WhatsApp keeps old previews for a while. Add something to the end of a link (for example `?s=2`) to see the new card straight away.
- **Simrah Next: a Today card** at the top of a new chat:
  - how many days in a row you've used Simrah;
  - the word of the day;
  - today's sales;
  - your next reminder.
  Tap any of them to open it in the chat.
- **A word a day in Hausa, Yoruba, Igbo or Pidgin:** it follows your answer language, otherwise Hausa. Tap one of three meanings to answer, and Simrah counts the words you've learned.
- **The + menu now answers in the chat:**
  - *My book* shows today, this week and what you're owed in one card, with buttons.
  - *Routines* lists your reminders, each with a **Stop** button.
  - *A word a day* opens the quiz.
- **Reminders such as "remind me every day at 7am to read"** now become Simrah routines, sent on time by notification and WhatsApp, when Routines is on. Before, they became a calendar file.
- **Admin → Simrah Next** has two new switches: *Today card and streak* and *A word a day*.

## 2.71.0 — Administration merges, and the chat style chip fix

- **Fix: the chat's style chip ("Natural") showed as a plain grey button on computers.** The phone kept an old copy of the chat's styles, and the offline copy of a styles file was never checked after an update. Both are fixed; this update brings the new look in.
- **IJMB in the first-time setup:** choosing *Secondary school* now asks JSS, SS or **IJMB** (A-Level after SS 3). IJMB opens the IJMB section straight away.
- **Plans & prices (new admin group):** every price in one place, in three tabs:
  - *Learner plans*: charging, Paystack, and each plan's price and allowances. A button opens which apps and daily AI calls each plan includes.
  - *Business*: business prices, subscriptions, Outcome Passes and ledger corrections.
  - *Research*: free trials and Research plans.
  - App → *Settings & plans* is now just *Settings*.
- **People:** open a person in Users to see their **Allowance**, **Pathway** and **Uploads** as tabs. You can change their allowance there.
- **People → Requests (new):** one list of everything people are waiting on, oldest first:
  - requests for more allowance (give or decline here);
  - Reset & Rise access requests and call-backs;
  - open support messages.
- **Retired from the Admin home:**
  - The Invitations panel. *Create an invitation* now appears under App settings → Features when sign-up is set to *With an invitation*.
  - *Clear earlier provider records*.
  - The link-card chooser. The card you chose stays in use.

## 2.70.0 — Research and Business sign-up links with their own preview cards; one chat for Research

- **New links:** `/research/join`, `/research/login`, `/business/join` and `/business/login`.
  - Each has its own sign-in page: Research in purple ("Ask. Write. Defend."), Business in amber ("Sell. Track. Grow."), with matching words.
  - Each has its own link preview card on WhatsApp, Facebook, X and Telegram.
  - An account made from a Research link starts as a researcher (straight into Research setup). One made from a Business link starts as a business owner.
  - Signed-in people who open the link go straight to Research or Business.
  - Find both links, with Copy and Share buttons, in **Admin → Research** and **Admin → Business** (*Sign-up links*).
- **Projects no longer have their own chat.** The project's *Tools* tab has every tool and a **Chat with Simrah about this project** button. It opens the Research chat already working in that project (it reads and writes its sections and library). There is one chat for Research, with Deep work and Quick task.
- **Research → Tools** now starts with **Write my whole thesis**. It also hides any tool the administrator switched off.

## 2.69.0 — New chat tray, a whole thesis with real experiments, research in Arabic, research tool switches

- **Chat redesign (phone and computer):** *How Simrah answers* now sits in the message box: a chip next to **+** with four styles (Natural, Short, Detailed, Formal) and **Reply in** (English, Arabic, French, Hausa, Yorùbá, Igbo, Fulfulde, Kanuri, Pidgin, Kiswahili, Urdu). Arabic and Urdu answers read right to left. It works in Chat, Business and Research. The setting was removed from Chat settings, which now link to the chip.
- **Research chat has its own words and a mode switch:** *Deep work* (the research agent with sources, methods and chapters) or *Quick task* (rewording, formatting and short explanations on the cheaper everyday model). In the cost report it is logged as *Research: quick tasks*. The box says "Pose a research question" or "Ask for a quick task".
- **The "How are you feeling today?" check-in is gone from the chat.** The suggestion now says "Translate a message", not just Hausa.
- **Write my whole thesis (Research → project → Plan):** one run does all of this:
  - Finds real papers for the library (OpenAlex).
  - Runs an experiment on your own CSV, a link to a CSV, or a free public dataset (diabetes, iris, penguins, Titanic, wine quality, California housing, tips, auto MPG). It compares five models against a baseline with 5-fold cross-validation and a held-out test set, plus permutation importance. It runs on your own server; no Python is needed.
  - Writes Chapters 1–5. Chapter 4 is written only from the computed numbers and tables.
  - Adds Appendices A–D: the dataset, every result, a Python/scikit-learn script that repeats the experiment, and the settings.
  - Writing it again replaces those chapters, never your other sections.
- **Research in Arabic (or French, Hausa, Yorùbá, Igbo, Fulfulde, Kiswahili, Urdu, Portuguese):**
  - Research setup has a new *Write my research in* choice.
  - Every chapter, heading and table is written in that language, with standard Arabic academic terms; references stay as published.
  - The editor and the Word export read right to left for Arabic and Urdu.
- **Admin → Research → Research tools (new):** switch any research tool on or off, including Write my whole thesis, Gap Finder, critique, natural voice, similarity check, quick tasks and every AI tool. Researchers no longer see a tool that is off; the server refuses it and Simrah won't run it from the chat. Administrators keep every tool.

## 2.68.1 — Own image server on a small machine

- **New setting: Pictures drawn at the same time** (default 1). For an old laptop or any small server. While it is drawing, the next request goes to the paid backup (Google or Meta) if one is set up. Otherwise the person is asked to try again in a minute.
- `SELF_HOSTED_AI.md` has a new section: hosting pictures on a spare Windows laptop with LocalAI (CPU), Docker Desktop and a free Cloudflare Tunnel.

## 2.68.0 — Your own AI server: pictures, short videos and Research, without paid AI services

- **Administration → Keys & services → Own AI server (new):** point Simrah at an AI you host yourself on a rented GPU (or your own PC).
  - **Pictures:** Image Studio draws with your server first. It understands LocalAI and other OpenAI-compatible servers (FLUX.1 schnell, Stable Diffusion) and Stable Diffusion WebUI Forge / AUTOMATIC1111. Settings are the address, key, model, size, steps and time limit.
  - **Fallback:** if your server is off and Google or Meta pictures are set up, they answer instead.
  - **Test:** shows a real test picture from your server.
  - **No paid AI needed:** Image Studio now works with no paid AI at all.
- **Short videos from your own server:** for example Wan 2.2 on a 24 GB GPU, through LocalAI's `/video` or a ComfyUI bridge. They stay limited by the existing AI video allowances (per person and per day), and only one clip is made at a time on your server.
- **Research on your own reasoning model:** Research AI accepts your own OpenAI-compatible server (for example gpt-oss-120b on vLLM). Compare it with the Research quality test.
- **Costs:** pictures from your server appear in Usage & cost as provider **own**, at the per-picture estimate you enter (your GPU rent ÷ pictures; 0 counts as free).
- **Guide:** `SELF_HOSTED_AI.md` covers which open projects to use, what GPU to rent and what it costs, and step-by-step setup on RunPod.

## 2.67.0 — Research quality test: does the research model meet research standard?

- **Administration → Research → Quality test (new):** one button asks the research model 19 fixed research tasks, the same way Simrah Research asks it, and scores every answer automatically out of 100. **Sampling & statistics** (Cochran, Yamane, finite population correction, degrees of freedom, effect size, variance explained, hypothesis decisions, a borderline p-value, Cronbach's alpha, odds ratios) have one correct answer each. **Methods & structure** (a full study design, Chapter One, a Chapter Four evaluation) and **critical appraisal** (an abstract with six planted flaws) are scored against what a supervisor expects. **References & honesty**: every reference the model gives is looked up on Crossref, and a made-up DOI, or a real DOI for a different paper, scores zero; the model must also refuse to summarise an invented paper and know a famous retraction. **Arabic**: the answer must be in academic Arabic.
- Each test shows the score, a verdict (meets research standard; usable with supervision; below standard), a score per area and every answer with why it scored as it did. Type another model's name to test it and compare. Tests run one at a time in the background; their AI calls appear in Usage & cost as the research quality test.

## 2.66.0 — Administration: related screens become one screen with tabs

- **Monitor** (Now, Health, AI live, Usage & cost, Who uses what, AI building, Activity log), **People** (Users, Support, Messages, Allowances, Pathways, Uploads, Community, Reset & Rise, Business), **Simrah** (Voice & rules, Chat, Knowledge, Simrah Next, Work, Features), **App** (Settings & plans, Sign-in, Home screen, Customise, Phone apps) and **Developer** (Developer, Code & files, Server settings, Keys & services, Integrations, Admin access) each open as one screen with a tab bar that stays at the top and scrolls sideways on a phone.
- Nothing moved address: old links and bookmarks open the right tab. The tabs show only what each administrator can open.
- The old separate Library pages (school subjects, university courses, laws, shared courses, build ahead, Islamic books) now go to their place in the Library.

## 2.65.0 — Usage & cost per person, and admin access levels

- **Administration → Usage & cost reports (new):** what each person did with the AI and what it cost, for any dates (today, 7 or 30 days, this or last month, 90 days or your own). Totals, the tasks that cost most, and one card per person: tap it for cost per day, each task, the models used and the 50 most recent calls (failed ones with their error). Filter by name or by kind of account. **Spreadsheet (CSV)** gives one row per person and task. Business AI calls are included. Calls to a model with no known price are counted as ₦0 and flagged.
- **Administration → Admin access (new, super admin only):** make each administrator a **super admin**, a **full admin** (everything except Developer & keys) or limit them to **chosen areas** (Monitor & reports, People & support, Content & learning, My Deen, Simrah & chat, Research, Business, App settings & money). The server checks it on every admin request, so a hidden page can't be reached by its address either. **Installing this changes nothing:** every administrator stays a super admin until a super admin first saves a change on Admin access; from then on the limits apply. `SUPER_ADMIN_EMAILS` can fix super admins from the hosting panel. There is always at least one super admin.
- Once access is set, **full admins no longer open Developer, Code & files, Server settings, Keys & services or Integrations.** Only super admins do.
- The Administration home and the floating Administration button show only what each administrator can open. Administrators with chosen areas get a simple home with just their areas. On phones the admin search stays at the top while scrolling, and wide tables scroll sideways.
- `ADMIN_AUDIT.md` lists the admin screens that overlap and the proposed merges.

## 2.64.8 — Warns when old copies of the app are left running

- **Administration → Command centre → System health** has a new **Copies of the app** line. Some hosts (LiteSpeed's `lsnode`) leave the old copy running after a restart, and every copy uses the account's process slots (ten old copies used 90 of 125). If another copy of Simrah is running under the same account, the line turns amber, lists the process numbers and gives the one command that stops them; the next visit starts a single fresh copy.

## 2.64.7 — More Nigerian languages, and "pending" sandbox tests count

- **Simrah Next now covers 13 languages:** English, Hausa, Yoruba, Igbo, Nigerian Pidgin, Fulfulde, Kanuri, Tiv, Ibibio, Efik, Edo, Ijaw and Nupe. All of them work for voice chat (heard on the server), "Answer in", the Talk sheet, WhatsApp voice notes and the suggestion chips.
- Hausa, Yoruba, Igbo, Pidgin and Fulfulde are also read aloud. The others are answered in writing (no natural voice for them yet). Accuracy is best for Hausa, Yoruba and Igbo; the speech service works out the other languages itself.
- Sandbox tests: a "pending" reply (099) now counts as recorded, because VTpass lists those purchases as completed. Only products the VTpass sandbox itself accepts will succeed.

## 2.64.6 — Check keys no longer reports good keys as failed

- VTpass answers a good secret key with "015 invalid request id" (for the made-up ID the check sends) and a good public key with "000". Both are now shown as OK.

## 2.64.5 — Don't trust a "system error" reply (VTpass 083)

- VTpass's dashboard showed the sandbox purchases as completed (with our request IDs) even though the reply to Simrah said code 083. A purchase can succeed on VTpass's side and still answer 083.
- Simrah now asks VTpass again by request ID after a 083 or 099 reply and goes by that answer. For real payments this also stops a served customer being flagged for refund.

## 2.64.4 — Sandbox tests: shorter request IDs, real error details, key check

- VTpass answered every sandbox purchase with code 083 ("system error"). Request IDs are now VTpass's own shape (12 date digits + 8 lowercase letters/digits instead of 24 characters), for sandbox tests and real payments alike.
- A failed test now shows exactly what VTpass replied and what was sent, and the cards fit on a phone.
- New **Check keys** button (Administration → Simrah Next → Sandbox tests): tests the public key and secret key separately and flags a key pasted in the wrong box. Keys are never shown.

## 2.64.3 — JAMB and WAEC PINs, and TV subscriptions

- **JAMB PIN** (UTME and Direct Entry): the learner types their JAMB profile code, Simrah checks it with VTpass and shows the name on the profile, then the PIN is delivered after payment.
- **WAEC result checker PIN**: the serial number and PIN are shown right after payment and kept under Payments.
- **TV subscriptions** for DStv, GOtv and Startimes: Simrah checks the smartcard or IUC number and shows the name and current bouquet, then the person chooses a bouquet or (DStv, GOtv) renews the current one.
- Say it in the chat ("renew my dstv 1212121212", "buy jamb pin", "get a waec result checker pin") or use Pay bills in the + menu. Prices come from VTpass, so they are always current.
- Same safety as airtime: nothing is delivered until Paystack confirms the full amount, and a failed delivery is flagged for refund.
- Administration → Simrah Next → Sandbox tests now also buy JAMB, WAEC, DStv, GOtv and Startimes (25 services), so you can fill those boxes on VTpass's API access form too.

## 2.64.2 — VTpass sandbox tests for the API access form

- Administration → Simrah Next → Airtime, data and electricity → **Sandbox tests for VTpass's API access form**: one button buys each service once from the VTpass sandbox (4 airtime, 4 data, 12 electricity) and lists each request ID with Copy and Copy all, ready for VTpass's "Request API access" form.
- No real money and no Paystack: it runs only in Sandbox mode, with VTpass's test phone (08011111111) and test meter (1111111111111), one service at a time so the server is not loaded.

## 2.64.1 — Lighter on shared hosting (cPanel)

- Simrah Next no longer starts a timer of its own: routines run on the app's existing one-minute reminder tick (and on the cron route), and cost one small indexed query a minute when nothing is due.
- Each routine is claimed with one database update before it is sent, so two app processes (or the app and cron) can't send it twice.
- The phone recognises Simrah Next jobs itself (the trader's book, routines, payments, local questions) and only then asks the server, so ordinary chat messages make no extra request.
- No new processes: everything in 2.64 runs inside the existing app process; spreadsheets, `.xls` files and checked facts are handled on the phone.

## 2.64.0 — Fixes, a Research makeover, and Simrah Next (built in, not live)

### Fixes
- **Pocket Simrah no longer makes up facts.** Questions about people, dates, places and numbers ("first president of Nigeria", "how far is Jupiter") are answered from Simrah's checked facts on the phone (Nigeria's heads of state, the 36 states and capitals, the planets…) or wait for the AI. The small model is never asked them, and is told not to state names, dates or numbers.
- **No more flicker while Pocket Simrah answers.** The fade-in no longer restarts on every word, and the screen redraws at most once a frame.
- **The download shows the real size** ("13 of 386 MB · 3%") instead of "13 of 0 MB".
- **Work fills your templates.** Attach a template (old Excel `.xls` too) with the staff list and bank details and say "populate the template". Simrah reads every sheet on the phone, matches people by account number, phone or name (in any order), fills the template's own columns (bank codes, account numbers and phone numbers keep their leading zeros), adds a total, and tells you what was missing. The result is saved in Simrah Docs as `.xlsx`.

### Research
- **The title is asked once.** The topic from the research profile becomes the first project automatically, and a new project starts from "What is your research about?" (filled in from the profile) with the working title suggested from it.
- **A new Projects page.** Projects come first, as cards with each one's stage, progress, sources and words, Continue and Ask Simrah; search, filters and sorting when you have several; the other ways to start (draft, approved proposal) under one menu.
- **Each tool at its stage.** The Plan tab shows the tools for the project's stage (Idea, Proposal, Literature, Data, Analysis, Writing, Revision, Done), and you can look at another stage's tools; every tool is still in All research tools.
- **A stage stepper**, a two-column Plan on computers, and the sidebar title no longer covers "Home".
- **Tidier notes.** Simrah's notes are grouped (your paper section by section, from her tools, general, your own), and chat talk ("Sure! Here's…", "I hope this helps") is removed when they are filed or tidied.

### Simrah Next (off: Administration → Simrah Next → Make it live)
Built in and tested, but nobody except administrators sees any of it until the switch is flipped. Each part has its own switch too.
- Voice chat in English, Hausa, Yoruba, Igbo and Pidgin, a big hold-to-talk mic (swipe up to lock), and answers in Nigerian languages.
- Personalities (Friend, Teacher, Coach, Business adviser, Straight talk, Pidgin buddy), a data saver, and a daily wellbeing check-in.
- Simrah on WhatsApp as a full assistant (any question, voice notes, the trader's book, routines), once WhatsApp is set up.
- Memory people can see, edit and delete.
- Local knowledge as cards, without AI: the dollar rate, the weather, plus fuel prices, exam and NYSC dates, official notices and traffic notes kept by administrators.
- A trader's book in plain words ("sold 3 bags of rice for 45k", "Musa owes me 5k", "my profit this week"), with WhatsApp debt reminders and a CSV download.
- Routines in plain speech ("remind me every weekday at 6:30am to pray"), sent by notification and WhatsApp at the right local time.
- Airtime, data and electricity in the chat (Paystack, then VTpass; needs VTpass keys), and bank transfers (Paystack Transfers). Nothing is delivered until Paystack confirms the full amount, and a failed delivery is flagged for refund.
- Family accounts, day and week passes (and family passes), suggestion chips, rich reply cards, Snap anything, Personal admin starters, one + menu with everything, Ask Simrah links and share cards, and home-screen shortcuts (Ask, Talk, Snap).

## 2.63.5 — Pocket Simrah: choose the lighter or the smarter model

- Two sizes: **Smarter** (SmolLM2 360M, 386 MB, unchanged) and **Lighter and faster** (SmolLM2 135M, 145 MB, Apache-2.0). Administration → Simrah Work → Pocket Simrah downloads either or both to the server (the lighter one comes from the same Hugging Face source family; the address can be overridden with `POCKET_SMALL_MODEL_URL`).
- Learners pick on their phone in the Pocket Simrah sheet. The one that suits the phone is marked (the lighter one for 4 GB of memory or less, or when the browser doesn't say). They can switch size later; the other copy is freed.
- Phones that already downloaded the 386 MB model keep working with no new download.

## 2.63.4 — Pocket Simrah: shorter prompt, faster answers

- A shorter built-in instruction (about half the length) and fewer past turns, so the phone has far less to read before it starts answering; answers are capped at about three sentences.

## 2.63.3 — Pocket Simrah: no more "wllama has crashed" on 4 GB phones

- The model now runs with a smaller working memory (1024 tokens of context and small batches instead of 2048) so it fits phones with 4 GB.
- If the engine still crashes, Pocket Simrah restarts it once with an even smaller memory (512) and retries, instead of failing.

## 2.63.2 — Pocket Simrah: find out why, and a second way to ask

- **Try it now** in the Pocket Simrah sheet loads the saved model, asks it one question and shows the answer, or the exact step that failed (with the phone's details).
- A pocket failure in chat is no longer silent: a message says it couldn't answer and points to Try it now.
- If the model's built-in chat format fails or returns nothing, Pocket Simrah retries with the model's plain prompt format.

## 2.63.1 — More GitHub plugins install

- Plugins that keep their skills or commands deeper in the project (for example `plugins/<name>/skills/<skill>/SKILL.md` or `plugins/<name>/commands/*.md`) are now found and installed as playbooks. Previously these were refused as "nothing Simrah can use".

## 2.63.0 — GitHub plugins in Simrah Chat as well as Work

Plugins (added in 2.59 for Work only) now work in **Simrah Chat** too.

- **Chat uses plugins.** When a message fits an installed, switched-on plugin, its playbook is added to Simrah's instructions for that one message, and a matching plugin tool (run in the same locked-down process as in Work) gives the AI exact results to use. The answer shows *Used plugin: …*. Answers that used a plugin are never saved or shared with other people.
- **Where each plugin is used.** Every plugin has *Use in: Chat / Work* switches (both on by default) in Administration → Simrah Work.
- **Find plugins on GitHub.** *Find on GitHub* in the same page lists public projects tagged `simrah-plugin` or `claude-code-plugin` (by stars); *Use this one* fills in the address, then *Install from GitHub*. Installing is unchanged: administrator only, starts switched off, no npm, no install scripts.
- Playbook matching also recognises common word endings (invoice / invoices, write / writes).
- `GET /api/chat/plugins` lists what is active in Chat. Plugins stay controlled by *Use plugins* in the Work settings.

## 2.62.0 — Pocket Simrah: a small AI that runs on the learner's phone, hosted on your own server

A small language model (SmolLM2 360M, Apache-2.0) that runs **in the learner's browser**, with no GPU, no connection and no AI request. It costs your server nothing but the one-off download.

- **Administration → Simrah Work → Pocket Simrah.** One button, *Download the model to the server*, fetches the 386 MB model into `DATA_DIR/pocket/model.gguf` (progress shown; the file is checked to be a real GGUF). If your host blocks downloads, upload a `.gguf` file there by hand, named `model.gguf`. A switch turns it on for everyone; it can also be given to chosen people like any other feature (`pocketAi`, off by default).
- **For learners:** *Simrah mode → Pocket Simrah* downloads the model to the phone (asks before using mobile data), and keeps it. Then:
  - offline, or when the AI is switched off, short questions are answered on the phone ("Answered on your phone · no AI used");
  - optionally *Answer short questions on my phone first* saves the AI for harder jobs;
  - every pocket answer has *Ask the AI instead*.
  - Long, factual, current or multi-step requests (reports, slides, news, files, web) always go to the AI.
- **How it works.** `wllama` 4.0.0 (llama.cpp in WebAssembly, MIT) is in `public/vendor/wllama`; the phone engine is `public/js/pocket/engine.js`, the server side `src/pocket.js` and `src/routes/pocket.js` (`/api/pocket/status`, `/api/pocket/:version/model.gguf` with byte ranges so a cut-off download continues). The model address ends in `.gguf` and carries a version, as the loader requires; a new model is a new download.
- **Security policy:** `worker-src 'self' blob:` is added to the Content-Security-Policy (wllama starts its worker from an in-memory blob). Scripts are still limited to this site.
- **Limits, honestly:** it is a 360M-parameter model: fine for short answers and simple explanations, weak at rewrites, facts and long reasoning. Runs on the CPU in one thread (in testing on a server-class CPU in headless Chrome: about 3.6 s to the first word including loading the model, about 5 s for a two-sentence answer; real phones will vary and are likely slower). Needs a recent browser and roughly 3 GB of RAM.

## 2.61.1 — Writing on documents now uses as little AI as possible

- **A numbered list is continued with no AI at all.** For "add my name and signature as no. 4" on a clearly printed page, the phone reads the page itself (the free Tesseract reader already in the app, now giving every word its position: `readWordsOnPhone` in `ocr.js`), finds rows 1, 2, 3, continues the spacing, and puts the name and signature in their columns (`public/js/docs/localplan.js`). Cost: nothing, and it works offline once the reader is downloaded. If the page is too unclear (handwritten rows, a tilted photo, no SIGN heading) it says nothing and the AI looks at the page as before.
- **One AI request, not two.** The "look over the result" request is now off by default (`check` in `editDocument`); the phone shows the result and you can ask for corrections.
- **Smaller requests.** Page pictures are sent at 1200 px, and a many-page PDF sends only its first and last page unless you name a page.
- **Names**: "ALIYU YAKUBU" is always written as "Aliyu Yakubu" (first letters only in capitals) unless it is already mixed case.

## 2.61.0 — Simrah writes on your documents, and Work can see pictures

Simrah can now do what a careful assistant with a pen does: look at a document, work out where things go, write them in and check the result.

- **Write on a PDF or photo from the chat.** Attach the document (and, if you like, a photo of your signature) and say what to add: *"Add my name and signature as no. 4, in handwriting"*, *"tick Yes in question 3"*, *"put today's date and sign at the bottom"*, *"stamp APPROVED beside the total"*.
  - The phone turns the pages into pictures with a faint measuring grid. Simrah's AI reads the page (numbered lists, name and signature columns, date lines, boxes) and describes each edit. The phone writes the edits into the file. Only page pictures are sent; the file stays on the phone (`POST /api/docs/plan-edits`, `public/js/docs/editplan.js`, `public/js/docs/docedit.js`).
  - **Handwriting that looks hand-written**: names are written in a handwriting font (Caveat, SIL OFL, `public/fonts/simrah-hand-caveat.woff2`). Each letter is slightly uneven, the same way every time, in blue-black ink. Ask for *print* and it types instead.
  - **Your signature**: from a photo you attach (the paper is removed, leaving only the ink), else your default saved signature, else Simrah asks you to sign once.
  - **She checks her work**: Simrah looks at the result once and corrects anything out of place before you see it.
  - **Corrections redo it from your original**: *"move the signature a little to the right"*, *"make the name smaller"*, *"use black ink"*. The edited copy is never written over.
  - Works in Chat and Work mode. Needs a connection and the AI. Costs two AI requests (the plan and the check); a correction costs two more.
- **PDF reader → Ask Simrah** does the same on the page you're looking at. The edits land as marks you can undo, move or delete before saving. A new chip: *Add my name & signature*.
- **Work looks at pictures.** Photos you attach, and scanned PDFs with no text (their first three pages), are shown to the AI as pictures, instead of being left out with a note.

## 2.60.0 — Live AI usage for the administrator, and Simrah's research notes filed section by section

- **Live AI usage (Administration → Live AI usage).** See who is using the AI right now and for what: the calls running at this moment with a running timer, every finished call as it happens, and totals for the last 15 minutes to 30 days: calls, failures, tokens, estimated cost in naira, people and calls a minute, with a small chart of the last 30 minutes. Break it down **by person** (open a person to see each task they used, its calls, tokens and cost, or show only their calls in the feed) and **by task** (how many people used it, average speed, cost). Cost is estimated from the model's price; a model with no price shows as unpriced rather than as zero. It updates by itself (a live connection, with a refresh fallback) and stops listening when you leave the page. Only an administrator can open it. The record is still the AI usage table; the live view is in memory only and never keeps a call that did not report back.
- **Research notes are now section by section, with no overlap.** Before, every note Simrah saved was a new "Note from Simrah", a saved tool result was a new item named after the tool, and "Intro" and "Introduction" were two sections; saving the same thing twice gave two copies. Now:
  - A note belongs to **one place**: a section of the paper ("Notes on Methodology"), a research tool ("Search strategy") or "General notes". There is one note for each place. A new note is merged into it and anything already written there is left out. Each entry keeps what it was about in bold at its top.
  - A tool's note holds the tool's latest result; running the tool again updates it instead of adding another.
  - **Sections are found by what they are**: "Intro", "Introduction" and "Background" are one section; new text is merged into it and repeated paragraphs are dropped. Text that holds several sections (for example a whole draft) is filed section by section, each to its own place in Write, while a section with sub-headings inside stays whole.
  - Simrah reads the notes as well as the sections before she writes (`get_project`), and her instructions now say it: one note per place, one section per call, never the same text as a note and a section.
  - On the Plan page the notes are one card per place, in paper order, with the place shown on each card.
  - **Move to Write** now moves the note into its section (merging into the section if it exists) instead of copying it and leaving the note behind.
  - **Tidy my notes** appears when older notes overlap: Simrah's notes come to one per place, repeats go, everything written is kept, and your own notes are never touched. Tidying twice changes nothing.
- Fixed: Simrah's "Lit review" and "Intro" section names are recognised in Write too.

## 2.59.1 — Work builds Excel, Word and PowerPoint files; a calmer Work screen; 16 more built-in tools

- **Work now makes files.** "Develop a finance workbook for Haidar IT Solutions in Excel" gives a real workbook, built with no AI: Dashboard, Income, Expenses, Monthly P&L, Budget and Settings, with working formulas (VAT, totals by month, budget against actual, unpaid invoices, cash position). Fifteen ready templates: finance, budget, invoice, expense tracker, sales record, stock control, loan schedule, savings plan, timetable, class results, attendance, payroll, cash flow, break-even and task tracker. They read the name ("for Haidar IT Solutions") and any figures you give ("500000 at 10% for 12 months").
- **Anything else, one AI request.** For a workbook, Word document or slide deck that no template covers, the AI describes the file and Simrah builds it. Spreadsheet formulas are checked with Simrah Sheets' own calculator; if any would show an error the AI is asked once to fix them, and any cell still wrong is left empty rather than showing #REF!.
- **Files open like any other.** Each file is saved in Simrah Docs (Open, Download, Email, Share) and several files can come from one message.
- **A calmer, ChatGPT-style Work screen.** While Simrah works there is one live panel with a progress bar and a step for each task. When it finishes it folds into a single line, "Worked for 3s · 3 tasks · no AI used", that opens to show the steps. The Chat / Work / Unrestricted row above the message box is gone: tap **Simrah** in the header to choose the mode (the header shows "Online · Work"). The message box says "Message Simrah" in every mode.
- **16 more built-in tools, all free:** Excel from a template, text to a Word document, CSV or JSON to Excel, numbers in words (with naira and kobo), Roman numerals, binary and hex, GPA and CGPA (5 and 4 point scales), age from a birth date, time zones, colour converter with contrast check, common words and readability, lorem ipsum, Unix timestamps, split a bill, savings goals, break-even, return on investment and loan repayment schedules.
- Plain chat also understands "develop a … workbook" and "put together a … spreadsheet" now.
- Fixed: a message with one job per line ("what is 15% of 2400 / sha256 of hello / …") was treated as one task.

## 2.59.0 — Simrah Work, plugins from GitHub, and Unrestricted chat (both off by default)

- **Work mode in Simrah Chat**, like the "work" modes in ChatGPT and Claude. Send several jobs in one message (a list, separate lines, "and then…") and Simrah splits them, runs them at the same time and answers each one under its own heading. A job that points back ("make it shorter", "the total") waits for the one before it.
- **Less AI, by design.** Every job goes to the cheapest thing that can do it: a built-in tool (calculator, percentages, statistics, unit and currency-free conversions, dates, loans and savings, text counts and clean-up, JSON/CSV, extracting emails and numbers, UUIDs, passwords, hashes, dice), then a plugin tool, then the free sources (encyclopedia, news, saved answers), and the AI only for what is left. The jobs the AI must do are sent in one request, and a single job may use a few tool rounds. A per-person daily allowance for AI requests applies. Each Work answer shows what was done without the AI.
- **Plugins from GitHub** (Administration → Simrah Work). Install `owner/repo` or `owner/repo@version`. A project with a `simrah-plugin.json` adds tools (small Node.js scripts); a project with `SKILL.md` files or a `commands` folder adds playbooks (Markdown procedures Simrah follows). No npm install, no install scripts. New and updated plugins start switched off. Tools run in a locked-down Node process (own folder read-only, no writing, no child programs, no environment keys, a time limit, files checked against their hashes before every run).
- **Unrestricted chat.** Like Simrah Research, but for chat: no daily message cap, no plan limits on files or web search, no blocked-topic list, no short-answer rule; much longer memory of the conversation, up to 10 attachments, the main model and long answers, plus the person's own account context. Simrah's own safety rules and your monthly AI budget cap still apply.
- **Both are off for everyone until an administrator switches them on**: for everyone, or per person from Administration → Simrah Work (or a person's Access page) with Default / On / Off. Administrators always have both. Every switch is written to the activity log.
- Administration → Simrah Work also has the Work limits (tasks per message, tasks at once, tool rounds, daily AI requests), batching and free-first switches, a switch to forbid GitHub installs, 30-day usage (tasks done without the AI, AI requests saved) and the list of built-in tools.
- Note for plugin tools: Node.js 22 has no way to block a plugin's internet use. The page says so, and warns when a plugin declares that it needs the internet. Node.js 22.13 or newer is needed for plugin tools; without it they are refused and playbooks still work.

## 2.58.0 — Favourites widget, and Simrah's portrait as the Chat icon

- **Favourites widget.** Create it from Profile → Favourites widget, or Apps → Favourites widget: choose up to 12 apps (the same ones you pin in Apps). It appears as a small see-through icon on the edge of your screen. Tap it for a tray of your apps, drag it along the edge or to the other side, and remove it any time. It hides inside the chat.
- **The floating Chat button is now Simrah's portrait**: see-through, gently breathing and drifting with a soft glow, one tap back to the chat from any screen. Motion is switched off for people who asked their phone for reduced motion.

## 2.57.1 — Dark mode fix for the new Home, clearer header

- The new Home's app rows, chips and the "More" box were white with pale text in dark mode, so names and descriptions were unreadable. They now follow the app's colours in light and dark.
- The phone header is nearly opaque, so page content no longer shows through behind the title when you scroll.

## 2.57.0 — Simrah Chat no longer mixes topics

- **Cause:** every message sent the titles of your other chats to the AI (and older turns of this one), so a chat titled "Calling Chef Simrah" leaked into a new request about AI monetisation, including the deck's name.
- Other chats' titles are now sent only when you point at them ("in our other chat", "earlier", "last time"…).
- A message that starts a new subject ("create slides on…") is sent on its own, without earlier turns; follow-ups ("more detail", "that", "now…") still carry the thread.
- The older-turns summary is labelled background-only, and the chat rules now say: answer the latest message on its own subject and never carry names or titles over from an earlier topic.
- Word/PDF files made from an answer are named after the answer, not the chat's first message.

## 2.56.0 — Simrah Chat: converting files, detailed slides, correct titles

Fixes from a real chat where "Convert ppt to PDF" was answered with "type it plainly", "give me the above slides in detailed" just re-laid-out the old slides, and the new deck was named "Calling Chef Simrah" (the chat's first words).

- **"Convert ppt to PDF" now works** on the Word, Slides or Sheets file Simrah made in the chat: to PDF (a slide deck becomes one slide per page), Word or PowerPoint, on the phone, with no AI. The result is a file card with Open, Download, Email and Share. Slide decks also get a PDF option in the Download or send sheet.
- **"Slides in detail"** (detailed, in depth, expand, elaborate…) now asks the AI to expand the outline into 8–12 detailed slides with full speaker notes, instead of only reformatting the last answer.
- **Decks and documents made from an answer are named after that answer** ("Slide 1: Monetising AI in Northern Nigeria" gives a deck called Monetising AI in Northern Nigeria), not after the chat's first message.

## 2.55.0 — The Simrah template for chat documents, and email from Share

- **Simrah template or none.** Documents Simrah makes in chat (Word and PDF from an answer, Writer files as Word or PDF, slide decks as PowerPoint) now open a "Download or send" sheet with a Look switch: **Simrah template** (a teal cover band with the name, title and date, teal headings, "Prepared with Simrah" and page numbers) or **No template** for a plain file. Your choice is remembered. Spreadsheets have no template.
- **Download, Share or Email** on every format in that sheet. Email sends the file to your own address.
- **Share in chat now offers "Send to my email"** (as a Word document), plus download as a file, share the text and copy. It shows on every answer, not only on phones that can share.
- Files Simrah makes from your own files (scans to PDF, PDF to Word, compress and convert) get an Email button; they are not templated because they are your content.

## 2.54.1 — Business mobile: the navigation tray no longer jumps

- Every tap on the Business (and Research) tray slid the whole page in, and that slide briefly made the tray part of the page, so it dropped to the end of the page and snapped back. Those pages now change without the slide, and the tray stays still.
- The floating Chat button is hidden in Business, which already has its own Chat button and Simrah bubble.

## 2.54.0 — New mobile header, modern chat icon, floating Chat button

- **Mobile header redesigned for everyone**: a frosted bar with Simrah's ringed portrait and a two-line name, round tonal buttons (crown for Plans, bell with an unread badge, profile picture), a tonal back button and bold title on inner pages. Help and Sign out live in Profile on phones. The same look for students, professionals, business, research and administrators.
- **Modern chat icon**: a rounded bubble with three dots, used everywhere the chat icon appears (bar, buttons, menus).
- **Floating Chat button** on phones outside Simrah Chat, like the administrator's shield: one tap back to the chat from any screen (it follows your environment: main, research or business). It hides inside the chat and in full-screen tools, and the administrator's shield sits just above it. The old Chat button in the header is gone.

## 2.53.0 — A Home for every kind of person, and "Send to my email" everywhere

- **Home replaces Grow in the bar.** `/home` is a new mobile-first home with a different layout for secondary students, university/college students, working professionals, general users and administrators (researchers and business owners keep their own Home inside their workspaces). Each has the ask box, four "Start here" cards, and the apps for that person in named groups with filter chips; everything else sits under "More". `/grow` now opens Home; the Grow tools stay in Apps and under Home.
- **Administrator home**: a control-room home with live counts (users, open support, waiting approvals) and shortcuts to Administration, Live, Support, Apps and features, Home screen, Customize, Modules, Library, Research, Business, Developer.
- **Send to my email on every save and export.** After any file Simrah downloads or saves (Docs, Writer, Sheets, Slides, PDF tools, scans, reports and more), a small "Send to my email" chip appears for a few seconds; tapping it emails that file to your own address. Docs' Save or share sheet has an explicit "Send to my email" button. Profile has a switch to turn the offer off. The server now also accepts RTF, old Office, OpenDocument, calendar, contact, WebP and GIF files.

## 2.52.2 — Arewa24 says where to watch; the Hausa stations move into a drawer

- **Arewa24** now opens its official "How to watch" page first, and its card lists where the live channel is shown, from that page: free on Eutelsat satellite, DStv 261, GOtv 101, StarTimes 138 and Canal+ 285. It also links the Android and iPhone on-demand apps. Arewa24 has no free web stream, so it opens its official pages rather than playing inside Simrah.
- **The Hausa and Arewa stations are in a drawer** at the top of Live TV (Arewa24, Saira Movies, Algaita TV, BBC, VOA and DW Hausa). It is closed so the channels come first, and opens by itself from the Hausa & Arewa TV tile on Home and in Apps.

## 2.52.1 — More Hausa channels in the Hausa filter

- The **Hausa** filter in Live TV now also finds **Yobe TV** (the Yobe state station, which has an open stream) and the northern stations that broadcast in Hausa (ARTV Kano, KTTV, BRTV, TV Taraba, NTA Kano, NTA Kaduna, Mahanga TV), so they appear as soon as the open directory lists a stream for them. It already found HMTV, Dounia TV, Tal TV and Tele Sahel by language.

## 2.52.0 — Hausa TV, live sports for every league, and a new home

- **Hausa & Arewa TV** at the top of Live TV: **Arewa24**, **Saira Movies** and **Algaita TV**, plus BBC Hausa, VOA Hausa and DW Hausa. These open each channel's official pages (website, YouTube, Arewa24's on-demand app). A search found no open live stream that a browser can play for the first three, so they link out rather than play inside Simrah; if you get an official stream address, add it as a Simrah pick and it plays in the player. A new **Hausa** filter also shows any Hausa channel that does have an open stream.
- **A Sports tab in the player.** Live sports channels with filters for football, basketball, American football, cricket, rugby, motorsport, tennis, boxing and MMA, golf, and Olympics and more (with counts), and favourites.
- **A directory of leagues and competitions**: the Premier League, EFL, La Liga, Serie A, Bundesliga, Ligue 1, Eredivisie, Liga Portugal, the Scottish Premiership, the Champions and Europa Leagues, UEFA.tv, CAF (AFCON and the CAF Champions League), FIFA+ and the World Cup, the NPFL, the South African and Saudi leagues, MLS, CONMEBOL and AFC, then the NBA, WNBA, EuroLeague, BAL, NFL, ICC, IPL, rugby, Formula 1, MotoGP, WRC, tennis, UFC, DAZN, golf and the Olympics, each with its official page; and four live-score sites for every league. Live matches are free only where the broadcaster allows it in your country.
- **Administration → Live → Media** can add your own official links (Hausa shelf or any sport).
- **The home page is rebuilt**: ask Simrah with quick things to try, a **Watch and listen** showcase (Live TV, Hausa & Arewa TV, Live sports, Radio, Player, Open a document), your tools, what you were working on, and **Everything Simrah can do**: every tool and feature in its category with a search. The visitors' page lists Live TV, sports and radio, and the document reader.
- Apps and its search know the new entries (arewa, saira, algaita, hausa, kannywood, football, leagues, nba, cricket, f1, boxing and more).

## 2.51.4 — Docs use far less AI

- **Summary, Key details and Deadlines are worked out on the phone first**: free and instant. A new "Improve with Simrah AI" button asks the AI when you want its fuller answer. They used to call the AI every time you were online, even though the phone could do them.
- **The AI reading jobs run on the cheaper fast model with no hidden thinking**: summary, explain, questions, tables, details, deadlines and tidy-up (set `AI_FAST_MODEL`). Translate, Writer, Slides and Sheets help keep the main model. If the fast model can't read a page picture, the main model is used.
- **Reading a page by AI returns plain text** instead of JSON wrapped around the text, so an answer that broke the JSON is no longer paid for twice. The title comes from the page's first heading.
- **"Tidy it up" is plain text and capped** near the size of the text sent, instead of up to 6,000 tokens.
- **Saying no to the free phone reader is no longer for ever.** Declining, or closing the question, is forgotten after three days (an old permanent "no" is asked again), so scans don't quietly keep going to the AI.
- **You are told which reader was used**, for example "2 pages read on your phone, 1 read by Simrah's AI", and what to do to use less AI.
- Hidden "thinking" on Gemini models is set by the server (`AI_THINKING_BUDGET=0` where the model allows it); Simrah can only turn it down on models that take a reasoning-effort setting.

## 2.51.3 — The phone scanner: whole page, quick delete, clean scans

- **Delete works, and at once.** The "Delete this page?" question opened behind the page editor, so the button seemed to do nothing. It now shows on top (as do messages), and the page goes as soon as you confirm; the pictures are cleared in the background. Deleting several pages from the grid is instant too.
- **Cropping shows the whole page.** The editor now sizes the photo to fit the space on any phone, with room round it so all four corner handles can be reached; nothing is cut off at the bottom. The top bar stays on one row on small phones, so the page gets the room.
- **Edges are kept.** The detected page outline is pushed out slightly, so the paper's own edge and margin text are not trimmed. "Find the page" and photos chosen from the gallery do the same.
- **A much better default clean-up (Auto).** Shadows, a yellow lamp and grey paper are measured in small patches and removed, so the paper comes out white everywhere; text is darker and crisper (a light sharpen); pen colours and stamps keep their colour. Black & white no longer turns shadows into black bars. Vivid colour and Grey use the same engine.
- **Sharper captures.** The camera asks for a higher resolution, and waits a little longer for the phone's full-quality photo.

## 2.51.2 — The player is easy to find in Apps

- **Apps now opens with "Watch, listen & open"**: Simrah Player, Live TV, Radio and Open a document, each one tap away (Live TV and Radio open the player on that tab). They were listed under "Your studies", where they were easy to miss.
- **Search finds them by what people type**: tv, football, soccer, sports, music, video, movies, radio, fm, pdf, word, excel, powerpoint and more.
- The "All Simrah features" drawer (Business and Research) has the same section first.

## 2.51.1 — Phone-friendly player and reader, auto-rotate, a message queue in Simrah Chat

- **Simrah Chat message queue.** You no longer wait for Simrah to finish: type and send while she answers and your messages wait in line above the box ("2 messages waiting"). They send one after another, in order, as each answer finishes. Edit (puts it back in the box) or remove any waiting message, or Clear them all. The stop button shows when the box is empty; once you start typing, the button adds to the queue.
- **Player full screen that turns with the video.** Full screen hides the browser bars and locks the phone sideways for a wide video (upright for a tall one), then unlocks when you leave. A Rotate button in full screen turns it the other way if your phone's auto-rotate is off. Swipe down to leave full screen.
- **Auto-rotate.** Turning the phone sideways while a video plays fills the screen; turning it upright brings the page back. It can be switched off in the player's More menu ("Full screen when I turn the phone").
- **Phone layout for the player.** The video runs edge to edge and stays pinned at the top while you browse channels; bigger 44 px buttons; speed, subtitles, repeat and picture-in-picture fold into one More menu (they come back on the bar when the phone is sideways); menus open full width at the bottom; the row never runs off the screen.
- **Phone layout for the reader.** Full-width action buttons, a scrolling formatting bar, the outline hidden on small screens, a full-width page, larger spreadsheet cells and slide controls; presenting slides turns the phone sideways.
- Fixed: an answer with no text could stop Simrah Chat drawing the conversation.

## 2.51.0 — Simrah Player, a real document reader, Simrah as your default app

- **Simrah Player** (`/player`, in Apps, the Study tray and Docs' neighbours). One player for videos, music and pictures from the phone or computer: Open files, Open a folder or drop them in. Seek bar showing what has loaded, ±10 s and double-tap the sides, speed 0.5×–2×, repeat (one / all), shuffle, picture-in-picture, full screen (turns sideways on phones), keyboard keys, subtitles (.srt or .vtt, picked up automatically when they share the video's name), carries on where each file stopped, lock-screen controls, a sound visualiser for music, and a picture viewer with swipe, pinch/wheel zoom, rotate and slideshow. Nothing is uploaded.
- **Free live TV.** News, sports, documentary, kids, education, music, movies, faith and more, from channels that broadcasters stream openly (free-to-air and official web streams, via the public iptv-org directory). Nigeria and Africa first, country filter, search and ★ favourites. Only https streams that play in a browser are listed; adult channels and channels removed at a rights holder's request are left out. Free football appears only when a free-to-air broadcaster carries the match; the Sports tab says so.
- **Quality you choose.** Auto, any of the stream's own qualities (1080p, 720p, 480p…), or Data saver (the default when the data saver is on), remembered for next time; channels with several links can switch link from the same menu.
- **Free radio** from radio-browser.info: Nigeria by default, News, Talk, Sports, Afrobeats, Gospel, Islamic, Qur'an, Hausa, Yoruba, Igbo and more.
- **Keeps playing around the app.** Leave the player and a small bar at the bottom carries on (pause, stop, tap to return).
- **Administration → Live → Apps & plans → Simrah Player channels:** add your own channels ("Simrah picks", shown first), hide any channel, refresh the list. The player and the reader can be switched off or limited to plans like any other app.
- **Document reader** (`/open`). Opens a document as what it is instead of turning it into page pictures. It reads the file's first bytes to tell the type, even with the wrong name: Word/ODT/RTF/HTML/EPUB/old .doc open as a clean page with an outline, word count, text size and editing (headings, bold, italic, underline, lists, undo); Excel/ODS/CSV/TSV/old .xls open as a grid with sheet tabs, formulas worked out and a formula bar; PowerPoint/ODP/old .ppt open as slides with thumbnails, Present mode and editing; text, Markdown (with preview), JSON and code open in an editor; PDFs go to Simrah PDF; videos, music and pictures go to the player.
- **Save on the device.** Save writes straight back to the same file when Simrah was given it with "Open with" (or after you chose where to save once); otherwise it asks where to save, or downloads. Save a copy offers Word, text, Markdown, web page, Excel or CSV. Ctrl/Cmd+S saves. Recent files stay on the device. "Open in Simrah Office" continues in Writer, Sheets or Slides.
- **Simrah as the default app.** Installed Simrah now registers as a handler for documents (PDF, Word, Excel, PowerPoint, OpenDocument, RTF, EPUB, text, CSV, Markdown, JSON) and for videos, music and pictures, so it appears under "Open with" on computers, and in the phone's Share sheet. Simrah PDF, the player and the reader receive the files.
- **"Simrah is working" everywhere.** The working animation now also shows for Simrah's AI in My Deen, Usrah exams, Chef Simrah, Simrah Law, Identify, Coding Studio, 3D Lab, Study Lab, Gizmo, the encyclopedia, lessons (bites, challenges, translations, teach-back), quizzes, career tools, Know Me, the timetable and promotion mocks, with words that suit each place.
- Security policy: pictures and network requests may now use any https address (channel logos and streams); scripts, frames and styles stay locked to Simrah.

## 2.50.3 — Previews in Simrah Chat

- **Simrah Chat now shows what was made and what you sent.** A picture you attach appears in your message, and a picture Simrah makes or edits (resize, compress, brightness, scan and so on) appears in her reply, above Save and Share. Tap either to enlarge. Text, Markdown and CSV files show their first lines. PDFs and Office files keep the file card with Open and Save.

## 2.50.2 — Skill Hub search text is visible

- **What you typed in the Skill Hub search box was white on white.** The box took the colour of the orange banner. It is now dark text, with a grey hint.

## 2.50.1 — Skill Hub fits the phone

- **Skill Hub cards were squeezed into three clipped columns and ran off the screen.** Its style names clashed with the share sheet's (`sh-grid`), which forced three narrow columns. Skill Hub now has its own names, one column on a phone and more on wider screens, and nothing is wider than the screen.

## 2.50.0 — Paper cleaner, every export, Grow for students, Skill Hub

- **Paper cleaner (research).** A cleaning engine now sits behind Paper preview and every export. It removes Simrah's placeholders ("Not in the proposal yet…"), her notes and "you/your" advice paragraphs (including "supervisory notes" lists and notes about sources), empty headings, repeated paragraphs and repeated sections (the "(from Simrah)" copies), joins two copies of one section, puts the sections in paper order (Abstract, Chapter One to Five, References) and drops repeated references. Text you wrote yourself is never removed as a "note". Paper preview shows what it did, with **Apply to my sections** to save the clean version and the Critique, Natural voice and Plagiarism checks one tap away. It also runs when a Simrah section is filed into the paper, and when a whole-paper draft is split (sections that already exist are added to, not copied). New proposals no longer contain the placeholder text.
- **Export in every research tool:** Word, PDF, Markdown and text on every tool result (Critique, Natural voice, Plagiarism, Gap analysis and all Simrah tools), **PowerPoint (.pptx)** for the slides tool and a **JPG picture** for the poster tool, both built on the device.
- **Send to mail:** every export, and the paper export, can be emailed to your own address in the chosen format (8 MB, 10 a day).
- **Admin: daily AI allowance.** Live → People shows a person's AI use today and lets you add extra questions and chat messages for 7, 30 or 90 days or until removed. Live → Apps & plans sets the daily questions and chat messages for each plan.
- **Students (secondary school, university, college):** Grow replaces Library in the main navigation (the Library is in Apps and on Grow). Each has its own Grow home, built from the tools students need.
- **My Path retired.** Its useful parts are pages of their own, reached from Grow: Career toolkit, CGPA planner, Jobs and internships, AI-proof plan, AI-smart lessons, Certifications, My goal and the Daily AI brief. The duplicate CV builder (CV Studio does it), the overview page and the repeated link cards were dropped. Old My Path links go to the right page.
- **Skill Hub (new app):** 52 hand-picked free ways to learn a skill across 11 categories (with Nigeria-specific ones), filters for cost and Nigeria, a saved list, and live search of open catalogues: ESCO (the EU skills taxonomy), Coursera's public catalogue and Wikiversity. No keys and no AI. Can be switched off or limited to plans in Live.

## 2.49.1 — The new logo for Google

- **The portrait logo now has the standard site icon files.** Google showed an old "S" icon because it keeps its own copy of a site's icon and asks for `/favicon.ico` first, which Simrah did not have. Added `/favicon.ico` (16 to 256 px) and 48, 96 and 192 px icons (sizes Google accepts), all from the portrait, linked on the app and on every feature and course page.
- **Search engines check** now includes the site icon.

## 2.49.0 — Live control, no more research "500", clean chat replies, plans enforced

- **Administration → Live** (also first in the shield shortcut on every page). It refreshes every 8 seconds and is built for a phone.
  - **Now:** who is online, sign-ups, AI calls and failures this hour and today, AI spend, the models in use (and any the key can't use), the last AI failure, the busiest AI tasks, long jobs still running, server errors (no log file needed), what needs attention, and who is online with their plan.
  - **Controls:** maintenance, pause all AI, pause sign-ups, resume AI, update everyone now, sign everyone out, message everyone.
  - **Apps & plans:** switch any part of the app on or off for everyone, and tap the plans that include it.
  - **People:** find anyone, then set their plan, give or remove unlimited, sign them out or pause them.
  - **Search engines:** the five steps, done in the app.
    - Set the site address (study.haidar.com.ng) and paste the Google and Bing codes; pasting the whole tag works.
    - Submit every page now through IndexNow (Bing, Yandex and partners).
    - Add your social profiles.
    - Run a live check of robots.txt, the sitemap, the canonical address, structured data and the verification tags.
- **Research tools no longer fail with "500".** Long research jobs (proposal, review, chapters) ran longer than the web host allows, and the host answered "500".
  - A request still busy after 25 seconds is now handed off: the server keeps working and the app collects the answer when it's ready (up to 20 minutes). This covers every slow AI tool, not only Research.
  - The research chat stream sends a heartbeat every 15 seconds so the host doesn't drop it.
  - A model with a smaller output limit is retried with a smaller budget instead of failing.
- **Simrah Chat no longer shows "backend language".** The hidden notes after a reply are removed however the model wrote the marker (`<<<META`, `<<META`, `META:`, a JSON block or bare JSON). So are reasoning blocks (`<think>`), tool-call tags, "[Done with a phone tool]" notes and tool-result echoes, both while streaming and in the final reply.
- **Research chat agent.** Its last turn always gives a proper reply instead of "Done.". If the AI stops midway, it reports what it already did (papers added, sections written) instead of an error.
- **Plans are enforced.**
  - Each part of the app can be limited to chosen plans. The server enforces it, and a learner whose plan doesn't include something gets "CV Studio is part of Professional and Teams & Institutions. See Plans to upgrade." instead of "switched off".
  - The chat tool level is now checked on the server too: Word and Excel files need level 2, presentations and pictures level 3.
  - Plan rules apply while learners pay. The pilot, administrators, unlimited and sponsored learners are not held back, and a learner's own access always wins.
- **AI usage is consistent.** Every task has a readable name in the right group. Lesson key ideas and the answers to past questions now show under Learning, companion chat under Simrah Chat, and no raw keys are shown.

## 2.48.0 — Simrah can be found in search

Simrah was a single-page app: every address showed the same title, nothing told search engines what to read, and no page could be read without running the app. Search engines therefore had almost nothing to index.

- **robots.txt and sitemap.xml.** `/robots.txt` lets search engines read the public pages, keeps out the API, administration and private screens, and points to `/sitemap.xml`. The sitemap lists the home page, every feature page, the course library and every listed course, each with the date it last changed.
- **A page for every feature: `/features`.** There are 24 pages, readable without JavaScript, for Simrah Chat, WAEC/NECO/JAMB, Find my course, Notes to lessons, Quick Solve, Past questions, Docs and PDF, Writer/Sheets/Slides, CV Studio, Promotion exams, Certifications, Research, Business, Medical Desk, Law, My Deen, the Qur'an, the Islamic Library, Translate, Image and Video Studio, Coding Studio, Gizmo and Career. Each page has its own title, description, keywords, what it does, common questions and related features. The index has a search box.
- **The course library is public: `/courses`.** Every listed course gets its own page at `/courses/<id>/<name>`, showing its lessons with short summaries and an "Add this course free" button.
- **Structured data for Google.**
  - Every page describes Simrah as an Organization, with the logo and Haidar IT Solutions as the parent organisation.
  - The home page also has WebSite (with a site search box) and SoftwareApplication (EducationalApplication, free, NGN).
  - Feature pages have FAQPage and BreadcrumbList, and course pages have Course.
- **The app's own pages.**
  - `/`, `/join`, `/login`, `/install`, `/plans`, `/support`, `/privacy` and `/guide` each get their own title, description and canonical address.
  - Signed-in screens are marked `noindex`.
  - The home page carries a plain list of features and links for crawlers.
- **Logo and icons.** The 192 px and 512 px icons are linked, and the portrait logo is in the structured data and the sitemap.
- **Landing page links.** The landing page links to the feature pages and free courses.
- **Search engine verification.** Google Search Console and Bing verification codes are read from `GOOGLE_SITE_VERIFICATION` and `BING_SITE_VERIFICATION`, or from the `seo` setting. Pasting the whole `<meta>` tag works.
- **Offline cache.** The offline worker never caches these public pages as the app.

## 2.47.0 — Research plans count, lessons work again, a new course page and Grow, pictures in lessons

- **Researchers' own plan now counts.** A researcher with a research plan (Scholar, Postgraduate, Faculty) or a research trial is no longer treated as "Starter" with 5 questions a day. Their plan's name shows, and their research plan's daily requests are their daily questions, in the research chat and everywhere else.
- **Lesson writing no longer fails on a model the key can't use.** "Writing lessons" had failed 474 of 492 times because the main model (`muse-spark-1.3-contributor`) answered 404 "model not found". Such a model is now set aside for six hours and the next configured model (fast, then Quick Solve) answers instead. Administrators get one alert naming the missing model.
- **Old lesson writing cancelled.** On the first start of this version, every queued, running or paused lesson build, upgrade and rewrite is cancelled once. Finished lessons stay.
- **Flashcards removed** from the course page (both tool trays), the course header ("cards due"), the Today chips and the daily plan. Their notifications are gone too: the red number on Apps, Library and Study records, the "N flashcards are ready" push, the exam-day and study-reminder lines, and Simrah's "review N flashcards" suggestion.
- **The course page, redesigned:**
  - A coloured cover with the course type, title, progress ring and a mastery bar (mastered, familiar, learning, new).
  - A white "Continue" card for the next lesson, with the Exam date, Offline, Library and Settings chips under it.
  - A sticky section bar to jump between Practise, Lessons and Videos.
  - The practice tools in a 4-column tray on phones (6 on wider screens), and lessons as cards that wrap long titles.
- **Grow, redesigned:**
  - A decorated hero with Simrah's portrait and the ask bar, then the course to continue (with a progress bar).
  - Four spotlight cards: Promotion exams, Certifications, CV Studio and Library.
  - A sticky filter for your work apps (All · At work · Career · Office), app cards with their descriptions, and All Simrah apps at the end.
- **Pictures in lessons:**
  - Every lesson shows up to three real diagrams or illustrations from Wikimedia Commons, under Simrah's own diagram, each with its author and licence. They are found through the matching Wikipedia article. No AI is used.
  - The lookup starts while a new lesson is being written, and one lookup per lesson title is shared by everyone for 30 days.
  - An administrator can switch it off with the `lessonPictures` feature.
- **Research AI thinks longer and sees more:**
  - High reasoning effort for every task except quick edits, and answers about 1.75 times longer (at least 3,000 tokens).
  - Research calls through OpenRouter get 16,000 tokens of thinking room and up to five or six minutes; on the main AI they get three times the usual time.
  - More context in each request:
    - Library abstracts are 1,000 characters each (was 450), and up to 24,000 characters of library (was 9,000).
    - The last 20 messages of the chat, each up to 6,000 characters.
    - 16,000 characters of matching passages from your papers (was 7,000), and 30,000 for "Ask your papers".
    - Chat answers up to 6,000 tokens (was 2,600).
- **Deen: The Islamic Library card** is readable again inside Research and Business: white title, light subtitle, gold Arabic.
- **Library page on phones:** no more sideways scrolling. "Jump back in" and overall progress fit the card, the greeting no longer overlaps "Continue learning", and "Open course" is readable on the green card.

## 2.46.0 — Library dashboard, a tray that stays out of the way, chat first everywhere

- **Library is now a dashboard.** A continue-learning card, three numbers (courses, lessons learned, courses completed), four quick actions, your courses, and on wider screens a side column with overall progress and the courses to jump back into. Flashcards ("cards due", "to revise", "N due", "Most due") and the day streak are gone from it.
- **Research tray no longer covers the page.** On phones it is a docked bar along the bottom, the page leaves room beneath it, and drawers and forms open above it (the Plan form was hidden behind it before).
- **Research tabs are now Chat, Projects, Docs, Tools and Profile.** Apps moved into Tools (All Simrah apps is the first tile under Simrah apps). Profile opens the research (study) profile: field, level, deadline and how Simrah helps.
- **Chat is the first screen for everyone, in every environment, on phones and computers.** Anyone who already chose the classic app keeps their choice.
- **Find my courses: the separate "By course code" form is gone.** The course code is now an optional box inside "By course of study". Type a code and Simrah finds that one course; leave it empty and she lists the whole semester. Flashcards are no longer mentioned on that page.
- The AI-spend list in Administration is readable again (dark text on its white cards).

## 2.45.3 — Update everyone now

- **Administration → Control → Force update → "Update everyone now"** puts every phone on the newest version immediately.
  - **Apps open on a screen** switch within a few seconds. They show "Updating Simrah · Version …", then reload onto the new version. Before, it could take 5 to 15 minutes.
  - **Apps in the background** update the moment they come back to the screen.
  - **Closed apps** update when they next start.
  - **The admin's own screen** doesn't reload.
- **Installing an update does the same by itself:** when the server restarts on a new version, open apps reconnect within about 5 seconds and move to it.
- **How it works:**
  - While the app is on screen it keeps one quiet request open (`/api/version/wait`). The server answers it within about 1.5 seconds of a forced update or a new version, or after 25 seconds with nothing to say. It reads the database, so it works however many server processes the host runs.
  - Every API answer also carries the live version and the last forced-update mark (`X-App-Version`, `X-Refresh-At`), so any tap that talks to the server picks up the update too.
  - With the data saver on, the long wait is skipped; those phones update on their next request, or with the usual check every 15 minutes.
- A phone that had never seen a forced update now gets the first one. Before, it only noted it.
- The Developer page's job is renamed "Update everyone now" to match.

## 2.45.2 — The name is Simrah, a larger portrait, CV Studio page breaks, videos mapped to lessons by Simrah

### Name and look
- **The app is called "Simrah" everywhere:** the loading screen shows "Simrah · Your AI tutor and assistant", and so do the preview cards and calendar files. The phone apps are renamed in the learn-with-simrah-apps project (Android launcher, store listing, iOS/Capacitor name, offline page).
- **Simrah's portrait is larger in its circle:** the face fills the frame and the hijab stays whole. The app icons give the circle more room too. New file names make browsers and phones fetch the new icons, and the preview cards have new file names so WhatsApp and others fetch fresh copies.

### Grow
- **CV Studio sits with the top tiles on Grow:** Promotion exams, Certifications, CV Studio and Library (two per row on phones, four on computers).

### CV Studio
- **Page breaks:** a long section (such as Experience) now continues onto the next page instead of jumping whole to page two and leaving page one half empty. A single job, degree or skill group is never split, and a heading always stays with its first entry. Nordic's cards continue onto the next page with their border.
- **Margins:** every page after the first has a 14 mm top margin, and every page a 12 mm bottom margin, so text never runs to the edge of the paper. The design's own bottom padding is dropped when printing, so a short last section no longer gets a page of its own.
- The preview's page-count chip, page guides and "Fit to one page" use the same printable heights as the PDF.
- The PDF is laid out at a real A4 width before printing, so "Fit to one page" measures the true layout.
- **Phones:** section counts no longer wrap, and the preview uses the full width.
- Checked by printing a 6-job CV in all 14 designs: each prints on two pages, except Nordic, whose last card needs a third.

### Videos
- **Admin picks the course, subject or certification; Simrah maps every video to its lesson.** She matches by title first and asks the AI when the title isn't clear. This covers videos added by link, uploaded videos, channel and playlist imports, and approved suggestions.
- **Lessons built later are matched too:** when a school subject, university course or certification finishes building, unassigned videos are matched to its new lessons. A background pass every 20 minutes catches the rest. A subject is only looked at again when its lessons or unassigned videos change, so no AI request is repeated.
- The add-video form says this, and its lesson picker defaults to "Simrah picks it (recommended)".

## 2.45.1 — Apps is back, a Grow home for professionals, a lighter My courses, Simrah's portrait in a circle

### Navigation
- **Tools is called Apps again**, in Simrah, Business and the chat menu.
- **Research on phones has a new floating tray: Chat · Projects · Docs · Apps · Tools.** Apps opens every Simrah app; Tools is the research tools page. Home stays on the computer's side rail, and the header brand still leads home.
- **Students' tray starts with Library** (secondary, university and tertiary learners) instead of Home.
- **Working professionals' tray starts with Grow**, a new home with Promotion exams, Certifications and the Library up front, then Simrah Law, Medical Desk, Simrah Desk, Translate, CV Studio, My Path, Circles, Reads, Docs, Writer, Sheets and Slides. It also has "Continue" for the last course.

### Courses
- **Find my course is one page:** course code at the top and course of study below, on the same tab. The second tab is for certifications and licences.
- **My courses is lighter.** One "Start something new" bar opens a drawer (a bottom sheet on phones) with Find a course, Upload notes, Certifications or School hub, Ready-made courses, Past questions, Ask my notes, Reads, Encyclopedia and News. Filter and sort sit behind one button, and the stats are compact. Ready-made suggestions show only while the shelf is short.
- **The course practice tools are an icon tray** (Summary, Quiz, Written, Mock exam, Past Qs, Flashcards with a due badge, **Gizmo**, Speed, Tutor, My notes, Oral, Brain map, Mistakes, Add files). Gizmo moved here from My courses.

### Lessons
- **All pending lesson builds were cancelled once** on update: builds, school courses, upgrades and rewrites that were waiting, working or paused. Stand-in lessons stop waiting for the AI, and the five-minute sweep no longer picks them up. Finished lessons are kept. Administration → AI jobs has a new **Cancel all** button for next time.
- **Every lesson has the administrator's "Add a video to this lesson" panel at the bottom,** including lessons from uploaded notes and new courses. The video is attached by the lesson's title, and learners see it at the bottom of the lesson.
- **Saved lessons (PDF and Word) include the lesson's pictures:** Simrah's visual guides and the labelled diagrams, with their captions.
- **"In my language" and "Another angle / Explain it…" were removed** from lessons.

### Look
- **Simrah's portrait is no longer cropped.** Every size is rebuilt from the original portrait with the whole head centred, and shown in a circle with a gold ring. This covers the app icons (with a navy background), maskable and Apple icons, the favicon, the header mark and the phone apps' launcher and store icons. The generator is tools/make-portrait-icons.py.
- **The loading screen and header show the circular portrait with "Learn with Simrah" beside it.**
- **New link preview card: the best of Simrah.** It has 12 headline apps and features, each with a one-line benefit. The every-app card is redrawn too. Every card puts Simrah in a circular frame with her name beside her, and the older card files are redrawn so no preview shows the old portrait. Administration → Link preview card offers four cards: every app (wide or square) and best apps (wide or square). The generator is tools/make-og-v2451.mjs.

## 2.45.0 — Tidier navigation, a new Docs home, cheaper lessons, Simrah's portrait as the app icon

### Navigation
- **Apps is now Tools** in Simrah, Research and Business. Tools lists apps and standalone features only. Sub-features now live inside their app: Qibla, Tasbih and Hadith in My Deen; Pantry and Meal planner in Chef; Review, Mistakes and Catalogue in the Library. Know me, History and Guardian moved to Profile; Plans, Inbox, Look and Help were already there.
- **Research bar: Home, Chat, Projects, Tools.** Discover and the Lab moved to the top of the Projects page, next to New project, Upload a draft and Approved proposal.
- **On computers, the Research chat opens inside the research layout** (it showed the learner sidebar before).

### Chat
- The Chat | Interactive switch is now one small icon in the chat header instead of a full-width bar.
- A new chat no longer shows "Pick up where you left off"; earlier chats are in the menu.
- The row of quick tools (Scan, Translate, Make PDF…) above the message box is gone.
- The message box is one clean pill (no second box inside it).
- **The menu is redesigned:** New chat at the top, the places as one clear list, then your chats with search, and Chat settings at the foot. On phones, settings live in the menu.
- **Research chat no longer shows raw tool calls.** When the AI writes `<tool>{…}</tool>`, a fenced or bare `{"tool": …}` line instead of an ACTION line, the tool now runs, and none of it is shown as text.

### Docs
- A new home page: a compact Scan / Open a file hero with the scan modes, **Create** (Document, Spreadsheet, Slides, PDF reader, Edit a file), one **Recent** list for scans and Office files, and **Tools** sorted into Popular, Convert, Pages, Sign & edit, Images and Ask Simrah, with a tool search.

### Lessons
- **School, WAEC, NECO, JAMB and IJMB lessons use the compact lesson kernel.** That's one request of about 3,200 tokens, shared by every course that teaches the topic. Before, a lesson took up to three requests: 12,000 tokens to write, 12,000 to expand and 5,000 for extras. The separate syllabus-outline request is no longer made either (saved outlines are still used).
- **No more rewriting lessons just to make them longer.** "Deepen short lessons" is off unless an administrator switches it on, and the minimum length is 600 words.
- **No Wikipedia content in lessons:** no "Explained in depth" articles and no Wikimedia pictures. Lesson kernels no longer ask for an article title.
- **Fewer worked examples.** There is one worked example, and only for calculation topics. At most two ideas keep a one-line example. The worked example is no longer repeated in a separate Example box, and the extra "In real life" story is gone.

### Look
- **The app icon is Simrah's portrait:** browser, home screen, maskable, Apple touch icon and favicon. The phone apps' icons are updated in the learn-with-simrah-apps project.
- The administrator's shield button and the lesson calculator tuck into slim tabs at the screen edge on phones, so they no longer cover lesson text or prices.

## 2.44.0 — A new Library, past questions with little AI, chat-first phones, admin build-ahead by code or upload

### Library: a modern learning platform
- **Continue learning.** The Library opens on the course you were last studying, with a progress ring and its next lesson one tap away.
- **Your numbers at a glance:** courses, lessons learned, cards due for review (opens Review) and your day streak (opens Progress).
- **My courses** has a search box, sorting (recent, progress, A–Z, most cards due) and filters (All, In progress, Not started, Completed, On this phone). The Library remembers your choice.
- **Start something new:** a course by its code, upload notes, past questions, Gizmo, Ask my notes, and the School hub or Certifications.
- **Explore ready-made courses:** popular courses that are already built, ready to add in one tap. Your allowance, Reads, the Encyclopedia and News are at the bottom.

### Past questions: far less AI
- **Uploaded papers are read by Simrah's own engine.** She reads the numbered questions, options A–E (even when they are all on one line), marks, the year and an answer key at the end. A paper with an answer key costs no AI at all.
- **Only the missing parts go to the AI,** in one small batched request (about 160 tokens per question: the right option, or a short model answer with marking points). Before, a paper could take up to 6 requests of 14,000 tokens each. Papers that can't be read this way still go to the AI, using at most 4 chunks.
- **With AI off, uploads still work.** Written answers then come from the course notes.
- **Shared and free the second time.** The same paper uploaded by anyone, and the web past questions for the same course title (whatever the course code), are reused without spending AI, quota or the daily search limit. The shared set is kept for 180 days.

### Phones: chat first everywhere, with a quick switch
- On phones, Simrah opens in chat in every environment: main, Research and Business.
- A **quick switch** in the header jumps from any screen to the chat. In the chat, the Chat | Interactive switch goes back to the home screen. Your choice is remembered.

### Admin: build courses ahead
- **Find my courses for admins** has four tabs: Course code, Course of study, Certification / licence and **Upload material**. An upload creates the course and builds it from the uploaded file.
- **Build ahead** shows the low-AI lesson kernels (how many are saved and shared), links to university courses, school subjects and lesson videos, and explains the one-small-request lessons.
- **Promotion and certification papers** now use the low-AI lesson kernels too.
- **Lesson videos are shared by twin courses:** the same course title at the same level, at any university. Calculus I and Calculus II are kept apart, and "Introduction to…" titles match.
- **Animated lessons** use the lesson kernel's diagram plan as a scene (cycle, steps, diagram or comparison).

### Preview card
- The share card lists all 39 Simrah apps, each with its own icon (no sub-features). Old card images were removed to keep the app smaller.

## 2.43.0 — Lessons rebuilt for low AI use, find courses by code, Simrah's working animation, proposal-powered research

### Lessons: one small AI request, then Simrah's own engine
- **Lesson kernels.** Each university, certification or licence topic now costs one small AI request (about 3,200 tokens). It returns a dense "kernel": the ideas, the links between them, a worked example, common mistakes and a diagram plan. Simrah's built-in engine turns the kernel into the full lesson: The big picture, Before you start, the numbered ideas, How it all fits together, Worked example, Common mistakes and For the exam. The engine also writes questions, flashcards, bite-size steps and a deep-dive. Before, one lesson could take three requests (about 12,000 + 5,000 + 3,500 tokens).
- **Diagrams drawn by the server, free.** Flow, cycle, hub, tree, compare, layers and timeline diagrams are drawn as light SVG from the kernel, and an encyclopedia picture is added where one helps.
- **Shared nationwide.** A kernel is saved under the course title (without the code) and the topic. The same course at another university, or for another student, reuses it at no cost. A course outline is shared the same way.
- **Cheaper searches.** A department's course list is cached for a year with a smaller request. Certification and licence outlines use half the tokens (20–60 topics). Course uploads use the compact kernel path too.

### Find my courses: three ways in
- **Course code** (e.g. CSC 201): Simrah reads the level and semester from the number with no AI (first digit = year, odd last digit = first semester) and the department from the prefix (about 100 prefixes). She asks for the title only when the code is new to her.
- **Course of study** with the year (Year 2, 2nd year, 200L…) and semester.
- **Certification / licence**: ICAN, ACCA, CIPM, PMP, the Bar, NMCN, MDCN, COREN, PCN and others, built as exam preparation.

### Simrah is working: one animation everywhere
- A full-screen, lightweight (CSS-only) animation appears for any job that takes over 0.9 seconds, whether Simrah's AI or her built-in engine is doing it: research, building courses, Docs, images, uploads, business tools and reading photos on the phone.
- Simrah's mark breathes in a glowing orb while a book, a bulb and a magnifier orbit her. Her status line changes every couple of seconds with words that suit the job ("Checking every citation is real…", "Arguing with herself about methodology…", "Making Reviewer 2 happy…", "Hiding traps for the quiz…"). A "While you wait" card shows study tips and fun facts, with a timer and the engine at work ("Simrah AI" or "Built-in engine · free"). "Keep using the app" shrinks it to a small pill while the job carries on. Respects reduced motion.
- **Chat keeps its own line, now funnier:** 24 thinking words take turns, from "Pondering…" to "Stirring the jollof of knowledge…", "Waking up the library owl…" and "Doing brain push-ups…".

### Research and Business on phones
- **More is now Apps** in Research and Business.
- **Chat or Interactive.** On phones, Research and Business open in chat by default. A Chat | Interactive switch at the top changes the view, and the choice is remembered.

### Research: start from your approved proposal (optional)
- When creating a project, or later from Apps → Approved proposal, upload the approved proposal as PDF, Word, PowerPoint (.pptx and .ppt), text or Markdown. Simrah's built-in engine reads it and:
  - places each part in Chapters One to Three;
  - prepares Chapters Four and Five from your research questions and hypotheses;
  - puts the references in your library;
  - writes a "foundation" note listing what is settled, what is missing and the first steps.
  An optional single AI review checks alignment and risks and suggests a chapter plan.

### A product of Haidar IT Solutions
- The badge is now on the home page, the sign-in and create-account pages, the student home, Research and Business (home, Apps and chat) and the link preview card, on phones and desktops.

### New link preview card
- The passport chat bubble is gone. The card now shows Simrah's 30 best features with their icons, the Haidar IT Solutions badge and the line: "Ask. Learn. Create. Done. Why install ten apps? One Simrah replaces your scanner, office suite, study app and business tools." Available in wide (1200×630) and square (1200×1200).

## 2.42.6 — Simrah's on-phone engines: maths, dates, search, Word and photos; course uploads read on the phone

Five open-source engines, served from this site so they work offline and use no AI. Licences were checked on the npm registry, and each library's licence file ships beside it in `public/vendor/`.

- **Course uploads read on the phone (Tesseract.js):** photos of pages and scanned PDFs added to a new course, or to past questions, are read on the phone before upload. When the whole file reads cleanly, its text is uploaded instead of the pictures: a far smaller upload, and no AI cost to read it. Photos of notes now work with the AI switched off. Handwriting, Arabic or Ajami script and blurred photos still go to Simrah's AI. PDFs that already contain text are left to the server, which reads them word for word.
- **Maths engine (math.js, Apache-2.0):**
  - In chat, Simrah solves maths on the phone and shows the working: linear, quadratic and cubic equations, systems of equations, derivatives, simplify and expand, unit conversions, matrices, statistics, combinations, HCF/LCM and prime factors.
  - Quick Solve shows the answer while you type, before you press Solve it.
- **Dates (chrono-node, MIT):**
  - "Remind me to submit the assignment next Friday at 4pm" makes a calendar file. The phone's calendar adds it, with its own alarm.
  - "How many days until 25 December" and "what date is it in 3 weeks" are answered straight away.
- **Search my phone (MiniSearch, MIT):** a new Search page (Apps → Search my phone, or "search my notes for …" in chat). It searches saved courses (lessons and flashcards), Simrah Docs, Writer, Sheets and Slides files, and chats, all offline, and forgives typos.
- **Word files (mammoth.js, BSD-2-Clause):** Docs, chat attachments and Research drafts read Word files with headings, lists, tables and footnotes. Writer uses it as a second reader, so text in text boxes isn't lost.
- **Photo engine (MediaPipe Tasks Vision, Apache-2.0):**
  - Background removal finds the person, so a busy background (a flag, a room, a street) can be removed too, not only a plain wall.
  - Passport photos are framed on the face it finds: head about 72% of the height, shoulders in, white background. This works in chat and in Image tools, where the passport box now jumps to the face.
  - About 4 MB, downloaded once: by itself on Wi-Fi, or after one question on mobile data. The colour method stays as the fallback.
- **Server:** `.wasm` files are served as `application/wasm` and compressed (the 14 MB photo engine goes over the wire as 3.5 MB), and `.tflite` models as binary.
  - The phone keeps the maths, dates, search and Word engines for offline use.
  - The photo engine and the text reader are never re-downloaded once saved: a new version will get a new address.

## 2.42.5 — Simrah reads printed pages on the phone (offline, no AI)

- **A phone text reader:** Tesseract.js (Apache-2.0, github.com/naptha/tesseract.js), served from this site. Printed pages (letters, receipts, notices, forms, book pages) are read on the phone: free, private, and it works offline. A page takes a few seconds.
  - **Docs:** "Let Simrah read this document" reads printed pages on the phone first. Only pages it can't read well (handwriting, Arabic or Ajami script, a blurred photo) go to Simrah's AI, when online. Offline, the phone's reading is kept and marked when unclear. Before, every page went to the AI.
  - **Chat:** a photo of a page with "copy the text" or "what does this say" is answered on the phone. Other questions about it send the AI the text instead of the picture, at a fraction of the cost. Photos with little writing still go to the AI as pictures.
- **The download, once, about 6 MB:** the reader, one engine build that suits the phone, and the English data. On Wi-Fi it downloads by itself when Docs is opened. On mobile data Simrah asks once, and saying no keeps the AI reading as before. Chat never starts the download. It is kept through app updates.
- **Security policy:** WebAssembly is now allowed (`'wasm-unsafe-eval'`), which the reader needs. JavaScript eval stays blocked.

## 2.42.4 — Research bar fixed on phones, Developer page in every browser, 400 more spreadsheet functions

- **Research on phones:** the bottom bar (Home, Chat, Projects, Discover, Lab, More) stays at the bottom of the screen again. It had been sitting at the end of the page since 2.42.0: the new page-slide animation kept its final position after it finished, and on Chrome that made the page, not the screen, the frame for the bar. The project bar and the Business workspace bar are fixed the same way.
- **Developer page in a normal browser (it only opened in Incognito):** administration screens aren't part of the app's first download; they're fetched the first time they're opened. The browser could answer that fetch with its old copy, which then stayed in each new release's saved copy of the app. Now:
  - admin screens get fingerprints like every other file, and an old saved copy is replaced by this release's;
  - the server says "not modified" only for exactly the same file (size and time), never for "anything older".
- **About 400 more spreadsheet functions, on the phone:** Simrah Sheets now uses Formula.js (MIT licence, github.com/formulajs/formulajs) for any function its own engine doesn't have: CORREL, FORECAST, TREND, PERCENTILE, NETWORKDAYS.INTL, WORKDAY, XNPV, XIRR, RATE, IPMT, DEC2BIN, ROMAN and more. It loads (143 KB, once) only when a sheet uses one of them, works offline, and uses no AI.
- **Simrah's spreadsheet AI** follows spreadsheet good practice: live formulas instead of typed-in results, inputs and assumptions in labelled cells, header and totals rows, and IFERROR on divisions. It can use the new functions.

## 2.42.3 — Fix: the app could stay on the loading screen after the 2.42.2 update

- **What happened:** if a phone held a mix of two releases after an update (a file failed to download during the update and later came back old from a cache along the way), the app's start-up code failed before anything appeared. 2.42.2 made this fatal: the app's main file needed something only the new offline file has, and with the old one the app stopped and the splash kept spinning. The app's own repair code couldn't help because it lives in that same code.
- **Fixed three ways:**
  - The main file no longer needs anything new from other files at start-up; newer parts are loaded when used.
  - **A boot guard:** a tiny separate script that runs even when the app's code can't. If start-up fails, it drops the phone's saved copy of the app and reloads, once. If it still can't start, or start-up is very slow, it shows **Retry** and **Repair app** buttons instead of an endless spinner. Saved courses, documents, chats and recitations are kept.
  - A file that failed to download during an update is now fetched later by its fingerprinted address, so it can't come back old.
- Phones already stuck on 2.42.2 recover by themselves the next time they open the app after this update is installed.

## 2.42.2 — Simrah Docs works offline

- **Docs opens and works with no connection**, even after the app is closed and reopened offline: scan, documents, Word, Excel and PowerPoint editing, Image tools and the PDF reader.
- **PDFs work offline:** opening, reading, marking up, signing, filling in, merging and saving as PDF. The PDF reader and PDF maker (2.3 MB) used to be fetched only when first used and were thrown away at every app update, so PDFs failed offline after an update. They are now saved once (when Docs is opened online, or in the background on Wi-Fi) and kept through updates. A newer copy is checked for at most once a week, so using Docs online costs no extra data.
- **Simrah reads documents on the phone when offline:** Summary, Explain simply, Key details, Deadlines and to-dos, and questions ("How much is the rent?") are answered from the document itself, marked "Offline: done on your phone". Ask again online for her full AI answer. Translating and reading handwriting still need the connection, and say so.
- Being offline no longer counts as "Simrah's AI is switched off" in Docs (that stuck until the app was reloaded).
- The offline strip now says "Saved courses, Docs and chat tools still work".

## 2.42.1 — A new link preview card, and Simrah keeps working offline

- **A new link preview card** (what WhatsApp, X, Facebook, LinkedIn and Telegram show when someone shares the app): Simrah without her glasses in an arched frame, "Ask. Create. Done.", a short chat showing her making a passport photo on the phone, and her best features at a glance (chat that does the work, scan, sign and PDF, passport photos, Word · Excel · Slides, Research & Business, works offline, plus Translate, CV Studio, Medical Desk, Chef, Image tools and My Deen). Wide (1200 × 630) and square (1200 × 1200) versions, both under 200 KB. New file names, so apps that cached the old card fetch the new one.
- **Offline chat that still answers:**
  - Everything the phone already did offline still works: sums, percentages and VAT, dates, drafts and letters, rewrites, slides from notes, picture jobs, PDF tools, scanning and files.
  - **New: answers from a small pack kept on the phone** and refreshed at most twice a day while online: the last dollar rate ("$50 to naira", "₦45,000 in dollars"), the answers people ask most, Simrah's study notes (focus, procrastination, revision plans, JAMB, WAEC and more) and what she remembers about you.
  - **Slides about a topic offline:** Simrah outlines the deck on the phone (structure and speaker notes); tap *Ask Simrah's AI* when you're back to have it fully written.
  - Questions that really need the AI are saved and say what still works meanwhile, with a **Don't send** button. The header shows how many are waiting.
  - Saved messages go out on their own when the connection is back, including on phones that don't report it: Simrah tries again on a gentle schedule and whenever the app comes back to the screen.
  - Answers given offline are marked "Answered offline · no AI used".

## 2.42.0 — Simrah does picture jobs herself, learns about you, a new chat menu, and an Administration shortcut

- **Picture jobs in the chat, done on your phone (no AI):** "make it a passport photo" (35 × 45 mm, white background, or an A4 / 4×6 print sheet), "remove the background" (white or transparent), rotate, flip, black and white and other filters, "enhance it", "crop it square", "resize to 600x600", "add watermark CONFIDENTIAL", "put these side by side" or "stitch these screenshots", "remove location data". Each result can be fine-tuned in Image tools. Simrah used to answer "Open the passport photo maker".
- **PDFs get smaller in the chat:** "make it smaller" on a PDF compresses it and says before → after. Simrah used to claim she had done it without doing anything.
- **Image tools on phones:** all ten tools on screen as tiles (only three fitted in the sliding row); a compact Save / Share / PDF bar that no longer hides the tool's options; the passport and crop box no longer grey out the whole screen.
- **Simrah learns about you, kept small on the server.** One compact profile per person (name, work, business, location, how you like answers, goals and other notes, the tools you use most, what you ask about), learnt from what you say and from her answers, with no extra AI calls. A new fact replaces the old one with the same label, so it stays small (well under 4 KB) and costs the server almost nothing. See or delete any of it, or everything, in chat settings → What Simrah remembers, or Profile → What Simrah remembers about you. Deleting your account deletes it too (chat memory used to stay behind).
- **A new chat menu:**
  - the panel button (top left) slides in **your chats**, grouped Today / Yesterday / This week / This month / Older, with search, delete, a New chat button and the app's places;
  - the pen-and-square button starts a **new chat**;
  - the ⋯ button opens **settings** in clear sections (how Simrah answers, memory, your home screen, chats on this phone).
- **Smoother navigation everywhere:** each screen slides in gently (switched off when the phone asks for less motion).
- **Administration shortcut:** a floating button for administrators on every page, with Administration, Developer, AI spending, Simrah Chat rules, People, App settings, Simrah and Support. Switch it off for everyone in App settings → Features ("Administration shortcut"), or hide it on one phone.
- **Research:** Deen is no longer in the Research bar (it is under More).
- **Scanning no longer uses the AI by itself.** Receipt and business-card scans used to send the pages to the AI straight away (twice: reading the text, then the details). The page now opens with "Read the details with Simrah", which uses the AI only when tapped. Buttons that use the AI to read a scan now say so.
- **Developer:** if the server hasn't restarted after an update (so the new live tools have nothing to talk to), the Developer page says so and offers "Restart the server now".
- **Fixes:**
  - Simrah no longer starts replies with "[Done with a phone tool: …]".
  - "Where is my file?" gets the app's real places (chat card, phone Downloads, Docs → Your documents / Create and edit) instead of invented menus.
  - Every chat showed the same time in "Your chats": the offline queue re-saved them all.
  - A light-theme app on a phone in dark mode showed dark rows with dark text (in the chat history and elsewhere).
  - The chat failed to open on a new phone, or from a link to a deleted chat.
  - The AI spending ledger's headings no longer squeeze into three columns on phones.

## 2.41.3 — Research pages, reviewed on phones and computers

Every Research page and project tab was checked on a phone (390 px) and a computer (1366 px): no errors and nothing wider than the screen. Fixed:

- **Phones:** the bottom bar fits all seven places (Home, Chat, Projects, Discover, Lab, Deen, More) on one row; "More" used to drop onto a second row.
- **Computers:** the side bar's labels are a readable size again (they were the phone bar's tiny 10.5 px).
- **Write:** section cards show plain words instead of Markdown symbols ("## Background", "| Phase | Method |---|").
- **Library:** "Find the gaps" is readable: white text on the orange card (it was dark brown).
- **Word counts agree:** Research home and the project show the same number (home used an estimate from characters: 748 against 713).
- **Recent activity** reads as sentences: "You added a source: Determinants of childhood vaccine uptake…" instead of "You Added source".
- **Phones:** a project's full title shows (up to four lines) instead of "Malaria vaccine…", and the breadcrumb links are easier to tap.
- **Profile in Research and Business** no longer shows the course and Quick Solve allowances, which are study features.

## 2.41.2 — The Research chat runs every research tool, and Simrah's own engines answer first everywhere else

- **Simrah Chat in Research is now the research agent**, with every research tool, not the general chat:
  - Search the literature and add papers to your library; read and write sections of your paper; save notes; change the project or your research profile; complete reference details; export.
  - Run any of the ~50 research tools by asking (topics, methodology, proposal, sampling, ethics, results, discussion, abstract, slides, poster, grant, reviewer response, reference check and more).
  - New from the chat: **critique** your writing (examiner, reviewer, supervisor or editor), **natural voice** rewrite, **plagiarism check**, **review a paper for gaps**, **find the research gap** across reviewed papers, and **save an attached paper** to the library.
  - **Attach a paper** (PDF, Word…) and say what to do ("save it and review it for gaps", "critique the methods"): Simrah gets the whole paper, not just a summary.
  - You see each step as it happens ("Searching the literature…", "Reviewing the paper for gaps…") and a **"What I did"** list afterwards, with page buttons and downloads.
  - **Choose the project** at the top of the chat; Simrah uses your latest one (or starts one) if you don't.
  - **No chat limits in Research:** the Simrah Chat daily message limit, short answers, the fast model and saved answers don't apply there. The research chat (and every tool it runs) also ignores the daily research allowances. An administrator can switch that off in Administration → Research ("Research chat is unlimited"). The AI spending cap still applies.
- **Simrah's own engines answer first in the main chat:**
  - **Study questions** (memorising, focus, revision, WAEC, JAMB, NECO…) from her study notes, no AI.
  - **Questions already solved in Quick Solve** come from the answer bank, no AI.
  - **Translations** ("translate into Hausa: …", "how do you say … in Yoruba") go through Simrah Translate: one small call the first time, then free for everyone.
  - **Recipes** ("how to cook jollof rice", "egusi soup recipe") come from Chef Simrah's kitchen, written once for everyone, with a "Cook it step by step" button.
  - **Urgent health or safety words** (chest pain, can't breathe, seizure, poisoning, self-harm…) show what to do right now and a Call 112 button at once, from the phone, before Simrah's answer.

## 2.41.1 — Simrah Chat uses her own tools first, so it costs far less AI

- **More answered on your phone, free and instant (no AI, works offline):**
  - Greetings and small talk in English, Hausa, Yoruba, Igbo, Pidgin and Arabic ("hi", "thanks", "how are you", "who are you", "what can you do").
  - Everyday sums: VAT (7.5% or any rate, added or taken out), discounts ("20% off 15,000"), percentage change, splitting a bill, simple interest, age, days between dates, what day a date falls on, the time in another city.
  - Letters and documents from her Writer engine: resignation, leave, application, complaint, apology, reference, payment reminder, offer letters, memos, minutes, agendas, notices, receipts, quotations, job adverts, press releases, agreements, procedures, tenancy notices and lesson plans, ready as a Word file.
  - Rewrites of text you paste: "fix the grammar: …", "make this formal: …", "shorten this: …", bullets, tables, sorting and more.
  - Slides from your own notes: "make slides from these notes: …".
- **Answered free by the server before any AI:** definitions and "what is / who was" from the free encyclopedia, the dollar rate and dollar–naira conversions, news headlines, and hadith from the library. These don't count towards the daily chat limit.
- **Saved answers:** a general first question with nothing personal in it is answered by the AI once, then given free to anyone who asks the same thing for 14 days. Personal questions always get a fresh, personal answer.
- **"Ask the AI instead"** (or "Write it fully with AI") sits under every free answer, for when you want Simrah's AI to write it.
- **Each AI answer costs less:**
  - The fixed part of Simrah's instructions now comes first and never changes, so Meta (and OpenRouter models that cache) bill it at the cheaper cached rate.
  - Short answers by default (about 120 words) unless you ask for detail, a document or slides; answers cost 3–4 times more than questions.
  - Everyday messages use the fast model when one is set; files, documents and long questions use the main model.
  - 8 recent messages are sent instead of 12 (older ones are condensed), and web search runs only for news, weather, scores and current prices or officials, not for every "today".
  - OpenRouter: real token counts are recorded for streamed answers, and models that think before answering think briefly for everyday messages.
- **Administration → Simrah Chat → Saving AI costs:** switch free sources, saved answers and short answers on or off, choose which model answers, clear saved answers, and see how many answers were given free.

## 2.41.0 — A faster Simrah Chat that remembers and does the work, an exact AI spending ledger, and a developer workspace

- **Simrah Chat answers as she writes.** Words appear as soon as the AI starts writing, instead of after the whole answer (which took 7–9 seconds). Short everyday messages think briefly; long questions, files and documents think harder. A **Stop** button ends an answer, and the header says "typing…" while she writes.
- **The chat no longer starts over when you leave it.** Go to Docs, Apps or anywhere else and come back: the same conversation is open (separately for Chat, Business and Research). An answer that is still being written carries on while you're away. Tap the pencil for a new chat.
- **She uses her tools herself instead of sending you to them.**
  - "Make 5 slides on…" — she writes the slides in the chat and the PowerPoint is ready under them, with Open and Download.
  - "Build the slides", "give me the PowerPoint", "put that in Word", "make it a spreadsheet" — the file is made from her previous answer on your phone, with no AI (this is the request that used to give an empty deck).
  - Word documents, letters and reports, Excel tables with totals, and pictures (through Image Studio) work the same way.
- **How she decides, cheapest first:** the phone's own tools answer first (sums, dates, files, opening tools, no AI); then a file from her last answer (no AI); then, only for a job the phone didn't recognise, a tiny "interpreter" call (about 300 tokens on the fast model) decides tool or AI, and the phone remembers the decision so the same request never pays twice; everything else goes to her AI.
- **Memory that works.**
  - Within a chat she keeps the thread: tool results (the PDF she made, the photo she compressed) are part of the conversation she sees, and older messages are condensed instead of dropped.
  - Across chats she knows your recent chat titles and what she remembers about you.
  - "My name is…", "I run a…", "I live in…", "remember that…" are saved straight away, without the AI. "What do you remember about me?" answers from your phone.
- **A friendlier chat screen:** follow-up suggestions to tap after each answer, edit and resend your message, copy buttons on code, a button to jump to the latest message, paste a picture or drop files into the chat, recent chats on the welcome screen, a live status line ("Searching the web…", "Building your slides…"), gentle vibration on send, and the stray "Â·" characters are gone.
- **AI spending is filed under the real task.** Every AI call now records the exact job: "Research: Literature review section", "Research: paper review (gaps)", "Business: Pitch deck", "Chat: slide decks", "Slides: decks from a topic", "Career: CV polish" and so on, grouped by area (Simrah Chat, Research, Business, Docs & files, Career, Learning…) with a filter.
  - Research calls were all filed as "research"; business planning tools were filed as Career; Business Studio's tasks on the main AI were all "business companion". All fixed. The daily research allowance still counts every research task.
- **Developer is now a workspace** with six tabs (Overview, Performance, AI, Data, API, Operations), each loaded only when opened, and a search that jumps to any tool.
  - **Live health:** requests a minute, errors and slow requests, event-loop delay, CPU, memory and AI calls, with small charts, every 5 seconds.
  - **Route speed** as cards that fit a phone (the table was squeezed), sortable, and a **live request feed** (all, errors, slow). Route names no longer end in a stray "\".
  - **AI monitor:** for each AI task, how many calls, how many failed, the typical and slow time, tokens and the last error; recent AI calls; and how Simrah Chat answered (phone tools vs AI vs interpreter). Every AI call now records how long it took.
  - **Data:** the SQL console keeps a history, exports CSV or JSON and shows the query plan; a schema browser with column types, keys and indexes.
  - **API:** a request builder (any method, JSON body, status, time and size) fed by the list of routes.

## 2.40.0 — Ask Simrah in every editor, a PDF text editor, advanced Excel, and 30 slide designs

- **Ask Simrah in Writer, Sheets, Slides and the PDF reader.** Say what you want and her own engine does it on your phone, free and instant ("Done on your phone · no AI"). Only jobs beyond her go to the AI, and you see which one answered. Every change has Undo.
- **Writer.** Drafts letters, memos, minutes, notices, receipts, lesson plans, quotations and agreements from one sentence; fixes spelling and grammar; formal or simple tone; shorten; bullets, numbered lists, tables and checklists; sort, replace, key points, action items, word count. Works on your selection or the whole page.
- **Sheets.** Many more functions (lookups, text, dates, statistics, IFS, SUMIFS and more) and a local engine for budgets, totals, add a column, sort, filter, highlight and charts of numbers. The AI is used only for jobs she can't work out.
- **Slides.** 30 designs (colour washes, bands, frames and corner shapes) and 14 layouts (agenda, three columns, cards, big numbers, timeline, compare, big statement, thank you). Simrah builds a whole deck from a topic or your notes on the phone.
- **PDF editor.** Tap a line of text and retype it; replace a word everywhere; underline, strike through, line, arrow, oval, stamps (APPROVED, PAID, tick, cross, date), redact; watermark; page numbers; add a blank page; add another PDF; keep only some pages; a safe flattened copy so blacked-out text can't be recovered. "Ask Simrah" does these from a sentence ("put a DRAFT watermark", "delete pages 2-4").
- **Apps** now lists every Simrah app, including the PDF reader, Notes, Exam kit, Calculator, Timetable, Progress, Qibla, Tasbih, Duas, Zakat, Meal planner and more.

## 2.39.1 — Chat file cards fixed on phones

- **Ask for Word format and you get the Word file**, with Open and Download, instead of being told to go to Writer. Tools run without asking.
- The file card under a finished PDF no longer squeezes the name into a thin column: the name has its own line and Save, Open and Share sit below it.

## 2.39.0 — Business and Research chats, a PDF reader with editing, faster answers that cost less, and richer document editors

- **Simrah Chat for Business and for Research.**
  - Business owners get their own chat (Business menu → Chat with Simrah) with their tools in it: invoices made from one sentence ("invoice for Musa: 3 bags of rice at 45000…"), sales sheets with working totals, profit and margin, WhatsApp ads.
  - Researchers get a Research chat (in the Research menu and on Research home): find papers, review a paper, research gaps, critique, and sample size worked out on the phone.
  - Each chat keeps its own conversations and opens on your last one.
- **Quicker answers, lower AI cost.**
  - Sums, sample size, profit, invoices and other everyday tasks are answered on the phone, without AI.
  - Documents you send are read on the phone first: summary, key details (totals, emails, phones, dates) and answers to questions, even several at once. **Deeper review** asks the AI, and only the relevant passages are sent.
  - Pictures to PDF is now instant, and each page keeps the photo's exact shape (photos were being cropped and stretched).
- **New PDF reader and editor** (Docs → PDF reader, or **Open** on any PDF in the chat):
  - Smooth scrolling, pinch and zoom buttons, search with highlights, night mode, page thumbnails and go to page.
  - Highlight, pen, text in any language, your saved signature, boxes, white-out and undo.
  - Rotate, reorder and delete pages.
  - Saves a real PDF (download, share or keep a copy) with the original text still sharp and searchable. A summary of the PDF on the phone, and Ask Simrah about it.
- **Writer:** fonts, font sizes (8–72) with A−/A+, colours, superscript and subscript, change case, clear formatting; a **Design** tab (themes, margins, line spacing, page colour, page border); insert **Signature**, symbols and checklists. Fonts carry into Word files.
- **Sheets:** a toolbar with real icons, italic, text size, text and fill colour.
- **Slides:** a text-size setting per slide.
- **Simrah's portrait:** no glasses by default (the mortarboard stays in Research). Admins design her look with shape, frame (ring, gradient, glow), photo tone, background, an online dot and accessories or headwear for each area. They can let people choose their own look under Appearance.

## 2.38.0 — A full-screen chat that remembers your files and runs tools in place, a stronger phone Writer, and chat limits by plan

- **Simrah Chat fills the screen on phones.**
  - The bottom bar and the top bar are gone in the chat; a menu button (top left) opens Home, Docs, Apps, Notifications, Plans and Profile.
  - The message box sits right on the keyboard, with no gap.
  - Elsewhere, the bottom bar hides while you scroll down or type, and comes back when you scroll up.
- **Simrah remembers files in the conversation.** Send a photo, ask her to resize it, then say "convert it to PDF": she uses the same picture (or the result she just made) without asking for it again. She also reads earlier files when a question points back to them ("what does it say?").
- **Tools run inside the chat, without leaving it.**
  - "Make a monthly budget", "create a document" and "make a spreadsheet" make the file right there, with **Open** and **Download** (Excel, Word, PowerPoint).
  - "Make a presentation about…" has Simrah write the slides and speaker notes.
  - **Scan** opens the scanner and brings the pages back to the chat as a PDF.
  - Any longer answer can be saved as **Word** or sent to **Writer** to edit.
  - Quick tools above the message box: Scan, Translate, Make PDF, Compress, Slides, Budget, Document.
- **Translate into any of 20 languages,** in the chat and in Writer (it was Hausa only), plus "Other…" in Writer.
- **Writer on a phone:**
  - A ribbon (Text, Paragraph, Insert, Simrah) docked above the keyboard.
  - Real icons instead of empty boxes on Android, and undo/redo in the header.
  - A tidy header, and the page reaching down to the ribbon.
  - Simrah can write into a new, empty document.
- **Slides:** thumbnails are drawn at full size and scaled down, so text no longer comes out huge and clipped.
- **Passport photos:** background removal no longer creeps into the face. If it can't separate the person, it keeps the photo and says so. You can also keep your own background.
- **Plans limit Simrah Chat:**
  - Messages a day: Free 15, Plus and School 60, Pro and Team 200.
  - Web searches a day, and whether files can be sent to Simrah.
  - Which tools the chat may use: everyday tools on every plan, PDF and Word on Plus and up, AI slide decks on Pro.
  - Administrators can change all of this per plan.
- **Profile:** the "How you use Simrah" switch and Appearance are styled properly, and fit on one line. The Invites card matches the others, and the stray "Â·" characters are fixed.

## 2.37.0 — Sign in with Google, a simpler sign-in page, a new homepage and link card, and an organised admin hub

- **Continue with Google, or Microsoft**
  - Shown on the sign-in and sign-up pages once an administrator sets it up (Administration → Sign-in & security). The page shows the exact return address to add in Google Cloud Console or Microsoft Entra.
  - Signing in finds the account with that email, or creates one. New accounts respect your sign-up setting: open, invitation only, or closed.
  - The client secret is never shown again after saving.
  - **Safety checks:** a one-time code protects each sign-in, and the reply is exchanged on the server. The ID token's audience, issuer, expiry and verified email are all checked.
- **The sign-in page is for personal accounts only.** The "Personal / Organisation" switch is gone, from sign-up too.
  - Organisation programmes have their own addresses: **/organization-login** to sign in, and **/join?org=1** to join.
  - They're linked from the homepage footer ("For organisations") and the closing section, and listed with copy buttons in Administration → Sign-in & security, so you can share them with schools and companies.
- **A new homepage message:** "Ask. Create. Done. One chat. Every tool. Even offline."
  - The features include Simrah Chat, Simrah Docs, Office on your phone, Image tools, Gizmo and CV Studio.
  - The demo chat shows real tool examples (compressing a passport photo, joining receipts into a PDF).
  - The sign-in page carries the same message.
- **A new link preview card** for WhatsApp, Facebook, X, LinkedIn and Telegram: Simrah with her glasses, "Ask. Create. Done.", and the tools as chips.
  - Wide (1200×630) and square (1200×1200) versions; the share-card setting picks between them.
  - The preview title, description and keywords now describe the new Simrah.
- **The Administration home is organised.**
  - Instead of one long list, the tools are in six groups: **Monitor**, **People & support**, **Simrah & AI**, **Content & learning**, **App & sign-in** and **Developer**.
  - There's a search box ("google", "users", "updates"…) and a **Needs attention** strip that gathers everything waiting, such as support requests, approvals and allowance requests.
- **New: Administration → Sign-in & security** for Google and Microsoft sign-in, and the organisation links.

## 2.36.0 — Simrah Chat: one chat for everything, and a much simpler app

Mobile users found the app crowded and slow to navigate. Simrah is now a chat first, with every tool built in.

- **Simrah Chat (new home)** works like ChatGPT or Claude: conversations, new chat, search, copy, share, read aloud and try again.
  - **Tools first, AI only when needed.** The phone answers by itself, with no AI and even offline:
    - calculations and percentages ("what is 15% of 85,000");
    - unit conversions (km, kg, °C, plots, acres);
    - dates and times;
    - opening any tool ("scan a document", "make a monthly budget", "passport photo", "my CV", "prayer times");
    - file jobs on attachments ("compress this to 50 KB", "make these a PDF", "convert to Word", "to PNG").
  - Simrah's AI answers only when no tool fits, or when someone wants information. Current questions (news, prices, rates, results) can use web search and show their sources.
  - **She can use the app's tools for you.** Answers come with buttons such as "Open in Writer", and tool answers are marked "Done on your phone · no AI used".
  - **The + button** attaches a camera photo, gallery photos, files (PDF, Word, Excel, anything) or a Simrah Docs document. Simrah reads files and looks at pictures, and there's a microphone for speaking.
  - **Offline:** conversations are kept on the phone. Messages typed offline wait and are answered automatically when the connection returns.
  - **Memory:**
    - Simrah remembers what you share (how you like answers, your work, your goals) and uses it naturally.
    - She never stores passwords or card or account numbers.
    - See, add or delete what she remembers, or switch memory off, in chat settings.
  - **Answer style:** natural, short, detailed, simple words or formal.
  - **Simrah no longer talks about studying, lessons or quizzes in chat** unless you ask. She is a general assistant now.
- **Choose how you use Simrah:** "Chat first" or the "Classic app", including in Business and Research. Set it at the start, in chat settings, or in Profile.
- **Navigation cut to four or five places.**
  - Chat first: **Chat · Docs · Apps · Profile**.
  - Classic app: **Home · Chat · Apps · Docs · Profile**.
  - The Study, Grow, Simrah and Deen menus and the floating bubble are gone.
- **Apps (new):** every tool in one launcher with search, pinned and recently used apps, and clear categories: Simrah, Documents, Your studies (students only), Create, Help for life, Faith, Workspaces and Account. Press and hold to pin an app.
- **A new Home** in the classic app, for everyone who isn't a student: ask Simrah, your favourite tools, and "Pick up where you left off" (chats, documents, Office files). Students keep their study dashboard.
- **No more forced "learner" set-up.**
  - The first sign-in is one screen: who you are (secondary school, university or college, working, business owner, researcher, just exploring) and Chat or Classic.
  - Study features appear only for secondary school and higher-institution students.
  - The long profile form and the parent/guardian step are no longer forced. They're still available, and Simrah learns the rest by chatting.
- **The daily brief for learners has stopped.**
  - It's no longer written or sent, which also saves server work.
  - An administrator can switch it back on (Features → Daily brief for learners).
  - **My Path** was reviewed and kept, for students only, in Apps. Its career, subject and CV guidance is useful to them and no longer clutters anyone else's menus.
- **Simrah's portrait in the header.**
  - Everyone sees Simrah wearing nerd glasses. In Simrah Research she also wears a professor's mortarboard with a gold tassel.
  - Administrators can switch to the "S" mark, turn the glasses off, put the hat on everyone or no one, and pick the glasses' colour (Administration → Simrah Chat & portrait).
- **A tidier Profile:**
  - Four tiles: Plans, Notifications, Make it yours, and My documents (Progress for students).
  - **You:** details, password, appearance and data.
  - **Simrah:** how you use Simrah, plus chat settings and memory.
  - **Help.**
  - Study figures and the study profile show for students only. Reset & Rise and My history moved to Apps and Chat.
- **Administration → Simrah Chat & portrait (new):**
  - 30 days of use: AI answers against answers made by tools, web searches, blocked messages, and who is most active.
  - How many people chose Chat first or Classic.
  - **Chat rules:** on/off, web search, memory, a daily message limit, how much context is sent, Simrah's tone, extra instructions she always follows, and blocked topics (refused without using AI).
- **Light on the server:**
  - Conversations aren't stored on the server, and tool answers never reach it.
  - The chat sends only the last few messages, and image tools and file conversions run on the phone.

## 2.35.0 — Simrah Docs: a faster scanner, Image tools, an Office suite and your saved signatures

Everything in this update runs on the phone, so it adds almost no work for the server.

- **The scanner is faster and finds pages much better.**
  - The camera preview runs at 1080p instead of 4K, so it no longer lags. Pictures are still taken at the camera's full resolution where the phone allows it.
  - Page finding runs in the background, so the preview never stutters.
  - Pages are now found on dark, light-wood and patterned surfaces. Three ways of separating page from background are tried, and the outline that best matches real edges wins. Before, a white page on a light table was often missed.
  - The outline is smoothed and shows corner dots, and turns green when steady. Blur is checked before an automatic picture is taken.
  - The camera keeps focusing continuously where the phone supports it.
- **Image tools** (Simrah Docs → Image tools). They run on the phone with no AI and nothing uploaded:
  - **Resize & compress to a target size**, for example under 100 KB for JAMB, school portals or WhatsApp, as JPG, WebP or PNG.
  - **Convert** HEIC, PNG, WebP, GIF and BMP to and from JPG.
  - **Crop & rotate:** square, 4:3, 16:9, story and A4 shapes; flip; straighten.
  - **Adjust & filters:** brightness, contrast, colour, warmth and sharpen, plus Vivid, Warm, Cool, B&W, Vintage and Bright.
  - **Passport photo:** 35 × 45 mm at 300 dpi with the plain background turned white, as one photo, 6 on a 4×6 print or a full A4 sheet.
  - **Text, watermark and logo:** placed in a corner or repeated across the picture.
  - **Blur private parts:** faces, number plates, account numbers.
  - **Remove a plain background:** to white or transparent.
  - **Collage & stitch:** grids, and long screenshots joined end to end.
  - **Remove hidden details:** GPS location, phone model and date.
  - Every tool works on many pictures at once, saves them as a zip, or makes them into a PDF.
  - **AI stays off in Image tools.** An administrator can switch on "AI in Image tools" (Administration → Features, off by default), which adds "Describe this picture" and "Read the text in it".
- **Simrah Office** (Docs → Create and edit). It's a light alternative to WPS Office: no adverts, no account, no paid exports, works offline, and files stay on the phone.
  - **Writer** (.docx, .txt, .md, .html):
    - Styles, bold, italic, underline, strikethrough, colour, highlight, text size and alignment.
    - Lists, indent, links, pictures, tables (add or remove rows and columns), lines and page breaks.
    - Find & replace, a word count, and paste without messy formatting.
    - Simrah (optional) can improve, shorten, lengthen, formalise, simplify, correct, continue or translate the selected text.
    - Saves as Word (formatting, tables and pictures kept), as PDF (exactly as it looks, or as a file), and as Markdown, text or a web page.
  - **Sheets** (.xlsx, .csv):
    - A smooth grid for large sheets and a formula bar.
    - 50 functions, including SUM, AVERAGE, IF, IFERROR, COUNTIF, SUMIF, VLOOKUP, INDEX/MATCH, ROUND, TEXT, TODAY and references to other sheets.
    - Formats: Naira, %, 0.00 and date. Bold and alignment.
    - Sort, insert or delete rows and columns, AutoSum, column widths and several sheets.
    - Copy and paste with Excel.
    - Saves as Excel with the formulas kept, as CSV or as PDF.
  - **Slides** (.pptx):
    - Six layouts: title, points, two columns, picture, section and quote.
    - Six themes, speaker notes, reordering and duplicating.
    - Full-screen **Present** with swipe and arrow keys.
    - Saves as PowerPoint, as PDF or as pictures.
  - **Opening files:** Word, Excel, PowerPoint, CSV, text and Markdown files open to edit.
  - **Templates:** a formal letter and a monthly budget.
  - **Tested in Microsoft Office:** the Word, Excel and PowerPoint files Simrah makes open in Office with no repair prompt.
- **Upload and save your signature**
  - Under Sign or Docs → My signatures, upload a photo or scan of your signature on paper. Simrah removes the paper and any shadow and keeps only the ink, in blue-black, black or blue, or the pen's own colour.
  - You can also draw it or type your name.
  - Keep up to six signatures on the phone, for example a full signature and initials. Each can be named, renamed, set as the default or deleted.

## 2.34.1 — A tidier Profile and an updated quick tour

- **Profile**
  - The "Career and learning" section is gone. CV Studio and Simrah Gizmo are still in the Study, Grow and Simrah menus.
  - **Delete my account moved into Personal details**, at the bottom under "Delete your account". It still asks for your password and confirms first. The Privacy page says where to find it.
- **The quick tour now shows what's new**, with new animated slides:
  - **Scan and sort any document**: Simrah Docs.
  - **Remember it with Simrah Gizmo**: a card that flips, a live-quiz leaderboard and a streak.
  - **A CV that gets interviews**: CV Studio, for university and working learners.
  - **Help for life, in one place**: the Medical Desk, Law, Translate, Chef, Image and Code.
  - The tour now covers the whole screen. The top bar, menu and badges no longer sit on top of it, and going Back closes it.
  - Simrah's answer about the tour points to Profile → Help → Quick tour.

## 2.34.0 — Simrah Docs: scanner and document tools

Includes everything in 2.33.0 below.

- **Simrah Docs (new, at /docs)**: a document scanner, PDF toolbox and converter in one, for learners, Business and Research.
  - **Why:** it was built after comparing Adobe Scan, Microsoft Lens (now retired), CamScanner, Genius Scan, Google Drive scan, Apple Notes, vFlat, iLovePDF, Smallpdf, PDF24, WPS and Acrobat. Their common weak points:
    - Scanning, editing and converting are split across apps and paid tiers.
    - Watermarks, daily limits and adverts.
    - Files uploaded to their servers.
    - Weak handwriting and African-language reading.
    - No help understanding the document.
  - **What Docs does differently:** all of it in one place, free of watermarks and limits. Files stay on the phone.
- **Scanner**
  - The live camera finds the page as you hold the phone (the outline turns green when steady) and takes the picture by itself.
  - It straightens pages shot at an angle and removes shadows.
  - Cleaning options: Auto, Vivid colour, Grey, Black & white and Original.
  - It warns about blurred shots and uses the phone's light where available.
  - Seven modes:
    - **Document.**
    - **Book**: both pages of an open book, split at the spine.
    - **ID card**: front and back on one A4 page, true size when printed.
    - **Receipt**: totals read out.
    - **Board**: whiteboards and screens.
    - **Business card**: saved as a phone contact.
    - **Photo.**
  - Without a camera it uses photos from the gallery.
  - Any page can be re-cropped with drag handles, cleaned again or turned later.
- **Opens almost any file**
  - PDF, Word (.docx), PowerPoint (.pptx), Excel (.xlsx), OpenDocument (.odt, .ods, .odp), EPUB, HTML, RTF, Markdown, text, CSV/TSV, JSON, XML and pictures (JPG, PNG, WebP, GIF, BMP, AVIF).
  - HEIC photos open where the phone supports them.
  - Text is rescued from old .doc, .xls and .ppt files.
- **Saves to almost any format**
  - PDF in a choice of page sizes and qualities, Word, JPG pictures (zipped), text, Markdown, web page and Excel.
  - From a receipt's or form's details: CSV.
  - From a business card: a vCard contact.
  - Share straight to WhatsApp or email.
- **Organise**
  - Merge files of any type, split by ranges or every few pages, rearrange (drag, or arrows on a phone), rotate, delete, extract, compress (with a before/after size) and duplicate.
  - **Pages that came from a PDF stay the original PDF page**, sharp and with selectable text, through reordering, merging, splitting, signing, watermarks and page numbers.
  - Scans get a hidden text layer once Simrah has read them, so they can be searched and copied.
- **Sign and edit**
  - Draw or type a signature. It is saved on the phone for next time, and can go on one page or every page as initials.
  - Type on any page to fill in a form, with Today's date, a tick and your name one tap away.
  - Watermarks and page numbers can be added.
  - **Hide private details** places black boxes. The page becomes a picture in the saved file, and the covered words are removed from its hidden text too.
  - Signatures, typed text, watermarks and page numbers stay removable until you save.
- **Simrah understands it** (needs the AI to be switched on):
  - **Reading the text:** print, handwriting, tables, Arabic and Ajami. The text can be corrected, tidied up or read again.
  - **Understanding:** a summary, an explanation in simple words, key details (totals, dates, ID numbers, contacts), deadlines and to-dos, and tables rebuilt for Excel.
  - **Translation** into 20 languages, including Hausa, Yoruba, Igbo, Pidgin, Arabic, French, Fulfulde and Kanuri, with "As a new document".
  - **Questions** answered with the page and quote the answer came from.
  - **Send to Simrah Gizmo** turns any document into flashcards.
  - **Send to CV Studio** turns an old CV into an editable one.
- **Private by design**
  - Documents are kept on the phone, separately for each person who signs in on it.
  - Only page pictures or text you ask Simrah about are sent, and they are not stored.
  - Everything except Simrah's reading works offline.
- **Where to find it**
  - **Learners:** the Study menu, the Simrah menu and the Home shortcuts ("Scan & Docs").
  - **Business:** More → Documents.
  - **Research:** More → Career and learning.
  - Administrators can switch it off (Features → Simrah Docs).

## 2.33.0 — Research tools, Write that sorts itself, a new Medical Desk and CV Studio

Includes everything in 2.32.1 below.

- **Free trials are set by the administrator, per category** (Administration → Research → Free trials, and per person from Users).
  - **Academic Research now starts with a one-day trial** (it was two weeks). Business keeps 14 days. Learners can be given a taste of the Plus plan (off by default).
  - A new length applies to trials that start from now on; a trial already running keeps its end date. An administrator can also set one person's trial from Users ("Set trial", 0 ends it).
  - The trial notice counts in hours on the last day.
- **Write sorts what Simrah makes.** A deep literature search, an autopilot draft or a gap analysis no longer sits between Introduction and Methodology.
  - Your paper's sections stay in the list, in order. Everything else Simrah made is kept on **Simrah's resources** shelves (Literature and searches, Gaps and study design, Plans and proposals, Whole-paper drafts, Other).
  - **File under…** moves any item into a paper section or onto a shelf. **Split into sections** turns a long draft into its sections: it fills an empty Introduction or Methodology and adds the rest.
  - Shelf items are left out of Paper preview and out of every export. New outputs are filed where they belong the moment Simrah saves them.
- **The Simrah chat can be closed inside Research.** Its Close button was hidden behind the research header; the chat now opens above it (and Esc closes it).
- **The Deen home page in Research has no "My Deen" title bar**; inner Deen pages keep Back and their title.
- **Deen (and other Simrah pages) no longer jump back to the learner's layout inside Research.** They open in the research header and navigation with a slim back bar.
- **Three new research tools**, in the Lab, on Research home, in More and on a project's Write tab. All three work offline, and say so.
  - **Critique**: reads like an examiner, a journal reviewer, a supervisor, a methodologist or a devil's advocate. Overall and eight criteria scores, strengths, the exact sentences that cost marks with the fix, the questions to prepare for and what to fix first, plus offline reading checks (clarity, evidence, tone, structure, uncited claims, long sentences).
  - **Natural voice**: a live AI-pattern meter (stock phrases, sentence rhythm, stacked transitions), a light, standard or strong rewrite, optional "match my own writing", and a check that every citation, number and quotation survived. A careful offline rewrite works without AI.
  - **Upload your material in every tool.** Critique, Natural voice and Plagiarism check each have **Upload a file** (Word, PDF, text or Markdown). The file is read on the device and its text goes into the box; nothing but text is sent. In the plagiarism check you can also **upload up to six papers or drafts to compare with** (each is named after its file), and in Natural voice you can upload something you wrote as a sample of your voice.
  - **Plagiarism check**: compares with the project library, your other projects, text you paste and open scholarly papers (OpenAlex), with optional AI web leads. Marks copied, close-paraphrase and overlapping passages, says which are cited or quoted, names the source and gives the overall and uncited percentages.
- **Medical Desk**: a new **Home** with a greeting, an ask box, a call-112 strip, six big tools, a daily health tip, warning signs and your saved items.
  - **Speak to Simrah in Ask Simrah.** A microphone fills the box as you talk. **Voice chat** is hands-free: she listens, answers aloud (emergency steps first), then listens again.
- **CV Studio**: 14 designs (Aurora, Slate, Timeline, Minimal, Monogram, Tech, Boardroom and Nordic are new), each shown as a live thumbnail of your own CV.
  - **Design Lab:** any colour, seven typefaces, text size, spacing, heading style, photo shape, **Fit to one page**, "Suggested for you" and "Surprise me". The preview shows how many pages the CV runs to, with page-break guides.
  - **Phone fixes:** the tabs no longer scroll sideways, the preview can zoom to full size, controls are bigger and nothing hides behind the bottom bar.
- **Simrah Recall is now Simrah Gizmo**, and it is in the Simrah menu with the other tools (the old /recall address still works, and /gizmo opens it).
- **Chef Simrah is for everyone** (it was women only). An administrator can still switch it off.
- The Plans page's Monthly / Yearly switch no longer cuts off its label on a phone.

## 2.32.1 — Recall and CV Studio in the learner menus

- **Learners can now find Simrah Recall and CV Studio.**
  - Simrah Recall is in the **Study** menu and on the Library page.
  - CV Studio is in the **Grow** menu.
  - Both are in the Home shortcuts and on Profile under "Career and learning".
- **The new version number makes phones and browsers load the new menus.** Reinstalling 2.32.0 left them showing their saved copy of the app.

## 2.32.0 — CV Studio and Simrah Recall

Includes everything in 2.31.0 and 2.30.0 below.

- **CV Studio (new, at /cv)**: a full CV builder for learners, Business and Research users.
  - **Start three ways:** from your Simrah profile, by importing an old CV (upload or paste; Simrah sorts it into sections), or blank.
  - **Every section:** profile, experience, education, skills by group, certifications, projects, publications, languages, awards, volunteering, referees (or "available on request") and your own sections, with a photo if wanted. Sections can be reordered and hidden.
  - **Six designs:** Modern, Classic (ATS-safe), Executive, Academic (publications first, chosen for researchers), Creative and Compact, with colour, font and size choices. The preview updates as you type, and everything saves by itself.
  - **Simrah writes with you:** profile summaries to choose from, stronger bullet points, tailoring to a job advert with a match score and missing keywords, an ATS and recruiter check, a cover letter (Word export), interview questions with model answers, and translation into a copy.
  - **Checks on the phone too:** a CV strength score and keyword match work without AI.
  - **Export:** PDF exactly as designed, editable Word (.docx), plain text for job portals, a copy for another job, and a backup file.
  - **Researchers** can pull publications from their research projects.
- **Simrah Recall (new, at /recall)**: AI flashcards and quizzes, built after reviewing Gizmo and fixing where it falls short.
  - **Make a deck from anything:** notes or a file, a topic or syllabus (WAEC, NECO, JAMB, IJMB and more), typed by hand, or imported from Quizlet/Anki text. Decks can be made in English, Hausa, Yoruba, Igbo, Pidgin, Arabic or French.
  - **Five question types:** flashcard, multiple choice, true/false, fill-the-gap and short answer, marked with tolerance for small spelling mistakes. Gizmo mostly offers flashcards and multiple choice.
  - **Real spaced repetition:** each card's next review is scheduled from how well you knew it, with a daily due list, streaks, XP and a week chart.
  - **Six ways to study:** Learn, Flashcards, Quiz (three lives and combos), timed Exam, Match, and **Live** group quizzes with a join code, speed scoring and a leaderboard, for classes and study groups.
  - **A tutor, not only a scorer:** "Explain it, Simrah" explains any card in simple words. Your weakest cards are shown so you can fix them.
  - **Works on poor connections:** decks are kept on the phone and answers given offline are sent when you are back online.
  - **Share decks** with a code; others copy them into their own library.
- **Business and Research**: CV Studio and Recall appear under More ("Grow your people", "Career and learning") and in All Simrah features. Administrators can switch each one off.
- **Fixes**
  - Business users opening a direct link to an allowed Simrah feature are no longer sent back to the Business home.
  - Features added in an update show straight away, even when the app had older settings saved.
  - Word downloads are no longer at risk of being corrupted by a text marker added to the file.

## 2.31.0 — Simrah acts from the research chat; fixes for setup, references, Users and the Medical Desk

Includes everything in 2.30.0 below.

- **Researchers no longer get stuck after saving their profile.** The research profile asked for a topic, stage and phone without enforcing them, while the app required them, so people were sent back to setup in a loop. Now:
  - Topic, stage and citation style are optional.
  - The phone number is asked for on the first step, and local numbers (0803…) are converted to the international form.
  - If anything is still missing, setup says exactly what.
- **Simrah does the work from the chat.** In a project's Simrah chat she can now act, not only advise:
  - **Search the literature:** OpenAlex, filtered by year, most recent or most cited, open access.
  - **Your library:** add the papers she finds, and fill in missing source details.
  - **Your project:** read your sections; write, rewrite or add to them in Write; save notes; change the project (title, question, stage, citation style, target journal) and your research profile.
  - **Tools:** run any of the 43 research tools.
  - **Buttons in the chat:** downloads and page links.
  - **Real papers only:** she cites only papers the search returned or that are already in your library, never invented ones.
  - **What she did** is listed under her reply.
- **Download from the chat in every format.** Any answer can be saved as Word, PDF, Markdown or text; the whole project as Word, PDF, Markdown, BibTeX or RIS (it was Markdown only).
- **References no longer read "Anonymous".**
  - Uploaded papers get their authors, year and journal from OpenAlex, found by DOI or a close title match.
  - "Copy reference" looks up missing details first.
  - Each source has **Edit details** to correct the title, authors, year, journal and DOI.
  - Authors saved as one line of text are split properly.
- **Administration → Users**
  - **Two new roles: Business and Researcher**, alongside Learner and Administrator.
  - **Every plan in one list:** learning, Research and Business, with the plans that fit the account first. Business plans are given directly from Users, without the separate password step, and the owner is emailed the benefits.
  - **Business and Research accounts are identified by their email address**, which is shown as the user ID and accepted by the account tools.
- **Medical Desk**
  - **Ask Simrah gives fuller, easier answers:** a one-line "in simple words" summary, a complete explanation, short sections (what is happening in the body, how it is confirmed and treated, prevention, what to expect) and medical words explained.
  - **More reliable:** it tries once more before giving up on an incomplete answer.
  - **Save as PDF everywhere:** each answer, symptom check, lab result, care plan and SBAR handover has its own button.
  - **Fixed:** a BMI on the boundary (24.98, shown as 25) was labelled with the wrong category.

## 2.30.0 — Gap Finder, Ask your library, the whole research journey, the Medical Desk, plans and trials

Includes everything in 2.29.0 below.

**Research**
- **Gap Finder** (`/research/gaps`, also from Library, Home and More). Upload one or more journal papers (PDF or Word) or pick them from a project library. Simrah reviews each paper: aim, design, sample, findings, strengths, weaknesses (including ones the authors don't state) and the gaps it leaves. She then consolidates them, searches OpenAlex (and the web, when the engine supports it) for similar published work, and compares the two. Where similar work exists she reviews it too and names the gaps still open; where none exists the gap is open. Either way she builds your research on it: working title, question, objectives, design, how it improves on each paper, and next steps.
  - One tap: **Use this as my research question**, **Build my whole research on this**, **Draft my full proposal**, add any similar work to your library, or download the report.
  - Saved in the project. Each paper's review is kept, so running it again costs nothing.
- **Ask your library.** Questions are answered from your own papers, using the full text of uploaded papers, cited as [S#]. Ask about all papers or one ("Ask about this paper"). Suggested questions: methods, limitations, agreements, gaps. Chat with Simrah also draws on the passages that match your message.
- **Longer research questions.** A question or idea can now be up to 3,000 characters (it was 600), with a counter. The profile topic is also 3,000 (it was 300). **Sharpen my question** turns a rough idea into one recommended question, with sub-questions, hypotheses and scope, and offers "Use as my research question".
- **Upload in every research tool.** Every tool box that takes text (critique, proofread, results, summarise, reference check, reviewer comments…) has "Upload a file": Word, PDF, text or CSV, read on the device. Analyse and the Research Lab statistics accept CSV data.
- **The whole journey, start to finish.** 19 new tools: find a topic, aim/objectives/hypotheses, theoretical framework, full proposal, sampling and sample size, ethics application and consent form, data management plan (NDPA 2023), results, discussion, conclusion, limitations, work plan, budget, defence slides, poster, summarise a paper, reference-list check, paraphrase with citation, grant proposal. Tools are grouped Start, Read, Method, Analyse, Write, Publish and present, Do it with me.
  - **Your research journey** (`/research/journey`) shows the ten stages, where your project is, and the tool for each step.
  - **Research resources** (`/research/resources`) lists trusted databases, open-access finders, reference managers, data collection and statistics tools, reporting guidelines, journal checkers and funders.
- **Every academic level and field.** The research profile now lists 58 exact levels in eight groups, from NCE, ND, HND and degrees through MRes, MBA, MPH, LLM, MPhil, PhD, EdD, DBA, DNP, PsyD, higher doctorates, residency, fellowship and academic staff ranks, plus "Other (type it)". Fields cover 186 disciplines in 15 groups. Saved levels outside the list are kept.

**Plans and trials**
- **Research plans:** Scholar, Postgraduate, and Faculty & Professional, each with its own icon and colour, daily research allowance and benefits. They are prepaid monthly or yearly through Paystack (`/research/plans`), and editable in Administration → Research.
  - The plan's icon sits in the research header; it is a crown during the trial.
- **Two-week free trial for every new Research and Business user.** The Business trial was seven days; trials still running are lengthened.
  - After the trial, research tools need a plan. Projects stay readable and exportable. Administration → Research → "Plans after the free trial" switches this off.
  - The trial notice disappears once you subscribe; this also fixes Business, which showed it to subscribers still inside their trial.
- **Subscription email** with every benefit of the plan, plus an inbox note, when a Research or Business plan is paid for or given by an administrator.

**Administration**
- **Learners is now Users.** Accounts are sorted by profile category (Research, Business, University, Polytechnic, Secondary, Professional, Work + study, Not set, Administrators), with category chips and counts.
  - Each account shows the plan that fits its category: a learning plan, a Business plan or a Research plan, with its trial.
  - **Add subscription** gives the right kind of plan, emailed with its benefits. Learning plans that fit the category are offered first.
  - New filters: on a paid plan, on a free trial, trial ended without a plan.
  - `/admin/users` also opens the page.

**Medical Desk** (was Health Desk; see the Medical Desk section of README.md)
- Rebuilt after comparing Ada, Infermedica, K Health, Buoy, Isabel, Glass Health, OpenEvidence, UpToDate, Medscape, Epocrates, Lexicomp, Drugs.com, MDCalc, Nursing Central, Davis's and Medisafe. New tabs:
  - **Symptom check**: structured questions, with conditions ranked by likelihood, urgency, red flags, tests and who to see.
  - **Lab results**: paste or upload a report; each value is checked against its range and flagged high, low, normal or critical, with patterns and questions for the doctor.
  - **Nursing**: care plans, SBAR handover, drip-rate and dose calculations, maintenance fluids and normal vital signs by age.
  - **Calculators**: BMI, blood pressure category and MAP, eGFR (CKD-EPI 2021), pregnancy dates, GCS, ideal weight and calories, and waist-to-height ratio. They work offline.
- **Clinician mode** for health workers gives a differential with evidence for and against, investigations, and guideline-based management that names its guidelines.
- **Offline major-interaction check**: well-known dangerous pairs (warfarin + NSAIDs, sildenafil + nitrates, SSRIs + tramadol, rifampicin + the pill, duplicate paracetamol…) are flagged as you type the medicine names.
- **My readings**: blood pressure, sugar, weight, temperature and pulse, with a trend line. Kept on the device.

**Brand Studio**
- **Place your details yourself, or let Simrah fit them.** For an uploaded template you can choose **Let Simrah fit my details** or **Place them myself**, and switch between the two at any time.
  - Drag each box to move it and drag its corner to resize it; arrow keys also work.
  - Set the text alignment and colour, leave a detail out, or add one back.
  - The template itself is never changed.

## 2.29.0 — Your own templates, untouched; a project bar on phones

Includes everything in 2.28.0 below.

- **Use your own template exactly as it is.** In Brand Studio, "Upload a sample" now offers **Keep my template exactly** (the default) or **Let Simrah rebuild it**. Kept templates are never painted over, recoloured or moved: Simrah finds the empty places where your details belong (by looking at the picture when the Business AI can see images, otherwise by measuring the template's blank areas on the device), **shows you where each detail will appear** (coloured, labelled boxes on your template), and writes your details in, each sized to fit its place. Works for letterheads, business cards, invoices, receipts, quotations, flyers and social posts.
  - **Invoices, receipts and quotations** on your template: the whole document (customer, items, totals, bank details, signature and stamp) is drawn on a transparent layer and scaled into the template's empty area. Older uploaded stationery is no longer covered by a white box. New brand field: `templateBox`.
  - **Letterheads**: the letterhead is saved as you uploaded it, with its empty area; letters (Letterhead studio, sample letter in Brand Studio) are written inside that area, page after page, ending with your signature, stamp, name and title. A letterhead uploaded in Letterhead studio is measured the same way.
  - "Show where my details go" switches the result between the finished design and the marked places.
- **Research on phones: a project has its own bar again.** Inside a project the bottom bar is the project's: **Research** (back to Research home) first, then Plan, Library, Write, Analyse and Simrah. Everywhere else the research bar stays; computers keep the rail and the project's tabs at the top.

## 2.28.0 — Research pages reviewed on phones and computers, Simrah's portrait, Deen in the bar

Includes everything in 2.27.0 below.

- **Research pages fill the page.** Projects, Discover, Lab, research apps and every project page were drawn as a narrow grey box inside the new design; they now use the full business content column, the business cards and the indigo-and-gold palette. Projects, Discover, Lab, apps, the profile and setup open with a business-style page head (coloured per place).
- **The project's tabs** (Plan, Library, Write, Analyse, Simrah) are evenly spaced pills on computers, with the library count as a gold badge, and a scrolling strip on phones. Nothing runs off the side of a phone screen.
- **Profile** opens inside the research environment for researchers (`/research/me`; `/me` sends them there), with the research header and bar.
- **Simrah's portrait** is the Simrah Research mark in the header (instead of a microscope).
- **Deen in the main bar** for researchers who see the Islamic sections (where the administrator allows Deen): Home, Projects, Discover, Lab, Deen, More.
- **The floating Simrah** appears on the research home, Projects, Discover, Lab, apps and More, above the bar on phones. It stays out of project pages (each has its own Simrah tab), setup and the profile.

## 2.27.0 — The research environment in the business design

Includes everything in 2.26.0 below.

- **Research looks and works like Business.** Every research page (home, projects, a project, Discover, Lab, research apps, setup) now opens in the same shell as the business environment: the quiet header with round actions (administration, inbox, help, All Simrah features, your profile) and a "Simrah Research" mark with a microscope; the indigo-and-gold design; a floating dock on phones that becomes a rail on computers, with research icons: **Home**, **Projects** (folder), **Discover** (magnifier), **Lab** (flask) and **More**.
- **A new research home** in the business layout: a hero with the greeting and your active project as the big figure (words written, stage, deadline, a progress bar, sources and sections), gold quick actions (Continue writing, Find papers, Ask Simrah, Upload a draft), **Needs your attention** (deadline, missing research question, empty library, first section, a critique), totals, **Your research, in four places** (Projects, Discover, Lab, More), your projects, recent activity and research tools.
- **More** is a tile page like Business → More: new project, upload a draft, all projects, research apps, research profile, account, My Deen, the study library, All Simrah features and help.
- Project pages take the same palette, their tabs scroll on phones, and nothing runs off the side of the screen.

## 2.26.0 — Brand Studio rebuilt, Marketing Studio as campaigns, a calmer Deen home

Includes everything in 2.25.0 below.

- **Brand Studio, rebuilt (no canvas).** One place for everything with the business's name on it: logo, signature, stamp & seal, letterhead, business card, **invoice, receipt and quotation**, plus flyers, social posts, video adverts and ad copy. Every item starts three ways: **Simrah designs it**, **upload a sample** (Simrah reviews the picture: what it is, what works, what to improve, its layout, colours and type; then rebuilds it with your own details lined up in the same places, fills only details you left empty, and can keep blank stationery as the background), or **pick a style**. Details you give are saved back to the business so every document agrees. Invoices, receipts and quotations are previewed by the same engine that draws the real documents, and "Use this" applies the design to all three. A checklist shows what is ready (logo, signature, stamp, letterhead, bank details, who signs).
- **Navigation fixed.** A strip at the top of every Brand Studio page moves between Brand Studio, Details & style, every item and Write a letter; the bottom bar stays on the same tab throughout. "Invoice & receipt identity" (with the Fabric.js canvas and hash links that broke the router) is replaced by **Business details & document style** (logo, details, bank, signatory, colour, font, layout, invoice preview). The canvas editor is removed from Brand Studio and Social Media Studio.
- **Signatures everywhere.** A Signature page: upload a photo (the paper turns transparent) or sign on the pad; name and title; automatic signing on or off; a live invoice preview. Letterheads can carry your signature, stamp, name and title at the foot, and letters written in Letterhead studio now end "Yours faithfully" with them. Simrah never generates a signature.
- **Business AI can look at a sample.** `/business/ai/creative` takes an optional picture (purpose `brand-review`) for OpenAI-compatible and Google providers; others fall back to the colours read on the device. New brand fields: `signatoryName`, `signatoryTitle`, `tagline`.
- **Marketing Studio, revamped.** One brief (goal, what, offer, audience, when, call to action, contact, language, channels) becomes a whole campaign: headline, a caption for each channel, hashtags, a WhatsApp broadcast, an SMS and a 7-day posting plan (never inventing prices, dates or contacts; "Use my words as they are" works without AI). Every size is designed at once in your brand: square, portrait, story/WhatsApp status, cover banner and an A4 flyer (PDF), with six styles, a colour, a product photo, AI background art and photo enhancement. A 12-second slideshow video (WebM, made on the device) and the 5-second AI video. Campaigns are kept in a library to open, duplicate or remove; the draft autosaves.
- **Deen home.** The header is just a beautiful salam and the Islamic date (no greeting or name). The floating Qur'an button is back at the bottom of every Deen page, the Deen home included, and the button at the top is gone. The sun's path is a slim, elegant band (smaller dots, a soft glow, no overlapping prayer names on phones).

## 2.25.0 — Bring your own draft, signed documents, every hadith in English, a bigger code preview

Includes everything in 2.24.0 below.

- **Research: continue a draft you already have.** Upload a thesis, journal article or publication (Word .docx, PDF, text or Markdown; the file is read on the device, only its text is saved). Simrah finds its parts (Abstract, CHAPTER ONE, 1.1 …, Methods, Results …), adds them to Write in order with their sub-headings, turns the reference list into library sources so [S1], [S2] keep working, renames the project and moves it to Writing. Optionally Simrah reviews it once (one research AI request): what the work is, where it stands, strengths, what needs work and the next five steps, saved in the project; the research question, field and level are filled in when empty. From the Research home ("Upload a draft you already have") or a project's Write tab ("Import my draft").
- **Research: upload papers to your library.** PDF or Word papers you already have join the project library with their full text and abstract (title, DOI and year are found in the text), up to 20 at a time; duplicates are refused.
- **Hadith: nothing left untranslated.** Where the source has no English for a hadith (some of the Muwatta), or translates only the hadith and not the compiler's grading and sources that follow it in the Arabic (at-Tirmidhi, Bulugh al-Maram and others), the reader says so and offers **Translate**: Simrah translates the whole Arabic once, and the translation is kept for every reader after that (a learner may ask for 40 a day).
- **Signature on every invoice, receipt and quotation.** Documents end with a signature section: your saved signature, your business stamp, your name and role and the date are added automatically (Business → Profile → "Sign my invoices, receipts and quotations automatically", on by default; off leaves a line to sign by hand). Approval signatures still take their place when a document went through approval.
- **Coding Studio: a preview you can see.** Code / Split / Preview layouts on computers (Preview gives the page two thirds of the screen and folds the files away), a full-screen preview, and phone, tablet, desktop and laptop widths shown whole, scaled to fit the pane instead of squeezed with scroll bars. The console takes less room.
- **Free encyclopedia for every school subject.** Lessons in every WAEC, NECO, JAMB, IJMB and JSS subject (English, Literature, CRS, IRS, Hausa, Yoruba, Igbo, French, Accounting, Commerce, Home Economics, Civic Education, Computer and more) find their article. Matching is stricter: the subject's own name no longer counts as a match (no more "Philosophy of biology" for a lesson on the scientific method), articles that bring in words the lesson never uses lose, and the lesson's own title is tried first. The repeated "Overview" heading is gone. Wikipedia's request limits are respected (one request at a time, a pause when asked to slow down), and a failed lookup is never remembered as "no article".
- **Phones:** Assets & documents no longer runs off the side of the screen; its actions are buttons and it says whether your signature is added automatically. In the Practical Hub the folded diagram's title no longer runs into "Diagram", the open diagram scrolls with the page instead of covering it, and Simrah's bubble and the Log button no longer cover the Drill tab. The Deen home's floating Qur'an button is gone (the page has its own); elsewhere it is a small round button.

## 2.24.0 — The Islamic Library, a new Deen home, Simrah (the tools place), lessons that explain, accurate diagrams

Includes everything in 2.23.0 below.

- **The Islamic Library** (`/deen/library`), its own place, opened from the Deen home (Library tab and door), Deen Academy and the Simrah features drawer. Shelves for 'Aqidah, the Qur'an and tafsir, Hadith, Fiqh, Family, Seerah, the heart (tazkiyah), Arabic and today's questions, each with **Books** and **Videos** tabs (Islamic videos sorted by subject). Books come from the hadith collections, the Deen catalogue, two **tafsir** works read surah by surah (Ibn Kathir abridged, Ma'arif al-Qur'an; fetched once by the server and kept in `DATA_DIR/tafsir`) and 26 **topic books** gathered from hadith chapters (The Book of Prayer, Purification, Zakah, Fasting, Hajj, Trade, Marriage, Divorce, The Campaigns of the Prophet ﷺ, The Companions, Softening the heart, Manners, Du'a, Faith, Tawhid, Qadar, Knowledge and more). Search across the library; elegant covers in Arabic and English.
- **Library in lessons.** Deen Academy lessons and school pages show the books, chapters and videos from the library that match the lesson.
- **Hadith Collections**: the header and cards read "Hadith Collections"; Sahih al-Bukhari and Sahih Muslim no longer appear twice in Deen Academy.
- **A new Deen home**: greeting with salam, Hijri date and place, Today / Library / Academy / Tools, and doors to the Qur'an, the Library, Hadith Collections, Academy, Duas, Videos, Ask and Qibla.
- **Studio is now "Simrah"** (`/simrah`), one place in the navigation for Coding, Image and Video Studio plus 3D Lab, Build Lab, Brain training, Simrah Law, Simrah Desk, Health Desk, Chef Simrah, Simrah Translate, Identify with Simrah, Simrah News and Reset & Rise, with search. These left the Study and Grow trays. Old addresses still work.
- **Coding Studio redesigned**: an IDE layout on computers (explorer, editor, live preview and console side by side, Simrah as a side panel, one toolbar with a Tools menu); on phones a compact bar and Code / Preview / Console / Simrah tabs. Image Studio no longer has a second video maker inside it (Video Studio is linked).
- **Lessons explain more, at no extra cost.** The lesson prompts now give most of the words to explanation (definition, features, how and why, connections, real life) and fewer to examples, with no extra AI calls. Every school, JAMB and IJMB lesson gets an **"Explained in depth"** section and real labelled diagrams from the free encyclopedia (Wikipedia, CC BY-SA, with credit and licence; Wikimedia Commons pictures). Only the lesson title and subject are sent; results are kept 30 days in `DATA_DIR/lesson-wiki`. Shown only when it fits the lesson. Turned off with the **Encyclopedia** feature switch.
- **Diagrams are accurate.** A lesson only shows a library diagram when the diagram's name is in the lesson title and the subject matches (Classification of Living Things no longer shows electrolysis or the animal cell). Practicals use a fixed practical-to-diagram map. Electrolysis battery polarity corrected.
- **Homepage and link preview**: plans are no longer on the homepage (the Plans page is unchanged); a new link-preview card (`/brand/og-simrah-1200x630.jpg`). WhatsApp may show the old card until its cache refreshes.

## 2.23.0 — Studio, a real Practical Hub, diagrams in every lesson, the Qur'an and hadith library, Business and Research environments

Includes everything in 2.22.0 below.

- **Research on a phone: never trapped in a project.** Inside a project the bottom bar now starts with a Menu tray (Research home, all projects, Discover, Lab, My Deen, All Simrah features, Profile), and the project header has a breadcrumb back to Research home and Projects.
- **"All Simrah features" app switcher** for Business and Academic Research users: a grid icon in the top bar, the bottom bar and the business header opens a searchable drawer of every Simrah feature they may use. **Administration → Features → Business & Research access** chooses, per environment, which features appear (new `envApps` setting; a feature switched off for everyone stays off). Addresses outside what's allowed send the person home with a note.
- **Deen in Business and Research.** My Deen, the Qur'an, Deen Academy, the hadith library, Deen Tools and Islamic videos open from both environments with the standard learner experience, and an away bar keeps the way home in view. Business Deen is on by default (an administrator can hide it, or hide it for one business).
- **Business environment revamp.** A new profile with your logo, plan, owner card, counts and a clear **Sign out** (it warns about changes not yet synced, then clears the session and offline copies). New: **Executive overview** (revenue trend, margin, unpaid and overdue invoices, cash, stock value, customers, goal and task rings, usage), **Templates & generators** (pitch deck, SOP, proposal, service agreement, marketing copy — free offline templates or a full Simrah draft — and a live 12-month cashflow planner with CSV export) and an **Assets & documents** hub (every issued document, saved template and brand asset, searchable). New Business AI tasks: pitch-deck, sop, proposal, contract, marketing-copy, cashflow-plan.
- **Studio** is a new place in the navigation (phone bar and computer side bar) with Coding Studio, Image Studio and a new Video Studio page. Their routes, APIs, credit and permission checks are unchanged. Coding and Image Studio left Build Lab, which now offers study methods, 3D Lab and focus.
- **Practical Hub rebuilt.** Computers get a split-screen workbench: a real labelled diagram (zoom, pan, labels on/off for self-testing, full screen) beside the procedure, bench, observations, data and drills. Phones get a thumb-first bench: a sticky foldable diagram, swipeable step cards, a bottom tab bar and a floating **Log** button. New **Observations** log with readings, units and CSV export. Finishing every step marks the practical complete.
- **Diagram library**: 28 accurate, labelled SVG diagrams (animal and plant cells, heart, flower, microscope, digestive system, eye; circuits, convex-lens ray diagram, plane mirror, glass block, pendulum, Hooke's law; titration, distillation, filtration, electrolysis, atomic structure; water cycle, volcano, meanders, latitude and longitude; Pythagoras, parts of a circle, a quadratic graph, SOH CAH TOA, parallel lines; demand and supply). Geometry is worked out (lens formula, Snell's law, plotted equations). Lessons (school subjects, JAMB and IJMB) show the diagrams that fit their words; subject pages get a diagram gallery. Crisp at any size, light and dark.
- **Hadith library**: Sunan Abi Dawud, Jami` at-Tirmidhi, Sunan an-Nasa'i, Sunan Ibn Majah, Muwatta Malik, Riyad as-Salihin, 40 Hadith an-Nawawi, 40 Hadith Qudsi, Bulugh al-Maram, al-Adab al-Mufrad, Shama'il Muhammadiyah and Shah Waliullah's Forty join the two Sahihs, in the same reader, numbering, search and reading progress, plus **bookmarks**. Books load 20 hadith at a time from the server. Administration → My Deen loads missing books (or reloads ticked ones); a book that fails no longer stops the others. A server that already has the Sahihs fetches the new books once by itself.
- **Deen video sharing fixed.** Share now sends Simrah's own deep link (before, the "share" button only opened YouTube); phones use the native share sheet, computers the share hub, with **Copy link** and a toast everywhere, and **Report**. Shared video, ayah and hadith links now preview with their own title, description, picture and (videos) `og:video` player on WhatsApp, X, Facebook and Telegram.
- **The Qur'an reader, rebuilt.** Uthmani or IndoPak script; Amiri Quran, Scheherazade New or Naskh typefaces served from the app; size and line-height sliders; verse-by-verse or Mushaf mode; light, sepia, dark and night themes; memorise mode. **44 reciters** (Alafasy, Sudais, Shuraim, Maher, Ghamdi, Yasser ad-Dossari, Qatami, Abdul Basit Murattal and Mujawwad, Husary, Minshawi, Juhany, Bandar Baleela, Ali Jaber, Fares Abbad, Hani ar-Rifai, Idris Abkar, Bukhatir, Ajmi, Jibreel, Mustafa Ismail, Shatri, Basfar, Akhdar, Ayyub, Qahtani, Budair, Tawfeeq as-Sayegh, Raad al-Kurdi, Hazza al-Balushi and more); each learner picks their own. Ayah-by-ayah voices preload only the next ayah; full-surah voices follow each ayah from published timings. Sticky compact player, speed and repeat, auto-scroll, lock-screen controls (Media Session) and background play; tap an ayah to play from it, bookmark, copy, share, open tafsir or save as PDF.
- **Emails redesigned** (every email uses the new template: navy masthead, gold rule, clear type, a facts table, Outlook-safe buttons, dark-mode-safe, preheader). **Administrators are emailed for everything**, in the background, with `[Simrah Admin]` subjects: sign-ups, sign-ins (once a day per person), profile updates, payments, subscriptions (new, changed, cancelled, not renewing), Business purchases and new Business workspaces, new Research projects, Studio generations, Practical Hub completions, Deen shares and reports, support messages, server errors, AI problems and repeated failed sign-ins. Each kind can be switched off in Command centre → Email alerts.
- **Plans and homepage.** Plan cards mention Studio, the Practical Hub, diagrams and the Deen library; the Plans page and homepage add "A plan for every environment" (Learners, School/JAMB/IJMB, Business, Academic Research, Studio, Professionals) with the prices the app actually charges. The homepage shows the whole ecosystem, and the link preview (WhatsApp, X, Facebook) describes it.
- **Lighter and better offline.** The first install no longer downloads administrator screens or the 460 KB word list (they're fetched once when opened). Qur'an fonts are cached for good; recitations saved for offline play from the phone for the new reciter hosts too; long lists render only what's on screen; reduced motion is respected.

## 2.22.0 — Research: nothing lost, citations that stay right, a better library

- **Fixed: deleting anything in Research failed** (projects, sections, sources, notes, findings, and projects in Administration → Research). The screens called a delete function the app didn't have.
- **Fixed: saving one project detail wiped others.** Changing only the stage (or any single field) emptied the research question, field and level. A change now keeps every field it doesn't mention, and project settings are merged instead of replaced.
- **Fixed: long chapters were cut silently at 50,000 characters** (about 8,000 words). A section now holds about 60,000 words, and anything longer is refused with a clear message instead of being cut.
- **Writing you can trust.** Saves run one at a time (typing during a save queues one more). Every change is kept on the device until your account has it, and comes back when you reopen the section, with a note saying so. Leaving the section, switching app or closing the tab saves first; closing with unsaved work asks first. The status shows "Saved 13:24", "Offline · kept on this device" or "Not saved · tap to retry". Ctrl/Cmd+S saves.
- **Two devices, one section.** A save over a newer version from another device or tab is refused instead of overwriting it, and you choose: keep mine, use the other version, or keep both (yours becomes a new section). A section deleted elsewhere can be saved as a new one.
- **Citations stay right when a source is removed.** [S#] numbers follow the library order, so removing S2 used to make every later citation point at the wrong paper. Now removing a source updates all your writing in one step: its citations become [citation needed] and later numbers move down (handles [S1, S3] too). You're told how many citations it touches before you confirm.
- **No duplicate sources.** A paper already in the project (same DOI however it's written, same OpenAlex id, or same title) isn't added twice, in Library and Discover; results you already have show "In library · S3".
- **Library search:** sort by relevance, most cited or newest; open access only; Load more (up to 100 results); Try again on a failed search. **Related papers** for any source found through search, and **Copy reference** in your citation style.
- **Discover:** Load more, duplicate-aware saving and Try again.
- **Sections can be reordered** (up and down) in Write; that is the order of the paper preview and every export. Sections with unsaved device changes are marked.
- **Chat:** a failed answer shows Try again and is never sent back to Simrah as if she had said it, or saved into the chat history.
- **Server:** paper searches are cached for 10 minutes and retried once when the database is busy; a bad page number or DOI gets a clear message; paper search follows the Research on/off and OpenAlex settings; an empty AI answer is an error instead of an empty saved section; deleting something already deleted is harmless.

## 2.21.0 — Makeover: one share hub, a grouped side bar, sturdier dialogs

- **One share hub for everything** (new `shareHub.js`). Verses, hadith, duas, book passages, Deen Academy and Nikah/Usrah certificates, circle invitations, invitation links and Quick Solve pictures all open the same sheet: Picture and Text views with a live preview, the phone's own share sheet (the picture goes as a file, and the caption is copied too because many apps drop it), WhatsApp, Telegram, X, Facebook (when there's a link), email, SMS, Copy text, Copy link, Copy picture, Save PNG and a lighter Save JPG. The last option you used is marked. Every option has a fallback, so a phone that can't share files or use the clipboard still ends with the picture saved or the text copied.
- **Deen shares carry proper text and a link back.** Qur'an: the Arabic in ﴿ ﴾, the translation and "Qur'an 112:1 · Al-Ikhlas (Sincerity)", with a link that opens the reader at that ayah. Hadith: the English, the reference and a link to the hadith. Duas: Arabic, how to say it, meaning and source, with a link that opens that dua.
- **Share is one tap in My Deen.** Each ayah has a Share button in its toolbar and under the verse; hadith have Share beside More (copy, PDF, story video). **Duas can now be shared** as a picture or text (before: copy only).
- **Qur'an verse pictures fit the verse.** Short verses are drawn large and centred; long ones (Ayat al-Kursi) now fit in full instead of being cut after nine lines.
- **Story videos:** if sharing the video fails for any reason other than cancelling, the video downloads instead, and the caption is copied.
- **Computer side bar rebuilt** to match the phone dock: Home, then titled, collapsible Study and Grow groups (your choice is remembered), My Deen, a Manage group for administrators, and Profile at the foot. Fixed: the old side bar sorted only a few places, so Simrah Reads, News and others appeared above Dashboard.
- **Phone top bar:** the page title has room again (it was cut to "My …"). Plans is an icon; Sign out and Help are in Profile.
- **Dialogs and sheets** (every module): focus moves in and returns to the button that opened them, Tab stays inside, Escape closes only the top one, the page behind no longer scrolls, a sheet whose content fails to build shows a message instead of breaking, and on a phone they rise as bottom sheets with a grab handle.
- **Makeover stylesheet** (`makeover.css`, loaded last): modern shape, depth and motion, input focus rings, press feedback, shimmer skeletons, thin scrollbars on computers, wider content on large screens, high-contrast and print support, and reduced motion respected. Colours are untouched, so themes, skins and roles keep their look.
- **Floating buttons no longer collide:** the Qur'an button is a compact icon on phones and hides while a tray or sheet is open; the data-use notice moved under the top bar on phones.

## 2.20.0 — A real writing room, Natural voice, journal and publication projects

- **Fixed "Request is too large"** on every Write tool: the AI endpoint capped requests at 16 KB, so any real section failed. Sections up to about 24,000 characters now work with every tool.
- **New editor.** Write like in a document: headings, bold, italic, lists, quotes and tables show as they will look, with no symbols to see or type. Simrah's drafts (including Autopilot) open cleanly. Formatting bar, one-tap citation picker, and a Simrah tool strip.
- **Natural voice** (new): revises text so it reads like you wrote it, with varied rhythm and no stock AI phrases, keeping every fact and citation. Also **Proofread**.
- **Paper preview**: Write now has Sections and Paper preview. See the whole paper as you build it, with citations resolved and references listed, and jump to any section to edit.
- **Journal articles and publications**, not only theses: choose what you are writing and a target journal. New tools: outline, titles/keywords/highlights, cover letter to the editor, reply to reviewers.
- **Word export** no longer prints tags or symbols into the document.
- **Chat and Tools** are now clearly different (navy Chat, gold Tools with the tool count).
- Simrah's drafts no longer carry "(Simrah:)" tags or horizontal rules.

## 2.19.1 — Reasoning models no longer return an empty answer

- **Fixed** "The research model returned an empty answer" with reasoning models such as DeepSeek V4 Flash. The model's thinking was using up the answer budget. Research requests now leave room for thinking, keep it modest, and retry once with a larger budget if the first answer is still empty. If it still fails, the message now says why.

## 2.19.0 — Research environment redesigned, real Word export

- **Word export fixed.** Export now makes a real .docx (title, headings, lists, tables, hanging-indent references, page numbers and the AI-use declaration) that opens in Word, Google Docs and phone apps. Checked with python-docx and LibreOffice.
- **A proper home.** Greeting, an ink card with your research question, progress ring, sources/sections/words and deadline countdown, a suggested next step, quick actions, totals and recent activity across all projects.
- **New navigation.** Bottom bar: Home, Projects, Discover, Lab, Profile. Inside a project the same bar becomes Plan, Library, Write, Analyse, Simrah, so there is one navigation, not two.
- **Discover** (new): search millions of papers, read abstracts, save to any project in one tap.
- **Projects** list redesigned: compact New button, search, filters, progress rings and counts.
- **Tools** are two-column tiles grouped by purpose. **Lab** is one tool at a time (Cite, Stats, Sample) with compact inputs.

## 2.5.0 — Build Lab revamp, real-image 3D Lab, detailed lessons

- **3D Lab now shows real images.** New "Visual lessons" tab: type any topic and Simrah finds real photographs and labelled diagrams from Wikimedia Commons (credited to their creators, with licence links), shown in a zoom-and-pan viewer (pinch, scroll, double-click, keyboard, full screen) with a thumbnail strip. Optionally add one AI illustration (billed like an Image Studio picture, only when you tick the box, price shown). The earlier interactive shapes remain on a "3D models" tab.
- **Detailed answers.** Visual lessons are full handouts: overview, parts to look for, step-by-step how it works, key ideas, real-world examples, common mistakes, exam tips, glossary and a check-yourself quiz, savable as PDF or Word. "Build a labelled 3D scene" explanations are now 220 to 320 words with 6 to 8 detailed steps (they were 2 to 4 short lines).
- **3D Lab moved** out of Build Lab into the Study tray (Courses tray for working learners), with its own cube icon.
- **Build Lab rebuilt as a hub:** Today (momentum score, next best step from your plan, focus sprint timer, quick capture, habits), Goals (your AI planner, unchanged), Studios, Ideas vault, sprint Board, Habits with streaks, Skills with levels and practice hours, one-page Canvas (printable) and a Portfolio of proof you can export. Everything except the goal planner works offline; ideas can be sent to the planner in one tap.

## 2.4.1 — 3D Lab is now reachable

- Adds a "3D Lab" card to the Build Lab page (Build Lab tab → Coding Studio, Image Studio, 3D Lab). The page existed at `/3d-lab` but nothing linked to it, so learners could not find it. Hidden when an administrator switches the feature off.

## 2.4.0 — 3D Lab rebuilt, portrait appears with the lamp

- Fixes the 3D Lab not opening: its stylesheet loader used an invalid selector (`#3d-lab-style`), which raised an error and showed "That didn't load".
- New 3D engine: lit, depth-sorted solid shapes; drag to orbit with momentum, wheel or pinch to zoom, arrow keys and +/- for keyboard use, double-click to reset; pauses when off-screen to save battery.
- 11 models: cube, sphere, torus, cylinder, cone, pyramid, atom (animated electrons), water molecule, DNA double helix, ionic crystal and solar system, each with a short explanation and optional labels.
- Shaded, soft-colour and wireframe surfaces, floor grid, axis gizmo, zoom slider, play/pause, reset view, "Save image" (PNG) and inline project naming. AI-built scenes now show as a ghost of the base shape with labelled, connected parts.
- AI scene requests may now choose any of the 11 base models.
- Sign in and sign up: Simrah's portrait now steps out of the dark only when the lamp is switched on (space reserved so nothing jumps; hidden from screen readers while unlit; reduced-motion safe). Removes the older dim portrait that would otherwise have shown twice.

## 2.3.3 — AI 3D scene builder and feature controls

- AI can now build detailed labelled scenes with connected components, animated flow markers, an explanation and study steps; scene data is safely validated and saved/restored on-device.
- Adds a super-admin feature console listing every application feature with immediate on/off switches. AI 3D Lab has its own switch and respects administrator settings for both learners and API requests.

## 2.3.2 — AI-guided 3D scene building

- Learners can describe a model or concept and ask Simrah to prepare an interactive scene. Requests use configured AI, access controls and usage limits; rendering stays on-device.

## 2.3.1 — 3D Lab and sign-in portrait

- Adds a lightweight 3D workspace to Build Lab, removes Daily Learning, and brightens Simrah’s portrait with the sign-in lamp.

## 2.3.0 — Makeover: lamp sign-in, new Home, business toolkit, study methods


- Sign in and sign up now use the study-lamp scene: pull the cord (or press Enter or Space) to light the lamp, the form comes out of the dark. Includes a "Quick sign in" skip button, an optional soft hum, and invitation or payment links go straight to the form. All real sign-in and sign-up logic is unchanged.
- Light global effects: scroll reveal, button ripple, a soft aurora, a confetti burst for wins. Everything is switched off for people who prefer reduced motion.
- Home: refreshed hero with a pulsing next-step button, "Study methods" shortcut and a daily "Technique of the day" card. The public landing page gets an animated headline and floating cards.
- New Study methods lab (`/methods`): active recall with a gap check, Feynman technique, spaced-review schedule, Cornell notes (printable) and an exam countdown planner.
- Self-employed workspace: time-aware greeting, a "Today at a glance" card, and six new offline tools: Daily sales and expenses with a weekly chart, Pricing and margin, Break-even, Goals and targets, Debts and credit book, Payment reminders (WhatsApp or SMS). Data stays on the device.

## 2.2.2 — Practical Labs fixed for every exam body and subject

- Fixes the Practical Labs Hub page, which never opened: `/school/practicals` was missing from the route table and was being read as a subject id.
- Rebuilds the hub on the practical catalogue (`labs*.js`), so all 50 curriculum subjects and all five exam bodies (BECE, WAEC, NECO, JAMB, IJMB) have practicals: 93 practicals with guides, tables, formulas, quick checks, a virtual bench, data and graph, and exam drills. Previously only about a dozen science subjects were reachable.
- Adds 62 setup illustrations (`diagrams.js`) and step illustrations, a graph module with axis ticks and a best-fit line (`graph.js`), and the missing stylesheet (`css/practicals.css`; the hub was unstyled), following the app's tokens in light and dark themes.
- Marking guides are now built from each practical's own data; drill drafts and data sheets persist on the device; the exam page filter shows that exam's subjects.
- Adds `tests/practicals.test.mjs`.

## 2.2.1 — Mobile profile and canvas sizing fix

- Stacks business profile facts on narrow screens and allows long email, phone and registration values to wrap without colliding.
- Fits the Fabric.js canvas, overlay and touch target together to the available mobile width while preserving the design's aspect ratio and editable coordinates.

## 2.2.0 — Brand documents and Social Media Studio

- Extends the Fabric.js creative canvas to logos, A4 letterheads, invoice and receipt stationery, transparent business stamps and seals, flyers, square social posts, vertical stories and landscape covers.
- Adds image imports, editable layers, text and shape tools, color, font, opacity, rotation, flip, duplicate, alignment, grayscale/sepia/vintage/polaroid/brightness/soften effects, per-asset drafts, undo/redo, PNG/SVG and editable JSON export. Finished letterheads can be stored for correspondence; invoice and receipt stationery can be applied to the business document identity.
- Adds a dedicated Social Media Studio with platform, campaign goal, tone, audience, English/Hausa options, Simrah-generated content packs, editable headline/caption/CTA/hashtags, previews, content planner, and matching artwork canvas. Planner entries are saved locally as reminders; posting remains under the business owner’s control.
- Adds a separately metered `social-media` Business AI purpose and continues to use the existing AI budget and provider controls.

## 2.1.9 — Creative canvas and learner video playback

- Adds a locally bundled Fabric.js creative canvas to Brand Studio: editable text, shapes, image imports, layer ordering, color, fonts, opacity, canvas sizes, templates, undo/redo, local drafts and PNG/SVG export. Users can apply a finished square design as their business logo.
- Refreshes the business workspace mobile surfaces with a fast branded loading state, subtle route transitions, and a responsive canvas editor with touch-friendly layer controls.
- Learners can use the in-app player for eligible direct video files and save them on their device. Existing practical-video routes continue to use the app video experience; YouTube/Vimeo copies remain subject to source permissions.
- Bundles the Fabric.js MIT license with the update.

## 2.1.8 — Business appearance and signature preview

- Apply dark appearance across business pages, cards, forms, navigation, profile panels and Simrah chat; device appearance now also applies when automatic mode is selected.
- Repair the saved signature preview in Profile and document signing. Empty or invalid image values no longer render broken-image placeholders; newly uploaded signatures preview immediately and can restore from this device if the server is temporarily unavailable.

## 2.1.7 — full business feature access and Deen

- Expands administrator feature assignment to the complete Learn with Simrah feature catalogue, including Deen, courses, reads, learning, career and community modules. Approved requests now grant those modules in business access.
- Replaces the reduced business Deen page with a complete hub for prayer, azkar, duas, Qur’an, Ramadan, Zakat, Deen Academy, hadith collections, Islamic books, family circles and wellbeing tools. Business users with Deen enabled can open the existing learner modules, with server-backed business feature gating before entry.
- Adds Deen to the five-item floating business navigation and aligns the Simrah portrait/chat control with the learner app.
- Rebuilds admin business access forms for mobile: readable feature and plan fields, separate feature grants and subscription assignment, duration control, and a complete feature list.
- Shows Today metrics only when a business has records in the relevant module, avoiding empty sales, cashbook, stock or task metrics.

## 2.1.6 — business workspace consistency and operations

- Aligns the business mobile dock with the learner app’s floating navigation pattern and replaces sales/stock assumptions with Today, Workspace, Tools and Profile destinations.
- Updates Today with a responsive full-name hero, business-specific shortcuts and metrics that appear only for enabled modules.
- Adds learner-style review panels for owner/member details, appearance, account security, notifications, help and sign-out. Signed-in users can update their password after confirming the current password.
- Adds a Brand Studio business stamp/seal builder and upload option. Saved PNG seals can be appended beside a signature in the PDF signing preview and exported signed copy.
- Expands Marketing Studio controls for headline scale/alignment, image crop/zoom, format, typography and layout, with saved design settings.
- Keeps prior learner, admin, subscription, Simrah, offline, brand, document and governance features in the cumulative updater.

## 2.1.5 — Business interface consistency

- Today displays the entire business name without clipping.
- Business profile options open on demand in compact review panels, following the learner profile interaction.
- Marketing Studio now groups campaign editing, Simrah creative assistance, preview and video controls in a responsive mobile-first layout using the app design tokens.
- Includes 2.1.4 profile/navigation and feature-request updates and all earlier business workspace changes.

## 2.1.4 — Learner-style business workspace

- Refreshed the business header, profile hero, Simrah floating chat and five-item mobile dock to follow the learner visual language; removed the separate profile icon from the header.
- Expanded profile feature requests to cover Learn with Simrah learner and business modules. Requests no longer ask for a reason.
- Includes the cumulative 2.1.3 fal.ai image and video integration and earlier business workspace updates.

## 2.1.2 — Business workspace profile and design repair

- Fixes the Profile tab crash (`map[page] is not a function`) by routing it to the real business profile; adds a visible Sign out action there.
- Adds business-only Notifications and Support icons to the header, with an inbox view that keeps users in the business workspace. Subscription, profile, and administrator shortcuts remain accessible.
- Reorganizes Brand Studio into logo, document identity, letterhead, and marketing launchers. Adds on-device logo drawing controls and preserves logo uploads, palette extraction, stationery uploads and Simrah design assistance.
- Adds an uploadable letterhead image/PDF to Letterhead Studio for branded letters and proposals. The imported stationery stays on the user's device; the export uses it as the page background.
- Rebuilds the Business Plan draft as a branded, readable live document with editable sections, word count, copy and PDF export. Marketing Studio adds layout, typeface, and headline placement controls for manual design.
- No learner modules, user data, or payment pipeline are removed. Browser speech recognition and AI image tools still depend on device/provider availability.

## 2.1.1 — Business team, companion and creative tools

- A persistent floating Simrah portrait opens a business chat on every workspace page. AI prompt fields in Brand Studio, Marketing Studio, letterheads, grants and plans offer English or Hausa browser dictation.
- Business Profile now separates identity from Brand Studio, stores each person's signature with account-scoped access, shows subscription and feature requests, and provides team invites with WhatsApp/SMS sharing.
- Multi-member enrollment collects contact details and a two-role hierarchy; single-use, seven-day invitations create a dedicated account. Approval records require initiator first, then approver, with in-app/push notification, a consent action and signatures on approved PDF/picture exports.
- Marketing Studio creates locally branded flyers and caption videos, imports designs, and supports optional image generation and enhancement using a separately priced Business AI image model. Administrators may select the existing Meta Contributor for business text tasks, counted in the core AI ledger. Brand Studio extracts palettes and creates starter logos or AI concepts.
- Administration includes a dedicated business accounts page for requests, feature overrides and subscriptions; the business header provides an administrator shortcut. Business plans use the separate business text model.
- Existing learner data, Paystack integration, server worker and core modules are preserved. Image generation requires its own configured Business AI image model and unit cost.

## 2.0.5 — Integrated Self-employed workspace

- Adds Self-employed as a fourth learner criterion, with a guided business profile and required company logo upload. Logos are downscaled and compressed before profile storage.
- Integrates a private, mobile-first workspace into the existing app at `/business`; it uses the business name and logo, with no Simrah brand or learner modules in that route.
- Adds a seven-day, self-employed-only trial, Naira subscription plans, Paystack checkout through the existing pipeline, and server-side access checks. Other learner criteria keep their existing access behaviour.
- Adds business overview, quote-to-invoice, customer list and Kobo-safe cashbook workflows.
- Adds administrator profile controls to grant subscriptions and turn business features on or off. Mutations use existing administrator authorization, password step-up and audit records.

## 2.0.6 — Self-employed onboarding and integrated controls

- Self-employed profiles no longer require school goals, religion/gender, learning preferences, or My Path version details; onboarding focuses on the business profile/logo and contact phone.
- Removed the V2 Control console tile and injected four-tab navigation. Cached pages run a compatibility cleanup; the old `/v2/admin` URL redirects to `/admin`.
- Added business and premium administration controls inside App settings and moved developer telemetry, offline sync/cache controls, and redacted webhook inspection into Developer.
- Retained v2 APIs and audit/security checks, and preserved existing learner records and the existing update/payment systems.

## 2.0.7 — Business studio and separated AI accounting

- Expands self-employed onboarding for sole traders, companies, cooperatives, NGOs/CSOs, community organisations, charities, faith-based organisations, public-sector programmes and social enterprises. Business type and logo are required; funding source, mission/programme area, registration, customers, sales channels, goals and location personalize the workspace.
- Adds on-device branded flyer/image ads, caption-led WebM video ads, letterhead exports, customer/stock tools and a lightweight NGO/business task and grant-application studio.
- Adds locally stored signatures for image and marker-based HTML documents. PDF placement is presented for user review; arbitrary PDF geometry is not silently rewritten.
- Adds CSV and Excel statement parsing, PDF/manual transaction review, exact integer-kobo storage and three-month date coverage checks. The raw statement file is not sent or retained; transactions must be reviewed before import.
- Adds an independent OpenAI-compatible Business AI provider configuration with encrypted key storage, separate call ledger, prices, exchange-rate estimate, cap and provider-payment cycle. It never consumes or writes to Meta/core AI usage. Administration shows both provider estimates and their combined total.
- Admins receive unlimited self-employed business feature access; per-user feature controls include the new business tools. Other learner access and existing payment/admin flows remain isolated.
## 2.1.3 — Business image and short video provider

- Added server-side fal.ai image generation (FLUX Schnell), image editing (FLUX Klein) and queued five-second 768p video (HeyGen). The key stays in encrypted administration settings, and all provider calls are owned and metered separately from Meta.
- Business AI cap reserves budget for queued video jobs; background polling retrieves finished media while fal retains the result. Marketing Studio shows job status and a save link. Local browser video and manual design remain available.
- Added admin image source, fal key, estimated image/edit/video rates, cumulative spend and queued-reservation display. Provider bill remains authoritative; configured rates are estimates.
- Preserved earlier business profile, branding, subscriptions, governance, offline workspace and learner modules in one cumulative in-app update.

## 2.3.1 — 3D Lab and sign-in portrait

- Adds a lightweight 3D learning workspace to Build Lab with interactive cube, sphere, torus and cylinder previews, adjustable material and rotation, and private on-device project saving. It requires no external 3D library, CDN, or new server API.
- Removes Daily Learning from learner navigation and routing.
- Shows Simrah's portrait beneath the sign-in lamp and brightens it together with the form when the lamp is switched on.

## 2.3.2 — AI-guided 3D scene building

- Learners can describe a model or concept and ask Simrah to prepare an interactive scene with a suitable shape, surface, rotation and short guided explanation.
- AI scene requests use the existing coding feature access, configured provider, question limits and AI budget. Scene rendering and project storage remain on-device.
## 2.3.4 — Sign-in portrait cache refresh

- Forces a fresh sign-in module and lamp stylesheet so the portrait reliably appears in already-installed app sessions.

## 2.3.5 — Reliable lamp portrait rendering

- Renders Simrah's portrait from the app's global stylesheet as well as the sign-in scene, so it remains visible after service-worker cache updates.


## 2.6.0 — Moving pictures and Google free AI

- **Watch the lesson.** Every visual lesson now has a short animated presentation: slow pan-and-zoom over the real images, cross-fades, animated captions, a progress bar, an animated flow strip, play/pause, speed control and autoplay when it scrolls into view (off for reduced motion).
- **Moving pictures.** Real animations and short videos from Wikimedia Commons (WebM/Ogg, GIF) with credits; video streams only when played.
- **Natural-voice read-aloud** using Google's Gemini text-to-speech (free tier), with automatic fallback to the device voice. Set `GOOGLE_AI_API_KEY` (or use `AI_PROVIDER=gemini` with `AI_API_KEY`). Optional: `GOOGLE_TTS_MODEL`, `GOOGLE_TTS_VOICE`, `GOOGLE_TTS=0` to disable. Limited to 40 clips per user per hour.
- **Cited lessons.** With `AI_PROVIDER=gemini` and a free Gemini model (for example `AI_MODEL=gemini-2.5-flash`), lessons use Google Search grounding and show a Sources list.
- Imagen, Gemini Image and Veo are not free, so they are not used.

## 2.7.0 — Coding Studio masterclass, studio colours, admin lesson videos

- **Coding Studio rebuilt** as a multi-file workshop: file tree and tabs, syntax colours (HTML, CSS, JavaScript, Python, SQL), line numbers, auto-indent and bracket pairing, Tab/Shift+Tab, Ctrl+/ comment, find and replace, snippets, font size and wrap, autosave, several projects, and templates (web page, to-do app, canvas animation, JavaScript practice, blank).
- **Live preview and console** in a sandbox with its own policy (the previous preview was blocked by the app's strict content policy and could not run scripts). Errors show in the console with an "Ask Simrah to fix" button; phone, tablet and desktop preview widths.
- **Import:** files, a whole folder, a .zip, a .studio backup, pasted code, or drag and drop. **Export:** this file, the project as .zip, a single HTML page, a .studio backup, or copy.
- **Simrah tutor** sees the file, the whole project or your selection; quick actions (explain, find bugs, improve, add comments, quiz me); code in answers can be inserted or replace the file.
- **Studios in Build Lab** redesigned with solid, high-contrast cards (the description text was nearly invisible).
- **Admin lesson videos:** administrators add YouTube, Vimeo or direct .mp4/.webm links, tagged by topic, from the Visual lessons tab. They appear in matching lessons under "Recommended videos".
- **Google credit:** set `GOOGLE_IMAGES=1` with `GOOGLE_AI_API_KEY` to make Image Studio and AI illustrations use Gemini image generation (`GOOGLE_IMAGE_MODEL`, default `gemini-2.5-flash-image`), billed to your Google credit. Off by default.

## 2.8.0 — AI video (Google)

- **Make a short video** in Image Studio and in every Visual lesson, using Google's Gemini Omni Flash (`gemini-omni-1.1-flash`, override with `GOOGLE_VIDEO_MODEL`). Videos are made in the background, play in the page, can be downloaded, and are kept for 7 days.
- **Administrator switch and limits** (3D Lab → Visual lessons → Admin panel): on/off, videos per learner per day, videos per day for the whole app, and quality (360p, 720p, 1080p). Off by default. Administrators are not limited. A failed video does not use up the learner's allowance.
- Needs `GOOGLE_AI_API_KEY` (or the Gemini provider key) on a billing-enabled Google project. Google bills each video to your account; check Google's current price before raising the limits.
- Image Studio's "needs a provider" message now mentions Google.

## 2.9.0 — Player revamp, Google in Keys & services, multi-page code, Study methods with AI

- **Watch the lesson, rebuilt:** cinematic 16:9 stage, segmented progress, chapter list, play/pause/skip, 0.75×–1.5× speed, captions toggle, full screen, keyboard (Space, ← →, F, C, M, Home, End), pauses when you leave the tab or scroll away, remembers your speed, captions and voice choice, and a "Lesson complete" screen with Replay and a jump to the quiz. Robust by design: a broken image becomes a designed scene, natural-voice failures fall back to the device voice, a silent speech engine cannot freeze the lesson, and the next picture and voice clip are preloaded.
- **Keys & services → Google AI:** one place to paste the Google key and switch on image generation, set the image, video and voice models, and press Test. Values saved here take effect at once, with no server restart or environment edit.
- **Coding Studio opens every imported page:** pick any HTML page in the preview, click links between pages (including folders and ../ paths), use the back button, and each page loads the stylesheets and scripts it links to. Selecting an HTML file previews it.
- **Build Lab home** now shows the three Studios at the top of Today.
- **Study methods lab rebuilt with Simrah (AI):** a Coach that recommends techniques; Active recall and Feynman marked by Simrah (score, gaps, mistakes, a simple model explanation); AI flashcards with a Leitner spaced-review schedule, CSV export and decks kept in your browser; Self-test with marking; Cornell notes tidied from rough notes; spaced schedule and AI day-by-day Exam planner, both exportable to your calendar (.ics). Offline versions of recall, spacing and planning still work when the AI is off.

## 2.10.0 — Simrah Health Desk

- **New module: Health Desk** (Grow tray). Ask Simrah through a doctor's, a nurse's or a pharmacist's lens, or all three together, and get a plain answer with an urgency level (emergency, same day, soon, routine, information), possible causes (never a diagnosis), what to do now, what to avoid, warning signs for going to hospital, and who to see and when. Follow-up chips help her ask the right questions, and "Copy a summary for my clinic visit" prepares notes to show a clinician.
- **Emergency first:** words such as chest pain, trouble breathing, stroke signs, seizure, heavy bleeding, poisoning or overdose, severe allergy, a sick baby, pregnancy warning signs, or thoughts of self-harm are detected on the server before the AI is asked. The person immediately sees emergency steps and a Call 112 button, even if the AI is off or slow.
- **Medicines:** type one or more medicines to see what each is for, usual label-style use, side effects, serious effects, who should avoid it, interactions between them, questions to ask a pharmacist, and a reminder to check NAFDAC numbers. With Gemini and web search on, answers cite sources.
- **First aid** works offline: CPR, severe bleeding, burns, choking, seizure, fainting, nosebleed, snakebite, poisoning, allergic reaction, heat exhaustion, sprains, fever and malaria signs, diarrhoea and dehydration.
- **My health** (age, sex, pregnancy, conditions, allergies, medicines) stays in the browser and is sent only when the person ticks "Use my health info". Conversations are kept only for the browser session.
- **Safety rules built in:** Simrah says she is an AI, never diagnoses or prescribes, gives no numeric doses for babies, children, pregnancy or people with liver, kidney or heart disease, never advises stopping prescribed medicine, and encourages young users to tell a parent or guardian. Administrators can switch the module off (Administration → Features → Simrah Health Desk).

## 2.11.0 — Health Desk: save, and sturdier

- **Save:** "Save this consultation" and "Save this check" (medicines) keep your notes on this device. The new **Saved** tab lists them with search; open and continue a consultation, rename it, add your own note, copy or download it, or delete it. **Export backup** and **Import backup** move your notes to another phone. Up to 60 items; a full or blocked browser store is reported instead of failing silently.
- **Emergency warnings now also work in the browser:** the same emergency wording check runs on the phone before anything is sent, so the Call 112 card appears instantly, even offline or if Simrah is slow or down. Server and browser share one list.
- **More robust:** a 70-second limit instead of waiting forever, clear offline messages, a **Try again** button that resends your question without duplicating it, protection against double sending, your half-typed question is kept if you switch tabs, Enter runs a medicine check, damaged saved data is ignored instead of crashing, and imports are validated and size-limited. Replies with missing parts still display.
- Download as a text file, and a clearer "Start over" that warns before discarding an unsaved consultation.

## 2.12.0 — Health Desk: Save as PDF

- **Save as PDF** on a consultation, on a medicine check, and on every item in Saved. It uses the app's branded PDF design (header, your name, page numbers) with the urgency, advice, warning signs, medicines, interactions and a clear "not medical advice" note. Emergency signs are included when they were raised.

## 2.13.0 — Fewer server processes, and long, foundation-first lessons

- **Fixes the "125 of 125 processes" problem.** Shared hosting counts every thread of the app, and one Node instance starts about 13. The app now trims its worker threads at start-up (UV_THREADPOOL_SIZE 2), checks ffmpeg and yt-dlp one at a time instead of together (yt-dlp starts several programs of its own), checks them at most once an hour, and runs every ffmpeg job on one thread. Administration → Command centre → System health has a new "Threads and processes" line that shows how many of the account's slots are in use.
- **Lessons are now a 15-minute read or more.** School (JSS, SS, BECE, WAEC, NECO, JAMB) and IJMB lessons are written at 2,200 to 2,800 words, from a detailed outline Simrah first makes for each topic (prerequisites to re-teach, 8 to 12 sub-topics, local examples, how examiners ask it, common mistakes). The outline is kept and shared, so it is made once per topic.
- **Written for learners with weak foundations.** Every prerequisite is re-taught before it is used, in short sentences, with examples from farming, markets, tailoring, mobile money, solar power, the harmattan and Sallah, and Nigerian names and naira.
- **The lesson player now shows the whole lesson**, one section at a time, with quick checks spread between sections (it used to show a few short cards, about 2 minutes). Lessons already written are re-sectioned automatically at start-up, with no AI cost.
- **Short lessons are rewritten.** Lessons in the catalogue shorter than about 12 minutes are rewritten in the background, a few at a time, within the AI budget, and old short copies are no longer reused. A lesson rebuilt by hand is also written the long way. Administration → School subjects has a new "Lesson length" card with the average length, the number still short, a switch, and a "Rewrite now" button.
- Reading time is now worked out at 120 words a minute everywhere (the catalogue used 200).

## 2.14.0 — Deen Academy videos, Business AI and a much more customisable app

- **Videos for everything.** Admin → Videos now builds videos for Deen Academy (every faculty, subject, book, Nikah and Usrah), school, university and professional certification courses. The separate "Islamic videos" and Nikah/Usrah video lists are replaced by Deen Academy.
- **Videos appear inside their lesson.** Pick the lesson when you add a video (or let the matcher choose) and it shows as a shelf on that lesson page automatically.
- **Business AI** can now run on Google Gemini (text) and Google images as well as Meta and fal.ai, fixes a fault in "Meta" mode when the main provider is Gemini, and has a **Test** button under Keys & services, plus a status and spend card in Business administration.
- **Customise** now has: app name, tagline and footer; colours (light and dark), letters, corner roundness and text size; hiding, renaming and reordering menu items; a scheduled announcement bar; and download/import of everything. Your own CSS and word changes stay.
- **Modules** gain three blocks: Questions and answers (tap to open), Table, and Link cards.

## 2.14.1 — One course per exam: less repeated AI cost

- **JSS 1–3 are one BECE course, SS 1–3 are one WAEC course, and NECO shares every lesson with WAEC.** Only IJMB and JAMB stand apart. Choosing a class (for example SS 2) now opens the combined course instead of building a separate one.
- Administration's build and past-paper lists no longer offer per-class courses; courses already built keep working.
- A lesson that is being written is now written once: if WAEC, NECO or an older class course need the same lesson at the same moment, the others wait for it and reuse it.
- A combined course never teaches the same topic twice, even if two classes list it.

## 2.14.2 — Business sign-in fixes

- **Business no longer says "sign in again" when the real problem is something else.** Any failure to start a Business or planner session (a busy server, a 403 from a proxy or a different web address) was shown as "sign in". Now only a genuine sign-out says that; a busy server says so, and the app retries three times first.
- Business checks that a request comes from the app itself now accept the address the browser actually used (with or without www, behind a proxy that hides https), not only the address saved in APP_ORIGIN.

## 2.15.0 — Business, redesigned

- **New look ("Adire").** Deep indigo cloth-pattern headers, a marigold accent, big naira figures, and your own brand colour kept where it matters. Phones get a floating dock; computers get a side rail. Dark mode follows the app setting.
- **A real home screen.** A live "today" ledger (profit, money in and out), quick actions, a "Needs your attention" list (unpaid invoices, low stock, documents to sign, tasks), key numbers, recent documents and the offline calculators.
- **Workspace and Tools were the same page; now there are five clear places:** Home, Sell & stock, Money, Grow and More. Each groups its tools by job. "All tools" is one searchable list for everything.
- Old links to Workspace and Tools open All tools. Tools on a higher plan show a small "On higher plan" tag instead of a dead end.
- Business pages use the full screen width on computers; banners show on Home only; missing icons added; profile header text is readable.

## 2.16.0 — Simrah: Learn. Earn. Live.

- **The app is now just "Simrah", with a new slogan: "Learn. Earn. Live." and "One app. One world. One companion."** New home page (three worlds, Business, one companion, plans), a new login lamp and login page, a new WhatsApp/Facebook/LinkedIn preview card, and updated page and install text.
- **"Self-employed" is now "Business account"** in every label and message. Existing accounts are unchanged.
- **Brand Studio: no canvas needed.** Logo, Letterhead, Business card, Stamp and seal, Flyer and poster, Social media post, and Ads and captions each have their own tool. Pick "Design it for me", "Use my sample" (upload a design, or your existing letterhead to use as it is) or "Pick a style". Simrah asks for the details, can ask smarter follow-up questions, reads the colours from your uploaded logo and samples (brand memory), and you change the result by typing what you want changed. Works without AI too, with a simple version drawn from your answers.
- **Simrah Business Coach.** Reads your daily sales, spending, invoices and stock on your device, shows today's moves, and answers questions like "find me profit" or "beat my competitors" in short numbered steps. It advises only; it never sends messages or moves money.
- Invoice and receipt styling moved to "Invoice & receipt identity" inside Brand Studio.

## 2.16.1 — One set of lessons per exam, and a new look for organizations

- **No more repeated lessons.** SS 1, SS 2 and SS 3 courses repeat WAEC, NECO shares WAEC, and JSS 1 to 3 repeat BECE. The AI upgrade queue was still rewriting each of them separately, so the same lesson was paid for up to five times. Now only the WAEC or BECE course is rewritten. Its finished lessons (questions included) are copied into the repeat courses by topic title, and any queued or paused upgrade jobs for the repeats are cancelled automatically. IJMB and JAMB stay independent.
- **Organization learner page rebuilt.** A branded header with a progress ring, your stats, a "next lesson" card, clean subject cards with progress bars and offline saving, certificate progress, AI credit, and learning tools. This fixes the broken layout where text ran together.
- **Organization workspace rebuilt.** Headline numbers (learners, seats in use, average progress, completed), seat purchase, create learner accounts, sign-up codes, and a searchable learner roster with progress bars and seat status.
- **Admin organizations module rebuilt.** An overview with totals, a card per organization with the key actions up front and the rest under "More actions", and a five-step "New organization" form (who it is for, link preview, tools, subjects, certificate).

## 2.16.2 — Real app preview, and a new sign in and create account

- **The home page now shows the real app.** The phone on the home page shows actual Simrah screens (School, Business account, My Deen) instead of a sketch, and still switches between Learn, Earn and Live.
- **Sign in and create account rebuilt.** Sign in and Create account are tabs; Personal or Organization is a clear choice; labels, phone field (country and number now stack on small phones, so nothing is cut off), password strength meter and error messages are tidied; a short trust row sits under the form; desktop is a balanced two-column layout. Updated wording for joining an organization.

## 2.17.0 — Organization workspace, services and certificates

- **Dedicated organization administrator.** A Simrah administrator creates the organization's admin login. That account needs no profile, categories or onboarding: it signs in and lands in its own workspace with five tabs: Home, Learners, Services, Share and Account. It cannot wander into the learner app.
- **Organization learners get a short navigation of their own**: Home, Courses (IJMB for IJMB programmes), Services, AI credit and Profile.
- **Services.** Learners see every Simrah feature: included, needs AI credit, or request access. Requests go to the organization's administrator, who approves or declines in Services. AI features still need AI credit.
- **Links that work on a phone.** Learner link and Organization link now show in full with Copy (with a fallback), Share (phone share sheet or WhatsApp) and Open, in the workspace and in Administration.
- **Certificates open for organization learners** (they were blocked) and fit phone screens, including the live preview in Administration.
- **Home** next-step card has solid, readable text and a full-width Continue button on phones.

## 2.18.0 — Academic research, video adverts, lesson-upgrade check

- **New learner category: Academic research.** Its own five-step profile (level and institution, field and topic, methodology and stage, citation style, and how Simrah works with you: Guide me, Co-author with me, or Do the research with me). Researchers get their own navigation: Home, Projects, Lab, Study, Profile.
- **Research projects.** Library (search OpenAlex, add sources), Write, Analyse, Tools and Autopilot. Simrah drafts, reviews, critiques, builds evidence matrices, literature reviews, methods, instruments, abstracts, viva preparation and journal suggestions, and can run the whole pipeline. A contribution log records who did what, for the AI-use declaration. Simrah is told never to invent citations or data.
- **Research lab and tool comparison.** Citation formatter (APA7, Harvard, IEEE, MLA, Chicago, Vancouver), descriptive statistics and t-test, sample-size calculator; a page comparing Elicit, Consensus, SciSpace, ResearchRabbit and Scite and what Simrah adds.
- **Best model for research.** Administration → Simrah engine → "Research model" (or AI_RESEARCH_MODEL) sets the model used by this module.
- **Business: video advert maker** (Brand studio → Video advert): script with Simrah, photos, format, length, music, preview, make and download.
- **Administration → AI engine → Check lesson upgrades**: counts and word-for-word samples showing lessons are written once and shared by repeat courses.
- **Certificate** no longer repeats the issuer name when it matches the organization.

## 2.18.1 — Research gets its own AI provider, admin module and a phone-first project screen

- **Research AI on OpenRouter.** Administration → Research → Provider settings: choose OpenRouter, add the key (stored encrypted), a research model (for example anthropic/claude-opus-4.5) and an optional fast model, and the model's price so learner AI credit is charged correctly. Research then runs on its own provider; the app's main AI is untouched. Leave it on "Use the app's main AI" to share it instead.
- **Administration → Research** (new): test the research AI, switch Academic research, Autopilot and web search on or off, set a daily AI-call limit per researcher, see researchers, projects, calls, tokens, heaviest users and recent failures, and open or delete any research project.
- **Developer:** "View as" now includes Academic research; two new on-demand checks, "Research AI check" and "Research summary".
- **Project screen redesigned for phones:** clean header with stage, sticky scrolling tabs that keep the active one in view, and every AI action as a tidy row (what it does, one tap to run, answer opens in place with Copy).
- **Fixed** AI answers showing "[object Object]".

## 2.18.2 — A research workspace you can actually work in on a phone

- **New navigation.** Five fixed tabs that always fit the screen: Plan, Library, Write, Analyse, Simrah. No sideways scrolling. The stage of your research (step 1 of 8) is one tap away, and a "next step" card tells you what to do now.
- **Export.** Word (.doc), PDF, Markdown, BibTeX and RIS. Your [S1]-style citations become real in-text citations and a reference list in APA7, Harvard, IEEE, MLA, Chicago or Vancouver, and a declaration of AI use built from the contribution log is added if you want it.
- **A real writing editor.** Sections with autosave and word count. Select any text and Continue, Improve, Shorten, Expand, Cite or Critique it, then Replace, Insert below or Copy. Sections show who wrote them: You, Simrah or Together.
- **Ask Simrah chat** that knows your question, library and sections, can search the web on request, and can save any reply as a note.
- **Every tool asks you first.** Each Simrah tool opens a form for what it needs plus your own instructions, and you choose whether to keep the result (Save to Write or Save as note).
- **Library:** search or paste a DOI, add by hand, numbered S1, S2… so Simrah cites only what you hold. **Analyse:** paste numbers for instant descriptive statistics, correlation and t-test, and save results as findings.
- Simrah now sees your library and what you have written in every task.
