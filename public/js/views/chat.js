// v2.36 Simrah Chat: one chat for everything, with Simrah's tools built in. v2.41: answers stream in as she writes,
// she carries on the conversation you left (leaving the page no longer starts a new chat), she remembers the thread of
// long chats, and she uses her tools herself (slides, Word, Excel, from a topic or from what she just wrote) instead of
// sending you to them.
//
// How a message is handled, cheapest first:
//   1. the phone's own router (calculations, dates, conversions, opening tools, file jobs: no AI, works offline);
//   2. "build the slides", "put that in Word": the file is made from her previous answer on the phone (no AI);
//   3. a job the phone didn't recognise ("turn my notes into a quiz sheet"): a tiny interpreter call (~300 tokens, fast
//      model) decides tool or AI; its decision is remembered on the phone, so the same request never pays twice;
//   4. everything else: Simrah's AI, streamed, able to hand back a deck, document or sheet that the phone builds.
import { THINK_WORDS } from "../simrahBusy.js";
import { api } from "../api.js";
import { lowData } from "../datameter.js";
import { takeVisuals, placeVisuals, visualsAsText } from "../chat/visuals.js";
import { go, state, learnerType } from "../main.js";
import { h, icon, toast, sheet, confirmDialog, layerOpened, mdEl, speak, stopSpeaking, companionFace, productOf, keptScene } from "../ui.js";
import { route, wantsWeb } from "../chat/intents.js";
import { emergencyAdvice, emergencyReasons } from "./healthSafety.js";
import { draftDoc, moreMath, notesToSlides, rewrite, smallTalk, whereFiles } from "../chat/local.js";
import { fillDocument, ownDocument, saveDocument } from "../docs/drafted.js"; // v3.4
import { aiContext, buildFromPrevious, titleFromAnswer, wantsDetail, looksLikeTask, makeRequest, rowsToSheet, slidesFromMarkdown, tableFromMarkdown } from "../chat/build.js";
import { envOf } from "../simrahFeatures.js";
import { portrait } from "../portrait.js";
import { OFFLINE_SKILLS, loadPack, offlineAnswer, refreshPack } from "../chat/offline.js";
import { startSimcode, stopSimcodeNow } from "../code/background.js";
import * as Dev from "../code/devChat.js";
import { workStrip, VIA } from "../work/cards.js";
import { pocketAsk, pocketInstalled, pocketPossible } from "../pocket/engine.js";
import { localFact, needsFacts } from "../chat/facts.js";
import { aiOnTap, liteAi, phoneFirst, recall as recallAnswer, remember as rememberAnswer } from "../chat/saver.js"; // v2.65 fewer AI requests, less data
import { DATA_MODES, dataMode, dataPrefs, setDataPrefs } from "../dataMode.js";
import { convos } from "../chat/convos.js";
import * as Mind from "../mind/notes.js"; // v3.4 what Simrah knows and can work out herself
import * as P from "../chat/personas.js"; // v2.73 "Use a tool": Simrah becomes the tool the person picks
import * as N from "../next/chat.js"; // v2.64 Simrah Next (shown only when an administrator has made it live, or to administrators) // v2.64 checked facts on the phone; the small model never guesses them // v2.62 a small model on the phone
import { careText, inDanger, stayText } from "../care.js"; // v3.4
import { tongueOf } from "../mind/tongue.js";
import { jobSheet, jobsNote, phoneJobs, severalJobs } from "../chat/jobs.js"; // v3.6 one chat
import { compactProject, fetchProjectZip, isProjectZip, uploadProjectZip, wantsProjectDownload } from "../chat/projectChat.js"; // v3.15 projects in Chat

/** v2.43 Simrah's playful thinking words, one after another while an answer is on its way (chat only). */
let thinkAt = 0;
function thinkLine() {
  const el = h("span", { class: "ch-think" });
  const W = THINK_WORDS;
  const set = () => { el.textContent = W[Math.floor((Date.now() - thinkAt) / 1700) % W.length]; };
  if (!thinkAt || Date.now() - thinkAt > 120_000) thinkAt = Date.now();
  set();
  const t = setInterval(() => { if (!el.isConnected) return clearInterval(t); set(); }, 400);
  return el;
}

