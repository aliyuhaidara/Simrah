// Brand Studio v2.26: one place for everything with the business's name on it. No canvas, no design skills.
// Every item works the same way: give your details once, then
//   · Simrah designs it   (from your logo colours, tone and what you sell),
//   · upload a sample     (a letterhead, invoice, card or stamp you have or like: Simrah reviews it, then rebuilds it
//                          in its layout and colours with YOUR details aligned in place, or keeps it as your stationery),
//   · or pick a style.
// Logo, letterhead (with your signature and stamp), business card, invoice, receipt, quotation, stamp & seal and
// signature, plus flyers, social posts, video adverts and ad copy. The drawing happens on this device; the AI only
// writes a small JSON brief, so it is fast and cheap. A strip at the top moves between every Brand Studio page.
import { h, icon } from '../ui.js';
import { state as appState } from '../main.js';
import { paletteFromImage } from './palette.js';
import { imageFile, loadImage, download, share, pdfFromCanvases, renderDocument, loadSigner } from './export.js';
import { cleanDocument } from './domain.js';
import { videoAd } from './videoad.js';
import { SPOTS, findSpots, guides, fillTemplate, fitText, startSpots, placeEditor } from './template.js';

export const ITEMS = [
  { id: "logo", group: "identity", name: "Logo", icon: "sparkles", blurb: "Three logo ideas that fit your business." },
  { id: "signature", group: "identity", name: "Signature", icon: "pen", blurb: "Upload or draw it once; it signs your documents." },
  { id: "stamp", group: "identity", name: "Stamp & seal", icon: "shield", blurb: "A round or rectangular company stamp." },
  { id: "letterhead", group: "documents", name: "Letterhead", icon: "file", blurb: "Stationery with your details, signature and stamp." },
  { id: "card", group: "documents", name: "Business card", icon: "user", blurb: "Front and back, ready to print or share." },
  { id: "invoice", group: "documents", name: "Invoice", icon: "file", blurb: "The look of every invoice you issue." },
  { id: "receipt", group: "documents", name: "Receipt", icon: "check", blurb: "Receipts that match your brand." },
  { id: "quote", group: "documents", name: "Quotation", icon: "list", blurb: "Quotations customers trust." },
  { id: "flyer", group: "marketing", name: "Flyer & poster", icon: "image", blurb: "Promote an offer, an event or a new product.", feature: "flyer_studio" },
  { id: "social", group: "marketing", name: "Social media post", icon: "chat", blurb: "Instagram, Facebook, WhatsApp status and covers.", feature: "flyer_studio" },
  { id: "video", group: "marketing", name: "Video advert", icon: "play", blurb: "A short branded video with your photos and script.", feature: "flyer_studio" },
  { id: "ad", group: "marketing", name: "Ads & captions", icon: "rocket", blurb: "Ready-to-post ad copy, hooks and a week of ideas.", feature: "flyer_studio" },
];
const GROUPS = [["identity", "Your identity", "The marks that make a document yours."], ["documents", "Business documents", "Designed once, used every time you create one."], ["marketing", "Marketing", "Get the word out."]];
const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const isBrandItem = (page) => /^make-/.test(page) && !!ITEM[page.slice(5)];
const DOCS = new Set(["invoice", "receipt", "quote"]);
const SAMPLE_OK = new Set(["logo", "letterhead", "card", "invoice", "receipt", "quote", "stamp", "flyer", "social"]);

const TONES = ["Professional", "Friendly", "Bold and energetic", "Elegant and premium", "Playful", "Calm and trustworthy"];
const STYLES = [
  { id: "clean", name: "Clean", sw: ["#ffffff", "#147d72"] }, { id: "bold", name: "Bold", sw: ["#147d72", "#ffffff"] },
  { id: "elegant", name: "Elegant", sw: ["#faf6ee", "#2b2118"] }, { id: "night", name: "Night", sw: ["#0b1426", "#ffc857"] },
  { id: "fresh", name: "Fresh", sw: ["#e6f6f2", "#147d72"] }, { id: "classic", name: "Classic", sw: ["#ffffff", "#1b2733"] },
];
const SIZES = {
  flyer: [["1080x1350", "Portrait flyer (4:5)"], ["1080x1920", "Story / status (9:16)"], ["1240x1754", "A4 poster"]],
  social: [["1080x1080", "Square post"], ["1080x1350", "Portrait post"], ["1080x1920", "Story or WhatsApp status"], ["1500x500", "Cover banner"]],
};
// [key, label, placeholder or options, the business detail it comes from (and is saved back to)]
const FIELDS = {
  logo: [["symbol", "Should the logo show anything?", "e.g. a leaf, a book, a key, a heart, or nothing"], ["kind", "Logo style", ["Badge with symbol", "Wordmark (name only)", "Monogram (letters)"]], ["avoid", "Anything to avoid?", "e.g. no red, nothing too fancy"]],
  letterhead: [["name", "Business name", "", "name"], ["tagline", "Tagline (optional)", "e.g. Quality you can trust", "tagline"], ["address", "Address", "", "address"], ["phone", "Phone", "", "phone"], ["email", "Email", "", "email"], ["website", "Website", "", "website"], ["reg", "Registration number (optional)", "e.g. RC 1234567", "registration"], ["signatoryName", "Who signs?", "e.g. Aisha Bello", "signatoryName"], ["signatoryTitle", "Their title", "e.g. Managing Director", "signatoryTitle"]],
  card: [["person", "Name on the card", "Your full name", "signatoryName"], ["role", "Role or title", "e.g. Founder", "signatoryTitle"], ["phone", "Phone", "", "phone"], ["email", "Email", "", "email"], ["website", "Website", "", "website"], ["address", "Address (optional)", "", "address"]],
  invoice: [["name", "Business name", "", "name"], ["address", "Address", "", "address"], ["phone", "Phone", "", "phone"], ["email", "Email", "", "email"], ["bankName", "Bank", "", "bankName"], ["bankAccount", "Account number", "", "bankAccount"], ["accountName", "Account name", "", "accountName"], ["terms", "Payment terms", "e.g. Payment within 14 days", "terms"], ["footer", "Footer line", "e.g. Thank you for your business", "footer"]],
  receipt: [["name", "Business name", "", "name"], ["address", "Address", "", "address"], ["phone", "Phone", "", "phone"], ["email", "Email", "", "email"], ["footer", "Footer line", "e.g. Thank you for your patronage", "footer"]],
  quote: [["name", "Business name", "", "name"], ["address", "Address", "", "address"], ["phone", "Phone", "", "phone"], ["email", "Email", "", "email"], ["bankName", "Bank", "", "bankName"], ["bankAccount", "Account number", "", "bankAccount"], ["accountName", "Account name", "", "accountName"], ["terms", "Validity and terms", "e.g. Valid for 30 days", "terms"], ["footer", "Footer line", "", "footer"]],
  stamp: [["centre", "Word in the middle", ["OFFICIAL", "PAID", "APPROVED", "RECEIVED", "ORIGINAL", "CERTIFIED"]], ["bottom", "Line at the bottom", "e.g. Lagos, Nigeria or RC 1234567", "registration"], ["shape", "Shape", ["Round", "Rectangle"]], ["ink", "Ink colour", ["Blue", "Red", "Black", "My brand colour"]]],
  flyer: [["what", "What are you promoting?", "e.g. Weekend sale on school shoes"], ["offer", "The offer or price", "e.g. 20% off, from ₦8,500"], ["who", "Who is it for?", "e.g. Parents in Ikeja"], ["when", "When and where?", "e.g. Fri to Sun, 12 Allen Avenue"], ["cta", "What should people do?", "e.g. Call or WhatsApp to order"], ["size", "Size", SIZES.flyer.map((x) => x[1])]],
  social: [["what", "What is the post about?", "e.g. New stock arrived"], ["offer", "Offer or key message", "e.g. Free delivery this week"], ["cta", "Call to action", "e.g. DM to order"], ["size", "Where will it go?", SIZES.social.map((x) => x[1])]],
  ad: [["goal", "Goal", ["Get more orders", "Promote an offer", "Build trust", "Announce something new", "Win back past customers"]], ["what", "What are you selling?", "e.g. Ankara bags, wholesale and retail"], ["who", "Who should see it?", "e.g. Women 25 to 40 in Lagos"], ["platform", "Where will it run?", ["Instagram and Facebook", "WhatsApp status", "TikTok", "Google search", "Flyers and offline"]], ["budget", "Budget for ads (₦, optional)", "e.g. 20000"]],
  signature: [["signatoryName", "Name under the signature", "e.g. Aisha Bello", "signatoryName"], ["signatoryTitle", "Title", "e.g. Managing Director", "signatoryTitle"]],
};
const SAVE_KEY = { reg: "registration", person: "signatoryName", role: "signatoryTitle", bottom: "registration" };

const hexOk = (c) => /^#[0-9a-f]{6}$/i.test(c || "");
const hex = (c, d) => (hexOk(c) ? c : d);
const txt = (s, n = 120) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const toHex = (a) => "#" + a.map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0")).join("");
const mix = (c, d, t) => toHex(rgb(c).map((v, i) => v + (rgb(d)[i] - v) * t));
const tint = (c, t) => mix(c, "#ffffff", t), shade = (c, t) => mix(c, "#000000", t);
const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const onColor = (c) => (lum(c) > .45 ? "#10212b" : "#ffffff");
const parseJson = (t) => { const m = String(t || "").match(/\{[\s\S]*\}|\[[\s\S]*\]/); if (!m) return null; try { return JSON.parse(m[0]); } catch { return null; } };
const FONT = { sans: "Arial, Helvetica, sans-serif", serif: "Georgia, 'Times New Roman', serif" };
const canvas = (w, h2) => { const c = document.createElement("canvas"); c.width = w; c.height = h2; return c; };
const blob = (c, type = "image/png") => new Promise((yes) => c.toBlob(yes, type, .92));
const slug = (s) => txt(s, 30).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "brand";
const today = () => new Date().toISOString().slice(0, 10);

// ---- drawing helpers ----
function lines(g, text, maxW) {
  const out = []; let line = "";
  for (const word of String(text).split(/\s+/).filter(Boolean)) { const t = line ? line + " " + word : word; if (g.measureText(t).width <= maxW || !line) line = t; else { out.push(line); line = word; } }
  if (line) out.push(line); return out;
}
function setFont(g, size, weight, serif) { g.font = `${weight} ${Math.round(size)}px ${serif ? FONT.serif : FONT.sans}`; }
function block(g, text, x, y, maxW, size, weight, serif, color, { align = "left", maxLines = 3, gap = 1.18, min = 18 } = {}) {
  let s = size, ls;
  for (;;) { setFont(g, s, weight, serif); ls = lines(g, text, maxW); if ((ls.length <= maxLines && ls.every((l) => g.measureText(l).width <= maxW + 1)) || s <= min) break; s -= 2; }
  g.fillStyle = color; g.textAlign = align; g.textBaseline = "top";
  const ax = align === "center" ? x + maxW / 2 : align === "right" ? x + maxW : x;
  ls.slice(0, maxLines).forEach((l, i) => g.fillText(l, ax, y + i * s * gap));
  return y + Math.min(ls.length, maxLines) * s * gap;
}
function cover(g, im, x, y, w, h2) { const r = Math.max(w / im.width, h2 / im.height), sw = w / r, sh = h2 / r; g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h2); }
const pill = (g, x, y, w, h2, r, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h2, r); g.fill(); };
const fitImage = (g, im, x, y, maxW, maxH) => { const r = Math.min(maxW / im.width, maxH / im.height), w = im.width * r, hh = im.height * r; g.drawImage(im, x, y, w, hh); return [w, hh]; };

