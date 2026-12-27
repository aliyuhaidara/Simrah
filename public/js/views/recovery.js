// Reset & Rise: recovery information and support with Simrah. Private learner enrollment, a daily recovery toolkit,
// counter, a daily check-in, a craving plan, "Craving now" tools, a guide to the drugs misused in Nigeria with their
// street names, guides (first steps, withdrawal safety, after a slip, overdose, families, employers, treatment),
// help lines, and a private chat with Simrah (src/recovery.js). English or Hausa.
// A learner without access sees what it is, the help lines, and a button to ask an administrator for it.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { confirmDialog, h, icon, sheet, toast } from "../ui.js";
import { DRUGS, GROUPS, RISK, drugById } from "../recovery/drugs.js";
import { CENTRES, COPING, CRISIS, GUIDES, MOODS, SAFETY, TRIGGERS, guideById } from "../recovery/guides.js";
import { phoneInput } from "../phoneInput.js";
import { langPick } from "../langPick.js";
import { ownReply } from "../recovery/own.js";
import { talkLang, talkWords } from "../talkLangs.js";

const NAME = "Reset & Rise";
const LANG_KEY = "nl-lang";
let lang = (() => { try { return localStorage.getItem(LANG_KEY) === "ha" ? "ha" : "en"; } catch { return "en"; } })();
const T = (en, ha) => (lang === "ha" && ha ? ha : en);
const today = () => new Date().toLocaleDateString("en-CA");
const tel = (p) => `tel:${String(p).replace(/[^\d+]/g, "")}`;

export function recoveryCss() {
  if (document.getElementById("recovery-css")) return;
  const l = document.createElement("link");
  l.id = "recovery-css"; l.rel = "stylesheet"; l.href = `/css/recovery.css?v=${encodeURIComponent(state.config?.version || "1")}`;
  document.head.append(l);
}
function page(main, setTitle, title, back = "/new-life") {
  recoveryCss();
  setTitle(title, back);
  main.className = "main narrow nl-main";
}

/* ---------- pieces ---------- */

const langSwitch = (redraw) => h("div", { class: "nl-lang", role: "group", "aria-label": "Language" }, [["en", "English"], ["ha", "Hausa"]].map(([l, label]) =>
  h("button", { type: "button", class: lang === l ? "on" : "", "aria-pressed": String(lang === l), onclick: () => { lang = l; try { localStorage.setItem(LANG_KEY, l); } catch { /* private window */ } redraw(); } }, label)));

// "Leave quickly": straight to the Dashboard, replacing this page in the history.
const exitBtn = () => h("button", { type: "button", class: "nl-exit", title: "Leave this page quickly", onclick: () => go("/", { replace: true }) }, icon("close"), T("Leave", "Fita"));

function nav(here) {
  const items = [["/new-life", T("Today", "Yau"), "home"], ["/new-life/day", T("My day", "Rana ta"), "calendar"], ["/new-life/sos", T("Craving now", "Sha'awa yanzu"), "bolt"], ["/new-life/talk", T("Talk to Simrah", "Magana da Simrah"), "chat"],
    ["/new-life/plan", T("My plan", "Shirina"), "target"], ["/new-life/learn", T("Learn", "Koyo"), "book"], ["/new-life/drugs", T("Drug guide", "Jagorar kwayoyi"), "search"], ["/new-life/help", T("Get help", "Nemi taimako"), "lifebuoy"]];
  return h("nav", { class: "nl-nav no-export", "aria-label": `${NAME} pages` }, items.map(([href, label, ic]) =>
    h("a", { href, "data-link": "", class: "nl-nav-a" + (href === here ? " on" : ""), "aria-current": href === here ? "page" : null }, icon(ic), label)));
}
function head(title, sub, redraw) {
  return h("header", { class: "nl-hero" },
    h("div", { class: "nl-hero-top" }, h("span", { class: "eyebrow" }, NAME), h("span", { class: "grow" }), redraw ? langSwitch(redraw) : null, exitBtn()),
    h("h2", null, title), sub ? h("p", null, sub) : null);
}
export function crisisCard(open = false) {
  const c = CRISIS[lang];
  return h("details", { class: "nl-crisis", open },
    h("summary", null, icon("bell"), h("b", null, c.title)),
    h("ul", null, c.lines.map((l) => h("li", null, l))),
    h("div", { class: "row wrap", style: { gap: "8px" } },
      h("a", { class: "btn small nl-call", href: "tel:112" }, icon("phone"), "112"),
      h("a", { class: "btn small soft", href: tel("08000787746") }, icon("phone"), "SURPIN 0800 078 7746"),
      h("a", { class: "btn small soft", href: tel("0800 1020 3040") }, icon("phone"), "NDLEA 0800 1020 3040")));
}
const safetyNote = () => h("section", { class: "nl-safety" }, h("h3", null, icon("shield"), T("Staying safe", "Kiyaye lafiya")), h("ul", null, SAFETY[lang].map((x) => h("li", null, x))));

/** A private, on-device grounding exercise. Typed notes stay in this page and are never saved or sent. */
function groundingCard({ open = false } = {}) {
  const steps = [
    [5, "things you can see", "abubuwan da kake gani"],
    [4, "things you can feel", "abubuwan da kake ji da tabawa"],
    [3, "things you can hear", "abubuwan da kake ji da kunne"],
    [2, "things you can smell", "abubuwan da kake jin kamshinsu"],
    [1, "thing you can taste", "abu daya da kake dandana"],
  ];
  const notes = Array(steps.length).fill("");
  let at = 0, finished = false;
  const progress = h("div", { class: "nl-grounding-progress" });
  const count = h("small", { class: "muted" });
  const prompt = h("h3", { class: "nl-grounding-prompt" });
  const entry = h("textarea", { class: "input", rows: 2, maxlength: 240, placeholder: T("Type them or name them quietly. This stays on this screen only.", "Rubuta su ko ambace su a zuciya. Za su tsaya a wannan shafi kawai.") });
  const back = h("button", { class: "btn ghost small", type: "button", hidden: true, onclick: () => { notes[at] = entry.value; at = Math.max(0, at - 1); draw(); } }, T("Back", "Baya"));
  const next = h("button", { class: "btn small", type: "button", onclick: () => {
    if (finished) { at = 0; finished = false; notes.fill(""); draw(); return; }
    notes[at] = entry.value;
    if (at < steps.length - 1) { at++; draw(); return; }
    finished = true; draw();
  } });
  const draw = () => {
    if (finished) {
      count.textContent = T("Five steps complete", "Matakai biyar sun kammala");
      prompt.textContent = T("You brought your attention back to this moment.", "Ka dawo da hankalinka ga wannan lokacin.");
      entry.hidden = true; back.hidden = true; next.textContent = T("Do it again", "Sake yi");
      progress.replaceChildren(h("i", { style: { width: "100%" } }));
      return;
    }
    const [number, en, ha] = steps[at];
    count.textContent = T(`Step ${at + 1} of ${steps.length}`, `Mataki ${at + 1} cikin ${steps.length}`);
    prompt.textContent = T(`Name ${number} ${en}.`, `Ambaci ${number} ${ha}.`);
    entry.hidden = false; entry.value = notes[at]; back.hidden = at === 0;
    next.textContent = T(at === steps.length - 1 ? "Finish" : "Next step", at === steps.length - 1 ? "Kammala" : "Mataki na gaba");
    progress.replaceChildren(h("i", { style: { width: `${((at + 1) / steps.length) * 100}%` } }));
  };
  draw();
  return h("details", { class: "card nl-grounding", open },
    h("summary", null, h("span", { class: "nl-grounding-mark", "aria-hidden": "true" }, "5·4·3·2·1"), h("span", { class: "grow" }, h("b", null, T("Ground yourself · 2 minutes", "Dawo da nutsuwa · minti 2")), h("small", null, T("A guided, private exercise that works offline", "Motsa jiki na sirri da ke aiki ba tare da intanet ba")))),
    h("div", { class: "nl-grounding-body" }, count, progress, prompt, entry, h("div", { class: "row between" }, back, next)));
}

