import { api } from "../api.js";
import { go, state } from "../main.js";
import { online, saveBundle } from "../offline.js";
import { h, icon, modal, plural, sheet, toast } from "../ui.js";
import { shareBookPassage } from "../deen/readingCard.js";
import { openExport } from "../export.js";

/*
 * v1.51 The Library: the Islamic books as a modern library. Shelves by subject (the subjects of Deen Academy), a
 * search across titles, authors and chapters, filters and sorting, and for each book its catalogue record (accession
 * and call numbers, author, language, edition) and contents. The administrator keeps the register (adminLibrary).
 */

/** A book cover drawn from its details: the subject's colour, the title, the author, and the spine label. */
export function cover(b, size = "") {
  return h("span", { class: `lib-cover tone-${b.tone}${size ? ` ${size}` : ""}`, "aria-hidden": "true" },
    h("span", { class: "lib-cover-band" }),
    h("b", null, b.title.replace(/\s*\(.*\)\s*$/, "")),
    b.author ? h("small", null, b.author.replace(/\s*\(.*\)\s*$/, "")) : null,
    h("i", { class: "lib-cover-label" }, b.callNo));
}
const facts = (b) => [plural(b.chapters, "chapter"), b.language || "English", b.readers ? plural(b.readers, "reader") : null].filter(Boolean).join(" · ");

function bookTile(b) {
  return h("a", { class: "lib-book", href: `/islamic/${b.id}`, "data-link": "" }, cover(b),
    h("span", { class: "lib-book-text" }, h("b", null, b.title), h("small", null, b.author || "Author not recorded"), h("small", { class: "lib-book-facts" }, facts(b))));
}

async function addBook(b, btn) {
  if (!online()) return toast("You're offline: adding a book needs a connection.");
  btn.disabled = true;
  try {
    const r = await api.post(`/api/catalogue/${b.id}/add`, {}, { noOffline: true });
    toast(r.already ? "Already in your books" : "Added: ready to read");
    saveBundle(r.packId).catch(() => {});
    go(`/pack/${r.packId}`);
  } catch (e) {
    btn.disabled = false;
    if (e.pass) return;
    if (e.extra?.upgrade || e.status === 402) { if (await modal("Your plan is full", h("p", null, e.message), [{ label: "Not now", class: "ghost", value: false }, { label: "See plans", value: true }])) go("/plans"); } else toast(e.message);
  }
}

export async function library({ main, setTitle, query }) {
  setTitle("The Library", "/deen");
  main.className = "main wide";
  const f = { q: query.get("q") || "", subject: query.get("subject") || "", lang: "", sort: query.get("sort") || "title" };
  const results = h("div", { class: "lib-results" });
  const shelves = h("div", { class: "chips lib-shelf-nav" });
  const statsEl = h("p", { class: "lib-stats" });
  const search = h("input", { type: "search", class: "input", placeholder: "Search titles, authors and chapters", value: f.q, "aria-label": "Search the Library" });
  const lang = h("select", { class: "input", "aria-label": "Language" }, h("option", { value: "" }, "Any language"));
  const sort = h("select", { class: "input", "aria-label": "Sort" }, [["title", "Title A–Z"], ["author", "Author"], ["newest", "Newest"], ["readers", "Most read"]].map(([v, l]) => h("option", { value: v, selected: v === f.sort }, l)));
  let timer = 0;
  search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { f.q = search.value.trim(); load(); }, 280); });
  lang.addEventListener("change", () => { f.lang = lang.value; load(); });
  sort.addEventListener("change", () => { f.sort = sort.value; load(); });
  let first = true;
  const load = async () => {
    const d = await api.get(`/api/library?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`).catch((e) => ({ error: e }));
    if (d.error) return results.replaceChildren(h("p", { class: "muted" }, d.error.message));
    if (first) { lang.append(...d.languages.map((l) => h("option", { value: l }, l))); first = false; }
    statsEl.replaceChildren(h("span", null, h("b", null, String(d.total)), d.total === 1 ? " book" : " books"), h("span", null, h("b", null, String(d.stats.chapters)), " chapters"), h("span", null, h("b", null, String(d.stats.authors)), d.stats.authors === 1 ? " author" : " authors"), h("span", null, h("b", null, String(d.stats.readers)), " readers"));
    shelves.replaceChildren(
      h("button", { type: "button", class: "chip" + (!f.subject ? " on" : ""), onclick: () => { f.subject = ""; load(); } }, "All shelves"),
      ...d.shelves.map((s) => h("button", { type: "button", class: "chip" + (f.subject === s.id ? " on" : ""), onclick: () => { f.subject = f.subject === s.id ? "" : s.id; load(); } }, icon(s.ic), `${s.title.split(":")[0]} `, h("small", null, String(s.count)))));
    history.replaceState(history.state, "", `/islamic${f.q || f.subject ? `?${new URLSearchParams(Object.entries({ q: f.q, subject: f.subject }).filter(([, v]) => v))}` : ""}`);
    if (!d.total) return results.replaceChildren(h("div", { class: "empty" }, icon("library"), h("h3", null, "The shelves are being filled"), h("p", { class: "muted" }, "Classic Islamic books will appear here soon, in sha Allah.")));
    if (!d.found) return results.replaceChildren(h("p", { class: "muted center" }, "No book matches. Try another word, or all shelves."));
    // Browsing: a shelf for each subject. Searching or one shelf: every match, in the chosen order.
    if (!f.q && !f.subject && !f.lang) {
      results.replaceChildren(...d.shelves.map((s) => {
        const bs = d.books.filter((b) => b.subject === s.id);
        return h("section", { class: `lib-shelf tone-${s.tone}` },
          h("header", null, h("span", { class: "lib-shelf-code" }, s.code), h("h3", null, s.title), h("span", { class: "lib-shelf-ar", dir: "rtl", lang: "ar" }, s.ar), h("small", null, plural(bs.length, "book"))),
          h("div", { class: "lib-row" }, bs.map(bookTile)));
      }));
    } else results.replaceChildren(h("p", { class: "small muted" }, `${plural(d.found, "book")} found`), h("div", { class: "lib-grid" }, d.books.map(bookTile)));
  };
  main.replaceChildren(
    h("header", { class: "lib-hero" },
      h("p", { class: "lib-hero-ar", dir: "rtl", lang: "ar" }, "المَكْتَبَة"), h("h2", { class: "page-title" }, "The Library"),
      h("p", { class: "lead" }, `Classic Islamic books, catalogued and shelved by subject. Read any of them with ${state.config.assistantName}, chapter by chapter beside the book's own words; the ones in Deen Academy count towards your diploma.`),
      statsEl),
    h("a", { class: "dn-library-card", href: "/deen/books", "data-link": "" }, h("span", { class: "dn-library-ico" }, icon("scroll")),
      h("div", { class: "grow" }, h("small", null, "Complete, Arabic and English"), h("b", null, "Hadith Collections"), h("span", null, "Bukhari, Muslim, the Sunan, the Muwatta, Riyad as-Salihin and more")), icon("next")),
    h("div", { class: "lib-tools" }, h("div", { class: "cat-search" }, icon("search"), search), lang, sort,
      state.user?.role === "admin" ? h("a", { class: "btn soft small", href: "/admin/library?tab=islamic", "data-link": "" }, icon("pencil"), "The register") : null),
    shelves, results);
  load();
}

