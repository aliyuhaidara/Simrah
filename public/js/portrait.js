// v2.39 Simrah's portrait: her photo, with a look that administrators design (Administration → Simrah Chat & portrait)
// and, when they allow it, each person fine-tunes for themselves (Make it yours).
// Shape (circle, rounded square, soft square), a ring (none, solid, two-colour gradient, glow), a background, a photo
// tone (natural, warm, cool, vivid, mono), an online dot, and per-environment accessories and headwear
// (everyone / Research / Business). No glasses by default. All drawn with CSS and SVG: nothing extra to download.
import { state } from "./main.js";
import { companionFace, brandMark } from "./ui.js";

const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
export const PORTRAIT_DEFAULT = Object.freeze({
  show: true, shape: "circle", ring: "none", ringColor: "#0891b2", ringColor2: "#7c3aed", bg: "", tone: "natural", status: false,
  accColor: "#111827", hatColor: "#111827", allowUser: true,
  looks: { everyone: { acc: "none", hat: "none" }, research: { acc: "none", hat: "mortarboard" }, business: { acc: "none", hat: "none" } },
});
export const ACCESSORIES = [["none", "None"], ["round", "Round glasses"], ["square", "Square glasses"], ["cateye", "Cat-eye glasses"], ["sun", "Sunglasses"], ["headset", "Headset"], ["pin", "Star pin"]];
export const HATS = [["none", "None"], ["mortarboard", "Graduation cap"], ["beret", "Beret"], ["crown", "Crown"], ["band", "Headband"]];
export const TONES = [["natural", "Natural"], ["warm", "Warm"], ["cool", "Cool"], ["vivid", "Vivid"], ["mono", "Black and white"]];
export const SHAPES = [["circle", "Circle"], ["squircle", "Soft square"], ["rounded", "Rounded square"]];
export const RINGS = [["none", "No ring"], ["solid", "Solid ring"], ["gradient", "Gradient ring"], ["glow", "Glow"]];

const userKey = () => `simrah.portrait.${state.user?.id || "guest"}`;
export const userLook = () => { try { return JSON.parse(localStorage.getItem(userKey())) || null; } catch { return null; } };
export const setUserLook = (v) => { try { v ? localStorage.setItem(userKey(), JSON.stringify(v)) : localStorage.removeItem(userKey()); } catch { /* private */ } window.dispatchEvent(new Event("portraitchange")); };

/** The look in force: the administrator's design, then the person's own choices when allowed. */
export const portraitCfg = () => {
  const a = { ...PORTRAIT_DEFAULT, ...(state.config?.portrait || {}) };
  a.looks = { ...PORTRAIT_DEFAULT.looks, ...(a.looks || {}) };
  const u = a.allowUser ? userLook() : null;
  return u ? { ...a, ...u, looks: { ...a.looks, ...(u.looks || {}) }, allowUser: a.allowUser } : a;
};

