import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { config } from "./config.js";
import { db, now } from "./db.js";
import { getSetting, putSetting } from "./settings.js";

/*
 * v1.34 Webhooks (Administration → Integrations): when something happens in the app, it is posted to an address the
 * administrator gives, so other tools can act on it (Zapier, Make, n8n, Google Apps Script, a CRM, a Slack, Discord or
 * Google Chat channel).
 *
 *   POST <url>   { id, event, at, app, data }   JSON, with headers
 *     X-Simrah-Event       the event's name
 *     X-Simrah-Delivery    the delivery's id (the same on a retry)
 *     X-Simrah-Signature   sha256=<hex HMAC-SHA256 of the body with the webhook's secret>
 *   Chat addresses (Slack, Discord, Google Chat) get a readable line instead.
 *
 * A delivery that fails is tried again after 1, 5 and 30 minutes. Every delivery is kept for 30 days to look at.
 */
export const EVENTS = {
  "learner.signup": "A new learner signed up",
  "learner.payment": "A learner paid for a plan",
  "course.ready": "A course finished building",
  "support.request": "Someone sent a support request",
  "deen.enrolled": "A learner enrolled in Deen Academy",
  "module.response": "A learner sent a form or finished a quiz in a module you built",
  "test.ping": "A test you sent from Integrations",
};
const RETRY_MINUTES = [1, 5, 30];
const MAX_HOOKS = 20;
const ID = /^wh_[a-f0-9]{10}$/;

