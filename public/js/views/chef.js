// v1.59 Chef Simrah: Nigerian food from every region and dishes from around the world, each with a detailed
// step-by-step recipe written once by the AI and kept for everyone (src/chef.js). The recipe page scales servings,
// gives local names and substitutes, has a timer on every timed step and a hands-free cook-along that reads each step
// aloud in English or Hausa. Also: what can I cook with what I have, a week's meal plan, a shopping list, favourites,
// a cooking journal and Ask Chef Simrah.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { confirmDialog, h, icon, sheet, toast } from "../ui.js";
import { heading, openExport } from "../export.js";
import { say, stop as stopVoice } from "../voice.js";
import { dictation } from "./career.js";
import { CATEGORIES, CUISINES, DISHES, categoryName, cuisineById, dishById } from "../chef/dishes.js";

const CHEF = "Chef Simrah";
const LANG_KEY = "chef-lang";
const getLang = () => { try { return localStorage.getItem(LANG_KEY) === "ha" ? "ha" : "en"; } catch { return "en"; } };
const setLang = (v) => { try { localStorage.setItem(LANG_KEY, v); } catch { /* private window */ } };
const naira = (n) => (n == null ? "" : `₦${Math.round(n).toLocaleString("en-NG")}`);
const mins = (m) => (!m ? "" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);
const GROUPS = [["", "All"], ["ng", "🇳🇬 Nigerian"], ["africa", "🌍 Africa"], ["world", "🌐 The world"]];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MEAL_NAMES = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" };
const T = {
  en: { ingredients: "Ingredients", method: "Method", serves: "Serves", start: "Start cooking", lookFor: "It's ready when", tip: "Chef's tip", serve: "To serve", store: "Leftovers", variations: "Try it another way", mistakes: "Avoid these mistakes", equipment: "You'll need", nutrition: "Per serving (estimate)", pairs: "Goes well with" },
  ha: { ingredients: "Kayan haɗi", method: "Yadda ake yi", serves: "Mutane", start: "Fara girki", lookFor: "Ya yi idan", tip: "Shawarar Chef", serve: "Yadda ake ci", store: "Ragowar abinci", variations: "Wasu hanyoyi", mistakes: "Kurakuran da za a guje wa", equipment: "Abin da za ki buƙata", nutrition: "Ga mutum ɗaya (kimanin)", pairs: "Ana ci da" },
};

let kitchenCache = null;
const kitchen = async (fresh = false) => (kitchenCache && !fresh ? kitchenCache : (kitchenCache = await api.get("/api/chef")));
const dishOf = (id, k = kitchenCache) => dishById(id) || k?.asked?.find((d) => d.id === id) || null;

