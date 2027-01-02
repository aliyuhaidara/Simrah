// v3.16.1 Skill manifest governance. A versioned manifest records identity, capabilities, required tools,
// permissions, source, content hash, trust level, approval status and installation status. Skills are executable
// only after explicit administrative approval; external content is treated as untrusted instructions and downloaded
// scripts are never executed automatically. Not a marketplace: supply/install flows stay manual and reviewed.
import { createHash } from "node:crypto";
import { getSetting, putSetting } from "../settings.js";
import { HttpError } from "../http.js";
import { listSkills } from "../agents/tools.js";

const KEY = "skillGovernance";
const readStore = () => { const s = getSetting(KEY, null); return { skills: s && typeof s === "object" && s.skills && typeof s.skills === "object" ? s.skills : {} }; };
const writeStore = (store) => putSetting(KEY, store);
const cleanList = (v, n = 30) => (Array.isArray(v) ? [...new Set(v.map((x) => String(x || "").trim().slice(0, 80)).filter(Boolean))].slice(0, n) : []);
const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const hashOf = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex");

/** Builds/normalizes a versioned skill manifest. External skills start untrusted and pending review. */
export function normalizeSkillManifest(input = {}, existing = null) {
  const skillId = clip(input.skillId ?? input.id ?? existing?.skillId, 80);
  if (!skillId) throw new HttpError(400, "A skill manifest needs a skillId.");
  const source = ["builtin", "plugin", "external"].includes(input.source) ? input.source : existing?.source || "external";
  const version = Math.max(1, Math.floor(Number(input.version ?? existing?.version) || 1));
  const base = {
    skillId, version, description: clip(input.description ?? existing?.description, 400),
    capabilities: cleanList(input.capabilities ?? existing?.capabilities), requiredTools: cleanList(input.requiredTools ?? existing?.requiredTools),
    permissionRequirements: cleanList(input.permissionRequirements ?? existing?.permissionRequirements),
    source, trustLevel: source === "builtin" ? "trusted-builtin" : "untrusted-external",
    approvalStatus: existing?.approvalStatus || "pending", installationStatus: existing?.installationStatus || "disabled",
  };
  base.contentHash = clip(input.contentHash, 128) || hashOf({ skillId, version, description: base.description, capabilities: base.capabilities, requiredTools: base.requiredTools, source });
  return base;
}

/** All known skills merged with their governed manifests (existing catalogue + stored governance state). */
export function listSkillManifests({ plugins = null } = {}) {
  const store = readStore().skills;
  const out = [];
  const seen = new Set();
  for (const s of listSkills({ plugins })) {
    const existing = store[s.id] || null;
    const m = normalizeSkillManifest({ skillId: s.id, description: s.description, capabilities: [s.kind], source: String(s.id).startsWith("plugin:") ? "plugin" : "builtin" }, existing);
    out.push({ ...m, name: s.name, ...(existing?.history ? { history: existing.history.slice(-10) } : {}) });
    seen.add(s.id);
  }
  for (const [id, rec] of Object.entries(store)) if (!seen.has(id)) out.push({ ...normalizeSkillManifest(rec, rec), ...(rec.history ? { history: rec.history.slice(-10) } : {}) });
  return out;
}

function updateRecord(skillId, fn) {
  const store = readStore();
  const id = clip(skillId, 80);
  const prevStored = store.skills[id] || null;
  const existing = prevStored ? normalizeSkillManifest(prevStored, prevStored) : normalizeSkillManifest({ skillId: id });
  const next = fn(existing, prevStored || {});
  const snapshots = [...((prevStored?.snapshots) || []), { version: existing.version, manifest: existing, at: new Date().toISOString() }].slice(-10);
  store.skills[id] = { ...next, snapshots, history: [...((prevStored?.history) || []), { version: next.version, contentHash: next.contentHash, approvalStatus: next.approvalStatus, installationStatus: next.installationStatus, at: new Date().toISOString(), by: next.reviewedBy || "" }].slice(-20) };
  writeStore(store);
  return store.skills[id];
}

/** Administrative review/approval. Only an approved, installed skill is executable. */
export function reviewSkill(skillId, { decision, byAdmin = "", note = "" } = {}) {
  if (!["approved", "rejected", "pending"].includes(decision)) throw new HttpError(400, "Decision must be approved, rejected or pending.");
  return updateRecord(skillId, (m) => ({ ...m, approvalStatus: decision, installationStatus: decision === "approved" ? (m.installationStatus === "installed" ? "installed" : m.installationStatus || "disabled") : "disabled", reviewedBy: clip(byAdmin, 120), reviewedAt: new Date().toISOString(), reviewNote: clip(note, 300) }));
}

export function setSkillInstallation(skillId, installed, byAdmin = "") {
  return updateRecord(skillId, (m) => {
    if (installed && m.approvalStatus !== "approved") throw new HttpError(409, "Approve the skill before installing it.");
    return { ...m, installationStatus: installed ? "installed" : "disabled", reviewedBy: clip(m.reviewedBy || byAdmin, 120) };
  });
}

/** Registers a new external skill manifest for review (never executable until approved). */
export function registerSkillManifest(input = {}, byAdmin = "") {
  const m = normalizeSkillManifest({ ...input, source: input.source === "builtin" ? "builtin" : "external", version: Number(input.version) || 1 }, null);
  m.approvalStatus = "pending"; m.installationStatus = "disabled"; m.reviewedBy = "";
  const store = readStore();
  const prev = store.skills[m.skillId];
  const snapshots = [...((prev?.snapshots) || []), ...(prev ? [{ version: normalizeSkillManifest(prev, prev).version, manifest: normalizeSkillManifest(prev, prev), at: new Date().toISOString() }] : [])].slice(-10);
  store.skills[m.skillId] = { ...m, snapshots, history: [...((prev?.history) || []), { version: m.version, contentHash: m.contentHash, approvalStatus: "pending", installationStatus: "disabled", at: new Date().toISOString(), by: clip(byAdmin, 120) }].slice(-20) };
  writeStore(store);
  return store.skills[m.skillId];
}

/** Rolls a skill back to a previously recorded version (content hash + metadata snapshot when available). */
export function rollbackSkill(skillId, version, byAdmin = "") {
  const store = readStore();
  const rec = store.skills[clip(skillId, 80)];
  if (!rec) throw new HttpError(404, "That skill has no governance record.");
  const snap = (rec.snapshots || []).find((s) => Number(s.version) === Number(version));
  if (!snap) throw new HttpError(404, "That skill version isn't available for rollback.");
  const next = normalizeSkillManifest({ ...snap.manifest, version: (Number(rec.version) || 1) + 1 }, rec);
  next.approvalStatus = snap.manifest.approvalStatus || "pending"; next.installationStatus = snap.manifest.installationStatus || "disabled"; next.reviewedBy = clip(byAdmin, 120);
  store.skills[rec.skillId] = { ...next, snapshots: rec.snapshots || [], history: [...(rec.history || []), { version: next.version, contentHash: next.contentHash, approvalStatus: next.approvalStatus, installationStatus: next.installationStatus, at: new Date().toISOString(), by: next.reviewedBy }].slice(-20) };
  writeStore(store);
  return store.skills[rec.skillId];
}

/** True only for explicitly approved and installed skills. External skill content remains untrusted data. */
export function isSkillExecutable(manifest) {
  return !!manifest && manifest.approvalStatus === "approved" && manifest.installationStatus === "installed";
}
