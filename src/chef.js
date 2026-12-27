// v1.59 Chef Simrah: recipes for Nigerian dishes from every region and food from around the world (the library is in
// public/js/chef/dishes.js). Each recipe is written in full by the AI the first time anyone opens it, kept for everyone
// (and its version in each other language the same way), so a dish costs one AI answer for the whole app. Also: dishes a learner asks for
// that aren't in the library, "what can I cook with what I have", a week's meal plan (no AI), a shopping list,
// favourites, a cooking journal and Ask Chef Simrah. For everyone (v2.33; it was women only). An administrator can switch it off (src/control.js).
import { randomUUID } from "node:crypto";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { complete, completeJson } from "./engine/ai.js";
import { CATEGORIES, CUISINES, DISHES, askedId, dishById } from "../public/js/chef/dishes.js";
import { answerIn, langName } from "./answerLangs.js";
import { CHEF_LANGS } from "../public/js/talkLangs.js";

export { CHEF_LANGS };
const str = (v, max) => (typeof v === "string" ? v.trim().replace(/[ \t]+/g, " ").slice(0, max) : typeof v === "number" ? String(v) : "");
const arr = (v, n = 8, max = 400) => (Array.isArray(v) ? v : []).map((x) => str(x, max)).filter(Boolean).slice(0, n);
const num = (v, lo, hi) => { if (v === null || v === undefined || v === "") return null; const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * 100) / 100 : null; };
const CATS = new Set(CATEGORIES.map(([c]) => c));
const CUIS = new Set(CUISINES.map((c) => c.id));

let ready = false;
export function ensureChef() {
  if (ready) return;
  db.exec(`CREATE TABLE IF NOT EXISTS chef_recipes (id TEXT NOT NULL, lang TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, by TEXT, PRIMARY KEY (id, lang));
    CREATE TABLE IF NOT EXISTS chef_asked (id TEXT PRIMARY KEY, name TEXT NOT NULL, cuisine TEXT NOT NULL, cat TEXT NOT NULL, line TEXT, by TEXT, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS chef_favs (user_id TEXT NOT NULL, dish_id TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (user_id, dish_id));
    CREATE TABLE IF NOT EXISTS chef_shop (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, item TEXT NOT NULL, qty TEXT, dish TEXT, done INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS chef_plan (user_id TEXT NOT NULL, day INTEGER NOT NULL, meal TEXT NOT NULL, dish_id TEXT NOT NULL, PRIMARY KEY (user_id, day, meal));
    CREATE TABLE IF NOT EXISTS chef_cooked (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, dish_id TEXT NOT NULL, stars INTEGER, note TEXT, at TEXT NOT NULL);`);
  ready = true;
}

/** A dish from the library, or one a learner asked for. */
export function findDish(id) {
  ensureChef();
  const d = dishById(id);
  if (d) return d;
  const a = db.get("SELECT * FROM chef_asked WHERE id=?", String(id || ""));
  return a ? { id: a.id, name: a.name, cuisine: a.cuisine, cat: a.cat, line: a.line || "", local: "", emoji: CATEGORIES.find(([c]) => c === a.cat)?.[2] || "🍽️", asked: true } : null;
}
export const askedDishes = () => { ensureChef(); return db.all("SELECT id FROM chef_asked ORDER BY created_at DESC LIMIT 200").map((r) => findDish(r.id)).filter(Boolean); };
const writtenSet = (lang = "en") => new Set(db.all("SELECT id FROM chef_recipes WHERE lang=?", lang).map((r) => r.id));
export const recipeExists = (id, lang = "en") => { ensureChef(); return !!db.get("SELECT 1 FROM chef_recipes WHERE id=? AND lang=?", id, lang); };
const saved = (id, lang) => { const r = db.get("SELECT data FROM chef_recipes WHERE id=? AND lang=?", id, lang); return r ? parse(r.data, null) : null; };

/* ---------- writing a recipe ---------- */

