# Learn with Simrah (StudyLoop)

An AI study companion for students and working professionals. **Simrah** — the in-app assistant — answers questions about the platform and about the learner's own uploads, plans their day and coaches them. The app turns course material (PDF, Word, PowerPoint, text — and with the AI engine, photos and lecture recordings) into bite-size lessons, flashcards with spaced repetition, practice quizzes, speed rounds, timed mock exams and a tutor that answers from the learner's own material. XP, streaks, daily goals, topic mastery and an exam-date study plan keep learners coming back.

See `PLAN.md` for the product thinking and roadmap, and `MONETIZATION.md` for plans and pricing.

## One chat: several jobs, data, plugins and Unrestricted chat (v2.59, joined in v3.6)

There is no Chat or Work mode. `severalJobs` (`public/js/work/planner.js`, shared with the server) decides whether a message is several separate jobs; those go to the job engine, and everything else is answered as before. With no connection the phone does the jobs it can (`public/js/chat/jobs.js`). Sheets are analysed on the phone. The job engine can also build Excel, Word and PowerPoint files (v2.59.1): `src/work/files.js` has the workbook templates and the file description format, `src/work/moreTools.js` the extra built-in tools.
Administrators can watch AI use live (v2.60.0): Administration → Live AI usage shows calls running now, finished calls as they happen, and totals by person and by task (`src/aiLive.js`, `src/routes/aiLive.js`). In Research, Simrah's notes are filed one per place (a section, a tool, or general notes) and sections are matched by what they are, with repeats left out (`src/researchFiling.js`).

