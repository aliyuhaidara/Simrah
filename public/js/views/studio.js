// v2.22 Studio: Simrah's creative workspace. Coding, Image generation and Video generation left Build Lab and live
// here. Each tool keeps its own route, API, credit and permission checks (/code-studio, /image-studio,
// /api/ai-video), so nothing about how they are billed or switched on changes; Studio is their home and their hub.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { superAdmin } from "../navroles.js";
import { h, icon, toast } from "../ui.js";
import { hrefOn } from "../appSwitches.js";

const on = (k) => superAdmin() || state.config?.features?.[k] !== false;
const recentKey = () => `studio-recent:${state.user?.id || "x"}`;
const recent = () => { try { return JSON.parse(localStorage.getItem(recentKey()) || "[]"); } catch { return []; } };
export function noteStudioUse(tool, label) {
  try { const list = recent().filter((x) => x.label !== label).slice(0, 7); list.unshift({ tool, label: String(label).slice(0, 80), at: Date.now() }); localStorage.setItem(recentKey(), JSON.stringify(list)); } catch { /* private mode */ }
  api.post("/api/events", { kind: "studio.generate", detail: { tool, label: String(label).slice(0, 120) } }, { noOffline: true }).catch(() => {});
}

function css() {
  if (!document.getElementById("v222-style")) document.head.append(h("link", { id: "v222-style", rel: "stylesheet", href: "/css/v222.css?v=2.22.0" }));
}

/** The strip across the top of every Studio screen (also placed on Coding and Image Studio by the router). */
export function studioNav(active) {
  css();
  const tabs = [["", "All", "sparkle", "/simrah"], ["workspace", "Creator Workspace", "layers", "/creator"], ["code", "Code", "code", "/code-studio"], ["image", "Image", "image", "/image-studio"], ["video", "Video", "video", "/studio/video"]];
  return h("nav", { class: "st-tabs", "aria-label": "Simrah tools" }, tabs.filter(([, , , href]) => state.user?.role === "admin" || hrefOn(href, state.config?.features)).map(([id, label, ic, href]) => h("a", { href, "data-link": "", class: "st-tab" + (active === id ? " on" : ""), "aria-current": active === id ? "page" : null }, icon(ic), h("span", null, label))));
}
function shell(main, setTitle, active, title) {
  setTitle(title, active ? "/simrah" : null);
  main.className = "main wide st-main";
  return studioNav(active);
}

