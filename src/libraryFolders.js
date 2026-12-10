// Deterministic shelf suggestions shared by the public catalogue and its admin register.
// Admin edits are stored separately and take precedence over these hints.
const CATEGORY = {
  accounting: "Accounting & Finance", business: "Business & Management", economics: "Economics", law: "Law",
  computing: "Computing & IT", maths: "Mathematics & Statistics", science: "Science", engineering: "Engineering",
  health: "Health & Medicine", education: "Education", social: "Social Sciences", humanities: "Arts & Humanities",
  languages: "Languages", other: "General",
};
const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();

export function suggestCourseFolders(entry = {}) {
  const text = `${entry.institution || ""} ${entry.title || ""} ${entry.level || ""}`;
  const category = entry.school_key ? (entry.schoolSubject || "School subjects") : CATEGORY[entry.category] || CATEGORY.other;
  const org = /\bICAN\b|institute of chartered accountants of nigeria/i.test(text) ? "ICAN"
    : /\bACCA\b|association of chartered certified accountants/i.test(text) ? "ACCA"
      : /\bCFA\b|chartered financial analyst/i.test(text) ? "CFA"
        : /\bCIBN\b|chartered institute of bankers/i.test(text) ? "CIBN"
          : /\bCIPM\b|chartered institute of personnel management/i.test(text) ? "CIPM"
            : /\bANAN\b|association of national accountants/i.test(text) ? "ANAN"
              : /\bPMP\b|project management professional/i.test(text) ? "Project Management"
                : /\bCIMA\b|chartered institute of management accountants/i.test(text) ? "CIMA" : "";
  const folder = entry.school_key ? "Secondary School" : entry.section === "professional" || entry.audience === "professional" ? "Professional" : entry.section === "higher" ? "University & College" : category;
  const exam = org || clean(entry.institution) || category;
  let stage = clean(entry.level);
  if (!stage) {
    const m = /\b(foundation|skills|professional|strategic professional|applied knowledge|applied skills|level\s*[1-3]|part\s*[1-3]|stage\s*[1-3])\b/i.exec(text);
    stage = m?.[1] || "General";
  }
  // ICAN and similar programmes often identify their stage in the course title rather than the level field.
  if (/\bICAN\b|institute of chartered accountants of nigeria/i.test(text)) {
    const m = /\b(foundation|skills|professional)\b/i.exec(text);
    if (m) stage = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
  }
  return { folder: clean(folder), subfolder: clean(`${exam} · ${stage} · ${category}`), examBody: exam, stage, category, auto: true };
}
