import { parse } from "../db.js";
import { knowBrief } from "./knowbrief.js";
import { cleanLook } from "../../public/js/look.js";
import { typeOf as TYPE_OF } from "../institutions.js";
import { AWARDS, INSTITUTION_TYPES as TERTIARY_TYPES } from "../data/institutions.js";
import { serviceById } from "../data/promotion.js";
import { REQUIRED_PATH_PROFILE_VERSION } from "../../public/js/profileRules.js";

const LEVELS = ["100 Level", "200 Level", "300 Level", "400 Level", "500 Level", "600 Level", "Foundation / Pre-degree", "Postgraduate diploma", "Master's", "PhD / Doctorate", "Distance learning (Open University)", "Other"];
const TERTIARY_LEVELS = ["Pre-ND / Remedial", "ND 1", "ND 2", "HND 1", "HND 2", "NCE 1", "NCE 2", "NCE 3", "Diploma / Certificate", "Other"];
const INSTITUTION_TYPES = ["Polytechnic", "Monotechnic", "College of Education", "School of Nursing / Midwifery", "College of Health Technology", "College of Agriculture", "Other"];
const SCHOOL_CLASSES = ["JSS 1", "JSS 2", "JSS 3", "SS 1", "SS 2", "SS 3", "Finished school (preparing for exams)", "IJMB A-Level (after SS 3)"];
const SCHOOL_EXAMS = ["BECE", "WAEC", "NECO", "JAMB", "GCE", "Post-UTME", "IJMB"];
const QUALIFICATIONS = ["SSCE / O'Level", "OND / NCE", "HND", "Bachelor's degree", "Postgraduate diploma", "Master's degree", "Doctorate (PhD)", "Professional qualification"];
const STYLES = ["Examples and stories", "Pictures and diagrams", "Short step-by-step", "Practising with questions", "Listening / talking it through", "Big picture first"];
const GOALS = ["Pass comfortably", "Aim for a good grade", "Aim for the top", "Really understand it for my career"];
/**
 * Who the learner is. "student" is how earlier versions stored every student, and is read as "university".
 *   secondary    – JSS / SS, with WAEC, NECO, BECE and JAMB
 *   university   – a university (or Open University) student
 *   tertiary     – polytechnic, college of education, nursing school and other tertiary institutions
 *   professional – working, preparing for a certification, membership or licence
 *   both         – working and studying (e.g. a master's or PhD alongside a job)
 */
export const RESEARCH_LANGUAGES = ["English", "Arabic", "French", "Hausa", "Yoruba", "Igbo", "Fulfulde", "Swahili", "Urdu", "Portuguese"];
const ROLES = ["secondary", "university", "tertiary", "professional", "both", "self-employed", "researcher"];
export const learnerType = (p) => (p?.role === "student" ? "university" : ROLES.includes(p?.role) ? p.role : "");
/** Working learners get the more grown-up workspace. */
export const isWorking = (p) => ["professional", "both"].includes(learnerType(p));
// v1.44 twelve aims, each with its own questions (public/js/proTracks.js).
const TRACKS = TRACK_IDS;
const PRO_GOALS = ["Pass on my first attempt", "Pass with a strong score", "Get promoted or a better role", "Switch careers", "Really master my field"];
const CERTS = ["ICAN", "ACCA", "CIMA", "CFA", "CITN", "ANAN", "CIBN", "CIPM", "CIS", "NIM", "PMP", "PRINCE2", "CISA", "CISSP", "CCNA", "AWS", "Microsoft Azure", "Google Cloud", "Nursing & Midwifery (NMCN)", "Bar exams", "COREN", "CIPS"];
const SCHOOL_GOALS = ["Pass my exams well", "Get good grades in all subjects", "Score high in JAMB", "Get into my dream course", "Really understand my subjects"];
export const PROFILE_OPTIONS = {
  levels: LEVELS, tertiaryLevels: TERTIARY_LEVELS, institutionTypes: INSTITUTION_TYPES, schoolClasses: SCHOOL_CLASSES, schoolExams: SCHOOL_EXAMS, schoolGoals: SCHOOL_GOALS,
  qualifications: QUALIFICATIONS, styles: STYLES, goals: GOALS, roles: ROLES, tracks: TRACKS, proGoals: PRO_GOALS, certifications: CERTS,
  tertiaryTypes: TERTIARY_TYPES, awards: AWARDS,
};

