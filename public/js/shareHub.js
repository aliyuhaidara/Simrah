// v2.21 Share hub: the one share sheet for the whole app (My Deen first).
//
// Everything that is shared goes through openShare(): a verse, a hadith, a dua, a book passage, a certificate, an
// invitation link or a Quick Solve picture. It offers, in one place:
//   - Picture and Text views (a picture is optional), with a live preview and the style controls
//   - the phone's own share sheet (with the picture as a file when the browser can share files)
//   - direct WhatsApp, Telegram, X, Facebook, email and SMS links
//   - Copy text, Copy picture (where the clipboard takes images), Save PNG and a lighter Save JPG
// It never uploads anything: pictures are drawn and encoded on the device. Every step has a fallback, so a phone
// that can't share files, write to the clipboard or open a link still ends with the picture saved or the text copied.
import { h, icon, sheet, toast } from "./ui.js";
import { state } from "./main.js";
import { composeShareCanvas, imageDesignControls } from "./deen/canvasArt.js";
import { imageSharePrefs } from "./shareStyle.js";

const LAST_KEY = "simrah-share-last-v1";
const lastUsed = () => { try { return localStorage.getItem(LAST_KEY) || ""; } catch { return ""; } };
const remember = (id) => { try { localStorage.setItem(LAST_KEY, id); } catch { /* optional */ } };
const appName = () => state.config?.appName || "Simrah";

/** An absolute link to a page of this app (or the link as given when it already is one). */
export function appLink(path = "") {
  if (!path) return "";
  try { return new URL(path, location.origin).href; } catch { return ""; }
}

/**
 * The text a Deen share carries, laid out the same way everywhere:
 *   ﴿ Arabic ﴾ · “translation” · — reference · a short line about where it came from.
 */
export function deenText({ arabic = "", translation = "", transliteration = "", reference = "", note = "", quran = false } = {}) {
  const ar = String(arabic || "").trim(), en = String(translation || "").trim(), tr = String(transliteration || "").trim();
  return [
    ar ? (quran ? `﴿ ${ar} ﴾` : ar) : "",
    tr,
    en ? `“${en.replace(/^[“"]|[”"]$/g, "")}”` : "",
    reference ? `— ${reference}` : "",
    note ? String(note).trim() : "",
  ].filter(Boolean).join("\n\n");
}

