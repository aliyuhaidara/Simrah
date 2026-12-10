// v1.10 Study Circles: questions and shared notes with learners at the same institution, on the same course, or on
// the same subject across schools. First name and institution only, no private messages, report and block everywhere.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { confirmDialog, h, icon, plural, sheet, toast } from "../ui.js";

const KIND = { institution: "Institution", course: "Course", subject: "Across schools", certification: "Certification", work: "Industry" };
const ago = (iso) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : s < 7 * 86400 ? `${Math.floor(s / 86400)} d ago` : new Date(iso).toLocaleDateString();
};
const enc = (id) => encodeURIComponent(id);
const RULES = [
  "Be kind. Help others the way you'd want to be helped.",
  "Only your first name and institution are shown. Keep it that way: no phone numbers, emails or links.",
  "No exam leaks, no cheating, no selling.",
  "Report anything that feels wrong. Block anyone you'd rather not hear from.",
];

/** Short card for Today and the Me screen. */
export function circlesCard() {
  if (state.config.features?.circles === false || state.user?.profile?.role === "secondary" || !state.user?.profile?.role) return null;
  const p = state.user.profile || {};
  const where = p.institution ? `learners at ${p.institution}` : p.certification ? `other ${p.certification} candidates` : "learners like you";
  return h("a", { class: "card flat tt-link circles-link", href: "/circles", "data-link": "" }, h("span", { class: "tt-ico" }, icon("group")),
    h("span", null, h("b", null, "Study Circles"), h("small", { class: "muted", style: { display: "block" } }, `Ask questions and share notes with ${where}.`)), icon("next"));
}

async function reportSheet(target, id) {
  const reasons = state.circleReasons || {};
  return sheet("Report", (done) => {
    let pick = "";
    const note = h("textarea", { class: "input", rows: 2, maxlength: 300, placeholder: "Anything else the administrator should know (optional)" });
    const send = h("button", { class: "btn block", type: "button", disabled: true }, "Send report");
    const list = h("div", { class: "choice-grid" }, Object.entries(reasons).map(([k, v]) => {
      const b = h("button", { type: "button", class: "choice" }, v);
      b.addEventListener("click", () => { pick = k; list.querySelectorAll(".choice").forEach((x) => x.classList.toggle("on", x === b)); send.disabled = false; });
      return b;
    }));
    send.addEventListener("click", async () => {
      send.disabled = true;
      try {
        const r = await api.post("/api/circles/report", { target, id, reason: pick, note: note.value });
        toast(r.hidden ? "Thanks. It's hidden until an administrator checks it." : "Thanks. An administrator will check it.");
        done(true);
      } catch (e) { toast(e.message); send.disabled = false; }
    });
    return h("div", { class: "stack" }, h("p", { class: "small muted" }, "What's wrong with it? Reports are private."), list, note, send);
  });
}
async function blockAuthor(target, id, after) {
  if (!(await confirmDialog("Block this person?", "You won't see their posts or replies in any circle, and they can't reply to your posts. They aren't told.", "Block", true))) return;
  try { const r = await api.post("/api/circles/block", { target, id }); toast(`${r.author} is blocked`); after(); } catch (e) { toast(e.message); }
}
const moreMenu = (target, item, after) => {
  const b = h("button", { class: "icon-btn small", type: "button", "aria-label": "More" }, icon("more"));
  b.addEventListener("click", () => sheet("", (done) => h("div", { class: "stack" },
    item.mine
      ? h("button", { class: "btn ghost block", type: "button", onclick: async () => { done(); if (await confirmDialog("Delete this?", "It's removed for everyone.", "Delete", true)) { await api.del(`/api/circles/${target}/${item.id}`).catch((e) => toast(e.message)); after(true); } } }, icon("trash"), "Delete")
      : [h("button", { class: "btn ghost block", type: "button", onclick: () => { done(); reportSheet(target, item.id).then((ok) => ok && after()); } }, icon("flag"), "Report"),
         h("button", { class: "btn ghost block", type: "button", onclick: () => { done(); blockAuthor(target, item.id, () => after(true)); } }, icon("x"), "Block this person")])));
  return b;
};

