// v1.61 Simrah Translate: type, speak or snap text, and Simrah translates it into Nigerian and world languages, reads
// it aloud and keeps a phrasebook (which works offline). A translation anyone made before comes back at once, free.
import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { copyText, exportButton, heading, para } from "../export.js";
import { listen } from "../listen.js";
import { say, stop as stopVoice } from "../voice.js";
import { instant } from "../learn/phrases.js";

// v2.91 the last translations are kept on the phone: asked for again, they come back at once, offline too.
const RECENT = "simrah-tr-recent", recentKey = (text, to, from, style) => [from, to, style, text.trim().replace(/\s+/g, " ").toLowerCase()].join("|");
const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT) || "[]"); } catch { return []; } };
const keepRecent = (k, r) => { if (String(r.original).length > 600) return; try { localStorage.setItem(RECENT, JSON.stringify([[k, r], ...recent().filter(([x]) => x !== k)].slice(0, 120))); } catch { /* full */ } };
const css = () => { if (!document.getElementById("learn-style")) document.head.append(h("link", { id: "learn-style", rel: "stylesheet", href: "/css/learn.css?v=2.91.0" })); };

const PREF = "simrah-translate";
const prefs = () => { try { return JSON.parse(localStorage.getItem(PREF) || "null") || { to: "ha", from: "" }; } catch { return { to: "ha", from: "" }; } };
const savePrefs = (p) => { try { localStorage.setItem(PREF, JSON.stringify(p)); } catch { /* private window */ } };
const BOOK = "simrah-phrasebook";
const offlineBook = () => { try { return JSON.parse(localStorage.getItem(BOOK) || "[]"); } catch { return []; } };
const keepBook = (list) => { try { localStorage.setItem(BOOK, JSON.stringify(list.slice(0, 200))); } catch { /* full */ } };

async function shrink(file, max = 1280, q = 0.8) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", q);
}

