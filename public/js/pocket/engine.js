// v2.62 Pocket Simrah: a small language model (SmolLM2 360M) that runs on this phone, in the browser, with no GPU, no
// connection and no AI request. The model file comes from this site (the administrator puts it there), is downloaded once
// when the learner chooses, and is kept by the browser. Runtime: wllama (llama.cpp in WebAssembly, MIT), served from
// /vendor/wllama. It is a SMALL model: good for short answers, rewrites, summaries and simple explanations; Simrah's AI is
// still better for long, factual or multi-step work, and the chat offers "Ask the AI instead" under every pocket answer.
import { api } from "../api.js";
export { pocketFits } from "./fit.js";

const FLAG = "simrah.pocket.v1", PREF = "simrah.pocket.first";
const LIB = "/vendor/wllama/index.js", WASM = "/vendor/wllama/wllama.wasm", MODEL = "/api/pocket";
export const POCKET_MB = 386;
/** The two sizes (the file names are on the server): the learner picks the one that suits the phone. */
export const POCKET_SIZES = { small: { id: "small", mb: 145, name: "Lighter and faster", note: "Quick, uses little memory. Best for phones with 4 GB of memory or less. Shorter, simpler answers." }, big: { id: "big", mb: 386, name: "Smarter", note: "Better answers, but slower and needs a phone with 6 GB of memory or more." } };
/** Which one to suggest for this phone (browsers report memory only up to 8 GB, and not at all on some). */
export const pocketAdvice = () => (navigator.deviceMemory && navigator.deviceMemory >= 6 ? "big" : "small");
export const pocketChosen = () => { try { return JSON.parse(ls.get(FLAG) || "null")?.id === "small" ? "small" : "big"; } catch { return "big"; } };
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } }, del: (k) => { try { localStorage.removeItem(k); } catch { /* private mode */ } } };

/** Can this phone run it at all? WebAssembly and workers, and (where the browser says) enough memory. */
export const pocketPossible = () => typeof WebAssembly === "object" && typeof Worker === "function" && (navigator.deviceMemory == null || navigator.deviceMemory >= 3);
/** The model is on this phone (downloaded earlier). */
export const pocketInstalled = () => { try { return !!JSON.parse(ls.get(FLAG) || "null")?.updated; } catch { return false; } };
/** "Answer short questions on my phone first" (saves the AI for the jobs that need it). */
export const pocketFirst = () => ls.get(PREF) === "1";
export const setPocketFirst = (on) => (on ? ls.set(PREF, "1") : ls.del(PREF));

let statusP = null;
/** { on, ready, bytes, updated, label } from the server; falls back to what this phone already has when offline. */
export async function pocketStatus() {
  try { return await (statusP ||= api.get("/api/pocket/status").finally(() => setTimeout(() => { statusP = null; }, 60_000))); }
  catch { statusP = null; return { on: pocketInstalled(), ready: pocketInstalled(), offline: true }; }
}

let engine = null, loading = null, idle = null;
const modelUrl = (updated, id = "big") => new URL(`${MODEL}/${id === "small" ? "small/" : ""}${Number(updated) || 0}/model.gguf`, location.origin).href;
let lean = false; // after a crash the model is reloaded with a smaller working memory
async function boot(updated, { onProgress, allowOffline = true, id = "big" } = {}) {
  if (engine) { clearTimeout(idle); return engine; }
  return (loading ||= (async () => {
    const { Wllama } = await import(LIB);
    const w = new Wllama({ default: WASM }, { allowOffline, suppressNativeLog: true, parallelDownloads: 3 });
    await w.loadModelFromUrl(modelUrl(updated, id), { n_ctx: lean ? 512 : 1024, n_batch: lean ? 64 : 128, n_ubatch: lean ? 64 : 128, flash_attn: false, useCache: true, allowOffline, progressCallback: ({ loaded, total }) => onProgress?.(total ? loaded / total : 0, loaded, total) });
    engine = w; return w;
  })().catch((e) => { loading = null; throw e; }).finally(() => { loading = null; }));
}
const sleepLater = () => { clearTimeout(idle); idle = setTimeout(async () => { const w = engine; engine = null; try { await w?.exit(); } catch { /* gone */ } }, 180_000); }; // frees the phone's memory after 3 idle minutes

