// v1.62 Brain Games that use the AI, kept cheap: every call is short and on the fast model, and every answer is kept and
// shared, so the same question from anyone after that costs nothing.
//   Twenty Questions  Simrah thinks of something (an animal, a profession, an invention…); the learner asks yes/no questions. The
//                     answer to "secret + question" is kept for everyone, so common questions are free after the first.
//   Explain It        The learner explains a topic in a few sentences (from their own lessons or a list); Simrah scores
//                     how clear and correct it is, says what was missing, and gives a better version. One call a try.
//   Reasoning Puzzles Word links and reasoning questions written ahead in shared batches of 20 (one call per batch), checked
//                     on the phone, so playing costs nothing and works offline.
// Each call a learner causes counts towards the plan's "AI game turns a day"; answers that were already kept do not.
import { createHash, randomUUID } from "node:crypto";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { completeJson } from "./engine/ai.js";
import { PUZZLES, PUZZLE_KINDS } from "../public/js/games/riddles.js";

let ready = false;
export function ensureAiGames() {
  if (ready) return;
  db.exec(`CREATE TABLE IF NOT EXISTS ai_game_answers (key TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS ai_game_turns (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS ai_game_turns_user ON ai_game_turns (user_id, created_at);
    CREATE TABLE IF NOT EXISTS ai_game_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, secret TEXT NOT NULL, state TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS ai_game_sessions_user ON ai_game_sessions (user_id, created_at);
    CREATE TABLE IF NOT EXISTS ai_puzzles (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, q TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS ai_puzzles_q ON ai_puzzles (kind, q);
    CREATE TABLE IF NOT EXISTS ai_batches (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, created_at TEXT NOT NULL);`);
  ready = true;
}