const text = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
const list = (v, max, n) => (Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,;\n]/) : []).map((x) => text(String(x), max)).filter(Boolean).slice(0, n);

/**
 * v1.25.1 a phone number the learner chooses to give, kept as +<country><number>. Nigerian numbers may be typed the
 * usual way (0803 123 4567). Returns "" when it isn't a phone number.
 */
export function cleanPhone(v) {
  let d = String(v ?? "").trim().replace(/[\s().-]/g, "");
  if (!d) return "";
  if (d.startsWith("00")) d = "+" + d.slice(2);
  if (/^0\d{10}$/.test(d)) d = "+234" + d.slice(1);
  else if (/^234\d{10}$/.test(d)) d = "+" + d;
  return /^\+[1-9]\d{7,14}$/.test(d) ? d : "";
}
export const PHONE_SHARE = ["admin", "circle"]; // who sees it besides the learner: administrators, or also their Nikah and Usrah circles

/** Validates profile input from the client. Returns only known fields. */
export function cleanProfile(input, previous = {}) {
  const p = { ...previous };
  const has = (k) => input[k] !== undefined;
  // v1.44.2 "both" (working and studying) is now a working professional whose aim is postgraduate study.
  if (has("role")) p.role = input.role === "student" ? "university" : input.role === "both" ? "professional" : ROLES.includes(input.role) ? input.role : undefined;
  if (has("businessName")) p.businessName = text(input.businessName, 100);
  if (has("businessType")) p.businessType = text(input.businessType, 80);
  if (has("businessRegistration")) p.businessRegistration = text(input.businessRegistration, 80);
  if (has("businessFunding")) p.businessFunding = text(input.businessFunding, 100);
  if (has("businessFocus")) p.businessFocus = list(input.businessFocus, 80, 8);
  if (has("businessIndustry")) p.businessIndustry = text(input.businessIndustry, 80);
  if (has("businessModel")) p.businessModel = text(input.businessModel, 80);
  if (has("businessStage")) p.businessStage = text(input.businessStage, 60);
  if (has("businessCustomer")) p.businessCustomer = text(input.businessCustomer, 120);
  if (has("businessChannels")) p.businessChannels = list(input.businessChannels, 50, 6);
  if (has("businessTeamSize")) p.businessTeamSize = text(input.businessTeamSize, 30);
  if (has('businessMembers')) p.businessMembers = Array.isArray(input.businessMembers) ? input.businessMembers.slice(0,30).map(m=>({name:text(m.name,100),email:text(m.email,254),phone:text(m.phone,40),title:text(m.title,80),role:m.role==='approver'?'approver':'initiator'})) : [];
  if (has("businessRevenueBand")) p.businessRevenueBand = text(input.businessRevenueBand, 40);
  if (has("businessLocation")) p.businessLocation = text(input.businessLocation, 100);
  if (has("businessGoals")) p.businessGoals = list(input.businessGoals, 100, 5);
  if (has("businessLogo")) p.businessLogo = typeof input.businessLogo === "string" && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(input.businessLogo) && input.businessLogo.length <= 480000 ? input.businessLogo : undefined;
  if (has("businessColor")) p.businessColor = /^#[0-9a-fA-F]{6}$/.test(input.businessColor) ? input.businessColor : undefined;
  if (has("researchLevel")) p.researchLevel = text(input.researchLevel, 100);
  if (has("researchField")) p.researchField = text(input.researchField, 120);
  if (has("researchTopic")) p.researchTopic = text(input.researchTopic, 3000);
  if (has("researchMethod")) p.researchMethod = text(input.researchMethod, 80);
  if (has("researchStage")) p.researchStage = text(input.researchStage, 80);
  if (has("researchStyle")) p.researchStyle = text(input.researchStyle, 30);
  // v2.69 the language a research project is written in (a whole thesis in Arabic, French, Hausa…)
  if (has("researchLanguage")) p.researchLanguage = RESEARCH_LANGUAGES.includes(input.researchLanguage) ? input.researchLanguage : undefined;
  if (has("researchMode")) p.researchMode = ["guide", "coauthor", "full"].includes(input.researchMode) ? input.researchMode : undefined;
  if (has("researchDeadline")) p.researchDeadline = /^\d{4}-\d{2}-\d{2}$/.test(String(input.researchDeadline || "")) ? input.researchDeadline : undefined;
  if (has("researchInstitution")) p.researchInstitution = text(input.researchInstitution, 140);
  if (has("employer")) p.employer = text(input.employer, 120);
  if (has("qualification")) p.qualification = QUALIFICATIONS.includes(input.qualification) ? input.qualification : undefined;
  if (has("discipline")) p.discipline = text(input.discipline, 100);
  if (has("institutionType")) p.institutionType = text(input.institutionType, 60);
  if (has("institutionId")) p.institutionId = /^[a-z]-[a-z0-9-]{2,90}$/.test(String(input.institutionId || "")) ? input.institutionId : undefined;
  if (has("award")) p.award = text(input.award, 60);
  if (has("schoolClass")) p.schoolClass = SCHOOL_CLASSES.includes(input.schoolClass) ? input.schoolClass : undefined;
  if (has("stream")) p.stream = ["science", "art", "commercial", "technical"].includes(input.stream) ? input.stream : undefined;
  if (has("subjects")) p.subjects = list(input.subjects, 40, 14).map((x) => x.toLowerCase().replace(/[^a-z0-9-]+/g, "-"));
  if (has("exams")) p.exams = list(input.exams, 20, 6).filter((x) => SCHOOL_EXAMS.includes(x));
  if (has("examYear")) p.examYear = /^20\d\d$/.test(String(input.examYear || "")) ? String(input.examYear) : undefined;
  if (has("dreamCourse")) p.dreamCourse = text(input.dreamCourse, 100);
  if (has("track")) p.track = text(input.track, 60);
  if (has("certification")) p.certification = text(input.certification, 120);
  if (has("awardingBody")) p.awardingBody = text(input.awardingBody, 120);
  if (has("stage")) p.stage = text(input.stage, 80);
  if (has("skillFocus")) p.skillFocus = text(input.skillFocus, 300); // v1.44 for upskilling, leadership, career change…
  if (has("targetRole")) p.targetRole = text(input.targetRole, 120); // v1.44 the role, job or business aimed for
  if (has("jobTitle")) p.jobTitle = text(input.jobTitle, 80);
  if (has("industry")) p.industry = text(input.industry, 80);
  if (has("experience")) p.experience = text(input.experience, 30);
  if (has("examDate")) p.examDate = /^\d{4}-\d{2}-\d{2}$/.test(String(input.examDate || "")) ? input.examDate : undefined;
  if (has("institution")) p.institution = text(input.institution, 120);
  if (has("programme")) p.programme = text(input.programme, 140);
  if (has("level")) p.level = LEVELS.includes(input.level) ? input.level : text(input.level, 60);
  if (has("gpa")) p.gpa = text(input.gpa, 20);
  if (has("goal")) p.goal = text(input.goal, 80);
  if (has("studyHours")) p.studyHours = Math.max(0, Math.min(80, Number(input.studyHours) || 0)) || undefined;
  if (has("strengths")) p.strengths = list(input.strengths, 60, 8);
  if (has("weaknesses")) p.weaknesses = list(input.weaknesses, 60, 8);
  if (has("styles")) p.styles = list(input.styles, 60, 4);
  if (has("about")) p.about = text(input.about, 400);
  if (has("pathVersion")) p.pathVersion = Math.max(0, Math.min(REQUIRED_PATH_PROFILE_VERSION, Math.round(Number(input.pathVersion) || 0)));
  if (has("religion")) p.religion = ["islam", "christianity", "personal"].includes(input.religion) ? input.religion : undefined;
  if (has("gender")) p.gender = ["male", "female"].includes(input.gender) ? input.gender : p.gender; // v1.23: once given, it can be changed but not removed
  if (has("phone")) p.phone = cleanPhone(input.phone) || undefined;
  if (has("phoneShare")) p.phoneShare = PHONE_SHARE.includes(input.phoneShare) ? input.phoneShare : "admin";
  // v1.27 promotion exam prep: the service or employer type, the grade or rank now and the one sought, and the date.
  if (has("promotion")) {
    const x = input.promotion && typeof input.promotion === "object" ? input.promotion : null;
    p.promotion = x && serviceById(x.service) ? {
      service: x.service, from: text(x.from, 80), to: text(x.to, 80),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(x.date || "")) ? x.date : "", employer: text(x.employer, 100),
    } : undefined;
  }
  if (has("onboarded")) p.onboarded = !!input.onboarded;
  if (has("look")) p.look = input.look && typeof input.look === "object" ? cleanLook(input.look) : undefined;
  return p;
}

