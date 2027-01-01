// v3.15 Project helpers for Simrah Chat: ZIP detection, upload to the shared project store, fresh ZIP download.
// Kept pure/isolated so the behaviour is testable without the DOM; chat.js owns the UI.
export const isProjectZip = (f) => /\.zip$/i.test(f?.name || "") || /^application\/(zip|x-zip-compressed)$/.test(f?.type || "");

export const compactProject = (p) => ({
  id: String(p?.id || ""), name: String(p?.name || "Project").slice(0, 80),
  version: Number(p?.version) || 0, fileCount: Number(p?.fileCount) || 0,
  bytes: Number(p?.bytes) || 0, updatedAt: String(p?.updatedAt || ""),
});

/** True when the person is asking to download/export the open project (not asking for a code change). */
export function wantsProjectDownload(text) {
  const t = String(text || "");
  if (!/\b(download|export|save|send)\b/i.test(t)) return false;
  if (!/\b(project|zip|files?|code|app|site|website|folder|repository|repo)\b/i.test(t)) return false;
  return !/\b(edit|change|fix|add|update|build|write|create|make|refactor|debug|test|review|explain|analyse|analyze|improve|redesign)\b/i.test(t);
}

/** Uploads a project ZIP through the shared project API and returns its project (or throws with the server's reason). */
export async function uploadProjectZip(fetchImpl, file, { conversationId = "", name = "" } = {}) {
  const qs = new URLSearchParams({ name: name || file?.name || "project.zip", conversation: conversationId || "", source: "chat" });
  const res = await fetchImpl(`/api/projects/import?${qs.toString()}`, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/zip" }, body: file });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `Project upload failed (${res.status}).`);
  return data;
}

/** Downloads a freshly built ZIP for the project; refuses a response that is not a real non-empty ZIP. */
export async function fetchProjectZip(fetchImpl, projectId, fallbackName = "project") {
  const res = await fetchImpl(`/api/projects/${encodeURIComponent(projectId)}/archive`, { credentials: "same-origin" });
  if (!res.ok) { const data = await res.json().catch(() => null); throw new Error(data?.error || `Could not download the project (${res.status}).`); }
  const blob = await res.blob();
  const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  if (head.length < 4 || head[0] !== 0x50 || head[1] !== 0x4b) throw new Error("The server did not return a ZIP file.");
  const cd = res.headers?.get?.("content-disposition") || "";
  const m = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  let name = ""; try { name = m ? decodeURIComponent(m[1]) : ""; } catch { name = ""; }
  const clean = String(fallbackName || "project").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "project";
  return { name: name || `${clean}.zip`, blob };
}