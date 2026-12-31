// v3.12.2 Portfolio website: a learner's project/showcase collections (portfolios)
// and the items in them. Entirely client-side on top of /api/portfolios.
import { api } from "../api.js";
import { h, toast, confirmDialog } from "../ui.js";
import { columns, stat } from "../charts.js";

const when = (iso) => iso ? new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "";
const KIND_LABEL = { note: "Note", link: "Link", file: "File", image: "Image", video: "Video" };
const STATUS_COLOUR = { draft: "#9aa5b1", published: "#2f95cf", archived: "#6b7280" };
const kindOf = (k) => KIND_LABEL[k] || k;
const small = { font: "inherit", border: "1px solid var(--border)", background: "var(--surface)", borderRadius: "8px", padding: "6px 10px", fontSize: "13px", cursor: "pointer" };
const primary = { ...small, background: "var(--series-1)", color: "#fff", border: "none" };
const danger = { ...small, color: "#b34040", borderColor: "#b34040" };

export async function portfolio({ main, setTitle }) {
  setTitle("Portfolio", "/portfolio");
  main.className = "main";
  let mode = "list";   // list | detail | edit | new
  let portfolios = [];
  let items = [];
  let current = null;  // open portfolio
  let editingItem = null;

  const container = h("div", { style: { maxWidth: "900px", margin: "0 auto", padding: "10px 12px 40px" } });

  const load = async () => {
    try { portfolios = (await api.get("/api/portfolios")).portfolios || []; }
    catch (e) { portfolios = []; toast(e.message || "Could not load portfolios."); }
    render();
  };

  const openPortfolio = async (p) => {
    try {
      const data = await api.get(`/api/portfolios/${p.id}`);
      current = data.portfolio;
      items = data.items || [];
    } catch (e) { toast(e.message || "Could not open this portfolio."); return; }
    mode = "detail"; editingItem = null;
    render();
  };

  const headerBar = () => h("div", { style: { display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" } },
    mode !== "list" && current ? h("button", { onclick: () => { mode = "list"; current = null; items = []; editingItem = null; render(); }, style: small }, "← Portfolios") : null,
    h("h1", null, mode === "list" ? "Portfolio" : (mode === "new" ? "New portfolio" : current ? current.title : "Edit portfolio")),
    mode === "list" ? h("button", { onclick: () => { mode = "new"; current = null; render(); }, style: primary }, "+ New portfolio") : null,
  );

  const statusChip = (status) => h("span", { style: { display: "inline-block", padding: "2px 8px", borderRadius: "10px", fontSize: "12px", color: "#fff", background: STATUS_COLOUR[status] || "#9aa5b1" } }, status);

  const renderList = () => {
    const totalItems = portfolios.reduce((a, p) => a + (p.item_count || 0), 0);
    const chart = portfolios.length ? columns("Items per portfolio", "How each collection is growing", portfolios.map((p) => ({ label: p.title, value: p.item_count || 0 })), { unit: "items" }) : null;
    const rows = portfolios.map((p) => h("div", { class: "card", style: { padding: "12px 16px", marginBottom: "10px", display: "flex", alignItems: "center", gap: "12px" } },
      h("div", { style: { flex: 1, minWidth: 0 } },
        h("div", { style: { fontWeight: 600, fontSize: "16px" } }, p.title),
        h("div", { class: "muted", style: { fontSize: "13px" } }, `${p.item_count || 0} items · ${p.status} · updated ${when(p.updated_at)}`)),
      h("div", { style: { display: "flex", gap: "6px" } },
        h("button", { onclick: () => openPortfolio(p), style: small }, "Open"),
        h("button", { onclick: () => { mode = "edit"; current = p; render(); }, style: small }, "Edit"),
        h("button", { onclick: async () => { if (await confirmDialog("Delete this portfolio?", `This removes “${p.title}” and all ${p.item_count || 0} items in it.`, "Delete", true)) { try { await api.del(`/api/portfolios/${p.id}`); toast("Deleted."); await load(); } catch (e) { toast(e.message || "Delete failed."); } } }, style: danger }, "Delete"))));
    return h("div", null,
      h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "10px", marginBottom: "12px" } },
        stat("Portfolios", portfolios.length),
        stat("Items", totalItems),
        stat("Published", portfolios.filter((p) => p.status === "published").length)),
      chart,
      h("h2", { style: { margin: "20px 0 8px 0" } }, "Your portfolios"),
      h("div", null, ...rows));
  };

  const renderNew = () => h("form", { style: { display: "grid", gap: "10px", marginBottom: "14px" }, onsubmit: async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = String(fd.get("title") || "").trim();
    if (!title) { toast("Give the portfolio a title."); return; }
    try {
      const created = await api.post("/api/portfolios", { title, summary: String(fd.get("summary") || ""), status: fd.get("status") });
      current = { id: created.id, title, item_count: 0 };
      items = [];
      mode = "detail";
      render();
    } catch (e) { toast(e.message || "Could not create the portfolio."); }
  } },
    h("label", { style: { display: "block", fontWeight: 600, fontSize: "14px" } }, "Title"),
    h("input", { name: "title", required: true, style: { width: "100%", padding: "8px 10px", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "14px" } }),
    h("label", { style: { display: "block", fontWeight: 600, fontSize: "14px" } }, "Summary"),
    h("textarea", { name: "summary", rows: 3, style: { width: "100%", padding: "8px 10px", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "14px" } }),
    h("label", { style: { display: "block", fontWeight: 600, fontSize: "14px" } }, "Status"),
    h("select", { name: "status", style: { width: "100%", padding: "8px 10px", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "14px" } },
      h("option", { value: "draft" }, "Draft"),
      h("option", { value: "published" }, "Published"),
      h("option", { value: "archived" }, "Archived")),
    h("div", { style: { display: "flex", gap: "8px", marginTop: "6px" } },
      h("button", { type: "submit", style: primary }, "Create portfolio"),
      h("button", { type: "button", onclick: () => { mode = "list"; render(); }, style: small }, "Cancel")));

  const renderItemForm = (item, onSave) => h("form", { style: { display: "grid", gap: "8px", marginTop: "8px", padding: "10px 14px", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "10px" }, onsubmit: async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = String(fd.get("title") || "").trim();
    if (!title) { toast("Give the item a title."); return; }
    try {
      await api.patch(`/api/portfolios/${current.id}/items/${item.id}`, {
        title, body: String(fd.get("body") || ""), kind: fd.get("kind"),
        url: String(fd.get("url") || ""), image: String(fd.get("image") || ""),
        position: Number(fd.get("position")) || 0 });
      toast("Saved.");
      editingItem = null;
      await openPortfolio({ id: current.id });
    } catch (e) { toast(e.message || "Could not save the item."); }
  } },
    h("label", { style: { fontWeight: 600, fontSize: "13px" } }, "Title"),
    h("input", { name: "title", value: item.title, style: { width: "100%", padding: "6px 8px", border: "1px solid var(--border)", borderRadius: "6px" } }),
    h("label", { style: { fontWeight: 600, fontSize: "13px" } }, "Body"),
    h("textarea", { name: "body", rows: 2, value: item.body || "", style: { width: "100%", padding: "6px 8px", border: "1px solid var(--border)", borderRadius: "6px" } }),
    h("label", { style: { fontWeight: 600, fontSize: "13px" } }, "Kind"),
    h("select", { name: "kind", style: { width: "100%", padding: "6px 8px", border: "1px solid var(--border)", borderRadius: "6px" } },
      ["note", "link", "file", "image", "video"].map((k) => h("option", { value: k, selected: item.kind === k }, KIND_LABEL[k] || k))),
    h("label", { style: { fontWeight: 600, fontSize: "13px" } }, "Link (url)"),
    h("input", { name: "url", value: item.url || "", placeholder: "https://…", style: { width: "100%", padding: "6px 8px", border: "1px solid var(--border)", borderRadius: "6px" } }),
    h("label", { style: { fontWeight: 600, fontSize: "13px" } }, "Image"),
    h("input", { name: "image", value: item.image || "", placeholder: "https://…image.png", style: { width: "100%", padding: "6px 8px", border: "1px solid var(--border)", borderRadius: "6px" } }),
    h("label", { style: { fontWeight: 600, fontSize: "13px" } }, "Position"),
    h("input", { name: "position", type: "number", value: item.position, style: { width: "100%", padding: "6px 8px", border: "1px solid var(--border)", borderRadius: "6px" } }),
    h("div", { style: { display: "flex", gap: "8px", marginTop: "6px" } },
      h("button", { type: "submit", style: primary }, "Save"),
      h("button", { type: "button", onclick: () => { editingItem = null; render(); }, style: small }, "Cancel")));

  const addItemForm = () => h("form", { style: { display: "grid", gridTemplateColumns: "1fr auto", gap: "8px", marginTop: "10px" }, onsubmit: async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = String(fd.get("title") || "").trim();
    if (!title) { toast("Give the item a title."); return; }
    try {
      await api.post(`/api/portfolios/${current.id}/items`, {
        title, body: String(fd.get("body") || ""), kind: fd.get("kind"),
        url: String(fd.get("url") || ""), image: String(fd.get("image") || ""),
        position: Number(fd.get("position")) || 0 });
      toast("Item added.");
      await openPortfolio({ id: current.id });
    } catch (e) { toast(e.message || "Could not add the item."); }
  } },
    h("input", { name: "title", placeholder: "Item title…", required: true, style: { padding: "8px 10px", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "14px" } }),
    h("button", { type: "submit", style: primary }, "Add item"));

  const renderDetail = () => {
    const p = current;
    const bodyHtml = p.summary ? h("p", { class: "muted", style: { margin: "6px 0 10px 0" } }, p.summary) : null;
    const cover = p.cover ? h("img", { src: p.cover, style: { borderRadius: "10px", width: "100%", maxHeight: "300px", objectFit: "cover", marginBottom: "10px", display: "block" } }) : null;
    const rows = items.map((item) => {
      const editing = editingItem === item.id;
      return h("div", { class: "card", style: { padding: "10px 14px", marginBottom: "10px", display: "flex", alignItems: "baseline", gap: "10px", flexWrap: "wrap" } },
        h("div", { style: { flex: 1, minWidth: 0 } },
          h("div", { style: { fontWeight: 600 } }, item.title),
          item.body ? h("div", { class: "muted", style: { fontSize: "13px", marginTop: "4px" } }, item.body.slice(0, 300)) : null),
        h("span", { style: { fontSize: "12px", opacity: 0.6, marginRight: "8px" } }, kindOf(item.kind)),
        item.url ? h("a", { href: item.url, target: "_blank", rel: "noopener", style: { fontSize: "13px", opacity: 0.8, whiteSpace: "nowrap" } }, "open link") : null,
        item.image ? h("img", { src: item.image, style: { marginLeft: "8px", borderRadius: "6px", maxWidth: "120px", maxHeight: "80px", objectFit: "cover" } }) : null,
        h("div", { style: { display: "flex", gap: "6px", marginLeft: "auto" } },
          editing ? null : h("button", { onclick: () => { editingItem = item.id; render(); }, style: small }, "Edit"),
          h("button", { onclick: async () => { if (await confirmDialog("Delete this item?", `Remove “${item.title}” from this portfolio.`, "Delete", true)) { try { await api.del(`/api/portfolios/${p.id}/items/${item.id}`); toast("Removed."); await openPortfolio({ id: p.id }); } catch (e) { toast(e.message || "Delete failed."); } } }, style: danger }, "Delete")) ,
        editing ? renderItemForm(item) : null);
    });
    return h("div", null,
      cover,
      h("div", { style: { fontWeight: 600, fontSize: "20px", marginBottom: "4px" } }, p.title),
      statusChip(p.status),
      bodyHtml,
      h("div", { style: { display: "flex", gap: "8px", marginBottom: "10px" } },
        h("button", { onclick: () => { mode = "edit"; render(); }, style: small }, "Edit portfolio"),
        h("button", { onclick: async () => { if (await confirmDialog("Delete this portfolio?", `This removes “${p.title}” and all its items.`, "Delete", true)) { try { await api.del(`/api/portfolios/${p.id}`); toast("Deleted."); mode = "list"; current = null; items = []; await load(); } catch (e) { toast(e.message || "Delete failed."); } } }, style: danger }, "Delete portfolio")),
      addItemForm(),
      h("h2", { style: { margin: "20px 0 8px 0" } }, `Items (${items.length})`),
      h("div", null, items.length ? rows : h("p", { class: "notice", style: { padding: "14px 16px", margin: 0 } }, "No items yet. Add the first one above.")));
  };

  const renderEdit = () => {
    const p = current;
    return h("form", { style: { display: "grid", gap: "10px", marginBottom: "14px" }, onsubmit: async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const title = String(fd.get("title") || "").trim();
      if (!title) { toast("Give the portfolio a title."); return; }
      try {
        await api.patch(`/api/portfolios/${p.id}`, { title, summary: String(fd.get("summary") || ""), status: fd.get("status") });
        await openPortfolio({ id: p.id });
      } catch (err) { toast(err.message || "Could not save."); }
    } },
      h("label", { style: { fontWeight: 600, fontSize: "14px" } }, "Title"),
      h("input", { name: "title", value: p.title, required: true, style: { width: "100%", padding: "8px 10px", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "14px" } }),
      h("label", { style: { fontWeight: 600, fontSize: "14px" } }, "Summary"),
      h("textarea", { name: "summary", rows: 3, value: p.summary || "", style: { width: "100%", padding: "8px 10px", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "14px" } }),
      h("label", { style: { fontWeight: 600, fontSize: "14px" } }, "Status"),
      h("select", { name: "status", value: p.status, style: { width: "100%", padding: "8px 10px", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "14px" } },
        h("option", { value: "draft" }, "Draft"),
        h("option", { value: "published" }, "Published"),
        h("option", { value: "archived" }, "Archived")),
      h("div", { style: { display: "flex", gap: "8px", marginTop: "6px" } },
        h("button", { type: "submit", style: primary }, "Save"),
        h("button", { type: "button", onclick: () => { mode = "detail"; render(); }, style: small }, "Cancel")));
  };

  const render = () => container.replaceChildren(headerBar(),
    mode === "list" ? renderList() : mode === "new" ? renderNew() : mode === "edit" ? renderEdit() : renderDetail());
  main.replaceChildren(container);

  await load();
}
