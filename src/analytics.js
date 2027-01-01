// v3.15 Consolidated usage, cost and operations analytics for administrators. Aggregates only: no file contents,
// no prompts and no project paths. Estimated AI cost comes from the token ledger (src/cost.js); confirmed cost comes
// from provider payments an administrator recorded (src/cost.js markPaid). They are reported separately.
import { db } from "./db.js";
import { callCost, FROZEN_GROUP, FROZEN_SELECT, payments } from "./cost.js";
import { reportRange } from "./usageReport.js";
import { areaOf } from "../public/js/aiTasks.js";

const round = (n, d = 4) => Math.round((Number(n) || 0) * 10 ** d) / 10 ** d;
const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };

/** Coarse product feature for a ledger purpose key (Work/Coding are recorded under chat tasks by the Work route). */
export function featureOf(purpose = "") {
  const p = String(purpose || "");
  if (/(^|-)coding(?:-|$|-agent)|^code-studio|^dev-code|^coding/.test(p)) return "Coding Agent";
  if (/^chat-(?:work|work-task|work-file|work-batch)$/.test(p) || /^work-(?:task|file|batch)?$/.test(p)) return "Work";
  const a = areaOf(p);
  return a === "Simrah AI" ? "Chat" : a || "Other";
}

function aiRows(range) {
  return safe(() => db.all(`SELECT user_id, provider, model, purpose, COUNT(*) AS calls,
      SUM(CASE WHEN ok=0 THEN 1 ELSE 0 END) AS failed,
      COALESCE(SUM(input_tokens),0) AS input, COALESCE(SUM(cached_input_tokens),0) AS cachedInput,
      COALESCE(SUM(output_tokens),0) AS output, COALESCE(SUM(search_requests),0) AS searchRequests, COALESCE(SUM(image_count),0) AS imageCount,
      COALESCE(SUM(duration_ms),0) AS msSum, COUNT(duration_ms) AS timed, ${FROZEN_SELECT}
    FROM ai_usage WHERE created_at>=? AND created_at<? GROUP BY user_id, provider, model, purpose, ${FROZEN_GROUP}`, range.sinceIso, range.untilIso), []).map((r) => {
    const c = callCost(r);
    return { ...r, usd: c.usd, ngn: c.ngn, priced: c.priced };
  });
}

function orgMap() {
  return safe(() => new Map(db.all(`SELECT e.user_id, p.id, p.name, p.code FROM training_program_enrollments e
    JOIN training_programs p ON p.id=e.program_id WHERE p.status<>'deleted' ORDER BY e.joined_at DESC`).map((r) => [r.user_id, { id: r.id, name: r.name, code: r.code }])), new Map());
}

function workRows(range) {
  const fromDay = range.from, toDay = range.to;
  return safe(() => db.all("SELECT route, outcome, ms FROM work_route_log WHERE day>=? AND day<=?", fromDay, toDay), []);
}

const blankBucket = () => ({ calls: 0, failed: 0, input: 0, cachedInput: 0, output: 0, searchRequests: 0, imageCount: 0, usd: 0, ngn: 0, unpriced: 0, users: new Set() });
function addBucket(map, key, r) {
  const b = map.get(key) || map.set(key, blankBucket()).get(key);
  b.calls += r.calls; b.failed += r.failed; b.input += r.input; b.cachedInput += r.cachedInput; b.output += r.output;
  b.searchRequests += r.searchRequests; b.imageCount += r.imageCount; b.usd += r.usd; b.ngn += r.ngn;
  if (r.priced === false && r.input + r.output > 0) b.unpriced += r.calls;
  if (r.user_id) b.users.add(r.user_id);
  return b;
}
const bucketsOut = (map, keyName) => [...map.entries()].map(([k, b]) => ({
  [keyName]: k, calls: b.calls, failed: b.failed, users: b.users.size, input: b.input, cachedInput: b.cachedInput, output: b.output,
  searchRequests: b.searchRequests, imageCount: b.imageCount, usd: round(b.usd), ngn: round(b.ngn, 2), unpriced: b.unpriced,
})).sort((a, b) => b.ngn - a.ngn || b.calls - a.calls || String(a[keyName]).localeCompare(String(b[keyName])));

