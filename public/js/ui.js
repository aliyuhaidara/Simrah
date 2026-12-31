// Small UI toolkit: DOM builder (no innerHTML for user data), icons, safe Markdown, toast, modal, confetti, speech.
import { CAPTION, SITE, SLOGAN, liveBadge, slogan } from "./poweredBy.js";
import { keptScene, scene, sceneFor, still } from "./scenes.js";
export { keptScene, scene, sceneFor };
import { tidyMath } from "./mathText.js";
import { canSpeak, say, stop as stopVoice } from "./voice.js";
import { calm, growFrom, holdToConfirm } from "./craft.js";
import { clearNotices, notice, pullSheet } from "./fine.js";

// Let views pass arrays and conditional (null/false) children straight to append/replaceChildren.
for (const proto of [Element.prototype, DocumentFragment.prototype]) {
  for (const method of ["append", "prepend", "replaceChildren"]) {
    const original = proto[method];
    proto[method] = function (...nodes) {
      return original.apply(this, nodes.flat(Infinity).filter((n) => n != null && n !== false));
    };
  }
}

export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "style") for (const [p, val] of Object.entries(v)) p.startsWith("--") ? el.style.setProperty(p, val) : (el.style[p] = val);
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === "html") el.innerHTML = v; // only ever used with output of md() or trusted static strings
      else if (v === true) el.setAttribute(k, "");
      else el.setAttribute(k, v);
    }
  }
  append(el, children);
  return el;
}
function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