export async function libraryBookPage({ main, setTitle, params }) {
  setTitle("The Library", "/islamic");
  main.className = "main";
  const r = await api.get(`/api/library/${encodeURIComponent(params.id)}`).catch((e) => ({ error: e }));
  if (r.error) return main.replaceChildren(h("div", { class: "empty" }, icon("library"), h("h3", null, "That book isn't in the Library"), h("p", { class: "muted" }, r.error.message), h("a", { class: "btn soft", href: "/islamic", "data-link": "" }, "The Library")));
  const b = r.book;
  setTitle(b.title, "/islamic");
  const add = h("button", { class: "btn", type: "button" }, icon("plus"), "Add to my books");
  add.addEventListener("click", () => addBook(b, add));
  const reflection = h("button", { class: "btn soft", type: "button", disabled: !b.contents.length, onclick: () => selectBookPassage(b) }, icon("image"), "Search & share a passage");
  const done = b.contents.filter((c) => c.done).length;
  const rec = [["Accession no.", b.accession], ["Call no.", b.callNo], ["Author", b.author], ["Subject", b.subjectTitle], ["Topic", b.topic], ["Language", b.language || "English"], ["Translator", b.translator],
    ["Edition", b.edition], ["Publisher", b.publisher], ["Year", b.year], ["Pages", b.pages], ["ISBN", b.isbn], ["Chapters", String(b.chapters)], ["Licence", b.licence]].filter(([, v]) => v);
  main.replaceChildren(
    h("section", { class: "lib-detail" },
      cover(b, "big"),
      h("div", { class: "lib-detail-text" },
        h("a", { class: `pill tone-${b.tone}`, href: `/islamic?subject=${b.subject}`, "data-link": "" }, icon(b.ic), b.subjectTitle),
        h("h2", null, b.title), b.author ? h("p", { class: "lib-author" }, b.author) : null,
        b.blurb ? h("p", null, b.blurb) : null,
        h("p", { class: "small muted" }, facts(b)),
        h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } },
          b.added ? h("a", { class: "btn", href: `/pack/${b.added}`, "data-link": "" }, icon("book"), "Read it") : add,
          reflection,
          b.inSchool ? h("a", { class: "btn soft", href: `/deen/school/subject/${b.subject}`, "data-link": "" }, icon("cap"), done ? `In Deen Academy · ${done} of ${b.chapters} passed` : "Study it in Deen Academy") : null,
          b.source ? h("a", { class: "btn ghost", href: b.source, target: "_blank", rel: "noopener" }, icon("share"), "The source") : null))),
    h("section", { class: "card lib-record" }, h("h3", null, icon("file"), " Library record"),
      h("dl", null, rec.map(([k, v]) => [h("dt", null, k), h("dd", null, v)]))),
    h("section", { class: "lib-contents" }, h("h3", { class: "section-title" }, "Contents", h("small", null, String(b.contents.length))),
      h("ol", { class: "dn-lessons" }, b.contents.map((c) => h("li", null, h(b.inSchool ? "a" : "div", { class: "dn-lesson-row" + (c.done ? " done" : ""), ...(b.inSchool ? { href: `/deen/school/book/${b.id}/${c.topic}`, "data-link": "" } : {}) },
        h("span", { class: "dn-lesson-n" }, c.done ? icon("check") : String(c.n)),
        h("div", { class: "grow" }, h("b", null, c.title), h("small", null, c.summary || `About ${c.mins} min`)), b.inSchool ? icon("next") : null))))),
    r.related.length ? [h("h3", { class: "section-title" }, "More on the same shelf"), h("div", { class: "lib-row" }, r.related.map(bookTile))] : null,
    h("p", { class: "tiny muted" }, icon("shield"), ` ${state.config.assistantName} explains only what the book says. If an explanation ever seems different from the book, the book is right, and you can tell us from Help and support.`));
}

async function selectBookPassage(book) {
  if (!online()) return toast("Connect to search inside this book.");
  return sheet("Search this book and select a passage", (close) => {
    const search = h("input", { class: "input", type: "search", placeholder: "Find a chapter or phrase in the book" });
    const results = h("div", { class: "reader-islamic-results" }, h("p", { class: "muted small" }, "Search chapter titles and the book's original text."));
    const selected = h("div", { class: "reader-selected-text" }, h("p", { class: "muted small" }, "Choose a section to see its source text."));
    let section = null, timer = 0;
    const load = async () => {
      const qs = new URLSearchParams({ q: search.value.trim() });
      const d = await api.get(`/api/library/${encodeURIComponent(book.id)}/sections?${qs}`, { noOffline: true }).catch((e) => ({ error: e }));
      if (d.error) return results.replaceChildren(h("p", { class: "muted" }, d.error.message));
      results.replaceChildren(...(d.sections.length ? d.sections.map((s) => h("button", { class: "reader-section", type: "button", onclick: () => {
        section = s;
        selected.replaceChildren(h("h4", null, s.title), h("div", { class: "reader-source-text", "data-reader-source": "" }, ...String(s.text).split(/\n\s*\n/).filter((x) => x.trim()).map((x) => h("p", null, x.trim()))));
      } }, h("span", { class: "reader-section-n" }, String(s.n)), h("span", { class: "grow" }, h("b", null, s.title)), icon("next"))) : [h("p", { class: "muted" }, "No sections match. Try a broader search.")]));
    };
    search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(load, 260); });
    const selectedText = (max) => {
      const sel = window.getSelection(), source = selected.querySelector("[data-reader-source]");
      if (!sel || !source || !sel.toString().trim() || !source.contains(sel.anchorNode?.parentElement) || !source.contains(sel.focusNode?.parentElement)) return "";
      return sel.toString().replace(/\s+/g, " ").trim().slice(0, max);
    };
    const image = h("button", { class: "btn", type: "button", onclick: async () => {
      const quote = selectedText(450);
      if (!quote || !section) return toast("Highlight up to 450 characters in the original book text.");
      try { await shareBookPassage(book, { quote, title: book.title, chapter: section.title, author: book.author }); close(true); }
      catch (e) { toast(e.message || "Couldn't make that image."); }
    } }, icon("image"), "Share selected text as image");
    const pdf = h("button", { class: "btn soft", type: "button", onclick: () => {
      const passage = selectedText(20000);
      if (!passage || !section) return toast("Highlight a passage in the original book text first.");
      openExport({ title: `${book.title} · ${section.title}`, kind: "Book passage", subtitle: [book.author, section.title].filter(Boolean).join(" · "),
        blocks: [{ t: "p", tone: "quote", runs: [{ text: `“${passage}”` }] }, { t: "p", runs: [{ text: [book.author, book.source || ""].filter(Boolean).join(" · ") }] }] }, { only: "pdf" });
      close(true);
    } }, icon("file"), "Save selected text as PDF");
    load();
    return h("div", { class: "reader-passage-picker" }, h("p", { class: "small muted" }, "Search a title or phrase. Open a section, then select the exact original passage you want to share."), search, results, selected,
      h("p", { class: "tiny muted" }, "Image cards accept up to 450 characters; the PDF can hold a longer passage. Attribution stays with the book."), h("div", { class: "row wrap" }, image, pdf));
  }, { cls: "reader-passage-sheet" });
}

