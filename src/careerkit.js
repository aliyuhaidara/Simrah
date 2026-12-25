import { getContact } from "./settings.js";
import { randomBytes } from "node:crypto";
import { config } from "./config.js";
import { db, json, now, parse } from "./db.js";
import { completeJsonFull } from "./engine/ai.js";
import { isPostgrad, learnerType, readProfile } from "./engine/profile.js";
import { blocksToText, detectKind, extractDocument } from "./extract/index.js";
import { persona } from "./future.js";

/*
 * v1.12 career kit, for every learner:
 *   - CV builder: a structured CV the learner fills in (or imports from an old CV), polished by Simrah, shown in three
 *     designs and saved as PDF from the browser's print dialog. Kept in users.career.
 *   - CV files: a PDF or Word CV is turned into text for the CV review and the import. No AI, so it costs nothing.
 *   - CGPA planner (universities, polytechnics, colleges): grades per semester, the CGPA so far and the average
 *     needed in the remaining units to reach a target class. No AI.
 *   - Skill Passport: a public page (off until the learner turns it on) with their certificates, lessons and skills,
 *     to put on a CV or LinkedIn.
 */
const t = (v, max) => (typeof v === "string" ? v.replace(/\r/g, "").replace(/[ \t]+/g, " ").trim().slice(0, max) : "");
const arr = (v, n, fn) => (Array.isArray(v) ? v : []).slice(0, n * 2).map(fn).filter(Boolean).slice(0, n);
const line = (max) => (x) => t(String(x ?? ""), max) || null;

export const readCareer = (user) => parse(db.get("SELECT career FROM users WHERE id=?", user.id)?.career, {}) || {};
const saveCareer = (user, next) => db.run("UPDATE users SET career=? WHERE id=?", json(next), user.id);

/* ---------- CV builder ---------- */

export const CV_TEMPLATES = ["classic", "modern", "executive"];
const COLOURS = ["#062a4a", "#0f766e", "#7c2d12", "#4c1d95", "#1f2937", "#9d174d"];

export function cleanCv(input = {}) {
  const c = input && typeof input === "object" ? input : {};
  const p = c.personal || {};
  return {
    template: CV_TEMPLATES.includes(c.template) ? c.template : "modern",
    colour: COLOURS.includes(c.colour) ? c.colour : COLOURS[0],
    personal: { name: t(p.name, 80), title: t(p.title, 100), email: t(p.email, 120), phone: t(p.phone, 40), location: t(p.location, 80), linkedin: t(p.linkedin, 160), website: t(p.website, 160) },
    summary: t(c.summary, 1200),
    experience: arr(c.experience, 12, (x) => (t(x?.role, 100) || t(x?.org, 100) ? { role: t(x.role, 100), org: t(x.org, 100), place: t(x.place, 60), start: t(x.start, 20), end: t(x.end, 20), bullets: arr(x.bullets, 8, line(300)) } : null)),
    education: arr(c.education, 8, (x) => (t(x?.qualification, 120) || t(x?.school, 120) ? { qualification: t(x.qualification, 120), school: t(x.school, 120), start: t(x.start, 20), end: t(x.end, 20), details: t(x.details, 300) } : null)),
    skills: arr(c.skills, 24, line(50)),
    certifications: arr(c.certifications, 12, (x) => (t(x?.name, 120) ? { name: t(x.name, 120), body: t(x.body, 100), year: t(x.year, 10) } : null)),
    achievements: arr(c.achievements, 8, line(240)),
    projects: arr(c.projects, 8, (x) => (t(x?.name, 100) ? { name: t(x.name, 100), detail: t(x.detail, 300), link: t(x.link, 160) } : null)),
    languages: arr(c.languages, 8, line(40)),
    interests: arr(c.interests, 8, line(40)),
    referees: t(c.referees, 400),
  };
}

