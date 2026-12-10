import { createHash, randomUUID } from "node:crypto";
import { completeJsonFull } from "./engine/ai.js";
import { unlimited } from "./access.js";
import { webSearchEnabled } from "./config.js";
import { featureOn } from "./control.js";
import { db, json, now, parse } from "./db.js";
import { notifyUser } from "./inbox.js";
import { isPostgrad, learnerType, readProfile } from "./engine/profile.js";
import { slug } from "./data/institutions.js";
import { localParts, zoneOf } from "./timetable.js";
import { pathwayForProfile } from "../public/js/proPathways.js";

/*
 * v1.10 Future-ready: for working professionals, beyond their certification.
 *   - "Is my job AI-proof?": how AI is changing their job, which tasks are exposed and which stay human, the skills to
 *     build, and a 30-day plan. Written once per job title (and industry) and shared by everyone with that job.
 *   - Future skills: short lessons on AI tools for their work, data, digital leadership, communication and money,
 *     each written once per job and shared.
 *   - "AI in your field": a compact daily brief per industry or course, generated once and shared.
 * Nothing here uses the learner's Quick Solve or course allowance; the monthly AI budget still applies.
 */
export const FUTURE_TOPICS = [
  { id: "ai-tools", name: "AI tools for your work", icon: "sparkle", lessons: ["Where AI already helps in your job", "Asking AI well: prompts that get useful work", "Checking AI's work: accuracy, bias and privacy"] },
  { id: "data", name: "Working with data", icon: "chart", lessons: ["Reading numbers with confidence", "Spreadsheets that answer real questions", "Telling a clear story with data"] },
  { id: "leadership", name: "Digital leadership", icon: "compass", lessons: ["Leading people through change", "Working well in hybrid and remote teams", "Making good decisions with AI in the loop"] },
  { id: "communication", name: "Communicating in the AI era", icon: "chat", lessons: ["Writing clearly and briefly", "Presenting ideas that persuade", "Building your professional name online"] },
  { id: "money", name: "Money and resilience", icon: "trend", lessons: ["A budget and an emergency fund that work", "Saving and investing basics in Nigeria", "Earning a second income from your skills"] },
  { id: "career-moves", name: "Career moves", icon: "briefcase", lessons: ["Knowing your worth and asking for it", "Networking without feeling fake", "Changing roles or industries with confidence"] },
  { id: "wellbeing", name: "Focus and wellbeing", icon: "heart", lessons: ["Deep work in a world of notifications", "Managing stress and avoiding burnout", "Habits that keep you learning for life"] },
];

/* v1.12: every kind of learner gets a studio, with lessons written for where they are. */
export const CAMPUS_TOPICS = [
  { id: "ai-study", name: "AI for your studies", icon: "sparkle", lessons: ["Studying smarter with AI, honestly", "Research with AI: finding, checking and citing", "Writing your own work with AI as a coach"] },
  { id: "employability", name: "Getting hired", icon: "briefcase", lessons: ["Your first CV and LinkedIn that stand out", "Acing SIWES, internships and graduate interviews", "Building a portfolio while you're still in school"] },
  { id: "digital", name: "Digital skills for any course", icon: "chart", lessons: ["Spreadsheets every student should know", "Presenting with impact", "No-code and coding: where to start"] },
  { id: "money", name: "Money and side hustles", icon: "trend", lessons: ["Budgeting on a student allowance", "Earning online from your skills, safely", "Spotting scams and get-rich-quick traps"] },
  { id: "wellbeing", name: "Focus and wellbeing", icon: "heart", lessons: ["Deep work in a world of notifications", "Beating exam stress", "Habits that keep you learning for life"] },
];
export const SCHOOL_TOPICS = [
  { id: "ai-you", name: "AI and you", icon: "sparkle", lessons: ["What AI is and how it works", "Using AI to learn, not to cheat", "Spotting fakes: deepfakes and false news"] },
  { id: "future-careers", name: "Future careers", icon: "compass", lessons: ["Careers that are growing in Nigeria", "Choosing your subjects and course wisely", "Skills every employer will want"] },
  { id: "digital-life", name: "Digital life", icon: "shield", lessons: ["Staying safe online", "Your digital footprint", "First steps in coding"] },
  { id: "money-smart", name: "Money smart", icon: "trend", lessons: ["Needs, wants and saving", "How money grows", "Avoiding scams"] },
  { id: "study-well", name: "Study and wellbeing", icon: "heart", lessons: ["Study habits that really work", "Beating exam stress", "Sleep, screens and focus"] },
];

/**
 * Who the studio is for: "work" (professionals, and working-and-studying), "campus" (universities, polytechnics,
 * colleges) or "school" (secondary). Administrators see the professional studio.
 */
export function persona(user) {
  const p = readProfile(user);
  const t = learnerType(p);
  if (t === "secondary") {
    const senior = /^SS|Finished/.test(p.schoolClass || "");
    return { group: "school", label: `a Nigerian secondary school student${p.schoolClass ? ` in ${p.schoolClass}` : ""}${p.dreamCourse ? ` who hopes to study ${text(p.dreamCourse, 80)}` : ""}`, role: text(p.dreamCourse, 80), field: "Nigerian secondary school students", key: senior ? "school-senior" : "school-junior", topics: SCHOOL_TOPICS };
  }
  if (t === "university" || t === "tertiary") {
    const course = text(p.programme, 80);
    return { group: "campus", label: `a Nigerian ${t === "university" ? "university" : "polytechnic or college"} student${course ? ` of ${course}` : ""}${p.level ? ` (${text(p.level, 30)})` : ""}`, role: course ? `${course} graduate` : "graduate", field: course || "students", key: `campus-${slug(course).slice(0, 40) || "general"}`, topics: CAMPUS_TOPICS };
  }
  const job = text(p.jobTitle, 80);
  const path = pathwayForProfile(p);
  const preferences = [
    Array.isArray(p.strengths) && p.strengths.length ? `Strengths: ${p.strengths.map((x) => text(x, 60)).filter(Boolean).join(", ")}` : "",
    Array.isArray(p.weaknesses) && p.weaknesses.length ? `Support needed: ${p.weaknesses.map((x) => text(x, 60)).filter(Boolean).join(", ")}` : "",
    Array.isArray(p.styles) && p.styles.length ? `Preferred learning style: ${p.styles.map((x) => text(x, 60)).filter(Boolean).join(", ")}` : "",
    p.studyHours ? `Available study time: ${Math.round(Number(p.studyHours))} hours per week` : "",
  ].filter(Boolean);
  const pathDetails = path ? [path.track, path.focus, path.selectedGoal].filter(Boolean) : [];
  const label = `a ${job || "working professional"} in Nigeria${p.industry ? ` (${text(p.industry, 60)})` : ""}${pathDetails.length ? ` working towards ${pathDetails.join(" · ")}` : ""}${preferences.length ? `. ${preferences.join(". ")}` : ""}`;
  const signature = [
    p.track, p.certification, p.awardingBody, p.stage, p.skillFocus, p.targetRole,
    p.programme, p.award, p.institution, p.goal, p.examDate, p.studyHours,
    ...(Array.isArray(p.strengths) ? p.strengths : []),
    ...(Array.isArray(p.weaknesses) ? p.weaknesses : []),
    ...(Array.isArray(p.styles) ? p.styles : []),
  ].map((x) => text(String(x ?? ""), 120)).filter(Boolean).join("|");
  const pathKey = path ? createHash("sha256").update(signature).digest("hex").slice(0, 12) : "general";
  const topics = path?.lessons?.length
    ? path.lessons.map((topic) => ({ ...topic, id: `path-${pathKey}` }))
    : FUTURE_TOPICS;
  return {
    group: "work", label, role: job,
    field: path ? `${text(p.industry, 60) || job || "professional work"} · ${path.focus || path.track}` : text(p.industry, 60) || job || "general professional work",
    key: `${jobKey(p.jobTitle) || "general"}-${pathKey}`,
    topics,
  };
}

/*
 * The toolkit: personal help (a CV review, a LinkedIn profile, interview practice, a negotiation script, and from
 * v1.12 a cover letter, the prompt lab, career paths, a workplace challenge, a project helper and an essay coach).
 * These are about one person, so they're never shared; each counts towards the daily limit of new pieces.
 * `for` says which studios show the tool; `needs` what the learner must give ("text", "none", or "qa" for the
 * two-step tools where the second step scores an answer).
 */
