// v4.0 Simrah: look before installing. What a GitHub project offers, judged against what Simrah can already do —
// from metadata only. It reads the repository info, the file tree, and (when small) simrah-plugin.json; it never
// downloads the whole project, never runs anything, and never installs: a discovered skill is not trusted, an
// administrator still installs and enables it through the existing plugin workflow.
import { parseGithubSpec, PluginError } from "./plugins.js";
import { buildCatalogue } from "./catalogue.js";

const MAX_META = 2 * 1024 * 1024, MAX_TREE = 8 * 1024 * 1024, MAX_MANIFEST = 200_000;
const HOSTS = new Set(["api.github.com", "raw.githubusercontent.com"]);
const STALE_DAYS = 180;
const STOP = new Set(["about", "which", "their", "there", "these", "those", "using", "where", "while", "should", "would", "could", "with", "other", "after", "before", "files", "needs", "helps", "great", "being", "skill", "skills", "plugin", "plugins", "agent", "agents", "code", "guide", "guide"]);

const tokens = (s) => [...new Set(String(s || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !STOP.has(w)))];
/** Overlap of two token sets over the smaller one: 1 when every meaningful word of one appears in the other. */
const overlap = (a, b) => { if (!a.length || !b.length) return 0; const set = new Set(b); return a.filter((w) => set.has(w)).length / Math.min(a.length, b.length); };

async function request(fetchImpl, url, maxBytes, accept) {
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    let u = url;
    for (let hop = 0; hop < 4; hop++) {
      const parsed = new URL(u);
      if (parsed.protocol !== "https:" || !HOSTS.has(parsed.hostname)) throw new PluginError("Discovery may only read GitHub's own APIs.", 502);
      const res = await fetchImpl(u, { signal: ctrl.signal, redirect: "manual", headers: { "user-agent": "simrah-skill-discovery", accept } });
      if (res.status >= 300 && res.status < 400 && res.headers?.get?.("location")) { u = new URL(res.headers.get("location"), u).toString(); continue; }
      if (!res.ok) throw new PluginError(res.status === 404 ? "That GitHub project or version was not found." : `GitHub answered ${res.status} while reading the project.`, res.status === 404 ? 404 : 502);
      const len = Number(res.headers?.get?.("content-length") || 0);
      if (len > maxBytes) throw new PluginError("A GitHub answer is larger than Simrah's discovery limit.");
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > maxBytes) throw new PluginError("A GitHub answer is larger than Simrah's discovery limit.");
      return buf;
    }
    throw new PluginError("GitHub redirected discovery too many times.", 502);
  } catch (e) {
    if (e instanceof PluginError) throw e;
    throw new PluginError(ctrl.signal.aborted ? "GitHub took too long to answer during discovery." : "I couldn't reach GitHub just now.", 502);
  } finally { clearTimeout(timer); }
}
const getJson = async (fetchImpl, url, maxBytes = MAX_META) => JSON.parse((await request(fetchImpl, url, maxBytes, "application/vnd.github+json")).toString("utf8"));

const SKILL_PATH = /(?:^|\/)(?:SKILL\.md|commands\/[^/]+\.md|(?:\.agents\/)?agents\/[^/]+\.md|simrah-plugin\.json)$/i;
const CODE_PATH = /\.(?:mjs|js|cjs)$/i;
const SKIP_PATH = /(^|\/)(?:node_modules|\.git|\.github|tests?|examples?|fixtures)\//i;
const nameOfPath = (p) => { const parts = p.split("/"), last = parts[parts.length - 1]; return last === "SKILL.md" && parts.length >= 2 ? parts[parts.length - 2] : last.replace(/\.(?:md|json)$/i, ""); };

/** What this task's own words mean for duplicates: compare candidate skills against the catalogue's labels/descriptions. */
export function findDuplicates(skillTokens, catalogue = []) {
  const out = [];
  for (const entry of catalogue) {
    const s = overlap(skillTokens, tokens(`${entry.label} ${entry.description} ${(entry.keywords || []).join(" ")}`));
    if (s >= 0.6) out.push({ id: entry.id, kind: entry.kind, label: entry.label, score: Math.round(s * 100) / 100 });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 3);
}

/**
 * A report on a GitHub project, from metadata alone. → { repo, ref, stars, updated, stale, licence, archived,
 * version, manifestFound, skills, codeFiles, risk ("playbook"|"executable"), networkDeclared, duplicates,
 * warnings, verdict }. `catalogue` defaults to Simrah's own built capabilities.
 */
