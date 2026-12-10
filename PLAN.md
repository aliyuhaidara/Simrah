# StudyLoop — product plan (v0.1 pilot)

Working name: **StudyLoop** (set `APP_NAME` to rename). Standalone web app on its own subdomain, installable on a phone (PWA), private pilot by invitation.

## The problem we are solving

Self-study from long course modules fails for three reasons, not one:

1. **Overload** – a 120-page module has no visible start, middle or end.
2. **Passivity** – reading and re-reading feels like work but builds little memory.
3. **Isolation** – nobody checks in, asks questions, or notices progress.

So "summarise my PDF" is not enough. The app has to turn material into a *path*, make every session *active*, and make progress *visible*.

## Core loop

Upload → **Course map** (topics, time estimates) → **Learn** a topic in bites → **Check** (2–3 quick questions) → cards join **daily review** (spaced repetition) → **Quiz / Speed round / Mock exam** → mastery and streak go up → tomorrow's plan adapts to weak topics and exam date.

## v0.1 features

| Area | What the learner gets |
|---|---|
| Upload | PDF, Word, PowerPoint, text; photos of pages (read by AI vision); audio/video lectures (AI transcription). |
| Course map | Material split into topics with reading time and a mastery ring per topic. |
| Learn | Plain-language explanation, key points, key terms, an analogy and a worked example, "explain it differently", read-aloud, and the original text one tap away. |
| Bite mode | The topic as a short sequence of cards with quick checks between them; XP on the way. |
| Flashcards | Auto-generated cards with spaced repetition (SM-2), "Again / Hard / Good / Easy". |
| Quiz | Multiple choice, true/false, fill-in-the-blank; instant feedback with the explanation and the source sentence. Adaptive: weak topics come up more. |
| Speed round | 60-second blitz for fun and recall speed. |
| Mock exam | Timed, mixed topics, score by topic, review of every mistake. |
| Tutor | Ask anything about the material; answers cite the passages used. |
| Motivation | XP, levels, daily goal, streak, activity calendar, topic mastery (New → Learning → Familiar → Mastered). |
| Plan | Exam date countdown and a daily plan: cards due, next topics, one quiz. |

## Engine: works with or without AI

- **Built-in engine (no key, no cost):** structure detection, key-sentence extraction, definitions → key terms, flashcards, MCQ / true-false / fill-blank questions with source quotes, passage-search tutor. Honest labelling: "auto-extracted".
- **AI engine (optional):** Anthropic, OpenAI, Gemini, Meta (Model API) or BytePlus (ModelArk) via `AI_PROVIDER` / `AI_MODEL` / `AI_API_KEY`. Adds real simplification, analogies, examples, better questions, tutor answers, OCR for photos and transcription for audio (OpenAI or Gemini). Every AI call is logged with token counts so cost is visible.
- The provider can be switched at any time; generated content is stored so it is paid for once.

## Architecture

- **Zero npm dependencies.** Node.js 22.13+ built-ins only (`node:http`, `node:sqlite`, `node:crypto`, `node:zlib`). Nothing to install on cPanel; startup file `server.js`.
- pdf.js (Apache-2.0) vendored for PDF text extraction; DOCX/PPTX read with a built-in ZIP/XML reader.
- SQLite database outside the web root; uploads stored outside the web root.
- In-process job queue with persisted status; unfinished jobs resume after a restart.
- Vanilla-JS single-page app (no build step), mobile-first, light/dark themes.
- Security from day one: invitation-only sign-up, scrypt passwords, HTTP-only session cookies, same-origin checks, login throttling, strict security headers and CSP, per-user data isolation, upload type and size limits, admin created only from the server terminal.

## Later (after the pilot tells us what matters)

Study groups and shared packs, voice tutor, handwriting practice, printable revision sheets, past-question import, offline mode, Paystack subscriptions for a public launch, Academy integration.

## v0.2 — from "read it" to "understand it, use it, teach it"

Feedback from the first look: the app captured irrelevant opening pages, felt flat, and merely reshuffled the text. The goal is that a student does not just read or memorise, but understands, applies, and can explain it to someone else — the opposite of copying an answer from an AI.

