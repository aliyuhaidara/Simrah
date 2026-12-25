// v1.26 the two secondary school certificates, drawn on the phone (A4 landscape) so the same picture is shown,
// printed, saved and shared:
//   bece – the BECE (JSS 1 to 3): Nigerian green and gold, each subject with its mark and BECE band.
//   ssce – WAEC, NECO and JAMB (SS 1 to 3): royal navy and gold, a WAEC and NECO grade for each subject, and the
//          JAMB UTME score out of 400.
//   ijmb – v1.63 IJMB A-Level: deep maroon and gold, three subjects with grade and points, and the points out of 16.
// Both are Simrah's own awards for her mock examinations and say so on the paper; the wording comes from
// Administration → Certificates.
import { BADGE, LOGO, drawCredit } from "../poweredBy.js";
import { h } from "../ui.js";
import { SANS, SERIF, loadFonts, loadImage, pictureSheet, roundRect, spaced, wrap } from "../deen/canvasArt.js";

const W = 2400, H = 1697, M = 92;
const fill = (text, c, app) => String(text || "").replaceAll("{app}", app).replaceAll("{name}", c.name).replaceAll("{title}", c.title);
const THEMES = {
  bece: { frame: ["#0d7a45", "#08532f", "#04331d"], ink: "#063d24", soft: "#3f5a4b", line: "rgba(13,122,69,.10)", seal: "#0d7a45", accent: "#0d7a45" },
  ssce: { frame: ["#1a3a8a", "#0d2259", "#061235"], ink: "#0b1d4d", soft: "#45506e", line: "rgba(13,34,89,.09)", seal: "#0d2259", accent: "#1a3a8a" },
  ijmb: { frame: ["#7a1f2b", "#561520", "#330b12"], ink: "#4a1019", soft: "#6e4a50", line: "rgba(122,31,43,.09)", seal: "#561520", accent: "#7a1f2b" },
};
const HEADS = { bece: ["JUNIOR SECONDARY · JSS 1 TO 3", "B E C E", 150], ssce: ["SENIOR SECONDARY · SS 1 TO 3", "WAEC · NECO · JAMB", 124], ijmb: ["ADVANCED LEVEL · DIRECT ENTRY TO 200 LEVEL", "I J M B", 150] };

function gold(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, "#a8762c"); g.addColorStop(0.35, "#f1d48e"); g.addColorStop(0.6, "#b98535"); g.addColorStop(1, "#ecc979");
  return g;
}

/** A guilloche rosette: the fine looping lines printed on banknotes and real certificates. */
function rosette(ctx, cx, cy, R, { loops = 36, color = "rgba(0,0,0,.08)", width = 1.4, petals = 0.32 } = {}) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (let k = 0; k < 3; k++) {
    const r = R * (1 - k * 0.16);
    ctx.beginPath();
    for (let i = 0; i <= 1440; i++) {
      const t = (i / 1440) * Math.PI * 2;
      const rr = r * (1 - petals + petals * Math.cos(loops * t + k));
      const x = cx + rr * Math.cos(t), y = cy + rr * Math.sin(t);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** The frame's border: a band of chevrons (green and white for the BECE), or a gold key pattern (senior). */
function border(ctx, t, kind) {
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, t.frame[0]); bg.addColorStop(0.5, t.frame[1]); bg.addColorStop(1, t.frame[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.strokeStyle = kind === "bece" ? "rgba(255,255,255,.22)" : "rgba(236,201,121,.26)";
  ctx.lineWidth = 3;
  const step = 46;
  for (const [y0, dir] of [[M / 2, 1], [H - M / 2, -1]]) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += step) ctx.lineTo(x, y0 + ((x / step) % 2 ? 14 : -14) * dir);
    ctx.stroke();
  }
  for (const [x0, dir] of [[M / 2, 1], [W - M / 2, -1]]) {
    ctx.beginPath();
    for (let y = 0; y <= H; y += step) ctx.lineTo(x0 + ((y / step) % 2 ? 14 : -14) * dir, y);
    ctx.stroke();
  }
  ctx.restore();
}

function paper(ctx, t) {
  const p = ctx.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, W * 0.62);
  p.addColorStop(0, "#fffef9"); p.addColorStop(1, "#f4eedd");
  ctx.fillStyle = p;
  ctx.fillRect(M, M, W - M * 2, H - M * 2);
  ctx.strokeStyle = gold(ctx, M, M, W - M, H - M);
  ctx.lineWidth = 10;
  ctx.strokeRect(M + 5, M + 5, W - M * 2 - 10, H - M * 2 - 10);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(M + 30, M + 30, W - M * 2 - 60, H - M * 2 - 60);
  // Fine lines across the paper, and a large rosette behind the words.
  ctx.save();
  ctx.strokeStyle = t.line;
  ctx.lineWidth = 1;
  for (let y = M + 40; y < H - M - 40; y += 16) { ctx.beginPath(); for (let x = M + 40; x < W - M - 40; x += 24) ctx.lineTo(x, y + Math.sin(x / 60 + y / 90) * 3); ctx.stroke(); }
  ctx.restore();
  rosette(ctx, W / 2, H / 2 + 60, 520, { color: t.line.replace(/[\d.]+\)$/, ".13)"), loops: 40 });
  for (const [x, y] of [[M + 30, M + 30], [W - M - 30, M + 30], [M + 30, H - M - 30], [W - M - 30, H - M - 30]]) {
    ctx.fillStyle = gold(ctx, x - 36, y - 36, x + 36, y + 36);
    ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = t.frame[1];
    ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.fill();
    rosette(ctx, x, y, 20, { color: "rgba(241,212,142,.9)", loops: 10, width: 1.2 });
  }
}

