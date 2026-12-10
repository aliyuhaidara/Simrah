// v2.25 Bring your own draft. A thesis, journal article or publication the researcher already has (Word, PDF, text
// or Markdown; the text is read on their device) is split into its sections here, with no AI and no cost: headings
// such as "CHAPTER ONE", "1.2 Statement of the problem", "Abstract", "## Methods" or a short line in capitals start a
// new section. The reference list becomes library sources ([S1], [S2] ...) so the researcher can keep citing.

const WORDS = "one|two|three|four|five|six|seven|eight|nine|ten";
const KNOWN = /^(abstract|executive summary|summary|keywords?|acknowledg(e)?ments?|dedication|declaration|certification|approval page|preface|foreword|table of contents|contents|list of (tables|figures|abbreviations)|abbreviations|introduction|background( (of|to) the study)?|statement of (the )?problem|problem statement|research questions?|research hypothes[ie]s|hypothes[ie]s|aims? and objectives|objectives?( of the study)?|purpose of the study|significance of the study|scope( and limitations?)?( of the study)?|limitations?( of the study)?|delimitations?|definition of (key )?terms|operational definitions?|literature review|review of (related )?literature|theoretical framework|conceptual framework|empirical (review|studies)|research gap|methodology|research methodology|methods|materials and methods|research design|population( of the study)?|sample( size)?( and sampling( technique| procedure)?)?|sampling|instruments?( for data collection)?|data collection|validity( and reliability)?|reliability|data analysis|method of data analysis|ethical considerations|results|findings|data presentation|presentation of (data|results)|analysis|discussion|discussion of findings|summary(, | of )?(conclusions?)?.*|conclusions?|recommendations?|suggestions for further (studies|research)|contributions? to knowledge|implications|references|bibliography|works cited|appendix|appendices)\b/i;

const isRefHeading = (t) => /^(references|bibliography|works cited|reference list)\b/i.test(t);

/** Is this line a heading? Returns the heading text, or "". */
export function headingOf(line, next = "") {
  const s = String(line || "").trim();
  if (!s || s.length > 120) return "";
  const md = /^#{1,4}\s+(.+)$/.exec(s);
  if (md) return md[1].trim();
  if (new RegExp(`^chapter\\s+(\\d+|${WORDS}|[ivx]+)\\b`, "i").test(s)) {
    // "CHAPTER ONE" with the title on the next line: "CHAPTER ONE: INTRODUCTION"
    const n = String(next || "").trim();
    return n && n.length < 90 && !/[.!?]$/.test(n) && n === n.toUpperCase() && /[A-Z]/.test(n) ? `${s}: ${n}` : s;
  }
  if (/[.!?,;:]$/.test(s) && !/:$/.test(s)) return "";
  const numbered = /^(\d+(\.\d+){0,3})\.?\s+([A-Z][^.!?]{2,100})$/.exec(s);
  if (numbered && numbered[3].split(/\s+/).length <= 12) return s.replace(/:$/, "");
  const bare = s.replace(/^[ivx]+\.\s+/i, "").replace(/:$/, "");
  if (KNOWN.test(bare) && bare.split(/\s+/).length <= 9) return bare;
  const letters = s.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 4 && s === s.toUpperCase() && s.split(/\s+/).length <= 10 && !/\d{4}/.test(s)) return s.replace(/:$/, "");
  return "";
}

const tidy = (t) => String(t || "").replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
const titleCase = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(And|Of|The|In|On|For|To|A|An)\b/g, (m) => m.toLowerCase()).replace(/^./, (m) => m.toUpperCase()).replace(/\s([a-z])$/, (m) => m.toUpperCase()) : s);

/**
 * Splits a draft into sections. A level-1 heading (chapter, or a top-level known heading) starts a section; the
 * sub-headings inside it stay in its text as "## " lines so the editor shows them. Very long sections are split at a
 * sub-heading so each one stays well under what a section holds.
 */
