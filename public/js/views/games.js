// v1.61 Brain training (v1.63.1 for adults: no coins, crowns, XP bar, streak fire or medals): the hub (brain score,
// days trained, today's session, skills, exercises, the weekly table), one exercise, challenges (the same exercise
// sent to someone, compare scores) and live sessions with a code (Ayo turn by turn, the same questions for the rest). Everything is played on the phone and works offline; plays are sent when there's a connection.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, scene, sheet, toast } from "../ui.js";
import { GAMES, TABLE_IDS, gameById } from "../games/list.js";
import { artFor } from "../games/art.js";
import { startScreen } from "../games/table.js";
import { refreshPuzzles } from "../games/aiGames.js";
import { SKILL_INFO, brainScore, daySeed, loadProfile, newSeed, recordPlay, refreshTrivia, rngOf, saveProfile, shuffleOf, sync, todayKey, tone } from "../games/engine.js";

const workoutOf = () => {
  const rng = rngOf(daySeed("workout"));
  const out = [], skills = new Set();
  for (const g of shuffleOf(rng, GAMES.filter((x) => !TABLE_IDS.includes(x.id) && !x.online && allowed(x.id)))) if (!skills.has(g.skill) && out.length < 3) { out.push(g); skills.add(g.skill); }
  return out;
};
const ring = (value, max, label) => {
  const pct = Math.max(0, Math.min(1, value / max));
  return h("div", { class: "bg-ring", style: { "--p": `${pct * 360}deg` } }, h("div", null, h("b", null, String(value)), h("small", null, label)));
};
// v1.63.1 each exercise has a two-letter mark in its skill's colour instead of an emoji
const markOf = (g, big = false) => h("span", { class: "bg-mark" + (big ? " big" : ""), style: { "--c": SKILL_INFO[g?.skill]?.color || "#334155" }, "aria-hidden": "true" }, g?.mark || (g?.name || "?").slice(0, 2).toUpperCase());
/** Days with at least one exercise in the last seven, today included. */
const daysThisWeek = (days) => { const set = new Set(days); let n = 0; const d = new Date(); for (let i = 0; i < 7; i++) { if (set.has(todayKey(d))) n++; d.setDate(d.getDate() - 1); } return n; };
const share = (text) => open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
const appUrl = (path) => `${location.origin}${path}`;

// v1.62 the AI brain-training exercises sit in their own row (they need a connection, except Reasoning Puzzles).
const AI_IDS = ["secret", "teach", "riddles"];
const PUZZLE_IDS = ["picwords", "codebreak", "nonogram", "sudoku", "trivia", "oddone"];
// v1.64 the games this learner may play (an administrator can switch each off), kept on the phone for offline use.
const ALLOWED = "brain-allowed-v1";
let allowedMap = (() => { try { return JSON.parse(localStorage.getItem(ALLOWED) || "{}") || {}; } catch { return {}; } })();
export const allowed = (id) => state.user?.role === "admin" || allowedMap[id] !== false;
const keepAllowed = (m) => { if (!m) return; allowedMap = m; try { localStorage.setItem(ALLOWED, JSON.stringify(m)); } catch { /* private window */ } };
/** v1.64 the games' own stylesheet, loaded the first time a games page opens. */
export function gamesCss() {
  if (document.getElementById("games-css")) return;
  const l = document.createElement("link");
  l.id = "games-css"; l.rel = "stylesheet"; l.href = `/css/games.css?v=${encodeURIComponent(state.config?.version || "1")}`;
  document.head.append(l);
}
const tile = (g) => {
  const p = loadProfile();
  return h("a", { class: "gx-tile-card", href: `/games/play/${g.id}`, "data-link": "", style: { "--c": SKILL_INFO[g.skill].color } },
    artFor(g, SKILL_INFO[g.skill].color),
    h("div", { class: "gx-tile-body" }, h("b", null, g.name), h("small", null, g.blurb),
      h("span", { class: "gx-tile-foot" }, h("span", null, SKILL_INFO[g.skill].name), h("span", null, g.online ? "Online · AI" : "Offline · no AI"), p.best[g.id] ? h("span", null, `Best ${p.best[g.id].toLocaleString()}`) : null)));
};
const tableCard = (g) => h("a", { class: "gx-table-card", href: `/games/play/${g.id}`, "data-link": "" },
  artFor(g),
  h("div", { class: "gx-table-body" }, h("b", null, g.name), h("small", null, g.blurb),
    h("span", { class: "gx-modes" }, h("span", null, "Simrah"), h("span", null, g.players?.[1] > 2 ? `2–${g.players[1]} on one phone` : "One phone"), h("span", null, "Live"))));

