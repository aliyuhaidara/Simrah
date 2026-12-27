// Administration → Islamic books. Only administrators add Islamic books: from a file, or a direct link to a free
// copy. Simrah builds each one chapter by chapter, faithful to the book, and it goes straight into the catalogue.
import { api } from "../api.js";
import { whoRow } from "../who.js";
import { bar, confirmDialog, fmtBytes, h, icon, modal, plural, toast } from "../ui.js";

const STATE = { draft: ["Needs its file", ""], processing: ["Building", "accent"], ready: ["Built", "good"], failed: ["Failed", "bad"] };

export async function adminBooks({ main, setTitle, onCleanup }) {
  setTitle("Islamic books", "/admin/library");
  main.className = "main wide";
  let d = await api.get("/api/admin/books");
  let timer = null;
  const list = h("div");
  const suggested = h("div");
  const busy = new Set();

  /* ---------- the form ---------- */
  const f = {
    title: h("input", { class: "input", maxlength: 100, placeholder: "Leave blank and Simrah reads it from the book" }),
    author: h("input", { class: "input", maxlength: 120, placeholder: "Leave blank and Simrah reads it from the book" }),
    topic: h("select", { class: "input" }, h("option", { value: "" }, "Let Simrah decide"), d.topics.map((t) => h("option", { value: t }, t))),
    blurb: h("textarea", { class: "input", rows: 2, maxlength: 400, placeholder: "One or two sentences on what the book covers (optional)." }),
    url: h("input", { class: "input", type: "url", placeholder: "https://… direct link to the PDF (optional if you upload the file)" }),
    licence: h("input", { class: "input", maxlength: 160, placeholder: "e.g. Free distribution, public domain, publisher's permission" }),
    file: h("input", { class: "input", type: "file", accept: ".pdf,.docx,.txt,.md,application/pdf" }),
    teens: h("input", { type: "checkbox" }),
  };
  const submit = h("button", { class: "btn", type: "button" }, icon("sparkle"), "Add and build");
  const form = h("div", { class: "card ab-form", id: "ab-form" },
    h("h3", { style: { marginTop: 0 } }, icon("plus"), " Add a book"),
    h("div", { class: "form-two" }, h("label", { class: "field" }, h("span", null, "Title"), f.title), h("label", { class: "field" }, h("span", null, "Author"), f.author)),
    h("div", { class: "form-two" }, h("label", { class: "field" }, h("span", null, "Topic"), f.topic), h("label", { class: "field" }, h("span", null, "Licence or permission"), f.licence)),
    h("label", { class: "field" }, h("span", null, "Description"), f.blurb),
    h("label", { class: "check-row" }, f.teens, h("span", null, h("b", null, "Suitable for teenagers"), h("small", { class: "muted", style: { display: "block" } }, "Shown first to secondary school students, under “For young learners”."))),
    h("div", { class: "form-two" }, h("label", { class: "field" }, h("span", null, "Upload the book"), f.file), h("label", { class: "field" }, h("span", null, "…or paste a direct link"), f.url)),
    h("p", { class: "tiny muted" }, `PDF, Word or text, up to ${d.maxMb} MB. A link must open the file itself (the PDF), not the web page about the book. Only add books that are free to share, or that you have permission to use.`),
    h("div", { class: "row", style: { gap: "8px", justifyContent: "flex-end" } }, submit));
  const fill = (s) => {
    f.title.value = s.title || ""; f.author.value = s.author || ""; f.topic.value = d.topics.includes(s.topic) ? s.topic : "";
    f.blurb.value = s.blurb || ""; f.url.value = s.pdf || ""; f.licence.value = (s.licence || "").slice(0, 160); f.teens.checked = !!s.teens;
    form.scrollIntoView({ behavior: "smooth", block: "start" });
    f.title.focus();
  };
  submit.addEventListener("click", async () => {
    const file = f.file.files[0];
    const url = f.url.value.trim();
    if (!file && !url) return toast("Upload the book, or paste a direct link to it.");
    submit.disabled = true;
    submit.replaceChildren(icon("sparkle"), file ? "Uploading…" : "Downloading the book…");
    try {
      const r = await api.post("/api/admin/books", { title: f.title.value, filename: file?.name || "", author: f.author.value, topic: f.topic.value, blurb: f.blurb.value, url, licence: f.licence.value, teens: f.teens.checked, fetch: !file && !!url });
      if (file) await api.upload(`/api/packs/${r.id}/files?name=${encodeURIComponent(file.name)}`, file, (x) => submit.replaceChildren(icon("upload"), `Uploading… ${Math.round(x * 100)}%`));
      else if (r.fetchError) { await modal("The book couldn't be downloaded", h("div", null, h("p", null, r.fetchError), h("p", { class: "small muted" }, "The book is saved under Your books. Download the PDF on your phone or computer, then tap Upload file on it (or try another link with From a link).")), [{ label: "OK", value: true }]); return refresh(); }
      await api.post(`/api/packs/${r.id}/build`, {});
      toast("Simrah is building the book. It joins the Library when every chapter is written.");
      for (const el of Object.values(f)) if (el.type !== "checkbox") el.value = "";
      f.topic.value = ""; f.teens.checked = false;
      refresh();
    } catch (e) { toast(e.message); refresh(); }
    finally { submit.disabled = false; submit.replaceChildren(icon("sparkle"), "Add and build"); }
  });

  /* ---------- books already added ---------- */
  const act = async (b, fn, label) => {
    if (busy.has(b.id)) return;
    busy.add(b.id);
    try { await fn(); if (label) toast(label); } catch (e) { toast(e.message); }
    busy.delete(b.id);
    refresh();
  };
  const build = (b) => act(b, () => api.post(`/api/packs/${b.id}/build`, {}), "Building. It joins the Library when it's done.");
  const upload = (b) => {
    const input = h("input", { type: "file", accept: ".pdf,.docx,.txt,.md,application/pdf", style: { display: "none" } });
    input.addEventListener("change", () => input.files[0] && act(b, () => api.upload(`/api/packs/${b.id}/files?name=${encodeURIComponent(input.files[0].name)}`, input.files[0]), "File added. Press Build."));
    document.body.append(input);
    input.click();
    setTimeout(() => input.remove(), 60000);
  };
  const fetchLink = async (b) => {
    const input = h("input", { class: "input", type: "url", value: b.url || "", placeholder: "https://…/book.pdf" });
    if (!(await modal("Download the book from a link", h("div", null, h("p", { class: "small muted" }, "Paste the direct link to the PDF, Word or text file."), input), [{ label: "Cancel", class: "ghost", value: false }, { label: "Download", value: true }]))) return;
    act(b, () => api.post(`/api/admin/books/${b.id}/fetch`, { url: input.value }), "Downloaded. Press Build.");
  };
  const edit = async (b) => {
    const e = { title: h("input", { class: "input", value: b.title, maxlength: 100 }), author: h("input", { class: "input", value: b.author, maxlength: 120 }), topic: h("select", { class: "input" }, d.topics.map((t) => h("option", { value: t, selected: t === b.topic }, t))), blurb: h("textarea", { class: "input", rows: 3, maxlength: 400 }, b.blurb), licence: h("input", { class: "input", value: b.licence, maxlength: 160 }) };
    const teens = h("input", { type: "checkbox", checked: !!b.teens });
    if (!(await modal("Book details", h("div", null, ...Object.entries({ title: "Title", author: "Author", topic: "Topic", blurb: "Description", licence: "Licence or permission" }).map(([k, l]) => h("label", { class: "field" }, h("span", null, l), e[k])), h("label", { class: "check-row" }, teens, h("span", null, h("b", null, "Suitable for teenagers"), h("small", { class: "muted", style: { display: "block" } }, "Shown first to secondary school students.")))), [{ label: "Cancel", class: "ghost", value: false }, { label: "Save", value: true }]))) return;
    act(b, () => api.patch(`/api/admin/books/${b.id}`, { ...Object.fromEntries(Object.entries(e).map(([k, el]) => [k, el.value])), teens: teens.checked }), "Saved");
  };
  // v1.32.2 a built book with basic chapters, or text that came out unreadable, can be finished from here.
  const finish = (b) => act(b, async () => {
    const r = await api.post(`/api/admin/books/${b.id}/finish`, {});
    toast(r.repaired ? `${plural(r.repaired, "chapter")} put right. ${r.writing ? `Simrah is writing ${plural(r.waiting, "chapter")} again, once, for every reader.` : ""}`
      : r.writing ? `Simrah is writing ${plural(r.waiting, "chapter")}, once, for every reader.` : "The AI is switched off or over this month's budget, so nothing could be written now.");
  });
  const remove = async (b) => {
    if (!(await confirmDialog("Delete this book?", b.entry ? "Its build is removed. The Library entry stays (with copies learners added) until you remove it from the Library." : "The book and its file are removed.", "Delete", "hold"))) return;
    act(b, () => api.del(`/api/admin/books/${b.id}`), "Book deleted");
  };

  const bookRow = (b) => {
    const st = b.entry?.status === "listed" ? ["In the Library", "good"] : b.status === "ready" && b.waiting ? ["Writing chapters", "accent"] : STATE[b.status] || [b.status, ""];
    const hasFile = b.files.some((x) => x.status === "uploaded");
    const failedFile = !hasFile && b.files.some((x) => x.status === "failed");
    return h("div", { class: "card ab-book" },
      h("div", { class: "row between wrap", style: { gap: "8px" } },
        h("div", { style: { minWidth: 0 } }, h("b", null, b.title), h("div", { class: "tiny muted" }, [b.author, b.topic, b.teens ? "For teenagers" : null].filter(Boolean).join(" · "))),
        h("span", { class: `pill ${st[1]}` }, st[0])),
      b.status === "processing" && b.job ? h("div", { style: { marginTop: "8px" } }, bar(b.job.progress || 0), h("p", { class: "tiny muted", style: { margin: "4px 0 0" } }, b.job.message || "Working…")) : null,
      b.status === "ready" && b.waiting ? h("p", { class: "tiny muted", style: { margin: "6px 0 0" } }, `${plural(b.waiting, "chapter")} still being written by Simrah; it is listed when they are done.`) : null,
      b.error ? h("p", { class: "tiny", style: { color: "var(--bad)", margin: "6px 0 0" } }, b.error) : null,
      b.status === "ready" && b.unreadable ? h("p", { class: "tiny", style: { color: "var(--bad)", margin: "6px 0 0" } }, "This book's text came out scrambled (the PDF's font has no proper character map), so Simrah couldn't read it. Finish the book puts the text right and writes the chapters again.") : null,
      b.status === "ready" && b.basic && !b.waiting ? h("p", { class: "tiny muted", style: { margin: "6px 0 0" } }, `${plural(b.basic, "chapter")} still the basic version.`) : null,
      h("p", { class: "tiny muted", style: { margin: "6px 0 0" } }, [b.chapters ? plural(b.chapters, "chapter") : null, b.files.map((x) => `${x.filename} (${fmtBytes(x.size)})`).join(", ") || "No file yet", b.entry ? `${plural(b.entry.adds || 0, "reader")} · ${plural(b.certificates, "certificate")}` : null, b.licence ? `Licence: ${b.licence}` : null].filter(Boolean).join(" · ")),
      h("div", { class: "row wrap", style: { gap: "6px", marginTop: "10px" } },
        b.status !== "processing" && hasFile ? h("button", { class: "btn small", type: "button", onclick: () => build(b) }, icon("sparkle"), "Build") : null,
        b.status !== "processing" && failedFile ? h("button", { class: "btn small", type: "button", onclick: () => build(b) }, icon("refresh"), "Try again") : null,
        b.status !== "processing" && !b.chapters ? h("button", { class: "btn soft small", type: "button", onclick: () => upload(b) }, icon("upload"), "Upload file") : null,
        b.status !== "processing" && !b.chapters ? h("button", { class: "btn soft small", type: "button", onclick: () => fetchLink(b) }, icon("download"), "From a link") : null,
        b.status === "ready" && (b.unreadable || (b.basic && !b.waiting)) && b.job?.status !== "running" && b.job?.status !== "queued" ? h("button", { class: "btn small", type: "button", onclick: () => finish(b) }, icon("sparkle"), b.unreadable ? "Repair and finish the book" : "Finish the book") : null,
        b.entry ? h("a", { class: "btn ghost small", href: `/catalogue/${b.entry.id}`, "data-link": "" }, icon("eye"), "View") : null,
        h("button", { class: "btn ghost small", type: "button", onclick: () => edit(b) }, icon("pencil"), "Details"),
        b.status !== "processing" ? h("button", { class: "btn ghost small danger", type: "button", onclick: () => remove(b) }, icon("trash")) : null));
  };

  const draw = () => {
    list.replaceChildren(d.books.length ? h("div", { class: "ab-list" }, d.books.map(bookRow)) : h("p", { class: "muted small" }, "No books yet. Add one above, or start with a suggestion below."));
    const groups = d.topics.map((t) => [t, d.suggested.filter((s) => s.topic === t)]).filter(([, l]) => l.length);
    suggested.replaceChildren(!groups.length ? null : h("div", null,
      h("h3", { class: "section-title" }, "Free books to start with", h("small", null, String(d.suggested.length))),
      h("p", { class: "small muted" }, "Books found online that can be downloaded free. Only those marked Free to share say in writing that they may be copied; for the others, ask the publisher before building them. Build this fills in the form for you."),
      groups.map(([t, l]) => h("details", { class: "card flat ab-sug" }, h("summary", null, h("b", null, t), h("small", null, plural(l.length, "book"))),
        l.map((s) => h("div", { class: "ab-sug-row" },
          h("div", { class: "grow", style: { minWidth: 0 } }, h("b", { class: "small" }, s.title, " ", s.check ? h("span", { class: "pill", title: s.licence }, "Check licence") : h("span", { class: "pill good", title: s.licence }, "Free to share"), s.teens ? [" ", h("span", { class: "pill accent" }, "For teenagers")] : null), h("div", { class: "tiny muted" }, [s.author, s.language, s.pages ? `${s.pages} pages` : null, s.source].filter(Boolean).join(" · ")), h("p", { class: "tiny", style: { margin: "2px 0 0" } }, s.licence)),
          h("div", { class: "row", style: { gap: "6px", flex: "none" } },
            s.page ? h("a", { class: "btn ghost small", href: s.page, target: "_blank", rel: "noopener" }, "Page") : null,
            s.added ? h("span", { class: "pill good" }, "Added") : h("button", { class: "btn soft small", type: "button", onclick: () => fill(s) }, "Build this"))))))));
  };
  const refresh = async () => { try { d = await api.get("/api/admin/books"); if (main.isConnected) draw(); } catch { /* next time */ } };

  main.replaceChildren(
    h("h2", { class: "page-title" }, "Islamic books"),
    whoRow(["islamicBooks"]), // v1.33 tap a number to see who
    h("p", { class: "lead" }, `${plural(d.books.filter((b) => b.entry?.status === "listed").length, "book")} in the Library. Learners read each chapter with Simrah and practise with its questions.`),
    h("div", { class: "card flat small" }, h("p", { style: { margin: 0 } }, "Only administrators can add Islamic books. Simrah splits the book into chapters and explains each one faithfully: no rulings or opinions of her own, Qur'an and hadith quoted only as the book gives them. Each chapter gets questions for practice and for the book exam. The finished book goes straight into the Library under ", h("b", null, "Islamic books"), ".")),
    form,
    h("h3", { class: "section-title" }, "Your books", h("small", null, String(d.books.length))),
    list,
    suggested,
    h("p", { class: "row wrap", style: { gap: "8px", marginTop: "18px" } }, h("a", { class: "btn ghost small", href: "/catalogue?section=islamic", "data-link": "" }, icon("library"), "See them in the Library")),
  );
  draw();
  timer = setInterval(() => { if (!main.isConnected) return clearInterval(timer); if (d.books.some((b) => b.status === "processing" || b.waiting)) refresh(); }, 10000);
  onCleanup(() => clearInterval(timer));
}
