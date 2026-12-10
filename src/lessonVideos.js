// Videos an administrator attaches to Visual lessons. Stored as a setting; matched to a lesson by topic keywords.
import { getSetting, putSetting } from "./settings.js";

const KEY = "lessonVideos";
const MAX = 200;
const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

/** Accepts a YouTube or Vimeo page link, or a direct https link to an .mp4, .webm or .ogv file. */
export function parseVideoUrl(raw) {
  let u;
  try { u = new URL(String(raw || "").trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "");
  let id = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") id = u.searchParams.get("v") || (u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})/) || [])[1];
  if (id && /^[\w-]{11}$/.test(id)) return { kind: "youtube", id, embed: `https://www.youtube-nocookie.com/embed/${id}`, url: `https://youtu.be/${id}` };
  if (host === "vimeo.com" || host === "player.vimeo.com") { const m = u.pathname.match(/(\d{6,12})/); if (m) return { kind: "vimeo", id: m[1], embed: `https://player.vimeo.com/video/${m[1]}`, url: `https://vimeo.com/${m[1]}` }; }
  const ext = (u.pathname.match(/\.(mp4|webm|ogv)$/i) || [])[1];
  if (ext) return { kind: "file", embed: u.href, url: u.href, mime: ext.toLowerCase() === "mp4" ? "video/mp4" : ext.toLowerCase() === "webm" ? "video/webm" : "video/ogg" };
  return null;
}

export const listLessonVideos = () => (Array.isArray(getSetting(KEY, [])) ? getSetting(KEY, []) : []);

export function addLessonVideo({ title, url, topics, note }) {
  const p = parseVideoUrl(url);
  if (!p) throw new Error("Use a YouTube or Vimeo link, or a direct https link to an .mp4, .webm or .ogv file.");
  const t = clean(title, 120); if (!t) throw new Error("Give the video a title.");
  const keys = [...new Set(String(topics || "").toLowerCase().split(/[,\n;]/).map((x) => clean(x, 40)).filter(Boolean))].slice(0, 12);
  if (!keys.length) throw new Error("Add at least one topic, such as: heart, circulation. Use * to show it in every lesson.");
  const list = listLessonVideos();
  if (list.length >= MAX) throw new Error(`Up to ${MAX} videos can be kept. Remove one first.`);
  const row = { id: Math.random().toString(36).slice(2, 10), title: t, topics: keys, note: clean(note, 240), ...p, added: Date.now() };
  putSetting(KEY, [row, ...list]);
  return row;
}
export function removeLessonVideo(id) { const l = listLessonVideos(); const n = l.filter((v) => v.id !== id); putSetting(KEY, n); return l.length !== n.length; }

/** Videos whose topics appear in the lesson's words (or marked * for every lesson). */
export function matchLessonVideos(text, max = 3) {
  const hay = ` ${String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  return listLessonVideos()
    .map((v) => ({ v, s: v.topics.includes("*") ? 0.5 : v.topics.reduce((n, k) => n + (hay.includes(` ${k.replace(/[^a-z0-9]+/g, " ").trim()} `) || hay.includes(` ${k.replace(/[^a-z0-9]+/g, " ").trim()}s `) ? 1 : 0), 0) }))
    .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, max)
    .map(({ v }) => ({ id: v.id, title: v.title, kind: v.kind, embed: v.embed, url: v.url, mime: v.mime || "", note: v.note || "" }));
}
