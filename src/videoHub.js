// v1.54 videos across the app: the Islamic videos of My Deen, the School hub's subjects and the university courses.
//
// The administrator (only the administrator, for now) adds videos to a subject in four ways:
//   - links to single videos (YouTube, Vimeo, or a video file on the web);
//   - a whole YouTube channel or playlist (video_sources), which Simrah looks at again each day for new videos;
//   - a video file uploaded from the phone or computer;
//   - Simrah's suggestions: she searches YouTube (with a YouTube API key) or the web (with a web-search AI) for videos
//     on a subject, and they wait (status 'suggested') until the administrator approves or removes each one.
//
// Low-data copies. For a video the administrator owns or has the owner's permission for (the "permission" tick; an
// uploaded file always has it), Simrah keeps her own copies on this server: a 240p video (H.264, about 3 to 5 MB a
// minute… far less than YouTube's lowest) and an MP3 of the sound alone (32 kbit/s mono, about 0.25 MB a minute), so a
// learner can watch or just listen. This needs ffmpeg on the server, and yt-dlp to fetch from YouTube or Vimeo; both
// are looked for (or set in Keys & services) and the admin page says plainly when they are missing. Videos without the
// tick, or when the tools are missing, play in YouTube's (or Vimeo's) own player, as before. Copies are made one at a
// time, so a big channel never takes the whole server.
import { COURSES as FAITH_COURSES } from "../public/js/faith/school.js";
import { canFaith } from "./faith.js";
import { ensure as ensurePro } from "./pro/store.js";
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, createWriteStream } from "node:fs";
import { createGunzip } from "node:zlib";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { aiEnabled, config, webSearchEnabled } from "./config.js";
import { completeJsonFull } from "./engine/ai.js";
import { db, now } from "./db.js";
import { HttpError, saveBody } from "./http.js";
import { SUBJECTS } from "./data/curriculum.js";
import { IJMB_ONLY, IJMB_SYLLABUS } from "./data/ijmb.js";
import { FACULTIES, facultyById } from "../public/js/deen/faculties.js";
import { ACADEMIES, academySubject } from "../public/js/deen/academy.js";
import { TRACKS } from "../public/js/deen/school.js";
import { SUBJECTS as KNOWLEDGE } from "../public/js/deen/knowledge.js";
import { CREDENTIALS } from "./data/certifications.js";
import { PAPERS } from "./data/promotion.js";
import { twinIds } from "./university.js";
import { addVideos as saveVideos, adminShape, copyFiles, ensure as ensureVideos, parseLink, videosDir } from "./deenVideos.js";

// v2.14 Deen Academy is one area for every deen video (its subjects, books, and the Nikah and Usrah academies); the separate
// "Islamic videos" and "Nikah & Usrah" areas are gone. Certifications and professional courses are new.
export const SCOPES = ["deen", "school", "uni", "cert", "faith"]; // v2.92 My Faith
const SCOPE_NAMES = { deen: "Deen Academy", school: "School hub", uni: "University courses", cert: "Certifications & courses", faith: "My Faith" };
const str = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const scopeOf = (s) => { if (!SCOPES.includes(s)) throw new HttpError(400, "Choose Deen Academy, the School hub, university courses, certifications or My Faith."); return s; };

