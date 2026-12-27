import { api } from "../api.js";
import { go, refreshUser, state } from "../main.js";
import { h, icon, scene, companionFace, toast, skeleton } from "../ui.js";
import { studyFields } from "./institution.js";
import { GENDERS, missingGender, missingProfile, okPhone } from "../profileRules.js";
import {makeLogo} from '../business/palette.js';
import { PRO_KEYS, PRO_TRACKS, TRACK_IDS, trackKeys, trackOf } from "../proTracks.js";
import { PATH_PROFILE_VERSION, pathwayForProfile } from "../proPathways.js";
import { phoneInput } from "../phoneInput.js";
import { needsApproval, requestMove, moveNotice } from "../profileMove.js";

/** Free-text "tags" input: Enter or comma adds a chip; click a chip to remove it. Suggestions are one-tap. */
function tags(initial = [], suggestions = [], placeholder = "Type and press Enter") {
  let list = [...initial];
  const wrap = h("div", { class: "tags" });
  const input = h("input", { class: "input", placeholder, maxlength: 60, "aria-label": placeholder });
  const chips = h("div", { class: "tag-list" });
  const sugg = h("div", { class: "tag-sugg" });
  const draw = () => {
    chips.replaceChildren(list.map((t) => h("button", { type: "button", class: "chip on", onclick: () => { list = list.filter((x) => x !== t); draw(); }, title: "Remove" }, t, icon("close"))));
    sugg.replaceChildren(suggestions.filter((s) => !list.includes(s)).slice(0, 8).map((s) => h("button", { type: "button", class: "chip", onclick: () => { list.push(s); draw(); } }, "+ " + s)));
  };
  const add = () => {
    const v = input.value.replace(/,/g, "").trim();
    if (v && !list.includes(v) && list.length < 8) list.push(v);
    input.value = "";
    draw();
  };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } });
  input.addEventListener("blur", add);
  draw();
  wrap.append(chips, input, sugg);
  return { el: wrap, get: () => (input.value.trim() && add(), list) };
}

const field = (label, control, hint) => h("label", { class: "field" }, h("span", null, label), control, hint ? h("small", { class: "muted" }, hint) : null);

const TYPES = [
  ["secondary", "school", "Secondary school", "JSS and SS subjects from the Nigerian curriculum, with BECE, WAEC, NECO and JAMB preparation. IJMB has a dedicated section."],
  ["higher", "cap", "University, polytechnic or college", "University, polytechnic, college of education, nursing school or another tertiary institution. Lessons from your own course material."],
  ["professional", "briefcase", "Working professional", "Certification, membership, a licence, new skills, a new job, or a master's, MBA or PhD alongside your work."],
  ["self-employed", "briefcase", "Business account", "Run your business with Simrah: customers, sales, brand, marketing and an AI business coach."],
  ["researcher", "flask", "Academic research", "A research environment: find and read papers, plan, analyse, write and defend. Simrah can co-author your research or carry it with you end to end."],
];

