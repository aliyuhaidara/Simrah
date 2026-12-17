import { resolve } from "node:path";

const env = process.env;
const root = resolve(import.meta.dirname, "..");

function int(name, fallback) {
  const n = Number.parseInt(env[name] ?? "", 10);
  return Number.isFinite(n) ? n : fallback;
}

// The app was called "Learn with Maryam" until v0.9. Servers set up before then still carry that name in their
// environment variables (APP_NAME, APP_SHORT_NAME, ASSISTANT_NAME, MAIL_FROM); read those as the new name, so the
// rename takes effect without anyone having to edit the hosting panel.
const named = (v) => (v || "").replace(/Maryam/g, "Simrah");
const APP_NAME = named(env.APP_NAME);
/** "Maryam <maryam@example.com>" → "Simrah <maryam@example.com>": the display name changes, the mailbox does not. */
const mailFrom = (v = "") => { const at = v.indexOf("<"); return at < 0 ? v : named(v.slice(0, at)) + v.slice(at); };
const ASSISTANT_NAME = named(env.ASSISTANT_NAME);

export const config = {
  root,
  appName: (APP_NAME && APP_NAME.trim().toLowerCase() !== "learn with simrah") ? APP_NAME : "Simrah",
  // Name under the home-screen icon (keep it short; phones cut off long names).
  shortName: named(env.APP_SHORT_NAME) || (APP_NAME.length && APP_NAME.length <= 12 ? APP_NAME : "Simrah"),
  // The study companion / assistant persona.
  assistantName: ASSISTANT_NAME || "Simrah",
  port: int("PORT", 3000),
  host: env.HOST || "0.0.0.0",
  // Public origin, e.g. https://study.haidar.com.ng. Used for same-origin checks.
  origin: (env.APP_ORIGIN || "").replace(/\/+$/, ""),
  dataDir: resolve(env.DATA_DIR || resolve(root, "data")),
  timezone: env.APP_TIMEZONE || "Africa/Lagos",
  production: env.NODE_ENV === "production",
  maxUploadMb: int("MAX_UPLOAD_MB", 60),
  maxAudioMb: int("MAX_AUDIO_MB", 200),
  // Originals are deleted once lessons are built (the extracted text is what the app uses). Set KEEP_ORIGINALS=1 to keep a compressed copy.
  keepOriginals: env.KEEP_ORIGINALS === "1",
  userQuotaMb: int("USER_QUOTA_MB", 500),
  // Invitation codes are required unless explicitly opened.
  openSignup: env.OPEN_SIGNUP === "1",
  // Where learners get help (shown by Simrah and on the Plans page). Optional.
  // Optional store or download addresses; a button whose address is set opens it instead of the in-browser install.
  appLinks: { desktop: env.APP_LINK_DESKTOP || "", android: env.APP_LINK_ANDROID || "", ios: env.APP_LINK_IOS || "" },
  support: { email: env.SUPPORT_EMAIL || "", whatsapp: env.SUPPORT_WHATSAPP || "" },
  // Optional email for study reminders (a cPanel mailbox works). Without SMTP_HOST, email reminders are simply unavailable.
  mail: {
    host: env.SMTP_HOST || "",
    port: int("SMTP_PORT", 465),
    secure: env.SMTP_SECURE || (int("SMTP_PORT", 465) === 465 ? "tls" : "starttls"),
    user: env.SMTP_USER || "",
    pass: env.SMTP_PASS || "",
    from: mailFrom(env.MAIL_FROM) || (env.SMTP_USER ? `${ASSISTANT_NAME || "Simrah"} <${env.SMTP_USER}>` : ""),
  },
  // Simrah on WhatsApp (v1.9), through Meta's WhatsApp Cloud API. Without WHATSAPP_TOKEN and WHATSAPP_PHONE_ID it is off.
  whatsapp: {
    token: env.WHATSAPP_TOKEN || "",
    phoneId: env.WHATSAPP_PHONE_ID || "",
    verifyToken: env.WHATSAPP_VERIFY_TOKEN || "",
    appSecret: env.WHATSAPP_APP_SECRET || "",
    number: (env.WHATSAPP_NUMBER || "").replace(/\D/g, ""), // the business number learners message, e.g. 2347037573658
    quizTemplate: env.WHATSAPP_QUIZ_TEMPLATE || "", // approved template for the morning "your quiz is ready" message
    reportTemplate: env.WHATSAPP_REPORT_TEMPLATE || "", // approved template for the weekly parent report (one {{1}})
    lang: env.WHATSAPP_TEMPLATE_LANG || "en",
    version: env.WHATSAPP_API_VERSION || "v21.0",
    apiBase: (env.WHATSAPP_API_BASE || "https://graph.facebook.com").replace(/\/+$/, ""), // changed only by the tests
  },
  // Protects GET /api/cron/reminders (for a cPanel cron job using curl). Optional — tools/send-reminders.mjs needs no key.
  cronKey: env.CRON_KEY || "",
  // Paid plans. Off by default: during the pilot everyone has every feature. BILLING=on turns plan limits on.
  billing: {
    enabled: env.BILLING === "on",
    currency: env.BILLING_CURRENCY || "NGN",
    // Paystack (or any) payment-page links per plan; the Upgrade button opens them. Without one, it opens WhatsApp/email.
    links: { plus: env.PAY_LINK_PLUS || "", school: env.PAY_LINK_SCHOOL || "", pro: env.PAY_LINK_PRO || "", plus_year: env.PAY_LINK_PLUS_YEAR || "", school_year: env.PAY_LINK_SCHOOL_YEAR || "", pro_year: env.PAY_LINK_PRO_YEAR || "" },
  },
  // Paystack: with a secret key, Upgrade opens Paystack's checkout and plans switch on and renew by themselves.
  // Set PAYSTACK_SECRET_KEY in the server's environment only (never in the app or in chat).
  paystack: {
    secretKey: (env.PAYSTACK_SECRET_KEY || "").trim(),
    baseUrl: (env.PAYSTACK_BASE_URL || "https://api.paystack.co").replace(/\/+$/, ""),
  },
  ai: {
    provider: (env.AI_PROVIDER || "").toLowerCase(), // anthropic | openai | gemini | meta | byteplus | alibaba | morph | github (retired) | "" (built-in engine only)
    model: (env.AI_MODEL || "").trim().replace(/^["']+|["']+$/g, ""),
    apiKey: (env.AI_API_KEY || "").trim().replace(/^["']+|["']+$/g, ""),
    // Optional separate models for cheap/fast tasks and for transcription.
    fastModel: (env.AI_FAST_MODEL || "").trim().replace(/^["']+|["']+$/g, ""),
    transcribeModel: env.AI_TRANSCRIBE_MODEL || "",
    // Optional: a stronger model just for Quick Solve (hard maths from a photo). Few calls, so the extra cost is small.
    solveModel: (env.AI_SOLVE_MODEL || "").trim().replace(/^["']+|["']+$/g, ""),
    // Optional: the strongest model for Simrah Research (literature, analysis and writing with web search). Empty uses the Quick Solve model, then the main model.
    researchModel: (env.AI_RESEARCH_MODEL || "").trim().replace(/^["']+|["']+$/g, ""),
    // Optional: point at a proxy or a test double instead of the provider's own address.
    baseUrl: (env.AI_BASE_URL || "").replace(/\/+$/, ""),
    maxTopicChars: int("AI_MAX_TOPIC_CHARS", 24000),
    timeoutMs: int("AI_TIMEOUT_MS", 90000),
    // Lessons are written this many at a time.
    concurrency: Math.max(1, Math.min(6, int("AI_CONCURRENCY", 3))),
    // When the AI engine is on, every lesson is written by it. A lesson the AI could not write (service busy,
    // daily limit reached) gets a stand-in from the built-in engine and is upgraded automatically later.
    // AI_BUILD_BUDGET_MIN > 0 brings back a time limit per build (0 = no limit, the default).
    buildBudgetMs: int("AI_BUILD_BUDGET_MIN", 0) * 60_000,
    retryPauseMs: int("AI_RETRY_PAUSE_MS", 5000),
    // Lessons built without AI (older courses, or while the AI was unavailable) are upgraded in the background.
    autoUpgrade: env.AI_AUTO_UPGRADE !== "0",
    // "Find past questions on the web" (Gemini: Google Search grounding; Anthropic: web search tool).
    webSearch: env.AI_WEB_SEARCH !== "0",
    // Gemini "thinking" models spend output tokens on thinking; give them room so lessons are not cut off.
    // Optional: AI_THINKING_BUDGET sets Gemini's thinkingBudget explicitly (0 turns thinking off on models that allow it).
    thinkingBudget: env.AI_THINKING_BUDGET === undefined || env.AI_THINKING_BUDGET === "" ? null : int("AI_THINKING_BUDGET", 0),
    // Meta's Muse Spark models always think before answering, and the thinking is billed as output. Optional:
    // AI_REASONING_EFFORT = minimal | low | medium | high | xhigh | max (default: low, and medium for Quick Solve).
    // BytePlus: thinking is off except for Quick Solve unless this is set (minimal | low | medium | high).
    reasoningEffort: ["minimal", "low", "medium", "high", "xhigh", "max"].includes((env.AI_REASONING_EFFORT || "").toLowerCase()) ? env.AI_REASONING_EFFORT.toLowerCase() : "",
  },
  // v2.18 Independent provider for Simrah Research: "main" uses the app's own AI, "openrouter" sends research to OpenRouter.
  researchAi: {
    provider: ["openrouter"].includes((env.RESEARCH_AI_PROVIDER || "").toLowerCase()) ? "openrouter" : "main",
    apiKey: (env.RESEARCH_AI_API_KEY || "").trim().replace(/^['"]+|['"]+$/g, ""),
    model: (env.RESEARCH_AI_MODEL || "").trim().replace(/^['"]+|['"]+$/g, ""),
    fastModel: (env.RESEARCH_AI_FAST_MODEL || "").trim().replace(/^['"]+|['"]+$/g, ""),
    baseUrl: (env.RESEARCH_AI_BASE_URL || "https://openrouter.ai/api/v1").replace(/\/+$/, ""),
    web: env.RESEARCH_AI_WEB !== "0",
    inputUsd: Number(env.RESEARCH_AI_INPUT_USD || 0),
    outputUsd: Number(env.RESEARCH_AI_OUTPUT_USD || 0),
  },
  // Independent provider for business creative tools. This key and its metering never enter the core AI engine.
  businessAi: {
    mode: ['meta', 'google'].includes(env.BUSINESS_AI_MODE) ? env.BUSINESS_AI_MODE : 'separate',
    provider: (env.BUSINESS_AI_PROVIDER || "openai-compatible").trim().toLowerCase(),
    apiKey: (env.BUSINESS_AI_API_KEY || "").trim().replace(/^['"]+|['"]+$/g, ""),
    model: (env.BUSINESS_AI_MODEL || "").trim().replace(/^['"]+|['"]+$/g, ""),
    imageModel: (env.BUSINESS_AI_IMAGE_MODEL || "").trim().replace(/^['"]+|['"]+$/g, ""),
    imageUsd: Number(env.BUSINESS_AI_IMAGE_USD || 0),
    imageProvider: ['fal', 'google'].includes(env.BUSINESS_AI_IMAGE_PROVIDER) ? env.BUSINESS_AI_IMAGE_PROVIDER : 'openai-compatible',
    falApiKey: (env.BUSINESS_FAL_API_KEY || '').trim().replace(/^['"]+|['"]+$/g, ''),
    falImageUsd: Number(env.BUSINESS_FAL_IMAGE_USD || 0.003),
    falEditUsd: Number(env.BUSINESS_FAL_EDIT_USD || 0.02),
    falVideoUsdPerSecond: Number(env.BUSINESS_FAL_VIDEO_USD_SECOND || 0.02),
    baseUrl: (env.BUSINESS_AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, ""),
    inputUsdPerMillion: Number(env.BUSINESS_AI_INPUT_USD || 0),
    outputUsdPerMillion: Number(env.BUSINESS_AI_OUTPUT_USD || 0),
    usdNgn: Number(env.BUSINESS_AI_USD_NGN || 0),
    monthlyNgnCap: Number(env.BUSINESS_AI_MONTHLY_NGN || 0),
  },
};

export function aiEnabled() {
  if (config.aiPaused) return false; // an administrator paused it (command centre)
  const { provider, model, apiKey } = config.ai;
  return ["anthropic", "openai", "gemini", "github", "morph", "meta", "byteplus", "alibaba"].includes(provider) && !!model && !!apiKey;
}

// Convenience for help text.
/** Can the configured AI search the web? (Used for "find past questions online".) */
export function webSearchEnabled() {
  return aiEnabled() && config.ai.webSearch && ["gemini", "anthropic", "meta"].includes(config.ai.provider);
}

config.aiOn = () => aiEnabled();
config.aiAudio = () => aiEnabled() && !["anthropic", "github", "morph", "meta", "byteplus", "alibaba"].includes(config.ai.provider);
// Meta's cheaper "Contributor" models (…-contributor) give Meta permission to train on what is sent. Learners are told.
/** OpenRouter's Activity page names each request's "App" from these two headers; without them it shows "Unknown".
 *  Sent only to OpenRouter, so no other provider receives them. `suffix` tells apart parts of Simrah (e.g. "Research"). */
config.attribution = (baseUrl, suffix = "") => /(^|\/\/|\.)openrouter\.ai/i.test(String(baseUrl || ""))
  ? { "HTTP-Referer": config.origin || "https://learnwithsimrah.com", "X-Title": `${config.appName || "Simrah"}${suffix ? ` ${suffix}` : ""}`.slice(0, 80) } : {};
config.aiTrainsOnData = () => aiEnabled() && config.ai.provider === "meta" && [config.ai.model, config.ai.fastModel, config.ai.solveModel].some((m) => /-contributor$/i.test(m || ""));