export async function gamesHub({ main, setTitle }) {
  gamesCss();
  const aiOn = state.config.features?.aiGames !== false;
  setTitle("Brain training", "/");
  main.className = "main bg-main gx-main";
  let p = loadProfile();
  let server = null;
  const leagueBox = h("div");
  const section = (title, sub, list, cls = "gx-tiles") => (list.length ? [h("div", { class: "gx-sec-head" }, h("h3", null, title), sub ? h("p", null, sub) : null), h("div", { class: cls }, list)] : null);
  const draw = () => {
    const week = daysThisWeek(p.days);
    const done = p.workout[todayKey()] || [];
    const wo = workoutOf();
    const woDone = wo.filter((g) => done.includes(g.id)).length;
    const skills = { ...(server?.skills || {}), ...Object.fromEntries(Object.entries(p.skills).filter(([, v]) => v)) };
    const ok = GAMES.filter((g) => allowed(g.id));
    main.replaceChildren(
      h("section", { class: "gx-hero" },
        ring(brainScore(skills), 1000, "Brain score"),
        h("div", { class: "grow" },
          h("span", { class: "eyebrow" }, "Brain training"),
          h("h2", null, `Trained ${week} of the last 7 days`),
          h("p", null, `${p.plays || 0} session${p.plays === 1 ? "" : "s"} completed. Board and card games against Simrah or colleagues, hard puzzles, and quick exercises.`),
          h("div", { class: "gx-hero-links" },
            h("a", { class: "gx-pill-link", href: "/games/live", "data-link": "" }, icon("wifi"), "Live game"),
            h("a", { class: "gx-pill-link", href: "/games/challenges", "data-link": "" }, icon("send"), "Challenges")))),
      wo.length ? h("section", { class: "card stack bg-workout" },
        h("div", { class: "row between" }, h("h3", { style: { margin: 0 } }, "Today's session"), h("span", { class: "pill" + (woDone === wo.length ? " good" : "") }, `${woDone} of ${wo.length}`)),
        h("p", { class: "small muted", style: { margin: 0 } }, woDone === wo.length ? "Today's session is complete. A new one is ready tomorrow." : "Three short exercises, each for a different skill. About five minutes."),
        h("div", { class: "bg-wo" }, ...wo.map((g) => h("a", { class: "bg-wo-g" + (done.includes(g.id) ? " done" : ""), href: `/games/play/${g.id}`, "data-link": "" }, markOf(g), h("b", null, g.name), h("small", null, done.includes(g.id) ? "Completed" : SKILL_INFO[g.skill].name))))) : null,
      section("Board and card games", "Against Simrah at five strengths, two to four people on one phone, or live with someone on their own phone.", ok.filter((g) => TABLE_IDS.includes(g.id)).map(tableCard), "gx-tables"),
      section("Puzzles that stretch you", "Deduction, logic, language and pattern finding. Finish one, then challenge someone to the same puzzle.", ok.filter((g) => PUZZLE_IDS.includes(g.id)).map(tile)),
      section("Quick exercises", "Memory, numeracy, attention and language in one to three minutes.", ok.filter((g) => !TABLE_IDS.includes(g.id) && !PUZZLE_IDS.includes(g.id) && !AI_IDS.includes(g.id)).map(tile)),
      aiOn ? section("Brain training with Simrah's AI", "Simrah answers, assesses your explanations and writes new puzzles. Reasoning Puzzles also work offline.", ok.filter((g) => AI_IDS.includes(g.id)).map(tile)) : null,
      h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, "My brain"),
        h("div", { class: "bg-skills" }, ...Object.entries(SKILL_INFO).map(([k, s]) => h("div", { class: "bg-skill" }, h("span", null, s.name), h("div", { class: "bg-sbar" }, h("i", { style: { width: `${(skills[k] || 0) / 10}%`, background: s.color } })), h("b", null, String(skills[k] || 0)))))),
      leagueBox,
      h("p", { class: "small muted center" }, "Every board, puzzle and quick exercise works offline and uses no AI. Live games, challenges, Twenty Questions and Explain It need a connection. Results sync when you're back online."));
  };
  const drawLeague = () => {
    if (!server) return leagueBox.replaceChildren(h("p", { class: "notice small" }, icon("wifioff"), " The weekly table shows when you're online."));
    const L = server.league;
    const hide = h("input", { type: "checkbox", checked: !p.hidden });
    hide.addEventListener("change", async () => { p = loadProfile(); p.hidden = !hide.checked; saveProfile(p); const r = await sync(p); if (r) { server = r; drawLeague(); } });
    leagueBox.replaceChildren(h("section", { class: "card stack bg-league" },
      h("div", { class: "row between" }, h("h3", { style: { margin: 0 } }, "This week's table"), L.me.rank ? h("span", { class: "pill accent" }, `You: ${L.me.rank} · ${L.me.xp} points`) : null),
      L.top.length ? h("ol", null, ...L.top.slice(0, 10).map((r) => h("li", { class: r.me ? "me" : "" }, h("span", { class: "bg-rank" }, String(r.rank)), h("span", { class: "grow" }, r.name), h("b", null, `${r.xp} points`))))
        : h("p", { class: "small muted", style: { margin: 0 } }, "Nobody has trained this week yet."),
      h("label", { class: "check-row small" }, hide, h("span", null, "Show me in the table (first name only)")),
      h("small", { class: "muted" }, "The table starts again every Monday.")));
  };
  draw(); drawLeague();
  refreshTrivia();
  refreshPuzzles();
  const r = await sync(p);
  if (r) keepAllowed(r.games);
  if (r && main.isConnected) { server = r; p = loadProfile(); draw(); drawLeague(); }
}