/* ---------- timers, kept while she moves around the kitchen pages ---------- */
const timers = [];
let timerBar = null, tick = null;
function beep() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ac = new AC();
    [0, 0.35, 0.7].forEach((t) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; g.gain.value = 0.25; o.connect(g); g.connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.22); });
    setTimeout(() => ac.close(), 1500);
  } catch { /* no sound on this phone */ }
}
function drawTimers() {
  if (!timers.length) { timerBar?.remove(); timerBar = null; clearInterval(tick); tick = null; return; }
  if (!timerBar) { timerBar = h("div", { class: "chef-timers", role: "status", "aria-live": "polite" }); document.body.append(timerBar); }
  const t = Date.now();
  timerBar.replaceChildren(...timers.map((x) => {
    const left = Math.max(0, Math.round((x.end - t) / 1000));
    const done = left === 0;
    return h("div", { class: "chef-timer" + (done ? " done" : "") }, icon("clock"),
      h("span", { class: "grow" }, h("b", null, done ? "Done!" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`), h("small", null, x.label)),
      h("button", { class: "icon-btn", type: "button", "aria-label": "Stop this timer", onclick: () => { timers.splice(timers.indexOf(x), 1); drawTimers(); } }, icon("x")));
  }));
  for (const x of timers) if (!x.rang && x.end <= t) {
    x.rang = true; beep(); navigator.vibrate?.([300, 150, 300, 150, 300]);
    toast(`⏰ ${x.label}: time's up!`);
    say(`${x.label}. Time's up!`);
  }
}
export function startTimer(minutes, label) {
  timers.push({ end: Date.now() + minutes * 60000, label: String(label).slice(0, 60), rang: false });
  if (!tick) tick = setInterval(drawTimers, 1000);
  drawTimers();
  toast(`Timer set: ${mins(minutes)}`);
}

/* ---------- pieces ---------- */
function hero(title, sub, extra = null) {
  return h("section", { class: "chef-hero" }, h("div", { class: "chef-hero-art", "aria-hidden": "true" }, "👩🏾‍🍳"),
    h("div", { class: "grow" }, h("span", { class: "eyebrow" }, CHEF), h("h2", null, title), sub ? h("p", null, sub) : null, extra));
}
function subnav(here) {
  const k = kitchenCache;
  const items = [["/chef", "Recipes", "book"], ["/chef/pantry", "What can I cook?", "search"], ["/chef/plan", "Week plan", "calendar"],
    ["/chef/shopping", `Shopping${k?.shopLeft ? ` (${k.shopLeft})` : ""}`, "check"], ["/chef/mine", "My kitchen", "heart"], ["/chef/ask", `Ask ${CHEF}`, "chat"]];
  return h("nav", { class: "chef-nav no-export", "aria-label": `${CHEF} pages` }, items.map(([href, label, ic]) => h("a", { href, "data-link": "", class: "chef-nav-a" + (href === here ? " on" : ""), "aria-current": href === here ? "page" : null }, icon(ic), label)));
}
function dishCard(d, k) {
  const c = cuisineById(d.cuisine);
  const fav = k?.favourites?.includes(d.id);
  const ready = k?.written?.includes(d.id);
  return h("a", { class: "chef-dish", href: `/chef/recipe/${encodeURIComponent(d.id)}`, "data-link": "" },
    h("span", { class: "chef-dish-emoji", "aria-hidden": "true" }, d.emoji),
    h("span", { class: "chef-dish-text" }, h("b", null, d.name), d.local && d.local !== d.name ? h("i", null, d.local) : null, h("small", null, d.line)),
    h("span", { class: "chef-dish-foot" }, h("span", null, `${c?.flag || "🍽️"} ${c?.name || ""}`), fav ? h("span", { class: "chef-fav-dot", title: "In your favourites" }, "♥") : null, ready ? h("span", { class: "chef-ready", title: "Recipe ready" }, icon("check")) : null));
}
const dishOfDay = () => { const n = Math.floor(Date.now() / 86400000); const ng = DISHES.filter((d) => d.cuisine.startsWith("ng")); return ng[(n * 7919) % ng.length]; };

/* ---------- the kitchen: browse and search ---------- */
export async function chef({ main, setTitle, query }) {
  setTitle(CHEF, "/");
  main.className = "main chef-main";
  const k = await kitchen(true);
  let group = "", cuisine = query.get("cuisine") || "", cat = query.get("cat") || "", q = query.get("q") || "", shown = 48;
  const today = dishOfDay();
  const search = h("input", { class: "input chef-search", type: "search", value: q, placeholder: "Search any dish: jollof, miyan kuka, sushi…", "aria-label": "Search dishes" });
  const groupRow = h("div", { class: "chef-chips", role: "group", "aria-label": "Where from" });
  const cuisineRow = h("div", { class: "chef-chips scroll", role: "group", "aria-label": "Cuisine" });
  const catRow = h("div", { class: "chef-chips scroll", role: "group", "aria-label": "Kind of dish" });
  const grid = h("div", { class: "chef-grid" });
  const more = h("div");
  const all = () => [...DISHES, ...(k.asked || [])];
  const chip = (label, on, fn) => h("button", { type: "button", class: "chef-chip" + (on ? " on" : ""), "aria-pressed": String(on), onclick: fn }, label);
  const words = () => q.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  const list = () => all().filter((d) => (!cuisine || d.cuisine === cuisine) && (!group || cuisineById(d.cuisine)?.group === group) && (!cat || d.cat === cat)
    && words().every((w) => `${d.name} ${d.local} ${d.line}`.toLowerCase().includes(w)));
  const askBtn = () => {
    const b = h("button", { class: "btn", type: "button" }, icon("sparkle"), `Ask ${CHEF} to write “${q}”`);
    b.addEventListener("click", async () => {
      b.disabled = true; b.lastChild.textContent = `${CHEF} is finding it…`;
      try { const r = await api.post("/api/chef/request", { dish: q, force: true }); kitchenCache = null; go(`/chef/recipe/${encodeURIComponent(r.dish.id)}`); }
      catch (e) { toast(e.message); b.disabled = false; b.lastChild.textContent = `Ask ${CHEF} to write “${q}”`; }
    });
    return b;
  };
  const draw = () => {
    groupRow.replaceChildren(...GROUPS.map(([id, label]) => chip(label, group === id, () => { group = id; cuisine = ""; shown = 48; draw(); })));
    cuisineRow.replaceChildren(chip("Every cuisine", !cuisine, () => { cuisine = ""; shown = 48; draw(); }),
      ...CUISINES.filter((c) => !group || c.group === group).map((c) => chip(`${c.flag} ${c.name}`, cuisine === c.id, () => { cuisine = cuisine === c.id ? "" : c.id; shown = 48; draw(); })));
    catRow.replaceChildren(chip("Everything", !cat, () => { cat = ""; shown = 48; draw(); }), ...CATEGORIES.map(([id, label, e]) => chip(`${e} ${label}`, cat === id, () => { cat = cat === id ? "" : id; shown = 48; draw(); })));
    const l = list();
    grid.replaceChildren(...l.slice(0, shown).map((d) => dishCard(d, k)));
    const exact = l.some((d) => d.name.toLowerCase() === q.trim().toLowerCase());
    more.replaceChildren(
      l.length > shown ? h("button", { class: "btn soft block", type: "button", onclick: () => { shown += 48; draw(); } }, `Show more (${l.length - shown} left)`) : null,
      !l.length ? h("div", { class: "card empty stack" }, h("p", { class: "muted", style: { margin: 0 } }, q.trim().length >= 3 ? `“${q}” isn't in the kitchen yet. ${CHEF} can write it for you, and it stays here for everyone.` : "Nothing matches. Try another cuisine or kind of dish."), q.trim().length >= 3 && k.ai ? askBtn() : null)
        : q.trim().length >= 3 && !exact && k.ai ? h("p", { class: "small muted chef-ask-line" }, "Not the one you meant? ", askBtn()) : null);
  };
  let t = null;
  search.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { q = search.value; shown = 48; draw(); }, 150); });
  draw();
  const count = DISHES.length + (k.asked?.length || 0);
  main.replaceChildren(
    hero("What shall we cook today?", `${count} dishes from every corner of Nigeria and the world, each with a full step-by-step recipe, local names, substitutes, timers and a cook-along that reads every step to you.`),
    subnav("/chef"),
    h("a", { class: "chef-today", href: `/chef/recipe/${today.id}`, "data-link": "" }, h("span", { class: "chef-today-emoji", "aria-hidden": "true" }, today.emoji),
      h("span", { class: "grow" }, h("small", null, "Today's dish"), h("b", null, today.name), h("span", null, today.line)), icon("next")),
    h("div", { class: "chef-tiles" },
      tile("/chef/pantry", "🧺", "What can I cook?", "Tell me what you have"),
      tile("/chef/plan", "🗓️", "Plan my week", "21 meals, one tap"),
      tile("/chef/shopping", "🛒", "Shopping list", k.shopLeft ? `${k.shopLeft} to buy` : "With naira costs"),
      tile("/chef/ask", "💬", `Ask ${CHEF}`, "Any cooking question")),
    search, groupRow, cuisineRow, catRow, grid, more,
    k.ai ? null : h("p", { class: "notice small" }, icon("shield"), " The AI is off, so only recipes already written can be opened."));
}
const tile = (href, e, title, sub) => h("a", { class: "chef-tile", href, "data-link": "" }, h("span", { class: "chef-tile-e", "aria-hidden": "true" }, e), h("b", null, title), h("small", null, sub));

/* ---------- a recipe ---------- */
function fmtQty(q) {
  if (q == null) return "";
  const whole = Math.floor(q), frac = q - whole;
  const F = [[0.25, "¼"], [0.333, "⅓"], [0.5, "½"], [0.667, "⅔"], [0.75, "¾"]];
  if (whole >= 10 || frac < 0.08) return String(Math.round(q * (q < 10 ? 10 : 1)) / (q < 10 ? 10 : 1)).replace(/\.0$/, "");
  if (frac > 0.92) return String(whole + 1);
  const f = F.reduce((a, b) => (Math.abs(b[0] - frac) < Math.abs(a[0] - frac) ? b : a));
  return `${whole || ""}${f[1]}`;
}
const itemText = (x, factor) => [fmtQty(x.qty == null ? null : x.qty * factor), x.unit, x.item].filter(Boolean).join(" ");

async function loadRecipe(id, lang, box) {
  const dish = dishOf(id) || (await kitchen()).asked?.find((d) => d.id === id);
  box.replaceChildren(h("div", { class: "card chef-writing stack" }, h("div", { class: "chef-pot", "aria-hidden": "true" }, "🍲"),
    h("b", null, `${CHEF} is getting ${dish ? dish.name : "the recipe"} ready…`),
    h("p", { class: "small muted", style: { margin: 0 } }, "The first time a dish is opened she writes it out in full. After that it opens at once, for everyone.")));
  return api.get(`/api/chef/recipe/${encodeURIComponent(id)}?lang=${lang}`);
}

function recipeDoc(r, factor, serves) {
  const blocks = [
    { t: "p", runs: [{ text: r.intro || "" }] },
    { t: "p", runs: [{ text: "Serves: ", b: true }, { text: String(serves) }, { text: "   Time: ", b: true }, { text: mins(r.prep_mins + r.cook_mins) }, { text: "   Cost: ", b: true }, { text: r.cost_naira.low ? `${naira(r.cost_naira.low * factor)} to ${naira(r.cost_naira.high * factor)}` : "–" }] },
    r.halal_note ? { t: "p", runs: [{ text: "Halal: ", b: true }, { text: r.halal_note }] } : null,
    heading("Ingredients"),
  ].filter(Boolean);
  for (const g of r.ingredients) {
    if (g.group) blocks.push(heading(g.group, 3));
    g.items.forEach((x) => blocks.push({ t: "li", ordered: false, depth: 0, runs: [{ text: itemText(x, factor) }, ...(x.local_name ? [{ text: ` (${x.local_name})`, i: true }] : []), ...(x.substitute ? [{ text: ` · instead: ${x.substitute}` }] : [])] }));
  }
  blocks.push(heading("Method"));
  r.steps.forEach((s, i) => {
    blocks.push({ t: "li", ordered: true, n: i + 1, depth: 0, runs: [{ text: `${s.title}. `, b: true }, { text: s.text }, ...(s.minutes ? [{ text: ` (${mins(s.minutes)})`, i: true }] : [])] });
    if (s.look_for) blocks.push({ t: "p", indent: 1, runs: [{ text: "Ready when: ", b: true }, { text: s.look_for }] });
    if (s.tip) blocks.push({ t: "p", indent: 1, runs: [{ text: "Tip: ", b: true }, { text: s.tip }] });
  });
  for (const [title, v] of [["To serve", r.serve], ["Leftovers", r.store]]) if (v) blocks.push(heading(title), { t: "p", runs: [{ text: v }] });
  for (const [title, v] of [["Variations", r.variations], ["Avoid these mistakes", r.mistakes]]) if (v?.length) { blocks.push(heading(title)); v.forEach((x) => blocks.push({ t: "li", ordered: false, depth: 0, runs: [{ text: x }] })); }
  return { title: r.title, kind: CHEF, blocks };
}

export async function chefRecipe({ main, setTitle, params }) {
  setTitle(CHEF, "/chef");
  main.className = "main chef-main";
  await kitchen();
  const id = params.id;
  let lang = getLang();
  const box = h("div", { class: "stack" });
  main.replaceChildren(subnav(""), box);
  let data;
  try { data = await loadRecipe(id, lang, box); } catch (e) {
    if (lang === "ha") { lang = "en"; try { data = await loadRecipe(id, lang, box); toast("The Hausa version couldn't be written just now; here it is in English."); } catch (e2) { e = e2; } }
    if (!data) return box.replaceChildren(h("div", { class: "card empty stack" }, h("p", { class: "muted", style: { margin: 0 } }, e.message), h("a", { class: "btn soft", href: "/chef", "data-link": "" }, icon("back"), "Back to the kitchen")));
  }
  kitchenCache = null;
  const k = await kitchen();
  const draw = () => drawRecipe({ main, box, data, lang, k, setLang: async (l) => {
    if (l === lang) return;
    setLang(l);
    try { data = await loadRecipe(id, l, box); lang = l; } catch (e) { toast(e.message); }
    draw();
  } });
  draw();
}

function drawRecipe({ box, data, lang, k, setLang: switchLang }) {
  const r = data.recipe, dish = data.dish, words = T[lang] || T.en;
  const c = cuisineById(dish.cuisine);
  let serves = r.serves;
  const factor = () => serves / r.serves;
  const fav = { on: k.favourites.includes(dish.id) };
  const ticks = new Set();

  const servesOut = h("b", { class: "chef-serves-n" }, String(serves));
  const ingBox = h("div", { class: "chef-ings" });
  const costOut = h("span");
  const drawIngredients = () => {
    servesOut.textContent = String(serves);
    costOut.textContent = r.cost_naira.low ? `${naira(r.cost_naira.low * factor())}–${naira(r.cost_naira.high * factor())}` : "";
    ingBox.replaceChildren(...r.ingredients.map((g) => h("div", { class: "chef-ing-group" }, g.group ? h("h4", null, g.group) : null,
      h("ul", { class: "chef-ing-list" }, g.items.map((x) => {
        const key = `${g.group}|${x.item}`;
        const cb = h("input", { type: "checkbox", checked: ticks.has(key), "aria-label": x.item });
        cb.addEventListener("change", () => { cb.checked ? ticks.add(key) : ticks.delete(key); li.classList.toggle("got", cb.checked); });
        const li = h("li", { class: ticks.has(key) ? "got" : "" }, h("label", null, cb, h("span", { class: "grow" },
          h("span", { class: "chef-ing-main" }, x.qty != null ? h("b", null, `${fmtQty(x.qty * factor())} ${x.unit}`.trim()) : x.unit ? h("b", null, x.unit) : null, ` ${x.item}`),
          x.local_name ? h("small", { class: "chef-local" }, x.local_name) : null,
          x.note ? h("small", null, x.note) : null,
          x.substitute ? h("small", { class: "chef-sub" }, "Instead: ", x.substitute) : null)));
        return li;
      })))));
  };
  const scaleBtn = (d, label) => h("button", { class: "icon-btn chef-scale", type: "button", "aria-label": label, onclick: () => { serves = Math.max(1, Math.min(60, serves + d)); drawIngredients(); } }, d > 0 ? icon("plus") : "−");

  const favBtn = h("button", { class: "btn soft small", type: "button", "aria-pressed": String(fav.on) });
  const drawFav = () => { favBtn.replaceChildren(icon("heart"), fav.on ? "Saved" : "Save"); favBtn.classList.toggle("on", fav.on); };
  favBtn.addEventListener("click", async () => {
    try { const x = await api.post("/api/chef/favourite", { dish: dish.id, on: !fav.on }); fav.on = !fav.on; k.favourites = x.favourites; drawFav(); toast(fav.on ? "Added to your favourites" : "Removed from favourites"); } catch (e) { toast(e.message); }
  });
  drawFav();
  const shopBtn = h("button", { class: "btn soft small", type: "button" }, icon("plus"), "Shopping list");
  shopBtn.addEventListener("click", async () => {
    const items = r.ingredients.flatMap((g) => g.items.filter((x) => !ticks.has(`${g.group}|${x.item}`)).map((x) => ({ item: x.item, qty: x.qty != null ? `${fmtQty(x.qty * factor())} ${x.unit}`.trim() : x.unit, dish: r.title })));
    try { await api.post("/api/chef/shopping", { items }); kitchenCache = null; toast(ticks.size ? `Added ${items.length} things you don't have yet` : `Added ${items.length} ingredients`); } catch (e) { toast(e.message); }
  });
  const share = () => {
    const text = `${r.title}${r.local_names ? ` (${r.local_names})` : ""}\n\n${words.ingredients}:\n${r.ingredients.flatMap((g) => g.items.map((x) => `• ${itemText(x, factor())}`)).join("\n")}\n\n${words.method}:\n${r.steps.map((s, i) => `${i + 1}. ${s.text}`).join("\n")}\n\nFrom ${CHEF}: ${location.origin}/chef/recipe/${dish.id}`;
    open(`https://wa.me/?text=${encodeURIComponent(text.slice(0, 3500))}`, "_blank", "noopener");
  };
  const cookedBtn = h("button", { class: "btn soft small", type: "button", onclick: () => cookedSheet(dish, r) }, icon("star"), "I cooked this");
  const langSw = h("div", { class: "chef-lang", role: "group", "aria-label": "Language" }, [["en", "English"], ["ha", "Hausa"]].map(([l, label]) =>
    h("button", { type: "button", class: lang === l ? "on" : "", "aria-pressed": String(lang === l), onclick: () => switchLang(l) }, label)));

  const steps = h("ol", { class: "chef-steps" }, r.steps.map((s, i) => h("li", null,
    h("div", { class: "chef-step-head" }, h("span", { class: "chef-step-n" }, String(i + 1)), h("b", { class: "grow" }, s.title),
      s.minutes ? h("button", { class: "chef-timer-btn", type: "button", onclick: () => startTimer(s.minutes, `${r.title}: ${s.title}`) }, icon("clock"), mins(s.minutes)) : null),
    h("p", null, s.text),
    s.look_for ? h("p", { class: "chef-look" }, h("b", null, `${words.lookFor}: `), s.look_for) : null,
    s.tip ? h("p", { class: "chef-tip" }, h("b", null, `${words.tip}: `), s.tip) : null)));
  const listBlock = (title, items) => (items?.length ? h("section", { class: "card stack chef-extra" }, h("h3", null, title), h("ul", null, items.map((x) => h("li", null, x)))) : null);
  const textBlock = (title, text) => (text ? h("section", { class: "card stack chef-extra" }, h("h3", null, title), h("p", null, text)) : null);
  const n = r.nutrition;
  const admin = state.user?.role === "admin";
  const rewrite = admin ? h("button", { class: "btn ghost small", type: "button" }, icon("refresh"), "Write this recipe again") : null;
  rewrite?.addEventListener("click", async () => {
    if (!(await confirmDialog("Write it again?", `${CHEF} will write ${r.title} again (English and Hausa) the next time it is opened. This costs one AI answer.`, "Write again"))) return;
    try { await api.del(`/api/admin/chef/recipe/${encodeURIComponent(dish.id)}`); location.reload(); } catch (e) { toast(e.message); }
  });
  drawIngredients();
  box.replaceChildren(
    h("article", { class: "chef-recipe stack" },
      h("header", { class: "chef-r-head" },
        h("div", { class: "chef-r-emoji", "aria-hidden": "true" }, dish.emoji),
        h("div", { class: "grow" }, h("small", { class: "chef-r-where" }, `${c?.flag || ""} ${c?.name || ""} · ${categoryName(dish.cat)}`), h("h2", null, r.title), r.local_names ? h("p", { class: "chef-r-local" }, r.local_names) : null)),
      langSw,
      r.intro ? h("p", { class: "lead" }, r.intro) : null,
      h("div", { class: "chef-meta" },
        meta("⏱️", "Prep", mins(r.prep_mins) || "–"), meta("🔥", "Cook", mins(r.cook_mins) || "–"),
        meta("📶", "Level", { easy: "Easy", medium: "Medium", hard: "Takes skill" }[r.difficulty]), r.cost_naira.low ? h("div", { class: "chef-meta-i" }, h("span", null, "💰"), h("small", null, "Cost"), costOut) : null),
      r.halal_note ? h("p", { class: "chef-halal" }, h("b", null, "Halal ✓ "), r.halal_note) : null,
      h("a", { class: "btn big block chef-start", href: `/chef/cook/${encodeURIComponent(dish.id)}?serves=${serves}`, "data-link": "", onclick: (e) => { e.currentTarget.href = `/chef/cook/${encodeURIComponent(dish.id)}?serves=${serves}`; } }, icon("play"), words.start),
      h("div", { class: "chef-actions no-export" }, favBtn, shopBtn, cookedBtn,
        h("button", { class: "btn soft small", type: "button", onclick: () => openExport(() => recipeDoc(r, factor(), serves)) }, icon("download"), "PDF / Word"),
        h("button", { class: "btn soft small", type: "button", onclick: share }, icon("chat"), "WhatsApp")),
      h("section", { class: "card stack" },
        h("div", { class: "row between wrap" }, h("h3", { style: { margin: 0 } }, words.ingredients),
          h("div", { class: "chef-serves" }, scaleBtn(-1, "Fewer people"), h("span", null, `${words.serves} `, servesOut), scaleBtn(1, "More people"))),
        ingBox,
        r.equipment.length ? h("p", { class: "small muted", style: { margin: 0 } }, h("b", null, `${words.equipment}: `), r.equipment.join(", ")) : null),
      h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, words.method), steps),
      textBlock(words.serve, r.serve), listBlock(words.mistakes, r.mistakes), listBlock(words.variations, r.variations), textBlock(words.store, r.store),
      n.kcal ? h("section", { class: "card chef-extra" }, h("h3", null, words.nutrition), h("div", { class: "chef-nut" }, nut(n.kcal, "kcal"), nut(n.protein_g, "g protein"), nut(n.carbs_g, "g carbs"), nut(n.fat_g, "g fat"))) : null,
      r.pairs_with.length ? h("p", { class: "small" }, h("b", null, `${words.pairs}: `), r.pairs_with.join(" · ")) : null,
      askBox(dish),
      rewrite));
}
const meta = (e, label, v) => h("div", { class: "chef-meta-i" }, h("span", null, e), h("small", null, label), h("b", null, v));
const nut = (v, label) => (v == null ? null : h("div", null, h("b", null, String(Math.round(v))), h("small", null, label)));

