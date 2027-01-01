// v4.0 Simrah: one view over the capabilities that already exist — built-in tools, plugin tools and skills, free
// sources, her own document writing, starter templates, SIMCODE, Pocket Simrah and the AI itself. Every entry is
// derived from the definitions themselves (nothing here implements or replaces anything); it exists so routing and
// the administration screen can see what Simrah can do, how, at what cost, and with what requirements.
import { BUILTINS } from "./builtins.js";

// The same order chatFree.freeAnswer tries them in; `network` says whether answering needs a connection.
const FREE_SOURCES = [
  { id: "fx-rate", label: "Dollar ↔ naira rate", description: "Conversions and today's kept rate.", network: true },
  { id: "encyclopedia", label: "Encyclopedia", description: "\"What is…\", \"who was…\" questions from Wikipedia summaries.", network: true },
  { id: "news", label: "News headlines", description: "Latest headlines from the app's news feed.", network: true },
  { id: "hadith", label: "Hadith library", description: "Hadith about a topic from the local library.", network: false },
  { id: "knowledge", label: "Study knowledge", description: "Study methods and Nigerian exams from Simrah's notes.", network: false },
  { id: "answer-bank", label: "Saved solutions", description: "Questions already worked out in Quick Solve.", network: false },
  { id: "translate", label: "Translate", description: "Short translations into Simrah's languages.", network: true },
  { id: "recipe", label: "Recipes", description: "Cooking steps from Chef Simrah's kitchen.", network: true },
  { id: "saved-answer", label: "Shared saved answers", description: "A general question answered once and reused for everyone.", network: false },
];

// What author()/draft() write herself from the facts given, with no AI (engine.js ownDoc). Full prose still prefers the AI.
const OWN_DOCS = ["letters", "memos", "minutes", "invoices", "budgets", "plans", "slides"];
// The zero-AI project templates (public/js/code/kit.js WORDS, deduplicated).
const STARTERS = ["dashboard", "landing", "app", "scene3d", "motion"];

/**
 * plugins: the full plugin manager (anything with .list()), or null. Each entry:
 *   { id, kind, label, description, offline, network, cost, status, keywords? }
 * kinds: builtin · plugin-tool · skill · free-source · document · starter · coding-agent · pocket · ai
 */
export function buildCatalogue({ plugins = null } = {}) {
  const out = [];
  for (const t of BUILTINS) out.push({ id: t.id, kind: "builtin", label: t.label, description: t.desc, offline: true, network: false, cost: "free", status: "available" });
  try {
    for (const p of plugins?.list?.() || []) {
      const active = !!p.enabled && p.scope?.work !== false;
      const where = !p.enabled ? "disabled" : p.scope?.work === false ? "chat-only" : "active";
      for (const t of p.tools || []) out.push({ id: `plugin:${p.id}.${t.id}`, kind: "plugin-tool", label: `${t.label} (${p.name || p.id})`, description: t.description, keywords: t.keywords || [], offline: !p.network, network: !!p.network, cost: "free", status: where });
      for (const s of p.playbooks || []) out.push({ id: `skill:${p.id}.${s.id}`, kind: "skill", label: `${s.name} (${p.name || p.id})`, description: s.description, keywords: s.keywords || [], offline: true, network: false, cost: "free", status: where });
    }
  } catch { /* no plugin store: the rest stands */ }
  for (const s of FREE_SOURCES) out.push({ id: s.id, kind: "free-source", label: s.label, description: s.description, offline: !s.network, network: s.network, cost: "free", status: "available" });
  for (const d of OWN_DOCS) out.push({ id: `document:${d}`, kind: "document", label: d, description: `Written from the facts you give, without the AI.`, offline: true, network: false, cost: "free", status: "available" });
  for (const s of STARTERS) out.push({ id: `starter:${s}`, kind: "starter", label: `${s} project`, description: "A finished modern starter, built with no AI. Needs the Coding Agent and an open project.", offline: true, network: false, cost: "free", status: "coding-agent" });
  out.push(
    { id: "simcode", kind: "coding-agent", label: "SIMCODE coding agent", description: "Reads, edits, runs and tests the project open on this phone, with checkpoints and undo. The AI reasons out each change, so it needs a connection and counts as AI use.", offline: false, network: true, cost: "model", status: "coding-agent" },
    { id: "pocket", kind: "pocket", label: "Pocket Simrah", description: "A small language model running on the phone itself; chosen by device fit rules, falls back to the AI.", offline: true, network: false, cost: "free", status: "on-device" },
    { id: "ai", kind: "ai", label: "Simrah's AI", description: "The last route: reasoning and generation when no capability above can finish the task.", offline: false, network: true, cost: "model", status: "last-resort" },
  );
  return out;
}