/* ---------- playing one game ---------- */
function resultCard(g, res, { p, before, seed, level, challenge, sending = false }) {
  const best = res.score > (before.best[g.id] || 0);
  const lvUp = g.maxLevel > 1 && (p.levels[g.id] || 1) > (before.levels[g.id] || 1);
  const wo = workoutOf(), done = p.workout[todayKey()] || [];
  const woNow = wo.filter((x) => done.includes(x.id)).length;
  const box = h("div", { class: "card stack bg-result" },
    markOf(g, true),
    h("h2", null, `${res.score.toLocaleString()} points`),
    h("p", { class: "muted", style: { margin: 0 } }, res.summary),
    h("div", { class: "bg-pills center" }, h("span", null, `Accuracy and speed: ${Math.round(res.points)} of 100`), best ? h("span", null, "Personal best") : null, lvUp ? h("span", null, `Difficulty raised to level ${p.levels[g.id]}`) : null,
      wo.some((x) => x.id === g.id) ? h("span", null, woNow === 3 ? "Today's session complete" : `Today's session: ${woNow} of 3`) : null));
  const again = h("a", { class: "btn", href: `/games/play/${g.id}`, "data-link": "" }, icon("refresh"), "Another round");
  const back = h("a", { class: "btn ghost", href: "/games", "data-link": "" }, icon("back"), "All exercises");
  const row = h("div", { class: "row wrap center", style: { gap: "8px" } }, again, back);
  // v1.62 games that pick fresh questions for each learner play one "challenge round" (the same for both players) first.
  if (!challenge && !sending && g.id !== "ayo" && !g.table && !g.online && seed) row.prepend(g.fairDiffers
    ? h("a", { class: "btn soft", href: `/games/play/${g.id}?send=1`, "data-link": "" }, "Challenge someone")
    : h("button", { class: "btn soft", type: "button", onclick: () => challengeSheet(g, { seed, level, score: res.score }) }, "Challenge someone"));
  box.append(row);
  if (res.points >= 75) tone("ok");
  return box;
}
async function challengeSheet(g, { seed, level, score }) {
  let list = [];
  try { list = (await api.get("/api/games/challenges")).opponents; } catch (e) { return toast("You need a connection to send a challenge."); }
  const send = async (to, btn) => {
    btn && (btn.disabled = true);
    try {
      const r = await api.post("/api/games/challenges", { game: g.id, seed, level, score, to });
      const link = appUrl(`/games/challenge/${r.code}`);
      // v2.90.4 a challenge started from Simchat goes straight into that conversation
      try { const { pendingChallenge, sendPendingChallenge } = await import("../chatApps.js"); if (pendingChallenge()) { const th = await sendPendingChallenge(r.code); if (th) { go(`/messages/${th}`); return { code: r.code, link }; } } } catch { /* the code can still be shared */ }
      if (to) toast("Challenge sent. They'll get a notification.");
      return { code: r.code, link };
    } catch (e) { toast(e.message); btn && (btn.disabled = false); return null; }
  };
  return sheet(`Challenge someone to ${g.name}`, (close) => {
    const out = h("div", { class: "stack" });
    const codeBtn = h("button", { class: "btn block", type: "button" }, icon("share"), "Get a code to send on WhatsApp");
    codeBtn.addEventListener("click", async () => {
      const r = await send("", codeBtn);
      if (!r) return;
      out.replaceChildren(h("div", { class: "bg-code" }, r.code), h("button", { class: "btn soft block", type: "button", onclick: () => share(`I scored ${score} in ${g.name} on Simrah. Can you do better? Same exercise: ${r.link} (code ${r.code})`) }, icon("whatsapp"), "Send on WhatsApp"));
    });
    return h("div", { class: "stack" },
      h("p", { class: "muted", style: { margin: 0 } }, `They get exactly the same exercise. Your score: ${score}.`),
      codeBtn, out,
      list.length ? h("h4", { style: { margin: "6px 0 0" } }, "Or choose someone") : null,
      list.length ? h("div", { class: "bg-opps" }, ...list.map((o) => h("button", { class: "bg-opp", type: "button", onclick: async (e) => { if (await send(o.id, e.currentTarget)) close(true); } }, h("span", null, o.name.slice(0, 1)), o.name))) : null);
  });
}

