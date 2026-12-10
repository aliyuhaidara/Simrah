// 3D Lab → Visual lessons: real, freely licensed images (Wikimedia Commons, with credit) and a full written lesson.
import { h, icon, toast } from "../ui.js";
import { api } from "../api.js";
import { exportButton, heading, para } from "../export.js";
import { lessonPlayer, movingPictures, teacherVideos } from "./lessonPlayer.js";
import { state } from "../main.js";
import { videoMaker, videoAdmin } from "./aiVideo.js";

const KEY = "simrah.visual-lessons.v1";
const loadAll = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };
const saveAll = (rows) => { try { localStorage.setItem(KEY, JSON.stringify(rows.slice(0, 20))); return true; } catch { return false; } };
const EXAMPLES = ["How a pickup truck works", "Electrical distribution board", "The human heart", "Parts of a plant cell", "The water cycle", "How a solar panel system works", "Inside a smartphone", "Layers of the Earth"];

/** Zoomable, pannable image viewer: drag to move, wheel or pinch to zoom, double-click to toggle, buttons for keyboards. */
function viewer() {
  const img = h("img", { class: "vl-img", alt: "", draggable: "false", decoding: "async" });
  const frame = h("div", { class: "vl-frame", tabindex: "0", "aria-label": "Image viewer. Drag to move, scroll or pinch to zoom." }, img);
  let z = 1, x = 0, y = 0; const pts = new Map(); let pinch = 0;
  const apply = () => { img.style.transform = `translate(${x}px,${y}px) scale(${z})`; };
  const clamp = () => { z = Math.max(1, Math.min(6, z)); if (z === 1) { x = 0; y = 0; } };
  const reset = () => { z = 1; x = 0; y = 0; apply(); };
  frame.addEventListener("pointerdown", (e) => { frame.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); frame.classList.add("grab"); });
  frame.addEventListener("pointermove", (e) => {
    const p = pts.get(e.pointerId); if (!p) return;
    if (pts.size === 2) { pts.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { z *= d / pinch; clamp(); apply(); } pinch = d; return; }
    x += e.clientX - p[0]; y += e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); if (z > 1) apply();
  });
  const up = (e) => { pts.delete(e.pointerId); pinch = 0; if (!pts.size) frame.classList.remove("grab"); };
  frame.addEventListener("pointerup", up); frame.addEventListener("pointercancel", up);
  frame.addEventListener("wheel", (e) => { e.preventDefault(); z *= e.deltaY < 0 ? 1.12 : 0.89; clamp(); apply(); }, { passive: false });
  frame.addEventListener("dblclick", () => { z = z > 1 ? 1 : 2.5; clamp(); apply(); });
  frame.addEventListener("keydown", (e) => { if (e.key === "+" || e.key === "=") { z *= 1.2; } else if (e.key === "-") { z /= 1.2; } else if (e.key === "0") { reset(); return; } else if (e.key.startsWith("Arrow")) { const d = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key]; x += d[0]; y += d[1]; } else return; e.preventDefault(); clamp(); apply(); });
  const tools = h("div", { class: "vl-tools" },
    h("button", { type: "button", "aria-label": "Zoom in", onclick: () => { z *= 1.3; clamp(); apply(); } }, "+"),
    h("button", { type: "button", "aria-label": "Zoom out", onclick: () => { z /= 1.3; clamp(); apply(); } }, "−"),
    h("button", { type: "button", "aria-label": "Reset zoom", onclick: reset }, "⟲"),
    h("button", { type: "button", "aria-label": "Full screen", onclick: () => { const f = frame.parentElement; if (document.fullscreenElement) document.exitFullscreen(); else f.requestFullscreen?.(); } }, "⛶"));
  return { el: h("div", { class: "vl-viewer" }, frame, tools), set(src, alt) { img.alt = alt || ""; img.src = src; reset(); } };
}

