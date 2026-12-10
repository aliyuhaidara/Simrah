import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createHash, randomUUID } from "node:crypto";
export class Fault extends Error { constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; } }
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value);
}
export const digest = value => createHash("sha256").update(canonical(value)).digest("hex");
export const uid = () => randomUUID();
export const now = () => Date.now();
export function openStore(path) {
  if (path !== ":memory:") mkdirSync(dirname(resolve(path)), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
  db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  const store = {
    db,
    get: (sql, ...args) => db.prepare(sql).get(...args),
    all: (sql, ...args) => db.prepare(sql).all(...args),
    run: (sql, ...args) => db.prepare(sql).run(...args),
    tx(fn) {
      db.exec("BEGIN IMMEDIATE");
      try { const out = fn(); if (out?.then) throw new Error("Async code cannot run inside a SQLite transaction."); db.exec("COMMIT"); return out; }
      catch (error) { db.exec("ROLLBACK"); throw error; }
    },
    audit(actor, action, target, reason, details = {}) {
      store.run("INSERT INTO v2_audit(actor,action,target,reason,details,at) VALUES(?,?,?,?,?,?)", actor, action, target, reason, JSON.stringify(details), now());
    },
    once(userId, opId, payload, fn) {
      if (typeof opId !== "string" || !/^[A-Za-z0-9_-]{16,100}$/.test(opId)) throw new Fault(400, "A stable Idempotency-Key is required.");
      return store.tx(() => {
        const hash = digest(payload), prior = store.get("SELECT * FROM v2_operations WHERE user_id=? AND op_id=?", userId, opId);
        if (prior) { if (prior.digest !== hash) throw new Fault(409, "Idempotency key reused for a different request."); return JSON.parse(prior.result); }
        const result = fn();
        store.run("INSERT INTO v2_operations VALUES(?,?,?,?,?)", userId, opId, hash, JSON.stringify(result), now());
        return result;
      });
    },
    close: () => db.close()
  };
  return store;
}