/** What the CV builder opens with: the saved CV, or one started from the profile. */
export function getCv(user) {
  const saved = readCareer(user).cv;
  if (saved) return { cv: cleanCv(saved), saved: true, updatedAt: readCareer(user).cvAt || null };
  const p = readProfile(user);
  const type = learnerType(p);
  const studying = ["university", "tertiary", "both"].includes(type) || isPostgrad(p);
  return {
    saved: false,
    cv: cleanCv({
      personal: { name: user.name, email: user.email, title: p.jobTitle || (studying && p.programme ? `${p.programme} student` : "") },
      experience: p.jobTitle ? [{ role: p.jobTitle, org: p.employer || "", bullets: [] }] : [],
      education: studying && p.institution ? [{ qualification: [p.award, p.programme].filter(Boolean).join(", "), school: p.institution, details: p.gpa ? `Current CGPA: ${p.gpa}` : "" }] : type === "secondary" && p.institution ? [{ qualification: "Senior Secondary Certificate (in progress)", school: p.institution }] : p.qualification ? [{ qualification: [p.qualification, p.discipline].filter(Boolean).join(", "), school: "" }] : [],
      certifications: p.certification ? [{ name: p.certification, body: p.awardingBody || "", year: "In progress" }] : [],
      skills: p.strengths || [],
      referees: "Available on request",
    }),
  };
}
export function saveCv(user, input) {
  const cv = cleanCv(input);
  saveCareer(user, { ...readCareer(user), cv, cvAt: now() });
  return { cv, saved: true, updatedAt: now() };
}

const CV_SHAPE = `{"personal": {"name": "", "title": "a professional headline", "email": "", "phone": "", "location": "", "linkedin": "", "website": ""}, "summary": "3–4 lines", "experience": [{"role": "", "org": "", "place": "", "start": "e.g. Jan 2022", "end": "e.g. Present", "bullets": ["achievement lines that start with a strong verb and show a result"]}], "education": [{"qualification": "", "school": "", "start": "", "end": "", "details": ""}], "skills": [""], "certifications": [{"name": "", "body": "", "year": ""}], "achievements": [""], "projects": [{"name": "", "detail": "", "link": ""}], "languages": [""], "interests": [""], "referees": ""}`;

const CV_COACH = "You are Simrah, an expert Nigerian CV writer and recruiter. You write crisp, honest, achievement-focused CVs in British English that pass applicant-tracking software. Never invent employers, dates, degrees, numbers or achievements: improve the wording of what is there, and where a number would help, use a placeholder like [X%] for the learner to fill in.";

/** An old CV's text, turned into the builder's fields. */
export async function importCv(user, text, { assertBudget, spend } = {}) {
  const cvText = t(text, 20000);
  if (cvText.length < 60) throw Object.assign(new Error("Paste your old CV, or upload it as a PDF or Word file."), { status: 400 });
  assertBudget?.();
  spend?.(user);
  const { data } = await completeJsonFull({
    system: CV_COACH, purpose: "future", task: "cv-import", userId: user.id, maxTokens: 6000,
    messages: [{ role: "user", parts: [{ text: `Copy this CV into the structure below, keeping the person's own facts. Fix spelling and tidy the wording only lightly.\n<cv>\n${cvText}\n</cv>\n\nReturn ONLY a JSON object shaped like this (use empty strings or empty lists where the CV has nothing):\n${CV_SHAPE}` }] }],
  });
  return { cv: cleanCv({ ...data, template: "modern" }) };
}

