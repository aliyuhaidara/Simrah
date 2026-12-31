// v3.8 Desk skills: everyday office and tech jobs Simrah does herself, so they cost no AI. Excel and Google Sheets
// formulas, common regex and SQL, action items from notes, comparing two texts, and starter business documents.
// Written for Simrah (nothing is copied from another product's skill files). Pure functions: no DOM, no network.
// deliberately conservative: a wrong ready-made answer is worse than asking the AI, so anything unclear returns null.

const out = (title, md, how = "desk") => ({ title, md, how, followups: [], actions: [] });
const code = (s, lang = "") => `\`\`\`${lang}\n${s}\n\`\`\``;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- Excel / Google Sheets formulas ---------- */
const colsIn = (t) => [...t.matchAll(/\bcol(?:umn)?s?\s+([a-z]{1,2})\b/gi)].map((m) => m[1].toUpperCase());
const quoted = (t) => (/["“”']([^"“”']{1,40})["“”']/.exec(t) || [])[1];

function excel(raw) {
  const t = raw.toLowerCase();
  const sheetish = /\b(excel|google sheets?|spread ?sheet|formula|vlookup|xlookup|sumif|countif)\b/.test(t);
  if (!sheetish || raw.length > 240 || /\b(macro|vba|script|pivot|chart|graph|why|error|not working|wrong|fix)\b/.test(t)) return null;
  const c = colsIn(raw), v = quoted(raw);
  const F = (title, formula, note) => out(title, `${code(formula, "excel")}\n\n${note}`, "excel formula");

  if (/\bsum(?:ming| up)?\b.*\b(if|where|when|only)\b|\bsumif/.test(t)) {
    const sum = c[0] || "B", by = c[1] || "A", val = v || "Paid";
    return F("Sum with a condition", `=SUMIF(${by}:${by},"${val}",${sum}:${sum})`, `Adds column **${sum}** only where column **${by}** says **${val}**. For two or more conditions use \`=SUMIFS(${sum}:${sum},${by}:${by},"${val}",C:C,">1000")\`.`);
  }
  if (/\baverage\b.*\b(if|where|when|only)\b|\baverageif/.test(t)) {
    const avg = c[0] || "B", by = c[1] || "A";
    return F("Average with a condition", `=AVERAGEIF(${by}:${by},"${v || "Lagos"}",${avg}:${avg})`, `Averages column **${avg}** for rows where column **${by}** matches.`);
  }
  if (/\bduplicat/.test(t)) {
    const col = c[0] || "A";
    return /\bcount|how many\b/.test(t)
      ? F("Count duplicates", `=COUNTIF($${col}:$${col},${col}2)`, `Put it beside row 2 and fill down: it shows how many times each value in column **${col}** appears. Anything above 1 is a duplicate. For only the repeated names: \`=UNIQUE(FILTER(${col}2:${col}1000,COUNTIF(${col}2:${col}1000,${col}2:${col}1000)>1))\` (Excel 365 or Google Sheets).`)
      : F("Highlight duplicates", `=COUNTIF($${col}:$${col},$${col}2)>1`, `Select the data, then **Conditional formatting → New rule → Use a formula**, paste this and pick a colour.`);
  }
  if (/\bcount\b.*\b(if|where|when|only|times|how many)\b|\bcountif/.test(t)) {
    const col = c[0] || "A";
    return F("Count with a condition", `=COUNTIF(${col}:${col},"${v || "Yes"}")`, `Counts the cells in column **${col}** that match. For two conditions use \`=COUNTIFS(${col}:${col},"${v || "Yes"}",B:B,">100")\`.`);
  }
  if (/\b(lookup|look up|vlookup|xlookup|fetch|pull)\b/.test(t)) {
    return F("Look up a value from another sheet", `=XLOOKUP(A2,Sheet2!A:A,Sheet2!B:B,"Not found")`, `Finds the value in **A2** in column A of **Sheet2** and returns column B beside it.\n\nOn older Excel use:\n\n${code(`=IFERROR(VLOOKUP(A2,Sheet2!A:B,2,FALSE),"Not found")`, "excel")}`);
  }
  if (/\bage\b.*\b(birth|dob)|\b(birth|dob)\b.*\bage\b/.test(t)) return F("Age from date of birth", `=DATEDIF(${c[0] || "A"}2,TODAY(),"y")`, `Gives completed years. Use \`"ym"\` for the extra months.`);
  if (/\b(days?|months?|years?) between\b|\bdifference between (two )?dates\b/.test(t)) return F("Time between two dates", `=DATEDIF(A2,B2,"d")`, `Start date in A2, end date in B2. Change \`"d"\` to \`"m"\` for months or \`"y"\` for years. For working days only: \`=NETWORKDAYS(A2,B2)\`.`);
  if (/\b(split|separate)\b.*\bnames?\b|\bfirst name\b.*\b(surname|last name)\b/.test(t)) return F("Split a full name", `=LEFT(A2,FIND(" ",A2&" ")-1)`, `That gives the first name. For the rest:\n\n${code(`=TRIM(MID(A2,FIND(" ",A2&" "),200))`, "excel")}`);
  if (/\b(join|combine|concatenate|merge)\b.*\b(names?|cells?|columns?|text)\b/.test(t)) return F("Join cells", `=TEXTJOIN(" ",TRUE,A2,B2)`, `Joins A2 and B2 with a space and skips empty cells. Older Excel: \`=A2&" "&B2\`.`);
  if (/\b(extra|remove|trim)\b.*\bspaces?\b/.test(t)) return F("Remove extra spaces", `=TRIM(CLEAN(A2))`, `Removes leading, trailing and doubled spaces and hidden characters.`);
  if (/\bpercent(age)?\b/.test(t)) return F("Percentage", `=IFERROR(A2/B2,0)`, `Part in A2, total in B2. Then format the cell as **%** (don't multiply by 100).`);
  if (/\brank/.test(t)) return F("Rank values", `=RANK.EQ(B2,$B$2:$B$100,0)`, `Largest gets 1. Change the last \`0\` to \`1\` to make the smallest first.`);
  if (/\b(pass|fail|grade)\b/.test(t) && /\bif\b|\bmark|score/.test(t)) return F("Pass or fail", `=IF(B2>=50,"Pass","Fail")`, `For letter grades:\n\n${code(`=IFS(B2>=70,"A",B2>=60,"B",B2>=50,"C",B2>=45,"D",B2>=40,"E",TRUE,"F")`, "excel")}`);
  if (/\b(loan|monthly (re)?payment|instal?ment|pmt)\b/.test(t)) return F("Monthly loan repayment", `=PMT(B2/12,C2,-A2)`, `Amount in A2, yearly interest rate in B2 (like 24%), number of months in C2. This is the reducing-balance method; a flat rate is \`=A2/C2+A2*B2/12\`.`);
  if (/\bunique\b|\bremove duplicates\b/.test(t)) return F("Unique list", `=UNIQUE(A2:A1000)`, `Excel 365 or Google Sheets. On older Excel use **Data → Remove Duplicates** on a copy.`);
  return null;
}

