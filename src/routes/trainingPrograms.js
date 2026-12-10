import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { db, json, now, parse } from "../db.js";
import { HttpError, clientIp, readJson, requestOrigin } from "../http.js";
import { copyOf, publicEntry, refreshEntry, sectionOf } from "../catalogue.js";
import { CERT_COLOURS, issue } from "../books.js";
import { creditWalletTx, SEAT_INCLUDED_AI_CREDIT_NGN, SEAT_PRICE_NGN, walletPayload } from "../usageWallet.js";
import { startOrganizationSignupCheckout, startProgramSeatCheckout, startUsageTopup, verifyOrganizationSeats, verifyOrganizationSignup } from "../paystack.js";
import { billingOn, FEATURES } from "../control.js";
import { canSellIn, shellOf } from "../nativeApps.js";
import * as auth from "../auth.js";
import { readAccess, saveAccess } from "../access.js";
import { organizationForUser } from "../organizationAccess.js";

export const TRAINING_MODULES = [
  { id: "career", name: "My Path", href: "/career" },
  { id: "school", name: "Secondary school", href: "/school" },
  { id: "ijmb", name: "IJMB A-Level", href: "/ijmb" },
  { id: "university", name: "University & college", href: "/find-courses" },
  { id: "deen", name: "My Deen", href: "/deen" },
  { id: "encyclopedia", name: "Simrah Encyclopedia", href: "/library/encyclopedia" },
  { id: "reads", name: "Simrah Reads", href: "/library/books" },
  { id: "promotion", name: "Promotion exam prep", href: "/promotion" },
  { id: "coding", name: "Coding Studio", href: "/code-studio" },
  { id: "images", name: "Image Studio", href: "/image-studio" },
];
const SECTIONS = ["school", "ijmb", "higher", "professional", "islamic"];
const sectionLabel = { school: "Secondary school", ijmb: "IJMB A-Level", higher: "University & college", professional: "Professional", islamic: "Islamic books" };
const FEATURE_HREF = { quickSolve: "/solve", pastQuestions: "/library", tutor: "/library", photos: "/new", recordings: "/new", share: "/solve", uniCourses: "/find-courses", school: "/school", career: "/career", watch: "/library", summary: "/library", invites: "/", challenges: "/library", myDeen: "/deen", islamicBooks: "/deen/books", certificates: "/library", promotion: "/promotion", marking: "/library", futureReady: "/growth", circles: "/circles", viva: "/library", helpers: "/helpers", links: "/new", askNotes: "/library", law: "/law", knowMe: "/know-me", support: "/support", myLanguage: "/library", talk: "/library", checkIn: "/", focus: "/focus", translate: "/translate", games: "/games", aiGames: "/games", identify: "/identify", chef: "/chef", examKit: "/exam-kit", encyclopedia: "/library/encyclopedia", reads: "/library/books", videos: "/library", coding: "/code-studio", images: "/image-studio", recovery: "/recovery" };
const clip = (v, n) => String(v || "").replace(/\s+/g, " ").trim().slice(0, n);
const list = (v, max = 100) => Array.isArray(v) ? [...new Set(v.map((x) => String(x).trim()).filter(Boolean))].slice(0, max) : [];

const trainingSectionOf = (row) => String(row.school_key || "").split("|")[1] === "ijmb" ? "ijmb" : sectionOf(row);
const organizationLogoUrl = (row) => { const type = /^data:image\/(png|jpeg|webp);/.exec(row.logo || "")?.[1]; const ext = type === "jpeg" ? "jpg" : type; return type ? `/org-assets/${encodeURIComponent(row.code)}/logo.${ext}?v=${encodeURIComponent(row.updated_at || "1")}` : ""; };
function courseOption(row) {
  const section = trainingSectionOf(row);
  return { id: row.id, title: row.title, blurb: row.blurb || "", section, sectionName: sectionLabel[section] || "Library",
    category: row.category || "", institution: row.institution || "", level: row.level || "", lessons: Number(row.lessons) || 0 };
}
function adminProgram(row) {
  return { id: row.id, code: row.code, name: row.name, organizationType: row.organization_type, organization: row.organization,
    logo: row.logo || "", logoUrl: organizationLogoUrl(row), modules: parse(row.modules, []), featureIds: parse(row.feature_ids, []), sections: parse(row.sections, []), courseIds: parse(row.course_ids, []),
    certificateTitle: row.certificate_title, certificateIssuer: row.certificate_issuer, certificateBody: row.certificate_body,
    certificateColour: row.certificate_colour || "teal", certificateKicker: row.certificate_kicker || "Certificate of completion", certificatePresented: row.certificate_presented || "This certifies that", certificateSignName: row.certificate_sign_name || row.certificate_issuer || "", certificateSignRole: row.certificate_sign_role || row.organization || "", certificateNote: row.certificate_note || "", previewTitle: row.preview_title || "", previewDescription: row.preview_description || "",
    status: row.status, seatCredits: Number(row.seat_credits) || 0, seatPriceNgn: SEAT_PRICE_NGN, manageToken: row.manage_token || "",
    previousCodes: db.all("SELECT code FROM training_program_code_aliases WHERE program_id=? ORDER BY created_at", row.id).map((x) => x.code),
    enrolled: db.get("SELECT COUNT(*) AS n FROM training_program_enrollments WHERE program_id=?", row.id).n,
    pendingRequests: db.get("SELECT COUNT(*) AS n FROM training_program_requests WHERE program_id=? AND status='pending'", row.id)?.n || 0,
    createdAt: row.created_at, updatedAt: row.updated_at };
}

