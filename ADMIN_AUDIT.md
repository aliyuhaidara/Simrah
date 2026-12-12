# Administration audit (v2.65)

All 49 admin screens are reachable from the app. None is dead code. The problem is overlap: several screens show the
same numbers or settings in different places, and an admin has to know which one to open. Below is what overlaps and
the proposed merge. Nothing here has been removed yet: each merge changes where admins find things, so it needs your
approval first.

## Done in v2.65

- **Usage & cost reports** (`/admin/reports`): per person, any dates, by task, with a day-by-day view and a CSV download.
  It replaces the floating button's "AI spending" shortcut, which only opened the Administration home.
- **Admin access** (`/admin/access`): super admin, full admin, or chosen areas, enforced on the server for every admin
  request (`src/adminAccess.js`), including Business (`/api/v2/admin/…`). A test fails if a new admin section is added
  without an area.
- The Developer group now holds Keys & services and Integrations as well. Only super admins see that group.
- On phones, the admin search stays at the top while scrolling, link cards have larger touch targets, and wide tables
  scroll sideways instead of overflowing.

## Done in v2.66

- **Monitor, People, Simrah, App and Developer** each open as one screen with tabs. The old addresses still work and open the right tab (for example `/admin/live` is Monitor → Now), so bookmarks and the floating button are unaffected. The tabs show only what each administrator can open.
- The old top-level Library pages (`/admin/school`, `/admin/university`, `/admin/law`, `/admin/catalogue`, `/admin/build-ahead`, `/admin/books`) now go to the matching Library page.

## Overlaps and proposed merges (original audit)

| Overlap | Screens today | Proposal |
|---|---|---|
| Live numbers | Live control, Command centre, Live AI usage, Who uses what, the AI-spending panels on the Administration home | One **Monitor** screen with tabs: Now (live control and switches), Health (command centre), AI (live AI usage), Usage (Who uses what), Money (spending, cap, provider payments). The Administration home becomes a short dashboard plus the hub. |
| Simrah settings | Simrah, Simrah Chat & portrait, Simrah's knowledge, Simrah Next, Simrah Work, Simrah features & services | One **Simrah** screen with tabs: Voice & rules, Chat, Knowledge, Next, Work, Features. |
| Developer | Developer, Code & files, Server settings, Keys & services | One **Developer** screen with tabs (already partly done inside Developer). |
| Library | The Library plus separate routes for school subjects, university courses, laws, shared courses, build ahead, videos, books | Keep the Library tabs. The old top-level links (`/admin/school`, `/admin/university`, `/admin/law`, `/admin/books`, `/admin/build-ahead`, `/admin/catalogue`) become redirects to the matching tab. |
| People | Users, Allowances, Learner pathways, Learners' uploads | Allowances, pathways and uploads become tabs of a person in Users, plus one "Requests" list. |
| Plans | App settings → Plans, Live control → plans per app, Business accounts → subscriptions | One **Plans & prices** screen. |

## Candidates to retire (please confirm)

- **Invitations panel** on the Administration home, if sign-up is no longer invitation-only.
- **Clear earlier provider records** (AI spending), a one-off tool from the Gemini-to-Meta switch.
- **Link preview card** chooser on the home page. It moves to App settings in the Phase 5 per-environment preview cards.

## Next step

Once you approve the merges, each one becomes a tabbed screen built from the existing views (no features lost), with
the old links redirecting to it.
