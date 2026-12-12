import * as box from "./secretBox.js";
import { config } from "./config.js";
import { setCustomPrice } from "./cost.js";
import { getSetting, putSetting } from "./settings.js";
import { getEngine, saveEngine } from "./character.js";
import { ownUrlProblem } from "./ownImage.js";

/*
 * v1.41 Keys and services (Administration → Developer → Keys & services): the AI provider, its key, address and
 * models, the voice service key, Paystack, email (SMTP), WhatsApp and the other service settings that used to need
 * Setup Node.js App and a restart. A value saved here wins over the server's environment variable of the same name
 * and takes effect at once; "Use the server's setting" removes it again.
 *
 * Values are kept in the settings table encrypted (AES-256-GCM) with a key made once in the data folder
 * (DATA_DIR/secrets.key), so the SQL console, a database copy or a blueprint never show them. Secret values never go
 * back to the page: it sees only that one is set and its last four characters.
 */

const PROVIDERS = [["", "Off (the free built-in engine)"], ["gemini", "Google Gemini"], ["anthropic", "Anthropic (Claude)"], ["openai", "OpenAI or a compatible service (OpenRouter, Groq, DeepSeek…)"], ["meta", "Meta (Muse Spark)"], ["byteplus", "BytePlus ModelArk"], ["alibaba", "Alibaba Cloud Model Studio (Qwen)"], ["morph", "Morph"]];
const url = (v) => v.replace(/\/+$/, "");
// v2.18 both the research model and its fast model are priced at the administrator's figures (learner AI credit needs a price).
function syncResearchPrice() { const r = config.researchAi; for (const m of [r.model, r.fastModel]) if (m) setCustomPrice(m, r.inputUsd, r.outputUsd); }

