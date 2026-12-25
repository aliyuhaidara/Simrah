// v1.43 Administration → Study plan page: which sections learners see on Home and in what order, for everyone or for one
// kind of learner (secondary school, university, polytechnic or college, working, working and studying).
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";
import { refreshUser, state } from "../main.js";
import { HOME_SECTIONS, HOME_TYPES, cleanOne } from "../homeLayout.js";

const ABOUT = Object.fromEntries(HOME_SECTIONS.map(([id, label, sub]) => [id, { label, sub }]));

export async function adminHome({ main, setTitle }) {
  setTitle("Study plan page", "/admin");
  main.className = "main admin-page";
  main.dataset.norename = "";
  let layout = (await api.get("/api/admin/home")).layout;
  let type = "all";
  let dirty = false;
  const who = state.config.assistantName;

  const saveBtn = h("button", { class: "btn", type: "button" }, icon("check"), "Save for learners");
  const status = h("small", { class: "muted", "aria-live": "polite" });
  const mark = () => { dirty = true; status.textContent = "Not saved yet."; saveBtn.disabled = false; };
  saveBtn.addEventListener("click", async () => {
    saveBtn.disabled = true;
    try {
      layout = (await api.put("/api/admin/home", { layout })).layout;
      dirty = false;
      await refreshUser();
      status.textContent = "Saved. Learners see it the next time they open their study plan.";
      toast("Study plan page saved");
    } catch (e) { saveBtn.disabled = false; toast(e.message); }
  });

  const typeBar = h("div", { class: "seg wrap hl-types", role: "tablist", "aria-label": "Which learners" });
  const list = h("ol", { class: "hl-list" });
  const own = h("input", { type: "checkbox" });
  const ownRow = h("label", { class: "switch-row" }, h("span", null, h("b", null, "Give them their own page"), h("small", null, "Off: they see the same page as Everyone.")), h("span", { class: "switch" }, own, h("i")));
  own.addEventListener("change", () => {
    if (own.checked) layout[type] = cleanOne(layout.all);
    else delete layout[type];
    mark();
    draw();
  });

  const current = () => (type === "all" || layout[type] ? (layout[type] ||= cleanOne()) : null);
  function draw() {
    typeBar.replaceChildren(...HOME_TYPES.map(([id, label]) => {
      const b = h("button", { type: "button", role: "tab", class: id === type ? "on" : "", "aria-selected": String(id === type) }, label, id !== "all" && layout[id] ? h("i", { class: "hl-own", title: "Has its own page" }) : null);
      b.addEventListener("click", () => { type = id; draw(); });
      return b;
    }));
    ownRow.hidden = type === "all";
    own.checked = !!layout[type];
    const l = current();
    const shown = l || cleanOne(layout.all);
    list.classList.toggle("follows", !l);
    list.replaceChildren(...shown.order.map((id, i) => {
      const on = !shown.off.includes(id);
      const sw = h("input", { type: "checkbox", checked: on, disabled: !l, "aria-label": `Show ${ABOUT[id].label}` });
      sw.addEventListener("change", () => { l.off = sw.checked ? l.off.filter((x) => x !== id) : [...l.off, id]; mark(); draw(); });
      const move = (dir) => {
        const j = i + dir;
        if (!l || j < 0 || j >= l.order.length) return;
        [l.order[i], l.order[j]] = [l.order[j], l.order[i]];
        mark();
        draw();
        list.children[j]?.querySelector(dir < 0 ? ".hl-up" : ".hl-down")?.focus();
      };
      return h("li", { class: "hl-row" + (on ? "" : " off") },
        h("span", { class: "hl-num" }, String(i + 1)),
        h("span", { class: "grow" }, h("b", null, ABOUT[id].label.replace("Simrah", who)), h("small", null, ABOUT[id].sub.replace("Simrah", who))),
        h("span", { class: "hl-move" },
          h("button", { class: "icon-btn hl-up", type: "button", disabled: !l || i === 0, "aria-label": `Move ${ABOUT[id].label} up`, onclick: () => move(-1) }, icon("up")),
          h("button", { class: "icon-btn hl-down", type: "button", disabled: !l || i === shown.order.length - 1, "aria-label": `Move ${ABOUT[id].label} down`, onclick: () => move(1) }, icon("down"))),
        h("span", { class: "switch" }, sw, h("i")));
    }));
  }

  const reset = h("button", { class: "btn ghost small", type: "button" }, icon("refresh"), "Back to the app's order");
  reset.addEventListener("click", () => {
    if (type === "all") layout.all = cleanOne();
    else layout[type] = cleanOne();
    mark();
    draw();
  });

  main.replaceChildren(
    h("h2", { class: "page-title" }, icon("home"), " Study plan page"),
    h("p", { class: "lead" }, `Choose what learners see on their Study plan (it opens from Home), and in what order. The greeting with their next step, your announcements and the first-course card always come first. A section with nothing to show (no exam coming, say) stays hidden by itself.`),
    typeBar,
    h("div", { class: "card stack" }, ownRow, list,
      h("div", { class: "row wrap between", style: { gap: "8px" } }, reset, h("a", { class: "btn ghost small", href: "/study", "data-link": "" }, icon("eye"), "See my study plan"))),
    h("div", { class: "row wrap hl-save", style: { gap: "10px", alignItems: "center" } }, saveBtn, status));
  saveBtn.disabled = true;
  draw();
  window.addEventListener("beforeunload", (e) => { if (dirty) e.preventDefault(); }, { once: true });
}