function askBox(dish) {
  const ta = h("textarea", { class: "input", rows: 2, maxlength: 1000, placeholder: `Ask ${CHEF} about this dish: no oven? less pepper? for 20 people?`, "aria-label": "Your question" });
  const out = h("div", { class: "chef-answers", "aria-live": "polite" });
  const history = [];
  const btn = h("button", { class: "btn soft", type: "submit" }, icon("chat"), "Ask");
  const form = h("form", { class: "card stack chef-askbox no-export" }, h("h3", { style: { margin: 0 } }, `Ask ${CHEF}`), out, h("div", { class: "row", style: { gap: "8px", alignItems: "flex-end" } }, h("div", { class: "grow" }, ta), dictation(ta)?.btn || null), btn);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = ta.value.trim(); if (q.length < 4) return toast("Ask a little more.");
    btn.disabled = true;
    const a = h("div", { class: "chef-a" }, h("b", null, q), h("p", { class: "muted" }, "…"));
    out.append(a);
    try { const r = await api.post("/api/chef/ask", { q, dish: dish?.id, history }); a.lastChild.replaceWith(h("p", null, r.answer)); history.push({ q, a: r.answer }); ta.value = ""; } catch (err) { a.lastChild.replaceWith(h("p", { class: "muted" }, err.message)); }
    btn.disabled = false;
  });
  return form;
}

