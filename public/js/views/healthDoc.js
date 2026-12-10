// Builds PDF/Word/copy documents for the Health Desk (consultations and medicine checks) for the app's export dialog.
import { heading, para } from "../export.js";

const URG = { emergency: "EMERGENCY", urgent: "Urgent: same day", soon: "See someone soon", routine: "Routine visit", info: "Information" };
const li = (text) => ({ t: "li", runs: [{ text: String(text ?? "") }], ordered: false, n: 0, depth: 0 });
const bold = (label, text) => ({ t: "p", runs: [{ text: `${label} `, b: true }, { text: String(text ?? "") }] });
const list = (title, arr) => (arr?.length ? [heading(title, 3), ...arr.map(li)] : []);
const DISCLAIMER = "This is general health information from Simrah, an AI. It is not a diagnosis, prescription or medical advice, and it does not replace a doctor, nurse or pharmacist. In an emergency call 112 or go to the nearest hospital.";

export function consultDoc(msgs, { title = "Health consultation", about = "", lens = "" } = {}) {
  const b = [para(`Prepared ${new Date().toLocaleString()}${lens ? ` · ${lens} view` : ""}`)];
  if (about) b.push(bold("About me:", about));
  b.push(para(DISCLAIMER, { tone: "quote" }));
  for (const m of msgs) {
    if (m.role === "user") { b.push({ t: "who", name: "Me" }, { t: "p", tone: "you", runs: [{ text: m.content }] }); continue; }
    b.push({ t: "who", name: "Simrah" });
    if (m.emergency) b.push(bold("EMERGENCY SIGNS:", m.emergency.reasons.join(", ")), ...m.emergency.advice.map(li));
    const r = m.reply;
    if (r) {
      b.push(bold(`${URG[r.urgency] || URG.info}.`, r.headline || ""));
      if (r.simple) b.push(bold("In simple words:", r.simple));
      if (r.answer) b.push(...String(r.answer).split(/\n+/).filter(Boolean).map((t) => para(t)));
      for (const d of r.details || []) b.push(heading(d.title, 3), ...String(d.text || "").split(/\n+/).filter(Boolean).map((t) => para(t)));
      if (r.differential?.length) b.push(heading("Differential diagnosis", 3), ...r.differential.map((x) => li(`${x.name} (${x.likelihood})${x.for ? `. For: ${x.for}` : ""}${x.against ? `. Against: ${x.against}` : ""}`)));
      b.push(...list("Investigations", r.investigations), ...list("Management", r.management));
      if (r.guidelines?.length) b.push(bold("Guidelines:", r.guidelines.join("; ")));
      if (r.terms?.length) b.push(heading("Words explained", 3), ...r.terms.map((t) => li(`${t.word}: ${t.meaning}`)));
      for (const v of r.views || []) b.push(bold(`${{ doctor: "Doctor", nurse: "Nurse", pharmacist: "Pharmacist" }[v.role] || v.role}:`, v.say));
      if (r.possibleCauses?.length) b.push(heading("Possible causes (not a diagnosis)", 3), ...r.possibleCauses.map((c) => li(`${c.name}${c.why ? `: ${c.why}` : ""}`)));
      b.push(...list("What to do now", r.doNow), ...list("Avoid", r.avoid));
      if (r.medicines?.length) b.push(heading("Medicines people commonly use", 3), ...r.medicines.map((x) => li(`${x.name}${x.use ? `: ${x.use}` : ""}${x.caution ? ` (Caution: ${x.caution})` : ""}`)));
      b.push(...list("Go to hospital now if", r.redFlags));
      if (r.seek?.who && r.seek.who !== "none needed") b.push(bold("See:", `${r.seek.who}${r.seek.when && r.seek.when !== "none" ? `, ${r.seek.when}` : ""}`));
    } else if (!m.emergency && m.content) b.push(para(m.content));
  }
  return { title, kind: "Simrah Medical Desk", blocks: b };
}

