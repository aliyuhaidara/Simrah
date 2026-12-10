// v2.42.3 Boot guard: a plain (non-module) script that runs even when the app's code cannot start.
// If the phone ends up with a mix of two releases (a file that failed to download during an update, then came back
// old from a cache on the way), the app's module code fails before anything is drawn and the splash spins for ever;
// the app's own repair code never runs because it lives in that same code. This watches the start-up:
//   - the code fails to load → the saved copy of the app is dropped and the page reloads, once;
//   - nothing has appeared after a while → Retry / Repair buttons, instead of an endless spinner.
// The learner's saved courses, documents, chats and recitations are never touched.
(function () {
  var KEY = "lws-boot-repair", started = Date.now(), done = false;
  function booted() { var a = document.getElementById("app"); return done || !!(a && !a.querySelector(".boot.splash")); }
  function tried() { try { var t = Number(sessionStorage.getItem(KEY) || 0); return Date.now() - t < 120000; } catch (e) { return true; } }
  function repair(force) {
    if (!force && tried()) return show("Simrah couldn't start. Tap Repair to download the app again (your courses, documents and chats stay on this phone).");
    try { sessionStorage.setItem(KEY, String(Date.now())); } catch (e) { /* private mode */ }
    var jobs = [];
    try {
      if (window.caches) jobs.push(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return /^(lwm-shell-|studyloop-|simrah-v2-bridge)/.test(k); }).map(function (k) { return caches.delete(k); })); }));
      if (navigator.serviceWorker) jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }));
    } catch (e) { /* reload anyway */ }
    Promise.all(jobs).catch(function () {}).then(function () { location.reload(); });
  }
  function show(msg) {
    if (booted() || document.getElementById("boot-guard")) return;
    var box = document.createElement("div"); box.id = "boot-guard"; box.className = "boot-guard";
    var p = document.createElement("p"); p.textContent = msg; box.appendChild(p);
    var row = document.createElement("div"); row.className = "boot-guard-row";
    var a = document.createElement("button"); a.type = "button"; a.className = "btn"; a.textContent = "Retry"; a.onclick = function () { location.reload(); };
    var b = document.createElement("button"); b.type = "button"; b.className = "btn ghost"; b.textContent = "Repair app"; b.onclick = function () { b.disabled = true; b.textContent = "Repairing…"; repair(true); };
    row.appendChild(a); if (navigator.onLine !== false) row.appendChild(b); box.appendChild(row);
    var host = document.querySelector("#app .boot.splash") || document.body; host.appendChild(box);
  }
  // The app's code failed to load or run before the first screen: almost always two releases mixed on the phone.
  function failed(ev) {
    if (booted()) return;
    var t = ev && ev.target, msg = String((ev && (ev.message || (ev.reason && ev.reason.message))) || "");
    var codeFile = t && t.tagName === "SCRIPT";
    if (!codeFile && !/export named|does not provide|import|module|Unexpected token|is not defined|Failed to fetch dynamically/i.test(msg)) return;
    if (navigator.onLine === false) return show("Simrah couldn't open offline this time. Connect once and tap Retry.");
    repair(false);
  }
  window.addEventListener("error", failed, true);
  window.addEventListener("unhandledrejection", failed);
  window.__simrahBooted = function () { done = true; var g = document.getElementById("boot-guard"); if (g) g.remove(); try { sessionStorage.removeItem(KEY); } catch (e) { /* fine */ } };
  setTimeout(function () { if (!booted()) show(navigator.onLine === false ? "Simrah is taking long to open offline." : "Simrah is taking longer than usual to open. Your connection may be slow."); }, 15000);
})();
