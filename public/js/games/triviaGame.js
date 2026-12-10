// v1.61 the knowledge quiz; v1.63.1 "General Knowledge" for adult learners: choose an area (or Mixed), ten timed
// questions, and after every answer Simrah says why, so the round teaches. No wheel, crowns, coins or lives: one 50:50
// and one skip per round. Questions: the built-in bank, extra ones written ahead (kept on the phone) and "My lessons"
// from the learner's own courses. Challenges and live rounds use the built-in bank only, Mixed, from the same seed,
// so both people get the same questions.
import { h, icon } from "../ui.js";
import { state } from "../main.js";
import { TRIVIA, TRIVIA_CATS } from "./trivia.js";
import { freshPick, seenKey, shuffleOf, storedTrivia, tone, topUpTrivia, unseenIn } from "./engine.js";

const SECS = 20, TOTAL = 10;
export const trivia = {
  id: "trivia", name: "General Knowledge", mark: "GK", skill: "knowledge", maxLevel: 1, fairDiffers: true,
  blurb: "Ten timed questions on science, Nigeria, history, technology, health, your own lessons and more, each with the reason.",
  run(stage, { rng, done, onScore, fair = false }) {
    const muslim = state.user?.profile?.religion === "islam";
    const stored = fair ? { list: [], mine: [] } : storedTrivia();
    const cats = TRIVIA_CATS.filter((c) => !c.muslim || (muslim && !fair)); // a challenge or live round uses the same areas for both people
    const MINE = { id: "mine", name: "My lessons", color: "#0f766e" };
    const areas = [...cats, ...(stored.mine?.length >= 4 ? [MINE] : [])];
    const pool = (id) => (id === "mine" ? stored.mine : [...(TRIVIA[id] || []), ...stored.list.filter((x) => x.cat === id).map((x) => x.q)]);
    const used = new Set();
    let n = 0, right = 0, score = 0, timer = null, area = null, fiftyLeft = fair ? 0 : 1, skipLeft = fair ? 0 : 1, secs = 0;
    const scoreEl = h("b", null, "0"), nEl = h("b", null, `0/${TOTAL}`), rightEl = h("b", null, "0");
    const body = h("div", { class: "tv-body" });

    const next = () => {
      if (n >= TOTAL) return end();
      const cat = area === "mixed" ? cats[Math.floor(rng() * cats.length)] : areas.find((c) => c.id === area);
      const list = pool(cat.id);
      const q = freshPick(rng, list, { ns: "trivia", fair, skip: used }); // v1.62 what this learner hasn't seen comes first
      used.add(seenKey(q));
      if (!fair && cat.id !== "mine") topUpTrivia(cat.id, unseenIn("trivia", list).length);
      n++; nEl.textContent = `${n}/${TOTAL}`;
      const order = shuffleOf(rng, q[1].map((_, i) => i));
      const t0 = Date.now();
      let answered = false;
      const bar = h("i"), clock = h("div", { class: "bg-timer" }, bar);
      const opts = h("div", { class: "bg-opts" });
      const why = h("div");
      const answer = (i, btn) => {
        if (answered) return;
        answered = true; clearInterval(timer);
        secs += Math.min(SECS, (Date.now() - t0) / 1000);
        const ok = i === q[2];
        [...opts.children].forEach((b) => { b.disabled = true; if (Number(b.dataset.i) === q[2]) b.classList.add("good"); });
        if (ok) { right++; score += 100 + Math.max(0, Math.round((SECS - (Date.now() - t0) / 1000) * 5)); tone("ok"); }
        else { if (btn) btn.classList.add("bad"); tone("bad"); }
        scoreEl.textContent = String(score); rightEl.textContent = String(right); onScore?.(score);
        why.replaceChildren(h("div", { class: `tv-why ${ok ? "ok" : "no"}` }, h("b", null, ok ? "Correct." : i < 0 ? "Time is up." : "Incorrect."), q[3] ? h("p", null, q[3]) : null,
          h("button", { class: "btn block", type: "button", onclick: next }, n >= TOTAL ? "See the results" : "Next question", icon("next"))));
      };
      opts.replaceChildren(...order.map((i) => h("button", { type: "button", class: "bg-opt", "data-i": i, onclick: (e) => answer(i, e.currentTarget) }, q[1][i])));
      const aids = fair ? null : h("div", { class: "tv-life" },
        h("button", { class: "btn ghost small", type: "button", disabled: !fiftyLeft, onclick: (e) => {
          if (!fiftyLeft || answered) return;
          fiftyLeft = 0; e.currentTarget.disabled = true;
          shuffleOf(rng, [...opts.children].filter((b) => Number(b.dataset.i) !== q[2])).slice(0, Math.max(0, q[1].length - 2)).forEach((b) => (b.style.visibility = "hidden"));
        } }, `50:50 · ${fiftyLeft} left`),
        h("button", { class: "btn ghost small", type: "button", disabled: !skipLeft, onclick: () => { if (!skipLeft || answered) return; skipLeft = 0; answered = true; clearInterval(timer); n--; next(); } }, `Skip · ${skipLeft} left`));
      body.replaceChildren(h("div", { class: "tv-cat", style: { "--c": cat.color } }, cat.name), clock, h("p", { class: "tv-q" }, q[0]), opts, aids, why);
      timer = setInterval(() => { const left = SECS - (Date.now() - t0) / 1000; bar.style.width = `${Math.max(0, (left / SECS) * 100)}%`; clock.classList.toggle("low", left < 5); if (left <= 0) answer(-1, null); }, 100);
    };
    const end = () => {
      clearInterval(timer);
      done({ score, points: Math.round((right / Math.max(1, n)) * 100), summary: `${right} of ${n} correct · ${n ? (secs / n).toFixed(1) : 0} seconds an answer on average` });
    };
    const begin = (id) => { area = id; next(); };

    stage.replaceChildren(h("div", { class: "bg-head" }, h("div", { class: "bg-stat" }, h("small", null, "Question"), nEl), h("div", { class: "bg-stat" }, h("small", null, "Correct"), rightEl), h("div", { class: "bg-stat" }, h("small", null, "Score"), scoreEl)), body);
    if (fair) begin("mixed");
    else body.replaceChildren(h("p", { class: "bg-msg" }, "Choose an area, or Mixed for a bit of everything."),
      h("div", { class: "tv-pick" }, h("button", { type: "button", class: "bg-opt", style: { "--c": "#334155" }, onclick: () => begin("mixed") }, "Mixed"),
        ...areas.map((c) => h("button", { type: "button", class: "bg-opt", style: { "--c": c.color }, onclick: () => begin(c.id) }, c.name))));
    return () => clearInterval(timer);
  },
};