function lessonDoc(L, images) {
  const b = [para(L.overview.join("\n\n"))];
  if (L.parts.length) b.push(heading("Parts to look for", 3), ...L.parts.map((p) => para(`${p.name}: ${p.role}`)));
  if (L.howItWorks.length) b.push(heading("How it works", 3), ...L.howItWorks.map((s, i) => para(`${i + 1}. ${s.title}\n${s.detail}`)));
  if (L.keyIdeas.length) b.push(heading("Key ideas", 3), ...L.keyIdeas.map((k) => para(`${k.idea}: ${k.explanation}`)));
  if (L.realWorld.length) b.push(heading("In the real world", 3), ...L.realWorld.map((k) => para(`${k.example}: ${k.detail}`)));
  if (L.mistakes.length) b.push(heading("Common mistakes", 3), ...L.mistakes.map((m) => para(m)));
  if (L.examTips.length) b.push(heading("Exam tips", 3), ...L.examTips.map((m) => para(m)));
  if (L.glossary.length) b.push(heading("Glossary", 3), ...L.glossary.map((g) => para(`${g.term}: ${g.meaning}`)));
  if (L.quiz.length) b.push(heading("Check yourself", 3), ...L.quiz.map((q, i) => para(`${i + 1}. ${q.q}\nAnswer: ${q.a}`)));
  if (images.length) b.push(heading("Image credits", 3), ...images.map((i) => para(`${i.title} · ${i.attribution} · ${i.sourceUrl}`)));
  return { title: L.title, kind: "3D Lab · visual lesson", blocks: b };
}

