// v2.32 CV Studio: several CVs, each edited section by section with a live A4 preview in 14 designs, Simrah writing
// alongside (summary, achievement bullets, tailoring to a job advert, ATS check, cover letter, interview prep,
// translation, import from an old CV), and export to PDF, Word, plain text (for job portals) and a backup file.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, toast, sheet, confirmDialog } from "../ui.js";

export const TEMPLATES = [
  ["modern", "Modern", "Coloured side column", ["creative"]], ["classic", "Classic (ATS)", "One plain column, safest for job portals", ["ats"]], ["executive", "Executive", "Bold banner, serif headings", ["executive"]],
  ["academic", "Academic", "Publications first, for researchers", ["academic", "ats"]], ["creative", "Creative", "Colour block and cards", ["creative"]], ["compact", "Compact", "Two dense columns, one page", ["ats"]],
  ["aurora", "Aurora", "Gradient banner, dotted headings", ["creative"]], ["slate", "Slate", "Dark side panel, light page", ["creative", "tech"]], ["timeline", "Timeline", "A clear line through your career", ["minimal"]],
  ["minimal", "Minimal", "Airy, light type, nothing extra", ["minimal", "ats"]], ["monogram", "Monogram", "Your initials, pill headings", ["creative", "minimal"]], ["tech", "Tech", "Mono headings, built for engineers", ["tech"]],
  ["boardroom", "Boardroom", "Split banner, serif, for leaders", ["executive"]], ["nordic", "Nordic", "Soft cards on a warm page", ["minimal", "creative"]],
];
export const TEMPLATE_TAGS = [["all", "All"], ["ats", "ATS-safe"], ["creative", "Creative"], ["academic", "Academic"], ["executive", "Executive"], ["minimal", "Minimal"], ["tech", "Tech"]];
export const COLOURS = ["#0f4c5c", "#0b3a75", "#1d4ed8", "#4c1d95", "#7c3aed", "#9d174d", "#be123c", "#7c2d12", "#b45309", "#14532d", "#0f766e", "#1f2937", "#334155", "#0e7490", "#a21caf", "#3f6212"];
export const FONTS = [["sans", "Clean"], ["modern", "Modern"], ["humanist", "Friendly"], ["geo", "Geometric"], ["serif", "Classic serif"], ["elegant", "Elegant serif"], ["mono", "Mono"]];
const LEVELS = ["Native", "Fluent", "Professional", "Conversational", "Basic"];
// [key, label, fields: [name, label, kind?]] — kind: text (default), area, lines, check, list, select
const SECS = {
  summary: { label: "Profile summary" },
  experience: { label: "Experience", fields: [["role", "Job title"], ["org", "Organisation"], ["location", "Location"], ["start", "Start (e.g. Jan 2022)"], ["end", "End"], ["current", "I work here now", "check"], ["bullets", "Achievements, one per line", "lines"]], title: (x) => [x.role, x.org].filter(Boolean).join(" · ") || "New role", blank: { role: "", org: "", bullets: [] } },
  education: { label: "Education", fields: [["degree", "Qualification (e.g. BSc Accounting)"], ["school", "School or university"], ["location", "Location"], ["start", "Start"], ["end", "End or expected"], ["grade", "Grade or class"], ["notes", "Notes (project, honours)", "area"]], title: (x) => x.degree || x.school || "New qualification", blank: { degree: "", school: "" } },
  skills: { label: "Skills", fields: [["group", "Group (e.g. Technical)"], ["items", "Skills, separated by commas", "list"]], title: (x) => x.group || "Skills", blank: { group: "", items: [] } },
  certifications: { label: "Certifications", fields: [["name", "Certificate"], ["issuer", "Issued by"], ["date", "Date"], ["id", "Credential ID"]], title: (x) => x.name || "New certificate", blank: { name: "" } },
  projects: { label: "Projects", fields: [["name", "Project"], ["link", "Link"], ["desc", "What you did and the result", "area"]], title: (x) => x.name || "New project", blank: { name: "" } },
  publications: { label: "Publications", fields: [["citation", "Full citation", "area"]], title: (x) => (x.citation || "New publication").slice(0, 60), blank: { citation: "" } },
  languages: { label: "Languages", fields: [["name", "Language"], ["level", "Level", "select", LEVELS]], title: (x) => x.name || "New language", blank: { name: "", level: "Fluent" } },
  awards: { label: "Awards", fields: [["name", "Award"], ["year", "Year"], ["desc", "Why", "area"]], title: (x) => x.name || "New award", blank: { name: "" } },
  volunteering: { label: "Volunteering", fields: [["role", "Role"], ["org", "Organisation"], ["start", "Start"], ["end", "End"], ["desc", "What you did", "area"]], title: (x) => x.role || "New role", blank: { role: "" } },
  referees: { label: "Referees", fields: [["name", "Name"], ["title", "Title"], ["org", "Organisation"], ["contact", "Email or phone"]], title: (x) => x.name || "New referee", blank: { name: "" } },
  custom: { label: "Extra section", fields: [["title", "Section title"], ["items", "Lines, one per line", "lines"]], title: (x) => x.title || "New section", blank: { title: "", items: [] } },
};
const SIDE = { modern: ["skills", "languages", "certifications", "awards"], creative: ["skills", "languages", "certifications"], compact: ["skills", "languages", "certifications", "awards", "referees"], aurora: ["skills", "languages", "certifications", "awards", "referees"], slate: ["skills", "languages", "certifications", "awards", "referees"], boardroom: ["skills", "languages", "certifications", "awards", "referees"] };
const luminance = (hex) => { const n = parseInt(String(hex).slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const initials = (n) => String(n || "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "CV";
const dates = (x) => [x.start, x.current ? "Present" : x.end].filter(Boolean).join(" – ");
const words = (t) => String(t || "").split(/\s+/).filter(Boolean).length;
const VERBS = /^(led|managed|built|created|designed|developed|delivered|launched|grew|increased|reduced|cut|improved|achieved|won|trained|coordinated|organised|organized|negotiated|analysed|analyzed|implemented|introduced|supervised|taught|wrote|planned|raised|saved|sold|resolved|streamlined|established|founded|ran|handled|prepared|audited|researched|published|presented|mentored|automated|secured|generated|expanded|directed|oversaw)\b/i;

/* ---------- the CV itself (preview and print) ---------- */
export function renderCv(cv) {
  const p = cv.person || {}, st = cv.style || {}, tpl = st.template || "modern", side = SIDE[tpl] || [];
  const hidden = new Set(cv.hidden || []);
  const has = (k) => !hidden.has(k) && (k === "summary" ? !!cv.summary : k === "referees" ? (cv.referees || []).length || cv.refereesOnRequest : (cv[k] || []).length);
  const sec = (k) => {
    const S = SECS[k], items = cv[k] || [];
    const body = k === "summary" ? [h("p", null, cv.summary)]
      : k === "experience" || k === "volunteering" ? items.map((x) => h("div", { class: "cvp-item" }, h("div", { class: "cvp-row" }, h("b", null, x.role), h("span", { class: "cvp-date" }, dates(x))), h("div", { class: "cvp-org" }, [x.org, x.location].filter(Boolean).join(", ")), (x.bullets || []).length ? h("ul", null, x.bullets.map((b) => h("li", null, b))) : x.desc ? h("p", null, x.desc) : null))
      : k === "education" ? items.map((x) => h("div", { class: "cvp-item" }, h("div", { class: "cvp-row" }, h("b", null, x.degree), h("span", { class: "cvp-date" }, dates(x))), h("div", { class: "cvp-org" }, [x.school, x.location, x.grade].filter(Boolean).join(", ")), x.notes ? h("p", null, x.notes) : null))
      : k === "skills" ? items.map((g) => h("div", { class: "cvp-skillgroup" }, g.group ? h("b", null, g.group) : null, h("div", { class: "cvp-tags" }, (g.items || []).map((s) => h("span", null, s)))))
      : k === "certifications" ? items.map((x) => h("div", { class: "cvp-item" }, h("div", { class: "cvp-row" }, h("b", null, x.name), h("span", { class: "cvp-date" }, x.date)), x.issuer || x.id ? h("div", { class: "cvp-org" }, [x.issuer, x.id && `ID ${x.id}`].filter(Boolean).join(" · ")) : null))
      : k === "projects" ? items.map((x) => h("div", { class: "cvp-item" }, h("b", null, x.name), x.link ? h("div", { class: "cvp-org" }, x.link) : null, x.desc ? h("p", null, x.desc) : null))
      : k === "publications" ? [h(tpl === "academic" ? "ol" : "ul", { class: "cvp-pubs" }, items.map((x) => h("li", null, x.citation)))]
      : k === "languages" ? [h("div", { class: "cvp-tags" }, items.map((x) => h("span", null, `${x.name}${x.level ? ` · ${x.level}` : ""}`)))]
      : k === "awards" ? items.map((x) => h("div", { class: "cvp-item" }, h("div", { class: "cvp-row" }, h("b", null, x.name), h("span", { class: "cvp-date" }, x.year)), x.desc ? h("p", null, x.desc) : null))
      : k === "referees" ? (cv.refereesOnRequest && !items.length ? [h("p", null, "Available on request.")] : items.map((x) => h("div", { class: "cvp-item" }, h("b", null, x.name), h("div", { class: "cvp-org" }, [x.title, x.org].filter(Boolean).join(", ")), x.contact ? h("div", null, x.contact) : null)))
      : k === "custom" ? [] : [];
    if (k === "custom") return items.map((x) => h("section", null, h("h2", null, x.title || "More"), h("ul", null, (x.items || []).map((i) => h("li", null, i)))));
    return [h("section", null, h("h2", null, k === "summary" ? (tpl === "academic" ? "Research profile" : "Profile") : S.label), ...body)];
  };
  const order = (cv.order || Object.keys(SECS)).filter(has);
  const main = order.filter((k) => !side.includes(k)).flatMap(sec), aside = order.filter((k) => side.includes(k)).flatMap(sec);
  const contacts = [p.email, p.phone, p.location, p.website, p.linkedin].filter(Boolean);
  const photo = st.photo && p.photo ? h("img", { class: "cvp-photo", src: p.photo, alt: "" }) : null;
  const mono = tpl === "monogram" && !photo ? h("span", { class: "cvp-mono", "aria-hidden": "true" }, initials(p.name)) : null;
  const ident = h("div", { class: "cvp-ident" }, h("h1", null, p.name || "Your name"), p.title ? h("p", { class: "cvp-role" }, p.title) : null);
  const contactBox = h("div", { class: "cvp-contacts" }, contacts.map((c) => h("span", null, c)));
  // contacts sit under the name in most designs; Boardroom puts them in their own column, Slate in the side panel
  if (tpl !== "boardroom") ident.append(contactBox);
  const head = h("header", { class: "cvp-head" }, photo, mono, ident, tpl === "boardroom" ? contactBox : null);
  const root = h("div", { class: `cvp t-${tpl} f-${st.font || "sans"} s-${st.size || "normal"} d-${st.density || "normal"} h-${st.heading || "underline"} ph-${st.photoShape || "circle"}` });
  const accent = /^#[0-9a-f]{6}$/i.test(st.colour || "") ? st.colour : "#0f4c5c";
  root.style.setProperty("--cv", accent);
  root.style.setProperty("--on", luminance(accent) > 0.45 ? "#111827" : "#ffffff");
  if (tpl === "modern" || tpl === "creative" || tpl === "aurora") root.append(head, ...(tpl === "modern" ? [h("aside", { class: "cvp-side" }, ...aside), h("div", { class: "cvp-main" }, ...main)] : [h("div", { class: "cvp-main" }, ...main), h("aside", { class: "cvp-side" }, ...aside)]));
  else if (tpl === "slate") { const sideHead = h("div", { class: "cvp-sidehead" }, photo, mono, h("h1", null, p.name || "Your name"), p.title ? h("p", { class: "cvp-role" }, p.title) : null, h("ul", { class: "cvp-contactlist" }, contacts.map((c) => h("li", null, c)))); root.append(h("aside", { class: "cvp-side" }, sideHead, ...aside), h("div", { class: "cvp-main" }, ...main)); }
  else if (tpl === "boardroom") root.append(head, h("div", { class: "cvp-body" }, h("div", { class: "cvp-main" }, ...main), h("aside", { class: "cvp-side" }, ...aside)));
  else if (tpl === "compact") root.append(head, h("div", { class: "cvp-body" }, h("div", null, ...main), h("aside", null, ...aside)));
  else root.append(head, h("div", { class: "cvp-main" }, ...main, ...aside));
  if (st.fit) root.dataset.fit = "1";
  return root;
}

const MM = 96 / 25.4;
// v2.45.2 printed pages keep a margin: none at the top of page one (the design's own banner and padding), 14mm at
// the top of every later page and 12mm at the bottom of every page. The preview's page guides and "fit to one
// page" measure against the same printable heights.
const FIRST_PX = (297 - 12) * MM, NEXT_PX = (297 - 14 - 12) * MM;
const CV_CSS = "/css/cv.css?v=2.45.2";
/**
 * "Fit to one page": the whole page is scaled down (never below 70%) until it fits one A4 sheet. The page is laid out
 * wider by the same factor, so lines wrap less too; the negative bottom margin keeps the printed height at one page.
 * Works in the preview and in the print frame. Returns the scale used.
 */
export function fitPage(el) {
  for (const prop of ["transform", "transform-origin", "width", "min-height", "margin-bottom"]) el.style.removeProperty(prop);
  if (!el.dataset.fit) return 1;
  let k = 1;
  el.style.minHeight = "0px"; // measure the content itself, not the page's minimum height
  while (el.offsetHeight * k > FIRST_PX - 2 && k > 0.7) {
    k = Math.round((k - 0.02) * 100) / 100;
    el.style.width = `${794 / k}px`;
    el.style.transform = `scale(${k})`; el.style.transformOrigin = "top left";
  }
  el.style.minHeight = `${FIRST_PX / k}px`;
  if (k < 1) el.style.marginBottom = `${-(el.offsetHeight * (1 - k))}px`;
  return k;
}
export const pageCount = (el, k = 1) => { const hgt = el.offsetHeight * k - 4; return hgt <= FIRST_PX ? 1 : 1 + Math.ceil((hgt - FIRST_PX) / NEXT_PX); };
/** Where each printed page starts, in the CV's own (unscaled) pixels. */
const pageTops = (n) => Array.from({ length: n - 1 }, (_, i) => FIRST_PX + i * NEXT_PX);
/** Which design suits this person: from the job they target, their field and how much they have done. */
export function suggestDesign(cv, profile = {}) {
  const hay = `${cv.target?.job || ""} ${cv.person?.title || ""} ${profile.researchField || ""}`.toLowerCase();
  const years = (cv.experience || []).length;
  if (profile.role === "researcher" || (cv.publications || []).length >= 2 || /professor|lecturer|research|scientist|phd/.test(hay)) return ["academic", "Researchers do best with publications first."];
  if (/develop|engineer|software|data|devops|programmer|cyber|it\b|machine learning|ai\b/.test(hay)) return ["tech", "A clean technical layout that puts projects and skills forward."];
  if (/design|creative|marketing|brand|media|content|photograph|fashion|art\b/.test(hay)) return ["aurora", "A confident, visual layout for creative roles."];
  if (/director|head of|chief|executive|manager|partner|vp\b|principal/.test(hay) || years >= 5) return ["boardroom", "A strong banner and serif type for senior roles."];
  if (/bank|account|audit|government|ngo|civil|admin|law|legal/.test(hay)) return ["classic", "Plain and safe for portals that scan your CV."];
  if (years <= 1) return ["timeline", "A clear line through your studies and first experience."];
  return ["modern", "A balanced layout that suits most roles."];
}

/** Plain text in the order recruiters and job portals read it. */
function cvPlain(cv) {
  const p = cv.person || {}, L = [p.name, p.title, [p.email, p.phone, p.location, p.website, p.linkedin].filter(Boolean).join(" | "), ""];
  const hidden = new Set(cv.hidden || []);
  for (const k of cv.order || Object.keys(SECS)) {
    if (hidden.has(k)) continue; const it = cv[k] || [];
    if (k === "summary" && cv.summary) L.push("PROFILE", cv.summary, "");
    else if (k === "custom") for (const c of it) L.push(String(c.title || "More").toUpperCase(), ...(c.items || []).map((i) => `- ${i}`), "");
    else if (it.length) {
      L.push(SECS[k].label.toUpperCase());
      for (const x of it) {
        if (k === "skills") L.push(`${x.group ? `${x.group}: ` : ""}${(x.items || []).join(", ")}`);
        else if (k === "publications") L.push(`- ${x.citation}`);
        else if (k === "languages") L.push(`${x.name} (${x.level})`);
        else L.push([x.role || x.degree || x.name, x.org || x.school || x.issuer, dates(x) || x.date || x.year].filter(Boolean).join(" | "), ...(x.bullets || []).map((b) => `- ${b}`), ...[x.desc, x.notes, x.grade].filter(Boolean));
      }
      L.push("");
    }
  }
  return L.filter((x) => x !== undefined).join("\n");
}

/** Checks done on the phone, without AI: what recruiters and applicant-tracking systems look for. */
function localCheck(cv) {
  const p = cv.person || {}, out = [], exp = cv.experience || [], bullets = exp.flatMap((x) => x.bullets || []);
  const add = (sev, problem, fix) => out.push({ severity: sev, problem, fix });
  if (!p.email) add("high", "No email address", "Add a professional email in Your details.");
  if (!p.phone) add("high", "No phone number", "Add a phone number recruiters can call.");
  const sw = words(cv.summary); if (!sw) add("medium", "No profile summary", "Ask Simrah to write one, then make it yours."); else if (sw < 30 || sw > 110) add("low", `Summary is ${sw} words`, "Aim for 40 to 90 words.");
  if (!exp.length && !(cv.education || []).length) add("high", "No experience or education", "Add at least one of them.");
  exp.forEach((x) => { if (!(x.bullets || []).length) add("medium", `"${x.role || x.org}" has no achievements`, "Use Improve bullets to write 3 to 5."); if (!x.start) add("low", `"${x.role || x.org}" has no dates`, "Add start and end dates."); });
  if (bullets.length) { const v = bullets.filter((b) => VERBS.test(b.trim())).length / bullets.length, n = bullets.filter((b) => /\d/.test(b)).length / bullets.length;
    if (v < .6) add("medium", `Only ${Math.round(v * 100)}% of bullets start with an action verb`, "Start with Led, Built, Increased, Reduced…");
    if (n < .3) add("medium", `Only ${Math.round(n * 100)}% of bullets show a number`, "Add results: %, ₦, people, time saved."); }
  if (!(cv.skills || []).some((g) => (g.items || []).length)) add("medium", "No skills listed", "Add the skills the job asks for.");
  const total = words(cvPlain(cv)); if (total > 1100) add("low", `About ${total} words (likely over 2 pages)`, "Cut older or less relevant detail.");
  if (cv.style?.photo && cv.style?.template === "classic") add("low", "Photo on the ATS design", "Some job portals can't read photos; leave it off for online applications.");
  const score = Math.max(0, 100 - out.reduce((s, x) => s + ({ high: 18, medium: 8, low: 3 })[x.severity], 0));
  return { score, issues: out };
}
/** How many of the advert's important words the CV already has. */
function keywordMatch(cv, advert) {
  const stop = new Set("about after again also among and any are been being both but can could each from have having here into its more most must other over should such than that their them then there these they this those through under very what when where which while will with within without would your you our the for not all may per new use using work working years year team role job will able good strong".split(" "));
  const tokens = (t) => String(t || "").toLowerCase().match(/[a-z][a-z+#.-]{3,}/g) || [];
  const freq = new Map(); for (const w of tokens(advert)) if (!stop.has(w)) freq.set(w, (freq.get(w) || 0) + 1);
  const top = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([w]) => w);
  const have = new Set(tokens(cvPlain(cv)));
  const present = top.filter((w) => have.has(w)), missing = top.filter((w) => !have.has(w));
  return { pct: top.length ? Math.round(present.length / top.length * 100) : 0, present, missing };
}

/* ---------- exports ---------- */
function printCv(cv) {
  const f = Object.assign(document.createElement("iframe"), { title: "Print CV" }); f.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;visibility:hidden"; // a real A4 width, so "fit to one page" measures the true layout document.body.append(f);
  const d = f.contentDocument; d.open(); d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${(cv.person?.name || "CV").replace(/[<&]/g, "")}</title><link rel="stylesheet" href="${CV_CSS}"></head><body></body></html>`); d.close();
  const el = renderCv(cv); d.body.append(d.importNode(el, true)); d.body.firstChild.style.setProperty("--cv", cv.style?.colour || "#0f4c5c");
  if (cv.style?.fit) setTimeout(() => fitPage(d.body.firstChild), 450);
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } finally { setTimeout(() => f.remove(), 60000); } }, 700);
}
async function wordCv(cv) {
  const { buildDocx } = await import("../research/docx.js"), { download, fileSafe } = await import("../research/export.js");
  const p = cv.person || {}, hidden = new Set(cv.hidden || []), sections = [];
  for (const k of cv.order || Object.keys(SECS)) {
    if (hidden.has(k)) continue; const it = cv[k] || [];
    let md = "";
    if (k === "summary") md = cv.summary || "";
    else if (k === "experience" || k === "volunteering") md = it.map((x) => `**${x.role}** · ${[x.org, x.location].filter(Boolean).join(", ")} · ${dates(x)}\n${(x.bullets || []).map((b) => `- ${b}`).join("\n")}${x.desc ? `\n${x.desc}` : ""}`).join("\n\n");
    else if (k === "education") md = it.map((x) => `**${x.degree}** · ${[x.school, x.grade].filter(Boolean).join(", ")} · ${dates(x)}${x.notes ? `\n${x.notes}` : ""}`).join("\n\n");
    else if (k === "skills") md = it.map((g) => `${g.group ? `**${g.group}:** ` : ""}${(g.items || []).join(", ")}`).join("\n\n");
    else if (k === "publications") md = it.map((x) => `- ${x.citation}`).join("\n");
    else if (k === "languages") md = it.map((x) => `- ${x.name} (${x.level})`).join("\n");
    else if (k === "referees") md = cv.refereesOnRequest && !it.length ? "Available on request." : it.map((x) => `**${x.name}**, ${[x.title, x.org].filter(Boolean).join(", ")} · ${x.contact}`).join("\n\n");
    else if (k === "custom") { for (const c of it) sections.push({ title: c.title || "More", md: (c.items || []).map((i) => `- ${i}`).join("\n") }); continue; }
    else md = it.map((x) => `**${x.name}**${x.issuer ? ` · ${x.issuer}` : ""}${x.date || x.year ? ` · ${x.date || x.year}` : ""}${x.link ? ` · ${x.link}` : ""}${x.desc ? `\n${x.desc}` : ""}`).join("\n\n");
    if (md.trim()) sections.push({ title: k === "summary" ? "Profile" : SECS[k].label, md });
  }
  const blob = buildDocx({ title: p.name || "Curriculum vitae", subtitle: [p.title, p.email, p.phone, p.location].filter(Boolean).join("  ·  "), sections });
  download(`${fileSafe(`CV ${p.name || ""}`)}.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", blob);
}

/* ---------- the page ---------- */
export async function cvStudio({ main, setTitle, params }) {
  setTitle("CV Studio");
  if (!document.getElementById("cv-style")) document.head.append(h("link", { id: "cv-style", rel: "stylesheet", href: CV_CSS }));
  main.className = "main cvs-main";
  if (params?.id) return editor(main, params.id);
  let d; try { d = await api.get("/api/cv-studio"); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; }
  const create = async (body) => { try { const r = await api.post("/api/cv-studio", body); go(`/cv/${r.id}`); } catch (e) { toast(e.message); } };
  const importOld = () => sheet("Start from your old CV", (close) => {
    const ta = h("textarea", { class: "input", rows: 8, maxlength: 30000, placeholder: "Paste your old CV or LinkedIn profile here, or upload the file." });
    const up = h("span"); import("../research/fileText.js").then(({ uploadInto }) => up.append(uploadInto(h, icon, toast, ta, { label: "Upload CV (Word or PDF)", multiple: false })));
    const go2 = h("button", { class: "btn big", type: "button" }, icon("sparkle"), "Read it and build my CV");
    go2.onclick = async () => { go2.disabled = true; go2.lastChild.textContent = "Simrah is reading it…"; try { const r = await api.post("/api/cv-studio/ai", { task: "import", text: ta.value }); const n = await api.post("/api/cv-studio", { title: `CV · ${r.cv.person?.name || "imported"}`, cv: r.cv }); close(); go(`/cv/${n.id}`); } catch (e) { toast(e.message); go2.disabled = false; go2.lastChild.textContent = "Read it and build my CV"; } };
    return h("div", { class: "stack" }, h("p", { class: "small muted" }, "Simrah turns it into a clean, structured CV. Nothing is invented: check every detail."), h("div", { class: "rs-field-top" }, h("span", null, "Your old CV"), up), ta, go2);
  });
  main.replaceChildren(h("div", { class: "cvs" },
    h("section", { class: "cvs-hero" }, h("span", { class: "cvs-ic" }, icon("file")), h("div", null, h("h1", null, "CV Studio"), h("p", null, "Professional CVs in 14 designs, written with Simrah, tailored to each job and checked like a recruiter would. Export to PDF and Word."))),
    h("div", { class: "cvs-start" },
      h("button", { type: "button", onclick: () => create({}) }, icon("user"), h("b", null, "Start from my profile"), h("small", null, "Your name, contacts, studies and work are filled in.")),
      h("button", { type: "button", onclick: importOld }, icon("upload"), h("b", null, "Import my old CV"), h("small", null, "Word, PDF or pasted text. Simrah structures it.")),
      h("button", { type: "button", onclick: () => create({ title: "New CV", cv: { person: { name: state.user?.name || "", email: state.user?.email || "" } } }) }, icon("plus"), h("b", null, "Start blank"), h("small", null, "An empty CV, section by section."))),
    d.cvs.length ? h("h3", null, `Your CVs · ${d.cvs.length}`) : null,
    h("div", { class: "cvs-list" }, ...d.cvs.map((c) => { const b = h("button", { type: "button", class: "cvs-card", onclick: () => go(`/cv/${c.id}`) }, h("b", null, c.title), h("small", null, [c.job && `For ${c.job}`, (TEMPLATES.find((t) => t[0] === c.template) || [])[1]].filter(Boolean).join(" · ") || c.name || ""), h("small", null, `Edited ${new Date(c.updated_at).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}`)); b.style.setProperty("--cv", c.colour || "#0f766e"); return b; }))));
}

async function editor(main, id) {
  let doc; try { doc = await api.get(`/api/cv-studio/${id}`); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; }
  let cv = doc.cv, title = doc.title, tab = "edit", timer = null, saving = false;
  const status = h("small", { class: "muted" }, "Saved");
  const save = () => { status.textContent = "Saving…"; clearTimeout(timer); timer = setTimeout(async () => { if (saving) return save(); saving = true; try { await api.put(`/api/cv-studio/${id}`, { title, cv }); status.textContent = "Saved"; } catch (e) { status.textContent = "Not saved: " + e.message; } finally { saving = false; } }, 700); };
  const changed = () => { drawPreview(); save(); };
  // v2.33 the preview shows how many pages the CV runs to, with page-break guides, and on a phone can zoom to full size.
  let zoom = "fit";
  const pagesChip = h("span", { class: "cvs-pages" }), zoomBtn = h("button", { class: "cvs-zoom", type: "button", "aria-label": "Zoom the preview" }, icon("expand"), h("span", null, "Full size"));
  const previewBox = h("div", { class: "cvs-preview" }), previewWrap = h("div", { class: "cvs-preview-wrap" }, h("div", { class: "cvs-pvbar" }, pagesChip, h("span", { class: "grow" }), zoomBtn), previewBox);
  zoomBtn.onclick = () => { zoom = zoom === "fit" ? "full" : "fit"; zoomBtn.lastChild.textContent = zoom === "fit" ? "Full size" : "Fit to screen"; previewWrap.classList.toggle("full", zoom === "full"); drawPreview(); };
  function drawPreview() {
    const el = renderCv(cv); previewBox.replaceChildren(el);
    requestAnimationFrame(() => {
      const k = fitPage(el);
      const phone = matchMedia("(max-width: 1099px)").matches, pad = parseFloat(getComputedStyle(previewWrap).paddingLeft) || 14, w = previewWrap.clientWidth - pad * 2, s = zoom === "full" && phone ? 1 : Math.min(1, w / 794);
      previewBox.style.transform = `scale(${s})`; previewBox.style.height = `${el.offsetHeight * k * s}px`; previewBox.style.width = "794px";
      zoomBtn.hidden = !phone;
      const n = pageCount(el, k); pagesChip.textContent = `${n} page${n === 1 ? "" : "s"}${cv.style?.fit ? " · fitted" : ""}`; pagesChip.classList.toggle("multi", n > 1);
      pageTops(n).forEach((top, i) => previewBox.append(h("div", { class: "cvs-pb", style: { top: `${top}px` } }, h("span", null, `Page ${i + 2}`))));
    });
  }
  const panel = h("div", { class: "cvs-panel" }), tabs = h("div", { class: "cvs-tabs", role: "tablist" });
  const TABS = [["edit", "Content", "pen"], ["design", "Design", "image"], ["ai", "Simrah", "sparkle"], ["preview", "Preview", "eye", "only-phone"], ["export", "Export", "download"]];
  const drawTabs = () => tabs.replaceChildren(...TABS.map(([k, l, ic, cls]) => h("button", { type: "button", role: "tab", class: (tab === k ? "on " : "") + (cls || ""), "aria-selected": String(tab === k), onclick: () => { tab = k; drawTabs(); drawPanel(); window.scrollTo({ top: 0, behavior: "smooth" }); } }, icon(ic), h("span", null, l))));
  const input = (val, ph, on, { area = false, rows = 3, max = 400 } = {}) => { const el = area ? h("textarea", { class: "input", rows, maxlength: max, placeholder: ph }, val || "") : h("input", { class: "input", value: val || "", placeholder: ph, maxlength: max }); el.addEventListener("input", () => { on(el.value); changed(); }); return el; };
  const label = (t, el) => h("label", { class: "field" }, h("span", null, t), el);

  function personBox() {
    const p = cv.person ||= {};
    const photo = h("input", { type: "file", accept: "image/*", hidden: true });
    photo.onchange = async () => { const f = photo.files[0]; if (!f) return; const img = await createImageBitmap(f); const c = document.createElement("canvas"); const s = Math.min(1, 320 / Math.max(img.width, img.height)); c.width = img.width * s; c.height = img.height * s; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); p.photo = c.toDataURL("image/jpeg", .85); cv.style.photo = true; changed(); toast("Photo added."); };
    return h("details", { class: "cvs-sec", open: true }, h("summary", null, icon("user"), h("span", { class: "grow" }, "Your details")),
      h("div", { class: "cvs-sec-body" }, label("Full name", input(p.name, "e.g. Amina Yusuf", (v) => (p.name = v))), label("Professional title", input(p.title, "e.g. Chartered Accountant", (v) => (p.title = v))),
        h("div", { class: "cvs-two" }, label("Email", input(p.email, "you@example.com", (v) => (p.email = v))), label("Phone", input(p.phone, "0803 …", (v) => (p.phone = v)))),
        h("div", { class: "cvs-two" }, label("Location", input(p.location, "e.g. Kano, Nigeria", (v) => (p.location = v))), label("Website", input(p.website, "optional", (v) => (p.website = v)))),
        label("LinkedIn", input(p.linkedin, "linkedin.com/in/…", (v) => (p.linkedin = v))),
        h("div", { class: "row wrap" }, photo, h("button", { class: "btn ghost small", type: "button", onclick: () => photo.click() }, icon("image"), p.photo ? "Change photo" : "Add a photo"), p.photo ? h("button", { class: "btn ghost small", type: "button", onclick: () => { p.photo = ""; cv.style.photo = false; changed(); drawPanel(); } }, "Remove photo") : null)));
  }
  function sectionBox(k, i) {
    const S = SECS[k], hidden = (cv.hidden ||= []).includes(k), order = cv.order;
    const move = (d) => (e) => { e.preventDefault(); const j = i + d; if (j < 0 || j >= order.length) return; [order[i], order[j]] = [order[j], order[i]]; changed(); drawPanel(); };
    const toggle = (e) => { e.preventDefault(); cv.hidden = hidden ? cv.hidden.filter((x) => x !== k) : [...cv.hidden, k]; changed(); drawPanel(); };
    const count = k === "summary" ? (cv.summary ? `${words(cv.summary)} words` : "empty") : `${(cv[k] || []).length}`;
    const body = h("div", { class: "cvs-sec-body" });
    if (k === "summary") body.append(input(cv.summary, "Three or four lines on who you are, what you do best and the result you bring.", (v) => (cv.summary = v), { area: true, rows: 5, max: 1500 }), h("button", { class: "btn soft small", type: "button", onclick: () => aiSummary() }, icon("sparkle"), "Write it with Simrah"));
    else {
      const list = cv[k] ||= [];
      list.forEach((x, j) => {
        const fields = S.fields.map(([f, l, kind, opts]) => {
          if (kind === "check") { const cb = h("input", { type: "checkbox", checked: !!x[f] }); cb.onchange = () => { x[f] = cb.checked; changed(); }; return h("label", { class: "rs-check" }, cb, h("span", null, l)); }
          if (kind === "select") { const s = h("select", { class: "input" }, opts.map((o) => h("option", { selected: x[f] === o }, o))); s.onchange = () => { x[f] = s.value; changed(); }; return label(l, s); }
          if (kind === "lines") return label(l, input((x[f] || []).join("\n"), l, (v) => (x[f] = v.split("\n").map((t) => t.replace(/^[-•*]\s*/, "").trim()).filter(Boolean)), { area: true, rows: 4, max: 4000 }));
          if (kind === "list") return label(l, input((x[f] || []).join(", "), l, (v) => (x[f] = v.split(/[,;\n]/).map((t) => t.trim()).filter(Boolean)), { max: 1500 }));
          return label(l, input(x[f], l, (v) => (x[f] = v), { area: kind === "area", max: kind === "area" ? 600 : 200 }));
        });
        body.append(h("div", { class: "cvs-item" }, h("div", { class: "cvs-item-top" }, h("b", null, S.title(x)),
          j > 0 ? h("button", { class: "cvs-mini", type: "button", "aria-label": "Move up", onclick: () => { [list[j - 1], list[j]] = [list[j], list[j - 1]]; changed(); drawPanel(); } }, icon("up")) : null,
          h("button", { class: "cvs-mini", type: "button", "aria-label": "Remove", onclick: async () => { if (await confirmDialog("Remove this entry?", "", "Remove", true)) { list.splice(j, 1); changed(); drawPanel(); } } }, icon("trash"))),
          ...fields, k === "experience" ? h("button", { class: "btn soft small", type: "button", onclick: () => aiBullets(j) }, icon("sparkle"), "Improve these bullets with Simrah") : null));
      });
      body.append(h("button", { class: "btn ghost small", type: "button", onclick: () => { list.push(structuredClone(S.blank)); changed(); drawPanel(); } }, icon("plus"), `Add ${S.label.toLowerCase().replace(/s$/, "")}`));
      if (k === "referees") { const cb = h("input", { type: "checkbox", checked: !!cv.refereesOnRequest }); cb.onchange = () => { cv.refereesOnRequest = cb.checked; changed(); }; body.append(h("label", { class: "rs-check" }, cb, h("span", null, "Write \"Available on request\" instead"))); }
      if (k === "publications" && state.user?.profile?.role === "researcher") body.append(h("button", { class: "btn soft small", type: "button", onclick: importPubs }, icon("book"), "Add my publications from Simrah Research"));
    }
    return h("details", { class: "cvs-sec", open: k === "summary" || k === "experience" }, h("summary", null, h("span", { class: "grow" }, S.label, " ", h("small", null, hidden ? "hidden" : count)),
      h("button", { class: "cvs-mini", type: "button", "aria-label": "Move section up", onclick: move(-1) }, icon("up")), h("button", { class: "cvs-mini", type: "button", "aria-label": "Move section down", onclick: move(1) }, icon("down")),
      h("button", { class: "cvs-mini", type: "button", "aria-label": hidden ? "Show section" : "Hide section", onclick: toggle }, icon(hidden ? "eye" : "close"))), body);
  }
  async function importPubs() {
    try { const d = await api.get("/api/research/projects"); const year = new Date().getFullYear(), name = cv.person?.name || state.user?.name || "";
      const pubs = (d.projects || []).filter((p) => ["journal", "publication"].includes(p.meta?.kind) || p.stage === "done").map((p) => ({ citation: `${name} (${p.stage === "done" ? new Date(p.updated_at).getFullYear() : `${year}, in preparation`}). ${p.title}.${p.meta?.venue ? ` ${p.meta.venue}.` : ""}` }));
      if (!pubs.length) return toast("No finished projects or journal articles in Simrah Research yet.");
      cv.publications = [...(cv.publications || []), ...pubs.filter((x) => !(cv.publications || []).some((y) => y.citation === x.citation))]; changed(); drawPanel(); toast(`Added ${pubs.length}.`); } catch (e) { toast(e.message); } }

  /* Simrah */
  const ai = (task, extra = {}) => api.post("/api/cv-studio/ai", { task, cv, ...extra });
  const working = (t) => h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), t);
  async function aiSummary() { sheet("Profile summary", (close) => { const box = h("div", { class: "stack" }, working("Simrah is writing three options…")); ai("summary").then((r) => box.replaceChildren(...(r.options || []).map((o) => h("div", { class: "cvs-opt" }, h("p", null, o), h("button", { class: "btn small", type: "button", onclick: () => { cv.summary = o; changed(); close(); drawPanel(); toast("Summary updated."); } }, icon("check"), "Use this"))))).catch((e) => box.replaceChildren(h("p", { class: "rs-ai-err" }, e.message))); return box; }); }
  async function aiBullets(j) { sheet("Achievement bullets", (close) => { const box = h("div", { class: "stack" }, working("Simrah is rewriting them…")); ai("bullets", { index: j }).then((r) => { const b = r.bullets || []; box.replaceChildren(h("ul", null, b.map((x) => h("li", null, x))), h("p", { class: "small muted" }, "Replace any [number] with your real figure."), h("button", { class: "btn", type: "button", onclick: () => { cv.experience[j].bullets = b; changed(); close(); drawPanel(); toast("Bullets updated."); } }, icon("check"), "Use these bullets")); }).catch((e) => box.replaceChildren(h("p", { class: "rs-ai-err" }, e.message))); return box; }); }
  function aiPanel() {
    const t = cv.target ||= {};
    const job = input(t.job, "Job title you're applying for", (v) => (t.job = v)), co = input(t.company, "Company", (v) => (t.company = v)), ad = input(t.advert, "Paste the job advert", (v) => (t.advert = v), { area: true, rows: 5, max: 8000 });
    const out = h("div", { class: "stack" });
    const run = (lbl, fn) => h("button", { class: "btn soft small", type: "button", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; out.replaceChildren(working(`${lbl}…`)); try { await fn(); } catch (er) { out.replaceChildren(h("p", { class: "rs-ai-err" }, er.message)); } finally { b.disabled = false; } } }, icon("sparkle"), lbl);
    const lc = localCheck(cv), km = t.advert ? keywordMatch(cv, t.advert) : null;
    const score = (n, label2) => h("div", { class: "cvs-score" + (n < 50 ? " low" : n < 75 ? " mid" : "") }, h("b", { class: "n" }, String(n)), h("div", null, h("b", null, label2), h("small", { class: "muted" }, n >= 75 ? "Strong" : n >= 50 ? "Good, with fixes below" : "Needs work")));
    return h("div", { class: "cvs-panel" },
      score(lc.score, "CV strength (checked on your phone)"), ...lc.issues.slice(0, 6).map((x) => h("div", { class: "cvs-issue " + x.severity }, h("b", null, x.problem), h("div", null, x.fix))),
      h("h3", null, "The job you want"), job, co, ad,
      km ? h("div", { class: "stack" }, score(km.pct, "Keyword match with the advert"), km.present.length ? h("div", { class: "cvs-kw" }, ...km.present.map((w) => h("span", null, w))) : null, km.missing.length ? h("div", null, h("small", { class: "muted" }, "In the advert, not in your CV (add only what you truly have):"), h("div", { class: "cvs-kw miss" }, ...km.missing.map((w) => h("span", null, w)))) : null) : null,
      h("div", { class: "row wrap" },
        run("Tailor my CV to this job", async () => { const r = await ai("tailor", { advert: t.advert }); out.replaceChildren(score(r.match || 0, "Simrah's match score"), r.summary ? h("div", { class: "cvs-opt" }, h("b", null, "A summary for this job"), h("p", null, r.summary), h("button", { class: "btn small", type: "button", onclick: () => { cv.summary = r.summary; changed(); toast("Summary updated."); } }, icon("check"), "Use it")) : null, ...[["Changes to make", r.changes], ["Your strengths for this job", r.strengths], ["What a recruiter may question", r.risks]].filter(([, a]) => a?.length).map(([l, a]) => h("div", { class: "cvs-opt" }, h("b", null, l), h("ul", null, a.map((x) => h("li", null, x))))), r.keywordsMissing?.length ? h("div", { class: "cvs-kw miss" }, ...r.keywordsMissing.map((w) => h("span", null, w))) : null); }),
        run("ATS and recruiter check", async () => { const r = await ai("ats"); out.replaceChildren(score(r.score || 0, "Simrah's ATS score"), ...(r.issues || []).map((x) => h("div", { class: "cvs-issue " + x.severity }, h("b", null, `${x.section ? `${x.section}: ` : ""}${x.problem}`), h("div", null, x.fix))), ...(r.good || []).map((g) => h("div", { class: "cvs-issue ok" }, g))); }),
        run("Write my cover letter", async () => { const r = await ai("cover", { advert: t.advert }); const ta = h("textarea", { class: "input", rows: 14 }, r.letter || ""); out.replaceChildren(h("b", null, "Cover letter"), ta, h("div", { class: "row wrap" }, h("button", { class: "btn soft small", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(ta.value); toast("Copied."); } catch { toast("Select to copy."); } } }, icon("copy"), "Copy"), h("button", { class: "btn small", type: "button", onclick: async () => { const { buildDocx } = await import("../research/docx.js"), { download, fileSafe } = await import("../research/export.js"); download(`${fileSafe(`Cover letter ${cv.person?.name || ""}`)}.docx`, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buildDocx({ title: cv.person?.name || "Cover letter", subtitle: [cv.person?.email, cv.person?.phone].filter(Boolean).join("  ·  "), sections: [{ title: `Application${t.job ? `: ${t.job}` : ""}`, md: ta.value }] })); } }, icon("download"), "Word"))); }),
        run("Prepare me for the interview", async () => { const r = await ai("interview", { advert: t.advert }); out.replaceChildren(...(r.questions || []).map((q, i) => h("details", { class: "cvs-opt" }, h("summary", null, h("b", null, `${i + 1}. ${q.q}`)), h("small", { class: "muted" }, q.why), h("p", null, q.answer))), r.ask?.length ? h("div", { class: "cvs-opt" }, h("b", null, "Questions to ask them"), h("ul", null, r.ask.map((x) => h("li", null, x)))) : null); }),
        run("Translate into another language", async () => { const lang = prompt("Translate into which language? (e.g. French, Arabic, Hausa)", "French"); if (!lang) { out.replaceChildren(); return; } const r = await ai("translate", { lang }); const n = await api.post("/api/cv-studio", { title: `${title} (${lang})`, cv: r.cv }); out.replaceChildren(h("p", null, `A ${lang} copy was made. `, h("a", { href: `/cv/${n.id}`, "data-link": "" }, "Open it"))); })),
      out);
  }
  let designFilter = "all";
  const SAMPLE = { person: { name: "Amina Yusuf", title: "Research Economist", email: "amina@example.com", phone: "+234 803 000 0000", location: "Kano, Nigeria" }, summary: "Economist with six years of experience in digital markets and AI adoption. Led three funded studies.", experience: [{ role: "Senior Research Associate", org: "Bayero University", location: "Kano", start: "2022", current: true, bullets: ["Led a 14-month study of 1,200 SMEs.", "Secured ₦18m in funding."] }, { role: "Data Analyst", org: "Kano Digital Hub", start: "2019", end: "2021", bullets: ["Built dashboards used by 40 officers."] }], education: [{ degree: "MSc Economics", school: "Bayero University", start: "2017", end: "2019", grade: "Distinction" }], skills: [{ group: "Technical", items: ["Stata", "R", "Python", "SQL"] }], languages: [{ name: "English", level: "Fluent" }], certifications: [{ name: "Data Analytics", issuer: "Coursera", date: "2021" }], publications: [{ citation: "Yusuf, A. (2023). Pricing AI tools in emerging markets." }], order: ["summary", "experience", "education", "skills", "certifications", "publications", "languages"], hidden: [] };
  function designPanel() {
    const st = cv.style ||= {};
    const set = (k, v) => () => { st[k] = v; changed(); drawPanel(); };
    const seg = (label, key, opts, dflt) => h("div", { class: "cvs-seg-wrap" }, h("small", null, label), h("div", { class: "cvs-seg", role: "radiogroup", "aria-label": label }, opts.map(([k, l]) => h("button", { type: "button", role: "radio", "aria-checked": String((st[key] || dflt) === k), class: (st[key] || dflt) === k ? "on" : "", onclick: set(key, k) }, l))));
    const sample = (cv.experience || []).length || (cv.education || []).length ? cv : { ...SAMPLE, person: { ...SAMPLE.person, ...(cv.person?.name ? { name: cv.person.name } : {}) } };
    const gallery = h("div", { class: "cvs-gal" });
    const drawGal = () => {
      gallery.replaceChildren(...TEMPLATES.filter((t) => designFilter === "all" || t[3].includes(designFilter)).map(([k, n, d]) => {
        const thumb = h("div", { class: "cvs-thumb" }), doc = renderCv({ ...sample, style: { ...st, template: k, fit: false, photo: false } });
        thumb.append(doc);
        requestAnimationFrame(() => { const sc = (thumb.clientWidth || 160) / 794; doc.style.transform = `scale(${sc})`; });
        return h("button", { type: "button", class: "cvs-tcard" + (st.template === k ? " on" : ""), "aria-pressed": String(st.template === k), onclick: () => { st.template = k; changed(); drawPanel(); } }, thumb, h("b", null, n), h("small", null, d));
      }));
    };
    drawGal();
    const filters = h("div", { class: "cvs-filters", role: "tablist" }, TEMPLATE_TAGS.map(([k, l]) => h("button", { type: "button", role: "tab", class: designFilter === k ? "on" : "", "aria-selected": String(designFilter === k), onclick: () => { designFilter = k; drawPanel(); } }, l)));
    const [sugT, sugWhy] = suggestDesign(cv, state.user?.profile || {});
    const custom = h("input", { type: "color", class: "cvs-colour-in", value: st.colour || "#0f4c5c", "aria-label": "Pick any colour" }); custom.oninput = () => { st.colour = custom.value; changed(); };
    custom.onchange = () => drawPanel();
    const surprise = () => { const t = TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)][0], c = COLOURS[Math.floor(Math.random() * COLOURS.length)], f = FONTS[Math.floor(Math.random() * FONTS.length)][0]; Object.assign(st, { template: t, colour: c, font: f }); changed(); drawPanel(); toast(`${TEMPLATES.find((x) => x[0] === t)[1]} in a new colour and typeface.`); };
    return h("div", { class: "cvs-panel" },
      h("div", { class: "cvs-suggest" }, h("span", { class: "cvs-suggest-ic" }, icon("sparkle")), h("div", null, h("b", null, `Suggested: ${TEMPLATES.find((t) => t[0] === sugT)[1]}`), h("small", null, sugWhy)), h("button", { class: "btn soft small", type: "button", onclick: () => { st.template = sugT; changed(); drawPanel(); } }, "Use it")),
      h("div", { class: "cvs-row-h" }, h("h3", null, `Designs · ${TEMPLATES.length}`), h("button", { class: "btn ghost small", type: "button", onclick: surprise }, icon("refresh"), "Surprise me")),
      filters, gallery,
      h("h3", null, "Colour"), h("div", { class: "cvs-swatches" }, COLOURS.map((c) => { const b = h("button", { type: "button", class: st.colour === c ? "on" : "", "aria-label": c, onclick: set("colour", c) }); b.style.background = c; return b; }), h("label", { class: "cvs-custom", title: "Any colour" }, custom, h("span", null, "Custom"))),
      h("h3", null, "Typography and spacing"),
      h("div", { class: "cvs-fonts" }, FONTS.map(([k, l]) => h("button", { type: "button", class: "cvs-font f-" + k + ((st.font || "sans") === k ? " on" : ""), "aria-pressed": String((st.font || "sans") === k), onclick: set("font", k) }, h("b", null, "Aa"), h("small", null, l)))),
      seg("Text size", "size", [["small", "Smaller"], ["normal", "Normal"], ["large", "Larger"]], "normal"),
      seg("Spacing", "density", [["compact", "Tight"], ["normal", "Normal"], ["airy", "Airy"]], "normal"),
      seg("Section headings", "heading", [["underline", "Underline"], ["bar", "Bar"], ["pill", "Pill"], ["plain", "Plain"]], "underline"),
      cv.person?.photo ? h("div", { class: "stack" }, h("label", { class: "rs-check" }, (() => { const cb = h("input", { type: "checkbox", checked: !!st.photo }); cb.onchange = () => { st.photo = cb.checked; changed(); drawPanel(); }; return cb; })(), h("span", null, "Show my photo")), st.photo ? seg("Photo shape", "photoShape", [["circle", "Round"], ["rounded", "Soft square"], ["square", "Square"]], "circle") : null) : null,
      h("label", { class: "rs-check cvs-fit" }, (() => { const cb = h("input", { type: "checkbox", checked: !!st.fit }); cb.onchange = () => { st.fit = cb.checked; changed(); }; return cb; })(), h("span", null, h("b", null, "Fit to one page"), h("small", null, "Scales the page down a little (never below 70%) so a CV that spills onto page two fits on one."))),
      h("p", { class: "small muted" }, "Applying online? Classic (ATS), Academic, Minimal and Compact are the safest for job portals; use the others when you send the PDF yourself."));
  }
  function exportPanel() {
    const btn = (ic, t, s, fn) => h("button", { class: "rs-exp", type: "button", onclick: async () => { try { await fn(); } catch (e) { toast(e.message); } } }, h("span", { class: "rs-act-ic" }, icon(ic)), h("span", { class: "rs-act-t" }, h("b", null, t), h("small", null, s)));
    return h("div", { class: "cvs-panel" },
      btn("download", "PDF", "Exactly as designed. Choose Save as PDF in the print dialog.", () => printCv(cv)),
      btn("file", "Word (.docx)", "Editable in Word and Google Docs", () => wordCv(cv)),
      btn("list", "Plain text for job portals", "Copies the CV in the order applicant-tracking systems read it", async () => { await navigator.clipboard.writeText(cvPlain(cv)); toast("Copied. Paste it into the job portal."); }),
      btn("copy", "Make a copy for another job", "Keep this one; tailor the copy", async () => { const n = await api.post("/api/cv-studio", { from: id, title: `${title} (copy)` }); go(`/cv/${n.id}`); }),
      btn("download", "Backup file", "Everything, to keep or move", async () => { const { download } = await import("../research/export.js"); download(`${(title || "cv").replace(/\W+/g, "-")}.json`, "application/json", JSON.stringify({ app: "simrah-cv", title, cv }, null, 1)); }),
      btn("trash", "Delete this CV", "Can't be undone", async () => { if (await confirmDialog("Delete this CV?", "It can't be undone.", "Delete", "hold")) { await api.delete(`/api/cv-studio/${id}`); go("/cv"); } }));
  }
  function drawPanel() {
    if (tab === "preview") { panel.replaceChildren(); previewWrap.hidden = false; drawPreview(); return; }
    if (matchMedia("(max-width: 1099px)").matches) previewWrap.hidden = true; else previewWrap.hidden = false;
    panel.replaceChildren(...(tab === "edit" ? [personBox(), ...(cv.order || Object.keys(SECS)).map((k, i) => sectionBox(k, i))] : tab === "design" ? [designPanel()] : tab === "ai" ? [aiPanel()] : [exportPanel()]));
    if (!previewWrap.hidden) drawPreview();
  }
  const titleIn = h("input", { class: "input cvs-title", value: title, maxlength: 100, "aria-label": "CV name" }); titleIn.oninput = () => { title = titleIn.value; save(); };
  main.replaceChildren(h("div", { class: "cvs" },
    h("div", { class: "cvs-top" }, h("a", { class: "btn ghost small cvs-back", href: "/cv", "data-link": "", "aria-label": "My CVs" }, icon("back"), h("span", { class: "lbl" }, "My CVs")), titleIn, status, h("button", { class: "btn small cvs-pdf", type: "button", "aria-label": "Download PDF", onclick: () => printCv(cv) }, icon("download"), h("span", { class: "lbl" }, "PDF"))),
    tabs, h("div", { class: "cvs-ed" }, h("div", null, panel), previewWrap)));
  drawTabs(); drawPanel(); drawPreview();
  addEventListener("resize", () => !previewWrap.hidden && drawPreview(), { passive: true });
}
