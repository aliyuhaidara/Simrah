// v2.53 "Send to my email" for every export and save in the app. Any file Simrah hands to the phone as a download (Docs,
// Writer, Sheets, Slides, PDF tools, scans, receipts, reports, research…) gets a small chip for a few seconds: tap it and
// the same file is emailed to the signed-in person's own address. Nothing is sent without that tap. Switch it off in Profile.
import { api } from "./api.js";
import { state } from "./main.js";
import { h, icon, toast } from "./ui.js";

const EXT = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain", md: "text/markdown", csv: "text/csv", html: "text/html", json: "application/json", zip: "application/zip", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", rtf: "application/rtf", ics: "text/calendar", vcf: "text/vcard", bib: "application/x-bibtex", ris: "application/x-research-info-systems" };
const MAX = 8 * 1024 * 1024;
export const mailOfferOn = () => { try { return localStorage.getItem("simrah.mailoffer") !== "0"; } catch { return true; } };
export const setMailOffer = (v) => { try { localStorage.setItem("simrah.mailoffer", v ? "1" : "0"); } catch { /* private */ } };
let enabled = null, chip = null, timer = null;

const b64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = () => no(new Error("Couldn't read the file.")); r.readAsDataURL(blob); });
const ext = (n) => String(n).toLowerCase().split(".").pop();

/** Email a file to the signed-in person. Shows its own toasts. */
export async function mailBlob(blob, name, title = "") {
  const mime = (blob.type || "").split(";")[0] || EXT[ext(name)] || "";
  if (blob.size > MAX) return toast("That file is over 8 MB, so it can't be emailed. Download it instead.", "error");
  try {
    const r = await api.post("/api/export/mail", { name, mime: EXT[ext(name)] && !/^(application|text|image)\//.test(mime) ? EXT[ext(name)] : mime || EXT[ext(name)], data: await b64(blob), title: title || name });
    toast(`Sent ${name} to ${r.to || "your email"}.`);
    return true;
  } catch (e) { toast(e?.message || "Couldn't send that by email.", "error"); return false; }
}

function offer(blob, name) {
  clearTimeout(timer); chip?.remove();
  const send = h("button", { type: "button", class: "mo-send" }, icon("mail"), h("span", null, "Send to my email"));
  const off = h("button", { type: "button", class: "mo-off", "aria-label": "Don't offer this again", title: "Don't offer this again" }, icon("x"));
  chip = h("div", { class: "mo-chip", role: "status" }, h("span", { class: "mo-name" }, name), send, off);
  const close = () => { clearTimeout(timer); chip?.remove(); chip = null; };
  send.addEventListener("click", async () => { send.disabled = true; send.lastChild.textContent = "Sending…"; await mailBlob(blob, name); close(); });
  off.addEventListener("click", () => { setMailOffer(false); close(); toast("Okay. You can turn this back on in Profile."); });
  document.body.append(chip);
  timer = setTimeout(close, 14000);
}

async function check() {
  if (enabled !== null) return enabled;
  try { enabled = !!(await api.get("/api/export/mail", { quiet: true }))?.enabled; } catch { enabled = false; }
  return enabled;
}

/** Hooks every programmatic download. Call once at start-up. */
export function installMailOffer() {
  if (window.__mailOffer) return; window.__mailOffer = true;
  if (!document.getElementById("mo-style")) document.head.append(h("link", { id: "mo-style", rel: "stylesheet", href: "/css/home2.css?v=2.57.1" }));
  // The page's policy blocks fetch() of blob: addresses, so remember each blob as it is made.
  const made = new Map(), mk = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (o) => { const u = mk(o); if (o instanceof Blob) { made.set(u, o); if (made.size > 40) made.delete(made.keys().next().value); } return u; };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (...args) {
    try {
      const name = this.getAttribute("download"), href = this.href || "";
      if (name && /^blob:/.test(href) && state.user && mailOfferOn() && !this.dataset.nomail && /\.[A-Za-z0-9]{2,5}$/.test(name) && EXT[ext(name)]) {
        const safe = name.replace(/[^\w.\- ]+/g, "_");
        const blob = made.get(href);
        if (blob && blob.size && blob.size <= MAX) check().then((ok) => { if (ok) offer(blob, safe); }).catch(() => {});
      }
    } catch { /* never block a download */ }
    return click.apply(this, args);
  };
}

/** For saves that don't go through an anchor (the file picker, the share sheet): show the same chip. */
export async function offerMail(blob, name) {
  try { if (state.user && mailOfferOn() && blob?.size && blob.size <= MAX && EXT[ext(name)] && (await check())) offer(blob, String(name).replace(/[^\w.\- ]+/g, "_")); } catch { /* optional */ }
}
