// v3.6 The page every sign-in screen stands in: a lamp in the evening on one side, the form in its light on the other.
// The form is there from the first moment. The lamp's cord changes the page between light and dark, which is what a
// lamp is for. Used by sign in, create account, organisation sign-in, forgot password and choose a new password.
import { getMode, setMode } from "../look.js";
import { state } from "../main.js";
import { brand, h, icon, productOf } from "../ui.js";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("smooth");
const dark = () => document.documentElement.dataset.theme === "dark";

function lamp() {
  const cord = h("button", { class: "si-lamp", type: "button" }, h("i", { class: "si-wire" }), h("i", { class: "si-shade" }, h("i", { class: "si-bulb" })), h("i", { class: "si-cord" }, h("i", { class: "si-knob" })));
  const say = () => { cord.setAttribute("aria-pressed", String(!dark())); cord.setAttribute("aria-label", dark() ? "Lamp is off. Pull the cord for the light look" : "Lamp is on. Pull the cord for the dark look"); cord.title = dark() ? "Light look" : "Dark look"; };
  cord.addEventListener("click", () => { cord.classList.remove("pulled"); void cord.offsetWidth; cord.classList.add("pulled"); setTimeout(() => { setMode(dark() ? "light" : "dark"); say(); }, calm() ? 0 : 130); });
  say(); return cord;
}

/** Builds the page. tabs: [{ label, href, on }]. Returns { body } where the steps are swapped. */
export function shell(main, { title, lead, tabs = null, body, foot = null, words = ["Ask.", "Create.", "Done."], sub = "One chat. Every tool. Even offline.", env = "", trust = null }) {
  if (!document.querySelector("#signin-style")) document.head.append(h("link", { id: "signin-style", rel: "stylesheet", href: "/css/signin.css?v=3.8.0" }));
  main.className = `si${env ? ` si-${env}` : ""}`;
  const slot = h("div", { class: "si-slot" }, body), head = h("div", { class: "si-head" }, h("h2", null, title), lead ? h("p", null, lead) : null);
  const net = h("p", { class: "si-net", role: "status", hidden: navigator.onLine }, icon("wifioff"), h("span", null, "You're offline. Signing in needs a connection; the form keeps what you type."));
  const nets = () => { if (!net.isConnected) { removeEventListener("online", nets); removeEventListener("offline", nets); return; } net.hidden = navigator.onLine; };
  addEventListener("online", nets); addEventListener("offline", nets);
  main.replaceChildren(
    h("section", { class: "si-scene" }, h("div", { class: "si-sky", "aria-hidden": "true" }),
      h("header", null, brand(state.config.appName, { cls: "si-brand" })), lamp(),
      h("div", { class: "si-words" }, h("h1", null, words.flatMap((w, i) => [i ? " " : null, h("span", null, w)]).filter(Boolean)), h("p", null, sub))),
    h("section", { class: "si-side" }, h("div", { class: "si-card" },
      tabs ? h("nav", { class: "si-tabs", "aria-label": "Sign in or create an account" }, tabs.map((t) => h("a", { href: t.href, "data-link": "", class: t.on ? "on" : "", ...(t.on ? { "aria-current": "page" } : {}) }, t.label))) : null,
      net, head, slot, foot,
      trust ? h("ul", { class: "si-trust" }, trust.map(([ic, t]) => h("li", null, icon(ic), t))) : null),
    productOf(state.config.company, { cls: "si-by" })));
  document.title = `${title} | ${state.config.appName}`;
  return {
    /** Changes what the card shows, moving in the direction of the step. */
    step(next, { title: t, lead: l, back = false } = {}) {
      slot.replaceChildren(next); slot.classList.remove("in", "back"); void slot.offsetWidth; slot.classList.add("in"); slot.classList.toggle("back", back);
      if (t) { head.replaceChildren(h("h2", null, t), l ? h("p", null, l) : null); document.title = `${t} | ${state.config.appName}`; }
      const f = next.querySelector("[autofocus], input:not([type=hidden]):not([type=checkbox])"); if (f && matchMedia("(min-width: 900px)").matches) f.focus(); else next.querySelector(".si-code input")?.focus();
      slot.closest(".si-card").scrollIntoView({ block: "nearest" });
    },
  };
}

