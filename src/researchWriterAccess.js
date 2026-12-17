// v2.77 who may use the whole-paper writer: the administrator switches it for everyone, or grants named people.
import { db } from "./db.js";
import { getSetting, putSetting } from "./settings.js";

const DEFAULTS = { mode: "all", grants: [], maxNewSources: 80, maxDepth: "exhaustive", allowWeb: true, allowExperiment: true };
export const writerAdmin = () => { const s = { ...DEFAULTS, ...(getSetting("researchWriter", {}) || {}) }; s.grants = Array.isArray(s.grants) ? s.grants : []; return s; };
export const saveWriterAdmin = (b = {}) => {
  const cur = writerAdmin(), next = { ...cur };
  if (["all", "granted", "off"].includes(b.mode)) next.mode = b.mode;
  if (Number.isFinite(Number(b.maxNewSources))) next.maxNewSources = Math.max(0, Math.min(300, Math.round(Number(b.maxNewSources))));
  if (["concise", "standard", "thorough", "exhaustive"].includes(b.maxDepth)) next.maxDepth = b.maxDepth;
  for (const k of ["allowWeb", "allowExperiment"]) if (typeof b[k] === "boolean") next[k] = b[k];
  putSetting("researchWriter", next);
  return next;
};
/** grant/revoke one user (by id). */
export const grantWriter = (userId, on) => {
  const cur = writerAdmin();
  const u = db.get("SELECT id, name, email FROM users WHERE id=?", userId);
  if (!u) return null;
  const rest = cur.grants.filter((g) => g.id !== u.id);
  const next = { ...cur, grants: on ? [...rest, { id: u.id, name: u.name || "", email: u.email || "" }] : rest };
  putSetting("researchWriter", next);
  return next;
};
/** legacyOff: the older "Write my whole thesis" / autopilot switches are off. */
export function writerAllowed(user, legacyOff = false) {
  if (!user) return false;
  if (user.role === "admin") return true;
  const s = writerAdmin();
  if (s.grants.some((g) => g.id === user.id)) return true;
  if (s.mode === "all") return !legacyOff;
  return false;
}
