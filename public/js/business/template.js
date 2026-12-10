// v2.29 Your own template, kept exactly as it is. Simrah finds the empty places where your details belong (by looking
// at the picture when the AI can see images, otherwise by measuring the template's blank areas on this device),
// shows you where each detail will appear, and writes them in, each sized to fit its place. The template itself is
// never painted over, recoloured or moved.
import { loadImage } from './export.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, Number(v) || 0));
const parseJson = (t) => { const m = String(t || "").match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch { return null; } };

/** What each item needs room for: [key, label]. `body` is the area documents and letters are written into. */
export const SPOTS = {
  letterhead: [["body", "Your letter text"], ["signature", "Signature, name and title"]],
  card: [["person", "Your name"], ["role", "Your title"], ["phone", "Phone"], ["email", "Email"], ["website", "Website"], ["address", "Address"]],
  invoice: [["body", "Invoice: customer, items, totals and signature"]],
  receipt: [["body", "Receipt: customer, items, amount paid and signature"]],
  quote: [["body", "Quotation: customer, items, totals and signature"]],
  flyer: [["headline", "Headline"], ["subhead", "Offer"], ["cta", "Call to action"], ["footer", "Contact"]],
  social: [["headline", "Headline"], ["subhead", "Message"], ["cta", "Call to action"], ["footer", "Contact"]],
};

/** The largest blank rectangle of the template (fractions of the page), from a small copy of the picture. */
export async function blankArea(dataUrl) {
  const im = await loadImage(dataUrl), W = 96, H = Math.max(24, Math.round(96 * im.height / im.width));
  const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data, counts = new Map();
  for (let i = 0; i < d.length; i += 4) { const k = `${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`; counts.set(k, (counts.get(k) || 0) + 1); }
  const bg = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0].split(",").map((v) => Number(v) * 16 + 8);
  const blank = []; for (let y = 0; y < H; y++) { const row = []; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; row.push(Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) < 42 ? 1 : 0); } blank.push(row); }
  // Largest all-blank rectangle (histogram method).
  const hgt = new Array(W).fill(0); let best = { area: 0, x: 0, y: 0, w: W, h: H };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) hgt[x] = blank[y][x] ? hgt[x] + 1 : 0;
    const st = [];
    for (let x = 0; x <= W; x++) {
      const hh = x < W ? hgt[x] : 0; let start = x;
      while (st.length && st[st.length - 1][1] >= hh) { const [sx, sh] = st.pop(); const area = sh * (x - sx); if (area > best.area) best = { area, x: sx, y: y - sh + 1, w: x - sx, h: sh }; start = sx; }
      st.push([start, hh]);
    }
  }
  const pad = 1;
  let x = clamp((best.x + pad) / W), y = clamp((best.y + pad) / H), w = clamp((best.w - pad * 2) / W), h = clamp((best.h - pad * 2) / H);
  // Text never runs to the paper's edge: keep page margins when the empty space is the full width or height.
  if (w > .9) { x = Math.max(x, .065); w = Math.min(w, .935 - x); }
  if (h > .9) { y = Math.max(y, .05); h = Math.min(h, .95 - y); } else { y += .012; h = Math.max(.05, h - .03); }
  return { x, y, w, h, bg: `rgb(${bg.join(",")})`, dark: (bg[0] * .299 + bg[1] * .587 + bg[2] * .114) < 120 };
}

/** Default places inside a blank area, when Simrah can't see the picture. */
function defaultSpots(item, area) {
  const keys = SPOTS[item] || [], { x, y, w, h } = area, z = [];
  if (keys.length === 1) return [{ key: keys[0][0], label: keys[0][1], x, y, w, h }];
  if (item === "letterhead") return [{ key: "body", label: keys[0][1], x, y, w, h: h * .78 }, { key: "signature", label: keys[1][1], x, y: y + h * .8, w: w * .5, h: h * .18 }];
  const weights = item === "card" ? [1.4, .9, .8, .8, .8, .8] : [2.4, 1.3, .9, .8];
  const total = weights.slice(0, keys.length).reduce((a, b) => a + b, 0); let cy = y;
  keys.forEach(([key, label], i) => { const hh = h * weights[i] / total; z.push({ key, label, x, y: cy, w, h: hh * .9, align: item === "card" ? "left" : "center" }); cy += hh; });
  return z;
}

