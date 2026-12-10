// v1.61 Brain Games. The games themselves run on the phone and work offline (public/js/games/); the server keeps the
// plays (sent in batches, so offline plays arrive later), works out the brain profile, the streak and the weekly
// league, gives each learner trivia from their own lessons, and keeps extra trivia questions written ahead by an
// administrator (one AI call per 20 questions, shared by everyone). Playing never costs AI money.
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { completeJson } from "./engine/ai.js";
import { TRIVIA, TRIVIA_CATS } from "../public/js/games/trivia.js";

export const GAME_IDS = ["trivia", "ayo", "sudoku", "sequence", "memory", "quickmaths", "word", "colour", "schulte", "merge", "secret", "teach", "riddles",
  "whot", "wordgrid", "chess", "ludo", "draughts", "picwords", "codebreak", "nonogram", "oddone", "pattern"]; // offline reasoning and memory games
export const TABLE_GAMES = ["whot", "wordgrid", "chess", "ludo", "draughts"];
export const GAME_NAMES = { whot: "Whot", wordgrid: "Word Grid", chess: "Chess", ludo: "Ludo", draughts: "Draughts", ayo: "Ayo", trivia: "General Knowledge", picwords: "Picture Words", codebreak: "Code Breaker", nonogram: "Nonogram",
  sudoku: "Sudoku", sequence: "Number Sequences", memory: "Spatial Memory", quickmaths: "Mental Arithmetic", word: "Word of the Day", colour: "Stroop Test", schulte: "Schulte Table", merge: "Number Merge", secret: "Twenty Questions", teach: "Explain It", riddles: "Reasoning Puzzles", oddone: "Odd One Out", pattern: "Pattern Pulse" };
export const SKILLS = ["memory", "logic", "maths", "language", "focus", "strategy", "knowledge"];
const MAX_DAY = 300; // plays a day that count, so the league stays fair

let ready = false;
export function ensureGames() {
  if (ready) return;
  db.exec(`CREATE TABLE IF NOT EXISTS games_plays (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, game TEXT NOT NULL, skill TEXT NOT NULL, score INTEGER NOT NULL, points INTEGER NOT NULL, level INTEGER NOT NULL DEFAULT 1, day TEXT NOT NULL, played_at TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS games_plays_user ON games_plays (user_id, played_at);
    CREATE TABLE IF NOT EXISTS games_profile (user_id TEXT PRIMARY KEY, hidden INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS games_trivia (id INTEGER PRIMARY KEY AUTOINCREMENT, cat TEXT NOT NULL, q TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS games_trivia_q ON games_trivia (cat, q);`);
  ready = true;
}

const lagosDay = (iso) => new Date(new Date(iso).getTime() + 3600_000).toISOString().slice(0, 10); // West Africa Time
/** Monday of this week, in West Africa Time. */
export function weekStartDay(at = Date.now()) {
  const d = new Date(at + 3600_000);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back)).toISOString().slice(0, 10);
}

/** Plays from the phone, possibly made offline: [{ id, game, skill, score, points, level, at }]. */
export function syncPlays(user, plays = [], { hidden } = {}) {
  ensureGames();
  if (typeof hidden === "boolean") db.run("INSERT INTO games_profile (user_id, hidden, updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET hidden=excluded.hidden, updated_at=excluded.updated_at", user.id, hidden ? 1 : 0, now());
  let added = 0;
  const nowMs = Date.now();
  for (const p of (Array.isArray(plays) ? plays : []).slice(0, 200)) {
    const id = String(p?.id || "");
    if (!/^[a-z0-9_-]{8,64}$/i.test(id) || !GAME_IDS.includes(p.game) || !SKILLS.includes(p.skill)) continue;
    const t = Date.parse(p.at);
    const at = Number.isFinite(t) && t <= nowMs + 60_000 && t > nowMs - 30 * 86400_000 ? new Date(t).toISOString() : new Date().toISOString();
    const day = lagosDay(at);
    if (db.get("SELECT COUNT(*) AS n FROM games_plays WHERE user_id=? AND day=?", user.id, day).n >= MAX_DAY) continue;
    const pts = Math.max(0, Math.min(100, Math.round(Number(p.points) || 0)));
    const score = Math.max(0, Math.min(10_000_000, Math.round(Number(p.score) || 0)));
    const level = Math.max(1, Math.min(50, Math.round(Number(p.level) || 1)));
    added += db.run("INSERT OR IGNORE INTO games_plays (id, user_id, game, skill, score, points, level, day, played_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
      `${user.id}:${id}`.slice(0, 120), user.id, p.game, p.skill, score, pts, level, day, at, now()).changes;
  }
  return { added };
}