| Need | What changed |
|---|---|
| Only relevant content | Front/back matter detected by heading and by content evidence (bio/thanks/legal language near the edges of a document); set aside, never lost, restorable with one tap. |
| Understanding | Lesson steps follow a learning arc (curiosity → idea → real life → practice → apply → teach back). Questions emphasise understanding and scenarios. |
| Real life | A real-world scenario per topic, close to the student's own field when a profile exists; a "where I'd see this" explanation on demand. |
| Knows the student | Onboarding profile + quiz results are a context block for the AI; coach nudges; the tutor adapts. |
| Beyond the upload | A labelled "added by your tutor" layer, plus "go beyond my notes" on demand and in the tutor. |
| Impact others | Teach-back (explain in your own words, get feedback) and a ready-to-send explainer to share with a friend or classmate; one-off XP for sharing. |
| Storage | Compression, dedupe, originals deleted after extraction, quota. |
| Look and feel | New logo, glass navigation, gradients, animation, light/dark. |

Not yet: voice teach-back (speech to text), study groups and sharing packs between students, institution-specific syllabi, offline mode beyond the app shell, a partner/parent progress view. Candidates for v0.3 once Simrah has used it on real modules.


## v0.3 — Learn with Simrah (pilot final)

- Renamed to Learn with Simrah. Simrah is the face of the product: assistant (how it works), tutor (answers from uploads), and coach (what to study today, quizzes).
- Two audiences: students and working professionals preparing for certifications, memberships and licensing exams. The profile captures which, and the AI prompts adapt.
- Public landing page and Plans page; plan limits built in but switched off for the pilot (BILLING). Monetization strategy in MONETIZATION.md: freemium consumer plans (Plus ₦3,500/mo, Professional ₦9,500/mo) + per-learner Teams plans for tuition centres, universities and employers; Paystack payment links first, subscriptions + webhook later.
- Next: Paystack webhook, referral credits, team cohort dashboard (shared material, progress reports, branding), certificates.


## v0.5 — answers on the spot, real exam practice, works anywhere

Feedback from the pilot: lessons sometimes just repeated the material; practice was multiple choice only; there was no way to get help with a single question; nothing worked without data; and professionals wanted something more serious. What changed:

| Need | What changed |
|---|---|
| A question, answered now | **Quick Solve**: photograph, upload or type any question and get the answer with the working (step by step, just the answer, explain simply, or hints only), then follow-ups. It is the centre button of the menu. |
| Lessons that actually explain | With the AI on, **every lesson is written by the AI from the first upload**. The time limit that silently switched big uploads to the basic engine is gone; a lesson the AI cannot write right now is a marked stand-in that is rewritten automatically in the background (older courses too, progress kept). Thin material such as a syllabus is taught from the AI's own knowledge instead of being repeated back. |
| Real exam practice | Fill-in, short-answer, scenario and essay questions alongside multiple choice; written answers marked against marking points with feedback and a model answer; mixed papers with written questions last. |
| Past questions | Upload a past paper and the questions are extracted with worked answers; or the AI searches the web for past papers and writes practice in their style, listing its sources. These are labelled as practice modelled on past papers, not passed off as copies. |
| No data, no problem | Courses are saved on the device automatically. Lessons, flashcards, quizzes and mock exams work offline, are marked on the device, and sync later. Quick Solve, uploads and chat need a connection. |
| A serious tool for professionals | Choosing "professional" switches to a formal workspace: exam readiness, study time against target, where marks are being lost, case-study practice, executive briefs, and a branded study record (CPD log) with the learner's picture that saves as a PDF. |
| First impression | A shorter homepage with one product picture; a larger logo with the name beside it on every screen. |

Known limits: offline marking of written answers is a rough keyword match (the AI marks them properly when online); web search for past questions needs the Gemini, Anthropic or Meta engine and depends on the provider plan; photos of handwriting are only as good as the picture.

Next: Paystack webhook; cohort dashboards for institutions; voice answers; per-paper exam blueprints (mark allocation and timing taken from the real exam); camera crop before solving.

## v0.6 — build once, study many times (the course catalogue)

The most expensive thing the app does is build a course: AI calls, and minutes of waiting. Two learners on the same programme were paying that cost twice for the same module. v0.6 lets the work be done once.

- **Catalogue**: finished courses any learner can add in one tap. Search, subject filter, preview (outline + first lesson), Add. The copy is the learner's own; progress stays private.
- **Decisions taken**
  - *Copy, don't share a live course.* Each learner gets their own rows (lessons, questions, cards). Every existing query is already scoped to the owner, so nothing about privacy or progress had to change, and a copy survives the original being edited, withdrawn or deleted.
  - *A listing is a snapshot file*, not a pointer to someone's course (`DATA_DIR/catalogue/<id>.json.gz`).
  - *Nothing enters by itself.* The owner offers it or the administrator adds it; default mode is "learners offer, you approve". Owners can mark a course private, and withdrawing a course the administrator added makes it private.
  - *Only complete AI courses* can be listed, and copies are excluded from the background AI upgrade and from the learner's AI-lesson allowance.
