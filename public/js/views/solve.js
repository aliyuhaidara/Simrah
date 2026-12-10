// Quick Solve: snap, upload or type any question and get the answer with the working.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { online } from "../offline.js";
import { confirmDialog, fmtBytes, h, icon, companionFace, mdEl, toast } from "../ui.js";
import { answerTools, chatBlocks, exportButton, heading, mdBlocks, para } from "../export.js";
import { allowanceMeter, outOfCard } from "../quota.js";

const MODES = {
  steps: ["Step by step", "The full working, one step at a time."],
  answer: ["Just the answer", "The answer first, with the shortest working."],
  explain: ["Explain it simply", "As if this topic is new to me."],
  hint: ["Hints only", "Don't tell me — point me the right way."],
};
const WAIT = ["Reading your question…", "Working it out…", "Checking the answer…", "Writing up the steps…"];
let draft = { text: "", mode: "steps" }; // survives moving between screens

/** Phone photos are several MB; the text in them stays readable at 1800 px, which is far smaller to send. */
export async function photoDataUrl(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}
export const readDataUrl = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error("That file couldn't be read.")); r.readAsDataURL(file); });
const ago = (iso) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

export async function solve({ main, setTitle, query }) {
  setTitle("Quick Solve");
  const info = await api.get("/api/solve");
  let file = null; // { url (data URL), name, size, kind }
  if (query.get("q")) draft.text = query.get("q");

  const text = h("textarea", { class: "input solve-text", rows: 3, maxlength: 6000, placeholder: "Type or paste a question — maths, a puzzle, an exam question, anything…", "aria-label": "Your question" }, draft.text);
  // v2.42.6 maths typed in is worked out on the phone as you type (no AI, works offline); Solve it still explains it.
  const local = h("div", { class: "solve-local", hidden: true, "aria-live": "polite" });
  let lt = 0;
  const tryLocal = () => { clearTimeout(lt); lt = setTimeout(async () => {
    const q = text.value.trim();
    const MS = await import("../chat/mathsolve.js").catch(() => null);
    const r = MS && !file && MS.looksMath(q) ? await MS.solveMath(q) : null;
    if (q !== text.value.trim()) return;
    local.hidden = !r;
    local.replaceChildren(...(r ? [h("small", { class: "tiny muted" }, icon("bolt"), " Worked out on your phone"), mdEl(r.md.replace(/\n\n\*Worked out on your phone[^*]*\*$/, ""))] : []));
  }, 350); };
  text.addEventListener("input", () => { draft.text = text.value; refresh(); tryLocal(); });
  const preview = h("div", { class: "solve-preview", hidden: true });
  const camera = h("input", { type: "file", accept: "image/*", capture: "environment", class: "sr-only", "aria-hidden": "true", tabindex: "-1" });
  const picker = h("input", { type: "file", accept: "image/*,application/pdf", class: "sr-only", "aria-hidden": "true", tabindex: "-1" });
  const go_ = h("button", { class: "btn big block", type: "button" }, icon("sparkle"), "Solve it");
  const err = h("p", { class: "form-error", role: "alert" });

  const drawPreview = () => {
    preview.hidden = !file;
    if (!file) return preview.replaceChildren();
    preview.replaceChildren(
      file.kind === "pdf" ? h("span", { class: "file-ico" }, "PDF") : h("img", { src: file.url, alt: "Your question" }),
      h("div", { class: "grow" }, h("b", null, file.kind === "pdf" ? file.name : "Photo added"), h("small", { class: "muted" }, `${fmtBytes(file.size)} · Simrah will read the question from it`)),
      h("button", { class: "icon-btn", type: "button", "aria-label": "Remove", onclick: () => { file = null; drawPreview(); refresh(); } }, icon("close")));
  };
  const take = async (f) => {
    if (!f) return;
    err.textContent = "";
    try {
      if (f.type === "application/pdf") {
        if (f.size > 4.5 * 1048576) throw new Error("That PDF is too large (limit 4.5 MB). Take a photo of just the question instead.");
        file = { url: await readDataUrl(f), name: f.name, size: f.size, kind: "pdf" };
      } else if (/^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name)) {
        const url = await photoDataUrl(f).catch(() => { throw new Error("That picture couldn't be opened. Try a JPG or PNG, or take a new photo."); });
        file = { url, name: f.name, size: Math.round(url.length * 0.75), kind: "image" };
      } else throw new Error("Add a photo (JPG, PNG) or a PDF of the question.");
      drawPreview();
      refresh();
    } catch (e) {
      err.textContent = e.message;
    }
  };
  camera.addEventListener("change", () => { take(camera.files[0]); camera.value = ""; });
  picker.addEventListener("change", () => { take(picker.files[0]); picker.value = ""; });
  // Paste a screenshot straight in (desktop).
  text.addEventListener("paste", (e) => {
    const img = [...(e.clipboardData?.files || [])].find((f) => /^image\//.test(f.type));
    if (img) { e.preventDefault(); take(img); }
  });

  const modes = h("div", { class: "solve-modes", role: "radiogroup", "aria-label": "How should Simrah answer?" });
  const drawModes = () => modes.replaceChildren(info.modes.filter((m) => MODES[m]).map((m) => {
    const b = h("button", { type: "button", class: "chip" + (draft.mode === m ? " on" : ""), role: "radio", "aria-checked": String(draft.mode === m), title: MODES[m][1] }, MODES[m][0]);
    b.addEventListener("click", () => { draft.mode = m; drawModes(); });
    return b;
  }));
  drawModes();

  const refresh = () => (go_.disabled = !info.ai || !online() || (!file && text.value.trim().length < 3) || (info.left !== null && info.left <= 0) || info.on === false);
  refresh();

  go_.addEventListener("click", async () => {
    err.textContent = "";
    go_.disabled = true;
    let n = 0;
    const label = go_.lastChild;
    label.textContent = WAIT[0];
    const timer = setInterval(() => (label.textContent = WAIT[Math.min(++n, WAIT.length - 1)]), 3500);
    try {
      const r = await api.post("/api/solve", { question: text.value.trim(), file: file?.url, mode: draft.mode });
      draft = { text: "", mode: draft.mode };
      go(`/solve/${r.id}`);
    } catch (e) {
      if (e.quota) return go("/solve", { replace: true }); // the week's allowance ran out (perhaps on another device): show that screen
      err.textContent = e.message;
      label.textContent = "Solve it";
      refresh();
    } finally {
      clearInterval(timer);
    }
  });
  text.addEventListener("keydown", (e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !go_.disabled) go_.click(); });

  const first = String(state.user.name).split(" ")[0];
  main.replaceChildren(
    h("div", { class: "solve-head" }, companionFace(52),
      h("div", null, h("h2", { class: "page-title" }, "Quick Solve"), h("p", { class: "lead" }, `Snap, upload or type any question, ${first}. I'll work it out and show you how.`))),
    !info.ai ? h("p", { class: "notice" }, "Quick Solve uses the AI engine, which isn't switched on yet.") : null,
    info.on === false ? h("p", { class: "notice" }, "Quick Solve is switched off at the moment. Your courses, flashcards and practice still work as usual.") : null,
    !online() ? h("p", { class: "notice info" }, icon("wifioff"), " Quick Solve needs a connection. Your saved courses still work offline.") : null,
    info.quota && info.left <= 0 ? outOfCard(info.quota, "solves", { onChange: () => go("/solve", { replace: true }) }) : null,
    h("div", { class: "card solve-box", hidden: !!(info.quota && info.left <= 0) },
      h("div", { class: "solve-pick" },
        h("button", { class: "solve-btn", type: "button", onclick: () => camera.click() }, h("span", { class: "sb-ico" }, icon("camera")), h("b", null, "Take a photo"), h("small", null, "of the question")),
        h("button", { class: "solve-btn", type: "button", onclick: () => picker.click() }, h("span", { class: "sb-ico" }, icon("image")), h("b", null, "Upload"), h("small", null, "a picture or PDF"))),
      preview,
      text,
      local,
      h("p", { class: "tiny muted", style: { margin: "10px 0 6px", fontWeight: 700, letterSpacing: ".04em", textTransform: "uppercase" } }, "How should I answer?"),
      modes,
      err,
      go_,
      info.quota ? allowanceMeter(info.quota, "solves", { compact: true }) : null,
      h("p", { class: "tiny muted center", style: { margin: "10px 0 0" } }, `${state.config.assistantName} can make mistakes — check important answers.`),
      camera, picker),
    state.config.features?.marking !== false ? h("a", { class: "card flat row-link mark-entry", href: "/mark", "data-link": "" },
      h("span", { class: "tt-ico" }, icon("mark")),
      h("span", { class: "grow" }, h("b", null, "Mark my written answer"), h("small", null, "Photograph a theory or essay answer and Simrah marks it like a WAEC or university examiner")),
      icon("next")) : null,
    info.recent.length ? h("div", { class: "row between" }, h("h3", { class: "section-title" }, "Recently solved", h("small", null, `${info.recent.length}`)), h("a", { class: "btn ghost small", href: "/history?kind=solve", "data-link": "" }, icon("history"), "Manage / delete")) : null,
    // v1.21: each solution can be deleted from here (and all of them from My history).
    info.recent.length ? h("div", { class: "solve-list" }, info.recent.map((r) => {
      const row = h("div", { class: "solve-row-wrap" },
        h("a", { class: "solve-row", href: `/solve/${r.id}`, "data-link": "" },
          h("span", { class: "sr-ico" }, icon(r.hadImage ? "image" : "pencil")),
          h("span", { class: "sr-body" }, h("b", null, r.question), h("small", null, [r.subject, r.answer ? `Answer: ${r.answer}` : r.mode === "hint" ? "Hints" : "", ago(r.createdAt)].filter(Boolean).join(" · "))),
          icon("next")),
        h("button", { class: "icon-btn soft sr-del", type: "button", "aria-label": `Delete: ${r.question}`, onclick: async () => {
          try { await api.del(`/api/solve/${r.id}`); row.remove(); toast("Deleted"); } catch (e) { toast(e.message, "error"); }
        } }, icon("trash")));
      return row;
    })) : h("div", { class: "solve-ideas" }, h("b", null, "Try me with"),
      h("div", { class: "explain-chips" }, ["Solve 3x + 7 = 25 and show each step", "A bat and a ball cost ₦1,100. The bat costs ₦1,000 more than the ball. How much is the ball?", "Explain the difference between a debit and a credit", "What is the next number: 2, 6, 12, 20, 30, ?"].map((q) => h("button", { class: "chip", type: "button", onclick: () => { text.value = draft.text = q; refresh(); text.focus(); } }, q)))),
  );
}

