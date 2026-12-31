// v3.12.2 Learner dashboard: consumes the existing /api/dashboard API (XP, streak, heat, plan, packs, recent quizzes).
import { api } from "../api.js";
import { h, toast } from "../ui.js";
import { stat, columns } from "../charts.js";

const money = (n) => Number(n || 0).toLocaleString();
const dayLabel = (iso) => new Date(iso + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric" });

export async function dashboard({ main, setTitle }) {
  setTitle("Dashboard", "/dashboard");
  main.className = "main";
  let d;
  try { d = await api.get("/api/dashboard"); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; }

  const xp = d.xp || {};
  const streak = d.streak || {};
  const heat = d.heat || [];
  const recent30 = heat.slice(-30);

  /* Hero figure: the leading number. */
  const hero = h("div", { class: "card", style: { padding: "20px 18px", marginBottom: "14px" } },
    h("div", { style: { display: "flex", alignItems: "baseline", gap: "10px", marginBottom: "6px" } },
      h("b", { style: { fontSize: "48px", fontVariantNumeric: "tabular-nums" } }, money(xp.total)),
      h("span", { class: "muted" }, `XP total · level ${xp.level || 1}`)),
    h("p", { class: "muted", style: { margin: "6px 0 0 0", fontSize: "13px" } }, xp.today ? `You earned ${money(xp.today)} XP today.` : "No XP yet today. Complete a lesson or a quiz to start."));

  /* KPI row. */
  const kpis = h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "10px", marginBottom: "14px" } },
    stat("XP today", money(xp.today), "toward your " + money(xp.goal || 0) + " daily goal"),
    stat("Streak", streak.current, streak.activeToday ? "active today" : "days in a row"),
    stat("Courses", (d.packs || []).length, "in your library"),
    stat("Learned", (d.counts && d.counts.learned) != null ? d.counts.learned : 0, "topics completed"));

  /* Experience over time (columns = one series, so one colour). */
  const xpChart = recent30.length
    ? columns("Experience over time", "Last 30 days", recent30.map((r) => ({ label: dayLabel(r.day), value: r.xp })), { period: "Day", unit: "XP" })
    : h("p", { class: "notice" }, "No activity yet. Learn a topic or take a quiz to see your experience over time.");

  /* Today's plan. */
  const plan = (d.plan || []).map((p) => h("div", { class: "action", style: { padding: "10px 14px", marginBottom: "8px" } },
    h("span", null, h("b", null, p.label), p.minutes ? h("small", { class: "muted" }, ` · about ${p.minutes} min`) : null),
    p.perDay ? h("span", { style: { marginLeft: "auto", fontVariantNumeric: "tabular-nums" } }, p.perDay + "/day") : null));
  const planBox = d.plan && d.plan.length
    ? h("div", { class: "card", style: { marginBottom: "14px" } },
      h("div", { style: { padding: "14px 16px", borderBottom: "1px solid var(--border)" } }, h("b", null, "Today's plan")),
      h("div", null, plan))
    : null;

  /* Recent activity: latest quizzes. */
  const recent = (d.recentQuizzes || []).map((q) => h("div", { class: "action", style: { padding: "10px 14px", marginBottom: "8px" } },
    h("span", null, h("b", null, q.title || "Quiz"), h("small", { class: "muted" }, ` · ${q.mode} · ${new Date(q.finished_at).toLocaleDateString()}`)),
    h("span", { style: { marginLeft: "auto", fontVariantNumeric: "tabular-nums" } }, q.score != null && q.total ? `${q.score} / ${q.total}` : "—")));
  const feed = h("div", { class: "card", style: { marginBottom: "14px" } },
    h("div", { style: { padding: "14px 16px", borderBottom: "1px solid var(--border)" } }, h("b", null, "Recent activity")),
    h("div", null, recent.length ? recent : h("p", { class: "notice", style: { padding: "14px 16px", margin: 0 } }, "No recent activity yet.")));

  /* Coach nudge. */
  const coach = d.coach && d.coach.message ? h("div", { class: "notice", style: { marginBottom: "14px", padding: "10px 14px" } }, h("b", null, "Coach says"), h("p", { style: { margin: "4px 0 0 0" } }, d.coach.message)) : null;

  main.replaceChildren(
    h("div", { style: { maxWidth: "900px", margin: "0 auto", padding: "10px 12px 40px" } },
      h("h1", null, "Dashboard"),
      coach,
      hero,
      kpis,
      xpChart,
      planBox,
      feed));
}
