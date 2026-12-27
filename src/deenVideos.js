// v1.51 Islamic videos in My Deen. The administrator adds YouTube or Vimeo links (or a link to a video file), several at
// once; the title, channel and picture come from the site itself (oEmbed), and Simrah sorts each video into a subject of
// Deen Academy with a topic, a short summary, tags, the speaker, the language and the stage it suits. Without the AI
// a video is placed by its title (facultyFor). The administrator can change any of it, hide a video or remove it.
// Learners browse by subject or search, watch inside the app (youtube-nocookie.com, player.vimeo.com), and the subject
// pages of the school show their videos.
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { aiEnabled, config } from "./config.js";
import { completeJsonFull } from "./engine/ai.js";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { FACULTIES, FACULTY_IDS, facultyById, facultyFor } from "../public/js/deen/faculties.js";

let made = false;
export function ensure() {
  if (made) return;
  db.exec(`CREATE TABLE IF NOT EXISTS deen_videos (
      id TEXT PRIMARY KEY, url TEXT NOT NULL, provider TEXT NOT NULL, vid TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', channel TEXT NOT NULL DEFAULT '',
      thumb TEXT NOT NULL DEFAULT '', faculty TEXT NOT NULL DEFAULT 'aqidah', topic TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '[]',
      speaker TEXT NOT NULL DEFAULT '', lang TEXT NOT NULL DEFAULT '', stage INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'listed', sorted_by TEXT NOT NULL DEFAULT 'title',
      sorting INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', ord INTEGER NOT NULL DEFAULT 0, views INTEGER NOT NULL DEFAULT 0, added_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS deen_video_views (user_id TEXT NOT NULL, video_id TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (user_id, video_id));`);
  // v1.54 the same table holds the School hub's and the university courses' videos (scope, subject), the videos found
  // in a channel or playlist (source_id), the ones Simrah suggested (status 'suggested', for the administrator to
  // approve), and the low-data copies Simrah keeps (see videoHub.js).
  const cols = new Set(db.all("PRAGMA table_info(deen_videos)").map((c) => c.name));
  const add = (n, def) => { if (!cols.has(n)) db.exec(`ALTER TABLE deen_videos ADD COLUMN ${n} ${def}`); };
  add("scope", "TEXT NOT NULL DEFAULT 'deen'"); add("subject", "TEXT NOT NULL DEFAULT ''"); add("source_id", "TEXT");
  add("permission", "INTEGER NOT NULL DEFAULT 0"); add("copy", "TEXT NOT NULL DEFAULT ''"); add("copy_note", "TEXT NOT NULL DEFAULT ''");
  add("video_bytes", "INTEGER NOT NULL DEFAULT 0"); add("audio_bytes", "INTEGER NOT NULL DEFAULT 0"); add("seconds", "INTEGER NOT NULL DEFAULT 0");
  db.exec(`DROP INDEX IF EXISTS deen_videos_vid;
    CREATE UNIQUE INDEX IF NOT EXISTS videos_scope_vid ON deen_videos (scope, provider, vid);
    CREATE INDEX IF NOT EXISTS videos_scope_subject ON deen_videos (scope, subject);`);
  made = true;
}

/** v1.54 where Simrah keeps her 240p video and MP3 of a video (and an uploaded original while it is being squeezed). */
export const videosDir = () => resolve(config.dataDir, "videos");
export const copyFiles = (id) => ["mp4", "mp3", "src"].map((x) => resolve(videosDir(), `${String(id).replace(/[^\w-]/g, "")}.${x}`));

const LANGS = ["English", "Hausa", "Arabic", "Yoruba", "Igbo", "Igala", "Pidgin", "French", "Other"];
const str = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** What a link points at: { provider, vid, url } or null. */
export function parseLink(raw) {
  const s = String(raw || "").trim();
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  const yt = (id) => (/^[\w-]{11}$/.test(id || "") ? { provider: "youtube", vid: id, url: `https://www.youtube.com/watch?v=${id}` } : null);
  if (host === "youtu.be") return yt(u.pathname.slice(1).split("/")[0]);
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.searchParams.get("v")) return yt(u.searchParams.get("v"));
    const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})/);
    return m ? yt(m[1]) : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = u.pathname.match(/(?:^|\/)(\d{6,12})(?:\/|$)/);
    return m ? { provider: "vimeo", vid: m[1], url: `https://vimeo.com/${m[1]}` } : null;
  }
  if (u.protocol === "https:" && /\.(mp4|webm|m4v|mov)$/i.test(u.pathname)) return { provider: "file", vid: u.href.slice(0, 500), url: u.href.slice(0, 500) };
  return null;
}
export const embedOf = (v) => (v.provider === "youtube" ? `https://www.youtube-nocookie.com/embed/${v.vid}?rel=0&modestbranding=1&playsinline=1`
  : v.provider === "vimeo" ? `https://player.vimeo.com/video/${v.vid}?dnt=1` : v.url);