function offlineSupport(main) {
  main.replaceChildren(
    head(T("Reset & Rise quick support", "Taimakon gaggawa"), T("You are offline. These tools run on this phone; nothing you type here is saved or sent.", "Ba ka da intanet. Kayan aikin suna aiki a wannan waya; ba a ajiye ko aika abin da ka rubuta ba.")),
    groundingCard({ open: true }),
    h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, T("Call for immediate help", "Kira neman taimako yanzu")),
      h("p", { class: "muted", style: { margin: 0 } }, T("If someone is in danger, call 112 or go to the nearest hospital.", "Idan wani yana cikin hadari, kira 112 ko je asibiti mafi kusa.")),
      h("div", { class: "row wrap", style: { gap: "8px" } }, h("a", { class: "btn nl-call", href: "tel:112" }, icon("phone"), "112"), h("a", { class: "btn soft", href: tel("08000787746") }, "SURPIN · 0800 078 7746"), h("a", { class: "btn soft", href: tel("080010203040") }, "NDLEA · 0800 1020 3040"))),
    crisisCard(true), safetyNote(),
    h("p", { class: "tiny muted center" }, T("Your private Reset & Rise records will load when your connection returns.", "Bayanan sirrinka za su bude idan intanet ya dawo.")));
}
const contactsList = (contacts) => h("div", { class: "nl-contacts" }, contacts.map((c) => h("a", { class: `nl-contact ${c.kind || ""}`, href: tel(c.phone) },
  h("span", { class: "nl-contact-ico" }, icon("phone")),
  h("span", { class: "grow" }, h("b", null, c.name), h("small", null, (lang === "ha" && c.ha) || c.note || "")),
  h("span", { class: "nl-phone" }, c.phone))));

/* ---------- the door: no access yet ---------- */

async function requestPage(main, st) {
  const draw = () => {
    const note = h("textarea", { class: "input", rows: 3, maxlength: 500, placeholder: T("Optional: anything you want the administrator to know. You don't have to explain.", "Ba dole ba: abin da kake so mai kula ya sani.") });
    const ask = h("button", { class: "btn block", type: "button" }, icon("send"), T("Ask for access", "Nemi izini"));
    ask.addEventListener("click", async () => {
      ask.disabled = true;
      try { const r = await api.post("/api/recovery/request", { note: note.value }); st.request = r.request; toast(T("Sent. You'll get a notification when it's open.", "An aika. Za ka samu sanarwa idan an bude.")); draw(); }
      catch (e) { toast(e.message); ask.disabled = false; }
    });
    const r = st.request;
    const status = r?.status === "pending" ? h("p", { class: "nl-status wait" }, icon("clock"), T(`You asked on ${new Date(r.at).toLocaleDateString()}. An administrator will open it for you soon.`, `Ka nema a ${new Date(r.at).toLocaleDateString()}. Mai kula zai bude maka nan ba da jimawa ba.`))
      : r?.status === "declined" ? h("p", { class: "nl-status" }, T("Your last request wasn't opened. You can ask again a day later, and the help lines below are there for you now.", "Ba a bude bukatarka ta karshe ba. Za ka iya sake nema bayan kwana daya."))
      : null;
    main.replaceChildren(
      head(T("A fresh start begins with one step", "Sabon farawa yana da mataki daya"), T("Reset & Rise is a private recovery learning and support space: a daily check-in, a craving plan, trustworthy substance information, practical activities, human support options and a digital companion. It is for people seeking help with alcohol or other substances.", "Wurin koyo da tallafi ne na sirri ga masu neman taimako game da giya ko wasu abubuwa."), draw),
      h("section", { class: "card stack" },
        h("h3", { style: { margin: 0 } }, T("Private by design", "Na sirri ne")),
        h("ul", { class: "nl-list" },
          h("li", null, T("Your enrollment, check-ins, plan, supporter details and conversations are private to you in the app. Other learners and administrators cannot view them.", "Bayanan shigarka, dubawa, shiri da magana sirrinka ne a manhajar.")),
          h("li", null, T("If you write an access-request note or ask for a call, the administrator receives that note with your name and contact details. Keep it brief; you do not need to explain your substance use.", "Idan ka rubuta sako, mai kula zai gani tare da sunanka da lambarka. Ba dole ba ne ka bayyana amfani da abu.")),
          h("li", null, T("Substance details are optional. Simrah uses enrollment details in chat only if you switch on that choice. Your support person's name and number are never sent to Simrah.", "Ba dole ba ne ka zabi abu. Simrah za ta yi amfani da bayanin ne idan ka kunna wannan zabi."))),
        status, r?.status === "pending" ? null : note, r?.status === "pending" ? null : ask),
      crisisCard(true),
      h("h3", { class: "section-title" }, T("Help you can call now, free", "Taimakon da za ka kira yanzu, kyauta")),
      contactsList(st.contacts),
      safetyNote());
  };
  draw();
}

const space = async (fresh = false) => { if (!fresh && space.c) return space.c; space.c = await api.get(`/api/recovery?day=${today()}`); return space.c; };
async function gate(main, { allowIncomplete = false, allowOffline = false } = {}) {
  const offlineAllowed = (e) => allowOffline && state.user && state.config?.features?.recovery === true && (navigator.onLine === false || e?.name === "TypeError");
  let st;
  try { st = await api.get("/api/recovery/status"); } catch (e) {
    if (offlineAllowed(e)) return { offline: true, intake: null };
    if (navigator.onLine === false || e?.name === "TypeError") offlineSupport(main);
    else main.replaceChildren(h("p", { class: "notice error" }, e.message));
    return null;
  }
  if (!st.access) { await requestPage(main, st); return null; }
  try {
    const s = await space(true);
    if (!allowIncomplete && !s.intake?.updatedAt) { enrollmentPage(main, s); return null; }
    return s;
  } catch (e) {
    if (offlineAllowed(e)) return { offline: true, intake: null };
    if (navigator.onLine === false || e?.name === "TypeError") offlineSupport(main);
    else main.replaceChildren(head(NAME, e.message), crisisCard(true), contactsList(st.contacts));
    return null;
  }
}

/* ---------- voluntary enrollment ---------- */

