// v2.92 My Faith: the home for Christians. This file has the hub and what its pages share: the tabs, the day's data, the
// stained glass that takes the colour of the church season, verse text, listening and sharing.
import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, scene, sceneFor, toast, skeleton } from "../ui.js";
import { say, stop as stopVoice } from "../voice.js";
import { refPath, parseRef, refText } from "../faith/books.js";

export const css = () => { if (!document.getElementById("faith-style")) document.head.append(h("link", { id: "faith-style", rel: "stylesheet", href: "/css/faith.css?v=2.93.1" })); };
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const nice = (d, o = { day: "numeric", month: "long" }) => new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", o);
const KEY = () => `simrah-faith-${state.user?.id || "guest"}`;
let hubData = null;
/** The hub's data: at once from the last visit when asked, then fresh. */
export const faithData = async () => { const d = await api.get(`/api/faith?day=${today()}`, { quiet: true }); hubData = d; try { localStorage.setItem(KEY(), JSON.stringify(d)); } catch { /* full */ } return d; };
export const lastData = () => { if (hubData) return hubData; try { return JSON.parse(localStorage.getItem(KEY()) || "null"); } catch { return null; } };
let own = null; // settings chosen before the hub was ever opened, as from a shared link to a chapter
export const mySettings = () => lastData()?.settings || own || { version: "kjv", tradition: "" };
export const setLocal = (patch) => { const d = lastData(); if (!d && patch.settings) own = patch.settings; if (d) { hubData = { ...d, ...patch }; try { localStorage.setItem(KEY(), JSON.stringify(hubData)); } catch { /* full */ } } };
/** Marks something done today; kept quietly for later when there is no signal. */
const WAIT = () => `${KEY()}-wait`;
export async function logDay(patch) {
  const b = { day: today(), ...patch }; const d = lastData(); if (d?.today) setLocal({ today: { ...d.today, ...patch } });
  try { const r = await api.post("/api/faith/day", b, { quiet: true, noOffline: true }); setLocal({ today: r.today, streak: r.streak }); return r; }
  catch { try { localStorage.setItem(WAIT(), JSON.stringify([...JSON.parse(localStorage.getItem(WAIT()) || "[]"), b].slice(-40))); } catch { /* full */ } return null; }
}
async function sendWaiting() { let l = []; try { l = JSON.parse(localStorage.getItem(WAIT()) || "[]"); } catch { return; } if (!l.length || !navigator.onLine) return; localStorage.removeItem(WAIT()); for (const b of l) await api.post("/api/faith/day", b, { quiet: true, noOffline: true }).catch(() => {}); }

export const SEASONS = { advent: ["Advent", "Waiting for the King"], christmas: ["Christmas", "God is with us"], lent: ["Lent", "Turning back to God"], holyweek: ["Holy Week", "The road to the cross"], easter: ["Easter", "He is risen"], ordinary: ["Today with God", "Grace for an ordinary day"] };
const NS = "http://www.w3.org/2000/svg";
const svg = (tag, at, ...kids) => { const el = document.createElementNS(NS, tag); for (const k in at) el.setAttribute(k, at[k]); el.append(...kids); return el; };
/** A round window: twelve petals and a centre, coloured by the season in the style sheet (g1 to g4). */
export function glass() {
  const g = svg("svg", { viewBox: "-100 -100 200 200", class: "fa-glass", "aria-hidden": "true" }), at = (r, a) => `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`, n = 12;
  for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI, b = ((i + 1) / n) * 2 * Math.PI, m = (a + b) / 2;
    g.append(svg("path", { class: `g${(i % 4) + 1}`, d: `M${at(30, a)} L${at(66, a)} Q${at(88, m)} ${at(66, b)} L${at(30, b)} Q${at(38, m)} ${at(30, a)}Z` }), svg("circle", { class: `g${((i + 2) % 4) + 1}`, cx: (86 * Math.cos(a)).toFixed(1), cy: (86 * Math.sin(a)).toFixed(1), r: 9 })); }
  g.append(svg("circle", { class: "g1", r: 26 }), svg("path", { class: "gc", d: "M-4-18h8v12h11v8H4v18h-8V2h-11v-8h11z" })); return g;
}

