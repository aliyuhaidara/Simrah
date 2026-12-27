// The course catalogue: finished courses a learner can add to their library in one tap — no upload, no waiting.
import { api } from "../api.js";
import { go, learnerType, state } from "../main.js";
import { online, saveBundle } from "../offline.js";
import { confirmDialog, h, icon, mdEl, mdInline, modal, plural, toast } from "../ui.js";
import { cover } from "./islamicLibrary.js";

const AUDIENCE = { all: "Everyone", student: "Students", professional: "Professionals" };
const STATUS = { pending: ["Waiting for approval", ""], listed: ["In the Library", "good"], hidden: ["Hidden by the administrator", ""], declined: ["Not accepted", "bad"] };
export const statusPill = (s) => h("span", { class: "pill " + (STATUS[s]?.[1] || "") }, STATUS[s]?.[0] || s);
export const studyTime = (min) => (min >= 90 ? `about ${Math.round(min / 60)} hours` : `about ${Math.max(5, Math.round(min / 5) * 5)} min`);
const closeModal = (el) => el.closest(".modal-back")?.querySelector(".icon-btn")?.click();

/** Adds a catalogue course to the learner's library and opens it. */
async function addCourse(entry, btn) {
  if (!online()) return toast("You're offline — adding a course needs a connection.");
  btn.disabled = true;
  const label = btn.lastChild.textContent;
  btn.lastChild.textContent = "Adding…";
  try {
    const r = await api.post(`/api/catalogue/${entry.id}/add`, {}, { noOffline: true });
    toast(r.already ? "Already in My courses" : "Added — ready to study");
    saveBundle(r.packId).catch(() => {}); // keep it on this device too, so it works offline straight away
    go(`/pack/${r.packId}`);
  } catch (e) {
    btn.disabled = false;
    btn.lastChild.textContent = label;
    if (e.pass) return; // the passes sheet is open
    if (e.extra?.upgrade || e.status === 402) {
      const see = await modal("Your plan is full", h("p", null, e.message), [{ label: "Not now", class: "ghost", value: false }, { label: "See plans", value: true }]);
      if (see) go("/plans");
    } else toast(e.message);
  }
}

const facts = (e) => [plural(e.lessons, "lesson"), plural(e.questions, "question"), e.past ? `${e.past} past` : null, studyTime(e.minutes)].filter(Boolean).join(" · ");
const forWhom = (e) => [e.institution, e.level].filter(Boolean).join(" · ");

/** v1.52 a course on a Library shelf: its cover (colour by subject, spine label with the call number) and its details. */
function courseTile(e) {
  const open = `/catalogue/${e.id}`;
  return h("a", { class: "lib-book" + (e.added ? " added" : ""), href: e.added ? `/pack/${e.added}` : open, "data-link": "" },
    cover({ title: e.title, author: forWhom(e) || e.categoryName, callNo: e.callNo || "", tone: e.tone || "teal" }, "course"),
    h("span", { class: "lib-book-text" }, h("b", null, e.title), h("small", null, e.subfolder || forWhom(e) || e.categoryName),
      h("small", { class: "lib-book-facts" }, e.added ? "✓ In my courses" : [plural(e.lessons, "lesson"), e.adds ? plural(e.adds, "reader") : "New"].join(" · "))));
}

/** An Islamic book: read and understood chapter by chapter (v1.26: no exam or certificate). */
function bookCard(e) {
  const open = `/catalogue/${e.id}`;
  const add = h("button", { class: "btn small", type: "button" }, icon("plus"), "Add");
  add.addEventListener("click", () => addCourse(e, add));
  return h("article", { class: "cat-card bk-card" },
    h("a", { class: "bk-cover", href: open, "data-link": "", "aria-hidden": "true", tabindex: "-1" }, h("span", null, e.title), e.institution ? h("small", null, e.institution) : null),
    h("div", { class: "bk-body" },
      h("h3", null, h("a", { href: open, "data-link": "" }, e.title)),
      e.institution ? h("p", { class: "cat-for" }, e.institution) : null,
      e.audience === "teens" ? h("span", { class: "pill accent bk-teen" }, "Good for teenagers") : null,
      h("p", { class: "cat-facts" }, `${plural(e.lessons, "chapter")} · ${plural(e.questions, "question")}`),
      h("p", { class: "bk-cert" }, icon("sparkle"), "Explained by Simrah, chapter by chapter"),
      h("div", { class: "cat-foot" },
        h("span", { class: "tiny muted" }, e.adds ? `${plural(e.adds, "reader")}` : "New"),
        e.added ? h("a", { class: "btn small soft", href: `/pack/${e.added}`, "data-link": "" }, icon("book"), "Read") : add)));
}

