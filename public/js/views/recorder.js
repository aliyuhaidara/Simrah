// v2.96 Recorder: record a lecture or meeting, tap when something matters, and jump back to it later. The sound never leaves the phone. No AI.
import { confirmDialog, h, icon, modal, toast } from "../ui.js";
import { state } from "../main.js";
import { act, day, field, frame, wait } from "../everyday/kit.js";

let dbp; const idb = () => (dbp ??= new Promise((yes, no) => { const r = indexedDB.open("simrah-recorder-v1", 1); r.onupgradeneeded = () => { r.result.createObjectStore("notes", { keyPath: "id" }); r.result.createObjectStore("sound", { keyPath: ["id", "n"] }); }; r.onsuccess = () => yes(r.result); r.onerror = () => { dbp = null; no(r.error); }; }));
const run = async (store, mode, fn) => { const d = await idb(); return new Promise((yes, no) => { const t = d.transaction(store, mode), r = fn(t.objectStore(store)); t.oncomplete = () => yes(r?.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error || new Error("This phone has no space left.")); }); };
const span = (id) => IDBKeyRange.bound([id, 0], [id, 1e9]), hms = (s) => { s = Math.max(0, Math.floor(s)); const p = (x) => String(x).padStart(2, "0"); return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; };
const MARKS = [["star", "Important"], ["pen", "Exam hint"], ["help", "Ask later"], ["check", "To do"]], size = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(b > 1e7 ? 0 : 1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
let live = null; // one recording at a time

export async function recorder({ main, setTitle, onCleanup }) {
  setTitle("Recorder", "/apps"); frame(main, "rec"); main.replaceChildren(wait()); const uid = state.user.id; let alive = true, tick = 0, url = "";
  const notes = async () => ((await run("notes", "readonly", (s) => s.getAll())) || []).filter((n) => n.uid === uid).sort((a, b) => b.at - a.at), put = (n) => run("notes", "readwrite", (s) => s.put(n));
  const free = () => { if (url) URL.revokeObjectURL(url); url = ""; };
  onCleanup?.(() => { alive = false; clearInterval(tick); free(); if (live) { stop().catch(() => {}); toast("Recording saved."); } });
  const secs = () => (live ? live.before + (live.on ? (performance.now() - live.on) / 1000 : 0) : 0);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast("This browser can't record sound. Try Chrome.");
    let mic; try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); } catch (e) { return toast(e?.name === "NotAllowedError" ? "Allow the microphone for Simrah in your browser settings, then try again." : "No microphone could be opened. Close other apps using it."); }
    const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t)) || "", rec = new MediaRecorder(mic, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 }), now = new Date();
    const note = { id: crypto.randomUUID(), uid, at: Date.now(), name: `Recording, ${now.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`, secs: 0, bytes: 0, type: rec.mimeType || type, marks: [], open: true }; await put(note);
    live = { rec, mic, note, before: 0, on: performance.now(), n: 0, saves: Promise.resolve(), full: false };
    rec.addEventListener("dataavailable", (e) => { if (!e.data.size || !live && !note.open) return; const L = live || { n: note.n || 0 }, n = L.n++; note.n = L.n; note.bytes += e.data.size; if (live) note.secs = secs(); L.saves = (L.saves || Promise.resolve()).then(async () => { await run("sound", "readwrite", (s) => s.put({ id: note.id, n, data: e.data })); await put(note); }).catch(() => { if (live && !live.full) { live.full = true; toast("This phone is full, so the recording stopped. What was recorded is kept."); stop(); } }); });
    mic.getAudioTracks()[0].addEventListener("ended", () => { if (live) { toast("The microphone was taken by another app. The recording is saved."); stop(); } });
    rec.start(5000); try { live.lock = await navigator.wakeLock?.request("screen"); } catch { /* the screen may sleep */ } draw();
  }
  async function stop() {
    const L = live; if (!L) return; L.note.secs = secs(); if (L.on) { L.before = L.note.secs; L.on = 0; } await new Promise((yes) => { if (L.rec.state === "inactive") return yes(); L.rec.addEventListener("stop", yes, { once: true }); L.rec.stop(); }); await L.saves; L.mic.getTracks().forEach((t) => t.stop()); L.lock?.release?.().catch(() => {}); L.note.open = false; live = null; await put(L.note).catch(() => {}); if (alive) draw();
  }
  function recording() {
    const time = h("p", { class: "rc-time", role: "timer" }), marks = h("ul", { class: "ev-list rc-marks" }), pause = act("Pause", () => { if (live.on) { live.before = secs(); live.on = 0; live.rec.pause(); } else { live.on = performance.now(); live.rec.resume(); } say(); }, { cls: "soft" }), dot = h("i", { class: "rc-dot" });
    const say = () => { time.textContent = hms(secs()); pause.lastChild.textContent = live.on ? "Pause" : "Carry on"; dot.classList.toggle("off", !live.on); }, list = () => marks.replaceChildren(...[...live.note.marks].reverse().slice(0, 6).map((m) => h("li", null, h("span", null, h("b", null, m.text)), h("time", null, hms(m.t)))));
    clearInterval(tick); tick = setInterval(() => { if (live && alive) say(); }, 500);
    main.replaceChildren(h("section", { class: "rc-live" }, h("p", { class: "rc-on" }, dot, "Recording on this phone"), time, h("div", { class: "rc-tap", "aria-label": "Mark this moment" }, MARKS.map(([ic, t]) => h("button", { type: "button", onclick: () => { live.note.marks.push({ t: Math.max(0, secs() - 3), text: t }); put(live.note); navigator.vibrate?.(20); list(); } }, icon(ic), h("span", null, t))))),
      marks, h("div", { class: "ev-row" }, pause, act("Stop and save", stop, { cls: "danger" })), h("p", { class: "ev-note" }, "Keep Simrah open on the screen while you record. If a call comes in, check afterwards that it is still running.")); say(); list();
  }
  async function playing(n) {
    clearInterval(tick); free(); const parts = (await run("sound", "readonly", (s) => s.getAll(span(n.id)))) || [], a = h("audio", { controls: true, preload: "metadata" }), marks = h("ul", { class: "ev-list rc-marks" }), blob = new Blob(parts.map((p) => p.data), { type: n.type || "audio/webm" }); url = URL.createObjectURL(blob); a.src = url;
    a.addEventListener("loadedmetadata", () => { if (a.duration === Infinity) { a.addEventListener("durationchange", () => { a.currentTime = 0; }, { once: true }); a.currentTime = 1e7; } }, { once: true });
    const go = (t) => { a.currentTime = t; a.play().catch(() => {}); }, paint = () => marks.replaceChildren(...n.marks.sort((x, y) => x.t - y.t).map((m) => h("li", null, h("button", { type: "button", class: "rc-jump", onclick: () => go(m.t) }, icon("play"), h("time", null, hms(m.t)), h("b", null, m.text)), h("button", { type: "button", class: "icon-btn", "aria-label": `Change ${m.text}`, onclick: () => rename(m) }, icon("edit")))));
    const rename = (m) => { const i = h("input", { class: "input", maxlength: 200, value: m.text }); modal("What is at this point?", h("div", { class: "ev-form" }, field("Words", i)), [{ label: "Delete", class: "ghost", value: "del" }, { label: "Save", value: "ok" }]).then(async (v) => { if (v === "del") n.marks = n.marks.filter((x) => x !== m); else if (v === "ok") m.text = i.value.trim() || m.text; else return; await put(n); paint(); }); };
    const name = h("input", { class: "input rc-name", maxlength: 120, value: n.name, "aria-label": "Name of the recording" }); name.addEventListener("change", async () => { n.name = name.value.trim() || n.name; await put(n); });
    const speed = h("div", { class: "ev-choose", "aria-label": "Speed" }, [1, 1.25, 1.5, 2].map((v) => h("button", { type: "button", class: v === 1 ? "on" : "", onclick: (e) => { a.playbackRate = v; for (const b of speed.children) b.classList.toggle("on", b === e.currentTarget); } }, `${v}×`))), file = () => new File([blob], `${n.name.replace(/[^\p{L}\p{N} ,-]/gu, "").slice(0, 60) || "Recording"}.${/mp4/.test(n.type) ? "m4a" : "webm"}`, { type: (n.type || "audio/webm").split(";")[0] });
    main.replaceChildren(h("button", { type: "button", class: "ev-link rc-back", onclick: draw }, "All recordings"), field("Name", name), h("div", { class: "rc-play" }, a, speed), h("section", { class: "ev-sec" }, h("h2", null, "Marks"), n.marks.length ? h("p", { class: "ev-note" }, "Tap one to hear from there.") : "", marks, act("Mark this point", async () => { n.marks.push({ t: a.currentTime, text: "Important" }); await put(n); paint(); }, { cls: "soft", ic: "plus" })),
      h("div", { class: "ev-row" }, act("Save the file", () => { const l = h("a", { href: url, download: file().name }); document.body.append(l); l.click(); l.remove(); }, { cls: "soft", ic: "download" }), navigator.canShare?.({ files: [file()] }) ? act("Send", async () => { await navigator.share({ files: [file()], title: n.name }).catch(() => {}); }, { cls: "soft", ic: "share" }) : null),
      act("Delete the recording", async () => { if (!(await confirmDialog("Delete this recording?", "The sound and its marks are only on this phone. They can't be brought back.", "Delete", "hold"))) return; await run("sound", "readwrite", (s) => s.delete(span(n.id))); await run("notes", "readwrite", (s) => s.delete(n.id)); draw(); }, { cls: "ghost ev-danger" })); paint(); scrollTo(0, 0);
  }
  async function draw() {
    if (!alive) return; free(); if (live) return recording(); clearInterval(tick); const all = await notes(); if (!alive) return; for (const n of all) if (n.open) { n.open = false; await put(n); } // a recording cut off by a flat battery is still there
    main.replaceChildren(h("header", { class: "ev-head" }, h("h1", null, "Hear the part that mattered"), h("p", null, "Tap a mark while they talk. Later, jump straight to it.")), h("button", { type: "button", class: "rc-start", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await start(); } finally { if (b.isConnected) b.disabled = false; } } }, icon("mic"), h("span", null, "Start recording")), h("p", { class: "ev-note rc-ask" }, "Ask first: tell the lecturer or the people in the room that you're recording."),
      all.length ? h("section", { class: "ev-sec" }, h("h2", null, "On this phone"), h("ul", { class: "ev-list" }, all.map((n) => h("li", null, h("button", { type: "button", class: "rc-open", onclick: () => playing(n) }, icon("play"), h("span", null, h("b", null, n.name), h("small", null, `${hms(n.secs)}, ${n.marks.length} ${n.marks.length === 1 ? "mark" : "marks"}, ${size(n.bytes)}`))))))) : h("p", { class: "muted" }, "Your recordings will be listed here."),
      h("p", { class: "ev-note" }, "Recordings stay on this phone only. They are not sent to Simrah or backed up, so save the important ones as files. One hour takes about 15 MB."));
  }
  try { navigator.storage?.persist?.(); } catch { /* fine */ } await draw();
}