let made = false;
function ensure() {
  ensureVideos();
  if (made) return;
  db.exec(`CREATE TABLE IF NOT EXISTS video_sources (
    id TEXT PRIMARY KEY, scope TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL, ref TEXT NOT NULL, url TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
    permission INTEGER NOT NULL DEFAULT 0, review INTEGER NOT NULL DEFAULT 0, max_items INTEGER NOT NULL DEFAULT 50, status TEXT NOT NULL DEFAULT 'active',
    found INTEGER NOT NULL DEFAULT 0, added INTEGER NOT NULL DEFAULT 0, last_checked TEXT, last_error TEXT NOT NULL DEFAULT '', checking INTEGER NOT NULL DEFAULT 0,
    added_by TEXT, created_at TEXT NOT NULL)`);
  // Keep school video mapping on the same pathway as the lesson it supports.
  for (const [table, column] of [["deen_videos", "track"], ["video_sources", "track"]]) {
    try { if (!db.all(`PRAGMA table_info(${table})`).some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} TEXT NOT NULL DEFAULT ''`); } catch { /* older database adapters may not expose PRAGMA */ }
  }
  try { if (!db.all("PRAGMA table_info(deen_videos)").some((c) => c.name === "lesson")) db.exec("ALTER TABLE deen_videos ADD COLUMN lesson TEXT NOT NULL DEFAULT ''"); } catch { /* adapter without PRAGMA */ }
  // v2.14 Nikah & Usrah videos now belong to Deen Academy (under Marriage and family, keeping their academy subject)
  try {
    db.run("UPDATE OR IGNORE deen_videos SET scope='deen', faculty='family' WHERE scope='family'");
    db.run("DELETE FROM deen_videos WHERE scope='family'");
    db.run("UPDATE video_sources SET scope='deen' WHERE scope='family'");
  } catch (e) { console.warn("[videos] merge into Deen Academy", e.message); }
  db.run("UPDATE deen_videos SET copy='queued' WHERE copy='working'"); // a copy cut short by a restart starts again
  db.run("UPDATE video_sources SET checking=0");
  made = true;
}

/* ---------- subjects a video can go under ---------- */

/** Professional-certification courses Simrah has built (they are university-style courses at the level "Professional certification"). */
function certCourses() {
  try {
    return db.all("SELECT id, title, institution, about FROM uni_courses WHERE level='Professional certification' ORDER BY title").map((c) => ({
      id: c.id, title: c.title, group: c.institution || "Professional certifications", cred: /\[Simrah credential:([^\]]+)\]/.exec(c.about || "")?.[1] || "" }));
  } catch { return []; }
}
function uniCourses() {
  try { return db.all("SELECT id, code, title, institution, programme, level FROM uni_courses ORDER BY updated_at DESC LIMIT 600"); } catch { return []; }
}
/** The subjects of a scope, for the admin page's pickers. */
/** v2.93 Professional Center courses hold videos too: "prog-" and the course id. */
const proCourses = () => { try { ensurePro(); return db.all("SELECT id, name, body FROM pro_courses WHERE note<>'removed' ORDER BY kind, name"); } catch { return []; } };
export function subjectsOf(scope) {
  if (scope === "deen") return [
    ...FACULTIES.map((f) => ({ id: f.id, title: f.title, group: "Deen Academy" })),
    ...Object.values(ACADEMIES).flatMap((a) => a.subjects.map((s) => ({ id: s.id, title: s.title, group: a.name }))),
  ];
  if (scope === "faith") return [{ id: "general", title: "Worship, sermons and encouragement", group: "My Faith" }, ...FAITH_COURSES.map((c) => ({ id: c.id, title: c.title, group: "School of Faith" }))];
  if (scope === "cert") {
    const built = certCourses();
    const have = new Set(built.map((c) => c.cred));
    return [
      { id: "general", title: "Other professional courses and certifications", group: "General" },
      ...proCourses().map((c) => ({ id: `prog-${c.id}`, title: c.name, group: "Professional Center" })),
      ...built.map((c) => ({ id: c.id, title: c.title, group: c.group })),
      ...PAPERS.map((p) => ({ id: `promo-${p.id}`, title: p.name, group: "Promotion exams" })),
      ...CREDENTIALS.filter((c) => !have.has(c.id)).map((c) => ({ id: `cred-${c.id}`, title: c.name, group: c.body || "Professional certifications" })),
    ];
  }
  if (scope === "school") {
    const junior = SUBJECTS.filter((s) => s.stage === "junior").map((s) => ({ id: s.id, track: "junior", title: `${s.emoji ? `${s.emoji} ` : ""}${s.name}`, group: "JSS / BECE" }));
    const senior = SUBJECTS.filter((s) => s.stage !== "junior").map((s) => ({ id: s.id, track: "secondary", title: `${s.emoji ? `${s.emoji} ` : ""}${s.name}`, group: "SS / WAEC / NECO" }));
    const jamb = SUBJECTS.filter((s) => s.jamb?.length).map((s) => ({ id: s.id, track: "jamb", title: `${s.emoji ? `${s.emoji} ` : ""}${s.name}`, group: "JAMB" }));
    const byId = new Map([...SUBJECTS, ...IJMB_ONLY].map((s) => [s.id, s]));
    const ijmb = Object.keys(IJMB_SYLLABUS).map((id) => byId.get(id)).filter(Boolean)
      .map((s) => ({ id: s.id, track: "ijmb", title: `${s.emoji ? `${s.emoji} ` : ""}${s.name}`, group: "IJMB A-Level" }));
    return [...junior, ...senior, ...jamb, ...ijmb];
  }
  return uniCourses().map((c) => ({ id: c.id, title: [c.code, c.title].filter(Boolean).join(" "), group: [c.institution, c.programme, c.level].filter(Boolean).join(" · ") }));
}
function subjectTitle(scope, id) {
  if (scope === "deen") return facultyById(id)?.title || academySubject(id)?.subject.title || "";
  if (scope === "faith") return id === "general" ? "Worship, sermons and encouragement" : FAITH_COURSES.find((c) => c.id === id)?.title || "";
  if (scope === "cert") {
    if (id === "general") return "Other professional courses and certifications";
    if (/^prog-/.test(id)) return proCourses().find((c) => `prog-${c.id}` === id)?.name || "";
    if (/^promo-/.test(id)) return PAPERS.find((p) => `promo-${p.id}` === id)?.name || "";
    if (/^cred-/.test(id)) return CREDENTIALS.find((c) => `cred-${c.id}` === id)?.name || "";
    return certCourses().find((c) => c.id === id)?.title || "";
  }
  if (scope === "school") return [...SUBJECTS, ...IJMB_ONLY].find((s) => s.id === id)?.name || "";
  const c = uniCourses().find((x) => x.id === id) || (() => { try { return db.get("SELECT code, title FROM uni_courses WHERE id=?", id); } catch { return null; } })();
  return c ? [c.code, c.title].filter(Boolean).join(" ") : "";
}
function checkSubject(scope, subject, { optional = false } = {}) {
  if (!subject && optional && scope === "deen") return "";
  if (!subject || !subjectTitle(scope, subject)) throw new HttpError(400, scope === "uni" ? "Choose the university course these videos go under." : "Choose the subject these videos go under.");
  return subject;
}

/* Match a video's title to an existing lesson in the selected school subject or university course. */
const MAP_STOP = new Set("the a an and or of to in on for from with by at into part lesson topic introduction overview use using how what why this that are is be as about basics basic guide complete full exam examination".split(" "));
const mapWords = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !MAP_STOP.has(w));
const schoolTrack = (v) => ["junior", "secondary", "jamb", "ijmb"].includes(String(v || "")) ? String(v) : "secondary";
function lessonCandidates(scope, subject, track = "") {
  if (scope === "faith" || /^prog-/.test(subject)) return lessonsOf(scope, subject).map((l) => ({ title: l.title, tokens: [...new Set(mapWords(l.title))] }));
  try {
    const rows = db.all("SELECT t.title,p.syllabus FROM topics t JOIN packs p ON p.id=t.pack_id WHERE t.skipped=0 AND p.syllabus IS NOT NULL ORDER BY t.ord");
    return rows.flatMap((row) => {
      let syllabus;
      try { syllabus = JSON.parse(row.syllabus); } catch { return []; }
      const schoolMatch = scope !== "school" || (() => {
        const t = syllabus.track || "";
        if (track === "jamb") return t === "jamb";
        if (track === "ijmb") return t === "ijmb";
        if (track === "junior") return t === "bece" || (t === "class" && /^JSS/.test(syllabus.cls || ""));
        return t === "waec" || t === "neco" || (t === "class" && /^SS/.test(syllabus.cls || ""));
      })();
      const target = ["school", "uni", "cert"].includes(scope) && (syllabus.subject === subject || syllabus.subject === `uni:${subject}`) && schoolMatch;
      return target ? [{ title: row.title, tokens: [...new Set(mapWords(row.title))] }] : [];
    });
  } catch { return []; }
}
function bestLessonMatch(title, candidates) {
  const words = [...new Set(mapWords(title))];
  if (!words.length) return "";
  let best = { score: 0, title: "" };
  for (const candidate of candidates) {
    const overlap = words.filter((w) => candidate.tokens.includes(w)).length;
    const score = overlap / Math.min(words.length, candidate.tokens.length || 1);
    if (score > best.score) best = { score, title: candidate.title };
  }
  return best.score >= (words.length === 1 ? 1 : 0.75) ? best.title : "";
}
async function aiMapVideos(scope, subject, track, videos, candidates, userId = null) {
  if (!videos.length || !candidates.length || !aiEnabled()) return 0;
  try {
    const { data } = await completeJsonFull({
      system: "Map every supplied educational video to exactly one best-fitting lesson title from the supplied pathway and lesson list. Return valid JSON only. Do not invent lesson titles or video IDs. Include one match for each video.",
      purpose: "video-map", userId, maxTokens: 4000, timeoutMs: 120_000, maxSources: 0, rateLimitRetries: 0,
      messages: [{ role: "user", parts: [{ text: JSON.stringify({ pathway: track, subject: subjectTitle(scope, subject), videos: videos.map(({ id, title }) => ({ id, title })), lessonTitles: candidates.map((c) => c.title), output: { matches: [{ videoId: "existing video id", lessonTitle: "one exact title from lessonTitles" }] } }) }] }],
    });
    let count = 0;
    for (const m of Array.isArray(data?.matches) ? data.matches : []) {
      if (!videos.some((v) => v.id === m.videoId) || !candidates.some((c) => c.title === m.lessonTitle)) continue;
      db.run("UPDATE deen_videos SET topic=? WHERE id=? AND trim(COALESCE(topic,''))=''", m.lessonTitle, m.videoId);
      count++;
    }
    return count;
  } catch (e) { console.warn("[videos] automatic lesson mapping", e.message); return 0; }
}
export async function mapExistingVideos(scope, subject, track = "", userId = null) {
  scopeOf(scope);
  checkSubject(scope, String(subject || ""));
  if (scope === "deen") return { ...mapDeenVideos(), availableLessons: lessonsOf("deen", String(subject)).length };
  if (!["school", "uni", "cert"].includes(scope)) throw new HttpError(400, "Choose a scope to match videos to lessons.");
  track = scope === "school" ? schoolTrack(track) : "";
  const candidates = lessonCandidates(scope, String(subject), track);
  if (!candidates.length) return { mapped: 0, availableLessons: 0 };
  const videos = db.all("SELECT id,title FROM deen_videos WHERE scope=? AND subject=? AND (?='' OR track=? OR track='') AND trim(COALESCE(topic,''))=''", scope, String(subject), track, track);
  let mapped = 0;
  for (const video of videos) {
    const lesson = bestLessonMatch(video.title, candidates);
    if (lesson) { db.run("UPDATE deen_videos SET topic=? WHERE id=?", lesson, video.id); mapped++; }
  }
  const remaining = db.all("SELECT id,title FROM deen_videos WHERE scope=? AND subject=? AND (?='' OR track=? OR track='') AND trim(COALESCE(topic,''))=''", scope, String(subject), track, track);
  const aiMapped = await aiMapVideos(scope, subject, track, remaining, candidates, userId);
  return { mapped: mapped + aiMapped, availableLessons: candidates.length, aiMapped };
}
function addVideos(admin, payload) {
  // A Deen Academy video goes under one of its subjects (a faculty) or a Nikah / Usrah academy subject (kept under Marriage and family).
  const academy = payload.scope === "deen" && payload.subject && academySubject(payload.subject) ? payload.subject : "";
  const out = saveVideos(admin, academy ? { ...payload, subject: "family" } : payload);
  if (out.ids?.length && academy) for (const id of out.ids) db.run("UPDATE deen_videos SET subject=? WHERE id=?", academy, id);
  if (out.ids?.length && payload.lesson) for (const id of out.ids) db.run("UPDATE deen_videos SET lesson=? WHERE id=?", str(payload.lesson, 120), id);
  if (out.ids?.length && ["school", "uni", "cert"].includes(payload.scope) && payload.subject) {
    const track = payload.scope === "school" ? schoolTrack(payload.track) : "";
    for (const id of out.ids) if (payload.scope === "school") db.run("UPDATE deen_videos SET track=? WHERE id=?", track, id);
    void mapExistingVideos(payload.scope, payload.subject, track, admin?.id || null);
  }
  if (out.ids?.length && payload.scope === "deen") setTimeout(() => { try { mapDeenVideos(); } catch { /* next pass */ } }, 25_000);
  if (out.ids?.length && payload.scope !== "deen") queueVideoMapping(30_000); // anything the first pass couldn't place
  return out;
}
/** Used when a Deen Academy video is edited: a Nikah / Usrah subject is kept in the subject column. */
export function prepareDeenEdit(id, input = {}) {
  ensure();
  const v = db.get("SELECT scope FROM deen_videos WHERE id=?", id);
  if (!v || (v.scope || "deen") !== "deen") return input;
  const out = { ...input };
  if (out.subject !== undefined) {
    const academy = academySubject(String(out.subject)) ? String(out.subject) : "";
    db.run("UPDATE deen_videos SET subject=? WHERE id=?", academy, id);
    if (academy) out.subject = "family";
  }
  if (out.lesson !== undefined) { db.run("UPDATE deen_videos SET lesson=? WHERE id=?", str(out.lesson, 120), id); delete out.lesson; }
  return out;
}
export function setVideoTrack(id, track) {
  ensure();
  db.run("UPDATE deen_videos SET track=? WHERE id=?", schoolTrack(track), id);
}

/* ---------- the tools on the server: ffmpeg and yt-dlp ---------- */

// v1.54.1 a copy Simrah installed herself in DATA_DIR/bin (Install ffmpeg on this server) is used when no path is set.
const binDir = () => resolve(config.dataDir, "bin");
const own = (name) => { const f = resolve(binDir(), name); return existsSync(f) ? f : null; };
// a path set in Keys & services wins, unless that file isn't there and Simrah installed her own copy
const pick = (set, name) => (set && (!set.includes("/") || existsSync(set)) ? set : own(name) || set || name);
const ffmpegCmd = () => pick(process.env.FFMPEG_PATH, "ffmpeg");
const ytdlpCmd = () => pick(process.env.YTDLP_PATH, "yt-dlp");
// yt-dlp's single-file build unpacks itself into the temporary folder, which many cPanel hosts mount "noexec":
// it gets one in the data folder instead.
const toolEnv = () => { const t = resolve(config.dataDir, "tmp"); try { mkdirSync(t, { recursive: true }); } catch { /* read-only */ } return { ...process.env, TMPDIR: t }; };
function run(cmd, args, { timeoutMs = 15_000, onErr } = {}) {
  return new Promise((ok) => {
    let out = "", err = "", done = false;
    let child;
    try { child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], env: toolEnv() }); } catch (e) { return ok({ code: -1, out, err: e.message }); }
    const timer = setTimeout(() => { if (!done) child.kill("SIGKILL"); }, timeoutMs);
    child.stdout.on("data", (d) => { out = (out + d).slice(-20000); });
    child.stderr.on("data", (d) => { err = (err + d).slice(-20000); onErr?.(String(d)); });
    child.on("error", (e) => { done = true; clearTimeout(timer); ok({ code: -1, out, err: e.message }); });
    child.on("close", (code) => { done = true; clearTimeout(timer); ok({ code, out, err }); });
  });
}
let tools = null, toolsAt = 0;
/** Whether ffmpeg (with an MP3 encoder) and yt-dlp can run here. Checked at most every 10 minutes. */
export async function toolStatus(force = false) {
  if (tools && !force && Date.now() - toolsAt < 3_600_000) return tools;
  // One at a time: yt-dlp's single-file build starts several processes of its own, and ffmpeg starts a thread per core.
  const ff = await run(ffmpegCmd(), ["-hide_banner", "-version"]);
  const enc = ff.code === 0 ? await run(ffmpegCmd(), ["-hide_banner", "-threads", "1", "-encoders"]) : { code: -1, out: "" };
  const yt = await run(ytdlpCmd(), ["--version"]);
  tools = {
    ffmpeg: ff.code === 0, ffmpegVersion: ff.code === 0 ? str(ff.out.split("\n")[0], 80) : "", mp3: enc.code === 0 && /libmp3lame/.test(enc.out), h264: enc.code === 0 && /libx264/.test(enc.out),
    ytdlp: yt.code === 0, ytdlpVersion: yt.code === 0 ? str(yt.out, 30) : "",
    ffmpegPath: ffmpegCmd(), ytdlpPath: ytdlpCmd(), ffmpegError: ff.code === 0 ? "" : str(ff.err, 200), ytdlpError: yt.code === 0 ? "" : str(yt.err, 200),
    platform: process.platform, arch: process.arch, binDir: binDir(), installable: process.platform === "linux" && ["x64", "arm64"].includes(process.arch),
  };
  toolsAt = Date.now();
  return tools;
}

/* ---------- v1.54.1 installing ffmpeg and yt-dlp from the app (cPanel has no package manager for its users) ---------- */

// Ready-made single-file Linux builds that need nothing installed: ffmpeg (with x264 and MP3) from the ffmpeg-static
// project, and yt-dlp's own standalone build. Both are fetched from their GitHub releases.
const TOOL_URLS = {
  ffmpeg: { x64: "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-linux-x64.gz", arm64: "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-linux-arm64.gz" },
  "yt-dlp": { x64: "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux", arm64: "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux_aarch64" },
};
const urlOf = (name) => (name === "ffmpeg" ? process.env.VIDEO_TOOLS_FFMPEG_URL : process.env.VIDEO_TOOLS_YTDLP_URL) || TOOL_URLS[name][process.arch];
let install = { state: "idle" };
export const installState = () => install;

async function fetchTool(name) {
  const url = urlOf(name);
  if (!url) throw new Error(`There's no ready-made ${name} for this server (${process.platform} ${process.arch}).`);
  mkdirSync(binDir(), { recursive: true });
  const tmp = resolve(binDir(), `${name}.download`), dest = resolve(binDir(), name);
  install = { ...install, step: `Downloading ${name}…`, got: 0, total: 0 };
  let r;
  try { r = await fetch(url, { signal: AbortSignal.timeout(20 * 60_000), redirect: "follow" }); } catch (e) { throw new Error(`This server couldn't download ${name} (${e.cause?.code || e.message}). Your host may block downloads; use the manual steps below.`); }
  if (!r.ok || !r.body) throw new Error(`The download of ${name} failed (${r.status}).`);
  install.total = Number(r.headers.get("content-length")) || 0;
  const count = new (await import("node:stream")).Transform({ transform(chunk, _e, cb) { install.got += chunk.length; cb(null, chunk); } });
  try {
    await pipeline(Readable.fromWeb(r.body), count, ...(/\.gz$/.test(new URL(url).pathname) ? [createGunzip()] : []), createWriteStream(tmp, { mode: 0o755 }));
  } catch (e) { rmSync(tmp, { force: true }); throw new Error(/ENOSPC|EDQUOT/.test(e.code || e.message) ? "The hosting account is out of disk space." : `The download of ${name} was cut off (${e.code || e.message}). Try again.`); }
  chmodSync(tmp, 0o755);
  install.step = `Checking ${name}…`;
  const v = await run(tmp, [name === "ffmpeg" ? "-version" : "--version"], { timeoutMs: 60_000 });
  if (v.code !== 0) {
    rmSync(tmp, { force: true });
    const why = /EACCES|permission denied/i.test(v.err) ? "your host doesn't allow programs to run from the data folder (it is mounted noexec)"
      : /ENOMEM|Cannot allocate|resource/i.test(v.err) ? "your host's memory or process limit stopped it" : str(v.err, 160) || `it stopped with code ${v.code}`;
    throw new Error(`${name} was downloaded but couldn't run: ${why}. Ask your host to install ffmpeg, or to allow it.`);
  }
  rmSync(dest, { force: true });
  renameSync(tmp, dest);
}

/** Downloads ffmpeg and yt-dlp into DATA_DIR/bin, checks they run, and uses them. One install at a time. */
export function installTools({ which = ["ffmpeg", "yt-dlp"] } = {}) {
  if (install.state === "working") return install;
  if (process.platform !== "linux" || !TOOL_URLS.ffmpeg[process.arch]) throw new HttpError(400, `Simrah can only install these on a Linux server (this one is ${process.platform} ${process.arch}).`);
  const list = which.filter((x) => TOOL_URLS[x]);
  install = { state: "working", step: "Starting…", got: 0, total: 0, done: [], at: now() };
  (async () => {
    const failed = [];
    for (const name of list) {
      try { await fetchTool(name); install.done.push(name); } catch (e) { failed.push(`${e.message}`); }
    }
    tools = null;
    const t = await toolStatus(true);
    install = { state: failed.length && !install.done.length ? "failed" : "done", done: install.done, error: failed.join(" "), at: now(), tools: t };
    if (t.ffmpeg) retryToolFailures(); // copies that waited for ffmpeg start now
  })().catch((e) => { install = { state: "failed", error: e.message, at: now() }; });
  return install;
}

/** Copies that failed only because ffmpeg or yt-dlp was missing are tried again. */
export function retryToolFailures() {
  ensure();
  const r = db.run("UPDATE deen_videos SET copy='queued', copy_note='' WHERE copy='failed' AND (copy_note LIKE '%ffmpeg%' OR copy_note LIKE '%yt-dlp%')");
  drainCopies();
  return r?.changes || 0;
}

/* ---------- low-data copies ---------- */

const dir = () => { const d = videosDir(); mkdirSync(d, { recursive: true }); return d; };
export function diskUsed() {
  try { return readdirSync(videosDir()).reduce((n, f) => n + (statSync(resolve(videosDir(), f)).size || 0), 0); } catch { return 0; }
}

/** Ask Simrah to make (or make again) the copies of one video. It must have the permission tick. */
export function queueCopy(id) {
  ensure();
  const v = db.get("SELECT * FROM deen_videos WHERE id=?", id);
  if (!v) throw new HttpError(404, "That video isn't there.");
  if (!v.permission) throw new HttpError(400, "Tick “I own this or have the owner's permission” first. Without it the video plays in YouTube's own player.");
  db.run("UPDATE deen_videos SET copy='queued', copy_note='', updated_at=? WHERE id=?", now(), id);
  drainCopies();
  return adminShape(db.get("SELECT * FROM deen_videos WHERE id=?", id));
}
export function dropCopy(id) {
  ensure();
  const [mp4, mp3] = copyFiles(id);
  rmSync(mp4, { force: true }); rmSync(mp3, { force: true });
  db.run("UPDATE deen_videos SET copy='', copy_note='', video_bytes=0, audio_bytes=0 WHERE id=?", id);
  const v = db.get("SELECT * FROM deen_videos WHERE id=?", id);
  return v ? adminShape(v) : null;
}

let copying = null;
async function drainCopies() {
  if (copying) return;
  copying = true;
  try {
    for (;;) {
      const v = db.get("SELECT * FROM deen_videos WHERE copy='queued' ORDER BY updated_at LIMIT 1");
      if (!v) break;
      db.run("UPDATE deen_videos SET copy='working', copy_note='Starting…' WHERE id=?", v.id);
      try { await makeCopy(v); } catch (e) {
        db.run("UPDATE deen_videos SET copy='failed', copy_note=? WHERE id=?", str(e.message, 300), v.id);
        console.error("[videos] copy", v.id, e.message);
      }
    }
  } finally { copying = null; }
}
const note = (id, text) => db.run("UPDATE deen_videos SET copy_note=? WHERE id=?", str(text, 300), id);
const secs = (t) => { const m = /(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(t || ""); return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0; };

async function fetchOriginal(v, src) {
  if (v.provider === "upload") {
    if (!existsSync(src)) throw new Error("The uploaded file isn't on the server any more. Upload it again.");
    return;
  }
  if (v.provider === "file") {
    note(v.id, "Downloading the video file…");
    const r = await fetch(v.url, { signal: AbortSignal.timeout(3 * 3600_000) });
    if (!r.ok || !r.body) throw new Error(`The video file didn't download (${r.status}).`);
    await pipeline(Readable.fromWeb(r.body), createWriteStream(src));
    return;
  }
  const t = await toolStatus();
  if (!t.ytdlp) throw new Error("This server can't fetch videos from YouTube or Vimeo: yt-dlp isn't installed. Upload the video file instead, or ask your host to install yt-dlp (then set its path in Keys & services).");
  note(v.id, "Fetching from " + (v.provider === "vimeo" ? "Vimeo" : "YouTube") + "…");
  const base = resolve(dir(), `${v.id}.dl`);
  const r = await run(ytdlpCmd(), ["--no-playlist", "--no-progress", "-f", "b[height<=480]/bv*[height<=480]+ba/b", "--merge-output-format", "mp4", ...(t.ffmpeg ? ["--ffmpeg-location", ffmpegCmd()] : []), "-o", `${base}.%(ext)s`, v.url], { timeoutMs: 3 * 3600_000 });
  const got = readdirSync(dir()).find((f) => f.startsWith(`${v.id}.dl.`) && !f.endsWith(".part"));
  if (r.code !== 0 || !got) {
    for (const f of readdirSync(dir()).filter((f) => f.startsWith(`${v.id}.dl.`))) rmSync(resolve(dir(), f), { force: true });
    throw new Error(`The video couldn't be fetched: ${str(r.err.split("\n").filter((l) => /ERROR/.test(l)).pop() || r.err.split("\n").filter(Boolean).pop() || "no reason given", 220)}`);
  }
  renameSync(resolve(dir(), got), src);
}

async function makeCopy(v) {
  const t = await toolStatus();
  if (!t.ffmpeg) throw new Error("This server has no ffmpeg, so Simrah can't make 240p or MP3 copies. Ask your host to install ffmpeg, or put a static ffmpeg in the data folder and set its path in Keys & services. Until then the video plays in YouTube's player.");
  const [mp4, mp3, src] = copyFiles(v.id);
  dir();
  if (!existsSync(src) || v.provider !== "upload") { if (v.provider !== "upload") rmSync(src, { force: true }); await fetchOriginal(v, src); }
  let total = 0;
  const progress = (label) => (chunk) => {
    total = total || secs(/Duration: ([\d:.]+)/.exec(chunk)?.[1]);
    const at = secs(/time=([\d:.]+)/.exec(chunk)?.[1]);
    if (at && total) note(v.id, `${label} ${Math.min(99, Math.round((at / total) * 100))}%`);
  };
  note(v.id, "Making the 240p video…");
  const vtmp = `${mp4}.tmp.mp4`, atmp = `${mp3}.tmp.mp3`;
  // cPanel/shared hosts often have very small per-process memory limits. The old
  // output thread cap did not limit decoder/filter workers, which FFmpeg may size
  // from a large phone camera's original resolution. Cap each stage explicitly.
  const vr = await run(ffmpegCmd(), ["-hide_banner", "-nostdin", "-y", "-threads", "1", "-filter_threads", "1", "-filter_complex_threads", "1", "-i", src,
    "-vf", "scale=w=426:h=240:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2", "-r", "24",
    ...(t.h264 ? ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "31", "-profile:v", "main", "-pix_fmt", "yuv420p", "-threads:v", "1", "-x264-params", "threads=1:lookahead_threads=1:sliced_threads=1"] : ["-c:v", "mpeg4", "-q:v", "9", "-threads:v", "1"]),
    "-c:a", "aac", "-ac", "1", "-b:a", "40k", "-threads:a", "1", "-movflags", "+faststart", vtmp], { timeoutMs: 4 * 3600_000, onErr: progress("Making the 240p video…") });
  if (vr.code !== 0 || !existsSync(vtmp)) { rmSync(vtmp, { force: true }); throw new Error(`ffmpeg couldn't make the 240p video: ${str(vr.err.split("\n").filter(Boolean).pop(), 200)}`); }
  total = total || secs(/Duration: ([\d:.]+)/.exec(vr.err)?.[1]);
  note(v.id, "Making the MP3…");
  const ar = await run(ffmpegCmd(), ["-hide_banner", "-nostdin", "-y", "-threads", "1", "-i", src, "-vn", "-ac", "1", "-ar", "22050", ...(t.mp3 ? ["-c:a", "libmp3lame", "-b:a", "32k"] : ["-c:a", "mp3", "-b:a", "32k"]), "-threads", "1", atmp],
    { timeoutMs: 2 * 3600_000, onErr: progress("Making the MP3…") });
  const audioOk = ar.code === 0 && existsSync(atmp);
  if (!audioOk) rmSync(atmp, { force: true });
  renameSync(vtmp, mp4);
  if (audioOk) renameSync(atmp, mp3);
  rmSync(src, { force: true }); // the original is not kept: only the small copies
  const vb = statSync(mp4).size, ab = audioOk ? statSync(mp3).size : 0;
  db.run("UPDATE deen_videos SET copy='ready', copy_note=?, video_bytes=?, audio_bytes=?, seconds=?, updated_at=? WHERE id=?",
    audioOk ? "" : "The MP3 couldn't be made (this ffmpeg has no MP3 encoder); the 240p video is ready.", vb, ab, Math.round(total) || 0, now(), v.id);
}

/** Saves an uploaded video file and queues its copies. The file itself is never shown to learners, only the copies. */
export async function uploadVideo(admin, req, { scope, subject, track = "", topic = "", lesson = "", title }) {
  ensure();
  scopeOf(scope);
  checkSubject(scope, subject, { optional: true });
  const id = "v_" + randomUUID();
  const [, , src] = copyFiles(id);
  dir();
  await saveBody(req, src, 2048 * 1048576);
  const out = addVideos(admin, { scope, subject, track, topic: str(topic, 80), lesson, items: [{ link: "", parsed: { provider: "upload", vid: id, url: `/api/videos/${id}/file/video` }, title: str(title, 200) || "A video" }], permission: true });
  const newId = out.ids[0];
  if (!newId) { rmSync(src, { force: true }); throw new HttpError(400, "That video couldn't be added."); }
  renameSync(src, copyFiles(newId)[2]);
  return queueCopy(newId);
}

/** The file a learner plays: the 240p video or the MP3. Returns { dir, name } or null. */
export function copyFile(user, id, kind) {
  ensure();
  const v = db.get("SELECT id, status, copy FROM deen_videos WHERE id=?", id);
  if (!v || v.copy !== "ready" || (v.status !== "listed" && user.role !== "admin")) return null;
  const f = copyFiles(v.id)[kind === "audio" ? 1 : 0];
  return existsSync(f) ? { dir: videosDir(), name: f.slice(videosDir().length) } : null;
}

/** Links the administrator pasted, for a subject of a scope; with the tick, their copies are asked for at once. */
export function addLinks(admin, { scope = "deen", subject = "", track = "", topic = "", lesson = "", links = "", note = "", permission = false } = {}) {
  ensure();
  scopeOf(scope);
  checkSubject(scope, String(subject || ""), { optional: true });
  const out = addVideos(admin, { scope, subject: String(subject || ""), track, topic: str(topic, 80), lesson, links, note, permission: !!permission });
  if (permission) for (const id of out.ids) { try { queueCopy(id); } catch { /* listed; copies can be asked for later */ } }
  return out;
}

/* ---------- YouTube channels and playlists ---------- */

/** A channel or playlist link: { kind, ref, handle, url } or null. */
export function parseSource(raw) {
  let u;
  try { u = new URL(String(raw || "").trim()); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  if (host !== "youtube.com") return null;
  const list = u.searchParams.get("list");
  if (list && /^[\w-]{10,64}$/.test(list)) return { kind: "playlist", ref: list, url: `https://www.youtube.com/playlist?list=${list}` };
  let m = u.pathname.match(/^\/channel\/(UC[\w-]{22})/);
  if (m) return { kind: "channel", ref: m[1], url: `https://www.youtube.com/channel/${m[1]}` };
  m = u.pathname.match(/^\/(@[\w.%-]{2,100}|c\/[^/]{1,100}|user\/[^/]{1,100})/);
  if (m) return { kind: "channel", ref: "", handle: decodeURIComponent(m[1]), url: `https://www.youtube.com/${m[1]}` };
  return null;
}
const ytKey = () => process.env.YOUTUBE_API_KEY || "";
async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(15_000), headers: { accept: "application/json" } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.message ? `YouTube said: ${str(d.error.message, 160)}` : `YouTube answered ${r.status}.`);
  return d;
}
const decode = (s) => String(s || "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));

/** Finds a channel's id (UC…) and name from a handle (@name) or an old /c/ or /user/ address. */
async function resolveChannel(src) {
  if (src.ref) return src;
  if (ytKey() && src.handle.startsWith("@")) {
    const d = await getJson(`https://www.googleapis.com/youtube/v3/channels?part=snippet&forHandle=${encodeURIComponent(src.handle)}&key=${ytKey()}`);
    if (d.items?.[0]?.id) return { ...src, ref: d.items[0].id, title: str(d.items[0].snippet?.title, 160) };
  }
  const r = await fetch(src.url, { signal: AbortSignal.timeout(15_000), headers: { "accept-language": "en", "user-agent": "Mozilla/5.0 (compatible; Simrah)" } });
  const html = await r.text();
  const id = /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/.exec(html)?.[1] || /"externalId":"(UC[\w-]{22})"/.exec(html)?.[1] || /"channelId":"(UC[\w-]{22})"/.exec(html)?.[1];
  if (!id) throw new Error("That channel couldn't be found. Open it on YouTube and copy the address from the browser.");
  return { ...src, ref: id, title: decode(/<meta property="og:title" content="([^"]*)"/.exec(html)?.[1] || "") };
}

/** The videos of a channel or playlist, newest first: with an API key up to max, from the public feed the latest 15. */
async function sourceVideos(s, max) {
  if (ytKey()) {
    const playlist = s.kind === "channel" ? `UU${s.ref.slice(2)}` : s.ref;
    const out = [];
    let page = "", title = "";
    while (out.length < max) {
      const d = await getJson(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${encodeURIComponent(playlist)}&key=${ytKey()}${page ? `&pageToken=${page}` : ""}`);
      for (const it of d.items || []) {
        const sn = it.snippet || {}, vid = sn.resourceId?.videoId;
        if (!vid || /^(Private|Deleted) video$/.test(sn.title || "")) continue;
        title = title || (s.kind === "channel" ? sn.channelTitle : "") || "";
        out.push({ vid, title: sn.title, channel: sn.videoOwnerChannelTitle || sn.channelTitle || "", thumb: sn.thumbnails?.medium?.url || sn.thumbnails?.default?.url || "" });
      }
      page = d.nextPageToken;
      if (!page) break;
    }
    if (s.kind === "playlist" && !s.title) {
      try { const p = await getJson(`https://www.googleapis.com/youtube/v3/playlists?part=snippet&id=${encodeURIComponent(s.ref)}&key=${ytKey()}`); title = p.items?.[0]?.snippet?.title || title; } catch { /* keep what we have */ }
    }
    return { title, videos: out.slice(0, max) };
  }
  const r = await fetch(`https://www.youtube.com/feeds/videos.xml?${s.kind === "channel" ? "channel_id" : "playlist_id"}=${encodeURIComponent(s.ref)}`, { signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(r.status === 404 ? "YouTube has no public list for that channel or playlist." : `YouTube answered ${r.status}.`);
  const xml = await r.text();
  const title = decode(/<title>([^<]*)<\/title>/.exec(xml)?.[1] || "");
  const videos = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
    vid: /<yt:videoId>([\w-]{11})<\/yt:videoId>/.exec(e)?.[1], title: decode(/<title>([^<]*)<\/title>/.exec(e)?.[1] || ""),
    channel: decode(/<author>\s*<name>([^<]*)<\/name>/.exec(e)?.[1] || ""), thumb: /<media:thumbnail url="([^"]+)"/.exec(e)?.[1] || "",
  })).filter((v) => v.vid);
  return { title, videos: videos.slice(0, max) };
}

