import { config } from "../config.js";
import { getContact } from "../settings.js";

/*
 * v2.22, made over in v2.98: the look of every email Simrah sends, redesigned: a coloured masthead that carries
 * the title (a picture for greetings), a clean white page with large type, one confident button, and a quiet footer with the Haidar IT Solutions sticker. Built from nested tables with inline styles only, so it renders
 * the same in Gmail, Apple Mail, Outlook (desktop and web) and phone mail apps, with a hidden preheader for the inbox
 * preview and a dark-mode-safe palette. Plain-text alternatives are written by the callers.
 */
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Where email pictures are loaded from: the app's address, or the live site when APP_ORIGIN isn't set. */
export const mailOrigin = () => config.origin || "https://study.haidar.com.ng";

/** The credit at the foot of every email: the badge (v1.12), and since v3.0 the logo on a white tab, "Powered by" and the slogan. */
export function productBadge(_colour = "#062a4a") {
  const at = `${esc(mailOrigin())}/brand`, say = (t, more = "") => `<div style="font:400 12px/1.5 ${FONT};color:${MUTED};letter-spacing:0;${more}">${esc(t)}</div>`;
  return `<a href="https://www.haidar.com.ng" style="text-decoration:none;color:${MUTED}"><table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto"><tr>
<td style="padding-right:14px;vertical-align:middle"><img src="${at}/haidar-badge-256.png?v=300" width="76" height="80" alt="" style="display:block;border:0;outline:none"></td>
<td align="left" style="vertical-align:middle;text-align:left">${say("Powered by")}<img src="${at}/haidar-logo-tab.png?v=300" width="170" height="44" alt="Haidar IT Solutions" style="display:block;border:0;outline:none;margin:3px 0 4px -9px">${say(getContact().slogan, "max-width:190px")}</td></tr></table></a>`;
}

const FONT = "'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,'Helvetica Neue',Arial,sans-serif", SERIF = "Georgia,'Times New Roman',serif", ARABIC = "'Geeza Pro','Traditional Arabic','Noto Naskh Arabic','Scheherazade New',Amiri,serif";
const INK = "#14212b", MUTED = "#5b6a76", LINE = "#e3e9ee";

/*
 * v2.98 one look per kind of email. `top` is the masthead colour, `accent` the button and small marks, `soft` a pale card.
 * Greetings open with a picture (public/brand/mail); it is decoration only, so an email with pictures blocked still reads well.
 */
const LOOK = {
  navy: { top: "#04243f", accent: "#0a6aa8", gold: "#e3bd57", soft: "#f1f7fb", mark: "#0a5a8f" },
  success: { top: "#063f31", accent: "#0c7350", gold: "#e3bd57", soft: "#eef8f3", mark: "#0c6446" },
  alert: { top: "#5c1210", accent: "#b42318", gold: "#ffb4a8", soft: "#fdf2f0", mark: "#9d1f15" },
  message: { top: "#04243f", accent: "#0a6aa8", gold: "#e3bd57", soft: "#f1f7fb", mark: "#0a5a8f" },
  jumuah: { top: "#06352c", accent: "#0c7350", gold: "#e3bd57", soft: "#f0f7f2", mark: "#0b5f48", art: "jumuah" },
  fajr: { top: "#0a2447", accent: "#0c6b54", gold: "#fbd9a0", soft: "#f8f4ea", mark: "#0b5f48", art: "fajr" },
  sunday: { top: "#3b2a68", accent: "#6a3f97", gold: "#ffd18a", soft: "#fbf3ec", mark: "#6a3f97", art: "sunday" },
};

/** A two-column facts table (label → value), for receipts and admin notifications. rows: [[label, value], ...]. */
export function factsTable(rows = []) {
  const list = rows.filter((r) => r && r[1] !== undefined && r[1] !== null && r[1] !== "");
  if (!list.length) return "";
  return `<table role="presentation" class="sm-box" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 20px;border:1px solid ${LINE};border-radius:14px;border-collapse:separate;overflow:hidden">
${list.map(([k, v], i) => `<tr><td class="sm-soft sm-mute sm-line" style="padding:12px 16px;font:600 13px/1.4 ${FONT};color:${MUTED};background:#f7fafc;width:36%;${i ? `border-top:1px solid ${LINE};` : ""}vertical-align:top">${esc(k)}</td><td class="sm-ink sm-line" style="padding:12px 16px;font:500 14.5px/1.5 ${FONT};color:${INK};${i ? `border-top:1px solid ${LINE};` : ""}word-break:break-word">${esc(v)}</td></tr>`).join("\n")}
</table>`;
}

