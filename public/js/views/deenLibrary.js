// v2.24 The Islamic Library (src/deenLibrary.js). Its own place in My Deen, not inside the Academy:
//   /deen/library                    shelves by subject: books, tafsir, hadith collections, topic books and videos
//   /deen/library/:shelf             one subject: every book and every video
//   /deen/library/topic/:id          a topic book: its chapters from every hadith collection
//   /deen/library/tafsir/:book       a tafsir's surahs        /deen/library/tafsir/:book/:n   one surah's commentary
// libraryForLesson() adds "From the Library" under Deen Academy lessons. Reading uses no AI.
import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, toast } from "../ui.js";

const css = () => { if (!document.getElementById("v224-style")) document.head.append(h("link", { id: "v224-style", rel: "stylesheet", href: "/css/v224.css?v=2.24.0" })); };
const KIND = { collection: "Hadith collection", tafsir: "Tafsir", topic: "Topic book", book: "Book · Deen Academy" };
const TONE = { emerald: ["#0b6b4f", "#123b2f"], gold: ["#9a7417", "#3d2c06"], teal: ["#0e6f74", "#0b3236"], blue: ["#1f4f8f", "#0d2340"], rose: ["#9b3157", "#3b1121"], violet: ["#5b3c9c", "#24163f"] };
const unitLabel = (b) => b.kind === "tafsir" ? "114 surahs" : b.kind === "collection" ? `${(b.count || 0).toLocaleString()} hadith · ${b.units} books` : b.kind === "topic" ? `${b.units} chapters from the collections` : `${b.lessons || 0} lessons`;

/** A book as a cover: coloured by its subject, Arabic title large, kind and size below. */
export function bookCover(b, tone = "emerald") {
  const [c1, c2] = TONE[tone] || TONE.emerald;
  return h("a", { class: `lb-book kind-${b.kind}`, href: b.href, "data-link": "", style: { "--c1": c1, "--c2": c2 } },
    h("span", { class: "lb-spine", "aria-hidden": "true" }),
    h("span", { class: "lb-cover" },
      h("span", { class: "lb-orn", "aria-hidden": "true" }),
      b.ar ? h("span", { class: "lb-ar", dir: "rtl", lang: "ar" }, b.ar) : h("span", { class: "lb-ar" }, icon("book")),
      h("b", { class: "lb-title" }, b.title)),
    h("span", { class: "lb-meta" }, h("small", { class: "lb-kind" }, KIND[b.kind] || "Book"), h("small", null, b.author || unitLabel(b)), b.author ? h("small", { class: "muted" }, unitLabel(b)) : null));
}
function videoCard(v) {
  return h("a", { class: "lb-video", href: v.href, "data-link": "" },
    h("span", { class: "lb-thumb" }, v.thumb ? h("img", { src: v.thumb, alt: "", loading: "lazy", decoding: "async" }) : icon("play"), h("i", { class: "lb-play", "aria-hidden": "true" }, icon("play"))),
    h("b", null, v.title), h("small", null, [v.speaker, v.topic].filter(Boolean).join(" · ") || v.channel || ""));
}
const shelfHead = (s, more = true) => h("div", { class: "lb-shelf-h" },
  h("span", { class: `lb-shelf-ic tone-${s.tone}` }, icon(s.ic || "book")),
  h("div", { class: "grow" }, h("h2", null, s.title), h("small", { dir: "rtl", lang: "ar", class: "lb-shelf-ar" }, s.ar || "")),
  more ? h("a", { class: "lb-more", href: `/deen/library/${s.id}`, "data-link": "" }, "Open shelf", icon("next")) : null);

function notReady() {
  return h("div", { class: "card stack" }, h("b", null, "The books are on their way"), h("p", { class: "muted small" }, state.user?.role === "admin"
    ? "Load the hadith collections once in Administration → My Deen → Hadith books. The tafsir books and topic books follow by themselves."
    : "The library's books will be here soon."));
}