const hash = (s) => createHash("sha256").update(s).digest("hex");
const since24 = () => new Date(Date.now() - 86400_000).toISOString();
export const aiGameTurnsToday = (user) => { ensureAiGames(); return db.get("SELECT COUNT(*) AS n FROM ai_game_turns WHERE user_id=? AND created_at>=?", user.id, since24()).n; };
const spend = (user, kind) => db.run("INSERT INTO ai_game_turns (id, user_id, kind, created_at) VALUES (?,?,?,?)", randomUUID(), user.id, kind, now());
const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/* ---------- Twenty Questions (v1.62 "Guess the Secret") ---------- */
// [name, other accepted names, category, a hint that doesn't give it away]
export const SECRETS = [
  ["goat", ["he goat", "she goat"], "animal", "Common in markets and at Sallah."], ["camel", [], "animal", "Found in the far north."], ["crocodile", ["alligator"], "animal", "Lives in rivers."],
  ["elephant", [], "animal", "The largest land animal."], ["lion", [], "animal", "Called the king."], ["tortoise", ["turtle"], "animal", "A favourite in Nigerian folk tales."],
  ["mosquito", [], "animal", "Small, and it spreads disease."], ["bee", ["honey bee", "honeybee"], "animal", "Makes something sweet."], ["parrot", [], "animal", "It can copy words."],
  ["horse", [], "animal", "Ridden at the Durbar."], ["snail", [], "animal", "Slow, and eaten in the south."], ["hippopotamus", ["hippo"], "animal", "Heavy and lives in water."],
  ["pangolin", [], "animal", "Covered in scales, and heavily trafficked."], ["leopard", [], "animal", "A spotted big cat."], ["chicken", ["hen", "fowl", "cock", "rooster"], "animal", "Found in many compounds."],
  ["eagle", [], "animal", "On Nigeria's coat of arms."], ["shark", [], "animal", "A sea hunter."], ["giraffe", [], "animal", "Very tall."], ["owl", [], "animal", "Awake at night."], ["ant", ["ants"], "animal", "Works in a colony."],
  ["jollof rice", ["jollof"], "food", "Debated across West Africa."], ["suya", [], "food", "Sold at night with onions."], ["pounded yam", ["iyan"], "food", "Eaten with soup."],
  ["moi moi", ["moin moin", "moi-moi"], "food", "Made from beans."], ["akara", ["bean cake", "kosai"], "food", "Fried for breakfast."], ["egusi soup", ["egusi"], "food", "Made from melon seeds."],
  ["tuwo", ["tuwo shinkafa", "tuwo masara"], "food", "A northern swallow."], ["plantain", ["dodo"], "food", "Often fried."], ["chin chin", ["chinchin"], "food", "A crunchy snack."],
  ["garri", ["gari", "eba"], "food", "Made from cassava."], ["kilishi", [], "food", "Dried meat from the north."], ["puff puff", ["puff-puff", "puffpuff"], "food", "A fried dough snack."],
  ["mango", [], "food", "A seasonal fruit."], ["coconut", [], "food", "Hard shell, water inside."], ["bread", [], "food", "Baked, eaten with tea."], ["pepper soup", ["peppersoup"], "food", "Hot and spicy."],
  ["umbrella", [], "object", "Useful in the rainy season."], ["generator", ["gen"], "object", "Noisy, and used when there is no light."], ["phone", ["mobile phone", "cell phone", "smartphone"], "object", "You may be holding it now."],
  ["keke napep", ["keke", "tricycle"], "object", "A three-wheeled transport."], ["okada", ["motorcycle", "motorbike"], "object", "Two wheels, carries passengers."], ["calculator", [], "object", "Allowed in some exams."],
  ["stethoscope", [], "object", "Doctors listen with it."], ["mirror", [], "object", "Shows your face."], ["clock", ["wall clock"], "object", "Tells the time."], ["television", ["tv"], "object", "News and football."],
  ["fan", ["ceiling fan", "standing fan"], "object", "Keeps you cool."], ["kettle", [], "object", "Boils water."], ["key", [], "object", "Opens a lock."], ["prayer mat", ["prayer rug", "sajjada"], "object", "Used five times a day by many."],
  ["wristwatch", ["watch"], "object", "Worn on the wrist."], ["candle", [], "object", "Lights up when there's no power."], ["bucket", [], "object", "Carries water."], ["broom", [], "object", "Used to sweep."],
  ["textbook", ["book"], "object", "Students carry it."], ["laptop", ["computer"], "object", "Folds open."], ["passport", [], "object", "Needed to travel abroad."], ["ladder", [], "object", "Used to climb."],
  ["zuma rock", [], "place", "A famous rock near Abuja."], ["olumo rock", [], "place", "A famous rock in Abeokuta."], ["yankari", ["yankari game reserve"], "place", "A game reserve with warm springs."],
  ["kano", [], "place", "An ancient city with dye pits."], ["lagos", [], "place", "Nigeria's busiest city."], ["abuja", [], "place", "The capital."], ["sahara desert", ["sahara"], "place", "The largest hot desert."],
  ["mecca", ["makkah"], "place", "Muslims face it in prayer."], ["river niger", ["niger river", "niger"], "place", "Nigeria is named after it."], ["mount everest", ["everest"], "place", "The highest mountain."],
  ["eiffel tower", [], "place", "A tower in Paris."], ["hospital", [], "place", "Doctors work there."], ["library", [], "place", "Full of books."], ["airport", [], "place", "Planes take off there."],
  ["market", [], "place", "Where you haggle."], ["mosque", ["masjid"], "place", "A place of worship."], ["school", [], "place", "Where you have classes."], ["bank", [], "place", "Keeps money."],
  ["moon", [], "nature", "Seen at night, changes shape."], ["sun", [], "nature", "A star that gives us day."], ["delta", ["river delta"], "nature", "The Niger forms a large one."], ["harmattan", [], "nature", "Dry and dusty, in December."],
  ["volcano", [], "nature", "A mountain that erupts."], ["ocean", ["sea"], "nature", "Salty and very large."], ["rainforest", ["tropical rainforest"], "nature", "Dense, wet and green."], ["baobab tree", ["baobab"], "nature", "A huge tree with a wide trunk."],
  ["lightning", [], "nature", "Comes with thunder."], ["sand", [], "nature", "Found in deserts and beaches."], ["palm tree", ["oil palm", "palm"], "nature", "Gives oil and wine."], ["snow", [], "nature", "Cold and white, rare in Nigeria."],
  ["heart", [], "science", "Pumps blood."], ["atom", [], "science", "The building block of matter."], ["magnet", [], "science", "Attracts iron."], ["electricity", ["power", "light"], "science", "NEPA used to supply it."],
  ["gravity", [], "science", "Why things fall."], ["oxygen", [], "science", "Needed to breathe."], ["brain", [], "science", "Controls the body."], ["vaccine", [], "science", "Prevents diseases."],
  ["internet", [], "science", "Connects computers worldwide."], ["robot", [], "science", "A machine that can work by itself."], ["satellite", [], "science", "Orbits the earth."], ["dna", [], "science", "Carries genetic information."],
  ["football", ["soccer", "ball"], "sport", "The Super Eagles play it."], ["chess", [], "sport", "A board game of kings."], ["boxing", [], "sport", "Fought with gloves."], ["swimming", [], "sport", "Done in a pool."],
  ["drum", ["talking drum", "gangan"], "music", "It can 'talk'."], ["guitar", [], "music", "Has six strings."], ["piano", ["keyboard"], "music", "Black and white keys."], ["flute", [], "music", "Blown to make music."],
  // v1.63.1 for adult learners: professions, inventions and institutions.
  ["accountant", ["chartered accountant"], "profession", "Works with financial statements."], ["surgeon", [], "profession", "Operates."], ["pilot", [], "profession", "Flies for a living."],
  ["architect", [], "profession", "Designs buildings."], ["lawyer", ["barrister", "solicitor", "attorney"], "profession", "Called to the Bar."], ["pharmacist", [], "profession", "Dispenses medicines."],
  ["journalist", ["reporter"], "profession", "Reports the news."], ["civil engineer", ["engineer"], "profession", "Builds roads and bridges."], ["nurse", [], "profession", "Cares for patients on the ward."],
  ["economist", [], "profession", "Studies scarcity and choice."], ["judge", [], "profession", "Presides in court."], ["diplomat", ["ambassador"], "profession", "Represents a country abroad."],
  ["printing press", ["press"], "invention", "Gutenberg made books cheap."], ["telephone", [], "invention", "Bell is credited with it."], ["aeroplane", ["airplane", "plane", "aircraft"], "invention", "The Wright brothers, 1903."],
  ["penicillin", [], "invention", "Fleming noticed mould killing bacteria."], ["steam engine", [], "invention", "Powered the industrial revolution."], ["light bulb", ["bulb", "electric light"], "invention", "Edison improved it."],
  ["radio", [], "invention", "Sound sent through the air."], ["compass", [], "invention", "Points north."], ["paper money", ["banknote", "naira note"], "invention", "Replaced cowries and coins in many places."],
  ["united nations", ["un"], "institution", "Founded in 1945."], ["ecowas", [], "institution", "West African states together."], ["central bank of nigeria", ["cbn", "central bank"], "institution", "Sets the monetary policy rate."],
  ["inec", ["independent national electoral commission"], "institution", "Runs elections in Nigeria."], ["world health organization", ["who"], "institution", "A UN agency for health."], ["african union", ["au"], "institution", "Headquartered in Addis Ababa."],
];
const CATS = { animal: "an animal", food: "a food or dish", object: "an everyday object", place: "a place", nature: "something in nature", science: "something from science", sport: "a sport or game", music: "a musical instrument", profession: "a profession", invention: "an invention or discovery", institution: "an institution or organisation" };
const isGuess = (secret, text) => { const t = norm(text).replace(/^(is it|it is|its|is this|is that|i think it is|i guess|my guess is|the answer is)\s+/, "").replace(/^(an?|the)\s+/, "").replace(/\?$/, ""); return [secret[0], ...secret[1]].some((n) => { const a = norm(n); return t === a || t === `${a}s` || `${t}s` === a; }); };
const mentions = (secret, text) => { const t = ` ${norm(text)} `; return [secret[0], ...secret[1]].some((n) => n.length > 2 && t.includes(` ${norm(n)} `)); };

