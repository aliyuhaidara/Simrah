import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { config } from "./config.js";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { featureOn } from "./control.js";
import { localParts, zoneOf } from "./timetable.js";

/*
 * Simrah on WhatsApp (v1.9), through Meta's WhatsApp Cloud API.
 *  - A learner connects their number from Me → Simrah on WhatsApp: the app gives a code, and the learner sends
 *    "LINK <code>" to Simrah's WhatsApp number (the button opens WhatsApp with it typed in).
 *  - A photo of a question → Quick Solve, answered in the chat and saved in the app. A photo with the caption
 *    "mark" → examiner marking. A typed question → Quick Solve. Same allowance and answer bank as the app.
 *  - Morning quiz: three questions from the learner's own courses, weakest topics first, one at a time, answered
 *    with A, B, C or D. Answers count towards the learner's progress like practice in the app.
 * WhatsApp only lets a business message someone freely within 24 hours of their last message. Outside that, the
 * morning message must be an approved template (WHATSAPP_QUIZ_TEMPLATE); without one, the quiz waits for the learner.
 */
const DAY = 86400000;
const QUIZ_AT = 7 * 60; // 7 am, learner's time
const LETTERS = ["A", "B", "C", "D", "E", "F"];
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const waConfigured = () => !!(config.whatsapp.token && config.whatsapp.phoneId);
export const waEnabled = () => waConfigured() && featureOn("whatsapp");
export const readWa = (user) => parse(user?.wa, {}) || {};
const saveWa = (userId, wa) => db.run("UPDATE users SET wa=? WHERE id=?", json(wa), userId);

/* ---------- Meta's API ---------- */

export async function graph(path, { method = "GET", body } = {}) {
  const res = await fetch(`${config.whatsapp.apiBase}/${config.whatsapp.version}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${config.whatsapp.token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`WhatsApp ${res.status}: ${data?.error?.message || res.statusText}`);
  return data;
}
const send = (to, payload) => graph(`${config.whatsapp.phoneId}/messages`, { method: "POST", body: { messaging_product: "whatsapp", to, ...payload } });

/** Plain text, split at paragraph breaks into WhatsApp's 4,096-character limit. */
export async function sendText(to, text) {
  const parts = [];
  let cur = "";
  for (const para of String(text).split(/\n\n/)) {
    if (cur && cur.length + para.length + 2 > 3900) { parts.push(cur); cur = ""; }
    cur += (cur ? "\n\n" : "") + para.slice(0, 3900);
  }
  if (cur) parts.push(cur);
  for (const body of parts.slice(0, 4)) await send(to, { type: "text", text: { body, preview_url: true } });
}

/** An approved template. WhatsApp refuses new lines, tabs and long runs of spaces inside a parameter. */
export function sendTemplate(to, name, params = []) {
  const clean = (p) => String(p).replace(/[\n\t]+/g, " ").replace(/ {4,}/g, "   ").trim().slice(0, 900);
  return send(to, {
    type: "template",
    template: { name, language: { code: config.whatsapp.lang }, ...(params.length ? { components: [{ type: "body", parameters: params.map((p) => ({ type: "text", text: clean(p) })) }] } : {}) },
  });
}

/** Downloads a photo or document someone sent: { mime, data (base64) }. */
async function media(id) {
  const info = await graph(id);
  const res = await fetch(info.url, { headers: { Authorization: `Bearer ${config.whatsapp.token}` }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`WhatsApp media ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 6 * 1048576) throw new HttpError(413, "That file is too large. Send a closer photo of just the question.");
  return { mime: String(info.mime_type || "image/jpeg").split(";")[0], data: buf.toString("base64") };
}

