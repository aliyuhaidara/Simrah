import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, resolve } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { config } from "./config.js";
import { HttpError } from "./http.js";
import { protect } from "./safeStart.js";
import { readTarball } from "./tarball.js";
import { ALLOWED, inRoot, writeAtomic } from "./routes/devTools.js";

/*
 * v1.42 Administration → Developer → Code: the app's own files, changed from the app. Every save is checked first
 * (JavaScript must parse, JSON must be valid), a copy of the old file goes into the history (undo any change), and the
 * safe start record (safeStart.js) means a change that stops the app from starting is put back by itself.
 * Server code (src/, server.js) takes effect after a restart; pages and styles (public/) after Publish, which raises
 * the version so every phone fetches the new files.
 */
const TEXT = new Set([".js", ".mjs", ".cjs", ".json", ".css", ".html", ".md", ".txt", ".svg", ".webmanifest", ".xml", ".csv", ".example", ".yml", ".yaml", ".sql"]);
const SKIP = new Set(["node_modules", "data", "tmp", ".git"]);
const MAX_TEXT = 2 * 1048576;
const MAX_FILE = 15 * 1048576;
const KEEP = 300;

const histDir = () => resolve(config.dataDir, "code-history");
const logFile = () => resolve(histDir(), "log.json");
const readLog = () => { try { return JSON.parse(readFileSync(logFile(), "utf8")); } catch { return []; } };
const changedSinceStart = new Set(); // what needs a restart (or Publish) to take effect

export const isText = (rel) => TEXT.has(extname(rel).toLowerCase()) || /(^|\/)(README|CHANGELOG|LICENSE)[^/]*$/.test(rel);
export function checkPath(rel) {
  const p = String(rel || "").replace(/^\/+/, "").trim();
  if (!p || p.split("/").some((s) => !s || s === "." || s === "..")) throw new HttpError(400, "Choose a file.");
  if (!ALLOWED.test(p)) throw new HttpError(400, "Files here are the app's code: public/, src/, tools/, vendor/, server.js, package.json and the notes.");
  return p;
}

/** Every file of the app, with size and kind. */
export function tree() {
  const out = [];
  const walk = (dir, rel) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP.has(e.name) || e.name.startsWith(".")) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(resolve(dir, e.name), r);
      else if (e.isFile() && ALLOWED.test(r)) out.push({ path: r, size: statSync(resolve(dir, e.name)).size, text: isText(r) });
    }
  };
  walk(config.root, "");
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

export function readCode(rel) {
  const p = checkPath(rel);
  const file = inRoot(p);
  if (!existsSync(file)) throw new HttpError(404, "That file isn't there.");
  const size = statSync(file).size;
  if (!isText(p) || size > MAX_TEXT) return { path: p, size, text: null };
  return { path: p, size, text: readFileSync(file, "utf8") };
}

/** Parses JavaScript (as a module) and JSON before they are saved. Returns an error message, or "". */
export function syntaxError(rel, text) {
  const ext = extname(rel).toLowerCase();
  if (ext === ".json" || ext === ".webmanifest") { try { JSON.parse(text); return ""; } catch (e) { return `JSON: ${e.message}`; } }
  if (![".js", ".mjs", ".cjs"].includes(ext)) return "";
  const dir = resolve(tmpdir(), `simrah-check-${process.pid}`);
  mkdirSync(dir, { recursive: true });
  // sw.js and classic scripts are checked as scripts; everything else in the app is a module.
  const file = resolve(dir, `check${rel === "public/sw.js" || ext === ".cjs" ? ".cjs" : ".mjs"}`);
  writeFileSync(file, text);
  const r = spawnSync(process.execPath, ["--check", file], { encoding: "utf8", timeout: 20_000 });
  rmSync(file, { force: true });
  if (r.status === 0) return "";
  const msg = (r.stderr || r.error?.message || "It couldn't be checked.").split("\n").filter((l) => l.trim() && !/^\s+at |^Node\.js v/.test(l));
  return msg.join("\n").replaceAll(file, rel).slice(0, 800);
}

function record({ rel, action, by, before, note = "" }) {
  mkdirSync(resolve(histDir(), "blobs"), { recursive: true });
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  if (before !== null) writeFileSync(resolve(histDir(), "blobs", `${id}.gz`), gzipSync(before));
  const log = [...readLog(), { id, at: new Date().toISOString(), by, path: rel, action, had: before !== null, note: String(note).slice(0, 200) }];
  for (const old of log.slice(0, Math.max(0, log.length - KEEP))) rmSync(resolve(histDir(), "blobs", `${old.id}.gz`), { force: true });
  writeAtomic(logFile(), JSON.stringify(log.slice(-KEEP)));
  return id;
}

