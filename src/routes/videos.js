import { HttpError, readJson, serveStatic } from "../http.js";
import { deleteVideo, editVideo, markWatched, resortVideo, watchVideo } from "../deenVideos.js";
import {
  addLinks, addSource, adminList, checkSource, copyFile, deleteSource, dropCopy, editSource, findState, installState, installTools, lessonVideos, lessonsOf, mapDeenVideos, mapExistingVideos, prepareDeenEdit, queueCopy, queueVideoMapping, retryToolFailures, setVideoTrack, startFind, startVideoJobs, subjectVideos, toolStatus, uploadVideo,
} from "../videoHub.js";
import { addSubject, adminSubjects, customFaculties, editSubject, loadSubjects, removeSubject, restoreSubject, suggestLessons } from "../deenSubjects.js";
import { featureOn } from "../control.js";
import { db } from "../db.js";
import { canFaith } from "../faith.js";

/*
 * v1.54 videos for the School hub, university courses and My Deen, and Deen Academy's subjects.
 *   GET  /api/videos?scope=school|uni&subject=      a subject's videos for learners
 *   GET  /api/videos/:id                            one video with related ones; POST …/watched
 *   GET  /api/videos/:id/file/video|audio           Simrah's own 240p video or MP3 (byte ranges)
 *   GET  /api/admin/videos?scope=                   everything for the admin page (videos, channels, tools, disk)
 *   POST /api/admin/videos                          { scope, subject, links, permission }; PUT|DELETE /api/admin/videos/:id
 *   PUT  /api/admin/videos/upload?scope=&subject=&title=   a video file (raw body); copies are made from it
 *   POST|DELETE /api/admin/videos/:id/copy          make (again) / remove the low-data copies
 *   POST /api/admin/videos/sources                  { scope, subject, link, max, review, permission }; PUT|DELETE …/:id; POST …/:id/check
 *   POST /api/admin/videos/find                     { scope, subject, topic, count } → Simrah searches; GET …/find/:id
 *   GET  /api/deen/faculties                        the administrator's own Deen Academy subjects (for the browser)
 *   GET|POST /api/admin/deen/subjects, PUT|DELETE …/:id, POST …/:id/restore, POST …/suggest
 */