/** Meta signs each webhook with the app secret (HMAC-SHA256 of the exact bytes). */
export function webhookSignatureValid(raw, header) {
  if (!config.whatsapp.appSecret) return true; // not set up: accepted, and the command centre says so
  const want = "sha256=" + createHmac("sha256", config.whatsapp.appSecret).update(raw).digest("hex");
  const got = String(header || "");
  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

/* ---------- connecting a learner ---------- */

const code = () => Array.from(randomBytes(6), (b) => ALPHABET[b % ALPHABET.length]).join("");
export function waStatus(user) {
  const wa = readWa(user);
  return {
    available: waEnabled(),
    number: config.whatsapp.number || "",
    connected: !!user.wa_phone,
    phone: user.wa_phone ? `+${user.wa_phone.slice(0, -4).replace(/\d/g, "•")}${user.wa_phone.slice(-4)}` : "",
    quiz: wa.quiz !== false,
    morning: !!config.whatsapp.quizTemplate,
  };
}
/** A fresh code to send from WhatsApp, and the wa.me link that types it in. */
export function linkCode(user) {
  const wa = readWa(user);
  wa.code = code();
  wa.codeAt = now();
  saveWa(user.id, wa);
  const text = `LINK ${wa.code}`;
  return { code: wa.code, text, link: config.whatsapp.number ? `https://wa.me/${config.whatsapp.number}?text=${encodeURIComponent(text)}` : "" };
}
export function unlink(user) {
  const wa = readWa(user);
  delete wa.state;
  db.run("UPDATE users SET wa_phone=NULL, wa=? WHERE id=?", json(wa), user.id);
}
export function setQuiz(user, on) {
  saveWa(user.id, { ...readWa(user), quiz: !!on });
}

/* ---------- turning answers into WhatsApp text ---------- */

/** Markdown → WhatsApp's own formatting (*bold*, _italic_), with headings bold and links written out. */
export function waText(md) {
  return String(md || "")
    .replace(/\r/g, "")
    .replace(/^#{1,6}\s*(.+)$/gm, "*$1*")
    .replace(/\*\*(.+?)\*\*/g, "*$1*")
    .replace(/__(.+?)__/g, "_$1_")
    .replace(/`{1,3}([^`]*)`{1,3}/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, "$1 ($2)")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
const appLink = (path) => (config.origin ? `${config.origin}${path}` : "");
const firstName = (u) => String(u?.name || "").split(" ")[0] || "there";

const HELP = (u) => `Hi ${firstName(u)}! I'm ${config.assistantName} 👋🏽

📸 *Send a photo* of any question and I'll solve it step by step.
✍🏽 *Type a question* and I'll answer it.
📝 *Send a photo of your written answer* with the caption *mark* (or *mark waec*), and I'll mark it like an examiner.
🧠 Send *quiz* for 3 quick questions from your courses.

Send *stop* to pause the morning quiz, *start* to turn it back on.`;

/* ---------- the morning quiz ---------- */

function pickQuiz(userId) {
  const rows = db.all(`SELECT q.id, q.topic_id, q.prompt, q.options, q.answer, q.explanation, q.type,
      (SELECT COUNT(*) FROM attempts a WHERE a.user_id=? AND a.question_id=q.id) AS seen,
      (SELECT AVG(a.correct) FROM attempts a WHERE a.user_id=? AND a.topic_id=q.topic_id) AS acc
    FROM questions q JOIN packs p ON p.id=q.pack_id
    WHERE p.user_id=? AND q.type IN ('mcq','tf') ORDER BY RANDOM() LIMIT 300`, userId, userId, userId);
  const usable = rows.filter((q) => parse(q.options, []).length >= 2 && Number.isInteger(Number(q.answer)));
  // Weak topics first, then questions never seen; one question per topic so the three cover different things.
  usable.sort((a, b) => (a.acc ?? 0.5) - (b.acc ?? 0.5) || a.seen - b.seen);
  const out = [];
  const topics = new Set();
  for (const q of usable) {
    if (topics.has(q.topic_id) && usable.length > 6) continue;
    topics.add(q.topic_id);
    out.push(q.id);
    if (out.length === 3) break;
  }
  return out;
}
const plainQ = (t) => String(t || "").replace(/\*\*|__|`/g, "").trim();
function questionText(q, i, n) {
  if (q.type === "tf") return `*Question ${i + 1} of ${n}*\n\n${plainQ(q.prompt)}\n\nReply *T* (true) or *F* (false).`;
  const opts = parse(q.options, []);
  return `*Question ${i + 1} of ${n}*\n\n${plainQ(q.prompt)}\n\n${opts.map((o, k) => `${LETTERS[k]}. ${plainQ(o)}`).join("\n")}\n\nReply with the letter.`;
}
async function startQuiz(user, to) {
  const ids = pickQuiz(user.id);
  if (!ids.length) return sendText(to, `You don't have practice questions yet, ${firstName(user)}. Add a course in the app (or a subject from the School hub) and I'll quiz you from it.${appLink("/") ? `\n\n${appLink("/")}` : ""}`);
  const wa = readWa(user);
  wa.state = { quiz: ids, i: 0, right: 0, at: now() };
  wa.quizDay = localParts(new Date(), zoneOf(user)).date;
  saveWa(user.id, wa);
  const q = db.get("SELECT * FROM questions WHERE id=?", ids[0]);
  return sendText(to, `🧠 Your ${ids.length} quick questions, ${firstName(user)}.\n\n${questionText(q, 0, ids.length)}`);
}
/** Returns true when the message was an answer to the quiz in progress. */
async function answerQuiz(user, to, body) {
  const wa = readWa(user);
  const st = wa.state;
  if (!st?.quiz?.length || Date.now() - Date.parse(st.at) > DAY) return false;
  const q = db.get("SELECT * FROM questions WHERE id=?", st.quiz[st.i]);
  if (!q) { delete wa.state; saveWa(user.id, wa); return false; }
  const reply = body.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  // True/false questions are stored with the options True and False, so T and F mean the first and second.
  const opts = parse(q.options, []);
  const k = q.type === "tf" && /^(T|TRUE)$/.test(reply) ? 0 : q.type === "tf" && /^(F|FALSE)$/.test(reply) ? 1
    : /^[A-F]$/.test(reply) ? LETTERS.indexOf(reply) : /^[1-6]$/.test(reply) ? Number(reply) - 1 : -1;
  if (k < 0 || k >= opts.length) return false;
  const correct = Number(q.answer) === k;
  db.run("INSERT INTO attempts (user_id, question_id, topic_id, pack_id, correct, mode, created_at) VALUES (?,?,?,?,?,'whatsapp',?)", user.id, q.id, q.topic_id, q.pack_id, correct ? 1 : 0, now());
  const right = q.type === "tf" ? plainQ(opts[Number(q.answer)]) : `${LETTERS[Number(q.answer)]}. ${plainQ(opts[Number(q.answer)])}`;
  let msg = correct ? "✅ Correct!" : `❌ Not quite. The answer is *${right}*.`;
  if (q.explanation) msg += `\n\n${waText(q.explanation).slice(0, 700)}`;
  st.right += correct ? 1 : 0;
  st.i++;
  if (st.i < st.quiz.length) {
    st.at = now();
    const next = db.get("SELECT * FROM questions WHERE id=?", st.quiz[st.i]);
    msg += next ? `\n\n${questionText(next, st.i, st.quiz.length)}` : "";
    wa.state = st;
  } else {
    msg += `\n\n🎯 You got *${st.right} of ${st.quiz.length}*. ${st.right === st.quiz.length ? "Excellent work!" : "Those topics will come up again so you can master them."} See you tomorrow morning.`;
    delete wa.state;
  }
  saveWa(user.id, wa);
  await sendText(to, msg);
  return true;
}

/** Every few minutes: at 7 am (learner's time), the morning quiz to everyone who has it on. */
let quizRunning = false;
export async function runMorningQuiz(at = new Date()) {
  if (quizRunning || !waEnabled()) return { sent: 0 };
  quizRunning = true;
  let sent = 0;
  try {
    for (const user of db.all("SELECT * FROM users WHERE wa_phone IS NOT NULL AND COALESCE(suspended,0)=0")) {
      const wa = readWa(user);
      if (wa.quiz === false) continue;
      const lp = localParts(at, zoneOf(user));
      if (lp.minutes < QUIZ_AT || lp.minutes > QUIZ_AT + 180 || wa.quizDay === lp.date || wa.offeredDay === lp.date) continue;
      const open = wa.lastIn && at.getTime() - Date.parse(wa.lastIn) < DAY - 3600000; // inside WhatsApp's 24-hour window
      try {
        if (open) {
          await startQuiz(user, user.wa_phone);
          saveWa(user.id, { ...readWa(db.get("SELECT * FROM users WHERE id=?", user.id)), quizDay: lp.date }); // the morning it was meant for
        }
        else if (config.whatsapp.quizTemplate) {
          await sendTemplate(user.wa_phone, config.whatsapp.quizTemplate, [firstName(user)]);
          saveWa(user.id, { ...readWa(user), offeredDay: lp.date });
        } else continue;
        sent++;
      } catch (e) {
        console.warn("[whatsapp] morning quiz", user.id, e.message);
        saveWa(user.id, { ...readWa(user), offeredDay: lp.date });
      }
    }
  } finally {
    quizRunning = false;
  }
  return { sent };
}

/* ---------- incoming messages ---------- */

let deps = { assertBudget: () => {} };
/** The routes hand over the AI budget check (kept there with the rest of the routes). */
export const configureWhatsApp = (d) => (deps = { ...deps, ...d });

const EXAMS = ["waec", "neco", "bece", "university", "professional"];
const seen = (id) => !db.run("INSERT OR IGNORE INTO wa_seen (id, at) VALUES (?,?)", id, now()).changes;

/** Handles one webhook body from Meta (already checked). Never throws. */
export async function handleWebhook(payload) {
  if (!waEnabled()) return;
  for (const entry of payload?.entry || [])
    for (const change of entry.changes || [])
      for (const m of change.value?.messages || []) {
        if (!m?.id || !m.from || seen(m.id)) continue;
        await handleMessage(m).catch((e) => console.error("[whatsapp] message", e));
      }
  db.run("DELETE FROM wa_seen WHERE at < ?", new Date(Date.now() - 3 * DAY).toISOString());
}

async function handleMessage(m) {
  const from = String(m.from).replace(/\D/g, "");
  const body = m.type === "text" ? String(m.text?.body || "") : m.type === "button" ? String(m.button?.text || "") : m.type === "interactive" ? String(m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || "") : "";
  const caption = String(m.image?.caption || m.document?.caption || "");
  const words = body.trim().toUpperCase();

  // Connecting: "LINK ABC123" from the app's button.
  const link = /\bLINK\s+([A-Z0-9]{6})\b/.exec(words);
  if (link) {
    const user = db.all("SELECT * FROM users WHERE wa LIKE ? AND COALESCE(suspended,0)=0", `%"code":"${link[1]}"%`).find((u) => readWa(u).code === link[1]);
    const wa = user && readWa(user);
    if (!user || Date.now() - Date.parse(wa.codeAt || 0) > DAY) return sendText(from, `That code has expired or isn't right. Open ${config.appName} → Me → Simrah on WhatsApp and tap Connect again.`);
    db.run("UPDATE users SET wa_phone=NULL WHERE wa_phone=? AND id<>?", from, user.id); // a number belongs to one account
    delete wa.code;
    wa.lastIn = now();
    db.run("UPDATE users SET wa_phone=?, wa=? WHERE id=?", from, json(wa), user.id);
    return sendText(from, `✅ Connected! This WhatsApp is now linked to your ${config.appName} account.\n\n${HELP(user)}`);
  }

  const user = db.get("SELECT * FROM users WHERE wa_phone=? AND COALESCE(suspended,0)=0", from);
  if (!user) return sendText(from, `Hi! I'm ${config.assistantName} from ${config.appName} 👋🏽\n\nTo use me here, connect this number first: open ${config.appName}, go to *Me → Simrah on WhatsApp* and tap *Connect*.${appLink("/me") ? `\n\n${appLink("/me")}` : ""}${appLink("/") ? `\n\nNew here? Join free: ${appLink("/")}` : ""}`);
  saveWa(user.id, { ...readWa(user), lastIn: now() });

  try {
    if (m.type === "image" || m.type === "document") {
      const file = await media((m.image || m.document).id);
      if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.mime)) return sendText(from, "Send a photo (JPG or PNG) or a PDF, please.");
      const cap = caption.trim();
      if (/^mark\b/i.test(cap)) return await markFromWhatsApp(user, from, file, cap);
      return await solveFromWhatsApp(user, from, { file, question: cap });
    }
    // v2.64 Simrah Next: a full assistant on WhatsApp (voice notes, the trader's book, routines, local answers, any question).
    const { nextOn } = await import("./simrahNext.js");
    const full = nextOn("whatsappChat", user);
    let said = body;
    if (full && (m.type === "audio" || m.type === "voice")) {
      const clip = await media((m.audio || m.voice).id);
      const { hear } = await import("./hear.js");
      const lang = (await import("./simrahNext.js")).prefsOf(user.id).lang || "en";
      said = (await hear(user, { audio: clip.data, mime: clip.mime.replace("audio/ogg; codecs=opus", "audio/ogg"), lang })).text;
      if (!said) return sendText(from, "I couldn't hear that clearly. Please say it again, or type it.");
    } else if (m.type !== "text" && m.type !== "button" && m.type !== "interactive") return sendText(from, "I can read photos, PDFs, voice notes and text messages. Send a photo of your question, or type it.");
    if (full && said.trim().length >= 2 && !/^(QUIZ|READY|YES|START QUIZ|STOP|START|UNLINK|HI|HELLO|HEY|HELP|MENU)\W*$/i.test(said.trim())) {
      if (await answerQuiz(user, from, said)) return;
      return await chatFromWhatsApp(user, from, said.trim().slice(0, 4000));
    }
    if (await answerQuiz(user, from, body)) return;
    if (/^(HI|HELLO|HEY|HELP|MENU|START OVER|SALAM|ASSALAMU ALAIKUM|GOOD (MORNING|AFTERNOON|EVENING))\W*$/.test(words)) return sendText(from, HELP(user));
    if (/^(QUIZ|READY|YES|START QUIZ)\W*$/.test(words)) return startQuiz(user, from);
    if (/^STOP\W*$/.test(words)) { setQuiz(user, false); return sendText(from, "The morning quiz is paused. Send *start* to turn it back on. You can still send me questions any time."); }
    if (/^START\W*$/.test(words)) { setQuiz(user, true); return sendText(from, "The morning quiz is on. I'll send 3 questions every morning. Send *quiz* to do them now."); }
    if (/^UNLINK\W*$/.test(words)) { unlink(user); return sendText(from, `This number is no longer linked to ${config.appName}. You can connect again from the app.`); }
    if (body.trim().length < 3) return sendText(from, HELP(user));
    return await solveFromWhatsApp(user, from, { question: body.trim().slice(0, 6000) });
  } catch (e) {
    const msg = e instanceof HttpError ? e.message : "Something went wrong on my side. Please try again in a moment.";
    if (!(e instanceof HttpError)) console.error("[whatsapp]", e);
    return sendText(from, msg);
  }
}