const sourceShape = (s) => ({ id: s.id, scope: s.scope, subject: s.subject, track: s.track || "", subjectTitle: subjectTitle(s.scope, s.subject), kind: s.kind, url: s.url, title: s.title || (s.kind === "channel" ? "A channel" : "A playlist"),
  permission: !!s.permission, review: !!s.review, max: s.max_items, status: s.status, found: s.found, added: s.added, lastChecked: s.last_checked, error: s.last_error, checking: !!s.checking,
  videos: db.get("SELECT COUNT(*) AS n FROM deen_videos WHERE source_id=?", s.id)?.n || 0 });

/** Looks at one channel or playlist and adds the videos that aren't in yet. */
export async function checkSource(id, admin = null) {
  ensure();
  const s = db.get("SELECT * FROM video_sources WHERE id=?", id);
  if (!s) throw new HttpError(404, "That channel or playlist isn't there.");
  db.run("UPDATE video_sources SET checking=1 WHERE id=?", id);
  try {
    const { title, videos } = await sourceVideos(s, s.max_items);
    const items = videos.map((v) => ({ link: `https://www.youtube.com/watch?v=${v.vid}`, parsed: { provider: "youtube", vid: v.vid, url: `https://www.youtube.com/watch?v=${v.vid}` }, title: v.title, channel: v.channel, thumb: v.thumb }));
    const r = items.length ? addVideos(admin || { id: s.added_by }, { scope: s.scope, subject: s.subject, track: s.track, items, sourceId: s.id, status: s.review ? "suggested" : "listed", permission: !!s.permission }) : { added: 0, ids: [] };
    if (s.permission) for (const vid of r.ids) db.run("UPDATE deen_videos SET copy='queued' WHERE id=?", vid);
    if (s.permission && r.ids.length) drainCopies();
    db.run("UPDATE video_sources SET title=CASE WHEN title='' THEN ? ELSE title END, found=?, added=added+?, last_checked=?, last_error='', checking=0 WHERE id=?", str(title, 160), videos.length, r.added, now(), id);
  } catch (e) {
    db.run("UPDATE video_sources SET last_checked=?, last_error=?, checking=0 WHERE id=?", now(), str(e.message, 300), id);
  }
  return sourceShape(db.get("SELECT * FROM video_sources WHERE id=?", id));
}

