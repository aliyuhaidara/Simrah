// v3.5 Simcut: a whole project in one file (.simcut), so that work can go to another phone or be kept safe. No account needed.
// The file: the letters SIMCUT1, a line end, the length of the description (4 bytes), the description, then the videos and pictures as they are.
import { fileOf, store } from "./media.js";
import { duration, tidy, uid } from "./model.js";

const MARK = new TextEncoder().encode("SIMCUT1\n");
/** The media a project really uses: footage that was replaced or removed is left behind. */
export const inUse = (p) => new Set([...p.main, ...p.items].map((c) => c.media).concat(p.bg?.media).filter((m) => m && p.media[m]));
export async function pack(p) {
  const q = JSON.parse(JSON.stringify(p)), keep = inUse(q), L = [], parts = []; for (const id of Object.keys(q.media)) if (!keep.has(id)) delete q.media[id]; else { delete q.media[id].lite; delete q.media[id].held; const f = await fileOf(id); if (!f) throw new Error(`“${q.media[id].name || "A file"}” is no longer on this phone, so the project can't be packed.`); L.push({ id, size: f.size, type: f.type, name: f.name || q.media[id].name || "" }); parts.push(f); }
  const j = new TextEncoder().encode(JSON.stringify({ p: q, files: L })), n = new Uint8Array(4); new DataView(n.buffer).setUint32(0, j.length); return new Blob([MARK, n, j, ...parts], { type: "application/octet-stream" });
}
/** Reads a .simcut file into a new project on this phone. Gives its id. */
export async function unpack(file) {
  const bad = () => new Error("This is not a Simcut project file, or it did not arrive whole."), head = new Uint8Array(await file.slice(0, 12).arrayBuffer()); if (head.length < 12 || MARK.some((b, i) => head[i] !== b)) throw bad(); const n = new DataView(head.buffer).getUint32(8); if (n > 3e7 || 12 + n > file.size) throw bad(); let j; try { j = JSON.parse(await file.slice(12, 12 + n).text()); } catch { throw bad(); } if (!j?.p || !Array.isArray(j.files)) throw bad();
  let at = 12 + n; const total = j.files.reduce((s, f) => s + (f.size || 0), 0); if (at + total > file.size) throw bad(); let text = JSON.stringify(j.p); const put = []; for (const f of j.files) { if (!/^[\w-]{1,40}$/.test(f.id)) throw bad(); const id = uid("m"); text = text.replaceAll(`"${f.id}"`, `"${id}"`); put.push([id, file.slice(at, at + f.size, /^(video|image|audio)\//.test(f.type) ? f.type : ""), f]); at += f.size; }
  const p = tidy(JSON.parse(text)); p.id = uid("p"); p.moved = Date.now(); for (const [id, b, f] of put) { if (!p.media[id]) continue; try { await store.put("files", id, new File([b], String(f.name || "file").slice(0, 120), { type: b.type })); } catch (e) { for (const [k] of put) await store.del("files", k).catch(() => {}); throw new Error("There is not enough space on this phone for this project. Free some space, then try again."); } } await store.put("projects", p.id, { p, dur: duration(p), at: Date.now(), cover: null }); return p.id;
}
/** Saves a file to the phone. */
export function saveBlob(blob, name) { const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 120000); }
export const fileName = (n, ext) => `${String(n || "Simcut").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").trim().slice(0, 60) || "Simcut"}.${ext}`;
/** Opens the phone's share list with the file. false = this phone can't share a file from here. */
export async function shareBlob(blob, name) { const f = new File([blob], name, { type: blob.type }); if (!navigator.canShare?.({ files: [f] })) return false; try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e?.name === "AbortError") return true; return false; } }
