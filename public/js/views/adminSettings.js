// Administration → App settings: the administrator's control room. Whether learners pay, plans and prices (with
// what the AI is likely to cost on each), Paystack, which features are on, who can sign up, an announcement for
// everyone, study nudges, a message to all learners, and the company shown as "A product of …".
import { setSlogan } from "../poweredBy.js";
import { api } from "../api.js";
import { refreshUser, state } from "../main.js";
import { confirmDialog, h, icon, modal, productOf, toast, skeleton } from "../ui.js";
import { SKINS, STYLES, WALLS } from "../look.js";

const naira = (n) => "₦" + Math.round(Number(n) || 0).toLocaleString("en-NG");
/**
 * v1.47 What one use of each allowance costs, in Naira: measured from the last 60 days of AI calls where there are
 * enough of them (the server sends them as d.unitCosts), otherwise an estimate for Meta Muse Spark Contributor.
 * School subjects, promotion papers and university courses are shared: most learners get a copy someone already paid
 * for, so a third of them are counted as new.
 */
let UNIT = { courses: 40, solves: 4, assistant: 0.5, past: 4.5, deen: 0.8, note: 0.15, web: 5, identify: 1.5, translate: 0.4, aiGame: 0.25 };
const TYPICAL = 0.25; // most learners use about a quarter of what a plan allows
const SHARED = 1 / 3;

function costOf(p) {
  const a = p.allow;
  const worst = a.courses * UNIT.courses + a.solves * UNIT.solves + a.assistantDay * 30 * UNIT.assistant + a.past * UNIT.past + (a.deenDay || 0) * 30 * UNIT.deen + (a.deenNote ? 30 * UNIT.note : 0)
    + ((a.school || 0) + (a.promo || 0) + (a.uni || 0)) * SHARED * UNIT.courses + (a.webDay || 0) * 30 * UNIT.web + (a.idDay || 0) * 30 * UNIT.identify + (a.trDay || 0) * 30 * (UNIT.translate || 0.4) + (a.aiGameDay || 0) * 30 * (UNIT.aiGame || 0.25);
  return { worst, typical: worst * TYPICAL };
}
/** Paystack's local card fee: 1.5% + ₦100 (the ₦100 waived under ₦2,500), at most ₦2,000. */
const paystackFee = (n) => (n ? Math.min(2000, n * 0.015 + (n >= 2500 ? 100 : 0)) : 0);

