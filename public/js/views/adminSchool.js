// Administration → School subjects: build curriculum subjects ahead of learners. Each one Simrah finishes goes into
// the catalogue, so learners who pick it get it straight away (no waiting, no AI cost per learner).
import { api } from "../api.js";
import { whoRow } from "../who.js";
import { h, icon, plural, toast } from "../ui.js";
import { practicalTopicsFor } from "../practicals/hub.js";

const GROUPS = [["core", "Core subjects"], ["science", "Sciences"], ["commercial", "Commercial"], ["art", "Arts"], ["language", "Languages"], ["religion", "Religious studies"], ["technical", "Technical"], ["trade", "Trade subjects"]];
const EXAM_GROUPS = [["junior", "JSS / BECE"], ["senior", "SS / WAEC / NECO"], ["jamb", "JAMB"], ["ijmb", "IJMB"]];
const STATE = { listed: ["In the Library", "good"], building: ["Building", "accent"], hidden: ["Hidden", ""], declined: ["Declined", ""], none: ["", ""] };

export async function adminSchool({ main, setTitle, onCleanup }) {
  setTitle("School subjects", "/admin/library");
  main.className = "main wide";
  let d = await api.get("/api/admin/school");
  const publishPolicy = await api.get("/api/admin/school/publish-policy").catch(() => ({ autoPublish: true }));
  const picked = new Map(); // key → { subject, track, cls }
  let stage = "jss";
  let timer = null;
  const build = h("button", { class: "btn", type: "button" }, icon("sparkle"), "Build selected");
  const count = h("span", { class: "small muted" });
  const list = h("div");
  const summary = h("p", { class: "lead" });
  const draftBox = h("div", { class: "stack" });
  const autoPublish = h("input", { type: "checkbox", checked: true, disabled: true, "aria-label": "AI-generated school lessons publish automatically" });
  const autoPublishNotice = h("p", { class: "small muted" }, "New Simrah-generated and admin-added lessons publish automatically. Existing lesson upgrades keep the same lesson ID and learner progress.");
  // v2.13 lesson length: every school and IJMB lesson should be a 15-minute read, written for weak foundations.
  const depthBox = h("section", { class: "card stack" });
  const drawDepth = async () => {
    let r; try { r = await api.get("/api/admin/school/depth"); } catch { depthBox.replaceChildren(); return; }
    const run = h("button", { class: "btn", type: "button", disabled: !r.ai || !r.short }, icon("sparkle"), r.short ? `Rewrite ${r.short} short lesson${r.short === 1 ? "" : "s"} now` : "All lessons are long enough");
    run.addEventListener("click", async () => { run.disabled = true; try { await api.post("/api/admin/school/depth/run", {}); toast("Simrah is rewriting the short lessons, a few at a time."); } catch (e) { toast(e.message); } drawDepth(); });
    const auto = h("input", { type: "checkbox", checked: r.on });
    auto.addEventListener("change", async () => { try { await api.put("/api/admin/school/depth", { on: auto.checked }); } catch (e) { toast(e.message); } drawDepth(); });
    depthBox.replaceChildren(
      h("div", null, h("h3", null, "Lesson length"), h("p", { class: "small muted" }, "Each school and IJMB lesson is written as a full 15-minute read or more, from a detailed outline of its topic, for learners who are rebuilding their foundations. Short lessons from earlier versions are rewritten in the background, a few at a time, within the AI budget.")),
      h("div", { class: "row wrap", style: { gap: "18px" } },
        h("div", null, h("b", null, `${r.averageMinutes} min`), h("p", { class: "tiny muted" }, "average lesson")),
        h("div", null, h("b", null, String(r.total)), h("p", { class: "tiny muted" }, "lessons in the catalogue")),
        h("div", null, h("b", null, String(r.short)), h("p", { class: "tiny muted" }, "still short")),
        h("div", null, h("b", null, String(r.waiting)), h("p", { class: "tiny muted" }, "waiting for the AI"))),
      h("label", { class: "row", style: { gap: "8px", alignItems: "center" } }, auto, h("span", { class: "small" }, "Rewrite short lessons automatically")),
      h("div", null, run));
  };
  drawDepth();
  const draftSection = h("section", { class: "card stack" }, h("div", null, h("h3", null, "Review lesson drafts"), h("p", { class: "small muted" }, "Older drafts and explicitly staged work remain available here. Newly generated lessons publish automatically.")), h("label", { class: "row wrap", style: { gap: "10px", alignItems: "flex-start" } }, autoPublish, h("span", null, h("b", null, "Automatic lesson publishing is on"), autoPublishNotice)), draftBox);
  const textbookData = await api.get("/api/admin/school/textbooks").catch(() => ({ books: [] }));
  const courseChoices = d.subjects.flatMap((s) => s.options.filter((o) => o.state === "listed").map((o) => ({ ...o, subjectName: s.name })));
  const courseSelect = h("select", { class: "input" }, courseChoices.map((o) => h("option", { value: o.key }, `${o.subjectName} · ${o.label}`)));
  const bookSelect = h("select", { class: "input" }, textbookData.books.map((b) => h("option", { value: b.id }, `${b.title} · ${b.author || ""}`)));
  const sectionSelect = h("select", { class: "input" });
  const subtopicInput = h("input", { class: "input", placeholder: "Matching syllabus subtopic" });
  const pagesInput = h("input", { class: "input", placeholder: "Page range (optional)" });
  const pageRange = () => { const m = pagesInput.value.match(/(\d+)\s*(?:-|–|to)\s*(\d+)/i), one = pagesInput.value.match(/^\s*(\d+)\s*$/); return { pageStart: m ? Number(m[1]) : one ? Number(one[1]) : null, pageEnd: m ? Number(m[2]) : one ? Number(one[1]) : null }; };
  const draftSearch = h("input", { class: "input", placeholder: "Search for a textbook online" });
  const searchResults = h("div", { class: "stack" });
  const textbookNotice = h("p", { class: "tiny muted", "aria-live": "polite" }, textbookData.books.length ? "Map a listed textbook section to a subtopic, then ask Simrah to prepare a draft. Upload and rights-review PDFs in Library administration first." : "No approved textbooks are listed yet. Upload a textbook PDF in Library administration, complete rights review, and return here to map it.");
  const drawSections = () => {
    const book = textbookData.books.find((x) => x.id === bookSelect.value);
    sectionSelect.replaceChildren(...(book?.sections || []).map((x) => h("option", { value: x.id }, `${x.ord + 1}. ${x.title}`)));
  };
  bookSelect.addEventListener("change", drawSections); drawSections();
  const reloadDrafts = async () => {
    const { drafts = [], autoPublished = 0 } = await api.get("/api/admin/school/drafts").catch(() => ({ drafts: [] }));
    if (autoPublished) toast(`Simrah automatically published ${autoPublished} queued lesson${autoPublished === 1 ? "" : "s"}.`);
    const cards = drafts.map((x) => {
      const publish = h("button", { class: "btn small", type: "button" }, icon("check"), x.publish_mode === "replace" ? "Update this lesson" : "Publish");
      publish.addEventListener("click", async () => { publish.disabled = true; try { const r = await api.post(`/api/admin/school/drafts/${x.id}/publish`, {}); toast(`${r.updated ? "Updated" : "Published"} “${r.title}”. Learner progress remains attached.`); await reloadDrafts(); } catch (e) { toast(e.message); publish.disabled = false; } });
      const discard = h("button", { class: "btn ghost small", type: "button" }, icon("close"), "Discard");
      discard.addEventListener("click", async () => { try { await api.del(`/api/admin/school/drafts/${x.id}`); await reloadDrafts(); } catch (e) { toast(e.message); } });
      return h("article", { class: "card flat" }, h("div", { class: "row wrap between" }, h("div", { class: "grow" }, h("b", null, x.title), h("small", { class: "muted" }, `${x.course_title || x.school_key} · ${x.source} draft${x.publish_mode === "replace" ? " · refreshes existing lesson" : x.mode === "beyond" ? " · beyond syllabus" : ""}`)), h("span", { class: "row wrap" }, publish, discard)), h("p", { class: "small muted" }, x.summary || x.content.slice(0, 260)));
    });
    draftBox.replaceChildren(...(cards.length ? cards : [h("p", { class: "small muted" }, "No lesson drafts yet.")]));
  };
  const mapButton = h("button", { class: "btn soft", type: "button", onclick: async () => {
    try { await api.post("/api/admin/school/textbook-mappings", { key: courseSelect.value, bookId: bookSelect.value, sectionId: sectionSelect.value, subtopic: subtopicInput.value, ...pageRange() }); toast("Textbook section mapped to the syllabus subtopic."); }
    catch (e) { toast(e.message); }
  } }, icon("link"), "Map section");
  const enrichButton = h("button", { class: "btn", type: "button", onclick: async () => {
    enrichButton.disabled = true;
    try { const r = await api.post("/api/admin/school/textbooks/enrich", { key: courseSelect.value, bookId: bookSelect.value, sectionId: sectionSelect.value, subtopic: subtopicInput.value, pages: pagesInput.value, ...pageRange() }); toast(r.status === "published" ? `“${r.title}” is live in the course.` : `“${r.title}” is ready in lesson drafts.`); await reloadDrafts(); }
    catch (e) { toast(e.message); }
    finally { enrichButton.disabled = false; }
  } }, icon("sparkle"), "Simrah draft lesson");
  const findBooks = h("button", { class: "btn ghost", type: "button", onclick: async () => {
    findBooks.disabled = true; searchResults.replaceChildren(h("p", { class: "small muted" }, "Searching the web…"));
    try { const r = await api.post("/api/admin/school/textbooks/search", { q: draftSearch.value }); searchResults.replaceChildren(...(r.items.length ? r.items.map((x) => h("article", { class: "card flat" }, h("b", null, x.title), h("p", { class: "small muted" }, [x.author, x.publisher, x.chapter, x.rightsNote].filter(Boolean).join(" · ")), x.url ? h("a", { href: x.url, target: "_blank", rel: "noopener noreferrer" }, "Open source", icon("share")) : null)) : [h("p", { class: "small muted" }, "No references returned. Try a more specific course or topic.")])); }
    catch (e) { searchResults.replaceChildren(h("p", { class: "notice error small" }, e.message)); }
    finally { findBooks.disabled = false; }
  } }, icon("search"), "Search references");
  const textbookSection = h("details", { class: "card stack" }, h("summary", null, h("b", null, "Textbook sources and syllabus mapping"), h("small", { class: "muted" }, "Find references, map approved passages, prepare unpublished lesson drafts")), textbookNotice,
    h("div", { class: "grid two" }, h("label", { class: "field" }, h("span", null, "Course"), courseSelect), h("label", { class: "field" }, h("span", null, "Listed textbook"), bookSelect), h("label", { class: "field" }, h("span", null, "Section / chapter"), sectionSelect), h("label", { class: "field" }, h("span", null, "Syllabus subtopic"), subtopicInput), h("label", { class: "field" }, h("span", null, "Page range"), pagesInput)),
    h("div", { class: "row wrap" }, mapButton, enrichButton, h("a", { class: "btn ghost", href: "/admin/library?tab=books", "data-link": "" }, icon("upload"), "Upload / review textbook")),
    h("div", { class: "row wrap" }, draftSearch, findBooks), searchResults);

  const refreshBar = () => {
    build.disabled = !picked.size;
    build.lastChild.textContent = picked.size ? `Build ${plural(picked.size, "course")}` : "Build selected";
    count.textContent = picked.size ? (picked.size > 20 ? "Up to 20 at a time; the first 20 will start." : "") : "Tick the classes and exams to build.";
  };

  const upgradePanel = (subject, option) => {
    const details = h("details", { class: "as-upgrade" });
    const content = h("div", { class: "as-upgrade-body" }, h("p", { class: "small muted" }, "Choose lessons to refresh. You can upgrade one lesson or select the whole course."));
    const source = h("input", { class: "input", type: "url", placeholder: "Optional reference link for Simrah" });
    let loaded = false;
    details.append(h("summary", null, icon("refresh"), "Choose lessons to upgrade"), content);
    details.addEventListener("toggle", async () => {
      if (!details.open || loaded) return;
      loaded = true;
      content.append(h("p", { class: "small muted" }, "Loading lesson list…"));
      try {
        const r = await api.get(`/api/admin/school/lessons?key=${encodeURIComponent(option.key)}`);
        const selected = new Set();
        const selectedCount = h("p", { class: "tiny muted", "aria-live": "polite" }, `Selected: 0 of ${r.total} lessons`);
        const updateSelection = () => { selectedCount.textContent = `Selected: ${selected.size} of ${r.total} lessons`; };
        const all = h("input", { type: "checkbox", "aria-label": "Select all lessons for upgrade" });
        const rows = r.lessons.map((lesson) => {
          const box = h("input", { type: "checkbox" });
          box.addEventListener("change", () => { box.checked ? selected.add(lesson.id) : selected.delete(lesson.id); all.checked = selected.size === r.lessons.length; updateSelection(); });
          return h("label", { class: "as-upgrade-row" }, box, h("span", null, h("b", null, lesson.title), h("small", { class: "muted" }, lesson.summary || "Existing lesson")));
        });
        all.addEventListener("change", () => { selected.clear(); if (all.checked) r.lessons.forEach((x) => selected.add(x.id)); rows.forEach((row) => { row.querySelector("input").checked = all.checked; }); updateSelection(); });
        const selectAll = h("label", { class: "as-select-all" }, all, h("b", null, `Mark all ${r.total} lessons for upgrade`));
        const countLabel = h("p", { class: "tiny muted" }, `Course has ${r.total} existing lessons. Refresh one lesson at a time; each update replaces its original and keeps learner progress.`);
        const run = h("button", { class: "btn", type: "button" }, icon("sparkle"), "Upgrade selected");
        const status = h("p", { class: "tiny muted", "aria-live": "polite" });
        run.addEventListener("click", async () => {
          if (!selected.size) { toast("Select at least one lesson."); return; }
          run.disabled = true;
          const ids = [...selected];
          try {
            let done = 0, published = 0;
            for (let i = 0; i < ids.length; i += 1) {
              status.textContent = `Refreshing lesson ${i + 1} of ${ids.length}…`;
              const result = await api.post("/api/admin/school/first-principles-drafts", { key: option.key, topicIds: [ids[i]], sourceUrl: source.value.trim() });
              done += result.added || 0;
              published += result.published || 0;
            }
            const pending = done - published;
            toast(pending ? `Simrah updated ${published} existing lesson${published === 1 ? "" : "s"}; ${pending} remain in drafts. No lessons were added.` : `Simrah upgraded ${done} existing lessons in place. The course lesson count is unchanged.`);
            status.textContent = pending ? `${published} existing lessons updated · ${pending} drafts remain. No new lessons were added.` : `${done} existing lessons updated in place. Course lesson count unchanged.`;
            await reloadDrafts();
          } catch (e) { toast(e.message); status.textContent = e.message; }
          finally { run.disabled = false; }
        });
        content.replaceChildren(countLabel, selectedCount, selectAll, h("div", { class: "as-upgrade-list" }, ...rows), h("label", { class: "field" }, h("span", null, "Reference link (optional)"), source), run, status);
      } catch (e) { content.replaceChildren(h("p", { class: "notice error small" }, e.message)); loaded = false; }
    });
    return details;
  };

  const practicalVideoPanel = (subject, track) => {
    const topics = practicalTopicsFor({ id: subject.id, name: subject.name });
    if (!topics.length) return null;
    return h("details", { class: "as-practical-videos" },
      h("summary", null, icon("play"), "Manage practical videos", h("small", { class: "muted" }, `${topics.length} practical topics`)),
      h("div", { class: "as-practical-video-list" }, ...topics.map((topic) => h("div", { class: "row wrap between" },
        h("span", { class: "small" }, topic),
        h("span", { class: "row wrap" },
          h("a", { class: "btn ghost tiny", href: `/admin/videos?scope=school&subject=${encodeURIComponent(subject.id)}&track=${encodeURIComponent(track)}&topic=${encodeURIComponent(topic)}&mode=find`, "data-link": "" }, icon("search"), "Find video"),
          h("a", { class: "btn soft tiny", href: `/admin/videos?scope=school&subject=${encodeURIComponent(subject.id)}&track=${encodeURIComponent(track)}&topic=${encodeURIComponent(topic)}&mode=links`, "data-link": "" }, icon("plus"), "Add link / upload"))))));
  };

  const draw = () => {
    const t = d.totals;
    summary.textContent = `${t.listed} of ${t.options} subject courses are in the Library${t.building ? `, ${t.building} building now` : ""}. Learners get these instantly.`;
    const matchesExam = (o) => ({ junior: o.track === "bece" || (o.track === "class" && /^JSS/.test(o.cls || "")), senior: ["waec", "neco"].includes(o.track) || (o.track === "class" && /^SS/.test(o.cls || "")), jamb: o.track === "jamb", ijmb: o.track === "ijmb" })[stage];
    const subjects = d.subjects.map((s) => ({ ...s, options: s.options.filter(matchesExam) })).filter((s) => s.options.length);
    list.replaceChildren(...GROUPS.map(([g, name]) => {
      const inGroup = subjects.filter((s) => s.group === g);
      if (!inGroup.length) return null;
      return h("section", null,
        h("h3", { class: "section-title" }, name, h("small", null, String(inGroup.length))),
        h("div", { class: "as-list" }, inGroup.map((s) => h("div", { class: "card as-subject" },
          h("div", { class: "as-name" }, h("span", { "aria-hidden": "true" }, s.emoji || "📘"), h("b", null, s.name),
            h("small", null, `${s.options.filter((o) => o.state === "listed").length}/${s.options.length} ready`)),
          h("div", { class: "as-opts" }, s.options.map((o) => {
            if (o.state !== "none") return h("div", { class: "as-opt-row" }, h("span", { class: `as-opt done ${STATE[o.state]?.[1] || ""}`, title: o.state === "listed" ? `${plural(o.adds, "learner")} added it` : STATE[o.state]?.[0] }, o.state === "listed" ? icon("check") : o.state === "building" ? icon("refresh") : null, o.label),
              o.state === "listed" ? h("div", { class: "row wrap", style: { gap: "6px" } }, h("span", { class: "small muted as-lesson-count" }, `${o.lessonCount ?? o.topics ?? 0} lessons in course`), h("button", { class: "btn ghost tiny", type: "button", onclick: async () => {
                const title = prompt(`Extra lesson title for ${s.name} · ${o.label}`); if (!title?.trim()) return;
                const summaryText = prompt("Short lesson introduction (optional):", "") || "";
                const content = prompt("Paste or write the lesson content (at least 80 characters):", ""); if (!content?.trim()) return;
                try { const r = await api.post("/api/admin/school/extra-lesson", { key: o.key, title, summary: summaryText, content }); toast(`“${r.title}” is now live in ${o.label}.`); await reloadDrafts(); }
                catch (e) { toast(e.message); }
              } }, icon("plus"), "Add lesson"), h("button", { class: "btn soft tiny", type: "button", onclick: async (e) => {
                const count = Math.max(1, Math.min(6, Number(prompt(`How many lessons should Simrah add to ${s.name} · ${o.label}?`, "3")) || 3));
                const mode = confirm("Choose OK for more detail within the syllabus. Choose Cancel for optional extension lessons beyond the syllabus.") ? "detail" : "beyond";
                const btn = e.currentTarget; btn.disabled = true;
                const sourceUrl = prompt("Optional: paste a textbook, syllabus or trusted reference link for Simrah to use.", "") || "";
                try { const r = await api.post("/api/admin/school/expand-lessons", { key: o.key, count, mode, sourceUrl }); toast(r.published === r.added ? `Simrah published ${r.published} new lessons in ${o.label}.` : `Simrah published ${r.published || 0}; ${r.added - (r.published || 0)} lesson drafts remain.`); await reloadDrafts(); }
                catch (e) { toast(e.message); }
                finally { btn.disabled = false; }
              } }, icon("sparkle"), "Add syllabus detail"), h("button", { class: "btn ghost tiny", type: "button", onclick: (e) => {
                const panel = e.currentTarget.closest(".as-opt-row")?.querySelector(".as-upgrade");
                if (panel) { panel.open = true; panel.scrollIntoView({ behavior: "smooth", block: "nearest" }); }
              } }, icon("refresh"), "Upgrade lesson method"), upgradePanel(s, o), /physics|chemistry|biology|agricultural science|basic science/i.test(s.name) ? h("button", { class: "btn soft tiny", type: "button", onclick: async (e) => {
                const count = Math.max(1, Math.min(6, Number(prompt(`How many practical lessons should Simrah draft for ${s.name} · ${o.label}?`, "3")) || 3));
                const btn = e.currentTarget; btn.disabled = true;
                try { const r = await api.post("/api/admin/school/practical-drafts", { key: o.key, count }); toast(r.published === r.added ? `Simrah published ${r.published} practical lessons in ${o.label}.` : `Simrah published ${r.published || 0}; ${r.added - (r.published || 0)} practical drafts remain.`); await reloadDrafts(); }
                catch (err) { toast(err.message); }
                finally { btn.disabled = false; }
              } }, icon("sparkle"), "Build practical drafts") : null, /physics|chemistry|biology|agricultural science|basic science/i.test(s.name) ? h("button", { class: "btn ghost tiny", type: "button", onclick: async (e) => {
                const hint = prompt(`Which ${o.label} practical past-question set should Simrah search for ${s.name}? Add paper, year or topic for more sets.`, `${o.label} ${s.name} practical and alternative-to-practical questions, all major syllabus topics, multiple years`);
                if (!hint?.trim()) return;
                const btn = e.currentTarget; btn.disabled = true;
                try { await api.post("/api/admin/school/papers/search", { key: o.key, hint }); toast(`Simrah is building a ${o.label} practical question set. More year and topic sets can be added from Build past papers.`); }
                catch (err) { toast(err.message); }
                finally { btn.disabled = false; }
              } }, icon("search"), "Build practical past questions") : null, h("button", { class: "btn ghost tiny", type: "button", onclick: async (e) => {
                const btn = e.currentTarget; btn.disabled = true;
                try { const r = await api.post("/api/admin/build-ahead/storyboards", { keys: [o.key] }); toast(`${r.run?.total || 0} animated lessons are being built ahead. Follow progress in Administration → Build ahead.`); }
                catch (err) { toast(err.message); }
                finally { btn.disabled = false; }
              } }, icon("play"), "Build animations"), practicalVideoPanel(s, o.track)) : null);
            const box = h("input", { type: "checkbox", checked: picked.has(o.key) });
            box.addEventListener("change", () => { if (box.checked) picked.set(o.key, { subject: s.id, track: o.track, cls: o.cls }); else picked.delete(o.key); refreshBar(); });
            return h("label", { class: "as-opt", title: `${o.topics} topics` }, box, h("span", null, o.label));
          }))))));
    }));
    refreshBar();
  };

  build.addEventListener("click", async () => {
    build.disabled = true;
    try {
      const r = await api.post("/api/admin/school/build", { items: [...picked.values()].slice(0, 20) });
      toast(r.started ? `Building ${plural(r.started, "course")}. Each one joins the Library when it's done.` : "Nothing new to build: those are already in the Library.");
      if (r.errors?.length) toast(r.errors[0]);
      picked.clear();
      d = await api.get("/api/admin/school");
      draw();
    } catch (e) { toast(e.message); refreshBar(); }
  });

  const stageTabs = h("div", { class: "seg as-exam-tabs" }, EXAM_GROUPS.map(([id, label]) => {
    const b = h("button", { type: "button", class: stage === id ? "on" : "" }, label);
    b.addEventListener("click", () => { stage = id; for (const x of stageTabs.children) x.classList.toggle("on", x === b); draw(); });
    return b;
  }));

  main.replaceChildren(
    h("h2", { class: "page-title" }, "School subjects"),
    whoRow(["school", "mocks", "examKit", "certificates"]), // v1.33 tap a number to see who
    summary,
    !d.ai ? h("p", { class: "notice small" }, icon("shield"), " Switch the AI tutor on first: school lessons are written by the AI.") : null,
    h("div", { class: "card flat small" }, h("p", { style: { margin: 0 } },
      "Each course you build is written once by Simrah from the Nigerian curriculum, then placed in the Library under ", h("b", null, "Secondary school"),
      ". Learners who choose that subject get a copy instantly. Courses learners build themselves are added the same way, so the Library fills up as the app is used."),
      h("p", { class: "tiny muted", style: { margin: "8px 0 0" } }, "Tip: build the core subjects and WAEC and JAMB prep first. Each course uses the AI once; after that every learner gets it at no extra cost.")),
    h("div", { class: "as-bar" }, stageTabs, h("span", { class: "grow" }), count, build),
    list,
    textbookSection,
    depthBox,
    draftSection,
    h("p", { class: "row wrap", style: { gap: "8px", marginTop: "18px" } }, h("a", { class: "btn ghost small", href: "/admin/library/school-papers", "data-link": "" }, icon("paper"), "Build past papers ahead"), h("a", { class: "btn ghost small", href: "/admin/library?tab=books", "data-link": "" }, icon("book"), "Textbook PDFs and review"), h("a", { class: "btn ghost small", href: "/catalogue?section=school", "data-link": "" }, icon("library"), "See them in the Library"), h("a", { class: "btn ghost small", href: "/admin/library", "data-link": "" }, "All Library administration")),
  );
  draw();
  await reloadDrafts();
  // While courses build, refresh their state now and then.
  timer = setInterval(async () => {
    if (!main.isConnected) return clearInterval(timer);
    if (!d.totals.building) return;
    try { d = await api.get("/api/admin/school"); draw(); } catch { /* try again next time */ }
  }, 15000);
  onCleanup(() => clearInterval(timer));
}
