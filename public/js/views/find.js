// v2.42.6 /find: search everything on this phone (courses, flashcards, Docs, Writer, Sheets, Slides, chats), offline.
import { state } from "../main.js";
import { h, icon } from "../ui.js";

const KIND = { lesson: ["Lesson", "book"], card: ["Flashcard", "cards"], doc: ["Document", "file"], word: ["Writer", "pencil"], sheet: ["Sheet", "chart"], slides: ["Slides", "play"], chat: ["Chat", "chat"], file: ["SIMFILES", "folder"], workspace: ["Workspace", "layers"], download: ["SIMGRAB", "download"] };
const FILTERS = [["all", "Everything"], ["study", "Courses"], ["docs", "Docs"], ["chat", "Chats"], ["files", "SIMFILES"]];
const inFilter = (f, k) => f === "all" || (f === "study" ? k === "lesson" || k === "card" : f === "docs" ? ["doc", "word", "sheet", "slides"].includes(k) : f === "files" ? k === "file" : k === "chat");

export async function find({ main, setTitle, query }) {
  setTitle("Search");
  const S = await import("../search/phoneSearch.js");
  const q = h("input", { class: "input fd-q", type: "search", placeholder: "Search your courses, documents and chats", "aria-label": "Search", autocomplete: "off", enterkeyhint: "search", value: query?.get("q") || "" });
  const status = h("p", { class: "small muted fd-status", "aria-live": "polite" }, "Getting your things ready…");
  const list = h("div", { class: "fd-list" });
  let filter = "all", idx = null, t = 0;
  const chips = h("div", { class: "row wrap fd-chips", role: "tablist" });
  const drawChips = () => chips.replaceChildren(...FILTERS.map(([v, l]) => h("button", { type: "button", role: "tab", class: "chip" + (filter === v ? " on" : ""), "aria-selected": String(filter === v), onclick: () => { filter = v; drawChips(); run(); } }, l)));
  const mark = (text, words) => {
    const parts = [String(text)]; // highlight matched words safely (text nodes, no HTML)
    for (const w of words.filter((x) => x.length > 1)) {
      for (let i = parts.length - 1; i >= 0; i--) {
        if (typeof parts[i] !== "string") continue;
        const bits = parts[i].split(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "i"));
        parts.splice(i, 1, ...bits.map((b, k) => (k % 2 ? h("mark", null, b) : b)));
      }
    }
    return parts;
  };
  const run = () => {
    if (!idx) return;
    const text = q.value.trim();
    if (!text) { list.replaceChildren(); status.textContent = idx.count ? `${idx.count.toLocaleString()} things on this phone to search: ${[["lesson", "lessons"], ["card", "flashcards"], ["doc", "documents"], ["word", "Writer files"], ["sheet", "sheets"], ["slides", "decks"], ["chat", "chats"], ["file", "SIMFILES items"], ["workspace", "projects and workflows"], ["download", "SIMGRAB downloads"]].filter(([k]) => idx.counts[k]).map(([k, l]) => `${idx.counts[k]} ${l}`).join(", ")}. Works offline.` : "Nothing saved on this phone yet. Saved courses, Simrah Docs, SIMFILES and your chats appear here."; return; }
    const words = text.toLowerCase().split(/\s+/);
    const res = S.searchIndex(idx.ms, text, 80).filter((r) => inFilter(filter, r.kind));
    status.textContent = res.length ? `${res.length} result${res.length === 1 ? "" : "s"}` : `Nothing found for “${text}”.`;
    list.replaceChildren(...res.map((r) => h("a", { class: "card flat fd-item", href: r.href, "data-link": "" },
      h("span", { class: "fd-ico" }, icon(KIND[r.kind]?.[1] || "file")),
      h("span", { class: "grow" }, h("b", null, ...mark(r.title, words)), h("small", { class: "muted" }, `${KIND[r.kind]?.[0] || ""} · ${r.where}`), r.snippet ? h("span", { class: "fd-snip" }, ...mark(r.snippet, words)) : null),
      icon("next"))));
  };
  q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { try { history.replaceState(history.state, "", q.value.trim() ? `/find?q=${encodeURIComponent(q.value.trim())}` : "/find"); } catch { /* fine */ } run(); }, 120); });
  drawChips();
  main.replaceChildren(h("div", { class: "fd" }, h("h2", { class: "page-title" }, "Search my phone"),
    h("div", { class: "fd-bar" }, icon("search"), q), chips, status, list,
    h("p", { class: "tiny muted center", style: { marginTop: "16px" } }, "Searches what is saved on this phone. Small spelling mistakes are fine.")));
  setTimeout(() => q.focus(), 50);
  try { idx = await S.phoneIndex(state.user?.id || "guest", { fresh: true }); run(); }
  catch { status.textContent = "Search couldn't start on this phone. Connect once so it can download (about 90 KB), then it works offline."; }
}