function programForCode(value, { publishedOnly = true } = {}) {
  const code = String(value || "").trim().toUpperCase();
  const status = publishedOnly ? "p.status='published'" : "p.status<>'deleted'";
  return db.get(`SELECT p.* FROM training_programs p WHERE p.code=? AND ${status}
    UNION ALL
    SELECT p.* FROM training_program_code_aliases a JOIN training_programs p ON p.id=a.program_id
      WHERE a.code=? AND ${status} LIMIT 1`, code, code);
}

function validateLogo(value) {
  if (!value) return "";
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(value));
  if (!match || Buffer.byteLength(match[2], "base64") > 350_000) throw new HttpError(400, "Upload a PNG, JPEG or WebP logo under 350 KB after resizing.");
  return String(value);
}

function createProgram(admin, input) {
  const name = clip(input.name, 140), organization = clip(input.organization, 160);
  const code = String(input.code || "").trim().toUpperCase();
  const organizationType = ["university", "organization"].includes(input.organizationType) ? input.organizationType : "organization";
  const modules = list(input.modules, 20).filter((id) => TRAINING_MODULES.some((m) => m.id === id));
  const featureIds = list(input.featureIds, 100).filter((id) => FEATURES[id]);
  const sections = list(input.sections, 5).filter((id) => SECTIONS.includes(id));
  const courseIds = list(input.courseIds, 100);
  const certificateTitle = clip(input.certificateTitle, 120);
  const certificateIssuer = clip(input.certificateIssuer, 160) || organization;
  const certificateBody = clip(input.certificateBody, 300);
  const certificateColour = CERT_COLOURS.includes(input.certificateColour) ? input.certificateColour : "teal";
  const previewTitle = clip(input.previewTitle, 120);
  const previewDescription = clip(input.previewDescription, 250);
  const certKicker = clip(input.certificateKicker, 80) || "Certificate of completion";
  const certPresented = clip(input.certificatePresented, 80) || "This certifies that";
  const certSignName = clip(input.certificateSignName, 80) || certificateIssuer;
  const certSignRole = clip(input.certificateSignRole, 100) || organization;
  const certNote = clip(input.certificateNote, 200);
  const logo = validateLogo(input.logo);
  if (!/^[A-Z0-9][A-Z0-9-]{2,19}$/.test(code)) throw new HttpError(400, "Choose an organization ID with 3–20 letters, numbers or hyphens, starting with a letter or number.");
  if (db.get("SELECT 1 FROM training_programs WHERE code=?", code) || db.get("SELECT 1 FROM training_program_code_aliases WHERE code=?", code))
    throw new HttpError(409, "That organization ID is already in use. Choose another ID.");
  if (!name || !organization) throw new HttpError(400, "Enter the programme name and university or organization.");
  if (!courseIds.length) throw new HttpError(400, "Choose at least one Library course or subject; these are the completion requirements for the certificate.");
  if (!certificateTitle || !certificateBody) throw new HttpError(400, "Set the certificate title and completion wording.");
  if (!modules.length) throw new HttpError(400, "Choose at least one Simrah module for this programme.");
  const entries = courseIds.map((id) => db.get("SELECT * FROM catalogue WHERE id=? AND status='listed'", id)).filter(Boolean);
  if (entries.length !== courseIds.length) throw new HttpError(400, "One or more selected Library courses are no longer listed. Reload the form and choose available subjects.");
  if (entries.some((e) => !sections.includes(trainingSectionOf(e)))) throw new HttpError(400, "Every required course must belong to one of the selected Library sections.");
  const id = `tp_${randomUUID()}`, at = now();
  db.run(`INSERT INTO training_programs (id, code, name, organization_type, organization, logo, modules, sections, course_ids, feature_ids,
    certificate_title, certificate_issuer, certificate_body, certificate_colour, preview_title, preview_description,
    certificate_kicker,certificate_presented,certificate_sign_name,certificate_sign_role,certificate_note,status, created_by, created_at, updated_at, manage_token, seat_credits)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'published',?,?,?,?,0)`, id, code, name, organizationType, organization, logo,
    json(modules), json(sections), json(courseIds), json(featureIds), certificateTitle, certificateIssuer, certificateBody, certificateColour,
    previewTitle, previewDescription, certKicker, certPresented, certSignName, certSignRole, certNote, admin.id, at, at, randomBytes(32).toString("base64url"));
  return adminProgram(db.get("SELECT * FROM training_programs WHERE id=?", id));
}

function completedCourse(user, catalogueId) {
  const packId = copyOf(user.id, catalogueId);
  const sourcePack = db.get("SELECT pack_id FROM catalogue WHERE id=?", catalogueId)?.pack_id;
  const sourceTotal = sourcePack ? db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", sourcePack)?.n || 0 : 0;
  if (!packId) return { packId: null, total: sourceTotal, done: 0, complete: false };
  const r = db.get(`SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN p.learned_at IS NOT NULL THEN 1 ELSE 0 END),0) AS done
    FROM topics t LEFT JOIN topic_progress p ON p.topic_id=t.id AND p.user_id=?
    WHERE t.pack_id=? AND t.skipped=0`, user.id, packId);
  return { packId, total: r.total || sourceTotal, done: r.done, complete: r.total > 0 && r.done === r.total };
}