/** Full analytics report for a date range. */
export function analyticsReport({ from, to } = {}) {
  const range = reportRange({ from, to });
  const rows = aiRows(range);
  const byProvider = new Map(), byModel = new Map(), byFeature = new Map(), byOrg = new Map(), byUser = new Map();
  const orgs = orgMap();
  let calls = 0, failed = 0, input = 0, cachedInput = 0, output = 0, searchRequests = 0, imageCount = 0, usd = 0, ngn = 0, unpriced = 0;
  for (const r of rows) {
    calls += r.calls; failed += r.failed; input += r.input; cachedInput += r.cachedInput; output += r.output;
    searchRequests += r.searchRequests; imageCount += r.imageCount; usd += r.usd; ngn += r.ngn;
    if (r.priced === false && r.input + r.output > 0) unpriced += r.calls;
    addBucket(byProvider, r.provider || "unknown", r);
    addBucket(byModel, `${r.provider || "unknown"} / ${r.model || "unknown"}`, r);
    addBucket(byFeature, featureOf(r.purpose), r);
    const org = orgs.get(r.user_id) || { id: null, name: "Unassigned", code: "" };
    const ob = byOrg.get(org.id || "") || byOrg.set(org.id || "", { id: org.id || null, name: org.name, code: org.code, ...blankBucket() }).get(org.id || "");
    ob.calls += r.calls; ob.failed += r.failed; ob.input += r.input; ob.output += r.output; ob.usd += r.usd; ob.ngn += r.ngn;
    if (r.user_id) ob.users.add(r.user_id);
    if (r.user_id) { const u = byUser.get(r.user_id) || byUser.set(r.user_id, blankBucket()).get(r.user_id); u.calls += r.calls; u.failed += r.failed; u.input += r.input; u.output += r.output; u.usd += r.usd; u.ngn += r.ngn; }
  }
  const users = safe(() => new Map(db.all("SELECT id, name, email, role FROM users").map((u) => [u.id, u])), new Map());
  const topUsers = [...byUser.entries()].map(([id, b]) => ({ id, name: users.get(id)?.name || "Former account", email: users.get(id)?.email || "", role: users.get(id)?.role || "", calls: b.calls, failed: b.failed, usd: round(b.usd, 4), ngn: round(b.ngn, 2), input: b.input, output: b.output })).sort((a, b) => b.ngn - a.ngn || b.calls - a.calls).slice(0, 50);
  const orgRows = [...byOrg.values()].map((o) => ({ id: o.id, name: o.name, code: o.code, calls: o.calls, failed: o.failed, users: o.users.size, usd: round(o.usd, 4), ngn: round(o.ngn, 2) })).sort((a, b) => b.ngn - a.ngn || b.calls - a.calls);

  // Confirmed provider payments recorded by administrators inside the range (they may cover a different billing period).
  const confirmedList = safe(() => payments().filter((p) => { const t = Date.parse(p.at || p.invoiceDate || ""); return Number.isFinite(t) && t >= range.sinceMs && t < range.untilMs; }), []);
  const confirmedPaid = confirmedList.reduce((n, p) => n + (Number(p.paidNgn) > 0 ? Number(p.paidNgn) : 0), 0);
  const confirmedEst = confirmedList.reduce((n, p) => n + (Number(p.ngn) || 0), 0);
  const costs = {
    estimated: { usd: round(usd), ngn: round(ngn, 2), basis: "Estimated from recorded tokens/search/images and the app's price table (src/cost.js); not a provider invoice." },
    confirmed: { paidNgn: round(confirmedPaid, 2), estimatedNgn: round(confirmedEst, 2), payments: confirmedList.length, basis: "Administrator-recorded provider payments whose recorded time falls in this range; may cover a different billing period." },
    recentPayments: safe(() => payments().slice(0, 12).map((p) => ({ at: p.at || null, provider: p.provider || "", paidNgn: p.paidNgn ?? null, estimatedNgn: p.ngn ?? null, varianceNgn: p.varianceNgn ?? null, invoiceDate: p.invoiceDate || "", reference: p.reference || "" })), []),
    unpricedCalls: unpriced,
  };

  // Projects, storage, PHP usage, audit events.
  const projectsRow = safe(() => db.get("SELECT COUNT(*) AS projects, COUNT(DISTINCT user_id) AS owners, COALESCE(SUM(file_count),0) AS files, COALESCE(SUM(bytes),0) AS bytes FROM projects"), { projects: 0, owners: 0, files: 0, bytes: 0 });
  const versionsRow = safe(() => db.get("SELECT COUNT(*) AS versions, COALESCE(SUM(LENGTH(snapshot)),0) AS historyBytes FROM project_versions"), { versions: 0, historyBytes: 0 });
  const phpProjects = safe(() => db.get("SELECT COUNT(DISTINCT project_id) AS n FROM project_files WHERE lower(path) LIKE '%.php' OR lower(path) LIKE '%.phtml'").n, 0);
  const libraryRow = safe(() => db.get("SELECT COUNT(*) AS files, COALESCE(SUM(size),0) AS bytes, COALESCE(SUM(CASE WHEN extraction_json LIKE '%\"status\":\"extracted\"%' THEN 1 ELSE 0 END),0) AS extracted, COALESCE(SUM(CASE WHEN extraction_json LIKE '%\"status\":\"failed\"%' THEN 1 ELSE 0 END),0) AS extractionFailed, COALESCE(SUM(CASE WHEN extraction_json LIKE '%\"status\":\"needs_ai\"%' THEN 1 ELSE 0 END),0) AS needsAi, COALESCE(SUM(CASE WHEN extraction_json LIKE '%\"status\":\"pending\"%' THEN 1 ELSE 0 END),0) AS pending FROM project_library_items"), { files: 0, bytes: 0, extracted: 0, extractionFailed: 0, needsAi: 0, pending: 0 });
  const libraryVersions = safe(() => db.get("SELECT COUNT(*) AS n, COALESCE(SUM(size),0) AS bytes FROM project_library_versions"), { n: 0, bytes: 0 });
  const workflowStatuses = safe(() => db.all("SELECT status, COUNT(*) AS n FROM workflow_runs GROUP BY status"), []);
  const workflowTotal = workflowStatuses.reduce((n, r) => n + Number(r.n || 0), 0);
  const agentRunRows = safe(() => db.all("SELECT agent_id, status, COUNT(*) AS n FROM agent_runs GROUP BY agent_id, status"), []);
  const taskStateRows = safe(() => db.all("SELECT state, COUNT(*) AS n FROM project_tasks GROUP BY state"), []);
  const audit = safe(() => db.all("SELECT action, COUNT(*) AS n FROM project_audit WHERE created_at>=? AND created_at<? GROUP BY action", range.sinceIso, range.untilIso), []);
  const auditCounts = Object.fromEntries(audit.map((a) => [a.action, a.n]));
  const sumAudit = (pred) => Object.entries(auditCounts).filter(([k]) => pred(k)).reduce((n, [, v]) => n + v, 0);
  const adminLog = safe(() => db.get("SELECT COUNT(*) AS n FROM admin_log WHERE created_at>=? AND created_at<?", range.sinceIso, range.untilIso)?.n || 0, 0);
  const blocked = safe(() => db.get("SELECT COALESCE(SUM(blocked),0) AS n FROM chat_daily WHERE day>=? AND day<=?", range.from, range.to)?.n || 0, 0);

  // Work/coding task activity.
  const workDaily = safe(() => db.get("SELECT COALESCE(SUM(runs),0) AS runs, COALESCE(SUM(tasks),0) AS tasks, COALESCE(SUM(tool),0) AS tool, COALESCE(SUM(plugin),0) AS plugin, COALESCE(SUM(free),0) AS free, COALESCE(SUM(ai),0) AS ai, COALESCE(SUM(ai_calls),0) AS aiCalls, COALESCE(SUM(saved),0) AS saved FROM work_daily WHERE day>=? AND day<=?", range.from, range.to), { runs: 0, tasks: 0, tool: 0, plugin: 0, free: 0, ai: 0, aiCalls: 0, saved: 0 });
  const routeRows = workRows(range);
  const routeSummary = safe(() => { const by = {}; let done = 0, failedN = 0; for (const r of routeRows) { const b = (by[r.route] ||= { total: 0, done: 0, failed: 0, msSum: 0 }); b.total++; b.msSum += Number(r.ms) || 0; if (r.outcome === "done") { b.done++; done++; } else { b.failed++; failedN++; } } return { total: routeRows.length, done, failed: failedN, routes: Object.entries(by).map(([route, b]) => ({ route, total: b.total, done: b.done, failed: b.failed, avgMs: b.total ? Math.round(b.msSum / b.total) : 0 })).sort((a, b) => b.total - a.total) }; }, { total: 0, done: 0, failed: 0, routes: [] });

  const queueStatuses = safe(() => db.all("SELECT status, COUNT(*) AS n FROM jobs GROUP BY status"), []);
  const credits = {
    wallets: safe(() => db.get("SELECT COUNT(*) AS n, COALESCE(SUM(balance_kobo),0) AS balanceKobo FROM usage_wallets"), { n: 0, balanceKobo: 0 }),
    holds: safe(() => db.get("SELECT COUNT(*) AS n, COALESCE(SUM(amount_kobo),0) AS heldKobo FROM usage_wallet_holds"), { n: 0, heldKobo: 0 }),
  };
  const providerErrors = [...byModel.entries()].map(([k, b]) => ({ model: k, failed: b.failed, calls: b.calls })).filter((x) => x.failed > 0).sort((a, b) => b.failed - a.failed);

  return {
    range: { from: range.from, to: range.to },
    generatedAt: new Date().toISOString(),
    costs,
    ai: {
      calls, failed, input, cachedInput, output, searchRequests, imageCount, usd: round(usd), ngn: round(ngn, 2), unpriced,
      byProvider: bucketsOut(byProvider, "provider"), byModel: bucketsOut(byModel, "model"), byFeature: bucketsOut(byFeature, "feature"),
      byOrganization: orgRows, topUsers, providerErrors,
    },
    projects: {
      total: projectsRow.projects, owners: projectsRow.owners, files: projectsRow.files, bytes: projectsRow.bytes,
      versions: versionsRow.versions, historyBytes: versionsRow.historyBytes,
      library: { files: libraryRow.files, bytes: libraryRow.bytes, versions: libraryVersions.n, versionBytes: libraryVersions.bytes, extracted: libraryRow.extracted, extractionFailed: libraryRow.extractionFailed, needsAi: libraryRow.needsAi, pending: libraryRow.pending },
      uploads: sumAudit((k) => k === "project.import" || k === "project.create" || k === "library.upload" || k === "library.import"),
      downloads: sumAudit((k) => k === "project.export" || k === "library.export"),
      uploadFailures: sumAudit((k) => /import\.failed/.test(k) || /\.failed$/.test(k) && k.startsWith("library.")),
      downloadFailures: sumAudit((k) => /export\.failed/.test(k)),
      auditActions: auditCounts,
    },
    work: { ...workDaily, routes: routeSummary },
    php: { projectsWithPhp: phpProjects, aiCalls: rows.filter((r) => /(^|-)coding/.test(r.purpose)).reduce((n, r) => n + r.calls, 0) },
    observability: {
      queue: Object.fromEntries(queueStatuses.map((s) => [s.status || "unknown", s.n])),
      credits: { wallets: credits.wallets.n, balanceNgn: round((credits.wallets.balanceKobo || 0) / 100, 2), activeHolds: credits.holds.n, heldNgn: round((credits.holds.heldKobo || 0) / 100, 2) },
      security: {
        deniedProjectAccess: sumAudit((k) => k === "project.denied"),
        failedProjectOperations: sumAudit((k) => /failed/.test(k)),
        blockedChatMessages: blocked,
        adminActions: adminLog,
      },
      workflows: {
        total: workflowTotal,
        byStatus: Object.fromEntries(workflowStatuses.map((r) => [r.status || "unknown", Number(r.n) || 0])),
        failed: workflowStatuses.filter((r) => r.status === "failed").reduce((n, r) => n + Number(r.n || 0), 0),
        waitingApproval: workflowStatuses.filter((r) => r.status === "waiting_approval").reduce((n, r) => n + Number(r.n || 0), 0),
      },
      agentRuns: {
        total: agentRunRows.reduce((n, r) => n + Number(r.n || 0), 0),
        byStatus: Object.fromEntries(Object.entries(agentRunRows.reduce((acc, r) => { acc[r.status || "unknown"] = (acc[r.status || "unknown"] || 0) + Number(r.n || 0); return acc; }, {}))),
        byAgent: Object.values(agentRunRows.reduce((acc, r) => { const k = r.agent_id || "unknown"; const b = (acc[k] ||= { agent: k, total: 0, failed: 0 }); b.total += Number(r.n || 0); if (r.status === "failed") b.failed += Number(r.n || 0); return acc; }, {})).sort((a, b) => b.total - a.total),
        tasksByState: Object.fromEntries(taskStateRows.map((r) => [r.state || "unknown", Number(r.n) || 0])),
      },
    },
  };
}