const GLYPHS = {
  star: "M12 2l3 7 7 .6-5.3 4.7 1.7 7.2L12 17.8l-6.4 3.7 1.7-7.2L2 9.6 9 9z", leaf: "M20 4C10 4 4 9 4 15a5 5 0 0 0 5 5c6 0 11-5 11-16z",
  bolt: "M13 2L4 14h6l-1 8 9-12h-6z", heart: "M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z",
  house: "M12 3L2 12h3v8h5v-5h4v5h5v-8h3z", book: "M4 4h7a2 2 0 0 1 1 .3A2 2 0 0 1 13 4h7v15h-7a2 2 0 0 0-2 1 2 2 0 0 0-2-1H4z",
  crescent: "M15 3a9 9 0 1 0 6 15 7 7 0 0 1-6-15z", bag: "M5 8h14l1 13H4zM8.5 8a3.5 3.5 0 0 1 7 0h-2a1.5 1.5 0 0 0-3 0z",
  diamond: "M12 2l9 10-9 10L3 12z", shield: "M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z", spark: "M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z",
  cup: "M5 4h12v7a6 6 0 0 1-12 0zM17 6h3v3a3 3 0 0 1-3 3z",
};
const MOTIFS = Object.keys(GLYPHS);
function glyph(g, name, cx, cy, size, color) {
  const p = new Path2D(GLYPHS[name] || GLYPHS.spark); g.save(); g.translate(cx - size / 2, cy - size / 2); g.scale(size / 24, size / 24); g.fillStyle = color; g.fill(p, "evenodd"); g.restore();
}
function shapePath(g, shape, cx, cy, r) {
  g.beginPath();
  if (shape === "circle") g.arc(cx, cy, r, 0, Math.PI * 2);
  else if (shape === "hex") for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; g[i ? "lineTo" : "moveTo"](cx + r * Math.cos(a), cy + r * Math.sin(a)); }
  else if (shape === "shield") { g.moveTo(cx - r, cy - r * .85); g.lineTo(cx + r, cy - r * .85); g.lineTo(cx + r, cy + r * .1); g.quadraticCurveTo(cx + r, cy + r * .8, cx, cy + r * 1.05); g.quadraticCurveTo(cx - r, cy + r * .8, cx - r, cy + r * .1); g.closePath(); }
  else g.roundRect(cx - r, cy - r, r * 2, r * 2, r * .36);
}
function arcText(g, text, cx, cy, r, mid, size, color, bottom = false) {
  g.save(); g.fillStyle = color; g.font = `bold ${size}px ${FONT.sans}`; g.textAlign = "center"; g.textBaseline = "middle";
  const chars = [...text], step = Math.min(.22, (size * .78) / r), span = step * (chars.length - 1);
  chars.forEach((ch, i) => { const a = mid + (bottom ? span / 2 - i * step : -span / 2 + i * step); g.save(); g.translate(cx + r * Math.cos(a), cy + r * Math.sin(a)); g.rotate(a + (bottom ? -Math.PI / 2 : Math.PI / 2)); g.fillText(ch, 0, 0); g.restore(); });
  g.restore();
}

// ---- themes and renderers ----
function theme(style, p, s) {
  if (style === "bold") return { bg: p, fg: onColor(p), mute: onColor(p) === "#ffffff" ? "rgba(255,255,255,.82)" : "rgba(16,33,43,.75)", acc: onColor(p) === "#ffffff" ? "#ffd166" : shade(p, .45), btn: onColor(p) === "#ffffff" ? "#ffffff" : "#10212b", btnText: onColor(p) === "#ffffff" ? p : "#fff", serif: false };
  if (style === "night") return { bg: "#0b1426", fg: "#ffffff", mute: "rgba(255,255,255,.72)", acc: lum(p) > .12 ? p : "#ffc857", btn: lum(p) > .12 ? p : "#ffc857", btnText: onColor(lum(p) > .12 ? p : "#ffc857"), serif: false };
  if (style === "elegant") return { bg: "#faf6ee", fg: "#2b2118", mute: "#6b5d4d", acc: p, btn: p, btnText: onColor(p), serif: true };
  if (style === "fresh") return { bg: tint(p, .9), fg: "#10212b", mute: "#3d5560", acc: p, btn: p, btnText: onColor(p), serif: false };
  if (style === "classic") return { bg: "#ffffff", fg: "#1b2733", mute: "#52606d", acc: p, btn: p, btnText: onColor(p), serif: true, frame: true };
  return { bg: "#ffffff", fg: "#10212b", mute: "#4a5b66", acc: p, btn: p, btnText: onColor(p), serif: false, sec: s };
}

async function poster(ctx, spec, w, h2) {
  const { th, logo, sampleBg, brand } = ctx, c = canvas(w, h2), g = c.getContext("2d"), wide = w / h2 > 2, u = Math.min(w, h2 * (wide ? 2 : 1));
  const T = sampleBg ? { ...th, fg: "#fff", mute: "rgba(255,255,255,.85)", bg: "#10212b" } : th;
  g.fillStyle = T.bg; g.fillRect(0, 0, w, h2);
  if (sampleBg) { cover(g, sampleBg, 0, 0, w, h2); const gr = g.createLinearGradient(0, 0, 0, h2); gr.addColorStop(0, "rgba(8,16,28,.35)"); gr.addColorStop(.55, "rgba(8,16,28,.72)"); gr.addColorStop(1, "rgba(8,16,28,.9)"); g.fillStyle = gr; g.fillRect(0, 0, w, h2); }
  else { g.save(); g.globalAlpha = th.bg === "#ffffff" || th.serif ? .1 : .18; g.fillStyle = T.acc; g.beginPath(); g.arc(w * .92, h2 * .06, u * .42, 0, 7); g.fill(); g.beginPath(); g.arc(w * .02, h2 * .98, u * .3, 0, 7); g.fill(); g.restore(); }
  if (T.frame) { g.strokeStyle = T.acc; g.lineWidth = u * .006; g.strokeRect(u * .03, u * .03, w - u * .06, h2 - u * .06); }
  const m = u * .08, tw = wide ? w * .62 - m : w - m * 2;
  let y = m;
  if (logo) { const lh = u * (wide ? .26 : .1), lw = lh * (logo.width / logo.height); if (wide) { g.drawImage(logo, w - m - u * .42, (h2 - u * .42) / 2, u * .42, u * .42 * logo.height / logo.width); } else { pill(g, m - u * .015, y - u * .015, lw + u * .03, lh + u * .03, u * .02, "rgba(255,255,255,.95)"); g.drawImage(logo, m, y, lw, lh); y += lh + u * .03; } }
  y = Math.max(y, m) + (wide ? u * .03 : u * .02);
  block(g, brand.name, m, y, tw, u * .035, "bold", false, T.mute, { maxLines: 1 }); y += u * .07;
  y = block(g, spec.headline, m, y, tw, u * (wide ? .15 : .105), 900, T.serif, T.fg, { maxLines: wide ? 3 : 4, gap: 1.06 }) + u * .03;
  if (spec.subhead) y = block(g, spec.subhead, m, y, tw, u * .036, 500, false, T.mute, { maxLines: 3, gap: 1.3 }) + u * .035;
  for (const b of (spec.bullets || []).slice(0, wide ? 2 : 4)) { g.fillStyle = T.acc; g.beginPath(); g.arc(m + u * .015, y + u * .022, u * .012, 0, 7); g.fill(); y = block(g, b, m + u * .045, y, tw - u * .045, u * .036, 600, false, T.fg, { maxLines: 2, gap: 1.2 }) + u * .014; }
  const by = Math.max(y + u * .03, h2 - m - u * (spec.footer ? .2 : .12));
  if (spec.cta) { setFont(g, u * .04, 800, false); const bw = Math.min(tw, g.measureText(spec.cta).width + u * .12); pill(g, m, by, bw, u * .085, u * .042, T.btn || th.btn); block(g, spec.cta, m, by + u * .021, bw, u * .04, 800, false, th.btnText || onColor(th.btn), { align: "center", maxLines: 1 }); }
  if (spec.footer) block(g, spec.footer, m, h2 - m - u * .07, tw, u * .029, 600, false, T.mute, { maxLines: 2, gap: 1.25 });
  return c;
}

/** v2.26 shared with Marketing Studio: one finished design at any size, from a brief, a style and the brand. */
export const DESIGN_STYLES = STYLES;
export async function drawDesign({ brand, spec, style = "clean", primary, secondary, w = 1080, h: hh = 1080, background = null }) {
  const p = hex(primary, brand.accent || "#147d72"), th = theme(style, p, secondary);
  const logo = brand.logo ? await loadImage(brand.logo).catch(() => null) : null, bg = background ? await loadImage(background).catch(() => null) : null;
  return poster({ th, logo, sampleBg: bg, brand }, spec, w, hh);
}

/* The letterhead, in four layouts (from the style, or the layout Simrah saw in your sample):
   left      logo and name on the left, contacts on the right, an accent rule
   centered  logo and name in the middle, contacts in one line under them, a double rule
   band      a coloured header band with the name in white
   side      a coloured strip down the left edge, contacts in the footer
   With "sign" on, the signature, stamp, name and title sit above the footer, ready for letters. */
