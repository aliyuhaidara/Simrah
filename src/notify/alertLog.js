// v3.4 Every alert to the administrators is kept whole, so it can be opened in the app and not only read in the email: what
// happened, the details, how an incident went on, what to do about it, and who dealt with it.
//   GET  /api/admin/alerts?show=now|all|done&kind=&q=&before=   the list      GET /api/admin/alerts/:id   one of them
//   POST /api/admin/alerts/:id   { done }                        POST /api/admin/alerts/done-all
// An alert that came before this release has only the short text of its bell notice; it opens too, from that text (id "n_…").
import { randomUUID } from "node:crypto";
import { db, now, parse } from "../db.js";
import { HttpError, readJson } from "../http.js";

const KEEP_DAYS = 180, KEEP = 4000;
export const TAGS = { signup: "New user", login: "Sign-in", profile: "Profile", payment: "Payment", subscription: "Subscription", workspace: "Workspace", studio: "Studio", practical: "Practical Hub", deen: "Deen", feedback: "Feedback", build: "Course build", ai: "AI engine", error: "System error", security: "Security", community: "Community", attention: "Incident", resolved: "Resolved", update: "Update", daily: "Daily summary" };
const URGENT = new Set(["error", "security", "ai", "build", "attention"]);
export const isUrgent = (kind) => URGENT.has(kind);

let made = false;
function table() {
  if (made) return; made = true;
  db.exec(`CREATE TABLE IF NOT EXISTS admin_alerts (id TEXT PRIMARY KEY, at TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, lines TEXT NOT NULL, facts TEXT NOT NULL, href TEXT NOT NULL DEFAULT '', tone TEXT NOT NULL DEFAULT '', incident INTEGER, done_at TEXT, done_by TEXT);
    CREATE INDEX IF NOT EXISTS admin_alerts_at ON admin_alerts(at); CREATE INDEX IF NOT EXISTS admin_alerts_incident ON admin_alerts(incident);`);
}
const facts2 = (facts) => (facts || []).filter((r) => r && r[1] !== undefined && r[1] !== null && r[1] !== "").map(([k, v]) => [String(k).slice(0, 80), String(v).slice(0, 4000)]);

let since = 0;
export function saveAlert({ kind, title, lines = [], facts = null, href = "", tone = "", incident = null }) {
  table();
  const id = "al_" + randomUUID();
  db.run("INSERT INTO admin_alerts (id, at, kind, title, lines, facts, href, tone, incident) VALUES (?,?,?,?,?,?,?,?,?)", id, now(), kind, String(title).slice(0, 300), JSON.stringify((lines || []).slice(0, 60).map((l) => (typeof l === "string" ? l.slice(0, 6000) : l))), JSON.stringify(facts2(facts)), href || "", tone || "", incident);
  if (++since >= 50) { since = 0; db.run("DELETE FROM admin_alerts WHERE at<? OR id NOT IN (SELECT id FROM admin_alerts ORDER BY at DESC LIMIT ?)", new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString(), KEEP); }
  return id;
}

/** The blocks of an alert as one line of text, for the bell and the phone. */
export const shortText = (lines, facts) => [...(lines || []).flatMap((l) => (typeof l === "string" ? [l] : l?.heading ? [l.heading + ":"] : Array.isArray(l?.list) ? [l.list.join("; ")] : l?.quote ? [l.quote] : [])), ...facts2(facts).map(([k, v]) => `${k}: ${v}`)].join(" · ");

