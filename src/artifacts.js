// v3.16.1 Artifact workspace records and completion validation. An artifact record holds stable metadata; a task
// is never declared complete merely because a model returned a filename — the stored file must pass validation.
import { createHash } from "node:crypto";
import { checkArtifactIntegrity } from "./agents/guardrails.js";

/** Builds a normalized artifact record (metadata only; content stays in the Project Library). */
export function artifactRecord({ artifactId, projectId, ownerId = "", sourceConversationId = null, agentId = "", version = 1, mime = "", size = 0, contentHash = "", preview = null, sharing = null, createdAt = new Date().toISOString() } = {}) {
  return {
    artifactId: String(artifactId || ""), projectId: String(projectId || ""), owner: String(ownerId || ""), sourceConversationId: sourceConversationId || null,
    agent: String(agentId || ""), version: Number(version) || 1, mime: String(mime || ""), size: Number(size) || 0,
    contentHash: String(contentHash || ""), preview: preview && typeof preview === "object" ? preview : null,
    sharing: { visibility: "private", ...(sharing && typeof sharing === "object" ? sharing : {}) }, createdAt,
  };
}

export function hashBuffer(data) {
  return createHash("sha256").update(data).digest("hex");
}

/**
 * Validates a stored artifact before completion is declared.
 * input: { exists, projectId, expectedProjectId, mime, expectedFormat, format, readable, size, allowEmpty, hash, expectedHash, downloadAllowed, artifactId }
 */
export function validateArtifact(input = {}) {
  const issues = [...checkArtifactIntegrity(input).issues];
  if (!input || typeof input !== "object") return { ok: false, issues: ["artifact is missing"] };
  if (!input.artifactId && !input.exists) { /* id/path check handled by integrity */ }
  if (input.expectedProjectId && input.projectId !== input.expectedProjectId) issues.push("artifact belongs to a different project");
  if (input.downloadAllowed === false) issues.push("download permission is not allowed for this artifact");
  const expectedMime = input.expectedFormat === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    : input.expectedFormat === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      : input.expectedFormat === "pdf" ? "application/pdf" : input.expectedFormat === "md" ? "text/markdown" : input.expectedFormat === "pptx" ? "application/vnd.openxmlformats-officedocument.presentationml.presentation" : "";
  if (expectedMime && input.mime && input.mime !== expectedMime) issues.push(`unexpected format (${input.mime}) for ${input.expectedFormat}`);
  if (input.exists === true && input.readable !== true) issues.push("file is not readable");
  return { ok: issues.length === 0, issues: [...new Set(issues)] };
}