/** The Islamic books on their own page, from the Islamic books tab. */
export const islamicBooks = (ctx) => catalogue({ ...ctx, query: new URLSearchParams("section=islamic"), only: true });

export async function catalogue({ main, setTitle, query, only = false }) {
  setTitle(only ? "Islamic books" : "The Library", only ? "/" : "/library");
  main.className = "main wide";
  const lt = learnerType();
  const f = { q: query.get("q") || "", category: query.get("category") || "", audience: "", sort: "popular", section: query.get("section") || (lt === "secondary" ? "school" : lt === "professional" ? "professional" : "higher"), group: "" };
  let d = null;

  const search = h("input", { class: "input", type: "search", value: f.q, placeholder: "Search by course, code, school or topic", "aria-label": "Search the Library" });
  const sort = h("select", { class: "input", "aria-label": "Sort" }, [["popular", "Most added"], ["new", "Newest"], ["az", "A to Z"]].map(([v, l]) => h("option", { value: v }, l)));
  const audience = h("select", { class: "input", "aria-label": "Who it is for" }, [["", "For everyone"], ["student", "For students"], ["professional", "For professionals"]].map(([v, l]) => h("option", { value: v }, l)));
  const cats = h("div", { class: "cat-chips", role: "group", "aria-label": "Subject" });
  const tabs = h("div", { class: "cat-sections", role: "tablist", "aria-label": "Wings of the Library" });
  const results = h("div");
  const mineBox = h("div");

  const withdraw = async (e) => {
    const live = e.status === "listed";
    if (!(await confirmDialog(live ? "Take this course off the Library's shelves?" : "Cancel this offer?", live ? `“${e.title}” will no longer be offered to others. Learners who already added it keep their copy.` : `“${e.title}” will not be reviewed.`, live ? "Withdraw" : "Cancel offer", true))) return;
    await api.del(`/api/catalogue/${e.id}`).catch((err) => toast(err.message));
    load();
  };

  /** Secondary school: one card per subject, listing the classes and exams that are ready to add. */
  const subjectCard = (name, list) => {
    const sc = list[0].school;
    return h("article", { class: "cat-subject" },
      h("div", { class: "cs-head" }, h("span", { class: "cs-emoji", "aria-hidden": "true" }, sc.emoji || "📘"), h("div", { style: { minWidth: 0 } }, h("h3", null, name), h("small", null, `${plural(list.length, "course")} · ${plural(list.reduce((n, e) => n + e.lessons, 0), "lesson")}`))),
      h("div", { class: "cs-opts" }, [...list].sort((x, y) => x.school.order - y.school.order).map((e) =>
        h("a", { class: "cs-opt" + (e.added ? " added" : ""), href: e.added ? `/pack/${e.added}` : `/catalogue/${e.id}`, "data-link": "", title: e.title },
          h("b", null, e.school.label), h("small", null, e.added ? "Open" : `${e.lessons} lessons`), e.added ? icon("check") : null))));
  };
  const heading = (text, n) => h("h3", { class: "section-title cat-group-title" }, text, h("small", null, String(n)));
  const groupBy = (items, keyFn) => { const m = new Map(); for (const e of items) { const k = keyFn(e); if (!m.has(k)) m.set(k, []); m.get(k).push(e); } return [...m].sort((x, y) => (y[0] === YOUNG) - (x[0] === YOUNG)); };
  // v1.12.3: secondary school students see the books chosen for teenagers first, on their own shelf.
  const YOUNG = "For young learners";
  const shelfOf = (e) => (lt === "secondary" && e.audience === "teens" ? YOUNG : e.level || "Other books");

  const draw = () => {
    const sections = d.sections?.length ? d.sections : [];
    // Open on the learner's own section, unless it is empty and another has courses.
    if (!only && sections.length && !sections.find((s) => s.id === f.section)?.count && !f.q) {
      const first = sections.find((s) => s.count);
      if (first && first.id !== f.section) { f.section = first.id; f.category = ""; return load(); }
    }
    tabs.replaceChildren(sections.map((s) => h("button", { type: "button", role: "tab", "aria-selected": String(f.section === s.id), class: "cat-tab" + (f.section === s.id ? " on" : ""), onclick: () => { if (s.id === "islamic" && !only) return go("/islamic"); f.section = s.id; f.category = ""; f.group = ""; load(); } },
      icon(s.id === "school" ? "school" : s.id === "professional" ? "award" : s.id === "islamic" ? "crescent" : "cap"), h("span", null, s.name), h("small", null, s.count))));
    const school = f.section === "school";
    const books = f.section === "islamic";
    const professional = f.section === "professional";
    audience.hidden = school || books;
    let items = d.items;
    if (books) {
      const topics = groupBy(items, shelfOf);
      cats.replaceChildren(
        h("button", { type: "button", class: "chip" + (!f.group ? " on" : ""), onclick: () => { f.group = ""; draw(); } }, "All topics"),
        topics.map(([g, list]) => h("button", { type: "button", class: "chip" + (f.group === g ? " on" : ""), onclick: () => { f.group = f.group === g ? "" : g; draw(); } }, g, h("small", null, list.length))));
      if (f.group) items = items.filter((e) => shelfOf(e) === f.group);
    } else if (school) {
      const groups = groupBy(items, (e) => e.school?.groupName || "Other subjects");
      cats.replaceChildren(
        h("button", { type: "button", class: "chip" + (!f.group ? " on" : ""), onclick: () => { f.group = ""; draw(); } }, "All subjects"),
        groups.map(([g, list]) => h("button", { type: "button", class: "chip" + (f.group === g ? " on" : ""), onclick: () => { f.group = f.group === g ? "" : g; draw(); } }, g, h("small", null, new Set(list.map((e) => e.school.subject)).size))));
      if (f.group) items = items.filter((e) => e.school?.groupName === f.group);
    } else if (professional) {
      const folders = groupBy(items, (e) => e.subfolder || e.categoryName || "General");
      cats.replaceChildren(
        h("button", { type: "button", class: "chip" + (!f.group ? " on" : ""), onclick: () => { f.group = ""; draw(); } }, "All professional courses"),
        folders.map(([g, list]) => h("button", { type: "button", class: "chip" + (f.group === g ? " on" : ""), onclick: () => { f.group = f.group === g ? "" : g; draw(); } }, g, h("small", null, list.length))));
      if (f.group) items = items.filter((e) => (e.subfolder || e.categoryName || "General") === f.group);
    } else {
      cats.replaceChildren(
        h("button", { type: "button", class: "chip" + (!f.category ? " on" : ""), onclick: () => { f.category = ""; load(); } }, "All subjects"),
        d.categories.map((c) => h("button", { type: "button", class: "chip" + (f.category === c.id ? " on" : ""), onclick: () => { f.category = f.category === c.id ? "" : c.id; load(); } }, c.name, h("small", null, c.count))));
    }
    const filtered = f.q || f.category || f.audience || f.group;
    let body;
    if (!items.length) body = null;
    else if (books) {
      body = [h("p", { class: "notice info small bk-intro" }, icon("crescent"), h("span", null, h("b", null, "Read and understand. "), "Each book is explained by Simrah chapter by chapter, beside the book's own words, with questions to practise each chapter.")),
        ...groupBy(items, shelfOf).map(([g, list]) => [heading(g, list.length), h("div", { class: "grid two cat-grid" }, list.map(bookCard))])];
    } else if (school) {
      const order = ["Core subjects", "Sciences", "Commercial", "Arts", "Languages", "Religious studies", "Technical", "Trade subjects"];
      body = groupBy(items, (e) => e.school.groupName).sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0])).map(([g, list]) => {
        const subjects = groupBy(list, (e) => e.school.subjectName).sort((x, y) => x[0].localeCompare(y[0]));
        return [heading(g, subjects.length), h("div", { class: "cat-subjects" }, subjects.map(([name, l]) => subjectCard(name, l)))];
      });
    } else if (professional && f.sort === "popular" && !f.group && !f.q && !f.category && !f.audience) {
      body = groupBy(items, (e) => e.folder || "Professional").map(([folder, list]) => [heading(folder, list.length),
        ...groupBy(list, (e) => e.subfolder || e.categoryName || "General").map(([subfolder, courses]) => [heading(subfolder, courses.length), h("div", { class: "grid two cat-grid" }, courses.map(courseTile))])]);
    } else if (f.sort === "popular" && !f.category && !f.q) {
      // v1.52 a shelf for each subject, with its class number.
      body = groupBy(items, (e) => e.categoryName).sort((x, y) => y[1].length - x[1].length).map(([g, list]) => h("section", { class: `lib-shelf tone-${list[0].tone || "teal"}` },
        h("header", null, h("span", { class: "lib-shelf-code" }, (list[0].callNo || "").split(" ").slice(0, 2).join(" ")), h("h3", null, g), h("small", null, plural(list.length, "course"))),
        h("div", { class: "lib-row" }, list.map(courseTile))));
    } else body = [h("p", { class: "small muted" }, `${plural(items.length, "course")} found`), h("div", { class: "lib-grid" }, items.map(courseTile))];
    results.replaceChildren(
      body || h("div", { class: "card flat empty" }, icon(filtered ? "search" : books ? "quran" : "library"),
            h("h3", null, filtered ? "Nothing matches that" : school ? "No school subjects here yet" : books ? "No Islamic books here yet" : "No courses here yet"),
            h("p", { class: "muted" }, !filtered && books ? "New books are added by the administrators. Check back soon." : filtered ? "Try fewer words, or another subject. If your course isn't here, upload your material and Simrah will build it." : school ? "Subjects appear here as soon as Simrah builds them. Start one from the School hub." : d.canOffer ? "When someone shares a finished course it appears here for everyone. Be the first: open one of your courses and tap Share in the Library." : "Courses appear here as they are added."),
            books ? null : school ? h("a", { class: "btn soft", href: "/school", "data-link": "" }, icon("school"), "Open the School hub") : h("a", { class: "btn soft", href: "/new", "data-link": "" }, icon("upload"), "Upload my own material")));
    mineBox.replaceChildren(d.mine.length ? [
      h("h3", { class: "section-title" }, "Shared by you", h("small", null, String(d.mine.length))),
      d.mine.map((e) => h("div", { class: "card cat-mine" },
        h("div", { class: "grow", style: { minWidth: 0 } },
          h("b", null, e.title), h("div", { class: "up-meta" }, statusPill(e.status), h("span", null, facts(e)), e.status === "listed" ? h("span", null, e.adds ? `${plural(e.adds, "learner")} added it` : "nobody has added it yet") : null),
          e.status === "declined" && e.note ? h("p", { class: "small", style: { margin: "6px 0 0" } }, h("b", null, "Administrator's note: "), e.note) : null,
          e.status === "pending" ? h("p", { class: "tiny muted", style: { margin: "6px 0 0" } }, "An administrator looks at every course before others can see it.") : null),
        h("div", { class: "row wrap", style: { gap: "8px" } },
          h("a", { class: "btn small ghost", href: `/catalogue/${e.id}`, "data-link": "" }, "View"),
          h("button", { class: "btn small danger", type: "button", onclick: () => withdraw(e) }, e.status === "listed" ? "Withdraw" : "Remove")))),
    ] : []);
  };

  const load = async () => {
    try { d = await api.get("/api/catalogue?" + qsOf()); } catch (e) { return toast(e.message); }
    if (main.isConnected) draw();
  };
  let t;
  search.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { f.q = search.value.trim(); load(); }, 250); });
  sort.addEventListener("change", () => { f.sort = sort.value; load(); });
  audience.addEventListener("change", () => { f.audience = audience.value; load(); });

  const qsOf = () => new URLSearchParams(Object.entries(f).filter(([k, v]) => v && k !== "group"));
  d = await api.get("/api/catalogue?" + qsOf());
  if (!d.on) {
    main.replaceChildren(h("div", { class: "card flat empty" }, icon("library"), h("h3", null, "The Library isn't open"), h("p", { class: "muted" }, "Upload your own material and Simrah will build the course for you."), h("a", { class: "btn", href: "/new", "data-link": "" }, icon("upload"), "New course from my files")));
    return;
  }
  main.replaceChildren(
    h("header", { class: "lib-hero" },
      h("h2", { class: "page-title" }, only ? [icon("quran", "page-ico"), "Islamic books"] : [icon("library", "page-ico"), "The Library"]),
      only ? h("p", { class: "lead" }, "Classic Islamic books, explained by Simrah chapter by chapter beside the book's own words, with questions to practise each chapter.")
        : h("p", { class: "lead" }, d.total ? "Ready-made courses, catalogued and shelved by subject. Borrow one into your courses and start studying straight away: no upload, no waiting." : "Ready-made courses you can add and start studying straight away."),
      !only && d.stats?.courses ? h("p", { class: "lib-stats" }, h("span", null, h("b", null, String(d.stats.courses)), " courses"), h("span", null, h("b", null, String(d.stats.lessons)), " lessons"), h("span", null, h("b", null, String(d.stats.readers)), " readers")) : null),
    !online() ? h("p", { class: "notice info small" }, icon("wifioff"), " You're offline. You can look around, but adding a course needs a connection.") : null,
    // v1.46 the two Sahihs, complete, on the Islamic books shelf (read in My Deen, no AI).
    only ? h("a", { class: "dn-library-card", href: "/deen/books", "data-link": "" }, h("span", { class: "dn-library-ico" }, icon("book")),
      h("div", { class: "grow" }, h("small", null, "Hadith · complete, Arabic and English"), h("b", null, "Hadith Collections"), h("span", null, "Bukhari, Muslim, the Sunan, the Muwatta, Riyad as-Salihin and more")), icon("next")) : null,
    d.toReview ? h("a", { class: "notice info small role-nudge", href: "/admin/library/shared-courses", "data-link": "" }, icon("shield"), h("span", null, h("b", null, `${plural(d.toReview, "course")} waiting for your approval. `), "Review them in The Library."), icon("next")) : null,
    !only && state.user?.role === "admin" ? h("a", { class: "btn soft small", href: "/admin/library?tab=courses", "data-link": "" }, icon("pencil"), "The register") : null,
    d.total ? h("div", { class: "cat-filters" }, h("div", { class: "cat-search" }, icon("search"), search), audience, sort) : null,
    d.total && !only ? tabs : null,
    d.total ? cats : null,
    results,
    only ? null : mineBox,
    only ? null : h("p", { class: "tiny muted", style: { marginTop: "22px" } }, icon("shield"), " A course you add becomes your own copy: your progress and answers are private to you, and you can rename or delete it. ",
      d.canOffer ? "Have a finished course others could use? Open it and tap Share in the Library." : ""),
  );
  draw();
}

