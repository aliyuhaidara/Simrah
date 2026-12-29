// Service worker: makes the app installable, opens it with no connection, keeps saved copies of the
// learner's data requests, and shows study reminders. The server stamps the version in, so each release
// installs a fresh worker with a fresh copy of the app.
//
// v1.28 data saving:
//   - an update downloads only the files that changed (the manifest gives each file a fingerprint; unchanged ones
//     are copied from the previous version already on the phone);
//   - the app's own files are then served from the phone, with no trip to the server, until the next update;
//   - Qur'an recitations the learner saved are played from the phone;
//   - every download is counted (bytes over the network, and bytes the phone didn't have to download) and reported
//     to the page for the data meter (public/js/datameter.js).
// The query parameter is authoritative because some hosting layers serve this file directly and
// cannot replace the build placeholder in src/app.js. Versioning the script URL still forces an update.
const requestedVersion = new URL(self.location.href).searchParams.get("v") || "";
// v1.48 "0.0.0" came from pages that registered the worker before they knew the version: never trust it.
const VERSION = /^\d+\.\d+\.\d+$/.test(requestedVersion) && requestedVersion !== "0.0.0" ? requestedVersion : "__VERSION__";
const SHELL = "lwm-shell-" + VERSION;
const DATA = "lwm-data-v1"; // also written by the page (public/js/offline.js) when it saves a whole course
const AUDIO = "lwm-audio-v1"; // recitations and voice clips saved for offline (public/js/deenOffline.js)
const FONTS = "lwm-fonts-v1"; // v2.22 the Qur'an typefaces (served by /api/deen/font/…), kept across releases
const VENDOR = "lwm-vendor-v1"; // v2.42.2 the PDF libraries Docs needs offline (2.3 MB), kept across releases
const SUITE = "lwm-suite-v1"; // v3.0 Insight Studio and Audit House, saved whole the first time each is opened (views/suites.js)
const SLOW = 4000; // on a slow line, show the saved copy after this long rather than a blank screen
let wrote = 0; // v3.6.1 when this phone last changed something: after that a saved copy would look like the change was lost
try { importScripts("/js/outboxSend.js?v=" + VERSION); } catch { /* v3.4 the page still sends what was done offline */ }
const HEADERS = 350; // about what the request and response headers cost, on top of the body

/* ---------- the data meter ---------- */

let stash = { net: 0, saved: 0, kinds: {} }; // counted while no page could be told (an update, a page still opening)
const wire = (res) => (res ? (Number(res.headers.get("x-wire-bytes")) || Number(res.headers.get("content-length")) || 0) : 0);
const kindOf = (url) => (url.origin !== location.origin ? "audio" : url.pathname.startsWith("/api/deen") ? "deen" : url.pathname.startsWith("/api/") ? "study"
  : url.pathname.startsWith("/media/") ? "videos" : /\.(png|jpe?g|webp|gif|svg)$/.test(url.pathname) ? "pictures" : "app");
