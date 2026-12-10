import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { getBundle, saveBundle } from "../offline.js";
import { certCard } from "./book.js";

function organizationLogo(program, className) {
  if (!program.logoUrl && !program.logo) return h("span", { class: "og-logo" }, icon("cap"));
  const img = h("img", { class: className, src: program.logoUrl || program.logo, alt: `${program.organization} logo`, loading: "eager" });
  img.addEventListener("error", () => { if (program.logo && img.src !== program.logo) img.src = program.logo; else img.hidden = true; });
  return img;
}

export async function trainingProgram({ main, setTitle, params }) {
  setTitle("");
  main.className = "main wide ai-studio-page training-program-page";
  let program;
  try { ({ program } = await api.get(`/api/training-programs/${encodeURIComponent(params.code)}`)); }
  catch (e) { main.replaceChildren(h("div", { class: "card empty" }, icon("cap"), h("h2", null, "Programme unavailable"), h("p", { class: "muted" }, e.message))); return; }
  const saved = new Set();
  const refresh = async () => { try { ({ program } = await api.get(`/api/training-programs/${encodeURIComponent(params.code)}`)); await draw(); } catch (e) { toast(e.message); } };
  const join = h("button", { class: "btn", type: "button" }, icon("plus"), "Join this programme");
  join.addEventListener("click", async () => {
    join.disabled = true;
    try { ({ program } = await api.post(`/api/training-programs/${encodeURIComponent(params.code)}/join`, {})); await draw(); toast("You have joined this programme."); }
    catch (e) { toast(e.message); join.disabled = false; }
  });
  const addCourse = (c) => h("button", { class: "btn soft", type: "button", onclick: async (e) => {
    const button = e.currentTarget; button.disabled = true;
    try { const r = await api.post(`/api/catalogue/${encodeURIComponent(c.id)}/add`, {}); go(`/pack/${encodeURIComponent(r.packId)}`); }
    catch (err) { toast(err.message); button.disabled = false; }
  } }, icon("plus"), "Start this subject");
  const saveOne = async (c, button, state) => {
    button.disabled = true; state.textContent = "Saving lessons for offline use…";
    try { await saveBundle(c.packId); saved.add(c.packId); state.textContent = "Saved on this device · available offline"; toast(`${c.title} saved for offline study.`); }
    catch (e) { state.textContent = "Couldn't save offline. Connect and try again."; toast(e.message); }
    finally { button.disabled = false; }
  };
  const draw = async () => {
    const isIn = !!program.enrolled;
    const ready = program.courses.filter((c) => c.added);
    const complete = ready.filter((c) => c.progress.complete).length;
    const lessonsDone = program.courses.reduce((n, c) => n + c.progress.done, 0);
    const lessonsTotal = program.courses.reduce((n, c) => n + c.progress.total, 0);
    const certificatePercent = lessonsTotal ? Math.min(100, Math.round(lessonsDone / lessonsTotal * 100)) : 0;
    const nextCourse = ready.find((c) => !c.progress.complete) || ready[0] || program.courses[0];
    let savedCount = 0;
    for (const c of ready) { if (saved.has(c.packId) || await getBundle(c.packId)) { saved.add(c.packId); savedCount++; } }
    const saveAll = h("button", { class: "btn soft", type: "button", disabled: !ready.length }, icon("download"), savedCount === ready.length && ready.length ? "All lessons saved offline" : "Download lessons for offline study");
    saveAll.addEventListener("click", async () => {
      saveAll.disabled = true; saveAll.replaceChildren(icon("refresh"), "Saving your lessons…");
      let n = 0;
      for (const c of ready) { try { await saveBundle(c.packId); saved.add(c.packId); n++; saveAll.lastChild.textContent = `Saving lessons · ${n}/${ready.length}`; } catch (e) { toast(e.message); } }
      saveAll.replaceChildren(icon("download"), n === ready.length ? "All lessons saved offline" : `Saved ${n} of ${ready.length} subjects`); saveAll.disabled = false;
    });
    const courseCards = program.courses.map((c) => {
      const state = h("small", { class: "og-muted" });
      const actions = [];
      const pct = c.progress.total ? Math.round(c.progress.done / c.progress.total * 100) : 0;
      if (!isIn) actions.push(h("span", { class: "og-small og-muted" }, "Join the programme to start this subject."));
      else if (!c.added) actions.push(addCourse(c));
      else {
        actions.push(h("a", { class: "btn", href: `/pack/${encodeURIComponent(c.packId)}`, "data-link": "" }, icon("book"), pct && !c.progress.complete ? "Continue" : c.progress.complete ? "Revise" : "Start learning"));
        actions.push(h("a", { class: "btn soft", href: `/pack/${encodeURIComponent(c.packId)}/past`, "data-link": "" }, icon("search"), "Past questions"));
        const offline = h("button", { class: "btn ghost", type: "button" }, icon("download"), saved.has(c.packId) ? "Saved offline" : "Save offline");
        if (saved.has(c.packId)) { offline.disabled = true; state.textContent = "Saved on this device. Works offline."; }
        offline.addEventListener("click", () => saveOne(c, offline, state)); actions.push(offline);
      }
      return h("article", { class: `og-course${c.progress.complete ? " done" : ""}` },
        h("div", { class: "og-course-top" }, h("span", { class: "og-ico" }, icon(c.progress.complete ? "check" : "book")),
          h("div", { class: "grow" }, h("div", { class: "og-tag" }, c.institution || c.sectionName), h("h3", null, c.title))),
        c.blurb ? h("p", { class: "og-small og-muted" }, c.blurb.length > 140 ? c.blurb.slice(0, 137) + "…" : c.blurb) : null,
        isIn && c.added ? h("div", { class: "stack-s" }, h("div", { class: "og-bar", role: "progressbar", "aria-valuenow": String(pct), "aria-valuemin": "0", "aria-valuemax": "100" }, h("i", { style: { width: `${pct}%` } })), h("small", { class: "og-muted" }, c.progress.complete ? "Complete" : `${c.progress.done} of ${c.progress.total} lessons`)) : null,
        h("div", { class: "og-actions" }, ...actions), state);
    });
    const headActions = isIn ? null : join;
    const certificateCard = isIn ? h("section", { class: "og-card og-cert" },
      h("div", { class: "og-cert-top" }, h("span", { class: "og-ico" }, icon("award")),
        h("div", null, h("p", { class: "eyebrow" }, "Your certificate"), h("h2", { class: "h3" }, program.certificate?.id ? "Ready to view" : "Progress towards completion")),
        h("span", { class: "og-pct" }, `${certificatePercent}%`)),
      h("div", { class: "og-bar" }, h("i", { style: { width: `${certificatePercent}%` } })),
      h("p", { class: "og-small og-muted" }, `${lessonsDone} of ${lessonsTotal} lessons · ${complete} of ${program.courses.length} subjects complete`),
      program.certificate?.id ? h("a", { class: "btn", href: `/cert/${program.certificate.id}`, "data-link": "" }, icon("award"), "View certificate")
        : h("details", { class: "og-details" }, h("summary", null, "Preview your certificate"),
          h("div", { class: "stack" }, h("p", { class: "og-small og-muted" }, "Your organization issues this certificate when you finish the programme."),
            certCard({ kind: "training", id: "PREVIEW", preview: true, name: program.learnerName || "Your name", title: program.certificateTitle, programName: program.name, organization: program.organization, issuer: program.certificateIssuer, certificateBody: program.certificateBody, logo: program.logoUrl || program.logo, courseCount: program.courses.length },
              { kicker: program.certificateKicker, presented: program.certificatePresented, body: program.certificateBody, signName: program.certificateSignName, signRole: program.certificateSignRole, note: program.certificateNote, colour: program.certificateColour, showScore: false, showAuthor: false }, { app: "Simrah", company: "" })))) : null;
    const tools = [...program.modules.map((m) => ({ ...m, aiRequired: false })), ...(program.tools || [])];
    const toolCards = tools.map((t) => {
      const unlocked = !t.aiRequired || state.user?.organizationProgram?.hasAllowance || state.user?.organizationProgram?.hasExtraCredit || ["tutor", "marking", "mistakes"].includes(t.id);
      return h("a", { class: `og-tool${unlocked ? "" : " locked"}`, href: unlocked ? t.href : "/plans", "data-link": "" },
        h("span", { class: "og-ico" }, icon(unlocked ? "next" : "lock")), h("span", null, h("b", null, t.name), h("small", null, unlocked ? "Open" : "Needs AI credit")));
    });
    const resumeCard = isIn && nextCourse ? h("section", { class: "og-resume" },
      h("p", { class: "eyebrow" }, "Your next lesson"), h("h2", null, nextCourse.title),
      h("p", { class: "og-small" }, nextCourse.progress.complete ? "Everything here is complete. Revisit a lesson or practise for your exam." : `${nextCourse.progress.done} of ${nextCourse.progress.total} lessons completed in ${nextCourse.sectionName || "this subject"}.`),
      nextCourse.added ? h("a", { class: "btn", href: `/pack/${encodeURIComponent(nextCourse.packId)}`, "data-link": "" }, icon("play"), "Continue learning") : addCourse(nextCourse)) : null;
    const pctAll = certificatePercent;
    main.className = "main wide og-main";
    main.style.setProperty("--og-accent", program.accent || "#2dd4bf");
    main.replaceChildren(h("div", { class: "og" },
      h("header", { class: "og-hero" },
        h("div", { class: "og-hero-top" }, organizationLogo(program, "og-logo"),
          h("div", { class: "grow" }, h("p", { class: "eyebrow" }, program.organizationType === "university" ? "Your institution" : "Your organization"),
            h("h1", null, program.organization), h("p", { class: "og-sub" }, program.name)),
          isIn ? h("div", { class: "og-ring", style: { "--p": String(pctAll) }, role: "img", "aria-label": `${pctAll}% complete` }, h("span", null, `${pctAll}%`)) : null),
        h("div", { class: "og-chips" }, h("span", { class: "og-chip" }, icon("book"), `${program.courses.length} subjects`), isIn ? h("span", { class: "og-chip" }, icon("check"), `${complete} complete`) : null, savedCount ? h("span", { class: "og-chip" }, icon("download"), `${savedCount} saved offline`) : null),
        !isIn ? h("div", { class: "og-hero-actions" }, headActions) : null),
      isIn ? h("section", { class: "og-stats" }, h("div", { class: "og-stat" }, h("b", null, String(program.courses.length)), h("span", null, "subjects")), h("div", { class: "og-stat" }, h("b", null, String(lessonsDone)), h("span", null, "lessons done")), h("div", { class: "og-stat" }, h("b", null, `${certificatePercent}%`), h("span", null, "certificate"))) : null,
      resumeCard,
      isIn ? h("section", { class: "og-strip" }, icon("download"), h("div", null, h("b", null, "Study anywhere"), h("small", null, savedCount ? `${savedCount} subject${savedCount === 1 ? "" : "s"} saved offline` : "Save lessons to use without internet")), saveAll) : null,
      certificateCard,
      isIn ? h("a", { class: "og-strip og-strip-link", href: `/p/${encodeURIComponent(program.code)}/services`, "data-link": "" }, icon("sparkle"), h("div", null, h("b", null, "Explore every Simrah feature"), h("small", null, "See what your organization included and ask for more")), icon("next")) : null,
      isIn && program.wallet ? h("section", { class: "og-strip" }, icon("card"), h("div", null, h("b", null, `₦${Number(program.wallet.balanceNgn).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} AI credit`), h("small", null, "For tutor help and other AI tools")), h("a", { class: "btn soft", href: "/plans", "data-link": "" }, "Add credit")) : null,
      program.courses.length ? h("section", { class: "og-section" }, h("div", { class: "og-head" }, h("div", null, h("p", { class: "eyebrow" }, "Learn, practise, grow"), h("h2", null, "Your subjects")), h("span", { class: "og-count" }, `${program.courses.length} assigned`)), h("div", { class: "og-subjects" }, ...courseCards))
        : h("div", { class: "og-empty" }, icon("book"), h("b", null, "No subjects yet"), h("span", null, "Your organization has not assigned subjects. Check back soon.")),
      tools.length ? h("section", { class: "og-section" }, h("div", { class: "og-head" }, h("div", null, h("p", { class: "eyebrow" }, "Ready when you are"), h("h2", null, "Learning tools")), h("span", { class: "og-count" }, `${tools.length} tools`)), h("div", { class: "og-tools" }, ...toolCards)) : null,
      isIn ? h("details", { class: "og-details" }, h("summary", null, "Organization sign-in details"), h("p", null, `Organization ID ${program.code} · username ${program.organizationUsername}. Keep your password private.`)) : null,
      h("p", { class: "og-small og-muted" }, "Your progress is saved to your account. Offline lesson activity syncs when you reconnect.")));
  };
  await draw();
}
