import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";

/*
 * v1.42 safe start: every change made from the app to the app itself (an update, a code edit, a server setting, a
 * package) first records how things were, in DATA_DIR/safe/restore.json. When the app then fails to start, or
 * crashes three starts in a row before it has run for 30 seconds, server.js puts all of it back and starts the last
 * working version, so a bad change never needs the hosting panel to fix. Once the app has run well for 30 seconds
 * the record is cleared. Only Node's own modules here: this runs before the app is loaded.
 */
const ROOT = resolve(import.meta.dirname, "..");
const dirOf = (dataDir) => resolve(dataDir, "safe");
const read = (file, fallback) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return fallback; } };
function write(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(data));
  renameSync(tmp, file);
}
const restoreFile = (dataDir) => resolve(dirOf(dataDir), "restore.json");
const bootFile = (dataDir) => resolve(dirOf(dataDir), "boot.json");
const inside = (base, rel) => { const t = resolve(base, rel); if (!t.startsWith(resolve(base) + sep)) throw new Error(`Refused: ${rel}`); return t; };

/**
 * Remembers how a file is now (or that it doesn't exist), before it is changed. Only the first change since the last
 * good start is kept, so going back always reaches the version that last worked. `base` "data" = a data-folder file.
 */
export function protect(dataDir, rel, { label = "", base = "app" } = {}) {
  const file = restoreFile(dataDir);
  const r = read(file, null) || { created: new Date().toISOString(), labels: [], files: {}, data: {} };
  const bucket = base === "data" ? (r.data ||= {}) : r.files;
  if (!(rel in bucket)) {
    const target = inside(base === "data" ? dataDir : ROOT, rel);
    bucket[rel] = existsSync(target) ? readFileSync(target).toString("base64") : null;
  }
  if (label && !r.labels.includes(label)) r.labels = [...r.labels, label].slice(-20);
  write(file, r);
}

/** What a failed start would undo, and what happened last time (for Administration → Developer). */
export function safeState(dataDir) {
  const r = read(restoreFile(dataDir), null);
  const b = read(bootFile(dataDir), {});
  return { waiting: r ? { since: r.created, labels: r.labels, files: Object.keys(r.files).length + Object.keys(r.data || {}).length } : null, lastRevert: b.lastRevert || null };
}

/** v1.65.2 an administrator closes the "put back by itself" notice (what happened stays in the server log). */
export function dismissRevert(dataDir) {
  const b = read(bootFile(dataDir), {});
  if (b.lastRevert) { delete b.lastRevert; write(bootFile(dataDir), b); }
  return true;
}

/** Puts every remembered file back. */
export function revert(dataDir, error = "") {
  const r = read(restoreFile(dataDir), null);
  if (!r) return false;
  for (const [base, bucket] of [[ROOT, r.files], [dataDir, r.data || {}]]) {
    for (const [rel, b64] of Object.entries(bucket)) {
      try {
        const target = inside(base, rel);
        if (b64 === null) rmSync(target, { force: true });
        else { mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, Buffer.from(b64, "base64")); }
      } catch (e) { console.error("[safe start] couldn't put back", rel, e.message); }
    }
  }
  rmSync(restoreFile(dataDir), { force: true });
  write(bootFile(dataDir), { attempts: 0, lastRevert: { at: new Date().toISOString(), labels: r.labels, since: r.created, error: String(error).slice(0, 2000) } });
  console.error(`[safe start] the app didn't start after: ${r.labels.join("; ") || "a change"}. Put back how it was.`);
  return true;
}

/** Called once at each start, before the app loads: counts starts that haven't proved themselves yet. */
export function beforeStart(dataDir) {
  if (!existsSync(restoreFile(dataDir))) return;
  const b = read(bootFile(dataDir), {});
  const attempts = (b.attempts || 0) + 1;
  if (attempts > 3) return revert(dataDir, "The app stopped three times in a row just after starting.");
  write(bootFile(dataDir), { ...b, attempts });
}

/** The app has run well for 30 seconds: changes made before this start are now the version to go back to. */
export function markGood(dataDir, startedAt) {
  const r = read(restoreFile(dataDir), null);
  const b = read(bootFile(dataDir), {});
  if (r && Date.parse(r.created) < startedAt) rmSync(restoreFile(dataDir), { force: true });
  if (b.attempts) write(bootFile(dataDir), { ...b, attempts: 0 });
}