export function startSecret(user) {
  ensureAiGames();
  const recent = new Set(db.all("SELECT secret FROM ai_game_sessions WHERE user_id=? AND kind='secret' ORDER BY created_at DESC LIMIT 80", user.id).map((r) => r.secret));
  const fresh = SECRETS.filter((s) => !recent.has(s[0]));
  const pick = (fresh.length ? fresh : SECRETS)[Math.floor(Math.random() * (fresh.length || SECRETS.length))];
  const id = randomUUID();
  db.run("INSERT INTO ai_game_sessions (id, user_id, kind, secret, state, created_at) VALUES (?,?,?,?,?,?)", id, user.id, "secret", pick[0], json({ asked: [], hints: 0, done: false, won: false }), now());
  db.run("DELETE FROM ai_game_sessions WHERE created_at < ?", new Date(Date.now() - 30 * 86400_000).toISOString());
  return { id, category: pick[2], categoryName: CATS[pick[2]], max: 20 };
}
const sessionOf = (user, id) => {
  ensureAiGames();
  const r = db.get("SELECT * FROM ai_game_sessions WHERE id=? AND user_id=? AND kind='secret'", String(id || ""), user.id);
  if (!r) throw new HttpError(404, "That game has ended. Start a new one.");
  const secret = SECRETS.find((s) => s[0] === r.secret);
  return { r, secret, s: parse(r.state, {}) };
};
const save = (r, s) => db.run("UPDATE ai_game_sessions SET state=? WHERE id=?", json(s), r.id);
const finish = (secret, s) => ({ done: true, won: s.won, secret: secret[0], asked: s.asked.length, score: s.won ? Math.max(10, (21 - s.asked.length - s.hints * 2) * 50) : 0 });