function cookedSheet(dish, r) {
  return sheet(`You cooked ${r.title}!`, (close) => {
    let stars = 0;
    const row = h("div", { class: "chef-stars", role: "radiogroup", "aria-label": "How did it turn out?" });
    const drawStars = () => row.replaceChildren(...[1, 2, 3, 4, 5].map((n) => h("button", { type: "button", class: n <= stars ? "on" : "", "aria-label": `${n} star${n > 1 ? "s" : ""}`, onclick: () => { stars = n; drawStars(); } }, "★")));
    drawStars();
    const note = h("textarea", { class: "input", rows: 3, maxlength: 400, placeholder: "A note for next time: more pepper, less salt, the family loved it…" });
    const save = h("button", { class: "btn block", type: "button" }, icon("check"), "Save to my cooking journal");
    save.addEventListener("click", async () => { try { await api.post("/api/chef/cooked", { dish: dish.id, stars, note: note.value }); toast("Saved in My kitchen. Well done! 👏🏾"); close(true); } catch (e) { toast(e.message); } });
    return h("div", { class: "stack" }, h("p", { class: "muted", style: { margin: 0 } }, "How did it turn out?"), row, note, save);
  });
}

/* ---------- cook-along: one step at a time, read aloud, hands free ---------- */
export async function chefCook({ main, setTitle, params, query, onCleanup }) {
  setTitle("Cook-along", `/chef/recipe/${params.id}`);
  main.className = "main chef-main chef-cook-main";
  const lang = getLang();
  let data;
  try { data = await api.get(`/api/chef/recipe/${encodeURIComponent(params.id)}?lang=${lang}`); } catch (e) {
    try { data = await api.get(`/api/chef/recipe/${encodeURIComponent(params.id)}?lang=en`); } catch { return main.replaceChildren(h("p", { class: "card empty" }, e.message)); }
  }
  const r = data.recipe, words = T[lang] || T.en;
  const serves = Number(query.get("serves")) || r.serves, factor = serves / r.serves;
  let i = -1, reading = true, lock = null;
  const wake = async () => { try { lock = await navigator.wakeLock?.request("screen"); } catch { lock = null; } };
  wake();
  const onVis = () => { if (document.visibilityState === "visible") wake(); };
  document.addEventListener("visibilitychange", onVis);
  onCleanup?.(() => { stopVoice(); try { lock?.release(); } catch { /* fine */ } document.removeEventListener("visibilitychange", onVis); document.removeEventListener("keydown", onKey); });
  const stage = h("div", { class: "chef-cook-stage", "aria-live": "polite" });
  const bar = h("div", { class: "bar" }, h("i"));
  const readBtn = h("button", { class: "btn soft small", type: "button" });
  const drawRead = () => readBtn.replaceChildren(icon(reading ? "speaker" : "stop"), reading ? "Reading aloud" : "Silent");
  readBtn.addEventListener("click", () => { reading = !reading; drawRead(); if (!reading) stopVoice(); else speakNow(); });
  drawRead();
  const textOf = () => (i < 0 ? `${r.title}. ${words.ingredients}: ${r.ingredients.flatMap((g) => g.items.map((x) => itemText(x, factor))).join(", ")}.`
    : `${lang === "ha" ? "Mataki" : "Step"} ${i + 1}. ${r.steps[i].text} ${r.steps[i].look_for ? `${words.lookFor}: ${r.steps[i].look_for}` : ""}`);
  const speakNow = () => { if (reading) say(textOf(), { lang }); };
  const prev = h("button", { class: "btn ghost big", type: "button", onclick: () => move(-1) }, icon("back"), "Back");
  const next = h("button", { class: "btn big grow", type: "button", onclick: () => move(1) });
  const draw = () => {
    bar.firstChild.style.width = `${Math.round(((i + 1) / r.steps.length) * 100)}%`;
    prev.disabled = i < 0;
    next.replaceChildren(i >= r.steps.length - 1 ? "Finished!" : i < 0 ? "I have everything" : "Next step", icon(i >= r.steps.length - 1 ? "check" : "next"));
    if (i < 0) {
      stage.replaceChildren(h("small", { class: "chef-cook-step" }, `Get ready · ${words.serves} ${serves}`), h("h2", null, r.title),
        h("ul", { class: "chef-cook-ings" }, r.ingredients.flatMap((g) => g.items.map((x) => h("li", null, itemText(x, factor), x.local_name ? h("small", null, ` (${x.local_name})`) : null)))));
    } else {
      const s = r.steps[i];
      stage.replaceChildren(h("small", { class: "chef-cook-step" }, `${lang === "ha" ? "Mataki" : "Step"} ${i + 1} / ${r.steps.length}`), h("h2", null, s.title), h("p", { class: "chef-cook-text" }, s.text),
        s.look_for ? h("p", { class: "chef-look" }, h("b", null, `${words.lookFor}: `), s.look_for) : null,
        s.tip ? h("p", { class: "chef-tip" }, h("b", null, `${words.tip}: `), s.tip) : null,
        s.minutes ? h("button", { class: "btn soft big block", type: "button", onclick: () => startTimer(s.minutes, `${r.title}: ${s.title}`) }, icon("clock"), `Start a ${mins(s.minutes)} timer`) : null);
    }
    speakNow();
  };
  const move = (d) => {
    if (i >= r.steps.length - 1 && d > 0) { stopVoice(); say(lang === "ha" ? "Kin gama! Ki ji daɗin abincinki." : "All done! Enjoy your meal."); cookedSheet(data.dish, r).then(() => go(`/chef/recipe/${params.id}`)); return; }
    i = Math.max(-1, Math.min(r.steps.length - 1, i + d)); draw();
  };
  const onKey = (e) => { if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); move(1); } else if (e.key === "ArrowLeft") move(-1); };
  document.addEventListener("keydown", onKey);
  draw();
  main.replaceChildren(h("div", { class: "chef-cook" },
    h("div", { class: "row between" }, h("a", { class: "btn ghost small", href: `/chef/recipe/${params.id}`, "data-link": "" }, icon("x"), "Close"), readBtn,
      h("button", { class: "btn ghost small", type: "button", onclick: speakNow }, icon("refresh"), "Say again")),
    bar, stage, h("div", { class: "row chef-cook-nav" }, prev, next),
    h("p", { class: "small muted center", style: { margin: 0 } }, "The screen stays on while you cook. Timers keep running if you go back to the recipe.")));
}

