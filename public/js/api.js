import { keep, offlineAnswer } from "./offline.js";
import { shell } from "./native.js"; // v1.41 which phone app this is, for the stores' rule on selling plans
import { countData, countRequest } from "./datameter.js";
import { kindFor } from "./busyKind.js";
import { portion, sent } from "./netPulse.js"; // v2.99 a pressed button shows its request under way (craft.js)

export class ApiError extends Error {
  constructor(status, message, data = null) {
    super(message);
    this.status = status;
    // What kind of limit stopped this, when one did: quota = "courses" | "solves" (weekly allowance), budget = the AI budget.
    this.quota = data?.quota || null;
    this.budget = !!data?.budget;
    this.extra = data; this.pass = data?.pass || null; // v2.97 "auto" or the environment whose pass carries on from here
  }
}

const OFFLINE_GET = "This page isn't on your phone yet. Connect once and choose Get everything ready in My data and offline, and it opens with no internet.";
const OFFLINE_DO = "You're offline, and this needs a connection. Try again when you're back online.";

/** v2.97 anything that needs a pass opens the same sheet (main.js listens); the store apps can't sell, so they only say it. */
function offerPass(data) { if (data?.pass && !shell) window.dispatchEvent(new CustomEvent("simrah:pass", { detail: data.error })); }

async function request(method, path, body, opts = {}) {
  // v2.43 a job that takes a while shows Simrah's full-screen "working" animation (simrahBusy.js), the same everywhere.
  if (!opts.quiet && !opts.pulsed) { const over = sent(); try { const r = await request(method, path, body, { ...opts, pulsed: true }); over(true); return r; } catch (e) { over(false); throw e; } }
  const kind = opts.quiet || /^\/chat\b/.test(location.pathname) || document.body?.classList.contains("ch-on") ? null : opts.busy?.kind || kindFor(method, path);
  if (!kind) return send(method, path, body, opts);
  let b = null, off = false;
  const t = setTimeout(() => import("./simrahBusy.js").then((m) => { if (!off) b = m.busy({ kind, title: opts.busy?.title, engine: opts.busy?.engine, delay: 0 }); }).catch(() => {}), 900);
  try { return await send(method, path, body, opts); } finally { off = true; clearTimeout(t); b?.done(); }
}

async function send(method, path, body, opts = {}) {
  let res;
  const payload = body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body);
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: { ...(body !== undefined && !(body instanceof Blob) ? { "content-type": "application/json" } : opts.headers), ...(shell ? { "x-simrah-shell": shell } : {}), ...(method !== "GET" ? { "x-can-wait": "1" } : {}) },
      body: payload,
      signal: opts.signal,
    });
  } catch {
    // No connection: answer from what is saved on this device where that is possible (see offline.js).
    const saved = opts.noOffline ? undefined : await offlineAnswer(method, path, body).catch(() => undefined);
    if (saved !== undefined) return saved;
    throw new ApiError(0, method === "GET" ? OFFLINE_GET : OFFLINE_DO);
  }
  // v1.28 the data meter: the service worker counts what it fetches; what goes past it is counted here.
  if (method !== "GET" || !navigator.serviceWorker?.controller) countRequest(path, payload ? payload.size ?? payload.length : 0, res);
  // v2.45.3 the live version and the last forced update ride on every answer (main.js reloads once if needed)
  { const ra = res.headers.get("x-refresh-at"), av = res.headers.get("x-app-version"); if (ra || av) { try { window.dispatchEvent(new CustomEvent("simrah:server", { detail: { refreshAt: ra || null, version: av || "" } })); } catch { /* old browser */ } } }
  let data = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
  // v2.49 a long job was handed off (the server kept working): collect the answer when it is ready.
  if (res.status === 202 && data?.handoff) return collectHandoff(data, opts);
  if (!res.ok) {
    if (res.status === 503 && data?.maintenance) window.dispatchEvent(new CustomEvent("maintenance", { detail: data.error }));
    if (res.status === 401 && !path.startsWith("/api/auth")) window.dispatchEvent(new CustomEvent("signedout"));
    if ((method !== "GET" || data?.schoolTime) && !opts.quiet) offerPass(data);
    throw new ApiError(res.status, data?.error || `Request failed (${res.status})`, data);
  }
  if (method === "GET" && data && !opts.noOffline && !navigator.serviceWorker?.controller) keep(path, data);
  // The service worker marks answers it served from the saved copy, so screens can say "saved copy".
  if (data && typeof data === "object" && !Array.isArray(data) && res.headers.get("x-offline-copy")) Object.defineProperty(data, "offlineCopy", { value: true, enumerable: false });
  return data;
}

/** Polls for a handed-off answer (src/handoff.js) until it is ready, up to 20 minutes. */
async function collectHandoff(ticket, opts = {}) {
  const until = Date.now() + 20 * 60_000;
  let wait = ticket.wait || 2500, misses = 0;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, wait));
    if (opts.signal?.aborted) throw new ApiError(0, "Stopped.");
    let res;
    try { res = await fetch(`/api/handoff/${ticket.handoff}`, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: "{}" }); }
    catch { if (++misses > 20) throw new ApiError(0, OFFLINE_DO); wait = 5000; continue; } // a short loss of signal: keep trying
    misses = 0;
    const data = res.headers.get("content-type")?.includes("json") ? await res.json().catch(() => null) : null;
    if (res.status === 202 && data?.pending) { wait = Math.min(6000, (data.wait || 3000)); continue; }
    if (!res.ok) {
      if (res.status === 401) window.dispatchEvent(new CustomEvent("signedout"));
      offerPass(data);
    throw new ApiError(res.status, data?.error || `Request failed (${res.status})`, data);
    }
    return data;
  }
  throw new ApiError(504, "This is taking far longer than it should. Please try again.");
}

export const api = {
  get: (p, o) => request("GET", p, undefined, o),
  post: (p, b = {}, o) => request("POST", p, b, o),
  patch: (p, b) => request("PATCH", p, b),
  put: (p, b, o) => request("PUT", p, b, o),
  del: (p, b) => request("DELETE", p, b),
  // v2.22 Research (and Administration → Research) called api.delete, which didn't exist, so every delete there failed.
  delete: (p, b) => request("DELETE", p, b),
  /** Uploads one file with progress via XHR (fetch has no upload progress). */
  upload(path, file, onProgress) {
    const over = sent();
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", path);
      xhr.setRequestHeader("content-type", "application/octet-stream");
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) { portion(e.loaded / e.total); onProgress?.(e.loaded / e.total); } };
      xhr.onload = () => {
        countData(file.size + (xhr.responseText?.length || 0), 0, { uploads: file.size + (xhr.responseText?.length || 0) });
        let data = null;
        try { data = JSON.parse(xhr.responseText); } catch { /* ignore */ }
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new ApiError(xhr.status, data?.error || "Upload failed.", data));
      };
      xhr.onerror = () => reject(new ApiError(0, "Upload failed — check your connection."));
      xhr.send(file);
    }).then((r) => { over(true); return r; }, (e) => { over(false); throw e; });
  },
};
