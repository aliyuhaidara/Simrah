import { api } from "../api.js";
import { h, icon, fmtBytes, toast } from "../ui.js";
import { LANG_NAMES, audioUrl, compressAudio, playUrl, stopAll } from "../deen/audio.js";
import { RECORD_GROUPS, recordables } from "../deen/audioGroups.js";

/*
 * v1.24 Administration → My Deen → Recordings. Record (or upload) the Arabic of each dhikr, du'a and Name of Allah,
 * and a Hausa explanation, for learners to hear in place of the phone's voice. Each recording is squeezed on this
 * device before it is sent: one channel, 16 kHz, Opus at 24 kbit/s, quiet ends trimmed (about 180 KB a minute).
 */
const GROUPS = RECORD_GROUPS;

export async function adminDeenAudio({ main, setTitle, onCleanup }) {
  setTitle("Recordings", "/admin/deen");
  main.className = "main narrow";
  onCleanup(stopAll);
  let data = await api.get("/api/admin/deen/audio");
  let group = GROUPS[0].id;
  let q = "";
  let rec = null; // the recording in progress: { key, lang, stop }
  onCleanup(() => rec?.cancel?.());
  const list = h("div", { class: "stack" });
  const stats = h("p", { class: "muted small" });
  const map = () => Object.fromEntries(Object.entries(data.index).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([l, x]) => [l, x.v]))]));

  const upload = async (key, lang, blob, row) => {
    const status = row.querySelector(`[data-st="${lang}"]`);
    status.textContent = "Squeezing…";
    let out;
    try { out = await compressAudio(blob, { onProgress: (p) => { status.textContent = `Squeezing… ${Math.round(p * 100)}%`; } }); } catch { out = { blob, secs: 0 }; }
    status.textContent = `Sending ${fmtBytes(out.blob.size)}…`;
    try {
      const res = await fetch(`/api/admin/deen/audio/${encodeURIComponent(key)}/${lang}?secs=${Math.round(out.secs || 0)}`, { method: "POST", credentials: "same-origin", headers: { "content-type": out.blob.type || "application/octet-stream" }, body: out.blob });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "The recording couldn't be saved.");
      data = await api.get("/api/admin/deen/audio");
      toast(`Saved: ${fmtBytes(body.saved.bytes)}${out.squeezed ? ` (from ${fmtBytes(blob.size)})` : ""}.`);
      draw();
    } catch (e) { toast(e.message); status.textContent = ""; }
  };

  const record = async (key, lang, row, btn) => {
    if (rec) { if (rec.key === key && rec.lang === lang) return rec.stop(); return toast("Finish the recording in progress first."); }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } }); } catch { return toast("The microphone is blocked. Allow it for this site, or upload a file instead."); }
    const type = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || "";
    const mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
    const chunks = [];
    const started = Date.now();
    const status = row.querySelector(`[data-st="${lang}"]`);
    const tick = setInterval(() => { status.textContent = `● Recording ${Math.round((Date.now() - started) / 1000)} s`; }, 300);
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    let cancelled = false;
    mr.onstop = () => {
      clearInterval(tick);
      stream.getTracks().forEach((t) => t.stop());
      rec = null;
      btn.replaceChildren(icon("mic"), "Record");
      btn.classList.remove("danger");
      if (!cancelled && chunks.length) upload(key, lang, new Blob(chunks, { type: (type || "audio/webm").split(";")[0] }), row);
    };
    mr.start(500);
    rec = { key, lang, stop: () => mr.state !== "inactive" && mr.stop(), cancel: () => { cancelled = true; mr.state !== "inactive" && mr.stop(); } };
    btn.replaceChildren(icon("stop"), "Stop");
    btn.classList.add("danger");
  };

  // v1.47 each item is listed once, with the whole Arabic to read from; one recording serves every place it is said.
  const row = (it) => {
    const keys = [it.key, ...it.also.map((x) => x.key)];
    const m = Object.fromEntries(["ar", "ha"].map((l) => { const k = keys.find((x) => data.index[x]?.[l]); return [l, k ? { ...data.index[k][l], key: k } : null]; }).filter(([, x]) => x));
    const el = h("div", { class: "card flat dn-rec-row" },
      h("div", { class: "grow" }, h("b", null, it.title), it.ar ? h("p", { class: "dn-rec-ar", dir: "rtl", lang: "ar" }, it.ar) : null, h("small", { class: "muted" }, it.sub),
        it.also.length ? h("small", { class: "dn-rec-also" }, icon("speaker"), ` One recording also plays in: ${it.also.map((x) => `${x.where} › ${x.title}`).join("; ")}`) : null));
    const langs = h("div", { class: "dn-rec-langs" });
    for (const lang of ["ar", "ha"]) {
      const x = m[lang];
      const file = h("input", { type: "file", accept: "audio/*", hidden: true });
      file.addEventListener("change", () => file.files[0] && upload(it.key, lang, file.files[0], el));
      const recBtn = h("button", { class: "btn soft small", type: "button" }, icon("mic"), "Record");
      recBtn.addEventListener("click", () => record(it.key, lang, el, recBtn));
      langs.append(h("div", { class: "dn-rec-lang" + (x ? " has" : "") },
        h("b", null, LANG_NAMES[lang]),
        h("small", { "data-st": lang }, x ? `${fmtBytes(x.bytes)}${x.secs ? ` · ${x.secs} s` : ""}` : "Not recorded"),
        h("div", { class: "row", style: { gap: "4px", flexWrap: "wrap" } },
          x ? h("button", { class: "icon-btn", type: "button", "aria-label": "Play", onclick: () => playUrl(audioUrl(map(), x.key, lang)) }, icon("play")) : null,
          recBtn,
          h("button", { class: "btn ghost small", type: "button", onclick: () => file.click() }, icon("upload"), "Upload"), file,
          x ? h("button", { class: "icon-btn", type: "button", "aria-label": "Remove", onclick: async () => { if (!confirm(`Remove the ${LANG_NAMES[lang]} recording?`)) return; try { await api.del(`/api/admin/deen/audio/${encodeURIComponent(x.key)}/${lang}`); data = await api.get("/api/admin/deen/audio"); draw(); } catch (e) { toast(e.message); } } }, icon("trash")) : null)));
    }
    el.append(langs);
    return el;
  };

  const itemsOf = (gid) => recordables().list.filter((it) => it.group === gid);
  const tabs = h("div", { class: "dn-chips" });
  const search = h("input", { class: "input", type: "search", placeholder: "Search", "aria-label": "Search" });
  search.addEventListener("input", () => { q = search.value.trim().toLowerCase(); draw(); });
  const draw = () => {
    const g = GROUPS.find((x) => x.id === group);
    tabs.replaceChildren(...GROUPS.map((x) => {
      const n = itemsOf(x.id).filter((it) => [it.key, ...it.also.map((y) => y.key)].some((k) => data.index[k])).length;
      return h("button", { class: "chip", type: "button", "aria-pressed": String(x.id === group), onclick: () => { group = x.id; draw(); } }, x.name, n ? h("small", null, ` ${n}`) : null);
    }));
    const items = itemsOf(g.id).filter((it) => !q || `${it.title} ${it.sub} ${it.also.map((y) => y.title).join(" ")}`.toLowerCase().includes(q));
    list.replaceChildren(...items.slice(0, 80).map(row), items.length > 80 ? h("p", { class: "muted small center" }, `Showing 80 of ${items.length}. Search to find the rest.`) : null);
    stats.textContent = `${data.stats.count} recording${data.stats.count === 1 ? "" : "s"}, ${fmtBytes(data.stats.bytes)} in all.`;
  };
  main.replaceChildren(
    h("h2", { class: "page-title" }, "Recordings"),
    h("p", { class: "lead" }, "Record the Arabic in your own voice (or a qari's), and a Hausa explanation. Learners hear them in the azkar, duas, Names, hadith and lessons. Each one is squeezed on this phone first, so a minute is only about 180 KB."),
    stats, tabs, search, list);
  draw();
}