export async function addSource(admin, { scope, subject = "", track = "", link = "", max = 50, review = false, permission = false } = {}) {
  ensure();
  scopeOf(scope);
  checkSubject(scope, subject, { optional: true });
  const p = parseSource(link);
  if (!p) throw new HttpError(400, "Paste the address of a YouTube channel (youtube.com/@name) or playlist (youtube.com/playlist?list=…).");
  let s;
  try { s = await resolveChannel(p); } catch (e) { throw new HttpError(400, e.message); }
  if (db.get("SELECT 1 FROM video_sources WHERE scope=? AND kind=? AND ref=?", scope, s.kind, s.ref)) throw new HttpError(409, "That channel or playlist is already added here.");
  const id = "vs_" + randomUUID();
  const cap = Math.max(1, Math.min(500, Math.round(Number(max) || 50)));
  db.run("INSERT INTO video_sources (id, scope, subject, track, kind, ref, url, title, permission, review, max_items, added_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    id, scope, subject, scope === "school" ? schoolTrack(track) : "", s.kind, s.ref, s.url, str(s.title, 160), permission ? 1 : 0, review ? 1 : 0, cap, admin?.id || null, now());
  checkSource(id, admin).catch((e) => console.error("[videos] source", e.message));
  return sourceShape(db.get("SELECT * FROM video_sources WHERE id=?", id));
}

export function editSource(id, input = {}) {
  ensure();
  const s = db.get("SELECT * FROM video_sources WHERE id=?", id);
  if (!s) throw new HttpError(404, "That channel or playlist isn't there.");
  const subject = input.subject !== undefined ? checkSubject(s.scope, String(input.subject), { optional: true }) : s.subject;
  const permission = input.permission !== undefined ? (input.permission ? 1 : 0) : s.permission;
  db.run("UPDATE video_sources SET subject=?, permission=?, review=?, max_items=?, status=? WHERE id=?", subject,
    permission, input.review !== undefined ? (input.review ? 1 : 0) : s.review,
    input.max !== undefined ? Math.max(1, Math.min(500, Math.round(Number(input.max) || 50))) : s.max_items,
    input.status !== undefined ? (input.status === "paused" ? "paused" : "active") : s.status, id);
  if (input.permission !== undefined) db.run("UPDATE deen_videos SET permission=? WHERE source_id=?", permission, id);
  return sourceShape(db.get("SELECT * FROM video_sources WHERE id=?", id));
}

export function deleteSource(id, { videos = false } = {}) {
  ensure();
  if (videos) for (const v of db.all("SELECT id FROM deen_videos WHERE source_id=?", id)) { for (const f of copyFiles(v.id)) rmSync(f, { force: true }); db.run("DELETE FROM deen_videos WHERE id=?", v.id); db.run("DELETE FROM deen_video_views WHERE video_id=?", v.id); }
  else db.run("UPDATE deen_videos SET source_id=NULL WHERE source_id=?", id);
  db.run("DELETE FROM video_sources WHERE id=?", id);
}

/** Each day: every active channel and playlist is looked at again for new videos. */
let daily = null;
/**
 * v2.45.2 Simrah maps videos to lessons on her own. Every video an administrator put under a course, subject or
 * certification without naming a lesson (added by link, uploaded, imported from a channel or approved from
 * suggestions) is matched to the right lesson: by title first, then by the AI. Lessons built later are picked up too.
 * A subject is looked at again only when its lessons or its unassigned videos change, so nothing is spent twice.
 */
const mapSeen = new Map(); // "scope|subject|track" → "lessons:videos" last tried
let mapRunning = false, mapTimer = null;
export async function autoMapVideos({ force = false } = {}) {
  if (mapRunning) return 0;
  mapRunning = true;
  let mapped = 0;
  try {
    ensure();
    const groups = db.all("SELECT scope, subject, COALESCE(track,'') AS track, COUNT(*) AS n FROM deen_videos WHERE scope IN ('school','uni','cert') AND subject<>'' AND trim(COALESCE(topic,''))='' GROUP BY scope, subject, COALESCE(track,'') LIMIT 60");
    for (const g of groups) {
      const track = g.scope === "school" ? schoolTrack(g.track) : "";
      const lessons = lessonCandidates(g.scope, g.subject, track).length;
      if (!lessons) continue;
      const key = `${g.scope}|${g.subject}|${track}`, sig = `${lessons}:${g.n}`;
      if (!force && mapSeen.get(key) === sig) continue;
      mapSeen.set(key, sig);
      try { mapped += (await mapExistingVideos(g.scope, g.subject, track, null)).mapped || 0; } catch { /* a subject that no longer exists */ }
    }
  } catch (e) { console.warn("[videos] automatic mapping", e.message); }
  finally { mapRunning = false; }
  return mapped;
}
/** Ask for a mapping pass soon (a few seconds), e.g. after videos were added or a course finished building. */
export function queueVideoMapping(delayMs = 8000) {
  clearTimeout(mapTimer);
  mapTimer = setTimeout(() => { autoMapVideos().catch(() => {}); }, delayMs);
  mapTimer.unref?.();
}

export function startVideoJobs() {
  if (daily) return;
  const mapping = setInterval(() => { autoMapVideos().catch(() => {}); }, 20 * 60_000); // lessons built meanwhile
  mapping.unref?.();
  const tick = async () => {
    try {
      ensure();
      drainCopies();
      mapDeenVideos();
      const due = db.all("SELECT id FROM video_sources WHERE status='active' AND (last_checked IS NULL OR last_checked<?)", new Date(Date.now() - 86400_000).toISOString());
      for (const s of due) await checkSource(s.id).catch(() => {});
    } catch (e) { console.error("[videos] daily", e.message); }
  };
  daily = setInterval(tick, 3 * 3600_000);
  daily.unref?.();
  setTimeout(tick, 60_000).unref?.();
}

/* ---------- Simrah finds videos for a subject ---------- */

const finds = new Map(); // job id → { state, added, note, error }
function topicText(scope, subject, topic) {
  const t = subjectTitle(scope, subject);
  if (scope === "cert") return `${t} professional certification or course preparation for candidates in Nigeria${topic ? `, on the topic: ${topic}` : ""}, from the awarding body or a reputable trainer`;
  if (scope === "deen" && academySubject(subject)) { const a = academySubject(subject); return `Islamic teaching for ${a.academy.kind === "couple" ? "married couples" : "Muslim families"} on ${t}${topic ? `, specifically: ${topic}` : ""}, for Muslims in Nigeria (English or Hausa), by reliable mainstream Sunni teachers`; }
  if (scope === "faith") return `Christian teaching on ${t}${topic ? `, specifically: ${topic}` : ""}, for Christians of any church in Nigeria, by reliable mainstream Bible teachers (no promises of money or healing for giving, no attacks on other churches or religions)`;
  if (scope === "deen") return `Islamic teaching on ${t}${topic ? `, specifically: ${topic}` : ""}, for adult Muslims in Nigeria (English or Hausa), by reliable mainstream Sunni teachers`;
  if (scope === "school") return `${t} for Nigerian secondary school students (NERDC curriculum, WAEC/NECO/JAMB)${topic ? `, on the topic: ${topic}` : ""}`;
  let c = null;
  try { c = db.get("SELECT * FROM uni_courses WHERE id=?", subject); } catch { /* none */ }
  return `the university course ${t}${c ? ` (${c.programme}, ${c.level} level)` : ""}${topic ? `, on the topic: ${topic}` : ""}, as lectures or tutorials`;
}
async function oembedOk(vid) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${vid}`)}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const d = await r.json();
    return { title: str(d.title, 200), channel: str(d.author_name, 120) };
  } catch { return null; }
}
async function findNow(admin, { scope, subject, track = "", topic, count }) {
  const what = `${topicText(scope, subject, topic)}${scope === "school" ? ` (${track === "ijmb" ? "IJMB A-Level" : track === "jamb" ? "JAMB" : track === "junior" ? "JSS/BECE" : "SS/WAEC/NECO"} pathway)` : ""}`;
  let found = [];
  if (ytKey()) {
    const d = await getJson(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&safeSearch=strict&maxResults=${count}&q=${encodeURIComponent(what.slice(0, 200))}&key=${ytKey()}`);
    found = (d.items || []).map((it) => ({ vid: it.id?.videoId, title: decode(it.snippet?.title), channel: decode(it.snippet?.channelTitle), thumb: it.snippet?.thumbnails?.medium?.url || "", why: "" })).filter((x) => x.vid);
  } else if (webSearchEnabled()) {
    const { data } = await completeJsonFull({
      system: "You find good, real YouTube videos for a Nigerian learning app. Search the web. Only give videos you found on YouTube with their real watch address; never invent one. Prefer clear teaching from reliable channels. Return ONLY JSON.",
      purpose: "videos", userId: admin?.id, web: true, maxTokens: 3000, timeoutMs: 150_000, maxSources: 20, rateLimitRetries: 0,
      messages: [{ role: "user", parts: [{ text: `Find up to ${count} YouTube videos that teach ${what}.\nReturn ONLY a JSON object: {"videos": [{"url": "https://www.youtube.com/watch?v=…", "title": "…", "channel": "…", "why": "one short sentence on why it suits"}]}` }] }],
    });
    found = (Array.isArray(data?.videos) ? data.videos : []).map((x) => ({ p: parseLink(x?.url), title: x?.title, channel: x?.channel, why: str(x?.why, 200) }))
      .filter((x) => x.p?.provider === "youtube").map((x) => ({ vid: x.p.vid, title: x.title, channel: x.channel, why: x.why, thumb: `https://i.ytimg.com/vi/${x.p.vid}/hqdefault.jpg` }));
    // Every link is checked with YouTube itself, so nothing made up gets through.
    const checked = await Promise.all(found.map(async (x) => { const o = await oembedOk(x.vid); return o ? { ...x, title: o.title || x.title, channel: o.channel || x.channel } : null; }));
    found = checked.filter(Boolean);
  } else throw new HttpError(400, "To search, add a YouTube API key in Keys & services (free from Google Cloud), or switch on an AI with web search.");
  const items = found.slice(0, count).map((x) => ({ link: `https://www.youtube.com/watch?v=${x.vid}`, parsed: { provider: "youtube", vid: x.vid, url: `https://www.youtube.com/watch?v=${x.vid}` }, title: x.title, channel: x.channel, thumb: x.thumb, why: x.why ? `Suggested: ${x.why}` : "Suggested by Simrah" }));
  return items.length ? addVideos(admin, { scope, subject, track, items: items.map((x) => ({ ...x, topic: scope === "school" ? "" : str(topic, 80) })), status: "suggested" }) : { added: 0, ids: [], skipped: [] };
}
export function startFind(admin, { scope, subject = "", track = "", topic = "", count = 8 } = {}) {
  ensure();
  scopeOf(scope);
  checkSubject(scope, subject);
  if (!ytKey() && !webSearchEnabled()) throw new HttpError(400, "To search, add a YouTube API key in Keys & services (free from Google Cloud), or switch on an AI with web search.");
  const id = "vf_" + randomUUID();
  const n = Math.max(3, Math.min(20, Math.round(Number(count) || 8)));
  finds.set(id, { state: "searching", at: Date.now() });
  findNow(admin, { scope, subject, track, topic: str(topic, 120), count: n })
    .then((r) => finds.set(id, { state: "done", added: r.added, skipped: r.skipped?.length || 0 }))
    .catch((e) => finds.set(id, { state: "failed", error: e.message || "The search didn't finish." }));
  for (const [k, v] of finds) if (Date.now() - (v.at || 0) > 3600_000 && v.state !== "searching") finds.delete(k);
  return { id, state: "searching" };
}
export const findState = (id) => finds.get(id) || { state: "failed", error: "That search isn't running any more." };

