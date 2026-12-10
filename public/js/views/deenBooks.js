import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { shareHadithPicture } from "../deen/shareCard.js";
import { openExport } from "../export.js";
import { hadithStoryButton } from "../deen/storyVideo.js";
import { deenHead } from "./deen.js";

/*
 * v1.46 The hadith library: Sahih al-Bukhari and Sahih Muslim, complete, in Arabic and English (src/hadithBooks.js).
 *   /deen/books                 both collections, search, and the learner's reading
 *   /deen/books/:col            a collection's books (chapters), each ticked when read
 *   /deen/books/:col/:n         one book, 20 hadith a page
 *   /deen/books/:col/h/:ref     one hadith (the daily hadith and Simrah's checked citations open here)
 * Nothing here uses the AI.
 */

const notLoaded = () => h("div", { class: "card stack" }, h("b", null, "The hadith books are on their way"),
  h("p", { class: "muted small", style: { margin: 0 } }, state.user?.role === "admin"
    ? "Load them once in Administration → My Deen → Hadith books. It takes a minute and uses no AI."
    : "Sahih al-Bukhari, Sahih Muslim, the Sunan, the Muwatta and Riyad as-Salihin will be here soon, in Arabic and English."),
  state.user?.role === "admin" ? h("a", { class: "btn small", href: "/admin/deen", "data-link": "" }, "Open My Deen settings") : null);

/** One hadith: its number, the English, the Arabic (folded: it carries the full chain), copy and share. */
export function hadithItem(x, { open = false } = {}) {
  const copy = h("button", { class: "chip", type: "button" }, icon("copy"), "Copy");
  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(`${x.en}\n\n${x.cite}`); toast("Copied."); } catch { toast("Couldn't copy on this phone."); }
  });
  // v2.21 one Share button: a picture for hadith that fit on one, otherwise the text and a link, in the share hub.
  const share = h("button", { class: "chip dn-share-chip", type: "button", onclick: async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try {
      if (x.en.length <= 900) await shareHadithPicture({ id: x.id.replace(":", "-"), en: x.en, ref: x.cite, theme: x.chapterTitle, link: x.link });
      else { const { openShare, deenText } = await import("../shareHub.js"); await openShare({ title: "Share the hadith", text: deenText({ translation: x.en, reference: x.cite }), url: x.link }); }
    } catch { toast("Couldn't open sharing. Try again."); }
    finally { b.disabled = false; }
  } }, icon("share"), "Share");
  const pdf = h("button", { class: "chip", type: "button", onclick: () => openExport({ title: x.book || x.chapterTitle || "Hadith passage", kind: "Selected hadith", subtitle: x.cite,
    blocks: [...(x.ar ? [{ t: "p", runs: [{ text: x.ar }] }] : []), { t: "p", tone: "quote", runs: [{ text: `“${x.en}”` }] }, { t: "p", runs: [{ text: x.cite }] }] }, { only: "pdf" }) }, icon("file"), "Save as PDF");
  const story = state.config?.features?.deenStories !== false ? hadithStoryButton({
    title: x.book || x.chapterTitle || "Sahih hadith", reference: x.cite, arabic: "",
    text: x.en.slice(0, 2800),
  }) : null;
  // v2.22 bookmarks, kept on this device (Hadith library → Bookmarks).
  const marked = () => bookmarks().some((b) => b.id === x.id);
  const mark = h("button", { class: "chip hb-mark" + (marked() ? " on" : ""), type: "button", "aria-pressed": String(marked()) }, icon("bookmark"), marked() ? "Saved" : "Bookmark");
  mark.addEventListener("click", () => {
    const list = bookmarks(), on = list.some((b) => b.id === x.id);
    saveBookmarks(on ? list.filter((b) => b.id !== x.id) : [{ id: x.id, cite: x.cite, en: x.en.slice(0, 220), link: x.link, at: Date.now() }, ...list].slice(0, 300));
    mark.classList.toggle("on", !on); mark.setAttribute("aria-pressed", String(!on)); mark.replaceChildren(icon("bookmark"), !on ? "Saved" : "Bookmark");
    toast(on ? "Bookmark removed." : "Bookmarked. Find it under Hadith Collections → Bookmarks.");
  });
  const actions = h("div", { class: "dn-share-row" }, share, mark,
    h("details", { class: "dn-action-menu" },
      h("summary", { class: "btn ghost small" }, icon("more"), "More"),
      h("div", { class: "row wrap dn-action-menu-items" }, copy, pdf, story)));
  // v2.25 when the source left the hadith (or its grading and sources) untranslated, the whole Arabic in English:
  // made once by Simrah, then kept for every reader.
  const fullBox = h("div", { class: "hb-full" });
  const showFull = (text, fresh) => fullBox.replaceChildren(h("details", { class: "hb-full-tr", open: true },
    h("summary", null, icon("sparkle"), x.en ? "The full Arabic in English" : "English translation"),
    ...String(text).split(/\n{2,}/).map((p) => h("p", { class: "dn-en" }, p.trim())),
    h("small", { class: "muted" }, "Translated from the Arabic by Simrah", fresh ? "" : " and kept for every reader", ". The source's own English is above.")));
  if (x.full) showFull(x.full, false);
  else if (x.untranslated) {
    const b = h("button", { class: "chip hb-tr-btn", type: "button" }, icon("sparkle"), x.en ? "Translate the rest of the Arabic" : "Translate into English");
    b.addEventListener("click", async () => {
      b.disabled = true; b.replaceChildren(icon("sparkle"), "Translating…");
      try { const r = await api.post(`/api/deen/books/${x.col}/h/${encodeURIComponent(x.ref)}/translate`, {}); showFull(r.text, !r.saved); }
      catch (e) { toast(e.message); b.disabled = false; b.replaceChildren(icon("sparkle"), "Try the translation again"); }
    });
    fullBox.append(h("p", { class: "muted small hb-tr-note" }, x.en ? "The Arabic below also carries the compiler's grading and sources, which the source's English leaves out." : "The source has no English for this hadith."), b);
  }
  return h("article", { class: "card flat hb-item", id: `h-${x.ref.replace(/\W+/g, "-")}` },
    h("div", { class: "hb-item-top" }, h("a", { class: "hb-ref", href: x.link, "data-link": "" }, x.cite), x.chapterTitle ? h("small", { class: "muted" }, x.chapterTitle) : null),
    x.en ? h("p", { class: "dn-en hb-en" }, x.en) : null,
    fullBox,
    x.ar ? h("details", { class: "hb-ar", open }, h("summary", null, "Arabic"), h("p", { class: "dn-ar", dir: "rtl", lang: "ar" }, x.ar)) : null,
    actions);
}

