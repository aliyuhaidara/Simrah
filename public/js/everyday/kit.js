// v2.96 What Simrah Safe, Scam Shield, Handshake, Ajo and Power Planner share: the page frame, fields, sharing, and signing with a finger.
import { h, icon, sheet, toast } from "../ui.js";
import { qrSvg } from "./qr.js";

export function frame(main, cls) {
  if (!document.getElementById("everyday-style")) document.head.append(h("link", { id: "everyday-style", rel: "stylesheet", href: "/css/everyday.css?v=2.96.0" }));
  main.className = `main ev ev-${cls}`; return main;
}
export const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG")}`;
export const day = (d, long = false) => new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString("en-GB", long ? { weekday: "long", day: "numeric", month: "long", year: "numeric" } : { weekday: "short", day: "numeric", month: "short" });
export const clock = (d) => new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
let n = 0;
/** A label that stays, the field, and a hint under it. */
export function field(label, input, hint = "") { const id = input.id || (input.id = `ev-f${++n}`); return h("div", { class: "ev-field" }, h("label", { for: id }, label), input, hint ? h("small", null, hint) : null); }
export const moneyInput = (attrs = {}) => { const i = h("input", { class: "input", inputmode: "numeric", autocomplete: "off", placeholder: "₦0", ...attrs }); i.addEventListener("input", () => { const d = i.value.replace(/\D/g, "").slice(0, 12); i.value = d ? naira(d) : ""; }); return i; };
export const amountOf = (i) => Number(i.value.replace(/\D/g, "")) || 0;
/** A button that can't be pressed twice, and says what went wrong. */
export function act(label, fn, { cls = "", ic = "", attrs = {} } = {}) {
  const b = h("button", { class: `btn ${cls}`, type: "button", ...attrs }, ic ? icon(ic) : null, h("span", null, label));
  b.addEventListener("click", async () => { if (b.disabled) return; b.disabled = true; try { await fn(b); } catch (e) { toast(e?.message || "That didn't work. Please try again."); } finally { if (b.isConnected) b.disabled = false; } });
  return b;
}
/** One choice out of a few, as buttons. */
export function choose(label, options, value, on) {
  const box = h("div", { class: "ev-choose", role: "radiogroup", "aria-label": label }), paint = () => { for (const b of box.children) { const me = b.dataset.v === String(value); b.classList.toggle("on", me); b.setAttribute("aria-checked", String(me)); } };
  box.append(...options.map(([v, t]) => h("button", { type: "button", role: "radio", "data-v": v, onclick: () => { value = v; paint(); on(v); } }, t))); paint(); return box;
}
export async function copy(text) { try { await navigator.clipboard.writeText(text); toast("Copied."); } catch { toast("Press and hold the link to copy it."); } }
/** Send a link: the phone's own share menu, WhatsApp, a code to point another phone at, or copy. */
export const sendLink = (title, text, url) => sheet(title, () => h("div", { class: "ev-send" }, qrSvg(url, "Point another phone's camera here"), h("p", { class: "muted" }, "Together now? Point their camera at the code."), h("a", { class: "btn", href: `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, target: "_blank", rel: "noopener" }, icon("whatsapp"), "Send on WhatsApp"),
  navigator.share ? act("More ways to send", async () => { await navigator.share({ text, url }).catch(() => {}); }, { cls: "soft", ic: "share" }) : null, act("Copy the link", () => copy(url), { cls: "soft", ic: "copy" })), { cls: "ev-sheet" });

const NS = "http://www.w3.org/2000/svg";
/** A signature drawn from its strokes. */
export function ink(d, label = "Signature") { const s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path"); s.setAttribute("viewBox", "0 0 300 110"); s.setAttribute("class", "ev-ink"); s.setAttribute("role", "img"); s.setAttribute("aria-label", label); p.setAttribute("d", d || ""); s.append(p); return s; }
export function inkPad() {
  let d = "", down = false, last = null, pts = 0; const pic = ink("", "Sign here"), path = pic.firstChild, tip = h("span", { class: "ev-pad-tip" }, "Sign here with your finger"), clear = h("button", { type: "button", class: "ev-link" }, "Clear"), box = h("div", { class: "ev-pad" }, tip, pic);
  const at = (e) => { const r = pic.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 300), Math.round((e.clientY - r.top) / r.height * 110)].map((v, i) => Math.max(0, Math.min(i ? 110 : 300, v))); };
  box.addEventListener("pointerdown", (e) => { down = true; try { box.setPointerCapture(e.pointerId); } catch { /* fine */ } last = at(e); d += `M${last[0]} ${last[1]}`; tip.hidden = true; e.preventDefault(); });
  box.addEventListener("pointermove", (e) => { if (!down || d.length > 11000) return; const p = at(e); if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 3) return; d += `L${p[0]} ${p[1]}`; pts++; last = p; path.setAttribute("d", d); });
  for (const ev of ["pointerup", "pointercancel"]) box.addEventListener(ev, () => { down = false; });
  clear.addEventListener("click", () => { d = ""; pts = 0; path.setAttribute("d", ""); tip.hidden = false; });
  return { el: h("div", { class: "ev-pad-wrap" }, box, clear), value: () => (pts > 5 ? d : "") };
}
export const wait = () => h("div", { class: "skeleton", style: { height: "180px" } });
