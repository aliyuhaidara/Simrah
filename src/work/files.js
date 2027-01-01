// v2.59.1 Simrah Work: files. A Work task can build a real Excel workbook, Word document or PowerPoint deck. The server
// makes a plain description of the file (an "artifact"), and the phone turns it into a Simrah Docs file with the same
// code the rest of the app uses, so it opens in Sheets, Writer or Slides and downloads as .xlsx, .docx or .pptx.
//
//   artifact = { kind: "sheet",  title, sheets: [{ name, cells, fmt, widths, rows, cols }] }
//            | { kind: "doc",    title, markdown }
//            | { kind: "deck",   title, slides: [{ title, points: [], notes }] }
//
// Sheets built here use only what Simrah Sheets can calculate (SUM, SUMIF, COUNTIF, IF, ROUND, TEXT, RANK …), so every
// total works the moment the file opens. The templates below need no AI at all.
import { clip } from "./util.js";
import { COLS, S, Sheet, ref, sheetFromRows } from "../../public/js/docs/sheetmake.js"; // v3.4 shared with the phone
export { sheetFromRows };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** What a request to make a file looks like: "develop a finance workbook for X in Excel", "make a 6 slide deck on …". */
const MAKE = /\b(create|make|build|develop|prepare|generate|design|set up|setup|put together|produce|compile|draft|write|give me|i need|i want|can you do)\b/i;
export function fileKind(text) {
  const t = String(text || "").toLowerCase();
  if (!MAKE.test(t)) return null;
  if (/\b(slides?|presentation|powerpoint|pptx?|slide deck|deck)\b/.test(t)) return "deck";
  if (/\b(excel|spreadsheet|workbook|xlsx|google sheets?|sheet)\b/.test(t)) return "sheet";
  if (/\b(word (?:document|doc|file)|docx|in word|as a word|ms word)\b/.test(t)) return "doc";
  return null;
}

/** A register: title, headers, and rows of input (some columns calculated). opts: money[], percent[], date[], calc{col: (r) => formula}, totals[], sample[][] */
function register(name, title, headers, { rows = 60, widths = [], money = [], percent = [], date = [], calc = {}, totals = [], sample = [], sub = "", cur = "money", first = 4 } = {}) {
  const s = new Sheet(name, widths.length ? widths : headers.map((h) => Math.max(90, 24 + String(h).length * 9)));
  s.put(0, 1, title, S.title); if (sub) s.put(0, 2, sub, S.sub);
  headers.forEach((hd, c) => s.put(c, 3, hd, S.head));
  const last = first + rows - 1;
  for (let r = first; r <= last; r++) {
    headers.forEach((_, c) => {
      const f = {}; if (money.includes(c)) f.f = cur; if (percent.includes(c)) f.f = "percent"; if (date.includes(c)) f.f = "date"; if (!calc[c]) Object.assign(f, S.input);
      if (calc[c]) s.put(c, r, calc[c](r), f); else if (sample[r - first]?.[c] !== undefined) s.put(c, r, sample[r - first][c], f); else s.style(c, r, f);
    });
  }
  if (totals.length) { s.put(0, 2, sub || "", S.sub); const tr = 2; totals.forEach((c) => s.put(c, tr, `=SUM(${ref(c, first)}:${ref(c, last)})`, { ...S.total, ...(money.includes(c) ? { f: cur } : {}) })); }
  s.last = last; s.first = first;
  return s;
}

