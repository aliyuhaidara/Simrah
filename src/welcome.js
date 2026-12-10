import { config } from "./config.js";
import { featureOn } from "./control.js";
import { db, now } from "./db.js";
import { learnerType, missingProfile } from "./engine/profile.js";
import { letter, mailOrigin } from "./notify/letter.js";
import { mailEnabled, sendMail } from "./notify/mailer.js";

/*
 * v1.13 Welcome email. Sent once, when a new learner finishes their profile, so Simrah knows what kind of learner
 * they are: it says what she understood about them, what she can do for someone like them, and how she gets better
 * the more they study. Learners who had finished their profile before v1.13 are marked as already welcomed.
 * No AI: the letter is put together from the profile.
 */
const join = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] || "");
const a = (w) => (/^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`);

/** The letter for this learner: { subject, title, intro, help, better, start }. Exported for tests and the preview. */
export function welcomeFor(user, p) {
  const first = String(user.name || "").trim().split(/\s+/)[0] || "there";
  const type = learnerType(p);
  const on = (k) => featureOn(k, user);
  const at = p.institution ? ` at ${p.institution}` : "";
  const help = [], better = [];
  let intro, start;
  const viva = (what) => (on("viva") ? `Oral exams: I ask questions out loud, you answer by speaking or typing, and I mark you and ask follow-ups, ${what}.` : null);
  const mistakes = `Your mistake notebook keeps every question you got wrong until you get it right${on("mistakes") ? ", and I can tell you why you slipped" : ""}.`;
  const brainMap = "A brain map of each course shows what you know well, what's still shaky, and the best next lesson.";

  if (type === "secondary") {
    const exams = join(p.exams || []);
    intro = `You're in ${p.schoolClass || "secondary school"}${at}${exams ? `, preparing for ${exams}` : ""}. I'm here to help you understand your subjects and pass well${p.dreamCourse ? `, so you can go on to study ${p.dreamCourse}` : ""}.`;
    help.push(
      on("quickSolve") ? "Snap a photo of any question and I'll explain it step by step, the way a patient teacher would." : null,
      "Upload your notes or textbook pages and I'll turn them into short lessons, flashcards and quizzes.",
      on("school") ? `Your subjects from the Nigerian curriculum are ready to study, with practice in the style of ${exams || "WAEC, NECO and JAMB"}.` : null,
      viva("like a teacher checking you really understand"),
      mistakes,
      on("futureReady") ? "My Path: career paths for you, the right JAMB subjects, and how to use AI to learn, not to cheat." : null);
    start = "Start with one subject you find hard: open it, or snap a question you're stuck on.";
  } else if (type === "university" || type === "tertiary") {
    intro = `You're studying ${p.programme || "your course"}${at}${p.level ? ` (${p.level})` : ""}. I'm here to help you really understand your courses, not just get through them.`;
    help.push(
      "Upload lecture notes, slides or past questions and I'll build a full course from them: lessons, flashcards, quizzes and mock exams.",
      on("quickSolve") ? "Quick Solve: snap or type any problem and get a worked answer, step by step." : null,
      viva("to get you ready for vivas, defences and presentations"),
      mistakes, brainMap,
      on("futureReady") ? "My Path: a CV builder, CGPA planner, project and thesis helper, interview coach and a presentation coach that listens to you rehearse." : null);
    start = "Start by uploading the notes for your hardest course this semester.";
  } else {
    const cert = p.certification;
    const role = [p.jobTitle, p.employer && `at ${p.employer}`].filter(Boolean).join(" ");
    intro = type === "both"
      ? `You work${role ? ` as ${a(role)}` : ""} and study ${p.programme || "a programme"}${at}. That's a lot to carry, so I'll help you make every study hour count.`
      : `You're ${role ? a(role) : "a working professional"}${cert ? `, preparing for ${cert}` : ""}. I'm here to help you ${cert ? "pass it and " : ""}keep growing in your work.`;
    help.push(
      `Upload your study text${cert ? ` for ${cert}` : ""} or your course notes and I'll turn them into lessons, flashcards and timed mock exams.`,
      on("futureReady") ? "Your work desk: a pitch coach that listens to you rehearse, a writing coach for emails and memos, a document decoder for circulars, policies and contracts, and clean meeting minutes from rough notes." : null,
      viva("like an exam panel or a technical interview"),
      mistakes,
      on("futureReady") ? `My Path: "Is my job AI-proof?" with a 30-day plan, a CV review, a salary coach and a daily AI brief for ${p.industry || "your field"}.` : null,
      "A study record of your hours, ready to print for CPD.");
    start = cert ? `Start by uploading one chapter of your ${cert} study text.` : "Start by uploading something you need to learn for work, or open your work desk in My Path.";
  }

  better.push(
    "The more you study, the better I know you. After a few sessions I'll show you what I've noticed: your best time of day to study, what you remember and what slips.",
    p.style ? `I'll explain things the way you said you like: ${String(p.style).toLowerCase()}. You can change that whenever you want.` : "Tell me how you like to learn (examples, diagrams, step by step) in your profile and I'll teach that way.",
    "Keep your profile up to date as you move on (a new class, course, job or exam) and I'll change with you.");

  return {
    subject: `Welcome to ${config.appName}, ${first}`,
    title: `Welcome, ${first}`,
    intro, help: help.filter(Boolean), better, start,
  };
}

function render(w) {
  const lines = [w.intro, { heading: "What I can do for you" }, ...w.help.map((x) => `• ${x}`), { heading: "How I get better for you" }, ...w.better.map((x) => `• ${x}`), w.start];
  const link = mailOrigin();
  const note = `You're getting this because you just set up your ${config.appName} account. I'll only email you about your studies.`;
  return {
    subject: w.subject,
    text: `${w.title}\n\n${lines.map((l) => l.heading || l).join("\n\n")}\n\n${link}\n\n${note}\n\n${config.assistantName}`,
    html: letter({ title: w.title, lines: [...lines, `${config.assistantName}`], link, label: `Open ${config.appName}`, note }),
  };
}

/**
 * Called after a profile is saved. Sends the welcome once the profile is complete; does nothing otherwise.
 * Never throws: a failed email is noted and tried again the next time the profile is saved.
 */
export function welcomeIfReady(userId) {
  const user = db.get("SELECT * FROM users WHERE id=?", userId);
  if (!user || user.role === "admin" || !user.email || !featureOn("welcomeMail") || !mailEnabled()) return false;
  let p = {};
  try { p = JSON.parse(user.profile || "{}") || {}; } catch { /* treat as empty */ }
  if (!p.onboarded || !learnerType(p) || (featureOn("requiredProfile") && missingProfile(p).length)) return false;
  if (db.get("SELECT 1 FROM welcome_mail WHERE user_id=?", userId)) return false;
  db.run("INSERT INTO welcome_mail (user_id, status, created_at) VALUES (?,?,?)", userId, "sending", now());
  const mail = render(welcomeFor(user, p));
  sendMail({ to: user.email, ...mail })
    .then(() => db.run("UPDATE welcome_mail SET status='sent', created_at=? WHERE user_id=?", now(), userId))
    .catch((e) => { console.error("welcome email:", e.message); db.run("DELETE FROM welcome_mail WHERE user_id=?", userId); });
  return true;
}
