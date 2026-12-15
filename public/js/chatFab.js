// v2.58 Simrah's portrait, animated and see-through, floats outside Simrah Chat (phones): one tap goes back to the chat from
// any screen. It breathes and drifts gently, glows when you touch it, and goes away inside the chat.
import { h } from "./ui.js";
import { go, state } from "./main.js";
import { chatPath, isPhone, setWsMode } from "./wsMode.js";
import { currentEnv } from "./featureHub.js";
import { portrait } from "./portrait.js";

let el = null;
const inChat = () => /^\/(?:research\/|business\/)?chat(?:\/|$)/.test(location.pathname) || document.body.classList.contains("ch-on");
export function placeChatFab() {
  // v2.81 not inside a Messages conversation either: its send button sits where the portrait floats
  const on = !!state.user && state.config?.features?.chat !== false && isPhone() && !inChat() && !/^\/messages\/./.test(location.pathname);
  if (!on) { el?.remove(); el = null; return; }
  if (!el) {
    el = h("button", { class: "chat-fab", type: "button", "aria-label": "Back to Simrah AI Chat", title: "Chat with Simrah" }, h("span", { class: "cf-glow", "aria-hidden": "true" }), portrait({ size: 58, cls: "cf-face" }));
    el.addEventListener("click", () => { const env = currentEnv() || "main"; setWsMode(env, "chat"); go(chatPath(env)); });
  }
  if (!el.isConnected) document.body.append(el);
}