export async function circles({ main, setTitle }) {
  setTitle("Study Circles", "/");
  let d = await api.get("/api/circles");
  state.circleReasons = d.reasons;
  const draw = () => {
    if (!d.eligible) {
      return main.replaceChildren(h("div", { class: "card empty" }, icon("group"), h("h3", null, "Study Circles"),
        h("p", { class: "muted" }, d.reason === "secondary" ? "Study Circles are for students at universities, polytechnics and colleges, and for working professionals." : d.reason === "banned" ? "An administrator removed your access to Study Circles." : "Finish your study profile first, so we can find the right circles for you."),
        d.reason === "profile" ? h("a", { class: "btn", href: "/welcome?edit=1", "data-link": "" }, "Finish my profile") : null));
    }
    if (!d.on) {
      const agree = h("input", { type: "checkbox", id: "circles-agree" });
      const join = h("button", { class: "btn big block", type: "button" }, icon("group"), "Join Study Circles");
      join.addEventListener("click", async () => {
        if (!agree.checked) return toast("Tick the box to agree to the rules.");
        join.disabled = true;
        try { d = await api.post("/api/circles/opt-in", { on: true, agree: true }); draw(); } catch (e) { toast(e.message); join.disabled = false; }
      });
      return main.replaceChildren(h("div", { class: "card circles-intro stack" },
        h("span", { class: "cc-ico big" }, icon("group")), h("h2", null, "Learn together"),
        h("p", { class: "lead" }, "Ask questions and share notes with learners at your institution, on your course, and on the same subject at other schools."),
        h("ul", { class: "tick-list good" }, RULES.map((r) => h("li", null, r))),
        h("label", { class: "check-row" }, agree, h("span", null, "I agree to the circle rules")), join));
    }
    const circleRow = (c) => h("a", { class: "circle-row", href: `/circles/c/${enc(c.id)}`, "data-link": "" },
      h("span", { class: "cr-ico" }, icon(c.kind === "subject" ? "globe" : c.kind === "certification" ? "award" : c.kind === "work" ? "briefcase" : "cap")),
      h("span", { class: "grow" }, h("b", null, c.name), h("small", null, `${KIND[c.kind] || ""} · ${plural(c.members, "member")} · ${plural(c.posts, "post")}`)),
      c.fresh ? h("span", { class: "badge-dot static" }, c.fresh) : icon("next"));
    const joinRow = (c) => {
      const b = h("button", { class: "btn soft small", type: "button" }, "Join");
      b.addEventListener("click", async () => {
        b.disabled = true;
        try { await api.post(`/api/circles/c/${enc(c.id)}/join`, {}); go(`/circles/c/${enc(c.id)}`); } catch (e) { toast(e.message); b.disabled = false; }
      });
      return h("div", { class: "circle-row" }, h("span", { class: "cr-ico soft" }, icon(c.kind === "subject" ? "globe" : "cap")),
        h("span", { class: "grow" }, h("b", null, c.name), h("small", null, `${KIND[c.kind] || ""}${c.members ? ` · ${plural(c.members, "member")}` : " · be the first"}`)), b);
    };
    const search = h("input", { class: "input", type: "search", placeholder: "Find a subject circle, e.g. Organic chemistry", "aria-label": "Find a circle" });
    const found = h("div");
    let t = null;
    search.addEventListener("input", () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        const q = search.value.trim();
        if (q.length < 2) return found.replaceChildren();
        const r = await api.get(`/api/circles/search?q=${encodeURIComponent(q)}`).catch(() => ({ circles: [] }));
        const start = h("button", { class: "link-btn", type: "button" }, icon("plus"), `Start “${q}” for every school`);
        start.addEventListener("click", async () => {
          try { const c = await api.post("/api/circles/start", { name: q }); go(`/circles/c/${enc(c.id)}`); } catch (e) { toast(e.message); }
        });
        found.replaceChildren(...r.circles.map((c) => (c.joined ? circleRow(c) : joinRow(c))), r.circles.some((c) => c.name.toLowerCase().startsWith(q.toLowerCase())) ? null : start);
      }, 300);
    });
    const leaveAll = async () => {
      if (!(await confirmDialog("Leave Study Circles?", "You leave every circle. Your posts stay unless you delete them.", "Leave", true))) return;
      d = await api.post("/api/circles/opt-in", { on: false });
      draw();
    };
    main.replaceChildren(
      d.mine.length ? h("h3", { class: "section-title" }, "Your circles") : null,
      d.mine.length ? h("div", { class: "card list-card" }, d.mine.map(circleRow)) : null,
      d.suggested.length ? h("h3", { class: "section-title" }, d.mine.length ? "Also for you" : "Circles for you") : null,
      d.suggested.length ? h("div", { class: "card list-card" }, d.suggested.map(joinRow)) : null,
      !d.mine.length && !d.suggested.length ? h("p", { class: "notice info small" }, "Add your institution and course (or certification) to your study profile to see circles made for you. ", h("a", { href: "/welcome?edit=1", "data-link": "" }, "Edit profile")) : null,
      d.popular?.length ? h("h3", { class: "section-title" }, "Popular across schools") : null,
      d.popular?.length ? h("div", { class: "card list-card" }, d.popular.map(joinRow)) : null,
      h("h3", { class: "section-title" }, "Find a subject"), search, found,
      h("div", { class: "row wrap", style: { gap: "8px", marginTop: "20px" } },
        h("button", { class: "btn ghost small", type: "button", onclick: async () => { await api.post("/api/circles/blocks/clear", {}); toast("Everyone you blocked is unblocked"); } }, "Unblock everyone"),
        h("button", { class: "btn ghost small", type: "button", onclick: leaveAll }, "Leave Study Circles")));
  };
  draw();
}