export function medicineDoc(r, { title = "Medicine check" } = {}) {
  const b = [para(`Prepared ${new Date().toLocaleString()}`), para(DISCLAIMER, { tone: "quote" })];
  if (r.summary) b.push(para(r.summary));
  for (const i of r.items || []) {
    b.push(heading(`${i.name}${i.kind ? ` (${i.kind})` : ""}`, 3));
    if (i.uses) b.push(bold("Used for:", i.uses)); if (i.howTaken) b.push(bold("How it is usually taken:", i.howTaken));
    b.push(...list("Common side effects", i.sideEffects), ...list("Get urgent help for", i.serious), ...list("Avoid or ask first if", i.avoidIf));
  }
  if (r.interactions?.length) b.push(heading("Interactions", 3), ...r.interactions.map((x) => li(`${(x.between || []).join(" + ")}: ${x.severity}. ${x.note}`)));
  b.push(...list("Questions to ask your pharmacist", r.askPharmacist));
  if (r.fakeCheck) b.push(para(r.fakeCheck));
  if (r.sources?.length) b.push(heading("Sources", 3), ...r.sources.map((s) => li(`${s.title || ""} ${s.url}`)));
  return { title, kind: "Simrah Medical Desk · medicines", blocks: b };
}

/* v2.31 PDFs for every Medical Desk tool */
const head = (title, kind) => ({ title, kind: `Simrah Medical Desk · ${kind}` });
export function assessDoc(r, input = {}) {
  const b = [para(`Prepared ${new Date().toLocaleString()}`), para(DISCLAIMER, { tone: "quote" })];
  if (input.main) b.push(bold("The problem:", `${input.main}${input.duration ? ` · ${input.duration}` : ""}${input.severity ? ` · ${input.severity}/10` : ""}`));
  if (r.emergency) b.push(bold("EMERGENCY SIGNS:", r.emergency.reasons.join(", ")), ...r.emergency.advice.map(li));
  b.push(bold(`${URG[r.urgency] || URG.soon}.`, r.headline || ""));
  if (r.summary) b.push(para(r.summary));
  if (r.conditions?.length) b.push(heading("What it could be (not a diagnosis)", 3), ...r.conditions.map((c) => li(`${c.name} (${c.likelihood})${c.why ? `: ${c.why}` : ""}${c.whatToDo ? `. ${c.whatToDo}` : ""}`)));
  b.push(...list("Warning signs in what you said", r.redFlagsPresent), ...list("What you can do now", r.selfCare), ...list("Tests a clinic may do", r.tests), ...list("Go to hospital now if", r.watchFor));
  if (r.seek?.who) b.push(bold("See:", `${r.seek.who}${r.seek.when ? `, ${r.seek.when}` : ""}`));
  return { ...head("Symptom check", "symptom check"), blocks: b };
}
export function labsDoc(r) {
  const b = [para(`Prepared ${new Date().toLocaleString()}`), para(DISCLAIMER, { tone: "quote" }), bold(`${URG[r.urgency] || URG.info}.`, r.summary || "")];
  if (r.results?.length) b.push(heading("Results", 3), ...r.results.map((x) => li(`${x.test}: ${x.value} ${x.unit} (usual ${x.range || "?"}) · ${String(x.flag).toUpperCase()}${x.meaning ? `. ${x.meaning}` : ""}`)));
  b.push(...list("What the results together may suggest", r.patterns), ...list("Next steps", r.nextSteps), ...list("Questions to ask your doctor", r.questionsForDoctor));
  return { ...head("Lab results explained", "lab results"), blocks: b };
}
export function careplanDoc(r, problem = "") {
  const b = [para(`Prepared ${new Date().toLocaleString()}`), para("Decision support for trained staff. Check against your local protocol.", { tone: "quote" })];
  if (problem) b.push(bold("Patient problem:", problem));
  b.push(...list("Priorities", r.priorities));
  (r.diagnoses || []).forEach((d, i) => { b.push(heading(`${i + 1}. ${d.diagnosis}`, 3)); if (d.relatedTo) b.push(bold("Related to:", d.relatedTo)); if (d.evidencedBy) b.push(bold("Evidenced by:", d.evidencedBy)); b.push(...list("Goals", d.goals)); if (d.interventions?.length) b.push(heading("Interventions and rationale", 3), ...d.interventions.map((x) => li(`${x.action}${x.rationale ? ` (${x.rationale})` : ""}`))); if (d.evaluation) b.push(bold("Evaluation:", d.evaluation)); });
  b.push(...list("Monitoring", r.monitoring), ...list("Patient and family teaching", r.education), ...list("Call the doctor if", r.escalate));
  return { ...head("Nursing care plan", "care plan"), blocks: b };
}
export function sbarDoc(r) {
  return { ...head("SBAR handover", "SBAR"), blocks: [para(`Prepared ${new Date().toLocaleString()}`), bold("S · Situation:", r.situation), bold("B · Background:", r.background), bold("A · Assessment:", r.assessment), bold("R · Recommendation:", r.recommendation), ...list("Missing from the notes", r.missing)] };
}