/** One yes/no question. A question about this secret that anyone asked before is answered free. */
export async function askSecret(user, id, question, { limit = () => {} } = {}) {
  const { r, secret, s } = sessionOf(user, id);
  if (s.done) return finish(secret, s);
  const q = String(question || "").trim().slice(0, 160);
  if (q.length < 3) throw new HttpError(400, "Ask a yes or no question.");
  if (isGuess(secret, q) || mentions(secret, q) && /^(is it|is this|it is|are you|is the answer)/i.test(q)) return guessSecret(user, id, q);
  const key = hash(`secret|${secret[0]}|${norm(q)}`);
  let a = parse(db.get("SELECT data FROM ai_game_answers WHERE key=?", key)?.data, null);
  const paid = !a;
  if (!a) {
    limit();
    const raw = await completeJson({
      system: "You answer a 20-questions game truthfully and briefly. Never say or hint the secret's name. Answer with JSON only.",
      purpose: "games-ai", userId: user.id, fast: true, maxTokens: 60,
      messages: [{ role: "user", parts: [{ text: `The secret is: ${secret[0]} (${CATS[secret[2]]}). The player asks: "${q}"\nAnswer about the secret as most people would understand it. Return ONLY {"a": "yes" | "no" | "sometimes" | "unclear", "note": "at most 8 words, never naming the secret"}` }] }],
    });
    const ans = ["yes", "no", "sometimes", "unclear"].includes(raw?.a) ? raw.a : "unclear";
    let note = String(raw?.note || "").slice(0, 80);
    if (mentions(secret, note)) note = "";
    a = { a: ans, note };
    db.run("INSERT OR REPLACE INTO ai_game_answers (key, data, created_at) VALUES (?,?,?)", key, json(a), now());
    spend(user, "secret");
  }
  s.asked.push([q, a.a, a.note]);
  if (s.asked.length >= 20) s.done = true;
  save(r, s);
  return { answer: a.a, note: a.note, asked: s.asked.length, cached: !paid, ...(s.done ? finish(secret, s) : {}) };
}
export function guessSecret(user, id, guess) {
  const { r, secret, s } = sessionOf(user, id);
  if (s.done) return finish(secret, s);
  const ok = isGuess(secret, guess);
  s.asked.push([String(guess).slice(0, 160), ok ? "right" : "wrong", ""]);
  if (ok) { s.done = true; s.won = true; } else if (s.asked.length >= 20) s.done = true;
  save(r, s);
  return { right: ok, asked: s.asked.length, ...(s.done ? finish(secret, s) : {}) };
}
export function hintSecret(user, id) {
  const { r, secret, s } = sessionOf(user, id);
  if (s.done) return finish(secret, s);
  s.hints = (s.hints || 0) + 1;
  save(r, s);
  return { hint: s.hints === 1 ? secret[3] : `It starts with "${secret[0][0].toUpperCase()}" and has ${secret[0].replace(/ /g, "").length} letters.`, hints: s.hints };
}
export function giveUpSecret(user, id) { const { r, secret, s } = sessionOf(user, id); s.done = true; save(r, s); return finish(secret, s); }