// v2.71 "only" draws part of the screen: Plans & prices shows the plans ("learner") or the business prices ("business");
// App settings shows everything else.
export async function adminSettings({ main, setTitle, only = "" }) {
  setTitle(only === "learner" ? "Learner plans" : only === "business" ? "Business" : "App settings", "/admin");
  let d = await api.get("/api/admin/control");
  if (d.unitCosts) UNIT = Object.fromEntries(Object.entries(d.unitCosts).map(([k, v]) => [k, v.ngn]));
  const save = async (body, msg = "Saved") => {
    try {
      d = await api.put("/api/admin/control", body);
      toast(msg);
      await refreshUser().catch(() => {});
      draw();
      return true;
    } catch (e) { toast(e.message); return false; }
  };
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast("Copied"); } catch { toast(text); } };
  const switchRow = (on, title, sub, onChange) => {
    const input = h("input", { type: "checkbox", checked: on });
    input.addEventListener("change", () => onChange(input.checked, input));
    return h("label", { class: "switch-row" }, h("span", null, h("b", null, title), sub ? h("small", null, sub) : null), h("span", { class: "switch" }, input, h("i")));
  };
  const section = (id, ic, title, sub, ...body) => h("section", { class: "card ctl-card", id }, h("div", { class: "ctl-head" }, h("span", { class: "tt-ico" }, icon(ic)), h("div", null, h("h3", null, title), sub ? h("p", { class: "small muted" }, sub) : null)), ...body);

  function charging() {
    const p = d.paystack;
    const check = h("button", { class: "btn ghost small", type: "button" }, icon("refresh"), "Check connection");
    check.addEventListener("click", async () => {
      check.disabled = true;
      try { const r = await api.post("/api/admin/paystack/check", {}); toast(`Paystack is connected (${r.mode} mode)`); } catch (e) { toast(e.message); } finally { check.disabled = false; }
    });
    const pay = p.payments;
    return section("charging", "card", "Charging for plans", "While this is off, everyone uses the app free within the pilot's weekly allowance.",
      switchRow(d.billing, d.billing ? "Learners pay for plans" : "Free pilot (no payments)", d.billing ? "Each learner gets their plan's monthly allowance. New learners start on the free plan." : "Turn on when you're ready to charge. Plans and checkout are ready.", async (on, input) => {
        if (on && !p.ready && !(await confirmDialog("Turn on charging without Paystack?", "Paystack isn't connected yet, so learners can't pay in the app. They'll see your WhatsApp and email instead.", "Turn on"))) { input.checked = false; return; }
        if (!(await confirmDialog(on ? "Start charging for plans?" : "Go back to the free pilot?", on ? "Learners move to the free Starter plan unless they have a paid plan, and the monthly allowances apply. You can switch back any time." : "Everyone gets the pilot's weekly allowance again. Paid plans keep their dates.", on ? "Start charging" : "Back to the pilot"))) { input.checked = !on; return; }
        save({ billing: on }, on ? "Charging is on" : "Back to the free pilot");
      }),
      h("div", { class: "ps-status" },
        h("div", { class: "row between wrap", style: { gap: "8px" } },
          h("b", null, "Paystack ", h("span", { class: "pill " + (p.ready ? (p.mode === "live" ? "good" : "accent") : "") }, p.ready ? (p.mode === "live" ? "Live" : p.mode === "test" ? "Test mode" : "Connected") : "Not connected")),
          p.ready ? check : null),
        p.ready
          ? h("p", { class: "small muted" }, "Upgrade opens Paystack's secure checkout; plans switch on and renew by themselves. Paystack plans are created automatically for each price.")
          : h("ol", { class: "small steps-list" },
              h("li", null, "In Paystack: Settings → API Keys & Webhooks. Copy your ", h("b", null, "Secret Key"), "."),
              h("li", null, "In cPanel → Setup Node.js App → this app → Environment variables: add ", h("code", null, "PAYSTACK_SECRET_KEY"), " with that key, then restart the app. Never paste the key anywhere else."),
              h("li", null, "Back in Paystack, paste the webhook address below into ", h("b", null, "Webhook URL"), " and save.")),
        h("div", { class: "copy-line" }, h("small", { class: "muted" }, "Webhook URL"), h("code", null, p.webhook), h("button", { class: "icon-btn", type: "button", "aria-label": "Copy webhook URL", onclick: () => copy(p.webhook) }, icon("copy")))),
      pay && (pay.recent.length || pay.subscribers) ? h("div", { class: "pay-sum" },
        h("div", { class: "stat-row three" },
          h("div", { class: "stat-tile" }, h("span", { class: "st-label" }, "Paid this month"), h("b", { class: "st-value" }, naira(pay.month.total)), h("small", { class: "st-note" }, `${pay.month.n} payment${pay.month.n === 1 ? "" : "s"}`)),
          h("div", { class: "stat-tile" }, h("span", { class: "st-label" }, "On a paid plan"), h("b", { class: "st-value" }, String(pay.subscribers)), h("small", { class: "st-note" }, "learners")),
          h("div", { class: "stat-tile" }, h("span", { class: "st-label" }, "Mode"), h("b", { class: "st-value" }, p.mode === "live" ? "Live" : p.mode === "test" ? "Test" : "—"))),
        pay.recent.length ? h("table", { class: "table small" }, h("tr", null, h("th", null, "Learner"), h("th", null, "Plan"), h("th", null, "Amount"), h("th", null, "Status")),
          pay.recent.map((r) => h("tr", null, h("td", null, r.name || r.email || "—", h("div", { class: "tiny muted" }, (r.paid_at || r.created_at).slice(0, 10))), h("td", null, `${r.plan} · ${r.interval === "year" ? "yearly" : "monthly"}`), h("td", null, naira(r.amount)), h("td", null, r.kind === "old-plan" ? h("b", { class: "bad-text" }, "old plan — refund") : r.kind === "renewal" ? "renewal" : r.status)))) : null) : null);
  }

  function plansCard() {
    const edits = {};
    const field = (label, input, note) => h("label", { class: "field" }, h("span", null, label), input, note ? h("small", { class: "muted" }, note) : null);
    const cards = d.plans.map((p) => {
      const e = (edits[p.id] = { allow: {} });
      const est = h("div", { class: "cost-est" });
      const drawEst = () => {
        const allow = { ...p.allow, ...Object.fromEntries(Object.entries(e.allow).filter(([, v]) => v !== undefined).map(([k, v]) => [k, typeof v === "boolean" ? v : Number(v) || 0])) };
        const price = e.price !== undefined ? Number(e.price) || 0 : p.price || 0;
        const c = costOf({ allow });
        if (p.contact) return est.replaceChildren(h("small", { class: "muted" }, "Priced per institution."));
        const fee = paystackFee(price);
        const margin = price ? Math.round(((price - fee - c.typical) / price) * 100) : null;
        est.replaceChildren(
          h("div", null, h("small", null, "AI cost per learner a month"), h("b", null, `${naira(c.typical)} typical`), h("small", null, `${naira(c.worst)} if every allowance is used`)),
          price ? h("div", { class: margin < 20 ? "bad" : margin < 40 ? "warn" : "good" }, h("small", null, "Left after AI and Paystack"), h("b", null, `${margin}%`), h("small", null, `of ${naira(price)} (fee ${naira(fee)})`)) : h("div", null, h("small", null, "Free plan"), h("b", null, "Cost of growth"), h("small", null, "keep it small")));
      };
      // An emptied box means "leave it as it is", never 0 (0 uploads for every free learner would be a costly slip).
      const num = (key, val, max, onSet) => {
        const i = h("input", { class: "input num", type: "number", min: 0, max, step: 1, inputmode: "numeric", value: val ?? "", placeholder: String(val ?? "") });
        i.addEventListener("input", () => { onSet(i.value.trim() === "" ? undefined : i.value); drawEst(); });
        return i;
      };
      const tick = (label, on, onSet) => {
        const i = h("input", { type: "checkbox", checked: on });
        i.addEventListener("change", () => { onSet(i.checked); drawEst(); });
        return h("label", { class: "tick" }, i, label);
      };
      const name = h("input", { class: "input", value: p.name, maxlength: 40 });
      name.addEventListener("input", () => (e.name = name.value));
      const tagline = h("input", { class: "input", value: p.tagline || "", maxlength: 140 });
      tagline.addEventListener("input", () => (e.tagline = tagline.value));
      const extras = h("textarea", { class: "input", rows: 3, maxlength: 800 }, (p.extras || []).join("\n"));
      extras.addEventListener("input", () => (e.extras = extras.value));
      drawEst();
      return h("details", { class: "plan-edit", open: p.id === "plus" },
        h("summary", null, h("b", null, p.name), h("span", { class: "muted small" }, p.contact ? "Custom pricing" : p.price ? `${naira(p.price)} a month · ${naira(p.yearly)} a year` : "Free"), p.visible ? null : h("span", { class: "pill" }, "Hidden"), p.highlight ? h("span", { class: "pill accent" }, "Most popular") : null),
        h("div", { class: "pe-grid" },
          field("Name", name), field("Tagline", tagline),
          p.id !== "free" && !p.contact ? field("Price a month (₦)", num("price", p.price, 10_000_000, (v) => (e.price = v))) : null,
          p.id !== "free" && !p.contact ? field("Price a year (₦)", num("yearly", p.yearly, 100_000_000, (v) => (e.yearly = v)), p.price ? `12 months would be ${naira(p.price * 12)}` : null) : null),
        h("p", { class: "tiny muted pe-sub" }, "Allowance"),
        h("div", { class: "pe-grid four" }, d.allowKeys.map((k) => field(k.label.replace("the companion", state.config.assistantName), num(k.id, p.allow[k.id], k.max, (v) => (e.allow[k.id] = v))))),
        h("div", { class: "row wrap", style: { gap: "14px", margin: "6px 0 10px" } },
          tick("Photos of notes", p.allow.photos, (v) => (e.allow.photos = v)),
          tick("Lecture recordings", p.allow.recordings, (v) => (e.allow.recordings = v)),
          tick("Simrah's note on the daily hadith", p.allow.deenNote, (v) => (e.allow.deenNote = v)),
          tick("Show on the Plans page", p.visible, (v) => (e.visible = v)),
          tick("Most popular", p.highlight, (v) => (e.highlight = v))),
        field("Extra lines on the plan card (one per line)", extras, "The allowance lines are written for you from the numbers above."),
        est);
    });
    const saveBtn = h("button", { class: "btn", type: "button" }, icon("check"), "Save plans");
    saveBtn.addEventListener("click", async () => {
      const body = {};
      for (const [id, e] of Object.entries(edits)) {
        const out = {};
        for (const k of ["name", "tagline", "visible", "highlight", "extras"]) if (e[k] !== undefined) out[k] = e[k];
        for (const k of ["price", "yearly"]) if (e[k] !== undefined && e[k] !== "") out[k] = Number(e[k]);
        const allow = Object.entries(e.allow).filter(([, v]) => v !== undefined);
        if (allow.length) out.allow = Object.fromEntries(allow.map(([k, v]) => [k, typeof v === "boolean" ? v : Number(v)]));
        if (Object.keys(out).length) body[id] = out;
      }
      if (!Object.keys(body).length) return toast("Nothing changed");
      saveBtn.disabled = true;
      try { await save({ plans: body }, "Plans saved"); } finally { saveBtn.disabled = false; }
    });
    const reset = h("button", { class: "btn ghost", type: "button" }, "Back to the recommended plans");
    reset.addEventListener("click", async () => {
      if (!(await confirmDialog("Use the recommended plans?", "Starter free (2 uploads, 8 Quick Solves a month), Plus ₦3,500, Secondary School ₦5,000, Professional ₦6,000. Your changes to plans are replaced.", "Use them"))) return;
      try { d = await api.post("/api/admin/plans/reset", {}); toast("Recommended plans restored"); draw(); } catch (e) { toast(e.message); }
    });
    return section("plans", "star", "Plans and prices", "What each plan costs and gives. The estimate shows what the AI is likely to cost per learner, so the price covers it. A price change applies to new subscriptions; current subscribers keep their price until they change plan.",
      ...cards,
      h("p", { class: "tiny muted" }, `${Object.values(d.unitCosts || {}).some((x) => x.measured) ? "From your last 60 days of AI calls (an estimate where there aren't enough yet)" : "Estimates for Muse Spark Contributor pricing until there are enough real calls"}: about ${naira(UNIT.courses)} per course built, ${naira(UNIT.solves)} per Quick Solve, ${UNIT.assistant < 1 ? "under ₦1" : naira(UNIT.assistant)} per question, ${naira(UNIT.past)} per set of past questions, ${naira(UNIT.web)} per new web search, ${naira(UNIT.identify || 1.5)} per photo identified and ${UNIT.translate < 1 ? "under ₦1" : naira(UNIT.translate)} per new translation. School subjects, promotion papers and university courses count a third as new (the rest are shared copies). A typical learner uses about a quarter of the allowance. Voices (Azure, ElevenLabs) are billed by those services and aren't included. Administration → AI spending shows the real totals.`),
      h("div", { class: "row wrap", style: { gap: "8px", justifyContent: "flex-end" } }, reset, saveBtn));
  }

  // v2.71 invitations moved here from the Admin home: they matter only while sign-up needs one.
  function inviteRow() {
    const make = h("button", { class: "btn soft small", type: "button" }, icon("plus"), "Create an invitation");
    make.addEventListener("click", async () => {
      const note = h("input", { class: "input", placeholder: "Who is it for? (optional)", maxlength: 120 });
      const uses = h("select", { class: "input" }, [1, 5, 20].map((n) => h("option", { value: n }, n === 1 ? "1 person" : `${n} people`)));
      const ok = await modal("New invitation", h("div", null, h("label", { class: "field" }, h("span", null, "Note"), note), h("label", { class: "field" }, h("span", null, "Can be used by"), uses)),
        [{ label: "Cancel", class: "ghost", value: false }, { label: "Create", value: true }]);
      if (!ok) return;
      try {
        const r = await api.post("/api/admin/invites", { note: note.value, maxUses: Number(uses.value), days: 30 });
        const link = `${location.origin}/join?code=${r.code}`;
        await modal("Invitation ready", h("div", null, h("p", { class: "muted" }, "Share this code or link. It's shown only once and expires in 30 days."), h("p", { class: "code center" }, r.code),
          h("input", { class: "input", readonly: true, value: link, onclick: (e) => e.target.select() })), [{ label: "Copy link", value: "copy" }, { label: "Done", class: "ghost", value: true }])
          .then(async (v) => { if (v === "copy") { try { await navigator.clipboard.writeText(link); toast("Link copied"); } catch { toast("Select the link and copy it"); } } });
      } catch (e) { toast(e.message); }
    });
    return h("div", { class: "row between wrap", style: { gap: "8px" } }, h("span", { class: "small muted" }, "New people need an invitation code. Each one is shown once and lasts 30 days."), make);
  }

  function features() {
    const seg = h("div", { class: "seg" }, [["open", "Anyone"], ["invite", "With an invitation"], ["closed", "Closed"]].map(([v, l]) => {
      const b = h("button", { type: "button", class: d.signup === v ? "on" : "" }, l);
      b.addEventListener("click", () => save({ signup: v }, v === "open" ? "Anyone can sign up" : v === "invite" ? "Sign-up needs an invitation" : "Sign-up is closed"));
      return b;
    }));
    const grouped = [
      [true, "AI required", "These features make AI requests or create AI-generated material."],
      [false, "Works without AI", "These features work without an AI request; some may include optional AI actions."],
    ].map(([aiRequired, title, note]) => h("div", { class: "stack" }, h("h4", { class: "section-title" }, title), h("p", { class: "tiny muted" }, note),
      h("div", { class: "rows-tight" }, d.featureList.filter((f) => !!f.aiRequired === aiRequired).map((f) => switchRow(d.features[f.id], f.label, f.note, (on) => save({ features: { [f.id]: on } }, `${f.label}: ${on ? "on" : "off"}`))))));
    return section("features", "sliders", "Features", "Switch parts of the app on or off for everyone. Administrators keep everything so you can try things out.",
      h("div", { class: "field" }, h("span", null, "Who can create an account?"), seg),
      d.signup === "invite" ? inviteRow() : null,
      ...grouped);
  }

  function announcement() {
    const a = d.announcement;
    const text = h("textarea", { class: "input", rows: 3, maxlength: 280, placeholder: "e.g. Exams start 4 November. Past questions for ACC 201 are now in the Library!" }, a.text);
    const link = h("input", { class: "input", value: a.link, placeholder: "Link (optional), e.g. /catalogue or https://…" });
    const label = h("input", { class: "input", value: a.label, maxlength: 40, placeholder: "Link text, e.g. Open the Library" });
    let tone = a.tone;
    const tones = h("div", { class: "seg" });
    const drawTones = () => tones.replaceChildren(...[["info", "Information"], ["celebrate", "Good news"], ["warning", "Important"]].map(([v, l]) => h("button", { type: "button", class: tone === v ? "on" : "", onclick: () => { tone = v; drawTones(); } }, l)));
    drawTones();
    const on = h("input", { type: "checkbox", checked: a.on });
    const go = h("button", { class: "btn", type: "button" }, icon("send"), "Save announcement");
    go.addEventListener("click", () => save({ announcement: { text: text.value, link: link.value, label: label.value, tone, on: on.checked } }, on.checked && text.value.trim() ? "Announcement is showing on Today" : "Announcement saved (not showing)"));
    return section("announce", "mail", "Announcement", "A message at the top of every learner's Home until they close it. Changing the text shows it again to everyone.",
      h("label", { class: "field" }, h("span", null, "Message"), text),
      h("div", { class: "pe-grid" }, h("label", { class: "field" }, h("span", null, "Link"), link), h("label", { class: "field" }, h("span", null, "Link text"), label)),
      h("div", { class: "field" }, h("span", null, "Style"), tones),
      h("label", { class: "switch-row" }, h("span", null, h("b", null, "Show it now")), h("span", { class: "switch" }, on, h("i"))),
      h("div", { class: "row", style: { justifyContent: "flex-end" } }, go));
  }

  function nudges() {
    const n = d.nudges;
    const time = h("input", { class: "input", type: "time", value: n.time, style: { maxWidth: "150px" } });
    const lines = h("textarea", { class: "input", rows: 6 }, n.lines.join("\n"));
    const recap = h("input", { type: "checkbox", checked: n.recap });
    const saveN = h("button", { class: "btn soft", type: "button" }, icon("check"), "Save nudges");
    saveN.addEventListener("click", () => save({ nudges: { time: time.value, recap: recap.checked, lines: lines.value } }, "Nudges saved"));
    const title = h("input", { class: "input", maxlength: 120, placeholder: "e.g. Mock exams are now open!" });
    const body = h("textarea", { class: "input", rows: 2, maxlength: 500, placeholder: "A line or two (optional)" });
    const url = h("input", { class: "input", placeholder: "Opens (optional), e.g. /catalogue" });
    const send = h("button", { class: "btn", type: "button" }, icon("send"), "Send to everyone");
    send.addEventListener("click", async () => {
      if (!title.value.trim()) return toast("Write a title first");
      if (!(await confirmDialog("Send to every learner?", `“${title.value.trim()}” goes to every learner's notifications, and to their phones where notifications are on.`, "Send"))) return;
      send.disabled = true;
      try { const r = await api.post("/api/admin/broadcast", { title: title.value, body: body.value, url: url.value.trim() }); toast(`Sent to ${r.sent} learner${r.sent === 1 ? "" : "s"}`); title.value = body.value = url.value = ""; } catch (e) { toast(e.message); } finally { send.disabled = false; }
    });
    return section("nudges", "bell", "Study nudges and messages", `On days a learner hasn't studied, ${state.config.assistantName} sends one friendly nudge built from their next lesson, flashcards due or exam date. Learners can change the time or switch nudges off.`,
      h("div", { class: "pe-grid" }, h("label", { class: "field" }, h("span", null, "Usual nudge time"), time), h("label", { class: "switch-row" }, h("span", null, h("b", null, "Sunday recap"), h("small", null, "A summary of the week, on Sunday evening")), h("span", { class: "switch" }, recap, h("i")))),
      h("label", { class: "field" }, h("span", null, "Encouraging lines (one per line; one is added to each nudge)"), lines),
      h("div", { class: "row", style: { justifyContent: "flex-end" } }, saveN),
      h("hr", { class: "soft-hr" }),
      h("b", null, "Send a message to every learner"),
      h("label", { class: "field" }, h("span", null, "Title"), title),
      h("label", { class: "field" }, h("span", null, "Message"), body),
      h("label", { class: "field" }, h("span", null, "Opens"), url),
      h("div", { class: "row", style: { justifyContent: "flex-end" } }, send));
  }

  function lookCard() {
    const cur = d.look || {};
    const pick = (opts, value) => { const el = h("select", { class: "input" }, opts.map(([v, l]) => h("option", { value: v, selected: v === value }, l))); return el; };
    const skin = pick(SKINS.map((x) => [x.id, x.name]), cur.skin || "ocean");
    const wall = pick(WALLS.filter((w) => w.id !== "photo").map((w) => [w.id, w.name]), cur.wall || "none");
    const styleId = STYLES.find((x) => x.corners === cur.corners && x.cards === cur.cards && x.density === cur.density && x.font === cur.font)?.id || "soft";
    const style = pick(STYLES.map((x) => [x.id, `${x.name} — ${x.note}`]), styleId);
    const saveL = h("button", { class: "btn soft", type: "button" }, icon("check"), "Save");
    saveL.addEventListener("click", () => { const st = STYLES.find((x) => x.id === style.value); save({ look: { skin: skin.value, wall: wall.value, corners: st.corners, cards: st.cards, density: st.density, font: st.font } }, "Starting look saved"); });
    return section("look", "palette", "Starting look", "The colours, wallpaper and layout new visitors see first. Learners can change their own under Me → Make it yours, and keep their choice.",
      h("div", { class: "pe-grid" }, h("label", { class: "field" }, h("span", null, "Colour skin"), skin), h("label", { class: "field" }, h("span", null, "Wallpaper"), wall)),
      h("label", { class: "field" }, h("span", null, "Layout style"), style),
      h("div", { class: "row", style: { justifyContent: "flex-end" } }, saveL));
  }

  function brandCard() {
    const company = h("input", { class: "input", value: d.company, maxlength: 80 });
    const words = h("input", { class: "input", value: d.slogan, maxlength: 90 });
    const preview = h("div", { class: "brand-preview" }, productOf(d.company));
    words.addEventListener("input", () => { setSlogan(words.value || d.slogan); preview.replaceChildren(productOf(d.company)); });
    const saveB = h("button", { class: "btn soft", type: "button" }, icon("check"), "Save");
    saveB.addEventListener("click", () => save({ company: company.value, slogan: words.value }, "Company saved"));
    return section("brand", "shield", "Company", "Used on certificates and in Simrah’s answers. The badge, the logo and the slogan are shown across the app, in emails, in documents and on share pictures.",
      h("label", { class: "field" }, h("span", null, "Company name"), company), h("label", { class: "field" }, h("span", null, "Slogan, shown under the logo"), words), preview,
      h("div", { class: "row", style: { justifyContent: "flex-end" } }, saveB));
  }


  /** v1.11: the weekly parent report's branding and wording, with a live preview of a made-up week. */
  function parentReportCard() {
    const box = h("div", { class: "stack" }, skeleton());
    const card = section("parent-report", "mail", "Parent report", "The weekly report parents and guardians get by email (and the text of the WhatsApp version). The preview shows a made-up week. You can write {child}, {parent}, {app}, {assistant} and {week} and they're filled in for each family.", box);
    api.get("/api/admin/parent-report").then(({ brand, email }) => {
      const input = (k, max, rows = 0) => (rows ? h("textarea", { class: "input", rows, maxlength: max }, brand[k] || "") : h("input", { class: "input", value: brand[k] || "", maxlength: max }));
      const f = {
        title: input("title", 60), subject: input("subject", 120), greeting: input("greeting", 80), intro: input("intro", 400, 3),
        messageTitle: input("messageTitle", 80), message: input("message", 800, 4), signoff: input("signoff", 240, 3),
        button: input("button", 40), link: h("input", { class: "input", value: brand.link || "", maxlength: 200, placeholder: "Leave empty for the app's address", inputmode: "url" }),
        footer: input("footer", 300, 2),
        colour: h("input", { class: "input colour-input", type: "color", value: brand.colour }), accent: h("input", { class: "input colour-input", type: "color", value: brand.accent }),
      };
      const toggles = { showCompanion: brand.showCompanion, showContact: brand.showContact };
      const values = () => ({ ...Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])), ...toggles });
      const frame = h("iframe", { class: "report-frame", title: "Report preview", loading: "lazy" });
      let timer = 0;
      const refresh = () => { clearTimeout(timer); timer = setTimeout(() => { frame.src = `/api/admin/parent-report/preview?b=${encodeURIComponent(JSON.stringify(values()))}`; }, 400); };
      Object.values(f).forEach((el) => el.addEventListener("input", refresh));
      const saveR = h("button", { class: "btn soft", type: "button" }, icon("check"), "Save");
      saveR.addEventListener("click", async () => {
        saveR.disabled = true;
        try { await api.put("/api/admin/parent-report", values()); toast("Parent report saved"); } catch (e) { toast(e.message); } finally { saveR.disabled = false; }
      });
      const test = h("button", { class: "btn ghost", type: "button", disabled: !email, title: email ? "" : "Email isn't set up yet" }, icon("mail"), "Send me a sample");
      test.addEventListener("click", async () => {
        test.disabled = true;
        try { const r = await api.post("/api/admin/parent-report/test", { brand: values() }); toast(`Sample sent to ${r.to}`); } catch (e) { toast(e.message); } finally { test.disabled = false; }
      });
      const reset = h("button", { class: "btn ghost", type: "button" }, icon("refresh"), "Back to the original");
      reset.addEventListener("click", async () => {
        if (!(await confirmDialog("Reset the parent report?", "The wording and colours go back to the original. Your message to parents is removed.", "Reset"))) return;
        try { const r = await api.put("/api/admin/parent-report", { reset: true }); brand = r.brand; for (const k of Object.keys(f)) f[k].value = brand[k] || ""; toggles.showCompanion = brand.showCompanion; toggles.showContact = brand.showContact; drawToggles(); refresh(); toast("Back to the original"); } catch (e) { toast(e.message); }
      });
      const toggleBox = h("div", { class: "stack" });
      const drawToggles = () => toggleBox.replaceChildren(
        switchRow(toggles.showCompanion, `Show ${state.config.assistantName}'s picture`, "Next to her suggestion for the week.", (on) => { toggles.showCompanion = on; refresh(); }),
        switchRow(toggles.showContact, "Show your contact details", "Your WhatsApp, email and website (set in Simrah's knowledge), at the foot.", (on) => { toggles.showContact = on; refresh(); }));
      drawToggles();
      const fld = (label, el, hint) => h("label", { class: "field" }, h("span", null, label), el, hint ? h("small", { class: "muted" }, hint) : null);
      box.replaceChildren(
        h("div", { class: "report-editor" },
          h("div", { class: "stack" },
            h("div", { class: "pe-grid" }, fld("Main colour", f.colour), fld("Highlight colour", f.accent)),
            fld("Report title", f.title), fld("Email subject", f.subject), fld("Greeting", f.greeting, "Without a parent's name, {parent} reads “Parent or Guardian”."),
            fld("Opening paragraph", f.intro),
            fld("Your message to parents (optional)", f.message, "A notice for every family this week, like exam dates, a holiday or an offer. Leave empty to leave it out."),
            fld("Heading for your message", f.messageTitle),
            fld("Sign-off", f.signoff), h("div", { class: "pe-grid" }, fld("Button text", f.button), fld("Button link", f.link)),
            fld("Extra footer line (optional)", f.footer, "For example your address or school partners."),
            toggleBox),
          h("div", { class: "report-preview-wrap" }, h("p", { class: "small muted" }, "Preview"), frame)),
        email ? null : h("p", { class: "notice info small" }, "Email isn't set up on this app yet, so reports go only by WhatsApp for now."),
        h("div", { class: "row", style: { justifyContent: "flex-end", flexWrap: "wrap", gap: "8px" } }, reset, test, saveR));
      refresh();
    }).catch((e) => box.replaceChildren(h("p", { class: "notice warn small" }, e.message)));
    return card;
  }
  const reportCard = parentReportCard();
  const nav = h("nav", { class: "ctl-nav" }, [["features", "Features"], ["announce", "Announcement"], ["nudges", "Nudges"], ["look", "Starting look"], ["parent-report", "Parent report"], ["brand", "Company"]].map(([id, l]) => h("a", { href: `#${id}`, onclick: (e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }); } }, l)));
  function draw() {
    main.className = "main wide admin-settings";
    main.replaceChildren(
      ...(only === "learner" ? [h("p", { class: "lead" }, "Whether learners pay, and what each plan costs and gives. Business and Research plans are in the other tabs."), h("a", { class: "btn soft", href: "/admin/live?tab=apps", "data-link": "" }, icon("grid"), "Which apps and daily AI calls each plan includes"), charging(), plansCard()]
        : only === "business" ? [h("p", { class: "lead" }, "Business prices, subscriptions and Outcome Passes. To give one business a subscription, open Business accounts."), h("a", { class: "btn soft", href: "/admin/business", "data-link": "" }, icon("briefcase"), "Business accounts and subscriptions")]
          : [h("h2", { class: "page-title" }, "App settings"), h("p", { class: "lead" }, "Everything you control, in one place. Changes apply straight away — no restart. Plans and prices are under Plans & prices."),
            h("a", { class: "btn soft", href: "/admin/plans", "data-link": "" }, icon("star"), "Plans & prices"), nav, features(), announcement(), nudges(), lookCard(), reportCard, brandCard()]),
      only !== "business" ? null : section("business-premium-controls", "briefcase", "Business and premium controls", "Prices, business subscriptions, Outcome Passes and ledger corrections.", h("div", { class: "stack", "data-integrated-v2-admin": "", "data-simrah-v2": "" }, h("p", { class: "muted small" }, "Loading controls…"))));
    const host = main.querySelector("[data-integrated-v2-admin]");
    if (!host) return;
    import("/v2/assets/api.mjs").then(async ({ loadSession }) => {
      const session = await loadSession();
      const { renderAdmin } = await import("/v2/assets/admin.mjs");
      if (host.isConnected) await renderAdmin(host, session, { includeDebug: false });
    }).catch((e) => { if (host.isConnected) host.replaceChildren(h("p", { class: "notice warn small" }, e.message)); });
  }
  draw();
}
