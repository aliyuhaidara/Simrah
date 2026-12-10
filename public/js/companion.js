// Simrah: the floating assistant + study companion, available on every screen.
import { api } from "./api.js";
import { go, state } from "./main.js";
import { h, icon, companionFace, mdEl, toast, speak, stopSpeaking } from "./ui.js";
import { listen, Recognition } from "./listen.js";
import { answerTools, chatBlocks, exportButton } from "./export.js";

let root = null;
let panel = null;
let chat = null;
let loaded = false;
let loading = null;
let open = false;
let busy = false;
let history = []; // the conversation as it stands, for "Save chat" (v1.14)
// v1.32 Talk to Simrah: ask by voice, and hear the answer. Read-aloud is remembered on this phone.
let readAloud = false;
try { readAloud = localStorage.getItem("simrah-read-aloud") === "1"; } catch { /* private window */ }
const talkOn = () => state.config?.features?.talk !== false;
// v1.56 Talk in Hausa: the mic hears Hausa (written down on the server), and Simrah answers and speaks in Hausa.
let talkLang = "";
try { talkLang = localStorage.getItem("simrah-talk-lang") === "ha" ? "ha" : ""; } catch { /* private window */ }
const canRecord = () => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
/** Markdown as plain speech: no stars, hashes, links or code marks. */
const spoken = (md) => String(md || "").replace(/```[\s\S]*?```/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
  .replace(/[*_`#>|]+/g, "").replace(/^\s*[-•]\s+/gm, "").replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim();

const name = () => state.config?.assistantName || "Simrah";
const packFromUrl = () => /^\/pack\/([^/]+)/.exec(location.pathname)?.[1] || null;

const shortTitle = (q) => { const t = String(q || "").replace(/\s+/g, " ").trim(); return t.length > 80 ? t.slice(0, 78).trimEnd() + "…" : t; };
/** v1.14 Copy, or save as PDF or Word, under each of Simrah's answers (with the question it answers). */
const toolsFor = (m, question) => answerTools(() => ({
  title: question ? shortTitle(question) : `${name()}'s answer`,
  kind: `Ask ${name()}`,
  blocks: chatBlocks([...(question ? [{ role: "user", content: question }] : []), { role: "assistant", content: m.content }]),
}));

function bubble(m, question = null, tools = true) {
  if (m.role === "user") return h("div", { class: "mm-msg user" }, m.content);
  const cites = (m.citations || []).filter((c) => !c.action);
  const actions = [...(m.actions || []), ...(m.citations || []).filter((c) => c.action)];
  return h("div", { class: "mm-row" }, companionFace(28),
    h("div", { class: "mm-msg bot" }, mdEl(m.content),
      actions.length ? h("div", { class: "mm-actions" }, actions.map((a) => h("a", { class: "btn small soft", href: a.href, "data-link": "", onclick: () => toggle(false) }, a.label, icon("next")))) : null,
      cites.length ? h("div", { class: "cites" }, cites.map((c) => h("a", { href: `/topic/${c.topicId}`, "data-link": "", onclick: () => toggle(false) }, (c.n ? `[${c.n}] ` : "") + c.title))) : null,
      m.upgrade ? h("a", { class: "btn small soft", href: "/plans", "data-link": "", onclick: () => toggle(false), style: { marginTop: "8px" } }, icon("star"), "See plans") : null,
      tools && !m.upgrade && m.content ? toolsFor(m, question) : null));
}

function typing() {
  return h("div", { class: "mm-row typing" }, companionFace(28), h("div", { class: "mm-msg bot" }, h("span", { class: "dots3" }, h("i"), h("i"), h("i"))));
}

