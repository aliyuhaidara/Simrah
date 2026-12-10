// v1.61 Brain training engine: seeded randomness (so a challenge or a live match gives both players the same puzzle),
// the learner's profile on the phone (so games, levels, streaks and the daily workout work offline), and the queue of
// plays sent to the server whenever there's a connection.
import { api } from "../api.js";

export const SKILL_INFO = {
  memory: { name: "Memory", emoji: "", color: "#8b5cf6" },
  logic: { name: "Reasoning", emoji: "", color: "#0ea5e9" },
  maths: { name: "Numeracy", emoji: "", color: "#2563eb" },
  language: { name: "Language", emoji: "", color: "#db2777" },
  focus: { name: "Attention", emoji: "", color: "#f59e0b" },
  strategy: { name: "Strategy", emoji: "", color: "#16a34a" },
  knowledge: { name: "Knowledge", emoji: "", color: "#dc2626" },
};

/** A small, fast seeded random number generator (mulberry32). */
export function rngOf(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const newSeed = () => Math.floor(Math.random() * 2 ** 31) + 1;
export const pickOf = (rng, list) => list[Math.floor(rng() * list.length)];
export function shuffleOf(rng, list) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const todayKey = (d = new Date()) => new Date(d.getTime() + 3600_000).toISOString().slice(0, 10); // West Africa Time
export const daySeed = (salt = "") => { let h = 2166136261; for (const c of todayKey() + salt) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

/* ---------- the profile on this phone ---------- */
const KEY = "brain-games-v1";
const blank = () => ({ xp: 0, days: [], best: {}, levels: {}, skills: {}, queue: [], plays: 0, workout: {}, coins: 20, crowns: {}, hidden: false, badges: [] });
export function loadProfile() {
  try { return { ...blank(), ...(JSON.parse(localStorage.getItem(KEY) || "null") || {}) }; } catch { return blank(); }
}
export function saveProfile(p) { try { localStorage.setItem(KEY, JSON.stringify({ ...p, queue: p.queue.slice(-300) })); } catch { /* private window */ } }

export const levelOf = (xp) => Math.floor(Math.sqrt(xp / 60)) + 1;
export const levelFloor = (lv) => (lv - 1) ** 2 * 60;
export function streakOf(days) {
  const set = new Set(days);
  let n = 0;
  const d = new Date();
  if (!set.has(todayKey(d))) d.setDate(d.getDate() - 1); // today not played yet: the streak is still alive
  while (set.has(todayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
export const brainScore = (skills) => { const v = Object.values(skills).filter((x) => x > 0); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0; };

/** Records one play: XP, skill rating, best score, level for that game, the streak and the daily workout. */
export function recordPlay(p, game, { score, points, level = 1 }) {
  const pts = Math.max(0, Math.min(100, Math.round(points)));
  const day = todayKey();
  p.xp += pts; p.plays++;
  if (!p.days.includes(day)) p.days = [...p.days, day].slice(-400);
  if (score > (p.best[game.id] || 0)) p.best[game.id] = score;
  const r = p.skills[game.skill] || 0;
  p.skills[game.skill] = Math.round(r ? r * 0.75 + pts * 10 * 0.25 : pts * 10);
  // Adaptive levels: a strong result moves the game up a level, a weak one down.
  const lv = p.levels[game.id] || 1;
  if (pts >= 75) p.levels[game.id] = Math.min(game.maxLevel || 10, lv + 1);
  else if (pts < 35 && lv > 1) p.levels[game.id] = lv - 1;
  const w = (p.workout[day] ||= []);
  if (!w.includes(game.id)) w.push(game.id);
  p.coins += Math.round(pts / 10);
  p.queue.push({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, game: game.id, skill: game.skill, score: Math.round(score), points: pts, level, at: new Date().toISOString() });
  for (const d of Object.keys(p.workout)) if (d < todayKey(new Date(Date.now() - 8 * 86400_000))) delete p.workout[d];
  saveProfile(p);
  return p;
}

/** Sends waiting plays; merges what the server knows (plays from another phone). Quietly does nothing offline. */
let syncing = null;
export function sync(p = loadProfile()) {
  if (syncing) return syncing;
  syncing = (async () => {
    try {
      const plays = p.queue.slice(0, 200);
      const r = await api.post("/api/games/sync", { plays, hidden: p.hidden });
      const fresh = loadProfile();
      fresh.queue = fresh.queue.filter((x) => !plays.some((y) => y.id === x.id));
      fresh.days = [...new Set([...fresh.days, ...(r.days || [])])].sort().slice(-400);
      for (const [k, v] of Object.entries(r.best || {})) if (v > (fresh.best[k] || 0)) fresh.best[k] = v;
      for (const [k, v] of Object.entries(r.skills || {})) if (v && !fresh.skills[k]) fresh.skills[k] = v;
      if ((r.xp || 0) > fresh.xp) fresh.xp = r.xp;
      saveProfile(fresh);
      return r;
    } catch { return null; } finally { syncing = null; }
  })();
  return syncing;
}

/* ---------- extra trivia kept on the phone ---------- */
const TKEY = "brain-trivia-v1";
export function storedTrivia() { try { return JSON.parse(localStorage.getItem(TKEY) || "null") || { last: 0, list: [], mine: [], mineAt: 0 }; } catch { return { last: 0, list: [], mine: [], mineAt: 0 }; } }
export async function refreshTrivia() {
  const t = storedTrivia();
  try {
    const r = await api.get(`/api/games/trivia?after=${t.last}`);
    if (r.questions.length) { t.list = [...t.list, ...r.questions].slice(-3000); t.last = r.questions[r.questions.length - 1].id; }
    if (Date.now() - (t.mineAt || 0) > 6 * 3600_000) { const m = await api.get("/api/games/mine"); t.mine = m.questions; t.mineAt = Date.now(); }
    localStorage.setItem(TKEY, JSON.stringify(t));
  } catch { /* offline: use what's on the phone */ }
  return t;
}

/** Sounds made on the phone (no files to download). */
let ac = null;
export function tone(kind = "ok") {
  try {
    if (localStorage.getItem("brain-sound") === "off") return;
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), g = ac.createGain();
    const f = { ok: [660, 880], bad: [220, 160], tap: [520, 520], win: [523, 1046] }[kind] || [440, 440];
    o.frequency.setValueAtTime(f[0], ac.currentTime); o.frequency.linearRampToValueAtTime(f[1], ac.currentTime + 0.12);
    g.gain.setValueAtTime(0.12, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + (kind === "win" ? 0.5 : 0.18));
    o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.5);
  } catch { /* no sound */ }
  if (kind === "bad") navigator.vibrate?.(60);
}

/* v1.62 Fresh questions: the phone remembers what this learner has already seen (per game) and always picks something
 * new first; only when everything has been seen does it go back to the ones seen longest ago. Challenges and live
 * games pass fair = true and use the plain seeded pick, so both players still get exactly the same puzzle. */
const SEEN = "brain-seen-v1";
const seenAll = () => { try { return JSON.parse(localStorage.getItem(SEEN) || "{}") || {}; } catch { return {}; } };
const keyOf = (x) => String(Array.isArray(x) ? x[0] : x).toLowerCase().replace(/\s+/g, " ").slice(0, 90);
export function markSeen(ns, item) {
  const all = seenAll(), m = (all[ns] ||= {});
  m[keyOf(item)] = Date.now();
  const keys = Object.keys(m);
  if (keys.length > 3000) keys.sort((a, b) => m[a] - m[b]).slice(0, keys.length - 3000).forEach((k) => delete m[k]);
  try { localStorage.setItem(SEEN, JSON.stringify(all)); } catch { /* full or private */ }
}
export const unseenIn = (ns, list) => { const m = seenAll()[ns] || {}; return list.filter((x) => !m[keyOf(x)]); };
export function freshPick(rng, list, { ns, fair = false, skip = null } = {}) {
  if (!list.length) return null;
  const pool = skip ? list.filter((x) => !skip.has(keyOf(x))) : list;
  const use = pool.length ? pool : list;
  if (fair || !ns) return pickOf(rng, use);
  const m = seenAll()[ns] || {};
  const unseen = use.filter((x) => !m[keyOf(x)]);
  const pick = unseen.length ? pickOf(rng, unseen) : pickOf(rng, [...use].sort((a, b) => m[keyOf(a)] - m[keyOf(b)]).slice(0, Math.max(1, Math.ceil(use.length / 4))));
  markSeen(ns, pick);
  return pick;
}
export const seenKey = keyOf;
/** When a trivia category is running low on questions this learner hasn't seen, ask the server for more (shared). */
const asked = new Set();
export async function topUpTrivia(cat, unseen) {
  if (unseen >= 8 || asked.has(cat) || !navigator.onLine) return;
  asked.add(cat);
  try { await api.post("/api/games/trivia/more", { cat }); await refreshTrivia(); } catch { /* offline or limited: the oldest seen come back */ }
}
