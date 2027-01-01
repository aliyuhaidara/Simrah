// v2.65 Administration → Reports: what each person did with the AI and what it cost, for any dates.
// Phone first: totals on top, the tasks that cost most, then one card per person; tap a person for day-by-day detail.
import { api } from "../api.js";
import { h, icon, sheet, toast, skeleton } from "../ui.js";
import { taskName, areaOf } from "../aiTasks.js";

const naira = (n) => { n = Number(n) || 0; return n >= 100 ? `₦${Math.round(n).toLocaleString("en-NG")}` : n >= 1 ? `₦${n.toFixed(2)}` : n > 0 ? `₦${n.toFixed(3)}` : "₦0"; };
const num = (n) => (Number(n) || 0).toLocaleString("en-NG");
const tok = (n) => { n = Number(n) || 0; return n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n); };
const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const when = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "never");
const iso = (d) => d.toISOString().slice(0, 10);
const KINDS = [["", "Everyone"], ["secondary", "School"], ["university", "University"], ["professional", "Professional"], ["researcher", "Research"], ["self-employed", "Business"], ["admin", "Administrators"]];
const KIND_NAME = Object.fromEntries(KINDS.filter(([k]) => k));
const task = (k) => (String(k).startsWith("business-") && !/^business-(companion|kit|grant)/.test(k) ? `Business AI: ${String(k).slice(9).replace(/-/g, " ")}` : taskName(k));

function presets() {
  const today = new Date(), t = iso(today);
  const back = (n) => iso(new Date(today.getTime() - (n - 1) * 86_400_000));
  const monthStart = `${t.slice(0, 7)}-01`;
  const prev = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
  const prevEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0));
  return [["today", "Today", t, t], ["7", "7 days", back(7), t], ["30", "30 days", back(30), t], ["month", "This month", monthStart, t], ["last", "Last month", iso(prev), iso(prevEnd)], ["90", "90 days", back(90), t]];
}

