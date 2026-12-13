// v2.79 Paper layout: the institution's logo, header, footer, page numbers and watermark. This file holds the logo
// loader (resized in the browser), the editor sheet with a live two-page preview, and the pieces the preview uses.
import { h, icon, sheet, toast, confirmDialog } from "../ui.js";
import { api } from "../api.js";

import { EMPTY, isPlain, hasCover } from "./layoutModel.js";
export { EMPTY, isPlain, hasCover };

/** Reads a picture, scales it to at most 700 px and returns it as a PNG data URL with its size (JPG if the PNG is too heavy). */
export async function fileToLogo(file) {
  if (!file || !/^image\/(png|jpe?g|webp|gif|svg\+xml)$/.test(file.type)) throw new Error("Choose a PNG or JPG picture of your logo.");
  if (file.size > 8 * 1024 * 1024) throw new Error("That picture is too large. Choose one under 8 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("That picture could not be read.")); i.src = url; });
    const w0 = img.naturalWidth || img.width || 300, h0 = img.naturalHeight || img.height || 300;
    for (const [max, type, q] of [[700, "image/png"], [520, "image/png"], [700, "image/jpeg", 0.88], [420, "image/jpeg", 0.8]]) {
      const k = Math.min(1, max / Math.max(w0, h0)), w = Math.max(1, Math.round(w0 * k)), hh = Math.max(1, Math.round(h0 * k));
      const c = document.createElement("canvas"); c.width = w; c.height = hh; const x = c.getContext("2d");
      if (type === "image/jpeg") { x.fillStyle = "#fff"; x.fillRect(0, 0, w, hh); }
      x.drawImage(img, 0, 0, w, hh);
      const data = c.toDataURL(type, q);
      if (data.length < 300000) return { logo: data, logoW: w, logoH: hh };
    }
    throw new Error("That picture is too detailed. Try a simpler or smaller version of the logo.");
  } finally { URL.revokeObjectURL(url); }
}

const seg = (value, options, set, label) => h("div", { class: "pl-seg", role: "group", "aria-label": label }, options.map(([v, l]) => h("button", { type: "button", class: value === v ? "on" : "", "aria-pressed": String(value === v), onclick: () => set(v) }, l)));

/** A small page used by the editor and by the Paper preview: header, footer, page number, watermark and, on the cover, the logo. */
export function miniPage(l, { cover = false, title = "Your title", author = "" } = {}) {
  const pg = h("div", { class: "pl-page" + (cover ? " cover" : "") });
  const wm = l.watermark === "text" ? h("div", { class: "pl-wm text " + l.watermarkStrength }, l.watermarkText || "DRAFT") : l.watermark === "logo" && l.logo ? h("img", { class: "pl-wm logo " + l.watermarkStrength, src: l.logo, alt: "" }) : null;
  if (cover) {
    const lg = l.logo && l.titleLogo !== "off" ? h("img", { class: `pl-logo ${l.titleLogo} ${l.titleLogoSize}`, src: l.logo, alt: "Logo" }) : null;
    pg.append(...[wm, lg, l.institution ? h("div", { class: "pl-inst" }, l.institution) : null, l.department ? h("div", { class: "pl-dept" }, l.department) : null, h("div", { class: "pl-title" }, title), author ? h("div", { class: "pl-by" }, author) : null].filter(Boolean));
    if (!l.skipTitlePage) pg.append(...bars(l));
    return pg;
  }
  pg.append(...[wm, ...bars(l), h("div", { class: "pl-lines" }, h("i"), h("i"), h("i"), h("i", { class: "s" }), h("i"), h("i"), h("i", { class: "s" }))].filter(Boolean));
  return pg;
}
/** Header and footer strips (with the page number) for a page of the preview. */
export function bars(l, n = 2) {
  const out = [];
  const hd = h("div", { class: "pl-hd" });
  const logo = l.headerLogo && l.logo ? h("img", { class: "pl-hlogo", src: l.logo, alt: "" }) : null;
  const slot = (side) => [logo && l.headerLogoSide === side ? logo.cloneNode() : null, l.headerText && l.headerAlign === side ? h("span", null, l.headerText) : null].filter(Boolean);
  if (logo || l.headerText) { for (const s of ["left", "center", "right"]) hd.append(h("div", { class: "pl-slot " + s }, ...slot(s))); out.push(hd); }
  const ft = h("div", { class: "pl-ft" });
  const fs = (side) => [l.footerText && l.footerAlign === side ? l.footerText : "", l.pageNumbers && l.pageNumberAlign === side ? String(n) : ""].filter(Boolean).join(l.footerText && l.pageNumbers && l.footerAlign === side && l.pageNumberAlign === side ? "  ·  " : "");
  if (l.footerText || l.pageNumbers) { for (const s of ["left", "center", "right"]) ft.append(h("div", { class: "pl-slot " + s }, fs(s))); out.push(ft); }
  return out;
}

