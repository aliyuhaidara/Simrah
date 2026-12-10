import { api } from "../api.js";
import { online, saveReaderBook, savedReaderBookText, savedReaderBooks } from "../offline.js";
import { go, state } from "../main.js";
import { openExport } from "../export.js";
import { h, icon, toast } from "../ui.js";
import { shareBookPassage } from "../deen/readingCard.js";

const textCategoryName = (id, fallback = "Books") => ({ fiction: "Fiction & novels", islamic: "Islamic learning", education: "Learning & education", "career-skills": "Career & practical skills", entrepreneurship: "Business & entrepreneurship", "personal-development": "Personal development", "history-biography": "History & biography", "science-technology": "Science & technology", philosophy: "Ideas & philosophy", language: "Language & communication" }[id] || fallback);
const saveShelfState = (q, category, subcategory) => {
  const p = new URLSearchParams(Object.entries({ q, category, subcategory }).filter(([, v]) => v));
  history.replaceState(history.state, "", `/library/books${p.size ? `?${p}` : ""}`);
};

export async function libraryBooksPage({ main, setTitle, query }) {
  setTitle("Simrah Reads", "/library");
  main.className = "main wide reader-library";
  let q = query.get("q") || "", category = query.get("category") || "", subcategory = query.get("subcategory") || "";
  let saved = await savedReaderBooks();
  const search = h("input", { class: "input", type: "search", value: q, placeholder: "Search books, authors, chapters and passages", "aria-label": "Search books" });
  const cat = h("select", { class: "input", "aria-label": "Book category" }, h("option", { value: "" }, "All categories"));
  const sub = h("select", { class: "input", "aria-label": "Book subcategory" }, h("option", { value: "" }, "All topics"));
  const shelf = h("div", { class: "reader-category-chips" });
  const results = h("div", { class: "reader-book-results" });
  const summary = h("p", { class: "small muted" });
  const gutenbergSearch = h("input", { class: "input", type: "search", maxlength: 120, placeholder: "Search the Gutenberg catalog", "aria-label": "Search Project Gutenberg" });
  const gutenbergSearchLink = h("a", { class: "btn soft", href: "https://www.gutenberg.org/ebooks", target: "_blank", rel: "noopener noreferrer" }, icon("search"), "Search Project Gutenberg");
  gutenbergSearch.addEventListener("input", () => {
    const term = gutenbergSearch.value.trim();
    gutenbergSearchLink.href = term
      ? `https://www.gutenberg.org/ebooks/search/?query=${encodeURIComponent(term)}`
      : "https://www.gutenberg.org/ebooks";
  });
  let timer = 0, initial = true;
  const load = async () => {
    const qs = new URLSearchParams(Object.entries({ q, category, subcategory }).filter(([, v]) => v));
    const d = await api.get(`/api/library/books${qs.size ? `?${qs}` : ""}`).catch((e) => ({ error: e }));
    if (d.error) {
      const offlineBooks = [...saved.values()].filter((b) => (!category || b.category === category) && (!q || `${b.title} ${b.author} ${b.description}`.toLowerCase().includes(q.toLowerCase())));
      results.replaceChildren(h("div", { class: "card empty" }, icon("wifioff"), h("h3", null, offlineBooks.length ? "Your saved books" : "Bookshelf needs a connection"), h("p", { class: "muted" }, offlineBooks.length ? "These books were saved on this phone. Open a title to read its downloaded sections." : d.error.message), ...offlineBooks.map(tile)));
      return;
    }
    if (initial) {
      cat.append(...d.categoryOptions.map((c) => h("option", { value: c.id }, c.title)));
      cat.value = category;
      initial = false;
    }
    const chosen = d.categories.find((c) => c.id === category);
    sub.replaceChildren(h("option", { value: "" }, "All topics"), ...(chosen?.subcategories || []).map((x) => h("option", { value: x, selected: x === subcategory }, x)));
    shelf.replaceChildren(h("button", { class: `chip${!category ? " on" : ""}`, type: "button", onclick: () => { category = subcategory = ""; cat.value = sub.value = ""; load(); } }, "All shelves"),
      ...d.categories.map((c) => h("button", { class: `chip${category === c.id ? " on" : ""}`, type: "button", onclick: () => { category = category === c.id ? "" : c.id; subcategory = ""; cat.value = category; load(); } }, c.title, h("small", null, String(c.count)))));
    summary.textContent = q ? `${d.found} match${d.found === 1 ? "" : "es"} in titles and available text · ${d.total} books on the shelves` : `${d.total} books · searchable, section by section`;
    results.replaceChildren(...(d.books.length ? d.books.map(tile) : [h("div", { class: "card empty" }, icon("search"), h("h3", null, "No matching books"), h("p", { class: "muted" }, "Try a different word or choose another shelf."))]));
    saveShelfState(q, category, subcategory);
  };
  function tile(b) {
    const hasCopy = saved.has(b.id);
    return h("a", { class: "reader-book-tile", href: `/library/books/${encodeURIComponent(b.id)}`, "data-link": "" },
      h("span", { class: `reader-book-cover cover-${b.category || "education"}` }, icon("book"), h("small", null, textCategoryName(b.category, b.subcategory))),
      h("span", { class: "reader-book-info" }, h("b", null, b.title), h("small", null, b.author || "Author not listed"), h("span", null,
        b.externalOnly ? `${b.subcategory || "External textbook"} · Open online` : b.hasPdf ? `${b.subcategory || textCategoryName(b.category)} · PDF edition` : `${b.subcategory || textCategoryName(b.category)} · ${b.sectionCount || b.sections?.length || 0} sections`),
        hasCopy && !b.externalOnly && !b.hasPdf ? h("em", null, icon("check"), " Saved offline") : null));
  }
  search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { q = search.value.trim(); load(); }, 260); });
  cat.addEventListener("change", () => { category = cat.value; subcategory = ""; load(); });
  sub.addEventListener("change", () => { subcategory = sub.value; load(); });
  main.replaceChildren(
    h("header", { class: "reader-library-hero" }, h("span", { class: "reader-library-mark" }, icon("book")), h("div", null,
      h("p", { class: "eyebrow" }, "SIMRAH READS"), h("h2", { class: "page-title" }, "A little more world in every chapter"),
      h("p", { class: "lead" }, "Explore novels, faith, ideas, study and practical skills. Search and save text editions offline, or open a publisher PDF in Simrah when you're ready."),
      h("a", { class: "btn soft", href: "/library/encyclopedia", "data-link": "" }, icon("search"), "Explore Simrah Encyclopedia"))),
    h("section", { class: "gutenberg-catalog card flat" }, h("div", null,
      h("p", { class: "eyebrow" }, "PROJECT GUTENBERG"), h("h3", null, "Browse the Gutenberg ebook catalog"),
      h("p", { class: "small muted" }, "Search titles and authors, then read on Project Gutenberg's official book page. Book availability and copyright can vary by country.")),
      h("div", { class: "row wrap gutenberg-catalog-actions" }, gutenbergSearch, gutenbergSearchLink,
        h("a", { class: "btn ghost", href: "https://www.gutenberg.org/ebooks", target: "_blank", rel: "noopener noreferrer" }, "Browse all ebooks"))),
    h("div", { class: "row wrap reader-library-controls" }, h("label", { class: "reader-search" }, icon("search"), search), cat, sub),
    shelf, summary, results,
    h("a", { class: "foot-link", href: "/islamic", "data-link": "" }, icon("crescent"), h("span", null, h("b", null, "Deen Academy library"), " Browse the Islamic course books and Hadith collection."), icon("next")));
  load();
}