const nameOf = (u) => {
  const parts = String(u.name || "").trim().split(/\s+/).filter(Boolean);
  return parts.length ? `${parts[0]}${parts[1] ? ` ${parts[1][0].toUpperCase()}.` : ""}` : "A learner";
};
/** The learner's brain profile, streak, best scores and this week's league. */
export function overview(user) {
  ensureGames();
  const skills = {};
  for (const s of SKILLS) {
    const rows = db.all("SELECT points FROM games_plays WHERE user_id=? AND skill=? ORDER BY played_at DESC LIMIT 20", user.id, s);
    skills[s] = rows.length ? Math.round((rows.reduce((n, r) => n + r.points, 0) / rows.length) * 10) : 0; // 0 to 1000
  }
  const total = db.get("SELECT COALESCE(SUM(points),0) AS xp, COUNT(*) AS plays FROM games_plays WHERE user_id=?", user.id);
  const days = db.all("SELECT DISTINCT day FROM games_plays WHERE user_id=? ORDER BY day DESC LIMIT 400", user.id).map((r) => r.day);
  const best = Object.fromEntries(db.all("SELECT game, MAX(score) AS best FROM games_plays WHERE user_id=? GROUP BY game", user.id).map((r) => [r.game, r.best]));
  const week = weekStartDay();
  const league = db.all(`SELECT u.id, u.name, SUM(g.points) AS xp FROM games_plays g JOIN users u ON u.id=g.user_id
      LEFT JOIN games_profile p ON p.user_id=g.user_id WHERE g.day>=? AND COALESCE(p.hidden,0)=0 GROUP BY g.user_id ORDER BY xp DESC LIMIT 20`, week);
  const mine = db.get("SELECT COALESCE(SUM(points),0) AS xp FROM games_plays WHERE user_id=? AND day>=?", user.id, week).xp;
  const rank = mine ? db.get(`SELECT COUNT(*) AS n FROM (SELECT user_id, SUM(points) AS xp FROM games_plays WHERE day>=? GROUP BY user_id) t WHERE t.xp > ?`, week, mine).n + 1 : null;
  const hidden = !!db.get("SELECT hidden FROM games_profile WHERE user_id=?", user.id)?.hidden;
  return {
    skills, xp: total.xp, plays: total.plays, days, best, hidden,
    league: { week, me: { xp: mine, rank }, top: league.map((r, i) => ({ rank: i + 1, name: nameOf(r), xp: r.xp, me: r.id === user.id })) },
    trivia: db.get("SELECT COUNT(*) AS n, MAX(id) AS last FROM games_trivia").n,
  };
}

/** Extra trivia written ahead (after the id the phone already has). */
export function sharedTrivia(after = 0) {
  ensureGames();
  return db.all("SELECT id, cat, data FROM games_trivia WHERE id>? ORDER BY id LIMIT 2000", Number(after) || 0).map((r) => ({ id: r.id, cat: r.cat, q: parse(r.data, null) })).filter((x) => x.q);
}

/** Questions from the learner's own courses (multiple choice and true/false), for the trivia wheel's "My lessons". */
export function lessonTrivia(user, n = 60) {
  const rows = db.all(`SELECT q.type, q.prompt, q.options, q.answer, q.explanation FROM questions q JOIN packs p ON p.id=q.pack_id
      WHERE p.user_id=? AND p.status='ready' AND q.type IN ('mcq','tf') ORDER BY RANDOM() LIMIT ?`, user.id, n);
  const out = [];
  for (const r of rows) {
    if (r.type === "tf") { out.push([r.prompt, ["True", "False"], /^t/i.test(r.answer) ? 0 : 1, r.explanation || ""]); continue; }
    const opts = parse(r.options, []);
    const i = Number(r.answer);
    if (Array.isArray(opts) && opts.length >= 2 && Number.isInteger(i) && opts[i] != null) out.push([r.prompt, opts.map(String).slice(0, 5), i, r.explanation || ""]);
  }
  return out;
}