function learnerProgram(user, row) {
  const enrollment = db.get("SELECT username FROM training_program_enrollments WHERE program_id=? AND user_id=?", row.id, user.id);
  const enrolled = !!enrollment;
  const modules = parse(row.modules, []).map((id) => TRAINING_MODULES.find((m) => m.id === id)).filter(Boolean);
  const featureIds = parse(row.feature_ids, []);
  const courseIds = parse(row.course_ids, []);
  const courses = courseIds.map((id) => {
    const c = db.get("SELECT * FROM catalogue WHERE id=?", id);
    if (!c) return null;
    const p = enrolled ? completedCourse(user, id) : { packId: null, total: 0, done: 0, complete: false };
    return { ...courseOption(c), added: !!p.packId, packId: p.packId, progress: { total: p.total, done: p.done, complete: p.complete } };
  }).filter(Boolean);
  let certificate = db.get("SELECT id, issued_at FROM certificates WHERE user_id=? AND kind='training' AND ref=? AND revoked=0", user.id, row.id);
  if (enrolled && !certificate && courses.length === courseIds.length && courses.every((c) => c.progress.complete)) {
    issue(user, "training", row.id, row.certificate_title, {
      programName: row.name, organization: row.organization, issuer: row.certificate_issuer,
      certificateBody: row.certificate_body, certificateColour: row.certificate_colour || "teal", certificateKicker: row.certificate_kicker || "Certificate of completion", certificatePresented: row.certificate_presented || "This certifies that", certificateSignName: row.certificate_sign_name || row.certificate_issuer, certificateSignRole: row.certificate_sign_role || row.organization, certificateNote: row.certificate_note || "", logo: row.logo || "", courseCount: courses.length,
      moduleNames: modules.map((m) => m.name),
    }, null);
    certificate = db.get("SELECT id, issued_at FROM certificates WHERE user_id=? AND kind='training' AND ref=? AND revoked=0", user.id, row.id);
  }
  return { id: row.id, code: row.code, name: row.name, learnerName: user.name || "Learner", organizationType: row.organization_type, organization: row.organization,
    logo: row.logo || "", logoUrl: organizationLogoUrl(row), modules, featureIds, tools: featureIds.filter((id) => FEATURES[id] && FEATURE_HREF[id]).map((id) => ({ id, name: FEATURES[id].label, href: FEATURE_HREF[id], aiRequired: !!FEATURES[id].aiRequired })), courses, certificate: certificate ? { id: certificate.id, issuedAt: certificate.issued_at } : null,
    certificateTitle: row.certificate_title, certificateIssuer: row.certificate_issuer, certificateBody: row.certificate_body,
    certificateColour: row.certificate_colour || "teal", certificateKicker: row.certificate_kicker || "Certificate of completion", certificatePresented: row.certificate_presented || "This certifies that", certificateSignName: row.certificate_sign_name || row.certificate_issuer || "", certificateSignRole: row.certificate_sign_role || row.organization || "", certificateNote: row.certificate_note || "", previewTitle: row.preview_title || "", previewDescription: row.preview_description || "",
    enrolled, organizationUsername: enrolled ? enrollment.username || user.email : null,
    status: row.status, seatCredits: Number(row.seat_credits) || 0, seatPriceNgn: SEAT_PRICE_NGN,
    billingEnabled: billingOn(), wallet: enrolled ? walletPayload(user.id) : null };
}


// v2.17 Services: every Simrah feature a learner could use, and where it stands for them.
const MODULE_FEATURE = { school: ["school"], career: ["career", "futureReady"], deen: ["myDeen"], university: ["uniCourses"], promotion: ["promotion"], encyclopedia: ["encyclopedia"], reads: ["reads"], coding: ["coding"], images: ["images"], ijmb: ["school"] };
const SERVICE_IDS = Object.keys(FEATURE_HREF).filter((id) => FEATURES[id] && FEATURE_HREF[id] !== "/" && !["support", "share", "links", "videos", "certificates", "challenges", "invites", "nudges", "checkIn"].includes(id));
function serviceList(user, row) {
  const includedModules = new Set(parse(row.modules, []).flatMap((m) => MODULE_FEATURE[m] || []));
  const included = new Set([...parse(row.feature_ids, []), ...includedModules]);
  const granted = new Set(Object.entries(readAccess(user).features).filter(([, v]) => v === true).map(([k]) => k));
  const org = organizationForUser(user);
  const aiOpen = !!(org?.hasAllowance || org?.hasExtraCredit);
  const reqs = db.all("SELECT feature,status FROM training_program_requests WHERE program_id=? AND user_id=? ORDER BY created_at", row.id, user.id);
  const last = new Map(reqs.map((r) => [r.feature, r.status]));
  return SERVICE_IDS.map((id) => {
    const f = FEATURES[id], has = included.has(id) || granted.has(id), ai = !!f.aiRequired;
    const status = has ? (ai && !aiOpen ? "credit" : "open") : last.get(id) === "pending" ? "pending" : last.get(id) === "declined" ? "declined" : "request";
    return { id, name: f.label, note: String(f.note || "").slice(0, 160), href: FEATURE_HREF[id], aiRequired: ai, included: has, status };
  }).sort((a, b) => ({ open: 0, credit: 1, pending: 2, request: 3, declined: 4 })[a.status] - ({ open: 0, credit: 1, pending: 2, request: 3, declined: 4 })[b.status] || a.name.localeCompare(b.name));
}

function organizationProgram(code, token, user) {
  const row = programForCode(code, { publishedOnly: false });
  if (!row) throw new HttpError(404, "This organization page is unavailable.");
  const expected = createHash("sha256").update(row.manage_token).digest();
  const supplied = createHash("sha256").update(String(token || "")).digest();
  if ((row.manage_token && timingSafeEqual(expected, supplied)) || user?.role === "admin" ||
      (user && db.get("SELECT 1 FROM training_program_admins WHERE program_id=? AND user_id=?", row.id, user.id))) return row;
  throw new HttpError(404, "This organization page is unavailable.");
}

