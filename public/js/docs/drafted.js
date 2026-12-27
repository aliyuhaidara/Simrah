// v3.4 The phone's side of the documents Simrah writes herself (author.js): the finished file is saved in Simrah Docs and shown in
// the chat, with no AI and no data. The writer itself is loaded only when a message looks like a request for a document.
const LOOKS = /\b(?:memo(?:randum)?|minutes|letter|leave|application|apply|notice|announcement|circular|invit\w+|invoice|receipt|quotation|proforma|quote|budget|proposal|plan|presentation|slides?|power ?point|speech|address|vote of thanks|message|text|wish(?:es)?|greetings?|sms|caption|card|condolence\w*|congratulat\w+|apolog\w+|birthday|summar\w+|programme|essay|article|composition|write-?up|talk|assignment|tell (?:him|her|them|my|the))\b/i;
/** Cheap first look, so an ordinary question costs nothing. */
export const mayBeDocument = (text) => { const t = String(text || ""); return t.length > 7 && t.length < 6000 && LOOKS.test(t); };

/** Who is asking, for the sender's name and number on letters. */
export const writer = (user) => ({ name: user?.name || "", phone: user?.phone || user?.profile?.phone || "", email: user?.email || "", org: user?.businessName || user?.profile?.businessName || "" });

/**
 * What she can write by herself for this request, or null.
 *   own: true  → write anything she can (AI off, offline, or the AI kept for a tap)
 *   own: false → only what needs no thought beyond the facts given: invoices, receipts, leave letters with dates
 */
export async function ownDocument(text, { user = null, own = true, bills = true } = {}) {
  if (!mayBeDocument(text)) return null;
  const { author } = await import("./author.js"), a = author(text, { who: writer(user) });
  if (!a || (!own && !a.exact) || (!bills && a.bill)) return null;
  return a;
}

/** The written document saved in Simrah Docs → what the chat shows: { content, office? }. */
export async function saveDocument(a) {
  if (a.kind === "text") return { content: a.md, followups: a.follow || [] };
  const O = await import("./office.js"); let f, line;
  if (a.kind === "deck") { f = await O.createOfficeFile("slides", { title: a.title, deck: { theme: a.theme || "simrah", slides: a.slides } }); line = `Your presentation **${f.title}** is ready: ${a.slides.length} slides with speaker notes.`; }
  else if (a.kind === "sheet") { const { sheetFromRows } = await import("./sheetmake.js"); f = await O.createOfficeFile("sheet", { title: a.title, sheets: a.sheets.map((s) => sheetFromRows(s.rows, s)) }); line = `Your spreadsheet **${f.title}** is ready. Change any figure and the totals follow.`; }
  else { const { mdToHtml } = await import("./officeio.js"); f = await O.createOfficeFile("write", { title: a.title, html: mdToHtml(a.md) }); line = `Your document **${f.title}** is ready.`; }
  const body = a.md ? (a.md.length < 2400 ? a.md : `${a.md.slice(0, 1600).replace(/\n[^\n]*$/, "")}\n\n*The rest is in the document.*`) : a.kind === "deck" ? a.slides.map((s, i) => `${i + 1}. ${s.title}`).join("\n") : "";
  return { content: `${line}${a.say ? ` ${a.say}` : ""}${body ? `\n\n---\n\n${body}` : ""}`, office: { id: f.id, kind: f.kind, title: f.title } };
}

const BLANK = /\[[^\][<>\n]{2,90}\]/g;
/**
 * "The venue is the town hall and the time is 10am" after a document with [blanks]: she writes them into that same document.
 * → { content, office } or null when the message is about something else.
 */
export async function fillDocument(text, messages) {
  const last = [...messages].reverse().find((m) => m.role === "assistant" && m.status === "done"); if (last?.office?.kind !== "write" || !/\[[^\]\n]{2,90}\]/.test(last.content || "")) return null;
  const O = await import("./office.js"), { answers } = await import("./author.js"), f = O.saveOffice ? await O.loadOffice(last.office.id).catch(() => null) : null; if (!f?.data?.html) return null;
  const plain = (x) => { const d = document.createElement("template"); d.innerHTML = x; return d.content.textContent; }, esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const raw = [...new Set(f.data.html.match(BLANK) || [])], seen = raw.map(plain), got = answers(text, seen); if (!got.size) return null;
  raw.forEach((r, i) => { if (got.has(seen[i])) f.data.html = f.data.html.split(r).join(esc(got.get(seen[i]))); });
  await O.saveOffice(f);
  const rest = seen.filter((b) => !got.has(b));
  return { content: `I've written it into **${f.title}**:\n\n${[...got].map(([b, v]) => `- ${b.slice(1, -1)}: **${v}**`).join("\n")}\n\n${rest.length ? `Still to fill in: ${rest.slice(0, 8).join(", ")}.` : "Every blank is filled in. It is ready to use."}`, office: { id: f.id, kind: f.kind, title: f.title } };
}
