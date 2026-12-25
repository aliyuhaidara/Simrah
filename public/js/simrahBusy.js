// v2.43 "Simrah is working": one full-screen, lightweight animation used everywhere Simrah does a job that takes a
// while (research, building courses, Docs, images, uploads, tools), whether the AI or her built-in engine does it.
// Chat keeps its own small line, with its playful thinking words (THINK_WORDS).
//
// What it shows: since v3.1 a moving scene that suits the job (scenes.js), a status line that changes every couple of seconds (what she's doing, in words that suit the job),
// a "while you wait" card with study tips and odd facts, the time so far and which engine is working. "Keep using the
// app" shrinks it to a small pulsing pill; the job carries on. No libraries, and it honours
// prefers-reduced-motion. It appears only for jobs that last over ~0.9 s, so quick ones never flash.
import { h, icon, scene } from "./ui.js";

/** Chat's "thinking" words: shown one after another while Simrah prepares an answer. */
export const THINK_WORDS = [
  "Thinking…", "Pondering…", "Brainstorming…", "Connecting the dots…", "Consulting my notes…", "Untangling it…", "Doing the maths…",
  "Cooking up an answer…", "Stirring the jollof of knowledge…", "Polishing my glasses…", "Flipping through 1,000 pages…", "Asking my inner professor…",
  "Herding the facts…", "Warming up the brain cells…", "Sharpening my pencil…", "Juggling ideas…", "Brewing wisdom…", "Counting on my fingers…",
  "Doing brain push-ups…", "Waking up the library owl…", "Squinting at the problem…", "Untying the knots…", "Making it make sense…", "Almost there…",
];

const SCRIPTS = {
  research: ["Reading the literature…", "Weighing what scholars found…", "Checking every citation is real…", "Spotting the gap your study fills…", "Arguing with herself about methodology…", "Sorting evidence from opinion…", "Building your theoretical framework…", "Writing in an academic voice…", "Making Reviewer 2 happy…"],
  lesson: ["Mapping the topic…", "Breaking it into bite-size ideas…", "Sketching the diagrams…", "Writing worked examples…", "Hiding traps for the quiz…", "Making flashcards…", "Turning the textbook into stories…"],
  course: ["Looking up your department…", "Reading course outlines…", "Matching course codes…", "Checking what other students built…", "Lining up the semester…"],
  docs: ["Reading your document…", "Finding the right words…", "Tidying the structure…", "Checking the flow…", "Polishing every sentence…"],
  image: ["Looking closely at the picture…", "Finding the edges…", "Mixing the colours…", "Framing it just right…"],
  upload: ["Opening your files…", "Reading every page…", "Finding the chapters…", "Pulling out the key terms…"],
  business: ["Crunching the numbers…", "Reading the market…", "Drafting the plan…", "Checking the sums twice…"],
  deen: ["Opening the books…", "Checking the sources…", "Reading the scholars' notes…", "Choosing gentle words…", "Writing it with care…"],
  food: ["Checking your pantry…", "Tasting the idea…", "Balancing the plate…", "Writing the steps…", "Counting the naira…"],
  law: ["Reading the statute…", "Finding the cases…", "Weighing both sides…", "Writing it plainly…"],
  code: ["Reading your code…", "Tracing the bug…", "Thinking like the computer…", "Writing a clean example…"],
  download: ["Bringing it to your phone…", "Packing the lessons…", "Almost there…"],
  payment: ["Opening the payment page…", "Checking the details…"],
  update: ["Backing up first…", "Putting the new files in place…", "Checking everything…"],
  send: ["Preparing each message…", "Sending…"],
  secure: ["Locking it…", "Checking it is safe…"],
  work: ["Getting to work…", "Rolling up her sleeves…", "Putting it together…", "Checking her work…", "Adding the finishing touches…"],
};
/** v3.1 which scene plays for which job. */
const WORKING = { research: "searching", course: "searching", law: "searching", lesson: "writing", docs: "writing", deen: "checking", image: "scanning", upload: "uploading", business: "analysing", data: "analysing", food: "thinking", code: "processing", work: "processing", download: "downloading", payment: "payment", update: "updating", send: "sending", secure: "securing" };
const TIPS = [
  "Tip: explaining an idea to a friend is one of the fastest ways to remember it.",
  "Tip: short, spaced revision beats one long night of cramming.",
  "Fun fact: an octopus has three hearts.",
  "Tip: test yourself before you feel ready. Mistakes now make memories later.",
  "Fun fact: honey found in ancient Egyptian tombs was still edible.",
  "Tip: draw it. A rough sketch of an idea helps you understand it.",
  "Fun fact: bananas are berries, but strawberries aren't.",
  "Tip: a good research question is narrow enough to answer and wide enough to matter.",
  "Fun fact: the Eiffel Tower grows about 15 cm taller in summer heat.",
  "Tip: in exams, answer the question asked, then stop.",
  "Fun fact: Nigeria has over 500 living languages.",
  "Tip: a 5-minute walk can refresh a tired brain better than coffee.",
];

