// What each kind of AI call is, in words (v1.31: shared by AI spending and a learner's spending in Administration).
// v2.41 every call is filed under its exact job: "<family>-<task>" (research-review, business-pitch-deck, chat-deck…).
// `taskName` names any key, `areaOf` groups it (Chat, Research, Business, Docs, Learning…) for the ledger.
export const TASK = {
  topic: "Writing lessons", solve: "Quick Solve", tutor: "Course tutor", assistant: "Companion chat", marking: "Marking written answers", explain: "Explain differently", teachback: "Teach-back feedback", "topic-deep": "Lesson extras", "topic-outline": "Lesson outlines", "topic-expand": "Lesson expansion",
  "solve-followup": "Quick Solve follow-ups", "past-paper": "Past papers", "past-web": "Past questions (web search)", general: "Other", ocr: "Reading photos", "ocr-pdf": "Reading scanned PDFs", transcribe: "Lecture recordings", helper: "Simrah Helpers", notes: "Ask my notes",
  deen: "My Deen questions", law: "Simrah Law", future: "Career Studio and Future-ready", viva: "Oral exams", mistake: "Why I got it wrong", knowme: "Get to know me", "knowme-portrait": "Get to know me (portrait)", storyboard: "Animated lessons (Watch)", title: "Naming uploads", summary: "Cram sheets",
  test: "Test the AI", promotion: "Promotion exam prep", hadith: "Hadith of the day", "dev-console": "Developer AI console", "dev-code": "Developer code changes", "code-studio": "Coding Studio", "image-studio": "Image Studio", "uni-courses": "Finding university courses", "uni-outline": "University course outlines",
  "lesson-kernel": "Lesson key ideas", "past-fill": "Past questions: answers and working", "certification-outline": "Certification syllabus outlines", "encyclopedia-summary": "Encyclopedia summary", business: "Business (older calls, before tasks were recorded)",
  language: "Lessons in Nigerian languages", "module-ask": "Built modules", "recovery-chat": "Reset & Rise chat", "encyclopedia-explain": "Encyclopedia explanation",
  chat: "Simrah AI answers", "chat-business": "Simrah AI (Business)", "chat-research": "Simrah AI (Research)", "chat-research-quick": "Research: quick tasks", "research-thesis-ch1": "Thesis: Chapter 1", "research-thesis-ch2": "Thesis: Chapter 2", "research-thesis-ch3": "Thesis: Chapter 3", "research-thesis-ch4": "Thesis: Chapter 4 (results)", "research-thesis-ch5": "Thesis: Chapter 5", "chat-route": "Chat: understanding the request", "chat-deck": "Chat: slide decks", "chat-summary": "Chat: conversation memory",
  chef: "Chef Simrah", "health-desk": "Medical Desk", "cv-studio": "CV Studio", recall: "Simrah Gizmo", translate: "Translate", "translate-photo": "Translate a photo", identify: "Identify (photo)", "identify-facts": "Identify: species facts", "identify-ask": "Identify: questions",
  "games-ai": "Games: AI turns", "games-trivia": "Games: trivia", "games-puzzles": "Games: puzzles", videos: "Video lessons", "video-map": "Video maps", "study-lab": "Study Lab", hear: "Listening practice", companion: "Companion", admin: "Administration tools",
  suite: "Insight Studio and Audit House", docs: "Simrah Docs", "docs-ocr": "Docs: reading scanned pages", "docs-image": "Docs: describing pictures", "docs-summary": "Docs: summaries", "docs-explain": "Docs: plain explanations", "docs-translate": "Docs: translations", "docs-ask": "Docs: questions about a document",
  "docs-tables": "Docs: tables", "docs-fields": "Docs: receipts, IDs and forms", "docs-actions": "Docs: deadlines and to-dos", "docs-edit": "Writer: Ask Simrah", "docs-deck": "Slides: decks from a topic", "docs-sheet": "Sheets: Ask Simrah", "docs-clean": "Docs: tidying scanned text",
  "school-textbook-search": "School: textbook search", "school-textbook-enrichment": "School: textbook enrichment", "school-practical-build-ahead": "School: practicals built ahead", "school-lesson-lengthen": "School: longer lessons", "school-first-principles-refresh": "School: first-principles refresh", "school-extra-lessons": "School: extra lessons",
  "business-companion": "Business: companion", "business-kit": "Business: business kit", "business-grant-studio": "Business: grant studio",
  "future-jobs": "Career: job search (web)", "future-job-assessment": "Career: job assessment", "future-lesson": "Career: future-ready lessons", "future-daily-brief": "Career: daily brief", "future-cv-import": "Career: CV import", "future-cv-polish": "Career: CV polish", "future-growth": "Career: growth plan",
  research: "Research (older calls, before tasks were recorded)", "research-import-review": "Research: review of an imported draft", "research-chat": "Research: chat agent", "research-paper-review": "Research: paper review (gaps)", "research-gap-compare": "Research: gap comparison", "research-critique": "Research: critique tool", "research-humanize": "Research: natural voice", "research-plagiarism": "Research: plagiarism check", "research-test": "Research: test the engine", "research-bench": "Research: quality test",
};
/** Research tasks (src/routes/research.js TASKS), so "research-review" reads "Research: Literature review section". */
const RESEARCH = { topics: "Generate research topics", question: "Refine research question", plan: "Build research plan", strategy: "Research strategy", deepsearch: "Deep literature search", evidence: "Evaluate evidence", explain: "Explain a concept or paper", claimcheck: "Check a claim", matrix: "Evidence matrix", review: "Literature review section", method: "Methodology section", instrument: "Research instrument", analysis: "Data analysis guidance", draft: "Draft a chapter section", rewrite: "Rewrite and polish text", critique: "Critique submitted text", abstract: "Write abstract", defence: "Viva / defence preparation", journal: "Suggest target journals", chat: "Chat over your library", autopilot: "Autopilot: full pipeline", declaration: "AI-use declaration", converse: "Chat with Simrah", continue: "Continue writing", shorten: "Shorten text", expand: "Expand text", cite: "Find places needing citations", humanize: "Natural voice", outline: "Outline", cover: "Cover letter", response: "Reviewer response", keywords: "Titles, keywords and highlights", proofread: "Proofread", objectives: "Aim, objectives and hypotheses", framework: "Theoretical and conceptual framework", proposal: "Full research proposal", sampling: "Population, sampling and sample size", ethics: "Ethics application and consent form", dmp: "Data management plan", results: "Results chapter", discussion: "Discussion chapter", conclusion: "Conclusion and recommendations", limitations: "Limitations and future research", timeline: "Work plan and timeline", budget: "Research budget", slides: "Presentation slides", poster: "Conference poster", refcheck: "Check my reference list", summarise: "Summarise a paper", paraphrase: "Paraphrase with citation", grant: "Grant or funding proposal", askpaper: "Ask your library", enhance: "Build my research from the gaps" };
/** Business Studio tasks (src/v2/server/business-ai.mjs PURPOSES). */
const BUSINESS = { companion: "Companion", "brand-item": "Brand item", "brand-questions": "Brand questions", "brand-review": "Brand review", "ad-copy": "Ad copy", "grant-draft": "Grant draft", "business-plan": "Business plan", campaign: "Campaign", letterhead: "Letterhead", "social-media": "Social media posts", "pitch-deck": "Pitch deck", sop: "Standard operating procedure", proposal: "Proposal", contract: "Contract", "marketing-copy": "Marketing copy", "cashflow-plan": "Cash-flow plan", kit: "Business kit", "grant-studio": "Grant studio" };
const FAMILY = { research: ["Research", RESEARCH], business: ["Business", BUSINESS], chat: ["Chat", {}], docs: ["Docs", {}], future: ["Career", {}], school: ["School", {}], games: ["Games", {}], identify: ["Identify", {}] };
const pretty = (s) => { const t = String(s).replace(/^agent-/, "").replace(/-/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };

export function taskName(k) {
  if (TASK[k]) return TASK[k];
  const fam = String(k).split("-")[0], rest = String(k).slice(fam.length + 1);
  const f = FAMILY[fam];
  if (f && rest) {
    if (fam === "research" && rest.startsWith("agent-")) { const t = rest.slice(6); return `Research: ${RESEARCH[t] || pretty(t)} (run by the chat agent)`; }
    if (fam === "future" && rest.startsWith("tool-")) return `Career: ${pretty(rest.slice(5))} tool`;
    return `${f[0]}: ${f[1][rest] || pretty(rest)}`;
  }
  return pretty(k); // v2.49 never a raw key on screen
}
/** Which part of the app a ledger key belongs to. */
export function areaOf(k) {
  const fam = String(k).split("-")[0];
  if (["test", "dev-console", "dev-code", "admin", "research-test", "research-bench"].includes(k)) return "Admin & developer";
  if (fam === "research") return "Research";
  if (fam === "business") return "Business";
  if (fam === "chat") return "Simrah AI";
  if (fam === "docs" || k === "ocr" || k === "ocr-pdf") return "Docs & files";
  if (fam === "future") return "Career";
  if (["assistant", "companion", "helper"].includes(k)) return "Simrah AI";
  if (["lesson", "past", "topic", "uni", "certification", "encyclopedia"].includes(fam)) return "Learning";
  if (["cv-studio", "future"].includes(k)) return "Career";
  if (fam === "school" || ["topic", "topic-deep", "topic-outline", "topic-expand", "solve", "solve-followup", "tutor", "marking", "explain", "teachback", "past-paper", "past-web", "notes", "viva", "mistake", "storyboard", "summary", "language", "module-ask", "uni-courses", "uni-outline", "promotion", "recall", "study-lab", "videos", "video-map", "transcribe", "hear"].includes(k)) return "Learning";
  if (["deen", "hadith"].includes(k)) return "Deen";
  return "Everyday tools";
}