/* ---------- trivia written ahead by the AI (administrators, Build ahead) ---------- */
export const triviaState = () => { ensureGames(); const by = Object.fromEntries(db.all("SELECT cat, COUNT(*) AS n FROM games_trivia GROUP BY cat").map((r) => [r.cat, r.n])); return TRIVIA_CATS.map((c) => ({ id: c.id, name: `${c.emoji} ${c.name}`, own: TRIVIA[c.id]?.length || 0, added: by[c.id] || 0 })); };
export async function writeTrivia(admin, cat, n = 20) {
  ensureGames();
  const c = TRIVIA_CATS.find((x) => x.id === cat);
  if (!c) throw new HttpError(400, "Choose a category.");
  const have = [...(TRIVIA[cat] || []).map((q) => q[0]), ...db.all("SELECT q FROM games_trivia WHERE cat=? ORDER BY id DESC LIMIT 80", cat).map((r) => r.q)];
  const data = await completeJson({
    system: "You write accurate, fun quiz questions for Nigerian learners from primary school to university. Every fact must be correct and not disputed. Answer with JSON only.",
    purpose: "games-trivia", userId: admin.id, fast: true, maxTokens: 3500,
    messages: [{ role: "user", parts: [{ text: `Write ${n} new multiple-choice trivia questions in the category "${c.name}"${cat === "nigeria" ? " (Nigerian culture, places, people, states and life)" : cat === "islam" ? " (basic, agreed-upon Islamic knowledge for Muslim learners)" : ""}. Mix easy, medium and hard. Don't repeat these:\n${have.slice(-60).join("\n")}\n\nReturn ONLY {"questions": [{"q": "question", "options": ["four", "short", "options", "here"], "answer": index 0-3, "why": "one short sentence"}]}` }] }],
  });
  let added = 0;
  for (const x of (Array.isArray(data?.questions) ? data.questions : []).slice(0, n)) {
    const q = String(x?.q || "").trim().slice(0, 240);
    const opts = (Array.isArray(x?.options) ? x.options : []).map((o) => String(o).trim().slice(0, 90)).filter(Boolean);
    const a = Number(x?.answer);
    if (q.length < 8 || opts.length !== 4 || !(a >= 0 && a < 4) || new Set(opts).size !== 4) continue;
    added += db.run("INSERT OR IGNORE INTO games_trivia (cat, q, data, created_at) VALUES (?,?,?,?)", cat, q, json([q, opts, a, String(x?.why || "").trim().slice(0, 200)]), now()).changes;
  }
  return added;
}

/** v1.62 More shared trivia for a category when learners are running out of questions they haven't seen: at most one
 * batch of 20 per category every 10 minutes and 40 batches a day for the whole app. */
export async function topUpTrivia(cat) {
  if (!TRIVIA_CATS.some((c) => c.id === cat)) throw new HttpError(400, "Choose a category.");
  const { canWriteBatch } = await import("./aiGames.js");
  if (!canWriteBatch(`trivia:${cat}`)) return { added: 0, later: true };
  db.run("INSERT INTO ai_batches (kind, created_at) VALUES (?,?)", `trivia:${cat}`, now());
  return { added: await writeTrivia({ id: null }, cat, 20) };
}