const SYSTEM = `You are Chef Simrah, a warm, experienced Nigerian home cook and trained chef who teaches anyone, women and men, to cook with confidence. You know every Nigerian region's food (Hausa, Fulani, Kanuri, Yoruba, Igbo, Efik, Ibibio, Urhobo, Ijaw, Edo and more) and the world's cuisines, and you explain them for a Nigerian kitchen: a gas or kerosene stove, pots, a blender or mortar and pestle, ingredients from a Nigerian market or supermarket.
Rules:
- Every recipe is halal: no pork, ham, bacon, lard or pork gelatin, and no alcohol at all (no wine, beer, rum, mirin or liqueur, even "cooked off"); meat is from halal slaughter. If the classic dish uses any of these, give the halal version and say what changed in halal_note.
- Be detailed and exact, like teaching a beginner standing next to you: quantities in cups, tablespoons, teaspoons, grams and pieces (add Nigerian market measures such as a derica or a paint bucket where helpful), heat level (low, medium, high), how long, and what it should look, smell or sound like when each step is done.
- Name ingredients the way Nigerian markets know them, with the Hausa, Yoruba or Igbo name where there is one, and a substitute that is easy to find in Nigeria for anything imported or hard to get.
- Costs are realistic Nigerian market prices in naira for the whole recipe as written (today's prices, roughly).
- Keep it safe: food hygiene, cooking meat and fish through, and hot oil.`;

const SCHEMA = `{
 "title": "the dish's name",
 "local_names": "its names in Hausa, Yoruba, Igbo or other languages (empty if none)",
 "intro": "2 to 3 warm sentences: what the dish is, where it comes from and when it is eaten",
 "origin": "region or country",
 "serves": 4,
 "prep_mins": 20, "cook_mins": 45,
 "difficulty": "easy" | "medium" | "hard",
 "cost_naira": { "low": 3500, "high": 6000 },
 "halal_note": "one sentence (what was changed for halal, or that it is naturally halal)",
 "ingredients": [ { "group": "For the soup", "items": [ { "qty": 2, "unit": "cups", "item": "egusi (ground melon seeds)", "note": "", "local_name": "agushi", "substitute": "" } ] } ],
 "equipment": ["pot", "blender"],
 "steps": [ { "title": "short step title", "text": "the full instruction, 2 to 5 sentences", "minutes": 10, "tip": "a chef's tip (optional)", "look_for": "how you know it is done" } ],
 "serve": "how to serve it and what with",
 "store": "how to keep leftovers and reheat",
 "variations": ["up to 4 variations"],
 "mistakes": ["up to 4 common mistakes and how to avoid them"],
 "nutrition": { "kcal": 450, "protein_g": 25, "carbs_g": 40, "fat_g": 18 },
 "pairs_with": ["dishes or drinks it goes with"]
}
qty is a number (use decimals such as 0.5) or null for "to taste"; minutes is the time that step takes (0 if none). 6 to 14 steps. nutrition is per serving, an estimate. If what was asked for is not a real food or drink, return {"not_food": true} only.`;

function clean(r, dish) {
  const steps = (Array.isArray(r.steps) ? r.steps : []).slice(0, 18).map((s, i) => ({
    title: str(s?.title, 90) || `Step ${i + 1}`, text: str(s?.text, 1200), minutes: num(s?.minutes, 0, 600) || 0, tip: str(s?.tip, 400), look_for: str(s?.look_for, 300),
  })).filter((s) => s.text);
  const ingredients = (Array.isArray(r.ingredients) ? r.ingredients : []).slice(0, 8).map((g) => ({
    group: str(g?.group, 60),
    items: (Array.isArray(g?.items) ? g.items : []).slice(0, 30).map((x) => ({ qty: num(x?.qty, 0, 100000), unit: str(x?.unit, 30), item: str(x?.item, 140), note: str(x?.note, 160), local_name: str(x?.local_name, 80), substitute: str(x?.substitute, 160) })).filter((x) => x.item),
  })).filter((g) => g.items.length);
  if (!steps.length || !ingredients.length) throw new HttpError(502, "Chef Simrah's recipe came back incomplete. Try again in a moment.");
  const cost = r.cost_naira || {};
  const n = r.nutrition || {};
  return {
    id: dish.id, title: str(r.title, 120) || dish.name, local_names: str(r.local_names, 200) || dish.local || "", intro: str(r.intro, 900), origin: str(r.origin, 80),
    serves: num(r.serves, 1, 100) || 4, prep_mins: num(r.prep_mins, 0, 2000) || 0, cook_mins: num(r.cook_mins, 0, 5000) || 0,
    difficulty: ["easy", "medium", "hard"].includes(r.difficulty) ? r.difficulty : "medium",
    cost_naira: { low: num(cost.low, 0, 10_000_000), high: num(cost.high, 0, 10_000_000) },
    halal_note: str(r.halal_note, 300), ingredients, equipment: arr(r.equipment, 12, 60), steps,
    serve: str(r.serve, 600), store: str(r.store, 600), variations: arr(r.variations, 5), mistakes: arr(r.mistakes, 5),
    nutrition: { kcal: num(n.kcal, 0, 5000), protein_g: num(n.protein_g, 0, 500), carbs_g: num(n.carbs_g, 0, 1000), fat_g: num(n.fat_g, 0, 500) },
    pairs_with: arr(r.pairs_with, 6, 80),
  };
}