/** Simrah polishes the whole CV for a target role: summary, achievement lines and skills. */
export async function polishCv(user, input, target = "", { assertBudget, spend } = {}) {
  const cv = cleanCv(input);
  if (!cv.experience.length && !cv.education.length && !cv.summary) throw Object.assign(new Error("Add some experience or education first, then Simrah can polish it."), { status: 400 });
  assertBudget?.();
  spend?.(user);
  const who = persona(user);
  const { data } = await completeJsonFull({
    system: CV_COACH, purpose: "future", task: "cv-polish", userId: user.id, maxTokens: 6000,
    messages: [{ role: "user", parts: [{ text: `Polish this CV for ${who.label}${t(target, 100) ? `, applying for ${t(target, 100)} roles` : ""}. Write a strong summary, rewrite each experience line to start with an action verb and show impact (keep every fact; use [placeholders] for missing numbers), add 2–4 lines to any job with none (based only on the job title, marked as suggestions with [edit]), and suggest up to 14 relevant skills including modern AI and digital skills that fit.\nThe CV as JSON:\n${JSON.stringify(cv)}\n\nReturn ONLY a JSON object with exactly these keys:\n{"cv": ${CV_SHAPE}, "changes": ["what you improved, in short lines"], "tips": ["2–4 next steps to make the CV stronger"]}` }] }],
  });
  const next = cleanCv({ ...cv, ...(data?.cv || {}), template: cv.template, colour: cv.colour, personal: { ...cv.personal, ...(data?.cv?.personal || {}), email: cv.personal.email, phone: cv.personal.phone } });
  return { cv: next, changes: arr(data?.changes, 8, line(240)), tips: arr(data?.tips, 4, line(240)) };
}

/* ---------- CV files ---------- */

/** A CV uploaded as PDF, Word or text, as plain text. */
export async function cvFileText(name, base64) {
  const buf = Buffer.from(String(base64 || ""), "base64");
  if (!buf.length) throw Object.assign(new Error("That file is empty."), { status: 400 });
  if (buf.length > 5 * 1048576) throw Object.assign(new Error("That file is over 5 MB. A CV is usually much smaller: save it again as a PDF."), { status: 413 });
  const kind = detectKind(String(name || "cv"), buf.subarray(0, 16));
  if (!kind || !["pdf", "docx", "text"].includes(kind.kind)) throw Object.assign(new Error(kind?.kind === "legacy" ? "That's an old Word file (.doc). Open it in Word and save it as .docx or PDF, then upload it." : "Upload your CV as a PDF, a Word file (.docx) or a text file."), { status: 415 });
  const r = await extractDocument(kind.kind, buf, { maxPages: 10 });
  const text = blocksToText(r.blocks || []).replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 40) throw Object.assign(new Error("No text could be read from that file. If it's a scanned picture, paste the text instead."), { status: 422 });
  return { text: text.slice(0, 20000), chars: text.length, kind: kind.kind };
}

/* ---------- CGPA planner ---------- */

