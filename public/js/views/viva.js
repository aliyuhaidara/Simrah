import { api } from "../api.js";
import { go } from "../main.js";
import { canSpeak } from "../voice.js";
import { companionFace, confirmDialog, h, icon, plural, ring, speak, stopSpeaking, toast } from "../ui.js";
import { exportButton, heading, para } from "../export.js";
import { listen as hear, Recognition } from "../listen.js";

/*
 * v1.13 Oral exam: Simrah asks five questions out loud, the learner answers by speaking (the phone turns speech into
 * text, which they can correct) or by typing, and Simrah marks each answer, probes weak ones and writes a report.
 */
const VOICE_KEY = "lwm-viva-voice";
const voicePref = () => { try { return localStorage.getItem(VOICE_KEY) !== "0"; } catch { return true; } };
const saveVoice = (on) => { try { localStorage.setItem(VOICE_KEY, on ? "1" : "0"); } catch { /* private mode */ } };
const when = (iso) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
const band = (score) => (score >= 70 ? "good" : score >= 50 ? "ok" : "low");

export async function viva({ main, setTitle, params, query, onCleanup }) {
  const info = await api.get(`/api/packs/${params.id}/viva`);
  setTitle("Oral exam", `/pack/${params.id}`);
  main.className = "main viva-page";
  let voiceOn = voicePref() && canSpeak();
  let session = null, starting = false;
  const stopMic = () => { const s = session; session = null; s?.stop(); };
  onCleanup(() => { stopMic(); stopSpeaking(); });

  const say = (text) => { if (voiceOn) speak(text); };
  const voiceBtn = () => {
    const b = h("button", { class: "chip", type: "button", "aria-pressed": String(voiceOn) }, icon(voiceOn ? "speaker" : "stop"), voiceOn ? " Reading aloud" : " Silent");
    b.addEventListener("click", () => {
      voiceOn = !voiceOn;
      saveVoice(voiceOn);
      if (!voiceOn) stopSpeaking();
      b.replaceWith(voiceBtn());
    });
    return b;
  };

  if (query.get("id")) return showSession(await api.get(`/api/viva/${query.get("id")}`));
  intro();

  function intro() {
    const off = !info.on ? "Oral exams are switched off at the moment." : !info.ai ? "Oral exams need the AI engine, which isn't switched on yet." : "";
    const start = h("button", { class: "btn big block", type: "button", disabled: !!off }, icon("mic"), "Start the oral exam");
    start.addEventListener("click", async () => {
      start.disabled = true;
      start.replaceChildren(h("i", { class: "boot-mark small" }), " Simrah is preparing your first question…");
      try {
        const s = await api.post(`/api/packs/${params.id}/viva`, query.get("topic") ? { topicId: query.get("topic") } : {});
        history.replaceState(history.state, "", `/pack/${params.id}/viva?id=${s.id}`);
        showSession(s, s.greeting);
      } catch (e) {
        toast(e.message, "error");
        start.disabled = false;
        start.replaceChildren(icon("mic"), "Start the oral exam");
      }
    });
    main.replaceChildren(
      h("div", { class: "card viva-intro" },
        h("div", { class: "viva-face" }, companionFace(96)),
        h("h2", null, "Oral exam with Simrah"),
        h("p", { class: "muted" }, `${info.title}: ${plural(info.questions, "question")}, asked out loud, like a real viva, oral exam or interview panel.`),
        h("ul", { class: "viva-how" },
          h("li", null, icon("speaker"), h("span", null, "Simrah reads each question aloud.")),
          h("li", null, icon("mic"), h("span", null, Recognition ? "Answer by talking, or type if you prefer. You can fix the words before you send." : "Type your answers. (This browser can't listen; Chrome can.)")),
          h("li", null, icon("target"), h("span", null, "She marks each answer, asks a follow-up when something is missing, and gives you a report at the end."))),
        h("div", { class: "row wrap", style: { gap: "8px", margin: "4px 0 14px" } }, voiceBtn()),
        off ? h("p", { class: "notice small" }, off) : null,
        start),
      info.history.length ? h("h3", { class: "section-title" }, "Your oral exams") : null,
      info.history.length ? h("div", { class: "card" }, info.history.map((s) =>
        h("a", { class: "viva-past", href: `/pack/${params.id}/viva?id=${s.id}`, "data-link": "" },
          h("span", null, when(s.createdAt)), s.finished ? h("b", { class: `viva-score ${band(s.score)}` }, `${s.score}%`) : h("small", { class: "muted" }, "not finished")))) : null);
  }

  function showSession(s, greeting = "") {
    if (s.finished) return report(s);
    const current = s.turns.at(-1);
    const prev = s.turns.at(-2);
    const answer = h("textarea", { class: "input viva-answer", rows: 5, maxlength: 3000, placeholder: Recognition ? "Tap the microphone and speak, or type your answer…" : "Type your answer…", "aria-label": "Your answer" });
    const mic = h("button", { class: "viva-mic", type: "button", "aria-label": "Answer by speaking", hidden: !Recognition }, icon("mic"));
    const micNote = h("small", { class: "muted viva-mic-note" }, Recognition ? "Tap to speak" : "");
    const send = h("button", { class: "btn big", type: "button" }, icon("send"), "Send answer");
    const replay = h("button", { class: "icon-btn soft", type: "button", "aria-label": "Hear the question again", title: "Hear it again", hidden: !canSpeak() }, icon("speaker"));
    replay.addEventListener("click", () => speak(current.question));

    // Speech to text: whatever was typed stays, and what is heard is added after it.
    const idle = () => { mic.classList.remove("on"); micNote.textContent = "Tap to speak"; };
    const listen = async () => {
      if (!Recognition || starting) return;
      if (session) { stopMic(); idle(); return; }
      stopSpeaking();
      starting = true;
      const base = answer.value.trim();
      const s = await hear({
        alive: () => answer.isConnected && !answer.disabled,
        onText: (fin, interim) => { answer.value = [base, fin, interim].filter(Boolean).join(" ").slice(0, 3000); },
        onStop: () => { if (session === s) session = null; idle(); },
      });
      starting = false;
      if (!s) return;
      session = s;
      mic.classList.add("on");
      micNote.textContent = "Listening… tap to stop";
    };
    mic.addEventListener("click", listen);

    send.addEventListener("click", async () => {
      const text = answer.value.trim();
      if (text.length < 2 && !(await confirmDialog("Send without an answer?", "Simrah will count it as \"I don't know\" and move on.", "Send"))) return;
      stopMic();
      stopSpeaking();
      send.disabled = answer.disabled = mic.disabled = true;
      const slow = setTimeout(() => (thinking.textContent = "Still thinking… the AI is busy, so this can take a little longer."), 15000);
      thinking.hidden = false;
      try {
        const next = await api.post(`/api/viva/${s.id}/answer`, { answer: text });
        clearTimeout(slow);
        showSession(next);
      } catch (e) {
        clearTimeout(slow);
        thinking.hidden = true;
        toast(e.message, "error");
        send.disabled = answer.disabled = mic.disabled = false;
      }
    });
    const thinking = h("p", { class: "viva-thinking", hidden: true }, h("i", { class: "boot-mark small" }), " Simrah is listening to your answer…");

    main.replaceChildren(
      h("div", { class: "viva-top" },
        h("div", { class: "viva-steps", "aria-label": `Question ${s.n} of ${s.total}` }, Array.from({ length: s.total }, (_, i) => h("i", { class: i < s.n - 1 ? "done" : i === s.n - 1 ? "now" : "" }))),
        voiceBtn()),
      prev ? h("div", { class: `viva-feedback ${prev.marks >= 7 ? "good" : prev.marks >= 5 ? "ok" : "low"}` },
        h("div", { class: "row between" }, h("b", null, "On your last answer"), h("span", { class: `viva-marks ${prev.marks >= 7 ? "good" : prev.marks >= 5 ? "ok" : "low"}` }, `${prev.marks}/10`)),
        h("p", null, prev.feedback)) : null,
      h("div", { class: "viva-q" },
        h("div", { class: "viva-who" }, companionFace(44), h("div", null, h("b", null, "Simrah"), h("small", { class: "muted" }, `${current.followUp ? "Follow-up" : `Question ${s.n} of ${s.total}`} · ${current.topicTitle}`))),
        greeting ? h("p", { class: "muted small", style: { margin: "8px 0 0" } }, greeting) : null,
        h("p", { class: "viva-question" }, current.question),
        replay),
      h("div", { class: "viva-answer-box" },
        answer,
        h("div", { class: "viva-controls" }, h("div", { class: "viva-mic-wrap" }, mic, micNote), send)),
      thinking);
    say([greeting, prev ? prev.feedback : "", current.question].filter(Boolean).join(" "));
  }

  function report(s) {
    const r = s.report || {};
    // v1.14 the report, with every question and answer, as a Simrah PDF or Word file.
    const list = (xs) => (xs || []).map((x) => ({ t: "li", ordered: false, n: 1, depth: 0, runs: [{ text: x }] }));
    const reportDoc = () => ({
      title: `Oral exam${info.title ? `: ${info.title}` : ""}`,
      kind: "Oral exam report",
      subtitle: `Score ${s.score}% · ${plural(s.turns.length, "question")} · ${when(s.createdAt)}`,
      blocks: [
        ...(r.verdict ? [para(r.verdict)] : []),
        ...(r.strengths?.length ? [heading("What you did well", 3), ...list(r.strengths)] : []),
        ...(r.gaps?.length ? [heading("What to work on", 3), ...list(r.gaps)] : []),
        ...(r.tip ? [{ t: "p", tone: "quote", runs: [{ text: r.tip }] }] : []),
        ...(r.revisit?.length ? [heading("Go back to", 3), ...list(r.revisit.map((x) => x.title))] : []),
        heading("Questions and your answers"),
        ...s.turns.flatMap((t, i) => [
          { t: "p", runs: [{ text: `${i + 1}. `, b: true }, { text: t.question, b: true }] },
          { t: "p", tone: "you", runs: [{ text: t.answer || "(no answer)" }] },
          { t: "p", runs: [{ text: `${t.marks}/10 · `, b: true }, { text: t.feedback || "" }] },
        ]),
      ],
    });
    stopSpeaking();
    main.replaceChildren(
      h("div", { class: "card viva-report" },
        h("div", { class: "row", style: { gap: "16px", alignItems: "center" } },
          ring(s.score, `${s.score}%`, `viva-ring ${band(s.score)}`),
          h("div", null, h("h2", { style: { margin: "0 0 4px" } }, s.score >= 70 ? "Excellent oral exam" : s.score >= 50 ? "A solid oral exam" : "A good first try"), h("p", { class: "muted small", style: { margin: 0 } }, `${when(s.createdAt)} · ${plural(s.turns.length, "question")}`))),
        r.verdict ? h("p", { class: "viva-verdict" }, r.verdict) : null,
        r.strengths?.length ? h("div", { class: "viva-list good" }, h("h4", null, icon("check"), " What you did well"), h("ul", null, r.strengths.map((x) => h("li", null, x)))) : null,
        r.gaps?.length ? h("div", { class: "viva-list low" }, h("h4", null, icon("target"), " What to work on"), h("ul", null, r.gaps.map((x) => h("li", null, x)))) : null,
        r.tip ? h("p", { class: "notice info small" }, icon("bulb"), " ", r.tip) : null,
        r.revisit?.length ? h("div", { class: "viva-revisit" }, h("h4", null, "Go back to"), r.revisit.map((t) => h("a", { class: "btn soft small", href: `/topic/${t.topicId}/learn`, "data-link": "" }, icon("play"), t.title))) : null,
        h("div", { class: "row wrap", style: { gap: "8px", marginTop: "16px" } },
          h("button", { class: "btn", type: "button", onclick: () => go(`/pack/${s.packId}/viva`) }, icon("mic"), "Another oral exam"),
          exportButton(reportDoc, { label: "Save report", cls: "btn soft" }),
          h("a", { class: "btn ghost", href: `/pack/${s.packId}`, "data-link": "" }, "Back to the course"))),
      h("details", { class: "card viva-transcript" }, h("summary", null, "Questions and your answers"),
        s.turns.map((t, i) => h("div", { class: "viva-turn" },
          h("p", null, h("b", null, `${i + 1}. `), t.question),
          h("p", { class: "muted" }, t.answer || "(no answer)"),
          h("p", { class: "small" }, h("b", null, `${t.marks}/10 · `), t.feedback)))));
    if (voiceOn && r.verdict) speak(`You scored ${s.score} percent. ${r.verdict}`);
  }
}
