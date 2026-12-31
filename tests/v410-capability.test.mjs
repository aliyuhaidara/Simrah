// v4.0 Milestones 1–4: the route measurement log, the capability catalogue and skill discovery evaluation.
// Pure parts tested directly; discovery runs against a fake GitHub so no network is touched.
import { test } from "node:test";
import assert from "node:assert/strict";
import { routeRows, summarise } from "../src/work/routelog.js";
import { buildCatalogue } from "../src/work/catalogue.js";
import { evaluateSource, findDuplicates } from "../src/work/discovery.js";
import { itemOf, sameJob, queueJobs } from "../public/js/chat/pending.js";

/* ---------- route log (M1/M4) ---------- */
test("routeRows keeps finished tasks only, with route, outcome and time", () => {
  const rows = routeRows([
    { via: "tool", status: "done", ms: 12.4 },
    { via: "ai", status: "error", ms: 900 },
    { via: "plugin", status: "waiting" },
    { status: "done" },
    null,
  ], { userId: "u1", day: "2026-12-31" });
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { day: "2026-12-31", userId: "u1", route: "tool", outcome: "done", ms: 12 });
  assert.equal(rows[1].outcome, "error");
});

test("summarise counts per route and flags failing or slow ones honestly", () => {
  const rows = [
    ...Array.from({ length: 10 }, () => ({ route: "tool", outcome: "done", ms: 5 })),
    ...Array.from({ length: 4 }, () => ({ route: "plugin", outcome: "error", ms: 30 })),
    { route: "ai", outcome: "done", ms: 70_000 },
    { route: "ai", outcome: "done", ms: 70_000 },
  ];
  const s = summarise(rows);
  assert.equal(s.total, 16); assert.equal(s.done, 12); assert.equal(s.failed, 4);
  const byRoute = Object.fromEntries(s.routes.map((r) => [r.route, r]));
  assert.equal(byRoute.tool.total, 10); assert.equal(byRoute.plugin.failed, 4);
  const issues = s.recommendations.map((r) => `${r.route}:${r.issue}`);
  assert.ok(issues.some((i) => i.startsWith("plugin:failed")), "a route failing 4/4 should be flagged");
  assert.ok(issues.some((i) => i.startsWith("ai:averages")), "a minute-per-task route should be flagged as slow");
  assert.ok(!issues.some((i) => i.startsWith("tool:")), "the healthy route stays quiet");
});

test("summarise suggests coverage only on real AI-heavy volume", () => {
  const done = Array.from({ length: 20 }, () => ({ route: "ai", outcome: "done", ms: 100 }));
  assert.ok(summarise(done).recommendations.some((r) => r.route === "coverage"));
  const few = Array.from({ length: 5 }, () => ({ route: "ai", outcome: "done", ms: 100 }));
  assert.ok(!summarise(few).recommendations.some((r) => r.route === "coverage"));
});

/* ---------- capability catalogue (M2) ---------- */
const stubPlugins = { list: () => [{
  id: "demo", name: "Demo", enabled: true, scope: { chat: true, work: true }, network: false,
  tools: [{ id: "ship", label: "Ship rates", description: "Delivery cost by weight", keywords: ["delivery"] }],
  playbooks: [{ id: "quotes", name: "Quote writing", description: "How to write quotes", keywords: ["quote"] }],
}] };

test("the catalogue sees built-ins, plugin tools, skills, free sources and the last-resort AI", () => {
  const cat = buildCatalogue({ plugins: stubPlugins });
  const kinds = new Set(cat.map((c) => c.kind));
  for (const k of ["builtin", "plugin-tool", "skill", "free-source", "document", "starter", "coding-agent", "pocket", "ai"]) assert.ok(kinds.has(k), `missing ${k}`);
  assert.ok(cat.some((c) => c.id === "calc" && c.kind === "builtin" && c.offline && c.cost === "free"));
  const ship = cat.find((c) => c.id === "plugin:demo.ship");
  assert.equal(ship.status, "active"); assert.equal(ship.network, false);
  assert.equal(cat.find((c) => c.id === "skill:demo.quotes").status, "active");
  assert.equal(cat.find((c) => c.id === "ai").status, "last-resort");
  // every entry carries the metadata routing needs
  for (const c of cat) for (const f of ["id", "kind", "label", "offline", "network", "cost", "status"]) assert.ok(f in c, `${c.id} lacks ${f}`);
});

