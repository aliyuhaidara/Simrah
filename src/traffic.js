import { db, now } from "./db.js";

/*
 * v1.28 the data dashboard (Administration → Developer → Data): how many bytes the server sends, grouped by kind of
 * request, with what compression saved. Counted in memory and added to the traffic table once a minute, so a busy
 * server doesn't write to the database on every request.
 *
 * Groups: the app's code (js, css), pictures, fonts, media, the app page itself, and each API route with its ids
 * taken out (/api/packs/p_123/offline → /api/packs/:id/offline).
 */
const pending = new Map();
let timer = null;

export function groupOf(path) {
  if (!path.startsWith("/api/")) {
    if (/^\/(js|css)\//.test(path)) return "app code (js, css)";
    if (/^\/fonts\//.test(path)) return "fonts";
    if (/^\/media\//.test(path)) return "videos";
    if (/^\/(brand|icons)\/|\.(png|jpe?g|webp|svg|ico)$/.test(path)) return "pictures";
    if (path === "/sw.js" || path === "/asset-manifest.json" || path === "/manifest.webmanifest") return "app updates";
    if (path.startsWith("/cal/")) return "calendar feeds";
    return "app page";
  }
  return path
    .split("/")
    .map((seg) => (/^[a-z]{1,4}_[0-9a-f-]{8,}$|^[0-9a-f-]{16,}$|^\d+$|^[A-Za-z0-9_-]{20,}$/i.test(seg) ? ":id" : seg))
    .join("/")
    .slice(0, 80);
}

export function countTraffic(path, res) {
  const sent = Number(res.sentBytes ?? res.getHeader?.("content-length") ?? 0) || 0;
  const raw = Number(res.rawBytes ?? sent) || sent;
  const key = groupOf(path);
  const x = pending.get(key) || { n: 0, sent: 0, raw: 0 };
  x.n++; x.sent += sent; x.raw += raw;
  pending.set(key, x);
  timer ??= setTimeout(flushTraffic, 60_000);
  timer.unref?.();
}

/** Adds what was counted to today's rows. */
export function flushTraffic() {
  timer = null;
  if (!pending.size) return;
  const day = now().slice(0, 10);
  try {
    for (const [route, x] of pending)
      db.run("INSERT INTO traffic (day, route, requests, sent, raw) VALUES (?,?,?,?,?) ON CONFLICT(day, route) DO UPDATE SET requests=requests+excluded.requests, sent=sent+excluded.sent, raw=raw+excluded.raw", day, route, x.n, x.sent, x.raw);
    pending.clear();
  } catch { /* database closed (tests, shutdown): try next time */ }
}

/** The dashboard: today and the last 7 and 30 days, by group, biggest first. */
export function trafficReport() {
  flushTraffic();
  const since = (days) => new Date(Date.now() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const sum = (from) => db.get("SELECT COALESCE(SUM(requests),0) AS requests, COALESCE(SUM(sent),0) AS sent, COALESCE(SUM(raw),0) AS raw FROM traffic WHERE day>=?", from);
  return {
    today: sum(since(1)), week: sum(since(7)), month: sum(since(30)),
    routes: db.all("SELECT route, SUM(requests) AS requests, SUM(sent) AS sent, SUM(raw) AS raw FROM traffic WHERE day>=? GROUP BY route ORDER BY sent DESC LIMIT 40", since(7)),
    days: db.all("SELECT day, SUM(requests) AS requests, SUM(sent) AS sent, SUM(raw) AS raw FROM traffic WHERE day>=? GROUP BY day ORDER BY day", since(30)),
    learners: db.get("SELECT COUNT(*) AS n FROM users WHERE last_seen>=?", since(1)).n,
  };
}