/** Saves a file (new or changed). `data` is text or a Buffer. */
export function saveCode(rel, data, { by = "", action, note = "" } = {}) {
  const p = checkPath(rel);
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data), "utf8");
  if (buf.length > MAX_FILE) throw new HttpError(413, "That file is too large (limit 15 MB).");
  if (isText(p)) {
    const bad = syntaxError(p, buf.toString("utf8"));
    if (bad) throw new HttpError(400, `Not saved: there's a mistake in the code.\n${bad}`);
  }
  const file = inRoot(p);
  const before = existsSync(file) ? readFileSync(file) : null;
  if (before?.equals(buf)) return { path: p, unchanged: true };
  protect(config.dataDir, p, { label: `Code: ${p}` });
  const id = record({ rel: p, action: action || (before ? "edit" : "create"), by, before, note });
  writeAtomic(file, buf);
  changedSinceStart.add(p);
  return { path: p, id };
}

export function deleteCode(rel, { by = "" } = {}) {
  const p = checkPath(rel);
  if (["server.js", "package.json", "src/app.js", "src/config.js", "src/db.js", "src/routes.js", "src/safeStart.js", "src/preload.js", "src/secretBox.js"].includes(p)) throw new HttpError(400, "The app can't run without that file, so it can't be deleted. Change it instead.");
  const file = inRoot(p);
  if (!existsSync(file)) throw new HttpError(404, "That file isn't there.");
  protect(config.dataDir, p, { label: `Code: deleted ${p}` });
  record({ rel: p, action: "delete", by, before: readFileSync(file) });
  rmSync(file, { force: true });
  changedSinceStart.add(p);
  return { path: p };
}

export const history = (rel = "") => readLog().filter((h) => !rel || h.path === rel).reverse().slice(0, 100);

/** Puts a file back as it was before that change (and records that too, so an undo can be undone). */
export function undoChange(id, { by = "" } = {}) {
  const h = readLog().find((x) => x.id === id);
  if (!h) throw new HttpError(404, "That change isn't in the history any more.");
  if (!h.had) return { ...deleteCode(h.path, { by }), undone: id };
  const blob = resolve(histDir(), "blobs", `${id}.gz`);
  if (!existsSync(blob)) throw new HttpError(410, "The copy from before that change has been removed.");
  return { ...saveCode(h.path, gunzipSync(readFileSync(blob)), { by, action: "undo", note: `undid a change from ${h.at.slice(0, 16).replace("T", " ")}` }), undone: id };
}
/** The file as it was before a change, for comparing. */
export function before(id) {
  const h = readLog().find((x) => x.id === id);
  if (!h) throw new HttpError(404, "That change isn't in the history any more.");
  if (!h.had) return { path: h.path, text: "" };
  return { path: h.path, text: gunzipSync(readFileSync(resolve(histDir(), "blobs", `${id}.gz`))).toString("utf8") };
}

export function pendingChanges() {
  const list = [...changedSinceStart];
  return { server: list.filter((p) => !p.startsWith("public/") && !/\.md$/.test(p)), pages: list.filter((p) => p.startsWith("public/")) };
}

