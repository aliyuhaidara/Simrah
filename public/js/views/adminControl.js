// Administration → Command centre: how the app is doing right now (numbers, trends, health, what needs attention,
// what just happened) and the switches that act on the whole app at once. It refreshes itself every few seconds.
import { api } from "../api.js";
import { columns, stat } from "../charts.js";
import { seeWho } from "../who.js";
import { confirmDialog, h, icon, sheet, toast } from "../ui.js";

const naira = (n) => "₦" + Math.round(Number(n) || 0).toLocaleString("en-NG");
const num = (n) => Number(n || 0).toLocaleString("en-NG");
const bytes = (n) => (n >= 1073741824 ? (n / 1073741824).toFixed(1) + " GB" : n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(0, Math.round(n / 1024)) + " KB");
const span = (s) => {
  const d = Math.floor(s / 86400), hr = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${hr}h` : hr ? `${hr}h ${m}m` : `${m}m`;
};
const ago = (iso) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`;
};
const shortDay = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const rows = (series) => series.map((p) => ({ label: p.day.slice(8), long: shortDay(p.day), value: p.value }));
const delta = (now, before) => (before ? `${now >= before ? "+" : ""}${Math.round(((now - before) / before) * 100)}% on last week` : now ? "new this week" : "no change");

const ACTIONS = {
  "app-settings": "Changed app settings", maintenance: "Maintenance mode", "ai-pause": "AI", "signups-pause": "Sign-ups", "signout-all": "Signed everyone out", "force-refresh": "Forced a refresh",
  broadcast: "Sent a message", role: "Changed a role", pause: "Paused an account", unpause: "Re-opened an account", "temp-password": "Gave a temporary password", "delete-account": "Deleted an account", "self-delete": "Deleted their own account", "phone-apps": "Changed the phone apps", services: "Changed keys & services", "services-test": "Tested a service", "dev-unlock": "Unlocked developer changes", "server-settings": "Changed server settings", "code-edit": "Changed the code", "code-upload": "Uploaded a file to the app", "code-delete": "Deleted an app file", "code-undo": "Put back an app file", "code-ai": "Asked the AI for a code change", "code-publish": "Published changes", "package-add": "Added a package", "package-remove": "Removed a package", "data-upload": "Uploaded to the data folder", "data-delete": "Deleted from the data folder", "data-download": "Downloaded a data file", "data-restore": "Restored the database", "data-restore-cancel": "Cancelled a database restore",
  "ai-budget": "Changed the AI budget", "allowance-set": "Set an allowance", "allowance-approve": "Approved a request", "allowance-decline": "Declined a request", "allowance-defaults": "Changed weekly allowances",
  "plans-reset": "Reset plans", "test-email": "Sent a test email", "alerts": "Changed email alerts", "broadcast-schedule": "Scheduled a message", "broadcast-cancel": "Cancelled a scheduled message", "catalogue-remove": "Removed a Library course",
};
const FEED_ICON = { signup: "user", course: "library", solve: "scan", payment: "card", "payment-bad": "card", failure: "flag", request: "bell" };