const LAYOUT_OF = { clean: "left", fresh: "side", bold: "band", night: "band", elegant: "centered", classic: "centered" };
async function letterhead(ctx, spec) {
  const { th, logo, brand, signature, seal } = ctx, c = canvas(1240, 1754), g = c.getContext("2d");
  const layout = ["left", "centered", "band", "side"].includes(spec.layout) ? spec.layout : LAYOUT_OF[ctx.style] || "left";
  const accent = th.acc, serif = th.serif || spec.font === "serif", name = spec.name || brand.name;
  const contacts = [spec.address, spec.phone, spec.email, spec.website].filter(Boolean);
  g.fillStyle = "#fff"; g.fillRect(0, 0, 1240, 1754);
  if (layout === "band") {
    g.fillStyle = accent; g.fillRect(0, 0, 1240, 260); g.fillStyle = shade(accent, .25); g.fillRect(0, 260, 1240, 8);
    let x = 80; if (logo) { pill(g, 72, 62, 150, 150, 24, "#fff"); const [w] = fitImage(g, logo, 84, 74, 126, 126); x = 84 + Math.max(126, w) + 40; }
    block(g, name, x, 82, 1160 - x - 300, 46, "bold", serif, onColor(accent), { maxLines: 2, min: 26 });
    if (spec.tagline) block(g, spec.tagline, x, 170, 1160 - x - 300, 22, "normal", serif, onColor(accent) === "#ffffff" ? "rgba(255,255,255,.85)" : "#33444f", { maxLines: 1 });
    contacts.slice(0, 4).forEach((t, i) => block(g, t, 850, 70 + i * 36, 320, 20, "normal", false, onColor(accent) === "#ffffff" ? "rgba(255,255,255,.9)" : "#33444f", { align: "right", maxLines: 1, min: 13 }));
  } else if (layout === "centered") {
    let y = 64;
    if (logo) { const r = Math.min(140 / logo.width, 110 / logo.height); g.drawImage(logo, 620 - logo.width * r / 2, y, logo.width * r, logo.height * r); y += logo.height * r + 14; }
    block(g, name, 120, y, 1000, 46, "bold", serif, "#10212b", { align: "center", maxLines: 1, min: 26 }); y += 60;
    if (spec.tagline) { block(g, spec.tagline, 120, y, 1000, 22, "italic", serif, "#52606d", { align: "center", maxLines: 1 }); y += 34; }
    block(g, contacts.join("   ·   "), 80, y + 6, 1080, 19, "normal", false, "#52606d", { align: "center", maxLines: 2, min: 13 });
    g.fillStyle = accent; g.fillRect(120, y + 62, 1000, 3); g.fillRect(120, y + 70, 1000, 1);
  } else if (layout === "side") {
    g.fillStyle = accent; g.fillRect(0, 0, 36, 1754); g.fillStyle = tint(accent, .7); g.fillRect(36, 0, 8, 1754);
    let x = 110; if (logo) { const [w] = fitImage(g, logo, 110, 70, 200, 120); x = 110 + w + 30; }
    block(g, name, x, 84, 1160 - x, 46, "bold", serif, accent, { maxLines: 2, min: 26 });
    if (spec.tagline) block(g, spec.tagline, x, 156, 1160 - x, 22, "normal", serif, "#52606d", { maxLines: 1 });
    g.fillStyle = "#e3e9ee"; g.fillRect(110, 236, 1050, 2);
  } else {
    let x = 80; if (logo) { const [w] = fitImage(g, logo, 80, 64, 220, 130); x = 80 + w + 28; }
    block(g, name, x, 78, 1160 - x - 330, 44, "bold", serif, accent, { maxLines: 2, min: 26 });
    if (spec.tagline) block(g, spec.tagline, x, 150, 1160 - x - 330, 22, "normal", serif, "#52606d", { maxLines: 1 });
    contacts.slice(0, 4).forEach((t, i) => block(g, t, 840, 70 + i * 34, 330, 20, "normal", false, "#52606d", { align: "right", maxLines: 1, min: 13 }));
    g.fillStyle = accent; g.fillRect(80, 232, 1080, 5);
  }
  // Signature, stamp, name and title, above the footer (the place a letter is signed).
  if (spec.sign) {
    const y = 1440, x = layout === "side" ? 110 : 80;
    if (seal) { g.save(); g.globalAlpha = .85; fitImage(g, seal, x + 300, y - 10, 120, 120); g.restore(); }
    if (signature) fitImage(g, signature, x, y, 260, 84); else block(g, "(signature)", x, y + 40, 260, 18, "italic", false, "#9aa7b1", { maxLines: 1 });
    g.strokeStyle = "#8a99a4"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y + 96); g.lineTo(x + 300, y + 96); g.stroke();
    g.fillStyle = accent; g.fillRect(x, y + 95, 40, 3);
    block(g, spec.signatoryName || "Authorised signatory", x, y + 108, 420, 22, "bold", serif, "#132d3d", { maxLines: 1, min: 14 });
    if (spec.signatoryTitle) block(g, spec.signatoryTitle, x, y + 138, 420, 18, "normal", false, "#526574", { maxLines: 1, min: 12 });
  }
  const foot = layout === "side" ? [contacts.join("  ·  "), spec.reg].filter(Boolean).join("   |   ") : [spec.reg, spec.footer].filter(Boolean).join("  ·  ") || name;
  g.fillStyle = accent; g.fillRect(layout === "side" ? 110 : 80, 1650, layout === "side" ? 1050 : 1080, 3);
  block(g, foot, layout === "side" ? 110 : 80, 1672, layout === "side" ? 1050 : 1080, 19, "normal", false, "#6b7a86", { align: "center", maxLines: 2, min: 12 });
  if (layout === "band") { g.fillStyle = accent; g.fillRect(0, 1740, 1240, 14); }
  return c;
}

async function cards(ctx, spec) {
  const { th, logo, brand } = ctx, W = 1050, H = 600, f = canvas(W, H), g = f.getContext("2d"), serif = th.serif, a = th.acc, centered = spec.layout === "centered";
  g.fillStyle = th.bg; g.fillRect(0, 0, W, H);
  g.fillStyle = a; g.fillRect(0, 0, 18, H);
  if (centered) {
    if (logo) fitImage(g, logo, W / 2 - 90, 50, 180, 110);
    block(g, spec.person || brand.name, 70, 200, W - 140, 52, "bold", serif, th.fg, { align: "center", maxLines: 1 });
    block(g, spec.role || "", 70, 266, W - 140, 26, "normal", serif, th.acc === th.bg ? th.fg : a, { align: "center", maxLines: 1 });
    block(g, [spec.phone, spec.email].filter(Boolean).join("   ·   "), 70, 360, W - 140, 24, "normal", false, th.fg, { align: "center", maxLines: 1, min: 14 });
    block(g, [spec.website, spec.address].filter(Boolean).join("   ·   "), 70, 404, W - 140, 22, "normal", false, th.mute, { align: "center", maxLines: 2, min: 13 });
  } else {
    if (logo) fitImage(g, logo, 70, 60, 220, 120);
    block(g, spec.person || brand.name, 70, 250, 560, 54, "bold", serif, th.fg, { maxLines: 1 });
    block(g, spec.role || "", 70, 318, 560, 28, "normal", serif, th.acc === th.bg ? th.fg : a, { maxLines: 1 });
    block(g, brand.name, 70, 372, 560, 24, "bold", false, th.mute, { maxLines: 1 });
    [spec.phone, spec.email, spec.website, spec.address].filter(Boolean).slice(0, 4).forEach((t, i) => block(g, t, 560, 330 + i * 52, 420, 26, "normal", false, th.fg, { align: "right", maxLines: 1, min: 14 }));
  }
  const b = canvas(W, H), k = b.getContext("2d"), back = th.bg === "#ffffff" || th.bg === "#faf6ee" ? a : th.bg;
  k.fillStyle = back; k.fillRect(0, 0, W, H);
  if (logo) { const s = 200, w = Math.min(380, s * logo.width / logo.height), hh = w * logo.height / logo.width; pill(k, W / 2 - w / 2 - 30, H / 2 - hh / 2 - 60, w + 60, hh + 60, 32, "rgba(255,255,255,.96)"); k.drawImage(logo, W / 2 - w / 2, H / 2 - hh / 2 - 30, w, hh); block(k, spec.tagline || brand.name, 80, H - 120, W - 160, 28, "normal", serif, onColor(back), { align: "center", maxLines: 1 }); }
  else block(k, brand.name, 80, H / 2 - 40, W - 160, 70, "bold", serif, onColor(back), { align: "center", maxLines: 2 });
  return [f, b];
}

function stamp(ctx, spec) {
  const c = canvas(700, 700), g = c.getContext("2d"), ink = spec.inkColor, name = txt(ctx.brand.name, 34).toUpperCase();
  g.strokeStyle = ink; g.fillStyle = ink; g.lineCap = "round";
  if (spec.shape === "rect") {
    g.translate(350, 350); g.rotate(-.07); g.lineWidth = 12; g.beginPath(); g.roundRect(-300, -170, 600, 340, 26); g.stroke(); g.lineWidth = 4; g.beginPath(); g.roundRect(-282, -152, 564, 304, 16); g.stroke();
    block(g, name, -270, -140, 540, 44, "bold", false, ink, { align: "center", maxLines: 1, min: 20 }); block(g, spec.centre, -270, -75, 540, 100, "900", false, ink, { align: "center", maxLines: 1, min: 40 });
    g.fillRect(-250, 55, 500, 4); block(g, spec.bottom || "", -270, 75, 540, 32, "bold", false, ink, { align: "center", maxLines: 1, min: 16 });
  } else {
    g.lineWidth = 14; g.beginPath(); g.arc(350, 350, 320, 0, 7); g.stroke(); g.lineWidth = 4; g.beginPath(); g.arc(350, 350, 298, 0, 7); g.stroke(); g.beginPath(); g.arc(350, 350, 196, 0, 7); g.stroke();
    arcText(g, name, 350, 350, 248, -Math.PI / 2, 42, ink); arcText(g, txt(spec.bottom, 34).toUpperCase(), 350, 350, 256, Math.PI / 2, 36, ink, true);
    block(g, spec.centre, 190, 310, 320, 70, "900", false, ink, { align: "center", maxLines: 1, min: 30 }); glyph(g, "star", 350, 250, 44, ink); glyph(g, "star", 350, 460, 30, ink);
    glyph(g, "star", 92, 350, 26, ink); glyph(g, "star", 608, 350, 26, ink);
  }
  const d = g.getImageData(0, 0, 700, 700); for (let i = 3; i < d.data.length; i += 4) if (d.data[i] > 0 && Math.random() < .06) d.data[i] = 150 + Math.random() * 80; g.putImageData(d, 0, 0);
  return c;
}

async function logos(ctx, spec) {
  const p = spec.primary, s = spec.secondary, name = txt(ctx.brand.name, 26), ini = spec.initials, out = [];
  const a = canvas(720, 720), g = a.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 720, 720);
  const grad = g.createLinearGradient(160, 80, 560, 520); grad.addColorStop(0, p); grad.addColorStop(1, s); shapePath(g, spec.shape, 360, 300, 215); g.fillStyle = grad; g.fill();
  if (spec.motif && GLYPHS[spec.motif] && spec.kind !== "monogram") { glyph(g, spec.motif, 360, 300, 230, "#fff"); } else { block(g, ini, 160, 195, 400, 200, "900", false, "#fff", { align: "center", maxLines: 1, min: 80 }); }
  block(g, name, 40, 560, 640, 54, "bold", false, p, { align: "center", maxLines: 1, min: 26 }); if (spec.tagline) block(g, spec.tagline, 60, 628, 600, 26, "normal", false, "#52606d", { align: "center", maxLines: 1, min: 14 }); out.push(a);
  const b = canvas(720, 720), k = b.getContext("2d"); k.fillStyle = "#fff"; k.fillRect(0, 0, 720, 720);
  if (spec.motif && GLYPHS[spec.motif]) glyph(k, spec.motif, 360, 250, 150, s);
  const ey = block(k, name, 40, 330, 640, 100, "900", spec.shape === "shield", p, { align: "center", maxLines: 2, min: 40, gap: 1.05 }); k.fillStyle = s; k.fillRect(300, ey + 18, 120, 6);
  if (spec.tagline) block(k, spec.tagline, 60, ey + 40, 600, 28, "normal", false, "#52606d", { align: "center", maxLines: 1, min: 14 }); out.push(b);
  const c = canvas(720, 720), q = c.getContext("2d"); q.fillStyle = shade(p, .55); q.fillRect(0, 0, 720, 720);
  q.strokeStyle = s; q.lineWidth = 10; q.beginPath(); q.arc(360, 290, 190, 0, 7); q.stroke(); q.lineWidth = 3; q.beginPath(); q.arc(360, 290, 172, 0, 7); q.stroke();
  block(q, ini, 180, 190, 360, 190, "900", true, "#fff", { align: "center", maxLines: 1, min: 70 }); block(q, name.toUpperCase(), 40, 540, 640, 46, "bold", false, "#fff", { align: "center", maxLines: 1, min: 22 }); if (spec.tagline) block(q, spec.tagline, 60, 600, 600, 24, "italic", true, s, { align: "center", maxLines: 1, min: 14 }); out.push(c);
  return out;
}

/* Invoices, receipts and quotations: drawn by the same engine that draws the real documents (export.js), with a
   sample customer and items, so what you approve here is exactly what customers get. */
