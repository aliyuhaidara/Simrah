// The weekly allowance (pilot): the meter learners see, the "ask for more" dialog, and the administrator's answer.
import { api } from "./api.js";
import { h, icon, modal, toast } from "./ui.js";

const WORDS = { courses: ["upload", "uploads", "course uploads"], solves: ["question", "questions", "Quick Solve questions"] };
const n = (count, kind) => `${count} ${WORDS[kind][count === 1 ? 0 : 1]}`;
/** "Monday" for the pilot's week, "1 November" for a plan's month. */
export const resetDay = (q) => new Date(q.resetsAt).toLocaleDateString(undefined, q.period === "month" ? { day: "numeric", month: "long" } : { weekday: "long" });
const per = (q) => q?.period || "week";
const when = (iso) => new Date(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

/** "1 of 2 left this week · resets Monday" with one pip per use. Nothing for people who are not limited. */
export function allowanceMeter(q, kind, { compact = false, short = false } = {}) {
  const a = q?.[kind];
  if (!q?.limited || !a) return null;
  const pips = Array.from({ length: Math.min(a.weekly, 12) }, (_, i) => h("i", { class: i < a.weekly - a.used ? "on" : "" }));
  const left = Math.max(0, a.weekly - a.used);
  // The week's allowance is used before any one-off extras, so say which of the two is left.
  const main = short
    ? (left ? `${left} of ${a.weekly} left` : a.extra ? `${a.extra} extra left` : `All ${a.weekly} used`)
    : left ? `${n(left, kind)} left this ${per(q)}` : a.extra ? `${a.extra} extra ${WORDS[kind][a.extra === 1 ? 0 : 1]} left` : `This ${per(q)}'s ${n(a.weekly, kind)} used`;
  return h("div", { class: "allow" + (a.left ? "" : " out") + (compact ? " compact" : "") + (short ? " short" : ""), "data-kind": kind },
    a.weekly <= 12 ? h("span", { class: "allow-pips", "aria-hidden": "true" }, pips) : null,
    h("span", { class: "allow-text" },
      h("b", null, main),
      left && a.extra ? h("em", null, ` + ${a.extra} extra`) : null,
      h("small", null, short ? `Resets ${resetDay(q)}` : left || !a.extra ? ` · resets ${resetDay(q)}` : ` · the ${per(q)}'s ${a.weekly} reset ${resetDay(q)}`)));
}

/** The learner's open request for this kind, if any. */
export const pendingFor = (q, kind) => q?.requests?.find((r) => r.kind === kind && r.status === "pending") || null;

/** Opens "Ask for more". Resolves with the fresh allowance when a request was sent, otherwise null. */
export async function requestMore(q, kind) {
  const max = q.kinds?.[kind]?.max || 10;
  let amount = Math.min(2, max);
  const out = h("output", { class: "stepper-n" }, String(amount));
  const set = (v) => { amount = Math.max(1, Math.min(max, v)); out.textContent = String(amount); };
  const reason = h("textarea", { class: "input", rows: 3, maxlength: 300, placeholder: kind === "courses" ? "e.g. Exams start on the 18th and I have three modules left." : "e.g. I'm revising past papers this week." });
  const err = h("p", { class: "form-error", role: "alert" });
  const body = h("div", { class: "ask-more" },
    h("p", { class: "muted", style: { marginTop: 0 } }, `Your request goes to an administrator, who decides whether to give you more ${WORDS[kind][2]} and how many. You'll see the answer here.`),
    h("div", { class: "field" }, h("span", null, `How many more ${WORDS[kind][1]}?`),
      h("div", { class: "stepper" },
        h("button", { class: "icon-btn", type: "button", "aria-label": "Fewer", onclick: () => set(amount - 1) }, icon("minus")),
        out,
        h("button", { class: "icon-btn", type: "button", "aria-label": "More", onclick: () => set(amount + 1) }, icon("plus")))),
    h("label", { class: "field" }, h("span", null, "Why do you need them? (optional, but it helps)"), reason),
    err);
  const ok = await modal("Ask for more", body, [{ label: "Cancel", class: "ghost", value: false }, { label: "Send request", value: true }]);
  if (!ok) return null;
  try {
    const fresh = await api.post("/api/quota/requests", { kind, amount, reason: reason.value.trim() }, { noOffline: true });
    toast("Request sent. You'll see the answer here.");
    return fresh;
  } catch (e) {
    toast(e.message);
    return null;
  }
}

/**
 * What a learner sees when nothing is left: why, when it resets, and the way to ask for more (or that an answer is
 * awaited). `onChange(freshQuota)` is called after a request is sent so the screen can redraw.
 */
export function outOfCard(q, kind, { onChange, extra = null } = {}) {
  const a = q[kind];
  const wait = pendingFor(q, kind);
  const last = q.requests?.find((r) => r.kind === kind && r.status === "declined");
  const ask = h("button", { class: "btn", type: "button" }, icon("send"), "Ask for more");
  ask.addEventListener("click", async () => {
    const fresh = await requestMore(q, kind);
    if (fresh) onChange?.(fresh);
  });
  return h("div", { class: "card out-card" },
    h("span", { class: "out-ico" }, icon(kind === "courses" ? "upload" : "scan")),
    h("h3", null, `You've used this ${per(q)}'s ${n(a.weekly, kind)}`),
    h("p", { class: "muted" }, a.weekly ? `Your allowance starts again on ${resetDay(q)}. ` : "", kind === "courses" ? "Everything you've already built is yours to study as much as you like." : "Follow-up questions on answers you already have still work."),
    wait
      ? h("p", { class: "notice info small" }, icon("clock"), h("span", null, h("b", null, "Your request is with the administrator. "), `You asked for ${n(wait.amount, kind)} on ${when(wait.createdAt)}. The answer will show here.`))
      : h("div", { class: "row wrap", style: { gap: "8px", justifyContent: "center" } }, q.period === "month" ? h("a", { class: "btn", href: "/plans", "data-link": "" }, icon("bolt"), "See plans") : null, ask, extra),
    !wait && last?.note ? h("p", { class: "tiny muted", style: { marginTop: "10px" } }, `Last answer: “${last.note}”`) : null,
    wait && extra ? h("div", { class: "row wrap", style: { gap: "8px", justifyContent: "center", marginTop: "10px" } }, extra) : null);
}

/** Shows the administrator's answers the learner has not seen yet (once), then marks them seen. */
export async function showNews(q) {
  if (!q?.news?.length) return;
  api.post("/api/quota/seen", {}, { noOffline: true }).catch(() => {});
  for (const r of q.news) {
    const ok = r.status === "approved";
    await modal(ok ? "Your request was approved" : "Your request was declined", h("div", { class: "news-card" },
      h("span", { class: "news-ico " + (ok ? "good" : "") }, icon(ok ? "check" : "close")),
      h("p", null, ok
        ? r.mode === "weekly" ? `You now get ${n(r.granted, r.kind)} more every ${per(q)}.` : `You've been given ${r.granted} extra ${WORDS[r.kind][r.granted === 1 ? 0 : 1]}, to use whenever you like.`
        : `Your request for ${n(r.amount, r.kind)} wasn't approved this time. Your allowance starts again on ${resetDay(q)}.`),
      r.note ? h("blockquote", null, r.note) : null), [{ label: ok ? "Great" : "OK", value: true }]);
  }
}
