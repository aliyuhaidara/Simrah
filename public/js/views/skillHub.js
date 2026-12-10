// v2.50 Skill Hub: a database of free ways to learn a skill, plus live search across open catalogues (ESCO, Coursera, Wikiversity).
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, toast } from "../ui.js";

const COST = { free: "Free", audit: "Free to learn" };
const LEVEL = { beginner: "Beginner", intermediate: "Intermediate", all: "All levels" };

export async function skillHub({ main, setTitle, query }) {
  setTitle("Skill Hub");
  main.className = "main wide skh";
  let cat = query.get("cat") || "", cost = "", ng = false, tab = "browse", saved = new Map();
  const loadSaved = async () => { try { saved = new Map((await api.get("/api/skills/saved", { quiet: true })).saved.map((x) => [x.url, x])); } catch { /* offline */ } };
  await loadSaved();
  const q = h("input", { class: "input", type: "search", placeholder: "Search a skill: python, welding, excel, public speaking…", "aria-label": "Search a skill", value: query.get("q") || "", enterkeyhint: "search" });
  const chips = h("div", { class: "skh-chips", role: "tablist", "aria-label": "Categories" });
  const body = h("div", { class: "skh-body" }), live = h("div", { class: "skh-live" });
  let categories = [], timer = 0, seq = 0;

  const save = async (s, btn) => {
    btn.disabled = true;
    try {
      if (saved.has(s.url)) { await api.delete(`/api/skills/saved/${saved.get(s.url).key}`); saved.delete(s.url); toast("Removed from your list."); }
      else { const r = await api.post("/api/skills/saved", s.id ? { id: s.id } : { title: s.title, url: s.url, provider: s.provider, about: s.about }); saved.set(s.url, { ...s, key: r.key }); toast("Saved to your list."); }
      draw();
    } catch (e) { toast(e.message); btn.disabled = false; }
  };
  const card = (s) => h("article", { class: "skh-card" },
    h("div", { class: "skh-card-top" }, h("b", null, s.title), s.ng ? h("span", { class: "skh-tag ng" }, "Nigeria") : null),
    h("small", { class: "skh-prov" }, [s.provider, s.format && s.format !== "course" ? s.format : ""].filter(Boolean).join(" · ")),
    s.about ? h("p", null, s.about) : null,
    h("div", { class: "skh-meta" }, s.cost ? h("span", { class: "skh-tag " + s.cost }, COST[s.cost]) : null, s.level ? h("span", { class: "skh-tag" }, LEVEL[s.level] || s.level) : null, s.cert ? h("span", { class: "skh-tag cert" }, icon("award"), "Certificate") : null),
    h("div", { class: "skh-acts" },
      h("a", { class: "btn small", href: s.url, target: "_blank", rel: "noopener noreferrer" }, icon("play"), "Open"),
      h("button", { class: "btn ghost small", type: "button", "aria-pressed": String(saved.has(s.url)), onclick: (e) => save(s, e.currentTarget) }, icon("bookmark"), saved.has(s.url) ? "Saved" : "Save")));

  async function drawBrowse() {
    const term = q.value.trim();
    const my = ++seq;
    try {
      const r = await api.get(`/api/skills?${new URLSearchParams({ q: term, cat, cost, ...(ng ? { ng: "1" } : {}) })}`, { quiet: true });
      if (my !== seq) return;
      categories = r.categories;
      drawChips();
      body.replaceChildren(
        h("p", { class: "small muted" }, `${r.skills.length} of ${r.total} hand-picked free resources${term ? ` for “${term}”` : ""}.`),
        r.skills.length ? h("div", { class: "skh-grid" }, r.skills.map(card)) : h("div", { class: "card empty" }, h("p", null, "Nothing in the hand-picked list for that. Try the live search below."))); 
    } catch (e) { body.replaceChildren(h("p", { class: "notice error" }, e.message)); }
    drawLive(term);
  }
  async function drawLive(term) {
    if (term.length < 2) { live.replaceChildren(); return; }
    live.replaceChildren(h("h3", null, `More free courses for “${term}”`), h("p", { class: "small muted" }, "Searching open catalogues…"));
    const my = seq;
    try {
      const r = await api.get(`/api/skills/live?q=${encodeURIComponent(term)}`, { quiet: true });
      if (my !== seq) return;
      const sec = (title, note, list) => list.length ? h("section", { class: "skh-sec" }, h("h4", null, title, h("small", null, note)), h("div", { class: "skh-grid" }, list.map((x) => card({ ...x, cost: x.provider.startsWith("Coursera") ? "audit" : "free", level: "", format: "" })))) : null;
      const none = !r.coursera.length && !r.wikiversity.length && !r.esco.length;
      live.replaceChildren(h("h3", null, `More free courses for “${term}”`),
        sec("Courses you can audit free", "Coursera", r.coursera), sec("Open lessons", "Wikiversity", r.wikiversity), sec("What the skill means", "ESCO, the EU skills taxonomy", r.esco),
        none ? h("p", { class: "small muted" }, r.failed?.length ? "The open catalogues can't be reached right now. Try again in a moment." : "No live results. Try different words.") : null,
        h("a", { class: "btn soft small", href: `/chat?q=${encodeURIComponent(`Make me a free 4-week plan to learn ${term}, using free resources`)}`, "data-link": "" }, icon("sparkle"), "Ask Simrah for a learning plan"));
    } catch (e) { live.replaceChildren(h("p", { class: "small muted" }, e.message)); }
  }
  function drawSaved() {
    const list = [...saved.values()];
    body.replaceChildren(list.length ? h("div", { class: "skh-grid" }, list.map(card)) : h("div", { class: "card empty" }, h("b", null, "Nothing saved yet"), h("p", null, "Tap Save on any resource and it waits for you here, on every device.")));
    live.replaceChildren();
  }
  function drawChips() {
    const mk = (id, label, ic) => h("button", { type: "button", role: "tab", class: cat === id ? "on" : "", "aria-selected": String(cat === id), onclick: () => { cat = id; drawBrowse(); } }, ic ? icon(ic) : null, label);
    chips.replaceChildren(mk("", "All"), ...categories.map((c) => mk(c.id, c.label, c.icon)));
  }
  const tabs = h("div", { class: "rx-switch", role: "tablist" });
  const drawTabs = () => tabs.replaceChildren(...[["browse", "Browse", "search"], ["saved", `My list${saved.size ? ` · ${saved.size}` : ""}`, "bookmark"]].map(([k, l, ic]) => h("button", { type: "button", role: "tab", class: tab === k ? "on" : "", "aria-selected": String(tab === k), onclick: () => { tab = k; draw(); } }, icon(ic), l)));
  const filters = h("div", { class: "skh-filters" },
    ...[["", "Any cost"], ["free", "Fully free"], ["audit", "Free to learn"]].map(([v, l]) => h("button", { type: "button", class: "skh-pill" + (cost === v ? " on" : ""), onclick: (e) => { cost = v; filters.querySelectorAll(".skh-pill[data-cost]").forEach((b) => b.classList.toggle("on", b.dataset.cost === v)); drawBrowse(); }, "data-cost": v }, l)),
    h("button", { type: "button", class: "skh-pill ng", onclick: (e) => { ng = !ng; e.currentTarget.classList.toggle("on", ng); drawBrowse(); } }, "Nigeria"));
  function draw() { drawTabs(); const b = tab === "browse"; chips.hidden = filters.hidden = !b; if (b) drawBrowse(); else drawSaved(); }
  q.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { tab = "browse"; draw(); }, 350); });
  main.replaceChildren(
    h("header", { class: "skh-hero" }, h("h1", null, "Skill Hub"), h("p", null, "Learn almost any skill for free. A hand-picked list of the best free courses, plus live search across open catalogues."), q),
    tabs, chips, filters, body, live,
    h("p", { class: "tiny muted" }, "Links open the provider's own site. Skill Hub lists them; it does not host or sell anything. “Free to learn” means you can study free and pay only if you want the certificate."));
  void go; void state;
  draw();
}
