import { HttpError, readJson } from "../http.js";
import * as auth from "../auth.js";
import { aiEnabled, config } from "../config.js";
import { diagnoseAi } from "../engine/ai.js";
import { speechClip } from "../voice.js";
import { checkConnection, paystackMode } from "../paystack.js";
import { mailEnabled, sendMail } from "../notify/mailer.js";
import { graph, waConfigured } from "../whatsapp.js";
import { googleCheck, googleKeySet } from "../googleAi.js";
import { GROUPS, saveServices, servicesView } from "../services.js";
import { ownImageCheck } from "../ownImage.js";

/*
 * v1.41 Administration → Developer → Keys & services (see services.js):
 *   GET  /api/admin/services          every setting, where it comes from (app, server or none), secrets masked
 *   PUT  /api/admin/services          { password, values: { KEY: "value" | null } } null = back to the server's setting
 *   POST /api/admin/services/test     { group: "ai" | "voice" | "paystack" | "mail" | "whatsapp" } tries the service now
 */
export function registerServices(router, { requireAdmin, adminLog }) {
  router.get("/api/admin/services", (ctx) => {
    requireAdmin(ctx);
    return { groups: servicesView(), status: status() };
  });

  router.put("/api/admin/services", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    // Keys can spend money and send messages in the app's name, so changing one takes the administrator's password.
    if (!(await auth.checkPassword(admin.id, b.password))) throw new HttpError(400, "Type your own password to save keys.");
    let changed;
    try { changed = saveServices(b.values || {}, admin.email); } catch (e) { throw new HttpError(400, e.message); }
    adminLog(admin, "services", "", changed.join(", ").slice(0, 300) || "nothing");
    return { groups: servicesView(), status: status(), changed };
  });

  router.post("/api/admin/services/test", async (ctx) => {
    const admin = requireAdmin(ctx);
    const { group } = await readJson(ctx.req);
    if (!GROUPS.some((g) => g.id === group)) throw new HttpError(400, "Choose a service to test.");
    const r = await test(group, admin).catch((e) => ({ ok: false, message: String(e.message || e).slice(0, 300) }));
    adminLog(admin, "services-test", group, r.ok ? "ok" : r.message);
    return r;
  });
}

/** One line per service for the top of the page. */
function status() {
  return {
    ai: aiEnabled() ? `${config.ai.provider} · ${config.ai.model}` : "",
    paystack: paystackMode(),
    mail: mailEnabled(),
    whatsapp: waConfigured(),
  };
}

async function test(group, admin) {
  if (group === "ai") {
    const d = await diagnoseAi();
    if (!aiEnabled()) return { ok: false, message: d.advice[0] || "The AI is off: choose a provider and add its key and main model." };
    const bad = d.tests.filter((t) => !t.ok);
    return bad.length
      ? { ok: false, message: bad.map((t) => `${t.model}: ${t.error}`).join(" · ") }
      : { ok: true, message: d.tests.map((t) => `${t.model} answered in ${(t.ms / 1000).toFixed(1)} s`).join(" · ") };
  }
  if (group === "voice") {
    // A fresh line each time, so a saved clip can't hide a key that no longer works.
    const c = await speechClip(`Hello, I'm ${config.assistantName}. This is a test at ${new Date().toISOString().slice(11, 19)}.`);
    return { ok: true, message: `The speech service answered (${Math.round(c.buf.length / 1024)} KB of audio).` };
  }
  if (group === "google") return googleCheck();
  if (group === "own-ai") { const r = await ownImageCheck(); return r; }
  if (group === "business-ai") {
    const b = config.businessAi;
    if (b.mode === "meta") return aiEnabled() ? { ok: true, message: "Business AI uses the app's main AI, which is on. Its cost is counted in the main AI ledger." } : { ok: false, message: "Business AI is set to use the app's main AI, but the main AI is off. Add its key under AI." };
    const lines = [];
    if (b.mode === "google") {
      const g = await googleCheck();
      if (!g.ok) return g;
      lines.push(`Business text: Google Gemini (${b.model || "gemini-2.5-flash"}), key accepted`);
    } else {
      if (!b.apiKey || !b.model) return { ok: false, message: "Add the Business AI key and model, or choose another Business text AI source." };
      const r = await fetch(`${b.baseUrl}/models`, { headers: { Authorization: `Bearer ${b.apiKey}` }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
      if (!r) return { ok: false, message: "The Business AI provider could not be reached. Check the base URL." };
      if (r.status === 401 || r.status === 403) return { ok: false, message: "The Business AI provider refused the key." };
      lines.push(r.ok ? `Business text: provider accepted the key (${b.model})` : `Business text: provider answered ${r.status}; the key may still work for chat`);
    }
    lines.push(b.imageProvider === "google" ? (googleKeySet() ? "Images: Google Gemini" : "Images: Google selected but no Google AI key") : b.imageProvider === "fal" ? (b.falApiKey ? "Images: fal.ai key set" : "Images: fal.ai selected but no key") : (b.apiKey && b.imageModel ? "Images: OpenAI-compatible model set" : "Images: not configured"));
    lines.push(b.falApiKey ? "Video: fal.ai key set" : "Video: no fal.ai key (video is off)");
    return { ok: !lines.some((l) => /selected but|not configured/.test(l)), message: lines.join(" · ") };
  }
  if (group === "paystack") {
    await checkConnection();
    return { ok: true, message: `Paystack accepted the key (${paystackMode()} mode).` };
  }
  if (group === "mail") {
    if (!mailEnabled()) return { ok: false, message: "Add the mail server and From address first." };
    await sendMail({ to: admin.email, subject: `${config.appName}: test email`, text: "Email from the app works. Reminders, reports and announcements will be sent this way." });
    return { ok: true, message: `Sent to ${admin.email}. Check the inbox (and spam).` };
  }
  if (group === "whatsapp") {
    if (!waConfigured()) return { ok: false, message: "Add the access token and the phone number ID first." };
    const d = await graph(`${config.whatsapp.phoneId}?fields=display_phone_number,verified_name`);
    return { ok: true, message: `Connected to ${d.verified_name || "your WhatsApp business"} (${d.display_phone_number || config.whatsapp.phoneId}).` };
  }
  return { ok: true, message: "Saved. These take effect at once." };
}
