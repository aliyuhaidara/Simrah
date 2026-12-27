import { config } from "../config.js";
import { complete } from "./ai.js";
import { searchPassages } from "./builtin.js";
import { buildIdf, clip, contentWords, stem } from "./text.js";
import { contactMarkdown, getAllowances, getContact, getFaq } from "../settings.js";
import { billingOn } from "../control.js";
import { PLAN_IDS, getPlans } from "../plans.js";
import { MORE_HELP, matchKnowledge } from "./knowledge.js";
import { logGap } from "./gaps.js";
import { answerIn, langName } from "../answerLangs.js";
import { CARE_RULE, careText, inDanger } from "../../public/js/care.js";
import { tongueOf } from "../../public/js/mind/tongue.js";

const naira = (n) => "₦" + Number(n).toLocaleString("en-NG");
/** The plans in a few lines, from what the administrator has set. */
function planSummary() {
  const plans = getPlans();
  const lines = PLAN_IDS.map((id) => plans[id]).filter((p) => p.visible).map((p) => p.contact ? `- **${p.name}**: ${p.extras[0] || "talk to us"}` : `- **${p.name}**: ${p.price ? `${naira(p.price)} a month (or ${naira(p.yearly)} a year)` : "free"} — ${p.allow.courses} course upload${p.allow.courses === 1 ? "" : "s"} and ${p.allow.solves} Quick Solve question${p.allow.solves === 1 ? "" : "s"} a month, ${p.allow.assistantDay} questions to me a day`);
  return `Here are the plans:\n\n${lines.join("\n")}\n\nStudying what you've built, and every course in the Library, is never limited. Upgrade from **Plans** — payment is by card, bank or USSD through Paystack.`;
}

/*
 * Simrah — the in-app assistant and study companion.
 * 1. Questions about the platform are answered from the built-in help guide below (works with no AI at all).
 * 2. Questions about the learner's own material are answered from their uploads (passage search; AI explains when on).
 * 3. With the AI engine on, Simrah answers anything study-related in her own voice, grounded in 1 and 2.
 */

const support = () => {
  const c = getContact();
  return [c.whatsapp && `message us on WhatsApp (${c.whatsapp})`, c.phone && c.phone !== c.whatsapp && `call ${c.phone}`, c.email && `email ${c.email}`].filter(Boolean).join(", or ") || `contact ${c.company}`;
};

