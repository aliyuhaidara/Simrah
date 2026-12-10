// Small floating scientific calculator for lessons. It is local, works offline and never calls AI.
import { h, icon } from "./ui.js";
import { evaluate, show } from "./tools/calc.js";

const COURSE_SIGNALS = /\b(mathematics|maths?|algebra|geometry|trigonometry|physics|chemistry|accounting|bookkeeping|financial accounting|cost accounting|economics|statistics|quantitative methods|financial analysis)\b/i;
const LESSON_SIGNALS = /\b(calculat(?:e|es|ed|ing|ion|ions|or)|compute|equation|formula|fraction|decimal|percentage|percentages|ratio|ratios|probability|mean|median|standard deviation|interest rate|depreciation|profit margin|cash flow|balance sheet|break-even|break even|numerical|work out the value|solve for [a-z])\b/i;

/** Detect numeracy and formula-heavy courses/lessons from their existing text, with no AI request. */
export function topicNeedsCalculator(topic = {}) {
  const text = [topic.packTitle, topic.title, topic.summary, topic.explanation, topic.analogy, topic.example,
    ...(topic.keyPoints || []), ...(topic.terms || []).flatMap((x) => [x.term, x.definition]),
    ...(topic.bites || []).flatMap((x) => [x.title, x.body, x.instruction, x.prompt]),
    typeof topic.school === "string" ? topic.school : JSON.stringify(topic.school || "")].filter(Boolean).join(" ");
  return COURSE_SIGNALS.test(text) || LESSON_SIGNALS.test(text);
}

export function floatingCalculator({ context = "Lesson" } = {}) {
  let expr = "", ans = 0, deg = true, justDone = false;
  try { deg = localStorage.getItem("lwm-calc-deg") !== "0"; } catch { /* local storage may be disabled */ }

  const fab = h("button", { class: "study-calc-fab", type: "button", "aria-label": "Open lesson calculator", title: "Open calculator" }, icon("calc"));
  const expression = h("input", { class: "study-calc-expression", type: "text", inputmode: "decimal", autocomplete: "off", spellcheck: "false", placeholder: "Enter a calculation", "aria-label": "Calculation" });
  const result = h("output", { class: "study-calc-result", "aria-live": "polite" }, "0");
  const mode = h("button", { class: "study-calc-mode", type: "button", "aria-label": "Switch between degrees and radians" });
  const panel = h("section", { class: "study-calc-panel", hidden: true, "aria-label": "Study calculator" });
  // Keep the control on the viewport even on mobile webviews that retain stale stylesheet
  // positioning. The lesson view mounts this node directly under <body>, outside its scroller.
  const root = h("div", { class: "study-calc-float", style: {
    position: "fixed", zIndex: "55", left: "14px",
    bottom: "calc(var(--nav-h, 66px) + var(--dock-gap, 10px) + 16px + env(safe-area-inset-bottom))",
  } }, fab, panel);

  const draw = () => {
    expression.value = expr;
    mode.textContent = deg ? "DEG" : "RAD";
    if (justDone) return;
    if (!expr) { result.textContent = "0"; return; }
    try { result.textContent = show(evaluate(expr, { ans, deg })); } catch { result.textContent = ""; }
  };
  const put = (value) => {
    if (value === "ac") { expr = ""; justDone = false; return draw(); }
    if (value === "del") { expr = expr.replace(/(sin|cos|tan|asin|acos|atan|ln|log|exp|cbrt|Ans)\($|Ans$|.$/u, ""); justDone = false; return draw(); }
    if (value === "eq") {
      if (!expr) return;
      try { ans = evaluate(expr, { ans, deg }); result.textContent = show(ans); justDone = true; }
      catch (error) { result.textContent = error.message; }
      result.classList.add("done");
      return;
    }
    if (justDone) { expr = /^[+\-×÷^!%)]/u.test(value) ? "Ans" : ""; justDone = false; }
    expr += value;
    result.classList.remove("done");
    draw();
  };

  expression.addEventListener("input", () => { expr = expression.value; justDone = false; result.classList.remove("done"); draw(); });
  expression.addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); put("eq"); }
    if (event.key === "Escape") tuck();
  });
  mode.addEventListener("click", () => { deg = !deg; try { localStorage.setItem("lwm-calc-deg", deg ? "1" : "0"); } catch { /* storage may be disabled */ } draw(); });

  const keys = [
    ["sin", "sin("], ["cos", "cos("], ["tan", "tan("], ["√", "√("], ["xʸ", "^"],
    ["7", "7"], ["8", "8"], ["9", "9"], ["÷", "÷"], ["DEL", "del"],
    ["4", "4"], ["5", "5"], ["6", "6"], ["×", "×"], ["AC", "ac"],
    ["1", "1"], ["2", "2"], ["3", "3"], ["−", "−"], ["(", "("],
    ["0", "0"], [".", "."], ["Ans", "Ans"], ["+", "+"], ["=", "eq"],
  ];
  const pad = h("div", { class: "study-calc-pad" }, keys.map(([label, value]) => h("button", {
    class: `study-calc-key${["÷", "×", "−", "+"].includes(label) ? " op" : ""}${label === "=" ? " eq" : ""}${["AC", "DEL"].includes(label) ? " control" : ""}`,
    type: "button", "aria-label": label === "eq" ? "Calculate" : label, onclick: () => put(value),
  }, label)));
  const tuckButton = h("button", { class: "study-calc-tuck", type: "button", onclick: tuck, "aria-label": "Tuck the calculator away" }, icon("down"), "Tuck away");
  panel.replaceChildren(
    h("header", { class: "study-calc-head" },
      h("div", null, h("b", null, "Study calculator"), h("small", null, context)),
      h("div", { class: "row study-calc-head-tools" }, mode, tuckButton)),
    h("div", { class: "study-calc-screen" }, expression, result),
    pad,
    h("p", { class: "study-calc-foot" }, "Offline · calculation stays on this device"));
  fab.addEventListener("click", () => { fab.hidden = true; panel.hidden = false; expression.focus({ preventScroll: true }); });
  function tuck() { panel.hidden = true; fab.hidden = false; fab.focus({ preventScroll: true }); }
  draw();
  return root;
}