function accessory(kind, c) {
  const g = el("g", { fill: "none", stroke: c, "stroke-width": "3.2", "stroke-linecap": "round", "stroke-linejoin": "round" });
  const lens = (x, shape) => shape === "round" ? el("circle", { cx: x + 11, cy: 48, r: 10 }) : shape === "cateye" ? el("path", { d: `M${x} 44 Q${x + 11} 38 ${x + 22} 41 Q${x + 21} 57 ${x + 10} 57 Q${x} 56 ${x} 44 Z` }) : el("rect", { x, y: 39.5, width: 22, height: 17, rx: shape === "square" ? 3 : 6.5 });
  if (["round", "square", "cateye", "sun"].includes(kind)) {
    const sh = kind === "sun" ? "rounded" : kind;
    const l1 = lens(25.5, sh), l2 = lens(52.5, sh);
    if (kind === "sun") { l1.setAttribute("fill", "rgba(15,23,42,.82)"); l2.setAttribute("fill", "rgba(15,23,42,.82)"); } else { l1.setAttribute("fill", "rgba(255,255,255,.14)"); l2.setAttribute("fill", "rgba(255,255,255,.14)"); }
    g.append(l1, l2, el("path", { d: "M47.5 46 Q50 43.2 52.5 46" }), el("path", { d: "M25.5 44 L18 42" }), el("path", { d: "M74.5 44 L82 42" }));
  } else if (kind === "headset") {
    g.append(el("path", { d: "M17 52 Q17 14 50 14 Q83 14 83 52", "stroke-width": "4" }), el("rect", { x: 11, y: 46, width: 10, height: 18, rx: 4, fill: c }), el("rect", { x: 79, y: 46, width: 10, height: 18, rx: 4, fill: c }), el("path", { d: "M16 62 Q20 80 40 80", "stroke-width": "2.6" }), el("circle", { cx: 42, cy: 80, r: 3.2, fill: c }));
  } else if (kind === "pin") {
    g.setAttribute("stroke-width", "1.4"); g.append(el("polygon", { points: "78,74 80.6,80 87,80.4 82,84.4 83.7,90.6 78,87.1 72.3,90.6 74,84.4 69,80.4 75.4,80", fill: "#f5c542", stroke: "#b7791f" }));
  }
  return g;
}
function headwear(kind, c) {
  const g = el("g", { class: "pt-hat" });
  if (kind === "mortarboard") g.append(el("path", { d: "M30 9 Q50 2 70 9 L70 19 Q50 14 30 19 Z", fill: c }), el("polygon", { points: "50,-11 94,3 50,17 6,3", fill: c, stroke: "#0b1220", "stroke-width": "1.2" }), el("circle", { cx: 50, cy: 3, r: 2.6, fill: "#c9a227" }), el("path", { d: "M50 3 Q74 6 82 9 L83 27", fill: "none", stroke: "#c9a227", "stroke-width": "2", "stroke-linecap": "round" }), el("path", { d: "M80.5 26 L85.5 26 L84.5 35 L81.5 35 Z", fill: "#e0b44c" }));
  else if (kind === "beret") g.append(el("ellipse", { cx: 46, cy: 8, rx: 34, ry: 11, fill: c }), el("path", { d: "M20 12 Q50 22 76 12", stroke: "rgba(0,0,0,.25)", "stroke-width": "3", fill: "none" }), el("circle", { cx: 52, cy: -3, r: 2.4, fill: c }));
  else if (kind === "crown") g.append(el("path", { d: "M24 16 L28 -4 L39 8 L50 -8 L61 8 L72 -4 L76 16 Z", fill: "#f5c542", stroke: "#b7791f", "stroke-width": "1.5", "stroke-linejoin": "round" }), el("circle", { cx: 50, cy: 7, r: 2.6, fill: "#dc2626" }), el("circle", { cx: 36, cy: 11, r: 2, fill: "#2563eb" }), el("circle", { cx: 64, cy: 11, r: 2, fill: "#16a34a" }));
  else if (kind === "band") g.append(el("path", { d: "M18 26 Q50 6 82 26", stroke: c, "stroke-width": "6", fill: "none", "stroke-linecap": "round" }), el("circle", { cx: 70, cy: 16, r: 5, fill: c }), el("circle", { cx: 70, cy: 16, r: 2, fill: "#fff" }));
  return g;
}

/** Simrah's face with her look. size in px; env "research" / "business" picks that environment's accessories. */
export function portrait({ size = 36, env = "", cls = "", cfg = null } = {}) {
  const c = cfg || portraitCfg(), look = { ...(c.looks.everyone || {}), ...((env && c.looks[env]) || {}) };
  if (env && c.looks[env]) { if (!c.looks[env].acc) look.acc = c.looks.everyone?.acc || "none"; }
  const span = document.createElement("span");
  span.className = `pt pt-${c.shape || "circle"} pt-ring-${c.ring || "none"} pt-tone-${c.tone || "natural"} ${cls}`;
  span.style.setProperty("--s", `${size}px`); span.style.setProperty("--pt-r1", c.ringColor || "#0891b2"); span.style.setProperty("--pt-r2", c.ringColor2 || "#7c3aed");
  if (c.bg) span.style.setProperty("--pt-bg", c.bg);
  span.append(companionFace(size, "pt-face"));
  const acc = look.acc && look.acc !== "none", hat = look.hat && look.hat !== "none";
  if (acc || hat) {
    const svg = el("svg", { viewBox: "0 -14 100 114", class: "pt-svg", "aria-hidden": "true", focusable: "false" });
    if (acc) svg.append(accessory(look.acc, c.accColor || "#111827"));
    if (hat) { svg.append(headwear(look.hat, c.hatColor || "#111827")); span.classList.add("has-hat"); }
    span.append(svg);
  }
  if (c.status) span.append(Object.assign(document.createElement("i"), { className: "pt-dot" }));
  span.setAttribute("aria-hidden", "true");
  return span;
}
/** The header mark: the portrait for signed-in people (unless an administrator chose the "S" mark). */
export function headerMark(env) { return state.user && portraitCfg().show ? portrait({ size: 36, env, cls: "pt-head" }) : brandMark(); }

