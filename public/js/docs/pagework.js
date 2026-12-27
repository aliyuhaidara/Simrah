// v2.91 Hands page jobs (pipeline.js) to a background worker. A phone whose browser can't draw in a worker does the same
// work on the page instead, and a job the worker fails or loses is done there too, so a scan is never dropped.
let worker = null, up = null, seq = 0, idle = 0;
const jobs = new Map();
const can = () => typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" && typeof createImageBitmap === "function" && (() => { try { return !!new OffscreenCanvas(1, 1).getContext("2d") && "convertToBlob" in OffscreenCanvas.prototype; } catch { return false; } })();
let off = false;

function start() {
  if (off || !can()) return Promise.resolve(null);
  if (up) return up;
  up = new Promise((ok) => {
    const give = (w) => { clearTimeout(t); ok(w); }, t = setTimeout(() => { off = true; stop(); ok(null); }, 12000);
    try {
      worker = new Worker(new URL("./page-worker.js", import.meta.url), { type: "module" });
      worker.onmessage = (e) => {
        if (e.data.ready) return give(worker);
        const j = jobs.get(e.data.id); jobs.delete(e.data.id); rest();
        if (j) e.data.error ? j.no(new Error(e.data.error)) : j.ok(e.data.out);
      };
      worker.onerror = () => { off = true; stop(); give(null); };
    } catch { off = true; give(null); }
  });
  return up;
}
function stop() { const w = worker; worker = up = null; try { w?.terminate(); } catch { /* gone */ } for (const j of jobs.values()) j.no(new Error("stopped")); jobs.clear(); }
// The worker is let go a minute after its last job, giving its memory back to the phone.
function rest() { clearTimeout(idle); if (!jobs.size) idle = setTimeout(() => { if (!jobs.size) stop(); }, 60000); }

/** Gets the worker ready before it is needed. */
export const warmPages = () => { start().then(rest); };
/** Runs a job. `data.source` may be a Blob, a canvas or an ImageBitmap (it stays usable if the worker fails). */
export async function pageJob(op, data) {
  const w = await start();
  if (w) {
    try {
      return await new Promise((ok, no) => {
        const id = ++seq, t = setTimeout(() => { if (jobs.delete(id)) { no(new Error("slow")); } }, 60000 + jobs.size * 15000);
        clearTimeout(idle); jobs.set(id, { ok: (v) => { clearTimeout(t); ok(v); }, no: (e) => { clearTimeout(t); no(e); } });
        w.postMessage({ id, op, data });
      });
    } catch { /* done on the page instead */ }
  }
  const { runJob } = await import("./pipeline.js"); return runJob(op, data);
}