/* ---------- what can I cook with what I have ---------- */
const PANTRY = ["rice", "beans", "yam", "plantain", "garri", "semovita", "spaghetti", "indomie", "eggs", "chicken", "beef", "fish", "tomatoes", "pepper", "onions", "palm oil", "egusi", "okra", "spinach (alayyahu)", "ugu", "groundnut", "potatoes", "carrots", "flour", "milk", "sugar", "bread"];
export async function chefPantry({ main, setTitle }) {
  setTitle("What can I cook?", "/chef");
  main.className = "main chef-main";
  await kitchen();
  const picked = new Set();
  const ta = h("textarea", { class: "input", rows: 2, maxlength: 600, placeholder: "Or type them: rice, tomatoes, chicken, onions…", "aria-label": "What you have" });
  const chips = h("div", { class: "chef-chips wrap" });
  const drawChips = () => chips.replaceChildren(...PANTRY.map((x) => h("button", { type: "button", class: "chef-chip" + (picked.has(x) ? " on" : ""), "aria-pressed": String(picked.has(x)), onclick: () => { picked.has(x) ? picked.delete(x) : picked.add(x); drawChips(); } }, x)));
  drawChips();
  const out = h("div", { class: "stack", "aria-live": "polite" });
  const btn = h("button", { class: "btn big block", type: "button" }, icon("sparkle"), "Show me what I can cook");
  btn.addEventListener("click", async () => {
    const have = [...picked, ...ta.value.split(/[,\n]+/).map((x) => x.trim()).filter(Boolean)];
    if (!have.length) return toast("Tap what you have, or type it.");
    btn.disabled = true;
    out.replaceChildren(h("div", { class: "card chef-writing" }, h("div", { class: "chef-pot", "aria-hidden": "true" }, "🧺"), h("b", null, `${CHEF} is looking in your kitchen…`)));
    try {
      const r = await api.post("/api/chef/pantry", { have });
      out.replaceChildren(r.tip ? h("p", { class: "chef-tip" }, h("b", null, "Tip: "), r.tip) : null,
        ...(r.ideas.length ? r.ideas.map((x) => { const d = dishOf(x.id); return d ? h("a", { class: "card chef-idea", href: `/chef/recipe/${d.id}`, "data-link": "" }, h("span", { class: "chef-dish-emoji" }, d.emoji),
          h("span", { class: "grow" }, h("b", null, d.name), h("small", null, x.why), x.missing?.length ? h("small", { class: "chef-sub" }, "To buy: ", x.missing.join(", ")) : null), icon("next")) : null; })
          : [h("p", { class: "card empty muted" }, "Nothing came up. Add a few more things you have.")]));
    } catch (e) { out.replaceChildren(h("p", { class: "card empty muted" }, e.message)); }
    btn.disabled = false;
  });
  main.replaceChildren(hero("What can I cook?", "Tap what you have at home. Salt, oil, seasoning and pepper are taken as there."), subnav("/chef/pantry"),
    h("section", { class: "card stack" }, chips, h("div", { class: "row", style: { gap: "8px", alignItems: "flex-end" } }, h("div", { class: "grow" }, ta), dictation(ta)?.btn || null), btn), out);
}

