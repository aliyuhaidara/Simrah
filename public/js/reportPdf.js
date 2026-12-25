// v2.73 Usage, cost & activity reports in the Simrah template: her portrait and name at the top, the person's own
// profile picture, cost and activity tiles, cost per day, the hours they work, every task by area, and recent activity.
// Pages are drawn on A4 canvases (150 dpi) and bound into a PDF with an invisible text layer, like every Simrah PDF.
import { taskName, areaOf } from "./aiTasks.js";
import { drawPortrait, portraitImage, portraitBytes, drawBadge, badgeImage, badgeBytes, logoImage, LOGO_RATIO } from "./docs/brand.js";
import { CAPTION } from "./poweredBy.js";

const W = 1240, H = 1754, M = 96;
const SANS = '"Segoe UI", Roboto, "Noto Sans", Arial, sans-serif', SERIF = 'Georgia, "Times New Roman", "Noto Serif", serif';
const C = { navy: "#0b2a45", teal: "#0b7a8f", soft: "#e6f3f6", wash: "#f3f9fa", gold: "#c9a24a", muted: "#5b6b80", line: "#d7e6ea", ink: "#1f2937", bad: "#b42318" };
const naira = (n) => { n = Number(n) || 0; return n >= 100 ? `₦${Math.round(n).toLocaleString("en-NG")}` : n >= 1 ? `₦${n.toFixed(2)}` : n > 0 ? `₦${n.toFixed(3)}` : "₦0"; };
const num = (n) => (Number(n) || 0).toLocaleString("en-NG");
const tok = (n) => { n = Number(n) || 0; return n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n); };
const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const when = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "never");
const KIND = { secondary: "School", university: "University", professional: "Professional", researcher: "Research", "self-employed": "Business" };
export const task = (k) => (String(k).startsWith("business-") && !/^business-(companion|kit|grant)/.test(k) ? `Business AI: ${String(k).slice(9).replace(/-/g, " ")}` : taskName(k));

/** Load a picture (a URL) as something a canvas can draw; null if it fails. */
export async function loadImage(url) {
  try { const r = await fetch(url, { credentials: "same-origin" }); if (!r.ok) return null; return await createImageBitmap(await r.blob()); } catch { return null; }
}

