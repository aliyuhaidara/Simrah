// 3.15 reliability, security and metadata fixes (Phase 1 of the 3.15 directive).
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync } from "node:fs";
import { buildSplit } from "../public/js/work/splitview.js";
import { queueJobs } from "../public/js/chat/pending.js";
import { buildCatalogue } from "../src/work/catalogue.js";
import { evaluateSource } from "../src/work/discovery.js";
import { filesFromTarball, searchGithub, createPluginManager } from "../src/work/plugins.js";
import { writeTarball } from "../src/tarball.js";

/* ---------- split view: stale state, save flushing, file edits ---------- */
function fakeDom() {
  class El {
    constructor(tag) { this.tag = tag; this.children = []; this.parent = null; this.attrs = {}; this.listeners = {}; this.hidden = false; this.value = ""; this.textContent = ""; this.style = {}; this.classList = { add() {}, remove() {}, toggle() {} }; }
    append(...nodes) { for (const n of nodes) { if (n == null || n === false) continue; if (typeof n !== "object") { this.textContent += String(n); continue; } n.parent = this; this.children.push(n); } }
    replaceChildren(...nodes) { this.children = []; this.textContent = ""; this.append(...nodes); }
    addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
    remove() { if (this.parent) { this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; } }
    closest(sel) { const cls = String(sel).replace(/^\./, ""); for (let n = this; n; n = n.parent) if (String(n.attrs?.class || "").split(/\s+/).includes(cls)) return n; return null; }
    focus() {}
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  }
  return (tag, attrs = {}, ...children) => {
    const el = new El(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "onclick" || k === "oninput") el[k] = v;
      else if (k === "hidden") el.hidden = !!v;
      else el.attrs[k] = v;
    }
    for (const c of children.flat(Infinity)) { if (c == null || c === false) continue; if (typeof c === "object") el.append(c); else el.textContent += String(c); }
    if (tag === "textarea") el.value = el.textContent;
    return el;
  };
}
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const walk = (el, out = []) => { out.push(el); for (const c of el.children || []) walk(c, out); return out; };
const byText = (root, text) => walk(root).find((e) => e.tag === "button" && e.textContent.includes(text));
const byTag = (root, tag) => walk(root).find((e) => e.tag === tag);
const richText = (root) => walk(root).filter((e) => e.attrs.class === "rich").map((e) => e.textContent).join("");

test("split view answers persist edits, flush on Done, and reopen the edited text (not stale md)", async () => {
  const h = fakeDom(), docs = [];
  const ctx = { h, icon: () => "", toast: () => {}, rich: (md) => h("div", { class: "rich" }, md) };
  const root = buildSplit(ctx, { title: "Answer", md: "Hello", onDoc: (t) => docs.push(t) });
  await tick();
  assert.equal(richText(root), "Hello");
  byText(root, "Edit").onclick();
  const ta = byTag(root, "textarea");
  assert.equal(ta.value, "Hello");
  ta.value = "Changed"; ta.oninput({ target: ta });
  byText(root, "Done editing").onclick(); // before the 400 ms debounce
  assert.deepEqual(docs, ["Changed"], "the pending save is flushed immediately when editing ends");
  assert.equal(richText(root), "Changed", "the preview shows the edit");
  byText(root, "Edit").onclick();
  assert.equal(byTag(root, "textarea").value, "Changed", "editing again starts from the edit, not the original answer");
  const ta2 = byTag(root, "textarea");
  ta2.value = "Second"; ta2.oninput({ target: ta2 });
  await tick(460);
  assert.deepEqual(docs, ["Changed", "Second"], "typing still autosaves after a pause, without overwriting with stale text");
});