test("disabled and chat-only plugins show their real status; a broken store changes nothing", () => {
  const off = buildCatalogue({ plugins: { list: () => [{ id: "x", enabled: false, scope: { chat: true, work: true }, tools: [{ id: "t", label: "T", description: "d" }], playbooks: [] }] } });
  assert.equal(off.find((c) => c.id === "plugin:x.t").status, "disabled");
  const chatOnly = buildCatalogue({ plugins: { list: () => [{ id: "y", enabled: true, scope: { chat: true, work: false }, tools: [], playbooks: [{ id: "p", name: "P", description: "d" }] }] } });
  assert.equal(chatOnly.find((c) => c.id === "skill:y.p").status, "chat-only");
  const none = buildCatalogue();
  assert.ok(none.length > 20 && !none.some((c) => c.kind === "plugin-tool"));
  const bad = buildCatalogue({ plugins: { list: () => { throw new Error("no store"); } } });
  assert.ok(bad.some((c) => c.id === "calc"));
});

/* ---------- discovery (M3): fake GitHub, metadata only ---------- */
const json = (o) => Buffer.from(JSON.stringify(o), "utf8");
const reply = (buf, url) => ({ ok: true, status: 200, url, headers: { get: () => null }, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) });
const SHA = "a".repeat(40);
const githubFor = ({ tree, manifest, meta = {}, fetched = [] }) => async (url) => {
  fetched.push(url);
  if (/\/repos\/[^/]+\/[^/]+\/commits\//.test(url)) return reply(json({ sha: SHA }), url);
  if (/\/git\/trees\//.test(url)) return reply(json(tree), url);
  if (/raw\.githubusercontent\.com/.test(url)) return manifest ? reply(json(manifest), url) : Promise.reject(new Error("no manifest"));
  if (/api\.github\.com\/repos\/[^/]+\/[^/]+$/.test(url)) return reply(json({ stargazers_count: 42, pushed_at: meta.pushedAt || "2026-12-01T00:00:00Z", license: meta.noLicense ? null : { spdx_id: "MIT" }, archived: !!meta.archived, default_branch: "main", ...meta }), url);
  throw new Error(`unexpected URL ${url}`);
};
const treeOf = (paths) => ({ sha: SHA, truncated: false, tree: paths.map((p) => ({ type: "blob", path: p })) });

test("a Markdown-only project is a playbook: safe to review, nothing executed or downloaded whole", async () => {
  const fetched = [];
  const r = await evaluateSource("someone/notes-skills", {
    fetchImpl: githubFor({ tree: treeOf(["skills/homework/SKILL.md", "README.md"]), fetched }),
    catalogue: [],
  });
  assert.equal(r.risk, "playbook"); assert.equal(r.skills, 1); assert.equal(r.verdict, "safe-to-review");
  assert.equal(r.stars, 42); assert.equal(r.licence, "MIT");
  assert.ok(!fetched.some((u) => u.includes("codeload") || u.includes(".tar.gz")), "discovery must not download the archive");
});

test("declared tools make it executable code: flagged for review, install stays disabled-by-default advice", async () => {
  const r = await evaluateSource("owner/repo@v1", {
    fetchImpl: githubFor({
      tree: treeOf(["simrah-plugin.json", "tools/run.mjs", "skills/x/SKILL.md"]),
      manifest: { id: "rates", name: "Rates", version: "1.2.0", network: true, tools: [{ id: "ship" }], playbooks: [] },
      fetched: [],
    }),
    catalogue: [],
  });
  assert.equal(r.risk, "executable"); assert.equal(r.version, "1.2.0"); assert.equal(r.networkDeclared, true);
  assert.equal(r.verdict, "requires-code-review");
  assert.ok(r.warnings.some((w) => /network/i.test(w)));
});

test("archived projects are avoided; stale pushes and missing licences warn", async () => {
  const old = await evaluateSource("o/a", { fetchImpl: githubFor({ tree: treeOf(["SKILL.md"]), meta: { pushedAt: "2025-01-01T00:00:00Z", archived: true } }), catalogue: [] });
  assert.equal(old.verdict, "avoid"); assert.ok(old.warnings.some((w) => /archived|Last pushed/.test(w)));
  const bare = await evaluateSource("o/b", { fetchImpl: githubFor({ tree: treeOf(["SKILL.md"]), meta: { noLicense: true, pushedAt: new Date().toISOString() } }), catalogue: [] });
  assert.ok(bare.warnings.some((w) => /licence/i.test(w)));
});

test("duplicates are judged against Simrah's own capabilities", async () => {
  const cat = buildCatalogue();
  const hits = findDuplicates(tokensOf("Percentages VAT discounts calculator"), cat);
  assert.ok(hits.length && hits[0].score >= 0.6, "percent/calc wording should match a builtin");
  assert.ok(!findDuplicates(tokensOf("Zulu drum ensemble booking"), cat).length, "an unrelated skill matches nothing");
  const r = await evaluateSource("o/c", { fetchImpl: githubFor({ tree: treeOf(["skills/calculator/SKILL.md"]) }), catalogue: cat });
  assert.equal(r.verdict, "review-duplicate");
  assert.ok(r.duplicates.length);
});
const tokensOf = (s) => [...new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4))];