export const TOOLS = {
  /* v1.13 for professionals: the work desk. Tools for the daily work itself, not only the next job. */
  pitch: {
    name: "Presentation and pitch coach", max: 8000, for: ["work", "campus"], needs: "text",
    ask: (b, who) => `Coach ${who} on this ${b.role || "presentation or pitch"}, as a top presentation coach and a demanding audience would. It may be a script, an outline or a transcript of them speaking (speech-to-text slips are not their fault; judge the ideas and the flow).\n<talk>\n${b.text}\n</talk>\n${b.question ? `How they delivered it, measured while they spoke: ${b.question}\nComment on the pace (130–160 words a minute is comfortable) and filler words.\n` : ""}`,
    schema: `{"pitchScore": 7, "verdict": "two sentences", "structure": 7, "clarity": 7, "persuasion": 6, "strengths": ["what works"], "improve": [{"issue": "a specific problem", "fix": "exactly what to do"}], "delivery": "one or two sentences on pace, fillers and confidence, or an empty string when there are no measurements", "opening": "a stronger opening line that grabs attention", "closing": "a stronger closing line with a clear ask", "strongerVersion": "Markdown: the whole talk rewritten tighter and more persuasive, in their voice, same length or shorter", "likelyQuestions": [{"q": "a question the audience will probably ask", "answer": "a short, confident answer"}]}
All scores are 0–10. 3–5 improve, 3–5 likelyQuestions.`,
    clean: (r) => ({ score: clamp(r.pitchScore, 0, 10), verdict: text(r.verdict, 400), marks: { Structure: clamp(r.structure, 0, 10), Clarity: clamp(r.clarity, 0, 10), Persuasion: clamp(r.persuasion, 0, 10) }, strengths: list(r.strengths, 5, str(240)), improve: list(r.improve, 5, (x) => (text(x?.issue, 200) ? { issue: text(x.issue, 200), fix: text(x.fix, 400) } : null)), delivery: text(r.delivery, 400), opening: text(r.opening, 400), closing: text(r.closing, 400), better: text(r.strongerVersion, 6000), questions: list(r.likelyQuestions, 5, (x) => (text(x?.q, 300) ? { q: text(x.q, 300), answer: text(x.answer, 600) } : null)) }),
  },
  writing: {
    name: "Workplace writing coach", max: 8000, for: ["work", "campus"], needs: "text",
    ask: (b, who) => `Edit this piece of work writing by ${who}${b.role ? `. It is for: ${b.role}` : ""}. Edit like a senior communications professional in a Nigerian organisation: clear, polite, confident and brief, never stiff. Keep the facts and names exactly as given; don't invent any.\n<draft>\n${b.text}\n</draft>`,
    schema: `{"writingScore": 6, "kind": "what it is, e.g. email to a client, memo, report section", "tone": "how it comes across to the reader, in one sentence", "fixes": [{"issue": "a specific problem", "fix": "what to change"}], "polished": "the full improved version, ready to send", "shorter": "a version half as long that keeps everything important", "subjectLine": "a clear subject line, or an empty string if it isn't an email", "riskyPhrases": [{"phrase": "words from the draft that could land badly", "why": "how the reader might take it", "instead": "a better way to say it"}]}
writingScore is 0–10. 2–5 fixes, 0–4 riskyPhrases.`,
    clean: (r) => ({ score: clamp(r.writingScore, 0, 10), what: text(r.kind, 120), tone: text(r.tone, 300), fixes: list(r.fixes, 5, (x) => (text(x?.issue, 200) ? { issue: text(x.issue, 200), fix: text(x.fix, 400) } : null)), polished: text(r.polished, 8000), shorter: text(r.shorter, 4000), subject: text(r.subjectLine, 160), risky: list(r.riskyPhrases, 4, (x) => (text(x?.phrase, 200) ? { phrase: text(x.phrase, 200), why: text(x.why, 300), instead: text(x.instead, 300) } : null)) }),
  },
  decoder: {
    name: "Document decoder", max: 20000, for: ["work"], needs: "text",
    ask: (b, who) => `Decode this document for ${who}${b.role ? ` (their role: ${b.role})` : ""}. It may be a circular, policy, regulation, contract, tender, report or letter. Explain it the way a sharp, trusted senior colleague would over coffee: what it really says and what they must do. Quote dates, amounts and section numbers exactly; never invent any. If something is unclear or missing, say so.\n<document>\n${b.text}\n</document>`,
    schema: `{"docType": "what kind of document it is, and from whom if stated", "gist": "one sentence: the point of it", "brief": "Markdown: a one-minute brief of the key points, 4–7 bullets", "forYou": "2–3 sentences: what it means for someone in their role", "actions": [{"what": "something they or their team must do", "by": "the deadline exactly as stated, or an empty string"}], "risks": ["penalties, liabilities, traps or unusual terms to watch"], "questions": ["questions worth asking before acting or signing"], "teamEmail": "a short email to their team or manager summarising it and the actions"}
0–8 actions, 0–5 risks, 2–5 questions.`,
    clean: (r) => ({ docType: text(r.docType, 200), gist: text(r.gist, 400), brief: text(r.brief, 3000), forYou: text(r.forYou, 800), actions: list(r.actions, 8, (x) => (text(x?.what, 300) ? { what: text(x.what, 300), by: text(x.by, 80) } : null)), risks: list(r.risks, 5, str(300)), questions: list(r.questions, 5, str(300)), email: text(r.teamEmail, 3000) }),
  },
  minutes: {
    name: "Meeting minutes", max: 15000, for: ["work"], needs: "text",
    ask: (b, who) => `Turn these rough meeting notes or this transcript into clean minutes for ${who}${b.role ? `. The meeting: ${b.role}` : ""}. Use only what's in the notes: don't invent decisions, owners or dates. Where an action has no owner or date, leave it empty so they can fill it in.\n<notes>\n${b.text}\n</notes>`,
    schema: `{"title": "a short title for the meeting", "summary": "3–4 sentences on what was discussed", "decisions": ["each decision made"], "actions": [{"task": "what must be done", "owner": "who, as named in the notes, or an empty string", "due": "when, as stated, or an empty string"}], "openIssues": ["questions or matters left unresolved"], "followUpEmail": "a short follow-up email to attendees with the decisions and actions, ready to send"}`,
    clean: (r) => ({ title: text(r.title, 160), summary: text(r.summary, 1200), decisions: list(r.decisions, 10, str(300)), actions: list(r.actions, 15, (x) => (text(x?.task, 300) ? { task: text(x.task, 300), owner: text(x.owner, 80), due: text(x.due, 80) } : null)), open: list(r.openIssues, 8, str(300)), email: text(r.followUpEmail, 4000) }),
  },
  cv: {
    name: "CV review", max: 20000, for: ["work", "campus"], needs: "text",
    ask: (b, who) => `Review this CV${b.role ? ` for a ${b.role} role` : ""} as a senior Nigerian recruiter would. The person is ${who}. Be specific and kind.\n<cv>\n${b.text}\n</cv>`,
    schema: `{"cvScore": 70, "verdict": "two sentences", "strengths": ["what works"], "fixes": [{"issue": "a specific problem", "fix": "exactly what to change"}], "summary": "a rewritten 3–4 line professional summary for the top of the CV", "bullets": [{"before": "a weak line from the CV", "after": "the same line rewritten with action and result"}], "keywords": ["skills and keywords recruiters and ATS software look for in this role"], "atsTips": ["formatting changes so applicant-tracking software reads it well"]}
3–6 fixes, 3–6 bullets, 6–12 keywords, 2–4 atsTips. cvScore is 0–100.`,
    clean: (r) => ({ score: clamp(r.cvScore, 0, 100), verdict: text(r.verdict, 400), strengths: list(r.strengths, 6, str(200)), fixes: list(r.fixes, 6, (x) => (text(x?.issue, 200) ? { issue: text(x.issue, 200), fix: text(x.fix, 400) } : null)), summary: text(r.summary, 900), bullets: list(r.bullets, 6, (x) => (text(x?.after, 300) ? { before: text(x.before, 300), after: text(x.after, 300) } : null)), keywords: list(r.keywords, 12, str(40)), atsTips: list(r.atsTips, 4, str(240)) }),
  },
  coverLetter: {
    name: "Cover letter writer", max: 6000, for: ["work", "campus"], needs: "text",
    ask: (b, who) => `Write a tailored cover letter for ${who} applying for ${b.role ? `a ${b.role} role` : "this role"} in Nigeria.\nThe job advert and their background, in their words:\n${b.text}`,
    schema: `{"coverLetter": "the letter, 250–380 words, warm and specific, with [Company] and [Hiring Manager] placeholders only where the details weren't given", "subjectLine": "an email subject line for sending it", "highlights": ["the 3 points from their background the letter leans on"], "followUp": "a short, polite follow-up message to send a week later"}`,
    clean: (r) => ({ letter: text(r.coverLetter, 4000), subject: text(r.subjectLine, 160), highlights: list(r.highlights, 4, str(240)), followUp: text(r.followUp, 800) }),
  },
  linkedin: {
    name: "LinkedIn profile", max: 3000, for: ["work", "campus"], needs: "text",
    ask: (b, who) => `Write a strong LinkedIn profile for ${who}${b.role ? `, aiming at ${b.role} roles` : ""}.\nTheir experience, achievements and goals in their words:\n${b.text}`,
    schema: `{"headlines": ["3 headline options, under 200 characters each"], "about": "an About section of 150–250 words in the first person, warm and specific", "skills": ["10 skills to list"], "posts": ["3 post ideas that would show their expertise"]}`,
    clean: (r) => ({ headlines: list(r.headlines, 3, str(220)), about: text(r.about, 2600), skills: list(r.skills, 12, str(50)), posts: list(r.posts, 3, str(300)) }),
  },
  interview: {
    name: "Interview coach", max: 4000, for: ["work", "campus", "school"], needs: "qa",
    ask: (b, who) => (b.answer
      ? `Interview practice for ${who}${b.role ? ` (${b.role})` : ""}.\nQuestion: ${b.question}\nThe candidate's answer:\n${b.answer}\nScore it like a tough but fair interviewer and show a better answer (use STAR where it fits).`
      : `List the interview questions most likely to be asked of ${who}${b.role ? ` going for: ${b.role}` : ""}${b.text ? ` (context: ${b.text})` : ""}. For a secondary school student, think of scholarship, admission and leadership interviews; otherwise mix competency, technical and behavioural questions.`),
    schema: (b) => (b.answer
      ? `{"answerScore": 6, "good": ["what worked"], "improve": ["what to change"], "betterAnswer": "a stronger answer in their voice, 120–200 words"}
answerScore is 0–10.`
      : `{"interviewQuestions": [{"q": "the question", "why": "what the interviewer is really testing", "tip": "how to answer it well"}]}
Exactly 8 questions.`),
    clean: (r) => (r.interviewQuestions
      ? { questions: list(r.interviewQuestions, 8, (x) => (text(x?.q, 300) ? { q: text(x.q, 300), why: text(x.why, 300), tip: text(x.tip, 300) } : null)) }
      : { score: clamp(r.answerScore, 0, 10), good: list(r.good, 5, str(300)), improve: list(r.improve, 5, str(300)), betterAnswer: text(r.betterAnswer, 2000) }),
  },
  scenario: {
    name: "Workplace challenge", max: 4000, for: ["work"], needs: "qa",
    ask: (b, who) => (b.answer
      ? `A workplace challenge for ${who}.\nThe challenge:\n${b.question}\nHow they would handle it:\n${b.answer}\nCoach them like a respected senior colleague: what was strong, what was risky, and the approach an excellent professional would take, including how AI tools could help.`
      : `Create one realistic, specific workplace challenge for ${who}${b.text ? ` (focus: ${b.text})` : ""}: the kind of situation that tests judgement, people skills and good use of AI and data. Set it in a Nigerian workplace.`),
    schema: (b) => (b.answer
      ? `{"handlingScore": 7, "strong": ["what they did well"], "risks": ["what could go wrong with their approach"], "expertApproach": "Markdown: how an excellent professional would handle it, step by step", "lesson": "one sentence to remember"}
handlingScore is 0–10.`
      : `{"challengeTitle": "4–8 words", "situation": "the situation in 90–150 words, with names, numbers and a deadline", "yourTask": "one sentence: what they must decide or do", "hints": ["2 things worth thinking about, without giving the answer away"]}`),
    clean: (r) => (r.challengeTitle || r.situation
      ? { challenge: { title: text(r.challengeTitle, 100), situation: text(r.situation, 1500), task: text(r.yourTask, 300), hints: list(r.hints, 3, str(240)) } }
      : { score: clamp(r.handlingScore, 0, 10), strong: list(r.strong, 5, str(300)), risks: list(r.risks, 5, str(300)), expert: text(r.expertApproach, 3000), lesson: text(r.lesson, 300) }),
  },
  negotiate: {
    name: "Salary and raise coach", max: 3000, for: ["work"], needs: "text",
    ask: (b, who) => `Help ${who}${b.role ? ` (${b.role})` : ""} negotiate pay.\nTheir situation in their words:\n${b.text}`,
    schema: `{"negotiationScript": "Markdown: what to say, step by step, including the opening line and how to answer a first 'no'", "points": ["their strongest arguments"], "range": "a sensible ask and the lowest to accept, with the reasoning; say if you can't judge the market", "avoid": ["mistakes to avoid"], "beyondPay": ["other things worth asking for, such as training, certification fees, remote days"]}`,
    clean: (r) => ({ script: text(r.negotiationScript, 4000), points: list(r.points, 6, str(300)), range: text(r.range, 600), avoid: list(r.avoid, 5, str(300)), beyondPay: list(r.beyondPay, 6, str(200)) }),
  },
  promptLab: {
    name: "Prompt lab", max: 3000, for: ["work", "campus", "school"], needs: "text",
    ask: (b, who) => `Prompt-writing practice for ${who}. They wrote this prompt for an AI chat tool:\n<prompt>\n${b.text}\n</prompt>\n${b.question ? `What they want it to do: ${b.question}\n` : ""}Teach them to write better prompts: score it, explain what's missing (role, context, task, format, examples, limits), and write a much better version they can copy. For a school student, also make sure the improved prompt helps them learn rather than doing their homework for them.`,
    schema: `{"promptScore": 5, "verdict": "one or two sentences", "missing": ["what the prompt lacks"], "betterPrompt": "the improved prompt, ready to paste", "why": ["why each change helps"], "safetyTip": "one tip on privacy, accuracy or honest use"}
promptScore is 0–10.`,
    clean: (r) => ({ score: clamp(r.promptScore, 0, 10), verdict: text(r.verdict, 400), missing: list(r.missing, 6, str(240)), better: text(r.betterPrompt, 3000), why: list(r.why, 6, str(300)), safety: text(r.safetyTip, 300) }),
  },
  careerPaths: {
    name: "Career paths", max: 2000, for: ["work", "campus", "school"], needs: "none",
    ask: (b, who, p) => `Map out career paths for ${who}.\n${p.subjects?.length ? `Subjects: ${p.subjects.join(", ")}.\n` : ""}${p.qualification ? `Highest qualification: ${p.qualification}${p.discipline ? ` in ${p.discipline}` : ""}.\n` : ""}${p.experience ? `Experience: ${p.experience}.\n` : ""}${b.text ? `What they enjoy or want, in their words: ${b.text}\n` : ""}Give 3 realistic paths for the next 3–5 years in Nigeria and abroad (for a school student: courses to study and the careers they lead to), shaped by AI and new technology.`,
    schema: `{"intro": "2 sentences", "paths": [{"title": "the path", "fit": "why it suits them", "steps": ["3–5 concrete steps in order"], "skills": ["skills to build"], "credentials": ["courses, certifications or JAMB subject combinations that help"], "outlook": "how AI is changing this path", "earnings": "an honest, rough earnings range in Naira, or say it varies too much to judge"}], "firstStep": "the single best thing to do this week"}
Exactly 3 paths.`,
    clean: (r) => ({ intro: text(r.intro, 500), paths: list(r.paths, 3, (x) => (text(x?.title, 100) ? { title: text(x.title, 100), fit: text(x.fit, 400), steps: list(x.steps, 5, str(240)), skills: list(x.skills, 6, str(60)), credentials: list(x.credentials, 5, str(120)), outlook: text(x.outlook, 400), earnings: text(x.earnings, 200) } : null)), firstStep: text(r.firstStep, 300) }),
  },
  project: {
    name: "Project and thesis helper", max: 4000, for: ["campus"], needs: "text",
    ask: (b, who) => `Help ${who} with their final-year project, seminar paper or thesis. Their idea, topic or problem, in their words:\n${b.text}\nGuide them; never write the project for them.`,
    schema: `{"topics": [{"title": "a researchable topic title", "why": "why it's a good, current choice"}], "outline": ["chapter-by-chapter outline for the strongest topic (Chapter 1 to 5)"], "methods": "Markdown: a suitable research method, data to collect and how to analyse it", "sources": ["kinds of sources and databases to search, with search terms"], "pitfalls": ["common mistakes to avoid"], "aiUse": "how to use AI honestly in research and what their school will expect"}
3 topics.`,
    clean: (r) => ({ topics: list(r.topics, 3, (x) => (text(x?.title, 200) ? { title: text(x.title, 200), why: text(x.why, 300) } : null)), outline: list(r.outline, 7, str(300)), methods: text(r.methods, 2500), sources: list(r.sources, 6, str(240)), pitfalls: list(r.pitfalls, 5, str(240)), aiUse: text(r.aiUse, 600) }),
  },
  essay: {
    name: "Essay and personal statement coach", max: 8000, for: ["school", "campus"], needs: "text",
    ask: (b, who) => `Coach ${who} on this ${b.role || "scholarship essay or personal statement"}. Don't rewrite it all: show them how to make it theirs and stronger.\n<essay>\n${b.text}\n</essay>`,
    schema: `{"essayScore": 6, "verdict": "two sentences", "strengths": ["what works"], "improve": [{"issue": "a specific problem", "fix": "how to fix it"}], "betterOpening": "a stronger first paragraph in their voice", "checklist": ["things to check before submitting"]}
essayScore is 0–10.`,
    clean: (r) => ({ score: clamp(r.essayScore, 0, 10), verdict: text(r.verdict, 400), strengths: list(r.strengths, 5, str(240)), improve: list(r.improve, 6, (x) => (text(x?.issue, 200) ? { issue: text(x.issue, 200), fix: text(x.fix, 400) } : null)), opening: text(r.betterOpening, 1500), checklist: list(r.checklist, 6, str(200)) }),
  },
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
const str = (max) => (x) => text(String(x ?? ""), max) || null;
const NEED_TEXT = { cv: "Paste your CV first, or upload it as a PDF or Word file.", essay: "Paste your essay first.", promptLab: "Write the prompt you'd give the AI first.", pitch: "Speak, paste or type your talk first: a few sentences at least.", writing: "Paste what you've written first.", decoder: "Paste the document first, or upload it as a PDF or Word file.", minutes: "Paste or dictate your meeting notes first." };

export async function runTool(user, kind, input = {}, { assertBudget } = {}) {
  const tool = TOOLS[kind];
  const who = persona(user);
  if (!tool || (user.role !== "admin" && !tool.for.includes(who.group))) throw Object.assign(new Error("No such tool."), { status: 404 });
  const p = readProfile(user);
  const b = { role: text(input.role, 80) || who.role, text: text(input.text, tool.max), question: text(input.question, 1500), answer: text(input.answer, 3000) };
  if (tool.needs === "qa" ? b.answer && !b.question : tool.needs === "text" && b.text.length < 30) throw Object.assign(new Error(tool.needs === "qa" ? (kind === "scenario" ? "Start a new challenge first." : "Choose the question you're answering.") : NEED_TEXT[kind] || "Tell me a little more first: a few sentences at least."), { status: 400 });
  assertBudget?.();
  spend(user);
  const schema = typeof tool.schema === "function" ? tool.schema(b) : tool.schema;
  const { data: raw } = await completeJsonFull({
    system: COACH, purpose: "future", task: `tool-${kind}`, userId: user.id, maxTokens: 5000,
    messages: [{ role: "user", parts: [{ text: `${tool.ask(b, who.label, p)}\n\nReturn ONLY a JSON object with exactly these keys:\n${schema}` }] }],
  });
  return { kind, name: tool.name, ...tool.clean(raw || {}) };
}
export const toolList = (user) => { const g = persona(user).group; return Object.entries(TOOLS).filter(([, t]) => user?.role === "admin" || t.for.includes(g)).map(([id, t]) => ({ id, name: t.name, max: t.max })); };
/** v1.12: every learner with a profile has a studio (called My Path in the app since v1.17). */
export const futureEligible = (user) => user.role === "admin" || !!learnerType(readProfile(user));

const text = (v, max) => (typeof v === "string" ? v.trim().replace(/[ \t]+/g, " ").slice(0, max) : "");
const list = (v, n, fn) => (Array.isArray(v) ? v : []).map(fn).filter(Boolean).slice(0, n);
const JOB_NOISE = /\b(senior|junior|snr|jnr|sr|jr|lead|principal|chief|head of|assistant|asst|deputy|trainee|intern|graduate|i{1,3}|iv|1|2|3)\b/gi;
/** "Senior Accountant II" and "accountant" share a plan. */
export const jobKey = (job) => slug(String(job || "").replace(JOB_NOISE, " ")) || "";
export const industryKey = (ind) => slug(ind).slice(0, 50) || "general";
export function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  return `${y}-W${String(Math.ceil(((t - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7)).padStart(2, "0")}`;
}

