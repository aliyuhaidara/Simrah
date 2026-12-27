// v1.45 Administration → Build ahead: have Simrah write shared lessons before learners ask for them. Whatever is
// already written is skipped, so nothing is paid for twice, and learners who open it later get it at once, free.
import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { CHEF_LANGS, DEEN_LANG_NAMES, TALK_BY } from "../talkLangs.js";

export async function adminBuildAhead({ main, setTitle }) {
  setTitle("Build ahead", location.pathname.startsWith("/admin/library/") ? "/admin/library" : "/admin");
  main.className = "main wide admin-page ba-page";
  const who = state.config.assistantName;
  let d = await api.get("/api/admin/build-ahead");
  // v1.63.1 the IJMB A-Level subjects, from the School subjects list
  let ij = await api.get("/api/admin/school").then((r) => r.subjects.flatMap((s) => s.options.filter((o) => o.track === "ijmb").map((o) => ({ ...o, subject: s.id, name: s.name })))).catch(() => []);
  let timer = null;
  const pickedPromo = new Set(), pickedDeen = new Set();

  const pill = (st, text) => h("span", { class: "pill" + (st === "ready" ? " good" : "") }, st === "ready" ? icon("check") : st === "building" ? icon("refresh") : null, text);
  const runBox = h("div");
  const drawRun = () => {
    const r = d.run;
    if (!r.startedAt) return runBox.replaceChildren();
    const pct = r.total ? Math.round(((r.done + r.skipped + r.failed) / r.total) * 100) : 0;
    const stop = h("button", { class: "btn ghost small", type: "button" }, icon("pause"), "Stop after this lesson");
    stop.addEventListener("click", async () => { d.run = await api.post("/api/admin/build-ahead/stop", {}); drawRun(); });
    runBox.replaceChildren(h("div", { class: "card stack ba-run" },
      h("b", null, r.running ? `${who} is writing: ${r.label}` : `Finished: ${r.label}`),
      h("div", { class: "bar" }, h("i", { style: { width: `${pct}%` } })),
      h("p", { class: "small muted", style: { margin: 0 } }, `${r.done} written · ${r.skipped} already there (skipped, no cost) · ${r.failed} not written · ${r.total} in all`, r.current ? h("br") : null, r.current ? `Now: ${r.current}` : null),
      r.errors.length ? h("details", { class: "small" }, h("summary", null, "What went wrong"), h("ul", null, r.errors.map((e) => h("li", null, e)))) : null,
      r.running ? stop : null));
    clearTimeout(timer);
    if (r.running) timer = setTimeout(async () => { if (!main.isConnected) return; d = await api.get("/api/admin/build-ahead").catch(() => d); draw(); }, 4000);
  };

  // Promotion exam papers
  const promoBox = h("div", { class: "stack" });
  const promoBtn = h("button", { class: "btn", type: "button" }, icon("sparkle"), "Build the chosen papers");
  promoBtn.addEventListener("click", async () => {
    if (!pickedPromo.size) return toast("Tick at least one paper.");
    promoBtn.disabled = true;
    try { const r = await api.post("/api/admin/build-ahead/promotion", { ids: [...pickedPromo] }); d = r; pickedPromo.clear(); toast(`${r.started} paper${r.started === 1 ? " is" : "s are"} being built${r.skipped ? `; ${r.skipped} already written or building` : ""}. Follow them in What the AI is building.`); draw(); } catch (e) { toast(e.message); }
    promoBtn.disabled = false;
  });
  const drawPromo = () => promoBox.replaceChildren(
    h("label", { class: "check-row small" }, h("input", { type: "checkbox", onchange: (e) => { for (const p of d.promotion) if (p.state !== "ready" && p.state !== "building") e.target.checked ? pickedPromo.add(p.id) : pickedPromo.delete(p.id); drawPromo(); } }), h("span", null, "Choose every paper not fully written")),
    h("div", { class: "ba-list" }, d.promotion.map((p) => {
      const done = p.state === "ready" || p.state === "building";
      const box = h("input", { type: "checkbox", checked: pickedPromo.has(p.id), disabled: done, "aria-label": p.name });
      box.addEventListener("change", () => { box.checked ? pickedPromo.add(p.id) : pickedPromo.delete(p.id); });
      return h("label", { class: "ba-row" }, box, h("span", { class: "grow" }, h("b", null, `${p.emoji} ${p.name}`.trim()), h("small", null, `${p.ready} of ${p.topics} lessons written`)),
        pill(p.state, p.state === "ready" ? "Ready" : p.state === "building" ? "Being built" : p.state === "partial" ? "Part written" : "Not yet"));
    })),
    promoBtn);

  // Knowledge Library
  const deenBox = h("div", { class: "stack" });
  const deenBtn = h("button", { class: "btn", type: "button" }, icon("sparkle"), "Write the missing lessons");
  deenBtn.addEventListener("click", async () => {
    if (!pickedDeen.size) return toast("Tick at least one subject.");
    deenBtn.disabled = true;
    try { d = await api.post("/api/admin/build-ahead/deen", { subjects: [...pickedDeen] }); pickedDeen.clear(); draw(); } catch (e) { toast(e.message); }
    deenBtn.disabled = false;
  });
  const drawDeen = () => deenBox.replaceChildren(
    h("div", { class: "ba-list" }, d.deen.map((s) => {
      const full = s.written >= s.total;
      const box = h("input", { type: "checkbox", checked: pickedDeen.has(s.id), disabled: full, "aria-label": s.name });
      box.addEventListener("change", () => { box.checked ? pickedDeen.add(s.id) : pickedDeen.delete(s.id); });
      return h("label", { class: "ba-row" }, box, h("span", { class: "grow" }, h("b", null, s.name), h("small", null, `${s.written} of ${s.total} lessons written`)), pill(full ? "ready" : "", full ? "Ready" : s.written ? "Part written" : "Not yet"));
    })),
    deenBtn);

  // v1.53 Deen Academy's lessons in full
  const pickedDeep = new Set();
  const deepBox = h("div", { class: "stack" });
  const deepBtn = h("button", { class: "btn", type: "button" }, icon("sparkle"), "Write the chosen subjects in full");
  // v1.54 the same lessons in Hausa, Yoruba or Fulfulde, translated once for everyone.
  const LANGS = Object.keys(DEEN_LANG_NAMES).map((c) => (c ? [c, `In ${TALK_BY[c].name}`] : ["", "In English (the full lessons)"]));
  let deepLang = "";
  const deepLangSel = h("select", { class: "input" }, LANGS.map(([v, t]) => h("option", { value: v }, t)));
  deepLangSel.addEventListener("change", () => { deepLang = deepLangSel.value; pickedDeep.clear(); deepBtn.lastChild.textContent = deepLang ? `Translate the chosen subjects` : "Write the chosen subjects in full"; drawDeep(); });
  deepBtn.addEventListener("click", async () => {
    if (!pickedDeep.size) return toast("Tick at least one subject.");
    deepBtn.disabled = true;
    try { d = await api.post("/api/admin/build-ahead/deep", { subjects: [...pickedDeep], lang: deepLang }); pickedDeep.clear(); draw(); } catch (e) { toast(e.message); }
    deepBtn.disabled = false;
  });
  const drawDeep = () => {
    const done = (s) => (deepLang ? s.langs?.[deepLang] || 0 : s.written);
    const left = (d.deep || []).reduce((n, s) => n + s.total - done(s), 0);
    const langName = LANGS.find(([v]) => v === deepLang)?.[1].replace(/^In /, "");
    deepBox.replaceChildren(deepLangSel,
      h("div", { class: "ba-list" }, (d.deep || []).map((s) => {
        const full = done(s) >= s.total;
        const box = h("input", { type: "checkbox", checked: pickedDeep.has(s.id), disabled: full, "aria-label": s.name });
        box.addEventListener("change", () => { box.checked ? pickedDeep.add(s.id) : pickedDeep.delete(s.id); });
        return h("label", { class: "ba-row" }, box, h("span", { class: "grow" }, h("b", null, s.name), h("small", null, deepLang ? `${done(s)} of ${s.total} lessons in ${langName}` : `${s.written} of ${s.total} lessons written in full`)), pill(full ? "ready" : "", full ? "Ready" : done(s) ? "Part written" : "Not yet"));
      })),
      h("p", { class: "small muted", style: { margin: 0 } }, `${left} lesson${left === 1 ? "" : "s"} still to write. Each is one long AI answer (about 1,500 to 2,000 words with its exam), written once and kept for every learner. A lesson nobody has built opens in its short form and is written in full the first time a learner opens it.`),
      deepBtn);
  };

  // v1.59 Chef Simrah's recipes, in any of her languages
  const pickedChef = new Set();
  let chefLang = "";
  const chefBox = h("div", { class: "stack" });
  const chefBtn = h("button", { class: "btn", type: "button" }, icon("sparkle"), "Write the chosen cuisines");
  const chefLangSel = h("select", { class: "input" }, CHEF_LANGS.map((c) => (c === "en" ? ["", "In English"] : [c, `In ${TALK_BY[c].name}`])).map(([v, t]) => h("option", { value: v }, t)));
  chefLangSel.addEventListener("change", () => { chefLang = chefLangSel.value; pickedChef.clear(); drawChef(); });
  chefBtn.addEventListener("click", async () => {
    if (!pickedChef.size) return toast("Tick at least one cuisine.");
    chefBtn.disabled = true;
    try { d = await api.post("/api/admin/build-ahead/chef", { cuisines: [...pickedChef], lang: chefLang }); pickedChef.clear(); draw(); } catch (e) { toast(e.message); }
    chefBtn.disabled = false;
  });
  const drawChef = () => {
    const done = (c) => (chefLang ? c.langs?.[chefLang] || 0 : c.written);
    const left = (d.chef || []).reduce((n, c) => n + c.total - done(c), 0);
    chefBox.replaceChildren(chefLangSel,
      h("div", { class: "ba-list" }, (d.chef || []).map((c) => {
        const full = done(c) >= c.total;
        const box = h("input", { type: "checkbox", checked: pickedChef.has(c.id), disabled: full, "aria-label": c.name });
        box.addEventListener("change", () => { box.checked ? pickedChef.add(c.id) : pickedChef.delete(c.id); });
        return h("label", { class: "ba-row" }, box, h("span", { class: "grow" }, h("b", null, c.name), h("small", null, `${done(c)} of ${c.total} recipes${chefLang ? ` in ${TALK_BY[chefLang].name}` : ""}`)), pill(full ? "ready" : "", full ? "Ready" : done(c) ? "Part written" : "Not yet"));
      })),
      h("p", { class: "small muted", style: { margin: 0 } }, `${left} recipe${left === 1 ? "" : "s"} still to write. Each is one AI answer, kept for everyone. A recipe nobody has built is written the first time someone opens it.`),
      chefBtn);
  };

  // v1.63.1 IJMB A-Level subjects: built into the Library like School subjects, one course per subject
  const pickedIj = new Set();
  const ijBox = h("div", { class: "stack" });
  const ijBtn = h("button", { class: "btn", type: "button" }, icon("sparkle"), "Build the chosen subjects");
  ijBtn.addEventListener("click", async () => {
    if (!pickedIj.size) return toast("Tick at least one subject.");
    ijBtn.disabled = true;
    try {
      const r = await api.post("/api/admin/school/build", { items: ij.filter((o) => pickedIj.has(o.key)).map((o) => ({ subject: o.subject, track: "ijmb", cls: null })) });
      pickedIj.clear();
      toast(`${r.started} IJMB subject${r.started === 1 ? " is" : "s are"} being built${r.skipped ? `; ${r.skipped} already built or building` : ""}${r.errors.length ? `. ${r.errors[0]}` : ""}. Follow them in What the AI is building.`);
      ij = await api.get("/api/admin/school").then((x) => x.subjects.flatMap((s) => s.options.filter((o) => o.track === "ijmb").map((o) => ({ ...o, subject: s.id, name: s.name })))).catch(() => ij);
      drawIj();
    } catch (e) { toast(e.message); }
    ijBtn.disabled = false;
  });
  const drawIj = () => ijBox.replaceChildren(
    ij.length ? h("label", { class: "check-row small" }, h("input", { type: "checkbox", onchange: (e) => { for (const o of ij) if (o.state === "none") e.target.checked ? pickedIj.add(o.key) : pickedIj.delete(o.key); drawIj(); } }), h("span", null, "Choose every subject not built yet")) : h("p", { class: "small muted" }, "The IJMB subjects could not be loaded."),
    h("div", { class: "ba-list" }, ij.map((o) => {
      const done = o.state !== "none";
      const box = h("input", { type: "checkbox", checked: pickedIj.has(o.key), disabled: done, "aria-label": o.name });
      box.addEventListener("change", () => { box.checked ? pickedIj.add(o.key) : pickedIj.delete(o.key); });
      return h("label", { class: "ba-row" }, box, h("span", { class: "grow" }, h("b", null, o.name), h("small", null, `${o.topics} A-Level lessons`)),
        pill(o.state === "listed" ? "ready" : o.state === "building" ? "building" : "", o.state === "listed" ? "In the Library" : o.state === "building" ? "Being built" : o.state === "none" ? "Not yet" : "Built, not listed"));
    })),
    h("p", { class: "small muted", style: { margin: 0 } }, `${ij.filter((o) => o.state === "listed").length} of ${ij.length} in the Library. Up to 20 at a time; each subject's lessons are written once and shared by every IJMB learner.`),
    ijBtn);

  // v1.61 General Knowledge questions
  const pickedTrivia = new Set();
  const triviaBox = h("div", { class: "stack" });
  const rounds = h("select", { class: "input", "aria-label": "How many" }, [1, 2, 3, 5].map((n) => h("option", { value: n }, `${n * 20} new questions in each`)));
  const triviaBtn = h("button", { class: "btn", type: "button" }, icon("sparkle"), "Write more questions");
  triviaBtn.addEventListener("click", async () => {
    if (!pickedTrivia.size) return toast("Tick at least one category.");
    triviaBtn.disabled = true;
    try { d = await api.post("/api/admin/build-ahead/trivia", { cats: [...pickedTrivia], rounds: Number(rounds.value) }); pickedTrivia.clear(); draw(); } catch (e) { toast(e.message); }
    triviaBtn.disabled = false;
  });
  const drawTrivia = () => triviaBox.replaceChildren(
    h("div", { class: "ba-list" }, (d.trivia || []).map((c) => {
      const box = h("input", { type: "checkbox", checked: pickedTrivia.has(c.id), "aria-label": c.name });
      box.addEventListener("change", () => { box.checked ? pickedTrivia.add(c.id) : pickedTrivia.delete(c.id); });
      return h("label", { class: "ba-row" }, box, h("span", { class: "grow" }, h("b", null, c.name), h("small", null, `${c.own} built in · ${c.added} written ahead`)));
    })),
    rounds, triviaBtn);

  // Future-ready
  const fWho = h("select", { class: "input" }, [["job", "A job (working professionals)"], ["course", "A course of study (university and college)"], ["ss", "Senior secondary (SS 1 to 3)"], ["jss", "Junior secondary (JSS 1 to 3)"]].map(([v, t]) => h("option", { value: v }, t)));
  const fName = h("input", { class: "input", maxlength: 80, placeholder: "e.g. Accountant, Nurse, Banker" });
  const fInd = h("input", { class: "input", maxlength: 60, placeholder: "Industry (optional), e.g. Banking" });
  const fRow = h("div", { class: "stack", style: { gap: "8px" } }, fName, fInd);
  fWho.addEventListener("change", () => {
    const school = fWho.value === "jss" || fWho.value === "ss";
    fRow.hidden = school;
    fInd.hidden = fWho.value !== "job";
    fName.placeholder = fWho.value === "course" ? "e.g. Accounting, Computer Science, Nursing" : "e.g. Accountant, Nurse, Banker";
  });
  const fBtn = h("button", { class: "btn", type: "button" }, icon("sparkle"), "Write the missing lessons");
  fBtn.addEventListener("click", async () => {
    fBtn.disabled = true;
    try { d = await api.post("/api/admin/build-ahead/future", { who: fWho.value, name: fName.value, industry: fInd.value }); draw(); } catch (e) { toast(e.message); }
    fBtn.disabled = false;
  });
  const futureList = h("div");
  const drawFuture = () => futureList.replaceChildren(d.future.length ? h("details", { class: "small" }, h("summary", null, `Already written for ${d.future.length} job${d.future.length === 1 ? "" : "s"}, courses or classes`),
    h("ul", null, d.future.map((f) => h("li", null, `${f.key.replace(/^campus-/, "Course: ").replace(/^school-/, "School: ").replace(/-/g, " ")} · ${f.lessons} lessons`)))) : null);

  // Search the local professional credential directory; only course building calls AI.
  const credentialSearch = h("input", { class: "input", type: "search", maxlength: 120, placeholder: "Search ICAN, PMP, CISA, nursing or another certification", "aria-label": "Search professional certifications" });
  const credentialResults = h("div", { class: "stack", style: { gap: "6px" } });
  const credentialDetail = h("div");
  const credentialBuild = h("button", { class: "btn", type: "button", disabled: true }, icon("sparkle"), "Build this course ahead");
  let certificateTimer = null, certificateHits = [], selectedCredential = null, certificateWarning = "";
  const certState = (v) => v === "ready" ? "In the Library" : v === "building" ? "Being built" : v === "partial" ? "Part-built" : v === "unknown" ? "Status unavailable" : "Not built";
  const drawCredentialResults = () => {
    const rows = certificateHits.length
      ? certificateHits.map((c) => h("button", { class: "btn ghost block", type: "button", "aria-pressed": String(selectedCredential?.id === c.id), onclick: () => { selectedCredential = c; drawCredentialResults(); drawCredentialDetail(); } },
      h("span", { class: "row between wrap", style: { gap: "8px", textAlign: "left" } }, h("span", null, h("b", null, c.name), h("small", { class: "muted", style: { display: "block" } }, c.body)), pill(c.state === "ready" ? "ready" : c.state === "building" ? "building" : "", certState(c.state)))))
      : [h("p", { class: "small muted" }, credentialSearch.value.trim().length < 2 ? "Type at least two characters to search the certification directory. This lookup is free." : "No matching certification. Try its name or awarding body.")];
    if (certificateWarning) rows.unshift(h("p", { class: "notice small" }, certificateWarning));
    credentialResults.replaceChildren(...rows);
  };
  const drawCredentialDetail = () => {
    const c = selectedCredential;
    if (!c) { credentialDetail.replaceChildren(); credentialBuild.disabled = true; return; }
    credentialDetail.replaceChildren(h("div", { class: "card flat stack" },
      h("b", null, `${c.name} · ${c.body}`),
      c.path ? h("p", { class: "small", style: { margin: 0 } }, c.path) : null,
      c.url ? h("a", { class: "small", href: c.url, target: "_blank", rel: "noopener noreferrer" }, "Open awarding body's official information") : null,
      c.outlineNote ? h("p", { class: "tiny muted", style: { margin: 0 } }, c.outlineNote) : null,
      h("p", { class: "tiny muted", style: { margin: 0 } }, c.state === "ready" && c.topics <= 24 ? `${c.lessons} lessons are in the Library from a ${c.topics || "short"}-topic outline. Expand it to cover the credential stage by stage and paper by paper; this adds one AI lesson per new topic.` : c.state === "ready" ? `${c.lessons} lessons from ${c.topics} syllabus topics are in the Library.` : c.state === "building" ? "The course is already being prepared." : c.state === "unknown" ? "The saved progress badge could not be read, but you can still start or retry this course build." : "Simrah will search for the current official syllabus, organize every stage and paper, then write a reusable lesson for each topic. Without an official syllabus, the outline is labelled provisional.")));
    const canExpand = c.state === "ready" && c.topics <= 24;
    credentialBuild.disabled = c.state === "building" || (c.state === "ready" && !canExpand);
    credentialBuild.replaceChildren(icon(c.state === "building" ? "refresh" : c.state === "ready" && !canExpand ? "check" : "sparkle"), c.state === "ready" ? canExpand ? "Expand to full stage-by-stage syllabus" : "Comprehensive course in the Library" : c.state === "building" ? "Course is being built" : "Build this course ahead");
  };
  const searchCredentials = async () => {
    clearTimeout(certificateTimer);
    const q = credentialSearch.value.trim();
    if (q.length < 2) { certificateHits = []; selectedCredential = null; certificateWarning = ""; drawCredentialResults(); drawCredentialDetail(); return; }
    certificateTimer = setTimeout(async () => {
      try {
        const r = await api.get(`/api/admin/build-ahead/certifications?${new URLSearchParams({ q })}`);
        if (credentialSearch.value.trim() !== q) return;
        certificateHits = r.results || [];
        certificateWarning = r.warning || "";
        if (selectedCredential) selectedCredential = certificateHits.find((x) => x.id === selectedCredential.id) || null;
        if (!selectedCredential && certificateHits.length) selectedCredential = certificateHits[0];
        drawCredentialResults(); drawCredentialDetail();
      } catch (e) {
        if (credentialSearch.value.trim() !== q) return;
        certificateWarning = `Search couldn't reach the certification directory: ${e.message || "server error"} Retry, or open “Certification not in the directory?” and start a course by name.`;
        drawCredentialResults();
        const retry = h("button", { class: "btn ghost small", type: "button", onclick: searchCredentials }, "Retry search");
        credentialResults.append(retry);
        customCertBox.open = true;
        customCertName.value = q;
      }
    }, 180);
  };
  credentialSearch.addEventListener("input", searchCredentials);
  credentialBuild.addEventListener("click", async () => {
    if (!selectedCredential) return;
    credentialBuild.disabled = true;
    try {
      const r = await api.post("/api/admin/build-ahead/certification", { id: selectedCredential.id, expand: selectedCredential.state === "ready" && selectedCredential.topics <= 24 });
      d = r;
      selectedCredential = { ...selectedCredential, state: r.state };
      certificateHits = certificateHits.map((c) => c.id === selectedCredential.id ? selectedCredential : c);
      toast(r.started ? `${r.name} is being built. Follow its lessons in What the AI is building.` : `${r.name} is ${r.state === "ready" ? "already in the Library" : "already being built"}.`);
      drawCredentialResults(); drawCredentialDetail();
      await searchCredentials();
      draw();
    } catch (e) { toast(e.message); credentialBuild.disabled = false; }
  });

  const customCertName = h("input", { class: "input", maxlength: 120, placeholder: "e.g. Chartered certification in a specialist field", "aria-label": "Certification name" });
  const customCertBody = h("input", { class: "input", maxlength: 140, placeholder: "Optional: name of the professional institute or awarding body", "aria-label": "Awarding body (optional)" });
  const customCertUrl = h("input", { class: "input", type: "url", maxlength: 300, placeholder: "Optional official HTTPS syllabus or awarding-body link", "aria-label": "Official certification link" });
  const customCertDetails = h("input", { class: "input", maxlength: 170, placeholder: "Optional: exam stage, subject area or candidate notes", "aria-label": "Certification details" });
  const customCertStatus = h("p", { class: "tiny muted", "aria-live": "polite" });
  const customCertBuild = h("button", { class: "btn soft", type: "button" }, icon("search"), "Search official syllabus and build course");
  customCertBuild.addEventListener("click", async () => {
    const name = customCertName.value.trim() || credentialSearch.value.trim();
    if (name.length < 3) return toast("Enter a certification name.");
    customCertBuild.disabled = true;
    customCertStatus.textContent = "Simrah is creating the course and searching for its current official syllabus…";
    try {
      const r = await api.post("/api/admin/build-ahead/certification/custom", { name, body: customCertBody.value.trim(), url: customCertUrl.value.trim(), details: customCertDetails.value.trim() });
      d = r;
      customCertName.value = name;
      customCertStatus.textContent = r.state === "ready" ? `${r.name} is already in the Library.` : r.state === "building" ? `${r.name} is being prepared. Follow its syllabus search and lessons in What the AI is building.` : `${r.name} could not be started.`;
      toast(r.started ? `${r.name} is being prepared from the full stage-by-stage syllabus. Each new topic gets its own lesson.` : `${r.name} is ${r.state === "ready" ? "already in the Library" : "already being built"}.`);
      draw();
    } catch (e) { customCertStatus.textContent = e.message; toast(e.message); }
    finally { customCertBuild.disabled = false; }
  });
  const customCertBox = h("details", { class: "card flat stack" },
    h("summary", null, "Certification not in the directory? Add it"),
    h("p", { class: "tiny muted", style: { margin: 0 } }, "Enter any professional credential. The awarding body and official link are optional; Simrah will try to identify the current syllabus and label any provisional outline clearly."),
    customCertName, customCertBody, customCertUrl, customCertDetails, customCertBuild, customCertStatus);

  const link = (href, ic, title, sub) => h("a", { class: "card flat row-link", href, "data-link": "" }, h("span", { class: "tt-ico" }, icon(ic)),
    h("span", { class: "grow" }, h("b", null, title), h("small", { class: "muted", style: { display: "block" } }, sub)), icon("next"));
  const section = (title, lead, ...body) => h("section", { class: "card stack" }, h("h2", { class: "h3", style: { margin: 0 } }, title), h("p", { class: "small muted", style: { margin: 0 } }, lead), ...body);
  const draw = () => {
    drawRun(); drawPromo(); drawDeen(); drawDeep(); drawChef(); drawIj(); drawTrivia(); drawFuture(); drawCredentialResults(); drawCredentialDetail();
  };
  draw();
  main.replaceChildren(
    h("p", { class: "lead" }, `${who} writes lessons once and keeps them for everyone. Build them here before learners ask: they open at once, and anything already written is skipped, so nothing is paid for twice.`),
    d.ai ? null : h("p", { class: "notice" }, icon("shield"), " The AI is off, so nothing can be written yet. Switch it on in Keys & services."),
    runBox,
    // v2.44 how lessons are built now: one small lesson plan per topic, expanded free and shared everywhere.
    h("div", { class: "card ba-kernel" },
      h("span", { class: "tt-ico" }, icon("zap")),
      h("span", { class: "grow" }, h("b", null, "Low-AI lessons"), h("small", null, `${(d.kernels?.kernels || 0).toLocaleString()} lesson plans saved · reused ${(d.kernels?.reused || 0).toLocaleString()} times free. Each new university, certification or upload topic costs one small AI request (about 3,200 tokens); ${who}'s own engine writes the lesson, diagram, quizzes, flashcards and animated lesson from it.`))),
    h("div", { class: "grid two ba-links" },
      link("/admin/library/university-courses", "cap", "University courses, certifications & uploads", `Type a course code, search a department, add a certification or licence, or upload your own material. ${d.uni.listed} in the Library.`),
      link("/admin/library/school-subjects", "school", "School subjects", `Every subject by class, BECE, WAEC, NECO, JAMB and IJMB. ${d.school.listed} in the Library.`),
      link("/admin/videos?scope=uni", "play", "Lesson videos", `${d.videos || 0} videos listed. A video attached to a lesson shows on it, and on the same course at every other institution.`),
      link("/admin/deen", "book", "Hadith books (no AI)", "Sahih al-Bukhari and Sahih Muslim, complete: load them once in My Deen.")),
    section("IJMB A-Level subjects", "The IJMB subjects at A-Level standard, by paper, with mock exams, for learners on the IJMB track in the School hub. Subjects already built are skipped.", ijBox),
    section("Promotion exam papers", "Each paper's lessons, written once for every learner who prepares for it, from one small lesson plan per topic. Follow the build in What the AI is building.", promoBox),
    section("Deen Academy, Nikah and Usrah lessons in full", "Every lesson of Deen Academy (its courses and the Knowledge Library), and of the Nikah and Usrah Academies (listed after them), as a full lesson with a mandatory exam, the way uploaded courses are built. Start with the subjects learners use most; lessons already written are skipped.", deepBox),
    section("Chef Simrah recipes", "Every dish in Chef Simrah's kitchen, from Nigeria and around the world, with its full step-by-step recipe. Recipes already written are skipped.", chefBox),
    section("General Knowledge questions", "More questions for the General Knowledge exercise, written once and kept on every learner's phone (they work offline). Each round of 20 is one AI call.", triviaBox),
      section("Professional certification courses", "Search Simrah's credential directory, then prepare a reusable course from every stage, level, paper and examinable topic in the awarding body's current syllabus when available. Search is free. Each syllabus topic costs one small lesson-plan request; Simrah's own engine writes the full lesson from it, and it is shared in the Library. Short courses already built can be expanded; that adds one small request per new topic.",
        credentialSearch, credentialResults, credentialDetail, credentialBuild, customCertBox),
      section("Knowledge Library (My Deen)", "The Islamic knowledge lessons. Lessons already written are skipped.", deenBox),
    section("Future-ready lessons", "The AI and future-skills lessons (and the \"Is my job AI-proof?\" plan) for one job, course or class. Learners with the same job or course then get them free.",
      h("label", { class: "field" }, h("span", null, "For"), fWho), fRow, fBtn, futureList));
}
