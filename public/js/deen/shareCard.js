// v1.24.1 "Share as picture" for the hadith of the day: a 1080 × 1350 picture in Simrah's emerald and gold, with the
// Arabic, the English, the reference, what it teaches, and (if the learner wants) Simrah's note. Made on the phone.
import { state } from "../main.js";
import { h } from "../ui.js";
import { ARABIC, SANS, SERIF, hijriYear, lattice, loadFonts, loadImage, pictureSheet, roundRect, spaced, star8, wrap } from "./canvasArt.js";

const W = 1080, H = 1350, PAD = 84;
const GOLD = "#e9bd63", GOLD2 = "#f6e7bf";

/** Draws the picture. `note` is Simrah's note ({ note }), left out when null. */
export async function drawHadith(canvas, hd, { note = null, when = new Date() } = {}) {
  await loadFonts();
  const [mark, face] = await Promise.all([loadImage("/brand/mark.svg"), note ? loadImage("/brand/companion-256.jpg") : null]);
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const app = state.config?.appName || "Simrah", who = state.config?.assistantName || "Simrah";

  // The ground: deep emerald, a soft light at the top, and a faint lattice of stars.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#07382b"); bg.addColorStop(0.55, "#0a4a38"); bg.addColorStop(1, "#04241b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.78, 80, 10, W * 0.78, 80, 620);
  glow.addColorStop(0, "rgba(22,201,160,.28)"); glow.addColorStop(1, "rgba(22,201,160,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  lattice(ctx, 0, 0, W, H, { size: 120, color: "rgba(233,189,99,.07)" });
  ctx.strokeStyle = "rgba(233,189,99,.55)";
  ctx.lineWidth = 2;
  roundRect(ctx, 34, 34, W - 68, H - 68, 36);
  ctx.stroke();

  // Header: the mark and the app's name, then "Hadith of the day" and the date.
  if (mark) ctx.drawImage(mark, PAD, 74, 76, 76);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = "#fff";
  ctx.font = `700 34px ${SANS}`;
  ctx.fillText(app, PAD + 96, 112);
  ctx.fillStyle = "rgba(255,255,255,.7)";
  ctx.font = `400 24px ${SANS}`;
  ctx.fillText("My Deen", PAD + 96, 144);
  ctx.textAlign = "right";
  ctx.fillStyle = GOLD;
  ctx.font = `700 22px ${SANS}`;
  spaced(ctx, String(hd.kicker || "HADITH OF THE DAY").toUpperCase(), W - PAD - 6, 106, 4);
  ctx.fillStyle = "rgba(255,255,255,.72)";
  ctx.font = `400 23px ${SANS}`;
  const date = when.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  ctx.fillText([date, hijriYear(when)].filter(Boolean).join(" · "), W - PAD, 142);

  // The body, sized to fit: shrink everything a little at a time until it does.
  const maxW = W - PAD * 2;
  const footY = H - 150;
  // Short hadith are drawn larger, long ones smaller.
  let s = 1.3, plan;
  for (; s > 0.55; s -= 0.04) {
    plan = layout(ctx, hd, note, maxW, s, who);
    if (196 + plan.height <= footY - 30) break;
  }
  let y = 196 + Math.max(0, (footY - 30 - 196 - plan.height) / 2);
  for (const step of plan.steps) y = step(y);

  // Footer: a thin rule with a star, the app and the address.
  ctx.strokeStyle = "rgba(233,189,99,.5)";
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(PAD, footY); ctx.lineTo(W / 2 - 26, footY); ctx.moveTo(W / 2 + 26, footY); ctx.lineTo(W - PAD, footY); ctx.stroke();
  ctx.fillStyle = GOLD;
  star8(ctx, W / 2, footY, 13);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff";
  ctx.font = `700 26px ${SANS}`;
  ctx.fillText(`${app} · ${location.host}`, W / 2, footY + 50);
  ctx.fillStyle = "rgba(255,255,255,.6)";
  ctx.font = `400 20px ${SANS}`;
  ctx.fillText("“Whoever guides to good gets the reward of the one who does it” (Sahih Muslim 1893)", W / 2, footY + 82);
  return canvas;

  function layout(c, hd, note, maxW, s, who) {
    const steps = [];
    let height = 0;
    const block = (hgt, draw) => { height += hgt; steps.push((y) => { draw(y); return y + hgt; }); };
    if (hd.ar) {
      const size = Math.round(50 * s), lh = Math.round(size * 1.75);
      c.font = `400 ${size}px ${ARABIC}`;
      c.direction = "rtl";
      const lines = wrap(c, hd.ar, maxW - 20);
      c.direction = "ltr";
      block(lines.length * lh + 18 * s, (y) => {
        c.save();
        c.direction = "rtl";
        c.textAlign = "center";
        c.fillStyle = GOLD2;
        c.font = `400 ${size}px ${ARABIC}`;
        lines.forEach((ln, i) => c.fillText(ln, W / 2, y + size + i * lh));
        c.restore();
      });
    }
    {
      const size = Math.round(40 * s), lh = Math.round(size * 1.38);
      c.font = `italic 400 ${size}px ${SERIF}`;
      const lines = wrap(c, `“${hd.en}”`, maxW);
      block(lines.length * lh + 22 * s, (y) => {
        c.textAlign = "center";
        c.fillStyle = "#fff";
        c.font = `italic 400 ${size}px ${SERIF}`;
        lines.forEach((ln, i) => c.fillText(ln, W / 2, y + size + i * lh));
      });
    }
    block(Math.round(56 * s), (y) => {
      c.textAlign = "center";
      c.fillStyle = GOLD;
      c.font = `700 ${Math.round(26 * s)}px ${SANS}`;
      c.fillText(hd.ref, W / 2, y + 30 * s);
    });
    const panel = (label, text, size, withFace) => {
      const pad = 30 * s, inner = maxW - pad * 2 - (withFace ? 96 * s : 0), lh = Math.round(size * 1.42);
      c.font = `400 ${size}px ${SANS}`;
      const lines = wrap(c, text, inner);
      const hgt = pad * 2 + 34 * s + lines.length * lh;
      block(hgt + 22 * s, (y) => {
        c.fillStyle = "rgba(255,255,255,.07)";
        roundRect(c, PAD, y, maxW, hgt, 26);
        c.fill();
        c.strokeStyle = "rgba(233,189,99,.28)";
        c.lineWidth = 1.5;
        c.stroke();
        let x = PAD + pad;
        if (withFace && face) {
          c.save();
          c.beginPath(); c.arc(x + 36 * s, y + pad + 36 * s, 36 * s, 0, Math.PI * 2); c.clip();
          c.drawImage(face, x, y + pad, 72 * s, 72 * s);
          c.restore();
          c.strokeStyle = GOLD; c.lineWidth = 3;
          c.beginPath(); c.arc(x + 36 * s, y + pad + 36 * s, 36 * s, 0, Math.PI * 2); c.stroke();
          x += 96 * s;
        }
        c.textAlign = "left";
        c.fillStyle = GOLD;
        c.font = `700 ${Math.round(20 * s)}px ${SANS}`;
        spaced(c, label.toUpperCase(), x, y + pad + 18 * s, 3);
        c.fillStyle = "rgba(255,255,255,.92)";
        c.font = `400 ${size}px ${SANS}`;
        lines.forEach((ln, i) => c.fillText(ln, x, y + pad + 34 * s + size + i * lh));
      });
    };
    if (hd.meaning) panel(hd.meaningLabel || "What it teaches", hd.meaning, Math.round(28 * s), false);
    if (note?.note) panel(`${who}'s note`, note.note, Math.round(27 * s), true);
    return { height, steps };
  }
}

/** v2.21 a dua or dhikr as a picture and text: the Arabic, how to say it, the meaning and its source. */
export async function shareDuaPicture(x, { kicker = "A dua to keep" } = {}) {
  const canvas = h("canvas");
  const card = { id: x.id, ar: x.ar, en: x.en, ref: [x.title, x.src].filter(Boolean).join(" · "), meaning: x.tr, meaningLabel: "Say it", kicker };
  await drawHadith(canvas, card);
  const { deenText } = await import("../shareHub.js");
  await pictureSheet(x.title || "Share the dua", canvas, {
    file: `simrah-dua-${x.id || "dua"}.png`,
    text: deenText({ arabic: x.ar, transliteration: x.tr, translation: x.en, reference: [x.title, x.src].filter(Boolean).join(" · ") }),
    url: x.id ? `/deen/duas?open=${encodeURIComponent(x.id)}` : "/deen/duas",
  });
}

/** Opens the picture in a sheet to share or save; Simrah's note can be left out (it's personal). */
export async function shareHadithPicture(hd, note = null) {
  const canvas = h("canvas");
  let withNote = !!note?.note;
  await drawHadith(canvas, hd, { note: withNote ? note : null });
  const who = state.config?.assistantName || "Simrah";
  const { deenText } = await import("../shareHub.js");
  await pictureSheet("Share the hadith", canvas, {
    file: `hadith-${hd.id || "of-the-day"}.png`,
    text: deenText({ arabic: hd.ar && hd.ar.length < 600 ? hd.ar : "", translation: hd.en, reference: hd.ref }),
    url: hd.link || "",
    redraw: () => drawHadith(canvas, hd, { note: withNote ? note : null }),
    extra: note?.note ? (refresh) => h("label", { class: "row small", style: { gap: "8px", marginTop: "10px" } },
      h("input", { type: "checkbox", checked: true, onchange: (e) => { withNote = e.target.checked; refresh(); } }), `Include ${who}'s note to me`) : null,
  });
}
