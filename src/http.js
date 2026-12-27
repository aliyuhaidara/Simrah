import { createReadStream, createWriteStream, readFileSync, statSync } from "node:fs";
import { brotliCompressSync, constants as Z, gzipSync } from "node:zlib";
import { rm } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import { config } from "./config.js";

export class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; style-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; " +
    "connect-src 'self' https:; font-src 'self'; frame-src 'self' https://www.youtube-nocookie.com https://player.vimeo.com https://assets.openstax.org; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Permissions-Policy": "camera=(self), microphone=(self), geolocation=(self), accelerometer=(self), gyroscope=(self), magnetometer=(self), payment=()",
};

export function securityHeaders(req) {
  const headers = { ...SECURITY_HEADERS };
  if (isHttps(req)) headers["Strict-Transport-Security"] = "max-age=31536000";
  return headers;
}

function first(value) {
  return String(value || "").split(",")[0].trim();
}

export function isHttps(req) {
  return first(req.headers["x-forwarded-proto"]) === "https" || !!req.socket.encrypted || config.origin.startsWith("https://");
}

export function requestOrigin(req) {
  const proto = first(req.headers["x-forwarded-proto"]) || (req.socket.encrypted ? "https" : "http");
  const host = first(req.headers["x-forwarded-host"]) || first(req.headers.host);
  return host ? `${proto}://${host}` : "";
}

/** State-changing requests must come from our own pages (CSRF defence in depth on top of SameSite cookies). */
export function sameOrigin(req) {
  const trusted = new Set([requestOrigin(req), config.origin].filter(Boolean));
  const origin = req.headers.origin;
  if (origin) return trusted.has(origin);
  const referer = req.headers.referer;
  if (!referer) return false;
  try {
    return trusted.has(new URL(referer).origin);
  } catch {
    return false;
  }
}

export function clientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",").map((s) => s.trim()).filter(Boolean);
  const ip = forwarded[forwarded.length - 1] || req.headers["x-real-ip"] || req.socket.remoteAddress || "";
  return /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : "";
}

export function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) {
      try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
      catch { /* an invalid cookie should behave as absent, not turn the request into a server error */ }
    }
  }
  return out;
}

