// v2.44 The Library, rebuilt as a learning platform: pick up where you left off, see what's due, find or build any
// course (by code, from your notes, or ready-made), and keep every course in a searchable, filterable shelf.
// Everything here is plain data from the server (no AI), and the page still works offline from saved courses.
import { api } from "../api.js";
import { online, savedCourses } from "../offline.js";
import { go, learnerType, state } from "../main.js";
import { h, icon, plural, renameCourse, sheet } from "../ui.js";
import { allowanceMeter } from "../quota.js";
import { isPostgrad } from "../proTracks.js";

const PREF = "simrah.library.view";
const readPref = () => { try { return JSON.parse(localStorage.getItem(PREF)) || {}; } catch { return {}; } };
const keepPref = (v) => { try { localStorage.setItem(PREF, JSON.stringify(v)); } catch { /* private mode */ } };
const SHADES = [["#1f6fb2", "#0b2a45"], ["#7c3aed", "#4c1d95"], ["#0f766e", "#064e3b"], ["#c2410c", "#7c2d12"], ["#be123c", "#881337"], ["#b45309", "#78350f"]];
const KIND_ICON = { islamic: "book", school: "school", uni: "cap" };

/** A small progress ring (0–100). */
function ring(pct, size = 46) {
  const r = (size - 6) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, Number(pct) || 0));
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`); svg.setAttribute("width", size); svg.setAttribute("height", size); svg.setAttribute("class", "el-ring"); svg.setAttribute("aria-hidden", "true");
  for (const [cls, dash] of [["bg", ""], ["fg", `${(v / 100) * c} ${c}`]]) {
    const ci = document.createElementNS(ns, "circle");
    ci.setAttribute("cx", size / 2); ci.setAttribute("cy", size / 2); ci.setAttribute("r", r); ci.setAttribute("class", cls);
    if (dash) { ci.setAttribute("stroke-dasharray", dash); ci.setAttribute("transform", `rotate(-90 ${size / 2} ${size / 2})`); }
    svg.append(ci);
  }
  return h("span", { class: "el-ringbox" }, svg, h("b", null, `${v}%`));
}
const stateOf = (p) => (p.status === "processing" ? "building" : p.status === "failed" || p.status === "draft" ? "attention" : p.topicCount && p.mastered >= p.topicCount ? "done" : p.started || p.progress ? "progress" : "new");
const continueHref = (p) => (p.next && p.status === "ready" ? `/topic/${p.next.id}` : `/pack/${p.id}`);

/** A course card: a coloured cover, progress ring, the next lesson and a Continue button. */
export function packCard(p, { onRename, saved = false } = {}) {
  const [a, b] = SHADES[(p.color || 0) % 6];
  const st = stateOf(p);
  const pill = st === "building" ? h("span", { class: "el-pill busy" }, icon("refresh"), "Being built")
    : p.status === "failed" ? h("span", { class: "el-pill warn" }, "Needs attention")
    : p.status === "draft" ? h("span", { class: "el-pill" }, "No files yet")
    : st === "done" ? h("span", { class: "el-pill good" }, icon("check"), "Completed")
    : null;
  const card = h("article", { class: "el-card", "data-state": st },
    h("a", { class: "el-cover", href: `/pack/${p.id}`, "data-link": "", style: { background: `linear-gradient(135deg, ${a}, ${b})` }, "aria-label": `Open ${p.title}` },
      h("span", { class: "el-cover-ic" }, icon(KIND_ICON[p.kind] || (p.fromCatalogue ? "library" : "book"))),
      h("span", { class: "el-cover-tags" }, pill, saved ? h("span", { class: "el-pill off" }, icon("download"), "Offline") : null)),
    h("div", { class: "el-body" },
      h("div", { class: "el-title-row" },
        h("div", { class: "grow" }, h("h3", null, h("a", { href: `/pack/${p.id}`, "data-link": "" }, p.title)),
          h("small", { class: "muted" }, [p.topicCount ? plural(p.topicCount, "lesson") : null, p.fromCatalogue ? "From the Library" : "Your material", p.examDate ? `Exam ${new Date(p.examDate).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : null].filter(Boolean).join(" · "))),
        p.topicCount ? ring(p.progress) : null),
      p.next && p.status === "ready" ? h("p", { class: "el-next" }, h("span", null, st === "new" ? "Start with" : "Next"), h("b", null, p.next.title)) : null,
      h("div", { class: "el-acts" },
        p.status === "ready" && p.topicCount ? h("a", { class: "btn small", href: continueHref(p), "data-link": "" }, icon("play"), st === "new" ? "Start" : st === "done" ? "Revise" : "Continue")
          : h("a", { class: "btn soft small", href: `/pack/${p.id}`, "data-link": "" }, "Open"),
        p.topicCount && p.status === "ready" && state.config?.features?.summary !== false ? h("a", { class: "icon-btn", href: `/pack/${p.id}/summary`, "data-link": "", "aria-label": `Summarise ${p.title}`, title: "The whole course on one page" }, icon("summary")) : null,
        p.topicCount && p.status === "ready" ? h("a", { class: "icon-btn", href: `/pack/${p.id}/past`, "data-link": "", "aria-label": `Past questions for ${p.title}`, title: "Past questions" }, icon("target")) : null,
        onRename ? h("button", { class: "icon-btn", type: "button", "aria-label": `Rename ${p.title}`, title: "Rename", onclick: async () => { const t = await renameCourse(p); if (t) { p.title = t; card.querySelector("h3 a").textContent = t; onRename(p); } } }, icon("pencil")) : null)));
  return card;
}