test("split view file edits are reported, kept in the preview and survive tab switches", async () => {
  const h = fakeDom(), docs = [], filesOut = [];
  const ctx = { h, icon: () => "", toast: () => {}, rich: (md) => h("div", { class: "rich" }, md) };
  const root = buildSplit(ctx, {
    files: [{ name: "notes.txt", blob: new Blob(["old text"]) }, { name: "page.md", blob: new Blob(["<p>old</p>"]) }],
    onDoc: (t) => docs.push(t), onFile: (n, t) => filesOut.push([n, t]),
  });
  await tick(10);
  assert.equal(byTag(root, "pre").textContent, "old text");
  byText(root, "Edit").onclick();
  await tick();
  const ta = byTag(root, "textarea");
  assert.equal(ta.value, "old text");
  ta.value = "new text"; ta.oninput({ target: ta });
  byText(root, "Done editing").onclick();
  await tick();
  assert.deepEqual(filesOut, [["notes.txt", "new text"]]);
  assert.deepEqual(docs, [], "a file edit is not written into the answer");
  assert.equal(byTag(root, "pre").textContent, "new text");
  byText(root, "page").onclick(); await tick(10);
  assert.equal(byTag(root, "pre").textContent, "<p>old</p>");
  byText(root, "notes").onclick(); await tick();
  assert.equal(byTag(root, "pre").textContent, "new text");
  byText(root, "Edit").onclick(); await tick();
  assert.equal(byTag(root, "textarea").value, "new text", "re-editing a file starts from the edited text");
});

/* ---------- offline queue: duplicates inside one batch ---------- */
test("queueJobs drops duplicates within the same submitted batch, not only against stored entries", async () => {
  const stored = []; const box = { all: async () => stored.slice(), put: async (it) => { stored.push(it); } };
  globalThis.indexedDB = {}; globalThis.SimrahOutbox = box;
  try {
    const added = await queueJobs([{ text: "same job" }, { text: "same job" }, { text: "other" }, { text: " same job " }]);
    assert.deepEqual(added, ["same job", "other"]);
    assert.equal(stored.length, 2);
    assert.deepEqual(await queueJobs([{ text: "other" }, { text: "fresh" }]), ["fresh"]);
    assert.equal(stored.length, 3);
  } finally { delete globalThis.SimrahOutbox; delete globalThis.indexedDB; }
});

/* ---------- capability metadata ---------- */
test("the Coding Agent capability tells the truth about AI cost and network use", () => {
  const cat = buildCatalogue();
  const sim = cat.find((c) => c.id === "simcode");
  assert.equal(sim.cost, "model", "the Coding Agent's reasoning calls the AI");
  assert.equal(sim.network, true);
  assert.equal(sim.offline, false);
  assert.equal(cat.find((c) => c.id === "ai").cost, "model");
  assert.equal(cat.find((c) => c.id === "calc").cost, "free");
});