const toBlob = (canvas, type = "image/png", quality) => new Promise((resolve) => {
  try { canvas.toBlob((b) => resolve(b), type, quality); } catch { resolve(null); }
});
const safeName = (s) => String(s || "simrah").toLowerCase().replace(/\.[a-z0-9]+$/i, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "simrah";

function download(href, filename) {
  const a = h("a", { href, download: filename, rel: "noopener" });
  document.body.append(a);
  a.click();
  a.remove();
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* older browsers below */ }
  const area = h("textarea", { style: { position: "fixed", opacity: "0", top: "0", left: "0" }, readonly: true });
  area.value = text;
  document.body.append(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { ok = false; }
  area.remove();
  return ok;
}

/** Opens a share link in a new tab; a blocked pop-up falls back to this tab only for app links (sms:, mailto:). */
function openLink(href) {
  if (/^(mailto|sms):/i.test(href)) { location.href = href; return true; }
  const w = window.open(href, "_blank", "noopener");
  return !!w || w === null; // with noopener most browsers return null even when it opened
}

/**
 * Opens the share hub.
 * @param {object} o
 * @param {string} o.title            sheet title
 * @param {string} [o.text]           the message (editable in the Text view)
 * @param {string} [o.url]            a link to add to the message (and the only thing Facebook takes)
 * @param {object} [o.picture]        { canvas, file, redraw?: async () => void } — the canvas is redrawn in place
 * @param {(refresh: Function) => Node} [o.extra]  extra picture options (e.g. "include Simrah's note")
 * @param {boolean} [o.design=true]   show the "Make it yours" picture controls
 * @param {"picture"|"text"} [o.start] which view opens first
 */
export async function openShare({ title = "Share", text = "", url = "", picture = null, extra = null, design = true, start } = {}) {
  const hasPicture = !!picture?.canvas;
  url = url ? appLink(url) : ""; // an in-app path becomes a full address people can open from a chat
  const prefs = imageSharePrefs();
  const baseName = safeName(picture?.file || title);
  let mode = hasPicture && start !== "text" ? "picture" : "text";
  let message = [String(text || "").trim(), url && !String(text || "").includes(url) ? url : ""].filter(Boolean).join("\n\n");
  let finalCanvas = null, pngBlob = null, previewUrl = "", generation = 0, busy = false;
  const urls = new Set();
  const track = (u) => { if (u?.startsWith("blob:")) urls.add(u); return u; };

  const status = h("p", { class: "sh-status", role: "status", "aria-live": "polite" });
  const say = (msg) => { status.textContent = msg || ""; };
  const preview = h("img", { class: "sh-preview", alt: `${title}: picture preview`, decoding: "async" });
  const previewWrap = h("div", { class: "sh-preview-wrap is-loading" }, preview, h("span", { class: "sh-spinner", "aria-hidden": "true" }));

  /** Redraws (when asked), recomposes the styled picture and encodes it once; later steps reuse the blob. */
  const render = async ({ redraw = false } = {}) => {
    if (!hasPicture) return;
    const current = ++generation;
    previewWrap.classList.add("is-loading");
    say("Preparing your picture…");
    try {
      if (redraw && picture.redraw) await picture.redraw();
      finalCanvas = design ? composeShareCanvas(picture.canvas, prefs) : picture.canvas;
      const blob = await toBlob(finalCanvas);
      if (current !== generation) return;
      pngBlob = blob;
      const next = blob ? track(URL.createObjectURL(blob)) : finalCanvas.toDataURL("image/png");
      const old = previewUrl;
      previewUrl = next;
      preview.src = next;
      if (old.startsWith("blob:")) setTimeout(() => { URL.revokeObjectURL(old); urls.delete(old); }, 1500);
      say(blob ? "Picture ready." : "Picture ready (this phone saves it as an image link).");
    } catch (e) {
      if (current === generation) say("Couldn't draw the picture. You can still share the text.");
      console.warn("[share] picture", e);
    } finally {
      if (current === generation) previewWrap.classList.remove("is-loading");
    }
  };
  const ensurePng = async () => pngBlob || (finalCanvas ? (pngBlob = await toBlob(finalCanvas)) : null);
  const pngFile = async () => { const b = await ensurePng(); return b ? new File([b], `${baseName}.png`, { type: "image/png" }) : null; };

  const savePng = async () => {
    const b = await ensurePng();
    if (b) { const u = track(URL.createObjectURL(b)); download(u, `${baseName}.png`); }
    else if (finalCanvas) download(finalCanvas.toDataURL("image/png"), `${baseName}.png`);
    else return false;
    return true;
  };
  const saveJpg = async () => {
    if (!finalCanvas) return false;
    // JPEG has no transparency: paint the picture onto its own background first.
    const c = document.createElement("canvas");
    c.width = finalCanvas.width; c.height = finalCanvas.height;
    const x = c.getContext("2d");
    x.fillStyle = "#ffffff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(finalCanvas, 0, 0);
    const b = await toBlob(c, "image/jpeg", 0.88);
    if (!b) return false;
    download(track(URL.createObjectURL(b)), `${baseName}.jpg`);
    return true;
  };

  /* ---------- the destinations ---------- */
  const msg = () => message.trim();
  const enc = encodeURIComponent;
  const linkOnly = () => url;
  const canNative = typeof navigator.share === "function";

  /**
   * In Picture view a chat app can't receive a file from a web link, so: share the file with the phone's sheet when
   * it can, otherwise save the picture and open the app with the text, saying where the picture went.
   */
  const viaApp = (build) => async () => {
    if (mode === "picture" && hasPicture) {
      const f = await pngFile();
      if (f && navigator.canShare?.({ files: [f] })) {
        await copyText(msg());
        try { await navigator.share({ files: [f], text: msg() }); return "shared"; } catch (e) { if (e?.name === "AbortError") return "cancelled"; }
      }
      if (await savePng()) toast("Picture saved. Attach it from your gallery.");
    }
    openLink(build());
    return "opened";
  };

  const destinations = [
    canNative ? { id: "native", label: "Share…", ic: "share", primary: true, run: async () => {
      if (mode === "picture" && hasPicture) {
        const f = await pngFile();
        if (f && navigator.canShare?.({ files: [f] })) {
          // Many apps drop the text when a file is shared, so the caption is on the clipboard too.
          const copied = msg() ? await copyText(msg()) : false;
          try { await navigator.share({ files: [f], text: msg(), title }); if (copied) toast("Shared. The caption is copied too, paste it if it's missing."); return "shared"; }
          catch (e) { if (e?.name === "AbortError") return "cancelled"; }
        }
        if (await savePng()) { toast("This browser can't share pictures directly, so it's saved instead."); return "saved"; }
      }
      try { await navigator.share({ title, text: msg() }); return "shared"; }
      catch (e) { if (e?.name === "AbortError") return "cancelled"; throw e; }
    } } : null,
    { id: "whatsapp", label: "WhatsApp", ic: "whatsapp", tone: "wa", run: viaApp(() => `https://wa.me/?text=${enc(msg())}`) },
    { id: "telegram", label: "Telegram", ic: "telegram", tone: "tg", run: viaApp(() => `https://t.me/share/url?url=${enc(linkOnly() || location.origin)}&text=${enc(msg())}`) },
    { id: "x", label: "X", ic: "xbrand", tone: "x", run: viaApp(() => `https://x.com/intent/post?text=${enc(msg().slice(0, 270))}`) },
    linkOnly() ? { id: "facebook", label: "Facebook", ic: "facebook", tone: "fb", run: viaApp(() => `https://www.facebook.com/sharer/sharer.php?u=${enc(linkOnly())}`) } : null,
    { id: "email", label: "Email", ic: "mail", tone: "mail", run: viaApp(() => `mailto:?subject=${enc(title)}&body=${enc(msg())}`) },
    { id: "sms", label: "Message", ic: "message", tone: "sms", run: viaApp(() => `sms:?&body=${enc(msg())}`) },
    { id: "copy", label: "Copy text", ic: "copy", run: async () => { if (!(await copyText(msg()))) throw new Error("Couldn't copy here. Select the text and copy it."); toast("Copied"); return "copied"; } },
    linkOnly() ? { id: "link", label: "Copy link", ic: "link", run: async () => { if (!(await copyText(linkOnly()))) throw new Error("Couldn't copy the link."); toast("Link copied"); return "copied"; } } : null,
    hasPicture && typeof ClipboardItem === "function" && navigator.clipboard?.write ? { id: "copyimg", label: "Copy picture", ic: "image", pictureOnly: true, run: async () => {
      const b = await ensurePng();
      if (!b) throw new Error("The picture isn't ready yet.");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": b })]);
      toast("Picture copied. Paste it into a chat.");
      return "copied";
    } } : null,
    hasPicture ? { id: "png", label: "Save PNG", ic: "download", pictureOnly: true, run: async () => { if (!(await savePng())) throw new Error("The picture isn't ready yet."); toast("Picture saved"); return "saved"; } } : null,
    hasPicture ? { id: "jpg", label: "Save JPG", sub: "smaller", ic: "download", pictureOnly: true, run: async () => { if (!(await saveJpg())) throw new Error("Couldn't save a JPG on this device."); toast("Smaller picture saved"); return "saved"; } } : null,
  ].filter(Boolean);

  const last = lastUsed();
  const grid = h("div", { class: "sh-grid", role: "group", "aria-label": "Share to" });
  const buttons = destinations.map((d) => {
    const b = h("button", { type: "button", class: `sh-dest${d.primary ? " primary" : ""}${d.tone ? ` t-${d.tone}` : ""}${d.id === last && !d.primary ? " last" : ""}`, "data-id": d.id, "data-picture-only": d.pictureOnly ? "" : null },
      h("span", { class: "sh-dest-ico" }, icon(d.ic)), h("span", { class: "sh-dest-label" }, d.label, d.sub ? h("small", null, d.sub) : null));
    b.addEventListener("click", async () => {
      if (busy) return;
      if (!msg() && !hasPicture) return toast("There's nothing to share yet.");
      busy = true;
      grid.classList.add("busy");
      b.classList.add("working");
      try {
        const result = await d.run();
        if (result !== "cancelled") remember(d.id);
      } catch (e) {
        toast(e?.message || "That didn't work. Try another option.");
      } finally {
        busy = false;
        grid.classList.remove("busy");
        b.classList.remove("working");
      }
    });
    return b;
  });
  grid.append(buttons);

  /* ---------- the views ---------- */
  const textArea = h("textarea", { class: "input sh-text", rows: 6, maxlength: 4000, "aria-label": "Message to share", spellcheck: "true" });
  textArea.value = message;
  const count = h("small", { class: "sh-count" });
  const drawCount = () => { count.textContent = `${message.length.toLocaleString()} characters${message.length > 270 ? " · X shows the first 270" : ""}`; };
  textArea.addEventListener("input", () => { message = textArea.value; drawCount(); });
  drawCount();
  const resetText = h("button", { type: "button", class: "btn ghost small", onclick: () => {
    message = [String(text || "").trim(), url && !String(text || "").includes(url) ? url : ""].filter(Boolean).join("\n\n");
    textArea.value = message; drawCount();
  } }, icon("refresh"), "Reset");

  const textPanel = h("div", { class: "sh-panel sh-text-panel", role: "tabpanel" },
    textArea, h("div", { class: "sh-text-foot" }, count, resetText));
  // The preview sits above the destinations; its style options sit below them, so on a phone the share buttons are
  // in view without scrolling past the controls.
  const picturePanel = hasPicture ? h("div", { class: "sh-panel sh-picture-panel", role: "tabpanel" },
    previewWrap,
    h("p", { class: "sh-caption-note" }, icon("chat"), "The text from the Text tab goes with the picture.")) : null;
  const pictureOptions = hasPicture && (design || extra) ? h("div", { class: "sh-panel sh-picture-options" },
    extra ? extra(() => render({ redraw: true })) : null,
    design ? imageDesignControls(prefs, () => render()) : null) : null;

  const tabs = hasPicture ? h("div", { class: "sh-tabs", role: "tablist", "aria-label": "What to share" }) : null;
  const setMode = (m) => {
    mode = m;
    if (tabs) for (const t of tabs.children) { const on = t.dataset.mode === m; t.classList.toggle("on", on); t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; }
    if (picturePanel) picturePanel.hidden = m !== "picture";
    if (pictureOptions) pictureOptions.hidden = m !== "picture";
    textPanel.hidden = m !== "text";
    for (const b of buttons) if ("pictureOnly" in b.dataset) b.hidden = m !== "picture";
  };
  if (tabs) {
    for (const [m, label, ic] of [["picture", "Picture", "image"], ["text", "Text", "paper"]]) {
      tabs.append(h("button", { type: "button", role: "tab", class: "sh-tab", "data-mode": m, onclick: () => setMode(m) }, icon(ic), label));
    }
    tabs.addEventListener("keydown", (e) => {
      if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      const next = mode === "picture" ? "text" : "picture";
      setMode(next);
      tabs.querySelector(`[data-mode="${next}"]`)?.focus();
    });
  }

  const body = h("div", { class: "share-hub" },
    tabs, picturePanel, textPanel,
    h("div", { class: "sh-dest-head" }, h("b", null, "Send to"), h("small", null, `from ${appName()}`)),
    grid, status, pictureOptions);
  setMode(mode);
  const closed = sheet(title, () => body, { cls: "share-hub-modal" });
  if (hasPicture) render();
  await closed;
  generation++; // a late render must not touch a closed sheet
  setTimeout(() => { for (const u of urls) URL.revokeObjectURL(u); urls.clear(); }, 60_000);
}

/** Text-only sharing (an invitation, a link, a dua): the same hub, opened on the Text view. */
export const shareTextHub = (title, text, url = "") => openShare({ title, text, url, start: "text" });
