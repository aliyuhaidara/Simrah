// v2.68 Own image server: pictures from an image AI you host yourself (a rented GPU running LocalAI, ComfyUI-API
// bridges, Stable Diffusion WebUI Forge or AUTOMATIC1111), so Image Studio no longer depends on a paid image API.
//
// Two kinds of server are understood:
//   "openai": OpenAI-compatible POST {url}/images/generations (and /images/edits): LocalAI, many gateways.
//   "a1111":  Stable Diffusion WebUI (AUTOMATIC1111 / Forge) API: POST {url}/sdapi/v1/txt2img and /img2img.
// Settings come from Administration → Keys & services → Own AI server (read from process.env at call time, so a save
// applies at once). An image from this server costs the GPU rent, not a per-image bill: OWN_IMAGE_USD is only an
// estimate for the usage report (0 = counted as ₦0).

const env = (k, d = "") => String(process.env[k] ?? d).trim();
const SIZES = new Set(["512x512", "768x768", "1024x1024", "1024x768", "768x1024"]);

export function ownImageSettings() {
  const size = SIZES.has(env("OWN_IMAGE_SIZE")) ? env("OWN_IMAGE_SIZE") : "1024x1024";
  return {
    on: env("OWN_IMAGES") === "1",
    url: env("OWN_IMAGE_URL").replace(/\/+$/, ""),
    key: env("OWN_IMAGE_KEY"),
    kind: env("OWN_IMAGE_KIND") === "a1111" ? "a1111" : "openai",
    model: env("OWN_IMAGE_MODEL") || (env("OWN_IMAGE_KIND") === "a1111" ? "" : "flux.1-schnell"),
    size,
    steps: Math.max(1, Math.min(60, Number(env("OWN_IMAGE_STEPS")) || 4)),
    timeoutMs: Math.max(20, Math.min(600, Number(env("OWN_IMAGE_TIMEOUT_S")) || 180)) * 1000,
    usd: Math.max(0, Number(env("OWN_IMAGE_USD")) || 0),
    parallel: Math.max(1, Math.min(8, Number(env("OWN_IMAGE_PARALLEL")) || 1)),
  };
}

// v2.68.1 a small server (an old laptop) draws one picture at a time: while it is busy, Image Studio uses the paid
// fallback if there is one, or asks the person to try again in a minute.
let drawing = 0;
export const ownImageBusy = () => drawing >= ownImageSettings().parallel;

export const ownImagesEnabled = () => { const s = ownImageSettings(); return s.on && !!s.url; };
export const ownImageModel = () => { const s = ownImageSettings(); return `own:${s.model || s.kind}`; };

/** Only https, or http to this same machine (a server on 127.0.0.1 behind the app). */
export function ownUrlProblem(v) {
  if (!v) return true;
  try {
    const u = new URL(v);
    if (u.protocol === "https:") return true;
    if (u.protocol === "http:" && /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(u.hostname)) return true;
    return "Use an https address (http is allowed only for a server on this same machine: 127.0.0.1).";
  } catch { return "Enter a full address, e.g. https://gpu.example.com/v1"; }
}

const mimeOf = (b) => (b.subarray(0, 4).toString("ascii") === "RIFF" ? "image/webp"
  : b.subarray(0, 4).equals(Buffer.from([137, 80, 78, 71])) ? "image/png"
  : b.subarray(0, 2).equals(Buffer.from([255, 216])) ? "image/jpeg" : null);

function asDataUrl(b64) {
  const clean = String(b64 || "").replace(/^data:image\/[a-z]+;base64,/, "");
  if (!clean || clean.length > 16_000_000 || !/^[A-Za-z0-9+/=]+$/.test(clean)) throw new Error("The image server returned no usable image.");
  const mime = mimeOf(Buffer.from(clean.slice(0, 64), "base64"));
  if (!mime) throw new Error("The image server returned something that is not a PNG, JPEG or WebP picture.");
  return `data:${mime};base64,${clean}`;
}