function composer(onSend, { kinds = true, placeholder = "" } = {}) {
  let kind = "question";
  const title = h("input", { class: "input", maxlength: 140, placeholder: "Your question in one line", id: "cp-title" });
  const body = h("textarea", { class: "input", rows: 4, maxlength: 4000, placeholder: placeholder || "Add details: what you tried, where you're stuck", id: "cp-body" });
  const tabs = h("div", { class: "seg" });
  const drawTabs = () => tabs.replaceChildren(...[["question", "Ask a question"], ["note", "Share a note"]].map(([k, l]) => h("button", { type: "button", class: kind === k ? "on" : "", onclick: () => { kind = k; title.placeholder = k === "note" ? "Title, e.g. Summary of Topic 3: Cost behaviour" : "Your question in one line"; body.placeholder = k === "note" ? "Your notes, summary or tips" : "Add details: what you tried, where you're stuck"; drawTabs(); } }, l)));
  drawTabs();
  const send = h("button", { class: "btn block", type: "button" }, icon("send"), "Post");
  send.addEventListener("click", async () => {
    send.disabled = true;
    try { await onSend({ kind, title: title.value, body: body.value }); title.value = ""; body.value = ""; } catch (e) { toast(e.message); } finally { send.disabled = false; }
  });
  return h("div", { class: "card stack composer" }, kinds ? tabs : null, title, body, send, h("p", { class: "tiny muted" }, "Shown with your first name and institution. No phone numbers, emails or links."));
}

export async function circle({ main, setTitle, params }) {
  const id = decodeURIComponent(params.id);
  let kind = "";
  const list = h("div", { class: "post-list" });
  const load = async () => {
    let r;
    try { r = await api.get(`/api/circles/c/${enc(id)}${kind ? `?kind=${kind}` : ""}`); } catch (e) {
      if (/Join the circle/.test(e.message)) {
        await api.post(`/api/circles/c/${enc(id)}/join`, {}).catch((x) => toast(x.message));
        r = await api.get(`/api/circles/c/${enc(id)}`).catch(() => null);
      }
      if (!r) { main.replaceChildren(h("div", { class: "card empty" }, h("p", null, e.message), h("a", { class: "btn", href: "/circles", "data-link": "" }, "Back to Study Circles"))); return null; }
    }
    return r;
  };
  const drawList = (r) => list.replaceChildren(...(r.posts.length ? r.posts.map((p) => h("a", { class: "card post-card" + (p.hidden ? " hidden-post" : ""), href: `/circles/post/${p.id}`, "data-link": "" },
    h("div", { class: "row between" }, h("span", { class: `post-kind ${p.kind}` }, p.kind === "note" ? "Note" : "Question"), h("small", { class: "muted" }, ago(p.lastAt))),
    h("b", null, p.title), p.body ? h("p", { class: "small clamp" }, p.body) : null,
    h("small", { class: "muted" }, p.author, " · ", p.replies ? plural(p.replies, "reply", "replies") : "No replies yet", p.hidden ? " · hidden while it's checked" : "")))
    : [h("div", { class: "card flat center muted" }, kind === "note" ? "No notes yet. Share yours." : "Nothing here yet. Ask the first question.")]));
  const r = await load();
  if (!r) return;
  setTitle(r.circle.name, "/circles");
  const filter = h("div", { class: "seg" });
  const drawFilter = () => filter.replaceChildren(...[["", "All"], ["question", "Questions"], ["note", "Notes"]].map(([k, l]) => h("button", { type: "button", class: kind === k ? "on" : "", onclick: async () => { kind = k; drawFilter(); const x = await load(); if (x) drawList(x); } }, l)));
  drawFilter();
  drawList(r);
  const leave = async () => {
    if (!(await confirmDialog("Leave this circle?", "You can join again any time.", "Leave"))) return;
    await api.del(`/api/circles/c/${enc(id)}/join`);
    go("/circles");
  };
  main.replaceChildren(
    h("div", { class: "circle-head" }, h("p", { class: "eyebrow" }, KIND[r.circle.kind] || "Circle"), h("h2", null, r.circle.name),
      h("p", { class: "muted small" }, r.circle.about, " · ", plural(r.circle.members, "member"))),
    composer(async (b) => { await api.post(`/api/circles/c/${enc(id)}/posts`, b); toast("Posted"); kind = ""; drawFilter(); const x = await load(); if (x) drawList(x); }),
    filter, list,
    h("button", { class: "btn ghost small", type: "button", style: { marginTop: "16px" }, onclick: leave }, "Leave this circle"));
}