const TABS = [["/faith", "Today", "sun"], ["/faith/bible", "Bible", "book"], ["/faith/pray", "Pray", "pray"], ["/faith/learn", "Learn", "cap"], ["/faith/together", "Together", "group"]];
export const tabs = (at) => h("nav", { class: "fa-tabs", "aria-label": "My Faith" }, TABS.map(([href, t, ic]) => h("a", { href, "data-link": "", class: href === at ? "on" : "", "aria-current": href === at ? "page" : null }, icon(ic), t)));
/** Sets a page up; returns main emptied of its last class. */
export function page(ctx, title, back = "/faith", cls = "") { css(); ctx.setTitle(title, back); ctx.main.className = `main fa-main ${cls}`; ctx.onCleanup?.(() => stopVoice()); return ctx.main; }
export const loading = (t) => !t ? skeleton("page") : h("div", { class: "fa-load", role: "status" }, scene(sceneFor(t), { size: 200 }), h("p", null, t));
export const trouble = (e, again) => h("div", { class: "fa-card fa-empty" }, icon("cloud"), h("p", null, e?.message || "This couldn't be opened."), again ? h("button", { class: "btn soft", type: "button", onclick: again }, "Try again") : null);
export const btn = (label, ic, onclick, cls = "soft") => h("button", { class: `btn ${cls}`, type: "button", onclick }, ic ? icon(ic) : null, label);
export const link = (href, label, ic, cls = "btn soft") => h("a", { class: cls, href, "data-link": "" }, ic ? icon(ic) : null, label);
/** A big tappable row: icon, title, line below. */
export const row = (href, ic, title, sub, extra = null) => h(href ? "a" : "div", { class: "fa-row", href: href || null, "data-link": href ? "" : null }, h("span", { class: "fa-ic" }, icon(ic)), h("span", { class: "grow" }, h("b", null, title), sub ? h("small", null, sub) : null), extra || (href ? icon("next", "fa-go") : null));
/** Runs a button's work with the button held, and says what went wrong. */
export const busy = async (b, fn) => { b.disabled = true; try { return await fn(); } catch (e) { toast(e.message || "That didn't work. Please try again."); } finally { b.disabled = false; } };

