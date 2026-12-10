// v1.29 the learner's own Deen Academy certificate as a preview, before it is earned: their name, the school's numbers and
// their quiz average so far, with "PREVIEW" across it and how many lessons are left.
import { api } from "../api.js";
import { h, icon, sheet, toast } from "../ui.js";
import { drawCertificate } from "./certificate.js";

export async function showDeenCertPreview({ learned = {}, done = 0, total = 316, subjects = 9, books = 0, modules = 0 } = {}) {
  let p;
  try { p = await api.get("/api/certificates/preview/deen", { noOffline: true }); } catch (e) { return toast(e.message); }
  const scores = Object.values(learned).map(Number).filter((x) => x > 0);
  const score = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const c = { id: "PREVIEW", kind: "deen", name: p.name, lessons: total, faculties: subjects, books, modules: modules || null, score, issuedAt: new Date().toISOString() };
  const canvas = h("canvas");
  const box = h("figure", { class: "dn-cert dn-cert-preview" }, h("div", { class: "dn-cert-wait" }, h("div", { class: "typing" }, h("span"), h("span"), h("span"))));
  drawCertificate(canvas, c, p.design || {}, { app: p.app, company: p.company }).then(() => {
    // "PREVIEW" across the middle, and how far they are, so it can't pass for the real one.
    const ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height;
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-0.32);
    ctx.font = "800 300px Inter, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(180, 30, 40, .16)";
    ctx.fillText("PREVIEW", 0, 0);
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(180, 30, 40, .30)";
    ctx.strokeText("PREVIEW", 0, 0);
    ctx.restore();
    const band = `Preview · ${done} of ${total} lessons done · finish them all to earn it`;
    ctx.font = "700 46px Inter, Arial, sans-serif";
    const bw = ctx.measureText(band).width + 90;
    ctx.fillStyle = "rgba(10, 74, 56, .94)";
    ctx.beginPath();
    ctx.roundRect?.((W - bw) / 2, 150, bw, 86, 43) ?? ctx.rect((W - bw) / 2, 150, bw, 86);
    ctx.fill();
    ctx.fillStyle = "#f6e3b0";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(band, W / 2, 194);
    box.replaceChildren(h("img", { class: "dn-cert-img", src: canvas.toDataURL("image/jpeg", 0.9), alt: `Preview of ${p.name}'s Deen Academy certificate` }));
  }).catch(() => box.replaceChildren(h("p", { class: "muted" }, "The preview couldn't be drawn on this device. Try another browser.")));
  await sheet("Your certificate (preview)", () => h("div", { class: "stack" },
    box,
    h("p", { class: "small" }, `This is how your certificate will look, with your name, when you finish all ${total} lessons. ${total - done} to go${score != null ? `, and your quiz average so far is ${score}%` : ""}.`),
    h("p", { class: "tiny muted" }, icon("pencil"), " Your name is printed as it is on your profile. To change it, go to Me → Name, phone, exam date and appearance.")), { cls: "dn-cert-sheet" });
}
