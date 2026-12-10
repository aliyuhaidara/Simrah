// v1.9 Connections on the Me screen: Simrah on WhatsApp, and the weekly report for a parent or guardian.
// Secondary school learners must add a parent or guardian: /guardian asks once, before anything else.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, modal, toast } from "../ui.js";
import { phoneInput } from "../phoneInput.js";

const field = (label, input, note) => h("label", { class: "field" }, h("span", null, label), input, note ? h("small", { class: "muted" }, note) : null);

/** The parent form. `onSaved(next)` gets the new connection state. */
function parentForm(c, { required = false, onSaved }) {
  const p = c.parent || {};
  const name = h("input", { class: "input", id: "parent-name", maxlength: 80, autocomplete: "off", value: p.name || "", placeholder: "e.g. Mrs Amina Bello" });
  const email = h("input", { class: "input", id: "parent-email", type: "email", maxlength: 160, autocomplete: "off", value: p.email || "", placeholder: "parent@example.com" });
  const phone = phoneInput(p.phone ? "+" + p.phone : "");
  const on = h("input", { type: "checkbox", id: "parent-on", checked: p.on !== false });
  const err = h("p", { class: "form-error", role: "alert" });
  const save = h("button", { class: "btn" + (required ? " big block" : ""), type: "submit" }, required ? "Save and continue" : "Save");
  const form = h("form", { class: "parent-form" },
    field("Parent's or guardian's name", name),
    field("Their WhatsApp number", phone.el, c.parentChannels.whatsapp ? "Select their country. Choose Other and type +country code for an unlisted country." : "Select their country. Choose Other and type +country code for an unlisted country."),
    field("Their email", email, c.parentChannels.email ? "" : "Email isn't set up on this app yet."),
    required ? null : h("label", { class: "check-row" }, on, h("span", null, "Send the weekly report every Sunday evening")),
    err, save);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.textContent = "";
    if (required && !email.value.trim() && !phone.value.trim()) return (err.textContent = "Add your parent's or guardian's WhatsApp number or email.");
    save.disabled = true;
    try {
      const next = await api.put("/api/connect/parent", { name: name.value, email: email.value, phone: phone.value, on: required ? true : on.checked });
      state.user = { ...state.user, parentSet: !!next.parent };
      onSaved(next);
    } catch (x) { err.textContent = x.message; } finally { save.disabled = false; }
  });
  return form;
}

async function preview() {
  try {
    const { lines } = await api.get("/api/connect/parent/preview");
    modal("This week's report", h("div", { class: "report-preview" }, lines.map((l) => h("p", null, l))), [{ label: "Close", value: true }]);
  } catch (e) { toast(e.message); }
}
async function sendTest(btn) {
  btn.disabled = true;
  try {
    const { result } = await api.post("/api/connect/parent/test", {});
    toast(`Report sent${result.whatsapp === "sent" ? " on WhatsApp" : ""}${result.email === "sent" ? `${result.whatsapp === "sent" ? " and" : ""} by email` : ""}`);
  } catch (e) { toast(e.message); } finally { btn.disabled = false; }
}

function parentCard(c, redraw) {
  const p = c.parent;
  const editing = h("div");
  const showForm = () => editing.replaceChildren(parentForm(c, { required: false, onSaved: (next) => { toast("Saved"); redraw(next); } }));
  const who = p ? [p.name, p.phone ? `WhatsApp +${p.phone}` : "", p.email].filter(Boolean).join(" · ") : "";
  return h("div", { class: "card connect-card" },
    h("div", { class: "cc-head" }, h("span", { class: "cc-ico family" }, icon("family")),
      h("div", { class: "grow" }, h("b", null, "Weekly report for a parent"),
        h("small", null, p ? (p.on ? `Every Sunday to ${who}` : `Paused · ${who}`) : "Every Sunday, your parent or guardian gets a short report: days studied, lessons finished, mock scores and topics to work on."))),
    p ? h("div", { class: "row wrap", style: { gap: "8px" } },
      h("button", { class: "btn soft small", type: "button", onclick: preview }, icon("eye"), "Preview this week"),
      h("button", { class: "btn ghost small", type: "button", onclick: (e) => sendTest(e.currentTarget) }, icon("send"), "Send it now"),
      h("button", { class: "btn ghost small", type: "button", onclick: showForm }, icon("pencil"), "Change")) : null,
    editing);
}

