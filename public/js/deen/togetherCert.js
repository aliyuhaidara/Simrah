// v1.25 the certificates for a year of Nikah (a couple) and of Usrah (a family): A4 landscape pictures drawn on the
// phone, each with its own look. Nikah: rose and gold, an arch and two joined rings, both names. Usrah: midnight and
// gold, a family tree with a leaf for each member. Every member keeps their own copy; the wording comes from
// Administration → Certificates.
import { BADGE, LOGO, drawCredit } from "../poweredBy.js";
import { h } from "../ui.js";
import { ARABIC, SANS, SERIF, hijriYear, lattice, loadFonts, loadImage, pictureSheet, roundRect, spaced, star8, wrap } from "./canvasArt.js";

const W = 2400, H = 1697, M = 92;
const ROLE = { husband: "Husband", wife: "Wife", father: "Father", mother: "Mother", son: "Son", daughter: "Daughter", grandfather: "Grandfather", grandmother: "Grandmother", guardian: "Guardian" };
const LOOK = {
  nikah: { frame: ["#6b2537", "#4a1626", "#2c0c16"], paper: ["#fffaf6", "#f6e5dc"], ink: "#3a1220", accent: "#7a2a3c", soft: "rgba(122,42,60,.07)", gold: ["#a8762c", "#f0cf8a", "#b98535", "#f6dca6"], arabic: "مَوَدَّةً وَرَحْمَةً", tag: "NIKAH · MAWADDAH WA RAHMAH", seal: ["NIKAH", "A YEAR", "عَامٌ مَعًا"], verse: { ar: "وَجَعَلَ بَيْنَكُمْ مَوَدَّةً وَرَحْمَةً", ref: "Ar-Rum 30:21" } },
  usrah: { frame: ["#1b335c", "#10223f", "#081326"], paper: ["#fffdf7", "#efe8d6"], ink: "#0f1f3a", accent: "#1d3f73", soft: "rgba(29,63,115,.07)", gold: ["#a8762c", "#ecc979", "#b98535", "#f1d48e"], arabic: "الأُسْرَة", tag: "USRAH · THE FAMILY CIRCLE", seal: ["USRAH", "A YEAR", "الأُسْرَة"], verse: { ar: "أَلْحَقْنَا بِهِمْ ذُرِّيَّتَهُمْ", ref: "At-Tur 52:21" } },
};
const fill = (text, c, app) => String(text || "").replaceAll("{app}", app).replaceAll("{name}", c.name).replaceAll("{title}", c.title);
const firstName = (n) => String(n || "").trim().split(/\s+/)[0] || "";

function gold(ctx, L, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, L.gold[0]); g.addColorStop(0.35, L.gold[1]); g.addColorStop(0.6, L.gold[2]); g.addColorStop(1, L.gold[3]);
  return g;
}

/** An arch (the shape of a mihrab) across the top of the paper, for Nikah. */
function arch(ctx, cx, top, w, bottom) {
  const r = w / 2;
  ctx.beginPath();
  ctx.moveTo(cx - r, bottom);
  ctx.lineTo(cx - r, top + r * 0.9);
  ctx.quadraticCurveTo(cx - r, top + r * 0.15, cx, top);
  ctx.quadraticCurveTo(cx + r, top + r * 0.15, cx + r, top + r * 0.9);
  ctx.lineTo(cx + r, bottom);
}

/** Two joined rings with a small star above, for Nikah. */
function rings(ctx, L, cx, cy) {
  ctx.lineWidth = 12;
  ctx.strokeStyle = gold(ctx, L, cx - 120, cy - 80, cx + 120, cy + 80);
  for (const dx of [-38, 38]) { ctx.beginPath(); ctx.arc(cx + dx, cy, 62, 0, Math.PI * 2); ctx.stroke(); }
  ctx.fillStyle = gold(ctx, L, cx - 20, cy - 110, cx + 20, cy - 70);
  star8(ctx, cx, cy - 92, 20);
  ctx.fill();
}