/* ---------- a week of meals ---------- */
function pickDish(title) {
  return sheet(title, (close) => {
    const s = h("input", { class: "input", type: "search", placeholder: "Search dishes", "aria-label": "Search dishes" });
    const list = h("div", { class: "chef-pick" });
    const draw = () => {
      const w = s.value.toLowerCase().split(/\s+/).filter(Boolean);
      const all = [...DISHES, ...(kitchenCache?.asked || [])];
      const fav = all.filter((d) => kitchenCache?.favourites?.includes(d.id));
      const l = (w.length ? all.filter((d) => w.every((x) => `${d.name} ${d.local}`.toLowerCase().includes(x))) : [...fav, ...all.filter((d) => !fav.includes(d))]).slice(0, 60);
      list.replaceChildren(...l.map((d) => h("button", { type: "button", class: "chef-pick-row", onclick: () => close(d.id) }, h("span", null, d.emoji), h("span", { class: "grow" }, h("b", null, d.name), h("small", null, cuisineById(d.cuisine)?.name || "")), kitchenCache?.favourites?.includes(d.id) ? "♥" : null)));
    };
    s.addEventListener("input", draw);
    draw();
    setTimeout(() => s.focus(), 50);
    return h("div", { class: "stack" }, s, list);
  });
}
export async function chefPlan({ main, setTitle }) {
  setTitle("Week plan", "/chef");
  main.className = "main chef-main";
  await kitchen();
  let days = (await api.get("/api/chef/plan")).days;
  let only = "";
  const grid = h("div", { class: "chef-week" });
  const draw = () => grid.replaceChildren(...days.map((d, n) => h("section", { class: "card chef-day" }, h("h3", null, DAYS[n]),
    ...["breakfast", "lunch", "dinner"].map((meal) => {
      const dish = d[meal] ? dishOf(d[meal]) : null;
      return h("div", { class: "chef-slot" }, h("small", null, MEAL_NAMES[meal]),
        dish ? h("a", { href: `/chef/recipe/${dish.id}`, "data-link": "", class: "grow" }, `${dish.emoji} ${dish.name}`) : h("span", { class: "grow muted" }, "—"),
        h("button", { class: "icon-btn", type: "button", "aria-label": `Change ${DAYS[n]} ${meal}`, onclick: async () => { const id = await pickDish(`${DAYS[n]}: ${MEAL_NAMES[meal]}`); if (id) { days = (await api.put("/api/chef/plan", { day: n, meal, dish: id })).days; draw(); } } }, icon(dish ? "refresh" : "plus")),
        dish ? h("button", { class: "icon-btn", type: "button", "aria-label": "Clear", onclick: async () => { days = (await api.put("/api/chef/plan", { day: n, meal, dish: "" })).days; draw(); } }, icon("x")) : null);
    }))));
  draw();
  const fill = async (keep) => { try { days = (await api.post("/api/chef/plan/auto", { keep, cuisines: only === "ng" ? CUISINES.filter((c) => c.group === "ng").map((c) => c.id) : [] })).days; draw(); } catch (e) { toast(e.message); } };
  const onlySel = h("select", { class: "input", "aria-label": "Which food" }, h("option", { value: "" }, "Nigerian and world food"), h("option", { value: "ng" }, "Nigerian food only"));
  onlySel.addEventListener("change", () => { only = onlySel.value; });
  const toShop = h("button", { class: "btn soft", type: "button" }, icon("check"), "Put the week on my shopping list");
  toShop.addEventListener("click", async () => {
    try {
      const r = await api.post("/api/chef/plan/shopping", {});
      kitchenCache = null;
      toast(`${r.added} ingredients added${r.unwritten.length ? `. Open ${r.unwritten.length} recipe${r.unwritten.length === 1 ? "" : "s"} once to add theirs too.` : ""}`);
    } catch (e) { toast(e.message); }
  });
  const exportPlan = () => ({ title: "Our meals this week", kind: CHEF, blocks: [{ t: "table", rows: [{ head: true, cells: [[{ text: "Day" }], [{ text: "Breakfast" }], [{ text: "Lunch" }], [{ text: "Dinner" }]] },
    ...days.map((d, n) => ({ cells: [[{ text: DAYS[n], b: true }], ...["breakfast", "lunch", "dinner"].map((m) => [{ text: d[m] ? dishOf(d[m])?.name || "" : "" }])] }))] }] });
  main.replaceChildren(hero("Plan my week", "Breakfast, lunch and dinner for seven days. Fill it in one tap, change any meal, then send it all to your shopping list."), subnav("/chef/plan"),
    h("div", { class: "card stack" }, onlySel, h("div", { class: "row wrap", style: { gap: "8px" } },
      h("button", { class: "btn", type: "button", onclick: () => fill(true) }, icon("sparkle"), "Fill the empty meals"),
      h("button", { class: "btn soft", type: "button", onclick: () => fill(false) }, icon("refresh"), "A new week"),
      toShop,
      h("button", { class: "btn ghost", type: "button", onclick: () => openExport(exportPlan) }, icon("download"), "PDF / Word"),
      h("button", { class: "btn ghost", type: "button", onclick: async () => { if (await confirmDialog("Clear the week?", "Every meal in the plan will be removed.", "Clear", true)) { days = (await api.post("/api/chef/plan/clear", {})).days; draw(); } } }, icon("trash"), "Clear"))),
    grid);
}

