// Short lived, user scoped RPC between SIMCODE in the browser and the Coding Agent on the server.
import { randomUUID } from "node:crypto";

const queues = new Map();
const forUser = (id) => { let q = queues.get(id); if (!q) queues.set(id, q = []); return q; };
export function hasSimcodeWork(userId) { return (queues.get(userId)?.length || 0) > 0; }
export function takeSimcodeWork(userId) { const job = queues.get(userId)?.find((x) => !x.claimed); if (job) job.claimed = true; return job || null; }
export function finishSimcodeWork(userId, id, result) {
  const q = queues.get(userId), i = q?.findIndex((x) => x.id === id) ?? -1;
  if (i < 0) return false;
  const job = q.splice(i, 1)[0]; clearTimeout(job.timer); job.resolve(result); return true;
}
export function requestSimcode(userId, input, { signal, timeoutMs = 90_000 } = {}) {
  if (signal?.aborted) return Promise.reject(new Error("Coding Agent stopped."));
  const action = String(input?.action || "inspect");
  if (!["template", "learn", "skills", "forget", "open", "inspect", "ls", "read", "glob", "grep", "edit", "multi_edit", "write", "delete", "rename", "todo", "diff", "undo", "init", "run", "test", "python", "sql"].includes(action)) return Promise.reject(new Error("That SIMCODE action is not supported."));
  if (String(input?.code ?? "").length > 40_000) return Promise.reject(new Error("That file is too long for one call. Write a smaller part first, then add the rest with edit."));
  const str = (v, n) => String(v ?? "").slice(0, n), pair = (e) => ({ old: str(e?.old, 40_000), new: str(e?.new, 40_000), all: e?.all === true });
  input = { action, file: str(input?.file, 200), code: str(input?.code, 40_000), language: ["python", "sql", "javascript", "html"].includes(input?.language) ? input.language : "", run: input?.run === true,
    ...pair(input), edits: (Array.isArray(input?.edits) ? input.edits : []).slice(0, 20).map(pair), pattern: str(input?.pattern, 200), name: str(input?.name, 40), title: str(input?.title, 80), text: str(input?.text, 1500), to: str(input?.to, 200), offset: Number(input?.offset) || 0, limit: Number(input?.limit) || 0,
    ...(Array.isArray(input?.todos) ? { todos: input.todos.slice(0, 30).map((t) => ({ text: str(t?.text ?? t, 200), status: str(t?.status, 20) })) } : {}) };
  return new Promise((resolve, reject) => {
    const job = { id: randomUUID(), input, resolve, reject, timer: null };
    const q = forUser(userId); if (q.length >= 4) return reject(new Error("SIMCODE already has several agent tasks queued. Finish one before adding another."));
    job.timer = setTimeout(() => { const i = q.indexOf(job); if (i >= 0) q.splice(i, 1); reject(new Error("SIMCODE did not respond. Keep this chat open while the Coding Agent works, then try again.")); }, timeoutMs);
    const abort = () => { const i = q.indexOf(job); if (i >= 0) q.splice(i, 1); clearTimeout(job.timer); reject(new Error("Coding Agent stopped.")); };
    signal?.addEventListener("abort", abort, { once: true });
    job.resolve = (v) => { signal?.removeEventListener("abort", abort); resolve(v); };
    q.push(job);
  });
}