function searchBox(col = "") {
  const input = h("input", { class: "input", type: "search", maxlength: 80, placeholder: "Search a word, or a number: 1903, 8a", "aria-label": "Search the hadith" });
  const out = h("div", { class: "stack" });
  let t;
  const run = async () => {
    const q = input.value.trim();
    if (q.length < 2) return out.replaceChildren();
    out.replaceChildren(h("p", { class: "muted small" }, "Searching…"));
    try {
      const r = await api.get(`/api/deen/books/search?q=${encodeURIComponent(q)}${col ? `&col=${col}` : ""}`);
      out.replaceChildren(r.results.length ? h("p", { class: "small muted", style: { margin: 0 } }, `${r.total}${r.total >= 30 ? "+" : ""} found`) : h("p", { class: "muted small" }, "Nothing found. Try another word (the English uses spellings like Suhur, Wudu, Zakat)."), ...r.results.map((x) => hadithItem(x)));
    } catch (e) { out.replaceChildren(h("p", { class: "muted small" }, e.message)); }
  };
  input.addEventListener("input", () => { clearTimeout(t); t = setTimeout(run, 450); });
  return h("div", { class: "stack" }, input, out);
}

const bar = (done, total) => h("i", { class: "dn-track-bar", style: { "--p": `${total ? (done / total) * 100 : 0}%` } });

const BM_KEY = "hb-bookmarks";
function bookmarks() { try { return JSON.parse(localStorage.getItem(BM_KEY) || "[]"); } catch { return []; } }
function saveBookmarks(list) { try { localStorage.setItem(BM_KEY, JSON.stringify(list)); } catch { toast("Couldn't save the bookmark on this device."); } }