/** A family tree with a leaf for each member (their initial inside), for Usrah. */
function tree(ctx, L, cx, cy, members) {
  const g = gold(ctx, L, cx - 160, cy - 120, cx + 160, cy + 120);
  ctx.strokeStyle = g; ctx.fillStyle = g; ctx.lineCap = "round";
  ctx.lineWidth = 14;
  ctx.beginPath(); ctx.moveTo(cx, cy + 92); ctx.lineTo(cx, cy - 4); ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(cx - 70, cy + 98); ctx.quadraticCurveTo(cx, cy + 84, cx + 70, cy + 98); ctx.stroke();
  const list = members.slice(0, 9);
  const n = Math.max(1, list.length);
  list.forEach((m, i) => {
    const a = Math.PI + (Math.PI * (i + 1)) / (n + 1);
    const rx = n > 5 ? 190 : 150, ry = 78;
    const x = cx + Math.cos(a) * rx, y = cy - 6 + Math.sin(a) * ry;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx, cy - 4); ctx.quadraticCurveTo((cx + x) / 2, cy - 4, x, y); ctx.stroke();
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = L.frame[1];
    ctx.font = `700 28px ${SANS}`;
    ctx.textAlign = "center";
    ctx.fillText(firstName(m.name).slice(0, 1).toUpperCase(), x, y + 10);
  });
}

