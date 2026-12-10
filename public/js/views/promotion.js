// v1.27 Promotion exam prep for working learners: public sector, health, education, the uniformed services, the
import { saveQuestionButton } from "../savedQuestions.js";
// private sector and NGOs. The learner says where they work, the grade or rank they are going for and the exam date;
// Simrah gives them the papers that exercise covers (each a course with its own mock), a full computer-based mock,
// interview board practice and memo, letter, minutes, report and essay marking, with a countdown and a readiness score.
import { api } from "../api.js";
import { exportButton, nodesBlocks } from "../export.js";
import { go } from "../main.js";
import { bar, confirmDialog, confetti, h, icon, plural, ring, toast } from "../ui.js";
import { dictation } from "./career.js";

const fmtDay = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const SECTOR_ICON = { public: "shield", health: "heart", education: "school", uniformed: "flag", finance: "card", technology: "laptop", energy: "bolt", private: "briefcase", ngo: "group", other: "briefcase" };
const EMPLOYER_RANK_PROFILES = [
  ["nrs", /\b(nrs|firs|nigeria revenue service|federal inland revenue)\b/],
  ["cbn", /\b(cbn|central bank of nigeria)\b/],
  ["ndic", /\b(ndic|nigerian deposit insurance)\b/],
  ["police", /\b(nigeria police|police service commission|npf)\b/],
  ["customs", /\b(customs service|ncs)\b/],
  ["immigration", /\b(immigration service|nis)\b/],
  ["nscdc", /\b(nscdc|civil defence corps)\b/],
  ["correctional", /\b(correctional service|ncos|prisons service)\b/],
  ["fire", /\b(federal fire service|fire service)\b/],
  ["frsc", /\b(frsc|road safety corps)\b/],
  ["army", /\b(nigerian army)\b/],
  ["navy", /\b(nigerian navy)\b/],
  ["air-force", /\b(nigerian air force)\b/],
  ["ndlea", /\b(ndlea|drug law enforcement)\b/],
];

