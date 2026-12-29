// v3.8 Simcut: a direct link to a picture, video or sound → a File. Pure apart from the fetch, so it can be tested.
const MOST = 500 * 1024 * 1024;
export const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/wav": "wav", "audio/ogg": "ogg" };
const MEDIA = /\.(jpe?g|png|webp|gif|mp4|mov|webm|mkv|3gp|mp3|m4a|aac|wav|ogg|opus)$/i;

/** A direct link to a picture, video or sound → a File. Says plainly why when the site won't allow it. */
export async function fromLink(value, get = fetch) {
  let url; try { url = new URL(String(value || "").trim()); } catch { throw new Error("That is not a link. Copy the whole link, starting with https://"); }
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Use a public link that starts with https://");
  let r; try { r = await get(url.href, { credentials: "omit", referrerPolicy: "no-referrer" }); } catch { throw new Error("That site does not let other apps fetch this file. Download it to your phone, then choose it from Files."); }
  if (!r.ok) throw new Error(`The link answered with an error (${r.status}).`);
  if (Number(r.headers.get("content-length")) > MOST) throw new Error("That file is over 500 MB. Download it to your phone first.");
  const blob = await r.blob(), type = (blob.type || r.headers.get("content-type") || "").split(";")[0];
  let name = url.pathname.split("/").pop() || "from-link"; try { name = decodeURIComponent(name); } catch { /* keep it as it is */ }
  if (!/^(image|video|audio)\//.test(type) && !MEDIA.test(name)) throw new Error("That link is a web page, not the file itself. It needs to end at a picture, video or sound.");
  if (blob.size > MOST) throw new Error("That file is over 500 MB. Download it to your phone first.");
  if (!MEDIA.test(name) && EXT[type]) name += `.${EXT[type]}`;
  return new File([blob], name.slice(-90), { type });
}