export async function evaluateSource(spec, { fetchImpl = globalThis.fetch, catalogue } = {}) {
  const g = parseGithubSpec(spec);
  const meta = await getJson(fetchImpl, `https://api.github.com/repos/${g.owner}/${g.repo}`);
  const ref = g.ref || String(meta.default_branch || "HEAD");
  const commit = await getJson(fetchImpl, `https://api.github.com/repos/${g.owner}/${g.repo}/commits/${encodeURIComponent(ref)}`);
  const sha = /^[a-f\d]{40}$/i.test(String(commit.sha || "")) ? commit.sha : "";
  if (!sha) throw new PluginError("GitHub did not return a valid commit for that version.", 502);
  const tree = await getJson(fetchImpl, `https://api.github.com/repos/${g.owner}/${g.repo}/git/trees/${sha}?recursive=1`, MAX_TREE);
  const paths = Array.isArray(tree.tree) ? tree.tree.filter((x) => x.type === "blob").map((x) => String(x.path)) : [];
  const truncated = !!tree.truncated;

  const manifestPath = paths.find((p) => /(^|\/)simrah-plugin\.json$/i.test(p));
  const skillPaths = paths.filter((p) => SKILL_PATH.test(p) && !/(^|\/)simrah-plugin\.json$/i.test(p) && !SKIP_PATH.test(p));
  const codePaths = paths.filter((p) => CODE_PATH.test(p) && !SKIP_PATH.test(p));

  // The manifest is small and decides how risky this project is: tools declared there are the only executable part.
  // If a manifest exists but cannot be read, fail closed: it is treated as executable and needs review.
  let declared = null, manifestUnreadable = false;
  if (manifestPath) {
    try {
      const j = JSON.parse((await request(fetchImpl, `https://raw.githubusercontent.com/${g.owner}/${g.repo}/${sha}/${manifestPath}`, MAX_MANIFEST, "text/plain")).toString("utf8"));
      if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error("bad manifest");
      declared = { name: String(j.name || j.id || "").slice(0, 80), version: String(j.version || "").slice(0, 30), network: j.network === true, tools: Array.isArray(j.tools) ? j.tools.length : j.tools ? 1 : 0, playbooks: Array.isArray(j.playbooks) ? j.playbooks.length : 0 };
    } catch { declared = null; manifestUnreadable = true; }
  }

  const pushedAt = String(meta.pushed_at || "");
  const ageDays = pushedAt ? Math.floor((Date.now() - Date.parse(pushedAt)) / 86_400_000) : NaN;
  const stale = Number.isFinite(ageDays) && ageDays > STALE_DAYS;
  const archived = !!meta.archived;
  const licence = String(meta.license?.spdx_id || (meta.license ? "" : "") || "NONE");
  const risk = manifestUnreadable || (declared && declared.tools > 0) ? "executable" : "playbook";

  const dupPool = catalogue || buildCatalogue();
  const duplicates = findDuplicates(tokens([declared?.name, ...skillPaths.map(nameOfPath)].join(" ")), dupPool);

  const warnings = [];
  if (archived) warnings.push("The repository is archived and no longer maintained.");
  if (stale) warnings.push(`Last pushed ${ageDays} days ago — older than ${STALE_DAYS} days.`);
  if (licence === "NONE") warnings.push("No licence file was found.");
  if (declared?.network) warnings.push("It declares it needs the network, which the server cannot block on Node 22.");
  if (manifestUnreadable) warnings.push("Its simrah-plugin.json could not be read, so it is treated as executable code and needs review.");
  if (truncated) warnings.push("GitHub returned an incomplete file list; the counts may be low.");
  if (risk === "executable") warnings.push("It declares executable tools. Installation keeps them switched off until an administrator reviews and enables them.");
  if (duplicates.length) warnings.push(`Similar capabilities already exist in Simrah (${duplicates.map((d) => d.label).join(", ")}).`);

  const verdict = archived ? "avoid" : risk === "executable" ? "requires-code-review" : duplicates.length ? "review-duplicate" : "safe-to-review";
  return {
    repo: `${g.owner}/${g.repo}`, ref, sha, stars: Number(meta.stargazers_count) || 0, updated: pushedAt.slice(0, 10), stale, archived,
    licence: licence === "NONE" ? "" : licence, version: declared?.version || "", manifestFound: !!manifestPath,
    skills: skillPaths.length, codeFiles: codePaths.length, risk, networkDeclared: !!declared?.network,
    duplicates, warnings, verdict,
    note: "Nothing was installed or run. Install and enable it in Administration → Work plugins after reviewing this.",
  };
}