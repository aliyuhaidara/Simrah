// Administration → Occasions & announcements: greetings for holidays and special days, and announcements, sent now or
// scheduled. They go to every learner's inbox (and phone, if they allowed it), and optionally by email and as a banner.
import { api } from "../api.js";
import { confirmDialog, h, icon, toast } from "../ui.js";

const num = (n) => Number(n || 0).toLocaleString("en-NG");
const fmtDate = (iso) => new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const pad = (n) => String(n).padStart(2, "0");
/** A value for <input type="datetime-local"> in the administrator's own time. */
const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dayLabel = (date) => new Date(date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const daysTo = (date) => Math.round((new Date(date + "T00:00:00") - new Date(new Date().toDateString())) / 86_400_000);

const TYPES = [["", "Everyone"], ["secondary", "Secondary"], ["higher", "University & college"], ["professional", "Professional"], ["both", "Working & studying"], ["none", "No profile yet"]];
const TYPE_NAME = { secondary: "Secondary", university: "University", tertiary: "College", professional: "Professional", both: "Working & studying" };
const ago = (iso) => { if (!iso) return "never"; const d = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000); return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; };

/**
 * v1.12: choose learners for a message. Search, filter by type, plan and activity, tick people (or everyone shown).
 * `chosen` is a Set of user ids, shared with the composer.
 */
function learnerPicker(chosen, onChange) {
  const box = h("div", { class: "pick-learners" }, h("p", { class: "small muted" }, "Loading learners…"));
  let all = [], type = "", plan = "", active = "";
  const search = h("input", { class: "input", type: "search", placeholder: "Search by name or email", "aria-label": "Search learners" });
  const planSel = h("select", { class: "input", "aria-label": "Plan" });
  const activeSel = h("select", { class: "input", "aria-label": "Activity" }, [["", "Any activity"], ["7", "Active in the last 7 days"], ["quiet", "Not seen for 14+ days"], ["new", "Joined in the last 30 days"]].map(([v, l]) => h("option", { value: v }, l)));
  const typeBox = h("div", { class: "chip-pick" });
  const list = h("div", { class: "pick-list", role: "list" });
  const count = h("b");
  const shown = () => {
    const q = search.value.trim().toLowerCase();
    const day = 86_400_000;
    return all.filter((u) => !u.admin
      && (!q || `${u.name} ${u.email}`.toLowerCase().includes(q))
      && (!type || (type === "higher" ? ["university", "tertiary"].includes(u.type) : type === "none" ? !u.type : u.type === type))
      && (!plan || u.plan === plan)
      && (!active || (active === "7" ? u.lastSeen && Date.now() - Date.parse(u.lastSeen) < 7 * day : active === "quiet" ? !u.lastSeen || Date.now() - Date.parse(u.lastSeen) > 14 * day : Date.now() - Date.parse(u.joined) < 30 * day)));
  };
  const paint = () => {
    typeBox.replaceChildren(...TYPES.map(([v, l]) => h("button", { type: "button", class: "chip" + (type === v ? " on" : ""), onclick: () => { type = v; paint(); } }, l)));
    const rows = shown();
    count.textContent = `${num(chosen.size)} chosen`;
    list.replaceChildren(...rows.slice(0, 300).map((u) => {
      const box = h("input", { type: "checkbox", checked: chosen.has(u.id) });
      box.addEventListener("change", () => { box.checked ? chosen.add(u.id) : chosen.delete(u.id); count.textContent = `${num(chosen.size)} chosen`; onChange(); });
      return h("label", { class: "pick-row", role: "listitem" }, box, h("span", { class: "grow" }, h("b", null, u.name), h("small", null, `${u.email} · ${TYPE_NAME[u.type] || "No profile yet"} · seen ${ago(u.lastSeen)}`)));
    }), rows.length > 300 ? h("p", { class: "small muted" }, `Showing 300 of ${num(rows.length)}. Search or filter to narrow it down.`) : null, rows.length ? null : h("p", { class: "small muted" }, "Nobody matches."));
  };
  const all1 = h("button", { type: "button", class: "btn ghost small", onclick: () => { for (const u of shown()) chosen.add(u.id); paint(); onChange(); } }, icon("check"), "Choose everyone shown");
  const none = h("button", { type: "button", class: "btn ghost small", onclick: () => { chosen.clear(); paint(); onChange(); } }, "Clear");
  for (const el of [search, planSel, activeSel]) el.addEventListener("input", () => { plan = planSel.value; active = activeSel.value; paint(); });
  api.get("/api/admin/occasions/learners").then((r) => {
    all = r.learners;
    const plans = [...new Set(all.map((u) => u.plan))];
    planSel.replaceChildren(h("option", { value: "" }, "Any plan"), ...plans.map((p) => h("option", { value: p }, p === "free" ? "Starter" : p[0].toUpperCase() + p.slice(1))));
    box.replaceChildren(search, typeBox, h("div", { class: "pe-grid" }, planSel, activeSel), h("div", { class: "row wrap pick-bar" }, count, h("span", { class: "grow" }), all1, none), list);
    paint();
  }).catch((e) => box.replaceChildren(h("p", { class: "notice warn small" }, e.message)));
  return box;
}