/** v2.64 Simrah Next on WhatsApp: her own tools first (no AI), then a short AI answer in the person's language and manner. */
async function chatFromWhatsApp(user, to, text) {
  const { CARE_RULE, careText, inDanger } = await import("../public/js/care.js"), danger = inDanger(text); // v3.4 the help lines first, whatever else is on
  if (danger) { const { tongueOf } = await import("../public/js/mind/tongue.js"); await sendText(to, waText(careText(danger, tongueOf(text) || "en")).slice(0, 3500)); }
  const { answerNext } = await import("./routes/next.js");
  const tz = zoneOf(user) || "Africa/Lagos";
  const a = danger ? null : await answerNext(user, text, { tz });
  if (a?.card || a?.md) return sendText(to, waText(a.card?.md || a.md).slice(0, 3500));
  if (a?.pay) return sendText(to, `💳 To pay safely, open ${config.appName} and say the same thing in Simrah AI: you'll see the details and confirm before any money moves.${appLink("/chat") ? `\n\n${appLink("/chat")}` : ""}`);
  const { aiEnabled } = await import("./config.js");
  const { overBudget } = await import("./cost.js");
  if (danger && (!aiEnabled() || overBudget())) return;
  if (!aiEnabled() || overBudget()) return sendText(to, "I can't answer general questions right now. Try again later, or send a photo of a school question.");
  const { chatLines } = await import("./simrahNext.js");
  const { completeFull } = await import("./engine/ai.js");
  const day = new Date().toISOString().slice(0, 10);
  const n = db.get("SELECT COUNT(*) AS n FROM ai_usage WHERE user_id=? AND purpose='whatsapp-chat' AND created_at>=?", user.id, day)?.n || 0;
  if (user.role !== "admin" && n >= 40) return sendText(to, "That's 40 messages today on WhatsApp. I'll be ready again tomorrow, or continue in the app.");
  const first = String(user.name || "").split(" ")[0];
  const system = [danger ? `${CARE_RULE} The help lines were already sent to them a moment ago.` : "", `You are ${config.assistantName}, a friendly, accurate assistant for people in Nigeria, chatting on WhatsApp. Today is ${day}. Keep answers short for a phone screen (under 180 words unless asked), use WhatsApp formatting (*bold*, _italic_, simple lists), no tables, no markdown headings. If you are not sure of a fact, say so.`, first ? `You are talking to ${first}.` : "", ...chatLines(user, {})].filter(Boolean).join("\n\n");
  const r = await completeFull({ purpose: "whatsapp-chat", task: "whatsapp", userId: user.id, maxTokens: 900, fast: true, system, messages: [{ role: "user", content: text }], reasoningEffort: "minimal" });
  await sendText(to, waText(r.text || "Sorry, I lost my words there. Please ask again.").slice(0, 3800));
}

