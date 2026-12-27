// Make it yours: colour skins, wallpapers, layout styles, fonts and text size.
//
// A learner's choices live in localStorage on the device (so the app looks right the moment it opens) and, apart from
// a wallpaper photo, in their account (profile.look), so the look follows them to another phone. The administrator
// can set the look that new visitors start with. This file has no imports and no side effects, so the server can
// reuse the lists and `cleanLook` to validate what a client sends.

export const SKINS = [
  { id: "ocean", name: "Ocean", c1: "#0879b9", c2: "#062a4a", a: "#edab72", d: "#3db4e8" },
  { id: "forest", name: "Forest", c1: "#0f8a5f", c2: "#064e3b", a: "#e8b04a", d: "#34d399" },
  { id: "sunset", name: "Sunset", c1: "#d9480f", c2: "#7c2d12", a: "#f59e0b", d: "#fb923c" },
  { id: "rose", name: "Rose", c1: "#d6336c", c2: "#7d1a3d", a: "#f4a261", d: "#f783ac" },
  { id: "royal", name: "Royal", c1: "#6741d9", c2: "#2e1a6e", a: "#f2b84b", d: "#a78bfa" },
  { id: "lagoon", name: "Lagoon", c1: "#0891b2", c2: "#164e63", a: "#f472b6", d: "#22d3ee" },
  { id: "sand", name: "Sand", c1: "#a16207", c2: "#451a03", a: "#0d9488", d: "#fbbf24" },
  { id: "graphite", name: "Graphite", c1: "#374151", c2: "#111827", a: "#f59e0b", d: "#9ca3af" },
];
export const WALLS = [
  { id: "none", name: "Plain" },
  { id: "aurora", name: "Aurora" },
  { id: "dots", name: "Dots" },
  { id: "grid", name: "Grid" },
  { id: "stripes", name: "Stripes" },
  { id: "stars", name: "Stars" },
  { id: "photo", name: "My photo" },
];
export const OPTIONS = {
  corners: [["sharp", "Sharp"], ["soft", "Soft"], ["round", "Round"]],
  cards: [["solid", "Solid"], ["outline", "Outline"], ["glass", "Glass"]],
  density: [["cozy", "Cozy"], ["compact", "Compact"]],
  text: [["small", "Small"], ["normal", "Normal"], ["large", "Large"], ["xl", "Extra large"]],
  font: [["default", "Standard"], ["friendly", "Friendly"], ["classic", "Classic"], ["easy", "Easy reading"]],
  lite: [["auto", "Auto"], ["on", "On"], ["off", "Off"]],
};
export const STYLES = [
  { id: "soft", name: "Soft", note: "Rounded and friendly", corners: "soft", cards: "solid", density: "cozy", font: "default" },
  { id: "sharp", name: "Sharp", note: "Square and tidy", corners: "sharp", cards: "outline", density: "compact", font: "default" },
  { id: "glass", name: "Glass", note: "Frosted cards on a wallpaper", corners: "round", cards: "glass", density: "cozy", font: "friendly" },
  { id: "paper", name: "Paper", note: "A classic reading feel", corners: "soft", cards: "outline", density: "cozy", font: "classic" },
];
export const SCRIMS = [[25, "Clear"], [55, "Soft"], [78, "Strong"]];
export const DEFAULT_LOOK = { skin: "ocean", wall: "none", corners: "soft", cards: "solid", density: "cozy", text: "normal", font: "default", lite: "auto", scrim: 55, c1: "", a: "", at: 0 };

const HEX = /^#[0-9a-f]{6}$/i;
const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);

/** Keeps only known, valid fields: whatever the client (or an old version) stored, the result is safe to apply. */
export function cleanLook(input = {}) {
  const i = input && typeof input === "object" ? input : {};
  const out = { ...DEFAULT_LOOK };
  out.skin = i.skin === "custom" ? "custom" : oneOf(i.skin, SKINS.map((s) => s.id), "ocean");
  out.wall = oneOf(i.wall, WALLS.map((w) => w.id), "none");
  for (const k of ["corners", "cards", "density", "text", "font", "lite"]) out[k] = oneOf(i[k], OPTIONS[k].map(([v]) => v), DEFAULT_LOOK[k]);
  out.scrim = Math.max(10, Math.min(90, Math.round(Number(i.scrim)) || DEFAULT_LOOK.scrim));
  out.c1 = HEX.test(i.c1 || "") ? i.c1.toLowerCase() : "";
  out.a = HEX.test(i.a || "") ? i.a.toLowerCase() : "";
  if (out.skin === "custom" && !out.c1) out.skin = "ocean";
  out.at = Number.isFinite(Number(i.at)) ? Math.max(0, Math.floor(Number(i.at))) : 0;
  return out;
}