export async function welcome({ main, setTitle, query }) {
  const editing = query.get("edit") === "1";
  setTitle(editing ? "Edit profile" : "", editing ? "/me" : null);
  // v1.11: the key details are required (Controls → Required profile details). Someone who signed up before and is
  // missing some is sent here with ?complete=1 and sees only the steps that hold what's missing.
  const required = state.config.features?.requiredProfile !== false;
  const startMissing = state.user.profileMissing || [];
  const organizationProgram = state.user.organizationProgram || null;
  const organizationIjmb = !!organizationProgram?.isIjmb;
  const organizationModules = new Set(organizationProgram?.modules || []);
  const forcePathUpdate = !organizationProgram && !editing && startMissing.some((m) => m.key === "pathVersion");
  const complete = !editing && query.get("complete") === "1" && startMissing.length > 0 && !!state.user.profile?.onboarded;
  const focus = complete && !startMissing.some((m) => m.key === "role");
  const listOf = (items) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : items[0] || "");
  const optional = (label) => (required ? label : `${label} (optional)`);
  const opt = state.config.profileOptions;
  const p = { ...(state.user.profile || {}) };
  if (organizationProgram) { p.role = organizationIjmb || organizationModules.has("school") ? "secondary" : organizationModules.has("university") ? "university" : organizationModules.has("career") || organizationModules.has("promotion") ? "professional" : "secondary"; p.institution = ""; }
  const first = state.user.name.split(" ")[0];
  let school = null; // subjects and exams, fetched when someone chooses secondary school
  const loadSchool = async () => (school ??= await api.get("/api/school/options").catch(() => ({ subjects: [], exams: [] })));

  // University and the other tertiary institutions are one choice ("higher"); it's saved as "university" or "tertiary".
  // v1.44.2 "Working and studying" is now a working professional whose aim is postgraduate study.
  let role = organizationProgram ? (["university", "tertiary"].includes(p.role) ? "higher" : p.role === "professional" ? "professional" : "secondary") : ["student", "university", "tertiary"].includes(p.role) ? "higher" : p.role === "both" ? "professional" : p.role || "";
  const roleBox = h("div", { class: "role-grid five four" });
  const moveBox = h("div"); moveNotice().then((n) => { if (n) moveBox.replaceChildren(n); }); // v2.87
  const drawRole = () => roleBox.replaceChildren(TYPES.map(([v, ic, t, d]) => {
    const b = h("button", { type: "button", class: "role-card" + (role === v ? " on" : ""), "aria-pressed": String(role === v) }, h("span", { class: "rc-ico" }, icon(ic)), h("span", { class: "rc-text" }, h("b", null, t), h("span", null, d)));
    b.addEventListener("click", async () => {
      if (v === "researcher" && !needsApproval(state.user, v)) { try { await api.patch("/api/me", { profile: { role: "researcher", onboarded: true } }); await refreshUser(); go("/research/setup", { replace: true }); } catch (e) { toast(e.message); } return; }
      if (needsApproval(state.user, v)) { requestMove(v); return; } // v2.87 needs an administrator's approval
      role = v; if (editing) draw(); drawRole();
    });
    return b;
  }));
  drawRole();
  const input = (key, placeholder, max = 120, extra = {}) => h("input", { class: "input", value: p[key] || "", placeholder, maxlength: max, ...extra });
  const select = (key, options, blank = "Choose…") => h("select", { class: "input" }, h("option", { value: "" }, blank), (p[key] && !options.some((o) => (Array.isArray(o) ? o[0] : o) === p[key]) ? [...options, p[key]] : options).map((o) => (Array.isArray(o) ? h("option", { value: o[0], selected: p[key] === o[0] }, o[1]) : h("option", { value: o, selected: p[key] === o }, o))));
  /** Tap-to-pick chips for a short list (several can be on). */
  const picker = (initial, options) => {
    let on = new Set(initial || []);
    const box = h("div", { class: "chip-pick" });
    const draw = () => box.replaceChildren(options.map(([v, label]) => {
      const b = h("button", { type: "button", class: "chip" + (on.has(v) ? " on" : ""), "aria-pressed": String(on.has(v)) }, label);
      b.addEventListener("click", () => { on.has(v) ? on.delete(v) : on.add(v); draw(); });
      return b;
    }));
    draw();
    return { el: box, get: () => [...on], set: (list) => { on = new Set(list); draw(); } };
  };

  // Work
  // v1.44 what a working learner is aiming for: twelve aims as cards, each with its own questions (proTracks.js).
  const track = { value: TRACK_IDS.includes(p.track) ? p.track : "" };
  const examDate = h("input", { class: "input", type: "date", value: p.examDate || "" });
  const proVals = Object.fromEntries(PRO_KEYS.filter((k) => k !== "examDate").map((k) => [k, p[k] || ""]));
  const aimBox = h("div", { class: "aim-grid", role: "radiogroup", "aria-label": "What you're working towards" });
  const aimFields = h("div", { class: "stack aim-fields" });
  // v1.44.2 postgraduate study: the degree, the university from the list, then the course and level.
  const pgStudy = studyFields(p, { defaultType: "university", only: /PGD|Master|MBA|PhD/, awardLabel: "Degree", hideInstitution: !!organizationProgram });
  /** One answer from a list, or "Something else" to type it (phones don't show suggestion lists for typed boxes). */
  const pickOne = (q) => {
    const cur = proVals[q.key], other = !!cur && !q.suggest.includes(cur);
    const typed = h("input", { class: "input", value: other ? cur : "", placeholder: q.placeholder || "Type it here", maxlength: 120, hidden: !other, oninput: (e) => { proVals[q.key] = e.target.value; } });
    const sel = h("select", { class: "input" }, h("option", { value: "" }, "Choose…"), q.suggest.map((c) => h("option", { value: c, selected: cur === c }, c)),
      h("option", { value: "\u0000other", selected: other }, "Something else (I'll type it)"));
    sel.addEventListener("change", () => {
      const o = sel.value === "\u0000other";
      typed.hidden = !o;
      proVals[q.key] = o ? typed.value : sel.value;
      if (o) typed.focus();
    });
    return h("div", { class: "stack pick-one", style: { gap: "8px" } }, sel, typed);
  };
  /** Several answers: tap the ones that apply, and type any others. Saved as one line ("Excel, Data analysis"). */
  const pickMany = (q) => {
    const parts = String(proVals[q.key] || "").split(/,\s*/).filter(Boolean);
    const on = new Set(parts.filter((x) => q.suggest.includes(x)));
    const typed = h("input", { class: "input", value: parts.filter((x) => !q.suggest.includes(x)).join(", "), placeholder: "Anything else? Type it here", maxlength: 120 });
    const sync = () => { proVals[q.key] = [...q.suggest.filter((x) => on.has(x)), ...typed.value.split(/,\s*/).map((x) => x.trim()).filter(Boolean)].join(", "); };
    typed.addEventListener("input", sync);
    const box = h("div", { class: "chip-pick" });
    const draw = () => box.replaceChildren(q.suggest.map((x) => {
      const b = h("button", { type: "button", class: "chip" + (on.has(x) ? " on" : ""), "aria-pressed": String(on.has(x)) }, x);
      b.addEventListener("click", () => { on.has(x) ? on.delete(x) : on.add(x); draw(); sync(); });
      return b;
    }));
    draw();
    return h("div", { class: "stack", style: { gap: "8px" } }, box, typed);
  };
  const drawAims = () => aimBox.replaceChildren(...PRO_TRACKS.map((t) => {
    const on = track.value === t.id;
    const b = h("button", { type: "button", class: "aim-card" + (on ? " on" : ""), role: "radio", "aria-checked": String(on) },
      h("span", { class: "aim-ico" }, icon(t.ic)), h("span", { class: "aim-text" }, h("b", null, t.id), h("small", null, t.blurb)));
    b.addEventListener("click", () => {
      const changed = track.value !== t.id;
      track.value = t.id;
      if (changed) { for (const key of Object.keys(proVals)) proVals[key] = ""; examDate.value = ""; }
      const options = pathwayForProfile({ ...p, ...proVals, track: track.value })?.outcomes || opt.proGoals;
      if (goal && !options.includes(goal)) goal = "";
      drawAims(); drawAimFields(); drawGoal();
      setTimeout(() => aimFields.scrollIntoView({ behavior: "smooth", block: "nearest" }), 30);
    });
    return b;
  }));
  const drawAimFields = () => {
    const t = trackOf(track.value);
    if (!t) return aimFields.replaceChildren();
    aimFields.replaceChildren(h("h3", { class: "aim-head" }, t.id), ...t.ask.map((q) => {
      const label = q.need && !required ? `${q.label} (optional)` : q.label;
      let control;
      if (q.type === "study") return pgStudy.el;
      if (q.key === "examDate") control = examDate;
      else if (q.suggest && q.many) return h("div", { class: "field" }, h("span", null, label), pickMany(q), h("small", { class: "muted" }, "Tap all that apply, and type any others."));
      else if (q.suggest) control = pickOne(q);
      else if (q.choose) {
        control = h("select", { class: "input" }, h("option", { value: "" }, "Choose…"), q.choose.map((c) => h("option", { value: c, selected: proVals[q.key] === c }, c)));
        control.addEventListener("change", () => { proVals[q.key] = control.value; });
      } else {
        control = h("input", { class: "input", value: proVals[q.key], placeholder: q.placeholder || "", maxlength: 120, oninput: (e) => { proVals[q.key] = e.target.value; } });
      }
      return field(label, control, q.hint || null);
    }), t.hint ? h("p", { class: "notice info small", style: { margin: 0 } }, icon("sparkle"), " ", t.hint) : null);
  };
  drawAims();
  drawAimFields();
  const employer = input("employer", "e.g. Zenith Bank, Lagos State Ministry of Health, Deloitte");
  const jobTitle = input("jobTitle", "e.g. Accountant, Nurse, Network Engineer", 80);
  const industry = input("industry", "e.g. Banking, Health, Oil & Gas, Telecoms", 80);
  const experience = select("experience", ["Under 1 year", "1–3 years", "3–5 years", "5–10 years", "10+ years"]);
  const qualification = select("qualification", opt.qualifications);
  const discipline = input("discipline", "e.g. Accounting, Nursing, Computer Science", 100);
  // Study
  const study = studyFields(p, { hideInstitution: !!organizationProgram });
  const gpa = input("gpa", "e.g. 4.2 / 5.0, 3.4 / 4.0, Upper Credit", 20);
  // School
  const schoolName = input("institution", "e.g. Federal Government College, Kano");
  const schoolClass = select("schoolClass", opt.schoolClasses);
  const stream = select("stream", [["science", "Science"], ["art", "Arts / Humanities"], ["commercial", "Commercial / Business"], ["technical", "Technical"]], required ? "Choose…" : "Not yet / not sure");
  const exams = picker(p.exams, opt.schoolExams.map((x) => [x, x === "JAMB" ? "JAMB (UTME)" : x === "WAEC" ? "WAEC (WASSCE)" : x === "NECO" ? "NECO (SSCE)" : x]));
  if (organizationIjmb) { schoolClass.value = "IJMB A-Level (after SS 3)"; exams.set(["IJMB"]); }
  const examYear = h("select", { class: "input" }, h("option", { value: "" }, "Choose…"), [0, 1, 2, 3, 4].map((n) => String(new Date().getFullYear() + n)).map((y) => h("option", { value: y, selected: p.examYear === y }, y)));
  const dreamCourse = input("dreamCourse", "e.g. Medicine and Surgery, Law, Computer Science", 100);
  const subjectBox = h("div", { class: "chip-pick" }, skeleton());
  let subjects = null;
  const drawSubjects = async () => {
    const s = await loadSchool();
    const senior = /^SS|Finished|IJMB/.test(schoolClass.value);
    // v1.63 an IJMB student picks the three A-Level subjects from those IJMB examines.
    const list = /IJMB/.test(schoolClass.value) ? s.subjects.filter((x) => (x.exams || []).includes("IJMB"))
      : s.subjects.filter((x) => x.stage === "both" || x.stage === (senior ? "senior" : "junior"));
    const keep = (subjects ? subjects.get() : p.subjects || []).filter((id) => list.some((x) => x.id === id));
    subjects = picker(keep.length ? keep : list.filter((x) => x.core).map((x) => x.id), list.map((x) => [x.id, `${x.emoji || ""} ${x.name}`.trim()]));
    subjectBox.replaceChildren(subjects.el);
  };
  schoolClass.addEventListener("change", () => {
    if (/IJMB/.test(schoolClass.value)) exams.set([...new Set([...exams.get(), "IJMB"])]);
    drawSubjects();
  });

  let goal = p.goal || "";
  const goalBox = h("div", { class: "choice-grid" });
  const currentPath = () => pathwayForProfile({ ...p, ...(trackOf(track.value)?.study ? pgStudy.get() : {}), ...proVals, track: track.value, goal });
  const currentFocus = () => [proVals.certification, proVals.skillFocus, proVals.targetRole, trackOf(track.value)?.study ? pgStudy.get().programme : ""]
    .map((x) => String(x || "").trim()).filter(Boolean)[0] || currentPath()?.focus || track.value;
  const goalsFor = () => (role === "professional" ? (currentPath()?.outcomes || opt.proGoals) : role === "secondary" ? opt.schoolGoals : opt.goals);
  const drawGoal = () => goalBox.replaceChildren(...goalsFor().map((g) => {
    const b = h("button", { type: "button", class: "choice" + (g === goal ? " on" : "") }, g);
    b.addEventListener("click", () => { goal = g; drawGoal(); });
    return b;
  }));
  // v1.12: religion decides which religious books show (Personal shows them all).
  let religion = p.religion || "";
  const faithBox = h("div", { class: "role-grid faith-grid" });
  const drawFaith = () => faithBox.replaceChildren((opt.religions || []).map(([v, t, d]) => {
    const b = h("button", { type: "button", class: "role-card" + (religion === v ? " on" : ""), "aria-pressed": String(religion === v) }, h("span", { class: "rc-ico" }, icon(v === "islam" ? "crescent" : v === "christianity" ? "book" : "user")), h("span", { class: "rc-text" }, h("b", null, t), h("span", null, d), v === "islam" ? h("small", { class: "pill", style: { alignSelf: "flex-start", marginTop: "4px" } }, "Includes Deen Academy") : null));
    b.addEventListener("click", () => { religion = v; drawFaith(); });
    return b;
  }));
  drawFaith();
  // v1.23: male or female, asked of everyone. Simrah speaks to a brother or a sister as such, and My Deen depends on it.
  let gender = p.gender || "";
  const genderBox = h("div", { class: "role-grid gender-grid" });
  const drawGender = () => genderBox.replaceChildren(GENDERS.map(([v, t]) => {
    const b = h("button", { type: "button", class: "role-card" + (gender === v ? " on" : ""), "aria-pressed": String(gender === v) }, h("span", { class: "rc-ico" }, icon(v === "male" ? "user" : "userf")), h("span", { class: "rc-text" }, h("b", null, t)));
    b.addEventListener("click", () => { gender = v; drawGender(); });
    return b;
  }));
  drawGender();
  const hours = h("input", { class: "input", type: "number", min: 0, max: 80, value: p.studyHours || "", placeholder: "e.g. 10" });
  const strengths = tags(p.strengths, ["Maths", "Writing", "Memorising", "Problem solving", "Speaking", "Staying consistent"], "A subject or skill you're good at");
  const weaknesses = tags(p.weaknesses, ["Maths", "Theory-heavy topics", "Staying focused", "Exams / time pressure", "Essay writing", "Calculations"], "Something you find hard");
  const styles = tags(p.styles, opt.styles, "How you learn best");
  const about = h("textarea", { class: "input", rows: 3, maxlength: 400, placeholder: "e.g. I work full-time and study at night. I get stuck on theory, but I do well when I can see a real example." }, p.about || "");

  const businessName = input("businessName", "e.g. Arewa Foods & Supplies", 100);
  const businessType = select("businessType", ["Sole proprietor", "Partnership", "Limited company", "Cooperative", "NGO / nonprofit / CSO", "Community-based organisation", "Charity / foundation", "Social enterprise", "School / faith-based organisation", "Public-sector programme", "Other"], "Choose business or organisation type");
  const businessIndustry = input("businessIndustry", "e.g. Retail, food, fashion, professional services", 80);
  const businessModel = select("businessModel", ["Retail / trading", "Food / hospitality", "Manufacturing", "Professional services", "Digital / online business", "Agriculture", "Health / beauty", "Education", "Transport / logistics", "NGO / nonprofit programmes", "Community development", "Grant-funded project delivery", "Other"], "Choose your business model");
  const businessRegistration = select("businessRegistration", ["Registered with CAC", "Registered with another regulator", "Registration in progress", "Not registered / informal"], "Registration status");
  const businessFunding = select("businessFunding", ["Sales and service income", "Grants and donations", "Membership dues", "Contracts and tenders", "Mixed funding", "Pre-revenue / seeking funding"], "Main funding or income source");
  const businessFocus = picker(p.businessFocus || [], [["health", "Health"], ["education", "Education"], ["livelihoods", "Livelihoods"], ["humanitarian", "Humanitarian"], ["agriculture", "Agriculture"], ["women", "Women and girls"], ["youth", "Youth"], ["rights", "Rights and governance"], ["climate", "Climate and environment"], ["other", "Other programmes"]]);
  const businessStage = select("businessStage", ["Idea / pre-launch", "New (under 1 year)", "Growing (1–5 years)", "Established (5+ years)"], "Choose stage");
  const businessCustomer = input("businessCustomer", "e.g. Families, local retailers, SMEs", 120);
  const businessChannels = picker(p.businessChannels || [], [["shop", "Physical shop"], ["whatsapp", "WhatsApp"], ["social", "Social media"], ["website", "Website"], ["marketplace", "Online marketplace"], ["agents", "Agents / resellers"]]);
  const businessTeamSize = select("businessTeamSize", ["Just me", "2–5 people", "6–20 people", "21+ people"], "Choose team size");
  const businessMembers = h('textarea', {class:'input',rows:4,placeholder:'One person per line: Full name, email, phone, title, approver or initiator'}, (p.businessMembers||[]).map(x=>[x.name,x.email,x.phone,x.title,x.role].join(', ')).join('\n'));
  const parsedMembers=()=>businessMembers.value.trim().split('\n').filter(Boolean).map(line=>{const [name,email,phone,title,role]=line.split(',').map(x=>x?.trim()||'');return{name,email,phone,title,role:role?.toLowerCase()};});
  const membersError=()=>{if(businessTeamSize.value==='Just me')return true;const members=parsedMembers();if(!members.length)return 'Add at least one co-owner or team member to continue.';if(members.some(m=>!m.name||!m.phone||!m.title||!/^\S+@\S+\.\S+$/.test(m.email)||!['initiator','approver'].includes(m.role)))return 'Each member needs a name, email, phone, title and initiator or approver role.';if(new Set(members.map(m=>m.email.toLowerCase())).size!==members.length)return 'Use a different email for each member.';return true;};
  const businessRevenueBand = select("businessRevenueBand", ["Pre-revenue", "Under ₦100,000/month", "₦100,000–₦500,000/month", "₦500,000–₦2 million/month", "Over ₦2 million/month"], "Prefer not to say");
  const businessLocation = input("businessLocation", "City / State", 100);
  const businessGoals = picker(p.businessGoals || [], [["more-sales", "Increase sales"], ["profit", "Improve profit"], ["customers", "Find customers"], ["operations", "Organise operations"], ["digital", "Go digital"]]);
  const logoInput = h("input", { class: "input", type: "file", accept: "image/png,image/jpeg,image/webp", "aria-label": "Company logo" });
  const logoPreview = h("img", { alt: "Business logo preview", hidden: !p.businessLogo, style: { width: "88px", height: "88px", objectFit: "contain", borderRadius: "16px", background: "#fff", padding: "8px" } });
  if (p.businessLogo) logoPreview.src = p.businessLogo;
  logoInput.addEventListener("change", () => {
    const file = logoInput.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 350000) { logoInput.value = ""; toast("Choose a PNG, JPG or WebP logo under 350 KB."); return; }
    createImageBitmap(file).then((bitmap) => {
      const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close?.();
      canvas.toBlob((blob) => { if (!blob || blob.size > 140000) { toast("Logo could not be compressed. Choose a smaller image."); return; } const reader = new FileReader(); reader.onload = () => { logoPreview.src = String(reader.result); logoPreview.hidden = false; }; reader.readAsDataURL(blob); }, "image/webp", .82);
    }).catch(() => toast("This image could not be opened. Choose another logo."));
  });
  const businessLogoValue = () => logoPreview.src.startsWith("data:image/") ? logoPreview.src : p.businessLogo || "";
  const createStarterLogo=h('button',{class:'btn soft',type:'button',onclick:()=>{const name=businessName.value.trim();if(!name)return toast('Enter your business name first.');logoPreview.src=makeLogo(name,businessIndustry.value,'#147d72');logoPreview.hidden=false;toast('Starter logo ready. You can refine or replace it in Brand Studio.');}},'Create a starter logo');
  const businessFields = () => [
    h("p", { class: "notice info small" }, "Your company logo and business details personalise this private business workspace. Upload your logo to continue."),
    field("Business or organisation name", businessName), field("Organisation type", businessType), field("Industry or mission area", businessIndustry), field("Business model or programme model", businessModel),
    field("Registration status", businessRegistration), field("Main funding or income source", businessFunding),
    h("div", { class: "field" }, h("span", null, "Programme areas (NGOs and social organisations)"), businessFocus.el),
    field("Business stage", businessStage), field("Business location", businessLocation), field("Who are your target customers?", businessCustomer),
    h("div", { class: "field" }, h("span", null, "Where do you sell?"), businessChannels.el), field("Team size", businessTeamSize),field('Other owners and team members (name, email, phone, title, approval role)',businessMembers), field("Monthly revenue (optional)", businessRevenueBand),
    h("div", { class: "field" }, h("span", null, "Business goals (choose any)"), businessGoals.el),
    h("div", { class: "field" }, h("span", null, "Company logo (required · upload or create one)"), logoInput,createStarterLogo, logoPreview),
  ];

  const workFields = () => [
    field("Where do you work?", employer, "Your employer or organisation. It helps me suggest the right certifications."),
    field("Job title or position", jobTitle), field(optional("Industry"), industry), field("Experience", experience),
    field("Highest qualification", qualification), field("Course you studied (optional)", discipline)];
  // v1.43 the phone number, required of every learner.
  const phone = phoneInput(p.phone || "");
  const steps = [
    { id: "role", skip: () => !!organizationProgram, title: editing ? "About you" : first.toLowerCase() === state.config.assistantName.toLowerCase() ? `Hi ${first}, I'm ${state.config.assistantName} too!` : `Hi ${first}, I'm ${state.config.assistantName}`,
      lead: editing ? "Which describes you best? Tap any section above to go straight to it." : "I'll be your study companion. First, which describes you best?", body: () => [moveBox, roleBox], ok: () => !!role || "Choose one to continue." },
    { id: "where",
      title: () => organizationIjmb ? "Your IJMB profile" : organizationProgram ? `Your ${organizationProgram.name} profile` : ({ secondary: "Your school", higher: "Where you study", professional: "Your work", "self-employed": "Your business" })[role],
      lead: () => ({ secondary: "Tell me your class and the exams you're preparing for. I'll line up your subjects from the Nigerian curriculum.", professional: "Tell me where you work and what you've studied, so I can teach with your job in mind and suggest the certifications that fit.", "self-employed": "Tell me about your business so this workspace can be tailored to your operations and growth goals." })[role] || "Tell me about your course so I can explain things in a way that fits you.",
      body: () => ({
        secondary: () => organizationIjmb
          ? [h("p", { class: "notice info small" }, `${organizationProgram.organization} has enrolled you in ${organizationProgram.name}. Your account is automatically set to IJMB A-Level; no learner type or school name is needed.`), field("Expected IJMB exam year (optional)", examYear)]
          : organizationProgram
            ? [h("p", { class: "notice info small" }, `Your organization assigned you to ${organizationProgram.name}. Your account is set up for this programme.`), field("Class", schoolClass), h("div", { class: "field" }, h("span", null, "Exams you're preparing for"), exams.el), field("Exam year (optional)", examYear)]
            : [field(optional("School"), schoolName), field("Class", schoolClass, "Choose IJMB A-Level after SS 3 to open the separate IJMB section."), field("Class stream (SS only)", stream), h("div", { class: "field" }, h("span", null, "Exams you're preparing for"), exams.el), field("Exam year (optional)", examYear)],
        higher: () => [study.el],
        professional: () => workFields(),
        "self-employed": () => businessFields(),
      })[role](),
    ok: () => role === "secondary" && !schoolClass.value ? "Choose your class to continue." : role === "higher" ? study.check() : role === "self-employed" && !businessName.value.trim() ? "Enter your business name to continue." : role === "self-employed" && !businessType.value ? "Choose your business or organisation type to continue." : role === "self-employed" && !businessIndustry.value.trim() ? "Enter your business industry to continue." : role === "self-employed" && !businessModel.value ? "Choose your business model to continue." : role === "self-employed" && !businessCustomer.value.trim() ? "Tell us who your customers are to continue." : role === "self-employed" && !businessChannels.get().length ? "Choose at least one way you sell to continue." : role === "self-employed" && membersError()!==true ? membersError() : role === "self-employed" && !businessLogoValue() ? "Upload your company logo to continue." : true },
    { id: "extra", skip: () => !["secondary", "professional"].includes(role),
      title: () => ({ secondary: "Your subjects", professional: "What you're working towards" })[role],
      lead: () => ({ secondary: "Tap the subjects you take. You can change them any time.", professional: required ? "Tell me what you're working towards, so I can plan your lessons and suggestions around it." : "Preparing for a certification, membership or licence? Tell me about it. You can skip this." })[role],
      body: () => ({
        secondary: () => (drawSubjects(), [subjectBox, exams.get().includes("JAMB") || exams.get().includes("IJMB") || /SS 3|Finished|IJMB/.test(schoolClass.value) ? field("Course you hope to study (optional)", dreamCourse, /IJMB/.test(schoolClass.value) ? "I'll tailor your IJMB subject choices to this course." : "I'll show the JAMB subject combination for it.") : null]),
        professional: () => [aimBox, aimFields],
      })[role](),
      ok: () => (role === "professional" && (required || forcePathUpdate) && !track.value ? "Choose what you're working towards to set up your Grow home." : role === "professional" && trackOf(track.value)?.study ? pgStudy.check() : true) },
    { id: "how", skip: () => role === "self-employed",
      title: () => role === "professional" ? (currentPath()?.title || "Your professional pathway") : "How it's going",
      lead: () => role === "professional" ? `${currentPath()?.intro || "Choose a professional goal so I can shape the next steps."} Tell me what success looks like and how much time you can set aside.` : "No judgement. This just helps me pitch things at the right level and aim at your goal.",
      body: () => [
        role === "higher" || (role === "professional" && trackOf(track.value)?.study) ? field("Current results or CGPA (optional)", gpa, "Whatever way your institution measures it.") : null,
        h("div", { class: "field" }, h("span", null, role === "professional" ? "What would success look like for this goal?" : "What are you aiming for?"), (drawGoal(), goalBox)),
        field("Time you can give this each week (optional)", hours, role === "professional" ? "I use this to shape the study or practice steps around your work." : null),
      ],
      ok: () => role === "professional" && (required || forcePathUpdate) && !goalsFor().includes(goal) ? "Choose the outcome you want so Grow can match your next steps." : true },
    { id: "faith", skip: () => role === "self-employed", title: "You and your faith", lead: `Are you male or female? I speak to a brother and a sister a little differently. Then your religion: Muslims get My Deen (prayer times, azkar, the Qur'an and more) and the Islamic books, and more is coming for Christians. Choose Personal to keep it private and see everything.`,
      body: () => [h("div", { class: "field" }, h("span", null, "I am"), genderBox), h("div", { class: "field" }, h("span", null, "My religion"), faithBox)],
      ok: () => (["male", "female"].includes(gender) || "Choose male or female to continue.") },
    { id: "contact", title: "Your phone number", lead: `So we can reach you about your account, and so ${state.config.assistantName} can remind you on WhatsApp if you turn that on. Only you and the administrators see it.`,
      body: () => [h("label", { class: "field" }, h("span", null, "Phone number"), phone.el, h("small", { class: "muted" }, "Select your country. For an unlisted country, choose Other and enter the number with +country code."))],
      ok: () => (okPhone(phone.value) || "Enter a valid phone number for the selected country.") },
    { id: "learner", skip: () => role === "self-employed", title: "You as a learner", lead: () => role === "professional" && currentPath()
        ? `Tell me how to teach you while you work toward ${currentFocus()}. I'll shape examples, lessons and practice around your goal, current level and available time.`
        : "The more I know, the better I can act as your tutor and study partner.",
      body: () => [
        h("div", { class: "field" }, h("span", null, "Your strengths"), strengths.el),
        h("div", { class: "field" }, h("span", null, role === "professional" ? `What's hardest as you work toward ${currentFocus()}?` : "What's hardest for you?"), weaknesses.el),
        h("div", { class: "field" }, h("span", null, role === "professional" ? `How do you learn ${currentFocus()} best?` : "How do you learn best?"), styles.el),
        field("Anything else I should know? (optional)", about, role === "professional" ? "Share your schedule, study constraints, preferred examples or support you need for this goal." : null),
      ] },
  ];
  const val = (x) => (typeof x === "function" ? x() : x);
  const live = () => steps.filter((s) => (!s.skip || !s.skip()) && (!focus || KEYS[s.id]().some((k) => startMissing.some((m) => m.key === k))));
  let step = 0;

  const collect = (onboarded = true) => {
    const secondary = role === "secondary";
    // v1.44.2 a working learner doing postgraduate study gives the same university details as a student.
    const pg = role === "professional" && !!trackOf(track.value)?.study;
    const studying = role === "higher" || pg;
    const st = (pg ? pgStudy : study).get();
    return {
        role: role === "higher" ? (st.institutionType === "university" ? "university" : "tertiary") : role, businessName: businessName.value, businessType: businessType.value, businessRegistration: businessRegistration.value, businessFunding: businessFunding.value, businessFocus: businessFocus.get(), businessIndustry: businessIndustry.value, businessModel: businessModel.value, businessStage: businessStage.value, businessLocation: businessLocation.value, businessCustomer: businessCustomer.value, businessChannels: businessChannels.get(), businessTeamSize: businessTeamSize.value,businessMembers:businessTeamSize.value==='Just me'?[]:parsedMembers(), businessRevenueBand: businessRevenueBand.value, businessGoals: businessGoals.get(), businessLogo: businessLogoValue(), track: track.value, examDate: examDate.value || null,
        // v1.44 the aim's own answers; anything the chosen aim doesn't ask is cleared so old answers don't linger.
        ...(role === "professional" ? Object.fromEntries(Object.keys(proVals).map((k) => [k, trackKeys(track.value).includes(k) ? proVals[k] : ""])) : {}),
        ...(pg ? { certification: [st.award, st.programme && `in ${st.programme}`].filter(Boolean).join(" ") } : {}),
        employer: employer.value, jobTitle: jobTitle.value, industry: industry.value, experience: experience.value, qualification: qualification.value || null, discipline: discipline.value,
        institution: organizationProgram ? "" : secondary ? schoolName.value : studying ? st.institution : "", institutionId: organizationProgram ? "" : studying ? st.institutionId : "", programme: studying ? st.programme : "",
        level: studying ? st.level : "", award: studying ? st.award : "", institutionType: studying ? st.institutionType : "",
        schoolClass: secondary ? (organizationIjmb ? "IJMB A-Level (after SS 3)" : schoolClass.value || null) : null, stream: secondary && !organizationProgram ? stream.value || null : null, exams: secondary ? (organizationIjmb ? ["IJMB"] : exams.get()) : [], examYear: secondary ? examYear.value || null : null,
        subjects: secondary && subjects ? subjects.get() : p.subjects || [], dreamCourse: secondary ? dreamCourse.value : "",
        gpa: gpa.value, goal, religion: religion || undefined, gender: gender || undefined, ...(phone.value.trim() ? { phone: phone.value } : {}), studyHours: hours.value, strengths: strengths.get(), weaknesses: weaknesses.get(), styles: styles.get(), about: about.value, pathVersion: PATH_PROFILE_VERSION, onboarded,
    };
  };
  const save = async (onboarded = true) => {
    await api.patch("/api/me", { profile: collect(onboarded) });
    await refreshUser();
  };
  // Which required details each step holds, and a check that they're filled in.
  const work = ["employer", "jobTitle", "industry", "qualification"];
  const studyKeys = ["institution", "award", "programme", "level"];
  const KEYS = {
    role: () => ["role", "pathVersion"],
    where: () => [...(({ secondary: ["institution", "schoolClass", "stream", "exams"], higher: studyKeys, professional: work, "self-employed": ["businessName", "businessType", "businessIndustry", "businessModel", "businessCustomer", "businessChannels", "businessLogo"] })[role] || []), ...(role === "self-employed" ? [] : ["pathVersion"])],
    extra: () => [...(({ secondary: ["subjects"], professional: ["track", "certification", "skillFocus", "targetRole", ...studyKeys] })[role] || []), "pathVersion"],
    how: () => role === "self-employed" ? [] : ["goal", "pathVersion"],
    faith: () => role === "self-employed" ? [] : ["religion", "gender", "pathVersion"],
    contact: () => ["phone", "pathVersion"],
    learner: () => role === "self-employed" ? [] : ["pathVersion"],
  };
  const need = (id) => {
    if (organizationProgram) {
      if (id === "faith" && !["male", "female"].includes(gender)) return "Please choose male or female.";
      if (id === "contact" && !okPhone(phone.value)) return "Enter a valid phone number for the selected country.";
      if (id === "extra" && organizationIjmb && !(subjects?.get?.() || p.subjects || []).length) return "Choose your IJMB subjects to continue.";
      return true;
    }
    if (!required && !forcePathUpdate) {
      if (role === "self-employed" && id === "where") {
        const businessKeys = ["businessName", "businessType", "businessIndustry", "businessModel", "businessCustomer", "businessChannels", "businessLogo"];
        const missing = missingProfile(collect(true)).filter((m) => businessKeys.includes(m.key));
        return missing.length ? `Please add ${listOf(missing.map((m) => m.label.toLowerCase()))}.` : true;
      }
      return id === "faith" && missingGender({ gender }).length ? "Please choose male or female." : true;
    }
    const keys = KEYS[id]();
    if (role === "self-employed" && id === "where" && !businessLogoValue()) return "Upload your company logo to continue.";
    const forcedKeys = !required && forcePathUpdate
      ? id === "extra" && role === "professional" ? keys
        : id === "how" && role === "professional" ? ["goal"]
          : id === "faith" ? ["gender"]
            : id === "contact" ? ["phone"] : []
      : keys;
    const miss = missingProfile(collect(true)).filter((m) => forcedKeys.includes(m.key));
    return miss.length ? `Please add ${listOf(miss.map((m) => m.label.toLowerCase()))}.` : true;
  };

  // v2.93.3 editing: any section can be opened and saved on its own. Details that were never given are not demanded here.
  const SECTION = { role: "About you", where: { secondary: "School", higher: "Studies", professional: "Work", "self-employed": "Business" }, extra: { secondary: "Subjects", professional: "Working towards" }, how: "Goals", faith: "Faith", contact: "Phone", learner: "How you learn" };
  const sectionName = (s) => (typeof SECTION[s.id] === "string" ? SECTION[s.id] : SECTION[s.id][role] || "Details");
  const saveEdit = async (btn) => {
    if (!role) return toast("Choose which describes you best.");
    if (phone.input.value.trim() && !okPhone(phone.value)) { step = Math.max(0, live().findIndex((s) => s.id === "contact")); draw(); return toast("Enter a valid phone number for the selected country."); }
    btn.disabled = true;
    try { await save(true); toast("Profile saved"); go("/me", { replace: true }); }
    catch (e) { btn.disabled = false; toast(e.message); }
  };
  const drawEdit = () => {
    const list = live();
    step = Math.min(step, list.length - 1);
    const s = list[step], more = step < list.length - 1;
    const saveBtn = h("button", { class: "btn big block", type: "button", onclick: () => saveEdit(saveBtn) }, icon("check"), "Save changes");
    main.className = "auth wide-auth";
    main.replaceChildren(h("div", { class: "card onboard" },
      h("div", { class: "chip-pick", role: "group", "aria-label": "Sections", style: { marginBottom: "16px" } }, list.map((x, i) => h("button", { type: "button", class: "chip" + (i === step ? " on" : ""), "aria-pressed": String(i === step), onclick: () => { if (i && !role) return toast("Choose which describes you best."); step = i; draw(); } }, sectionName(x)))),
      h("h2", null, val(s.title)), h("p", { class: "lead" }, val(s.lead)),
      h("div", { class: "stack" }, val(s.body)),
      h("div", { class: "stack", style: { marginTop: "18px" } }, saveBtn,
        more ? h("button", { class: "btn soft block", type: "button", onclick: () => { if (!role) return toast("Choose which describes you best."); step++; draw(); } }, "Next section", icon("next")) : null,
        h("button", { class: "btn ghost block", type: "button", onclick: () => go("/me") }, "Cancel")),
      h("p", { class: "tiny muted center", style: { marginTop: "12px" } }, "Private to you. Used only to tailor Simrah to you.")));
    window.scrollTo(0, 0);
  };

  const draw = () => {
    if (editing) return drawEdit();
    const list = live();
    step = Math.min(step, list.length - 1);
    const s = list[step];
    const last = step === list.length - 1;
    const nextBtn = h("button", { class: "btn big block" }, last ? (editing ? "Save profile" : "Let's go") : "Continue", icon("next"));
    nextBtn.addEventListener("click", async () => {
      const ok = [s.ok ? s.ok() : true, need(s.id)].find((x) => x !== true) ?? true;
      if (ok !== true) return toast(ok);
      if (!last) { step++; return draw(); }
      nextBtn.disabled = true;
      try {
        await save(true);
        if(!editing&&role==='self-employed'&&businessTeamSize.value!=='Just me'){
          try{const {client}=await import('../business/data.js'),business=client(state.user.id),links=[];for(const member of parsedMembers())links.push(await business.request('/business/team',{method:'POST',body:member}));sessionStorage.setItem('business-invites:'+state.user.id,JSON.stringify(links));}
          catch(error){toast('Your business profile is saved. Open Business Profile to create or share team invitations.');}
        }
        toast(editing ? "Profile saved" : complete ? "Thank you. Your profile is complete." : "All set. Welcome!");
        go(editing ? "/me" : role === "self-employed" ? "/business/profile" : "/", { replace: true });
      } catch (e) {
        nextBtn.disabled = false;
        toast(e.message);
      }
    });
    const skip = editing || (role !== "self-employed" && !forcePathUpdate && !required && !startMissing.some((m) => m.key === "gender" || m.key === "phone")) ? h("button", { class: "btn ghost block" }, editing ? "Cancel" : "Maybe later") : null;
    skip?.addEventListener("click", async () => {
      if (editing) return go("/me");
      await save(true).catch(() => {});
      go("/", { replace: true });
    });
    main.className = "auth wide-auth";
    main.replaceChildren(h("div", { class: "card onboard" },
      h("div", { class: "dots" }, list.map((_, i) => h("i", { class: i <= step ? "on" : "" }))),
      step === 0 && !editing ? scene("welcome", { size: 220 }) : null,
      step === 0 ? h("div", { class: "companion-hello" }, companionFace(64), h("div", { class: "bubble" }, editing ? "Update anything that has changed." : complete ? (forcePathUpdate ? "My Path now follows what you're working toward. Review your goal and learning preferences so Simrah can match your lessons, resources and next steps." : startMissing.length === 1 && startMissing[0].key === "phone" ? "One quick thing before you carry on: your phone number. It's now part of every account, and only you and the administrators can see it." : startMissing.length === 1 && startMissing[0].key === "gender" ? "One quick question so I speak to you the right way: are you male or female? It takes a second." : `To teach you well, I need a few more details: ${listOf(startMissing.map((m) => m.label.toLowerCase()))}. It takes a minute.`) : "I explain, quiz you, and help you apply what you learn. Let's set things up. It takes a minute.")) : null,
      h("h2", null, val(s.title)),
      h("p", { class: "lead" }, val(s.lead)),
      h("div", { class: "stack" }, val(s.body)),
      h("div", { class: "stack", style: { marginTop: "18px" } }, nextBtn, step > 0 ? h("button", { class: "btn ghost block", onclick: () => { step--; draw(); } }, "Back") : skip),
      h("p", { class: "tiny muted center", style: { marginTop: "12px" } }, "Private to you. Used only to tailor your lessons and tutor.")));
    window.scrollTo(0, 0);
  };
  draw();
}