/** Each setting: the environment variable it stands for, how it's shown, and where it goes in the running app. */
export const GROUPS = [
  { id: "ai", title: "AI engine", about: "Which AI writes lessons, marks answers and talks as Simrah. Changing the provider usually needs its own models and key too.", fields: [
    { key: "AI_PROVIDER", label: "Provider", type: "select", options: PROVIDERS, apply: (v) => (config.ai.provider = v.toLowerCase()) },
    { key: "AI_API_KEY", label: "API key", secret: true, apply: (v) => (config.ai.apiKey = v) },
    { key: "AI_BASE_URL", label: "Address (only for a compatible service such as OpenRouter)", placeholder: "Leave empty for the provider's own address", apply: (v) => (config.ai.baseUrl = url(v)) },
    { key: "AI_MODEL", label: "Main model", engine: "model", placeholder: "e.g. gemini-2.5-flash-lite" },
    { key: "AI_FAST_MODEL", label: "Fast model (short tasks)", engine: "fastModel" },
    { key: "AI_SOLVE_MODEL", label: "Quick Solve model", engine: "solveModel" },
    { key: "AI_RESEARCH_MODEL", label: "Research model (Simrah Research)", engine: "researchModel" },
    { key: "AI_TRANSCRIBE_MODEL", label: "Transcribing audio and video (OpenAI or Gemini)", apply: (v) => (config.ai.transcribeModel = v) },
  ] },
  { id: "research-ai", title: "Research AI (Simrah Research)", about: "The AI behind the Academic research environment. Use OpenRouter to pick the best research model from any lab (Claude, GPT, Gemini, DeepSeek, Llama…), or leave it on the app's main AI. Keys are encrypted and never shown again.", fields: [
    { key: "RESEARCH_AI_PROVIDER", label: "Research provider", type: "select", options: [["", "Use the app's main AI"], ["openrouter", "OpenRouter, or your own OpenAI-compatible server (vLLM, Ollama)"]], apply: (v) => (config.researchAi.provider = v === "openrouter" ? "openrouter" : "main") },
    { key: "RESEARCH_AI_API_KEY", label: "OpenRouter API key", secret: true, apply: (v) => (config.researchAi.apiKey = v) },
    { key: "RESEARCH_AI_MODEL", label: "Research model", placeholder: "e.g. anthropic/claude-opus-4.5 or openai/gpt-5", apply: (v) => { config.researchAi.model = v; syncResearchPrice(); } },
    { key: "RESEARCH_AI_FAST_MODEL", label: "Fast research model (short tasks, optional)", placeholder: "e.g. google/gemini-2.5-flash", apply: (v) => { config.researchAi.fastModel = v; syncResearchPrice(); } },
    { key: "RESEARCH_AI_BASE_URL", label: "Address (leave empty for OpenRouter; your own server: https://…/v1)", placeholder: "https://openrouter.ai/api/v1", check: (v) => { try { return new URL(v).protocol === "https:" || "Use an https address."; } catch { return "Enter a full https address."; } }, apply: (v) => (config.researchAi.baseUrl = url(v || "https://openrouter.ai/api/v1")) },
    { key: "RESEARCH_AI_WEB", label: "Web search for literature tasks", type: "select", options: [["", "On"], ["0", "Off"]], apply: (v) => (config.researchAi.web = v !== "0") },
    { key: "RESEARCH_AI_INPUT_USD", label: "Model price: input (USD per 1M tokens, for learner AI credit)", placeholder: "e.g. 5", check: (v) => !v || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 100000) || "Enter a non-negative price.", apply: (v) => { config.researchAi.inputUsd = Number(v || 0); syncResearchPrice(); } },
    { key: "RESEARCH_AI_OUTPUT_USD", label: "Model price: output (USD per 1M tokens)", placeholder: "e.g. 25", check: (v) => !v || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 100000) || "Enter a non-negative price.", apply: (v) => { config.researchAi.outputUsd = Number(v || 0); syncResearchPrice(); } },
  ] },
  { id: "business-ai", title: "Business AI provider & spend", about: "Business text can use the existing Meta Contributor (core ledger). Image and five-second video use a separately configured fal.ai key, with business costs and reserved jobs included in the separate business ledger and cap. Keys are encrypted and never shown again.", fields: [
    {key:'BUSINESS_AI_MODE',label:'Business text AI source',type:'select',options:[['separate','Separate Business AI provider (OpenAI-compatible)'],['meta',"The app's main AI: Gemini or Meta (core spending ledger)"],['google','Google Gemini with the Google AI key (counted in Business AI spend)']],apply:v=>(config.businessAi.mode=v==='meta'||v==='google'?v:'separate')},
    { key: "BUSINESS_AI_API_KEY", label: "Business AI API key", secret: true, apply: (v) => (config.businessAi.apiKey = v) },
    { key: "BUSINESS_AI_MODEL", label: "Model", placeholder: "e.g. gpt-4o-mini", apply: (v) => (config.businessAi.model = v) },
    { key: 'BUSINESS_AI_IMAGE_MODEL', label: 'Business image model', placeholder: 'A model supported by your image provider', apply: v => (config.businessAi.imageModel = v) },
    { key: 'BUSINESS_AI_IMAGE_USD', label: 'Estimated image cost (USD per output)', placeholder: '0', check: v => !v || Number.isFinite(Number(v)) && Number(v)>=0 && Number(v)<=1000 || 'Enter an estimated cost per image.', apply: v => (config.businessAi.imageUsd = Number(v||0)) },
    {key:'BUSINESS_AI_IMAGE_PROVIDER',label:'Business image source',type:'select',options:[['openai-compatible','Existing image provider'],['fal','fal.ai (FLUX)'],['google','Google Gemini images (Google AI key)']],apply:v=>(config.businessAi.imageProvider=v==='fal'||v==='google'?v:'openai-compatible')},
    {key:'BUSINESS_FAL_API_KEY',label:'fal.ai key (image and video only)',secret:true,apply:v=>(config.businessAi.falApiKey=v)},
    {key:'BUSINESS_FAL_IMAGE_USD',label:'fal FLUX Schnell estimated USD per 1 MP image',placeholder:'0.003',check:v=>!v||Number.isFinite(Number(v))&&Number(v)>0&&Number(v)<=100||'Enter a valid estimated image price.',apply:v=>(config.businessAi.falImageUsd=Number(v||0.003))},
    {key:'BUSINESS_FAL_EDIT_USD',label:'fal FLUX Klein edit estimated USD per image',placeholder:'0.02',check:v=>!v||Number.isFinite(Number(v))&&Number(v)>0&&Number(v)<=100||'Enter a valid estimated edit price.',apply:v=>(config.businessAi.falEditUsd=Number(v||0.02))},
    {key:'BUSINESS_FAL_VIDEO_USD_SECOND',label:'fal HeyGen 768p estimated USD per second',placeholder:'0.02',check:v=>!v||Number.isFinite(Number(v))&&Number(v)>0&&Number(v)<=100||'Enter a valid estimated video price.',apply:v=>(config.businessAi.falVideoUsdPerSecond=Number(v||0.02))},
    { key: "BUSINESS_AI_BASE_URL", label: "OpenAI-compatible API base URL", placeholder: "https://api.openai.com/v1", check: (v) => { if (!v) return true; try { const u=new URL(v); return u.protocol==="https:" && !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(u.hostname) || "Use a public HTTPS API URL; local/private network hosts are blocked."; } catch { return "Use a valid public HTTPS API URL."; } }, apply: (v) => (config.businessAi.baseUrl = url(v || "https://api.openai.com/v1")) },
    { key: "BUSINESS_AI_INPUT_USD", label: "Input price (USD per 1M tokens)", placeholder: "0", check: (v) => !v || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 100000) || "Enter a non-negative price.", apply: (v) => (config.businessAi.inputUsdPerMillion = Number(v || 0)) },
    { key: "BUSINESS_AI_OUTPUT_USD", label: "Output price (USD per 1M tokens)", placeholder: "0", check: (v) => !v || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 100000) || "Enter a non-negative price.", apply: (v) => (config.businessAi.outputUsdPerMillion = Number(v || 0)) },
    { key: "BUSINESS_AI_USD_NGN", label: "Exchange rate (₦ per US$1)", placeholder: "e.g. 1500", check: (v) => !v || (Number.isFinite(Number(v)) && Number(v) >= 100 && Number(v) <= 100000) || "Enter a plausible naira exchange rate.", apply: (v) => (config.businessAi.usdNgn = Number(v || 0)) },
    { key: "BUSINESS_AI_MONTHLY_NGN", label: "Separate spending cap per provider-payment cycle (₦; 0 = no cap)", placeholder: "0", check: (v) => !v || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 1000000000) || "Enter a non-negative cap.", apply: (v) => (config.businessAi.monthlyNgnCap = Number(v || 0)) },
  ] },
  { id: "own-ai", title: "Own AI server (self-hosted pictures and short videos)", about: "Pictures and short videos from AI you run yourself on a rented GPU, so Image Studio needs no paid image API. Works with LocalAI (OpenAI-compatible, FLUX.1 schnell or Stable Diffusion) or Stable Diffusion WebUI Forge / AUTOMATIC1111. If it fails and Google or Meta images are set up, they answer instead. Text AI from your own server: under AI, choose OpenAI and put your server's address (…/v1) in its address box. Step-by-step guide: SELF_HOSTED_AI.md in the app's code repository.", fields: [
    { key: "OWN_IMAGES", label: "Use the own image server for Image Studio", type: "select", options: [["", "Off"], ["1", "On"]] },
    { key: "OWN_IMAGE_KIND", label: "Kind of server", type: "select", options: [["", "OpenAI-compatible (LocalAI and others)"], ["a1111", "Stable Diffusion WebUI (Forge / AUTOMATIC1111)"]] },
    { key: "OWN_IMAGE_URL", label: "Server address", placeholder: "https://gpu.example.com/v1 (Forge: https://gpu.example.com)", check: ownUrlProblem },
    { key: "OWN_IMAGE_KEY", label: "Server key (if your server asks for one)", secret: true },
    { key: "OWN_IMAGE_MODEL", label: "Model name on your server", placeholder: "e.g. flux.1-schnell" },
    { key: "OWN_IMAGE_SIZE", label: "Picture size", type: "select", options: [["", "1024 × 1024"], ["768x768", "768 × 768 (faster)"], ["512x512", "512 × 512 (fastest)"], ["1024x768", "1024 × 768 landscape"], ["768x1024", "768 × 1024 portrait"]] },
    { key: "OWN_IMAGE_STEPS", label: "Steps (FLUX schnell: 4; SDXL: 25)", placeholder: "4", check: (v) => !v || (Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 60) || "Enter 1 to 60." },
    { key: "OWN_IMAGE_PARALLEL", label: "Pictures drawn at the same time (an old laptop: 1)", placeholder: "1", check: (v) => !v || (Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 8) || "Enter 1 to 8." },
    { key: "OWN_IMAGE_TIMEOUT_S", label: "Time limit per picture (seconds)", placeholder: "180", check: (v) => !v || (Number(v) >= 20 && Number(v) <= 600) || "Enter 20 to 600." },
    { key: "OWN_VIDEOS", label: "Use the own server for short AI videos (still limited by Administration → AI video allowances)", type: "select", options: [["", "Off"], ["1", "On"]] },
    { key: "OWN_VIDEO_URL", label: "Video address (full)", placeholder: "LocalAI: https://gpu.example.com/video", check: ownUrlProblem },
    { key: "OWN_VIDEO_MODEL", label: "Video model name on your server", placeholder: "e.g. wan2.2-ti2v-5b" },
    { key: "OWN_VIDEO_SECONDS", label: "Clip length (seconds, 1 to 10)", placeholder: "5", check: (v) => !v || (Number(v) >= 1 && Number(v) <= 10) || "Enter 1 to 10." },
    { key: "OWN_VIDEO_TIMEOUT_S", label: "Time limit per clip (seconds)", placeholder: "900", check: (v) => !v || (Number(v) >= 60 && Number(v) <= 1800) || "Enter 60 to 1800." },
    { key: "OWN_IMAGE_USD", label: "Estimated cost per picture in USD, for reports (your GPU rent ÷ pictures)", placeholder: "0", check: (v) => !v || (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 10) || "Enter 0 to 10." },
  ] },
  { id: "voice", title: "Simrah's voice", about: "The key for the speech service that reads lessons aloud (choose the service and the voice in Administration → Simrah → Voice), and v1.56 the key that lets Simrah hear Hausa, since phones can't turn Hausa speech into text themselves.", fields: [
    { key: "TTS_API_KEY", label: "Speech service key (Azure, ElevenLabs, or Gemini/OpenAI when they aren't the AI provider)", secret: true },
    { key: "ELEVENLABS_API_KEY", label: "ElevenLabs key (used for ElevenLabs before the speech service key above)", secret: true },
    { key: "HEAR_API_KEY", label: "Hausa listening key (OpenAI, Gemini or ElevenLabs). Not needed when the AI engine is Gemini or OpenAI", secret: true },
    { key: "HEAR_PROVIDER", label: "Hausa listening service", type: "select", options: [["", "Work it out from the key"], ["gemini", "Google Gemini"], ["openai", "OpenAI (Whisper)"], ["elevenlabs", "ElevenLabs (Scribe)"]] },
  ] },
  { id: "google", title: "Google AI: images, video, voice", about: "One Google key (from aistudio.google.com/apikey, on a project with billing so your Google credit applies) powers Image Studio and lesson illustrations, AI video in lessons, and the natural reading voice. Switch each on below; AI video is switched on and limited from Visual lessons → Admin. Press Test to check the key.", fields: [
    { key: "GOOGLE_AI_API_KEY", label: "Google AI key", secret: true },
    { key: "GOOGLE_IMAGES", label: "Image generation (Image Studio and lesson illustrations)", type: "select", options: [["", "Off"], ["1", "On: use Google instead of Meta for images"]] },
    { key: "GOOGLE_IMAGE_MODEL", label: "Image model", placeholder: "gemini-2.5-flash-image" },
    { key: "GOOGLE_VIDEO_MODEL", label: "Video model", placeholder: "gemini-omni-1.1-flash" },
    { key: "GOOGLE_TTS", label: "Natural reading voice in lessons", type: "select", options: [["", "On when a key is set"], ["0", "Off"]] },
    { key: "GOOGLE_TTS_MODEL", label: "Voice model", placeholder: "gemini-3.1-flash-tts-preview" },
    { key: "GOOGLE_TTS_VOICE", label: "Voice name", placeholder: "Kore" },
  ] },
  { id: "paystack", title: "Paystack", about: "Payments for plans. Use the secret key (sk_live_… or sk_test_…) from Paystack → Settings → API Keys & Webhooks. Turn charging on in App settings.", fields: [
    { key: "PAYSTACK_SECRET_KEY", label: "Secret key", secret: true, check: (v) => !v || /^sk_(live|test)_[A-Za-z0-9]{20,}$/.test(v) || "A Paystack secret key starts with sk_live_ or sk_test_.", apply: (v) => (config.paystack.secretKey = v) },
  ] },
  { id: "mail", title: "Email (SMTP)", about: "Sends sign-up, password, reminder, report and announcement emails. A cPanel mailbox works: its server, port 465 and the mailbox's own address and password.", fields: [
    { key: "SMTP_HOST", label: "Mail server", placeholder: "e.g. mail.haidar.com.ng" },
    { key: "SMTP_PORT", label: "Port", placeholder: "465", check: (v) => !v || /^\d{2,5}$/.test(v) || "The port is a number such as 465 or 587." },
    { key: "SMTP_SECURE", label: "Security", type: "select", options: [["", "Automatic (465 = TLS, other ports = STARTTLS)"], ["tls", "TLS"], ["starttls", "STARTTLS"]] },
    { key: "SMTP_USER", label: "Username (usually the email address)" },
    { key: "SMTP_PASS", label: "Password", secret: true },
    { key: "MAIL_FROM", label: "From", placeholder: "Simrah <study@haidar.com.ng>" },
  ] },
  { id: "whatsapp", title: "WhatsApp", about: "Simrah on WhatsApp, through Meta's WhatsApp Cloud API (developers.facebook.com → your app → WhatsApp → API Setup).", fields: [
    { key: "WHATSAPP_TOKEN", label: "Access token", secret: true, apply: (v) => (config.whatsapp.token = v) },
    { key: "WHATSAPP_PHONE_ID", label: "Phone number ID", apply: (v) => (config.whatsapp.phoneId = v) },
    { key: "WHATSAPP_NUMBER", label: "Business number learners message", placeholder: "2347037573658", apply: (v) => (config.whatsapp.number = v.replace(/\D/g, "")) },
    { key: "WHATSAPP_VERIFY_TOKEN", label: "Webhook verify token (any phrase; the same one in Meta's webhook set-up)", secret: true, apply: (v) => (config.whatsapp.verifyToken = v) },
    { key: "WHATSAPP_APP_SECRET", label: "App secret (checks that messages really come from Meta)", secret: true, apply: (v) => (config.whatsapp.appSecret = v) },
    { key: "WHATSAPP_QUIZ_TEMPLATE", label: "Morning quiz template name", apply: (v) => (config.whatsapp.quizTemplate = v) },
    { key: "WHATSAPP_REPORT_TEMPLATE", label: "Parent report template name", apply: (v) => (config.whatsapp.reportTemplate = v) },
  ] },
  { id: "videos", title: "Videos", about: "v1.54: a YouTube API key (free from Google Cloud → APIs → YouTube Data API v3) lets Simrah read whole channels and playlists (not only their latest 15 videos) and search YouTube for videos. ffmpeg makes the 240p and MP3 copies; yt-dlp fetches videos you own or have permission for from YouTube. Leave the paths empty if they are installed on the server.", fields: [
    { key: "YOUTUBE_API_KEY", label: "YouTube API key", secret: true },
    { key: "FFMPEG_PATH", label: "ffmpeg path", placeholder: "ffmpeg (or e.g. /home/you/simrah-data/bin/ffmpeg)" },
    { key: "YTDLP_PATH", label: "yt-dlp path", placeholder: "yt-dlp (or e.g. /home/you/simrah-data/bin/yt-dlp)" },
  ] },
  { id: "other", title: "Other services", about: "Rarely changed.", fields: [
    { key: "CRON_KEY", label: "Cron key (for a cPanel cron job that calls /api/cron/reminders)", secret: true, apply: (v) => (config.cronKey = v) },
    { key: "FX_API_URL", label: "Exchange rate address (USD to NGN)", placeholder: "https://open.er-api.com/v6/latest/USD" },
    { key: "QURAN_API", label: "Qur'an text address", placeholder: "https://api.alquran.cloud/v1" },
  ] },
];
const FIELDS = new Map(GROUPS.flatMap((g) => g.fields.map((f) => [f.key, { ...f, group: g.id }])));