export async function deenLibrary({ main, setTitle }) {
  css();
  setTitle("Islamic Library", "/deen");
  main.className = "main deen-main lb-main";
  main.replaceChildren(h("div", { class: "skeleton", style: { height: "260px", borderRadius: "26px" } }));
  // v2.65 the Encyclopedia of Islam lives on the phone: shown first, and still there when the shelves can't be fetched.
  const { encyclopediaBlock } = await import("./islamicEncyclopedia.js");
  let d;
  try { d = await api.get("/api/deen/library"); }
  catch (e) {
    main.replaceChildren(h("header", { class: "lb-hero" }, h("p", { class: "lb-hero-ar", dir: "rtl", lang: "ar" }, "المكتبة الإسلامية"), h("h1", null, "The Islamic Library"), h("p", null, navigator.onLine === false ? "You're offline, so the books on the shelves will open when you're back. The Encyclopedia of Islam works right now." : e.message)), encyclopediaBlock());
    return;
  }
  const q = h("input", { class: "input lb-search", type: "search", placeholder: "Search every book, chapter and video: wudu, Badr, zakat, patience…", "aria-label": "Search the Islamic Library" });
  const results = h("div", { class: "lb-results", hidden: true });
  let timer;
  q.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(search, 400); });
  async function search() {
    const text = q.value.trim();
    if (text.length < 3) { results.hidden = true; return; }
    results.hidden = false; results.replaceChildren(h("p", { class: "muted small" }, "Searching the library…"));
    const { searchEncyclopedia } = await import("../deen/encyclopedia.js");
    const enc = searchEncyclopedia(text, 6).filter((x) => x.kind === "entry");
    const encBox = enc.length ? h("section", null, h("h3", { class: "section-title" }, "Encyclopedia of Islam"), h("div", { class: "lb-chapters" }, enc.map((x) => h("a", { class: "lb-chap", href: `/deen/library/learn/${x.entry.science}/${x.entry.id}`, "data-link": "" }, h("b", null, x.entry.t), h("small", null, x.entry.scienceTitle), icon("next"))))) : null;
    try {
      const r = await api.get(`/api/deen/library/search?q=${encodeURIComponent(text)}`);
      const none = !r.books.length && !r.chapters.length && !r.videos.length;
      results.replaceChildren(encBox,
        none && !encBox ? h("p", { class: "muted small" }, "Nothing on the shelves matches that. Try another word, or search inside the hadith with the Hadith Collections search.") : null,
        r.books.length ? h("section", null, h("h3", { class: "section-title" }, "Books"), h("div", { class: "lb-row" }, r.books.map((b) => bookCover(b, d.shelves.find((s) => s.title === b.shelf)?.tone)))) : null,
        r.chapters.length ? h("section", null, h("h3", { class: "section-title" }, "Chapters"), h("div", { class: "lb-chapters" }, r.chapters.map((c) => h("a", { class: "lb-chap", href: c.href, "data-link": "" }, h("b", null, c.title), h("small", null, `${c.collection} · ${c.count} hadith`), icon("next"))))) : null,
        r.videos.length ? h("section", null, h("h3", { class: "section-title" }, "Videos"), h("div", { class: "lb-vrow" }, r.videos.map(videoCard))) : null);
    } catch (e) { results.replaceChildren(encBox || h("p", { class: "muted small" }, e.message)); }
  }
  const chips = h("nav", { class: "lb-chips", "aria-label": "Shelves" }, d.shelves.map((s) => h("a", { class: `lb-chip tone-${s.tone}`, href: `/deen/library/${s.id}`, "data-link": "" }, icon(s.ic || "book"), s.title.split(":")[0])));
  main.replaceChildren(
    h("header", { class: "lb-hero" },
      h("div", { class: "lb-hero-pattern", "aria-hidden": "true" }),
      h("p", { class: "lb-hero-ar", dir: "rtl", lang: "ar" }, "المكتبة الإسلامية"),
      h("h1", null, "The Islamic Library"),
      h("p", null, "Books on every subject of the deen, the great hadith collections, tafsir of the Qur'an and lectures, arranged by subject. Every book is read here, free."),
      h("div", { class: "lb-stats" },
        h("span", null, h("b", null, String(d.stats.books)), h("small", null, "books")),
        h("span", null, h("b", null, d.stats.hadith.toLocaleString()), h("small", null, "hadith")),
        h("span", null, h("b", null, "2"), h("small", null, "tafsir")),
        h("span", null, h("b", null, String(d.stats.videos)), h("small", null, "videos"))),
      q),
    results, chips,
    encyclopediaBlock(),
    !d.loaded ? notReady() : null,
    ...d.shelves.map((s) => h("section", { class: "lb-shelf" }, shelfHead(s),
      h("p", { class: "lb-shelf-blurb" }, s.blurb),
      s.books.length ? h("div", { class: "lb-row" }, s.books.slice(0, 12).map((b) => bookCover(b, s.tone))) : null,
      s.videos.length ? h("div", { class: "lb-vrow" }, s.videos.slice(0, 4).map(videoCard), s.videoCount > 4 ? h("a", { class: "lb-vmore", href: `/deen/library/${s.id}?tab=videos`, "data-link": "" }, `All ${s.videoCount} videos`, icon("next")) : null) : null)),
    h("p", { class: "tiny muted center" }, "Hadith: the public-domain collections by Fawaz Ahmed and the sunnah.com text compiled by Ahmed Baset. Tafsir: Quran.com. Books of Deen Academy are added by the school. Videos are chosen by the school from other sites."));
}