async function note(clientId, kind, net, saved) {
  if (!net && !saved && !stash.net && !stash.saved) return;
  stash.net += net; stash.saved += saved;
  stash.kinds[kind] = (stash.kinds[kind] || 0) + net;
  const c = clientId ? await self.clients.get(clientId) : (await self.clients.matchAll({ type: "window" }))[0];
  if (!c) return;
  c.postMessage({ type: "data-used", ...stash });
  stash = { net: 0, saved: 0, kinds: {} };
}

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    let files = ["/", "/css/app.css", "/js/main.js", "/js/ui.js", "/js/api.js", "/js/offline.js", "/brand/mark.svg?v=4"];
    let hashes = {};
    try {
      const res = await fetch("/asset-manifest.json", { cache: "no-store" });
      if (res.ok) { const m = await res.json(); files = m.files; hashes = m.hashes || {}; stash.net += wire(res) + HEADERS; stash.kinds.updates = (stash.kinds.updates || 0) + wire(res) + HEADERS; }
    } catch { /* keep the short list */ }
    // v1.48 unchanged files are copied only from a properly versioned copy (never the shared "0.0.0" one, which could
    // hold a stale file under a new fingerprint).
    const old = (await caches.keys()).filter((k) => /^lwm-shell-\d+\.\d+\.\d+$/.test(k) && k !== SHELL && k !== "lwm-shell-0.0.0");
    const previous = async (f, hash) => {
      for (const k of old) {
        const r = await (await caches.open(k)).match(f);
        if (r && r.headers.get("x-asset-hash") === hash) return r;
      }
      return null;
    };
    // v2.42.3 the fingerprints are kept, so a file that fails to download now is fetched later by its fingerprinted
    // address too (a plain address can come back old from a cache on the way, mixing two releases on the phone).
    await cache.put("/__asset-hashes", new Response(JSON.stringify(hashes), { headers: { "content-type": "application/json" } })).catch(() => {});
    // One missing file must not stop the app from being saved.
    await Promise.all(files.map(async (f) => {
      try {
        const hash = hashes[f];
        const had = hash && await previous(f, hash);
        if (had) { stash.saved += wire(had) + HEADERS; return cache.put(f, had); }
        // The fingerprint in the address gets past any cache on the way (hosting, proxies) that kept the old file.
        const res = await fetch(new Request(hash ? `${f}${f.includes("?") ? "&" : "?"}h=${hash}` : f, { cache: "reload" }));
        if (!res.ok) return;
        const bytes = wire(res);
        stash.net += bytes + HEADERS;
        stash.kinds.updates = (stash.kinds.updates || 0) + bytes + HEADERS;
        const headers = new Headers(res.headers);
        headers.delete("content-encoding"); headers.delete("content-length");
        headers.set("x-wire-bytes", String(bytes));
        if (hash) headers.set("x-asset-hash", hash);
        await cache.put(f, new Response(await res.blob(), { status: 200, headers }));
      } catch { /* this file is fetched when first needed */ }
    }));
    // v3.5 parts that are fetched only when they are first opened (Simcut, the word list): what this phone already had is
    // brought along, so an update never takes away something that worked with no internet. A changed file is fetched anew.
    const known = new Set(files);
    await Promise.all(Object.keys(hashes).filter((f) => !known.has(f)).map(async (f) => {
      try {
        const had = await previous(f, hashes[f]);
        if (had) return void (await cache.put(f, had));
        let used = false; for (const k of old) if (await (await caches.open(k)).match(f)) { used = true; break; }
        if (!used) return;
        const res = await fetch(new Request(`${f}?h=${hashes[f]}`, { cache: "reload" })); if (!res.ok) return;
        const bytes = wire(res); stash.net += bytes + HEADERS; stash.kinds.updates = (stash.kinds.updates || 0) + bytes + HEADERS;
        const headers = new Headers(res.headers); headers.delete("content-encoding"); headers.delete("content-length"); headers.set("x-wire-bytes", String(bytes)); headers.set("x-asset-hash", hashes[f]);
        await cache.put(f, new Response(await res.blob(), { status: 200, headers }));
      } catch { /* fetched when it is next opened */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== SHELL && k !== DATA && k !== AUDIO && k !== FONTS && k !== VENDOR && (k.startsWith("lwm-shell-") || k.startsWith("studyloop-"))) await caches.delete(k);
    await self.clients.claim();
    note(null, "updates", 0, 0);
  })());
});

const timeout = (ms) => new Promise((_, no) => setTimeout(() => no(new Error("slow")), ms));

/** Fresh from the network when it answers in time; otherwise the saved copy. */
async function networkFirst(request, cacheName, key = request, { save = () => true, mark = false, wait = SLOW, clientId = null, kind = "app" } = {}) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(key);
  const fromNet = fetch(request).then((res) => {
    note(clientId, kind, wire(res) + HEADERS, 0);
    if (res.ok && save(res)) {
      const headers = new Headers(res.headers);
      headers.set("x-wire-bytes", String(wire(res)));
      headers.delete("content-encoding"); headers.delete("content-length");
      res.clone().blob().then((b) => cache.put(key, new Response(b, { status: res.status, headers }))).catch(() => {});
    }
    return res;
  });
  if (!saved) return fromNet;
  const copy = () => {
    note(clientId, kind, 0, wire(saved) + HEADERS);
    if (!mark) return saved;
    const headers = new Headers(saved.headers);
    headers.set("x-offline-copy", "1");
    return new Response(saved.body, { status: 200, headers });
  };
  if (self.navigator.onLine === false) { fromNet.catch(() => {}); return copy(); }
  try {
    return await Promise.race([fromNet, timeout(wait)]);
  } catch {
    fromNet.catch(() => {});
    return copy();
  }
}