/** What the server's environment had at start-up, so "Use the server's setting" can put it back. */
const clean = (v) => String(v || "").trim().replace(/^["']+|["']+$/g, "");
const HOST = globalThis.__simrahHostEnv || process.env; // v1.42 the hosting panel's own values, before Server settings (preload.js)
const SERVER = Object.fromEntries([...FIELDS.keys()].map((k) => [k, clean(HOST[k])]));
const RAW = Object.fromEntries([...FIELDS.keys()].map((k) => [k, HOST[k]]));
const touched = new Set(); // settings this process has changed from the server's, so going back restores them

/* ---------- encryption (v1.42: shared with Server settings, see secretBox.js) ---------- */

export const seal = (text) => box.seal(config.dataDir, text);
export const open = (sealed) => box.unseal(config.dataDir, sealed);

/* ---------- saved values ---------- */

const saved = () => getSetting("services", {}) || {};
function savedValue(k) {
  const row = saved()[k];
  if (!row?.v) return null;
  try { return open(row.v); } catch { return null; } // the key file was replaced: fall back to the server's setting
}

/** The value in effect for one setting: the app's, else the server's. */
const effective = (k) => savedValue(k) ?? SERVER[k];

function mailFromEnv() {
  const port = Number.parseInt(effective("SMTP_PORT"), 10) || 465;
  const user = effective("SMTP_USER");
  config.mail = { ...config.mail, host: effective("SMTP_HOST"), port, secure: effective("SMTP_SECURE") || (port === 465 ? "tls" : "starttls"), user, pass: effective("SMTP_PASS"),
    from: effective("MAIL_FROM").replace(/Maryam/g, "Simrah") || (user ? `${config.assistantName} <${user}>` : "") };
}

/** Puts every saved value into effect (at start-up and after each save). Settings never saved here are left alone. */
export function applyServices() {
  let mail = false;
  for (const [k, f] of FIELDS) {
    if (f.engine) continue; // models live in the engine settings (Administration → Simrah)
    const own = savedValue(k);
    if (own === null && !touched.has(k)) continue;
    if (own !== null) { touched.add(k); process.env[k] = own; }
    else if (RAW[k] === undefined) delete process.env[k];
    else process.env[k] = RAW[k];
    f.apply?.(own ?? SERVER[k]);
    if (k.startsWith("SMTP_") || k === "MAIL_FROM") mail = true;
  }
  if (mail) mailFromEnv();
}

const mask = (v) => (v.length <= 6 ? "••••" : `••••${v.slice(-4)}`);

/** The page's view: every setting, where its value comes from, secrets masked. */
export function servicesView() {
  const s = saved();
  const engine = getEngine();
  return GROUPS.map((g) => ({ id: g.id, title: g.title, about: g.about, fields: g.fields.map((f) => {
    const own = f.engine ? engine[f.engine] || null : savedValue(f.key);
    const server = f.engine ? SERVER_MODELS[f.key] : SERVER[f.key];
    const v = own ?? server ?? "";
    return { key: f.key, label: f.label, type: f.type || "text", options: f.options, placeholder: f.placeholder || "", secret: !!f.secret,
      source: own ? "app" : server ? "server" : "none", value: f.secret ? (v ? mask(v) : "") : v, serverSet: !!server, at: s[f.key]?.at || null };
  }) }));
}
const SERVER_MODELS = { AI_MODEL: clean(HOST.AI_MODEL), AI_FAST_MODEL: clean(HOST.AI_FAST_MODEL), AI_SOLVE_MODEL: clean(HOST.AI_SOLVE_MODEL) };

/**
 * Saves changes: { KEY: "new value" } sets it in the app, { KEY: null } goes back to the server's setting.
 * Returns the names changed (never the values), for the activity log.
 */
export function saveServices(values = {}, by = "") {
  const s = { ...saved() };
  const changed = [];
  const engine = {};
  for (const [k, raw] of Object.entries(values)) {
    const f = FIELDS.get(k);
    if (!f) throw new Error(`${k} isn't a setting here.`);
    let v = raw === null ? null : String(raw).trim().replace(/^["']+|["']+$/g, "");
    if (v && f.secret && /KEY|TOKEN|SECRET/.test(k)) v = v.replace(/[\s\u200B-\u200D\u2060\uFEFF]+/g, ""); // v1.58.1 a key copied with a line break or invisible character
    if (v && v.length > 4000) throw new Error(`${f.label} is too long.`);
    if (v && /[\r\n]/.test(v)) throw new Error(`${f.label} must be on one line.`);
    if (v && f.type === "select" && !f.options.some(([o]) => o === v)) throw new Error(`Choose one of the options for ${f.label}.`);
    const bad = v && f.check?.(v);
    if (typeof bad === "string") throw new Error(bad);
    if (f.engine) { engine[f.engine] = v || ""; changed.push(k); continue; }
    if (v) s[k] = { v: seal(v), at: new Date().toISOString(), by };
    else delete s[k];
    changed.push(k);
  }
  if (Object.keys(engine).length) saveEngine(engine);
  putSetting("services", s);
  applyServices();
  return changed;
}