export const refLink = (ref) => { const r = parseRef(ref); return h("a", { class: "fa-ref", href: r ? refPath(r) : "/faith/bible", "data-link": "" }, r ? refText(r) : ref); };
/** A verse as a card: its words, its reference (opens the chapter), and listen / share. */
export function verseCard(v, { tools = true, cls = "" } = {}) {
  if (!v) return null;
  return h("figure", { class: `fa-verse ${cls}` }, h("blockquote", null, v.text), h("figcaption", null, refLink(v.ref), tools ? h("span", { class: "fa-tools" }, listenButton(() => `${v.text} ${spoken(v.ref)}`), h("button", { class: "icon-btn", type: "button", "aria-label": `Share ${v.ref}`, onclick: () => shareVerse(v) }, icon("share"))) : null));
}
/** "Psalm 23:1-3" as it is said: "Psalm 23, verse 1 to 3". */
export const spoken = (ref) => String(ref).replace(/^1 /, "First ").replace(/^2 /, "Second ").replace(/^3 /, "Third ").replace(/(\d+):(\d+)-(\d+)/, "chapter $1, verses $2 to $3").replace(/(\d+):(\d+)/, "chapter $1, verse $2").replace(/^Psalm chapter/, "Psalm");
let speaking = null;
export function listenButton(text, label = "") {
  const ic = () => b.replaceChildren(icon(speaking === b ? "stop" : "speaker"), ...(label ? [speaking === b ? "Stop" : label] : []));
  const b = h("button", { class: label ? "btn soft" : "icon-btn", type: "button", "aria-label": label || "Listen", onclick: async () => {
    const was = speaking; stopVoice(); if (was) { speaking = null; was.draw?.(); } if (was === b) return;
    speaking = b; ic(); const r = await say(typeof text === "function" ? text() : text, { rate: 0.95 }).catch(() => null); if (speaking === b) { speaking = null; ic(); if (r === null) toast("Simrah's voice isn't available just now. Try again in a moment."); }
  } }); b.draw = ic; ic(); return b;
}
export async function copyText(t, done = "Copied") { try { await navigator.clipboard.writeText(t); toast(done); } catch { toast("Copying isn't allowed here."); } }
/** A verse as a picture in the season's colours, or as text. */
export async function shareVerse(v, kicker = "") {
  const [{ openShare }, art] = await Promise.all([import("../shareHub.js"), import("../deen/canvasArt.js")]); await art.loadFonts();
  const c = document.createElement("canvas"), W = 1080, H = 1350, x = c.getContext("2d"); c.width = W; c.height = H;
  const tone = { advent: ["#2b1a55", "#5b3aa0"], lent: ["#2b1a55", "#6b2f73"], holyweek: ["#3a0d1c", "#8f1f3a"], christmas: ["#3b2a08", "#a87a1c"], easter: ["#3b2a08", "#b98a24"], ordinary: ["#0c2f2a", "#1c6b57"] }[lastData()?.season || "ordinary"];
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, tone[0]); g.addColorStop(1, tone[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const cols = ["#f4c95d", "#ffffff", "#e77f67", "#7fb7e6"]; // the window, faint behind the words
  x.save(); x.translate(W * 0.86, 210); for (let i = 0; i < 12; i++) { x.save(); x.rotate((i / 12) * 2 * Math.PI); x.globalAlpha = 0.2; x.fillStyle = cols[i % 4]; x.beginPath(); x.moveTo(110, -26); x.lineTo(250, -62); x.quadraticCurveTo(330, 0, 250, 62); x.lineTo(110, 26); x.quadraticCurveTo(140, 0, 110, -26); x.fill(); x.restore(); } x.restore();
  x.fillStyle = "#f4c95d"; x.font = `700 28px ${art.SANS}`; x.fillText((kicker || SEASONS[lastData()?.season]?.[0] || "The Bible").toUpperCase(), 90, 130);
  let size = 78, lines; for (; size > 30; size -= 3) { x.font = `400 ${size}px ${art.SERIF}`; lines = art.wrap(x, `“${v.text}”`, W - 180); if (lines.length * size * 1.36 < 860) break; }
  x.fillStyle = "#fff"; const top = 250 + Math.max(0, (860 - lines.length * size * 1.36) / 2) + size; lines.forEach((l, i) => x.fillText(typeof l === "string" ? l : l.text, 90, top + i * size * 1.36));
  x.fillStyle = "#f4c95d"; x.font = `700 44px ${art.SANS}`; x.fillText(v.ref, 90, H - 120); x.fillStyle = "#ffffffb3"; x.font = `400 26px ${art.SANS}`; x.fillText(`${state.config?.appName || "Simrah"} · My Faith`, 90, H - 72);
  return openShare({ title: v.ref, text: `“${v.text}”\n${v.ref}`, picture: { canvas: c, file: `${v.ref.replace(/[^\w]+/g, "-")}.png` } });
}

/* ---------- Today ---------- */
export async function faithHub(ctx) {
  const main = page(ctx, "My Faith", "/"), had = lastData(); sendWaiting().catch(() => {});
  if (had?.day === today()) draw(main, had); else main.replaceChildren(loading("Opening today's reading…"));
  try { const d = await faithData(); if (main.isConnected && location.pathname === "/faith") { draw(main, d); if (!d.settings.setup) welcome(main, d); } }
  catch (e) { if (had?.day !== today() && main.isConnected) main.replaceChildren(...(e.status === 403 ? [h("div", { class: "fa-card fa-empty" }, icon("cross"), h("p", null, e.message), link("/me", "Open my profile", "user"))] : [tabs("/faith"), trouble(e, () => faithHub(ctx))])); }
}
function welcome(main, d) {
  let version = d.settings.version; const t = h("select", { class: "input", "aria-label": "Your church" }, d.traditions.map(([v, n]) => h("option", { value: v, selected: v === d.settings.tradition }, n)));
  const seg = h("div", { class: "fa-pick" }, [["kjv", "King James", "The classic words of 1611"], ["web", "World English", "Plain, present-day words"]].map(([v, n, s]) => { const b = h("button", { type: "button", "aria-pressed": String(v === version), onclick: () => { version = v; [...seg.children].forEach((x) => x.setAttribute("aria-pressed", String(x === b))); } }, h("b", null, n), h("small", null, s)); return b; }));
  const card = h("section", { class: "fa-card fa-welcome" }, h("h2", null, `Welcome, ${String(state.user?.name || "friend").split(" ")[0]}`), h("p", null, "Two quick choices, and this place is yours."), h("b", null, "Which Bible reads best to you?"), seg, h("label", { class: "field" }, h("span", null, "Your church (so answers fit it)"), t),
    btn("Begin", "check", (e) => busy(e.currentTarget, async () => { const r = await api.put("/api/faith/settings", { setup: true, version, tradition: t.value, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }); setLocal({ settings: r.settings }); const n = await faithData(); draw(main, n); scrollTo(0, 0); }), ""));
  main.querySelector(".fa-hero")?.after(card);
}
function draw(main, d) {
  const s = SEASONS[d.season], first = String(state.user?.name || "friend").split(" ")[0], hour = new Date().getHours(), hi = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening", t = d.today || {};
  const steps = [["devotion", "Devotion", d.devotion.title, "#devotion"], ["read", "Read", d.plans[0] && !d.plans[0].finished ? `${d.plans[0].name}, day ${d.plans[0].next + 1}` : "Open your Bible", d.plans[0] && !d.plans[0].finished ? `/faith/plans/${d.plans[0].id}` : lastPlace()], ["pray", "Pray", hour >= 19 ? "A prayer before you sleep" : "Five quiet minutes", hour >= 19 ? "/faith/pray?need=night" : "/faith/pray/time"]];
  const due = Object.values(d.memory).filter((m) => m.due <= Math.floor(Date.parse(`${today()}T00:00:00Z`) / 864e5)).length;
  main.replaceChildren(tabs("/faith"),
    h("section", { class: `fa-hero s-${d.season}` }, glass(), h("p", { class: "fa-season" }, h("b", null, s[0]), ` ${s[1]}`), h("h1", null, `${hi}, ${first}`), verseCard(d.verse, { cls: "light" }),
      h("div", { class: "fa-week", role: "img", "aria-label": `${d.streak} days in a row` }, d.week.map((w) => h("i", { class: w.read || w.pray || w.devotion || w.learn ? "on" : "" }, new Date(`${w.day}T12:00:00`).toLocaleDateString("en-GB", { weekday: "narrow" }))), h("span", null, d.streak ? `${d.streak} day${d.streak === 1 ? "" : "s"} in a row` : "Begin today"))),
    h("ol", { class: "fa-steps" }, steps.map(([k, n, sub, href]) => h("li", null, h("a", { href, "data-link": href.startsWith("#") ? null : "", class: t[k] ? "done" : "", onclick: href.startsWith("#") ? (e) => { e.preventDefault(); document.getElementById("devotion")?.scrollIntoView({ behavior: "smooth" }); } : null }, h("i", null, t[k] ? icon("check") : null), h("span", null, h("b", null, n), h("small", null, sub)))))),
    devotion(d),
    d.next.length && d.next[0].days <= 40 ? row("/faith/calendar", "calendar", d.next[0].name, d.next[0].days ? `In ${d.next[0].days} day${d.next[0].days === 1 ? "" : "s"}, ${nice(d.next[0].date, { weekday: "long", day: "numeric", month: "long" })}` : "Today") : null,
    due ? row("/faith/memory", "brain", `${due} memory verse${due === 1 ? "" : "s"} to review`, "It takes about a minute") : null,
    d.groups.some((g) => g.open) ? row("/faith/together", "heart", "People are asking for prayer", d.groups.filter((g) => g.open).map((g) => `${g.name}: ${g.open}`).join(" · ")) : null,
    h("h2", { class: "fa-h" }, "Explore"),
    h("div", { class: "fa-grid" }, [["/faith/ask", "chat", "Ask Simrah", "Any question about faith"], ["/faith/study", "pencil", "Study maker", "Sermon, cell group, children"], ["/faith/plans", "flag", "Reading plans", "A year, a month or a week"], ["/faith/hymns", "music", "Hymns", "Old songs, full of truth"], ["/faith/play", "puzzle", "Bible games", "Quiz, order, who said it"], ["/faith/people", "user", "People of the Bible", "Their stories, our lessons"], ["/faith/memory", "brain", "Memory verses", "Hide the word in your heart"], ["/faith/timeline", "map", "The big story", "Genesis to Revelation"], ["/faith/notes", "paper", "Sermon notes", "Keep what you hear"], ["/faith/giving", "coins", "Giving", "Plan what you give"], ["/faith/calendar", "calendar", "Church calendar", "Easter, Lent, Advent"], ["/faith/settings", "sliders", "Settings", "Bible, church, reminders"]].map(([href, ic, a, b]) => h("a", { href, "data-link": "" }, h("span", { class: "fa-ic" }, icon(ic)), h("b", null, a), h("small", null, b)))));
}
export const lastPlace = () => { try { return localStorage.getItem(`${KEY()}-place`) || "/faith/bible"; } catch { return "/faith/bible"; } };
export const keepPlace = (p) => { try { localStorage.setItem(`${KEY()}-place`, p); } catch { /* full */ } };
function devotion(d) {
  const v = d.devotion, done = h("button", { class: `btn ${d.today.devotion ? "soft" : ""}`, type: "button", onclick: async () => { await logDay({ devotion: true }); done.className = "btn soft"; done.replaceChildren(icon("check"), "Read today"); document.querySelector(".fa-steps a")?.classList.add("done"); document.querySelector(".fa-steps a i")?.replaceChildren(icon("check")); } }, icon("check"), d.today.devotion ? "Read today" : "I've read it");
  return h("section", { class: "fa-card fa-dev", id: "devotion" }, h("p", { class: "fa-kick" }, `Devotion for ${nice(d.day)}`), h("h2", null, v.title), v.text ? verseCard({ ref: v.ref, text: v.text }, { tools: false }) : null, ...String(v.thought).split(/\n\n+/).map((p) => h("p", null, p)),
    h("div", { class: "fa-prayer" }, h("b", null, "Pray"), h("p", null, v.prayer)), v.act ? h("p", { class: "fa-act" }, h("b", null, "Do today: "), v.act) : null,
    h("div", { class: "fa-btns" }, done, listenButton(() => `${v.title}. ${v.text || ""} ${v.thought} Let us pray. ${v.prayer}`, "Listen"), btn("Share", "share", () => import("../shareHub.js").then((m) => m.shareTextHub(v.title, `${v.title}\n\n“${v.text}”\n${v.ref}\n\n${v.thought}\n\nPrayer: ${v.prayer}`)))));
}