/* ---------- the templates ---------- */
const money = (cur) => (cur === "usd" ? "number2" : "money");
export const TEMPLATES = {
  finance(co, o) {
    const cur = money(o.cur), year = o.year;
    const settings = new Sheet("Settings", [220, 220]);
    settings.put(0, 1, "Settings", S.title);
    [["Business name", co], ["Currency", o.cur === "usd" ? "$" : "₦"], ["VAT rate", 0.075], ["Financial year", year], ["Opening cash balance", 0]].forEach(([k, v], i) => settings.put(0, 3 + i, k, S.label).put(1, 3 + i, v, { ...S.input, ...(k === "VAT rate" ? { f: "percent" } : k === "Opening cash balance" ? { f: cur } : {}) }));
    settings.put(0, 9, "Change the yellow cells; the whole workbook follows them.", S.note);

    const income = register("Income", "Income register", ["Date", "Month", "Invoice no.", "Client", "Service / item", "Amount (before VAT)", "VAT", "Total", "Status"],
      { rows: 200, money: [5, 6, 7], date: [0], widths: [100, 70, 110, 190, 220, 150, 110, 130, 100], cur, totals: [5, 6, 7], sub: "Enter the date; the month fills in. Type Paid or Unpaid.",
        calc: { 1: (r) => `=IF(A${r}="","",TEXT(A${r},"mmm"))`, 6: (r) => `=IF(F${r}="","",ROUND(F${r}*Settings!$B$5,2))`, 7: (r) => `=IF(F${r}="","",F${r}+ROUND(F${r}*Settings!$B$5,2))` } });
    income.put(4, 2, "Totals", S.total);
    const expenses = register("Expenses", "Expense register", ["Date", "Month", "Category", "Paid to", "Description", "Amount", "Paid by"],
      { rows: 200, money: [5], date: [0], widths: [100, 70, 190, 190, 240, 130, 130], cur, totals: [5], sub: "Pick a category from the Budget sheet so the budget can add it up.",
        calc: { 1: (r) => `=IF(A${r}="","",TEXT(A${r},"mmm"))` } });
    expenses.put(4, 2, "Total", S.total);
    const I = (c) => `Income!$${c}$4:$${c}$203`, X = (c) => `Expenses!$${c}$4:$${c}$203`;
    const pl = new Sheet("Monthly P&L", [100, 140, 140, 140, 110, 140]);
    pl.put(0, 1, "Monthly profit and loss", S.title);
    ["Month", "Revenue", "Expenses", "Net profit", "Margin", "VAT collected"].forEach((hd, c) => pl.put(c, 3, hd, S.head));
    MONTHS.forEach((m, i) => { const r = 4 + i; pl.put(0, r, m, S.label).put(1, r, `=SUMIF(${I("B")},A${r},${I("F")})`, { f: cur }).put(2, r, `=SUMIF(${X("B")},A${r},${X("F")})`, { f: cur }).put(3, r, `=B${r}-C${r}`, { f: cur }).put(4, r, `=IF(B${r}=0,0,D${r}/B${r})`, { f: "percent" }).put(5, r, `=SUMIF(${I("B")},A${r},${I("G")})`, { f: cur }); });
    pl.put(0, 16, "Year", S.total).put(1, 16, "=SUM(B4:B15)", { ...S.total, f: cur }).put(2, 16, "=SUM(C4:C15)", { ...S.total, f: cur }).put(3, 16, "=SUM(D4:D15)", { ...S.total, f: cur }).put(4, 16, "=IF(B16=0,0,D16/B16)", { ...S.total, f: "percent" }).put(5, 16, "=SUM(F4:F15)", { ...S.total, f: cur });
    const cats = ["Salaries and wages", "Rent and utilities", "Internet and hosting", "Software and licences", "Equipment and repairs", "Marketing", "Transport", "Professional fees", "Taxes and levies", "Other"];
    const budget = new Sheet("Budget", [220, 150, 150, 150, 110, 150]);
    budget.put(0, 1, "Budget against actual", S.title).put(0, 2, "Type the monthly budget in the yellow cells. Use these exact names as the Category in Expenses.", S.sub);
    ["Category", "Monthly budget", "Yearly budget", "Spent this year", "Status", "Left"].forEach((hd, c) => budget.put(c, 3, hd, S.head));
    cats.forEach((c, i) => { const r = 4 + i; budget.put(0, r, c, S.label).put(1, r, undefined, { ...S.input, f: cur }).put(2, r, `=B${r}*12`, { f: cur }).put(3, r, `=SUMIF(${X("C")},A${r},${X("F")})`, { f: cur }).put(4, r, `=IF(C${r}=0,"",IF(D${r}>C${r},"Over","OK"))`).put(5, r, `=C${r}-D${r}`, { f: cur }); });
    budget.put(0, 14, "Total", S.total).put(1, 14, "=SUM(B4:B13)", { ...S.total, f: cur }).put(2, 14, "=SUM(C4:C13)", { ...S.total, f: cur }).put(3, 14, "=SUM(D4:D13)", { ...S.total, f: cur }).put(5, 14, "=SUM(F4:F13)", { ...S.total, f: cur });
    const dash = new Sheet("Dashboard", [260, 200, 40, 360]);
    dash.put(0, 1, `${co}`, S.title).put(0, 2, "Finance workbook", S.sub);
    const kpi = [["Total revenue", "='Monthly P&L'!B16", cur], ["Total expenses", "='Monthly P&L'!C16", cur], ["Net profit", "='Monthly P&L'!D16", cur], ["Profit margin", "='Monthly P&L'!E16", "percent"],
      ["VAT collected", "=Income!G2", cur], ["Unpaid invoices (with VAT)", '=SUMIF(Income!$I$4:$I$203,"Unpaid",Income!$H$4:$H$203)', cur],
      ["Cash position", `=Settings!B7+SUMIF(Income!$I$4:$I$203,"Paid",Income!$H$4:$H$203)-Expenses!F2`, cur], ["Budget lines over budget", '=COUNTIF(Budget!$E$4:$E$13,"Over")', null]];
    kpi.forEach(([k, f, fm], i) => dash.put(0, 4 + i, k, S.label).put(1, 4 + i, f, { ...S.kpi, ...(fm ? { f: fm } : {}) }));
    dash.put(3, 4, "How to use this workbook", S.label);
    ["1. Settings: check the business name, VAT rate and opening cash.", "2. Income: one row for every invoice or sale. Type Paid or Unpaid.", "3. Expenses: one row for every payment, with its category.", "4. Budget: type what you plan to spend each month.", "5. Monthly P&L and this Dashboard work themselves out."].forEach((t, i) => dash.put(3, 5 + i, t, S.note));
    return { title: `${co} Finance Workbook`, sheets: [dash, income, expenses, pl, budget, settings] };
  },

  budget(co, o) {
    const cur = money(o.cur), s = new Sheet("Budget", [240, 150, 150, 150]);
    s.put(0, 1, co ? `${co} budget` : "Monthly budget", S.title).put(0, 2, "Type in the yellow cells. Totals and what is left work themselves out.", S.sub);
    ["Income", "Planned", "Actual", "Difference"].forEach((hd, c) => s.put(c, 4, hd, S.head));
    ["Salary", "Business income", "Allowances and gifts", "Other income"].forEach((n, i) => { const r = 5 + i; s.put(0, r, n, S.label).put(1, r, undefined, { ...S.input, f: cur }).put(2, r, undefined, { ...S.input, f: cur }).put(3, r, `=C${r}-B${r}`, { f: cur }); });
    s.put(0, 9, "Total income", S.total).put(1, 9, "=SUM(B5:B8)", { ...S.total, f: cur }).put(2, 9, "=SUM(C5:C8)", { ...S.total, f: cur }).put(3, 9, "=C9-B9", { ...S.total, f: cur });
    ["Spending", "Planned", "Actual", "Difference"].forEach((hd, c) => s.put(c, 11, hd, S.head));
    const ex = ["Rent", "Food", "Transport", "Airtime and data", "Electricity and water", "School fees", "Health", "Savings", "Giving and family", "Other"];
    ex.forEach((n, i) => { const r = 12 + i; s.put(0, r, n, S.label).put(1, r, undefined, { ...S.input, f: cur }).put(2, r, undefined, { ...S.input, f: cur }).put(3, r, `=B${r}-C${r}`, { f: cur }); });
    const e = 12 + ex.length; // total spending row
    s.put(0, e, "Total spending", S.total).put(1, e, `=SUM(B12:B${e - 1})`, { ...S.total, f: cur }).put(2, e, `=SUM(C12:C${e - 1})`, { ...S.total, f: cur }).put(3, e, `=B${e}-C${e}`, { ...S.total, f: cur });
    s.put(0, e + 2, "Left over", S.kpi).put(1, e + 2, `=B9-B${e}`, { ...S.kpi, f: cur }).put(2, e + 2, `=C9-C${e}`, { ...S.kpi, f: cur });
    return { title: co ? `${co} Budget` : "Monthly Budget", sheets: [s] };
  },

  invoice(co, o) {
    const cur = money(o.cur), s = new Sheet("Invoice", [60, 300, 90, 140, 150]);
    s.put(0, 1, co || "Your business name", S.title).put(0, 2, "Invoice", { b: 1, sz: 14 });
    [["Invoice no.", ""], ["Date", ""], ["Bill to", ""], ["Address", ""]].forEach(([k, v], i) => s.put(0, 4 + i, k, S.label).put(2, 4 + i, v, S.input));
    ["#", "Description", "Qty", "Unit price", "Amount"].forEach((hd, c) => s.put(c, 9, hd, S.head));
    for (let i = 0; i < 12; i++) { const r = 10 + i; s.put(0, r, i + 1).put(1, r, undefined, S.input).put(2, r, undefined, S.input).put(3, r, undefined, { ...S.input, f: cur }).put(4, r, `=IF(C${r}="","",C${r}*D${r})`, { f: cur }); }
    s.put(3, 23, "Subtotal", S.label).put(4, 23, "=SUM(E10:E21)", { f: cur }).put(3, 24, "VAT rate", S.label).put(4, 24, 0.075, { ...S.input, f: "percent" }).put(3, 25, "VAT", S.label).put(4, 25, "=ROUND(E23*E24,2)", { f: cur }).put(3, 26, "Total due", S.total).put(4, 26, "=E23+E25", { ...S.total, f: cur });
    s.put(1, 28, "Payment details", S.label); ["Bank", "Account name", "Account number"].forEach((k, i) => s.put(1, 29 + i, k, S.note).put(2, 29 + i, "", S.input));
    return { title: co ? `${co} Invoice` : "Invoice", sheets: [s] };
  },

  expenses(co, o) { const cur = money(o.cur); const s = register("Expenses", co ? `${co} expenses` : "Expense tracker", ["Date", "Category", "Paid to", "Description", "Amount", "Paid by"], { rows: 200, money: [4], date: [0], totals: [4], cur, widths: [100, 170, 180, 240, 130, 130] }); s.put(3, 2, "Total", S.total); return { title: co ? `${co} Expenses` : "Expense Tracker", sheets: [s] }; },

  sales(co, o) { const cur = money(o.cur); const s = register("Sales", co ? `${co} sales record` : "Sales record", ["Date", "Item", "Qty", "Unit price", "Amount", "Customer", "Paid?"], { rows: 200, money: [3, 4], date: [0], totals: [2, 4], cur, widths: [100, 200, 70, 130, 140, 170, 90], calc: { 4: (r) => `=IF(C${r}="","",C${r}*D${r})` } }); s.put(1, 2, "Total", S.total); return { title: co ? `${co} Sales Record` : "Sales Record", sheets: [s] }; },

  inventory(co, o) {
    const cur = money(o.cur);
    const s = register("Stock", co ? `${co} stock` : "Stock control", ["Item", "Unit", "Opening", "Received", "Sold / used", "In stock", "Reorder at", "Status", "Cost price", "Stock value"], { rows: 150, money: [8, 9], cur, widths: [200, 80, 90, 90, 100, 90, 100, 110, 120, 140], totals: [9],
      calc: { 5: (r) => `=IF(A${r}="","",C${r}+D${r}-E${r})`, 7: (r) => `=IF(A${r}="","",IF(F${r}<=G${r},"Reorder","OK"))`, 9: (r) => `=IF(A${r}="","",F${r}*I${r})` } });
    s.put(8, 2, "Stock value", S.total);
    return { title: co ? `${co} Stock Control` : "Stock Control", sheets: [s] };
  },

  loan(co, o) {
    const cur = money(o.cur), s = new Sheet("Loan", [80, 150, 130, 130, 130, 150]);
    s.put(0, 1, "Loan schedule", S.title).put(0, 2, "Change the yellow cells. The schedule fills in for up to 120 months.", S.sub);
    s.put(0, 3, "Loan amount", S.label).put(1, 3, o.amount || 500000, { ...S.input, f: cur }).put(0, 4, "Yearly interest rate", S.label).put(1, 4, (o.rate ?? 10) / 100, { ...S.input, f: "percent" }).put(0, 5, "Months", S.label).put(1, 5, o.months || 12, S.input);
    s.put(0, 6, "Monthly payment", S.total).put(1, 6, "=IF(B5=0,0,IF(B4=0,ROUND(B3/B5,2),ROUND(B3*(B4/12)/(1-(1+B4/12)^(0-B5)),2)))", { ...S.total, f: cur }).put(3, 3, "Total paid", S.label).put(4, 3, "=B6*B5", { f: cur }).put(3, 4, "Total interest", S.label).put(4, 4, "=E3-B3", { f: cur });
    ["No.", "Opening balance", "Interest", "Payment", "Principal", "Closing balance"].forEach((hd, c) => s.put(c, 8, hd, S.head));
    for (let i = 0; i < 120; i++) {
      const r = 9 + i;
      s.put(0, r, i === 0 ? "=IF(B5<1,\"\",1)" : `=IF(A${r - 1}="","",IF(A${r - 1}>=$B$5,"",A${r - 1}+1))`)
        .put(1, r, i === 0 ? `=IF(A${r}="","",$B$3)` : `=IF(A${r}="","",F${r - 1})`, { f: cur }).put(2, r, `=IF(A${r}="","",ROUND(B${r}*$B$4/12,2))`, { f: cur })
        .put(3, r, `=IF(A${r}="","",IF(A${r}=$B$5,B${r}+C${r},$B$6))`, { f: cur }).put(4, r, `=IF(A${r}="","",D${r}-C${r})`, { f: cur }).put(5, r, `=IF(A${r}="","",ROUND(B${r}-E${r},2))`, { f: cur });
    }
    return { title: "Loan Schedule", sheets: [s] };
  },

  savings(co, o) {
    const cur = money(o.cur), s = new Sheet("Savings", [90, 150, 130, 150]);
    s.put(0, 1, "Savings plan", S.title).put(0, 2, "Say what you want to reach. The monthly saving is worked out for you.", S.sub);
    s.put(0, 3, "Goal", S.label).put(1, 3, o.amount || 1000000, { ...S.input, f: cur }).put(0, 4, "Months", S.label).put(1, 4, o.months || 12, S.input).put(0, 5, "Yearly return", S.label).put(1, 5, (o.rate ?? 0) / 100, { ...S.input, f: "percent" });
    s.put(0, 6, "Save each month", S.total).put(1, 6, "=IF(B4=0,0,IF(B5=0,ROUND(B3/B4,2),ROUND(B3*(B5/12)/((1+B5/12)^B4-1),2)))", { ...S.total, f: cur });
    ["Month", "Saved", "Growth", "Balance"].forEach((hd, c) => s.put(c, 8, hd, S.head));
    for (let i = 0; i < 120; i++) { const r = 9 + i; s.put(0, r, i === 0 ? '=IF(B4<1,"",1)' : `=IF(A${r - 1}="","",IF(A${r - 1}>=$B$4,"",A${r - 1}+1))`).put(1, r, `=IF(A${r}="","",$B$6)`, { f: cur }).put(2, r, i === 0 ? `=IF(A${r}="","",0)` : `=IF(A${r}="","",ROUND(D${r - 1}*$B$5/12,2))`, { f: cur }).put(3, r, i === 0 ? `=IF(A${r}="","",B${r}+C${r})` : `=IF(A${r}="","",D${r - 1}+B${r}+C${r})`, { f: cur }); }
    return { title: "Savings Plan", sheets: [s] };
  },

  timetable(co, o) {
    const s = new Sheet("Timetable", [120, 150, 150, 150, 150, 150, 150, 150]);
    const days = o.days || ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], subj = o.subjects || [];
    s.put(0, 1, co ? `${co} timetable` : "Weekly timetable", S.title).put(0, 2, subj.length ? "Subjects were shared out across the week. Change any cell." : "Type a subject or activity in each yellow cell.", S.sub);
    s.put(0, 4, "Time", S.head); days.forEach((d, c) => s.put(c + 1, 4, d, S.head));
    const times = ["7:00 – 8:00", "8:00 – 9:00", "9:00 – 10:00", "10:00 – 11:00", "11:00 – 12:00", "12:00 – 1:00 (break)", "1:00 – 2:00", "2:00 – 3:00", "3:00 – 4:00", "4:00 – 5:00", "5:00 – 6:00", "6:00 – 7:00", "7:00 – 8:00 (evening)", "8:00 – 9:00 (evening)"];
    times.forEach((t, i) => { const r = 5 + i; s.put(0, r, t, S.label); days.forEach((_, c) => s.put(c + 1, r, subj.length && !/break/.test(t) && i < 11 ? subj[(i * days.length + c) % subj.length] : /break/.test(t) ? "Break" : undefined, S.input)); });
    return { title: co ? `${co} Timetable` : "Weekly Timetable", sheets: [s] };
  },

  gradebook(co, o) {
    const subs = o.subjects?.length ? o.subjects.slice(0, 8) : ["Mathematics", "English", "Science", "Social studies", "Civic education"], n = subs.length;
    const first = 4, rows = 50, last = first + rows - 1, totC = n + 1, avgC = n + 2, grdC = n + 3, posC = n + 4;
    const s = register("Results", co ? `${co} results` : "Class results", ["Student", ...subs, "Total", "Average", "Grade", "Position"], { rows, widths: [200, ...subs.map(() => 100), 90, 90, 80, 90], sub: "Type each score out of 100. Total, average, grade and position are worked out for you.",
      calc: { [totC]: (r) => `=IF(A${r}="","",SUM(B${r}:${COLS(n)}${r}))`, [avgC]: (r) => `=IF(A${r}="","",ROUND(AVERAGE(B${r}:${COLS(n)}${r}),1))`, [grdC]: (r) => `=IF(A${r}="","",IF(${COLS(avgC)}${r}>=70,"A",IF(${COLS(avgC)}${r}>=60,"B",IF(${COLS(avgC)}${r}>=50,"C",IF(${COLS(avgC)}${r}>=45,"D",IF(${COLS(avgC)}${r}>=40,"E","F"))))))`, [posC]: (r) => `=IF(A${r}="","",RANK(${COLS(totC)}${r},${COLS(totC)}$${first}:${COLS(totC)}$${last}))` } });
    return { title: co ? `${co} Results` : "Class Results", sheets: [s] };
  },

  attendance(co) {
    const days = Array.from({ length: 31 }, (_, i) => String(i + 1)), first = 4, rows = 50, last = first + rows - 1;
    const s = register("Register", co ? `${co} attendance` : "Attendance register", ["Name", ...days, "Present", "Absent", "Rate"], { rows, widths: [200, ...days.map(() => 36), 80, 80, 80], sub: "Type P for present and A for absent under each day.",
      percent: [34], calc: { 32: (r) => `=IF(A${r}="","",COUNTIF(B${r}:AF${r},"P"))`, 33: (r) => `=IF(A${r}="","",COUNTIF(B${r}:AF${r},"A"))`, 34: (r) => `=IF(A${r}="","",IF(AG${r}+AH${r}=0,0,AG${r}/(AG${r}+AH${r})))` } });
    s.last = last; return { title: co ? `${co} Attendance` : "Attendance Register", sheets: [s] };
  },

  payroll(co, o) {
    const cur = money(o.cur);
    const s = register("Payroll", co ? `${co} payroll` : "Payroll", ["Staff", "Position", "Basic", "Housing", "Transport", "Other allowances", "Gross pay", "Pension (8%)", "Tax (PAYE)", "Other deductions", "Net pay"], { rows: 60, money: [2, 3, 4, 5, 6, 7, 8, 9, 10], cur, totals: [2, 3, 4, 5, 6, 7, 8, 9, 10], sub: "Enter the tax from your own tax calculation in the Tax cells. Pension is 8% of basic, housing and transport.",
      widths: [190, 150, 120, 120, 120, 130, 130, 120, 120, 130, 130], calc: { 6: (r) => `=IF(A${r}="","",SUM(C${r}:F${r}))`, 7: (r) => `=IF(A${r}="","",ROUND(SUM(C${r}:E${r})*0.08,2))`, 10: (r) => `=IF(A${r}="","",G${r}-H${r}-I${r}-J${r})` } });
    s.put(1, 2, "Totals", S.total); return { title: co ? `${co} Payroll` : "Payroll", sheets: [s] };
  },

  cashflow(co, o) {
    const cur = money(o.cur), s = new Sheet("Cash flow", [150, 150, 150, 150, 150]);
    s.put(0, 1, co ? `${co} cash flow` : "Cash flow forecast", S.title).put(0, 2, "Type the money you expect in and out each month.", S.sub);
    ["Month", "Opening cash", "Money in", "Money out", "Closing cash"].forEach((hd, c) => s.put(c, 4, hd, S.head));
    MONTHS.forEach((m, i) => { const r = 5 + i; s.put(0, r, m, S.label).put(1, r, i === 0 ? 0 : `=E${r - 1}`, { f: cur, ...(i === 0 ? S.input : {}) }).put(2, r, undefined, { ...S.input, f: cur }).put(3, r, undefined, { ...S.input, f: cur }).put(4, r, `=B${r}+C${r}-D${r}`, { f: cur }); });
    s.put(0, 17, "Year", S.total).put(2, 17, "=SUM(C5:C16)", { ...S.total, f: cur }).put(3, 17, "=SUM(D5:D16)", { ...S.total, f: cur }).put(4, 17, "=E16", { ...S.total, f: cur });
    return { title: co ? `${co} Cash Flow` : "Cash Flow Forecast", sheets: [s] };
  },

  breakeven(co, o) {
    const cur = money(o.cur), s = new Sheet("Break-even", [220, 150, 150, 150, 150]);
    s.put(0, 1, "Break-even calculator", S.title).put(0, 2, "Change the yellow cells.", S.sub);
    s.put(0, 3, "Fixed costs", S.label).put(1, 3, undefined, { ...S.input, f: cur }).put(0, 4, "Selling price per unit", S.label).put(1, 4, undefined, { ...S.input, f: cur }).put(0, 5, "Cost to make one unit", S.label).put(1, 5, undefined, { ...S.input, f: cur });
    s.put(0, 7, "Profit on each unit", S.total).put(1, 7, "=B4-B5", { ...S.total, f: cur }).put(0, 8, "Units to break even", S.total).put(1, 8, '=IF(B7<=0,"n/a",ROUNDUP(B3/B7,0))', S.total).put(0, 9, "Sales to break even", S.total).put(1, 9, '=IF(B7<=0,"n/a",B8*B4)', { ...S.total, f: cur });
    ["Units sold", "Sales", "Total cost", "Profit"].forEach((hd, c) => s.put(c, 11, hd, S.head));
    for (let i = 0; i <= 20; i++) { const r = 12 + i; s.put(0, r, i === 0 ? 0 : `=A${r - 1}+IF(ISNUMBER($B$8),MAX(1,ROUNDUP($B$8/5,0)),10)`).put(1, r, `=A${r}*$B$4`, { f: cur }).put(2, r, `=$B$3+A${r}*$B$5`, { f: cur }).put(3, r, `=B${r}-C${r}`, { f: cur }); }
    return { title: "Break-even Calculator", sheets: [s] };
  },

  tracker(co) {
    const first = 4, rows = 100, last = first + rows - 1;
    const s = register("Tasks", co ? `${co} task tracker` : "Task tracker", ["Task", "Owner", "Priority", "Start", "Due", "Status", "% done", "Notes"], { rows, date: [3, 4], percent: [6], widths: [260, 140, 90, 100, 100, 120, 90, 260], sub: "Status: Not started, In progress, Done or Blocked." });
    s.put(10, 3, "Summary", S.head).put(11, 3, "", S.head);
    ["Not started", "In progress", "Done", "Blocked"].forEach((k, i) => s.put(10, 4 + i, k, S.label).put(11, 4 + i, `=COUNTIF($F$${first}:$F$${last},K${4 + i})`, S.total));
    return { title: co ? `${co} Task Tracker` : "Task Tracker", sheets: [s] };
  },
};

