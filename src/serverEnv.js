import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "./config.js";
import { NEVER } from "./preload.js";
import { protect } from "./safeStart.js";
import { seal, unseal } from "./secretBox.js";
import { GROUPS as SERVICE_GROUPS } from "./services.js";
import { writeAtomic } from "./routes/devTools.js";

/*
 * v1.42 Administration → Developer → Server settings: every environment variable the app reads, plus any new one a
 * change needs, set in the app instead of cPanel → Setup Node.js App. Saved in DATA_DIR/app-env.json (encrypted),
 * put into the environment by server.js before the app loads, so they take effect after a restart. The keys on
 * Keys & services (live, no restart) are kept there and not repeated here.
 */
const t = (key, label, more = {}) => ({ key, label, ...more });
export const CATALOGUE = [
  { id: "app", title: "The app", vars: [
    t("APP_NAME", "App name", { placeholder: "Simrah" }), t("APP_SHORT_NAME", "Name under the phone icon", { placeholder: "Simrah" }),
    t("ASSISTANT_NAME", "Assistant's name", { placeholder: "Simrah" }), t("APP_ORIGIN", "Web address (change it when the domain changes)", { placeholder: "https://study.haidar.com.ng" }),
    t("APP_TIMEZONE", "Time zone", { placeholder: "Africa/Lagos" }), t("SUPPORT_EMAIL", "Support email"), t("SUPPORT_WHATSAPP", "Support WhatsApp number"),
    t("OPEN_SIGNUP", "Anyone can sign up without an invitation", { type: "flag" }),
    t("APP_LINK_ANDROID", "Android app link"), t("APP_LINK_IOS", "iPhone app link"), t("APP_LINK_DESKTOP", "Desktop app link"),
  ] },
  { id: "billing", title: "Plans and payments", vars: [
    t("BILLING", "Paid plans", { type: "select", options: [["", "Off (pilot)"], ["on", "On"]] }), t("BILLING_CURRENCY", "Currency", { placeholder: "NGN" }),
    t("PAYSTACK_BASE_URL", "Paystack address", { placeholder: "https://api.paystack.co" }),
    t("PAY_LINK_PLUS", "Payment link: Plus"), t("PAY_LINK_SCHOOL", "Payment link: School"), t("PAY_LINK_PRO", "Payment link: Pro"),
    t("PAY_LINK_PLUS_YEAR", "Payment link: Plus, yearly"), t("PAY_LINK_SCHOOL_YEAR", "Payment link: School, yearly"), t("PAY_LINK_PRO_YEAR", "Payment link: Pro, yearly"),
  ] },
  { id: "ai", title: "AI engine, fine tuning", vars: [
    t("AI_TIMEOUT_MS", "Longest wait for an answer (milliseconds)", { placeholder: "90000", type: "number" }), t("AI_CONCURRENCY", "Lessons written at a time (1 to 6)", { placeholder: "3", type: "number" }),
    t("AI_MAX_TOPIC_CHARS", "Most text sent per topic", { placeholder: "24000", type: "number" }), t("AI_BUILD_BUDGET_MIN", "Time limit per course build, minutes (0 = none)", { placeholder: "0", type: "number" }),
    t("AI_RETRY_PAUSE_MS", "Pause before trying again (milliseconds)", { placeholder: "5000", type: "number" }),
    t("AI_AUTO_UPGRADE", "Upgrade lessons written without AI", { type: "select", options: [["", "Yes"], ["0", "No"]] }),
    t("AI_WEB_SEARCH", "Let the AI search the web", { type: "select", options: [["", "Yes"], ["0", "No"]] }),
    t("AI_THINKING_BUDGET", "Gemini thinking budget (empty = automatic, 0 = off)", { type: "number" }),
    t("AI_REASONING_EFFORT", "Reasoning effort (Meta, BytePlus, Alibaba Qwen)", { type: "select", options: [["", "Automatic"], ["minimal", "Minimal"], ["low", "Low"], ["medium", "Medium"], ["high", "High"], ["xhigh", "Extra high"], ["max", "Max"]] }),
    t("AI_PRICE_INPUT", "Price per million input tokens, US$ (for AI spending)", { type: "number" }), t("AI_PRICE_OUTPUT", "Price per million output tokens, US$", { type: "number" }),
    t("AI_USD_NGN", "Naira per dollar for AI spending (empty = automatic)", { type: "number" }),
  ] },
  { id: "voice", title: "Voice, fine tuning", vars: [
    t("TTS_PROVIDER", "Speech service (Simrah → Voice normally sets this)"), t("TTS_VOICE", "Voice name"), t("TTS_MODEL", "Speech model"),
    t("TTS_REGION", "Azure region"), t("TTS_BASE_URL", "Speech service address"),
    t("VOICE_DAILY_CLIPS", "Spoken clips a day", { type: "number" }), t("VOICE_CACHE_MB", "Space kept for spoken clips, MB", { type: "number" }),
  ] },
  { id: "limits", title: "Uploads and storage", vars: [
    t("MAX_UPLOAD_MB", "Largest upload, MB", { placeholder: "60", type: "number" }), t("MAX_AUDIO_MB", "Largest audio or video, MB", { placeholder: "200", type: "number" }),
    t("USER_QUOTA_MB", "Space per learner, MB", { placeholder: "500", type: "number" }), t("KEEP_ORIGINALS", "Keep a copy of uploaded files after building", { type: "flag" }),
  ] },
  { id: "messages", title: "Messages", vars: [
    t("WHATSAPP_TEMPLATE_LANG", "WhatsApp template language", { placeholder: "en" }), t("WHATSAPP_API_VERSION", "WhatsApp API version", { placeholder: "v21.0" }),
    t("BROADCAST_EMAIL_GAP_MS", "Pause between announcement emails (milliseconds)", { type: "number" }), t("GOLD_API_URL", "Gold price address (zakat)"),
  ] },
  { id: "server", title: "Server", vars: [
    t("NODE_ENV", "Mode", { type: "select", options: [["", "Not set"], ["production", "Production"], ["development", "Development"]] }),
    t("RESTART_BY_EXIT", "Restart by stopping (only where a process manager starts the app again)", { type: "flag" }),
  ] },
];
const KNOWN = new Map(CATALOGUE.flatMap((g) => g.vars.map((v) => [v.key, { ...v, group: g.id }])));
const LIVE = new Set(SERVICE_GROUPS.flatMap((g) => g.fields.map((f) => f.key))); // on Keys & services
const SECRET = /(KEY|TOKEN|SECRET|PASS|PASSWORD|PRIVATE)/;
export const NAME = /^[A-Z][A-Z0-9_]{1,62}$/;

