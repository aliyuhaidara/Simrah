// v2.22 events the app reports from the phone so administrators hear about them (Administration → Command centre →
// Email alerts): Studio generations, Practical Hub completions, and Deen shares and reports. Each person can send at
// most 60 events an hour; repeated identical events are folded together, and nothing here slows the person down
// (the email goes out in the background, see notify/alerts.js notifyAdmin).
//   POST /api/events  { kind, detail }
import { HttpError, readJson } from "../http.js";
import { notifyAdmin, whoFacts } from "../notify/alerts.js";

const KINDS = {
  "studio.generate": { alert: "studio", title: (d) => `Studio ${d.tool || "generation"}: ${d.label || ""}`.trim(), every: 30 * 60_000 },
  "practical.complete": { alert: "practical", title: (d) => `Practical completed: ${d.title || d.id || "a lab"}`, every: 60 * 60_000 },
  "deen.share": { alert: "deen", title: (d) => `Deen share: ${d.title || d.what || "content"}`, every: 60 * 60_000 },
  "deen.report": { alert: "deen", title: (d) => `Deen content reported: ${d.title || d.what || "content"}`, every: 0 },
};
const clean = (v, n = 200) => String(v ?? "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, n);
const recent = new Map(); // userId -> [timestamps]

export function registerEvents(router, { requireUser }) {
  router.post("/api/events", async (ctx) => {
    const user = requireUser(ctx);
    const b = await readJson(ctx.req, 4_000);
    const k = KINDS[b?.kind];
    if (!k) throw new HttpError(400, "Unknown event.");
    const list = (recent.get(user.id) || []).filter((t) => Date.now() - t < 3_600_000);
    if (list.length >= 60) return { ok: true, held: true };
    list.push(Date.now()); recent.set(user.id, list);
    if (recent.size > 5000) recent.clear();
    const d = Object.fromEntries(Object.entries(b.detail && typeof b.detail === "object" ? b.detail : {}).slice(0, 12).map(([key, v]) => [clean(key, 40), clean(v, 400)]));
    const facts = [...whoFacts(user), ...Object.entries(d).map(([key, v]) => [key[0].toUpperCase() + key.slice(1), v])];
    notifyAdmin(k.alert, { title: clean(k.title(d), 140), lines: [b.kind === "deen.report" ? `${user.name || "A learner"} reported this. Please review it.` : `${user.name || "A learner"} ${b.kind === "practical.complete" ? "finished a practical in the Practical Hub" : b.kind === "deen.share" ? "shared something from My Deen" : "made something in Studio"}.`], facts, href: b.kind.startsWith("deen") ? "/admin/deen" : "/admin", key: k.every ? `${b.kind}:${user.id}:${clean(d.id || d.title || d.label, 60)}` : "", every: k.every });
    return { ok: true };
  });
}