export async function promotion({ main, setTitle }) {
  setTitle("Promotion exam prep", "/grow");
  let d = await api.get("/api/promotion");
  const draw = () => main.replaceChildren(h("div", { class: "pr" },
    hero(),
    d.setup ? null : setupCard(true),
    d.setup ? planCard() : null,
    d.setup ? papersCard() : null,
    d.setup ? mockCard() : null,
    d.setup ? boardCard() : null,
    d.setup ? writingCard() : null,
    d.setup ? extraCard() : null,
    d.setup ? h("details", { class: "card flat pr-edit" }, h("summary", null, icon("pencil"), " Change where you work, your grade or the date"), setupCard(false)) : null,
    h("p", { class: "tiny muted pr-note" }, "Each year's circular or your employer sets the papers, the pass mark and who sits an interview. Check yours. Simrah's mocks are practice, not the official exam.")));

  /* ---------- the top: where they work, the countdown and readiness ---------- */
  function hero() {
    const s = d.service, x = d.setup || {};
    const days = d.plan.days;
    return h("section", { class: "pr-hero" },
      h("div", { class: "grow" },
        h("p", { class: "eyebrow" }, "Promotion exam prep"),
        h("h1", null, s ? s.name : "Get ready for your promotion"),
        h("p", null, s ? [x.from || x.to ? `${x.from || "Now"} → ${x.to || "next grade"}` : s.short, x.employer ? ` · ${x.employer}` : ""].join("") : "Civil service, hospitals, schools, the uniformed services, banks, companies and NGOs: the papers, mock exams, interview practice and memo writing, all in one place."),
        s && days != null ? h("div", { class: "pr-count" + (days <= 14 ? " soon" : "") }, icon("calendar"), days > 0 ? ` ${plural(days, "day")} to your exam` : days === 0 ? " Your exam is today. You've got this." : " Your exam date has passed. Set the next one below.") : null),
      s ? ring(d.plan.readiness, h("span", null, `${d.plan.readiness}%`, h("small", null, "READY")), "pr-ring") : h("span", { class: "pr-medal" }, icon("trend")));
  }

  /* ---------- setup: sector, service, grades, date ---------- */
  function setupCard(first) {
    const x = d.setup || {};
    let sector = d.services.find((s) => s.id === x.service)?.sector || "public";
    let service = x.service || "";
    const list = h("div", { class: "pr-services" });
    const ranks = h("datalist", { id: "pr-ranks" });
    const organisations = h("datalist", { id: "pr-organisations" });
    const from = h("input", { class: "input", list: "pr-ranks", value: x.from || "", maxlength: 80, placeholder: "e.g. GL 08, Inspector, Officer II" });
    const to = h("input", { class: "input", list: "pr-ranks", value: x.to || "", maxlength: 80, placeholder: "e.g. GL 09, ASP, Senior Officer" });
    const rankHint = h("p", { class: "tiny muted", style: { margin: "0" } });
    const employer = h("input", { class: "input", list: "pr-organisations", value: x.employer || "", maxlength: 100, placeholder: "Type or choose your workplace" });
    const date = h("input", { class: "input", type: "date", value: x.date || "" });
    const tabs = h("div", { class: "pr-sectors" });
    const search = h("input", { class: "input", type: "search", placeholder: "Search services or workplace types", "aria-label": "Search services or workplace types" });
    const updateSuggestions = () => {
      const selected = d.services.find((s) => s.id === service);
      const employerText = employer.value.trim();
      const matchedId = EMPLOYER_RANK_PROFILES.find(([, pattern]) => pattern.test(employerText))?.[0];
      const rankProfile = (matchedId && d.services.find((s) => s.id === matchedId)) || selected;
      const rankOptions = [...new Set([...(rankProfile?.rankOptions || []), ...(d.grades || [])])];
      ranks.replaceChildren(...rankOptions.map((g) => h("option", { value: g })));
      organisations.replaceChildren(...[...new Set(selected?.organizations || [])].map((name) => h("option", { value: name })));
      rankHint.textContent = rankProfile?.rankNote || `Suggestions for ${rankProfile?.name || "this workplace"}${employerText && matchedId ? ` based on ${employerText}` : ""}. Use your organisation's official scheme where it differs; both fields accept a custom grade or rank.`;
    };
    const drawServices = () => {
      // v1.29 every sector shows at once as a grid of tiles (two across on a phone), so nobody misses the ones that
      // used to sit off the edge of a sliding row.
      tabs.replaceChildren(...d.sectors.map((s) => {
        const n = d.services.filter((x) => x.sector === s.id).length;
        return h("button", { class: "pr-sector" + (s.id === sector ? " on" : ""), type: "button", "aria-pressed": String(s.id === sector), onclick: () => { if (sector !== s.id) { sector = s.id; service = ""; search.value = ""; from.value = ""; to.value = ""; updateSuggestions(); } drawServices(); } },
          h("span", { class: "pr-sector-ico" }, icon(SECTOR_ICON[s.id] || "briefcase")), h("b", null, s.name), h("small", null, `${n} type${n === 1 ? "" : "s"}`));
      }));
      const query = search.value.trim().toLowerCase();
      const matches = d.services.filter((s) => s.sector === sector && (!query || `${s.name} ${s.short} ${(s.organizations || []).join(" ")}`.toLowerCase().includes(query)));
      list.replaceChildren(...(matches.length ? matches.map((s) => h("button", { class: "pr-service" + (s.id === service ? " on" : ""), type: "button", onclick: () => { if (service !== s.id) { service = s.id; from.value = ""; to.value = ""; } updateSuggestions(); drawServices(); } },
        h("b", null, s.name), h("small", null, s.short), s.id === service ? icon("check") : null)) : [h("p", { class: "small muted" }, "No matching workplace type in this sector. Choose Other or type your workplace below.")]));
    };
    search.addEventListener("input", drawServices);
    employer.addEventListener("input", updateSuggestions);
    updateSuggestions();
    drawServices();
    const save = h("button", { class: "btn block", type: "button" }, icon("check"), first ? "Show me my papers" : "Save");
    save.addEventListener("click", async () => {
      if (!service) return toast("Choose where you work.");
      save.disabled = true;
      try { d = { ...d, ...(await api.put("/api/promotion/setup", { service, from: from.value, to: to.value, employer: employer.value, date: date.value })) }; draw(); window.scrollTo(0, 0); }
      catch (e) { toast(e.message); save.disabled = false; }
    });
    return h("section", { class: first ? "card pr-setup" : "pr-setup" },
      first ? h("h2", null, "Where do you work?") : null,
      h("p", { class: "small muted pr-sector-hint" }, `Choose your sector (${d.sectors.length} to pick from), then a workplace type. Suggestions cover common Nigerian employers; you can type any organisation or grade/rank.`),
      tabs, search, list, ranks, organisations,
      rankHint,
      h("div", { class: "pr-grid" },
        h("label", { class: "field" }, h("span", null, "Your grade or rank now"), from, h("small", { class: "tiny muted" }, "Choose a suggestion or type the exact title used at work.")),
        h("label", { class: "field" }, h("span", null, "Going for"), to, h("small", { class: "tiny muted" }, "Choose a suggestion or type the next grade/rank.")),
        h("label", { class: "field" }, h("span", null, "Organisation / employer"), employer, h("small", { class: "tiny muted" }, "Choose a suggestion or type any ministry, agency, company, school, hospital or workplace.")),
        h("label", { class: "field" }, h("span", null, "Exam or interview date"), date)),
      save);
  }

  /* ---------- the plan for today ---------- */
  function planCard() {
    const p = d.plan;
    const line = p.days > 0 && p.perDay ? `${plural(p.perDay, "lesson")} a day finishes every paper in time, with a full mock each week.`
      : p.lessonsLeft ? `${plural(p.lessonsLeft, "lesson")} to go across your papers. Set your exam date for a daily target.` : "Every lesson is done. Keep sitting full mocks until the day.";
    return h("section", { class: "card pr-plan" },
      h("div", { class: "row", style: { gap: "12px", alignItems: "center" } }, h("span", { class: "pr-ico" }, icon("target")),
        h("div", { class: "grow" }, h("b", null, "Your plan"), h("p", { class: "small", style: { margin: "2px 0 0" } }, line))),
      d.service ? h("p", { class: "tiny muted", style: { margin: "8px 0 0" } }, `What to expect: ${d.service.board}.`) : null);
  }

  /* ---------- the papers ---------- */
  const paperRow = (p) => {
    const c = p.course;
    const pct = c ? Math.round((c.learned / Math.max(1, c.planned)) * 100) : 0;
    const open = async (btn) => {
      if (c) return go(`/pack/${c.packId}`);
      btn.disabled = true;
      try { const r = await api.post(`/api/promotion/papers/${p.id}`, {}, { noOffline: true }); go(`/pack/${r.packId}`); }
      catch (e) { toast(e.message); btn.disabled = false; }
    };
    const btn = h("button", { class: "btn small" + (c ? " soft" : ""), type: "button" }, c ? "Continue" : "Start");
    btn.addEventListener("click", () => open(btn));
    return h("div", { class: "pr-paper" },
      h("span", { class: "pr-emoji" }, p.emoji),
      h("div", { class: "grow" },
        h("b", null, p.name),
        h("small", null, c ? `${c.learned} of ${c.planned} lessons${c.status === "processing" ? " · more being written" : ""}${c.mock != null ? ` · best mock ${c.mock}%` : ""}` : `${p.topics} lessons${p.ready >= p.topics ? " · ready at once" : ""} · ${p.blurb}`),
        c ? bar(pct, pct >= 100 ? "good" : "") : null),
      btn);
  };
  function papersCard() {
    return h("section", { class: "pr-sec" },
      h("h2", { class: "section-title" }, "Your papers"),
      h("p", { class: "small muted" }, `What ${d.service.name.toLowerCase().startsWith("the ") ? d.service.name : `the ${d.service.name}`} promotion covers. Each paper has short lessons, flashcards, practice questions and its own mock exam.${d.papersLeft != null ? ` Your plan has ${plural(d.papersLeft, "new paper")} left this month.` : ""}`),
      h("div", { class: "card pr-papers" }, d.papers.map(paperRow)));
  }
  function extraCard() {
    if (!d.extra.length) return null;
    return h("details", { class: "pr-sec" }, h("summary", { class: "section-title" }, "Add another paper"),
      h("div", { class: "card pr-papers" }, d.extra.map(paperRow)));
  }

  /* ---------- the full computer-based mock ---------- */
  function mockCard() {
    const m = d.mock;
    const btn = h("button", { class: "btn" + (m.canStart || m.open ? "" : " disabled"), type: "button" }, icon("laptop"), m.open ? "Continue my mock" : "Start a full mock");
    btn.addEventListener("click", async () => {
      if (!m.canStart && !m.open) return toast(m.pool < m.needs ? `Learn a few lessons in your papers first: a full mock needs ${m.needs} questions.` : "That's 3 full mocks today. Try again tomorrow.");
      btn.disabled = true;
      try { const r = await api.post("/api/promotion/mock", {}, { noOffline: true }); go(`/promotion/mock/${r.id}`); }
      catch (e) { toast(e.message); btn.disabled = false; }
    });
    return h("section", { class: "card pr-mock" },
      h("div", { class: "row", style: { gap: "12px", alignItems: "center" } }, h("span", { class: "pr-ico dark" }, icon("laptop")),
        h("div", { class: "grow" }, h("b", null, "Full mock exam (CBT)"), h("p", { class: "small", style: { margin: "2px 0 0" } }, m.pool >= m.needs ? `${m.size} questions from all your papers, one minute each, on the clock like the real computer-based exam.` : `Start your papers first. The full mock mixes questions from all of them (${m.pool} so far, ${m.needs} needed).`))),
      m.history.length ? h("div", { class: "pr-hist" }, m.history.map((x) => h("span", { class: "chip" + (x.passed ? " good" : "") }, `${x.percent}% · ${fmtDay(x.at)}`))) : null,
      h("div", { class: "row wrap", style: { gap: "8px", marginTop: "12px", alignItems: "center" } }, btn, h("span", { class: "tiny muted" }, `${plural(m.triesLeft, "try", "tries")} left today · 50% to pass`)));
  }

  /* ---------- interview board practice ---------- */
  function boardCard() {
    const box = h("div");
    const start = h("button", { class: "btn soft", type: "button" }, icon("chat"), "Show me the likely questions");
    const focus = h("input", { class: "input", maxlength: 200, placeholder: "Optional: what to practise, e.g. my schedule of duties, handling staff" });
    start.addEventListener("click", async () => {
      start.disabled = true;
      box.replaceChildren(h("div", { class: "typing" }, h("span"), h("span"), h("span")));
      try { const r = await api.post("/api/promotion/board", { focus: focus.value }, { noOffline: true }); questions(r.questions); }
      catch (e) { toast(e.message); box.replaceChildren(); }
      start.disabled = false;
    });
    const questions = (qs) => box.replaceChildren(h("ol", { class: "pr-qs" }, qs.map((q) => h("li", null,
      h("button", { class: "pr-q", type: "button", onclick: () => practise(q) }, h("b", null, q.q), h("small", null, q.why), h("span", { class: "tiny" }, icon("mic"), " Practise this one"))))));
    const practise = (q) => {
      const ans = h("textarea", { class: "input", rows: 7, maxlength: 3000, placeholder: "Answer as you would before the board. Tap Speak to say it out loud." });
      const mic = dictation(ans);
      const send = h("button", { class: "btn", type: "button" }, icon("check"), "Score my answer");
      const out = h("div");
      send.addEventListener("click", async () => {
        mic?.stop();
        if (ans.value.trim().split(/\s+/).length < 8) return toast("Say a little more first.");
        send.disabled = true;
        out.replaceChildren(h("div", { class: "typing" }, h("span"), h("span"), h("span")));
        try {
          const r = await api.post("/api/promotion/board", { question: q.q, answer: ans.value }, { noOffline: true });
          const resultCard = h("div", { class: "card flat pr-result" },
            h("div", { class: "row between" }, h("b", null, r.verdict || "Your score"), h("span", { class: "pr-score" }, `${r.score}/10`)),
            bar(r.score * 10, r.score >= 7 ? "good" : r.score >= 5 ? "" : "accent"),
            r.good.length ? h("div", null, h("p", { class: "small" }, h("b", null, "What worked")), h("ul", { class: "small" }, r.good.map((x) => h("li", null, x)))) : null,
            r.improve.length ? h("div", null, h("p", { class: "small" }, h("b", null, "Make it stronger")), h("ul", { class: "small" }, r.improve.map((x) => h("li", null, x)))) : null,
            r.better ? h("div", null, h("p", { class: "small" }, h("b", null, "A better answer")), h("p", { class: "small pr-model" }, r.better)) : null,
            r.delivery ? h("p", { class: "tiny muted" }, icon("user"), " ", r.delivery) : null);
          out.replaceChildren(resultCard, exportButton(() => ({ title: "Promotion interview practice", kind: "Simrah board feedback", blocks: nodesBlocks(h("h2", null, q.q), h("p", null, `My answer: ${ans.value}`), resultCard) }), { label: "Save feedback (PDF / Word)" }));
        } catch (e) { toast(e.message); out.replaceChildren(); }
        send.disabled = false;
      });
      box.replaceChildren(h("div", { class: "pr-practise" },
        h("button", { class: "btn ghost small", type: "button", onclick: () => start.click() }, icon("back"), "New questions"),
        h("p", { class: "pr-askq" }, q.q),
        q.tip ? h("p", { class: "tiny muted" }, icon("bulb"), " ", q.tip) : null,
        ans, h("div", { class: "row wrap", style: { gap: "8px", marginTop: "8px" } }, mic?.btn || null, send), out));
    };
    return h("section", { class: "card pr-board" },
      h("div", { class: "row", style: { gap: "12px", alignItems: "center" } }, h("span", { class: "pr-ico" }, icon("group")),
        h("div", { class: "grow" }, h("b", null, "Interview board practice"), h("p", { class: "small", style: { margin: "2px 0 0" } }, "The questions a promotion board is likely to ask you. Answer one by typing or speaking, and Simrah scores it and shows a better answer."))),
      h("div", { class: "field", style: { marginTop: "10px" } }, focus), start, box);
  }

  /* ---------- memo, letter, minutes, report, brief and essay practice ---------- */
  function writingCard() {
    let kind = d.writing[0].id;
    let task = null;
    const kinds = h("div", { class: "pr-kinds" });
    const drawKinds = () => kinds.replaceChildren(...d.writing.map((k) => h("button", { class: "chip" + (k.id === kind ? " on" : ""), type: "button", onclick: () => { kind = k.id; drawKinds(); } }, k.name)));
    drawKinds();
    const box = h("div");
    const set = h("button", { class: "btn soft", type: "button" }, icon("pencil"), "Set me a task");
    set.addEventListener("click", async () => {
      set.disabled = true;
      box.replaceChildren(h("div", { class: "typing" }, h("span"), h("span"), h("span")));
      try { task = await api.post("/api/promotion/writing", { kind }, { noOffline: true }); write(); }
      catch (e) { toast(e.message); box.replaceChildren(); }
      set.disabled = false;
    });
    const write = () => {
      const ans = h("textarea", { class: "input", rows: 12, maxlength: 8000, placeholder: `Write your ${task.name.toLowerCase()} here, set out as you would in the exam.` });
      const count = h("span", { class: "tiny muted" }, `0 of about ${task.words} words`);
      ans.addEventListener("input", () => (count.textContent = `${ans.value.trim().split(/\s+/).filter(Boolean).length} of about ${task.words} words`));
      const send = h("button", { class: "btn", type: "button" }, icon("check"), "Mark it");
      const out = h("div");
      send.addEventListener("click", async () => {
        send.disabled = true;
        out.replaceChildren(h("div", { class: "typing" }, h("span"), h("span"), h("span")));
        try {
          const r = await api.post("/api/promotion/writing", { kind: task.kind, task: `${task.title}\n${task.situation}\n${task.instructions}`, answer: ans.value }, { noOffline: true });
          const parts = [["Format and layout", r.parts.format, 5], ["Content", r.parts.content, 8], ["Language and tone", r.parts.language, 5], ["Length and clarity", r.parts.clarity, 2]];
          const resultCard = h("div", { class: "card flat pr-result" },
            h("div", { class: "row between" }, h("b", null, r.verdict || "Your mark"), h("span", { class: "pr-score" }, `${r.score}/20`)),
            h("div", { class: "pr-parts" }, parts.map(([n, v, max]) => h("div", null, h("div", { class: "row between tiny" }, h("span", null, n), h("b", null, `${v}/${max}`)), bar((v / max) * 100, v / max >= 0.7 ? "good" : "")))),
            r.good.length ? h("div", null, h("p", { class: "small" }, h("b", null, "Strengths")), h("ul", { class: "small" }, r.good.map((x) => h("li", null, x)))) : null,
            r.improve.length ? h("div", null, h("p", { class: "small" }, h("b", null, "To fix")), h("ul", { class: "small" }, r.improve.map((x) => h("li", null, x)))) : null,
            r.corrections.length ? h("div", null, h("p", { class: "small" }, h("b", null, "Better wording")), h("ul", { class: "small pr-fix" }, r.corrections.map((c) => h("li", null, h("s", null, c.wrong), " → ", h("b", null, c.right))))) : null,
            r.model ? h("details", null, h("summary", { class: "small" }, h("b", null, "See a model answer")), h("pre", { class: "pr-model" }, r.model)) : null);
          out.replaceChildren(resultCard, exportButton(() => ({ title: task.title, kind: `${task.name} writing feedback`, blocks: nodesBlocks(h("p", null, task.situation), h("p", null, `Task: ${task.instructions}`), h("h3", null, "My answer"), h("p", null, ans.value), resultCard) }), { label: "Save feedback (PDF / Word)" }));
          if (r.score >= 16) confetti();
        } catch (e) { toast(e.message); out.replaceChildren(); }
        send.disabled = false;
      });
      box.replaceChildren(h("div", { class: "card flat pr-task" },
        h("p", { class: "eyebrow" }, task.name),
        h("b", null, task.title),
        h("p", { class: "small" }, task.situation),
        h("p", { class: "small" }, h("b", null, "Your task: "), task.instructions),
        ans, h("div", { class: "row between", style: { marginTop: "8px", alignItems: "center" } }, count, send), out));
    };
    return h("section", { class: "card pr-writing" },
      h("div", { class: "row", style: { gap: "12px", alignItems: "center" } }, h("span", { class: "pr-ico" }, icon("pencil")),
        h("div", { class: "grow" }, h("b", null, "Memo and essay practice"), h("p", { class: "small", style: { margin: "2px 0 0" } }, "A task like the one in your exam, set for your service and grade. Write it, and Simrah marks it out of 20 with a model answer."))),
      kinds, set, box);
  }

  draw();
}