const ICONS = {
  scissors: "M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12", // v3.5
  // v2.96
  sign: "M3 17c3 0 4-10 7-10s-2 9 1 9 2-5 5-5 0 4 5 4M3 21h18", siren: "M6 18v-6a6 6 0 0 1 12 0v6M4 18h16v3H4zM12 2v1M4 5l1 1M20 5l-1 1",
  // v2.64
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  flask: "M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3M7 15h10",
  wallet: "M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2M16 14h2",
  receipt: "M5 3v18l2-1.5L9 21l2-1.5L13 21l2-1.5L17 21l2-1.5V3l-2 1.5L15 3l-2 1.5L11 3 9 4.5 7 3zM9 8h6M9 12h6M9 16h4",
  smile: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01",
  link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
  brain: "M9 3a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 1 5 3 3 0 0 0 4 3 3 3 0 0 0 3-2V5a2 2 0 0 0-3-2M15 3a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-1 5 3 3 0 0 1-4 3 3 3 0 0 1-3-2",
  sim: "M7 2h8l4 4v16H7zM10 12h6v6h-6z",
  // v2.51 player icons
  tv: "M3 7h18v12H3zM8 3l4 4 4-4",
  radio: "M4 9h16v11H4zM6 9l12-5M9 14.5a1.5 1.5 0 1 0 0 .01M14 13h4M14 16h4",
  music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  film: "M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4",
  repeat: "M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3",
  shuffle: "M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5",
  skipnext: "M5 4l10 8-10 8zM19 5v14",
  skipprev: "M19 20 9 12l10-8zM5 19V5",
  volume: "M11 5 6 9H3v6h3l5 4zm4.5 3.5a5 5 0 0 1 0 7",
  mute: "M11 5 6 9H3v6h3l5 4zM22 9l-6 6M16 9l6 6",
  pip: "M3 5h18v14H3zM12 12h7v5h-7z",
  captions: "M3 5h18v14H3zM10 10.5a2 2 0 1 0 0 3M17 10.5a2 2 0 1 0 0 3",
  folder: "M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z",
  save: "M5 3h11l3 3v15H5zM8 3v5h7V3M8 14h8v7H8z",
  undo: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  redo: "M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
  bold: "M7 4h6a4 4 0 0 1 0 8H7zM7 12h7a4 4 0 0 1 0 8H7z",
  italic: "M10 4h8M6 20h8M14 4 10 20",
  underline: "M6 4v7a6 6 0 0 0 12 0V4M5 21h14",
  listul: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  listol: "M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M4 14h2l-2 3h2",
  heading: "M6 4v16M18 4v16M6 12h12",
  // v1.24
  lantern: "M9 3h6M12 3v2M7 9a5 5 0 0 1 10 0v7a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3zM7 9h10M10 21h4M12 12v4",
  rings: "M14 14.5a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM20 14.5a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM7 6l2-3 2 3",
  code: "M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16",
  scroll: "M8 3h11a2 2 0 0 1 2 2v2h-4M8 3a2 2 0 0 0-2 2v12M8 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1h5M13 8h4M13 12h4",
  database: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  waveform: "M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M22 12h-1",
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  summary: "M4 5h11M4 9.5h11M4 14h7M4 18.5h5M18 11l-2.5 5h4L17 21",
  library: "M4 19.5V5a2 2 0 0 1 2-2h12v15H6a2 2 0 0 0-2 2zm0 0A2 2 0 0 0 6 22h12v-4M8 7h6",
  encyclopedia: "M3 5.5C6 4 9 4.2 12 6v14c-3-1.8-6-2-9-.5zM21 5.5C18 4 15 4.2 12 6v14c3-1.8 6-2 9-.5zM7 9h2M15 9h2M7 12h2M15 12h2",
  news: "M4 4h13a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2zM4 8h15M8 12h3v3H8zM14 12h2M14 15h2M8 18h8",
  map: "M3 6 8 3l8 3 5-3v15l-5 3-8-3-5 3zM8 3v15M16 6v15",
  cards: "M7 3h12a2 2 0 0 1 2 2v10M3 9a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  chart: "M4 20V10m6 10V4m6 16v-7m4 7H2",
  user: "M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  upload: "M12 16V4m0 0-5 5m5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3",
  camera: "M4 8a2 2 0 0 1 2-2h1.5l1.5-2h6l1.5 2H18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
  play: "M7 4v16l13-8z",
  bolt: "M13 2 4 14h7l-1 8 9-12h-7z",
  target: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20m0-4a6 6 0 1 0 0-12 6 6 0 0 0 0 12m0-4a2 2 0 1 0 0-4 2 2 0 0 0 0 4",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 6v6l4 2",
  chat: "M12 3.5c-4.7 0-8.5 3.3-8.5 7.5 0 2.2 1 4.1 2.7 5.5L5.5 20.5l3.9-1.9c.8.2 1.7.3 2.6.3 4.7 0 8.5-3.3 8.5-7.5S16.700 3.500 12 3.500zM8.500 11h.01M12 11h.01M15.500 11h.01",
  crescent: "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5M17 3l.7 1.6 1.6.7-1.6.7L17 7.6l-.7-1.6-1.6-.7 1.6-.7z",
  book: "M2 5a2 2 0 0 1 2-2h5a3 3 0 0 1 3 3v15a2 2 0 0 0-2-2H2zm20 0a2 2 0 0 0-2-2h-5a3 3 0 0 0-3 3v15a2 2 0 0 1 2-2h8z",
  back: "M15 18 9 12l6-6",
  next: "m9 18 6-6-6-6",
  up: "m18 15-6-6-6 6",
  store: "M3 9l1.5-5h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6",
  down: "m6 9 6 6 6-6",
  close: "M18 6 6 18M6 6l12 12",
  check: "M20 6 9 17l-5-5",
  checks: "M18 6 7 17l-5-5M22 10 13 19l-1-1",
  x: "M18 6 6 18M6 6l12 12",
  flame: "M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-6 6-6 10-1-1-2-2-2-4-1 2-1 4-1 6 0 4 3 7 7 7",
  star: "m12 3 2.7 5.6 6.3.9-4.5 4.4 1 6.1L12 17l-5.5 3 1-6.1L3 9.5l6.3-.9z",
  speaker: "M11 5 6 9H3v6h3l5 4zm4.5 3.5a5 5 0 0 1 0 7M18.4 6a9 9 0 0 1 0 12",
  stop: "M7 7h10v10H7z",
  pause: "M9 5v14M15 5v14",
  expand: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  shrink: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
  file: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zm0 0v6h6",
  trash: "M4 7h16M10 11v6M14 11v6M5 7l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M9 7V4h6v3",
  sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10",
  calendar: "M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12m10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  layout: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M9 4v16",
  refresh: "M21 12a9 9 0 1 1-3-6.7L21 8m0-5v5h-5",
  flag: "M4 22V4m0 0h13l-2 4 2 4H4",
  bookmark: "M6 3h12v18l-6-4-6 4z",
  calc: "M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2M8 6h8v4H8zM8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01",
  bulb: "M9 18h6m-5 3h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3",
  layers: "m12 2 10 5-10 5L2 7zm-10 10 10 5 10-5M2 17l10 5 10-5",
  mail: "M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zm0 1.5 8 5.5 8-5.5",
  lock: "M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM8 11V8a4 4 0 0 1 8 0v3",
  key: "M15 7a4 4 0 1 1-3.5 5.9L4 20.4V17h3v-2h2l1.6-1.6A4 4 0 0 1 15 7zm1 2h.01",
  eyeoff: "M3 3l18 18M10.6 6.2A9.8 9.8 0 0 1 12 6c5 0 8.5 4.5 9.5 6a14 14 0 0 1-3.3 3.6M6.5 7.7C4.4 9.2 3 11.2 2.5 12c1 1.5 4.5 6 9.5 6 1.5 0 2.8-.4 4-1M9.9 9.9a3 3 0 0 0 4.2 4.2",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9",
  share: "M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v14",
  pencil: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  puzzle: "M10 4a2 2 0 1 1 4 0v2h4a1 1 0 0 1 1 1v4h-2a2 2 0 1 0 0 4h2v4a1 1 0 0 1-1 1h-4v-2a2 2 0 1 0-4 0v2H6a1 1 0 0 1-1-1v-4h2a2 2 0 1 0 0-4H5V7a1 1 0 0 1 1-1h4z",
  globe: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20",
  compass: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20m4-14-2 6-6 2 2-6z",
  wand: "m15 4 5 5M3 21 16 8l-1-1L2 20zM18 2v3M20 4h-3",
  copy: "M9 9h11v11H9zM5 15V5a1 1 0 0 1 1-1h10",
  pill: "M10.5 20.5 3.5 13.5a4.95 4.95 0 0 1 7-7l7 7a4.95 4.95 0 0 1-7 7zM8.5 8.5l7 7",
  heart: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8",
  mic: "M12 15a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v7a3 3 0 0 0 3 3m7-3a7 7 0 0 1-14 0m7 7v3",
  wifi: "M5 12.6a10 10 0 0 1 14 0M8.5 16.1a5 5 0 0 1 7 0M2 8.8a15 15 0 0 1 20 0M12 20h.01",
  wifioff: "M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.7M19 12.9a10 10 0 0 0-2.3-1.6M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8a15 15 0 0 0-11.3-3.7M12 20h.01",
  download: "M12 4v12m0 0-5-5m5 5 5-5M4 20h16",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16m10 2-4.3-4.3",
  scan: "M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10",
  briefcase: "M4 8h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18",
  scale: "M12 3v18M7 21h10M5 7h14M8 4.5 12 3l4 1.5M5 7l-3 7a3 3 0 0 0 6 0L5 7zM19 7l-3 7a3 3 0 0 0 6 0l-3-7",
  award: "M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12M8.5 14 7 22l5-3 5 3-1.5-8",
  printer: "M7 9V4h10v5M7 18H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 14h10v6H7z",
  trend: "M3 17l6-6 4 4 8-8M15 7h6v6",
  image: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM3 16l5-5 4 4 3-3 6 6M15.5 9.5h.01",
  send: "M4 12 20 4l-6 16-3-7z",
  call: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z", // v2.86 calls
  videocam: "M23 7l-7 5 7 5zM3 5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
  micoff: "M2 2l20 20M9 9v3a3 3 0 0 0 5.1 2.1M15 9.3V5a3 3 0 0 0-5.9-.6M17 16.9A7 7 0 0 1 5 12M19 12a7 7 0 0 1-.1 1.2M12 19v3",
  videooff: "M2 2l20 20M10.7 5H14a2 2 0 0 1 2 2v3.3l1 1L23 7v10M16 16a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2",
  hangup: "M10.7 13.3a16 16 0 0 0 3.4 2.6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 3.1 4.2 2 2 0 0 1 5.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.9 9.9M22 2 2 22",
  flipcam: "M20 5h-3.2L15 3H9L7.2 5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zM9 13a3 3 0 0 1 5-2.2M15 13a3 3 0 0 1-5 2.2M14 9v2h-2M10 17v-2h2",
  block: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M5.6 5.6l12.8 12.8", // v2.83
  attach: "m21 11-8.6 8.6a5 5 0 0 1-7-7l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9", // v2.82
  paper: "M9 4h6v3H9zM7 5.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6.5a1 1 0 0 0-1-1h-1M9 12h6M9 16h4",
  saved: "M7 18a4 4 0 0 1-.7-7.9A6 6 0 0 1 18 9.5a4 4 0 0 1 .5 8.5zM9.5 13.5l2 2 3.5-3.5",
  laptop: "M5 5h14a1 1 0 0 1 1 1v9H4V6a1 1 0 0 1 1-1zM2 19h20M9 19l.5-1.5h5L15 19",
  phone: "M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18.5h2",
  apple: "M12 7c1.5-2 3.5-2 3.5-4-2 0-3.5 1.2-3.5 4zm0 0c-1-1-3-1.2-4.5 0-2 1.5-1.5 5 .2 7.5 1 1.5 2 2.5 3 2.5.8 0 1-.5 2-.5s1.2.5 2 .5c1 0 2-1 3-2.5.5-.8.8-1.5 1-2.2-2.2-.8-2.7-4 0-5.3-1.3-1.7-3.5-2-4.7-.5z",
  history: "M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5M12 7v5l3 2",
  bell: "M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0",
  crown: "M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5zM5 19h14",
  palette: "M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H17a4 4 0 0 0 4-4c0-4.4-4-8.2-9-8.2M7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01M17 11.5h.01",
  sliders: "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
  help: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01",
  lifebuoy: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20m0-6a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.9 4.9l4.3 4.3m5.6 5.6 4.3 4.3m0-14.2-4.3 4.3m-5.6 5.6-4.3 4.3",
  more: "M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2m7 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2M5 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2",
  cap: "M22 10 12 5 2 10l10 5zM6 12v5c3 2 9 2 12 0v-5M22 10v6",
  school: "M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6M12 10h.01",
  // Islamic books: an open book on its stand (a rehal), under a crescent and star.
  quran: "M12 11.2C10 9.9 7.3 9.5 4 9.9v7.9c3.3-.4 6 0 8 1.3 2-1.3 4.7-1.7 8-1.3V9.9c-3.3-.4-6 0-8 1.3v7.9M8.5 22l3.5-2.9 3.5 2.9M11.6 1.8a2.9 2.9 0 1 0 2.7 4.4 2.3 2.3 0 0 1-2.7-4.4M16.6 3.2h.01",
  mark: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 15l2.5 2.5L16 12",
  family: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  group: "M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M5 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M19 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M6 20v-1.5A4.5 4.5 0 0 1 10.5 14h3a4.5 4.5 0 0 1 4.5 4.5V20M2 18v-1a3 3 0 0 1 3-3h1M22 18v-1a3 3 0 0 0-3-3h-1",
  whatsapp: "M3 21l1.6-4.8A9 9 0 1 1 8 19.6zM9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2-1-1 1c-1.2-.6-2.3-1.6-2.9-2.9l1-1-1-2z",
  // v1.23 My Deen
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8",
  bed: "M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 12.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3",
  mosque: "M3 21h18M5 21v-7h14v7M6.5 14a5.5 5.5 0 0 1 11 0M12 5.5v3M12 5.5a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4M10 21v-3a2 2 0 0 1 4 0v3",
  userf: "M12 2a6 6 0 0 0-6 6v4a6 6 0 0 0 12 0V8a6 6 0 0 0-6-6M9.5 10.5a2.5 2.5 0 0 0 5 0M5 22a7 7 0 0 1 14 0",
  beads: "M12 4.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M6.8 6.6a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M17.2 6.6a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M4.5 11.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M19.5 11.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M6.8 16.4a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M17.2 16.4a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M12 18v4M10 22h4",
  kaaba: "M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10M4 10.5l8 4 8-4",
  hands: "M8 21v-5l-3.5-4.5V5a1 1 0 0 1 2 0v5.5M16 21v-5l3.5-4.5V5a1 1 0 0 0-2 0v5.5M6.5 10.5 10 14v7M17.5 10.5 14 14v7",
  coins: "M8 8a6 3 0 1 0 12 0 6 3 0 1 0-12 0M8 8v4c0 1.7 2.7 3 6 3s6-1.3 6-3V8M4 13c0 1.7 2.7 3 6 3M4 13v4c0 1.7 2.7 3 6 3 1.3 0 2.6-.2 3.6-.6",
  drop: "M12 2.7 6.3 9.6a7 7 0 1 0 11.4 0z",
  cube: "M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10",
  rocket: "M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2M14 4c3-2 6-2 6-2s0 3-2 6l-6 6-4-4zM9 12l-3-1 2-3h3M12 15l1 3 3-2v-3M15 8.5h.01",
  trophy: "M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8 21h8M9 18h6",
  card: "M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 10h20M6 15h4",
};