/* ---------- what to do about it: the first rule that fits ---------- */
const HELP = [
  [/email isn.t going out|mail server/i, ["Open Keys & services and send yourself a test email. The mail server's own answer is in the details above.", "Check that the mailbox password has not changed and that the mailbox is not full.", "Emails that could not go are kept for a day and tried again by themselves."], "/admin/services"],
  [/out of credit|402/i, ["Add credit with the AI provider, or choose another provider in Keys & services.", "Until then Simrah answers with her built-in knowledge, and written lessons keep working."], "/admin/services"],
  [/stopped by accident/i, ["Look at the error in the details. If it names a file you changed, undo that change under Code & files.", "If it happens again the same day, go back to the version before under Developer, Updates."], "/admin/dev"],
  [/isn.t available|stopped answering|AI model/i, ["Open Keys & services and test the AI key.", "If the provider has retired the model, choose another in the list there."], "/admin/services"],
  [/failed sign-ins|locked|sign-ins/i, ["If it is one person who forgot the password, give them a temporary one from their page under People.", "If many accounts are tried from one place, keep those accounts locked and ask the people to change their passwords."], "/admin/learners"],
  [/course build|build failed/i, ["Open the course and choose Build again. Most failed builds finish the second time.", "If the file is a scan, ask the person for a clearer copy."], "/admin/builds"],
  [/disk|space|storage/i, ["Open Developer, Storage, and choose Tidy up. Nothing a person made is removed.", "If it is still nearly full, ask your hosting company for more space."], "/admin/storage"],
  [/backup/i, ["Open Developer and make a backup now, then download a copy to your own computer."], "/admin/dev"],
  [/server error|API error|errors? in the last/i, ["If it happened once, you can leave it: the person was asked to try again.", "If the same address keeps failing, copy the details and send them to whoever looks after the app."], "/admin/live"],
  [/renewal failed|charge/i, ["The person has been asked to update their card. You can also write to them from their page."], "/admin/learners"],
  [/to refund|refund/i, ["Check the payment in your Paystack dashboard, then refund it or give the person what they paid for."], "/admin/wallet"],
  [/reported/i, ["Read what was reported, then keep it, hide it, or pause the person who wrote it."], "/admin/community"],
  [/waiting|request/i, ["Someone is waiting for your answer. Open the page below to approve or refuse."], ""],
];
const helpFor = (r) => { const t = `${r.title} ${shortText(parse(r.lines, []), parse(r.facts, []))}`, m = HELP.find(([re]) => re.test(r.title)) || (isUrgent(r.kind) ? HELP.find(([re]) => re.test(t)) : null); return m ? { steps: m[1], href: m[2] } : null; };

const incidentOf = (id) => { if (!id) return null; try { const r = db.get("SELECT * FROM incidents WHERE id=?", id); return r && { title: r.title, detail: r.detail || "", opened: r.opened_at, seen: r.seen_at, closed: r.closed_at || null }; } catch { return null; } };
const nameOf = (id) => (id ? db.get("SELECT name FROM users WHERE id=?", id)?.name || "An administrator" : "");
const row = (r) => ({ id: r.id, at: r.at, kind: r.kind, tag: TAGS[r.kind] || "Alert", title: r.title, urgent: isUrgent(r.kind), text: shortText(parse(r.lines, []), parse(r.facts, [])).slice(0, 180), done: r.done_at || null, going: r.incident && r.kind === "attention" ? !incidentOf(r.incident)?.closed : null });