/* ---------- Administration → The Library: the register ---------- */
const STATUS = { listed: ["On the shelves", "good"], withdrawn: ["Withdrawn", "bad"], unlisted: ["Not listed yet", ""], draft: ["Being prepared", ""], processing: ["Building", ""], failed: ["Build failed", "bad"], pending: ["Waiting", ""] };
const libraryAdminGroups = [
  { title: "Build and add", note: "Create or bring in learning content.", items: [
    ["/admin/library/islamic-books", "quran", "Islamic books", "Upload books, build chapters and prepare exams."],
    ["/admin/library/deen-subjects", "crescent", "Deen Academy subjects", "Create and organize the school’s subjects and lessons."],
    ["/admin/library/school-subjects", "school", "School subjects", "Build Nigerian curriculum, WAEC and JAMB courses."],
    ["/admin/library/university-courses", "school", "University courses", "Find courses by programme and level, then build them."],
    ["/admin/library/law", "scale", "Law library", "Add Nigerian laws for reading and Simrah Law answers."],
    ["/admin/library/build-ahead", "sparkle", "Build ahead", "Prepare lessons and learning material before learners ask."],
  ] },
  { title: "Organize and publish", note: "Review records, arrange shelves and manage approvals.", items: [
    ["/admin/library?tab=books", "book", "Simrah Reads", "Import general books, review rights and arrange categories."],
    ["/admin/library?tab=courses", "library", "Course register", "Organize courses, accessions, classifications and shelf status."],
    ["/admin/library?tab=islamic", "quran", "Islamic book register", "Catalog Deen books, subjects and shelf records."],
    ["/admin/library/shared-courses", "group", "Shared courses and approvals", "Review learner-submitted courses and manage the shared catalogue."],
  ] },
  { title: "Learning media", note: "Keep videos and playlists with the courses and subjects they support.", items: [
    ["/admin/library/videos?scope=school", "play", "Videos for courses and subjects", "Manage school, university and Deen video links, playlists and files."],
  ] },
];

function libraryAdminCard([href, ic, title, description]) {
  return h("a", { class: "lib-admin-card", href, "data-link": "" },
    h("span", { class: "tt-ico" }, icon(ic)),
    h("span", { class: "lib-admin-card-copy" }, h("b", null, title), h("small", null, description)),
    icon("next"));
}

function libraryAdminHome(main, setTitle) {
  setTitle("The Library", "/admin");
  main.className = "main wide";
  main.replaceChildren(
    h("h2", { class: "page-title" }, icon("library", "page-ico"), "The Library"),
    h("p", { class: "lead" }, "All book, course, subject and law-library administration is gathered here. Add or build material, organize it, then review what learners can access."),
    h("div", { class: "lib-admin-groups" }, libraryAdminGroups.map((group, i) => h("details", { class: "lib-admin-group", open: i === 0 },
      h("summary", { class: "lib-admin-summary" }, h("span", null, h("b", null, group.title), h("small", null, group.note)), h("span", { class: "lib-admin-count" }, `${group.items.length} ${group.items.length === 1 ? "tool" : "tools"}`)),
      h("div", { class: "lib-admin-grid" }, group.items.map(libraryAdminCard))))),
    h("a", { class: "btn ghost small", href: "/catalogue", "data-link": "" }, icon("library"), "Open the learner Library"),
  );
}

// v1.52 the register has two parts: every course of the Library (accession LB-…) and the Islamic books (IB-…).
export async function adminLibrary({ main, setTitle, onCleanup, query }) {
  let tab = ["courses", "islamic", "books"].includes(query?.get?.("tab")) ? query.get("tab") : "";
  if (!tab) return libraryAdminHome(main, setTitle);
  const fromDeen = query?.get?.("from") === "deen";
  setTitle("The Library", tab === "islamic" && fromDeen ? "/admin/deen" : "/admin/library");
  main.className = "main wide";
  const box = h("div");
  const tabs = h("div", { class: "lib-tabs", role: "tablist" });
  const show = () => {
    tabs.replaceChildren(...[["courses", "Courses", "library"], ["books", "Simrah Reads", "book"], ["islamic", "Islamic books", "quran"]].map(([id, label, ic]) =>
      h("button", { type: "button", role: "tab", class: tab === id ? "on" : "", "aria-selected": tab === id ? "true" : "false", onclick: () => { tab = id; history.replaceState(null, "", `/admin/library?tab=${id}${fromDeen && id === "islamic" ? "&from=deen" : ""}`); setTitle("The Library", tab === "islamic" && fromDeen ? "/admin/deen" : "/admin/library"); show(); } }, icon(ic), label)));
    box.replaceChildren(h("p", { class: "muted" }, "Loading…"));
    (tab === "islamic" ? islamicRegister : tab === "books" ? textBookRegister : courseRegister)(box, onCleanup).catch((e) => box.replaceChildren(h("p", { class: "muted" }, e.message)));
  };
  main.replaceChildren(h("h2", { class: "page-title" }, icon("library", "page-ico"), "The Library"), tabs, box);
  show();
}