export function registerVideos(router, { requireUser, requireAdmin, adminLog, assertBudget }) {
  loadSubjects();
  startVideoJobs();

  const videoUser = (ctx) => { const user = requireUser(ctx); if (!featureOn("videos", user)) throw new HttpError(403, "Lesson videos are not enabled for this account."); return user; };
  // v2.92 a My Faith video opens only for the people My Faith is for.
  const videoViewer = (ctx) => { const user = videoUser(ctx); if (!canFaith(user) && db.get("SELECT scope FROM deen_videos WHERE id=?", ctx.params.id)?.scope === "faith") throw new HttpError(403, "This video is part of My Faith."); return user; };
  router.get("/api/videos", (ctx) => subjectVideos(videoUser(ctx), ctx.url.searchParams.get("scope") || "", ctx.url.searchParams.get("subject") || "", 24, ctx.url.searchParams.get("topic") || "", ctx.url.searchParams.get("track") || ""));
  router.get("/api/videos/lesson", (ctx) => lessonVideos(videoUser(ctx), ctx.url.searchParams.get("lesson") || ""));
  router.get("/api/videos/:id", (ctx) => watchVideo(videoViewer(ctx), ctx.params.id));
  router.post("/api/videos/:id/watched", (ctx) => markWatched(videoViewer(ctx), ctx.params.id));
  router.get("/api/videos/:id/file/:kind", (ctx) => {
    const f = copyFile(videoViewer(ctx), ctx.params.id, ctx.params.kind);
    if (!f || !serveStatic(ctx.req, ctx.res, f.dir, f.name)) throw new HttpError(404, "That copy isn't ready.");
  });

  router.get("/api/admin/videos", async (ctx) => { requireAdmin(ctx); return adminList(ctx.url.searchParams.get("scope") || "deen"); });
  router.post("/api/admin/videos/map-lessons", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req);
    const out = await mapExistingVideos(String(b.scope || ""), String(b.subject || ""), String(b.track || ""), admin.id);
    adminLog(admin, "videos", String(b.subject || ""), `Mapped ${out.mapped} videos to lesson titles`);
    return out;
  });
  router.get("/api/admin/videos/lessons", (ctx) => { requireAdmin(ctx); const q = ctx.url.searchParams; return { lessons: lessonsOf(q.get("scope") || "deen", q.get("subject") || "", q.get("track") || "") }; });
  router.get("/api/admin/videos/tools", async (ctx) => { requireAdmin(ctx); return toolStatus(true); });
  // v1.54.1 install ffmpeg and yt-dlp into the data folder from the app (no cPanel terminal needed), and its progress.
  router.post("/api/admin/videos/tools/install", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req).catch(() => ({}));
    adminLog(admin, "videos", "tools", "Install ffmpeg and yt-dlp");
    return installTools({ which: Array.isArray(b.which) && b.which.length ? b.which.map(String) : undefined });
  });
  router.get("/api/admin/videos/tools/install", (ctx) => { requireAdmin(ctx); return installState(); });
  router.post("/api/admin/videos/tools/retry", (ctx) => { requireAdmin(ctx); return { queued: retryToolFailures() }; });
  router.post("/api/admin/videos", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const out = addLinks(admin, b);
    adminLog(admin, "videos", b.scope || "deen", `${out.added} video${out.added === 1 ? "" : "s"} added`);
    return { added: out.added, skipped: out.skipped };
  });
  router.put("/api/admin/videos/upload", async (ctx) => {
    const admin = requireAdmin(ctx);
    const q = ctx.url.searchParams;
    const video = await uploadVideo(admin, ctx.req, { scope: q.get("scope") || "deen", subject: q.get("subject") || "", track: q.get("track") || "", topic: q.get("topic") || "", lesson: q.get("lesson") || "", title: q.get("title") || "" });
    adminLog(admin, "videos", video.id, "Video file uploaded");
    if (!video.topic) queueVideoMapping(); // v2.45.2 Simrah finds its lesson
    return { video };
  });
  router.put("/api/admin/videos/:id", async (ctx) => {
    requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const video = editVideo(ctx.params.id, prepareDeenEdit(ctx.params.id, b));
    if (b.track) setVideoTrack(ctx.params.id, b.track);
    if (b.status || b.subject !== undefined || b.topic === "") queueVideoMapping(); // approved, moved or un-assigned
    return { video: b.permission ? queueCopy(ctx.params.id) : b.permission === false ? dropCopy(ctx.params.id) : video };
  });
  router.post("/api/admin/videos/:id/sort", async (ctx) => ({ video: await resortVideo(ctx.params.id, requireAdmin(ctx)) }));
  router.delete("/api/admin/videos/:id", (ctx) => { const admin = requireAdmin(ctx); deleteVideo(ctx.params.id); adminLog(admin, "videos", ctx.params.id, "Video removed"); return { ok: true }; });
  router.post("/api/admin/videos/:id/copy", (ctx) => { requireAdmin(ctx); return { video: queueCopy(ctx.params.id) }; });
  router.delete("/api/admin/videos/:id/copy", (ctx) => { requireAdmin(ctx); return { video: dropCopy(ctx.params.id) }; });

  router.post("/api/admin/videos/sources", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const source = await addSource(admin, { ...b, subject: String(b.subject || "") });
    adminLog(admin, "videos", source.id, `${source.kind === "channel" ? "Channel" : "Playlist"} added: ${source.title}`);
    queueVideoMapping(60_000); // its videos arrive over the next minute
    return { source };
  });
  router.put("/api/admin/videos/sources/:id", async (ctx) => { requireAdmin(ctx); return { source: editSource(ctx.params.id, await readJson(ctx.req)) }; });
  router.post("/api/admin/videos/sources/:id/check", async (ctx) => { const source = await checkSource(ctx.params.id, requireAdmin(ctx)); queueVideoMapping(); return { source }; });
  router.delete("/api/admin/videos/sources/:id", (ctx) => {
    const admin = requireAdmin(ctx);
    deleteSource(ctx.params.id, { videos: ctx.url.searchParams.get("videos") === "1" });
    adminLog(admin, "videos", ctx.params.id, "Channel or playlist removed");
    return { ok: true };
  });
  router.post("/api/admin/videos/find", async (ctx) => {
    const admin = requireAdmin(ctx);
    assertBudget?.();
    return startFind(admin, await readJson(ctx.req));
  });
  router.get("/api/admin/videos/find/:id", (ctx) => { requireAdmin(ctx); return findState(ctx.params.id); });

  router.get("/api/deen/faculties", (ctx) => { requireUser(ctx); return { faculties: customFaculties() }; });
  router.get("/api/admin/deen/subjects", (ctx) => { requireAdmin(ctx); return adminSubjects(); });
  router.post("/api/admin/deen/subjects", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const out = addSubject(admin, b);
    adminLog(admin, "deen", "subjects", `Subject added: ${String(b.title || "").slice(0, 80)}`);
    return out;
  });
  router.post("/api/admin/deen/subjects/suggest", async (ctx) => { const admin = requireAdmin(ctx); assertBudget?.(); return suggestLessons(admin, await readJson(ctx.req)); });
  router.put("/api/admin/deen/subjects/:id", async (ctx) => { requireAdmin(ctx); return editSubject(ctx.params.id, await readJson(ctx.req)); });
  router.delete("/api/admin/deen/subjects/:id", (ctx) => { const admin = requireAdmin(ctx); adminLog(admin, "deen", "subjects", `Subject taken out: ${ctx.params.id}`); return removeSubject(ctx.params.id); });
  router.post("/api/admin/deen/subjects/:id/restore", (ctx) => { const admin = requireAdmin(ctx); adminLog(admin, "deen", "subjects", `Subject put back: ${ctx.params.id}`); return restoreSubject(ctx.params.id); });
}
