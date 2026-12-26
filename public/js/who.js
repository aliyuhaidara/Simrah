// v1.33 who is behind a number. An administrator taps a count (on My Deen, the Command centre, Who uses what…) and a
// sheet lists the learners behind it: name, email, phone, kind of learner, when they started on that part, when they
// joined and when they were last seen. Tap one to open their page in Administration; message them all, copy their
// emails, or download the list as a spreadsheet (CSV).
import { api } from "./api.js";
import { go } from "./main.js";
import { h, icon, sheet, toast } from "./ui.js";

const day = (s) => (s ? new Date(s.length === 10 ? s + "T12:00:00" : s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const when = (s) => {
  if (!s) return "never";
  const mins = Math.round((Date.now() - new Date(s).getTime()) / 60000);
  if (mins < 2) return "just now";
  if (mins < 60) return `${mins} minutes ago`;
  if (mins < 1440) return `${Math.round(mins / 60)} hours ago`;
  return day(s);
};
const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

function download(list) {
  const rows = [["User ID", "Name", "Email", "Phone", "Kind of learner", list.atLabel, "What", "Joined the app", "Last seen"],
    ...list.learners.map((l) => [l.userId || "", l.name, l.email, l.phone, l.type, l.at ? l.at.slice(0, 16).replace("T", " ") : "", l.detail, (l.joined || "").slice(0, 10), l.lastSeen ? l.lastSeen.slice(0, 16).replace("T", " ") : ""])];
  const blob = new Blob(["﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = h("a", { href: URL.createObjectURL(blob), download: `${list.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Opens the list of learners behind one number. `title` is shown while it loads. */
export async function openWho(key, title = "Learners") {
  let list;
  try { list = await api.get(`/api/admin/who/${encodeURIComponent(key)}`); } catch (e) { toast(e.message); return; }
  await sheet(list.title || title, (done) => {
    const search = h("input", { class: "input", type: "search", placeholder: "Search by name, email or phone", "aria-label": "Search this list", autocomplete: "off" });
    const box = h("ul", { class: "adm-users who-list", role: "list" });
    const count = h("small", { class: "muted" });
    const draw = () => {
      const q = search.value.trim().toLowerCase();
      const shown = list.learners.filter((l) => !q || `${l.name} ${l.email} ${l.phone} ${l.userId || ""}`.toLowerCase().includes(q));
      count.textContent = q ? `${shown.length} of ${list.count}` : `${list.count} learner${list.count === 1 ? "" : "s"}`;
      box.replaceChildren(...shown.slice(0, 300).map((l) => h("li", null,
        h("button", { class: "adm-user" + (l.paused ? " paused" : ""), type: "button", onclick: () => { done(true); go(`/admin?learner=${encodeURIComponent(l.id)}`); } },
          h("span", { class: "adm-av", "aria-hidden": "true" }, (l.name || "?").trim().charAt(0).toUpperCase()),
          h("span", { class: "adm-user-main" },
            h("b", null, l.name, l.admin ? h("span", { class: "pill" }, "Admin") : null, l.paused ? h("span", { class: "pill warn" }, "Paused") : null),
            h("small", null, [l.userId, l.email, l.phone].filter(Boolean).join(" · ")),
            l.detail ? h("small", { class: "who-detail" }, l.detail) : null,
            h("small", { class: "muted" }, [l.type, l.at ? `${list.atLabel}: ${list.atLabel === "Seen" || list.atLabel === "Last" ? when(l.at) : day(l.at)}` : null, `joined ${day(l.joined)}`, `seen ${when(l.lastSeen)}`].filter(Boolean).join(" · "))),
          icon("next")))),
        shown.length > 300 ? h("li", { class: "tiny muted center" }, "Showing the first 300. Search to find someone.") : null,
        !shown.length ? h("li", { class: "small muted center", style: { padding: "18px 0" } }, list.count ? "Nobody matches that search." : "Nobody yet.") : null);
    };
    search.addEventListener("input", draw);
    draw();
    const ids = list.learners.map((l) => l.id);
    const actions = list.count ? h("div", { class: "row wrap", style: { gap: "8px", margin: "8px 0" } },
      h("button", { class: "btn soft small", type: "button", onclick: () => { done(true); go(`/admin/occasions?to=${encodeURIComponent(ids.slice(0, 500).join(","))}`); } }, icon("mail"), "Message them"),
      h("button", { class: "btn ghost small", type: "button", onclick: async () => {
        try { await navigator.clipboard.writeText(list.learners.map((l) => l.email).join(", ")); toast("Emails copied"); } catch { toast("Copy failed"); }
      } }, icon("copy"), "Copy emails"),
      h("button", { class: "btn ghost small", type: "button", onclick: () => download(list) }, icon("download"), "Download (CSV)")) : null;
    return h("div", { class: "who-sheet" },
      h("p", { class: "small muted", style: { margin: "0 0 8px" } }, list.note, " ", count),
      actions, list.count > 6 ? search : null, box);
  }, { cls: "who-modal" });
}

/** Makes a stat tile's options for a tappable number. */
export const seeWho = (key, title) => ({ onclick: () => openWho(key, title) });

/** A row of tappable numbers for a module's own admin page: whoRow(["school", "examKit"]). Fills in when loaded. */
export function whoRow(keys, { title = "Who uses it" } = {}) {
  const row = h("div", { class: "stat-row" });
  const box = h("section", { class: "who-group" }, h("h3", null, title), row);
  import("./charts.js").then(({ stat }) => api.get(`/api/admin/who?keys=${encodeURIComponent(keys.join(","))}`).then((d) => {
    const lists = d.groups.flatMap((g) => g.lists).sort((a, b) => keys.indexOf(a.key) - keys.indexOf(b.key));
    row.replaceChildren(...lists.map((l) => stat(l.title, l.count.toLocaleString("en-NG"), l.note, seeWho(l.key, l.title))));
  })).catch(() => box.remove());
  return box;
}