const DOC_LAYOUT = { clean: "modern", fresh: "modern", bold: "bold", night: "bold", elegant: "classic", classic: "classic" };
function docBrand(brand, spec, a, bg) {
  return { ...brand, name: a.name || brand.name, address: a.address ?? brand.address, phone: a.phone ?? brand.phone, email: a.email ?? brand.email,
    bankName: a.bankName ?? brand.bankName, bankAccount: a.bankAccount ?? brand.bankAccount, accountName: a.accountName ?? brand.accountName,
    terms: a.terms || spec.terms || brand.terms, footer: a.footer || spec.footer || brand.footer,
    accent: hex(spec.primary, brand.accent), font: spec.font === "serif" ? "serif" : "sans",
    layout: bg ? "uploaded" : DOC_LAYOUT[spec.style] || "modern", templateImage: bg || "", templateBox: bg ? spec.templateBox || null : null, contentTop: bg ? Math.max(18, Math.min(55, Number(spec.contentTop) || 30)) : brand.contentTop };
}
async function docPage(type, spec, brand, a, bg) {
  const b = docBrand(brand, spec, a, bg);
  const doc = cleanDocument({ id: crypto.randomUUID(), type, customer: "Sample Customer Ltd", customerAddress: "12 Sample Street, Kano", date: today(), dueDate: type === "invoice" ? new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10) : "", paymentMethod: "Bank transfer",
    lines: [{ description: "Your product or service", quantity: 2, unitKobo: 1250000 }, { description: "Delivery and setup", quantity: 1, unitKobo: 250000 }] }, b);
  return { page: (await renderDocument(doc, {}))[0], brand: b };
}

// ---- briefs: what Simrah's text AI is asked, and what we do when it cannot answer ----
function evidence(brand, mem, has) {
  return { business: brand.name, industry: brand.industry, type: brand.businessType, customers: brand.customer, goals: (brand.goals || []).slice(0, 4), colours: (mem.palette?.length ? mem.palette : [brand.accent]).slice(0, 5), tone: mem.tone || "", tagline: mem.tagline || brand.tagline || "", about: txt(mem.about, 240), hasLogo: has };
}
const DOC_SHAPE = `{"style":"clean|bold|elegant|night|fresh|classic","primary":"#hex","font":"sans|serif","footer":"short closing line","terms":"short terms only if none were given"}`;
const SHAPE = {
  logo: `{"initials":"1-3 capital letters","tagline":"max 6 words or empty","primary":"#hex","secondary":"#hex","shape":"circle|rounded|shield|hex","motif":"one of ${MOTIFS.join("|")} or empty","kind":"badge|wordmark|monogram"}`,
  letterhead: `{"tagline":"max 7 words","footer":"short line for the page foot","style":"clean|bold|elegant|night|fresh|classic","layout":"left|centered|band|side","primary":"#hex","font":"sans|serif"}`,
  card: `{"tagline":"max 6 words for the card back","style":"clean|bold|elegant|night|fresh|classic","layout":"left|centered","primary":"#hex"}`,
  stamp: `{"bottom":"max 28 characters","centre":"one short word"}`,
  invoice: DOC_SHAPE, receipt: DOC_SHAPE, quote: DOC_SHAPE,
  flyer: `{"headline":"max 6 words, punchy","subhead":"max 16 words","bullets":["max 4 items, each max 7 words"],"cta":"max 5 words","footer":"contact line from the details given","style":"clean|bold|elegant|night|fresh|classic","primary":"#hex","secondary":"#hex","art":"one sentence describing a background photo for this poster"}`,
  social: `{"headline":"max 6 words","subhead":"max 14 words","bullets":[],"cta":"max 4 words","footer":"handle or contact","caption":"the post caption, max 60 words, with 3 hashtags","style":"clean|bold|elegant|night|fresh|classic","primary":"#hex","secondary":"#hex","art":"one sentence describing a background photo"}`,
  ad: `{"headlines":["5 headlines, each max 8 words"],"texts":["3 primary texts, each max 40 words"],"hooks":["3 opening lines for short videos"],"ctas":["3 call-to-action lines"],"status":"one WhatsApp status text","week":["7 post ideas, Monday to Sunday, each max 14 words"],"tip":"one tip on how to spend the budget, max 30 words"}`,
};
function fallbackSpec(id, a, brand, mem) {
  const p = (mem.palette && mem.palette[0]) || brand.accent, s = (mem.palette && mem.palette[1]) || shade(p, .25), nm = brand.name;
  const ini = nm.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || nm.slice(0, 1).toUpperCase();
  const base = { primary: p, secondary: s, tagline: mem.tagline || brand.tagline || "", initials: ini, style: "clean", font: "sans" };
  if (id === "logo") return { ...base, shape: "circle", motif: "", kind: "badge" };
  if (id === "flyer" || id === "social") return { ...base, headline: txt(a.what || nm, 60), subhead: txt(a.offer, 100), bullets: [], cta: txt(a.cta, 40), footer: [a.phone, brand.phone, brand.website].filter(Boolean)[0] || "", caption: "" };
  return { ...base, bottom: txt(a.bottom, 28), centre: a.centre || "OFFICIAL", footer: "" };
}
function cleanSpec(id, raw, fb) {
  const r = raw && typeof raw === "object" ? raw : {}, o = { ...fb };
  for (const k of ["tagline", "footer", "terms", "headline", "subhead", "cta", "bottom", "centre", "art", "caption", "tip", "status"]) if (r[k] != null) o[k] = txt(r[k], k === "caption" ? 420 : 160);
  for (const k of ["primary", "secondary"]) o[k] = hex(r[k], fb[k]);
  if (r.initials) o.initials = txt(r.initials, 3).toUpperCase();
  if (["circle", "rounded", "shield", "hex"].includes(r.shape)) o.shape = r.shape;
  if (MOTIFS.includes(r.motif)) o.motif = r.motif; else if (id === "logo" && r.motif === "") o.motif = "";
  if (["badge", "wordmark", "monogram"].includes(r.kind)) o.kind = r.kind;
  if (["clean", "bold", "elegant", "night", "fresh", "classic"].includes(r.style)) o.style = r.style;
  if (["left", "centered", "band", "side"].includes(r.layout)) o.layout = r.layout;
  if (["sans", "serif"].includes(r.font)) o.font = r.font;
  if (Array.isArray(r.bullets)) o.bullets = r.bullets.map((x) => txt(x, 60)).filter(Boolean).slice(0, 4);
  for (const k of ["headlines", "texts", "hooks", "ctas", "week"]) if (Array.isArray(r[k])) o[k] = r[k].map((x) => txt(x, 260)).filter(Boolean).slice(0, 7);
  return o;
}

// ---- shared page pieces ----
const f = (label, node, hint) => h("label", { class: "bw-field" }, h("span", null, label), node, hint ? h("small", { class: "bw-muted" }, hint) : null);
const sel = (opts, value) => { const s = h("select", { class: "bw-in" }, ...opts.map((o) => h("option", { value: o }, o))); if (value) s.value = value; return s; };

/** The way around Brand Studio, on every one of its pages: home, details & style, and every item. */
function studioNav(current, has) {
  const a = (href, label, ic, on) => h("a", { href, "data-link": "", class: "bs-nav-a" + (on ? " on" : ""), "aria-current": on ? "page" : null }, ic ? icon(ic) : null, label);
  const nav = h("nav", { class: "bs-nav", "aria-label": "Brand Studio" },
    a("/business/brand", "Brand Studio", "home", current === "home"),
    a("/business/identity", "Details & style", "palette", current === "identity"),
    h("span", { class: "bs-nav-sep", "aria-hidden": "true" }),
    ...ITEMS.filter((it) => !(it.feature && has && !has(it.feature))).map((it) => a("/business/make-" + it.id, it.name, null, current === it.id)),
    h("span", { class: "bs-nav-sep", "aria-hidden": "true" }),
    a("/business/letterhead", "Write a letter", "pen", false));
  requestAnimationFrame(() => nav.querySelector(".on")?.scrollIntoView?.({ inline: "center", block: "nearest" }));
  return nav;
}

export async function loadMemory(api) { const m = (await api.get("kit:brandmem").catch(() => null)) || {}; return { tone: "", tagline: "", about: "", palette: [], refs: [], ...m }; }

/* Simrah looks at a sample (picture) and says what it is, what works, what to fix, and the layout, colours and
   fonts to keep; text it can read (name, phone ...) only fills details the owner left empty. A provider that can't
   see pictures gets the colours measured on this device instead. */
async function reviewSample(api, item, brand, dataUrl, fileName) {
  const pal = await paletteFromImage(dataUrl).catch(() => []);
  const prompt = `Return ONLY one JSON object, no markdown. A Nigerian business uploaded a sample ${item.name.toLowerCase()} ("${txt(fileName, 60)}") so you can design theirs to match it, with their own details aligned in the same places. Review the picture. JSON: {"what":"one sentence on what the sample is and its layout","good":["up to 3 things that work"],"fix":["up to 3 specific improvements for print and readability"],"style":"clean|bold|elegant|night|fresh|classic","layout":"left|centered|band|side","primary":"#hex","secondary":"#hex","font":"sans|serif","headerEndsAt":"number from 10 to 55: where the header ends, as a percent of the page height","blank":"true if it is empty stationery with space for content","text":{"name":"","tagline":"","address":"","phone":"","email":"","website":""}}. Colours measured on the device: ${JSON.stringify(pal)}. Business: ${txt(brand.name, 80)}.`;
  const ask = async (withImage) => parseJson((await api.request("/business/ai/creative", { method: "POST", body: { purpose: "brand-review", prompt: withImage ? prompt : prompt + " You cannot see the picture: base the review on the measured colours and the file name, and say so in \"what\".", ...(withImage ? { image: dataUrl } : {}) }, timeout: 90000 })).text);
  let r = null, seen = true;
  try { r = await ask(true); } catch (e) { if (/sign in|plan|trial|cap|configured/i.test(e.message)) throw e; seen = false; r = await ask(false).catch(() => null); }
  if (!r) { seen = false; r = { what: "Simrah couldn't reach the AI, so this uses the colours read from your sample on this device.", good: [], fix: [] }; }
  const out = { what: txt(r.what, 300), good: (r.good || []).map((x) => txt(x, 160)).slice(0, 3), fix: (r.fix || []).map((x) => txt(x, 160)).slice(0, 3),
    style: ["clean", "bold", "elegant", "night", "fresh", "classic"].includes(r.style) ? r.style : "", layout: ["left", "centered", "band", "side"].includes(r.layout) ? r.layout : "",
    primary: hex(r.primary, pal[0] || ""), secondary: hex(r.secondary, pal[1] || ""), font: r.font === "serif" ? "serif" : r.font === "sans" ? "sans" : "",
    contentTop: Math.max(18, Math.min(55, Number(r.headerEndsAt) || 30)), blank: r.blank === true || r.blank === "true", text: r.text && typeof r.text === "object" ? r.text : {}, palette: pal, seen };
  return out;
}

