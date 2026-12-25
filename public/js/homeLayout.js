// v1.43 what learners see on the Study plan page (/study), chosen by the administrator in Administration → Study plan page.
// Shared by the server (src/control.js keeps it) and the phone. The greeting card with the next step, notices and
// the first-course card always show; everything below them can be hidden or moved, for everyone or per learner type.

/** Every Home section an administrator can move or hide, in the order the app shows them by default. */
export const HOME_SECTIONS = [
  ["deen", "My Deen", "The next prayer and the azkar for now (for learners who chose Islam or Personal)"],
  ["modules", "Your modules", "Pages you built in Administration → Modules that are set to show on Home and here"],
  ["examKit", "Exam Day Kit", "Shown in the days before an exam"],
  ["checkIn", "How are you feeling?", "The mood check-in that can lighten the day's plan"],
  ["chips", "Progress figures", "Days to the exam, study time this week, accuracy and cards due"],
  ["actions", "Shortcuts", "Quick Solve, Review, Focus, Add material, Ask Simrah, Ask my notes"],
  ["install", "Get the app", "The invitation to install the app (hidden once installed)"],
  ["nudges", "Profile reminders", "Finish the study profile, and Get to know me"],
  ["school", "School subjects", "WAEC, NECO, BECE and JAMB subjects (secondary school)"],
  ["plan", "Today's plan", "The lessons, reviews and practice planned for today"],
  ["brief", "Daily brief", "News and openings picked for the learner"],
  ["growth", "Build Lab goal", "The learner's goal and the next step of the plan"],
  ["note", "Simrah's note", "A short coaching note about how it's going"],
  ["focus", "Focus areas", "The three weakest topics, with Drill"],
  ["courses", "Your courses", "The learner's courses, with how ready they are"],
  ["session", "Next study session", "From the timetable, or an invitation to plan the week"],
  ["more", "More for you", "Career tools, Helpers, Law, circles, invites and more, folded"],
];
export const HOME_IDS = HOME_SECTIONS.map(([id]) => id);
export const HOME_TYPES = [
  ["all", "Everyone"], ["secondary", "Secondary school"], ["university", "University"], ["tertiary", "Polytechnic / college"],
  ["professional", "Working"], ["both", "Working and studying"],
];
const TYPE_IDS = HOME_TYPES.map(([id]) => id);

/** One layout: every section once, in order, plus the ones switched off. Unknown ids are dropped; sections the saved
 * order doesn't name (added in a later version) go after it, in the app's order. */
export function cleanOne(x = {}) {
  const order = [...new Set((Array.isArray(x.order) ? x.order : []).filter((id) => HOME_IDS.includes(id)))];
  for (const id of HOME_IDS) if (!order.includes(id)) order.push(id);
  const off = [...new Set((Array.isArray(x.off) ? x.off : []).filter((id) => HOME_IDS.includes(id)))];
  return { order, off };
}
/** The whole setting: { all: layout, secondary?: layout, … }. A learner type without its own follows "all". */
export function cleanHomeLayout(input = {}) {
  const out = { all: cleanOne(input?.all) };
  for (const t of TYPE_IDS.slice(1)) if (input?.[t]) out[t] = cleanOne(input[t]);
  return out;
}
/** The layout for a learner type ("" when they haven't said yet). */
export const homeFor = (layout, type) => cleanOne((type && layout?.[type]) || layout?.all);