function organizationOverview(row) {
  const expired = db.get("SELECT COUNT(*) AS n FROM training_program_signup_codes WHERE program_id=? AND status='active' AND expires_at<=? AND is_free=0", row.id, now()).n;
  db.run("UPDATE training_program_signup_codes SET status='expired' WHERE program_id=? AND status='active' AND expires_at<=?", row.id, now());
  if (expired) db.run("UPDATE training_programs SET seat_credits=seat_credits+?,updated_at=? WHERE id=?", expired, now(), row.id);
  row = db.get("SELECT * FROM training_programs WHERE id=?", row.id) || row;
  const enrolled = db.all(`SELECT u.id,u.name,u.email,e.username,e.joined_at FROM training_program_enrollments e
    JOIN users u ON u.id=e.user_id WHERE e.program_id=? ORDER BY e.joined_at`, row.id);
  const courseIds = parse(row.course_ids, []);
  const learners = enrolled.map((u) => {
    const courses = courseIds.map((id) => completedCourse(u, id));
    const funded = !!db.get("SELECT 1 FROM usage_wallet_entries WHERE user_id=? AND program_id=? AND kind='organization-seat'", u.id, row.id);
    return { id: u.id, name: u.name, email: u.email, username: u.username || u.email, joinedAt: u.joined_at, seatFunded: funded,
      wallet: walletPayload(u.id), completedCourses: courses.filter((c) => c.complete).length,
      courseCount: courses.length, completedLessons: courses.reduce((n, c) => n + c.done, 0), totalLessons: courses.reduce((n, c) => n + c.total, 0) };
  });
  const program = { id: row.id, code: row.code, name: row.name, organizationType: row.organization_type, organization: row.organization, updatedAt: row.updated_at,
    logo: row.logo || "", logoUrl: organizationLogoUrl(row), modules: parse(row.modules, []).map((id) => TRAINING_MODULES.find((m) => m.id === id)).filter(Boolean),
    courses: parse(row.course_ids, []).map((id) => db.get("SELECT id,title FROM catalogue WHERE id=?", id)).filter(Boolean),
    certificateTitle: row.certificate_title, certificateIssuer: row.certificate_issuer, status: row.status,
    enrolled: learners.length, seatCredits: Number(row.seat_credits) || 0, seatPriceNgn: SEAT_PRICE_NGN,
    activeSignupCodes: db.get("SELECT COUNT(*) AS n FROM training_program_signup_codes WHERE program_id=? AND status='active' AND expires_at>?", row.id, now()).n };
  const requests = db.all(`SELECT r.id,r.feature,r.note,r.status,r.created_at,r.resolved_at,u.id AS user_id,u.name,u.email FROM training_program_requests r
    JOIN users u ON u.id=r.user_id WHERE r.program_id=? ORDER BY (r.status='pending') DESC, r.created_at DESC LIMIT 60`, row.id)
    .map((r) => ({ id: r.id, feature: r.feature, featureName: FEATURES[r.feature]?.label || r.feature, aiRequired: !!FEATURES[r.feature]?.aiRequired, note: r.note, status: r.status, createdAt: r.created_at, resolvedAt: r.resolved_at, userId: r.user_id, name: r.name, email: r.email }));
  const services = [...new Set([...parse(row.feature_ids, []), ...parse(row.modules, []).flatMap((m) => MODULE_FEATURE[m] || [])])].filter((id) => FEATURES[id] && FEATURE_HREF[id])
    .map((id) => ({ id, name: FEATURES[id].label, note: String(FEATURES[id].note || "").slice(0, 160), aiRequired: !!FEATURES[id].aiRequired }));
  return { program, learners, requests, services, billingEnabled: billingOn() };
}