/* ---------------- Brand Studio home ---------------- */
export async function brandHome({ content, brand, api, notify, title, card, action, editable, saveBrand, has }) {
  if (!document.getElementById("v224-style")) document.head.append(h("link", { id: "v224-style", rel: "stylesheet", href: "/css/v224.css" }));
  const mem = await loadMemory(api), assets = (await api.all("kit:asset:").catch(() => [])).sort((a, b) => b.at - a.at);
  const [seal, letter, sig] = await Promise.all([api.get("studio:business-seal").catch(() => null), api.get("studio:letterhead-image").catch(() => null), api.read("/business/signature").catch(() => ({ payload: "" }))]);
  const sw = h("div", { class: "bs-swatches" }), draw = () => sw.replaceChildren(...(mem.palette.length ? mem.palette : [brand.accent]).map((c) => h("i", { style: { background: c }, title: c })));
  draw();
  const tone = sel(["", ...TONES], mem.tone), tag = h("input", { class: "bw-in", value: mem.tagline || brand.tagline || "", maxlength: 60, placeholder: "e.g. Fresh bread, every morning" }), about = h("textarea", { class: "bw-in", rows: 3, maxlength: 240, placeholder: "What do you sell, who buys it, and what makes you different?" }, mem.about);
  tone.options[0].textContent = "Choose a tone";
  const up = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp,application/pdf", hidden: true });
  up.addEventListener("change", async () => {
    try {
      if (!up.files[0]) return; editable();
      const data = await imageFile(up.files[0], 1000, { png: true }), pal = await paletteFromImage(data).catch(() => []);
      if (pal.length) { mem.palette = [...new Set([...pal, ...mem.palette])].slice(0, 5); draw(); }
      mem.refs = [{ name: up.files[0].name.slice(0, 40), at: Date.now() }, ...mem.refs].slice(0, 6); await api.put("kit:brandmem", mem);
      if (!brand.logo) { await saveBrand({ logo: data, accent: mem.palette[0] || brand.accent }); notify("Logo saved. Simrah now designs in your colours."); } else notify("Colours learned from your file.");
    } catch (e) { notify(e.message, true); } up.value = "";
  });
  // What is ready, at a glance: each tick is something Simrah already puts on your documents.
  const ready = [["Logo", !!brand.logo, "logo"], ["Signature", !!sig?.payload, "signature"], ["Stamp", !!seal, "stamp"], ["Letterhead", !!letter, "letterhead"], ["Bank details", !!(brand.bankName && brand.bankAccount), "identity"], ["Who signs", !!brand.signatoryName, "signature"]];
  const kit = h("div", { class: "bs-kit" }, ...ready.map(([label, ok, to]) => h("a", { href: to === "identity" ? "/business/identity" : "/business/make-" + to, "data-link": "", class: "bs-kit-i" + (ok ? " ok" : "") }, icon(ok ? "check" : "plus"), h("span", null, label))));
  const tile = (it) => { const locked = it.feature && has && !has(it.feature); return h("a", { href: "/business/make-" + it.id, "data-link": "", class: "bs-tile" + (locked ? " locked" : "") }, h("span", { class: "bs-ic" }, icon(it.icon)), h("b", null, it.name), h("small", null, it.blurb), locked ? h("em", null, "Plan upgrade") : null); };
  content.append(title("Brand Studio", "Everything with your name on it: logo, signature, stamp, letterhead, business card, invoices, receipts and quotations. Simrah designs them, or rebuilds a sample you upload with your details."),
    studioNav("home", has),
    card(h("div", { class: "bs-memory" }, brand.logo ? h("img", { src: brand.logo, alt: brand.name + " logo", class: "bs-logo" }) : h("span", { class: "bs-logo bs-none" }, icon("image")),
      h("div", null, h("h2", null, brand.name), h("p", { class: "bw-muted" }, "Simrah designs in your colours and tone. Upload your logo or any design you like and it learns them."), sw)),
      kit, up,
      h("div", { class: "bw-toolbar" }, action(brand.logo ? "Learn colours from a design" : "Upload my logo", async () => up.click(), true), h("a", { href: "/business/make-logo", "data-link": "", class: "bw-link" }, "Design a logo with Simrah"), h("a", { href: "/business/identity", "data-link": "", class: "bw-link" }, "Business details & document style")),
      h("details", { class: "bs-more" }, h("summary", null, "Tone, tagline and what you do"),
        h("div", { class: "bw-grid two" }, f("Brand tone", tone), f("Tagline (optional)", tag)), f("About your business", about),
        action("Save", async () => { editable(); mem.tone = tone.value; mem.tagline = txt(tag.value, 60); mem.about = txt(about.value, 240); await api.put("kit:brandmem", mem); if (mem.tagline !== (brand.tagline || "")) await saveBrand({ tagline: mem.tagline }).catch(() => null); notify("Saved. Simrah uses this in everything it designs."); }, true))),
    ...GROUPS.map(([g, name, sub]) => h("section", { class: "bs-group" }, h("div", { class: "bs-group-h" }, h("h2", null, name), h("small", null, sub)), h("div", { class: "bs-grid" }, ...ITEMS.filter((it) => it.group === g).map(tile)))),
    assets.length ? card(h("h2", null, "Your creations"), h("div", { class: "bs-gallery" }, ...assets.slice(0, 12).map((a) => h("a", { href: "/business/make-" + (ITEM[a.item] ? a.item : "logo"), "data-link": "" }, h("figure", null, h("img", { src: a.thumb, alt: a.name }), h("figcaption", null, a.name)))))) : null);
}

/* ---------------- Business details & document style (was "Invoice & receipt identity") ---------------- */
export async function brandDetails({ content, brand, api, notify, title, card, action, editable, saveBrand, has }) {
  const specs = [["name", "Business / organisation name"], ["tagline", "Tagline"], ["industry", "Industry / sector"], ["businessType", "Business type (including NGO / non-profit)"], ["address", "Office / business address"], ["phone", "Business phone"], ["email", "Business email"], ["website", "Website"], ["registration", "Registration number (optional)"],
    ["signatoryName", "Who signs documents"], ["signatoryTitle", "Their title"], ["bankName", "Bank name"], ["bankAccount", "Account number"], ["accountName", "Account name"], ["invoicePrefix", "Invoice number prefix"], ["receiptPrefix", "Receipt number prefix"], ["footer", "Document footer"], ["terms", "Default terms"], ["customer", "Who do you serve?"]];
  const controls = Object.fromEntries(specs.map(([k]) => [k, k === "terms" ? h("textarea", { class: "bw-in", rows: 3 }, brand[k] || "") : h("input", { class: "bw-in", value: brand[k] || "", maxlength: 200 })]));
  const color = h("input", { type: "color", value: brand.accent }), font = sel(["sans", "serif", "mono"], brand.font), layout = sel(["modern", "bold", "classic", "uploaded"], brand.layout);
  [...font.options].forEach((o) => (o.textContent = { sans: "Modern sans serif", serif: "Classic serif", mono: "Monospace" }[o.value]));
  [...layout.options].forEach((o) => (o.textContent = { modern: "Modern / clean", bold: "Bold colour header", classic: "Classic business", uploaded: "My uploaded stationery" }[o.value]));
  const logoIn = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true }), logoImg = h("img", { class: "bs-logo", src: brand.logo || "", alt: "Company logo", hidden: !brand.logo });
  let logo = brand.logo || "", templateImage = brand.templateImage || "";
  logoIn.addEventListener("change", async () => { try { logo = await imageFile(logoIn.files[0], 500, { png: true }); logoImg.src = logo; logoImg.hidden = false; } catch (e) { notify(e.message, true); } });
  const swatches = h("div", { class: "bs-swatches pick" }), example = h("div", { class: "bs-doc-prev" });
  const value = () => ({ ...brand, ...Object.fromEntries(Object.entries(controls).map(([k, n]) => [k, n.value.trim()])), accent: color.value, font: font.value, layout: layout.value, logo, templateImage });
  const preview = async () => { const v = value(); const { page } = await docPage("invoice", { primary: v.accent, font: v.font, style: { modern: "clean", bold: "bold", classic: "classic" }[v.layout] || "clean", contentTop: v.contentTop }, v, {}, v.layout === "uploaded" ? v.templateImage : ""); page.className = "bs-canvas"; example.replaceChildren(page); };
  content.append(title("Business details & document style", "Your details appear on every invoice, receipt, quotation, letter and card. Set them once here."),
    studioNav("identity", has),
    card(h("h2", null, "Logo"), h("div", { class: "bs-memory" }, logoImg, h("div", { class: "bw-toolbar" }, action(logo ? "Replace logo" : "Upload logo", async () => logoIn.click(), true), h("a", { href: "/business/make-logo", "data-link": "", class: "bw-link" }, "Design one with Simrah"))), logoIn),
    card(h("h2", null, "Business details"), h("div", { class: "bw-grid two" }, ...specs.map(([k, l]) => f(l, controls[k])))),
    card(h("h2", null, "Document style"), h("p", { class: "bw-muted" }, "Used across invoices, receipts and quotations. For a full redesign, open Invoice, Receipt or Quotation in Brand Studio."),
      h("div", { class: "bw-grid two" }, f("Brand colour", color), f("Font", font), f("Layout", layout)),
      action("Take colours from my logo", async () => { if (!logo) throw Error("Upload your logo first."); const pal = await paletteFromImage(logo); if (!pal.length) throw Error("No clear colours found. Pick one yourself."); swatches.replaceChildren(...pal.map((c) => h("button", { type: "button", style: { background: c }, title: c, "aria-label": "Use " + c, onclick: () => { color.value = c; preview(); } }))); color.value = pal[0]; await preview(); }, true), swatches,
      templateImage ? h("p", { class: "bw-muted" }, "You have uploaded stationery. Choose “My uploaded stationery” to use it.") : null,
      action("Preview an invoice", preview, true), example),
    h("div", { class: "bs-create" }, action("Save business details", async () => {
      editable(); const v = value(); if (!v.name) throw Error("Enter your business name.");
      await saveBrand(v); notify("Saved. Every new document uses these details.");
    })));
  await preview().catch(() => null);
}