/* ---------- shopping list ---------- */
export async function chefShopping({ main, setTitle }) {
  setTitle("Shopping list", "/chef");
  main.className = "main chef-main";
  await kitchen();
  let list = (await api.get("/api/chef/shopping")).list;
  const box = h("div", { class: "stack" });
  const draw = () => {
    kitchenCache && (kitchenCache.shopLeft = list.filter((x) => !x.done).length);
    const by = new Map();
    for (const x of list) { const k = x.dish || "Other things"; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
    box.replaceChildren(...(list.length ? [...by.entries()].map(([dish, items]) => h("section", { class: "card stack chef-shop" }, h("h3", { style: { margin: 0 } }, dish),
      h("ul", null, items.map((x) => {
        const cb = h("input", { type: "checkbox", checked: x.done, "aria-label": x.item });
        cb.addEventListener("change", async () => { try { list = (await api.patch(`/api/chef/shopping/${x.id}`, { done: cb.checked })).list; draw(); } catch (e) { toast(e.message); } });
        return h("li", { class: x.done ? "got" : "" }, h("label", null, cb, h("span", { class: "grow" }, x.qty ? h("b", null, `${x.qty} `) : null, x.item)));
      }))))
      : [h("div", { class: "card empty" }, h("p", { class: "muted", style: { margin: 0 } }, "Your list is empty. Add a recipe's ingredients from its page, or your week's plan from Week plan."))]));
  };
  draw();
  const add = h("input", { class: "input", maxlength: 140, placeholder: "Add something: 1 derica of rice", "aria-label": "Add to the list" });
  const addForm = h("form", { class: "row", style: { gap: "8px" } }, h("div", { class: "grow" }, add), h("button", { class: "btn", type: "submit" }, icon("plus"), "Add"));
  addForm.addEventListener("submit", async (e) => { e.preventDefault(); if (!add.value.trim()) return; try { list = (await api.post("/api/chef/shopping", { items: [{ item: add.value }] })).list; add.value = ""; draw(); } catch (err) { toast(err.message); } });
  const share = () => {
    const left = list.filter((x) => !x.done);
    if (!left.length) return toast("Nothing left to buy.");
    open(`https://wa.me/?text=${encodeURIComponent(`🛒 Shopping list\n\n${left.map((x) => `• ${x.qty ? `${x.qty} ` : ""}${x.item}`).join("\n")}`.slice(0, 3500))}`, "_blank", "noopener");
  };
  main.replaceChildren(hero("Shopping list", "Tick things off at the market. Send the list to whoever is going."), subnav("/chef/shopping"),
    h("div", { class: "card stack" }, addForm, h("div", { class: "row wrap", style: { gap: "8px" } },
      h("button", { class: "btn soft small", type: "button", onclick: share }, icon("chat"), "Send on WhatsApp"),
      h("button", { class: "btn ghost small", type: "button", onclick: async () => { list = (await api.post("/api/chef/shopping/clear", {})).list; draw(); } }, icon("check"), "Clear what I bought"),
      h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (await confirmDialog("Clear the list?", "Everything on the list will be removed.", "Clear", true)) { list = (await api.post("/api/chef/shopping/clear", { all: true })).list; draw(); } } }, icon("trash"), "Clear all"))),
    box);
}