/* ---------- lists ---------- */

export async function adminList(scope) {
  ensure();
  scopeOf(scope);
  const rows = db.all("SELECT * FROM deen_videos WHERE scope=? ORDER BY CASE status WHEN 'suggested' THEN 0 ELSE 1 END, ord DESC, created_at DESC", scope);
  const names = Object.fromEntries(subjectsOf(scope).map((s) => [s.id, s.title]));
  const videos = rows.map((v) => ({ ...adminShape(v), track: v.track || "", lesson: v.lesson || "", ...(scope === "deen" && v.subject ? { subject: v.subject } : {}), subjectTitle: scope === "deen" ? (v.subject ? academySubject(v.subject)?.subject.title : facultyById(v.faculty)?.title) || "" : names[v.subject] || subjectTitle(scope, v.subject) }));
  return {
    scope, scopeName: SCOPE_NAMES[scope], subjects: subjectsOf(scope), ai: aiEnabled(),
    sources: db.all("SELECT * FROM video_sources WHERE scope=? ORDER BY created_at DESC", scope).map(sourceShape),
    videos,
    counts: { all: rows.length, listed: rows.filter((r) => r.status === "listed").length, suggested: rows.filter((r) => r.status === "suggested").length,
      saved: rows.filter((r) => r.copy === "ready").length, copying: rows.filter((r) => r.copy === "queued" || r.copy === "working").length, sorting: rows.filter((r) => r.sorting).length, failed: rows.filter((r) => r.copy === "failed").length },
    tools: await toolStatus(), search: { youtube: !!ytKey(), web: webSearchEnabled() }, diskMb: Math.round(diskUsed() / 1048576),
  };
}