async function load() {
  const data = await api.get("/api/assistant");
  const first = (state.user?.name || "").split(" ")[0];
  panel.querySelector(".mm-head small").textContent = data.companion ? "Your companion · here for you, 24/7" : "Your study companion · here 24/7";
  const hello = state.user && data.companion ? `Hi ${first}! I'm ${data.name}, and I'm here for you. Tell me about your day, how you're feeling, or anything on your mind. 💛` // v1.58 companion only
    : state.user && state.config.greeting
    ? state.config.greeting.replaceAll("{name}", first)
    : state.user
    ? `Hi ${first}! I'm ${data.name}, your study companion. Ask me about **your course material**, **how the app works**, or say *quiz me*. ${data.ai ? "" : "I'll show you the parts of your notes that answer your question."}`
    : `Hi! I'm ${data.name}. I help students and professionals understand what they study — not just memorise it. Ask me how it works!`;
  history = data.messages.map((m) => ({ role: m.role, content: m.content }));
  chat.replaceChildren(bubble({ role: "assistant", content: hello }, null, false), ...data.messages.map((m, i) => bubble(m, data.messages[i - 1]?.role === "user" ? data.messages[i - 1].content : null)));
  const chips = h("div", { class: "mm-chips" }, data.quick.map((q) => h("button", { type: "button", class: "chip", onclick: () => ask(q) }, q)));
  panel.querySelector(".mm-quick").replaceChildren(chips);
  loaded = true;
  scroll();
}
const ensureLoaded = () => (loading ??= load().catch((e) => { loading = null; toast(e.message); }));

const scroll = () => requestAnimationFrame(() => (chat.scrollTop = chat.scrollHeight));

async function ask(text, { byVoice = false } = {}) {
  const message = String(text || "").trim();
  if (!message || busy) return;
  busy = true;
  await ensureLoaded();
  chat.append(bubble({ role: "user", content: message }));
  const t = typing();
  chat.append(t);
  scroll();
  try {
    const r = await api.post("/api/assistant", { message, packId: packFromUrl(), ...(talkLang ? { lang: talkLang } : {}) });
    t.replaceWith(bubble({ role: "assistant", ...r }, message));
    history.push({ role: "user", content: message }, { role: "assistant", content: r.content });
    if (talkOn() && (readAloud || byVoice) && r.content) speak(spoken(r.content), null, talkLang ? { lang: talkLang } : {});
  } catch (e) {
    t.replaceWith(bubble({ role: "assistant", content: e.message || "Sorry — something went wrong. Please try again.", upgrade: e.status === 402 }, null, false));
  } finally {
    busy = false;
    scroll();
  }
}

export function toggle(force) {
  open = force ?? !open;
  if (!open) stopSpeaking();
  root?.classList.toggle("open", open);
  if (open) {
    ensureLoaded();
    setTimeout(() => panel.querySelector("input")?.focus(), 150);
  }
}