function enrollmentPage(main, current = {}) {
  const intake = current.intake || {};
  const chosen = new Set(intake.substances || []);
  const age = h("select", { class: "input" }, [
    ["prefer-not", "Prefer not to say"], ["under18", "Under 18"], ["18-24", "18–24"], ["25-34", "25–34"], ["35plus", "35+"],
  ].map(([v, label]) => h("option", { value: v, selected: (intake.ageBand || "prefer-not") === v }, label)));
  const pattern = h("select", { class: "input" }, [
    ["prefer-not", "Prefer not to say"], ["daily", "Daily or almost daily"], ["weekly", "Weekly"], ["sometimes", "Sometimes"], ["stopped", "I have stopped"],
  ].map(([v, label]) => h("option", { value: v, selected: (intake.frequency || "prefer-not") === v }, label)));
  const goal = h("select", { class: "input" }, [
    ["support", "I want support"], ["stop", "I want to stop"], ["reduce", "I want to reduce harm/use"], ["unsure", "I'm not sure yet"],
  ].map(([v, label]) => h("option", { value: v, selected: (intake.goal || "support") === v }, label)));
  const care = h("select", { class: "input" }, [
    ["prefer-not", "Prefer not to say"], ["connected", "I already have professional support"], ["looking", "I'm looking for professional support"], ["not-yet", "Not yet"],
  ].map(([v, label]) => h("option", { value: v, selected: (intake.care || "prefer-not") === v }, label)));
  const substances = h("div", { class: "nl-enroll-substances" }, DRUGS.filter((x) => x.id !== "unusual").map((d) => {
    const input = h("input", { type: "checkbox", checked: chosen.has(d.id) });
    input.addEventListener("change", () => input.checked ? chosen.add(d.id) : chosen.delete(d.id));
    return h("label", { class: "nl-enroll-choice" }, input, h("span", null, d.name.replace(/ \(.*\)$/, "")));
  }));
  const sponsorName = h("input", { class: "input", maxlength: 60, autocomplete: "name", placeholder: "Name (optional)", value: intake.supporter?.name || "" });
  const sponsorPhone = h("input", { class: "input", maxlength: 30, inputmode: "tel", autocomplete: "tel", placeholder: "+234…", value: intake.supporter?.phone || "" });
  const share = h("input", { type: "checkbox", checked: intake.shareWithSimrah === true });
  const aiContextNotice = state.config?.ai?.trains
    ? "Profile details are sent only when enabled and relevant. Chat messages are sent to Meta's Contributor model to answer you; Meta may use submitted content to improve its models. Keep profile sharing off unless you agree."
    : "Profile details are sent only when enabled and relevant. Chat messages are processed by Simrah's configured AI provider to answer you. Keep profile sharing off if you prefer not to share recovery details with the AI.";
  const save = h("button", { class: "btn block", type: "button" }, icon("check"), "Save and open my space");
  save.addEventListener("click", async () => {
    save.disabled = true;
    try {
      space.c = await api.put("/api/recovery/intake", { ageBand: age.value, substances: [...chosen], frequency: pattern.value, goal: goal.value, care: care.value,
        supporter: { name: sponsorName.value, phone: sponsorPhone.value }, shareWithSimrah: share.checked });
      toast("Your private enrollment is saved.");
      go("/new-life", { replace: true });
    } catch (e) { toast(e.message); save.disabled = false; }
  });
  main.replaceChildren(
    head("A little about you", "Optional enrollment helps Reset & Rise show more relevant guidance. You can skip any question and change these details later."),
    nav("/new-life/enroll"),
    h("section", { class: "card stack nl-enroll-card" },
      h("div", { class: "nl-enroll-intro" }, icon("shield"), h("div", null, h("b", null, "Your recovery profile stays private in the app"), h("p", { class: "small muted" }, "It is not shown in the admin learner profile. Your named supporter is never sent to Simrah. Substance and goal details are used in chat only if you choose the setting below."))),
      h("label", { class: "stack nl-field" }, h("b", null, "Age range"), age),
      h("fieldset", { class: "nl-enroll-fieldset" }, h("legend", null, "What would you like support with? (optional)"), substances),
      h("label", { class: "stack nl-field" }, h("b", null, "How often has this been happening?"), pattern),
      h("label", { class: "stack nl-field" }, h("b", null, "What would you like help with?"), goal),
      h("label", { class: "stack nl-field" }, h("b", null, "Do you have professional care?"), care),
      h("fieldset", { class: "nl-enroll-fieldset" }, h("legend", null, "A human supporter (optional)"),
        h("p", { class: "small muted" }, "Add a trusted family member, peer supporter or recovery sponsor. Reset & Rise will not contact them; you can tap to call them yourself."),
        h("div", { class: "nl-enroll-two" }, sponsorName, sponsorPhone)),
      h("label", { class: "nl-enroll-consent" }, share, h("span", null, h("b", null, "Let Simrah use selected enrollment details in our chats"), h("small", null, "This is off by default. If enabled, she may use your selected substance category, age range, goal and reported pattern to personalize replies. You can switch it off any time. Your supporter details are excluded."), h("small", { class: "nl-enroll-ai-disclosure" }, aiContextNotice))),
      h("p", { class: "nl-enroll-note" }, "Reset & Rise is a learning and support companion, not a clinic, therapist or emergency service. If you may be in danger, need urgent medical care, or are worried about withdrawal, call 112 or go to a hospital. If you are under 18, please involve a safe trusted adult and a qualified health professional."),
      save,
      h("div", { class: "row wrap" }, h("a", { class: "btn soft", href: "/new-life/sos", "data-link": "" }, icon("bolt"), "Craving support now"), h("a", { class: "btn ghost", href: "/new-life/help", "data-link": "" }, icon("phone"), "Find human help"))));
}

export async function recoveryEnrollment({ main, setTitle }) {
  page(main, setTitle, "Enrollment", "/new-life");
  const s = await gate(main, { allowIncomplete: true });
  if (!s) return;
  enrollmentPage(main, s);
}

/* ---------- offline daily activity planner ---------- */

