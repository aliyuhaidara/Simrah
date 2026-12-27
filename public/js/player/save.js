// v3.6 Simrah Player, the editor: saving. A plain cut is copied with nothing lost, in seconds; anything else is written anew. The person
// chooses what they need (a video, only the sound, a size that WhatsApp takes) and sees how big and how long before it starts.
import { h, sheet } from "../ui.js";
import { chips, field, note, toggle } from "../cut/bits.js";
import { dropTemp, exportSound, exportVideo, plan, sizeWords, waitWords } from "../cut/export.js";
import { fileName, saveBlob, shareBlob } from "../cut/file.js";
import { ic } from "../cut/icons.js";
import * as C from "./cuts.js";
import { canCopy, copyParts } from "./copy.js";

const SOUNDS = { mp3: ["MP3", "Plays on every phone"], m4a: ["M4A", "Smaller, good quality"], wav: ["WAV", "Nothing lost, very large"] }, RATE = [["128", "Smaller", 128e3], ["192", "Good", 192e3], ["320", "Best", 320e3]], LIMITS = [[0, "No limit"], [16, "16 MB"], [25, "25 MB"], [64, "64 MB"], [100, "100 MB"]];

export function saveSheet(E, ask = "") {
  const d = E.d, video = d.kind !== "sound", src = d.src.find((s) => s.w), short = src ? Math.min(src.w * d.crop[2], src.h * d.crop[3]) : 0, T = C.total(d), one = d.src.length === 1 ? E.media[d.src[0].id] : null; let same = null, ctl = null;
  const S = { as: ask || (video ? "video" : "mp3"), rate: "192", q: Math.max(240, Math.round(Math.min(2160, short) / 2) * 2) || 720, look: "good", under: 0, copy: true };
  return sheet(video ? "Save" : "Save the sound", (close) => {
    const body = h("div", { class: "sc pe-savebox" }), size = h("p", { class: "pe-size" }), go = h("button", { type: "button", class: "sc-btn pri wide big", onclick: () => run(close) }, "Save"), opts = h("div"); let quick = null;
    const draw = () => {
      const v = S.as === "video", big = v ? plan(E.P, { q: S.q, fps: E.P.fps, look: S.look, under: S.under }) : null, bytes = v ? big.size : (T * (S.as === "wav" ? 1536e3 : S.as === "mp3" ? RATE.find((r) => r[0] === S.rate)[2] : 192e3)) / 8, exact = same?.ok && S.copy && (v ? !S.under && S.q >= short - 2 : same.ext === S.as);
      size.textContent = exact ? `${C.kept(d) < 60 ? `${T.toFixed(1)} seconds` : `${Math.floor(T / 60)} min ${Math.round(T % 60)} s`}, about ${sizeWords((one.size * C.kept(d)) / one.dur)}. Ready in seconds.` : `${T < 60 ? `${T.toFixed(1)} seconds` : `${Math.floor(T / 60)} min ${Math.round(T % 60)} s`}, about ${sizeWords(bytes)}${big?.wait ? `, ${waitWords(big.wait)} to make` : ""}.${big?.low ? " The picture will be rough at this size. Choose a larger limit, or cut it shorter." : ""}`;
      const Q = [["own", "As it is"], ...[1080, 720, 480, 360].filter((q) => q < short - 40).map((q) => [q, String(q)])];
      quick = same?.ok && (v ? S.q >= short - 2 && !S.under : same.ext === S.as) ? toggle("Exact copy, nothing lost", S.copy, (on) => { S.copy = on; draw(); }, same.early > 0.15 ? `It is ready in seconds. A video can only begin at certain pictures, so ${same.parts.length > 1 ? "a part" : "it"} may start up to ${same.early.toFixed(1)} seconds before your cut. Turn this off to begin exactly at your cut.` : v ? "It is ready in seconds and looks exactly like the original." : "It is ready in seconds and sounds exactly like the original.") : null;
      opts.replaceChildren(...[v ? field("Size of the picture", chips(Q, S.q >= short - 2 ? "own" : S.q, (k) => { S.q = k === "own" ? Math.max(240, Math.round(Math.min(2160, short) / 2) * 2) : k; draw(); })) : null, v ? field("Not larger than", chips(LIMITS, S.under, (k) => { S.under = k; draw(); })) : null, v && S.under === 16 ? note("16 MB is what WhatsApp takes for a video sent the ordinary way.") : null, v && !exact && !S.under ? field("Quality", chips([["small", "Smaller"], ["good", "Good"], ["best", "Best"]], S.look, (k) => { S.look = k; draw(); })) : null, S.as === "mp3" && !exact ? field("Quality", chips(RATE.map(([k, w]) => [k, w]), S.rate, (k) => { S.rate = k; draw(); })) : null, quick].filter(Boolean));
    };
    const kinds = h("div", { class: "pe-kinds", role: "radiogroup", "aria-label": "Save as" }, ...[...(video ? [["video", "Video", "With the picture", "video"]] : []), ...Object.entries(SOUNDS).map(([k, [w, t]]) => [k, video ? `Sound, ${w}` : w, t, "music"])].map(([k, w, t, i]) => h("button", { type: "button", role: "radio", "data-k": k, "aria-checked": String(k === S.as), onclick: (e) => { S.as = k; for (const b of kinds.children) b.setAttribute("aria-checked", String(b === e.currentTarget)); check(); draw(); } }, ic(i), h("b", null, w), h("small", null, t))));
    const check = async () => { same = null; if (!C.untouched(d) || !one) return; const k = S.as === "video" ? "video" : "sound", r = await canCopy(E.file, d.keep, k); if ((S.as === "video" ? "video" : "sound") === k) { same = r; draw(); } };
    async function run(closeSheet) {
      const v = S.as === "video", exact = same?.ok && S.copy && (v ? !S.under && S.q >= short - 2 : same.ext === S.as); ctl = new AbortController(); E.busy = true; const fill = h("i"), word = h("p", null, "Getting ready"), left = h("small"), stop = h("button", { type: "button", class: "sc-btn", onclick: () => ctl.abort() }, "Stop"); body.replaceChildren(h("div", { class: "pe-making", role: "status" }, h("div", { class: "pe-ring" }, fill, h("b", null, "0%")), word, left, stop)); const ring = body.querySelector(".pe-ring"), num = ring.querySelector("b");
      const step = (x) => { const o = typeof x === "number" ? { done: x } : x; ring.style.setProperty("--p", `${Math.round(o.done * 100)}`); num.textContent = `${Math.round(o.done * 100)}%`; if (o.words) word.textContent = o.words; left.textContent = o.left ? `${waitWords(o.left)} left. Keep this screen open.` : ""; };
      try {
        const p = E.P; p.name = d.name; let r;
        if (exact) { word.textContent = "Copying it exactly"; r = await copyParts(E.file, d.keep, { kind: v ? "video" : "sound", name: d.name, onstep: step, signal: ctl.signal }); }
        else if (v) r = await exportVideo({ p, shelf: E.shelf, opt: { q: S.q, fps: p.fps, look: S.look, under: S.under }, onstep: step, signal: ctl.signal });
        else r = await exportSound({ p: { ...p, main: d.kind === "sound" ? [] : p.main }, shelf: E.shelf, kind: S.as, rate: S.as === "mp3" ? RATE.find((x) => x[0] === S.rate)[2] : 192e3, onstep: step, signal: ctl.signal });
        E.saved = JSON.stringify(d); done(r, v, closeSheet);
      } catch (e) { E.busy = false; if (e?.stopped || ctl.signal.aborted) return start(); console.warn("[player]", e); start(h("p", { class: "pe-bad", role: "alert" }, e.message || "It could not be saved.")); }
    }
    function done(r, v, closeSheet) {
      E.busy = false; const n = fileName(d.name, r.ext), url = URL.createObjectURL(r.blob), el = h(v ? "video" : "audio", { controls: true, playsinline: true, src: url }), row = (i, w, f, cls = "") => h("button", { type: "button", class: `sc-btn ${cls}`, onclick: f }, ic(i), h("span", null, w)), said = h("p", { class: "pe-size", role: "status" }, `${n}, ${sizeWords(r.blob.size)}`);
      const save = () => { saveBlob(r.blob, n); said.textContent = `Saved to your downloads as ${n}.`; }, bin = () => { el.pause(); URL.revokeObjectURL(url); dropTemp(r.temp); }; E.onfree = bin;
      body.replaceChildren(h("div", { class: "pe-done" }, h("p", { class: "pe-tick" }, ic("check"), "Ready"), el, said, row("download", "Save to this phone", save, "pri wide big"), h("div", { class: "pe-few" }, navigator.canShare ? row("share", "Share", async () => { if (!(await shareBlob(r.blob, n))) save(); }) : null, E.o.onkeep ? row("play", "Open in the Player", () => { const f = new File([r.blob], n, { type: r.blob.type }); el.pause(); closeSheet(); E.close(true); E.o.onkeep(f); }) : null, row("pen", "Edit more", () => { bin(); closeSheet(); }))));
    }
    function start(extra = null) { body.replaceChildren(...[extra, kinds, opts, size, go].filter(Boolean)); draw(); }
    start(); check(); return body;
  }, { cls: "pe-sheet" }).finally(() => { ctl?.abort(); E.busy = false; });
}