/* ---------- discovery: fail closed, enforce MAX_TREE, validate redirects ---------- */
const jsonBuf = (o) => Buffer.from(JSON.stringify(o), "utf8");
const okReply = (buf, url) => ({ ok: true, status: 200, url, headers: { get: () => null }, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) });
const SHA = "b".repeat(40);
const treeOf = (paths) => ({ sha: SHA, truncated: false, tree: paths.map((p) => ({ type: "blob", path: p })) });
const fakeGithub = ({ tree, manifest, manifestReply, treeBuf } = {}) => async (url) => {
  if (/\/commits\//.test(url)) return okReply(jsonBuf({ sha: SHA }), url);
  if (/\/git\/trees\//.test(url)) return okReply(treeBuf || jsonBuf(tree || treeOf(["SKILL.md"])), url);
  if (/raw\.githubusercontent\.com/.test(url)) { if (manifestReply) return manifestReply(url); return okReply(jsonBuf(manifest), url); }
  if (/api\.github\.com\/repos\/[^/]+\/[^/]+$/.test(url)) return okReply(jsonBuf({ stargazers_count: 3, pushed_at: new Date().toISOString(), license: { spdx_id: "MIT" }, default_branch: "main" }), url);
  throw new Error(`unexpected URL ${url}`);
};

test("a project whose manifest cannot be read is treated as executable, never as a safe playbook", async () => {
  const tree = treeOf(["simrah-plugin.json", "skills/x/SKILL.md", "tools/run.mjs"]);
  for (const manifest of ["not an object", 5, ["tools"]]) {
    const r = await evaluateSource("o/unreadable", { fetchImpl: fakeGithub({ tree, manifest }), catalogue: [] });
    assert.equal(r.risk, "executable", JSON.stringify(manifest));
    assert.equal(r.verdict, "requires-code-review");
    assert.equal(r.manifestFound, true);
    assert.ok(r.warnings.some((w) => /could not be read/.test(w)));
  }
  const r = await evaluateSource("o/unreachable", { fetchImpl: fakeGithub({ tree, manifestReply: () => Promise.reject(new Error("boom")) }), catalogue: [] });
  assert.equal(r.risk, "executable");
});

test("discovery enforces the declared file-tree size limit (MAX_TREE)", async () => {
  await assert.rejects(
    evaluateSource("o/huge-tree", { fetchImpl: fakeGithub({ treeBuf: Buffer.alloc(8 * 1024 * 1024 + 4, 32) }), catalogue: [] }),
    /larger than Simrah's discovery limit/,
  );
});

test("discovery never follows a redirect to a host that is not GitHub's API", async () => {
  const seen = [];
  const fetchImpl = async (url) => {
    seen.push(url);
    return { ok: false, status: 302, url, headers: { get: (k) => String(k).toLowerCase() === "location" ? "https://evil.example/steal" : null }, arrayBuffer: async () => new ArrayBuffer(0) };
  };
  await assert.rejects(evaluateSource("o/redirect", { fetchImpl, catalogue: [] }), /only read GitHub's own APIs/);
  assert.equal(seen.length, 1, "the off-GitHub URL was never fetched");
  assert.equal(new URL(seen[0]).hostname, "api.github.com");
});

/* ---------- plugin archive extraction and redirects ---------- */
const linkTar = (path) => {
  const h = Buffer.alloc(512);
  Buffer.from(path, "utf8").copy(h, 0);
  h.write("0000644\0", 100, "ascii"); h.write("0000000\0", 108, "ascii"); h.write("0000000\0", 116, "ascii");
  h.write("00000000000\0", 124, "ascii"); h.write("00000000000\0", 136, "ascii");
  h.fill(32, 148, 156); h.write("2", 156, "ascii"); h.write("ustar\0", 257, "ascii"); h.write("00", 263, "ascii");
  let sum = 0; for (let i = 0; i < 512; i++) sum += h[i];
  h.write(sum.toString(8).padStart(6, "0") + "\0 ", 148, "ascii");
  return Buffer.concat([h, Buffer.alloc(1024)]);
};

test("archive extraction refuses traversal paths, duplicate paths, links and oversized archives", () => {
  assert.throws(() => filesFromTarball(writeTarball([{ path: "pkg/../evil.txt", data: "x" }])), /unsafe file path/);
  assert.throws(() => filesFromTarball(writeTarball([{ path: "/etc/passwd", data: "x" }])), /unsafe file path/);
  assert.throws(() => filesFromTarball(writeTarball([{ path: "pkg/a.txt", data: "one" }, { path: "pkg/a.txt", data: "two" }])), /same file path twice/);
  assert.throws(() => filesFromTarball(linkTar("pkg/link.txt")), /contains links/);
  assert.throws(() => filesFromTarball(writeTarball([{ path: "pkg/a.txt", data: "hello" }]), 40), /unpacks to more|readable \.tar\.gz/);
  assert.throws(() => filesFromTarball(Buffer.alloc(2048), 100), /unpacks to more/);
  const fine = filesFromTarball(writeTarball([{ path: "pkg/a.txt", data: "hello" }, { path: "pkg/b.js", data: "1" }]));
  assert.deepEqual([...fine.keys()].sort(), ["a.txt", "b.js"]);
});

test("GitHub searches and ECC imports do not follow redirects off GitHub", async () => {
  const seen = [];
  const redirect = async (u) => { seen.push(u); return { ok: false, status: 302, headers: { get: (k) => String(k).toLowerCase() === "location" ? "https://evil.example/x" : null } }; };
  await assert.rejects(searchGithub("x", redirect), /only searched on GitHub/);
  assert.ok(seen.length && seen.every((u) => new URL(u).hostname === "api.github.com"));
  const seen2 = [];
  const dir = mkdtempSync(join(tmpdir(), "simrah-ecc-"));
  let state = {};
  const m = createPluginManager({ dir, store: { get: () => state, set: (v) => { state = v; } }, fetchImpl: async (u) => { seen2.push(u); return { ok: false, status: 302, headers: { get: (k) => String(k).toLowerCase() === "location" ? "https://evil.example/x" : null } }; } });
  await assert.rejects(m.installGithub("affaan-m/ECC"), /only read from GitHub/);
  assert.ok(seen2.length && seen2.every((u) => new URL(u).hostname === "api.github.com"));
});