export function cookie(name, value, { maxAge, secure, clear } = {}) {
  const parts = [`${name}=${clear ? "" : encodeURIComponent(value)}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  if (secure) parts.push("Secure");
  parts.push(`Max-Age=${clear ? 0 : maxAge}`);
  return parts.join("; ");
}

/*
 * v1.28 data saving: text the server sends (JSON, pages, code, styles, fonts) is compressed with brotli or gzip when
 * the phone accepts it, usually to a quarter of its size or less. `res.acceptEncoding` is set by the request handler.
 * res.sentBytes and res.rawBytes record what went over the wire and what it would have been, for the data dashboard.
 */
const COMPRESSIBLE = /json|text\/|javascript|css|svg|xml|manifest|font\/ttf|calendar|wasm/; // v2.42.6 wasm: the photo engine is 14 MB, 3.5 MB compressed
export const encodingFor = (res) => { const ae = String(res?.acceptEncoding || ""); return /\bbr\b/.test(ae) ? "br" : /\bgzip\b/.test(ae) ? "gzip" : null; };
export function squeeze(buf, enc, quality = 5) {
  return enc === "br" ? brotliCompressSync(buf, { params: { [Z.BROTLI_PARAM_QUALITY]: quality, [Z.BROTLI_PARAM_SIZE_HINT]: buf.length } }) : gzipSync(buf, { level: quality >= 9 ? 9 : 6 });
}

export function send(res, status, body, headers = {}) {
  if (res.headersSent) return;
  const isJson = typeof body !== "string" && !Buffer.isBuffer(body);
  let payload = Buffer.isBuffer(body) ? body : Buffer.from(isJson ? JSON.stringify(body) : String(body ?? ""));
  const h = { "Content-Type": isJson ? "application/json; charset=utf-8" : "text/plain; charset=utf-8", "Cache-Control": "no-store", ...headers };
  res.rawBytes = payload.length;
  const enc = payload.length >= 1024 && !h["Content-Encoding"] && COMPRESSIBLE.test(h["Content-Type"]) ? encodingFor(res) : null;
  if (enc) {
    payload = squeeze(payload, enc);
    h["Content-Encoding"] = enc;
    h["Vary"] = "Accept-Encoding";
  }
  h["Content-Length"] = payload.length;
  res.sentBytes = payload.length;
  res.writeHead(status, h);
  res.end(res.req?.method === "HEAD" ? undefined : payload);
}

/** Compressed copies of the app's files, made once per file (and again when the file changes). */
const packed = new Map();
function packedFile(file, mtimeMs, enc) {
  const key = `${file}|${enc}`;
  const hit = packed.get(key);
  if (hit && hit.mtime === mtimeMs) return hit.buf;
  const raw = readFileSync(file);
  // Big files (the photo engine) at a quicker level: best compression would take many seconds for little gain.
  const buf = squeeze(raw, enc, enc === "br" ? (raw.length > 4 * 1048576 ? 6 : 10) : 9);
  packed.set(key, { mtime: mtimeMs, buf });
  return buf;
}

/** The body exactly as it was sent, for a request whose signature covers it. */
export async function readBody(req, limit = 256 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, "Request is too large.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
export async function readJson(req, limit = 256 * 1024) {
  if (!String(req.headers["content-type"] || "").includes("application/json")) throw new HttpError(415, "JSON required.");
  const raw = await readBody(req, limit);
  let body;
  try {
    body = JSON.parse(raw.toString("utf8") || "{}");
  } catch {
    throw new HttpError(400, "Invalid JSON.");
  }
  // Every route reads fields off the body, so anything that is not an object (null, a number, a string) is refused here.
  if (body === null || typeof body !== "object") throw new HttpError(400, "Invalid JSON.");
  return body;
}

/** Streams a raw request body to disk, enforcing a byte limit. Returns the byte count. */
export async function saveBody(req, path, limitBytes) {
  const declared = Number(req.headers["content-length"] || 0);
  if (declared > limitBytes) throw new HttpError(413, `File is too large (limit ${Math.round(limitBytes / 1048576)} MB).`);
  let size = 0;
  const guard = new Transform({
    transform(chunk, _enc, cb) {
      size += chunk.length;
      if (size > limitBytes) cb(new HttpError(413, `File is too large (limit ${Math.round(limitBytes / 1048576)} MB).`));
      else cb(null, chunk);
    },
  });
  try {
    await pipeline(req, guard, createWriteStream(path, { flags: "wx", mode: 0o600 }));
  } catch (error) {
    await rm(path, { force: true });
    throw error instanceof HttpError ? error : new HttpError(400, "Upload was interrupted. Please try again.");
  }
  if (size === 0) {
    await rm(path, { force: true });
    throw new HttpError(400, "The file is empty.");
  }
  return size;
}

export class Router {
  routes = [];
  add(method, pattern, handler, opts = {}) {
    const keys = [];
    const regex = new RegExp(
      "^" + pattern.replace(/\/:([a-zA-Z]+)/g, (_m, k) => (keys.push(k), "/([^/]+)")) + "/?$",
    );
    this.routes.push({ method, regex, keys, handler, opts });
  }
  get(p, h, o) { this.add("GET", p, h, o); }
  post(p, h, o) { this.add("POST", p, h, o); }
  put(p, h, o) { this.add("PUT", p, h, o); }
  patch(p, h, o) { this.add("PATCH", p, h, o); }
  delete(p, h, o) { this.add("DELETE", p, h, o); }
  match(method, path) {
    let pathMatched = false;
    for (const r of this.routes) {
      const m = r.regex.exec(path);
      if (!m) continue;
      pathMatched = true;
      if (r.method !== method) continue;
      const params = {};
      try { r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1]))); }
      catch { throw new HttpError(400, "This address contains invalid characters."); }
      return { route: r, params };
    }
    return pathMatched ? { methodNotAllowed: true } : null;
  }
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif", // v3.1 the moving badge in emails
  ".mp4": "video/mp4",
  ".apk": "application/vnd.android.package-archive", // v3.6.1 the Android app (/android)
  ".mp3": "audio/mpeg",
  ".vtt": "text/vtt; charset=utf-8",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
  ".gz": "application/gzip", // v2.42.5 the phone text reader's language data
  ".wasm": "application/wasm", // v2.42.6 the photo engine (MediaPipe)
  ".tflite": "application/octet-stream", // v2.42.6 its face and person models
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".pdf": "application/pdf",
};

export function serveStatic(req, res, publicDir, pathname, options = {}) {
  const rel = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, "");
  const file = resolve(join(publicDir, rel));
  if (!file.startsWith(resolve(publicDir))) return false;
  let stat;
  try {
    stat = statSync(file);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;
  const type = options.contentType || MIME[extname(file).toLowerCase()];
  if (!type) return false;
  // Code and styles revalidate on every load (cheap 304s) so updates reach learners immediately.
  const revalidate = /\.(html|js|mjs|css|webmanifest)$/.test(file);
  const lastModified = stat.mtime.toUTCString();
  const headers = {
    "Content-Type": type,
    "Cache-Control": options.cacheControl || (revalidate ? "no-cache" : "public, max-age=86400"),
    "Last-Modified": lastModified,
    ...securityHeaders(req),
    ...(options.frameable ? { "Content-Security-Policy": "frame-ancestors 'self'", "X-Frame-Options": "SAMEORIGIN" } : {}),
    ...(options.headers || {}),
  };
  // v2.42.4 "not modified" only for the very same file: same size and time (an ETag), or exactly the same time. "Older
  // than what you have" used to confirm a browser's old copy whenever an installed file carried an earlier date.
  const etag = `W/"${stat.size.toString(36)}-${Math.floor(stat.mtimeMs).toString(36)}"`;
  headers.ETag = etag;
  const since = Date.parse(req.headers["if-modified-since"] || "");
  const inm = req.headers["if-none-match"];
  if (inm ? inm.split(/\s*,\s*/).includes(etag) : since && Math.floor(stat.mtimeMs / 1000) * 1000 === since) {
    res.writeHead(304, headers);
    res.end();
    return true;
  }
  // Byte ranges: iPhone Safari won't play video without them, and they let phones fetch only what they show.
  const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ""));
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : Math.max(0, stat.size - Number(range[2]));
    let end = range[1] && range[2] ? Math.min(Number(range[2]), stat.size - 1) : stat.size - 1;
    if (start >= stat.size || start > end) {
      res.writeHead(416, { ...headers, "Content-Range": `bytes */${stat.size}` });
      return res.end(), true;
    }
    res.sentBytes = res.rawBytes = end - start + 1;
    res.writeHead(206, { ...headers, "Accept-Ranges": "bytes", "Content-Range": `bytes ${start}-${end}/${stat.size}`, "Content-Length": end - start + 1 });
    if (req.method === "HEAD") return res.end(), true;
    createReadStream(file, { start, end }).pipe(res);
    return true;
  }
  res.rawBytes = stat.size;
  const enc = stat.size >= 1024 && COMPRESSIBLE.test(type) ? encodingFor(res) : null;
  if (enc) {
    let buf = null;
    try { buf = packedFile(file, stat.mtimeMs, enc); } catch { /* serve it as it is */ }
    if (buf) {
      res.sentBytes = buf.length;
      res.writeHead(200, { ...headers, "Content-Encoding": enc, "Vary": "Accept-Encoding", "Content-Length": buf.length });
      return res.end(req.method === "HEAD" ? undefined : buf), true;
    }
  }
  res.sentBytes = stat.size;
  res.writeHead(200, { ...headers, "Accept-Ranges": "bytes", "Content-Length": stat.size });
  if (req.method === "HEAD") return res.end(), true;
  createReadStream(file).pipe(res);
  return true;
}
