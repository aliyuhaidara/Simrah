// v2.35 Simrah Docs: page detection off the main thread, so the camera preview never stutters.
import { detectPage } from "./detect.js";
self.onmessage = (e) => {
  const { id, buf, w, h } = e.data;
  try { self.postMessage({ id, ...detectPage(new Uint8ClampedArray(buf), w, h) }); }
  catch (err) { self.postMessage({ id, quad: null, sharp: 0, error: String(err?.message || err) }); }
};