/** The app's own files: from this version's saved copy when it has one (it only changes with an update). */
let knownHashes = null;
async function appFile(request, key, clientId) {
  const cache = await caches.open(SHELL);
  const saved = await cache.match(key);
  try { knownHashes ||= await cache.match("/__asset-hashes").then((r) => (r ? r.json() : {})); } catch { knownHashes = {}; }
  // v2.71 a file asked for with ?v=… has the fingerprint of its path; a file with no fingerprint at all is never answered
  // from an old saved copy while online (it was: chat.css stayed old after updates)
  const hash = knownHashes?.[key] || knownHashes?.[key.split("?")[0]], savedHash = saved?.headers.get("x-asset-hash");
  if (saved && savedHash && hash && savedHash === hash) { note(clientId, "app", 0, wire(saved) + HEADERS); return saved; }
  // v2.42.3 a file of this release that wasn't saved at install (v2.42.4: or was saved from an old copy, like the
  // administration screens): fetch it by its fingerprint, past every cache, so it can't come back old
  try {
    if (hash) {
      const res = await fetch(new Request(`${key}${key.includes("?") ? "&" : "?"}h=${hash}`, { cache: "reload" }));
      if (res.ok) {
        const headers = new Headers(res.headers); headers.delete("content-encoding"); headers.delete("content-length"); headers.set("x-asset-hash", hash); headers.set("x-wire-bytes", String(wire(res)));
        const body = await res.blob(); note(clientId, "app", body.size + HEADERS, 0);
        cache.put(key, new Response(body, { status: 200, headers })).catch(() => {});
        return new Response(body, { status: 200, headers });
      }
    }
  } catch { /* offline: the usual way below answers from whatever is saved */ }
  return networkFirst(request, SHELL, key, { clientId, kind: "app" });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  const clientId = e.clientId || e.resultingClientId || null;
  // A recitation saved on the phone plays from the phone.
  // v2.22 recitations from the other reciter hosts play from the phone too when they were saved for offline.
  if (req.method === "GET" && ["everyayah.com", "cdn.mp3quran.net", "download.quranicaudio.com"].includes(url.hostname) && !req.headers.get("range")) {
    return e.respondWith(caches.open(AUDIO).then((c) => c.match(url.href)).then((r) => { if (r) { note(clientId, "audio", 0, wire(r) || 80_000); return r; } return fetch(req); }).catch(() => fetch(req)));
  }
  // v2.22 the Qur'an typefaces: cache first, they never change.
  if (req.method === "GET" && url.origin === location.origin && url.pathname.startsWith("/api/deen/font/")) {
    return e.respondWith(caches.open(FONTS).then(async (c) => { const hit = await c.match(url.pathname); if (hit) return hit; const res = await fetch(req); if (res.ok) c.put(url.pathname, res.clone()).catch(() => {}); return res; }));
  }
  if (req.method === "GET" && url.hostname === "cdn.islamic.network") {
    // The copy saved for offline may be at the reciter's other bitrate: any of them plays.
    const alts = [64, 128, 192].map((b) => url.href.replace(/\/audio\/\d+\//, `/audio/${b}/`)).filter((x) => x !== url.href);
    return e.respondWith(caches.open(AUDIO).then(async (c) => { for (const u of [url.href, ...alts]) { const r = await c.match(u); if (r) return r; } return null; }).then((r) => {
      if (r) { note(clientId, "audio", 0, wire(r) || 80_000); return r; }
      return fetch(req);
    }));
  }
  // v2.51 the phone's Share sheet: files shared to Simrah wait in a cache, then the app opens the player or the reader.
  if (req.method === "POST" && url.origin === location.origin && url.pathname === "/share-target") {
    return e.respondWith((async () => {
      let media = true, n = 0, text = "";
      try {
        const form = await req.formData(), c = await caches.open("simrah-share");
        for (const f of form.getAll("files")) {
          if (!(f instanceof File) || f.size > 60 * 1048576) continue;
          if (!/^(audio|video|image)\//.test(f.type)) media = false;
          await c.put(`/__share/${Date.now()}-${n++}`, new Response(f, { headers: { "content-type": f.type || "application/octet-stream", "x-name": encodeURIComponent(f.name || "shared file") } }));
        }
        text = [form.get("title"), form.get("text"), form.get("url")].filter(Boolean).join(" ").slice(0, 2000);
      } catch { /* nothing usable was shared */ }
      if (!n) return Response.redirect(text ? `/chat?q=${encodeURIComponent(text)}` : "/open", 303);
      return Response.redirect(`${media ? "/player" : "/open"}?shared=1`, 303);
    })());
  }
  if (req.method !== "GET" && url.origin === location.origin && url.pathname.startsWith("/api/")) wrote = Date.now();
  if (req.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/")) {
    // The learner's own data: keep a copy so courses open offline. Admin pages, downloads and one-off calls are never kept.
    if (/^\/api\/(admin|cron|record\.csv|push|notify|version|growth|pocket|calls|suite)(\/|$)/.test(url.pathname) || req.headers.get("range") || /^\/api\/videos\/[^/]+\/file\//.test(url.pathname)) return; // v1.54 videos: the player counts its own data
    const kind = kindOf(url);
    // JSON and pictures; and (v1.28) the administrator's My Deen recordings, so azkar play offline.
    const ok = (res) => /json|image\//.test(res.headers.get("content-type") || "") || (/^\/api\/deen\/audio\//.test(url.pathname) && /audio\//.test(res.headers.get("content-type") || ""));
    // "?fresh" (asked for right after signing in or changing something): never answer from the saved copy, but refresh it.
    if (url.searchParams.has("fresh")) {
      return e.respondWith(fetch(req).then((res) => {
        note(clientId, kind, wire(res) + HEADERS, 0);
        if (res.ok && ok(res)) caches.open(DATA).then((c) => c.put(url.pathname, res.clone())).catch(() => {});
        return res;
      }));
    }
    return e.respondWith(networkFirst(req, DATA, url.pathname + url.search, { save: ok, mark: true, wait: Date.now() - wrote < 60000 ? 12000 : 3500, clientId, kind }));
  }
  // v2.42.2 the PDF reader and PDF maker (Simrah Docs, scans, business tools): from the phone first, so Docs works
  // offline; refreshed quietly in the background while online, and kept through app updates (they rarely change).
  if (url.pathname.startsWith("/vendor/")) {
    return e.respondWith(caches.open(VENDOR).then(async (c) => {
      const key = url.pathname, hit = await c.match(key);
      const get = () => fetch(req).then(async (res) => {
        if (!res.ok) return res;
        note(clientId, "app", wire(res) + HEADERS, 0);
        const headers = new Headers(res.headers); headers.delete("content-encoding"); headers.delete("content-length"); headers.set("x-saved-at", String(Date.now()));
        const body = await res.blob(); c.put(key, new Response(body, { status: 200, headers })).catch(() => {});
        return new Response(body, { status: 200, headers });
      });
      if (hit) { // checked for a newer copy at most once a week, so using Docs online costs no data
        // v2.42.6 the text reader and photo engine (several MB) are never re-checked: a new version gets a new address
        const big = /^\/vendor\/(tesseract|mediapipe|mediabunny)\//.test(key);
        if (!big && Date.now() - Number(hit.headers.get("x-saved-at") || 0) > 7 * 864e5) e.waitUntil(get().catch(() => {}));
        note(clientId, "app", 0, wire(hit) + HEADERS); return hit;
      }
      return get();
    }));
  }
  // v3.0 the pages of Insight Studio and Audit House are pages of their own, not the app's shell. Their scripts carry a
  // fingerprint in the address, so a saved one is always the right one.
  if (url.pathname.startsWith("/suite/")) {
    if (url.pathname === "/suite/files.json") return;
    if (url.pathname.endsWith(".html")) return e.respondWith(networkFirst(req, SUITE, url.pathname, { clientId, kind: "app" }));
    return e.respondWith(caches.open(SUITE).then(async (c) => {
      const key = url.pathname + url.search, hit = await c.match(key);
      if (hit) { note(clientId, "app", 0, wire(hit) + HEADERS); return hit; }
      const res = await fetch(req); note(clientId, "app", wire(res) + HEADERS, 0);
      if (res.ok) c.put(key, res.clone()).catch(() => {});
      return res;
    }));
  }
  if (url.pathname.startsWith("/cal/") || url.pathname.startsWith("/media/") || url.pathname.startsWith("/download/") || url.pathname === "/sw.js" || url.pathname === "/asset-manifest.json" || url.pathname === "/healthz" || url.pathname === "/meeting") return; // v3.4 a meeting is a page of its own and needs the internet anyway
  // Every page of the app is the same shell; code, styles, fonts and pictures are kept as they are fetched.
  // v2.48 the public pages for search engines are their own pages, not the app: never saved as the app's shell.
  if (/^\/(features|courses|passport)(\/|$)|^\/(robots\.txt|sitemap\.xml)$/.test(url.pathname)) return;
  if (req.mode === "navigate") return e.respondWith(networkFirst(req, SHELL, "/", { clientId, kind: "app" }));
  if (/\.(m?js|css|svg|png|jpg|jpeg|webp|webmanifest|woff2|ttf)$/.test(url.pathname)) e.respondWith(appFile(req, url.pathname + url.search, clientId));
});

// v3.4 the internet is back: what was changed offline is sent now, even with Simrah closed (public/js/outboxSend.js).
self.addEventListener("sync", (e) => {
  if (e.tag !== "simrah-outbox" || !self.SimrahOutbox) return;
  e.waitUntil(self.SimrahOutbox.send().then(async (r) => {
    for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage({ type: "outbox", sent: r.sent, left: r.left });
    if (r.stop === "offline" || r.stop === "server") throw new Error("not yet"); // the browser tries again later
  }));
});

// The page asks for this when someone signs out, so nothing of theirs stays on a shared phone.
self.addEventListener("message", (e) => {
  if (e.data === "clear-data") e.waitUntil(Promise.all([caches.delete(DATA), caches.delete(AUDIO), caches.delete("simrah-media")]));
  // v1.28 a page that has just opened collects what was counted before it could be told.
  if (e.data === "data-pending") e.waitUntil(note(e.source?.id || null, "app", 0, 0));
});

// Study reminders (opt-in). The server sends { title, body, url, tag }, and (v1.24) buttons: { actions, done, requireInteraction }.
// Surah al-Kahf's Friday reminder stays on screen and has an "I've recited it" button that tells the server.
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data?.text() }; }
  const actions = Array.isArray(d.actions) ? d.actions.filter((a) => a && a.action && a.title).slice(0, 2) : [];
  // v1.30 an open app plays the learner's chosen alarm sound (a closed one can only use the phone's own sound).
  if (typeof d.sound === "string" && /^[a-z]{2,12}$/.test(d.sound)) {
    e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => list.forEach((c) => c.postMessage({ type: "deen-sound", sound: d.sound }))).catch(() => {}));
  }
  // v2.65 the made-over notification (src/notify/pushStyle.js): a round icon in the kind's colour, a monochrome badge,
  // a short title, buttons, a timestamp, and notifications of one kind stacked under one tag group.
  const kind = /^[a-z]{3,10}$/.test(d.kind || "") ? d.kind : "news";
  // v2.90.4 a message for the conversation that is open and on screen right now needs no notification
  const skipIfOpen = async () => {
    if (d.silent || !/^\/messages\/[^/?]+/.test(d.url || "")) return false;
    try {
      const path = new URL(d.url, self.location.origin).pathname, list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      return list.some((c) => c.visibilityState === "visible" && new URL(c.url).pathname === path);
    } catch { return false; }
  };
  e.waitUntil(skipIfOpen().then((skip) => skip ? null : self.registration.showNotification(d.title || "Simrah", {
    body: d.body || "",
    icon: typeof d.icon === "string" && d.icon.startsWith("/notify/") ? d.icon : `/notify/simrah-${kind}.png`,
    badge: "/notify/badge.png",
    tag: d.tag || `simrah-${kind}`,
    renotify: true,
    timestamp: Number(d.timestamp) || Date.now(),
    requireInteraction: !!d.requireInteraction,
    actions,
    // v2.89 a call keeps alerting (sound and vibration) each time it is re-sent; "Call ended / answered" notices are silent
    ...(d.silent ? { silent: true, renotify: false } : {}),
    // v1.25 prayer alarms buzz like an alarm.
    ...(Array.isArray(d.vibrate) ? { vibrate: d.vibrate.slice(0, 16).map((n) => Math.max(0, Math.min(2000, Number(n) || 0))), silent: false } : {}),
    data: { url: d.url || "/", kind, tag: d.tag || "", decline: typeof d.decline === "string" && d.decline.startsWith("/api/calls/") ? d.decline : null, done: typeof d.done === "string" && d.done.startsWith("/api/") ? d.done : null, doneMsg: d.doneMsg && typeof d.doneMsg === "object" ? { title: String(d.doneMsg.title || "").slice(0, 80), body: String(d.doneMsg.body || "").slice(0, 200) } : null },
  }).then(() => (d.closeAfter > 0 ? new Promise((r) => setTimeout(async () => { try { for (const n of await self.registration.getNotifications({ tag: d.tag })) n.close(); } catch { /* gone */ } r(); }, Math.min(10, d.closeAfter) * 1000)) : null))));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const done = e.notification.data?.done;
  if (e.action === "decline" && e.notification.data?.decline) {
    e.waitUntil(fetch(e.notification.data.decline, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => {}));
    return;
  }
  if (e.action === "done" && done) {
    e.waitUntil(fetch(done, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: "{}" })
      .then((r) => { const m = e.notification.data?.doneMsg; return self.registration.showNotification(r.ok ? m?.title || "JazakAllahu khayran 🤍" : "Open the app to confirm", {
        body: r.ok ? m?.body || "Noted. A light between the two Fridays, in sha' Allah." : "We couldn't reach the app just now. Tap to open it and confirm there.",
        icon: "/notify/simrah-quran.png", badge: "/notify/badge.png", tag: e.notification.data?.tag || "deen-kahf", timestamp: Date.now(), data: { url: r.ok ? "/deen" : e.notification.data?.url || "/deen" },
      }); })
      .catch(() => {}));
    return;
  }
  if (e.action === "dismiss") return; // v2.65 "Not now"
  let to = e.notification.data?.url || "/";
  if (e.action === "answer" && /[?&]call=/.test(to)) to += "&answer=1"; // v2.90.4 "Answer" on a call notification answers it when the app opens
  if (e.action === "listen" && /^\/deen\/quran\/\d+/.test(to)) to += `${to.includes("?") ? "&" : "?"}play=1`; // v2.65 "Listen"
  const url = new URL(to, self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.location.origin) && "focus" in c) { c.navigate?.(url); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});

