// v2.30 Medical Desk tools, built after comparing the leading medical apps (see the Medical Desk section of README.md):
//   symptomCheck  a structured symptom assessment (like Ada, Infermedica/Symptomate, K Health)
//   labs          lab results explained value by value (like Lab Tests Online), from text or an uploaded report
//   nursing       care plans, SBAR handover, vital-sign ranges and nursing drug calculations (like Nursing Central)
//   calculators   clinical calculators (like MDCalc): BMI, BP category, eGFR, pregnancy dates, MAP, GCS, IBW, BMR
//   readings      a personal log of blood pressure, sugar, weight and temperature with trends (like Medisafe)
//   knownInteractions  a small offline table of well-established major drug interactions, shown before the AI answers
// Everything is general information or decision support; nothing replaces a clinician.
import { h, icon, toast } from "../ui.js";
import { api } from "../api.js";
import { exportButton } from "../export.js";
import { assessDoc, labsDoc, careplanDoc, sbarDoc } from "./healthDoc.js";
const pdf = (make) => exportButton(make, { label: "Save as PDF", only: "pdf" }); // v2.31 every result can be saved

const rd = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const num = (el) => { const v = Number(String(el.value).replace(",", ".")); return Number.isFinite(v) ? v : NaN; };
const r1 = (v, d = 1) => (Number.isFinite(v) ? Number(v.toFixed(d)).toLocaleString("en-NG") : "—");
const URG = { emergency: ["Emergency", "em"], urgent: ["Urgent: same day", "ur"], soon: ["See someone soon", "so"], routine: ["Routine visit", "ro"], info: ["Information", "in"] };
const list = (title, arr, cls = "") => (arr?.length ? h("div", { class: "hd-blk " + cls }, h("b", null, title), h("ul", null, arr.map((x) => h("li", null, x)))) : null);
const working = (t) => h("p", { class: "hd-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), " ", t);
const field = (label, el, hint) => h("label", { class: "field" }, h("span", null, label), el, hint ? h("small", { class: "muted" }, hint) : null);

/* ---------- Symptom check ---------- */
const AREAS = ["Head", "Eyes, ears, nose or throat", "Chest", "Belly (abdomen)", "Back", "Arms or legs", "Skin", "Urine or private parts", "Whole body / general", "Mind and mood"];
const ALSO = ["Fever", "Chills or sweats", "Headache", "Cough", "Shortness of breath", "Chest pain", "Vomiting", "Diarrhoea", "Belly pain", "Rash", "Dizziness", "Weakness", "Loss of appetite", "Weight loss", "Painful urination", "Bleeding", "Swelling", "Joint pain", "Yellow eyes", "Confusion", "Fits (seizure)", "Very sleepy", "Neck stiffness", "Unusual tiredness"];
export function symptomCheck({ st, profile, emergencyCard, onConsult }) {
  const p = profile();
  const forWho = h("select", { class: "input" }, ["Myself", "My child", "Someone else"].map((x) => h("option", null, x)));
  const age = h("input", { class: "input", type: "number", min: 0, max: 120, value: p.age || "", inputmode: "numeric" });
  const sex = h("select", { class: "input" }, [["", "Prefer not to say"], ["female", "Female"], ["male", "Male"]].map(([v, n]) => h("option", { value: v, selected: v === (p.sex || "") }, n)));
  const preg = h("input", { type: "checkbox", checked: !!p.pregnant });
  const mainQ = h("input", { class: "input", maxlength: 300, placeholder: "e.g. fever and headache, pain when passing urine, a rash on the arms" });
  const area = h("select", { class: "input" }, h("option", { value: "" }, "Choose (optional)"), ...AREAS.map((x) => h("option", null, x)));
  const duration = h("select", { class: "input" }, ["Less than a day", "1 to 3 days", "4 to 7 days", "1 to 4 weeks", "More than a month", "It comes and goes"].map((x) => h("option", null, x)));
  const onset = h("select", { class: "input" }, ["Gradually", "Suddenly"].map((x) => h("option", null, x)));
  const sev = h("input", { type: "range", min: 1, max: 10, value: 5, class: "hd-range", "aria-label": "How bad, 1 to 10" }), sevOut = h("b", null, "5 / 10");
  sev.addEventListener("input", () => { sevOut.textContent = `${sev.value} / 10`; });
  const picked = new Set();
  const also = h("div", { class: "hd-chips" }, ALSO.map((x) => { const b = h("button", { type: "button", class: "chip", "aria-pressed": "false" }, x); b.onclick = () => { if (picked.has(x)) picked.delete(x); else picked.add(x); b.setAttribute("aria-pressed", String(picked.has(x))); b.classList.toggle("on", picked.has(x)); }; return b; }));
  const hist = h("input", { class: "input", maxlength: 600, value: p.conditions || "", placeholder: "Long-term conditions, e.g. sickle cell, asthma, diabetes (optional)" });
  const meds = h("input", { class: "input", maxlength: 300, value: p.meds || "", placeholder: "Medicines taken now or already tried (optional)" });
  const notes = h("textarea", { class: "input", rows: 2, maxlength: 800, placeholder: "Anything else: travel, contact with a sick person, what makes it better or worse (optional)" });
  const out = h("div", { class: "hd-medout", "aria-live": "polite" });
  const go = h("button", { class: "btn big", type: "button", disabled: !st.ai }, icon("stethoscope"), st.ai ? "Check my symptoms" : "AI is off");
  go.onclick = async () => {
    if (!mainQ.value.trim()) return toast("Say what the main problem is.");
    go.disabled = true; out.replaceChildren(working("Simrah is weighing your answers…"));
    try {
      const r = await api.post("/api/health-desk/assess", { forWho: forWho.value, age: age.value, sex: sex.value, pregnant: preg.checked, main: mainQ.value, area: area.value, duration: duration.value, onset: onset.value, severity: Number(sev.value), associated: [...picked], history: hist.value, meds: meds.value, notes: notes.value });
      const u = URG[r.urgency] || URG.soon;
      const LK = { "more likely": "hi", possible: "mid", "less likely": "lo" };
      out.replaceChildren(h("div", { class: "hd-reply" }, r.emergency ? emergencyCard(r.emergency) : null, h("span", { class: "hd-urg " + u[1] }, u[0]), r.headline ? h("p", { class: "hd-headline" }, r.headline) : null, r.summary ? h("p", null, r.summary) : null,
        r.conditions?.length ? h("div", { class: "hd-blk" }, h("b", null, "What it could be (not a diagnosis)"), h("div", { class: "hd-conds" }, r.conditions.map((c) => h("div", { class: "hd-cond " + (LK[c.likelihood] || "mid") }, h("div", { class: "hd-cond-top" }, h("b", null, c.name), h("span", null, c.likelihood)), c.why ? h("p", null, c.why) : null, c.whatToDo ? h("small", null, c.whatToDo) : null)))) : null,
        list("Warning signs in what you said", r.redFlagsPresent, "bad"), list("What you can do now", r.selfCare, "good"), list("Tests a clinic may do", r.tests), list("Go to hospital now if", r.watchFor, "bad"),
        r.seek?.who ? h("p", { class: "hd-seek" }, h("b", null, "See: "), `${r.seek.who}${r.seek.when && r.seek.when !== "none" ? `, ${r.seek.when}` : ""}`) : null,
        r.askNext?.length ? h("div", { class: "hd-ask" }, h("small", null, "Simrah could advise better if you answer:"), h("div", { class: "hd-chips" }, r.askNext.map((q) => h("button", { type: "button", class: "chip", onclick: () => onConsult(`${mainQ.value}. ${q}`) }, q)))) : null,
        h("div", { class: "row wrap" }, h("button", { class: "btn soft small", type: "button", onclick: () => onConsult(`I did a symptom check: ${mainQ.value} for ${duration.value.toLowerCase()}, ${sev.value}/10${picked.size ? `, also ${[...picked].join(", ").toLowerCase()}` : ""}. Simrah said it could be ${r.conditions.map((c) => c.name).join(", ")}. What should I do next?`) }, icon("chat"), "Talk it through with Simrah"), pdf(() => assessDoc(r, { main: mainQ.value, duration: duration.value, severity: sev.value })))));
    } catch (e) { out.replaceChildren(h("p", { class: "notice" }, e.message)); } finally { go.disabled = !st.ai; }
  };
  return h("div", { class: "hd-consult" }, h("p", { class: "hd-lead" }, "Answer a few questions, like you would at a clinic. Simrah weighs them and tells you how urgent it looks, what it could be, and what to do."),
    h("div", { class: "hd-two" }, field("This is for", forWho), field("Age", age)), h("div", { class: "hd-two" }, field("Sex", sex), h("label", { class: "tdl-check hd-preg" }, preg, h("span", null, "Pregnant or breastfeeding"))),
    field("The main problem", mainQ), h("div", { class: "hd-two" }, field("Where in the body", area), field("Since when", duration)),
    h("div", { class: "hd-two" }, field("It started", onset), h("div", { class: "field" }, h("span", null, "How bad is it? "), sev, sevOut)),
    h("div", { class: "field" }, h("span", null, "Anything else? Tap all that apply"), also), field("Health background", hist), field("Medicines", meds), field("Other details", notes), go, out);
}

/* ---------- Lab results ---------- */
export function labs({ st, profile }) {
  const p = profile();
  const text = h("textarea", { class: "input", rows: 7, maxlength: 30000, placeholder: "Paste the results, or upload the lab report (PDF, Word or text). For example:\nHaemoglobin 9.8 g/dL (12.0 to 15.5)\nWBC 13.2 x10^9/L (4.0 to 11.0)\nFasting glucose 7.4 mmol/L" });
  const up = h("span"); import("../research/fileText.js").then(({ uploadInto }) => up.append(uploadInto(h, icon, toast, text, { label: "Upload the report", multiple: false })));
  const age = h("input", { class: "input", type: "number", min: 0, max: 120, value: p.age || "" }), sex = h("select", { class: "input" }, [["", "Prefer not to say"], ["female", "Female"], ["male", "Male"]].map(([v, n]) => h("option", { value: v, selected: v === (p.sex || "") }, n)));
  const why = h("input", { class: "input", maxlength: 300, placeholder: "Why was the test done? (optional) e.g. routine check, tiredness" });
  const clin = h("input", { type: "checkbox" });
  const out = h("div", { class: "hd-medout", "aria-live": "polite" });
  const go = h("button", { class: "btn big", type: "button", disabled: !st.ai }, icon("droplet"), st.ai ? "Explain my results" : "AI is off");
  const FL = { high: ["High", "bad"], low: ["Low", "warn"], normal: ["Normal", "good"], critical: ["Critical", "crit"], unknown: ["—", ""] };
  go.onclick = async () => {
    if (text.value.trim().length < 8) return toast("Paste or upload the results first.");
    go.disabled = true; out.replaceChildren(working("Simrah is reading the report…"));
    try {
      const r = await api.post("/api/health-desk/labs", { text: text.value, age: age.value, sex: sex.value, context: why.value, clinician: clin.checked });
      const u = URG[r.urgency] || URG.info;
      out.replaceChildren(h("div", { class: "hd-reply" }, h("span", { class: "hd-urg " + u[1] }, u[0]), h("p", { class: "hd-headline" }, r.summary),
        r.results?.length ? h("div", { class: "hd-labtable", role: "table" }, h("div", { class: "hd-labrow head", role: "row" }, ...["Test", "Result", "Usual range", ""].map((x) => h("span", { role: "columnheader" }, x))),
          ...r.results.map((x) => h("div", { class: "hd-labrow " + (FL[x.flag]?.[1] || ""), role: "row" }, h("span", { role: "cell" }, h("b", null, x.test), x.meaning ? h("small", null, x.meaning) : null), h("span", { role: "cell" }, `${x.value} ${x.unit}`.trim()), h("span", { role: "cell" }, x.range || "—"), h("span", { role: "cell", class: "hd-flag" }, FL[x.flag]?.[0] || "—")))) : null,
        list("What the results together may suggest", r.patterns), list("Next steps", r.nextSteps, "good"), list("Questions to ask your doctor", r.questionsForDoctor),
        h("p", { class: "hd-note" }, "Ranges differ between laboratories; the one printed on your report is the one that counts. Only your clinician can interpret results with your history."), h("div", { class: "row wrap" }, pdf(() => labsDoc(r)))));
    } catch (e) { out.replaceChildren(h("p", { class: "notice" }, e.message)); } finally { go.disabled = !st.ai; }
  };
  return h("div", { class: "hd-consult" }, h("p", { class: "hd-lead" }, "Understand a blood test, urine test or any lab report: each value against its usual range, what stands out, and what to ask."),
    h("div", { class: "rs-field-top" }, h("span", null, "Your results"), up), text, h("div", { class: "hd-two" }, field("Age", age), field("Sex", sex)), field("Context", why),
    h("label", { class: "tdl-check" }, clin, h("span", null, "I'm a health professional (clinical detail)")), go, out);
}

/* ---------- Nursing ---------- */
const VITALS = [["Newborn (0 to 1 month)", "100–180", "30–60", "60–90", "36.5–37.5"], ["Infant (1 to 12 months)", "100–160", "30–53", "72–104", "36.5–37.5"], ["Toddler (1 to 2 years)", "98–140", "22–37", "86–106", "36.5–37.5"], ["Pre-school (3 to 5 years)", "80–120", "20–28", "89–112", "36.5–37.5"], ["School age (6 to 11 years)", "75–118", "18–25", "97–115", "36.5–37.5"], ["Adolescent (12 to 15 years)", "60–100", "12–20", "110–131", "36.1–37.2"], ["Adult", "60–100", "12–20", "90–120 (below 120)", "36.1–37.2"]];
export function nursing({ st }) {
  const seg = h("div", { class: "rx-switch hd-sub", role: "tablist" }), pane = h("div");
  let sub = "plan";
  const SUBS = [["plan", "Care plan"], ["sbar", "SBAR handover"], ["calc", "Drug and drip calculations"], ["vitals", "Normal vital signs"]];
  const drawSeg = () => seg.replaceChildren(...SUBS.map(([k, l]) => h("button", { type: "button", role: "tab", "aria-selected": String(sub === k), class: sub === k ? "on" : "", onclick: () => { sub = k; drawSeg(); draw(); } }, l)));
  const draw = () => pane.replaceChildren({ plan: carePlan, sbar, calc: nurseCalc, vitals }[sub]());
  function carePlan() {
    const problem = h("input", { class: "input", maxlength: 400, placeholder: "e.g. post-operative appendicectomy, pneumonia, sickle cell crisis, diabetic foot ulcer" });
    const age = h("input", { class: "input", type: "number", min: 0, max: 120 }), sex = h("select", { class: "input" }, [["", "—"], ["female", "Female"], ["male", "Male"]].map(([v, n]) => h("option", { value: v }, n)));
    const findings = h("textarea", { class: "input", rows: 4, maxlength: 1500, placeholder: "Assessment findings: vitals, pain score, wound, intake and output, mobility, mood…" });
    const setting = h("select", { class: "input" }, ["Ward", "Intensive care", "Emergency", "Community / home", "Maternity", "Paediatrics", "Mental health"].map((x) => h("option", null, x)));
    const out = h("div", { class: "hd-medout" }), go = h("button", { class: "btn", type: "button", disabled: !st.ai }, icon("clipboard"), "Write the care plan");
    go.onclick = async () => { if (!problem.value.trim()) return toast("Say the condition or problem."); go.disabled = true; out.replaceChildren(working("Simrah is writing the care plan…"));
      try { const r = await api.post("/api/health-desk/careplan", { problem: problem.value, age: age.value, sex: sex.value, findings: findings.value, setting: setting.value });
        out.replaceChildren(h("div", { class: "hd-reply" }, list("Priorities", r.priorities), ...r.diagnoses.map((d, i) => h("section", { class: "hd-drug" }, h("h4", null, `${i + 1}. ${d.diagnosis}`), d.relatedTo ? h("p", null, h("b", null, "Related to: "), d.relatedTo) : null, d.evidencedBy ? h("p", null, h("b", null, "Evidenced by: "), d.evidencedBy) : null, list("Goals", d.goals, "good"),
          d.interventions?.length ? h("div", { class: "hd-blk" }, h("b", null, "Interventions and rationale"), h("ol", null, d.interventions.map((x) => h("li", null, x.action, x.rationale ? h("small", null, ` · ${x.rationale}`) : null)))) : null, d.evaluation ? h("p", null, h("b", null, "Evaluation: "), d.evaluation) : null)),
          list("Monitoring", r.monitoring), list("Patient and family teaching", r.education, "good"), list("Call the doctor if", r.escalate, "bad"), h("div", { class: "row wrap" }, pdf(() => careplanDoc(r, problem.value)))));
      } catch (e) { out.replaceChildren(h("p", { class: "notice" }, e.message)); } finally { go.disabled = !st.ai; } };
    return h("div", { class: "stack" }, field("Condition or problem", problem), h("div", { class: "hd-two" }, field("Age", age), field("Sex", sex)), field("Assessment findings", findings), field("Setting", setting), go, out);
  }
  function sbar() {
    const notes = h("textarea", { class: "input", rows: 6, maxlength: 4000, placeholder: "Your rough notes about the patient: who, why admitted, what happened this shift, vitals, what you are worried about, what you need…" });
    const out = h("div", { class: "hd-medout" }), go = h("button", { class: "btn", type: "button", disabled: !st.ai }, icon("send"), "Make the SBAR handover");
    go.onclick = async () => { go.disabled = true; out.replaceChildren(working("Preparing the handover…"));
      try { const r = await api.post("/api/health-desk/sbar", { notes: notes.value }); const text = `S: ${r.situation}\n\nB: ${r.background}\n\nA: ${r.assessment}\n\nR: ${r.recommendation}`;
        out.replaceChildren(h("div", { class: "hd-sbar" }, ...[["S", "Situation", r.situation], ["B", "Background", r.background], ["A", "Assessment", r.assessment], ["R", "Recommendation", r.recommendation]].map(([k, n, v]) => h("div", { class: "hd-sbar-row" }, h("span", { class: "hd-sbar-k" }, k), h("div", null, h("b", null, n), h("p", null, v))))),
          list("Missing from your notes", r.missing, "warn"), h("button", { class: "btn soft small", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(text); toast("Copied."); } catch { toast("Select the text to copy it."); } } }, icon("copy"), "Copy"), pdf(() => sbarDoc(r)));
      } catch (e) { out.replaceChildren(h("p", { class: "notice" }, e.message)); } finally { go.disabled = !st.ai; } };
    return h("div", { class: "stack" }, h("p", { class: "small muted" }, "Situation, Background, Assessment, Recommendation: the standard way to hand over or call a doctor."), notes, go, out);
  }
  function nurseCalc() {
    const res = (t) => h("p", { class: "hd-calc-out" }, t);
    // Drip rate
    const vol = h("input", { class: "input", type: "number", min: 0, placeholder: "mL" }), hrs = h("input", { class: "input", type: "number", min: 0, step: "0.25", placeholder: "hours" }), df = h("select", { class: "input" }, [["20", "20 drops/mL (adult giving set)"], ["15", "15 drops/mL"], ["10", "10 drops/mL (blood set)"], ["60", "60 drops/mL (micro-drip)"]].map(([v, l]) => h("option", { value: v }, l))), o1 = res("");
    const c1 = () => { const v = num(vol), t = num(hrs) * 60, d = Number(df.value); o1.textContent = v > 0 && t > 0 ? `${r1(v * d / t, 0)} drops a minute · ${r1(v / (t / 60), 1)} mL an hour (pump)` : "Enter the volume and time."; };
    [vol, hrs, df].forEach((x) => x.addEventListener("input", c1)); c1();
    // Dose from stock
    const want = h("input", { class: "input", type: "number", min: 0, placeholder: "dose ordered (e.g. mg)" }), have = h("input", { class: "input", type: "number", min: 0, placeholder: "strength in stock (same unit)" }), per = h("input", { class: "input", type: "number", min: 0, placeholder: "volume or tablets it comes in" }), o2 = res("");
    const c2 = () => { const w = num(want), hv = num(have), q = num(per); o2.textContent = w > 0 && hv > 0 && q > 0 ? `Give ${r1(w / hv * q, 2)} (mL or tablets) = ordered ÷ stock × quantity` : "Desired ÷ have × quantity."; };
    [want, have, per].forEach((x) => x.addEventListener("input", c2)); c2();
    // Dose by weight
    const kg = h("input", { class: "input", type: "number", min: 0, placeholder: "weight (kg)" }), mgkg = h("input", { class: "input", type: "number", min: 0, step: "0.01", placeholder: "dose per kg (mg/kg)" }), times = h("input", { class: "input", type: "number", min: 1, value: 1, placeholder: "doses a day" }), o3 = res("");
    const c3 = () => { const w = num(kg), d = num(mgkg), n = num(times) || 1; o3.textContent = w > 0 && d > 0 ? `${r1(w * d, 1)} mg per dose${n > 1 ? ` · ${r1(w * d * n, 1)} mg a day in ${n} doses` : ""}. Check against the maximum dose.` : "Weight × dose per kg."; };
    [kg, mgkg, times].forEach((x) => x.addEventListener("input", c3)); c3();
    // Maintenance fluids (Holliday-Segar 4-2-1)
    const fkg = h("input", { class: "input", type: "number", min: 0, placeholder: "weight (kg)" }), o4 = res("");
    const c4 = () => { const w = num(fkg); if (!(w > 0)) { o4.textContent = "4 mL/kg/h for the first 10 kg, 2 for the next 10, 1 for each kg after."; return; } const rate = w <= 10 ? 4 * w : w <= 20 ? 40 + 2 * (w - 10) : 60 + (w - 20); o4.textContent = `${r1(rate, 0)} mL an hour · ${r1(rate * 24, 0)} mL a day (Holliday-Segar)`; };
    fkg.addEventListener("input", c4); c4();
    const card = (t, ...kids) => h("section", { class: "hd-calc" }, h("h4", null, t), ...kids);
    return h("div", { class: "stack" }, h("p", { class: "hd-note" }, "For trained health workers. Double-check every calculation, follow your local protocol and the prescription, and have a second nurse check high-risk medicines."),
      card("IV drip rate", h("div", { class: "hd-two" }, vol, hrs), df, o1), card("Dose from stock (desired ÷ have × quantity)", want, have, per, o2), card("Dose by body weight", h("div", { class: "hd-two" }, kg, mgkg), times, o3), card("Maintenance fluids", fkg, o4));
  }
  function vitals() {
    return h("div", { class: "stack" }, h("p", { class: "small muted" }, "Typical resting ranges. Local charts and early-warning scores (such as NEWS2 or PEWS) take priority."),
      h("div", { class: "hd-labtable vit", role: "table" }, h("div", { class: "hd-labrow head", role: "row" }, ...["Age", "Heart rate", "Breaths / min", "Systolic BP", "Temp °C"].map((x) => h("span", { role: "columnheader" }, x))),
        ...VITALS.map((r) => h("div", { class: "hd-labrow", role: "row" }, ...r.map((x, i) => h("span", { role: "cell" }, i ? x : h("b", null, x)))))),
      h("p", { class: "small muted" }, "Oxygen saturation: 95 to 100% for most people (88 to 92% may be the target in some lung diseases, as prescribed). Adult blood pressure: below 120/80 is normal; 140/90 or higher is high."));
  }
  drawSeg(); draw();
  return h("div", { class: "hd-consult" }, h("p", { class: "hd-lead" }, "Tools for nurses and midwives: care plans, handovers, calculations and normal values."), seg, pane);
}

