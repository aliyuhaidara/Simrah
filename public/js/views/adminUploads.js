import { api } from "../api.js";
import { confirmDialog, fmtBytes, h, icon, modal, toast } from "../ui.js";

const KIND = { pdf: "PDF", docx: "DOC", pptx: "PPT", text: "TXT", image: "IMG", audio: "AUD", legacy: "OLD" };

export async function adminUploads({ main, setTitle, query }) {
  setTitle("Learners' uploads", "/admin");
  const [overview, log] = await Promise.all([api.get("/api/admin/overview"), api.get("/api/admin/log")]);
  let userId = query.get("user") || "";
  let tab = "files";
  let search = "";
  let data = { uploads: [], courses: [] };

  const learner = h("select", { class: "input" }, h("option", { value: "" }, "All learners"), overview.users.map((u) => h("option", { value: u.id, selected: u.id === userId }, `${u.name} · ${u.email}`)));
  const find = h("input", { class: "input", type: "search", placeholder: "Search file, course or learner", "aria-label": "Search" });
  const tabs = h("div", { class: "seg" });
  const list = h("div", { class: "up-list" });

  const load = async () => {
    list.replaceChildren(h("p", { class: "muted small" }, "Loading…"));
    data = await api.get(`/api/admin/uploads?${new URLSearchParams({ ...(userId ? { user: userId } : {}), ...(search ? { q: search } : {}) })}`);
    draw();
  };

  const viewText = async (u) => {
    try {
      const r = await api.get(`/api/admin/sources/${u.id}/text`);
      await modal(r.filename, h("div", null,
        h("p", { class: "tiny muted" }, `${r.chars.toLocaleString()} characters of extracted text${r.truncated ? " (first 60,000 shown)" : ""}${r.error ? ` · ${r.error}` : ""}`),
        h("pre", { class: "text-view" }, r.text || "(no text was extracted from this file)")), [{ label: "Close", value: true }]);
    } catch (e) { toast(e.message); }
  };
  const delFile = async (u) => {
    if (!(await confirmDialog(`Delete “${u.filename}”?`, `This removes the file, its text${u.lessons ? ` and the ${u.lessons} lesson${u.lessons === 1 ? "" : "s"} made from it` : ""} from ${u.name}'s course “${u.course}”. Their other courses are not affected. This can't be undone.`, "Delete file", true))) return;
    try { const r = await api.del(`/api/admin/sources/${u.id}`); toast(`Deleted${r.lessonsRemoved ? ` with ${r.lessonsRemoved} lessons` : ""}`); load(); } catch (e) { toast(e.message); }
  };
  const delCourse = async (c) => {
    if (!(await confirmDialog(`Delete the course “${c.title}”?`, `All of ${c.name}'s lessons, flashcards, quiz history and files for this course will be removed. This can't be undone.`, "Delete course", true))) return;
    try { await api.del(`/api/admin/packs/${c.id}`); toast("Course deleted"); load(); } catch (e) { toast(e.message); }
  };

  function draw() {
    tabs.replaceChildren(...[["files", `Files (${data.uploads.length})`], ["courses", `Courses (${data.courses.length})`]].map(([v, l]) => h("button", { type: "button", class: tab === v ? "on" : "", onclick: () => { tab = v; draw(); } }, l)));
    if (tab === "files") {
      list.replaceChildren(...(data.uploads.length ? data.uploads.map((u) => h("div", { class: "card up-card" },
        h("div", { class: "up-top" }, h("span", { class: "file-ico" }, KIND[u.kind] || "FILE"),
          h("div", { class: "grow" }, h("b", null, u.filename), h("small", { class: "muted" }, `${u.course} · ${u.name} (${u.email})`))),
        h("div", { class: "up-meta" },
          h("span", null, fmtBytes(u.size)),
          h("span", { class: "pill " + (u.status === "failed" ? "bad" : u.status === "done" ? "good" : "") }, u.status === "done" ? `${u.lessons} lesson${u.lessons === 1 ? "" : "s"}` : u.status),
          h("span", null, u.hasOriginal ? "original kept" : "original removed"),
          h("span", null, u.created_at.slice(0, 10))),
        u.error ? h("p", { class: "tiny", style: { color: "var(--bad)", margin: "6px 0 0" } }, u.error) : null,
        h("div", { class: "up-actions" },
          h("button", { class: "btn small soft", type: "button", disabled: !u.chars, onclick: () => viewText(u) }, icon("eye"), "View text"),
          u.hasOriginal ? h("a", { class: "btn small ghost", href: `/api/admin/sources/${u.id}/file`, download: "" }, icon("upload"), "Download") : null,
          h("button", { class: "btn small danger", type: "button", onclick: () => delFile(u) }, icon("trash"), "Delete")))) : [h("p", { class: "muted center" }, "No uploads match.")]));
    } else {
      list.replaceChildren(...(data.courses.length ? data.courses.map((c) => h("div", { class: "card up-card" },
        h("div", { class: "up-top" }, h("div", { class: "grow" }, h("b", null, c.title), h("small", { class: "muted" }, `${c.name} (${c.email})`))),
        h("div", { class: "up-meta" }, h("span", null, `${c.lessons} lessons`), h("span", null, `${c.files} file${c.files === 1 ? "" : "s"}`), h("span", { class: "pill" }, c.status), h("span", null, c.updated_at.slice(0, 10))),
        h("div", { class: "up-actions" }, h("button", { class: "btn small danger", type: "button", onclick: () => delCourse(c) }, icon("trash"), "Delete course")))) : [h("p", { class: "muted center" }, "No courses.")]));
    }
  }

  learner.addEventListener("change", () => { userId = learner.value; history.replaceState(history.state, "", userId ? `/admin/uploads?user=${userId}` : "/admin/uploads"); load(); });
  let t;
  find.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { search = find.value.trim(); load(); }, 300); });

  main.replaceChildren(
    h("h2", { class: "page-title" }, "Learners' uploads"),
    h("p", { class: "notice small" }, icon("shield"), " Learners' files are private. Open them only for support or to remove content that breaks the rules — every view, download and deletion is logged."),
    h("div", { class: "up-filters" }, learner, find),
    tabs, list,
    log.log.length ? h("details", { class: "card flat", style: { marginTop: "16px" } }, h("summary", null, "Activity log"),
      h("table", { class: "table" }, log.log.map((l) => h("tr", null, h("td", { class: "tiny" }, l.created_at.slice(0, 16).replace("T", " ")), h("td", null, l.admin || "—"), h("td", null, l.action), h("td", { class: "tiny" }, l.detail || ""))))) : null,
  );
  load();
}