/* ---------------- One brand item ---------------- */
export async function brandItem(id, { content, brand, api, notify, title, card, action, editable, saveBrand, has }) {
  if (!document.getElementById("v224-style")) document.head.append(h("link", { id: "v224-style", rel: "stylesheet", href: "/css/v224.css" }));
  const item = ITEM[id], mem = await loadMemory(api);
  const ai = async (purpose, prompt) => { editable(); if (!navigator.onLine) throw Error("Simrah needs a connection to design with AI. You can still pick a style and fill the details."); return (await api.request("/business/ai/creative", { method: "POST", body: { purpose, prompt: prompt.slice(0, 11000) } })).text; };
  if (id === "video") { content.append(studioNav(id, has)); return videoAd({ content, brand, notify, title, card, action, link: (l, p) => h("a", { href: "/business/" + (p || ""), "data-link": "", class: "bw-link" }, l), editable, mem, ai, parseJson }); }
  if (id === "signature") return signaturePage({ content, brand, api, notify, title, card, action, editable, saveBrand, has });
  const palette = mem.palette.length ? mem.palette : [brand.accent];
  const st = { mode: "ai", style: "clean", sample: null, sampleName: "", review: null, useTemplate: !!SPOTS[id], spots: null, spotsSeen: false, guide: null, spec: null, out: [], seed: 0 };

  // 1. Your details (prefilled from the business; saved back so every document agrees).
  const fields = {}, extra = h("div", { class: "bs-extra" });
  const fieldsBox = h("div", { class: "bs-fields bw-grid two" }, ...FIELDS[id].map(([k, label, ph, from]) => {
    const node = Array.isArray(ph) ? sel(ph) : h("input", { class: "bw-in", placeholder: ph || "", value: from ? brand[from] || "" : "", maxlength: 160 }); fields[k] = node; return f(label, node);
  }));
  const saveBack = h("input", { type: "checkbox", checked: FIELDS[id].some((x) => x[3]) });
  const signOn = h("input", { type: "checkbox", checked: true });
  const details = card(h("h2", null, "Your details"), h("p", { class: "bw-muted" }, DOCS.has(id) || id === "letterhead" || id === "card" ? "These go on the design exactly as you write them. Simrah never invents phone numbers or addresses." : "Tell Simrah what you need."),
    fieldsBox, extra,
    id === "letterhead" ? h("label", { class: "bs-check" }, signOn, h("span", null, "Add my signature and stamp at the foot (where letters are signed)")) : null,
    FIELDS[id].some((x) => x[3]) ? h("label", { class: "bs-check" }, saveBack, h("span", null, "Also save these details to my business profile")) : null,
    ["flyer", "social", "ad", "logo"].includes(id) ? action("Let Simrah ask smarter questions", async () => {
      const t = await ai("brand-questions", `Return ONLY a JSON array of 3 to 5 short questions that you still need answered to design this ${item.name} well. Do not repeat these fields: ${FIELDS[id].map((x) => x[1]).join("; ")}. Format: [{"key":"q1","label":"question","hint":"example answer"}]. Brand: ${JSON.stringify(evidence(brand, mem, !!brand.logo))}`);
      const qs = (parseJson(t) || []).filter((q) => q && q.label).slice(0, 5); if (!qs.length) throw Error("Simrah could not think of more questions. Fill in the details above and create it.");
      extra.replaceChildren(h("h3", null, "A few more questions"), ...qs.map((q) => { const n = h("input", { class: "bw-in", placeholder: txt(q.hint, 80), maxlength: 200 }); n.dataset.q = txt(q.label, 140); return f(txt(q.label, 140), n); }));
    }, true) : null);

  // 2. How to start: Simrah designs it, Simrah reviews your sample, or a style.
  const modes = [["ai", "Simrah designs it", "From your logo colours, tone and business"], ...(SAMPLE_OK.has(id) ? [["sample", "Upload a sample", "Simrah reviews it and rebuilds it with your details"]] : []), ["style", "Pick a style", "Start from a ready-made look"]];
  const sampleBox = h("div", { class: "bs-sample", hidden: true }), styleBox = h("div", { class: "bs-styles", hidden: true });
  const pick = h("div", { class: "bs-modes", role: "radiogroup", "aria-label": "How to start" });
  const setMode = (m) => { st.mode = m; sampleBox.hidden = m !== "sample"; styleBox.hidden = m !== "style"; pick.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.m === m))); };
  for (const [m, name, sub] of modes) pick.append(h("button", { type: "button", role: "radio", "data-m": m, "aria-checked": String(m === "ai"), class: "bs-mode", onclick: () => setMode(m) }, h("b", null, name), h("small", null, sub)));
  const file = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp,application/pdf", hidden: true }), prev = h("img", { class: "bs-prev", alt: "Your sample", hidden: true });
  const reviewBox = h("div", { class: "bs-review", hidden: true });
  const keep = h("input", { type: "checkbox" });
  const keepLabel = DOCS.has(id) || id === "letterhead" ? h("label", { class: "bs-check", hidden: true }, keep, h("span", null, DOCS.has(id) ? "It is blank stationery: keep it as the background and line my invoice up in its empty space" : "Keep my sample exactly as my letterhead")) : null;
  const asBg = h("input", { type: "checkbox" });
  const showReview = (r) => {
    reviewBox.hidden = false;
    reviewBox.replaceChildren(h("h3", null, icon("sparkles"), r.seen ? "Simrah's review of your sample" : "What Simrah could read from your sample"),
      r.what ? h("p", null, r.what) : null,
      r.good.length ? h("div", null, h("b", null, "What works"), h("ul", null, ...r.good.map((x) => h("li", null, x)))) : null,
      r.fix.length ? h("div", null, h("b", null, "What Simrah will improve"), h("ul", null, ...r.fix.map((x) => h("li", null, x)))) : null,
      h("div", { class: "bs-swatches" }, ...[r.primary, r.secondary, ...r.palette].filter(hexOk).slice(0, 5).map((c) => h("i", { style: { background: c }, title: c }))),
      h("p", { class: "bw-muted" }, `Simrah keeps its ${r.layout ? r.layout + " layout, " : ""}${r.style ? r.style + " style, " : ""}colours${r.font ? " and " + r.font + " type" : ""}, and puts your details in place. Press Create below.`));
    if (keepLabel) { keepLabel.hidden = false; keep.checked = DOCS.has(id) && r.blank; }
    // Details the sample shows fill only the boxes you left empty.
    const map = { name: "name", tagline: "tagline", address: "address", phone: "phone", email: "email", website: "website" };
    let filled = 0; for (const [k, to] of Object.entries(map)) { const v = txt(r.text?.[k], 160); if (v && fields[to] && !fields[to].value.trim()) { fields[to].value = v; filled++; } }
    if (filled) notify(`Simrah filled ${filled} empty detail${filled === 1 ? "" : "s"} from your sample. Check them above.`);
  };
  file.addEventListener("change", async () => {
    try {
      const fl = file.files[0]; if (!fl) return;
      const d = await imageFile(fl, DOCS.has(id) || id === "letterhead" ? 1240 : 1100); st.sample = d; st.sampleName = fl.name; prev.src = d; prev.hidden = false; st.review = null; st.spots = null; reviewBox.hidden = true; tplBox.hidden = true;
      const pal = await paletteFromImage(d).catch(() => []); if (pal.length) { mem.palette = [...new Set([...pal, ...mem.palette])].slice(0, 5); await api.put("kit:brandmem", mem).catch(() => null); }
      if (st.useTemplate && SPOTS[id]) await markSpots().catch((e) => notify(e.message, true)); else notify("Sample ready. Ask Simrah to review it.");
    } catch (e) { notify(e.message, true); } file.value = "";
  });
  // v2.29 two ways to use an upload: keep it exactly as your template (Simrah only finds where your details go and
  // fits them in), or let Simrah review it and rebuild it with improvements.
  const tplBox = h("div", { class: "bs-review bs-tpl", hidden: true });
  const howRow = h("div", { class: "bs-modes two", role: "radiogroup", "aria-label": "How to use your upload" });
  const drawHow = () => howRow.replaceChildren(...[[true, "Keep my template exactly", "Nothing on it changes. Simrah shows where your details go and fits them in."], [false, "Let Simrah rebuild it", "Simrah reviews it and designs an improved version with your details."]]
    .map(([v, name, sub]) => h("button", { type: "button", role: "radio", class: "bs-mode", "aria-checked": String(st.useTemplate === v), onclick: () => { st.useTemplate = v; drawHow(); tplBox.hidden = !v || !st.spots; reviewBox.hidden = v || !st.review; } }, h("b", null, name), h("small", null, sub))));
  drawHow();
  const showSpots = async () => {
    st.guide = await guides(st.sample, st.spots, DOCS.has(id) || id === "letterhead" ? 1240 : 1080, DOCS.has(id) || id === "letterhead" ? 1754 : Math.round(1080 * (await loadImage(st.sample)).height / (await loadImage(st.sample)).width));
    st.guide.className = "bs-canvas";
    tplBox.hidden = false;
    tplBox.replaceChildren(h("h3", null, icon("sparkles"), "Where your details will appear"),
      h("p", { class: "bw-muted" }, st.spotsSeen === "manual" ? "You placed these yourself. Your template itself stays exactly as it is." : st.spotsSeen ? "Simrah looked at your template and marked its empty places. Your template itself stays exactly as it is." : "Simrah measured the empty space on your template and marked it. Your template itself stays exactly as it is."),
      h("div", { class: "bs-concepts page" }, h("div", { class: "bs-concept" }, st.guide)),
      h("ul", { class: "bs-spot-list" }, ...st.spots.map((s) => h("li", null, h("b", null, s.label), h("small", null, ` · ${Math.round(s.w * 100)}% wide, ${Math.round(s.y * 100)}% from the top`)))),
      h("div", { class: "bw-toolbar" }, action("Adjust the places myself", async () => placeSpots(), true), action("Let Simrah fit them again", markSpots, true)),
      h("p", { class: "bw-muted" }, "Press Create below: your details are written into these places, each sized to fit."));
  };
  const markSpots = async () => { if (!st.sample) throw Error("Choose your template first."); editable(); tplBox.hidden = false; tplBox.replaceChildren(h("p", { class: "bw-muted" }, "Finding the empty places on your template…")); const r = await findSpots(api, id, st.sample, item.name.toLowerCase()); st.spots = r.spots; st.spotsSeen = r.seen; await showSpots(); };
  // v2.30 or place each detail yourself: drag and resize a box for each one on your template.
  const tplSize = async () => { const W = DOCS.has(id) || id === "letterhead" ? 1240 : 1080; if (W === 1240) return [W, 1754]; const im = await loadImage(st.sample); return [W, Math.round(W * im.height / im.width)]; };
  const placeSpots = async () => {
    if (!st.sample) throw Error("Choose your template first."); editable();
    if (!st.spots?.length) st.spots = (await startSpots(id, st.sample)).spots;
    const [W, H] = await tplSize();
    tplBox.hidden = false;
    tplBox.replaceChildren(h("h3", null, icon("move"), "Place your details yourself"),
      h("p", { class: "bw-muted" }, "Each box is where one detail will be written, sized to fit. Your template itself stays exactly as it is."),
      placeEditor({ h, icon }, st.sample, id, st.spots, { W, H, onChange: (s) => { st.spots = s; st.spotsSeen = "manual"; st.guide = null; } }),
      h("div", { class: "bw-toolbar" }, action("Done", async () => { if (!st.spots.length) throw Error("Keep at least one place for your details."); await showSpots(); }), action("Let Simrah fit them instead", markSpots, true)));
  };
  sampleBox.append(h("p", { class: "bw-muted" }, `Upload your own ${item.name.toLowerCase()} template, or one you like (photo, scan, picture or PDF).`),
    file, h("div", { class: "bw-toolbar" }, action("Choose a file", async () => file.click(), true)),
    prev, SPOTS[id] ? howRow : null,
    h("div", { class: "bw-toolbar" },
      SPOTS[id] ? action("Let Simrah fit my details", markSpots, true) : null,
      SPOTS[id] ? action("Place them myself", placeSpots, true) : null,
      action("Ask Simrah to review it", async () => { if (!st.sample) throw Error("Choose your sample first."); editable(); st.useTemplate = false; drawHow(); tplBox.hidden = true; reviewBox.hidden = false; reviewBox.replaceChildren(h("p", { class: "bw-muted" }, "Simrah is looking at your sample…")); st.review = await reviewSample(api, item, brand, st.sample, st.sampleName); showReview(st.review); }, true)),
    tplBox, reviewBox,
    ["flyer", "social"].includes(id) ? h("label", { class: "bs-check" }, asBg, h("span", null, "Use it as the background picture")) : null);
  styleBox.append(...STYLES.map((s) => h("button", { type: "button", class: "bs-style", "aria-pressed": String(s.id === st.style), "data-s": s.id, onclick: () => { st.style = s.id; styleBox.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.s === s.id))); } }, h("span", { class: "bs-sw", style: { background: `linear-gradient(135deg,${s.sw[0]} 55%,${s.sw[1]} 55%)` } }), s.name)));
  const start = card(h("h2", null, "How should Simrah start?"), pick, sampleBox, styleBox);

  const note = h("p", { class: "bw-muted", role: "status" }), result = h("div", { class: "bs-result" }), tweak = h("input", { class: "bw-in", placeholder: "Tell Simrah what to change, e.g. make it bolder, move the logo to the centre, use green" });
  const answers = () => { const a = Object.fromEntries(Object.entries(fields).map(([k, n]) => [k, txt(n.value, 160)])); a.more = [...extra.querySelectorAll("input")].map((n) => [n.dataset.q, txt(n.value, 200)]).filter((x) => x[1]); return a; };
  const saveDetails = async (a) => {
    if (!saveBack.checked) return;
    const patch = {}; for (const [k, , , from] of FIELDS[id]) if (from && a[k] !== undefined && a[k] !== (brand[from] || "") && (a[k] || from !== "name")) patch[from] = a[k];
    if (Object.keys(patch).length) { try { Object.assign(brand, await saveBrand(patch)); } catch (e) { notify(e.message, true); } }
  };

  async function make(change) {
    editable(); const a = answers(), fb = fallbackSpec(id, a, brand, mem); let raw = null, aiNote = "";
    await saveDetails(a);
    if (st.mode === "sample" && SAMPLE_OK.has(id) && !st.sample) throw Error("Choose your sample first, or pick another way to start.");
    if (st.mode === "sample" && st.useTemplate && SPOTS[id]) { if (!st.spots) await markSpots(); note.textContent = ""; return renderTemplate(a); }
    if (st.mode === "sample" && st.sample && !st.review) { note.textContent = "Simrah is reviewing your sample first…"; st.review = await reviewSample(api, item, brand, st.sample, st.sampleName); showReview(st.review); }
    const ev = evidence(brand, mem, !!brand.logo), wantStyle = st.mode === "style" ? st.style : "", rv = st.mode === "sample" ? st.review : null;
    const prompt = `Return ONLY one JSON object, no markdown, no commentary. You are an advanced graphic designer and brand designer for a Nigerian business. Design a ${item.name}. Shape of the JSON: ${SHAPE[id]}. Build one clear focal point and a readable hierarchy; align elements to a consistent grid, use deliberate spacing and whitespace, maintain strong text/background contrast, and keep important content inside safe margins for the chosen size. Use no more than two complementary type families with consistent heading, body, and emphasis roles. Prefer the brand colours; if none fit, choose a restrained palette that suits the audience. Make exact supplied wording easy to read and fit; never add unsupported claims, names, contact details, prices, dates, or logos. Keep supplied details exact. For a logo, favor a distinctive simple silhouette that remains recognizable when small and works in one color. ${wantStyle ? `Use style "${wantStyle}".` : ""}${rv ? ` The owner uploaded a sample; your review of it: ${JSON.stringify({ what: rv.what, keep: rv.good, improve: rv.fix, style: rv.style, layout: rv.layout, primary: rv.primary, secondary: rv.secondary, font: rv.font })}. Keep its layout, style and colours, and make the improvements.` : ""} Variation ${st.seed}.\nBrand: ${JSON.stringify(ev)}\nOwner's details: ${JSON.stringify(a)}${change ? `\nCurrent design: ${JSON.stringify(st.spec)}\nOwner wants this change: ${txt(change, 240)}. Keep everything else.` : ""}`;
    try { raw = parseJson(await ai(id === "ad" ? "ad-copy" : "brand-item", prompt)); if (!raw) aiNote = "Simrah's reply could not be read, so this is a simple version you can still use."; } catch (e) { aiNote = e.message + " This version uses your details and colours without AI."; }
    let spec = cleanSpec(id, raw, fb);
    if (rv) { // the sample's own look wins where Simrah's brief left it open
      if (!raw?.style && rv.style) spec.style = rv.style; if (rv.layout && !raw?.layout) spec.layout = rv.layout; if (hexOk(rv.primary) && !hexOk(raw?.primary)) spec.primary = rv.primary; if (hexOk(rv.secondary) && !hexOk(raw?.secondary)) spec.secondary = rv.secondary; if (rv.font && !raw?.font) spec.font = rv.font; spec.contentTop = rv.contentTop;
    }
    if (id === "stamp") { spec.shape = /rect/i.test(a.shape) ? "rect" : "round"; spec.centre = a.centre || spec.centre; spec.bottom = a.bottom || spec.bottom; spec.inkColor = { Blue: "#1f3f9a", Red: "#c1272d", Black: "#1b1b1b" }[a.ink] || spec.primary; }
    if (id === "letterhead" || id === "card") { for (const k of ["name", "tagline", "address", "phone", "email", "website", "reg", "person", "role", "signatoryName", "signatoryTitle"]) if (a[k]) spec[k] = a[k]; spec.sign = id === "letterhead" && signOn.checked; }
    if (id === "flyer" || id === "social") { const sz = (SIZES[id].find((x) => x[1] === a.size) || SIZES[id][0])[0].split("x").map(Number); spec.w = sz[0]; spec.h = sz[1]; if (!spec.footer) spec.footer = [brand.phone, brand.website].filter(Boolean).join("  "); }
    if (st.mode === "style") spec.style = st.style;
    st.spec = spec; st.seed++; note.textContent = aiNote;
    await render(spec, a);
  }
  // v2.29 your template, unchanged, with your details fitted into the places Simrah marked.
  async function renderTemplate(a) {
    result.replaceChildren(h("p", { class: "bw-muted" }, "Fitting your details into your template…"));
    const page = DOCS.has(id) || id === "letterhead", im = await loadImage(st.sample), W = page ? 1240 : 1080, H = page ? 1754 : Math.round(1080 * im.height / im.width);
    let outs, docB = null;
    if (DOCS.has(id)) {
      await loadSigner(api, brand, appState.user).catch(() => null);
      const body = st.spots.find((s) => s.key === "body") || st.spots[0];
      const r = await docPage(id, { primary: brand.accent, font: brand.font === "serif" ? "serif" : "sans", style: "clean", templateBox: { x: body.x, y: body.y, w: body.w, h: body.h } }, brand, a, st.sample);
      outs = [r.page]; docB = r.brand;
    } else if (id === "letterhead") {
      const sg = signOn.checked ? await loadSigner(api, brand, appState.user).catch(() => null) : null, sigIm = sg?.image ? await loadImage(sg.image).catch(() => null) : null;
      const extra = async (g, s, W2, H2) => {
        if (s.key === "body") return true;
        if (s.key !== "signature") return false;
        if (!signOn.checked) return true;
        const x = s.x * W2, y = s.y * H2, w = s.w * W2, hh = s.h * H2;
        if (sigIm) { const r = Math.min(w * .6 / sigIm.width, hh * .55 / sigIm.height); g.drawImage(sigIm, x, y, sigIm.width * r, sigIm.height * r); }
        fitText(g, [a.signatoryName || sg?.name, a.signatoryTitle || sg?.role].filter(Boolean).join(", ") || "Authorised signatory", { x: s.x, y: s.y + s.h * .6, w: s.w, h: s.h * .38, color: s.color }, W2, H2, { weight: "600", max: 30 });
        return true;
      };
      const sheet = await fillTemplate(st.sample, st.spots, {}, { W, H, extra });
      const body = st.spots.find((s) => s.key === "body");
      const { letterPages } = await import("./export.js");
      const letter = (await letterPages({ ...brand, letterheadImage: st.sample, letterheadBox: body ? { x: body.x, y: body.y, w: body.w, h: body.h } : null }, "Dear Sir or Madam,\n\nThis is how your letters will look on your own letterhead. Simrah writes the text inside its empty area, keeps your design exactly as it is, and signs at the end.\n\nThank you.", "Sample letter"))[0];
      outs = [sheet, letter];
    } else {
      const values = id === "card" ? { person: a.person, role: a.role, phone: a.phone, email: a.email, website: a.website, address: a.address } : { headline: a.what || brand.name, subhead: [a.offer, a.when].filter(Boolean).join(" · "), cta: a.cta, footer: [brand.phone, brand.website].filter(Boolean).join("  ") };
      outs = [await fillTemplate(st.sample, st.spots, values, { W, H })];
    }
    st.spec = { template: true, primary: brand.accent };
    show(outs, st.spec, docB);
  }
  async function render(spec, a = answers()) {
    result.replaceChildren(h("p", { class: "bw-muted" }, "Designing…"));
    if (id === "ad") return renderAd(spec);
    const s = spec.style || st.style, p = spec.primary || palette[0] || brand.accent, th = theme(s, p, spec.secondary), logoIm = brand.logo ? await loadImage(brand.logo).catch(() => null) : null;
    const keepIt = st.mode === "sample" && keep.checked && !!st.sample;
    const sampleBg = st.sample && asBg.checked ? await loadImage(st.sample).catch(() => null) : null;
    let signature = null, seal = null;
    if (id === "letterhead" && spec.sign) { const sg = await loadSigner(api, brand, appState.user).catch(() => null); if (sg?.image) signature = await loadImage(sg.image).catch(() => null); if (sg?.seal) seal = await loadImage(sg.seal).catch(() => null); if (!spec.signatoryName) spec.signatoryName = sg?.name || ""; if (!spec.signatoryTitle) spec.signatoryTitle = sg?.role || ""; }
    const ctx = { th, style: s, logo: logoIm, sampleBg, brand, signature, seal };
    let outs, docB = null;
    if (id === "logo") outs = await logos(ctx, { ...spec, primary: p, secondary: spec.secondary || shade(p, .3) });
    else if (id === "letterhead") outs = keepIt ? [await (async () => { const c = canvas(1240, 1754), g = c.getContext("2d"), im = await loadImage(st.sample); g.fillStyle = "#fff"; g.fillRect(0, 0, 1240, 1754); g.drawImage(im, 0, 0, 1240, 1754); return c; })()] : [await letterhead(ctx, spec)];
    else if (id === "card") outs = await cards(ctx, spec);
    else if (id === "stamp") outs = [stamp(ctx, spec)];
    else if (DOCS.has(id)) { await loadSigner(api, brand, appState.user).catch(() => null); const r = await docPage(id, { ...spec, primary: p }, brand, a, keepIt ? st.sample : ""); outs = [r.page]; docB = r.brand; }
    else outs = [await poster(ctx, spec, spec.w || 1080, spec.h || 1350)];
    st.out = outs; show(outs, spec, docB);
  }
  function show(outs, spec, docB) {
    const pickIdx = { i: 0 };
    const figs = outs.map((c, i) => { c.className = "bs-canvas"; c.setAttribute("role", "img"); c.setAttribute("aria-label", item.name + " preview " + (i + 1)); const fg = h("button", { type: "button", class: "bs-concept", "aria-pressed": String(i === 0), onclick: () => { pickIdx.i = i; figs.forEach((x, j) => x.setAttribute("aria-pressed", String(j === i))); } }, c); return fg; });
    const nm = (i) => `${slug(brand.name)}-${id}${outs.length > 1 ? "-" + (i + 1) : ""}`;
    const useIt = {
      logo: ["Use as my logo", async () => { const c = outs[pickIdx.i]; await saveBrand({ logo: c.toDataURL("image/png"), accent: spec.primary }); mem.palette = [...new Set([spec.primary, spec.secondary, ...mem.palette])].filter(Boolean).slice(0, 5); await api.put("kit:brandmem", mem); notify("This is now your logo. Everything Simrah makes will use it."); }],
      letterhead: ["Use as my letterhead", async () => {
        editable();
        if (spec.template) { const body = st.spots.find((s) => s.key === "body"), sig = st.spots.find((s) => s.key === "signature"); await api.put("studio:letterhead-image", st.sample); await api.put("studio:letterhead-box", { body: body ? { x: body.x, y: body.y, w: body.w, h: body.h } : null, signature: sig || null }); notify("Saved, exactly as you uploaded it. Letters are written inside its empty area and signed at the end."); return; }
        await api.put("studio:letterhead-image", outs[0].toDataURL("image/jpeg", .9)); await api.remove?.("studio:letterhead-box").catch?.(() => null); notify("Saved. Letters you write now use this letterhead."); }],
      stamp: ["Use as my stamp", async () => { editable(); await api.put("studio:business-seal", outs[0].toDataURL("image/png")); notify("Saved as your stamp. It is added beside your signature on documents."); }],
      invoice: ["Use this for my invoices, receipts and quotations", async () => { editable(); await saveBrand({ accent: docB.accent, font: docB.font, layout: docB.layout, templateImage: docB.templateImage, templateBox: docB.templateBox || null, contentTop: docB.contentTop, footer: docB.footer, terms: docB.terms }); notify("Saved. Every new invoice, receipt and quotation uses this design."); }],
    };
    useIt.receipt = useIt.quote = useIt.invoice;
    // In template mode, switch between the finished design and the marked places.
    let guideOn = false;
    const guideBtn = spec.template && st.guide ? action("Show where my details go", async () => { guideOn = !guideOn; const holder = figs[0]; holder.replaceChildren(guideOn ? st.guide : outs[0]); guideBtn.textContent = guideOn ? "Show the finished design" : "Show where my details go"; }, true) : null;
    const bar = h("div", { class: "bw-toolbar" },
      useIt[id] ? action(spec.template && id === "letterhead" ? "Use my template as my letterhead" : spec.template && DOCS.has(id) ? "Use my template for invoices, receipts and quotations" : useIt[id][0], useIt[id][1]) : null, guideBtn,
      action("Download", async () => { const c = outs[pickIdx.i]; download(await blob(c), nm(pickIdx.i) + ".png"); notify("Downloaded."); }, true),
      action("Share", async () => { const c = outs[pickIdx.i]; await share(await blob(c), nm(pickIdx.i) + ".png"); }, true),
      id === "letterhead" || DOCS.has(id) ? action("Download PDF", async () => download(await pdfFromCanvases([outs[0]]), nm(0) + ".pdf"), true) : null,
      action("Save to my creations", async () => { editable(); const c = outs[pickIdx.i], t = canvas(360, Math.round(360 * c.height / c.width)); t.getContext("2d").drawImage(c, 0, 0, t.width, t.height); const k = crypto.randomUUID(); await api.put("kit:asset:" + k, { id: k, item: id, name: item.name, thumb: t.toDataURL("image/jpeg", .7), at: Date.now() }); notify("Saved. Find it in Brand Studio."); }, true));
    const again = h("div", { class: "bs-refine" }, f("Want a change?", tweak), h("div", { class: "bw-toolbar" }, action("Apply change", async () => { if (!tweak.value.trim()) throw Error("Tell Simrah what to change."); const t = tweak.value; tweak.value = ""; await make(t); }), action("Try another look", async () => make("")), ["flyer", "social"].includes(id) && spec.art ? action("Add AI background art", async () => {
      editable(); notify("Creating artwork…"); const r = await api.request("/business/ai/image", { method: "POST", body: { kind: "generate", prompt: `${spec.art}. No text, no logos, photographic, space for text on top.` }, timeout: 120000 }); const src = r.image?.dataUrl || r.image || r.dataUrl; if (typeof src !== "string") throw Error("No artwork came back. Try again."); st.sample = src; asBg.checked = true; await render(spec); notify("Artwork added."); }, true) : null));
    const after = id === "letterhead" ? h("p", { class: "bw-muted" }, "Next: ", h("a", { href: "/business/letterhead", "data-link": "" }, "write a letter on it"), ". Letters end with your signature and stamp.") : DOCS.has(id) ? h("p", { class: "bw-muted" }, "Your signature and stamp are added at the foot automatically. ", h("a", { href: "/business/make-signature", "data-link": "" }, "Set up your signature"), ".") : null;
    result.replaceChildren(h("h2", null, id === "logo" ? "Pick the one you like" : "Your " + item.name.toLowerCase()), h("div", { class: "bs-concepts" + (outs.length > 1 ? " multi" : "") + (DOCS.has(id) || id === "letterhead" ? " page" : "") }, ...figs), bar, after, again);
    result.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }
  function renderAd(spec) {
    const copyCard = (label, arr) => (arr && arr.length ? card(h("h3", null, label), ...arr.map((t) => h("div", { class: "bs-line" }, h("span", null, t), action("Copy", async () => { await navigator.clipboard.writeText(t); notify("Copied."); }, true)))) : null);
    result.replaceChildren(h("h2", null, "Your ad kit"), copyCard("Headlines", spec.headlines), copyCard("Ad texts", spec.texts), copyCard("Video hooks", spec.hooks), copyCard("Call to action", spec.ctas), copyCard("WhatsApp status", spec.status ? [spec.status] : []), copyCard("A week of posts", spec.week), spec.tip ? card(h("h3", null, "Budget tip"), h("p", null, spec.tip)) : null,
      h("div", { class: "bw-toolbar" }, h("a", { href: "/business/make-flyer", "data-link": "", class: "bw-link" }, "Make a flyer from this"), h("a", { href: "/business/make-social", "data-link": "", class: "bw-link" }, "Make a social post")), h("div", { class: "bs-refine" }, f("Want a change?", tweak), h("div", { class: "bw-toolbar" }, action("Apply change", async () => { if (!tweak.value.trim()) throw Error("Tell Simrah what to change."); const t = tweak.value; tweak.value = ""; await make(t); }), action("Write another set", async () => make("")))));
    if (!spec.headlines?.length && !spec.texts?.length) result.prepend(h("p", { class: "bw-muted" }, "Simrah needs a connection and Business AI to write ads. Check Administration → Business AI, or try again."));
  }
  content.append(title(item.name, item.blurb), studioNav(id, has), details, start,
    h("div", { class: "bs-create" }, action(id === "ad" ? "Write my ads" : "Create my " + item.name.toLowerCase(), () => make(""))), note, result);
}

