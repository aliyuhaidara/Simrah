// v1.24.1 Deen Academy certificate: an A4 landscape picture in emerald and gold, drawn on the phone so the same
// picture is shown, printed, saved and shared. The wording comes from Administration → Certificates.
import { BADGE, LOGO, drawCredit } from "../poweredBy.js";
import { h } from "../ui.js";
import { ACADEMY_AR_NAME, ACADEMY_NAME } from "./faculties.js";
import { ARABIC, SANS, SERIF, hijriYear, lattice, loadFonts, loadImage, pictureSheet, roundRect, spaced, star8, wrap } from "./canvasArt.js";

const W = 2400, H = 1697;
const EMERALD = "#0a4a38", DEEP = "#062a20", GOLD = "#c9973f", GOLD_LIGHT = "#ecc979", INK = "#14231c", PAPER = "#fbf7ec";
const fill = (text, c, app) => String(text || "").replaceAll("{app}", app).replaceAll("{name}", c.name).replaceAll("{title}", c.title);

function goldGradient(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, "#a8762c"); g.addColorStop(0.35, GOLD_LIGHT); g.addColorStop(0.6, "#b98535"); g.addColorStop(1, "#f1d48e");
  return g;
}

/** Draws the certificate onto a canvas. */
export async function drawCertificate(canvas, c, d = {}, { app = "Simrah", company = "", host = location.host } = {}) {
  await loadFonts();
  const [mark, badge, credit] = await Promise.all([loadImage("/brand/mark.svg"), loadImage(BADGE.png), loadImage(LOGO.wide)]);
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.textBaseline = "alphabetic";

  // The frame: deep emerald with a lattice of gold stars, then the ivory paper inside two gold rules.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0b5240"); bg.addColorStop(0.5, EMERALD); bg.addColorStop(1, DEEP);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  lattice(ctx, 0, 0, W, H, { size: 104, color: "rgba(236,201,121,.22)", line: 2 });
  const M = 92;
  const paper = ctx.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, W * 0.62);
  paper.addColorStop(0, "#fffdf6"); paper.addColorStop(1, "#f3ead3");
  ctx.fillStyle = paper;
  ctx.fillRect(M, M, W - M * 2, H - M * 2);
  ctx.strokeStyle = goldGradient(ctx, M, M, W - M, H - M);
  ctx.lineWidth = 10;
  ctx.strokeRect(M + 5, M + 5, W - M * 2 - 10, H - M * 2 - 10);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(M + 30, M + 30, W - M * 2 - 60, H - M * 2 - 60);
  // A large, faint star behind the words.
  ctx.save();
  ctx.globalAlpha = 0.035;
  ctx.fillStyle = EMERALD;
  star8(ctx, W / 2, H / 2 + 40, 560);
  ctx.fill();
  ctx.globalAlpha = 0.09;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  star8(ctx, W / 2, H / 2 + 40, 470);
  ctx.stroke();
  ctx.restore();
  // Corner stars.
  for (const [x, y] of [[M + 30, M + 30], [W - M - 30, M + 30], [M + 30, H - M - 30], [W - M - 30, H - M - 30]]) {
    ctx.fillStyle = goldGradient(ctx, x - 40, y - 40, x + 40, y + 40);
    star8(ctx, x, y, 40);
    ctx.fill();
    ctx.fillStyle = PAPER;
    star8(ctx, x, y, 22);
    ctx.fill();
    ctx.fillStyle = EMERALD;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
  }

  // The medallion with Simrah's mark.
  const cx = W / 2;
  ctx.fillStyle = goldGradient(ctx, cx - 92, 170, cx + 92, 350);
  star8(ctx, cx, 262, 96);
  ctx.fill();
  ctx.fillStyle = PAPER;
  ctx.beginPath(); ctx.arc(cx, 262, 66, 0, Math.PI * 2); ctx.fill();
  if (mark) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, 262, 60, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(mark, cx - 60, 202, 120, 120);
    ctx.restore();
  }

  ctx.textAlign = "center";
  ctx.fillStyle = EMERALD;
  ctx.font = `700 30px ${SANS}`;
  spaced(ctx, `${app.toUpperCase()} · ${ACADEMY_NAME.toUpperCase()}`, cx, 418, 6);

  // The title: Arabic, then the kicker in spaced capitals between gold rules.
  ctx.save();
  ctx.direction = "rtl";
  ctx.fillStyle = goldGradient(ctx, cx - 300, 440, cx + 300, 560);
  ctx.font = `700 100px ${ARABIC}`;
  ctx.fillText("شَهَادَةُ إِتْمَام", cx, 548);
  ctx.restore();
  ctx.save();
  ctx.direction = "rtl";
  ctx.fillStyle = "#68756d";
  ctx.font = `400 30px ${ARABIC}`;
  ctx.fillText(ACADEMY_AR_NAME, cx, 592);
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.font = `700 50px ${SANS}`;
  const kicker = fill(d.kicker || "Certificate of completion", c, app).toUpperCase();
  spaced(ctx, kicker, cx, 640, 12);
  const kw = Math.min(ctx.measureText(kicker).width + kicker.length * 12, 1500);
  ctx.strokeStyle = goldGradient(ctx, cx - kw, 0, cx + kw, 0);
  ctx.lineWidth = 3;
  for (const dir of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(cx + dir * (kw / 2 + 36), 624); ctx.lineTo(cx + dir * (kw / 2 + 250), 624); ctx.stroke();
    ctx.fillStyle = GOLD;
    star8(ctx, cx + dir * (kw / 2 + 26), 624, 10);
    ctx.fill();
  }

  // Presented to, the name, and what it was for.
  ctx.fillStyle = "#4b5a52";
  ctx.font = `italic 400 40px ${SERIF}`;
  ctx.fillText(fill(d.presented || "This certifies that", c, app), cx, 730);
  let size = 128;
  ctx.font = `italic 700 ${size}px ${SERIF}`;
  while (ctx.measureText(c.name).width > 1600 && size > 70) { size -= 4; ctx.font = `italic 700 ${size}px ${SERIF}`; }
  ctx.fillStyle = DEEP;
  ctx.fillText(c.name, cx, 870);
  const nw = Math.max(ctx.measureText(c.name).width, 700);
  ctx.strokeStyle = goldGradient(ctx, cx - nw / 2, 0, cx + nw / 2, 0);
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx - nw / 2 - 40, 912); ctx.lineTo(cx + nw / 2 + 40, 912); ctx.stroke();

  ctx.fillStyle = "#33433b";
  ctx.font = `400 38px ${SANS}`;
  const body = wrap(ctx, fill(d.body, c, app), 1560);
  body.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, cx, 980 + i * 50));
  let y = 980 + Math.min(body.length, 3) * 50 + 4;
  if (d.note) {
    ctx.fillStyle = "#5b6a62";
    ctx.font = `italic 400 32px ${SERIF}`;
    ctx.fillText(fill(d.note, c, app), cx, y + 30);
    y += 52;
  }
  y += 10;

  // The school in a few figures.
  const avg = c.score;
  // v1.48 graduates of the subjects: lessons, subjects and books (certificates from before keep the year's figures).
  // v1.51 the diploma: lessons, subjects and module exams.
  const stats = c.modules ? [[String(c.lessons), "lessons"], [String(c.faculties || 9), "subjects of Islam"], [String(c.modules), "module exams"]]
    : c.faculties ? [[String(c.lessons), "lessons"], [String(c.faculties), "subjects of Islam"], ...(c.books ? [[String(c.books), c.books === 1 ? "classic book" : "classic books"]] : [])]
    : [[String(c.lessons || 316), "lessons"], [String(c.months || 12), "months of study"], [String(c.quran || 52), "Qur'an lessons"]];
  if (d.showScore !== false && avg != null) stats.push([c.grade ? `${c.grade} · ${avg}%` : `${avg}%`, avg >= 85 ? "with distinction" : c.modules ? "module exams average" : "average score"]);
  const pw = 300, gap = 36, total = stats.length * pw + (stats.length - 1) * gap;
  stats.forEach(([n, label], i) => {
    const x = cx - total / 2 + i * (pw + gap);
    ctx.fillStyle = "rgba(10,74,56,.07)";
    roundRect(ctx, x, y, pw, 112, 22);
    ctx.fill();
    ctx.strokeStyle = "rgba(201,151,63,.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = EMERALD;
    ctx.font = `700 50px ${SANS}`;
    ctx.fillText(n, x + pw / 2, y + 58);
    ctx.fillStyle = "#5b6a62";
    ctx.font = `400 25px ${SANS}`;
    ctx.fillText(label, x + pw / 2, y + 94);
  });

  // The foot: signature, seal, date.
  const footY = H - M - 190;
  ctx.strokeStyle = "rgba(20,35,28,.45)";
  ctx.lineWidth = 2;
  for (const x of [560, W - 560]) { ctx.beginPath(); ctx.moveTo(x - 240, footY); ctx.lineTo(x + 240, footY); ctx.stroke(); }
  ctx.fillStyle = DEEP;
  ctx.font = `italic 400 64px ${SERIF}`;
  ctx.fillText(fill(d.signName || "Simrah", c, app), 560, footY - 22);
  ctx.fillStyle = "#5b6a62";
  ctx.font = `400 28px ${SANS}`;
  ctx.fillText(fill(d.signRole || "{app} study companion", c, app), 560, footY + 44);
  const issued = new Date(c.issuedAt || Date.now());
  ctx.fillStyle = DEEP;
  ctx.font = `700 40px ${SANS}`;
  ctx.fillText(issued.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), W - 560, footY - 26);
  ctx.fillStyle = "#5b6a62";
  ctx.font = `400 28px ${SANS}`;
  ctx.fillText(["Date issued", hijriYear(issued)].filter(Boolean).join(" · "), W - 560, footY + 44);

  // The seal.
  const sy = footY - 8;
  ctx.fillStyle = goldGradient(ctx, cx - 110, sy - 110, cx + 110, sy + 110);
  star8(ctx, cx, sy, 112);
  ctx.fill();
  ctx.fillStyle = EMERALD;
  ctx.beginPath(); ctx.arc(cx, sy, 82, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD_LIGHT;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, sy, 71, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = GOLD_LIGHT;
  ctx.font = `700 19px ${SANS}`;
  spaced(ctx, "DEEN", cx, sy - 22, 4);
  spaced(ctx, "ACADEMY", cx, sy + 2, 3);
  ctx.save();
  ctx.direction = "rtl";
  ctx.font = `700 30px ${ARABIC}`;
  ctx.fillText("خِرِّيج", cx, sy + 44);
  ctx.restore();

  // The check line and the company sticker.
  ctx.fillStyle = "#6c7a72";
  ctx.font = `400 24px ${SANS}`;
  ctx.fillText(`Certificate ${c.id} · Check it at ${host}/cert/${c.id}${company ? ` · ${company}` : ""}`, cx, H - M - 58);
  if (badge) ctx.drawImage(badge, W - M - 190, H - M - 194, 128, 134);
  drawCredit(ctx, credit, M + 92, H - M - 128, 168, { font: SANS });
  if (c.revoked) {
    ctx.save();
    ctx.translate(cx, H / 2);
    ctx.rotate(-0.2);
    ctx.fillStyle = "rgba(180,40,40,.75)";
    ctx.font = `700 160px ${SANS}`;
    ctx.fillText("WITHDRAWN", 0, 0);
    ctx.restore();
  }
  return canvas;
}

/** The certificate as an element: the picture, with its words for screen readers. */
export function deenCertCard(c, d, opts) {
  const canvas = h("canvas");
  const img = h("img", { class: "dn-cert-img", alt: `${c.name}: Deen Academy certificate, ${c.id}` });
  const box = h("figure", { class: "dn-cert" + (c.revoked ? " revoked" : "") }, h("div", { class: "dn-cert-wait" }, h("div", { class: "typing" }, h("span"), h("span"), h("span"))));
  drawCertificate(canvas, c, d, opts).then(() => {
    img.src = canvas.toDataURL("image/png");
    box.replaceChildren(img);
    box._canvas = canvas;
  }).catch(() => box.replaceChildren(h("p", { class: "muted" }, "The certificate couldn't be drawn on this device. Try another browser.")));
  return box;
}

/** "Save as picture": the same picture, to share or keep. */
export async function shareCertificate(c, d, opts) {
  const canvas = await drawCertificate(h("canvas"), c, d, opts);
  await pictureSheet("Your certificate", canvas, { file: `deen-school-certificate-${c.id}.png`, text: `Alhamdulillah! I graduated from Deen Academy on ${opts.app}.` });
}