/** A tiny page layout engine: pages, a cursor, text that wraps, and the Simrah header and foot on every page. */
function book(title) {
  const pages = []; let c, x, y = 0, words;
  const page = () => {
    c = document.createElement("canvas"); c.width = W; c.height = H; x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); x.textBaseline = "top"; words = []; pages.push({ canvas: c, words }); y = pages.length === 1 ? 0 : 120;
  };
  const font = (size, weight = 400, face = SANS) => { x.font = `${weight} ${size}px ${face}`; };
  const text = (s, tx, ty, { size = 22, weight = 400, face = SANS, colour = C.ink, align = "left", max = 0 } = {}) => {
    font(size, weight, face); x.fillStyle = colour; x.textAlign = align; s = String(s ?? "");
    if (max) { let t = s; while (t.length > 1 && x.measureText(t).width > max) t = t.slice(0, -1); if (t !== s) s = t.trimEnd() + "…"; }
    x.fillText(s, tx, ty); words.push({ s, x: tx, y: ty, h: size }); x.textAlign = "left";
  };
  const wrap = (s, size, max, weight = 400) => { font(size, weight); const out = []; let line = ""; for (const w of String(s).split(/\s+/).filter(Boolean)) { const t = line ? `${line} ${w}` : w; if (x.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; };
  const need = (h) => { if (y + h > H - 130) page(); };
  const round = (rx, ry, rw, rh, r, fill, stroke) => { x.beginPath(); x.roundRect(rx, ry, rw, rh, r); if (fill) { x.fillStyle = fill; x.fill(); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = 1.5; x.stroke(); } };
  const heading = (s, sub = "") => { need(110); y += 26; text(s, M, y, { size: 32, weight: 700, colour: C.navy }); x.fillStyle = C.gold; x.fillRect(M, y + 44, 56, 3); if (sub) text(sub, W - M, y + 10, { size: 19, colour: C.muted, align: "right" }); y += 66; };
  const finish = (portrait, badge = null) => pages.forEach((p, i) => {
    const px = p.canvas.getContext("2d"); px.textBaseline = "top";
    px.fillStyle = C.navy; px.fillRect(0, 0, W, 10); px.fillStyle = C.gold; px.fillRect(0, 10, W, 3);
    drawPortrait(px, portrait, M + 26, 64, 26); px.font = `400 30px ${SERIF}`; px.fillStyle = C.teal; px.textAlign = "left"; px.fillText("Simrah", M + 64, 46);
    px.font = `19px ${SANS}`; px.fillStyle = C.muted; px.textAlign = "right"; const lg = badge && logoImage(), lw = lg ? 190 : 0, bw = badge ? 76 + (lw ? lw + 6 : 0) : 0; let t = title; while (t.length > 1 && px.measureText(t).width > W - 2 * M - 260 - bw) t = t.slice(0, -1); px.fillText(t === title ? t : `${t}…`, W - M - (bw ? bw + 16 : 0), 52);
    if (badge) drawBadge(px, badge, W - M - 76, 15, 76); if (lg) px.drawImage(lg, W - M - bw, 30, lw, Math.round(lw * LOGO_RATIO)); // v2.75 the Haidar IT Solutions badge at the top right of every page
    px.fillStyle = C.gold; px.fillRect(M, 100, W - 2 * M, 1.5);
    px.fillRect(M, H - 92, W - 2 * M, 1.5); px.textAlign = "left"; px.font = `400 21px ${SERIF}`; px.fillStyle = C.teal; px.fillText("Simrah", M, H - 76);
    px.font = `18px ${SANS}`; px.fillStyle = C.muted; px.fillText(`Generated ${when(new Date().toISOString())} · estimates from token counts; your provider's bill is the final word · ${CAPTION}`, M + 84, H - 74);
    px.textAlign = "right"; px.fillText(`${i + 1} / ${pages.length}`, W - M, H - 74);
  });
  page();
  return { pages, get x() { return x; }, get y() { return y; }, set y(v) { y = v; }, page, text, wrap, need, round, heading, finish, font };
}

/** A circle with the person's photo, or their initial on teal, in a gold ring. */
function avatar(x, img, name, cx, cy, r) {
  x.save(); x.beginPath(); x.arc(cx, cy, r + Math.max(3, r * 0.07), 0, Math.PI * 2); x.fillStyle = C.gold; x.fill();
  x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.closePath(); x.clip();
  if (img) { const s = Math.min(img.width, img.height); x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, cx - r, cy - r, 2 * r, 2 * r); }
  else { const g = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r); g.addColorStop(0, C.teal); g.addColorStop(1, C.navy); x.fillStyle = g; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); x.fillStyle = "#fff"; x.font = `600 ${Math.round(r)}px ${SERIF}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText((String(name || "?").trim().charAt(0) || "?").toUpperCase(), cx, cy + 2); x.textBaseline = "top"; x.textAlign = "left"; }
  x.restore();
}

/** A row of figure tiles. items: [[label, value, sub]]. */
function tiles(b, items) {
  const gap = 18, n = items.length, w = (W - 2 * M - gap * (n - 1)) / n, h = 132; b.need(h + 20);
  items.forEach(([label, value, sub], i) => {
    const tx = M + i * (w + gap); b.round(tx, b.y, w, h, 18, C.wash, C.line); b.x.fillStyle = C.teal; b.x.fillRect(tx + 22, b.y + 20, 28, 3);
    b.text(label, tx + 22, b.y + 32, { size: 18, colour: C.muted, max: w - 40 }); b.text(value, tx + 22, b.y + 58, { size: 34, weight: 700, face: SERIF, colour: C.navy, max: w - 40 }); if (sub) b.text(sub, tx + 22, b.y + 100, { size: 16, colour: C.muted, max: w - 40 });
  });
  b.y += h + 20;
}

/** A simple table with a navy head and zebra rows. cols: [[label, width share, align]] rows: [[cells…], { bad }]. */
function table(b, cols, rows, { rowH = 44 } = {}) {
  const tw = W - 2 * M, total = cols.reduce((s, c) => s + c[1], 0), xs = []; let acc = M; for (const c of cols) { xs.push(acc); acc += (c[1] / total) * tw; }
  const head = () => { b.need(rowH * 2); b.round(M, b.y, tw, rowH, 10, C.navy); cols.forEach(([l, w, a], k) => b.text(l, a === "right" ? xs[k] + (w / total) * tw - 14 : xs[k] + 14, b.y + 12, { size: 18, weight: 700, colour: "#fff", align: a || "left" })); b.y += rowH; };
  head();
  rows.forEach((r, i) => {
    const cells = r.cells || r; if (b.y + rowH > H - 130) { b.page(); head(); }
    if (i % 2) { b.x.fillStyle = C.wash; b.x.fillRect(M, b.y, tw, rowH); }
    b.x.fillStyle = C.line; b.x.fillRect(M, b.y + rowH - 1, tw, 1);
    cells.forEach((v, k) => { const [, w, a] = cols[k]; const cw = (w / total) * tw; if (typeof v === "function") v(xs[k], b.y, cw, rowH); else b.text(v, a === "right" ? xs[k] + cw - 14 : xs[k] + 14, b.y + 12, { size: 19, colour: r.bad && k === cells.length - 1 ? C.bad : C.ink, align: a || "left", max: cw - 24 }); });
    b.y += rowH;
  });
  b.y += 12;
}

/** One person's report. d is /api/admin/reports/usage/user/:id. */
export async function personReport(d) {
  const [portrait, badge, photo] = await Promise.all([portraitImage(), badgeImage(), d.user?.avatar ? loadImage(`/api/admin/reports/avatar/${encodeURIComponent(d.user.id)}`) : null]);
  const u = d.user || {}, t = d.totals || {}, a = d.activity || {}, b = book(`Usage, cost & activity · ${u.name || "Account"}`);
  // The hero: their photo, name, account, and the dates
  b.y = 130; b.round(M, b.y, W - 2 * M, 250, 26, C.soft); const g = b.x.createLinearGradient(M, 0, W - M, 0); g.addColorStop(0, "rgba(11,122,143,0.10)"); g.addColorStop(1, "rgba(201,162,74,0.10)"); b.round(M, b.y, W - 2 * M, 250, 26, g);
  avatar(b.x, photo, u.name, M + 125, b.y + 125, 82);
  b.text("USAGE, COST & ACTIVITY REPORT", M + 250, b.y + 40, { size: 17, weight: 700, colour: C.teal });
  b.text(u.name || "Account", M + 250, b.y + 68, { size: 48, weight: 700, face: SERIF, colour: C.navy, max: W - 2 * M - 280 });
  b.text([u.email, KIND[u.kind] || u.kind, u.role === "admin" ? "Administrator" : "", u.plan && `Plan: ${u.plan}`].filter(Boolean).join("  ·  "), M + 250, b.y + 132, { size: 20, colour: C.ink, max: W - 2 * M - 280 });
  b.text(`Joined ${when(u.joined)}  ·  Last seen ${when(u.lastSeen)}`, M + 250, b.y + 164, { size: 18, colour: C.muted, max: W - 2 * M - 280 });
  const range = `${day(d.range.from)} – ${day(d.range.to)}`; b.font(18, 700); const rw = b.x.measureText(range).width + 40; b.round(M + 250, b.y + 196, rw, 36, 18, "#fff", C.gold); b.text(range, M + 270, b.y + 205, { size: 18, weight: 700, colour: C.navy });
  b.y += 280;
  tiles(b, [["Estimated cost", naira(t.ngn), `US$${(t.usd || 0).toFixed(3)}`], ["AI tasks", num(t.calls), t.failed ? `${num(t.failed)} failed` : "none failed"], ["Tokens", tok((t.input || 0) + (t.output || 0)), `${tok(t.input)} in · ${tok(t.output)} out`], ["Active days", num(a.activeDays), `${num(a.signIns)} sign-ins`]]);
  const acc = a.practiceAnswered ? Math.round((a.practiceCorrect / a.practiceAnswered) * 100) : 0;
  tiles(b, [["Chat questions", num(a.chatQuestions), `${num(a.toolsUsed)} tools · ${num(a.webLookups)} web`], ["Practice answered", num(a.practiceAnswered), a.practiceAnswered ? `${acc}% correct` : "none in these dates"], ["Flashcard reviews", num(a.reviews), "cards studied"], ["XP earned", num(a.xp), "learning points"]]);
  // Cost per day
  if ((d.daily || []).length) {
    const byCost = d.daily.some((r) => r.ngn > 0), val = (r) => (byCost ? r.ngn : r.calls);
    b.heading(byCost ? "Cost per day" : "AI tasks per day", `${d.daily.length} active ${d.daily.length === 1 ? "day" : "days"}`); b.need(260);
    const ch = 200, cw = W - 2 * M, max = Math.max(1, ...d.daily.map(val)), n = d.daily.length, bw = Math.min(60, (cw - 20) / n - 6);
    b.x.fillStyle = C.line; for (let k = 0; k <= 4; k++) b.x.fillRect(M, b.y + (ch * k) / 4, cw, 1);
    d.daily.forEach((r, i) => { const hgt = Math.max(3, (val(r) / max) * (ch - 30)), bx = M + 10 + i * ((cw - 20) / n); const gg = b.x.createLinearGradient(0, b.y + ch - hgt, 0, b.y + ch); gg.addColorStop(0, C.teal); gg.addColorStop(1, C.navy); b.round(bx, b.y + ch - hgt, bw, hgt, Math.min(8, bw / 2), gg); });
    b.text(`highest ${byCost ? naira(max) : `${num(max)} tasks`}`, W - M, b.y + 6, { size: 16, colour: C.muted, align: "right" }); b.text(day(d.daily[0].day), M, b.y + ch + 10, { size: 16, colour: C.muted }); b.text(day(d.daily[n - 1].day), W - M, b.y + ch + 10, { size: 16, colour: C.muted, align: "right" });
    b.y += ch + 46;
  }
  // The hours they work
  if ((a.hours || []).some(Boolean)) {
    b.heading("When they use Simrah", "AI tasks by hour of day (UTC)"); b.need(120);
    const max = Math.max(1, ...a.hours), cw = (W - 2 * M) / 24;
    a.hours.forEach((n, hr) => { const al = n ? 0.18 + 0.82 * (n / max) : 0.06; b.x.fillStyle = `rgba(11,122,143,${al.toFixed(2)})`; b.round(M + hr * cw + 2, b.y, cw - 4, 50, 8, `rgba(11,122,143,${al.toFixed(2)})`); if (hr % 3 === 0) b.text(String(hr).padStart(2, "0"), M + hr * cw + cw / 2, b.y + 60, { size: 15, colour: C.muted, align: "center" }); });
    b.y += 100;
  }
  // By area, then every task
  const areas = new Map(); for (const k of d.tasks || []) { const ar = areaOf(k.task) || "Other"; const v = areas.get(ar) || { calls: 0, ngn: 0 }; v.calls += k.calls; v.ngn += k.ngn; areas.set(ar, v); }
  if (areas.size) {
    const byCost = [...areas.values()].some((v) => v.ngn > 0), val = (v) => (byCost ? v.ngn : v.calls);
    b.heading(byCost ? "Where the cost went" : "Where the work went", "by part of the app"); const max = Math.max(1, ...[...areas.values()].map(val));
    for (const [ar, v] of [...areas.entries()].sort((p, q) => val(q[1]) - val(p[1]))) { b.need(56); b.text(ar, M, b.y, { size: 21, weight: 600, colour: C.navy }); b.text(`${naira(v.ngn)} · ${num(v.calls)} tasks`, W - M, b.y, { size: 19, colour: C.muted, align: "right" }); b.round(M, b.y + 32, W - 2 * M, 10, 5, C.soft); b.round(M, b.y + 32, Math.max(10, ((W - 2 * M) * val(v)) / max), 10, 5, C.gold); b.y += 60; }
  }
  if ((d.tasks || []).length) { b.heading("Every task", `${d.tasks.length} kinds`); table(b, [["Task", 5], ["Area", 3], ["Tasks", 1.5, "right"], ["Tokens", 1.6, "right"], ["Cost", 1.8, "right"]], d.tasks.map((k) => [task(k.task), areaOf(k.task) || "", num(k.calls), tok((k.input || 0) + (k.output || 0)), naira(k.ngn)])); }
  if ((d.models || []).length) { b.need(70); const ls = b.wrap(`Models used: ${d.models.join(", ")}`, 18, W - 2 * M); ls.slice(0, 3).forEach((l) => { b.text(l, M, b.y, { size: 18, colour: C.muted }); b.y += 26; }); }
  if ((d.recent || []).length) { b.heading("Most recent activity", `last ${d.recent.length}`); table(b, [["When", 3], ["Task", 5], ["Tokens", 1.6, "right"], ["Cost", 1.8, "right"]], d.recent.map((c) => Object.assign([when(c.at), task(c.task), tok((c.input || 0) + (c.output || 0)), c.ok ? naira(c.ngn) : "failed"], { bad: !c.ok }))); }
  b.finish(portrait, badge);
  return b.pages;
}

/** Everyone's report. data is /api/admin/reports/usage. */
export async function overallReport(data, { filters = "" } = {}) {
  const want = data.users.filter((u) => u.avatar && u.id).slice(0, 80);
  const [portrait, badge, ...pics] = await Promise.all([portraitImage(), badgeImage(), ...want.map((u) => loadImage(`/api/admin/reports/avatar/${encodeURIComponent(u.id)}`))]);
  const photos = new Map(want.map((u, i) => [u.id, pics[i]]));
  const t = data.totals, b = book("Usage, cost & activity · everyone");
  b.y = 130; b.round(M, b.y, W - 2 * M, 200, 26, C.soft);
  drawPortrait(b.x, portrait, M + 100, b.y + 100, 72);
  b.text("USAGE, COST & ACTIVITY REPORT", M + 200, b.y + 36, { size: 17, weight: 700, colour: C.teal });
  b.text("Everyone on Simrah", M + 200, b.y + 64, { size: 46, weight: 700, face: SERIF, colour: C.navy });
  b.text(`${day(data.range.from)} – ${day(data.range.to)}${filters ? `  ·  ${filters}` : ""}`, M + 200, b.y + 128, { size: 20, colour: C.muted, max: W - 2 * M - 230 });
  b.y += 230;
  tiles(b, [["Estimated cost", naira(t.ngn), t.usd ? `US$${t.usd.toFixed(2)}` : ""], ["People using AI", num(t.people), t.people ? `${naira(t.avgNgn)} each on average` : ""], ["AI tasks", num(t.calls), t.failed ? `${num(t.failed)} failed` : "none failed"], ["Top task", data.byTask[0] ? task(data.byTask[0].task) : "—", data.byTask[0] ? naira(data.byTask[0].ngn) : ""]]);
  if (data.byTask.length) {
    const byCost = data.byTask.some((v) => v.ngn > 0), val = (v) => (byCost ? v.ngn || 0 : v.calls);
    b.heading(byCost ? "What the money went on" : "What people used most", "top tasks"); const max = Math.max(1, ...data.byTask.map(val));
    for (const v of data.byTask.slice(0, 10)) { b.need(60); b.text(task(v.task), M, b.y, { size: 21, weight: 600, colour: C.navy, max: W - 2 * M - 300 }); b.text(`${naira(v.ngn)} · ${num(v.calls)} tasks · ${num(v.people)} ${v.people === 1 ? "person" : "people"}`, W - M, b.y + 2, { size: 18, colour: C.muted, align: "right" }); b.round(M, b.y + 32, W - 2 * M, 10, 5, C.soft); b.round(M, b.y + 32, Math.max(10, ((W - 2 * M) * val(v)) / max), 10, 5, C.teal); b.y += 62; }
  }
  b.heading(`People (${num(data.users.length)})`, "highest cost first");
  const face = (u) => (cx, cy, cw, ch) => { avatar(b.x, photos.get(u.id) || null, u.name, cx + 34, cy + ch / 2, 22); b.text(u.name, cx + 70, cy + 10, { size: 20, weight: 600, colour: C.navy, max: cw - 80 }); b.text(u.email || "", cx + 70, cy + 36, { size: 15, colour: C.muted, max: cw - 80 }); };
  table(b, [["Person", 5.2], ["Account", 2.4], ["Tasks", 1.3, "right"], ["Tokens", 1.5, "right"], ["Cost", 1.7, "right"]],
    data.users.map((u) => [face(u), [KIND[u.kind] || u.kind, u.plan].filter(Boolean).join(" · ") || (u.role === "admin" ? "Admin" : "—"), num(u.calls), tok(u.input + u.output), naira(u.ngn)]), { rowH: 66 });
  b.finish(portrait, badge);
  return b.pages;
}

/** Pages → a PDF Blob. */
export async function pagesToPdf(pages, title) {
  const { makePdf } = await import("./docs/pdfkit.js");
  const out = []; for (const p of pages) out.push({ jpeg: new Uint8Array(await (await new Promise((ok, no) => p.canvas.toBlob((bl) => (bl ? ok(bl) : no(new Error("The page couldn't be saved."))), "image/jpeg", 0.9))).arrayBuffer()), size: "a4", words: p.words });
  return new Blob([makePdf({ pages: out, title })], { type: "application/pdf" });
}

/** The same report as a Word file in the Simrah template (tables; the photo is in the PDF). */
export async function reportDocx(kind, d, { filters = "" } = {}) {
  const { buildDocx } = await import("./research/docx.js");
  const rows = (head, list) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...list.map((r) => `| ${r.map((c) => String(c ?? "").replace(/\|/g, "/")).join(" | ")} |`)].join("\n");
  let md, title;
  if (kind === "person") {
    const u = d.user || {}, t = d.totals || {}, a = d.activity || {};
    title = `Usage, cost & activity: ${u.name || "Account"}`;
    md = [`**${u.name || "Account"}**  ·  ${[u.email, KIND[u.kind] || u.kind, u.plan && `plan ${u.plan}`].filter(Boolean).join("  ·  ")}`, `Joined ${when(u.joined)} · last seen ${when(u.lastSeen)} · ${day(d.range.from)} – ${day(d.range.to)}`,
      "## Summary", rows(["Measure", "Value"], [["Estimated cost", `${naira(t.ngn)} (US$${(t.usd || 0).toFixed(3)})`], ["AI tasks", `${num(t.calls)}${t.failed ? ` (${t.failed} failed)` : ""}`], ["Tokens", `${tok(t.input)} in · ${tok(t.output)} out`], ["Active days", num(a.activeDays)], ["Sign-ins", num(a.signIns)], ["Chat questions", num(a.chatQuestions)], ["Practice answered", `${num(a.practiceAnswered)}${a.practiceAnswered ? ` (${Math.round((a.practiceCorrect / a.practiceAnswered) * 100)}% correct)` : ""}`], ["Flashcard reviews", num(a.reviews)], ["XP earned", num(a.xp)]]),
      (d.daily || []).length ? "## Cost per day\n\n" + rows(["Day", "Tasks", "Cost"], d.daily.map((r) => [day(r.day), num(r.calls), naira(r.ngn)])) : "",
      (d.tasks || []).length ? "## Every task\n\n" + rows(["Task", "Area", "Tasks", "Cost"], d.tasks.map((k) => [task(k.task), areaOf(k.task) || "", num(k.calls), naira(k.ngn)])) : "",
      (d.recent || []).length ? "## Most recent activity\n\n" + rows(["When", "Task", "Tokens", "Cost"], d.recent.map((c) => [when(c.at), task(c.task), tok(c.input + c.output), c.ok ? naira(c.ngn) : "failed"])) : ""].filter(Boolean).join("\n\n");
  } else {
    const t = d.totals; title = "Usage, cost & activity: everyone";
    md = [`${day(d.range.from)} – ${day(d.range.to)}${filters ? ` · ${filters}` : ""}`, "## Summary", rows(["Measure", "Value"], [["Estimated cost", naira(t.ngn)], ["People using AI", num(t.people)], ["AI tasks", num(t.calls)], ["Average per person", naira(t.avgNgn)]]),
      d.byTask.length ? "## What the money went on\n\n" + rows(["Task", "Tasks", "People", "Cost"], d.byTask.slice(0, 20).map((v) => [task(v.task), num(v.calls), num(v.people), naira(v.ngn)])) : "",
      "## People\n\n" + rows(["Person", "Email", "Account", "Tasks", "Cost"], d.users.map((u) => [u.name, u.email, [KIND[u.kind] || u.kind, u.plan].filter(Boolean).join(" · "), num(u.calls), naira(u.ngn)]))].filter(Boolean).join("\n\n");
  }
  const [portrait, badge] = await Promise.all([portraitBytes(), badgeBytes()]);
  const doc = buildDocx({ title, sections: [{ title: null, md }], brand: true, portrait, badge });
  return { blob: new Blob([await doc.arrayBuffer()], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), title };
}