const writing = new Map(); // id:lang → promise, so two people opening the same new dish pay once
async function writeEnglish(user, dish) {
  const data = await completeJson({
    system: SYSTEM, purpose: "chef", userId: user.id, maxTokens: 4000,
    messages: [{ role: "user", parts: [{ text: `Write Chef Simrah's full recipe for: ${dish.name}${dish.line ? ` (${dish.line})` : ""}. Cuisine: ${CUISINES.find((c) => c.id === dish.cuisine)?.name || "any"}.${dish.local ? ` Also known as ${dish.local}.` : ""}\n\nReturn ONLY a JSON object with exactly these keys:\n${SCHEMA}` }] }],
  });
  if (data?.not_food) throw new HttpError(422, "That doesn't look like a dish or drink. Try another name.", { notFood: true });
  return clean(data || {}, dish);
}
async function writeIn(l, user, en, dish) {
  const name = langName(l);
  const data = await completeJson({
    system: `${SYSTEM}\nYou now write in ${name}, the way a ${name} speaker who cooks well explains it to a friend. ${answerIn(l)} Keep dish names, and English words that ${name}-speaking cooks use themselves (such as Maggi, blender, oven).`,
    purpose: "chef", userId: user.id, maxTokens: 4500,
    messages: [{ role: "user", parts: [{ text: `Translate this recipe into ${name}. Keep the same JSON keys and structure, keep every number, and translate every text value. Return ONLY the JSON.\n\n${JSON.stringify(en)}` }] }],
  });
  const r = clean(data || {}, dish);
  // Numbers come from the English recipe so scaling and timers can never drift between the two.
  r.serves = en.serves; r.prep_mins = en.prep_mins; r.cook_mins = en.cook_mins; r.cost_naira = en.cost_naira; r.nutrition = en.nutrition; r.difficulty = en.difficulty;
  r.steps.forEach((s, i) => { s.minutes = en.steps[i]?.minutes ?? s.minutes; });
  return r;
}

/** The recipe in English or another of her languages: { recipe, fresh } (fresh: the AI wrote it just now, which counts as a question). */
export async function getRecipe(user, id, lang = "en", { ai = true } = {}) {
  ensureChef();
  const dish = findDish(id);
  if (!dish) throw new HttpError(404, "That dish isn't in Chef Simrah's kitchen.");
  const l = CHEF_LANGS.includes(lang) ? lang : "en";
  const have = saved(dish.id, l);
  if (have) return { recipe: have, dish, fresh: false };
  if (!ai) throw new HttpError(409, "This recipe hasn't been written yet, and the AI is off. Ask the administrator to switch it on.");
  const key = `${dish.id}:${l}`;
  if (!writing.has(key)) {
    writing.set(key, (async () => {
      let en = saved(dish.id, "en");
      if (!en) { en = await writeEnglish(user, dish); store(dish.id, "en", en, user); }
      if (l === "en") return en;
      const t = await writeIn(l, user, en, dish);
      store(dish.id, l, t, user);
      return t;
    })().finally(() => writing.delete(key)));
  }
  return { recipe: await writing.get(key), dish, fresh: true };
}
function store(id, lang, data, user) {
  db.run("INSERT OR REPLACE INTO chef_recipes (id, lang, data, created_at, by) VALUES (?,?,?,?,?)", id, lang, json(data), now(), user?.id || null);
}
export function forgetRecipe(id) { ensureChef(); return db.run("DELETE FROM chef_recipes WHERE id=?", String(id)).changes; }

/* ---------- a dish that isn't in the library ---------- */

