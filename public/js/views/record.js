// The study record: a branded report of study activity with the learner's picture, hours, lessons and
// questions, a chart of study time, a line for each course and the day-by-day log. It is laid out as a
// sheet of paper on screen so that what you see is what prints; "Save as PDF" uses the browser's own
// print window, and the day-by-day log can also be downloaded as a spreadsheet.
import { api } from "../api.js";
import { columns, fmtMinutes, minutesCeil } from "../charts.js";
import { go, state } from "../main.js";
import { avatar, brandMark, h, icon, plural, productOf } from "../ui.js";

const PERIODS = [[30, "30 days"], [90, "90 days"], [180, "6 months"], [365, "12 months"]];
const at = (d) => new Date(String(d).length === 10 ? d + "T12:00" : d);
const fmtDate = (d) => at(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const fmtShort = (d) => at(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }); // the year follows in its own span; narrow screens leave it out
const hours = (m) => (m / 60).toFixed(1).replace(/\.0$/, "");
const cssText = (s) => String(s).replace(/[\\"\n\r]/g, " ");

/**
 * A printed page carries the app's name and the reference in its bottom margin (the page number is in the
 * style sheet). The rule is built as a style-sheet object because the site's security policy, rightly,
 * refuses style text added to the page; a browser without that feature simply prints without the line.
 */
let pageSheet = null;
function pageMargins(app, reference) {
  try {
    pageSheet ??= new CSSStyleSheet();
    pageSheet.replaceSync(`@page report { @bottom-left { content: "${cssText(app)} · Study record ${cssText(reference)}"; } }`);
    if (!document.adoptedStyleSheets.includes(pageSheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, pageSheet];
  } catch { /* older browsers: no margin line */ }
}

/** Print with a file name worth keeping: browsers offer the page title when saving as PDF. */
function printReport(r) {
  const was = document.title;
  document.title = `Study record - ${r.learner.name} - ${r.from} to ${r.to}`;
  const back = () => { document.title = was; removeEventListener("afterprint", back); };
  addEventListener("afterprint", back);
  window.print();
}

const tile = (label, value, note) => h("div", { class: "rp-tile" }, h("span", null, label), h("b", null, value), note ? h("small", null, note) : null);
const meta = (label, value) => h("div", null, h("dt", null, label), h("dd", null, value));
const num = (v) => h("td", { class: "n" }, v || "–");
// A number column's heading; `short` is what a narrow screen shows instead (paper always gets the full name).
const th = (label, short) => h("th", { class: "n", scope: "col", ...(short ? { "data-short": short, "aria-label": label } : {}) }, label);

export async function record({ main, setTitle, query }) {
  const days = PERIODS.some(([v]) => v === Number(query.get("days"))) ? Number(query.get("days")) : 90;
  setTitle("Study record", "/progress");
  const r = await api.get(`/api/record?days=${days}`);
  const who = r.learner;
  const pro = who.professional;
  const app = state.config.appName;
  const t = r.totals;
  pageMargins(app, r.reference);

  const range = h("div", { class: "seg", role: "radiogroup", "aria-label": "Period" }, PERIODS.map(([v, l]) => {
    const b = h("button", { type: "button", class: v === days ? "on" : "", role: "radio", "aria-checked": String(v === days) }, l);
    b.addEventListener("click", () => go(`/record?days=${v}`, { replace: true }));
    return b;
  }));
  // Filters and actions sit in one row above the report they change; none of it prints.
  const tools = h("div", { class: "rp-tools no-print" }, range,
    h("div", { class: "rp-actions" },
      h("button", { class: "btn small", type: "button", onclick: () => printReport(r) }, icon("download"), "Save as PDF or print"),
      h("a", { class: "btn soft small", href: `/api/record.csv?days=${days}`, download: "" }, icon("paper"), "Spreadsheet (CSV)")));

  const head = h("header", { class: "rp-head" },
    h("div", { class: "rp-brand" }, brandMark("rp-mark"), h("b", null, app)),
    h("div", { class: "rp-doc" }, h("b", null, pro ? "Study record · CPD log" : "Study record"), h("span", null, `${fmtDate(r.from)} to ${fmtDate(r.to)}`)));

  const learner = h("section", { class: "rp-who" },
    avatar({ name: who.name, avatarUrl: who.avatarUrl }, 92),
    h("div", { class: "rp-name" },
      h("small", null, "Prepared for"),
      h("h1", null, who.name),
      who.lines.length ? h("p", null, who.lines.join(" · ")) : null,
      h("p", { class: "rp-mail" }, who.email)),
    h("dl", { class: "rp-meta" },
      meta("Reference", r.reference),
      meta("Period", `Last ${PERIODS.find(([v]) => v === days)[1]}`),
      meta("Issued", fmtDate(r.issuedAt)),
      meta("Joined", fmtDate(who.since))));

  const tiles = h("section", { class: "rp-tiles" },
    tile("Study time", fmtMinutes(t.minutes), t.minutes >= 60 ? `${hours(t.minutes)} hours` : null),
    tile("Active days", String(t.activeDays), null),
    tile("Lessons completed", String(t.lessons)),
    tile("Questions answered", String(t.questions)),
    tile("Marks earned", r.accuracy == null ? "–" : r.accuracy + "%", r.accuracy == null ? "No questions yet" : "of the marks available"),
    tile("Flashcards reviewed", String(t.cards)));

  const byMonth = r.seriesBy === "month";
  const chart = t.minutes ? h("section", { class: "rp-sec rp-chart" + (r.series.length > 7 ? " many" : "") },
    columns(byMonth ? "Study time by month" : "Study time by week", byMonth ? "Minutes of active study in each calendar month" : "Minutes of active study in each week, Monday to Sunday",
      r.series.map((s) => ({ label: s.label, long: s.long, value: s.minutes })), { fmt: fmtMinutes, unit: "Study time", ceil: minutesCeil, period: byMonth ? "Month" : "Week" })) : null;

  const courses = r.courses.length ? h("section", { class: "rp-sec" },
    h("h2", null, "By course"),
    h("div", { class: "rp-scroll" }, h("table", { class: "rp-table" },
      h("thead", null, h("tr", null, h("th", null, "Course"), th("Lessons in period", "Lessons"), th("Course completed", "Done"), th("Questions"), th("Marks earned", "Marks"))),
      h("tbody", null, r.courses.map((c) => h("tr", null,
        h("td", null, c.title), num(c.lessons),
        h("td", { class: "n" }, c.lessonsTotal ? `${c.lessonsEver} of ${c.lessonsTotal}` : "–"),
        num(c.questions), h("td", { class: "n" }, c.accuracy == null ? "–" : c.accuracy + "%"))))))) : null;

  const log = r.days.length
    ? h("section", { class: "rp-sec" },
        h("h2", null, "Day by day"),
        h("div", { class: "rp-scroll" }, h("table", { class: "rp-table rp-log" },
          h("thead", null, h("tr", null, h("th", null, "Date"), th("Study time", "Time"), th("Lessons"), th("Questions"), th("Flashcards", "Cards"), h("th", { class: "rp-wrap" }, "Courses"))),
          h("tbody", null, r.days.map((d) => h("tr", null, h("td", null, fmtShort(d.day), h("span", { class: "rp-yr" }, " " + d.day.slice(0, 4))), h("td", { class: "n" }, fmtMinutes(d.minutes)), num(d.lessons), num(d.questions), num(d.cards), h("td", { class: "rp-wrap" }, d.courses.join(", ") || "–")))),
          h("tfoot", null, h("tr", null, h("th", null, "Total"), h("th", { class: "n" }, fmtMinutes(t.minutes)), h("th", { class: "n" }, t.lessons), h("th", { class: "n" }, t.questions), h("th", { class: "n" }, t.cards), h("th", { class: "rp-wrap" }, plural(t.activeDays, "active day")))))))
    : h("section", { class: "rp-sec rp-empty" }, icon("paper"), h("h2", null, "Nothing recorded in this period"), h("p", null, "Study a lesson or answer some questions and it appears here."));

  // Somewhere to sign, for when the record goes to an employer, a sponsor or a professional body.
  const sign = r.days.length ? h("section", { class: "rp-sec rp-sign" },
    h("p", null, "I confirm that this is a true record of my own study."),
    h("div", { class: "rp-lines" },
      h("div", null, h("i"), h("span", null, who.name)),
      h("div", null, h("i"), h("span", null, "Date")),
      pro ? h("div", null, h("i"), h("span", null, "Seen by (employer or supervisor)")) : null)) : null;

  const foot = h("footer", { class: "rp-foot" },
    h("div", { class: "rp-foot-brand" }, brandMark("rp-mark small"), h("div", null, h("b", null, app), h("span", null, r.site || ""), productOf(r.company || state.config.company, { cls: "rp-by" }))),
    h("p", null, `Study time is active time in lessons, questions and flashcards, with breaks of more than six minutes left out. This is a record of activity in ${app}; it is not a certificate or a qualification.`));

  main.className = "main wide record";
  main.replaceChildren(
    h("h2", { class: "page-title no-print" }, pro ? "Study record (CPD log)" : "Study record"),
    tools,
    h("article", { class: "report", "aria-label": "Study record" }, head, learner, tiles, chart, courses, log, sign, foot),
    h("p", { class: "tiny muted no-print rp-hint" }, "To keep a copy, press Save as PDF or print and choose “Save as PDF” as the printer. On a phone, choose Share or Save in the print window."));
}
