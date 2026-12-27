// v3.6 Simrah Player: the files. What was opened this time, what the person asked to keep in Simrah (a copy in the phone's own storage,
// so it is there next time and with no internet), and what each file is: length, size, the picture and singer written in a song.
import { bunny } from "../cut/media.js";

let dbP = null;
const db = () => (dbP ||= new Promise((ok, no) => { const r = indexedDB.open("simrah-player", 1); r.onupgradeneeded = () => { r.result.createObjectStore("files", { keyPath: "key" }); }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbP = null; }; ok(r.result); }; r.onerror = () => { dbP = null; no(r.error); }; }));
const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction("files", mode), q = fn(t.objectStore("files")); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error?.name === "QuotaExceededError" ? new Error("The phone is out of space. Free some, then try again.") : t.error || new Error("It could not be kept.")); }); };
export const keptAll = () => tx("readonly", (s) => s.getAll()).catch(() => []);
export async function keepFile(it) { const e = await navigator.storage?.estimate?.().catch(() => null); if (e?.quota && e.quota - e.usage < it.file.size * 1.05) throw new Error("There is not enough space on this phone to keep this file in Simrah."); await tx("readwrite", (s) => s.put({ key: it.key, name: it.file.name, type: it.file.type, last: it.file.lastModified, kind: it.kind, added: Date.now(), blob: new Blob([it.file], { type: it.file.type }) })); navigator.storage?.persist?.().catch(() => {}); }
export const dropFile = (key) => tx("readwrite", (s) => s.delete(key));
export const fileOfRow = (r) => new File([r.blob], r.name, { type: r.type, lastModified: r.last });

const known = new Map();
/** What a file is. Reads only its beginning. Gives { dur, w, h, fps, video, audio, title, artist, album, art, poster }. */
export function about(it) {
  let p = known.get(it.key); if (p) return p; p = (async () => {
    const o = {}; let input = null; try {
      const B = await bunny(); input = new B.Input({ source: new B.BlobSource(it.file), formats: B.ALL_FORMATS }); if (!(await input.canRead())) return o; const [v, a, tags] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack(), input.getMetadataTags().catch(() => ({}))]); o.dur = await input.computeDuration().catch(() => 0);
      if (v) { o.w = await v.getDisplayWidth(); o.h = await v.getDisplayHeight(); o.video = (await v.getCodec?.()) ?? v.codec; o.fps = Math.round((await v.computePacketStats(60).catch(() => null))?.averagePacketRate || 0); } if (a) { o.audio = (await a.getCodec?.()) ?? a.codec; o.sr = (await a.getSampleRate?.()) ?? a.sampleRate; o.ch = (await a.getNumberOfChannels?.()) ?? a.numberOfChannels; }
      o.title = String(tags.title || "").trim(); o.artist = String(tags.artist || "").trim(); o.album = String(tags.album || "").trim(); const pic = tags.images?.find((x) => x.kind === "coverFront") || tags.images?.[0]; if (pic?.data) o.art = URL.createObjectURL(new Blob([pic.data], { type: pic.mimeType || "image/jpeg" }));
      if (v && it.kind === "video" && (await v.canDecode().catch(() => false))) { const c = await new B.CanvasSink(v, { width: 192, height: 108, fit: "cover" }).getCanvas(Math.min((o.dur || 0) * 0.15, 8)); if (c) o.poster = await new Promise((ok) => (c.canvas.toBlob ? c.canvas.toBlob((b) => ok(b && URL.createObjectURL(b)), "image/jpeg", 0.8) : c.canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 }).then((b) => ok(URL.createObjectURL(b))))); }
    } catch (e) { console.warn("[player] about", e); } finally { input?.dispose(); } return o;
  })(); known.set(it.key, p); return p;
}
export const forget = (key) => { known.get(key)?.then((o) => { for (const u of [o.art, o.poster]) if (u) URL.revokeObjectURL(u); }); known.delete(key); };
