// v2.90.4 Administration → People → Come-back emails: the "we miss you" email sent to people away for a week.
// Everything it says can be edited here, with a live preview as a Muslim or not and for each kind of learner.
import { api } from "../api.js";
import { h, icon, toast, confirmDialog } from "../ui.js";

const TYPES = [["secondary", "School learner"], ["university", "University student"], ["tertiary", "Polytechnic / college"], ["professional", "Professional"], ["both", "Working student"], ["self-employed", "Trader / self-employed"], ["researcher", "Researcher"], ["default", "Anyone else"]];

export async function adminWinback({ main, setTitle }) {
  setTitle("Come-back emails", "/admin");
  main.className = "main";
  let d;
  try { d = await api.get("/api/admin/winback"); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; }
  const S = JSON.parse(JSON.stringify(d.settings));
  let pType = "university", pMuslim = true;

  const field = (label, key, { area = false, hint = "", max = 400 } = {}) => {
    const el = h(area ? "textarea" : "input", { class: "input", rows: area ? 3 : null, maxlength: max, value: S[key] || "", "aria-label": label });
    if (area) el.value = S[key] || "";
    el.addEventListener("input", () => { S[key] = el.value; schedule(); });
    return h("label", { class: "stack" }, h("b", null, label), el, hint ? h("small", { class: "muted" }, hint) : null);
  };
  const num = (label, key, min, max, hint) => { const el = h("input", { class: "input", type: "number", min, max, value: S[key], "aria-label": label }); el.addEventListener("input", () => { S[key] = Number(el.value); }); return h("label", { class: "stack" }, h("b", null, label), el, h("small", { class: "muted" }, hint)); };

  const frame = h("iframe", { title: "Email preview", class: "wb-frame", sandbox: "" });
  const subj = h("b", null);
  let t = null;
  const schedule = () => { clearTimeout(t); t = setTimeout(preview, 500); };
  async function preview() {
    try { const r = await api.post("/api/admin/winback/preview", { settings: S, type: pType === "default" ? "" : pType, muslim: pMuslim, days: 9 }, { quiet: true }); subj.textContent = r.subject; frame.srcdoc = r.html; } catch (e) { subj.textContent = e.message; }
  }
  const save = async () => { try { d = await api.put("/api/admin/winback", S); toast("Saved."); } catch (e) { toast(e.message); } };

  const seg = h("div", { class: "stack" }, ...TYPES.map(([k, label]) => { const el = h("textarea", { class: "input", rows: 3, maxlength: 600, "aria-label": label }); el.value = S.segments[k] || ""; el.addEventListener("input", () => { S.segments[k] = el.value; pType = k; schedule(); }); return h("label", { class: "stack" }, h("b", null, label), el); }));
  const deen = h("textarea", { class: "input", rows: 8, "aria-label": "My Deen reminders" }); deen.value = (S.deen || []).join("\n\n");
  deen.addEventListener("input", () => { S.deen = deen.value.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean); schedule(); });

  const offlineBox = h("textarea", { class: "input", rows: 8, "aria-label": "Offline capabilities" });
  offlineBox.value = (S.offline || []).map((x) => (x.muslim ? "[deen] " : "") + x.text).join("\n");
  offlineBox.addEventListener("input", () => { S.offline = offlineBox.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => ({ muslim: /^\[deen\]/i.test(l), text: l.replace(/^\[deen\]\s*/i, "") })); schedule(); });
  const examBox = h("textarea", { class: "input", rows: 6, "aria-label": "Promotional exams" });
  examBox.value = (S.exams || []).map((e) => [e.title, e.text, e.path, (e.certs || []).join(", "), e.offer || ""].join(" | ")).join("\n");
  examBox.addEventListener("input", () => { S.exams = examBox.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [title = "", text = "", path = "/certs", certs = "", offer = ""] = l.split("|").map((x) => x.trim()); return { title, text, path, certs: certs.split(",").map((c) => c.trim()).filter(Boolean), offer, on: true }; }); schedule(); });
  const featBox = h("div", { class: "stack" });
  const drawFeat = () => featBox.replaceChildren(...S.features.map((f, i) => {
    const on = h("input", { type: "checkbox", checked: f.on, "aria-label": "Show" }); on.addEventListener("change", () => { f.on = on.checked; schedule(); });
    const t1 = h("input", { class: "input", value: f.title, maxlength: 80, "aria-label": "Title" }), t2 = h("textarea", { class: "input", rows: 2, maxlength: 260, "aria-label": "Text" }), t3 = h("input", { class: "input", value: f.path, maxlength: 120, "aria-label": "Page link, like /games" });
    t2.value = f.text;
    t1.addEventListener("input", () => { f.title = t1.value; schedule(); }); t2.addEventListener("input", () => { f.text = t2.value; schedule(); }); t3.addEventListener("input", () => { f.path = t3.value; schedule(); });
    return h("div", { class: "card stack" }, h("label", { class: "row" }, on, " Show this", f.muslim ? h("small", { class: "pill" }, "Muslims only") : null, f.for.length ? h("small", { class: "pill" }, f.for.join(", ")) : null,
      h("button", { type: "button", class: "btn ghost small", style: { marginLeft: "auto" }, onclick: () => { S.features.splice(i, 1); drawFeat(); schedule(); } }, icon("trash"))), t1, t2, t3);
  }));
  drawFeat();
  const add = h("button", { class: "btn ghost", type: "button", onclick: () => { S.features.push({ title: "New feature", text: "What it does, in a sentence.", path: "/", on: true, for: [], muslim: false }); drawFeat(); schedule(); } }, icon("plus"), "Add a feature");

  const typeSel = h("select", { class: "input", "aria-label": "Preview as", onchange: (e) => { pType = e.target.value; preview(); } }, ...TYPES.map(([k, l]) => h("option", { value: k, selected: k === pType || null }, l)));
  const muslimSel = h("label", { class: "row" }, h("input", { type: "checkbox", checked: true, onchange: (e) => { pMuslim = e.target.checked; preview(); } }), " Muslim (adds the My Deen reminder)");

  const result = h("p", { class: "notice", role: "status", hidden: true });
  const say = (msg, bad) => { result.textContent = msg; result.hidden = false; result.style.borderColor = bad ? "#c0392b" : ""; result.scrollIntoView?.({ block: "center", behavior: "smooth" }); };
  const mailWarn = d.mail ? null : h("p", { class: "notice" }, "Email isn't set up on this server (SMTP_HOST, SMTP_USER and SMTP_PASS in the server environment), so nothing can be sent yet.");
  const statCards = (st) => [["Sent", st.sent], ["Last 30 days", st.last30], ["Due now", st.due], ["Failed (30 d)", st.failed], ["Unsubscribed", st.optedOut]].map(([l, v]) => h("div", { class: "card", style: { minWidth: "110px" } }, h("small", { class: "muted" }, l), h("b", { style: { display: "block", fontSize: "1.4rem" } }, String(v))));
  const recentBox = h("div", { class: "stack", style: { gap: "6px" } });
  const drawRecent = (list) => recentBox.replaceChildren(...(list?.length ? list.map((r) => h("div", { class: "row", style: { gap: "8px", justifyContent: "space-between", flexWrap: "wrap", borderBottom: "1px solid #e3eaf0", paddingBottom: "6px" } }, h("span", null, h("b", null, r.ok ? "Sent" : "Failed"), ` · ${r.name || "Someone"} (${r.email}) · away ${r.days ?? "?"} days`, r.note ? ` · ${r.note}` : ""), h("small", { class: "muted" }, new Date(r.at).toLocaleString()))) : [h("small", { class: "muted" }, "Nothing has been sent yet.")]));
  drawRecent(d.recent);
  const stats = h("div", { class: "row", style: { gap: "10px", flexWrap: "wrap" } }, ...statCards(d.stats));

  const onBox = h("input", { type: "checkbox", checked: S.on, "aria-label": "Send come-back emails" }); onBox.addEventListener("change", () => { S.on = onBox.checked; });
  main.replaceChildren(h("div", { class: "stack", style: { maxWidth: "820px" } },
    h("div", { class: "card stack" }, h("h2", null, "Come-back emails"), mailWarn, h("p", { class: "muted" }, "A warm email to people who haven't opened the app for a while. It reads differently for each kind of learner, adds a My Deen reminder for Muslims, and suggests a few apps and features to try. No AI is used."), mailWarn, stats, h("h3", null, "Recent sends"), recentBox,
      h("label", { class: "row" }, onBox, " Send these emails automatically (the daily scheduler call sends a few at a time, in the person's morning and afternoon)"),
      h("div", { class: "row", style: { gap: "10px", flexWrap: "wrap" } }, num("Away for (days)", "afterDays", 3, 90, "Send after this many days away"), num("At most one every (days)", "repeatDays", 7, 365, "Gap between emails"), num("Most emails per person", "maxEmails", 1, 12, "Then they're left alone"), num("Per scheduler run", "perRun", 1, 300, "Keeps the mail server calm"))),
    h("div", { class: "card stack" }, h("h3", null, "Wording"), h("small", { class: "muted" }, "Use {name} for their first name, {days} for days away, {app} for the app's name, and {detail} (in the lines for each kind of learner) for their course, exams or job."),
      field("Subject", "subject"), field("Headline for Muslims (opens the email)", "headlineMuslim"), field("Headline", "headline"), field("Opening paragraph", "intro", { area: true, max: 700 }), field("Button", "button"), field("Small print", "note", { area: true, max: 300 }), field("Heading of the My Deen part", "deenHeading")),
    h("div", { class: "card stack" }, h("h3", null, "Chat with Simrah, and what works offline"), field("Heading: chat", "chatHeading"), field("Chat paragraph", "chatText", { area: true, max: 900 }), field("Heading: offline", "offlineHeading"),
      h("small", { class: "muted" }, "One offline capability per line. Start a line with [deen] to show it to Muslims only."), offlineBox),
    h("div", { class: "card stack" }, h("h3", null, "Promotional exams for professionals"), field("Heading", "examsHeading"),
      h("small", { class: "muted" }, "Shown to professionals (and anyone with a certification on their profile). One exam per line: Title | What it is | /page | certifications it is for (comma separated, or leave empty for everyone) | offer wording (optional). People preparing for a listed certification see theirs first."), examBox),
    h("div", { class: "card stack" }, h("h3", null, "Line for each kind of learner"), seg),
    h("div", { class: "card stack" }, h("h3", null, "My Deen reminders"), h("small", { class: "muted" }, "Only Muslims get these (from their profile). Separate them with a blank line; one is chosen each day."), deen),
    h("div", { class: "card stack" }, h("h3", null, "Apps and features to suggest"), field("Heading", "featuresHeading"), h("small", { class: "muted" }, "Four are chosen for each person: one for their own kind of learner first, then others."), featBox, add),
    h("div", { class: "card stack" }, h("h3", null, "Preview"), h("div", { class: "row", style: { gap: "10px", flexWrap: "wrap" } }, typeSel, muslimSel), h("div", null, h("small", { class: "muted" }, "Subject: "), subj), frame,
      result,
      h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } },
        h("button", { class: "btn", type: "button", onclick: save }, icon("check"), "Save"),
        h("button", { class: "btn soft", type: "button", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { const r = await api.post("/api/admin/winback/test", { settings: S, type: pType === "default" ? "" : pType, muslim: pMuslim, days: 9 }); toast(`Test sent to ${r.to}`); } catch (err) { toast(err.message); } b.disabled = false; } }, icon("mail"), "Send me a test"),
        h("button", { class: "btn ghost", type: "button", onclick: async (e) => { const b = e.currentTarget; if (!(await confirmDialog("Send to everyone due now?", `${d.stats.due} people are due an email. This sends up to ${Math.min(12, S.perRun)} right now (press again for more).`, "Send now"))) return; b.disabled = true; say("Sending…"); try { const r = await api.post("/api/admin/winback/run", {}); d = r; stats.replaceChildren(...statCards(r.stats)); drawRecent(r.recent); const left = r.stats?.due ?? 0; say(r.skipped ? `Nothing was sent: ${r.skipped} Set SMTP_HOST, SMTP_USER and SMTP_PASS on the server, then try again.` : r.sent || r.failed ? `Sent ${r.sent}${r.failed ? `, ${r.failed} failed (see Failed above; check the SMTP settings)` : ""}. ${left} still due.` : "Nobody is due an email right now.", !!r.skipped || (r.failed > 0 && !r.sent)); toast(r.skipped || `Sent ${r.sent}.`); } catch (err) { say(err.message, true); } b.disabled = false; } }, icon("send"), "Send due emails now"),
        h("button", { class: "btn ghost danger", type: "button", onclick: async () => { if (!(await confirmDialog("Reset all wording?", "Everything goes back to the original text.", "Reset", true))) return; try { await api.put("/api/admin/winback", { reset: true }); location.reload(); } catch (err) { toast(err.message); } } }, "Reset wording")))));
  if (!document.getElementById("wb-style")) document.head.append(h("style", { id: "wb-style" }, ".wb-frame{width:100%;height:560px;border:1px solid #dbe4eb;border-radius:14px;background:#fff}"));
  preview();
}
