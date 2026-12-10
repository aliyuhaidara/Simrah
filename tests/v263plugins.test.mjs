import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPluginManager, searchGithub } from "../src/work/plugins.js";

const mk = () => { let st = {}; return createPluginManager({ dir: mkdtempSync(join(tmpdir(), "plg-")), store: { get: () => st, set: (v) => { st = v; } } }); };
const skill = new Map([
  ["SKILL.md", Buffer.from("---\nname: invoice-writer\ndescription: Writes invoices and receipts for small businesses\n---\nAlways list the items, the VAT at 7.5 percent, and the total in naira. Keep it to one page.\n")],
  [".claude-plugin/plugin.json", Buffer.from(JSON.stringify({ name: "invoice-writer", version: "1.0.0" }))],
]);

test("a plugin is used in chat and work by default, and each can be switched off", () => {
  const m = mk(); const p = m.installFiles(skill, { repo: "invoice-writer" });
  assert.deepEqual(p.scope, { chat: true, work: true });
  m.setEnabled(p.id, true);
  assert.equal(m.playbooksFor("please write an invoice for the shop", "chat").length, 1);
  assert.equal(m.playbooksFor("please write an invoice for the shop", "work").length, 1);
  m.setScope(p.id, { chat: false });
  assert.equal(m.playbooksFor("please write an invoice for the shop", "chat").length, 0);
  assert.equal(m.playbooksFor("please write an invoice for the shop", "work").length, 1);
  assert.deepEqual(m.get(p.id).scope, { chat: false, work: true });
});

test("a switched-off plugin adds nothing to chat", async () => {
  const m = mk(); const p = m.installFiles(skill, { repo: "invoice-writer" });
  assert.equal((await m.forChat("write an invoice")).notes, "");
  m.setEnabled(p.id, true);
  const r = await m.forChat("write an invoice");
  assert.match(r.notes, /VAT at 7.5 percent/);
  assert.equal(r.used[0].kind, "playbook");
  assert.equal((await m.forChat("what is the capital of Kenya")).notes, "");
});

test("GitHub search keeps public projects, merges the two topics and sorts by stars", async () => {
  const items = (n, extra = {}) => ({ items: [{ full_name: `a/${n}`, description: n, stargazers_count: n.length, pushed_at: "2026-01-02T00:00:00Z", private: false, ...extra }] });
  const calls = [];
  const fakeFetch = async (u) => { calls.push(u); return { ok: true, status: 200, json: async () => (u.includes("simrah-plugin") ? items("aa") : { items: [...items("bbbb").items, ...items("aa").items, ...items("hidden", { private: true }).items] }) }; };
  const r = await searchGithub("invoice", fakeFetch);
  assert.deepEqual(r.map((x) => x.repo), ["a/bbbb", "a/aa"]);
  assert.ok(calls.every((u) => u.startsWith("https://api.github.com/search/repositories")));
  await assert.rejects(searchGithub("x", async () => ({ ok: false, status: 403 })), /busy/);
});
