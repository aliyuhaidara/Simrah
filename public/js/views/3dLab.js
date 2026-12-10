// 3D Lab: dependency-free 3D learning workspace. Projects stay on this device.
import { h, icon, toast } from "../ui.js";
import { api } from "../api.js";
import { state } from "../main.js";
import { Engine, MODELS } from "./3dEngine.js";
import { visualLessons } from "./visualLessons.js";

const KEY = "simrah.3dlab.projects.v1";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };
const save = (rows) => { try { localStorage.setItem(KEY, JSON.stringify(rows.slice(0, 30))); return true; } catch { return false; } };
const GROUPS = [["Shapes", ["cube", "sphere", "torus", "cylinder", "cone", "pyramid"]], ["Science models", ["atom", "water", "helix", "crystal", "solar"]]];
const SURFACES = [["standard", "Shaded"], ["toon", "Soft colour"], ["wireframe", "Wireframe CAD"]];
const EXAMPLES = ["How a heart pumps blood", "The water cycle", "Parts of a plant cell", "How a battery powers a bulb", "Layers of the Earth"];

export function threeDLab({ main, setTitle }) {
  setTitle("3D Lab");
  if (!document.getElementById("tdl-style")) document.head.append(h("link", { id: "tdl-style", rel: "stylesheet", href: "/css/3d-lab.css?v=2.7.0" }));
  main.className = "three-d-lab";
  if (state.config?.features?.threeDLab === false) {
    main.replaceChildren(h("div", { class: "empty" }, h("h2", null, "3D Lab is switched off"), h("p", { class: "muted" }, "An administrator can turn it on from Administration → Simrah features & services.")));
    return;
  }
  const canvas = h("canvas", { class: "tdl-canvas", role: "img", "aria-label": "Interactive 3D model. Drag to rotate, scroll or pinch to zoom, arrow keys also turn it." });
  const lab = new Engine(canvas);
  const saved = load()[0];
  if (saved?.scene) lab.scene = saved.scene;
  const info = h("p", { class: "tdl-info", "aria-live": "polite" });
  const status = h("p", { class: "tdl-status", "aria-live": "polite" });
  const chips = new Map();
  const pick = (m) => {
    lab.setModel(m); lab.scene = null; aiAnswer.hidden = true;
    chips.forEach((b, k) => { b.classList.toggle("on", k === m); b.setAttribute("aria-pressed", String(k === m)); });
    info.replaceChildren(h("b", null, MODELS[m][0] + ". "), MODELS[m][1]);
  };
  const chipRow = GROUPS.map(([name, ids]) => h("div", { class: "tdl-group" }, h("small", null, name), h("div", { class: "tdl-chips" }, ids.map((id) => { const b = h("button", { type: "button", class: "tdl-chip", "aria-pressed": "false", onclick: () => pick(id) }, MODELS[id][0].replace(/ \(.*\)/, "")); chips.set(id, b); return b; }))));

  const surface = h("select", { class: "input", "aria-label": "Surface style" }, SURFACES.map(([v, n]) => h("option", { value: v }, n)));
  surface.onchange = () => { lab.material = surface.value; };
  const speed = h("input", { type: "range", min: "0", max: "2", step: "0.1", value: "0.7", "aria-label": "Animation speed" });
  speed.oninput = () => { lab.speed = Number(speed.value); };
  const zoom = h("input", { type: "range", min: "0.5", max: "2.6", step: "0.05", value: "1", "aria-label": "Zoom" });
  zoom.oninput = () => { lab.zoom = Number(zoom.value); };
  canvas.addEventListener("pointerup", () => { zoom.value = lab.zoom; });
  canvas.addEventListener("wheel", () => { zoom.value = lab.zoom; }, { passive: true });
  const check = (label, key, on = true) => { const i = h("input", { type: "checkbox", checked: on }); lab[key] = on; i.onchange = () => { lab[key] = i.checked; }; return h("label", { class: "tdl-check" }, i, h("span", null, label)); };
  const toggle = h("button", { class: "btn soft", type: "button", "aria-pressed": String(lab.running) }, lab.running ? "Pause" : "Play");
  toggle.onclick = () => { lab.running = !lab.running; toggle.textContent = lab.running ? "Pause" : "Play"; toggle.setAttribute("aria-pressed", String(lab.running)); };
  const resetBtn = h("button", { class: "btn soft", type: "button", onclick: () => { lab.reset(); zoom.value = 1; } }, "Reset view");
  const pngBtn = h("button", { class: "btn soft", type: "button", onclick: () => { const a = h("a", { href: lab.png(), download: `3d-lab-${lab.model}.png` }); document.body.append(a); a.click(); a.remove(); toast("Image saved"); } }, icon("download"), "Save image");

  const projects = h("div", { class: "tdl-projects" });
  const drawProjects = () => {
    projects.replaceChildren(...load().map((p, i) => h("div", { class: "tdl-project" },
      h("span", null, h("b", null, p.name), h("small", null, `${(MODELS[p.model] || ["Model"])[0]} · ${p.material} · ${new Date(p.saved).toLocaleDateString()}`)),
      h("button", { class: "btn ghost small", type: "button", "aria-label": `Load ${p.name}`, onclick: () => { pick(p.model); lab.scene = p.scene || null; lab.material = p.material; surface.value = p.material; lab.speed = p.speed ?? .7; speed.value = lab.speed; if (p.scene) { aiAnswer.hidden = false; renderAnswer(p.scene); } toast("Project loaded"); } }, "Load"),
      h("button", { class: "btn ghost small", type: "button", "aria-label": `Remove ${p.name}`, onclick: () => { const rows = load(); rows.splice(i, 1); save(rows); drawProjects(); } }, "Remove"))));
    if (!load().length) projects.append(h("p", { class: "muted" }, "Your saved models will appear here."));
  };
  const nameIn = h("input", { class: "input", maxlength: 60, placeholder: "Name this project", "aria-label": "Project name" });
  const saveBtn = h("button", { class: "btn", type: "button", onclick: () => {
    const name = nameIn.value.trim() || `${MODELS[lab.model][0]} study`;
    const rows = load(); rows.unshift({ name: name.slice(0, 60), model: lab.model, material: lab.material, speed: lab.speed, scene: lab.scene, saved: Date.now() });
    if (save(rows)) { status.textContent = "Saved privately on this device."; nameIn.value = ""; drawProjects(); } else status.textContent = "Could not save. Check device storage.";
  } }, icon("save"), "Save to this device");

  const ask = h("textarea", { class: "input", rows: 3, maxlength: 600, placeholder: "Describe a model, system or process for Simrah to illustrate." });
  const aiAnswer = h("div", { class: "tdl-ai-answer", "aria-live": "polite", hidden: true });
  const renderAnswer = (s) => aiAnswer.replaceChildren(h("h4", null, s.title), ...String(s.explanation || "").split(/\n{2,}|\n/).filter(Boolean).map((t) => h("p", null, t)), (s.steps || []).length ? h("h4", { class: "tdl-steps-h" }, "Step by step") : null, h("ol", null, ...(s.steps || []).map((x) => h("li", null, x))));
  const askBtn = h("button", { class: "btn", type: "button", onclick: async () => {
    if (!ask.value.trim()) return toast("Describe what you want to explore.");
    askBtn.disabled = true; askBtn.textContent = "Simrah is preparing the scene…"; aiAnswer.hidden = false; aiAnswer.textContent = "Thinking…";
    try {
      const r = await api.post("/api/3d-lab/scene", { request: ask.value.trim() }), s = r.scene;
      lab.setModel(MODELS[s.model] ? s.model : "sphere"); chips.forEach((b) => { b.classList.remove("on"); b.setAttribute("aria-pressed", "false"); });
      lab.material = s.material; surface.value = s.material; lab.speed = s.speed; speed.value = s.speed; lab.scene = s; lab.reset(); renderAnswer(s);
      info.replaceChildren(h("b", null, s.title));
    } catch (e) { aiAnswer.textContent = e.message; } finally { askBtn.disabled = false; askBtn.textContent = "Build interactive scene"; }
  } }, icon("sparkle"), "Build interactive scene");
  const examples = h("div", { class: "tdl-examples" }, EXAMPLES.map((t) => h("button", { type: "button", class: "tdl-chip small", onclick: () => { ask.value = t; ask.focus(); } }, t)));

  const modelsPanel = h("div", { class: "tdl-panel" },
    h("div", { class: "tdl-workspace" },
      h("section", { class: "card tdl-view" }, canvas, h("div", { class: "tdl-bar" }, toggle, resetBtn, pngBtn), info, h("p", { class: "tdl-hint" }, "Double-click the model to reset. Arrow keys turn it, + and − zoom.")),
      h("aside", { class: "card tdl-controls" }, ...chipRow,
        h("label", { class: "field" }, h("span", null, "Surface"), surface),
        h("label", { class: "field" }, h("span", null, "Animation speed"), speed),
        h("label", { class: "field" }, h("span", null, "Zoom"), zoom),
        check("Show labels", "labels"), check("Show floor grid", "grid"),
        nameIn, saveBtn, status)),
    h("section", { class: "card tdl-ai" }, h("h3", null, "Build a labelled 3D scene with Simrah"), h("p", { class: "muted" }, "Simrah designs a labelled model and writes a full explanation with step-by-step teaching. It counts toward the app's normal AI limits. Rendering stays on this device."), ask, examples, askBtn, aiAnswer),
    h("section", { class: "tdl-saved" }, h("h3", null, "My projects"), projects));
  const lessonsPanel = h("div", { class: "tdl-panel" }, visualLessons());
  const TABS = [["lessons", "Visual lessons", lessonsPanel], ["models", "3D models", modelsPanel]];
  let tab = (() => { try { return sessionStorage.getItem("tdl.tab"); } catch { return null; } })() || "lessons";
  if (!TABS.some((t) => t[0] === tab)) tab = "lessons";
  const tabBar = h("div", { class: "tdl-tabs", role: "tablist" });
  const showTab = (k) => { tab = k; try { sessionStorage.setItem("tdl.tab", k); } catch { /* ignore */ } tabBar.replaceChildren(...TABS.map(([id, name]) => h("button", { type: "button", role: "tab", class: id === k ? "on" : "", "aria-selected": String(id === k), onclick: () => showTab(id) }, name))); TABS.forEach(([id, , el]) => { el.hidden = id !== k; }); };
  main.replaceChildren(
    h("header", { class: "tdl-head" }, h("p", { class: "eyebrow" }, "Study · See it to understand it"), h("h2", null, "3D Lab"), h("p", null, "Type any topic to see real images and diagrams with a full lesson, or turn interactive 3D models.")),
    tabBar, lessonsPanel, modelsPanel);
  showTab(tab);
  if (saved?.scene) { pick(saved.model in MODELS ? saved.model : "sphere"); lab.scene = saved.scene; lab.material = saved.material || "standard"; surface.value = lab.material; aiAnswer.hidden = false; renderAnswer(saved.scene); info.replaceChildren(h("b", null, saved.scene.title || "Saved scene")); }
  else pick("cube");
  drawProjects();
}