export async function translate({ main, setTitle, query }) {
  setTitle("Simrah Translate", "/");
  main.className = "main tr-main"; css();
  let d;
  try { d = await api.get("/api/translate"); } catch (e) {
    // Offline: the phrasebook still opens.
    const book = offlineBook();
    main.replaceChildren(h("p", { class: "notice" }, icon("wifioff"), " You're offline. New translations need a connection, but your phrasebook and the Hausa, Yoruba, Igbo and Pidgin lessons are here."), learnCard(), ...book.map((x) => entry(x, null)));
    return;
  }
  const p = prefs();
  const langs = d.languages;
  const name = (c) => langs.find((l) => l.code === c)?.name || "Detect";
  let mode = query.get("mode") || "type", last = null, history = d.history;
  const sel = (value, withAuto) => h("select", { class: "input tr-sel" }, withAuto ? h("option", { value: "" }, "Detect") : null, ...langs.map((l) => h("option", { value: l.code, selected: l.code === value }, l.own !== l.name ? `${l.name} · ${l.own}` : l.name)));
  const fromSel = sel(p.from, true), toSel = sel(p.to, false);
  if (!p.from) fromSel.value = "";
  const keep = () => { p.from = fromSel.value; p.to = toSel.value; savePrefs(p); };
  fromSel.addEventListener("change", keep); toSel.addEventListener("change", keep);
  const swap = h("button", { class: "icon-btn tr-swap", type: "button", "aria-label": "Swap languages", onclick: () => { if (!fromSel.value) return toast("Choose the first language to swap."); const a = fromSel.value; fromSel.value = toSel.value; toSel.value = a; keep(); if (last) { box.value = last.translation; quick(); } } }, "⇄");
  const box = h("textarea", { class: "input tr-box", rows: 4, maxlength: 2000, placeholder: "Type or paste text…", "aria-label": "Text to translate" });
  const leftLine = h("p", { class: "small muted", style: { margin: 0 } });
  const drawLeft = (n) => { leftLine.textContent = n == null ? "" : n ? `${n} new translation${n === 1 ? "" : "s"} left today. Phrases translated before are free.` : "That's today's translations. More open up as the day goes on."; };
  drawLeft(d.left);
  const out = h("div", { "aria-live": "polite" });
  const go = h("button", { class: "btn big block", type: "button" }, icon("globe"), "Translate");
  const busy = (on, text = "Translate") => { go.disabled = on; go.lastChild.textContent = on ? "Translating…" : text; };
  const show = (r) => { last = r; drawLeft(r.left); out.replaceChildren(entry(r, { onSave: (x) => { history = [x, ...history.filter((y) => y.id !== x.id)]; drawHistory(); } })); history = [r, ...history.filter((x) => x.id !== r.id)].slice(0, 100); drawHistory(); };
  // v2.91 who it is for: our languages change with respect, which general translators ignore
  let style = p.style || "", turn = 0;
  const styles = h("div", { class: "tr-style", role: "group", "aria-label": "Who is it for?" });
  const drawStyles = () => styles.replaceChildren(...[["", "Anyone"], ["polite", "An elder"], ["friendly", "A friend"], ["formal", "A letter or office"]].map(([id, t]) => h("button", { type: "button", class: id === style ? "on" : "", "aria-pressed": String(id === style), onclick: () => { style = p.style = id; savePrefs(p); drawStyles(); if (last && box.value.trim() && mode !== "photo") run(); } }, t)));
  drawStyles();
  // Phrases Simrah already knows appear while you type, with no connection and nothing counted.
  const quick = () => { const r = !style && instant(box.value, toSel.value, fromSel.value); if (r) { turn++; busy(false); out.replaceChildren(entry({ to: toSel.value, toName: name(toSel.value), detected: name(r.from), original: box.value.trim(), translation: r.t, notes: r.n, instant: true })); } return !!r; };
  box.addEventListener("input", quick); for (const x of [fromSel, toSel]) x.addEventListener("change", quick);
  const run = async (kind = "text") => {
    const text = box.value.trim();
    if (!text) return toast("Type, say or snap something first.");
    if (fromSel.value && fromSel.value === toSel.value) return toast("Choose two different languages.");
    if (quick()) return; const k = recentKey(text, toSel.value, fromSel.value, style), had = recent().find(([x]) => x === k)?.[1], mine = ++turn;
    if (had) { last = had; out.replaceChildren(entry({ ...had, cached: true })); return; }
    busy(true); const ask = () => api.post("/api/translate", { text, to: toSel.value, from: fromSel.value, kind, style }, { noOffline: true });
    try { const r = await ask().catch((e) => { if (e.status && e.status < 500) throw e; return new Promise((ok) => setTimeout(ok, 900)).then(ask); }); keepRecent(k, r); if (mine === turn) show(r); } catch (e) { if (mine === turn) toast(e.message); }
    if (mine === turn) busy(false);
  };
  go.addEventListener("click", () => run(mode === "voice" ? "voice" : "text"));

  // Speak: the phone writes the words down (Hausa is written down on the server, as in Talk to Simrah).
  let session = null;
  const hearAs = (code) => (code === "en" ? "" : ["ha", "yo", "ig", "pcm", "ff", "kr", "tiv", "efi", "igl"].includes(code) ? code : langs.find((l) => l.code === code)?.speech || "");
  const mic = h("button", { class: "tr-mic", type: "button", "aria-label": "Speak" }, icon("mic"));
  const micLine = h("p", { class: "small muted center", style: { margin: 0 } }, "Tap and speak. Tap again when you finish.");
  mic.addEventListener("click", async () => {
    if (session) { session.stop(); return; }
    const from = fromSel.value || "en";
    box.value = "";
    session = await listen({ lang: hearAs(from), alive: () => mic.isConnected,
      onText: (fin, interim) => { box.value = [fin, interim].filter(Boolean).join(" "); },
      onStop: () => { session = null; mic.classList.remove("on"); micLine.textContent = "Tap and speak. Tap again when you finish."; if (box.value.trim()) run("voice"); } });
    if (session) { mic.classList.add("on"); micLine.textContent = `Listening in ${name(from)}…`; }
  });

  // Snap: a photo of a notice, a page or a label, read and translated in one go.
  const cam = h("input", { type: "file", accept: "image/*", capture: "environment", hidden: true });
  const pick = h("input", { type: "file", accept: "image/*", hidden: true });
  const snapPreview = h("div");
  const snap = async (file) => {
    if (!file) return;
    let image;
    try { image = await shrink(file); } catch { return toast("That photo couldn't be opened. Try a JPG or PNG."); }
    snapPreview.replaceChildren(h("img", { src: image, alt: "", class: "tr-photo" }));
    out.replaceChildren(h("div", { class: "card tr-wait" }, h("b", null, `${state.config.assistantName} is reading the text…`)));
    try { show(await api.post("/api/translate/photo", { image, to: toSel.value })); } catch (e) { out.replaceChildren(); toast(e.message); }
  };
  cam.addEventListener("change", () => { snap(cam.files[0]); cam.value = ""; });
  pick.addEventListener("change", () => { snap(pick.files[0]); pick.value = ""; });

  // v2.91 Two people, one phone: each taps their own side and speaks; Simrah says it in the other's language.
  const two = () => {
    let live = null, working = false; const log = h("div", { class: "log", "aria-live": "polite" }), hintP = h("p", { class: "small muted" }, "Put the phone between you. Each person taps their side and speaks.");
    const codes = () => [fromSel.value || "en", toSel.value];
    const button = (i) => { const b = h("button", { type: "button" }, icon("mic"), h("span", null, name(codes()[i]))); b.addEventListener("click", async () => {
      if (live) return live.stop(); if (working) return; stopVoice(); const [from, to] = i ? codes().reverse() : codes(); if (from === to) return toast("Choose two different languages above."); let got = "";
      live = await listen({ lang: hearAs(from), alive: () => b.isConnected, onText: (f, n) => { got = f; hintP.textContent = f || n || "Listening…"; }, onStop: async () => {
        live = null; b.classList.remove("on"); hintP.textContent = ""; const t = got.trim(); if (!t || !b.isConnected) return; working = true; mics.forEach((m) => { m.disabled = true; }); hintP.textContent = "Translating…";
        try { const q = instant(t, to, from), r = q ? { translation: q.t, original: t } : await api.post("/api/translate", { text: t, to, from, kind: "voice" }, { noOffline: true }); if (r.left !== undefined) drawLeft(r.left);
          log.append(h("div", { class: `b ${i ? "r" : ""}` }, h("small", null, t), h("p", { lang: to }, r.translation), h("button", { class: "btn ghost small", type: "button", onclick: () => say(r.translation, { lang: to }) }, icon("speaker"), "Again"))); log.scrollTop = log.scrollHeight; say(r.translation, { lang: to }); } catch (e) { toast(e.message); }
        working = false; hintP.textContent = ""; mics.forEach((m) => { m.disabled = false; });
      } }); if (live) b.classList.add("on");
    }); return b; };
    const mics = [button(0), button(1)]; for (const x of [fromSel, toSel]) x.addEventListener("change", () => mics.forEach((m, i) => { if (m.isConnected) m.lastChild.textContent = name(codes()[i]); }));
    return h("div", { class: "tr-two" }, log, hintP, h("div", { class: "mics" }, mics));
  };
  const tabs = h("div", { class: "tr-tabs four", role: "tablist" });
  const panel = h("div", { class: "stack" });
  const drawMode = () => {
    tabs.replaceChildren(...[["type", "Type", "pencil"], ["voice", "Speak", "mic"], ["two", "Two people", "chat"], ["photo", "Snap", "camera"]].map(([id, label, ic]) => h("button", { type: "button", role: "tab", class: mode === id ? "on" : "", "aria-selected": String(mode === id), onclick: () => { mode = id; stopVoice(); if (session) session.stop(); drawMode(); } }, icon(ic), label)));
    out.hidden = mode === "two";
    if (mode === "type") panel.replaceChildren(box, styles, go);
    else if (mode === "two") panel.replaceChildren(two());
    else if (mode === "voice") panel.replaceChildren(h("div", { class: "tr-micwrap" }, mic), micLine, box, styles, go);
    else panel.replaceChildren(h("div", { class: "row", style: { gap: "8px" } }, h("button", { class: "btn grow", type: "button", onclick: () => cam.click() }, icon("camera"), "Take a photo"), h("button", { class: "btn soft grow", type: "button", onclick: () => pick.click() }, icon("image"), "Upload")),
      h("p", { class: "small muted", style: { margin: 0 } }, "A notice, a page, a label or a sign. Simrah reads the text and translates it."), snapPreview);
  };
  drawMode();

  const histBox = h("div", { class: "stack" });
  const drawHistory = () => {
    const saved = history.filter((x) => x.saved);
    keepBook(saved);
    histBox.replaceChildren(
      saved.length ? h("h3", null, `My phrasebook (${saved.length})`) : null, ...saved.slice(0, 30).map((x) => entry(x, { compact: true, onSave: (y) => { history = history.map((z) => (z.id === y.id ? y : z)); drawHistory(); } })),
      history.some((x) => !x.saved) ? h("details", { class: "card" }, h("summary", null, "Recent translations"), h("div", { class: "stack", style: { marginTop: "10px" } }, ...history.filter((x) => !x.saved).slice(0, 20).map((x) => entry(x, { compact: true, onSave: (y) => { history = history.map((z) => (z.id === y.id ? y : z)); drawHistory(); } })))) : null);
  };
  drawHistory();

  main.replaceChildren(
    h("section", { class: "tr-hero" }, h("div", { class: "tr-hero-e", "aria-hidden": "true" }, "🌍"), h("div", { class: "grow" }, h("span", { class: "eyebrow" }, "Simrah Translate"), h("h2", null, "Say it in any language"), h("p", null, "Type, speak or snap, or let two people talk. Hausa, Yoruba, Igbo, Pidgin, Fulfulde, Igala, Arabic, French and more."))),
    learnCard(),
    h("div", { class: "tr-langs" }, fromSel, swap, toSel),
    tabs, panel, leftLine, out,
    h("a", { class: "card tr-identify", href: "/identify", "data-link": "" }, h("span", null, "🔬"), h("span", { class: "grow" }, h("b", null, "Identify with Simrah"), h("small", null, "Snap a plant, insect, fish or animal to find out what it is")), icon("next")),
    histBox, cam, pick);
  if (!d.ai) main.prepend(h("p", { class: "notice small" }, icon("shield"), " Translating needs the AI, which isn't switched on yet."));
}