const file = () => resolve(config.dataDir, "app-env.json");
const readSaved = () => { try { return JSON.parse(readFileSync(file(), "utf8")); } catch { return {}; } };
const host = () => globalThis.__simrahHostEnv || process.env;
const mask = (v) => (v.length <= 6 ? "••••" : `••••${v.slice(-4)}`);
const show = (k, v) => (v && SECRET.test(k) ? mask(v) : v || "");

/** Every variable: the hosting panel's value, the app's, and whether a restart is still needed to use it. */
export function envView() {
  const saved = readSaved();
  const row = (v) => {
    const s = saved[v.key];
    let own = null;
    try { own = s?.v ? unseal(config.dataDir, s.v) : null; } catch { /* unreadable */ }
    const hostV = host()[v.key] || "";
    const live = process.env[v.key] || "";
    return { ...v, secret: SECRET.test(v.key), source: own !== null ? "app" : hostV ? "server" : "none", value: show(v.key, own ?? hostV), server: show(v.key, hostV), at: s?.at || null,
      restart: (own ?? hostV) !== live };
  };
  const custom = Object.keys(saved).filter((k) => !KNOWN.has(k)).map((k) => row({ key: k, label: "Your own variable", custom: true }));
  return { groups: [...CATALOGUE.map((g) => ({ id: g.id, title: g.title, vars: g.vars.map(row) })), { id: "custom", title: "Your own variables", vars: custom }] };
}

/** { KEY: "value" | null }: null goes back to the hosting panel's value. Returns the names changed. */
export function saveEnv(values = {}, by = "") {
  const saved = readSaved();
  const changed = [];
  for (const [k, raw] of Object.entries(values)) {
    if (!NAME.test(k)) throw new Error(`${k} isn't a valid name: capital letters, digits and _ only, starting with a letter.`);
    if (NEVER.test(k)) throw new Error(`${k} is set by the hosting itself and can't be changed here.`);
    if (LIVE.has(k)) throw new Error(`${k} is on Keys & services, where it changes at once.`);
    const v = raw === null ? null : String(raw).trim();
    if (v && v.length > 4000) throw new Error(`${k} is too long.`);
    if (v && /[\r\n\0]/.test(v)) throw new Error(`${k} must be on one line.`);
    const meta = KNOWN.get(k);
    if (v && meta?.type === "number" && !/^-?\d+(\.\d+)?$/.test(v)) throw new Error(`${meta.label} must be a number.`);
    if (v && meta?.type === "select" && !meta.options.some(([o]) => o === v)) throw new Error(`Choose one of the options for ${meta.label}.`);
    if (k === "APP_ORIGIN" && v && !/^https?:\/\/[^\s/]+$/.test(v.replace(/\/+$/, ""))) throw new Error("The web address looks like https://study.haidar.com.ng (no path).");
    if (v === null || (v === "" && !meta)) delete saved[k];
    else saved[k] = { v: seal(config.dataDir, meta?.type === "flag" ? (v === "1" || v === "on" || v === "true" ? "1" : "") : v), at: new Date().toISOString(), by };
    changed.push(k);
  }
  if (!changed.length) return changed;
  protect(config.dataDir, "app-env.json", { label: `Server settings: ${changed.join(", ").slice(0, 120)}`, base: "data" });
  writeAtomic(file(), JSON.stringify(saved, null, 1));
  return changed;
}
