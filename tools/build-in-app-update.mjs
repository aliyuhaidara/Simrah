import { readdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const pkgVersion = JSON.parse(await readFile(resolve(root, "package.json"), "utf8")).version;
const output = resolve(root, `simrah-${pkgVersion}-in-app-update.tar.gz`);
const { readTarball, writeTarball } = await import(pathToFileURL(resolve(root, "src/tarball.js")));
const allowed = /^(public|src|tools|vendor|tests)\/[^\\]+$|^(CHANGELOG\.md|MONETIZATION\.md|README\.md|PLAN\.md|package\.json|server\.js|\.env\.example)$/;
const files = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = resolve(dir, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Refusing link in update: ${file}`);
    if (entry.isDirectory()) { await walk(file); continue; }
    const path = relative(root, file).replaceAll("\\", "/");
    if (file === output) continue;
    if (!allowed.test(path)) throw new Error(`Not allowed by the in-app updater: ${path}`);
    files.push({ path, data: await readFile(file) });
  }
}
for (const dir of ["public", "src", "tools", "vendor", "tests"]) {
  try { await walk(resolve(root, dir)); } catch (e) { if (e.code !== "ENOENT") throw e; }
}
for (const name of ["CHANGELOG.md", "MONETIZATION.md", "README.md", "PLAN.md", "package.json", "server.js", ".env.example"]) {
  try { files.push({ path: name, data: await readFile(resolve(root, name)) }); } catch (e) { if (e.code !== "ENOENT") throw e; }
}
const baseline = new Map();
// Build against the exact installed release when CI supplies a baseline commit. This makes the archive
// a true 3.7.7 → 3.8.0 update instead of repeating earlier 3.7.x updates.
const baseRef = process.env.SIMRAH_UPDATE_BASE?.trim();
const archiveRef = baseRef || "HEAD";
const baselineArchive = execFileSync("git", ["archive", "--format=tar", archiveRef], { cwd: root, maxBuffer: 300 * 1048576 });
const baselineEntries = readTarball(baselineArchive);
for (const entry of baselineEntries) {
  if (entry.type === "file") baseline.set(entry.path.replace(/^\.\//, ""), entry.data);
}
if (!baseRef) {
  for (const v of ["3.7.0", "3.7.1", "3.7.2", "3.7.3", "3.7.4", "3.7.5", "3.7.6"]) {
    const updatePath = resolve(root, `simrah-${v}-in-app-update.tar.gz`);
    try {
      for (const entry of readTarball(await readFile(updatePath)).filter((e) => e.type === "file")) baseline.set(entry.path.replace(/^\\.\\//, ""), entry.data);
    } catch (e) { if (e.code !== "ENOENT") throw e; }
  }
}
const changed = files.filter((f) => !baseline.has(f.path) || !baseline.get(f.path).equals(f.data));
if (!changed.some((f) => f.path === "package.json") || !changed.some((f) => f.path === "CHANGELOG.md")) throw new Error("The release version and changelog must be included in the update.");
const archive = writeTarball(changed), entries = readTarball(archive), packaged = entries.filter((e) => e.type === "file");
if (entries.some((e) => e.type !== "file") || packaged.length !== changed.length || !packaged.some((f) => f.path === "package.json" && JSON.parse(f.data.toString("utf8")).version === pkgVersion)) throw new Error("The update archive did not pass its file and version checks.");
const allow = /^(public|src|tools|vendor|tests)\/[^\\]+$|^(CHANGELOG\.md|MONETIZATION\.md|README\.md|PLAN\.md|package\.json|server\.js|\.env\.example)$/;
if (packaged.some((f) => !allow.test(f.path) || f.path.split("/").some((part) => part === ".."))) throw new Error("The update includes a file the installed app will reject.");
await writeFile(output, archive);
console.log(JSON.stringify({ output, baseline: baseRef || "3.7.6", baselineFiles: baseline.size, files: packaged.length, bytes: archive.length }));