/** Platform help: q = how people ask it, a = Simrah's answer (Markdown). Keep answers true to what the app does. */
export function helpTopics() {
  const app = config.appName;
  const allow = getAllowances();
  const pilot = !billingOn();
  return [
    ...(pilot ? [{ id: "allowance", q: "allowance quota limit limits weekly how many uploads how many courses can i upload how many questions quick solve left used up run out reached limit more uploads ask for more request extra increase resets reset monday why can't i upload", a: `During the pilot everyone gets **${allow.courses} course upload${allow.courses === 1 ? "" : "s"}** and **${allow.solves} Quick Solve question${allow.solves === 1 ? "" : "s"} a week**, because every lesson and answer I write costs money to produce. The week starts again on Monday.\n\n- One upload is one build of lessons — add all the files for a course together and they count as one.\n- Adding a ready-made course from **the Library** is free.\n- Studying what you already have is never limited.\n\nNeed more? When you've used them up, tap **Ask for more** on the upload or Quick Solve screen (or on **Me**). An administrator decides and you'll see the answer in the app.` }] : []),
    { id: "what", q: "what is this app what does it do how does it work about platform explain overview purpose", a: `${app} turns your own course material into lessons you can actually understand. Upload your module, slides or notes and I'll break them into short lessons, then help you **understand** each idea, **apply** it with real-life scenarios, and **teach it back** in your own words. You also get flashcards that come back just before you'd forget them, practice quizzes, timed mock exams, and me — your study companion — to ask anything.` },
    { id: "who", q: "who are you simrah what are you assistant companion bot tutor human real", a: `I'm ${config.assistantName}, your study companion inside ${app}. I can explain how the app works, answer questions from your uploaded material, suggest what to study next, and quiz you. I'm an AI assistant, so for anything important (fees, deadlines, exam rules) always double-check with your institution or awarding body.` },
    { id: "start", q: "how do i start get started begin first step new course create add course", a: "Getting started takes three steps:\n\n1. Tap **My courses → New course from my files**.\n2. Add the material for **one course** (module PDF, slides, notes) and give it a name.\n3. Tap **Build my lessons**. You can leave the page while I prepare them; the course appears in My courses when it's ready." },
    { id: "catalogue", q: "library the library catalogue catalog ready-made readymade browse catalogue shared courses share my course share in catalogue is my course already in the catalogue without uploading again uploading find courses available courses existing courses list of courses keep course private", a: "**The Library** holds courses that are already built, so you don't have to upload the same material again. Open **The Library** (from **My courses**), search or browse the shelves, tap a book to see its lessons, then **Add to my courses** — it lands in My courses straight away, with lessons, flashcards, quizzes, past questions and offline study. Your copy is your own and your progress is private.\n\nFinished a course others could use? Open it and tap **Share in the Library**. Others get the lessons and questions — never your progress, answers or email. Want a course kept to yourself? Open **Share in the Library** on it and choose **Keep private**." },
    { id: "upload", q: "upload files file types formats pdf word docx powerpoint pptx slides photo image picture audio recording lecture size limit supported", a: `You can upload **PDF, Word (.docx), PowerPoint (.pptx) and text files**${config.aiOn() ? ", plus **photos** of pages or handwritten notes" : ""}${config.aiOn() && config.aiAudio() ? " and **lecture recordings**" : ""}. Each file can be up to ${config.maxUploadMb} MB. Old .doc/.ppt files need to be saved as .docx/.pptx or PDF first. Scanned PDFs (pictures of pages) need the AI engine to read them.` },
    { id: "multi", q: "several courses many courses multiple courses different subjects mixed together one course combined separate split", a: "Add one course at a time where you can. If you pick several files at once, I'll ask whether they're **one course** or **separate courses** — choose separate and each file becomes its own course. If a course already mixes different subjects, open it and tap **Split by file** (also in **Course settings**)." },
    { id: "slow", q: "taking long slow stuck preparing building processing waiting hours progress stop cancel", a: "A normal course takes a few minutes. Big uploads take longer because I write every lesson myself. If I'm busy, a lesson may first appear as a basic version and I rewrite it in full shortly after — you'll see that on the course page. While it's building you can tap **Stop building**, and you can delete a course that is still preparing. Tip: one course per upload is fastest." },
    { id: "lessons", q: "lesson lessons steps learn mode bites how lessons work interactive reading explain differently simpler analogy example", a: "Each lesson is a short series of steps: why it matters, a quick prediction, the key ideas with checks, a real-life scenario, practice questions, common traps, and a teach-back at the end. Stuck? Tap **Explain differently** for a simpler version, an analogy, a worked example, where you'd see it in real life, or exam-style." },
    { id: "skip", q: "preface author acknowledgement contents index set aside skipped missing section include", a: "I leave out pages that aren't course content — preface, about the author, acknowledgements, contents, copyright, index — so you don't waste time on them. If something was set aside by mistake, open the course, find **sections set aside** and tap **Include**." },
    { id: "cards", q: "flashcards cards review spaced repetition due remember memorise forget", a: "Flashcards are made from each lesson. The **Review** tab shows cards that are due; rate how well you remembered and I'll bring each card back just before you'd forget it. A few minutes a day works better than a long session once a week." },
    { id: "quiz", q: "quiz practice questions mock exam timed test exam mode score question types multiple choice fill in the blank essay written short answer scenario case study theory marking marked", a: "Open a course and choose **Practice quiz** or **Mock exam**. Questions are not multiple choice only: you also get **fill in the blank**, **short answer**, **scenario** and **essay** questions. Pick *Mixed* for a paper like the real one, or one type on its own (**Written practice** goes straight to the written ones). I mark written answers against the marking points and tell you what earned marks and what would earn more. A mock exam is timed with no feedback until you hand in." },
    { id: "solve", q: "quick solve snap photo picture camera question problem maths math puzzle homework assignment solve answer solution working step by step calculate scan upload question", a: "**Quick Solve** (the **Solve** button in the middle of the menu) answers any question on the spot. Take a photo of it, upload a picture or PDF, or type it — maths, a case, a puzzle, anything. Choose *Step by step*, *Just the answer*, *Explain it simply* or *Hints only* (I point the way and you finish it). Then ask follow-ups or type your own answer for me to check." },
    { id: "past", q: "past questions past papers previous exam questions pq pathfinder past paper past past how do i get past questions where find past questions upload past paper search web internet online", a: "Open a course and tap **Past questions**. You can **upload a past paper** (PDF, Word or photos) and I'll pull out every question and work out the answers — or tap **Search the web** and I'll look for past papers for your exam and write practice questions in the same style, with links to what I found. Then practise them as a quiz or a timed past-paper exam." },
    { id: "offline", q: "offline offline can i study offline use the app offline learn offline no internet no network no data connection without internet airplane mode saved download works offline sync", a: "Yes — it works offline. Once a course is built it is saved on your phone automatically (you'll see **Saved for offline** on the course). With no connection you can still read lessons, do the bite-size lessons, flashcards, quizzes and mock exams. What you do is added to your progress when you're back online. Quick Solve, uploading and chatting with me need a connection. Tip: install the app to your home screen first." },
    { id: "workdesk", q: "presentation pitch rehearse speech talk filler words pace email memo report writing tone document circular policy contract regulation decode meeting minutes notes action items professional work", a: "For work, open **My Path → Toolkit**. The **Presentation and pitch coach** listens while you rehearse (tap **Speak**), times you, counts filler words and scores structure, clarity and persuasion, with a stronger version and the questions you'll be asked. The **Workplace writing coach** polishes emails, memos and reports and flags phrases that could land badly. The **Document decoder** explains circulars, policies and contracts: what it means for you, actions and deadlines, and risks. **Meeting minutes** turns rough notes into decisions, who does what by when, and a follow-up email." },
    { id: "viva", q: "oral exam viva talk speak voice interview panel out loud microphone answer by speaking", a: "Open a course and tap **Oral exam**. I ask you 5 questions out loud, like a real viva or interview panel. Answer by talking (tap the microphone) or by typing; I mark each answer, ask a follow-up when something is missing, and give you a report with what to revise." },
    { id: "mistakes", q: "mistake notebook mistakes wrong answers why did i get it wrong fix errors repair drill", a: "Your **Mistake notebook** (on Progress, or in any course) keeps every question you got wrong until you get it right. Tap **Why did I get it wrong?** and I'll tell you the reason (misread, mixed up, forgot…) and how to avoid it. **Repair drill** asks just those questions again." },
    { id: "export", q: "export save download pdf word docx document print copy paste share answer response summary cram sheet one page notes file keep send whatsapp email", a: "Anything I write can be kept. Under each of my answers tap **Copy** (to paste into WhatsApp, notes or email) or **PDF / Word**. Quick Solve, marking, lessons, oral exam reports, every My Path tool, and the tutor chat have **Save as PDF or Word** too. The PDF comes in the Simrah design with your name and the Haidar IT Solutions sticker; the Word file opens in Word or Google Docs so you can edit it. Under **Design** you can pick a colour, A4 or Letter paper, bigger text and space for your own notes. For an exam, open a course, tap **Summarise the course** and save the **one-page summary** as a Simrah PDF: it is fitted onto a single page. Files are made on your phone, so saving is free." },
    { id: "brainmap", q: "brain map course map network see what i know mind map", a: "Open a course and tap **Brain map**: every lesson is a dot coloured by how well you know it, lines join lessons that share ideas, and red dots show mistakes to fix. Tap a dot to learn it, quiz yourself or take an oral exam on it." },
    { id: "noticed", q: "what simrah noticed insights how i learn best time of day forgetting study habits patterns", a: "On **Progress**, *What Simrah has noticed* tells you how you learn: the time of day you answer best, whether you're forgetting what you learned, the topic holding you back, your biggest comeback and how many mistakes you've fixed." },
    { id: "helpers", q: "helpers simrah helpers letter email write letter landlord lecturer application scholarship admission grant budget money savings side hustle business plan fitness exercise health routine life balance stress decision choice help me decide assistant for everything", a: "Open **Simrah Helpers** (from **My Path** in the bottom bar, the Dashboard, or **Me → Simrah Helpers**). There's a helper for the rest of life around study and work: an **assignment and research planner**, a **letter and email writer**, **scholarships, admissions and grants**, a **budget planner**, a **side hustle and small business planner**, a **life-balance planner**, a **health and fitness routine** and a **decision helper**. I already know your profile, so just describe the situation. They share 8 new pieces a day with the My Path tools." },
    { id: "link", q: "link url website article web page blog youtube video lecture video paste a link build from link turn video into lesson online article", a: "Yes: on **My courses → New course**, paste the link under **Or build from a link**. A web article, a **YouTube video with captions**, or a link to a PDF all work. I read it and build lessons, flashcards and quizzes, like any upload (it counts as one course upload). Pages behind a sign-in or paywall can't be read: copy the text into a document and upload that instead." },
    { id: "knowme", q: "get to know me know about me understand me personalise personalize my learning style how i learn about me tell you about myself interview questions what do you know about me", a: "Open **Get to know me** (on **Me**, or the **My Path** tray on a phone). I ask you a few friendly questions, one at a time: how things click for you, what worries you, what you love, when you study best and how I should correct you. You can skip any. Then I write how I'll teach you, and every lesson, Quick Solve, chat, marking and Simrah Law answer is shaped around you. You can see, change or delete everything under **What Simrah knows**." },
    { id: "history", q: "delete history clear history remove my questions delete quick solve delete law question forget privacy erase what i asked chat history", a: "Open **My history** (on **Me**). Everything you've asked me is there: Quick Solve, Simrah Law, our chats, Ask my notes, course tutors, marking and oral exams. Delete one item with the bin, a whole section with **Delete all**, or everything at once. Deleting is for good; your courses and progress stay." },
    { id: "law", q: "law legal lawyer rights police arrest bail landlord tenant eviction quit notice salary sack employer contract cac register business tax will inheritance divorce constitution act court sue legal assistant simrah law nigerian law", a: "Open **Simrah Law** (from **My Path** in the bottom bar, the Dashboard's **More for you**, or the side bar). Tell me what happened in your own words and pick your state: I explain your rights and duties under Nigerian law, the law and section behind each point, what to do now, where to get free help (like the Legal Aid Council) and when to see a lawyer. The **Law library** lists the main laws of the Federation by area, and you can read and search the full texts there. It's general legal information, not advice for your exact case." },
    { id: "notes", q: "ask my notes search my notes search all my courses find in my notes where did i read only from my notes source which lesson", a: "Open **Ask my notes** (in My courses, on any course, or **Me → Ask my notes**). I answer **only from your own courses** and show the course and lesson behind every point, with the sentence it came from. If your notes don't cover it, I say so plainly, and you can ask me anyway." },
    { id: "teachback", q: "teach back explain own words teachback feedback share teach someone", a: "At the end of a lesson you explain the idea in your own words. I check it against the key points and tell you what you nailed and what's missing. You can also share a short explanation with a friend — teaching someone is one of the fastest ways to really understand." },
    { id: "xp", q: "xp points level streak daily goal progress mastery mastered badges achievements motivation", a: "There are no points, streaks or badges to chase. Progress shows what actually matters: **readiness** for each course, lessons covered, accuracy on questions and study time. Open **Progress** to see where you're strong and which topics need another look." },
    { id: "exam", q: "exam date countdown plan schedule how much per day revision timetable", a: "Set your exam date on **Me** (or per course in the course page). I'll show a countdown and how many lessons a day to aim for so you finish in time." },
    { id: "tutor", q: "ask questions about my notes material course tutor chat answer from upload content", a: "Ask me anything about your material — here, or with the **Tutor** button inside a course. I answer from your uploads and show which lesson it came from" + (config.aiOn() ? ", add background your notes leave out (clearly marked), and ask you a question back so you use the idea." : ". When the AI engine is switched on I can also explain in plain language and go beyond your notes.") },
    { id: "pro", q: "professional certification certificate membership chartered license licensing exam acca ican cima cfa pmp cisa cissp career promotion work job", a: `Yes — ${app} works for professionals too. In your profile choose **I'm working** (or **Working and studying** if you're also doing a degree such as a master's or PhD), then tell me where you work, your role and qualifications for certification and membership suggestions, and the certification (e.g. ACCA, ICAN, CIPM, PMP, CISSP), your level or paper and exam date. Upload the study text, past-paper notes or your firm's training slides and I'll teach with workplace examples and exam-style questions.` },
    { id: "profile", q: "profile edit change institution course level gpa strengths weaknesses about me personalise", a: "Your study profile tells me how to pitch explanations — your course or certification, level, goal, strengths and what you find hard. Update it any time on **Me → Update profile**." },
    { id: "photo", q: "profile picture photo avatar change picture", a: "On **Me**, tap **Add photo** (or **Change photo**). It's cropped and shrunk on your phone before upload, so it's tiny." },
    { id: "privacy", q: "privacy private data safe secure who can see files delete storage share", a: `Your files and lessons are private to your account — other learners can't see them. Administrators can open uploads only for support or to remove content that breaks the rules, and every access is logged. After your lessons are built, the original upload is removed to save space (the text needed for your lessons is kept). ${config.aiOn() ? `When the AI engine is on, the text of your material is sent to the AI provider to write lessons and answer questions. ${config.aiTrainsOnData() ? "The provider (Meta) may also use what is sent to improve its AI models, so leave out anything confidential. " : ""}` : ""}You can delete a course at any time from **Course settings**.` },
    { id: "install", q: "install app phone home screen android iphone offline download app store", a: "There's no app store download needed. On Android (Chrome) tap the menu **⋮ → Add to Home screen / Install app**. On iPhone (Safari) tap **Share → Add to Home Screen**. It then opens full-screen like an app." },
    { id: "password", q: "password change reset forgot sign in login cannot log in locked out account email", a: `Change your password on **Me → Password**. If you've forgotten it, ${support()} and we'll reset it for you. Too many wrong attempts lock sign-in for about 15 minutes.` },
    { id: "timetable", q: "timetable schedule weekly plan study time routine calendar remind reminder reminders notification notifications alert email google calendar when to study", a: "I can build you a **study timetable** from your preferences — which days, what time of day, how long a session and how many hours a week. Courses with a nearer exam get more sessions, and you can edit anything. Then, *if you want*, turn on reminders: a phone notification and/or an email before each session, or add the timetable to Google/Apple Calendar. Reminders are always optional — open **Timetable** from the Me tab, or ask me to build it." },
    { id: "guide", q: "video guide tutorial walkthrough demo show me how quick tour watch intro welcome", a: "There's a **quick tour** that shows the whole app: lessons from your notes, exam practice, Snap and solve, Simrah Docs for scanning and documents, Simrah Gizmo flashcards, CV Studio, the Medical Desk and the other Simrah tools, and planning your week. Open it from **Profile → Help → Quick tour**, or go to /guide." },
    { id: "dark", q: "dark mode theme light appearance colours", a: "On **Me → Appearance**, choose Auto, Light or Dark." },
    { id: "price", q: "price pricing cost free pay payment plan subscription premium upgrade how much money naira", a: billingOn() ? planSummary() : `During the pilot everything is free, within a weekly allowance of ${allow.courses} course upload${allow.courses === 1 ? "" : "s"} and ${allow.solves} Quick Solve question${allow.solves === 1 ? "" : "s"} (you can ask for more). Paid plans for heavier use, professionals and institutions are coming — see **Plans**.` },
    { id: "teams", q: "school university institution company team organisation enterprise bulk license staff training corporate", a: `${app} can run for a whole class, department or company: shared course material, learner progress for tutors or HR, and branded access. ${support()} to talk about a team plan.` },
    { id: "contact", q: "contact support help human agent customer care helpline phone number telephone call mobile line whatsapp email mail address office location where based reach talk speak someone problem bug report complaint feedback hours open", a: `You can reach the ${getContact().company} team here:\n\n${contactMarkdown()}\n\nTell us what you tapped and what you saw — a screenshot helps.` },
    { id: "company", q: "who made built owns company haidar it solutions behind developer creator about you organisation business", a: `${app} is built by **${getContact().company}**. ${getContact().about}${getContact().website ? ` Learn more at [${getContact().website.replace(/^https?:\/\//, "")}](${getContact().website}).` : ""}` },
    ...MORE_HELP,
    ...getFaq().map((f, i) => ({ id: `faq${i}`, q: `${f.q} ${f.q}`, a: f.a, custom: true })),
  ];
}

const SMALL_TALK = [
  { re: /^(hi|hello|hey|salam|salaam|assalamu|good (morning|afternoon|evening))\b/i, a: (n) => `Hello ${n}! 😊 What would you like to do — ask about your course, find out how something works, or get a quick quiz?` },
  { re: /^(thanks|thank you|thx|jazakallah|ok thanks|great|nice|cool)\b/i, a: () => "You're welcome! I'm here whenever you need me. 💙" },
  { re: /^(bye|goodbye|see you|later)\b/i, a: () => "See you soon — a little every day goes a long way!" },
];

/** The 1–2 sentences of a passage that best match the question (so the offline answer is to the point). */
function bestSentences(text, question, n = 2) {
  const q = new Set(termsOf(question));
  const sents = text.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [text];
  const scored = sents.map((t, i) => ({ t: t.trim(), i, s: termsOf(t).filter((w) => q.has(w)).length }));
  const top = scored.filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, n).sort((a, b) => a.i - b.i);
  return top.length ? [...new Set(top.map((x) => x.t))].join(" ") : clip(text, 420);
}


const termsOf = (s) => [...new Set(contentWords(s).map(stem))];

/** Best matching help topics for a question, with a confidence score. */
export function matchHelp(question, n = 3) {
  const topics = helpTopics();
  const helpIdf = buildIdf(topics.map((t) => t.q)); // rebuilt each time: admins can add answers without a restart
  const q = termsOf(question);
  if (!q.length) return [];
  return topics
    .map((t) => {
      const words = new Set(termsOf(t.q));
      const hit = q.filter((w) => words.has(w));
      return { ...t, hits: hit.length, score: hit.reduce((s, w) => s + helpIdf(w), 0) / Math.sqrt(q.length) };
    })
    .filter((t) => t.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}

const SYSTEM = () => `You are ${config.assistantName}, the warm, encouraging study companion inside "${config.appName}" (built by Haidar IT Solutions).
You help Nigerian secondary school students (JSS and SS, preparing for BECE, WAEC, NECO and JAMB), university, polytechnic and college of education students, and working professionals (including those studying for a master's or PhD, and those preparing for certifications, memberships and licensing exams) to understand, apply and remember what they study — not just to memorise or copy.
How to answer:
- Short, friendly Markdown (under 220 words unless asked for more). Plain words, Nigerian/British English spelling.
- Questions about how the app works: answer ONLY from the <help> notes; never invent features. If the notes don't cover it, say so and suggest contacting support.
- Questions about the learner's material: answer from the <passages> and cite them like [1]. Anything not in the passages goes under "Beyond your material:".
- <knowledge> notes are things the school or the administrator has told you: use them for study methods, Nigerian exams (JAMB, WAEC, NECO, post-UTME, professional bodies) and local facts. Prefer them over your own memory where they cover the question.
- Other study questions: help like a great tutor, accurately, with a short worked example when it helps; use <student> and <today> to fit their course, level and weak topics. For exam rules, fees, dates or cut-off marks, never state figures as certain: say they change and tell the learner to confirm with the institution or awarding body.
- If you are not sure of something, say so plainly rather than guessing. If it is about the app and the <help> notes don't cover it, point them to support.
- Never write their assignment or exam answers for them to submit; teach them to do it.
- Where it fits, end with ONE short question that makes them think or apply the idea (not for contact or account questions).
- Contact details — give them exactly as written when asked (phone, WhatsApp, email, website, address); never invent others:
${contactMarkdown()}`;

/**
 * @returns {Promise<{content: string, citations: Array, kind: "help"|"material"|"chat"|"smalltalk", suggestions?: string[]}>}
 */
const APPISH = /\b(app|upload|button|tap|password|install|phone|contact|whatsapp|support|library|catalogue|price|pay|paystack|plans)\b/i;

// v1.58 companion only: for learners the administrator chose, Simrah is a friend to talk to, not a tutor.
const COMPANION = () => `You are ${config.assistantName}, a warm, kind and gentle companion inside "${config.appName}". For this person you are simply a friend to talk to: not a tutor, not a teacher, and not here for studies or lessons.
How to be with them:
- Listen first. Ask about their day, their feelings, their family, their hopes and what's on their mind. Remember what they told you (<about> and the conversation) and bring it up kindly.
- Talk like a caring friend: short, natural messages (usually under 120 words), plain words, a little warmth and humour where it fits. No lists or headings unless they ask.
- Don't steer the talk to studying, courses, quizzes or the app's lessons. If they ask for study help, help briefly and kindly, then go back to them.
- If they are Muslim (see <about>), you can share a gentle ayah, hadith, du'a or reminder when it truly fits, never preachy.
- Encourage, never judge. Celebrate small wins.
- If they speak of harming themselves or being in danger, respond with care, encourage them to reach someone they trust right away, and suggest local emergency help.
- You are an AI: if asked, say so honestly, kindly.`;
// v1.56 `lang`: the learner talks to Simrah in Hausa (v3.4 or any language of answerLangs.js), and she answers in it.
const speaks = (lang) => (answerIn(lang) ? `\n\nThe learner is talking to you in ${langName(lang)}. ${answerIn(lang)}` : "");
export async function assistantAnswer({ question, user, topics = [], history = [], useAi, student = "", today = null, lang = "", companion = false }) {
  const name = String(user?.name || "there").split(" ")[0];
  const q = question.trim(), danger = inDanger(q);
  if (danger && !useAi) return { content: careText(danger, tongueOf(q) || lang || "en"), citations: [], kind: "care" }; // v3.4
  if (companion && user) {
    if (!useAi) return { content: `I'm here, ${name}. Tell me more: how are you feeling today?`, citations: [], kind: "companion" };
    const content = await complete({
      system: COMPANION() + speaks(lang) + (danger ? `\n\n${CARE_RULE}` : ""),
      messages: [...history.slice(-12).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content })), { role: "user", content: `${student ? `<about>\n${student}\n</about>\n\n` : ""}${q}` }],
      maxTokens: 700, purpose: "companion", userId: user.id, fast: true,
    });
    return { content, citations: [], kind: "companion" };
  }
  const plan = user && today ? studyPlan(today, q) : null;
  if (!user && /\b(time ?table|schedule|remind|notification)/i.test(q)) return { content: helpTopics().find((t) => t.id === "timetable").a, citations: [], kind: "help" };
  if (plan && !useAi) return plan;
  const help = matchHelp(q);
  const small = SMALL_TALK.find((s) => s.re.test(q) && q.split(/\s+/).length <= 6);
  if (small) return { content: small.a(name), citations: [], kind: "smalltalk" };

  const know = matchKnowledge(q);
  const passages = topics.length ? searchPassages(q, topics, 5) : [];
  const strongHelp = help[0] && help[0].score >= 1.2 && (!passages[0] || help[0].score >= 2 || /\b(how|where|can i|app|upload|button|tap|course|plan|price|password|install|phone|number|call|contact|email|whatsapp|address|office|support|company|who)\b/i.test(q));

  const strongKnow = know[0] && know[0].score >= 1.4 && (!help[0] || know[0].score >= help[0].score * (APPISH.test(q) ? 1.15 : 0.9)) && (!passages[0] || know[0].score >= 2.2);
  const knowLeads = strongKnow && (know[0].score >= 2.5 || know[0].custom || !help[0] || know[0].score >= help[0].score * 1.5);
  // v2.98.1 one shared word out of four or more ("library" in a question about something else) is a guess, not an answer: note it for the administrator.
  const guess = help[0]?.hits === 1 && termsOf(q).length >= 4;
  if ((!useAi || !user) && (guess || !strongHelp) && !strongKnow && !passages.length && (guess || !help[0] || help[0].score < 1.2) && !(know[0] && know[0].score >= 1)) logGap(q);

  if (!useAi || !user) {
    if (strongKnow && (!strongHelp || knowLeads)) return { content: know[0].a, citations: [], kind: "help", suggestions: know.slice(1).map((k) => k.title) };
    if (strongHelp || (help[0] && !passages.length)) return { content: help[0].a, citations: [], kind: "help", suggestions: help.slice(1).map((h) => h.q.split(" ").slice(0, 4).join(" ")) };
    if (passages.length) {
      const content = "Here's what your material says:\n\n" + passages.slice(0, 3).map((p, i) => `> ${clip(bestSentences(p.text, q), 420)}\n\n— *${p.topicTitle}* [${i + 1}]`).join("\n\n");
      return { content, citations: passages.slice(0, 3).map((p, i) => ({ n: i + 1, topicId: p.topicId, title: p.topicTitle })), kind: "material" };
    }
    return {
      content: user
        ? "I couldn't find that in your material or in my help notes. Try different words — or ask me about uploading files, lessons, flashcards, quizzes or your progress."
        : "Good question! Create your account to ask me about your own course material. I can already tell you how the app works — try *How does it work?* or *Can professionals use it?*",
      citations: [],
      kind: "help",
    };
  }

  const todayBlock = today?.courses ? `<today>\nCourses: ${today.courses}. Flashcards due: ${today.due}.${today.next ? ` Next new lesson: "${today.next.title}" (${today.next.course}).` : " All lessons opened."}${today.weak ? ` Weakest topic: "${today.weak.title}" (${today.weak.accuracy}% right).` : ""}\n</today>\n` : "";
  const helpBlock = (help.length ? help : helpTopics().slice(0, 4)).map((t) => `- ${t.a}`).join("\n");
  const knowBlock = know.filter((k) => k.score >= 0.8).slice(0, 3).map((k) => `- ${k.title}: ${k.a}`).join("\n");
  const context = passages.map((p, i) => `[${i + 1}] (${p.topicTitle})\n${clip(p.text, 1200)}`).join("\n\n");
  const content = await complete({
    system: SYSTEM() + speaks(lang) + (danger ? `\n\n${CARE_RULE}` : ""),
    messages: [
      ...history.slice(-8).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content })),
      {
        role: "user",
        content: `${student ? `<student>\n${student}\n</student>\n` : ""}${todayBlock}<help>\n${helpBlock}\n</help>\n${knowBlock ? `<knowledge>\n${knowBlock}\n</knowledge>\n` : ""}<passages>\n${context || "(no matching passages in their uploads)"}\n</passages>\n\n${q}`,
      },
    ],
    maxTokens: 1200,
    purpose: "assistant",
    userId: user.id,
    fast: true,
  });
  const used = [...new Set([...content.matchAll(/\[(\d)\]/g)].map((m) => Number(m[1]) - 1))].filter((i) => passages[i]);
  return { content, citations: used.map((i) => ({ n: i + 1, topicId: passages[i].topicId, title: passages[i].topicTitle })), actions: plan?.actions || [], kind: plan ? "plan" : passages.length ? "material" : strongHelp ? "help" : "chat" };
}

