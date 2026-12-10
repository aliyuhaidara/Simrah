import { h, icon, sheet } from "./ui.js";

/*
 * v1.32 Two minutes of calm: a circle that grows as you breathe in and shrinks as you breathe out (4 in, 2 hold,
 * 6 out). No sound at all; a soft buzz at the end on phones that have one. Used by the check-in and the Exam Day Kit.
 */
const STEPS = [["in", "Breathe in", 4], ["hold", "Hold", 2], ["out", "Breathe out slowly", 6]];
const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* not on iPhone */ } };

export function breather({ seconds = 120, onDone } = {}) {
  const word = h("b", { class: "br-word" }, "Ready");
  const left = h("small", { class: "br-left muted" }, `${Math.round(seconds / 60)} minutes`);
  const ball = h("div", { class: "br-ball", "aria-hidden": "true" }, h("i"));
  const startBtn = h("button", { class: "btn", type: "button" }, icon("play"), "Start");
  const el = h("div", { class: "breathe" }, ball, h("div", { class: "br-text", "aria-live": "polite" }, word, left), startBtn);
  let timer = null, end = 0;

  const stop = () => { clearTimeout(timer); timer = null; el.classList.remove("on"); ball.dataset.step = ""; };
  const step = (i) => {
    if (!el.isConnected && timer) return stop();
    const rest = Math.max(0, Math.round((end - Date.now()) / 1000));
    if (rest <= 0) {
      stop();
      word.textContent = "Well done";
      left.textContent = "Notice how you feel now.";
      startBtn.replaceChildren(icon("refresh"), "Again");
      startBtn.hidden = false;
      buzz(120);
      onDone?.();
      return;
    }
    const [id, label, s] = STEPS[i % STEPS.length];
    ball.dataset.step = id;
    ball.style.setProperty("--d", `${s}s`);
    word.textContent = label;
    left.textContent = `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, "0")} left`;
    timer = setTimeout(() => step(i + 1), s * 1000);
  };
  startBtn.addEventListener("click", () => {
    end = Date.now() + seconds * 1000;
    startBtn.hidden = true;
    el.classList.add("on");
    step(0);
  });
  el.stop = stop;
  return el;
}

/** The breather in a sheet of its own. */
export function breatheSheet(title = "Two minutes of calm") {
  let b = null;
  return sheet(title, (close) => {
    b = breather();
    return h("div", null,
      h("p", { class: "muted small" }, "Sit back, drop your shoulders and follow the circle. Breathe through your nose if you can."),
      b,
      h("div", { class: "row", style: { justifyContent: "flex-end" } }, h("button", { class: "btn ghost", type: "button", onclick: () => close(true) }, "Done")));
  }, { cls: "br-sheet" }).finally(() => b?.stop());
}