export async function libraryTextBookPage({ main, setTitle, params }) {
  const id = decodeURIComponent(params.id);
  setTitle("Simrah Reads", "/library/books");
  main.className = "main wide reader-library reader-book-page";
  const content = h("section", { class: "reader-book-body" }, h("p", { class: "muted" }, "Opening the book…"));
  const response = await api.get(`/api/library/books/${encodeURIComponent(id)}`).catch((e) => ({ error: e }));
  if (response.error) return main.replaceChildren(h("div", { class: "card empty" }, icon("book"), h("h3", null, "That book didn't load"), h("p", { class: "muted" }, response.error.message), h("button", { class: "btn soft", type: "button", onclick: () => go("/library/books") }, "Back to Books")));
  const book = response.book;
  setTitle(book.title, "/library/books");
  if (book.externalOnly || book.hasPdf) return pdfBookReader(main, book);
  let selected = null, savedOffline = false, currentIndex = -1, searchTimer = 0;
  const shareImage = h("button", { class: "btn", type: "button", onclick: async () => {
    const passage = selectedText(450);
    if (!passage) return toast("Highlight up to 450 characters from the book first.");
    try { await shareBookPassage(book, { quote: passage, title: book.title, chapter: selected?.title || "Selected passage", author: book.author }); } catch (e) { toast(e.message || "Couldn't create that image."); }
  } }, icon("image"), "Share as image");
  const sharePdf = h("button", { class: "btn soft", type: "button", onclick: async () => {
    const passage = selectedText(20000);
    if (passage) {
      openExport({ title: `${book.title} · ${selected?.title || "Selected passage"}`, kind: "Book passage", subtitle: `${book.author || ""} · ${selected?.title || ""}`,
        blocks: [{ t: "p", tone: "quote", runs: [{ text: `“${passage}”` }] }, { t: "p", runs: [{ text: [book.author, book.sourceName, book.attribution, book.license].filter(Boolean).join(" · ") }] }] });
      return;
    }
    sharePdf.disabled = true;
    sharePdf.replaceChildren(icon("book"), "Preparing the full book…");
    try {
      let full = !online() ? await savedReaderBookText(id) : null;
      if (!full) {
        try { full = await api.get(`/api/library/books/${encodeURIComponent(id)}/export`, { noOffline: true }); }
        catch (error) { full = await savedReaderBookText(id); if (!full) throw error; }
      }
      const source = full.book || book;
      const blocks = [{ t: "p", runs: [{ text: [source.author, source.sourceName, source.attribution, source.license].filter(Boolean).join(" · ") }] }];
      for (const section of full.sections || []) {
        blocks.push({ t: "h", level: 2, runs: [{ text: section.title || "Section" }] });
        const paragraphs = String(section.text || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
        for (const p of paragraphs) blocks.push({ t: "p", runs: [{ text: p }] });
      }
      if (blocks.length <= 1) throw new Error("This book has no extractable text to place in a PDF or Word file.");
      openExport({ title: book.title, kind: "Complete book", subtitle: `${source.author || book.author} · ${source.sourceName || book.sourceName}`, blocks });
    } catch (error) { toast(error.message || "Couldn't prepare the full book file."); }
    finally { sharePdf.disabled = false; sharePdf.replaceChildren(icon("file"), "Save PDF or Word"); }
  } }, icon("file"), "Save PDF or Word");
  const selectionActions = h("div", { class: "reader-selection-actions" },
    h("p", { class: "small muted" }, "Select a passage to save just that excerpt, or save the complete text book as PDF or Word. Share a passage as an image. These files are prepared on your device with no AI request."),
    h("div", { class: "row wrap" }, shareImage, sharePdf));
  const saveOffline = h("button", { class: "btn ghost", type: "button", onclick: async () => {
    if (!online()) return toast("Connect once to save this book offline.");
    saveOffline.disabled = true;
    try { await saveReaderBook(id); savedOffline = true; saveOffline.replaceChildren(icon("check"), "Saved for offline reading"); toast("Book saved on this phone"); }
    catch (e) { toast(e.message); saveOffline.disabled = false; }
  } }, icon("download"), "Save this book offline");
  let fontSize = 1.12;
  try { fontSize = Number(localStorage.getItem(`bookverse-font-${id}`)) || 1.12; } catch { /* private browsing may block storage */ }
  fontSize = Math.max(0.92, Math.min(1.5, fontSize));
  let readingTheme = "paper";
  try { if (["paper", "warm", "night", "sage"].includes(localStorage.getItem(`bookverse-theme-${id}`))) readingTheme = localStorage.getItem(`bookverse-theme-${id}`); } catch { /* private browsing may block storage */ }
  let readerTypeface = "serif", lineSpacing = 1.9;
  try {
    if (["serif", "sans"].includes(localStorage.getItem(`simrah-reader-typeface-${id}`))) readerTypeface = localStorage.getItem(`simrah-reader-typeface-${id}`);
    const savedSpacing = Number(localStorage.getItem(`simrah-reader-spacing-${id}`));
    if ([1.9, 2.1].includes(savedSpacing)) lineSpacing = savedSpacing;
  } catch { /* private browsing may block storage */ }
  let savedMarks = [];
  try { savedMarks = JSON.parse(localStorage.getItem(`bookverse-marks-${id}`) || "[]"); if (!Array.isArray(savedMarks)) savedMarks = []; } catch { savedMarks = []; }
  const marked = new Set(savedMarks);
  const progress = h("span", { class: "small muted" });
  const progressMeter = h("progress", { class: "reader-progress-meter", max: Math.max(1, book.sections.length), value: book.sections.filter((s) => s.done).length, "aria-label": "Sections read" });
  let progressVisible = true;
  try { progressVisible = localStorage.getItem(`simrah-reader-progress-${id}`) !== "0"; } catch { /* private browsing may block storage */ }
  const progressLine = h("div", { class: "reader-progress-line" }, h("b", null, "Reading progress"), progressMeter, progress);
  const progressToggle = h("button", { class: "btn ghost small", type: "button", "aria-pressed": String(progressVisible), onclick: () => setProgressVisible(!progressVisible) });
  function setProgressVisible(visible) {
    progressVisible = visible;
    progressLine.hidden = !visible;
    progressToggle.replaceChildren(icon(visible ? "eyeoff" : "eye"), visible ? "Hide progress" : "Show progress");
    progressToggle.setAttribute("aria-pressed", String(visible));
    try { localStorage.setItem(`simrah-reader-progress-${id}`, visible ? "1" : "0"); } catch { /* private browsing may block storage */ }
  }
  setProgressVisible(progressVisible);
  const progressControls = h("div", { class: "reader-progress-controls" }, progressLine, progressToggle);
  const sectionList = h("ol", { class: "reader-sections" });
  const selectArea = h("article", { class: "reader-page", "data-reading-theme": readingTheme }, h("p", { class: "small muted" }, "Choose a section to begin reading."));
  const typeface = h("button", { class: "btn ghost small", type: "button", "aria-label": "Change reading font", onclick: () => setTypeface(readerTypeface === "serif" ? "sans" : "serif") });
  const spacing = h("button", { class: "btn ghost small", type: "button", "aria-label": "Change line spacing", onclick: () => setLineSpacing(lineSpacing === 1.9 ? 2.1 : 1.9) });
  const focusMode = h("button", { class: "btn ghost small", type: "button", "aria-pressed": "false", onclick: () => setFocusMode(!main.classList.contains("reader-focus-mode")) });
  function setTypeface(value) {
    readerTypeface = value;
    selectArea.style.setProperty("--book-font-family", value === "serif" ? "ui-serif, Georgia, 'Times New Roman', serif" : "system-ui, -apple-system, sans-serif");
    typeface.replaceChildren(value === "serif" ? "Serif" : "Sans");
    typeface.setAttribute("aria-pressed", String(value === "sans"));
    try { localStorage.setItem(`simrah-reader-typeface-${id}`, value); } catch { /* private browsing may block storage */ }
  }
  function setLineSpacing(value) {
    lineSpacing = value;
    selectArea.style.setProperty("--book-line-height", String(value));
    spacing.replaceChildren(value > 2 ? "Relaxed spacing" : "Line spacing");
    spacing.setAttribute("aria-pressed", String(value > 2));
    try { localStorage.setItem(`simrah-reader-spacing-${id}`, String(value)); } catch { /* private browsing may block storage */ }
  }
  function setFocusMode(enabled) {
    main.classList.toggle("reader-focus-mode", enabled);
    focusMode.replaceChildren(icon(enabled ? "eye" : "book"), enabled ? "Exit focus" : "Focus mode");
    focusMode.setAttribute("aria-pressed", String(enabled));
  }
  setTypeface(readerTypeface); setLineSpacing(lineSpacing); setFocusMode(false);
  const prevSection = h("button", { class: "btn ghost small", type: "button", disabled: true, onclick: () => currentIndex > 0 && openSection(book.sections[currentIndex - 1]) }, icon("back"), "Previous");
  const nextSection = h("button", { class: "btn small", type: "button", disabled: true, onclick: () => currentIndex < book.sections.length - 1 && openSection(book.sections[currentIndex + 1]) }, "Next", icon("next"));
  const bookmark = h("button", { class: "btn ghost small", type: "button", disabled: true, onclick: () => {
    if (!selected) return;
    marked.has(selected.id) ? marked.delete(selected.id) : marked.add(selected.id);
    try { localStorage.setItem(`bookverse-marks-${id}`, JSON.stringify([...marked])); } catch { /* the current session still keeps this mark */ }
    syncBookmark(); drawContents();
    toast(marked.has(selected.id) ? "Passage bookmarked on this device." : "Bookmark removed.");
  } }, icon("bookmark"), "Bookmark passage");
  const syncBookmark = () => bookmark.replaceChildren(icon(marked.has(selected?.id) ? "check" : "bookmark"), marked.has(selected?.id) ? "Bookmarked" : "Bookmark passage");
  const themes = h("div", { class: "bookverse-themes", role: "group", "aria-label": "Text appearance" });
  const setTheme = (theme) => {
    readingTheme = theme;
    selectArea.dataset.readingTheme = theme;
    try { localStorage.setItem(`bookverse-theme-${id}`, theme); } catch { /* private browsing may block storage */ }
    themes.querySelectorAll("button").forEach((b) => { b.classList.toggle("on", b.dataset.theme === theme); b.setAttribute("aria-pressed", b.dataset.theme === theme ? "true" : "false"); });
  };
  themes.replaceChildren(...[["paper", "Paper"], ["warm", "Warm"], ["sage", "Sage"], ["night", "Night"]].map(([theme, label]) => h("button", { class: `chip${theme === readingTheme ? " on" : ""}`, type: "button", "data-theme": theme, "aria-pressed": theme === readingTheme ? "true" : "false", onclick: () => setTheme(theme) }, label)));
  const fontLabel = h("span", { class: "reader-font-label", "aria-live": "polite" }, `${Math.round(fontSize * 100)}%`);
  const fontDown = h("button", { class: "btn ghost small", type: "button", "aria-label": "Make text smaller", onclick: () => resizeText(-0.08) }, "A−");
  const fontUp = h("button", { class: "btn ghost small", type: "button", "aria-label": "Make text larger", onclick: () => resizeText(0.08) }, "A+");
  function resizeText(delta) {
    fontSize = Math.max(0.92, Math.min(1.5, Math.round((fontSize + delta) * 100) / 100));
    selectArea.style.setProperty("--book-font-size", `${fontSize}rem`);
    fontLabel.textContent = `${Math.round(fontSize * 100)}%`;
    try { localStorage.setItem(`bookverse-font-${id}`, String(fontSize)); } catch { /* private browsing may block storage */ }
  }
  const searchInput = h("input", { class: "input", type: "search", placeholder: "Find a word or passage in this book", "aria-label": "Search inside this book" });
  const searchResults = h("div", { class: "reader-book-search-results", hidden: true });
  const searchBox = h("div", { class: "reader-book-search" }, icon("search"), searchInput, searchResults);
  const renderProgress = () => {
    const done = book.sections.filter((s) => s.done).length;
    progress.textContent = `${done} of ${book.sections.length} · ${book.sections.length ? Math.round(done * 100 / book.sections.length) : 0}%`;
    progressMeter.value = done;
  };
  function drawContents() {
    sectionList.replaceChildren(...book.sections.map((s, i) => h("li", null, h("button", { class: `reader-section${s.done ? " done" : ""}${selected?.id === s.id ? " current" : ""}${marked.has(s.id) ? " marked" : ""}`, type: "button", onclick: () => openSection(s) },
      h("span", { class: "reader-section-n" }, s.done ? icon("check") : marked.has(s.id) ? icon("bookmark") : String(i + 1)), h("span", { class: "grow" }, h("b", null, s.title)), icon("next")))));
  }
  const openSection = async (section, { scroll = true } = {}) => {
    const index = book.sections.findIndex((s) => s.id === section.id);
    selected = section;
    if (index >= 0) currentIndex = index;
    try { localStorage.setItem(`simrah-reader-position-${id}`, section.id); } catch { /* private browsing may block storage */ }
    const r = await api.get(`/api/library/books/${encodeURIComponent(id)}/sections/${encodeURIComponent(section.id)}`).catch((e) => ({ error: e }));
    if (r.error) return toast(r.error.message);
    selectArea.dataset.readingTheme = readingTheme;
    selectArea.style.setProperty("--book-font-size", `${fontSize}rem`);
    setTypeface(readerTypeface); setLineSpacing(lineSpacing);
    selectArea.replaceChildren(h("p", { class: "reader-page-kicker" }, `${book.categoryTitle} · ${section.ord + 1} of ${book.sections.length}`), h("h2", null, r.section.title), h("div", { class: "reader-source-text", "data-reader-source": "" },
      ...String(r.section.text).split(/\n\s*\n/).filter((p) => p.trim()).map((p) => h("p", null, p.trim()))));
    bookmark.disabled = false; prevSection.disabled = currentIndex <= 0; nextSection.disabled = currentIndex >= book.sections.length - 1;
    syncBookmark(); drawContents();
    api.post(`/api/library/books/${encodeURIComponent(id)}/sections/${encodeURIComponent(section.id)}/read`, {}).then(() => {
      section.done = true; renderProgress(); drawContents();
    }).catch(() => {});
    if (scroll) content.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };
  function selectedText(max) {
    const sel = window.getSelection();
    const box = selectArea.querySelector("[data-reader-source]");
    if (!sel || !box || !sel.toString().trim() || !box.contains(sel.anchorNode?.parentElement) || !box.contains(sel.focusNode?.parentElement)) return "";
    return sel.toString().replace(/\s+/g, " ").trim().slice(0, max);
  }
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    const query = searchInput.value.trim();
    if (query.length < 2) { searchResults.hidden = true; searchResults.replaceChildren(); return; }
    searchTimer = setTimeout(async () => {
      searchResults.hidden = false; searchResults.replaceChildren(h("p", { class: "tiny muted" }, "Searching this book…"));
      const qs = new URLSearchParams({ q: query });
      const result = await api.get(`/api/library/books/${encodeURIComponent(id)}/search?${qs}`).catch((e) => ({ error: e }));
      if (result.error) return searchResults.replaceChildren(h("p", { class: "tiny muted" }, "Search needs a connection. Your saved text is still available offline."));
      searchResults.replaceChildren(...(result.sections.length ? result.sections.map((s) => h("button", { class: "reader-search-hit", type: "button", onclick: () => { searchResults.hidden = true; openSection(s); } }, h("b", null, s.title), h("small", null, s.excerpt))) : [h("p", { class: "tiny muted" }, "No passage found. Try a shorter word.")]));
    }, 350);
  });
  const saved = (await savedReaderBooks()).has(id);
  if (saved) { savedOffline = true; saveOffline.replaceChildren(icon("check"), "Saved for offline reading"); }
  renderProgress(); drawContents();
  const moreTools = h("details", { class: "reader-more-tools", open: innerWidth > 700 },
    h("summary", null, icon("sliders"), "Reading settings"),
    h("div", { class: "reader-more-controls" }, typeface, spacing, bookmark, focusMode, themes, progressControls));
  content.replaceChildren(
    h("div", { class: "reader-sticky-tools" },
      h("div", { class: "reader-tool-row reader-primary-row" }, prevSection, fontDown, fontLabel, fontUp, nextSection),
      moreTools),
    searchBox,
    selectionActions,
    h("div", { class: "reader-book-layout" }, h("details", { class: "reader-contents", open: innerWidth > 760 }, h("summary", null, h("b", null, "Contents"), h("small", null, `${book.sections.length} sections`)), sectionList), selectArea),
  );
  main.replaceChildren(
    h("a", { class: "back-link", href: "/library/books", "data-link": "" }, icon("back"), " Simrah Reads"),
    h("header", { class: "reader-book-detail-head" }, h("span", { class: `reader-book-cover cover-${book.category}` }, icon("book"), h("small", null, book.categoryTitle)),
      h("div", { class: "grow" }, h("p", { class: "eyebrow" }, `${book.categoryTitle} · ${book.subcategory}`), h("h1", null, book.title), h("p", { class: "reader-book-author" }, book.author), h("p", { class: "muted" }, book.description)),
      h("div", { class: "row wrap" }, saveOffline, book.sourceUrl ? h("a", { class: "btn ghost", href: book.sourceUrl, target: "_blank", rel: "noopener" }, icon("share"), "Source & licence") : null)),
    h("p", { class: "tiny muted" }, `Source: ${book.sourceName || "original publisher"} · ${book.license}. ${book.attribution || ""}`), content,
    h("p", { class: "tiny muted" }, `${state.config?.assistantName || "Simrah"} does not rewrite the book. Search, bookmarks and reading preferences stay on this device; AI is not used.`));
  let savedPosition = "";
  try { savedPosition = localStorage.getItem(`simrah-reader-position-${id}`) || ""; } catch { /* private browsing may block storage */ }
  const resumeSection = book.sections.find((s) => s.id === savedPosition);
  const firstUnread = book.sections.find((s) => !s.done) || book.sections[0];
  if (resumeSection || firstUnread) openSection(resumeSection || firstUnread, { scroll: false });
}