/* aliases and a few extra marks used by the Business screens */
ICONS.sparkles ??= ICONS.sparkle;
ICONS.fingerprint ??= "M12 11c0 3.5-.6 6.4-2 9M8.2 18.6c.9-2 1.3-4.6 1.3-7.6a2.5 2.5 0 0 1 5 0c0 1.7-.1 3.4-.4 5M13.6 19.8l-.4 1.2M5.4 16.2c.5-1.500.7-3.200.7-5.200a5.900 5.900 0 0 1 9.300-4.800M17.800 9.600c.1.500.1.900.1 1.400 0 2.800-.2 5.200-.8 7.400M3.200 9.900A9 9 0 0 1 16.300 3.200M20.800 8.800c.2.700.200 1.500.200 2.200 0 1-.050 2-.150 3"; // v3.6
ICONS.box ??= ICONS.cube;
ICONS.pen ??= ICONS.pencil;
ICONS.calculator ??= ICONS.calc;
ICONS.grid ??= "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z";
ICONS.building = ICONS.building || "M4 21V5l8-3 8 3v16M9 21v-5h6v5M8 9h2M14 9h2M8 13h2M14 13h2";
// v2.64 Simrah Next
ICONS.cloud ??= "M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.3 12.5 3.5 3.5 0 0 0 6.5 19z";
ICONS.info ??= "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20m0-6v-5m0-3h.01";
ICONS.ticket ??= "M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4zM13 6v2m0 3v2m0 3v2";
ICONS.flask ??= "M9 3h6M10 3v6L4.5 19a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 9V3M7.5 15h9";
ICONS.edit ??= "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4";
ICONS.quote ??= "M6 17h3l2-4V7H5v6h3M15 17h3l2-4V7h-6v6h3";
ICONS.list ??= "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01";
// v2.21 share hub destinations
ICONS.link ??= "M10 14a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7M14 10a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.7-1.7";
ICONS.telegram ??= "M21.5 4.5 2.8 11.7c-.9.4-.9 1.6.1 1.9l4.6 1.4 1.8 5.5c.2.7 1.1.9 1.6.4l2.6-2.5 4.7 3.5c.6.4 1.4.1 1.6-.6L22.9 5.8c.2-.9-.6-1.6-1.4-1.3zM7.5 15 18 8l-8.2 8.4";
ICONS.xbrand ??= "M4 4l16 16M20 4 4 20M4 4h4.5L20 20h-4.5z";
ICONS.facebook ??= "M15 3h-2.5A4.5 4.5 0 0 0 8 7.5V10H5.5v3.5H8V21h3.5v-7.5H15l.5-3.5h-4V7.8c0-.7.5-1.3 1.3-1.3H15z";
ICONS.message ??= "M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8 10h.01M12 10h.01M16 10h.01";
// v2.22 Studio, the app switcher and the lab bench
ICONS.video ??= "M3 7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM17 10l4-2.5v9L17 14";
// v2.38 word-processor icons (drawn, so every phone shows them; some fonts lack the old symbols)
Object.assign(ICONS, {
  fmtBold: "M6 4h8a4 4 0 0 1 0 8H6zM6 12h9a4 4 0 0 1 0 8H6z", fmtItalic: "M19 4h-9M14 20H5M15 4 9 20", fmtUnderline: "M6 4v6a6 6 0 0 0 12 0V4M4 20h16", fmtStrike: "M16 4H9a3 3 0 0 0-2.83 4M14 12a4 4 0 0 1 0 8H6M4 12h16",
  alignLeft: "M21 6H3M15 12H3M17 18H3", alignCenter: "M21 6H3M17 12H7M19 18H5", alignRight: "M21 6H3M21 12H9M21 18H7", alignJustify: "M3 6h18M3 12h18M3 18h18",
  listBullet: "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01", listNumber: "M10 6h11M10 12h11M10 18h11M4 4h1v5M4 9h2M6 19H4c0-1 2-2 2-3.2S4.8 14 4 14.5",
  indentMore: "M3 8l4 4-4 4M21 12H11M21 6H11M21 18H11", indentLess: "M7 8l-4 4 4 4M21 12H11M21 6H11M21 18H11", undo: "M3 7v6h6M21 17a9 9 0 0 0-15-6.7L3 13", redo: "M21 7v6h-6M3 17a9 9 0 0 1 15-6.7L21 13",
  link2: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7", table: "M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18", hrule: "M3 12h18M7 8h10M7 16h10",
  textColor: "M5 20l7-16 7 16M8 13h8", highlighter: "M9 11l-6 6v3h9l3-3M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4", textStyle: "M4 7V4h16v3M9 20h6M12 4v16", eraser: "M7 21h10M5 13l6-6 8 8-6 6H9z",
  pageBreak: "M4 4v5h16V4M4 20v-5h16v5M2 12h3M9 12h2M15 12h2M19 12h3", keyboardHide: "M3 6h18v10H3zM7 10h.01M11 10h.01M15 10h.01M8 13h8M12 19l-2-2M12 19l2-2", menuGrid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
});
ICONS.apps ??="M5 5h.01M12 5h.01M19 5h.01M5 12h.01M12 12h.01M19 12h.01M5 19h.01M12 19h.01M19 19h.01";
ICONS.studio ??= "M12 3l2.2 4.6 5 .7-3.6 3.5.9 5L12 14.4 7.5 16.8l.9-5L4.8 8.3l5-.7zM5 21h14";
ICONS.zoomin ??= "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16m10 2-4.3-4.3M11 8v6M8 11h6";
ICONS.zoomout ??= "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16m10 2-4.3-4.3M8 11h6";
ICONS.repeat ??= "M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3";
ICONS.skipnext ??= "M5 4l10 8-10 8zM19 5v14";
ICONS.skipprev ??= "M19 20 9 12l10-8zM5 19V5";
ICONS.folder ??= "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z";
ICONS.microscope ??= "M6 18h8M3 22h18M14 22a7 7 0 1 0 0-14h-1M9 14h2M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2zM12 6V3a1 1 0 0 0-1-1h-2a1 1 0 0 0-1 1v3";
ICONS.atom ??= "M12 12h.01M20.2 20.2c2-2-.5-7.8-5.6-12.8S3.8 1.8 1.8 3.8s.5 7.8 5.6 12.8 10.8 5.6 12.8 3.6zM15.7 15.7c5-5.1 7.6-10.6 5.6-12.6s-7.5.5-12.6 5.6-7.6 10.6-5.6 12.6 7.5-.5 12.6-5.6z";
ICONS.columns ??="M4 4h16v16H4zM12 4v16";
// v2.30 research journey, Medical Desk and plans
ICONS.users ??= "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8";
ICONS.alert ??= "M12 3 2 21h20zM12 10v5M12 18h.01";
ICONS.stethoscope ??= "M5 3v5a5 5 0 0 0 10 0V3M5 3h2M13 3h2M10 13v3a5 5 0 0 0 10 0v-2M20 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4";
ICONS.clipboard ??= "M9 4h6v3H9zM9 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-3M8 12h8M8 16h5";
ICONS.activity ??= "M3 12h4l3 8 4-16 3 8h4";
ICONS.droplet ??= "M12 3s7 7.5 7 12a7 7 0 0 1-14 0c0-4.5 7-12 7-12z";
ICONS.move ??= "M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3";
ICONS.route ??= "M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M6 15V9a4 4 0 0 1 4-4h6M18 9v6a4 4 0 0 1-4 4H8";
ICONS.font ??="M4 20 10 4h1l6 16M6.5 14h8M17 20h4M19 11v9";
// v2.41 Simrah Chat
ICONS.thumb ??= "M7 10v11M15 5.9 14 10h5.8a2 2 0 0 1 1.9 2.6l-2.3 8a2 2 0 0 1-1.9 1.4H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9z";
ICONS.arrowDown ??= "M12 5v14M5 12l7 7 7-7";
ICONS.panel ??= "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 3v18M5.5 8h1M5.5 11h1";
ICONS.compose ??= "M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M18.4 3.6a2 2 0 0 1 2.9 2.9L12.6 15.2 9 16l.8-3.6z";
ICONS.dots ??= "M12 4.6a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zM12 10.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zM12 17a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z";
ICONS.zap ??= "M13 2 3 14h9l-1 8 10-12h-9z";
ICONS.cross ??= "M10 2h4v6h6v4h-6v10h-4V12H4V8h6z"; // v2.92 My Faith
ICONS.church ??= "M12 2v5M10 4h4M6 11l6-4 6 4M8 10v11M16 10v11M3 21h18M8 14 3 17v4M16 14l5 3v4M10.5 21v-4a1.5 1.5 0 0 1 3 0v4";
ICONS.dove ??= "M3 11c4 0 6-2 7-6 1 3 3 4 5 4 1-2 3-3 5-2l1.500 1-2 1.500c0 5-4 8.500-9 8.500l-4 3 .5-4C5 16 3.500 14 3 11z";
ICONS.pray ??= "M12 3 8 10v6l-4 2v3h6l2-3 2 3h6v-3l-4-2v-6zM12 3v15";
ICONS.leaf ??= "M5 21c0-10 5-16 15-17 0 11-5 15-13 14M5 21l7-9";
ICONS.seed ??= "M12 21v-9M12 12c0-4-3-6-8-6 0 5 3 7 8 6zM12 10c0-4 3-6 8-6 0 5-3 7-8 6z";
ICONS.ring ??= "M12 9a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM9 3h6l1.500 2.500L12 9 7.500 5.500z";
ICONS.hash ??= "M4 9h16M4 15h16M10 3 8 21M16 3l-2 18";
export function icon(name, cls = "") {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  if (cls) svg.setAttribute("class", cls);
  const p = document.createElementNS(ns, "path");
  p.setAttribute("d", ICONS[name] || ICONS.star);
  svg.append(p);
  return svg;
}