export function registerTrainingPrograms(router, { requireUser, requireAdmin, adminLog }) {
  router.post("/api/organizations/signup/checkout", async (ctx) => {
    const b = await readJson(ctx.req, 8_000);
    const row = programForCode(b.organization);
    if (!row) throw new HttpError(404, "Choose an organization from the list or enter its current organization ID.");
    if (!canSellIn(shellOf(ctx.req))) throw new HttpError(403, "Open Simrah in your browser to pay for a programme seat.");
    return startOrganizationSignupCheckout(row, b, requestOrigin(ctx.req));
  });
  router.post("/api/organizations/signup/verify", async (ctx) => {
    const b = await readJson(ctx.req, 5_000);
    return verifyOrganizationSignup(String(b.reference || ""));
  });
  router.post("/api/organizations/signup/complete", async (ctx) => {
    const b = await readJson(ctx.req, 8_000);
    return auth.completeOrganizationSignup(ctx.req, ctx.res, b, clientIp(ctx.req));
  });
  router.get("/api/admin/training-programs", (ctx) => {
    requireAdmin(ctx);
    const entries = db.all("SELECT * FROM catalogue WHERE status='listed' ORDER BY title COLLATE NOCASE");
    return { modules: TRAINING_MODULES, organizationFeatures: Object.entries(FEATURES).map(([id, f]) => ({ id, label: f.label, note: f.note, aiRequired: !!f.aiRequired })), sections: SECTIONS.map((id) => ({ id, name: sectionLabel[id] })),
      courses: entries.map(courseOption), programs: db.all("SELECT * FROM training_programs ORDER BY updated_at DESC").map(adminProgram) };
  });
  router.get("/api/admin/training-programs/:id/admins", (ctx) => {
    requireAdmin(ctx);
    const row = db.get("SELECT id FROM training_programs WHERE id=? AND status<>'deleted'", ctx.params.id);
    if (!row) throw new HttpError(404, "That active organization programme was not found.");
    const admins = db.all(`SELECT a.username,a.created_at,u.id,u.name,u.email FROM training_program_admins a
      JOIN users u ON u.id=a.user_id WHERE a.program_id=? ORDER BY a.created_at`, row.id)
      .map((a) => ({ id: a.id, name: a.name, email: a.email, username: a.username, createdAt: a.created_at }));
    return { admins };
  });
  router.get("/api/admin/training-programs/:id/diagnostics", (ctx) => {
    requireAdmin(ctx);
    const row = db.get("SELECT * FROM training_programs WHERE id=?", ctx.params.id);
    if (!row) throw new HttpError(404, "That organization programme was not found.");
    const courseIds = parse(row.course_ids, []);
    const courses = courseIds.map((id) => {
      const entry = db.get("SELECT id,title,status,pack_id FROM catalogue WHERE id=?", id);
      if (!entry) return { id, status: "missing" };
      const pack = db.get("SELECT status FROM packs WHERE id=?", entry.pack_id);
      return { id, title: entry.title, catalogueStatus: entry.status, buildStatus: pack?.status || "missing",
        lessons: db.get("SELECT COUNT(*) AS n FROM topics WHERE pack_id=? AND skipped=0", entry.pack_id)?.n || 0,
        pastQuestionSets: db.get("SELECT COUNT(*) AS n FROM past_sets WHERE pack_id=? AND status='ready'", entry.pack_id)?.n || 0 };
    });
    const featureIds = parse(row.feature_ids, []);
    return { organization: row.organization, program: row.name, code: row.code, status: row.status,
      urls: { learner: `/p/${row.code}`, organization: `/o/${row.code}` },
      learnerCount: db.get("SELECT COUNT(*) AS n FROM training_program_enrollments WHERE program_id=?", row.id).n,
      adminCount: db.get("SELECT COUNT(*) AS n FROM training_program_admins WHERE program_id=?", row.id).n,
      activeCodes: db.get("SELECT COUNT(*) AS n FROM training_program_signup_codes WHERE program_id=? AND status='active' AND expires_at>?", row.id, now()).n,
      seatCredits: Number(row.seat_credits) || 0, modules: parse(row.modules, []),
      features: featureIds.map((id) => ({ id, name: FEATURES[id]?.label || id, aiRequired: !!FEATURES[id]?.aiRequired })), courses };
  });
  router.post("/api/admin/training-programs/:id/admins", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 8_000);
    const row = db.get("SELECT * FROM training_programs WHERE id=? AND status<>'deleted'", ctx.params.id);
    if (!row) throw new HttpError(404, "That active organization programme was not found.");
    const created = await auth.createOrganizationAdmin(row, b, admin.id);
    adminLog(admin, "training-program-admin", row.id, `Assigned ${created.email} as organization administrator for ${row.organization} · ${row.name}`);
    return { admin: created };
  });
  router.post("/api/admin/training-programs", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 1_200_000);
    const program = createProgram(admin, b);
    adminLog(admin, "training-program", program.id, `Published ${program.name} for ${program.organization}`);
    return { program, link: `/p/${program.code}` };
  });
  router.patch("/api/admin/training-programs/:id", async (ctx) => {
    const admin = requireAdmin(ctx), b = await readJson(ctx.req, 1_200_000);
    const row = db.get("SELECT * FROM training_programs WHERE id=?", ctx.params.id);
    if (!row) throw new HttpError(404, "That custom programme was not found.");
    if (row.status === "deleted") throw new HttpError(409, "This organization was removed and can no longer be edited.");
    if (Object.keys(b).every((key) => key === "status")) {
      if (!['published', 'archived'].includes(b.status)) throw new HttpError(400, "Choose published or archived.");
      db.run("UPDATE training_programs SET status=?, updated_at=? WHERE id=? AND status<>'deleted'", b.status, now(), row.id);
      adminLog(admin, "training-program", row.id, `${b.status}: ${row.name}`);
    } else {
      const name = clip(b.name, 140), organization = clip(b.organization, 160), code = String(b.code || "").trim().toUpperCase();
      const organizationType = ["university", "organization"].includes(b.organizationType) ? b.organizationType : "organization";
      const modules = list(b.modules, 20).filter((id) => TRAINING_MODULES.some((m) => m.id === id));
      const featureIds = list(b.featureIds ?? parse(row.feature_ids, []), 100).filter((id) => FEATURES[id]);
      const sections = list(b.sections, 5).filter((id) => SECTIONS.includes(id));
      const courseIds = list(b.courseIds, 100);
      const certificateTitle = clip(b.certificateTitle, 120);
      const certificateIssuer = clip(b.certificateIssuer, 160) || organization;
      const certificateBody = clip(b.certificateBody, 300);
      const certificateColour = CERT_COLOURS.includes(b.certificateColour) ? b.certificateColour : row.certificate_colour || "teal";
      const previewTitle = clip(b.previewTitle, 120);
      const previewDescription = clip(b.previewDescription, 250);
      const certKicker = clip(b.certificateKicker, 80) || "Certificate of completion";
      const certPresented = clip(b.certificatePresented, 80) || "This certifies that";
      const certSignName = clip(b.certificateSignName, 80) || certificateIssuer;
      const certSignRole = clip(b.certificateSignRole, 100) || organization;
      const certNote = clip(b.certificateNote, 200);
      const logo = validateLogo(b.logo === undefined ? row.logo : b.logo);
      if (!/^[A-Z0-9][A-Z0-9-]{2,19}$/.test(code)) throw new HttpError(400, "Choose an organization ID with 3–20 letters, numbers or hyphens, starting with a letter or number.");
      if (db.get("SELECT 1 FROM training_programs WHERE code=? AND id<>?", code, row.id) ||
          db.get("SELECT 1 FROM training_program_code_aliases WHERE code=? AND program_id<>?", code, row.id))
        throw new HttpError(409, "That organization ID is already in use. Choose another ID.");
      if (!name || !organization) throw new HttpError(400, "Enter the programme name and university or organization.");
      if (!courseIds.length) throw new HttpError(400, "Choose at least one Library course or subject.");
      if (!certificateTitle || !certificateBody) throw new HttpError(400, "Set the certificate title and completion wording.");
      if (!modules.length) throw new HttpError(400, "Choose at least one Simrah module for this programme.");
      const entries = courseIds.map((id) => db.get("SELECT * FROM catalogue WHERE id=? AND status='listed'", id)).filter(Boolean);
      if (entries.length !== courseIds.length) throw new HttpError(400, "One or more selected Library courses are no longer listed. Reload and choose available subjects.");
      if (entries.some((e) => !sections.includes(trainingSectionOf(e)))) throw new HttpError(400, "Every required course must belong to one of the selected Library sections.");
      const status = row.status === "archived" ? "archived" : "published";
      db.tx(() => {
        if (code !== row.code) {
          db.run("INSERT OR IGNORE INTO training_program_code_aliases (code,program_id,created_at) VALUES (?,?,?)", row.code, row.id, now());
          db.run("DELETE FROM training_program_code_aliases WHERE code=? AND program_id=?", code, row.id);
        }
        db.run(`UPDATE training_programs SET code=?,name=?,organization_type=?,organization=?,logo=?,modules=?,sections=?,course_ids=?,feature_ids=?,
          certificate_title=?,certificate_issuer=?,certificate_body=?,certificate_colour=?,preview_title=?,preview_description=?,certificate_kicker=?,certificate_presented=?,certificate_sign_name=?,certificate_sign_role=?,certificate_note=?,status=?,updated_at=? WHERE id=? AND status<>'deleted'`,
        code, name, organizationType, organization, logo, json(modules), json(sections), json(courseIds), json(featureIds), certificateTitle, certificateIssuer,
        certificateBody, certificateColour, previewTitle, previewDescription, certKicker, certPresented, certSignName, certSignRole, certNote, status, now(), row.id);
        const certs = db.all("SELECT id,detail FROM certificates WHERE kind='training' AND ref=?", row.id);
        for (const cert of certs) { const detail = parse(cert.detail, {}) || {}; Object.assign(detail, { programName: name, organization, issuer: certificateIssuer, certificateBody, certificateColour, certificateKicker: certKicker, certificatePresented: certPresented, certificateSignName: certSignName, certificateSignRole: certSignRole, certificateNote: certNote, logo }); db.run("UPDATE certificates SET title=?,detail=? WHERE id=?", certificateTitle, json(detail), cert.id); }
      });
      adminLog(admin, "training-program-edit", row.id, `Updated ${name} (${code}) for ${organization}`);
    }
    return { program: adminProgram(db.get("SELECT * FROM training_programs WHERE id=?", row.id)) };
  });
  router.post("/api/admin/training-programs/:id/free-signup-code", (ctx) => {
    const admin = requireAdmin(ctx);
    const row = db.get("SELECT * FROM training_programs WHERE id=? AND status<>'deleted'", ctx.params.id);
    if (!row) throw new HttpError(404, "That organization programme was not found.");
    const active = db.get("SELECT COUNT(*) AS n FROM training_program_signup_codes WHERE program_id=? AND status='active' AND expires_at>?", row.id, now()).n;
    if (active >= 500) throw new HttpError(429, "There are already 500 unused learner codes.");
    const raw = randomBytes(8).toString("hex").toUpperCase(), issued = now(), expires = new Date(Date.now()+30*86_400_000).toISOString();
    db.run("INSERT INTO training_program_signup_codes (code_hash,program_id,status,issued_at,expires_at,is_free) VALUES (?,?,'active',?,?,1)", createHash("sha256").update(raw).digest("hex"), row.id, issued, expires);
    adminLog(admin, "organization-free-signup-code", row.id, `Issued a no-cost learner sign-up code for ${row.organization} · ${row.name}`);
    return { code: `${raw.slice(0,4)}-${raw.slice(4,8)}-${raw.slice(8,12)}-${raw.slice(12)}`, expiresAt: expires };
  });

  router.delete("/api/admin/training-programs/:id", (ctx) => {
    const admin = requireAdmin(ctx);
    const row = db.get("SELECT * FROM training_programs WHERE id=? AND status<>'deleted'", ctx.params.id);
    if (!row) throw new HttpError(404, "That active organization programme was not found.");
    const paidUnfinished = db.get("SELECT COUNT(*) AS n FROM organization_signup_orders o JOIN payments p ON p.reference=o.reference WHERE o.program_id=? AND o.status='paid' AND o.completed_at IS NULL AND p.status='success'", row.id).n;
    if (paidUnfinished) throw new HttpError(409, `${paidUnfinished} learner${paidUnfinished === 1 ? " has" : "s have"} already paid and still needs to finish signing up. Let them complete sign-up before deleting this organization.`);
    const recentPending = db.get("SELECT COUNT(*) AS n FROM organization_signup_orders WHERE program_id=? AND status='pending' AND created_at>?", row.id, new Date(Date.now() - 48 * 3_600_000).toISOString()).n;
    if (recentPending) throw new HttpError(409, "A learner has started checkout in the last 48 hours. Let that payment finish or expire before deleting the organization.");
    db.tx(() => {
      const reserved = db.get("SELECT COUNT(*) AS n FROM training_program_signup_codes WHERE program_id=? AND status='active' AND is_free=0", row.id).n;
      if (reserved) db.run("UPDATE training_programs SET seat_credits=seat_credits+? WHERE id=?", reserved, row.id);
      db.run("UPDATE training_program_signup_codes SET status='revoked' WHERE program_id=? AND status='active'", row.id);
      db.run("UPDATE organization_signup_orders SET status='cancelled' WHERE program_id=? AND status='pending'", row.id);
      db.run("UPDATE training_programs SET status='deleted',manage_token=NULL,updated_at=? WHERE id=?", now(), row.id);
    });
    adminLog(admin, "training-program-delete", row.id, `Removed ${row.name} for ${row.organization}; learner accounts and payment history retained`);
    return { ok: true };
  });
  router.get("/api/training-programs/:code", (ctx) => {
    const user = requireUser(ctx);
    const row = programForCode(ctx.params.code);
    if (!row) throw new HttpError(404, "This custom learning programme is no longer available.");
    return { program: learnerProgram(user, db.get("SELECT * FROM training_programs WHERE id=?", row.id)) };
  });
  router.get("/api/organizations/:code/identity", (ctx) => {
    const row = programForCode(ctx.params.code);
    if (!row) throw new HttpError(404, "That organization ID isn't available. Check the ID or choose an organization from the list.");
    return { organization: { code: row.code, programName: row.name, name: row.organization, organizationType: row.organization_type, logo: row.logo || "", logoUrl: organizationLogoUrl(row) } };
  });
  router.get("/api/organizations", () => ({ organizations: db.all(`SELECT code,name,organization,organization_type FROM training_programs
    WHERE status='published' ORDER BY organization COLLATE NOCASE,name COLLATE NOCASE`) }));
  router.get("/api/training-programs/:code/services", (ctx) => {
    const user = requireUser(ctx), row = programForCode(ctx.params.code);
    if (!row || !db.get("SELECT 1 FROM training_program_enrollments WHERE program_id=? AND user_id=?", row.id, user.id)) throw new HttpError(404, "This programme is not available to you.");
    const org = organizationForUser(user);
    return { services: serviceList(user, row), aiCredit: !!(org?.hasAllowance || org?.hasExtraCredit), organization: row.organization };
  });
  router.post("/api/training-programs/:code/request-access", async (ctx) => {
    const user = requireUser(ctx), b = await readJson(ctx.req, 3_000), row = programForCode(ctx.params.code);
    if (!row || !db.get("SELECT 1 FROM training_program_enrollments WHERE program_id=? AND user_id=?", row.id, user.id)) throw new HttpError(404, "This programme is not available to you.");
    const feature = String(b.feature || "");
    if (!SERVICE_IDS.includes(feature)) throw new HttpError(400, "Choose a Simrah feature from the list.");
    const service = serviceList(user, row).find((x) => x.id === feature);
    if (service.included) throw new HttpError(409, service.status === "credit" ? "You already have this feature. Add AI credit to use it." : "You already have this feature.");
    if (service.status === "pending") throw new HttpError(409, "You have already asked for this. Your organization will reply soon.");
    db.run("INSERT INTO training_program_requests (id,program_id,user_id,feature,note,status,created_at) VALUES (?,?,?,?,?,'pending',?)", "r_" + randomUUID(), row.id, user.id, feature, clip(b.note, 240), now());
    return { services: serviceList(user, row) };
  });
  router.post("/api/training-programs/:code/join", (ctx) => {
    const user = requireUser(ctx);
    const row = programForCode(ctx.params.code);
    if (!row) throw new HttpError(404, "This custom learning programme is no longer available.");
    const already = !!db.get("SELECT 1 FROM training_program_enrollments WHERE program_id=? AND user_id=?", row.id, user.id);
    if (!already) db.tx(() => {
      if (billingOn()) {
        const used = db.run("UPDATE training_programs SET seat_credits=seat_credits-1,updated_at=? WHERE id=? AND seat_credits>0", now(), row.id).changes;
        if (!used) throw new HttpError(402, "This programme has no prepaid learner seats left. Ask your organization administrator to add seats.");
      }
      db.run("INSERT INTO training_program_enrollments (program_id,user_id,joined_at) VALUES (?,?,?)", row.id, user.id, now());
      if (billingOn()) creditWalletTx(user.id, SEAT_INCLUDED_AI_CREDIT_NGN * 100, { programId: row.id, reference: `seat:${row.id}:${user.id}`, kind: "organization-seat" });
      else db.run("INSERT OR IGNORE INTO usage_wallets (user_id,balance_kobo,updated_at) VALUES (?,0,?)", user.id, now());
    });
    return { program: learnerProgram(user, db.get("SELECT * FROM training_programs WHERE id=?", row.id)) };
  });

  router.post("/api/training-programs/:code/topup", async (ctx) => {
    const user = requireUser(ctx), b = await readJson(ctx.req, 5_000);
    if (!canSellIn(shellOf(ctx.req))) throw new HttpError(403, "Open Simrah in your browser to buy AI credit.");
    const row = programForCode(ctx.params.code, { publishedOnly: false });
    if (!row || !db.get("SELECT 1 FROM training_program_enrollments WHERE program_id=? AND user_id=?", row.id, user.id))
      throw new HttpError(403, "Join your organization's programme before adding AI credit.");
    return startUsageTopup(user, b.amount, requestOrigin(ctx.req));
  });

  // Organization access is granted by an organization-admin account, a global admin, or the existing capability link.
  router.post("/api/organizations/:code/portal", async (ctx) => {
    const b = await readJson(ctx.req, 5_000), row = organizationProgram(ctx.params.code, b.token, ctx.user);
    return organizationOverview(row);
  });
  router.post("/api/organizations/:code/seats", async (ctx) => {
    const b = await readJson(ctx.req, 5_000), row = organizationProgram(ctx.params.code, b.token, ctx.user);
    if (!canSellIn(shellOf(ctx.req))) throw new HttpError(403, "Open this organization portal in your browser to buy seats.");
    return startProgramSeatCheckout(row, b.email, b.seats, requestOrigin(ctx.req));
  });
  router.post("/api/organizations/:code/verify", async (ctx) => {
    const b = await readJson(ctx.req, 5_000), row = organizationProgram(ctx.params.code, b.token, ctx.user);
    return verifyOrganizationSeats(row, String(b.reference || ""));
  });
  router.post("/api/organizations/:code/signup-codes", async (ctx) => {
    const b = await readJson(ctx.req, 5_000), row = organizationProgram(ctx.params.code, b.token, ctx.user);
    const expired = db.get("SELECT COUNT(*) AS n FROM training_program_signup_codes WHERE program_id=? AND status='active' AND expires_at<=? AND is_free=0", row.id, now()).n;
    db.run("UPDATE training_program_signup_codes SET status='expired' WHERE program_id=? AND status='active' AND expires_at<=?", row.id, now());
    if (expired) db.run("UPDATE training_programs SET seat_credits=seat_credits+?,updated_at=? WHERE id=?", expired, now(), row.id);
    if (db.get("SELECT COUNT(*) AS n FROM training_program_signup_codes WHERE program_id=? AND status='active' AND expires_at>?", row.id, now()).n >= 500)
      throw new HttpError(429, "There are already 500 unused learner codes. Wait for learners to redeem them or let them expire.");
    const code = randomBytes(8).toString("hex").toUpperCase();
    const issued = now(), expires = new Date(Date.now() + 30 * 86_400_000).toISOString();
    return db.tx(() => {
      if (!db.run("UPDATE training_programs SET seat_credits=seat_credits-1,updated_at=? WHERE id=? AND seat_credits>0", issued, row.id).changes)
        throw new HttpError(402, "There are no prepaid learner seats available. Buy more seats before issuing a code.");
      db.run("INSERT INTO training_program_signup_codes (code_hash,program_id,status,issued_at,expires_at) VALUES (?,?,'active',?,?)",
        createHash("sha256").update(code).digest("hex"), row.id, issued, expires);
      return { code: `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}-${code.slice(12)}`, expiresAt: expires,
        seatCredits: Number(db.get("SELECT seat_credits FROM training_programs WHERE id=?", row.id).seat_credits) || 0 };
    });
  });
  router.post("/api/organizations/:code/create-learner", async (ctx) => {
    const b = await readJson(ctx.req, 8_000), row = organizationProgram(ctx.params.code, b.token, ctx.user);
    return { learner: await auth.createOrganizationLearner(row, b) };
  });
  router.post("/api/organizations/:code/requests/:id", async (ctx) => {
    const b = await readJson(ctx.req, 3_000), row = organizationProgram(ctx.params.code, b.token, ctx.user);
    const request = db.get("SELECT * FROM training_program_requests WHERE id=? AND program_id=?", ctx.params.id, row.id);
    if (!request) throw new HttpError(404, "That request was not found.");
    if (request.status !== "pending") throw new HttpError(409, "This request was already answered.");
    const approve = b.decision === "approve";
    if (!approve && b.decision !== "decline") throw new HttpError(400, "Choose approve or decline.");
    db.tx(() => {
      db.run("UPDATE training_program_requests SET status=?,resolved_at=?,resolved_by=? WHERE id=?", approve ? "approved" : "declined", now(), ctx.user?.id || "link", request.id);
      if (approve) saveAccess(request.user_id, { features: { [request.feature]: true } }, Object.keys(FEATURES));
    });
    return organizationOverview(db.get("SELECT * FROM training_programs WHERE id=?", row.id));
  });
  router.post("/api/organizations/:code/allocate", async (ctx) => {
    const b = await readJson(ctx.req, 5_000), row = organizationProgram(ctx.params.code, b.token, ctx.user);
    const userId = String(b.userId || "");
    const enrolled = db.get("SELECT 1 FROM training_program_enrollments WHERE program_id=? AND user_id=?", row.id, userId);
    if (!enrolled) throw new HttpError(404, "That learner isn't enrolled in this programme.");
    return db.tx(() => {
      if (db.get("SELECT 1 FROM usage_wallet_entries WHERE user_id=? AND program_id=? AND kind='organization-seat'", userId, row.id))
        throw new HttpError(409, "This learner already has a funded seat.");
      const used = db.run("UPDATE training_programs SET seat_credits=seat_credits-1,updated_at=? WHERE id=? AND seat_credits>0", now(), row.id).changes;
      if (!used) throw new HttpError(402, "There are no prepaid seats available. Buy more seats first.");
      creditWalletTx(userId, SEAT_INCLUDED_AI_CREDIT_NGN * 100, { programId: row.id, reference: `seat:${row.id}:${userId}`, kind: "organization-seat" });
      return organizationOverview(db.get("SELECT * FROM training_programs WHERE id=?", row.id));
    });
  });
}
