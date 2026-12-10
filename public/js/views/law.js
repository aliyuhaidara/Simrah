import { api } from "../api.js";
import { state } from "../main.js";
import { online } from "../offline.js";
import { h, icon, mdEl, toast } from "../ui.js";
import { answerTools, nodesBlocks } from "../export.js";
import { dictation } from "./career.js";

/*
 * v1.20 Simrah Law: Nigerian law in plain words. Ask what happened, and Simrah answers with the law and section
 * behind each point, what to do now, free help and when to see a lawyer. Follow-up questions keep the thread of the
 * conversation. The Law library lists the main laws of the Federation by area; laws whose full text has been added
 * can be read and searched section by section.
 */
const STATE_KEY = "simrah-law-state";
const getState = () => { try { return localStorage.getItem(STATE_KEY) || ""; } catch { return ""; } };
const setState = (v) => { try { localStorage.setItem(STATE_KEY, v); } catch { /* private window */ } };

const STARTERS = [
  ["shield", "The police are holding someone without charge. What are their rights?"],
  ["home", "My landlord wants me out without notice. What does the law say?"],
  ["briefcase", "My employer hasn't paid my salary for three months. What can I do?"],
  ["lock", "A loan app is messaging my contacts. Is that legal?"],
  ["trend", "How do I register my business name with CAC?"],
  ["heart", "How do I make a valid will in Nigeria?"],
  ["flag", "Someone is threatening to post my pictures online."],
  ["paper", "Do I pay tax on my side hustle under the new tax law?"],
];
const LEVEL = { constitution: "Constitution", federal: "Federal law", state: "Differs by state" };

