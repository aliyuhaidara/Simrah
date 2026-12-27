import { api } from "../api.js";
import { go, state } from "../main.js";
import { companionFace, confirmDialog, h, icon, scene, toast, skeleton } from "../ui.js";
import { ROLES, KINDS, COUPLE_ROLES, FAMILY_ROLES, GOAL_IDEAS, NOTE_KINDS, coupleQuestionFor } from "../deen/together.js";
import { sessionById } from "../deen/togetherYear.js";
import { STAGES, academyLesson, academyLessons, academyOf, academySubject } from "../deen/academy.js";
import { listen } from "../listen.js";
import { say } from "../voice.js";
import { JUZ, SURAHS } from "../deen/quran.js";
import { stopAll } from "../deen/audio.js";
import { deenHead } from "./deen.js";
import { lessonPlayer } from "./deenKnowledge.js";
import { PASS } from "../deen/exam.js";
import { langPick } from "../langPick.js";
import { DEEN_LANG_NAMES, canRead, talkWords } from "../talkLangs.js";

/*
 * v1.24 Nikah and Usrah in My Deen. A couple (husband and wife) or a family (by role) learn the deen together:
 * invitations by link or straight to an account, sessions that start when everyone has said they're here (or given
 * a reason someone accepted), leaving only with another member's approval, a wall for gratitude, du'a requests,
 * ideas and goals, a question a day for couples, and a family khatm of the Qur'an shared out by juz.
 */
const gender = () => state.user?.profile?.gender || "";
const roleName = (r) => ROLES[r]?.name || r;
const rolesFor = (kind) => (kind === "couple" ? COUPLE_ROLES : FAMILY_ROLES).filter((r) => !ROLES[r].gender || !gender() || ROLES[r].gender === gender());
const ago = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

/* ---------- my circles ---------- */
export async function deenTogether({ main, setTitle, query }) {
  setTitle("Nikah & Usrah", "/deen/school");
  main.className = "main deen-main narrow";
  const r = await api.get("/api/usrah");
  const want = query.get("new");
  const form = createForm(want === "couple" || want === "family" ? want : r.groups.some((g) => g.kind === "couple") ? "family" : "couple");
  main.replaceChildren(
    deenHead("Nikah & Usrah", "Two academies for learning Islam together: the Nikah Academy for husband and wife, the Usrah Academy for the whole family.", "family"),
    r.invites.length ? h("section", { class: "dn-sec" }, h("h3", { class: "section-title" }, "Invitations for you"), r.invites.map((i) => inviteCard(i))) : null,
    r.groups.length ? h("section", { class: "dn-sec" }, h("h3", { class: "section-title" }, "Your circles"),
      r.groups.map((g) => h("a", { class: `dn-circle-row ${g.kind}`, href: `/deen/together/${g.id}`, "data-link": "" }, h("span", { class: "dn-tile-ico" }, icon(g.kind === "couple" ? "rings" : "family")),
        h("div", { class: "grow" }, h("b", null, g.name), h("small", null, `${academyOf(g.kind).name} · you're the ${roleName(g.role).toLowerCase()} · ${g.done} of ${g.total} lessons together`),
          h("i", { class: "dn-track-bar", style: { "--p": `${(g.done / g.total) * 100}%` } })),
        g.open?.needsMe ? h("span", { class: "pill accent" }, "Confirm") : g.open ? h("span", { class: "pill" }, g.open.status === "live" ? "Live now" : "Gathering") : icon("next")))) : null,
    h("section", { class: "dn-sec" }, h("h3", { class: "section-title" }, r.groups.length ? "Start another" : "Start one"), form));
  if (want) form.scrollIntoView({ block: "center" });
}

function inviteCard(i) {
  const yes = h("button", { class: "btn small", type: "button" }, icon("check"), "Join");
  const no = h("button", { class: "btn ghost small", type: "button" }, "Not now");
  yes.addEventListener("click", async () => { yes.disabled = true; try { const r = await api.post(`/api/usrah/invites/${i.id}`, { accept: true }); toast("Bismillah. Welcome to the circle."); go(`/deen/together/${r.group}`); } catch (e) { yes.disabled = false; toast(e.message); } });
  no.addEventListener("click", async () => { try { await api.post(`/api/usrah/invites/${i.id}`, { accept: false }); go("/deen/together", { replace: true }); } catch (e) { toast(e.message); } });
  return h("div", { class: "card dn-invite-card" }, icon(i.kind === "couple" ? "rings" : "family"),
    h("div", { class: "grow" }, h("b", null, `${i.from} invited you to ${i.kind === "couple" ? "a Nikah circle" : `“${i.name}”`}`), h("small", null, `As ${roleName(i.role).toLowerCase()}.`)), yes, no);
}

function createForm(kind0) {
  let kind = kind0;
  const name = h("input", { class: "input", maxlength: 60, placeholder: "" });
  const role = h("select", { class: "input" });
  const seg = h("div", { class: "dn-seg" });
  const blurb = h("p", { class: "muted small", style: { margin: 0 } });
  const draw = () => {
    seg.replaceChildren(...["couple", "family"].map((k) => h("button", { class: "chip", type: "button", "aria-pressed": String(k === kind), onclick: () => { kind = k; draw(); } }, icon(k === "couple" ? "rings" : "family"), k === "couple" ? "Nikah (couple)" : "Usrah (family)")));
    role.replaceChildren(...rolesFor(kind).map((r) => h("option", { value: r }, `${roleName(r)} · ${ROLES[r].ar}`)));
    name.placeholder = kind === "couple" ? "e.g. Musa & Aisha" : `e.g. The ${String(state.user?.name || "").split(" ").at(-1)} family`;
    blurb.textContent = KINDS[kind].blurb;
  };
  draw();
  const btn = h("button", { class: "btn block", type: "button" }, icon("plus"), "Create the circle");
  btn.addEventListener("click", async () => {
    if (!gender()) return toast("Set male or female in your profile first.");
    btn.disabled = true;
    try { const g = await api.post("/api/usrah", { kind, name: name.value, role: role.value }); toast("Created. Now invite them."); go(`/deen/together/${g.id}?invite=1`); } catch (e) { btn.disabled = false; toast(e.message); }
  });
  return h("div", { class: "card stack" }, seg, blurb,
    h("label", { class: "field" }, h("span", null, "Name of the circle"), name),
    h("label", { class: "field" }, h("span", null, "You are the"), role), btn);
}

/* ---------- joining by link ---------- */
export async function deenTogetherJoin({ main, setTitle, params }) {
  setTitle("Join a circle", "/deen/together");
  main.className = "main deen-main narrow";
  let p;
  try { p = await api.get(`/api/usrah/join/${encodeURIComponent(params.code)}`); } catch (e) {
    return main.replaceChildren(h("div", { class: "empty" }, scene("securing"), h("h3", null, "This invitation can't be used"), h("p", { class: "muted" }, e.message), h("a", { class: "btn soft", href: "/deen/together", "data-link": "" }, "Nikah & Usrah")));
  }
  const btn = h("button", { class: "btn block", type: "button" }, icon("check"), `Join as ${roleName(p.role).toLowerCase()}`);
  btn.addEventListener("click", async () => { btn.disabled = true; try {
    const g = await api.post(`/api/usrah/join/${encodeURIComponent(params.code)}`, {});
    toast("Bismillah. Welcome.");
    // v1.55 the academies stand on their own: no Deen Academy enrolment is needed.
    go(`/deen/together/${g.id}`);
  } catch (e) { btn.disabled = false; toast(e.message); } });
  main.replaceChildren(h("section", { class: `dn-circle-hero ${p.kind}` },
    h("span", { class: "dn-together-ico" }, icon(p.kind === "couple" ? "rings" : "family")),
    h("small", { dir: "rtl", lang: "ar" }, KINDS[p.kind].ar),
    h("h2", null, p.kind === "couple" ? `${p.from} invited you to learn the deen together` : `${p.from} invited you to “${p.name}”`),
    h("p", null, KINDS[p.kind].blurb),
    h("div", { class: "dn-members" }, p.members.map((m) => h("span", { class: "dn-member" }, h("b", null, m.name), h("small", null, roleName(m.role))))),
    btn));
}

