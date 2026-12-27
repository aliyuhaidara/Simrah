import { db, parse } from "./db.js";
import { readAccess } from "./access.js";

const ORG_AI_FEATURES = new Set(["quickSolve", "pastQuestions", "tutor", "photos", "recordings", "links", "uniCourses", "university", "school", "career", "watch", "summary", "myDeen", "myFaith", "promotion", "proCentre", "marking", "futureReady", "viva", "helpers", "askNotes", "law", "myLanguage", "talk", "translate", "aiGames", "identify", "chef", "encyclopedia", "coding", "images"]);

/** Current published organization programme for an enrolled learner. */
export function organizationForUser(user) {
  if (!user?.id || user.role === "admin" || user.acting_admin) return null;
  const row = db.get(`SELECT p.* FROM training_program_enrollments e
    JOIN training_programs p ON p.id=e.program_id
    WHERE e.user_id=? AND p.status<>'deleted'
    ORDER BY e.joined_at DESC LIMIT 1`, user.id);
  if (!row) return null;
  const type = /^data:image\/(png|jpeg|webp);/.exec(row.logo || "")?.[1];
  const ext = type === "jpeg" ? "jpg" : type;
  const modules = parse(row.modules, []);
  const sections = parse(row.sections, []);
  const isIjmb = modules.includes("ijmb") || sections.includes("ijmb");
  return {
    id: row.id, code: row.code, name: row.name, organization: row.organization,
    organizationType: row.organization_type, modules, sections,
    courseIds: parse(row.course_ids, []),
    // Features the organization chose, plus any an administrator approved for this learner after a request.
    featureIds: [...new Set([...parse(row.feature_ids, []), ...Object.entries(readAccess(user).features).filter(([, v]) => v === true).map(([k]) => k)])], isIjmb,
    logoUrl: type ? `/org-assets/${encodeURIComponent(row.code)}/logo.${ext}?v=${encodeURIComponent(row.updated_at || "1")}` : "",
    hasExtraCredit: hasOrganizationTopup(user.id), hasIncludedAiCredit: hasIncludedOrganizationCredit(user.id),
    hasAllowance: hasOrganizationAllowance(user.id),
  };
}

/** A dedicated organization administrator: has an organization admin login and is not also a learner in it. They see only the organization workspace. */
export function organizationAdminForUser(user) {
  if (!user?.id || user.role === "admin" || user.acting_admin) return null;
  if (db.get("SELECT 1 FROM training_program_enrollments e JOIN training_programs p ON p.id=e.program_id WHERE e.user_id=? AND p.status<>'deleted' LIMIT 1", user.id)) return null;
  const row = db.get(`SELECT p.*,a.username AS admin_username FROM training_program_admins a JOIN training_programs p ON p.id=a.program_id
    WHERE a.user_id=? AND p.status<>'deleted' ORDER BY a.created_at LIMIT 1`, user.id);
  if (!row) return null;
  const type = /^data:image\/(png|jpeg|webp);/.exec(row.logo || "")?.[1], ext = type === "jpeg" ? "jpg" : type;
  return { id: row.id, code: row.code, name: row.name, organization: row.organization, organizationType: row.organization_type, username: row.admin_username,
    modules: parse(row.modules, []), featureIds: parse(row.feature_ids, []),
    logoUrl: type ? `/org-assets/${encodeURIComponent(row.code)}/logo.${ext}?v=${encodeURIComponent(row.updated_at || "1")}` : "" };
}

/** Scoped organization administrators manage their programme portal, even if they are also enrolled as learners. */
export function isOrganizationAdmin(user) {
  return !!user?.id && !!db.get("SELECT 1 FROM training_program_admins WHERE user_id=? LIMIT 1", user.id);
}