/* ---------------- Signature ---------------- */
// A signature is the owner's own mark, so Simrah never invents one: upload a photo of it (the paper is made
// transparent) or sign on the pad. It is then added to invoices, receipts, quotations and letters automatically.
async function signaturePage({ content, brand, api, notify, title, card, action, editable, saveBrand, has }) {
  const saved = await api.read("/business/signature").catch(() => ({ payload: "" }));
  const ok = (v) => typeof v === "string" && /^data:image\/(?:png|webp);base64,/.test(v);
  let sig = ok(saved.payload) ? saved.payload : ok(localStorage.getItem("business.signature")) ? localStorage.getItem("business.signature") : "";
  const name = h("input", { class: "bw-in", value: brand.signatoryName || appState.user?.name || "", maxlength: 80 }), role = h("input", { class: "bw-in", value: brand.signatoryTitle || "", maxlength: 80, placeholder: "e.g. Managing Director" });
  const auto = h("input", { type: "checkbox", checked: localStorage.getItem("business.autoSign") !== "off" });
  const shown = h("img", { class: "bs-sig-img", alt: "Your signature", src: sig || "", hidden: !sig });
  const previewBox = h("div", { class: "bs-concepts page" });
  // Paper turns transparent: near-white pixels fade out, the ink stays.
  const clearPaper = async (dataUrl) => { const im = await loadImage(dataUrl), c = canvas(im.width, im.height), g = c.getContext("2d"); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i += 4) { const l = (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 3; if (l > 205) d.data[i + 3] = 0; else if (l > 160) d.data[i + 3] = Math.round(255 * (205 - l) / 45); } g.putImageData(d, 0, 0); return c.toDataURL("image/png"); };
  const up = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true });
  up.addEventListener("change", async () => { try { sig = await clearPaper(await imageFile(up.files[0], 600, { png: true })); shown.src = sig; shown.hidden = false; notify("Signature read. Save it below."); } catch (e) { notify(e.message, true); } up.value = ""; });
  // The pad: sign with a finger, stylus or mouse.
  const pad = canvas(900, 300); pad.className = "bs-sig-pad"; const pg = pad.getContext("2d"); let down = false, last = null, inked = false;
  const pos = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * 900 / r.width, (e.clientY - r.top) * 300 / r.height]; };
  pad.addEventListener("pointerdown", (e) => { down = true; last = pos(e); pad.setPointerCapture?.(e.pointerId); });
  pad.addEventListener("pointermove", (e) => { if (!down) return; const p = pos(e); pg.strokeStyle = "#1a2d6b"; pg.lineWidth = 4.5; pg.lineCap = "round"; pg.lineJoin = "round"; pg.beginPath(); pg.moveTo(...last); pg.lineTo(...p); pg.stroke(); last = p; inked = true; });
  ["pointerup", "pointercancel", "pointerleave"].forEach((t) => pad.addEventListener(t, () => { down = false; }));
  const preview = async () => {
    const b = { ...brand, signatoryName: name.value.trim(), signatoryTitle: role.value.trim() };
    const { setDocumentSigner } = await import("./export.js"), seal = await api.get("studio:business-seal").catch(() => null);
    setDocumentSigner({ auto: true, image: sig, seal: ok(seal) ? seal : "", name: b.signatoryName, role: b.signatoryTitle });
    const { page } = await docPage("invoice", { primary: brand.accent, font: brand.font, style: { modern: "clean", bold: "bold", classic: "classic" }[brand.layout] || "clean" }, b, {}, brand.layout === "uploaded" ? brand.templateImage : "");
    page.className = "bs-canvas"; previewBox.replaceChildren(h("button", { type: "button", class: "bs-concept", "aria-pressed": "true" }, page));
  };
  content.append(title("Signature", "Upload or draw your signature once. Simrah adds it, with your stamp, name and title, to invoices, receipts, quotations and letters."),
    studioNav("signature", has),
    card(h("h2", null, "Your signature"), shown, up,
      h("div", { class: "bw-toolbar" }, action("Upload a photo of it", async () => up.click(), true)),
      h("p", { class: "bw-muted" }, "Or sign here with your finger, stylus or mouse:"), pad,
      h("div", { class: "bw-toolbar" }, action("Use what I drew", async () => { if (!inked) throw Error("Sign on the pad first."); sig = pad.toDataURL("image/png"); shown.src = sig; shown.hidden = false; await preview(); }, true), action("Clear the pad", async () => { pg.clearRect(0, 0, 900, 300); inked = false; }, true))),
    card(h("h2", null, "Name and title under it"), h("div", { class: "bw-grid two" }, f("Name", name), f("Title", role)),
      h("label", { class: "bs-check" }, auto, h("span", null, "Sign my invoices, receipts, quotations and letters automatically"))),
    h("div", { class: "bs-create" }, action("Save my signature", async () => {
      editable(); if (!sig) throw Error("Upload or draw your signature first.");
      localStorage.setItem("business.signature", sig); localStorage.setItem("business.autoSign", auto.checked ? "on" : "off");
      await api.request("/business/signature", { method: "POST", body: { payload: sig } });
      await saveBrand({ signatoryName: name.value.trim(), signatoryTitle: role.value.trim() });
      notify("Saved. Your documents are now signed automatically."); await preview();
    })),
    card(h("h2", null, "How it looks on an invoice"), previewBox, h("div", { class: "bw-toolbar" }, h("a", { href: "/business/make-stamp", "data-link": "", class: "bw-link" }, "Add a stamp"), h("a", { href: "/business/make-letterhead", "data-link": "", class: "bw-link" }, "Put it on your letterhead"))));
  if (sig) preview().catch(() => null);
}
