// v2.65 The Islamic Encyclopedia pages, inside the Islamic Library. Everything is on the phone (public/js/deen/
// encyclopedia.js), so these pages open and search with no connection and no AI.
//   /deen/library/learn                         every science, a search across them, and the glossary
//   /deen/library/learn/:science                a science: overview, its articles and its study path (the classical texts)
//   /deen/library/learn/:science/:entry         one article: summary, key points, evidence; share, save, ask Simrah
//   /deen/library/glossary                      the terms, A to Z
import { go, state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { ENCYCLOPEDIA_STATS, GLOSSARY, SCIENCES, entryMarkdown, scienceById, searchEncyclopedia } from "../deen/encyclopedia.js";

const css = () => {
  if (!document.getElementById("v224-style")) document.head.append(h("link", { id: "v224-style", rel: "stylesheet", href: "/css/v224.css?v=2.24.0" }));
  if (!document.getElementById("enc265-style")) document.head.append(h("link", { id: "enc265-style", rel: "stylesheet", href: "/css/encyclopedia265.css?v=2.65.0" }));
};
const LEVEL_IC = { Beginner: "sparkle", Intermediate: "layers", Advanced: "crown", "All levels": "book" };
const readKey = () => `simrah.enc.read.${state.user?.id || "guest"}`;
const readSet = () => { try { return new Set(JSON.parse(localStorage.getItem(readKey()) || "[]")); } catch { return new Set(); } };
const markRead = (id) => { try { const s = readSet(); s.add(id); localStorage.setItem(readKey(), JSON.stringify([...s])); } catch { /* private */ } };

function searchBox(onPick) {
  const q = h("input", { class: "input lb-search", type: "search", placeholder: "Search the encyclopedia: tawhid, zakat, riba, wudu, Sokoto…", "aria-label": "Search the Islamic Encyclopedia" });
  const out = h("div", { class: "enc-results", hidden: true });
  q.addEventListener("input", () => {
    const hits = q.value.trim().length >= 2 ? searchEncyclopedia(q.value, 10) : [];
    out.hidden = !q.value.trim();
    out.replaceChildren(...(hits.length ? hits.map((x) => x.kind === "entry"
      ? h("a", { class: "enc-hit", href: `/deen/library/learn/${x.entry.science}/${x.entry.id}`, "data-link": "" }, h("span", { class: "enc-hit-ic" }, icon("book")), h("span", { class: "grow" }, h("b", null, x.entry.t), h("small", null, `${x.entry.scienceTitle} · ${x.entry.s.slice(0, 110)}…`)), icon("next"))
      : h("div", { class: "enc-hit term" }, h("span", { class: "enc-hit-ic" }, icon("bookmark")), h("span", { class: "grow" }, h("b", null, `${x.term} `, h("span", { dir: "rtl", lang: "ar" }, x.ar)), h("small", null, x.def))))
      : [h("p", { class: "muted small" }, "Nothing matches that yet. ", h("a", { href: `/deen/ask?q=${encodeURIComponent(q.value)}`, "data-link": "" }, "Ask Simrah"), " instead.")]));
    onPick?.(hits);
  });
  return [q, out];
}

const scienceTile = (s, read) => {
  const done = s.entries.filter((e) => read.has(e.id)).length;
  return h("a", { class: `enc-tile tone-${s.tone}`, href: `/deen/library/learn/${s.id}`, "data-link": "" },
    h("span", { class: "enc-tile-ic" }, icon(s.ic || "book")),
    h("span", { class: "enc-tile-ar", dir: "rtl", lang: "ar" }, s.ar),
    h("b", null, s.title),
    h("small", null, `${s.entries.length} articles · ${s.path.reduce((k, p) => k + p.books.length, 0)} texts`),
    done ? h("i", { class: "enc-tile-bar", style: { "--p": `${(done / s.entries.length) * 100}%` }, "aria-label": `${done} of ${s.entries.length} read` }) : null);
};

/** The block the Islamic Library home shows: the sciences, and a link in. */
export function encyclopediaBlock() {
  css();
  const read = readSet();
  return h("section", { class: "enc-block" },
    h("div", { class: "enc-block-h" }, h("span", { class: "lb-shelf-ic tone-emerald" }, icon("encyclopedia")),
      h("div", { class: "grow" }, h("h2", null, "Encyclopedia of Islam"), h("small", null, `Every science of the deen · ${ENCYCLOPEDIA_STATS.entries} articles · works offline`)),
      h("a", { class: "lb-more", href: "/deen/library/learn", "data-link": "" }, "Open", icon("next"))),
    h("div", { class: "enc-strip" }, SCIENCES.map((s) => scienceTile(s, read))));
}

export async function encyclopediaHome({ main, setTitle }) {
  css();
  setTitle("Encyclopedia of Islam", "/deen/library");
  main.className = "main deen-main lb-main enc-main";
  const read = readSet();
  const [q, results] = searchBox();
  const groups = [
    ["Belief and the sources", ["aqidah", "quran", "tajweed", "hadith", "usul"]],
    ["Law and daily life", ["ibadat", "muamalat", "family", "halal"]],
    ["History", ["seerah", "prophets", "history"]],
    ["The heart and the tongue", ["tazkiyah", "dua", "arabic"]],
    ["Islam in our time", ["calendar", "contemporary", "dawah"]],
  ];
  main.replaceChildren(
    h("header", { class: "lb-hero enc-hero" },
      h("div", { class: "lb-hero-pattern", "aria-hidden": "true" }),
      h("p", { class: "lb-hero-ar", dir: "rtl", lang: "ar" }, "الموسوعة الإسلامية"),
      h("h1", null, "Encyclopedia of Islam"),
      h("p", null, "Every science of the deen in one standard reference: what to know, the evidence, and the classical books to study next, level by level. On your phone, free, even offline."),
      h("div", { class: "lb-stats" },
        h("span", null, h("b", null, String(ENCYCLOPEDIA_STATS.sciences)), h("small", null, "sciences")),
        h("span", null, h("b", null, String(ENCYCLOPEDIA_STATS.entries)), h("small", null, "articles")),
        h("span", null, h("b", null, String(ENCYCLOPEDIA_STATS.books)), h("small", null, "classical texts")),
        h("span", null, h("b", null, String(read.size)), h("small", null, "you've read"))),
      q),
    results,
    ...groups.map(([label, ids]) => h("section", { class: "enc-group" }, h("h3", { class: "section-title" }, label), h("div", { class: "enc-grid" }, ids.map((id) => scienceTile(scienceById(id), read))))),
    h("a", { class: "enc-gloss-link", href: "/deen/library/glossary", "data-link": "" }, h("span", { class: "enc-hit-ic" }, icon("bookmark")), h("span", { class: "grow" }, h("b", null, "Glossary of Islamic terms"), h("small", null, `${GLOSSARY.length} words, from 'Aqiqah to Zuhd`)), icon("next")),
    h("p", { class: "tiny muted center" }, "Written to the mainstream positions of Ahl as-Sunnah, with the Maliki school first for Nigeria and West Africa and the other schools noted. A guide to learning, not a fatwa: for your own situation ask a trusted scholar."));
}

export async function encyclopediaScience({ main, setTitle, params }) {
  css();
  const s = scienceById(params.science);
  if (!s) return go("/deen/library/learn", { replace: true });
  setTitle(s.title, "/deen/library/learn");
  main.className = "main deen-main lb-main enc-main narrow";
  const read = readSet();
  main.replaceChildren(
    h("header", { class: `lb-shelf-hero tone-${s.tone}` }, h("span", { class: "lb-shelf-ic big" }, icon(s.ic || "book")),
      h("div", null, h("p", { class: "lb-hero-ar", dir: "rtl", lang: "ar" }, s.ar), h("h1", null, s.title), h("p", null, s.blurb))),
    h("h3", { class: "section-title" }, `Articles · ${s.entries.length}`),
    h("div", { class: "enc-list" }, s.entries.map((e, i) => h("a", { class: "enc-row" + (read.has(e.id) ? " read" : ""), href: `/deen/library/learn/${s.id}/${e.id}`, "data-link": "" },
      h("span", { class: "enc-n" }, read.has(e.id) ? icon("check") : String(i + 1)),
      h("span", { class: "grow" }, h("b", null, e.t), h("small", null, e.s.length > 120 ? `${e.s.slice(0, 118)}…` : e.s)),
      h("span", { class: "enc-row-ar", dir: "rtl", lang: "ar" }, e.ar)))),
    h("h3", { class: "section-title" }, "Study path: the classical texts"),
    h("p", { class: "muted small" }, "The standard order scholars teach this science in. Read each text with a teacher where you can."),
    h("ol", { class: "enc-path" }, s.path.map((p) => h("li", null, h("span", { class: "enc-lvl" }, icon(LEVEL_IC[p.level] || "book"), p.level), h("ul", null, p.books.map((b) => h("li", null, b)))))),
    h("div", { class: "row wrap", style: { gap: "8px", marginTop: "14px" } },
      h("a", { class: "btn soft small", href: `/deen/library/${s.shelf}`, "data-link": "" }, icon("library"), "Books and hadith on this shelf"),
      h("a", { class: "btn ghost small", href: `/deen/school/subject/${s.shelf}`, "data-link": "" }, icon("cap"), "Study it in Deen Academy")));
}

export async function encyclopediaEntry({ main, setTitle, params }) {
  css();
  const s = scienceById(params.science);
  const i = s ? s.entries.findIndex((e) => e.id === params.entry) : -1;
  if (i < 0) return go(s ? `/deen/library/learn/${s.id}` : "/deen/library/learn", { replace: true });
  const e = s.entries[i];
  setTitle(e.t, `/deen/library/learn/${s.id}`);
  main.className = "main deen-main lb-main enc-main narrow";
  markRead(e.id);
  const prev = s.entries[i - 1], next = s.entries[i + 1];
  const share = async () => {
    const text = `${e.t}\n\n${e.s}\n\n${e.p.map((x) => `• ${x}`).join("\n")}${e.e.length ? `\n\nEvidence: ${e.e.join("; ")}` : ""}\n\nFrom the Encyclopedia of Islam in ${state.config?.appName || "Simrah"}: ${location.origin}/deen/library/learn/${s.id}/${e.id}`;
    try { if (navigator.share) await navigator.share({ title: e.t, text }); else { await navigator.clipboard.writeText(text); toast("Copied. Paste it anywhere."); } } catch { /* cancelled */ }
  };
  const pdf = async () => { const { openExport } = await import("../export.js"); openExport({ title: e.t, kind: "Encyclopedia of Islam", blocks: [{ t: "h", level: 2, runs: [{ text: `${e.t} (${e.ar})` }] }, { t: "p", runs: [{ text: e.s }] }, ...e.p.map((x) => ({ t: "p", runs: [{ text: `• ${x}` }] })), ...(e.e.length ? [{ t: "p", runs: [{ text: `Evidence: ${e.e.join("; ")}` }] }] : [])] }, { only: "pdf" }); };
  main.replaceChildren(
    h("article", { class: "enc-article" },
      h("p", { class: "enc-crumb" }, h("a", { href: `/deen/library/learn/${s.id}`, "data-link": "" }, s.title), ` · ${i + 1} of ${s.entries.length}`),
      h("p", { class: "enc-art-ar", dir: "rtl", lang: "ar" }, e.ar),
      h("h1", null, e.t),
      h("p", { class: "enc-lead" }, e.s),
      e.p.length ? h("section", { class: "enc-points" }, h("h3", null, "Key points"), h("ul", null, e.p.map((x) => h("li", null, x)))) : null,
      e.e.length ? h("section", { class: "enc-evidence" }, h("h3", null, icon("scroll"), "Evidence and sources"), h("ul", null, e.e.map((x) => {
        const m = /^Qur'an (\d+):(\d+)/.exec(x);
        return h("li", null, m ? h("a", { href: `/deen/quran/${m[1]}?a=${m[2]}`, "data-link": "" }, x) : x);
      }))) : null,
      h("div", { class: "enc-acts" },
        h("a", { class: "btn small", href: `/deen/ask?q=${encodeURIComponent(`Explain in more detail, with evidence: ${e.t}`)}`, "data-link": "" }, icon("chat"), "Ask Simrah for more"),
        h("button", { type: "button", class: "btn soft small", onclick: share }, icon("share"), "Share"),
        h("button", { type: "button", class: "btn ghost small", onclick: pdf }, icon("download"), "PDF")),
      h("nav", { class: "row between enc-nav" },
        prev ? h("a", { class: "btn ghost small", href: `/deen/library/learn/${s.id}/${prev.id}`, "data-link": "" }, icon("back"), prev.t) : h("span"),
        next ? h("a", { class: "btn ghost small", href: `/deen/library/learn/${s.id}/${next.id}`, "data-link": "" }, next.t, icon("next")) : h("a", { class: "btn ghost small", href: `/deen/library/learn/${s.id}`, "data-link": "" }, "Study path", icon("next"))),
      h("p", { class: "tiny muted" }, "A guide to learning, not a fatwa. For a ruling on your own situation, ask a trusted scholar.")));
}

export async function encyclopediaGlossary({ main, setTitle }) {
  css();
  setTitle("Glossary of Islamic terms", "/deen/library/learn");
  main.className = "main deen-main lb-main enc-main narrow";
  const q = h("input", { class: "input lb-search", type: "search", placeholder: "Find a term", "aria-label": "Find a term" });
  const box = h("div", { class: "enc-gloss" });
  const draw = () => {
    const t = q.value.trim().toLowerCase();
    const rows = GLOSSARY.filter(([a, ar, d]) => !t || `${a} ${ar} ${d}`.toLowerCase().includes(t)).sort(([a], [b]) => a.replace(/^'/, "").localeCompare(b.replace(/^'/, "")));
    const by = new Map();
    for (const r of rows) { const L = r[0].replace(/^'/, "")[0].toUpperCase(); (by.get(L) || by.set(L, []).get(L)).push(r); }
    box.replaceChildren(...[...by].map(([L, list]) => h("section", null, h("h3", { class: "enc-letter" }, L), h("dl", null, list.flatMap(([a, ar, d]) => [h("dt", null, a, " ", h("span", { dir: "rtl", lang: "ar" }, ar)), h("dd", null, d)])))));
    if (!rows.length) box.replaceChildren(h("p", { class: "muted small" }, "No term matches that."));
  };
  q.addEventListener("input", draw); draw();
  main.replaceChildren(h("h1", { class: "page-title" }, "Glossary of Islamic terms"), q, box);
}

export { entryMarkdown };
