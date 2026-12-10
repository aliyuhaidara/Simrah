// Past questions for a course: upload a past paper, or let Simrah search the web for past papers.
import { api } from "../api.js";
import { online } from "../offline.js";
import { readFirst } from "../uploadRead.js";
import { state } from "../main.js";
import { bar, confirmDialog, h, icon, modal, plural, toast } from "../ui.js";

const host = (u) => { try { return new URL(u).hostname; } catch { return "Source"; } };

export async function past({ main, setTitle, params, onCleanup, query }) {
  let d = await api.get(`/api/packs/${params.id}/past`);
  setTitle("Past questions", `/pack/${params.id}`);
  let timer = null;
  onCleanup(() => clearTimeout(timer));

  const file = h("input", { type: "file", accept: ".pdf,.docx,.pptx,.txt,.md,image/*", multiple: true, class: "sr-only", "aria-hidden": "true", tabindex: "-1" });
  const camera = h("input", { type: "file", accept: "image/*", capture: "environment", class: "sr-only", "aria-hidden": "true", tabindex: "-1" });
  const upStatus = h("div");
  const upload = async (files) => {
    for (const f of files) {
      const prog = bar(2);
      const row = h("div", { class: "file-row", style: { marginTop: "8px" } }, h("span", { class: "file-ico" }, (f.name.split(".").pop() || "").slice(0, 4).toUpperCase()), h("div", { class: "fr-body" }, h("b", null, f.name), h("span", null, "Uploading…"), prog));
      upStatus.append(row);
      try {
        const st = row.querySelector("span:not(.file-ico)");
        // v2.42.6 a photo or scan of a past paper is read on the phone first: its text is uploaded, with no AI cost
        const phone = await readFirst(f, !!state.config.ai?.enabled, (m, x) => { st.textContent = m; if (x != null) prog.firstChild.style.width = Math.round(x * 100) + "%"; });
        const send = phone?.file || f;
        st.textContent = phone?.file ? `Read on your phone · ${phone.words} words · uploading…` : "Uploading…";
        await api.upload(`/api/packs/${params.id}/past/file?name=${encodeURIComponent(send.name)}`, send, (x) => (prog.firstChild.style.width = x * 100 + "%"));
        row.remove();
      } catch (e) {
        row.querySelector("span:not(.file-ico)").textContent = e.message;
        row.querySelector("span:not(.file-ico)").style.color = "var(--bad)";
        prog.remove();
      }
    }
    reload();
  };
  file.addEventListener("change", () => { upload([...file.files]); file.value = ""; });
  camera.addEventListener("change", () => { upload([...camera.files]); camera.value = ""; });

  const search = async () => {
    const hint = h("input", { class: "input", value: query?.get("hint") || d.hint || "", maxlength: 160, placeholder: "e.g. WAEC Chemistry alternative-to-practical, 2023" });
    const ok = await modal("Find past questions online", h("div", null,
      h("p", { class: "muted" }, "Simrah searches the web for past papers for this course, then writes practice questions in the same style, with worked answers. You'll get links to what she found."),
      h("label", { class: "field" }, h("span", null, "Which exam is it? (helps the search)"), hint, h("small", { class: "muted" }, "Exam body, level and paper — or your university and course code."))),
      [{ label: "Cancel", class: "ghost", value: false }, { label: "Search", value: true }]);
    if (!ok) return;
    try {
      await api.post(`/api/packs/${params.id}/past/search`, { hint: hint.value });
      reload();
    } catch (e) {
      toast(e.message);
    }
  };

  const remove = async (s) => {
    if (!(await confirmDialog("Remove these questions?", `“${s.title}” and its ${plural(s.count, "question")} will be removed from this course.`, "Remove", true))) return;
    await api.del(`/api/packs/${params.id}/past/${s.id}`).catch((e) => toast(e.message));
    reload();
  };

  const setCard = (s) => {
    const busy = s.status === "queued" || s.status === "working";
    return h("div", { class: "card past-set" + (s.status === "failed" ? " failed" : "") },
      h("div", { class: "row", style: { alignItems: "flex-start" } },
        h("span", { class: "tt-ico" + (s.kind === "web" ? " web" : "") }, icon(s.kind === "web" ? "globe" : "paper")),
        h("div", { class: "grow", style: { minWidth: 0 } },
          h("b", null, s.title),
          h("p", { class: "small muted", style: { margin: "2px 0 0" } },
            busy ? (s.kind === "web" ? "Searching the web and writing questions… this takes a minute or two." : "Reading the paper and working out the answers…")
              : s.status === "failed" ? h("span", { style: { color: "var(--bad)" } }, s.error || "This didn't work.")
              : `${plural(s.count, "question")} · ${s.kind === "web" ? "written in the style of past papers found online" : "from the paper you uploaded"}`)),
        busy ? h("div", { class: "boot-mark small" }) : h("button", { class: "icon-btn", type: "button", "aria-label": "Remove", onclick: () => remove(s) }, icon("trash"))),
      s.note ? h("p", { class: "small", style: { margin: "10px 0 0" } }, s.note) : null,
      s.sources?.length ? h("details", { class: "past-sources" }, h("summary", null, `${plural(s.sources.length, "source")} Simrah found`),
        h("ul", null, s.sources.map((x) => h("li", null, h("a", { href: x.url, target: "_blank", rel: "noopener noreferrer" }, x.title || host(x.url)))))) : null,
      s.status === "ready" && s.count ? h("div", { class: "row wrap", style: { gap: "8px", marginTop: "12px" } },
        h("a", { class: "btn small", href: `/play/quiz/${params.id}?origin=past&set=${s.id}&count=${Math.min(20, s.count)}`, "data-link": "" }, icon("target"), "Practise"),
        s.count >= 5 ? h("a", { class: "btn soft small", href: `/play/exam/${params.id}?origin=past&set=${s.id}&count=${Math.min(40, s.count)}`, "data-link": "" }, icon("clock"), "Timed, exam style") : null) : null);
  };

  const draw = () => {
    const working = d.sets.some((s) => s.status === "queued" || s.status === "working");
    main.replaceChildren(
      h("h2", { class: "page-title" }, "Past questions"),
      h("p", { class: "lead" }, `Practise the way ${d.title} is actually examined.`),
      !d.ai ? h("p", { class: "notice info small" }, "The AI is off: uploaded papers are still read by Simrah's own engine (questions with an answer key, and answers from your notes). Searching the web needs the AI.") : null,
      !d.ready ? h("p", { class: "notice" }, "Build this course's lessons first, then add past questions.") : null,
      !online() ? h("p", { class: "notice info" }, icon("wifioff"), " You're offline: you can practise the questions already here, but adding more needs a connection.") : null,
      d.total ? h("div", { class: "card tint past-all" },
        h("div", null, h("b", { class: "big-num" }, d.total), h("span", null, ` past question${d.total === 1 ? "" : "s"} in this course`, d.written ? ` · ${d.written} written` : "")),
        h("div", { class: "row wrap", style: { gap: "8px", marginTop: "12px" } },
          h("a", { class: "btn", href: `/play/quiz/${params.id}?origin=past&count=10`, "data-link": "" }, icon("target"), "Practise 10"),
          d.total >= 5 ? h("a", { class: "btn soft", href: `/play/exam/${params.id}?origin=past&count=${Math.min(40, d.total)}`, "data-link": "" }, icon("clock"), "Past-paper exam") : null,
          d.written ? h("a", { class: "btn soft", href: `/play/quiz/${params.id}?origin=past&style=written&count=4`, "data-link": "" }, icon("pencil"), "Written only") : null)) : null,
      h("div", { class: "grid two", style: { marginTop: "14px" } },
        h("div", { class: "card past-add" },
          h("span", { class: "tt-ico" }, icon("upload")),
          h("h3", null, "Upload a past paper"),
          h("p", { class: "muted small" }, "PDF, Word, slides or photos of the paper. Simrah's own engine reads every question, option, mark and answer key for free; the AI adds only the answers the paper doesn't give. A paper anyone has uploaded before is ready at once."),
          h("div", { class: "row wrap", style: { gap: "8px" } },
            h("button", { class: "btn", type: "button", disabled: !d.ready || !online(), onclick: () => file.click() }, icon("upload"), "Choose files"),
            h("button", { class: "btn ghost", type: "button", disabled: !d.ready || !online(), onclick: () => camera.click() }, icon("camera"), "Take a photo")),
          upStatus, file, camera),
        h("div", { class: "card past-add" },
          h("span", { class: "tt-ico web" }, icon("globe")),
          h("h3", null, "Find past questions online"),
          h("p", { class: "muted small" }, "No paper to hand? Simrah searches the web for past papers for this exam and writes practice questions in their style, with the sources. If anyone searched this course before, you get their set at once, free."),
          h("button", { class: "btn", type: "button", disabled: !d.web || !d.ready || !online() || working, onclick: search }, icon("search"), "Search the web"),
          d.ai && !d.web ? h("p", { class: "tiny muted", style: { margin: "8px 0 0" } }, "Web search needs the Gemini, Anthropic or Meta AI engine.") : null)),
      d.sets.length ? h("h3", { class: "section-title" }, "Your sets", h("small", null, `${d.sets.length}`)) : null,
      d.sets.map(setCard),
      h("p", { class: "tiny muted", style: { marginTop: "18px" } }, icon("shield"), " Questions from a paper you upload keep that paper's wording. Questions found online are written by Simrah in the style of real past papers — they are practice, not copies — and answers are worked out by AI, so check anything that looks off against your notes."),
    );
    clearTimeout(timer);
    if (working) timer = setTimeout(reload, 3000);
  };
  const reload = async () => {
    try { d = await api.get(`/api/packs/${params.id}/past`); } catch { /* keep showing what we have */ }
    if (main.isConnected) draw();
  };
  draw();
}
