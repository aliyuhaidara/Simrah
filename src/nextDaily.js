// v2.72 Simrah Next, the daily habit: a Today card at the top of a new chat (a streak of days with Simrah, a word a day
// in the person's Nigerian language with a one-tap quiz, today's sales and the next reminder), and the + menu's tools
// answering as cards in the chat. No AI is used for any of it.
import { db, now } from "./db.js";
import { ledgerList, ledgerReport, nextOn, prefsOf, routineList, tables } from "./simrahNext.js";

/** Everyday words people use, kept short so they can be trusted. [word, meaning]. */
export const WORDS = {
  ha: { name: "Hausa", list: [["Sannu", "Hello"], ["Na gode", "Thank you"], ["Ruwa", "Water"], ["Abinci", "Food"], ["Kasuwa", "Market"], ["Gida", "Home"],
    ["Kuɗi", "Money"], ["Aiki", "Work"], ["Makaranta", "School"], ["Littafi", "Book"], ["Aboki", "Friend"], ["Yau", "Today"], ["Gobe", "Tomorrow"], ["Jiya", "Yesterday"],
    ["Mota", "Car"], ["Hanya", "Road"], ["Rana", "Sun"], ["Lafiya", "Health, well-being"], ["Barka da safe", "Good morning"], ["Sai anjima", "See you later"]] },
  yo: { name: "Yorùbá", list: [["Ẹ káàárọ̀", "Good morning"], ["Ẹ ṣé", "Thank you"], ["Omi", "Water"], ["Oúnjẹ", "Food"], ["Ọjà", "Market"], ["Ilé", "House, home"],
    ["Owó", "Money"], ["Iṣẹ́", "Work"], ["Ilé-ìwé", "School"], ["Ìwé", "Book"], ["Ọ̀rẹ́", "Friend"], ["Òní", "Today"], ["Ọ̀la", "Tomorrow"], ["Àná", "Yesterday"],
    ["Ọkọ̀", "Vehicle"], ["Ọ̀nà", "Road, way"], ["Oòrùn", "Sun"], ["Ọmọ", "Child"], ["Bàbá", "Father"], ["Ìyá", "Mother"]] },
  ig: { name: "Igbo", list: [["Ụtụtụ ọma", "Good morning"], ["Daalụ", "Thank you"], ["Mmiri", "Water"], ["Nri", "Food"], ["Ahịa", "Market"], ["Ụlọ", "House, home"],
    ["Ego", "Money"], ["Ọrụ", "Work"], ["Ụlọ akwụkwọ", "School"], ["Akwụkwọ", "Book"], ["Enyi", "Friend"], ["Taa", "Today"], ["Echi", "Tomorrow"], ["Ụnyaahụ", "Yesterday"],
    ["Ụgbọ ala", "Car"], ["Ụzọ", "Road, way"], ["Anyanwụ", "Sun"], ["Nwa", "Child"], ["Nna", "Father"], ["Nne", "Mother"]] },
  pcm: { name: "Pidgin", list: [["How far?", "Hello, how are you?"], ["Abeg", "Please"], ["Wetin", "What"], ["Chop", "Eat, food"], ["Wahala", "Trouble"], ["No wahala", "No problem"],
    ["Sabi", "Know, be good at"], ["Pikin", "Child"], ["Una", "You (all)"], ["Gist", "News, a chat"], ["Oga", "Boss"], ["Waka", "Walk, go"], ["Na so", "That's how it is"],
    ["Comot", "Leave, go out"], ["Dey", "Is, are, stay"], ["Kpele", "Sorry"], ["Ginger", "Motivate, excite"], ["Japa", "Leave the country"], ["Shakara", "Showing off"], ["Yawa", "Big trouble"]] },
};
const DAILY_LANGS = Object.keys(WORDS);
export const dailyLang = (lang) => (DAILY_LANGS.includes(lang) ? lang : "ha");

const ymd = (tz, d = new Date()) => { try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d); } catch { return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(d); } };
const dayNo = (day) => Math.floor(Date.parse(`${day}T12:00:00Z`) / 86_400_000);

/** The day's word and a three-choice question about it (the same for everyone on that day, in that language). */
export function wordOfDay(lang, day) {
  const L = WORDS[dailyLang(lang)], n = dayNo(day), i = ((n % L.list.length) + L.list.length) % L.list.length;
  const [word, meaning] = L.list[i];
  const others = [L.list[(i + 7) % L.list.length][1], L.list[(i + 13) % L.list.length][1]];
  const choices = [meaning, ...others];
  const shift = n % 3; const rotated = [...choices.slice(shift), ...choices.slice(0, shift)];
  return { lang: dailyLang(lang), language: L.name, word, meaning, choices: rotated, answer: rotated.indexOf(meaning), day };
}

