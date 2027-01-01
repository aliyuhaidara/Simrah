// v4.0 Jobs the phone could not finish with no internet wait here instead of disappearing: the same outbox that
// carries offline-made changes (outboxSend.js) carries each job to Simrah when the connection is back — including
// with Simrah closed, where the browser allows background sync. One entry per job, never twice for the same words,
// and nothing is dropped in silence: a job the server turns down stays listed with its reason (Me → My data and offline).
const PATH = "/api/chat/work/stream";
const rand = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

/** The outbox entry for one unfinished job: the original request, kept whole, under the person's own session when it is sent. */
export const itemOf = (text, label = "") => ({
  id: rand(), kind: "chat-job", method: "POST", path: PATH,
  body: { messages: [{ role: "user", content: String(text || "").slice(0, 8000) }] },
  title: `Simrah job${label ? `: ${String(label).slice(0, 60)}` : ""}`,
  at: new Date().toISOString(),
});

/** Already waiting? The same job in the same words is not queued twice. */
export const sameJob = (it, text) => it?.kind === "chat-job" && it.path === PATH && it.body?.messages?.[0]?.content === String(text || "").slice(0, 8000) && !it.failed;

/** Queues the jobs that are still waiting for a connection. Returns the texts actually added. Never throws. */
export async function queueJobs(jobs) {
  try {
    if (!globalThis.indexedDB) return [];
    await import("../outboxSend.js");
    const box = globalThis.SimrahOutbox; if (!box?.put) return [];
    const old = await box.all().catch(() => []);
    const seen = new Set(old.filter((x) => x?.kind === "chat-job" && x.path === PATH && !x.failed).map((x) => x.body?.messages?.[0]?.content));
    const added = [];
    for (const j of jobs || []) {
      const t = String(j?.text || "").trim();
      if (!t) continue;
      const key = t.slice(0, 8000);
      if (seen.has(key)) continue; // also catches repeats within this same batch
      seen.add(key);
      await box.put(itemOf(t, j.label)); added.push(t);
    }
    if (added.length) navigator.serviceWorker?.ready.then((r) => r.sync?.register?.("simrah-outbox")).catch(() => {});
    return added;
  } catch { return []; }
}