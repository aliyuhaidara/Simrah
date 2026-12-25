// v1.34 a module an administrator built (Administration → Modules), as a learner sees it at /m/<slug>.
import { api } from "../api.js";
import { h, icon, scene, mdEl, toast } from "../ui.js";
import { MODULE_TONES } from "../dock.js";
import { state } from "../main.js";

const left = (at) => {
  const ms = Date.parse(at) - Date.now();
  if (!(ms > 0)) return null;
  const d = Math.floor(ms / 86_400_000), hh = Math.floor((ms % 86_400_000) / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000), s = Math.floor((ms % 60_000) / 1000);
  return [[d, "days"], [hh, "hours"], [m, "min"], [s, "sec"]];
};

/** Draws one block. Answers go to the server; what came back is drawn in place. */
export function drawBlock(b, { slug, entries = {}, preview = false, onCleanup = () => {} } = {}) {
  const post = (body) => (preview ? Promise.reject(new Error("This is a preview: open the module itself to try it.")) : api.post(`/api/m/${encodeURIComponent(slug)}/${b.id}`, body));
  switch (b.type) {
    case "heading": return h("h2", { class: "mod-h" }, b.text);
    case "text": return mdEl(b.md || "", "prose mod-text");
    case "callout": return h("div", { class: `notice ${b.tone === "warning" ? "warn" : b.tone === "success" ? "success" : "info"} mod-callout` }, mdEl(b.md || "", "prose"));
    case "divider": return h("hr", { class: "mod-hr" });
    case "faq": return h("section", { class: "mod-faq" }, b.title ? h("h3", null, b.title) : null, (b.items || []).map((x) => h("details", { class: "card mod-faq-item" }, h("summary", null, x.q), mdEl(x.a, "prose"))));
    case "table": return h("section", { class: "mod-table-wrap" }, b.title ? h("h3", null, b.title) : null, h("div", { class: "mod-table-scroll" }, h("table", { class: "mod-table" },
      b.head?.length ? h("thead", null, h("tr", null, b.head.map((c) => h("th", null, c)))) : null, h("tbody", null, (b.rows || []).map((r) => h("tr", null, r.map((c) => h("td", null, c))))))));
    case "cards": return h("section", { class: "mod-cards-wrap" }, b.title ? h("h3", null, b.title) : null, h("div", { class: "mod-cards" }, (b.items || []).map((x) => {
      const inner = [h("b", null, x.title), x.text ? h("small", { class: "muted" }, x.text) : null];
      if (!x.href) return h("div", { class: "card mod-card-link" }, ...inner);
      return h("a", { class: "card mod-card-link", href: x.href, ...(x.href.startsWith("/") ? { "data-link": "" } : { target: "_blank", rel: "noopener" }) }, ...inner);
    })));
    case "image": return b.file ? h("figure", { class: "mod-fig" }, h("img", { src: `/api/modules/media/${b.file}`, alt: b.alt || b.caption || "", loading: "lazy" }), b.caption ? h("figcaption", null, b.caption) : null) : null;
    case "video":
      if (!b.embed) return b.url ? h("a", { class: "btn soft", href: b.url, target: "_blank", rel: "noopener" }, icon("play"), b.title || "Watch the video") : null;
      return h("figure", { class: "mod-video" }, h("div", { class: "mod-video-box" }, h("iframe", { src: b.embed, title: b.title || "Video", loading: "lazy", allow: "accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen", allowfullscreen: true, referrerpolicy: "strict-origin-when-cross-origin" })), b.title ? h("figcaption", null, b.title) : null);
    case "button": {
      if (!b.href) return null;
      const inApp = b.href.startsWith("/");
      return h("a", { class: `btn ${b.style === "soft" ? "soft" : ""} mod-btn`, href: b.href, ...(inApp ? { "data-link": "" } : { target: "_blank", rel: "noopener" }) }, b.label || "Open", icon("next"));
    }
    case "countdown": {
      const box = h("div", { class: "mod-count" });
      const tick = () => {
        const l = left(b.at);
        box.replaceChildren(h("small", null, b.title || "Starts in"), l ? h("div", { class: "mod-count-row" }, l.map(([n, w]) => h("span", null, h("b", null, String(n).padStart(2, "0")), h("i", null, w)))) : h("b", { class: "mod-count-done" }, "It's time!"));
      };
      tick();
      const t = setInterval(() => (box.isConnected ? tick() : clearInterval(t)), 1000);
      onCleanup(() => clearInterval(t));
      return box;
    }
    case "checklist": {
      const done = new Set(entries[b.id]?.done || []);
      const meter = h("small", { class: "muted" });
      const count = () => (meter.textContent = `${done.size} of ${b.items.length} done`);
      count();
      return h("section", { class: "card mod-block" }, b.title ? h("h3", null, b.title) : null, meter,
        h("ul", { class: "mod-check" }, b.items.map((it, i) => {
          const box = h("input", { type: "checkbox", checked: done.has(i) });
          box.addEventListener("change", async () => {
            box.checked ? done.add(i) : done.delete(i);
            count();
            try { await post({ done: [...done] }); } catch (e) { toast(e.message); }
          });
          return h("li", null, h("label", { class: "check-row" }, box, h("span", null, it)));
        })));
    }
    case "quiz": return quiz(b, entries[b.id], post);
    case "form": return form(b, entries[b.id], post);
    case "ask": return ask(b, entries[b.id], post);
  }
  return null;
}