/** One block of the letter: text, or { heading }, { list: [...] }, { scripture, ar, ref, label } or { quote, from }. */
function block(l, k) {
  if (l?.heading) return `<p class="sm-mark" style="margin:24px 0 8px;font:700 15px/1.35 ${FONT};color:${k.mark}">${esc(l.heading)}</p>`;
  if (Array.isArray(l?.list)) return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px">${l.list.map((x) => `<tr><td style="width:20px;padding:3px 0;font:700 16px/1.55 ${FONT};color:${k.accent};vertical-align:top">&bull;</td><td class="sm-ink" style="padding:3px 0;font:400 16px/1.55 ${FONT};color:${INK}">${esc(x)}</td></tr>`).join("")}</table>`;
  if (l?.scripture) return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 18px"><tr><td class="sm-soft" style="padding:22px 22px 20px;background:${k.soft};border-radius:16px">
${l.label ? `<div class="sm-mark" style="margin:0 0 10px;font:700 13.5px/1.3 ${FONT};color:${k.mark}">${esc(l.label)}</div>` : ""}
${l.ar ? `<div class="sm-ink" dir="rtl" lang="ar" style="margin:0 0 14px;font:400 25px/2 ${ARABIC};color:${INK};text-align:right">${esc(l.ar).replace(/\n/g, "<br>")}</div>` : ""}
<div class="sm-ink" style="font:400 18.5px/1.6 ${SERIF};color:${INK}">${esc(l.scripture)}</div>
${l.ref ? `<div class="sm-mute" style="margin:12px 0 0;font:600 13.5px/1.45 ${FONT};color:${MUTED}">${esc(l.ref)}</div>` : ""}</td></tr></table>`;
  if (l?.quote) return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px"><tr><td class="sm-soft" style="padding:14px 18px;background:${k.soft};border-radius:14px 14px 14px 4px">${l.from ? `<div class="sm-mark" style="margin:0 0 3px;font:700 14px/1.4 ${FONT};color:${k.mark}">${esc(l.from)}</div>` : ""}<div class="sm-ink" style="font:400 15.5px/1.55 ${FONT};color:${INK}">${esc(l.quote).replace(/\n/g, "<br>")}</div></td></tr></table>`;
  return `<p class="sm-ink" style="margin:0 0 16px;font:400 16px/1.65 ${FONT};color:${INK}">${esc(l).replace(/\n/g, "<br>")}</p>`;
}
/** The same blocks as plain text, for the text half of an email. */
export const plain = (lines = []) => lines.map((l) => (l?.heading ? l.heading.toUpperCase() : Array.isArray(l?.list) ? l.list.map((x) => `- ${x}`).join("\n") : l?.scripture ? [l.label, l.ar, l.scripture, l.ref].filter(Boolean).join("\n") : l?.quote ? `${l.from ? l.from + ": " : ""}${l.quote}` : String(l))).join("\n\n");

/**
 * The email. `lines` are the blocks above; `facts` an optional table; `tag` a small label above the title;
 * `preheader` the inbox preview line; `tone` one of LOOK; `prefs` the reader's own link to choose which emails they get.
 */