export async function solved({ main, setTitle, params }) {
  const r = await api.get(`/api/solve/${params.id}`);
  setTitle(r.subject || "Solution", "/solve");
  const thread = h("div", { class: "solve-thread" }, (r.thread || []).map(bubble));
  const convo = (r.thread || []).map((m) => ({ role: m.role, content: m.content })); // follow-ups, for saving (v1.14)
  const input = h("input", { class: "input", placeholder: "Ask a follow-up, or type your own answer to check…", maxlength: 2000, "aria-label": "Follow-up question" });
  const form = h("form", { class: "solve-follow" }, input, h("button", { class: "btn", type: "submit", "aria-label": "Send" }, icon("send")));
  const ask = async (message) => {
    if (!message.trim() || form.dataset.busy) return;
    form.dataset.busy = "1";
    input.value = "";
    thread.append(bubble({ role: "user", content: message }));
    const wait = h("div", { class: "msg assistant" }, h("div", { class: "typing" }, h("span"), h("span"), h("span")));
    thread.append(wait);
    wait.scrollIntoView({ block: "nearest", behavior: "smooth" });
    try {
      const answer = await api.post(`/api/solve/${r.id}/follow`, { message });
      wait.replaceWith(bubble(answer));
      convo.push({ role: "user", content: message }, { role: "assistant", content: answer.content });
    } catch (e) {
      wait.replaceWith(h("p", { class: "form-error" }, e.message));
    } finally {
      delete form.dataset.busy;
    }
  };
  form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value); });
  const again = (q) => go(`/solve?q=${encodeURIComponent(q)}`);
  const shareOn = state.config.features?.share !== false;
  const share = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const { solveCard, sharePicture } = await import("../share-card.js");
      const draw = ({ photo }) => solveCard({ question: r.question, answer: r.answer, solution: r.solution, subject: r.subject, name: state.user?.name?.split(" ")[0], photo });
      await sharePicture(draw, { filename: `simrah-solution-${r.id.slice(-6)}.png`, text: `Solved with Simrah 💡 Try it free: ${location.origin}` });
    } catch (err) { toast(err.message || "Couldn't make the picture."); } finally { btn.disabled = false; }
  };
  // v1.14 the whole solution, with any follow-ups, as a Simrah PDF or Word file, or text to paste.
  const solutionDoc = () => ({
    title: r.question.length > 90 ? r.question.slice(0, 88).trimEnd() + "…" : r.question,
    kind: ["Quick Solve", r.subject].filter(Boolean).join(" · "),
    blocks: [
      heading(r.hadImage ? "The question (from your picture)" : "The question"), ...String(r.question).split(/\n{2,}/).map((x) => para(x)),
      ...(r.answer ? [heading("Answer"), ...mdBlocks(r.answer)] : []),
      heading(r.mode === "hint" ? "Hints" : "How to get there"), ...mdBlocks(r.solution),
      ...(r.check ? [heading("Check it", 3), para(r.check)] : []),
      ...(r.similar ? [heading("Now try one yourself", 3), para(r.similar)] : []),
      ...(convo.length ? [heading("Follow-up questions"), ...chatBlocks(convo)] : []),
    ],
  });
  const remove = async () => {
    if (!(await confirmDialog("Delete this solution?", "It will be removed from your Quick Solve history.", "Delete", true))) return;
    await api.del(`/api/solve/${r.id}`).catch((e) => toast(e.message));
    go("/solve", { replace: true });
  };

  main.replaceChildren(
    h("div", { class: "card flat solve-q" }, h("span", { class: "q-kind" }, icon(r.hadImage ? "image" : "pencil"), r.hadImage ? "From your picture" : "Your question", r.subject ? ` · ${r.subject}` : ""), h("p", null, r.question)),
    r.answer ? h("div", { class: "solve-answer" }, h("small", null, "Answer"), mdEl(r.answer, "prose")) : r.mode === "hint" ? h("div", { class: "notice info" }, icon("compass"), " Hints only — have a go, then type your answer below and I'll check it.") : null,
    r.reused ? h("p", { class: "tiny muted", style: { margin: "-4px 0 10px" } }, icon("bolt"), " Answered instantly: Simrah had already worked this one out.") : null,
    r.confidence === "low" ? h("p", { class: "notice small" }, icon("shield"), " I'm not fully sure about this one. Check the working carefully, or ask your tutor.") : null,
    h("div", { class: "card solve-steps" }, h("h3", null, r.mode === "hint" ? "Hints" : "How to get there"), mdEl(r.solution)),
    h("div", { class: "row wrap export-row" }, exportButton(solutionDoc, { label: "Save as PDF or Word", cls: "btn soft small" }), h("span", { class: "tiny muted" }, "Or copy it to paste anywhere")),
    shareOn && r.mode !== "hint" ? h("button", { class: "share-strip", type: "button", onclick: share }, h("span", { class: "ss-ico" }, icon("share")), h("span", null, h("b", null, "Share this solution"), h("small", null, "As a Simrah picture — for WhatsApp, Instagram or your study group")), icon("next")) : null,
    r.check ? h("div", { class: "callout example" }, h("h4", null, icon("check"), "Check it"), h("p", { class: "small", style: { margin: 0 } }, r.check)) : null,
    r.similar ? h("div", { class: "callout points" }, h("h4", null, icon("target"), "Now try one yourself"), h("p", { style: { margin: "0 0 10px" } }, r.similar),
      h("div", { class: "row wrap", style: { gap: "8px" } }, h("button", { class: "btn soft small", type: "button", onclick: () => { input.value = "My answer to the practice question: "; input.focus(); } }, icon("pencil"), "Check my answer"), h("button", { class: "btn ghost small", type: "button", onclick: () => again(r.similar) }, "Show me the solution"))) : null,
    r.others?.length ? h("div", { class: "card flat" }, h("b", null, "I also saw these in your picture"), h("div", { class: "explain-chips", style: { marginTop: "10px" } }, r.others.map((q) => h("button", { class: "chip", type: "button", onclick: () => again(q) }, q)))) : null,
    h("h3", { class: "section-title" }, "Ask about this"),
    h("div", { class: "explain-chips" }, ["Explain it more simply", "Why does that step work?", "Show me another way to solve it", "What mistakes do people make here?"].map((q) => h("button", { class: "chip", type: "button", onclick: () => ask(q) }, q))),
    thread,
    form,
    h("div", { class: "row between", style: { marginTop: "22px" } }, h("a", { class: "btn soft", href: "/solve", "data-link": "" }, icon("scan"), "Solve another"), h("button", { class: "btn ghost small", type: "button", onclick: remove }, icon("trash"), "Delete")),
  );
}

function bubble(m) {
  return h("div", { class: "msg " + (m.role === "assistant" ? "assistant" : "user") }, m.role === "assistant" ? mdEl(m.content) : m.content,
    m.role === "assistant" && m.content ? answerTools(() => ({ title: "Quick Solve follow-up", kind: "Quick Solve", blocks: mdBlocks(m.content) })) : null);
}
