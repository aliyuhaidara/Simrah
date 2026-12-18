// v2.90.7 The come-back email, designed on its own: a navy masthead with Simrah's portrait and a serif headline, a calm welcome,
// a cream My Deen card (Muslims only), a "talk to Simrah" panel, numbered highlights, an exams panel for professionals, and a
// quiet footer. Nested tables and inline styles only, so it looks the same in Gmail, Apple Mail, Outlook and phone mail apps.
import { config } from "./config.js";
import { mailOrigin, productBadge } from "./notify/letter.js";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const SANS = "'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,'Helvetica Neue',Arial,sans-serif", SERIF = "Georgia,'Times New Roman',serif";
const NAVY = "#062a4a", NAVY2 = "#0b4a78", GOLD = "#c9a227", INK = "#14212b", MUTED = "#5f6f7c", LINE = "#e6ecf1", TEAL = "#0e7c86";

const label = (t, c = NAVY) => `<div style="font:700 11px/1.3 ${SANS};letter-spacing:.16em;text-transform:uppercase;color:${c};margin:0 0 10px">${esc(t)}</div>`;
const h2 = (t, c = INK) => `<div style="font:400 22px/1.3 ${SERIF};color:${c};margin:0 0 10px">${esc(t)}</div>`;
const p = (t, c = INK, size = 15) => `<p style="margin:0 0 12px;font:400 ${size}px/1.7 ${SANS};color:${c}">${esc(t)}</p>`;
const link = (href, text, c = TEAL) => `<a href="${esc(href)}" style="font:700 13.5px/1.4 ${SANS};color:${c};text-decoration:none">${esc(text)} &rarr;</a>`;
const gap = (n = 18) => `<tr><td style="height:${n}px;line-height:${n}px;font-size:0">&nbsp;</td></tr>`;
const box = (inner, { bg = "#ffffff", border = LINE, left = "" } = {}) =>
  `<tr><td style="padding:0 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg};border:1px solid ${border};${left ? `border-left:4px solid ${left};` : ""}border-radius:14px;border-collapse:separate"><tr><td style="padding:20px 22px">${inner}</td></tr></table></td></tr>${gap()}`;

/**
 * d: { title, days, intro, segment, deen:{heading,text}|null, chat:{heading,text}, offline:{heading,items[]}|null,
 *      exams:{heading,items[{title,text,offer,href}]}|null, features:{heading,items[{title,text,href}]}, button, href, note, unsub, preheader }
 */