const SCALES = { "5": { A: 5, B: 4, C: 3, D: 2, E: 1, F: 0 }, "4": { A: 4, AB: 3.5, B: 3.25, BC: 3, C: 2.75, CD: 2.5, D: 2.25, E: 2, F: 0 } };
const CLASSES = {
  "5": [[4.5, "First Class"], [3.5, "Second Class Upper"], [2.4, "Second Class Lower"], [1.5, "Third Class"], [1.0, "Pass"]],
  "4": [[3.5, "Distinction"], [3.0, "Upper Credit"], [2.5, "Lower Credit"], [2.0, "Pass"]],
};
export function cleanCgpa(input = {}) {
  const scale = input.scale === "4" ? "4" : "5";
  const grades = SCALES[scale];
  return {
    scale,
    target: Math.max(0, Math.min(Number(scale), Number(input.target) || 0)) || null,
    totalUnits: Math.max(0, Math.min(400, Math.round(Number(input.totalUnits) || 0))) || null,
    semesters: arr(input.semesters, 14, (s) => ({
      name: t(s?.name, 40) || "Semester",
      courses: arr(s?.courses, 20, (c) => (t(c?.code, 20) || Number(c?.units) ? { code: t(c.code, 20), units: Math.max(0, Math.min(12, Math.round(Number(c.units) || 0))), grade: Object.hasOwn(grades, String(c.grade || "").toUpperCase()) ? String(c.grade).toUpperCase() : "" } : null)),
    })),
  };
}
/** GPA per semester, the CGPA, the class it falls in, and what's needed for the target. */
export function cgpaSummary(c) {
  const grades = SCALES[c.scale];
  let units = 0, points = 0;
  const semesters = c.semesters.map((s) => {
    let u = 0, pts = 0;
    for (const x of s.courses) if (x.grade && x.units) { u += x.units; pts += x.units * grades[x.grade]; }
    units += u; points += pts;
    return { name: s.name, units: u, gpa: u ? Math.round((pts / u) * 100) / 100 : null };
  });
  const cgpa = units ? Math.round((points / units) * 100) / 100 : null;
  const cls = cgpa === null ? null : (CLASSES[c.scale].find(([min]) => cgpa >= min) || [0, "Below a pass"])[1];
  let needed = null;
  if (c.target && c.totalUnits && c.totalUnits > units) {
    const left = c.totalUnits - units;
    needed = Math.round(((c.target * c.totalUnits - points) / left) * 100) / 100;
  }
  return { semesters, units, cgpa, class: cls, needed, reachable: needed === null ? null : needed <= Number(c.scale), classes: CLASSES[c.scale].map(([min, name]) => ({ min, name })), grades: Object.keys(grades) };
}
export function getCgpa(user) {
  const c = cleanCgpa(readCareer(user).cgpa || {});
  return { cgpa: c, summary: cgpaSummary(c) };
}
export function saveCgpa(user, input) {
  const c = cleanCgpa(input);
  saveCareer(user, { ...readCareer(user), cgpa: c });
  return { cgpa: c, summary: cgpaSummary(c) };
}

/* ---------- Skill Passport ---------- */

export function passportState(user, origin = config.origin || "") {
  const p = readCareer(user).passport || {};
  return { on: !!p.on, url: p.on && p.token ? `${origin}/passport/${p.token}` : null };
}
export function setPassport(user, on, origin) {
  const c = readCareer(user);
  const token = c.passport?.token || randomBytes(9).toString("base64url");
  saveCareer(user, { ...c, passport: { on: !!on, token } });
  return passportState(user, origin);
}