/* ---------- the lessons a video can be attached to ---------- */

/** Lessons of a subject as { key, title }. A deen key is the lesson's id in the app (it is what the lesson's page knows). */
export function lessonsOf(scope, subject, track = "") {
  ensure();
  scopeOf(scope);
  if (scope === "deen") {
    const a = academySubject(subject);
    if (a) return a.subject.lessons.map((l) => ({ key: l.id, title: l.title }));
    const f = facultyById(subject);
    if (!f) return [];
    const out = [];
    for (const t of f.tracks || []) for (const l of TRACKS.find((x) => x.id === t)?.lessons || []) out.push({ key: l.id, title: l.title });
    for (const k of f.knowledge || []) for (const l of KNOWLEDGE.find((x) => x.id === k)?.lessons || []) out.push({ key: l.id, title: l.title });
    for (const l of Array.isArray(f.custom) ? f.custom : []) out.push({ key: l.id, title: l.title });
    return out;
  }
  if (scope === "faith") return (FAITH_COURSES.find((c) => c.id === subject)?.lessons || []).map((l) => ({ key: l.title, title: l.title }));
  if (scope === "cert" && /^prog-/.test(subject)) { try { ensurePro(); return db.all("SELECT title FROM pro_lessons WHERE course_id=? ORDER BY pos", subject.slice(5)).map((l) => ({ key: l.title, title: l.title })); } catch { return []; } }
  if (scope === "cert" && (subject === "general" || /^cred-/.test(subject))) return [];
  return lessonCandidates(scope, subject, scope === "school" ? schoolTrack(track) : "").map((c) => ({ key: c.title, title: c.title }));
}