/** Where each detail goes on this template: Simrah's reading of the picture, or the measured blank area. */
export async function findSpots(api, item, dataUrl, name) {
  const keys = SPOTS[item] || [], area = await blankArea(dataUrl).catch(() => ({ x: .08, y: .25, w: .84, h: .6, dark: false }));
  let spots = null, seen = false;
  try {
    const prompt = `Return ONLY one JSON object. This is a ${name} template a business uploaded; it must NOT be changed. Find the EMPTY places on it where these details should be written: ${keys.map(([k, l]) => `${k} (${l})`).join(", ")}. Skip any detail already printed on the template. JSON: {"spots":[{"key":"one of ${keys.map((k) => k[0]).join("|")}","x":0.0,"y":0.0,"w":0.0,"h":0.0,"align":"left|center|right","color":"#hex text colour that reads well there"}]}. x, y, w, h are fractions of the picture's width and height (0 to 1), the top-left corner and size of each empty place.`;
    const r = await api.request("/business/ai/creative", { method: "POST", body: { purpose: "brand-review", prompt, image: dataUrl }, timeout: 90000 });
    const j = parseJson(r.text);
    spots = (j?.spots || []).filter((s) => keys.some((k) => k[0] === s.key) && clamp(s.w) > .04 && clamp(s.h) > .015).map((s) => ({ key: s.key, label: keys.find((k) => k[0] === s.key)[1], x: clamp(s.x), y: clamp(s.y), w: Math.min(clamp(s.w), 1 - clamp(s.x)), h: Math.min(clamp(s.h), 1 - clamp(s.y)), align: ["left", "center", "right"].includes(s.align) ? s.align : "left", color: /^#[0-9a-f]{6}$/i.test(s.color || "") ? s.color : "" }));
    seen = spots.length > 0;
  } catch { /* no AI, or it can't see pictures: measure instead */ }
  if (!spots?.length) spots = defaultSpots(item, area);
  for (const s of spots) if (!s.color) s.color = area.dark ? "#ffffff" : "#10212b";
  return { spots, seen, area };
}

/** v2.30 Starting places without asking the AI: the measured blank area, divided for this item. */
export async function startSpots(item, dataUrl) {
  const area = await blankArea(dataUrl).catch(() => ({ x: .08, y: .25, w: .84, h: .6, dark: false }));
  const spots = defaultSpots(item, area);
  for (const s of spots) s.color = area.dark ? "#ffffff" : "#10212b";
  return { spots, area };
}

const TONES = ["#2563eb", "#d97706", "#059669", "#db2777", "#7c3aed", "#0891b2"];
/**
 * v2.30 Place the details yourself: the template, unchanged, with a box for each detail. Drag a box to move it, drag
 * its corner to resize it; pick a box to set its alignment and text colour, remove it, or add a detail back.
 * `h` and `icon` come from the page; `onChange(spots)` runs after every change. W×H is the shape the template is
 * drawn at (A4 for documents and letterheads), so the boxes line up exactly with the finished design.
 */
export function placeEditor({ h, icon }, dataUrl, item, spots, { W = 1240, H = 1754, onChange } = {}) {
  const keys = SPOTS[item] || [];
  let list = spots.map((s) => ({ ...s })), sel = list[0]?.key || null;
  const stage = h("div", { class: "tpl-stage", style: { aspectRatio: `${W} / ${H}` } }, h("img", { src: dataUrl, alt: "Your template", draggable: "false" }));
  const side = h("div", { class: "tpl-side" });
  const changed = () => onChange?.(list.map((s) => ({ ...s })));
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  function drawBoxes() {
    stage.querySelectorAll(".tpl-box").forEach((b) => b.remove());
    list.forEach((s, i) => {
      const col = TONES[keys.findIndex((k) => k[0] === s.key) % TONES.length] || TONES[i % TONES.length];
      const handle = h("i", { class: "tpl-rs", "aria-hidden": "true" });
      const box = h("div", { class: "tpl-box" + (s.key === sel ? " on" : ""), style: { left: `${s.x * 100}%`, top: `${s.y * 100}%`, width: `${s.w * 100}%`, height: `${s.h * 100}%`, "--c": col }, tabindex: "0", role: "button", "aria-label": `${s.label}: drag to move, drag the corner to resize, arrow keys to nudge` },
        h("span", { class: "tpl-lab" }, s.label), handle);
      let start = null;
      const down = (mode) => (e) => {
        e.preventDefault(); e.stopPropagation(); sel = s.key; drawSide();
        stage.querySelectorAll(".tpl-box").forEach((b) => b.classList.toggle("on", b === box));
        const r = stage.getBoundingClientRect(); start = { mode, px: e.clientX, py: e.clientY, x: s.x, y: s.y, w: s.w, h: s.h, rw: r.width, rh: r.height };
        box.setPointerCapture(e.pointerId);
      };
      box.addEventListener("pointerdown", down("move"));
      handle.addEventListener("pointerdown", down("size"));
      box.addEventListener("pointermove", (e) => {
        if (!start) return;
        const dx = (e.clientX - start.px) / start.rw, dy = (e.clientY - start.py) / start.rh;
        if (start.mode === "move") { s.x = clamp01(Math.min(start.x + dx, 1 - s.w)); s.y = clamp01(Math.min(start.y + dy, 1 - s.h)); }
        else { s.w = Math.max(.04, Math.min(start.w + dx, 1 - s.x)); s.h = Math.max(.02, Math.min(start.h + dy, 1 - s.y)); }
        Object.assign(box.style, { left: `${s.x * 100}%`, top: `${s.y * 100}%`, width: `${s.w * 100}%`, height: `${s.h * 100}%` });
      });
      const up = () => { if (start) { start = null; changed(); } };
      box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up);
      box.addEventListener("keydown", (e) => {
        const step = e.shiftKey ? .02 : .005, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (!mv) return; e.preventDefault();
        if (e.altKey) { s.w = Math.max(.04, Math.min(s.w + mv[0], 1 - s.x)); s.h = Math.max(.02, Math.min(s.h + mv[1], 1 - s.y)); }
        else { s.x = clamp01(Math.min(s.x + mv[0], 1 - s.w)); s.y = clamp01(Math.min(s.y + mv[1], 1 - s.h)); }
        Object.assign(box.style, { left: `${s.x * 100}%`, top: `${s.y * 100}%`, width: `${s.w * 100}%`, height: `${s.h * 100}%` }); changed();
      });
      stage.append(box);
    });
  }
  function drawSide() {
    const cur = list.find((s) => s.key === sel);
    const missing = keys.filter(([k]) => !list.some((s) => s.key === k));
    side.replaceChildren(
      h("div", { class: "tpl-chips" }, ...list.map((s) => h("button", { type: "button", class: "tpl-chip" + (s.key === sel ? " on" : ""), onclick: () => { sel = s.key; drawSide(); drawBoxes(); } }, s.label))),
      cur ? h("div", { class: "tpl-props" },
        h("div", { class: "tpl-row" }, h("span", null, "Align"), ...["left", "center", "right"].map((a) => h("button", { type: "button", class: "tpl-mini" + ((cur.align || "left") === a ? " on" : ""), "aria-label": `Align ${a}`, onclick: () => { cur.align = a; drawSide(); changed(); } }, a === "left" ? "Left" : a === "center" ? "Centre" : "Right"))),
        h("label", { class: "tpl-row" }, h("span", null, "Text colour"), h("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(cur.color || "") ? cur.color : "#10212b", oninput: (e) => { cur.color = e.target.value; }, onchange: () => changed() })),
        h("button", { type: "button", class: "tpl-mini bad", onclick: () => { list = list.filter((s) => s !== cur); sel = list[0]?.key || null; drawSide(); drawBoxes(); changed(); } }, icon("trash"), " Leave this detail out")) : null,
      missing.length ? h("div", { class: "tpl-row wrap" }, h("span", null, "Add back"), ...missing.map(([k, l]) => h("button", { type: "button", class: "tpl-mini", onclick: () => { list.push({ key: k, label: l, x: .1, y: .4, w: .5, h: k === "body" ? .3 : .06, align: "left", color: list[0]?.color || "#10212b" }); sel = k; drawSide(); drawBoxes(); changed(); } }, icon("plus"), ` ${l}`))) : null);
  }
  drawBoxes(); drawSide();
  return h("div", { class: "tpl-ed" }, stage, side, h("p", { class: "tpl-help" }, "Drag a box to move it and drag its corner to resize it. On a keyboard: arrow keys move the chosen box, Alt + arrows resize it."));
}

/** The template with dashed boxes and labels showing where each detail will appear (a preview only). */
export async function guides(dataUrl, spots, W = 1240, H = 1754) {
  const im = await loadImage(dataUrl), c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
  g.drawImage(im, 0, 0, W, H);
  const tones = ["#2563eb", "#d97706", "#059669", "#db2777", "#7c3aed", "#0891b2"];
  spots.forEach((s, i) => {
    const x = s.x * W, y = s.y * H, w = s.w * W, h = s.h * H, col = tones[i % tones.length];
    g.save(); g.fillStyle = col + "22"; g.fillRect(x, y, w, h); g.setLineDash([12, 8]); g.lineWidth = Math.max(2, W / 400); g.strokeStyle = col; g.strokeRect(x, y, w, h); g.restore();
    const fs = Math.max(14, Math.min(30, W / 42)); g.font = `bold ${fs}px Arial, sans-serif`; const tw = g.measureText(s.label).width + 16;
    g.fillStyle = col; g.fillRect(x, Math.max(0, y - fs - 10), Math.min(tw, W - x), fs + 10); g.fillStyle = "#fff"; g.textBaseline = "top"; g.fillText(s.label, x + 8, Math.max(0, y - fs - 10) + 5, w + 200);
  });
  return c;
}

/** Writes text into a place, as large as fits (wrapping onto more lines when that helps). */
export function fitText(g, text, s, W, H, { family = "Arial, Helvetica, sans-serif", weight = "600", max = 120 } = {}) {
  text = String(text || "").trim(); if (!text) return;
  const x = s.x * W, y = s.y * H, w = s.w * W, h = s.h * H;
  let lo = 8, hi = Math.min(max, h), best = null;
  const layout = (size) => { g.font = `${weight} ${size}px ${family}`; const words = text.split(/\s+/), lines = []; let line = ""; for (const wd of words) { const t = line ? line + " " + wd : wd; if (g.measureText(t).width <= w || !line) line = t; else { lines.push(line); line = wd; } } if (line) lines.push(line); return lines.every((l) => g.measureText(l).width <= w) && lines.length * size * 1.18 <= h ? lines : null; };
  while (hi - lo > .5) { const mid = (lo + hi) / 2; const ls = layout(mid); if (ls) { best = [mid, ls]; lo = mid; } else hi = mid; }
  if (!best) best = [8, layout(8) || [text]];
  const [size, ls] = best; g.font = `${weight} ${size}px ${family}`; g.fillStyle = s.color || "#10212b"; g.textBaseline = "top"; g.textAlign = s.align || "left";
  const ax = s.align === "center" ? x + w / 2 : s.align === "right" ? x + w : x, top = y + (h - ls.length * size * 1.18) / 2;
  ls.forEach((l, i) => g.fillText(l, ax, top + i * size * 1.18)); g.textAlign = "left";
}

/** The template, unchanged, with the details written into their places. `extra(g, spot)` draws a picture spot (signature). */
export async function fillTemplate(dataUrl, spots, values, { W = 1240, H = 1754, family, extra } = {}) {
  const im = await loadImage(dataUrl), c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
  g.drawImage(im, 0, 0, W, H);
  for (const s of spots) {
    if (extra && (await extra(g, s, W, H))) continue;
    const v = values[s.key]; if (!v) continue;
    fitText(g, v, s, W, H, { family, weight: s.key === "headline" || s.key === "person" ? "800" : s.key === "cta" ? "700" : "500", max: s.key === "headline" ? 140 : s.key === "person" ? 70 : 44 });
  }
  return c;
}