export async function circlePost({ main, setTitle, params }) {
  let t;
  try { t = await api.get(`/api/circles/post/${params.id}`); } catch (e) {
    main.replaceChildren(h("div", { class: "card empty" }, h("p", null, e.message), h("a", { class: "btn", href: "/circles", "data-link": "" }, "Back to Study Circles")));
    return;
  }
  state.circleReasons ??= (await api.get("/api/circles").catch(() => ({}))).reasons;
  setTitle(t.circle.name, `/circles/c/${enc(t.circle.id)}`);
  const reload = () => circlePost({ main, setTitle, params });
  const p = t.post;
  const reply = (r) => {
    const help = h("button", { class: "btn ghost small helpful", type: "button", disabled: r.mine });
    const paint = () => { help.classList.toggle("on", !!r.iFound); help.replaceChildren(icon("heart"), r.helpful ? `Helpful · ${r.helpful}` : "Helpful"); };
    paint();
    help.addEventListener("click", async () => {
      try { Object.assign(r, await api.post(`/api/circles/reply/${r.id}/helpful`, {})); paint(); } catch (e) { toast(e.message); }
    });
    return h("div", { class: "reply" + (r.hidden ? " hidden-post" : "") },
      h("div", { class: "row between" }, h("small", null, h("b", null, r.author), " · ", ago(r.createdAt)), moreMenu("reply", r, reload)),
      h("p", { class: "pre" }, r.body), help);
  };
  const box = h("textarea", { class: "input", rows: 3, maxlength: 3000, placeholder: p.kind === "note" ? "Say thanks, add to it, or ask about it" : "Write your answer. Explain the steps, not just the result.", id: "reply-body" });
  const send = h("button", { class: "btn", type: "button" }, icon("send"), "Reply");
  send.addEventListener("click", async () => {
    send.disabled = true;
    try { await api.post(`/api/circles/post/${p.id}/replies`, { body: box.value }); reload(); } catch (e) { toast(e.message); send.disabled = false; }
  });
  main.replaceChildren(
    h("article", { class: "card post-full" + (p.hidden ? " hidden-post" : "") },
      h("div", { class: "row between" }, h("span", { class: `post-kind ${p.kind}` }, p.kind === "note" ? "Note" : "Question"), moreMenu("post", p, (gone) => (gone === true ? go(`/circles/c/${enc(t.circle.id)}`) : reload()))),
      h("h2", null, p.title), p.body ? h("p", { class: "pre" }, p.body) : null,
      h("small", { class: "muted" }, p.author, " · ", ago(p.createdAt)),
      p.hidden ? h("p", { class: "notice warn small" }, "This is hidden from others while an administrator checks a report.") : null),
    h("h3", { class: "section-title" }, t.replies.length ? plural(t.replies.length, "reply", "replies") : "No replies yet"),
    h("div", { class: "reply-list" }, t.replies.map(reply)),
    h("div", { class: "card stack" }, box, send, h("p", { class: "tiny muted" }, "No phone numbers, emails or links.")));
}
