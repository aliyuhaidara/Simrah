// Administration → Catalogue: approve what learners offer, add finished courses, and look after what is listed.
import { api } from "../api.js";
import { stat } from "../charts.js";
import { confirmDialog, fmtBytes, h, icon, modal, plural, toast } from "../ui.js";
import { detailsForm, statusPill, studyTime } from "./catalogue.js";

const MODES = {
  review: ["Learners offer, you approve", "A learner can offer a finished course. Nobody else sees it until you approve it here."],
  open: ["Learners share freely", "A learner's course is listed as soon as they share it. You can still hide or remove anything."],
  admin: ["Only you add courses", "Learners don't see a Share button. You add finished courses from the list below."],
  off: ["Library off", "Nobody sees the Library. What is listed is kept for when you switch it back on."],
};

export async function adminCatalogue({ main, setTitle }) {
  setTitle("Shared courses & approvals", "/admin/library");
  main.className = "main wide";
  let d = await api.get("/api/admin/catalogue");

  const reload = async () => {
    try { d = await api.get("/api/admin/catalogue"); } catch (e) { toast(e.message); }
    if (main.isConnected) draw();
  };
  const act = async (fn, done) => {
    try { await fn(); if (done) toast(done); } catch (e) { toast(e.message); }
    reload();
  };
  const review = (e, action, done, note) => act(() => api.post(`/api/admin/catalogue/${e.id}/review`, { action, note }), done);

  /** Details dialog used for editing a listing and for adding a course. Resolves with the details, or null. */
  const askDetails = async (heading, values, okLabel, intro) => {
    const form = detailsForm(values, d.categories);
    const ok = await modal(heading, h("div", null, intro ? h("p", { class: "muted", style: { marginTop: 0 } }, intro) : null, form.el), [{ label: "Cancel", class: "ghost", value: false }, { label: okLabel, value: true }]);
    return ok ? form.read() : null;
  };
  const edit = async (e) => {
    const v = await askDetails("Edit details", e, "Save");
    if (v) act(() => api.patch(`/api/admin/catalogue/${e.id}`, v), "Saved");
  };
  const addCourse = async (c) => {
    const v = await askDetails("Add to the Library", { ...c.suggested, title: c.title }, "Add to the Library",
      `${c.owner.name}'s course becomes available to every learner. They are told on their course page and can withdraw it. Their name is not shown.`);
    if (v) act(() => api.post("/api/admin/catalogue", { packId: c.packId, ...v }), "Added to the Library");
  };
  const decline = async (e) => {
    const note = h("textarea", { class: "input", rows: 3, maxlength: 300, placeholder: "e.g. Already in the Library · Scan is hard to read · Looks like a personal document" });
    const ok = await modal("Decline this course?", h("div", null, h("p", { class: "muted", style: { marginTop: 0 } }, `${e.owner?.name || "The learner"} sees your note and can send it again after fixing it.`), h("label", { class: "field" }, h("span", null, "Note for the learner (optional)"), note)),
      [{ label: "Cancel", class: "ghost", value: false }, { label: "Decline", class: "danger", value: true }]);
    if (ok) review(e, "decline", "Declined", note.value.trim());
  };
  const remove = async (e) => {
    if (!(await confirmDialog(`Remove “${e.title}”?`, `It leaves the Library for good. ${e.adds ? `The ${plural(e.adds, "learner")} who added it keep${e.adds === 1 ? "s" : ""} their copy.` : "Nobody has added it."}`, "Remove", "hold"))) return;
    act(() => api.del(`/api/catalogue/${e.id}`), "Removed");
  };

  const meta = (e) => h("div", { class: "up-meta" },
    statusPill(e.status),
    h("span", null, e.categoryName),
    h("span", null, `${plural(e.lessons, "lesson")} · ${plural(e.questions, "question")}${e.past ? ` · ${e.past} past` : ""} · ${studyTime(e.minutes)}`),
    e.status === "listed" ? h("span", null, plural(e.adds, "add")) : null,
    h("span", null, fmtBytes(e.bytes)));
  const who = (e) => `${e.owner ? `${e.owner.name} (${e.owner.email})` : "Learner no longer has an account"}${e.addedByAdmin ? " · added by an administrator" : ""}${e.sourceGone ? " · original course deleted" : ""}`;
  const entryCard = (e, buttons) => h("div", { class: "card up-card" },
    h("div", { class: "up-top" }, h("div", { class: "grow", style: { minWidth: 0 } },
      h("b", null, e.featured ? [icon("star", "inline-star"), " "] : null, e.title),
      h("small", { class: "muted" }, who(e)),
      [e.institution, e.level].filter(Boolean).length ? h("small", { class: "muted" }, [e.institution, e.level].filter(Boolean).join(" · ")) : null)),
    e.blurb ? h("p", { class: "small", style: { margin: "8px 0 0" } }, e.blurb) : null,
    meta(e),
    e.similar?.length ? h("p", { class: "notice small", style: { margin: "10px 0 0" } }, icon("copy"), " Looks like the same material as ", e.similar.map((s, i) => [i ? ", " : "", h("a", { href: `/catalogue/${s.id}`, "data-link": "" }, s.title)]), ", which is already listed.") : null,
    e.status === "declined" && e.note ? h("p", { class: "tiny muted", style: { margin: "8px 0 0" } }, "Your note: ", e.note) : null,
    h("div", { class: "up-actions" }, buttons));
  const btn = (label, cls, ic, onclick) => h("button", { class: "btn small " + cls, type: "button", onclick }, ic ? icon(ic) : null, label);
  const view = (e) => h("a", { class: "btn small ghost", href: `/catalogue/${e.id}`, "data-link": "" }, icon("eye"), "Preview");

  function draw() {
    const modeBox = h("div", { class: "pick-grid mode-grid", role: "radiogroup", "aria-label": "How the Library works" }, d.modes.map((m) => {
      const b = h("button", { type: "button", class: "pick" + (m === d.mode ? " on" : ""), role: "radio", "aria-checked": String(m === d.mode) }, h("b", null, MODES[m][0]), h("small", null, MODES[m][1]));
      b.addEventListener("click", () => m !== d.mode && act(() => api.put("/api/admin/catalogue/mode", { mode: m }), "Saved"));
      return b;
    }));
    main.replaceChildren(
      h("h2", { class: "page-title" }, "Shared courses & approvals"),
      h("p", { class: "lead" }, "Courses the AI has already built, offered to every learner so nobody has to upload and wait for the same material twice."),
      h("a", { class: "btn small soft", href: "/admin/library?tab=courses", "data-link": "", style: { marginBottom: "10px" } }, icon("library"), "The register: accession and call numbers"),
      h("div", { class: "stat-row three" },
        stat("In the Library", String(d.listed.length), fmtBytes(d.stats.bytes) + " stored"),
        stat("Waiting for you", String(d.pending.length), "to approve", { tone: d.pending.length ? "warn" : "" }),
        stat("Times added", String(d.stats.adds), "courses set up with no AI calls")),

      h("h3", { class: "section-title" }, "How it works"),
      modeBox,

      d.pending.length ? h("h3", { class: "section-title" }, "Waiting for your approval", h("small", null, String(d.pending.length))) : null,
      d.pending.map((e) => entryCard(e, [view(e), btn("Approve", "", "check", () => review(e, "approve", "Approved — it's in the Library")), btn("Edit details", "soft", "pencil", () => edit(e)), btn("Decline", "danger", "x", () => decline(e))])),

      h("h3", { class: "section-title" }, "Finished courses you can add", h("small", null, String(d.eligible.length))),
      h("p", { class: "muted small", style: { marginTop: 0 } }, d.ai ? "Courses where every lesson has been written by the AI. " : "", "Check that the material is something you may share — a learner's own notes or a published textbook are theirs or the publisher's, not the academy's.",
        d.privateCourses ? ` ${plural(d.privateCourses, "course")} marked private by ${d.privateCourses === 1 ? "its" : "their"} owner ${d.privateCourses === 1 ? "is" : "are"} not shown.` : ""),
      d.eligible.length
        ? h("div", { class: "card table-card" }, h("table", { class: "table" },
            h("thead", null, h("tr", null, ["Course", "Learner", "Lessons", ""].map((c) => h("th", null, c)))),
            h("tbody", null, d.eligible.map((c) => h("tr", null,
              h("td", null, h("b", null, c.title)),
              h("td", null, c.owner.name, h("div", { class: "tiny muted" }, c.owner.email)),
              h("td", null, c.lessons),
              h("td", null, btn("Add", "soft", "plus", () => addCourse(c))))))))
        : h("p", { class: "card flat muted small" }, "Nothing to add right now. A course appears here once it is fully built and is not already in the Library."),

      h("h3", { class: "section-title" }, "In the Library", h("small", null, String(d.listed.length))),
      d.listed.length
        ? d.listed.map((e) => entryCard(e, [view(e), btn("Edit", "soft", "pencil", () => edit(e)),
            btn(e.featured ? "Stop recommending" : "Recommend", "soft", "star", () => review(e, e.featured ? "unfeature" : "feature", e.featured ? "No longer recommended" : "Shown first, as recommended")),
            e.sourceGone ? null : btn("Refresh", "ghost", "refresh", () => act(() => api.post(`/api/admin/catalogue/${e.id}/refresh`), "Updated from the course as it is now")),
            btn("Hide", "ghost", "eyeoff", () => review(e, "hide", "Hidden")), btn("Remove", "danger", "trash", () => remove(e))]))
        : h("p", { class: "card flat muted small" }, "Nothing listed yet."),

      d.other.length ? h("details", { class: "card flat", style: { marginTop: "16px" } }, h("summary", null, `Hidden or declined (${d.other.length})`),
        d.other.map((e) => entryCard(e, [view(e), btn(e.status === "hidden" ? "Show again" : "List it after all", "soft", "check", () => review(e, e.status === "hidden" ? "show" : "approve", "Listed")), btn("Remove", "danger", "trash", () => remove(e))]))) : null,

      h("p", { class: "tiny muted", style: { marginTop: "18px" } }, icon("shield"), " A listing is a saved copy of the course as it was: lessons, questions, flashcards, past questions and the text of the upload. It never includes anyone's progress or answers. Removing a listing does not take the course away from learners who already added it. Everything you do here is written to the activity log."),
    );
  }
  draw();
}