/* ---------- v1.61 challenges (play the same puzzle, beat the score) and live rooms ---------- */
import { randomInt } from "node:crypto";
import { notifyUser } from "./inbox.js";
import { assertChallenge } from "./plans.js";
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const code = (n = 6) => Array.from({ length: n }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
const SEEDED = GAME_IDS.filter((g) => !["ayo", "secret", "teach", ...TABLE_GAMES].includes(g)); // v1.62 the AI games are personal; v1.64 table games are live only
function ensureMulti() {
  ensureGames();
  db.exec(`CREATE TABLE IF NOT EXISTS games_challenges (code TEXT PRIMARY KEY, game TEXT NOT NULL, seed INTEGER NOT NULL, level INTEGER NOT NULL, from_user TEXT NOT NULL, from_score INTEGER NOT NULL, to_user TEXT, to_score INTEGER, played_by TEXT, created_at TEXT NOT NULL, played_at TEXT);
    CREATE TABLE IF NOT EXISTS games_rooms (code TEXT PRIMARY KEY, game TEXT NOT NULL, seed INTEGER NOT NULL, level INTEGER NOT NULL, host TEXT NOT NULL, guest TEXT, state TEXT NOT NULL, v INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, created_at TEXT NOT NULL);`);
}
const userName = (id) => { const u = db.get("SELECT name FROM users WHERE id=?", id); return u ? nameOf(u) : "A learner"; };
/** v1.61.1 challenges sent plus live games started in the last 24 hours (the plan's chalDay). */
const startedToday = (user) => {
  const since = new Date(Date.now() - 86400_000).toISOString();
  return db.get("SELECT COUNT(*) AS n FROM games_challenges WHERE from_user=? AND created_at>=?", user.id, since).n + db.get("SELECT COUNT(*) AS n FROM games_rooms WHERE host=? AND created_at>=?", user.id, since).n;
};
const seedOk = (s) => Number.isInteger(Number(s)) && Number(s) > 0 && Number(s) < 2 ** 31;

/** After playing, send the same puzzle to someone (a league player) or to anyone with the code. */
export function createChallenge(user, { game, seed, level = 1, score, to = "" }) {
  ensureMulti();
  if (!SEEDED.includes(game)) throw new HttpError(400, "This game can't be sent as a challenge. Play it live instead.");
  assertGameOn(user, game);
  if (!seedOk(seed)) throw new HttpError(400, "Play the game first, then challenge someone.");
  const target = to ? db.get("SELECT id FROM users WHERE id=?", String(to))?.id : null;
  if (to && !target) throw new HttpError(404, "That learner wasn't found.");
  if (target === user.id) throw new HttpError(400, "Challenge someone else!");
  assertChallenge(user, startedToday(user));
  const c = code();
  db.run("INSERT INTO games_challenges (code, game, seed, level, from_user, from_score, to_user, created_at) VALUES (?,?,?,?,?,?,?,?)",
    c, game, Number(seed), Math.max(1, Math.min(50, Number(level) || 1)), user.id, Math.max(0, Math.round(Number(score) || 0)), target, now());
  if (target) notifyUser(target, { kind: "games", title: `${nameOf(user)} challenged you!`, body: `Beat ${Math.round(Number(score) || 0)} in ${game === "trivia" ? "Trivia" : "a Brain Game"}. Same puzzle, your turn.`, url: `/games/challenge/${c}` }).catch(() => {});
  return { code: c };
}
export function challengeOf(user, c) {
  ensureMulti();
  const r = db.get("SELECT * FROM games_challenges WHERE code=?", String(c || "").toUpperCase());
  if (!r) throw new HttpError(404, "That challenge code wasn't found.");
  const mine = r.from_user === user.id;
  return { code: r.code, game: r.game, seed: r.seed, level: r.level, from: userName(r.from_user), fromScore: r.from_score, mine, toMe: !r.to_user || r.to_user === user.id,
    played: !!r.played_by, playedBy: r.played_by ? userName(r.played_by) : null, toScore: r.to_score, iPlayed: r.played_by === user.id };
}
export function answerChallenge(user, c, score) {
  ensureMulti();
  const r = db.get("SELECT * FROM games_challenges WHERE code=?", String(c || "").toUpperCase());
  if (!r) throw new HttpError(404, "That challenge code wasn't found.");
  if (r.from_user === user.id) throw new HttpError(400, "That's your own challenge. Send the code to a friend.");
  if (r.played_by) throw new HttpError(409, "This challenge has already been played.");
  if (r.to_user && r.to_user !== user.id) throw new HttpError(403, "This challenge was sent to someone else.");
  const s = Math.max(0, Math.round(Number(score) || 0));
  db.run("UPDATE games_challenges SET played_by=?, to_score=?, played_at=? WHERE code=?", user.id, s, now(), r.code);
  const won = s > r.from_score, tie = s === r.from_score;
  notifyUser(r.from_user, { kind: "games", title: tie ? `${nameOf(user)} tied your challenge` : won ? `${nameOf(user)} beat your challenge!` : `You beat ${nameOf(user)}!`, body: `${s} against your ${r.from_score}.`, url: "/games/challenges" }).catch(() => {});
  return { ...challengeOf(user, r.code), result: tie ? "tie" : won ? "won" : "lost" };
}
export function myChallenges(user) {
  ensureMulti();
  const rows = db.all("SELECT code FROM games_challenges WHERE from_user=? OR to_user=? OR played_by=? ORDER BY created_at DESC LIMIT 40", user.id, user.id, user.id);
  const wins = db.get(`SELECT
      SUM(CASE WHEN played_by=? AND to_score>from_score THEN 1 WHEN from_user=? AND played_by IS NOT NULL AND from_score>to_score THEN 1 ELSE 0 END) AS w,
      SUM(CASE WHEN played_by=? AND to_score<from_score THEN 1 WHEN from_user=? AND played_by IS NOT NULL AND from_score<to_score THEN 1 ELSE 0 END) AS l
    FROM games_challenges WHERE from_user=? OR played_by=?`, user.id, user.id, user.id, user.id, user.id, user.id);
  return { list: rows.map((r) => challengeOf(user, r.code)), wins: wins.w || 0, losses: wins.l || 0 };
}
/** Learners who can be challenged by name: this week's league and people they've played before (first names only). */
export function opponents(user) {
  ensureMulti();
  const week = weekStartDay();
  const ids = new Set([
    ...db.all("SELECT g.user_id AS id FROM games_plays g LEFT JOIN games_profile p ON p.user_id=g.user_id WHERE g.day>=? AND COALESCE(p.hidden,0)=0 GROUP BY g.user_id ORDER BY SUM(g.points) DESC LIMIT 30", week).map((r) => r.id),
    ...db.all("SELECT from_user AS id FROM games_challenges WHERE played_by=? UNION SELECT played_by FROM games_challenges WHERE from_user=? AND played_by IS NOT NULL", user.id, user.id).map((r) => r.id),
  ]);
  ids.delete(user.id);
  return [...ids].filter(Boolean).slice(0, 40).map((id) => ({ id, name: userName(id) }));
}

/* Live rooms: both players get the same game; the phones check the room every two seconds. For Ayo the moves are
   kept in order and each player may only move on their turn; for the other games each player's score is shown live. */
const ROOM_GAMES = [...SEEDED, "ayo", ...TABLE_GAMES];
const roomPublic = (r, user) => {
  const s = parse(r.state, {});
  return { code: r.code, game: r.game, seed: r.seed, level: r.level, v: r.v, you: r.host === user.id ? "host" : "guest",
    host: { name: userName(r.host), ...s.host }, guest: r.guest ? { name: userName(r.guest), ...s.guest } : null, moves: s.moves || [], over: !!s.over };
};
export function createRoom(user, { game, level = 1 }) {
  ensureMulti();
  if (!ROOM_GAMES.includes(game)) throw new HttpError(400, "Choose a game.");
  assertGameOn(user, game);
  db.run("DELETE FROM games_rooms WHERE updated_at < ?", new Date(Date.now() - 26 * 3600_000).toISOString()); // kept a day, so they count towards the plan
  assertChallenge(user, startedToday(user));
  const c = code(5);
  const seed = randomInt(1, 2 ** 31 - 1);
  db.run("INSERT INTO games_rooms (code, game, seed, level, host, state, v, updated_at, created_at) VALUES (?,?,?,?,?,?,1,?,?)", c, game, seed, Math.max(1, Math.min(50, Number(level) || 1)), user.id, json({ host: { score: 0, done: false }, guest: { score: 0, done: false }, moves: [] }), now(), now());
  return roomPublic(db.get("SELECT * FROM games_rooms WHERE code=?", c), user);
}
const roomRow = (c) => { ensureMulti(); const r = db.get("SELECT * FROM games_rooms WHERE code=?", String(c || "").toUpperCase()); if (!r) throw new HttpError(404, "That game code wasn't found. Codes last three hours."); return r; };
export function joinRoom(user, c) {
  const r = roomRow(c);
  if (r.host === user.id || r.guest === user.id) return roomPublic(r, user);
  if (r.guest) throw new HttpError(409, "This game already has two players.");
  assertGameOn(user, r.game);
  db.run("UPDATE games_rooms SET guest=?, v=v+1, updated_at=? WHERE code=?", user.id, now(), r.code);
  notifyUser(r.host, { kind: "games", title: `${nameOf(user)} joined your game`, body: "Let's play!", url: `/games/live/${r.code}` }, { push: false }).catch(() => {});
  return roomPublic(roomRow(r.code), user);
}
export function roomOf(user, c) {
  const r = roomRow(c);
  if (r.host !== user.id && r.guest !== user.id) throw new HttpError(403, "Join this game first.");
  return roomPublic(r, user);
}
/** { score, done } for a race; { move } for Ayo (the pit, 0 to 5, from the mover's side); { over } when it ends. */
export async function updateRoom(user, c, b = {}) {
  const r = roomRow(c);
  const side = r.host === user.id ? "host" : r.guest === user.id ? "guest" : null;
  if (!side) throw new HttpError(403, "Join this game first.");
  const s = parse(r.state, {});
  if (b.move !== undefined && TABLE_GAMES.includes(r.game)) {
    // v1.64 a table game: the move is checked with the same rules the phones use, replayed from the seed.
    if (!r.guest) throw new HttpError(409, "Wait for the other player to join.");
    if (s.over) throw new HttpError(409, "The game is over.");
    const me = side === "host" ? 0 : 1;
    const m = b.move;
    if (!m || typeof m !== "object" || JSON.stringify(m).length > 600) throw new HttpError(400, "That move isn't allowed.");
    if (m.t === "resign") { s.moves.push({ t: "resign", by: side }); s.over = true; }
    else {
      const R = await rulesOf(r.game);
      const st = tableState(r, R, s.moves);
      if (R.result(st)) { s.over = true; throw new HttpError(409, "The game is over."); }
      if (R.turnOf(st) !== me) throw new HttpError(409, "It's not your turn yet.");
      if (!R.valid(st, m)) throw new HttpError(400, "That move isn't allowed.");
      const next = R.apply(st, m);
      s.moves.push(m);
      stateCache.set(r.code, { n: s.moves.length, st: next });
      if (R.result(next)) s.over = true;
    }
  } else if (b.move !== undefined) {
    if (r.game !== "ayo") throw new HttpError(400, "Moves are only for Ayo.");
    if (!r.guest) throw new HttpError(409, "Wait for the other player to join.");
    if (s.over) throw new HttpError(409, "The game is over.");
    const turn = (s.moves.length % 2 === 0) === (s.first !== "guest") ? "host" : "guest";
    if (turn !== side) throw new HttpError(409, "It's not your turn yet.");
    const pit = Number(b.move);
    if (!(pit >= 0 && pit < 6)) throw new HttpError(400, "Choose a pit.");
    s.moves.push(pit);
  }
  if (b.score !== undefined) s[side] = { ...(s[side] || {}), score: Math.max(0, Math.round(Number(b.score) || 0)), done: !!b.done };
  if (b.over) s.over = true;
  db.run("UPDATE games_rooms SET state=?, v=v+1, updated_at=? WHERE code=?", json(s), now(), r.code);
  return roomPublic(roomRow(r.code), user);
}

/* ---------- v1.64 the table games' rules on the server, and which games are switched on ---------- */
const RULES = { whot: "whot", wordgrid: "wordgrid", chess: "chess", ludo: "ludo", draughts: "draughts" };
const loaded = {};
async function rulesOf(game) {
  if (!RULES[game]) throw new HttpError(400, "Choose a game.");
  return (loaded[game] ||= await import(`../public/js/games/rules/${RULES[game]}.js`));
}
const stateCache = new Map(); // room code → the game after its moves, so a long chess game isn't replayed every move
function tableState(r, R, moves) {
  const hit = stateCache.get(r.code);
  if (hit && hit.n === moves.length) return hit.st;
  let st = R.init(r.seed, 2);
  for (const m of moves) { if (m?.t === "resign") break; st = R.apply(st, m); }
  if (stateCache.size > 500) stateCache.delete(stateCache.keys().next().value);
  stateCache.set(r.code, { n: moves.length, st });
  return st;
}

import { getSetting, putSetting } from "./settings.js";
import { readAccess } from "./access.js";
/** v1.64 each game can be switched off for everyone (Admin → Brain training games), or for one learner, or given
 * back to one learner (Admin → a learner → Access). Administrators always have every game, to try them. */
export function gameSwitches() {
  const s = getSetting("gameSwitches", null) || {};
  return Object.fromEntries(GAME_IDS.map((g) => [g, s[g] !== false]));
}
export function saveGameSwitches(input = {}) {
  const next = { ...(getSetting("gameSwitches", null) || {}) };
  for (const [g, on] of Object.entries(input || {})) if (GAME_IDS.includes(g) && typeof on === "boolean") { if (on) delete next[g]; else next[g] = false; }
  putSetting("gameSwitches", next);
  return gameSwitches();
}
/** The games this person can play: { id: true|false }. */
export function gamesFor(user) {
  const all = gameSwitches();
  if (!user || user.role === "admin") return Object.fromEntries(GAME_IDS.map((g) => [g, true]));
  const own = readAccess(user).features;
  for (const g of GAME_IDS) if (typeof own[`game:${g}`] === "boolean") all[g] = own[`game:${g}`];
  return all;
}
export function assertGameOn(user, game) {
  if (gamesFor(user)[game] === false) throw new HttpError(403, "That game is switched off at the moment.");
}
/** For the admin page: how many plays each game had in the last 30 days. */
export function gameUse() {
  ensureGames();
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  return Object.fromEntries(db.all("SELECT game, COUNT(*) AS n, COUNT(DISTINCT user_id) AS people FROM games_plays WHERE played_at>=? GROUP BY game", since).map((r) => [r.game, { plays: r.n, people: r.people }]));
}
