// v2.91 Simrah Docs: straightening and cleaning pages off the main thread, one at a time, so the camera and the page
// editor never freeze while a page is being made.
import { runJob } from "./pipeline.js";
let line = Promise.resolve();
self.onmessage = (e) => {
  const { id, op, data } = e.data;
  line = line.then(async () => {
    try { self.postMessage({ id, out: await runJob(op, data) }); }
    catch (err) { self.postMessage({ id, error: String(err?.message || err) }); }
  });
};
self.postMessage({ ready: true });
