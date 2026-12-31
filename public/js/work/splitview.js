// v4.0 Work's split workspace: the answer and the files made beside the conversation, in the chat's own Split pane.
// Read it, edit it in place (the answer writes straight back to the message), and pin numbered notes on what you see —
// tap where the change belongs, type what you mean. Nothing here owns data: the caller passes the pieces and gets told
// when the document or the pins change, and keeps them with the conversation like everything else.
export const TEXT_FILE = /\.(?:txt|md|markdown|html?|css|js|mjs|cjs|json|csv|tsv|ya?ml|xml|svg|log|ini|cfg|conf)$/i;
export const isTextFile = (name) => TEXT_FILE.test(String(name || ""));

/** Where a tap landed, as a percent of the box it landed in (clamped inside it). Pure, so it is tested. */
export function pinAt(clientX, clientY, rect) {
  const w = rect.width || rect.right - rect.left, hh = rect.height || rect.bottom - rect.top;
  if (!(w > 0) || !(hh > 0)) return { x: 50, y: 50 };
  return { x: Math.round(Math.min(98, Math.max(1, ((clientX - rect.left) / w) * 100)) * 10) / 10, y: Math.round(Math.min(98, Math.max(1, ((clientY - rect.top) / hh) * 100)) * 10) / 10 };
}

/**
 * The pane's contents. ctx: { h, icon, toast, rich }. spec: { title, md, files:[{name,blob}], pins, onDoc(md), onPins(list) }.
 * → one DOM node the caller puts in the Split pane's body.
 */
