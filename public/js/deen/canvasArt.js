// v1.24.1 drawing kit for the pictures My Deen makes (the hadith picture and Deen Academy certificate):
// the app's own fonts, images, the eight-pointed star and its lattice, text wrapping, and a share-or-save sheet.
import { h, icon, sheet, toast } from "../ui.js";
import { state } from "../main.js";
import { imageSharePrefs, saveImageSharePrefs, SHARE_THEMES } from "../shareStyle.js";

export const SANS = "SimrahInter, Inter, system-ui, sans-serif";
export const SERIF = "Georgia, 'Noto Serif', 'Iowan Old Style', 'Times New Roman', serif";
export const ARABIC = "'Noto Naskh Arabic', 'Geeza Pro', 'Traditional Arabic', 'Amiri', 'Noto Sans Arabic', serif";

let fonts = null;
/** The app's Inter files, so pictures look the same on every phone. Never throws: a missing font falls back. */
export function loadFonts() {
  if (!fonts) {
    fonts = Promise.all([["regular", "normal", "400"], ["bold", "normal", "700"], ["italic", "italic", "400"]].map(async ([f, style, weight]) => {
      try { const face = new FontFace("SimrahInter", `url(/fonts/simrah-inter-${f}.ttf)`, { style, weight }); await face.load(); document.fonts.add(face); } catch {}
    })).then(() => document.fonts?.ready).catch(() => {});
  }
  return fonts;
}

export const loadImage = (src) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

/** The eight-pointed star (two squares turned 45°), as a path. */
export function star8(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI / 8) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.76 : r;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
}

/** A faint lattice of eight-pointed stars over an area. */
export function lattice(ctx, x, y, w, hgt, { size = 90, color = "rgba(233,189,99,.08)", line = 1.5 } = {}) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, hgt);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = line;
  for (let row = 0, yy = y; yy < y + hgt + size; row++, yy += size) {
    for (let xx = x + (row % 2 ? size / 2 : 0); xx < x + w + size; xx += size) {
      star8(ctx, xx, yy, size * 0.34);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(xx, yy, size * 0.12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Splits text into lines that fit a width (Arabic too: the browser shapes it, we only break at spaces). */
export function wrap(ctx, text, maxW) {
  const out = [];
  for (const para of String(text || "").split(/\n+/)) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) { out.push(line); line = word; } else line = test;
    }
    if (line) out.push(line);
  }
  return out;
}

export function roundRect(ctx, x, y, w, hgt, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + hgt, r);
  ctx.arcTo(x + w, y + hgt, x, y + hgt, r);
  ctx.arcTo(x, y + hgt, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Letter-spaced capitals (canvas letterSpacing where the browser has it, spaced by hand where it doesn't). */
export function spaced(ctx, text, x, y, spacing) {
  if ("letterSpacing" in ctx) {
    ctx.letterSpacing = `${spacing}px`;
    // letterSpacing adds space after the last letter too; shift centred text back by half of it.
    const shift = ctx.textAlign === "center" ? spacing / 2 : 0;
    ctx.fillText(text, x + shift, y);
    ctx.letterSpacing = "0px";
    return;
  }
  ctx.fillText(text.split("").join(String.fromCharCode(8202)), x, y);
}

export const hijriYear = (d = new Date()) => {
  try { return new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { year: "numeric" }).format(d).replace(/\s*AH$/, "") + " AH"; } catch { return ""; }
};

const toBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, "image/png"));