export function splitDraft(text, { fileName = "" } = {}) {
  const lines = tidy(text).split("\n");
  const sections = [];
  let cur = { title: "", lines: [] };
  let refs = null; const refLines = [];
  const push = () => { const body = tidy(cur.lines.join("\n")); if (body.length > 20 || cur.title) sections.push({ title: cur.title || "Opening pages", body }); };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const hd = headingOf(line, lines[i + 1]);
    if (hd) {
      if (/^chapter\s/i.test(line.trim()) && hd !== line.trim()) i++; // the chapter's own title line was used
      if (isRefHeading(hd)) { push(); refs = { lines: refLines }; cur = { title: "", lines: [] }; continue; }
      const top = /^chapter\s/i.test(hd) || /^#\s/.test(line.trim()) || /^\d+\.?\s/.test(hd) && !/^\d+\.\d/.test(hd) || KNOWN.test(hd) && !refs && !cur.title.match(/^chapter/i);
      if (refs && (/^appendi/i.test(hd))) { refs = null; cur = { title: titleCase(hd), lines: [] }; continue; }
      if (refs) { refs.lines.push(line); continue; }
      if (top || !cur.title) { push(); cur = { title: titleCase(hd), lines: [] }; continue; }
      cur.lines.push("", `## ${titleCase(hd)}`, ""); continue;
    }
    (refs ? refs.lines : cur.lines).push(line);
  }
  push();
  // Keep sections a sensible size: anything over ~45,000 characters is split at its own sub-headings.
  const out = [];
  for (const s of sections) {
    if (s.body.length <= 45_000) { out.push(s); continue; }
    const parts = s.body.split(/\n(?=## )/);
    let acc = "", n = 1;
    for (const p of parts) { if ((acc + p).length > 45_000 && acc) { out.push({ title: `${s.title} (part ${n++})`, body: acc.trim() }); acc = ""; } acc += `\n${p}`; }
    if (acc.trim()) out.push({ title: n > 1 ? `${s.title} (part ${n})` : s.title, body: acc.trim() });
  }
  const references = refLines.length ? parseReferences(refLines.join("\n")) : [];
  const words = out.reduce((n, s) => n + s.body.split(/\s+/).filter(Boolean).length, 0);
  return { sections: out.filter((s) => s.body.length > 0).slice(0, 60), references, words, title: guessTitle(lines, fileName) };
}

function guessTitle(lines, fileName) {
  for (const l of lines.slice(0, 25)) {
    const s = l.trim();
    if (s.length > 15 && s.length < 220 && !headingOf(s) && !/^(by|a (thesis|dissertation|project)|submitted|department|faculty|school|university|matric|reg\.? ?no)/i.test(s)) return titleCase(s).replace(/[.:]$/, "");
  }
  return String(fileName || "").replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim();
}

/** One reference per entry: a line that starts with an author ("Okafor, C. (2019)..."), a number ([12], 12.) or a hanging indent. */
export function parseReferences(text) {
  const raw = tidy(text).split("\n").map((l) => l.trim()).filter(Boolean);
  const entries = [];
  const starts = (l) => /^(\[\d+\]|\d+\.\s)/.test(l) || /^[A-Z][A-Za-z'’\-]+,?\s+(?:[A-Z]\.|[A-Z][a-z]+)/.test(l) && /\(?\b(19|20)\d{2}[a-z]?\)?/.test(l.slice(0, 160));
  for (const l of raw) { if (!entries.length || starts(l)) entries.push(l); else entries[entries.length - 1] += ` ${l}`; }
  return entries.map((e) => e.replace(/^(\[\d+\]|\d+\.)\s*/, "").trim()).filter((e) => e.length > 25 && e.length < 1200).slice(0, 400).map((e) => {
    const year = (/\b(19|20)\d{2}\b/.exec(e) || [])[0] || null;
    const doi = (/(10\.\d{4,9}\/[^\s"'<>]+)/i.exec(e) || [])[1]?.replace(/[.,;)\]]+$/, "") || null;
    const authorsPart = e.split(/\(?\b(19|20)\d{2}/)[0].replace(/[(.,\s]+$/, "");
    const after = e.slice(e.indexOf(year || "") + (year ? year.length : 0)).replace(/^[a-z]?\)?[.,\s]*/, "");
    const title = (/^[“"]?([^.”"?!]{8,260}[?!]?)/.exec(after) || [])[1] || e.slice(0, 200);
    // "Bello, A., & Musa, K." → ["Bello, A.", "Musa, K."]; "Okafor, C." → ["Okafor, C."]; "Smith J, Lee K" → two names.
    const authors = authorsPart.replace(/\bet al\.?/i, "").split(/\s*(?:&|\band\b|;)\s*|(?<=\.)\s*,\s*(?=[A-Z][A-Za-z'’\-]+,)|,\s*(?=[A-Z][A-Za-z'’\-]+\s+[A-Z]{1,3}\b)/)
      .map((a) => a.trim().replace(/^,|,$/g, "").trim()).map((a) => (/^[A-Z][A-Za-z'’\-]+,\s*[A-Z]$/.test(a) ? `${a}.` : a)).filter((a) => a && a.length < 80 && /[A-Za-z]{2}/.test(a)).slice(0, 8);
    return { title: title.trim(), authors, year: year ? Number(year) : null, doi, citation: e };
  });
}
