import { createHash } from "node:crypto";
import { getSetting, putSetting } from "./settings.js";

/*
 * v1.34 Customise the app without touching code (Administration → Customise):
 *   css   – the administrator's own stylesheet, served at /custom.css after the app's own, so it can change any colour,
 *           size or spacing. Opening the app with ?safe=1 leaves it (and the word changes) out, in case it breaks a screen.
 *   words – change what the app calls things ("Quick Solve" → "Snap & Solve"): every place that exact phrase appears
 *           in the app's screens, for everyone. Text people type is never changed.
 */
const MAX_CSS = 60_000;
const MAX_WORDS = 80;
const clip = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");

const HEX = /^#[0-9a-fA-F]{6}$/;
const FONTS = {
  system: 'Inter, ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", ui-serif, serif',
  rounded: 'ui-rounded, "Nunito", "Segoe UI", system-ui, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  arabic: '"Noto Naskh Arabic", "Amiri", "Segoe UI", system-ui, sans-serif',
};
export const FONT_KEYS = Object.keys(FONTS);
const TONES_OK = ["info", "success", "warning"];
/** Tabs along the menus an administrator may hide, rename or move (ids are the t-<id> classes in the menu). */
export const NAV_IDS = ["home", "library", "reads", "encyclopedia", "school", "ijmb", "career", "helpers", "law", "games", "translate", "identify", "chef", "newlife", "buildlab", "news", "records", "focus", "deen"];
const never = new Set(["solve"]);
const cleanColors = (o = {}) => Object.fromEntries(["primary", "accent", "bg", "surface", "text"].filter((k) => HEX.test(o?.[k] || "")).map((k) => [k, o[k].toLowerCase()]));
const cleanBrand = (b = {}) => ({ name: clip(b.name, 40).trim(), tagline: clip(b.tagline, 120).trim(), footer: clip(b.footer, 200).trim() });
const cleanTheme = (t = {}) => ({
  light: cleanColors(t.light), dark: cleanColors(t.dark),
  font: FONT_KEYS.includes(t.font) ? t.font : "system",
  radius: Math.max(0, Math.min(32, Math.round(Number(t.radius ?? 20)))), scale: Math.max(90, Math.min(125, Math.round(Number(t.scale ?? 100)))),
});
const cleanNav = (n = {}) => ({
  hide: (Array.isArray(n.hide) ? n.hide : []).filter((x) => NAV_IDS.includes(x) && !never.has(x)),
  rename: Object.fromEntries(Object.entries(n.rename && typeof n.rename === "object" ? n.rename : {}).filter(([k, v]) => NAV_IDS.includes(k) && clip(v, 30).trim()).map(([k, v]) => [k, clip(v, 30).trim()])),
  order: (Array.isArray(n.order) ? n.order : []).filter((x, i, a) => NAV_IDS.includes(x) && a.indexOf(x) === i),
});
const cleanBanner = (b = {}) => {
  let href = clip(b.href, 300).trim();
  if (href && !/^(https?:\/\/|\/)/.test(href)) href = "https://" + href;
  const d = (v) => (typeof v === "string" && v && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : "");
  return { on: !!b.on, text: clip(b.text, 240).trim(), href, label: clip(b.label, 40).trim(), tone: TONES_OK.includes(b.tone) ? b.tone : "info", from: d(b.from), until: d(b.until), dismissible: b.dismissible !== false };
};
/** The stylesheet the theme, menus and size settings generate: served first, so the administrator's own CSS wins. */
export function generatedCss(c = getCustom()) {
  const out = [];
  const vars = (o) => Object.entries(o).map(([k, v]) => ({ primary: `--primary:${v};--primary-2:${v}`, accent: `--accent:${v}`, bg: `--bg:${v}`, surface: `--surface:${v}`, text: `--text:${v}` })[k]).filter(Boolean).join(";");
  const l = vars(c.theme.light), d = vars(c.theme.dark);
  if (l) out.push(`:root{${l}}`);
  if (d) out.push(`:root[data-theme="dark"]{${d}}`);
  if (c.theme.font !== "system") out.push(`:root{--font:${FONTS[c.theme.font]}}`);
  if (c.theme.radius !== 20) out.push(`:root{--radius:${c.theme.radius}px;--radius-sm:${Math.round(c.theme.radius * 0.6)}px}`);
  if (c.theme.scale !== 100) out.push(`html{font-size:${c.theme.scale}%}`);
  for (const id of c.nav.hide) out.push(`.nav .t-${id},.tabbar .t-${id}{display:none!important}`);
  c.nav.order.forEach((id, i) => out.push(`.nav .t-${id}{order:${i + 1}}`));
  return out.join("\n");
}
export function getCustom() {
  const s = getSetting("customize", {}) || {};
  const css = clip(s.css, MAX_CSS);
  const words = (Array.isArray(s.words) ? s.words : []).map((w) => ({ from: clip(w?.from, 80).trim(), to: clip(w?.to, 80).trim(), caseSensitive: !!w?.caseSensitive })).filter((w) => w.from.length >= 2).slice(0, MAX_WORDS);
  return { css, words, on: s.on !== false, updatedAt: s.updatedAt || null, brand: cleanBrand(s.brand), theme: cleanTheme(s.theme), nav: cleanNav(s.nav), banner: cleanBanner(s.banner) };
}
/** A stylesheet can't break out of itself into the page: no closing style tags, no @import of other sites. */
export function checkCss(css) {
  const t = String(css || "");
  if (t.length > MAX_CSS) throw new Error(`That stylesheet is too long (${MAX_CSS.toLocaleString()} characters at most).`);
  if (/<\/?\s*(style|script)/i.test(t)) throw new Error("Write plain CSS only (no <style> or <script> tags).");
  if (/@import/i.test(t)) throw new Error("@import isn't allowed: paste the rules themselves.");
  if (/expression\s*\(|javascript:/i.test(t)) throw new Error("That stylesheet has script in it, which isn't allowed.");
  let depth = 0;
  for (const ch of t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, "")) {
    if (ch === "{") depth++;
    else if (ch === "}" && --depth < 0) break;
  }
  if (depth !== 0) throw new Error("The braces { } don't match up. Check the last rule you wrote.");
  return t;
}
export function saveCustom(input = {}) {
  const c = getCustom();
  if (input.css !== undefined) c.css = checkCss(input.css);
  if (input.words !== undefined) {
    if (!Array.isArray(input.words)) throw new Error("Word changes must be a list.");
    const seen = new Set();
    c.words = [];
    for (const w of input.words) {
      const from = clip(w?.from, 80).trim(), to = clip(w?.to, 80).trim();
      if (!from && !to) continue;
      if (from.length < 2) throw new Error("Each word change needs the words to change (2 letters at least).");
      const key = w?.caseSensitive ? from : from.toLowerCase();
      if (seen.has(key)) throw new Error(`"${from}" is in the list twice.`);
      seen.add(key);
      c.words.push({ from, to, caseSensitive: !!w?.caseSensitive });
    }
    if (c.words.length > MAX_WORDS) throw new Error(`${MAX_WORDS} word changes at most.`);
  }
  if (input.brand !== undefined) c.brand = cleanBrand(input.brand);
  if (input.theme !== undefined) c.theme = cleanTheme(input.theme);
  if (input.nav !== undefined) c.nav = cleanNav(input.nav);
  if (input.banner !== undefined) {
    c.banner = cleanBanner(input.banner);
    if (c.banner.on && !c.banner.text) throw new Error("Write the announcement, or switch it off.");
  }
  if (input.on !== undefined) c.on = !!input.on;
  c.updatedAt = new Date().toISOString();
  putSetting("customize", c);
  return getCustom();
}
export const fullCss = (c = getCustom()) => [generatedCss(c), c.css].filter(Boolean).join("\n\n");
/** Everything an administrator customised, as one file they can keep, move to another site, or restore. */
export const exportCustom = () => { const c = getCustom(); return { kind: "simrah-customise", version: 1, exportedAt: new Date().toISOString(), css: c.css, words: c.words, brand: c.brand, theme: c.theme, nav: c.nav, banner: c.banner }; };
export function importCustom(file) {
  if (!file || file.kind !== "simrah-customise") throw new Error("That isn't a Simrah customise file.");
  return saveCustom({ css: file.css ?? "", words: file.words ?? [], brand: file.brand, theme: file.theme, nav: file.nav, banner: file.banner });
}
const live = (b) => b.on && b.text && (!b.from || Date.parse(b.from) <= Date.now()) && (!b.until || Date.parse(b.until) > Date.now());
export const cssVersion = (css = fullCss()) => (css ? createHash("sha1").update(css).digest("hex").slice(0, 10) : "");
/** What every phone needs to know (in /api/config). */
export function customForClient() {
  const c = getCustom();
  const base = { brand: c.brand, banner: live(c.banner) ? c.banner : null };
  if (!c.on) return { css: "", words: [], nav: { rename: {} }, ...base, banner: null };
  return { css: cssVersion(fullCss(c)), words: c.words.filter((w) => w.to !== w.from), nav: { rename: c.nav.rename }, ...base };
}