/* ---------- v1.55 the circle: its academy ---------- */
// A Nikah or Usrah circle studies its academy (public/js/deen/academy.js): nine subjects in three stages, every lesson
// studied together in a session, then each member's exam on it, and the diploma when all are passed.
const roleKey = (kind, role) => (kind === "couple" ? role : ["son", "daughter"].includes(role) ? "children" : ["grandfather", "grandmother"].includes(role) ? "elders" : "parents");
const examOf = (c, id) => c.exams?.[id];
const passed = (c, id) => (c.exams?.[id] ?? -1) >= PASS;
const ring = (n, total, label) => h("span", { class: "ac-ring", style: { "--p": `${total ? Math.round((n / total) * 100) : 0}%` }, title: label || `${n} of ${total}` }, h("b", null, String(n)), h("small", null, `/${total}`));
async function loadCircle(id) { return api.get(`/api/usrah/${id}?fresh=${Date.now()}`); }

export async function deenCircle({ main, setTitle, params, query, onCleanup }) {
  setTitle("Circle", "/deen/together");
  main.className = "main deen-main narrow";
  onCleanup(stopAll);
  let c = await loadCircle(params.id);
  const who = state.config.assistantName;
  let noteKind = "gratitude", wallFilter = "all";
  const openReplies = new Set();
  let timer = 0;
  onCleanup(() => clearInterval(timer));
  const refresh = async () => { try { c = await loadCircle(params.id); draw(); } catch { /* keep what's shown */ } };
  const act = async (fn, ok) => { try { const r = await fn(); if (r && r.id === c.id) c = r; else await refresh(); if (ok) toast(ok); draw(); } catch (e) { toast(e.message); } };
  const A = academyOf(c.kind);
  const doneSet = () => new Set(c.academy?.done || []);

  const draw = () => {
    setTitle(c.name, "/deen/together");
    clearInterval(timer);
    if (c.session) timer = setInterval(refresh, 20000);
    main.replaceChildren(
      hero(), leaveBox(), nowBox(), examsDue(), stagesBox(), diplomaBox(),
      c.kind === "couple" && c.members.length === 2 ? dailyQuestion() : null,
      notesBox(), c.kind === "family" ? khatmBox() : null, inviteBox(), footer());
    if (query.get("invite") && c.members.length < 2) { query.delete("invite"); main.querySelector(".dn-invite-box")?.scrollIntoView({ block: "center" }); }
  };

  const hero = () => {
    const n = doneSet().size, total = c.academy.total;
    const next = academyLessons(c.kind).find((x) => !doneSet().has(x.id));
    const stage = next ? academySubject(next.subject)?.subject.stage : 3;
    return h("section", { class: `ac-hero ${c.kind}` },
      h("div", { class: "row between" }, h("small", { dir: "rtl", lang: "ar" }, A.ar), h("span", { class: "pill" }, A.name)),
      h("h2", null, c.name),
      h("div", { class: "ac-progress" }, ring(n, total, `${n} of ${total} lessons studied together`),
        h("div", { class: "grow" }, h("b", null, `${n} of ${total} lessons together`), h("small", null, next ? `Stage ${stage} of 3 · ${STAGES[stage - 1].title}` : "Every lesson studied together. Alhamdulillah!"),
          h("i", { class: "dn-track-bar", style: { "--p": `${total ? (n / total) * 100 : 0}%` } }))),
      h("div", { class: "ac-members" }, c.members.map((m) => h("span", { class: "ac-member" + (m.id === c.me.id ? " me" : "") },
        h("i", null, m.first.slice(0, 1)), h("span", null, h("b", null, m.id === c.me.id ? "You" : m.first), h("small", null, `${roleName(m.role)} · exams ${m.passed}/${total}`)),
        m.voice ? h("span", { class: "ac-mic", title: `${m.first} talks with ${who} in sessions` }, icon("mic")) : null))),
      phones());
  };

  // v1.25.1 call or WhatsApp the members who chose to share their number with their circle (Me, Edit details).
  const phones = () => {
    const list = c.members.filter((m) => m.phone && m.id !== c.me.id);
    if (!list.length) return null;
    return h("div", { class: "dn-phones" }, list.map((m) => h("span", { class: "dn-phone" },
      h("b", null, m.first),
      h("a", { href: `tel:${m.phone}`, "aria-label": `Call ${m.first}` }, icon("phone"), "Call"),
      h("a", { href: `https://wa.me/${m.phone.replace(/\D/g, "")}`, target: "_blank", rel: "noopener", "aria-label": `WhatsApp ${m.first}` }, icon("whatsapp"), "WhatsApp"))));
  };


  /* What's happening now: a lesson gathering or live, or the next lesson to study together. */
  const nowBox = () => {
    const s = c.session;
    if (s) {
      const l = academyLesson(s.lesson);
      const me = s.attendance.find((a) => a.id === c.me.id);
      const needMe = s.status === "gathering" && (!me || me.status === "waiting" || (me.status === "absent" && me.decision === "rejected"));
      return h("a", { class: `card ac-now ${s.status}`, href: `/deen/together/${c.id}/lesson/${s.lesson}`, "data-link": "" },
        h("small", { class: "dn-live-dot" + (s.status === "live" ? " on" : "") }, s.status === "live" ? "Live together now" : "Gathering"),
        h("h3", null, l?.lesson.title || "A lesson"), h("p", { class: "small muted" }, l ? `${l.subject.title} · lesson ${l.n} of ${l.subject.lessons.length}` : ""),
        h("span", { class: "btn block" }, icon(s.status === "live" ? "play" : "check"), s.status === "live" ? "Join the lesson" : needMe ? "Say you're here" : "See who's here"));
    }
    const list = academyLessons(c.kind);
    const next = list.find((x) => !doneSet().has(x.id));
    if (!next) return null;
    const l = academyLesson(next.id);
    return h("section", { class: "card ac-now next" },
      h("small", null, `Next together · ${l.subject.title} · lesson ${l.n} of ${l.subject.lessons.length}`),
      h("h3", null, l.lesson.title),
      h("p", { class: "small muted" }, c.members.length < 2 ? (c.kind === "couple" ? "Invite your spouse first: every lesson is studied together." : "Invite your family first: every lesson is studied together.") : `${who} writes each lesson in full, with a part to do together and an exam for each of you.`),
      h("a", { class: "btn block", href: `/deen/together/${c.id}/lesson/${next.id}`, "data-link": "" }, icon("book"), "Open the lesson"));
  };

  /* My exams on lessons we've studied together but I haven't passed yet. */
  const examsDue = () => {
    if (!c.me.role) return null;
    const due = academyLessons(c.kind).filter((x) => doneSet().has(x.id) && !passed(c, x.id));
    if (!due.length) return null;
    return h("section", { class: "card flat ac-due" }, h("b", null, icon("pencil"), ` Your exams waiting: ${due.length}`),
      h("ul", { class: "ac-due-list" }, due.slice(0, 4).map((x) => h("li", null, h("a", { href: `/deen/together/${c.id}/lesson/${x.id}?exam=1`, "data-link": "" }, x.title, examOf(c, x.id) != null ? h("small", null, ` · best ${examOf(c, x.id)}%`) : null)))),
      due.length > 4 ? h("small", { class: "muted" }, `and ${due.length - 4} more`) : null);
  };

  /* The nine subjects, in their three stages. */
  const stagesBox = () => h("section", { class: "dn-sec" },
    h("div", { class: "db-sec-head" }, h("h3", null, `The ${A.name}`), h("small", { class: "muted" }, `${A.subjects.length} subjects · ${c.academy.total} lessons`)),
    STAGES.map((st) => h("div", { class: "ac-stage" },
      h("p", { class: "ac-stage-title" }, h("b", null, `Stage ${st.n} · ${st.title}`), h("small", { dir: "rtl", lang: "ar" }, st.ar)),
      h("div", { class: "dn-year dn-subjects" }, A.subjects.filter((x) => x.stage === st.n).map((x) => {
        const done = x.lessons.filter((l) => doneSet().has(l.id)).length, mine = x.lessons.filter((l) => passed(c, l.id)).length;
        return h("a", { class: `dn-subject tone-${x.tone}` + (done >= x.lessons.length && mine >= x.lessons.length ? " done" : ""), href: `/deen/together/${c.id}/subject/${x.id}`, "data-link": "" },
          h("span", { class: "dn-month-ico" }, icon(x.ic)), h("b", null, x.title), h("small", { class: "dn-track-ar", dir: "rtl", lang: "ar" }, x.ar),
          h("i", { class: "dn-track-bar", style: { "--p": `${(done / x.lessons.length) * 100}%` } }),
          h("small", null, done >= x.lessons.length && mine >= x.lessons.length ? "Done ✓" : `${done} of ${x.lessons.length} together · your exams ${mine}`));
      })))));

  const diplomaBox = () => {
    const n = doneSet().size, total = c.academy.total;
    return h("section", { class: `card ac-diploma ${c.kind}` }, h("span", { class: "dn-tile-ico" }, icon("award")),
      h("div", { class: "grow" }, h("b", null, A.diploma),
        h("small", null, c.certificate ? "Earned. Alhamdulillah!" : `Study all ${total} lessons together (${n} so far), and each of you passes every lesson's exam (you: ${c.needs?.examsPassed || 0}). Each of you gets your own copy.`)),
      c.certificate ? h("a", { class: "btn small", href: `/cert/${c.certificate}`, "data-link": "" }, "Our diploma") : null,
      c.oldCertificate ? h("a", { class: "btn ghost small", href: `/cert/${c.oldCertificate}`, "data-link": "" }, "Our year certificate") : null);
  };

  /* Leaving needs another member's approval. */
  const leaveBox = () => c.leave.length ? h("section", { class: "dn-sec" }, c.leave.map((l) => h("div", { class: "card flat dn-leave" }, icon("logout"),
    h("div", { class: "grow" }, h("b", null, l.mine ? "You asked to leave" : `${l.name} asked to leave`), h("small", null, `“${l.reason}” · ${ago(l.at)}. ${l.mine ? "Someone in the circle needs to approve it (after a week it's approved by itself)." : "Approve, or talk it over first."}`)),
    l.mine ? h("button", { class: "btn ghost small", type: "button", onclick: () => act(() => api.del(`/api/usrah/${c.id}/leave`), "You're staying. Alhamdulillah.") }, "Stay")
      : h("span", { class: "row", style: { gap: "6px" } },
        h("button", { class: "btn small", type: "button", onclick: () => act(() => api.post(`/api/usrah/leave/${l.id}`, { approve: true }), "Approved.") }, "Approve"),
        h("button", { class: "btn ghost small", type: "button", onclick: () => act(() => api.post(`/api/usrah/leave/${l.id}`, { approve: false }), "You asked them to stay.") }, "Ask to stay"))))) : null;

  const dailyQuestion = () => {
    const n = Math.floor(Date.now() / 86400000);
    return h("section", { class: "dn-qday" }, h("small", null, "Today's question for the two of you"), h("p", null, coupleQuestionFor(n)), h("span", null, "Ask it over a meal, or on a walk."));
  };

  // v1.55.1 the wall: notes by kind with their own colours, a composer with prompts, reactions, short replies, pins
  // and goals with a progress bar.
  const WALL = {
    gratitude: { emoji: "🤍", label: "Gratitude", verb: "Say thank you", place: "Something you're grateful for today…", prompts: ["Alhamdulillah for…", "Today I'm grateful for…", "Thank you for…", "The best part of today was…"], empty: "Start the gratitude wall: one thing a day, every day." },
    dua: { emoji: "🤲", label: "Du'a", verb: "Ask for du'a", place: "What should we make du'a for?", prompts: ["Please make du'a for my exams", "Make du'a for our health", "Make du'a for our parents", "Make du'a for rizq and barakah"], empty: "Ask for du'a: everyone gets a notification and can say ameen." },
    idea: { emoji: "💡", label: "Idea", verb: "Share an idea", place: "An idea: a trip, a habit, a change at home…", prompts: ["Let's have a family picnic", "A Qur'an night every Friday", "A charity jar at home", "Cook together on Saturdays"], empty: "Add ideas: a trip, a habit, a change at home." },
    goal: { emoji: "🎯", label: "Goal", verb: "Set a goal", place: "A goal for all of us…", prompts: GOAL_IDEAS, empty: "Set a goal together and tick it when it's done." },
  };
  const REACT = { heart: ["❤️", "Love"], ameen: ["🤲", "Ameen"], mashallah: ["🌟", "MashaAllah"], smile: ["😊", "Smile"], strong: ["💪", "You've got this"] };
  const reactFor = (kind) => (kind === "dua" ? ["ameen", "heart", "strong"] : kind === "goal" ? ["strong", "heart", "mashallah"] : ["heart", "mashallah", "smile"]).filter((k) => (c.wall?.reactions || Object.keys(REACT)).includes(k));
  const patchNote = (n, body, ok) => act(() => api.patch(`/api/usrah/${c.id}/notes/${n.id}`, body), ok);
  const avatar = (name, kind) => h("span", { class: `wl-av k-${kind}`, "aria-hidden": "true" }, (name || "?").replace(/^You$/, state.user?.name || "You").trim().charAt(0).toUpperCase());

  const notesBox = () => {
    const kinds = Object.keys(WALL);
    const count = (k) => c.notes.filter((n) => n.kind === k).length;
    const goals = c.notes.filter((n) => n.kind === "goal"), goalsDone = goals.filter((n) => n.done).length;
    const streak = c.wall?.streak || { days: 0, today: false };

    // composer
    const text = h("textarea", { class: "wl-text", maxlength: 400, rows: 2, placeholder: WALL[noteKind].place, "aria-label": WALL[noteKind].verb });
    const grow = () => { text.style.height = "auto"; text.style.height = `${Math.min(text.scrollHeight, 180)}px`; left.textContent = `${400 - text.value.length}`; };
    const left = h("small", { class: "wl-left" }, "400");
    text.addEventListener("input", grow);
    const others = c.members.filter((m) => m.id !== c.me.id);
    const to = others.length ? h("select", { class: "wl-to", "aria-label": "For" }, h("option", { value: "" }, "For everyone"), others.map((m) => h("option", { value: m.id }, `For ${m.first || m.name}`))) : null;
    const post = h("button", { class: "btn small wl-post", type: "button" }, icon("send"), "Share");
    const send = () => {
      const t = text.value.trim();
      if (!t) { text.focus(); return; }
      post.disabled = true;
      act(() => api.post(`/api/usrah/${c.id}/notes`, { kind: noteKind, text: t, to: to?.value || undefined }), noteKind === "dua" ? "Shared. Everyone can say ameen." : "Shared on the wall.");
    };
    post.addEventListener("click", send);
    text.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send(); });
    const composer = h("div", { class: `wl-compose k-${noteKind}` },
      h("div", { class: "wl-kinds", role: "tablist" }, kinds.map((k) => h("button", { class: "wl-kind", type: "button", role: "tab", "aria-selected": String(k === noteKind),
        onclick: () => { noteKind = k; draw(); main.querySelector(".wl-text")?.focus(); } }, h("span", null, WALL[k].emoji), WALL[k].label))),
      text,
      h("div", { class: "wl-prompts" }, WALL[noteKind].prompts.map((p) => h("button", { class: "wl-prompt", type: "button", onclick: () => { text.value = /…$/.test(p) ? p.replace(/…$/, " ") : p; grow(); text.focus(); } }, p))),
      h("div", { class: "wl-bar" }, to, left, post));

    // filters
    const filters = h("div", { class: "wl-filters" },
      [["all", "✨", "All", c.notes.length], ...kinds.map((k) => [k, WALL[k].emoji, WALL[k].label, count(k)])].map(([k, e, label, n]) =>
        h("button", { class: "wl-filter", type: "button", "aria-pressed": String(wallFilter === k), onclick: () => { wallFilter = k; draw(); main.querySelector("#wall")?.scrollIntoView({ block: "start" }); } },
          h("span", null, e), label, h("b", null, String(n)))));

    // cards
    const shown = c.notes.filter((n) => wallFilter === "all" || n.kind === wallFilter)
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.pinned && a.pinned ? b.pinned.localeCompare(a.pinned) : 0) || b.at.localeCompare(a.at));
    const canPin = !!c.me.lead;
    const card = (n) => {
      const W = WALL[n.kind] || WALL.idea;
      const reacts = h("div", { class: "wl-reacts" }, reactFor(n.kind).map((k) => {
        const r = n.reactions?.[k];
        const b = h("button", { class: `wl-react${r?.mine ? " on" : ""}`, type: "button", "aria-pressed": String(!!r?.mine), title: r ? `${REACT[k][1]}: ${r.who.join(", ")}` : REACT[k][1],
          onclick: () => { b.classList.add("pop"); patchNote(n, { react: k }); } },
        h("span", null, REACT[k][0]), r?.n ? h("b", null, String(r.n)) : k === "ameen" ? h("b", null, "Ameen") : null);
        return b;
      }));
      const open = openReplies.has(n.id);
      const replyIn = h("input", { class: "input wl-reply-in", maxlength: 300, placeholder: n.kind === "dua" ? "Write a du'a back…" : "Write a reply…", "aria-label": "Reply" });
      const sendReply = () => replyIn.value.trim() && patchNote(n, { reply: replyIn.value.trim() });
      replyIn.addEventListener("keydown", (e) => e.key === "Enter" && sendReply());
      const more = h("details", { class: "wl-more" }, h("summary", { "aria-label": "More" }, icon("more")),
        h("div", { class: "wl-menu" },
          canPin ? h("button", { type: "button", onclick: () => patchNote(n, { pin: !n.pinned }, n.pinned ? "Unpinned." : "Pinned to the top.") }, icon("flag"), n.pinned ? "Unpin" : "Pin to the top") : null,
          h("button", { type: "button", onclick: () => navigator.clipboard?.writeText(n.text).then(() => toast("Copied."), () => {}) }, icon("copy"), "Copy"),
          n.mine || c.me.lead ? h("button", { type: "button", class: "danger", onclick: async () => { if (await confirmDialog("Remove this from the wall?", "Its reactions and replies go too.", "Remove", true)) patchNote(n, { remove: true }, "Removed."); } }, icon("trash"), "Remove") : null));
      return h("li", { class: `wl-card k-${n.kind}${n.done ? " done" : ""}${n.pinned ? " pinned" : ""}${n.to?.name === "you" ? " forme" : ""}`, "data-id": n.id },
        n.pinned ? h("span", { class: "wl-pin" }, icon("flag"), "Pinned") : null,
        h("div", { class: "wl-head" }, avatar(n.name, n.kind),
          h("div", { class: "grow" }, h("b", null, n.name), h("small", null, `${W.emoji} ${W.label} · ${ago(n.at)}`)), more),
        n.to ? h("span", { class: "wl-for" }, "💌 For ", n.to.name) : null,
        h("p", { class: "wl-body" }, n.text),
        n.kind === "goal" ? h("button", { class: `wl-goal${n.done ? " on" : ""}`, type: "button", onclick: () => patchNote(n, { done: !n.done }, n.done ? null : "MashaAllah, goal reached! 🎉") },
          h("span", { class: "wl-tick" }, icon("check")), n.done ? "Done, alhamdulillah" : "Mark as done") : null,
        h("div", { class: "wl-foot" }, reacts,
          h("button", { class: "wl-replies-btn", type: "button", "aria-expanded": String(open), onclick: () => { open ? openReplies.delete(n.id) : openReplies.add(n.id); draw(); if (!open) main.querySelector(`[data-id="${n.id}"] .wl-reply-in`)?.focus(); } },
            icon("chat"), n.replies?.length ? String(n.replies.length) : "Reply")),
        open ? h("div", { class: "wl-replies" },
          (n.replies || []).map((r) => h("div", { class: "wl-reply" }, avatar(r.name, n.kind),
            h("div", { class: "grow" }, h("b", null, r.name), " ", h("span", null, r.text), h("small", null, ago(r.at))),
            r.mine || c.me.lead ? h("button", { class: "icon-btn", type: "button", "aria-label": "Remove reply", onclick: () => patchNote(n, { unreply: r.id }) }, icon("x")) : null)),
          h("div", { class: "wl-reply-row" }, replyIn, h("button", { class: "icon-btn", type: "button", "aria-label": "Send reply", onclick: sendReply }, icon("send")))) : null);
    };

    return h("section", { class: "dn-sec wl", id: "wall" },
      h("div", { class: "wl-top" },
        h("div", null, h("h3", null, "Our wall"), h("small", null, `${c.notes.length} ${c.notes.length === 1 ? "note" : "notes"} from the ${c.kind === "couple" ? "two of you" : "family"}`)),
        h("div", { class: `wl-streak${streak.today ? " lit" : ""}`, title: streak.today ? "Someone said thank you today" : "Share one gratitude today to keep the streak" },
          h("span", null, "🔥"), h("b", null, String(streak.days)), h("small", null, streak.days === 1 ? "day of gratitude" : "days of gratitude"))),
      composer,
      goals.length ? h("div", { class: "wl-goals" }, h("span", null, `🎯 ${goalsDone} of ${goals.length} goals reached`),
        h("div", { class: "wl-goals-bar" }, h("i", { style: { width: `${Math.round((goalsDone / goals.length) * 100)}%` } }))) : null,
      filters,
      shown.length ? h("ul", { class: "wl-list" }, shown.map(card))
        : h("div", { class: "wl-empty" }, h("span", null, wallFilter === "all" ? "🌱" : WALL[wallFilter].emoji), h("p", null, wallFilter === "all" ? "Your wall is empty. Say thank you, ask for du'a, or set a goal together." : WALL[wallFilter].empty)));
  };

  const khatmBox = () => {
    const k = c.khatm;
    const doneN = Object.keys(k.done || {}).length;
    return h("section", { class: "dn-sec" },
      h("div", { class: "db-sec-head" }, h("h3", null, `Family khatm${k.round > 1 ? ` · round ${k.round}` : ""}`), h("small", { class: "muted" }, `${doneN} of 30 juz`)),
      h("p", { class: "muted small", style: { margin: 0 } }, "Each of you takes a juz or more. When all thirty are read, the family has finished the Qur'an together."),
      h("div", { class: "dn-juz" }, JUZ.map(([s, a], i) => {
        const j = i + 1, who = k.juz[j], done = k.done?.[j];
        return h("button", { class: `dn-juz-n${done ? " done" : who ? " taken" : ""}${who?.mine ? " mine" : ""}`, type: "button", title: who ? `${who.name}${done ? " · read" : ""}` : `Juz ${j}: ${SURAHS[s - 1].name} ${a}`,
          onclick: () => {
            if (!who) return act(() => api.post(`/api/usrah/${c.id}/khatm`, { juz: j, action: "take" }), `Juz ${j} is yours. Bismillah.`);
            if (who.mine && !done) return act(() => api.post(`/api/usrah/${c.id}/khatm`, { juz: j, action: "done" }), `Juz ${j} read. MashaAllah!`);
            if (who.mine && done) return go(`/deen/quran/${s}?a=${a}`);
            toast(`${who.name} has juz ${j}${done ? " and has read it" : ""}.`);
          } }, h("b", null, String(j)), who ? h("small", null, who.mine ? "you" : who.name) : null);
      })),
      h("p", { class: "tiny muted" }, "Tap a free juz to take it, tap yours again when you've read it."),
      doneN >= 30 && c.me.lead ? h("button", { class: "btn soft block", type: "button", onclick: () => act(() => api.post(`/api/usrah/${c.id}/khatm`, { action: "new" }), "A new khatm begins. Bismillah.") }, "Start a new khatm") : null);
  };

  const inviteBox = () => {
    if (!c.me.lead) return null;
    if (c.kind === "couple" && c.members.length >= 2) return null;
    const role = h("select", { class: "input" }, (c.kind === "couple" ? COUPLE_ROLES.filter((r) => !c.members.some((m) => m.role === r)) : FAMILY_ROLES).map((r) => h("option", { value: r }, roleName(r))));
    const to = h("input", { class: "input", placeholder: "Their email or WhatsApp number (optional)", inputmode: "email" });
    const out = h("div");
    const btn = h("button", { class: "btn block", type: "button" }, icon("mail"), "Invite");
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        const r = await api.post(`/api/usrah/${c.id}/invite`, { role: role.value, to: to.value });
        const link = location.origin + r.path;
        const text = `Assalamu alaikum! Join me in ${c.kind === "couple" ? "our Nikah circle" : `“${c.name}”`} in My Deen on ${state.config.appName}, so we learn the deen together: ${link}`;
        out.replaceChildren(h("div", { class: "notice info small" },
          to.value.trim() ? "If they already have an account, they'll see your invitation in My Deen. You can also send them this link:" : "Send them this link (it works for 14 days):",
          h("p", { class: "dn-link" }, link),
          h("div", { class: "row", style: { gap: "6px" } },
            h("button", { class: "btn small", type: "button", onclick: async () => { try { const { shareTextHub } = await import("../shareHub.js"); await shareTextHub("Invite to the circle", text); } catch { toast("Couldn't open sharing. Copy the link instead."); } } }, icon("share"), "Share"),
            h("a", { class: "btn soft small", href: `https://wa.me/?text=${encodeURIComponent(text)}`, target: "_blank", rel: "noopener" }, icon("whatsapp"), "WhatsApp"),
            h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(link); toast("Copied"); } catch { toast("Couldn't copy on this phone"); } } }, icon("copy"), "Copy"))));
        refresh();
      } catch (e) { toast(e.message); } finally { btn.disabled = false; }
    });
    return h("section", { class: "card stack dn-invite-box" },
      h("b", null, c.kind === "couple" ? "Invite your spouse" : "Invite your family"),
      h("label", { class: "field" }, h("span", null, "As"), role), to,
      h("small", { class: "muted" }, "If they already use the app, they'll get the invitation straight away. Otherwise share the link."),
      btn, out,
      c.invites.length ? h("ul", { class: "dn-wall" }, c.invites.map((i) => h("li", null, h("div", { class: "grow" }, h("p", null, `${roleName(i.role)} · code ${i.code}`), h("small", null, i.direct ? "Sent to their account" : "Link")),
        h("button", { class: "btn ghost small", type: "button", onclick: () => act(() => api.del(`/api/usrah/${c.id}/invite/${i.id}`)) }, "Cancel")))) : null);
  };

  const footer = () => {
    const leave = h("button", { class: "btn ghost small", type: "button" }, icon("logout"), "Leave this circle");
    leave.addEventListener("click", async () => {
      const reason = prompt(c.members.length > 1 ? "Why would you like to leave? Someone in the circle will need to approve it." : "You're the only member, so the circle will be closed. Type a reason to confirm.");
      if (reason === null) return;
      try { const r = await api.post(`/api/usrah/${c.id}/leave`, { reason }); if (r.left) { toast("The circle is closed."); return go("/deen/together"); } toast("Sent. They'll be asked to approve."); refresh(); } catch (e) { toast(e.message); }
    });
    const rename = c.me.lead ? h("button", { class: "btn ghost small", type: "button", onclick: async () => { const n = prompt("A new name for the circle", c.name); if (n && n.trim()) act(() => api.put(`/api/usrah/${c.id}`, { name: n })); } }, icon("pencil"), "Rename") : null;
    const past = c.done.filter((x) => x.takeaways.length).slice(0, 5);
    return h("div", { class: "dn-stack" },
      past.length ? h("details", { class: "card flat dn-fold" }, h("summary", null, "What we took from past lessons"),
        h("ul", { class: "dn-wall" }, past.flatMap((x) => x.takeaways.map((t) => h("li", null, h("div", { class: "grow" }, h("p", null, t.text), h("small", null, `${t.name} · ${academyLesson(x.lesson)?.lesson.title || sessionById(x.lesson)?.title || ""}`))))))) : null,
      h("div", { class: "row center-row", style: { gap: "8px" } }, rename, leave),
      h("p", { class: "tiny muted center" }, `${who} suggests one or two lessons a week, after a prayer you share.`));
  };

  draw();
  if (location.hash === "#wall") requestAnimationFrame(() => main.querySelector("#wall")?.scrollIntoView({ block: "start" }));
}