export async function adminOccasions({ main, setTitle, onCleanup, query }) {
  setTitle("Messages & announcements", "/admin/control");
  main.className = "main wide occ";
  let d = await api.get("/api/admin/occasions");
  const preset = (query?.get("to") || "").split(",").filter(Boolean);
  const chosen = new Set(preset);
  const form = { who: preset.length ? "chosen" : "all", title: "", body: "", url: "/", email: !!d.emailReady, banner: false, tone: "info", includeAdmins: false, when: "now", at: "", occasion: "", files: [] };
  const root = h("div");
  main.replaceChildren(root);

  const field = (label, input, hint) => h("label", { class: "field" }, h("span", null, label), input, hint ? h("small", { class: "muted" }, hint) : null);
  const check = (key, title, sub, disabled) => {
    const input = h("input", { type: "checkbox", checked: !!form[key], disabled: !!disabled });
    input.addEventListener("change", () => { form[key] = input.checked; if (key === "includeAdmins") refresh(); else paintReach(); });
    return h("label", { class: "switch-row" + (disabled ? " off" : "") }, h("span", null, h("b", null, title), sub ? h("small", null, sub) : null), h("span", { class: "switch" }, input, h("i")));
  };

  const reach = h("p", { class: "small occ-reach" });
  function paintReach() {
    const a = form.who === "chosen" ? { app: chosen.size, email: chosen.size, optedOut: 0 } : d.audience;
    const parts = [`${num(a.app)} ${form.who === "chosen" ? "chosen " : ""}learner${a.app === 1 ? "" : "s"} in the app`];
    if (form.email) parts.push(d.emailReady ? `${num(a.email)} by email${a.optedOut ? ` (${num(a.optedOut)} opted out)` : ""}` : "email isn't set up");
    reach.replaceChildren(icon("user"), "Reaches " + parts.join(" · "));
    send.textContent = form.when === "now" ? "Send now" : "Schedule";
    send.prepend(icon(form.when === "now" ? "send" : "calendar"));
  }

  const title = h("input", { class: "input", maxlength: 120, placeholder: "e.g. Eid Mubarak, {name}! 🌙", "aria-label": "Title" });
  const body = h("textarea", { class: "input", rows: 4, maxlength: 2000, placeholder: "Your message. Use {name} to greet each learner by first name.", "aria-label": "Message" });
  const url = h("input", { class: "input", maxlength: 120, placeholder: "/", "aria-label": "Where it opens" });
  const tone = h("select", { class: "input", "aria-label": "Banner style" }, [["info", "Notice"], ["celebrate", "Good news"], ["warning", "Heads-up"]].map(([v, l]) => h("option", { value: v }, l)));
  const at = h("input", { class: "input", type: "datetime-local", "aria-label": "Send at" });
  const sample = h("p", { class: "small muted occ-sample" });
  const sync = () => {
    form.title = title.value; form.body = body.value; form.url = url.value || "/"; form.tone = tone.value; form.at = at.value;
    const first = "Aisha";
    sample.replaceChildren(h("b", null, (form.title || "Your title").replaceAll("{name}", first)), h("br"), (form.body || "Your message").replaceAll("{name}", first));
  };
  for (const el of [title, body, url, tone, at]) el.addEventListener("input", sync);

  const whenNow = h("button", { type: "button", class: "on" }, "Send now");
  const whenLater = h("button", { type: "button" }, "Schedule for later");
  const setWhen = (w) => {
    form.when = w;
    whenNow.className = w === "now" ? "on" : ""; whenLater.className = w === "later" ? "on" : "";
    atField.hidden = w !== "later";
    if (w === "later" && !at.value) { const t = new Date(Date.now() + 86_400_000); t.setHours(8, 0, 0, 0); at.value = local(t); sync(); }
    paintReach();
  };
  whenNow.addEventListener("click", () => setWhen("now")); whenLater.addEventListener("click", () => setWhen("later"));
  const atField = field("Send on (your time)", at);
  atField.hidden = true;

  // v1.16: a PDF (a Simrah flyer) to go with the message; v1.21: or pictures, up to four files. Attached to every
  // email (pictures also shown in it), and a tap away in the app, where the first picture shows in the inbox.
  const fileSlot = h("div", { class: "field" });
  const picker_ = h("input", { type: "file", accept: "application/pdf,.pdf,image/jpeg,image/png,image/webp,image/gif", multiple: true, hidden: true });
  const isPic = (f) => /^image\//.test(f.type || "");
  picker_.addEventListener("change", async () => {
    const list = [...picker_.files];
    picker_.value = "";
    for (const f of list) {
      if (form.files.length >= 4) { toast("Up to 4 files per message."); break; }
      if (!/^(application\/pdf|image\/(jpeg|png|webp|gif))$/.test(f.type) && !/\.(pdf|jpe?g|png|webp|gif)$/i.test(f.name)) { toast(`${f.name}: attach a PDF or a picture (JPG, PNG, WebP or GIF).`); continue; }
      if (f.size > 7 * 1048576) { toast(`${f.name} is over 7 MB. Choose a smaller file.`); continue; }
      paintFile(`Uploading ${f.name}…`);
      try {
        const r = await api.upload(`/api/admin/occasions/file?name=${encodeURIComponent(f.name)}`, f, (p) => paintFile(`Uploading ${f.name}… ${Math.round(p * 100)}%`));
        form.files.push({ ...r, preview: isPic(f) ? URL.createObjectURL(f) : null });
      } catch (e) { toast(e.message); }
    }
    paintFile();
  });
  function paintFile(busy) {
    const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
    fileSlot.replaceChildren(h("span", null, "Pictures or PDF (optional)"),
      form.files.length ? h("div", { class: "row wrap att-list", style: { gap: "8px" } }, form.files.map((f, i) => h("span", { class: "chip att-chip" },
        f.preview ? h("img", { src: f.preview, alt: "" }) : icon("file"), ` ${f.name} · ${kb(f.size)} `,
        h("button", { class: "icon-btn", type: "button", "aria-label": `Remove ${f.name}`, onclick: () => { form.files.splice(i, 1); paintFile(); } }, icon("x"))))) : null,
      busy ? h("p", { class: "small muted" }, busy)
        : form.files.length < 4 ? h("div", { class: "row wrap", style: { gap: "8px" } },
          h("button", { class: "btn soft small", type: "button", onclick: () => { picker_.accept = "image/jpeg,image/png,image/webp,image/gif"; picker_.click(); } }, icon("image"), "Add pictures"),
          h("button", { class: "btn ghost small", type: "button", onclick: () => { picker_.accept = "application/pdf,.pdf"; picker_.click(); } }, icon("upload"), "Add a PDF")) : null,
      h("small", { class: "muted" }, "Up to 4 files, 7 MB each. Attached to each email (tick “Also by email”), where pictures are also shown. In the app the first picture shows in the notification, and tapping opens the file."), picker_);
  }
  paintFile();

  const send = h("button", { class: "btn", type: "button" });
  const previewBtn = h("button", { class: "btn ghost", type: "button" }, icon("eye"), "Send me a preview");
  const run = async (fn) => { try { return await fn(); } catch (e) { toast(e.message); return null; } };
  previewBtn.addEventListener("click", async () => {
    sync();
    if (!form.title.trim()) return toast("Write a title first.");
    previewBtn.disabled = true;
    const r = await run(() => api.post("/api/admin/occasions/preview", { title: form.title, body: form.body, url: form.url, email: form.email, files: form.files.map(({ id, name }) => ({ id, name })) }));
    previewBtn.disabled = false;
    if (r) toast(r.emailed ? `Sent to your inbox and to ${r.to}` : "Sent to your inbox in the app");
  });
  send.addEventListener("click", async () => {
    sync();
    if (!form.title.trim()) return toast("Write a title first.");
    if (form.when === "later" && !form.at) return toast("Choose when to send it.");
    if (form.who === "chosen" && !chosen.size) return toast("Choose at least one learner.");
    const a = form.who === "chosen" ? { app: chosen.size, email: chosen.size } : d.audience;
    const when = form.when === "later" ? `on ${fmtDate(new Date(form.at).toISOString())}` : "now";
    const ok = await confirmDialog(form.when === "now" ? (form.who === "chosen" ? `Send this to ${num(chosen.size)} learner${chosen.size === 1 ? "" : "s"} now?` : "Send this to everyone now?") : "Schedule this message?", `“${form.title.replaceAll("{name}", "Aisha")}” will go ${when} to ${num(a.app)} learner${a.app === 1 ? "" : "s"} in the app${form.email ? ` and ${num(a.email)} by email` : ""}${form.banner ? ", with a banner on the Dashboard" : ""}${form.files.length ? `, with ${form.files.map((f) => f.name).join(", ")}` : ""}. You can cancel a scheduled message until it goes out.`, form.when === "now" ? "Send" : "Schedule");
    if (!ok) return;
    send.disabled = true;
    const r = await run(() => api.post("/api/admin/occasions", { title: form.title, body: form.body, url: form.url, email: form.email, banner: form.banner, tone: form.tone, includeAdmins: form.includeAdmins, occasion: form.occasion, files: form.files.map(({ id, name }) => ({ id, name })), sendAt: form.when === "later" ? new Date(form.at).toISOString() : undefined, to: form.who === "chosen" ? [...chosen] : undefined }));
    send.disabled = false;
    if (!r) return;
    d = r;
    toast(form.when === "now" ? "Sending now. It will show under Sent." : "Scheduled");
    reset();
    paintAll();
  });

  function reset() {
    title.value = ""; body.value = ""; url.value = "/"; form.occasion = ""; form.banner = false; form.email = !!d.emailReady; form.files = []; paintFile(); setWhen("now"); sync();
  }

  function useSuggestion(o) {
    title.value = o.title; body.value = o.body; url.value = o.url || "/"; form.occasion = o.id;
    const t = new Date(o.date + "T08:00:00");
    if (t.getTime() > Date.now()) { at.value = local(t); setWhen("later"); } else setWhen("now");
    sync();
    paintAll();
    document.getElementById("occ-compose")?.scrollIntoView({ behavior: "smooth", block: "start" });
    toast(o.approx ? `${o.name}: check the date, it follows the moon.` : `${o.name}: edit it if you like, then schedule it.`);
  }

  async function refresh() { d = await api.get(`/api/admin/occasions${form.includeAdmins ? "?admins=1" : ""}`); paintAll(); }
  async function cancel(id) {
    if (!(await confirmDialog("Cancel this message?", "It won't be sent.", "Cancel it"))) return;
    const r = await run(() => api.post(`/api/admin/occasions/${id}/cancel`));
    if (r) { d = r; toast("Cancelled"); paintAll(); }
  }

  const row = (b, { cancellable } = {}) => {
    const channels = [b.to ? `To ${num(b.to)} chosen` : "Everyone", "In app", b.email ? "Email" : null, b.banner ? "Banner" : null, b.files?.length ? b.files.map((f) => `${/^image/.test(f.type || "") ? "Picture" : "PDF"}: ${f.name}`).join(", ") : null].filter(Boolean).join(" · ");
    const status = b.status === "sending" ? "Sending…" : b.status === "sent" ? "Sent" : b.status === "cancelled" ? "Cancelled" : b.status === "failed" ? "Problem" : "Scheduled";
    const done = b.status === "sent" || b.status === "failed";
    return h("li", { class: "occ-row " + b.status },
      h("div", { class: "grow" }, h("b", null, b.title.replaceAll("{name}", "…")), h("small", null, `${fmtDate(done && b.sentAt ? b.sentAt : b.sendAt)} · ${channels}`),
        done ? h("small", null, `${num(b.appCount)} in the app${b.email ? ` · ${num(b.emailCount)} emailed${b.emailFailed ? ` · ${num(b.emailFailed)} failed` : ""}` : ""}`) : null,
        b.note ? h("small", { class: "bad-text" }, b.note) : null,
        // v1.21.1: who the email failed for and why, so nobody has to dig through bounce messages.
        b.failures?.length ? h("details", { class: "small" }, h("summary", { class: "bad-text" }, `See who it failed for (${b.failures.length}${b.emailFailed > b.failures.length ? ` of ${num(b.emailFailed)}` : ""})`),
          h("ul", { class: "small" }, b.failures.map((f) => h("li", null, h("b", null, f.email), f.name ? ` (${f.name})` : "", h("br"), h("span", { class: "muted" }, f.error))))) : null),
      h("span", { class: "ops-pill " + (b.status === "sent" ? "good" : b.status === "failed" ? "bad" : b.status === "cancelled" ? "muted" : "info") }, status),
      cancellable && b.status === "scheduled" ? h("button", { class: "btn ghost small", type: "button", onclick: () => cancel(b.id) }, "Cancel") : null);
  };

  function suggestions() {
    return h("div", { class: "occ-chips" }, d.suggestions.map((o) => {
      const n = daysTo(o.date);
      const scheduled = d.scheduled.some((b) => b.occasion === o.id);
      const t = h("button", { type: "button", class: "occ-chip" + (scheduled ? " done" : ""), disabled: false },
        h("span", { class: "ops-fi" }, icon(o.icon || "sparkle")),
        h("span", { class: "grow" }, h("b", null, o.name), h("small", null, `${dayLabel(o.date)}${o.approx ? " · approx." : ""} · ${n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`}`)),
        scheduled ? h("span", { class: "ops-pill good" }, "Scheduled") : icon("next"));
      t.addEventListener("click", () => useSuggestion(o));
      return t;
    }));
  }

  const picker = learnerPicker(chosen, () => paintReach());
  const whoAll = h("button", { type: "button" }, "Everyone");
  const whoChosen = h("button", { type: "button" }, "Chosen learners");
  whoAll.addEventListener("click", () => { form.who = "all"; paintAll(); });
  whoChosen.addEventListener("click", () => { form.who = "chosen"; paintAll(); });
  function composer() {
    const direct = form.who === "chosen";
    whoAll.className = direct ? "" : "on"; whoChosen.className = direct ? "on" : "";
    return h("section", { class: "card", id: "occ-compose" },
      h("div", { class: "ops-card-head" }, h("span", { class: "tt-ico" }, icon("send")), h("h3", null, "Write a message")),
      h("div", { class: "field" }, h("span", null, "Who gets it"), h("div", { class: "seg" }, whoAll, whoChosen)),
      direct ? picker : null,
      field("Title", title), field("Message", body, "Tip: {name} becomes each learner's first name."), field("Opens", url, "Where tapping it takes them, e.g. /plans or /look. Leave as / for the Dashboard, or to open the attached file when there is one."), fileSlot,
      h("div", { class: "field" }, h("span", null, "When"), h("div", { class: "seg" }, whenNow, whenLater)), atField,
      h("div", { class: "rows-tight" },
        h("div", { class: "switch-row off" }, h("span", null, h("b", null, "In the app (inbox and phone notification)"), h("small", null, "Always included. The phone notification goes to learners who turned notifications on.")), h("span", { class: "switch" }, h("input", { type: "checkbox", checked: true, disabled: true }), h("i"))),
        check("email", "Also by email", !d.emailReady ? "Email isn't set up yet. Finish it in the command centre first." : direct ? "Sent from Simrah, in her branded layout, to each chosen learner. It's a personal message, so it goes even to people who opted out of announcements." : "Sent from Simrah, in her branded layout, to learners who haven't opted out. Hosts often cap outgoing email per hour, so large lists may be slow.", !d.emailReady),
        direct ? null : check("banner", "Also show a banner on the Dashboard", "Stays until you remove it in App settings → Announcement."),
        direct ? null : check("includeAdmins", "Include administrators", "Off by default.")),
      form.banner ? field("Banner style", tone) : null,
      h("div", { class: "occ-preview" }, h("small", { class: "muted" }, "Preview"), sample),
      reach,
      h("div", { class: "row wrap", style: { gap: "8px", marginTop: "12px" } }, send, previewBtn));
  }

  const slot = { composer: h("div"), suggestions: h("div"), scheduled: h("div"), history: h("div") };
  function paintAll() {
    slot.composer.replaceChildren(composer());
    slot.suggestions.replaceChildren(h("section", { class: "card" }, h("div", { class: "ops-card-head" }, h("span", { class: "tt-ico" }, icon("calendar")), h("h3", null, "Coming up")),
      h("p", { class: "small muted", style: { marginTop: 0 } }, "Tap a day for a ready greeting in Simrah's voice. Edit it, then send now or schedule it for the morning of the day. Islamic dates follow the moon and can be a day out, so confirm them."), suggestions()));
    slot.scheduled.replaceChildren(d.scheduled.length ? h("section", { class: "card" }, h("div", { class: "ops-card-head" }, h("span", { class: "tt-ico" }, icon("clock")), h("h3", null, "Scheduled")), h("ul", { class: "occ-list" }, d.scheduled.map((b) => row(b, { cancellable: true })))) : "");
    slot.history.replaceChildren(h("section", { class: "card" }, h("div", { class: "ops-card-head" }, h("span", { class: "tt-ico" }, icon("history")), h("h3", null, "Sent")),
      d.history.length ? h("ul", { class: "occ-list" }, d.history.map((b) => row(b))) : h("p", { class: "small muted" }, "Nothing sent yet.")));
    sync(); paintReach();
    atField.hidden = form.when !== "later";
  }
  root.append(
    h("h2", { class: "page-title" }, "Messages & announcements"),
    h("p", { class: "lead" }, "Message everyone or only the learners you choose, greet learners on special days, or announce something new. Messages go to their inbox and phone, and by email if you choose."),
    h("div", { class: "occ-grid" }, h("div", null, slot.suggestions, slot.scheduled, slot.history), slot.composer));
  paintAll();
  // Keeps the "Sending…" and "Scheduled" lists up to date.
  const timer = setInterval(() => {
    if (!root.isConnected) return clearInterval(timer);
    if (document.hidden || document.querySelector(".modal-back")) return;
    if (d.scheduled.length || d.history.some((b) => b.status === "sending")) api.get(`/api/admin/occasions${form.includeAdmins ? "?admins=1" : ""}`).then((r) => { const was = JSON.stringify([d.scheduled, d.history]); d = r; if (was !== JSON.stringify([d.scheduled, d.history])) { slot.suggestions.replaceChildren(); paintAll(); } }).catch(() => {});
  }, 15_000);
  onCleanup?.(() => clearInterval(timer));
}
