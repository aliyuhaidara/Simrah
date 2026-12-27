import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";

const when = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value || "") : d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

export async function adminActivity({ main, setTitle }) {
  setTitle("Activity log", "/admin");
  main.className = "main wide";

  const search = h("input", { class: "input", type: "search", placeholder: "Search action, administrator, target or detail", "aria-label": "Search activity" });
  const action = h("select", { class: "input", "aria-label": "Filter by action" }, h("option", { value: "" }, "All actions"));
  const admin = h("select", { class: "input", "aria-label": "Filter by administrator" }, h("option", { value: "" }, "All administrators"));
  const download = h("a", { class: "btn soft", href: "/api/admin/log.csv", download: "" }, icon("download"), "Download CSV");
  const count = h("small", { class: "muted" });
  const list = h("div", { class: "stack adm-audit-list", role: "list" });
  const more = h("button", { class: "btn ghost block", type: "button", hidden: true }, "Load older activity");
  let entries = [], hasMore = false, nextBefore = null, timer = 0, loading = false, requestGeneration = 0, reloadPending = false;

  const params = (before = null) => new URLSearchParams({
    limit: "60",
    ...(search.value.trim() ? { q: search.value.trim() } : {}),
    ...(action.value ? { action: action.value } : {}),
    ...(admin.value ? { admin: admin.value } : {}),
    ...(before ? { before: String(before) } : {}),
  });
  const updateDownload = () => { download.href = `/api/admin/log.csv?${params().toString()}`; };
  const draw = () => {
    count.textContent = entries.length ? `Showing ${entries.length}${hasMore ? "+" : ""} entries` : "No activity matches these filters.";
    list.replaceChildren(...entries.map((row) => h("article", { class: "card flat adm-audit-item", role: "listitem" },
      h("div", { class: "row between wrap", style: { gap: "8px" } },
        h("b", null, row.action),
        h("small", { class: "muted" }, when(row.created_at))),
      h("div", { class: "adm-audit-meta" },
        h("span", null, icon("user"), row.admin || "Former administrator"),
        row.target ? h("span", null, "Target ", h("code", null, row.target)) : null),
      row.detail ? h("p", { class: "small pre adm-audit-detail" }, row.detail) : null)));
    more.hidden = !hasMore;
    more.disabled = loading;
    updateDownload();
  };
  const load = async ({ append = false } = {}) => {
    if (loading) { if (!append) reloadPending = true; return; }
    loading = true;
    const generation = requestGeneration;
    more.disabled = true;
    if (!append) list.replaceChildren(h("p", { class: "muted small" }, "Loading activity…"));
    try {
      const data = await api.get(`/api/admin/log?${params(append ? nextBefore : null)}`, { noOffline: true });
      if (generation !== requestGeneration) return;
      if (!append) {
        const keepAction = action.value, keepAdmin = admin.value;
        action.replaceChildren(h("option", { value: "" }, "All actions"), ...data.actions.map((x) => h("option", { value: x.action, selected: x.action === keepAction }, `${x.action} (${x.count})`)));
        admin.replaceChildren(h("option", { value: "" }, "All administrators"), ...data.admins.map((x) => h("option", { value: x.id, selected: x.id === keepAdmin }, x.name)));
      }
      entries = append ? [...entries, ...data.log] : data.log;
      hasMore = data.more;
      nextBefore = data.nextBefore;
      draw();
    } catch (e) {
      if (generation !== requestGeneration) return;
      if (!append) list.replaceChildren(h("p", { class: "notice error small" }, e.message));
      else toast(e.message);
    } finally {
      loading = false;
      more.disabled = false;
      if (reloadPending) { reloadPending = false; load(); }
    }
  };

  const applyFilters = () => { requestGeneration++; entries = []; hasMore = false; nextBefore = null; load(); };
  search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(applyFilters, 250); });
  action.addEventListener("change", applyFilters);
  admin.addEventListener("change", applyFilters);
  more.addEventListener("click", () => load({ append: true }));

  main.replaceChildren(
    h("h2", { class: "page-title" }, icon("history"), " Administration activity"),
    h("p", { class: "lead" }, "A read-only record of administrator changes and support actions. Filter it for a review, or download the matching entries as a spreadsheet."),
    h("div", { class: "card stack" },
      h("div", { class: "adm-audit-filters" }, search, action, admin),
      h("div", { class: "row between wrap", style: { gap: "8px" } }, count, download)),
    list,
    more,
  );
  await load();
}