export async function gamesPlay({ main, setTitle, params, query, onCleanup }) {
  const g = gameById(params.id);
  if (!g) return go("/games", { replace: true });
  gamesCss();
  setTitle(g.name, "/games");
  main.className = "main bg-main bg-play gx-main";
  if (!allowed(g.id)) return main.replaceChildren(h("div", { class: "empty" }, scene("securing"), h("h3", null, `${g.name} is switched off`), h("p", { class: "muted" }, "An administrator has switched this game off for now."), h("a", { class: "btn soft", href: "/games", "data-link": "" }, "Brain training")));
  const p0 = loadProfile();
  const challenge = query.get("challenge") || "";
  const sending = query.has("send") && !!g.fairDiffers; // v1.62 a challenge round: the questions the other player will get
  let level = Number(query.get("level")) || p0.levels[g.id] || 1;
  let seed = Number(query.get("seed")) || newSeed();
  const stage = h("div", { class: "bg-stage" });
  const sessionIntro = h("section", { class: "gx-session-card" },
    h("div", { class: "gx-session-top" }, markOf(g), h("div", { class: "grow" }, h("b", null, g.name), h("small", null, `${SKILL_INFO[g.skill]?.name || "Practice"} · ${g.online ? "Online · AI" : "Offline · no AI"}`))),
    h("p", null, g.blurb),
    h("details", { class: "gx-session-rules" }, h("summary", null, "How to play"), h("p", null, `Goal: ${g.blurb} Follow the on-screen prompts; your result is saved on this phone and syncs when you reconnect.`)));
  let stop = () => {};
  onCleanup?.(() => stop());
  const start = (opts = {}) => {
    stop();
    main.replaceChildren(sessionIntro, h("div", { class: "bg-title" }, h("span", { class: "pill" }, challenge ? "Challenge" : sending ? "Challenge round" : opts.mode === "local" ? `${opts.players} on this phone` : opts.mode === "ai" ? `Simrah: ${["Easy", "Fair", "Clever", "Strong", "Master"][level - 1] || level}` : g.maxLevel > 1 ? `Level ${level}` : SKILL_INFO[g.skill].name)), stage);
    stop = g.run(stage, { rng: rngOf(seed), level, fair: !!challenge || sending, ...opts, done: async (res) => {
      const before = loadProfile();
      const p = recordPlay(loadProfile(), g, { score: res.score, points: res.points, level });
      sync(p);
      const card = resultCard(g, res, { p, before, seed, level, challenge, sending });
      main.replaceChildren(card);
      if (sending) challengeSheet(g, { seed, level, score: res.score });
      if (challenge) {
        try {
          const r = await api.post(`/api/games/challenges/${challenge}`, { score: res.score });
          card.prepend(h("div", { class: `bg-vs ${r.result}` }, h("b", null, r.result === "won" ? `You scored higher than ${r.from}` : r.result === "tie" ? `The same score as ${r.from}` : `${r.from} scored higher this time`), h("span", null, `${res.score} vs ${r.fromScore}`)));
          tone(r.result === "won" ? "ok" : "tap");
        } catch (e) { card.prepend(h("p", { class: "notice small" }, e.message)); }
      }
    } });
  };
  // v1.64 the table games: choose Simrah's strength and the number of players, then how to play.
  if (g.table && !challenge) {
    main.replaceChildren(sessionIntro, startScreen(g, { level: Math.min(5, level), players: 2, liveHref: `/games/live?game=${g.id}`,
      onStart: (o) => { level = o.level; seed = newSeed(); start({ mode: o.mode, players: o.players, seed }); } }));
    return;
  }
  if (g.id === "ayo" && !challenge) {
    const lvSel = h("div", { class: "bg-levels" }, ...[1, 2, 3, 4, 5].map((n) => h("button", { type: "button", class: "chef-chip" + (n === level ? " on" : ""), onclick: (e) => { level = n; lvSel.querySelectorAll("button").forEach((b) => b.classList.remove("on")); e.currentTarget.classList.add("on"); } }, ["Easy", "Fair", "Clever", "Strong", "Master"][n - 1])));
    main.replaceChildren(sessionIntro, h("section", { class: "card stack bg-ayo-start" }, h("div", { class: "bg-title" }, markOf(g), h("b", null, "Ayo")),
      h("p", { class: "muted", style: { margin: 0 } }, g.blurb),
      h("h4", { style: { margin: 0 } }, "Against Simrah: choose the strength"), lvSel,
      h("button", { class: "btn big block", type: "button", onclick: () => start({ mode: "ai" }) }, icon("play"), "Start against Simrah"),
      h("button", { class: "btn soft block", type: "button", onclick: () => start({ mode: "local" }) }, "Two people on this phone"),
      h("a", { class: "btn ghost block", href: "/games/live?game=ayo", "data-link": "" }, "Live session with someone")));
    return;
  }
  start();
}