function dailyTable() {
  db.exec("CREATE TABLE IF NOT EXISTS next_daily (user_id TEXT PRIMARY KEY, last_day TEXT, streak INTEGER NOT NULL DEFAULT 0, best INTEGER NOT NULL DEFAULT 0, words INTEGER NOT NULL DEFAULT 0, word_day TEXT, updated_at TEXT)");
}
/** Counts today towards the streak (once a day): yesterday continues it, a gap starts again at 1. */
export function touchStreak(userId, tz = "Africa/Lagos") {
  dailyTable();
  const today = ymd(tz), row = db.get("SELECT * FROM next_daily WHERE user_id=?", userId);
  if (row?.last_day === today) return row;
  const streak = row?.last_day && dayNo(today) - dayNo(row.last_day) === 1 ? row.streak + 1 : 1;
  const best = Math.max(streak, row?.best || 0);
  db.run(`INSERT INTO next_daily (user_id, last_day, streak, best, words, updated_at) VALUES (?,?,?,?,0,?)
    ON CONFLICT(user_id) DO UPDATE SET last_day=excluded.last_day, streak=excluded.streak, best=excluded.best, updated_at=excluded.updated_at`, userId, today, streak, best, now());
  return db.get("SELECT * FROM next_daily WHERE user_id=?", userId);
}
/** The answer to today's word question. A right first answer adds to the words learned. */
export function answerWord(user, choice, tz = "Africa/Lagos") {
  dailyTable();
  const today = ymd(tz), w = wordOfDay(prefsOf(user.id).lang, today), right = Number(choice) === w.answer;
  const row = touchStreak(user.id, tz);
  let words = row.words;
  if (right && row.word_day !== today) { db.run("UPDATE next_daily SET words=words+1, word_day=? WHERE user_id=?", today, user.id); words += 1; }
  return { right, meaning: w.meaning, word: w.word, words };
}

/** Everything on the Today card, only from the features that are on for this person. */
export function todayFor(user, tz = "Africa/Lagos") {
  tables();
  const row = touchStreak(user.id, tz), today = ymd(tz), out = { day: today, streak: row.streak, best: row.best, words: row.words };
  if (nextOn("dailyWord", user)) out.word = { ...wordOfDay(prefsOf(user.id).lang, today), done: row.word_day === today };
  if (nextOn("business", user)) {
    const rows = ledgerList(user, { limit: 300 }).filter((r) => r.day === today);
    out.book = { sales: rows.filter((r) => r.kind === "sale").reduce((s, r) => s + r.amount, 0), spent: rows.filter((r) => r.kind === "expense").reduce((s, r) => s + r.amount, 0), entries: rows.length };
  }
  if (nextOn("routines", user)) { const next = routineList(user)[0]; if (next) out.routine = { text: next.text, at: next.next_at }; }
  return out;
}

/** "My book": today, this week and who owes, in one card with buttons. */
export function bookCard(user, tz = "Africa/Lagos") {
  const day = ledgerReport(user, { report: true, period: "today" }, { tz });
  const week = ledgerReport(user, { report: true, period: "week" }, { tz });
  const owed = ledgerReport(user, { report: "owed" }, { tz });
  const pick = (c, label) => (c.rows || []).filter(([k]) => /Sales|Spent|Profit|Loss/.test(k)).map(([k, v]) => [`${label} · ${k.toLowerCase()}`, v]);
  const rows = [...pick(day, "Today"), ...pick(week, "This week")];
  const total = (owed.rows || []).find(([k]) => k === "Total");
  if (total) rows.push(["Owed to you", total[1]]);
  const md = `**My book**\n\n${rows.map(([a, b]) => `- ${a}: **${b}**`).join("\n")}`;
  return { type: "book", title: "My book", rows: rows.length ? rows : [["Today", "nothing written yet"]], note: rows.length ? "" : "Write sales and costs in plain words: \"sold 3 bags of rice for 45k\", \"spent 2k on transport\".", debtors: owed.debtors || [], md };
}
/** "My routines" as a card with a Stop button for each. */
export function routinesCard(user) {
  const list = routineList(user);
  return { type: "routines", title: list.length ? "Your routines" : "No routines yet", rows: [], items: list.slice(0, 20).map((r) => ({ id: r.id, text: r.text, when: r.days ? r.when : r.once_at })),
    note: list.length ? "" : "Say it in plain words: \"remind me every weekday at 6:30am to pray\".", md: list.length ? `**Your routines**\n\n${list.map((r) => `- ${r.text}: ${r.when}`).join("\n")}` : "You have no routines yet." };
}
/** The word of the day as a card with three answers to tap. */
export function wordCard(user, tz = "Africa/Lagos") {
  const w = wordOfDay(prefsOf(user.id).lang, ymd(tz));
  return { type: "word", title: `${w.language} word of the day`, rows: [], word: w.word, choices: w.choices, note: "What does it mean? Tap an answer.", md: `**${w.language} word of the day: ${w.word}**\n\nWhat does it mean? ${w.choices.join(" · ")}` };
}
