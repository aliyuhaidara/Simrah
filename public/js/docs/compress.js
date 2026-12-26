// v3.4 Simrah Docs: make files smaller. Any files at once, by how good they should look or to stay under a size a portal
// asks for. The engine (squeeze.js) is shared with Office Desk on haidar.com.ng; everything happens on this device.
import { h, icon, toast } from "../ui.js";
import "./squeeze.js";
import { pdfjs } from "./reader.js";
import { makePdf } from "./pdfkit.js";
const SQ = globalThis.HSQ, KEY = "simrah.docs.small";
const LEVELS = [["light", "Best quality"], ["balanced", "Balanced"], ["small", "Smallest"], ["limit", "Under a size"]];
const HINT = { light: "Pictures stay sharp enough to print.", balanced: "Good on any screen, and much smaller. Right for most files.", small: "For slow networks and full phones. Pictures lose some detail.", limit: "For a portal or an email with a limit. Simrah keeps the best quality that fits." };
const LIMITS = [["50 KB", 50], ["100 KB", 100], ["200 KB", 200], ["500 KB", 500], ["1 MB", 1024], ["2 MB", 2048], ["5 MB", 5120], ["10 MB", 10240]];
const KIND = { pdf: ["file", "#d0342c"], picture: ["image", "#0b7fb8"], office: ["paper", "#2563eb"], zip: ["layers", "#a16207"], film: ["play", "#7c3aed"], other: ["file", "#475569"] };

/** Pages as pictures, only when nothing else reaches the limit. The words stay in the file, so it can still be searched. */
async function pagesUnder(file, limit, note) {
  const lib = await pdfjs(), doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useSystemFonts: true, isEvalSupported: false }).promise, n = doc.numPages, each = (limit * 0.94) / n - 700, pages = [];
  if (n > 120 || each < 9000) return null;
  for (let i = 1; i <= n; i++) {
    note?.(i); const pg = await doc.getPage(i), base = pg.getViewport({ scale: 1 }), long = Math.max(base.width, base.height); let done = null;
    for (const [side, q] of [[1700, 0.72], [1500, 0.62], [1300, 0.54], [1100, 0.46], [900, 0.4], [760, 0.34]]) {
      const vp = pg.getViewport({ scale: side / long }), c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: x, viewport: vp }).promise;
      const b = await new Promise((r) => c.toBlob(r, "image/jpeg", q)); done = { jpeg: new Uint8Array(await b.arrayBuffer()), size: "fit" }; c.width = c.height = 1; if (b.size <= each) break;
    }
    done.text = (await pg.getTextContent()).items.map((t) => t.str + (t.hasEOL ? "\n" : "")).join(" ").slice(0, 20000); pages.push(done);
  }
  doc.destroy(); return { blob: new Blob([makePdf({ pages, title: file.name.replace(/\.pdf$/i, "") })], { type: "application/pdf" }), note: "Its pages became pictures to reach that size. You can still search it." };
}