/** The logo with the name beside it. The last word of the name is the big one ("Learn with" over "Simrah"). */
export function brand(name, { href = "/", cls = "" } = {}) {
  const m = /^(.*)\s+(\S+)$/.exec(String(name || "").trim());
  return h("a", { href, class: "brand " + cls, "data-link": "", "aria-label": name },
    brandMark(), h("span", { class: "brand-name" }, m ? [h("small", null, m[1]), h("b", null, m[2])] : h("b", null, name)));
}

export function brandMark(cls = "brand-mark") {
  const img = document.createElement("img");
  img.src = "/brand/portrait-circle-160.png?v=6"; // v2.45.1 Simrah's portrait in a circular frame
  img.alt = "";
  img.setAttribute("aria-hidden", "true");
  img.className = cls;
  return img;
}

/* ---------- Markdown (safe subset) ---------- */
export function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
function inline(s) {
  return s
    // Links: only web, email, phone and in-app addresses (input is already HTML-escaped, so no quotes can break out).
    .replace(/\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:|tel:|\/)[^\s)]+)\)/g, (_, t, u) => `<a href="${u}"${u.startsWith("/") ? "" : ' target="_blank" rel="noopener"'}>${t}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])\*(\S(?:[^*\n]*\S)?)\*(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>") // not "2 * 3 * 4"
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/==([^=]+)==/g, "<mark>$1</mark>");
}
/** Renders a safe Markdown subset. All input is HTML-escaped first, so output contains only our tags. */
export function md(src) {
  // v1.65.3 maths typed as x^2, sqrt(…) or LaTeX shows as x², √(…) (see mathText.js), line by line.
  const lines = escapeHtml(String(src ?? "").replace(/\r/g, "").split("\n").map(tidyMath).join("\n")).split("\n");
  const out = [];
  let list = null;
  let para = [];
  const flushPara = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) out.push(`<${list.type}>${list.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${list.type}>`);
    list = null;
  };
  let code = null; // lines inside a ``` block (maths working, code): kept exactly as written
  let codeLang = ""; // the fence's language, for styling (e.g. the coder theme's bar)
  let table = null;
  const flushTable = () => {
    if (table) {
      const rows = table.filter((r) => !/^\|?[\s:|-]+\|?$/.test(r)).map((r) => r.replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim())));
      if (rows.length) out.push(`<div class="md-table"><table><thead><tr>${rows[0].map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
    }
    table = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    let m;
    if ((m = /^\s*```([\w+#-]*)/.exec(line))) {
      if (code) { out.push(`<pre><code${codeLang ? ` class="language-${codeLang}"` : ""}>${code.join("\n")}</code></pre>`); code = null; codeLang = ""; }
      else { flushPara(); flushList(); flushTable(); code = []; codeLang = m[1] || ""; }
      continue;
    }
    if (code) { code.push(raw); continue; }
    if (/^\s*\|.*\|\s*$/.test(line)) { flushPara(); flushList(); (table ??= []).push(line.trim()); continue; }
    flushTable();
    if (!line.trim()) { flushPara(); flushList(); continue; }
    if ((m = /^#{1,4}\s+(.*)$/.exec(line))) { flushPara(); flushList(); out.push(`<h3>${inline(m[1])}</h3>`); continue; }
    if ((m = /^\s*[-*•]\s+(.*)$/.exec(line))) { flushPara(); if (list?.type !== "ul") { flushList(); list = { type: "ul", items: [] }; } list.items.push(m[1]); continue; }
    if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(line))) { flushPara(); if (list?.type !== "ol") { flushList(); list = { type: "ol", items: [] }; } list.items.push(m[1]); continue; }
    if ((m = /^&gt;\s?(.*)$/.exec(line))) { flushPara(); flushList(); out.push(`<blockquote>${inline(m[1])}</blockquote>`); continue; }
    if (list && /^\s{2,}\S/.test(raw)) { list.items[list.items.length - 1] += " " + line.trim(); continue; }
    flushList();
    para.push(line.trim());
  }
  if (code) out.push(`<pre><code${codeLang ? ` class="language-${codeLang}"` : ""}>${code.join("\n")}</code></pre>`);
  flushTable();
  flushPara();
  flushList();
  return out.join("").replace(/<\/blockquote><blockquote>/g, "<br>");
}
export const mdEl = (src, cls = "prose") => h("div", { class: cls, html: md(src) });
/** Inline-only Markdown (for questions and options). */
export const mdInline = (src) => h("span", { html: inline(escapeHtml(tidyMath(src))).replace(/\n/g, "<br>") });

/* ---------- feedback ---------- */
/** A short message at the foot of the screen (fine.js). `opts.act`: { label, run } adds a button, for example to undo. */
export function toast(msg, kind = "", opts) {
  const el = document.getElementById("toast"); if (el) notice(el, msg, kind, opts);
}
export const isPro = () => document.documentElement.dataset.role === "professional";
/** Points were taken out in 1.5 (they read as a game to university students and professionals). Kept as no-ops. */
export const xpWord = () => "";
export function xpToast() {}

/*
 * v2.21 every dialog (modal and sheet) behaves the same, robustly:
 *  - focus moves into the dialog and goes back to what opened it when it closes
 *  - Tab and Shift+Tab stay inside it; Escape closes only the top-most dialog
 *  - the page behind doesn't scroll while a dialog is open (counted, so stacked dialogs unlock once)
 *  - on a phone it rises as a bottom sheet with a grab handle (makeover.css)
 */
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),summary';
let openDialogs = 0;
const dialogStack = [];
// v2.97 everything open over the page, newest last. The phone's Back button closes the top one instead of leaving the page.
const layers = [];
export function layerOpened(close) { const x = { close }; layers.push(x); return () => { const i = layers.indexOf(x); if (i >= 0) layers.splice(i, 1); }; }
export function closeTopLayer() { const x = layers[layers.length - 1]; if (!x) return false; x.close(null); const i = layers.indexOf(x); if (i >= 0) layers.splice(i, 1); return true; }
// The control that was last used, so focus can go back to it even when it was disabled (and lost focus) while the
// dialog was being prepared.
let lastControl = null;
const noteControl = (e) => { const c = e.target?.closest?.(FOCUSABLE); if (c && !c.closest(".modal-back")) lastControl = c; };
document.addEventListener("pointerdown", noteControl, true);
document.addEventListener("focusin", noteControl, true);
function dialogOpened(back, close) {
  const active = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  const opener = active || lastControl;
  openDialogs++;
  dialogStack.push(back);
  const leave = layerOpened(close);
  document.documentElement.classList.add("dialog-open");
  const dialog = back.querySelector('[role="dialog"]');
  // v2.99 on a computer the dialog grows out of the control that opened it
  if (dialog && !calm() && matchMedia("(min-width: 700px)").matches && growFrom(dialog)) dialog.classList.add("cx-grow");
  if (dialog && !dialog.querySelector(".modal-grip")) dialog.prepend(h("span", { class: "modal-grip", "aria-hidden": "true" }));
  if (dialog) pullSheet(dialog, ".modal-grip, .modal-head", () => close(null), { veil: back }); // v3.6 on a phone it is pulled down to close
  const trap = (e) => {
    if (dialogStack[dialogStack.length - 1] !== back) return;
    if (e.key === "Escape") { e.stopPropagation(); close(null); return; }
    if (e.key !== "Tab" || !dialog) return;
    const items = [...dialog.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    else if (!dialog.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener("keydown", trap, true);
  setTimeout(() => {
    if (!back.isConnected || dialog?.contains(document.activeElement)) return;
    // A touch screen gets the Close button (no keyboard popping up over the sheet); a computer the first control.
    const touch = matchMedia("(pointer: coarse)").matches;
    const closeBtn = dialog?.querySelector('button.icon-btn[aria-label="Close"]');
    const target = dialog?.querySelector("[autofocus]") || (touch ? closeBtn : dialog?.querySelector(`.modal-body ${FOCUSABLE}`)) || closeBtn || dialog;
    if (target === dialog) dialog?.setAttribute("tabindex", "-1");
    target?.focus({ preventScroll: true });
  });
  return () => {
    leave();
    document.removeEventListener("keydown", trap, true);
    const i = dialogStack.indexOf(back);
    if (i >= 0) dialogStack.splice(i, 1);
    openDialogs = Math.max(0, openDialogs - 1);
    if (!openDialogs) document.documentElement.classList.remove("dialog-open");
    // The opener may still be disabled for a moment (its own finally runs next), so focus it on the next frame.
    if (opener?.isConnected) setTimeout(() => { try { if (!document.querySelector(".modal-back")) opener.focus({ preventScroll: true }); } catch { /* fine */ } }, 0);
  };
}

export function modal(title, body, actions = []) {
  return new Promise((resolve) => {
    let closed = false, release = () => {};
    const close = (v) => {
      if (closed) return;
      closed = true;
      back.remove();
      release();
      resolve(v);
    };
    const onKey = () => {};
    const back = h("div", { class: "modal-back", onclick: (e) => e.target === back && close(null) },
      h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": title },
        h("div", { class: "row between" }, h("h3", null, title), h("button", { class: "icon-btn", "aria-label": "Close", onclick: () => close(null) }, icon("close"))),
        body,
        actions.length ? h("div", { class: "row wrap", style: { marginTop: "16px", justifyContent: "flex-end" } }, actions.map((a) => { const b = h("button", { class: "btn " + (a.class || ""), type: "button", "aria-describedby": a.hold ? "cx-hold-note" : null, onclick: a.hold ? null : () => close(a.value) }, a.label); return a.hold ? holdToConfirm(b, () => close(a.value)) : b; }),
          actions.some((a) => a.hold) ? h("p", { class: "cx-hold-note", id: "cx-hold-note" }, actions.find((a) => a.hold).note || "Press and hold the button until it fills.") : null) : null,
      ),
    );
    document.body.append(back);
    void onKey;
    release = dialogOpened(back, close);
  });
}
/** Asks for a new course name and saves it. Resolves with the new name, or null when nothing changed. */
export async function renameCourse(p) {
  const input = h("input", { class: "input", value: p.title, maxlength: 100, "aria-label": "Course name", enterkeyhint: "done" });
  const pending = modal("Rename course", h("div", null, h("label", { class: "field" }, h("span", null, "Course name"), input)),
    [{ label: "Cancel", class: "ghost", value: null }, { label: "Save", value: "save" }]);
  setTimeout(() => { input.focus(); input.select(); }, 30);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.closest(".modal")?.querySelector(".btn:not(.ghost)")?.click(); });
  if ((await pending) !== "save") return null;
  const title = input.value.trim();
  if (!title || title === p.title) return null;
  const { api } = await import("./api.js");
  try {
    await api.patch(`/api/packs/${p.id}`, { title });
    toast("Course renamed");
    return title;
  } catch (e) {
    toast(e.message);
    return null;
  }
}
/**
 * A dialog that builds its own buttons: build(done) returns the content and calls done(value) to close.
 * Resolves with that value, or null when it is dismissed.
 */