/** Draws a Nikah or Usrah certificate onto a canvas. */
export async function drawTogetherCert(canvas, c, d = {}, { app = "Simrah", company = "", host = location.host } = {}) {
  // v1.55 the academies' diplomas: the same looks, with "diploma" on the seal and the academy's figures.
  const dip = /dip$/.test(c.kind);
  const base = LOOK[c.kind.replace(/dip$/, "")] || LOOK.usrah;
  const L = dip ? { ...base, tag: c.kind.startsWith("nikah") ? "THE NIKAH ACADEMY" : "THE USRAH ACADEMY", seal: [base.seal[0], "DIPLOMA", "شَهَادَة"] } : base;
  const couple = c.kind.startsWith("nikah");
  await loadFonts();
  const [mark, badge, credit] = await Promise.all([loadImage("/brand/mark.svg"), loadImage(BADGE.png), loadImage(LOGO.wide)]);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.textBaseline = "alphabetic";
  const cx = W / 2;
  const members = Array.isArray(c.members) ? c.members : [];

  // The frame and the paper.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, L.frame[0]); bg.addColorStop(0.5, L.frame[1]); bg.addColorStop(1, L.frame[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  lattice(ctx, 0, 0, W, H, { size: 104, color: "rgba(236,201,121,.2)", line: 2 });
  const paper = ctx.createRadialGradient(cx, H / 2, 200, cx, H / 2, W * 0.62);
  paper.addColorStop(0, L.paper[0]); paper.addColorStop(1, L.paper[1]);
  ctx.fillStyle = paper;
  ctx.fillRect(M, M, W - M * 2, H - M * 2);
  ctx.strokeStyle = gold(ctx, L, M, M, W - M, H - M);
  ctx.lineWidth = 10;
  ctx.strokeRect(M + 5, M + 5, W - M * 2 - 10, H - M * 2 - 10);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(M + 30, M + 30, W - M * 2 - 60, H - M * 2 - 60);
  // Nikah: a gold arch over the words. Usrah: a soft star behind them.
  ctx.save();
  if (couple) {
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = gold(ctx, L, cx - 900, 150, cx + 900, H);
    ctx.lineWidth = 4;
    arch(ctx, cx, 150, 1840, H - M - 70);
    ctx.stroke();
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 2;
    arch(ctx, cx, 178, 1790, H - M - 70);
    ctx.stroke();
  } else {
    ctx.globalAlpha = 0.022;
    ctx.fillStyle = L.accent;
    star8(ctx, cx, H / 2 + 60, 560);
    ctx.fill();
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = L.gold[0];
    ctx.lineWidth = 4;
    star8(ctx, cx, H / 2 + 60, 480);
    ctx.stroke();
  }
  ctx.restore();
  for (const [x, y] of [[M + 30, M + 30], [W - M - 30, M + 30], [M + 30, H - M - 30], [W - M - 30, H - M - 30]]) {
    ctx.fillStyle = gold(ctx, L, x - 40, y - 40, x + 40, y + 40);
    star8(ctx, x, y, 40); ctx.fill();
    ctx.fillStyle = L.paper[0];
    star8(ctx, x, y, 22); ctx.fill();
    ctx.fillStyle = L.accent;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
  }

  // The emblem, the tag line and the Arabic title.
  if (couple) rings(ctx, L, cx, 290); else tree(ctx, L, cx, 288, members);
  ctx.textAlign = "center";
  ctx.fillStyle = L.accent;
  ctx.font = `700 28px ${SANS}`;
  spaced(ctx, `${app.toUpperCase()} · ${L.tag}`, cx, 440, 8);
  ctx.save();
  ctx.direction = "rtl";
  ctx.fillStyle = gold(ctx, L, cx - 300, 450, cx + 300, 570);
  ctx.font = `700 92px ${ARABIC}`;
  ctx.fillText(L.arabic, cx, 556);
  ctx.restore();
  ctx.fillStyle = L.ink;
  ctx.font = `700 44px ${SANS}`;
  const kicker = fill(d.kicker, c, app).toUpperCase();
  spaced(ctx, kicker, cx, 640, 11);
  const kw = Math.min(ctx.measureText(kicker).width + kicker.length * 11, 1400);
  ctx.strokeStyle = gold(ctx, L, cx - kw, 0, cx + kw, 0);
  ctx.lineWidth = 3;
  for (const dir of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(cx + dir * (kw / 2 + 34), 626); ctx.lineTo(cx + dir * (kw / 2 + 220), 626); ctx.stroke();
    ctx.fillStyle = L.gold[1];
    star8(ctx, cx + dir * (kw / 2 + 24), 626, 9); ctx.fill();
  }

  // Who: both names for a couple; the family's name and each member for a family.
  ctx.fillStyle = "#5a5552";
  ctx.font = `italic 400 38px ${SERIF}`;
  ctx.fillText(fill(d.presented, c, app), cx, 722);
  let y;
  if (couple) {
    const pair = members.length >= 2 ? members.slice(0, 2).map((m) => m.name) : [c.name];
    const line = pair.join("  &  ");
    let size = 112;
    ctx.font = `italic 700 ${size}px ${SERIF}`;
    while (ctx.measureText(line).width > 1700 && size > 64) { size -= 4; ctx.font = `italic 700 ${size}px ${SERIF}`; }
    if (pair.length === 2) {
      const [a, b] = pair, amp = "  &  ";
      const wa = ctx.measureText(a).width, wm = ctx.measureText(amp).width, wb = ctx.measureText(b).width;
      let x = cx - (wa + wm + wb) / 2;
      ctx.textAlign = "left";
      ctx.fillStyle = L.ink; ctx.fillText(a, x, 852); x += wa;
      ctx.fillStyle = gold(ctx, L, x, 780, x + wm, 860); ctx.fillText(amp, x, 852); x += wm;
      ctx.fillStyle = L.ink; ctx.fillText(b, x, 852);
      ctx.textAlign = "center";
    } else { ctx.fillStyle = L.ink; ctx.fillText(line, cx, 852); }
    y = 900;
  } else {
    const fam = c.circle || c.title;
    let size = 112;
    ctx.font = `italic 700 ${size}px ${SERIF}`;
    while (ctx.measureText(fam).width > 1600 && size > 64) { size -= 4; ctx.font = `italic 700 ${size}px ${SERIF}`; }
    ctx.fillStyle = L.ink;
    ctx.fillText(fam, cx, 846);
    ctx.fillStyle = L.accent;
    ctx.font = `600 31px ${SANS}`;
    const who = wrap(ctx, members.map((m) => `${firstName(m.name)} (${ROLE[m.role] || m.role})`).join("  ·  "), 1600);
    who.slice(0, 2).forEach((ln, i) => ctx.fillText(ln, cx, 906 + i * 42));
    y = 906 + Math.min(2, who.length) * 42 - 10;
  }
  const nw = 900;
  ctx.strokeStyle = gold(ctx, L, cx - nw / 2, 0, cx + nw / 2, 0);
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx - nw / 2, y); ctx.lineTo(cx + nw / 2, y); ctx.stroke();

  ctx.fillStyle = "#3d3a38";
  ctx.font = `400 36px ${SANS}`;
  const body = wrap(ctx, fill(d.body, c, app), 1560);
  body.slice(0, 2).forEach((ln, i) => ctx.fillText(ln, cx, y + 62 + i * 48));
  y += 62 + Math.min(body.length, 2) * 48;
  // The verse, in Arabic with its reference.
  ctx.save();
  ctx.direction = "rtl";
  ctx.fillStyle = L.accent;
  ctx.font = `400 46px ${ARABIC}`;
  ctx.fillText(L.verse.ar, cx, y + 26);
  ctx.restore();
  ctx.fillStyle = "#6a6461";
  ctx.font = `italic 400 26px ${SERIF}`;
  ctx.fillText(`${L.verse.ref}${d.note ? `  ·  ${fill(d.note, c, app)}` : ""}`, cx, y + 70);
  y += 98;

  // The year in figures.
  const since = c.since ? new Date(c.since) : null;
  // v1.49 circles that also passed every subject of Deen Academy show it instead of the months.
  const stats = dip ? [[String(c.lessons || 72), "lessons together"], [String(c.faculties || 9), "subjects passed"]]
    : [[String(c.sessions || 52), couple ? "sessions together" : "family sessions"], c.faculties ? [String(c.faculties), "subjects of Islam passed"] : ["12", "months"]];
  if (dip && d.showScore !== false && c.score != null) stats.push([`${c.score}%`, "exam average"]);
  if (!couple) stats.push([String(members.length || ""), "in the family"]);
  if (since && !Number.isNaN(since.getTime())) stats.push([since.toLocaleDateString("en-GB", { month: "short", year: "numeric" }), "began"]);
  const pw = 290, gap = 32, total = stats.length * pw + (stats.length - 1) * gap;
  stats.forEach(([n, label], i) => {
    const x = cx - total / 2 + i * (pw + gap);
    ctx.fillStyle = L.soft;
    roundRect(ctx, x, y, pw, 100, 22); ctx.fill();
    ctx.strokeStyle = "rgba(201,151,63,.55)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = L.accent;
    ctx.font = `700 44px ${SANS}`;
    ctx.fillText(n, x + pw / 2, y + 52);
    ctx.fillStyle = "#6a6461";
    ctx.font = `400 24px ${SANS}`;
    ctx.fillText(label, x + pw / 2, y + 84);
  });

  // The foot: signature, seal, date; then whose copy this is, and how to check it.
  const footY = H - M - 196;
  ctx.strokeStyle = "rgba(40,30,30,.4)";
  ctx.lineWidth = 2;
  for (const x of [560, W - 560]) { ctx.beginPath(); ctx.moveTo(x - 230, footY); ctx.lineTo(x + 230, footY); ctx.stroke(); }
  ctx.fillStyle = L.ink;
  ctx.font = `italic 400 60px ${SERIF}`;
  ctx.fillText(fill(d.signName || "Simrah", c, app), 560, footY - 22);
  ctx.fillStyle = "#6a6461";
  ctx.font = `400 27px ${SANS}`;
  ctx.fillText(fill(d.signRole || "{app} study companion", c, app), 560, footY + 42);
  const issued = new Date(c.issuedAt || Date.now());
  ctx.fillStyle = L.ink;
  ctx.font = `700 38px ${SANS}`;
  ctx.fillText(issued.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), W - 560, footY - 26);
  ctx.fillStyle = "#6a6461";
  ctx.font = `400 27px ${SANS}`;
  ctx.fillText(["Date issued", hijriYear(issued)].filter(Boolean).join(" · "), W - 560, footY + 42);
  const sy = footY - 10;
  ctx.fillStyle = gold(ctx, L, cx - 110, sy - 110, cx + 110, sy + 110);
  star8(ctx, cx, sy, 108); ctx.fill();
  ctx.fillStyle = L.frame[1];
  ctx.beginPath(); ctx.arc(cx, sy, 80, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = L.gold[1]; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, sy, 69, 0, Math.PI * 2); ctx.stroke();
  if (mark) { ctx.save(); ctx.globalAlpha = 0.12; ctx.drawImage(mark, cx - 56, sy - 56, 112, 112); ctx.restore(); }
  ctx.fillStyle = L.gold[1];
  ctx.font = `700 20px ${SANS}`;
  spaced(ctx, L.seal[0], cx, sy - 24, 4);
  spaced(ctx, L.seal[1], cx, sy + 2, 4);
  ctx.save();
  ctx.direction = "rtl";
  ctx.font = `700 28px ${ARABIC}`;
  ctx.fillText(L.seal[2], cx, sy + 42);
  ctx.restore();
  ctx.fillStyle = "#77706c";
  ctx.font = `400 23px ${SANS}`;
  ctx.fillText(`This copy belongs to ${c.name} · Certificate ${c.id} · Check it at ${host}/cert/${c.id}${company ? ` · ${company}` : ""}`, cx, H - M - 56);
  if (badge) ctx.drawImage(badge, W - M - 186, H - M - 190, 124, 130);
  drawCredit(ctx, credit, M + 92, H - M - 128, 168, { font: SANS });
  if (c.revoked) {
    ctx.save();
    ctx.translate(cx, H / 2); ctx.rotate(-0.2);
    ctx.fillStyle = "rgba(180,40,40,.75)";
    ctx.font = `700 160px ${SANS}`;
    ctx.fillText("WITHDRAWN", 0, 0);
    ctx.restore();
  }
  return canvas;
}