/* ---------- Explain It ---------- */
const TOPICS = ["Photosynthesis", "Inflation", "Supply and demand", "The water cycle", "Gravity", "Osmosis", "Democracy", "Fractions", "Simple interest", "Compound interest", "The rule of law", "Climate change",
  "Opportunity cost", "Pythagoras' theorem", "Respiration", "Federalism", "Electric current", "Erosion", "The food chain", "Vaccination", "Budgeting", "Separation of powers", "Diffusion", "Acids and bases",
  "Speed and velocity", "Probability", "The circulatory system", "Malaria and its prevention", "Exchange rates", "Entrepreneurship", "Debit and credit", "The internet", "Artificial intelligence", "Saving and investing", "Human rights", "Pollution"];
export function teachTopics(user) {
  ensureAiGames();
  const mine = db.all("SELECT DISTINCT t.title FROM topics t JOIN packs p ON p.id=t.pack_id WHERE p.user_id=? AND p.status='ready' ORDER BY RANDOM() LIMIT 6", user.id).map((r) => r.title.replace(/^lesson \d+[:.]\s*/i, "").slice(0, 80));
  const shuffled = [...TOPICS].sort(() => Math.random() - 0.5).slice(0, 8 - Math.min(4, mine.length));
  return { mine: mine.slice(0, 4), general: shuffled };
}
export async function explainIt(user, { topic, text }, { limit = () => {} } = {}) {
  ensureAiGames();
  const t = String(topic || "").trim().slice(0, 100), x = String(text || "").trim().slice(0, 900);
  if (t.length < 3) throw new HttpError(400, "Choose a topic to explain.");
  if (x.split(/\s+/).length < 8) throw new HttpError(400, "Explain it in at least a sentence or two.");
  const key = hash(`teach|${norm(t)}|${norm(x)}`);
  let r = parse(db.get("SELECT data FROM ai_game_answers WHERE key=?", key)?.data, null);
  if (!r) {
    limit();
    const raw = await completeJson({
      system: "You are a fair, encouraging examiner for Nigerian learners and adults. Judge a short explanation for being correct and clear to a beginner. Answer with JSON only.",
      purpose: "games-ai", userId: user.id, fast: true, maxTokens: 320,
      messages: [{ role: "user", parts: [{ text: `Topic: ${t}\nThe learner's explanation:\n<text>\n${x}\n</text>\nReturn ONLY {"score": 0-100 for correctness and clarity, "verdict": "one short sentence", "good": ["up to 2 things done well"], "missing": ["up to 2 important things missing or wrong"], "better": "a clear model explanation in 2-3 sentences"}` }] }],
    });
    const list = (v) => (Array.isArray(v) ? v : []).map((s) => String(s).slice(0, 160)).filter(Boolean).slice(0, 2);
    r = { score: Math.max(0, Math.min(100, Math.round(Number(raw?.score) || 0))), verdict: String(raw?.verdict || "").slice(0, 200), good: list(raw?.good), missing: list(raw?.missing), better: String(raw?.better || "").slice(0, 600) };
    db.run("INSERT OR REPLACE INTO ai_game_answers (key, data, created_at) VALUES (?,?,?)", key, json(r), now());
    spend(user, "teach");
  }
  return r;
}