/* ---------- challenges ---------- */
export async function gamesChallenge({ main, setTitle, params }) {
  setTitle("Challenge", "/games/challenges");
  main.className = "main bg-main";
  const c = await api.get(`/api/games/challenges/${encodeURIComponent(params.code)}`);
  const g = gameById(c.game);
  const box = h("section", { class: "card stack bg-result" }, markOf(g, true));
  if (c.mine) box.append(h("h2", null, `Your ${g.name} challenge`), h("div", { class: "bg-code" }, c.code), c.played ? h("p", null, `${c.playedBy} scored ${c.toScore} against your ${c.fromScore}.`) : h("p", { class: "muted" }, "Not taken yet. Send the code to someone."),
    h("button", { class: "btn soft", type: "button", onclick: () => share(`I scored ${c.fromScore} in ${g.name} on Simrah. Can you do better? ${appUrl(`/games/challenge/${c.code}`)} (code ${c.code})`) }, icon("whatsapp"), "Send on WhatsApp"),
    h("button", { class: "btn", type: "button", onclick: async () => { const m = await import("../chatApps.js"); m.sendInSimchat({ label: `Beat my ${c.fromScore} in ${g.name}`, path: `/games/challenge/${c.code}`, text: `I scored ${c.fromScore} in ${g.name}. Can you do better?`, icon: "trophy" }); } }, icon("chat"), "Send in Simchat"));
  else if (c.played) box.append(h("h2", null, c.iPlayed ? "You've taken this one" : "Already taken"), h("p", null, `${c.from} ${c.fromScore} · ${c.playedBy} ${c.toScore}`));
  else if (!c.toMe) box.append(h("h2", null, "This challenge is for someone else"));
  else box.append(h("h2", null, `${c.from} challenged you`), h("p", { class: "lead" }, `${c.from} scored ${c.fromScore} in ${g.name}. You get exactly the same exercise.`),
    h("a", { class: "btn big block", href: `/games/play/${c.game}?seed=${c.seed}&level=${c.level}&challenge=${c.code}`, "data-link": "" }, icon("play"), "Accept"));
  box.append(h("a", { class: "btn ghost", href: "/games", "data-link": "" }, icon("back"), "Brain training"));
  main.replaceChildren(box);
}
export async function gamesChallenges({ main, setTitle }) {
  setTitle("Challenges", "/games");
  main.className = "main bg-main";
  const d = await api.get("/api/games/challenges");
  const input = h("input", { class: "input", maxlength: 8, placeholder: "Enter a challenge code", "aria-label": "Challenge code", style: { textTransform: "uppercase" } });
  const form = h("form", { class: "row", style: { gap: "8px" } }, h("div", { class: "grow" }, input), h("button", { class: "btn", type: "submit" }, "Open"));
  form.addEventListener("submit", (e) => { e.preventDefault(); const c = input.value.trim().toUpperCase(); if (c) go(`/games/challenge/${c}`); });
  main.replaceChildren(
    h("section", { class: "bg-hero small" }, h("div", { class: "grow" }, h("span", { class: "eyebrow" }, "Challenges"), h("h2", null, `${d.wins} won · ${d.losses} lost`), h("p", null, "Finish any exercise, then tap “Challenge someone”. They get the same one."))),
    h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, "Got a code?"), form),
    h("div", { class: "stack" }, ...(d.list.length ? d.list.map((c) => {
      const g = gameById(c.game);
      const status = c.played ? (c.mine ? (c.toScore > c.fromScore ? "They won" : c.toScore < c.fromScore ? "You won" : "Tie") : c.iPlayed ? (c.toScore > c.fromScore ? "You won" : c.toScore < c.fromScore ? "They won" : "Tie") : "Played") : c.mine ? "Waiting" : "Your turn";
      return h("a", { class: "card bg-chal", href: `/games/challenge/${c.code}`, "data-link": "" }, markOf(g),
        h("span", { class: "grow" }, h("b", null, c.mine ? `You → ${c.playedBy || "anyone with the code"}` : `${c.from} → you`), h("small", null, `${g?.name || c.game} · ${c.fromScore}${c.played ? ` vs ${c.toScore}` : ""}`)),
        h("span", { class: "pill" + (status === "Your turn" ? " accent" : status === "You won" ? " good" : "") }, status));
    }) : [h("p", { class: "muted" }, "No challenges yet.")])));
}

