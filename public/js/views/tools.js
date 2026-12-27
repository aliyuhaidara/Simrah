// v1.64 two study tools: a scientific calculator (works offline; "Explain the steps" hands the sum to Solve) and
// Saved questions (questions kept from quizzes, mock exams and Deen Academy exams, to go over again).
import { go, state } from "../main.js";
import { h, icon, scene, toast } from "../ui.js";
import { evaluate, pretty, show } from "../tools/calc.js";
import { removeSaved, savedQuestions } from "../savedQuestions.js";
import { openExport } from "../export.js";

const HIST = "lwm-calc-history";
const readHist = () => { try { return JSON.parse(localStorage.getItem(HIST) || "[]"); } catch { return []; } };
const writeHist = (l) => { try { localStorage.setItem(HIST, JSON.stringify(l.slice(0, 30))); } catch { /* full */ } };

export async function calculator({ main, setTitle, onCleanup }) {
  setTitle("Calculator", "/");
  main.className = "main narrow";
  let expr = "", ans = 0, deg = (() => { try { return localStorage.getItem("lwm-calc-deg") !== "0"; } catch { return true; } })(), shift = false, justDone = false;
  const exprEl = h("div", { class: "calc-expr", "aria-live": "polite" });
  const outEl = h("div", { class: "calc-out" }, "0");
  const modeBtn = h("button", { class: "calc-mode", type: "button" });
  const shiftBtn = h("button", { class: "calc-mode", type: "button", "aria-pressed": "false" }, "2nd");
  const hist = h("ol", { class: "calc-hist" });
  const explain = h("button", { class: "btn soft small", type: "button", onclick: () => {
    const q = (readHist()[0]?.e) || expr;
    if (!q) return toast("Type a sum first.");
    go(`/solve?q=${encodeURIComponent(`Explain step by step how to work out: ${q}`)}`);
  } }, icon("wand"), `Explain the steps with ${state.config.assistantName}`);

  const live = () => {
    if (!expr) return "";
    try { return show(evaluate(expr, { ans, deg })); } catch { return ""; }
  };
  const draw = () => {
    exprEl.textContent = pretty(expr) || " ";
    if (!justDone) outEl.textContent = live() || (expr ? "…" : "0");
    outEl.classList.toggle("done", justDone);
    modeBtn.textContent = deg ? "DEG" : "RAD";
    shiftBtn.classList.toggle("on", shift); shiftBtn.setAttribute("aria-pressed", String(shift));
    for (const k of pad.querySelectorAll("[data-alt]")) k.textContent = shift ? k.dataset.alt : k.dataset.label;
    hist.replaceChildren(...readHist().map((x) => h("li", null, h("button", { type: "button", onclick: () => { expr = x.e; justDone = false; draw(); } }, h("span", null, pretty(x.e)), h("b", null, `= ${x.r}`)))));
  };
  const put = (s) => {
    if (justDone) { expr = /^[+\-×÷^!%)]/.test(s) ? "Ans" : ""; justDone = false; }
    expr += s; draw();
  };
  const equals = () => {
    if (!expr) return;
    try {
      const v = evaluate(expr, { ans, deg });
      ans = v;
      const r = show(v);
      writeHist([{ e: expr, r }, ...readHist().filter((x) => x.e !== expr)]);
      outEl.textContent = r; justDone = true; draw();
    } catch (e) { outEl.textContent = e.message; outEl.classList.add("err"); setTimeout(() => outEl.classList.remove("err"), 1600); }
  };
  // [label, what it types, shifted label, shifted types, class]
  const KEYS = [
    ["sin", "sin(", "sin⁻¹", "asin(", "fn"], ["cos", "cos(", "cos⁻¹", "acos(", "fn"], ["tan", "tan(", "tan⁻¹", "atan(", "fn"], ["ln", "ln(", "eˣ", "exp(", "fn"], ["log", "log(", "10ˣ", "10^(", "fn"],
    ["x²", "^2", "x³", "^3", "fn"], ["xʸ", "^", "ʸ√x", "^(1÷", "fn"], ["√", "√(", "∛", "cbrt(", "fn"], ["(", "(", null, null, "fn"], [")", ")", null, null, "fn"],
    ["7", "7"], ["8", "8"], ["9", "9"], ["DEL", "del", null, null, "ctl"], ["AC", "ac", null, null, "ctl"],
    ["4", "4"], ["5", "5"], ["6", "6"], ["×", "×", null, null, "op"], ["÷", "÷", null, null, "op"],
    ["1", "1"], ["2", "2"], ["3", "3"], ["+", "+", null, null, "op"], ["−", "−", null, null, "op"],
    ["0", "0"], [".", "."], ["π", "π", "e", "e"], ["Ans", "Ans", "%", "%"], ["=", "eq", null, null, "eq"],
  ];
  const pad = h("div", { class: "calc-pad" }, KEYS.map(([label, val, alt, altVal, cls = "num"]) => {
    const b = h("button", { type: "button", class: `calc-key ${cls}`, "aria-label": label, ...(alt ? { "data-alt": alt, "data-label": label } : {}) }, label);
    b.addEventListener("click", () => {
      const v = shift && altVal ? altVal : val;
      if (shift && altVal) { shift = false; }
      if (v === "eq") return equals();
      if (v === "ac") { expr = ""; justDone = false; return draw(); }
      if (v === "del") { justDone = false; expr = expr.replace(/(sin|cos|tan|asin|acos|atan|ln|log|exp|cbrt|Ans)\($|Ans$|.$/u, ""); return draw(); }
      put(v);
    });
    return b;
  }));
  modeBtn.addEventListener("click", () => { deg = !deg; try { localStorage.setItem("lwm-calc-deg", deg ? "1" : "0"); } catch { /* blocked */ } draw(); });
  shiftBtn.addEventListener("click", () => { shift = !shift; draw(); });
  const onKey = (e) => {
    if (e.target.closest?.("input, textarea")) return;
    const k = e.key;
    if (/^[0-9.()+^!%]$/.test(k)) put(k);
    else if (k === "*") put("×"); else if (k === "/") { e.preventDefault(); put("÷"); } else if (k === "-") put("−");
    else if (k === "Enter" || k === "=") { e.preventDefault(); equals(); }
    else if (k === "Backspace") { justDone = false; expr = expr.slice(0, -1); draw(); }
    else if (k === "Escape") { expr = ""; justDone = false; draw(); }
    else return;
  };
  document.addEventListener("keydown", onKey);
  onCleanup?.(() => document.removeEventListener("keydown", onKey));
  main.replaceChildren(
    h("div", { class: "page-head" }, h("h1", null, "Calculator"), h("p", { class: "muted" }, "A scientific calculator for maths, physics, chemistry and accounting. It works with no connection.")),
    h("section", { class: "calc" },
      h("div", { class: "calc-screen" }, h("div", { class: "calc-bar" }, shiftBtn, modeBtn), exprEl, outEl),
      pad),
    h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap", margin: "12px 0" } }, explain,
      h("button", { class: "btn ghost small", type: "button", onclick: () => { writeHist([]); draw(); } }, icon("trash"), "Clear history")),
    h("h3", { class: "section-title" }, "History"), hist);
  draw();
}

