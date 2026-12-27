// v2.48 Search engines. Simrah was a single-page app with one title for every address, no robots.txt, no sitemap and
// no page a search engine could read without running the app, so it did not show up in search at all. This module:
//   /robots.txt              what may be crawled (public pages) and where the sitemap is
//   /sitemap.xml             every public page: home, features, each feature, the course library, each listed course
//   /features, /features/:x  a real page for every Simrah app and feature (readable without JavaScript)
//   /courses, /courses/:id   the ready-made courses in the Library, each with its lessons (titles and short summaries)
//   seoShell(html, path)     the app's own pages: a title, description and canonical address per page, structured
//                            data (Organization with the logo, WebSite, SoftwareApplication) on the home page, and
//                            "noindex" on private screens (a learner's courses, chats, administration...)
// Search Console and Bing verification codes come from GOOGLE_SITE_VERIFICATION / BING_SITE_VERIFICATION or
// Administration → Control → Search engines.
import { config } from "./config.js";
import { db, parse } from "./db.js";
import { getSetting, linkCard, putSetting } from "./settings.js";
import { companyName } from "./control.js";

const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const slugify = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "course";
const brand = () => config.appName || "Simrah";
const LOGO = "/brand/portrait-circle-512.png";
const cardPath = () => linkCard().path; // the link card the administrator chose