/** The certificate as an element (the picture, with its words for screen readers). */
export function togetherCertCard(c, d, opts) {
  const canvas = h("canvas");
  const img = h("img", { class: "dn-cert-img", alt: `${c.kind.startsWith("nikah") ? "Nikah" : "Usrah"} ${/dip$/.test(c.kind) ? "Academy diploma" : "year certificate"}: ${c.circle || c.title}, ${c.id}` });
  const box = h("figure", { class: "dn-cert" + (c.revoked ? " revoked" : "") }, h("div", { class: "dn-cert-wait" }, h("div", { class: "typing" }, h("span"), h("span"), h("span"))));
  drawTogetherCert(canvas, c, d, opts).then(() => { img.src = canvas.toDataURL("image/png"); box.replaceChildren(img); })
    .catch(() => box.replaceChildren(h("p", { class: "muted" }, "The certificate couldn't be drawn on this device. Try another browser.")));
  return box;
}

/** "Save as picture". */
export async function shareTogetherCert(c, d, opts) {
  const canvas = await drawTogetherCert(h("canvas"), c, d, opts);
  const couple = c.kind.startsWith("nikah");
  if (/dip$/.test(c.kind)) return pictureSheet("Your diploma", canvas, { file: `${couple ? "nikah" : "usrah"}-academy-diploma-${c.id}.png`, text: couple ? `Alhamdulillah! We completed the Nikah Academy together on ${opts.app}.` : `Alhamdulillah! Our family completed the Usrah Academy together on ${opts.app}.` });
  await pictureSheet("Your certificate", canvas, { file: `${couple ? "nikah" : "usrah"}-year-certificate-${c.id}.png`, text: couple ? `Alhamdulillah! We completed a year of learning the deen together on ${opts.app}.` : `Alhamdulillah! Our family completed a year of Usrah on ${opts.app}.` });
}