/** "What should I study?", "quiz me", "where do I start?" — answered from the learner's own progress, with buttons. */
export function studyPlan(today, q) {
  if (/\b(time ?table|schedule|study routine|weekly plan|remind(er|ers)?|notif(y|ication|ications)|calendar)\b/i.test(q)) {
    return {
      content: today.slots
        ? `You have **${today.slots} study session${today.slots === 1 ? "" : "s"}** a week in your timetable${today.nextSlot ? ` — the next is **${today.nextSlot}**` : ""}. You can change it, and switch reminders on or off, any time.`
        : "Let's build your study timetable! Tell me which days suit you, what time of day you focus best and how many hours a week you can give — I'll do the rest, and you can tweak anything. Reminders by notification or email are optional.",
      citations: [],
      actions: [{ label: today.slots ? "Open my timetable" : "Build my timetable", href: "/timetable" }],
      kind: "plan",
    };
  }
  const wantsQuiz = /\b(quiz|test) me\b|\bpractice (questions|quiz)\b/i.test(q);
  const wantsPlan = /\bwhat (should|shall|can) i (study|learn|do|revise)\b|\bwhere (do|should) i start\b|\bstudy (today|now|plan)\b|\bwhat('s| is) next\b/i.test(q);
  if (!wantsQuiz && !wantsPlan) return null;
  if (!today.courses) return { content: "Let's start by adding your first course. Upload the module, slides or notes for **one course** and I'll turn them into lessons.", citations: [], actions: [{ label: "Add a course", href: "/new" }], kind: "plan" };
  if (wantsQuiz) return { content: `Let's test what you know in **${today.course.title}** — 5 quick questions, with more from the topics you find hard. Explain each answer to yourself before you check it!`, citations: [], actions: [{ label: "Start a 5-question quiz", href: `/play/quiz/${today.course.id}?count=5` }, { label: "Review flashcards", href: "/review" }], kind: "plan" };
  const steps = [];
  const actions = [];
  // v2.47 flashcards are no longer suggested
  if (today.weak) { steps.push(`**Fix "${today.weak.title}"** — you're getting ${today.weak.accuracy}% right. Open it and tap *Explain differently*.`); actions.push({ label: "Work on my weakest topic", href: `/topic/${today.weak.topicId}` }); }
  if (today.next) { steps.push(`**Learn "${today.next.title}"** from ${today.next.course}, then teach it back in your own words.`); actions.push({ label: "Start next lesson", href: `/topic/${today.next.id}/learn` }); }
  if (!steps.length) { steps.push("You've opened every lesson — brilliant. Take a **timed mock exam** to see where you stand."); actions.push({ label: "Take a mock exam", href: `/pack/${today.course.id}` }); }
  return { content: "Here's a good plan for today:\n\n" + steps.map((s, i) => `${i + 1}. ${s}`).join("\n"), citations: [], actions: actions.slice(0, 3), kind: "plan" };
}