export function letter({ title, lines = [], link = "", label = "Open the app", note = "", facts = null, tag = "", preheader = "", tone = "navy", prefs = "" }) {
  const origin = config.origin || "", k = LOOK[tone] || LOOK.navy, pics = esc(mailOrigin()), greeting = !!k.art;
  const pre = esc(preheader || (lines.find((l) => typeof l === "string") || title)).slice(0, 140);
  const brand = `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:12px"><img src="${pics}/brand/companion-128.jpg?v=6" width="42" height="42" alt="" style="display:block;border-radius:50%;border:2px solid ${k.gold}"></td><td><div style="font:700 18px/1.2 ${FONT};color:#ffffff">${esc(config.assistantName)}</div>${config.appName !== config.assistantName ? `<div style="font:400 13px/1.4 ${FONT};color:#d3dfe8">${esc(config.appName)}</div>` : ""}</td></tr></table>`;
  const heading = (c, cls = "") => `${tag ? `<div${cls ? ` class="sm-mark"` : ""} style="margin:0 0 8px;font:600 14px/1.35 ${FONT};color:${cls ? k.mark : k.gold}">${esc(tag)}</div>` : ""}<h1${cls} style="margin:0;font:700 ${greeting ? 30 : 26}px/1.25 ${greeting ? SERIF : FONT};color:${c};letter-spacing:-.01em">${esc(title)}</h1>`;
  const top = greeting
    ? `<tr><td style="background:${k.top};padding:14px 24px">${brand}</td></tr>
<tr><td style="background:${k.top};font-size:0;line-height:0"><img src="${pics}/brand/mail/${k.art}.jpg" width="600" alt="" style="display:block;width:100%;height:auto;border:0"></td></tr>
<tr><td class="sm-pad sm-card" style="padding:28px 34px 0;background:#ffffff">${heading(INK, ` class="sm-ink"`)}</td></tr>`
    : `<tr><td class="sm-pad" background="${tone === "navy" || tone === "message" ? `${pics}/brand/mail/simrah.jpg` : ""}" bgcolor="${k.top}" style="background-color:${k.top};background-size:cover;background-position:right top;border-bottom:3px solid ${k.gold};padding:22px 34px 28px">${brand}<div style="height:26px;line-height:26px;font-size:0">&nbsp;</div>${heading("#ffffff")}</td></tr>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(title)}</title>
<!--[if mso]><style>table,td,p,a,h1,div{font-family:Arial,sans-serif!important}</style><![endif]-->
<style>:root{color-scheme:light dark}@media (max-width:600px){.sm-out{padding:0!important}.sm-shell{border-radius:0!important}.sm-pad{padding-left:20px!important;padding-right:20px!important}.sm-btn{display:block!important;text-align:center!important}.sm-btnt{width:100%!important}}@media (prefers-color-scheme:dark){.sm-bg{background:#0a131b!important}.sm-card{background:#13202b!important}.sm-shell{border-color:#22323f!important}.sm-ink{color:#eaf1f6!important}.sm-mute,.sm-mute a{color:#a9bac7!important}.sm-soft{background:#1b2c3a!important}.sm-box,.sm-line{border-color:#2a3d4c!important}.sm-mark{color:${k.gold}!important}}</style></head>
<body class="sm-bg" style="margin:0;padding:0;background:#e9eff4;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${pre}&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" class="sm-bg" width="100%" cellpadding="0" cellspacing="0" style="background:#e9eff4"><tr><td class="sm-out" align="center" style="padding:28px 10px">
<table role="presentation" class="sm-shell sm-card" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #d9e2e9">
${top}
<tr><td class="sm-pad sm-card" style="padding:${greeting ? 16 : 28}px 34px 28px;background:#ffffff">
${lines.map((l) => block(l, k)).join("\n")}
${facts ? factsTable(facts) : ""}
${link ? `<table role="presentation" class="sm-btnt" cellpadding="0" cellspacing="0" style="margin:10px 0 4px"><tr><td style="border-radius:12px;background:${k.accent}"><a class="sm-btn" href="${esc(link)}" style="display:inline-block;padding:15px 28px;font:700 16px/1.1 ${FONT};color:#ffffff;text-decoration:none;border-radius:12px">${esc(label)}</a></td></tr></table>` : ""}
${note ? `<p class="sm-mute sm-line" style="margin:26px 0 0;padding-top:16px;border-top:1px solid ${LINE};font:400 13px/1.55 ${FONT};color:${MUTED}">${esc(note)}</p>` : ""}
</td></tr>
<tr><td class="sm-soft sm-mute" align="center" style="padding:20px 24px 24px;background:#f5f8fa;font:400 12.5px/1.6 ${FONT};color:${MUTED}">${productBadge()}
<div style="margin-top:8px">${esc(config.appName)}${origin ? ` &nbsp;&middot;&nbsp; <a href="${esc(origin)}" style="color:${MUTED}">${esc(origin.replace(/^https?:\/\//, ""))}</a>` : ""}${prefs ? `<br><a href="${esc(prefs)}" style="color:${MUTED}">Choose which emails you get, or stop these</a>` : ""}</div></td></tr>
</table></td></tr></table></body></html>`;
}