// v2.24 Studio became "Simrah": one place for everything Simrah makes and does for you. Create (Code, Image, Video),
// Learn & explore (3D Lab, Build Lab, Brain training, Translate, Identify, News) and Help for life (Law, Desk, Health
// Desk, Chef, Reset & Rise). Each tool keeps its own address, switches and limits; only its home in the menu moved.
export const SIMRAH_TOOLS = [
  ["create", "Create", "Make code, pictures and video", [
    { id: "code", href: "/code-studio", ic: "code", t: "SIMCODE", d: "Build with an AI coding workspace, live preview, console and GitHub playbooks.", flag: "coding", g: ["#1e3a8a", "#2563eb"] },
    { id: "image", href: "/image-studio", ic: "image", t: "Image Studio", d: "Generate, edit or enhance a picture. Each image shows its price first.", flag: "images", g: ["#6d28d9", "#a855f7"] },
    { id: "video", href: "/studio/video", ic: "video", t: "Video Studio", d: "Describe a scene and get a short AI video.", flag: "images", video: true, g: ["#be123c", "#f97316"] },
  ]],
  ["explore", "Learn & explore", "See, try and understand", [
    { id: "lab3d", href: "/3d-lab", ic: "cube", t: "3D Lab", d: "Turn 3D models, visual lessons and labelled scenes.", flag: "threeDLab", g: ["#4f46e5", "#06b6d4"] },
    { id: "buildlab", href: "/growth", ic: "layers", t: "Build Lab", d: "Turn a goal into a plan, sprints, habits and a portfolio.", flag: "career", g: ["#6d28d9", "#0ea5e9"] },
    { id: "games", href: "/games", ic: "puzzle", t: "Brain training", d: "Memory, reasoning and strategy games, alone or with friends.", flag: "games", g: ["#7e22ce", "#ec4899"] },
    { id: "translate", href: "/translate", ic: "globe", t: "Simrah Translate", d: "Type, speak or snap, into 25 languages.", flag: "translate", g: ["#2563eb", "#06b6d4"] },
    { id: "identify", href: "/identify", ic: "camera", t: "Identify with Simrah", d: "Snap a plant, insect, fish or animal.", flag: "identify", g: ["#087f8c", "#3fc6ad"] },
    { id: "gizmo", href: "/recall", ic: "bolt", t: "Simrah Gizmo", d: "AI flashcards, quizzes and live group games from notes, files or any topic.", flag: "recall", g: ["#7c3aed", "#f59e0b"] },
    { id: "news", href: "/library/news", ic: "news", t: "Simrah News", d: "Nigeria and international headlines.", flag: "news", g: ["#b4235a", "#f9735b"] },
  ]],
  ["life", "Help for life", "Answers for the things that matter", [
    { id: "docs", href: "/docs", ic: "scan", t: "Simrah Docs", d: "Scan, sign, merge, split, compress and convert any document. Simrah reads and explains it.", flag: "docs", g: ["#0b1f4d", "#0891b2"] },
    { id: "law", href: "/law", ic: "scale", t: "Simrah Law", d: "Your rights, documents decoded and legal letters, in plain words.", flag: "law", g: ["#0b2a45", "#1d6b5c"] },
    { id: "desk", href: "/helpers", ic: "sparkle", t: "Simrah Desk", d: "Letters, applications, budgets, planners and Get to know me.", flag: "helpers", alt: "knowMe", g: ["#0b2a45", "#c9a227"] },
    { id: "health", href: "/health", ic: "heart", t: "Medical Desk", d: "Symptoms, medicines, lab results and nursing.", flag: "healthDesk", g: ["#be123c", "#f43f5e"] },
    { id: "chef", href: "/chef", ic: "flame", t: "Chef Simrah", d: "Recipes from Nigeria and the world, step by step.", flag: "chef", g: ["#c2410c", "#fb923c"] },
    { id: "newlife", href: "/new-life", ic: "heart", t: "Reset & Rise", d: "Private recovery learning and support.", flag: "recovery", strict: true, g: ["#0f766e", "#65a30d"] },
  ]],
];
/** Is a tool open to this person? Chef and Reset & Rise are only shown when the server switched them on for them. */
export const toolOn = (x) => superAdmin() || (x.strict ? state.config?.features?.[x.flag] === true || (state.config?.given || []).includes(x.flag) : on(x.flag) || (x.alt && on(x.alt)));
/** Every address that belongs to the Simrah place (for the menus' "you are here" marks). */
export const SIMRAH_PATHS = ["/simrah", "/studio", ...SIMRAH_TOOLS.flatMap(([, , , list]) => list.map((x) => x.href)), "/know-me", "/history", "/identify/finds", "/games/live", "/games/challenges", "/new-life", "/chef"];

