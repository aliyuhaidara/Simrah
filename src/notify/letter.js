import { config } from "../config.js";

/*
 * v2.22 the look of every email Simrah sends, redesigned: a deep-navy masthead with a thin gold rule, Simrah's
 * portrait and name, a generous white card with clear type, one confident button, an optional facts table, and a
 * quiet footer with the Haidar IT Solutions sticker. Built from nested tables with inline styles only, so it renders
 * the same in Gmail, Apple Mail, Outlook (desktop and web) and phone mail apps, with a hidden preheader for the inbox
 * preview and a dark-mode-safe palette. Plain-text alternatives are written by the callers.
 */
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Where email pictures are loaded from: the app's address, or the live site when APP_ORIGIN isn't set. */
export const mailOrigin = () => config.origin || "https://study.haidar.com.ng";

/** v1.12: the Haidar IT Solutions sticker at the foot of every email, in place of the "A product of …" text. */
export function productBadge(_colour = "#062a4a") {
  return `<a href="https://www.haidar.com.ng" style="text-decoration:none"><img src="${esc(mailOrigin())}/brand/haidar-badge-256.png" width="96" height="95" alt="A product of Haidar IT Solutions" style="display:inline-block;border:0;outline:none"></a>`;
}

const FONT = "'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,'Helvetica Neue',Arial,sans-serif";
const NAVY = "#062a4a", GOLD = "#c9a227", INK = "#14212b", MUTED = "#5f6f7c", LINE = "#e6ecf1";

/** A two-column facts table (label → value), for receipts and admin notifications. rows: [[label, value], ...]. */
export function factsTable(rows = []) {
  const list = rows.filter((r) => r && r[1] !== undefined && r[1] !== null && r[1] !== "");
  if (!list.length) return "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px;border:1px solid ${LINE};border-radius:14px;border-collapse:separate;overflow:hidden">
${list.map(([k, v], i) => `<tr><td style="padding:11px 14px;font:600 13px/1.4 ${FONT};color:${MUTED};background:#f7fafc;width:38%;${i ? `border-top:1px solid ${LINE};` : ""}vertical-align:top">${esc(k)}</td><td style="padding:11px 14px;font:500 14px/1.45 ${FONT};color:${INK};${i ? `border-top:1px solid ${LINE};` : ""}word-break:break-word">${esc(v)}</td></tr>`).join("\n")}
</table>`;
}

/**
 * The email. `lines` are paragraphs, or { heading } for a small section heading; `facts` an optional table;
 * `tag` a small label above the title (for example "Payment" or "Admin alert"); `preheader` the inbox preview line.
 */
export function letter({ title, lines = [], link = "", label = "Open the app", note = "", facts = null, tag = "", preheader = "", tone = "navy" }) {
  const origin = config.origin || "";
  const accent = tone === "alert" ? "#b42318" : tone === "success" ? "#0f7a4f" : "#0b6fae";
  const avatar = origin ? `<img src="${esc(origin)}/brand/companion-128.jpg?v=6" width="44" height="44" alt="" style="display:block;border-radius:50%;border:2px solid ${GOLD}">` : "";
  const pre = esc(preheader || (lines.find((l) => typeof l === "string") || title)).slice(0, 140);
  const body = lines.map((l) => (l?.heading
    ? `<p style="margin:22px 0 8px;font:700 12px/1.3 ${FONT};letter-spacing:.12em;text-transform:uppercase;color:${NAVY}">${esc(l.heading)}</p>`
    : `<p style="margin:0 0 14px;font:400 15.5px/1.65 ${FONT};color:${INK}">${esc(l)}</p>`)).join("\n");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(title)}</title>
<!--[if mso]><style>table,td,p,a,h1{font-family:Arial,sans-serif!important}</style><![endif]-->
<style>@media (max-width:600px){.sm-card{border-radius:0!important}.sm-pad{padding:24px 20px!important}.sm-btn{display:block!important;text-align:center!important}}@media (prefers-color-scheme:dark){.sm-bg{background:#0b1620!important}}</style></head>
<body style="margin:0;padding:0;background:#eef3f7;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${pre}&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" class="sm-bg" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3f7"><tr><td align="center" style="padding:28px 10px">
<table role="presentation" class="sm-card" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:22px;overflow:hidden;border:1px solid #dbe4eb">
<tr><td style="background:${NAVY};padding:20px 28px">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>${avatar ? `<td style="padding-right:12px">${avatar}</td>` : ""}<td>
  <div style="font:700 17px/1.2 ${FONT};color:#ffffff">${esc(config.assistantName)}</div>
  <div style="font:500 12px/1.4 ${FONT};color:#b9c8d6;letter-spacing:.08em;text-transform:uppercase">${esc(config.appName !== config.assistantName ? config.appName : "Learn. Earn. Live.")}</div></td></tr></table>
</td></tr>
<tr><td style="height:4px;line-height:4px;font-size:0;background:${GOLD}">&nbsp;</td></tr>
<tr><td class="sm-pad" style="padding:30px 32px 26px">
${tag ? `<div style="display:inline-block;margin:0 0 12px;padding:4px 10px;border-radius:999px;background:#f3efe1;font:700 11px/1.3 ${FONT};letter-spacing:.1em;text-transform:uppercase;color:#7a5d10">${esc(tag)}</div>` : ""}
<h1 style="margin:0 0 16px;font:700 23px/1.3 ${FONT};color:${INK};letter-spacing:-.01em">${esc(title)}</h1>
${body}
${facts ? factsTable(facts) : ""}
${link ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 4px"><tr><td style="border-radius:12px;background:${accent}"><a class="sm-btn" href="${esc(link)}" style="display:inline-block;padding:14px 26px;font:700 15px/1 ${FONT};color:#ffffff;text-decoration:none;border-radius:12px">${esc(label)} &rarr;</a></td></tr></table>` : ""}
${note ? `<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid ${LINE};font:400 12.5px/1.55 ${FONT};color:${MUTED}">${esc(note)}</p>` : ""}
</td></tr>
<tr><td align="center" style="padding:18px 24px 22px;background:#f7fafc;border-top:1px solid ${LINE}">${productBadge()}
<div style="margin-top:8px;font:400 11.5px/1.5 ${FONT};color:#8a99a6">${esc(config.appName)} · Learn. Earn. Live.${origin ? ` · <a href="${esc(origin)}" style="color:#8a99a6">${esc(origin.replace(/^https?:\/\//, ""))}</a>` : ""}</div></td></tr>
</table></td></tr></table></body></html>`;
}