export function buildSplit({ h, icon, toast, rich }, { title = "", md = "", files = [], pins = [], onDoc = () => {}, onPins = () => {} } = {}) {
  const st = { tab: md ? "answer" : files.length ? files[0].name : "", edit: false, pinMode: false, pins: (pins || []).map((p, i) => ({ id: p.id || `p${Date.now()}-${i}`, x: p.x || 50, y: p.y || 50, note: p.note || "" })) };
  let buf = ""; // the edited text of the current tab while editing
  const surface = h("div", { class: "spv-surface" });
  const layer = h("div", { class: "spv-layer", hidden: true });
  const wrap = h("div", { class: "spv-wrap" }, surface, layer);
  const pinBar = h("div", { class: "spv-pins", hidden: true });

  const emitPins = () => onPins(st.pins.map((p) => ({ id: p.id, x: p.x, y: p.y, note: p.note })));
  const drawPins = () => {
    layer.replaceChildren(...st.pins.map((p, i) => {
      const dot = h("button", { type: "button", class: "spv-pin", style: { left: `${p.x}%`, top: `${p.y}%` }, "aria-label": `Note ${i + 1}${p.note ? `: ${p.note}` : ""}`, onclick: (e) => { e.stopPropagation(); editPin(i, dot); } }, String(i + 1));
      return dot;
    }));
    pinBar.hidden = !st.pins.length;
    pinBar.replaceChildren(h("small", { class: "muted" }, `${st.pins.length} note${st.pins.length === 1 ? "" : "s"} pinned · tap one to read or remove it`));
  };
  const editPin = (i, anchor) => {
    const p = st.pins[i]; const ta = h("textarea", { class: "input spv-note", rows: 2, "aria-label": `Note ${i + 1}` }, p.note);
    const save = h("button", { class: "btn small", type: "button", onclick: () => { p.note = ta.value.trim(); emitPins(); drawPins(); card.remove(); } }, icon("check"), "Save");
    const drop = h("button", { class: "btn small ghost", type: "button", onclick: () => { st.pins.splice(i, 1); emitPins(); drawPins(); card.remove(); } }, icon("trash"), "Remove");
    const card = h("div", { class: "spv-card" }, ta, h("div", { class: "row wrap", style: { gap: "8px" } }, save, drop));
    (anchor.closest(".spv-wrap") || wrap).append(card); ta.focus();
  };
  layer.addEventListener("click", (e) => {
    if (e.target !== layer || !st.pinMode) return;
    const r = layer.getBoundingClientRect();
    st.pins.push({ id: `p${Date.now()}`, ...pinAt(e.clientX, e.clientY, { left: r.left, top: r.top, width: r.width, height: r.height }), note: "" });
    emitPins(); drawPins(); editPin(st.pins.length - 1, layer.lastChild);
  });

  const setTab = (name) => { st.tab = name; st.edit = false; render(); };
  let saveTimer = 0;
  const docChanged = (text) => { clearTimeout(saveTimer); saveTimer = setTimeout(() => onDoc(text), 400); }; // edits land in the conversation shortly after the fingers stop, not on every keystroke
  const toolbar = () => h("div", { class: "spv-bar" },
    h("button", { class: "btn small" + (st.pinMode ? "" : " ghost"), type: "button", "aria-pressed": String(st.pinMode), onclick: () => { st.pinMode = !st.pinMode; render(); } }, st.pinMode ? "Pinning — tap the page" : "Pin a note"),
    st.tab && (st.tab === "answer" || isTextFile(st.tab)) ? h("button", { class: "btn small" + (st.edit ? "" : " ghost"), type: "button", onclick: () => { if (!st.edit && st.tab !== "answer") buf = lastText || ""; st.edit = !st.edit; render(); } }, icon("pencil"), st.edit ? "Done editing" : "Edit") : null);

  let lastText = "";
  const previewNodes = () => {
    if (st.tab === "answer") return [rich(md)];
    const f = files.find((x) => x.name === st.tab);
    if (!f) return [h("small", { class: "muted" }, "That file is not on this phone any more.")];
    if (/\.html?$/i.test(f.name)) return [h("iframe", { class: "spv-frame", title: f.name, sandbox: "allow-scripts", srcdoc: lastText })];
    return [h("pre", { class: "spv-pre" }, lastText)];
  };
  const render = async () => {
    tabsEl.replaceChildren(...tabButtons());
    layer.hidden = !st.pinMode || st.edit; // the pins inside are buttons, so the layer is only ever truly hidden, never aria-hidden with live children
    if (st.edit) {
      const ta = h("textarea", { class: "spv-edit input", spellcheck: "false", "aria-label": `Edit ${st.tab}`, oninput: (e) => { buf = e.target.value; if (st.tab === "answer") docChanged(buf); } }, st.tab === "answer" ? md : buf);
      const dl = st.tab !== "answer" ? h("a", { class: "btn small soft", download: st.tab, href: URL.createObjectURL(new Blob([buf], { type: "text/plain" })) }, icon("download"), "Download edited copy") : null;
      surface.replaceChildren(h("div", { class: "stack" }, ta, dl ? h("div", { class: "row wrap", style: { gap: "8px" } }, dl) : null));
      return;
    }
    if (st.tab !== "answer" && loadedFor !== st.tab) await loadFile();
    surface.replaceChildren(...(st.tab ? previewNodes() : [h("div", { class: "spv-empty" }, icon("panel"), h("div", null, title || "Nothing to show yet"))]));
    drawPins();
  };
  let loadedFor = "";
  const loadFile = async () => {
    loadedFor = st.tab; lastText = "";
    const f = files.find((x) => x.name === st.tab);
    if (f?.blob) { try { lastText = await f.blob.text(); } catch { /* unreadable: shown as empty */ } }
  };
  const tabButtons = () => (md ? [h("button", { type: "button", class: "spv-tab" + (st.tab === "answer" ? " on" : ""), onclick: () => setTab("answer") }, title || "Answer")] : [])
    .concat(files.filter((f) => isTextFile(f.name)).map((f) => h("button", { type: "button", class: "spv-tab" + (st.tab === f.name ? " on" : ""), onclick: () => setTab(f.name) }, f.name.split("/").pop())));
  const tabsEl = h("div", { class: "spv-tabs", role: "tablist" });

  const root = h("div", { class: "spv" }, tabsEl, toolbar(), wrap, pinBar);
  render();
  return root;
}