let el = null, count = 0, mini = false, tick = 0, started = 0, current = null;
const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
const time = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

function draw(o) {
  const say = h("p", { class: "sb-say", "aria-live": "polite" }, (SCRIPTS[o.kind] || SCRIPTS.work)[0]);
  const tip = h("p", { class: "sb-tip" }, TIPS[Math.floor(Math.random() * TIPS.length)]);
  const clock = h("span", { class: "sb-clock" }, "0:00");
  const shrink = h("button", { type: "button", class: "btn soft small sb-hide" }, icon("down"), "Keep using the app");
  const card = h("div", { class: "sb-card", role: "status" },
    h("div", { class: "sb-stage", "aria-hidden": "true" }, scene(WORKING[o.kind] || "processing", { size: 280 })),
    h("h3", { class: "sb-title" }, o.title || "Simrah is on it"),
    say,
    h("div", { class: "sb-bar" }, h("i")),
    h("div", { class: "sb-meta" }, h("span", { class: "sb-engine" + (o.engine === "builtin" ? " free" : "") }, icon(o.engine === "builtin" ? "zap" : "sparkle"), o.engine === "builtin" ? "Built-in engine · free" : "Simrah AI"), clock),
    h("div", { class: "sb-wait" }, h("small", null, "While you wait"), tip),
    shrink);
  const pill = h("button", { type: "button", class: "sb-pill", "aria-label": "Simrah is still working. Show progress" }, h("img", { src: "/brand/portrait-circle-160.png?v=6", alt: "", width: 22, height: 22 }), h("span", null, "Working…"));
  const root = h("div", { class: "sb-veil" + (reduced() ? " still" : ""), "data-kind": o.kind || "work" }, card, pill);
  shrink.addEventListener("click", () => { mini = true; root.classList.add("mini"); });
  pill.addEventListener("click", () => { mini = false; root.classList.remove("mini"); });
  root._parts = { say, tip, clock, pill };
  return root;
}

function show(o) {
  current = o;
  if (!el) {
    el = draw(o); document.body.append(el); started = Date.now();
    if (mini) el.classList.add("mini");
    let n = 0;
    clearInterval(tick);
    tick = setInterval(() => {
      if (!el) return clearInterval(tick);
      n++;
      const p = el._parts, lines = SCRIPTS[current?.kind] || SCRIPTS.work;
      p.clock.textContent = time(Date.now() - started);
      if (n % 2 === 0 && !current?.fixed) p.say.textContent = lines[(n / 2) % lines.length];
      if (n % 6 === 0) p.tip.textContent = TIPS[(TIPS.indexOf(p.tip.textContent) + 1) % TIPS.length];
      p.pill.lastChild.textContent = `Working… ${time(Date.now() - started)}`;
    }, 1100);
  }
}
function hide() {
  clearInterval(tick);
  if (!el) return;
  const gone = el; el = null;
  gone.classList.add("out");
  setTimeout(() => gone.remove(), 260);
}

/**
 * Starts the animation for one job. { kind: research|lesson|course|docs|image|upload|business|work, title, engine:
 * "ai"|"builtin", delay } → { say(text), done() }. Several jobs at once share one screen; it closes after the last.
 */
export function busy(o = {}) {
  count++;
  let finished = false;
  const t = setTimeout(() => { if (!finished) show(o); }, o.delay ?? 900);
  return {
    say(text) { if (el && text) { el._parts.say.textContent = text; current = { ...current, fixed: true }; } },
    done() { if (finished) return; finished = true; clearTimeout(t); if (--count <= 0) { count = 0; hide(); } },
  };
}

/** Runs a promise under the animation. */
export async function withBusy(promise, o) { const b = busy(o); try { return await promise; } finally { b.done(); } }

export { kindFor } from "./busyKind.js";