/* ---------- regular expressions ---------- */
const REGEX = [
  [/\b(nigerian?\s+)?(phone|mobile)\b.*\bnumbers?\b|\bphone\b/, "Nigerian phone number", String.raw`^(?:\+?234|0)[789][01]\d{8}$`, "Matches 08031234567, 2348031234567 and +2348031234567. Remove spaces and dashes first."],
  [/\be-?mail/, "Email address", String.raw`^[^\s@]+@[^\s@]+\.[^\s@]{2,}$`, "A practical check. Only sending a message proves an address works."],
  [/\b(bvn|nin)\b/, "BVN or NIN (11 digits)", String.raw`^\d{11}$`, "Checks the shape only, not that the number is real."],
  [/\b(nuban|account numbers?)\b/, "NUBAN account number (10 digits)", String.raw`^\d{10}$`, "Checks the shape only. Confirm the name with the bank's enquiry service."],
  [/\bdates?\b/, "Date as DD/MM/YYYY", String.raw`^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])\/\d{4}$`, "Does not reject dates like 31/02; check that in code."],
  [/\b(url|link|website)\b/, "Web link", String.raw`^https?:\/\/[^\s/$.?#][^\s]*$`, "Accepts http and https."],
  [/\bpassword\b/, "Strong password", String.raw`^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$`, "At least 12 characters with lower case, capital, digit and symbol."],
];
function regex(raw) {
  const t = raw.toLowerCase(); if (!/\breg(?:ex|ular expression)\b/.test(t) || raw.length > 160 || /\b(explain|what does|why|fix|and also)\b/.test(t)) return null;
  const hit = REGEX.filter(([re]) => re.test(t)); if (hit.length !== 1) return null;
  const [, name, rx, note] = hit[0];
  return out(`Regex: ${name}`, `${code(rx, "regex")}\n\n${note}`, "regex");
}

