import { h, icon, toast } from "../ui.js";
import { go } from "../main.js";

const KEY = "simrah.simbrowse.v1";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { history: [], saved: [] }; } catch { return { history: [], saved: [] }; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { toast("SIMBROWSE could not save on this device."); } };
function target(raw) {
  const s = String(raw || "").trim();
  if (!s) throw new Error("Enter a web address or search words.");
  if (/^(javascript|data|file):/i.test(s)) throw new Error("Use a secure web address (https://) or search words.");
  if (/^https?:\/\//i.test(s)) { const u = new URL(s); if (!u.hostname || u.username || u.password) throw new Error("That address is not valid."); return u.href; }
  if (/^[\w.-]+\.[a-z]{2,}(?::\d+)?(?:\/|$)/i.test(s)) return `https://${s}`;
  return (ENGINES[read().engine] || ENGINES.Google) + encodeURIComponent(s);
}
const ENGINES = { Google: "https://www.google.com/search?q=", Bing: "https://www.bing.com/search?q=", DuckDuckGo: "https://duckduckgo.com/?q=" };

// Sums typed in the address bar are answered on the spot. Only numbers and + - * / ( ) . % are read; nothing is run as code.
export function sum(raw) {
  const s = String(raw || "").replace(/[×x]/g, "*").replace(/÷/g, "/").replace(/,|\s/g, "");
  if (s.length > 80 || !/^[\d+\-*/().%]+$/.test(s) || !/\d[+\-*/%]/.test(s)) return null;
  const t = s.match(/\d*\.?\d+|[+\-*/()%]/g) || []; let i = 0;
  const atom = () => { if (t[i] === "-") { i++; return -atom(); } let v; if (t[i] === "(") { i++; v = add(); if (t[i++] !== ")") throw 0; } else { v = Number(t[i++]); } if (t[i] === "%") { i++; v /= 100; } return v; };
  const mul = () => { let v = atom(); while (t[i] === "*" || t[i] === "/") v = t[i++] === "*" ? v * atom() : v / atom(); return v; };
  const add = () => { let v = mul(); while (t[i] === "+" || t[i] === "-") v = t[i++] === "+" ? v + mul() : v - mul(); return v; };
  try { const v = add(); return i === t.length && Number.isFinite(v) ? Number(v.toPrecision(12)) : null; } catch { return null; }
}

export async function simBrowse({ main, setTitle, query }) {
  setTitle("SIMBROWSE", "/apps");
  if (!document.getElementById("simbrowse-style")) document.head.append(h("link", { id: "simbrowse-style", rel: "stylesheet", href: "/css/simbrowse.css?v=2" }));
  main.className = "main sb-main";
  let db = read(), current = "", tab = "web";
  const address = h("input", { class: "input sb-address", type: "text", inputmode: "url", placeholder: "Search or enter a web address", "aria-label": "Search or enter a web address", enterkeyhint: "go", autocomplete: "off" });
  const frame = h("iframe", { class: "sb-frame", title: "SIMBROWSE web page", referrerpolicy: "strict-origin-when-cross-origin", sandbox: "allow-forms allow-scripts allow-popups allow-popups-to-escape-sandbox" });
  const message = h("div", { class: "sb-welcome" }, h("span", { class: "sb-orb", "aria-hidden": "true" }, icon("globe")), h("h2", null, `${new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 17 ? "Good afternoon" : "Good evening"}. Where to?`), h("p", null, "Search the web, save useful pages, then bring a link or page question into Simrah AI."), h("div", { class: "sb-shortcuts" }, ...[["chat", "Ask Simrah", "/chat"], ["scan", "SIMDOCS", "/docs"], ["download", "SIMGRAB", "/simgrab"], ["folder", "SIMFILES", "/simfiles"]].map(([ic, label, href]) => h("a", { href, "data-link": "", class: "sb-shortcut" }, icon(ic), label))));
  const loader = h("div", { class: "sb-loader", "aria-hidden": "true", hidden: true });
  const pane = h("div", { class: "sb-content" }, loader, message, frame);
  frame.addEventListener("load", () => (loader.hidden = true));
  const hints = h("div", { class: "sb-hints", role: "listbox", "aria-label": "Suggestions", hidden: true });
  const engine = h("select", { class: "input sb-engine", "aria-label": "Search engine", onchange: () => { db.engine = engine.value; write(db); } }, ...Object.keys(ENGINES).map((k) => h("option", { value: k }, k)));
  engine.value = ENGINES[db.engine] ? db.engine : "Google";
  function suggest() {
    const q = address.value.trim().toLowerCase(), value = sum(q);
    const seen = new Set(), pages = q.length > 1 && value === null ? [...db.saved, ...db.history].filter((x) => x.url.toLowerCase().includes(q) && !seen.has(x.url) && seen.add(x.url)).slice(0, 5) : [];
    hints.replaceChildren(...(value === null ? [] : [h("div", { class: "sb-hint sb-sum" }, h("b", null, `= ${value}`), h("small", null, "Worked out on your device"))]), ...pages.map((x) => h("button", { type: "button", class: "sb-hint", onclick: () => { hints.hidden = true; navigate(x.url); } }, x.url)));
    hints.hidden = !hints.childElementCount;
  }
  address.addEventListener("input", suggest);
  const notice = h("div", { class: "sb-notice", role: "status" }, "Some sites block in-app viewing. Use Open externally to view those pages.");
  const goBtn = h("button", { type: "button", class: "btn sb-go", onclick: () => navigate(address.value) }, icon("search"), "Go");
  function navigate(raw, record = true) {
    let url; try { url = target(raw); } catch (e) { toast(e.message); address.focus(); return; }
    current = url; address.value = url; message.hidden = true; hints.hidden = true; frame.hidden = false; loader.hidden = false; frame.src = url; setTimeout(() => (loader.hidden = true), 8000);
    if (record) { db.history = [{ url, at: Date.now() }, ...db.history.filter((x) => x.url !== url)].slice(0, 40); write(db); }
    renderList();
  }
  address.addEventListener("keydown", (e) => { if (e.key === "Enter") navigate(address.value); });
  const button = (ic, label, fn, cls = "") => h("button", { type: "button", class: `btn soft small ${cls}`, title: label, "aria-label": label, onclick: fn }, icon(ic));
  const urlActions = h("div", { class: "sb-actions" }, button("back", "Back", () => { try { frame.contentWindow.history.back(); } catch {} }), button("next", "Forward", () => { try { frame.contentWindow.history.forward(); } catch {} }), button("refresh", "Reload", () => { if (current) frame.src = current; }), button("star", "Save page", () => { if (!current) return toast("Open a page first."); if (!db.saved.some((x) => x.url === current)) db.saved.unshift({ url: current, at: Date.now() }); write(db); renderList(); toast("Saved in SIMBROWSE."); }), button("share", "Ask Simrah about this link", () => { if (!current) return toast("Open a page first."); go(`/chat?q=${encodeURIComponent(`Help me understand this page: ${current}`)}`); }), button("external", "Open externally", () => { if (current) window.open(current, "_blank", "noopener,noreferrer"); }, "sb-external"));
  const lists = h("div", { class: "sb-list" });
  function renderList() {
    lists.replaceChildren(...(tab === "saved" ? db.saved : db.history).map((x) => h("button", { type: "button", class: "sb-row", onclick: () => navigate(x.url, false) }, h("span", null, h("b", null, (() => { try { return new URL(x.url).hostname; } catch { return x.url; } })()), h("small", null, x.url)), button("x", "Remove", (e) => { e.stopPropagation(); db[tab].splice(db[tab].indexOf(x), 1); write(db); renderList(); }))));
    if (!(tab === "saved" ? db.saved : db.history).length) lists.append(h("p", { class: "small muted" }, tab === "saved" ? "Saved pages appear here." : "Your recent pages appear here."));
  }
  const side = h("aside", { class: "sb-side" }, h("div", { class: "sb-tabs" }, ...[["web", "Recent"], ["saved", "Saved"]].map(([k, label]) => h("button", { type: "button", class: k === tab ? "on" : "", onclick: () => { tab = k; [...side.querySelectorAll(".sb-tabs button")].forEach((b) => b.classList.toggle("on", b.textContent === label)); renderList(); } }, label))), lists);
  main.replaceChildren(h("header", { class: "sb-head" }, h("div", null, h("p", { class: "sb-kicker" }, "SIMRAH BROWSER"), h("h1", null, "SIMBROWSE"), h("p", { class: "muted small" }, "Search, read and carry useful links into your Simrah apps.")), h("button", { type: "button", class: "btn soft small", onclick: () => go("/chat") }, icon("sparkle"), "Simrah AI")),
    h("form", { class: "sb-bar", onsubmit: (e) => { e.preventDefault(); navigate(address.value); } }, address, engine, goBtn), hints, urlActions,
    h("div", { class: "sb-layout" }, side, h("section", { class: "sb-view" }, pane, notice)));
  renderList();
  const initial = query?.get?.("url"); if (initial) navigate(initial);
}
