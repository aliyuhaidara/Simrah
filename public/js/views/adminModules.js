// v1.34 Administration → Modules: build a new part of the app from blocks, with no code and no update.
import { api } from "../api.js";
import { confirmDialog, h, icon, plural, sheet, toast } from "../ui.js";
import { go, refreshUser, state } from "../main.js";
import { MODULE_TONES } from "../dock.js";
import { drawBlock, moduleHero } from "./module.js";

const PLACE = { grow: "Grow menu", study: "Study menu", home: "Dashboard card", link: "Link only" };
const PLACE_NOTE = { grow: "A tile in the Grow tray (and the side menu).", study: "A tile in the Study tray.", home: "A card on everyone's Dashboard.", link: "Not in any menu: share its link (in a message, WhatsApp or a button in another module)." };
const TYPES = { secondary: "Secondary", university: "University", tertiary: "Poly / college", professional: "Professional", both: "Work + study" };
const FAITH = { islam: "Islam", christianity: "Christianity", personal: "Personal" };
const FIELD = { text: "Short answer", long: "Long answer", choice: "One choice", multi: "Several choices", number: "Number", email: "Email", phone: "Phone", date: "Date", rating: "Rating (1–5 stars)" };
const BLOCK_ICON = { heading: "summary", text: "paper", callout: "bulb", image: "image", video: "play", button: "next", countdown: "clock", divider: "minus", checklist: "check", quiz: "target", form: "pencil", ask: "sparkle", faq: "help", table: "layers", cards: "group" };
const BLOCK_NOTE = { heading: "A title", text: "Paragraphs, lists and links", callout: "A coloured note", image: "A picture you upload", video: "YouTube or Vimeo", button: "A link to a page or site", countdown: "Days, hours, minutes to a date", divider: "A line", checklist: "Learners tick items off", quiz: "Multiple choice, marked", form: "Questions; download the answers", ask: "Simrah answers with your brief", faq: "Tap-to-open questions", table: "Rows and columns", cards: "Tiles that link to pages" };
const when = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const localInput = (iso) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const fromLocal = (v) => (v ? new Date(v).toISOString() : null);
const statusOf = (m) => (m.status !== "live" ? ["Draft", "warn"] : m.endsAt && Date.parse(m.endsAt) <= Date.now() ? ["Ended", ""] : m.startsAt && Date.parse(m.startsAt) > Date.now() ? [`From ${when(m.startsAt)}`, "accent"] : ["Live", "good"]);
const videoOk = (u) => /(youtube\.com\/(watch|shorts|embed|live)|youtu\.be\/|vimeo\.com\/)/.test(u || "");

async function pickTemplate(templates) {
  return sheet("New module", (done) => h("div", { class: "stack" },
    h("p", { class: "muted small", style: { margin: 0 } }, "Start from a ready-made page and change anything, or from a blank one."),
    h("div", { class: "mb-templates" }, templates.map((t) => h("button", { class: "mb-tpl", type: "button", onclick: () => done(t.id) }, h("span", { class: "tt-ico" }, icon(t.icon)), h("b", null, t.name), h("small", null, t.blurb))))));
}