/** The designer used by Administration (whole app) and by Make it yours (one person). onChange(cfg) on every change. */
export function portraitDesigner(h, start, { onChange = () => {}, admin = false } = {}) {
  const c = JSON.parse(JSON.stringify({ ...PORTRAIT_DEFAULT, ...start, looks: { ...PORTRAIT_DEFAULT.looks, ...(start.looks || {}) } }));
  const prev = h("div", { class: "ptd-prev" });
  const draw = () => { prev.replaceChildren(...[["everyone", "Everyone"], ["research", "Research"], ["business", "Business"]].map(([e, l]) => h("figure", null, portrait({ size: 76, env: e === "everyone" ? "" : e, cfg: c }), h("figcaption", null, l)))); onChange(c); };
  const chips = (opts, get, set) => { const box = h("div", { class: "ptd-chips", role: "radiogroup" }); const paint = () => box.replaceChildren(...opts.map(([v, l]) => h("button", { type: "button", role: "radio", "aria-checked": String(get() === v), class: get() === v ? "on" : "", onclick: () => { set(v); paint(); draw(); } }, l))); paint(); return box; };
  const colour = (label, key) => { const i = h("input", { type: "color", value: c[key] || "#111827" }); i.addEventListener("input", () => { c[key] = i.value; draw(); }); return h("label", { class: "ptd-col" }, i, h("span", null, label)); };
  const sw = (label, key) => { const i = h("input", { type: "checkbox", checked: !!c[key] }); i.addEventListener("change", () => { c[key] = i.checked; draw(); }); return h("label", { class: "check" }, i, " ", label); };
  const bgIn = h("input", { type: "color", value: c.bg || "#e0f2fe" }), bgOff = h("button", { class: "btn small ghost", type: "button", onclick: () => { c.bg = ""; draw(); } }, "No background");
  bgIn.addEventListener("input", () => { c.bg = bgIn.value; draw(); });
  const envRows = [["everyone", "Everyone"], ["research", "Research"], ["business", "Business"]].map(([e, l]) => h("div", { class: "ptd-env" }, h("b", null, l),
    h("small", null, "Accessory"), chips(ACCESSORIES, () => c.looks[e].acc || "none", (v) => { c.looks[e] = { ...c.looks[e], acc: v }; }),
    h("small", null, "Headwear"), chips(HATS, () => c.looks[e].hat || "none", (v) => { c.looks[e] = { ...c.looks[e], hat: v }; })));
  draw();
  return { cfg: c, el: h("div", { class: "ptd" }, prev,
    h("div", { class: "ptd-group" }, h("h4", null, "Shape and frame"), chips(SHAPES, () => c.shape, (v) => { c.shape = v; }), chips(RINGS, () => c.ring, (v) => { c.ring = v; }), h("div", { class: "row wrap" }, colour("Ring colour", "ringColor"), colour("Second colour", "ringColor2"))),
    h("div", { class: "ptd-group" }, h("h4", null, "Photo"), chips(TONES, () => c.tone, (v) => { c.tone = v; }), h("div", { class: "row wrap" }, h("label", { class: "ptd-col" }, bgIn, h("span", null, "Background")), bgOff), sw("Show a green “online” dot", "status")),
    h("div", { class: "ptd-group" }, h("h4", null, "Accessories and headwear"), ...envRows, h("div", { class: "row wrap" }, colour("Accessory colour", "accColor"), colour("Headwear colour", "hatColor"))),
    admin ? h("div", { class: "ptd-group" }, h("h4", null, "Who decides"), sw("Show Simrah's portrait in the header (off: the “S” mark)", "show"), sw("Let each person personalise their Simrah (Make it yours)", "allowUser")) : null) };
}