export async function law({ main, setTitle, query }) {
  setTitle("Simrah Law", "/");
  main.className = "main law-main";
  const d = await api.get("/api/law");
  const who = state.config.assistantName;
  const admin = state.user?.role === "admin";
  const turns = []; // this conversation: [{ q, a (plain text) }]
  const TABS = [["ask", "Ask", "chat"], ["decode", "Decode a document", "scan"], ["letter", "Legal letter", "mail"], ["library", "Law library", "book"]];
  let tab = TABS.some(([id]) => id === query.get("tab")) ? query.get("tab") : "ask";
  // v1.30: the legal document decoder and the legal letter moved here from Helpers.
  let legal = null;
  const legalView = (kind) => {
    const box = h("div", { class: "stack" }, h("div", { class: "skeleton", style: { height: "220px", borderRadius: "18px" } }));
    (legal ||= api.get("/api/law/helpers")).then(async (r) => {
      const x = r.helpers.find((t) => t.id === kind);
      if (!x) return box.replaceChildren(h("p", { class: "notice info small" }, "This tool isn't available for your account."));
      const { helperPanel } = await import("./helpers.js");
      box.replaceChildren(...helperPanel(x, { ai: r.ai }));
    }).catch((e) => box.replaceChildren(h("div", { class: "card empty" }, h("p", { class: "muted" }, e.message), h("a", { class: "btn soft small", href: "/welcome?edit=1", "data-link": "" }, "Update my profile"))));
    return [box];
  };

  /* ---------- asking ---------- */
  const stateSel = h("select", { class: "input law-state", "aria-label": "Your state" },
    h("option", { value: "" }, "Which state? (optional)"), d.states.map((s) => h("option", { value: s, selected: getState() === s }, s)));
  stateSel.addEventListener("change", () => setState(stateSel.value));
  const box = h("textarea", { class: "input", rows: 3, maxlength: 1200, placeholder: "Say what happened, or what you want to know…", "aria-label": "Your question" });
  const mic = dictation(box);
  const ask = h("button", { class: "btn big block", type: "submit", disabled: !online() }, icon("scale"), `Ask ${who}`);
  const thread = h("div", { class: "law-thread", "aria-live": "polite" });
  const starters = h("div", { class: "law-starters" }, STARTERS.map(([ic, q]) => h("button", { class: "law-starter", type: "button", onclick: () => run(q) }, icon(ic), h("span", null, q))));

  const lawChip = (l) => {
    const text = l.lawId && d.areas.flatMap((a) => a.laws).find((x) => x.id === l.lawId)?.texts[0];
    const label = [l.law, l.section].filter(Boolean).join(", ");
    return text
      ? h("a", { class: "law-ref", href: `/law/read/${text.id}${l.section ? `?q=${encodeURIComponent(l.section.replace(/^section\s*/i, ""))}` : ""}`, "data-link": "" }, icon("book"), h("span", null, label))
      : h("span", { class: "law-ref plain" }, icon("scale"), h("span", null, label));
  };

  const answerEl = (q, r) => {
    const body = h("div", { class: "card law-answer" },
      r.urgent ? h("div", { class: "law-urgent", role: "alert" }, h("b", null, icon("bell"), " Right now"), h("p", null, r.urgent)) : null,
      h("p", { class: "law-direct" }, r.answer),
      r.explain ? mdEl(r.explain) : null,
      r.laws?.length ? h("div", { class: "law-block" }, h("h4", null, "The law"),
        h("ul", { class: "law-laws" }, r.laws.map((l) => h("li", null, lawChip(l), h("p", null, l.says), l.passage ? h("small", { class: "muted" }, "Quoted from the full text in the library") : null)))) : null,
      r.steps?.length ? h("div", { class: "law-block" }, h("h4", null, "What to do"), h("ol", { class: "path-steps" }, r.steps.map((s) => h("li", null, s)))) : null,
      r.help?.length ? h("div", { class: "law-block" }, h("h4", null, "Where to get help"), h("ul", { class: "tick-list good" }, r.help.map((s) => h("li", null, s)))) : null,
      r.depends ? h("p", { class: "notice info small" }, icon("compass"), " ", r.depends) : null,
      r.lawyer ? h("p", { class: "law-lawyer small" }, icon("briefcase"), " ", r.lawyer) : null,
      r.sources?.length ? h("details", { class: "law-src" }, h("summary", null, `The sections ${who} read (${r.sources.length})`),
        r.sources.map((s) => h("a", { class: "notes-cite", href: `/law/read/${s.textId}${s.label.startsWith("Section") ? `?q=${encodeURIComponent(s.label.replace("Section ", ""))}` : ""}`, "data-link": "" },
          h("span", { class: "notes-n" }, String(s.n)), h("span", { class: "grow" }, h("b", null, `${s.law}${s.label ? `, ${s.label}` : ""}`), s.heading ? h("small", { class: "muted", style: { display: "block" } }, s.heading) : null, h("small", { class: "notes-q" }, `“${s.quote.replace(/^[^.]*\.\s*/, "").slice(0, 320)}…”`)), icon("next")))) : null,
      r.web?.length ? h("details", { class: "law-src" }, h("summary", null, `Checked on the web (${r.web.length})`),
        h("ul", { class: "law-web" }, r.web.map((w) => h("li", null, h("a", { href: w.url, target: "_blank", rel: "noopener" }, w.title))))) : null,
      !r.ai ? h("p", { class: "notice info small" }, r.hiccup ? `${who} couldn't write an explanation just now, so here are the laws that cover it. Try again in a moment.` : r.answer) : null,
      h("p", { class: "tiny muted law-note" }, "General legal information, not advice for your exact case."));
    const doc = () => ({ title: q, kind: "Simrah Law", blocks: nodesBlocks(body) });
    const follow = r.followUp?.length ? h("div", { class: "law-follow" }, r.followUp.map((f) => h("button", { class: "chip", type: "button", onclick: () => run(f) }, f))) : null;
    return h("div", { class: "law-turn" }, h("p", { class: "law-q" }, q), body, h("div", { class: "row wrap export-row" }, answerTools(doc)), follow);
  };

  const run = async (q) => {
    q = String(q || "").trim();
    if (q.length < 8) { box.focus(); return toast("Tell me a little more: what happened, or what you want to know."); }
    if (!online()) return toast("You're offline. Simrah Law needs a connection.");
    mic?.stop();
    ask.disabled = true;
    starters.hidden = true;
    const wait = h("div", { class: "card center future-wait" }, h("i", { class: "boot-mark" }), h("p", { class: "muted" }, `${who} is checking the law…`));
    thread.append(wait);
    wait.scrollIntoView({ behavior: "smooth", block: "center" });
    try {
      const r = await api.post("/api/law/ask", { question: q, history: turns.slice(-3), state: stateSel.value });
      const el = answerEl(q, r);
      wait.replaceWith(el);
      turns.push({ q, a: [r.answer, r.explain].filter(Boolean).join(" ").slice(0, 600) });
      box.value = "";
      box.placeholder = "Ask a follow-up question…";
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) { wait.remove(); toast(e.message, "error"); }
    ask.disabled = !online();
  };

  const form = h("form", { class: "card stack law-ask" },
    h("div", { class: "field" }, h("span", { class: "row between" }, "Your question", mic?.btn || null), box),
    stateSel, ask,
    !d.ai ? h("p", { class: "notice info small" }, "Explanations need the AI, which isn't switched on. You'll still see the laws that cover your question.") : null);
  form.addEventListener("submit", (e) => { e.preventDefault(); run(box.value); });

  // v1.21: each past question can be deleted, and My history holds all of them.
  const forget = async (r, el) => {
    try { await api.del(`/api/history/law/${r.id}`); el.remove(); toast("Deleted"); } catch (e) { toast(e.message, "error"); }
  };
  const recent = d.recent?.length ? h("section", { class: "law-recent" },
    h("div", { class: "row between" }, h("h3", { class: "section-title" }, "Your recent questions"), h("a", { class: "btn ghost small", href: "/history?kind=law", "data-link": "" }, icon("history"), "All / delete")),
    d.recent.map((r) => {
      const el = h("details", { class: "card notes-recent" }, h("summary", { class: "row between", style: { gap: "8px" } }, h("b", { class: "grow" }, r.question),
        r.id ? h("button", { class: "icon-btn soft", type: "button", "aria-label": "Delete this question", onclick: (e) => { e.preventDefault(); forget(r, el); } }, icon("trash")) : null), answerEl(r.question, r.answer));
      return el;
    })) : null;

  const askView = () => [form, starters, thread, recent];

  /* ---------- the library ---------- */
  const libView = () => {
    const search = h("input", { class: "input", type: "search", placeholder: "Find a law, e.g. tenancy, CAMA, data", "aria-label": "Find a law" });
    const list = h("div", { class: "stack" });
    const draw = () => {
      const q = search.value.trim().toLowerCase();
      list.replaceChildren(...d.areas.map((a) => {
        const laws = a.laws.filter((l) => !q || `${l.name} ${l.short} ${l.about}`.toLowerCase().includes(q));
        if (!laws.length) return null;
        return h("details", { class: "card law-area", open: !!q },
          h("summary", null, h("span", { class: "fc-ico soft" }, icon(a.icon)), h("b", { class: "grow" }, a.name), h("small", { class: "muted" }, String(laws.length))),
          h("ul", { class: "law-list" }, laws.map((l) => h("li", null,
            h("div", { class: "row between", style: { gap: "8px", alignItems: "flex-start" } }, h("b", null, l.name), h("span", { class: `law-level lv-${l.level}` }, LEVEL[l.level] || "")),
            h("p", { class: "small" }, l.about),
            h("div", { class: "row wrap", style: { gap: "6px" } },
              ...l.texts.map((t) => h("a", { class: "btn soft small", href: `/law/read/${t.id}`, "data-link": "" }, icon("book"), `Read the full text (${t.sections} sections)`)),
              h("button", { class: "btn ghost small", type: "button", onclick: () => { tab = "ask"; draw_(); run(`Explain the ${l.name} in simple terms: what it covers and how it affects me.`); } }, icon("chat"), "Ask about it"))))));
      }).filter(Boolean), d.other.length ? h("div", { class: "card" }, h("h3", { class: "section-title" }, "Other laws in the library"),
        h("div", { class: "row wrap", style: { gap: "6px" } }, d.other.map((t) => h("a", { class: "btn soft small", href: `/law/read/${t.id}`, "data-link": "" }, icon("book"), t.title)))) : null);
    };
    search.addEventListener("input", draw);
    draw();
    return [
      h("p", { class: "small muted" }, d.loaded ? `The main laws of the Federation, by area. ${d.loaded} full text${d.loaded === 1 ? " is" : "s are"} in the library to read and search.` : "The main laws of the Federation, by area, in plain words. Full texts appear here as they are added."),
      admin ? h("a", { class: "btn ghost small", href: "/admin/library/law", "data-link": "" }, icon("upload"), "Add full texts (admin)") : null,
      search, list];
  };

  const tabs = h("div", { class: "seg law-tabs", role: "tablist" });
  const body = h("div", { class: "stack" });
  const draw_ = () => {
    tabs.replaceChildren(...TABS.map(([id, label, ic]) => h("button", { type: "button", role: "tab", class: tab === id ? "on" : "", "aria-selected": String(tab === id), onclick: () => { tab = id; history.replaceState(history.state, "", id === "ask" ? "/law" : `/law?tab=${id}`); draw_(); } }, icon(ic), label)));
    body.replaceChildren(...(tab === "ask" ? askView() : tab === "library" ? libView() : legalView(tab === "decode" ? "legaldoc" : "legalletter")).filter(Boolean));
  };

  main.replaceChildren(
    h("div", { class: "law-hero" },
      h("span", { class: "law-hero-ico" }, icon("scale")),
      h("div", null, h("p", { class: "eyebrow" }, "Simrah Law"), h("h2", null, "Nigerian law in plain words"),
        h("p", null, `Tell ${who} what happened. She explains your rights and duties, the law behind them, what to do next and where to get free help.`))),
    tabs, body);
  draw_();
  if (query.get("q")) run(query.get("q"));
}