/** The seal at the foot: a gold rosette with the exam's name. */
function seal(ctx, t, cx, cy, top, bottom, k = 0.82) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  cx = 0; cy = 0;
  ctx.fillStyle = gold(ctx, cx - 120, cy - 120, cx + 120, cy + 120);
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2; const r = i % 2 ? 112 : 124; ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
  ctx.fill();
  ctx.fillStyle = t.seal;
  ctx.beginPath(); ctx.arc(cx, cy, 92, 0, Math.PI * 2); ctx.fill();
  rosette(ctx, cx, cy, 88, { color: "rgba(241,212,142,.35)", loops: 18, width: 1.2 });
  ctx.strokeStyle = "#ecc979";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, 78, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#f6dc9a";
  ctx.textAlign = "center";
  ctx.font = `700 34px ${SANS}`;
  ctx.fillText(top, cx, cy + 4);
  ctx.font = `700 17px ${SANS}`;
  spaced(ctx, bottom, cx, cy + 36, 3);
  ctx.restore();
}

/** A grade chip: gold for the top marks, the certificate's colour for the rest. */
function chip(ctx, t, text, x, y, best) {
  ctx.font = `700 26px ${SANS}`;
  const w = ctx.measureText(text).width + 34;
  ctx.fillStyle = best ? gold(ctx, x - w, y - 30, x, y + 10) : t.accent;
  roundRect(ctx, x - w, y - 32, w, 44, 22);
  ctx.fill();
  ctx.fillStyle = best ? "#3b2a07" : "#fff";
  ctx.textAlign = "center";
  ctx.fillText(text, x - w / 2, y);
  return w;
}

function fitName(ctx, name, max, size = 124) {
  ctx.font = `italic 700 ${size}px ${SERIF}`;
  while (ctx.measureText(name).width > max && size > 64) { size -= 4; ctx.font = `italic 700 ${size}px ${SERIF}`; }
}
function fitText(ctx, text, max, weight, size, min = 18) {
  ctx.font = `${weight} ${size}px ${SANS}`;
  while (ctx.measureText(text).width > max && size > min) { size -= 1; ctx.font = `${weight} ${size}px ${SANS}`; }
}