/** Downloads the model to this phone (once). onProgress(fraction, loaded, total). Needs a connection. */
export async function pocketDownload(onProgress, id = "big") {
  const s = await api.get("/api/pocket/status");
  if (!s.on) throw new Error("Pocket Simrah isn't switched on for your account.");
  id = id === "small" ? "small" : "big";
  const m = s.models?.[id] || (id === "big" ? s : null);
  if (!m?.ready) throw new Error("That pocket model isn't on the server yet. Ask your administrator to download it (Administration → Jobs and data → Pocket Simrah).");
  if (!pocketPossible()) throw new Error("This phone can't run Pocket Simrah (it needs a newer browser or more memory).");
  if (pocketInstalled() && pocketChosen() !== id) await pocketRemove(); // switching size: free the other copy
  await boot(m.updated, { onProgress, allowOffline: false, id });
  ls.set(FLAG, JSON.stringify({ id, updated: m.updated, bytes: m.bytes, at: Date.now() }));
  sleepLater();
  return true;
}
/** Removes the model from this phone. */
export async function pocketRemove() {
  clearTimeout(idle); const w = engine; engine = null; try { await w?.exit(); } catch { /* gone */ }
  try { const { Wllama } = await import(LIB); const t = new Wllama({ default: WASM }, { suppressNativeLog: true }); await t.cacheManager.clear(); } catch { /* nothing cached */ }
  ls.del(FLAG);
}

export const POCKET_SYSTEM = [
  "You are Simrah, a small, friendly study helper on the person's phone.",
  "Reply in one to three short, plain sentences. Do not state names, dates, numbers or places unless they are in the question. If asked for facts, say: I will check that when the AI is available.",
].join("\n");

/**
 * One short answer on the phone. history: [{ role, content }] (the last few turns). onToken(textSoFar) streams it.
 * → the answer text. Throws if the model can't be loaded (then the chat falls back to the AI, or waits for a connection).
 */
async function askOnce(prompt, { history = [], onToken, signal, maxTokens = 140, system = POCKET_SYSTEM } = {}) {
  const flag = (() => { try { return JSON.parse(ls.get(FLAG) || "null"); } catch { return null; } })();
  if (!flag) throw new Error("Pocket Simrah isn't on this phone yet.");
  const w = await boot(flag.updated, { id: flag.id });
  const messages = [{ role: "system", content: system }, ...history.slice(-2).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 600) })), { role: "user", content: String(prompt).slice(0, 1500) }];
  let text = "";
  const clean = (t) => String(t || "").replace(/<\|[^|]*\|>/g, "").trim();
  try {
    try {
      const stream = await w.createChatCompletion({ messages, max_tokens: maxTokens, temperature: 0.4, top_p: 0.9, top_k: 40, stream: true, abortSignal: signal });
      for await (const chunk of stream) { const d = chunk?.choices?.[0]?.delta?.content; if (d) { text += d; onToken?.(clean(text)); } }
    } catch (e) { if (signal?.aborted) throw e; text = ""; /* v2.63 fall back to a hand-made prompt (the model's own chat format) below */ }
    if (!clean(text)) {
      const prompt = `${messages.map((m) => `<|im_start|>${m.role}\n${m.content}<|im_end|>\n`).join("")}<|im_start|>assistant\n`;
      const stream = await w.createCompletion({ prompt, max_tokens: maxTokens, temperature: 0.4, top_p: 0.9, top_k: 40, stream: true, abortSignal: signal });
      for await (const chunk of stream) { const d = chunk?.choices?.[0]?.text; if (d) { text += d; onToken?.(clean(text).split("<|im_start|>")[0]); } }
    }
  } finally { sleepLater(); }
  text = clean(text.split("<|im_start|>")[0]);
  if (!text) throw new Error("The pocket model gave no answer.");
  return text;
}

const crashed = (e) => /crash|reload the module|out of memory|memory access|unreachable|abort/i.test(String(e?.message || e || ""));
export async function pocketAsk(prompt, opts = {}) {
  try { return await askOnce(prompt, opts); }
  catch (e) {
    if (opts.signal?.aborted || !crashed(e) || lean) throw e;
    // the WebAssembly engine died (usually out of memory on a small phone): start it again with a smaller working memory, once
    lean = true; clearTimeout(idle); const w = engine; engine = null; try { await w?.exit(); } catch { /* already gone */ }
    return askOnce(prompt, opts);
  }
}

const why = (e) => { const m = e?.message || (typeof e === "string" ? e : ""); return String(m || e?.name || "unknown error").slice(0, 240); };
/** A check the learner can run: loads the model from this phone's saved copy, asks one tiny question, reports the stage that failed. */
export async function pocketTest(onStage = () => {}) {
  const t0 = Date.now(); let stage = "starting";
  try {
    const flag = (() => { try { return JSON.parse(ls.get(FLAG) || "null"); } catch { return null; } })();
    if (!flag) { stage = "checking the download"; throw new Error("The model isn't saved on this phone."); }
    stage = "loading the model into memory"; onStage("Loading the model… (the first time can take up to a minute)");
    await boot(flag.updated, { id: flag.id });
    const loaded = Date.now();
    stage = "asking a question"; onStage("Asking it a question…");
    const text = await pocketAsk("Say hello in one short sentence.", { maxTokens: 40 });
    return { ok: true, text, loadMs: loaded - t0, askMs: Date.now() - loaded };
  } catch (e) { return { ok: false, stage, error: why(e), ms: Date.now() - t0, secure: !!globalThis.isSecureContext, worker: typeof Worker === "function", memory: navigator.deviceMemory || null }; }
}