/** Learner purchases and explicit administrator credit grants unlock other modules. */
export function hasOrganizationTopup(userId) {
  if (!userId) return false;
  const extra = Number(db.get("SELECT COALESCE(SUM(amount_kobo),0) AS n FROM usage_wallet_entries WHERE user_id=? AND kind IN ('topup','admin-credit')", userId)?.n || 0);
  const included = Number(db.get("SELECT COALESCE(SUM(amount_kobo),0) AS n FROM usage_wallet_entries WHERE user_id=? AND kind='organization-seat'", userId)?.n || 0);
  const spent = Math.abs(Number(db.get("SELECT COALESCE(SUM(amount_kobo),0) AS n FROM usage_wallet_entries WHERE user_id=? AND kind='ai-use'", userId)?.n || 0));
  const balance = Number(db.get("SELECT balance_kobo FROM usage_wallets WHERE user_id=?", userId)?.balance_kobo || 0);
  return extra > Math.max(0, spent - included) && balance > 0;
}

/** A paid organization seat includes a modest AI balance without unlocking unrelated modules. */
export function hasIncludedOrganizationCredit(userId) {
  if (!userId) return false;
  const seats = Number(db.get("SELECT COUNT(*) AS n FROM usage_wallet_entries WHERE user_id=? AND kind='organization-seat'", userId)?.n || 0);
  return seats > 0 && organizationPurchasedCreditKobo(userId) > 0;
}

/** Allowance explicitly granted to this learner by an administrator. */
export function hasOrganizationAllowance(userId) {
  if (!userId) return false;
  const quota = parse(db.get("SELECT quota FROM users WHERE id=?", userId)?.quota, {}) || {};
  return [quota.weekly, quota.monthly, quota.bonus, quota.mbonus, quota.extra]
    .some((record) => record && ["courses", "solves"].some((key) => Number(record[key]) > 0));
}

export function organizationPurchasedCreditKobo(userId) {
  if (!userId) return 0;
  const bought = Number(db.get("SELECT COALESCE(SUM(amount_kobo),0) AS n FROM usage_wallet_entries WHERE user_id=? AND kind IN ('topup','admin-credit','organization-seat')", userId)?.n || 0);
  const spent = Math.abs(Number(db.get("SELECT COALESCE(SUM(amount_kobo),0) AS n FROM usage_wallet_entries WHERE user_id=? AND kind='ai-use'", userId)?.n || 0));
  const held = Number(db.get("SELECT COALESCE(SUM(amount_kobo),0) AS n FROM usage_wallet_holds WHERE user_id=?", userId)?.n || 0);
  return Math.max(0, bought - spent - held);
}

export function organizationAiAllowed(user) {
  const org = organizationForUser(user);
  return !org || org.hasExtraCredit || org.hasIncludedAiCredit || org.hasAllowance;
}

