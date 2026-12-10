// v2.62 Pocket Simrah: a small language model (SmolLM2 360M, Apache-2.0) that runs ON THE LEARNER'S PHONE, in the browser,
// with no GPU and no AI request. The server's only jobs are to keep the model file and hand it out (with byte ranges, so
// a cut-off download can continue). The administrator downloads the file once from the app (or puts a .gguf in the data
// folder by hand); learners who choose to download it can then use it with no connection.
import { createWriteStream, existsSync, mkdirSync, openSync, readSync, closeSync, renameSync, rmSync, statSync } from "node:fs";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { resolve } from "node:path";
import { config } from "./config.js";

export const POCKET_MODEL = {
  label: "SmolLM2 360M (Q8)", licence: "Apache-2.0",
  url: process.env.POCKET_MODEL_URL || "https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct-GGUF/resolve/main/smollm2-360m-instruct-q8_0.gguf",
  minBytes: 50 * 1024 * 1024, // anything smaller is not a language model worth serving (and is probably an error page)
};
/** v2.63.5 two sizes: the learner picks the one that suits their phone. "big" keeps the original file name, so phones that already have it keep working. */
export const POCKET_MODELS = {
  big: { id: "big", ...POCKET_MODEL, file: "model.gguf", mb: 386, name: "Smarter" },
  small: { id: "small", label: "SmolLM2 135M (Q8)", licence: "Apache-2.0", file: "model-small.gguf", mb: 145, name: "Lighter and faster", minBytes: 40 * 1024 * 1024,
    url: process.env.POCKET_SMALL_MODEL_URL || "https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q8_0.gguf" },
};
export const modelOf = (id) => POCKET_MODELS[id] || POCKET_MODELS.big;
export const pocketDir = () => resolve(config.dataDir, "pocket");
export const pocketFileFor = (id) => resolve(pocketDir(), modelOf(id).file);
export const pocketFile = () => pocketFileFor("big");

/** A GGUF file starts with the four letters GGUF. */
export function isGguf(path) {
  try { const fd = openSync(path, "r"); try { const b = Buffer.alloc(4); readSync(fd, b, 0, 4, 0); return b.toString("latin1") === "GGUF"; } finally { closeSync(fd); } } catch { return false; }
}

let install = { state: "idle" };
export const installState = () => ({ ...install });

function oneStatus(id) {
  const m = modelOf(id), f = pocketFileFor(id); let bytes = 0, updated = 0;
  try { const st = statSync(f); if (st.isFile()) { bytes = st.size; updated = Math.floor(st.mtimeMs); } } catch { /* not downloaded yet */ }
  return { id: m.id, ready: bytes >= m.minBytes && isGguf(f), bytes, updated, label: m.label, licence: m.licence, mb: m.mb, name: m.name };
}
/** The "big" model's fields stay at the top (older phones read those); every model is under `models`. */
export function pocketStatus() {
  const models = { big: oneStatus("big"), small: oneStatus("small") };
  return { ...models.big, models, install: installState() };
}

/** Only https downloads, from a real host name (not an address, not this machine). */
export function safeModelUrl(u) {
  let x; try { x = new URL(String(u)); } catch { throw new Error("That isn't a web address."); }
  if (x.protocol !== "https:") throw new Error("The model must be downloaded over https.");
  if (!/\.gguf(\?.*)?$/i.test(x.pathname + x.search) && !/\/resolve\//.test(x.pathname)) throw new Error("That address doesn't look like a .gguf model file.");
  if (!x.hostname.includes(".") || /^\d+\.\d+\.\d+\.\d+$/.test(x.hostname) || /^(localhost|.*\.local|.*\.internal)$/i.test(x.hostname) || x.hostname.startsWith("[")) throw new Error("Use the model's public web address.");
  return x.toString();
}

/** Downloads the model into the data folder in the background; progress is in installState(). */
export function installPocket({ url, model = "big" } = {}) {
  const M = modelOf(model), target = pocketFileFor(M.id);
  if (install.state === "running") return installState();
  const from = safeModelUrl(url || M.url);
  install = { state: "running", model: M.id, step: "Downloading the model…", got: 0, total: 0, startedAt: Date.now() };
  (async () => {
    mkdirSync(pocketDir(), { recursive: true });
    const tmp = `${target}.download`;
    try {
      const r = await fetch(from, { redirect: "follow", signal: AbortSignal.timeout(60 * 60_000) });
      if (!r.ok || !r.body) throw new Error(`The download failed (${r.status}).`);
      install.total = Number(r.headers.get("content-length")) || 0;
      const count = new Transform({ transform(chunk, _e, cb) { install.got += chunk.length; cb(null, chunk); } });
      await pipeline(Readable.fromWeb(r.body), count, createWriteStream(tmp));
      install.step = "Checking the file…";
      if (statSync(tmp).size < M.minBytes || !isGguf(tmp)) throw new Error("The file that arrived isn't a language model (.gguf). Check the address.");
      renameSync(tmp, target);
      install = { state: "done", model: M.id, step: "Ready.", got: install.got, total: install.total, finishedAt: Date.now() };
    } catch (e) {
      rmSync(tmp, { force: true });
      install = { state: "error", error: /ENOSPC|EDQUOT/.test(e.code || e.message) ? "The hosting account is out of disk space." : e.cause?.code ? `This server couldn't reach the download address (${e.cause.code}). Your host may block downloads; upload the .gguf file to the "pocket" folder in the data folder, named model.gguf.` : String(e.message || e).slice(0, 300) };
    }
  })();
  return installState();
}
export function removePocket(model = "big") { const f = pocketFileFor(model); rmSync(f, { force: true }); rmSync(`${f}.download`, { force: true }); install = { state: "idle" }; }
