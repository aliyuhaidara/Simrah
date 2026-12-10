import { api } from "../api.js";
import { state } from "../main.js";
import { MASTERY_LABEL, h, icon, plural, toast } from "../ui.js";

/*
 * v1.13 Brain map: a course drawn as a network. Each lesson is a dot coloured by how well it's known, lines join
 * lessons that share ideas (and each lesson to the next), and tapping a dot shows what to do next. No AI.
 */
const NS = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  el.append(...kids.filter(Boolean));
  return el;
};
const short = (s, n = 22) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** A small force layout: dots push apart, lines pull together, everything drifts to the middle. Deterministic. */
function layout(nodes, links, w, hgt) {
  const n = nodes.length;
  const pos = nodes.map((_, i) => {
    const a = i * 2.39996; // golden angle: an even spiral to start from
    const r = 18 * Math.sqrt(i + 1);
    return { x: w / 2 + r * Math.cos(a), y: hgt / 2 + r * Math.sin(a), vx: 0, vy: 0 };
  });
  const idx = new Map(nodes.map((d, i) => [d.id, i]));
  const ls = links.map((l) => ({ a: idx.get(l.a), b: idx.get(l.b), path: l.path, w: l.w })).filter((l) => l.a != null && l.b != null);
  const ideal = Math.max(46, Math.min(90, Math.sqrt((w * hgt) / Math.max(1, n)) * 0.8));
  for (let it = 0; it < 320; it++) {
    const cool = 1 - it / 340;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      let dx = pos[i].x - pos[j].x, dy = pos[i].y - pos[j].y;
      const d2 = Math.max(dx * dx + dy * dy, 25);
      const f = (ideal * ideal) / d2;
      const d = Math.sqrt(d2);
      dx /= d; dy /= d;
      pos[i].vx += dx * f; pos[i].vy += dy * f;
      pos[j].vx -= dx * f; pos[j].vy -= dy * f;
    }
    for (const l of ls) {
      const p = pos[l.a], q = pos[l.b];
      const dx = q.x - p.x, dy = q.y - p.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const f = ((d - ideal) / d) * (l.path ? 0.04 : 0.06 + Math.min(0.06, l.w * 0.02));
      p.vx += dx * f; p.vy += dy * f;
      q.vx -= dx * f; q.vy -= dy * f;
    }
    for (const p of pos) {
      p.vx += (w / 2 - p.x) * 0.01; p.vy += (hgt / 2 - p.y) * 0.01;
      const sp = Math.hypot(p.vx, p.vy), cap = 12 * cool + 0.5;
      if (sp > cap) { p.vx *= cap / sp; p.vy *= cap / sp; }
      p.x += p.vx; p.y += p.vy;
      p.vx *= 0.6; p.vy *= 0.6;
    }
  }
  return pos.map((p) => ({ x: p.x, y: p.y }));
}

