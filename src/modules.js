import { randomBytes, randomUUID } from "node:crypto";
import { db, json, now, parse } from "./db.js";
import { completeFull } from "./engine/ai.js";
import { learnerType, readProfile } from "./engine/profile.js";
import { persona, spend } from "./future.js";
import { isBetaTester } from "./rollout.js";
import { AUDIENCE_TYPES } from "./control.js";
import { emitEvent } from "./webhooks.js";

/*
 * v1.34 The module builder (Administration → Modules): an administrator makes a whole new part of the app, with no
 * code and no update, out of blocks:
 *   heading · text (Markdown) · callout · picture · video (YouTube or Vimeo) · button · countdown · divider
 *   checklist  learners tick it off (kept for them)
 *   quiz       multiple choice, marked on the server, with the score kept and an explanation per question
 *   form       questions the learner answers; administrators read the answers and download them (CSV)
 *   ask        an "Ask Simrah" box with the administrator's own instructions (one AI call per question)
 * A module has a name, an icon, an address (/m/<slug>), a place in the menus (Study, Grow, a card on the Dashboard, or
 * only by its link), who sees it (kinds of learner, religion, beta testers only), dates to appear and disappear, and is
 * a draft (administrators only) until it is published.
 */
export const PLACES = ["grow", "study", "home", "link"];
export const RELIGION_OPTS = ["islam", "christianity", "personal"];
export const TONES = ["teal", "blue", "violet", "gold", "rose", "slate"];
export const ICONS = ["sparkle", "book", "mail", "trend", "heart", "scale", "briefcase", "compass", "calendar", "award", "layers", "paper", "target", "group", "bulb", "globe", "cap", "family", "palette", "laptop", "school", "crescent", "chart", "star", "flag", "puzzle", "wand", "bolt", "chat", "mosque"];
export const BLOCKS = {
  heading: "Heading", text: "Text", callout: "Callout", image: "Picture", video: "Video", button: "Button", countdown: "Countdown", divider: "Divider",
  checklist: "Checklist", quiz: "Quiz", form: "Form", ask: `Ask Simrah`,
  faq: "Questions and answers", table: "Table", cards: "Link cards",
};
const FIELD_TYPES = ["text", "long", "choice", "multi", "number", "email", "phone", "date", "rating"];
const MAX_BLOCKS = 60;
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const RESERVED = new Set(["new", "admin", "api", "edit"]);

const s = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const strs = (v, n, max) => (Array.isArray(v) ? v : []).map((x) => s(x, max)).filter(Boolean).slice(0, n);
const bid = () => "b" + randomBytes(4).toString("hex");
const iso = (v) => (typeof v === "string" && v && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);
const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });

export const slugify = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "") || "module";

/** A video address the app can show: YouTube or Vimeo, played from their privacy-friendly players. */
export function videoEmbed(url) {
  const u = String(url || "");
  let m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(u);
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0`;
  m = /vimeo\.com\/(?:video\/)?(\d{6,12})/.exec(u);
  if (m) return `https://player.vimeo.com/video/${m[1]}`;
  return "";
}