/* ---------- Clinical calculators ---------- */
export function calculators() {
  const card = (t, sub, ...kids) => h("section", { class: "hd-calc" }, h("h4", null, t), sub ? h("small", { class: "muted" }, sub) : null, ...kids);
  const out = () => h("p", { class: "hd-calc-out" });
  const inp = (ph, step = "any") => h("input", { class: "input", type: "number", min: 0, step, placeholder: ph, inputmode: "decimal" });
  const sexSel = () => h("select", { class: "input" }, [["female", "Female"], ["male", "Male"]].map(([v, l]) => h("option", { value: v }, l)));
  const wire = (els, fn) => { els.forEach((x) => x.addEventListener("input", fn)); fn(); };
  // BMI
  const w = inp("weight (kg)"), ht = inp("height (cm)"), o1 = out();
  wire([w, ht], () => { const b = Math.round(num(w) / (num(ht) / 100) ** 2 * 10) / 10; /* the category follows the number shown */ o1.textContent = b > 0 && b < 200 ? `BMI ${r1(b)} · ${b < 18.5 ? "underweight" : b < 25 ? "healthy weight" : b < 30 ? "overweight" : b < 35 ? "obesity class 1" : b < 40 ? "obesity class 2" : "obesity class 3"} (WHO)` : "Enter weight and height."; });
  // BP
  const sys = inp("systolic (top)"), dia = inp("diastolic (bottom)"), o2 = out();
  wire([sys, dia], () => { const s = num(sys), d = num(dia); if (!(s > 0 && d > 0)) { o2.textContent = "Enter both numbers."; return; } const map = d + (s - d) / 3;
    const cat = s > 180 || d > 120 ? "Hypertensive crisis: get medical help now" : s >= 140 || d >= 90 ? "Stage 2 high blood pressure" : s >= 130 || d >= 80 ? "Stage 1 high blood pressure" : s >= 120 ? "Elevated" : s < 90 || d < 60 ? "Low blood pressure" : "Normal";
    o2.textContent = `${cat} · mean arterial pressure ${r1(map, 0)} mmHg`; o2.classList.toggle("bad", /crisis|Stage 2/.test(cat)); });
  // eGFR CKD-EPI 2021
  const cr = inp("creatinine"), unit = h("select", { class: "input" }, [["umol", "µmol/L"], ["mgdl", "mg/dL"]].map(([v, l]) => h("option", { value: v }, l))), age = inp("age (years)", "1"), sx = sexSel(), o3 = out();
  wire([cr, unit, age, sx], () => { let s = num(cr); const a = num(age); if (!(s > 0 && a >= 18)) { o3.textContent = "Adults only: enter creatinine and age."; return; } if (unit.value === "umol") s /= 88.4; const f = sx.value === "female", k = f ? 0.7 : 0.9, al = f ? -0.241 : -0.302;
    const e = 142 * Math.min(s / k, 1) ** al * Math.max(s / k, 1) ** -1.2 * 0.9938 ** a * (f ? 1.012 : 1);
    o3.textContent = `eGFR ${r1(e, 0)} mL/min/1.73m² · ${e >= 90 ? "G1 normal or high" : e >= 60 ? "G2 mildly decreased" : e >= 45 ? "G3a mild to moderate" : e >= 30 ? "G3b moderate to severe" : e >= 15 ? "G4 severely decreased" : "G5 kidney failure"} (CKD-EPI 2021)`; });
  // Pregnancy
  const lmp = h("input", { class: "input", type: "date", max: new Date().toISOString().slice(0, 10) }), o4 = out();
  wire([lmp], () => { const t = Date.parse(lmp.value); if (!Number.isFinite(t)) { o4.textContent = "Choose the first day of the last period."; return; } const days = Math.floor((Date.now() - t) / 864e5), edd = new Date(t + 280 * 864e5);
    o4.textContent = days < 0 || days > 300 ? "Check the date." : `${Math.floor(days / 7)} weeks ${days % 7} days pregnant · due about ${edd.toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })} (Naegele's rule; an early scan is more accurate)`; });
  // GCS
  const sel = (opts) => h("select", { class: "input" }, opts.map(([v, l]) => h("option", { value: v, selected: v === opts[0][0] }, `${v} · ${l}`)));
  const eye = sel([[4, "Opens spontaneously"], [3, "To voice"], [2, "To pain"], [1, "None"]]), verb = sel([[5, "Oriented"], [4, "Confused"], [3, "Inappropriate words"], [2, "Sounds only"], [1, "None"]]), mot = sel([[6, "Obeys commands"], [5, "Localises pain"], [4, "Withdraws from pain"], [3, "Abnormal flexion"], [2, "Extension"], [1, "None"]]), o5 = out();
  const g = () => { const t = Number(eye.value) + Number(verb.value) + Number(mot.value); o5.textContent = `GCS ${t} / 15 (E${eye.value} V${verb.value} M${mot.value}) · ${t >= 13 ? "mild" : t >= 9 ? "moderate" : "severe: protect the airway, get help"}`; o5.classList.toggle("bad", t <= 8); };
  [eye, verb, mot].forEach((x) => x.addEventListener("change", g)); g();
  // Ideal body weight and BMR
  const h2 = inp("height (cm)"), sx2 = sexSel(), w2 = inp("weight (kg)"), a2 = inp("age (years)", "1"), act = h("select", { class: "input" }, [["1.2", "Little exercise"], ["1.375", "Light (1 to 3 days a week)"], ["1.55", "Moderate (3 to 5 days)"], ["1.725", "Very active"]].map(([v, l]) => h("option", { value: v }, l))), o6 = out();
  wire([h2, sx2, w2, a2, act], () => { const hc = num(h2), f = sx2.value === "female", inch = hc / 2.54; if (!(hc > 100)) { o6.textContent = "Enter height (and weight and age for daily calories)."; return; }
    const ibw = (f ? 45.5 : 50) + 2.3 * Math.max(0, inch - 60), wt = num(w2), ag = num(a2);
    const bmr = wt > 0 && ag > 0 ? 10 * wt + 6.25 * hc - 5 * ag + (f ? -161 : 5) : NaN;
    o6.textContent = `Ideal body weight ${r1(ibw)} kg (Devine)${Number.isFinite(bmr) ? ` · resting energy ${r1(bmr, 0)} kcal/day · about ${r1(bmr * Number(act.value), 0)} kcal/day with your activity (Mifflin-St Jeor)` : ""}`; });
  // Waist-to-height
  const wa = inp("waist (cm)"), h3 = inp("height (cm)"), o7 = out();
  wire([wa, h3], () => { const r = num(wa) / num(h3); o7.textContent = r > 0 && r < 2 ? `Waist-to-height ratio ${r1(r, 2)} · ${r >= 0.6 ? "high risk" : r >= 0.5 ? "increased risk" : "healthy"} (keep your waist under half your height)` : "Enter waist and height."; });
  return h("div", { class: "hd-consult" }, h("p", { class: "hd-lead" }, "Exact calculations, worked out on your phone. They work offline and use no AI."),
    h("div", { class: "hd-calcs" },
      card("Body mass index (BMI)", null, h("div", { class: "hd-two" }, w, ht), o1),
      card("Blood pressure", "Category (ACC/AHA) and mean arterial pressure", h("div", { class: "hd-two" }, sys, dia), o2),
      card("Kidney function (eGFR)", "CKD-EPI 2021, adults", h("div", { class: "hd-two" }, cr, unit), h("div", { class: "hd-two" }, age, sx), o3),
      card("Pregnancy due date", "From the first day of the last period", lmp, o4),
      card("Glasgow Coma Scale", null, eye, verb, mot, o5),
      card("Ideal weight and daily calories", null, h("div", { class: "hd-two" }, h2, sx2), h("div", { class: "hd-two" }, w2, a2), act, o6),
      card("Waist-to-height ratio", null, h("div", { class: "hd-two" }, wa, h3), o7)),
    h("p", { class: "hd-note" }, "Calculators support, never replace, clinical judgement."));
}