export async function adminReports({ main, setTitle }) {
  setTitle("Usage & cost reports", "/admin");
  if (!document.getElementById("adm-reports-style")) document.head.append(h("link", { id: "adm-reports-style", rel: "stylesheet", href: "/css/admin-reports.css?v=2.66.0" }));
  main.className = "main wide admin-page";
  const P = presets();
  let preset = "30", from = P[2][2], to = P[2][3], kind = "", q = "", everyone = false, data = null, ops = null, gen = 0, timer = 0;

  const fromIn = h("input", { class: "input", type: "date", value: from, "aria-label": "From" });
  const toIn = h("input", { class: "input", type: "date", value: to, "aria-label": "To" });
  const search = h("input", { class: "input", type: "search", placeholder: "Search a name or email", "aria-label": "Search people" });
  const kindSel = h("select", { class: "input", "aria-label": "Kind of account" }, KINDS.map(([v, l]) => h("option", { value: v }, l)));
  const all = h("input", { type: "checkbox" });
  const csv = h("a", { class: "btn soft", href: "#", download: "" }, icon("download"), "Spreadsheet (CSV)");
  // v2.73 the whole report in the Simrah template (PDF with everyone's photos, or Word)
  const filterText = () => [kind && KIND_NAME[kind], q && `matching “${q}”`, everyone && "including people with no AI use"].filter(Boolean).join(" · ");
  const reportBtn = h("button", { type: "button", class: "btn" }, icon("file"), "Simrah report");
  reportBtn.addEventListener("click", () => { if (data) exportReport("all", data, "Usage, cost & activity: everyone"); });
  const chips = h("div", { class: "rp-chips", role: "tablist", "aria-label": "Dates" });
  const body = h("div", { class: "rp-body", "aria-live": "polite" }, skeleton());

  const params = () => new URLSearchParams({ from, to, ...(q ? { q } : {}), ...(kind ? { kind } : {}), ...(everyone ? { everyone: "1" } : {}) });
  const drawChips = () => chips.replaceChildren(...P.map(([id, label, f, t]) => {
    const b = h("button", { type: "button", role: "tab", class: "rp-chip" + (preset === id ? " on" : ""), "aria-selected": String(preset === id) }, label);
    b.addEventListener("click", () => { preset = id; from = f; to = t; fromIn.value = f; toIn.value = t; drawChips(); load(); });
    return b;
  }), h("span", { class: "rp-chip ghost" + (preset === "custom" ? " on" : "") }, "Custom"));

  async function load() {
    const my = ++gen;
    csv.href = `/api/admin/reports/usage.csv?${params()}`;
    body.classList.add("loading");
    try {
      const qs = params();
      const [d, o] = await Promise.all([
        api.get(`/api/admin/reports/usage?${qs}`),
        api.get(`/api/admin/reports/analytics?${new URLSearchParams({ from, to })}`).catch(() => null),
      ]);
      if (my !== gen) return; data = d; ops = o; draw();
    }
    catch (e) { if (my === gen) body.replaceChildren(h("p", { class: "notice" }, e.message)); }
    finally { if (my === gen) body.classList.remove("loading"); }
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(load, 300); };
  for (const [el, set] of [[fromIn, (v) => (from = v)], [toIn, (v) => (to = v)]]) el.addEventListener("change", () => { if (!el.value) return; set(el.value); preset = "custom"; drawChips(); load(); });
  search.addEventListener("input", () => { q = search.value.trim(); later(); });
  kindSel.addEventListener("change", () => { kind = kindSel.value; load(); });
  all.addEventListener("change", () => { everyone = all.checked; load(); });

  function draw() {
    const t = data.totals;
    const tiles = h("div", { class: "rp-tiles" },
      tile("Estimated cost", naira(t.ngn), t.usd ? `US$${t.usd.toFixed(2)}` : ""),
      tile("People using AI", num(t.people), t.people ? `${naira(t.avgNgn)} each on average` : ""),
      tile("AI tasks", num(t.calls), t.failed ? `${num(t.failed)} failed` : "none failed"),
      tile("Top task", data.byTask[0] ? task(data.byTask[0].task) : "—", data.byTask[0] ? naira(data.byTask[0].ngn) : ""));
    const unpriced = t.unpriced ? h("p", { class: "notice small" }, icon("shield"), ` ${num(t.unpriced)} calls used a model with no price, so they count as ₦0. Set its price in Administration → Research (custom model price) or Keys & services.`) : null;
    const max = Math.max(1, ...data.byTask.map((b) => b.ngn || 0));
    const tasks = data.byTask.length ? h("section", { class: "card rp-tasks" }, h("h3", null, "What the money went on"),
      h("ol", { class: "rp-bars" }, data.byTask.slice(0, 8).map((b) => h("li", null,
        h("div", { class: "rp-bar-top" }, h("span", null, task(b.task), h("small", null, ` · ${areaOf(b.task) || ""}`)), h("b", null, naira(b.ngn))),
        h("div", { class: "rp-bar" }, h("i", { style: { width: `${Math.max(2, Math.round((b.ngn / max) * 100))}%` } })),
        h("small", { class: "muted" }, `${num(b.calls)} tasks · ${num(b.people)} ${b.people === 1 ? "person" : "people"}`))))) : null;
    const opsBlock = ops ? h("section", { class: "card" }, h("h3", null, "Operations snapshot"),
      h("div", { class: "rp-tiles" },
        tile("Active projects", num(ops.projects.total), `${num(ops.projects.files)} files · ${num(Math.round((ops.projects.bytes || 0) / 1024))} KB`),
        tile("Work tasks", num(ops.work.tasks), ops.work.routes?.failed ? `${num(ops.work.routes.failed)} failed route results` : `${num(ops.work.routes?.total || 0)} route results`),
        tile("PHP projects", num(ops.php.projectsWithPhp), `${num(ops.php.aiCalls)} coding AI calls`),
        tile("Credit balance", naira(ops.observability.credits.balanceNgn), `${num(ops.observability.credits.activeHolds)} holds · ${naira(ops.observability.credits.heldNgn)} held`)),
      h("p", { class: "small muted" }, `Confirmed provider payments recorded in range: ${naira(ops.costs.confirmed.paidNgn)} across ${num(ops.costs.confirmed.payments)} payment(s) (estimated for those periods ${naira(ops.costs.confirmed.estimatedNgn)}). Library: ${num(ops.projects.library?.files)} files (${num(ops.projects.library?.extractionFailed)} extraction failures, ${num(ops.projects.library?.needsAi)} awaiting AI reading). Workflows: ${num(ops.observability.workflows?.total)} runs (${num(ops.observability.workflows?.failed)} failed, ${num(ops.observability.workflows?.waitingApproval)} waiting approval) · agent runs: ${num(ops.observability.agentRuns?.total)}. Upload failures: ${num(ops.projects.uploadFailures)} · download failures: ${num(ops.projects.downloadFailures)} · denied project access: ${num(ops.observability.security.deniedProjectAccess)} · provider errors: ${num(ops.ai.failed)}.`)) : null;
    const people = data.users.length
      ? h("ul", { class: "rp-people" }, data.users.map(personCard))
      : h("p", { class: "muted center" }, q || kind ? "Nobody matches these filters." : "Nobody used the AI on these dates.");
    body.replaceChildren(h("p", { class: "small muted rp-range" }, `${day(data.range.from)} – ${day(data.range.to)}`), tiles, unpriced, tasks, ...(opsBlock ? [opsBlock] : []),
      h("div", { class: "rp-list-head" }, h("h3", null, `People (${num(data.users.length)})`), h("small", { class: "muted" }, "Highest cost first")), people);
  }
  const tile = (label, value, sub) => h("div", { class: "rp-tile" }, h("small", null, label), h("b", null, value), sub ? h("span", null, sub) : null);
  function personCard(u) {
    const top = u.tasks.slice(0, 3).map((t) => task(t.task)).join(" · ");
    const b = h("button", { type: "button", class: "rp-person" },
      h("span", { class: "rp-av", "aria-hidden": "true" }, (u.name || "?").trim().charAt(0).toUpperCase()),
      h("span", { class: "rp-who" }, h("b", null, u.name, u.role === "admin" ? h("span", { class: "pill" }, "Admin") : null, u.suspended ? h("span", { class: "pill" }, "Paused") : null),
        h("small", null, [u.email, KIND_NAME[u.kind] || u.kind, u.plan].filter(Boolean).join(" · ")),
        h("small", { class: "rp-top" }, u.calls ? `${num(u.calls)} tasks${u.failed ? ` (${u.failed} failed)` : ""} · ${top}` : "No AI use in these dates")),
      h("span", { class: "rp-cost" }, h("b", null, naira(u.ngn)), h("small", null, `${tok(u.input + u.output)} tokens`)));
    if (u.id) b.addEventListener("click", () => person(u));
    else b.disabled = true;
    return h("li", null, b);
  }
  async function person(u) {
    sheet(u.name, (close) => {
      const box = h("div", { class: "stack rp-sheet" }, skeleton());
      api.get(`/api/admin/reports/usage/user/${encodeURIComponent(u.id)}?${new URLSearchParams({ from, to })}`).then((d) => {
        const maxDay = Math.max(1, ...d.daily.map((x) => x.ngn));
        box.replaceChildren(
          h("p", { class: "small muted" }, [d.user.email, KIND_NAME[d.user.kind] || d.user.kind, d.user.plan && `plan ${d.user.plan}`, `joined ${when(d.user.joined)}`, `last seen ${when(d.user.lastSeen)}`].filter(Boolean).join(" · ")),
          h("div", { class: "rp-tiles" }, tile("Cost", naira(d.totals.ngn), `US$${d.totals.usd.toFixed(3)}`), tile("Tasks", num(d.totals.calls), d.totals.failed ? `${d.totals.failed} failed` : ""), tile("Tokens", tok(d.totals.input + d.totals.output), `${tok(d.totals.input)} in · ${tok(d.totals.output)} out`)),
          d.daily.length > 1 ? h("div", { class: "rp-spark", role: "img", "aria-label": "Cost per day" }, d.daily.map((x) => h("i", { title: `${day(x.day)}: ${naira(x.ngn)}, ${x.calls} tasks`, style: { height: `${Math.max(4, Math.round((x.ngn / maxDay) * 100))}%` } }))) : null,
          h("h4", null, "By task"),
          h("table", { class: "table rp-table" }, h("tr", null, h("th", null, "Task"), h("th", null, "Tasks"), h("th", null, "Cost")),
            d.tasks.map((t) => h("tr", null, h("td", null, task(t.task)), h("td", null, num(t.calls)), h("td", null, naira(t.ngn))))),
          d.models.length ? h("p", { class: "tiny muted" }, `Models: ${d.models.join(", ")}`) : null,
          h("h4", null, "Most recent"),
          h("ul", { class: "rp-recent" }, d.recent.map((c) => h("li", { class: c.ok ? "" : "bad" }, h("span", null, task(c.task), h("small", null, `${when(c.at)} · ${tok(c.input + c.output)} tokens`)), h("b", null, c.ok ? naira(c.ngn) : "failed"), c.error ? h("small", { class: "rp-err" }, c.error) : null))),
          h("div", { class: "row wrap", style: { gap: "8px" } },
            h("a", { class: "btn soft small", href: `/admin/learners?learner=${encodeURIComponent(u.id)}`, "data-link": "", onclick: () => close() }, icon("user"), "Manage account"),
            h("button", { type: "button", class: "btn small", onclick: () => exportReport("person", d, `Usage, cost & activity: ${d.user.name || "account"}`) }, icon("file"), "Their report"),
            h("a", { class: "btn ghost small", href: `/api/admin/reports/usage.csv?${new URLSearchParams({ from, to, q: d.user.email || "" })}`, download: "" }, icon("download"), "Their CSV")));
      }).catch((e) => { box.replaceChildren(h("p", { class: "notice" }, e.message)); toast(e.message); });
      return box;
    }, { cls: "rp-sheet-wrap" });
  }

  async function exportReport(kindOf, d, title) {
    const [{ docOut }, R] = await Promise.all([import("../chat/docOut.js"), import("../reportPdf.js")]);
    const safe = (x) => String(x).replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80);
    docOut({ title, formats: [
      { id: "pdf", label: "PDF", sub: kindOf === "person" ? "Their photo, cost and activity tiles, charts and every task" : "Totals, top tasks and everyone with their photo", plain: true,
        make: async () => ({ blob: await R.pagesToPdf(kindOf === "person" ? await R.personReport(d) : await R.overallReport(d, { filters: filterText() }), title), name: `${safe(title)}.pdf` }) },
      { id: "docx", label: "Word", sub: "The same figures as tables, editable", plain: true, make: async () => ({ blob: (await R.reportDocx(kindOf, d, { filters: filterText() })).blob, name: `${safe(title)}.docx` }) },
    ] });
  }

  drawChips();
  main.replaceChildren(
    h("header", { class: "rp-head" }, h("div", null, h("h2", { class: "page-title" }, "Usage & cost"), h("p", { class: "muted small" }, "What each person did with the AI and what it cost. Estimates from token counts; your provider's bill is the final word.")), h("div", { class: "row wrap", style: { gap: "8px" } }, reportBtn, csv)),
    h("div", { class: "rp-filters card flat" }, chips,
      h("div", { class: "rp-row" }, h("label", { class: "field" }, h("span", null, "From"), fromIn), h("label", { class: "field" }, h("span", null, "To"), toIn), h("label", { class: "field" }, h("span", null, "Accounts"), kindSel)),
      h("div", { class: "rp-row" }, search, h("label", { class: "rp-check" }, all, " Include people with no AI use"))),
    body);
  load();
}
