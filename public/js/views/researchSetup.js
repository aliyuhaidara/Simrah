// v2.18 Academic research: 5-step profile wizard for researchers.
import { api } from "../api.js";
import { go, refreshUser, state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { FIELD_GROUPS, LEVEL_GROUPS, groupedPicker } from "../research/catalog.js";
import { hasPhone, missingProfile } from "../profileRules.js";
// v2.31 a Nigerian number typed locally (0803…) is saved in the international form the app needs (+234803…).
const toIntl = (v) => { const d = String(v || "").replace(/[^\d+]/g, ""); if (/^\+[1-9]\d{7,14}$/.test(d)) return d; const n = d.replace(/\D/g, ""); if (/^0\d{10}$/.test(n)) return "+234" + n.slice(1); if (/^234\d{10}$/.test(n)) return "+" + n; if (/^[1-9]\d{7,14}$/.test(n)) return "+" + n; return ""; };

const METHODS = ["Qualitative", "Quantitative", "Mixed methods", "Systematic review / meta-analysis", "Action research", "Case study", "Ethnography", "Grounded theory", "Design-based research", "Experimental", "Computational / data science", "Not sure yet"];
const STAGES = ["Just getting started", "Writing a proposal", "Reviewing the literature", "Collecting data", "Analysing data", "Writing up", "Under review / revision", "Completed"];
const LANGS = [["English", "English"], ["Arabic", "العربية (Arabic)"], ["French", "Français (French)"], ["Hausa", "Hausa"], ["Yoruba", "Yorùbá"], ["Igbo", "Igbo"], ["Fulfulde", "Fulfulde"], ["Igala", "Igala"], ["Swahili", "Kiswahili"], ["Urdu", "اردو (Urdu)"], ["Portuguese", "Português"]];
const STYLES = ["APA7", "Harvard", "IEEE", "MLA", "Chicago", "Vancouver"];
const MODES = [
  ["guide", "compass", "Guide me", "Ask me questions, suggest directions, review my drafts. I do the work; you help me think."],
  ["coauthor", "pen", "Co-author with me", "We work together: you draft, I revise; you search, I decide; we write the research side by side."],
  ["full", "bolt", "Do the research with me", "Lead the pipeline end-to-end — topic to final draft — with checkpoints where I confirm, approve or redirect."],
];

export async function researchSetup({ main, setTitle, query }) {
  const editing = query?.get("edit") === "1";
  setTitle("Research profile", editing ? "/research" : null);
  const p = state.user?.profile || {};
  let step = 0;
  let vals = {
    researchLevel: p.researchLevel || "",
    researchInstitution: p.researchInstitution || "",
    researchField: p.researchField || "",
    researchTopic: p.researchTopic || "",
    researchMethod: p.researchMethod || "",
    researchStage: p.researchStage || "",
    researchStyle: p.researchStyle || "APA7",
    researchLanguage: p.researchLanguage || "English",
    researchDeadline: p.researchDeadline || "",
    researchMode: p.researchMode || "coauthor",
    phone: p.phone || "",
  };

  const wrap = h("div", { class: "rs-wrap" });
  main.className = "main rs-main";
  main.replaceChildren(wrap);

  function sel(key, options, blank = "Choose…") {
    const el = h("select", { class: "input", value: vals[key] });
    el.append(h("option", { value: "" }, blank), ...options.map((o) => Array.isArray(o)
      ? h("option", { value: o[0], selected: vals[key] === o[0] }, o[1])
      : h("option", { value: o, selected: vals[key] === o }, o)));
    el.addEventListener("change", () => { vals[key] = el.value; });
    return el;
  }

  function inp(key, placeholder, max = 200) {
    const el = h("input", { class: "input", value: vals[key], placeholder, maxlength: max });
    el.addEventListener("input", () => { vals[key] = el.value.trim(); });
    return el;
  }

  function textarea(key, placeholder, rows = 3, max = 600) {
    const el = h("textarea", { class: "input", rows, placeholder, maxlength: max }, vals[key]);
    const n = h("small", { class: "muted rs-count" });
    const upd = () => { n.textContent = `${el.value.length.toLocaleString("en-NG")} / ${max.toLocaleString("en-NG")} characters`; };
    el.addEventListener("input", () => { vals[key] = el.value.trim(); upd(); }); upd();
    return h("div", { class: "rs-ta" }, el, n);
  }
  // v2.30 grouped lists of every level and field, with "Other" to type your own.
  const picker = (key, groups, opts) => groupedPicker(h, groups, vals[key], { ...opts, onChange: (v) => { vals[key] = v; } }).el;

  const STEPS = [
    {
      id: "level", title: "Your research level", lead: "Let me understand where you are in your academic journey.",
      icon: "cap",
      build: () => [
        h("label", { class: "field" }, h("span", null, "Academic level"), picker("researchLevel", LEVEL_GROUPS, { otherLabel: "Other (type my level)", placeholder: "e.g. Doctor of Veterinary Medicine (DVM)", max: 100 })),
        h("p", { class: "small muted" }, "Choose your exact level. Simrah pitches her help, examples and expectations to it."),
        h("label", { class: "field" }, h("span", null, "Institution (optional)"), inp("researchInstitution", "e.g. University of Lagos, Bayero University Kano")),
        h("label", { class: "field" }, h("span", null, "Phone number"), inp("phone", "e.g. 0803 123 4567", 20)),
      ],
      ok: () => !vals.researchLevel ? "Choose your academic level to continue." : !toIntl(vals.phone) ? "Add your phone number (for example 0803 123 4567)." : true,
    },
    {
      id: "field", title: "Your field and topic", lead: "What are you researching? The clearer the topic, the sharper my help.",
      icon: "search",
      build: () => [
        h("label", { class: "field" }, h("span", null, "Field of research"), picker("researchField", FIELD_GROUPS, { otherLabel: "Other (type my field)", placeholder: "e.g. Halal food science" })),
        h("label", { class: "field" }, h("span", null, "Research topic, idea or question"), textarea("researchTopic", "Write as much as you like: your topic, the problem you see, a rough question or the idea you want to explore. Simrah will help you refine it into a sharp research question.", 6, 3000)),
      ],
      ok: () => vals.researchField ? true : "Choose your field to continue.",
    },
    {
      id: "method", title: "Your approach", lead: "How will you carry out the research?",
      icon: "layers",
      build: () => [
        h("label", { class: "field" }, h("span", null, "Research methodology"), sel("researchMethod", METHODS)),
        h("label", { class: "field" }, h("span", null, "Current stage"), sel("researchStage", STAGES)),
        h("label", { class: "field" }, h("span", null, "Submission or defence deadline (optional)"),
          h("input", { class: "input", type: "date", value: vals.researchDeadline, onchange: (e) => { vals.researchDeadline = e.target.value; } })),
      ],
      ok: () => vals.researchMethod ? true : "Choose your methodology to continue.",
    },
    {
      id: "style", title: "Style and language", lead: "Which citation format does your institution require, and which language will you write in?",
      icon: "quote",
      build: () => [
        h("div", { class: "rs-style-grid" }, STYLES.map((s) => {
          const b = h("button", { type: "button", class: "rs-style-card" + (vals.researchStyle === s ? " on" : ""), "aria-pressed": String(vals.researchStyle === s) },
            h("b", null, s));
          b.addEventListener("click", () => { vals.researchStyle = s; draw(); });
          return b;
        })),
        // v2.69 the language the whole project is written in
        h("label", { class: "rs-lang" }, h("b", null, "Write my research in"),
          h("select", { class: "input", "aria-label": "Write my research in", onchange: (e) => { vals.researchLanguage = e.target.value; } },
            LANGS.map(([v, l]) => h("option", { value: v, selected: vals.researchLanguage === v }, l)))),
        h("p", { class: "small muted" }, "You can change these any time inside a project. Arabic and Urdu projects read right to left."),
      ],
      ok: () => true,
    },
    {
      id: "mode", title: "How should I work with you?", lead: "Choose how Simrah participates in your research.",
      icon: "sparkle",
      build: () => [
        h("div", { class: "rs-mode-grid" }, MODES.map(([id, ic, title, desc]) => {
          const b = h("button", { type: "button", class: "rs-mode-card" + (vals.researchMode === id ? " on" : ""), "aria-pressed": String(vals.researchMode === id) },
            h("span", { class: "rs-mc-ico" }, icon(ic)),
            h("span", { class: "rs-mc-text" }, h("b", null, title), h("span", null, desc)));
          b.addEventListener("click", () => { vals.researchMode = id; draw(); });
          return b;
        })),
      ],
      ok: () => true,
    },
  ];

  const draw = async () => {
    const s = STEPS[step];
    const last = step === STEPS.length - 1;
    const nextBtn = h("button", { class: "btn big block", type: "button" },
      last ? (editing ? "Save profile" : "Open my research") : "Continue", icon("next"));

    nextBtn.addEventListener("click", async () => {
      const ok = s.ok();
      if (ok !== true) return toast(ok);
      if (!last) { step++; return draw(); }
      nextBtn.disabled = true;
      try {
        const profile = { ...vals, phone: toIntl(vals.phone) || vals.phone, role: "researcher", onboarded: true };
        await api.patch("/api/me", { profile });
        await refreshUser();
        // v2.31 never send someone back into setup without saying what is still missing.
        const still = state.user?.profileMissing?.length ? state.user.profileMissing : missingProfile(state.user?.profile || profile);
        if (still.length) { nextBtn.disabled = false; return toast(`Still needed: ${still.map((m) => m.label || m.key || m).join(", ")}.`); }
        toast(editing ? "Research profile saved." : "Welcome to your research environment!");
        // v2.64 the topic written here becomes the first project, so it is never asked for again under Projects
        if (!editing && String(vals.researchTopic || "").trim()) {
          try {
            const list = await api.get("/api/research/projects"), have = list.projects || list || [];
            if (Array.isArray(have) && !have.length) {
              const { titleFromTopic } = await import("../research/titles.js");
              const proj = await api.post("/api/research/projects", { title: titleFromTopic(vals.researchTopic) || "My research", question: String(vals.researchTopic).trim(), field: vals.researchField || "", level: vals.researchLevel || "", mode: vals.researchMode || "coauthor", stage: "idea", meta: { kind: "research", fromProfile: true } });
              return go(`/research/p/${proj.id}`, { replace: true });
            }
          } catch { /* the home page still offers a new project */ }
        }
        go(editing ? "/research" : "/research", { replace: true });
      } catch (e) { nextBtn.disabled = false; toast(e.message); }
    });

    const dots = h("div", { class: "rs-dots" }, STEPS.map((_, i) =>
      h("span", { class: "rs-dot" + (i === step ? " on" : i < step ? " done" : ""), "aria-hidden": "true" })));

    const backBtn = step > 0 ? h("button", { class: "btn ghost", type: "button", onclick: () => { step--; draw(); } }, icon("back"), "Back") : null;
    const skipBtn = editing ? h("button", { class: "btn ghost block", type: "button", onclick: () => go("/research") }, "Cancel") : null;

    wrap.replaceChildren(
      h("div", { class: "rs-card" },
        h("div", { class: "rs-head" },
          h("span", { class: "rs-ic" }, icon(s.icon)),
          h("div", null, h("h2", null, s.title), h("p", { class: "small muted" }, s.lead))),
        h("div", { class: "rs-body" }, ...s.build()),
        h("div", { class: "rs-foot" }, backBtn, nextBtn, skipBtn)),
      dots);
  };
  draw();
}