export async function brainMap({ main, setTitle, params }) {
  const d = await api.get(`/api/packs/${params.id}/map`);
  setTitle("Brain map", `/pack/${params.id}`);
  main.className = "main";
  const counts = { new: 0, learning: 0, familiar: 0, mastered: 0 };
  for (const n of d.nodes) counts[n.level]++;
  const W = 360, H = Math.max(320, Math.min(640, 160 + d.nodes.length * 16));
  const pts = layout(d.nodes, d.links, W, H);
  const at = new Map(d.nodes.map((n, i) => [n.id, pts[i]]));
  // Names under the dots while they fit; with more lessons, numbers on the dots and a key underneath.
  const showLabels = d.nodes.length <= 10;
  // Crop the drawing to the dots, with room for the names.
  const padX = showLabels ? 62 : 26, padY = 26;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const box = [Math.min(...xs) - padX, Math.min(...ys) - padY, Math.max(...xs) - Math.min(...xs) + padX * 2, Math.max(...ys) - Math.min(...ys) + padY * 2 + (showLabels ? 14 : 0)];

  const panel = h("div", { class: "card bm-panel" }, h("p", { class: "muted small", style: { margin: 0 } }, "Tap a dot to see that lesson."));
  let picked = null;
  const pick = (n, g) => {
    picked?.classList.remove("picked");
    g.classList.add("picked");
    picked = g;
    panel.replaceChildren(
      h("div", { class: "row between", style: { gap: "8px" } }, h("b", null, n.title), h("span", { class: `mastery m-${n.level}` }, MASTERY_LABEL[n.level])),
      h("p", { class: "small muted", style: { margin: "6px 0 10px" } },
        [n.learned ? "Lesson finished" : n.bitesDone ? "Lesson started" : "Not started yet", n.attempts ? `${Math.round(n.accuracy * 100)}% right over ${plural(n.attempts, "question")}` : "", n.mistakes ? plural(n.mistakes, "mistake") + " to fix" : ""].filter(Boolean).join(" · ")),
      h("div", { class: "row wrap", style: { gap: "8px" } },
        h("a", { class: "btn small", href: `/topic/${n.id}/learn`, "data-link": "" }, icon("play"), n.learned ? "Revise" : "Learn"),
        h("a", { class: "btn soft small", href: `/play/quiz/${params.id}?topic=${n.id}&count=8`, "data-link": "" }, icon("target"), "Quiz me"),
        state.config?.features?.viva !== false ? h("a", { class: "btn ghost small", href: `/pack/${params.id}/viva?topic=${n.id}`, "data-link": "" }, icon("mic"), "Oral exam") : null,
        n.mistakes ? h("a", { class: "btn ghost small", href: `/mistakes?pack=${params.id}`, "data-link": "" }, icon("refresh"), "Fix mistakes") : null));
  };

  const lines = d.links.map((l) => {
    const a = at.get(l.a), b = at.get(l.b);
    return a && b ? svg("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: l.path ? "bm-path" : "bm-link", "stroke-width": l.path ? 1.2 : Math.min(3, 1 + l.w * 0.5) }) : null;
  });
  const dots = d.nodes.map((n, i) => {
    const p = pts[i];
    const r = 11 + Math.round((n.score / 100) * 6);
    const g = svg("g", { class: `bm-node m-${n.level}`, transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`, tabindex: "0", role: "button", "aria-label": `${n.title}: ${MASTERY_LABEL[n.level]}` },
      svg("circle", { r: r + 6, class: "bm-halo" }),
      svg("circle", { r, class: "bm-dot" }),
      svg("text", { class: "bm-num", "text-anchor": "middle", dy: "0.35em" }, document.createTextNode(String(i + 1))),
      n.mistakes ? svg("circle", { r: 4, cx: r * 0.75, cy: -r * 0.75, class: "bm-alert" }) : null,
      showLabels ? svg("text", { class: "bm-label", "text-anchor": "middle", y: r + 13 }, document.createTextNode(short(n.title))) : null);
    g.addEventListener("click", () => pick(n, g));
    g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(n, g); } });
    return g;
  });
  const map = svg("svg", { viewBox: box.map((v) => v.toFixed(1)).join(" "), class: "bm-svg", role: "img", "aria-label": `Brain map of ${d.title}` }, svg("g", {}, ...lines), svg("g", {}, ...dots));
  const saveMap = h("button", { class: "btn ghost small", type: "button", onclick: () => {
    const copy = map.cloneNode(true);
    const keyHeight = d.nodes.length * 18 + 24;
    const width = Math.max(760, box[2]);
    copy.setAttribute("xmlns", NS);
    copy.setAttribute("width", String(Math.ceil(width * 1.5)));
    copy.setAttribute("height", String(Math.ceil((box[3] + keyHeight) * 1.5)));
    copy.setAttribute("viewBox", `${box[0].toFixed(1)} ${box[1].toFixed(1)} ${width.toFixed(1)} ${(box[3] + keyHeight).toFixed(1)}`);
    copy.prepend(svg("style", {}, document.createTextNode(`.bm-link{stroke:#cbd5e1;fill:none}.bm-path{stroke:#7890a8;stroke-dasharray:4 4;fill:none}.bm-node .bm-dot{stroke:#fff;stroke-width:2}.bm-node.m-mastered .bm-dot{fill:#23845d}.bm-node.m-familiar .bm-dot{fill:#2184a7}.bm-node.m-learning .bm-dot{fill:#ce8c24}.bm-node.m-new .bm-dot{fill:#8090a3}.bm-node .bm-halo{fill:#dbeafe;opacity:.45}.bm-num{fill:#fff;font:bold 11px sans-serif}.bm-label{fill:#182433;font:12px sans-serif}.bm-node.m-mastered .bm-halo{fill:#bbf7d0}.bm-node.m-learning .bm-halo{fill:#fef3c7}.bm-node.m-new .bm-halo{fill:#e2e8f0}`)));
    const y = box[1] + box[3] + 18;
    copy.append(...d.nodes.map((n, i) => svg("text", { x: box[0], y: y + i * 18, fill: "#182433", "font-size": 12, "font-family": "sans-serif" }, document.createTextNode(`${i + 1}. ${n.title} · ${MASTERY_LABEL[n.level]}${n.mistakes ? " · mistakes to fix" : ""}`))));
    const blob = new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${String(d.title).replace(/[^\p{L}\p{N}-]+/gu, "-").replace(/^-|-$/g, "").slice(0, 70) || "simrah"}-brain-map.svg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Brain map saved as an SVG image.");
  } }, icon("image"), "Save map as image");

  main.replaceChildren(
    h("h2", { class: "page-title" }, "Brain map"),
    h("p", { class: "muted", style: { marginTop: 0 } }, `${d.title}: ${plural(d.nodes.length, "lesson")}. Lines join lessons that share ideas; the faint line is the order of the course.`),
    saveMap,
    h("div", { class: "legend bm-legend" }, ["mastered", "familiar", "learning", "new"].map((l) => h("span", { class: `m-${l}` }, `${MASTERY_LABEL[l]} ${counts[l]}`)), h("span", { class: "bm-legend-alert" }, "Mistakes to fix")),
    d.next ? h("a", { class: "card bm-next", href: `/topic/${d.next.id}/learn`, "data-link": "" }, icon("compass"),
      h("span", { class: "grow" }, h("small", { class: "muted" }, "Your next best step"), h("b", null, d.next.title)), icon("next")) : null,
    h("div", { class: "card bm-card" }, map),
    panel,
    showLabels ? null : h("ol", { class: "bm-key" }, d.nodes.map((n, i) => h("li", { class: `m-${n.level}` },
      h("button", { type: "button", onclick: () => { pick(n, dots[i]); dots[i].scrollIntoView?.({ block: "center", behavior: "smooth" }); } }, h("i", null, String(i + 1)), h("span", null, n.title), n.mistakes ? h("b", { class: "bm-key-alert", title: plural(n.mistakes, "mistake") }) : null)))));
}
