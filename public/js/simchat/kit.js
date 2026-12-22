// v2.94 Simchat: the small shared pieces (words with *bold* and links, emoji, choosing people, long press, swipe).
import { h, icon, sheet, toast } from "../ui.js";
import { onlyEmoji, pieces } from "./words.js";

export const css = () => { if (!document.getElementById("simchat2-style")) document.head.append(h("link", { id: "simchat2-style", rel: "stylesheet", href: "/css/simchat2.css?v=2.94.0" })); };
export const when = (iso) => { const d = new Date(iso), t = new Date(); return d.toDateString() === t.toDateString() ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString([], { day: "numeric", month: "short" }); };
export const hour = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
export const ago = (iso) => { const d = new Date(iso), t = new Date(), y = new Date(Date.now() - 864e5); return d.toDateString() === t.toDateString() ? `today at ${hour(iso)}` : d.toDateString() === y.toDateString() ? `yesterday at ${hour(iso)}` : `${d.toLocaleDateString([], { day: "numeric", month: "short" })} at ${hour(iso)}`; };
export const initials = (n) => String(n || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
export const avatar = (o, cls = "") => h("span", { class: `msg-av${o.team ? " team" : ""}${o.avatar ? " has-pic" : ""}${o.group ? " group" : ""} ${cls}` }, o.team ? h("img", { src: "/brand/portrait-circle-160.png?v=6", alt: "" }) : o.avatar ? h("img", { src: o.avatar, alt: "", loading: "lazy", onerror: (e) => { const sp = e.target.parentElement; if (!sp) return; sp.classList.remove("has-pic"); sp.textContent = initials(o.name); } }) : o.group ? icon("users") : initials(o.name));
const HUES = ["#b45309", "#be185d", "#6d28d9", "#1d4ed8", "#0f766e", "#15803d", "#b91c1c", "#7c2d12"];
export const nameColor = (id) => HUES[[...String(id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];
export const touchy = () => matchMedia("(pointer: coarse)").matches;

/* ---- words ---- */
const node = (p) => (typeof p === "string" ? p : p.url ? (() => { let u; try { u = new URL(p.url); } catch { return p.url; } const here = u.origin === location.origin; return h("a", { href: here ? u.pathname + u.search : p.url, ...(here ? { "data-link": "" } : { target: "_blank", rel: "noopener noreferrer nofollow" }), onclick: (e) => e.stopPropagation() }, p.url.length > 60 ? `${p.url.slice(0, 57)}…` : p.url); })() : p.code !== undefined ? h("code", null, p.code) : p.at ? h("b", { class: "sx-at" }, `@${p.at}`) : h(p.tag, null, p.kids.map(node)));
export function words(body, names = []) {
  let big = false; try { big = onlyEmoji(body); } catch { /* an old phone */ }
  if (big) return h("p", { class: "sx-big" }, body);
  const out = [], parts = String(body).split(/```/);
  parts.forEach((part, k) => {
    if (k % 2 && k < parts.length - 1) return out.push(h("pre", null, part.replace(/^\n|\n$/g, "")));
    const lines = (k % 2 ? "```" + part : part).split("\n"); let p = null;
    lines.forEach((l) => {
      const q = /^>\s?(.*)/.exec(l), li = /^[-*•]\s+(.+)/.exec(l); if (q || li) { p = null; out.push(h(q ? "blockquote" : "div", { class: q ? null : "sx-li" }, pieces((q || li)[1], names).map(node))); return; }
      if (!p) { p = h("p"); out.push(p); } else p.append("\n"); p.append(...pieces(l, names).map(node));
    });
  });
  return out.filter((x) => x.textContent !== "" || x.tagName !== "P" || out.length === 1);
}

/* ---- emoji ---- */
export const QUICK = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
const EMOJI = [["😀", "Smileys", "😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 😉 😌 😍 🥰 😘 😋 😜 🤪 🤗 🤭 🤫 🤔 🤐 😐 😑 😏 😒 🙄 😬 😴 🤤 😷 🤒 🤕 🤢 🥵 🥶 😵 🤯 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😳 🥺 😨 😰 😢 😭 😱 😣 😞 😩 😫 🥱 😤 😡 🤬 💀 💩 🤡 👻 👽 🤖"],
  ["👍", "People", "👍 👎 👌 ✌️ 🤞 🤟 🤙 👈 👉 👆 👇 ☝️ ✋ 👋 👏 🙌 👐 🤝 🙏 ✍️ 💅 💪 👀 🧠 🫶 👶 👦 👧 👨 👩 👴 👵 🧕 👳 👮 👷 👩‍⚕️ 👨‍🎓 👩‍🏫 👨‍🌾 👩‍🍳 🤷 🤦 🙋 💃 🕺 🚶 🏃 👫 👨‍👩‍👧‍👦"],
  ["❤️", "Hearts", "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 💢 💥 💫 💦 💤 ✨ ⭐ 🌟 🔥 🎉 🎊 🎈 🎁 🏆 🥇 🕊️ ☪️ 🕌 🕋 📿 ✝️ ⛪ 🌙"],
  ["🍲", "Food and nature", "🍎 🍌 🍉 🍇 🍍 🥭 🥑 🍅 🌽 🥕 🍞 🥚 🍗 🍖 🍲 🍛 🍚 🍝 🍕 🍔 🍟 🥗 🎂 🍰 🍫 🍿 ☕ 🍵 🥤 💧 🐶 🐱 🐐 🐄 🐔 🐟 🦁 🐘 🐒 🦋 🐝 🌳 🌴 🌿 🌹 🌻 ☀️ ⛅ 🌧️ ⛈️ 🌈 🌍"],
  ["⚽", "Things and places", "⚽ 🏀 🏓 ♟️ 🎮 🎯 🎵 🎤 🎧 🎬 📚 📖 📝 ✏️ 📅 📌 📎 📷 📱 💻 🔋 💡 🔑 🔒 💰 💵 💳 🧾 📦 🛒 🩺 💊 🚗 🚌 🏍️ 🚲 ✈️ 🚀 🚢 🏠 🏫 🏥 🏦 🏢 ⏰ ⏳ ✅ ❌ ❓ ❗ ⚠️ 🚫 ♻️ 🆘 🇳🇬"]];
const RKEY = "simchat.emoji"; const recent = () => { try { return JSON.parse(localStorage.getItem(RKEY) || "[]"); } catch { return []; } };
export function emojiPanel(pick) {
  const grid = h("div", { class: "sx-emo-grid" }), use = (e) => { try { localStorage.setItem(RKEY, JSON.stringify([e, ...recent().filter((x) => x !== e)].slice(0, 24))); } catch { /* full */ } pick(e); };
  const show = (list, b) => { grid.replaceChildren(...list.map((e) => h("button", { type: "button", "aria-label": e, onclick: () => use(e) }, e))); tabs.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); grid.scrollTop = 0; };
  const tabs = h("div", { class: "sx-emo-tabs" }, recent().length ? h("button", { type: "button", "aria-label": "Recent", onclick: (e) => show(recent(), e.currentTarget) }, "🕘") : null, EMOJI.map(([ic, n, l]) => h("button", { type: "button", "aria-label": n, onclick: (e) => show(l.split(" "), e.currentTarget) }, ic)));
  const el = h("div", { class: "sx-emo" }, tabs, grid); show(recent().length ? recent() : EMOJI[0][2].split(" "), tabs.firstElementChild); return el;
}

/* ---- gestures ---- */
/** Long press (or right click) opens `open`; dragging right calls `reply`. Taps, links and scrolling keep working. */
export function gestures(el, { open, reply = null }) {
  let t = null, x = 0, y = 0, dx = 0, on = false, held = false;
  const off = () => { clearTimeout(t); t = null; };
  el.addEventListener("contextmenu", (e) => { if (e.target.closest("a, video, audio, input")) return; e.preventDefault(); off(); if (!held) { held = true; open(); setTimeout(() => { held = false; }, 600); } });
  el.addEventListener("touchstart", (e) => { if (e.touches.length > 1) return off(); [x, y] = [e.touches[0].clientX, e.touches[0].clientY]; dx = 0; on = false; if (e.target.closest("audio, video, input, .sx-poll")) return; t = setTimeout(() => { t = null; held = true; navigator.vibrate?.(12); open(); setTimeout(() => { held = false; }, 700); }, 480); }, { passive: true });
  el.addEventListener("touchmove", (e) => { const mx = e.touches[0].clientX - x, my = e.touches[0].clientY - y; if (Math.abs(mx) > 9 || Math.abs(my) > 9) off(); if (reply && (on || (mx > 14 && Math.abs(my) < 12))) { on = true; dx = Math.max(0, Math.min(72, mx)); el.style.transform = `translateX(${dx}px)`; } }, { passive: true });
  const done = () => { off(); if (on) { el.style.transition = "transform .18s"; el.style.transform = ""; setTimeout(() => { el.style.transition = ""; }, 200); if (dx > 52) { navigator.vibrate?.(10); reply(); } on = false; } };
  el.addEventListener("touchend", (e) => { if (held && e.cancelable) e.preventDefault(); done(); }); el.addEventListener("touchcancel", done);
}

/* ---- sheets ---- */
export const row = (ic, label, fn, { sub = "", danger = false, on = null } = {}) => h("button", { type: "button", class: `sx-row${danger ? " danger" : ""}`, onclick: fn, ...(on === null ? {} : { "aria-pressed": String(!!on) }) }, icon(ic), h("span", { class: "grow" }, h("b", null, label), sub ? h("small", null, sub) : null), on ? icon("check") : null);
export const busyBtn = (b, fn) => async () => { if (b().disabled) return; b().disabled = true; try { await fn(); } catch (e) { toast(e.message); } finally { b().disabled = false; } };
export function button(label, ic, fn, cls = "btn") { const b = h("button", { class: cls, type: "button", onclick: async () => { if (b.disabled) return; b.disabled = true; try { await fn(b); } catch (e) { toast(e.message); } finally { b.disabled = false; } } }, ic ? icon(ic) : null, label); return b; }
export const choose = (title, options, now) => sheet(title, (close) => h("div", { class: "sx-rows" }, options.map(([v, label, sub]) => row(v === now ? "check" : "next", label, () => close({ v }), { sub }))));
/** Pick from a list with a search and ticks. `extra` allows typing an email or phone number of someone new. */
export function pick(title, people, { ok = "Done", min = 1, max = 500, chosen = [], extra = false, note = "" } = {}) {
  return sheet(title, (close) => {
    const on = new Set(chosen), typed = []; let q = "";
    const list = h("ul", { class: "sx-pick" }), count = h("span"), chips = h("div", { class: "sx-chips" });
    const go = h("button", { class: "btn", type: "button", onclick: () => close([...on, ...typed]) }, ok, " ", count);
    const draw = () => {
      const n = on.size + typed.length; count.textContent = n ? `(${n})` : ""; go.disabled = n < min;
      const shown = people.filter((p) => !q || p.name.toLowerCase().includes(q));
      list.replaceChildren(...(shown.length ? shown.map((p) => h("li", null, h("button", { type: "button", class: "msg-row", role: "checkbox", "aria-checked": String(on.has(p.id)), onclick: () => { if (on.has(p.id)) on.delete(p.id); else if (max === 1) { on.clear(); on.add(p.id); } else if (on.size + typed.length >= max) return toast(`Up to ${max} at a time.`); else on.add(p.id); draw(); } }, avatar(p), h("span", { class: "grow" }, h("b", null, p.name), p.sub ? h("small", null, p.sub) : null), h("i", { class: "sx-tick" }, on.has(p.id) ? icon("check") : null)))) : [h("li", { class: "muted small sx-none" }, people.length ? "Nobody matches." : extra ? "People you chat with show here. Add someone by email or phone below." : "Nobody to choose yet.")]));
      chips.replaceChildren(...typed.map((t) => h("button", { type: "button", class: "chip", onclick: () => { typed.splice(typed.indexOf(t), 1); draw(); } }, t, " ×")));
    };
    const box = h("input", { class: "input", placeholder: "Email or phone number", "aria-label": "Email or phone number", autocomplete: "off" }), addTyped = (e) => { e?.preventDefault(); const v = box.value.trim(); if (v.length < 5) return; if (!typed.includes(v)) typed.push(v); box.value = ""; draw(); };
    draw();
    return h("div", { class: "stack" }, note ? h("p", { class: "muted small" }, note) : null, people.length > 7 ? h("input", { class: "input", type: "search", placeholder: "Search", "aria-label": "Search people", oninput: (e) => { q = e.target.value.trim().toLowerCase(); draw(); } }) : null, list, extra ? h("form", { class: "msg-to", onsubmit: addTyped }, box, h("button", { class: "btn soft", type: "submit" }, "Add")) : null, chips, go);
  });
}
/** A square photo from the phone as a small JPEG data URL, or null. */
export const choosePhoto = () => new Promise((done) => { const i = h("input", { type: "file", accept: "image/*", hidden: true }); i.addEventListener("change", async () => { const f = i.files[0]; i.remove(); if (!f) return done(null); try { const { squarePhoto } = await import("../ui.js"); done(await squarePhoto(f, 320)); } catch (e) { toast(e.message || "That photo couldn't be used."); done(null); } }); i.addEventListener("cancel", () => { i.remove(); done(null); }); document.body.append(i); i.click(); });
export const local = (d = new Date(Date.now() + 36e5)) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