export async function studio({ main, setTitle }) {
  const nav = shell(main, setTitle, "", "Simrah");
  const video = await api.get("/api/ai-video/status").catch(() => ({ enabled: false }));
  const r = recent();
  const q = h("input", { class: "input st-search", type: "search", placeholder: "Find a tool: code, law, translate, recipes…", "aria-label": "Find a Simrah tool" });
  const body = h("div", { class: "st-sections" });
  const draw = () => {
    const t = q.value.trim().toLowerCase();
    body.replaceChildren(...SIMRAH_TOOLS.map(([gid, title, sub, list]) => {
      const items = list.filter((x) => toolOn(x) && (!t || `${x.t} ${x.d}`.toLowerCase().includes(t)));
      if (!items.length) return null;
      return h("section", { class: `st-section st-sec-${gid}` }, h("div", { class: "st-section-h" }, h("h2", null, title), h("small", null, sub)),
        h("div", { class: gid === "create" ? "st-grid" : "st-tiles" }, items.map((x) => gid === "create"
          ? h("a", { class: "st-card" + (x.video && !video.enabled && !superAdmin() ? " off" : ""), href: x.href, "data-link": "", style: { "--g1": x.g[0], "--g2": x.g[1] } },
            h("span", { class: "st-card-ic" }, icon(x.ic)), h("b", null, x.t), h("p", null, x.d),
            h("span", { class: "st-open" }, x.video && !video.enabled ? "An administrator switches video on" : ["Open ", icon("next")]))
          : h("a", { class: "st-tile", href: x.href, "data-link": "", style: { "--g1": x.g[0], "--g2": x.g[1] } },
            h("span", { class: "st-tile-ic" }, icon(x.ic)), h("span", { class: "st-tile-tx" }, h("b", null, x.t), h("small", null, x.d)), icon("next")))));
    }).filter(Boolean));
    if (!body.childElementCount) body.append(h("p", { class: "muted small" }, "No tool matches that. Try a shorter word."));
  };
  q.addEventListener("input", draw);
  draw();
  main.replaceChildren(
    nav,
    h("header", { class: "st-hero" },
      h("p", { class: "st-eyebrow" }, "SIMRAH"),
      h("h1", null, `What can ${state.config?.assistantName || "Simrah"} do for you today?`),
      h("p", null, "Create, explore and get help, all in one place. Your credit and plan limits work exactly as before."),
      q),
    body,
    r.length ? h("section", { class: "st-recent" }, h("h3", null, "Recently made"), h("div", { class: "st-recent-list" }, r.map((x) => h("button", { type: "button", class: "st-recent-row", onclick: () => go(x.tool === "code" ? "/code-studio" : x.tool === "image" ? "/image-studio" : "/studio/video") },
      icon(x.tool === "code" ? "code" : x.tool === "image" ? "image" : "video"), h("span", null, h("b", null, x.label), h("small", null, new Date(x.at).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))), icon("next"))))) : null,
    superAdmin() ? h("p", { class: "small muted" }, "Administrators: switch video on and set daily limits on the Video Studio page.") : null);
}

export async function studioVideo({ main, setTitle }) {
  const nav = shell(main, setTitle, "video", "Video Studio");
  const { videoMaker, videoAdmin } = await import("./aiVideo.js");
  const status = await api.get("/api/ai-video/status").catch(() => ({ enabled: false }));
  const maker = videoMaker({ title: "Create a short video", lead: "Describe one scene: the subject, the camera, the motion and the mood. It usually takes one to three minutes." });
  const ideas = ["A slow cutaway animation of blood flowing through the four chambers of the heart", "Steam rising from a bowl of jollof rice on a wooden table, soft morning light, close-up", "A drone shot over Zuma Rock at sunrise with drifting clouds", "Hands typing code on a laptop at night, warm desk lamp, shallow depth of field"];
  main.replaceChildren(nav,
    h("header", { class: "st-hero slim" }, h("p", { class: "st-eyebrow" }, "VIDEO STUDIO"), h("h1", null, "From a sentence to a short video."), h("p", null, "Wide for YouTube and slides, tall for WhatsApp status and reels.")),
    status.enabled || superAdmin() ? maker : h("div", { class: "card empty" }, icon("video"), h("h3", null, "Video generation isn't switched on yet"), h("p", { class: "muted" }, "An administrator can switch it on and set daily limits. Coding and Image Studio are ready to use."), h("a", { class: "btn soft", href: "/studio", "data-link": "" }, "Back to Studio")),
    superAdmin() ? h("section", { class: "card" }, videoAdmin()) : null,
    h("section", { class: "card st-ideas" }, h("h3", null, "Try one of these"), h("div", { class: "row wrap" }, ideas.map((t) => h("button", { type: "button", class: "chip", onclick: () => { const ta = maker.querySelector("textarea"); if (ta) { ta.value = t; ta.focus(); } else toast("Video generation isn't on yet."); } }, t.slice(0, 48) + "…")))));
  maker.querySelector(".btn")?.addEventListener("click", () => { const ta = maker.querySelector("textarea"); if (ta?.value.trim().length >= 8) noteStudioUse("video", ta.value.trim()); });
}