const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
/** Library dishes matching a search, best first. */
export function searchDishes(q, n = 40) {
  const words = norm(q).split(" ").filter((w) => w.length > 1);
  if (!words.length) return [];
  const all = [...DISHES, ...askedDishes()];
  return all.map((d) => {
    const hay = norm(`${d.name} ${d.local} ${d.line}`);
    let s = 0;
    for (const w of words) if (hay.includes(w)) s += norm(d.name).includes(w) ? 3 : 1;
    if (norm(d.name) === norm(q)) s += 10;
    return { d, s };
  }).filter((x) => x.s >= words.length).sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.d);
}
/** A learner asks for a dish by name: the library's own if it has it, otherwise a new dish whose recipe is written now. */
export async function requestDish(user, name) {
  ensureChef();
  const typed = str(name, 80).replace(/[<>]/g, "");
  if (typed.length < 3) throw new HttpError(400, "Type the dish's name, like Miyan taushe or Chicken shawarma.");
  const hit = DISHES.find((d) => norm(d.name) === norm(typed) || (d.local && norm(d.local) === norm(typed)));
  if (hit) return { dish: hit, existed: true };
  const id = askedId(typed);
  if (id.length < 4) throw new HttpError(400, "Type the dish's name in letters.");
  const known = findDish(id);
  if (known) return { dish: known, existed: true };
  const guess = await completeJson({
    system: "You sort dishes. Answer with JSON only.", purpose: "chef", userId: user.id, maxTokens: 200, fast: true,
    messages: [{ role: "user", parts: [{ text: `Dish asked for: "${typed}".\nIs this a real food or drink? Return {"food": true|false, "name": "its usual name", "cuisine": one of ${[...CUIS].join(", ")}, "cat": one of ${[...CATS].join(", ")}, "line": "a short description under 70 characters"}.` }] }],
  });
  if (!guess?.food) throw new HttpError(422, "That doesn't look like a dish or drink. Try another name.", { notFood: true });
  const dish = { id, name: str(guess.name, 80) || typed, cuisine: CUIS.has(guess.cuisine) ? guess.cuisine : "ng", cat: CATS.has(guess.cat) ? guess.cat : "soup", line: str(guess.line, 90) };
  db.run("INSERT OR IGNORE INTO chef_asked (id, name, cuisine, cat, line, by, created_at) VALUES (?,?,?,?,?,?,?)", dish.id, dish.name, dish.cuisine, dish.cat, dish.line, user.id, now());
  return { dish: findDish(id), existed: false };
}

/* ---------- what can I cook with what I have ---------- */

export async function pantry(user, have, { ai = true } = {}) {
  const items = (Array.isArray(have) ? have : String(have || "").split(/[,\n]+/)).map((x) => str(x, 40)).filter(Boolean).slice(0, 30);
  if (!items.length) throw new HttpError(400, "Tell Chef Simrah what you have, like rice, tomatoes, chicken, onions.");
  const local = () => {
    const ws = items.map(norm).flatMap((w) => w.split(" ")).filter((w) => w.length > 2);
    return DISHES.map((d) => ({ d, s: ws.filter((w) => norm(`${d.name} ${d.line} ${d.local}`).includes(w)).length })).filter((x) => x.s).sort((a, b) => b.s - a.s).slice(0, 8)
      .map(({ d }) => ({ id: d.id, why: d.line, missing: [] }));
  };
  if (!ai) return { ideas: local(), ai: false };
  const list = DISHES.map((d) => `${d.id}: ${d.name}`).join("\n");
  const data = await completeJson({
    system: SYSTEM, purpose: "chef", userId: user.id, maxTokens: 1500, fast: true,
    messages: [{ role: "user", parts: [{ text: `I have: ${items.join(", ")}.\nAssume I also have salt, oil, water, seasoning cubes and pepper.\nFrom this list of dishes, choose up to 8 I can cook now or with one or two cheap extra things, the best first, mixing Nigerian and other dishes:\n${list}\n\nReturn ONLY {"ideas": [{"id": "dish id from the list", "why": "one sentence on why it suits what I have", "missing": ["anything I'd need to buy"]}], "tip": "one useful tip about using these ingredients"}` }] }],
  });
  const ideas = (Array.isArray(data?.ideas) ? data.ideas : []).map((x) => ({ id: str(x?.id, 80), why: str(x?.why, 240), missing: arr(x?.missing, 4, 60) })).filter((x) => dishById(x.id)).slice(0, 8);
  return { ideas: ideas.length ? ideas : local(), tip: str(data?.tip, 300), ai: true };
}

/* ---------- Ask Chef Simrah ---------- */

