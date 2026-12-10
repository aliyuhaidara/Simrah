import { api } from "../api.js";
import { go, state } from "../main.js";
import { saveBundle } from "../offline.js";
import { bar, companionFace, confetti, fmtBytes, h, icon, plural, toast } from "../ui.js";
import { allowanceMeter, outOfCard } from "../quota.js";
import { readFirst } from "../uploadRead.js";

const TIPS = [
  "Tip: short daily sessions beat long cramming sessions — your brain consolidates memories while you sleep.",
  "Tip: when a quiz question catches you out, that's the moment you're learning the most.",
  "Tip: flashcards come back just before you'd forget them. Review a few every day.",
  "Tip: try explaining a topic out loud in your own words. If you can teach it, you know it.",
  "Tip: set your exam date and the plan will tell you how many lessons a day to aim for.",
];

const KIND_LABEL = { pdf: "PDF", docx: "DOC", pptx: "PPT", text: "TXT", image: "IMG", audio: "AUD" };

/** v2.42.6 Photos of pages can be read on this phone (Tesseract), so they are welcome even with the AI switched off. */
const phoneCanRead = () => typeof WebAssembly === "object" && typeof Worker === "function";
const photosOk = () => state.config.ai.enabled || phoneCanRead();

function accepts() {
  const ai = state.config.ai;
  const list = [".pdf", ".docx", ".pptx", ".txt", ".md"];
  if (photosOk()) list.push("image/*", ".heic");
  if (ai.enabled && ai.audio) list.push("audio/*", ".mp3", ".m4a", ".wav", ".ogg", ".webm", ".mp4");
  return list.join(",");
}

function uploader({ packId, onPackNeeded, list, onChange, onCatalogue }) {
  const rows = [];
  const input = h("input", { type: "file", multiple: true, accept: accepts(), class: "sr-only", id: "file-input" });
  const camera = h("input", { type: "file", accept: "image/*", capture: "environment", class: "sr-only" });
  const handle = async (files) => {
    if (!files.length) return;
    const id = packId || (await onPackNeeded(files[0]));
    packId = id;
    for (const file of files) {
      const prog = bar(0);
      const status = h("span", null, fmtBytes(file.size) + " · waiting…");
      const row = h("div", { class: "file-row" }, h("span", { class: "file-ico" }, (file.name.split(".").pop() || "").slice(0, 4).toUpperCase()), h("div", { class: "fr-body" }, h("b", null, file.name), status, prog));
      list.append(row);
      rows.push({ file, row, ok: false });
    }
    for (const r of rows.filter((x) => !x.started)) {
      r.started = true;
      const status = r.row.querySelector(".fr-body span");
      const fill = r.row.querySelector(".bar > i");
      status.textContent = fmtBytes(r.file.size) + " · uploading…";
      try {
        const phone = await readFirst(r.file, state.config.ai.enabled, (m, f) => { status.textContent = m; if (f != null) fill.style.width = Math.round(f * 100) + "%"; });
        const small = phone?.file || (await shrinkImage(r.file));
        if (phone?.file) status.textContent = `Read on your phone · ${phone.words} words · uploading the text…`;
        else if (small !== r.file) status.textContent = `${fmtBytes(r.file.size)} → ${fmtBytes(small.size)} · uploading…`;
        fill.style.width = "0%";
        const res = await api.upload(`/api/packs/${packId}/files?name=${encodeURIComponent(small.name)}`, small, (f) => (fill.style.width = f * 100 + "%"));
        r.ok = true;
        fill.style.width = "100%";
        status.textContent = phone?.file ? `Read on your phone, no AI used · ${phone.words} words · ready to process` : `${fmtBytes(res.size)} · ready to process${phone?.note ? ` · ${phone.note}` : ""}`;
        if (phone?.file) r.row.querySelector(".file-ico").textContent = phone.pdf ? "PDF" : "IMG";
        if (!phone?.file) r.row.querySelector(".file-ico").textContent = KIND_LABEL[res.kind] || "FILE";
        r.row.append(h("span", { style: { color: "var(--good)" } }, icon("check")));
        if (res.catalogue) onCatalogue?.(res.catalogue, rows.length);
      } catch (e) {
        status.textContent = e.message;
        status.style.color = "var(--bad)";
        r.row.querySelector(".bar")?.remove();
      }
      onChange(rows.filter((x) => x.ok).length, rows.filter((x) => x.ok).map((x) => x.file.name));
    }
  };
  input.addEventListener("change", () => { handle([...input.files]); input.value = ""; });
  camera.addEventListener("change", () => { handle([...camera.files]); camera.value = ""; });
  const drop = h("label", { class: "drop", for: "file-input", tabindex: "0" },
    icon("upload"),
    h("b", null, "Choose files or drag them here"),
    h("span", { class: "small muted" }, `PDF, Word, PowerPoint, text${photosOk() ? ", photos of pages" : ""}${state.config.ai.enabled && state.config.ai.audio ? ", lecture recordings" : ""} · up to ${state.config.maxUploadMb} MB each`),
    input);
  drop.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.click()));
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); handle([...e.dataTransfer.files]); });
  return h("div", null, drop,
    photosOk() ? h("button", { class: "btn ghost block", style: { marginTop: "10px" }, onclick: () => camera.click() }, icon("camera"), "Take a photo of a page or your notes") : null,
    // Shown only when the AI plan in use lets its provider learn from what is sent (Meta's Contributor models).
    state.config.ai.trains ? h("p", { class: "tiny muted", style: { margin: "10px 2px 0" } }, "Your material is sent to Meta's AI to write your lessons, and Meta may use it to improve its AI models. Leave out anything confidential.") : null,
    camera);
}

