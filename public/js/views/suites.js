// v3.0 Insight Studio (/insight) and Audit House (/audit, /audit/<page>), and v3.4 Office Desk (/office, /office/<page>), the
// applications by Haidar IT Solutions, inside Simrah. Each of their pages is shown whole under Simrah's own bar; public/suite/apps/simrah.js on that page talks to
// window.simrahSuite here. They read and calculate on the phone, so after the first visit they open with no connection.
import { api } from "../api.js";
import { calm } from "../craft.js";
import { go, state } from "../main.js";
import { liveBadge } from "../poweredBy.js";
import { still } from "../scenes.js";
import { confirmDialog, h, icon, scene, sheet, toast } from "../ui.js";

const APPS = {
  insight: { name: "Insight Studio", start: "/insight", first: "insight-studio", icon: "chart" },
  audit: { name: "Audit House", start: "/audit", first: "audit", icon: "clipboard" },
  office: { name: "Office Desk", start: "/office", first: "office-desk", icon: "briefcase" },
};
const BOTH = ["oversight", "file-connect", "fileguard", "connect", "guide"];
const PAGES = {
  audit: new Set(["audit-insight", "practice", "auditor", "evidence", "ledgercore", "control-center", "cashahead", "datalab", "taxaudit", ...BOTH]),
  office: new Set(["tasks", "documents", "letters", "office", "people", "paycheck", "talk", "meet", ...BOTH]),
};