const cached = (key) => {
  const r = db.get("SELECT data FROM future_cache WHERE key=?", key);
  if (!r) return null;
  db.run("UPDATE future_cache SET hits=hits+1 WHERE key=?", key);
  return parse(r.data, null);
};
const store = (key, kind, data) => db.run("INSERT OR REPLACE INTO future_cache (key, kind, data, hits, created_at) VALUES (?,?,?,0,?)", key, kind, json(data), now());

/** At most this many new (not yet shared) pieces a day per learner, so one person can't run up the AI bill. */
const DAILY_NEW = 8;
const readFuture = (user) => parse(db.get("SELECT future FROM users WHERE id=?", user.id)?.future, {}) || {};
export function spend(user) {
  if (unlimited(user)) return;
  const f = readFuture(user);
  const today = now().slice(0, 10);
  const n = f.day === today ? f.made || 0 : 0;
  if (n >= DAILY_NEW) throw Object.assign(new Error("That's enough new material for today. What's already written stays open; come back tomorrow for more."), { status: 429 });
  db.run("UPDATE users SET future=? WHERE id=?", json({ ...f, day: today, made: n + 1 }), user.id);
}

const careerJobsCache = new Map();
const CAREER_JOBS_CACHE_MS = 90 * 60 * 1000;
const CAREER_JOBS_PARTIAL_CACHE_MS = 20 * 60 * 1000;
const CAREER_JOBS_EMPTY_CACHE_MS = 5 * 60 * 1000;
const JOB_CATEGORIES = new Set(["jobs", "internships", "freelance"]);
const JOB_REGIONS = new Set(["nigeria", "international"]);