export function composeShareCanvas(source, p) {
  const theme = SHARE_THEMES[p.theme] || SHARE_THEMES.simrah;
  const sw = source.width || 1080, sh = source.height || 1350;
  const ratio = p.aspect === "square" ? 1 : p.aspect === "story" ? 9 / 16 : p.aspect === "portrait" ? 4 / 5 : sw / sh;
  const width = p.aspect === "original" ? sw : 1080;
  const sign = p.showName || p.note.trim();
  const height = p.aspect === "original" ? sh + (sign ? 104 : 0) : Math.round(width / ratio);
  const out = document.createElement("canvas"); out.width = width; out.height = height;
  const c = out.getContext("2d");
  c.fillStyle = p.background || theme.bg; c.fillRect(0, 0, width, height);
  const pad = p.aspect === "original" ? Math.max(22, Math.round(width * .035)) : Math.round(width * .065);
  const footerH = sign ? Math.max(76, Math.round(width * .088)) : 0;
  const fitW = width - pad * 2, fitH = height - pad * 2 - footerH;
  const scale = Math.min(fitW / sw, fitH / sh);
  const dw = Math.round(sw * scale), dh = Math.round(sh * scale);
  const x = Math.round((width - dw) / 2), y = Math.round((height - footerH - dh) / 2);
  c.drawImage(source, x, y, dw, dh);
  if (p.frame !== "none") {
    c.save(); c.strokeStyle = theme.accent; c.lineWidth = Math.max(2, width / 650);
    if (p.frame === "soft") c.globalAlpha = .38;
    roundRect(c, pad / 2, pad / 2, width - pad, height - pad - footerH, Math.round(width * .025)); c.stroke();
    if (p.frame === "geometric") {
      c.globalAlpha = .32;
      const s = Math.max(24, width * .018);
      for (const [cx, cy] of [[pad, pad], [width - pad, pad], [pad, height - pad - footerH], [width - pad, height - pad - footerH]]) {
        star8(c, cx, cy, s); c.stroke();
      }
    }
    c.restore();
  }
  if (sign) {
    const top = height - footerH;
    c.fillStyle = theme.accent; c.globalAlpha = .16; c.fillRect(0, top, width, footerH); c.globalAlpha = 1;
    c.strokeStyle = theme.accent; c.globalAlpha = .75; c.lineWidth = Math.max(1, width / 1000); c.beginPath(); c.moveTo(pad, top); c.lineTo(width - pad, top); c.stroke(); c.globalAlpha = 1;
    const family = p.font === "serif" ? SERIF : p.font === "arabic" ? ARABIC : SANS;
    const px = Math.max(18, Math.round(width * (p.size === "large" ? .027 : .021)));
    const labels = [p.note.trim(), p.showName ? (state.user?.name || "A Simrah learner") : ""].filter(Boolean);
    c.fillStyle = theme.ink; c.font = `${p.font === "serif" ? "italic " : ""}600 ${px}px ${family}`;
    c.textAlign = "center";
    const line = labels.join(" · ").slice(0, 160);
    c.fillText(line, width / 2, top + footerH * .63, width - pad * 2);
  }
  return out;
}

export function imageDesignControls(p, refresh) {
  const theme = h("div", { class: "share-theme-swatches", role: "radiogroup", "aria-label": "Image theme" });
  const drawThemes = () => theme.replaceChildren(...Object.entries(SHARE_THEMES).map(([id, t]) => h("button", {
    type: "button", class: `share-theme-swatch${p.theme === id ? " on" : ""}`, role: "radio", "aria-checked": String(p.theme === id), title: t.label, "aria-label": t.label,
    style: { "--share-bg": t.bg, "--share-accent": t.accent }, onclick: () => change("theme", id),
  }, t.label)));
  const change = async (key, value) => { p[key] = value; saveImageSharePrefs(p); drawThemes(); await refresh(); };
  const select = (label, key, options) => {
    const control = h("select", { class: "input", value: p[key], "aria-label": label }, options.map(([v, text]) => h("option", { value: v, selected: p[key] === v }, text)));
    control.addEventListener("change", () => change(key, control.value));
    return h("label", { class: "field" }, h("span", null, label), control);
  };
  const name = h("input", { type: "checkbox", checked: p.showName });
  name.addEventListener("change", () => change("showName", name.checked));
  const background = h("input", { type: "color", value: p.background || (SHARE_THEMES[p.theme] || SHARE_THEMES.simrah).bg, "aria-label": "Custom background colour" });
  background.addEventListener("change", () => change("background", background.value));
  const note = h("input", { class: "input", type: "text", maxlength: 120, value: p.note, placeholder: "Add a short personal caption (optional)" });
  let timer = 0;
  note.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => change("note", note.value), 250); });
  drawThemes();
  return h("details", { class: "share-image-design" }, h("summary", null, icon("palette"), " Make it yours"),
    h("p", { class: "tiny muted" }, "Your choices stay on this device. The original book text and certificate remain unchanged."),
    h("div", { class: "share-image-design-options" },
      h("div", { class: "field wide" }, h("span", null, "Theme"), theme),
      h("label", { class: "field" }, h("span", null, "Custom background"), background),
      select("Shape", "aspect", [["original", "Original shape"], ["portrait", "Portrait · 4:5"], ["square", "Square"], ["story", "Story · 9:16"]]),
      select("Frame", "frame", [["geometric", "Geometric"], ["line", "Fine line"], ["soft", "Soft edge"], ["none", "No frame"]]),
      select("Signature style", "font", [["serif", "Book serif"], ["sans", "Modern"], ["arabic", "Arabic friendly"]]),
      select("Signature size", "size", [["standard", "Standard"], ["large", "Large"]]),
      h("label", { class: "ex-check field wide" }, name, h("span", null, `Add my name${state.user?.name ? ` (${state.user.name})` : ""}`)),
      h("label", { class: "field wide" }, h("span", null, "Personal caption"), note)));
}