export function sheet(title, build, { cls = "" } = {}) {
  return new Promise((resolve) => {
    let closed = false, release = () => {};
    const close = (v) => {
      if (closed) return;
      closed = true;
      back.remove();
      release();
      resolve(v);
    };
    clearNotices(); // an old message must not cover the sheet
    let content;
    try { content = build(close); }
    catch (e) { console.error("[sheet]", e); content = h("p", { class: "muted" }, "This couldn't be opened. Please try again."); }
    const back = h("div", { class: "modal-back", onclick: (e) => e.target === back && close(null) },
      h("div", { class: "modal " + cls, role: "dialog", "aria-modal": "true", "aria-label": title },
        h("div", { class: "row between modal-head" }, h("h3", null, title), h("button", { class: "icon-btn", type: "button", "aria-label": "Close", onclick: () => close(null) }, icon("close"))),
        h("div", { class: "modal-body" }, content)));
    document.body.append(back);
    release = dialogOpened(back, close);
  });
}

/**
 * The Haidar IT Solutions credit, shown wherever the app introduces itself. v3.1 one badge: he mends the three lights of
 * the H, it lights up, and "Powered by", the name and the slogan light up under it, over and over. It stands still when
 * less motion was asked for. Both colourings are in the page; app.css shows the one that suits what is behind it.
 */