export function visualLessons({ aiOn = true } = {}) {
  const ask = h("textarea", { class: "input", rows: 2, maxlength: 600, placeholder: "What do you want to see and understand? e.g. How a pickup truck works", "aria-label": "Topic" });
  const ill = h("input", { type: "checkbox" });
  const illLabel = h("label", { class: "tdl-check vl-ill", hidden: true }, ill, h("span", { class: "vl-ill-text" }, "Also create an AI illustration"));
  api.get("/api/ai-studio", { noOffline: true }).then((s) => { if (s?.image) { illLabel.querySelector(".vl-ill-text").textContent = `Also create an AI illustration (about ₦${Math.round(s.imageNgn || 0).toLocaleString()} per image, from your usage credit)`; illLabel.hidden = false; } }).catch(() => {});
  const out = h("div", { class: "vl-out", "aria-live": "polite" });
  const saved = h("div", { class: "tdl-projects" });
  const btn = h("button", { class: "btn big", type: "button" }, icon("sparkle"), "Show me and teach me");
  const chips = h("div", { class: "tdl-examples" }, EXAMPLES.map((t) => h("button", { type: "button", class: "tdl-chip small", onclick: () => { ask.value = t; ask.focus(); } }, t)));

  const section = (title, body, cls = "") => h("section", { class: `card vl-sec ${cls}` }, h("h3", null, title), body);

  function render(data) {
    const { lesson: L, images, illustration, illustrationError } = data, videos = data.videos || [];
    const all = [...(illustration ? [{ title: `AI illustration: ${L.title}`, imageUrl: illustration, ai: true, attribution: "Created for you by Simrah's image AI. Illustrative, not a photograph." }] : []), ...images];
    const view = viewer(), cap = h("p", { class: "vl-cap" });
    const thumbs = h("div", { class: "vl-thumbs", role: "list" });
    const show = (i) => {
      const im = all[i]; view.set(im.imageUrl, im.title);
      cap.replaceChildren(h("b", null, im.title), h("br"), h("small", null, im.attribution, im.sourceUrl ? [" · ", h("a", { href: im.sourceUrl, target: "_blank", rel: "noopener noreferrer" }, "Source and licence")] : ""), im.ai ? [" ", h("a", { href: im.imageUrl, download: `${L.title.slice(0, 40)}.webp`, class: "vl-dl" }, "Download")] : null);
      [...thumbs.children].forEach((t, k) => t.classList.toggle("on", k === i));
    };
    all.forEach((im, i) => thumbs.append(h("button", { type: "button", role: "listitem", class: "vl-thumb", "aria-label": `Show image ${i + 1}: ${im.title}`, onclick: () => show(i) }, h("img", { src: im.imageUrl, alt: "", loading: "lazy" }), im.ai ? h("em", null, "AI") : null)));
    const media = all.length
      ? h("section", { class: "card vl-media" }, view.el, cap, all.length > 1 ? thumbs : null, h("p", { class: "tiny muted" }, "Pinch, scroll or double-click to zoom in on the detail. Real images come from Wikimedia Commons and are credited to their creators."))
      : h("section", { class: "card vl-media" }, h("p", { class: "vl-none" }, "No suitable free images were found for this topic. The full lesson is below. Try different words (for example “cutaway diagram of …”) for pictures."));
    const num = (items, fn) => h("ol", { class: "vl-steps" }, items.map((x, i) => h("li", null, h("span", { class: "vl-n" }, String(i + 1)), fn(x))));
    out.replaceChildren(
      h("div", { class: "vl-title" }, h("h2", null, L.title), h("div", { class: "vl-actions" }, exportButton(() => lessonDoc(L, images), { label: "Save lesson as PDF or Word" }), h("button", { type: "button", class: "btn soft small", onclick: () => { const rows = loadAll().filter((r) => r.lesson.title !== L.title); rows.unshift({ lesson: L, images, videos, adminVideos: data.adminVideos || [], sources: data.sources || [], saved: Date.now() }); toast(saveAll(rows) ? "Lesson saved on this device" : "Could not save. Check device storage."); drawSaved(); } }, icon("save"), "Save lesson"))),
      illustrationError ? h("p", { class: "vl-warn" }, illustrationError) : null,
      media,
      lessonPlayer(L, [...(illustration ? [{ title: L.title, imageUrl: illustration }] : []), ...images], { voice: !!data.voice }),
      teacherVideos(data.adminVideos),
      videoMaker({ title: "Make a video of this lesson", lead: "Simrah can create a short AI animation of this topic.", prompt: `A short educational animation explaining ${L.title}. ${(L.howItWorks || []).slice(0, 3).map((x) => x.title).join(", ")}.`.slice(0, 600) }),
      movingPictures(videos, images),
      section("Overview", h("div", null, L.overview.map((t) => h("p", null, t)))),
      L.parts.length ? section("Parts to look for", h("div", { class: "vl-parts" }, L.parts.map((p, i) => h("div", { class: "vl-part" }, h("span", { class: "vl-n" }, String(i + 1)), h("div", null, h("b", null, p.name), h("p", null, p.role)))))) : null,
      L.howItWorks.length ? section("How it works, step by step", num(L.howItWorks, (s) => h("div", null, h("b", null, s.title), h("p", null, s.detail)))) : null,
      L.keyIdeas.length ? section("Key ideas", h("div", { class: "vl-ideas" }, L.keyIdeas.map((k) => h("div", { class: "vl-idea" }, h("b", null, k.idea), h("p", null, k.explanation))))) : null,
      L.realWorld.length ? section("In the real world", h("div", { class: "vl-ideas" }, L.realWorld.map((k) => h("div", { class: "vl-idea" }, h("b", null, k.example), h("p", null, k.detail))))) : null,
      L.mistakes.length ? section("Common mistakes", h("ul", null, L.mistakes.map((m) => h("li", null, m))), "vl-warnbox") : null,
      L.examTips.length ? section("Exam tips", h("ul", null, L.examTips.map((m) => h("li", null, m)))) : null,
      L.glossary.length ? section("Glossary", h("dl", { class: "vl-gloss" }, L.glossary.flatMap((g) => [h("dt", null, g.term), h("dd", null, g.meaning)]))) : null,
      (data.sources || []).length ? section("Sources", h("ul", { class: "vl-src" }, data.sources.map((w) => h("li", null, h("a", { href: w.url, target: "_blank", rel: "noopener noreferrer" }, w.title || w.url)))), "") : null,
      L.quiz.length ? section("Check yourself", h("div", { class: "vl-quiz" }, L.quiz.map((q, i) => h("details", null, h("summary", null, `${i + 1}. ${q.q}`), h("p", null, q.a))))) : null);
    if (all.length) show(0);
    out.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  btn.onclick = async () => {
    const request = ask.value.trim();
    if (request.length < 3) return toast("Tell Simrah what you want to see.");
    if (!aiOn) return toast("Simrah's AI is switched off right now.");
    btn.disabled = true; btn.lastChild.textContent = "Finding images and writing your lesson…";
    out.replaceChildren(h("div", { class: "skeleton", style: { height: "280px" } }), h("p", { class: "muted" }, "This can take up to a minute because the lesson is detailed."));
    try { render(await api.post("/api/3d-lab/lesson", { request, illustrate: ill.checked && !illLabel.hidden })); }
    catch (e) { out.replaceChildren(h("p", { class: "vl-warn" }, e.message || "That didn't work. Try again.")); }
    finally { btn.disabled = false; btn.lastChild.textContent = "Show me and teach me"; }
  };

  function drawSaved() {
    const rows = loadAll();
    saved.replaceChildren(...(rows.length ? rows.map((r, i) => h("div", { class: "tdl-project" }, h("span", null, h("b", null, r.lesson.title), h("small", null, `${r.images.length} images · ${new Date(r.saved).toLocaleDateString()}`)),
      h("button", { class: "btn ghost small", type: "button", onclick: () => render({ lesson: r.lesson, images: r.images, videos: r.videos || [], adminVideos: r.adminVideos || [], sources: r.sources || [], illustration: null, illustrationError: "" }) }, "Open"),
      h("button", { class: "btn ghost small", type: "button", "aria-label": `Remove ${r.lesson.title}`, onclick: () => { const x = loadAll(); x.splice(i, 1); saveAll(x); drawSaved(); } }, "Remove"))) : [h("p", { class: "muted" }, "Saved lessons appear here, and open offline text-first.")]));
  }
  drawSaved();
  return h("div", { class: "vl" },
    h("section", { class: "card vl-ask" }, h("h3", null, "See it. Understand it."), h("p", { class: "muted" }, "Type any topic. Simrah finds real pictures and diagrams and teaches it in full, step by step."), ask, chips, illLabel, btn),
    out,
    state.user?.role === "admin" ? adminVideos() : null,
    h("section", { class: "tdl-saved" }, h("h3", null, "Saved lessons"), saved));
}

/** Administrators add the videos that appear in matching lessons: YouTube, Vimeo or a direct file link, tagged by topic. */
function adminVideos() {
  const list = h("div", { class: "av-list" }), title = h("input", { class: "input", maxlength: 120, placeholder: "Title, e.g. How the heart pumps blood", "aria-label": "Video title" });
  const url = h("input", { class: "input", type: "url", placeholder: "https://youtu.be/… or Vimeo or .mp4 link", "aria-label": "Video link" });
  const topics = h("input", { class: "input", placeholder: "Topics, comma separated: heart, circulation (use * for every lesson)", "aria-label": "Topics" });
  const note = h("input", { class: "input", maxlength: 240, placeholder: "Short note for learners (optional)", "aria-label": "Note" });
  const add = h("button", { class: "btn", type: "button" }, icon("plus"), "Add video");
  const draw = (rows) => list.replaceChildren(...(rows.length ? rows.map((v) => h("div", { class: "tdl-project" }, h("span", null, h("b", null, v.title), h("small", null, `${v.kind} · ${v.topics.join(", ")}`)),
    h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (!confirm(`Remove "${v.title}"?`)) return; try { draw((await api.del(`/api/admin/lesson-videos/${v.id}`)).videos); } catch (e) { toast(e.message); } } }, "Remove"))) : [h("p", { class: "muted small" }, "No videos added yet.")]));
  add.onclick = async () => {
    add.disabled = true;
    try { const r = await api.post("/api/admin/lesson-videos", { title: title.value, url: url.value, topics: topics.value, note: note.value }); draw(r.videos); title.value = url.value = topics.value = note.value = ""; toast("Video added. It shows in lessons on those topics."); }
    catch (e) { toast(e.message); } finally { add.disabled = false; }
  };
  const box = h("details", { class: "card vl-sec av" }, h("summary", null, h("b", null, "Admin: add videos to visual lessons")),
    h("p", { class: "muted small" }, "Learners see these videos in any lesson whose topic matches. Only YouTube, Vimeo and direct https video files are accepted."),
    h("div", { class: "av-form" }, title, url, topics, note, add), list, videoAdmin());
  box.addEventListener("toggle", async () => { if (box.open && !box.dataset.l) { box.dataset.l = "1"; try { draw((await api.get("/api/admin/lesson-videos")).videos); } catch (e) { toast(e.message); } } });
  return box;
}
