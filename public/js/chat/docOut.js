// v2.55 Documents Simrah makes in chat. Every one can go out in the Simrah template (v2.73: her portrait in a gold
// ring, the word "Simrah", the title in a serif, "Prepared for …", teal headings and a "Simrah · Page n" foot) or with no template at all, and be downloaded, shared or sent to the person's own email.
import { h, icon, sheet, toast } from "../ui.js";
import { mailBlob } from "../mailOffer.js";
import { state } from "../main.js";

const KEY = "simrah.chat.template";
export const template = () => { try { return localStorage.getItem(KEY) === "plain" ? "plain" : "simrah"; } catch { return "simrah"; } };
const setTemplate = (v) => { try { localStorage.setItem(KEY, v); } catch { /* private */ } };
const safe = (s) => String(s || "Simrah").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Simrah";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** An answer (Markdown) as a Word file. */
export async function answerDocx(md, title, tpl = template()) {
  const { buildDocx } = await import("../research/docx.js"), B = await import("../docs/brand.js"), brand = tpl === "simrah";
  const [portrait, badge] = brand ? await Promise.all([B.portraitBytes(), B.badgeBytes()]) : [null, null];
  return { blob: new Blob([await buildDocx({ title, forWhom: state.user?.name || "", sections: [{ title: null, md }], brand, portrait, badge }).arrayBuffer()], { type: DOCX }), name: `${safe(title)}.docx` };
}
/** An answer (Markdown) as a PDF made of typeset pages. */
export async function answerPdf(md, title, tpl = template()) {
  const { typeset, toBlob } = await import("../docs/imaging.js"), { makePdf } = await import("../docs/pdfkit.js");
  const brand = tpl === "simrah", B = brand ? await import("../docs/brand.js") : null;
  const [portrait, badge] = brand ? await Promise.all([B.portraitImage(), B.badgeImage()]) : [null, null];
  const out = []; for (const p of typeset(md, { title, brand, portrait, badge, forWhom: state.user?.name || "" })) out.push({ jpeg: new Uint8Array(await (await toBlob(p.canvas, "image/jpeg", 0.88)).arrayBuffer()), size: "a4", words: p.words });
  return { blob: new Blob([makePdf({ pages: out, title })], { type: "application/pdf" }), name: `${safe(title)}.pdf` };
}
/** The formats a Writer, Sheets or Slides file can leave in. */
export async function officeFormats(o) {
  const O = await import("../docs/office.js"), IO = await import("../docs/officeio.js"), { flatDeck } = await import("../docs/slidesbrain.js");
  const load = async () => { const f = await O.loadOffice(o.id); if (!f) throw new Error("That file is no longer on this phone."); return f; };
  if (o.kind === "slides") return [{ id: "pptx", label: "PowerPoint", sub: "Opens in PowerPoint, WPS and Google Slides", make: async (tpl) => { const f = await load(); const T = O.THEMES; const theme = tpl === "plain" ? T.minimal : (T[f.data.theme] || T.simrah); const B = await import("../docs/brand.js"); const [portrait, badge] = tpl === "plain" ? [null, null] : await Promise.all([B.portraitBytes(), B.badgeBytes()]); return { blob: IO.deckToPptx(flatDeck(f.data), theme, { portrait, badge }), name: `${safe(f.title)}.pptx` }; } },
    { id: "pdf", label: "PDF", sub: "One slide per page", plain: true, make: async () => { const f = await load(); return { blob: await O.deckPdf(f), name: `${safe(f.title)}.pdf` }; } }];
  if (o.kind === "sheet") return [{ id: "xlsx", label: "Excel", sub: "Opens in Excel, WPS and Google Sheets", plain: true, make: async () => { const f = await load(); return O.officeBlob(f); } }];
  const md = async () => { const f = await load(); const div = document.createElement("div"); O.adopt(div, f.data.html || ""); return { f, div, md: IO.htmlToMd(div) }; };
  return [
    { id: "docx", label: "Word", sub: "Editable, opens in Word, WPS and Google Docs", make: async (tpl) => { const { f, div } = await md(); return { blob: await IO.htmlToDocx(div, { title: f.title, brand: tpl === "simrah", forWhom: state.user?.name || "" }), name: `${safe(f.title)}.docx` }; } },
    { id: "pdf", label: "PDF", sub: "Text and tables on A4 pages", make: async (tpl) => { const { f, md: text } = await md(); return answerPdf(text, f.title, tpl); } },
  ];
}