export async function askChef(user, { q, dishId = "", history = [] }) {
  const question = str(q, 1000);
  if (question.length < 4) throw new HttpError(400, "Ask Chef Simrah a cooking question.");
  const dish = dishId ? findDish(dishId) : null;
  const r = dish ? saved(dish.id, "en") : null;
  const ctx = r ? `We are cooking ${r.title}. Ingredients: ${r.ingredients.flatMap((g) => g.items.map((x) => `${x.qty ?? ""} ${x.unit} ${x.item}`.trim())).join("; ")}. Steps: ${r.steps.map((s, i) => `${i + 1}. ${s.title}`).join(" ")}` : dish ? `We are talking about ${dish.name}.` : "";
  const past = (Array.isArray(history) ? history : []).slice(-4).map((h) => `Q: ${str(h?.q, 300)}\nA: ${str(h?.a, 500)}`).join("\n");
  const text = await complete({
    system: `${SYSTEM}\nAnswer like a friendly chef beside her in the kitchen: practical, short (under 180 words unless a recipe is asked for), with exact amounts and times. Use simple English, or the language she writes in. If something is unsafe (spoiled food, undercooked chicken), say so plainly.`,
    messages: [{ role: "user", parts: [{ text: [ctx, past ? `Earlier:\n${past}` : "", `Question: ${question}`].filter(Boolean).join("\n\n") }] }],
    maxTokens: 700, purpose: "chef", userId: user.id, fast: true,
  });
  return { answer: String(text || "").trim().slice(0, 3000) };
}

/* ---------- favourites, journal, shopping list, week plan ---------- */

export const favourites = (userId) => { ensureChef(); return db.all("SELECT dish_id FROM chef_favs WHERE user_id=? ORDER BY at DESC", userId).map((r) => r.dish_id); };
export function setFavourite(userId, dishId, on) {
  ensureChef();
  if (!findDish(dishId)) throw new HttpError(404, "Not found.");
  if (on) db.run("INSERT OR IGNORE INTO chef_favs (user_id, dish_id, at) VALUES (?,?,?)", userId, dishId, now());
  else db.run("DELETE FROM chef_favs WHERE user_id=? AND dish_id=?", userId, dishId);
  return favourites(userId);
}
export function cooked(userId) { ensureChef(); return db.all("SELECT id, dish_id, stars, note, at FROM chef_cooked WHERE user_id=? ORDER BY at DESC LIMIT 100", userId); }
export function noteCooked(userId, { dishId, stars, note, at = null }) {
  ensureChef();
  if (!findDish(dishId)) throw new HttpError(404, "Not found.");
  const s = num(stars, 1, 5);
  db.run("INSERT INTO chef_cooked (id, user_id, dish_id, stars, note, at) VALUES (?,?,?,?,?,?)", "ck_" + randomUUID(), userId, dishId, s ? Math.round(s) : null, str(note, 400) || null, at || now());
  return cooked(userId);
}
export function removeCooked(userId, id) { ensureChef(); db.run("DELETE FROM chef_cooked WHERE id=? AND user_id=?", String(id), userId); return cooked(userId); }

export const shopping = (userId) => { ensureChef(); return db.all("SELECT id, item, qty, dish, done FROM chef_shop WHERE user_id=? ORDER BY done, dish, at", userId).map((r) => ({ ...r, done: !!r.done })); };
export function addShopping(userId, items = []) {
  ensureChef();
  const list = (Array.isArray(items) ? items : []).slice(0, 80);
  const have = new Set(db.all("SELECT lower(item) AS i, coalesce(dish,'') AS d FROM chef_shop WHERE user_id=? AND done=0", userId).map((r) => `${r.i}|${r.d}`));
  for (const x of list) {
    const item = str(x?.item, 140); if (!item) continue;
    const dish = str(x?.dish, 100);
    if (have.has(`${item.toLowerCase()}|${dish}`)) continue;
    have.add(`${item.toLowerCase()}|${dish}`);
    db.run("INSERT INTO chef_shop (id, user_id, item, qty, dish, done, at) VALUES (?,?,?,?,?,0,?)", "sh_" + randomUUID(), userId, item, str(x?.qty, 40) || null, dish || null, now());
  }
  if (db.get("SELECT COUNT(*) AS n FROM chef_shop WHERE user_id=?", userId).n > 300) throw new HttpError(400, "The shopping list is full. Clear what you've bought first.");
  return shopping(userId);
}
export function updateShopping(userId, id, { done }) { ensureChef(); db.run("UPDATE chef_shop SET done=? WHERE id=? AND user_id=?", done ? 1 : 0, String(id), userId); return shopping(userId); }
export function clearShopping(userId, { all = false } = {}) { ensureChef(); db.run(`DELETE FROM chef_shop WHERE user_id=?${all ? "" : " AND done=1"}`, userId); return shopping(userId); }

