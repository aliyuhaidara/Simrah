// Seeded, on-device brain games. No account data, network request or AI call is needed to play.
import { h } from "../ui.js";
import { shuffleOf, tone } from "./engine.js";

const head = (...kids) => h("div", { class: "bg-head" }, ...kids);
const stat = (label, el) => h("div", { class: "bg-stat" }, h("small", null, label), el);

const ODD_SETS = [
  { peers: ["Mango", "Banana", "Orange"], odd: "Carrot", why: "Carrot is a root vegetable; the others are fruits." },
  { peers: ["Monday", "Wednesday", "Friday"], odd: "January", why: "January is a month; the others are days of the week." },
  { peers: ["Lagos", "Kano", "Dutse"], odd: "Naira", why: "Naira is a currency; the others are Nigerian cities." },
  { peers: ["Triangle", "Square", "Circle"], odd: "Blue", why: "Blue is a colour; the others are shapes." },
  { peers: ["Mercury", "Earth", "Jupiter"], odd: "Sirius", why: "Sirius is a star; the others are planets." },
  { peers: ["Copper", "Iron", "Aluminium"], odd: "Wood", why: "Wood is not a metal; the others are metals." },
  { peers: ["Flute", "Drum", "Guitar"], odd: "Notebook", why: "A notebook is for writing; the others are musical instruments." },
  { peers: ["Doctor", "Nurse", "Pharmacist"], odd: "Pilot", why: "A pilot works in aviation; the others are health professionals." },
  { peers: ["River", "Lake", "Ocean"], odd: "Desert", why: "A desert is a dry landform; the others are bodies of water." },
  { peers: ["Kilogram", "Gram", "Tonne"], odd: "Litre", why: "Litre measures volume; the others measure mass." },
  { peers: ["Eagle", "Falcon", "Hawk"], odd: "Dolphin", why: "A dolphin is a mammal that lives in water; the others are birds of prey." },
  { peers: ["Book", "Newspaper", "Magazine"], odd: "Pillow", why: "A pillow is for resting; the others are things people read." },
  { peers: ["January", "March", "May"], odd: "Tuesday", why: "Tuesday is a day; the others are months." },
  { peers: ["2", "4", "8"], odd: "9", why: "Nine is odd; the others are even numbers." },
  { peers: ["16", "25", "36"], odd: "30", why: "Sixteen, twenty-five and thirty-six are square numbers." },
  { peers: ["A", "E", "I"], odd: "B", why: "B is a consonant; the others are vowels." },
  { peers: ["Fever", "Cough", "Rash"], odd: "Keyboard", why: "A keyboard is a device; the others can be signs of illness." },
  { peers: ["Rectangle", "Pentagon", "Hexagon"], odd: "Sphere", why: "A sphere is three-dimensional; the others are flat polygons." },
  { peers: ["Fajr", "Dhuhr", "Maghrib"], odd: "Ramadan", why: "Ramadan is a month; the others are names of daily prayers." },
  { peers: ["Kano", "Jigawa", "Borno"], odd: "Accra", why: "Accra is in Ghana; the others are Nigerian states or cities." },
  { peers: ["Seed", "Root", "Stem"], odd: "Cloud", why: "A cloud is in the sky; the others are parts of a plant." },
  { peers: ["Chair", "Table", "Shelf"], odd: "Spoon", why: "A spoon is a utensil; the others are furniture." },
  { peers: ["January", "April", "July"], odd: "Autumn", why: "Autumn is a season; the others are months." },
  { peers: ["Abuja", "Accra", "Dakar"], odd: "Nile", why: "The Nile is a river; the others are capital cities." },
];

export const oddOneOut = {
  id: "oddone", name: "Odd One Out", mark: "OO", skill: "logic", maxLevel: 5,
  blurb: "Spot the item that breaks the pattern, then see the reason behind it.",
  run(stage, { rng, done, onScore }) {
    const total = 10, deck = shuffleOf(rng, ODD_SETS).slice(0, total);
    let round = 0, right = 0, streak = 0, bestStreak = 0, score = 0, locked = false, ended = false;
    const roundEl = h("b", null, "1 / 10"), scoreEl = h("b", null, "0");
    const prompt = h("div", { class: "gx-extra-prompt" }, h("small", null, "Reasoning"), h("b", null, "Which one does not belong?"));
    const options = h("div", { class: "gx-odd-options" });
    const feedback = h("div", { class: "gx-extra-feedback", "aria-live": "polite" });
    const timers = new Set();
    const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
    let clock = 60;
    const clockEl = h("b", null, "60 s");
    let interval = setInterval(() => { clock--; clockEl.textContent = `${clock} s`; if (clock <= 0) finish(); }, 1000);
    const finish = () => {
      if (ended) return;
      ended = true; clearInterval(interval); timers.forEach(clearTimeout); timers.clear();
      done({ score, points: Math.round((right / total) * 100), summary: `${right} of ${total} correct · best streak ${bestStreak}` });
    };
    const next = () => {
      if (round >= total) return finish();
      locked = false;
      const q = deck[round], choices = shuffleOf(rng, [...q.peers, q.odd]);
      roundEl.textContent = `${round + 1} / ${total}`;
      feedback.replaceChildren();
      options.replaceChildren(...choices.map((choice) => h("button", { type: "button", class: "gx-odd-option", onclick: (e) => {
        if (locked || ended) return;
        locked = true;
        options.querySelectorAll("button").forEach((b) => { b.disabled = true; if (b.querySelector("span")?.textContent === q.odd) b.classList.add("answer"); });
        const hit = choice === q.odd;
        if (hit) { right++; streak++; bestStreak = Math.max(bestStreak, streak); score += 100 + Math.min(50, streak * 5); e.currentTarget.classList.add("right"); tone("ok"); }
        else { streak = 0; e.currentTarget.classList.add("wrong"); tone("bad"); }
        scoreEl.textContent = score.toLocaleString(); onScore?.(score);
        feedback.replaceChildren(h("b", null, hit ? "Good observation" : `The answer was ${q.odd}`), h("span", null, q.why));
        round++;
        later(next, 1150);
      } }, h("span", null, choice), h("span", { class: "gx-odd-arrow", "aria-hidden": "true" }, "›"))));
    };
    stage.replaceChildren(head(stat("Round", roundEl), stat("Score", scoreEl), stat("Time", clockEl)), prompt, options, feedback,
      h("p", { class: "bg-msg" }, "Take a moment to compare the group. There is one clear answer."));
    next();
    return () => { ended = true; clearInterval(interval); timers.forEach(clearTimeout); };
  },
};