/** Matches Deen Academy videos that name no lesson to the lesson their title is about (no AI). Returns how many were placed. */
export function mapDeenVideos() {
  ensure();
  const rows = db.all("SELECT id, title, faculty, subject FROM deen_videos WHERE scope='deen' AND status='listed' AND trim(COALESCE(lesson,''))=''");
  if (!rows.length) return { mapped: 0 };
  const cache = new Map();
  const cands = (sub) => { if (!cache.has(sub)) cache.set(sub, lessonsOf("deen", sub).map((l) => ({ ...l, tokens: [...new Set(mapWords(l.title))] }))); return cache.get(sub); };
  let mapped = 0;
  for (const v of rows) {
    const list = cands(v.subject || v.faculty);
    const words = [...new Set(mapWords(v.title))];
    if (!words.length) continue;
    let best = { score: 0, key: "" };
    for (const c of list) {
      const overlap = words.filter((w) => c.tokens.includes(w)).length;
      const score = c.tokens.length ? overlap / Math.min(words.length, c.tokens.length) * (overlap >= 2 || c.tokens.length === 1 ? 1 : 0.5) : 0;
      if (score > best.score) best = { score, key: c.key };
    }
    if (best.score >= 0.75) { db.run("UPDATE deen_videos SET lesson=? WHERE id=?", best.key, v.id); mapped++; }
  }
  return { mapped };
}