export const MEALS = ["breakfast", "lunch", "dinner"];
export function weekPlan(userId) {
  ensureChef();
  const rows = db.all("SELECT day, meal, dish_id FROM chef_plan WHERE user_id=?", userId);
  const days = Array.from({ length: 7 }, () => ({}));
  for (const r of rows) if (days[r.day] && findDish(r.dish_id)) days[r.day][r.meal] = r.dish_id;
  return days;
}
export function setPlanSlot(userId, day, meal, dishId) {
  ensureChef();
  const d = Number(day);
  if (!(d >= 0 && d < 7) || !MEALS.includes(meal)) throw new HttpError(400, "Choose a day and a meal.");
  if (!dishId) db.run("DELETE FROM chef_plan WHERE user_id=? AND day=? AND meal=?", userId, d, meal);
  else { if (!findDish(dishId)) throw new HttpError(404, "Not found."); db.run("INSERT OR REPLACE INTO chef_plan (user_id, day, meal, dish_id) VALUES (?,?,?,?)", userId, d, meal, dishId); }
  return weekPlan(userId);
}
/** Fills the week with a varied plan (no AI): Nigerian breakfasts, a rice or beans lunch, soup and swallow dinners. */
export function autoPlan(userId, { cuisines = [], keep = true, seed = Date.now() } = {}) {
  ensureChef();
  const want = new Set((Array.isArray(cuisines) ? cuisines : []).filter((c) => CUIS.has(c)));
  const pool = (cats) => DISHES.filter((d) => cats.includes(d.cat) && (!want.size || want.has(d.cuisine)));
  let x = Math.abs(Number(seed) || 1) % 2147483647 || 1;
  const rnd = () => { x = (x * 48271) % 2147483647; return x / 2147483647; };
  const pick = (list, used) => { const free = list.filter((d) => !used.has(d.id)); const from = free.length ? free : list; return from.length ? from[Math.floor(rnd() * from.length)] : null; };
  const fallback = (cats) => DISHES.filter((d) => cats.includes(d.cat));
  const plans = { breakfast: ["breakfast", "snack", "bread"], lunch: ["rice", "beans", "pasta", "salad"], dinner: ["soup", "grill", "fish"] };
  const current = weekPlan(userId);
  const used = new Set();
  for (let day = 0; day < 7; day++) for (const meal of MEALS) {
    if (keep && current[day][meal]) { used.add(current[day][meal]); continue; }
    const list = pool(plans[meal]);
    const d = pick(list.length ? list : fallback(plans[meal]), used);
    if (d) { used.add(d.id); db.run("INSERT OR REPLACE INTO chef_plan (user_id, day, meal, dish_id) VALUES (?,?,?,?)", userId, day, meal, d.id); }
  }
  return weekPlan(userId);
}
export function clearPlan(userId) { ensureChef(); db.run("DELETE FROM chef_plan WHERE user_id=?", userId); return weekPlan(userId); }
/** The week's ingredients for the shopping list: from the recipes already written; the rest are named so she opens them. */
export function planShopping(userId) {
  const ids = [...new Set(weekPlan(userId).flatMap((d) => Object.values(d)))];
  const items = [], unwritten = [];
  for (const id of ids) {
    const r = saved(id, "en");
    if (!r) { unwritten.push(findDish(id)?.name || id); continue; }
    for (const g of r.ingredients) for (const it of g.items) items.push({ item: it.item, qty: [it.qty, it.unit].filter((v) => v !== null && v !== "").join(" "), dish: r.title });
  }
  return { list: addShopping(userId, items), added: items.length, unwritten };
}

/* ---------- the kitchen at a glance ---------- */

export function kitchen(userId) {
  ensureChef();
  const en = writtenSet("en");
  return {
    written: [...en], asked: askedDishes(), favourites: favourites(userId),
    cookedCount: db.get("SELECT COUNT(*) AS n FROM chef_cooked WHERE user_id=?", userId).n,
    shopLeft: db.get("SELECT COUNT(*) AS n FROM chef_shop WHERE user_id=? AND done=0", userId).n,
  };
}
/** For Build ahead: per cuisine, how many recipes are written, in English and in each language. */
export function chefState() {
  ensureChef();
  const sets = Object.fromEntries(CHEF_LANGS.map((l) => [l, writtenSet(l)]));
  return CUISINES.map((c) => { const list = DISHES.filter((d) => d.cuisine === c.id); return { id: c.id, name: `${c.flag} ${c.name}`, total: list.length, written: list.filter((d) => sets.en.has(d.id)).length, langs: Object.fromEntries(CHEF_LANGS.map((l) => [l, list.filter((d) => sets[l].has(d.id)).length])) }; });
}