const DAILY_ACTIVITIES = [
  ["walk", "Move", "Take a short walk or stretch", "Body"], ["water", "Reset", "Drink water and eat something simple", "Body"],
  ["clean", "Make one space calmer", "Tidy one small area for ten minutes", "Purpose"], ["errand", "Finish one useful task", "Handle one errand or practical job", "Purpose"],
  ["learn", "Learn something small", "Read a page or practise one skill", "Learn"], ["create", "Make something", "Cook, draw, repair or build something", "Learn"],
  ["call", "Connect with someone safe", "Call or visit someone you trust", "Connection"], ["group", "Find a support group", "Ask a clinic or NDLEA where a local group meets", "Connection"],
  ["rest", "Give yourself a quiet break", "Take ten minutes away from stressful places", "Rest"], ["sleep", "Prepare for sleep", "Set up a calmer bedtime routine", "Rest"],
  ["journal", "Write a short reflection", "Note one thing you handled today", "Purpose"], ["meal", "Prepare a meal", "Make a simple meal or help someone cook", "Purpose"],
];
const activityKey = () => `reset-rise-plan:${state.user?.id || "learner"}:${today()}`;
function loadActivityPlan() {
  try {
    const saved = JSON.parse(localStorage.getItem(activityKey()) || "{}");
    return { selected: Array.isArray(saved.selected) ? saved.selected.filter((x) => DAILY_ACTIVITIES.some((a) => a[0] === x) || /^custom:/.test(x)) : [], done: Array.isArray(saved.done) ? saved.done : [], custom: Array.isArray(saved.custom) ? saved.custom.filter((x) => typeof x === "string").slice(0, 8) : [] };
  } catch { return { selected: [], done: [], custom: [] }; }
}
function saveActivityPlan(plan) { try { localStorage.setItem(activityKey(), JSON.stringify(plan)); } catch { toast("This browser could not save your day plan on this device."); } }
export async function recoveryDay({ main, setTitle }) {
  page(main, setTitle, "My day");
  const s = await gate(main, { allowOffline: true });
  if (!s) return;
  const plan = loadActivityPlan();
  const draw = () => {
    const all = [...DAILY_ACTIVITIES.map(([id, title, detail, group]) => ({ id, title, detail, group })), ...plan.custom.map((title, i) => ({ id: `custom:${i}`, title, detail: "Your activity", group: "My ideas" }))];
    const chosen = all.filter((a) => plan.selected.includes(a.id));
    const doneCount = chosen.filter((a) => plan.done.includes(a.id)).length;
    const taskList = chosen.length ? chosen.map((a) => h("label", { class: "nl-activity-task" + (plan.done.includes(a.id) ? " done" : "") },
      h("input", { type: "checkbox", checked: plan.done.includes(a.id), onchange: (e) => { plan.done = e.target.checked ? [...new Set([...plan.done, a.id])] : plan.done.filter((x) => x !== a.id); saveActivityPlan(plan); draw(); } }),
      h("span", { class: "grow" }, h("b", null, a.title), h("small", null, a.detail)), h("small", { class: "nl-activity-tag" }, a.group))) : [h("p", { class: "small muted" }, "Choose a few activities below to make a gentle plan for today.")];
    const custom = h("input", { class: "input", maxlength: 80, placeholder: "Add your own simple activity" });
    const add = h("button", { class: "btn soft", type: "button", onclick: () => { const v = custom.value.trim(); if (!v || plan.custom.length >= 8) return; const id = `custom:${plan.custom.length}`; plan.custom.push(v); plan.selected.push(id); custom.value = ""; saveActivityPlan(plan); draw(); } }, icon("plus"), "Add");
    const picker = h("div", { class: "nl-activity-options" }, all.map((a) => h("label", { class: "nl-activity-option" },
      h("input", { type: "checkbox", checked: plan.selected.includes(a.id), onchange: (e) => { plan.selected = e.target.checked ? [...new Set([...plan.selected, a.id])] : plan.selected.filter((x) => x !== a.id); plan.done = plan.done.filter((x) => x !== a.id); saveActivityPlan(plan); draw(); } }),
      h("span", null, h("b", null, a.title), h("small", null, `${a.group} · ${a.detail}`)))));
    main.replaceChildren(
      head("Make today easier to fill", "Choose small, practical activities, then tick them off as you go. This plan is saved only on this device and works offline."),
      nav("/new-life/day"),
      h("section", { class: "card stack nl-day-progress" }, h("div", { class: "row between" }, h("b", null, `${doneCount} of ${chosen.length} done`), h("span", { class: "small muted" }, "A flexible plan, not a test")),
        h("div", { class: "nl-day-progress-track" }, h("i", { style: { width: chosen.length ? `${Math.round(doneCount / chosen.length * 100)}%` : "0%" } })), ...taskList),
      h("section", { class: "card stack" }, h("h3", { class: "section-title", style: { margin: 0 } }, "Build your day"), h("p", { class: "small muted" }, "Pick a few, spread through the day, and keep them realistic."),
        h("div", { class: "nl-activity-custom" }, custom, add), picker),
      s.intake?.supporter?.phone ? h("a", { class: "card nl-guide-link", href: tel(s.intake.supporter.phone) }, icon("phone"), h("span", { class: "grow" }, h("b", null, `Call ${s.intake.supporter.name || "your trusted supporter"}`), h("small", null, "Your supporter details stay on this device screen; no message is sent.")), icon("next")) : null,
      h("p", { class: "tiny muted center" }, "Activities do not replace treatment. For support with a person, open ", h("a", { href: "/new-life/help", "data-link": "" }, "Get help"), "."));
  };
  draw();
}

/* ---------- today ---------- */