const PAD_INFO = [
  { name: "Amber", symbol: "●", color: "#c27a19" },
  { name: "Ocean", symbol: "◆", color: "#1879a9" },
  { name: "Leaf", symbol: "▲", color: "#17805b" },
  { name: "Berry", symbol: "■", color: "#a63d75" },
];

export const patternPulse = {
  id: "pattern", name: "Pattern Pulse", mark: "PP", skill: "memory", maxLevel: 5,
  blurb: "Watch the pattern, then tap it back. Each round adds one more step.",
  run(stage, { rng, level = 1, done, onScore }) {
    const rounds = 6;
    let round = 0, score = 0, lives = 2, sequence = [], cursor = 0, active = false, ended = false;
    const timers = new Set();
    const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
    const roundEl = h("b", null, `0 / ${rounds}`), scoreEl = h("b", null, "0"), livesEl = h("b", null, String(lives));
    const message = h("p", { class: "gx-extra-feedback", "aria-live": "polite" }, "Get ready to watch.");
    const pads = h("div", { class: "gx-pattern-pads" });
    const replay = h("button", { class: "btn soft small", type: "button", hidden: true, onclick: () => showSequence() }, "Show the pattern again");
    const padButtons = PAD_INFO.map((pad, i) => h("button", { type: "button", class: `gx-pattern-pad p${i}`, disabled: true, "aria-label": pad.name, onclick: (e) => tap(i, e.currentTarget) },
      h("span", { class: "gx-pattern-symbol", "aria-hidden": "true" }, pad.symbol), h("b", null, pad.name)));
    pads.replaceChildren(...padButtons);
    const finish = () => {
      if (ended) return;
      ended = true; active = false; timers.forEach(clearTimeout); timers.clear();
      done({ score, points: Math.min(100, 16 + round * 14), summary: `${round} of ${rounds} patterns completed · longest ${Math.max(0, round + level + 1)} steps` });
    };
    function showSequence() {
      if (ended) return;
      active = false; cursor = 0; replay.hidden = true;
      padButtons.forEach((b) => { b.disabled = true; b.classList.remove("flash", "right", "wrong"); });
      message.textContent = "Watch the pattern…";
      sequence.forEach((n, i) => later(() => {
        if (ended) return;
        message.textContent = `Watch · ${i + 1} of ${sequence.length}`;
        padButtons[n].classList.add("flash");
        later(() => padButtons[n].classList.remove("flash"), 330);
      }, 540 + i * 680));
      later(() => {
        if (ended) return;
        active = true; padButtons.forEach((b) => { b.disabled = false; });
        message.textContent = `Your turn · repeat ${sequence.length} steps`;
      }, 540 + sequence.length * 680);
    }
    function startRound() {
      if (round >= rounds) return finish();
      roundEl.textContent = `${round + 1} / ${rounds}`;
      const length = Math.min(12, level + round + 2);
      sequence = Array.from({ length }, () => Math.floor(rng() * PAD_INFO.length));
      showSequence();
    }
    function tap(i, button) {
      if (!active || ended) return;
      button.classList.add("flash"); later(() => button.classList.remove("flash"), 150);
      tone("tap");
      if (sequence[cursor] !== i) {
        active = false; lives--; livesEl.textContent = String(lives); button.classList.add("wrong");
        padButtons.forEach((b) => { b.disabled = true; });
        if (lives <= 0) { message.textContent = "That was a tough pattern. Your progress still counts."; later(finish, 850); return; }
        message.textContent = "Close. Watch it once more, then try again.";
        replay.hidden = false;
        return;
      }
      button.classList.add("right"); cursor++;
      if (cursor >= sequence.length) {
        active = false; round++; score += 80 + sequence.length * 15;
        roundEl.textContent = `${round} / ${rounds}`; scoreEl.textContent = score.toLocaleString(); onScore?.(score);
        padButtons.forEach((b) => { b.disabled = true; });
        message.textContent = "Pattern remembered. The next one grows."; tone("ok");
        later(startRound, 850);
      } else message.textContent = `Good · ${cursor} of ${sequence.length}`;
    }
    stage.replaceChildren(head(stat("Round", roundEl), stat("Score", scoreEl), stat("Tries", livesEl)),
      h("section", { class: "gx-pattern-board" }, h("div", { class: "gx-pattern-orbit", "aria-hidden": "true" }), pads), message,
      h("div", { class: "row center" }, replay), h("p", { class: "small muted center" }, "No rush. You can replay a pattern before your next try."));
    startRound();
    return () => { ended = true; active = false; timers.forEach(clearTimeout); };
  },
};