/** One block, cleaned: unknown types and anything that isn't text is dropped. */
export function cleanBlock(b = {}) {
  const type = Object.hasOwn(BLOCKS, b.type) ? b.type : null;
  if (!type) return null;
  const id = /^b[a-f0-9]{8}$/.test(b.id) ? b.id : bid();
  switch (type) {
    case "heading": return { id, type, text: s(b.text, 160) };
    case "text": return { id, type, md: s(b.md, 12000) };
    case "callout": return { id, type, md: s(b.md, 2000), tone: ["info", "success", "warning"].includes(b.tone) ? b.tone : "info" };
    case "image": return { id, type, file: /^mm_[a-f0-9]{16}\.(jpg|png|webp|gif)$/.test(b.file) ? b.file : "", caption: s(b.caption, 300), alt: s(b.alt, 200) };
    case "video": { const url = s(b.url, 300); return { id, type, url, title: s(b.title, 160), embed: videoEmbed(url) }; }
    case "button": {
      let href = s(b.href, 400);
      if (href && !/^(https?:\/\/|\/|mailto:|tel:)/.test(href)) href = "https://" + href;
      return { id, type, label: s(b.label, 60), href, style: b.style === "soft" ? "soft" : "solid" };
    }
    case "countdown": return { id, type, title: s(b.title, 120), at: iso(b.at) };
    case "divider": return { id, type };
    case "faq": return { id, type, title: s(b.title, 160), items: (Array.isArray(b.items) ? b.items : []).slice(0, 40).map((x) => ({ q: s(x?.q, 300), a: s(x?.a, 3000) })).filter((x) => x.q && x.a) };
    case "table": return { id, type, title: s(b.title, 160), head: strs(b.head, 8, 80), rows: (Array.isArray(b.rows) ? b.rows : []).slice(0, 100).map((r) => (Array.isArray(r) ? r : []).slice(0, 8).map((c) => s(c, 300))).filter((r) => r.some(Boolean)) };
    case "cards": return { id, type, title: s(b.title, 160), items: (Array.isArray(b.items) ? b.items : []).slice(0, 24).map((x) => { let href = s(x?.href, 400); if (href && !/^(https?:\/\/|\/|mailto:|tel:)/.test(href)) href = "https://" + href; return { title: s(x?.title, 80), text: s(x?.text, 240), href }; }).filter((x) => x.title) };
    case "checklist": return { id, type, title: s(b.title, 160), items: strs(b.items, 40, 200) };
    case "quiz": return {
      id, type, title: s(b.title, 160), pass: Math.max(0, Math.min(100, Math.round(Number(b.pass) || 0))),
      questions: (Array.isArray(b.questions) ? b.questions : []).slice(0, 40).map((q) => {
        const options = strs(q?.options, 6, 300);
        const answer = Math.round(Number(q?.answer));
        return { q: s(q?.q, 600), options, answer: answer >= 0 && answer < options.length ? answer : 0, why: s(q?.why, 800) };
      }).filter((q) => q.q && q.options.length >= 2),
    };
    case "form": {
      const seen = new Set();
      return {
        id, type, title: s(b.title, 160), intro: s(b.intro, 600), submit: s(b.submit, 40), thanks: s(b.thanks, 400), editable: b.editable !== false,
        fields: (Array.isArray(b.fields) ? b.fields : []).slice(0, 30).map((f) => {
          let fid = /^f[a-z0-9]{2,10}$/.test(f?.id) ? f.id : "f" + randomBytes(3).toString("hex");
          while (seen.has(fid)) fid = "f" + randomBytes(3).toString("hex");
          seen.add(fid);
          const kind = FIELD_TYPES.includes(f?.type) ? f.type : "text";
          return { id: fid, label: s(f?.label, 200), type: kind, required: !!f?.required, options: ["choice", "multi"].includes(kind) ? strs(f?.options, 20, 120) : [], hint: s(f?.hint, 200) };
        }).filter((f) => f.label && (!["choice", "multi"].includes(f.type) || f.options.length >= 2)),
      };
    }
    case "ask": return { id, type, title: s(b.title, 160), placeholder: s(b.placeholder, 200), instructions: s(b.instructions, 4000), button: s(b.button, 40) };
  }
  return null;
}

const shape = (row) => row && ({
  id: row.id, slug: row.slug, name: row.name, icon: row.icon || "sparkle", blurb: row.blurb || "", place: row.place, tone: row.tone || "teal",
  audience: parse(row.audience, {}) || {}, blocks: parse(row.blocks, []) || [], status: row.status, startsAt: row.starts_at, endsAt: row.ends_at,
  position: row.position, createdAt: row.created_at, updatedAt: row.updated_at,
});
export const getModule = (idOrSlug) => shape(db.get("SELECT * FROM custom_modules WHERE id=? OR slug=?", idOrSlug, idOrSlug));

function cleanAudience(a = {}) {
  return {
    types: (Array.isArray(a.types) ? a.types : []).filter((t) => AUDIENCE_TYPES.includes(t)),
    religions: (Array.isArray(a.religions) ? a.religions : []).filter((t) => RELIGION_OPTS.includes(t)),
    betaOnly: !!a.betaOnly,
  };
}
function freeSlug(want, exceptId = "") {
  let base = slugify(want);
  if (RESERVED.has(base)) base += "-page";
  let slug = base, n = 2;
  while (db.get("SELECT 1 FROM custom_modules WHERE slug=? AND id<>?", slug, exceptId)) slug = `${base.slice(0, 36)}-${n++}`;
  return slug;
}