export async function compressApp(main, { setTitle, pick, deliver }) {
  setTitle("Compress files");
  let P = { mode: "balanced", kb: 200 }; try { P = { ...P, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { /* first time */ }
  const rows = []; let run = 0, busyNow = false;
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { /* private window */ } };
  const list = h("div", { class: "sq-list", "aria-live": "polite" }), foot = h("div", { class: "sq-foot" }), hint = h("p", { class: "sq-hint" });
  const kb = h("input", { class: "input", type: "number", inputmode: "numeric", min: 10, max: 512000, "aria-label": "Largest size in KB" });
  const chips = h("div", { class: "sq-chips", role: "group", "aria-label": "Common limits" }, LIMITS.map(([l, v]) => h("button", { type: "button", "data-kb": v, onclick: () => { P.kb = v; kb.value = v; again(); } }, l)));
  const under = h("div", { class: "sq-under" }, chips, h("label", null, "Or type it, in KB", kb));
  const seg = h("div", { class: "seg seg-even sq-seg", role: "group", "aria-label": "How small" }, LEVELS.map(([v, l]) => h("button", { type: "button", "data-v": v, onclick: () => { P.mode = v; again(); } }, l)));
  kb.value = P.kb; kb.addEventListener("change", () => { P.kb = Math.min(512000, Math.max(10, Math.round(+kb.value) || 200)); kb.value = P.kb; again(); });

  const paint = () => {
    for (const b of seg.children) { const on = b.dataset.v === P.mode; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }
    for (const b of chips.children) b.setAttribute("aria-pressed", +b.dataset.kb === P.kb);
    under.hidden = P.mode !== "limit"; hint.textContent = HINT[P.mode];
  };
  const again = () => { keep(); paint(); for (const r of rows) if (r.state !== "zip") { r.state = "wait"; r.res = null; r.err = ""; r.draw(); } total(); work(); };

  /* one file */
  const row = (file, from = "") => {
    const k = SQ.kind(file), r = { file, state: k === "zip" ? "zip" : "wait", res: null, err: "", el: h("div", { class: "sq-row" }) };
    r.draw = () => {
      const x = r.res, less = x && x.how !== "same" ? Math.round((1 - x.after / x.before) * 100) : 0;
      const say = r.err ? h("span", { class: "sq-bad" }, r.err) : r.state === "zip" ? h("span", null, `${SQ.size(file.size)}. Already compressed.`) : r.state === "wait" ? h("span", null, `${SQ.size(file.size)}. Waiting.`) : r.state === "work" ? h("span", null, `Making it smaller${r.at ? `, picture ${r.at}` : ""}…`)
        : h("span", { class: "sq-size" }, x.how === "same" ? SQ.size(x.before) : [h("s", null, SQ.size(x.before)), h("strong", null, SQ.size(x.after)), h("em", null, `${less}% smaller`)]);
      r.el.className = `sq-row ${r.err ? "bad" : r.state}`; r.el.style.setProperty("--c", KIND[k][1]); r.el.style.setProperty("--p", x ? Math.max(0.03, x.after / x.before) : 1);
      r.el.replaceChildren(h("span", { class: "sq-ic" }, icon(KIND[k][0])),
        h("div", { class: "sq-main" }, h("b", null, file.name), say, x?.note ? h("small", { class: x.over ? "sq-bad" : "" }, x.note) : from ? h("small", null, `From ${from}`) : null, r.state === "done" && less ? h("i", { class: "sq-bar" }) : null, r.state === "work" ? h("i", { class: "sq-bar go" }) : null),
        h("div", { class: "sq-act" }, r.state === "done" ? h("button", { class: "btn small", type: "button", "aria-label": `Save ${x.name}`, onclick: () => deliver(x.blob, x.name) }, icon("download"), "Save") : r.state === "zip" ? h("button", { class: "btn small ghost", type: "button", onclick: () => openZip(r) }, "Open") : null,
          h("button", { class: "sq-x", type: "button", "aria-label": `Take ${file.name} off the list`, onclick: () => { rows.splice(rows.indexOf(r), 1); r.el.remove(); r.gone = true; total(); } }, icon("close"))));
    };
    r.draw(); return r;
  };
  const add = (files, from) => { for (const f of files) { if (rows.length >= 60) { toast("Sixty files at a time is the most. Save these first."); break; } const r = row(f, from); rows.push(r); list.append(r.el); } total(); work(); };
  const openZip = async (r) => {
    try { const L = await SQ.open(r.file); if (!L.length) { toast("This ZIP is empty."); return; } const out = []; for (const e of L.slice(0, 60)) { const b = await e.blob(); out.push(new File([b], e.name, { type: /\.pdf$/i.test(e.name) ? "application/pdf" : "" })); } rows.splice(rows.indexOf(r), 1); r.el.remove(); add(out, r.file.name); if (L.length > 60) toast(`The first 60 of ${L.length} files were opened.`); }
    catch (e) { r.err = e.message; r.draw(); }
  };
  async function work() {
    const me = ++run; if (busyNow) return; busyNow = true;
    try {
      for (let r; (r = rows.find((x) => x.state === "wait"));) {
        const mine = run; r.state = "work"; r.at = 0; r.draw(); total();
        try {
          const x = await SQ.squeeze(r.file, { mode: P.mode === "limit" ? "balanced" : P.mode, limit: P.mode === "limit" ? P.kb * 1024 : 0, lib: () => import("/vendor/business/pdf-lib.js"), pages: pagesUnder, note: (n) => { r.at = n; if (r.state === "work" && !r.gone) r.draw(); } });
          if (mine !== run && r.state === "wait") continue; r.res = x; r.state = "done";
        } catch (e) { if (r.state === "wait") continue; r.err = e.message || "This file could not be made smaller."; r.state = "bad"; }
        r.draw(); total(); if (!main.isConnected) return;
      }
    } finally { busyNow = false; if (me !== run && rows.some((x) => x.state === "wait")) work(); }
  }
  function total() {
    const done = rows.filter((r) => r.state === "done"), a = done.reduce((s, r) => s + r.res.before, 0), b = done.reduce((s, r) => s + r.res.after, 0), left = rows.some((r) => r.state === "wait" || r.state === "work");
    drop.classList.toggle("some", rows.length > 0); list.hidden = !rows.length; foot.hidden = !done.length;
    if (!done.length) return;
    const all = async (share) => { if (done.length === 1) return deliver(done[0].res.blob, done[0].res.name, share); try { await deliver(await SQ.pack(done.map((r) => ({ name: r.res.name, blob: r.res.blob }))), `Smaller files ${new Date().toISOString().slice(0, 10)}.zip`, share); } catch (e) { toast(e.message); } };
    foot.replaceChildren(h("p", null, left ? "Still working. " : "", b < a ? h("span", null, h("b", null, `${SQ.size(a)} became ${SQ.size(b)}`), `, ${SQ.size(a - b)} saved.`) : "These files are already as small as they can be."),
      h("div", { class: "sq-go" }, h("button", { class: "btn", type: "button", onclick: () => all(false) }, icon("download"), done.length > 1 ? `Save all ${done.length} in one ZIP` : "Save it"), h("button", { class: "btn ghost", type: "button", onclick: () => all(true) }, icon("share"), "Share")));
  }

  const choose = h("button", { class: "btn big", type: "button", onclick: async () => add(await pick("", true)) }, icon("plus"), "Choose files");
  const drop = h("section", { class: "sq-drop" }, h("div", { class: "sq-pic", "aria-hidden": "true" }, h("i"), h("i"), h("i")), h("div", null, h("h1", null, "Make files smaller"), h("p", null, "PDF, photos, Word, PowerPoint, Excel, or any other file. Choose as many as you like.")), choose);
  for (const t of ["dragover", "dragenter"]) drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over")); drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); add([...(e.dataTransfer?.files || [])]); });
  main.replaceChildren(h("div", { class: "sq-page" }, h("a", { class: "sq-back", href: "/docs", "data-link": "" }, icon("back"), "Simrah Docs"), drop, h("section", { class: "sq-how" }, h("h2", null, "How small?"), seg, hint, under), list, foot,
    h("p", { class: "sq-safe" }, icon("lock"), "Your files stay on this device. Nothing is uploaded, so it also works offline. The place a photo was taken is removed from the smaller copy.")));
  paint(); total();
}