export async function recoveryHome({ main, setTitle }) {
  page(main, setTitle, NAME, "/");
  const s = await gate(main);
  if (!s) return;
  const draw = () => {
    const counter = s.start
      ? h("div", { class: "nl-counter" }, h("b", null, String(s.days)), h("span", null, s.days === 1 ? T("day", "rana") : T("days", "kwanaki")),
        h("small", null, T(`since ${new Date(s.start + "T12:00").toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}`, `tun ${new Date(s.start + "T12:00").toLocaleDateString()}`), s.longest > s.days ? T(` · longest ${s.longest} days`, ` · mafi tsayi kwanaki ${s.longest}`) : ""))
      : startForm();
    main.replaceChildren(
      head(s.start ? T("One day at a time", "Rana daya bayan daya") : T("Welcome. You're not alone.", "Barka da zuwa. Ba kai kadai ba ne."), null, draw),
      nav("/new-life"),
      h("section", { class: "nl-today" }, counter,
        h("div", { class: "nl-big-links" },
          h("a", { class: "nl-big sos", href: "/new-life/sos", "data-link": "" }, icon("bolt"), h("b", null, T("Craving now", "Ina jin sha'awa yanzu")), h("small", null, T("Tools for the next 15 minutes", "Kayan aiki na minti 15"))),
          h("a", { class: "nl-big", href: "/new-life/talk", "data-link": "" }, icon("chat"), h("b", null, T("Talk to Simrah", "Magana da Simrah")), h("small", null, T("Private, any hour", "A sirri, kowane lokaci"))))),
      h("div", { class: "nl-home-actions" },
        h("a", { class: "card nl-guide-link", href: "/new-life/day", "data-link": "" }, icon("calendar"), h("span", { class: "grow" }, h("b", null, "Plan a steady day"), h("small", null, "Offline activities for movement, learning and connection")), icon("next")),
        h("a", { class: "card nl-guide-link", href: "/new-life/enroll", "data-link": "" }, icon("user"), h("span", { class: "grow" }, h("b", null, "Update my private enrollment"), h("small", null, "Change the details Simrah can use, if you have opted in")), icon("next"))),
      s.intake?.supporter?.phone ? h("a", { class: "card nl-guide-link", href: tel(s.intake.supporter.phone) }, icon("phone"), h("span", { class: "grow" }, h("b", null, `Call ${s.intake.supporter.name || "your trusted supporter"}`), h("small", null, "Your chosen human supporter or sponsor")), icon("next")) : null,
      checkinCard(),
      groundingCard(),
      s.start ? null : h("a", { class: "card nl-guide-link", href: "/new-life/guide/start", "data-link": "" }, icon("compass"), h("span", { class: "grow" }, h("b", null, T("Start here: your first steps", "Fara nan: matakanka na farko")), h("small", null, T("What to do in the first days, safely", "Abin da za ka yi a kwanakin farko lafiya"))), icon("next")),
      history(),
      s.start ? h("button", { class: "btn ghost block nl-restart", type: "button", onclick: restartSheet }, icon("refresh"), T("I used: start again", "Na sha: fara sabo")) : null,
      safetyNote(),
      crisisCard(false),
      h("p", { class: "tiny muted center" }, T("Only you can see what you write here.", "Kai kadai kake ganin abin da ka rubuta a nan."), " ",
        h("button", { type: "button", class: "linklike tiny", onclick: deleteAll }, T("Delete everything", "Goge komai"))));
  };
  const startForm = () => {
    const d = h("input", { class: "input", type: "date", value: today(), max: new Date(Date.now() + 14 * 86_400_000).toLocaleDateString("en-CA") });
    const b = h("button", { class: "btn", type: "button" }, icon("check"), T("Set my start date", "Saka ranar farawa"));
    b.addEventListener("click", async () => { try { Object.assign(s, await api.put("/api/recovery/start", { start: d.value, day: today() })); space.c = s; draw(); } catch (e) { toast(e.message); } });
    return h("div", { class: "nl-counter empty stack" }, h("b", { class: "small" }, T("When did you stop, or when will you stop?", "Yaushe ka daina, ko yaushe za ka daina?")), d, b);
  };
  const checkinCard = () => {
    const t = s.today;
    if (t && !checkinCard.edit) {
      const m = MOODS.find((x) => x.v === t.mood);
      return h("section", { class: "card nl-checked" }, icon("check"),
        h("span", { class: "grow" }, h("b", null, T("Checked in today", "An duba yau")), h("small", null, `${T(m.en, m.ha)} · ${T("craving", "sha'awa")} ${t.craving ?? "–"}/10${t.used ? T(" · used", " · an sha") : ""}`)),
        h("button", { type: "button", class: "btn soft small", onclick: () => { checkinCard.edit = true; draw(); } }, T("Change", "Gyara")));
    }
    let mood = t?.mood || 0, craving = t?.craving ?? 3, used = !!t?.used;
    const picked = new Set(t?.triggers || []);
    const moods = h("div", { class: "nl-moods", role: "radiogroup", "aria-label": T("How are you?", "Yaya kake ji?") });
    const drawMoods = () => moods.replaceChildren(...MOODS.map((x) => h("button", { type: "button", role: "radio", "aria-checked": String(mood === x.v), class: `nl-mood m${x.v}` + (mood === x.v ? " on" : ""), onclick: () => { mood = x.v; drawMoods(); } }, h("i", null, String(x.v)), T(x.en, x.ha))));
    drawMoods();
    const slider = h("input", { type: "range", min: 0, max: 10, value: craving, class: "nl-range", "aria-label": T("Craving from 0 to 10", "Sha'awa daga 0 zuwa 10") });
    const out = h("b", null, String(craving));
    slider.addEventListener("input", () => { craving = Number(slider.value); out.textContent = String(craving); });
    const usedBox = h("input", { type: "checkbox", checked: used });
    usedBox.addEventListener("change", () => { used = usedBox.checked; });
    const chips = h("div", { class: "nl-chips" }, TRIGGERS.map(([id, en, ha]) => { const b = h("button", { type: "button", class: "nl-chip" + (picked.has(id) ? " on" : ""), "aria-pressed": String(picked.has(id)) }, T(en, ha)); b.addEventListener("click", () => { picked.has(id) ? picked.delete(id) : picked.add(id); b.classList.toggle("on"); b.setAttribute("aria-pressed", String(picked.has(id))); }); return b; }));
    const note = h("textarea", { class: "input", rows: 2, maxlength: 600, placeholder: T("A note for yourself (optional)", "Rubutu domin kanka (ba dole ba)") }, t?.note || "");
    const save = h("button", { class: "btn block", type: "button" }, icon("check"), T("Save today's check-in", "Ajiye na yau"));
    save.addEventListener("click", async () => {
      if (!mood) return toast(T("Choose how you feel first.", "Zabi yadda kake ji tukuna."));
      try {
        Object.assign(s, await api.post("/api/recovery/checkin", { day: today(), mood, craving, used, triggers: [...picked], note: note.value }));
        space.c = s; checkinCard.edit = false; draw();
        if (used) restartSheet();
        else if (craving >= 7) toast(T("That's a strong craving. Open Craving now, or talk to Simrah.", "Sha'awa ce mai karfi. Bude Sha'awa yanzu, ko ka yi magana da Simrah."));
        else toast(T("Saved. Well done for checking in.", "An ajiye. Madalla da dubawa."));
      } catch (e) { toast(e.message); }
    });
    return h("section", { class: "card stack nl-checkin" },
      h("h3", { style: { margin: 0 } }, T("Today's check-in", "Duban yau")),
      moods,
      h("label", { class: "nl-slider" }, h("span", null, T("Craving", "Sha'awa"), " ", out, "/10"), slider),
      h("label", { class: "switch-row" }, h("span", null, h("b", null, T("I used today", "Na sha yau")), h("small", null, T("Honesty helps you, and there is no shame here.", "Gaskiya tana taimaka maka, babu kunya a nan."))), h("span", { class: "switch" }, usedBox, h("i"))),
      h("small", { class: "muted" }, T("What was hard today?", "Me ya yi wahala yau?")), chips, note, save);
  };
  const history = () => {
    const last = [...s.checkins].slice(0, 14).reverse();
    if (last.length < 2) return null;
    return h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, T("The last two weeks", "Makonni biyu da suka wuce")),
      h("div", { class: "nl-bars", role: "img", "aria-label": T("Mood and craving by day", "Yanayi da sha'awa a kowace rana") }, last.map((c) =>
        h("div", { class: "nl-bar" + (c.used ? " used" : ""), title: `${c.day}: ${T("mood", "yanayi")} ${c.mood}/5, ${T("craving", "sha'awa")} ${c.craving ?? "–"}/10` },
          h("i", { class: "mood", style: { height: `${c.mood * 20}%` } }), h("i", { class: "crave", style: { height: `${(c.craving || 0) * 10}%` } }),
          h("small", null, new Date(c.day + "T12:00").toLocaleDateString(undefined, { weekday: "narrow" }))))),
      h("p", { class: "tiny muted", style: { margin: 0 } }, h("span", { class: "nl-key mood" }), T(" mood ", " yanayi "), h("span", { class: "nl-key crave" }), T(" craving", " sha'awa"), T(" · a red line marks a day you used.", " · jan layi rana ce da aka sha.")));
  };
  const restartSheet = () => sheet(T("Start again, without shame", "Fara sabo, ba kunya"), (close) => {
    const d = h("input", { class: "input", type: "date", value: today(), max: today() });
    const go2 = h("button", { class: "btn block", type: "button" }, icon("refresh"), T("Start again from this day", "Fara sabo daga wannan rana"));
    go2.addEventListener("click", async () => { try { Object.assign(s, await api.post("/api/recovery/restart", { start: d.value, day: today() })); space.c = s; close(true); draw(); toast(T("Day one again. You're still on the journey.", "Rana ta farko kuma. Har yanzu kana kan hanya.")); } catch (e) { toast(e.message); } });
    return h("div", { class: "stack" },
      h("p", { style: { margin: 0 } }, T("A slip doesn't erase the days you had or what you learned. Your longest stretch is kept.", "Zamewa ba ta goge kwanakin da ka yi ba. Ana ajiye mafi tsayin lokacinka.")),
      h("p", { class: "nl-warn small" }, icon("shield"), T(" If you used after a break, your body can't take the old amount. Don't use more, don't use alone, and don't mix with alcohol or pills.", " Idan ka sha bayan hutu, jikinka ba zai dauki adadin da ba. Kada ka kara, kada ka sha kai kadai.")),
      d, go2, h("a", { class: "btn ghost block", href: "/new-life/guide/relapse", "data-link": "", onclick: () => close(false) }, T("Read: if you used again", "Karanta: idan ka sake sha")));
  });
  const deleteAll = async () => {
    if (!(await confirmDialog(T("Delete everything?", "Goge komai?"), T("Your enrollment, supporter details, start date, plan, check-ins and conversations with Simrah are deleted for good. Your access stays.", "Bayanan shigarka, shiri, dubawa da maganganunka da Simrah za a goge su gaba daya."), T("Delete", "Goge"), { label: T("Hold to delete", "Danna ka riƙe don gogewa"), note: T("Press and hold the button until it fills.", "Ka danna maɓallin ka riƙe har sai ya cika."), cancel: T("Cancel", "A bari") }))) return;
    try { await api.del("/api/recovery"); space.c = null; go("/new-life", { replace: true }); } catch (e) { toast(e.message); }
  };
  draw();
}

/* ---------- craving now ---------- */