export function organizationAllowsPath(user, pathname) {
  if (isOrganizationAdmin(user)) return true;
  const org = organizationForUser(user);
  if (!org) return true;
  const aiUnlocked = org.hasAllowance || org.hasExtraCredit || org.hasIncludedAiCredit;
  if (aiUnlocked && ((pathname === "/new" || pathname === "/solve") || /^\/(?:pack\/[^/]+(?:\/(?:add|past|exam|summary|viva|map))?|solve\/[^/]+(?:\/follow)?)$/.test(pathname))) return true;
  if (["/", "/me", "/welcome", "/plans", "/billing/return", "/inbox", "/guardian"].includes(pathname)) return true;
  if (/^\/cert\/[^/]+$/.test(pathname)) return true;
  if (["/p/", "/program/"].some((prefix) => pathname === prefix + org.code || pathname === prefix + org.code + "/services")) return true;
  const modules = new Set(org.modules);
  // A programme's module choices are direct access grants. Previously only the school and IJMB
  // modules were considered here, so every other item in the admin's module picker was blocked.
  const modulePaths = {
    career: /^\/(?:career|growth)(?:\/|$)/, school: /^(?:\/jamb|\/school)(?:\/|$)/, ijmb: /^\/ijmb(?:\/|$)/,
    university: /^\/(?:find-courses|catalogue)(?:\/|$)/, deen: /^\/deen(?:\/|$)/,
    encyclopedia: /^\/library\/encyclopedia(?:\/|$)/, reads: /^\/library\/(?:books|read)(?:\/|$)/,
    promotion: /^\/promotion(?:\/|$)/, proCentre: /^\/pro(?:\/|$)/, coding: /^\/code-studio(?:\/|$)/, images: /^\/image-studio(?:\/|$)/,
  };
  if ([...modules].some((id) => modulePaths[id]?.test(pathname) && (!ORG_AI_FEATURES.has(id) || aiUnlocked))) return true;
  if (org.isIjmb && (pathname === "/ijmb" || pathname === "/jamb" || pathname.startsWith("/school/subjects/") || pathname.startsWith("/school/exams/"))) return true;
  if (modules.has("school") && (pathname === "/school" || pathname === "/jamb" || pathname.startsWith("/school/"))) return true;
  if (modules.has("ijmb") && pathname === "/ijmb") return true;
  const extraRoutes = {
    quickSolve: /^\/solve(?:\/|$)/, photos: /^\/new(?:\/|$)/, recordings: /^\/new(?:\/|$)/, links: /^\/new(?:\/|$)/,
    reads: /^\/library\/(?:books|read)(?:\/|$)/,
    islamicBooks: /^\/deen\/books(?:\/|$)/,
    games: /^\/games(?:\/|$)/,
    focus: /^\/focus$/,
    examKit: /^\/exam-kit$/,
    support: /^\/support$/,
    videos: /^\/videos\/[^/]+$/, share: /^\/solve(?:\/|$)/, challenges: /^\/(?:library|c\/[^/]+)(?:\/|$)/,
    invites: /^\/$/, nudges: /^\/$/, checkIn: /^\/$/, certificates: /^\/(?:library|cert\/[^/]+)(?:\/|$)/,
    mistakes: /^\/review$/, knowMe: /^\/know-me$/, recovery: /^\/new-life(?:\/|$)/, chef: /^\/chef(?:\/|$)/,
    career: /^\/career(?:\/|$)/, futureReady: /^\/(?:growth|career)(?:\/|$)/,
    promotion: /^\/promotion(?:\/|$)/, proCentre: /^\/pro(?:\/|$)/, myDeen: /^\/deen(?:\/|$)/, myFaith: /^\/faith(?:\/|$)/,
    encyclopedia: /^\/library\/encyclopedia(?:\/|$)/, coding: /^\/code-studio$/,
    images: /^\/image-studio$/, translate: /^\/translate(?:\/|$)/,
    identify: /^\/identify$/, helpers: /^\/helpers$/, law: /^\/law$/,
    myLanguage: /^\/pack\/[^/]+(?:\/|$)/, tutor: /^\/pack\/[^/]+(?:\/|$)/,
    viva: /^\/pack\/[^/]+(?:\/|$)/,
    safe: /^\/safe(?:\/|$)/, scamShield: /^\/scam$/, handshake: /^\/handshake(?:\/|$)/, ajo: /^\/ajo(?:\/|$)/, powerPlan: /^\/power$/, fieldwork: /^\/fieldwork(?:\/|$)/, logbook: /^\/logbook$/, classCount: /^\/classes$/, payslip: /^\/payslip$/, recorder: /^\/recorder$/, // v2.96
  };
  if ((org.featureIds || []).some((id) => extraRoutes[id]?.test(pathname) && (!ORG_AI_FEATURES.has(id) || aiUnlocked))) return true;
  if (org.courseIds.length && (["/review", "/mistakes"].includes(pathname) || /^\/play\/(?:quiz|exam|speed)\//.test(pathname))) return true;
  if ((org.courseIds || []).length && /^\/videos\/[^/]+$/.test(pathname)) return true;
  // Learners need the standard course shelf and topic routes to open the programme's assigned lessons.
  if (["/library", "/record"].includes(pathname) || /^\/(?:pack|topic|course)\//.test(pathname)) return true;
  return false;
}

export function organizationApiAllowed(user, pathname, method) {
  if (isOrganizationAdmin(user)) return true;
  const org = organizationForUser(user);
  if (!org) return true;
  const aiUnlocked = org.hasAllowance || org.hasExtraCredit || org.hasIncludedAiCredit;
  if (aiUnlocked && ((pathname === "/api/packs" && method === "POST") || (/^\/api\/solve(?:\/[^/]+(?:\/follow)?)?$/.test(pathname)))) return true;
  if (aiUnlocked && /^\/api\/packs\/([^/]+)(?:\/.*)?$/.test(pathname)) {
    const packId = pathname.match(/^\/api\/packs\/([^/]+)/)?.[1];
    if (db.get("SELECT 1 FROM packs WHERE id=? AND user_id=?", packId, user.id)) return true;
  }
  if (pathname === "/api/config" || pathname === "/api/version" || pathname === "/api/me" || pathname === "/api/me/avatar" || pathname === "/api/me/password" || pathname === "/api/plans" || pathname === "/api/quota" || pathname === "/api/quota/requests" || pathname === "/api/quota/seen" || pathname === "/api/inbox" || pathname === "/api/auth/logout") return true;
  if (/^\/api\/billing\/(?:quota-topup|verify)$/.test(pathname)) return true;
  // A learner's own certificates, and the page that proves one is real, belong to the programme.
  if (method === "GET" && (pathname === "/api/notifications" || pathname === "/api/notifications/count")) return true;
  if (method === "GET" && (pathname === "/api/certificates" || /^\/api\/cert\/[^/]+$/.test(pathname))) return true;
  const extraApis = {
    photos: /^\/api\/(?:packs|sources)(?:\/|$)/, recordings: /^\/api\/(?:packs|sources)(?:\/|$)/,
    links: /^\/api\/(?:packs|sources)(?:\/|$)/,
    reads: /^\/api\/library\/books(?:\/|$)/,
    islamicBooks: /^\/api\/deen\/books(?:\/|$)/,
    games: /^\/api\/games(?:\/|$)/, chef: /^\/api\/chef(?:\/|$)/, recovery: /^\/api\/recovery(?:\/|$)/,
    focus: /^\/api\/focus$/,
    examKit: /^\/api\/exam-kit(?:\/|$)/,
    support: /^\/api\/support(?:\/|$)/,
    videos: /^\/api\/videos(?:\/|$)/,
    career: /^\/api\/career(?:\/|$)/, futureReady: /^\/api\/(?:future|career)(?:\/|$)/,
    promotion: /^\/api\/promotion(?:\/|$)/, proCentre: /^\/api\/pro(?:\/|$)/, myDeen: /^\/api\/deen(?:\/|$)/, myFaith: /^\/api\/faith(?:\/|$)/,
    encyclopedia: /^\/api\/encyclopedia(?:\/|$)/, coding: /^\/api\/code-studio(?:\/|$)/,
    images: /^\/api\/image-studio(?:\/|$)/, translate: /^\/api\/translate(?:\/|$)/,
    identify: /^\/api\/identify(?:\/|$)/, helpers: /^\/api\/helpers(?:\/|$)/,
    law: /^\/api\/law(?:\/|$)/, myLanguage: /^\/api\/topics\/[^/]+\/language(?:\/|$)/,
    tutor: /^\/api\/(?:packs|topics)\/[^/]+(?:\/|$)/, viva: /^\/api\/packs\/[^/]+\/viva(?:\/|$)/,
    aiGames: /^\/api\/(?:ai-games|games\/trivia)(?:\/|$)/,
    quickSolve: /^\/api\/solve(?:\/|$)/, photos: /^\/api\/(?:packs|sources)(?:\/|$)/,
    recordings: /^\/api\/(?:packs|sources)(?:\/|$)/, pastQuestions: /^\/api\/packs\/[^/]+\/past(?:\/|$)/,
    quickSolve: /^\/api\/solve(?:\/|$)/, summary: /^\/api\/packs\/[^/]+\/summary$/,
    school: /^\/api\/school(?:\/|$)/, uniCourses: /^\/api\/university(?:\/|$)/,
    certificates: /^\/api\/(?:school\/certificate|certificates?)(?:\/|$)/,
    links: /^\/api\/(?:packs|sources)(?:\/|$)/, share: /^\/api\/(?:solve|share)(?:\/|$)/,
    challenges: /^\/api\/challenge(?:\/|$)/, invites: /^\/api\/(?:referral|invite)(?:\/|$)/,
    nudges: /^\/api\/(?:nudges|inbox)(?:\/|$)/, checkIn: /^\/api\/(?:wellbeing|check-in)(?:\/|$)/,
    safe: /^\/api\/safe(?:\/|$)/, handshake: /^\/api\/deals(?:\/|$)/, ajo: /^\/api\/ajo(?:\/|$)/, fieldwork: /^\/api\/surveys(?:\/|$)/, logbook: /^\/api\/books\/logbook$/, classCount: /^\/api\/books\/classes$/, payslip: /^\/api\/books\/pay$/, // v2.96
    circles: /^\/api\/(?:circles|community)(?:\/|$)/, welcomeMail: /^\/api\/me(?:\/|$)/,
    support: /^\/api\/support(?:\/|$)/, requiredProfile: /^\/api\/(?:me|config)(?:\/|$)/,
    mistakes: /^\/api\/(?:mistakes|review)(?:\/|$)/, certificates: /^\/api\/(?:school\/certificate|certificates?)(?:\/|$)/,
  };
  const moduleApis = {
    career: /^\/api\/(?:career|future)(?:\/|$)/, school: /^\/api\/school(?:\/|$)/,
    ijmb: /^\/api\/school(?:\/|$)/, university: /^\/api\/(?:university|catalogue)(?:\/|$)/,
    deen: /^\/api\/deen(?:\/|$)/, encyclopedia: /^\/api\/encyclopedia(?:\/|$)/,
    reads: /^\/api\/library\/books(?:\/|$)/, promotion: /^\/api\/promotion(?:\/|$)/, proCentre: /^\/api\/pro(?:\/|$)/,
    coding: /^\/api\/code-studio(?:\/|$)/, images: /^\/api\/image-studio(?:\/|$)/,
  };
  if ([...org.modules].some((id) => moduleApis[id]?.test(pathname) && (!ORG_AI_FEATURES.has(id) || aiUnlocked))) return true;
  if ((org.featureIds || []).some((id) => extraApis[id]?.test(pathname) && (!ORG_AI_FEATURES.has(id) || aiUnlocked))) return true;
  if ((org.courseIds || []).length && /^\/api\/videos(?:\/|$)/.test(pathname)) return true;
  // Let assigned course copies behave like real courses (lesson progress, quizzes and reading). Feature handlers
  // still enforce their own switches and AI allowance; this check only verifies the pack belongs to this programme.
  const packMatch = pathname.match(/^\/api\/packs\/([^/]+)(?:\/|$)/);
  const topicMatch = pathname.match(/^\/api\/topics\/([^/]+)(?:\/|$)/);
  const basicPackRead = pathname.match(/^\/api\/packs\/([^/]+)\/(?:map|tutor)$/);
  if (basicPackRead && method === "GET") {
    const row = db.get("SELECT catalogue_id FROM packs WHERE id=? AND user_id=?", basicPackRead[1], user.id);
    if (row && org.courseIds.includes(row.catalogue_id)) return true;
  }
  if (org.courseIds.length && (pathname === "/api/mistakes" || /^\/api\/mistakes\/[^/]+\/why$/.test(pathname))) return true;
  if ((packMatch || topicMatch) && method !== "GET") {
    const packId = packMatch?.[1] || db.get("SELECT pack_id FROM topics WHERE id=?", topicMatch[1])?.pack_id;
    const assigned = packId && db.get("SELECT catalogue_id FROM packs WHERE id=? AND user_id=?", packId, user.id);
    const forbiddenWithoutAllowance = /\/(?:viva|summary\/cram|past\/(?:search|file)|rebuild|explain|language|include|upgrade|build|split|link|storyboard)(?:\/|$)/;
    if (assigned && org.courseIds.includes(assigned.catalogue_id)) {
      const special = pathname.match(/\/(viva|summary\/cram|past\/(?:search|file)|explain|language)(?:\/|$)/)?.[1] || "";
      const required = special === "viva" ? "viva" : special.startsWith("summary") ? "summary" : special.startsWith("past") ? "pastQuestions" : special === "language" ? "myLanguage" : special === "explain" ? "tutor" : "";
      if (!forbiddenWithoutAllowance.test(pathname)) return true;
      if (required && (org.featureIds || []).includes(required) && aiUnlocked) return true;
    }
  }
  if (pathname === "/api/quiz" && method === "POST") return true;
  if (new RegExp(`^/api/(?:training-programs|organizations)/${org.code}(?:/identity|/services|/request-access)?$`, "i").test(pathname)) return true;
  if (/^\/api\/organizations\/[^/]+\/identity$/.test(pathname)) return true;
  if ((org.isIjmb || org.modules.includes("school")) && method === "GET" && /^\/api\/school(?:\/options|\/subjects\/[^/]+|\/exams\/[^/]+|\/certificate\/[^/]+)?$/.test(pathname)) return true;
  if ((org.isIjmb || org.modules.includes("school")) && aiUnlocked && /^\/api\/school(?:\/|$)/.test(pathname)) return true;
  // Reading assigned, already-built lessons and saving their progress is part of the organization programme.
  if (/^\/api\/(?:packs|topics|cards|review|record|catalogue)(?:\/[^/]+)?$/.test(pathname) && method === "GET") {
    const id = pathname.match(/^\/api\/(?:packs|topics|catalogue)\/([^/]+)$/)?.[1];
    if (!id) return true;
    if (pathname.startsWith("/api/catalogue/")) return org.courseIds.includes(id);
    const row = pathname.startsWith("/api/packs/")
      ? db.get("SELECT catalogue_id FROM packs WHERE id=? AND user_id=?", id, user.id)
      : db.get("SELECT p.catalogue_id FROM topics t JOIN packs p ON p.id=t.pack_id WHERE t.id=? AND p.user_id=?", id, user.id);
    return !!row && org.courseIds.includes(row.catalogue_id);
  }
  if (/^\/api\/(?:catalogue\/[^/]+\/add|cards\/[^/]+\/grade|quiz(?:\/[^/]+\/(?:answer|finish))?|sync)$/.test(pathname) && method !== "GET") {
    const catalogueId = pathname.match(/^\/api\/catalogue\/([^/]+)\/add$/)?.[1];
    if (catalogueId) return org.courseIds.includes(catalogueId);
    return true;
  }
  if (method === "GET" && /^\/api\/(?:packs\/[^/]+\/(?:offline|past)|topics\/[^/]+\/source)$/.test(pathname)) {
    const packId = pathname.match(/^\/api\/packs\/([^/]+)/)?.[1]
      || db.get("SELECT p.id FROM topics t JOIN packs p ON p.id=t.pack_id WHERE t.id=? AND p.user_id=?", pathname.match(/^\/api\/topics\/([^/]+)/)?.[1], user.id)?.id;
    const row = packId && db.get("SELECT catalogue_id FROM packs WHERE id=? AND user_id=?", packId, user.id);
    return !!row && org.courseIds.includes(row.catalogue_id);
  }
  return false;
}