function whatsappCard(c, redraw) {
  const w = c.whatsapp;
  const body = h("div");
  let poll = null;
  const connect = async (btn) => {
    btn.disabled = true;
    try {
      const r = await api.post("/api/connect/whatsapp/code", {});
      if (r.link) window.open(r.link, "_blank", "noopener");
      body.replaceChildren(h("div", { class: "wa-steps" },
        h("p", null, "WhatsApp should open with a message typed for you. Just press send."),
        h("p", { class: "small muted" }, "If it didn't open, send this message to ", h("b", null, `+${w.number}`), " on WhatsApp:"),
        h("div", { class: "wa-code" }, r.text),
        r.link ? h("a", { class: "btn wa block", href: r.link, target: "_blank", rel: "noopener" }, icon("whatsapp"), "Open WhatsApp") : null,
        h("p", { class: "tiny muted center" }, "Waiting for your message…")));
      let n = 0;
      clearInterval(poll);
      poll = setInterval(async () => {
        if (!body.isConnected || ++n > 60) return clearInterval(poll);
        const next = await api.get("/api/connect", { noOffline: true }).catch(() => null);
        if (next?.whatsapp?.connected) { clearInterval(poll); toast("WhatsApp connected"); redraw(next); }
      }, 4000);
    } catch (e) { toast(e.message); btn.disabled = false; }
  };
  const quiz = h("input", { type: "checkbox", id: "wa-quiz", checked: w.quiz });
  quiz.addEventListener("change", async () => {
    try { redraw(await api.post("/api/connect/whatsapp/quiz", { on: quiz.checked })); } catch (e) { toast(e.message); }
  });
  const disconnect = async () => {
    try { redraw(await api.del("/api/connect/whatsapp")); toast("WhatsApp disconnected"); } catch (e) { toast(e.message); }
  };
  if (w.connected) body.replaceChildren(
    h("label", { class: "check-row" }, quiz, h("span", null, h("b", null, "Morning quiz"), h("br"), h("small", { class: "muted" }, "3 quick questions from your courses every morning, weakest topics first"))),
    h("div", { class: "row wrap", style: { gap: "8px" } },
      w.number ? h("a", { class: "btn wa small", href: `https://wa.me/${w.number}`, target: "_blank", rel: "noopener" }, icon("whatsapp"), "Open chat") : null,
      h("button", { class: "btn ghost small", type: "button", onclick: disconnect }, "Disconnect")));
  else body.replaceChildren(h("button", { class: "btn wa", type: "button", onclick: (e) => connect(e.currentTarget) }, icon("whatsapp"), "Connect WhatsApp"));
  return h("div", { class: "card connect-card" },
    h("div", { class: "cc-head" }, h("span", { class: "cc-ico wa" }, icon("whatsapp")),
      h("div", { class: "grow" }, h("b", null, `${state.config.assistantName} on WhatsApp`),
        h("small", null, w.connected ? `Connected to ${w.phone}. Send a photo of any question to ${state.config.assistantName}'s WhatsApp and get the answer back.` : `Send a photo of any question on WhatsApp and get the worked answer back. Send your written answer with the word “mark” and ${state.config.assistantName} marks it.`))),
    body);
}

/** The "Connect" section of the Me screen (fills itself in). */
export function connectSection() {
  const box = h("div");
  const draw = (c) => {
    const showWa = c.whatsapp.on && (c.whatsapp.available || state.user.role === "admin");
    const showParent = c.parentOn;
    if (!showWa && !showParent) return box.replaceChildren();
    box.replaceChildren(h("h3", { class: "section-title" }, "Connect"),
      showWa ? (c.whatsapp.available ? whatsappCard(c, draw) : h("p", { class: "notice small" }, icon("whatsapp"), " Simrah on WhatsApp is ready to switch on: add the WhatsApp settings (Administration → Command centre explains how).")) : null,
      showParent ? parentCard(c, draw) : null);
  };
  api.get("/api/connect", { noOffline: true }).then(draw).catch(() => {});
  return box;
}

/** /guardian: secondary school learners add a parent or guardian before carrying on. */
export async function guardian({ main, setTitle }) {
  setTitle("Parent or guardian");
  const c = await api.get("/api/connect");
  const first = String(state.user.name || "").split(" ")[0];
  main.replaceChildren(
    h("div", { class: "card guardian-card" },
      h("span", { class: "cc-ico family big" }, icon("family")),
      h("h2", { class: "page-title" }, `One more thing, ${first}`),
      h("p", { class: "lead" }, `Add your parent's or guardian's contact. Every Sunday, ${state.config.assistantName} sends them a short report on your week: the days you studied, lessons you finished, your mock scores and the topics to work on.`),
      parentForm(c, { required: true, onSaved: () => go("/", { replace: true }) }),
      h("p", { class: "tiny muted", style: { marginTop: "12px" } }, "Their details are only used for your weekly report. They can stop the reports at any time.")));
}