- **Why it matters commercially**: the catalogue is what a school or training firm actually buys — one official set of courses for a whole cohort (see Teams in `MONETIZATION.md`). It also cuts AI cost per learner towards zero for popular courses.
- **Next, if the pilot wants it**: push a refreshed listing to learners who already added it (keeping their progress); a public, sign-up-free preview of the catalogue on the homepage; ratings / "report a problem"; private catalogues per institution (cohort codes); paid premium courses.

## v0.9 — Learn with Simrah: a paid AI behind a free pilot

Two things changed at once. The app got its final name, **Learn with Simrah** (the companion is Simrah), and the AI engine moved onto a billed Gemini account. The second one shapes the release: every lesson written and every question answered now costs real money, so the pilot needs a ceiling that learners can live with and an administrator can see.

**What it costs, and the model.** `gemini-3.5-flash-lite` is the main model: about $0.30 per million tokens in and $2.50 out, with thinking off by default. A course is roughly $0.10 to $0.20 to build; a Quick Solve is well under a cent. `gemini-3.1-flash-lite` is cheaper still and suits the small jobs (`AI_FAST_MODEL`); `gemini-3.8-flash` is the strongest Flash and can be used for Quick Solve alone (`AI_SOLVE_MODEL`). Administration now turns the logged token counts into an estimated monthly spend, and an optional monthly cap pauses new AI work when it is reached.

**The allowance.** Two course uploads and two Quick Solve questions a week per learner, thirty questions to Simrah a day. An upload is one build, however many files; the catalogue is free and unlimited, which makes it the cheap path we want people on; studying what exists is never limited. Work that produced nothing is handed back.

**Asking for more is a conversation, not a wall.** A learner who runs out sees why, when it resets, and an **Ask for more** button. The administrator sees the request beside the learner's standing and answers with a number of their choosing, once or every week, or declines with a note. The learner is told. This keeps cost decisions with the person paying the bill while never leaving a keen learner stuck without a route.

**The first upload has to pay off fast.** Nobody should wait for a whole module before finding out whether the app is any good. The build screen now lists lessons as they are written and offers lesson 1 as soon as it exists; the "ready" screen shows what one upload turned into; finishing a lesson shows the streak, the day's goal and the next lesson one tap away. Today leads with that single next step.

**A calmer student app.** Light chrome, flat navigation, fewer cards, one typeface. Simrah floats at the bottom right of every screen, on phones too. The Professional workspace keeps its denser, formal look.

**Next.** Measure real cost per course from the spending page after two weeks of pilot use and tune the allowance; decide whether paid plans should buy bigger allowances rather than separate limits; move the Gemini adapter to the Interactions API when it can be tested against a live key (generateContent is now marked legacy by Google but still supported).

## v1.0 — presentation release: paid plans, control, and reasons to come back

**Plans priced against the AI bill.** Each AI-built course costs about ₦270, a Quick Solve ₦8–25, a question to Simrah ₦2–3. Plans therefore sell monthly *allowances* of exactly those things (uploads, Quick Solves, past-question sets, questions a day), while studying stays unlimited and catalogue courses stay free. Starter is free; Plus ₦3,500; Professional ₦8,500. A typical subscriber's AI cost is about 40% of the price; the monthly budget cap and the live estimate in the plan editor guard against heavy users. Prices and allowances are data the administrator edits, not code.

**Payment that runs itself.** Paystack subscriptions through the API: checkout, verification on return, signed webhooks for renewals, cancellations and failed charges, and a hosted page for learners to manage their card. The free pilot keeps running until the administrator flips one switch.

**The administrator as a super user.** One App settings page: charging, plans, Paystack, feature switches, sign-up mode, an announcement, nudges, a message to everyone, the company name. Per account: role, plan, pause, temporary password, delete.

**Reasons to come back.** A daily nudge written from the learner's real situation (exam countdown, streak, next lesson), a Sunday recap, an inbox, achievements, and share pictures that carry the brand onto WhatsApp. "A product of HAIDAR IT SOLUTIONS" wherever the app introduces itself.

**Next.** After two weeks of paid use: compare real AI cost per plan with the estimate and tune allowances; consider an exam-season pass (3 months) and a referral reward (a free month of Plus for each friend who subscribes); private catalogues for partner institutions.