const learnCard = () => h("a", { class: "card tr-identify", href: "/translate/learn", "data-link": "" }, h("span", { "aria-hidden": "true" }, "🎓"), h("span", { class: "grow" }, h("b", null, "Learn a language"), h("small", null, "Short, fun lessons, then gist with Simrah in Hausa, Yoruba, Igbo, Pidgin and more")), icon("next"));

/** One translation: the original, the translation, read aloud, copy, share and keep in the phrasebook. */
function entry(r, { compact = false, onSave } = {}) {
  const code = r.to;
  const star = h("button", { class: "icon-btn", type: "button", "aria-label": r.saved ? "Remove from phrasebook" : "Keep in my phrasebook", "aria-pressed": String(!!r.saved) }, r.saved ? "★" : "☆");
  star.addEventListener("click", async () => {
    if (!onSave) return;
    try { await api.patch(`/api/translate/${r.id}`, { saved: !r.saved }); r.saved = !r.saved; star.textContent = r.saved ? "★" : "☆"; toast(r.saved ? "Kept in your phrasebook (it works offline too)" : "Removed from your phrasebook"); onSave({ ...r }); } catch (e) { toast(e.message); }
  });
  return h("section", { class: "card stack tr-entry" + (compact ? " compact" : "") },
    h("div", { class: "row between" }, h("small", { class: "muted" }, `${r.detected || "Text"} → ${r.toName || code}`), onSave ? star : null),
    compact ? null : h("p", { class: "tr-orig" }, r.original),
    compact ? h("p", { class: "tr-orig small" }, String(r.original || "").slice(0, 140)) : null,
    h("p", { class: "tr-out", lang: code }, r.translation),
    !compact && r.words?.length > 1 ? h("div", { class: "tr-words", "aria-label": "Word by word" }, r.words.map(([w, m]) => h("span", null, h("b", { lang: code }, w), h("small", null, m)))) : null,
    !compact && r.others?.length ? h("div", { class: "tr-more" }, h("small", { class: "muted" }, "You can also say"), r.others.map((o) => h("button", { type: "button", onclick: () => say(o.t, { lang: code }) }, h("b", { lang: code }, o.t), h("small", null, o.when)))) : null,
    r.pronunciation ? h("p", { class: "tr-say" }, h("b", null, "Say it: "), r.pronunciation) : null,
    !compact && r.notes ? h("p", { class: "small muted", style: { margin: 0 } }, r.notes) : null,
    h("div", { class: "row wrap", style: { gap: "6px" } },
      h("button", { class: "btn soft small", type: "button", onclick: () => { stopVoice(); say(r.translation, { lang: code }); } }, icon("speaker"), "Listen"),
      h("button", { class: "btn soft small", type: "button", onclick: () => say(r.translation, { lang: code, rate: 0.7 }) }, "🐢 Slowly"),
      !compact && !r.instant && code !== "en" ? h("button", { class: "btn ghost small", type: "button", onclick: (e) => check(r, e.currentTarget) }, icon("check"), "Check it") : null,
      h("button", { class: "btn ghost small", type: "button", onclick: () => copyText(r.translation) }, icon("copy"), "Copy"),
      h("button", { class: "btn ghost small", type: "button", onclick: () => open(`https://wa.me/?text=${encodeURIComponent(r.translation)}`, "_blank", "noopener") }, icon("whatsapp"), "Share"),
      exportButton(() => ({ title: `Translation · ${r.toName || code}`, kind: "Simrah Translate", blocks: [heading("Original text"), para(r.original), heading(`Translation · ${r.toName || code}`), para(r.translation), ...(r.pronunciation ? [heading("Pronunciation", 3), para(r.pronunciation)] : []), ...(r.notes ? [heading("Notes", 3), para(r.notes)] : [])] }), { label: "Save PDF or Word", cls: "btn ghost small" })),
    r.instant ? h("small", { class: "muted" }, "From Simrah's own phrases: free, and works offline.") : null,
    r.cached && !compact ? h("small", { class: "muted" }, "Translated before: free, and didn't count today.") : null);
}
/** Reads the translation back into English, so you can see it says what you meant before you send it. */
async function check(r, b) {
  b.disabled = true;
  try { const back = await api.post("/api/translate", { text: r.translation, to: "en", from: r.to }, { noOffline: true }); b.replaceWith(h("p", { class: "small", style: { margin: 0, width: "100%" } }, h("b", null, "It says: "), back.translation)); } catch (e) { b.disabled = false; toast(e.message); }
}