/* ---------- Reasoning Puzzles (word links and reasoning), written ahead and shared ---------- */
export function sharedPuzzles(after = 0) {
  ensureAiGames();
  return db.all("SELECT id, kind, data FROM ai_puzzles WHERE id>? ORDER BY id LIMIT 2000", Number(after) || 0).map((r) => ({ id: r.id, kind: r.kind, q: parse(r.data, null) })).filter((x) => x.q);
}
/** A shared batch, at most one per kind every 10 minutes and 40 a day for the whole app, so cost stays tiny. */
export function canWriteBatch(kind) {
  ensureAiGames();
  const last = db.get("SELECT created_at FROM ai_batches WHERE kind=? ORDER BY id DESC LIMIT 1", kind)?.created_at;
  if (last && Date.now() - Date.parse(last) < 10 * 60_000) return false;
  return db.get("SELECT COUNT(*) AS n FROM ai_batches WHERE created_at>=?", since24()).n < 40;
}
export async function writePuzzles(kind, n = 20, userId = null) {
  ensureAiGames();
  if (!PUZZLE_KINDS.some((k) => k.id === kind)) throw new HttpError(400, "Choose word links or reasoning.");
  db.run("INSERT INTO ai_batches (kind, created_at) VALUES (?,?)", kind, now());
  const have = [...PUZZLES[kind].map((p) => p[0]), ...db.all("SELECT q FROM ai_puzzles WHERE kind=? ORDER BY id DESC LIMIT 60", kind).map((r) => r.q)];
  // v1.63.1 adult reasoning: Remote Associates word links, and short reasoning questions with one exact answer.
  const what = kind === "link"
    ? 'word-link puzzles (the Remote Associates Test) for adults. Each "q" is exactly: "Which one word goes with all three? A · B · C", where the one answer word joins each of A, B and C as a common English compound or phrase (like cottage · Swiss · cake → cheese). Use everyday adult vocabulary, including work, money and study'
    : "short reasoning questions for adults in the style of the Cognitive Reflection Test, number and letter sequences, deduction, percentages, simple interest and everyday Nigerian numbers in naira. Each has ONE exact answer: a whole number (digits only, no commas or units), or one word. Check your arithmetic twice. Nothing childish, no jokes about people, religion or tribes"
  const data = await completeJson({
    system: "You write fair, clean puzzles for Nigerian learners. Answer with JSON only.", purpose: "games-puzzles", userId, fast: true, maxTokens: 2500,
    messages: [{ role: "user", parts: [{ text: `Write ${n} new ${what}. Don't repeat these:\n${have.slice(-50).join("\n")}\n\nReturn ONLY {"puzzles": [{"q": "the puzzle", "answers": ["main answer", "other accepted spellings"], "hint": "a short hint", "why": "one short sentence explaining the answer"}]}` }] }],
  });
  let added = 0;
  for (const x of (Array.isArray(data?.puzzles) ? data.puzzles : []).slice(0, n)) {
    const q = String(x?.q || "").trim().slice(0, 240);
    const answers = (Array.isArray(x?.answers) ? x.answers : []).map((a) => String(a).trim().toLowerCase().slice(0, 60)).filter(Boolean).slice(0, 5);
    if (q.length < 3 || !answers.length) continue;
    added += db.run("INSERT OR IGNORE INTO ai_puzzles (kind, q, data, created_at) VALUES (?,?,?,?)", kind, q, json([q, answers, String(x?.hint || "").slice(0, 120), String(x?.why || "").slice(0, 200)]), now()).changes;
  }
  return added;
}