/**
 * The build screen. The point of it is that nobody waits for a whole module: lessons appear one by one as they are
 * written, and the first one can be started straight away while the rest are still being written. When the build is
 * done it shows what the upload turned into.
 */
async function buildAndWait(main, packId, { started = false } = {}) {
  if (!started) {
    try {
      await api.post(`/api/packs/${packId}/build`);
    } catch (e) {
      // The week's uploads ran out, or the AI budget did: explain on the upload screen rather than a dead end here.
      if (e.quota || e.budget) { toast(e.message); return go("/new", { replace: true }); }
      throw e;
    }
  }
  const who = state.config.assistantName;
  main.className = "main";
  const title = h("h2", null, `${who} is building your course`);
  const msg = h("p", { class: "muted build-msg" }, "Starting…");
  const prog = bar(2);
  const cta = h("div", { class: "build-cta" });
  const list = h("ol", { class: "build-lessons" });
  const tip = h("p", { class: "tips" }, TIPS[0]);
  const stop = h("button", { class: "btn ghost small", type: "button", onclick: async (e) => {
    e.currentTarget.disabled = true;
    await api.post(`/api/packs/${packId}/cancel`).catch(() => {});
    toast("Stopped. Nothing else will be built for this course.");
    go("/library", { replace: true });
  } }, "Stop building");
  const foot = h("p", { class: "tiny muted", style: { margin: "14px 0 10px" } }, "You can leave this page. The course carries on building and will be in My courses.");
  const card = h("div", { class: "card build-live" },
    h("div", { class: "build-head" }, h("span", { class: "build-face" }, companionFace(56)), h("div", null, title, msg)),
    prog, cta, list, tip, foot, stop);
  main.replaceChildren(card);

  let i = 0;
  const tipTimer = setInterval(() => (tip.textContent = TIPS[++i % TIPS.length]), 6000);
  const seen = new Set();
  const lessonRow = (t, n) => h("li", { class: "bl-row pop" }, h("span", { class: "bl-tick" }, icon("check")), h("span", { class: "bl-body" }, h("b", null, t.title), h("small", null, `Lesson ${n} · ${t.minutes} min`)));
  const writing = h("li", { class: "bl-row writing" }, h("span", { class: "bl-tick" }, h("i", { class: "boot-mark small" })), h("span", { class: "bl-body" }, h("b", null, "Writing the next lesson…"), h("small", null, "Explanation, a real example, practice questions")));
  let firstId = null;
  const draw = (p) => {
    const topics = [...p.topics].sort((a, b) => a.ord - b.ord);
    // Lessons are written a few at a time, so they can finish out of order: keep the list in course order.
    if (topics.some((t) => !seen.has(t.id))) {
      for (const t of topics) seen.add(t.id);
      list.replaceChildren(...topics.map((t, k) => lessonRow(t, k + 1)), ...(p.status === "processing" ? [writing] : []));
    }
    const first = topics.find((t) => !t.mastery?.learned) || topics[0];
    // Offer the first lesson once it is really the first: lesson 1 of a new course, or after a few are in.
    const ready = first && (first.ord === 0 || topics.length >= 3 || p.status === "ready");
    if (ready && first.id !== firstId) {
      firstId = first.id;
      const n = topics.indexOf(first) + 1;
      cta.replaceChildren(
        h("a", { class: "btn big block", href: `/topic/${first.id}/learn`, "data-link": "" }, icon("play"), topics.some((t) => t.mastery?.learned) ? `Continue: lesson ${n}` : `Start lesson ${n} now`),
        p.status === "processing" ? h("p", { class: "small muted center", style: { margin: "8px 0 0" } }, `No need to wait. ${who} keeps writing the rest while you learn.`) : null);
    }
  };
  try {
    for (;;) {
      if (!document.body.contains(card)) return;
      const p = await api.get(`/api/packs/${packId}`);
      if (!document.body.contains(card)) return;
      if (p.status === "failed") {
        main.replaceChildren(h("div", { class: "card" }, h("h2", null, "We couldn't build this course"), h("p", { class: "notice error" }, p.error || "Unknown problem."),
          h("p", { class: "small muted" }, "This upload has not been counted against your allowance."),
          h("div", { class: "row wrap", style: { gap: "8px" } },
            h("a", { class: "btn", href: `/pack/${packId}/add`, "data-link": "" }, "Try other files"),
            h("a", { class: "btn ghost", href: `/support?topic=${encodeURIComponent("A course didn't build")}&text=${encodeURIComponent(p.error || "")}`, "data-link": "" }, icon("lifebuoy"), "Get help"))));
        return;
      }
      draw(p);
      if (p.status === "ready") {
        confetti();
        saveBundle(packId).catch(() => {}); // keep a copy on this device straight away, so it works offline
        return readyCard(main, p);
      }
      if (p.job) {
        msg.textContent = p.job.total ? (p.job.done >= p.job.total ? "Finishing up…" : `Writing lesson ${Math.min(p.job.done + 1, p.job.total)} of ${p.job.total}`) : p.job.message || "Working…";
        prog.firstChild.style.width = Math.max(2, p.job.progress) + "%";
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
  } finally {
    clearInterval(tipTimer);
  }
}

/** "Your course is ready": what one upload turned into, and one button into the first lesson. */
function readyCard(main, p) {
  const topics = [...p.topics].sort((a, b) => a.ord - b.ord);
  const next = topics.find((t) => !t.mastery?.learned) || topics[0];
  const q = p.questions || {};
  const questions = (q.objective || 0) + (q.fill || 0) + (q.written || 0);
  const minutes = topics.reduce((n, t) => n + t.minutes, 0);
  const tile = (value, label) => h("div", { class: "ready-stat" }, h("b", null, String(value)), h("span", null, label));
  const started = topics.some((t) => t.mastery?.learned);
  main.replaceChildren(h("div", { class: "card build-live ready" },
    h("span", { class: "ready-badge" }, icon("check")),
    h("h2", null, "Your course is ready"),
    h("p", { class: "muted" }, p.title),
    h("div", { class: "ready-stats" },
      tile(topics.length, topics.length === 1 ? "lesson" : "lessons"),
      tile(questions, "practice questions"),
      tile(p.cards || 0, "flashcards"),
      tile(minutes < 60 ? `${minutes}m` : `${Math.round(minutes / 6) / 10}h`, "of study")),
    next ? h("a", { class: "btn big block", href: `/topic/${next.id}/learn`, "data-link": "" }, icon("play"), started ? `Continue: ${next.title}` : `Start lesson 1 · ${next.minutes} min`) : null,
    h("a", { class: "btn ghost block", href: `/pack/${p.id}`, "data-link": "", style: { marginTop: "8px" } }, "See the whole course"),
    p.error ? h("p", { class: "notice small", style: { marginTop: "14px", textAlign: "left" } }, p.error) : null,
    h("p", { class: "tiny muted", style: { marginTop: "14px" } }, icon("saved"), " Saved on this device, so it works with no connection.")));
}

/** Files that share a long common start (e.g. "ACC101 week 1/2/3") are probably one course. */
function looksLikeOneCourse(names) {
  const base = names.map((n) => n.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
  const first = base[0];
  let common = first.length;
  for (const b of base) {
    let i = 0;
    while (i < common && b[i] === first[i]) i++;
    common = i;
  }
  return common >= 6;
}

/** The week's uploads are used up: say so, with the way to ask for more and what is still free. */
function noUploadsLeft(main, q) {
  const cat = state.config.catalogue || {};
  main.replaceChildren(
    h("h2", { class: "page-title" }, "New course"),
    outOfCard(q, "courses", {
      onChange: (fresh) => noUploadsLeft(main, fresh),
      extra: cat.on && cat.count ? h("a", { class: "btn soft", href: "/catalogue", "data-link": "" }, icon("compass"), "Browse ready-made courses") : null,
    }),
    cat.on && cat.count ? h("p", { class: "small muted center" }, "Courses from the Library are free to add. They don't use an upload.") : null);
}

/**
 * v1.15 Link to lesson: paste a web article, a YouTube video (with captions) or a link to a PDF. The server reads it
 * and adds its text to the course as a file, so it is built like any upload.
 */
function linkBox({ ensurePack, list, onAdded, onCatalogue }) {
  if (state.config.features?.links === false) return null;
  const input = h("input", { class: "input", type: "url", inputmode: "url", placeholder: "https://… an article, a YouTube video or a PDF", maxlength: 2000 });
  const add = h("button", { class: "btn soft", type: "button" }, icon("plus"), "Add link");
  const go_ = async () => {
    const url = input.value.trim();
    if (!url) return toast("Paste a link first.");
    add.disabled = true;
    const status = h("span", null, "Reading the link…");
    const row = h("div", { class: "file-row" }, h("span", { class: "file-ico" }, "LINK"), h("div", { class: "fr-body" }, h("b", null, url.replace(/^https?:\/\//, "").slice(0, 80)), status));
    list.append(row);
    try {
      const id = await ensurePack(url);
      const r = await api.post(`/api/packs/${id}/link`, { url }, { noOffline: true });
      row.querySelector("b").textContent = r.title || r.filename;
      row.querySelector(".file-ico").textContent = r.from === "video" ? "VID" : r.from === "pdf" ? "PDF" : "WEB";
      status.textContent = `${r.from === "video" ? "Video captions" : r.from === "pdf" ? "PDF" : "Article"} · ${fmtBytes(r.size)} · ready to process`;
      row.append(h("span", { style: { color: "var(--good)" } }, icon("check")));
      input.value = "";
      onAdded(r);
      if (r.catalogue) onCatalogue?.(r.catalogue);
    } catch (e) {
      status.textContent = e.message;
      status.style.color = "var(--bad)";
    }
    add.disabled = false;
  };
  add.addEventListener("click", go_);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go_(); } });
  return h("div", { class: "card link-box" },
    h("div", { class: "fc-head" }, h("span", { class: "fc-ico soft" }, icon("globe")), h("b", { class: "grow" }, "Or build from a link")),
    h("p", { class: "small muted", style: { margin: "0 0 8px" } }, "A web article, a YouTube video with captions, or a link to a PDF. It becomes lessons, flashcards and quizzes like any file."),
    h("div", { class: "row", style: { gap: "8px" } }, input, add));
}

export async function newPack({ main, setTitle }) {
  setTitle("New course", "/library");
  const q = await api.get("/api/quota", { noOffline: true }).catch(() => null);
  if (q?.limited && q.courses.left <= 0) return noUploadsLeft(main, q);
  let packId = null;
  const title = h("input", { class: "input", placeholder: "Leave blank and Simrah will name it from your file", maxlength: 100 });
  const list = h("div", { style: { marginTop: "14px" } });
  const titleField = h("label", { class: "field" }, h("span", null, "Course name"), title);
  let mode = "one";
  let userPicked = false;
  const organise = h("div", { class: "organise", hidden: true });
  const build = h("button", { class: "btn block big", disabled: true, onclick: async () => {
    if (mode === "each") {
      build.disabled = true;
      try {
        const r = await api.post(`/api/packs/${packId}/split`);
        toast(`Building ${r.packIds.length} separate courses…`);
        return go("/library", { replace: true });
      } catch (e) {
        build.disabled = false;
        return toast(e.message);
      }
    }
    return buildAndWait(main, packId);
  } }, icon("sparkle"), "Build my lessons");
  const drawOrganise = (names) => {
    organise.hidden = names.length < 2;
    if (names.length < 2) return;
    if (!userPicked) mode = looksLikeOneCourse(names) ? "one" : "each";
    const opt = (v, t, d) => {
      const b = h("button", { type: "button", class: "opt" + (mode === v ? " on" : ""), role: "radio", "aria-checked": String(mode === v) }, h("b", null, t), h("span", null, d));
      b.addEventListener("click", () => { mode = v; userPicked = true; drawOrganise(names); refreshBuild(names.length); });
      return b;
    };
    // Separate courses are separate uploads: with fewer left than files, only "one course" is possible.
    const left = q?.limited ? q.courses.left : Infinity;
    const tooMany = names.length > left;
    if (tooMany) mode = "one";
    const each = opt("each", `${names.length} separate courses`, tooMany ? `Needs ${names.length} uploads. You have ${left} left this ${q?.period || "week"}.` : q?.limited ? `Each file is its own course. Uses ${names.length} of your ${left} uploads.` : "Each file is its own course, with its own lessons, quizzes and progress.");
    each.disabled = tooMany;
    organise.replaceChildren(
      h("p", { class: "small", style: { margin: "0 0 8px", fontWeight: 700 } }, `You added ${names.length} files. How should we organise them?`),
      h("div", { class: "opts", role: "radiogroup" },
        opt("one", "One course", q?.limited ? "They all belong together. Uses 1 upload." : "They all belong together (e.g. slides and notes for the same course)."),
        each),
    );
    title.disabled = mode === "each" || !!packId;
    titleField.hidden = mode === "each";
  };
  const refreshBuild = (n) => {
    build.disabled = n === 0;
    build.lastChild.textContent = n > 1 && mode === "each" ? `Build ${n} separate courses` : n > 1 ? `Build my lessons from ${n} files` : "Build my lessons";
  };
  // The very file being uploaded is already a finished course in the catalogue: offer that instead of building again.
  const match = h("div");
  const offerCatalogue = (m, files) => {
    const add = h("button", { class: "btn small", type: "button" }, icon("plus"), "Add it instead");
    add.addEventListener("click", async () => {
      add.disabled = true;
      try {
        const r = await api.post(`/api/catalogue/${m.id}/add`, {}, { noOffline: true });
        // The half-made course for this upload is no longer needed (unless other files were added to it too).
        if (packId && files <= 1) await api.del(`/api/packs/${packId}`).catch(() => {});
        toast("Added — ready to study");
        saveBundle(r.packId).catch(() => {});
        go(`/pack/${r.packId}`, { replace: true });
      } catch (e) {
        add.disabled = false;
        toast(e.message);
      }
    });
    match.replaceChildren(h("div", { class: "notice info cat-match" }, icon("compass"),
      h("span", null, h("b", null, "This is already a finished course in the Library. "), `“${m.title}” (${m.lessons} lessons) is ready now — no need to build it again.`),
      h("span", { class: "row", style: { gap: "8px" } }, add, h("button", { class: "btn small ghost", type: "button", onclick: () => match.replaceChildren() }, "Build mine anyway"))));
  };
  const cat = state.config.catalogue || { on: false, count: 0 };
  const up = uploader({
    packId: null,
    list,
    onCatalogue: offerCatalogue,
    onPackNeeded: async (file) => {
      if (packId) return packId; // a link already started this course
      // No name typed: the file name stands in until Simrah reads the file and names the course properly.
      const typed = title.value.trim();
      const t = typed || file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
      if (!typed) title.placeholder = "Simrah will name it from your file";
      title.disabled = true;
      const r = await api.post("/api/packs", { title: t, auto: !typed });
      packId = r.id;
      history.replaceState(history.state, "", `/pack/${packId}/add`);
      return packId;
    },
    onChange: (n, names = []) => {
      files = { n, names };
      drawOrganise([...names, ...links]);
      refreshBuild(n + links.length);
    },
  });
  let files = { n: 0, names: [] };
  const links = [];
  const fromLink = linkBox({
    list,
    onCatalogue: (m) => offerCatalogue(m, files.n + links.length),
    ensurePack: async (url) => {
      if (packId) return packId;
      const typed = title.value.trim();
      title.disabled = true;
      const r = await api.post("/api/packs", { title: typed || url.replace(/^https?:\/\/(www\.)?/, "").split(/[/?#]/)[0], auto: !typed });
      packId = r.id;
      history.replaceState(history.state, "", `/pack/${packId}/add`);
      return packId;
    },
    onAdded: (r) => {
      links.push(r.filename);
      drawOrganise([...files.names, ...links]);
      refreshBuild(files.n + links.length);
    },
  });
  main.replaceChildren(
    h("h2", { class: "page-title" }, "New course"),
    h("p", { class: "lead" }, "Add the material for one course: the module, slides, your notes. Add all its files together, as they count as one upload."),
    allowanceMeter(q, "courses"),
    cat.count ? h("a", { class: "notice info small role-nudge", href: "/catalogue", "data-link": "" }, icon("compass"), h("span", null, h("b", null, "It may already be built. "), `Check the ${cat.count} ready-made course${cat.count === 1 ? "" : "s"} in the Library first.`), icon("next")) : null,
    titleField,
    up,
    fromLink,
    list,
    match,
    organise,
    h("div", { style: { marginTop: "18px" } }, build),
    !state.config.ai.enabled ? h("p", { class: "notice info small", style: { marginTop: "14px" } }, "Lessons are built from the text in your files. When your administrator switches on the AI engine, you'll also get plain-language explanations, analogies, handwritten notes and lecture recordings.") : null,
  );
}

export async function addFiles({ main, setTitle, params }) {
  const pack = await api.get(`/api/packs/${params.id}`);
  setTitle(pack.status === "processing" ? pack.title : "Add files", pack.status === "processing" ? "/library" : `/pack/${params.id}`);
  if (pack.status === "processing") return buildAndWait(main, pack.id, { started: true }).catch(() => go("/library"));
  const q = await api.get("/api/quota", { noOffline: true }).catch(() => null);
  if (q?.limited && q.courses.left <= 0) return noUploadsLeft(main, q);
  const list = h("div", { style: { marginTop: "14px" } },
    pack.sources.filter((s) => s.status === "uploaded" || s.status === "failed").map((s) =>
      h("div", { class: "file-row" }, h("span", { class: "file-ico" }, KIND_LABEL[s.kind] || "FILE"),
        h("div", { class: "fr-body" }, h("b", null, s.filename), h("span", { style: s.error ? { color: "var(--bad)" } : null }, s.error || `${fmtBytes(s.size)} · ready to process`)))));
  let ready = pack.sources.filter((s) => s.status === "uploaded").length;
  const build = h("button", { class: "btn block big", disabled: !ready, onclick: () => buildAndWait(main, pack.id) }, icon("sparkle"), "Build lessons from new files");
  main.replaceChildren(
    h("h2", { class: "page-title" }, pack.title),
    h("p", { class: "lead" }, "New files become new lessons at the end of this course. Your progress so far is kept."),
    allowanceMeter(q, "courses"),
    uploader({ packId: pack.id, list, onPackNeeded: async () => pack.id, onChange: (n) => (build.disabled = ready + n === 0) }),
    linkBox({ list, ensurePack: async () => pack.id, onAdded: () => { ready += 1; build.disabled = false; } }),
    list,
    h("div", { style: { marginTop: "18px" } }, build),
  );
}

/** Phone photos are 3–8 MB; text in them stays readable at 2000 px and ~80% quality, which is far smaller. */
async function shrinkImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 400 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.8));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}