const V = "2.52.2";
const uid = () => state.user?.id || "guest";
const newId = () => `c_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const haptic = (ms = 8) => { try { navigator.vibrate?.(ms); } catch { /* not on this phone */ } };

/* ---------- conversations on the phone ---------- */
// v2.95 kept by chat/convos.js: on this phone, with an encrypted copy in the person's account
const C = Object.fromEntries(["list", "get", "put", "del", "clear", "sync", "keepOnline"].map((k) => [k, (...a) => convos(uid())[k](...a)]));
const prefsKey = () => `simrah.chat.prefs.${uid()}`;
const readPrefs = () => { try { return JSON.parse(localStorage.getItem(prefsKey())) || {}; } catch { return {}; } };
const writePrefs = (p) => { try { localStorage.setItem(prefsKey(), JSON.stringify(p)); } catch { /* private */ } };
/** v2.41 the conversation open in each chat (main, Business, Research), so coming back carries on instead of starting over. */
const openKey = (env) => `simrah.chat.open.${uid()}.${env || "main"}`;
const getOpen = (env) => { try { return localStorage.getItem(openKey(env)) || ""; } catch { return ""; } };
const setOpen = (env, id) => { try { if (id) localStorage.setItem(openKey(env), id); else localStorage.removeItem(openKey(env)); } catch { /* private */ } };
/** v2.41 the interpreter's decisions, kept on the phone: the same request is routed instantly next time. */
const routesKey = () => `simrah.chat.routes.${uid()}`;
const normQ = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
const learnedRoute = {
  get: (t) => { try { return JSON.parse(localStorage.getItem(routesKey()) || "{}")[normQ(t)] || null; } catch { return null; } },
  set: (t, v) => { try { const m = JSON.parse(localStorage.getItem(routesKey()) || "{}"); m[normQ(t)] = v; const k = Object.keys(m); if (k.length > 200) delete m[k[0]]; localStorage.setItem(routesKey(), JSON.stringify(m)); } catch { /* private */ } },
};
/** "chat" (Simrah Chat is home) or "app" (the interactive interface). */
// v2.44 phones start in the chat in every environment; computers keep the classic app for Business and Research.
export const uiMode = () => { const fallback = "chat"; /* v2.46 chat first for everyone, on phones and computers */ try { return localStorage.getItem(`simrah.ui.${uid()}`) || fallback; } catch { return fallback; } };
export function setUiMode(m, { sync = true } = {}) { try { localStorage.setItem(`simrah.ui.${uid()}`, m); } catch { /* private */ } if (sync) api.put("/api/chat/prefs", { ui: m }).catch(() => {}); }

const css = () => {
  if (!document.getElementById("chat-style")) document.head.append(h("link", { id: "chat-style", rel: "stylesheet", href: `/css/chat.css?v=${encodeURIComponent(state.config?.version || V)}` }));
  if (!document.getElementById("work-style")) document.head.append(h("link", { id: "work-style", rel: "stylesheet", href: "/css/work.css?v=3.9.2" })); // Work's own room in the chat (v4.0)
};
const ctxEnv = () => { const e = envOf(state.user?.profile); if (e) return { env: e }; const t = learnerType(); return ["secondary", "university", "tertiary", "both"].includes(t) ? { env: "student", level: t === "secondary" ? "secondary school student" : "university or college student" } : { env: "" }; };
const greeting = () => { const hr = new Date().getHours(); return hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening"; };
const SUGGEST = {
  "": [["scan", "Scan a document"], ["pencil", "Draft a formal letter for me"], ["layers", "Make 5 slides on saving money"], ["image", "Compress a photo to 100 KB"], ["globe", "Translate a message"], ["calc", "Make a monthly budget"]],
  student: [["bulb", "Explain this topic simply"], ["scan", "Scan my notes into a PDF"], ["bolt", "Quiz me on photosynthesis"], ["layers", "Make slides for my presentation on climate change"], ["calc", "What is 15% of 85,000?"], ["globe", "Translate this into Yoruba"]],
  business: [["coins", "Write a WhatsApp ad for my shop"], ["scan", "Scan a receipt"], ["calc", "Make a sales spreadsheet"], ["file", "Invoice for Musa: 3 bags of rice at 45000"], ["trend", "How can I get more customers?"], ["layers", "Make a 6-slide pitch deck for my business"]],
  research: [["search", "Find papers on malaria vaccines"], ["pencil", "Improve this abstract"], ["calc", "Sample size for 95% confidence"], ["scan", "Scan a questionnaire"], ["layers", "Make slides for my defence"], ["bulb", "Explain regression simply"]],
};

const FREE_LABEL = { knowledge: "from Simrah's study notes, no AI", "answer-bank": "solved before in Quick Solve, no AI", "translate-saved": "from Simrah Translate's saved translations", translate: "by Simrah Translate (saved for everyone)", recipe: "from Chef Simrah's kitchen, no AI", "recipe-new": "Chef Simrah wrote it once for everyone", "saved-answer": "a saved answer, no AI cost", encyclopedia: "from the encyclopedia (Wikipedia), no AI", "exchange-rate": "today's dollar rate, no AI", news: "from Simrah News, no AI", hadith: "from the hadith library, no AI" };

/* v3.6 which skills this account has (several jobs at once, data analysis), kept on the phone for when there is no connection */
const workKey = () => `simrah.chat.work.${uid()}`;
const workSaved = () => { try { const w = JSON.parse(localStorage.getItem(workKey()) || "null"); return w ? { work: !!w.work, analystInChat: !!w.chat } : {}; } catch { return {}; } };
const keepWork = (p) => { try { localStorage.setItem(workKey(), JSON.stringify({ work: !!p.work, chat: !!p.analystInChat })); } catch { /* private */ } };

/* ---------- the AI, streamed ---------- */
let queueBusy = false;
async function flushQueue() { // offline messages, sent when the connection is back
  if (queueBusy || navigator.onLine === false) return; queueBusy = true;
  try {
    for (const stored of await C.list()) {
      const c = current?.id === stored.id ? current : stored; // the open chat is updated in place, so the screen follows
      const waiting = c.messages.filter((x) => x.status === "pending");
      if (!waiting.length) continue; // v2.42 saving every chat here stamped them all with the same time
      for (const m of waiting) { if (navigator.onLine === false) break; await askAi(c, m); }
      await C.put(c); if (current?.id === c.id) redraw?.();
    }
  }
  finally { queueBusy = false; }
}
addEventListener("online", () => flushQueue());
// v2.42.1 some phones report "online" late or not at all (captive Wi-Fi, weak data): try again on a gentle backoff while
// anything is waiting, and whenever the app comes back to the front.
let retryT = 0, retryMs = 20e3;
function scheduleRetry() {
  if (retryT) return;
  retryT = setTimeout(async () => {
    retryT = 0; await flushQueue().catch(() => {});
    const left = (await C.list().catch(() => [])).some((c) => c.messages.some((x) => x.status === "pending"));
    if (left) { retryMs = Math.min(retryMs * 2, 300e3); scheduleRetry(); } else retryMs = 20e3;
  }, retryMs);
}
addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") flushQueue().catch(() => {}); });
// The open conversation and the answer being written live outside the screen: leave the chat while Simrah is writing
// and the answer carries on; come back and it is still there (and still arriving).
// v2.97 each conversation is on its own: `lives` holds every answer being written (more than one chat can be answering),
// `desks` the work still running in a chat (its queue too), and `screen` the chat on the screen now. Before, switching
// chats while Simrah was answering saved her answer into the wrong chat, or lost it.
let current = null, redraw = null, redrawMsg = null, screen = null, startFresh = false;
const lives = new Map(), desks = new Map(), deleted = new Set();
const draftKey = (env, id) => `simrah.chat.draft.${uid()}.${env || "main"}.${id || "new"}`;
const readDraft = (env, id) => { try { return localStorage.getItem(draftKey(env, id)) || ""; } catch { return ""; } };
const keepDraft = (env, id, t) => { try { if (t.trim()) localStorage.setItem(draftKey(env, id), t); else localStorage.removeItem(draftKey(env, id)); } catch { /* private */ } };
const paint = (m) => (redrawMsg ? redrawMsg(m) : redraw?.());

async function askAi(c, pending) {
  const i = c.messages.indexOf(pending), userMsg = c.messages[i - 1];
  const idem = userMsg?.reqId || (userMsg?.ts ? `${c.id}:${userMsg.ts}` : "");
  const pf = readPrefs(), quick = c.env === "research" && !!pf.quick; // v2.69 Research "Quick task": the cheaper everyday model
  const research = c.env === "research" && !quick;
  const projectId = !research && !quick ? String(c.codeProject?.id || "") : "";
  const codingAgent = pending.codingAgent === true && !research && !quick && !projectId, work = (pending.route === "work" || codingAgent || !!projectId) && !research && !quick; // several jobs, the Coding Agent or an uploaded project
  // v2.57 a new subject starts clean: "create slides on AI monetisation" must not inherit an earlier topic (a chat about
  // "Chef Simrah" leaked into the deck's title). Earlier turns and other chats are sent only when the person points back.
  const said = userMsg?.content || "", pointsBack = /\b(it|this|that|these|those|them|same|above|below|previous|earlier|before|again|continue|more|also|then|so|now|next|expand|detail|rewrite|shorter|longer|translate)\b|^(and|but|why|how|what about)\b/i.test(said);
  const newTopic = !research && !!userMsg && !pointsBack && !userMsg.files?.length && !!makeRequest(said);
  const { messages, summary } = aiContext(c.messages.slice(newTopic ? i - 1 : 0, i), { keep: research ? 12 : 8 }); // v2.41 fewer turns sent; older ones condensed
  const otherChats = /\b(earlier|before|previous|last time|yesterday|we (talked|discussed|spoke|did)|our (other |last |previous |earlier )?(chat|conversation)|other chat|remember when|continue (our|the|that))\b/i.test(said);
  const recent = !otherChats ? [] : (await C.list().catch(() => [])).filter((x) => x.id !== c.id && (x.env || "") === (c.env || "") && x.title && x.title !== "New chat").slice(0, 6).map((x) => x.title);
  const body = { messages, summary, recent, chatId: c.id, ...(idem ? { idempotencyKey: idem } : {}), attachments: userMsg?.aiAttach || [], web: wantsWeb(userMsg?.content || ""), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...(pending.forceAi ? { fresh: true } : {}), ...(c.env ? { env: c.env } : ctxEnv()), ...(pending.unrestricted ? { unrestricted: true } : {}), ...(codingAgent ? { codingAgent: true } : {}), ...(projectId ? { projectId } : {}), style: pf.style || "", ...(pf.lang ? { lang: pf.lang } : {}), ...(quick ? { quick: true } : {}), ...(c.persona ? { persona: c.persona } : {}), ...(liteAi() && !pending.unrestricted && !research ? { lite: true } : {}) };
  // v2.59 Work: the same messages and files, answered as tasks (tools and plugins first, the AI for what is left)
  if (work) Object.assign(body, { attachments: (userMsg?.aiAttach || []).filter((a) => a.text || a.image) /* v2.61 Work looks at pictures too */, messages: summary ? [{ role: "user", content: `(Earlier in this chat: ${summary})` }, { role: "assistant", content: "Noted." }, ...messages] : messages });
  // v2.41.2 Research: the research agent with every research tool, not the general chat (and none of its limits)
  if (research) Object.assign(body, { projectId: c.projectId || "", attachments: (userMsg?.aiAttach || []).filter((a) => a.text || a.image), /* v2.81 photos too: the server reads them */ messages: summary ? [{ role: "user", content: `(Earlier in this chat: ${summary})` }, { role: "assistant", content: "Noted." }, ...messages] : messages });
  try {
    const r = await streamAsk(body, pending, research ? "/api/chat/research/stream" : work ? "/api/chat/work/stream" : "/api/chat/stream");
    if (r.work) pending.work = { ...r.work, steps: pending.work?.steps }; // keep what she told while working
    if (r.research) { Object.assign(pending, { did: r.did || [], exports: r.exports || [], links: r.links || [] }); if (r.project?.id) { c.projectId = r.project.id; c.projectTitle = r.project.title; } }
    if (!research && r.project?.id && c.codeProject?.id === r.project.id) Object.assign(c.codeProject, { name: r.project.name || c.codeProject.name, version: r.project.version, fileCount: r.project.fileCount, bytes: r.project.bytes, updatedAt: r.project.updatedAt || c.codeProject.updatedAt });
    Object.assign(pending, { status: "done", ai: !r.free, content: r.reply, actions: r.actions || [], sources: r.sources || [], remembered: r.remembered || [], followups: r.followups || [], do: r.do || null, plugins: r.plugins || [], live: false, say: "", forceAi: false });
    // v2.41 answered free by the server (saved answer, encyclopedia, dollar rate, news, hadith): the AI is one tap away
    if (r.free) Object.assign(pending, { free: r.free, askAi: r.ai !== false, ...(r.free === "own" ? { mindId: r.mind || "", how: r.how || "" } : {}) });
    if (r.title && (!c.title || c.title === "New chat" || c.autoTitle)) { c.title = r.title; c.autoTitle = false; }
  } catch (e) {
    const offline = navigator.onLine === false || /network|failed to fetch|offline|load failed/i.test(e.message || "");
    if (e.stopped) {
      const w = pending.work;
      if (w?.tasks?.length) {
        const doneState = (t) => t.state || (t.status === "done" ? "completed" : t.status === "error" ? "failed" : "");
        const tasks = w.tasks.map((t) => ["completed", "failed", "cancelled"].includes(doneState(t)) ? t : { ...t, state: "cancelled", status: "error", cancelled: true, error: "Cancelled.", summary: "" });
        const cancelled = tasks.filter((t) => doneState(t) === "cancelled").length;
        const stats = w.stats || { tasks: tasks.length, tool: 0, plugin: 0, free: 0, ai: 0, aiCalls: 0, agentTools: 0, failed: 0, cancelled, retries: 0, saved: 0, files: 0, ms: Math.max(0, Date.now() - (pending.ts || Date.now())) };
        pending.work = { ...w, tasks, stats };
      }
      Object.assign(pending, { status: "done", ai: true, live: false, say: "", stopped: true, content: pending.content ? `${pending.content}\n\n*Stopped.*` : "*Stopped.*" });
    }
    // What had already arrived is kept, with a way to carry on, instead of being replaced by an error.
    else if (e.message === DROPPED && String(pending.content || "").trim().length > 60) Object.assign(pending, { status: "done", ai: true, live: false, say: "", stopped: true, cut: true, content: `${pending.content.trim()}\n\n*The connection dropped here.*` });
    else Object.assign(pending, offline ? { status: "pending", content: "", live: false, say: "" } : { status: "error", content: e.message || "Simrah couldn't answer. Try again.", live: false, say: "", upgrade: !!e.upgrade, pass: e.pass || "" });
    if (e.pass && pending.status === "error") dispatchEvent(new CustomEvent("simrah:pass", { detail: e.message }));
  }
  delete userMsg?.aiAttach; // pictures and file text aren't kept in the conversation
}
const DROPPED = "The connection dropped while Simrah was answering. Try again.";
/** Reads the streamed answer ({t:"d"} pieces, {t:"s"} status, {t:"end"} notes) into the message as it arrives. */
async function streamAsk(body, msg, url = "/api/chat/stream") {
  const ctrl = new AbortController();
  lives.set(msg, ctrl);
  // A connection can die without saying so. The server sends a sign of life every 15 seconds; after two silent minutes this stops waiting.
  let heard = Date.now(), quiet = false; const watch = setInterval(() => { if (Date.now() - heard > 120_000) { quiet = true; ctrl.abort(); } }, 5000);
  Object.assign(msg, { live: true, content: "", say: body.web ? "Searching the web…" : "Thinking…" }); paint(msg);
  const stopped = () => Object.assign(new Error("Stopped."), { stopped: true });
const stopSimcode = body.codingAgent && !body.projectId ? startSimcode() : null; // SIMCODE works out of sight, here in the chat
  const filesBefore = body.codingAgent && !body.projectId ? Dev.snapshot() : null; if (body.codingAgent && !body.projectId) msg.changes = null;
  try {
    let res;
    try { res = await fetch(url, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal }); }
    catch { if (quiet) throw new Error(DROPPED); if (ctrl.signal.aborted) throw stopped(); throw new Error("Failed to fetch"); }
    if ((res.status === 404 || res.status === 405) && url === "/api/chat/stream") return await api.post("/api/chat", body, { noOffline: true }); // an older server
    if (!res.ok) { const d = await res.json().catch(() => null); throw Object.assign(new Error(d?.error || `Simrah couldn't answer (${res.status}).`), { status: res.status, upgrade: !!d?.upgrade, pass: d?.pass }); }
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = "", end = null, frame = 0;
    for (;;) {
      let chunk;
      try { chunk = await reader.read(); } catch { if (quiet) throw new Error(DROPPED); if (ctrl.signal.aborted) throw stopped(); throw new Error(DROPPED); }
      if (chunk.done) break; heard = Date.now();
      buf += dec.decode(chunk.value, { stream: true });
      let k;
      while ((k = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, k); buf = buf.slice(k + 1);
        let ev; try { ev = JSON.parse(line); } catch { continue; }
        if (ev.t === "d") { msg.content += ev.v; msg.say = ""; }
        else if (ev.t === "s") msg.say = ev.v;
        else if (ev.t === "plan") { msg.work = { tasks: (ev.tasks || []).map((t) => ({ ...t, status: "waiting", state: t.state || "waiting", retries: t.retries || 0 })), steps: msg.work?.steps, stats: null, unrestricted: !!body.unrestricted }; msg.say = ev.tasks?.length > 1 ? `Working on ${ev.tasks.length} tasks…` : "Working on it…"; }
        else if (ev.t === "step" && ev.text) { const w = (msg.work ||= { tasks: [], stats: null }); (w.steps ||= []).push(String(ev.text)); if (w.steps.length > 30) w.steps.shift(); msg.say = ev.text; }
        else if (ev.t === "task" && ev.task) { const w = (msg.work ||= { tasks: [], stats: null }), i = w.tasks.findIndex((x) => x.id === ev.task.id); if (i >= 0) Object.assign(w.tasks[i], ev.task); else w.tasks.push(ev.task); }
        else if (ev.t === "end") end = ev;
        else if (ev.t === "err") { if (ev.error === "Stopped.") throw stopped(); throw Object.assign(new Error(ev.error || "Simrah couldn't answer."), { upgrade: !!ev.upgrade, pass: ev.pass }); }
      }
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; paint(msg); });
    }
    if (!end) throw new Error(DROPPED);
    return end;
  } finally { clearInterval(watch); lives.delete(msg); stopSimcode?.(); if (filesBefore) msg.changes = Dev.changesSince(filesBefore); }
}
/** The interpreter: tool or AI? (a tiny call; its answer is kept on the phone for next time) */
/** v2.81 "draw the diagram", "show me a picture of the heart", "image of a plant cell" */
export const wantsPicture = (t) => /\b(draw|sketch|illustrate|show me (?:a |an |the )?(?:picture|image|photo|diagram|drawing)|(?:a |an |the )?(?:picture|image|photo|diagram|drawing|illustration) (?:of|for|showing))\b/i.test(String(t || "")) && String(t).length < 200;
/** The subject of a picture request, or the conversation's subject when the request has none ("draw the diagram"). */
export function pictureTopic(text, before = "") {
  const strip = (s) => String(s || "").replace(/^(?:(?:hey|hi)\s+)?(?:simrah|simba)[,!\s]*/i, "").replace(/\b(?:please|can you|could you|for me|kindly|now|it|this|that|the|a|an|me|show|draw|sketch|illustrate|make|create|generate|give|labell?ed|simple|picture|image|photo|diagram|drawing|illustration|of|for|showing|with|label|labels|its|parts)\b/gi, " ").replace(/[^\p{L}\p{N}\s'-]/gu, " ").replace(/\s+/g, " ").trim();
  const own = strip(text);
  if (own.split(" ").filter((w) => w.length > 2).length >= 1) return own.slice(0, 80);
  return strip(String(before).replace(/^#+\s*/, "")).split(" ").slice(0, 8).join(" ").slice(0, 80);
}
async function interpret(text, { env, files, last }) {
  const known = learnedRoute.get(text); if (known) return known;
  try {
    const d = await Promise.race([api.post("/api/chat/route", { text, env, files, last: String(last || "").slice(0, 500) }, { noOffline: true }), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 6000))]);
    if (d && (d.confidence ?? 0) >= 0.6 && d.tool !== "build_previous") learnedRoute.set(text, d); // "build it" depends on what came before
    return d;
  } catch { return { tool: "ai", args: {} }; }
}

/* ---------- the screen ---------- */
export async function chat({ main, setTitle, params, onCleanup, envOverride = "" }) {
  css(); setTitle(envOverride === "research" ? "Simrah Research" : envOverride === "business" ? "Simrah Business" : "Simrah");
  let split = false, ready = false; // desktop split: chat + code preview side by side; ready once the screen is built
  main.className = `main ch-main ch-main-${envOverride || ctxEnv().env || "main"}`; document.body.classList.add("ch-on");
  const env = envOverride ? { env: envOverride } : ctxEnv(), first = String(state.user?.name || "").split(" ")[0];
  const base = envOverride ? `/${envOverride}/chat` : "/chat";
  const urlFor = (id) => (envOverride ? base : `/chat/${id}`); // Research and Business chats keep one address
  let drawModes = null, drawerFill = null, drawCodeProject = null; // v2.59 set below, once the message box exists
  let prefs = readPrefs(), server = { ai: true, memory: true, memoryAllowed: true, count: 0, ...workSaved() };
  if (!envOverride && prefs.codingAgent) { prefs = { ...prefs, codingAgent: false }; writePrefs(prefs); } // v3.16: coding work lives in Projects, not as an ordinary chat mode.
  let coding = false; // coder theme gate: the person's switch AND the administrator's feature, and never inside a Research/Business override
  const applyCodingTheme = () => { const was = coding; coding = !!(prefs.codingAgent && server.codingAgent && !envOverride); main.classList.toggle("cc", coding); const css = document.getElementById("codechat-style"); if (coding && !css) document.head.append(h("link", { id: "codechat-style", rel: "stylesheet", href: "/css/codechat.css?v=3.14.0" })); // v4.0 the stylesheet leaves again when the mode is off (and no split pane is open): its palette used to stay on ordinary chats until the page was reloaded
    if (!coding && !split && css) css.remove(); return coding !== was; };
  applyCodingTheme();
  const envOk = (e) => server.envs?.[e] !== false; // v2.74 may this person use that workspace's tools here?
  api.get("/api/chat/prefs").then((p) => { server = p; keepWork(p); prefs = { ...prefs, style: p.style || prefs.style || "" }; writePrefs(prefs); drawStyle?.(); if (p.ui) setUiMode(p.ui, { sync: false }); const flipped = applyCodingTheme(); drawNet(); drawModes?.(); if (flipped && ready) draw(); }).catch(() => {});
  const fresh = () => ({ id: newId(), title: "New chat", created: Date.now(), updated: Date.now(), messages: [], ...(envOverride ? { env: envOverride } : {}) });
  const mine = (c) => (c.env || "") === envOverride; // each environment keeps its own chats
  // v2.41 carry on where you left off: the chat in the address, else the one open last time (still in memory if
  // Simrah is mid-answer), else for Business and Research the latest one from the last 6 hours.
  const wanted = params?.id || getOpen(envOverride);
  if (new URLSearchParams(location.search).get("new") === "1") { startFresh = true; history.replaceState(history.state, "", location.pathname); } // v3.6 from the command bar
  let gone = false; const own = {}, anew = startFresh; startFresh = false; // v2.97 "New chat" never brings an older one back
  let convo = anew ? fresh() : wanted && desks.get(wanted) ? desks.get(wanted).convo : wanted && current?.id === wanted ? current : wanted ? await C.get(wanted).catch(() => null) : null;
  // v2.95 a chat that isn't on this phone (a cleared browser, a new phone): fetched from the account first
  if (wanted && !convo && state.user) { await Promise.race([C.sync().catch(() => {}), new Promise((ok) => setTimeout(ok, 4000))]); convo = await C.get(wanted).catch(() => null); }
  if (convo && (!mine(convo) || !Array.isArray(convo.messages))) convo = null;
  if (!convo && envOverride) convo = (await C.list().catch(() => [])).find((c) => mine(c) && Date.now() - c.updated < 6 * 3600e3) || null;
  if (!convo) {
    convo = fresh();
    if (wanted) { setOpen(envOverride, ""); if (params?.id) { history.replaceState(history.state, "", base); toast("That chat isn't here any more. This is a new one."); } }
  }
  // v2.69 "Chat about this project" from a research project: a new chat that works in that project
  if (envOverride === "research") { try { const pj = JSON.parse(sessionStorage.getItem("simrah.research.chatProject") || "null"); if (pj?.id) { sessionStorage.removeItem("simrah.research.chatProject"); if (convo.projectId !== pj.id && !desks.has(convo.id)) convo = { ...fresh(), projectId: pj.id, projectTitle: pj.title }; } } catch { /* storage blocked */ } }
  current = convo;
  const pin = () => { setOpen(envOverride, convo.id); if (!envOverride && convo.messages.length && location.pathname !== urlFor(convo.id)) history.replaceState(history.state, "", urlFor(convo.id)); };
  if (convo.messages.length) pin();
  let attach = [];
  const desk = desks.get(convo.id) || { convo, queue: [], seq: 0, working: false }; // shared by every visit to this chat
  const isShown = () => screen && screen.own !== own && screen.id === convo.id; // left and came back: the newer screen shows it
  const queueBox = h("div", { class: "ch-queue", hidden: true, "aria-live": "polite" });
  const drawQueue = () => {
    if (gone) { if (isShown()) screen.queue(); return; }
    queueBox.hidden = !desk.queue.length;
    queueBox.replaceChildren(...(desk.queue.length ? [
      h("div", { class: "ch-q-head" }, icon("clock"), h("b", null, desk.queue.length === 1 ? "1 message waiting" : `${desk.queue.length} messages waiting`), h("small", null, "They send in order when Simrah finishes."),
        h("button", { type: "button", class: "ch-q-clear", onclick: () => { desk.queue = []; drawQueue(); } }, "Clear")),
      ...desk.queue.map((q, i) => h("div", { class: "ch-q-item" },
        h("span", { class: "ch-q-n" }, String(i + 1)),
        h("span", { class: "ch-q-text" }, q.text || q.files.map((f) => f.name).join(", "), q.text && q.files.length ? h("small", null, ` · ${q.files.length} file${q.files.length > 1 ? "s" : ""}`) : null),
        h("button", { type: "button", class: "ch-q-btn", "aria-label": "Edit this message", onclick: () => { desk.queue = desk.queue.filter((x) => x !== q); if (!input.value.trim()) { input.value = q.text; attach = [...attach, ...q.files]; drawChips(); } else toast("Finish the message you're typing first."); fit(); drawQueue(); input.focus(); } }, icon("pencil")),
        h("button", { type: "button", class: "ch-q-btn", "aria-label": "Remove this message", onclick: () => { desk.queue = desk.queue.filter((x) => x !== q); drawQueue(); } }, icon("close"))))] : []));
  };

  const list = h("div", { class: "ch-list cc-list", role: "log", "aria-live": "polite" });
  const input = h("textarea", { class: "ch-input", rows: 1, dir: "auto", placeholder: "Message Simrah", "aria-label": "Message Simrah", maxlength: 6000, enterkeyhint: "send" });
  // v2.69 how Simrah answers sits in the message tray: one tap on the chip next to +, not deep in settings
  const STYLES = [["", "Natural", "sparkle", "Like a smart friend"], ["concise", "Short", "bolt", "Straight to the point"], ["detailed", "Detailed", "layers", "Thorough, with structure"], ["formal", "Formal", "briefcase", "Professional tone"]];
  const LANGS = [["", "Same as my message"], ["en", "English"], ["ar", "العربية Arabic"], ["fr", "Français French"], ["ha", "Hausa"], ["yo", "Yorùbá"], ["ig", "Igbo"], ["ff", "Fulfulde"], ["kr", "Kanuri"], ["igl", "Igala"], ["pcm", "Pidgin"], ["sw", "Kiswahili"], ["ur", "اردو Urdu"]];
  const styleChip = h("button", { class: "ch-style", type: "button", "aria-haspopup": "dialog" });
  const drawStyle = () => {
    const st = STYLES.find(([v]) => v === (prefs.style || "")) || ["simple", "Simple words", "bulb"], lg = prefs.lang ? prefs.lang.toUpperCase() : "";
    styleChip.replaceChildren(icon(st[2]), h("span", null, st[1]), lg ? h("em", null, lg) : null);
    styleChip.setAttribute("aria-label", `How Simrah answers: ${st[1]}${lg ? `, in ${LANGS.find(([v]) => v === prefs.lang)?.[1] || lg}` : ""}. Change`);
    const rtl = prefs.lang === "ar" || prefs.lang === "ur"; document.querySelector(".ch")?.classList.toggle("ch-rtl", rtl);
  };
  const saveStyle = async (k, v) => { prefs = { ...prefs, [k]: v }; writePrefs(prefs); drawStyle(); if (k === "style") await api.put("/api/chat/prefs", { style: v }).catch(() => {}); };
  styleChip.addEventListener("click", () => sheet("How Simrah answers", (close) => {
    const grid = h("div", { class: "ch-stylegrid v269" }, STYLES.map(([v, l, ic, d]) => h("button", { type: "button", class: (prefs.style || "") === v ? "on" : "", "aria-pressed": String((prefs.style || "") === v), onclick: () => { saveStyle("style", v); close(); } }, h("span", { class: "ic" }, icon(ic)), h("b", null, l), h("small", null, d))));
    const lang = h("select", { class: "input", "aria-label": "Reply in" }, LANGS.map(([v, l]) => h("option", { value: v, selected: (prefs.lang || "") === v }, l)));
    lang.addEventListener("change", () => saveStyle("lang", lang.value));
    return h("div", { class: "stack" }, grid, h("label", { class: "ch-langrow" }, h("span", null, icon("globe"), h("b", null, "Reply in")), lang),
      h("small", { class: "muted" }, "Applies to every new answer, in Chat, Business and Research. Arabic and Urdu read right to left."));
  }, { cls: "ch-sheet" }));
  drawStyle();
  const chips = h("div", { class: "ch-att" });
  const sendBtn = h("button", { class: "ch-send", type: "button", "aria-label": "Send", disabled: true }, icon("send"));
  const plus = h("button", { class: "ch-plus", type: "button", "aria-label": "Add photos and files" }, icon("plus"));
  // v2.69 Research has its own words: deep work with the research agent, or a quick task on the everyday model
  const deskSeg = envOverride === "research" ? h("div", { class: "ch-desk", role: "radiogroup", "aria-label": "Research mode" }) : null;
  const drawDesk = () => {
    if (!deskSeg) { input.placeholder = envOverride === "business" ? "Ask about your business" : "Message Simrah"; return; }
    const opt = (q, ic, t, d) => h("button", { type: "button", role: "radio", "aria-checked": String(!!prefs.quick === q), class: !!prefs.quick === q ? "on" : "", onclick: () => { prefs = { ...prefs, quick: q }; writePrefs(prefs); drawDesk(); input.focus(); } }, icon(ic), h("span", null, h("b", null, t), h("small", null, d)));
    deskSeg.replaceChildren(opt(false, "cap", "Deep work", "Sources, methods, chapters"), opt(true, "bolt", "Quick task", "Rewording, formatting, cheaper"));
    input.placeholder = prefs.quick ? "Ask for a quick task" : "Pose a research question";
    input.setAttribute("aria-label", input.placeholder);
  };
  drawDesk();
  if (deskSeg && state.user?.role !== "admin") api.get("/api/research/off").then((r) => { if ((r.off || []).includes("quick")) { deskSeg.remove(); if (prefs.quick) { prefs = { ...prefs, quick: false }; writePrefs(prefs); drawDesk(); } } }).catch(() => {});
  const SR = self.SpeechRecognition || self.webkitSpeechRecognition;
  const mic = SR ? h("button", { class: "ch-mic", type: "button", "aria-label": "Speak your message" }, icon("mic")) : null;
  const net = h("span", { class: "ch-net" });
  // v3.6 One chat: Simrah sees for herself when a message holds several jobs. An administrator can switch that off.
  const canJobs = () => server.work !== false && envOverride !== "research" && !convo.persona;
  const unrOn = () => !!(prefs.unrestricted && server.unrestricted);
  const canPocket = () => !!server.pocket && pocketPossible();
  const canPick = () => true; // v2.65 the data modes are always there to choose
  const setPref = (k, v) => { prefs = { ...prefs, [k]: v }; writePrefs(prefs); const flipped = applyCodingTheme(); drawModes(); if (flipped && ready) draw(); };
  const openModes = () => sheet("How Simrah works", (close) => {
    const row = (ic, title, desc, on, fn) => h("button", { class: "ch-moderow" + (on ? " on" : ""), type: "button", "aria-pressed": String(on), onclick: () => { fn(); close(); } },
      h("span", { class: "ch-modeico" }, icon(ic)), h("span", { class: "grow" }, h("b", null, title), h("small", null, desc)), h("span", { class: "ch-modeck" }, on ? icon("check") : null));
    return h("div", { class: "ch-modelist" },
      h("p", { class: "ch-modenote" }, "Ask anything or attach a file. Simrah uses her own tools first, and the AI only for what is left. For substantial multi-step work, coding, research or shared files, continue in a Project."),
      state.config?.features?.projects !== false ? row("folder", "Projects", "Persistent conversations, shared Library, tasks and agents for substantial work.", false, () => go("/projects")) : null,
      server.unrestricted || canPocket() ? h("p", { class: "ch-modesep" }, "Extras") : null,
      canPocket() ? row("phone", "Pocket Simrah", pocketInstalled() ? "On this phone: works offline, no AI request. Tap to change." : "Download a small assistant to this phone. It works offline and uses no AI.", pocketInstalled(), async () => { const { openPocketSheet } = await import("../pocket/ui.js"); openPocketSheet({ onChange: drawNet }); }) : null,
      server.unrestricted ? row("rocket", "Unrestricted", "No daily limit, longer answers, much more memory of this chat and your files, and the main model.", unrOn(), () => setPref("unrestricted", !unrOn())) : null,
      h("p", { class: "ch-modesep" }, "Data"), // v2.65 the person decides how much data and AI Simrah uses
      ...DATA_MODES.map((d) => row(d.ic, d.label, d.note, (dataPrefs().saver || "auto") === d.id, () => { setDataPrefs({ saver: d.id }); drawNet(); toast(`${d.label} on`); })));
  }, { cls: "ch-sheet" });
  drawModes = () => {
    const who = main.querySelector(".ch-who"), pick = canPick();
    if (who) { who.classList.toggle("is-pick", pick); if (pick) { who.setAttribute("role", "button"); who.tabIndex = 0; who.setAttribute("aria-label", "How Simrah works"); } else { who.removeAttribute("role"); who.removeAttribute("tabindex"); who.removeAttribute("aria-label"); } }
    drawNet?.();
    const codeMode = main.querySelector(".ch-code-mode");
    if (codeMode) {
      codeMode.hidden = !(prefs.codingAgent && server.codingAgent && !envOverride);
      const bar = codeMode.parentElement; if (bar) bar.hidden = codeMode.hidden;
      const info = Dev.projectInfo(), small = codeMode.querySelector("small"); if (small) small.textContent = info.files ? `${info.name} · ${info.files} file${info.files === 1 ? "" : "s"}` : "On · tap to turn off";
      const box = main.querySelector(".ch-input"); if (box && !deskSeg) box.placeholder = codeMode.hidden ? (envOverride === "business" ? "Ask about your business" : "Message Simrah") : "Build, fix, review… or / for commands";
    }
    const simcodeButton = main.querySelector(".ch-simcode-btn"); if (simcodeButton) simcodeButton.hidden = !codeMode || codeMode.hidden || state.config?.features?.coding === false;
    syncTheme?.();
  };
  const drawNet = () => {
    const busy = convo.messages.some((m) => lives.has(m));
    const waiting = convo.messages.filter((x) => x.status === "pending").length;
    net.textContent = busy ? "typing…" : navigator.onLine === false ? `Offline · tools still work${waiting ? ` · ${waiting} waiting` : ""}` : waiting ? `Sending ${waiting} saved…` : server.ai === false ? "Tools only" : "Online";
    if (!busy && navigator.onLine !== false && !waiting && unrOn()) net.textContent += " · Unrestricted";
    if (!busy && navigator.onLine !== false) { const dm = dataMode(); if (dm !== "full") net.textContent += dm === "offline" ? " · Offline first" : " · Data saver"; }
    net.classList.toggle("off", navigator.onLine === false); net.classList.toggle("typing", !!busy);
  };
  for (const k of ["online", "offline", "data-prefs"]) addEventListener(k, drawNet);
  drawNet();
  const streaming = () => convo.messages.some((m) => lives.has(m));
  const stopNow = () => convo.messages.forEach((m) => lives.get(m)?.abort());
  const note = jobsNote({ h, icon, input }), openJobs = () => jobSheet({ h, icon, sheet, start: input.value, send: (t) => { if (!t) return; input.value = ""; send(t); } });
  const fit = () => {
    if (gone) { if (isShown()) screen.fit(); return; } note.draw(canJobs());
    // v2.95 a message longer than a line gets the full width, with the buttons under it; it goes back once the box is nearly empty
    const boxEl = input.closest(".ch-box"); input.style.setProperty("height", "auto"); if (boxEl) { if (input.value.length < 12 && !input.value.includes("\n")) boxEl.classList.remove("tall"); else if (input.scrollHeight > 52) boxEl.classList.add("tall"); }
    input.style.setProperty("height", `${Math.min(innerHeight < 480 ? 76 : 180, input.scrollHeight)}px`);
    const typed = !!(input.value.trim() || attach.length), stop = streaming() && !typed; // v2.51.1 typing while she answers queues the message
    sendBtn.disabled = !stop && !typed;
    sendBtn.classList.toggle("stop", stop); sendBtn.classList.toggle("queue", desk.working && typed);
    sendBtn.setAttribute("aria-label", stop ? "Stop answering" : desk.working ? "Add to the queue" : "Send"); sendBtn.replaceChildren(icon(stop ? "stop" : "send"));
  };
  let draftT = 0; input.addEventListener("input", () => { fit(); clearTimeout(draftT); draftT = setTimeout(() => keepDraft(envOverride, convo.messages.length ? convo.id : "", input.value), 400); }); // v2.97 a half-written message is still there when you come back
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !matchMedia("(pointer: coarse)").matches) { e.preventDefault(); send(); } });
  sendBtn.addEventListener("click", () => { if (sendBtn.classList.contains("stop") && streaming()) { stopNow(); haptic(14); return; } send(); });

  let reading = [], held = null; // v3.6 files being copied into memory: shown at once, with a ring, so a big one doesn't look ignored
  const drawChips = () => { chips.replaceChildren(...attach.map((a) => h("span", { class: "ch-chip" }, a.preview ? h("img", { src: a.preview, alt: "" }) : icon(a.kind === "image" ? "image" : "file"), h("span", null, a.name), h("button", { type: "button", "aria-label": `Remove ${a.name}`, onclick: () => { attach = attach.filter((x) => x !== a); drawChips(); fit(); } }, icon("close")))), ...reading.map((n) => h("span", { class: "ch-chip fn-reading", "aria-busy": "true" }, h("i", { class: "fn-ring" }), h("span", null, n)))); chips.hidden = !attach.length && !reading.length; };
  const kindOf = (f) => (f.type.startsWith("image/") ? "image" : /pdf$/i.test(f.name) || f.type === "application/pdf" ? "pdf" : /\.(docx?|xlsx?|pptx?|odt|ods|odp|csv)$/i.test(f.name) ? "office" : "doc");
  const addFiles = async (files) => {
    const taken = files.slice(0, 6 - attach.length); if (files.length > taken.length) toast("Six files at a time. The rest were left out."); reading = [...reading, ...taken.map((f) => f.name || "file")]; drawChips(); fit();
    for (let f of taken) {
      const done = f.name || "file"; try { await addOne(f); } finally { const k = reading.indexOf(done); if (k >= 0) reading.splice(k, 1); drawChips(); }
    }
    drawChips(); fit(); input.focus(); if (held && !reading.length) { const [t, o] = held; held = null; send(t, o); }
  };
  const addOne = async (f) => {
      if (f.size > 60 * 1048576) { toast(`${f.name} is over 60 MB.`); return; }
      // v2.89.3 phones hand over a window onto the gallery file that can stop working a moment later (blank thumbnails,
      // a merge that never finishes). Copy it into memory now, and say so if the phone won't give it up.
      try { if (f instanceof File) f = new File([await f.arrayBuffer()], f.name, { type: f.type || (/\.jpe?g$/i.test(f.name) ? "image/jpeg" : /\.png$/i.test(f.name) ? "image/png" : ""), lastModified: f.lastModified }); }
      catch { toast(`The phone wouldn't let Simrah read ${f.name || "that file"}. Pick it again from Files, or take the photo again.`); return; }
      // v3.15 a project ZIP uploaded in Chat goes into the shared project store and becomes this chat's open project.
      // Offline (or when the server can't hold it), the on-phone text reading still works for ordinary zips.
      if (isProjectZip(f)) {
        if (navigator.onLine !== false) {
          try {
            const d = await uploadProjectZip(fetch, f, { conversationId: convo.id, name: f.name || "project.zip" });
            convo.codeProject = compactProject(d.project);
            await saveSoon(); drawCodeProject?.();
            const skipped = Array.isArray(d.skipped) ? d.skipped.length : 0;
            toast(`Project “${d.project.name}” saved: ${d.project.fileCount} file${d.project.fileCount === 1 ? "" : "s"}${skipped ? `, ${skipped} secret or junk file${skipped === 1 ? "" : "s"} left out` : ""}.`);
          } catch (e) { toast(`${f.name}: ${e.message}`); }
          return;
        }
        try { const { zipToText } = await import("../docs/zipChat.js"), { openAny } = await import("../docs/reader.js"); f = new File([await zipToText(f, (x) => openAny(x, async () => {}))], `${f.name}.txt`, { type: "text/plain" }); }
        catch (e) { toast(`${f.name}: ${e.message}`); return; }
      }
      const a = { name: f.name || "file", file: f, kind: kindOf(f) };
      if (a.kind === "image") { try { const { decode, toCanvas } = await import("../docs/imaging.js"); a.preview = toCanvas(await decode(f), 160).toDataURL("image/jpeg", 0.6); } catch { /* heic etc. */ } }
      attach.push(a);
  };
  // v2.41 paste a picture or drop files straight into the chat
  input.addEventListener("paste", (e) => { const fl = [...(e.clipboardData?.files || [])]; if (fl.length) { e.preventDefault(); addFiles(fl); } });
  // v2.39 "Ask Simrah about it" from the PDF reader: the PDF arrives attached
  try { const pid = sessionStorage.getItem("simrah.chat.attach"); if (pid) { sessionStorage.removeItem("simrah.chat.attach"); const { docStore } = await import("../docs/store.js"); const S = docStore(uid()), b = await S.blob(`pdf:${pid}`); const name = ((await S.blob("pdf:index").then((x) => x?.text()).then((t) => JSON.parse(t || "[]")).catch(() => [])).find((x) => x.id === pid) || {}).name || "document.pdf"; if (b) addFiles([new File([b], name, { type: "application/pdf" })]); } } catch { /* nothing to attach */ }
  const pick = (accept, multiple = true, capture = "") => new Promise((res) => { const i = h("input", { type: "file", accept, multiple, hidden: true, capture: capture || null }); i.addEventListener("change", () => { res([...i.files]); i.remove(); }); i.addEventListener("cancel", () => { res([]); i.remove(); }); document.body.append(i); i.click(); });
  plus.addEventListener("click", () => sheet("Add to your message", (close) => {
    const opt = (ic, t, d, fn) => h("button", { class: "ch-addopt", type: "button", onclick: async () => { close(); await fn(); } }, h("span", null, icon(ic)), h("b", null, t), h("small", null, d));
    return h("div", { class: "ch-addgrid" },
      opt("grid", "Use a tool", "Simrah becomes the tool you pick", async () => pickTool()),
      state.config?.features?.projects !== false ? opt("folder", "Projects", "Persistent workspace for substantial work", async () => go("/projects")) : null,
      opt("camera", "Camera", "Take a photo", async () => addFiles(await pick("image/*", false, "environment"))),
      ...N.plusItems({ close, opt, send, input, fit, addFiles, pick, startTalk }),
      opt("image", "Photos", "From your gallery", async () => addFiles(await pick("image/*"))),
      opt("file", "Files", "PDF, Word, Excel, zip, any", async () => { const { ANY_ACCEPT } = await import("../docs/reader.js"); addFiles(await pick(`${ANY_ACCEPT},.zip,application/zip,application/x-zip-compressed`)); }),
      opt("scan", "Scan pages", "Straight into this chat", async () => { const { scanPages } = await import("./docs.js"); const pages = await scanPages("document"); if (pages.length) addFiles(pages); }),
      opt("layers", "From Simrah Docs", "Your saved documents", async () => { const { docStore } = await import("../docs/store.js"); const docs = (await docStore(uid()).list()).slice(0, 20); if (!docs.length) return toast("You have no saved documents yet."); sheet("Your documents", (c2) => h("div", { class: "dc-menu" }, docs.map((d) => h("button", { class: "row-link", type: "button", onclick: async () => { c2(); const { docText } = await import("../docs/engine.js"); const text = docText(d); if (!text) return toast("Simrah hasn't read that document's text yet. Open it in Docs and choose Read the text."); attach.push({ name: d.title, kind: "doc", text }); drawChips(); fit(); } }, icon("file"), h("span", { class: "grow" }, h("b", null, d.title), h("small", null, `${d.pages.length} pages`)))))); }));
  }, { cls: "ch-sheet" }));
  if (mic) {
    let rec = null;
    mic.addEventListener("click", () => {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = navigator.language || "en-NG"; rec.interimResults = true; rec.continuous = false;
      const before = input.value; mic.classList.add("on"); haptic();
      rec.onresult = (e) => { input.value = (before ? before + " " : "") + [...e.results].map((r) => r[0].transcript).join(""); fit(); };
      rec.onend = () => { mic.classList.remove("on"); rec = null; };
      rec.onerror = () => { toast("The microphone isn't available."); };
      rec.start();
    });
  }

  /* messages */
  const saveSoon = async () => { if (convo.messages.length && !deleted.has(convo.id)) await C.put(convo); };
  /** v2.50.3 a preview of what was made or sent: a picture you can tap to enlarge, or the start of a text file. */
  const isImg = (name, blob) => /\.(jpe?g|png|webp|gif|bmp)$/i.test(name || "") || /^image\//.test(blob?.type || "");
  const isTxt = (name, blob) => /\.(txt|md|csv|json|html?)$/i.test(name || "") || /^text\//.test(blob?.type || "");
  // v3.6 a picture opens over the whole screen, with the other pictures of the chat a swipe away
  const zoom = (name, url, from) => import("../player/viewer.js").then(({ viewer }) => { const L = [...new Map([...list.querySelectorAll(".ch-prev > img, .ch-pics a > img")].map((i) => { const u = i.parentElement.href || i.src; return [u, { name: i.alt || "Picture", url: u }]; })).values()], at = L.findIndex((x) => x.url === new URL(url, location.href).href); viewer(at < 0 ? [{ name, url }] : L, Math.max(0, at), false, from); }).catch(() => sheet(name, () => h("img", { class: "ch-zoom", src: url, alt: name })));
  const preview = (name, blob, url) => {
    if (!blob) return null;
    if (isImg(name, blob)) return h("button", { type: "button", class: "ch-prev", "aria-label": `Enlarge ${name}`, onclick: (e) => zoom(name, url, e.currentTarget) }, h("img", { src: url, alt: name, loading: "lazy", onerror: (e) => { e.target.closest("button")?.replaceWith(h("span", { class: "ch-chip" }, icon("image"), h("span", null, name))); } }));
    if (isTxt(name, blob) && blob.size < 2_000_000) { const pre = h("pre", { class: "ch-prev-txt" }, "…"); blob.slice(0, 1200).text().then((t) => { pre.textContent = t.trim() + (blob.size > 1200 ? "\n…" : ""); }).catch(() => pre.remove()); return pre; }
    return null;
  };
  const urlOf = new WeakMap();
  const blobUrl = (b) => { let u = urlOf.get(b); if (!u) { u = URL.createObjectURL(b); urlOf.set(b, u); } return u; };
  const sentThumb = (name) => { const f = (convo.files || []).find((x) => x.name === name && x.blob); return f && isImg(name, f.blob) ? preview(name, f.blob, blobUrl(f.blob)) : null; };
  const fileCard = (f) => { const url = blobUrl(f.blob); return h("div", { class: "ch-file" }, preview(f.name, f.blob, url), icon(f.name.endsWith(".pdf") ? "file" : /\.(jpe?g|png|webp)$/i.test(f.name) ? "image" : "paper"), h("span", { class: "grow" }, h("b", null, f.name), h("small", null, f.blob.size > 1048576 ? `${(f.blob.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(f.blob.size / 1024))} KB`)),
    h("a", { class: "btn small", href: url, download: f.name }, icon("download"), "Save"),
    f.name.endsWith(".pdf") ? h("button", { class: "btn small ghost", type: "button", "aria-label": `Open ${f.name} in the PDF reader`, onclick: async () => { const { keepPdf } = await import("../docs/pdfreader.js"); go(`/docs/pdf?f=${await keepPdf(new File([f.blob], f.name, { type: "application/pdf" }))}`); } }, icon("eye"), "Open") : null,
    h("button", { class: "btn small ghost", type: "button", "aria-label": "Send to my email", title: "Send to my email", onclick: async () => { const { mailBlob } = await import("../mailOffer.js"); await mailBlob(f.blob, f.name); } }, icon("mail")),
    navigator.canShare ? h("button", { class: "btn small ghost", type: "button", "aria-label": "Share", onclick: async () => { const file = new File([f.blob], f.name, { type: f.blob.type }); if (navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(() => {}); else toast("Sharing isn't available here; use Save."); } }, icon("share")) : null); };
  /** Markdown with a copy button on every code block. */
  const rich = (text) => {
    // v2.45 never show an agent's raw tool calls (older answers saved before the server removed them)
    const vis = takeVisuals(String(text).replace(/<(tool|tool_call|function_call)>[\s\S]*?<\/\1>/gi, "").replace(/^\s*ACTION\s*\{.*\}\s*$/gm, "")); // v2.82 pictures and diagrams
    const el = mdEl(vis.text);
    el.setAttribute?.("dir", "auto");
    if (!coding) {
      for (const pre of el.querySelectorAll("pre")) pre.append(h("button", { class: "ch-copycode", type: "button", "aria-label": "Copy code", onclick: async (e) => { await navigator.clipboard.writeText(pre.querySelector("code")?.textContent || pre.textContent); e.currentTarget.replaceChildren(icon("check")); toast("Copied."); } }, icon("copy")));
    }
    placeVisuals(el, vis.figs, api);
    if (coding) ccCodeWrap(el);
    return el;
  };

  /** Code blocks for developers: colours, copy, save to the project, and run on the device. */
  const ccCodeWrap = (el) => {
    for (const pre of el.querySelectorAll("pre:not([data-cc])")) Dev.codeBlock(pre, { onShow: showRun, onRunRemote: (lang, text) => send(`Run this code:\n\`\`\`${lang}\n${text}\n\`\`\``) });
  };
  const lastIndex = () => convo.messages.length - 1;
  const bubble = (m, idx) => {
    if (m.role === "user") return h("div", { class: "ch-urow" },
      h("div", { class: "ch-msg me" }, m.files?.length ? h("div", { class: "ch-mfiles" }, m.files.map((f) => sentThumb(f) || h("span", { class: "ch-chip" }, icon("file"), h("span", null, f)))) : null, m.content ? h("div", { class: "ch-text", dir: "auto" }, m.content) : null),
      m.content ? h("div", { class: "ch-utools" },
        h("button", { type: "button", "aria-label": "Copy message", title: "Copy", onclick: async () => { await navigator.clipboard.writeText(m.content); toast("Copied."); } }, icon("copy")),
        h("button", { type: "button", "aria-label": "Edit and send again", title: "Edit", onclick: () => editMsg(m) }, icon("pencil"))) : null);
    const isLast = idx === lastIndex();
    const tools = h("div", { class: "ch-tools" },
      m.content ? h("button", { type: "button", "aria-label": "Copy", title: "Copy", onclick: async () => { await navigator.clipboard.writeText(visualsAsText(m.content)); toast("Copied."); } }, icon("copy")) : null,
      m.content && !m.codingAgent ? h("button", { type: "button", "aria-label": "Read aloud", title: "Read aloud", onclick: () => speak(visualsAsText(m.content).replace(/[*_#`>|]/g, "")) }, icon("speaker")) : null,
      m.content ? h("button", { type: "button", "aria-label": "Share", title: "Share or send to my email", onclick: () => shareSheet(m) }, icon("share")) : null,
      m.ai && !m.codingAgent && (m.content || "").length > 20 && !m.office && m.status !== "error" ? h("button", { type: "button", class: "lbl ch-pic", "aria-label": "Make a picture card", title: "Turn this reply into a picture card to share", onclick: () => pictureCard(m, idx) }, icon("image"), "Picture") : null,
      m.ai && isLast && (m.stopped || m.status === "error") && m.content ? h("button", { type: "button", class: "lbl keep", title: "Carry on from where Simrah stopped", onclick: () => send("Continue from exactly where you stopped.") }, icon("next"), "Continue") : null,
      m.ai && isLast ? h("button", { type: "button", "aria-label": "Try again", title: "Try again", onclick: () => retry(m) }, icon("refresh")) : null,
      m.ai && (m.content || "").length > 80 && !m.office ? h("button", { type: "button", class: "lbl", title: "Download as Word or PDF", onclick: () => saveAnswer(m, "word") }, icon("download"), "Download") : null,
      m.ai && (m.content || "").length > 80 && !m.office && !m.actions?.some((a) => /^\/docs\/write/.test(a.path)) ? h("button", { type: "button", class: "lbl", title: "Edit in Writer", onclick: () => saveAnswer(m, "writer") }, icon("pencil"), "Edit") : null,
      (m.work || m.files?.length) && (m.content || m.files?.length) ? h("button", { type: "button", class: "lbl", title: "Open beside the chat: read, edit and pin notes", "aria-label": "Open in split view", onclick: () => openSplitView(m) }, icon("layout"), "Split") : null,
      !envOverride && isLast && !convo.codeProject?.id && convo.messages.length >= 2 && state.config?.features?.projects !== false ? h("button", { type: "button", class: "lbl", title: "Continue this conversation in a Project with its files, tasks and agents", "aria-label": "Continue in a Project", onclick: () => moveToProject() }, icon("folder"), "Projects") : null,
      m.ai && convo.codeProject?.id && !envOverride && state.config?.features?.coding !== false ? h("button", { type: "button", class: "btn small ghost lbl", title: "Continue in Coding Agent (SIMCODE)", "aria-label": "Continue in Coding Agent", onclick: () => go(`/code-studio?project=${encodeURIComponent(convo.codeProject.id)}`) }, icon("code"), "Coding Agent") : null);
    // v3.4 was Simrah's own answer right? It decides what she keeps using (Administration → Simrah → Her mind)
    if ((m.own && !/talk|gap/.test(m.own)) || m.free === "own") tools.append(...["up", "down"].map((k) => h("button", { type: "button", class: `ch-vote ${k}` + (m.vote === k ? " on" : ""), "aria-pressed": String(m.vote === k), "aria-label": k === "up" ? "Right answer" : "Wrong answer", title: k === "up" ? "Right answer" : "Wrong answer", onclick: () => { if (m.vote) return; m.vote = k; Mind.note(k, { id: m.mindId, q: k === "down" ? convo.messages[idx - 1]?.content : "" }); toast(k === "up" ? "Thank you. I'll keep using it." : server.ai === false ? "Thank you. It will be checked." : "Thank you. It will be checked. You can ask the AI instead."); saveSoon(); draw(); } }, icon("thumb"))));
    const status = m.status === "thinking" || m.live ? h("div", { class: "ch-status" }, h("span", { class: "ch-spark" }, icon(m.route === "tool" ? "zap" : "sparkle")), (!m.say || m.say === "Thinking…") && !m.content ? thinkLine() : h("span", null, m.say || (m.live ? "Writing…" : "Thinking…"))) : null;
    return h("div", { class: "ch-row" + (m.live ? " live" : "") }, h("span", { class: "ch-av" + (m.live || m.status === "thinking" ? " on" : "") }, companionFace(30)),
      h("div", { class: "ch-msg bot" + (m.status === "error" ? " err" : "") + (m.work ? " is-work" : "") },
        m.urgent ? h("div", { class: "ch-urgent", role: "alert" }, h("div", { class: "ch-urgent-call" }, m.care === "self" ? h("a", { class: "btn small", href: "tel:08000787746" }, "Call SURPIN, free") : null, h("a", { class: "btn small", href: "tel:112" }, "Call 112")), rich(m.urgent)) : null,
        m.status === "thinking" && !m.content ? h("span", { class: "ch-dots" }, h("i"), h("i"), h("i")) : null,
        m.status === "thinking" && !m.content && !m.work ? keptScene("thinking", { cls: "ch-scene", size: 200 }) : null, // v3.1 opens by itself (chat styles) when the answer takes over 3 seconds
        m.work ? workStrip(m, { h, icon }) : null,
        m.card ? null : m.status === "pending" ? h("div", { class: "ch-pendbox" }, h("div", { class: "ch-pend" }, icon("wifioff"), h("span", null, "Saved. I'll answer this as soon as you're back online.")), h("p", { class: "ch-pendh" }, "Meanwhile, these work offline:"), h("div", { class: "ch-follow" }, ...OFFLINE_SKILLS.slice(0, 4).map((q) => h("button", { class: "ch-chip", type: "button", onclick: () => { input.value = q; fit(); input.focus(); } }, q))), isLast ? h("button", { class: "btn small ghost", type: "button", onclick: async () => { const k = convo.messages.indexOf(m); if (k > 0) convo.messages.splice(k - 1, 2); await saveSoon(); draw(); } }, icon("x"), " Don't send") : null) : m.work ? (workResults(m) || rich(m.content + (m.live ? " ▍" : ""))) : m.content ? rich(m.content + (m.live ? " ▍" : "")) : null,
        status && (m.content || m.status !== "thinking") ? status : m.say && m.status === "thinking" ? status : null,
        m.plugins?.length ? h("small", { class: "ch-toolmark" }, icon("bolt"), ` Used plugin: ${m.plugins.map((x) => `${x.plugin} · ${x.name}`).join(", ")}`) : null,
        m.enc ? h("small", { class: "ch-toolmark" }, icon("book"), " From the Encyclopedia of Islam · no AI used") : m.own || m.free === "own" ? (m.own === "talk" || m.own === "gap" ? null : h("small", { class: "ch-toolmark" }, icon(m.own === "worked" ? "bolt" : "brain"), m.own === "worked" || /^reasoning/.test(m.how || "") ? " Worked out by Simrah herself · no AI used" : m.own === "taught" ? " Simrah was taught this · no AI used" : " From Simrah's own knowledge · no AI used")) : m.offline === "saved" ? h("small", { class: "ch-toolmark" }, icon("download"), " Saved answer on your phone · no data used") : m.offline === "ontap" ? h("small", { class: "ch-toolmark" }, icon("wifioff"), " Offline first · AI on tap") : m.next ? h("small", { class: "ch-toolmark" }, icon("bolt"), " Simrah's own tools · no AI used") : m.engine ? h("small", { class: "ch-toolmark" }, icon("bolt"), " Worked out by the built-in engine · no AI used") : m.facts ? h("small", { class: "ch-toolmark" }, icon("check"), " From Simrah's checked facts · no AI used") : m.pocket ? h("small", { class: "ch-toolmark" }, icon("phone"), " Answered on your phone · no AI used") : m.offline ? h("small", { class: "ch-toolmark" }, icon("wifioff"), " Answered offline · no AI used") : m.free ? h("small", { class: "ch-toolmark" }, icon("bolt"), ` Answered free · ${FREE_LABEL[m.free] || "no AI used"}`) : m.tool ? h("small", { class: "ch-toolmark" }, icon("bolt"), " Done on your phone · no AI used") : null,
        m.askAi && isLast && m.status === "done" && navigator.onLine !== false ? h("div", { class: "ch-acts" }, h("button", { class: "btn small soft", type: "button", onclick: () => askAiInstead(m) }, icon("sparkle"), m.office ? "Write it fully with AI" : "Ask the AI instead")) : null,
        m.files?.length ? h("div", { class: "ch-files" }, m.files.map(fileCard)) : null,
        m.office ? h("div", { class: "ch-files" }, [m.office, ...(m.offices || [])].map(officeCard)) : null,
        m.pics?.length ? h("div", { class: "ch-pics" }, m.pics.slice(0, 4).map((p) => h("figure", null, h("a", { href: p.full || p.url, target: "_blank", rel: "noopener", onclick: (e) => { if (e.ctrlKey || e.metaKey || e.button) return; e.preventDefault(); zoom(p.title || "Picture", p.full || p.url, e.currentTarget); } }, h("img", { src: p.url, alt: p.title || "", loading: "lazy", decoding: "async" })), h("figcaption", null, p.source ? h("a", { href: p.source, target: "_blank", rel: "noopener" }, p.credit) : p.credit)))) : null,
        m.note ? h("small", { class: "ch-note-in" }, m.note) : null,
        m.deeper && isLast ? h("div", { class: "ch-acts" }, h("button", { class: "btn small soft", type: "button", onclick: () => deeper(m) }, icon("sparkle"), "Deeper review")) : null,
        m.analysis?.names.length && isLast ? h("div", { class: "ch-acts" }, h("button", { class: "btn small soft", type: "button", onclick: async () => { const f = (convo.files || []).find((x) => m.analysis.names.includes(x.name)); if (!f) return toast("Attach the table again to open it there."); (await import("./suites.js")).openInInsight(f.blob instanceof File ? f.blob : new File([f.blob], f.name, { type: f.blob.type })); } }, icon("chart"), "Open in Insight Studio")) : null,
        m.actions?.length ? h("div", { class: "ch-acts" }, m.actions.map((a) => a.push ? h("button", { class: "btn small soft", type: "button", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { const { enablePush } = await import("../push.js"); await enablePush(a.push); toast("Notifications are on for this phone"); b.textContent = "Notifications on ✓"; } catch (err) { b.disabled = false; toast(err.message); } } }, icon("bell"), a.label) : m.ai && /^\/docs\/write/.test(a.path) ? h("button", { class: "btn small soft", type: "button", onclick: () => saveAnswer(m, "writer") }, icon("pencil"), "Edit in Writer") : h("a", { class: "btn small soft", href: a.path, "data-link": "" }, a.label, icon("next")))) : null,
        m.did?.length ? h("details", { class: "ch-did", open: m.did.length <= 3 }, h("summary", null, icon("check"), ` What I did (${m.did.length})`), h("ul", null, m.did.map((d) => h("li", null, d)))) : null,
        m.links?.length || m.exports?.length ? h("div", { class: "ch-acts" },
          ...(m.links || []).map((l) => h("a", { class: "btn small soft", href: l.href, "data-link": "" }, l.label, icon("next"))),
          ...(m.exports || []).map((x) => { const [scope, fmt] = String(x).split(":"); return scope === "answer" && fmt === "docx" ? h("button", { class: "btn small soft", type: "button", onclick: () => saveAnswer(m, "word") }, icon("download"), "Word") : scope === "answer" && fmt === "md" ? h("button", { class: "btn small soft", type: "button", onclick: () => { const a = h("a", { href: URL.createObjectURL(new Blob([m.content], { type: "text/markdown" })), download: "simrah-answer.md" }); document.body.append(a); a.click(); a.remove(); } }, icon("download"), "Markdown") : h("a", { class: "btn small soft", href: `/research/p/${convo.projectId || ""}`, "data-link": "" }, icon("download"), `Export ${String(fmt || "").toUpperCase()} from the project`); })) : null,
        m.sources?.length ? h("div", { class: "ch-src" }, h("small", null, "Sources"), m.sources.map((s, n) => h("a", { href: s.url, target: "_blank", rel: "noopener" }, `${n + 1}. ${s.title || s.url}`))) : null,
        m.remembered?.length ? h("small", { class: "ch-mem" }, icon("bookmark"), ` Remembered: ${m.remembered.join("; ")}`) : null,
        m.status === "error" ? h("div", { class: "ch-acts" }, h("button", { class: "btn small ghost", type: "button", onclick: () => retry(m) }, icon("refresh"), "Try again"), m.upgrade ? h("a", { class: "btn small soft", href: { research: "/research/plans", business: "/business/plans" }[envOverride] || "/plans", "data-link": "" }, "See passes") : null) : null,
        m.card || m.pay ? N.cardEl(m, { send, draw }) : null,
        m.status === "done" && m.content && !m.live ? tools : null,
        m.changes && !m.live ? Dev.changesEl(m.changes, { beforeUndo: stopSimcodeNow, onUndone: () => { m.changes.undone = true; saveSoon(); draw(); } }) : null,
        m.status === "done" && isLast && !m.live ? (m.codingAgent ? (m.ai === false ? null : Dev.followEl({ send })) : N.chipsEl(m, { send, saveAnswer, question: convo.messages[idx - 1]?.content || "" })) : null,
        m.status === "done" && isLast && !m.live && m.followups?.length ? h("div", { class: "ch-follow" }, m.followups.map((f) => h("button", { type: "button", onclick: () => { haptic(); send(f); } }, f))) : null));
  };
  /** v2.41 a free answer wasn't what they wanted: Simrah's AI answers the same message, in place. */
  const askAiInstead = async (m) => {
    if (streaming()) return toast("Simrah is still answering. Tap stop first.");
    const i = convo.messages.indexOf(m), u = convo.messages[i - 1]; if (!u) return;
    u.reqId = `${convo.id}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
    Object.assign(m, { status: "thinking", content: "", tool: false, free: "", offline: "", pocket: false, facts: false, enc: false, own: "", how: "", mindId: "", vote: "", card: null, pay: null, next: false, plugins: [], askAi: false, actions: [], sources: [], followups: [], office: null, files: [], note: "", forceAi: true, route: "ai" }); draw();
    await busyWith(async () => { await askAi(convo, m); draw(); if (m.status === "done" && m.ai && !u.files?.length) rememberAnswer(uid(), u.content, m.content, [convo.persona || "", readPrefs().lang || "", readPrefs().style || "", convo.env || ""].join("|")); await afterAnswer(m, u.content, makeRequest(u.content)); await saveSoon(); draw(); });
  };
  // v2.73 "Use a tool": the bar above the message box while a tool is on, the picker, and the tool's welcome card
  const personaBar = h("div", { class: "ch-persona", hidden: true });
  const drawPersona = () => {
    const tool = convo.persona && P.personaById(convo.persona);
    personaBar.hidden = !tool; if (!tool) return personaBar.replaceChildren();
    personaBar.replaceChildren(
      h("button", { type: "button", class: "ch-persona-on", onclick: () => pickTool(), "aria-label": `Simrah is acting as ${tool.name}. Change tool` }, h("span", { class: "ch-persona-ic" }, icon(tool.icon)), h("span", null, h("small", null, "Simrah is acting as"), h("b", null, tool.name))),
      h("button", { type: "button", class: "ch-persona-x", "aria-label": `Turn ${tool.name} off`, onclick: () => setTool("") }, icon("x")));
  };
  const lockedTool = (need) => toast(need === "research" ? "Research tools are for accounts set to Research. You can change yours in Profile." : "Business tools are for accounts set to Business. You can change yours in Profile.");
  const setTool = (id) => {
    const tool = id && P.personaById(id); haptic();
    if (tool && P.PERSONA_ENV[tool.group] && !envOk(P.PERSONA_ENV[tool.group])) { lockedTool(P.PERSONA_ENV[tool.group]); return; }
    if (tool) { convo.persona = id; toast(`${tool.name} is on. Simrah will answer as it.`); }
    else { delete convo.persona; toast("Back to Simrah. She'll pick the right tool for each message."); }
    saveSoon(); draw(); input.focus();
  };
  const personaCard = (tool) => h("div", { class: "ch-tool-card" },
    h("div", { class: "ch-tool-face" }, portrait({ size: 76, env: env.env }), h("span", { class: "ch-tool-badge" }, icon(tool.icon))),
    h("small", { class: "ch-tool-kicker" }, `${tool.group} · picked by you`),
    h("h2", null, tool.name), h("p", null, tool.blurb),
    h("p", { class: "ch-tool-note" }, "Simrah now answers as this tool, in its own format, until you turn it off."),
    h("div", { class: "ch-sugg" }, tool.starters.map((t) => h("button", { type: "button", onclick: () => { input.value = t; fit(); send(); } }, icon("send"), h("span", null, t)))),
    h("button", { type: "button", class: "btn ghost small", onclick: () => pickTool() }, icon("grid"), "Pick a different tool"));
  const pickTool = () => sheet("Use a tool", (close) => {
    const order = env.env === "research" ? "Research" : env.env === "business" ? "Business" : env.env === "student" ? "Learning" : "";
    const groups = [...P.PERSONA_GROUPS].sort((a, b) => (b === order) - (a === order));
    const q = h("input", { class: "input", type: "search", placeholder: "Search tools: invoice, viva, flashcards…", "aria-label": "Search tools" });
    const box = h("div", { class: "ch-pk" });
    const paintTools = () => {
      const t = q.value.trim().toLowerCase();
      box.replaceChildren(...groups.map((g) => {
        const list = P.PERSONAS.filter((x) => x.group === g && (!t || `${x.name} ${x.blurb} ${x.group}`.toLowerCase().includes(t)));
        const need = P.PERSONA_ENV[g], locked = !!need && !envOk(need);
        return list.length ? h("section", null, h("h4", null, g, locked ? h("span", { class: "ch-pk-lock" }, icon("lock"), need === "research" ? " Research plan" : " Business plan") : null), h("div", { class: "ch-pk-grid" }, list.map((x) => h("button", { type: "button", class: "ch-pk-tool" + (convo.persona === x.id ? " on" : "") + (locked ? " locked" : ""), "aria-disabled": locked ? "true" : null, onclick: () => { if (locked) { lockedTool(need); return; } close(); setTool(x.id); } },
          h("span", { class: "ch-pk-ic" }, icon(locked ? "lock" : x.icon)), h("b", null, x.name), h("small", null, x.blurb))))) : null;
      }).filter(Boolean));
      if (!box.children.length) box.append(h("p", { class: "muted center" }, "No tool matches that."));
    };
    q.addEventListener("input", paintTools); paintTools();
    return h("div", { class: "stack ch-pk-wrap" },
      h("p", { class: "muted small" }, "Pick one and Simrah becomes it: she answers exactly as that tool would, right here in the chat, until you turn it off."),
      convo.persona ? h("button", { type: "button", class: "btn ghost small", onclick: () => { close(); setTool(""); } }, icon("x"), "Turn the tool off (Simrah chooses again)") : null,
      q, box);
  }, { cls: "ch-sheet" });
  // v2.45 a new chat is a clean page: earlier chats are in the menu, not repeated here.
  const empty = () => {
    const tool = convo.persona && P.personaById(convo.persona);
    if (tool) return h("div", { class: "ch-empty" }, personaCard(tool));
    if (coding) return Dev.emptyEl({ fill });
    return h("div", { class: "ch-empty" },
      h("div", { class: "ch-hero" }, portrait({ size: 96, env: env.env })),
      h("h1", null, `${greeting()}${first ? `, ${first}` : ""}`), h("p", null, "What can I do for you today?"),
      env.env ? null : N.todayEl({ send: (t) => { input.value = t; fit(); send(); } }), // v2.72 the Today card (Simrah Next)
      env.env === "business" ? h("nav", { class: "ch-now", "aria-label": "Your shop" }, [["store", "Open the till", "/business/till"], ["book", "Debt book", "/business/ledger"], ["chart", "Today's money", "/business/daylog"]].map(([ic, t, href]) => h("a", { href, "data-link": "" }, icon(ic), h("span", null, t)))) : null, // v2.96
      h("div", { class: "ch-ideas", style: { marginTop: "10px" } }, h("a", { class: "btn soft small", href: "/projects", "data-link": "" }, icon("folder"), "Open Projects")),
      ideasEl(SUGGEST[env.env] || SUGGEST[""]));
  };
  // v2.90.4 the starter ideas are tucked behind one small chip (remembered), so the empty chat stays calm
  function ideasEl(items) {
    let open = false; try { open = localStorage.getItem("simrah.chat.ideas") === "1"; } catch { /* private mode */ }
    const row = h("div", { class: "ch-ideas-row", hidden: !open }, items.map(([ic, t]) => h("button", { type: "button", onclick: () => { input.value = t; fit(); send(); } }, icon(ic), h("span", null, t))));
    const tog = h("button", { type: "button", class: "ch-ideas-tog", "aria-expanded": String(open), onclick: () => { open = !open; row.hidden = !open; tog.setAttribute("aria-expanded", String(open)); try { localStorage.setItem("simrah.chat.ideas", open ? "1" : "0"); } catch { /* ignore */ } } }, icon("sparkle"), h("span", null, "Ideas"), icon("down"));
    const by = productOf(state.config.company, { cls: "ch-by", size: 128 }); by.hidden = !open; tog.addEventListener("click", () => { by.hidden = !open; }); // the badge appears with the ideas, so the empty chat stays calm
    return h("div", { class: "ch-ideas" }, tog, row, by);
  }
  const ago = (t) => { const s = (Date.now() - t) / 1000; return s < 3600 ? `${Math.max(1, Math.round(s / 60))} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" }); };
  // Follow the newest words only while the reader is at the bottom; reading further up is never interrupted.
  let atBottom = true;
  const jump = h("button", { class: "ch-jump", type: "button", "aria-label": "Jump to the latest message", hidden: true, onclick: () => { list.scrollTo({ top: list.scrollHeight, behavior: "smooth" }); } }, icon("arrowDown"));
  let autoUntil = 0; // our own scrolling isn't the reader scrolling away
  list.addEventListener("scroll", () => { const near = list.scrollHeight - list.scrollTop - list.clientHeight < 80; if (Date.now() < autoUntil && !near) return; atBottom = near; jump.hidden = atBottom; }, { passive: true });
  const toBottom = (force = false) => requestAnimationFrame(() => { if (force) atBottom = true; if (!atBottom) return; autoUntil = Date.now() + 300;
    // v3.4 help for someone in danger is read from its first line, so a long one is shown from the top
    const last = [...list.querySelectorAll(".ch-msg")].pop(), help = last?.querySelector(".ch-urgent"), top = help && last.offsetHeight > list.clientHeight - 90 ? list.scrollTop + help.getBoundingClientRect().top - list.getBoundingClientRect().top - 56 : list.scrollHeight;
    list.scrollTo({ top, behavior: "instant" }); jump.hidden = true; });
  const nodes = new Map();
  const draw = () => {
    if (gone) { if (isShown()) screen.draw(); return; }
    nodes.clear();
    const els = convo.messages.length ? convo.messages.map((m, i) => { const el = bubble(m, i); nodes.set(m, el); return el; }) : [empty()];
list.replaceChildren(...els); toBottom(true); fit(); drawNet(); drawProj?.(); drawCodeProject?.(); drawPersona(); if (coding) drawModes?.();
  };
  redraw = draw;
  redrawMsg = (m) => { const el = nodes.get(m); if (!el || !convo.messages.includes(m)) return; const nu = bubble(m, convo.messages.indexOf(m)); nu.classList?.add("ch-still"); el.replaceWith(nu); nodes.set(m, nu); toBottom(); fit(); drawNet(); };
  screen = { own, id: convo.id, draw, fit, queue: () => drawQueue() };
  // v2.97 another chat is another visit, so what is running here stays here, and Back returns to the chat before.
  const openConvo = (c) => { if (c.id === convo.id) return; setOpen(envOverride, c.id); go(envOverride ? base : urlFor(c.id), { replace: !!envOverride }); };
  const newChat = ({ replace = false } = {}) => { if (!convo.messages.length && !desk.working && !replace) { input.focus(); return; } startFresh = true; setOpen(envOverride, ""); go(base, { replace: replace || !!envOverride }); };
  const forgetChat = async (id) => { deleted.add(id); const d = desks.get(id); if (d) { d.queue = []; d.convo.messages.forEach((m) => lives.get(m)?.abort()); } keepDraft(envOverride, id, ""); await C.del(id); };
  const editMsg = async (m) => {
    if (desk.working || streaming()) return toast("Wait for Simrah to finish, or tap stop.");
    const i = convo.messages.indexOf(m), after = convo.messages.length - i - 1;
    if (after > 2 && !(await confirmDialog("Edit this message?", "Simrah's answers after it are removed, and she answers your edited message.", "Edit", false))) return;
    convo.messages.splice(i); input.value = m.content; fit(); input.focus(); await saveSoon(); draw();
  };

  /* v2.38 files stay with the conversation: what you sent and what Simrah made, so "convert it to PDF" just works */
  const remember = (fl, from) => { convo.files = [...(convo.files || []), ...fl.map((f) => ({ name: f.name, kind: f.kind || kindOf({ name: f.name, type: (f.blob || f.file)?.type || "" }), blob: f.blob || f.file, from, ts: Date.now() }))].filter((x) => x.blob).slice(-8); };
  const lastFiles = () => { const fl = convo.files || []; if (!fl.length) return []; const t = fl[fl.length - 1].ts; return fl.filter((x) => x.ts === t).map((x) => ({ name: x.name, kind: x.kind, file: x.blob instanceof File ? x.blob : new File([x.blob], x.name, { type: x.blob.type }) })); };
  const refersBack = (t) => /\b(it|this|that|them|these|those|same|again|the (image|photo|picture|pic|file|document|doc|pdf|scan|receipt|page)s?)\b/i.test(t);
  const TIER = { image: 1, pdfsmall: 1, compress: 1, convert: 1, scan: 1, sheet: 1, write: 1, slides: 1, pdf: 2, word: 2, docs: 2, docedit: 2, deck: 3 };
  const allowed = (op) => { const need = TIER[op] || 1, have = server.plan?.tools ?? 3; return need <= have ? null : `That tool comes with a Simrah pass.${server.plan?.billing ? "" : " Ask your administrator."}`; };
  const BG = new Set(["sheet", "write", "slides", "scan", "letter"]);
  /** Simrah's last real answer (what "build it", "put that in Word" point to). */
  const prevAnswer = () => [...convo.messages].reverse().find((m) => m.role === "assistant" && m.status === "done" && m.content && m.content.length > 60 && (m.ai || !m.office));

  /* sending */
  // v2.51.1 a message queue: while Simrah is still answering, new messages wait in line (shown above the box, where
  // they can be edited or removed) and go one after another, in order, as soon as she finishes.
  const send = (text = input.value.trim(), opts = {}) => {
    if (reading.length) { held = [text, opts]; toast("Your file is still being read. The message goes as soon as it is ready."); return; } // v3.6
    if (!text && !attach.length) return; if (note.single()) opts = { ...opts, one: true }; note.clear();
    const files = attach; attach = []; input.value = ""; hints.hidden = true; clearTimeout(draftT); keepDraft(envOverride, convo.id, ""); keepDraft(envOverride, "", ""); fit(); drawChips();
    if (desk.working) { desk.queue.push({ id: ++desk.seq, text, files, opts }); haptic(); drawQueue(); return; }
    run({ text, files, opts });
  };
  /** Marks this chat as busy while `fn` runs, then sends what is waiting. It carries on when the chat is left. */
  const busyWith = async (fn) => {
    desk.working = true; desk.convo = convo; desks.set(convo.id, desk); fit();
    try { await fn(); } catch (e) { console.error("[chat]", e); }
    const next = desk.queue.shift(); drawQueue();
    if (next) { setTimeout(() => run(next), 250); return; }
    desk.working = false; desks.delete(convo.id); fit();
    if (gone && !isShown() && !deleted.has(convo.id) && convo.messages.at(-1)?.status === "done") toast(`Simrah has answered in "${String(convo.title || "your chat").slice(0, 40)}".`);
  };
  const run = (job) => busyWith(() => sendOne(job.text, job.opts, job.files));
  /** v3.0 The analyst (js/work/analyst.js). True when it answered; false leaves the message to the rest of the chat. */
  const analyst = async (text, files, bot, opts) => {
    if (server.analystInChat === false) return false; // Administration → Apps and features
    if (opts.ai || (convo.persona && P.personaById(convo.persona))) return false;
    const offline = navigator.onLine === false || server.ai === false, A = await import("../work/analyst.js").catch(() => null); if (!A) return false;
    let q = text, list = files, want = A.wantsFiles(text), rows = null, again = false, last0 = "";
    if (files.length) {
      if (!A.forAnalyst(text, files)) return false;
      const r = route(text, { attachments: files, env: env.env }), op = r?.kind === "file" ? r.op : "";
      if (["fillsheet", "docedit", "word", "pdfsmall"].includes(op) || (op === "pdf" && /\bpdf\b/i.test(text)) || (op === "docs" && /\b(sign|signature|edit|open in docs)\b/i.test(text))) return false;
    } else {
      const got = text.length > 40 ? A.pasted(text) : null;
      if (got) { rows = got.rows; q = got.words; if (q && !A.forAnalyst(q, [{ name: "pasted.csv" }])) return false; }
      else { // "make the presentation", "now by branch", "forecast the next 6 months": the table worked on a moment ago
        const last = convo.messages.filter((m) => m.role === "assistant" && m !== bot && m.status === "done").slice(-3).reverse().find((m) => m.analysis); if (!last) return false;
        const files2 = (convo.files || []).filter((x) => x.from !== "simrah" && last.analysis.names.includes(x.name)); rows = last.analysis.rows || null; if (!files2.length && !rows) return false;
        list = files2.map((x) => ({ name: x.name, file: x.blob })); again = true; last0 = last.analysis.q || "";
        if ((want.slides || want.report || want.sheet) && text.length < 90 && !/\b(by|per|forecast|compare|next|only|for each)\b/i.test(text)) q = last.analysis.q; else if (!A.forAnalyst(text, [{ name: "again.csv" }])) return false;
      }
    }
    // several jobs in one message, some of them not about the table: the job engine sorts them out when there is a connection
    if (canJobs() && !opts.one && !offline && severalJobs(text).length && text.split(/\n+/).filter((l) => l.trim().length > 3).some((l) => !rows && !A.forAnalyst(l, list) )) return false;
    const say = (t) => { bot.say = t; paint(bot); };
    try {
      const R = await A.analyse({ text: q, files: list, rows, sure: !!q && (again || !offline) && q === text, before: again ? last0 : "", say, width: Math.min(620, Math.max(360, (main.clientWidth || 420) - 90)) }); if (!R) { bot.say = ""; return false; }
      const kinds = new Set(R.W.items.map((x) => x.kind));
      let made = { files: [], office: null }; if ((want.slides || want.report || want.sheet) && !allowed("sheet")) made = await A.makeFiles(R, want, { by: String(state.user?.name || ""), say });
      const names = made.files.map((f) => ({ pptx: "PowerPoint presentation", docx: "Word report", xlsx: "Excel workbook" }[f.name.split(".").pop()]));
      Object.assign(bot, { status: "done", say: "", route: "tool", tool: true, engine: true, files: made.files, office: made.office,
        content: `${names.length ? `Your ${names.join(" and ").replace(/ and (?=.* and )/g, ", ")} ${names.length > 1 ? "are" : "is"} ready below.\n\n` : ""}${R.md}`,
        analysis: { q: R.q || q, names: list.map((f) => f.name), ...(rows ? { rows: rows.slice(0, 2000) } : {}) },
        actions: ["reconcile", "statement", "trial", "sample", "ageing", "cash"].some((k) => kinds.has(k)) ? [{ label: "Audit House", path: "/audit" }] : [],
        ...(server.ai !== false && navigator.onLine !== false && list.length ? { deeper: { q: text || "Review this document in depth: what it is, the key points, anything unusual or risky, and what I should do next.", names: list.map((f) => f.name) } } : {}),
        followups: [...(want.slides ? [] : ["Make the presentation"]), ...(want.report ? [] : ["Make the Word report"]), ...(want.sheet ? [] : ["Put it in Excel"]), ...(kinds.has("forecast") || !R.W.table.cols.some((c) => c.type === "date") ? [] : ["Forecast the next 6 months"]), ...([...kinds].some((k) => ["repeats", "journal"].includes(k)) ? [] : ["Find anything suspicious"])].slice(0, 4) });
      return true;
    } catch (e) { bot.say = ""; if (!files.length || !offline) { console.warn("[analyst]", e); return false; } fail2(bot, e); return true; }
  };
  const fail2 = (bot, e) => Object.assign(bot, { status: "error", content: e.message || "That didn't work.", files: [] });
  const sendOne = async (text, opts = {}, sent = []) => {
    stopSpeaking(); haptic();
    let files = sent;
    const userMsg = { role: "user", content: text, files: files.map((f) => f.name), ts: Date.now(), reqId: `${convo.id}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}` };
    convo.messages.push(userMsg);
    if (convo.title === "New chat" && text) { convo.title = text.slice(0, 48); convo.autoTitle = true; }
    pin();
    if (files.length) remember(files, "you");
    // v2.41.2 urgent health or safety words: what to do right now comes first, from the phone (even offline)
    const danger = text ? inDanger(text) : "", speech = danger ? tongueOf(text) || readPrefs().lang || "en" : "";
    const urgent = text && !danger ? emergencyReasons(text) : [];
    const bot = { role: "assistant", content: "", status: "thinking", ts: Date.now(), ...(danger ? { care: danger, urgent: careText(danger, speech) } : urgent.length ? { urgent: `**This sounds urgent (${urgent.join(", ")}).**\n\n${emergencyAdvice(urgent).map((x) => `- ${x}`).join("\n")}` } : {}) };
    convo.messages.push(bot); atBottom = true; draw();
    const done = async () => { if (bot.files?.length) remember(bot.files, "simrah"); await saveSoon(); draw(); haptic(5); };
    const fail = (e) => Object.assign(bot, { status: "error", content: e.message || "That didn't work.", redo: text, files: [] });

    // v3.4 someone may be in danger now: the help lines are already on the screen; the AI, when it can be used, answers at once and nothing else does
    if (danger) {
      if (navigator.onLine !== false && server.ai !== false && !aiOnTap()) { Object.assign(bot, { route: "ai", forceAi: true }); await askAi(convo, bot); if (bot.status === "done") { draw(); return done(); } }
      Object.assign(bot, { status: "done", tool: true, own: "talk", ai: false, content: stayText(speech), followups: [], actions: [], redo: "", say: "", live: false, upgrade: false }); return done();
    }

// v3.15 an uploaded project stays open across turns: requests go to the project agent, or a download request builds the ZIP.
    if (convo.codeProject?.id && !envOverride) {
      if (wantsProjectDownload(text)) {
        bot.say = "Preparing your project ZIP…"; paint(bot);
        try {
          const f = await downloadCodeProject(bot);
          Object.assign(bot, { status: "done", tool: true, files: [f], content: `Here's your latest project ZIP, **${f.name}** (${f.blob.size > 1048576 ? `${(f.blob.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(f.blob.size / 1024))} KB`}). It was made just now from version ${convo.codeProject.version || "latest"} of the saved project, with secrets left out.`, followups: [] });
        } catch (e) { fail(e); }
        return done();
      }
      if (files.length) { bot.say = "Reading your files…"; paint(bot); userMsg.aiAttach = await withScans(files, await aiAttachments(files)); }
      Object.assign(bot, { route: "work", unrestricted: unrOn(), work: { tasks: [], stats: null, unrestricted: unrOn() } });
      await askAi(convo, bot); await buildWorkFiles(bot); draw();
      if (bot.status === "pending") scheduleRetry();
      return done();
    }

    // v3.14 developer commands (/files, /diff, /undo …) are answered from the project on this device, with no AI.
    if (coding && !files.length && text.startsWith("/")) {
      stopSimcodeNow(); // a hidden studio still holding the old files must not save over the command
      const out = Dev.runCommand(text);
      if (out !== null) { Object.assign(bot, { status: "done", tool: true, ai: false, codingAgent: true, content: out, followups: [], actions: [], say: "", live: false }); draw(); drawModes(); return done(); }
    }

    // Administrator-enabled Coding Agent mode routes code requests through the guarded plugin and skill runner.
    if (prefs.codingAgent && server.codingAgent && !envOverride && (text || files.length)) {
      if (files.length) { bot.say = "Reading your files…"; paint(bot); userMsg.aiAttach = await withScans(files, await aiAttachments(files)); }
      Object.assign(bot, { route: "work", codingAgent: true, unrestricted: unrOn(), work: { tasks: [], stats: null, unrestricted: unrOn() } });
      await askAi(convo, bot); await buildWorkFiles(bot); draw();
      if (bot.status === "pending") scheduleRetry();
      return done();
    }

    // v3.0 a table was attached (or typed), or the message is about the one just worked on: the built-in engines of Insight
    // Studio and Audit House answer it here with no AI and with no connection.
    if (await analyst(text, files, bot, opts)) { api.post("/api/chat/tool", { id: "analyst" }, { noOffline: true }).catch(() => {}); return done(); }

    // v3.4 the names, dates or places still missing from the document she has just written
    if (text && !files.length && !opts.ai) { const filled = await fillDocument(text, convo.messages.slice(0, -2)).catch(() => null); if (filled) { Object.assign(bot, { status: "done", tool: true, ...filled }); return done(); } }

    // v3.6 several jobs in one message (a list, one job a line, or clearly separate jobs in a sentence): done side by side.
    // Writing on an attached document is one job, done by the phone with Simrah's eyes.
    const writeOnDoc = files.length && route(text, { attachments: files, env: env.env })?.op === "docedit";
    const jobs = canJobs() && text && !opts.one && !opts.ai && !writeOnDoc ? severalJobs(text) : [];
    if (jobs.length && navigator.onLine === false && !files.length) {
      const r = await phoneJobs(jobs, { user: state.user, pack: loadPack(uid()), show: (w) => { bot.work = w; paint(bot); } });
      if (r) { Object.assign(bot, { status: "done", tool: true, offline: true, say: "", live: false, ...r }); return done(); } bot.work = null;
    }
    if (jobs.length && navigator.onLine !== false) {
      bot.say = files.length ? "Reading your files…" : ""; paint(bot);
      userMsg.aiAttach = await withScans(files, await aiAttachments(files));
      Object.assign(bot, { route: "work", unrestricted: unrOn(), work: { tasks: [], stats: null, unrestricted: unrOn() } });
      await askAi(convo, bot); await buildWorkFiles(bot); draw();
      if (bot.status === "pending") scheduleRetry();
      return done();
    }
    // v2.73 a tool the person picked: no routing to other tools; Simrah answers AS that tool, in its format
    if (convo.persona && P.personaById(convo.persona) && navigator.onLine !== false && !writeOnDoc && (text || files.length)) {
      if (files.length) { bot.say = "Reading your files…"; paint(bot); userMsg.aiAttach = await aiAttachments(files); }
      Object.assign(bot, { route: "ai", forceAi: true, persona: convo.persona }); if (unrOn()) bot.unrestricted = true;
      await askAi(convo, bot); draw();
      if (bot.status === "pending") scheduleRetry();
      await afterAnswer(bot, text, null);
      return done();
    }
    // 0. what Simrah remembers, straight from the phone
    if (!files.length && /^(what do you (remember|know) about me|what have you (remembered|saved|learnt|learned)( about me)?|show (me )?(my|your) memor(y|ies))\??$/i.test(text)) {
      try { const items = (await api.get("/api/chat/memory")).items || []; Object.assign(bot, { status: "done", tool: true, content: items.length ? `Here's what I remember about you:\n\n${items.slice(0, 30).map((m) => `- ${m.text}`).join("\n")}\n\nYou can delete any of it in chat settings → What Simrah remembers.` : "I haven't saved anything about you yet. Tell me things like how you like answers or what you do, and I'll remember them.", actions: [] }); }
      catch (e) { const o = offlineAnswer(text, loadPack(uid())); if (o) Object.assign(bot, { status: "done", tool: true, offline: true, content: `${o.md}\n\n*Saved on your phone; you're offline.*` }); else fail(e); }
      return done();
    }
    /** v3.4 her own answer. `loose`: the AI can't be used, so a close match is better than nothing. */
    const mine = async ({ loose = false } = {}) => {
      if (opts.ai || files.length || convo.persona || unrOn() || /^\s*(remind|set (a|an|my) (alarm|reminder)|translate)\b/i.test(text) || !loose && /\b(recipe|how (do (i|you)|to|can i) (cook|bake|fry|prepare))\b/i.test(text)) return false; // a recipe: the kitchen has the full one
      const lang = readPrefs().lang, before = [...convo.messages].reverse().find((m) => m.role === "user" && m !== userMsg)?.content || "";
      try {
        const a = await Mind.own(text, { pack: loadPack(uid()), prev: before, relaxed: loose, first, reasonOnly: !loose && (env.env === "research" || (!!lang && lang !== "en")) }); if (!a) return false;
        delete userMsg.aiAttach; if (a.how === "near") Mind.note("gap", { q: text }); else Mind.note("own", { id: a.id });
        Object.assign(bot, { status: "done", tool: true, own: /^reasoning/.test(a.how) ? "worked" : /^(greeting|app|joke|riddle|quote)$/.test(a.how) ? "talk" : a.how === "admin" ? "taught" : "knows", mindId: a.id || "", askAi: server.ai !== false && !/^(greeting|app|joke|riddle|quote)$/.test(a.how), content: a.md, actions: a.actions || [], followups: a.followups || [], live: false, say: "" });
        if (a.auto && a.actions?.[0]) setTimeout(() => { if (!gone) go(a.actions[0].path); }, 450);
        return true;
      } catch (e) { console.warn("[mind]", e); return false; }
    };
    // 0b. v2.41 more on the phone, free: greetings and small talk, money and date sums, rewrites, drafts, slides from notes
    if (!files.length && !opts.ai) {
      const done0 = (o) => { Object.assign(bot, { status: "done", tool: true, ...o }); api.post("/api/chat/tool", { id: o.id || "local" }, { noOffline: true }).catch(() => {}); return done(); };
      const st = smallTalk(text, { first, env: env.env });
      if (st) return done0({ content: st.md, followups: st.followups || [], id: "smalltalk" });
      const wf = whereFiles(text);
      if (wf) return done0({ content: wf.md, actions: [{ label: "Open Simrah Docs", path: "/docs" }], id: "where-files" });
      const research = env.env === "research";
      const plain = research || opts.ai || convo.persona || unrOn() || /^\s*(?:remind|set|translate|how|what|why|who|when|where|which|should|is|are|does|explain|define)\b/i.test(text), dd = plain ? null : draftDoc(text);
      // v3.4 she writes the whole document from the facts given. With the AI at hand she still does what needs only the facts.
      const alone = navigator.onLine === false || server.ai === false || aiOnTap(), od = plain ? null : await ownDocument(text, { user: state.user, own: !!dd || alone, bills: alone || envOk("business") }).catch(() => null);
      if (od) {
        const block = allowed(od.kind === "deck" ? "slides" : od.kind === "sheet" ? "sheet" : "write"); if (block && od.kind !== "text") { Object.assign(bot, { status: "done", content: block }); return done(); }
        try { return done0({ ...(await saveDocument(od)), askAi: server.ai !== false && navigator.onLine !== false, id: "document" }); } catch (e) { fail(e); return done(); }
      }
      if (dd) {
        const block = allowed("write"); if (block) { Object.assign(bot, { status: "done", content: block }); return done(); }
        try { const O = await import("../docs/office.js"), { mdToHtml } = await import("../docs/officeio.js"), { fillIn } = await import("../docs/author.js"), { writer } = await import("../docs/drafted.js"); dd.md = fillIn(dd.md, { who: writer(state.user) }); const f = await O.createOfficeFile("write", { title: dd.title, html: mdToHtml(dd.md) }); return done0({ content: `Here's your **${dd.title.toLowerCase()}**. ${dd.say}\n\n${dd.md.length < 1800 ? dd.md : `${dd.md.slice(0, 1200)}…`}`, office: { id: f.id, kind: f.kind, title: f.title }, askAi: true, id: "draft" }); } catch (e) { fail(e); return done(); }
      }
      // v3.4 Simrah's own mind: she works sums and problems out step by step, and answers what she knows or was taught
      if (await mine()) return done();
      const mm = moreMath(text);
      if (mm) return done0({ content: mm, id: "sums" });
      // v2.42.6 equations, derivatives, units, matrices, statistics: Simrah's maths engine (math.js) on the phone
      // v2.42.6 reminders and date questions (chrono-node): a calendar file with its own alarm, or the date worked out
      // v2.81 data saver on and a picture asked for: small, free pictures from Wikimedia Commons (with credit) instead
      // of a generated image or a refusal. "Draw the diagram" takes its subject from the conversation.
      if (navigator.onLine !== false && state.user && wantsPicture(text) && (lowData() || N.prefs?.().lite)) {
        try {
          const q = pictureTopic(text, [...convo.messages].reverse().find((m) => m.role === "user" && m.content && m.content !== text && !wantsPicture(m.content))?.content || prevAnswer()?.content?.split("\n")[0] || "");
          if (q) {
            bot.say = "Finding free pictures…"; paint(bot);
            const { items = [] } = await api.get(`/api/chat/free-pictures?q=${encodeURIComponent(q)}`);
            bot.say = "";
            if (items.length) return done0({ content: `Data saver is on, so instead of drawing a new image I found **free pictures of ${q}** (small, from Wikimedia Commons). Tap one to open it full size.`, pics: items, id: "free-pictures", actions: [{ label: "Make my own image instead", path: `/image-studio?prompt=${encodeURIComponent(q)}` }] });
          }
        } catch { bot.say = ""; /* the AI answers */ }
      }
      // v2.81 reminders that really arrive: kept on the server and sent as a notification at the time. "Adjust the time
      // to 7:30" moves the last one. Offline (or signed out) the phone's calendar file below is the fallback.
      if (navigator.onLine !== false && state.user) {
        try {
          const R = await import("../chat/remind.js");
          const got = R.listAsk(text) ? await R.listReminders(api) : R.adjustAsk(text) && R.lastReminder() ? await R.moveReminder(api, text) : R.isReminder(text) ? await R.setReminder(api, text) : null;
          if (got) return done0({ content: got.md, id: "reminder", actions: got.pushKey && !got.push ? [{ label: "Turn on notifications", push: got.pushKey }] : [] });
        } catch (e) { if (e?.status && e.status < 500) return done0({ content: e.message, id: "reminder" }); }
      }
      try { const W = await import("../chat/when.js"); if (W.mayBeWhen(text) && !(await N.claimsRoutine(text))) { const w = await W.whenAnswer(text); if (w) return done0({ content: w.md, id: w.kind === "remind" ? "reminder" : "dates", files: w.ics ? [{ name: w.file, blob: new Blob([w.ics], { type: "text/calendar" }) }] : [] }); } } catch { /* the AI answers */ }
      try { const MS = await import("../chat/mathsolve.js"); if (MS.looksMath(text)) { const ms = await MS.solveMath(text); if (ms) return done0({ content: ms.md, id: "maths", followups: ms.kind === "equation" ? ["Explain each step", "Give me a similar one to practise"] : [] }); } } catch { /* the AI answers */ }
      // Research writing, slides and paper work go to the research agent (it has the research tools and the project).
      const rw = research ? null : rewrite(text);
      if (rw) return done0({ content: `${rw.say ? `*${rw.say}*\n\n` : ""}${rw.md}`, askAi: true, id: "rewrite" });
      const deck = research ? null : notesToSlides(text);
      if (deck) {
        const block = allowed("slides"); if (block) { Object.assign(bot, { status: "done", content: block }); return done(); }
        try { const O = await import("../docs/office.js"); const f = await O.createOfficeFile("slides", { title: deck.topic, deck: { theme: deck.theme, slides: deck.slides } }); return done0({ content: `Your presentation **${f.title}** is ready: ${deck.slides.length} slides made from your notes, with speaker notes.`, office: { id: f.id, kind: f.kind, title: f.title }, askAi: true, id: "slides-notes" }); } catch (e) { fail(e); return done(); }
      }
    }
    // v2.56 "convert ppt to PDF" on a file Simrah made in this chat: the phone converts it, the AI isn't asked
    const ca = !files.length ? (await import("../chat/docOut.js")).convertAsk(text) : null;
    if (ca) {
      const card = [...convo.messages].reverse().find((m) => m.office && (!ca.from || m.office.kind === ca.from));
      const lastBot = [...convo.messages].reverse().find((m) => m.role === "assistant" && m !== bot && m.status === "done");
      if (card && (ca.from || lastBot === card || lastBot?.office)) {
        bot.route = "tool"; bot.say = "Converting…"; paint(bot);
        try { const r = await (await import("../chat/docOut.js")).convertOffice(card.office, ca.to); if (r) { Object.assign(bot, { status: "done", tool: true, content: r.said, files: [{ name: r.name, blob: r.blob }] }); return done(); } } catch (e) { fail(e); return done(); }
        bot.say = "";
      }
    }
    // 1. a file from Simrah's previous answer: "build the slides", "give me the PowerPoint", "put that in Word"
    const prevKind = !files.length ? buildFromPrevious(text) : null, prev = prevKind ? prevAnswer() : null;
    if (prevKind && prev) {
      const block = allowed(prevKind === "deck" ? "slides" : prevKind === "sheet" ? "sheet" : "write");
      if (block) { Object.assign(bot, { status: "done", content: block }); return done(); }
      bot.route = "tool"; bot.say = { deck: "Building your slides…", doc: "Making your Word document…", sheet: "Making your spreadsheet…" }[prevKind]; paint(bot);
      try { if (await fromAnswer(prevKind, prev, bot, { detail: prevKind === "deck" && wantsDetail(text) ? text : false })) return done(); } catch (e) { fail(e); return done(); }
      bot.say = ""; // nothing file-like in the last answer: let the AI write it
    }
    // 2. a new file about a topic is written by Simrah's AI (she makes the file herself)
    const asked = !files.length ? makeRequest(text) : null;
    // v2.42.1 offline: a deck about a topic is outlined by Simrah's slide brain on the phone (the AI can redo it later)
    if (asked?.kind === "deck" && navigator.onLine === false && env.env !== "research" && !allowed("slides")) {
      try {
        const S = await import("../docs/slidesbrain.js"), O = await import("../docs/office.js"), d = S.buildDeck(text);
        const f = await O.createOfficeFile("slides", { title: d.topic, deck: { theme: d.theme, slides: d.slides } });
        Object.assign(bot, { status: "done", tool: true, offline: true, askAi: true, content: `You're offline, so I outlined **${f.title}** on your phone: ${d.slides.length} slides with a structure and speaker notes for you to fill in. When you're back online, tap *Ask Simrah's AI* and I'll write the full content.`, office: { id: f.id, kind: f.kind, title: f.title } });
        return done();
      } catch { /* fall through: it waits for the connection */ }
    }
    let r = asked ? null : route(text, { attachments: files, env: env.env, isStudent: env.env === "student" });
    // v2.61 a correction to the document Simrah just wrote on: redo it from the original, never on top of the edited copy
    if (!asked && !files.length) {
      const prevEdit = [...convo.messages].reverse().find((m) => m.role === "assistant" && m.status === "done");
      const de = prevEdit?.docedit, byName = (n) => (convo.files || []).find((x) => x.name === n && x.blob && x.from !== "simrah");
      if (de && byName(de.target) && /\b(move|shift|nudge|raise|lower|higher|smaller|bigger|larger|thinner|thicker|darker|lighter|redo|try again|align|remove|without|use (black|blue|red|green)|in (black|blue) ink|put (it|the \w+) (on|in|at|under|beside|next))\b/i.test(text) && !/^\s*(thanks|thank you|ok(ay)?|great|perfect|nice|good|cool)\b/i.test(text)) {
        const asFile = (x) => ({ name: x.name, kind: x.kind, file: x.blob instanceof File ? x.blob : new File([x.blob], x.name, { type: x.blob.type }) });
        const got = [de.target, ...(de.assets || [])].map(byName).filter(Boolean).map(asFile);
        files = got; r = { kind: "file", op: "docedit", args: { target: 0, assets: got.slice(1).map((_, i) => i + 1), instruction: de.instruction, prior: de.ops, fix: text }, say: "Redoing it from your original…" };
      }
    }
    // Nothing attached, but the request is about the last file ("convert it to PDF", "make the same photo smaller").
    let reused = false;
    if (!asked && !files.length && convo.files?.length) {
      const prevF = lastFiles(), rr = route(text, { attachments: prevF, env: env.env });
      const fileOp = rr?.kind === "file" && (rr.op !== "docs" || refersBack(text)) && r?.kind !== "answer";
      if (fileOp || (!r && refersBack(text) && !prevKind)) { files = prevF; r = fileOp ? rr : null; reused = true; }
    }
    if (r && r.kind === "open" && r.id === "letter") r = null; // letters are written by Simrah in the chat (then saved as Word)
    // v2.74 tools stay in their workspace: paper search (Research) and invoices (Business) need that workspace or its plan
    if (r && ((r.kind === "papers" && !envOk("research")) || (r.kind === "make" && !envOk("business")))) r = null;
    // The research agent searches and adds papers and opens Research pages itself. v2.81 every other built-in tool
    // (calculator, converters, CV Studio, flashcards, Image Studio…) opens from Research chat as it does in Simrah Chat.
    if (r && env.env === "research" && (r.kind === "papers" || (r.kind === "open" && String(r.path || "").startsWith("/research")))) r = null;
    // 3. the interpreter, only for jobs the phone didn't recognise
    if (!r && !asked && !opts.ai && env.env !== "research" && !files.length && navigator.onLine !== false && server.ai !== false && looksLikeTask(text)) {
      bot.say = "Working out the best way to do this…"; paint(bot);
      const d = await interpret(text, { env: env.env, files: !!convo.files?.length, last: prevAnswer()?.content });
      const handled = await byDecision(d, text, bot).catch((e) => { fail(e); return true; });
      if (handled) return done();
      bot.say = "";
    }
    if (r) {
      const op = r.kind === "file" ? r.op : r.kind === "open" && BG.has(r.id) ? r.id : null, block = op && allowed(op);
      if (block) { Object.assign(bot, { status: "done", content: block, actions: server.plan?.billing ? [{ label: "See plans", path: "/plans" }] : [] }); return done(); }
      api.post("/api/chat/tool", { id: r.id || r.op || "answer" }, { noOffline: true }).catch(() => {});
      bot.route = "tool";
      try {
        if (r.kind === "answer") Object.assign(bot, { status: "done", content: r.md, tool: true });
        else if (r.kind === "make") await makeInvoice(r.data, bot);
        else if (r.kind === "papers") await findPapers(r.q, bot);
        else if (r.kind === "open" && BG.has(r.id)) { bot.say = "Working on it…"; paint(bot); await runBackground(r, text, bot); }
        else if (r.kind === "open") { Object.assign(bot, { status: "done", content: r.say, tool: true, actions: [{ label: "Open", path: r.path }] }); if (r.auto) setTimeout(() => { if (!gone) go(r.path); }, 450); }
        else if (r.kind === "file") { bot.say = (reused ? `Using ${files.map((f) => f.name).join(", ")} from earlier. ` : "") + r.say; paint(bot); await runFileTool(r, files, bot); }
      } catch (e) { fail(e); }
      return done();
    }
    // v2.39 documents are read on the phone first: a summary, key details and answers need no AI.
    // When the AI is needed, it gets only the passages that matter to the question (far fewer tokens).
    let prepared = null;
    // v2.42.5 photos of pages (a letter, a receipt, a notice) are read on the phone when its reader is downloaded: the
    // text is answered from on the phone, or sent to the AI as text instead of a picture (a fraction of the cost).
    // Photos with little writing (people, places, objects) still go to the AI as pictures.
    if (env.env !== "research" && !opts.ai && files.some((f) => f.kind === "image")) {
      try {
        const O = await import("../docs/ocr.js");
        if (O.phoneReaderPossible() && O.phoneReaderReady()) {
          const { decode, toCanvas } = await import("../docs/imaging.js");
          bot.say = "Reading your picture on the phone…"; paint(bot);
          const read = [];
          for (const f of files.filter((x) => x.kind === "image")) { const r = await O.readOnPhone(toCanvas(await decode(f.file), 2000)).catch(() => null); if (r?.good && r.words >= 25) read.push([f, r.text]); }
          bot.say = "";
          if (read.length && (!text || /\b(copy|extract|type (it |this )?out|transcribe|get|give me|read|what does)\b[^.?!]{0,40}\b(text|words|writing|it|this|say|says)\b|^read (it|this|that)\b/i.test(text))) {
            const all = read.map(([f, t]) => (read.length > 1 ? `**${f.name}**\n\n${t}` : t)).join("\n\n---\n\n");
            Object.assign(bot, { status: "done", tool: true, askAi: true, content: `Here's the text from your picture${read.length > 1 ? "s" : ""}, read on your phone:\n\n${all}`, followups: ["Summarise it", "Translate it", "Put it in a Word document"] });
            api.post("/api/chat/tool", { id: "ocr-phone" }, { noOffline: true }).catch(() => {});
            return done();
          }
          for (const [f, t] of read) { f.text = t; f.kind = "page"; } // from here on they are documents (text), not pictures
        }
      } catch { /* the AI looks at the pictures as before */ }
    }
    const docs = files.filter((f) => f.kind !== "image");
    if (docs.length) {
      bot.say = "Reading your file…"; paint(bot);
      const B = await import("../chat/brain.js"), texts = await docTexts(docs), all = texts.map((t) => t.text).join("\n\n");
      // v2.41.2 Research: an instruction about a paper ("review it", "save it", "critique the methods") goes to the research
      // agent with the whole text, so it can save, review, critique or check it with the research tools.
      if (env.env === "research" && text && all.replace(/\s/g, "").length > 40) prepared = texts.filter((t) => t.text.trim()).map((t) => ({ name: t.name, text: t.text }));
      else if (all.replace(/\s/g, "").length > 40) {
        const local = !text || B.wantsAnalysis(text) ? texts.filter((t) => t.text.trim()).map((t) => B.report(t.text, t.name)).join("\n\n---\n\n") : B.answer(all, text);
        if (local) { Object.assign(bot, { status: "done", tool: true, content: local, deeper: { q: text || "Review this document in depth: what it is, the key points, anything unusual or risky, and what I should do next.", names: docs.map((f) => f.name) } }); return done(); }
        prepared = [...texts.map((t) => ({ name: t.name, text: B.relevant(t.text, text, 6000) })), ...(await aiAttachments(files.filter((f) => f.kind === "image")))];
      }
    }
    // 4. the AI: the files' text and pictures go with this one message (and earlier files when the question points back to them)
    if (reused && server.plan && !server.plan.files) { files = []; prepared = null; }
    if (reused && files.length) userMsg.content = `${text}\n\n(About the file from earlier: ${files.map((f) => f.name).join(", ")})`;
    userMsg.aiAttach = prepared || await withScans(files, await aiAttachments(files)); // v3.6 scanned pages are looked at, not read as nothing
    // v2.42.1 offline: answer from the phone's saved pack (memory, dollar rate, saved answers, study notes) before waiting
    const fromPack = () => { if (opts.ai || files.length) return false; const o = offlineAnswer(text, loadPack(uid())); if (!o) return false; delete userMsg.aiAttach; Object.assign(bot, { status: "done", tool: true, offline: o.kind, askAi: true, content: o.md, followups: o.followups || [], live: false, say: "" }); return true; };
    // v2.62 Pocket Simrah: the small model on this phone answers when offline, when the AI is off, or (if chosen) for short questions first
    // v2.64 a common fact question is answered from the checked facts on the phone (no AI, never a guess)
    const fromFacts = () => {
      if (opts.ai || files.length || asked || unrOn()) return false;
      const f = localFact(text); if (!f) return false;
      delete userMsg.aiAttach; Object.assign(bot, { status: "done", tool: true, facts: true, askAi: server.ai !== false, content: f.md, followups: [], live: false, say: "" }); return true;
    };
    if (fromFacts()) return done();
    // v2.90 saved answers are reused only in the same setting: tool, answer language, style and environment
    const ansScope = (() => { const pf = readPrefs(); return [convo.persona || "", pf.lang || "", pf.style || "", convo.env || ""].join("|"); })();
    // v2.65 Islamic questions from the Encyclopedia of Islam on the phone (no AI, no data), with the article one tap away
    // (in English, so not while a tool persona or another answer language is on)
    if (!opts.ai && !files.length && !asked && !unrOn() && !convo.persona && !readPrefs().lang && (env.env === "deen" || /\b(islam|islamic|allah|quran|qur'an|hadith|sunnah|prophet|fiqh|halal|haram|zakat|salah|salat|wudu|fast|ramadan|hajj|umrah|tawhid|madhhab|sharia|shariah|caliph|sahabah|imam|dua|dhikr|seerah|aqidah|tajweed|riba|nikah|janazah|eid)\b/i.test(text))) {
      try {
        const { deenLocalAnswer } = await import("../deen/encyclopedia.js"), a = deenLocalAnswer(text);
        if (a) { delete userMsg.aiAttach; Object.assign(bot, { status: "done", tool: true, enc: true, askAi: server.ai !== false, content: a.md, actions: a.path ? [{ label: "Open in the Encyclopedia", path: a.path }] : [], followups: a.followups || [], live: false, say: "" }); return done(); }
      } catch { /* the encyclopedia didn't load: carry on */ }
    }
    // v2.65 the same question answered before on this phone (Data saver, Offline first, or no connection)
    if (!opts.ai && !files.length && !asked && !unrOn() && phoneFirst()) {
      const hit = recallAnswer(uid(), text, ansScope);
      if (hit) { delete userMsg.aiAttach; Object.assign(bot, { status: "done", tool: true, offline: "saved", askAi: server.ai !== false, content: `${hit.md}\n\n*Saved answer from ${new Date(hit.at).toLocaleDateString()} · no data used.*`, followups: [], live: false, say: "" }); return done(); }
    }
    // v2.64 Simrah Next: the trader's book, routines, payments and local information, before any AI
    if (!opts.ai && !files.length && !asked && N.any()) {
      const a = await N.ask(text);
      if (a) { delete userMsg.aiAttach; N.apply(bot, a); return done(); }
    }
    const fromPocket = async () => {
      if (opts.ai || files.length || asked || unrOn() || !pocketInstalled()) return false;
      if (needsFacts(text)) return false; // names, dates and numbers wait for the AI (or a connection); the small model invents them
      // v2.81 Pocket Simrah answers only when the phone is offline. Online, the tools and the AI answer (they are better).
      const offline = navigator.onLine === false, aiOff = server.ai === false;
      if (!offline && !aiOnTap()) return false; // v2.90 Offline first: the phone answers before any data is spent
      try {
        bot.say = "Thinking on your phone…"; paint(bot);
        const hist = convo.messages.filter((m) => m !== bot && m !== userMsg && m.status === "done" && m.content).slice(-4).map((m) => ({ role: m.role, content: m.content }));
        let fr = 0; const out = await pocketAsk(text, { history: hist, onToken: (t) => { bot.content = t; if (!fr) fr = requestAnimationFrame(() => { fr = 0; paint(bot); }); } }); cancelAnimationFrame(fr);
        delete userMsg.aiAttach; Object.assign(bot, { status: "done", tool: true, offline: offline ? "pocket" : "", pocket: true, askAi: !aiOff, content: out, followups: [], live: false, say: "" }); return true;
      } catch (e) { bot.say = ""; bot.content = ""; toast(`Pocket Simrah couldn\u2019t answer (${String(e?.message || e || "unknown").slice(0, 90)}). Open the Pocket Simrah sheet and press Try it now.`); return false; }
    };
    if ((navigator.onLine === false || server.ai === false || aiOnTap()) && await mine({ loose: true })) return done(); // v3.4
    if (await fromPocket()) return done();
    if (navigator.onLine === false) { if (fromPack()) return done(); Mind.note("gap", { q: text }); Object.assign(bot, { status: "pending" }); await saveSoon(); draw(); scheduleRetry(); return; }
    // v2.65 Offline first: the AI only when the person taps for it
    if (aiOnTap() && !opts.ai && !unrOn() && server.ai !== false) {
      if (fromPack()) return done();
      delete userMsg.aiAttach;
      Object.assign(bot, { status: "done", tool: true, offline: "ontap", askAi: true, content: "Offline first is on, so I didn't spend data on the AI for this one. Tap **Ask the AI instead** below for a full answer (a short one, to save data), or switch modes from the top of the chat.", followups: [], live: false, say: "" });
      return done();
    }
    // v3.4 the AI is off: the server's free sources are asked; if they have nothing she says so, and the question is kept for the administrator
    if (server.ai === false && !files.length) {
      await askAi(convo, bot); if (bot.status !== "error") { draw(); return done(); } Mind.note("gap", { q: text });
      const close = await Mind.close(text, loadPack(uid())).catch(() => []);
      Object.assign(bot, { status: "done", tool: true, own: "gap", ai: false, content: `I don't know this one yet.${Mind.canKeep(text) ? " I've noted the question, without your name, so that I can be taught the answer." : ""}${close.length ? "\n\nThese are the nearest things I do know:" : " Try asking it another way, or ask me for a sum, a definition, a letter, slides or work on a file."}`, followups: close, redo: "", upgrade: false, live: false, say: "" });
      return done();
    }
    bot.route = "ai"; if (opts.ai) bot.forceAi = true; if (unrOn()) bot.unrestricted = true; // v2.59
    await askAi(convo, bot); draw();
    if (bot.status === "done" && bot.ai && !files.length && !bot.unrestricted) rememberAnswer(uid(), text, bot.content, ansScope); // v2.65 reused later for free
    if (bot.status === "pending") { if (fromPack()) return done(); scheduleRetry(); } // the connection dropped on the way
    await afterAnswer(bot, text, asked);
    await done();
  };
  /** After an AI answer: build the file she prepared (deck, document, sheet, picture), or the Word file that was asked for. */
  const afterAnswer = async (bot, text, asked) => {
    if (bot.status !== "done" || !bot.ai || bot.stopped) return;
    const want = bot.do?.tool || (asked && (asked.kind === "deck" ? slidesFromMarkdown(bot.content).slides.length >= 2 : asked.kind === "sheet" ? tableFromMarkdown(bot.content).length >= 2 : true) ? asked.kind : "");
    if (want === "image") { bot.actions = [...(bot.actions || []), { label: "Open Image Studio", path: `/image-studio?prompt=${encodeURIComponent(bot.do?.prompt || text).slice(0, 600)}` }].slice(0, 3); return; }
    if (want === "deck" || want === "doc" || want === "sheet") {
      const block = allowed(want === "deck" ? "slides" : want === "sheet" ? "sheet" : "write");
      if (block) { bot.note = block; return; }
      bot.say = { deck: "Building your slides…", doc: "Making your Word document…", sheet: "Making your spreadsheet…" }[want]; bot.live = true; paint(bot);
      try { await fromAnswer(want, bot, bot, { title: bot.do?.title, theme: bot.do?.theme, attach: true }); }
      catch (e) { bot.note = `I couldn't make the file: ${e.message}`; }
      finally { bot.live = false; bot.say = ""; }
      return;
    }
    await wordIfAsked(text, bot);
  };
  /**
   * v2.41 a file from an answer, on the phone: slides from "Slide 1: …" sections, a Word document from the text, a
   * spreadsheet from its table. `attach` puts the file on the same answer; otherwise `bot` is a new tool answer.
   * Returns false when the answer has nothing of that kind (the caller then asks the AI).
   */
  const fromAnswer = async (kind, src, bot, { title = "", theme = "", attach: same = false, detail = false } = {}) => {
    const O = await import("../docs/office.js");
    const guess = titleFromAnswer(src.content), name = (title || guess || convo.title || "Simrah").replace(/^(new chat)$/i, "Simrah").slice(0, 100); // v2.56 the file is named after the answer, not the first words of the chat
    let f, said;
    if (kind === "deck") {
      let deck = slidesFromMarkdown(src.content);
      if (deck.slides.length < 2 || detail) {
        if (navigator.onLine === false || server.ai === false) { if (deck.slides.length < 2) return false; }
        else {
          // v2.56 "give me the slides in detail" is written out by the AI, not just re-laid-out from the last answer
          bot.say = detail ? "Writing the detailed slides…" : "Planning the slides…"; paint(bot);
          try {
            const d = await api.post("/api/docs/ai", { task: "deck", instruction: (detail ? `${detail} (about: ${guess || name})` : src.content).slice(0, 600), text: src.content.slice(0, 6000), detail: !!detail, lang: "English", from: "chat" });
            if (Array.isArray(d.slides) && d.slides.length) { deck = { title: d.title || guess, slides: d.slides, theme: d.theme }; bot.route = "ai"; }
            else if (deck.slides.length < 2) return false;
          } catch (e) { if (deck.slides.length < 2) throw e; }
        }
      }
      f = await O.createOfficeFile("slides", { title: title || deck.title || guess || deck.slides[0]?.title || name, deck: { theme: theme || deck.theme || "simrah", slides: deck.slides } });
      said = `Your presentation **${f.title}** is ready: ${deck.slides.length} slides${deck.slides.some((s) => s.notes) ? " with speaker notes" : ""}. Open it to edit or present, or download the PowerPoint.`;
    } else if (kind === "sheet") {
      const rows = tableFromMarkdown(src.content);
      if (rows.length < 2) return false;
      f = await O.createOfficeFile("sheet", { title: title || name, sheets: [rowsToSheet(rows)] });
      said = `Your spreadsheet **${f.title}** is ready: ${rows.length - 1} rows${rows.length > 3 ? " with totals" : ""}. Open it to edit, or download the Excel file.`;
    } else {
      const { mdToHtml } = await import("../docs/officeio.js");
      f = await O.createOfficeFile("write", { title: title || name, html: mdToHtml(src.content.replace(/\n*(want me to|would you like me to|shall i)[^\n]*\?\s*$/i, "")) });
      said = `Your Word document **${f.title}** is ready. Open it to edit, or download it.`;
    }
    const office = { id: f.id, kind: f.kind, title: f.title };
    if (same) bot.office = office;
    else Object.assign(bot, { status: "done", tool: true, content: said, office });
    return true;
  };
  /** What the interpreter decided → the phone does it. Returns false when the AI should answer after all. */
  const byDecision = async (d, text, bot) => {
    const a = d?.args || {};
    switch (d?.tool) {
      case "build_previous": { const p = prevAnswer(); if (!p) return false; bot.route = "tool"; return fromAnswer(["deck", "doc", "sheet"].includes(a.kind) ? a.kind : "doc", p, bot, { detail: a.kind === "deck" && wantsDetail(text) ? text : false }); }
      case "budget": bot.route = "tool"; await runBackground({ id: "sheet" }, "monthly budget", bot); return true;
      case "sales_sheet": if (!envOk("business")) return false; bot.route = "tool"; await runBackground({ id: "sheet" }, "sales record", bot); return true;
      case "scan": bot.route = "tool"; await runBackground({ id: "scan" }, text, bot); return true;
      case "invoice": { if (!envOk("business")) return false; const items = (Array.isArray(a.items) ? a.items : []).map((i) => ({ name: String(i?.name || "").slice(0, 80), qty: Number(i?.qty) || 1, price: Number(String(i?.price ?? "").replace(/[^\d.]/g, "")) })).filter((i) => i.name && Number.isFinite(i.price)); bot.route = "tool"; await makeInvoice({ kind: /receipt/i.test(text) ? "Receipt" : /quot/i.test(text) ? "Quotation" : "Invoice", customer: String(a.customer || "Customer").slice(0, 80), items }, bot); return true; }
      case "open": { const path = String(a.path || ""); if (!/^\/[a-z0-9/-]*$/i.test(path)) return false; Object.assign(bot, { status: "done", tool: true, content: "Opening it for you.", actions: [{ label: "Open", path }] }); setTimeout(() => { if (!gone) go(path); }, 450); return true; }
      case "papers": if (!a.q || !envOk("research")) return false; bot.route = "tool"; await findPapers(String(a.q), bot); return true;
      case "remind": { try { const R = await import("../chat/remind.js"); const got = await R.setReminder(api, /\bremind|wake|alert/i.test(text) ? text : `remind me ${a.when || ""} to ${a.text || text}`); if (!got) return false; bot.route = "tool"; Object.assign(bot, { status: "done", tool: true, content: got.md, actions: got.pushKey && !got.push ? [{ label: "Turn on notifications", push: got.pushKey }] : [] }); return true; } catch (e) { if (e?.status && e.status < 500) { Object.assign(bot, { status: "done", tool: true, content: e.message }); return true; } return false; } }
      case "remember": { const fact = String(a.fact || "").trim(); if (fact.length < 3) return false; await api.post("/api/chat/memory", { text: fact }); Object.assign(bot, { status: "done", tool: true, content: "Got it, I'll remember that.", remembered: [fact] }); return true; }
      case "image": Object.assign(bot, { status: "done", tool: true, content: "Image Studio will create it. Each picture shows its price before it's made.", actions: [{ label: "Open Image Studio", path: `/image-studio?prompt=${encodeURIComponent(String(a.prompt || text).slice(0, 300))}` }] }); return true;
      case "compress": case "pdf": case "word": case "convert": {
        const fl = lastFiles(); if (!fl.length) return false;
        bot.route = "tool"; bot.say = `Using ${fl.map((f) => f.name).join(", ")} from earlier…`; paint(bot);
        await runFileTool({ op: d.tool, args: d.tool === "compress" ? { kb: Number(a.kb) || 200 } : d.tool === "convert" ? { type: a.type === "png" ? "image/png" : a.type === "webp" ? "image/webp" : "image/jpeg" } : {} }, fl, bot); return true;
      }
      default: return false; // "ai", "deck", "doc", "sheet", "calc": Simrah's AI answers (and makes the file herself)
    }
  };
  /* v2.38 tools that finish inside the chat: new spreadsheets, documents and presentations (written by Simrah when you
     say what they're about), and the scanner, whose pages come back as a PDF and stay ready for the next request. */
  const runBackground = async (r, text, bot) => {
    const O = await import("../docs/office.js");
    if (r.id === "scan") {
      const { scanPages } = await import("./docs.js"); const pages = await scanPages("document");
      if (!pages.length) { Object.assign(bot, { status: "done", content: "No pages were scanned. Tap Scan again when you're ready." }); return; }
      remember(pages.map((f) => ({ name: f.name, file: f, kind: "image" })), "you");
      await runFileTool({ op: "pdf", args: {} }, pages.map((f) => ({ name: f.name, file: f, kind: "image" })), bot);
      bot.content = `Scanned ${pages.length} page${pages.length === 1 ? "" : "s"}. ${bot.content} Ask me anything about it, or say "read it" or "make it Word".`; return;
    }
    let f;
    if (r.id === "slides" && /\b(about|on|for)\b/i.test(text)) {
      bot.say = "Writing your slides…"; paint(bot);
      const d = await api.post("/api/docs/ai", { task: "deck", instruction: text, text: text, lang: "English", from: "chat" });
      if (!Array.isArray(d.slides) || !d.slides.length) throw new Error("Simrah couldn't plan the slides. Try again.");
      f = await O.createOfficeFile("slides", { title: d.title || "Presentation", deck: { slides: d.slides } });
      Object.assign(bot, { status: "done", tool: false, ai: false, content: `Your presentation **${f.title}** is ready: ${d.slides.length} slides with speaker notes.`, office: { id: f.id, kind: f.kind, title: f.title } }); return;
    }
    if (r.id === "sheet" && /\b(sales|sold|stock|inventory)\b/i.test(text)) { // v2.39 a ready sales record with working totals
      const cells = { A1: "Date", B1: "Item", C1: "Qty", D1: "Price (₦)", E1: "Amount (₦)", F1: "Customer" };
      for (let i = 2; i <= 31; i++) cells[`E${i}`] = `=C${i}*D${i}`;
      Object.assign(cells, { A33: "Total", C33: "=SUM(C2:C31)", E33: "=SUM(E2:E31)", A34: "Average sale", E34: "=IF(COUNT(D2:D31)=0,0,E33/COUNT(D2:D31))" });
      f = await O.createOfficeFile("sheet", { title: "Sales record", sheets: [{ name: "Sales", cells, fmt: { A1: { b: 1 }, B1: { b: 1 }, C1: { b: 1 }, D1: { b: 1 }, E1: { b: 1 }, F1: { b: 1 }, A33: { b: 1 }, E33: { b: 1, f: "money" }, E34: { f: "money" } }, widths: { 0: 110, 1: 170, 2: 70, 3: 110, 4: 120, 5: 150 }, rows: 60, cols: 10 }] });
      f.title = "Sales record";
      Object.assign(bot, { status: "done", tool: true, content: "Your sales record is ready. Type the quantity and price; the amount and totals work themselves out.", office: { id: f.id, kind: f.kind, title: f.title } }); return;
    }
    f = await O.createOfficeFile(r.id === "sheet" ? "sheet" : r.id === "slides" ? "slides" : "write", { template: /budget/i.test(text) && r.id === "sheet" ? "budget" : "" });
    Object.assign(bot, { status: "done", tool: true, content: r.id === "sheet" && /budget/i.test(text) ? "Your monthly budget sheet is ready; the totals work themselves out." : `A new ${r.id === "sheet" ? "spreadsheet" : r.id === "slides" ? "presentation" : "document"} is ready.`, office: { id: f.id, kind: f.kind, title: f.title } });
  };
  /** v2.59.1 Work built files (Excel, Word, PowerPoint): the phone saves each one in Simrah Docs, so it opens, edits and downloads like any other. */
  const buildWorkFiles = async (bot) => {
    const list = bot.work?.files; if (!Array.isArray(list) || !list.length) return;
    const made = [];
    try {
      const O = await import("../docs/office.js");
      for (const a of list.slice(0, 8)) {
        try {
          let f;
          if (a.kind === "sheet") f = await O.createOfficeFile("sheet", { title: a.title, sheets: a.sheets });
          else if (a.kind === "doc") { const { mdToHtml } = await import("../docs/officeio.js"); f = await O.createOfficeFile("write", { title: a.title, html: mdToHtml(a.markdown || "") }); }
          else f = await O.createOfficeFile("slides", { title: a.title, deck: { theme: "simrah", slides: (a.slides || []).map((x) => ({ title: x.title, points: x.points, notes: x.notes })) } });
          made.push({ id: f.id, kind: f.kind, title: f.title });
        } catch (e) { bot.note = `I couldn't save "${a.title}": ${e.message}`; }
      }
    } catch (e) { bot.note = `I couldn't save the file: ${e.message}`; }
    bot.work = { ...bot.work, files: undefined }; // the file now lives in Simrah Docs, not in the chat
    if (made.length) { bot.office = made[0]; bot.offices = made.slice(1); }
  };
  const officeCard = (o) => {
    const KIND = { write: ["paper", "Word document"], sheet: ["calc", "Excel spreadsheet"], slides: ["layers", "PowerPoint presentation"] }[o.kind] || ["file", "File"];
    const dl = h("button", { class: "btn small ghost", type: "button", "aria-label": "Download, share or email", onclick: async () => { try { const D = await import("../chat/docOut.js"); D.docOut({ title: o.title, formats: await D.officeFormats(o) }); } catch (e) { toast(e.message); } } }, icon("download"));
    return h("div", { class: "ch-file ch-office" }, icon(KIND[0]), h("span", { class: "grow" }, h("b", null, o.title), h("small", null, KIND[1])), h("a", { class: "btn small", href: `/docs/${o.kind}?f=${o.id}`, "data-link": "" }, "Open"), dl);
  };
  /** v2.39 an invoice, quotation or receipt from one message, as an editable Word document (no AI). */
  const makeInvoice = async (d, bot) => {
    if (!d.items.length) { Object.assign(bot, { status: "done", tool: true, content: `Tell me what goes on the ${d.kind.toLowerCase()}, for example:\n\n*${d.kind} for ${d.customer}: 3 bags of rice at 45000, delivery 5000*` }); return; }
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const N = (v) => `₦${Number(v).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`, total = d.items.reduce((a, i) => a + i.qty * i.price, 0);
    const no = `${d.kind.slice(0, 3).toUpperCase()}-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${Math.floor(Math.random() * 900 + 100)}`;
    const html = `<h1>${d.kind}</h1><p><b>${esc(state.user?.businessName || state.user?.profile?.businessName || state.user?.name || "")}</b></p><p>${d.kind} no: ${no}<br>Date: ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</p><p><b>${d.kind === "Receipt" ? "Received from" : "Bill to"}:</b> ${esc(d.customer)}</p>`
      + `<table><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr>${d.items.map((i) => `<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td>${N(i.price)}</td><td>${N(i.qty * i.price)}</td></tr>`).join("")}<tr><td><b>Total</b></td><td></td><td></td><td><b>${N(total)}</b></td></tr></table>`
      + `<p>${d.kind === "Receipt" ? "Thank you for your payment." : d.kind === "Quotation" ? "This quotation is valid for 14 days." : "Please pay within 7 days. Thank you for your business."}</p>`;
    const O = await import("../docs/office.js"); const f = await O.createOfficeFile("write", { title: `${d.kind} ${no} – ${d.customer}`.slice(0, 100), html });
    Object.assign(bot, { status: "done", tool: true, content: `Your ${d.kind.toLowerCase()} for **${esc(d.customer)}** is ready: ${d.items.length} item${d.items.length === 1 ? "" : "s"}, total **${N(total)}**.`, office: { id: f.id, kind: f.kind, title: f.title } });
  };
  /** v2.39 Research: papers from the literature database, right in the chat. */
  const findPapers = async (q, bot) => {
    bot.say = `Searching the literature for "${q}"…`; paint(bot);
    const r = await api.get(`/api/research/search?q=${encodeURIComponent(q)}&sort=`);
    const works = (r.works || []).slice(0, 6);
    if (!works.length) { Object.assign(bot, { status: "done", tool: true, content: `I found no papers for "${q}". Try fewer or broader words.` }); return; }
    const md = works.map((w, i) => `${i + 1}. **${w.doi ? `[${w.title}](https://doi.org/${w.doi})` : w.title}**  \n${[w.authors.slice(0, 3).join(", ") + (w.authors.length > 3 ? " et al." : ""), w.year, w.venue].filter(Boolean).join(" · ")}${w.cited ? ` · cited ${w.cited.toLocaleString()}×` : ""}${w.openAccess ? " · free to read" : ""}`).join("\n\n");
    Object.assign(bot, { status: "done", tool: true, content: `**${(r.meta?.count || works.length).toLocaleString()} papers** match "${q}". The most relevant:\n\n${md}`, actions: [{ label: "Open in Discover", path: `/research/discover?q=${encodeURIComponent(q)}` }] });
  };
  /** The text of documents (read once per chat, then kept in memory). */
  const textCache = new Map();
  const docTexts = async (list) => {
    const out = [];
    for (const f of list) {
      const key = `${f.name}:${f.file?.size || 0}`;
      if (!textCache.has(key)) textCache.set(key, f.text || (await aiAttachments([f], 400000))[0]?.text || "");
      out.push({ name: f.name, text: textCache.get(key) });
    }
    return out;
  };
  /** "Deeper review": the AI reads the document properly, when the person asks for it. */
  const deeper = async (m) => {
    const fl = (convo.files || []).filter((x) => m.deeper.names.includes(x.name)).map((x) => ({ name: x.name, kind: x.kind, file: x.blob instanceof File ? x.blob : new File([x.blob], x.name, { type: x.blob.type }) }));
    if (!fl.length) return toast("Attach the document again for a deeper review.");
    const B = await import("../chat/brain.js"), texts = await docTexts(fl);
    const u = { role: "user", content: m.deeper.q === "" ? "Deeper review" : `Deeper review: ${m.deeper.q}`, ts: Date.now(), aiAttach: texts.map((t) => ({ name: t.name, text: B.relevant(t.text, m.deeper.q, 16000) })) };
    const bot = { role: "assistant", content: "", status: "thinking", ts: Date.now() };
    await busyWith(async () => { convo.messages.push(u, bot); draw(); await askAi(convo, bot); draw(); await afterAnswer(bot, u.content, null); await saveSoon(); draw(); });
  };
  /** Any answer can become a Word file or an editable Writer document, without leaving the chat. */
  /* v2.39.1 "…in Word format" gets the Word file straight away (Open + Download), not a hint about Writer */
  const wordIfAsked = async (text, bot) => {
    if (bot.status !== "done" || !bot.ai || !bot.content || !/\b(word|docx|\.doc)\b.{0,12}\b(format|file|document|doc)\b|\b(in|as|into|to) (a )?(ms |microsoft )?word\b|\bdocx\b/i.test(text || "")) return;
    bot.actions = (bot.actions || []).filter((a) => !/^\/docs\/write/.test(a.path));
    try { await saveAnswer(bot, "writer", "Here is your Word document. Open it to edit, or download it."); } catch { /* the Word and Edit buttons are still there */ }
  };
  /** v2.55 download, share or email an answer as Word or PDF, in the Simrah template or without one. */
  const answerOut = async (m, title = (titleFromAnswer(m.content) || convo.title || "Simrah").slice(0, 80)) => { const D = await import("../chat/docOut.js"); D.docOut({ title: "Download or send", formats: [
    { id: "docx", label: "Word", sub: "Editable, opens in Word, WPS and Google Docs", make: (tpl) => D.answerDocx(visualsAsText(m.content), title, tpl) },
    { id: "pdf", label: "PDF", sub: "Text and tables on A4 pages", make: (tpl) => D.answerPdf(visualsAsText(m.content), title, tpl) }] }); };
  // v2.89 the picture card is standard under every reply (it left Simrah Next's share sheet): the reply as a keepsake image.
  const pictureCard = async (m, idx) => {
    try {
      const S = await import("../share-card.js");
      const ask = [...convo.messages.slice(0, idx)].reverse().find((x) => x.role === "user");
      const text = visualsAsText(m.content);
      await S.sharePicture(({ photo }) => S.answerCard({ question: ask?.content || "", answer: text, name: photo ? (state.user?.name || "").split(" ")[0] : "", photo }), { filename: "simrah-reply.png", text: "From Simrah" });
    } catch (e) { toast(e.message || "Couldn't make the picture."); }
  };
  const shareSheet = (m) => sheet("Share", (close) => h("div", { class: "dc-menu" },
    h("button", { class: "row-link", type: "button", onclick: async () => { close(); const D = await import("../chat/docOut.js"), { mailBlob } = await import("../mailOffer.js"); const ttl = (titleFromAnswer(m.content) || convo.title || "Simrah").slice(0, 80), f = await D.answerDocx(visualsAsText(m.content), ttl); await mailBlob(f.blob, f.name, ttl); } }, icon("mail"), h("span", { class: "grow" }, h("b", null, "Send to my email"), h("small", null, "As a Word document, in your chosen template"))),
    h("button", { class: "row-link", type: "button", onclick: () => { close(); answerOut(m); } }, icon("download"), h("span", { class: "grow" }, h("b", null, "Download or send as a file"), h("small", null, "Word or PDF, with or without the Simrah template"))),
    navigator.share ? h("button", { class: "row-link", type: "button", onclick: () => { close(); navigator.share({ text: visualsAsText(m.content) }).catch(() => {}); } }, icon("share"), h("span", { class: "grow" }, h("b", null, "Share the text"), h("small", null, "Messages, WhatsApp and other apps"))) : null,
    h("button", { class: "row-link", type: "button", onclick: async () => { close(); await navigator.clipboard.writeText(visualsAsText(m.content)); toast("Copied."); } }, icon("copy"), h("span", { class: "grow" }, h("b", null, "Copy the text")))));
  const saveAnswer = async (m, how, said = "It's in Writer now, ready to edit.") => {
    const { mdToHtml } = await import("../docs/officeio.js");
    const title = (titleFromAnswer(m.content) || convo.title || "Simrah").slice(0, 80);
    if (how === "word") return answerOut(m, title);
    const O = await import("../docs/office.js"); const f = await O.createOfficeFile("write", { title, html: mdToHtml(m.content) });
    convo.messages.push({ role: "assistant", status: "done", tool: true, content: said, office: { id: f.id, kind: f.kind, title: f.title }, ts: Date.now() }); await saveSoon(); draw();
  };
  const retry = async (m) => { const i = convo.messages.indexOf(m), u = convo.messages[i - 1]; if (!u) return;
    if (desk.working || streaming()) return toast("Simrah is still answering. Tap stop first.");
    if (m.redo != null) { convo.messages.splice(i - 1, 2); return send(m.redo); } /* a tool that failed runs again */
    u.reqId = `${convo.id}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
    Object.assign(m, { status: "thinking", content: "", actions: [], sources: [], followups: [], do: null, office: null, offices: null, note: "", remembered: [], stopped: false, work: null, card: null, pay: null, next: false, cut: false, upgrade: false, pass: "" }); await busyWith(async () => { draw(); u.aiAttach = []; await askAi(convo, m); if (m.route === "work") await buildWorkFiles(m); draw(); await afterAnswer(m, u.content, makeRequest(u.content)); await saveSoon(); draw(); }); };

  /* v2.42 header: the drawer (your chats and the app's places), Simrah, a new chat, and settings */
  const histBtn = h("button", { class: "icon-btn ch-hb", type: "button", "aria-label": "Your chats and menu" }, icon("panel"));
  const newBtn = h("button", { class: "icon-btn ch-hb", type: "button", "aria-label": "New chat", title: "New chat" }, icon("compose"));
  const moreBtn = h("button", { class: "icon-btn ch-hb ch-more", type: "button", "aria-label": "Chat settings", title: "Settings" }, icon("dots"));
  newBtn.addEventListener("click", () => { haptic(); newChat(); });
  const PLACES = {
    research: [["home", "Research home", "/research"], ["layers", "Projects", "/research/projects"], ["menuGrid", "Tools", "/research/more"], ["scan", "Docs", "/docs"], ["user", "Profile", "/research/me"]],
    business: [["home", "Business home", "/business"], ["file", "Invoices", "/business/sales"], ["user", "Customers", "/business/customers"], ["menuGrid", "Apps", "/business/more"], ["sliders", "Profile", "/business/profile"]],
  }[envOverride] || [["home", "Home", "/home"], ...(state.config?.features?.projects !== false ? [["folder", "Projects", "/projects"]] : []), ["scan", "Docs", "/docs"], ["menuGrid", "Apps", "/apps"], ["bell", "Notifications", "/inbox"], ["user", "Profile", "/me"]];
  const dayGroup = (t) => { const d0 = new Date(); d0.setHours(0, 0, 0, 0); const age = (d0 - new Date(t).setHours(0, 0, 0, 0)) / 86400000; return age <= 0 ? "Today" : age === 1 ? "Yesterday" : age < 7 ? "This week" : age < 31 ? "This month" : "Older"; };
  const openDrawer = async () => {
    haptic(); let all = (await C.list().catch(() => [])).filter(mine);
    drawerFill = async () => { if (!panel.isConnected) { drawerFill = null; return; } all = (await C.list().catch(() => [])).filter(mine); drawH(); }; let looking = !all.length && !!state.user; C.sync().catch(() => {}).then(() => { looking = false; drawerFill?.(); }); // always redrawn after the look, whichever finished first
    const q = h("input", { class: "ch-dsearch", type: "search", placeholder: "Search your chats", "aria-label": "Search your chats" }), box = h("div", { class: "ch-dlist" });
    const back = h("div", { class: "ch-dback" }), panel = h("aside", { class: "ch-drawer", role: "dialog", "aria-modal": "true", "aria-label": "Your chats" });
    let release = () => {}, shut = false; const close = () => { if (shut) return; shut = true; release(); document.body.classList.remove("ch-drawer-open"); panel.classList.remove("open"); back.classList.remove("open"); removeEventListener("keydown", esc); setTimeout(() => { panel.remove(); back.remove(); }, 220); };
    const esc = (e) => { if (e.key === "Escape") close(); };
    const when = (x) => { const d = new Date(x); return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString([], { day: "numeric", month: "short", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) }); };
    // v2.97 rename, pin or delete a chat. The one that is open (or still being answered) is changed in place.
    const rowMenu = (c) => sheet(c.title || "New chat", (done) => {
      const it = desks.get(c.id)?.convo || (c.id === convo.id ? convo : c), keep = async (x) => { Object.assign(it, x); Object.assign(c, x); await C.put(it); drawH(); };
      const name = h("input", { class: "input", value: c.title || "", maxlength: 80, "aria-label": "Chat name" });
      return h("div", { class: "stack" },
        h("form", { class: "ch-rename", onsubmit: async (e) => { e.preventDefault(); const t = name.value.trim(); if (!t) return; await keep({ title: t, autoTitle: false }); done(); } }, name, h("button", { class: "btn", type: "submit" }, "Rename")),
        h("button", { class: "row-link", type: "button", onclick: async () => { await keep({ pinned: !c.pinned }); done(); } }, icon("bookmark"), h("span", { class: "grow" }, h("b", null, c.pinned ? "Unpin" : "Pin to the top"))),
        h("button", { class: "row-link danger", type: "button", onclick: async () => { done(); if (!(await confirmDialog("Delete this chat?", "It is deleted from this phone and from your account, on every phone you use.", "Delete", true))) return; await forgetChat(c.id); all = all.filter((x) => x.id !== c.id); if (c.id === convo.id) { close(); newChat({ replace: true }); } else drawH(); } }, icon("trash"), h("span", { class: "grow" }, h("b", null, "Delete"))));
    }, { cls: "ch-sheet" });
    const drawH = () => {
      const t = q.value.trim().toLowerCase(), rows = all.filter((c) => !t || `${c.title} ${c.messages.map((m) => m.content).join(" ")}`.toLowerCase().includes(t));
      if (!rows.length) return box.replaceChildren(h("p", { class: "ch-dempty" }, all.length ? "No chats match." : looking ? "Bringing your chats back…" : "Your chats appear here."));
      const groups = new Map(); for (const c of rows.sort((a, b) => !!b.pinned - !!a.pinned || b.updated - a.updated)) { const g = c.pinned ? "Pinned" : dayGroup(c.updated); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(c); }
      box.replaceChildren(...[...groups].flatMap(([g, list]) => [h("small", { class: "ch-dg" }, g), ...list.map((c) => h("div", { class: "ch-drow" + (c.id === convo.id ? " on" : "") },
        h("button", { type: "button", class: "ch-dopen", onclick: () => { close(); openConvo(c); } }, icon(c.env === "research" ? "cap" : c.env === "business" ? "briefcase" : "chat"), h("span", null, h("b", null, c.title || "New chat"), h("small", { class: desks.has(c.id) ? "ch-busy" : "" }, desks.has(c.id) ? "Simrah is answering…" : when(c.updated)))),
        h("button", { type: "button", class: "ch-ddel", "aria-label": `Options for ${c.title || "New chat"}`, onclick: () => rowMenu(c) }, icon("dots"))))]));
    };
    q.addEventListener("input", drawH); drawH();
    // v2.45 the menu, redesigned: new chat and search on top, the places as one clear list, then your chats, and
    // settings at the foot.
    panel.append(
      h("div", { class: "ch-dtop" }, h("span", { class: "ch-dbrand" }, portrait({ size: 30, env: env.env }), h("b", null, envOverride === "research" ? "Simrah Research" : envOverride === "business" ? "Simrah Business" : "Simrah")), h("button", { class: "icon-btn", type: "button", "aria-label": "Close", onclick: close }, icon("close"))),
      h("button", { class: "ch-dnew", type: "button", onclick: () => { close(); newChat(); } }, icon("compose"), "New chat"),
      h("nav", { class: "ch-dplaces v245", "aria-label": "Go to" }, PLACES.map(([ic, t, p]) => h("button", { type: "button", onclick: () => { close(); go(p); } }, icon(ic), h("span", null, t)))),
      h("div", { class: "ch-dchats" }, h("small", { class: "ch-dg" }, "Your chats"), q, box),
      h("button", { class: "ch-dset", type: "button", onclick: () => { close(); setTimeout(() => moreBtn.click(), 230); } }, icon("sliders"), h("span", null, "Chat settings"), icon("next")));
    // swipe left to close
    let x0 = null; panel.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true }); panel.addEventListener("touchend", (e) => { if (x0 != null && e.changedTouches[0].clientX - x0 < -60) close(); x0 = null; }, { passive: true });
    back.addEventListener("click", close); addEventListener("keydown", esc); release = layerOpened(close); // the phone's Back button closes the menu first
    root.append(back, panel); document.body.classList.add("ch-drawer-open"); requestAnimationFrame(() => { back.classList.add("open"); panel.classList.add("open"); });
    if (!matchMedia("(pointer: coarse)").matches) setTimeout(() => q.focus(), 240);
  };
  histBtn.addEventListener("click", openDrawer);
  // v2.95 chats arriving from the account: the menu fills in, and the open chat follows a newer copy (never mid-answer)
  const arrived = async () => {
    if (gone) return; drawerFill?.();
    if (desk.working || !convo.messages.length || convo.messages.some((m) => m.status === "thinking" || m.status === "pending")) return; const c = await C.get(convo.id).catch(() => null);
    if (c && c.updated > convo.updated && c.messages.length >= convo.messages.length) { convo = c; current = c; draw(); }
  };
  addEventListener("simrah-chats", arrived); setTimeout(() => C.sync().catch(() => {}), 600);
  moreBtn.addEventListener("click", () => sheet("Chat settings", (close) => {
    const seg = (opts, val, on) => h("div", { class: "dc-seg" }, opts.map(([v, l]) => h("button", { type: "button", class: v === val ? "on" : "", onclick: (e) => { e.currentTarget.parentNode.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === e.currentTarget)); on(v); } }, l)));
    const memToggle = h("input", { type: "checkbox", checked: server.memory !== false, disabled: !server.memoryAllowed });
    memToggle.addEventListener("change", async () => { await api.put("/api/chat/prefs", { memory: memToggle.checked }).catch(() => {}); server.memory = memToggle.checked; toast(memToggle.checked ? "Simrah will learn what helps her answer you." : "Memory is off."); });
    const keepToggle = h("input", { type: "checkbox", checked: server.archive !== false }), keepNote = h("small", { class: "muted ch-keepnote" });
    const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
    const tellKeep = () => api.get("/api/chat/archive", { quiet: true, noOffline: true }).then((r) => { keepNote.textContent = r.on ? (r.count ? `${r.count} ${r.count === 1 ? "chat" : "chats"} saved · ${size(r.bytes)}${r.bytes > 57e6 || r.count > 2950 ? ". Almost full: delete old chats so new ones can be saved." : ""}` : "Your next chat will be saved.") : "Off. Chats are only on this phone."; }).catch(() => {}); tellKeep();
    keepToggle.addEventListener("change", async () => { const want = keepToggle.checked; if (!want && !(await confirmDialog("Keep chats only on this phone?", "The copy in your account is deleted. If you clear your browser, your chats can't be brought back.", "Turn off", "hold"))) { keepToggle.checked = true; return; } try { server.archive = await C.keepOnline(want); toast(server.archive ? "Your chats are saved in your account." : "Chats are now only on this phone."); } catch (e) { keepToggle.checked = !want; toast(e.message); } tellKeep(); });
    const card = (ic, title, ...body) => h("section", { class: "ch-scard" }, h("div", { class: "ch-scard-h" }, h("span", null, icon(ic)), h("b", null, title)), ...body);
    return h("div", { class: "ch-settings" },
      h("button", { class: "ch-srow", type: "button", onclick: () => { close(); go({ research: "/research/plans", business: "/business/plans" }[envOverride] || "/plans"); } }, icon("card"), h("span", null, "Passes and tokens"), icon("next")),
      h("button", { class: "ch-srow", type: "button", onclick: () => { close(); setTimeout(() => styleChip.click(), 230); } }, icon("sparkle"), h("span", null, "How Simrah answers (also in the message box)"), icon("next")),
      card("bookmark", "Memory",
        h("label", { class: "switch-row" }, h("span", null, h("b", null, "Learn about me"), h("small", null, server.memoryAllowed ? "Your name, work, how you like answers and the tools you use, so answers fit you. Never passwords or card numbers." : "Switched off by your administrator.")), h("span", { class: "switch" }, memToggle, h("i"))),
        h("button", { class: "ch-srow", type: "button", onclick: () => { close(); memorySheet(); } }, icon("eye"), h("span", null, "What Simrah remembers"), icon("next"))),
      card("home", "Your home screen", seg([["chat", "Chat first"], ["app", "Classic app"]], uiMode(), (v) => { setUiMode(v); toast(v === "chat" ? "Simrah AI is now your home." : "The classic app is now your home. Chat stays one tap away."); }),
        h("small", { class: "muted" }, "Chat first: talk to Simrah and she opens the tools. Classic app: menus and screens, with chat one tap away.")),
      card("lock", "Your chats",
        h("label", { class: "switch-row" }, h("span", null, h("b", null, "Keep my chats safe online"), h("small", null, "Compressed and encrypted in your account, so they come back if you clear your browser or change phone.")), h("span", { class: "switch" }, keepToggle, h("i"))),
        keepNote,
        h("button", { class: "ch-srow danger", type: "button", onclick: async () => { if (await confirmDialog("Delete all your chats?", "They are deleted from this phone and from your account, on every phone you use. What Simrah remembers about you is kept (manage it above).", "Delete all", "hold")) { (await C.list().catch(() => [])).forEach((c) => deleted.add(c.id)); deleted.add(convo.id); desks.forEach((d) => { d.queue = []; d.convo.messages.forEach((m) => lives.get(m)?.abort()); }); await C.clear(); close(); newChat({ replace: true }); toast(navigator.onLine === false ? "Deleted here. Your account's copy goes when you're online." : "All your chats are deleted."); } } }, icon("trash"), h("span", null, "Delete all chats"), icon("next"))));
  }, { cls: "ch-sheet" }));
  // v2.42 what Simrah knows, from the compact profile on the server: about you, notes, and how you use Simrah
  const memorySheet = async () => {
    let items = []; try { items = (await api.get("/api/chat/memory")).items; } catch (e) { return toast(e.message); }
    sheet("What Simrah remembers", (close) => {
      const box = h("div", { class: "ch-memlist" }), add = h("input", { class: "input", placeholder: "Add something, e.g. I prefer short answers", maxlength: 300 });
      const row = (m) => h("div", { class: `ch-memrow k-${m.kind || "note"}` }, h("span", { class: "grow" }, m.text), h("button", { class: "icon-btn", type: "button", "aria-label": `Forget: ${m.text}`, onclick: async () => { try { const r = await api.delete(`/api/chat/memory/${encodeURIComponent(m.id)}`); items = r.items || items.filter((x) => x !== m); drawM(); } catch (e) { toast(e.message); } } }, icon("trash")));
      const group = (title, list) => (list.length ? [h("h4", { class: "ch-memh" }, title), ...list.map(row)] : []);
      const drawM = () => box.replaceChildren(...(items.length ? [
        ...group("About you", items.filter((m) => m.kind === "fact")),
        ...group("Notes", items.filter((m) => !m.kind || m.kind === "note")),
        ...group("How you use Simrah", items.filter((m) => m.kind === "usage")),
      ] : [h("p", { class: "muted small" }, "Nothing yet. As you chat, Simrah learns what helps her answer you: your name, work, how you like answers, the tools you use. You can delete any of it.")]));
      drawM();
      return h("div", { class: "stack" },
        h("p", { class: "small muted", style: { margin: 0 } }, icon("lock"), " Compressed and encrypted in your account, so every phone you sign in on knows you. Only Simrah uses it. Never passwords or card numbers."),
        box, h("form", { class: "dc-ask", onsubmit: async (e) => { e.preventDefault(); if (add.value.trim().length < 3) return; try { const r = await api.post("/api/chat/memory", { text: add.value.trim() }); items = r.items || items; add.value = ""; drawM(); } catch (er) { toast(er.message); } } }, add, h("button", { class: "btn", type: "submit", "aria-label": "Add" }, icon("plus"))),
        items.length ? h("button", { class: "btn ghost danger", type: "button", onclick: async () => { if (await confirmDialog("Forget everything?", "Simrah will start learning about you afresh.", "Forget all", "hold")) { await api.delete("/api/chat/memory"); items = []; drawM(); } } }, "Forget everything") : null);
    }, { cls: "ch-sheet" });
  };

  // v2.41.2 Research: which project Simrah works in (she picks your latest, or starts one, if you don't choose)
  const projBtn = envOverride === "research" ? h("button", { class: "ch-proj", type: "button", "aria-label": "Choose the research project" }) : null;
  const drawProj = () => { if (projBtn) projBtn.replaceChildren(icon("layers"), h("span", null, convo.projectTitle || "Latest project"), icon("down")); };
  projBtn?.addEventListener("click", async () => {
    let list = []; try { list = (await api.get("/api/chat/research/projects")).projects; } catch (e) { return toast(e.message); }
    sheet("Work in which project?", (close) => h("div", { class: "stack" },
      h("div", { class: "ch-hist" }, list.length ? list.map((p) => h("div", { class: "ch-hrow" + (p.id === convo.projectId ? " on" : "") }, h("button", { type: "button", class: "grow", onclick: async () => { close(); convo.projectId = p.id; convo.projectTitle = p.title; drawProj(); await saveSoon(); toast(`Simrah will work in “${p.title}”.`); } }, h("b", null, p.title), h("small", null, `${p.stage} · ${new Date(p.updated_at).toLocaleDateString()}`)))) : [h("p", { class: "muted small" }, "No projects yet. Simrah starts one for you with your first message.")]),
      h("button", { class: "btn ghost", type: "button", onclick: async () => { const t = prompt("Name the new project", "My research"); if (!t) return; try { const r = await api.post("/api/research/projects", { title: t }); close(); convo.projectId = r.id; convo.projectTitle = r.title; drawProj(); await saveSoon(); toast("New project ready."); } catch (e) { toast(e.message); } } }, icon("plus"), "New project")), { cls: "ch-sheet" });
  });
  // v3.15 an uploaded project in Chat: a bar shows it, opens its files/versions/download/switch sheet.
  const codeProjBtn = envOverride ? null : h("button", { class: "ch-proj", type: "button" });
  const codeDlBtn = envOverride ? null : h("button", { type: "button", class: "icon-btn", "aria-label": "Download the project as a ZIP", title: "Download project ZIP" }, icon("download"));
  const codeProjBar = envOverride || !codeProjBtn ? null : h("div", { class: "ch-projbar", hidden: true }, codeProjBtn, codeDlBtn);
  const fmtBytes = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`);
  const setCodeProject = (project) => { if (!project?.id) delete convo.codeProject; else convo.codeProject = compactProject(project); drawCodeProject?.(); };
  const downloadCodeProject = async (bot = null) => {
    if (!convo.codeProject?.id) throw new Error("No project is open in this chat.");
    const f = await fetchProjectZip(fetch, convo.codeProject.id, convo.codeProject.name);
    const file = { name: f.name, kind: "doc", blob: f.blob };
    if (bot) return file;
    const url = URL.createObjectURL(f.blob), a = h("a", { href: url, download: f.name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast(`Downloading ${f.name}`);
    return file;
  };
  function moveToProject() {
    const defaultName = (convo.title && convo.title !== "New chat" ? convo.title : "").slice(0, 60) || "Project from chat";
    const firstUser = (convo.messages.find((m) => m.role === "user")?.content || "").replace(/\s+/g, " ").slice(0, 200);
    sheet("Continue in a Project", (close) => {
      const name = h("input", { class: "input", value: defaultName, placeholder: "Project name", maxlength: 80, "aria-label": "Project name" });
      const desc = h("input", { class: "input", value: firstUser, placeholder: "What is this project for?", maxlength: 400, "aria-label": "Project description" });
      const err = h("div", { class: "notice", hidden: true, role: "alert" });
      const goBtn = h("button", { class: "btn", type: "button" }, icon("folder"), "Create project and continue");
      goBtn.addEventListener("click", async () => {
        if (!name.value.trim()) { err.textContent = "Give the project a name."; err.hidden = false; name.focus(); return; }
        goBtn.disabled = true; err.hidden = true;
        try {
          const messages = convo.messages.filter((m) => m.role && m.content && m.status !== "thinking" && m.status !== "error").slice(-60).map((m) => ({ role: m.role, content: m.content, id: m.id }));
          const r = await api.post("/api/projects/from-chat", { name: name.value.trim(), description: desc.value.trim(), title: convo.title, chatId: convo.id, messages });
          close(); toast(`Project created with ${r.importedMessages} message${r.importedMessages === 1 ? "" : "s"}.`); go(`/projects/${encodeURIComponent(r.project.id)}/chats?conversation=${encodeURIComponent(r.conversation.id)}`);
        } catch (e) { goBtn.disabled = false; err.textContent = e.message || "Could not create the project."; err.hidden = false; }
      });
      return h("div", { class: "stack" }, h("p", { class: "muted small" }, "A Project keeps this conversation, its files and future tasks together. The recent messages are copied into the project so Simrah keeps the context; your original chat stays as it is."), err, h("label", { class: "ch-langrow" }, h("b", null, "Name"), name), h("label", { class: "ch-langrow" }, h("b", null, "Description"), desc), h("div", { class: "row wrap" }, goBtn));
    }, { cls: "ch-sheet" });
  }
  const projectSheet = async () => {
    const p = convo.codeProject; if (!p?.id) return;
    let detail = null, list = [];
    try { detail = await api.get(`/api/projects/${encodeURIComponent(p.id)}`); } catch (e) { toast(e.message); }
    try { list = (await api.get("/api/projects")).projects || []; } catch { list = []; }
    sheet(`Project: ${p.name}`, (close) => {
      const cur = detail?.project || p, files = detail?.files || [], versions = detail?.versions || [];
      return h("div", { class: "stack" },
        h("p", { class: "small muted", style: { margin: 0 } }, `${cur.fileCount} files · version ${cur.version} · ${fmtBytes(cur.bytes)} · saved in your account with version history`),
        h("div", { class: "row wrap", style: { gap: "8px" } },
          h("button", { class: "btn small", type: "button", onclick: async () => { close(); downloadCodeProject().catch((e) => toast(e.message)); } }, icon("download"), "Download project ZIP"),
          h("a", { class: "btn small ghost", href: `/projects/${encodeURIComponent(p.id)}/chats`, "data-link": "" }, icon("folder"), "Open in Projects"),
          h("button", { class: "btn small ghost", type: "button", onclick: () => { close(); openJobs(); } }, icon("layers"), "Continue in Work"),
          state.config?.features?.coding !== false ? h("a", { class: "btn small ghost", href: `/code-studio?project=${encodeURIComponent(p.id)}`, "data-link": "" }, icon("code"), "Open in SIMCODE") : null,
          h("button", { class: "btn small ghost", type: "button", onclick: async () => { delete convo.codeProject; await saveSoon(); drawCodeProject?.(); close(); toast("Project detached from this chat. It is still saved in your account."); } }, icon("x"), "Detach from chat")),
        files.length ? h("section", null, h("h4", null, `Files (${files.length})`), h("div", { class: "ch-hist" }, files.slice(0, 200).map((f) => h("div", { class: "ch-hrow" }, h("span", { class: "grow" }, h("b", null, f.path), h("small", null, fmtBytes(f.size))), h("a", { class: "btn small ghost", href: `/api/projects/${encodeURIComponent(p.id)}/file?path=${encodeURIComponent(f.path)}&download=1`, download: f.path.split("/").pop() || "file" }, icon("download"), "Save"))))) : null,
        versions.length ? h("section", null, h("h4", null, `Versions (${versions.length})`), h("div", { class: "ch-hist" }, versions.slice(0, 20).map((v) => h("div", { class: "ch-hrow" + (v.version === cur.version ? " on" : "") }, h("span", { class: "grow" }, h("b", null, `v${v.version}`), h("small", null, `${v.label || v.action || "saved"} · ${new Date(v.createdAt).toLocaleString()}`)), h("a", { class: "btn small ghost", href: `/api/projects/${encodeURIComponent(p.id)}/archive?version=${v.version}`, download: `${p.name.replace(/\s+/g, "-")}-v${v.version}.zip` }, icon("download"), "ZIP"))))) : null,
        list.length ? h("section", null, h("h4", null, "Switch project"), h("div", { class: "ch-hist" }, list.map((x) => h("div", { class: "ch-hrow" + (x.id === p.id ? " on" : "") }, h("button", { type: "button", class: "grow", onclick: async () => { close(); setCodeProject(x); await saveSoon(); toast(`Working in “${x.name}”.`); } }, h("b", null, x.name), h("small", null, `${x.fileCount} files · v${x.version}`)))))) : null,
        h("p", { class: "muted small" }, "Uploading a ZIP to this chat creates a new project. Ask Simrah to read, fix or add files; each change is saved as a version and can be downloaded here."));
    }, { cls: "ch-sheet" });
  };
  drawCodeProject = () => {
    if (!codeProjBar || !codeProjBtn) return;
    const p = convo.codeProject;
    codeProjBar.hidden = !p?.id;
    if (!p?.id) return;
    codeProjBtn.replaceChildren(icon("code"), h("span", null, `${p.name} · ${p.fileCount} file${p.fileCount === 1 ? "" : "s"}`), icon("down"));
    codeProjBtn.setAttribute("aria-label", `Project ${p.name}, version ${p.version}. Open project options`);
    codeDlBtn.hidden = false;
  };
  codeProjBtn?.addEventListener("click", () => { projectSheet(); });
  codeDlBtn?.addEventListener("click", () => { downloadCodeProject().catch((e) => toast(e.message)); });
  // v3.15 shared navigation: /chat?project=prj_… opens that project in this chat (from SIMCODE or another tab).
  {
    const wantProject = !envOverride ? new URLSearchParams(location.search).get("project") || "" : "";
    if (/^prj_[a-f0-9-]+$/i.test(wantProject) && convo.codeProject?.id !== wantProject) {
      try { const r = await api.get(`/api/projects/${encodeURIComponent(wantProject)}`); setCodeProject(r.project); await saveSoon(); }
      catch (e) { toast(`That project couldn't be opened: ${e.message}`); }
      try { const u = new URL(location.href); u.searchParams.delete("project"); history.replaceState(history.state, "", u.pathname + u.search + u.hash); } catch { /* ignore */ }
    }
  }
  // v2.43 Research and Business on phones: switch between this chat and the interactive workspace.
  // v2.44 every environment on phones: Chat | Interactive at the top of the chat.
  // v2.45 tucked into one small icon in the header instead of a full-width bar.
  const wsSwitch = state.config?.features?.chat !== false ? await import("../wsMode.js").then((W) => W.chatToApp(envOverride || "main", { go, cls: "ch-hb" })).catch(() => null) : null;
  // v2.64 Simrah Next: the daily check-in above the box, the big hold-to-talk mic, and links into the chat
  const nextTop = h("div", { class: "nx-top" }), micSlot = h("span", { class: "nx-micslot" }, mic);
  function startTalk() { return N.talk({ send: sendWait, lastAnswer: () => { const b = convo.messages[convo.messages.length - 1]; return b?.role === "assistant" ? b.content : ""; } }); }
  async function sendWait(text) {
    if (desk.working) { send(text); return ""; }
    await busyWith(() => sendOne(text, {}, []));
    const b = convo.messages[convo.messages.length - 1]; return b?.role === "assistant" && b.status === "done" ? b.content : "";
  }
  N.loadNext().then(() => {
    if (!document.body.contains(main)) return;
    if (N.on("bigMic")) micSlot.replaceChildren(N.bigMic({ onText: (t) => send(t), onTalk: N.on("voiceChat") ? startTalk : null }));
    if (N.prefs().lite) document.documentElement.classList.add("nx-lite");
    if (!convo.messages.length && N.on("today") && !env.env) draw(); // v2.72 the Today card needs Simrah Next's answer
    // v2.69 the "How are you feeling today?" check-in no longer sits in the chat (it crowded the message box)
    N.handleUrl({ send, input, fit, startTalk, snap: async () => { const f = await pick("image/*", false, "environment"); if (f.length) { await addFiles(f); input.value ||= "What is this? Explain it simply and tell me anything I should do."; fit(); } },
      addCard: (r) => { convo.messages.push({ role: "assistant", content: r.md, card: r, status: "done", tool: true, next: true, ts: Date.now() }); saveSoon(); draw(); } });
  });
  const hints = h("div", { class: "cc-hints", hidden: true, role: "group", "aria-label": "Commands" });
  const fill = (t) => { input.value = t; fit(); showHints(); input.focus(); };
  const showHints = () => { const list = coding ? Dev.hintsEl(input.value, { fill }) : null; hints.replaceChildren(...(list || [])); hints.hidden = !list; };
  input.addEventListener("input", showHints);
  /** Output of a code block run on this device, in the side panel (a bottom sheet on phones). */
  function showRun(lang, el) {
    if (!split) { split = true; root.classList.add("split"); splitBtn.classList.add("on"); }
    pvState.textContent = lang; pvBody.replaceChildren(el);
  }
  const codeMode = h("button", { class: "ch-code-mode", type: "button", hidden: true, "aria-label": "Turn off Coding Agent mode", onclick: () => setPref("codingAgent", false) }, icon("code"), h("span", null, "Coding Agent"), h("small", null, "On · tap to turn off"));
  const simcodeBtn = h("a", { class: "icon-btn ch-simcode-btn", href: "/code-studio", "data-link": "", hidden: true, "aria-label": "Open SIMCODE workspace and preview", title: "Open SIMCODE workspace and preview" }, icon("code"));
  const splitBtn = h("button", { class: "cc-split-toggle", type: "button", "aria-label": "Toggle split view", title: "Split view" }, icon("layout"), h("span", null, "Split"));
  codeMode.addEventListener("click", () => main.classList.remove("ch-coding-agent"));
  const syncTheme = () => main.classList.toggle("ch-coding-agent", !!(prefs.codingAgent && server.codingAgent && !envOverride));
  const pvState = h("span", { class: "cc-term-k" }, "idle");
  const root = h("div", { class: "ch cc" + (split ? " split" : "") },
    h("header", { class: "ch-head" + (wsSwitch ? " has-switch" : "") }, histBtn, h("div", { class: "ch-who" }, portrait({ size: 34, env: env.env }), h("span", null, h("b", null, envOverride === "research" ? "Simrah Research" : envOverride === "business" ? "Simrah Business" : "Simrah"), net)), wsSwitch, simcodeBtn, splitBtn, newBtn, moreBtn),
    projBtn ? h("div", { class: "ch-projbar" }, projBtn) : null,
    codeProjBar,
    h("div", { class: "ch-body" }, list, jump),
    h("div", { class: "cc-preview" },
      h("div", { class: "cc-preview-head" }, h("span", null, "Output"), pvState, h("button", { type: "button", class: "cc-preview-close", "aria-label": "Close panel", onclick: () => splitBtn.onclick() }, "✕")),
      h("div", { class: "cc-preview-body" },
        h("div", { class: "cc-preview-empty" }, icon("panel"), h("div", null, "No code preview yet"), h("small", null, "Press run on a code block"))
      )
    ),
    h("div", { class: "ch-compose cc-compose" }, nextTop, personaBar, queueBox, note.el, chips, deskSeg, hints, h("div", { class: "cc-bar", hidden: true }, codeMode, ...["/files", "/diff", "/undo"].map((c) => h("button", { type: "button", class: "cc-act", onclick: () => send(c) }, c))), h("div", { class: "ch-box" }, plus, styleChip, input, micSlot, sendBtn), h("small", { class: "ch-note" }, "Simrah can make mistakes. Tools on your phone work without AI.")),
    h("div", { class: "cc-term" }, h("span", { class: "cc-dot" }, null), h("span", { class: "cc-term-k" }, "ready")));
  main.replaceChildren(root); drawStyle();
  splitBtn.onclick = () => { split = !split; root.classList.toggle("split", split); splitBtn.classList.toggle("on", split); if (!split && !coding) document.getElementById("codechat-style")?.remove(); };
  // v4.0 finished multi-job Work reads as its own results — one themed card per job, not a numbered list in ordinary chat text
  function workResults(m) {
    const w = m.work; if (!w?.stats || (w.tasks?.length || 0) < 2) return null;
    // the engine joins finished tasks with a blank line before each "### N." heading; the first chunk is either
    // that heading itself or a short intro — both shapes must keep every card
    const parts = String(m.content || "").split(/\n\n(?=### \d+\. )/);
    const isSection = (s) => /^### \d+\. /.test(s.trimStart());
    if (!parts.some(isSection)) return null;
    const nodes = []; let taskN = 0;
    for (const sec of parts) {
      if (!isSection(sec)) { if (sec.trim()) nodes.push(rich(sec)); continue; }
      const t = w.tasks[taskN++] || {};
      const nl = sec.indexOf("\n"), head = nl < 0 ? sec : sec.slice(0, nl), body = nl < 0 ? "" : sec.slice(nl + 1);
      nodes.push(h("section", { class: `wenv-card wenv-result wk-${t.status === "error" ? "error" : "done"}` },
        h("header", { class: "wenv-result-head" }, h("span", { class: "wk-mark", "aria-hidden": "true" }, t.status === "error" ? icon("close") : icon("check")),
          h("b", null, head.replace(/^###\s*\d+\.\s*/, "")),
          t.via ? h("span", { class: `wk-via via-${t.via}` }, icon(VIA[t.via]?.[0] || "bolt"), VIA[t.via]?.[1] || "") : null),
        rich(body)));
    }
    return taskN >= 2 ? h("div", { class: "wenv-results" }, ...nodes) : null;
  }
  // v4.0 Work's split workspace: the answer and its files beside the conversation — read, edit in place, pin notes
  const pvBody = root.querySelector(".cc-preview-body");
  async function openSplitView(m) {
    if (!document.getElementById("codechat-style")) document.head.append(h("link", { id: "codechat-style", rel: "stylesheet", href: "/css/codechat.css?v=3.14.0" }));
    if (!split) { split = true; root.classList.add("split"); splitBtn.classList.add("on"); }
    const { buildSplit } = await import("../work/splitview.js");
    const files = [...new Set(m.files || [])].map((name) => ({ name, blob: (convo.files || []).find((f) => f.name === name)?.blob })).filter((f) => f.blob);
    pvBody.replaceChildren(buildSplit({ h, icon, toast, rich }, {
      title: m.work ? "Work" : "Answer", md: String(m.content || ""), files, pins: Array.isArray(m.pins) ? m.pins : [],
      onDoc: (text) => { m.content = text; saveSoon(); },
      onFile: (name, text) => { const f = (convo.files || []).find((x) => x.name === name); if (!f) return; f.blob = new Blob([text], { type: f.blob?.type || "text/plain" }); saveSoon(); },
      onPins: (list) => { m.pins = list; saveSoon(); },
    }));
  }
  { const who = main.querySelector(".ch-who"); if (who) { who.addEventListener("click", () => { if (canPick()) openModes(); }); who.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && canPick()) { e.preventDefault(); openModes(); } }); } }
  // The chat fills exactly the visible screen: when the keyboard opens, the box sits right on top of it (no gap).
  const vv = window.visualViewport;
  const place = () => { if (!document.body.contains(root)) { vv?.removeEventListener("resize", place); vv?.removeEventListener("scroll", place); return; } const H = vv ? vv.height : innerHeight, T = vv ? vv.offsetTop : 0; root.style.setProperty("--vvh", `${Math.round(H)}px`); root.style.setProperty("--vvt", `${Math.round(T)}px`); root.classList.toggle("kb", innerHeight - H > 120); if (atBottom && root.classList.contains("kb")) list.lastElementChild?.scrollIntoView({ block: "end" }); };
  vv?.addEventListener("resize", place); vv?.addEventListener("scroll", place); place();
  { const d = readDraft(envOverride, convo.messages.length ? convo.id : ""); if (d) input.value = d; }
  ready = true; drawChips(); draw(); fit(); drawQueue(); drawProj(); drawModes(); drawCodeProject?.();
  if (new URLSearchParams(location.search).get("memory") === "1") { history.replaceState(history.state, "", location.pathname); setTimeout(memorySheet, 200); } // v2.42 from Profile
  const want = new URLSearchParams(location.search).get("q"); if (want) { input.value = want; fit(); history.replaceState(history.state, "", location.pathname); send(); }
  if (anew || !matchMedia("(pointer: coarse)").matches) input.focus({ preventScroll: true });
  flushQueue(); refreshPack(uid(), (p) => api.get(p, { noOffline: true })).catch(() => {});
  // v2.41 drop files anywhere on the chat
  root.addEventListener("dragover", (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) { e.preventDefault(); root.classList.add("drop"); } });
  root.addEventListener("dragleave", (e) => { if (e.target === root) root.classList.remove("drop"); });
  root.addEventListener("drop", (e) => { const fl = [...(e.dataTransfer?.files || [])]; root.classList.remove("drop"); if (fl.length) { e.preventDefault(); addFiles(fl); } });
  onCleanup?.(() => { // v2.97 this was returned, and nothing called it: every visit left its listeners behind
    clearTimeout(draftT); if (input.value.trim()) keepDraft(envOverride, convo.messages.length ? convo.id : "", input.value);
    gone = true; if (screen?.own === own) screen = null; document.body.classList.remove("ch-on", "ch-drawer-open"); redraw = null; redrawMsg = null;
    for (const k of ["online", "offline", "data-prefs"]) removeEventListener(k, drawNet);
    removeEventListener("simrah-chats", arrived); vv?.removeEventListener("resize", place); vv?.removeEventListener("scroll", place);
  });
}

/* ---------- files in and out ---------- */
/** Scanned PDFs have no text to read: their pages go as pictures instead. */
async function withScans(files, got) {
  let out = got;
  for (const f of files.filter((x) => x.kind === "pdf")) {
    const a = out.find((x) => x.name === f.name); if (a && String(a.text || "").replace(/\s/g, "").length >= 40) continue;
    try { const pages = await pdfPagePictures(f); if (pages.length) out = out.filter((x) => x !== a).concat(pages); } catch { /* the text, if any, is still there */ }
  }
  return out;
}
/** v2.61 a scanned PDF's first pages as pictures, so Simrah can look at them. */
async function pdfPagePictures(f, max = 3) {
  const { pdfjs } = await import("../docs/reader.js"), lib = await pdfjs();
  const pdf = await lib.getDocument({ data: new Uint8Array(await f.file.arrayBuffer()), isEvalSupported: false }).promise, out = [];
  for (let n = 1; n <= Math.min(max, pdf.numPages); n++) {
    const p = await pdf.getPage(n), v1 = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: 1400 / Math.max(v1.width, v1.height) });
    const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height); const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    await p.render({ canvasContext: x, viewport: vp }).promise; out.push({ name: `${f.name} (page ${n})`, image: c.toDataURL("image/jpeg", 0.8) });
  }
  return out;
}
async function aiAttachments(files, max = 24000) {
  const out = [];
  for (const f of files) {
    try {
      if (f.text) { out.push({ name: f.name, text: f.text.slice(0, max) }); continue; }
      if (f.kind === "image") { const { decode, toCanvas } = await import("../docs/imaging.js"); out.push({ name: f.name, image: toCanvas(await decode(f.file), 1600).toDataURL("image/jpeg", 0.82) }); continue; }
      const { readFileText } = await import("../research/fileText.js");
      try { out.push({ name: f.name, text: (await readFileText(f.file)).text.slice(0, max) }); }
      catch { const { openAny } = await import("../docs/reader.js"); const r = await openAny(f.file, async () => {}); out.push({ name: f.name, text: String(r.text || "").slice(0, max) }); }
    } catch (e) { toast(`${f.name}: ${e.message}`); }
  }
  return out;
}
async function runFileTool(r, files, bot) {
  const S = (await import("../docs/store.js")).docStore(uid());
  const E = await import("../docs/engine.js");
  const outFiles = [];
  // v2.61 Simrah writes on the document: names (in handwriting if asked), signatures, dates, ticks, stamps
  if (r.op === "docedit") {
    if (navigator.onLine === false) throw new Error("Writing on a document needs a connection, because Simrah has to look at the page first.");
    const target = files[r.args.target], assets = (r.args.assets || []).map((i) => files[i]).filter(Boolean);
    if (!target) throw new Error("Attach the document first.");
    const { editDocument } = await import("../docs/docedit.js");
    const out = await editDocument({ instruction: r.args.instruction, target: { name: target.name, file: target.file }, assets: assets.map((a) => ({ name: a.name, file: a.file })), prior: r.args.prior || null, fix: r.args.fix || "" });
    if (!out.blob) { Object.assign(bot, { status: "done", tool: true, content: out.question || "Tell me a little more about where that goes." }); return; }
    outFiles.push({ name: out.name, blob: out.blob });
    Object.assign(bot, { status: "done", tool: true, files: outFiles, docedit: { instruction: r.args.instruction, ops: out.ops, target: target.name, assets: assets.map((a) => a.name) },
      content: `${out.say || "Done."}\n\n_Check it before you send it. If anything is off, just say so, for example "move the signature a little to the right" or "make the name smaller", and I'll redo it from your original._`,
      followups: ["Move it a little higher", "Make the writing smaller", "Use black ink instead"] });
    return;
  }
  // v2.64 fill a spreadsheet template from the other sheets, on the phone, no AI (Work said it "couldn't write into .xls")
  if (r.op === "fillsheet") {
    const F = await import("../docs/fillsheet.js"), IO = await import("../docs/officeio.js"), { workbook } = await import("../docs/sheetcalc.js");
    const toRows = (sh) => { const wb = workbook([sh]), grid = []; for (const ref of Object.keys(sh.cells || {})) { const m = /^([A-Z]+)(\d+)$/.exec(ref); if (!m) continue; let v = sh.cells[ref]; if (String(v).startsWith("=")) { try { v = wb.value(0, ref); } catch { v = ""; } } const ci = [...m[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1; (grid[Number(m[2]) - 1] ||= [])[ci] = typeof v === "object" && v ? "" : v; } return { name: sh.name, rows: Array.from({ length: grid.length }, (_, i) => Array.from(grid[i] || [], (x) => x ?? "")) }; };
    const books = [];
    for (const f of files) {
      const buf = await f.file.arrayBuffer(), ext = (/\.([a-z]+)$/i.exec(f.name)?.[1] || "").toLowerCase(), head = new Uint8Array(buf.slice(0, 4));
      let sheets;
      if (head[0] === 0xd0 && head[1] === 0xcf) sheets = (await import("../docs/xls.js")).readXls(buf);
      else if (head[0] === 0x50 && head[1] === 0x4b) sheets = (await IO.xlsxToBook(buf)).map(toRows);
      else { const { parseCsv } = await import("../docs/reader.js"); const raw = new TextDecoder().decode(buf); sheets = [{ name: f.name.replace(/\.[^.]+$/, ""), rows: parseCsv(raw, ext === "tsv" || raw.split("\t").length > raw.split(",").length ? "\t" : ",") }]; }
      books.push({ name: f.name, sheets });
    }
    const res = F.fillTemplate(books, { instruction: r.args.instruction });
    const base = res.template.replace(/\.[^.]+$/, "").replace(/\s*\(\d+\)/g, "").trim() || "Filled template";
    const title = `${base} (filled)`, wb = workbook(res.sheets);
    const blob = IO.bookToXlsx(res.sheets, wb.value), outName = `${title.replace(/[\\/:*?"<>|]+/g, " ")}.xlsx`;
    outFiles.push({ name: outName, blob });
    let office = null; try { const O = await import("../docs/office.js"); const f = await O.createOfficeFile("sheet", { title, sheets: res.sheets }); office = { id: f.id, kind: f.kind, title: f.title }; } catch { /* the download still works */ }
    const wasXls = /\.xls$/i.test(res.template);
    Object.assign(bot, { status: "done", tool: true, files: outFiles, office, content: F.fillSummary(res, outName) + (wasXls ? "\n\n_Your template was an old .xls file, so the filled copy is .xlsx with the same columns and layout. Every bank portal that takes .xls also takes .xlsx; if yours doesn't, open it in Excel or WPS and Save As .xls._" : ""),
      followups: res.report.missing.length ? ["Leave the missing ones out", "Show only the missing details"] : ["Make it a PDF", "Sort by amount"] });
    return;
  }
  // v2.42 picture jobs in the chat: passport, background, rotate, filters, crop, resize, watermark, collage, strip
  if (r.op === "image") {
    const pics = files.filter((x) => x.kind === "image");
    if (!pics.length) throw new Error("Attach the picture first.");
    const { decode, toCanvas, toBlob } = await import("../docs/imaging.js"), IO = await import("../chat/imageops.js");
    const srcs = []; for (const f of pics) srcs.push({ name: f.name.replace(/\.[^.]+$/, ""), canvas: toCanvas(await decode(f.file), 3000) });
    const { out, note, failed } = await IO.runImageJob(r.args.act, r.args.args || {}, srcs);
    for (const o of out) outFiles.push({ name: `${o.name}.${o.type === "image/png" ? "png" : "jpg"}`, blob: await toBlob(o.canvas, o.type, 0.92) });
    const TOOL = { passport: "passport", bg: "bg", rotate: "crop", flip: "crop", crop: "crop", filter: "adjust", enhance: "adjust", resize: "size", watermark: "text", collage: "collage", strip: "strip" }[r.args.act] || "size";
    Object.assign(bot, { status: "done", tool: true, files: outFiles, content: !out.length && failed ? note : `${IO.SAY[r.args.act] || "Done."}${note ? ` ${note}` : ""}`, actions: [{ label: "Fine-tune in Image tools", path: `/docs/image?tool=${TOOL}` }],
      followups: r.args.act === "passport" ? ["Make an A4 sheet of them", "Compress it to 50 KB"] : r.args.act === "bg" ? ["Make it a passport photo", "Make the background transparent"] : ["Compress it to 100 KB", "Make it a PDF"] });
    return;
  }
  // v2.42 a smaller PDF, as Docs → Compress does it
  if (r.op === "pdfsmall") {
    const doc = { id: `d_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, title: files[0].name.replace(/\.[^.]+$/, ""), mode: "document", kind: "", created: Date.now(), text: "", pages: [], pdfKeys: [] };
    for (const f of files.filter((x) => x.file)) await E.importFile(S, f.file, doc);
    if (!doc.pages.length) throw new Error("Nothing could be read from that PDF.");
    const before = files.reduce((n, f) => n + (f.file?.size || 0), 0), bytes = await E.toPdf(S, doc, { quality: r.args.level, size: "fit" });
    const blob = new Blob([bytes], { type: "application/pdf" }), kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
    if (before && blob.size >= before) { Object.assign(bot, { status: "done", tool: true, content: `This PDF is already as small as it gets (${kb(before)}). Its pages are mostly text, which is already compact.` }); return; }
    outFiles.push({ name: `${E.safeName(doc.title)}-${Math.round(blob.size / 1024)}kb.pdf`, blob });
    Object.assign(bot, { status: "done", tool: true, files: outFiles, content: `Done: **${kb(before)} → ${kb(blob.size)}**${before ? ` (${Math.round((1 - blob.size / before) * 100)}% smaller)` : ""}.`, followups: r.args.level === "small" ? [] : ["Make it even smaller"] });
    return;
  }
  if (r.op === "compress" || r.op === "convert") {
    const { decode, toCanvas } = await import("../docs/imaging.js"), { encodeUnder } = await import("../docs/imagetools.js");
    for (const f of files.filter((x) => x.kind === "image")) {
      const c = toCanvas(await decode(f.file), 4000), type = r.op === "convert" ? r.args.type : "image/jpeg";
      const blob = await encodeUnder(c, type, r.op === "compress" ? r.args.kb : 0, type === "image/png" ? 1 : 0.9);
      outFiles.push({ name: `${f.name.replace(/\.[^.]+$/, "")}${r.op === "compress" ? `-${Math.round(blob.size / 1024)}kb` : ""}.${type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg"}`, blob });
    }
    Object.assign(bot, { status: "done", tool: true, files: outFiles, content: r.op === "compress" ? `Done. ${outFiles.map((o) => `**${o.name}** is ${Math.max(1, Math.round(o.blob.size / 1024))} KB`).join(", ")}.` : `Converted ${outFiles.length} picture${outFiles.length === 1 ? "" : "s"}.` });
    return;
  }
  // v2.39 pictures → PDF straight away: each page takes the picture's own shape (never cropped or "straightened"),
  // built by Simrah's small PDF writer (no big library to download), then kept in Docs in the background.
  if (r.op === "pdf" && files.length && files.every((f) => f.kind === "image" && f.file)) {
    const { decode, toCanvas, toBlob } = await import("../docs/imaging.js"), { makePdf } = await import("../docs/pdfkit.js");
    const pages = [];
    const guard = (p, name) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(`${name} took too long to read. Try fewer or smaller pictures.`)), 45000))]);
    for (const f of files) { const bmp = await guard(decode(f.file), f.name); const c = toCanvas(bmp, 1800); bmp.close?.(); pages.push({ jpeg: new Uint8Array(await (await guard(toBlob(c, "image/jpeg", 0.82), f.name)).arrayBuffer()), size: "fit" }); c.width = c.height = 1; }
    const title = files.length === 1 ? files[0].name.replace(/\.[^.]+$/, "") : `${files[0].name.replace(/\.[^.]+$/, "")} and ${files.length - 1} more`;
    outFiles.push({ name: `${E.safeName(title)}.pdf`, blob: new Blob([makePdf({ pages, title })], { type: "application/pdf" }) });
    Object.assign(bot, { status: "done", tool: true, files: outFiles, content: `Your PDF is ready (${pages.length} page${pages.length === 1 ? "" : "s"}), each page the same shape as the picture.` });
    (async () => { const doc = { id: `d_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, title, mode: "document", kind: "", created: Date.now(), text: "", pages: [], pdfKeys: [] }; for (const f of files) await E.importFile(S, f.file, doc); if (doc.pages.length) await S.put(doc); })().catch(() => {});
    return;
  }
  // PDF, Word or open in Docs: the files become a Simrah Docs document first
  const doc = { id: `d_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, title: files.length === 1 ? files[0].name.replace(/\.[^.]+$/, "") : `${files[0].name.replace(/\.[^.]+$/, "")} and ${files.length - 1} more`, mode: "document", kind: "", created: Date.now(), text: "", pages: [], pdfKeys: [] };
  const { detectQuad } = await import("../docs/imaging.js");
  // only scanner pages are straightened; ordinary photos stay exactly as taken
  for (const f of files.filter((x) => x.file)) await E.importFile(S, f.file, doc, { autoCrop: f.kind === "image" && f.scanned ? (c) => detectQuad(c) : null });
  if (!doc.pages.length) throw new Error("Nothing could be read from those files.");
  await S.put(doc);
  if (r.op === "pdf") { const bytes = await E.toPdf(S, doc); outFiles.push({ name: `${E.safeName(doc.title)}.pdf`, blob: new Blob([bytes], { type: "application/pdf" }) }); Object.assign(bot, { status: "done", tool: true, files: outFiles, content: `Your PDF is ready (${doc.pages.length} page${doc.pages.length === 1 ? "" : "s"}). It's also saved in Simrah Docs.`, actions: [{ label: "Open in Docs", path: `/docs/${doc.id}` }] }); return; }
  if (r.op === "word") {
    if (!E.hasText(doc)) { Object.assign(bot, { status: "done", tool: true, content: "This file is a picture of pages with no text inside. Open it in Docs and choose **Read the text** (Simrah's AI), then save it as Word.", actions: [{ label: "Read the text with Simrah's AI", path: `/docs/${doc.id}?do=text` }, { label: "Open in Docs", path: `/docs/${doc.id}` }] }); return; }
    const { buildDocx } = await import("../research/docx.js");
    outFiles.push({ name: `${E.safeName(doc.title)}.docx`, blob: new Blob([await buildDocx({ title: doc.title, sections: [{ title: null, md: E.docText(doc) }] }).arrayBuffer()], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }) });
    Object.assign(bot, { status: "done", tool: true, files: outFiles, content: "Here's the editable Word document.", actions: [{ label: "Open in Docs", path: `/docs/${doc.id}` }] }); return;
  }
  Object.assign(bot, { status: "done", tool: true, content: "Opening it in Simrah Docs…" });
  setTimeout(() => go(`/docs/${doc.id}${r.args?.do ? `?do=${r.args.do}` : ""}`), 300);
}