/* ---------- live sessions ---------- */
export async function gamesLive({ main, setTitle, query }) {
  gamesCss();
  setTitle("Live session", "/games");
  main.className = "main bg-main gx-main";
  let game = query.get("game") || "whot";
  const picks = h("div", { class: "gx-live-picks" });
  const drawPicks = () => picks.replaceChildren(...GAMES.filter((g) => !g.online && allowed(g.id)).map((g) => h("button", { type: "button", class: "gx-live-pick" + (game === g.id ? " on" : ""), "aria-pressed": String(game === g.id), onclick: () => { game = g.id; drawPicks(); } }, artFor(g, SKILL_INFO[g.skill].color), h("b", null, g.name))));
  drawPicks();
  const create = h("button", { class: "btn big block", type: "button" }, icon("play"), "Start a session");
  create.addEventListener("click", async () => { create.disabled = true; try { const r = await api.post("/api/games/rooms", { game, level: loadProfile().levels[game] || 1 }); go(`/games/live/${r.code}`); } catch (e) { toast(e.message); create.disabled = false; } });
  const code = h("input", { class: "input", maxlength: 6, placeholder: "Their code", "aria-label": "Session code", style: { textTransform: "uppercase" } });
  const join = h("form", { class: "row", style: { gap: "8px" } }, h("div", { class: "grow" }, code), h("button", { class: "btn", type: "submit" }, "Join"));
  join.addEventListener("submit", async (e) => { e.preventDefault(); try { const r = await api.post(`/api/games/rooms/${code.value.trim().toUpperCase()}/join`, {}); go(`/games/live/${r.code}`); } catch (err) { toast(err.message); } });
  main.replaceChildren(
    h("section", { class: "bg-hero small" }, h("div", { class: "grow" }, h("span", { class: "eyebrow" }, "Live"), h("h2", null, "A live session with someone"), h("p", null, "Start a game and send the code, or join with theirs. Whot, Word Grid, Chess, Ludo, Draughts and Ayo are played move by move; in the puzzles and exercises you both get the same one at the same time."))),
    h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, "Start"), picks, create),
    h("section", { class: "card stack" }, h("h3", { style: { margin: 0 } }, "Join"), join));
}
export async function gamesRoom({ main, setTitle, params, onCleanup }) {
  gamesCss();
  setTitle("Live session", "/games/live");
  main.className = "main bg-main bg-play gx-main";
  let room = await api.post(`/api/games/rooms/${encodeURIComponent(params.code)}/join`, {}); // members just get the room back
  const g = gameById(room.game);
  let poll = null, stop = () => {}, started = false, moveListener = null, finished = false;
  onCleanup?.(() => { clearInterval(poll); stop(); });
  const opp = () => (room.you === "host" ? room.guest : room.host);
  const bar = h("div", { class: "bg-vsbar" });
  const drawBar = () => {
    const mine = room[room.you] || {}, o = opp();
    bar.replaceChildren(h("span", null, h("b", null, "You"), ` ${mine.score || 0}${mine.done ? " ✓" : ""}`), h("span", { class: "vs" }, "vs"), h("span", null, h("b", null, o?.name || "Waiting…"), o ? ` ${o.score || 0}${o.done ? " ✓" : ""}` : ""));
  };
  const stage = h("div", { class: "bg-stage" });
  const finishRace = () => {
    const mine = room[room.you] || {}, o = opp();
    if (!mine.done || !o?.done || finished) return;
    finished = true;
    const won = mine.score > o.score, tie = mine.score === o.score;
    stage.prepend(h("div", { class: `bg-vs ${tie ? "tie" : won ? "won" : "lost"}` }, h("b", null, tie ? "The same score" : won ? `You scored higher than ${o.name}` : `${o.name} scored higher`), h("span", null, `${mine.score} vs ${o.score}`)));
    tone(won ? "ok" : "tap");
  };
  const begin = () => {
    if (started) return;
    started = true;
    const level = room.level;
    // v1.64 a table game: each move goes to the server, which checks it and keeps them in order for both phones.
    if (g.table) {
      stop = g.run(stage, { level, mode: "live", seed: room.seed, live: {
        me: room.you === "host" ? 0 : 1, names: room.you === "host" ? ["You", room.guest.name] : [room.host.name, "You"],
        onMoves: (fn) => { moveListener = fn; fn(room.moves); },
        send: async (m) => { room = await api.post(`/api/games/rooms/${room.code}`, { move: m }); return room; },
        over: () => api.post(`/api/games/rooms/${room.code}`, { over: true }).catch(() => {}),
      }, done: (res) => { const p = recordPlay(loadProfile(), g, { score: res.score, points: res.points, level }); sync(p); stage.append(h("div", { class: "row center", style: { gap: "8px" } }, h("a", { class: "btn", href: `/games/live?game=${g.id}`, "data-link": "" }, "Another live game"), h("a", { class: "btn ghost", href: "/games", "data-link": "" }, "Brain training"))); } });
      return;
    }
    if (g.id === "ayo") {
      stop = g.run(stage, { rng: rngOf(room.seed), level, mode: "live", live: {
        me: room.you === "host" ? 0 : 1, names: room.you === "host" ? ["You", room.guest.name] : [room.host.name, "You"],
        onMoves: (fn) => { moveListener = fn; fn(room.moves); },
        send: async (pit) => { room = await api.post(`/api/games/rooms/${room.code}`, { move: pit }); return room; },
        over: () => api.post(`/api/games/rooms/${room.code}`, { over: true }).catch(() => {}),
      }, done: (res) => { const p = recordPlay(loadProfile(), g, { score: res.score, points: res.points, level }); sync(p); stage.append(h("a", { class: "btn", href: "/games/live", "data-link": "" }, "Another session")); } });
      return;
    }
    let last = 0;
    stop = g.run(stage, { rng: rngOf(room.seed), level, fair: true,
      onScore: (s) => { if (Date.now() - last > 1500) { last = Date.now(); api.post(`/api/games/rooms/${room.code}`, { score: s }).then((r) => { room = r; drawBar(); }).catch(() => {}); } },
      done: async (res) => {
        const p = recordPlay(loadProfile(), g, { score: res.score, points: res.points, level });
        sync(p);
        try { room = await api.post(`/api/games/rooms/${room.code}`, { score: res.score, done: true }); } catch { /* the next check sends it */ }
        drawBar();
        stage.replaceChildren(h("div", { class: "card stack bg-result" }, h("h2", null, `${res.score.toLocaleString()} points`), h("p", { class: "muted" }, res.summary), h("p", null, opp()?.done ? "" : `Waiting for ${opp()?.name} to finish…`), h("a", { class: "btn", href: "/games/live", "data-link": "" }, "Another session")));
        finishRace();
      } });
  };
  const waiting = () => h("section", { class: "card stack bg-result" }, markOf(g, true), h("h2", null, `${g.name}: waiting for the other person`), h("div", { class: "bg-code" }, room.code),
    h("p", { class: "muted" }, "They open Brain training → Live session → Join, and type this code."),
    h("button", { class: "btn soft", type: "button", onclick: () => share(`Join me for a live ${g.name} session on Simrah. Code ${room.code}: ${appUrl(`/games/live/${room.code}`)}`) }, icon("whatsapp"), "Send on WhatsApp"),
    h("button", { class: "btn", type: "button", onclick: async () => { const m = await import("../chatApps.js"); m.sendInSimchat({ label: `Join my ${g.name} session`, path: `/games/live/${room.code}`, text: `Join me for a live ${g.name} session.` }); } }, icon("chat"), "Send in Simchat"));
  const tick = async () => {
    try { room = await api.get(`/api/games/rooms/${room.code}`); } catch { return; }
    drawBar();
    if (room.guest && !started) { main.replaceChildren(g.table || g.id === "ayo" ? null : bar, stage); begin(); }
    if (moveListener) moveListener(room.moves);
    finishRace();
  };
  drawBar();
  if (room.guest) { main.replaceChildren(g.table || g.id === "ayo" ? null : bar, stage); begin(); } else main.replaceChildren(waiting());
  poll = setInterval(() => { if (!main.isConnected) return clearInterval(poll); tick(); }, 2000);
}
