import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "./config.js";
import { db, now, parse } from "./db.js";
import { getSetting, putSetting } from "./settings.js";
import { getModule, saveModule } from "./modules.js";

/*
 * v1.34 The app's blueprint (Administration → Developer → Blueprint): everything an administrator has set up, in one
 * file: features and who sees them, roll-outs, Simrah's character and engine, added helpers, the look, the stylesheet
 * and word changes, the announcement, contact details, Simrah's knowledge, allowances, plans and prices, alerts,
 * certificates, My Deen settings, saved queries and every module built. Learners and their data are never in it.
 *
 * Use it to keep a copy before a big change, to move a set-up to a second installation, or to undo. Keys, secrets and
 * passwords are left out (shown as "••• kept"), and importing never overwrites a secret with that mark. A copy of the
 * set-up as it was is kept before every import (the last five), so an import can be undone.
 */
const KEYS = ["features", "featureAudience", "featureRollout", "character", "aiEngine", "customHelpers", "defaultLook", "homeLayout", "customize", "announcement", "contact", "faq", "knowledge", "allowances", "plans", "catalogueMode", "signupMode", "billing", "shareCard", "nudges", "parentReport", "adminAlerts", "certDesign", "deen", "deenPrices", "voice", "savedQueries", "aiBudgetNgn", "aiBudgetUsd", "usdNgn", "usdNgnAuto"];
const SECRET = /key|secret|token|pass|pem|vapid|auth/i;
const KEPT = "••• kept";
const dir = () => resolve(config.dataDir, "blueprints");

const strip = (v, k = "") => {
  if (v && typeof v === "object" && !Array.isArray(v)) return Object.fromEntries(Object.entries(v).map(([x, y]) => [x, strip(y, x)]));
  if (Array.isArray(v)) return v.map((y) => strip(y));
  return SECRET.test(k) && typeof v === "string" && v ? KEPT : v;
};
/** Puts back what the file marked as kept, from what is saved now. */
const keep = (incoming, current) => {
  if (incoming === KEPT) return current;
  if (incoming && typeof incoming === "object" && !Array.isArray(incoming)) return Object.fromEntries(Object.entries(incoming).map(([k, v]) => [k, keep(v, current?.[k])]));
  return incoming;
};

export function exportBlueprint() {
  const settings = {};
  for (const k of KEYS) { const v = getSetting(k, undefined); if (v !== undefined && v !== null) settings[k] = strip(v); }
  const modules = db.all("SELECT id FROM custom_modules ORDER BY position, created_at").map(({ id }) => { const { id: _i, createdAt: _c, updatedAt: _u, ...m } = getModule(id); return m; });
  let version = "?";
  try { version = JSON.parse(readFileSync(resolve(config.root, "package.json"), "utf8")).version; } catch { /* fine */ }
  return { kind: "learn-with-simrah-blueprint", version: 1, app: config.appName, appVersion: version, at: now(), settings, modules };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** What importing this file would change: settings that differ, modules added or replaced (by address). */
export function previewBlueprint(file) {
  if (file?.kind !== "learn-with-simrah-blueprint" || typeof file.settings !== "object") throw Object.assign(new Error("That isn't a blueprint file from Developer → Blueprint."), { status: 400 });
  const changes = [];
  for (const [k, v] of Object.entries(file.settings || {})) {
    if (!KEYS.includes(k)) continue;
    const cur = getSetting(k, undefined);
    if (!same(keep(v, cur), cur)) changes.push({ key: k, kind: cur === undefined ? "new" : "changed" });
  }
  const modules = (Array.isArray(file.modules) ? file.modules : []).filter((m) => m && m.name).map((m) => ({ name: m.name, slug: m.slug, kind: m.slug && db.get("SELECT 1 FROM custom_modules WHERE slug=?", m.slug) ? "replaced" : "new" }));
  return { from: file.app, appVersion: file.appVersion, at: file.at, changes, modules };
}

export function applyBlueprint(file, { modules: withModules = true, by = null } = {}) {
  const preview = previewBlueprint(file);
  mkdirSync(dir(), { recursive: true });
  const backup = `before-import-${now().replace(/[:.]/g, "-").slice(0, 19)}.json`;
  // The copy kept for undo has the secrets in it (it never leaves the server).
  const full = { ...exportBlueprint(), settings: Object.fromEntries(KEYS.map((k) => [k, getSetting(k, undefined)]).filter(([, v]) => v !== undefined && v !== null)) };
  writeFileSync(resolve(dir(), backup), JSON.stringify(full));
  const list = readdirSync(dir()).filter((f) => f.startsWith("before-import-")).sort();
  for (const f of list.slice(0, Math.max(0, list.length - 5))) rmSync(resolve(dir(), f), { force: true });
  db.tx(() => {
    for (const { key } of preview.changes) putSetting(key, keep(file.settings[key], getSetting(key, undefined)));
    if (withModules) for (const m of file.modules || []) {
      if (!m?.name) continue;
      const had = m.slug ? db.get("SELECT id FROM custom_modules WHERE slug=?", m.slug) : null;
      saveModule({ ...m }, had?.id || null, by);
    }
  });
  return { ...preview, backup };
}
export const blueprintBackups = () => { try { return readdirSync(dir()).filter((f) => f.startsWith("before-import-")).sort().reverse(); } catch { return []; } };
export function restoreBackup(name) {
  if (!/^before-import-[\w-]+\.json$/.test(name)) throw Object.assign(new Error("That copy isn't there."), { status: 404 });
  let file;
  try { file = parse(readFileSync(resolve(dir(), name), "utf8"), null); } catch { throw Object.assign(new Error("That copy isn't there."), { status: 404 }); }
  return applyBlueprint(file);
}