/** Draws either certificate onto a canvas. */
export async function drawExamCertificate(canvas, c, d = {}, { app = "Simrah", company = "", host = location.host } = {}) {
  await loadFonts();
  const [mark, badge, credit] = await Promise.all([loadImage("/brand/mark.svg"), loadImage(BADGE.png), loadImage(LOGO.wide)]);
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const kind = c.kind === "bece" ? "bece" : c.kind === "ijmb" ? "ijmb" : "ssce";
  const t = THEMES[kind];
  const [stageLine, headline, headSize] = HEADS[kind];
  border(ctx, t, kind);
  paper(ctx, t);
  const cx = W / 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // The head: Simrah's mark, the app and stage, then the exam's name as the title.
  if (mark) ctx.drawImage(mark, cx - 50, 160, 100, 100);
  ctx.fillStyle = t.accent;
  ctx.font = `700 28px ${SANS}`;
  spaced(ctx, `${app.toUpperCase()} · ${stageLine}`, cx, 304, 8);
  ctx.fillStyle = gold(ctx, cx - 600, 330, cx + 600, 470);
  ctx.font = `700 ${headSize}px ${SANS}`;
  ctx.fillText(headline, cx, 450);
  ctx.lineWidth = 2;
  ctx.strokeStyle = t.ink;
  ctx.globalAlpha = 0.25;
  ctx.strokeText(headline, cx, 450);
  ctx.globalAlpha = 1;
  ctx.fillStyle = t.ink;
  ctx.font = `700 40px ${SANS}`;
  const kicker = fill(d.kicker || "Certificate of achievement", c, app).toUpperCase();
  spaced(ctx, kicker, cx, 530, 11);
  const kw = Math.min(ctx.measureText(kicker).width + kicker.length * 11, 1300);
  ctx.strokeStyle = gold(ctx, cx - kw, 0, cx + kw, 0);
  ctx.lineWidth = 3;
  for (const dir of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + dir * (kw / 2 + 24), 516); ctx.lineTo(cx + dir * (kw / 2 + 220), 516); ctx.stroke(); }

  ctx.fillStyle = t.soft;
  ctx.font = `italic 400 36px ${SERIF}`;
  ctx.fillText(fill(d.presented || "This certifies that", c, app), cx, 600);
  fitName(ctx, c.name, 1500, 116);
  ctx.fillStyle = t.ink;
  ctx.fillText(c.name, cx, 718);
  const nw = Math.max(ctx.measureText(c.name).width, 640);
  ctx.strokeStyle = gold(ctx, cx - nw / 2, 0, cx + nw / 2, 0);
  ctx.beginPath(); ctx.moveTo(cx - nw / 2 - 40, 752); ctx.lineTo(cx + nw / 2 + 40, 752); ctx.stroke();
  ctx.fillStyle = "#33433b";
  ctx.font = `400 33px ${SANS}`;
  const body = wrap(ctx, fill(d.body, c, app), 1700);
  body.slice(0, 2).forEach((ln, i) => ctx.fillText(ln, cx, 808 + i * 44));
  let y = 808 + Math.min(body.length, 2) * 44 + 18;

  const subjects = Array.isArray(c.subjects) ? c.subjects : [];
  const showScore = d.showScore !== false;
  if (kind === "ijmb") {
    // Three A-Level subjects with mark, grade and points on the left; the IJMB points on the right.
    const tx = M + 230, tw = 1170, rowH = 76;
    ctx.textAlign = "left";
    ctx.fillStyle = t.soft;
    ctx.font = `700 22px ${SANS}`;
    spaced(ctx, "A-LEVEL SUBJECT", tx + 24 + 90, y + 6, 4);
    ctx.textAlign = "center";
    spaced(ctx, "GRADE", tx + tw - 250, y + 6, 4);
    spaced(ctx, "POINTS", tx + tw - 80, y + 6, 4);
    y += 24;
    subjects.slice(0, 3).forEach((s, i) => {
      const yy = y + i * rowH;
      ctx.fillStyle = i % 2 ? "rgba(122,31,43,.05)" : "rgba(122,31,43,.10)";
      roundRect(ctx, tx, yy, tw, rowH - 12, 18);
      ctx.fill();
      ctx.textAlign = "left";
      ctx.fillStyle = t.ink;
      fitText(ctx, s.name, tw - 520, 700, 32);
      ctx.fillText(s.name, tx + 26, yy + 44);
      if (showScore && s.percent != null) { ctx.textAlign = "right"; ctx.fillStyle = t.soft; ctx.font = `600 26px ${SANS}`; ctx.fillText(`${s.percent}%`, tx + tw - 340, yy + 43); }
      chip(ctx, t, s.grade || "", tx + tw - 214, yy + 46, s.grade === "A");
      ctx.textAlign = "center"; ctx.fillStyle = t.ink; ctx.font = `700 34px ${SANS}`;
      ctx.fillText(String(s.points ?? ""), tx + tw - 80, yy + 46);
    });
    const jx = tx + tw + 60, jw = W - M - 230 - jx, jy = y - 24, jh = 3 * rowH + 12;
    const jg = ctx.createLinearGradient(jx, jy, jx + jw, jy + jh);
    jg.addColorStop(0, "#6e1b27"); jg.addColorStop(1, "#3a0d15");
    ctx.fillStyle = jg;
    roundRect(ctx, jx, jy, jw, jh, 30);
    ctx.fill();
    ctx.strokeStyle = gold(ctx, jx, jy, jx + jw, jy + jh);
    ctx.lineWidth = 3;
    ctx.stroke();
    rosette(ctx, jx + jw - 60, jy + 60, 50, { color: "rgba(241,212,142,.25)", loops: 14, width: 1 });
    ctx.textAlign = "left";
    ctx.fillStyle = "#ecc979";
    ctx.font = `700 22px ${SANS}`;
    spaced(ctx, "IJMB POINTS · MOCK", jx + 34, jy + 50, 4);
    ctx.fillStyle = "#fff";
    ctx.font = `700 110px ${SANS}`;
    const pts = String(c.points ?? "—");
    ctx.fillText(pts, jx + 30, jy + 162);
    const pw = ctx.measureText(pts).width;
    ctx.fillStyle = "#e9c6cb";
    ctx.font = `600 38px ${SANS}`;
    ctx.fillText("/ 16", jx + 44 + pw, jy + 162);
    ctx.fillStyle = "#f6dc9a";
    ctx.font = `600 22px ${SANS}`;
    ctx.fillText("grades + 1 for no F", jx + 34, jy + 206);
    y += 3 * rowH + 6;
    ctx.textAlign = "center";
    ctx.fillStyle = t.accent;
    ctx.font = `700 28px ${SANS}`;
    ctx.fillText([`${subjects.length} A-Level subjects`, c.lessons ? `${c.lessons} lessons` : null, showScore && c.score != null ? `average ${c.score}%` : null].filter(Boolean).join("   ·   "), cx, y + 26);
  } else if (kind === "bece") {
    // Subjects in two columns: name, mark and band.
    const cols = 2, colW = 960, rowH = 64, gap = 40;
    const rows = Math.ceil(Math.min(subjects.length, 12) / cols);
    const x0 = cx - (cols * colW + gap) / 2;
    subjects.slice(0, 12).forEach((s, i) => {
      const col = Math.floor(i / rows), row = i % rows;
      const x = x0 + col * (colW + gap), yy = y + row * rowH;
      ctx.fillStyle = row % 2 ? "rgba(13,122,69,.05)" : "rgba(13,122,69,.10)";
      roundRect(ctx, x, yy, colW, rowH - 10, 16);
      ctx.fill();
      ctx.textAlign = "left";
      ctx.fillStyle = t.ink;
      fitText(ctx, s.name, colW - 360, 700, 28);
      ctx.fillText(s.name, x + 24, yy + 37);
      ctx.textAlign = "right";
      if (showScore && s.percent != null) { ctx.fillStyle = t.soft; ctx.font = `700 28px ${SANS}`; ctx.fillText(`${s.percent}%`, x + colW - 210, yy + 37); }
      chip(ctx, t, s.grade || "Credit", x + colW - 16, yy + 38, s.grade === "Distinction");
    });
    y += rows * rowH + 14;
    ctx.textAlign = "center";
    const facts = [`${subjects.length} subjects`, c.lessons ? `${c.lessons} lessons` : null, showScore && c.score != null ? `average ${c.score}%` : null].filter(Boolean).join("   ·   ");
    ctx.fillStyle = t.accent;
    ctx.font = `700 30px ${SANS}`;
    ctx.fillText(facts, cx, y + 22);
  } else {
    // WAEC and NECO grades for each subject on the left; the JAMB UTME score on the right.
    const tx = M + 150, tw = 1330, rowH = 50;
    ctx.textAlign = "left";
    ctx.fillStyle = t.soft;
    ctx.font = `700 22px ${SANS}`;
    spaced(ctx, "SUBJECT", tx + 20 + 40, y + 6, 4);
    ctx.textAlign = "center";
    spaced(ctx, "WAEC", tx + tw - 300, y + 6, 4);
    spaced(ctx, "NECO", tx + tw - 110, y + 6, 4);
    y += 22;
    subjects.slice(0, 9).forEach((s, i) => {
      const yy = y + i * rowH;
      ctx.fillStyle = i % 2 ? "rgba(13,34,89,.04)" : "rgba(13,34,89,.09)";
      roundRect(ctx, tx, yy, tw, rowH - 8, 14);
      ctx.fill();
      ctx.textAlign = "left";
      ctx.fillStyle = t.ink;
      fitText(ctx, s.name, tw - 470, 700, 27);
      ctx.fillText(s.name, tx + 22, yy + 33);
      const [gw, gn] = s.grades || [];
      for (const [g, p, x] of [[gw, s.waec, tx + tw - 230], [gn, s.neco, tx + tw - 40]]) {
        chip(ctx, t, g || "", x, yy + 35, /^A1|^B2/.test(g || ""));
        if (showScore && p != null) { ctx.textAlign = "right"; ctx.fillStyle = t.soft; ctx.font = `600 22px ${SANS}`; ctx.fillText(`${p}%`, x - 92, yy + 32); }
      }
    });
    // The JAMB panel.
    const jx = tx + tw + 50, jw = W - M - 150 - jx, jy = y - 22, jh = Math.max(380, Math.min(subjects.length, 9) * rowH + 22);
    const jg = ctx.createLinearGradient(jx, jy, jx + jw, jy + jh);
    jg.addColorStop(0, "#132c6e"); jg.addColorStop(1, "#081843");
    ctx.fillStyle = jg;
    roundRect(ctx, jx, jy, jw, jh, 30);
    ctx.fill();
    ctx.strokeStyle = gold(ctx, jx, jy, jx + jw, jy + jh);
    ctx.lineWidth = 3;
    ctx.stroke();
    rosette(ctx, jx + jw - 70, jy + 70, 60, { color: "rgba(241,212,142,.25)", loops: 14, width: 1 });
    ctx.textAlign = "left";
    ctx.fillStyle = "#ecc979";
    ctx.font = `700 22px ${SANS}`;
    spaced(ctx, "JAMB UTME · MOCK", jx + 34, jy + 52, 4);
    const j = c.jamb || {};
    ctx.fillStyle = "#fff";
    ctx.font = `700 104px ${SANS}`;
    ctx.fillText(String(j.total ?? "—"), jx + 30, jy + 160);
    const tw2 = ctx.measureText(String(j.total ?? "—")).width;
    ctx.fillStyle = "#b9c3e6";
    ctx.font = `600 38px ${SANS}`;
    ctx.fillText("/ 400", jx + 44 + tw2, jy + 160);
    (j.subjects || []).slice(0, 4).forEach((s, i) => {
      const yy = jy + 214 + i * 46;
      ctx.textAlign = "left";
      ctx.fillStyle = "#e6ebff";
      fitText(ctx, s.name, jw - 150, 600, 25);
      ctx.fillText(s.name, jx + 34, yy);
      ctx.textAlign = "right";
      ctx.fillStyle = "#f6dc9a";
      ctx.font = `700 25px ${SANS}`;
      ctx.fillText(String(s.percent), jx + jw - 34, yy);
    });
    y += Math.min(subjects.length, 9) * rowH + 8;
    ctx.textAlign = "center";
    ctx.fillStyle = t.accent;
    ctx.font = `700 28px ${SANS}`;
    ctx.fillText([`${subjects.length} credits`, c.lessons ? `${c.lessons} lessons` : null, showScore && c.score != null ? `average ${c.score}%` : null].filter(Boolean).join("   ·   "), tx + tw / 2, y + 26);
  }
  if (d.note) {
    ctx.textAlign = "center";
    ctx.fillStyle = t.soft;
    ctx.font = `italic 400 30px ${SERIF}`;
    // Only when it fits above the seal; a long subject list leaves no room for it.
    const ny = y + 74;
    if (ny < H - M - 330) ctx.fillText(fill(d.note, c, app), cx, ny);
  }

  // The foot: signature, seal, date.
  const footY = H - M - 176;
  ctx.textAlign = "center";
  ctx.strokeStyle = "rgba(20,35,28,.45)";
  ctx.lineWidth = 2;
  for (const x of [560, W - 560]) { ctx.beginPath(); ctx.moveTo(x - 230, footY); ctx.lineTo(x + 230, footY); ctx.stroke(); }
  ctx.fillStyle = t.ink;
  ctx.font = `italic 400 60px ${SERIF}`;
  ctx.fillText(fill(d.signName || "Simrah", c, app), 560, footY - 20);
  ctx.fillStyle = t.soft;
  ctx.font = `400 26px ${SANS}`;
  ctx.fillText(fill(d.signRole || "{app} study companion", c, app), 560, footY + 40);
  ctx.fillStyle = t.ink;
  ctx.font = `700 38px ${SANS}`;
  ctx.fillText(new Date(c.issuedAt || Date.now()).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), W - 560, footY - 24);
  ctx.fillStyle = t.soft;
  ctx.font = `400 26px ${SANS}`;
  ctx.fillText("Date issued", W - 560, footY + 40);
  seal(ctx, t, cx, footY - 34, kind === "bece" ? "BECE" : kind === "ijmb" ? "IJMB" : "SSCE", kind === "bece" ? "JSS 3 · SIMRAH" : kind === "ijmb" ? "A-LEVEL" : "SS 3 · SIMRAH");

  // What it is (and isn't), the check line and the company sticker.
  ctx.fillStyle = "#6c7a72";
  ctx.font = `400 21px ${SANS}`;
  ctx.fillText(`${app}'s own award for its mock examinations. It is not a result or certificate of ${kind === "bece" ? "the BECE" : kind === "ijmb" ? "the IJMB or Ahmadu Bello University" : "WAEC, NECO or JAMB"}.`, cx, H - M - 76);
  ctx.font = `400 23px ${SANS}`;
  ctx.fillText(`Certificate ${c.id} · Check it at ${host}/cert/${c.id}${company ? ` · ${company}` : ""}`, cx, H - M - 44);
  if (badge) ctx.drawImage(badge, W - M - 186, H - M - 200, 122, 128);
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
export function examCertCard(c, d, opts) {
  const canvas = h("canvas");
  const what = c.kind === "bece" ? "BECE certificate" : c.kind === "ijmb" ? "IJMB certificate" : "WAEC, NECO and JAMB certificate";
  const img = h("img", { class: "dn-cert-img", alt: `${c.name}: ${what}, ${c.id}` });
  const box = h("figure", { class: "dn-cert" + (c.revoked ? " revoked" : "") }, h("div", { class: "dn-cert-wait" }, h("div", { class: "typing" }, h("span"), h("span"), h("span"))));
  drawExamCertificate(canvas, c, d, opts).then(() => {
    img.src = canvas.toDataURL("image/png");
    box.replaceChildren(img);
  }).catch(() => box.replaceChildren(h("p", { class: "muted" }, "The certificate couldn't be drawn on this device. Try another browser.")));
  return box;
}

/** "Save as picture": the same picture, to share or keep. */
export async function shareExamCertificate(c, d, opts) {
  const canvas = await drawExamCertificate(h("canvas"), c, d, opts);
  const bece = c.kind === "bece";
  const ijmb = c.kind === "ijmb";
  await pictureSheet("Your certificate", canvas, { file: `${bece ? "bece" : ijmb ? "ijmb" : "waec-neco-jamb"}-certificate-${c.id}.png`,
    text: ijmb ? `I earned my IJMB certificate on ${opts.app}! Three A-Level subjects finished${c.points ? `, ${c.points} points in the mock IJMB` : ""}.` : bece ? `I earned my BECE certificate on ${opts.app}! Every JSS lesson and the mock BECE passed.` : `I earned my WAEC, NECO and JAMB certificate on ${opts.app}! SS 1 to 3 finished, ${c.jamb?.total ? `JAMB mock ${c.jamb.total}/400` : "every mock passed"}.` });
}
