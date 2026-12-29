// Administration → Apps and features. v3.0 every app in the launcher is listed under its own heading with its own switch
// (Live TV, Writer and Notes had none before), then the features inside the apps, then the Business and Research lists.
// A switch here is for everyone. One person is given or refused an app on their own page (Administration → Users).
import { api } from "../api.js";
import { superAdmin } from "../navroles.js";
import { APP_PARTS, partsOf } from "../appSwitches.js";
import { confirmDialog, h, icon, toast } from "../ui.js";
import { appCatalogue } from "./apps.js";
import { DEFAULT_APP_FOLDERS } from "../appFolders.js";

const ONLY = { student: "students", secondary: "secondary school", uni: "university and college", adult: "everyone except secondary school", business: "business owners", research: "researchers", christian: "Christians", muslim: "Muslims" };
/** The features that are not apps: [heading, what they are, ids]. Anything new and unlisted falls under the last heading. */
const INSIDE = [
  ["Simrah AI", "What Simrah can do in the chat", ["work", "analystInChat", "pocketAi", "unrestrictedChat", "talk", "myLanguage", "knowMe", "askNotes", "links", "whatsapp"]],
  ["Lessons and exams", "Inside courses, School hub and the exam pages", ["tutor", "photos", "recordings", "pastQuestions", "watch", "videos", "summary", "viva", "mistakes", "certificates", "futureReady", "checkIn"]],
  ["Faith and brain training", "Inside My Deen and Games", ["islamicBooks", "deenStories", "aiGames"]],
  ["Messages and sharing", "What Simrah sends, and what people share", ["dailyBriefLearners", "nudges", "welcomeMail", "parentReports", "invites", "challenges", "share"]],
  ["The app itself", "Profile, support and administrators' tools", ["requiredProfile", "support", "adminFab", "docsImageAi", "simcutAi"]],
];
/** Switching these off changes what people can do so much that it asks first. */
const BIG = { chat: "Everyone loses the chat with Simrah. Administrators keep it.", library: "Learners can no longer open their courses or add a new one until you switch it on again.", businessApp: "Business owners can no longer open their sales, stock and money pages until you switch it on again.", research: "Researchers can no longer open their projects until you switch it on again." };

