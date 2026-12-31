// Builds public/js/code/skillPack.js, the coding agent's expert guides, from checkouts of openly licensed projects.
// Use: node tools/build-agent-skills.mjs <folder holding the checkouts, each named after its project>
// The guides are only text: nothing from these projects is run. Their hooks, scripts and settings are left out.
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
const root = process.argv[2], sources = [];
const from = (project, repo, licence, files) => {
  const dir = join(root, project), commit = execFileSync("git", ["-C", dir, "rev-parse", "--short", "HEAD"]).toString().trim();
  sources.push(`${repo}@${commit} (${licence})`);
  const keep = new URL(`../public/vendor/agent-skills/${project}/`, import.meta.url); mkdirSync(keep, { recursive: true });
  for (const f of readdirSync(dir)) if (/^(LICENSE|NOTICE)/i.test(f)) copyFileSync(join(dir, f), new URL(f, keep));
  return files(dir);
};
// lines and code blocks that need the other project's own programs or extra files would only mislead
const NEEDS_FILES = /(references\/|scripts\/|assets\/|<skill>|OPENROUTER|uv pip|pip install|\.ts-|kit workflow|armed gate|scientific-schematics)/i;
// taste-skill also speaks of its own drawing tools; a sentence about those is dropped and the design advice kept
const OWN_TOOLS = /(--[a-z]|\bNode\b|\.(css|js|mjs|html|txt|json)\b|\bdraw(n|s|ing)?\b|\bkit\b|\bfits?\b|named guide|empty slots|Drop conflicts|`menu`|Keep its example|^Choose `site`|\.taste-skill|`example\/`)/i;
const sentences = (text) => text.split("\n").map((l) => l.split(/(?<=\.)\s+/).filter((x) => !OWN_TOOLS.test(x)).join(" ")).join("\n");
const parse = (path, name, { description, clean, advice } = {}) => {
  const raw = readFileSync(path, "utf8"), m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(raw), meta = m ? m[1] : "";
  let desc = /^description:\s*(?:[>|]-?\s*\n((?:[ \t]+.*\n?)+)|"?(.*?)"?$)/m.exec(meta); desc = description || (desc?.[1] || desc?.[2] || "").replace(/\s+/g, " ").trim();
  let body = m ? raw.slice(m[0].length) : raw;
  // the parts that argue with the reader cost tokens and teach nothing new, so they are left out
  body = body.split(/\n(?=## )/).filter((s) => !/^## (Common Rationalizations|When to Use|Installation|Setup|Prerequisites)/i.test(s)).join("\n");
  if (clean) body = body.replace(/^```[\s\S]*?^```[^\n]*$/gm, (b) => (NEEDS_FILES.test(b) || /^```(sh|bash)|\bnode |\bpython /m.test(b) ? "" : b)).split("\n").filter((l) => !NEEDS_FILES.test(l)).join("\n");
  if (advice) body = sentences(body);
  body = body.split("\n").filter((l) => !/Active for the whole session|\/ponytail/.test(l)).join("\n");
  return { name, desc: desc.slice(0, 260), text: body.replace(/\n{3,}/g, "\n\n").trim() };
};
const pack = [
  ...from("agent-skills", "addyosmani/agent-skills", "MIT", (d) => [
    ...readdirSync(join(d, "skills")).filter((n) => n !== "using-agent-skills" && existsSync(join(d, "skills", n, "SKILL.md"))).sort().map((n) => parse(join(d, "skills", n, "SKILL.md"), n)),
    ...["agents", "references"].flatMap((k) => readdirSync(join(d, k)).filter((f) => f.endsWith(".md") && f !== "README.md").sort().map((f) => parse(join(d, k, f), f.slice(0, -3), k === "references" ? { description: `Checklist: ${f.slice(0, -3).replace(/-/g, " ")}` } : {}))),
  ]),
  ...from("ponytail", "DietrichGebert/ponytail", "MIT", (d) => [["ponytail", "minimal-code"], ["ponytail-review", "lean-diff-review"], ["ponytail-audit", "lean-repo-audit"]].map(([s, n]) => parse(join(d, "skills", s, "SKILL.md"), n, { clean: true }))),
  ...from("taste-skill", "Leonxlnx/taste-skill", "MIT", (d) => [
    parse(join(d, "skills/taste-skill/SKILL.md"), "frontend-design-taste", { clean: true, advice: true }),
    parse(join(d, "skills/taste-copywriting/SKILL.md"), "plain-copywriting", { clean: true }),
    parse(join(d, "skills/taste-skill/subskills/data-picture/SKILL.md"), "data-picture-design", { clean: true, advice: true }),
  ]),
  ...from("open-code-review", "alibaba/open-code-review", "Apache-2.0, shortened", (d) => [["ts_js_tsx_jsx", "javascript-typescript"], ["python", "python"], ["sql", "sql"], ["default", "general"]].map(([f, n]) => parse(join(d, "internal/config/rules/rule_docs", f + ".md"), `code-review-rules-${n}`, { description: `Code review checklist for ${n.replace("-", " and ")} files` }))),
  ...from("scientific-agent-skills", "K-Dense-AI/scientific-agent-skills", "MIT", (d) => ["statistical-analysis", "scientific-critical-thinking"].map((n) => parse(join(d, "skills", n, "SKILL.md"), n, { clean: true }))),
];
writeFileSync(new URL("../public/js/code/skillPack.js", import.meta.url), `// Expert guides, shortened, from:\n${sources.map((s) => `//   github.com/${s}`).join("\n")}\n// Licences are kept in /vendor/agent-skills/. Made by tools/build-agent-skills.mjs; do not edit by hand.\nexport const PACK = ${JSON.stringify(pack)};\n`);
console.log(pack.length, "guides"); for (const p of pack.slice(30)) if (!/checklist/.test(p.name)) console.log(p.name, p.text.length, "|", p.desc.slice(0, 80));
