// v3.15 Shared projects API: upload ZIP or files, inspect, edit atomically, version history, restore, diff, archive download.
// Every route requires sign-in, and the service checks ownership of the project on every operation.
import { config } from "../config.js";
import { HttpError, readBody, readJson, securityHeaders } from "../http.js";
import {
  LIMITS, buildArchive, commitChanges, createProject, deleteProject, getProject, importArchive,
  listFiles, listProjects, listVersions, noteProjectFailure, projectAudit, projectContext, projectUsage, readAllTextFiles, readFile, readFileRaw,
  restoreVersion, safePath, versionChanges,
} from "../projects.js";
import { diagnoseProjectForUser, validateProject } from "../projectAgent.js";

const MB = 1048576;
const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
const versionOf = (ctx) => { const v = ctx.url.searchParams.get("version"); return v ? Number(v) : null; };
const bytesOf = (b) => {
  if (typeof b.content !== "string") throw new HttpError(400, "Give the file's content.");
  if (b.encoding === "base64") {
    const s = b.content.replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s) || s.length % 4 !== 0) throw new HttpError(400, "That base64 content isn't valid.");
    return Buffer.from(s, "base64");
  }
  return Buffer.from(b.content, "utf8");
};
const disposition = (kind, name) => {
  const ascii = String(name || "file").replace(/[^\x20-\x7e]/g, "_").replace(/[\\"/\r\n]/g, "_").slice(0, 120) || "file";
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(String(name || ascii))}`;
};

export function registerProjects(router, { requireUser }) {
  router.get("/api/projects", (ctx) => {
    const user = requireUser(ctx);
    return { projects: listProjects(user, { includeArchived: ctx.url.searchParams.get("archived") === "1" }), usage: projectUsage(user) };
  });

  router.post("/api/projects", async (ctx) => {
    const user = requireUser(ctx);
    const b = await readJson(ctx.req, 16_000);
    const project = createProject(user, { name: b.name, description: b.description, source: "manual", conversationId: b.conversationId ?? b.conversation_id });
    return { project, usage: projectUsage(user) };
  });

  router.post("/api/projects/import", async (ctx) => {
    const user = requireUser(ctx);
    const sp = ctx.url.searchParams;
    const buf = await readBody(ctx.req, Math.min(LIMITS.archiveBytes, Math.max(1, config.maxUploadMb || 60) * MB));
    const source = ["zip", "chat", "upload"].includes(sp.get("source")) ? sp.get("source") : "zip";
    let res;
    try {
      res = importArchive(user, {
        zip: buf, name: clip(sp.get("name") || ctx.req.headers["x-project-name"], 80),
        conversationId: clip(sp.get("conversation") || sp.get("conversationId") || ctx.req.headers["x-conversation-id"], 120) || null,
        source, label: clip(sp.get("label"), 120),
      });
    } catch (e) { noteProjectFailure(user, null, "project.import.failed", e); throw e; }
    return { ...res, usage: projectUsage(user) };
  });

  router.get("/api/projects/:id", (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id;
    const project = getProject(user, id);
    return { project, files: listFiles(user, id), versions: listVersions(user, id), usage: projectUsage(user) };
  });

  router.delete("/api/projects/:id", (ctx) => {
    const user = requireUser(ctx);
    const res = deleteProject(user, ctx.params.id);
    return { ok: true, ...res, usage: projectUsage(user) };
  });

  router.get("/api/projects/:id/files", (ctx) => {
    const user = requireUser(ctx), version = versionOf(ctx);
    if (ctx.url.searchParams.get("content") === "1") return { ...readAllTextFiles(user, ctx.params.id, { version }), omitted: 0 };
    return { files: listFiles(user, ctx.params.id, { version }) };
  });

  router.get("/api/projects/:id/file", (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id, path = ctx.url.searchParams.get("path") || "", version = versionOf(ctx);
    if (ctx.url.searchParams.get("download") === "1") {
      let f;
      try { f = readFileRaw(user, id, path, { version }); } catch (e) { if (e?.status !== 404) noteProjectFailure(user, id, "project.file.failed", e); throw e; }
      const name = f.path.split("/").pop() || "file";
      ctx.res.writeHead(200, {
        ...securityHeaders(ctx.req), "Content-Type": "application/octet-stream", "Content-Length": f.data.length,
        "Content-Disposition": disposition("attachment", name), "Cache-Control": "no-store",
      });
      ctx.res.end(f.data);
      return;
    }
    return { file: readFile(user, id, path, { version }) };
  });

  router.put("/api/projects/:id/file", async (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id;
    const b = await readJson(ctx.req, 20 * MB);
    const res = commitChanges(user, id, [{ type: "write", path: b.path, data: bytesOf(b) }], { label: clip(b.label, 120), action: "save", baseVersion: b.baseVersion });
    const path = safePath(b.path);
    return { ...res, file: readFile(user, id, path), usage: projectUsage(user) };
  });

  router.delete("/api/projects/:id/file", (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id;
    const path = ctx.url.searchParams.get("path") || "";
    const res = commitChanges(user, id, [{ type: "delete", path }], { label: clip(ctx.url.searchParams.get("label"), 120), action: "delete-file" });
    return { ...res, usage: projectUsage(user) };
  });

  router.post("/api/projects/:id/rename", async (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id;
    const b = await readJson(ctx.req, 16_000);
    return { ...commitChanges(user, id, [{ type: "rename", from: b.from, to: b.to }], { label: clip(b.label, 120), action: "rename" }), usage: projectUsage(user) };
  });

  router.post("/api/projects/:id/changes", async (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id;
    const b = await readJson(ctx.req, 20 * MB);
    const list = Array.isArray(b.changes) ? b.changes : [];
    if (!list.length) throw new HttpError(400, "No file changes were given.");
    if (list.length > 200) throw new HttpError(400, "Too many changes in one request.");
    const ops = list.map((c) => {
      if (c?.delete === true || c?.type === "delete") return { type: "delete", path: c.path };
      if (c?.type === "rename" || (c?.from && c?.to)) return { type: "rename", from: c.from, to: c.to };
      return { type: "write", path: c?.path, data: bytesOf(c || {}) };
    });
    return { ...commitChanges(user, id, ops, { label: clip(b.label, 120), action: "save", baseVersion: b.baseVersion }), usage: projectUsage(user) };
  });

  router.get("/api/projects/:id/versions", (ctx) => {
    const user = requireUser(ctx);
    return { versions: listVersions(user, ctx.params.id) };
  });

  router.get("/api/projects/:id/diff", (ctx) => {
    const user = requireUser(ctx), sp = ctx.url.searchParams;
    const from = Number(sp.get("from")), to = Number(sp.get("to"));
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 1) throw new HttpError(400, "Give two version numbers to compare.");
    return versionChanges(user, ctx.params.id, from, to);
  });

  router.post("/api/projects/:id/restore", async (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id;
    const b = await readJson(ctx.req, 8_000);
    const version = Number(b.version);
    if (!Number.isInteger(version) || version < 1) throw new HttpError(400, "Give the version number to restore.");
    return { ...restoreVersion(user, id, version), usage: projectUsage(user) };
  });

  router.get("/api/projects/:id/archive", (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id, version = versionOf(ctx);
    let a;
    try { a = buildArchive(user, id, { version }); } catch (e) { if (e?.status !== 404) noteProjectFailure(user, id, "project.export.failed", e); throw e; }
    ctx.res.writeHead(200, {
      ...securityHeaders(ctx.req), "Content-Type": "application/zip", "Content-Length": a.buffer.length,
      "Content-Disposition": disposition("attachment", a.filename), "Cache-Control": "no-store",
    });
    ctx.res.end(a.buffer);
  });

  router.post("/api/projects/:id/import", async (ctx) => {
    const user = requireUser(ctx), sp = ctx.url.searchParams;
    const buf = await readBody(ctx.req, Math.min(LIMITS.archiveBytes, Math.max(1, config.maxUploadMb || 60) * MB));
    let res;
    try { res = importArchive(user, { zip: buf, projectId: ctx.params.id, label: clip(sp.get("label"), 120) }); }
    catch (e) { noteProjectFailure(user, ctx.params.id, "project.import.failed", e); throw e; }
    return { ...res, usage: projectUsage(user) };
  });

  router.get("/api/projects/:id/context", (ctx) => {
    const user = requireUser(ctx), sp = ctx.url.searchParams;
    return projectContext(user, ctx.params.id, {
      query: sp.get("q") || sp.get("query") || "",
      maxBytes: Number(sp.get("maxBytes")) || 60_000,
      maxFiles: Number(sp.get("maxFiles")) || 8,
    });
  });

  router.get("/api/projects/:id/audit", (ctx) => {
    const user = requireUser(ctx);
    return { audit: projectAudit(user, ctx.params.id) };
  });

  router.post("/api/projects/:id/undo", (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id, proj = getProject(user, id);
    if (proj.version < 2) throw new HttpError(409, "There is no previous version to undo to yet.");
    return { ...restoreVersion(user, id, proj.version - 1), usage: projectUsage(user) };
  });

  // Static diagnosis only (PHP/JSON/JS parse checks, references, routes); nothing is executed.
  router.post("/api/projects/:id/diagnose", async (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id;
    let b = {}; try { b = await readJson(ctx.req, 8_000); } catch (e) { if (e?.status !== 415) throw e; }
    return diagnoseProjectForUser(user, id, b.lint === false ? { phpBin: null } : {});
  });

  // Static validation only: PHP lint where a PHP CLI exists; tests and analysers are never executed.
  router.post("/api/projects/:id/validate", async (ctx) => {
    const user = requireUser(ctx), id = ctx.params.id;
    let b = {}; try { b = await readJson(ctx.req, 8_000); } catch (e) { if (e?.status !== 415) throw e; }
    return validateProject(user, id, b.lint === false ? { phpBin: null } : {});
  });
}