/** /audit/practice#today → { app: "audit", page: "practice", src: "/suite/apps/practice.html#today" }; null for any other address. */
export function placeOf(path) {
  const m = /^\/(insight|audit|office)(?:\/([\w-]+))?\/?(\?[^#]*)?(#.*)?$/.exec(path);
  if (!m || (m[1] === "insight" && m[2])) return null;
  const page = m[2] || APPS[m[1]].first;
  if (m[2] && !PAGES[m[1]].has(page)) return null;
  return { app: m[1], page, src: `/suite/apps/${page}.html${m[3] || ""}${m[4] || ""}` };
}
const here = () => location.pathname + location.search + location.hash;

const word = () => (/^\/office\b/.test(location.pathname) ? "office" : "practice"); // the same people and the same shared work, by the name each application uses
let live = null; // the application on screen
let gift = null; // a file on its way from another part of Simrah

/** Opens a spreadsheet from anywhere in Simrah in Insight Studio. */
export function openInInsight(file) { gift = file; go("/insight#import"); }

export async function suite({ main, onCleanup }) {
  style();
  let at = placeOf(here()); if (!at) { go("/audit", { replace: true }); return; }
  const A = APPS[at.app];
  document.title = `${A.name} · ${state.config?.appName || "Simrah"}`;
  main.className = "main suite";
  const title = h("b", null, A.name), note = h("small", null, "Haidar IT Solutions");
  const back = h("button", { class: "icon-btn", type: "button", "aria-label": "Back", onclick: () => (atStart() ? go("/apps") : host.open(A.start)) }, icon("back"));
  const line = h("span", { class: "suite-line" });
  const bell = (i, name, n, to) => h("button", { class: "icon-btn", type: "button", "aria-label": n ? `${name}, ${n} new` : name, title: name, onclick: () => host.open(to) }, icon(i), n ? h("b", null, n > 99 ? "99+" : String(n)) : null);
  const bar = h("header", { class: "suite-bar" }, back,
    h("button", { class: "suite-name", type: "button", title: `${A.name}: start page`, onclick: () => host.open(A.start) }, h("img", { src: "/suite/assets/favicon.png", width: 34, height: 34, alt: "" }), h("span", null, title, note)),
    line,
    h("button", { class: "icon-btn", type: "button", "aria-label": `Your ${word()}`, title: `Your ${word()}: name, logo and colleagues`, onclick: practiceSheet }, icon("group")),
    h("button", { class: "icon-btn suite-all", type: "button", "aria-label": "All applications", title: "All applications", onclick: () => go("/apps") }, icon("apps")));
  const wait = h("div", { class: "suite-wait", role: "status" }, h("img", { src: "/suite/assets/favicon.png", width: 72, height: 72, alt: "" }), h("b", null, A.name), h("i", { class: "suite-run" }), h("span", null, "Opening"));
  const stage = h("div", { class: "suite-stage" }, wait);
  main.replaceChildren(bar, stage);
  document.body.classList.add("suite-on");

  const atStart = () => location.pathname.replace(/\/$/, "") === A.start && (at.app !== "insight" || /^#?(import)?$/.test(location.hash));
  if (navigator.onLine === false && !(await caches.match(at.src.split(/[?#]/)[0]).catch(() => null))) {
    stage.replaceChildren(h("div", { class: "empty" }, scene("offline"), h("h3", null, "You're offline"), h("p", { class: "muted" }, `Open ${A.name} once with a connection. After that it works without one.`)));
    onCleanup(() => document.body.classList.remove("suite-on"));
    return;
  }

  const frame = h("iframe", { class: "suite-frame", title: A.name, allow: "camera; microphone; fullscreen; clipboard-write; display-capture" });
  const show = (path) => { // the frame's address is replaced, never pushed, so the phone's Back button has one history to walk
    const next = placeOf(path), w = frame.contentWindow; if (!next) return;
    at = next;
    let now = ""; try { now = w.location.pathname + w.location.search + w.location.hash; } catch { /* still opening */ }
    if (now === next.src) return;
    if (now.split("#")[0] !== next.src.split("#")[0]) stage.classList.add("is-turning");
    w.location.replace(next.src);
  };
  const host = {
    app: at.app, uid: String(state.user?.id || "guest"),
    dark: () => document.documentElement.dataset.theme === "dark", calm,
    /** The pages show Simrah's own moving badge and scenes (see scenes.js in public/suite/apps). */
    still, badge: (dark, at) => liveBadge({ dark, still: at }),
    /** The router asks first: moving inside the same application keeps the frame. */
    take(url) { const p = placeOf(url.pathname + url.search + url.hash); if (!p || p.app !== at.app || !frame.isConnected) return false; show(url.pathname + url.search + url.hash); return true; },
    open(path) { if (path === here()) return; go(path); },
    leave(path) { go(path); },
    /** The page says where it is now (its own tabs change the part after #). */
    at(path, name) {
      const p = placeOf(path); if (!p) return; at = p;
      if (path !== here()) history.replaceState(history.state, "", path);
      const t = String(name || "").replace(/^\(\d+\) /, "").split(/ \| |, Insight Studio/)[0].trim();
      note.textContent = t && t !== A.name ? t : "Haidar IT Solutions";
      document.title = `${t && t !== A.name ? `${t} · ` : ""}${A.name}`;
    },
    ready() { stage.classList.remove("is-turning"); stage.classList.add("is-open"); setTimeout(() => wait.remove(), 400); },
    covered(on) { bar.classList.toggle("under", on); },
    gift() { const f = gift; gift = null; return f; },
    saved(name, blob) { savedNote(name, blob); },
    trouble(page, message, where) { console.warn(`[${page}]`, message, where); },
    practice: practiceSheet,
    /** v3.4 new messages and notices of the office, as the page last heard from the server. */
    counts(p) { line.replaceChildren(...(p.on ? [bell("chat", "Messages", p.msgs, "/office/talk#chats"), bell("bell", "Notifications", p.alerts, "/office/talk#alerts")] : [])); },
    /** A meeting takes the whole screen. On a computer it gets a tab of its own, so the work stays open beside it. */
    meeting(m) { const to = `/meeting?m=${encodeURIComponent(m)}`; if (!matchMedia("(min-width: 900px)").matches || !window.open(to, "_blank")) location.href = to; },
  };
  live = window.simrahSuite = host;
  frame.src = at.src;
  stage.prepend(frame);
  const eyes = new MutationObserver(() => { try { frame.contentWindow.simrahLook?.(); } catch { /* between pages */ } });
  eyes.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-lite", "data-mode"] });
  onCleanup(() => { eyes.disconnect(); document.body.classList.remove("suite-on"); if (live === host) { live = null; window.simrahSuite = null; } });
  setTimeout(() => keepOffline(at.app).catch(() => {}), 2500);
}

/* ---------- opening with no connection ---------- */
const BOX = "lwm-suite-v1"; // also read by public/sw.js
/** Saves one application's pages on the phone, only when they changed (about 1 MB, sent compressed). */
async function keepOffline(app) {
  if (!("caches" in window) || navigator.onLine === false) return;
  const list = await (await fetch("/suite/files.json", { cache: "no-cache" })).json(), box = await caches.open(BOX), sign = `/suite/kept-${app}`;
  if ((await (await box.match(sign))?.text()) === list.version) return;
  const want = [...list[app]];
  const have = new Set((await box.keys()).map((r) => { const u = new URL(r.url); return u.pathname + u.search; }));
  let ok = true;
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let f; (f = want.shift());) {
      if (/\?v=/.test(f) && have.has(f)) continue;
      try { const r = await fetch(f, { cache: "no-cache" }); if (!r.ok) throw 0; await box.put(f, new Response(await r.blob(), { headers: { "content-type": r.headers.get("content-type") || "" } })); } catch { ok = false; }
    }
  }));
  if (!ok) return; // tried again the next time it opens
  await box.put(sign, new Response(list.version));
  for (const r of await box.keys()) { const v = new URL(r.url).searchParams.get("v"); if (v && v !== list.version) await box.delete(r); }
}

/* ---------- a file the application made ---------- */
let snack = null;
function savedNote(name, blob) {
  snack?.remove();
  const el = snack = h("div", { class: "suite-saved", role: "status" }, icon("check"), h("span", null, h("b", null, name), h("small", null, "Saved to your downloads")),
    h("button", { type: "button", onclick: async () => { el.remove(); const { putFiles } = await import("../fileInbox.js"); putFiles([{ file: new File([blob], name, { type: blob.type }) }]); go("/open?from=launch"); } }, "Open"));
  document.body.append(el);
  setTimeout(() => el.remove(), 7000);
}

/* ---------- the practice: whose name and logo the documents carry, and who shares the work ---------- */
export function practiceSheet() {
  const w = word();
  sheet(`Your ${w}`, (close) => {
    const body = h("div", { class: "suite-pr" }, h("p", { class: "muted" }, `Reading your ${w}.`));
    const act = async (work, done) => { try { const p = await work(); if (done) toast(done); draw(p); refresh(); } catch (e) { toast(e.message, "bad"); } };
    const refresh = () => { try { document.querySelector(".suite-frame")?.contentWindow.sessionStorage.removeItem("haidar-ai-at"); } catch { /* closed */ } };
    const draw = (p) => {
      let logo = null;
      const f = (label, name, value, extra = {}) => h("label", { class: "suite-f" }, h("span", null, label), h("input", { class: "input", name, value: value || "", ...extra }));
      const pic = h("img", { src: p.logo || "/suite/assets/haidar-badge-256.webp", alt: "", width: 56, height: 56 });
      const pick = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true, onchange: async () => { try { logo = await smallLogo(pick.files[0]); pic.src = logo; } catch { toast("That picture could not be read.", "bad"); } } });
      const form = h("form", { onsubmit: (e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(form)); act(() => api.put("/api/suite/practice", { ...d, ...(logo === null ? {} : { logo }) }), `Saved. New documents carry these details.`); } },
        h("p", { class: "muted small" }, "Reports, letters and working papers carry this name and logo."),
        h("div", { class: "suite-logo" }, pic, h("button", { class: "btn small ghost", type: "button", onclick: () => pick.click() }, p.logo ? "Change logo" : "Add logo"), p.logo ? h("button", { class: "btn small ghost", type: "button", onclick: () => { logo = ""; pic.src = "/suite/assets/haidar-badge-256.webp"; } }, "Remove") : null, pick),
        f(`Name of the ${w}`, "name", p.name, { maxlength: 120, placeholder: "For example, Bello and Partners" }), f("Address", "address", p.details.address, { maxlength: 200 }),
        h("div", { class: "suite-2" }, f("Phone", "phone", p.details.phone, { maxlength: 60, type: "tel" }), f("Email", "email", p.details.email, { maxlength: 120, type: "email" })),
        h("div", { class: "suite-2" }, f("Website", "website", p.details.website, { maxlength: 120 }), f("Colour", "color", p.details.color || "#062a4a", { type: "color" })),
        h("button", { class: "btn block" }, "Save"));
      const flip = (label, sub, on, key) => h("label", { class: "suite-sw" }, h("span", null, h("b", null, label), h("small", null, sub)), h("input", { type: "checkbox", role: "switch", class: "sw-plain", checked: on, onchange: (e) => act(() => api.put("/api/suite/practice", { ...p.details, name: p.name, [key]: key === "aiOff" ? !e.target.checked : e.target.checked })) }));
      const people = h("ul", { class: "suite-people" }, p.people.map((x) => h("li", null, h("span", null, h("b", null, x.name, x.me ? " (you)" : ""), h("small", null, x.owner ? `Set up this ${w}` : x.email || "Member")),
        !x.owner && (p.boss || x.me) ? h("button", { class: "btn small ghost", type: "button", onclick: async () => { if (await confirmDialog(x.me ? `Leave this ${w}?` : `Remove ${x.name}?`, x.me ? "You will no longer see its shared work." : "They will no longer see the shared work, and the code will change.", x.me ? "Leave" : "Remove")) act(() => api.post("/api/suite/practice/leave", { who: x.id })); } }, x.me ? "Leave" : "Remove") : null)));
      const code = h("input", { class: "input", placeholder: "Code from your colleague", maxlength: 12, autocapitalize: "characters", autocomplete: "off", "aria-label": `Code of the ${w}` });
      body.replaceChildren(
        p.boss ? form : h("p", null, "You work in ", h("b", null, p.name || `a colleague's ${w}`), ". The person who set it up looks after its name and logo."),
        h("h4", null, "People"), people,
        p.boss ? h("div", { class: "suite-code" }, h("span", null, "Colleagues join with this code"), h("b", null, p.code.replace(/(.{4})/, "$1 ")), h("button", { class: "btn small ghost", type: "button", onclick: () => navigator.clipboard?.writeText(p.code).then(() => toast("Code copied.")) }, "Copy")) : null,
        p.boss ? flip("Share work with these people", w === "office" ? "Documents, tasks, messages and meetings are kept, locked, on Simrah's server for the office. Pay and staff records stay on each person's phone." : "Reviews, findings and client requests are kept on Simrah's server for the practice. Everything else stays on each person's phone.", p.sharing, "sharing") : null,
        p.boss ? flip(`Allow AI in this ${w}`, "When this is off, only the built-in engine answers.", !p.aiOff, "aiOff") : null,
        p.people.length === 1 ? h("form", { class: "suite-join", onsubmit: (e) => { e.preventDefault(); if (code.value.trim()) act(() => api.post("/api/suite/practice/join", { code: code.value }), `You have joined the ${w}.`); } }, h("h4", null, `Join a colleague's ${w}`), h("div", null, code, h("button", { class: "btn small" }, "Join"))) : null,
        h("button", { class: "btn ghost block", type: "button", onclick: () => { close(); if (live) { const w = document.querySelector(".suite-frame")?.contentWindow; w?.location.reload(); } } }, "Done"));
    };
    api.get("/api/suite/practice").then(draw).catch((e) => body.replaceChildren(h("p", { class: "muted" }, e.status === 0 ? `Connect to the internet to see your ${w}.` : e.message)));
    return body;
  }, { cls: "suite-sheet" });
}
/** A logo is drawn no larger than 600 by 300, so it stays light in every document. */
async function smallLogo(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 600 / bmp.width, 300 / bmp.height), c = h("canvas", { width: Math.max(1, Math.round(bmp.width * k)), height: Math.max(1, Math.round(bmp.height * k)) });
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

function style() {
  if (!document.getElementById("portal-fonts")) document.head.append(h("link", { id: "portal-fonts", rel: "stylesheet", href: "/css/portal-fonts.css?v=3.0.0" }));
  if (!document.getElementById("suite-style")) document.head.append(h("link", { id: "suite-style", rel: "stylesheet", href: "/css/suite.css?v=3.4.0" }));
}