export async function recoverySos({ main, setTitle }) {
  page(main, setTitle, T("Craving now", "Sha'awa yanzu"));
  const s = await gate(main, { allowIncomplete: true });
  if (!s) return;
  let timer = null;
  const draw = () => {
    const clock = h("b", { class: "nl-clock" }, "15:00");
    const startBtn = h("button", { class: "btn block", type: "button" }, icon("clock"), T("Start 15 minutes", "Fara minti 15"));
    startBtn.addEventListener("click", () => {
      clearInterval(timer);
      const end = Date.now() + 15 * 60_000;
      startBtn.textContent = T("The wave will pass. Keep going.", "Igiyar za ta wuce. Ci gaba.");
      timer = setInterval(() => {
        if (!clock.isConnected) return clearInterval(timer);
        const left = Math.max(0, end - Date.now());
        clock.textContent = `${String(Math.floor(left / 60000)).padStart(2, "0")}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}`;
        if (!left) { clearInterval(timer); clock.textContent = T("Done", "An gama"); toast(T("15 minutes. You rode that wave. How is the craving now?", "Minti 15. Ka hau igiyar. Yaya sha'awar take yanzu?")); }
      }, 500);
    });
    const p = s.plan;
    main.replaceChildren(
      head(T("This feeling will pass", "Wannan jin zai wuce"), T("Cravings rise, peak and fall, usually within 15 to 30 minutes. You don't have to fight it forever, only for now.", "Sha'awa tana tashi, ta kai kololuwa, ta sauka, yawanci cikin minti 15 zuwa 30. Ba dole sai har abada ba, sai yanzu kawai."), draw),
      nav("/new-life/sos"),
      h("section", { class: "card stack nl-timer" }, clock, startBtn),
      groundingCard(),
      p.reasons.length ? h("section", { class: "card stack nl-reasons" }, h("h3", { style: { margin: 0 } }, T("Why you are doing this", "Dalilin da yasa kake yin haka")), h("ul", null, p.reasons.map((r) => h("li", null, r)))) : null,
      p.people.length ? h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, T("Call one of your people", "Kira daya daga cikin mutanenka")),
        h("div", { class: "nl-contacts" }, p.people.map((x) => h("a", { class: "nl-contact", href: x.phone ? tel(x.phone) : null }, h("span", { class: "nl-contact-ico" }, icon("phone")), h("span", { class: "grow" }, h("b", null, x.name)), h("span", { class: "nl-phone" }, x.phone || ""))))) : null,
      s.intake?.supporter?.phone ? h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, "Your supporter"), h("a", { class: "nl-contact", href: tel(s.intake.supporter.phone) }, h("span", { class: "nl-contact-ico" }, icon("phone")), h("span", { class: "grow" }, h("b", null, s.intake.supporter.name || "Trusted supporter")), h("span", { class: "nl-phone" }, s.intake.supporter.phone))) : null,
      p.instead.length ? h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, T("What you planned to do instead", "Abin da ka shirya yi maimakon haka")), h("ul", null, p.instead.map((r) => h("li", null, r)))) : null,
      h("h3", { class: "section-title" }, T("Tools", "Kayan aiki")),
      h("div", { class: "nl-tools" }, COPING.map((c) => h("details", { class: "card nl-tool" }, h("summary", null, h("b", null, c[lang].t)), h("p", null, c[lang].d)))),
      h("a", { class: "btn soft block", href: "/new-life/talk", "data-link": "" }, icon("chat"), T("Talk it through with Simrah", "Tattauna da Simrah")),
      p.reasons.length || p.people.length ? null : h("p", { class: "small muted center" }, T("Add your reasons and your people in ", "Kara dalilanka da mutanenka a "), h("a", { href: "/new-life/plan", "data-link": "" }, T("My plan", "Shirina")), T(" so they show here.", " don su bayyana a nan.")),
      h("a", { class: "btn ghost block", href: tel("0800 1020 3040") }, icon("phone"), T("Talk to a person: NDLEA 0800 1020 3040 (free)", "Yi magana da mutum: NDLEA 0800 1020 3040 (kyauta)")),
      crisisCard(false));
  };
  draw();
}

/* ---------- talk to Simrah ---------- */

const STARTERS = {
  en: ["I want to stop but I don't know where to start", "I'm craving right now", "I used again and I feel terrible", "How do I tell my family?", "What happens when you stop codeine?", "My friends all use. What do I do?"],
  ha: ["Ina so in daina amma ban san inda zan fara ba", "Ina jin sha'awa yanzu", "Na sake sha kuma ina jin kunya", "Yaya zan gaya wa iyalina?", "Me ke faruwa idan aka daina kodi?", "Abokaina duk suna sha. Me zan yi?"],
};
export async function recoveryTalk({ main, setTitle }) {
  page(main, setTitle, T("Talk to Simrah", "Magana da Simrah"));
  const s = await gate(main);
  if (!s) return;
  const d = await api.get("/api/recovery/chat");
  // v3.4 the page is in English or Hausa; she answers in any language the person chooses
  let talkIn = (() => { try { return talkLang(localStorage.getItem("recovery-talk-lang") || lang); } catch { return lang; } })();
  const pick = langPick({ value: talkIn, long: true, cls: "nl-talk-lang", label: T("Simrah answers in", "Harshen amsa"), onChange: (v) => { talkIn = v; try { localStorage.setItem("recovery-talk-lang", v); } catch { /* private window */ } ta.placeholder = placeholder(); toast(talkWords(v).on("Simrah")); } });
  const placeholder = () => (talkIn === "en" ? "Write anything. No judgement here." : talkIn === "ha" ? "Rubuta komai. Babu hukunci a nan." : talkWords(talkIn).write("Simrah"));
  const log = h("div", { class: "nl-chat", "aria-live": "polite" });
  const bubble = (m) => h("div", { class: `nl-msg ${m.role === "user" ? "me" : "her"}` }, h("p", null, String(m.text || "").replace(/\*\*/g, "")));
  const ta = h("textarea", { class: "input", rows: 2, maxlength: 1200, placeholder: placeholder() });
  const send = h("button", { class: "btn", type: "submit" }, icon("send"), T("Send", "Aika"));
  const left = h("small", { class: "muted" });
  const showLeft = (n) => { left.textContent = n <= 10 ? T(`${n} messages left today`, `Sakonni ${n} suka rage yau`) : ""; };
  showLeft(d.left);
  const form = h("form", { class: "nl-compose" }, ta, h("div", { class: "row", style: { gap: "8px", alignItems: "center" } }, pick, left, h("span", { class: "grow" }), send));
  const ask = async (q) => {
    log.append(bubble({ role: "user", text: q }));
    const wait = h("div", { class: "nl-msg her wait" }, h("p", null, "…"));
    log.append(wait); wait.scrollIntoView({ block: "end", behavior: "smooth" });
    send.disabled = true;
    try {
      const r = await api.post("/api/recovery/chat", { q, lang: talkIn, day: today() });
      wait.remove();
      if (r.crisis) log.append(crisisCard(true));
      if (r.answer) log.append(bubble({ role: "simrah", text: r.answer }));
      showLeft(r.left);
    } catch (e) {
      // no connection: her own guides answer on the phone (this turn is not kept)
      if (navigator.onLine === false || e?.name === "TypeError") { const r = ownReply(q, talkIn); wait.remove(); if (r.crisis) log.append(crisisCard(true)); log.append(bubble({ role: "simrah", text: r.answer })); }
      else wait.replaceWith(h("div", { class: "nl-msg her" }, h("p", { class: "muted" }, e.message)));
    }
    send.disabled = false;
    log.lastChild?.scrollIntoView({ block: "end", behavior: "smooth" });
  };
  form.addEventListener("submit", (e) => { e.preventDefault(); const q = ta.value.trim(); if (q.length < 2) return; ta.value = ""; ask(q); });
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(min-width: 700px)").matches) { e.preventDefault(); form.requestSubmit(); } });
  const draw = () => {
    log.replaceChildren(...(d.messages.length ? d.messages.map((m) => (m.crisis ? [bubble(m), crisisCard(false)] : [bubble(m)])).flat()
      : [h("div", { class: "nl-msg her" }, h("p", null, T("I'm here with you. When you send a message, it is processed by Simrah's AI to reply and kept in your private in-app chat history until you clear it. Your enrollment details are only added if you opted in.", "Ina nan tare da kai. Ana aika sakonka ga AI na Simrah domin amsawa. Za ka iya goge tarihin magana.")))]));
    main.replaceChildren(
      head(T("Talk to Simrah", "Magana da Simrah"), T("A companion, not a doctor. She won't judge you, and she won't give doses or medical plans.", "Aboki, ba likita ba. Ba za ta yi maka hukunci ba, kuma ba za ta ba da adadin magani ba."), draw),
      nav("/new-life/talk"),
      d.ai ? null : h("p", { class: "notice small" }, T("Simrah is answering from her own guides now, without the AI. The tools and the help lines all work.", "Yanzu Simrah tana amsawa daga jagororinta, ba tare da AI ba. Kayan aiki da layukan taimako duk suna aiki.")),
      log,
      h("div", { class: "nl-chips" }, STARTERS[lang].map((q) => h("button", { type: "button", class: "nl-chip", onclick: () => ask(q) }, q))),
      form,
      h("p", { class: "tiny muted center" }, T(`Your chat is visible only in your account. Simrah's AI processes each message to answer it; avoid details you do not want processed. ${state.config?.ai?.trains ? "Meta may use prompts and replies sent to the current Contributor model to improve its models. " : ""}`, "Ana ajiye sakonninka domin kai kadai. "),
        h("button", { type: "button", class: "linklike tiny", onclick: async () => { if (!(await confirmDialog(T("Clear this conversation?", "Goge wannan magana?"), T("Simrah forgets it, and it is deleted for good.", "Za a goge ta gaba daya."), T("Clear", "Goge"), true))) return; await api.del("/api/recovery/chat"); d.messages = []; draw(); } }, T("Clear conversation", "Goge magana"))));
    log.lastChild?.scrollIntoView({ block: "end" });
  };
  draw();
}