const chatKind = (url) => (/hooks\.slack\.com\//.test(url) ? "slack" : /discord(app)?\.com\/api\/webhooks\//.test(url) ? "discord" : /chat\.googleapis\.com\//.test(url) ? "gchat" : "");
const cleanUrl = (u) => {
  const s = String(u || "").trim();
  let url;
  try { url = new URL(s); } catch { throw new Error("Enter the full address, starting with https://"); }
  if (!/^https?:$/.test(url.protocol)) throw new Error("The address must start with https://");
  if (url.username || url.password) throw new Error("Put any password in the secret, not in the address.");
  return url.toString().slice(0, 500);
};

export const getHooks = () => (getSetting("webhooks", []) || []).filter((x) => x && ID.test(x.id));
/** The list as the administrator sees it: the secret's first characters only. */
export const publicHooks = () => getHooks().map((x) => ({ ...x, secret: x.secret ? `${x.secret.slice(0, 6)}…` : "", chat: chatKind(x.url) }));

export function saveHook(input = {}, id = null) {
  const list = getHooks();
  const i = id ? list.findIndex((x) => x.id === id) : -1;
  if (id && i < 0) throw Object.assign(new Error("That webhook isn't there any more."), { status: 404 });
  if (!id && list.length >= MAX_HOOKS) throw new Error(`${MAX_HOOKS} webhooks at most.`);
  const before = i >= 0 ? list[i] : {};
  const events = (Array.isArray(input.events) ? input.events : before.events || []).filter((e) => Object.hasOwn(EVENTS, e) || e === "*");
  if (!events.length) throw new Error("Choose at least one event.");
  const h = {
    id: before.id || "wh_" + randomBytes(5).toString("hex"),
    name: String(input.name ?? before.name ?? "").trim().slice(0, 60) || "Webhook",
    url: input.url !== undefined ? cleanUrl(input.url) : before.url,
    events,
    on: input.on !== undefined ? !!input.on : before.on !== false,
    secret: input.newSecret || !before.secret ? "whsec_" + randomBytes(18).toString("hex") : before.secret,
    created: before.created || now(),
  };
  if (!h.url) throw new Error("Enter the address to send to.");
  if (i >= 0) list[i] = h; else list.push(h);
  putSetting("webhooks", list);
  return h;
}
export function removeHook(id) {
  const list = getHooks();
  const next = list.filter((x) => x.id !== id);
  if (next.length === list.length) return false;
  putSetting("webhooks", next);
  return true;
}

export const sign = (secret, body) => "sha256=" + createHmac("sha256", secret).update(body).digest("hex");

function chatBody(kind, payload) {
  const d = payload.data || {};
  const line = `${config.appName}: ${EVENTS[payload.event] || payload.event}${d.name ? ` · ${d.name}` : ""}${d.email ? ` (${d.email})` : ""}${d.title ? ` · ${d.title}` : ""}${d.amount ? ` · ₦${Number(d.amount).toLocaleString("en-NG")}` : ""}${d.message ? `\n${String(d.message).slice(0, 300)}` : ""}`;
  return kind === "discord" ? { content: line } : { text: line };
}

async function attempt(row) {
  const hook = getHooks().find((x) => x.id === row.hook_id);
  if (!hook) { db.run("UPDATE webhook_deliveries SET status='failed', error='The webhook was removed', next_at=NULL, updated_at=? WHERE id=?", now(), row.id); return; }
  const payload = JSON.parse(row.payload);
  const kind = chatKind(hook.url);
  const body = JSON.stringify(kind ? chatBody(kind, payload) : payload);
  const started = Date.now();
  let code = 0, error = null;
  try {
    const res = await fetch(hook.url, {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(10_000),
      headers: { "content-type": "application/json", "user-agent": `${config.appName.replace(/[^\w .-]/g, "")}-Webhooks/1`, "x-simrah-event": payload.event, "x-simrah-delivery": row.id, "x-simrah-signature": sign(hook.secret, body) },
      body,
    });
    code = res.status;
    await res.arrayBuffer().catch(() => {});
    if (code < 200 || code >= 300) error = `The address answered ${code}`;
  } catch (e) {
    error = e?.name === "TimeoutError" ? "No answer within 10 seconds" : String(e?.cause?.code || e?.message || e).slice(0, 200);
  }
  const tries = row.tries + 1;
  const retryIn = error ? RETRY_MINUTES[tries - 1] : null;
  db.run("UPDATE webhook_deliveries SET status=?, code=?, ms=?, error=?, tries=?, next_at=?, updated_at=? WHERE id=?",
    error ? (retryIn ? "retrying" : "failed") : "ok", code || null, Date.now() - started, error, tries, retryIn ? new Date(Date.now() + retryIn * 60_000).toISOString() : null, now(), row.id);
}

/** Tells every webhook that listens for this event. Never throws and never waits: the caller carries on at once. */
export function emitEvent(event, data = {}) {
  let hooks;
  try { hooks = getHooks().filter((x) => x.on !== false && (x.events.includes(event) || x.events.includes("*"))); } catch { return []; }
  const ids = [];
  for (const hook of hooks) {
    const id = "whd_" + randomUUID();
    const payload = { id, event, at: now(), app: config.appName, data };
    db.run("INSERT INTO webhook_deliveries (id, hook_id, event, url, payload, status, tries, created_at, updated_at) VALUES (?,?,?,?,?,'pending',0,?,?)", id, hook.id, event, hook.url, JSON.stringify(payload), now(), now());
    ids.push(id);
    const row = db.get("SELECT * FROM webhook_deliveries WHERE id=?", id);
    attempt(row).catch((e) => console.error("[webhook]", e.message));
  }
  return ids;
}
/** Sends one delivery again now (from the list in Integrations). */
export async function redeliver(id) {
  const row = db.get("SELECT * FROM webhook_deliveries WHERE id=?", id);
  if (!row) throw Object.assign(new Error("That delivery isn't in the list."), { status: 404 });
  await attempt({ ...row, tries: 0 });
  return db.get("SELECT id, status, code, ms, error FROM webhook_deliveries WHERE id=?", id);
}
export async function retryDue() {
  const due = db.all("SELECT * FROM webhook_deliveries WHERE status='retrying' AND next_at<=? LIMIT 20", now());
  for (const row of due) await attempt(row).catch(() => {});
  db.run("DELETE FROM webhook_deliveries WHERE created_at<?", new Date(Date.now() - 30 * 86_400_000).toISOString());
  return { retried: due.length };
}
export const deliveries = ({ hook = "", limit = 60 } = {}) =>
  db.all(`SELECT id, hook_id, event, status, code, ms, error, tries, created_at, updated_at, payload FROM webhook_deliveries ${hook ? "WHERE hook_id=?" : ""} ORDER BY created_at DESC LIMIT ?`, ...(hook ? [hook] : []), Math.min(200, limit))
    .map((d) => ({ ...d, payload: d.payload.length > 1500 ? d.payload.slice(0, 1500) + "…" : d.payload }));