/** The videos of one lesson of Deen Academy, for the lesson's own page. */
export function lessonVideos(user, lesson) {
  ensure();
  const key = str(lesson, 120);
  if (!key) return { videos: [] };
  const watched = new Set(db.all("SELECT video_id FROM deen_video_views WHERE user_id=?", user.id).map((r) => r.video_id));
  const rows = db.all("SELECT * FROM deen_videos WHERE scope='deen' AND status='listed' AND lesson=? ORDER BY ord DESC, created_at DESC LIMIT 12", key);
  return { videos: rows.map((v) => ({ ...adminShapeLite(v), watched: watched.has(v.id) })) };
}

/** A subject's videos for learners (School hub subject, university course). */
export function subjectVideos(user, scope, subject, limit = 24, topic = "", track = "") {
  ensure();
  scopeOf(scope);
  if (scope === "faith" && !canFaith(user)) throw new HttpError(403, "These videos are part of My Faith.");
  const watched = new Set(db.all("SELECT video_id FROM deen_video_views WHERE user_id=?", user.id).map((r) => r.video_id));
  if (!track && scope === "school" && topic) {
    try {
      const row = db.get("SELECT p.syllabus FROM topics t JOIN packs p ON p.id=t.pack_id WHERE p.syllabus IS NOT NULL AND t.title=? LIMIT 1", String(topic).trim());
      const sy = row?.syllabus ? JSON.parse(row.syllabus) : null;
      if (sy?.subject === subject) track = sy.track === "ijmb" ? "ijmb" : sy.track === "jamb" ? "jamb" : sy.track === "class" && /^JSS/.test(sy.cls || "") || sy.track === "bece" ? "junior" : "secondary";
    } catch { /* legacy course metadata */ }
  }
  // v2.44 a university course shares its videos with the same course at other institutions (its lessons are shared too).
  let ids = [String(subject || "")];
  if (scope === "uni") { try { ids = twinIds(subject); } catch { /* the course table isn't there yet */ } }
  const rows = db.all(`SELECT * FROM deen_videos WHERE scope IN (?, ?) AND subject IN (${ids.map(() => "?").join(",")}) AND status='listed' AND (?='' OR track=? OR track='') AND (?='' OR lower(trim(topic))=lower(trim(?))) ORDER BY subject=? DESC, ord DESC, created_at DESC LIMIT ?`, scope, scope === "uni" ? "cert" : scope, ...ids, String(track || ""), String(track || ""), String(topic || "").trim(), String(topic || "").trim(), String(subject || ""), limit);
  return { videos: rows.map((v) => ({ ...adminShapeLite(v), watched: watched.has(v.id) })), subjectTitle: subjectTitle(scope, subject) };
}
const adminShapeLite = (v) => { const a = adminShape(v); return { id: a.id, title: a.title, channel: a.channel, thumb: a.thumb, provider: a.provider, saved: a.saved, scope: a.scope, subject: a.subject, topic: a.topic, track: v.track || "" }; };