/** The title, channel and picture from the site (best-effort: a link that doesn't answer keeps what we have). */
async function fetchInfo(v) {
  const thumb = v.provider === "youtube" ? `https://i.ytimg.com/vi/${v.vid}/hqdefault.jpg` : "";
  const name = v.provider === "file" ? decodeURIComponent(new URL(v.url).pathname.split("/").pop() || "").replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ") : "";
  if (v.provider === "upload") return { title: v.title, channel: "", thumb: "" };
  const at = v.provider === "youtube" ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(v.url)}` : v.provider === "vimeo" ? `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(v.url)}` : null;
  if (!at) return { title: name, channel: "", thumb };
  try {
    const r = await fetch(at, { signal: AbortSignal.timeout(6000), headers: { accept: "application/json" } });
    if (!r.ok) return { title: name, channel: "", thumb };
    const d = await r.json();
    const t = String(d.thumbnail_url || "");
    return { title: str(d.title, 200), channel: str(d.author_name, 120), thumb: /^https:\/\/i\.(ytimg|vimeocdn)\.com\//.test(t) ? t : thumb };
  } catch { return { title: name, channel: "", thumb }; }
}

const SYSTEM = `You are Simrah, the librarian of an online Islamic school (Deen Academy) for Muslims in Nigeria. An administrator has added a video. From its title, channel and any note, place it in the school.
Subjects (use the id): ${FACULTIES.map((f) => `${f.id} = ${f.title}`).join("; ")}.
Stages: 1 = foundation (for beginners), 2 = intermediate, 3 = advanced (for serious students).
If the video doesn't look like Islamic teaching (or looks harmful, sectarian or extremist), say so in "flag" so the administrator checks it; otherwise "flag" is an empty string.
Return ONLY JSON.`;
const SCHEMA = `{"subject": "one subject id", "topic": "a short topic, e.g. Wudu, Surah al-Mulk, The Battle of Badr", "summary": "one or two sentences on what the video teaches", "tags": ["up to 6 short tags"], "speaker": "the speaker or scholar if known, else empty", "language": "${LANGS.join(" | ")}", "stage": 1, "flag": ""}`;

/** Simrah sorts one video (or, without the AI, it is placed by its title). Saves and returns the row. */
async function sortVideo(id, userId) {
  ensure();
  const v = db.get("SELECT * FROM deen_videos WHERE id=?", id);
  if (!v) return null;
  db.run("UPDATE deen_videos SET sorting=1 WHERE id=?", id);
  try {
    let title = v.title, channel = v.channel, thumb = v.thumb;
    if (!title || !thumb) { const info = await fetchInfo(v); title = title || info.title; channel = channel || info.channel; thumb = thumb || info.thumb; }
    if (v.scope && v.scope !== "deen") { // v1.54 School hub and university videos keep the subject they were added under
      db.run("UPDATE deen_videos SET title=?, channel=?, thumb=?, sorting=0, updated_at=? WHERE id=?", title || "A video", channel, thumb, now(), id);
      return db.get("SELECT * FROM deen_videos WHERE id=?", id);
    }
    let out = { faculty: facultyFor({ title }), topic: v.topic, summary: v.summary, tags: parse(v.tags, []), speaker: v.speaker, lang: v.lang, stage: v.stage, sortedBy: "title", note: "" };
    if (aiEnabled() && title) {
      try {
        const { data } = await completeJsonFull({
          system: SYSTEM, purpose: "deen", userId, maxTokens: 700,
          messages: [{ role: "user", parts: [{ text: `Title: ${title}\nChannel: ${channel || "unknown"}\nLink: ${v.url}${v.note ? `\nAdministrator's note: ${v.note}` : ""}\n\nReturn ONLY a JSON object with exactly these keys:\n${SCHEMA}` }] }],
        });
        out = {
          faculty: FACULTY_IDS.includes(data?.subject) ? data.subject : out.faculty,
          topic: str(data?.topic, 80), summary: str(data?.summary, 400),
          tags: (Array.isArray(data?.tags) ? data.tags : []).map((t) => str(t, 30)).filter(Boolean).slice(0, 6),
          speaker: str(data?.speaker, 80), lang: LANGS.includes(data?.language) ? data.language : "", stage: [1, 2, 3].includes(Number(data?.stage)) ? Number(data.stage) : 1,
          sortedBy: "ai", note: str(data?.flag, 200),
        };
      } catch { /* placed by its title */ }
    }
    db.run("UPDATE deen_videos SET title=?, channel=?, thumb=?, faculty=?, topic=?, summary=?, tags=?, speaker=?, lang=?, stage=?, sorted_by=?, note=?, sorting=0, updated_at=? WHERE id=?",
      title || "A video", channel, thumb, out.faculty, out.topic || "", out.summary || "", json(out.tags || []), out.speaker || "", out.lang || "", out.stage || 1, out.sortedBy, out.note || "", now(), id);
  } catch (e) { db.run("UPDATE deen_videos SET sorting=0 WHERE id=?", id); throw e; }
  return db.get("SELECT * FROM deen_videos WHERE id=?", id);
}

const shape = (v, watched) => v && ({
  id: v.id, url: v.url, provider: v.provider, embed: embedOf(v), title: v.title || "A video", channel: v.channel, thumb: v.thumb,
  subject: v.faculty, subjectTitle: facultyById(v.faculty)?.title || "", topic: v.topic, summary: v.summary, tags: parse(v.tags, []),
  speaker: v.speaker, lang: v.lang, stage: v.stage, views: v.views, watched: watched ? watched.has(v.id) : undefined, createdAt: v.created_at,
  scope: v.scope || "deen", ...(v.scope && v.scope !== "deen" ? { subject: v.subject } : {}),
  // v1.54 Simrah's own low-data copies: a 240p video and an MP3, played from this server.
  saved: v.copy === "ready" ? { video: v.video_bytes ? `/api/videos/${v.id}/file/video` : null, audio: v.audio_bytes ? `/api/videos/${v.id}/file/audio` : null,
    videoMb: +(v.video_bytes / 1048576).toFixed(1), audioMb: +(v.audio_bytes / 1048576).toFixed(1), seconds: v.seconds } : null,
});
export const adminShape = (v) => ({ ...shape(v), status: v.status, sortedBy: v.sorted_by, sorting: !!v.sorting, note: v.note, ord: v.ord,
  permission: !!v.permission, copy: v.copy || "", copyNote: v.copy_note || "", sourceId: v.source_id || null });

/**
 * Adds the links (one per line, or several in a message). Returns what was added and what was skipped.
 * v1.54 also for the School hub and university courses (scope, with the subject they go under), from a channel or
 * playlist (sourceId, with what the feed already says: items), as Simrah's suggestions (status 'suggested'), and with
 * the administrator's word that Simrah may keep her own copy (permission).
 */
export function addVideos(admin, { links = "", subject = "", topic = "", note = "", scope = "deen", items = null, sourceId = null, status = "listed", permission = false } = {}) {
  ensure();
  const deen = scope === "deen";
  const list = items || (String(links).match(/https?:\/\/[^\s<>"']+/g) || []).map((link) => ({ link }));
  if (!list.length) throw new HttpError(400, "Paste one or more YouTube or Vimeo links, or a link to a video file (https://…/video.mp4).");
  if (!items && list.length > 50) throw new HttpError(400, "Add up to 50 links at a time.");
  if (deen && subject && !FACULTY_IDS.includes(subject)) throw new HttpError(400, "Choose one of Deen Academy's subjects.");
  if (!deen && !subject) throw new HttpError(400, "Choose the subject these videos go under.");
  const added = [], skipped = [];
  for (const it of list) {
    const v = it.parsed || parseLink(it.link);
    if (!v) { skipped.push({ link: it.link, why: "Not a YouTube, Vimeo or video file link" }); continue; }
    if (db.get("SELECT 1 FROM deen_videos WHERE scope=? AND provider=? AND vid=?", scope, v.provider, v.vid)) { skipped.push({ link: it.link, why: "Already in the videos" }); continue; }
    const id = "v_" + randomUUID();
    const ord = (db.get("SELECT MAX(ord) AS n FROM deen_videos WHERE scope=?", scope)?.n || 0) + 1;
    db.run(`INSERT INTO deen_videos (id, url, provider, vid, title, channel, thumb, faculty, topic, note, ord, sorting, added_by, created_at, updated_at, sorted_by, scope, subject, source_id, status, permission)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?,?,?,?,?,?)`,
      id, v.url, v.provider, v.vid, str(it.title, 200), str(it.channel, 120), /^https:\/\//.test(it.thumb || "") ? it.thumb : "", deen ? subject || "aqidah" : "", str(it.topic || topic, 80), str(note || it.why, 300), ord,
      admin?.id || null, now(), now(), subject ? "admin" : "title", scope, deen ? "" : subject, sourceId, status, permission || v.provider === "upload" ? 1 : 0);
    added.push(id);
  }
  // Sorted one after another in the background (a channel can bring hundreds); a subject the administrator chose is kept.
  sortQueue.push(...added.map((id) => ({ id, userId: admin?.id, subject: deen ? subject : "" })));
  drainSorts();
  return { added: added.length, ids: added, skipped, videos: deen && !items ? adminVideos().videos : undefined };
}
const sortQueue = [];
let sortingNow = false;
async function drainSorts() {
  if (sortingNow) return;
  sortingNow = true;
  try {
    while (sortQueue.length) {
      const { id, userId, subject } = sortQueue.shift();
      try {
        await sortVideo(id, userId);
        if (subject) db.run("UPDATE deen_videos SET faculty=?, sorted_by='admin' WHERE id=?", subject, id);
      } catch (e) { console.error("[videos] sort", e.message); }
    }
  } finally { sortingNow = false; }
}

export async function resortVideo(id, admin) {
  ensure();
  if (!db.get("SELECT 1 FROM deen_videos WHERE id=?", id)) throw new HttpError(404, "That video isn't there.");
  db.run("UPDATE deen_videos SET title='', thumb='' WHERE id=? AND sorted_by<>'admin'", id); // fetch the title afresh too
  return adminShape(await sortVideo(id, admin?.id));
}

export function editVideo(id, input = {}) {
  ensure();
  const v = db.get("SELECT * FROM deen_videos WHERE id=?", id);
  if (!v) throw new HttpError(404, "That video isn't there.");
  const deen = (v.scope || "deen") === "deen";
  const faculty = deen && input.subject !== undefined ? String(input.subject) : v.faculty;
  if (deen && !FACULTY_IDS.includes(faculty)) throw new HttpError(400, "Choose one of Deen Academy's subjects.");
  if (!deen && input.subject !== undefined && String(input.subject).trim()) db.run("UPDATE deen_videos SET subject=? WHERE id=?", String(input.subject).trim().slice(0, 120), id);
  const status = input.status !== undefined ? String(input.status) : v.status;
  if (!["listed", "hidden", "suggested"].includes(status)) throw new HttpError(400, "A video is listed or hidden.");
  if (input.permission !== undefined) db.run("UPDATE deen_videos SET permission=? WHERE id=?", input.permission || v.provider === "upload" ? 1 : 0, id);
  const tags = input.tags !== undefined ? (Array.isArray(input.tags) ? input.tags : String(input.tags).split(",")).map((t) => str(t, 30)).filter(Boolean).slice(0, 8) : parse(v.tags, []);
  const changed = input.subject !== undefined || input.topic !== undefined || input.summary !== undefined || input.title !== undefined;
  db.run("UPDATE deen_videos SET title=?, faculty=?, topic=?, summary=?, tags=?, speaker=?, lang=?, stage=?, status=?, ord=?, sorted_by=?, note=?, updated_at=? WHERE id=?",
    input.title !== undefined ? str(input.title, 200) || v.title : v.title, faculty,
    input.topic !== undefined ? str(input.topic, 80) : v.topic, input.summary !== undefined ? str(input.summary, 400) : v.summary, json(tags),
    input.speaker !== undefined ? str(input.speaker, 80) : v.speaker, input.lang !== undefined ? (LANGS.includes(input.lang) ? input.lang : "") : v.lang,
    input.stage !== undefined ? ([1, 2, 3].includes(Number(input.stage)) ? Number(input.stage) : v.stage) : v.stage, status,
    input.ord !== undefined ? Math.round(Number(input.ord) || 0) : v.ord, changed ? "admin" : v.sorted_by, changed ? "" : v.note, now(), id);
  return adminShape(db.get("SELECT * FROM deen_videos WHERE id=?", id));
}

export function deleteVideo(id) {
  ensure();
  for (const f of copyFiles(id)) rmSync(f, { force: true }); // v1.54 Simrah's own copies go with it
  db.run("DELETE FROM deen_videos WHERE id=?", id);
  db.run("DELETE FROM deen_video_views WHERE video_id=?", id);
}

export function adminVideos() {
  ensure();
  const rows = db.all("SELECT * FROM deen_videos WHERE scope='deen' ORDER BY ord DESC, created_at DESC");
  return {
    ai: aiEnabled(), langs: LANGS, subjects: FACULTIES.map((f) => ({ id: f.id, title: f.title })),
    videos: rows.map(adminShape),
    counts: { all: rows.length, listed: rows.filter((r) => r.status === "listed").length, flagged: rows.filter((r) => r.note).length, sorting: rows.filter((r) => r.sorting).length },
  };
}

/** The learner's page: the listed videos, by subject, with a search. */
export function listVideos(user, { subject = "", q = "", limit = 200 } = {}) {
  ensure();
  const rows = db.all("SELECT * FROM deen_videos WHERE scope='deen' AND status='listed' ORDER BY ord DESC, created_at DESC");
  const watched = new Set(db.all("SELECT video_id FROM deen_video_views WHERE user_id=?", user.id).map((r) => r.video_id));
  const words = String(q || "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const match = (v) => (!subject || v.faculty === subject) && words.every((w) => `${v.title} ${v.channel} ${v.topic} ${v.summary} ${v.tags} ${v.speaker}`.toLowerCase().includes(w));
  const counts = Object.fromEntries(FACULTY_IDS.map((id) => [id, rows.filter((r) => r.faculty === id).length]));
  return {
    subjects: FACULTIES.map((f) => ({ id: f.id, title: f.title, ic: f.ic, tone: f.tone, count: counts[f.id] })).filter((s) => s.count),
    total: rows.length, videos: rows.filter(match).slice(0, limit).map((v) => shape(v, watched)),
  };
}

export function videosFor(user, faculty, limit = 4) {
  try { ensure(); } catch { return []; }
  const watched = new Set(db.all("SELECT video_id FROM deen_video_views WHERE user_id=?", user.id).map((r) => r.video_id));
  return db.all("SELECT * FROM deen_videos WHERE scope='deen' AND status='listed' AND faculty=? ORDER BY ord DESC LIMIT ?", faculty, limit).map((v) => shape(v, watched));
}

export function watchVideo(user, id) {
  ensure();
  const v = db.get("SELECT * FROM deen_videos WHERE id=? AND (status='listed' OR ?)", id, user.role === "admin" ? 1 : 0);
  if (!v) throw new HttpError(404, "That video isn't there.");
  const watched = new Set(db.all("SELECT video_id FROM deen_video_views WHERE user_id=?", user.id).map((r) => r.video_id));
  const related = (v.scope === "deen"
    ? db.all("SELECT * FROM deen_videos WHERE scope='deen' AND status='listed' AND faculty=? AND id<>? ORDER BY ord DESC LIMIT 6", v.faculty, v.id)
    : db.all("SELECT * FROM deen_videos WHERE scope=? AND subject=? AND status='listed' AND id<>? ORDER BY ord DESC LIMIT 6", v.scope, v.subject, v.id)).map((r) => shape(r, watched));
  return { video: shape(v, watched), related };
}

export function markWatched(user, id) {
  ensure();
  if (!db.get("SELECT 1 FROM deen_videos WHERE id=?", id)) throw new HttpError(404, "That video isn't there.");
  const fresh = db.run("INSERT OR IGNORE INTO deen_video_views (user_id, video_id, at) VALUES (?,?,?)", user.id, id, now());
  if (fresh?.changes) db.run("UPDATE deen_videos SET views=views+1 WHERE id=?", id);
  return { watched: true };
}