/* ---------- SQL ---------- */
function sql(raw) {
  const t = raw.toLowerCase(); if (!/\bsql\b|\bquery to\b/.test(t) || raw.length > 180 || /\b(explain|why|fix|optimi[sz]e|error)\b/.test(t)) return null;
  const Q = (title, q, note) => out(title, `${code(q, "sql")}\n\n${note} Change the table and column names to yours.`, "sql");
  if (/\bduplicat/.test(t)) {
    const col = /account/.test(t) ? "account_no" : /e-?mail/.test(t) ? "email" : /phone/.test(t) ? "phone" : "name";
    if (/\b(delete|remove)\b/.test(t)) return Q("Delete duplicate rows", `-- Look first: SELECT the rows below before you delete them.\nDELETE FROM customers\nWHERE id NOT IN (\n  SELECT MIN(id) FROM customers GROUP BY ${col}\n);`, "Keeps the oldest row of each. **Back up the table first.**");
    return Q("Find duplicates", `SELECT ${col}, COUNT(*) AS times\nFROM customers\nGROUP BY ${col}\nHAVING COUNT(*) > 1\nORDER BY times DESC;`, "Lists each repeated value and how often it appears.");
  }
  if (/\b(second|2nd)\b.*\b(highest|largest)\b/.test(t)) return Q("Second highest value", `SELECT MAX(amount) FROM transactions\nWHERE amount < (SELECT MAX(amount) FROM transactions);`, "Ignores ties for the highest.");
  if (/\b(total|sum)\b.*\b(per|by|each) month\b|\bmonthly total/.test(t)) return Q("Total per month", `SELECT strftime('%Y-%m', created_at) AS month, SUM(amount) AS total\nFROM transactions\nGROUP BY month\nORDER BY month;`, "This is SQLite; MySQL uses `DATE_FORMAT(created_at,'%Y-%m')`, SQL Server `FORMAT(created_at,'yyyy-MM')`.");
  if (/\b(no|without|never|not (have|made|in))\b.*\b(transaction|loan|payment|order)/.test(t)) return Q("Records with no match", `SELECT c.*\nFROM customers c\nLEFT JOIN transactions t ON t.customer_id = c.id\nWHERE t.id IS NULL;`, "Returns customers with nothing in the second table.");
  if (/\btop\s+(\d+)\b/.test(t)) { const n = /\btop\s+(\d+)\b/.exec(t)[1]; return Q(`Top ${n}`, `SELECT customer_id, SUM(amount) AS total\nFROM transactions\nGROUP BY customer_id\nORDER BY total DESC\nLIMIT ${n};`, "SQL Server uses `SELECT TOP " + n + "` instead of `LIMIT`."); }
  return null;
}