export function productOf(_company, { cls = "", size = 256 } = {}) {
  const pic = (dark) => h("img", { class: dark ? "po-badge po-dark" : "po-badge", src: liveBadge({ dark, still: still() }), alt: "", width: 1075, height: slogan() === SLOGAN ? 1090 : 984, loading: "lazy", decoding: "async" });
  return h("a", { class: `product-of badge ${size >= 256 ? "po-big " : ""}${cls}`, href: `https://${SITE}`, target: "_blank", rel: "noopener", "aria-label": `${CAPTION}. ${slogan()}` },
    pic(false), pic(true), slogan() === SLOGAN ? null : h("em", null, slogan()));
}

/**
 * Asks before something happens. `danger`: true makes the button red. v2.99 "hold" is for what can't be undone or reaches
 * everyone: red, and it has to be held down. "send" is the same hold in the usual colour, for money leaving a wallet.
 */
export const confirmDialog = (title, text, ok = "Yes", danger = false) => {
  const own = typeof danger === "object" && danger, hold = !!own || danger === "hold" || danger === "send"; // own: { label, note } in the person's language
  return modal(title, h("p", null, text), [{ label: own?.cancel || "Cancel", class: "ghost", value: false }, { label: own?.label || (hold ? `Hold to ${ok[0].toLowerCase()}${ok.slice(1)}` : ok), class: danger && danger !== "send" ? "danger" : "", value: true, hold, note: own?.note }]);
};