function quiz(b, had, post) {
  const box = h("section", { class: "card mod-block mod-quiz" });
  const picks = b.questions.map((q) => (Number.isInteger(q.picked) ? q.picked : -1));
  const draw = (result) => {
    box.replaceChildren(
      b.title ? h("h3", null, b.title) : null,
      result ? h("div", { class: `mod-score ${result.passed === false ? "low" : ""}` }, h("b", null, `${result.score}%`), h("span", null, `${result.right} of ${result.of} right${result.passed === true ? " · passed" : result.passed === false ? " · not yet: try again" : ""}`)) : null,
      ...b.questions.map((q, i) => h("div", { class: "mod-q" },
        h("p", { class: "mod-q-text" }, h("b", null, `${i + 1}. `), q.q),
        h("div", { class: "mod-opts" }, q.options.map((o, j) => {
          const r = result?.questions?.[i];
          const cls = r ? (j === r.answer ? " right" : j === r.picked ? " wrong" : "") : picks[i] === j ? " picked" : "";
          return h("button", { class: "mod-opt" + cls, type: "button", disabled: !!result, "aria-pressed": String(picks[i] === j), onclick: () => { picks[i] = j; draw(null); } }, o);
        })),
        result?.questions?.[i]?.why ? h("p", { class: "small muted mod-why" }, result.questions[i].why) : null)),
      result ? h("button", { class: "btn soft", type: "button", onclick: () => { picks.fill(-1); draw(null); } }, icon("refresh"), "Try again")
        : h("button", { class: "btn", type: "button", onclick: async (e) => {
          if (picks.some((p) => p < 0) && !confirm("Some questions have no answer. Mark it anyway?")) return;
          e.target.disabled = true;
          try { draw(await post({ answers: picks })); box.scrollIntoView({ block: "start", behavior: "smooth" }); } catch (err) { e.target.disabled = false; toast(err.message); }
        } }, icon("check"), "Mark my answers"));
  };
  if (had && b.questions[0]?.answer !== undefined) draw({ score: had.score, right: had.right, of: had.of, passed: null, questions: b.questions.map((q) => ({ answer: q.answer, why: q.why, picked: q.picked })) });
  else draw(null);
  return box;
}