/* ---------- the full mock, on the clock ---------- */

export async function promotionMock({ main, setTitle, params, onCleanup }) {
  setTitle("Full mock exam", "/promotion");
  main.className = "main ch-main";
  let paper;
  try { paper = await api.get(`/api/promotion/mock/${params.id}`); } catch (e) { toast(e.message); return go("/promotion", { replace: true }); }
  const key = `promo-mock-${paper.id}`;
  let answers = {};
  try { answers = JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch { answers = {}; }
  const keep = () => { try { localStorage.setItem(key, JSON.stringify(answers)); } catch { /* private window */ } };
  let at = 0;
  let timer = null;
  let handing = false;
  onCleanup(() => clearInterval(timer));
  const frame = (...kids) => main.replaceChildren(h("div", { class: "ch cx pr-cbt" }, ...kids));
  const clock = h("span", { class: "cx-clock" });
  const tick = () => {
    const left = Date.parse(paper.endsAt) - Date.now();
    if (left <= 0) { clearInterval(timer); if (!handing) { toast("Time is up. Handing in…"); submit(true); } return; }
    const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
    clock.textContent = `${m}:${String(s).padStart(2, "0")}`;
    clock.classList.toggle("low", left < 5 * 60000);
  };
  tick();
  timer = setInterval(tick, 1000);

  function ask(i) {
    at = i;
    const q = paper.questions[i];
    const done = Object.keys(answers).length;
    const palette = h("div", { class: "pr-palette" }, paper.questions.map((x, k) => h("button", { class: (answers[x.id] !== undefined ? "on" : "") + (k === i ? " here" : ""), type: "button", "aria-label": `Question ${k + 1}`, onclick: () => ask(k) }, String(k + 1))));
    frame(h("div", { class: "ch-card" },
      h("div", { class: "row between small muted" }, h("span", null, `Question ${i + 1} of ${paper.questions.length}`), clock),
      bar(Math.round((done / paper.questions.length) * 100)),
      h("p", { class: "eyebrow", style: { marginTop: "12px" } }, q.paper),
      h("h3", { class: "ch-q" }, q.prompt),
      h("div", { class: "ch-opts" }, q.options.map((o, k) => h("button", { class: "ch-opt" + (answers[q.id] === k ? " on" : ""), type: "button", onclick: () => { answers[q.id] = k; keep(); ask(i + 1 < paper.questions.length ? i + 1 : i); } }, h("b", null, String.fromCharCode(65 + k)), h("span", null, o)))),
      h("div", { class: "row between", style: { marginTop: "14px", gap: "8px" } },
        i > 0 ? h("button", { class: "btn ghost small", type: "button", onclick: () => ask(i - 1) }, icon("back"), "Previous") : h("span"),
        i + 1 < paper.questions.length ? h("button", { class: "btn ghost small", type: "button", onclick: () => ask(i + 1) }, "Next", icon("next")) : null),
      h("details", { class: "pr-pal", open: paper.questions.length <= 30 }, h("summary", { class: "tiny" }, `${done} of ${paper.questions.length} answered · jump to a question`), palette),
      h("button", { class: "btn block", type: "button", style: { marginTop: "12px" }, onclick: () => submit() }, icon("check"), "Hand in")));
  }

  async function submit(force = false) {
    const missing = paper.questions.length - Object.keys(answers).length;
    if (!force && missing && !(await confirmDialog("Hand in now?", `${plural(missing, "question")} ${missing === 1 ? "has" : "have"} no answer and will be marked wrong.`, "Hand in"))) return;
    handing = true;
    clearInterval(timer);
    frame(h("div", { class: "ch-card" }, h("div", { class: "typing" }, h("span"), h("span"), h("span"))));
    let r;
    try { r = await api.post(`/api/promotion/mock/${paper.id}`, { answers }, { noOffline: true }); } catch (e) { toast(e.message); handing = false; return ask(at); }
    try { localStorage.removeItem(key); } catch { /* fine */ }
    if (r.passed) confetti();
    const report = h("div", { class: "ch-card" },
        h("div", { class: "ch-score" + (r.passed ? " pass" : "") }, h("b", null, `${r.percent}%`), h("span", null, `${r.score} of ${r.total} · ${r.passed ? "Passed" : `${r.passMark}% needed`}`)),
        h("p", { class: r.passed ? "ch-beat" : "muted" }, r.passed ? "Well done. Keep this up and the real exam will feel familiar. 🎉" : "Not yet. Revise the weakest paper below, then sit another mock."),
        r.late ? h("p", { class: "notice small" }, "Time ran out before you handed in, so answers after the end weren't counted.") : null,
        h("div", { class: "pr-byp" }, h("b", { class: "small" }, "Paper by paper"), r.papers.map((p) => h("a", { class: "pr-bp", href: `/pack/${p.packId}`, "data-link": "" },
          h("div", { class: "row between small" }, h("span", null, p.name), h("b", null, `${p.score}/${p.total}`)), bar(p.percent, p.percent >= 50 ? "good" : "accent")))),
        r.revise.length ? h("div", { style: { textAlign: "left", marginTop: "12px" } }, h("b", { class: "small" }, "Revise these first"), h("ul", { class: "small" }, r.revise.map((x) => h("li", null, h("a", { href: `/topic/${x.id}`, "data-link": "" }, x.title), ` · ${plural(x.missed, "question")} missed`)))) : null,
        h("a", { class: "btn ghost block", href: "/promotion", "data-link": "", style: { marginTop: "10px" } }, icon("back"), "Back to my promotion prep"));
    const review = h("details", { class: "ch-review" }, h("summary", { class: "section-title" }, "See the answers"),
        r.results.map((x) => h("div", { class: "card flat ch-ans " + (x.correct ? "right" : "wrong") },
          h("p", { class: "tiny muted", style: { margin: 0 } }, x.paper),
          h("p", { class: "small", style: { margin: "2px 0 0" } }, icon(x.correct ? "check" : "x"), " ", x.prompt),
          h("p", { class: "small", style: { margin: "6px 0 0" } }, h("b", null, "Answer: "), x.options[x.answer]),
          x.explanation ? h("p", { class: "tiny muted", style: { margin: "4px 0 0" } }, x.explanation) : null,
          saveQuestionButton({ id: `q-${x.id}`, q: x.prompt, options: x.options, answer: x.options[x.answer], mine: x.options[x.given] ?? "", why: x.explanation || "", from: x.paper || "Promotion exam" }))));
    const saveReport = exportButton(() => ({ title: "Promotion full mock report", kind: "Promotion exam", blocks: nodesBlocks(report, review) }), { label: "Save mock report (PDF / Word)" });
    frame(report, saveReport, review);
  }

  ask(0);
}