async function call(s, path, body, fetcher) {
  const res = await fetcher(s.url + path, {
    method: "POST",
    headers: { "content-type": "application/json", ...(s.key ? { authorization: `Bearer ${s.key}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(s.timeoutMs),
  });
  const raw = await res.text();
  let data = null; try { data = JSON.parse(raw); } catch { /* not JSON */ }
  if (!res.ok) throw new Error(data?.error?.message || data?.detail || data?.error || `The image server answered HTTP ${res.status}.`);
  if (!data) throw new Error("The image server's answer was not JSON. Check the address ends where its API starts (for LocalAI: …/v1).");
  return data;
}

/**
 * One picture from the own server: returns a data: URL. `image` ({ dataUrl }) turns it into an edit of that picture.
 * LocalAI may answer with a link instead of the picture itself; a link on the same server is fetched.
 */
export async function ownImage(args, fetcher = fetch) {
  drawing++;
  try { return await drawOwn(args, fetcher); } finally { drawing--; }
}

async function drawOwn({ prompt, image = null }, fetcher) {
  const s = ownImageSettings();
  if (!s.url) throw new Error("Add the own image server's address first.");
  const [w, hgt] = s.size.split("x").map(Number);
  if (s.kind === "a1111") {
    const body = { prompt, steps: s.steps, width: w, height: hgt, cfg_scale: s.steps <= 8 ? 1.5 : 6, sampler_name: "Euler", batch_size: 1, ...(s.model ? { override_settings: { sd_model_checkpoint: s.model } } : {}) };
    const out = image
      ? await call(s, "/sdapi/v1/img2img", { ...body, init_images: [String(image.dataUrl).replace(/^data:[^,]+,/, "")], denoising_strength: 0.55 }, fetcher)
      : await call(s, "/sdapi/v1/txt2img", body, fetcher);
    return asDataUrl(out?.images?.[0]);
  }
  const out = await call(s, image ? "/images/edits" : "/images/generations", {
    model: s.model, prompt, n: 1, size: s.size, response_format: "b64_json", step: s.steps,
    ...(image ? { image: image.dataUrl, images: [{ image_url: image.dataUrl }] } : {}),
  }, fetcher);
  const item = out?.data?.[0] || {};
  if (item.b64_json) return asDataUrl(item.b64_json);
  if (item.url) {
    const link = new URL(item.url, s.url);
    if (link.origin !== new URL(s.url).origin) throw new Error("The image server linked to a picture on another site; it was not fetched.");
    const r = await fetcher(link.href, { headers: s.key ? { authorization: `Bearer ${s.key}` } : {}, signal: AbortSignal.timeout(60_000) });
    if (!r.ok) throw new Error(`The image server's picture link answered HTTP ${r.status}.`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 12_000_000) throw new Error("The picture is too large.");
    return asDataUrl(buf.toString("base64"));
  }
  throw new Error("The image server returned no picture.");
}

/** Administration → Keys & services → Own AI server → Test: is it reachable, and (optionally) a real small picture. */
export async function ownImageCheck({ draw = true } = {}, fetcher = fetch) {
  const s = ownImageSettings();
  if (!s.url) return { ok: false, message: "Add the own image server's address (and switch it on) first." };
  const bad = ownUrlProblem(s.url);
  if (bad !== true) return { ok: false, message: bad };
  const t0 = Date.now();
  try {
    if (!draw) return { ok: true, message: "Address looks right." };
    const pic = await ownImage({ prompt: "a small red apple on a white table, simple photo" }, fetcher);
    const kb = Math.round((pic.length * 3) / 4 / 1024);
    return { ok: true, message: `The server drew a test picture (${kb} KB) in ${((Date.now() - t0) / 1000).toFixed(1)} s.${s.on ? " Image Studio uses it now." : " Switch it on to use it in Image Studio."}`, image: pic };
  } catch (e) {
    const why = e?.name === "TimeoutError" ? `no answer within ${s.timeoutMs / 1000} s (a server without a GPU can be this slow; raise the time limit or use a GPU)` : String(e.message || e).slice(0, 240);
    return { ok: false, message: `The own image server did not draw a picture: ${why}` };
  }
}

// v2.68 Own video server: short clips (a few seconds) from a model you host, e.g. Wan 2.2 TI2V-5B on a 24 GB GPU,
// behind LocalAI's POST /video or any server that answers a JSON {model, prompt} with the clip. Kept limited by the
// existing per-person and per-day video allowances (Administration → AI video) and one clip at a time.
export function ownVideoSettings() {
  return {
    on: env("OWN_VIDEOS") === "1",
    url: env("OWN_VIDEO_URL").replace(/\/+$/, ""),
    key: env("OWN_VIDEO_KEY") || env("OWN_IMAGE_KEY"),
    model: env("OWN_VIDEO_MODEL") || "wan2.2-ti2v-5b",
    seconds: Math.max(1, Math.min(10, Number(env("OWN_VIDEO_SECONDS")) || 5)),
    timeoutMs: Math.max(60, Math.min(1800, Number(env("OWN_VIDEO_TIMEOUT_S")) || 900)) * 1000,
  };
}
export const ownVideoEnabled = () => { const s = ownVideoSettings(); return s.on && !!s.url; };

const isMp4 = (b) => b.length > 12 && b.subarray(4, 8).toString("ascii") === "ftyp";
const isWebm = (b) => b.length > 4 && b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));

/** One short clip from the own server, as a Buffer (MP4 or WebM). Accepts a raw video answer, base64 or a same-server link. */
export async function ownVideo({ prompt, aspect = "16:9" }, fetcher = fetch) {
  const s = ownVideoSettings();
  if (!s.url) throw new Error("Add the own video server's address first.");
  const [width, height] = aspect === "9:16" ? [480, 832] : [832, 480];
  const auth = s.key ? { authorization: `Bearer ${s.key}` } : {};
  const res = await fetcher(s.url, { method: "POST", headers: { "content-type": "application/json", ...auth },
    body: JSON.stringify({ model: s.model, prompt, width, height, seconds: s.seconds, num_frames: s.seconds * 16 + 1, fps: 16, response_format: "b64_json" }),
    signal: AbortSignal.timeout(s.timeoutMs) });
  const buf = Buffer.from(await res.arrayBuffer());
  if (!res.ok) { let m = ""; try { const j = JSON.parse(buf.toString()); m = j?.error?.message || j?.error || j?.detail || ""; } catch { /* not JSON */ } throw new Error(m || `The video server answered HTTP ${res.status}.`); }
  if (isMp4(buf) || isWebm(buf)) return buf;
  let j; try { j = JSON.parse(buf.toString()); } catch { throw new Error("The video server's answer was neither a video nor JSON."); }
  const item = j?.data?.[0] || j || {};
  const b64 = item.b64_json || item.video || item.b64;
  if (typeof b64 === "string" && /^[A-Za-z0-9+/=\s]+$/.test(b64.slice(0, 200))) {
    const out = Buffer.from(b64, "base64");
    if (isMp4(out) || isWebm(out)) return out;
  }
  const link = item.url || item.video_url;
  if (link) {
    const u = new URL(link, s.url);
    if (u.origin !== new URL(s.url).origin) throw new Error("The video server linked to a clip on another site; it was not fetched.");
    const r = await fetcher(u.href, { headers: auth, signal: AbortSignal.timeout(120_000) });
    const out = Buffer.from(await r.arrayBuffer());
    if (r.ok && (isMp4(out) || isWebm(out)) && out.length < 200_000_000) return out;
    throw new Error(`The clip link answered HTTP ${r.status} without a video.`);
  }
  throw new Error("The video server returned no clip.");
}
