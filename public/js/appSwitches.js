// v3.0 One switch for every app. Pure data and small functions, shared by the server (src/control.js), the page guard
// (main.js), the menus, Home, search and Administration → Apps and features.
//
// APP_PARTS are apps that had no switch of their own before. `part` names the app they belong to: when that one is off
// they are off too, unless an administrator gave the part to the person on their own page.

export const APP_PARTS = {
  liveTv: { label: "Live TV", part: "player", note: "Free news, documentary, children's and entertainment channels in Simrah Player. Uses no AI." },
  hausaTv: { label: "Hausa & Arewa TV", part: "liveTv", note: "The Hausa and northern Nigeria shelf in Live TV. Uses no AI." },
  liveSports: { label: "Live sports", part: "player", note: "Free sports channels and the match guide in Simrah Player. Uses no AI." },
  radio: { label: "Radio", part: "player", note: "Free radio stations, Nigeria first. Uses no AI." },
  docWriter: { label: "Writer", part: "docs", note: "Word documents, letters and reports, with templates. Works offline." },
  docSheets: { label: "Sheets", part: "docs", note: "Spreadsheets with formulas and charts. Works offline." },
  docSlides: { label: "Slides", part: "docs", note: "Presentations with ready-made designs. Works offline." },
  docPdf: { label: "PDF reader", part: "docs", note: "Read, edit, sign, stamp and watermark PDF files. Works offline." },
  docCompress: { label: "Compress files", part: "docs", note: "Make PDFs, photos, Word, PowerPoint and Excel files smaller, or fit a size limit. Works offline." },
  docImage: { label: "Image tools", part: "docs", note: "Compress, crop, resize and make passport photographs. Works offline." },
  library: { label: "Library", note: "A learner's courses, uploads and the course catalogue. When it is off, lessons already open from School hub keep working." },
  notes: { label: "Notes", note: "The page that keeps a learner's study notes together. Uses no AI." },
  ijmb: { label: "IJMB", note: "IJMB A-Level subjects, papers, mocks and points." },
  calculator: { label: "Calculator", note: "Scientific calculator with working. Uses no AI." },
  records: { label: "Study records", note: "Progress, scores and the printable study record. Uses no AI." },
  certsPage: { label: "Certifications", part: "career", note: "Certifications and memberships suggested to each person, such as ICAN, ACCA and CIPM." },
  cgpa: { label: "CGPA calculator", part: "career", note: "Works out a CGPA and the grades needed for the next class of degree. Uses no AI." },
  buildLab: { label: "Build Lab", part: "career", note: "Goals, ideas, sprints, habits and a portfolio." },
  videoStudio: { label: "Video Studio", part: "images", note: "Short videos made by the AI from a description. Each one uses the video model and AI credit." },
  bible: { label: "Bible", part: "myFaith", note: "The Bible with highlights, notes and audio, inside My Faith." },
  quran: { label: "Qur'an", part: "myDeen", note: "The Qur'an reader with recitation and translation, inside My Deen." },
  businessApp: { label: "Business", note: "The business workspace: sales, stock, invoices, money and brand. Business owners keep the chat, their plan and support when it is off." },
};

/** [address, switch]. The longest address that fits decides. An address with "?" also needs that part of the link. */
const PAGES = [
  ["/chat", "chat"], ["/business/chat", "chat"], ["/research/chat", "chat"], ["/messages", "gist"], ["/wallet", "wallet"],
  ["/player", "player"], ["/player?tab=tv", "liveTv"], ["/player?tab=tv&shelf=hausa", "hausaTv"], ["/player?tab=sports", "liveSports"], ["/player?tab=radio", "radio"],
  ["/open", "reader"], ["/translate", "translate"], ["/identify", "identify"], ["/library/news", "news"],
  ["/docs", "docs"], ["/docs/write", "docWriter"], ["/docs/sheet", "docSheets"], ["/docs/slides", "docSlides"], ["/docs/pdf", "docPdf"], ["/docs/compress", "docCompress"], ["/docs/image", "docImage"],
  ["/cv", "cvStudio"], ["/insight", "insight"], ["/audit", "audit"], ["/office", "office"], ["/simcut", "simcut"],
  ["=/library", "library"], ["/new", "library"], ["/catalogue", "library"], ["/notes", "notes"], ["/exam-kit", "examKit"], ["/ijmb", "ijmb"], ["/mark", "marking"],
  ["/calculator", "calculator"], ["/school", "school"], ["/find-courses", "uniCourses"], ["/solve", "quickSolve"], ["/recall", "recall"], ["/record", "records"],
  ["/cgpa", "cgpa"], ["/certs", "certsPage"], ["/focus", "focus"], ["/library/books", "reads"], ["/library/encyclopedia", "encyclopedia"], ["/skill-hub", "skillHub"],
  ["/image-studio", "images"], ["/studio/image", "images"], ["/studio/video", "videoStudio"], ["/code-studio", "coding"], ["/studio/code", "coding"], ["/3d-lab", "threeDLab"], ["/growth", "buildLab"],
  ["/games", "games"], ["/classes", "classCount"], ["/logbook", "logbook"], ["/recorder", "recorder"], ["/fieldwork", "fieldwork"], ["/payslip", "payslip"],
  ["/safe", "safe"], ["/scam", "scamShield"], ["/handshake", "handshake"], ["/ajo", "ajo"], ["/power", "powerPlan"], ["/health", "healthDesk"], ["/medical-desk", "healthDesk"],
  ["/law", "law"], ["/helpers", "helpers"], ["/chef", "chef"], ["/pro", "proCentre"], ["/promotion", "promotion"], ["/jobs", "career"], ["/goal", "career"],
  ["/faith", "myFaith"], ["/faith/bible", "bible"], ["/deen", "myDeen"], ["/deen/quran", "quran"], ["/circles", "circles"],
  ["/research", "research"], ["/business", "businessApp"], ["/business/profile", null], ["/business/plans", null], ["/business/support", null], ["/business/tools", null],
];

/** The switch for an address ("/player?tab=radio"), or null when nothing closes it. */
export function switchFor(href) {
  const [path, query = ""] = String(href || "").split("#")[0].split("?"), have = new URLSearchParams(query);
  let best = null, score = -1;
  for (const [at, key] of PAGES) {
    const exact = at[0] === "=", [p, q = ""] = at.slice(exact ? 1 : 0).split("?");
    if (path !== p && (exact || !path.startsWith(p + "/"))) continue;
    const need = [...new URLSearchParams(q)]; if (!need.every(([k, v]) => have.get(k) === v)) continue;
    const s = p.length * 10 + need.length; if (s > score) { best = key; score = s; }
  }
  return best;
}
/** May this address be opened with these switches ({ key: false } = off)? */
export const hrefOn = (href, features) => { const k = switchFor(href); return !k || features?.[k] !== false; };
/** Turns off every part whose app is off, except the ones in `keep` (given to this person). Changes and returns `f`. */
export function closeParts(f, keep = {}) {
  for (const [k, a] of Object.entries(APP_PARTS)) if (a.part && f[a.part] === false && keep[k] !== true) f[k] = false;
  return f;
}
export const partsOf = (key) => Object.keys(APP_PARTS).filter((k) => APP_PARTS[k].part === key);