/** v2.99 The grey shape of what is on its way: "page" (a heading, a panel and rows), "list" or "card". craft.js hands it over. */
export function skeleton(kind = "list", { rows = 3, height = 150, label = "Loading" } = {}) {
  const bone = (cls, i = 0, style) => h("div", { class: `skeleton ${cls}`, style: { "--i": i, ...style } });
  const row = (i) => h("div", { class: "skel-row" }, bone("", i), bone("skel-line", i), bone("skel-line short", i));
  return h("div", { class: `skel skel-${kind}`, role: "status", "aria-label": label },
    kind === "page" ? bone("skel-title") : null, kind !== "list" ? bone("skel-hero", 1, { height: `${height}px` }) : null, kind !== "card" ? Array.from({ length: rows }, (_, i) => row(i + 2)) : null);
}

export function confetti() {
  // Kept for school learners only (and a finished payment): to university students and professionals it read as a game.
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || (document.documentElement.dataset.role !== "secondary" && !confetti.always)) return;
  const c = h("canvas", { class: "confetti" });
  document.body.append(c);
  const ctx = c.getContext("2d");
  const W = (c.width = innerWidth * devicePixelRatio), H = (c.height = innerHeight * devicePixelRatio);
  const colors = ["#0879b9", "#edab72", "#08a6ad", "#062a4a", "#16c9c2"];
  const parts = Array.from({ length: 140 }, () => ({ x: W / 2, y: H * 0.35, vx: (Math.random() - 0.5) * 22 * devicePixelRatio, vy: (Math.random() * -18 - 6) * devicePixelRatio, s: (4 + Math.random() * 6) * devicePixelRatio, c: colors[(Math.random() * colors.length) | 0], r: Math.random() * 6 }));
  let t = 0;
  const step = () => {
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.vy += 0.6 * devicePixelRatio; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.r += 0.2;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
    }
    if (++t < 110) requestAnimationFrame(step);
    else c.remove();
  };
  requestAnimationFrame(step);
}