/** Search settings an administrator can change (verification codes, social profiles). */
export function seoSettings() {
  const s = getSetting("seo", {}) || {};
  const list = (v) => (Array.isArray(v) ? v : String(v || "").split(/[\s,]+/)).map((x) => String(x).trim()).filter((x) => /^https:\/\/[^\s"<>]+$/.test(x)).slice(0, 12);
  return {
    google: String(s.google ?? process.env.GOOGLE_SITE_VERIFICATION ?? "").trim().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100),
    bing: String(s.bing ?? process.env.BING_SITE_VERIFICATION ?? "").trim().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100),
    sameAs: list(s.sameAs ?? process.env.SEO_SAME_AS ?? ""),
    // v2.49 the address search engines should use (Administration → Live → Search engines), e.g. https://study.haidar.com.ng
    site: /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(String(s.site || "")) ? String(s.site).toLowerCase() : "",
    indexNowKey: /^[a-f0-9]{32}$/.test(String(s.indexNowKey || "")) ? s.indexNowKey : "",
    lastPing: s.lastPing || null,
  };
}
/** The address every canonical link, sitemap entry and structured-data URL uses. */
export const siteOrigin = (fallback = "") => seoSettings().site || config.origin || String(fallback || "").replace(/\/+$/, "");
export function saveSeoSettings(b = {}) {
  const cur = getSetting("seo", {}) || {};
  const code = (v) => String(v || "").trim().replace(/^.*content=["']?([A-Za-z0-9_-]+).*$/s, "$1").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100); // a whole <meta> tag pasted in works too
  const next = { ...cur };
  if (b.google !== undefined) next.google = code(b.google);
  if (b.bing !== undefined) next.bing = code(b.bing);
  if (b.site !== undefined) {
    const v = String(b.site || "").trim().toLowerCase().replace(/\/+$/, "").replace(/^(?!https?:\/\/)(?=.)/, "https://").replace(/^http:\/\//, "https://");
    if (v && !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(:\d+)?$/.test(v)) throw new Error("Write the site address like https://study.haidar.com.ng");
    next.site = v;
  }
  if (b.sameAs !== undefined) next.sameAs = (Array.isArray(b.sameAs) ? b.sameAs : String(b.sameAs).split(/[\s,]+/)).map((x) => String(x).trim()).filter((x) => /^https:\/\//.test(x)).slice(0, 12);
  putSetting("seo", next);
  return seoSettings();
}

/**
 * Every feature, with its own page. [slug, name, what people search for (title), description, keywords, intro,
 * what it does, questions people ask, address in the app]
 */
export const FEATURES = [
  { slug: "ai-chat", name: "Simrah AI Chat", title: "Simrah AI Chat: free AI assistant and tutor in English, Hausa, Yoruba, Igbo and Pidgin", app: "/chat",
    description: "Ask Simrah anything in English, Hausa, Yoruba, Igbo, Pidgin, Arabic or French: homework, exam questions, letters, business and research. Attach files and photos, talk by voice, and let her open the right tool for you.",
    keywords: ["AI chat Nigeria", "AI assistant", "Hausa AI", "Yoruba AI", "Igbo AI", "AI tutor", "ChatGPT alternative Nigeria", "ask AI questions"],
    points: ["Answers in the language you write or speak: English, Hausa, Yoruba, Igbo, Pidgin, Arabic, French and more", "Reads your PDFs, Word files, slides and photos", "Opens Simrah's tools for you: lessons, quizzes, CVs, documents", "Remembers what you are studying so answers fit your level", "Many tools on your phone work without the AI and without data"],
    faqs: [["Is Simrah AI free?", "Yes. You can start free, with a daily number of questions. Plans give more."], ["Which languages does Simrah answer in?", "Write in English, Hausa, Yoruba, Igbo, Nigerian Pidgin, Arabic or French and Simrah answers in the same language. Fulfulde, Kanuri, Igala, Tiv, Efik, Ibibio, Edo, Ijaw and Nupe can be chosen too."], ["Can I send a file or photo?", "Yes. Attach a PDF, Word file, slides or a photo and ask about it."]] },
  { slug: "waec-neco-jamb", name: "WAEC, NECO and JAMB prep", title: "WAEC, NECO and JAMB preparation: lessons, past questions and CBT practice", app: "/school",
    description: "Prepare for WAEC, NECO, BECE and JAMB by subject: short lessons from the official syllabus, past questions, timed CBT mock exams and an AI tutor for every topic.",
    keywords: ["WAEC past questions", "JAMB CBT practice", "NECO preparation", "BECE", "JAMB past questions", "WAEC syllabus lessons"],
    points: ["Every subject, lesson by lesson, from the syllabus", "Past questions with worked answers", "Timed CBT mock exams like the real JAMB", "Practicals for the sciences", "Works offline once a subject is saved"],
    faqs: [["Does Simrah have JAMB CBT practice?", "Yes. Timed mock exams in the CBT format, across your four subjects."], ["Which exams are covered?", "WAEC, NECO, BECE, JAMB and IJMB."], ["Can I study offline?", "Yes. Save a subject and its lessons and quizzes open without data."]] },
  { slug: "university-courses", name: "Find my course", title: "University course lessons from a course code (e.g. CSC 201) or course of study", app: "/find-courses",
    description: "Type your course of study, or a course code like CSC 201 or ANA 201, and Simrah builds the course: lessons with diagrams, quizzes, mock exams and past questions, for your level and semester.",
    keywords: ["university course notes Nigeria", "course code lessons", "100 level courses", "200 level course outline", "university past questions", "lecture notes"],
    points: ["Every course in your department, by level and semester", "A course code alone is enough: Simrah reads the level and semester", "Lessons with diagrams and pictures, then quizzes and mock exams", "A course built before is ready at once, free", "Professional certifications too: ICAN, ACCA, CIPM, Bar, NMCN"],
    faqs: [["Can Simrah make lessons from a course code?", "Yes. Type the code (and the title if she asks); she builds the lessons for that course."], ["Does it work for my university?", "Yes. Type your university and course of study; the course list comes from what your department teaches."]] },
  { slug: "notes-to-lessons", name: "Notes to lessons", title: "Turn your notes, PDFs and slides into lessons, quizzes and mock exams", app: "/new",
    description: "Upload lecture notes, a PDF, Word file, slides or photos of a textbook. Simrah turns them into short lessons with key points and diagrams, quizzes, written questions and timed mock exams.",
    keywords: ["notes to quiz", "PDF to quiz", "study notes AI", "slides to lessons", "make quiz from notes", "exam revision app"],
    points: ["PDF, Word, PowerPoint, photos and recordings", "Short lessons with key points, examples and diagrams", "Multiple choice, fill-in, short answer and essay questions", "Timed mock exams, marked with feedback", "A tutor that answers only from your own course"],
    faqs: [["What files can I upload?", "PDF, Word, PowerPoint and photos of pages. Lecture recordings too, where the AI supports them."], ["Are the questions marked?", "Yes. Written answers are marked against marking points, with feedback."]] },
  { slug: "quick-solve", name: "Quick Solve", title: "Quick Solve: snap a question and get the step-by-step working", app: "/solve",
    description: "Take a photo of any question, in mathematics, physics, chemistry, accounting or any subject, and Simrah shows the working step by step, then explains it another way if you need.",
    keywords: ["math solver Nigeria", "homework helper", "solve question from photo", "step by step solutions", "physics solver", "accounting solver"],
    points: ["Snap or type the question", "Step-by-step working, not just the answer", "Every subject: maths, sciences, accounting, economics", "Ask for another explanation", "Save solved questions to revise later"],
    faqs: [["Does Quick Solve show the working?", "Yes. Every answer comes with the steps, so you can learn the method."]] },
  { slug: "past-questions", name: "Past questions and mock exams", title: "Past questions and timed mock exams for every course", app: "/library",
    description: "Practise past questions for your course, find them online or upload your own, and sit timed mock exams that are marked like the real paper.",
    keywords: ["past questions", "mock exam", "exam practice app", "CBT practice", "university past questions Nigeria"],
    points: ["Upload past papers or let Simrah find them", "Each question linked to the lesson that teaches it", "Timed mock exams with a suggested time", "Fix your mistakes with a dedicated list"],
    faqs: [["Can Simrah find past questions online?", "Yes, where they are published. You can also upload your own papers."]] },
  { slug: "docs-pdf", name: "Simrah Docs", title: "Simrah Docs: scan, sign, merge, split and convert PDF, Word and Excel on your phone", app: "/docs",
    description: "A full document studio on your phone: scan papers and forms, sign and fill PDFs, merge, split and compress, convert PDF to Word or Excel and back, and make passport photos.",
    keywords: ["PDF editor", "scan documents phone", "sign PDF", "PDF to Word", "merge PDF", "compress PDF", "passport photo maker"],
    points: ["Scan with the camera: straightened, cleaned and sharp", "Sign, fill and annotate PDFs", "Merge, split, compress and reorder pages", "Convert PDF, Word, Excel and images", "Passport photos and image resizing to a target size"],
    faqs: [["Can I convert PDF to Word?", "Yes. And Word, Excel and images to PDF."], ["Can I sign a PDF on my phone?", "Yes. Draw or type your signature and place it on the page."]] },
  { slug: "office", name: "Writer, Sheets and Slides", title: "Writer, Sheets and Slides: write letters, budgets and presentations with AI", app: "/docs",
    description: "Write memos, letters and reports, build budgets and tables, and make presentations, with Simrah helping draft, fix and design. Save as Word, Excel, PowerPoint or PDF.",
    keywords: ["write letter app", "presentation maker", "budget spreadsheet", "Word on phone", "Excel on phone", "PowerPoint maker AI"],
    points: ["Writer: letters, memos, reports and applications", "Sheets: budgets, tables and formulas", "Slides: presentations from a topic or your notes", "Export to Word, Excel, PowerPoint and PDF"], faqs: [] },
  { slug: "insight-studio", name: "Insight Studio", title: "Insight Studio: data analysis, charts, forecasts and reports from your own spreadsheet", app: "/insight",
    description: "Bring in Excel, CSV or survey data and say what you need. Insight Studio, an application by Haidar IT Solutions inside Simrah, cleans it, tests it, charts it and presents it, on your phone and without a connection.",
    keywords: ["data analysis app", "SPSS alternative", "analyse Excel on phone", "ANOVA and regression", "sales forecast", "dashboard maker", "KoboToolbox analysis", "Chapter Four data analysis"],
    points: ["Ask in your own words and get tables, tests and charts", "Regression, ANOVA, t tests, chi square and forecasts", "Dashboards, maps and 3D charts", "Reports in Word, slides in PowerPoint, data in Excel", "Your data stays on your device"],
    faqs: [["Does it need the internet?", "The built-in engine works on your device without a connection or AI. Bringing in online sheets needs a connection."], ["Can I use it for my project?", "Yes. It runs the tests a results chapter needs and writes what each one means."]] },
  { slug: "audit-house", name: "Audit House", title: "Audit House: audit working papers, trial balance, sampling and reports for accountants", app: "/audit",
    description: "Audit House, an application by Haidar IT Solutions inside Simrah, takes an engagement from planning to the signed report: trial balance, materiality, sampling, evidence, findings and financial statements.",
    keywords: ["audit software Nigeria", "audit working papers", "trial balance", "materiality calculator", "audit sampling", "financial statements IFRS for SMEs"],
    points: ["Engagements, trial balance and lead schedules", "Materiality, risk and sampling", "Evidence matching, client requests and a findings register", "Financial statements and audit reports", "Share one file with partners and staff"],
    faqs: [["Can several people work on one file?", "Yes. Invite partners and staff to the practice and their work comes together."], ["Does the audit file leave my phone?", "Only when you choose to share it with your practice."]] },
  { slug: "office-desk", name: "Office Desk", title: "Office Desk: letters, approvals, tasks, staff, messages and video meetings for your office", app: "/office",
    description: "Office Desk, an application by Haidar IT Solutions inside Simrah, runs the whole office from a phone or a computer: letters on your letterhead, documents that go round for approval and signature, tasks, leave and pay, messages, and video meetings with a calendar.",
    keywords: ["office management app", "document approval workflow", "e-signature Nigeria", "video meeting app", "task management", "payslip and leave", "letterhead maker"],
    points: ["Letters, memos and forms on your own letterhead", "Review, approval, signature, stamp and seal, in order", "Tasks, ready-made workflows and automations", "Messages, voice notes, and video or audio meetings with guests", "Staff, leave and pay records"],
    faqs: [["Do guests need an account to join a meeting?", "No. They open the link, write their name, and the host lets them in."], ["How do colleagues join my office?", "Give them your office code. They enter it once in Office Desk."]] },
  { slug: "simcut", name: "Simcut", title: "Simcut: free video editor with no watermark, captions in Hausa and more, on your phone", app: "/simcut",
    description: "Simcut, the video editor inside Simrah, cuts and joins clips, adds music, captions, titles and transitions, removes backgrounds and makes ready-made videos on your own phone. It works with no internet, puts no watermark on your video, and never uploads it.",
    keywords: ["video editor no watermark", "CapCut alternative", "video editor offline", "WhatsApp status video maker", "add captions to video", "Hausa captions", "video editor Nigeria", "advert video maker"],
    points: ["Cut, join, speed, slow motion, backwards, steady and follow a face or an object", "Music made in the app, with nothing to pay and no claim on it", "Captions laid along your speech from your own words, in the language you speak", "18 ready-made videos: adverts, invitations, greetings, lessons and more", "Tell it what to do in your own words, or let it make the video for you", "Export for WhatsApp status, TikTok, Reels and YouTube, with no watermark"],
    faqs: [["Is there a watermark?", "No. Nothing is put on your video, and no tool is locked at the moment you export."], ["Does my video leave my phone?", "No. Editing and export happen on the phone itself, with or without internet."], ["Does it need AI?", "No. The editor, the captions from your words, the tracking and the ready-made videos all work without AI."]] }, // v3.5
  { slug: "cv-studio", name: "CV Studio", title: "CV Studio: professional CV and cover letter maker with interview practice", app: "/cv",
    description: "Build a professional or academic CV from beautiful templates, write cover letters for each job, and practise interview questions with feedback. Download as PDF or Word.",
    keywords: ["CV maker Nigeria", "resume builder", "cover letter generator", "academic CV", "interview practice", "CV template"],
    points: ["Professional and academic templates", "Cover letters written for each job", "Interview practice with feedback", "PDF and Word downloads that print cleanly"],
    faqs: [["Is there an academic CV template?", "Yes, with your publications, conferences and grants."]] },
  { slug: "promotion-exams", name: "Promotion exams", title: "Civil service, bank and job promotion exam preparation", app: "/promotion",
    description: "Prepare for civil service, bank and other promotion examinations: papers by topic, timed CBT mocks and interview practice.",
    keywords: ["promotion exam questions", "civil service promotion exam Nigeria", "bank promotion exam", "aptitude test practice"],
    points: ["Topics for your service or sector", "Timed CBT mock exams", "Interview practice", "Progress you can see"], faqs: [] },
  { slug: "certifications", name: "Certifications and licences", title: "ICAN, ACCA, CIPM, Bar, NMCN and other certification exam prep", app: "/find-courses?mode=cred",
    description: "Exam preparation for professional certifications and licensing exams, paper by paper from the awarding body's syllabus: ICAN, ACCA, CIPM, PMP, the Bar, NMCN, MDCN, COREN and PCN.",
    keywords: ["ICAN exam preparation", "ACCA study", "CIPM exam", "Bar final exam", "NMCN exam questions", "PMP preparation"],
    points: ["Built from the official syllabus, paper by paper", "Lessons, quizzes and timed mock exams", "Past questions where published"], faqs: [] },
  { slug: "research", name: "Simrah Research", title: "Simrah Research: AI for theses, projects, literature reviews and journal papers", app: "/research",
    description: "Write your project, thesis or journal article with Simrah: sharpen the research question, find and cite papers, find the gaps, plan the methodology, analyse data, and check plagiarism and AI writing.",
    keywords: ["thesis writing AI", "research project help Nigeria", "literature review AI", "research gap finder", "plagiarism checker", "citation generator"],
    points: ["Projects from idea to defence", "Discover millions of papers and save them to your library", "Gap Finder: compares papers with published work", "Write chapters with citations from your own library", "Critique, Natural voice and plagiarism check", "Statistics, sampling and citation tools"],
    faqs: [["Does Simrah invent references?", "No. She cites only sources in your project library and says when a claim still needs a source."]] },
  { slug: "business", name: "Simrah Business", title: "Simrah Business: invoices, stock, sales and branding for small businesses", app: "/business",
    description: "Run a small business from your phone: invoices and receipts, stock and sales, customers, a business plan, branding and marketing, with Simrah as your business coach.",
    keywords: ["invoice app Nigeria", "inventory app", "small business app", "sales record app", "business plan generator", "receipt maker"],
    points: ["Invoices and receipts in Naira", "Stock, sales and customers", "Business plans and pitch decks", "Branding and marketing posts", "A coach for decisions"], faqs: [] },
  { slug: "medical-desk", name: "Medical Desk", title: "Medical Desk: understand symptoms, medicines and lab results", app: "/health",
    description: "Understand symptoms, medicines and lab results in plain language, and know when to see a doctor. Information only, never a replacement for a health worker.",
    keywords: ["symptom checker", "lab result explained", "drug information", "health app Nigeria"],
    points: ["Symptoms explained, with warning signs", "Medicines: what they are for and how to take them", "Lab results in plain language"], faqs: [["Does Medical Desk replace a doctor?", "No. It explains and tells you when to see a health worker."]] },
  { slug: "law", name: "Simrah Law", title: "Simrah Law: your rights, contracts and legal letters in plain language", app: "/law",
    description: "Know your rights, understand a contract before you sign, and draft legal letters, with Nigerian law in plain language. Information only, not a lawyer.",
    keywords: ["know your rights Nigeria", "tenancy rights", "contract review", "legal letter template", "employment law Nigeria"],
    points: ["Your rights as a tenant, employee and consumer", "Contracts explained clause by clause", "Demand letters and complaints"], faqs: [] },
  { slug: "deen", name: "My Deen", title: "My Deen: prayer times, azkar, duas, Qibla and Zakat", app: "/deen",
    description: "Accurate prayer times for your town, morning and evening azkar, duas, the Qibla, a Zakat calculator, fasting and the Hijri calendar, with gentle reminders.",
    keywords: ["prayer times Nigeria", "azkar", "duas", "Qibla direction", "Zakat calculator", "Hijri calendar"],
    points: ["Prayer times and adhan reminders", "Azkar and duas, with audio", "Qibla, Zakat and tasbih", "Ramadan and fasting"], faqs: [] },
  { slug: "quran", name: "The Qur'an", title: "Read and listen to the Qur'an: Uthmani and IndoPak script, 100+ reciters", app: "/deen/quran",
    description: "Read the Qur'an in Uthmani or IndoPak script with translation, and listen with 100+ reciters, verse by verse or whole surahs.",
    keywords: ["Quran app", "Quran audio", "IndoPak Quran", "Quran with translation", "Quran reciters"],
    points: ["Uthmani and IndoPak script", "100+ reciters, verse by verse or whole surahs", "Translation and tafsir"], faqs: [] },
  { slug: "islamic-library", name: "Islamic Library and Hadith", title: "Islamic Library: hadith collections, books, tafsir and Islamic videos", app: "/deen/library",
    description: "Sahih al-Bukhari, Sahih Muslim, the Sunan, the Muwatta, Riyad as-Salihin and the Forty Hadith, with Islamic books by subject, tafsir, lectures and Deen Academy courses with certificates.",
    keywords: ["hadith collection", "Sahih Bukhari", "Riyad as-Salihin", "40 hadith Nawawi", "Islamic books", "Islamic course certificate"],
    points: ["The major hadith collections in Arabic and English", "Books on every subject, with tafsir", "Deen Academy: structured learning with certificates", "Lectures and reminders to share"], faqs: [] },
  { slug: "translate", name: "Simrah Translate", title: "Translate English, Hausa, Yoruba, Igbo, Igala and Pidgin by typing, speaking or a photo", app: "/translate",
    description: "Translate between English, Hausa, Yoruba, Igbo, Igala, Pidgin and many more languages: type, speak or snap a photo of the text.",
    keywords: ["English to Hausa translation", "Hausa translator", "Yoruba translator", "Igbo translation", "Igala translator", "Pidgin translator"],
    points: ["Type, speak or snap a photo", "Nigerian languages and many more", "Save phrases you use often"], faqs: [] },
  { slug: "image-video-studio", name: "Image and Video Studio", title: "AI Image and Video Studio: create, edit and enhance pictures and short videos", app: "/image-studio",
    description: "Generate pictures and short videos from a description, edit and enhance photos, and make posters and posts.",
    keywords: ["AI image generator", "photo enhancer", "AI video maker", "poster maker"],
    points: ["Pictures from a description", "Edit and enhance photos", "Short videos from a prompt"], faqs: [] },
  { slug: "coding-studio", name: "Coding Studio", title: "Coding Studio: learn to code on your phone with a live preview and a tutor", app: "/code-studio",
    description: "Write HTML, CSS, JavaScript and Python in a multi-file editor with a live preview, and learn with a coding tutor that explains your errors.",
    keywords: ["learn coding Nigeria", "code editor phone", "learn Python", "learn web development"],
    points: ["Multi-file editor", "Live preview", "A tutor that explains errors"], faqs: [] },
  { slug: "gizmo", name: "Simrah Gizmo", title: "Simrah Gizmo: quiz games and live challenges with friends", app: "/recall",
    description: "Turn any topic or your notes into quiz games, then challenge friends and classmates live.",
    keywords: ["quiz game", "study game", "class quiz", "challenge friends quiz"],
    points: ["Quiz games from your notes", "Live games with friends", "Brain training"], faqs: [] },
  { slug: "career", name: "My Path and Grow", title: "Career growth: skills, roles, promotion and certifications", app: "/grow",
    description: "See the skills and roles your career can lead to, prepare for promotion and certifications, and learn with colleagues in Study Circles.",
    keywords: ["career guidance Nigeria", "career path", "skills development", "professional development app"],
    points: ["Skills and roles for your field", "Promotion exams and certifications", "Study Circles with colleagues"], faqs: [] },
];
const bySlug = new Map(FEATURES.map((f) => [f.slug, f]));

/* ---------- page shell ---------- */
function ld(obj) { return `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`; }
function orgLd(origin) {
  const s = seoSettings();
  return { "@type": "Organization", "@id": `${origin}/#org`, name: brand(), alternateName: ["Learn with Simrah", `${brand()} AI`], url: `${origin}/`,
    logo: { "@type": "ImageObject", url: `${origin}${LOGO}`, width: 512, height: 512 }, image: `${origin}${cardPath()}`,
    parentOrganization: { "@type": "Organization", name: companyName() }, ...(s.sameAs.length ? { sameAs: s.sameAs } : {}) };
}
function appLd(origin) {
  return { "@type": "SoftwareApplication", "@id": `${origin}/#app`, name: brand(), applicationCategory: "EducationalApplication", applicationSubCategory: "AI assistant",
    operatingSystem: "Android, iOS, Windows, macOS, Web", url: `${origin}/`, image: `${origin}${cardPath()}`, inLanguage: ["en", "ha"],
    offers: { "@type": "Offer", price: "0", priceCurrency: "NGN" }, publisher: { "@id": `${origin}/#org` },
    description: "One app with an AI tutor and assistant, WAEC, NECO and JAMB prep, university courses from a course code, past questions and mock exams, PDF and document tools, CV Studio, research and business tools, the Qur'an and My Deen.",
    featureList: FEATURES.map((f) => f.name).join(", ") };
}
export function homeLd(origin) {
  return { "@context": "https://schema.org", "@graph": [orgLd(origin),
    { "@type": "WebSite", "@id": `${origin}/#site`, name: brand(), url: `${origin}/`, publisher: { "@id": `${origin}/#org` }, inLanguage: "en-NG",
      potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${origin}/features?q={search_term_string}` }, "query-input": "required name=search_term_string" } },
    appLd(origin)] };
}
const crumbs = (origin, list) => ({ "@type": "BreadcrumbList", itemListElement: list.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${origin}${path}` })) });

function verifyTags() {
  const s = seoSettings();
  return `${s.google ? `<meta name="google-site-verification" content="${esc(s.google)}">\n` : ""}${s.bing ? `<meta name="msvalidate.01" content="${esc(s.bing)}">\n` : ""}`;
}

function page({ origin, path, title, description, keywords = [], body, graph = [], image = cardPath(), noindex = false }) {
  const url = `${origin}${path}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${keywords.length ? `<meta name="keywords" content="${esc(keywords.join(", "))}">\n` : ""}<meta name="robots" content="${noindex ? "noindex, follow" : "index, follow, max-image-preview:large, max-snippet:-1"}">
${noindex ? "" : `<link rel="canonical" href="${esc(url)}">\n`}${verifyTags()}<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(brand())}">
<meta property="og:locale" content="en_NG">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(origin + image)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(origin + image)}">
<meta name="theme-color" content="#062a4a">
<link rel="icon" href="/favicon.ico?v=7" sizes="any">
<link rel="icon" type="image/png" sizes="48x48" href="/brand/favicon-48.png?v=7">
<link rel="icon" type="image/png" sizes="96x96" href="/brand/favicon-96.png?v=7">
<link rel="icon" type="image/png" sizes="192x192" href="/brand/favicon-192.png?v=7">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png?v=6">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="stylesheet" href="/css/seo.css?v=3.0.0">
${ld({ "@context": "https://schema.org", "@graph": [orgLd(origin), ...graph] })}
</head>
<body>
<header class="sx-top"><div class="sx-wrap">
<a class="sx-brand" href="/"><img src="${LOGO}" alt="${esc(brand())} logo" width="40" height="40"><span><b>${esc(brand())}</b><small>by ${esc(companyName())}</small></span></a>
<nav aria-label="Main"><a href="/features">Features</a><a href="/courses">Courses</a><a href="/plans">Plans</a><a class="sx-cta" href="/join">Start free</a></nav>
</div></header>
<main class="sx-wrap">
${body}
</main>
<footer class="sx-foot"><div class="sx-wrap">
<div><a class="sx-brand" href="/"><img src="${LOGO}" alt="" width="32" height="32"><b>${esc(brand())}</b></a><p>Your AI tutor and assistant. Free to start, works offline, made in Nigeria by ${esc(companyName())}.</p></div>
<nav aria-label="Features">${FEATURES.slice(0, 12).map((f) => `<a href="/features/${f.slug}">${esc(f.name)}</a>`).join("")}</nav>
<nav aria-label="More">${FEATURES.slice(12).map((f) => `<a href="/features/${f.slug}">${esc(f.name)}</a>`).join("")}<a href="/courses">Course library</a><a href="/install">Install the app</a><a href="/support">Help</a><a href="/privacy">Privacy</a></nav>
</div></footer>
</body>
</html>`;
}

const cta = (app, label = "Open in Simrah") => `<p class="sx-ctas"><a class="sx-btn" href="/join">Start free</a><a class="sx-btn ghost" href="${esc(app)}">${esc(label)}</a></p>`;

/* ---------- /features ---------- */
export function featuresPage(origin, q = "") {
  const t = String(q || "").trim().toLowerCase().slice(0, 80);
  const list = t ? FEATURES.filter((f) => `${f.name} ${f.title} ${f.description} ${f.keywords.join(" ")}`.toLowerCase().includes(t)) : FEATURES;
  const body = `<section class="sx-hero"><img src="${LOGO}" alt="${esc(brand())}" width="96" height="96"><div>
<h1>Everything ${esc(brand())} can do</h1>
<p>One app with an AI tutor and assistant, exam prep for WAEC, NECO and JAMB, university courses from a course code, document and PDF tools, CV Studio, research, business, the Qur'an and more. Free to start, works offline.</p>
<form class="sx-search" action="/features" method="get" role="search"><input type="search" name="q" value="${esc(q)}" placeholder="Search features, e.g. JAMB, PDF, CV" aria-label="Search features"><button>Search</button></form>
</div></section>
${t && !list.length ? `<p>No feature matches “${esc(q)}”. <a href="/features">See them all</a>.</p>` : ""}
<section class="sx-grid">${list.map((f) => `<a class="sx-card" href="/features/${f.slug}"><h2>${esc(f.name)}</h2><p>${esc(f.description)}</p><span>Learn more →</span></a>`).join("")}</section>
${cta("/", "Open Simrah")}`;
  return page({ origin, path: t ? `/features?q=${encodeURIComponent(t)}` : "/features", noindex: !!t,
    title: `${brand()} features: AI tutor, WAEC & JAMB prep, PDF tools, CV maker, research and more`,
    description: `Every ${brand()} app and feature: AI chat in English, Hausa, Yoruba, Igbo and Pidgin, WAEC, NECO and JAMB prep, lessons from a course code, past questions, PDF and document tools, CV Studio, research, business, Medical Desk, Law and the Qur'an.`,
    keywords: [...new Set(FEATURES.flatMap((f) => f.keywords.slice(0, 2)))],
    body, graph: [crumbs(origin, [[brand(), "/"], ["Features", "/features"]]), appLd(origin),
      { "@type": "ItemList", name: `${brand()} features`, itemListElement: FEATURES.map((f, i) => ({ "@type": "ListItem", position: i + 1, url: `${origin}/features/${f.slug}`, name: f.name })) }] });
}

/* ---------- /features/:slug ---------- */
export function featurePage(origin, slug) {
  const f = bySlug.get(slug);
  if (!f) return null;
  const related = FEATURES.filter((x) => x !== f).sort((a, b) => b.keywords.filter((k) => f.keywords.some((m) => m.split(" ").some((w) => w.length > 3 && k.includes(w)))).length - a.keywords.filter((k) => f.keywords.some((m) => m.split(" ").some((w) => w.length > 3 && k.includes(w)))).length).slice(0, 6);
  const body = `<nav class="sx-crumbs" aria-label="Breadcrumb"><a href="/">${esc(brand())}</a> › <a href="/features">Features</a> › <span>${esc(f.name)}</span></nav>
<section class="sx-hero"><img src="${LOGO}" alt="${esc(brand())}" width="96" height="96"><div><h1>${esc(f.title)}</h1><p>${esc(f.description)}</p>${cta(f.app, `Open ${f.name}`)}</div></section>
<section class="sx-block"><h2>What ${esc(f.name)} does</h2><ul class="sx-points">${f.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></section>
${f.faqs.length ? `<section class="sx-block"><h2>Questions people ask</h2>${f.faqs.map(([q, a]) => `<details open><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}</section>` : ""}
<section class="sx-block"><h2>Part of ${esc(brand())}</h2><p>${esc(f.name)} is one of ${FEATURES.length}+ tools in ${esc(brand())}, a single app with an AI tutor and assistant. Install it on Android, iPhone or a computer from your browser, start free, and keep studying offline.</p></section>
<section class="sx-block"><h2>Also in ${esc(brand())}</h2><div class="sx-grid small">${related.map((x) => `<a class="sx-card" href="/features/${x.slug}"><h3>${esc(x.name)}</h3><p>${esc(x.description.slice(0, 140))}…</p></a>`).join("")}</div></section>`;
  const graph = [crumbs(origin, [[brand(), "/"], ["Features", "/features"], [f.name, `/features/${f.slug}`]]),
    { "@type": "WebPage", "@id": `${origin}/features/${f.slug}`, name: f.title, description: f.description, isPartOf: { "@id": `${origin}/#site` }, about: { "@id": `${origin}/#app` }, primaryImageOfPage: `${origin}${cardPath()}` },
    { ...appLd(origin), "@id": undefined, name: `${brand()}: ${f.name}`, description: f.description, featureList: f.points.join(", ") }];
  if (f.faqs.length) graph.push({ "@type": "FAQPage", mainEntity: f.faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
  return page({ origin, path: `/features/${f.slug}`, title: `${f.title} | ${brand()}`, description: f.description, keywords: [brand(), ...f.keywords], body, graph });
}

/* ---------- /courses ---------- */
const listed = (limit = 5000) => { try { return db.all("SELECT id, title, blurb, category, institution, level, lessons, questions, minutes, kind, updated_at, listed_at FROM catalogue WHERE status='listed' ORDER BY featured DESC, adds DESC, listed_at DESC LIMIT ?", limit); } catch { return []; } };
const courseUrl = (c) => `/courses/${c.id}/${slugify(c.title)}`;
export function coursesPage(origin, q = "") {
  const t = String(q || "").trim().toLowerCase().slice(0, 80);
  const all = listed(2000), list = (t ? all.filter((c) => `${c.title} ${c.blurb || ""} ${c.institution || ""}`.toLowerCase().includes(t)) : all).slice(0, 600);
  const body = `<section class="sx-hero"><img src="${LOGO}" alt="${esc(brand())}" width="96" height="96"><div>
<h1>Free ready-made courses</h1><p>${all.length.toLocaleString("en-NG")} courses with lessons, quizzes and mock exams: university courses, WAEC, NECO and JAMB subjects, professional certifications and Islamic books. Add any of them free in ${esc(brand())}.</p>
<form class="sx-search" action="/courses" method="get" role="search"><input type="search" name="q" value="${esc(q)}" placeholder="Search courses, e.g. CSC 201, Biology" aria-label="Search courses"><button>Search</button></form></div></section>
<section class="sx-list">${list.map((c) => `<a class="sx-row" href="${courseUrl(c)}"><b>${esc(c.title)}</b><small>${esc([c.lessons ? `${c.lessons} lessons` : "", c.institution, c.level].filter(Boolean).join(" · "))}</small></a>`).join("") || "<p>The library is growing. Check back soon.</p>"}</section>
${cta("/catalogue", "Browse in the app")}`;
  return page({ origin, path: t ? `/courses?q=${encodeURIComponent(t)}` : "/courses", noindex: !!t,
    title: `Free courses with lessons and past questions | ${brand()}`,
    description: `Free ready-made courses: university courses by course code, WAEC, NECO and JAMB subjects, ICAN, ACCA and other certifications, with lessons, quizzes and mock exams.`,
    keywords: ["free online courses Nigeria", "university course lessons", "WAEC lessons", "JAMB lessons", "course notes"],
    body, graph: [crumbs(origin, [[brand(), "/"], ["Courses", "/courses"]]),
      { "@type": "ItemList", name: "Courses", itemListElement: list.slice(0, 100).map((c, i) => ({ "@type": "ListItem", position: i + 1, url: `${origin}${courseUrl(c)}`, name: c.title })) }] });
}

/** One course: its lessons (titles and short summaries), the questions and the time it takes. */
export function coursePage(origin, id) {
  let c; try { c = db.get("SELECT * FROM catalogue WHERE id=? AND status='listed'", String(id)); } catch { c = null; }
  if (!c) return null;
  const outline = (parse(c.outline, []) || []).filter((x) => x?.title).slice(0, 80);
  const description = (c.blurb || `${c.title}: ${c.lessons || outline.length} lessons${c.questions ? `, ${c.questions} practice questions` : ""} and mock exams. Free in ${brand()}.`).replace(/\s+/g, " ").slice(0, 300);
  const body = `<nav class="sx-crumbs" aria-label="Breadcrumb"><a href="/">${esc(brand())}</a> › <a href="/courses">Courses</a> › <span>${esc(c.title)}</span></nav>
<section class="sx-hero"><img src="${LOGO}" alt="${esc(brand())}" width="96" height="96"><div><h1>${esc(c.title)}</h1><p>${esc(description)}</p>
<p class="sx-facts">${[c.lessons ? `${c.lessons} lessons` : "", c.questions ? `${c.questions} questions` : "", c.minutes ? `about ${Math.max(1, Math.round(c.minutes / 60))} h of study` : "", c.institution, c.level].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join("")}</p>
${cta(`/catalogue/${c.id}`, "Add this course free")}</div></section>
${outline.length ? `<section class="sx-block"><h2>Lessons in this course</h2><ol class="sx-outline">${outline.map((x) => `<li><b>${esc(x.title)}</b>${x.summary ? `<p>${esc(x.summary)}</p>` : ""}</li>`).join("")}</ol></section>` : ""}
<section class="sx-block"><h2>How you learn it</h2><ul class="sx-points"><li>Short lessons with key points, examples and diagrams</li><li>Quizzes after each lesson, and timed mock exams</li><li>A tutor that answers from this course</li><li>Saved on your phone to study offline</li></ul></section>`;
  const graph = [crumbs(origin, [[brand(), "/"], ["Courses", "/courses"], [c.title, courseUrl(c)]]),
    { "@type": "Course", name: c.title, description, url: `${origin}${courseUrl(c)}`, inLanguage: "en", isAccessibleForFree: true,
      provider: { "@id": `${origin}/#org` }, ...(c.institution ? { educationalCredentialAwarded: undefined, sourceOrganization: { "@type": "Organization", name: c.institution } } : {}),
      ...(c.level ? { educationalLevel: c.level } : {}),
      ...(outline.length ? { syllabusSections: outline.slice(0, 40).map((x) => ({ "@type": "Syllabus", name: x.title, ...(x.summary ? { description: x.summary } : {}) })) } : {}),
      offers: [{ "@type": "Offer", category: "Free", price: 0, priceCurrency: "NGN" }],
      hasCourseInstance: [{ "@type": "CourseInstance", courseMode: "Online", courseWorkload: c.minutes ? `PT${Math.max(1, Math.round(c.minutes / 60))}H` : "PT2H" }] }];
  return page({ origin, path: courseUrl(c), title: `${c.title}: free lessons and practice questions | ${brand()}`, description, keywords: [c.title, c.institution, c.level, "lessons", "past questions"].filter(Boolean), body, graph });
}

/* ---------- robots.txt and sitemap.xml ---------- */
export const robotsTxt = (origin) => `# ${brand()}
User-agent: *
Allow: /
Allow: /features
Allow: /courses
Disallow: /api/
Disallow: /admin
Disallow: /me
Disallow: /inbox
Disallow: /reset/
Disallow: /parent/
Disallow: /*?card=

Sitemap: ${origin}/sitemap.xml
`;

export function sitemapXml(origin) {
  const day = (s) => String(s || "").slice(0, 10) || new Date().toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  const urls = [["/", today, "1.0", "daily"], ["/features", today, "0.9", "weekly"], ["/courses", today, "0.9", "daily"], ["/plans", today, "0.7", "monthly"], ["/install", today, "0.6", "monthly"],
    ["/join", today, "0.6", "monthly"], ["/login", today, "0.4", "monthly"], ["/support", today, "0.4", "monthly"], ["/privacy", today, "0.3", "yearly"], ["/guide", today, "0.4", "monthly"],
    ...FEATURES.map((f) => [`/features/${f.slug}`, today, "0.8", "weekly"]),
    ...listed(45000).map((c) => [courseUrl(c), day(c.updated_at || c.listed_at), "0.6", "weekly"])];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map(([p, d, pr, f]) => `<url><loc>${esc(origin + p)}</loc><lastmod>${d}</lastmod><changefreq>${f}</changefreq><priority>${pr}</priority>${p === "/" ? `<image:image><image:loc>${esc(origin + LOGO)}</image:loc></image:image>` : ""}</url>`).join("\n")}
</urlset>`;
}

/* ---------- the app's own pages ---------- */
// Pages anyone may find in search. Everything else is a signed-in screen and is marked noindex.
const PUBLIC_META = {
  "/": [`${brand()}: AI tutor and assistant for exams, courses, PDFs, CVs and more`, `${brand()} is one free app with an AI tutor and assistant in English, Hausa, Yoruba, Igbo and Pidgin: WAEC, NECO and JAMB prep, lessons from any course code, past questions and mock exams, PDF and document tools, CV Studio, research, business and the Qur'an. Works offline.`],
  "/login": [`Sign in | ${brand()}`, `Sign in to ${brand()}: your courses, chats, documents and progress on any phone or computer.`],
  "/join": [`Create your free account | ${brand()}`, `Join ${brand()} free: an AI tutor and assistant, exam prep, course lessons, PDF tools, CV Studio and more in one app.`],
  "/install": [`Install the ${brand()} app on Android, iPhone or computer`, `Install ${brand()} from your browser on Android, iPhone, Windows or Mac in seconds. Small, fast and works offline.`],
  "/plans": [`Plans and prices | ${brand()}`, `${brand()} is free to start. Compare plans for more AI questions, courses, research and business tools.`],
  "/support": [`Help and support | ${brand()}`, `Get help with ${brand()}: accounts, courses, plans, documents and the app.`],
  "/privacy": [`Privacy policy | ${brand()}`, `How ${brand()} keeps your data private and safe.`],
  "/guide": [`How to use ${brand()}: a quick guide`, `A short guide to ${brand()}: chat, courses, exam prep, documents and more.`],
};
const PUBLIC_PREFIX = /^\/(c|cert|o|organization|passport|deen\/(videos|quran|hadith|ayah)|islamic)\//;
const NOINDEX_EXACT = new Set(["/forgot", "/organization-login"]);

/** Stamps the title, description, canonical address, robots rule and structured data into the app shell. */
export function seoShell(html, path, origin) {
  const p = path.length > 1 ? path.replace(/\/+$/, "") : path;
  const meta = PUBLIC_META[p];
  const indexable = !!meta || PUBLIC_PREFIX.test(p + "/");
  const robots = indexable && !NOINDEX_EXACT.has(p) ? "index, follow, max-image-preview:large, max-snippet:-1" : "noindex, nofollow";
  let out = html.replace(/<meta name="robots"[^>]*>\n?/, "");
  const head = [`<meta name="robots" content="${robots}">`, indexable ? `<link rel="canonical" href="${esc(origin + p)}">` : "", verifyTags().trim(), p === "/" ? ld(homeLd(origin)) : ""].filter(Boolean).join("\n");
  if (meta) {
    const [title, description] = meta;
    out = out.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
      .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(description)}">`);
    if (p !== "/") out = out.replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)}">`).replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(description)}">`);
  }
  out = out.replace("</head>", `${head}\n</head>`);
  // Links a crawler can follow even before the app starts (the app replaces this block when it opens).
  if (p === "/") out = out.replace(/<div id="app"([^>]*)>/, `<div id="app"$1><noscript><h1>${esc(PUBLIC_META["/"][0])}</h1><p>${esc(PUBLIC_META["/"][1])}</p><ul>${FEATURES.map((f) => `<li><a href="/features/${f.slug}">${esc(f.name)}</a>: ${esc(f.description)}</li>`).join("")}</ul><p><a href="/courses">Free courses</a> · <a href="/features">All features</a> · <a href="/join">Start free</a></p></noscript>`);
  return out;
}

/** Routes the server answers itself (no app, no sign-in). Returns { status, body, type } or null. */
/* ---------- v2.49 IndexNow: tell Bing (and Yandex, Seznam, Naver) about every page at once ---------- */
export function indexNowKey() {
  const s = getSetting("seo", {}) || {};
  if (/^[a-f0-9]{32}$/.test(String(s.indexNowKey || ""))) return s.indexNowKey;
  const key = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
  putSetting("seo", { ...s, indexNowKey: key });
  return key;
}
/** Every public address in the sitemap. */
export function publicUrls(origin) { return [...sitemapXml(origin).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&")).filter((u) => !/\/brand\//.test(u)); }
export async function pingIndexNow(origin) {
  const key = indexNowKey(), host = new URL(origin).host, urls = publicUrls(origin).slice(0, 10000);
  const res = await fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify({ host, key, keyLocation: `${origin}/${key}.txt`, urlList: urls }), signal: AbortSignal.timeout(20_000) });
  const s = getSetting("seo", {}) || {};
  const ok = res.status === 200 || res.status === 202;
  putSetting("seo", { ...s, lastPing: { at: new Date().toISOString(), status: res.status, urls: urls.length, ok } });
  return { ok, status: res.status, urls: urls.length, note: ok ? "Bing and the IndexNow search engines have the list." : res.status === 403 ? "The key file could not be read at your site address. Check the site address is right and the site is online." : res.status === 422 ? "The addresses don't match the site address. Check the site address." : `IndexNow answered ${res.status}.` };
}

/** A health check of what search engines see: robots.txt, the sitemap, the home page tags. */
export async function seoCheck(origin) {
  const get = async (p) => { try { const r = await fetch(origin + p, { redirect: "follow", signal: AbortSignal.timeout(15_000), headers: { "user-agent": "SimrahSeoCheck/1.0" } }); return { status: r.status, text: await r.text() }; } catch (e) { return { status: 0, text: "", error: e.message }; } };
  const [robots, sitemap, home, feat] = await Promise.all([get("/robots.txt"), get("/sitemap.xml"), get("/"), get("/features")]);
  const s = seoSettings(), items = [];
  const add = (ok, label, detail) => items.push({ ok, label, detail });
  add(robots.status === 200 && /Sitemap:/i.test(robots.text), "robots.txt", robots.status ? `HTTP ${robots.status}${/Disallow:\s*\/\s*$/m.test(robots.text) ? " · blocks the whole site!" : ""}` : `not reachable (${robots.error || "no answer"})`);
  const n = (sitemap.text.match(/<loc>/g) || []).length;
  add(sitemap.status === 200 && n > 0, "sitemap.xml", sitemap.status ? `HTTP ${sitemap.status} · ${n} addresses` : "not reachable");
  add(home.status === 200 && /<link rel="canonical"/.test(home.text), "Home page canonical address", home.status ? (/<link rel="canonical" href="([^"]+)"/.exec(home.text)?.[1] || "missing") : "not reachable");
  add(/application\/ld\+json/.test(home.text), "Structured data (logo, app, site search)", /application\/ld\+json/.test(home.text) ? "present" : "missing");
  add(!/noindex/.test((/<meta name="robots" content="([^"]+)"/.exec(home.text) || [])[1] || ""), "Home page can be indexed", (/<meta name="robots" content="([^"]+)"/.exec(home.text) || [])[1] || "no rule (allowed)");
  const fav = await get("/favicon.ico");
  add(fav.status === 200, "Site icon (/favicon.ico)", fav.status ? `HTTP ${fav.status}${fav.status === 200 ? "" : " · Google asks for this file first"}` : "not reachable");
  add(feat.status === 200, "Feature pages", feat.status ? `HTTP ${feat.status}` : "not reachable");
  add(!!s.google && home.text.includes(s.google), "Google verification tag", s.google ? (home.text.includes(s.google) ? "on the home page" : "saved but not on the page yet") : "not added yet");
  add(!!s.bing && home.text.includes(s.bing), "Bing verification tag", s.bing ? (home.text.includes(s.bing) ? "on the home page" : "saved but not on the page yet") : "not added yet");
  add(origin.startsWith("https://"), "Secure address (https)", origin);
  return { origin, items, ok: items.filter((x) => x.ok).length, total: items.length };
}

export function seoRoute(path, url, origin) {
  // v2.49 the IndexNow key file proves the site is ours
  const k = /^\/([a-f0-9]{32})\.txt$/.exec(path);
  if (k) { const s = getSetting("seo", {}) || {}; return k[1] === s.indexNowKey ? { body: k[1], type: "text/plain; charset=utf-8", cache: "public, max-age=86400" } : null; }
  if (path === "/robots.txt") return { body: robotsTxt(origin), type: "text/plain; charset=utf-8", cache: "public, max-age=3600" };
  if (path === "/sitemap.xml") return { body: sitemapXml(origin), type: "application/xml; charset=utf-8", cache: "public, max-age=3600" };
  if (path === "/features" || path === "/features/") return { body: featuresPage(origin, url.searchParams.get("q") || "") };
  let m = /^\/features\/([a-z0-9-]{2,60})\/?$/.exec(path);
  if (m) { const body = featurePage(origin, m[1]); return body ? { body } : null; }
  if (path === "/courses" || path === "/courses/") return { body: coursesPage(origin, url.searchParams.get("q") || "") };
  m = /^\/courses\/(cat_[A-Za-z0-9-]{8,60})(?:\/[a-z0-9-]*)?\/?$/.exec(path);
  if (m) { const body = coursePage(origin, m[1]); return body ? { body } : { status: 404, body: page({ origin, path, title: `Course not found | ${brand()}`, description: "This course is not in the library any more.", body: `<h1>Course not found</h1><p>It may have been removed. <a href="/courses">See every course</a>.</p>`, noindex: true }) }; }
  return null;
}