export const readProfile = (user) => parse(user?.profile, {}) || {};

/** One paragraph describing the learner, placed in the AI prompts so explanations fit this person. */
export function profileBrief(user, extra = {}) {
  const p = readProfile(user);
  const type = learnerType(p);
  const lines = [`Name: ${String(user?.name || "the student").split(" ")[0]}`];
  // v1.23: speak to a brother or a sister as such (and use the right forms in Hausa, Arabic and other languages).
  if (p.gender === "male" || p.gender === "female") lines.push(`Gender: ${p.gender}${p.religion === "islam" ? ` (a Muslim ${p.gender === "male" ? "brother" : "sister"})` : ""}`);
  const work = () => {
    if (p.jobTitle || p.industry || p.employer) lines.push(`Works as: ${[p.jobTitle, p.employer && `at ${p.employer}`, p.industry && `in ${p.industry}`].filter(Boolean).join(" ")}${p.experience ? ` (${p.experience} experience)` : ""}`);
    if (p.qualification) lines.push(`Highest qualification: ${p.qualification}${p.discipline ? ` in ${p.discipline}` : ""}`);
  };
  const promo = () => {
    const x = p.promotion, s = x && serviceById(x.service);
    if (s) lines.push(`Preparing for promotion: ${s.name}${x.employer ? ` (${x.employer})` : ""}${x.from || x.to ? `, ${[x.from, x.to].filter(Boolean).join(" to ")}` : ""}${x.date ? `, exam on ${x.date}` : ""}`);
  };
  if (type === "professional") {
    lines.push("Learner type: working professional");
    work();
    promo();
    // v1.44 each aim describes itself in its own words (the questions asked for it in public/js/proTracks.js).
    const t = trackOf(p.track);
    if (t) {
      lines.push(`Aim: ${t.id}`);
      if (t.study && p.award) lines.push(`Degree: ${p.award}`);
      const joined = new Set(t.study ? ["certification"] : p.certification ? ["certification", "awardingBody", "stage"] : []);
      if (p.certification && !t.study) lines.push(`Preparing for: ${p.certification}${p.awardingBody ? ` (${p.awardingBody})` : ""}${p.stage ? `, ${p.stage}` : ""}`);
      for (const q of t.ask) if (p[q.key] && !joined.has(q.key)) lines.push(`${(q.name || q.label).replace(/ \(optional\)$/, "").replace(/\?$/, "")}: ${p[q.key]}`);
    } else {
      if (p.certification) lines.push(`Preparing for: ${p.certification}${p.awardingBody ? ` (${p.awardingBody})` : ""}${p.stage ? `, ${p.stage}` : ""}${p.track ? ` [${p.track}]` : ""}`);
      else if (p.track) lines.push(`Aim: ${p.track}`);
      if (p.examDate) lines.push(`Exam date: ${p.examDate}`);
    }
    lines.push(t?.study ? "Pitch at postgraduate level. Connect theory to their workplace, and help with research, assignments and exams without doing the work for them."
      : "Teach with workplace examples from their job and industry; link ideas to exam-style questions and professional practice.");
  } else if (type === "both") {
    lines.push("Learner type: working professional who is also studying (for example a master's or PhD alongside a job)");
    work();
    promo();
    if (p.certification) lines.push(`Also preparing for: ${p.certification}`);
    lines.push("Pitch at postgraduate level. Connect theory to their workplace, and help with research, assignments and exams without doing the work for them.");
  } else if (type === "secondary") {
    lines.push(`Learner type: Nigerian secondary school student${p.schoolClass ? ` in ${p.schoolClass}` : ""}${p.stream ? ` (${p.stream} class)` : ""}`);
    if (p.exams?.length) lines.push(`Preparing for: ${p.exams.join(", ")}${p.examYear ? ` (${p.examYear})` : ""}`);
    if (p.dreamCourse) lines.push(`Hopes to study: ${p.dreamCourse}`);
    lines.push(/IJMB/.test(p.schoolClass || "") ? "Teach at IJMB A-Level standard, deeper than WAEC and close to first-year university, with Nigerian examples. Show how each idea is examined in IJMB theory and practical papers." // v1.63
      : "Teach at a secondary school level with lively, everyday Nigerian examples. Follow the Nigerian curriculum and the WAEC, NECO and JAMB syllabuses, and show how each idea is examined.");
  } else if (type === "tertiary" || type === "university") {
    const kind = { university: "university", polytechnic: "polytechnic", education: "college of education", nursing: "nursing or midwifery school", health: "college of health technology", other: "tertiary institution" }[TYPE_OF(p)];
    const label = TYPE_OF(p) === "other" && p.institutionType && p.institutionType !== "other" ? p.institutionType.toLowerCase() : kind || "tertiary institution";
    lines.push(`Learner type: Nigerian ${label} student${p.award ? `, studying for ${p.award}` : ""}`);
  }
  // A working learner's university details count only while their aim is postgraduate study (v1.44.2).
  const studies = type !== "professional" || !!trackOf(p.track)?.study;
  if (p.institution && studies) lines.push(`${type === "secondary" ? "School" : "Institution"}: ${p.institution}`);
  if (p.programme && studies) lines.push(`Studying: ${p.programme}${p.level ? ` (${p.level})` : ""}`);
  else if (p.level && studies) lines.push(`Level: ${p.level}`);
  if (p.gpa) lines.push(`Current results/GPA: ${p.gpa}`);
  if (p.goal) lines.push(`Goal: ${p.goal}`);
  if (p.strengths?.length) lines.push(`Strong at: ${p.strengths.join(", ")}`);
  if (p.weaknesses?.length) lines.push(`Finds hard: ${p.weaknesses.join(", ")}`);
  if (p.styles?.length) lines.push(`Learns best through: ${p.styles.join(", ")}`);
  if (p.studyHours) lines.push(`Study time available: about ${p.studyHours} hours a week`);
  if (p.about) lines.push(`In their words: ${p.about}`);
  if (extra.weakTopics?.length) lines.push(`Currently struggling with (from quiz results): ${extra.weakTopics.join("; ")}`);
  if (extra.strongTopics?.length) lines.push(`Doing well on: ${extra.strongTopics.join("; ")}`);
  const known = knowBrief(user); // v1.21: what the learner told Simrah in "Get to know me"
  if (known) lines.push(known);
  return lines.length > 1 ? lines.join("\n") : "";
}

export const hasProfile = (user) => !!readProfile(user).onboarded;

// v1.11: the key details Simrah needs (shared with the profile form, so both check the same things).
import { TRACK_IDS, trackOf, isPostgrad } from "../../public/js/proTracks.js";
export { isPostgrad };
export { GENDERS, RELIGIONS, faithHome, hasPhone, missingGender, missingPhone, missingPathProfile, missingProfile, seesIslamic } from "../../public/js/profileRules.js";