/** "Continue learning": the course studied most recently that isn't finished. */
function hero(p, who) {
  if (!p) return null;
  const [a, b] = SHADES[(p.color || 0) % 6];
  const first = String(state.user?.name || "").split(" ")[0];
  const hr = new Date().getHours();
  return h("section", { class: "el-hero", style: { "--a": a, "--b": b } },
    h("div", { class: "grow" },
      h("small", { class: "el-hello" }, `${hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening"}${first ? `, ${first}` : ""}`),
      h("p", { class: "el-kicker" }, icon("play"), p.started ? "Continue learning" : "Start learning"),
      h("h2", null, p.title),
      p.next ? h("p", { class: "el-hero-next" }, `${p.started ? "Next" : "First"} lesson: `, h("b", null, p.next.title)) : null,
      h("div", { class: "row wrap", style: { gap: "8px", marginTop: "12px" } },
        h("a", { class: "btn el-go", href: continueHref(p), "data-link": "" }, icon("play"), p.started ? "Continue" : "Start"),
        h("a", { class: "btn ghost el-ghost", href: `/pack/${p.id}`, "data-link": "" }, icon("library"), "Open course"))),
    h("div", { class: "el-hero-ring" }, ring(p.progress, 92), h("small", null, `${p.mastered} of ${p.topicCount} solid`)));
}