/* ---------- my plan ---------- */

export async function recoveryPlan({ main, setTitle }) {
  page(main, setTitle, T("My plan", "Shirina"));
  const s = await gate(main);
  if (!s) return;
  const draw = () => {
    const p = s.plan;
    const subs = new Set(p.substances);
    const area = (key, en, ha, ph) => {
      const t = h("textarea", { class: "input", rows: 3, maxlength: 2400, placeholder: ph, "data-key": key }, (p[key] || []).join("\n"));
      return h("label", { class: "stack nl-field" }, h("b", null, T(en, ha)), h("small", { class: "muted" }, T("One per line", "Daya a kowane layi")), t);
    };
    const subBox = h("div", { class: "nl-chips" }, DRUGS.filter((x) => x.id !== "unusual").map((x) => { const b = h("button", { type: "button", class: "nl-chip" + (subs.has(x.id) ? " on" : ""), "aria-pressed": String(subs.has(x.id)) }, x.name.replace(/ \(.*\)$/, "")); b.addEventListener("click", () => { subs.has(x.id) ? subs.delete(x.id) : subs.add(x.id); b.classList.toggle("on"); }); return b; }));
    const people = h("div", { class: "stack" });
    const personRow = (x = { name: "", phone: "" }) => h("div", { class: "row nl-person", style: { gap: "6px" } }, h("input", { class: "input", placeholder: T("Name", "Suna"), value: x.name, maxlength: 60 }), h("input", { class: "input", placeholder: T("Phone", "Waya"), value: x.phone, inputmode: "tel", maxlength: 30 }));
    people.append(...(p.people.length ? p.people : [{}, {}]).map(personRow));
    const goal = h("textarea", { class: "input", rows: 2, maxlength: 400, placeholder: T("e.g. Finish my studies and be present for my children", "misali: Kammala karatuna kuma in kasance tare da yarana") }, p.goal || "");
    const areas = [
      area("reasons", "My reasons for stopping", "Dalilaina na dainawa", T("My health\nMy mother\nMy money", "Lafiyata\nMahaifiyata\nKudina")),
      area("triggers", "What makes me want to use", "Abin da ke sa ni son sha", T("Payday\nArguments at home\nThe joint near the park", "Ranar albashi\nFada a gida")),
      area("warnings", "My warning signs", "Alamomin gargadina", T("Not sleeping\nSkipping prayers or meals\nCalling old friends", "Rashin barci\nKira tsofaffin abokai")),
      area("instead", "What I'll do instead", "Abin da zan yi maimakon haka", T("Walk to my brother's house\nTake a cold bath\nPray two rak'ahs", "Tafiya gidan yayana\nYi wanka da ruwan sanyi")),
      area("places", "Places and people to avoid", "Wurare da mutanen da zan guje wa", ""),
    ];
    const save = h("button", { class: "btn block", type: "button" }, icon("check"), T("Save my plan", "Ajiye shirina"));
    save.addEventListener("click", async () => {
      const plan = { substances: [...subs], goal: goal.value, lang,
        people: [...people.children].map((r) => ({ name: r.children[0].value, phone: r.children[1].value })).filter((x) => x.name.trim()) };
      for (const a of areas) { const t = a.querySelector("textarea"); plan[t.dataset.key] = t.value.split("\n").map((x) => x.trim()).filter(Boolean); }
      try { Object.assign(s, await api.put("/api/recovery/plan", { plan, day: today() })); space.c = s; toast(T("Plan saved", "An ajiye shiri")); } catch (e) { toast(e.message); }
    });
    main.replaceChildren(
      head(T("My plan", "Shirina"), T("Write it on a good day, so it can help you on a hard one. It shows on Craving now.", "Rubuta shi a rana mai kyau, don ya taimake ka a rana mai wahala."), draw),
      nav("/new-life/plan"),
      h("section", { class: "card stack" }, h("b", null, T("What I'm stopping", "Abin da nake dainawa")), subBox),
      h("section", { class: "card stack" }, h("label", { class: "stack nl-field" }, h("b", null, T("My goal for this fresh start", "Burina na sabon farawa")), goal), ...areas),
      h("section", { class: "card stack" }, h("b", null, T("People I can call", "Mutanen da zan iya kira")), people,
        h("button", { class: "btn ghost small", type: "button", onclick: () => people.children.length < 8 && people.append(personRow()) }, icon("plus"), T("Add someone", "Kara wani"))),
      save);
  };
  draw();
}

/* ---------- learn: guides ---------- */

export async function recoveryLearn({ main, setTitle }) {
  page(main, setTitle, T("Learn", "Koyo"));
  const s = await gate(main);
  if (!s) return;
  const draw = () => main.replaceChildren(
    head(T("Understand it, to beat it", "Fahimta, don cin nasara"), null, draw),
    nav("/new-life/learn"),
    h("div", { class: "nl-guides" }, GUIDES.map((g) => h("a", { class: "card nl-guide-link", href: `/new-life/guide/${g.id}`, "data-link": "" }, icon(g.icon), h("span", { class: "grow" }, h("b", null, T(g.en, g.ha))), icon("next")))),
    h("a", { class: "card nl-guide-link", href: "/new-life/drugs", "data-link": "" }, icon("search"), h("span", { class: "grow" }, h("b", null, T("Drug guide: every drug and its street names", "Jagorar kwayoyi: kowace kwaya da sunayenta na titi"))), icon("next")));
  draw();
}
export async function recoveryGuide({ main, setTitle, params }) {
  page(main, setTitle, T("Learn", "Koyo"), "/new-life/learn");
  const s = await gate(main);
  if (!s) return;
  const g = guideById(params.id);
  if (!g) return go("/new-life/learn", { replace: true });
  const draw = () => {
    const body = (lang === "ha" && g.body.ha) || g.body.en;
    main.replaceChildren(
      head(T(g.en, g.ha), lang === "ha" && !g.body.ha ? "Wannan jagora tana cikin Turanci kawai. Simrah na iya bayyana maka shi da Hausa." : null, draw),
      nav("/new-life/learn"),
      h("article", { class: "nl-article" }, body.map(([t, p]) => h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, t), h("p", { style: { margin: 0 } }, p)))),
      ["withdrawal", "overdose"].includes(g.id) ? crisisCard(false) : null,
      h("a", { class: "btn soft block", href: "/new-life/talk", "data-link": "" }, icon("chat"), T("Ask Simrah about this", "Tambayi Simrah game da wannan")));
  };
  draw();
}

