// v2.36 Start: the whole first-time setup is one screen — who you are (so the right tools show) and how you'd like to
// use Simrah (Chat or the classic app). Everything else Simrah learns by talking with you, and remembers.
import { api } from "../api.js";
import { go, state, refreshUser } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { portrait } from "../portrait.js";
import { setUiMode } from "./chat.js";

const WHO = [
  ["secondary", "school", "Secondary school", "JSS, SS or IJMB: WAEC, NECO, JAMB, IJMB"],
  ["university", "cap", "University or college", "Polytechnic, college of education too"],
  ["professional", "briefcase", "Working", "Writing, documents, career"],
  ["self-employed", "store", "Business owner", "Sales, stock, money, brand"],
  ["researcher", "book", "Researcher", "Thesis, papers, analysis"],
  ["explore", "sparkle", "Just exploring", "Chat, tools and more"],
];
const SCHOOL = { jss: { exams: ["BECE"] }, ss: { exams: ["WAEC", "NECO", "JAMB"] }, ijmb: { schoolClass: "IJMB A-Level (after SS 3)", exams: ["IJMB"] } };
export async function start({ main, setTitle }) {
  setTitle("Welcome");
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.85.0" }));
  main.className = "main";
  let who = "", ui = "chat", level = "";
  // v2.71 a secondary-school learner says where they are, IJMB (A-Level after SS 3) included
  const LEVELS = [["jss", "JSS", "BECE"], ["ss", "SS", "WAEC, NECO, JAMB"], ["ijmb", "IJMB", "A-Level after SS 3"]];
  const levelBox = h("div", { class: "st0-ui st0-level", role: "radiogroup", "aria-label": "Your level", hidden: true });
  const first = String(state.user?.name || "").split(" ")[0];
  const whoBox = h("div", { class: "st0-who", role: "radiogroup", "aria-label": "Which describes you" }), uiBox = h("div", { class: "st0-ui", role: "radiogroup", "aria-label": "How you'd like to use Simrah" });
  const go2 = h("button", { class: "btn big", type: "button", disabled: true }, "Start", icon("next"));
  const draw = () => {
    whoBox.replaceChildren(...WHO.map(([v, ic, t, d]) => h("button", { type: "button", role: "radio", "aria-checked": String(who === v), class: who === v ? "on" : "", onclick: () => { who = v; draw(); } }, icon(ic), h("b", null, t), h("small", null, d))));
    uiBox.replaceChildren(...[["chat", "chat", "Chat first", "Ask Simrah; she opens the tools"], ["app", "apps", "Classic app", "Menus and screens"]].map(([v, ic, t, d]) => h("button", { type: "button", role: "radio", "aria-checked": String(ui === v), class: ui === v ? "on" : "", onclick: () => { ui = v; draw(); } }, icon(ic), h("b", null, t), h("small", null, d))));
    levelBox.hidden = who !== "secondary";
    levelBox.replaceChildren(...LEVELS.map(([v, t, d]) => h("button", { type: "button", role: "radio", "aria-checked": String(level === v), class: level === v ? "on" : "", onclick: () => { level = v; draw(); } }, icon(v === "ijmb" ? "cap" : "school"), h("b", null, t), h("small", null, d))));
    go2.disabled = !who || (who === "secondary" && !level);
  };
  go2.addEventListener("click", async () => {
    go2.disabled = true;
    try {
      const role = who === "explore" ? "professional" : who;
      await api.patch("/api/me", { profile: { role, onboarded: true, ...(who === "explore" ? { goal: "explore" } : {}), ...(who === "secondary" && level ? SCHOOL[level] : {}) } });
      setUiMode(who === "self-employed" || who === "researcher" ? (ui === "chat" ? "chat" : "app") : ui);
      await refreshUser();
      go(who === "researcher" ? "/research/setup" : who === "self-employed" ? "/business" : ui === "chat" ? "/chat" : "/", { replace: true });
    } catch (e) { toast(e.message); go2.disabled = false; }
  });
  draw();
  main.replaceChildren(h("div", { class: "st0" }, portrait({ size: 110 }), h("h1", null, `Welcome${first ? `, ${first}` : ""}!`), h("p", null, "Two quick choices and you're in. Simrah will learn the rest as you chat."),
    h("h3", null, "Which describes you?"), whoBox, levelBox, h("h3", null, "How would you like to use Simrah?"), uiBox, h("small", { class: "muted" }, "You can change this any time in Profile or the chat settings."), go2));
}
