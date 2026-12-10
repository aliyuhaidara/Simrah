// v1.64 The table games (Whot, Ludo, Chess, Draughts, Word Grid): one runner for every way of playing them.
//   ai     you against Simrah (one to three Simrah players where the game allows more than two)
//   local  two to four people passing one phone (cards and racks are hidden behind a "pass the phone" screen)
//   live   two people on two phones: each move is sent to the server, which checks it with the same rules
// Each game gives its rules (games/rules/*.js) and a view: draw(box, view) where view = { s, me, names, can, play,
// note, hidden }. The runner applies moves, lets Simrah play her turns, and reports the result.
import { h, icon } from "../ui.js";
import { tone } from "./engine.js";

export const SIMRAH = ["Simrah", "Simrah II", "Simrah III"];
const LEVELS = ["Easy", "Fair", "Clever", "Strong", "Master"];

/** The start screen of a table game: strength, number of players, and the three ways to play. */
export function startScreen(g, { level, players, onStart, liveHref }) {
  let lv = level, n = players;
  const lvRow = h("div", { class: "gx-seg", role: "radiogroup", "aria-label": "Simrah's strength" });
  const drawLv = () => lvRow.replaceChildren(...LEVELS.map((t, k) => h("button", { type: "button", role: "radio", "aria-checked": String(lv === k + 1), class: lv === k + 1 ? "on" : "", onclick: () => { lv = k + 1; drawLv(); } }, t)));
  drawLv();
  const nRow = g.players[1] > 2 ? h("div", { class: "gx-seg", role: "radiogroup", "aria-label": "Players" }) : null;
  const drawN = () => nRow?.replaceChildren(...[2, 3, 4].filter((k) => k <= g.players[1]).map((k) => h("button", { type: "button", role: "radio", "aria-checked": String(n === k), class: n === k ? "on" : "", onclick: () => { n = k; drawN(); } }, `${k} players`)));
  drawN();
  return h("section", { class: "gx-start" },
    h("div", { class: "gx-start-art", "aria-hidden": "true" }, g.art?.() || null),
    h("div", { class: "gx-start-body" },
      h("h2", null, g.name), h("p", null, g.blurb),
      h("h4", null, "Against Simrah"), lvRow, nRow,
      h("button", { class: "btn big block", type: "button", onclick: () => onStart({ mode: "ai", level: lv, players: n }) }, icon("play"), n > 2 ? `Play against ${n - 1} Simrah players` : "Play against Simrah"),
      h("button", { class: "btn soft block", type: "button", onclick: () => onStart({ mode: "local", level: lv, players: n }) }, icon("group"), `${n} people on this phone`),
      h("a", { class: "btn ghost block", href: liveHref, "data-link": "" }, icon("wifi"), "Live with someone on their phone"),
      g.rules ? h("details", { class: "gx-rules" }, h("summary", null, icon("help"), ` How to play ${g.name}`), h("ul", null, g.rules.map((r) => h("li", null, r)))) : null));
}

/**
 * Runs one game. ctx: { rng, level, done, mode, players, seed, live } where live = { me, names, onMoves(fn), send(move),
 * over() }. Returns a stop function.
 */