/* ---------- read aloud ---------- */
// v1.22: one voice for the whole app (public/js/voice.js): the natural voice when it is on, otherwise the phone's best.
export function speak(text, onEnd, opts = {}) {
  if (!canSpeak()) return toast("Read-aloud isn't available in this browser."), false;
  say(text, opts).then((done) => { if (done) onEnd?.(); });
  return true;
}
export function stopSpeaking() {
  stopVoice();
}

/* ---------- formatting ---------- */
export const plural = (n, w, p = w + "s") => `${n} ${n === 1 ? w : p}`;
export function fmtBytes(b) {
  return b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";
}
export function ring(pct, label, cls = "", color) {
  return h("div", { class: "ring " + cls, style: { "--p": Math.max(0, Math.min(100, pct)), ...(color ? { "--c": color } : {}) }, role: "img", "aria-label": `${Math.round(pct)}%` }, h("span", null, label ?? `${Math.round(pct)}%`));
}
export function bar(pct, cls = "") {
  const i = h("i");
  requestAnimationFrame(() => (i.style.width = Math.max(0, Math.min(100, pct)) + "%"));
  return h("div", { class: "bar " + cls, role: "progressbar", "aria-valuenow": Math.round(pct), "aria-valuemin": 0, "aria-valuemax": 100 }, i);
}
export const MASTERY_LABEL = { new: "New", learning: "Learning", familiar: "Familiar", mastered: "Mastered" };
export const masteryChip = (level) => h("span", { class: `mastery m-${level}` }, MASTERY_LABEL[level]);

/** Round profile picture, or the user's initials when there is none. */
export function avatar(user, size = 36) {
  const el = document.createElement("span");
  el.className = "avatar";
  el.style.setProperty("--s", size + "px");
  const initials = (user?.name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  if (user?.avatarUrl) {
    const img = document.createElement("img");
    img.src = user.avatarUrl;
    img.alt = "";
    img.addEventListener("error", () => { img.remove(); el.textContent = initials; });
    el.append(img);
  } else {
    el.textContent = initials;
  }
  return el;
}

/** Centre-crop to a 256 px square JPEG data URL (≈15–30 KB). */
export async function squarePhoto(file, px = 256) {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, px, px);
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, px, px);
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** Simrah's round photo (the study companion). */
export function companionFace(size = 40, cls = "") {
  const img = document.createElement("img");
  img.src = size > 120 ? "/brand/companion-512.jpg?v=6" : size > 56 ? "/brand/companion-256.jpg?v=6" : "/brand/companion-128.jpg?v=6";
  img.alt = "";
  img.width = img.height = size;
  img.className = "companion-face " + cls;
  img.style.setProperty("--s", size + "px");
  return img;
}

// v2.90.3 When the on-screen keyboard opens, sheets and dialogs shrink to the part of the screen that is still visible
// (it used to slide over the lower half of a sheet, hiding the results of a search), and the field being typed in stays in view.
if (typeof window !== "undefined" && window.visualViewport) {
  const vv = window.visualViewport, root = document.documentElement;
  let raf = 0, wasOpen = false;
  const fit = () => {
    raf = 0;
    const open = vv.scale <= 1.01 && vv.height < window.innerHeight - 90; // a pinch-zoomed page is not a keyboard
    if (open) { root.style.setProperty("--vvh", `${Math.round(vv.height)}px`); root.style.setProperty("--vvt", `${Math.round(vv.offsetTop)}px`); }
    else { root.style.removeProperty("--vvh"); root.style.removeProperty("--vvt"); }
    root.classList.toggle("kb-open", open);
    if (open && !wasOpen) { const el = document.activeElement; if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) el.scrollIntoView({ block: "nearest" }); }
    wasOpen = open;
  };
  const queue = () => { if (!raf) raf = requestAnimationFrame(fit); };
  vv.addEventListener("resize", queue); vv.addEventListener("scroll", queue);
}
