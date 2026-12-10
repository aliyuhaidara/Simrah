import { randomUUID } from "node:crypto";
import { db, now } from "./db.js";
import { AWARDS, INSTITUTIONS, INSTITUTION_TYPES, slug } from "./data/institutions.js";

/*
 * v1.10 Nigerian tertiary institutions: the built-in list plus the ones learners asked for and an administrator
 * approved. Learners pick their institution from a searchable list in sign-up; Study Circles group them by it.
 */
const TYPE_IDS = INSTITUTION_TYPES.map((t) => t.id);
const text = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** Older profiles stored the type as a label ("Polytechnic", "School of Nursing / Midwifery"); this reads either. */
export function typeOf(profile = {}) {
  const raw = String(profile.institutionType || "").toLowerCase();
  if (TYPE_IDS.includes(raw)) return raw;
  if (profile.role === "university" || profile.role === "student" || raw === "university") return "university";
  if (/poly/.test(raw)) return "polytechnic";
  if (/education/.test(raw)) return "education";
  if (/health (tech|info|science)/.test(raw)) return "health";
  if (/nursing|midwif/.test(raw)) return "nursing";
  return (raw || profile.role === "tertiary") ? "other" : ""; // anything else at a tertiary institution
}
export const typeLabel = (id) => INSTITUTION_TYPES.find((t) => t.id === id)?.label || "";

const approved = () => db.all("SELECT id, type, name, short, state FROM institution_requests WHERE status='approved'")
  .map((r) => ({ id: `${r.type[0]}-${slug(r.name)}`, type: r.type, name: r.name, short: r.short || "", state: r.state || "", own: "", added: true }));

/** Everything of one type (or all types), for the picker. The client filters as the learner types. */
export function listInstitutions(type = "") {
  const all = [...INSTITUTIONS, ...approved()];
  const seen = new Set();
  return all.filter((i) => (!type || i.type === type) && !seen.has(i.id) && seen.add(i.id))
    .map(({ id, type: t, name, short, state, own }) => ({ id, type: t, name, short, state, own }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
export const findInstitution = (id) => (id ? listInstitutions().find((i) => i.id === id) || null : null);

/** Server-side search (the WhatsApp flow and tests use it; the app searches on the phone). */
export function searchInstitutions(q, type = "", limit = 20) {
  const words = slug(q).split("-").filter(Boolean);
  if (!words.length) return listInstitutions(type).slice(0, limit);
  return listInstitutions(type).map((i) => {
    const hay = `${slug(i.name)}-${slug(i.short)}-${slug(i.state)}`;
    const short = slug(i.short);
    let score = 0;
    for (const w of words) {
      if (short === w) score += 6;
      else if (hay.includes(w)) score += hay.startsWith(w) ? 3 : 2;
      else return null;
    }
    return { i, score };
  }).filter(Boolean).sort((a, b) => b.score - a.score || a.i.name.localeCompare(b.i.name)).slice(0, limit).map((x) => x.i);
}

export const institutionOptions = () => ({ types: INSTITUTION_TYPES, awards: AWARDS });

/** "Can't find yours? Add it": waits for an administrator. The learner's profile keeps the typed name meanwhile. */
export function requestInstitution(user, input = {}) {
  const type = TYPE_IDS.includes(input.type) ? input.type : "";
  const name = text(input.name, 120);
  if (!type) throw new Error("Choose the type of institution first.");
  if (name.length < 4) throw new Error("Type the institution's full name.");
  const want = slug(name);
  const match = listInstitutions(type).find((i) => slug(i.name) === want || slug(i.name.replace(/\s*\(.*?\)\s*/g, " ")) === want);
  if (match) return { ok: true, existing: match };
  const dup = db.get("SELECT id, status FROM institution_requests WHERE type=? AND lower(name)=lower(?) AND status IN ('pending','approved')", type, name);
  if (dup) return { ok: true, pending: dup.status === "pending" };
  const mine = db.get("SELECT COUNT(*) AS n FROM institution_requests WHERE user_id=? AND created_at>?", user.id, new Date(Date.now() - 86400000).toISOString()).n;
  if (mine >= 3) throw new Error("You've asked for three institutions today. An administrator will look at them soon.");
  db.run("INSERT INTO institution_requests (id, user_id, type, name, short, state, created_at) VALUES (?,?,?,?,?,?,?)",
    "ir_" + randomUUID(), user.id, type, name, text(input.short, 20).toUpperCase(), text(input.state, 30), now());
  return { ok: true, pending: true };
}

export const pendingInstitutions = () => db.all(
  `SELECT r.*, u.name AS user_name, u.email AS user_email FROM institution_requests r LEFT JOIN users u ON u.id=r.user_id
    WHERE r.status='pending' ORDER BY r.created_at`).map((r) => ({ id: r.id, type: r.type, typeLabel: typeLabel(r.type), name: r.name, short: r.short, state: r.state, createdAt: r.created_at, by: r.user_name ? `${r.user_name} (${r.user_email})` : "" }));

export function decideInstitution(id, approve, admin, edits = {}) {
  const r = db.get("SELECT * FROM institution_requests WHERE id=?", id);
  if (!r) throw new Error("That request is gone.");
  const name = text(edits.name, 120) || r.name;
  db.run("UPDATE institution_requests SET status=?, name=?, short=?, state=?, decided_at=?, decided_by=? WHERE id=?",
    approve ? "approved" : "rejected", name, text(edits.short, 20).toUpperCase() || r.short, text(edits.state, 30) || r.state, now(), admin.id, id);
  return { ...r, name, status: approve ? "approved" : "rejected" };
}