// v2.90.4 Pocket Simrah's model downloads in the background (public/js/pocket/background.js): the browser fetches it with the
// page closed; when it is done the file is kept here until the app is opened (or is already open) and saves it for the engine.
self.addEventListener("backgroundfetchsuccess", (e) => {
  const bgf = e.registration;
  if (!/^simrah-pocket-/.test(bgf.id)) return;
  e.waitUntil((async () => {
    try {
      const cache = await caches.open("simrah-pocket-bg");
      for (const rec of await bgf.matchAll()) { const res = await rec.responseReady; if (res && res.ok) await cache.put(rec.request.url, res); }
      e.updateUI?.({ title: "Pocket Simrah is on its way to your phone: open Simrah to finish" });
      const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      list.forEach((c) => c.postMessage({ type: "pocket-bg", state: "done" }));
    } catch (err) { e.updateUI?.({ title: "Pocket Simrah couldn't be saved. Open Simrah and try again." }); }
  })());
});
self.addEventListener("backgroundfetchfail", (e) => { if (/^simrah-pocket-/.test(e.registration.id)) e.updateUI?.({ title: "Pocket Simrah didn't finish downloading. Open Simrah to try again." }); });
self.addEventListener("backgroundfetchclick", (e) => {
  if (!/^simrah-pocket-/.test(e.registration.id)) return;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => { for (const c of list) if ("focus" in c) return c.focus(); return self.clients.openWindow("/chat"); }));
});
