// v2.43 Course codes read with no AI. Nigerian universities, polytechnics and colleges write a course as a
// department prefix and a number ("CSC 201", "ECO-102", "GST111"). The first digit is the year (level), and by the
// usual convention an odd last digit is a first-semester course and an even one a second-semester course. The
// prefix usually names the department. This is a guess the learner can correct, never a fact the AI is paid to find.

export const PREFIXES = {
  ACC: "Accounting", ADM: "Business Administration", AEB: "Agricultural Economics", AGR: "Agriculture", AGE: "Agricultural Engineering", ANA: "Anatomy", ANP: "Animal Production",
  ARC: "Architecture", BAM: "Business Administration", BCH: "Biochemistry", BIO: "Biology", BOT: "Botany", BUS: "Business Administration", CEN: "Civil Engineering", CHE: "Chemical Engineering",
  CHM: "Chemistry", CIT: "Computer Science", CIV: "Civil Engineering", CLS: "Classics", COM: "Computer Science", CPE: "Computer Engineering", CRS: "Christian Religious Studies", CSC: "Computer Science",
  CVE: "Civil Engineering", CYB: "Cyber Security", DEN: "Dentistry", ECE: "Electrical and Electronics Engineering", ECO: "Economics", EDU: "Education", EEE: "Electrical and Electronics Engineering",
  EEG: "Electrical Engineering", EGR: "Engineering", ELE: "Electrical Engineering", EMT: "Environmental Management", ENG: "English", ENT: "Entrepreneurship", ESM: "Estate Management", FIN: "Banking and Finance",
  FRE: "French", FST: "Food Science and Technology", GEO: "Geography", GES: "General Studies", GLY: "Geology", GNS: "General Studies", GST: "General Studies", HAU: "Hausa", HIS: "History",
  ICT: "Information and Communication Technology", IFT: "Information Technology", IRS: "Islamic Studies", ISL: "Islamic Studies", IGB: "Igbo", INS: "Insurance", JRN: "Mass Communication", LAW: "Law",
  LIN: "Linguistics", LIS: "Library and Information Science", MAC: "Mass Communication", MAT: "Mathematics", MCB: "Microbiology", MCM: "Mass Communication", MEC: "Mechanical Engineering", MED: "Medicine and Surgery",
  MEE: "Mechanical Engineering", MKT: "Marketing", MTH: "Mathematics", MUS: "Music", NSC: "Nursing", NUR: "Nursing", PHA: "Pharmacy", PHM: "Pharmacy", PHL: "Philosophy", PHS: "Physiology", PHY: "Physics",
  PIO: "Physiology", PLS: "Political Science", POL: "Political Science", PSC: "Political Science", PSY: "Psychology", PUB: "Public Administration", PAD: "Public Administration", QTS: "Quantity Surveying",
  SEN: "Software Engineering", SOC: "Sociology", STA: "Statistics", STT: "Statistics", SUR: "Surveying and Geoinformatics", THA: "Theatre Arts", URP: "Urban and Regional Planning", VET: "Veterinary Medicine",
  YOR: "Yoruba", ZOO: "Zoology",
};

/**
 * Reads "CSC 201", "csc201 Computer Programming I", "ECO-102: Principles of Economics". Returns null when there is
 * no code. { code: "CSC 201", prefix, number, level: "200 Level", semester: "First"|"Second", programme, title }. Pure.
 */
export function parseCourseCode(input) {
  const m = /\b([A-Za-z]{2,4})\s*[-/.]?\s*(\d)(\d{2})([A-Za-z]?)\b\s*[:\-–—]?\s*(.*)$/.exec(String(input || "").trim());
  if (!m) return null;
  const prefix = m[1].toUpperCase(), year = Number(m[2]), last = Number(m[3][1]);
  if (year < 1 || year > 8) return null;
  return {
    code: `${prefix} ${m[2]}${m[3]}${m[4].toUpperCase()}`, prefix, number: `${m[2]}${m[3]}`,
    level: `${year}00 Level`, semester: last % 2 ? "First" : "Second",
    programme: PREFIXES[prefix] || "", title: m[5].replace(/\s+/g, " ").trim().slice(0, 140),
  };
}

/** "Year 2" / "2nd year" / "200L" / "200 level" → "200 Level"; anything else is kept as written. Pure. */
export function levelFromYear(v) {
  const t = String(v || "").trim();
  const y = /^(?:year\s*)?(\d)(?:st|nd|rd|th)?(?:\s*year)?$/i.exec(t) || /^(\d)00\s*(?:l|lvl|level)?$/i.exec(t);
  return y ? `${y[1]}00 Level` : t;
}

/** Credentials (certifications and licensing exams) are built as exam preparation, not a semester course. */
export const CREDENTIAL_LEVELS = ["Professional certification", "Professional licence"];
export const isCredential = (level) => CREDENTIAL_LEVELS.includes(String(level || ""));
