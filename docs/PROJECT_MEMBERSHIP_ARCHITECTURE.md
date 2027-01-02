# Project membership architecture (design for a future release)

Status: **design + threat model only**. Sharing is **not implemented** in 3.16.1. Do not implement sharing by
merely adding a `members` field. Enabling sharing requires the RBAC enforcement and tenant-isolation tests below.

## Current state (3.16.1)

Projects, conversations, Project Library items/versions, tasks, runs, generated artifacts and workflow runs are
owned by a single `user_id`. Every API path scopes queries by `user_id` and project ownership (`ownProject` /
`getProject`), and cross-project access returns 404/403 with audit entries. Conversations are private to the owner.

## Target data model

```
project_members (
  project_id TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('owner','administrator','editor','contributor','viewer')),
  added_by   TEXT,
  added_at   TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (project_id, user_id)
)
project_invitations (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL, email TEXT NOT NULL, role TEXT NOT NULL,
  invited_by TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL,
  accepted_by TEXT, accepted_at TEXT, created_at TEXT NOT NULL
)
project_conversation_shares (
  conversation_id TEXT NOT NULL, user_id TEXT NOT NULL, permission TEXT NOT NULL DEFAULT 'view',
  shared_by TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (conversation_id, user_id)
)
project_audit_membership (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL, actor_id TEXT NOT NULL, action TEXT NOT NULL,
  target_user_id TEXT, detail_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL
)
```

`projects.user_id` remains the original owner (immutable for audit); the owner role is derived from it and is
always exactly one. Migration is additive: backfill one `project_members` row per existing project with role
`owner`; no existing row is rewritten or deleted in the same migration.

## Roles and permissions

| Capability | Owner | Administrator | Editor | Contributor | Viewer |
|---|:--:|:--:|:--:|:--:|:--:|
| View project metadata / settings | ✅ | ✅ | ✅ | ✅ | ✅ |
| Edit project settings & instructions | ✅ | ✅ | ❌ | ❌ | ❌ |
| Manage members / invitations | ✅ | ✅ | ❌ | ❌ | ❌ |
| Create/rename/delete conversations | ✅ | ✅ | ✅ | ✅ | ❌ |
| Read own or explicitly shared conversations | ✅ | ✅ (shared only) | ✅ (shared only) | ✅ (shared only) | ✅ (shared only) |
| Post messages in a conversation | ✅ | ✅ (shared, write) | ✅ (shared, write) | ✅ (shared, write) | ❌ |
| Upload / edit Library files | ✅ | ✅ | ✅ | ✅ (own uploads / contributor folders) | ❌ |
| Delete / restore Library versions | ✅ | ✅ | ✅ | ❌ | ❌ |
| Preview / download artifacts | ✅ | ✅ | ✅ | ✅ | ✅ (if shared) |
| Run workflows / agents | ✅ | ✅ | ✅ | ✅ | ❌ |
| Export project archive | ✅ | ✅ | ✅ | ❌ | ❌ |
| Restore project | ✅ | ❌ | ❌ | ❌ | ❌ |
| Delete project / transfer ownership | ✅ | ❌ | ❌ | ❌ | ❌ |
| Share project / change visibility | ✅ | ✅ (delegated) | ❌ | ❌ | ❌ |

Privacy rule: **conversations remain private by default**. Sharing a project or its Library grants access to the
shared Library, instructions and artifacts only — never to other members' private conversation messages, even if
the Library-relevant context came from that conversation. Shared Library permissions must not automatically
expose private conversation messages.

## Enforcement points (every path must call `effectiveAccess(user, projectId, capability)`)

1. All project routes (`GET/PATCH /api/projects/:id`, archive, overview, activity, tasks, conversations).
2. Conversation list/read/create/stream/delete (private unless `project_conversation_shares` grants access).
3. Project Library item list, get, preview, download, versions, restore, copy, move, rename, delete, export, import.
4. Library extraction (sync and AI) and chunk retrieval / `libraryContext`.
5. Artifact preview/download and generated deliverable links.
6. Project and Library export/restore archives.
7. Agent orchestration, workflows (run start/approve/cancel/resume), task/run trace inspection.
8. Search endpoints that span projects.
9. Admin APIs that act on behalf of a project must record both actor and effective role.

The permission check is centralised in one module (`src/projectAccess.js`) and checks membership + capability;
route handlers must not duplicate ad-hoc checks. Missing membership returns 404 (not 403) to avoid existence leak;
insufficient role returns 403 and is audited.

## Threat model (STRIDE summary)

- **Spoofing:** invitations use single-use hashed tokens with expiry; acceptance binds to the signed-in account
  matching the invited email; role changes require Owner/Administrator.
- **Tampering:** membership and sharing changes are audited; optimistic concurrency on role updates; no client-supplied
  role is trusted; export/restore cannot import memberships from an archive.
- **Repudiation:** `project_audit_membership` records actor, target, action and time; admin actions log actor email.
- **Information disclosure:** private conversations, private file versions, private artifacts, AI run metadata,
  traces and Library chunks must filter by effective access; downloads and previews go through the same check;
  caches (including tool cache keys) include effective user scope. Search must not leak titles/snippets across
  projects the caller cannot open.
- **Denial of service:** per-member upload/concurrency quotas; invitation rate limits.
- **Elevation of privilege:** Contributor cannot edit instructions (prompt-injection persistence) or run workflows
  (side effects); only Owner can delete/restore/transfer; admin overrides are audited; role hierarchy is a total order.

## Required tenant-isolation tests before enabling sharing UI

For each pair of users (member/outsider, viewer/editor, contributor/editor) assert across every API path:
list/read/download/export/restore/search/extraction/agent-run/workflow/trace returns 404/403 with no data leakage;
shared Library access never reveals private conversation messages; removing a member revokes immediately; role
changes take effect on the next request; archive export excludes other members' private conversations; cached
retrieval/tool results are not shared across users without shared scope.

## Migration plan

1. Additive tables + backfill `owner` rows, guarded by a feature flag `projectSharing` (default off).
2. Introduce `src/projectAccess.js`, route all existing checks through it; for single-owner projects behaviour is
   byte-for-byte identical (owner passes every capability).
3. Land tenant-isolation tests (must pass with flag off and on).
4. Only then enable invitation UI/API and the feature flag per environment.
5. Rollback: disable the flag and stop writing membership rows; existing `user_id` ownership still works and no data
   is lost. Tables are additive and ignored by 3.16.x.

## Deferred

Implementation of membership tables, invitations, sharing UI and RBAC enforcement is **not part of 3.16.1**; this
document plus feature-flag plan is the deliverable.