export async function adminControl({ main, setTitle, onCleanup }) {
  setTitle("Command centre", "/admin");
  main.className = "main wide ops";
  let d;
  try { d = await api.get("/api/admin/ops", { noOffline: true }); } catch (e) {
    main.replaceChildren(h("div", { class: "empty" }, icon("flag"), h("h3", null, "The command centre couldn't load"), h("p", { class: "muted" }, e.status === 404 ? "The server doesn't have this version yet. Restart the app in Setup Node.js App, then reload this page." : e.message), h("button", { class: "btn soft", onclick: () => location.reload() }, "Try again")));
    return;
  }
  let live = true;
  let loading = false;
  const root = h("div", { class: "ops-root" });
  main.replaceChildren(root);

  const run = async (fn, msg) => {
    try { const r = await fn(); if (r && r.numbers) d = r; if (msg) toast(msg); paint(); return r; } catch (e) { toast(e.message); return null; }
  };
  const setControls = (body, msg) => run(() => api.put("/api/admin/ops/controls", body), msg);

  /* ---------- small pieces ---------- */
  const dot = (tone) => h("i", { class: "ops-dot " + tone, "aria-hidden": "true" });
  const pill = (text, tone) => h("span", { class: "ops-pill " + tone }, text);
  const card = (title, ic, ...body) => h("section", { class: "card ops-card" }, h("div", { class: "ops-card-head" }, ic ? h("span", { class: "tt-ico" }, icon(ic)) : null, h("h3", null, title)), ...body);
  const spark = (values, tone = "") => {
    const NS = "http://www.w3.org/2000/svg";
    const max = Math.max(1, ...values);
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 100 24"); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("class", "ops-spark " + tone); svg.setAttribute("aria-hidden", "true");
    const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${23 - (v / max) * 21}`).join(" ");
    const line = document.createElementNS(NS, "polyline"); line.setAttribute("points", pts); line.setAttribute("fill", "none");
    svg.append(line);
    return svg;
  };

  /* ---------- the switches ---------- */
  function tile({ title, ic, on, onText, offText, sub, body, tone }) {
    return h("div", { class: "ops-tile" + (on ? " live" : "") },
      h("div", { class: "ops-tile-top" }, h("span", { class: "tt-ico" }, icon(ic)), h("b", null, title), pill(on ? onText : offText, tone || (on ? "warn" : "good"))),
      sub ? h("p", { class: "small muted" }, sub) : null,
      body);
  }

  function maintenanceTile() {
    const m = d.controls.maintenance;
    const msg = h("input", { class: "input", maxlength: 240, placeholder: "Message learners will see", value: m.message || "We're making a quick improvement. Please check back shortly.", "aria-label": "Maintenance message" });
    const btn = h("button", { class: "btn small " + (m.on ? "soft" : "ghost"), type: "button" }, m.on ? "Switch off" : "Switch on…");
    btn.addEventListener("click", async () => {
      if (m.on) return setControls({ maintenance: { on: false } }, "Maintenance mode is off. Learners are back in.");
      if (await confirmDialog("Turn on maintenance mode?", "Learners see a \"back soon\" screen straight away and can't use the app. You and other administrators carry on as normal.", "Turn on")) setControls({ maintenance: { on: true, message: msg.value } }, "Maintenance mode is on");
    });
    return tile({ title: "Maintenance mode", ic: "lock", on: m.on, onText: "ON", offText: "Off", sub: m.on ? `Learners see: “${m.message}” (since ${ago(m.since)})` : "Show learners a “back soon” screen while you work.", tone: m.on ? "bad" : "good", body: h("div", { class: "ops-tile-act" }, m.on ? null : msg, btn) });
  }

  function aiTile() {
    const s = d.health.services.ai;
    const c = d.controls;
    const btn = h("button", { class: "btn small " + (c.aiPaused ? "soft" : "ghost"), type: "button", disabled: !c.aiAvailable }, c.aiPaused ? "Resume AI" : "Pause AI…");
    btn.addEventListener("click", async () => {
      if (c.aiPaused) return setControls({ aiPaused: false }, "AI is back on");
      if (await confirmDialog("Pause the AI?", "New lessons use the built-in engine, and Quick Solve, the tutor and Simrah's answers stop until you resume. Use this if costs spike or the provider has a problem.", "Pause AI")) setControls({ aiPaused: true }, "AI paused");
    });
    return tile({ title: "AI engine", ic: "sparkle", on: c.aiPaused, onText: "PAUSED", offText: s.on ? "Running" : "Not set up", tone: c.aiPaused ? "bad" : s.on ? "good" : "muted", sub: s.on || c.aiPaused ? `${s.provider || "—"} · ${s.model || "—"} · ${s.calls24} calls in 24 h` : "Add AI_PROVIDER, AI_MODEL and AI_API_KEY on the server.", body: h("div", { class: "ops-tile-act" }, btn) });
  }

  function signupTile() {
    const c = d.controls;
    const label = { open: "Open to everyone", invite: "By invitation only", closed: "Closed" }[c.signupMode];
    const can = c.signupsPaused || c.signupMode !== "closed";
    const btn = h("button", { class: "btn small " + (c.signupsPaused ? "soft" : "ghost"), type: "button", disabled: !can }, c.signupsPaused ? "Resume sign-ups" : "Pause sign-ups…");
    btn.addEventListener("click", async () => {
      if (c.signupsPaused) return setControls({ signupsPaused: false }, "Sign-ups are back to how they were");
      if (await confirmDialog("Pause sign-ups?", "Nobody new can create an account until you resume. People already signed up are not affected.", "Pause")) setControls({ signupsPaused: true }, "Sign-ups paused");
    });
    return tile({ title: "Sign-ups", ic: "user", on: c.signupsPaused, onText: "PAUSED", offText: c.signupMode === "closed" ? "Closed" : "Open", tone: c.signupsPaused || c.signupMode === "closed" ? "warn" : "good", sub: `${label}. Change who can join in App settings.`, body: h("div", { class: "ops-tile-act" }, btn) });
  }

  function broadcastTile() {
    const a = d.controls.announcement;
    const btn = h("button", { class: "btn small", type: "button" }, icon("send"), "Quick message");
    btn.addEventListener("click", writeMessage);
    const occ = h("a", { class: "btn small ghost", href: "/admin/occasions", "data-link": "" }, icon("calendar"), "Occasions & email");
    return tile({ title: "Message learners", ic: "bell", on: a.on, onText: "Banner showing", offText: "Ready", tone: a.on ? "info" : "good", sub: a.on ? `Banner: “${a.text}”` : "Send a notification to every learner, with an optional banner on the Dashboard.", body: h("div", { class: "ops-tile-act" }, btn, occ) });
  }

  async function writeMessage() {
    const a = d.controls.announcement;
    const count = Math.max(0, d.numbers.learners - d.numbers.paused);
    await sheet("Message to all learners", (done) => {
      const title = h("input", { class: "input", maxlength: 120, placeholder: "Title, e.g. New: dark mode", "aria-label": "Title" });
      const body = h("textarea", { class: "input", rows: 3, maxlength: 500, placeholder: "What do you want them to know?", "aria-label": "Message" });
      const link = h("input", { class: "input", maxlength: 120, placeholder: "Opens (optional), e.g. /plans", value: "/", "aria-label": "Where it opens" });
      const banner = h("input", { type: "checkbox" });
      const tone = h("select", { class: "input" }, [["info", "Notice"], ["celebrate", "Good news"], ["warning", "Heads-up"]].map(([v, l]) => h("option", { value: v }, l)));
      const send = h("button", { class: "btn", type: "button" }, icon("send"), `Send to ${num(count)} learner${count === 1 ? "" : "s"}`);
      send.addEventListener("click", async () => {
        if (!title.value.trim()) return toast("Write a title first.");
        send.disabled = true;
        try {
          const r = await api.post("/api/admin/broadcast", { title: title.value, body: body.value, url: link.value.trim().startsWith("/") ? link.value.trim() : "/" });
          if (banner.checked) await api.put("/api/admin/control", { announcement: { on: true, text: (body.value.trim() || title.value.trim()).slice(0, 280), tone: tone.value, link: link.value.trim() === "/" ? "" : link.value.trim() } });
          toast(`Sent to ${r.sent} learner${r.sent === 1 ? "" : "s"}`);
          done(true);
        } catch (e) { toast(e.message); send.disabled = false; }
      });
      const clear = a.on ? h("button", { class: "btn ghost small", type: "button" }, "Remove the banner now showing") : null;
      clear?.addEventListener("click", async () => { try { await api.put("/api/admin/control", { announcement: { ...a, on: false } }); toast("Banner removed"); done(true); } catch (e) { toast(e.message); } });
      return h("div", { class: "ops-compose" },
        h("label", { class: "field" }, h("span", null, "Title"), title),
        h("label", { class: "field" }, h("span", null, "Message"), body),
        h("label", { class: "field" }, h("span", null, "Opens"), link),
        h("label", { class: "switch-row" }, h("span", null, h("b", null, "Also show a banner on the Dashboard"), h("small", null, "Stays until you remove it.")), h("span", { class: "switch" }, banner, h("i"))),
        h("label", { class: "field" }, h("span", null, "Banner style"), tone),
        h("div", { class: "row wrap", style: { gap: "8px", justifyContent: "space-between", marginTop: "10px" } }, clear || h("span"), send));
    });
    await refresh();
  }

  function refreshTile() {
    // v2.45.3 immediate: open apps on screen update within seconds, the rest the moment they come back or next open
    const btn = h("button", { class: "btn small", type: "button" }, icon("refresh"), "Update everyone now");
    btn.addEventListener("click", async () => {
      if (await confirmDialog("Update every phone now?", "Every app that is open on a screen switches to the latest version within a few seconds (it shows \u201cUpdating Simrah\u201d, then reloads). Apps in the background update the moment they are opened again, and closed apps when they next start. Learners keep their place; an unfinished quiz answer may be lost.", "Update everyone now")) {
        // this phone is already up to date: hold its own update check off until the server answers with the new mark
        let before = null; try { before = localStorage.getItem("refresh-seen"); localStorage.setItem("refresh-seen", "9999"); } catch { /* fine */ }
        run(() => api.post("/api/admin/ops/refresh", {}).then((r) => { try { localStorage.setItem("refresh-seen", r.at); } catch { /* fine */ } return api.get("/api/admin/ops"); }, (e) => { try { before ? localStorage.setItem("refresh-seen", before) : localStorage.removeItem("refresh-seen"); } catch { /* fine */ } throw e; }), "Done. Open apps are updating now; the rest update as soon as they are opened.");
      }
    });
    const at = d.controls.refreshAt;
    return tile({ title: "Force update", ic: "refresh", on: false, offText: at ? `Last ${ago(at)}` : "Ready", tone: "muted", sub: "Put every phone on the newest version immediately. Installing an update does this by itself.", body: h("div", { class: "ops-tile-act" }, btn) });
  }

  function signoutTile() {
    const btn = h("button", { class: "btn small danger", type: "button" }, icon("logout"), "Sign everyone out");
    btn.addEventListener("click", async () => {
      if (await confirmDialog("Sign everyone out?", `${num(Math.max(0, d.controls.sessions - 1))} signed-in session${d.controls.sessions - 1 === 1 ? "" : "s"} end now. Everyone must sign in again. You stay signed in. Use this if you suspect an account has been taken over.`, "Sign everyone out")) {
        run(async () => { const r = await api.post("/api/admin/ops/signout-all", {}); toast(`${r.ended} session${r.ended === 1 ? "" : "s"} ended`); return api.get("/api/admin/ops"); });
      }
    });
    return tile({ title: "Sessions", ic: "key", on: false, offText: `${num(d.controls.sessions)} signed in`, tone: "muted", sub: "End every learner's sign-in at once (yours stays).", body: h("div", { class: "ops-tile-act" }, btn) });
  }

  /* ---------- the picture ---------- */
  function banner() {
    const bad = d.attention.filter((a) => a.level === "crit").length;
    const warn = d.attention.filter((a) => a.level === "warn").length;
    const tone = bad ? "bad" : warn ? "warn" : "good";
    const text = bad ? `${bad} thing${bad === 1 ? "" : "s"} need${bad === 1 ? "s" : ""} you now` : warn ? `${warn} thing${warn === 1 ? "" : "s"} worth a look` : "All systems normal";
    const sub = `${num(d.numbers.onlineNow)} online now · ${num(d.numbers.activeToday)} studied today · up ${span(d.health.uptimeSec)}`;
    return h("div", { class: "ops-banner " + tone, role: "status" }, dot(tone), h("div", null, h("b", null, text), h("small", null, sub)));
  }

  function kpis() {
    const n = d.numbers;
    const sp = d.ai;
    return h("div", { class: "ops-kpis" },
      stat("Online now", num(n.onlineNow), "active in the last 5 minutes", { tone: n.onlineNow ? "good" : "", ...seeWho("online") }),
      stat("Studied today", num(n.activeToday), `${num(n.active7)} this week`, seeWho("studiedToday")),
      stat("Learners", num(n.learners), `${num(n.admins)} admin${n.admins === 1 ? "" : "s"}${n.paused ? ` · ${n.paused} paused` : ""}`, seeWho("learners")),
      stat("New this week", num(n.signups7), delta(n.signups7, n.signupsPrev), seeWho("newWeek")),
      stat("Courses", num(n.courses), `+${num(n.courses7)} this week · ${num(n.lessons)} lessons`, seeWho("courses")),
      stat("Quick Solves", num(n.solves7), `this week · ${num(n.solves)} in all`, seeWho("quickSolve")),
      stat("Questions answered", num(n.answers7), `this week · ${num(n.tutor7)} asked to the tutor`),
      n.billing
        ? stat("Paid this month", naira(n.paidMonth), `${n.paymentsMonth} payment${n.paymentsMonth === 1 ? "" : "s"} · ${naira(n.paidLastMonth)} last month · ${n.subscribers} subscriber${n.subscribers === 1 ? "" : "s"}`, { tone: n.paidMonth ? "good" : "", ...seeWho("paid") })
        : stat("Charging", "Off", "Free pilot, no payments"),
      stat("AI this month", sp.priced || sp.ngn ? naira(sp.ngn) : "—", sp.budget ? `of ${naira(sp.budget)} cap` : "no cap set", { tone: sp.over ? "warn" : "" }));
  }

  function attention() {
    const list = d.attention;
    return card("Needs your attention", "flag",
      list.length ? h("ul", { class: "ops-attn" }, list.map((a) => {
        const inner = [dot(a.level === "crit" ? "bad" : a.level === "warn" ? "warn" : "info"), h("span", { class: "grow" }, h("b", null, a.title), h("small", null, a.detail)), a.href ? icon("next") : null];
        return h("li", null, a.href ? h("a", { href: a.href, "data-link": "", class: "ops-attn-row" }, inner) : h("div", { class: "ops-attn-row" }, inner));
      })) : h("p", { class: "ops-ok" }, icon("check"), "Nothing is waiting on you."));
  }

  function trends() {
    const t = d.trends;
    const charts = [
      columns("Learners studying", "Different learners per day, last 14 days", rows(t.active), { fmt: num, unit: "Learners", period: "Day" }),
      columns("New sign-ups", "Accounts created per day", rows(t.signups), { fmt: num, unit: "Sign-ups", period: "Day" }),
      columns("Quick Solves", "Per day", rows(t.solves), { fmt: num, unit: "Solves", period: "Day" }),
      columns("Courses started", "Per day", rows(t.courses), { fmt: num, unit: "Courses", period: "Day" }),
      columns("AI calls", "Per day, all kinds of work", rows(t.aiCalls), { fmt: num, unit: "Calls", period: "Day" }),
    ];
    if (d.numbers.billing || t.revenue.some((p) => p.value)) charts.push(columns("Payments received", "Naira per day", rows(t.revenue), { fmt: naira, unit: "Naira", period: "Day" }));
    return h("div", { class: "ops-charts" }, charts);
  }

  function healthCard() {
    const x = d.health;
    const r = x.requests;
    const line = (label, value, tone, note) => h("div", { class: "ops-line" }, dot(tone || "good"), h("span", { class: "ops-l" }, label), h("b", null, value), note ? h("small", null, note) : null);
    const memTone = x.memory.rss > 700 * 1048576 ? "warn" : "good";
    const diskTone = x.disk ? (x.disk.free < x.disk.total * 0.1 ? "bad" : x.disk.free < x.disk.total * 0.2 ? "warn" : "good") : "muted";
    const s = x.services;
    return card("System health", "chart",
      h("div", { class: "ops-health" },
        h("div", null,
          line("Server", `up ${span(x.uptimeSec)}`, "good", `v${x.version} · Node ${x.node.replace("v", "")}`),
          line("Memory", bytes(x.memory.rss), memTone, `${bytes(x.memory.heapUsed)} in use by the app`),
          line("Responsiveness", `${r.p50} ms`, r.p95 > 1500 ? "warn" : "good", `typical reply · ${r.p95} ms for the slowest 5% · lag ${x.eventLoopLagMs} ms`),
          x.threads ? line("Threads and processes", `${x.threads.accountTotal} of 125 slots`, x.threads.accountTotal > 100 ? "bad" : x.threads.accountTotal > 70 ? "warn" : "good", `${x.threads.processes} processes on this account · this app uses ${x.threads.mine} threads · ${x.threads.children} helper programs running`) : null,
          x.threads && x.threads.copies != null ? line("Copies of the app", x.threads.copies ? `${x.threads.copies} extra` : "1 running", x.threads.copies ? "warn" : "good", x.threads.copies ? `Old copies of Simrah are still running (process ${x.threads.copyPids.join(", ")}) and each one uses account slots. In cPanel → Terminal run: ${x.threads.stopCommand} — then open the site once to start a single fresh copy.` : "no old copies left running") : null,
          line("Server errors", num(r.errors), r.errors ? "warn" : "good", `of ${num(r.total)} requests since the last restart`),
          line("Database", bytes(x.db.bytes), "good", `${bytes(x.uploadsBytes)} of uploads`),
          line("Disk free", x.disk ? bytes(x.disk.free) : "unknown", diskTone, x.disk ? `of ${bytes(x.disk.total)}` : "")),
        h("div", null,
          line("AI engine", s.ai.paused ? "paused" : s.ai.on ? "on" : "not set up", s.ai.paused ? "warn" : s.ai.on ? (s.ai.calls24 >= 5 && s.ai.failed24 / s.ai.calls24 > 0.25 ? "bad" : "good") : "muted", s.ai.on ? `${s.ai.failed24} of ${s.ai.calls24} calls failed in 24 h${s.ai.lastOkAt ? " · last worked " + ago(s.ai.lastOkAt) : ""}` : ""),
          line("Paystack", s.paystack.ready ? `${s.paystack.mode} mode` : "not connected", s.paystack.ready ? "good" : s.paystack.billing ? "bad" : "muted", s.paystack.billing ? "charging is on" : "charging is off"),
          line("Email", s.email.on ? "set up" : "not set up", s.email.on ? "good" : "warn", s.email.on ? `sending as ${s.email.from}` : "reminders and alerts go by notification only"),
          emailExtra(s.email),
          connectLines(line),
          line("Course builds", `${x.jobs.running} running`, x.jobs.failed24 ? "warn" : "good", `${x.jobs.queued} waiting${x.jobs.failed24 ? ` · ${x.jobs.failed24} failed in 24 h` : x.jobs.oldestQueued ? ` · oldest ${ago(x.jobs.oldestQueued)}` : " · none failing"}`),
          h("div", { class: "ops-spark-row" }, h("span", null, "Requests per minute, last 30 min"), spark(r.perMinute.length > 1 ? r.perMinute : [0, 0]), r.errorsPerMinute.some(Boolean) ? [h("span", null, "Server errors"), spark(r.errorsPerMinute, "bad")] : null))),
      x.recentErrors.length ? h("details", { class: "ops-errs" }, h("summary", null, "Recent AI errors"), x.recentErrors.map((e) => h("p", { class: "tiny" }, `${e.created_at.slice(0, 16).replace("T", " ")} · ${e.purpose}: ${e.error}`))) : null);
  }

  function emailExtra(m) {
    if (m.on) {
      const btn = h("button", { class: "btn ghost small", type: "button" }, icon("mail"), "Send me a test email");
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try { const r = await api.post("/api/admin/ops/test-email", {}); toast(`Sent to ${r.sentTo}. Check the inbox (and spam).`); } catch (e) { toast(e.message); } finally { btn.disabled = false; }
      });
      return h("div", { class: "ops-email" }, btn, alertsBox());
    }
    return h("details", { class: "ops-email" }, h("summary", null, "How to set up email"),
      h("ol", { class: "small", style: { margin: "8px 0 0", paddingLeft: "20px" } },
        h("li", null, "In cPanel → Email Accounts, create a mailbox such as ", h("b", null, "simrah@haidar.com.ng"), "."),
        h("li", null, "In cPanel → Setup Node.js App → Environment variables, add ", h("b", null, "SMTP_HOST"), " (mail.haidar.com.ng), ", h("b", null, "SMTP_PORT"), " (465), ", h("b", null, "SMTP_USER"), " (the mailbox address), ", h("b", null, "SMTP_PASS"), " (its password, typed only there) and ", h("b", null, "MAIL_FROM"), " (Simrah <simrah@haidar.com.ng>)."),
        h("li", null, "Restart the app, then come back here and press “Send me a test email”.")),
      m.missing.length ? h("p", { class: "tiny muted", style: { margin: "8px 0 0" } }, "Still missing: " + m.missing.join(", ")) : null);
  }

  // v1.9: WhatsApp, parent reports and the answer bank (loaded separately so the page opens fast).
  function connectLines(line) {
    const box = h("div");
    api.get("/api/admin/connect").then((c) => {
      const w = c.whatsapp;
      const code = (t) => h("code", { class: "wa-env" }, t);
      box.replaceChildren(
        line("WhatsApp", w.on ? "on" : w.configured ? "switched off" : "not set up", w.on ? (w.signed ? "good" : "warn") : "muted", w.on ? `${num(w.connected)} learners connected${w.number ? ` · +${w.number}` : ""}${w.signed ? "" : " · add WHATSAPP_APP_SECRET"}` : "learners can't use Simrah on WhatsApp yet"),
        h("details", { class: "ops-email" }, h("summary", null, w.configured ? "WhatsApp settings" : "How to set up WhatsApp"),
          h("ol", { class: "small", style: { margin: "8px 0 0", paddingLeft: "20px", display: "grid", gap: "6px" } },
            h("li", null, "On developers.facebook.com, create an app (type Business) and add the WhatsApp product. Add your business phone number and verify it."),
            h("li", null, "In Setup Node.js App, add ", code("WHATSAPP_TOKEN"), " (a permanent token from a system user in Business Settings), ", code("WHATSAPP_PHONE_ID"), " (Phone number ID), ", code("WHATSAPP_NUMBER"), " (e.g. 2347037573658), ", code("WHATSAPP_VERIFY_TOKEN"), " (any secret word you choose) and ", code("WHATSAPP_APP_SECRET"), " (App settings → Basic). Restart."),
            h("li", null, "In the WhatsApp product → Configuration, set the callback URL to ", code(w.webhook), ", the verify token to the same word, and subscribe to ", h("b", null, "messages"), "."),
            h("li", null, "For the morning quiz and parent reports, create two Utility templates in WhatsApp Manager and add their names as ", code("WHATSAPP_QUIZ_TEMPLATE"), " (body like: Good morning {{1}}! Your 3 quick questions from Simrah are ready. Reply QUIZ to start.) and ", code("WHATSAPP_REPORT_TEMPLATE"), " (body: {{1}})."),
            h("li", null, "Restart once more. Then a learner opens Me → Simrah on WhatsApp → Connect.")),
          h("p", { class: "tiny muted", style: { margin: "8px 0 0" } }, `Callback URL ${w.webhook} · verify token ${w.verifyTokenSet ? "set" : "not set"} · signature check ${w.signed ? "on" : "off"} · quiz template ${w.quizTemplate || "none"} · report template ${w.reportTemplate || "none"}`)),
        line("Parent reports", `${num(c.parents)} parents`, c.parentChannels.email || c.parentChannels.whatsapp ? "good" : "warn", `sent Sundays by ${[c.parentChannels.whatsapp && "WhatsApp", c.parentChannels.email && "email"].filter(Boolean).join(" and ") || "nothing yet: set up email or WhatsApp"}`),
        line("Answers reused", num(c.answers.reused), "good", `${num(c.answers.kept)} answers kept · each reuse is an AI call saved`));
    }).catch(() => {});
    return box;
  }

  // Which emails Simrah sends the administrators. Loaded when opened, saved on every tick.
  function alertsBox() {
    const box = h("details", { class: "ops-email", style: { marginTop: "10px" } }, h("summary", null, "Alerts to administrators (email and the bell in the app)"));
    let loaded = false;
    box.addEventListener("toggle", async () => {
      if (!box.open || loaded) return;
      loaded = true;
      try {
        const r = await api.get("/api/admin/ops/alerts");
        const list = h("div", { style: { display: "grid", gap: "8px", marginTop: "10px" } });
        for (const [k, label] of Object.entries(r.kinds)) {
          const input = h("input", { type: "checkbox", id: "alert-" + k });
          input.checked = !!r.on[k];
          input.addEventListener("change", async () => {
            const on = Object.fromEntries([...list.querySelectorAll("input")].map((i) => [i.id.slice(6), i.checked]));
            try { await api.put("/api/admin/ops/alerts", on); toast(input.checked ? "You'll be emailed about this." : "No more emails about this."); } catch (e) { toast(e.message); input.checked = !input.checked; }
          });
          list.append(h("label", { for: "alert-" + k, style: { display: "flex", gap: "10px", alignItems: "center", minHeight: "36px" } }, input, h("span", { class: "small" }, label)));
        }
        box.append(h("p", { class: "tiny muted", style: { margin: "8px 0 0" } }, "Every administrator gets these. The same problem is emailed at most once every few hours."), list);
      } catch (e) { box.append(h("p", { class: "small" }, e.message)); }
    });
    return box;
  }

  function feedCard() {
    return card("What's happening", "history",
      d.feed.length ? h("ul", { class: "ops-feed" }, d.feed.slice(0, 18).map((f) =>
        h("li", { class: f.kind }, h("span", { class: "ops-fi" }, icon(FEED_ICON[f.kind] || "bell")), h("span", { class: "grow" }, f.text, f.who ? h("small", null, f.who) : null), h("time", { datetime: f.at }, ago(f.at))))) : h("p", { class: "small muted" }, "Nothing yet."));
  }

  function auditCard() {
    return card("Administrator log", "shield",
      d.audit.length ? h("ul", { class: "ops-feed" }, d.audit.slice(0, 18).map((a) =>
        h("li", null, h("span", { class: "ops-fi" }, icon("pencil")), h("span", { class: "grow" }, ACTIONS[a.action] || a.action, a.detail ? h("small", null, a.detail) : null, a.admin ? h("small", null, "by " + a.admin) : null), h("time", { datetime: a.created_at }, ago(a.created_at))))) : h("p", { class: "small muted" }, "No changes recorded yet."));
  }

  function links() {
    const l = (href, ic, text) => h("a", { class: "btn ghost small", href, "data-link": "" }, icon(ic), text);
    return h("div", { class: "ops-links" }, l("/admin", "shield", "Learners & invitations"), l("/admin/settings", "sliders", "App settings"), l("/admin/allowances", "target", "Allowances"), l("/admin/library", "library", "The Library"), l("/admin/uploads", "file", "Uploads"), l("/admin/companion", "chat", "Simrah's knowledge"));
  }

  function paint() {
    const at = new Date(d.at);
    const toggle = h("button", { class: "btn ghost small", type: "button", "aria-pressed": String(live) }, live ? "Pause live updates" : "Resume live updates");
    toggle.addEventListener("click", () => { live = !live; paint(); if (live) refresh(); });
    const now = h("button", { class: "icon-btn", type: "button", "aria-label": "Refresh now", onclick: () => refresh(true) }, icon("refresh"));
    const y = window.scrollY;
    root.replaceChildren(
      h("div", { class: "ops-head" },
        h("div", null, h("h2", { class: "page-title" }, "Command centre"), h("p", { class: "small muted ops-live" }, h("i", { class: "ops-pulse" + (live ? " on" : "") }), live ? "Live" : "Paused", " · updated ", at.toLocaleTimeString("en-GB"))),
        h("div", { class: "row", style: { gap: "8px" } }, now, toggle)),
      banner(),
      d.problems?.length ? h("details", { class: "notice small", style: { margin: "8px 0" } }, h("summary", null, `${d.problems.length} figure${d.problems.length === 1 ? "" : "s"} couldn't be read, so they show as empty`), d.problems.map((p) => h("p", { class: "tiny", style: { margin: "4px 0" } }, p))) : null,
      h("h3", { class: "section-title" }, "Controls"),
      h("div", { class: "ops-tiles" }, maintenanceTile(), aiTile(), signupTile(), broadcastTile(), refreshTile(), signoutTile()),
      h("h3", { class: "section-title" }, "Right now"),
      kpis(),
      h("div", { class: "ops-two" }, attention(), healthCard()),
      h("h3", { class: "section-title" }, "Last 14 days"),
      trends(),
      h("div", { class: "ops-two" }, feedCard(), auditCard()),
      links());
    window.scrollTo(0, y);
  }

  async function refresh(force = false) {
    if (loading) return;
    loading = true;
    try { d = await api.get("/api/admin/ops", { noOffline: true }); paint(); if (force) toast("Updated"); } catch (e) { if (force) toast(e.message); } finally { loading = false; }
  }

  // Keeps itself fresh while it is on screen and not being used (typing a message, a dialog open, tab hidden).
  const timer = setInterval(() => {
    if (!root.isConnected) return clearInterval(timer);
    const busy = document.hidden || !live || document.querySelector(".modal-back") || (root.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName));
    if (!busy) refresh();
  }, 15_000);

  onCleanup?.(() => clearInterval(timer));
  paint();
}