async function islamicRegister(main, onCleanup) {
  let d = await api.get("/api/admin/library");
  let show = "all", q = "";
  let poll = 0;
  onCleanup(() => clearTimeout(poll));
  const list = h("div", { class: "lib-reg" });
  const counts = h("div", { class: "lib-stat-row" });
  const fillBox = h("div", { class: "card flat lib-fill" });
  const refresh = async () => { d = await api.get("/api/admin/library"); draw(); };
  const stat = (label, n, id) => h("button", { type: "button", class: "lib-stat" + (show === id && id !== "info" ? " on" : ""), onclick: () => { if (id !== "info") { show = id; draw(); } } }, h("b", null, String(n)), h("small", null, label));
  const search = h("input", { type: "search", class: "input", placeholder: "Find by title, author, accession or call number" });
  search.addEventListener("input", () => { q = search.value.trim().toLowerCase(); draw(); });
  const draw = () => {
    const c = d.counts;
    counts.replaceChildren(stat("All books", c.all, "all"), stat("On the shelves", c.listed, "listed"), stat("Withdrawn", c.withdrawn, "withdrawn"), stat("Not listed yet", c.waiting, "waiting"),
      stat("Records to complete", c.incomplete, "incomplete"), stat("Possible duplicates", c.duplicates, "duplicates"), stat("Chapters", c.chapters, "info"), stat("Readers", c.readers, "info"));
    const f = d.fill;
    clearTimeout(poll);
    if (f?.running) poll = setTimeout(refresh, 3000);
    fillBox.replaceChildren(
      h("p", { class: "small muted" }, f?.running ? `${state.config.assistantName} is reading the books: ${f.done} of ${f.total}…` : f?.at ? `Last filled in: ${f.filled} of ${f.total} records${f.error ? ` (${f.error})` : ""}.` : `${state.config.assistantName} can read each book and fill in a blank author, description, language, translator, edition or year. Nothing you typed is changed.`),
      h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } },
        h("button", { class: "btn small soft", type: "button", disabled: !d.ai || !!f?.running, onclick: async () => { try { await api.post("/api/admin/library/fill", {}); await refresh(); } catch (e) { toast(e.message); } } }, icon("sparkle"), `${state.config.assistantName}, fill in what's missing`),
        h("a", { class: "btn small ghost", href: "/api/admin/library/register.csv", download: "" }, icon("download"), "Download the register (CSV)")));
    const rows = d.books.filter((b) => (show === "all" || (show === "incomplete" ? b.missing.length : show === "duplicates" ? b.duplicateOf.length : show === "waiting" ? !["listed", "withdrawn"].includes(b.status) : b.status === show))
      && (!q || `${b.title} ${b.author} ${b.accession} ${b.callNo}`.toLowerCase().includes(q)));
    list.replaceChildren(...(rows.length ? rows.map(row) : [h("p", { class: "muted" }, d.books.length ? "No books here." : "No Islamic books yet. Add them in Administration → Islamic books.")]));
  };
  const row = (b) => {
    const el = h("article", { class: "card flat lib-reg-row" });
    const inp = (k, label, attrs = {}) => { const i = h("input", { class: "input", value: b[k] || "", ...attrs }); i.dataset.k = k; return h("label", { class: "field" }, h("span", null, label), i); };
    const langSel = h("select", { class: "input" }, h("option", { value: "" }, "Not recorded"), d.languages.map((l) => h("option", { value: l, selected: l === b.language }, l)));
    langSel.dataset.k = "language";
    const blurb = h("textarea", { class: "input", rows: 3 }, b.ownBlurb ? b.blurb : "");
    blurb.dataset.k = "blurb";
    const notes = h("textarea", { class: "input", rows: 2, placeholder: "Where the copy came from, permissions, anything to remember" }, b.notes || "");
    notes.dataset.k = "notes";
    const form = h("div", { class: "lib-reg-form" },
      inp("title", "Title"), inp("author", "Author"), h("label", { class: "field" }, h("span", null, "Language"), langSel), inp("translator", "Translator"),
      inp("edition", "Edition"), inp("publisher", "Publisher"), inp("year", "Year"), inp("pages", "Pages"), inp("isbn", "ISBN"),
      inp("callNo", "Call number", { value: b.callAuto ? "" : b.callNo, placeholder: b.callNo }), inp("licence", "Licence or permission"), inp("url", "Source link", { value: b.source || "", placeholder: "https://" }),
      h("label", { class: "field wide" }, h("span", null, "Description"), blurb), h("label", { class: "field wide" }, h("span", null, "Notes (only administrators see these)"), notes));
    const save = h("button", { class: "btn small", type: "button", onclick: async () => {
      const patch = {};
      for (const x of form.querySelectorAll("[data-k]")) patch[x.dataset.k] = x.value;
      save.disabled = true;
      try { await api.put(`/api/admin/library/${b.packId}`, patch); toast(`${b.accession} saved`); await refresh(); } catch (e) { toast(e.message); save.disabled = false; }
    } }, icon("check"), "Save the record");
    const st = STATUS[b.status] || [b.status, ""];
    const shelve = (on) => async () => { try { d = await api.post(`/api/admin/library/${b.packId}/shelve`, { on }); toast(on ? "Back on the shelves" : "Withdrawn. Learners who added it keep their copy."); draw(); } catch (e) { toast(e.message); } };
    el.append(
      h("div", { class: "lib-reg-top" },
        cover(b, "small"),
        h("div", { class: "grow" },
          h("small", { class: "lib-reg-nos" }, h("b", null, b.accession), " · ", b.callNo, b.callAuto ? " (auto)" : ""),
          h("b", null, b.title), h("small", null, [b.author || "Author not recorded", b.subjectTitle, plural(b.chapters, "chapter"), plural(b.readers, "reader"), `received ${String(b.addedAt || "").slice(0, 10)}`].join(" · ")),
          h("div", { class: "row", style: { gap: "6px", flexWrap: "wrap", marginTop: "6px" } },
            h("span", { class: `pill ${st[1]}` }, st[0]),
            b.missing.length ? h("span", { class: "pill warn" }, icon("flag"), `Missing: ${b.missing.join(", ")}`) : h("span", { class: "pill good" }, icon("check"), "Record complete"),
            b.duplicateOf.length ? h("span", { class: "pill bad" }, icon("copy"), `Same as ${b.duplicateOf.join(", ")}?`) : null,
            b.filledBy ? h("span", { class: "pill" }, icon("sparkle"), b.filledBy) : null))),
      h("details", null, h("summary", null, "Edit the record"), form,
        h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } }, save,
          b.status === "listed" ? h("button", { class: "btn small ghost", type: "button", onclick: shelve(false) }, icon("eyeoff"), "Withdraw from the shelves")
            : b.status === "withdrawn" ? h("button", { class: "btn small soft", type: "button", onclick: shelve(true) }, icon("eye"), "Return to the shelves") : null,
          b.id ? h("a", { class: "btn small ghost", href: `/islamic/${b.id}`, "data-link": "" }, icon("eye"), "See it in the Library") : null,
          h("a", { class: "btn small ghost", href: "/admin/library/islamic-books", "data-link": "" }, icon("book"), "Chapters and files"))));
    return el;
  };
  main.replaceChildren(
    h("p", { class: "lead" }, "Every Islamic book, from the day it came in. Each has an accession number, given in order and never reused, and a call number by subject and author for its place on the shelves (type your own to change it). Complete each record, check possible duplicates, and withdraw a book you no longer want on the shelves."),
    h("p", { class: "small muted" }, "Shelves: ", d.classes.map((c) => `${c.code} ${c.title.split(":")[0]}`).join(" · ")),
    counts, fillBox, h("div", { class: "lib-tools" }, h("div", { class: "cat-search" }, icon("search"), search)), list);
  draw();
}

