// v1.34 the administrator's stylesheet and word changes (Administration → Customise), applied on every phone.
// Opening any page with ?safe=1 leaves both out for this tab (to get back in if a stylesheet hides something);
// ?safe=0 brings them back.
const SAFE = "lws-safe";
let words = [];
let re = null;
let map = new Map();
let observer = null;

export function safeMode() {
  try {
    const q = new URLSearchParams(location.search).get("safe");
    if (q === "1") sessionStorage.setItem(SAFE, "1");
    if (q === "0") sessionStorage.removeItem(SAFE);
    return sessionStorage.getItem(SAFE) === "1";
  } catch { return false; }
}

function setCss(version) {
  let link = document.getElementById("custom-css");
  if (!version) { link?.remove(); return; }
  const href = `/custom.css?v=${version}`;
  if (link?.getAttribute("href") === href) return;
  if (!link) { link = document.createElement("link"); link.id = "custom-css"; link.rel = "stylesheet"; document.head.append(link); }
  link.href = href;
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "CODE", "PRE", "SELECT", "OPTION"]);
function fix(node) {
  const p = node.parentElement;
  if (!p || SKIP.has(p.tagName) || p.isContentEditable || p.closest("[data-norename]")) return;
  const t = node.nodeValue;
  if (!t || t.length < 2) return;
  re.lastIndex = 0;
  if (!re.test(t)) return;
  re.lastIndex = 0;
  const next = t.replace(re, swap);
  if (next !== t) node.nodeValue = next;
}
function walk(root) {
  if (!re || !root) return;
  if (root.nodeType === 3) return fix(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) fix(n);
  // Buttons' and fields' own words that aren't text: placeholders, labels for screen readers, titles.
  for (const el of root.querySelectorAll?.("[placeholder],[aria-label],[title]") || []) {
    if (el.closest("[data-norename]")) continue;
    for (const a of ["placeholder", "aria-label", "title"]) {
      const v = el.getAttribute(a);
      if (!v) continue;
      re.lastIndex = 0;
      const next = v.replace(re, swap);
      if (next !== v) el.setAttribute(a, next);
    }
  }
}

let exact = new Map();
const swap = (m) => (exact.has(m) ? exact.get(m) : map.has(m.toLowerCase()) ? map.get(m.toLowerCase()) : m);
function setWords(list) {
  words = Array.isArray(list) ? list.filter((w) => w?.from) : [];
  observer?.disconnect();
  observer = null;
  if (!words.length) { re = null; return; }
  map = new Map();
  exact = new Map();
  for (const w of words) (w.caseSensitive ? exact.set(w.from, w.to) : map.set(w.from.toLowerCase(), w.to));
  // Whole words only, longest first, so "Quick Solve" wins over "Solve". Matching ignores case; a phrase marked
  // "exact case" only changes when the case matches too (see swap).
  const all = [...new Set(words.map((w) => w.from))].sort((a, b) => b.length - a.length);
  re = new RegExp(all.map((x) => `(?<![\\p{L}\\p{N}])${esc(x)}(?![\\p{L}\\p{N}])`).join("|"), "giu");
  walk(document.body);
  observer = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "characterData") fix(m.target);
      else for (const n of m.addedNodes) walk(n);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
}

let navNames = {};
/** The name an administrator gave a menu tab (Customise → Menus), or the app's own. */
export const navLabel = (id, label) => navNames[id] || label;
const DISMISS = "lws-banner";
function setBanner(b) {
  document.getElementById("custom-banner")?.remove();
  if (!b?.text) return;
  const key = b.text + "|" + (b.href || "");
  try { if (b.dismissible !== false && localStorage.getItem(DISMISS) === key) return; } catch { /* private window */ }
  const bar = document.createElement("div");
  bar.id = "custom-banner";
  bar.className = "custom-banner " + (b.tone || "info");
  bar.setAttribute("role", "status");
  bar.dataset.norename = "";
  const text = document.createElement("span");
  text.textContent = b.text;
  bar.append(text);
  if (b.href) {
    const a = document.createElement("a");
    a.href = b.href; a.textContent = b.label || "Learn more";
    if (/^https?:/i.test(b.href) && !b.href.startsWith(location.origin)) { a.target = "_blank"; a.rel = "noopener noreferrer"; } else a.setAttribute("data-link", "");
    bar.append(a);
  }
  if (b.dismissible !== false) {
    const x = document.createElement("button");
    x.type = "button"; x.setAttribute("aria-label", "Dismiss"); x.textContent = "×";
    x.addEventListener("click", () => { try { localStorage.setItem(DISMISS, key); } catch { /* ignore */ } bar.remove(); });
    bar.append(x);
  }
  document.body.prepend(bar);
}
/** Called with /api/config's `custom`: { css: version, words: [{ from, to, caseSensitive }] }. */
export function applyCustom(custom = {}) {
  if (safeMode()) { setCss(""); setWords([]); navNames = {}; setBanner(null); return; }
  navNames = custom?.nav?.rename || {};
  setBanner(custom?.banner);
  setCss(custom?.css || "");
  setWords(custom?.words || []);
}
/** Tries a stylesheet on this phone only, before it is saved (Customise → Try it here). */
let preview = null;
export function previewCss(css) {
  try {
    if (!preview) { preview = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, preview]; }
    preview.replaceSync(css || "");
    return true;
  } catch { return false; }
}