function form(b, had, post) {
  const box = h("section", { class: "card mod-block mod-form" });
  const vals = { ...(had?.values || {}) };
  const sent = (thanks) => box.replaceChildren(b.title ? h("h3", null, b.title) : null, h("div", { class: "notice success" }, icon("check"), " ", thanks), b.editable !== false ? h("button", { class: "btn ghost small", type: "button", onclick: draw }, icon("pencil"), "Change my answers") : null);
  function draw() {
    const inputs = b.fields.map((f) => {
      const v = vals[f.id];
      const id = `mf-${b.id}-${f.id}`;
      let el;
      if (f.type === "long") el = h("textarea", { class: "input", id, rows: 4, maxlength: 5000 }, v || "");
      else if (f.type === "choice") el = h("select", { class: "input", id }, h("option", { value: "" }, "Choose…"), f.options.map((o) => h("option", { value: o, selected: v === o }, o)));
      else if (f.type === "multi") el = h("div", { class: "mod-multi", id }, f.options.map((o) => h("label", { class: "check-row" }, h("input", { type: "checkbox", value: o, checked: Array.isArray(v) && v.includes(o) }), h("span", null, o))));
      else if (f.type === "rating") el = h("div", { class: "mod-rate", id, role: "radiogroup" }, [1, 2, 3, 4, 5].map((n) => h("button", { type: "button", class: "mod-star", "aria-pressed": String(Number(v) >= n), "aria-label": `${n} of 5`, onclick: (e) => { vals[f.id] = n; [...e.currentTarget.parentNode.children].forEach((x, i) => x.setAttribute("aria-pressed", String(i < n))); } }, icon("star"))));
      else el = h("input", { class: "input", id, type: { number: "number", email: "email", phone: "tel", date: "date" }[f.type] || "text", value: v ?? "", maxlength: 300 });
      return { f, el };
    });
    const read = () => {
      for (const { f, el } of inputs) {
        if (f.type === "multi") vals[f.id] = [...el.querySelectorAll("input:checked")].map((x) => x.value);
        else if (f.type !== "rating") vals[f.id] = el.value;
      }
    };
    const btn = h("button", { class: "btn", type: "submit" }, icon("send"), b.submit || "Send");
    box.replaceChildren(h("form", { class: "stack", onsubmit: async (e) => {
      e.preventDefault();
      read();
      btn.disabled = true;
      try { const r = await post({ values: vals }); sent(r.thanks); } catch (err) { toast(err.message); } finally { btn.disabled = false; }
    } },
    b.title ? h("h3", null, b.title) : null, b.intro ? h("p", { class: "muted small" }, b.intro) : null,
    inputs.map(({ f, el }) => h("div", { class: "field" }, h("label", { for: el.id }, f.label, f.required ? h("b", { class: "mod-req", "aria-label": "required" }, " *") : null), f.hint ? h("small", { class: "muted" }, f.hint) : null, el)),
    btn));
  }
  if (had) sent(b.thanks || "You've sent this. Thank you!"); else draw();
  return box;
}

function ask(b, had, post) {
  const ta = h("textarea", { class: "input", rows: 3, placeholder: b.placeholder || "Ask anything…", maxlength: 3000 });
  const out = h("div", { class: "mod-answer" }, had?.answer ? [h("p", { class: "tiny muted" }, `You asked: ${had.last}`), mdEl(had.answer)] : null);
  const btn = h("button", { class: "btn", type: "button" }, icon("sparkle"), b.button || `Ask ${state.config?.assistantName || "Simrah"}`);
  btn.addEventListener("click", async () => {
    if (ta.value.trim().length < 4) return toast("Write your question first.");
    btn.disabled = true;
    out.replaceChildren(h("p", { class: "muted" }, h("i", { class: "boot-mark small" }), " Thinking…"));
    try { const r = await post({ text: ta.value }); out.replaceChildren(mdEl(r.answer)); } catch (e) { out.replaceChildren(h("p", { class: "notice error small" }, e.message)); } finally { btn.disabled = false; }
  });
  return h("section", { class: "card mod-block mod-ask" }, h("h3", null, icon("sparkle"), " ", b.title || `Ask ${state.config?.assistantName || "Simrah"}`), ta, btn, out);
}

export function moduleHero(m) {
  const [a, c] = MODULE_TONES[m.tone] || MODULE_TONES.teal;
  return h("header", { class: "mod-hero", style: { "--t1": a, "--t2": c } }, h("span", { class: "mod-hero-ico" }, icon(m.icon || "sparkle")), h("div", null, h("h1", null, m.name), m.blurb ? h("p", null, m.blurb) : null));
}

export async function modulePage({ main, params, setTitle, onCleanup }) {
  const m = await api.get(`/api/m/${encodeURIComponent(params.slug)}`);
  setTitle(m.name, "/");
  const cleanups = [];
  onCleanup(() => cleanups.forEach((f) => f()));
  main.className = "main mod-page";
  main.replaceChildren(
    m.draft ? h("p", { class: "notice warn small" }, icon("eye"), " A draft: only administrators can see this. ", state.user?.role === "admin" ? h("a", { href: "/admin/modules", "data-link": "" }, "Open Modules") : null) : null,
    moduleHero(m),
    h("div", { class: "mod-blocks" }, m.blocks.map((b) => drawBlock(b, { slug: m.slug, entries: m.entries, onCleanup: (f) => cleanups.push(f) }))),
    m.blocks.length ? null : h("div", { class: "empty" }, scene("empty"), h("p", { class: "muted" }, "Nothing here yet.")));
}