export function winbackHtml(d) {
  const origin = mailOrigin(), app = esc(config.appName || "Simrah");
  const rows = [];
  rows.push(box(p(d.intro, INK, 16) + (d.segment ? p(d.segment, MUTED, 15) : "") +
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:6px"><tr><td style="background:${NAVY};border-radius:999px"><a href="${esc(d.href)}" style="display:inline-block;padding:13px 28px;font:700 15px/1.2 ${SANS};color:#ffffff;text-decoration:none">${esc(d.button)}</a></td></tr></table>`, { left: GOLD }));
  if (d.deen) rows.push(box(label(d.deen.heading, "#7a5d10") + `<div style="font:italic 17px/1.7 ${SERIF};color:#3b3320">${esc(d.deen.text)}</div>`, { bg: "#f8f3e4", border: "#eadfba" }));
  if (d.chat) rows.push(box(label("New", GOLD) + h2(d.chat.heading, "#ffffff") + p(d.chat.text, "#d3e1ee", 15), { bg: NAVY2, border: NAVY2 }));
  if (d.features?.items?.length) {
    const tiles = d.features.items.map((f, i) => `<tr><td style="padding:14px 0;${i ? `border-top:1px solid ${LINE};` : ""}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="44" valign="top" style="font:400 24px/1 ${SERIF};color:${GOLD}">${String(i + 1).padStart(2, "0")}</td>
<td valign="top"><div style="font:700 15.5px/1.4 ${SANS};color:${INK}">${esc(f.title)}</div><div style="font:400 14px/1.6 ${SANS};color:${MUTED};margin:3px 0 6px">${esc(f.text)}</div>${link(f.href, "Open")}</td></tr></table></td></tr>`).join("");
    rows.push(box(label(d.features.heading) + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${tiles}</table>`));
  }
  if (d.exams?.items?.length) {
    const ex = d.exams.items.map((e, i) => `<tr><td style="padding:12px 0;${i ? `border-top:1px solid #eadfba;` : ""}"><div style="font:700 15.5px/1.4 ${SANS};color:${INK}">${esc(e.title)}${e.offer ? ` <span style="display:inline-block;margin-left:6px;padding:2px 9px;border-radius:999px;background:${NAVY};color:#fff;font:700 11px/1.5 ${SANS}">${esc(e.offer)}</span>` : ""}</div>
<div style="font:400 14px/1.6 ${SANS};color:${MUTED};margin:3px 0 6px">${esc(e.text)}</div>${link(e.href, "Start practising", "#7a5d10")}</td></tr>`).join("");
    rows.push(box(label("For professionals", "#7a5d10") + h2(d.exams.heading) + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${ex}</table>`, { bg: "#fffdf6", border: GOLD }));
  }
  if (d.offline?.items?.length) rows.push(box(label(d.offline.heading, TEAL) + d.offline.items.map((t) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 9px"><tr><td width="26" valign="top"><div style="width:18px;height:18px;border-radius:50%;background:${TEAL};color:#fff;font:700 11px/18px ${SANS};text-align:center">&#10003;</div></td><td style="font:400 14.5px/1.6 ${SANS};color:${INK}">${esc(t)}</td></tr></table>`).join("")));
  const avatar = `<img src="${esc(origin)}/brand/companion-128.jpg?v=6" width="52" height="52" alt="" style="display:block;border-radius:50%;border:2px solid ${GOLD}">`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(d.title)}</title>
<style>@media (max-width:600px){.wb-pad{padding:0 !important}.wb-card{border-radius:0 !important}.wb-h{font-size:28px !important}}</style></head>
<body style="margin:0;padding:0;background:#eaf0f5;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(d.preheader || d.intro).slice(0, 140)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eaf0f5"><tr><td align="center" class="wb-pad" style="padding:28px 10px">
<table role="presentation" class="wb-card" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#f6f9fc;border-radius:24px;overflow:hidden;border:1px solid #d6e1ea">
<tr><td style="background:${NAVY};background-image:linear-gradient(135deg,${NAVY} 0%,${NAVY2} 100%);padding:26px 28px 30px">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:12px">${avatar}</td><td><div style="font:700 17px/1.2 ${SANS};color:#ffffff">${esc(config.assistantName || "Simrah")}</div><div style="font:500 11px/1.5 ${SANS};color:#b9c8d6;letter-spacing:.14em;text-transform:uppercase">Your AI tutor and assistant</div></td></tr></table>
  <div class="wb-h" style="margin:26px 0 6px;font:400 34px/1.15 ${SERIF};color:#ffffff;letter-spacing:-.01em">${esc(d.title)}</div>
  <div style="font:400 14px/1.5 ${SANS};color:#b9c8d6">${esc(d.sub || "")}</div>
</td></tr>
<tr><td style="height:4px;line-height:4px;font-size:0;background:${GOLD}">&nbsp;</td></tr>
${gap(22)}${rows.join("")}
<tr><td align="center" style="padding:6px 28px 28px"><div>${productBadge()}</div>
  <p style="margin:14px 0 6px;font:400 12.5px/1.6 ${SANS};color:${MUTED}">${esc(d.note)}</p>
  <p style="margin:0;font:400 12.5px/1.6 ${SANS};color:${MUTED}"><a href="${esc(d.unsub)}" style="color:${MUTED};text-decoration:underline">Unsubscribe</a></p></td></tr>
</table></td></tr></table></body></html>`;
}