export async function adminModules({ main, setTitle }) {
  setTitle("Modules", "/admin");
  main.className = "main wide admin-page";
  const d = await api.get("/api/admin/modules");
  const file = h("input", { type: "file", accept: ".json,application/json", class: "sr-only" });
  file.addEventListener("change", async () => {
    const f = file.files[0];
    if (!f) return;
    try { const r = await api.post("/api/admin/modules/import", JSON.parse(await f.text())); toast(`Imported "${r.module.name}" as a draft`); go(`/admin/modules/${r.module.id}`); } catch (e) { toast(e instanceof SyntaxError ? "That file isn't a module file." : e.message); }
  });
  const create = async () => {
    const t = await pickTemplate(d.templates);
    if (!t) return;
    try { const r = await api.post("/api/admin/modules", { template: t }); go(`/admin/modules/${r.module.id}`); } catch (e) { toast(e.message); }
  };
  const card = (m) => {
    const [label, tone] = statusOf(m);
    const [a, b] = MODULE_TONES[m.tone] || MODULE_TONES.teal;
    return h("div", { class: "card mb-card", style: { "--t1": a, "--t2": b } },
      h("a", { class: "mb-card-main", href: `/admin/modules/${m.id}`, "data-link": "" },
        h("span", { class: "mod-card-ico" }, icon(m.icon)),
        h("span", { class: "grow" }, h("b", null, m.name, " ", h("span", { class: `pill ${tone}` }, label)), h("small", { class: "muted" }, `${PLACE[m.place]} · /m/${m.slug} · ${plural(m.blocks, "block")}`),
          h("small", { class: "mb-stats" }, `${plural(m.learners, "learner")} opened it · ${plural(m.views, "view")} · ${plural(m.entries, "answer")}`)),
        icon("next")),
      h("div", { class: "row wrap mb-card-actions" },
        h("a", { class: "btn ghost small", href: `/m/${m.slug}`, "data-link": "" }, icon("eye"), "Open"),
        h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { const r = await api.post(`/api/admin/modules/${m.id}/duplicate`, {}); toast("Copied as a draft"); go(`/admin/modules/${r.module.id}`); } catch (e) { toast(e.message); } } }, icon("copy"), "Duplicate"),
        h("a", { class: "btn ghost small", href: `/api/admin/modules/${m.id}/export`, download: "" }, icon("download"), "Export"),
        h("button", { class: "btn ghost small danger-text", type: "button", onclick: async () => {
          if (!(await confirmDialog(`Delete "${m.name}"?`, "The page and everything learners sent from it are deleted. Export it first if you may want it back.", "Delete", true))) return;
          try { await api.del(`/api/admin/modules/${m.id}`); toast("Deleted"); await refreshUser(); adminModules({ main, setTitle }); } catch (e) { toast(e.message); }
        } }, icon("trash"), "Delete")));
  };
  main.replaceChildren(
    h("h2", { class: "page-title" }, icon("puzzle"), " Modules"),
    h("p", { class: "lead" }, "Build a new part of the app yourself, with no code and no update: a page of text, pictures, videos and buttons, with checklists, quizzes, forms whose answers you download, countdowns, and an Ask Simrah box that follows your own brief. Choose where it shows (Study, Grow, the Dashboard, or only by its link), who sees it, and when."),
    h("div", { class: "row wrap", style: { gap: "8px", marginBottom: "14px" } },
      h("button", { class: "btn", type: "button", onclick: create }, icon("plus"), "New module"),
      h("label", { class: "btn soft", for: "mb-import" }, icon("upload"), "Import a module"), Object.assign(file, { id: "mb-import" })),
    d.modules.length ? h("div", { class: "stack" }, d.modules.map(card))
      : h("div", { class: "card empty" }, icon("puzzle"), h("h3", null, "No modules yet"), h("p", { class: "muted" }, "Try a learner survey, a weekly quiz, an event with a sign-up form, an AI coach or a resource hub."), h("button", { class: "btn", type: "button", onclick: create }, icon("plus"), "Build the first one")));
}

/* ---------- the editor ---------- */

