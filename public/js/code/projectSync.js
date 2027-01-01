// v3.15 SIMCODE ↔ shared project store sync: load a server project, compute file changes against the last synced
// baseline, and save atomically (with a base-version conflict check). No DOM; testable with a fake fetch.
export function changesBetween(files, baseline = {}) {
  const local = new Map((Array.isArray(files) ? files : []).map((f) => [String(f.name || ""), String(f.code ?? "")]).filter(([n]) => n));
  const base = baseline && typeof baseline === "object" ? baseline : {};
  const changes = [], names = new Set([...local.keys(), ...Object.keys(base)]);
  for (const name of [...names].sort()) {
    if (!local.has(name)) { if (Object.hasOwn(base, name)) changes.push({ path: name, delete: true }); continue; }
    if (!Object.hasOwn(base, name) || base[name] !== local.get(name)) changes.push({ path: name, content: local.get(name) });
  }
  return changes;
}

const errorOf = (res, data, fallback) => data?.error || `${fallback} (${res.status}).`;

/** Current server version of a project (light request, for focus/conflict checks). */
export async function fetchProjectVersion(fetchImpl, serverId) {
  const res = await fetchImpl(`/api/projects/${encodeURIComponent(serverId)}`, { credentials: "same-origin" });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(errorOf(res, data, "Could not check the project"));
  return { version: Number(data.project?.version) || 0, name: String(data.project?.name || "") };
}

/** Loads a project's text files from the account, returning SIMCODE's file shape and a sync baseline. */
export async function loadLinkedProject(fetchImpl, serverId) {
  const res = await fetchImpl(`/api/projects/${encodeURIComponent(serverId)}/files?content=1`, { credentials: "same-origin" });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(errorOf(res, data, "Could not load the project"));
  const files = (Array.isArray(data.files) ? data.files : []).map((f) => ({ name: String(f.path), code: String(f.text ?? "") }));
  if (!files.length) files.push({ name: "index.html", code: "" });
  const baseline = Object.fromEntries(files.map((f) => [f.name, f.code]));
  return { serverId, version: Number(data.version) || 0, name: String(data.project?.name || "Project"), files, baseline, skipped: Array.isArray(data.skipped) ? data.skipped : [] };
}

/** Saves local changes atomically. Returns {ok:true, unchanged?, version, baseline, changed?} or {ok:false, conflict:true,...}. */
export async function syncLinkedProject(fetchImpl, serverId, { expectedVersion = 0, files = [], baseline = {}, label = "SIMCODE edit" } = {}) {
  const changes = changesBetween(files, baseline);
  if (!changes.length) return { ok: true, unchanged: true, version: expectedVersion, baseline: { ...(baseline || {}) }, changed: [] };
  const res = await fetchImpl(`/api/projects/${encodeURIComponent(serverId)}/changes`, {
    method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
    body: JSON.stringify({ changes, label, baseVersion: expectedVersion }),
  });
  const data = await res.json().catch(() => null);
  if (res.status === 409 || data?.conflict) return { ok: false, conflict: true, version: Number(data?.version) || null, error: data?.error || "The project changed in another window. Reload before saving." };
  if (!res.ok) throw new Error(errorOf(res, data, "Project sync failed"));
  const next = Object.fromEntries((Array.isArray(files) ? files : []).map((f) => [String(f.name || ""), String(f.code ?? "")]).filter(([n]) => n));
  return { ok: true, unchanged: false, version: data.version, changed: Array.isArray(data.changed) ? data.changed : changes.map((c) => c.path), baseline: next, project: data.project || null };
}