/** One law's full text: search by word or section number, read section by section. */
export async function lawRead({ main, setTitle, params, query }) {
  main.className = "main law-main";
  const search = h("input", { class: "input", type: "search", placeholder: "Search a word, or a section number like 35", "aria-label": "Search this law", value: query.get("q") || "" });
  const info = h("p", { class: "small muted" });
  const list = h("div", { class: "law-sections" });
  const more = h("button", { class: "btn ghost block", type: "button", hidden: true }, "Show more sections");
  let from = 0, timer = 0, title = "";
  const secEl = (s) => h("article", { class: "card law-sec", id: `s-${s.i}` },
    s.part ? h("small", { class: "law-part" }, s.part) : null,
    h("h3", null, s.label, s.heading ? h("span", null, ` · ${s.heading}`) : null),
    h("p", { class: "pre" }, s.text),
    h("button", { class: "btn ghost small", type: "button", onclick: () => import("../main.js").then((m) => m.go(`/law?q=${encodeURIComponent(`Explain ${s.label}${s.heading ? ` (${s.heading})` : ""} of the ${title} in simple terms, with an example.`)}`)) }, icon("chat"), "Explain this section"));
  const load = async (reset) => {
    if (reset) from = 0;
    const r = await api.get(`/api/law/texts/${params.id}?q=${encodeURIComponent(search.value.trim())}&from=${from}`);
    title = r.title;
    setTitle(r.title, "/law?tab=library");
    info.textContent = search.value.trim() ? `${r.found} section${r.found === 1 ? "" : "s"} found of ${r.total}` : `${r.total} sections${r.source && r.source !== "pasted" ? ` · from ${r.source.slice(0, 80)}` : ""}`;
    if (reset) list.replaceChildren();
    list.append(...r.sections.map(secEl));
    if (reset && !r.sections.length) list.append(h("p", { class: "muted center" }, "Nothing matches that. Try another word."));
    from += r.sections.length;
    more.hidden = from >= r.found;
  };
  search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => load(true).catch((e) => toast(e.message)), 300); });
  more.addEventListener("click", () => load(false).catch((e) => toast(e.message)));
  main.replaceChildren(h("div", { class: "stack" }, h("a", { class: "link-btn", href: "/law?tab=library", "data-link": "" }, icon("back"), "Law library"), search, info, list, more,
    h("p", { class: "tiny muted" }, "Check the official gazette or a lawyer for amendments after this text was added.")));
  await load(true);
}