/** The editor. `onSave(layout)` is called after it is stored. */
export function layoutSheet({ projectId, layout, inherited = false, title = "", author = "", onSave }) {
  return sheet("Paper layout", (close) => {
    const l = { ...EMPTY, ...layout };
    const prev = h("div", { class: "pl-prev" });
    const draw = () => { prev.replaceChildren(miniPage(l, { cover: true, title: title || "Your title", author }), miniPage(l)); };
    const set = (k) => (v) => { l[k] = v; draw(); body(); };
    const text = (k, ph, max = 140) => { const i = h("input", { class: "input", maxlength: max, placeholder: ph, value: l[k] || "" }); i.addEventListener("input", () => { l[k] = i.value; draw(); }); return i; };
    const tick = (k, label, after) => { const c = h("input", { type: "checkbox", checked: !!l[k] }); c.addEventListener("change", () => { l[k] = c.checked; draw(); if (after) body(); }); return h("label", { class: "rs-check" }, c, h("span", null, label)); };
    const file = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif", hidden: true });
    file.addEventListener("change", async () => { const f = file.files?.[0]; file.value = ""; if (!f) return; try { Object.assign(l, await fileToLogo(f)); draw(); body(); } catch (e) { toast(e.message); } });
    const form = h("div", { class: "stack pl-form" });
    function body() {
      form.replaceChildren(
        h("div", { class: "pl-sec" }, h("b", null, "Logo"),
          l.logo ? h("div", { class: "pl-logorow" }, h("img", { src: l.logo, alt: "Your logo" }), h("div", { class: "stack" }, h("button", { type: "button", class: "btn small soft", onclick: () => file.click() }, icon("upload"), "Change logo"), h("button", { type: "button", class: "btn small ghost", onclick: () => { l.logo = ""; l.logoW = l.logoH = 0; l.headerLogo = false; if (l.watermark === "logo") l.watermark = "none"; draw(); body(); } }, icon("trash"), "Remove")))
            : h("button", { type: "button", class: "btn soft", onclick: () => file.click() }, icon("upload"), "Upload your institution's logo"),
          h("small", { class: "muted" }, "PNG or JPG. A transparent PNG looks best. It is resized for you and placed to fit the page.")),
        h("div", { class: "pl-sec" }, h("b", null, "Title page"),
          h("label", { class: "field" }, h("span", null, "Institution"), text("institution", "e.g. Bayero University, Kano", 160)),
          h("label", { class: "field" }, h("span", null, "Faculty or department (optional)"), text("department", "e.g. Department of Education", 160)),
          l.logo ? h("div", { class: "stack" }, h("span", { class: "small" }, "Logo position"), seg(l.titleLogo, [["left", "Left"], ["center", "Centre"], ["right", "Right"], ["off", "Off"]], set("titleLogo"), "Logo position"),
            l.titleLogo !== "off" ? h("div", { class: "stack" }, h("span", { class: "small" }, "Logo size"), seg(l.titleLogoSize, [["small", "Small"], ["medium", "Medium"], ["large", "Large"]], set("titleLogoSize"), "Logo size")) : null) : null),
        h("div", { class: "pl-sec" }, h("b", null, "Header"),
          h("label", { class: "field" }, h("span", null, "Header text (every page)"), text("headerText", "e.g. Mobile learning and pupils' results")),
          l.headerText ? seg(l.headerAlign, [["left", "Left"], ["center", "Centre"], ["right", "Right"]], set("headerAlign"), "Header text alignment") : null,
          l.logo ? tick("headerLogo", "Small logo in the header", true) : null,
          l.logo && l.headerLogo ? seg(l.headerLogoSide, [["left", "Logo left"], ["center", "Logo centre"], ["right", "Logo right"]], set("headerLogoSide"), "Header logo side") : null),
        h("div", { class: "pl-sec" }, h("b", null, "Footer"),
          h("label", { class: "field" }, h("span", null, "Footer text (every page)"), text("footerText", "e.g. Department of Education, BUK")),
          l.footerText ? seg(l.footerAlign, [["left", "Left"], ["center", "Centre"], ["right", "Right"]], set("footerAlign"), "Footer text alignment") : null,
          tick("pageNumbers", "Page numbers", true),
          l.pageNumbers ? seg(l.pageNumberAlign, [["left", "Left"], ["center", "Centre"], ["right", "Right"]], set("pageNumberAlign"), "Page number alignment") : null),
        h("div", { class: "pl-sec" }, h("b", null, "Watermark"),
          seg(l.watermark, [["none", "None"], ["text", "Text"], ...(l.logo ? [["logo", "Logo"]] : [])], set("watermark"), "Watermark"),
          l.watermark === "text" ? h("label", { class: "field" }, h("span", null, "Watermark text"), text("watermarkText", "DRAFT", 40)) : null,
          l.watermark !== "none" ? seg(l.watermarkStrength, [["light", "Light"], ["medium", "Medium"]], set("watermarkStrength"), "Watermark strength") : null),
        hasCover(l) ? tick("skipTitlePage", "No header or footer on the title page") : null);
    }
    body(); draw();
    const save = h("button", { type: "button", class: "btn big", onclick: async () => {
      save.disabled = true;
      try { const r = await api.put(`/api/research/projects/${projectId}/layout`, l); close(); toast("Paper layout saved."); onSave?.(r.layout); } catch (e) { toast(e.message); save.disabled = false; }
    } }, icon("check"), "Save layout");
    return h("div", { class: "stack" },
      inherited ? h("p", { class: "small muted" }, "Started from the layout you last used. Save it to keep it for this paper.") : null,
      prev, form, file, save,
      h("button", { type: "button", class: "btn ghost small", onclick: async () => { if (!(await confirmDialog("Clear the layout?", "The logo, header, footer and watermark are removed from this paper.", "Clear", true))) return; try { await api.delete(`/api/research/projects/${projectId}/layout`); close(); toast("Layout cleared."); onSave?.({ ...EMPTY }); } catch (e) { toast(e.message); } } }, "Clear layout for this paper"));
  });
}
