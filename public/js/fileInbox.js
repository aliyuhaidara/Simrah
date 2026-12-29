// v2.51 Files handed to Simrah from outside: "Open with Simrah" on a computer (File Handling API), the phone's Share
// sheet (Web Share Target, through the service worker) or a file dropped on the window. The player and the document
// reader take them from here. Handles are kept, so the reader can save a file back where it came from.
const MEDIA = /\.(mp4|m4v|webm|mkv|mov|3gp|ogv|avi|mp3|m4a|aac|wav|ogg|oga|opus|flac|weba|amr|jpe?g|png|gif|webp|avif|bmp|heic|heif|svg|srt|vtt|m3u8?)$/i;
let inbox = [];

/** Media (audio, video, pictures, subtitles, playlists) or a document. Pure. */
export const isMedia = (f) => /^(audio|video|image)\//.test(f?.type || "") || MEDIA.test(f?.name || "");

export function putFiles(items) { inbox = [...inbox, ...items.filter((x) => x?.file)]; }
/** Takes the waiting files of one kind ("media" or "docs"), leaving the rest. */
export function takeFiles(kind) {
  const mine = inbox.filter((x) => (kind === "media") === isMedia(x.file));
  inbox = inbox.filter((x) => !mine.includes(x));
  return mine;
}

async function fromShare() {
  try {
    const c = await caches.open("simrah-share"), keys = await c.keys(), out = [];
    for (const k of keys) { const r = await c.match(k); if (r) { const b = await r.blob(); out.push({ file: new File([b], decodeURIComponent(r.headers.get("x-name") || "shared file"), { type: b.type }) }); } await c.delete(k); }
    return out;
  } catch { return []; }
}

// Simrah for Android: "Open with" and "Share". The app keeps the files and hands them over in pieces.
const MOST = 250 * 1048576;
export async function fromPhone(app = window.SimrahAndroid) {
  if (typeof app?.sharedList !== "function") return [];
  let list = []; try { list = JSON.parse(app.sharedList()); } catch { return []; }
  const out = [];
  for (let n = 0; n < list.length; n++) {
    const f = list[n], parts = []; let size = 0, piece = "";
    if (f.size > MOST) continue;
    while ((piece = app.sharedRead(n))) {
      const bytes = Uint8Array.from(atob(piece), (c) => c.charCodeAt(0)); parts.push(bytes); size += bytes.length;
      if (size > MOST) break;
      await new Promise((r) => setTimeout(r)); // the screen stays alive while a long video comes in
    }
    if (piece === "" && parts.length) out.push({ file: new File(parts, f.name, { type: f.type }) });
  }
  if (list.length) app.sharedDone();
  return out;
}

/** Called once at start-up: listens for files opened with Simrah and for the share sheet. */
export function startInbox(go) {
  const route = (items) => {
    if (!items.length) return;
    putFiles(items);
    go(items.some((x) => !isMedia(x.file)) ? "/open?from=launch" : "/player?from=launch");
  };
  if ("launchQueue" in window) {
    window.launchQueue.setConsumer(async (params) => {
      const items = [];
      for (const handle of params.files || []) { try { items.push({ file: await handle.getFile(), handle }); } catch { /* gone */ } }
      route(items);
    });
  }
  if (new URLSearchParams(location.search).has("shared")) fromShare().then(route);
  fromPhone().then(route).catch(() => {});
}