/** One catalogue course: what is in it, a look at the first lesson, and the button to add it. */
export async function catalogueCourse({ main, setTitle, params }) {
  const e = await api.get(`/api/catalogue/${params.id}`);
  setTitle(e.title, "/catalogue");
  main.className = "main wide";
  const book = e.kind === "islamic";
  const add = h("button", { class: "btn big", type: "button" }, icon("plus"), book ? "Add the book and start reading" : "Add to my courses");
  add.addEventListener("click", () => addCourse(e, add));
  const live = e.status === "listed";
  const withdraw = async () => {
    if (!(await confirmDialog(live ? "Take this course off the Library's shelves?" : "Remove this offer?", live ? "It will no longer be offered to others. Learners who already added it keep their copy." : "It will not be reviewed.", live ? "Withdraw" : "Remove", true))) return;
    try { await api.del(`/api/catalogue/${e.id}`); toast("Taken off the shelves"); go("/catalogue", { replace: true }); } catch (err) { toast(err.message); }
  };
  const fact = (n, label) => h("div", { class: "cat-fact" }, h("b", null, n), h("span", null, label));
  const s = e.sample;
  main.replaceChildren(
    h("div", { class: "cat-hero" + (book ? "" : " with-cover") },
      book ? null : cover({ title: e.title, author: forWhom(e) || e.categoryName, callNo: e.callNo || "", tone: e.tone || "teal" }, "big course"),
      h("div", { class: "cat-top" }, h("span", { class: "cat-kind" }, book ? `Islamic book · ${e.level || "Book"}` : e.categoryName), e.featured ? h("span", { class: "pill accent" }, icon("star"), "Recommended") : null, live ? null : statusPill(e.status)),
      h("h2", null, e.title),
      book ? (e.institution ? h("p", { class: "cat-for" }, `by ${e.institution}`) : null) : forWhom(e) || e.audience !== "all" ? h("p", { class: "cat-for" }, [forWhom(e), e.audience !== "all" ? `For ${AUDIENCE[e.audience].toLowerCase()}` : ""].filter(Boolean).join(" · ")) : null,
      e.blurb ? h("p", { class: "cat-lead" }, e.blurb) : null,
      h("div", { class: "cat-factrow" },
        fact(e.lessons, book ? (e.lessons === 1 ? "chapter" : "chapters") : e.lessons === 1 ? "lesson" : "lessons"),
        fact(e.questions, "practice questions"),
        e.written ? fact(e.written, "written questions") : null,
        e.past ? fact(e.past, "past questions") : null,
        fact(e.cards, "flashcards"),
        fact(studyTime(e.minutes).replace("about ", "~"), "of reading"),
        null),
      h("div", { class: "cat-cta" },
        e.added ? h("a", { class: "btn big", href: `/pack/${e.added}`, "data-link": "" }, icon("play"), "Open in my courses")
          : e.own ? h("span", { class: "notice info small" }, "This is your course. Others can add their own copy of it.")
          : live || e.admin ? add : null,
        h("span", { class: "tiny muted" }, [e.credit ? `Shared by ${e.credit}` : `From the ${state.config.appName} library`, e.adds ? `${plural(e.adds, "learner")} added it` : null].filter(Boolean).join(" · ")))),
    e.status === "declined" && e.note ? h("p", { class: "notice small" }, h("b", null, "Administrator's note: "), e.note) : null,
    e.status === "pending" ? h("p", { class: "notice info small" }, "Waiting for an administrator to approve it. Only you and the administrator can see this page until then.") : null,
    // v1.52 the course's catalogue record, as in a library.
    h("section", { class: "card lib-record" }, h("h3", null, icon("file"), " Library record"),
      h("dl", null, [["Accession no.", e.accession], ["Call no.", e.callNo], ["Subject", book ? e.level : e.school ? `${e.school.subjectName} (${e.school.groupName})` : e.categoryName],
        [book ? "Author" : "School or exam body", e.institution], [book ? "" : "Course code or level", book ? "" : e.school ? e.school.label : e.level],
        ["Shared by", e.credit || ""], ["On the shelves since", e.listedAt ? new Date(e.listedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : ""],
        ["Readers", e.adds ? String(e.adds) : ""]].filter(([k, v]) => k && v).map(([k, v]) => [h("dt", null, k), h("dd", null, v)]))),

    book ? h("div", { class: "card flat bk-how" }, h("b", null, icon("book"), " How to read it"),
      h("ol", { class: "small" }, h("li", null, "Read each chapter: the book's own words, with Simrah's explanation beside them."), h("li", null, "Mark each chapter as read, and practise with its questions."), h("li", null, "Ask Simrah when something is unclear: simpler, with an example, or step by step."))) : null,
    h("h3", { class: "section-title" }, book ? "Chapters" : "What you'll learn", h("small", null, plural(e.outline.length, book ? "chapter" : "lesson"))),
    h("ol", { class: "cat-outline" }, e.outline.map((o) => h("li", null, h("div", null, h("b", null, o.title), o.summary ? h("p", null, mdInline(o.summary)) : null), h("span", { class: "tiny muted" }, `${o.minutes} min`)))),

    s ? h("details", { class: "card flat cat-sample" },
      h("summary", null, icon("eye"), h("span", null, "A look inside: the first lesson"), h("small", null, s.title)),
      s.summary ? h("p", { class: "lead-text small" }, mdInline(s.summary)) : null,
      s.keyPoints.length ? h("ul", { class: "cat-points" }, s.keyPoints.map((k) => h("li", null, icon("check"), mdInline(typeof k === "string" ? k : k.text || "")))) : null,
      s.explanation ? mdEl(s.explanation, "prose small") : null,
      h("p", { class: "tiny muted" }, book ? "Each chapter comes with the book's text, Simrah's explanation, key terms and practice questions." : "The full lesson also has a real-life scenario, practice questions, common traps and a teach-back.")) : null,

    h("div", { class: "row wrap", style: { gap: "8px", marginTop: "18px" } },
      e.admin ? h("a", { class: "btn soft small", href: "/admin/library/shared-courses", "data-link": "" }, icon("shield"), "Manage in The Library") : null,
      e.own ? h("button", { class: "btn danger small", type: "button", onclick: withdraw }, live ? "Take it off the shelves" : "Remove this offer") : null),
    book ? h("p", { class: "tiny muted", style: { marginTop: "18px" } }, icon("shield"), " Simrah explains only what the book says. If an explanation ever seems different from the book, the book is right, and you can tell us from Help and support.") : h("p", { class: "tiny muted", style: { marginTop: "18px" } }, icon("shield"), " Adding this gives you your own copy, with flashcards, quizzes, mock exams, the tutor and offline study. Your progress is private to you. Lessons are written by AI from the shared material, so check anything that looks off against your own notes or syllabus."),
  );
}

/* ---------- sharing a course ---------- */

/** The fields that describe a course in the catalogue. Returns the element and a function that reads it. */
export function detailsForm(v, categories) {
  const title = h("input", { class: "input", value: v.title || "", maxlength: 100 });
  const blurb = h("textarea", { class: "input", rows: 3, maxlength: 400, placeholder: "One or two sentences on what the course covers." }, v.blurb || "");
  const category = h("select", { class: "input" }, categories.map((c) => h("option", { value: c.id, selected: c.id === v.category }, c.name)));
  const institution = h("input", { class: "input", value: v.institution || "", maxlength: 80, placeholder: "e.g. NOUN, ICAN, ACCA" });
  const level = h("input", { class: "input", value: v.level || "", maxlength: 60, placeholder: "e.g. BUS 205, 200 level, Skills level" });
  const audience = h("select", { class: "input" }, Object.entries(AUDIENCE).map(([id, name]) => h("option", { value: id, selected: id === (v.audience || "all") }, name)));
  const el = h("div", null,
    h("label", { class: "field" }, h("span", null, "Course name"), title),
    h("label", { class: "field" }, h("span", null, "Short description"), blurb),
    h("div", { class: "form-two" },
      h("label", { class: "field" }, h("span", null, "Subject"), category),
      h("label", { class: "field" }, h("span", null, "Who is it for?"), audience)),
    h("div", { class: "form-two" },
      h("label", { class: "field" }, h("span", null, "School or exam body"), institution),
      h("label", { class: "field" }, h("span", null, "Course code or level"), level)));
  return { el, read: () => ({ title: title.value.trim(), blurb: blurb.value.trim(), category: category.value, institution: institution.value.trim(), level: level.value.trim(), audience: audience.value }), title };
}

/**
 * Everything about one course and the catalogue, in one dialog: offer it, see where the offer stands, correct the
 * details, withdraw it, or mark the course private. Resolves true when something changed.
 */
export async function shareDialog(packId) {
  let info;
  try { info = await api.get(`/api/packs/${packId}/share`, { noOffline: true }); } catch (e) { toast(e.message); return false; }
  const e = info.entry;
  const reviewed = info.mode === "review" && !info.admin;
  let changed = false;

  if (!info.canOffer) {
    // Only the administrator adds courses. The learner can still see that theirs was added, withdraw it, or keep it private.
    if (e) {
      const r = await modal("Your course in the Library", h("div", null,
        h("div", { class: "up-meta", style: { margin: "0 0 12px" } }, statusPill(e.status), e.adds ? h("span", null, `${plural(e.adds, "learner")} added it`) : null),
        h("p", null, "The administrator added this course to the Library so other learners can study it without uploading the material again. They get their own copy of the lessons and questions — never your progress, answers or name."),
        h("p", { class: "muted small" }, "You can take it out at any time: the course is then marked private, so it isn't added again. Learners who already added it keep their copy.")),
        [{ label: "Withdraw it", class: "danger", value: "withdraw" }, { label: "Leave it there", value: false }]);
      if (r !== "withdraw") return false;
      await api.del(`/api/catalogue/${e.id}`).then((x) => toast(x.madePrivate ? "Removed, and this course is now private" : "Removed from the Library")).catch((err) => toast(err.message));
      return true;
    }
    const r = await modal(info.private ? "This course is private" : "The Library", h("div", null,
      h("p", null, info.private ? "You've marked this course as private, so the administrator cannot add it to the Library." : "The administrator can add finished courses to the Library, so other learners can study them without uploading the same material. Others would get the lessons and questions — never your progress, answers or name."),
      info.private ? null : h("p", { class: "muted small" }, "Prefer to keep this course to yourself? Mark it private.")),
      [{ label: info.private ? "Allow it to be shared" : "Keep private", class: "ghost", value: "toggle" }, { label: "Close", value: false }]);
    if (r !== "toggle") return false;
    await api.patch(`/api/packs/${packId}`, { private: !info.private }).then(() => toast(info.private ? "This course can be shared again" : "This course is now private")).catch((err) => toast(err.message));
    return true;
  }
  if (info.private && !e) {
    const r = await modal("This course is private", h("p", null, "You've marked this course as private, so it is never offered for the Library — not by you, and not by the administrator."),
      [{ label: "Keep it private", class: "ghost", value: false }, { label: "Allow sharing", value: true }]);
    if (!r) return false;
    await api.patch(`/api/packs/${packId}`, { private: false }).catch((err) => toast(err.message));
    return true;
  }
  if (info.blocker && !e) {
    const r = await modal("Not ready to share yet", h("div", null, h("p", null, info.blocker), h("p", { class: "tiny muted" }, "Prefer to keep this course to yourself? Mark it private and it will never be offered for the Library.")),
      [{ label: "Keep private", class: "ghost", value: "private" }, { label: "OK", value: false }]);
    if (r === "private") { await api.patch(`/api/packs/${packId}`, { private: true }).then(() => toast("This course is now private")).catch((err) => toast(err.message)); return true; }
    return false;
  }

  const form = detailsForm(e || info.suggested, info.categories);
  const credit = h("input", { type: "checkbox", checked: !!e?.credit });
  const agree = h("input", { type: "checkbox" });
  const error = h("p", { class: "form-error", hidden: true });
  const submit = h("button", { class: "btn", type: "button" }, e && e.status !== "declined" ? "Save changes" : reviewed ? (e ? "Send again" : "Send for approval") : "Add to the Library");
  const body = h("div", { class: "share-form" },
    e ? h("div", { class: "up-meta", style: { margin: "0 0 12px" } }, statusPill(e.status), e.status === "listed" ? h("span", null, e.adds ? `${plural(e.adds, "learner")} added it` : "nobody has added it yet") : null) : null,
    e?.status === "declined" && e.note ? h("p", { class: "notice small" }, h("b", null, "Administrator's note: "), e.note, " You can change the details and send it again.") : null,
    !e ? h("p", { class: "muted", style: { marginTop: 0 } }, "Let other learners study this course without uploading the material again. They get their own copy; nothing about you goes with it.") : null,
    form.el,
    h("label", { class: "check-row" }, credit, h("span", null, "Show my first name on it ", h("small", { class: "muted" }, `(“Shared by ${String(state.user.name).split(" ")[0]}”)`))),
    h("div", { class: "share-what" },
      h("b", null, "What others receive"),
      h("ul", null,
        h("li", null, icon("check"), "The lessons, questions, flashcards and past questions"),
        h("li", null, icon("check"), "The text of the material you uploaded (the tutor answers from it)"),
        h("li", null, icon("x"), "Never your progress, answers, marks, profile or email"))),
    h("label", { class: "check-row" }, agree, h("span", null, "I have the right to share this material, and it holds nothing private or personal.")),
    reviewed && (!e || e.status !== "listed") ? h("p", { class: "tiny muted" }, "An administrator looks at every course before others can see it. You can withdraw it at any time.") : null,
    error,
    h("div", { class: "row wrap", style: { marginTop: "14px", justifyContent: "flex-end", gap: "8px" } },
      e ? h("button", { class: "btn danger", type: "button", onclick: async () => {
        if (!(await confirmDialog(e.status === "listed" ? "Withdraw from the Library?" : "Remove this offer?", e.status === "listed" ? "It will no longer be offered to others. Learners who already added it keep their copy." : "It will not be reviewed.", e.status === "listed" ? "Withdraw" : "Remove", true))) return;
        try { await api.del(`/api/catalogue/${e.id}`); toast("Removed from the Library"); changed = true; closeModal(body); } catch (err) { toast(err.message); }
      } }, e.status === "listed" ? "Withdraw" : "Remove offer") : h("button", { class: "btn ghost", type: "button", onclick: async () => {
        try { await api.patch(`/api/packs/${packId}`, { private: true }); toast("This course is now private"); changed = true; closeModal(body); } catch (err) { toast(err.message); }
      } }, icon("lock"), "Keep private instead"),
      submit));
  submit.addEventListener("click", async () => {
    error.hidden = true;
    const fail = (msg, el) => { error.textContent = msg; error.hidden = false; el?.focus(); };
    if (!form.read().title) return fail("Give the course a name.", form.title);
    if (!agree.checked) return fail("Please tick the box to confirm you may share this material.", agree);
    submit.disabled = true;
    try {
      const r = await api.post(`/api/packs/${packId}/share`, { ...form.read(), credit: credit.checked, agree: true }, { noOffline: true });
      toast(r.status === "listed" ? "It's in the Library" : "Sent — an administrator will take a look");
      changed = true;
      closeModal(body);
    } catch (err) {
      submit.disabled = false;
      fail(err.message);
    }
  });
  await modal(e ? "Your course in the Library" : "Share in the Library", body);
  return changed;
}