const TYPE_LABEL = { secondary: "Secondary school student", university: "University student", tertiary: "Polytechnic / college student", professional: "Working professional", both: "Working professional and student" };
/** The public passport, or null when the link is wrong or switched off. */
export function passportData(token) {
  if (!/^[A-Za-z0-9_-]{8,20}$/.test(String(token || ""))) return null;
  const u = db.get("SELECT id, name, profile, career, created_at FROM users WHERE career LIKE ? AND COALESCE(suspended,0)=0", `%"token":"${token}"%`);
  const c = u && (parse(u.career, {}) || {});
  if (!c?.passport?.on || c.passport.token !== token) return null;
  const p = parse(u.profile, {}) || {};
  const cv = c.cv ? cleanCv(c.cv) : null;
  const since = new Date(Date.now() - 90 * 86400000).toISOString();
  const one = (sql, ...a) => db.get(sql, ...a)?.n || 0;
  const certs = db.all("SELECT id, title, kind, score, issued_at FROM certificates WHERE user_id=? AND revoked=0 ORDER BY issued_at DESC LIMIT 12", u.id);
  const courses = db.all(`SELECT p.title, COUNT(tp.topic_id) AS learned, (SELECT COUNT(*) FROM topics t WHERE t.pack_id=p.id AND t.skipped=0) AS total
    FROM packs p JOIN topic_progress tp ON tp.pack_id=p.id AND tp.user_id=? AND tp.learned_at IS NOT NULL WHERE p.user_id=? GROUP BY p.id ORDER BY learned DESC LIMIT 8`, u.id, u.id);
  const futureDone = db.all("SELECT item FROM future_progress WHERE user_id=? AND item LIKE 'lesson:%'", u.id).length;
  const planDays = db.all("SELECT item FROM future_progress WHERE user_id=? AND item LIKE 'plan:%'", u.id).length;
  const type = learnerType(p);
  return {
    name: u.name,
    headline: cv?.personal.title || p.jobTitle || (p.programme ? `${p.programme}${p.institution ? ` · ${p.institution}` : ""}` : "") || TYPE_LABEL[type] || "Learner",
    type: TYPE_LABEL[type] || "Learner",
    where: type === "secondary" ? p.institution || "" : ["university", "tertiary", "both"].includes(type) ? p.institution || "" : p.employer || "",
    working: p.certification ? `Preparing for ${p.certification}${p.stage ? ` (${p.stage})` : ""}` : "",
    summary: cv?.summary || "",
    skills: cv?.skills?.length ? cv.skills : p.strengths || [],
    certificates: certs.map((x) => ({ id: x.id, title: x.title, kind: x.kind, score: x.score, issued: x.issued_at.slice(0, 10) })),
    courses: courses.filter((x) => x.total).map((x) => ({ title: x.title, pct: Math.min(100, Math.round((x.learned / x.total) * 100)) })),
    lessons: one("SELECT COUNT(*) AS n FROM topic_progress WHERE user_id=? AND learned_at IS NOT NULL", u.id),
    lessons90: one("SELECT COUNT(*) AS n FROM topic_progress WHERE user_id=? AND learned_at>=?", u.id, since),
    practice: one("SELECT COUNT(*) AS n FROM attempts WHERE user_id=?", u.id),
    futureDone, planDays,
    since: u.created_at.slice(0, 10),
  };
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
/** The passport page itself: plain HTML with its own styles, so it opens fast from a link on any phone. */
export function passportHtml(d, origin = "") {
  const app = config.appName;
  const stat = (n, label) => `<div class="st"><b>${esc(n)}</b><span>${esc(label)}</span></div>`;
  const initials = d.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const desc = `${d.name}: ${d.headline}. Verified learning record on ${app}.`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(d.name)} · Skill Passport · ${esc(app)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(d.name)} · Skill Passport"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="profile">
${origin ? `<meta property="og:image" content="${esc(origin)}/brand/og-passport-1200x630.jpg?v=2750"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">` : ""}
<meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/brand/favicon.png?v=3">
<style>
:root{--ink:#10202d;--muted:#5d6b78;--line:#e2e8ee;--navy:#062a4a;--teal:#0f9f9a;--gold:#f59e0b}
*{box-sizing:border-box}body{margin:0;background:#eef3f7;font-family:Inter,"Segoe UI",Roboto,Arial,sans-serif;color:var(--ink)}
.wrap{max-width:760px;margin:0 auto;padding:20px 16px 40px}
.hero{background:linear-gradient(135deg,#062a4a,#0b4f7a 60%,#0f9f9a);color:#fff;border-radius:24px;padding:26px 22px;position:relative;overflow:hidden}
.hero:after{content:"";position:absolute;right:-60px;top:-60px;width:220px;height:220px;border-radius:50%;background:rgba(255,255,255,.08)}
.tag{display:inline-flex;gap:6px;align-items:center;font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#ffd38a}
.who{display:flex;gap:16px;align-items:center;margin-top:16px}.av{flex:none;width:68px;height:68px;border-radius:50%;display:grid;place-items:center;background:#fff;color:var(--navy);font-weight:900;font-size:24px}
h1{margin:0;font-size:26px;line-height:1.15}.hl{margin:4px 0 0;color:#d4e6f3;font-size:15px}.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}
.chip{background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.2);padding:6px 11px;border-radius:99px;font-size:13px}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:14px 0}.st{background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px 8px;text-align:center}
.st b{display:block;font-size:22px;color:var(--navy)}.st span{font-size:11.5px;color:var(--muted)}
.card{background:#fff;border:1px solid var(--line);border-radius:18px;padding:18px;margin:12px 0}.card h2{margin:0 0 10px;font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:var(--teal)}
.sk{display:flex;flex-wrap:wrap;gap:6px}.sk span{background:#eef6f9;color:#0b4f7a;border-radius:99px;padding:6px 11px;font-size:13px;font-weight:600}
.row{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid var(--line);font-size:14.5px}.row:last-child{border:0}.row a{color:var(--navy);font-weight:700}
.bar{height:7px;background:#e7edf2;border-radius:6px;margin-top:6px;overflow:hidden}.bar i{display:block;height:100%;background:var(--teal)}
.foot{text-align:center;margin-top:24px;color:var(--muted);font-size:12.5px}.foot .by{display:flex;align-items:center;justify-content:center;gap:14px;margin:18px auto 0;color:inherit;text-decoration:none;text-align:left}.foot .by span{max-width:200px}.foot .by span img{display:block;margin:4px 0 5px -10px}
.cta{display:inline-block;margin-top:10px;background:var(--navy);color:#fff;text-decoration:none;font-weight:800;padding:12px 20px;border-radius:12px}
@media(max-width:520px){.stats{grid-template-columns:repeat(2,1fr)}h1{font-size:22px}}
</style></head><body><div class="wrap">
<section class="hero"><span class="tag">&#10003; Skill Passport · ${esc(app)}</span>
<div class="who"><div class="av">${esc(initials)}</div><div><h1>${esc(d.name)}</h1><p class="hl">${esc(d.headline)}</p></div></div>
<div class="chips"><span class="chip">${esc(d.type)}</span>${d.where ? `<span class="chip">${esc(d.where)}</span>` : ""}${d.working ? `<span class="chip">${esc(d.working)}</span>` : ""}<span class="chip">Learning since ${esc(d.since)}</span></div></section>
<div class="stats">${stat(d.lessons, "lessons learned")}${stat(d.practice, "practice questions")}${stat(d.certificates.length, "certificates")}${stat(d.futureDone, "future-skills lessons")}</div>
${d.summary ? `<div class="card"><h2>About</h2><p style="margin:0;line-height:1.6">${esc(d.summary)}</p></div>` : ""}
${d.skills.length ? `<div class="card"><h2>Skills</h2><div class="sk">${d.skills.map((s) => `<span>${esc(s)}</span>`).join("")}</div></div>` : ""}
${d.certificates.length ? `<div class="card"><h2>Certificates</h2>${d.certificates.map((c) => `<div class="row"><a href="/cert/${esc(c.id)}">${esc(c.title)}</a><span>${esc(c.issued)}${c.score ? ` · ${c.score}%` : ""}</span></div>`).join("")}</div>` : ""}
${d.courses.length ? `<div class="card"><h2>Courses</h2>${d.courses.map((c) => `<div style="padding:8px 0"><div class="row" style="border:0;padding:0"><span>${esc(c.title)}</span><b>${c.pct}%</b></div><div class="bar"><i style="width:${c.pct}%"></i></div></div>`).join("")}</div>` : ""}
${d.planDays ? `<div class="card"><h2>Future-ready</h2><p style="margin:0">${d.planDays} days of a 30-day AI-ready plan completed, and ${d.futureDone} future-skills lessons.</p></div>` : ""}
<div class="foot">Records come from ${esc(app)}, where ${esc(d.name.split(" ")[0])} studies. Certificates open their own verification page.<br>
<a class="cta" href="/">Simrah</a>
<a class="by" href="https://www.haidar.com.ng"><picture><source media="(prefers-reduced-motion: reduce)" srcset="/brand/live/haidar-plain-still.svg?v=320"><img src="/brand/live/haidar-plain.svg?v=320" alt="Powered by Haidar IT Solutions" width="190" height="174"></picture><span>${esc(getContact().slogan)}</span></a></div>
</div></body></html>`;
}