export function runTable(g, R, stage, ctx) {
  const { level = 3, done, mode = "ai", live = null } = ctx;
  const n = mode === "live" ? 2 : Math.max(g.players[0], Math.min(g.players[1], ctx.players || 2));
  const seed = ctx.seed || Math.floor((ctx.rng?.() || Math.random()) * 2 ** 31) + 1;
  let s = R.init(seed, n);
  const me = mode === "live" ? live.me : 0;
  const names = mode === "live" ? live.names : mode === "local" ? Array.from({ length: n }, (_, k) => `Player ${k + 1}`) : ["You", ...SIMRAH.slice(0, n - 1)];
  const human = (p) => mode === "local" || p === me;
  const timers = [];
  let ended = false, busy = false, applied = 0, shownFor = mode === "local" ? 0 : me, cover = false;
  const box = h("div", { class: `gx-table gx-${g.id}` });
  const msg = h("p", { class: "gx-msg", "aria-live": "polite" });
  const tools = h("div", { class: "gx-tools" },
    mode !== "local" && g.resign !== false ? h("button", { class: "btn ghost small", type: "button", onclick: () => resign() }, icon("flag"), "Resign") : null);
  stage.replaceChildren(box, msg, tools);

  const view = () => ({ s, R, me: shownFor, names, mode, level, can: !ended && !busy && !cover && human(R.turnOf(s)) && (mode !== "live" || R.turnOf(s) === me), play, note: (t) => { msg.textContent = t; }, hidden: (p) => p !== shownFor });
  const draw = () => {
    if (cover) return;
    g.draw(box, view());
    if (ended) return;
    const t = R.turnOf(s);
    if (!msg.dataset.keep) msg.textContent = mode === "live" ? (t === me ? "Your turn." : `${names[t]}'s turn…`) : human(t) ? (mode === "local" ? `${names[t]}'s turn.` : "Your turn.") : `${names[t]} is thinking…`;
    delete msg.dataset.keep;
  };
  // Pass and play: games with hidden cards cover the screen until the next player is holding the phone.
  const handOver = (p) => {
    if (!g.hidden || mode !== "local" || p === shownFor) { shownFor = mode === "local" ? p : shownFor; return draw(); }
    cover = true;
    box.replaceChildren(h("div", { class: "gx-cover" }, h("b", null, `Pass the phone to ${names[p]}`), h("p", null, "Only they should see the next screen."),
      h("button", { class: "btn big", type: "button", onclick: () => { cover = false; shownFor = p; draw(); } }, `I'm ${names[p]}: show my ${g.hiddenWord || "cards"}`)));
    msg.textContent = "";
  };
  const finish = (r) => {
    if (ended) return;
    ended = true;
    const w = r.winner;
    const mine = mode === "local" ? w : me;
    const iWon = mode !== "local" && w === me, tie = w === -1;
    const text = g.verdict?.(s, r, names, me) || (tie ? "A draw." : mode === "local" ? `${names[w]} wins.` : iWon ? "You win." : `${names[w]} wins.`);
    msg.textContent = text;
    tone(iWon || (mode === "local" && !tie) ? "win" : tie ? "tap" : "bad");
    live?.over?.();
    draw();
    const score = Math.max(0, Math.round((g.score?.(s, r, mine) ?? 0) + (iWon ? 200 + (mode === "ai" ? level * 60 : 100) : tie ? 80 : 0)));
    timers.push(setTimeout(() => done({ score, points: mode === "local" ? 30 : tie ? 50 : iWon ? Math.min(100, 55 + level * 9) : 15, summary: text, won: iWon, tie }), 1400));
  };
  const resign = () => {
    if (ended) return;
    if (!confirm("Resign this game?")) return;
    if (mode === "live") live.send({ t: "resign" }).catch(() => {});
    finish({ winner: mode === "live" ? 1 - me : 1, resigned: true });
  };
  const after = () => {
    const r = R.result(s);
    if (r) return finish(r);
    const t = R.turnOf(s);
    if (mode === "ai" && !human(t)) {
      busy = true; draw();
      timers.push(setTimeout(() => {
        busy = false;
        if (ended) return;
        const m = R.bestMove(s, level, Math.random);
        s = R.apply(s, m);
        g.sound?.(s);
        after();
      }, g.pace?.(s) ?? 700));
      return;
    }
    if (mode === "local") return handOver(t);
    draw();
  };
  async function play(m) {
    if (ended || busy || !R.valid(s, m)) { if (!R.valid(s, m)) tone("bad"); return false; }
    if (mode === "live") {
      busy = true;
      try { const room = await live.send(m); busy = false; apply(room.moves); } catch (e) { busy = false; msg.textContent = e.message; msg.dataset.keep = "1"; draw(); return false; }
      return true;
    }
    s = R.apply(s, m);
    g.sound?.(s);
    after();
    return true;
  }
  // Live: the moves come from the server in order; each one is applied once.
  function apply(moves = []) {
    let changed = false;
    while (applied < moves.length && !ended) {
      const m = moves[applied++];
      if (m?.t === "resign") { finish({ winner: m.by === "host" ? 1 : 0, resigned: true }); return; }
      try { s = R.apply(s, m); changed = true; } catch { /* already applied */ }
    }
    if (changed) { g.sound?.(s); after(); }
  }
  if (mode === "live") live.onMoves(apply);
  if (mode === "local") handOver(0); else after();
  return () => timers.forEach(clearTimeout);
}