function safeJobUrl(value) {
  try {
    const u = new URL(String(value || ""));
    if (u.protocol !== "https:" || !u.hostname || u.username || u.password) return "";
    u.hash = "";
    return u.href;
  } catch { return ""; }
}

function canonicalJobUrl(value) {
  const safe = safeJobUrl(value);
  if (!safe) return "";
  const u = new URL(safe);
  u.pathname = u.pathname.replace(/\/$/, "") || "/";
  for (const key of [...u.searchParams.keys()]) if (/^(utm_|ref$|source$|trk$|tracking$|campaign$)/i.test(key)) u.searchParams.delete(key);
  u.searchParams.sort();
  return u.href;
}

/*
 * v1.42.2 verifying adverts. Until now a job was kept only when its link exactly matched one of the search's source
 * links. Gemini's sources are Google redirect links (vertexaisearch.cloud.google.com/grounding-api-redirect/…), never
 * the advert itself, so every Gemini search ended with no results. Now: redirect links are followed to the real page;
 * a job is kept when its link is a source, or is on a site the search actually read, or opens as a live page.
 */
const REDIRECT_HOST = /(^|\.)vertexaisearch\.cloud\.google\.com$/i;
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
const DOMAIN_TITLE = /^(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i;
export const jobNet = {
  /** Where a redirect link leads (one hop), or "". */
  async follow(url) {
    try {
      const r = await fetch(url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(5000), headers: { "user-agent": "Mozilla/5.0 (compatible; SimrahJobs/1.0)" } });
      const to = r.headers.get("location");
      r.body?.cancel?.().catch?.(() => {});
      return to ? new URL(to, url).href : "";
    } catch { return ""; }
  },
  /** Does the advert page open? (Some sites refuse robots: 401/403/429 count as "there".) */
  async live(url) {
    try {
      const r = await fetch(url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(7000), headers: { "user-agent": "Mozilla/5.0 (compatible; SimrahJobs/1.0)", accept: "text/html,*/*" } });
      r.body?.cancel?.().catch?.(() => {});
      return r.ok || [401, 403, 429].includes(r.status);
    } catch { return false; }
  },
};
async function mapLimit(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

async function groundedSources(sources = []) {
  const list = (Array.isArray(sources) ? sources : []).map((s) => {
    const url = safeJobUrl(s?.url);
    return url ? { url, title: text(s?.title, 180) || hostOf(url) } : null;
  }).filter(Boolean);
  return mapLimit(list, 10, async (s) => {
    if (!REDIRECT_HOST.test(hostOf(s.url))) return s;
    const real = safeJobUrl(await jobNet.follow(s.url));
    // Gemini titles its sources with the site's domain, e.g. "jobberman.com".
    const domain = DOMAIN_TITLE.exec(s.title)?.[1]?.toLowerCase() || "";
    return { url: real || s.url, title: s.title, host: hostOf(real) || domain };
  });
}

async function cleanCareerJobs(raw, sources, { category, region }) {
  const grounded = (await groundedSources(sources)).map((s) => ({ ...s, host: s.host || hostOf(s.url) }));
  const exact = new Map(grounded.map((s) => [canonicalJobUrl(s.url), s]));
  const hosts = new Map(grounded.filter((s) => s.host && !REDIRECT_HOST.test(s.host)).map((s) => [s.host, s]));
  const candidates = [];
  const seen = new Set();
  for (const x of Array.isArray(raw?.jobs) ? raw.jobs : []) {
    if (!x || typeof x !== "object") continue;
    const url = safeJobUrl(x?.url);
    const title = text(x?.title, 120), company = text(x?.company, 100);
    if (!url || !title || !company) continue;
    const pay = text(x.pay, 120) || "Not stated in the advert";
    if (category === "freelance" && (!/(paid|rate|fee|commission|₦|\$|USD|NGN|naira|hour|project|budget|fixed)/i.test(pay) || /unpaid|no pay|volunteer|pay-to-apply/i.test(pay))) continue;
    const deadline = text(x.deadline, 60);
    const deadlineTime = deadline ? Date.parse(deadline) : NaN;
    if (Number.isFinite(deadlineTime) && deadlineTime < Date.parse(new Date().toISOString().slice(0, 10))) continue;
    const key = `${title.toLowerCase()}|${company.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push({ x, url, title, company, pay, deadline });
    if (candidates.length >= 40) break;
  }
  const checked = await mapLimit(candidates, 8, async (c) => {
    let url = c.url;
    if (REDIRECT_HOST.test(hostOf(url))) url = safeJobUrl(await jobNet.follow(url));
    if (!url) return null;
    const source = exact.get(canonicalJobUrl(url)) || hosts.get(hostOf(url));
    if (source) return { ...c, url, source };
    return (await jobNet.live(url)) ? { ...c, url, source: { title: hostOf(url), url } } : null;
  });
  const jobs = [];
  for (const c of checked) {
    if (!c) continue;
    const { x } = c;
    jobs.push({
      title: c.title, company: c.company, location: text(x.location, 100) || (region === "nigeria" ? "Nigeria" : "International"),
      type: text(x.type, 60) || (category === "internships" ? "Internship" : category === "freelance" ? "Freelance" : "Job"),
      pay: c.pay, posted: text(x.posted, 60), deadline: c.deadline, summary: text(x.summary, 420),
      requirements: list(x.requirements, 5, str(180)), match: text(x.match, 300), url: c.url, source: c.source.title, sourceUrl: c.source.url,
    });
    if (jobs.length >= 30) break;
  }
  return { jobs, sources: grounded.map(({ url, title }) => ({ url, title })) };
}

/** Ready-made searches on the big job sites, so a learner always has somewhere to look. */
export function jobBoards({ category, region, search, location }) {
  const q = encodeURIComponent((search || "").trim() + (category === "internships" ? " intern" : ""));
  const loc = encodeURIComponent(location || (region === "nigeria" ? "Nigeria" : ""));
  if (category === "freelance") return [
    { name: "Upwork", url: `https://www.upwork.com/nx/search/jobs/?q=${q}` },
    { name: "Freelancer", url: `https://www.freelancer.com/jobs/?keyword=${q}` },
    { name: "LinkedIn (contract)", url: `https://www.linkedin.com/jobs/search/?keywords=${q}&f_JT=C${loc ? `&location=${loc}` : ""}` },
  ];
  if (region === "international") return [
    { name: "LinkedIn (remote)", url: `https://www.linkedin.com/jobs/search/?keywords=${q}&f_WT=2${category === "internships" ? "&f_E=1" : ""}` },
    { name: "We Work Remotely", url: `https://weworkremotely.com/remote-jobs/search?term=${q}` },
    { name: "Remote OK", url: `https://remoteok.com/?q=${q}` },
  ];
  return [
    { name: "Jobberman", url: `https://www.jobberman.com/jobs?q=${q}` },
    { name: "MyJobMag", url: `https://www.myjobmag.com/search/jobs?q=${q}${location ? `&location=${loc}` : ""}` },
    { name: "LinkedIn", url: `https://www.linkedin.com/jobs/search/?keywords=${q}&location=${loc}${category === "internships" ? "&f_E=1" : ""}` },
    { name: "Indeed Nigeria", url: `https://ng.indeed.com/jobs?q=${q}${location ? `&l=${loc}` : ""}` },
  ];
}

function jobQuery(profile, category, region, location, search, widened = false) {
  const student = ["university", "tertiary"].includes(profile.role) || ((profile.role === "both" || isPostgrad(profile)) && !!profile.programme);
  const campus = ["university", "tertiary"].includes(profile.role) || (category === "internships" && student);
  const finalYear = /(?:final\s+year|(?:400|500|600)\s*level|hnd\s*2|nce\s*3)/i.test(profile.level || "");
  const audience = campus
    ? `University/tertiary student${finalYear ? " in their final year" : ""}${profile.level ? ` at ${text(profile.level, 40)}` : ""}${profile.programme ? ` studying ${text(profile.programme, 80)}` : ""}${profile.discipline ? ` (${text(profile.discipline, 80)})` : ""}`
    : `working professional${profile.jobTitle ? ` in ${text(profile.jobTitle, 80)}` : ""}${profile.industry ? ` (${text(profile.industry, 60)})` : ""}${profile.experience ? ` with ${text(profile.experience, 30)} experience` : ""}`;
  const regionText = region === "nigeria"
    ? `located in Nigeria, or remote with explicit eligibility for someone based in Nigeria${location ? `; prioritise ${location}` : ""}`
    : `international or remote opportunities that explicitly accept applicants based in Nigeria${location ? `; prioritise ${location}` : ""}`;
  const kind = category === "internships"
    ? `internships and industrial placements${student ? " for a university or tertiary student" : " relevant to this learner's field"}; prioritise paid or stipend roles, and label compensation honestly`
    : category === "freelance"
      ? "paid freelance contracts and project gigs only; exclude unpaid work, speculative tests, upfront fees and pay-to-apply schemes"
      : campus
        ? "graduate trainee, entry-level and early-career jobs suitable for a final-year student or recent graduate; state any graduation requirement"
        : "professional full-time, part-time or fixed-term jobs and paid contracts matching the learner's experience";
  const widen = widened ? " Broaden to adjacent job titles and equivalent skills in the same field to reach 30 distinct results, while keeping region and eligibility strict." : "";
  return `Search the live web now for current job adverts for ${audience}. The learner's target role or search terms are: ${search || (profile.jobTitle || profile.programme || profile.discipline || "roles related to their background")}. Field of study/work: ${profile.discipline || profile.programme || profile.industry || "not stated"}. Highest qualification: ${profile.qualification || profile.award || "not stated"}. Experience: ${profile.experience || "not stated"}. Location requirement: ${regionText}. Opportunity type: ${kind}. Country context: Nigeria. Date today: ${new Date().toISOString().slice(0, 10)}.${widen}\n\nFind at least 30 distinct, currently open opportunities if the web search supports that many. Return up to 30. Search employer career pages and reputable job boards; do not repeat a job under different titles. Only include opportunities that appear active and are accessible to this learner. For international listings, exclude roles requiring a different country's work authorisation unless the advert explicitly offers sponsorship or says applicants in Nigeria can work remotely. Do not invent companies, pay, dates, requirements, advert links or eligibility. Each URL must be the exact HTTPS advert URL returned by web search, not a guessed or rewritten URL. For paid freelance listings, the advert must be paid. Mark pay as “Not stated in the advert” when missing; never infer a salary. For internships, mark paid/stipend, unpaid or not stated only when the advert supports that label. Summarise each advert in one sentence and give one short reason it fits this learner.\n\nReturn only JSON: {"jobs":[{"title":"role title","company":"employer","location":"city/country or remote","type":"full-time, contract, internship, freelance, etc.","pay":"amount and currency, or Not stated in the advert","posted":"date or blank","deadline":"date or blank","summary":"one short sentence","requirements":["up to 5 essential requirements"],"match":"why it fits this learner","url":"exact HTTPS advert URL"}]}. Include 30 results where available.`;
}

function careerSearchContext(user, input = {}) {
  const category = JOB_CATEGORIES.has(input.category) ? input.category : "jobs";
  const region = JOB_REGIONS.has(input.region) ? input.region : "nigeria";
  const location = text(input.location, 100), search = text(input.search, 100);
  const p = readProfile(user);
  const profile = {
    role: learnerType(p), jobTitle: text(p.jobTitle, 80), industry: text(p.industry, 60), experience: text(p.experience, 30),
    qualification: text(p.qualification, 60), award: text(p.award, 60), discipline: text(p.discipline, 80),
    programme: text(p.programme, 80), level: text(p.level, 40),
  };
  const key = createHash("sha256").update(JSON.stringify([user.id, category, region, location.toLowerCase(), (search || profile.jobTitle || profile.programme || profile.discipline).toLowerCase(), profile])).digest("hex");
  return { category, region, location, search, profile, key };
}

function cachedCareerJobs(user, key) {
  const previous = careerJobsCache.get(key);
  const ttl = (data) => (data?.jobs?.length >= 30 ? CAREER_JOBS_CACHE_MS : data?.jobs?.length ? CAREER_JOBS_PARTIAL_CACHE_MS : CAREER_JOBS_EMPTY_CACHE_MS);
  if (previous && Date.now() - previous.at < ttl(previous.data)) return { ...previous.data, cached: true };
  const saved = db.get("SELECT data, created_at FROM career_searches WHERE user_id=? AND cache_key=? AND status='done' ORDER BY created_at DESC LIMIT 1", user.id, key);
  const data = saved ? parse(saved.data, null) : null;
  const at = saved ? Date.parse(saved.created_at) : NaN;
  if (data && Number.isFinite(at) && Date.now() - at < ttl(data)) {
    careerJobsCache.set(key, { at, data });
    return { ...data, cached: true };
  }
  return null;
}

const noWebSearch = () => Object.assign(new Error("Live job matching needs a web-search AI engine. Ask your administrator to enable Gemini, Anthropic or Meta web search in the AI settings."), { status: 400 });

/** Search the live web for source-linked opportunities, using only the learner's role and study/work context. */
export async function findCareerJobs(user, input = {}, { assertBudget, charged = false } = {}) {
  if (!webSearchEnabled()) throw noWebSearch();
  const { category, region, location, search, profile, key } = careerSearchContext(user, input);
  const hit = cachedCareerJobs(user, key);
  if (hit) return hit;
  if (!charged) {
    assertBudget?.();
    spend(user);
  }
  // v1.42.3 web search with Meta's Muse Spark (thinking + searching) can take two minutes or more, so the normal and
  // the broader search run side by side instead of one after the other, each with room to finish.
  const call = async (widened) => {
    const { data, sources } = await completeJsonFull({
      system: `${COACH}\nYou are also a careful live job-search assistant. Accuracy and direct advert links matter more than filling the list. Use web search and do not invent results.`,
      purpose: "future", task: "jobs", userId: user.id, maxTokens: 12000, maxSources: 50, timeoutMs: 150_000, rateLimitRetries: 0, web: true,
      messages: [{ role: "user", parts: [{ text: jobQuery(profile, category, region, location, search, widened) }] }],
    }, 1);
    return { data, sources };
  };
  const [first, second] = await Promise.allSettled([call(false), (async () => { assertBudget?.(); return call(true); })()]);
  if (first.status === "rejected" && second.status === "rejected") throw first.reason;
  const ok = [first, second].filter((r) => r.status === "fulfilled").map((r) => r.value);
  const result = await cleanCareerJobs({ jobs: ok.flatMap((r) => (Array.isArray(r.data?.jobs) ? r.data.jobs : [])) }, ok.flatMap((r) => r.sources || []), { category, region });
  const data = {
    jobs: result.jobs, count: result.jobs.length, requested: 30, category, region, searchedAt: new Date().toISOString(), cached: false,
    boards: jobBoards({ category, region, location, search: search || profile.jobTitle || profile.programme || profile.discipline }),
    note: !result.jobs.length ? "No adverts could be checked this time. Search the job sites below, or try a broader role." : result.jobs.length < 30 ? `${result.jobs.length} current advert${result.jobs.length === 1 ? "" : "s"} found and checked. For more, try a broader role or the job sites below.` : "Showing 30 current adverts with links. Check each employer's page for the latest status before applying.",
  };
  careerJobsCache.set(key, { at: Date.now(), data });
  if (careerJobsCache.size > 100) careerJobsCache.delete(careerJobsCache.keys().next().value);
  return data;
}

/*
 * Start live search in the background so slow web search never holds the learner's POST request open.
 * v1.42.3: a search that is running writes a heartbeat every 10 seconds. If the app restarted (an update, cPanel
 * recycling it) the search is gone; before, the learner then waited five minutes for nothing, and every new tap joined
 * the same dead search. Now a search with no heartbeat is started again once, and new taps never join a dead one.
 */
const STALE_MS = 40_000;
const running = new Set();
function runCareerSearch(user, id, input, { assertBudget, restarts = 0 } = {}) {
  running.add(id);
  db.run("UPDATE career_searches SET data=?, updated_at=? WHERE id=? AND status='searching'", json({ input, restarts }), now(), id);
  const beat = setInterval(() => db.run("UPDATE career_searches SET updated_at=? WHERE id=? AND status='searching'", now(), id), 10_000);
  beat.unref?.();
  void (async () => {
    try {
      const data = await findCareerJobs(user, input, { assertBudget, charged: true });
      db.run("UPDATE career_searches SET status='done', data=?, error=NULL, updated_at=? WHERE id=?", json(data), now(), id);
    } catch (e) {
      console.error("[jobs]", e?.message || e);
      const error = e?.status ? String(e.message || "Search unavailable.").slice(0, 240)
        : /timeout|too long|timed out|abort/i.test(String(e?.message || "")) ? "The live search took too long this time. Please try again, or use the job sites below."
          : "Simrah couldn't retrieve verified adverts just now. Please try again in a moment.";
      const c = careerSearchContext(user, input);
      const boards = jobBoards({ ...c, search: c.search || c.profile.jobTitle || c.profile.programme || c.profile.discipline });
      db.run("UPDATE career_searches SET status='failed', error=?, data=?, updated_at=? WHERE id=?", error, json({ boards }), now(), id);
    } finally { clearInterval(beat); running.delete(id); }
  })();
}
const alive = (row) => running.has(row.id) || Date.now() - Date.parse(row.updated_at || row.created_at) < STALE_MS;

export function startCareerJobSearch(user, input = {}, { assertBudget, assertWeb } = {}) {
  if (!webSearchEnabled()) throw noWebSearch();
  const { key } = careerSearchContext(user, input);
  const cached = cachedCareerJobs(user, key);
  if (cached) return { state: "done", data: cached };

  const since = new Date(Date.now() - 5 * 60_000).toISOString();
  const active = db.get("SELECT id, created_at, updated_at FROM career_searches WHERE user_id=? AND cache_key=? AND status='searching' ORDER BY created_at DESC LIMIT 1", user.id, key);
  if (active && active.created_at >= since && alive(active)) return { id: active.id, state: "searching" };
  if (active) db.run("UPDATE career_searches SET status='failed', error=?, updated_at=? WHERE id=? AND status='searching'", "That search did not finish. Please start another search.", now(), active.id);

  // Preflight the budget and daily allowance before returning a background task id.
  assertBudget?.();
  assertWeb?.(); // v1.47 the plan's new web searches a day
  spend(user);
  db.run("DELETE FROM career_searches WHERE created_at<?", new Date(Date.now() - 7 * 86400_000).toISOString());
  const id = "cj_" + randomUUID();
  db.run("INSERT INTO career_searches (id,user_id,cache_key,status,created_at,updated_at) VALUES (?,?,?,'searching',?,?)", id, user.id, key, now(), now());
  runCareerSearch(user, id, input, { assertBudget });
  return { id, state: "searching" };
}

export function careerJobSearchStatus(user, id) {
  const row = db.get("SELECT id, status, data, error, created_at, updated_at FROM career_searches WHERE id=? AND user_id=?", String(id || ""), user.id);
  if (!row) throw Object.assign(new Error("That job search is no longer available. Please start another search."), { status: 404 });
  if (row.status === "searching" && Date.now() - Date.parse(row.created_at) > 6 * 60_000) {
    const error = "The live search took too long this time. Please try again, or use the job sites below.";
    db.run("UPDATE career_searches SET status='failed', error=?, updated_at=? WHERE id=? AND status='searching'", error, now(), String(id));
    return { state: "failed", error };
  }
  if (row.status === "searching" && !alive(row)) {
    // The app restarted while searching: start it again here, once.
    const saved = parse(row.data, {}) || {};
    if (saved.input && (saved.restarts || 0) < 1) { runCareerSearch(user, row.id, saved.input, { restarts: (saved.restarts || 0) + 1 }); return { state: "searching" }; }
    const error = "That search stopped when the app restarted. Please try again.";
    db.run("UPDATE career_searches SET status='failed', error=?, updated_at=? WHERE id=? AND status='searching'", error, now(), row.id);
    return { state: "failed", error };
  }
  if (row.status === "done") return { state: "done", data: parse(row.data, null) };
  if (row.status === "failed") return { state: "failed", error: row.error || "Simrah couldn't retrieve verified adverts just now. Please try again.", boards: parse(row.data, {})?.boards || [] };
  return { state: "searching" };
}

const COACH = `You are Simrah, a frank, warm career and future-skills coach for Nigerian learners in the age of AI: working professionals, university, polytechnic and college students, and secondary school students (for them, be encouraging and age-appropriate). You know the Nigerian job market (banks, telecoms, oil and gas, public service, health, education, SMEs, the informal sector) and what is happening with AI worldwide.
Be honest and specific, never alarmist. Name real, widely available tools (ChatGPT, Gemini, Claude, Copilot, Excel, Power BI, Canva, Notion and similar) without inventing features. Think about data costs and unreliable power: suggest things that work on a phone. British spelling. Plain text inside JSON strings (no Markdown unless asked).`;

const ASSESS_SCHEMA = `Return ONLY a JSON object with exactly these keys:
{"aiRisk": "low | medium | high", "exposure": 40, "headline": "one honest sentence on how AI is changing this job", "summary": "3–4 sentences: what changes, what stays human, and the opportunity", "atRisk": [{"task": "a task AI is taking over or speeding up", "why": "one sentence"}], "human": [{"task": "a task that stays human", "why": "one sentence"}], "rising": ["new or growing roles this person could grow into"], "skills": [{"name": "a skill to build", "why": "one sentence tied to this job", "how": "the first practical step"}], "plan": [{"day": 1, "title": "3–6 words", "task": "one concrete thing to do today, doable in 20–40 minutes on a phone or laptop", "minutes": 30}]}
"exposure" is the rough share (0–100) of this job's typical working hours that today's AI could do or speed up a lot. atRisk 4–6 items, human 4–6, rising 3–4, skills 4–6. "plan" has exactly 30 days, building week by week: week 1 understand and try the tools, week 2 apply them to real work, week 3 build a skill that stays human, week 4 make it visible (a small project, a portfolio piece, sharing it at work). Day 7, 14, 21 and 28 are short reviews.`;

/** "Is my job AI-proof?" — shared by everyone with the same job (and industry). */
export async function assessJob(user, { jobTitle, industry } = {}, { assertBudget } = {}) {
  const job = text(jobTitle, 80);
  const key0 = jobKey(job);
  if (!key0 || job.length < 2) throw Object.assign(new Error("Type your job title, like “Accountant” or “Nurse”."), { status: 400 });
  const ind = text(industry, 60);
  const campus = persona(user).group === "campus";
  const key = `assess:${campus ? "course-" : ""}${key0}:${industryKey(ind)}`;
  let data = cached(key);
  let shared = !!data;
  if (!data) {
    assertBudget?.();
    spend(user);
    const { data: raw } = await completeJsonFull({
      system: COACH, purpose: "future", task: "job-assessment", userId: user.id, maxTokens: 6000,
      messages: [{ role: "user", parts: [{ text: campus
        ? `Course of study: ${job}\nField: ${ind || "not given"}\nCountry: Nigeria\n\nThis is for a student. Treat the "job" as the work graduates of this course usually do. Assess honestly how AI affects that work over the next 3–5 years, and write a 30-day plan a student can follow alongside lectures to graduate future-ready.\n\n${ASSESS_SCHEMA}`
        : `Job title: ${job}\nIndustry: ${ind || "not given"}\nCountry: Nigeria\n\nAssess honestly how AI affects this job over the next 3–5 years, and write a 30-day plan to stay valuable.\n\n${ASSESS_SCHEMA}` }] }],
    });
    data = cleanAssessment(raw, job, ind);
    store(key, "assess", data);
  }
  const f = readFuture(user);
  if (f.plan !== key) db.run("UPDATE users SET future=? WHERE id=?", json({ ...f, plan: key, planStarted: now() }), user.id);
  return { key, shared, ...data, progress: planProgress(user, key) };
}

function cleanAssessment(raw, job, ind) {
  const risk = ["low", "medium", "high"].includes(raw?.aiRisk) ? raw.aiRisk : "medium";
  const plan = list(raw?.plan, 30, (d, i) => (d && text(d.task, 400) ? { day: i + 1, title: text(d.title, 60) || `Day ${i + 1}`, task: text(d.task, 400), minutes: Math.max(5, Math.min(90, Math.round(Number(d.minutes) || 30))) } : null));
  if (plan.length < 20) throw new Error("The plan came back incomplete. Please try again.");
  return {
    job, industry: ind, aiRisk: risk,
    exposure: Math.max(0, Math.min(100, Math.round(Number(raw?.exposure) || 0))),
    headline: text(raw?.headline, 240), summary: text(raw?.summary, 900),
    atRisk: list(raw?.atRisk, 6, (x) => (text(x?.task, 160) ? { task: text(x.task, 160), why: text(x.why, 300) } : null)),
    human: list(raw?.human, 6, (x) => (text(x?.task, 160) ? { task: text(x.task, 160), why: text(x.why, 300) } : null)),
    rising: list(raw?.rising, 4, (x) => text(String(x || ""), 100) || null),
    skills: list(raw?.skills, 6, (x) => (text(x?.name, 80) ? { name: text(x.name, 80), why: text(x.why, 300), how: text(x.how, 300) } : null)),
    plan,
  };
}

const planItem = (key, day) => `plan:${key}:${day}`;
export function planProgress(user, key) {
  const done = db.all("SELECT item FROM future_progress WHERE user_id=? AND item LIKE ?", user.id, `plan:${key}:%`).map((r) => Number(r.item.split(":").pop()));
  return { done: done.sort((a, b) => a - b) };
}
export function markDay(user, key, day, on) {
  const d = Math.round(Number(day));
  if (!(d >= 1 && d <= 30) || !String(key).startsWith("assess:")) throw Object.assign(new Error("No such day."), { status: 400 });
  if (on) db.run("INSERT OR IGNORE INTO future_progress (user_id, item, done_at) VALUES (?,?,?)", user.id, planItem(key, d), now());
  else db.run("DELETE FROM future_progress WHERE user_id=? AND item=?", user.id, planItem(key, d));
  return planProgress(user, key);
}

/** The learner's current plan (if they've done the assessment), without calling the AI. */
export function currentPlan(user) {
  const key = readFuture(user).plan;
  const data = key ? cached(key) : null;
  return data ? { key, ...data, progress: planProgress(user, key) } : null;
}

const LESSON_SCHEMA = `Return ONLY a JSON object with exactly these keys:
{"title": "the lesson title", "minutes": 6, "hook": "one or two sentences on why this matters for this person's job right now", "sections": [{"heading": "short heading", "body": "Markdown: 80–160 words with a concrete example from this job in Nigeria"}], "tryThis": "one practical exercise to do today (if it involves an AI tool, include the exact prompt to paste)", "takeaways": ["3 short lines to remember"], "quiz": [{"q": "a question that checks understanding, applied to work", "options": ["A", "B", "C", "D"], "answer": 0, "why": "one sentence"}]}
3–4 sections, exactly 3 quiz questions, "answer" is the index of the right option.`;

export function lessonList(user) {
  const who = persona(user);
  const jk = who.key;
  const done = new Set(db.all("SELECT item FROM future_progress WHERE user_id=? AND item LIKE 'lesson:%'", user.id).map((r) => r.item.split(":").slice(1, 3).join(":")));
  return who.topics.map((t) => ({ id: t.id, name: t.name, icon: t.icon, lessons: t.lessons.map((title, i) => ({ n: i + 1, title, done: done.has(`${t.id}:${i + 1}`), ready: !!db.get("SELECT 1 FROM future_cache WHERE key=?", `lesson:${t.id}:${i + 1}:${jk}`) })) }));
}

export async function futureLesson(user, topicId, n, { assertBudget } = {}) {
  const who = persona(user);
  const topic = who.topics.find((t) => t.id === topicId);
  const i = Math.round(Number(n)) - 1;
  if (!topic || !topic.lessons[i]) throw Object.assign(new Error("No such lesson."), { status: 404 });
  const key = `lesson:${topic.id}:${i + 1}:${who.key}`;
  let data = cached(key);
  if (!data) {
    assertBudget?.();
    spend(user);
    const { data: raw } = await completeJsonFull({
      system: COACH, purpose: "future", task: "lesson", userId: user.id, maxTokens: 5000,
      messages: [{ role: "user", parts: [{ text: `Write a short, practical micro-lesson.\nTheme: ${topic.name}\nLesson ${i + 1} of ${topic.lessons.length}: ${topic.lessons[i]}\nFor: ${who.label}\n\n${LESSON_SCHEMA}` }] }],
    });
    const quiz = list(raw?.quiz, 3, (q) => {
      const options = list(q?.options, 5, (o) => text(String(o ?? ""), 200) || null);
      const answer = Math.round(Number(q?.answer));
      return text(q?.q, 300) && options.length >= 2 && answer >= 0 && answer < options.length ? { q: text(q.q, 300), options, answer, why: text(q.why, 300) } : null;
    });
    data = {
      title: text(raw?.title, 120) || topic.lessons[i], minutes: Math.max(3, Math.min(20, Math.round(Number(raw?.minutes) || 6))), hook: text(raw?.hook, 400),
      sections: list(raw?.sections, 5, (s) => (text(s?.body, 2000) ? { heading: text(s.heading, 80), body: text(s.body, 2000) } : null)),
      tryThis: text(raw?.tryThis, 900), takeaways: list(raw?.takeaways, 4, (x) => text(String(x || ""), 200) || null), quiz,
    };
    if (!data.sections.length) throw new Error("The lesson came back empty. Please try again.");
    store(key, "lesson", data);
  }
  const done = !!db.get("SELECT 1 FROM future_progress WHERE user_id=? AND item=?", user.id, `lesson:${topic.id}:${i + 1}`);
  return { topic: { id: topic.id, name: topic.name }, n: i + 1, of: topic.lessons.length, next: topic.lessons[i + 1] ? { topic: topic.id, n: i + 2, title: topic.lessons[i + 1] } : null, done, ...data };
}
export function finishLesson(user, topicId, n) {
  const topic = persona(user).topics.find((t) => t.id === topicId);
  if (!topic || !topic.lessons[Number(n) - 1]) throw Object.assign(new Error("No such lesson."), { status: 404 });
  db.run("INSERT OR IGNORE INTO future_progress (user_id, item, done_at) VALUES (?,?,?)", user.id, `lesson:${topic.id}:${Number(n)}`, now());
  return { ok: true };
}

const BRIEF_SCHEMA = `Return ONLY a JSON object with these keys:
{"toolOfDay": {"name": "a real, widely available AI tool or feature", "use": "one useful way someone in this field can use it today", "prompt": "a short prompt to try, if it is a chat tool"}, "headline": "a useful title under 10 words", "items": [{"title": "one practical idea", "body": "one or two sentences", "action": "one thing to try today"}], "skillDrill": "a 10-minute exercise for a skill AI cannot replace", "question": "one question to reflect on"}
Exactly 2 concise items. Do not invent breaking news, release dates, prices or product capabilities.`;

const briefKey = (who, date) => `brief:${who.group === "work" ? "" : who.group + "-"}${industryKey(who.field)}:${date}`;
const briefFlights = new Map();
const dateFor = (user, at = new Date()) => localParts(at, zoneOf(user)).date;
// Older My Path screens can stay open across a server update. Keep the weekly field
// beside the new local date until every open client has refreshed.
const briefForClients = (brief, date) => {
  if (!brief) return null;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(brief.date || "") ? brief.date : date;
  return { ...brief, date: day, week: brief.week || isoWeek(new Date(`${day}T12:00:00Z`)) };
};

/** One compact daily brief per field or course, shared by everyone with the same profile context. */
export async function dailyBrief(user, { assertBudget, shared = false, date = dateFor(user) } = {}) {
  const who = persona(user);
  const ind = who.field;
  const key = briefKey(who, date);
  const saved = cached(key);
  if (saved) return briefForClients(saved, date);
  if (briefFlights.has(key)) return briefFlights.get(key);

  const work = (async () => {
    if (!shared) {
      assertBudget?.();
      spend(user);
    }
    const { data: raw } = await completeJsonFull({
      system: COACH, purpose: "future", task: "daily-brief", userId: user.id, maxTokens: 1600, timeoutMs: 45_000, rateLimitRetries: 0, web: false,
      messages: [{ role: "user", parts: [{ text: `Write today's practical AI brief for ${who.group === "work" ? `Nigerian professionals working in ${ind}` : who.group === "campus" ? `Nigerian university, polytechnic or college students studying ${ind}` : "Nigerian secondary school students; keep it clear, age-appropriate and safe"}. Give useful guidance for today, not a weekly roundup. Keep it specific to the field, low-cost and usable on a phone. Do not claim you searched the web or report breaking news.\n\n${BRIEF_SCHEMA}` }] }],
    }, 1);
    const data = {
      date, week: isoWeek(new Date(`${date}T12:00:00Z`)), field: ind, headline: text(raw?.headline, 120) || `AI in ${ind} today`,
      toolOfDay: raw?.toolOfDay ? { name: text(raw.toolOfDay.name, 60), use: text(raw.toolOfDay.use, 400), prompt: text(raw.toolOfDay.prompt, 600) } : null,
      items: list(raw?.items, 2, (x) => (text(x?.title, 120) ? { title: text(x.title, 120), body: text(x.body, 450), action: text(x.action, 240) } : null)),
      skillDrill: text(raw?.skillDrill, 500), question: text(raw?.question, 260),
      sources: [],
    };
    if (!data.items.length) throw new Error("The brief came back empty. Please try again.");
    store(key, "brief", data);
    return data;
  })();
  briefFlights.set(key, work);
  try { return await work; } finally { if (briefFlights.get(key) === work) briefFlights.delete(key); }
}

// Retain the old function export for code that used it before the brief changed from weekly to daily.
export const weeklyBrief = dailyBrief;

let dailyBriefNotificationsRunning = false;
const BRIEF_SEND_AFTER = 9 * 60;
const BRIEF_BATCH = 2;

/** Generates at most two shared fields per tick, then sends one daily inbox/push notice to opted-in learners. */
export async function runDailyBriefNotifications(at = new Date()) {
  if (dailyBriefNotificationsRunning) return { sent: 0, prepared: 0 };
  // v2.36 daily briefs for learners are stopped unless an administrator switches them back on (Features → Daily brief
  // for learners). This also saves the shared-hosting work of writing them each day.
  if (!featureOn("dailyBriefLearners")) return { sent: 0, prepared: 0 };
  dailyBriefNotificationsRunning = true;
  let sent = 0, prepared = 0;
  try {
    const groups = new Map();
    for (const user of db.all("SELECT * FROM users WHERE role<>'admin' AND COALESCE(suspended,0)=0")) {
      if (!featureOn("futureReady", user) || !futureEligible(user) || parse(user.notify, {})?.dailyBriefs === false) continue;
      const { date, minutes } = localParts(at, zoneOf(user));
      if (minutes < BRIEF_SEND_AFTER || minutes > 22 * 60) continue;
      if (db.get("SELECT 1 FROM notifications WHERE user_id=? AND kind='daily_brief' AND day=?", user.id, date)) continue;
      const who = persona(user), key = briefKey(who, date);
      if (!groups.has(key)) groups.set(key, { key, date, user, users: [] });
      groups.get(key).users.push(user);
    }

    for (const group of [...groups.values()].slice(0, BRIEF_BATCH)) {
      let brief = cached(group.key);
      const failureKey = `brief-failure:${group.key}`;
      const failedRecently = db.get("SELECT 1 FROM future_cache WHERE key=? AND kind='brief_failure' AND created_at>?", failureKey, new Date(Date.now() - 2 * 3600_000).toISOString());
      if (!brief && failedRecently) continue;
      try {
        brief ||= await dailyBrief(group.user, { shared: true, date: group.date });
        prepared++;
      } catch {
        store(failureKey, "brief_failure", { date: group.date });
        continue;
      }
      const deliveries = group.users.filter((user) => !db.get("SELECT 1 FROM notifications WHERE user_id=? AND kind='daily_brief' AND day=?", user.id, group.date));
      const summary = [brief.toolOfDay?.name, brief.items?.[0]?.title].filter(Boolean).join(" · ");
      await Promise.all(deliveries.map((user) => notifyUser(user.id, {
        kind: "daily_brief", title: "Your daily AI brief is ready",
        body: `${brief.headline}${summary ? ` · ${summary}` : ""}`,
        url: "/career?tab=brief", day: group.date,
      })));
      sent += deliveries.length;
    }
    return { sent, prepared };
  } finally { dailyBriefNotificationsRunning = false; }
}

/** The overview for /future: everything that's already written, with no AI call. */
export function futureHome(user) {
  const p = readProfile(user);
  const who = persona(user);
  const date = dateFor(user);
  const brief = briefForClients(cached(briefKey(who, date)), date);
  const dailyBriefs = parse(user.notify, {})?.dailyBriefs !== false;
  return { group: who.group, jobTitle: who.group === "campus" ? p.programme || "" : who.group === "work" ? p.jobTitle || "" : "", industry: who.group === "work" ? p.industry || "" : "", plan: who.group === "school" ? null : currentPlan(user), topics: lessonList(user), brief, briefReady: !!brief, dailyBriefs };
}

export function futureStats() {
  const one = (sql) => db.get(sql).n;
  return {
    assessments: one("SELECT COUNT(*) AS n FROM future_cache WHERE kind='assess'"),
    lessons: one("SELECT COUNT(*) AS n FROM future_cache WHERE kind='lesson'"),
    briefs: one("SELECT COUNT(*) AS n FROM future_cache WHERE kind='brief'"),
    reused: one("SELECT COALESCE(SUM(hits),0) AS n FROM future_cache"),
  };
}