// v2.22 the library: the two Sahihs, the Sunan and the Muwatta, and the selected collections (Riyad as-Salihin, the
// Forty, Bulugh al-Maram, al-Adab al-Mufrad, Shama'il), each in the same reader. Only the list of books loads here.
export async function deenBooks({ main, setTitle, query }) {
  setTitle("Hadith Collections", "/deen/library");
  main.className = "main deen-main narrow hb-main";
  const d = await api.get("/api/deen/books");
  const by = Object.fromEntries((d.reading?.books || []).map((b) => [b.id, b]));
  const groups = d.groups || [["sahih", "The two Sahihs"], ["all", "More collections"]];
  const card = (b) => b.hadith ? h("a", { class: "dn-library-card hb-book", href: `/deen/books/${b.id}`, "data-link": "" },
    h("span", { class: "dn-library-ico" }, icon("book")),
    h("div", { class: "grow" }, h("small", { dir: "rtl", lang: "ar" }, b.ar), h("b", null, b.name),
      h("span", null, `${b.hadith.toLocaleString()} hadith in ${b.chapters} book${b.chapters === 1 ? "" : "s"} · ${by[b.id]?.done || 0} read`), bar(by[b.id]?.done || 0, by[b.id]?.total || b.chapters)),
    icon("next"))
    : h("div", { class: "dn-library-card hb-book soon", "aria-disabled": "true" }, h("span", { class: "dn-library-ico" }, icon("clock")), h("div", { class: "grow" }, h("small", { dir: "rtl", lang: "ar" }, b.ar), h("b", null, b.name), h("span", null, state.user?.role === "admin" ? "Not loaded yet: Administration → My Deen → Hadith books" : "Coming to the library soon")));
  const tabs = h("div", { class: "seg hb-tabs", role: "tablist" });
  const body = h("div", { class: "stack" });
  let view = query?.get("view") === "bookmarks" ? "bookmarks" : "books";
  const draw = () => {
    tabs.replaceChildren(...[["books", "Books"], ["bookmarks", `Bookmarks · ${bookmarks().length}`]].map(([id, l]) => h("button", { type: "button", role: "tab", class: view === id ? "on" : "", "aria-selected": String(view === id), onclick: () => { view = id; draw(); } }, l)));
    if (view === "bookmarks") {
      const list = bookmarks();
      return body.replaceChildren(...(list.length ? list.map((b) => h("a", { class: "card flat hb-bm", href: b.link, "data-link": "" }, h("b", null, b.cite), h("p", { class: "small" }, b.en + (b.en.length >= 220 ? "…" : "")), h("small", { class: "muted" }, new Date(b.at).toLocaleDateString()))) : [h("p", { class: "muted small" }, "Tap Bookmark under any hadith to keep it here.")]));
    }
    body.replaceChildren(
      ...groups.map(([gid, label]) => { const list = d.books.filter((b) => (b.group || "sahih") === gid || gid === "all"); return list.length ? h("section", { class: "stack hb-group" }, h("h3", { class: "section-title" }, label), ...list.map(card)) : null; }),
      h("h3", { class: "section-title" }, "Search every book"), searchBox(),
      h("p", { class: "tiny muted" }, "Numbered as on sunnah.com: al-Bukhari by the Fath al-Bari number, Muslim by 'Abd al-Baqi's number (8a, 8b are narrations of the same hadith). Text from the public-domain hadith collection by Fawaz Ahmed and the sunnah.com text compiled by Ahmed Baset."));
  };
  draw();
  main.replaceChildren(
    deenHead("Hadith Collections", "Sahih al-Bukhari, Sahih Muslim, the four Sunan, the Muwatta, Riyad as-Salihin and the Forty, in Arabic and English. Part of the Islamic Library.", "scroll"),
    d.loaded ? h("div", { class: "stack" }, tabs, body) : notLoaded());
}