async function solveFromWhatsApp(user, to, { question = "", file = null }) {
  const { runSolve } = await import("./solving.js");
  await sendText(to, file ? "📸 Got it! Working on your question…" : "✍🏽 Working on it…").catch(() => {});
  const { row, reused } = await runSolve(user, { question, file, mode: "steps" }, deps);
  const ex = parse(row.extra, {}) || {};
  let msg = `*${row.subject || "Your question"}*${reused ? " ⚡" : ""}\n\n`;
  if (row.answer) msg += `*Answer:* ${waText(row.answer)}\n\n`;
  msg += waText(row.solution).slice(0, 3200);
  if (ex.check) msg += `\n\n✔️ ${waText(ex.check)}`;
  if (ex.similar) msg += `\n\n🎯 *Try one yourself:* ${waText(ex.similar)}`;
  if (appLink(`/solve/${row.id}`)) msg += `\n\nAsk follow-up questions in the app: ${appLink(`/solve/${row.id}`)}`;
  await sendText(to, msg);
}

async function markFromWhatsApp(user, to, file, caption) {
  const { runMarking } = await import("./routes/marking.js");
  const lower = caption.toLowerCase();
  const exam = EXAMS.find((e) => lower.includes(e)) || "other";
  const marks = Number(/(\d{1,3})\s*marks?/.exec(lower)?.[1]) || 0;
  const question = caption.replace(/^mark\b/i, "").replace(new RegExp(`\\b(${EXAMS.join("|")})\\b`, "ig"), "").replace(/\d{1,3}\s*marks?/i, "").trim();
  await sendText(to, "📝 Marking your answer like an examiner…").catch(() => {});
  const r = await runMarking(user, { files: [file], question, exam, marks }, deps);
  const res = parse(r.result, {});
  let msg = `*${r.subject || "Your answer"}: ${r.score} / ${r.total}*${res.grade ? ` (${res.grade})` : ""}\n\n${res.verdict || ""}`;
  if (res.strengths?.length) msg += `\n\n👍🏽 *What you did well*\n${res.strengths.slice(0, 3).map((s) => `• ${s}`).join("\n")}`;
  if (res.lost?.length) msg += `\n\n📉 *Where you lost marks*\n${res.lost.slice(0, 5).map((s) => `• ${s}`).join("\n")}`;
  if (res.tips?.length) msg += `\n\n💡 *Tip:* ${res.tips[0]}`;
  if (appLink(`/mark/${r.id}`)) msg += `\n\nSee the full marking scheme and a full-mark answer: ${appLink(`/mark/${r.id}`)}`;
  await sendText(to, msg);
}

/** For the command centre. */
export function waAdminStatus() {
  return {
    configured: waConfigured(),
    on: waEnabled(),
    number: config.whatsapp.number || "",
    webhook: config.origin ? `${config.origin}/whatsapp/webhook` : "/whatsapp/webhook",
    verifyTokenSet: !!config.whatsapp.verifyToken,
    signed: !!config.whatsapp.appSecret,
    quizTemplate: config.whatsapp.quizTemplate || "",
    reportTemplate: config.whatsapp.reportTemplate || "",
    connected: db.get("SELECT COUNT(*) AS n FROM users WHERE wa_phone IS NOT NULL").n,
  };
}