export async function library({ main, setTitle }) {
  setTitle("Library");
  main.className = "main el-page";
  let packs = await api.get("/api/packs");
  const on = online();
  const [q, stats, cat] = await Promise.all([
    on ? api.get("/api/quota", { noOffline: true }).catch(() => null) : null,
    on ? api.get("/api/library/stats", { noOffline: true, quiet: true }).catch(() => null) : null,
    on && state.config.catalogue?.on ? api.get("/api/catalogue?sort=popular", { noOffline: true, quiet: true }).catch(() => null) : null,
  ]);
  const saved = await savedCourses();
  if (!on) packs = packs.filter((p) => saved.has(p.id)); // with no connection, only the courses saved on this phone open
  const who = state.config.assistantName;
  const f = state.config.features || {};
  const uni = f.uniCourses !== false && (["university", "tertiary", "both"].includes(learnerType()) || isPostgrad(state.user?.profile));
  const pref = { filter: "all", sort: "recent", ...readPref() };

  // Continue learning: the most recently touched course that is ready and not finished.
  const current = packs.filter((p) => p.status === "ready" && p.topicCount && stateOf(p) !== "done").sort((x, y) => (y.started - x.started) || String(y.updatedAt).localeCompare(String(x.updatedAt)))[0];
  const learned = packs.reduce((n, p) => n + (p.learned || 0), 0);
  // v2.46 a dashboard: three plain numbers (no flashcards or streaks), overall progress, quick actions and a side column.
  const ready = packs.filter((p) => p.status === "ready" && p.topicCount);
  const totalLessons = ready.reduce((n, p) => n + p.topicCount, 0), solid = ready.reduce((n, p) => n + (p.mastered || 0), 0);
  const overall = totalLessons ? Math.round((solid / totalLessons) * 100) : 0;
  const finished = packs.filter((p) => stateOf(p) === "done").length;
  const stat = (ic, n, label, tone) => h("div", { class: `ld-kpi k${tone}` }, h("span", { class: "ld-kpi-ic" }, icon(ic)), h("b", null, String(n)), h("small", null, label));
  const strip = packs.length ? h("div", { class: "ld-kpis" },
    stat("library", packs.length, packs.length === 1 ? "course" : "courses", 0),
    stat("check", learned, "lessons learned", 1),
    stat("award", finished, finished === 1 ? "course completed" : "courses completed", 2)) : null;

  // v2.45.1 Ways in live in one drawer ("Start something new"), so the page stays short. Gizmo moved to each
  // course's practice tools.
  const wayRow = (ic, title, sub, href, tone) => h("button", { type: "button", class: `el-drow t${tone}`, onclick: () => { closeWays?.(); go(href); } }, h("span", { class: "el-way-ic" }, icon(ic)), h("span", { class: "grow" }, h("b", null, title), h("small", null, sub)), icon("next"));
  let closeWays = null;
  const openWays = () => sheet("Start something new", (close) => { closeWays = close; return h("div", { class: "el-drawer" },
    h("small", { class: "el-dg" }, "Add a course"),
    uni ? wayRow("cap", "Find my course", "Course code or course of study, no upload", "/find-courses", 0) : wayRow("search", "Find a course", "Any subject, exam or course", f.uniCourses !== false ? "/find-courses" : "/catalogue", 0),
    wayRow("upload", "Upload notes", "PDF, Word, slides or photos", "/new", 1),
    state.user?.profile?.role === "secondary" || learnerType() === "secondary" ? wayRow("school", "School hub", "WAEC, NECO, JAMB by subject", "/school", 5) : wayRow("award", "Certifications", "ICAN, ACCA, Bar, NMCN…", "/find-courses?mode=cred", 5),
    wayRow("compass", "Ready-made courses", "Add a finished course free", "/catalogue", 2),
    h("small", { class: "el-dg" }, "Study and read"),
    f.pastQuestions !== false && current ? wayRow("target", "Past questions", current.title, `/pack/${current.id}/past`, 2) : null,
    packs.length && f.askNotes !== false ? wayRow("search", "Ask my notes", "Answers from your courses", "/notes", 4) : null,
    f.reads !== false ? wayRow("book", "Simrah Reads", "Books to read and save offline", "/library/books", 3) : null,
    f.encyclopedia !== false ? wayRow("encyclopedia", "Encyclopedia", "Reliable reference articles", "/library/encyclopedia", 0) : null,
    f.news !== false ? wayRow("news", "News", "Nigeria and world headlines", "/library/news", 4) : null); }, { cls: "el-sheet" });

  // The shelf: search, filters and sort, remembered on this phone.
  const search = h("input", { class: "input el-search", type: "search", placeholder: "Search your courses", "aria-label": "Search your courses" });
  const sortSel = h("select", { class: "input el-sort", "aria-label": "Sort courses" }, [["recent", "Recent"], ["progress", "Progress"], ["az", "A–Z"]].map(([v, l]) => h("option", { value: v, selected: pref.sort === v }, l)));
  const FILTERS = [["all", "All"], ["progress", "In progress"], ["new", "Not started"], ["done", "Completed"], ["offline", "On this phone"]];
  const filterSel = h("select", { class: "input el-sort", "aria-label": "Show courses" });
  filterSel.addEventListener("change", () => { pref.filter = filterSel.value; keepPref(pref); drawShelf(); });
  const grid = h("div", { class: "el-grid" });
  const drawShelf = () => {
    filterSel.replaceChildren(...FILTERS.map(([v, l]) => h("option", { value: v, selected: pref.filter === v }, `${l} (${packs.filter((p) => v === "all" || (v === "offline" ? saved.has(p.id) : stateOf(p) === v)).length})`)));
    const term = search.value.trim().toLowerCase();
    let list = packs.filter((p) => (pref.filter === "all" || (pref.filter === "offline" ? saved.has(p.id) : stateOf(p) === pref.filter)) && (!term || p.title.toLowerCase().includes(term)));
    const by = { recent: (x, y) => String(y.updatedAt).localeCompare(String(x.updatedAt)), progress: (x, y) => y.progress - x.progress, az: (x, y) => x.title.localeCompare(y.title) }[pref.sort] || ((x, y) => String(y.updatedAt).localeCompare(String(x.updatedAt)));
    list = list.sort(by);
    grid.replaceChildren(...(list.length ? list.map((p) => packCard(p, { onRename: on ? () => {} : null, saved: saved.has(p.id) }))
      : [h("div", { class: "el-empty" }, icon("library"), h("p", null, term ? `No course matches “${search.value.trim()}”.` : "Nothing here yet."))]));
  };
  search.addEventListener("input", drawShelf);
  sortSel.addEventListener("change", () => { pref.sort = sortSel.value; keepPref(pref); drawShelf(); });
  drawShelf();
  const shelf = packs.length ? h("section", { class: "el-sec" },
    h("div", { class: "el-sec-head" }, h("h3", null, "My courses"), h("button", { class: "btn small soft", type: "button", onclick: openWays }, icon("plus"), "New")),
    h("div", { class: "el-tools" }, search, h("details", { class: "el-filter" }, h("summary", { "aria-label": "Filter and sort" }, icon("sliders")), h("div", { class: "el-filter-box" }, h("label", null, h("small", null, "Show"), filterSel), h("label", null, h("small", null, "Sort"), sortSel)))), grid) : null;

  // Explore: ready-made courses anyone can add free.
  const rows = packs.length > 3 ? [] : (cat?.rows || []).filter((e) => !e.added).slice(0, 10); // v2.45.1 only while the shelf is short
  const explore = rows.length ? h("section", { class: "el-sec" },
    h("div", { class: "el-sec-head" }, h("h3", null, "Explore ready-made courses"), h("a", { class: "small", href: "/catalogue", "data-link": "" }, `Browse all ${cat.total || ""}`.trim(), " ", icon("next"))),
    h("div", { class: "el-rail" }, rows.map((e, i) => h("a", { class: "el-tile", href: `/catalogue/${e.id}`, "data-link": "" },
      h("span", { class: "el-tile-top", style: { background: `linear-gradient(135deg, ${SHADES[i % 6][0]}, ${SHADES[i % 6][1]})` } }, icon(e.kind === "islamic" ? "book" : e.school ? "school" : e.level ? "cap" : "library"), e.featured ? h("i", null, "Featured") : null),
      h("b", null, e.title),
      h("small", null, [e.lessons ? plural(e.lessons, "lesson") : null, e.adds ? `${e.adds} learners` : null].filter(Boolean).join(" · ") || e.categoryName || "Ready-made"),
      h("span", { class: "el-tile-add" }, icon("plus"), "Add free"))))) : null;

  const empty = !packs.length ? h("section", { class: "el-welcome" },
    h("span", { class: "el-welcome-ic" }, icon("library")),
    h("h2", null, on ? "Your learning starts here" : "No courses saved on this phone"),
    h("p", null, on ? `Type a course code, upload your notes, or add a ready-made course. ${who} turns any of them into short lessons with diagrams and exam practice.` : "Open the app once while you're online, then your courses work offline here."),
    on ? h("div", { class: "row wrap", style: { gap: "8px", justifyContent: "center" } }, h("a", { class: "btn", href: f.uniCourses !== false ? "/find-courses" : "/catalogue", "data-link": "" }, icon("search"), "Find a course"), h("a", { class: "btn soft", href: "/new", "data-link": "" }, icon("upload"), "Upload notes")) : null) : null;

  const act = (ic, title, sub, href, tone) => h("a", { class: `ld-act t${tone}`, href, "data-link": "" }, h("span", { class: "ld-act-ic" }, icon(ic)), h("span", null, h("b", null, title), h("small", null, sub)));
  const actions = on ? h("section", { class: "ld-acts", "aria-label": "Quick actions" },
    act(uni ? "cap" : "search", uni ? "Find my course" : "Find a course", uni ? "Code or course of study" : "Any subject or exam", uni || f.uniCourses !== false ? "/find-courses" : "/catalogue", 0),
    act("upload", "Upload notes", "PDF, Word, slides, photos", "/new", 1),
    f.pastQuestions !== false && current ? act("target", "Past questions", current.title, `/pack/${current.id}/past`, 2) : act("compass", "Ready-made", "Add a finished course free", "/catalogue", 2),
    packs.length && f.askNotes !== false ? act("search", "Ask my notes", "Answers from your courses", "/notes", 4) : act("book", "More ways in", "Reads, news, school", "#more", 3)) : null;
  actions?.querySelector('a[href="#more"]')?.addEventListener("click", (e) => { e.preventDefault(); openWays(); });
  // Side column: overall progress and the courses to jump back into.
  const jump = ready.filter((p) => stateOf(p) === "progress" && (!current || p.id !== current.id)).sort((x, y) => String(y.updatedAt).localeCompare(String(x.updatedAt))).slice(0, 3);
  const side = packs.length ? h("aside", { class: "ld-side" },
    h("section", { class: "ld-card ld-overall" }, h("div", null, h("small", null, "Overall progress"), h("b", null, `${solid} of ${totalLessons}`), h("span", null, "lessons solid across your courses")), ring(overall, 84)),
    jump.length ? h("section", { class: "ld-card" }, h("h3", null, "Jump back in"), h("div", { class: "ld-jump" }, jump.map((p) => h("a", { href: continueHref(p), "data-link": "" }, h("span", { class: "grow" }, h("b", null, p.title), h("small", null, p.next ? p.next.title : plural(p.topicCount, "lesson"))), ring(p.progress, 38))))) : null,
    explore) : null;

  main.replaceChildren(
    !on ? h("p", { class: "notice info small" }, icon("wifioff"), ` You're offline. ${packs.length ? "These courses are saved on your phone and work as usual." : ""}`) : null,
    h("div", { class: "ld" },
      h("div", { class: "ld-main" }, empty || hero(current, who), strip, actions, shelf, packs.length ? null : explore, on ? allowanceMeter(q, "courses", { compact: true }) : null),
      side));
}