export function alertList({ show = "now", kind = "", q = "", before = "" } = {}) {
  table();
  const where = ["1=1"], a = [];
  if (show === "now") where.push(`done_at IS NULL AND kind IN (${[...URGENT].map(() => "?").join(",")}) AND (incident IS NULL OR EXISTS (SELECT 1 FROM incidents i WHERE i.id=incident AND i.closed_at IS NULL)) AND at>=?`), a.push(...URGENT, new Date(Date.now() - 14 * 86_400_000).toISOString());
  if (show === "done") where.push("(done_at IS NOT NULL OR kind='resolved')");
  if (TAGS[kind]) { where.push("kind=?"); a.push(kind); }
  const like = String(q).trim().slice(0, 80).replace(/[%_]/g, "");
  if (like) { where.push("(title LIKE ? OR lines LIKE ? OR facts LIKE ?)"); a.push(...Array(3).fill(`%${like}%`)); }
  if (/^\d{4}-/.test(before)) { where.push("at<?"); a.push(before); }
  const rows = db.all(`SELECT * FROM admin_alerts WHERE ${where.join(" AND ")} ORDER BY at DESC LIMIT 41`, ...a);
  // an incident that keeps being repeated shows once, with its newest alert
  const seen = new Set(), list = rows.slice(0, 40).filter((r) => show !== "now" || !r.incident || (!seen.has(r.incident) && seen.add(r.incident)));
  return { alerts: list.map(row), more: rows.length > 40 ? rows[39].at : null, kinds: db.all("SELECT kind, COUNT(*) n FROM admin_alerts GROUP BY kind ORDER BY n DESC").map((r) => ({ kind: r.kind, label: TAGS[r.kind] || r.kind, n: r.n })) };
}
export function alertOne(id, user) {
  table();
  if (String(id).startsWith("n_")) { // the bell notice of an alert from before 3.4
    const n = db.get("SELECT * FROM notifications WHERE id=? AND user_id=? AND kind LIKE 'admin-%'", id, user.id); if (!n) throw new HttpError(404, "That alert isn't kept any more.");
    const kind = n.kind.slice(6), parts = String(n.body || "").split(" · ").filter(Boolean), title = n.title.replace(/^⚠️ /, "").replace(/^[^:]{3,20}: /, "");
    const facts = parts.map((p) => /^([A-Z][^:]{1,38}): (.+)$/.exec(p)).filter(Boolean).map((m) => [m[1], m[2]]), lines = parts.filter((p) => !/^[A-Z][^:]{1,38}: .+$/.test(p));
    const r = { id: n.id, kind, title, lines: JSON.stringify(lines), facts: JSON.stringify(facts) };
    return { id: n.id, at: n.created_at, kind, tag: TAGS[kind] || "Alert", title, urgent: isUrgent(kind), lines, facts, href: n.url, help: helpFor(r), old: true, incident: null, others: [] };
  }
  const r = db.get("SELECT * FROM admin_alerts WHERE id=?", String(id)); if (!r) throw new HttpError(404, "That alert isn't kept any more.");
  return { id: r.id, at: r.at, kind: r.kind, tag: TAGS[r.kind] || "Alert", title: r.title, urgent: isUrgent(r.kind), tone: r.tone, lines: parse(r.lines, []), facts: parse(r.facts, []), href: r.href, help: r.kind === "resolved" ? null : helpFor(r), done: r.done_at ? { at: r.done_at, by: nameOf(r.done_by) } : null,
    incident: incidentOf(r.incident), others: r.incident ? db.all("SELECT * FROM admin_alerts WHERE incident=? AND id<>? ORDER BY at DESC LIMIT 20", r.incident, r.id).map(row) : [] };
}
export function registerAlertLog(router, { requireAdmin, adminLog }) {
  table();
  router.get("/api/admin/alerts", (ctx) => { requireAdmin(ctx); return alertList(Object.fromEntries(ctx.url.searchParams)); });
  router.get("/api/admin/alerts/:id", (ctx) => alertOne(ctx.params.id, requireAdmin(ctx)));
  router.post("/api/admin/alerts/done-all", (ctx) => { const a = requireAdmin(ctx), n = db.run("UPDATE admin_alerts SET done_at=?, done_by=? WHERE done_at IS NULL", now(), a.id).changes; adminLog?.(a, "alerts-done", null, `${n}`); return { done: Number(n) }; });
  router.post("/api/admin/alerts/:id", async (ctx) => {
    const a = requireAdmin(ctx), b = await readJson(ctx.req), r = db.get("SELECT id, incident, title FROM admin_alerts WHERE id=?", ctx.params.id); if (!r) throw new HttpError(404, "That alert isn't kept any more.");
    const at = b.done ? now() : null; // an incident is dealt with as one, whichever of its alerts was opened
    db.run(`UPDATE admin_alerts SET done_at=?, done_by=? WHERE ${r.incident ? "incident" : "id"}=?`, at, at ? a.id : null, r.incident || r.id);
    adminLog?.(a, "alert-done", r.id, b.done ? r.title : "opened again"); return alertOne(r.id, a);
  });
}