/** One labelled box, with its icon, a show/hide eye for passwords, a caps lock note, and a line under it for what is wrong. */
export function field(label, attrs, ic, { hint = "" } = {}) {
  const input = h("input", { class: "input", ...attrs }), note = h("small", { class: "si-note", id: `si-${attrs.name}-note` }, hint);
  const wrap = h("span", { class: "si-in" }, ic ? h("span", { class: "si-ico" }, icon(ic)) : null, input);
  input.setAttribute("aria-describedby", note.id);
  const el = h("label", { class: "si-field" }, h("span", { class: "si-label" }, label), wrap, note);
  el.input = input;
  el.say = (text, kind = "bad") => { note.textContent = text || hint; el.dataset.state = text ? kind : ""; input.toggleAttribute("aria-invalid", !!text && kind === "bad"); };
  if (attrs.type === "password") {
    const eye = h("button", { type: "button", class: "si-eye", "aria-label": "Show password" }, icon("eye"));
    eye.addEventListener("click", () => { const show = input.type === "password"; input.type = show ? "text" : "password"; eye.replaceChildren(icon(show ? "eyeoff" : "eye")); eye.setAttribute("aria-label", show ? "Hide password" : "Show password"); input.focus(); });
    wrap.append(eye);
    const caps = (e) => { const on = e.getModifierState?.("CapsLock"); if (on && !el.dataset.state) el.say("Caps lock is on", "warn"); else if (!on && el.dataset.state === "warn") el.say(""); };
    input.addEventListener("keydown", caps); input.addEventListener("keyup", caps);
  }
  input.addEventListener("input", () => { if (el.dataset.state === "bad") el.say(""); });
  return el;
}
/** The line above the button for an answer from the server. */
export function errorLine() {
  const el = h("p", { class: "si-error", role: "alert", hidden: true }); let timer = 0;
  el.show = (text, extra = null) => { clearInterval(timer); el.hidden = !text; el.replaceChildren(...(text ? [icon("info"), h("span", null, text), extra].filter(Boolean) : [])); };
  /** Counts a wait down, then opens the way again. */
  el.wait = (text, seconds, done) => { let s = Math.ceil(seconds); const draw = () => { const m = Math.floor(s / 60); return `${text} ${m ? `${m} min ` : ""}${String(s % 60).padStart(m ? 2 : 1, "0")} s`; }; el.show(draw()); timer = setInterval(() => { if (!el.isConnected) return clearInterval(timer); if (--s <= 0) { clearInterval(timer); el.show(""); done?.(); } else el.querySelector("span").textContent = draw(); }, 1000); };
  return el;
}

/** Six boxes for a code. It is really one box, so a phone can fill it from the message and a screen reader says it once. */
export function codeBox(done) {
  const cells = Array.from({ length: 6 }, () => h("i")), input = h("input", { type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxlength: 6, pattern: "[0-9]*", "aria-label": "The six-digit code" });
  const el = h("div", { class: "si-code" }, input, h("div", { class: "si-cells", "aria-hidden": "true" }, cells));
  const draw = () => { const v = input.value; cells.forEach((c, i) => { if (c.textContent !== (v[i] || "")) c.textContent = v[i] || ""; c.className = v[i] ? "full" : i === v.length && document.activeElement === input ? "now" : ""; }); };
  input.addEventListener("input", () => { input.value = input.value.replace(/\D/g, "").slice(0, 6); el.classList.remove("bad"); draw(); if (input.value.length === 6) done(input.value); });
  input.addEventListener("paste", (e) => { const t = (e.clipboardData?.getData("text") || "").replace(/\D/g, ""); if (t.length >= 6) { e.preventDefault(); input.value = t.slice(0, 6); draw(); done(input.value); } });
  for (const ev of ["focus", "blur", "click", "keyup"]) input.addEventListener(ev, () => { input.setSelectionRange(9, 9); draw(); });
  el.wrong = () => { input.value = ""; draw(); el.classList.add("bad"); input.focus(); };
  el.ok = () => el.classList.add("ok"); el.focus = () => input.focus(); draw();
  return el;
}
/** "Send it again in 42 s", then a button. */
export function againButton(seconds, send) {
  const b = h("button", { class: "si-link", type: "button" }); let left = 0, t = 0;
  const draw = () => { b.disabled = left > 0; b.textContent = left > 0 ? `Send it again in ${left} s` : "Send it again"; };
  b.start = (s) => { left = s; clearInterval(t); draw(); t = setInterval(() => { if (!b.isConnected && left < seconds - 2) return clearInterval(t); left--; draw(); if (left <= 0) clearInterval(t); }, 1000); };
  b.addEventListener("click", async () => { b.disabled = true; await send(); });
  b.start(seconds); return b;
}

const COMMON = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "ymail.com", "yahoo.co.uk", "live.com"], REAL = [...COMMON, "mail.com", "aol.com", "gmx.com", "email.com", "yahoo.fr", "yahoo.in"];
const away = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } return d[a.length][b.length]; };
/** "ada@gmial.com" → "ada@gmail.com"; "" when the address looks right. */
export function emailSlip(email) {
  const m = /^([^\s@]+)@([^\s@]+)$/.exec(String(email).trim().toLowerCase()); if (!m || REAL.includes(m[2])) return "";
  const near = COMMON.map((d) => [away(m[2], d), d]).filter(([n, d]) => n && n <= (d.length > 9 ? 2 : 1)).sort((a, b) => a[0] - b[0])[0]; return near ? `${m[1]}@${near[1]}` : "";
}

const WHO = "simrah.who";
export const lastWho = () => { try { const w = JSON.parse(localStorage.getItem(WHO) || "null"); return w?.who && w?.name ? w : null; } catch { return null; } };
export const keepWho = (w) => { try { w ? localStorage.setItem(WHO, JSON.stringify(w)) : localStorage.removeItem(WHO); } catch { /* storage blocked */ } };
export { calm };