export async function deenLibraryShelf({ main, setTitle, params, query }) {
  css();
  main.className = "main deen-main lb-main";
  const d = await api.get(`/api/deen/library/shelf/${encodeURIComponent(params.shelf)}`);
  setTitle(d.title.split(":")[0], "/deen/library");
  let tab = query.get("tab") === "videos" ? "videos" : "books";
  const body = h("div");
  const tabs = h("div", { class: "seg lb-tabs", role: "tablist" });
  const draw = () => {
    tabs.replaceChildren(...[["books", `Books · ${d.books.length}`], ["videos", `Videos · ${d.videos.length}`]].map(([id, l]) => h("button", { type: "button", role: "tab", class: tab === id ? "on" : "", "aria-selected": String(tab === id), onclick: () => { tab = id; draw(); } }, l)));
    body.replaceChildren(tab === "books"
      ? (d.books.length ? h("div", { class: "lb-grid" }, d.books.map((b) => bookCover(b, d.tone))) : h("p", { class: "muted small" }, "No books on this shelf yet."))
      : (d.videos.length ? h("div", { class: "lb-vgrid" }, d.videos.map(videoCard)) : h("p", { class: "muted small" }, "No videos on this subject yet.")));
  };
  draw();
  main.replaceChildren(
    h("header", { class: `lb-shelf-hero tone-${d.tone}` }, h("span", { class: "lb-shelf-ic big" }, icon(d.ic || "book")), h("div", null, h("p", { class: "lb-hero-ar", dir: "rtl", lang: "ar" }, d.ar || ""), h("h1", null, d.title), h("p", null, d.blurb))),
    h("nav", { class: "lb-chips" }, d.shelves.map((s) => h("a", { class: `lb-chip tone-${s.tone}${s.id === d.id ? " on" : ""}`, href: `/deen/library/${s.id}`, "data-link": "" }, icon(s.ic || "book"), s.title.split(":")[0]))),
    tabs, body,
    h("a", { class: "btn ghost small", href: `/deen/school/subject/${d.id}`, "data-link": "" }, icon("cap"), "Study this subject in Deen Academy"));
}

export async function deenLibraryTopic({ main, setTitle, params }) {
  css();
  main.className = "main deen-main lb-main narrow";
  const d = await api.get(`/api/deen/library/topic/${encodeURIComponent(params.id)}`);
  setTitle(d.title, `/deen/library/${d.shelf.id}`);
  const by = new Map();
  for (const c of d.chapters) (by.get(c.collection) || by.set(c.collection, []).get(c.collection)).push(c);
  main.replaceChildren(
    h("header", { class: "lb-book-hero" }, h("p", { class: "lb-hero-ar", dir: "rtl", lang: "ar" }, d.ar), h("h1", null, d.title), h("p", null, d.blurb),
      h("small", null, `${d.chapters.length} chapters · ${d.hadith.toLocaleString()} hadith · gathered from the collections on ${d.shelf.title}`)),
    d.chapters.length ? null : notReady(),
    ...[...by].map(([col, list]) => h("section", { class: "lb-col" }, h("h3", { class: "section-title" }, col), h("div", { class: "lb-chapters" }, list.map((c) => h("a", { class: "lb-chap", href: c.href, "data-link": "" }, h("b", null, c.title), h("small", null, `${c.count} hadith`), icon("next")))))),
    d.videos.length ? h("section", null, h("h3", { class: "section-title" }, "Watch on this subject"), h("div", { class: "lb-vrow" }, d.videos.map(videoCard))) : null);
}

export async function deenTafsir({ main, setTitle, params }) {
  css();
  main.className = "main deen-main lb-main narrow";
  const d = await api.get(`/api/deen/library/tafsir/${encodeURIComponent(params.book)}`);
  setTitle(d.title, "/deen/library/quran");
  const q = h("input", { class: "input", type: "search", placeholder: "Find a surah", "aria-label": "Find a surah" });
  const list = h("div", { class: "lb-surahs" });
  const draw = () => { const v = q.value.trim().toLowerCase(); list.replaceChildren(...d.surahs.filter((s) => !v || String(s.n) === v || `${s.name} ${s.en}`.toLowerCase().includes(v)).map((s) => h("a", { class: "lb-surah", href: `/deen/library/tafsir/${d.id}/${s.n}`, "data-link": "" }, h("span", { class: "lb-surah-n" }, String(s.n)), h("span", { class: "grow" }, h("b", null, s.name), h("small", null, `${s.en} · ${s.ayahs} ayahs`)), h("span", { dir: "rtl", lang: "ar", class: "lb-surah-ar" }, s.ar)))); };
  q.addEventListener("input", draw); draw();
  main.replaceChildren(h("header", { class: "lb-book-hero" }, h("p", { class: "lb-hero-ar", dir: "rtl", lang: "ar" }, d.ar), h("h1", null, d.title), h("p", null, d.blurb), h("small", null, d.author)), q, list);
}

