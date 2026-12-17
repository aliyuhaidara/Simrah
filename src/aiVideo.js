// Short AI videos from Google's Gemini Omni Flash (Interactions API). Off until an administrator switches it on.
// Costs are Google's, so access is capped per learner and per day. Files are kept 7 days under <data>/ai-videos.
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "./config.js";
import { getSetting, putSetting } from "./settings.js";
import { ownVideo, ownVideoEnabled, ownVideoSettings } from "./ownImage.js";

const key = () => (process.env.GOOGLE_AI_API_KEY || (config.ai.provider === "gemini" ? config.ai.apiKey : "") || "").trim().replace(/^["']+|["']+$/g, "");
const model = () => (process.env.GOOGLE_VIDEO_MODEL || "gemini-omni-1.1-flash").trim();
const dir = () => { const d = join(config.dataDir, "ai-videos"); if (!existsSync(d)) mkdirSync(d, { recursive: true }); return d; };
export const videoKeyPresent = () => !!key() || ownVideoEnabled();
export const videoFile = (id) => (/^[a-f0-9]{24}$/.test(String(id)) ? join(dir(), `${id}.mp4`) : null);

const DEFAULTS = { on: false, perUser: 2, perDay: 20, resolution: "720p" };
export function videoSettings() {
  const s = getSetting("aiVideo", {}) || {};
  return {
    on: s.on === true, perUser: Math.max(0, Math.min(50, Number(s.perUser ?? DEFAULTS.perUser) | 0)), perDay: Math.max(0, Math.min(1000, Number(s.perDay ?? DEFAULTS.perDay) | 0)),
    resolution: ["360p", "720p", "1080p"].includes(s.resolution) ? s.resolution : DEFAULTS.resolution,
  };
}
export const saveVideoSettings = (b = {}) => { const cur = videoSettings(); const next = { ...cur, ...(typeof b.on === "boolean" ? { on: b.on } : {}), ...(b.perUser != null ? { perUser: b.perUser } : {}), ...(b.perDay != null ? { perDay: b.perDay } : {}), ...(b.resolution ? { resolution: b.resolution } : {}) }; putSetting("aiVideo", next); return videoSettings(); };
export const videoEnabled = () => videoSettings().on && (!!key() || ownVideoEnabled());

const today = () => new Date().toISOString().slice(0, 10);
function usage() { const u = getSetting("aiVideoUse", null); return u?.day === today() ? u : { day: today(), total: 0, users: {} }; }
export function videoLeft(userId, admin = false) {
  const s = videoSettings(), u = usage(); if (admin) return { user: 99, day: 999 };
  return { user: Math.max(0, s.perUser - (u.users[userId] || 0)), day: Math.max(0, s.perDay - u.total) };
}
function spend(userId) { const u = usage(); u.total++; u.users[userId] = (u.users[userId] || 0) + 1; putSetting("aiVideoUse", u); }
function refund(userId) { const u = usage(); u.total = Math.max(0, u.total - 1); u.users[userId] = Math.max(0, (u.users[userId] || 0) - 1); putSetting("aiVideoUse", u); }

/** Finds a generated video in the Interactions response: inline base64, or a file uri to download. */
export function findVideo(body) {
  let found = null;
  const walk = (n) => { if (!n || typeof n !== "object") return; if (n.type === "video" && (typeof n.data === "string" || typeof n.uri === "string")) found = { data: n.data, uri: n.uri }; for (const v of Array.isArray(n) ? n : Object.values(n)) if (v && typeof v === "object") walk(v); };
  walk(body); return found;
}

async function generate(prompt, aspect) {
  if (ownVideoEnabled()) return ownVideo({ prompt, aspect }); // v2.68 your own GPU server first
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key() },
    body: JSON.stringify({ model: model(), input: prompt, response_format: { type: "video", aspect_ratio: aspect, resolution: videoSettings().resolution } }),
    signal: AbortSignal.timeout(280_000),
  });
  if (!res.ok) { let m = ""; try { m = (await res.json())?.error?.message || ""; } catch { /* none */ } throw new Error(m || `Google video service answered ${res.status}`); }
  const v = findVideo(await res.json());
  if (!v) throw new Error("Google returned no video.");
  if (v.data) return Buffer.from(v.data, "base64");
  const id = String(v.uri).match(/files\/([\w-]+)/)?.[1];
  if (!id) throw new Error("Google returned an unusable video link.");
  for (let i = 0; i < 20; i++) {
    const d = await fetch(`https://generativelanguage.googleapis.com/v1beta/files/${id}:download?alt=media`, { headers: { "x-goog-api-key": key() }, redirect: "follow", signal: AbortSignal.timeout(120_000) });
    if (d.ok) return Buffer.from(await d.arrayBuffer());
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error("The video was not ready to download.");
}

const jobs = new Map(); // id -> { userId, status, error }
function sweep() {
  try { for (const f of readdirSync(dir())) { const p = join(dir(), f); if (Date.now() - statSync(p).mtimeMs > 7 * 86_400_000) unlinkSync(p); } } catch { /* best effort */ }
  for (const [id, j] of jobs) if (Date.now() - j.at > 3_600_000) jobs.delete(id);
}
export function startVideo({ userId, prompt, aspect = "16:9", admin = false }) {
  sweep();
  const left = videoLeft(userId, admin);
  if (left.user <= 0) throw Object.assign(new Error("You have used today's video allowance. It resets tomorrow."), { status: 429 });
  if (left.day <= 0) throw Object.assign(new Error("Today's video limit for the whole app has been reached. Try again tomorrow."), { status: 429 });
  if ([...jobs.values()].filter((j) => j.status === "working").length >= (ownVideoEnabled() ? 1 : 3)) throw Object.assign(new Error("Simrah is making other videos right now. Try again in a minute."), { status: 429 });
  const id = randomBytes(12).toString("hex");
  const job = { userId, status: "working", error: "", at: Date.now() }; jobs.set(id, job);
  if (!admin) spend(userId);
  generate(String(prompt).slice(0, 1500), aspect === "9:16" ? "9:16" : "16:9").then((buf) => { writeFileSync(videoFile(id), buf); job.status = "done"; })
    .catch((e) => { job.status = "failed"; job.error = String(e.message || e).slice(0, 220); if (!admin) refund(userId); });
  return id;
}
export const jobInfo = (id) => jobs.get(id) || null;
export const videoMeta = () => ({ model: ownVideoEnabled() ? `own:${ownVideoSettings().model}` : model() });