test("a bad spec or unreachable GitHub fails closed with a clear message", async () => {
  await assert.rejects(() => evaluateSource("not a repo"), /GitHub project address/);
  await assert.rejects(() => evaluateSource("o/d", { fetchImpl: async () => { throw new Error("offline"); }, catalogue: [] }), /couldn't reach GitHub/);
});

/* ---------- offline job queue (M6): the outbox keeps what the phone could not do ---------- */
test("a waiting job becomes an outbox entry holding the whole original request", () => {
  const it = itemOf("convert 5 km to miles", "Convert 5 km to miles");
  assert.equal(it.method, "POST"); assert.equal(it.path, "/api/chat/work/stream");
  assert.equal(it.body.messages[0].content, "convert 5 km to miles");
  assert.match(it.title, /Simrah job/); assert.ok(it.at && it.id);
});

test("queueJobs never queues the same job twice and keeps everything else", async () => {
  const stored = []; const box = { all: async () => stored, put: async (it) => { stored.push(it); } };
  globalThis.indexedDB ??= {}; globalThis.SimrahOutbox = box;
  try {
    const first = await queueJobs([{ text: "summarise this note", label: "Summarise" }, { text: "what is 15% of 85000" }]);
    assert.equal(first.length, 2); assert.equal(stored.length, 2);
    const again = await queueJobs([{ text: "summarise this note" }, { text: "brand new job" }]);
    assert.deepEqual(again, ["brand new job"], "the same words are not queued twice");
    assert.equal(stored.length, 3);
    assert.ok(sameJob(stored[0], "summarise this note"));
    assert.ok(!sameJob({ ...stored[0], failed: "turned down" }, "summarise this note"), "a turned-down job may be re-queued");
    assert.deepEqual(await queueJobs([]), []);
  } finally { delete globalThis.SimrahOutbox; delete globalThis.indexedDB; }
});

test("queueJobs answers with nothing when the phone has no storage at all", async () => {
  delete globalThis.indexedDB;
  assert.deepEqual(await queueJobs([{ text: "x" }]), []);
});