export async function deenTafsirSurah({ main, setTitle, params }) {
  css();
  main.className = "main deen-main lb-main narrow lb-reading";
  main.replaceChildren(h("p", { class: "muted" }, "Opening the commentary…"));
  const d = await api.get(`/api/deen/library/tafsir/${encodeURIComponent(params.book)}/${encodeURIComponent(params.n)}`);
  setTitle(`${d.book.title}: ${d.surah.name}`, `/deen/library/tafsir/${d.book.id}`);
  const n = d.surah.n;
  const body = h("div", { class: "lb-tafsir" });
  for (const it of d.items) {
    const sec = h("section", { class: "lb-tafsir-sec", id: `a${it.a}` }, h("a", { class: "lb-tafsir-ref", href: `/deen/quran/${n}?a=${it.a}`, "data-link": "" }, `${n}:${it.a}${it.to ? `–${it.to}` : ""}`));
    const div = h("div", { class: "lb-tafsir-text" }); div.innerHTML = it.html; // cleaned to p, h4, b, i, lists on the server
    sec.append(div); body.append(sec);
  }
  main.replaceChildren(
    h("header", { class: "lb-book-hero" }, h("p", { class: "lb-hero-ar", dir: "rtl", lang: "ar" }, `سُورَةُ ${d.surah.ar}`), h("h1", null, `${d.surah.n}. ${d.surah.name}`), h("small", null, `${d.book.title} · ${d.book.author}`),
      h("div", { class: "row wrap center-row" }, h("a", { class: "btn soft small", href: `/deen/quran/${n}`, "data-link": "" }, icon("quran"), "Read the surah"))),
    d.items.length ? body : h("p", { class: "muted" }, "This commentary isn't available just now. Try again in a minute."),
    h("div", { class: "row between" }, n > 1 ? h("a", { class: "btn ghost small", href: `/deen/library/tafsir/${d.book.id}/${n - 1}`, "data-link": "" }, icon("back"), "Previous surah") : h("span"), n < 114 ? h("a", { class: "btn ghost small", href: `/deen/library/tafsir/${d.book.id}/${n + 1}`, "data-link": "" }, "Next surah", icon("next")) : h("span")),
    h("p", { class: "tiny muted center" }, `${d.book.title}, English, via Quran.com. Commentary explains the meaning; only the Arabic is the Qur'an.`));
}

/** "From the Library" under a Deen Academy lesson or subject: topic books, chapters and videos that fit it. */
export function libraryForLesson({ title = "", subject = "" } = {}) {
  css();
  const box = h("section", { class: "card lb-for", hidden: true, "aria-label": "From the Library" });
  api.get(`/api/deen/library/for?q=${encodeURIComponent(title)}&subject=${encodeURIComponent(subject)}`).then((r) => {
    if (!r.topics.length && !r.chapters.length && !r.videos.length && !r.shelf) return;
    box.replaceChildren(
      h("div", { class: "lb-for-h" }, icon("library"), h("div", { class: "grow" }, h("b", null, "From the Library"), h("small", null, "Read the sources and watch more on this lesson")), r.shelf ? h("a", { class: "btn ghost small", href: r.shelf.href, "data-link": "" }, "Open the shelf") : null),
      r.topics.length ? h("div", { class: "lb-for-list" }, r.topics.map((t) => h("a", { class: "lb-chap", href: t.href, "data-link": "" }, h("b", null, t.title), h("small", null, `${t.chapters} chapters · ${t.blurb}`), icon("next")))) : null,
      r.chapters.length ? h("div", { class: "lb-for-list" }, r.chapters.map((c) => h("a", { class: "lb-chap", href: c.href, "data-link": "" }, h("b", null, c.title), h("small", null, `${c.collection} · ${c.count} hadith`), icon("next")))) : null,
      r.videos.length ? h("div", { class: "lb-vrow" }, r.videos.map(videoCard)) : null);
    box.hidden = false;
  }).catch(() => { /* the lesson works without it */ });
  void toast;
  return box;
}