/**
 * A sheet with the picture to share or save. v2.21: this is now the share hub (../shareHub.js): Picture and Text
 * views, the phone's share sheet, WhatsApp, Telegram, X, email, SMS, copy and save, each with a fallback.
 */
export async function pictureSheet(title, canvas, { file = "simrah.png", text = "", url = "", redraw = null, extra = null } = {}) {
  const { openShare } = await import("../shareHub.js");
  return openShare({ title, text, url, picture: { canvas, file, redraw }, extra });
}

/** The sheet before v2.21, kept for reference and as a fallback if the hub can't load. */
export async function legacyPictureSheet(title, canvas, { file = "simrah.png", text = "", redraw = null, extra = null } = {}) {
  const p = imageSharePrefs();
  let finalCanvas = composeShareCanvas(canvas, p);
  let blob = null, url = finalCanvas.toDataURL("image/png"), generation = 0;
  const img = h("img", { class: "dn-pic-preview", src: url, alt: title });
  const status = h("p", { class: "tiny muted dn-pic-status", "aria-live": "polite" }, "Picture preview is ready.");
  const refresh = async () => {
    const current = ++generation;
    if (redraw) await redraw();
    finalCanvas = composeShareCanvas(canvas, p);
    // Show the new image immediately. Blob encoding can take longer on lower-end phones.
    const dataUrl = finalCanvas.toDataURL("image/png");
    img.src = dataUrl;
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    url = dataUrl; blob = null;
    status.textContent = "Updating your picture…";
    const nextBlob = await toBlob(finalCanvas);
    if (current !== generation) return;
    blob = nextBlob;
    if (blob) { if (url.startsWith("blob:")) URL.revokeObjectURL(url); url = URL.createObjectURL(blob); }
    status.textContent = "Picture ready to save or share.";
  };
  const save = () => {
    const a = h("a", { href: url, download: file });
    document.body.append(a);
    a.click();
    a.remove();
    toast("Picture saved");
  };
  const share = async () => {
    const readyBlob = blob || await toBlob(finalCanvas);
    const f = readyBlob ? new File([readyBlob], file, { type: "image/png" }) : null;
    if (f && navigator.canShare?.({ files: [f] })) {
      try { await navigator.share({ files: [f], text }); return; } catch (e) { if (e?.name === "AbortError") return; }
    }
    save();
  };
  const closed = sheet(title, () => h("div", { class: "dn-pic-sheet" },
    img,
    imageDesignControls(p, refresh),
    extra ? extra(refresh) : null,
    status,
    h("div", { class: "row wrap", style: { gap: "8px", marginTop: "12px" } },
      h("button", { class: "btn", type: "button", onclick: share }, icon("share"), "Share"),
      h("button", { class: "btn soft", type: "button", onclick: save }, icon("download"), "Save picture"))), { cls: "dn-pic-modal" });
  const openingGeneration = generation;
  const initialBlob = await toBlob(finalCanvas);
  if (initialBlob && generation === openingGeneration) { blob = initialBlob; }
  await closed;
  if (url.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(url), 60000);
}