export async function savedQuestionsPage({ main, setTitle }) {
  setTitle("Saved questions", "/");
  main.className = "main narrow";
  let q = "", from = "";
  const list = h("div", { class: "stack" });
  const search = h("input", { class: "input", type: "search", placeholder: "Search" });
  const chips = h("div", { class: "chips" });
  const draw = () => {
    const all = savedQuestions().reverse();
    const sources = [...new Set(all.map((x) => x.from).filter(Boolean))];
    chips.replaceChildren(...["", ...sources].map((s) => h("button", { type: "button", class: "chip" + (s === from ? " on" : ""), onclick: () => { from = s; draw(); } }, s || `All (${all.length})`)));
    const shown = all.filter((x) => (!from || x.from === from) && (!q || `${x.q} ${x.answer} ${x.why || ""}`.toLowerCase().includes(q)));
    if (!all.length) return list.replaceChildren(h("div", { class: "empty" }, scene("empty"), h("h3", null, "No saved questions yet"),
      h("p", { class: "muted" }, "After a quiz, a mock exam or a Deen Academy exam, tap “Save question” on any question you want to go over again. They are kept on this phone.")));
    list.replaceChildren(...shown.map((x) => {
      const ans = h("div", { class: "sq-ans", hidden: true },
        x.mine && x.mine !== x.answer ? h("p", { class: "small muted" }, "Your answer then: ", x.mine) : null,
        h("p", null, h("b", null, "Answer: "), x.answer), x.why ? h("p", { class: "small" }, x.why) : null);
      const reveal = h("button", { class: "btn soft small", type: "button", onclick: () => { ans.hidden = !ans.hidden; reveal.lastChild.textContent = ans.hidden ? "Show the answer" : "Hide the answer"; } }, icon("eye"), h("span", null, "Show the answer"));
      return h("article", { class: "card sq-item" },
        h("div", { class: "row between tiny muted" }, x.href ? h("a", { href: x.href, "data-link": "" }, x.from) : h("span", null, x.from || ""), h("span", null, new Date(x.at).toLocaleDateString(undefined, { day: "numeric", month: "short" }))),
        h("p", { class: "sq-q" }, x.q), x.options?.length ? h("ol", { class: "sq-opts", type: "A" }, x.options.map((o) => h("li", null, o))) : null,
        ans,
        h("div", { class: "row", style: { gap: "8px" } }, reveal,
          h("button", { class: "btn ghost small", type: "button", onclick: () => { removeSaved(x.id); toast("Removed"); draw(); } }, icon("trash"), "Remove")));
    }));
  };
  search.addEventListener("input", () => { q = search.value.trim().toLowerCase(); draw(); });
  const doc = () => ({ title: "My saved questions", kind: "Revision", blocks: savedQuestions().flatMap((x, i) => [
    { t: "p", runs: [{ text: `${i + 1}. ${x.q}`, b: true }] },
    ...(x.options || []).map((o, j) => ({ t: "li", runs: [{ text: o }], ordered: true, n: j + 1, depth: 0 })),
    { t: "p", runs: [{ text: "Answer: ", b: true }, { text: x.answer }], indent: 1 },
    ...(x.why ? [{ t: "p", runs: [{ text: x.why }], indent: 1 }] : []),
  ]) });
  main.replaceChildren(
    h("div", { class: "page-head" }, h("h1", null, "Saved questions"), h("p", { class: "muted" }, "Questions you kept to go over again, with their answers. Try each one before you open the answer.")),
    h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap", marginBottom: "10px" } }, h("div", { class: "grow" }, search),
      h("button", { class: "btn soft small", type: "button", onclick: () => openExport(doc) }, icon("download"), "Save as PDF / Word")),
    chips, list);
  draw();
}