export async function deenCollection({ main, setTitle, params }) {
  main.className = "main deen-main narrow";
  const d = await api.get(`/api/deen/books/${params.col}`).catch((e) => ({ error: e }));
  if (d.error) { setTitle("Hadith Collections", "/deen/books"); return main.replaceChildren(d.error.status === 404 ? notLoaded() : h("p", { class: "muted" }, d.error.message)); }
  setTitle(d.name, "/deen/books");
  const read = d.reading?.read || {};
  const done = d.chapters.filter((c) => read[`${d.id}:${c.n}`]).length;
  main.replaceChildren(
    deenHead(d.name, `${d.author}. ${d.chapters.length} books · ${done} read.`, "book"),
    bar(done, d.chapters.length),
    searchBox(d.id),
    h("h3", { class: "section-title" }, "The books"),
    h("div", { class: "hb-chapters" }, d.chapters.map((c) => h("a", { class: "hb-chapter" + (read[`${d.id}:${c.n}`] ? " read" : ""), href: `/deen/books/${d.id}/${c.n}`, "data-link": "" },
      h("span", { class: "hb-n" }, read[`${d.id}:${c.n}`] ? icon("check") : String(c.n)),
      h("span", { class: "grow" }, h("b", null, c.title), h("small", null, `${c.count} hadith · ${c.firstRef} to ${c.lastRef}`)), icon("next")))));
}

export async function deenBookChapter({ main, setTitle, params, query }) {
  main.className = "main deen-main narrow";
  const page = Math.max(1, +(query.get("page") || 1));
  const d = await api.get(`/api/deen/books/${params.col}/${params.n}?page=${page}`).catch((e) => ({ error: e }));
  if (d.error) { setTitle("Hadith Collections", "/deen/books"); return main.replaceChildren(d.error.status === 404 ? notLoaded() : h("p", { class: "muted" }, d.error.message)); }
  const c = d.collection;
  setTitle(c.name, `/deen/books/${c.id}`);
  const pageLink = (p, label) => h("a", { class: "btn ghost small", href: `/deen/books/${c.id}/${d.chapter.n}?page=${p}`, "data-link": "" }, label);
  const mark = h("button", { class: "btn" + (d.read ? " ghost" : ""), type: "button" }, icon("check"), d.read ? "Read ✓ (tap to undo)" : "I've read this book");
  mark.addEventListener("click", async () => {
    mark.disabled = true;
    try { await api.post(`/api/deen/books/${c.id}/${d.chapter.n}/read`, { read: !d.read }); d.read = !d.read; mark.className = "btn" + (d.read ? " ghost" : ""); mark.replaceChildren(icon("check"), d.read ? "Read ✓ (tap to undo)" : "I've read this book"); if (d.read) toast("MashaAllah. Marked as read."); } catch (e) { toast(e.message); }
    mark.disabled = false;
  });
  main.replaceChildren(
    deenHead(d.chapter.title, `${c.name} · book ${d.chapter.n} · ${d.chapter.count} hadith`, "scroll"),
    h("div", { class: "stack" }, d.hadith.map((x) => hadithItem(x))),
    d.pages > 1 ? h("div", { class: "row wrap hb-pager" }, page > 1 ? pageLink(page - 1, "← Earlier") : null, h("small", { class: "muted" }, `Page ${page} of ${d.pages}`), page < d.pages ? pageLink(page + 1, "More →") : null) : null,
    page >= d.pages ? mark : null,
    h("div", { class: "row wrap hb-pager" },
      d.prev ? h("a", { class: "chip", href: `/deen/books/${c.id}/${d.prev.n}`, "data-link": "" }, `← ${d.prev.title}`) : null,
      d.next ? h("a", { class: "chip", href: `/deen/books/${c.id}/${d.next.n}`, "data-link": "" }, `${d.next.title} →`) : null));
}

export async function deenBookHadith({ main, setTitle, params }) {
  main.className = "main deen-main narrow";
  const d = await api.get(`/api/deen/books/${params.col}/h/${encodeURIComponent(params.ref)}`).catch((e) => ({ error: e }));
  if (d.error) { setTitle("Hadith Collections", "/deen/books"); return main.replaceChildren(/aren't loaded/.test(d.error.message) ? notLoaded() : h("p", { class: "muted" }, d.error.message)); }
  const x = d.hadith;
  setTitle(x.book, `/deen/books/${x.col}`);
  main.replaceChildren(hadithItem(x, { open: true }),
    h("a", { class: "btn ghost small", href: `/deen/books/${x.col}/${x.chapter}`, "data-link": "" }, icon("book"), `Read the whole book: ${x.chapterTitle}`));
}