/* ---------- the drug guide ---------- */

export async function recoveryDrugs({ main, setTitle, query }) {
  page(main, setTitle, T("Drug guide", "Jagorar kwayoyi"));
  const s = await gate(main);
  if (!s) return;
  let q = query?.get("q") || "";
  const grid = h("div", { class: "stack" });
  const search = h("input", { class: "input", type: "search", value: q, placeholder: T("Search a name: kodi, tramol, skunk, mkpuru mmiri…", "Nemi suna: kodi, tramol, wiwi…"), "aria-label": T("Search", "Nema") });
  const drawList = () => {
    const w = q.trim().toLowerCase();
    const hits = DRUGS.filter((d) => !w || [d.name, ...d.street].some((x) => x.toLowerCase().includes(w)));
    const groups = Object.keys(GROUPS).map((g) => [g, hits.filter((d) => d.group === g)]).filter(([, l]) => l.length);
    grid.replaceChildren(...(groups.length ? groups.map(([g, l]) => h("section", { class: "stack" }, h("h3", { class: "section-title" }, T(GROUPS[g].name, GROUPS[g].ha)),
      ...l.map((d) => h("a", { class: "card nl-drug", href: `/new-life/drug/${d.id}`, "data-link": "" },
        h("span", { class: "grow" }, h("b", null, d.name), h("small", null, d.street.slice(0, 8).join(" · "))),
        h("span", { class: `nl-risk ${d.withdrawal.risk}` }, T(RISK[d.withdrawal.risk].label, RISK[d.withdrawal.risk].ha))))))
      : [h("p", { class: "muted" }, T("No drug by that name here. Ask Simrah: she knows more names.", "Babu kwaya da wannan suna. Tambayi Simrah."))]));
  };
  search.addEventListener("input", () => { q = search.value; drawList(); });
  const draw = () => { main.replaceChildren(
    head(T("Drug guide", "Jagorar kwayoyi"), T("What is misused in Nigeria, the names people use for it, what it does, and what stopping is like. No doses, no ways to use.", "Abubuwan da ake sha a Najeriya, sunayensu, abin da suke yi, da yadda dainawa yake."), draw),
    nav("/new-life/drugs"), search, grid); drawList(); };
  draw();
}
export async function recoveryDrug({ main, setTitle, params }) {
  page(main, setTitle, T("Drug guide", "Jagorar kwayoyi"), "/new-life/drugs");
  const s = await gate(main);
  if (!s) return;
  const d = drugById(params.id);
  if (!d) return go("/new-life/drugs", { replace: true });
  const listCard = (title, items, cls = "") => (items?.length ? h("section", { class: `card stack ${cls}` }, h("h3", { style: { margin: 0 } }, title), h("ul", null, items.map((x) => h("li", null, x)))) : null);
  const r = RISK[d.withdrawal.risk];
  const draw = () => main.replaceChildren(
    head(d.name, T(GROUPS[d.group].name, GROUPS[d.group].ha), draw),
    nav("/new-life/drugs"),
    h("section", { class: "card stack" }, h("small", { class: "muted" }, T("Names people use", "Sunayen da mutane ke amfani da su")), h("div", { class: "nl-chips" }, d.street.map((x) => h("span", { class: "nl-chip static" }, x)))),
    lang === "ha" ? h("section", { class: "card nl-ha" }, h("p", { style: { margin: 0 } }, d.ha)) : null,
    h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, T("What it is", "Menene shi")), h("p", { style: { margin: 0 } }, d.what), h("p", { class: "muted", style: { margin: 0 } }, d.use)),
    listCard(T("What it does", "Abin da yake yi"), d.effects),
    listCard(T("The harm", "Illolinsa"), d.harms),
    listCard(T("Overdose: call 112 or go to hospital now", "Yawan sha: kira 112 ko je asibiti yanzu"), d.overdose, "nl-danger"),
    h("section", { class: `card stack nl-withdrawal ${d.withdrawal.risk}` }, h("h3", { style: { margin: 0 } }, T("Stopping", "Dainawa"), " · ", T(r.label, r.ha)), h("p", { style: { margin: 0 } }, d.withdrawal.text), h("p", { class: "small", style: { margin: 0 } }, h("b", null, T(r.line, r.haLine)))),
    listCard(T("Dangerous together", "Hadari idan aka hada"), d.mix),
    h("a", { class: "btn soft block", href: "/new-life/talk", "data-link": "" }, icon("chat"), T("Ask Simrah about it", "Tambayi Simrah")),
    h("p", { class: "tiny muted" }, T("For information and safety only. It does not replace a doctor.", "Domin bayani da kariya kawai. Ba ya maye gurbin likita.")));
  draw();
}

/* ---------- get help ---------- */

export async function recoveryHelp({ main, setTitle }) {
  page(main, setTitle, T("Get help", "Nemi taimako"));
  const s = await gate(main, { allowIncomplete: true });
  if (!s) return;
  const draw = () => {
    const phone = phoneInput(state.user?.profile?.phone || "");
    const supportNeed = h("select", { class: "input" }, [
      ["peer", "Connect me with a peer supporter or recovery sponsor"], ["treatment", "Help me find professional treatment"], ["listen", "I would like someone to call and listen"], ["other", "Something else"],
    ].map(([value, label]) => h("option", { value }, label)));
    const note = h("input", { class: "input", maxlength: 300, placeholder: T("Best time to call (optional)", "Lokacin da ya fi dacewa (ba dole ba)") });
    const ask = h("button", { class: "btn block", type: "button" }, icon("phone"), T("Ask a person to call me", "Ina so wani ya kira ni"));
    ask.addEventListener("click", async () => { try { await api.post("/api/recovery/call", { phone: phone.value, note: [supportNeed.options[supportNeed.selectedIndex]?.text, note.value].filter(Boolean).join(" · ") }); toast(T("Sent. Someone from the team will call you.", "An aika. Wani daga cikin ma'aikata zai kira ka.")); } catch (e) { toast(e.message); } });
    main.replaceChildren(
      head(T("You don't have to do this alone", "Ba sai kai kadai ba"), null, draw),
      nav("/new-life/help"),
      crisisCard(true),
      h("h3", { class: "section-title" }, T("Free help lines", "Layukan taimako kyauta")),
      contactsList(s.contacts),
      h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, T("Ask a person to call you", "Nemi wani ya kira ka")),
        h("p", { class: "small muted", style: { margin: 0 } }, T("The app's team receives your name, number, chosen support request and optional note. They never receive your enrollment, check-ins or chat history.", "Ma'aikata za su ga sunanka da lambar da ka bayar.")), phone.el, supportNeed, note, ask),
      h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, T("Treatment in Nigeria", "Magani a Najeriya")),
        h("p", { class: "small", style: { margin: 0 } }, T("These public hospitals treat drug and alcohol problems. The NDLEA line can refer you to the nearest one.", "Wadannan asibitocin gwamnati suna maganin shaye-shaye. Layin NDLEA zai iya tura ka mafi kusa.")),
        h("ul", { class: "nl-list" }, CENTRES.map((c) => h("li", null, c))),
        h("a", { href: "/new-life/guide/treatment", "data-link": "" }, T("How to choose a rehab centre safely", "Yadda za a zabi cibiyar dainawa lafiya"))));
  };
  draw();
}