/** Raises the patch version (1.42.0 → 1.42.1) and notes the change in CHANGELOG.md, so phones fetch the new files. */
export function bumpVersion(note, { by = "" } = {}) {
  const pkg = JSON.parse(readFileSync(resolve(config.root, "package.json"), "utf8"));
  const [a, b, c] = String(pkg.version).split(".").map((n) => Number.parseInt(n, 10) || 0);
  const next = `${a}.${b}.${c + 1}`;
  const files = [...changedSinceStart];
  saveCode("package.json", JSON.stringify({ ...pkg, version: next }, null, 2) + "\n", { by, action: "publish", note: `version ${next}` });
  const log = existsSync(resolve(config.root, "CHANGELOG.md")) ? readFileSync(resolve(config.root, "CHANGELOG.md"), "utf8") : "# Changelog\n";
  const entry = `## ${next} — Changes made in the app\n- ${String(note || "Changes made in Administration → Developer → Code.").replace(/\n+/g, " ").slice(0, 500)}${files.length ? `\n- Files: ${files.filter((f) => f !== "package.json").join(", ").slice(0, 1500)}` : ""}\n\n`;
  saveCode("CHANGELOG.md", log.replace(/^(# Changelog\s*\n)?/, (m) => (m || "# Changelog\n") + "\n" + entry).replace(/\n{3,}/g, "\n\n"), { by, action: "publish" });
  return next;
}

/* ---------- packages from npm ---------- */

const pkgJson = () => JSON.parse(readFileSync(resolve(config.root, "package.json"), "utf8"));
const NPM_NAME = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/;

export function packages() {
  const deps = pkgJson().dependencies || {};
  const installed = (name) => { try { return JSON.parse(readFileSync(resolve(config.root, "node_modules", name, "package.json"), "utf8")).version; } catch { return null; } };
  return { npm: !!npmCli(), list: Object.entries(deps).map(([name, want]) => ({ name, want, installed: installed(name) })) };
}
function npmCli() {
  const bin = dirname(process.execPath);
  for (const c of [resolve(bin, "../lib/node_modules/npm/bin/npm-cli.js"), resolve(bin, "node_modules/npm/bin/npm-cli.js"), "/usr/lib/node_modules/npm/bin/npm-cli.js", "/usr/local/lib/node_modules/npm/bin/npm-cli.js"]) if (existsSync(c)) return c;
  return null;
}
function run(args) {
  return new Promise((ok, fail) => {
    const p = spawn(process.execPath, [npmCli(), ...args, "--no-audit", "--no-fund", "--omit=dev"], { cwd: config.root, env: { ...process.env, npm_config_update_notifier: "false" } });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    const timer = setTimeout(() => p.kill(), 5 * 60_000);
    p.on("close", (code) => { clearTimeout(timer); code === 0 ? ok(out.slice(-3000)) : fail(new HttpError(502, `npm stopped with an error:\n${out.slice(-1500)}`)); });
    p.on("error", (e) => { clearTimeout(timer); fail(new HttpError(502, e.message)); });
  });
}
/** Without npm on the server: fetches a package with no dependencies of its own straight from the npm registry. */
async function fetchPackage(name, version) {
  const reg = `https://registry.npmjs.org/${name.replace("/", "%2f")}`;
  const meta = await (await fetch(reg, { signal: AbortSignal.timeout(30_000) })).json();
  const v = version && meta.versions?.[version] ? version : meta["dist-tags"]?.latest;
  const info = meta.versions?.[v];
  if (!info) throw new HttpError(404, `npm has no package called ${name}${version ? ` version ${version}` : ""}.`);
  if (Object.keys(info.dependencies || {}).length) throw new HttpError(400, `${name} needs other packages too (${Object.keys(info.dependencies).slice(0, 6).join(", ")}), and this server has no npm to fetch them. Add each of them first, or install npm.`);
  const tgz = Buffer.from(await (await fetch(info.dist.tarball, { signal: AbortSignal.timeout(60_000) })).arrayBuffer());
  const dir = resolve(config.root, "node_modules", name);
  rmSync(dir, { recursive: true, force: true });
  for (const e of readTarball(tgz)) {
    if (e.type !== "file") continue;
    const rel = e.path.replace(/^[^/]+\//, "");
    if (!rel || rel.split("/").includes("..")) continue;
    mkdirSync(dirname(resolve(dir, rel)), { recursive: true });
    writeFileSync(resolve(dir, rel), e.data);
  }
  const pkg = pkgJson();
  saveCode("package.json", JSON.stringify({ ...pkg, dependencies: { ...(pkg.dependencies || {}), [name]: `^${v}` } }, null, 2) + "\n", { action: "package", note: `added ${name}@${v}` });
  return `${name}@${v} added.`;
}

export async function addPackage(spec, { by = "" } = {}) {
  const m = /^((?:@[^/@]+\/)?[^@\s]+)(?:@([\w.^~<>=*-]+))?$/.exec(String(spec || "").trim());
  if (!m || !NPM_NAME.test(m[1])) throw new HttpError(400, "Type a package name from npmjs.com, for example dayjs or dayjs@1.11.13.");
  protect(config.dataDir, "package.json", { label: `Package: ${m[1]}` });
  if (npmCli()) { const out = await run(["install", spec.trim(), "--save"]); changedSinceStart.add("package.json"); record({ rel: "package.json", action: "package", by, before: null, note: `added ${spec}` }); return out; }
  const out = await fetchPackage(m[1], m[2]);
  changedSinceStart.add("package.json");
  return out;
}
export async function removePackage(name, { by = "" } = {}) {
  if (!NPM_NAME.test(name)) throw new HttpError(400, "Choose a package.");
  protect(config.dataDir, "package.json", { label: `Package removed: ${name}` });
  if (npmCli()) { const out = await run(["uninstall", name, "--save"]); changedSinceStart.add("package.json"); return out; }
  const pkg = pkgJson();
  const deps = { ...(pkg.dependencies || {}) };
  delete deps[name];
  saveCode("package.json", JSON.stringify({ ...pkg, dependencies: deps }, null, 2) + "\n", { by, action: "package", note: `removed ${name}` });
  rmSync(resolve(config.root, "node_modules", name), { recursive: true, force: true });
  return `${name} removed.`;
}
