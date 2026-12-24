// Get to know me (v1.21): Simrah chats with the learner, one question at a time, about how they learn, what worries
// them, what they love and how they like to be corrected. What she learns shapes every answer she gives. The second
// tab shows everything she keeps, to change or delete.
import { api } from "../api.js";
import { state } from "../main.js";
import { online } from "../offline.js";
import { bar, companionFace, confirmDialog, h, icon, toast } from "../ui.js";
import { dictation } from "./career.js";

export async function knowMe({ main, setTitle, query }) {
  const who = state.config.assistantName;
  setTitle("Get to know me", "/me");
  main.className = "main";
  let d;
  try { d = await api.get("/api/knowme"); } catch (e) {
    main.replaceChildren(h("div", { class: "card empty" }, icon("heart"), h("h3", null, "Get to know me"), h("p", { class: "muted" }, e.message)));
    return;
  }
  let tab = query.get("tab") === "known" ? "known" : "chat";
  const said = []; // this visit's replies from Simrah, keyed by question id
  const face = () => companionFace(28);
  const simrah = (text, extra = null) => h("div", { class: "mm-row" }, face(), h("div", { class: "mm-msg bot" }, h("p", { style: { margin: 0 } }, text), extra));
  const mine = (text) => h("div", { class: "mm-msg user" }, text);

  const send = async (id, value, skip = false) => {
    try {
      const r = await api.post("/api/knowme/answer", { id, answer: value, skip });
      said.push({ id, reply: r.reply });
      d = { ...d, ...r };
      draw(true);
    } catch (e) { toast(e.message, "error"); }
  };

  /** The question being asked now, with the way to answer it. */
  function asking(q) {
    if (q.kind === "choice") {
      const other = h("input", { class: "input", maxlength: 120, placeholder: "Or type your own answer" });
      const otherGo = h("button", { class: "btn soft small", type: "button", onclick: () => other.value.trim() && send(q.id, other.value.trim()) }, "Send");
      other.addEventListener("keydown", (e) => { if (e.key === "Enter" && other.value.trim()) send(q.id, other.value.trim()); });
      return h("div", { class: "stack km-answer" },
        h("div", { class: "row wrap", style: { gap: "8px" } }, q.options.map((o) => h("button", { class: "btn soft small km-chip", type: "button", onclick: () => send(q.id, o) }, o))),
        h("div", { class: "row", style: { gap: "8px" } }, other, otherGo));
    }
    const box = h("textarea", { class: "input", rows: 3, maxlength: q.id === "call" ? 40 : 600, placeholder: q.ph || "Type here, or tap the mic and talk" });
    const mic = dictation(box);
    const go = h("button", { class: "btn", type: "button" }, icon("send"), "Send");
    go.addEventListener("click", () => { mic?.stop(); if (box.value.trim()) send(q.id, box.value.trim()); else box.focus(); });
    box.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && q.id === "call") { e.preventDefault(); go.click(); } });
    setTimeout(() => box.focus({ preventScroll: true }), 50);
    return h("div", { class: "stack km-answer" }, box, h("div", { class: "row", style: { gap: "8px" } }, mic?.btn, h("span", { class: "grow" }), go));
  }

  function chat() {
    const next = d.items.find((q) => q.id === d.next);
    const done = d.items.filter((q) => q.answer || q.skipped);
    // The last few exchanges, so the page reads like a conversation without growing for ever.
    const shown = done.slice(-4);
    const log = h("div", { class: "mm-log km-log" },
      done.length > shown.length ? h("p", { class: "tiny muted center" }, `${done.length - shown.length} earlier answers are in “What ${who} knows”.`) : null,
      !done.length ? simrah(`Hi${state.user?.name ? " " + state.user.name.split(" ")[0] : ""}! I'd love to get to know you a little, so I can teach you the way that works for you. It takes about three minutes, you can skip anything, and you can change or delete your answers any time.`) : null,
      ...shown.flatMap((q) => [simrah(q.q), q.skipped ? h("div", { class: "mm-msg user muted" }, "Skipped") : mine(q.answer), said.find((s) => s.id === q.id) ? simrah(said.find((s) => s.id === q.id).reply) : null]),
      next ? simrah(next.q, next.why ? h("small", { class: "muted", style: { display: "block", marginTop: "4px" } }, next.why) : null) : null);
    const skip = next && h("button", { class: "link-btn small", type: "button", onclick: () => send(next.id, "", true) }, "Skip this one");
    const finish = !next ? finished() : null;
    return h("div", { class: "stack" }, log, next ? h("div", { class: "card stack" }, asking(next), skip) : finish);
  }

  function finished() {
    const portrait = h("button", { class: "btn block", type: "button", disabled: d.answered < 3 }, icon("sparkle"), d.portrait ? "Update what I understood" : "See what I understood about you");
    portrait.addEventListener("click", async () => {
      portrait.disabled = true;
      portrait.replaceChildren(icon("sparkle"), `${who} is thinking about you…`);
      try { d = { ...d, ...(await api.post("/api/knowme/portrait", {})) }; tab = "known"; draw(); } catch (e) { toast(e.message, "error"); portrait.disabled = false; }
    });
    const more = h("button", { class: "btn soft block", type: "button", disabled: !d.ai || !online() }, icon("chat"), "Ask me more questions");
    more.addEventListener("click", async () => {
      more.disabled = true;
      try { d = { ...d, ...(await api.post("/api/knowme/more", {})) }; draw(true); } catch (e) { toast(e.message, "error"); more.disabled = false; }
    });
    return h("div", { class: "card stack center" },
      h("h3", null, "Thank you! 💛"),
      h("p", { class: "muted small" }, `I know you much better now. From here on, my lessons, Quick Solve, chats, marking and ${who} Law answers are shaped around you.`),
      portrait, more);
  }

  function known() {
    const answered = d.items.filter((q) => q.answer);
    const p = d.portrait;
    return h("div", { class: "stack" },
      p ? h("div", { class: "card stack" },
        h("div", { class: "row", style: { gap: "10px" } }, companionFace(40), h("b", null, `How ${who} sees you`)),
        h("p", null, p.summary),
        p.promises?.length ? h("ul", { class: "tick-list good" }, p.promises.map((x) => h("li", null, x))) : null,
        p.teach?.length ? h("details", null, h("summary", { class: "small" }, "How I'll teach you"), h("ul", { class: "small" }, p.teach.map((x) => h("li", null, x)))) : null,
        h("small", { class: "muted" }, `Written ${new Date(p.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}${p.engine === "ai" ? "" : " from your answers"}.`))
        : h("p", { class: "notice info small" }, answered.length >= 3 ? `Tap “See what I understood about you” in the chat and ${who} will sum you up.` : `Answer a few questions in the chat first.`),
      h("div", { class: "card" },
        h("h3", { class: "section-title" }, `What you told ${who} (${answered.length})`),
        answered.length ? h("ul", { class: "adm-users" }, answered.map((q) => h("li", { class: "row between", style: { gap: "8px", padding: "10px 0", alignItems: "flex-start" } },
          h("span", { class: "grow" }, h("small", { class: "muted", style: { display: "block" } }, q.short || q.q), h("span", null, q.answer)),
          h("button", { class: "icon-btn soft", type: "button", "aria-label": `Change: ${q.short || q.q}`, onclick: async () => {
            // Forgetting the answer puts the question back in the chat.
            try { d = { ...d, ...(await api.del(`/api/knowme/${q.id}`)) }; tab = "chat"; draw(true); } catch (e) { toast(e.message, "error"); }
          } }, icon("pencil")),
          h("button", { class: "icon-btn soft", type: "button", "aria-label": `Delete: ${q.short || q.q}`, onclick: async () => {
            try { d = { ...d, ...(await api.del(`/api/knowme/${q.id}`)) }; toast("Deleted. I've forgotten that."); draw(); } catch (e) { toast(e.message, "error"); }
          } }, icon("trash"))))) : h("p", { class: "muted small" }, "Nothing yet."),
        answered.length || p ? h("button", { class: "btn danger small", type: "button", style: { marginTop: "10px" }, onclick: async () => {
          if (!(await confirmDialog("Forget everything?", `${who} deletes all your answers and what she understood about you. Your courses, progress and profile stay.`, "Forget everything", "hold"))) return;
          try { d = { ...d, ...(await api.del("/api/knowme")) }; said.length = 0; toast("Done. I've forgotten all of it."); tab = "chat"; draw(); } catch (e) { toast(e.message, "error"); }
        } }, icon("trash"), "Forget everything") : null),
      h("a", { class: "card tt-link", href: "/history", "data-link": "" }, h("span", { class: "tt-ico" }, icon("history")), h("span", { class: "grow" }, h("b", null, "My history"), h("small", { class: "muted", style: { display: "block" } }, `Delete questions you asked ${who}: Quick Solve, ${who} Law, chats and more.`)), icon("next")));
  }

  const draw = (scroll = false) => {
    history.replaceState(history.state, "", tab === "known" ? "/know-me?tab=known" : "/know-me");
    const tabs = h("div", { class: "seg", role: "tablist" },
      [["chat", "Chat"], ["known", `What ${who} knows`]].map(([id, label]) => h("button", { class: "seg-btn" + (tab === id ? " on" : ""), type: "button", role: "tab", "aria-selected": tab === id, onclick: () => { tab = id; draw(); } }, label)));
    main.replaceChildren(
      h("div", { class: "studio-hero g-campus km-hero" }, h("p", { class: "eyebrow" }, "Get to know me"), h("h2", null, `Help ${who} understand you`),
        h("p", null, "The more I know about how you learn and what you're aiming for, the better every lesson and answer fits you."),
        h("div", { class: "km-progress" }, bar(Math.min(100, d.percent)), h("small", null, `${d.answered} of ${d.total} answered`))),
      tabs, tab === "chat" ? chat() : known());
    if (scroll) main.querySelector(".km-answer, .km-log .mm-row:last-child")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  draw();
}