export async function adminFeatures({ main, setTitle }) {
  setTitle("Apps and features", "/admin");
  main.className = "main wide admin-features";
  if (!document.querySelector("#admin-features-style")) document.head.append(h("link", { id: "admin-features-style", rel: "stylesheet", href: "/css/admin-features.css?v=300" }));
  const empty = (title, text) => main.replaceChildren(h("div", { class: "empty" }, h("h2", null, title), h("p", { class: "muted" }, text)));
  if (!superAdmin()) return empty("Super admin access required", "Switch back to your administrator account to manage apps and features.");
  let data; try { data = await api.get("/api/admin/control"); } catch (e) { return empty("The switches did not load", e.message); }

  const apps = appCatalogue(), listed = new Set(apps.map((a) => a.flag).filter(Boolean)), byId = new Map(data.featureList.map((f) => [f.id, f]));
  const isOn = (k) => data.features[k] !== false, nameOf = (k) => apps.find((a) => a.flag === k)?.label || byId.get(k)?.label || k;
  /** The app above this one that is off, so this one is closed too. */
  const closedBy = (k) => { for (let p = APP_PARTS[k]?.part; p; p = APP_PARTS[p]?.part) if (!isOn(p)) return p; return null; };
  let show = "all"; const opened = new Set();
  const q = h("input", { class: "input", type: "search", placeholder: "Find an app or feature", "aria-label": "Find an app or feature" });
  const list = h("div", { class: "af-list" }), count = h("p", { class: "af-count", role: "status" });

  const put = async (body, done) => { data = { ...data, ...(await api.put("/api/admin/control", body)) }; if (done) toast(done); };
  const foldersNow = () => data.appsScreen?.folders || DEFAULT_APP_FOLDERS;
  const saveFolders = async (folders, done = "App folders saved") => { await put({ appsScreen: { ...(data.appsScreen || {}), folders } }, done); drawFolders(); draw(); };
  const moveApp = async (appId, folderId) => {
    const folders = foldersNow().map((f) => ({ ...f, apps: (f.apps || []).filter((id) => id !== appId) }));
    if (folderId) folders.find((f) => f.id === folderId)?.apps.push(appId);
    try { await saveFolders(folders, "App moved"); } catch (e) { toast(e.message); }
  };
  const folderName = h("input", { class: "input", maxlength: 36, placeholder: "For example: Create & edit", "aria-label": "New app folder name" });
  const folderRows = h("div", { class: "af-folder-list" });
  const drawFolders = () => {
    folderRows.replaceChildren(...foldersNow().map((f) => {
      const name = h("input", { class: "input", maxlength: 36, value: f.name, "aria-label": `Rename ${f.name}` });
      name.addEventListener("change", async () => { const next = name.value.trim(); if (!next) { name.value = f.name; return; } if (foldersNow().some((x) => x.id !== f.id && x.name.toLowerCase() === next.toLowerCase())) { name.value = f.name; return toast("Folder names must be unique."); } try { await saveFolders(foldersNow().map((x) => x.id === f.id ? { ...x, name: next } : x)); } catch (e) { toast(e.message); } });
      const remove = h("button", { class: "btn ghost", type: "button", onclick: async () => { if (!(await confirmDialog(`Delete “${f.name}”?`, "Its apps will return to their usual groups.", "Delete folder"))) return; try { await saveFolders(foldersNow().filter((x) => x.id !== f.id), "Folder deleted"); } catch (e) { toast(e.message); } } }, icon("trash"), "Delete");
      return h("div", { class: "af-folder-row" }, name, h("small", null, `${(f.apps || []).length} apps`), remove);
    }));
  };
  const addFolder = async () => {
    const name = folderName.value.trim(); if (!name) return toast("Name the folder first.");
    if (foldersNow().length >= 24) return toast("You can create up to 24 folders.");
    if (foldersNow().some((f) => f.name.toLowerCase() === name.toLowerCase())) return toast("Folder names must be unique.");
    let id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "folder";
    if (foldersNow().some((f) => f.id === id)) id = `${id}-${Math.random().toString(36).slice(2, 6)}`;
    try { await saveFolders([...foldersNow(), { id, name, apps: [] }], `“${name}” folder created`); folderName.value = ""; } catch (e) { toast(e.message); }
  };
  const toggle = (label, checked, onchange) => { const el = h("input", { type: "checkbox", role: "switch", class: "af-sw", checked, "aria-label": label }); el.addEventListener("change", () => onchange(el)); return el; };
  const flip = (k) => async (el) => {
    const want = el.checked, name = nameOf(k), parts = want ? [] : partsOf(k).map(nameOf);
    if (!want && (BIG[k] || parts.length) && !(await confirmDialog(`Switch off ${name}?`, [BIG[k], parts.length ? `This also closes ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]}.` : "", "People you gave it to on their own page keep it."].filter(Boolean).join(" "), "Switch off"))) { el.checked = true; return; }
    el.disabled = true;
    try { await put({ features: { [k]: want } }, `${name} is ${want ? "on" : "off"} for everyone`); } catch (e) { toast(e.message); }
    draw();
  };

  const fits = (k, words) => { const t = q.value.trim().toLowerCase(), on = !k || (isOn(k) && !closedBy(k)); return (!t || words.toLowerCase().includes(t)) && (show === "all" || (show === "on" ? on : show === "off" ? !on : !!byId.get(k)?.aiRequired)); };
  const state = (k) => { const up = closedBy(k); return up ? h("em", { class: "af-off" }, `Closed because ${nameOf(up)} is off`) : isOn(k) ? null : h("em", { class: "af-off" }, "Off for everyone"); };

  function appRow(a) {
    const f = byId.get(a.flag), screen = data.appsScreen || { hidden: [], featured: [] }, shown = !screen.hidden.includes(a.id), star = screen.featured.includes(a.id);
    const setScreen = async (patch) => { try { await put({ appsScreen: patch }, "Saved"); } catch (e) { toast(e.message); } draw(); };
    const folderSelect = h("select", { class: "input af-folder-select", "aria-label": `Folder for ${a.label}`, onchange: (e) => moveApp(a.id, e.currentTarget.value) }, h("option", { value: "" }, "Usual group"), foldersNow().map((f) => h("option", { value: f.id, selected: (f.apps || []).includes(a.id) }, f.name)));
    const more = h("details", { class: "af-more", open: opened.has(a.id) }, h("summary", null, "Options"),
      h("p", null, f?.note || a.sub),
      h("label", null, h("span", null, "Move to folder"), folderSelect),
      h("label", null, h("span", null, "Show it on the Apps screen"), toggle(`Show ${a.label} on the Apps screen`, shown, (el) => setScreen({ hidden: el.checked ? screen.hidden.filter((x) => x !== a.id) : [...screen.hidden, a.id] }))),
      h("label", null, h("span", null, "Feature it at the top (up to 8)"), toggle(`Feature ${a.label}`, star, (el) => { if (el.checked && screen.featured.length >= 8) { el.checked = false; return toast("Eight apps are featured already. Take one off first."); } setScreen({ featured: el.checked ? [...screen.featured, a.id] : screen.featured.filter((x) => x !== a.id) }); })),
      h("div", { class: "af-links" }, h("a", { href: a.href, "data-link": "" }, "Open it"), h("a", { href: "/admin/learners", "data-link": "" }, "Give it to one person"), h("a", { href: "/admin/dev?tab=ops", "data-link": "" }, "Choose who sees it")));
    more.addEventListener("toggle", () => opened[more.open ? "add" : "delete"](a.id));
    const about = [APP_PARTS[a.flag]?.part ? `Part of ${nameOf(APP_PARTS[a.flag].part)}` : "", a.only ? `For ${ONLY[a.only] || a.only}` : "", f?.aiRequired ? "Uses AI" : "", shown ? "" : "Not on the Apps screen", star ? "Featured" : ""].filter(Boolean).join(". ");
    return h("article", { class: "af-row" + (isOn(a.flag) && !closedBy(a.flag) ? "" : " off") },
      h("span", { class: "af-ic", style: { "--c": a.tone } }, icon(a.icon)),
      h("div", { class: "af-tx" }, h("b", null, a.label), h("small", null, a.sub), about ? h("small", null, `${about}.`) : null, state(a.flag)),
      toggle(`${a.label} for everyone`, isOn(a.flag), flip(a.flag)), more);
  }
  const featRow = (f) => h("article", { class: "af-row plain" + (isOn(f.id) ? "" : " off") }, h("div", { class: "af-tx" }, h("b", null, f.label), h("small", null, f.note), f.aiRequired ? h("small", null, "Uses AI.") : null, state(f.id)), toggle(`${f.label} for everyone`, isOn(f.id), flip(f.id)));
  const block = (title, sub, rows, all) => h("section", { class: "af-group" }, h("header", null, h("h3", null, title), h("small", null, sub), h("span", null, `${all.filter((k) => isOn(k) && !closedBy(k)).length} of ${all.length} on`)), rows);

  function draw() {
    const out = [], real = apps.filter((a) => a.only !== "admin");
    for (const section of new Set(real.map((a) => a.section))) {
      const here = real.filter((a) => a.section === section), rows = here.filter((a) => fits(a.flag, `${a.label} ${a.sub} ${byId.get(a.flag)?.note || ""}`));
      const t = q.value.trim().toLowerCase(); if (t) rows.sort((a, b) => b.label.toLowerCase().includes(t) - a.label.toLowerCase().includes(t)); // names first
      if (rows.length) out.push(block(section, here[0].sectionSub, rows.map(appRow), here.map((a) => a.flag)));
    }
    const placed = new Set(INSIDE.flatMap(([, , ids]) => ids)), rest = data.featureList.filter((f) => !listed.has(f.id));
    INSIDE.forEach(([title, sub, ids], i) => {
      const here = [...ids.map((k) => byId.get(k)).filter((f) => f && !listed.has(f.id)), ...(i === INSIDE.length - 1 ? rest.filter((f) => !placed.has(f.id)) : [])], rows = here.filter((f) => fits(f.id, `${f.label} ${f.note}`));
      if (rows.length) out.push(block(title, sub, rows.map(featRow), here.map((f) => f.id)));
    });
    const keys = real.map((a) => a.flag), on = keys.filter((k) => isOn(k) && !closedBy(k)).length;
    count.textContent = `${on} of ${keys.length} apps are on for everyone.${rest.length ? ` ${rest.filter((f) => isOn(f.id)).length} of ${rest.length} features are on.` : ""}`;
    list.replaceChildren(...(out.length ? out : [h("p", { class: "af-none" }, show === "off" && !q.value.trim() ? "Nothing is switched off." : "Nothing matches that. Try a shorter word.")]));
  }

  /** Business owners and researchers have their own list of apps. */
  function envSection() {
    const cat = data.envCatalogue; if (!cat?.apps?.length) return null;
    let env = "business"; const body = h("div");
    const save = async (patch, done) => { try { await put({ envApps: { [env]: patch } }, done); } catch (e) { toast(e.message); } paint(); };
    const tabs = h("div", { class: "af-chips", role: "group", "aria-label": "Workspace" }, Object.entries(cat.environments).map(([id, label]) => h("button", { type: "button", "aria-pressed": String(id === env), onclick: (e) => { env = id; for (const b of tabs.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); paint(); } }, label)));
    function paint() {
      const now = data.envApps?.[env] || {};
      body.replaceChildren(h("div", { class: "af-links" }, h("button", { type: "button", onclick: () => save(Object.fromEntries(cat.apps.map((a) => [a.id, true])), "Every app is allowed here") }, "Allow all"), h("button", { type: "button", onclick: () => save(Object.fromEntries(cat.apps.map((a) => [a.id, false])), "Every app is closed here") }, "Close all")),
        ...cat.groups.map(([gid, label]) => { const here = cat.apps.filter((a) => a.group === gid); return here.length ? h("div", null, h("h4", null, label), here.map((a) => h("label", { class: "af-row plain" }, h("div", { class: "af-tx" }, h("b", null, a.label), h("small", null, a.sub)), toggle(`${a.label} in the ${cat.environments[env]}`, now[a.id] !== false, (el) => save({ [a.id]: el.checked }, `${a.label} is ${el.checked ? "allowed" : "closed"} here`))))) : null; }).filter(Boolean));
    }
    paint();
    return h("details", { class: "af-group af-env" }, h("summary", null, h("b", null, "Apps for business owners and researchers"), h("small", null, "They have their own workspaces. Choose which other apps they may open. An app that is off above stays off here.")), tabs, body);
  }

  const chips = h("div", { class: "af-chips", role: "group", "aria-label": "Show" }, [["all", "All"], ["on", "On"], ["off", "Off"], ["ai", "Uses AI"]].map(([id, label]) => h("button", { type: "button", "aria-pressed": String(id === show), onclick: (e) => { show = id; for (const b of chips.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); draw(); } }, label)));
  const folderPanel = h("section", { class: "af-group af-folder-manager" }, h("header", null, h("h3", null, "Apps screen folders"), h("small", null, "Create and rename folders, then move any app from its Options menu. Apps stay searchable and keep their existing access rules.")), h("div", { class: "af-folder-create" }, folderName, h("button", { class: "btn primary", type: "button", onclick: addFolder }, icon("plus"), "Create folder")), folderRows);
  drawFolders();
  q.addEventListener("input", draw);
  main.replaceChildren(
    h("header", { class: "af-head" }, h("h2", null, "Apps and features"), h("p", null, "Switch any app on or off for everyone. To give an app to one person, or take it away, open that person under Users. Administrators always see everything."), count),
    folderPanel, h("div", { class: "af-find" }, q, chips), list,
    ...[envSection()].filter(Boolean),
    h("section", { class: "af-group af-other" }, h("header", null, h("h3", null, "Services"), h("small", null, "The AI, sign-ups, payments and connected services have their own pages")), h("div", { class: "af-links" }, h("a", { href: "/admin/control", "data-link": "" }, "Command centre"), h("a", { href: "/admin/settings", "data-link": "" }, "App settings"), h("a", { href: "/admin/work", "data-link": "" }, "Jobs and data"), h("a", { href: "/admin/apps", "data-link": "" }, "Phone apps"))));
  draw();
}
