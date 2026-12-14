// v2.36 Home (classic app, for everyone who isn't a student): ask Simrah, the tools people use most, and what you were
// working on — your chats, documents and Office files. Built from what's on the phone, so it opens instantly, offline.
// v2.52 revamped: a front door to everything. Ask Simrah, watch and listen (live TV, Hausa and Arewa TV, live sports,
// radio), your own tools, what you were working on, then every Simrah tool and feature in its category with search.
import { go, state } from "../main.js";
import { h, icon } from "../ui.js";
import { portrait } from "../portrait.js";
import { visibleApps, noteAppUse, FIND_BY } from "./apps.js";

const QUICK = ["chat", "docs", "image", "write", "sheet", "translate", "health", "cv", "deen", "imagestudio"];
/** The watch-and-listen showcase: [app id, one line]. */
const WATCH = [["livetv", "News, documentaries, kids"], ["hausatv", "Arewa24, Saira Movies, Algaita"], ["sports", "Every league, free channels"], ["radio", "Free stations, Nigeria first"], ["player", "Your videos, music, pictures"], ["reader", "PDF, Word, Excel, PowerPoint"]];
/** Things to try: [app id, label]. */
const TRY = [["docs", "Scan a document"], ["sports", "Live football"], ["hausatv", "Hausa TV"], ["translate", "Translate"], ["write", "Write a letter"], ["image", "Passport photo"]];
export async function home({ main, setTitle }) {
  setTitle("");
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.86.0" }));
  main.className = "main hm-main";
  const first = String(state.user?.name || "").split(" ")[0], hr = new Date().getHours();
  const hello = `${hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening"}${first ? `, ${first}` : ""}`;
  const groups = visibleApps(), all = groups.flatMap(([, , items]) => items), byId = new Map(all.map((a) => [a[0], a]));
  let pins = []; try { pins = JSON.parse(localStorage.getItem(`simrah.apps.pins.${state.user?.id || "guest"}`)) || []; } catch { /* private */ }
  const quick = [...new Set([...pins, ...QUICK])].filter((id) => byId.has(id)).slice(0, 8).map((id) => byId.get(id));
  const ask = h("input", { class: "hm-ask", placeholder: "Ask Simrah anything, or say what you need done", "aria-label": "Ask Simrah", enterkeyhint: "send" });
  const sendAsk = () => go(ask.value.trim() ? `/chat?q=${encodeURIComponent(ask.value.trim())}` : "/chat");
  ask.addEventListener("keydown", (e) => { if (e.key === "Enter") sendAsk(); });
  const recent = h("div", { class: "hm-recent" });
  const tile = (a) => { const [id, label, sub, ic, path, , tone] = a; return h("a", { class: "ap-tile", href: path, "data-link": "", onclick: () => noteAppUse(id) }, h("span", { class: "ap-ic", style: { "--c": tone } }, icon(ic)), h("span", { class: "ap-tx" }, h("b", null, label), h("small", null, sub))); };
  // Watch and listen
  const watch = WATCH.filter(([id]) => byId.has(id)).map(([id, line]) => { const [, label, , ic, path, , tone] = byId.get(id); return h("a", { class: "hm-wc", href: path, "data-link": "", style: { "--c": tone }, onclick: () => noteAppUse(id) }, h("span", { class: "hm-wi" }, icon(ic)), h("b", null, label), h("small", null, line)); });
  const tries = TRY.filter(([id]) => byId.has(id)).map(([id, label]) => { const [, , , ic, path] = byId.get(id); return h("a", { class: "chip hm-try", href: path, "data-link": "", onclick: () => noteAppUse(id) }, icon(ic), label); });
  // Every tool and feature, by category, with search
  const find = h("input", { class: "input hm-find", type: "search", placeholder: `Search ${all.length} tools and features`, "aria-label": "Search tools and features", autocomplete: "off" });
  const feat = h("div", { class: "hm-feat" });
  const drawFeat = () => {
    const t = find.value.trim().toLowerCase();
    if (t) { const hits = all.filter((a) => `${a[1]} ${a[2]} ${FIND_BY[a[0]] || ""}`.toLowerCase().includes(t)); feat.replaceChildren(hits.length ? h("div", { class: "ap-grid" }, hits.map(tile)) : h("p", { class: "muted" }, `Nothing called “${find.value}”. `, h("a", { href: `/chat?q=${encodeURIComponent(find.value)}`, "data-link": "" }, "Ask Simrah instead"))); return; }
    feat.replaceChildren(...groups.map(([title, sub, items]) => h("section", { class: "hm-cat" }, h("div", { class: "hm-cath" }, h("h4", null, title), h("small", { class: "muted" }, sub)), h("div", { class: "ap-grid" }, items.map(tile)))));
  };
  find.addEventListener("input", drawFeat); drawFeat();
  main.replaceChildren(h("div", { class: "hm" },
    h("section", { class: "hm-hero" }, portrait({ size: 64 }), h("div", null, h("h1", null, hello), h("p", null, "What would you like to do today?")),
      h("div", { class: "hm-askbox" }, ask, h("button", { class: "hm-go", type: "button", "aria-label": "Ask Simrah", onclick: sendAsk }, icon("send"))),
      tries.length ? h("div", { class: "hm-tries" }, tries) : null),
    watch.length ? h("section", { class: "hm-sec" }, h("div", { class: "ap-sh" }, h("h3", null, "Watch and listen"), h("a", { href: "/player", "data-link": "", class: "small" }, "Open the player")), h("div", { class: "hm-watch" }, watch)) : null,
    quick.length ? h("section", { class: "hm-sec" }, h("div", { class: "ap-sh" }, h("h3", null, "Your tools"), h("a", { href: "/apps", "data-link": "", class: "small" }, "All apps")),
      h("div", { class: "hm-quick" }, quick.map(([id, label, , ic, path, , tone]) => h("a", { href: path, "data-link": "", class: "hm-q", onclick: () => noteAppUse(id) }, h("span", { class: "ap-ic", style: { "--c": tone } }, icon(ic)), h("small", null, label))))) : null,
    recent,
    h("section", { class: "hm-sec" }, h("div", { class: "ap-sh" }, h("h3", null, "Everything Simrah can do"), h("small", { class: "muted" }, `${all.length} tools · ${groups.length} categories`)), find, feat)));
  // what you were working on (all from this phone)
  const items = [];
  try { const d = await new Promise((res, rej) => { const r = indexedDB.open(`simrah-chat-${state.user?.id || "guest"}`, 1); r.onupgradeneeded = () => r.result.createObjectStore("convos", { keyPath: "id" }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); const list = await new Promise((res) => { const q = d.transaction("convos").objectStore("convos").getAll(); q.onsuccess = () => res(q.result); q.onerror = () => res([]); }); for (const c of list) items.push({ at: c.updated, ic: "chat", t: c.title, s: "Chat", href: `/chat/${c.id}` }); } catch { /* none */ }
  try { const { docStore } = await import("../docs/store.js"); for (const d of await docStore(state.user?.id || "guest").list()) items.push({ at: d.updated, ic: "scan", t: d.title, s: `Document · ${d.pages.length} page${d.pages.length === 1 ? "" : "s"}`, href: `/docs/${d.id}` }); } catch { /* none */ }
  try { const { listOffice } = await import("../docs/office.js"); for (const f of await listOffice()) items.push({ at: f.updated, ic: f.kind === "sheet" ? "calc" : f.kind === "slides" ? "layers" : "paper", t: f.title, s: f.kind === "sheet" ? "Spreadsheet" : f.kind === "slides" ? "Presentation" : "Document", href: `/docs/${f.kind}?f=${f.id}` }); } catch { /* none */ }
  items.sort((a, b) => b.at - a.at);
  recent.replaceChildren(items.length ? h("section", { class: "hm-sec" }, h("h3", null, "Pick up where you left off"), h("div", { class: "hm-list" }, items.slice(0, 6).map((x) => h("a", { class: "hm-item", href: x.href, "data-link": "" }, h("span", { class: "hm-iic" }, icon(x.ic)), h("span", { class: "grow" }, h("b", null, x.t), h("small", null, `${x.s} · ${new Date(x.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`)), icon("next"))))) : h("section", { class: "hm-sec hm-tip" }, icon("bulb"), h("span", null, h("b", null, "Tip: "), "type what you need into the box above, like ", h("i", null, "“compress my passport photo to 50 KB”"), " or ", h("i", null, "“draft a letter to my landlord”"), ", and Simrah does it.")));
}