/* ---------- v1.52 the register of every course in the Library ---------- */
const CSTATUS = { listed: ["On the shelves", "good"], withdrawn: ["Withdrawn", "bad"], pending: ["Waiting for approval", ""], declined: ["Declined", "bad"] };
async function courseRegister(main) {
  let d = await api.get("/api/admin/library/courses");
  let show = "all", q = "", section = "";
  const list = h("div", { class: "lib-reg" });
  const counts = h("div", { class: "lib-stat-row" });
  const secSel = h("select", { class: "input", "aria-label": "Section" });
  secSel.addEventListener("change", () => { section = secSel.value; draw(); });
  const search = h("input", { type: "search", class: "input", placeholder: "Find by title, institution, accession or call number" });
  search.addEventListener("input", () => { q = search.value.trim().toLowerCase(); draw(); });
  const stat = (label, n, id) => h("button", { type: "button", class: "lib-stat" + (show === id && id !== "info" ? " on" : ""), onclick: () => { if (id !== "info") { show = id; draw(); } } }, h("b", null, String(n)), h("small", null, label));
  const MAX = 120;
  const draw = () => {
    const c = d.counts;
    counts.replaceChildren(stat("All courses", c.all, "all"), stat("On the shelves", c.listed, "listed"), stat("Waiting", c.pending, "pending"), stat("Withdrawn", c.withdrawn, "withdrawn"),
      stat("Records to complete", c.incomplete, "incomplete"), stat("Possible duplicates", c.duplicates, "duplicates"), stat("Lessons", c.lessons, "info"), stat("Readers", c.readers, "info"));
    secSel.replaceChildren(h("option", { value: "" }, "Every section"), Object.entries(c.bySection || {}).filter(([, n]) => n).map(([id, n]) => h("option", { value: id, selected: id === section }, `${d.courses.find((x) => x.section === id)?.sectionName || id} (${n})`)));
    const rows = d.courses.filter((e) => (show === "all" || (show === "incomplete" ? e.missing.length : show === "duplicates" ? e.duplicateOf.length : e.status === show))
      && (!section || e.section === section)
      && (!q || `${e.title} ${e.institution} ${e.category} ${e.accession} ${e.callNo}`.toLowerCase().includes(q)));
    list.replaceChildren(...(rows.length ? rows.slice(0, MAX).map(row) : [h("p", { class: "muted" }, d.courses.length ? "No courses here." : "No courses in the Library yet.")]),
      rows.length > MAX ? h("p", { class: "small muted" }, `Showing the first ${MAX} of ${rows.length}. Search or pick a section to narrow the list, or download the register.`) : "");
  };
  const row = (e) => {
    const el = h("article", { class: "card flat lib-reg-row" });
    const call = h("input", { class: "input", value: e.callAuto ? "" : e.callNo, placeholder: e.callNo });
    const folder = h("input", { class: "input", value: e.folder || "", placeholder: e.suggestedFolder || "Professional" });
    const subfolder = h("input", { class: "input", value: e.subfolder || "", placeholder: e.suggestedSubfolder || "Exam body · Stage · Subject" });
    const notes = h("textarea", { class: "input", rows: 2, placeholder: "Where it came from, who checked it, anything to remember" }, e.notes || "");
    const save = h("button", { class: "btn small", type: "button", onclick: async () => {
      save.disabled = true;
      try { await api.put(`/api/admin/library/courses/${e.id}`, { callNo: call.value, folder: folder.value, subfolder: subfolder.value, notes: notes.value }); toast(`${e.accession} saved`); d = await api.get("/api/admin/library/courses"); draw(); } catch (x) { toast(x.message); save.disabled = false; }
    } }, icon("check"), "Save the record");
    const shelve = (on) => async () => { try { d = await api.post(`/api/admin/library/courses/${e.id}/shelve`, { on }); toast(on ? "Back on the shelves" : "Withdrawn. Learners who added it keep their copy."); draw(); } catch (x) { toast(x.message); } };
    const st = CSTATUS[e.status] || [e.status, ""];
    el.append(
      h("div", { class: "lib-reg-top" },
        cover({ title: e.title, author: e.institution || e.category, callNo: e.callNo, tone: e.tone }, "small course"),
        h("div", { class: "grow" },
          h("small", { class: "lib-reg-nos" }, h("b", null, e.accession), " · ", e.callNo, e.callAuto ? " (auto)" : ""),
          h("b", null, e.title),
          h("small", null, [e.sectionName, `${e.folder} › ${e.subfolder}`, e.category, e.institution, e.level, plural(e.lessons, "lesson"), e.questions ? plural(e.questions, "question") : null, plural(e.readers, "reader"), `received ${String(e.addedAt || "").slice(0, 10)}`].filter(Boolean).join(" · ")),
          h("div", { class: "row", style: { gap: "6px", flexWrap: "wrap", marginTop: "6px" } },
            h("span", { class: `pill ${st[1]}` }, st[0]),
            e.missing.length ? h("span", { class: "pill warn" }, icon("flag"), `Missing: ${e.missing.join(", ")}`) : h("span", { class: "pill good" }, icon("check"), "Record complete"),
            e.duplicateOf.length ? h("span", { class: "pill bad" }, icon("copy"), `Same as ${e.duplicateOf.join(", ")}?`) : null))),
      h("details", null, h("summary", null, "Edit the record"),
        h("div", { class: "lib-reg-form" },
          h("label", { class: "field" }, h("span", null, "Call number"), call),
          h("label", { class: "field" }, h("span", null, `Folder${e.folderAuto ? " · Simrah suggestion" : ""}`), folder),
          h("label", { class: "field" }, h("span", null, "Subfolder"), subfolder),
          e.folderAuto ? h("p", { class: "small muted wide" }, `Suggested from title, exam body, level and subject: ${e.suggestedFolder} › ${e.suggestedSubfolder}. Edit either field to place it manually.`) : null,
          h("label", { class: "field wide" }, h("span", null, "Notes (only administrators see these)"), notes)),
        h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } }, save,
          e.status === "listed" ? h("button", { class: "btn small ghost", type: "button", onclick: shelve(false) }, icon("eyeoff"), "Withdraw from the shelves")
            : e.status === "withdrawn" ? h("button", { class: "btn small soft", type: "button", onclick: shelve(true) }, icon("eye"), "Return to the shelves") : null,
          e.status === "listed" ? h("a", { class: "btn small ghost", href: `/catalogue/${e.id}`, "data-link": "" }, icon("eye"), "See it in the Library") : null,
          h("a", { class: "btn small ghost", href: "/admin/library/shared-courses", "data-link": "" }, icon("pencil"), "Shared courses and approvals"))));
    return el;
  };
  main.replaceChildren(
    h("p", { class: "lead" }, "Every course in the Library, from the day it came in. Each has an accession number (LB-year-number), given in order and never reused, and a call number for its place on the shelves: a subject class and code with the institution, or the school subject and class (type your own to change it). Check records that are missing details and possible duplicates, and withdraw a course you no longer want on the shelves; learners who added it keep their copy."),
    h("p", { class: "small muted" }, "Classes: ", d.classes.map((c) => `${c.code} ${c.name}`).join(" · ")),
    counts,
    h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap", margin: "8px 0" } }, h("a", { class: "btn small ghost", href: "/api/admin/library/courses.csv", download: "" }, icon("download"), "Download the register (CSV)")),
    h("div", { class: "lib-tools" }, h("div", { class: "cat-search" }, icon("search"), search), secSel), list);
  draw();
}