export async function moduleEditor({ main, params, setTitle, onCleanup }) {
  setTitle("Edit module", "/admin/modules");
  main.className = "main wide admin-page mb-editor";
  main.dataset.norename = "";
  const [{ module: start, origin }, meta] = await Promise.all([api.get(`/api/admin/modules/${params.id}`), api.get("/api/admin/modules")]);
  let m = structuredClone(start);
  let dirty = false;
  let tab = "blocks";
  const saveBtn = h("button", { class: "btn", type: "button" }, icon("check"), "Save");
  const dirtyNote = h("small", { class: "muted mb-dirty" });
  const touch = () => { dirty = true; dirtyNote.textContent = "Not saved yet"; saveBtn.classList.add("pulse"); };
  const save = async (patch = {}) => {
    saveBtn.disabled = true;
    try {
      const r = await api.put(`/api/admin/modules/${m.id}`, { ...m, ...patch });
      m = r.module; dirty = false; dirtyNote.textContent = `Saved ${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`; saveBtn.classList.remove("pulse");
      toast("Saved");
      refreshUser().catch(() => {});
      draw();
      return true;
    } catch (e) { toast(e.message); return false; } finally { saveBtn.disabled = false; }
  };
  saveBtn.addEventListener("click", () => save());
  const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); save(); } };
  const onLeave = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
  addEventListener("keydown", onKey);
  addEventListener("beforeunload", onLeave);
  onCleanup(() => { removeEventListener("keydown", onKey); removeEventListener("beforeunload", onLeave); });

  const body = h("div", { class: "mb-body" });
  const tabs = h("div", { class: "seg mb-tabs", role: "tablist" });

  const field = (label, el, note) => h("label", { class: "field" }, h("span", null, label), el, note ? h("small", { class: "muted" }, note) : null);
  const input = (obj, key, attrs = {}) => { const el = h("input", { class: "input", value: obj[key] ?? "", ...attrs }); el.addEventListener("input", () => { obj[key] = el.value; touch(); }); return el; };
  const area = (obj, key, attrs = {}) => { const el = h("textarea", { class: "input", rows: 4, ...attrs }, obj[key] ?? ""); el.addEventListener("input", () => { obj[key] = el.value; touch(); }); return el; };
  const select = (obj, key, opts, after) => { const el = h("select", { class: "input" }, Object.entries(opts).map(([v, l]) => h("option", { value: v, selected: String(obj[key] ?? "") === v }, l))); el.addEventListener("change", () => { obj[key] = el.value; touch(); after?.(); }); return el; };
  const check = (obj, key, label) => { const el = h("input", { type: "checkbox", checked: !!obj[key] }); el.addEventListener("change", () => { obj[key] = el.checked; touch(); }); return h("label", { class: "check-row" }, el, h("span", null, label)); };

  /* each kind of block */
  function blockBody(b) {
    switch (b.type) {
      case "heading": return field("Heading", input(b, "text", { maxlength: 160 }));
      case "text": return field("Text", area(b, "md", { rows: 6 }), "Markdown: **bold**, *italic*, - lists, [a link](https://…) or [a page](/library).");
      case "callout": return h("div", { class: "stack" }, field("Colour", select(b, "tone", { info: "Blue: information", success: "Green: good news", warning: "Amber: take care" })), field("Text", area(b, "md", { rows: 3 })));
      case "divider": return h("p", { class: "tiny muted", style: { margin: 0 } }, "A line between parts of the page.");
      case "image": {
        const prev = h("div", { class: "mb-img" }, b.file ? h("img", { src: `/api/modules/media/${b.file}`, alt: "" }) : h("small", { class: "muted" }, "No picture yet"));
        const f = h("input", { type: "file", accept: "image/*", class: "sr-only", id: `img-${b.id}` });
        f.addEventListener("change", async () => {
          const file = f.files[0];
          if (!file) return;
          if (file.size > 3 * 1048576) return toast("Choose a picture under 3 MB.");
          try { const r = await api.post("/api/admin/modules/media", file, { headers: { "content-type": file.type || "application/octet-stream" } }); b.file = r.file; touch(); prev.replaceChildren(h("img", { src: `/api/modules/media/${r.file}`, alt: "" })); } catch (e) { toast(e.message); }
        });
        return h("div", { class: "stack" }, prev, h("label", { class: "btn soft small", for: f.id }, icon("upload"), b.file ? "Change picture" : "Choose a picture"), f, field("Caption (optional)", input(b, "caption", { maxlength: 300 })), field("Describe it for screen readers", input(b, "alt", { maxlength: 200 })));
      }
      case "video": {
        const hint = h("small", { class: "muted" });
        const url = input(b, "url", { placeholder: "https://www.youtube.com/watch?v=…", inputmode: "url" });
        const tell = () => (hint.textContent = !b.url ? "Paste a YouTube or Vimeo link." : videoOk(b.url) ? "✓ It plays inside the app." : "Not YouTube or Vimeo: learners get a button that opens it.");
        url.addEventListener("input", tell); tell();
        return h("div", { class: "stack" }, h("label", { class: "field" }, h("span", null, "Video link"), url, hint), field("Title (optional)", input(b, "title", { maxlength: 160 })));
      }
      case "button": return h("div", { class: "pe-grid" }, field("Label", input(b, "label", { maxlength: 60, placeholder: "Open the Library" })), field("Goes to", input(b, "href", { placeholder: "/catalogue or https://…" }), "A page in the app starts with /, another site with https://"), field("Style", select(b, "style", { solid: "Filled", soft: "Soft" })));
      case "countdown": {
        const el = h("input", { class: "input", type: "datetime-local", value: localInput(b.at) });
        el.addEventListener("change", () => { b.at = fromLocal(el.value); touch(); });
        return h("div", { class: "pe-grid" }, field("Label", input(b, "title", { placeholder: "Starts in" })), field("Counts down to", el));
      }
      case "faq": case "cards": {
        const cards = b.type === "cards";
        const ta = h("textarea", { class: "input", rows: 8, placeholder: cards ? "Title | short text | link  (one per line)" : "Question | answer  (one per line)" },
          (b.items || []).map((x) => cards ? [x.title, x.text, x.href].join(" | ") : `${x.q} | ${x.a}`).join("\n"));
        ta.addEventListener("input", () => { b.items = ta.value.split("\n").map((l) => l.split("|").map((x) => x.trim())).filter((p) => p[0]).map((p) => cards ? { title: p[0], text: p[1] || "", href: p[2] || "" } : { q: p[0], a: p.slice(1).join(" | ") }); touch(); });
        return h("div", { class: "stack" }, field("Title", input(b, "title")), field(cards ? "Tiles, one per line" : "Questions, one per line", ta));
      }
      case "table": {
        const ta = h("textarea", { class: "input", rows: 8, placeholder: "First line: column names, separated by |\nThen one row per line" }, [(b.head || []).join(" | "), ...(b.rows || []).map((r) => r.join(" | "))].filter(Boolean).join("\n"));
        ta.addEventListener("input", () => { const ls = ta.value.split("\n").map((l) => l.split("|").map((x) => x.trim())).filter((r) => r.some(Boolean)); b.head = ls[0] || []; b.rows = ls.slice(1); touch(); });
        return h("div", { class: "stack" }, field("Title", input(b, "title")), field("Table", ta, "The first line is the heading row."));
      }
      case "checklist": {
        const ta = h("textarea", { class: "input", rows: 5, placeholder: "One item per line" }, (b.items || []).join("\n"));
        ta.addEventListener("input", () => { b.items = ta.value.split("\n").map((x) => x.trim()).filter(Boolean); touch(); });
        return h("div", { class: "stack" }, field("Title", input(b, "title")), field("Items, one per line", ta, "Each learner's ticks are kept for them; you see how far each got under Answers."));
      }
      case "ask": return h("div", { class: "stack" },
        h("div", { class: "pe-grid" }, field("Title", input(b, "title", { placeholder: "Ask Simrah" })), field("Button", input(b, "button", { placeholder: "Ask" })), field("Hint in the box", input(b, "placeholder"))),
        field("Simrah's brief", area(b, "instructions", { rows: 6, placeholder: "e.g. You are a JAMB study coach. Answer in under 150 words, end with one practice question." }), "Learners never see this. Each question is one AI call, on the learner's daily allowance of new pieces."));
      case "quiz": return quizEditor(b);
      case "form": return formEditor(b);
    }
    return null;
  }
  function quizEditor(b) {
    const box = h("div", { class: "stack" });
    b.questions = b.questions || [];
    const drawQ = () => box.replaceChildren(
      h("div", { class: "pe-grid" }, field("Title", input(b, "title")), field("Pass mark (%)", input(b, "pass", { type: "number", min: 0, max: 100, placeholder: "0 = none" }))),
      ...b.questions.map((q, i) => {
        q.options = q.options?.length ? q.options : ["", "", "", ""];
        return h("div", { class: "mb-sub" },
          h("div", { class: "row between" }, h("b", null, `Question ${i + 1}`), h("button", { class: "icon-btn", type: "button", "aria-label": "Remove question", onclick: () => { b.questions.splice(i, 1); touch(); drawQ(); } }, icon("trash"))),
          field("Question", area(q, "q", { rows: 2 })),
          h("div", { class: "mb-opts" }, q.options.map((_, j) => {
            const r = h("input", { type: "radio", name: `ans-${b.id}-${i}`, checked: (q.answer || 0) === j, "aria-label": "Correct answer" });
            r.addEventListener("change", () => { q.answer = j; touch(); });
            const t = h("input", { class: "input", value: q.options[j], placeholder: `Option ${j + 1}` });
            t.addEventListener("input", () => { q.options[j] = t.value; touch(); });
            return h("div", { class: "mb-opt" }, r, t);
          }), q.options.length < 6 ? h("button", { class: "btn ghost small", type: "button", onclick: () => { q.options.push(""); drawQ(); } }, icon("plus"), "Option") : null),
          h("small", { class: "muted" }, "Tick the right answer."),
          field("Why (shown after marking)", area(q, "why", { rows: 2 })));
      }),
      h("button", { class: "btn soft small", type: "button", onclick: () => { b.questions.push({ q: "", options: ["", "", "", ""], answer: 0, why: "" }); touch(); drawQ(); } }, icon("plus"), "Add a question"));
    drawQ();
    return box;
  }
  function formEditor(b) {
    const box = h("div", { class: "stack" });
    b.fields = b.fields || [];
    const drawF = () => box.replaceChildren(
      h("div", { class: "pe-grid" }, field("Title", input(b, "title")), field("Button", input(b, "submit", { placeholder: "Send" }))),
      field("Introduction (optional)", area(b, "intro", { rows: 2 })),
      field("Thank-you message", input(b, "thanks", { placeholder: "Thank you. Your answers have been sent." })),
      check(b, "editable", "Learners can change their answers after sending"),
      ...b.fields.map((f, i) => {
        const opts = h("textarea", { class: "input", rows: 3, placeholder: "One choice per line" }, (f.options || []).join("\n"));
        opts.addEventListener("input", () => { f.options = opts.value.split("\n").map((x) => x.trim()).filter(Boolean); touch(); });
        const optBox = h("div", { hidden: !["choice", "multi"].includes(f.type) }, field("Choices", opts));
        return h("div", { class: "mb-sub" },
          h("div", { class: "row between" }, h("b", null, `Question ${i + 1}`), h("span", { class: "row" },
            i ? h("button", { class: "icon-btn", type: "button", "aria-label": "Move up", onclick: () => { [b.fields[i - 1], b.fields[i]] = [b.fields[i], b.fields[i - 1]]; touch(); drawF(); } }, icon("back", "rot90")) : null,
            h("button", { class: "icon-btn", type: "button", "aria-label": "Remove", onclick: () => { b.fields.splice(i, 1); touch(); drawF(); } }, icon("trash")))),
          h("div", { class: "pe-grid" }, field("Question", input(f, "label")), field("Answer type", select(f, "type", FIELD, () => (optBox.hidden = !["choice", "multi"].includes(f.type))))),
          optBox, field("Hint (optional)", input(f, "hint")), check(f, "required", "Must be answered"));
      }),
      h("button", { class: "btn soft small", type: "button", onclick: () => { b.fields.push({ label: "", type: "text", required: false, options: [] }); touch(); drawF(); } }, icon("plus"), "Add a question"));
    drawF();
    return box;
  }

  const newBlock = (type) => ({ type, id: "b" + Array.from(crypto.getRandomValues(new Uint8Array(4)), (x) => x.toString(16).padStart(2, "0")).join(""),
    ...(type === "quiz" ? { questions: [{ q: "", options: ["", "", "", ""], answer: 0, why: "" }], pass: 0 } : type === "form" ? { fields: [{ label: "", type: "text", required: true, options: [] }], editable: true } : type === "checklist" ? { items: [] } : type === "callout" ? { tone: "info" } : type === "button" ? { style: "solid" } : {}) });

  function blocksTab() {
    const list = h("div", { class: "stack mb-blocks" }, m.blocks.map((b, i) => h("section", { class: "card mb-block" },
      h("div", { class: "row between mb-block-head" },
        h("span", { class: "row" }, h("span", { class: "tt-ico small" }, icon(BLOCK_ICON[b.type] || "star")), h("b", null, meta.blocks[b.type] || b.type)),
        h("span", { class: "row mb-block-tools" },
          h("button", { class: "icon-btn", type: "button", "aria-label": "Move up", disabled: !i, onclick: () => { [m.blocks[i - 1], m.blocks[i]] = [m.blocks[i], m.blocks[i - 1]]; touch(); draw(); } }, icon("back", "rot90")),
          h("button", { class: "icon-btn", type: "button", "aria-label": "Move down", disabled: i === m.blocks.length - 1, onclick: () => { [m.blocks[i + 1], m.blocks[i]] = [m.blocks[i], m.blocks[i + 1]]; touch(); draw(); } }, icon("next", "rot90")),
          h("button", { class: "icon-btn", type: "button", "aria-label": "Duplicate", onclick: () => { const c = structuredClone(b); c.id = newBlock(b.type).id; m.blocks.splice(i + 1, 0, c); touch(); draw(); } }, icon("copy")),
          h("button", { class: "icon-btn", type: "button", "aria-label": "Remove", onclick: async () => { if (["quiz", "form", "checklist"].includes(b.type) && !(await confirmDialog("Remove this block?", "What learners already sent from it stays in Answers until the module is deleted.", "Remove", true))) return; m.blocks.splice(i, 1); touch(); draw(); } }, icon("trash")))),
      blockBody(b))));
    const add = h("div", { class: "mb-add" }, h("small", { class: "muted" }, "Add a block"),
      h("div", { class: "mb-add-grid" }, Object.entries(meta.blocks).map(([type, label]) => h("button", { class: "mb-add-btn", type: "button", onclick: () => { m.blocks.push(newBlock(type)); touch(); draw(); requestAnimationFrame(() => body.querySelector(".mb-block:last-of-type")?.scrollIntoView({ block: "center", behavior: "smooth" })); } }, icon(BLOCK_ICON[type]), h("b", null, label), h("small", null, BLOCK_NOTE[type])))));
    return h("div", null, m.blocks.length ? list : h("p", { class: "muted" }, "No blocks yet: add the first one below."), add);
  }

  function settingsTab() {
    m.audience = m.audience || {};
    const aud = m.audience;
    const multi = (key, opts) => h("div", { class: "dn-chips wrap" }, Object.entries(opts).map(([v, l]) => h("button", { class: "chip", type: "button", "aria-pressed": String((aud[key] || []).includes(v)), onclick: (e) => {
      const list = new Set(aud[key] || []);
      list.has(v) ? list.delete(v) : list.add(v);
      aud[key] = [...list]; touch(); e.currentTarget.setAttribute("aria-pressed", String(list.has(v)));
    } }, l)));
    const date = (key) => { const el = h("input", { class: "input", type: "datetime-local", value: localInput(m[key]) }); el.addEventListener("change", () => { m[key] = fromLocal(el.value); touch(); }); return el; };
    const slug = input(m, "slug", { maxlength: 40, pattern: "[a-z0-9-]+", autocapitalize: "off" });
    const address = h("small", { class: "muted" }, `${origin || location.origin}/m/${m.slug}`);
    slug.addEventListener("input", () => { slug.value = slug.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"); m.slug = slug.value; address.textContent = `${origin || location.origin}/m/${m.slug}`; });
    const iconGrid = h("div", { class: "mb-icons" }, meta.icons.map((ic) => h("button", { class: "mb-icon", type: "button", "aria-pressed": String(m.icon === ic), "aria-label": ic, onclick: (e) => { m.icon = ic; touch(); iconGrid.querySelectorAll(".mb-icon").forEach((x) => x.setAttribute("aria-pressed", "false")); e.currentTarget.setAttribute("aria-pressed", "true"); } }, icon(ic))));
    const toneRow = h("div", { class: "mb-tones" }, meta.tones.map((t) => h("button", { class: "mb-tone", type: "button", "aria-pressed": String(m.tone === t), "aria-label": t, style: { "--t1": MODULE_TONES[t][0], "--t2": MODULE_TONES[t][1] }, onclick: (e) => { m.tone = t; touch(); toneRow.querySelectorAll(".mb-tone").forEach((x) => x.setAttribute("aria-pressed", "false")); e.currentTarget.setAttribute("aria-pressed", "true"); } })));
    const placeNote = h("small", { class: "muted" }, PLACE_NOTE[m.place]);
    return h("div", { class: "stack" },
      h("section", { class: "card stack" }, h("h3", null, "Name and look"),
        h("div", { class: "pe-grid" }, field("Name", input(m, "name", { maxlength: 60 })), h("label", { class: "field" }, h("span", null, "Address"), slug, address)),
        field("One line about it (shown in menus)", input(m, "blurb", { maxlength: 200 })),
        h("div", { class: "field" }, h("span", null, "Icon"), iconGrid),
        h("div", { class: "field" }, h("span", null, "Colour"), toneRow)),
      h("section", { class: "card stack" }, h("h3", null, "Where it shows"),
        field("Place", select(m, "place", PLACE, () => (placeNote.textContent = PLACE_NOTE[m.place]))), placeNote),
      h("section", { class: "card stack" }, h("h3", null, "Who sees it"),
        h("p", { class: "small muted", style: { margin: 0 } }, "Nothing chosen means everyone. Administrators always see every module, drafts too."),
        h("div", { class: "field" }, h("span", null, "Kind of learner"), multi("types", TYPES)),
        h("div", { class: "field" }, h("span", null, "Religion"), multi("religions", FAITH)),
        check(aud, "betaOnly", "Beta testers only (Administration → Customise → Beta testers)")),
      h("section", { class: "card stack" }, h("h3", null, "When"),
        h("div", { class: "pe-grid" }, field("Appears from (optional)", date("startsAt")), field("Disappears at (optional)", date("endsAt"))),
        h("small", { class: "muted" }, "Times are this phone's time. Leave both empty to show it as soon as it's published.")));
  }

  async function answersTab() {
    const box = h("div", { class: "stack" }, h("p", { class: "muted" }, "Loading…"));
    try {
      const r = await api.get(`/api/admin/modules/${m.id}/entries`);
      box.replaceChildren(...(r.blocks.length ? r.blocks.map((b) => h("section", { class: "card stack" },
        h("div", { class: "row between wrap" }, h("h3", null, b.title, " ", h("span", { class: "pill" }, plural(b.count, "learner"))),
          h("span", { class: "row wrap", style: { gap: "6px" } },
            b.average != null ? h("span", { class: "pill accent" }, `Average ${b.average}%`) : null,
            b.count ? h("a", { class: "btn ghost small", href: `/admin/occasions?to=${b.userIds.slice(0, 300).join(",")}`, "data-link": "" }, icon("mail"), "Message them") : null,
            b.count ? h("a", { class: "btn ghost small", href: `/api/admin/modules/${m.id}/entries?block=${b.id}&format=csv`, download: "" }, icon("download"), "Download (CSV)") : null)),
        b.rows.length ? h("div", { class: "dev-table" }, h("table", { class: "table" }, h("thead", null, h("tr", null, b.columns.map((c) => h("th", null, c)))),
          h("tbody", null, b.rows.slice(0, 200).map((row) => h("tr", null, row.map((c, i) => h("td", null, i === 2 ? when(c) : c == null ? "" : String(c)))))))) : h("p", { class: "muted small" }, "Nothing yet."),
        b.rows.length > 200 ? h("small", { class: "muted" }, "Showing 200. Download for all.") : null))
        : [h("div", { class: "card empty" }, icon("chart"), h("p", { class: "muted" }, "Add a quiz, form, checklist or Ask Simrah block to collect answers."))]));
    } catch (e) { box.replaceChildren(h("p", { class: "notice error" }, e.message)); }
    return box;
  }

  function previewTab() {
    return h("div", { class: "mb-preview" }, h("p", { class: "tiny muted" }, "A preview of what you haven't saved yet. Quizzes and forms work on the real page."), moduleHero(m), h("div", { class: "mod-blocks" }, m.blocks.map((b) => drawBlock(b, { slug: m.slug, preview: true }))));
  }

  async function draw() {
    const [label, tone] = statusOf(m);
    tabs.replaceChildren(...[["blocks", "Blocks"], ["settings", "Settings"], ["preview", "Preview"], ["answers", "Answers"]].map(([id, l]) => h("button", { type: "button", role: "tab", "aria-selected": String(tab === id), class: tab === id ? "on" : "", onclick: () => { tab = id; draw(); } }, l)));
    head.replaceChildren(
      h("div", { class: "grow" }, h("h2", { class: "page-title", style: { margin: 0 } }, icon(m.icon || "sparkle"), " ", m.name || "Module", " ", h("span", { class: `pill ${tone}` }, label)), dirtyNote),
      h("div", { class: "row wrap", style: { gap: "8px" } },
        h("a", { class: "btn ghost small", href: `/m/${m.slug}`, "data-link": "" }, icon("eye"), "Open"),
        m.status === "live" ? h("button", { class: "btn ghost small", type: "button", onclick: () => save({ status: "draft" }) }, "Unpublish") : h("button", { class: "btn good small", type: "button", onclick: async () => { if (await save({ status: "live" })) toast("Published: learners it's for can see it now"); } }, icon("send"), "Publish"),
        saveBtn));
    const content = tab === "blocks" ? blocksTab() : tab === "settings" ? settingsTab() : tab === "preview" ? previewTab() : await answersTab();
    body.replaceChildren(content);
  }
  const head = h("div", { class: "row between wrap mb-head" });
  main.replaceChildren(h("a", { class: "tiny", href: "/admin/modules", "data-link": "" }, "‹ All modules"), head, tabs, body);
  draw();
}