function pdfBookReader(main, book) {
  const externalPdf = book.externalOnly ? book.externalPdfUrl : "";
  const pdfUrl = book.externalOnly && externalPdf
    ? `/api/library/books/${encodeURIComponent(book.id)}/openstax-pdf`
    : book.pdfUrl || "";
  const shell = h("section", { class: "bookverse-pdf theme-pearl" });
  const canvas = h("div", { class: "bookverse-pdf-canvas" });
  const read = h("button", { class: "btn bookverse-read", type: "button", disabled: !pdfUrl, onclick: () => {
    if (!pdfUrl) return;
    canvas.replaceChildren(h("iframe", { class: "bookverse-pdf-frame", src: pdfUrl, title: `${book.title} PDF reader`, loading: "eager", referrerpolicy: "strict-origin-when-cross-origin" }));
    read.disabled = true;
    read.replaceChildren(icon("check"), "PDF loaded in Simrah");
  } }, icon("book"), pdfUrl ? "Read in Simrah" : "PDF not available");
  const themes = h("div", { class: "bookverse-themes", role: "group", "aria-label": "Reader background" });
  const setTheme = (theme) => {
    shell.classList.remove("theme-pearl", "theme-warm", "theme-night");
    shell.classList.add(`theme-${theme}`);
    try { localStorage.setItem("bookverse-pdf-theme", theme); } catch { /* private browsing may block storage */ }
    themes.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.theme === theme));
  };
  let savedTheme = "pearl";
  try { if (["pearl", "warm", "night"].includes(localStorage.getItem("bookverse-pdf-theme"))) savedTheme = localStorage.getItem("bookverse-pdf-theme"); } catch { /* private browsing may block storage */ }
  themes.replaceChildren(...[["pearl", "Pearl"], ["warm", "Warm"], ["night", "Night"]].map(([id, label]) => h("button", {
    class: `chip${id === savedTheme ? " on" : ""}`, type: "button", "data-theme": id, onclick: () => setTheme(id), "aria-pressed": id === savedTheme ? "true" : "false",
  }, label)));
  setTheme(savedTheme);

  const actions = h("div", { class: "row wrap bookverse-pdf-actions" },
    read,
    pdfUrl ? h("a", { class: "btn soft", href: pdfUrl, target: "_blank", rel: "noopener noreferrer" }, icon("share"), "Open in browser") : null,
    pdfUrl ? h("a", { class: "btn ghost", href: pdfUrl, download: `${book.title.replace(/[^\p{L}\p{N}-]+/gu, "-").slice(0, 72) || "book"}.pdf` }, icon("download"), "Download for offline reading") : null,
    book.sourceUrl ? h("a", { class: "btn ghost", href: book.sourceUrl, target: "_blank", rel: "noopener noreferrer" }, icon("share"), book.externalOnly ? "Open official book page" : "Source & licence") : null);

  canvas.replaceChildren(h("div", { class: "bookverse-pdf-prompt" }, icon("book"), h("b", null, pdfUrl ? "Your reading space is ready" : "Read this book on its official site"),
    h("p", { class: "muted" }, pdfUrl ? "Tap Read in Simrah when you're ready. The official or uploaded PDF stays dormant until then, so opening the book never starts an unexpected download." : "The publisher hasn't supplied a direct PDF link for this entry. Use the official reader page below.")));

  main.replaceChildren(
    h("a", { class: "back-link", href: "/library/books", "data-link": "" }, icon("back"), " Back to Simrah Reads"),
    h("header", { class: "bookverse-pdf-heading" },
      h("span", { class: `reader-book-cover cover-${book.category}` }, icon("book"), h("small", null, book.categoryTitle)),
      h("div", { class: "grow" }, h("p", { class: "eyebrow" }, book.externalOnly ? "SIMRAH · OPENSTAX READER" : "SIMRAH READS · PDF READER"), h("h1", null, book.title),
        h("p", { class: "reader-book-author" }, book.author), h("p", { class: "muted" }, book.description || `${book.subcategory} · ${book.language}`))),
    h("div", { class: "bookverse-reader-toolbar" }, h("div", { class: "bookverse-reader-tools" }, h("b", null, icon("book"), " Reading space"),
      h("span", { class: "small muted" }, "Native PDF controls · search · zoom · page navigation"), themes)),
  );
  // Build the decorated surface after the main heading so the PDF can load only on an explicit tap.
  shell.append(actions, canvas,
    h("div", { class: "bookverse-data-note" }, icon("wifioff"), h("p", null,
      pdfUrl ? "Low data mode: the PDF stays unloaded until you tap Read. OpenStax PDFs stream through Simrah's reader as requested; Simrah stores no duplicate OpenStax PDF and makes no AI requests." : "Simrah keeps no copy of OpenStax course text. Continue on the publisher's official reader.")),
    h("p", { class: "tiny muted bookverse-attribution" }, `Source: ${book.sourceName || (book.externalOnly ? "OpenStax" : "original publisher")} · ${book.license}. ${book.attribution || ""}`));
  main.append(shell);
}
