// v1.10 Where a tertiary learner studies: type of institution, then a searchable list of every Nigerian university,
// polytechnic and college, then what they're studying for and the level. "Can't find yours?" asks an administrator to add it.
import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, toast } from "../ui.js";

const lists = {};
const loadList = async (type) => (lists[type] ??= api.get(`/api/institutions?type=${encodeURIComponent(type)}`).then((r) => r.institutions).catch(() => { delete lists[type]; return []; }));

const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
/** Best matches first: an exact short name (UNILAG, FUTA), then names that start with the words, then the rest. */
export function rank(list, q) {
  const words = norm(q).split(" ").filter(Boolean);
  if (!words.length) return list;
  return list.map((i) => {
    const name = norm(i.name), short = norm(i.short), st = norm(i.state);
    let score = 0;
    for (const w of words) {
      if (short === w || short.replace(/ /g, "") === w) score += 8;
      else if (name.startsWith(w)) score += 4;
      else if (` ${name} `.includes(` ${w}`)) score += 3;
      else if (short.includes(w) || st.startsWith(w)) score += 2;
      else if (name.includes(w)) score += 1;
      else return null;
    }
    return { i, score };
  }).filter(Boolean).sort((a, b) => b.score - a.score || a.i.name.localeCompare(b.i.name)).map((x) => x.i);
}

/** Old profiles stored a label ("Polytechnic", "School of Nursing / Midwifery"); new ones store the type id. */
export function typeOf(p = {}) {
  const raw = String(p.institutionType || "").toLowerCase();
  if (["university", "polytechnic", "education", "nursing", "health", "other"].includes(raw)) return raw;
  if (p.role === "university" || p.role === "student" || p.role === "both") return "university";
  if (/poly/.test(raw)) return "polytechnic";
  if (/education/.test(raw)) return "education";
  if (/health (tech|info|science)/.test(raw)) return "health";
  if (/nursing|midwif/.test(raw)) return "nursing";
  return p.role === "tertiary" ? "other" : "";
}
function guessAward(p, awards) {
  if (p.award) return p.award;
  const lv = String(p.level || "");
  const pick = (re) => awards.find(([a]) => re.test(a))?.[0] || "";
  if (/phd|doctor/i.test(lv)) return pick(/PhD/);
  if (/master/i.test(lv)) return pick(/Master/);
  if (/postgraduate|pgd/i.test(lv)) return pick(/PGD/);
  if (/^HND/.test(lv)) return pick(/^HND/);
  if (/ND/.test(lv)) return pick(/^ND/);
  if (/NCE/.test(lv)) return pick(/^NCE/);
  if (/foundation|pre-degree/i.test(lv)) return pick(/Pre-degree/);
  if (/level/i.test(lv)) return awards[0]?.[0] || "";
  return "";
}

/**
 * The fields for the "Where you study" step. `p` is the saved profile. Returns { el, get(), check() }.
 * get() gives { institutionType, institutionId, institution, award, programme, level }.
 */
