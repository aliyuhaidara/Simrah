import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { plainLength, unpackRow } from "./packing.js";
import { config } from "./config.js";
import { normalizePhone } from "./phoneKey.js";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'learner', daily_goal INTEGER NOT NULL DEFAULT 60, exam_date TEXT,
  created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS auth_attempts (bucket TEXT NOT NULL, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS auth_attempts_bucket ON auth_attempts(bucket, at);
CREATE TABLE IF NOT EXISTS invites (
  code_hash TEXT PRIMARY KEY, note TEXT, max_uses INTEGER NOT NULL DEFAULT 1, uses INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS packs (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL, error TEXT,
  engine TEXT NOT NULL DEFAULT 'builtin', word_count INTEGER NOT NULL DEFAULT 0, color INTEGER NOT NULL DEFAULT 0,
  exam_date TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS packs_user ON packs(user_id);
CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY, pack_id TEXT NOT NULL, user_id TEXT NOT NULL, filename TEXT NOT NULL, mime TEXT NOT NULL,
  kind TEXT NOT NULL, size INTEGER NOT NULL, stored_path TEXT NOT NULL, status TEXT NOT NULL, error TEXT,
  text TEXT, structure TEXT, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS sources_pack ON sources(pack_id);
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, pack_id TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL,
  progress INTEGER NOT NULL DEFAULT 0, message TEXT, attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status, created_at);
CREATE TABLE IF NOT EXISTS topics (
  id TEXT PRIMARY KEY, pack_id TEXT NOT NULL, ord INTEGER NOT NULL, title TEXT NOT NULL, source_text TEXT NOT NULL,
  word_count INTEGER NOT NULL, summary TEXT, explanation TEXT, key_points TEXT, terms TEXT, analogy TEXT, example TEXT,
  bites TEXT, engine TEXT NOT NULL DEFAULT 'builtin', created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS topics_pack ON topics(pack_id, ord);
CREATE TABLE IF NOT EXISTS cards (
  id TEXT PRIMARY KEY, topic_id TEXT NOT NULL, pack_id TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL,
  front TEXT NOT NULL, back TEXT NOT NULL, ease REAL NOT NULL DEFAULT 2.5, interval_days REAL NOT NULL DEFAULT 0,
  reps INTEGER NOT NULL DEFAULT 0, lapses INTEGER NOT NULL DEFAULT 0, due_at TEXT, last_reviewed_at TEXT, first_reviewed_at TEXT,
  suspended INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS cards_due ON cards(user_id, due_at);
CREATE INDEX IF NOT EXISTS cards_topic ON cards(topic_id);
CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY, topic_id TEXT NOT NULL, pack_id TEXT NOT NULL, type TEXT NOT NULL, prompt TEXT NOT NULL,
  options TEXT, answer TEXT NOT NULL, explanation TEXT, source_quote TEXT, difficulty INTEGER NOT NULL DEFAULT 2,
  engine TEXT NOT NULL DEFAULT 'builtin', created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS questions_topic ON questions(topic_id);
CREATE TABLE IF NOT EXISTS quiz_sessions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, pack_id TEXT NOT NULL, mode TEXT NOT NULL, question_ids TEXT NOT NULL,
  answers TEXT NOT NULL DEFAULT '{}', time_limit_s INTEGER, started_at TEXT NOT NULL, finished_at TEXT,
  score INTEGER, total INTEGER);
CREATE INDEX IF NOT EXISTS quiz_sessions_user ON quiz_sessions(user_id, started_at);
CREATE TABLE IF NOT EXISTS attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, question_id TEXT NOT NULL, topic_id TEXT NOT NULL,
  pack_id TEXT NOT NULL, correct INTEGER NOT NULL, mode TEXT NOT NULL, session_id TEXT, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS attempts_topic ON attempts(user_id, topic_id, created_at);
CREATE TABLE IF NOT EXISTS topic_progress (
  user_id TEXT NOT NULL, topic_id TEXT NOT NULL, pack_id TEXT NOT NULL, bites_done INTEGER NOT NULL DEFAULT 0,
  learned_at TEXT, last_seen_at TEXT NOT NULL, PRIMARY KEY (user_id, topic_id));
CREATE TABLE IF NOT EXISTS xp_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, amount INTEGER NOT NULL, reason TEXT NOT NULL,
  day TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS xp_user_day ON xp_events(user_id, day);
CREATE TABLE IF NOT EXISTS tutor_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, pack_id TEXT NOT NULL, role TEXT NOT NULL,
  content TEXT NOT NULL, citations TEXT, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS tutor_pack ON tutor_messages(user_id, pack_id, id);
CREATE TABLE IF NOT EXISTS ai_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, provider TEXT NOT NULL, model TEXT NOT NULL, purpose TEXT NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0, cached_input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0,
  search_requests INTEGER NOT NULL DEFAULT 0, image_count INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL,
  error TEXT, created_at TEXT NOT NULL);
-- v3.12.2 Portfolio application: a learner's project/showcase collections and the items in them.
CREATE TABLE IF NOT EXISTS portfolios (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, slug TEXT,
  summary TEXT, cover TEXT, status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS portfolios_user ON portfolios(user_id, updated_at);
CREATE TABLE IF NOT EXISTS portfolio_items (
  id TEXT PRIMARY KEY, portfolio_id TEXT NOT NULL, user_id TEXT NOT NULL,
  title TEXT NOT NULL, body TEXT, kind TEXT NOT NULL DEFAULT 'note',
  url TEXT, image TEXT, position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS portfolio_items_portfolio ON portfolio_items(portfolio_id, position);
-- v3.15 shared projects and files: one project store used by Chat, Work, Coding Agent and SIMCODE.
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL DEFAULT 'Untitled project',
  description TEXT NOT NULL DEFAULT '', conversation_id TEXT, source TEXT NOT NULL DEFAULT 'manual',
  version INTEGER NOT NULL DEFAULT 0, file_count INTEGER NOT NULL DEFAULT 0, bytes INTEGER NOT NULL DEFAULT 0,
  index_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS projects_user ON projects(user_id, updated_at);
CREATE TABLE IF NOT EXISTS project_files (
  project_id TEXT NOT NULL, path TEXT NOT NULL, user_id TEXT NOT NULL, content BLOB NOT NULL,
  size INTEGER NOT NULL DEFAULT 0, sha256 TEXT NOT NULL DEFAULT '', is_text INTEGER NOT NULL DEFAULT 1,
  language TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL, PRIMARY KEY (project_id, path));
CREATE INDEX IF NOT EXISTS project_files_user ON project_files(user_id);
CREATE TABLE IF NOT EXISTS project_versions (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL, user_id TEXT NOT NULL, version INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '', action TEXT NOT NULL DEFAULT '', snapshot BLOB NOT NULL,
  file_count INTEGER NOT NULL DEFAULT 0, bytes INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL,
  UNIQUE (project_id, version));
CREATE INDEX IF NOT EXISTS project_versions_project ON project_versions(project_id, version DESC);
CREATE TABLE IF NOT EXISTS project_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, project_id TEXT,
  action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS project_audit_project ON project_audit(project_id, id);
-- v3.16 transformation: multiple conversations per project, persistent messages, shared Project Library, persistent tasks.
CREATE TABLE IF NOT EXISTS project_conversations (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL, user_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT 'New chat', agent_id TEXT NOT NULL DEFAULT 'auto',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS project_conversations_project ON project_conversations(project_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS project_messages (
  id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, project_id TEXT NOT NULL, user_id TEXT NOT NULL,
  role TEXT NOT NULL, content TEXT NOT NULL DEFAULT '', agent_id TEXT NOT NULL DEFAULT '',
  meta_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS project_messages_conversation ON project_messages(conversation_id, created_at);
CREATE TABLE IF NOT EXISTS project_library_items (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL, user_id TEXT NOT NULL,
  folder TEXT NOT NULL DEFAULT '', name TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'uploads',
  mime TEXT NOT NULL DEFAULT '', size INTEGER NOT NULL DEFAULT 0, sha256 TEXT NOT NULL DEFAULT '',
  content BLOB, is_text INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1,
  source TEXT NOT NULL DEFAULT 'upload', conversation_id TEXT, agent_id TEXT NOT NULL DEFAULT '',
  extraction_json TEXT NOT NULL DEFAULT '{}', summary TEXT NOT NULL DEFAULT '', searchable TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS project_library_path ON project_library_items(project_id, folder, name);
CREATE INDEX IF NOT EXISTS project_library_project ON project_library_items(project_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS project_library_folders (
  project_id TEXT NOT NULL, user_id TEXT NOT NULL, folder TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (project_id, folder));
CREATE TABLE IF NOT EXISTS project_library_versions (
  id TEXT PRIMARY KEY, item_id TEXT NOT NULL, project_id TEXT NOT NULL, user_id TEXT NOT NULL,
  version INTEGER NOT NULL, name TEXT NOT NULL DEFAULT '', folder TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0, sha256 TEXT NOT NULL DEFAULT '', content BLOB, extraction_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL, UNIQUE (item_id, version));
CREATE TABLE IF NOT EXISTS project_tasks (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL, user_id TEXT NOT NULL, conversation_id TEXT, run_id TEXT,
  label TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'pending', agent_id TEXT NOT NULL DEFAULT '',
  after TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '',
  output TEXT NOT NULL DEFAULT '', meta_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS project_tasks_project ON project_tasks(project_id, created_at DESC);
CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT, conversation_id TEXT,
  agent_id TEXT NOT NULL DEFAULT '', agents_json TEXT NOT NULL DEFAULT '[]', mode TEXT NOT NULL DEFAULT 'auto',
  status TEXT NOT NULL DEFAULT 'planning', plan_json TEXT NOT NULL DEFAULT '{}', result_json TEXT NOT NULL DEFAULT '{}',
  error TEXT NOT NULL DEFAULT '', duration_ms INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS agent_runs_project ON agent_runs(project_id, created_at DESC);
CREATE TABLE IF NOT EXISTS workflow_runs (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT, conversation_id TEXT,
  workflow_id TEXT NOT NULL, workflow_version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'running', input TEXT NOT NULL DEFAULT '', output TEXT NOT NULL DEFAULT '',
  graph_json TEXT NOT NULL DEFAULT '{}', steps_json TEXT NOT NULL DEFAULT '{}', error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS workflow_runs_user ON workflow_runs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS workflow_runs_project ON workflow_runs(project_id, created_at DESC);
CREATE TABLE IF NOT EXISTS config_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, area TEXT NOT NULL, version INTEGER NOT NULL, data_json TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '', by_admin TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS config_versions_area ON config_versions(area, version DESC);
CREATE TABLE IF NOT EXISTS execution_spans (
  id TEXT PRIMARY KEY, run_id TEXT NOT NULL DEFAULT '', parent_run_id TEXT, workflow_id TEXT, node_id TEXT, tool_id TEXT, agent_id TEXT,
  user_id TEXT, kind TEXT NOT NULL DEFAULT 'agent', name TEXT NOT NULL DEFAULT '', started_at TEXT NOT NULL, ended_at TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'running', retry INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0, cost_usd REAL, cost_available INTEGER NOT NULL DEFAULT 1,
  cache_status TEXT NOT NULL DEFAULT '', error_class TEXT NOT NULL DEFAULT '', summary_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS execution_spans_run ON execution_spans(run_id, started_at);
CREATE INDEX IF NOT EXISTS execution_spans_created ON execution_spans(created_at DESC);
CREATE TABLE IF NOT EXISTS tool_cache (
  key TEXT PRIMARY KEY, tool_id TEXT NOT NULL, tool_version TEXT NOT NULL DEFAULT '1', args_hash TEXT NOT NULL DEFAULT '',
  user_id TEXT NOT NULL DEFAULT '', project_id TEXT, file_version TEXT, config_version TEXT, result_json TEXT NOT NULL DEFAULT '{}',
  ok INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, expires_at TEXT NOT NULL DEFAULT '', hits INTEGER NOT NULL DEFAULT 0, last_hit_at TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS tool_cache_project ON tool_cache(project_id);
CREATE TABLE IF NOT EXISTS workflow_approvals (
  id TEXT PRIMARY KEY, run_id TEXT NOT NULL, node_id TEXT NOT NULL, workflow_id TEXT NOT NULL DEFAULT '', workflow_version INTEGER NOT NULL DEFAULT 1,
  decision TEXT NOT NULL, approver_id TEXT NOT NULL, comment TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS workflow_approvals_run ON workflow_approvals(run_id, created_at);
CREATE TABLE IF NOT EXISTS workflow_node_runs (
  id TEXT PRIMARY KEY, run_id TEXT NOT NULL, node_id TEXT NOT NULL, attempt INTEGER NOT NULL DEFAULT 1, idempotency_key TEXT NOT NULL DEFAULT '',
  intent TEXT NOT NULL DEFAULT '', started_at TEXT NOT NULL DEFAULT '', completed_at TEXT NOT NULL DEFAULT '', input_hash TEXT NOT NULL DEFAULT '',
  output_ref TEXT NOT NULL DEFAULT '', side_effect_status TEXT NOT NULL DEFAULT 'unknown', status TEXT NOT NULL DEFAULT 'pending',
  error TEXT NOT NULL DEFAULT '', retry_eligible INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS workflow_node_runs_run ON workflow_node_runs(run_id, node_id, attempt);
CREATE TABLE IF NOT EXISTS tool_approvals (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT, run_id TEXT NOT NULL DEFAULT '', tool_id TEXT NOT NULL, args_hash TEXT NOT NULL,
  created_at TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT NOT NULL DEFAULT '');
`;

/** Additive migrations: each column is added once, so upgrades never touch existing data. */
function migrate(c) {
  const add = (table, column, def) => {
    const have = c.prepare(`PRAGMA table_info(${table})`).all().some((r) => r.name === column);
    if (!have) c.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
  };
  add("projects", "instructions", "TEXT NOT NULL DEFAULT ''");
  add("projects", "default_agent", "TEXT NOT NULL DEFAULT 'auto'");
  add("projects", "archived_at", "TEXT");
  add("users", "profile", "TEXT");
  add("users", "avatar", "TEXT"); // base64 JPEG, ~256px
  add("users", "avatar_at", "TEXT");
  add("topics", "source_id", "TEXT");
  add("users", "plan", "TEXT"); // free | plus | pro | team (only used when BILLING=on)
  add("users", "plan_until", "TEXT");
  add("users", "timezone", "TEXT");
  add("ai_usage", "cached_input_tokens", "INTEGER NOT NULL DEFAULT 0");
  add("ai_usage", "search_requests", "INTEGER NOT NULL DEFAULT 0");
  add("ai_usage", "image_count", "INTEGER NOT NULL DEFAULT 0");
  add("ai_usage", "duration_ms", "INTEGER"); // v2.41 how long each AI call took (Developer → AI)
  add("ai_usage", "first_ms", "INTEGER"); // v3.15 streaming first-token latency (ms from dispatch to first token)
  // v2.88.1 each call's priced cost is frozen when it is logged, so changing provider, model or price later never rewrites
  // what a learner already cost. NULL on older rows, which are still priced from their tokens as before.
  add("ai_usage", "cost_token_usd", "REAL");
  add("ai_usage", "cost_ground_usd", "REAL");
  add("ai_usage", "cost_image_usd", "REAL");
  // 1 = counted as settled/not owed to the current provider (e.g. a free trial elsewhere). The row and its cost stay in every history.
  add("ai_usage", "settled", "INTEGER NOT NULL DEFAULT 0");
  // v2.89 one phone number, one Simrah account. users.phone_key holds the number in international form; the unique index
  // makes a second account with the same number impossible. Older duplicates: the earliest account keeps the number, the
  // later ones are asked for a new one (their old value is kept in the setting "phoneDuplicates" for an administrator).
  add("users", "phone_key", "TEXT");
  {
    const dupes = [];
    const rows = c.prepare("SELECT id, profile FROM users WHERE phone_key IS NULL AND profile IS NOT NULL ORDER BY created_at, id").all();
    const taken = new Set(c.prepare("SELECT phone_key FROM users WHERE phone_key IS NOT NULL").all().map((r) => r.phone_key));
    for (const r of rows) {
      let p; try { p = JSON.parse(r.profile); } catch { continue; }
      const key = normalizePhone(p?.phone);
      if (!key) continue;
      if (taken.has(key)) { dupes.push({ userId: r.id, phone: key }); delete p.phone; c.prepare("UPDATE users SET profile=? WHERE id=?").run(JSON.stringify(p), r.id); continue; }
      taken.add(key); c.prepare("UPDATE users SET phone_key=? WHERE id=?").run(key, r.id);
    }
    if (dupes.length) { try { const old = JSON.parse(c.prepare("SELECT value FROM settings WHERE key='phoneDuplicates'").get()?.value || "[]"); c.prepare("INSERT INTO settings (key, value) VALUES ('phoneDuplicates', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify([...old, ...dupes])); } catch { /* settings table not made yet */ } }
    c.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_phone_key ON users(phone_key) WHERE phone_key IS NOT NULL");
  }
  c.exec(`CREATE TABLE IF NOT EXISTS school_lesson_drafts (
    id TEXT PRIMARY KEY, school_key TEXT NOT NULL, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', content TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'detail', source TEXT NOT NULL DEFAULT 'manual', book_id TEXT, section_id TEXT, pages TEXT,
    created_by TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS school_lesson_drafts_key ON school_lesson_drafts(school_key,created_at);
    CREATE TABLE IF NOT EXISTS school_textbook_mappings (
    id TEXT PRIMARY KEY, school_key TEXT NOT NULL, subtopic TEXT NOT NULL, book_id TEXT NOT NULL, section_id TEXT NOT NULL,
    page_start INTEGER, page_end INTEGER, created_by TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS school_textbook_map_key ON school_textbook_mappings(school_key,subtopic);`);
  add("school_lesson_drafts", "topic_id", "TEXT");
  add("school_lesson_drafts", "publish_mode", "TEXT NOT NULL DEFAULT 'append'");
  c.exec(`CREATE TABLE IF NOT EXISTS training_programs (
    id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, organization_type TEXT NOT NULL,
    organization TEXT NOT NULL, logo TEXT, modules TEXT NOT NULL DEFAULT '[]', sections TEXT NOT NULL DEFAULT '[]',
    course_ids TEXT NOT NULL DEFAULT '[]', certificate_title TEXT NOT NULL, certificate_issuer TEXT NOT NULL,
    certificate_body TEXT NOT NULL, certificate_colour TEXT NOT NULL DEFAULT 'teal', preview_title TEXT, preview_description TEXT,
    certificate_kicker TEXT, certificate_presented TEXT, certificate_sign_name TEXT, certificate_sign_role TEXT, certificate_note TEXT,
    status TEXT NOT NULL DEFAULT 'published', created_by TEXT NOT NULL,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, manage_token TEXT, seat_credits INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX IF NOT EXISTS training_programs_status ON training_programs(status, updated_at);
  CREATE TABLE IF NOT EXISTS training_program_enrollments (
    program_id TEXT NOT NULL, user_id TEXT NOT NULL, joined_at TEXT NOT NULL, username TEXT, PRIMARY KEY (program_id, user_id));
  CREATE INDEX IF NOT EXISTS training_program_enrollments_user ON training_program_enrollments(user_id, joined_at);`);
  add("training_programs", "manage_token", "TEXT");
  add("training_programs", "seat_credits", "INTEGER NOT NULL DEFAULT 0");
  add("training_programs", "certificate_colour", "TEXT NOT NULL DEFAULT 'teal'");
  add("training_programs", "preview_title", "TEXT");
  add("training_programs", "preview_description", "TEXT");
  add("training_programs", "certificate_kicker", "TEXT");
  add("training_programs", "certificate_presented", "TEXT");
  add("training_programs", "certificate_sign_name", "TEXT");
  add("training_programs", "certificate_sign_role", "TEXT");
  add("training_programs", "certificate_note", "TEXT");
  add("training_programs", "feature_ids", "TEXT NOT NULL DEFAULT '[]'");
  add("training_program_enrollments", "username", "TEXT");
  c.exec(`CREATE UNIQUE INDEX IF NOT EXISTS training_program_enrollments_username
    ON training_program_enrollments(program_id, username COLLATE NOCASE) WHERE username IS NOT NULL AND username<>'';
    CREATE TABLE IF NOT EXISTS training_program_code_aliases (
      code TEXT PRIMARY KEY, program_id TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS training_program_code_aliases_program ON training_program_code_aliases(program_id);
    CREATE TABLE IF NOT EXISTS training_program_admins (
      program_id TEXT NOT NULL, user_id TEXT NOT NULL, username TEXT NOT NULL,
      created_by TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (program_id, user_id));
    CREATE UNIQUE INDEX IF NOT EXISTS training_program_admins_username
      ON training_program_admins(program_id, username COLLATE NOCASE);
    CREATE INDEX IF NOT EXISTS training_program_admins_user ON training_program_admins(user_id, program_id);
    CREATE TABLE IF NOT EXISTS research_projects (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, question TEXT NOT NULL DEFAULT '', field TEXT NOT NULL DEFAULT '',
      level TEXT NOT NULL DEFAULT '', mode TEXT NOT NULL DEFAULT 'coauthor', stage TEXT NOT NULL DEFAULT 'idea', meta TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS research_projects_user ON research_projects(user_id, updated_at);
    CREATE TABLE IF NOT EXISTS research_items (
      id TEXT PRIMARY KEY, project_id TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
      data TEXT NOT NULL DEFAULT '{}', author TEXT NOT NULL DEFAULT 'learner', position INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS research_items_project ON research_items(project_id, kind, position);
    CREATE TABLE IF NOT EXISTS research_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT NOT NULL, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '');
    CREATE INDEX IF NOT EXISTS research_log_project ON research_log(project_id);
    CREATE TABLE IF NOT EXISTS research_manuscript (
      project_id TEXT NOT NULL, key TEXT NOT NULL, grp TEXT NOT NULL DEFAULT 'body', ord INTEGER NOT NULL DEFAULT 0, title TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'todo', data TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (project_id, key));
    CREATE TABLE IF NOT EXISTS research_layout (
      project_id TEXT PRIMARY KEY, data TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS research_trials (
      user_id TEXT PRIMARY KEY, starts_at TEXT NOT NULL, ends_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS research_subs (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, plan TEXT NOT NULL, interval TEXT NOT NULL DEFAULT 'month', starts_at TEXT NOT NULL, ends_at TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'admin', reference TEXT, revoked INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', created_by TEXT, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS research_subs_user ON research_subs(user_id, ends_at);
    CREATE UNIQUE INDEX IF NOT EXISTS research_subs_ref ON research_subs(reference) WHERE reference IS NOT NULL;
    CREATE TABLE IF NOT EXISTS cv_docs (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS cv_docs_user ON cv_docs(user_id, updated_at);
    CREATE TABLE IF NOT EXISTS recall_decks (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', level TEXT NOT NULL DEFAULT '', lang TEXT NOT NULL DEFAULT 'English',
      source TEXT NOT NULL DEFAULT '', share_code TEXT, copied_from TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS recall_decks_user ON recall_decks(user_id, updated_at);
    CREATE UNIQUE INDEX IF NOT EXISTS recall_decks_share ON recall_decks(share_code) WHERE share_code IS NOT NULL;
    CREATE TABLE IF NOT EXISTS recall_cards (
      id TEXT PRIMARY KEY, deck_id TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'flash', front TEXT NOT NULL, back TEXT NOT NULL DEFAULT '', options TEXT NOT NULL DEFAULT '[]',
      explanation TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS recall_cards_deck ON recall_cards(deck_id, position);
    CREATE TABLE IF NOT EXISTS recall_reviews (
      user_id TEXT NOT NULL, card_id TEXT NOT NULL, deck_id TEXT NOT NULL, due TEXT NOT NULL, stability REAL NOT NULL DEFAULT 0, difficulty REAL NOT NULL DEFAULT 5,
      reps INTEGER NOT NULL DEFAULT 0, lapses INTEGER NOT NULL DEFAULT 0, correct INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0, last TEXT, PRIMARY KEY (user_id, card_id));
    CREATE INDEX IF NOT EXISTS recall_reviews_due ON recall_reviews(user_id, due);
    CREATE TABLE IF NOT EXISTS recall_days (user_id TEXT NOT NULL, day TEXT NOT NULL, reviews INTEGER NOT NULL DEFAULT 0, correct INTEGER NOT NULL DEFAULT 0, xp INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day));
    -- v2.36 Simrah AI: what Simrah remembers about each person (they can see and delete it), their chat preferences,
    -- and a daily count for administrators. Conversations themselves stay on the person's phone.
    CREATE TABLE IF NOT EXISTS chat_memory (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS chat_memory_user ON chat_memory(user_id, created_at);
    CREATE TABLE IF NOT EXISTS chat_prefs (user_id TEXT PRIMARY KEY, memory INTEGER NOT NULL DEFAULT 1, ui TEXT NOT NULL DEFAULT '', style TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS chat_daily (day TEXT NOT NULL, user_id TEXT NOT NULL, asks INTEGER NOT NULL DEFAULT 0, tools INTEGER NOT NULL DEFAULT 0, web INTEGER NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, user_id));
    -- v2.59 Simrah Work: what each person ran (tasks done by tools or plugins with no AI, and the AI calls that were needed)
    CREATE TABLE IF NOT EXISTS work_daily (day TEXT NOT NULL, user_id TEXT NOT NULL, runs INTEGER NOT NULL DEFAULT 0, tasks INTEGER NOT NULL DEFAULT 0, tool INTEGER NOT NULL DEFAULT 0, plugin INTEGER NOT NULL DEFAULT 0, free INTEGER NOT NULL DEFAULT 0, ai INTEGER NOT NULL DEFAULT 0, ai_calls INTEGER NOT NULL DEFAULT 0, saved INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, user_id));
    CREATE TABLE IF NOT EXISTS training_program_requests (
      id TEXT PRIMARY KEY, program_id TEXT NOT NULL, user_id TEXT NOT NULL, feature TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL, resolved_at TEXT, resolved_by TEXT);
    CREATE INDEX IF NOT EXISTS training_program_requests_program ON training_program_requests(program_id, status);
    CREATE UNIQUE INDEX IF NOT EXISTS training_program_requests_open ON training_program_requests(program_id, user_id, feature) WHERE status='pending';
    CREATE TABLE IF NOT EXISTS training_program_signup_codes (
      code_hash TEXT PRIMARY KEY, program_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active',
      issued_at TEXT NOT NULL, expires_at TEXT NOT NULL, redeemed_by TEXT, redeemed_at TEXT, is_free INTEGER NOT NULL DEFAULT 0);

    CREATE INDEX IF NOT EXISTS training_program_signup_codes_status ON training_program_signup_codes(program_id, status, expires_at);
    CREATE TABLE IF NOT EXISTS organization_signup_orders (
      reference TEXT PRIMARY KEY, program_id TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL,
      username TEXT NOT NULL, phone TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL, completed_at TEXT);
    CREATE INDEX IF NOT EXISTS organization_signup_orders_program ON organization_signup_orders(program_id, status, created_at);`);
  add("training_program_signup_codes", "is_free", "INTEGER NOT NULL DEFAULT 0");
  add("chat_daily", "saved", "INTEGER NOT NULL DEFAULT 0"); // v2.41 chat answers given free (saved answers, free sources)
  add("chat_daily", "unrestricted", "INTEGER NOT NULL DEFAULT 0"); // v2.59 messages sent with unrestricted chat
  for (const row of c.prepare("SELECT id FROM training_programs WHERE manage_token IS NULL OR manage_token=''").all())
    c.prepare("UPDATE training_programs SET manage_token=? WHERE id=?").run(randomBytes(32).toString("base64url"), row.id);
  c.exec(`CREATE TABLE IF NOT EXISTS usage_wallets (
    user_id TEXT PRIMARY KEY, balance_kobo INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS usage_wallet_entries (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, program_id TEXT, reference TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL, amount_kobo INTEGER NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS usage_wallet_entries_user ON usage_wallet_entries(user_id, created_at);
  CREATE TABLE IF NOT EXISTS usage_wallet_holds (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, amount_kobo INTEGER NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS usage_wallet_holds_user ON usage_wallet_holds(user_id, created_at);`);
  c.prepare("INSERT OR IGNORE INTO usage_wallets (user_id,balance_kobo,updated_at) SELECT user_id,0,? FROM training_program_enrollments")
    .run(new Date().toISOString());
  add("users", "notify", "TEXT"); // JSON: { push, email, lead, dailyBriefs } — daily briefs default on; study reminders are opt-in
  add("users", "cal_token", "TEXT");
  c.exec(`CREATE TABLE IF NOT EXISTS study_slots (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, day INTEGER NOT NULL, start TEXT NOT NULL, minutes INTEGER NOT NULL,
    pack_id TEXT, focus TEXT, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS study_slots_user ON study_slots(user_id, day);
  CREATE TABLE IF NOT EXISTS push_subs (
    endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS push_subs_user ON push_subs(user_id);
  CREATE TABLE IF NOT EXISTS reminder_log (
    user_id TEXT NOT NULL, slot_id TEXT NOT NULL, day TEXT NOT NULL, sent_at TEXT NOT NULL, result TEXT,
    PRIMARY KEY (user_id, slot_id, day));
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS admin_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, admin_id TEXT NOT NULL, action TEXT NOT NULL, target TEXT, detail TEXT, created_at TEXT NOT NULL);`); // which uploaded file a lesson came from (lets a mixed course be split by file)
  add("topics", "skipped", "INTEGER NOT NULL DEFAULT 0");
  add("topics", "skip_reason", "TEXT");
  add("topics", "deep", "TEXT"); // JSON: understanding-first extras (why it matters, real-life, apply, teach-back, beyond the notes)
  add("sources", "sha", "TEXT");
  add("sources", "stored_size", "INTEGER NOT NULL DEFAULT 0");
  add("sources", "original_removed", "INTEGER NOT NULL DEFAULT 0");
  add("tutor_messages", "kind", "TEXT");
  add("jobs", "topic_id", "TEXT");
  // v0.5
  add("jobs", "ref", "TEXT"); // what a non-lesson job works on (e.g. a past-question set)
  add("sources", "job_id", "TEXT"); // the build that read this file, so an interrupted build can pick up where it stopped
  add("topics", "ai_pending", "INTEGER NOT NULL DEFAULT 0"); // 1 = stand-in lesson waiting for the AI engine
  add("topics", "ai_tries", "INTEGER NOT NULL DEFAULT 0"); // background upgrade attempts that failed (gives up after a few)
  add("questions", "origin", "TEXT NOT NULL DEFAULT 'lesson'"); // lesson | past (uploaded paper) | web (found online)
  add("questions", "meta", "TEXT"); // JSON: { setId, year, basis }
  add("attempts", "score", "REAL"); // share of the marks earned (written answers can be partly right)
  c.exec(`CREATE TABLE IF NOT EXISTS past_sets (
    id TEXT PRIMARY KEY, pack_id TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, hint TEXT,
    status TEXT NOT NULL, error TEXT, note TEXT, sources TEXT, stored_path TEXT, filename TEXT, file_kind TEXT, mime TEXT,
    count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, shared_from TEXT);
  CREATE INDEX IF NOT EXISTS past_sets_pack ON past_sets(pack_id, created_at);
  CREATE INDEX IF NOT EXISTS questions_pack_origin ON questions(pack_id, origin);
  CREATE TABLE IF NOT EXISTS solves (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, question TEXT NOT NULL, subject TEXT, answer TEXT, solution TEXT NOT NULL,
    extra TEXT, thread TEXT, mode TEXT, had_image INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS solves_user ON solves(user_id, created_at);`);
  add("past_sets", "shared_from", "TEXT");
  // v0.6 — the course catalogue: finished courses other learners can add without uploading or rebuilding.
  add("packs", "catalogue_id", "TEXT"); // set on a copy that was added from the catalogue
  add("packs", "private", "INTEGER NOT NULL DEFAULT 0"); // 1 = the owner said never to offer this course for the catalogue
  c.exec(`CREATE TABLE IF NOT EXISTS catalogue (
    id TEXT PRIMARY KEY, pack_id TEXT, owner_id TEXT NOT NULL, added_by TEXT, title TEXT NOT NULL, blurb TEXT, category TEXT NOT NULL DEFAULT 'other',
    institution TEXT, level TEXT, audience TEXT NOT NULL DEFAULT 'all', credit TEXT, status TEXT NOT NULL, note TEXT,
    featured INTEGER NOT NULL DEFAULT 0, lessons INTEGER NOT NULL DEFAULT 0, questions INTEGER NOT NULL DEFAULT 0,
    written INTEGER NOT NULL DEFAULT 0, past INTEGER NOT NULL DEFAULT 0, cards INTEGER NOT NULL DEFAULT 0, minutes INTEGER NOT NULL DEFAULT 0,
    outline TEXT, shas TEXT, stored_path TEXT, bytes INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1,
    adds INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, listed_at TEXT);
  CREATE INDEX IF NOT EXISTS catalogue_status ON catalogue(status, listed_at);
  CREATE INDEX IF NOT EXISTS catalogue_pack ON catalogue(pack_id);
  CREATE TABLE IF NOT EXISTS catalogue_adds (
    catalogue_id TEXT NOT NULL, user_id TEXT NOT NULL, pack_id TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL,
    PRIMARY KEY (catalogue_id, user_id));`);
  // v0.9 — weekly allowances in the pilot, extras an administrator grants, and learners' requests for more.
  add("jobs", "stats", "TEXT"); // JSON: { done, total } lessons, so the build screen can show real numbers
  add("users", "quota", "TEXT"); // JSON: { weekly: { courses?, solves? }, extra: { courses, solves } }
  c.exec(`CREATE TABLE IF NOT EXISTS quota_events (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, source TEXT NOT NULL, ref TEXT, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS quota_events_user ON quota_events(user_id, kind, created_at);
  CREATE TABLE IF NOT EXISTS quota_requests (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, reason TEXT, status TEXT NOT NULL,
    granted INTEGER, mode TEXT, note TEXT, decided_by TEXT, seen INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, decided_at TEXT);
  CREATE INDEX IF NOT EXISTS quota_requests_status ON quota_requests(status, created_at);
  CREATE INDEX IF NOT EXISTS quota_requests_user ON quota_requests(user_id, created_at);`);
  // v1.0 — Paystack subscriptions, suspended accounts, in-app notifications and achievements.
  add("users", "paystack_customer", "TEXT"); // CUS_… code
  add("users", "paystack_sub", "TEXT"); // SUB_… code of the current subscription
  add("users", "paystack_sub_status", "TEXT"); // active | non-renewing | cancelled | attention
  add("users", "paystack_email_token", "TEXT");
  add("users", "suspended", "INTEGER NOT NULL DEFAULT 0"); // 1 = cannot sign in (an administrator's decision)
  add("users", "badges", "TEXT"); // JSON: { id: earnedAtIso } achievements already earned (and shown)
  add("users", "last_seen", "TEXT");
  c.exec(`CREATE TABLE IF NOT EXISTS broadcasts (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT, url TEXT, occasion TEXT,
    email INTEGER NOT NULL DEFAULT 0, banner INTEGER NOT NULL DEFAULT 0, tone TEXT, include_admins INTEGER NOT NULL DEFAULT 0,
    send_at TEXT NOT NULL, status TEXT NOT NULL, sent_at TEXT, app_count INTEGER NOT NULL DEFAULT 0, email_count INTEGER NOT NULL DEFAULT 0,
    email_failed INTEGER NOT NULL DEFAULT 0, note TEXT, created_by TEXT, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS broadcasts_due ON broadcasts(status, send_at);`); // v1.2 — when they last used the app (command centre: who is online)
  add("broadcasts", "target", "TEXT"); // v1.12 JSON { userIds: [...] }: a message to chosen learners only (null = everyone)
  add("broadcasts", "failures", "TEXT"); // v1.21.1 JSON [{ name, email, error }]: who an email could not be sent to, and why
  add("broadcasts", "attachment", "TEXT"); // v1.16 JSON { id, name, size }: a PDF (a flyer) sent with the email
  c.exec(`CREATE TABLE IF NOT EXISTS assistant_gaps (
    key TEXT PRIMARY KEY, question TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 1, first_at TEXT NOT NULL, last_at TEXT NOT NULL, resolved INTEGER NOT NULL DEFAULT 0);`); // v1.4 — questions Simrah couldn't answer
  c.exec(`CREATE TABLE IF NOT EXISTS payments (
    reference TEXT PRIMARY KEY, user_id TEXT, email TEXT, plan TEXT, interval TEXT, amount INTEGER NOT NULL DEFAULT 0, currency TEXT,
    status TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'checkout', paid_at TEXT, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS payments_user ON payments(user_id, created_at);
  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT, url TEXT, day TEXT,
    created_at TEXT NOT NULL, read_at TEXT);
  CREATE INDEX IF NOT EXISTS notifications_user ON notifications(user_id, created_at);
  CREATE INDEX IF NOT EXISTS notifications_kind ON notifications(user_id, kind, day);`);
  // v1.5 — school courses built from the curriculum (lessons kept for the next learner), and support requests.
  add("packs", "syllabus", "TEXT");
  add("packs", "uni_course", "TEXT"); // v1.44 an administrator's upload for a university course, listed in the catalogue when built // JSON { subject, track, cls, count } for a course built from the curriculum
  c.exec(`CREATE TABLE IF NOT EXISTS syllabus_lessons (
    key TEXT PRIMARY KEY, subject TEXT NOT NULL, cls TEXT, title TEXT NOT NULL, lesson TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS syllabus_lessons_subject ON syllabus_lessons(subject);
  CREATE TABLE IF NOT EXISTS support_tickets (
    id TEXT PRIMARY KEY, user_id TEXT, name TEXT, email TEXT, topic TEXT NOT NULL, message TEXT NOT NULL, page TEXT, device TEXT,
    status TEXT NOT NULL DEFAULT 'open', reply TEXT, replied_by TEXT, replied_at TEXT, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS support_tickets_status ON support_tickets(status, created_at);
  CREATE INDEX IF NOT EXISTS support_tickets_user ON support_tickets(user_id, created_at);`);
  // v1.6 — school subjects go into the catalogue once built, so the next learner gets them straight away.
  add("catalogue", "school_key", "TEXT"); // "subject|track|class" for a subject built from the curriculum
  c.exec("CREATE INDEX IF NOT EXISTS catalogue_school ON catalogue(school_key)");
  // v1.6.1 — subjects an administrator built for the catalogue belong to the catalogue ("system"), not to the
  // administrator's own library. Moves the ones built with 1.6.0 once.
  if (!c.prepare("SELECT 1 FROM settings WHERE key='v161_school_owner'").get()) {
    const ids = c.prepare("SELECT p.id FROM packs p JOIN users u ON u.id=p.user_id WHERE u.role='admin' AND p.syllabus IS NOT NULL AND p.catalogue_id IS NULL").all().map((r) => r.id);
    for (const id of ids) {
      c.prepare("UPDATE packs SET user_id='system' WHERE id=?").run(id);
      c.prepare("UPDATE cards SET user_id='system' WHERE pack_id=?").run(id);
      c.prepare("UPDATE catalogue SET owner_id='system' WHERE pack_id=? AND school_key IS NOT NULL").run(id);
    }
    c.prepare("INSERT INTO settings (key, value) VALUES ('v161_school_owner', ?)").run(String(ids.length));
  }
  // v1.7 — animated lessons (storyboards), course summaries, invitations and quiz challenges.
  c.exec(`CREATE TABLE IF NOT EXISTS storyboards (
    key TEXT PRIMARY KEY, subject TEXT, title TEXT NOT NULL, board TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, views INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS course_summaries (
    key TEXT PRIMARY KEY, markdown TEXT NOT NULL, lessons INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS challenges (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, topic_id TEXT, pack_id TEXT, title TEXT NOT NULL, questions TEXT NOT NULL,
    owner_score INTEGER, plays INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS challenges_user ON challenges(user_id, created_at);
  CREATE TABLE IF NOT EXISTS challenge_plays (
    id TEXT PRIMARY KEY, challenge_id TEXT NOT NULL, user_id TEXT, name TEXT, score INTEGER NOT NULL, total INTEGER NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS challenge_plays_challenge ON challenge_plays(challenge_id, created_at);`);
  add("users", "ref_code", "TEXT"); // the learner's own invitation code (made the first time they open "Invite friends")
  add("users", "referred_by", "TEXT"); // who invited them
  add("users", "ref_rewarded", "INTEGER NOT NULL DEFAULT 0"); // 1 once both sides got the reward for this invitation
  c.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_ref_code ON users(ref_code)");
  // v1.8 — Islamic books (built by administrators only), certificate exams and digital certificates.
  add("packs", "kind", "TEXT"); // "islamic" for an Islamic book (read, understand, then the book exam)
  add("packs", "book", "TEXT");
  add("packs", "title_auto", "INTEGER NOT NULL DEFAULT 0"); // 1 = nobody typed a name: Simrah names it from the file (v1.8.3) // JSON { author, topic, blurb, url, licence } for an Islamic book
  add("catalogue", "kind", "TEXT"); // "islamic" for an Islamic book entry (its own catalogue section)
  c.exec(`CREATE TABLE IF NOT EXISTS cert_attempts (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, pack_id TEXT NOT NULL, questions TEXT NOT NULL, score INTEGER, total INTEGER NOT NULL,
    passed INTEGER NOT NULL DEFAULT 0, started_at TEXT NOT NULL, finished_at TEXT);
  CREATE INDEX IF NOT EXISTS cert_attempts_user ON cert_attempts(user_id, pack_id, started_at);
  CREATE TABLE IF NOT EXISTS deen_knowledge (id TEXT PRIMARY KEY, subject TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL, by_user TEXT);
  CREATE TABLE IF NOT EXISTS deen_knowledge_done (user_id TEXT NOT NULL, lesson_id TEXT NOT NULL, score INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (user_id, lesson_id));
  CREATE TABLE IF NOT EXISTS deen_cycles (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, start_day TEXT NOT NULL, end_day TEXT, note TEXT, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS deen_cycles_user ON deen_cycles(user_id, start_day);
  CREATE TABLE IF NOT EXISTS lesson_languages (key TEXT NOT NULL, lang TEXT NOT NULL, markdown TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (key, lang));
  CREATE TABLE IF NOT EXISTS moods (user_id TEXT NOT NULL, day TEXT NOT NULL, mood TEXT NOT NULL, lighter INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL, PRIMARY KEY (user_id, day));
  CREATE TABLE IF NOT EXISTS focus_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, pack_id TEXT, minutes INTEGER NOT NULL, started_at TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS focus_sessions_user ON focus_sessions(user_id, created_at);
  CREATE TABLE IF NOT EXISTS password_resets (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT, by_admin TEXT);
  CREATE TABLE IF NOT EXISTS traffic (day TEXT NOT NULL, route TEXT NOT NULL, requests INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, raw INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, route));
  CREATE TABLE IF NOT EXISTS promo_mocks (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, questions TEXT NOT NULL, total INTEGER NOT NULL, minutes INTEGER NOT NULL,
    score INTEGER, passed INTEGER NOT NULL DEFAULT 0, answers TEXT, started_at TEXT NOT NULL, finished_at TEXT);
  CREATE INDEX IF NOT EXISTS promo_mocks_user ON promo_mocks(user_id, started_at);
  CREATE TABLE IF NOT EXISTS certificates (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, title TEXT NOT NULL, name TEXT NOT NULL,
    detail TEXT, score INTEGER, issued_at TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0);
  CREATE UNIQUE INDEX IF NOT EXISTS certificates_once ON certificates(user_id, kind, ref);`);
  // v1.9 — answers kept and reused (Quick Solve, web past questions), examiner marking, parent reports, WhatsApp.
  c.exec(`CREATE TABLE IF NOT EXISTS answer_bank (
    key TEXT PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL, hits INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, used_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS answer_bank_used ON answer_bank(kind, used_at);
  CREATE TABLE IF NOT EXISTS markings (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, question TEXT NOT NULL, subject TEXT, exam TEXT, score REAL, total REAL, result TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS markings_user ON markings(user_id, created_at);
  CREATE TABLE IF NOT EXISTS parent_reports (
    user_id TEXT NOT NULL, week TEXT NOT NULL, sent_at TEXT NOT NULL, result TEXT, PRIMARY KEY (user_id, week));
  CREATE TABLE IF NOT EXISTS wa_seen (id TEXT PRIMARY KEY, at TEXT NOT NULL);`);
  add("users", "parent", "TEXT"); // JSON { name, email, phone, on, token } — the parent or guardian who gets the weekly report
  add("users", "wa_phone", "TEXT"); // WhatsApp number in digits (2348012345678), set when the learner connects
  add("users", "wa", "TEXT"); // JSON { code, quiz, quizAt, lastIn, state } — WhatsApp link code, morning quiz and quiz in progress
  c.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_wa_phone ON users(wa_phone) WHERE wa_phone IS NOT NULL");
  // v1.10 — institutions learners added (approved by an administrator), the future-ready track, and Study Circles.
  c.exec(`CREATE TABLE IF NOT EXISTS institution_requests (
    id TEXT PRIMARY KEY, user_id TEXT, type TEXT NOT NULL, name TEXT NOT NULL, short TEXT, state TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL, decided_at TEXT, decided_by TEXT);
  CREATE INDEX IF NOT EXISTS institution_requests_status ON institution_requests(status, created_at);
  CREATE TABLE IF NOT EXISTS future_cache (
    key TEXT PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL, hits INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS career_searches (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, cache_key TEXT NOT NULL, status TEXT NOT NULL,
    data TEXT, error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS career_searches_cache ON career_searches(user_id, cache_key, status, created_at);
  CREATE TABLE IF NOT EXISTS future_progress (
    user_id TEXT NOT NULL, item TEXT NOT NULL, done_at TEXT NOT NULL, PRIMARY KEY (user_id, item));
  CREATE TABLE IF NOT EXISTS circles (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, about TEXT, created_at TEXT NOT NULL, last_post_at TEXT);
  CREATE TABLE IF NOT EXISTS circle_members (
    circle_id TEXT NOT NULL, user_id TEXT NOT NULL, joined_at TEXT NOT NULL, seen_at TEXT, PRIMARY KEY (circle_id, user_id));
  CREATE INDEX IF NOT EXISTS circle_members_user ON circle_members(user_id);
  CREATE TABLE IF NOT EXISTS circle_posts (
    id TEXT PRIMARY KEY, circle_id TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, author TEXT NOT NULL,
    replies INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, last_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS circle_posts_circle ON circle_posts(circle_id, last_at);
  CREATE TABLE IF NOT EXISTS circle_replies (
    id TEXT PRIMARY KEY, post_id TEXT NOT NULL, user_id TEXT NOT NULL, body TEXT NOT NULL, author TEXT NOT NULL, helpful INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS circle_replies_post ON circle_replies(post_id, created_at);
  CREATE TABLE IF NOT EXISTS circle_helpful (reply_id TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (reply_id, user_id));
  CREATE TABLE IF NOT EXISTS circle_reports (
    id TEXT PRIMARY KEY, target TEXT NOT NULL, target_id TEXT NOT NULL, reporter_id TEXT NOT NULL, reason TEXT NOT NULL, note TEXT, status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL, decided_at TEXT, decided_by TEXT,
    UNIQUE (target_id, reporter_id));
  CREATE INDEX IF NOT EXISTS circle_reports_status ON circle_reports(status, created_at);
  CREATE TABLE IF NOT EXISTS circle_blocks (user_id TEXT NOT NULL, blocked_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, blocked_id));`);
  // v1.37 — private goals, four-week actions and learner-owned evidence notes.
  c.exec(`CREATE TABLE IF NOT EXISTS growth_plans (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, domain TEXT NOT NULL, outcome TEXT NOT NULL,
    target_date TEXT, plan TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', reflection TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_at TEXT);
  CREATE INDEX IF NOT EXISTS growth_plans_user_status ON growth_plans(user_id, status, updated_at);`);
  // v2.50 Skill Hub: a learner's saved resources.
  c.exec(`CREATE TABLE IF NOT EXISTS skill_saves (user_id TEXT NOT NULL, key TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL, provider TEXT NOT NULL DEFAULT '', about TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, PRIMARY KEY (user_id, key));`);
  add("users", "access", "TEXT"); // v1.29 JSON { unlimited, features: { key: true|false }, note } set by an administrator
  add("users", "future", "TEXT"); // JSON { plan, planStarted, day, made } — the future-ready plan being followed, and new pieces made today
  add("users", "career", "TEXT"); // JSON { cv, cvAt, cgpa, passport: { on, token } } — v1.12 career kit
  add("users", "circles", "TEXT"); // JSON { on, joinedAt, banned, bannedAt, reason } — Study Circles opt-in, and an administrator's ban
  // v1.13 — oral exams with Simrah (spoken questions, spoken or typed answers) and the reasons behind mistakes.
  c.exec(`CREATE TABLE IF NOT EXISTS viva_sessions (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, pack_id TEXT NOT NULL, topic_ids TEXT NOT NULL, turns TEXT NOT NULL DEFAULT '[]',
    score INTEGER, report TEXT, created_at TEXT NOT NULL, finished_at TEXT);
  CREATE INDEX IF NOT EXISTS viva_user ON viva_sessions(user_id, created_at);
  CREATE TABLE IF NOT EXISTS mistake_notes (
    user_id TEXT NOT NULL, question_id TEXT NOT NULL, answer TEXT NOT NULL, result TEXT NOT NULL, created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, question_id, answer));
  CREATE TABLE IF NOT EXISTS welcome_mail (user_id TEXT PRIMARY KEY, status TEXT NOT NULL, created_at TEXT NOT NULL);`);
  // v1.15 — what a pasted link gave (article text or video captions), kept for a week and shared by everyone.
  c.exec(`CREATE TABLE IF NOT EXISTS link_cache (key TEXT PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL, hits INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);`);
  // v1.20 — the law library: the full text of a Nigerian law, added by an administrator, kept as sections.
  c.exec(`CREATE TABLE IF NOT EXISTS law_texts (id TEXT PRIMARY KEY, law_id TEXT NOT NULL, title TEXT NOT NULL, source TEXT, sections TEXT NOT NULL, chars INTEGER NOT NULL, added_by TEXT, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS idx_law_texts_law ON law_texts(law_id);`);
  // v1.21 — administrators pause and reorder background builds; pictures on messages; what Simrah learnt about a learner.
  add("jobs", "priority", "INTEGER NOT NULL DEFAULT 0");
  add("jobs", "paused_by", "TEXT");
  add("notifications", "image", "TEXT");
  add("users", "knowme", "TEXT"); // JSON: { answers: [{ id, q, a, at }], portrait, updatedAt }
  // v1.23 — My Deen: the learner's settings (place, method, reminders, bookmark), each day's tracker, and reminders sent.
  add("users", "deen", "TEXT");
  c.exec(`CREATE TABLE IF NOT EXISTS deen_days (user_id TEXT NOT NULL, day TEXT NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (user_id, day));
  CREATE TABLE IF NOT EXISTS deen_sent (user_id TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, sent_at TEXT NOT NULL, PRIMARY KEY (user_id, day, kind));`);
  // v1.24 — My Deen grows: Simrah's note on the daily hadith (one a day per learner), the admin's recordings of azkar
  // and duas, Nikah and Usrah circles (members by role, invites, sessions with attendance, leaving with approval, notes),
  // and administrators signing in as a learner to see what they see.
  c.exec(`CREATE TABLE IF NOT EXISTS deen_notes (user_id TEXT NOT NULL, day TEXT NOT NULL, hadith_id TEXT NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, day));
  CREATE TABLE IF NOT EXISTS usrah_groups (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, created_by TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS usrah_members (group_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL, joined_at TEXT NOT NULL, PRIMARY KEY (group_id, user_id));
  CREATE INDEX IF NOT EXISTS usrah_members_user ON usrah_members(user_id);
  CREATE TABLE IF NOT EXISTS usrah_invites (id TEXT PRIMARY KEY, group_id TEXT NOT NULL, code TEXT NOT NULL UNIQUE, role TEXT NOT NULL, invited_by TEXT NOT NULL, to_user TEXT, status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL, expires_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS usrah_invites_to ON usrah_invites(to_user, status);
  CREATE TABLE IF NOT EXISTS usrah_sessions (id TEXT PRIMARY KEY, group_id TEXT NOT NULL, lesson_id TEXT NOT NULL, status TEXT NOT NULL, started_by TEXT NOT NULL, created_at TEXT NOT NULL, live_at TEXT, done_at TEXT, data TEXT NOT NULL DEFAULT '{}');
  CREATE INDEX IF NOT EXISTS usrah_sessions_group ON usrah_sessions(group_id, created_at);
  CREATE TABLE IF NOT EXISTS usrah_attendance (session_id TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL, reason TEXT, decided_by TEXT, decision TEXT, at TEXT NOT NULL, PRIMARY KEY (session_id, user_id));
  CREATE TABLE IF NOT EXISTS usrah_leave (id TEXT PRIMARY KEY, group_id TEXT NOT NULL, user_id TEXT NOT NULL, reason TEXT, status TEXT NOT NULL, decided_by TEXT, created_at TEXT NOT NULL, decided_at TEXT);
  CREATE TABLE IF NOT EXISTS usrah_notes (id TEXT PRIMARY KEY, group_id TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS usrah_notes_group ON usrah_notes(group_id, created_at);`);
  // v3.6 signed-in devices, codes by email, two-step sign-in and passkeys (src/devices.js, src/signin.js, src/passkeys.js)
  for (const [col, def] of [["sid", "TEXT"], ["device", "TEXT"], ["dev_hash", "TEXT"], ["method", "TEXT"], ["last_at", "TEXT"], ["keep", "INTEGER"]]) add("sessions", col, def);
  c.exec(`CREATE TABLE IF NOT EXISTS signin_devices (user_id TEXT NOT NULL, dev_hash TEXT NOT NULL, label TEXT, first_at TEXT NOT NULL, last_at TEXT NOT NULL, trusted_until TEXT, PRIMARY KEY (user_id, dev_hash));
  CREATE TABLE IF NOT EXISTS signin_codes (ticket TEXT PRIMARY KEY, user_id TEXT NOT NULL DEFAULT '', purpose TEXT NOT NULL, code_hash TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, keep INTEGER NOT NULL DEFAULT 1, expires_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS signin_prefs (user_id TEXT PRIMARY KEY, two_step INTEGER NOT NULL DEFAULT 0, backup TEXT, updated_at TEXT);
  CREATE TABLE IF NOT EXISTS signin_log (user_id TEXT NOT NULL, at TEXT NOT NULL, method TEXT, device TEXT);
  CREATE INDEX IF NOT EXISTS signin_log_user ON signin_log(user_id, at);
  CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, label TEXT, alg INTEGER NOT NULL, jwk TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, transports TEXT, created_at TEXT NOT NULL, last_at TEXT);
  CREATE INDEX IF NOT EXISTS passkeys_user ON passkeys(user_id);
  CREATE TABLE IF NOT EXISTS passkey_challenges (hash TEXT PRIMARY KEY, kind TEXT NOT NULL, user_id TEXT NOT NULL DEFAULT '', expires_at TEXT NOT NULL);`);
  add("sessions", "admin_id", "TEXT"); // set when an administrator is signed in as this learner (Developer tools)
  add("study_slots", "activity", "TEXT"); // v1.24.1: what the session is for (a course, Deen Academy, a mock exam…); null = a course
  // v1.34 the module builder (pages an administrator makes without code), what learners send from them, and webhooks.
  c.exec(`CREATE TABLE IF NOT EXISTS custom_modules (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, icon TEXT, blurb TEXT, place TEXT NOT NULL DEFAULT 'grow', tone TEXT, audience TEXT NOT NULL DEFAULT '{}', blocks TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'draft', starts_at TEXT, ends_at TEXT, position INTEGER NOT NULL DEFAULT 0, created_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS module_entries (id TEXT PRIMARY KEY, module_id TEXT NOT NULL, block_id TEXT NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}', score REAL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (module_id, block_id, user_id));
  CREATE INDEX IF NOT EXISTS module_entries_module ON module_entries(module_id, block_id, updated_at);
  CREATE TABLE IF NOT EXISTS module_views (module_id TEXT NOT NULL, user_id TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 1, first_at TEXT NOT NULL, last_at TEXT NOT NULL, PRIMARY KEY (module_id, user_id));
  CREATE TABLE IF NOT EXISTS webhook_deliveries (id TEXT PRIMARY KEY, hook_id TEXT NOT NULL, event TEXT NOT NULL, url TEXT NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL, code INTEGER, ms INTEGER, error TEXT, tries INTEGER NOT NULL DEFAULT 0, next_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS webhook_deliveries_when ON webhook_deliveries(created_at);
  CREATE INDEX IF NOT EXISTS webhook_deliveries_retry ON webhook_deliveries(status, next_at);`);
  // v1.13 — the welcome email is for new learners: everyone who had already set up their profile counts as welcomed.
  if (!c.prepare("SELECT 1 FROM settings WHERE key='v113_welcomed'").get()) {
    c.prepare("INSERT OR IGNORE INTO welcome_mail (user_id, status, created_at) SELECT id, 'before-v1.13', ? FROM users WHERE profile LIKE '%\"onboarded\":true%'").run(new Date().toISOString());
    c.prepare("INSERT INTO settings (key, value) VALUES ('v113_welcomed', '1')").run();
  }
  // v1.10.1 — new prices: Secondary School ₦5,000 and Professional ₦6,000 a month (a saved older price is replaced once).
  if (!c.prepare("SELECT 1 FROM settings WHERE key='v1101_prices'").get()) {
    const row = c.prepare("SELECT value FROM settings WHERE key='plans'").get();
    if (row) {
      let plans = {};
      try { plans = JSON.parse(row.value) || {}; } catch { /* keep the defaults */ }
      for (const [id, price] of [["school", 5000], ["pro", 6000]]) if (plans[id]) Object.assign(plans[id], { price, yearly: price * 10 });
      c.prepare("UPDATE settings SET value=? WHERE key='plans'").run(JSON.stringify(plans));
    }
    c.prepare("INSERT INTO settings (key, value) VALUES ('v1101_prices', '1')").run();
  }
  // v1.6.1 — lessons that used up their AI tries while the AI was misconfigured (a wrong model name) get them back.
  if (!c.prepare("SELECT 1 FROM settings WHERE key='v161_ai_tries'").get()) {
    const r = c.prepare("UPDATE topics SET ai_tries=0 WHERE engine='builtin' AND skipped=0 AND ai_tries>0").run();
    c.prepare("INSERT INTO settings (key, value) VALUES ('v161_ai_tries', ?)").run(String(r.changes));
  }
  // v1.8.10 — the same for lessons that used them up while the AI provider was out of credit (402).
  if (!c.prepare("SELECT 1 FROM settings WHERE key='v1810_ai_tries'").get()) {
    const r = c.prepare("UPDATE topics SET ai_tries=0 WHERE engine='builtin' AND skipped=0 AND ai_tries>0").run();
    c.prepare("INSERT INTO settings (key, value) VALUES ('v1810_ai_tries', ?)").run(String(r.changes));
  }
  // v1.44 saved AI answers: the same request is answered from here instead of being paid for again (src/aiCache.js).
  c.exec(`CREATE TABLE IF NOT EXISTS ai_cache (
    key TEXT PRIMARY KEY, purpose TEXT NOT NULL, model TEXT NOT NULL, web INTEGER NOT NULL DEFAULT 0, text TEXT NOT NULL, sources TEXT,
    input_tokens INTEGER NOT NULL DEFAULT 0, cached_input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0,
    search_requests INTEGER NOT NULL DEFAULT 0, hits INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL, used_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS ai_cache_used ON ai_cache(used_at);
  CREATE TABLE IF NOT EXISTS ai_cache_hits (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, model TEXT NOT NULL, purpose TEXT NOT NULL,
    input_tokens INTEGER NOT NULL DEFAULT 0, cached_input_tokens INTEGER NOT NULL DEFAULT 0, output_tokens INTEGER NOT NULL DEFAULT 0,
    search_requests INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS ai_cache_hits_at ON ai_cache_hits(created_at);`);
  add("ai_cache", "cached_input_tokens", "INTEGER NOT NULL DEFAULT 0");
  add("ai_cache", "search_requests", "INTEGER NOT NULL DEFAULT 0");
  add("ai_cache_hits", "cached_input_tokens", "INTEGER NOT NULL DEFAULT 0");
  add("ai_cache_hits", "search_requests", "INTEGER NOT NULL DEFAULT 0");
  // v1.44 university course lists found on the web, and each course's outline (src/university.js).
  c.exec(`CREATE TABLE IF NOT EXISTS uni_courses (
    id TEXT PRIMARY KEY, search_key TEXT NOT NULL, institution TEXT NOT NULL, programme TEXT NOT NULL, level TEXT NOT NULL, semester TEXT,
    code TEXT, title TEXT NOT NULL, units TEXT, about TEXT, outline TEXT, outline_note TEXT, sources TEXT, catalogue_id TEXT, source TEXT NOT NULL DEFAULT 'web',
    created_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS uni_courses_key ON uni_courses(search_key);
  CREATE TABLE IF NOT EXISTS uni_searches (key TEXT PRIMARY KEY, institution TEXT, programme TEXT, level TEXT, semester TEXT, note TEXT, sources TEXT, web INTEGER NOT NULL DEFAULT 1, hits INTEGER NOT NULL DEFAULT 0, created_by TEXT, created_at TEXT NOT NULL);`);
  add("uni_courses", "outline_note", "TEXT");
  // v1.44.2 "Working and studying" is gone: those learners become working professionals. One who hadn't chosen an aim
  // gets Postgraduate study, keeping the university, course and level they gave. Anything still missing is asked once.
  c.exec(`UPDATE users SET profile = json_set(profile, '$.role', 'professional',
      '$.track', CASE WHEN COALESCE(json_extract(profile, '$.track'), '') = '' AND COALESCE(json_extract(profile, '$.programme'), json_extract(profile, '$.institution'), '') <> ''
        THEN 'Postgraduate study (MBA, Masters, PhD)' ELSE json_extract(profile, '$.track') END)
    WHERE json_valid(profile) AND json_extract(profile, '$.role') = 'both'`);
  c.exec(`UPDATE users SET profile = json_set(profile, '$.certification', TRIM(COALESCE(json_extract(profile, '$.award'), '') || CASE WHEN COALESCE(json_extract(profile, '$.programme'), '') <> '' THEN ' in ' || json_extract(profile, '$.programme') ELSE '' END, ' in'))
    WHERE json_valid(profile) AND json_extract(profile, '$.track') = 'Postgraduate study (MBA, Masters, PhD)' AND COALESCE(json_extract(profile, '$.certification'), '') = ''`);
}

/* v3.4 user IDs in the order people registered: SIM-00001 is the first account, and so on. The accounts that were here before
   are numbered by the date and time they registered. A trigger numbers every new one, whichever way it is made, and a number
   is never given twice, even after an account is deleted. The key inside the database (users.id) stays as it was, because
   everything a person owns hangs on it. */
function memberNumbers(c) {
  if (!c.prepare("PRAGMA table_info(users)").all().some((r) => r.name === "member_no")) c.exec("ALTER TABLE users ADD COLUMN member_no INTEGER");
  c.exec("CREATE TABLE IF NOT EXISTS member_count (one INTEGER PRIMARY KEY CHECK (one=1), n INTEGER NOT NULL)");
  c.exec("INSERT OR IGNORE INTO member_count (one, n) VALUES (1, (SELECT COALESCE(MAX(member_no),0) FROM users))");
  const waiting = c.prepare("SELECT id FROM users WHERE member_no IS NULL ORDER BY COALESCE(julianday(created_at), 0), created_at, rowid").all();
  if (waiting.length) {
    c.exec("BEGIN IMMEDIATE");
    try {
      let { n } = c.prepare("SELECT MAX(n, (SELECT COALESCE(MAX(member_no),0) FROM users)) AS n FROM member_count").get();
      const put = c.prepare("UPDATE users SET member_no=? WHERE id=?");
      for (const u of waiting) put.run(++n, u.id);
      c.prepare("UPDATE member_count SET n=?").run(n);
      c.exec("COMMIT");
    } catch (e) { c.exec("ROLLBACK"); throw e; }
  }
  c.exec(`CREATE UNIQUE INDEX IF NOT EXISTS users_member_no ON users(member_no);
    CREATE TRIGGER IF NOT EXISTS users_member_no AFTER INSERT ON users WHEN NEW.member_no IS NULL BEGIN
      UPDATE member_count SET n=n+1; UPDATE users SET member_no=(SELECT n FROM member_count) WHERE id=NEW.id; END;`);
}
/** The ID people see: SIM-00042. */
export const memberId = (n) => (Number(n) > 0 ? "SIM-" + String(n).padStart(5, "0") : "");

/** What somebody typed in a search box, as a user number ("SIM-00042", "sim 42", "42"), or -1 when it isn't one. */
export const memberNoOf = (q) => { const m = /^\s*(?:sim[\s-]*)?0*(\d{1,9})\s*$/i.exec(String(q || "")); return m ? Number(m[1]) : -1; };

let sqlite;
let inTx = false;

export function openDatabase(path = resolve(config.dataDir, "studyloop.sqlite")) {
  if (sqlite) return sqlite;
  if (path !== ":memory:") mkdirSync(resolve(path, ".."), { recursive: true });
  sqlite = new DatabaseSync(path);
  sqlite.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;");
  sqlite.exec(SCHEMA);
  migrate(sqlite);
  memberNumbers(sqlite);
  sqlite.function("plain_len", { deterministic: true }, plainLength); // v3.4 length() of a text that may be packed
  return sqlite;
}

export function closeDatabase() {
  sqlite?.close();
  sqlite = undefined;
}

const conn = () => sqlite ?? openDatabase();

export const db = {
  run: (sql, ...params) => conn().prepare(sql).run(...params),
  get: (sql, ...params) => unpackRow(conn().prepare(sql).get(...params)) ?? null,
  all: (sql, ...params) => { const rows = conn().prepare(sql).all(...params); for (const r of rows) unpackRow(r); return rows; },
  /** The rows as they are stored, packed texts left packed (storage.js). */
  raw: (sql, ...params) => conn().prepare(sql).all(...params),
  exec: (sql) => conn().exec(sql),
  tx(fn) {
    const c = conn();
    if (inTx) return fn(); // already inside a transaction: join it
    c.exec("BEGIN IMMEDIATE");
    inTx = true;
    try {
      const out = fn();
      c.exec("COMMIT");
      return out;
    } catch (error) {
      c.exec("ROLLBACK");
      throw error;
    } finally {
      inTx = false;
    }
  },
};

export const now = () => new Date().toISOString();
export const json = (v) => JSON.stringify(v ?? null);
export const parse = (s, fallback = null) => {
  if (s == null) return fallback;
  try {
    return JSON.parse(s);
  } catch {
    return fallback;
  }
};