/* ---------- My readings (blood pressure, sugar, weight, temperature) ---------- */
const RKEY = "simrah.health.readings.v1";
const KINDS = { bp: ["Blood pressure", "mmHg", "e.g. 128/84"], sugar: ["Blood sugar", "mmol/L", "e.g. 5.6"], weight: ["Weight", "kg", "e.g. 72.5"], temp: ["Temperature", "°C", "e.g. 37.2"], pulse: ["Pulse", "beats/min", "e.g. 76"] };
export function readings() {
  const all = () => { const v = rd(RKEY, []); return Array.isArray(v) ? v : []; };
  const kind = h("select", { class: "input" }, Object.entries(KINDS).map(([k, [l]]) => h("option", { value: k }, l)));
  const val = h("input", { class: "input", maxlength: 12, placeholder: KINDS.bp[2] }), note = h("input", { class: "input", maxlength: 80, placeholder: "Note (optional), e.g. after breakfast" });
  kind.addEventListener("change", () => { val.placeholder = KINDS[kind.value][2]; draw(); });
  const box = h("div", { class: "hd-readings" });
  const parse = (k, v) => (k === "bp" ? (/^(\d{2,3})\s*\/\s*(\d{2,3})$/.exec(v) ? v.replace(/\s+/g, "") : null) : Number.isFinite(Number(v)) && Number(v) > 0 ? String(Number(v)) : null);
  const flag = (k, v) => { if (k === "bp") { const [s, d] = v.split("/").map(Number); return s >= 180 || d >= 120 ? "bad" : s >= 140 || d >= 90 ? "warn" : s < 90 ? "warn" : "good"; } const n = Number(v); if (k === "sugar") return n < 4 ? "bad" : n > 11 ? "bad" : n > 7 ? "warn" : "good"; if (k === "temp") return n >= 39 || n < 35 ? "bad" : n >= 37.8 ? "warn" : "good"; if (k === "pulse") return n > 120 || n < 45 ? "bad" : n > 100 || n < 55 ? "warn" : "good"; return ""; };
  const add = h("button", { class: "btn", type: "button" }, icon("plus"), "Add reading");
  add.onclick = () => { const v = parse(kind.value, val.value.trim()); if (!v) return toast(kind.value === "bp" ? "Write it like 128/84." : "Enter a number."); const l = all(); l.unshift({ k: kind.value, v, n: note.value.trim().slice(0, 80), at: Date.now() }); if (wr(RKEY, l.slice(0, 500))) { val.value = ""; note.value = ""; draw(); toast("Saved on this device."); } };
  function spark(points) {
    if (points.length < 2) return null;
    const W = 300, H = 70, min = Math.min(...points), max = Math.max(...points), span = max - min || 1;
    const d = points.map((p, i) => `${i ? "L" : "M"}${(i / (points.length - 1)) * W},${H - 6 - ((p - min) / span) * (H - 12)}`).join(" ");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("class", "hd-spark"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", `Trend of the last ${points.length} readings, from ${points[0]} to ${points.at(-1)}`);
    const path = document.createElementNS(svg.namespaceURI, "path"); path.setAttribute("d", d); svg.append(path); return svg;
  }
  function draw() {
    const k = kind.value, mine = all().filter((x) => x.k === k);
    const pts = mine.slice(0, 20).reverse().map((x) => (k === "bp" ? Number(x.v.split("/")[0]) : Number(x.v)));
    box.replaceChildren(mine.length ? h("div", { class: "hd-blk" }, h("b", null, `${KINDS[k][0]} · last ${Math.min(20, mine.length)} readings${k === "bp" ? " (top number)" : ""}`), spark(pts)) : h("p", { class: "muted small" }, `No ${KINDS[k][0].toLowerCase()} readings yet.`),
      ...mine.slice(0, 30).map((x) => h("div", { class: "hd-read " + flag(k, x.v) }, h("b", null, `${x.v} ${KINDS[k][1]}`), h("small", null, `${new Date(x.at).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}${x.n ? ` · ${x.n}` : ""}`),
        h("button", { class: "rs-icon-btn sm", type: "button", "aria-label": "Delete reading", onclick: () => { wr(RKEY, all().filter((y) => y.at !== x.at)); draw(); } }, icon("trash")))));
  }
  draw();
  return h("div", { class: "stack" }, h("h3", null, "My readings"), h("p", { class: "small muted" }, "Keep track of blood pressure, sugar, weight, temperature and pulse. Saved only on this device; show the list to your doctor or nurse."),
    h("div", { class: "hd-two" }, kind, val), note, add, box);
}

/* ---------- Offline major interactions ---------- */
// Groups of names (generic and common brands in Nigeria), then well-established major interactions between groups.
const G = {
  warfarin: ["warfarin", "coumadin"], nsaid: ["ibuprofen", "diclofenac", "naproxen", "aspirin", "piroxicam", "indomethacin", "ketoprofen", "meloxicam", "celecoxib", "mefenamic", "brufen", "voltaren", "cataflam"],
  azole: ["fluconazole", "ketoconazole", "itraconazole", "metronidazole", "flagyl", "ciprofloxacin", "cipro"], ace: ["lisinopril", "enalapril", "ramipril", "captopril", "perindopril", "losartan", "valsartan", "telmisartan", "irbesartan"],
  kspare: ["spironolactone", "amiloride", "potassium", "aldactone", "moduretic"], pde5: ["sildenafil", "tadalafil", "vardenafil", "viagra", "cialis"], nitrate: ["nitroglycerin", "glyceryl trinitrate", "gtn", "isosorbide"],
  ssri: ["fluoxetine", "sertraline", "paroxetine", "citalopram", "escitalopram", "amitriptyline", "clomipramine"], sero: ["tramadol", "tramal", "linezolid", "selegiline", "phenelzine", "tranylcypromine", "sumatriptan"],
  mtx: ["methotrexate"], tmp: ["trimethoprim", "co-trimoxazole", "cotrimoxazole", "septrin", "bactrim"], statin: ["simvastatin", "atorvastatin", "lovastatin"], macro: ["clarithromycin", "erythromycin", "ketoconazole", "itraconazole"],
  lithium: ["lithium"], digoxin: ["digoxin", "lanoxin"], amio: ["amiodarone", "verapamil", "clarithromycin"], rif: ["rifampicin", "rifampin"], hormonal: ["combined pill", "oral contraceptive", "levonorgestrel", "ethinylestradiol", "postinor", "microgynon", "implant", "jadelle", "implanon"],
  alcohol: ["alcohol", "beer", "wine"], metro: ["metronidazole", "flagyl", "tinidazole"], para: ["paracetamol", "acetaminophen", "panadol", "emzor", "boska", "panadol extra", "paracetamol caffeine"], clopi: ["clopidogrel", "plavix"], ppi: ["omeprazole", "esomeprazole"],
  benzo: ["diazepam", "lorazepam", "alprazolam", "bromazepam", "valium"], opioid: ["tramadol", "codeine", "morphine", "pentazocine", "pethidine", "fentanyl"], quinine: ["quinine"], qt: ["haloperidol", "chlorpromazine", "ondansetron", "azithromycin", "erythromycin", "levofloxacin", "moxifloxacin", "amiodarone"],
};
const PAIRS = [
  ["warfarin", "nsaid", "Major: much higher risk of serious bleeding."], ["warfarin", "azole", "Major: these raise warfarin levels; risk of serious bleeding. The INR needs close checking."],
  ["ace", "kspare", "Major: potassium can rise to dangerous levels (heart rhythm problems)."], ["pde5", "nitrate", "Major: severe, possibly fatal drop in blood pressure. Never take together."],
  ["ssri", "sero", "Major: risk of serotonin syndrome (agitation, fever, shaking, fast heartbeat); tramadol also raises seizure risk."], ["mtx", "tmp", "Major: methotrexate toxicity (bone marrow suppression)."], ["mtx", "nsaid", "Major: methotrexate levels can rise; risk of toxicity."],
  ["statin", "macro", "Major: high statin levels; risk of severe muscle damage (rhabdomyolysis)."], ["lithium", "nsaid", "Major: lithium levels rise; risk of toxicity."], ["lithium", "ace", "Major: lithium levels rise; risk of toxicity."],
  ["digoxin", "amio", "Major: digoxin levels rise; risk of toxicity and slow heart rhythm."], ["rif", "hormonal", "Major: the contraceptive may fail. Use another method during and for 28 days after rifampicin."],
  ["alcohol", "metro", "Major: severe vomiting, flushing and fast heartbeat. Avoid alcohol during and for 3 days after."], ["benzo", "opioid", "Major: dangerous drowsiness and slowed breathing."], ["benzo", "alcohol", "Major: dangerous drowsiness and slowed breathing."], ["opioid", "alcohol", "Major: dangerous drowsiness and slowed breathing."],
  ["clopi", "ppi", "Moderate: omeprazole and esomeprazole can weaken clopidogrel; pantoprazole is usually preferred."], ["nsaid", "nsaid", "Moderate to major: two anti-inflammatory painkillers together raise the risk of stomach bleeding and kidney injury."],
  ["para", "para", "Major: more than one product containing paracetamol can lead to an overdose that damages the liver. Count the total from every product."], ["qt", "qt", "Major: two medicines that prolong the QT interval can cause a dangerous heart rhythm."], ["quinine", "qt", "Major: quinine with other QT-prolonging medicines can cause a dangerous heart rhythm."],
];
export function knownInteractions(text) {
  const names = String(text || "").toLowerCase().split(/[,\n;+]|\band\b/).map((x) => x.trim()).filter((x) => x.length > 1);
  const groupsOf = (n) => Object.entries(G).filter(([, ws]) => ws.some((w) => n.includes(w))).map(([g]) => g);
  const tagged = names.map((n) => ({ n, g: groupsOf(n) }));
  const found = [];
  for (let i = 0; i < tagged.length; i++) for (let j = i + 1; j < tagged.length; j++) for (const [a, b, note] of PAIRS) {
    if ((tagged[i].g.includes(a) && tagged[j].g.includes(b)) || (tagged[i].g.includes(b) && tagged[j].g.includes(a))) {
      const key = `${tagged[i].n}|${tagged[j].n}|${note}`; if (!found.some((f) => f.key === key)) found.push({ key, between: [tagged[i].n, tagged[j].n], note });
    }
  }
  return found;
}