/* ---------- v1.55 one subject of the academy: its lessons, and its shelf ---------- */
export async function deenCircleSubject({ main, setTitle, params }) {
  main.className = "main deen-main narrow";
  setTitle("Subject", `/deen/together/${params.id}`);
  let c;
  try { c = await loadCircle(params.id); } catch (e) { return main.replaceChildren(h("div", { class: "empty" }, scene("securing"), h("h3", null, "That circle isn't open to you"), h("p", { class: "muted" }, e.message))); }
  const x = academySubject(params.sid);
  if (!x || x.academy.kind !== c.kind) return main.replaceChildren(h("div", { class: "empty" }, scene("searching"), h("h3", null, "That subject isn't in your academy"), h("a", { class: "btn soft", href: `/deen/together/${c.id}`, "data-link": "" }, c.name)));
  const sub = x.subject;
  setTitle(sub.title, `/deen/together/${c.id}`);
  const done = new Set(c.academy.done);
  const shelf = h("div", { class: "stack" }, skeleton());
  main.replaceChildren(
    h("section", { class: `ac-subject-head tone-${sub.tone}` }, h("span", { class: "dn-month-ico" }, icon(sub.ic)),
      h("small", null, `${x.academy.name} · stage ${sub.stage} · ${STAGES[sub.stage - 1].title}`), h("h2", null, sub.title), h("p", { class: "dn-track-ar", dir: "rtl", lang: "ar" }, sub.ar), h("p", null, sub.blurb)),
    h("ol", { class: "dn-lessons ac-lessons" }, sub.lessons.map((l, i) => {
      const together = done.has(l.id), mineScore = c.exams?.[l.id];
      const live = c.session?.lesson === l.id;
      return h("li", null, h("a", { class: "dn-lesson-row" + (together ? " done" : ""), href: `/deen/together/${c.id}/lesson/${l.id}`, "data-link": "" },
        h("span", { class: "dn-lesson-n" }, together ? icon("check") : String(i + 1)),
        h("div", { class: "grow" }, h("b", null, l.title),
          h("small", null, live ? (c.session.status === "live" ? "Live together now" : "Gathering now") : together ? `Studied together · ${c.members.map((m) => `${m.id === c.me.id ? "you" : m.first} ${(m.scores?.[l.id] ?? -1) >= PASS ? "✓" : "…"}`).join(" · ")}` : "Not yet studied")),
        together && c.me.role ? (mineScore >= PASS ? h("span", { class: "pill ok" }, `${mineScore}%`) : h("span", { class: "pill accent" }, mineScore != null ? "Retake exam" : "Exam")) : icon("next")));
    })),
    h("h3", { class: "section-title" }, "To watch and read"), shelf);
  try {
    const r = await api.get(`/api/usrah/${c.id}/subject/${sub.id}`);
    const sec = (title, ic, items) => (items.length ? h("div", { class: "card flat ac-shelf" }, h("b", null, icon(ic), ` ${title}`), ...items) : null);
    shelf.replaceChildren(
      r.videos.length ? h("div", { class: "ac-videos" }, r.videos.map((v) => h("a", { class: "ac-video", href: `/videos/${v.id}`, "data-link": "" },
        v.thumb ? h("img", { src: v.thumb, alt: "", loading: "lazy" }) : h("span", { class: "ac-video-ph" }, icon("play")), h("b", null, v.title), h("small", null, [v.channel, v.saved ? "low-data copy" : ""].filter(Boolean).join(" · "))))) : null,
      sec("Classic books on this subject", "book", r.books.map((b) => h("div", { class: "ac-book" }, h("b", null, b.title), h("small", null, b.author), h("p", { class: "small muted" }, b.note)))),
      sec("In Sahih al-Bukhari and Sahih Muslim", "scroll", r.hadith.map((x) => h("a", { class: "ac-link", href: x.href, "data-link": "" }, h("b", null, x.title), h("small", null, `${x.book} · ${x.count} hadith`)))),
      sec("In the Islamic Library", "library", r.library.map((b) => h("a", { class: "ac-link", href: b.href, "data-link": "" }, h("b", null, b.title), b.author ? h("small", null, b.author) : null))),
      !r.videos.length ? h("p", { class: "tiny muted" }, "Videos for this subject appear here when they are added.") : null);
  } catch { shelf.replaceChildren(h("p", { class: "muted small" }, "The videos and books couldn't load. Pull to refresh.")); }
}