/* ---------- Ask Chef Simrah ---------- */
const STARTERS = ["How do I make my jollof rice smoky like party jollof?", "My egusi always gets lumpy. What am I doing wrong?", "How do I make soft, fluffy chin chin?", "What can I cook for a family of 8 with ₦10,000?", "Ta yaya zan yi tuwon shinkafa mai laushi?", "How long should I boil goat meat so it is soft?"];
export async function chefAsk({ main, setTitle }) {
  setTitle(`Ask ${CHEF}`, "/chef");
  main.className = "main chef-main";
  await kitchen();
  const box = askBox(null);
  const ta = box.querySelector("textarea");
  main.replaceChildren(hero(`Ask ${CHEF}`, "Anything about cooking: fixing a soup, cooking for a crowd, cooking on a budget, baking without an oven. In English or Hausa."), subnav("/chef/ask"),
    h("div", { class: "chef-chips wrap" }, STARTERS.map((q) => h("button", { type: "button", class: "chef-chip", onclick: () => { ta.value = q; box.requestSubmit(); } }, q))), box);
}

/* ---------- my kitchen: favourites and cooking journal ---------- */
export async function chefMine({ main, setTitle }) {
  setTitle("My kitchen", "/chef");
  main.className = "main chef-main";
  const k = await kitchen(true);
  let cooked = (await api.get("/api/chef/cooked")).cooked;
  const journal = h("div", { class: "stack" });
  const drawJournal = () => journal.replaceChildren(...(cooked.length ? cooked.map((x) => {
    const d = dishOf(x.dish_id);
    return h("div", { class: "card chef-journal" }, h("span", { class: "chef-dish-emoji" }, d?.emoji || "🍽️"),
      h("span", { class: "grow" }, h("b", null, d?.name || x.dish_id), h("small", null, `${new Date(x.at).toLocaleDateString()}${x.stars ? ` · ${"★".repeat(x.stars)}${"☆".repeat(5 - x.stars)}` : ""}`), x.note ? h("small", null, x.note) : null),
      h("button", { class: "icon-btn", type: "button", "aria-label": "Remove", onclick: async () => { cooked = (await api.del(`/api/chef/cooked/${x.id}`)).cooked; drawJournal(); } }, icon("trash")));
  }) : [h("p", { class: "muted small" }, "When you cook a dish, tap “I cooked this” on its page to keep a note for next time.")]));
  drawJournal();
  const favs = k.favourites.map((id) => dishOf(id, k)).filter(Boolean);
  main.replaceChildren(hero("My kitchen", `${favs.length} favourite${favs.length === 1 ? "" : "s"} · ${cooked.length} dish${cooked.length === 1 ? "" : "es"} cooked`), subnav("/chef/mine"),
    h("h3", null, "Favourites"),
    favs.length ? h("div", { class: "chef-grid" }, favs.map((d) => dishCard(d, k))) : h("p", { class: "muted small" }, "Tap Save on any recipe to keep it here."),
    h("h3", null, "Cooking journal"), journal);
}