/** The template a request is asking for → { id, co, … } or null. Needs a "make" verb and a spreadsheet word. */
const FILEWORD = /\b(excel|spreadsheet|workbook|xlsx|sheets?|template|tracker|register|planner|calculator|schedule|timetable)\b/i;
const KINDS = [
  ["finance", /\b(finance|financial|finances|accounting|accounts|bookkeeping|book-keeping|business accounts|profit and loss|p&l)\b/i],
  ["invoice", /\binvoices?\b/i], ["payroll", /\b(payroll|salary sheet|salaries|wages)\b/i], ["loan", /\b(loan|amorti[sz]ation|repayment)\b/i], ["savings", /\bsavings?\b/i],
  ["breakeven", /\bbreak[- ]?even\b/i], ["cashflow", /\bcash[- ]?flow\b/i], ["budget", /\bbudget(?:ing)?\b/i], ["gradebook", /\b(gradebook|grade book|results?|scores?|marks?|class record|report cards?)\b/i],
  ["attendance", /\battendance\b/i], ["timetable", /\b(timetable|time table|weekly schedule|study plan|class schedule)\b/i], ["inventory", /\b(inventory|stock)\b/i],
  ["sales", /\bsales\b/i], ["expenses", /\bexpenses?\b/i], ["tracker", /\b(task|project|to-?do|job)\b.*\b(tracker|list|planner|register)\b|\b(tracker|planner)\b/i],
];
const title = (s) => String(s).replace(/\s+/g, " ").trim().split(" ").map((w) => (w === w.toLowerCase() && !/^(and|of|the|for|in|on|at|to|a|an)$/.test(w) ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
export function matchTemplate(text, now = new Date()) {
  const t = String(text || ""); if (!MAKE.test(t) || !FILEWORD.test(t) || /\b(slides?|presentation|powerpoint)\b/i.test(t)) return null;
  const kind = KINDS.find(([, re]) => re.test(t))?.[0]; if (!kind) return null;
  // the business, school or person it is for: "… for Haidar IT solutions in Excel"
  let co = ""; const m = /\b(?:for|of|named|called)\s+(?:the\s+|my\s+|our\s+)?([A-Za-z0-9][A-Za-z0-9 &.'’,-]{1,60}?)(?=\s+(?:in|using|as|with|on|to|that|which|please)\b|[.,;:!?]|$)/.exec(t);
  if (m && !/^(me|us|it|this|that|my|our|a|an|the|school|class|students?|business|home|personal|monthly|weekly|year|week|month)$/i.test(m[1].trim()) && !/^\d/.test(m[1])) co = title(m[1].replace(/[,.]+$/, "").replace(/^(?:an?|the) /i, "").replace(/\s+(?:of|with|worth|at)\s+(?:₦|n|ngn)?\s*\d.*$/i, "")); // v3.4 "a wedding of 2 million naira" is for a wedding
  const o = { cur: /\b(usd|dollars?|\$)\b/i.test(t) ? "usd" : "ngn", year: now.getUTCFullYear() };
  const loan = /(\d[\d,]*(?:\.\d+)?)\s*(?:naira|ngn|₦)?\s*(?:at|@)\s*(\d+(?:\.\d+)?)\s*%.*?(?:for\s+)?(\d+)\s*(month|year)s?/i.exec(t);
  if (loan && (kind === "loan" || kind === "savings")) Object.assign(o, { amount: Number(loan[1].replace(/,/g, "")), rate: Number(loan[2]), months: Number(loan[3]) * (/year/i.test(loan[4]) ? 12 : 1) });
  if (kind === "timetable" || kind === "gradebook") {
    const list = /\b(?:for|of|with|subjects?:?)\s+((?:[A-Za-z][A-Za-z ]{2,20}\s*(?:,|and|&)\s*){1,}[A-Za-z][A-Za-z ]{2,20})(?=\s+(?:in|as|using)\b|[.;:!?]|$)/i.exec(t);
    if (list) { const subs = list[1].split(/\s*(?:,|\band\b|&)\s*/i).map((x) => title(x)).filter((x) => x.length > 2).slice(0, 12); if (subs.length >= 2) { o.subjects = subs; if (kind === "timetable" || kind === "gradebook") co = co && subs.some((s) => co.toLowerCase().includes(s.toLowerCase())) ? "" : co; } }
  }
  return { id: kind, co, o };
}
export function buildTemplate(id, co, o) {
  const fn = TEMPLATES[id]; if (!fn) return null;
  const r = fn(co, o);
  return { kind: "sheet", title: r.title, sheets: r.sheets.map((s) => (s.model ? s.model() : s)) };
}

/* ---------- artifacts the AI or a tool describes ---------- */
const clean = (v, n) => clip(String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ""), n);
/** Whatever the AI returned → a safe artifact, or null. */
export function cleanArtifact(kind, d) {
  if (!d || typeof d !== "object") return null;
  const t = clean(d.title, 100).trim();
  if (kind === "sheet") {
    const sheets = (Array.isArray(d.sheets) ? d.sheets : []).slice(0, 8).map((x, i) => sheetFromRows(x?.rows, { name: x?.name || `Sheet${i + 1}`, money: x?.money || [], percent: x?.percent || [] })).filter((x) => Object.keys(x.cells).length);
    return sheets.length ? { kind: "sheet", title: t || "Spreadsheet", sheets } : null;
  }
  if (kind === "doc") { const md = clean(d.markdown ?? d.text ?? d.content, 60_000).trim(); return md.length > 20 ? { kind: "doc", title: t || "Document", markdown: md } : null; }
  const slides = (Array.isArray(d.slides) ? d.slides : []).slice(0, 30).map((x) => ({ title: clean(x?.title, 160), points: (Array.isArray(x?.points) ? x.points : Array.isArray(x?.bullets) ? x.bullets : []).slice(0, 8).map((p) => clean(p, 240)).filter(Boolean), notes: clean(x?.notes, 800) })).filter((x) => x.title || x.points.length);
  return slides.length >= 2 ? { kind: "deck", title: t || slides[0].title || "Presentation", slides } : null;
}
export const kindLabel = { sheet: "Excel workbook", doc: "Word document", deck: "PowerPoint presentation" };
/** Structural validation of a generated artifact before a task may report completion. → [] when valid, else issue strings. */
export function validateArtifact(a) {
  const issues = [];
  if (!a || typeof a !== "object") return ["No file was produced."];
  if (typeof a.title !== "string" || !a.title.trim()) issues.push("The file has no title.");
  if (a.kind === "doc") {
    const md = typeof a.markdown === "string" ? a.markdown.trim() : "";
    if (md.length < 20) issues.push("The document is empty or too short.");
    if (typeof a.markdown === "string" && a.markdown.length > 70_000) issues.push("The document is too long for one file.");
  } else if (a.kind === "deck") {
    const s = Array.isArray(a.slides) ? a.slides : [];
    if (s.length < 2) issues.push("A presentation needs at least two slides.");
    if (s.length > 40) issues.push("The presentation has too many slides.");
    s.slice(0, 50).forEach((x, i) => {
      if (!x || typeof x !== "object") { issues.push(`Slide ${i + 1} is invalid.`); return; }
      if (!String(x.title || "").trim() && !(Array.isArray(x.points) && x.points.length)) issues.push(`Slide ${i + 1} has no title or points.`);
      if (x.points != null && (!Array.isArray(x.points) || x.points.some((p) => typeof p !== "string"))) issues.push(`Slide ${i + 1} points must be text.`);
    });
  } else if (a.kind === "sheet") {
    const sh = Array.isArray(a.sheets) ? a.sheets : [];
    if (!sh.length) issues.push("The workbook has no sheets.");
    if (sh.length > 10) issues.push("The workbook has too many sheets.");
    let cells = 0;
    sh.forEach((s, i) => {
      if (!s || typeof s !== "object" || !s.cells || typeof s.cells !== "object" || Array.isArray(s.cells)) { issues.push(`Sheet ${i + 1} has no cells.`); return; }
      const keys = Object.keys(s.cells); cells += keys.length;
      if (!keys.length) issues.push(`Sheet ${i + 1} is empty.`);
      for (const v of Object.values(s.cells)) if (v != null && !["string", "number", "boolean"].includes(typeof v)) { issues.push(`Sheet ${i + 1} has an invalid cell value.`); break; }
    });
    if (!cells) issues.push("The workbook is empty.");
  } else issues.push(`The file type "${String(a.kind || "")}" isn't supported.`);
  return issues;
}
/** What is in a file, in a few lines for the chat: a sheet's columns, a deck's slide titles, a document's headings. */
export function previewOf(a) {
  if (a.kind === "sheet") {
    return a.sheets.slice(0, 8).map((sh) => {
      const heads = Object.entries(sh.fmt || {}).filter(([, f]) => f.b && f.bg === "#0f766e").map(([k]) => k).map((k) => ({ k, r: Number(k.replace(/\D/g, "")), c: k.replace(/\d/g, "") }));
      const row = heads.length ? Math.min(...heads.map((x) => x.r)) : 0, cols = heads.filter((x) => x.r === row).sort((x, y) => x.c.length - y.c.length || x.c.localeCompare(y.c)).map((x) => sh.cells[x.k]).filter((v) => v != null && v !== "");
      return `- **${sh.name}**${cols.length ? `: ${cols.slice(0, 8).join(", ")}${cols.length > 8 ? "…" : ""}` : ""}`;
    }).join("\n");
  }
  if (a.kind === "deck") return a.slides.slice(0, 14).map((s, i) => `${i + 1}. ${s.title || "(untitled)"}`).join("\n");
  const heads = a.markdown.split("\n").filter((l) => /^#{1,3}\s/.test(l)).slice(0, 10).map((l) => `- ${l.replace(/^#+\s*/, "")}`);
  return heads.join("\n");
}
/** A line for the chat about what was made. */
export function describeArtifact(a) {
  const line = a.kind === "sheet" ? `Your Excel workbook **${a.title}** is ready: ${a.sheets.length} sheet${a.sheets.length === 1 ? "" : "s"}. Open it to fill it in, or download the .xlsx file.`
    : a.kind === "deck" ? `Your presentation **${a.title}** is ready: ${a.slides.length} slides. Open it to edit or present, or download the .pptx file.`
      : `Your Word document **${a.title}** is ready. Open it to edit, or download the .docx file.`;
  const p = previewOf(a);
  return p ? `${line}\n\n${p}` : line;
}

/** Cells whose formula gives an error, found with Simrah Sheets' own calculator → ["Sheet!B4 =A1/0 → #DIV/0!", …]. */
export async function formulaErrors(sheets) {
  try {
    const { workbook } = await import("../../public/js/docs/sheetcalc.js");
    const wb = workbook(sheets), out = [];
    sheets.forEach((s, si) => { for (const [r, v] of Object.entries(s.cells)) { if (typeof v !== "string" || !v.startsWith("=")) continue; let x; try { x = wb.value(si, r); } catch (e) { x = e; } if (x && x.code) out.push({ sheet: si, ref: r, text: `${s.name}!${r} ${v.slice(0, 80)} → ${x.code}` }); } });
    return out;
  } catch { return []; }
}
/** Last resort: a formula that still fails is left empty rather than showing #REF! in the person's file. */
export function blankCells(sheets, bad) { for (const b of bad) delete sheets[b.sheet].cells[b.ref]; }

export const FILE_PROMPT = {
  sheet: `You design spreadsheets for Simrah Sheets. Reply with ONLY one JSON object, nothing before or after it:
{"title":"…","sheets":[{"name":"Short name","rows":[["Header","Header","Header"],["Item",12,"=B2*2"]],"money":["C"],"percent":["D"]}]}
Rules:
- The first row of every sheet is its header row. Sheet names: letters, digits, spaces or _ only, 31 characters at most.
- When the person supplies a workbook template, keep its sheet names, columns, ordering, headings, formulas and established layout. Fill only the requested cells and rows. Do not redesign an upload format or add totals unless the template includes them or the person asks.
- Map source columns by meaning, not position. For multiple source lists, preserve every independent transaction/list row; use account IDs, phones or carefully normalized names to join a separate reference list. Do not merge unrelated lists just because their labels look similar.
- Use supplied reference sheets for codes and mappings before any general knowledge. Preserve bank codes, account IDs, phone numbers and other identifiers as text, including leading zeros. Never invent missing values or silently drop unmatched records.
- Reconcile source row counts and amount totals. Report incomplete rows, ambiguous matches, unmatched records and any rows excluded from a valid upload. Use AI to interpret unclear headers or instructions, but keep final values traceable to the supplied files.
- Every total, balance, average or other calculated cell is a formula written as a string starting with =. Use only + - * / ^ ( ) and SUM, SUMIF, SUMIFS, COUNT, COUNTIF, AVERAGE, MIN, MAX, IF, IFERROR, ROUND, AND, OR, TEXT, VLOOKUP. Cell references must point at the right rows and columns; use Sheet!A1 for another sheet and quote names with spaces: 'My Sheet'!A1.
- Numbers are JSON numbers, not strings. "money" lists the column letters that hold money and "percent" the columns that hold rates (as fractions, like 0.075).
- Where the person will keep adding data (registers, trackers), leave 10 to 30 empty input rows with their formulas already filled down.
- At most 6 sheets and 80 rows each. Put sample data only if the person gave data or asked for an example.`,
  doc: `Write the document the person asked for. Reply with ONLY one JSON object: {"title":"…","markdown":"…"}. "markdown" is the complete document in Markdown (# headings, lists, tables, **bold**). Do not write anything outside the JSON.`,
  deck: `Design the slide deck the person asked for. Reply with ONLY one JSON object: {"title":"…","slides":[{"title":"…","points":["…"],"notes":"…"}]}.
The first slide is the title slide (put a short subtitle as its only point). Every other slide has a clear title and 3 to 5 short points. Add 1 to 3 sentences of speaker notes where they help. Use 6 to 12 slides unless the person says how many.`,
};
