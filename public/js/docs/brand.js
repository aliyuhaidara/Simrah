// v2.55 The Simrah template: one look for every document Simrah makes in chat (Word, PDF, PowerPoint).
// A teal cover band with the name, a title and date, teal headings, and "Prepared with Simrah" at the foot.
// "No template" skips all of it. Colours are hex without the #.
export const BRAND = { name: "Simrah", dark: "0B2A45", main: "0B7A8F", soft: "E6F3F6", muted: "5B6B80", font: "Calibri" };
const x = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** The cover at the top of a Word file: a shaded band with the name, the title, who and when, and a rule. */
export function coverXml(title, { author = "" } = {}) {
  const r = (t, o = "") => `<w:r><w:rPr>${o}</w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
  const band = `<w:p><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="${BRAND.main}"/><w:spacing w:before="0" w:after="240"/><w:ind w:left="120" w:right="120"/></w:pPr>${r("  SIMRAH", `<w:b/><w:color w:val="FFFFFF"/><w:spacing w:val="60"/><w:sz w:val="24"/>`)}</w:p>`;
  const ttl = `<w:p><w:pPr><w:spacing w:before="120" w:after="80" w:line="240" w:lineRule="auto"/></w:pPr>${r(title || "Document", `<w:b/><w:color w:val="${BRAND.dark}"/><w:sz w:val="48"/>`)}</w:p>`;
  const sub = `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="6" w:color="${BRAND.main}"/></w:pBdr><w:spacing w:after="360"/></w:pPr>${r([author, today()].filter(Boolean).join("  ·  "), `<w:color w:val="${BRAND.muted}"/><w:sz w:val="22"/>`)}</w:p>`;
  return band + ttl + sub;
}
/** Branded colours and font in a styles.xml string. */
export const brandStyles = (s) => s.replace(/0B1B33/g, BRAND.dark).replace(/1F3A5F/g, BRAND.main).replace(/Times New Roman/g, BRAND.font);
/** The foot line, put before the page number. */
export const footRun = `<w:r><w:rPr><w:color w:val="${BRAND.muted}"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">Prepared with Simrah  ·  Page </w:t></w:r>`;
