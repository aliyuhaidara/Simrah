import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { unseal } from "./secretBox.js";

/*
 * v1.42 runs before the app loads (server.js):
 *  - Server settings: variables saved in Administration → Developer → Server settings (DATA_DIR/app-env.json,
 *    encrypted) are put into the environment, over the hosting panel's, so config.js reads them like any other.
 *  - A database restore chosen in the app (DATA_DIR/restore/pending.sqlite) is swapped in while nothing has it open;
 *    the database it replaces is kept in DATA_DIR/backups.
 */
const root = resolve(import.meta.dirname, "..");
export const dataDir = resolve(process.env.DATA_DIR || resolve(root, "data"));
globalThis.__simrahHostEnv = { ...process.env }; // the hosting panel's own values, for "use the server's setting"

const ENV_FILE = resolve(dataDir, "app-env.json");
export const NEVER = /^(DATA_DIR|NODE_OPTIONS|NODE_TEST_CONTEXT|PATH|HOME|USER|PWD|SHELL|LD_\w+|PASSENGER_\w+|LSNODE_\w+|PHUSION\w*|npm_\w+)$/;

export function loadAppEnv() {
  let saved = {};
  try { saved = JSON.parse(readFileSync(ENV_FILE, "utf8")); } catch { return 0; }
  let n = 0;
  for (const [k, row] of Object.entries(saved)) {
    if (NEVER.test(k) || !row?.v) continue;
    try { process.env[k] = unseal(dataDir, row.v); n++; } catch { /* the key file changed: the hosting panel's value stays */ }
  }
  return n;
}

export function swapInRestoredDatabase() {
  const pending = resolve(dataDir, "restore", "pending.sqlite");
  if (!existsSync(pending)) return null;
  const live = resolve(dataDir, "studyloop.sqlite");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  mkdirSync(resolve(dataDir, "backups"), { recursive: true });
  const kept = resolve(dataDir, "backups", `before-restore-${stamp}.sqlite`);
  if (existsSync(live)) renameSync(live, kept);
  for (const s of ["-wal", "-shm"]) rmSync(live + s, { force: true });
  renameSync(pending, live);
  console.log(`[restore] database restored; the previous one is ${kept}`);
  return kept;
}