/** Adds or changes a module. */
export function saveModule(input = {}, id = null, by = null) {
  const before = id ? getModule(id) : null;
  if (id && !before) throw fail("That module isn't there any more.", 404);
  if (!id && db.get("SELECT COUNT(*) AS n FROM custom_modules").n >= 100) throw fail("There are 100 modules already. Remove one first.");
  const v = (k, d) => (input[k] !== undefined ? input[k] : before ? before[k] : d);
  const name = s(v("name", ""), 60);
  if (name.length < 2) throw fail("Give the module a name.");
  let slug = s(input.slug ?? before?.slug ?? "", 40).toLowerCase();
  if (input.slug !== undefined && slug && (!SLUG.test(slug) || RESERVED.has(slug))) throw fail("The address can use small letters, numbers and dashes only (for example exam-tips).");
  if (input.slug !== undefined && slug && db.get("SELECT 1 FROM custom_modules WHERE slug=? AND id<>?", slug, id || "")) throw fail("Another module already uses that address.");
  if (!slug) slug = freeSlug(name, id || "");
  const blocksIn = input.blocks !== undefined ? input.blocks : before?.blocks || [];
  if (!Array.isArray(blocksIn)) throw fail("Blocks must be a list.");
  if (blocksIn.length > MAX_BLOCKS) throw fail(`${MAX_BLOCKS} blocks at most in one module.`);
  const blocks = blocksIn.map(cleanBlock).filter(Boolean);
  const startsAt = iso(v("startsAt", null)), endsAt = iso(v("endsAt", null));
  if (startsAt && endsAt && endsAt <= startsAt) throw fail("It must disappear after it appears: check the dates.");
  const row = {
    name, slug, icon: ICONS.includes(v("icon", "sparkle")) ? v("icon", "sparkle") : "sparkle", blurb: s(v("blurb", ""), 200),
    place: PLACES.includes(v("place", "grow")) ? v("place", "grow") : "grow", tone: TONES.includes(v("tone", "teal")) ? v("tone", "teal") : "teal",
    audience: json(cleanAudience(v("audience", {}))), blocks: json(blocks), status: v("status", "draft") === "live" ? "live" : "draft",
    starts_at: startsAt, ends_at: endsAt, position: Number.isInteger(input.position) ? input.position : before?.position ?? db.get("SELECT COALESCE(MAX(position),0)+1 AS n FROM custom_modules").n,
  };
  if (before) {
    db.run("UPDATE custom_modules SET name=?, slug=?, icon=?, blurb=?, place=?, tone=?, audience=?, blocks=?, status=?, starts_at=?, ends_at=?, position=?, updated_at=? WHERE id=?",
      row.name, row.slug, row.icon, row.blurb, row.place, row.tone, row.audience, row.blocks, row.status, row.starts_at, row.ends_at, row.position, now(), id);
    return getModule(id);
  }
  const nid = "mod_" + randomBytes(6).toString("hex");
  db.run("INSERT INTO custom_modules (id, slug, name, icon, blurb, place, tone, audience, blocks, status, starts_at, ends_at, position, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    nid, row.slug, row.name, row.icon, row.blurb, row.place, row.tone, row.audience, row.blocks, row.status, row.starts_at, row.ends_at, row.position, by, now(), now());
  return getModule(nid);
}
export function removeModule(id) {
  const m = getModule(id);
  if (!m) return false;
  db.run("DELETE FROM module_entries WHERE module_id=?", m.id);
  db.run("DELETE FROM module_views WHERE module_id=?", m.id);
  db.run("DELETE FROM custom_modules WHERE id=?", m.id);
  return true;
}
export function duplicateModule(id, by) {
  const m = getModule(id);
  if (!m) throw fail("That module isn't there any more.", 404);
  return saveModule({ ...m, name: `${m.name} (copy)`.slice(0, 60), slug: freeSlug(m.slug + "-copy"), status: "draft", blocks: m.blocks.map((b) => ({ ...b, id: undefined })) }, null, by);
}
/** A module as a file, to move it to another installation or keep a copy. */
export const exportModule = (id) => {
  const m = getModule(id);
  if (!m) throw fail("That module isn't there any more.", 404);
  const { id: _i, createdAt: _c, updatedAt: _u, position: _p, ...rest } = m;
  return { kind: "learn-with-simrah-module", version: 1, module: rest };
};
export function importModule(file, by) {
  const m = file?.kind === "learn-with-simrah-module" ? file.module : file?.module || file;
  if (!m || typeof m !== "object" || !m.name) throw fail("That isn't a module file.");
  return saveModule({ ...m, slug: m.slug && !db.get("SELECT 1 FROM custom_modules WHERE slug=?", m.slug) ? m.slug : undefined, status: "draft" }, null, by);
}

/* ---------- who sees what ---------- */

export function canSee(m, user, at = now()) {
  if (!m) return false;
  if (user?.role === "admin") return true;
  if (!user || m.status !== "live") return false;
  if (m.startsAt && at < m.startsAt) return false;
  if (m.endsAt && at >= m.endsAt) return false;
  const a = m.audience || {};
  const p = readProfile(user);
  if (a.types?.length && !a.types.includes(learnerType(p))) return false;
  if (a.religions?.length && !a.religions.includes(p.religion)) return false;
  if (a.betaOnly && !isBetaTester(user)) return false;
  return true;
}
/** The modules in this person's menus (for /api/config). Administrators see drafts too, marked. */
export function modulesFor(user) {
  if (!user) return [];
  let rows;
  try { rows = db.all("SELECT * FROM custom_modules ORDER BY position, created_at"); } catch { return []; }
  return rows.map(shape).filter((m) => canSee(m, user)).map((m) => ({ slug: m.slug, name: m.name, icon: m.icon, blurb: m.blurb, place: m.place, tone: m.tone, ...(m.status !== "live" ? { draft: true } : {}) }));
}

/* ---------- a learner using a module ---------- */

const mine = (moduleId, userId) => Object.fromEntries(db.all("SELECT block_id, data, score, updated_at FROM module_entries WHERE module_id=? AND user_id=?", moduleId, userId).map((r) => [r.block_id, { ...parse(r.data, {}), score: r.score, at: r.updated_at }]));
/** What a learner's phone gets: quiz answers stay on the server until they answer. */
export function moduleForLearner(slug, user) {
  const m = getModule(slug);
  if (!m || m.slug !== slug || !canSee(m, user)) throw fail("This page isn't available.", 404);
  const at = now();
  db.run("INSERT INTO module_views (module_id, user_id, views, first_at, last_at) VALUES (?,?,1,?,?) ON CONFLICT(module_id, user_id) DO UPDATE SET views=views+1, last_at=excluded.last_at", m.id, user.id, at, at);
  const entries = mine(m.id, user.id);
  const blocks = m.blocks.map((b) => {
    if (b.type === "quiz") {
      const done = entries[b.id];
      return { ...b, questions: b.questions.map((q, i) => ({ q: q.q, options: q.options, ...(done ? { answer: q.answer, why: q.why, picked: done.answers?.[i] } : {}) })) };
    }
    if (b.type === "ask") { const { instructions: _x, ...rest } = b; return rest; }
    return b;
  });
  return { slug: m.slug, name: m.name, icon: m.icon, blurb: m.blurb, tone: m.tone, place: m.place, draft: m.status !== "live", blocks, entries };
}

function upsertEntry(m, block, user, kind, data, score = null) {
  const at = now();
  const had = db.get("SELECT id FROM module_entries WHERE module_id=? AND block_id=? AND user_id=?", m.id, block.id, user.id);
  if (had) db.run("UPDATE module_entries SET data=?, score=?, updated_at=? WHERE id=?", json(data), score, at, had.id);
  else db.run("INSERT INTO module_entries (id, module_id, block_id, user_id, kind, data, score, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)", "me_" + randomUUID(), m.id, block.id, user.id, kind, json(data), score, at, at);
  return !had;
}
const blockOf = (slug, blockId, user, type) => {
  const m = getModule(slug);
  if (!m || m.slug !== slug || !canSee(m, user)) throw fail("This page isn't available.", 404);
  const block = m.blocks.find((b) => b.id === blockId);
  if (!block || (type && block.type !== type)) throw fail("That part of the page has changed. Open it again.", 404);
  return { m, block };
};

export function tickChecklist(slug, blockId, user, input = {}) {
  const { m, block } = blockOf(slug, blockId, user, "checklist");
  const done = [...new Set((Array.isArray(input.done) ? input.done : []).map(Number).filter((i) => Number.isInteger(i) && i >= 0 && i < block.items.length))].sort((a, b) => a - b);
  upsertEntry(m, block, user, "checklist", { done }, block.items.length ? Math.round((done.length / block.items.length) * 100) : 0);
  return { done, of: block.items.length };
}

export function answerQuiz(slug, blockId, user, input = {}) {
  const { m, block } = blockOf(slug, blockId, user, "quiz");
  const answers = block.questions.map((_, i) => { const a = Number(input.answers?.[i]); return Number.isInteger(a) ? a : -1; });
  const right = answers.filter((a, i) => a === block.questions[i].answer).length;
  const score = block.questions.length ? Math.round((right / block.questions.length) * 100) : 0;
  upsertEntry(m, block, user, "quiz", { answers, right, of: block.questions.length }, score);
  emitEvent("module.response", { module: m.name, slug: m.slug, block: block.title || "Quiz", kind: "quiz", name: user.name, email: user.email, score, right, of: block.questions.length });
  return { score, right, of: block.questions.length, passed: block.pass ? score >= block.pass : null, questions: block.questions.map((q, i) => ({ answer: q.answer, why: q.why, picked: answers[i] })) };
}

export function sendForm(slug, blockId, user, input = {}) {
  const { m, block } = blockOf(slug, blockId, user, "form");
  const had = db.get("SELECT 1 FROM module_entries WHERE module_id=? AND block_id=? AND user_id=?", m.id, block.id, user.id);
  if (had && !block.editable) throw fail("You've already sent this.");
  const values = {};
  for (const f of block.fields) {
    const raw = input.values?.[f.id];
    let v;
    if (f.type === "multi") v = (Array.isArray(raw) ? raw : []).filter((x) => f.options.includes(x));
    else if (f.type === "choice") v = f.options.includes(raw) ? raw : "";
    else if (f.type === "number" || f.type === "rating") { const n = Number(raw); v = raw === "" || raw == null || !Number.isFinite(n) ? "" : f.type === "rating" ? Math.max(1, Math.min(5, Math.round(n))) : n; }
    else v = s(raw, f.type === "long" ? 5000 : 300);
    if (f.type === "email" && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw fail(`"${f.label}" doesn't look like an email address.`);
    if (f.type === "date" && v && Number.isNaN(Date.parse(v))) throw fail(`"${f.label}" needs a date.`);
    const empty = v === "" || (Array.isArray(v) && !v.length);
    if (f.required && empty) throw fail(`Please answer "${f.label}".`);
    if (!empty) values[f.id] = v;
  }
  upsertEntry(m, block, user, "form", { values });
  emitEvent("module.response", { module: m.name, slug: m.slug, block: block.title || "Form", kind: "form", name: user.name, email: user.email, answers: Object.fromEntries(block.fields.filter((f) => f.id in values).map((f) => [f.label, values[f.id]])) });
  return { ok: true, thanks: block.thanks || "Thank you. Your answers have been sent." };
}

export async function askBlock(slug, blockId, user, input = {}, { assertBudget } = {}) {
  const { m, block } = blockOf(slug, blockId, user, "ask");
  const text = s(input.text, 3000);
  if (text.length < 4) throw fail("Write your question first.");
  assertBudget?.();
  spend(user);
  const who = persona(user);
  const r = await completeFull({
    system: `You are Simrah, a warm and sensible assistant inside the learning app's "${m.name}" page. Speak to ${who.label}.\nThe administrator's instructions for this box (follow them):\n${block.instructions || "Answer helpfully and briefly."}\nNever invent facts about the learner. British spelling. Plain text with short paragraphs or simple lists.`,
    messages: [{ role: "user", content: text }], maxTokens: 1500, purpose: "module-ask", userId: user.id, fast: true,
  });
  const answer = String(r.text || "").trim();
  upsertEntry(m, block, user, "ask", { last: text.slice(0, 500), answer: answer.slice(0, 4000) });
  return { answer };
}

/* ---------- administrators: what came in ---------- */

export function moduleStats() {
  const views = Object.fromEntries(db.all("SELECT module_id, COUNT(*) AS learners, SUM(views) AS views FROM module_views GROUP BY module_id").map((r) => [r.module_id, r]));
  const entries = Object.fromEntries(db.all("SELECT module_id, COUNT(*) AS n FROM module_entries GROUP BY module_id").map((r) => [r.module_id, r.n]));
  return db.all("SELECT * FROM custom_modules ORDER BY position, created_at").map(shape).map((m) => ({
    id: m.id, slug: m.slug, name: m.name, icon: m.icon, blurb: m.blurb, place: m.place, tone: m.tone, status: m.status, startsAt: m.startsAt, endsAt: m.endsAt, audience: m.audience, updatedAt: m.updatedAt,
    blocks: m.blocks.length, learners: views[m.id]?.learners || 0, views: views[m.id]?.views || 0, entries: entries[m.id] || 0,
  }));
}
const cell = (v) => (Array.isArray(v) ? v.join("; ") : v == null ? "" : String(v));
/** Everything learners sent from one module (or one block of it), newest first, ready for a table or a CSV. */
export function moduleEntries(id, blockId = "") {
  const m = getModule(id);
  if (!m) throw fail("That module isn't there any more.", 404);
  const rows = db.all(`SELECT e.block_id, e.kind, e.data, e.score, e.created_at, e.updated_at, u.id AS user_id, u.name, u.email FROM module_entries e JOIN users u ON u.id=e.user_id WHERE e.module_id=? ${blockId ? "AND e.block_id=?" : ""} ORDER BY e.updated_at DESC LIMIT 5000`, m.id, ...(blockId ? [blockId] : []));
  const blocks = m.blocks.filter((b) => ["form", "quiz", "checklist", "ask"].includes(b.type));
  const out = blocks.filter((b) => !blockId || b.id === blockId).map((b) => {
    const mineRows = rows.filter((r) => r.block_id === b.id);
    const columns = ["Name", "Email", "Sent", ...(b.type === "form" ? b.fields.map((f) => f.label) : b.type === "quiz" ? ["Score %", "Right", "Of"] : b.type === "checklist" ? ["Done %", "Ticked"] : ["Last question", "Answer"])];
    const table = mineRows.map((r) => {
      const d = parse(r.data, {}) || {};
      const lead = [r.name, r.email, r.updated_at];
      if (b.type === "form") return [...lead, ...b.fields.map((f) => cell(d.values?.[f.id]))];
      if (b.type === "quiz") return [...lead, r.score, d.right, d.of];
      if (b.type === "checklist") return [...lead, r.score, (d.done || []).map((i) => b.items[i]).filter(Boolean).join("; ")];
      return [...lead, d.last || "", d.answer || ""];
    });
    const avg = b.type === "quiz" && mineRows.length ? Math.round(mineRows.reduce((a, r) => a + (r.score || 0), 0) / mineRows.length) : null;
    return { id: b.id, type: b.type, title: b.title || BLOCKS[b.type], columns, rows: table, userIds: mineRows.map((r) => r.user_id), count: mineRows.length, ...(avg != null ? { average: avg } : {}) };
  });
  return { module: { id: m.id, name: m.name, slug: m.slug }, blocks: out };
}
export const toCsv = (columns, rows) => [columns, ...rows].map((r) => r.map((c) => { const t = cell(c); return /[",\n\r]/.test(t) || /^[=+\-@]/.test(t) ? `"${(/^[=+\-@]/.test(t) ? "'" : "") + t.replace(/"/g, '""')}"` : t; }).join(",")).join("\r\n");

/* ---------- ready-made starting points ---------- */
const q = (question, options, answer, why = "") => ({ q: question, options, answer, why });
export const TEMPLATES = {
  blank: { name: "Blank page", blurb: "Start from nothing.", icon: "sparkle", blocks: [] },
  survey: {
    name: "Learner survey", blurb: "Ask learners what they think, and download the answers.", icon: "chart", place: "home",
    blocks: [
      { type: "heading", text: "Tell us how we're doing" },
      { type: "text", md: "It takes two minutes. Your answers help us make the app better for you." },
      { type: "form", title: "Survey", submit: "Send my answers", thanks: "Thank you! We read every answer.", fields: [
        { label: "How much does the app help you study?", type: "rating", required: true },
        { label: "Which part do you use most?", type: "choice", options: ["Lessons", "Quick Solve", "Mock exams", "My Deen", "Simrah chat", "Something else"] },
        { label: "What should we add or improve?", type: "long" },
      ] },
    ],
  },
  quiz: {
    name: "Weekly challenge quiz", blurb: "A short quiz with the score kept and explanations after.", icon: "target", place: "study",
    blocks: [
      { type: "heading", text: "This week's challenge" },
      { type: "callout", tone: "info", md: "Three questions. Do your best, then read the explanations." },
      { type: "quiz", title: "Challenge", pass: 60, questions: [
        q("What is 15% of 200?", ["15", "30", "45", "20"], 1, "15% = 0.15, and 0.15 × 200 = 30."),
        q("Which is the largest planet?", ["Earth", "Saturn", "Jupiter", "Mars"], 2, "Jupiter is the largest planet in the solar system."),
        q("The capital of Nigeria is…", ["Lagos", "Abuja", "Kano", "Ibadan"], 1, "Abuja has been the capital since 1991."),
      ] },
    ],
  },
  event: {
    name: "Event or programme", blurb: "A countdown, the details and a sign-up form.", icon: "calendar", place: "home",
    blocks: [
      { type: "heading", text: "Exam prep bootcamp" },
      { type: "countdown", title: "Starts in", at: new Date(Date.now() + 14 * 86_400_000).toISOString() },
      { type: "text", md: "Join a free week of revision sessions with past questions, timed mocks and tips from top scorers.\n\n- **When:** every evening, 7–8 pm\n- **Where:** right here in the app\n- **Who:** everyone preparing for an exam" },
      { type: "form", title: "Reserve your place", submit: "Count me in", thanks: "You're on the list. We'll remind you before it starts.", fields: [
        { label: "Which exam are you preparing for?", type: "choice", options: ["WAEC", "NECO", "JAMB", "University exams", "Professional exam"], required: true },
        { label: "Your phone number (for a reminder)", type: "phone" },
      ] },
    ],
  },
  coach: {
    name: "AI coach", blurb: "An Ask Simrah box with your own instructions, plus a checklist.", icon: "chat", place: "grow",
    blocks: [
      { type: "heading", text: "Interview coach" },
      { type: "text", md: "Tell Simrah the job you're going for and paste a question you expect. She'll show you a strong answer and how to make it yours." },
      { type: "ask", title: "Practise an answer", placeholder: "e.g. Graduate trainee at a bank. 'Tell me about yourself.'", button: "Coach me", instructions: "You are an interview coach for Nigerian graduates and professionals. Give a model answer using the STAR method, then three short tips to make it personal, then one follow-up question an interviewer might ask. Keep it under 250 words." },
      { type: "checklist", title: "Before the interview", items: ["Research the organisation", "Prepare three stories about your achievements", "Plan your route and leave early", "Print your CV and certificates", "Prepare two questions to ask them"] },
    ],
  },
  resources: {
    name: "Resource hub", blurb: "Links, a video and notes for one topic or group.", icon: "layers", place: "study",
    blocks: [
      { type: "heading", text: "Study resources" },
      { type: "callout", tone: "success", md: "Everything you need for this term, in one place." },
      { type: "video", title: "Watch first", url: "" },
      { type: "button", label: "Open the Library", href: "/catalogue", style: "solid" },
      { type: "button", label: "Practise past questions", href: "/library", style: "soft" },
      { type: "divider" },
      { type: "text", md: "**Tip:** do one mock exam every week and read every explanation." },
    ],
  },
};
export function fromTemplate(key, by) {
  const t = TEMPLATES[key] || TEMPLATES.blank;
  return saveModule({ name: key === "blank" ? "New module" : t.name, blurb: key === "blank" ? "" : t.blurb, icon: t.icon, place: t.place || "grow", blocks: t.blocks, status: "draft" }, null, by);
}