// ---- colour helpers (for "your own colour": keep buttons readable whatever was picked) ----
const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const hex = (c) => "#" + c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, k) => v + (y[k] - v) * t)); };
const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** The skin's four working colours. */
export function skinColours(look) {
  if (look.skin === "custom" && look.c1) {
    let c1 = look.c1;
    for (let n = 0; n < 12 && lum(c1) > 0.2; n++) c1 = mix(c1, "#000000", 0.12); // white text must stay readable on it
    let d = look.c1;
    for (let n = 0; n < 12 && lum(d) < 0.28; n++) d = mix(d, "#ffffff", 0.12); // and dark text on the dark-mode colour
    return { c1, c2: mix(c1, "#03111f", 0.62), a: look.a || "#edab72", d };
  }
  const s = SKINS.find((x) => x.id === look.skin) || SKINS[0];
  return { c1: s.c1, c2: s.c2, a: s.a, d: s.d };
}

// ---- state ----
const KEY = "look", PHOTO = "look-photo";
let look = { ...DEFAULT_LOOK };
let photo = "";
let saveHook = null;
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del: (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
const readLocal = () => { try { const s = JSON.parse(store.get(KEY) || "null"); return s ? cleanLook(s) : null; } catch { return null; } };

export const getLook = () => ({ ...look });
export const hasPhoto = () => !!photo;
export const photoUrl = () => photo;
/** The look is saved to the account through this (set by the app once it is signed in). */
export const onLookSaved = (fn) => { saveHook = fn; };

let applied = "";
let wallEl = null, blobUrl = "";
const toBlobUrl = (dataUrl) => {
  try {
    const bin = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
  } catch { return ""; }
};
/** The photo wallpaper lives in one small fixed element of its own (not in a CSS variable that every element inherits). */
function paintPhoto(on, scrim) {
  if (!on) { wallEl?.remove(); wallEl = null; return; }
  if (!wallEl) {
    wallEl = document.createElement("div");
    wallEl.id = "wall-photo"; wallEl.setAttribute("aria-hidden", "true");
    document.body.prepend(wallEl);
  }
  if (!blobUrl) blobUrl = toBlobUrl(photo);
  if (wallEl.dataset.src !== blobUrl) { wallEl.style.backgroundImage = `url("${blobUrl}")`; wallEl.dataset.src = blobUrl; }
  wallEl.style.setProperty("--scrim", String(scrim / 100));
}

/** Puts the look on the page: attributes the stylesheet reacts to, plus the skin's colours. Does nothing if nothing changed. */
export function applyLook(l = look) {
  const wall = l.wall === "photo" && !photo ? "none" : l.wall;
  const sig = JSON.stringify([l, wall, photo.length, document.body ? 1 : 0]);
  if (sig === applied) return;
  applied = sig;
  const root = document.documentElement;
  const flag = (name, value, plain) => { if (value && value !== plain) { if (root.dataset[name] !== value) root.dataset[name] = value; } else if (name in root.dataset) delete root.dataset[name]; };
  const colours = skinColours(l);
  const skinned = l.skin !== "ocean";
  flag("skin", skinned ? l.skin : "", "");
  const set = (k, v) => { if (v) { if (root.style.getPropertyValue(k) !== v) root.style.setProperty(k, v); } else if (root.style.getPropertyValue(k)) root.style.removeProperty(k); };
  set("--sk-1", skinned ? colours.c1 : ""); set("--sk-2", skinned ? colours.c2 : ""); set("--sk-a", skinned ? colours.a : ""); set("--sk-1d", skinned ? colours.d : "");
  flag("wall", wall, "none");
  root.style.removeProperty("--wall-img"); root.style.removeProperty("--wall-scrim");
  if (document.body) paintPhoto(wall === "photo", l.scrim);
  else document.addEventListener("DOMContentLoaded", () => { applied = ""; applyLook(); }, { once: true });
  const slow = (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
  flag("lite", l.lite === "on" || (l.lite === "auto" && slow) ? "on" : "", ""); flag("smooth", l.lite === "on" ? "on" : "", ""); // v3.1 chosen by the person, not by Auto
  flag("corners", l.corners, "soft"); flag("cards", l.cards, "solid"); flag("density", l.density, "cozy"); flag("text", l.text, "normal"); flag("font", l.font, "default");
  window.dispatchEvent(new Event("themechange")); // the phone's status bar follows
}

/** Changes some of the look, applies it at once and saves it (here, and later to the account). */
export function setLook(patch) {
  look = cleanLook({ ...look, ...patch, at: Date.now() });
  store.set(KEY, JSON.stringify(look));
  applyLook();
  saveHook?.(look);
  return getLook();
}
export function resetLook() {
  look = cleanLook({ at: Date.now() });
  store.set(KEY, JSON.stringify(look));
  store.del(PHOTO); photo = ""; dropBlob();
  applyLook();
  saveHook?.(look);
  return getLook();
}

/**
 * Start-up: the device's own choice wins; otherwise the account's; otherwise whatever the administrator picked as
 * the starting look. The account's choice also wins when it is newer than the device's (made on another phone).
 */
export function startLook({ account = null, defaults = null } = {}) {
  const stored = store.get(PHOTO) || "";
  if (stored !== photo) { photo = stored; dropBlob(); if (photo.length > 450_000) shrinkStored(); }
  const local = readLocal();
  const remote = account ? cleanLook(account) : null;
  const base = defaults ? cleanLook({ skin: defaults.skin, wall: defaults.wall === "photo" ? "none" : defaults.wall, corners: defaults.corners, cards: defaults.cards, density: defaults.density, font: defaults.font }) : { ...DEFAULT_LOOK };
  if (remote && (!local || remote.at > local.at)) { look = remote; store.set(KEY, JSON.stringify(look)); }
  else if (local) look = local;
  else look = base;
  applyLook();
}

// ---- wallpaper photo (kept on this device only) ----
function dropBlob() { if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = ""; applied = ""; if (wallEl) delete wallEl.dataset.src; }
/** Photos saved by v1.1.0/1.1.1 were large; make them lighter once, in the background. */
async function shrinkStored() {
  try {
    const blob = await (await fetch(photo)).blob();
    const bmp = await createImageBitmap(blob);
    const k = Math.min(1, 960 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/jpeg", 0.62);
    if (url.length < photo.length && store.set(PHOTO, url)) { photo = url; dropBlob(); applyLook(); }
  } catch { /* keep the photo as it is */ }
}
export async function setPhoto(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 960 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
  canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
  let url = canvas.toDataURL("image/jpeg", 0.62);
  if (url.length > 400_000) url = canvas.toDataURL("image/jpeg", 0.45);
  if (!store.set(PHOTO, url)) throw new Error("This device couldn't keep that photo. Try a smaller one.");
  photo = url; dropBlob();
  return setLook({ wall: "photo" });
}
export function clearPhoto() {
  store.del(PHOTO); photo = ""; dropBlob();
  return setLook({ wall: look.wall === "photo" ? "none" : look.wall });
}

// ---- light / dark (kept as before: its own switch) ----
/** What was chosen: "light", "dark" or "auto". */
export const getMode = () => { try { const v = localStorage.getItem("theme"); return v === "dark" || v === "auto" ? v : "light"; } catch { return document.documentElement.dataset.theme || "light"; } };
/**
 * v2.96 the page only ever wears "dark" or nothing. "auto" is worked out here from the phone's own setting, so every
 * stylesheet's dark rules apply on every page, and it follows the phone when that changes at sunset.
 */
const night = globalThis.matchMedia?.("(prefers-color-scheme: dark)"); // the server reads this file too, and has no screen
export function wearMode(v = getMode()) {
  const root = document.documentElement;
  if (v === "dark" || (v === "auto" && night?.matches)) root.dataset.theme = "dark"; else delete root.dataset.theme;
  root.style.colorScheme = root.dataset.theme === "dark" ? "dark" : "light";
}
night?.addEventListener?.("change", () => { if (getMode() === "auto") { wearMode("auto"); window.dispatchEvent(new Event("themechange")); } });
export function setMode(v) {
  wearMode(v);
  try { v === "light" ? localStorage.removeItem("theme") : localStorage.setItem("theme", v); } catch { /* ignore */ }
  window.dispatchEvent(new Event("themechange"));
}