/* ---------- v1.55 one lesson: studied together (gathering, then live), then each member's exam ---------- */
const LANG_NAMES = DEEN_LANG_NAMES;
const readLang = () => { try { const v = localStorage.getItem("deen-lang") || ""; return v in LANG_NAMES ? v : ""; } catch { return ""; } };
const saveLang = (v) => { try { v ? localStorage.setItem("deen-lang", v) : localStorage.removeItem("deen-lang"); } catch { /* private window */ } };

export async function deenCircleLesson({ main, setTitle, params, query, onCleanup }) {
  main.className = "main deen-main narrow";
  onCleanup(stopAll);
  setTitle("Lesson", `/deen/together/${params.id}`);
  let c;
  try { c = await loadCircle(params.id); } catch (e) { return main.replaceChildren(h("div", { class: "empty" }, scene("securing"), h("h3", null, "That circle isn't open to you"), h("p", { class: "muted" }, e.message))); }
  const x = academyLesson(params.lesson);
  if (!x || x.academy.kind !== c.kind) return main.replaceChildren(h("div", { class: "empty" }, scene("searching"), h("h3", null, "That lesson isn't in your academy"), h("a", { class: "btn soft", href: `/deen/together/${c.id}`, "data-link": "" }, c.name)));
  const who = state.config.assistantName;
  const list = academyLessons(c.kind);
  setTitle(x.lesson.title, `/deen/together/${c.id}/subject/${x.subject.id}`);
  let timer = 0, alive = true;
  onCleanup(() => { alive = false; clearInterval(timer); });
  const head = h("div", { class: "dn-azkar-top ac-lesson-top" });
  const status = h("div");
  const stage = h("div", { class: "dn-lesson-stage" });
  main.replaceChildren(head, status, stage);
  const refresh = async () => { try { c = await loadCircle(c.id); } catch { /* keep */ } };
  const act = async (fn, ok) => { try { await fn(); if (ok) toast(ok); await refresh(); render(); } catch (e) { toast(e.message); } };
  const here = () => (c.session && c.session.lesson === x.lesson.id ? c.session : null);
  const studied = () => (c.academy.done || []).includes(x.lesson.id);
  const nextLesson = () => list[list.findIndex((l) => l.id === x.lesson.id) + 1] || null;

  const drawHead = () => head.replaceChildren(h("div", null,
    h("small", { class: "muted" }, `${x.academy.short} · ${x.subject.title} · lesson ${x.n} of ${x.subject.lessons.length}`),
    h("h2", null, x.lesson.title),
    h("div", { class: "ac-member-marks" }, c.members.map((m) => {
      const sc = m.scores?.[x.lesson.id];
      return h("span", { class: "chip" + ((sc ?? -1) >= PASS ? " ok" : "") }, h("b", null, m.id === c.me.id ? "You" : m.first), " ", sc != null ? `${sc}%` : studied() ? "exam to take" : "");
    }))));

  /* Gathering: everyone says they're here (or gives a reason someone accepts). */
  const gathering = (s) => {
    const mine = s.attendance.find((a) => a.id === c.me.id);
    const reason = h("input", { class: "input", maxlength: 200, placeholder: "Your reason" });
    const reasons = h("div", { class: "dn-chips wrap" }, c.reasons.map((r) => h("button", { class: "chip", type: "button", onclick: () => { reason.value = r; } }, r)));
    const needMe = !mine || mine.status === "waiting" || (mine.status === "absent" && mine.decision === "rejected");
    return h("section", { class: "card dn-gather" },
      h("div", { class: "row between" }, h("small", { class: "dn-live-dot" }, "Gathering"), h("small", { class: "muted" }, `${s.startedBy} started it · ${ago(s.createdAt)}`)),
      h("p", { class: "muted small", style: { margin: 0 } }, "The lesson opens for everyone when each of you has said you're here, or given a reason someone has accepted."),
      h("ul", { class: "dn-attend" }, s.attendance.map((a) => h("li", { class: `st-${a.status}${a.decision ? ` d-${a.decision}` : ""}` },
        h("i", null, a.status === "present" ? icon("check") : a.status === "absent" ? icon("x") : icon("clock")),
        h("div", { class: "grow" }, h("b", null, a.id === c.me.id ? "You" : a.name), h("small", null, `${roleName(a.role)} · ${a.status === "present" ? "here" : a.status === "absent" ? `away: “${a.reason}”${a.decision === "accepted" ? ` · accepted by ${a.decidedBy}` : a.decision === "rejected" ? ` · ${a.decidedBy} asked them to join` : " · waiting for someone to accept"}` : "not yet"}`)),
        a.status === "absent" && !a.decision && a.id !== c.me.id ? h("span", { class: "row", style: { gap: "6px" } },
          h("button", { class: "btn small", type: "button", onclick: () => act(() => api.post(`/api/usrah/session/${s.id}/decide`, { member: a.id, decision: "accepted" }), "Accepted.") }, "Accept"),
          h("button", { class: "btn ghost small", type: "button", onclick: () => act(() => api.post(`/api/usrah/session/${s.id}/decide`, { member: a.id, decision: "rejected" }), "We've asked them to join.") }, "Ask to join")) : null))),
      needMe ? h("div", { class: "dn-gather-me" },
        h("button", { class: "btn block", type: "button", onclick: () => act(() => api.post(`/api/usrah/session/${s.id}/attend`, { status: "present" }), "You're here. JazakAllahu khayran.") }, icon("check"), "I'm here"),
        h("details", null, h("summary", null, "I can't make it"), h("div", { class: "stack" }, reasons, reason,
          h("button", { class: "btn soft block", type: "button", onclick: () => act(() => api.post(`/api/usrah/session/${s.id}/attend`, { status: "absent", reason: reason.value }), "Your reason was sent.") }, "Send my reason")))) : null,
      c.me.lead ? h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (await confirmDialog("Cancel this lesson?", "Everyone's answers are cleared. You can start it again any time.", "Cancel it", true)) act(() => api.post(`/api/usrah/session/${s.id}/cancel`, {}), "Cancelled."); } }, "Cancel") : null);
  };

  /* The talk panel: Simrah listens while the mic is on, in the language chosen (talkLangs.js). */
  let talkBox = null;
  const talkPanel = () => {
    const s = here();
    if (!s || s.status !== "live" || !c.me.role) return null;
    if (talkBox?.isConnected) return talkBox;
    talkBox = h("section", { class: "card tk-panel" });
    drawTalk();
    return talkBox;
  };
  let talkLang = readLang() || "en", talkTo = "", talkAsk = true, mic = null;
  const drawTalk = () => {
    if (!talkBox) return;
    const s = here();
    if (!c.voice?.mine) {
      talkBox.replaceChildren(h("b", null, icon("mic"), ` Talk with ${who}`),
        h("p", { class: "small" }, `During the lesson, say something to ${c.kind === "couple" ? "your spouse" : "your family"}, or ask ${who}. She listens, then answers with advice, in the language you choose.`),
        h("ul", { class: "tk-privacy small" },
          h("li", null, icon("lock"), ` ${who} listens only while the microphone is on. In English your phone turns your words into text; in Hausa, Yoruba, Igbo and other Nigerian languages the short recording is sent once to be written down, then thrown away. Nothing is kept but the text.`),
          h("li", null, icon("eye"), " The text and her answer are shown to your circle in this lesson only. Delete any of your lines at any time."),
          h("li", null, icon("check"), " Each member agrees for themselves, and can stop at any time.")),
        h("button", { class: "btn block", type: "button", onclick: () => act(() => api.post(`/api/usrah/${c.id}/voice`, { on: true }), `${who} can listen when you turn the mic on.`) }, icon("check"), "I agree, let me talk"));
      return;
    }
    const heard = h("p", { class: "tk-heard", "aria-live": "polite" });
    const typed = h("input", { class: "input", maxlength: 800, placeholder: talkWords(talkLang).type });
    const send = async (text) => {
      const t = String(text || "").trim();
      if (!t) return;
      heard.textContent = talkAsk ? `${who} is thinking…` : "Sending…";
      try {
        const r = await api.post(`/api/usrah/session/${s.id}/talk`, { text: t, lang: talkLang, to: talkTo, ask: talkAsk });
        heard.textContent = "";
        if (r.note) toast(r.note);
        await refresh();
        drawTalk();
        if (r.reply && canRead(talkLang)) say(r.reply, { lang: talkLang === "en" ? "" : talkLang }).catch(() => {});
      } catch (e) { heard.textContent = ""; toast(e.message); }
    };
    let said = "";
    const micBtn = h("button", { class: "tk-mic" + (mic ? " on" : ""), type: "button", "aria-pressed": mic ? "true" : "false", "aria-label": mic ? "Stop and send" : "Start talking" }, icon(mic ? "stop" : "mic"));
    micBtn.addEventListener("click", async () => {
      if (mic) { const m = mic; mic = null; m.stop(); return; }
      said = "";
      stopAll();
      mic = await listen({ lang: talkLang, alive: () => alive && micBtn.isConnected,
        onText: (fin, interim) => { said = fin; heard.textContent = [fin, interim].filter(Boolean).join(" "); },
        onStop: () => { mic = null; micBtn.classList.remove("on"); micBtn.replaceChildren(icon("mic")); if (said.trim()) send(said); else heard.textContent = ""; } });
      if (mic) { micBtn.classList.add("on"); micBtn.replaceChildren(icon("stop")); heard.textContent = talkWords(talkLang).hear; }
    });
    const seg = (opts, val, set) => h("div", { class: "dn-seg" }, opts.map(([v, label]) => h("button", { class: "chip", type: "button", "aria-pressed": String(v === val), onclick: () => { set(v); drawTalk(); } }, label)));
    const lines = s.talk || [];
    talkBox.replaceChildren(
      h("div", { class: "row between" }, h("b", null, icon("mic"), ` Talk with ${who}`), langPick({ value: talkLang, long: true, label: "Language to talk in", onChange: (v) => { talkLang = v; drawTalk(); } })),
      seg([["", c.kind === "couple" ? `To ${who}` : "To everyone"], ...c.members.filter((m) => m.id !== c.me.id).map((m) => [m.id, `To ${m.first}`])], talkTo, (v) => { talkTo = v; }),
      h("label", { class: "check-row small" }, h("input", { type: "checkbox", checked: talkAsk, onchange: (e) => { talkAsk = e.target.checked; } }), h("span", null, `${who} answers with advice`)),
      h("div", { class: "tk-row" }, micBtn, h("div", { class: "grow" }, heard, h("div", { class: "row", style: { gap: "6px" } }, typed, h("button", { class: "btn small", type: "button", onclick: () => { const t = typed.value; typed.value = ""; send(t); } }, icon("send"))))),
      lines.length ? h("ul", { class: "tk-log" }, lines.slice().reverse().map((t) => h("li", { class: t.mine ? "mine" : "" },
        h("p", null, h("b", null, t.mine ? "You" : t.by), t.to ? h("small", null, ` to ${t.to}`) : null, ": ", t.text),
        t.reply ? h("p", { class: "tk-reply" }, h("b", null, `${who}: `), t.reply, " ", canRead(t.lang) ? h("button", { class: "linklike", type: "button", "aria-label": "Read aloud", onclick: () => say(t.reply, { lang: t.lang === "en" ? "" : t.lang }).catch(() => {}) }, icon("speaker")) : null) : null,
        t.mine ? h("button", { class: "icon-btn", type: "button", "aria-label": "Delete", onclick: () => act(() => api.post(`/api/usrah/${c.id}/talk/delete`, { line: t.id })).then(drawTalk) }, icon("trash")) : null))) : h("p", { class: "tiny muted" }, "Tap the microphone, speak, then tap again to send."),
      h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } },
        c.me.lead && lines.length ? h("button", { class: "linklike tiny", type: "button", onclick: () => act(() => api.post(`/api/usrah/${c.id}/talk/delete`, { all: true }), "Cleared.").then(drawTalk) }, "Clear this lesson's talk") : null,
        h("button", { class: "linklike tiny", type: "button", onclick: () => act(() => api.post(`/api/usrah/${c.id}/voice`, { on: false }), `${who} won't listen to you now.`).then(drawTalk) }, `Stop ${who} listening to me`)));
  };

  /* The lesson itself, in full (written once by Simrah for every circle). */
  let lang = readLang();
  const play = (r, { examFirst = false } = {}) => {
    head.querySelector(".dn-langbar")?.remove();
    head.append(h("div", { class: "dn-langbar", role: "group", "aria-label": "Language" }, h("small", null, icon("globe"), " Read in"),
      ...Object.entries(LANG_NAMES).map(([code, name]) => h("button", { type: "button", class: "chip" + (code === lang ? " on" : ""), "aria-pressed": String(code === lang), onclick: () => { if (code !== lang) { lang = code; saveLang(code); openIt(); } } }, name))));
    const d = r.lesson;
    const words = d.sections.reduce((n, s) => n + String(s.t).split(/\s+/).length, 0);
    const l = { ...d, deep: true, intro: d.summary, cards: d.sections, mins: Math.max(10, Math.round(words / 170) + 6), quiz: [], evidence: [], practice: d.practice || [], circle: c.kind };
    lessonPlayer({ head, stage, l, best: c.exams?.[x.lesson.id] ?? null,
      badge: { tone: x.subject.tone, ic: x.academy.ic, title: x.academy.short },
      together: { role: c.me.role ? roleKey(c.kind, c.me.role) : "", lead: c.me.lead, talk: talkPanel },
      exam: c.me.role ? {
        start: async () => { const p = await api.post(`/api/usrah/${c.id}/lesson/${x.lesson.id}/exam`, { lang: d.lang || "" }); refresh(); return p; },
        submit: (sid, answers) => api.post(`/api/usrah/${c.id}/paper/${encodeURIComponent(sid)}`, { answers }),
      } : null,
      certText: `You've completed the ${x.academy.name}! Your diploma is ready.`,
      after: (res) => {
        const nx = nextLesson();
        return { line: null, next: nx ? { href: `/deen/together/${c.id}/lesson/${nx.id}`, title: nx.title } : null, back: { href: `/deen/together/${c.id}`, label: c.name }, path: false };
      } });
    if (examFirst) stage.querySelector(".dn-lcard") && toast("Read it again if you like, then take the exam at the end.");
  };
  const openIt = async (opts = {}) => {
    stage.replaceChildren(h("p", { class: "muted" }, "Opening the lesson…"));
    let r;
    try { r = await api.get(`/api/usrah/${c.id}/lesson/${x.lesson.id}${lang ? `?lang=${lang}` : ""}`); } catch (e) { return stage.replaceChildren(h("p", { class: "muted" }, e.message)); }
    if (r.status === "ready") return play(r, opts);
    if (r.status === "writing") {
      stage.replaceChildren(h("div", { class: "dn-writing dn-writing-full" }, companionFace(56, "thinking"),
        h("b", null, r.translating ? `${who} is putting this lesson into ${LANG_NAMES[lang]}` : `${who} is writing this lesson in full`),
        h("p", { class: "small" }, "Written once, for every couple and family who study it. It takes a minute or two; stay on this page."),
        h("div", { class: "dn-progress dn-busy" }, h("i"))));
      let tries = 0;
      const poll = async () => {
        if (!alive || !stage.isConnected) return;
        if (++tries > 50) return stage.replaceChildren(h("p", { class: "muted" }, "It's taking longer than usual. Come back in a few minutes."));
        let y; try { y = await api.get(`/api/usrah/${c.id}/lesson/${x.lesson.id}${lang ? `?lang=${lang}` : ""}`); } catch { y = null; }
        if (y?.status === "ready") return play(y, opts);
        if (y && y.status !== "writing") return openIt(opts);
        setTimeout(poll, 6000);
      };
      return setTimeout(poll, 6000);
    }
    stage.replaceChildren(h("div", { class: "empty" }, scene("loading"),
      h("p", null, r.status === "later" ? `${who} has written several new lessons for you today. This one will be written tomorrow, in sha Allah.` : r.status === "failed" ? r.error : `${who}'s AI is off just now, so the lesson can't be written yet.`)));
  };

  const render = () => {
    clearInterval(timer);
    drawHead();
    const s = here();
    const other = c.session && !s ? c.session : null;
    if (s?.status === "gathering") {
      timer = setInterval(async () => { await refresh(); if (here()?.status !== "gathering") render(); else status.replaceChildren(gathering(here())); }, 12000);
      status.replaceChildren(gathering(s));
      stage.replaceChildren();
      return;
    }
    if (s?.status === "live") {
      timer = setInterval(async () => { await refresh(); if (here()?.status !== "live") { status.replaceChildren(); return; } drawTalk(); }, 8000);
      status.replaceChildren(h("div", { class: "ac-livebar" }, h("small", { class: "dn-live-dot on" }, "Live together"),
        h("small", { class: "muted grow" }, s.attendance.filter((a) => a.status === "present").map((a) => (a.id === c.me.id ? "you" : a.name)).join(", ")),
        h("button", { class: "btn ghost small", type: "button", onclick: async () => {
          if (!(await confirmDialog("Finish studying together?", "The lesson counts as studied together. Each of you can then take its exam, now or later.", "We've finished"))) return;
          act(() => api.post(`/api/usrah/session/${s.id}/finish`, {}), "Alhamdulillah. Now each of you takes the exam.");
        } }, icon("check"), "We've finished")),
        talkPanel());
      return openIt();
    }
    status.replaceChildren(
      other ? h("a", { class: "card flat ac-other", href: `/deen/together/${c.id}/lesson/${other.lesson}`, "data-link": "" }, icon("clock"), ` Your circle has another lesson open: ${academyLesson(other.lesson)?.lesson.title || ""}. Finish or cancel it first.`) : null,
      !studied() ? h("section", { class: "card ac-start" },
        h("b", null, c.kind === "couple" ? "Study this lesson together" : "Study this lesson as a family"),
        h("p", { class: "small muted" }, `Sit together. When everyone has said they're here, the lesson opens on each of your phones (or read it on one). ${who} can listen and advise as you talk. Then each of you takes the exam.`),
        c.me.lead && c.members.length >= 2 && !other ? h("button", { class: "btn block", type: "button", onclick: () => act(() => api.post(`/api/usrah/${c.id}/session`, { lesson: x.lesson.id }), "Started. Everyone gets a notification to confirm.") }, icon("play"), "Start the lesson together")
          : h("p", { class: "tiny muted" }, c.members.length < 2 ? "Invite them first: lessons are studied together." : other ? "" : "A parent (or grandparent or guardian) starts each lesson."),
        h("p", { class: "tiny muted" }, "You can read it ahead on your own below; the exam opens once you've studied it together.")) : null);
    openIt();
  };
  render();
}