export function mountCompanion() {
  if (root) return root;
  chat = h("div", { class: "mm-chat", role: "log", "aria-live": "polite" });
  const placeholder = () => (talkLang === "ha" ? `Rubuta wa ${name()}…` : `Message ${name()}…`);
  const input = h("input", { class: "input", placeholder: placeholder(), maxlength: 1000, "aria-label": `Message ${name()}` });
  // v1.32 the microphone: tap, speak, tap again (or pause) and it sends; the answer is read aloud.
  let session = null;
  const mic = talkOn() && (Recognition || canRecord()) ? h("button", { class: "icon-btn mm-mic", type: "button", title: `Talk to ${name()}`, "aria-label": `Talk to ${name()}`, "aria-pressed": "false" }, icon("mic")) : null;
  const micDone = () => {
    session = null;
    mic.classList.remove("on"); mic.setAttribute("aria-pressed", "false");
    input.placeholder = placeholder();
    const v = input.value.trim();
    if (v) { input.value = ""; ask(v, { byVoice: true }); }
  };
  mic?.addEventListener("click", async () => {
    if (session) return session.stop();
    stopSpeaking();
    input.value = "";
    input.placeholder = talkLang === "ha" ? "Ina saurare… danna makirufo idan ka gama" : "Listening… tap the mic when you're done";
    mic.classList.add("on"); mic.setAttribute("aria-pressed", "true");
    session = await listen({ lang: talkLang, alive: () => open && input.isConnected, onText: (fin, interim) => { if (fin || !interim || talkLang !== "ha") input.value = [fin, interim].filter(Boolean).join(" ").slice(0, 1000); else input.placeholder = interim; }, onStop: micDone });
    if (!session) { mic.classList.remove("on"); mic.setAttribute("aria-pressed", "false"); input.placeholder = placeholder(); }
  });
  const langBtn = talkOn() ? h("button", { class: "mm-lang" + (talkLang ? " on" : ""), type: "button", title: "Talk in English or Hausa", "aria-label": talkLang === "ha" ? "Talking in Hausa. Switch to English" : "Talking in English. Switch to Hausa" }, talkLang === "ha" ? "HA" : "EN") : null;
  langBtn?.addEventListener("click", () => {
    if (session) session.stop();
    talkLang = talkLang === "ha" ? "" : "ha";
    try { localStorage.setItem("simrah-talk-lang", talkLang); } catch { /* private window */ }
    langBtn.textContent = talkLang === "ha" ? "HA" : "EN";
    langBtn.classList.toggle("on", !!talkLang);
    langBtn.setAttribute("aria-label", talkLang === "ha" ? "Talking in Hausa. Switch to English" : "Talking in English. Switch to Hausa");
    input.placeholder = placeholder();
    toast(talkLang === "ha" ? `Za ku yi magana da Hausa. ${name()} za ta ba ku amsa da Hausa.` : `Back to English. ${name()} answers in English.`);
  });
  const form = h("form", { class: "mm-form" }, langBtn, input, mic, h("button", { class: "btn", type: "submit", "aria-label": "Send" }, icon("next")));
  const aloud = talkOn() ? h("button", { class: "icon-btn mm-aloud" + (readAloud ? " on" : ""), type: "button", title: "Read answers aloud", "aria-label": "Read answers aloud", "aria-pressed": String(readAloud) }, icon("speaker")) : null;
  aloud?.addEventListener("click", () => {
    readAloud = !readAloud;
    aloud.classList.toggle("on", readAloud); aloud.setAttribute("aria-pressed", String(readAloud));
    try { localStorage.setItem("simrah-read-aloud", readAloud ? "1" : "0"); } catch { /* private window */ }
    if (!readAloud) stopSpeaking();
    toast(readAloud ? `${name()} will read her answers aloud.` : "Read-aloud is off.");
  });
  form.addEventListener("submit", (e) => { e.preventDefault(); const v = input.value; input.value = ""; ask(v); });
  const clear = h("button", { class: "icon-btn", type: "button", title: "Clear chat", "aria-label": "Clear chat" }, icon("trash"));
  clear.addEventListener("click", async () => {
    if (state.user) await api.del("/api/assistant").catch(() => {});
    loaded = false;
    loading = null;
    ensureLoaded();
  });
  panel = h("section", { class: "mm-panel", role: "dialog", "aria-label": `Chat with ${name()}` },
    h("header", { class: "mm-head" },
      h("span", { class: "mm-av" }, companionFace(42), h("i", { class: "online" })),
      h("div", { class: "grow" }, h("b", null, name()), h("small", null, "Your study companion · here 24/7")),
      state.user ? exportButton(() => ({ title: `My chat with ${name()}`, kind: `Ask ${name()}`, blocks: chatBlocks(history) }), { label: "", cls: "icon-btn mm-save" }) : null,
      aloud,
      state.user ? clear : null,
      h("button", { class: "icon-btn", type: "button", "aria-label": "Close", onclick: () => toggle(false) }, icon("close"))),
    chat,
    h("div", { class: "mm-quick" }),
    form,
    h("p", { class: "mm-note" }, `${name()} is an AI companion and can make mistakes. Check important details.`));
  const fab = h("button", { class: "mm-fab", type: "button", "aria-label": `Ask ${name()}` }, companionFace(58), h("span", { class: "mm-fab-label" }, `Ask ${name()}`));
  fab.addEventListener("click", () => (chatFirst() ? go("/chat") : toggle()));
  root = h("div", { class: "companion" }, panel, fab);
  document.addEventListener("keydown", (e) => e.key === "Escape" && open && toggle(false));
  return root;
}

/** Called on every navigation: show on normal screens, hide in focused lesson/quiz mode. */
export function placeCompanion(show, withNav = false) {
  const el = mountCompanion();
  el.classList.toggle("with-nav", withNav);
  if (show && chatFirst()) show = false; // v2.36 Chat lives in the bottom bar; no floating bubble over the page
  if (show) {
    if (!el.isConnected) document.body.append(el);
    el.hidden = false;
  } else el.hidden = true;
}

/** Re-create after sign-in/out so the greeting and history match the person. */
export function resetCompanion() {
  root?.remove();
  root = panel = chat = null;
  loaded = open = false;
  loading = null;
}

export const askCompanion = (text) => { if (chatFirst()) return go(`/chat?q=${encodeURIComponent(text || "")}`); toggle(true); ask(text); };
/** v2.36 signed-in people use Simrah Chat (the full chat) instead of this small panel; visitors keep the panel. */
const chatFirst = () => !!state.user && state.config?.features?.chat !== false;