/** The "Download or send" sheet. formats: [{ id, label, sub, make(tpl) → { blob, name }, plain? }]. */
export function docOut({ title = "Your document", formats }) {
  let tpl = template();
  sheet(title, (close) => {
    const wrap = h("div", { class: "stack co-out" });
    const seg = h("div", { class: "co-tpl", role: "radiogroup", "aria-label": "Template" });
    const paint = () => seg.querySelectorAll("button").forEach((b) => { b.classList.toggle("on", b.dataset.v === tpl); b.setAttribute("aria-checked", String(b.dataset.v === tpl)); });
    [["simrah", "Simrah template"], ["plain", "No template"]].forEach(([v, l]) => seg.append(h("button", { type: "button", role: "radio", "data-v": v, onclick: () => { tpl = v; setTemplate(v); paint(); } }, l)));
    paint();
    const run = async (fmt, how, btn) => {
      btn.disabled = true;
      try {
        const { blob, name } = await fmt.make(tpl);
        if (how === "mail") { await mailBlob(blob, name, title); }
        else if (how === "share") {
          const file = new File([blob], name, { type: blob.type });
          if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); } catch (e) { if (e?.name !== "AbortError") toast("Couldn't share that."); } } else { how = "save"; }
        }
        if (how === "save") { const a = h("a", { href: URL.createObjectURL(blob), download: name, "data-nomail": "1" }); a.dataset.nomail = "1"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); toast(`Saved ${name}.`); }
      } catch (e) { toast(e?.message || "That couldn't be made.", "error"); }
      btn.disabled = false;
    };
    const card = (fmt) => { const b = (ic, label, how) => { const el = h("button", { type: "button", class: "btn small " + (how === "save" ? "" : "ghost"), onclick: () => run(fmt, how, el) }, icon(ic), label); return el; };
      return h("div", { class: "co-fmt" }, h("div", { class: "co-fmt-t" }, h("b", null, fmt.label), h("small", { class: "muted" }, fmt.sub)), h("div", { class: "co-fmt-b" }, b("download", "Download", "save"), b("share", "Share", "share"), b("mail", "Email", "mail"))); };
    const hasTemplate = formats.some((f) => !f.plain);
    wrap.append(hasTemplate ? h("div", { class: "co-tplbox" }, h("small", { class: "muted" }, "Look"), seg, h("small", { class: "muted" }, "The Simrah template adds her portrait and name on an elegant cover with the Haidar IT Solutions badge and logo, teal headings and a “Simrah · Page” foot. Choose No template for a plain document.")) : null, ...formats.map(card));
    return wrap;
  });
}

/** "Convert ppt to PDF": the latest Word/Slides/Sheets card in the chat as the file asked for. Returns { blob, name, said } or null. */
export async function convertOffice(o, to, tpl = template()) {
  const O = await import("../docs/office.js"), IO = await import("../docs/officeio.js"), { flatDeck } = await import("../docs/slidesbrain.js");
  const f = await O.loadOffice(o.id); if (!f) throw new Error("That file is no longer on this phone.");
  const asMd = () => { if (f.kind === "write") { const d = document.createElement("div"); O.adopt(d, f.data.html || ""); return IO.htmlToMd(d); } if (f.kind === "slides") return flatDeck(f.data).slides.map((s, i) => `## ${s.title || `Slide ${i + 1}`}\n\n${String(s.body || "").split("\n").filter(Boolean).map((l) => (/^\s*([-*•]|\d+[.)])\s/.test(l) ? l : `- ${l}`)).join("\n")}${s.notes ? `\n\n*Notes: ${s.notes}*` : ""}`).join("\n\n"); return ""; };
  if (to === "pdf") {
    if (f.kind === "slides") return { blob: await O.deckPdf(f), name: `${safe(f.title)}.pdf`, said: `Your presentation **${f.title}** as a PDF, one slide per page.` };
    if (f.kind === "write") return { ...(await answerPdf(asMd(), f.title, tpl)), said: `**${f.title}** as a PDF${tpl === "simrah" ? " in the Simrah template" : ""}.` };
    return null;
  }
  if (to === "docx") {
    if (f.kind === "write") { const d = document.createElement("div"); O.adopt(d, f.data.html || ""); return { blob: await IO.htmlToDocx(d, { title: f.title, brand: tpl === "simrah", forWhom: state.user?.name || "" }), name: `${safe(f.title)}.docx`, said: `**${f.title}** as a Word document.` }; }
    if (f.kind === "slides") return { ...(await answerDocx(asMd(), f.title, tpl)), said: `The slides of **${f.title}** as a Word document.` };
    return null;
  }
  if (to === "pptx" && f.kind === "slides") { const f2 = await officeFormats(o); return { ...(await f2.find((x) => x.id === "pptx").make(tpl)), said: `**${f.title}** as a PowerPoint file.` }; }
  return null;
}
/** What a message like "convert ppt to PDF" means: { from, to } or null. */
export function convertAsk(text) {
  const t = String(text || "").toLowerCase();
  if (!/\b(convert|turn|change|export|save|make|download|give|send|put)\b/.test(t)) return null;
  const to = /\b(?:to|as|into|in|a|an)\s+(?:a |an |the )?(pdf|word|docx|ms word|powerpoint|pptx|ppt)\b/.exec(t);
  if (!to) return null;
  const dest = /pdf/.test(to[1]) ? "pdf" : /word|docx/.test(to[1]) ? "docx" : "pptx";
  const src = /\b(ppt|pptx|powerpoint|presentation|slides?|deck)\b/.test(t.slice(0, to.index)) ? "slides" : /\b(word|docx|document|doc|letter|report)\b/.test(t.slice(0, to.index)) ? "write" : /\b(excel|spreadsheet|sheet)\b/.test(t.slice(0, to.index)) ? "sheet" : "";
  if (!src && !/\b(it|this|that|above|file)\b/.test(t)) return null;
  return { from: src, to: dest };
}
