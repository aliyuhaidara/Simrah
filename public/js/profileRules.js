import { trackNeeds } from "./proTracks.js";

// v1.11: the details Simrah needs to understand a learner. Shared by the server (src/engine/profile.js) and the
// profile form. Sign-up can't finish without them, and anyone who signed up before is asked once for whatever is
// missing (Controls → Required profile details turns this off).
const ROLES = ["secondary", "university", "tertiary", "professional", "both", "self-employed", "researcher"];
const typeOf = (p) => (p?.role === "student" ? "university" : ROLES.includes(p?.role) ? p.role : "");

export const PROFILE_LABELS = {
  role: "Which describes you best", institution: "Your school or institution", schoolClass: "Your class", stream: "Your class stream",
  exams: "The exams you're preparing for", subjects: "Your subjects", award: "What you're studying for", programme: "Your course or department",
  level: "Your level", employer: "Where you work", jobTitle: "Your job title", industry: "Your industry", qualification: "Your highest qualification",
  track: "What you're working towards", certification: "Your certification or membership", goal: "What you're aiming for",
  religion: "Your religion", gender: "Whether you're male or female", phone: "Your phone number",
  skillFocus: "The skills you want to build", targetRole: "The role or business you're aiming for",
  pathVersion: "review your learning and My Path preferences", businessName: "Your business name", businessIndustry: "Your business industry", businessModel: "Your business model", businessLogo: "Your company logo", businessCustomer: "Your target customers", businessChannels: "How you sell",
  businessType: "Your business or organisation type",
  researchLevel: "Your research level", researchField: "Your field of research", researchTopic: "Your research topic", researchMethod: "Your research approach", researchStage: "Where your research is now", researchStyle: "Your citation style", researchMode: "How you want Simrah to work with you",
};
export const REQUIRED_PATH_PROFILE_VERSION = 2;
export const missingPathProfile = (p = {}) => p.role === "self-employed" || p.role === "researcher" || Number(p.pathVersion || 0) >= REQUIRED_PATH_PROFILE_VERSION ? [] : [{ key: "pathVersion", label: PROFILE_LABELS.pathVersion }];
/** v1.12: which religious books a learner sees. "personal" sees them all. */
export const RELIGIONS = [
  ["islam", "Islam", "My Deen: prayer times, azkar, the Qur'an, duas, Islamic books and Deen Academy."],
  ["christianity", "Christianity", "My Faith: the Bible, daily devotions, guided prayer, reading plans, the School of Faith and fellowship."],
  ["personal", "Personal", "Keep it to yourself and see everything, My Deen included."],
];
/** Islamic books are shown to everyone except learners who chose Christianity (administrators see everything). */
export const seesIslamic = (p, role = "") => role === "admin" || p?.religion !== "christianity";
/** v2.92: My Faith is only for people who chose Christianity (administrators see everything). */
export const seesChristian = (p, role = "") => role === "admin" || p?.religion === "christianity";
export const faithHome = (p) => (p?.religion === "christianity" ? "/faith" : "/deen");
export const GENDERS = [["male", "Male", "Brother"], ["female", "Female", "Sister"]];
/**
 * v1.23: whether someone is male or female is asked of everyone, even when the other required details are switched
 * off: Simrah speaks to brothers and sisters differently, and My Deen depends on it.
 */
export const missingGender = (p = {}) => (["male", "female"].includes(p.gender) ? [] : [{ key: "gender", label: PROFILE_LABELS.gender }]);
/**
 * v1.43: a phone number is required of every learner, whatever the other required details are set to: it is asked at
 * sign-up, and anyone who joined before is asked for it once before they carry on. Saved as +<country><number>.
 */
export const hasPhone = (p = {}) => /^\+[1-9]\d{7,14}$/.test(p.phone || "");
export const missingPhone = (p = {}) => (hasPhone(p) ? [] : [{ key: "phone", label: PROFILE_LABELS.phone }]);
/** v1.43 the same check the server makes (src/engine/profile.js cleanPhone): a Nigerian number or one with its country code. */
export function okPhone(v) {
  let d = String(v ?? "").trim().replace(/[\s().-]/g, "");
  if (d.startsWith("00")) d = "+" + d.slice(2);
  if (/^0\d{10}$/.test(d) || /^234\d{10}$/.test(d)) return true;
  return /^\+[1-9]\d{7,14}$/.test(d);
}

/** Working towards one of these needs the certification's name; plain upskilling doesn't. */
export const needsCertification = (track) => trackNeeds(track).some((q) => q.key === "certification");
const blank = (v) => (Array.isArray(v) ? !v.length : !String(v ?? "").trim());

/** The key details missing from profile `p`, as [{ key, label }] in the order the profile form asks for them. */
export function missingProfile(p = {}) {
  const type = typeOf(p);
  const work = ["employer", "jobTitle", "industry", "qualification"];
  const keys = ["role"];
  if (type === "secondary") keys.push("institution", "schoolClass", ...(/^SS /.test(p.schoolClass || "") ? ["stream"] : []), "exams", "subjects");
  else if (type === "university" || type === "tertiary") keys.push("institution", "award", "programme", "level");
  else if (type === "professional") keys.push(...work, "track", ...trackNeeds(p.track).map((q) => q.key)); // v1.44 what each aim needs
  else if (type === "both") keys.push("institution", "award", "programme", "level", ...work);
  else if (type === "self-employed") keys.push("businessName", "businessType", "businessIndustry", "businessModel", "businessCustomer", "businessChannels", "businessLogo");
  else if (type === "researcher") keys.push("researchLevel", "researchField", "researchMethod", "researchMode"); // v2.31 topic, stage and style are optional (they had trapped people on the setup page)
  if (type && type !== "self-employed" && type !== "researcher") keys.push("goal", "religion", "gender");
  else if (!type) keys.push("gender");
  keys.push("phone");
  const own = type === "professional" ? Object.fromEntries(trackNeeds(p.track).map((q) => [q.key, q.label])) : {};
  return keys.filter((k) => (k === "role" ? !type : k === "phone" ? !hasPhone(p) : blank(p[k]))).map((key) => ({ key, label: own[key] || PROFILE_LABELS[key] }));
}