Simrah Next (v2.64): everyday-assistant features (voice chat in Nigerian languages, WhatsApp chat, local knowledge, the trader's book, routines, bills and transfers, family accounts, passes, the new chat screen) are built in but not live. Administration → Simrah Next has one switch that makes them live for everyone (administrators can try them first), a switch per feature, the local facts, pass prices and the VTpass keys (stored encrypted). Server `src/simrahNext.js` and `src/routes/next.js`, phone `public/js/next/`.

Pocket Simrah (v2.62): a small on-phone language model with no AI request. In Administration → Jobs and data → Pocket Simrah, download the model to the server (or put a `.gguf` at `DATA_DIR/pocket/model.gguf`) and switch it on; learners then download it by tapping Simrah at the top of the chat. Runtime `public/vendor/wllama` (MIT), phone code `public/js/pocket/`, server `src/pocket.js` and `src/routes/pocket.js`.

Writing on documents (v2.61): attach a PDF or photo in the chat and say *"add my name and signature as no. 4 in handwriting"*. The AI plans the edits from page pictures (`POST /api/docs/plan-edits`, `public/js/docs/editplan.js`), the phone writes them in (`public/js/docs/docedit.js`, handwriting font `public/fonts/simrah-hand-caveat.woff2`), and Simrah checks the result once. The job engine shows attached pictures and scanned pages to the AI.

Several jobs at once and data analysis are on; Unrestricted chat is **off** for everyone until an administrator turns it on in Administration → Jobs and data in Simrah AI.

- **Several jobs at once**: built-in tools first, then plugins, then free sources, then one batched AI request. Endpoint `POST /api/chat/work/stream` (needs the `work` feature). Code: `src/work/` (`planner.js`, `builtins.js`, `engine.js`, `plugins.js`, `policy.js`) and `src/routes/work.js`.
- **Unrestricted chat** lifts the app's chat limits for the people it is given to (feature `unrestrictedChat`). The monthly AI budget and the model's own safety rules still apply.
- **Plugins**: `owner/repo[@ref]` from GitHub (`codeload.github.com` only, no redirects to other hosts). Put a `simrah-plugin.json` in the project root:

```json
{ "name": "Unit helper", "version": "1.0.0", "description": "…",
  "network": false,
  "tools": [{ "id": "convert", "label": "Convert", "keywords": ["convert", "to cm"], "entry": "tools/convert.mjs" }],
  "playbooks": [{ "id": "memo", "name": "Memo", "keywords": ["write a memo"], "file": "playbooks/memo.md" }] }
```

  A tool is a Node script that reads one JSON object from stdin (`{ tool, input: { task, args, files, now } }`) and prints one JSON object (`{ summary, md }`, Markdown shown to the person). `SKILL.md` files and a `commands/` folder are read as playbooks. Tool code runs with Node's permission model (read only its own folder, no writes, no child processes, empty environment, time limit). **Node.js 22 cannot block network access** — treat plugin code as code you trust, and read what it offers before switching it on. Plugin tools need Node.js 22.13 or newer; otherwise only playbooks work.

## Requirements

- Node.js **22.13 or newer** (uses the built-in `node:sqlite`). No `npm install` — the app has **zero npm dependencies**.
- pdf.js (Apache-2.0) is vendored in `vendor/pdfjs` for PDF text extraction.

## Run locally

```bash
node server.js                       # http://localhost:3000
node tools/studyloop-user.mjs create-admin you@example.com "Your Name"
node tools/studyloop-user.mjs invite "For Amina"   # prints a code and a /join link
npm test                             # API, engine and mocked-AI tests
```

## Deploy on cPanel (Setup Node.js App)

1. **Subdomain:** create `study.haidar.com.ng` (any name works) and enable AutoSSL for it.
2. **Upload:** extract this folder to `/home/haidara/studyloop` (not inside `public_html`).
3. **Setup Node.js App → Create application**
   - Node.js version: 22.13+ (24 recommended) · Application mode: Production
   - Application root: `studyloop` · Application URL: `study.haidar.com.ng` · Startup file: `server.js`
4. **Environment variables** (use `.env.example` as a reference and enter values in cPanel → Setup Node.js App): at minimum `NODE_ENV=production`, `APP_ORIGIN=https://study.haidar.com.ng`, `DATA_DIR=/home/haidara/studyloop-data`, and the three `AI_*` variables (see *The AI engine* below). Without them the app starts with the free built-in engine. `.env.example` is a template; the app does not load a `.env` file.
5. Click **Start/Restart**. Open the site — you should see the sign-in page.
6. **Create your admin account** in cPanel Terminal (the password prompt hides what you type):
   ```bash
   source ~/nodevenv/studyloop/22/bin/activate && cd ~/studyloop
   export DATA_DIR=/home/haidara/studyloop-data
   node tools/studyloop-user.mjs create-admin you@example.com "Your Name"
   node tools/studyloop-user.mjs invite "For my wife"
   ```
   Send the printed `/join?code=…` link to the learner. You can also create invitations from **Me → Administration** in the app.

### The AI engine

Set `AI_PROVIDER` (`anthropic`, `openai`, `gemini`, `meta`, `byteplus`, `alibaba` or `morph`), `AI_MODEL` (a current model name from that provider's documentation) and `AI_API_KEY`, then restart.

- **Every lesson is written by the AI** from the first upload. If the AI cannot write a lesson right then (busy, rate-limited, daily limit reached) the learner gets a basic stand-in so they can still study, and the lesson is rewritten automatically in the background (every 15 minutes while the app is awake, and on every cron wake-up call) until all lessons are AI lessons. Courses built before the AI was switched on are upgraded the same way. **Administration → AI engine** shows how many lessons are still waiting and the most recent AI errors.
- **Gemini "thinking" models** (2.5 and later) spend output tokens on thinking, which used to cut lessons off half-way and silently drop them to the basic version. Requests now leave generous room for it. If *Recent AI errors* still shows "cut off (max tokens)", set `AI_THINKING_BUDGET=0` (models that allow thinking to be turned off) or use a Flash model.
- **GitHub Models** (`AI_PROVIDER=github`) was retired by GitHub on 30 July 2026 and no longer answers. Do not use it.
- **Meta** (`AI_PROVIDER=meta`, the Meta Model API at `api.meta.ai`): set `AI_MODEL` to `muse-spark-1.3` (Standard tier: $1.25 input / $4.25 output per million tokens; Meta does not train on what is sent) or `muse-spark-1.3-contributor` (Contributor tier: $0.10 input / $0.20 output per million tokens and $0.002 per million cached input tokens; 150 requests a minute; **Meta may use submitted prompts, code, files, context and responses to train future models**). The app warns when new coding and upload tools send content through Contributor mode. The tier belongs to your Meta team, so use the model name that matches it. `AI_API_KEY` is the key from dev.meta.ai → API keys (cPanel environment variables only). Lessons, tutor, marking, photos, scanned PDFs and Quick Solve use its chat-completions endpoint; **find past questions online** uses its Responses API with web search ($2.50 per thousand searches, billed by Meta on top of tokens and estimated in Administration → AI spending). Muse Image generation and editing costs $0.01 for each successful output image. Lecture recordings are not available with Muse Spark. Muse Spark always thinks before answering and the thinking is billed as output: `AI_REASONING_EFFORT` (`minimal`, `low`, `medium`, `high`, `xhigh`) sets how hard; the default is `low`, and `medium` for Quick Solve. Check Meta's current availability and account terms when setting up an API key.
- **BytePlus** (`AI_PROVIDER=byteplus`, ByteDance's ModelArk service): set `AI_MODEL` to a model you have switched on in the BytePlus console (Model activation), for example `seed-2-0-mini-260428` (the cheapest Seed model) or `seed-2-0-lite-260428`, or an endpoint ID (`ep-…`); `AI_API_KEY` is the key from the console (cPanel environment variables only). Keys only work in the region that issued them: the app uses Singapore (`ark.ap-southeast.bytepluses.com`) unless `AI_BASE_URL=https://ark.eu-west.bytepluses.com/api/v3` is set for a European key. Lessons, tutor, marking, photos and Quick Solve work with it; scanned PDFs, lecture recordings and "find past questions online" do not. Seed models think before answering and bill the thinking as output, so the app switches thinking off except for Quick Solve; `AI_REASONING_EFFORT` (`minimal`, `low`, `medium`, `high`) turns it on everywhere. No prices are built in for BytePlus (its price list could not be confirmed): set `AI_PRICE_INPUT` and `AI_PRICE_OUTPUT` from the rates shown in your console so the spending estimate and monthly cap work. Read BytePlus's privacy terms before sending learners' material; they were not clear about keeping or training on what is sent.
- **Alibaba Cloud Model Studio** (`AI_PROVIDER=alibaba`, Qwen models): create an API key in the Model Studio console and set `AI_MODEL` to a Qwen model such as `qwen-plus` (balanced), `qwen-flash` (cheapest, good as `AI_FAST_MODEL`) or `qwen-max` / `qwen3-max` (strongest). The international (Singapore) address is used by default; keys work only in the region that issued them, so set `AI_BASE_URL` to `https://dashscope.aliyuncs.com/compatible-mode/v1` (China) or `https://dashscope-us.aliyuncs.com/compatible-mode/v1` (US) when needed. Qwen3's thinking is off for everyday work and on for Quick Solve or when `AI_REASONING_EFFORT` is set. Pictures work with vision models (for example `qwen-vl-max`); audio recordings and scanned-PDF pages need OpenAI or Gemini. Check prices in the console and set `AI_PRICE_INPUT` / `AI_PRICE_OUTPUT` if yours differ from the built-in list prices.
- **Morph** (`AI_PROVIDER=morph`): set `AI_MODEL` to `morph-glm53-744b` (reasoning) or `morph-kimik3` and `AI_API_KEY` to your Morph key (cPanel environment variables only). The app talks to Morph's Anthropic-format endpoint (`api.morphllm.com/v1/messages`). Scanned PDFs, recordings and web search are not available with it; photo reading depends on whether the chosen Morph model accepts images.
- **OpenRouter**, or any other OpenAI-compatible proxy: set `AI_PROVIDER=openai`, `AI_BASE_URL=https://openrouter.ai/api` (the app adds `/v1/chat/completions` itself, the same way it does for `api.openai.com`), `AI_MODEL` to the model's OpenRouter slug (for example `meta-llama/llama-4-maverick`, or Meta's Muse Spark models under `meta/…` if your OpenRouter account lists them) and `AI_API_KEY` to your OpenRouter key. This is a way to reach a provider's models without that provider's own key, which is worth trying if the provider's own API keeps refusing your account. Scanned PDFs, lecture recordings and web search depend on the model OpenRouter is routing to, so they may not work for every model.
- **Quick Solve** (photo/PDF/typed question → worked answer) and **marking of written answers** use the same key. **Find past questions online** uses the provider's web search (Gemini: Google Search grounding; Anthropic: web search tool; Meta: web search on its Responses API) — not available with OpenAI, BytePlus, GitHub Models or Morph. Whether web search is included, and what it costs, depends on your provider plan; if it is not available the search simply reports the provider's error.
- Optional: `AI_FAST_MODEL` (cheaper model for chat, marking and follow-ups), `AI_CONCURRENCY`, `AI_BUILD_BUDGET_MIN`, `AI_AUTO_UPGRADE`, `AI_WEB_SEARCH`, `AI_THINKING_BUDGET` (see `.env.example`).

Without an AI key the app still works with the built-in engine (lessons taken from the sentences of the material, with tap, fill-in and basic written questions); Quick Solve, photos, past questions and AI marking need the key.

### Simrah's voice (v1.22, optional)

Animated lessons, oral exams and read-aloud use each phone's own voice unless a speech service is switched on. The app picks the phone's most natural English voice (Natural, Neural, Enhanced and Google voices first; eSpeak and novelty voices last), says text the way a teacher would (₦500 is "500 naira", 3 × 4 is "3 times 4") and speaks one sentence at a time. Only the administrator chooses the voice; every learner hears the same one.

For a natural voice on every phone, choose a service in Administration → Simrah → Voice and add its key in Setup Node.js App, then restart:

- **Microsoft Azure Speech** (recommended): free tier of 500,000 characters a month, and Nigerian voices `en-NG-EzinneNeural` (female) and `en-NG-AbeoNeural` (male). `TTS_API_KEY` = Key 1 of a Speech resource; the region (e.g. `westeurope`) goes in the Voice page or `TTS_REGION`.
- **Google Gemini speech**: uses `AI_API_KEY` when `AI_PROVIDER=gemini`, otherwise `TTS_API_KEY`. Clips are WAV, about 48 KB a second.
- **OpenAI speech** or **ElevenLabs**: `TTS_API_KEY` with that service's key.

`TTS_PROVIDER`, `TTS_VOICE` and `TTS_MODEL` set the same things from the environment; the Voice page overrides them. Each line is made once and kept in `data/voice/` (pruned past `VOICE_CACHE_MB`, default 1000), so a lesson costs the same however many learners watch it. A learner can make at most `VOICE_DAILY_CLIPS` (default 400) new clips a day; if the service fails, the phone's voice takes over.

## Updating from the app (v1.28)

From 1.28 on, an update can be installed without cPanel: Administration → Developer → Install an update, choose the
`learn-with-simrah-…-update.tar.gz` file, check what it changes, then Install. A copy of every file it replaces is kept
in `DATA_DIR/updates` (the last five), and Roll back puts them back. The app restarts by itself (it writes
`tmp/restart.txt` and exits, and Passenger or LiteSpeed starts it again). If a host doesn't restart it, use
Setup Node.js App → Restart. An update may only contain `src/`, `public/`, `tools/`, `vendor/`, `tests/` and the
top-level notes and `package.json`; anything else is refused before a file is touched.

From 2.23, **Studio** (Coding, Image and Video Studio), a rebuilt **Practical Hub** (desktop workbench and phone lab bench with real diagrams), a **diagram library** used in lessons, the expanded **hadith library** (Administration → My Deen → Hadith books loads the new collections; a server that already has the two Sahihs fetches them once by itself), the rebuilt **Qur'an reader** with 44 reciters (fonts, IndoPak text and recitation timings are fetched by the server once and kept in `DATA_DIR/fonts`, `DATA_DIR/quran` and `DATA_DIR/quran-timing`), and **Administration → Features → Business & Research access** for the new "All Simrah features" switcher. Administrator email alerts for every event can be switched per kind in Command centre → Email alerts.

From 2.24, the **Islamic Library** (`/deen/library`) gathers hadith collections, catalogue books, tafsir (fetched from the Quran.com API once per surah and kept in `DATA_DIR/tafsir`), topic books built from hadith chapters, and Islamic videos by subject. **Simrah** (`/simrah`) replaces Studio in the navigation and holds the creative and everyday tools. Lessons get a free **"Explained in depth"** section and labelled diagrams from Wikipedia and Wikimedia Commons (server-side lookup, kept 30 days in `DATA_DIR/lesson-wiki`; off with the Encyclopedia feature switch). Updates never include `src/data`; the installed copy is kept.

From 2.25, researchers can import an existing draft (`POST /api/research/projects/:id/import`) and upload papers to a project library (`POST /api/research/projects/:id/library/upload`); files are read in the browser (pdf.js for PDF, the Word XML for .docx) and only text is sent. Hadith translations made on request are stored in the `hadith_translations` table and shared by every reader. The lesson encyclopedia identifies itself to Wikimedia with `APP_ORIGIN`, so set it on every server.

From 1.36, **Administration → Activity log** provides a searchable, downloadable record of administrator actions. **Administration → Developer → System checks** runs an on-demand database, storage and background-queue check.

From 1.37, **My Path → Build Lab** turns a study, career, digital skill, business or personal goal into practical work learners can finish and show. From 1.40, learners provide only a goal and timeline; Simrah suggests a recommended approach, two alternatives and a step-by-step plan paced to the deadline. Each plan uses one AI generation, counts against the existing AI budget, and includes progress tracking, private proof notes, reflection and PDF or Word export. Earlier four-week plans remain readable. Goals are private and are not available in administrator views or offline caches.

From 1.38, **My Path → Jobs & gigs / Jobs & internships** searches up to 30 live, profile-matched job adverts at a time. Learners choose Nigeria or international listings, then search professional roles, student internships or paid freelance work. It needs an administrator-configured Gemini, Anthropic or Meta engine with web search. Simrah checks advert URLs against live search sources and reports when fewer than 30 active matches can be verified. **My Path → Certifications** now includes a searchable directory with free and paid filters; published USD exam prices are shown in Naira using the app's USD/NGN setting. Fees can vary by exam region and taxes, so learners should confirm them with the provider.

From 1.39, job searches run in the background and show progress while results load, avoiding long request timeouts. Daily AI briefs appear on the Dashboard and in My Path; daily inbox notifications are on by default and can be switched off from the Dashboard or Timetable. One brief is generated per field or course each day and shared with matching learners to keep the cost down.

## Weekly allowances, requests for more, and AI spending (v0.9)

While `BILLING` is off (the pilot), every learner has a small weekly allowance, because the AI costs money for every lesson and answer:

- **2 course uploads a week** and **2 Quick Solve questions a week**, and **30 questions to Simrah a day**. Change these for everyone in **Administration → Allowances**.
- The week runs Monday to Sunday in `APP_TIMEZONE`. One upload is one build of lessons, however many files it reads. Adding a course from the catalogue is free. Studying is never limited. Administrators are never limited.
- **2 sets of past questions a week** (an uploaded paper or a web search each count as one). Questions to Simrah include tutor chat, "explain it another way", feedback on explaining a lesson back, and Quick Solve follow-ups.
- A build that fails does not count (up to three times a week), nor does one stopped before the AI was asked for anything, nor a Quick Solve the AI could not answer. Stopping a build once the AI has started does use the upload; the file stays ready to build again.
- A learner who has used the allowance taps **Ask for more** (how many, and why). You answer in **Administration → Allowances**: approve with any number, as a **one-off** (extras that never expire, used after the week's allowance) or **every week** (that learner's own weekly figure goes up), or decline with a note. They are told in the app; by email too when SMTP is set up.
- You can also set one learner's weekly figure and extras directly from that page or from the learners table.

**AI spending.** Administration shows this month's estimated cost from the token counts of every call, per kind of task. Set a **monthly cap** (US dollars) to pause new builds, Quick Solve and AI answers once it is reached; you are emailed once when that happens. The figure is an estimate (prices for current Gemini and Meta Muse Spark models are built in; override with `AI_PRICE_INPUT` and `AI_PRICE_OUTPUT`, dollars per million tokens). Your provider's billing page is the actual bill. A cap can only be set when the model in use has a price (otherwise it could never be reached). The cap applies to everyone, administrators included.

**Choosing a Gemini model** (prices per million tokens, October 2026): `gemini-3.5-flash-lite` ($0.30 in / $2.50 out) is the recommended main model; `gemini-3.1-flash-lite` ($0.25 / $1.50) is the cheapest and suits `AI_FAST_MODEL` (tutor chat and marking); `gemini-3.8-flash` ($0.75 / $3.75 until 31 Dec 2026, then double) is the strongest Flash and can be set as `AI_SOLVE_MODEL` for Quick Solve only.

## v1.0: plans and Paystack, App settings, nudges, sharing

**Plans.** Starter (free), Plus (₦3,500/month), Secondary School (₦5,000/month), Professional (₦6,000/month) and Teams. Each plan gives a monthly allowance of course uploads, Quick Solve questions and past-question sets, and a daily number of questions to Simrah; studying is never limited and catalogue courses are free. Everything is editable in **Administration → App settings → Plans**, which also shows an estimate of the AI cost per learner against the price. See `MONETIZATION.md` for the numbers.

**Charging.** The free pilot (weekly allowances) continues until an administrator turns on **App settings → Charging → Learners pay for plans**. With `PAYSTACK_SECRET_KEY` set (cPanel environment variables only) and the webhook `https://<your site>/paystack/webhook` saved in Paystack (Settings → API Keys & Webhooks), Upgrade opens Paystack's checkout; the plan switches on when the learner returns, renews automatically (each renewal moves the end date on by the plan's interval, plus two days' grace), and a failed renewal tells the learner to update their card. Webhooks are checked with the `x-paystack-signature` HMAC. Learners manage or cancel from **Plans → Manage payment** (Paystack's page). Changing plan cancels the old subscription; a late charge on an old plan is recorded as "old plan — refund" for you to refund rather than switching the learner back. Deleting an account cancels its subscription first.

**App settings** (administrators): charging on/off and Paystack status, plans and prices, feature switches (Quick Solve, past questions, course tutor and Simrah chat, photos, recordings, share pictures, study nudges, achievements), who can sign up (anyone / with an invitation / closed), an announcement shown at the top of everyone's Today, study-nudge time and wording, a message to every learner, and the company shown as "A product of …". **Administration → Learners → Manage** gives full control of an account: role (learner or administrator), plan, pause sign-in, a temporary password, and deletion with all their data. From 1.29 it also shows the learner's numbers, can make them **Unlimited** (no allowances or daily limits), give or remove each part of the app for them alone, email them a password reset link (or copy it), set a password, sign them out everywhere, unlock sign-in and keep a private note.

**Forgot password** (1.29): the sign-in page links to `/forgot`, where a learner asks for a reset link. Simrah emails it (SMTP needed, see below); it works once, for an hour. Without email, administrators are told in the app and can copy a link from the learner's account.

**Bayān Institute** (1.30): learners enrol once (My Deen → Bayān Institute), then learn on their own, as a couple (Nikah) or as a family (Usrah). The Knowledge Library's lessons are written by the AI the first time anyone opens one and kept for everyone. **Prayer alarm voices** need the Azure speech key and region (the same as the Arabic voice), or an administrator's recordings under Recordings → Alarm calls; without them the phone's own voice or a tone is used. **The dollar rate** for AI spending updates by itself from open.er-api.com every six hours (set `FX_API_URL` to use another service, or switch it off in Administration → AI spending).

**AI spending per learner** (1.31): Administration → Learners shows each learner's estimated AI spending this month under their name, with a box to list the highest spenders first. Open a learner to see this month, the last 30 days, all time and the spending by task. The amounts are estimates from the tokens used and the prices set in Administration → AI spending; a model with no price shows a dash.

**Simrah for everyone** (1.32): lessons in Hausa, Yoruba, Igbo and Pidgin (written once per lesson and language, then kept for everyone), Talk to Simrah (the microphone in Simrah's chat, with answers read aloud), the Exam Day Kit (`/exam-kit`), focus sessions (`/focus`), a daily "How are you feeling?" check-in that makes the plan lighter on hard days, and Extra large text and an Easy reading font in Me → Look. Each has its own switch in App settings → Features. Check-ins are private: administrators never see them.

**Study nudges and the inbox.** On days a learner hasn't studied, Simrah sends one encouraging message at their chosen time (default 7pm): an exam countdown, a streak about to break, the next lesson, flashcards due, or a "we miss you" after a quiet spell (on days 2, 4, 7, 14 and 30, then silence). A recap arrives on Sunday evening. Messages go to the inbox (the bell in the top bar) and a card on Today, and to the phone when the learner turned notifications on. Learners switch nudges off or change the time on the Timetable screen. They run with the same cron call as reminders.

**Sharing and achievements.** A Quick Solve answer, an achievement or a streak can be shared as a branded Learn with Simrah picture (made in the browser; nothing is uploaded) through the phone's share sheet. Twelve achievements reward streaks, lessons, practice and first steps.

**Timetable.** Sessions are added from a sheet: tick one or more days, tap a usual time or set an exact one, pick the length and course. Clashes are caught, a tap on a session changes or removes it, and every change saves straight away.

## The course catalogue (v0.6)

A finished course costs AI calls and minutes of waiting. The catalogue lets that work be done **once**: a built course is saved as a snapshot and any learner can add their own copy of it in a second — no upload, no AI calls, and it does not count against their monthly AI lessons.

- **Learners:** *Library → Browse the catalogue* (search, subject filter, preview, **Add**). On their own finished course: **Share in catalogue**, or **Keep private**.
- **You:** *Me → Administration → Course catalogue*. Approve what learners offer, add any finished course from the list, edit, recommend, hide, refresh or remove, and choose the mode: *learners offer, you approve* (default) · *learners share freely* · *only you add courses* · *off*.
- **What a listing holds:** lessons, questions, flashcards, past questions and the extracted text of the upload (the tutor answers from it). Never anyone's progress, answers, profile or email. Snapshots are small gzip files in `DATA_DIR/catalogue` — include that folder in your backups.
- **What you are responsible for:** only list material you may share. A learner's own notes belong to them, and a published textbook belongs to its publisher; open courseware, the academy's own material and material shared with permission are the safe cases. The share form asks the learner to confirm this, but the decision to approve is yours.
- A course can be listed once every lesson has been written by the AI. Copies added from the catalogue are never re-written by the background AI upgrade.

## What's in v0.5

- **Quick Solve** — the *Solve* button in the middle of the menu. Photograph, upload (picture or PDF) or type any question; choose step by step, just the answer, explain it simply, or hints only; ask follow-ups or have your own answer checked.
- **Not multiple choice only** — every lesson also gets fill-in, short-answer, scenario and essay questions. Written answers are marked against marking points with feedback and a model answer. Quizzes and mock exams can be mixed (like a real paper) or one type.
- **Past questions** per course — upload a past paper (the questions are pulled out and answered), or let the AI search the web for past papers and write practice in their style, with links to the sources. Practise as a quiz or a timed past-paper exam.
- **Offline** — a service worker keeps the app itself, and every built course is saved on the device automatically (`/api/packs/:id/offline`). Lessons, flashcards, quizzes and mock exams work with no connection and are marked on the device; what was done is replayed to `/api/sync` when the connection returns. Signing out, session expiry, or a different learner signing in clears the previous learner's saved courses, pending study and Deen activity, and cached Deen audio.
- **Professional workspace** — learners who say they are working professionals get a more formal look, an overview with exam readiness, study time against target and where marks are being lost, case-study practice, an executive brief for each lesson, and a **study record** (CPD log): a branded report with the learner's name and profile picture, a reference, totals, study time by week or month, a line per course, the day-by-day log and somewhere to sign. **Save as PDF or print** uses the browser's own print window (A4, page numbers and the reference in the margin); the log also downloads as a spreadsheet. Every learner has it, under Progress and Me. Insights (charts with table views) are on the Progress screen for everyone.

## What makes it different (v0.2)

- **Understanding, not memorising.** Each lesson is built as a path: why it matters → think first → explanation → real-life scenario → put it in order → match the terms → apply it to a new situation → common traps → "beyond your notes" (clearly labelled extra context) → teach it back (feedback on your own words) → share it with someone. Without an AI key you get the offline version (match, quick checks, teach-back, share); with a key you get all of it, written for your course.
- **Knows the student.** A short first-run profile (institution, programme, level, GPA, goal, strengths, weaknesses, how they learn best) is fed to every AI prompt, together with the topics they are currently struggling with. The Today screen has a coach that points at the weakest topic.
- **Only real course content.** Prefaces, author bios, acknowledgements, contents pages, copyright pages, indexes and "how to use this book" sections are detected and set aside. They are listed on the course page with an **Include** button in case one is needed.
- **Storage stays small.** PDFs and text are gzip-compressed on arrival, phone photos are resized in the browser before upload, duplicate files are refused, and once lessons are built the original is deleted (the extracted text is kept). `KEEP_ORIGINALS=1` keeps compressed copies; `USER_QUOTA_MB` caps each learner.

## Security notes

Invitation-only sign-up; scrypt password hashing; HTTP-only SameSite session cookies; same-origin checks on every state-changing request; login throttling per account and per IP; strict Content-Security-Policy and security headers; uploads sniffed by content and stored outside the web root; every query scoped to the signed-in learner; admin accounts created only from the server terminal; API keys only in environment variables.

## Layout

```
server.js            entry point (cPanel startup file)
src/                 server: http, auth, db, pipeline, routes, study logic
src/quota.js         weekly allowances, requests for more, the small meters (past papers, questions a day)
src/cost.js          AI spending estimate and the monthly cap
src/extract/         PDF / DOCX / PPTX / text extraction
src/engine/          built-in engine, AI providers, lesson/tutor prompts
public/              web app (vanilla JS, no build step)
tools/               server-side account tool; make-brand / make-og / make-video redraw the icons, link cards and welcome video
tests/               node:test suites + Playwright walkthrough + fixtures
```


## Study reminders (optional)

Learners build a timetable (Me → Timetable, or ask Simrah) and can switch on reminders. To make them reliable on cPanel:

1. **Email** (optional): create a mailbox such as `simrah@haidar.com.ng` and set `SMTP_HOST`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` in Setup Node.js App.
2. **Phone notifications** need nothing extra (the site must be HTTPS). On iPhone, learners add the app to the Home Screen first.
3. **Cron** (also sends study nudges): set `CRON_KEY` to a long random value, then cPanel → Cron Jobs → every 5 minutes:
   `curl -fsS "https://study.haidar.com.ng/api/cron/reminders?key=YOUR_KEY" >/dev/null 2>&1`
   (Passenger puts idle apps to sleep; the cron call wakes it, sends what's due, and lets the AI carry on with any lessons it still has to write. Nobody is reminded twice.)


## Admin access and reports (v2.65)

Administration → **Admin access** (super admin only) sets each administrator to **Super admin** (everything,
including Developer, keys and this page), **Full admin** (everything except Developer & keys) or **Chosen areas**
(for example People & support and Content only). The server enforces it on every admin request. Until a super admin
first saves a change there, every administrator is a super admin (so installing changes nothing). To fix super admins from the hosting panel instead, set
`SUPER_ADMIN_EMAILS` (comma-separated) in Setup Node.js App.

Administration → **Usage & cost reports** shows what each person did with the AI and what it cost, for any dates:
totals, the tasks that cost most, one card per person with day-by-day detail and recent calls, and a CSV download
(one row per person and task). It includes the separate Business AI provider. Costs are estimates from token counts.
Calls to a model with no known price count as ₦0 and are flagged.

## Running everything from the app (v1.42)
Administration → Developer has everything that used to need cPanel: **Install an update** (and roll back), **Restart**, **Code & files** (edit code with history and undo, the AI can write changes, packages, the data folder, database restore), **Server settings** (every environment variable) and **Keys & services**. **Safe start** (src/safeStart.js, called from server.js) undoes changes made from the app if the app then fails to start.

What only the hosting can do: the domain and its DNS, the SSL certificate, the Node.js version, email mailboxes, and the very first install. Under Passenger or LiteSpeed (cPanel) the app restarts itself; elsewhere set RESTART_BY_EXIT=1 with a process manager, or restart by hand. Keep `DATA_DIR/secrets.key` with the database when moving the app: it unlocks the keys and server settings saved in the app.

## Keys and services (v1.41)
Administration → Developer → **Keys & services** changes the AI provider, models and key, the voice key, Paystack, email, WhatsApp and the other service settings while the app runs. A value saved there wins over the environment variable of the same name in Setup Node.js App, until you press **Use the server's setting**. Values are encrypted with `DATA_DIR/secrets.key`: keep that file with the database when you move the app (without it, the saved keys can't be read and the server's settings are used instead). Saving needs your password.

## Phone apps (v1.41)
The Android app (Google Play) and the iPhone app (App Store) live in a separate project, `learn-with-simrah-apps`, with its own step-by-step guide (BUILD-THE-APPS.md). Both open this server, so they need nothing more from it than **Administration → Phone apps**:
- **Android:** the SHA-256 fingerprints of the app's signing keys, served at `/.well-known/assetlinks.json`. Without the right fingerprint Android still opens the app, but with an address bar at the top. After the first upload to Google Play, add the App signing key's fingerprint from Play Console → Test and release → App integrity → App signing.
- **iPhone:** the Apple Team ID (served at `/.well-known/apple-app-site-association` for shared links) and an APNs key (.p8 with its Key ID) for notifications. The server sends to Apple directly (HTTP/2, no extra packages).
- **Plans in the apps** are hidden by default (store billing rules); `X-Simrah-Shell` tells the server which app a request came from.

## Media

- Share card (the picture in WhatsApp / Facebook / LinkedIn link previews): `node tools/make-og.mjs "Learn with Simrah" "study.haidar.com.ng"` → `public/brand/og-card-1200x630.jpg` (wide) and `og-card-1200x1200.jpg` (square). Needs Playwright; dev machine only. Both meet WhatsApp's published rules (300 px or wider, no wider than 4:1, under 600 KB). The wide one is used by default; **Administration → Link preview card** switches between them and gives a test link for each (`/?card=wide`, `/?card=square`). WhatsApp itself decides whether to draw the big card or the small thumbnail — that is not something a website can force — so test from a phone, and add something new to the end of the link (`/?s=2`) when re-testing, because WhatsApp keeps the old preview for a while. `APP_ORIGIN` must be set so the image address is a full `https://` address.
- Welcome video: `node tools/make-video.mjs` → `public/media/welcome.mp4` + poster (needs Playwright and ffmpeg; dev machine only). The server only serves the finished file.

## Download buttons
The homepage and `/install` show three buttons: Computer, Android and iPhone/iPad. They install the web app (no app store). To point a button at a real store listing or installer instead, set `APP_LINK_DESKTOP`, `APP_LINK_ANDROID` or `APP_LINK_IOS` to a full https address.

## v1.1: Make it yours
Me → Make it yours lets each learner pick a colour skin (or their own colours), a wallpaper (patterns or a photo kept on the phone), a layout style (Soft, Sharp, Glass, Paper), corners, cards, spacing, text size and font. The choice is saved on the device and in the account (`profile.look`). The skins and options are defined in `public/js/look.js` (one list, used by both the app and the server). An administrator sets the starting look in App settings → Starting look. A gold **Plans** button in the top bar links to the plans page from every screen.

## Research tools, free trials and the 2.33 updates

- **Free trials** are set in Administration → Research → Free trials (research, business, learners) and per person from Users. Research defaults to one day.
- **Critique, Natural voice and Plagiarism check** live in `public/js/research/writingTools.js` (pure code shared by the browser and the server), `src/routes/researchTools.js` and `public/js/views/researchTools.js`. The offline checks need no AI; the AI adds the examiner's read and the deeper rewrite, and the plagiarism check adds open scholarly papers.
- **Write filing** is `public/js/research/sections.js`; an item's `data.slot` records where it was filed.
- Research pages hosted in the research shell: `researchFrame()` in `public/js/views/researchShell.js`.

## Medical Desk (v2.30): how it compares, and what we took from each

Version 2.30 turned the Health Desk into the **Medical Desk**. Before building it, we compared the best-known medical AI tools and apps for diagnosis, medicines and nursing, by what each does best. The comparison is from their public descriptions as of late 2026. It does not cover their accuracy studies.

### The apps compared

| App | Who it is for | What it does best | What Simrah's Medical Desk took |
|---|---|---|---|
| **Ada Health** | Public | A guided symptom interview, one question at a time, ending in likely conditions ranked by likelihood | A **Symptom check** with structured questions: who, what, where, since when, how it started, how bad (1 to 10), associated symptoms and history. Conditions are ranked *more likely*, *possible* or *less likely* |
| **Infermedica / Symptomate** | Public, insurers, clinics | Triage levels (emergency, consultation, self-care) and red-flag detection | Five **urgency levels** on every answer. **Emergency wording is detected on the phone and on the server** before the AI answers. Red flags are listed in what the user said, plus a "go now if" list |
| **K Health, Buoy** | Public | Plain-language next steps, and "what people like you did" | A "See who, and when" line. Next questions the user can tap to continue. A hand-over from the symptom check to a full consultation |
| **Isabel DDx, Glass Health** | Clinicians | Differential diagnosis with reasoning, and the investigations to order | **Clinician mode**: a differential with likelihood and the evidence for and against each, investigations, and guideline-based management |
| **OpenEvidence, UpToDate** | Clinicians | Answers grounded in guidelines and the literature, with sources | Clinician answers **name the guidelines they rely on** (WHO, NICE, Nigerian national protocols). Medicine checks use web grounding when it is switched on and show their sources |
| **Medscape, Epocrates, Lexicomp, Drugs.com** | Clinicians, pharmacists, public | Drug monographs and interaction checkers with severity | Medicine checks give uses, how it is taken, side effects, who should avoid it and pairwise interactions by severity. New: an **offline check for well-established major interactions** (for example warfarin with NSAIDs, sildenafil with nitrates, SSRIs with tramadol, rifampicin with the pill, duplicate paracetamol), shown at once as the names are typed |
| **MDCalc** | Clinicians | Validated clinical calculators | **Calculators** that work offline with no AI: BMI (WHO), blood pressure category (ACC/AHA) and MAP, eGFR (CKD-EPI 2021, without race), pregnancy dates (Naegele), Glasgow Coma Scale, ideal body weight (Devine), daily calories (Mifflin-St Jeor), waist-to-height ratio |
| **Lab Tests Online, Lab result apps** | Public | Each lab value explained against its range | **Lab results**: paste or upload the report (PDF, Word or text). Each value is shown against the range printed on the report, flagged high, low, normal or critical, with what the results together may suggest and questions for the doctor |
| **Nursing Central, Davis's Drug Guide, Lippincott** | Nurses and midwives | Care plans (nursing diagnoses), drug guides, procedures and calculations | A **Nursing** hub: care plans (NANDA-style diagnoses, goals, interventions with rationales, evaluation), **SBAR handover** from rough notes, drip rate, dose from stock, dose by weight, maintenance fluids (Holliday-Segar), and normal vital signs by age |
| **Medisafe, MyTherapy** | Public with long-term conditions | Tracking medicines and readings over time | **My readings**: blood pressure, sugar, weight, temperature and pulse, with a trend line and colour flags. Kept on the phone only |

### What Simrah keeps that the others usually don't

- **Made for Nigeria:** malaria is tested before it is treated; the advice covers fake and substandard medicines (NAFDAC numbers); typhoid, sickle cell, Lassa fever and TB are considered; 112 is the emergency number throughout; NDPA-minded privacy.
- **Five lenses in one place:** a doctor, a nurse or a pharmacist, all three together, or a clinician for health workers.
- **Private by default:** health details, saved consultations and readings stay in the browser. They are sent only when the user ticks "Use my health info". Backups are made by the user.
- **First aid that works offline**, with no AI.

### Safety rules carried over

Simrah is an AI, not the user's doctor. In public modes she never diagnoses or prescribes. She gives no numeric doses for children, pregnancy, or liver, kidney or heart disease. She never advises stopping a prescribed medicine. Emergencies always come first.

Clinician mode is decision support for trained staff. Doses always carry "verify against your local formulary". Calculators carry "double-check; follow local protocol".


## Self-hosted AI (v2.68)

Simrah can use AI you host yourself: pictures (LocalAI with FLUX.1 schnell, or Stable Diffusion WebUI Forge), short videos (Wan 2.2 via LocalAI `/video` or a ComfyUI bridge) and text or Research models on any OpenAI-compatible server (Ollama, llama.cpp, vLLM). Set it up under **Administration → Keys & services → Own AI server**, **AI** and **Research AI**. The full guide is `SELF_HOSTED_AI.md`. The code is in `src/ownImage.js`, used by `src/routes/aiStudio.js` and `src/aiVideo.js`.