export function studyFields(p = {}, { defaultType = "", only = null, awardLabel = "Studying for", hideInstitution = false } = {}) {
  const opt = state.config.profileOptions;
  let type = typeOf(p) || defaultType;
  let chosen = p.institution ? { id: p.institutionId || "", name: p.institution } : null;

  const typeBox = h("div", { class: "type-pick" });
  const instBox = h("div", { class: "inst-pick" });
  const award = h("select", { class: "input", id: "award" });
  const level = h("select", { class: "input", id: "level" });
  const programme = h("input", { class: "input", id: "programme", value: p.programme || "", maxlength: 140, placeholder: "e.g. Accounting, Computer Science, Nursing" });
  const awardField = h("label", { class: "field" }, h("span", null, awardLabel), award);
  // v1.44.2 postgraduate learners see only the postgraduate awards (PGD, master's, MBA, PhD) where the type has them.
  const awardsOf = (t) => { const all = opt.awards[t] || []; const some = only ? all.filter(([a]) => only.test(a)) : all; return some.length ? some : all; };
  const levelField = h("label", { class: "field" }, h("span", null, "Level"), level);

  const drawLevels = () => {
    const found = awardsOf(type).find(([a]) => a === award.value);
    const levels = found?.[1] || [];
    const keep = level.value || p.level || "";
    const extra = keep && !levels.includes(keep) ? [keep] : [];
    level.replaceChildren(h("option", { value: "" }, "Choose…"), [...levels, ...extra].map((l) => h("option", { value: l, selected: l === keep }, l)));
    if (levels.length === 1 && !keep) level.value = levels[0];
  };
  const drawAwards = () => {
    const awards = awardsOf(type);
    const keep = award.value || guessAward(p, awards);
    // v2.93.3 an award saved in older wording ("LLB") stays chosen instead of being dropped
    const old = keep && keep === p.award && !awards.some(([a]) => a === keep) ? [[keep]] : [];
    award.replaceChildren(h("option", { value: "" }, "Choose…"), [...awards, ...old].map(([a]) => h("option", { value: a, selected: a === keep }, a)));
    drawLevels();
  };
  award.addEventListener("change", () => { level.value = ""; drawLevels(); });

  const drawTypes = () => typeBox.replaceChildren(opt.tertiaryTypes.map((t) => {
    const b = h("button", { type: "button", class: "chip" + (type === t.id ? " on" : ""), "aria-pressed": String(type === t.id) }, t.label);
    b.addEventListener("click", () => {
      if (type === t.id) return;
      type = t.id;
      chosen = null;
      award.value = "";
      drawTypes(); drawInst(); drawAwards();
    });
    return b;
  }));

  const drawInst = async () => {
    if (!type) return instBox.replaceChildren(h("p", { class: "small muted" }, "Choose the type of institution first."));
    if (chosen) {
      return instBox.replaceChildren(h("div", { class: "inst-chosen" }, icon("cap"), h("b", { class: "grow" }, chosen.name),
        h("button", { type: "button", class: "btn ghost small", onclick: () => { chosen = null; drawInst(); } }, "Change")));
    }
    const search = h("input", { class: "input", type: "search", id: "inst-search", placeholder: "Search by name, short name or state", autocomplete: "off", "aria-label": "Search for your institution" });
    const results = h("div", { class: "inst-results", role: "listbox" }, h("p", { class: "small muted" }, "Loading the list…"));
    const add = h("div");
    instBox.replaceChildren(search, results, add);
    const list = await loadList(type);
    const show = () => {
      const found = rank(list, search.value).slice(0, search.value.trim() ? 30 : 8);
      results.replaceChildren(...found.map((i) => h("button", { type: "button", class: "inst-row", role: "option", onclick: () => { chosen = { id: i.id, name: i.name }; drawInst(); } },
        h("span", { class: "grow" }, h("b", null, i.name), h("small", null, [i.short, i.state].filter(Boolean).join(" · "))))),
        found.length ? null : h("p", { class: "small muted" }, "No match yet. Try fewer words, or add it below."),
        h("button", { type: "button", class: "link-btn", onclick: () => askToAdd(search.value) }, icon("plus"), "Can't find yours? Add it"));
    };
    const askToAdd = (typed) => {
      const name = h("input", { class: "input", id: "inst-new-name", value: typed || "", maxlength: 120, placeholder: "Full name of the institution" });
      const st = h("input", { class: "input", id: "inst-new-state", maxlength: 30, placeholder: "State, e.g. Kano" });
      const send = h("button", { type: "button", class: "btn small" }, "Add it");
      send.addEventListener("click", async () => {
        send.disabled = true;
        try {
          const r = await api.post("/api/institutions/request", { type, name: name.value, state: st.value });
          chosen = r.existing ? { id: r.existing.id, name: r.existing.name } : { id: "", name: name.value.trim() };
          toast(r.existing ? "Found it in the list" : "Added for you. An administrator will check it.");
          drawInst();
        } catch (e) { toast(e.message); send.disabled = false; }
      });
      add.replaceChildren(h("div", { class: "card inset stack" }, h("p", { class: "small" }, "Type its full name. You can carry on straight away; an administrator checks it before it's added for everyone."), name, st, send));
      name.focus();
    };
    search.addEventListener("input", show);
    show();
  };

  if (!hideInstitution) { drawTypes(); drawInst(); }
  drawAwards();
  const el = h("div", { class: "stack" },
    !hideInstitution ? h("div", { class: "field" }, h("span", null, "Type of institution"), typeBox) : null,
    !hideInstitution ? h("div", { class: "field" }, h("span", null, "Institution"), instBox) : null,
    awardField, h("label", { class: "field" }, h("span", null, "Course or department"), programme), levelField);
  return {
    el,
    get: () => ({ institutionType: type, institutionId: chosen?.id || "", institution: chosen?.name || "", award: award.value, programme: programme.value, level: level.value }),
    check: () => (!type ? "Choose the type of institution." : !hideInstitution && !chosen ? "Search for your institution and tap it, or add it." : true),
    type: () => type,
  };
}