/* ---------- action items from notes ---------- */
const DUE = /\b(?:by|before|on|due)\s+((?:next\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|today|end of (?:the )?(?:day|week|month)|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+\d{4})?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)|\b(tomorrow|next week|today)\b/i;
export function actionItems(body) {
  const items = [];
  for (const line of String(body).split(/\n+|;\s*|(?<=[.!?])\s+/).map((s) => s.replace(/^[\s\-*•\d.)]+/, "").trim()).filter(Boolean)) {
    const m = /^([A-Z][A-Za-z'’-]+(?:\s+(?:and\s+)?[A-Z][A-Za-z'’-]+){0,2}|I|We)\s*(?::|will|is to|are to|to|should|must|needs? to|has to)\s+(.+)$/.exec(line)
      || /^(?:action|todo|to do|task)\s*[:-]\s*()(.+)$/i.exec(line)
      || /^()((?:please\s+)?(?:send|prepare|call|update|fix|submit|review|follow up|arrange|draft|confirm|buy|pay)\b.+)$/i.exec(line);
    if (!m || /^(We discussed|It|This|That|There|The)\b/.test(line)) continue;
    const due = DUE.exec(line);
    items.push({ who: m[1] || "—", what: cap(m[2].replace(/[.!]+$/, "")), due: due ? due[1] || due[2] : "—" });
  }
  return items;
}
function actions(raw) {
  const m = /^\s*(?:please\s+)?(?:(?:extract|list|pull out|get|find|give me)\s+(?:the\s+|all\s+)?(?:action (?:items?|points?)|to-?dos?)\s*(?:from|in)?[^:\n]{0,30}|(?:action (?:items?|points?))\s*(?:from)?[^:\n]{0,30})[:\n]\s*([\s\S]{20,})$/i.exec(raw);
  if (!m) return null;
  const items = actionItems(m[1]); if (!items.length) return null;
  return out("Action items", `| # | Who | Action | Due |\n| --- | --- | --- | --- |\n${items.map((x, i) => `| ${i + 1} | ${x.who} | ${x.what.replace(/\|/g, "/")} | ${x.due} |`).join("\n")}\n\nPlease check it against your notes: I take lines that name a person or start with an action.`, "action items");
}

/* ---------- compare two texts ---------- */
export function diffWords(a, b) {
  const A = a.split(/\s+/).filter(Boolean), B = b.split(/\s+/).filter(Boolean); if (!A.length || !B.length || A.length * B.length > 4e6) return null;
  const L = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const parts = []; let i = 0, j = 0; const push = (k, w) => { const last = parts[parts.length - 1]; if (last?.[0] === k) last[1].push(w); else parts.push([k, [w]]); };
  while (i < A.length || j < B.length) { if (i < A.length && j < B.length && A[i] === B[j]) { push("=", A[i]); i++; j++; } else if (i < A.length && (j >= B.length || L[i + 1][j] >= L[i][j + 1])) push("-", A[i++]); else push("+", B[j++]); }
  return { parts, same: L[0][0], total: Math.max(A.length, B.length) };
}
function compare(raw) {
  const m = /^\s*(?:please\s+)?(?:compare|diff|find the differences? (?:between|in))\s+(?:these\s+)?(?:two\s+)?(?:texts?|versions?|paragraphs?|sentences?)\s*[:\n]\s*([\s\S]+)$/i.exec(raw);
  if (!m) return null;
  const two = m[1].split(/\n\s*(?:---+|===+|vs\.?)\s*\n|\s\|\s|\n{2,}/i).map((s) => s.trim()).filter(Boolean); if (two.length !== 2) return null;
  const d = diffWords(two[0], two[1]); if (!d) return null;
  if (d.parts.every(([k]) => k === "=")) return out("Compared", "The two texts are **the same** (ignoring spacing).", "compare");
  const removed = d.parts.filter(([k]) => k === "-").map(([, w]) => w.join(" ")), added = d.parts.filter(([k]) => k === "+").map(([, w]) => w.join(" "));
  const marked = d.parts.map(([k, w]) => (k === "=" ? w.join(" ") : k === "-" ? `~~${w.join(" ")}~~` : `**${w.join(" ")}**`)).join(" ");
  return out("Compared", `${marked}\n\n- Removed: ${removed.length ? removed.map((x) => `“${x}”`).join(", ") : "nothing"}\n- Added: ${added.length ? added.map((x) => `“${x}”`).join(", ") : "nothing"}\n- About ${Math.round((d.same / d.total) * 100)}% of the words are the same.`, "compare");
}