/* ---------- Importable books: administration, rights review, shelf placement ---------- */
async function textBookRegister(main) {
  let d = await api.get("/api/admin/library/books");
  let status = "all", q = "";
  const selected = new Set();
  const file = h("input", { type: "file", accept: ".json,.json.gz,application/json,application/gzip,application/x-gzip", class: "sr-only", "aria-label": "Choose Simrah book package" });
  const pdfFile = h("input", { type: "file", accept: ".pdf,application/pdf", class: "input", "aria-label": "Choose a PDF book" });
  const list = h("div", { class: "lib-reg" });
  const counts = h("div", { class: "lib-stat-row" });
  const bulkResult = h("div", { class: "card flat reader-bulk-result", hidden: true });
  const search = h("input", { type: "search", class: "input", placeholder: "Find a title, author, category or licence" });
  search.addEventListener("input", () => { q = search.value.trim().toLowerCase(); draw(); });
  const upload = h("label", { class: "btn", for: "reader-book-package" }, icon("upload"), "Upload a JSON package");
  file.id = "reader-book-package";
  file.addEventListener("change", async () => {
    const f = file.files?.[0]; if (!f) return;
    try {
      const compressed = f.name.toLowerCase().endsWith(".gz") || /gzip/.test(f.type);
      const r = compressed
        ? await api.post("/api/admin/library/books/import", f, { headers: { "content-type": "application/gzip" } })
        : await api.post("/api/admin/library/books/import", JSON.parse(await f.text()));
      toast(`${r.imported} book${r.imported === 1 ? "" : "s"} imported for review${r.duplicates ? ` · ${r.duplicates} duplicate${r.duplicates === 1 ? "" : "s"} skipped` : ""}`);
      d = await api.get("/api/admin/library/books"); status = "review"; draw();
    } catch (e) { toast(e instanceof SyntaxError ? "That file isn't valid JSON." : e.message); }
    finally { file.value = ""; }
  });
  const pdfTitle = h("input", { class: "input", maxlength: 220, placeholder: "Book title" });
  const pdfAuthor = h("input", { class: "input", maxlength: 180, placeholder: "Author, editor or translator" });
  const pdfCategory = h("select", { class: "input" }, d.categories.map((c) => h("option", { value: c.id, selected: c.id === "education" }, c.title)));
  const pdfShelf = h("input", { class: "input", maxlength: 100, placeholder: "Topic or shelf" });
  const pdfLanguage = h("input", { class: "input", maxlength: 80, value: "English", placeholder: "Language" });
  const pdfSource = h("input", { class: "input", type: "url", maxlength: 500, placeholder: "HTTPS source or rights page" });
  const pdfSourceName = h("input", { class: "input", maxlength: 120, placeholder: "Publisher or source name" });
  const pdfLicense = h("input", { class: "input", maxlength: 120, placeholder: "Exact licence or written permission" });
  const pdfAttribution = h("textarea", { class: "input", rows: 2, maxlength: 500, placeholder: "Attribution learners should see" });
  const pdfRights = h("textarea", { class: "input", rows: 2, maxlength: 1500, placeholder: "Why Simrah may host this exact PDF" });
  const pdfDescription = h("textarea", { class: "input", rows: 2, maxlength: 700, placeholder: "Short description (optional)" });
  const pdfProgress = h("div", { class: "dn-progress", hidden: true }, h("i", { style: { width: "0%" } }));
  const pdfUpload = h("button", { class: "btn", type: "button", onclick: async () => {
    const f = pdfFile.files?.[0];
    if (!f) return toast("Choose a PDF file first.");
    if (f.size > 30 * 1048576) return toast("PDF books must be 30 MB or smaller to keep hosting storage manageable.");
    const values = { title: pdfTitle.value, author: pdfAuthor.value, category: pdfCategory.value, subcategory: pdfShelf.value, language: pdfLanguage.value,
      sourceUrl: pdfSource.value, sourceName: pdfSourceName.value, license: pdfLicense.value, attribution: pdfAttribution.value, rightsNote: pdfRights.value, description: pdfDescription.value };
    const qs = new URLSearchParams(values);
    pdfUpload.disabled = true; pdfProgress.hidden = false;
    try {
      const out = await api.upload(`/api/admin/library/books/pdf?${qs}`, f, (p) => { pdfProgress.firstChild.style.width = `${Math.round(p * 100)}%`; });
      toast(`“${out.title}” uploaded for rights review. The PDF remains unpublished until approved.`);
      pdfFile.value = ""; pdfTitle.value = ""; pdfAuthor.value = ""; pdfSource.value = ""; pdfSourceName.value = ""; pdfLicense.value = ""; pdfAttribution.value = ""; pdfRights.value = ""; pdfDescription.value = "";
      d = await api.get("/api/admin/library/books"); status = "review"; draw();
    } catch (e) { toast(e.message); }
    finally { pdfUpload.disabled = false; pdfProgress.hidden = true; pdfProgress.firstChild.style.width = "0%"; }
  } }, icon("upload"), "Upload PDF for review");
  const pdfCard = h("details", { class: "card flat reader-pdf-upload" },
    h("summary", null, h("b", null, "Upload a PDF book"), h("small", { class: "muted" }, "One original file · review required")),
    h("p", { class: "small muted" }, "PDFs are stored once and read in Simrah’s branded reader. We do not create text copies, thumbnails or AI summaries. Learners load the PDF only when they tap Read; keep uploads under 30 MB."),
    h("div", { class: "lib-reg-form" },
      h("label", { class: "field" }, h("span", null, "Title"), pdfTitle),
      h("label", { class: "field" }, h("span", null, "Author / editor"), pdfAuthor),
      h("label", { class: "field" }, h("span", null, "Category"), pdfCategory),
      h("label", { class: "field" }, h("span", null, "Subcategory / shelf"), pdfShelf),
      h("label", { class: "field" }, h("span", null, "Language"), pdfLanguage),
      h("label", { class: "field" }, h("span", null, "Source name"), pdfSourceName),
      h("label", { class: "field wide" }, h("span", null, "Description"), pdfDescription),
      h("label", { class: "field wide" }, h("span", null, "HTTPS source or rights page"), pdfSource),
      h("label", { class: "field" }, h("span", null, "Licence / permission"), pdfLicense),
      h("label", { class: "field wide" }, h("span", null, "Attribution"), pdfAttribution),
      h("label", { class: "field wide" }, h("span", null, "Rights review note"), pdfRights),
      h("label", { class: "field wide" }, h("span", null, "PDF file · 30 MB maximum"), pdfFile)), pdfProgress, pdfUpload);
  const stat = (label, n, id) => h("button", { type: "button", class: `lib-stat${status === id ? " on" : ""}`, onclick: () => { status = id; draw(); } }, h("b", null, String(n)), h("small", null, label));
  let busy = false;
  const selectReview = h("button", { class: "btn small ghost", type: "button", onclick: () => { selected.clear(); d.books.filter((b) => b.status === "review").slice(0, 500).forEach((b) => selected.add(b.id)); if (d.books.filter((b) => b.status === "review").length > 500) toast("Selected 500. Use Approve all eligible for the full review queue."); draw(); } }, "Select all needing review");
  const selectVisible = h("button", { class: "btn small ghost", type: "button", onclick: () => { const available = Math.max(0, 500 - selected.size); const candidates = visibleBooks().filter((b) => !selected.has(b.id)); candidates.slice(0, available).forEach((b) => selected.add(b.id)); if (candidates.length > available) toast("Bulk actions support up to 500 selected books. Refine your search to select another group."); draw(); } }, "Select all in this view");
  const clearSelected = h("button", { class: "btn small ghost", type: "button", onclick: () => { selected.clear(); draw(); } }, "Clear selection");
  const selectedCount = h("small", { class: "reader-bulk-count" }, "0 selected");
  const attestRights = h("input", { type: "checkbox" });
  const attestLabel = h("label", { class: "check-row reader-bulk-attest" }, attestRights,
    h("span", null, "I have reviewed every book covered by this action and confirm its rights/licence, attribution and reader link. For complete records, record this confirmation and publish the book."));
  const bulkStatus = h("select", { class: "input reader-bulk-status", "aria-label": "Publication status to apply" },
    h("option", { value: "", selected: true }, "Set publication status"),
    h("option", { value: "review" }, "Needs review"), h("option", { value: "listed" }, "On the shelves"), h("option", { value: "hidden" }, "Hidden"));
  bulkStatus.addEventListener("change", updateBulkButtons);
  const applyStatus = h("button", { class: "btn small ghost", type: "button", onclick: () => runBulk("set-status", false, bulkStatus.value) }, "Apply status");
  const approveSelected = h("button", { class: "btn small", type: "button", onclick: () => runBulk("approve") }, icon("check"), "Approve selected eligible");
  const approveAll = h("button", { class: "btn small", type: "button", onclick: () => runBulk("approve", true) }, icon("check"), "Approve all eligible in review queue");
  const attestAndApproveAll = h("button", { class: "btn small", type: "button", onclick: () => runBulk("approve", true, "", true) }, icon("shield"), "Confirm rights & approve all in review queue");
  const actions = h("div", { class: "reader-bulk-actions" }, selectedCount, selectReview, selectVisible, clearSelected, bulkStatus, applyStatus, approveSelected, approveAll, attestAndApproveAll);
  function visibleBooks() {
    return d.books.filter((b) => (status === "all" || b.status === status) && (!q || `${b.title} ${b.author} ${b.categoryTitle} ${b.subcategory} ${b.license}`.toLowerCase().includes(q)));
  }
  async function runBulk(action, allReview = false, targetStatus = "", attestOverride = false) {
    const ids = [...selected];
    if (!allReview && !ids.length) { toast("Select books first."); return; }
    if (action === "set-status" && !targetStatus) { toast("Choose a publication status first."); return; }
    const unlisting = action === "mark-review" || (action === "set-status" && targetStatus !== "listed");
    if (unlisting && ids.some((id) => d.books.find((b) => b.id === id)?.status === "listed") && !window.confirm("This status change removes listed books from learners’ shelves. Continue?")) return;
    const attestReviewed = attestOverride || (attestRights.checked && (action === "approve" || (action === "set-status" && targetStatus === "listed")));
    if (attestReviewed) {
      const n = allReview ? d.books.filter((b) => b.status === "review").length : ids.length;
      if (!window.confirm(`You are confirming rights/licence, attribution and reader-link review for up to ${n} books. Simrah will record this only for records that pass the remaining checks, then publish them. Continue?`)) return;
    }
    busy = true; updateBulkButtons();
    try {
      const out = await api.post("/api/admin/library/books/bulk", { action, ...(allReview ? { allReview: true } : { ids }), ...(action === "set-status" ? { status: targetStatus } : {}), attestReviewed });
      selected.clear();
      bulkStatus.value = "";
      attestRights.checked = false;
      d = await api.get("/api/admin/library/books");
      const statusName = { review: "Needs review", listed: "On the shelves", hidden: "Hidden" }[out.status] || "updated";
      const verb = action === "approve" ? `${out.approved} book${out.approved === 1 ? "" : "s"} approved` : action === "set-status" ? `${out.updated} book${out.updated === 1 ? "" : "s"} set to ${statusName}` : `${out.updated} book${out.updated === 1 ? "" : "s"} marked for review`;
      bulkResult.hidden = false;
      bulkResult.replaceChildren(h("b", null, verb), out.attested ? h("p", { class: "small muted" }, `Admin confirmation recorded for ${out.attested} rights or reader-link checks.`) : null,
        out.approvedBooks?.length ? h("details", null,
          h("summary", null, "Reader links and attribution applied to the published books"),
          h("ul", null, out.approvedBooks.map((x) => h("li", null,
            h("a", { href: x.readerUrl, target: /^https:\/\//i.test(x.readerUrl) ? "_blank" : null, rel: /^https:\/\//i.test(x.readerUrl) ? "noopener noreferrer" : null }, `${x.title} · ${x.readerLabel}`),
            h("br"), h("small", null, `Attribution: ${x.attribution}`))))) : null,
        out.skipped?.length ? h("details", null,
          h("summary", null, `${out.skipped.length} skipped — see why`),
          h("ul", null, out.skipped.map((x) => h("li", null, h("strong", null, x.title), `: ${x.reason}`)))) : h("span", { class: "small muted" }, "No books were skipped."));
      toast(verb + (out.skipped?.length ? ` · ${out.skipped.length} skipped` : ""));
      draw();
    } catch (e) { toast(e.message); }
    finally { busy = false; updateBulkButtons(); }
  }
  function updateBulkButtons() {
    const hasSelection = selected.size > 0;
    const hasReviewQueue = d.books.some((b) => b.status === "review");
    selectedCount.textContent = `${selected.size} selected`;
    for (const b of [selectReview, selectVisible, clearSelected]) b.disabled = busy;
    bulkStatus.disabled = busy;
    applyStatus.disabled = busy || !hasSelection || !bulkStatus.value;
    approveSelected.disabled = busy || !hasSelection;
    approveAll.disabled = busy || !hasReviewQueue;
    attestAndApproveAll.disabled = busy || !hasReviewQueue;
  }
  const draw = () => {
    const rows = d.books;
    counts.replaceChildren(stat("All books", rows.length, "all"), stat("Rights / category review", rows.filter((b) => b.status === "review").length, "review"), stat("On the shelves", rows.filter((b) => b.status === "listed").length, "listed"), stat("Hidden", rows.filter((b) => b.status === "hidden").length, "hidden"));
    const filtered = visibleBooks();
    list.replaceChildren(...(filtered.length ? filtered.map(row) : [h("p", { class: "muted" }, rows.length ? "No books match this view." : "No general books yet. Upload a verified package to start filling the reading shelves.")]));
    updateBulkButtons();
  };
  const row = (b) => {
    const title = h("input", { class: "input", value: b.title, maxlength: 220 });
    const author = h("input", { class: "input", value: b.author, maxlength: 180 });
    const category = h("select", { class: "input" }, d.categories.map((c) => h("option", { value: c.id, selected: c.id === b.category }, c.title)));
    const subcategory = h("input", { class: "input", value: b.subcategory || "", maxlength: 100 });
    const language = h("input", { class: "input", value: b.language || "English", maxlength: 80 });
    const description = h("textarea", { class: "input", rows: 2, maxlength: 700 }, b.description || "");
    const sourceUrl = h("input", { class: "input", type: "url", value: b.sourceUrl, maxlength: 500 });
    const externalPdfUrl = b.externalOnly ? h("input", { class: "input", type: "url", value: b.externalPdfUrl || "", maxlength: 500, placeholder: "Optional official OpenStax PDF URL" }) : null;
    const sourceName = h("input", { class: "input", value: b.sourceName || "", maxlength: 120 });
    const license = h("input", { class: "input", value: b.license, maxlength: 120 });
    const attribution = h("textarea", { class: "input", rows: 2, maxlength: 500 }, b.attribution || "");
    const rightsNote = h("textarea", { class: "input", rows: 3, maxlength: 1500 }, b.rightsNote || "");
    const review = h("textarea", { class: "input", rows: 2, maxlength: 500, placeholder: "Rights check, reviewer note or correction" }, b.reviewNotes || "");
    const rightsConfirmed = b.externalOnly ? null : h("input", { type: "checkbox", checked: !!b.rightsConfirmed });
    const linkVerified = b.externalOnly ? h("input", { type: "checkbox", checked: !!b.linkVerified }) : null;
    const nextStatus = h("select", { class: "input" }, [["review", "Needs review"], ["listed", "Publish on shelves"], ["hidden", "Hide"]].map(([v, label]) => h("option", { value: v, selected: v === b.status }, label)));
    const save = h("button", { class: "btn small", type: "button", onclick: async () => {
      save.disabled = true;
      try { await api.patch(`/api/admin/library/books/${encodeURIComponent(b.id)}`, { title: title.value, author: author.value, category: category.value, subcategory: subcategory.value, language: language.value, description: description.value, sourceUrl: sourceUrl.value, externalPdfUrl: externalPdfUrl?.value || "", sourceName: sourceName.value, license: license.value, attribution: attribution.value, rightsNote: rightsNote.value, rightsConfirmed: rightsConfirmed?.checked || false, linkVerified: linkVerified?.checked || false, reviewNotes: review.value, status: nextStatus.value }); toast("Book record saved"); d = await api.get("/api/admin/library/books"); draw(); }
      catch (e) { toast(e.message); save.disabled = false; }
    } }, icon("check"), "Save review");
    const badge = b.status === "listed" ? ["On the shelves", "good"] : b.status === "hidden" ? ["Hidden", "bad"] : ["Review required", "warn"];
    const pick = h("input", { type: "checkbox", checked: selected.has(b.id), "aria-label": `Select ${b.title}` });
    pick.addEventListener("change", () => {
      if (pick.checked && !selected.has(b.id) && selected.size >= 500) { pick.checked = false; toast("Select up to 500 books for one bulk action."); return; }
      pick.checked ? selected.add(b.id) : selected.delete(b.id); updateBulkButtons();
    });
    return h("article", { class: "card flat lib-reg-row reader-admin-row" },
      h("div", { class: "lib-reg-top" }, h("label", { class: "reader-bulk-check" }, pick, h("span", { class: "sr-only" }, `Select ${b.title}`)), h("span", { class: `reader-book-cover small cover-${b.category}` }, icon("book"), h("small", null, b.categoryTitle)),
        h("div", { class: "grow" }, h("div", { class: "row wrap" }, h("b", null, b.title), h("span", { class: `pill ${badge[1]}` }, badge[0])),
          h("small", null, [b.author, b.subcategory, b.externalOnly ? "official external reader" : b.hasPdf ? "PDF edition" : `${b.sectionCount} sections`, b.language].filter(Boolean).join(" · ")),
          h("small", null, `Licence: ${b.license} · Attribution: ${b.attribution}`),
          h("a", { class: "tiny", href: b.sourceUrl, target: "_blank", rel: "noopener noreferrer" }, b.externalOnly ? `Open reader: ${b.sourceName || b.sourceUrl}` : `Check source: ${b.sourceName || b.sourceUrl}`),
          b.hasPdf ? h("a", { class: "tiny", href: `/api/admin/library/books/${encodeURIComponent(b.id)}/pdf`, target: "_blank", rel: "noopener noreferrer" }, "Preview uploaded PDF") : null,
          b.externalOnly && b.externalPdfUrl ? h("a", { class: "tiny", href: b.externalPdfUrl, target: "_blank", rel: "noopener noreferrer" }, "Open official PDF reader") : null)),
      h("details", null, h("summary", null, "Review rights and choose a shelf"),
        h("p", { class: "small muted" }, b.rightsNote || "Check the exact edition, author and redistribution terms before publishing. “Free to read online” by itself is not permission to copy or distribute."),
        h("div", { class: "lib-reg-form" },
          h("label", { class: "field" }, h("span", null, "Title"), title),
          h("label", { class: "field" }, h("span", null, "Author / editor / translator"), author),
          h("label", { class: "field" }, h("span", null, "Category"), category),
          h("label", { class: "field" }, h("span", null, "Subcategory / shelf"), subcategory),
          h("label", { class: "field" }, h("span", null, "Language"), language),
          h("label", { class: "field" }, h("span", null, "Source name"), sourceName),
          h("label", { class: "field wide" }, h("span", null, "Description"), description),
          h("label", { class: "field wide" }, h("span", null, b.externalOnly ? "Official OpenStax reader page / rights source" : "HTTPS source / rights page"), sourceUrl),
          b.externalOnly ? h("label", { class: "field wide" }, h("span", null, "Optional official OpenStax PDF reader link"), externalPdfUrl) : null,
          h("label", { class: "field" }, h("span", null, "Licence / permission"), license),
          h("label", { class: "field wide" }, h("span", null, "Attribution to display to learners"), attribution),
          h("label", { class: "field wide" }, h("span", null, "Rights review and territory note"), rightsNote),
          h("label", { class: "field wide check-row" }, b.externalOnly ? linkVerified : rightsConfirmed, h("span", null, b.externalOnly ? "I verified this official OpenStax reader link and its attribution. Simrah hosts no OpenStax textbook text in this record." : "I verified that this exact edition may be copied and redistributed in Nigeria and the learner regions where Simrah is available.")),
          h("label", { class: "field" }, h("span", null, "Publication status"), nextStatus),
          h("label", { class: "field wide" }, h("span", null, "Admin review note"), review)),
        h("div", { class: "row wrap" }, save, b.status === "listed" ? h("a", { class: "btn small ghost", href: `/library/books/${encodeURIComponent(b.id)}`, "data-link": "" }, icon("eye"), "Preview as learner") : null)));
  };
  main.replaceChildren(
    h("p", { class: "lead" }, "Manage Simrah Reads: searchable text collections and original PDFs. Every book stays in review until an administrator checks its source, exact licence, attribution and shelf placement."),
    h("div", { class: "card flat reader-package-rules" }, h("h3", null, icon("shield"), "Upload criteria"),
      h("ul", null,
        h("li", null, "Use the Simrah Library package format (version 1), with each book’s title, author, category, source URL, licence and attribution."),
        h("li", null, "The starter package leaves rights unconfirmed. Check the exact edition and learner regions, then tick the rights confirmation before publishing."),
        h("li", null, "Free-to-read does not automatically mean free to republish. A modern commercial series must not be included without the rights holder’s permission."),
        h("li", null, "Text packages support search, offline reading, passage selection and image/PDF sharing. A PDF upload stores one original file; PDF reading needs a connection unless the learner downloads the source."),
        h("li", null, "External-only records can point learners to a publisher's official online book or PDF without importing its text. Verify the source link before listing.")),
        h("p", { class: "tiny muted" }, "Upload .json or gzip-compressed .json.gz. To keep mobile data and storage manageable, keep packages below 32 MB of book text and split larger collections; compressed uploads are limited to 16 MB.")),
    h("div", { class: "row wrap", style: { gap: "8px", margin: "10px 0" } }, upload, file), pdfCard,
    counts,
    h("div", { class: "card flat reader-bulk-tools" }, h("b", null, "Bulk review"), h("p", { class: "small muted" }, "Select books to move them back into review. Leave the confirmation unchecked to publish only books already confirmed. Check it only after reviewing every book in this action; complete records will have the admin’s rights or reader-link confirmation recorded and then be published. Each book’s own reader link and attribution are retained, and incomplete records stay in review."), attestLabel, actions),
    bulkResult,
    h("div", { class: "lib-tools" }, h("div", { class: "cat-search" }, icon("search"), search)), list);
  draw();
}
