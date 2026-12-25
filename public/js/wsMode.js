// v2.43–2.44 Every environment (Simrah, Research, Business) has two faces: the chat (talk to Simrah; she opens the
// tools) and the interactive app (hubs, tiles and pages). On phones the chat is the default everywhere; computers
// start in the interactive app. One choice per environment is kept on this phone.
//   modeSwitch(env)   the Chat | Interactive switch (top of the chat on phones)
//   quickSwitch(env)  one round button in the header of every interactive screen on phones: "back to chat"
import { h, icon } from "./ui.js";
import { state } from "./main.js";

/** "main" (Simrah), "research" or "business". */
export const envKey = (env) => (env === "research" || env === "business" ? env : "main");
// The main environment keeps the key Simrah Chat has always used for "Chat first / Classic app".
const key = (env) => (envKey(env) === "main" ? `simrah.ui.${state.user?.id || "guest"}` : `simrah.wsui.${env}`);
export const isPhone = () => { try { return matchMedia("(max-width: 899px)").matches; } catch { return false; } };
const CHAT = { main: "/chat", research: "/research/chat", business: "/business/chat" };
// v3.0 "/?home=1" opened the dashboard that Home (/home) replaced; the four squares now open the current Home.
const HOME = { main: "/home", research: "/research?home=1", business: "/business?home=1" };
export const chatPath = (env) => CHAT[envKey(env)];
export const homePath = (env) => HOME[envKey(env)];

/** "chat" or "interactive". Phones default to chat in every environment; computers to the interactive app. */
export function wsMode(env) {
  let v = null; try { v = localStorage.getItem(key(env)); } catch { /* private mode */ }
  if (v === "app") v = "interactive";
  return v === "chat" || v === "interactive" ? v : "chat"; // v2.46 chat is the default on every screen, in every environment
}
export function setWsMode(env, m) {
  if (envKey(env) === "main") { import("./views/chat.js").then((c) => c.setUiMode(m === "chat" ? "chat" : "app")).catch(() => {}); return; }
  try { localStorage.setItem(key(env), m); } catch { /* private mode */ }
}
const goTo = (href, go) => (go ? go(href) : location.assign(href));

/** The Chat | Interactive switch. */
export function modeSwitch(env, { go } = {}) {
  const now = wsMode(env);
  const opt = (m, label, ic, href) => h("button", { type: "button", role: "radio", "aria-checked": String(now === m), class: "ws-opt" + (now === m ? " on" : ""),
    onclick: () => { setWsMode(env, m); if (now !== m) goTo(href, go); } }, icon(ic), h("span", null, label));
  return h("div", { class: "ws-switch", role: "radiogroup", "aria-label": "How Simrah looks" },
    opt("chat", "Chat", "chat", chatPath(env)), opt("interactive", "Interactive", "grid", homePath(env)));
}

/**
 * v2.44 The quick switch in the header of interactive screens on phones: one tap makes the chat this environment's
 * home and opens it. (In the chat, the Chat | Interactive switch goes the other way.) Null on computers.
 */
export function quickSwitch(env, { go, cls = "" } = {}) {
  if (!isPhone() || state.config?.features?.chat === false) return null;
  return h("button", { type: "button", class: `ws-quick ${cls}`.trim(), "aria-label": "Switch to chat", title: "Switch to chat",
    onclick: () => { setWsMode(env, "chat"); goTo(chatPath(env), go); } }, icon("chat"), h("span", null, "Chat"));
}

/**
 * v2.45 the Chat | Interactive switch, tucked into one small icon in the chat header (phones). It opens this
 * environment's interactive home and remembers the choice. Null on computers.
 */
export function chatToApp(env, { go, cls = "" } = {}) {
  if (!isPhone()) return null;
  return h("button", { type: "button", class: `icon-btn ws-toapp ${cls}`.trim(), "aria-label": "Switch to the interactive app", title: "Interactive app",
    onclick: () => { setWsMode(env, "interactive"); goTo(homePath(env), go); } }, icon("grid"));
}