/* ---------- starter business documents ---------- */
const table = (head, rows) => `| ${head.join(" | ")} |\n| ${head.map(() => "---").join(" | ")} |\n${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}`;
const DOCS = [
  [/\bswot\b/, "SWOT analysis", (topic) => `# SWOT analysis: ${topic}\n\n## Strengths (inside, helps)\n- What do we do better or cheaper than others?\n- Which people, systems or relationships can others not copy quickly?\n\n## Weaknesses (inside, hurts)\n- Where do we lose time, money or customers?\n- What depends on one person or one system?\n\n## Opportunities (outside, helps)\n- What demand is not being served?\n- Which new rules, technology or partners could we use?\n\n## Threats (outside, hurts)\n- Who could take our customers?\n- What could regulation, the economy, fraud or outages do to us?\n\n## What we will do\n${table(["Action", "Uses / fixes", "Owner", "By"], [["", "", "", ""], ["", "", "", ""], ["", "", "", ""]])}`],
  [/\brisk (assessment|register|analysis)\b/, "Risk assessment", (topic) => `# Risk assessment: ${topic}\n\nLikelihood and impact: 1 (low) to 5 (high). Score = likelihood × impact. Treat 15 and above first.\n\n${table(["Risk", "Likelihood", "Impact", "Score", "Control", "Owner"], [["Service is down longer than planned", "3", "4", "12", "Test a rollback before the change", ""], ["Data is lost or damaged", "2", "5", "10", "Verified backup taken just before", ""], ["Unauthorised access", "2", "5", "10", "Least privilege, MFA, review logs", ""], ["Cost goes over budget", "3", "3", "9", "Written quote, monthly review", ""], ["Staff cannot use the new setup", "3", "3", "9", "Training and a simple guide", ""], ["Regulatory requirement missed", "2", "4", "8", "Confirm with compliance before go-live", ""]])}\n\nThese are common starting risks with example scores. Replace them with yours.`],
  [/\bincident (report|form)\b/, "Incident report", (topic) => `# Incident report\n\n**Incident:** ${topic}\n**Date and time started:** \n**Date and time resolved:** \n**Reported by:** \n**Severity:** Low / Medium / High / Critical\n\n## What happened\n\n## Impact\n- Services and branches affected:\n- Customers affected:\n- Money or data affected:\n\n## Timeline\n${table(["Time", "What happened or was done", "By"], [["", "", ""], ["", "", ""], ["", "", ""]])}\n\n## Cause\n\n## How it was fixed\n\n## How we stop it happening again\n${table(["Action", "Owner", "By"], [["", "", ""], ["", "", ""]])}`],
  [/\bproject plan\b/, "Project plan", (topic) => `# Project plan: ${topic}\n\n**Goal:** \n**Owner:** \n**Budget:** \n**Finish date:** \n\n## Phases\n${table(["Phase", "Main work", "Done when", "Owner", "Weeks"], [["1. Plan", "Agree scope, cost and people", "Signed off", "", "1–2"], ["2. Prepare", "Buy, order and set up", "Everything on site", "", "2–4"], ["3. Build", "Install and configure", "Passes tests", "", "2–4"], ["4. Pilot", "Try with a small group", "No serious faults", "", "1–2"], ["5. Go live", "Move everyone over", "In daily use", "", "1"], ["6. Review", "Handover and lessons", "Report accepted", "", "1"]])}\n\n## Risks and dependencies\n- \n\nThe week ranges are placeholders; set your own.`],
  [/\bpassword policy\b/, "Password policy", () => `# Password policy\n\n**Applies to:** all staff, contractors and systems.\n\n1. Passwords are at least **12 characters**. Long passphrases are encouraged.\n2. A different password for every system; never reuse a work password elsewhere.\n3. **Multi-factor authentication** is required for email, remote access, core banking and administrator accounts.\n4. Never share a password, including with IT support.\n5. Change a password **at once** if it may have been seen or a device is lost. Forced changes on a fixed timetable are only used where a regulator or system requires them.\n6. New passwords are checked against lists of common and leaked passwords.\n7. Accounts lock or slow down after repeated wrong attempts.\n8. Default passwords are changed before any device goes into use.\n9. Administrator accounts are separate from everyday accounts.\n10. Access is removed on the day a person leaves.\n\nCheck it against your regulator's current IT security requirements before adopting it.`],
  [/\b(account opening|kyc)\b.*\bchecklist\b|\bchecklist\b.*\b(open(ing)? (a |an )?(new )?(bank )?account|kyc)\b/, "Account opening checklist", () => `# Account opening checklist\n\n- [ ] Completed and signed account opening form\n- [ ] BVN and/or NIN captured and verified\n- [ ] Valid means of identification seen and copied\n- [ ] Recent passport photograph\n- [ ] Proof of address (recent utility bill or similar)\n- [ ] Phone number and email confirmed\n- [ ] Next of kin recorded\n- [ ] Signature or thumbprint specimen\n- [ ] Screening against sanctions and politically-exposed-person lists\n- [ ] Risk rating and account tier assigned\n- [ ] For a business: registration documents, directors' details and resolution to open the account\n- [ ] Second officer review and approval\n\nYour regulator's current KYC tiers decide which of these are required; confirm before using it.`],
  [/\bquery (response|reply)\b|\b(response|reply) to (a |an |the )?query\b|\banswer(ing)? (a |an |the )?query\b/, "Reply to a query", () => `[Your name]\n[Position / department]\n[Date]\n\nTo: [Manager's name and position]\n\n**Subject: Reply to your query dated [date]**\n\nDear Sir/Madam,\n\nI acknowledge your query dated [date] about [the matter].\n\nMy explanation is as follows: [what happened, in order, with dates and times, and only facts you can show].\n\n[If it was your mistake:] I accept responsibility for [the part that was yours] and regret it. I have since [what you did to put it right], and I will [what you will do so it does not happen again].\n\n[If it was not:] I attach [evidence] which shows [what it shows].\n\nThank you for the opportunity to explain.\n\nYours faithfully,\n\n[Signature]\n[Name]`],
];
function statusReport(raw) {
  const m = /^\s*(?:please\s+)?(?:write|draft|make|prepare|create)\s+(?:a |an |my )?(?:weekly |daily |monthly )?status (?:report|update)\s*[:\n]\s*([\s\S]+)$/i.exec(raw); if (!m) return null;
  const S = { done: [], next: [], blockers: [] };
  for (const part of m[1].split(/[;\n]+/).map((s) => s.trim()).filter(Boolean)) {
    const k = /^(done|completed|finished|next|planned|plan|blockers?|risks?|issues?)\b\s*[:-]?\s*(.*)$/i.exec(part); if (!k || !k[2]) return null;
    S[/^(done|comp|fin)/i.test(k[1]) ? "done" : /^(next|plan)/i.test(k[1]) ? "next" : "blockers"].push(cap(k[2]));
  }
  if (!S.done.length && !S.next.length) return null;
  const list = (a) => (a.length ? a.map((x) => `- ${x}`).join("\n") : "- None");
  return out("Status report", `# Status report\n\n## Done\n${list(S.done)}\n\n## Next\n${list(S.next)}\n\n## Blockers and risks\n${list(S.blockers)}`, "document");
}
function starterDoc(raw) {
  const t = raw.toLowerCase().trim();
  if (raw.length > 160 || /[\n]/.test(raw.trim())) return null;
  // a request to make one, or just its name ("swot analysis for …"); questions about them go on to the AI
  const asks = /^(?:please\s+)?(?:can you\s+|could you\s+)?(?:write|draft|make|create|prepare|generate|do|give me|i need|we need)\b/.test(t) || /^(?:an? )?(swot|risk (assessment|register|analysis)|incident report|project plan|password policy|(account opening|kyc) checklist|checklist for opening)\b/.test(t);
  if (!asks || /\b(explain|example of|what is|how to|detailed|full|using|based on|attached|this)\b/.test(t)) return null;
  const hit = DOCS.find(([re]) => re.test(t)); if (!hit) return null;
  const tm = /(?:report|assessment|analysis|plan)\s*[:-]\s*(.+?)[.?!]*$/i.exec(raw.trim()) || /\b(?:for|on|about|of)\s+(.+?)[.?!]*$/.exec(raw.trim());
  const topic = tm ? cap(tm[1].replace(/^(?:a |an |the |our |my )/i, "")) : "[subject]";
  return out(hit[1], `${hit[2](topic)}\n\n*A starter Simrah made herself, without AI. Ask the AI if you want it written around your details.*`, "document");
}

/** The first desk skill that clearly fits, or null. */
export function deskAnswer(text) {
  const raw = String(text || "").trim(); if (raw.length < 8 || raw.length > 12_000) return null;
  return actions(raw) || compare(raw) || statusReport(raw) || excel(raw) || regex(raw) || sql(raw) || starterDoc(raw);
}
