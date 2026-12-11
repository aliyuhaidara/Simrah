// v2.64 Fill a spreadsheet template from other sheets, the way a careful clerk does it, with no AI: "populate the
// attached salary template for MMR LGA ZD personnel" with the template, the personnel list and the bank details.
//   1. Find the template (its name says template/format/form, or it has headings and no data) and the heading row of
//      every sheet.
//   2. Match the template's columns to the data's by meaning (ACCOUNT NO. = Account Number = NUBAN, CODE = bank code …).
//   3. Join the lists by person: name (in any order and case: "Gambo Mai Kaji" = "MAI KAJI GAMBO"), account number or
//      phone.
//   4. Fill the rows under the template's headings, keeping everything above them, number S/N, look up missing bank
//      codes, restore leading zeros (phone and 10-digit NUBAN), add a total, and report what is missing.
// Pure (tested in node). Sheets come in as { name, rows: [[…]] } and go out in Simrah Sheets' cell model.

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const colName = (i) => { let s = ""; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };

/** What a column holds, from its heading. */
const FIELDS = [
  ["sn", /^(s ?\/? ?n|sn|s no|serial( no| number)?|no|#|item)$/],
  ["account", /\b(acc(oun)?t|acct|a c)\b.*\b(no|num(ber)?)\b|\bnuban\b|^account$/],
  ["accname", /\b(acc(oun)?t|acct) name\b|\bbeneficiary name\b/],
  ["bankcode", /\b(bank )?(sort )?code\b|\bcbn code\b|\bnip code\b|\bbank id\b/],
  ["bank", /\bbank( name)?\b|\bbanker\b/],
  ["amount", /\b(amount|amt|net pay|net salary|salary|allowance|stipend|pay|payment|sum|naira|value)\b/],
  ["phone", /\b(phone|gsm|mobile|tel|telephone|contact)( no| number)?\b/],
  ["bvn", /\bbvn\b/], ["nin", /\bnin\b/], ["email", /\be ?mail\b/],
  ["staffid", /\b(staff|employee|file|ippis|psn|id) ?(no|number|id)?\b/],
  ["category", /\b(category|designation|cadre|rank|grade|position|role|post|unit|department|dept|ward|lga|zone|location)\b/],
  ["narration", /\b(narration|remark|remarks|description|purpose|details|memo)\b/],
  ["name", /\b(full )?name(s)?\b|\bbeneficiar(y|ies)\b|\bpersonnel\b|\bstaff\b|\bpayee\b/],
];
export function fieldOf(heading) {
  const t0 = norm(heading);
  if (!t0) return "";
  if (FIELDS[0][1].test(t0)) return "sn";
  const t = t0.replace(/ (n|ngn|naira)$/, "").trim();
  for (const [k, re] of FIELDS) if (re.test(t)) return k;
  return "";
}

/** CBN / NIP bank codes (3-digit) for Nigerian banks, found by name. */
const BANKS = [
  [/access|diamond/, "044"], [/citi ?bank/, "023"], [/ecobank/, "050"], [/fidelity/, "070"], [/first ?bank|fbn/, "011"], [/first city|fcmb/, "214"],
  [/globus/, "00103"], [/guaranty|gtb|gt ?bank|gtco/, "058"], [/heritage/, "030"], [/jaiz/, "301"], [/keystone/, "082"], [/kuda/, "50211"], [/lotus/, "303"], [/moniepoint/, "50515"], [/opay/, "999992"], [/palmpay/, "999991"],
  [/parallex/, "104"], [/polaris|skye/, "076"], [/premium ?trust/, "105"], [/providus/, "101"], [/stanbic/, "221"], [/standard chartered/, "068"], [/sterling/, "232"], [/suntrust/, "100"], [/taj/, "302"], [/titan/, "102"],
  [/union/, "032"], [/united bank for africa|\buba\b/, "033"], [/unity/, "215"], [/wema|alat/, "035"], [/zenith/, "057"], [/signature/, "106"], [/optimus/, "107"],
];
export const bankCode = (bank) => { const t = norm(bank); for (const [re, c] of BANKS) if (re.test(t)) return c; return ""; };

/** The heading row of a sheet: the first row in its top 20 with three or more words in it. */
export function headerRow(rows) {
  for (let r = 0; r < Math.min(20, rows.length); r++) {
    const cells = (rows[r] || []).map((c) => String(c ?? "").trim()).filter(Boolean);
    if (cells.length >= 3 && cells.filter((c) => /[a-z]/i.test(c) && !/^\d[\d,.\s]*$/.test(c)).length >= Math.min(3, cells.length)) return r;
  }
  return -1;
}
const nameKey = (s) => norm(s).split(" ").filter((w) => w.length > 1 && !/^(mr|mrs|miss|dr|alh|alhaji|hajiya|mal|mallam|engr|prof)$/.test(w)).sort().join(" ");
const digits = (s) => String(s ?? "").replace(/\D/g, "");
const fixPhone = (v) => { const d = digits(v); if (d.length === 10 && /^[789]/.test(d)) return "0" + d; if (d.length === 13 && d.startsWith("234")) return "0" + d.slice(3); return d.length >= 7 ? d : String(v ?? "").trim(); };
const fixAccount = (v) => { const d = digits(v); return d && d.length <= 10 && d.length >= 7 ? d.padStart(10, "0") : String(v ?? "").trim(); };
const money = (v) => { if (typeof v === "number") return v; const t = String(v ?? "").replace(/[₦,\s]|ngn|naira/gi, ""); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null; };

/** A sheet as records: { cols: [{ i, head, field }], recs: [{ field: value }], hr } */
export function asRecords(sheet) {
  const rows = sheet.rows || [], hr = headerRow(rows);
  if (hr < 0) return { cols: [], recs: [], hr };
  const cols = (rows[hr] || []).map((head, i) => ({ i, head: String(head ?? "").trim(), field: fieldOf(head) })).filter((c) => c.head);
  // a column called NAME beats "ACCOUNT NAME" for the person's name; ACCOUNT NAME is used when there is no NAME
  const recs = [];
  for (let r = hr + 1; r < rows.length; r++) {
    const row = rows[r] || []; if (!row.some((c) => String(c ?? "").trim())) continue;
    if (/^\s*(grand )?total\b/i.test(String(row.find((c) => String(c ?? "").trim()) ?? ""))) continue;
    const rec = {}; for (const c of cols) { const v = row[c.i]; if (v === "" || v == null) continue; if (c.field) rec[c.field] ??= v; rec[`h:${norm(c.head)}`] = v; }
    if (!rec.name && rec.accname) rec.name = rec.accname;
    if (Object.keys(rec).length >= 2) recs.push(rec);
  }
  return { cols, recs, hr };
}

/** Which attached book is the template. */
export function pickTemplate(books, instruction = "") {
  const scored = books.map((b, i) => {
    const s = b.sheets?.[0] || { rows: [] }, r = asRecords(s);
    let score = 0;
    if (/template|format|form|schedule|blank/i.test(b.name)) score += 5;
    if (instruction && norm(instruction).includes(norm(b.name.replace(/\.[^.]+$/, "")).split(" ")[0] || "\u0000")) score += 0;
    if (r.hr >= 0 && r.recs.length <= 2) score += 3;
    if (r.hr < 0) score -= 5;
    return { i, score, n: r.recs.length };
  }).sort((a, b) => b.score - a.score || a.n - b.n);
  return scored[0]?.i ?? 0;
}

/**
 * Fill the template. books: [{ name, sheets: [{ name, rows }] }]. → { sheets, report }
 * report: { filled, total, missing: [{ row, name, fields }], unmatched: [names], blankCols: [headings], from: [names] }
 */
export function fillTemplate(books, { instruction = "" } = {}) {
  if (books.length < 2) throw new Error("Attach the template and the file(s) with the data.");
  const ti = pickTemplate(books, instruction), tpl = books[ti];
  const tsheet = tpl.sheets[0], T = asRecords(tsheet);
  if (T.hr < 0) throw new Error(`I couldn't find the column headings in ${tpl.name}. Put the headings in one row (for example S/N, NAME, ACCOUNT NO., BANK, AMOUNT) and attach it again.`);
  // every data sheet of every other book, the one with the most people first
  const data = books.flatMap((b, bi) => (bi === ti ? [] : b.sheets.map((s) => ({ book: b.name, ...asRecords(s) })))).filter((d) => d.recs.length).sort((a, b) => b.recs.length - a.recs.length);
  if (!data.length) throw new Error("The other files have no rows of data under their headings.");
  // the main list: prefer one with amounts (the payroll), then the longest
  const mainIdx = Math.max(0, data.findIndex((d) => d.recs.some((r) => r.amount != null)));
  const main = data[mainIdx], others = data.filter((_, i) => i !== mainIdx);
  const people = main.recs.map((r) => ({ ...r }));
  const unmatched = [];
  for (const o of others) {
    const used = new Set();
    for (const rec of o.recs) {
      const nk = nameKey(rec.name || rec.accname), ac = digits(rec.account), ph = digits(rec.phone);
      let hit = people.find((p) => (ac && digits(p.account) && digits(p.account).slice(-9) === ac.slice(-9)) || (ph && digits(p.phone) && digits(p.phone).slice(-10) === ph.slice(-10)));
      if (!hit && nk) hit = people.find((p) => nameKey(p.name || p.accname) === nk);
      if (!hit && nk) { // two of three names the same ("Gambo Mai Kaji" / "GAMBO KAJI")
        const a = new Set(nk.split(" "));
        const cands = people.filter((p) => { const b = nameKey(p.name || p.accname).split(" "); const same = b.filter((w) => a.has(w)).length; return same >= 2 && same >= Math.min(a.size, b.length) - 1; });
        if (cands.length === 1) hit = cands[0];
      }
      if (hit) { used.add(hit); for (const [k, v] of Object.entries(rec)) if (hit[k] == null || hit[k] === "") hit[k] = v; }
      else unmatched.push(String(rec.name || rec.accname || rec.account || "").trim());
    }
  }
  // the template's columns, and where each value comes from
  const tcols = T.cols;
  // "CATEGORY is Jakadan Lafiya for everyone", "set BANK to Zenith for all"
  const fixed = new Map();
  for (const m of String(instruction).matchAll(/(?:set |make |put )?([a-z][a-z0-9 ./()]{0,40}?)\s+(?:is|=|should be|to|as)\s+["“]?([^"”,;\n]+?)["”]?\s+for (?:everyone|everybody|all|all of them|every(?: one|body)|each)/gi)) {
    const c = tcols.find((x) => norm(x.head) === norm(m[1]) || (fieldOf(m[1]) && x.field === fieldOf(m[1])));
    if (c) fixed.set(c.i, m[2].trim());
  }
  const blankCols = [];
  const valueFor = (p, c, n) => {
    if (fixed.has(c.i)) return fixed.get(c.i);
    if (c.field === "sn") return n;
    let v = p[`h:${norm(c.head)}`];
    if ((v == null || v === "") && c.field) v = p[c.field];
    if ((v == null || v === "") && c.field === "name") v = p.accname;
    if ((v == null || v === "") && c.field === "bankcode") v = bankCode(p.bank);
    if ((v == null || v === "") && c.field === "category" && instruction) v = "";
    if (v == null) return "";
    if (c.field === "phone") return fixPhone(v);
    if (c.field === "account") return fixAccount(v);
    if (c.field === "amount") { const m = money(v); return m ?? v; }
    if (c.field === "name") return String(v).trim().replace(/\s+/g, " ").toUpperCase() === String(v).trim().replace(/\s+/g, " ") ? String(v).trim().replace(/\s+/g, " ") : String(v).trim().replace(/\s+/g, " ").toUpperCase();
    return typeof v === "string" ? v.trim() : v;
  };
  for (const c of tcols) if (c.field !== "sn" && !people.some((p) => String(valueFor(p, c, 1) ?? "").trim() !== "")) blankCols.push(c.head);
  // the output: everything above and including the heading row, as it was
  const out = { name: tsheet.name || "Sheet1", cells: {}, fmt: {}, widths: {}, rows: 0, cols: 0 };
  const put = (r, c, v) => { if (v === "" || v == null) return; out.cells[`${colName(c)}${r + 1}`] = typeof v === "number" ? String(v) : String(v); };
  tsheet.rows.slice(0, T.hr + 1).forEach((row, r) => (row || []).forEach((v, c) => put(r, c, v)));
  tcols.forEach((c) => { out.fmt[`${colName(c.i)}${T.hr + 1}`] = { b: true, bg: "#e2e8f0" }; });
  const missing = [];
  let total = 0;
  const amountCol = tcols.find((c) => c.field === "amount");
  people.forEach((p, k) => {
    const r = T.hr + 1 + k, lack = [];
    for (const c of tcols) {
      const v = valueFor(p, c, k + 1);
      if (v === "" || v == null) { if (!blankCols.includes(c.head)) lack.push(c.head); continue; }
      put(r, c.i, v);
      // keep leading zeros and long numbers as text
      if (["phone", "account", "bankcode", "bvn", "nin"].includes(c.field)) out.cells[`${colName(c.i)}${r + 1}`] = `${String(v)}`;
      if (c.field === "account" || c.field === "phone" || c.field === "bankcode") out.fmt[`${colName(c.i)}${r + 1}`] = { ...(out.fmt[`${colName(c.i)}${r + 1}`] || {}), text: true };
    }
    if (amountCol) total += money(valueFor(p, amountCol, k + 1)) || 0;
    if (lack.length) missing.push({ row: k + 1, name: String(valueFor(p, tcols.find((c) => c.field === "name") || { field: "name", head: "" }, k + 1) || `Row ${k + 1}`), fields: lack });
  });
  const last = T.hr + people.length; // 0-based index of the last data row
  if (amountCol && people.length) {
    const labelCol = tcols.find((c) => c.field === "name") || tcols[0];
    const tr = last + 1;
    put(tr, labelCol.i, "TOTAL");
    out.cells[`${colName(amountCol.i)}${tr + 1}`] = `=SUM(${colName(amountCol.i)}${T.hr + 2}:${colName(amountCol.i)}${last + 1})`;
    out.fmt[`${colName(labelCol.i)}${tr + 1}`] = { b: true }; out.fmt[`${colName(amountCol.i)}${tr + 1}`] = { b: true };
  }
  for (const c of tcols) {
    const longest = Math.max(String(c.head).length, ...people.map((p, k) => String(valueFor(p, c, k + 1) ?? "").length));
    out.widths[c.i] = Math.min(320, Math.max(48, longest * 8 + 18));
  }
  const maxC = Math.max(...tsheet.rows.slice(0, T.hr + 1).map((r) => (r || []).length), ...tcols.map((c) => c.i + 1));
  out.rows = Math.max(50, last + 10); out.cols = Math.max(12, maxC + 2);
  // the template's other sheets are kept as they were
  const extra = tpl.sheets.slice(1).map((s) => { const x = { name: s.name, cells: {}, fmt: {}, widths: {}, rows: Math.max(50, s.rows.length + 5), cols: 12 }; s.rows.forEach((row, r) => (row || []).forEach((v, c) => { if (v !== "" && v != null) x.cells[`${colName(c)}${r + 1}`] = String(v); })); return x; });
  return { sheets: [out, ...extra], template: tpl.name, report: { filled: people.length, total, missing, unmatched: unmatched.filter(Boolean), blankCols, from: [main.book, ...others.map((o) => o.book)].filter((v, i, a) => a.indexOf(v) === i) } };
}

/** The chat's summary of a fill. */
export function fillSummary(r, outName) {
  const R = r.report, ng = (n) => `₦${Number(n || 0).toLocaleString("en-NG")}`;
  const lines = [`Done: I filled **${r.template}** with **${R.filled}** ${R.filled === 1 ? "person" : "people"} from ${R.from.join(" and ")}${R.total ? `, total **${ng(R.total)}**` : ""}. The file is **${outName}**, in the template's own layout.`];
  if (R.missing.length) lines.push(`\n**Missing details (${R.missing.length}):**\n${R.missing.slice(0, 20).map((m) => `- Row ${m.row}, ${m.name}: ${m.fields.join(", ")}`).join("\n")}${R.missing.length > 20 ? `\n- …and ${R.missing.length - 20} more` : ""}`);
  if (R.unmatched.length) lines.push(`\n**In the other file but not in the main list (${R.unmatched.length}):** ${R.unmatched.slice(0, 12).join(", ")}${R.unmatched.length > 12 ? "…" : ""}. Check the spelling of these names.`);
  if (R.blankCols.length) lines.push(`\n**Left blank (no matching column in your files):** ${R.blankCols.join(", ")}. Tell me what goes there, for example "CATEGORY is Jakadan Lafiya for everyone".`);
  return lines.join("\n");
}
