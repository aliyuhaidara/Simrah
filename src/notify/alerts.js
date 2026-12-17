import { config } from "../config.js";
import { db, now } from "../db.js";
import { getSetting, putSetting } from "../settings.js";

/*
 * Emails (and, since v2.81, in-app notifications in the bell) to the administrators when something needs them: a new learner, a payment, a failed course build, the AI
 * stopping, a server error, or anything the command centre flags as serious. Each kind can be switched off in
 * Administration → Command centre. Repeats of the same alert are held back (`every`), so a problem that lasts all day
 * sends one email, not hundreds. Nothing here ever throws: an alert that can't be sent is simply dropped.
 */
export const ALERT_KINDS = {
  signup: "New learners",
  login: "Sign-ins and email verifications (at most one a day per person)",
  profile: "Profile updates",
  payment: "Payments and failed renewals",
  subscription: "Subscriptions: purchases, upgrades, renewals and cancellations",
  workspace: "New Research projects and Business workspaces",
  studio: "Studio generations (code, image, video)",
  practical: "Practical Hub completions",
  deen: "Deen shares and reports",
  feedback: "Feedback and support messages",
  build: "Course builds that fail",
  ai: "The AI stopping (out of credit, wrong key or model)",
  error: "Server and API errors",
  security: "Security alerts (repeated failed sign-ins, locked accounts)",
  community: "Study Circle reports and institutions to approve",
  attention: "Anything else the command centre flags as serious",
};
const TAGS = { signup: "New user", login: "Sign-in", profile: "Profile", payment: "Payment", subscription: "Subscription", workspace: "Workspace", studio: "Studio", practical: "Practical Hub", deen: "Deen", feedback: "Feedback", build: "Course build", ai: "AI engine", error: "System error", security: "Security", community: "Community", attention: "Attention" };

export function alertSettings() {
  const saved = getSetting("adminAlerts", {}) || {};
  return Object.fromEntries(Object.keys(ALERT_KINDS).map((k) => [k, saved[k] !== false]));
}
export function saveAlertSettings(input) {
  const out = Object.fromEntries(Object.keys(ALERT_KINDS).map((k) => [k, input?.[k] !== false]));
  putSetting("adminAlerts", out);
  return out;
}

const HOUR = 3_600_000;
function due(key, every) {
  if (!key || !every) return true;
  const sent = getSetting("alertSent", {}) || {};
  if (sent[key] && Date.now() - Date.parse(sent[key]) < every) return false;
  const keep = Object.fromEntries(Object.entries(sent).filter(([, at]) => Date.now() - Date.parse(at) < 7 * 24 * HOUR));
  keep[key] = now();
  putSetting("alertSent", keep);
  return true;
}

/**
 * Emails every administrator. `href` is a path in the app; `every` (ms) holds back repeats of the same `key`.
 * v2.22 subjects carry "[Simrah Admin]" and the kind, `facts` adds a table of details, and the send itself always
 * runs after the request has been answered (see notifyAdmin), so a person's action is never slowed by email.
 */
export async function alertAdmins(kind, { title, lines = [], href = "/admin", key = "", every = 0, facts = null, tone = "" }) {
  try {
    if (alertSettings()[kind] === false) return false;
    const everyone = db.all("SELECT id, email FROM users WHERE role='admin' AND COALESCE(suspended,0)=0");
    if (!everyone.length || !due(key, every)) return false;
    // v2.81 every alert also lands in each administrator's bell in the app; incidents (errors, security, the AI
    // stopping, failed builds, serious command-centre items) also pop up on their phones. This works with no email set up.
    try {
      const { notifyUser } = await import("../inbox.js");
      const urgent = ["error", "security", "ai", "build", "attention"].includes(kind);
      const body = [...lines, ...(facts || []).filter((r) => r && r[1] !== undefined && r[1] !== null && r[1] !== "").map(([k, v]) => `${k}: ${v}`)].join(" · ").slice(0, 600);
      for (const a of everyone) await notifyUser(a.id, { kind: `admin-${kind}`, title: `${urgent ? "⚠️ " : ""}${TAGS[kind] || "Admin alert"}: ${title}`.slice(0, 140), body, url: href || "/admin" }, { push: urgent }).catch(() => {});
    } catch (e) { console.warn("[alert] in-app", kind, e.message); }
    const { mailEnabled, sendMail } = await import("./mailer.js");
    const admins = everyone.filter((a) => a.email);
    if (!mailEnabled() || !admins.length) return true;
    const { letter } = await import("./letter.js");
    const link = config.origin ? config.origin + href : "";
    const note = "You get this because you are an administrator. Choose which alerts you get in Administration → Command centre → Email alerts.";
    const tag = TAGS[kind] || "Admin alert";
    const factText = (facts || []).filter((r) => r && r[1] !== undefined && r[1] !== null && r[1] !== "").map(([k, v]) => `${k}: ${v}`).join("\n");
    for (const a of admins)
      await sendMail({
        to: a.email,
        subject: `[Simrah Admin] ${tag}: ${title}`.slice(0, 180),
        text: `${title}\n\n${lines.join("\n\n")}${factText ? `\n\n${factText}` : ""}${link ? `\n\n${link}` : ""}\n\n${note}`,
        html: letter({ title, lines, facts, tag: `Admin · ${tag}`, link, label: "Open Administration", note, tone: tone || (["error", "security", "ai", "build"].includes(kind) ? "alert" : ["payment", "subscription"].includes(kind) ? "success" : "navy"), preheader: lines[0] || title }),
      }).catch((e) => console.warn("[alert]", kind, e.message));
    return true;
  } catch (e) {
    console.warn("[alert]", kind, e.message);
    return false;
  }
}

/**
 * v2.22 fire-and-forget: queues the alert for the next turn of the event loop and returns at once. Use this from
 * request handlers. `facts` is [[label, value], ...]. Never throws.
 */
export function notifyAdmin(kind, payload) {
  try { setImmediate(() => { alertAdmins(kind, payload).catch(() => {}); }); } catch { /* never block the caller */ }
}
/** A short, safe description of a user for admin emails. */
export function whoFacts(user) {
  if (!user) return [];
  let p = {};
  try { p = typeof user.profile === "string" ? JSON.parse(user.profile || "{}") : user.profile || {}; } catch { /* unreadable */ }
  return [["Name", user.name || ""], ["Email", user.email || ""], ["Account type", p.role || user.role || ""], ["Plan", user.plan || "free"]];
}
/** Every 15 minutes: emails the command centre's serious items (crit and warn), each at most twice a day. */
let timer = null;
export function startAlertTimer(attentionList) {
  if (timer) return;
  const tick = async () => {
    try {
      for (const item of attentionList()) {
        if (item.level === "info" || /^(Maintenance mode is on|AI is paused)$/.test(item.title)) continue;
        await alertAdmins("attention", { title: item.title, lines: [item.detail].filter(Boolean), href: item.href || "/admin/control", key: "att:" + item.title.replace(/[\d,.₦]+/g, "#"), every: 12 * HOUR });
      }
    } catch (e) { console.warn("[alert] check", e.message); }
  };
  timer = setInterval(tick, 15 * 60_000);
  timer.unref?.();
  setTimeout(tick, 2 * 60_000).unref?.();
}
