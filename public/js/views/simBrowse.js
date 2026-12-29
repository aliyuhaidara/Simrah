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
  return `https://www.google.com/search?q=${encodeURIComponent(s)}`;
}

export async function simBrowse({ main, setTitle, query }) {
  setTitle("SIMBROWSE", "/apps");
  if (!document.getElementById("simbrowse-style")) document.head.append(h("link", { id: "simbrowse-style", rel: "stylesheet", href: "/css/simbrowse.css?v=1" }));
  main.className = "main sb-main";
  let db = read(), current = "", tab = "web";
  const address = h("input", { class: "input sb-address", type: "url", placeholder: "Search or enter a web address", "aria-label": "Search or enter a web address", enterkeyhint: "go", autocomplete: "off" });
  const frame = h("iframe", { class: "sb-frame", title: "SIMBROWSE web page", referrerpolicy: "strict-origin-when-cross-origin", sandbox: "allow-forms allow-scripts allow-popups allow-popups-to-escape-sandbox" });
  const message = h("div", { class: "sb-welcome" }, h("span", { class: "sb-mark" }, icon("globe")), h("h2", null, "A lighter way to browse"), h("p", null, "Search the web, save useful pages, then bring a link or page question into Simrah AI."), h("div", { class: "sb-shortcuts" }, ...[["chat", "Ask Simrah", "/chat"], ["scan", "SIMDOCS", "/docs"], ["download", "SIMGRAB", "/simgrab"], ["folder", "SIMFILES", "/simfiles"]].map(([ic, label, href]) => h("a", { href, "data-link": "", class: "sb-shortcut" }, icon(ic), label))));
  const pane = h("div", { class: "sb-content" }, message, frame);
  const notice = h("div", { class: "sb-notice", role: "status" }, "Some sites block in-app viewing. Use Open externally to view those pages.");
  const goBtn = h("button", { type: "button", class: "btn sb-go", onclick: () => navigate(address.value) }, icon("search"), "Go");
  function navigate(raw, record = true) {
    let url; try { url = target(raw); } catch (e) { toast(e.message); address.focus(); return; }
    current = url; address.value = url; message.hidden = true; frame.hidden = false; frame.src = url;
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
    h("form", { class: "sb-bar", onsubmit: (e) => { e.preventDefault(); navigate(address.value); } }, address, goBtn), urlActions,
    h("div", { class: "sb-layout" }, side, h("section", { class: "sb-view" }, pane, notice)));
  renderList();
  const initial = query?.get?.("url"); if (initial) navigate(initial);
}
