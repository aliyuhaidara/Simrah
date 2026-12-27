// v2.69 "Write my whole thesis" (since v2.77 the job itself is src/researchWriter.js; this file keeps the dataset loader and the chapter titles).
// v2.69 One job writes a complete thesis into a research project:
//   1. the library: if it holds fewer than 10 papers, real papers are found (OpenAlex) and added, so the review and the
//      references rest on real, citable work;
//   2. the experiment: a dataset (the researcher's own CSV, or a free public one) is downloaded, prepared and used to
//      compare several models with cross-validation and a held-out test set (src/experiment.js, on this server);
//   3. Chapters 1–5, each written by the research AI from the project, the library and (Chapter 4) ONLY the computed
//      numbers; 4. Appendices: the dataset, the full results, a Python script that repeats the experiment, the settings.
// The References list is built from the library when the project is exported, as for any project.
import { HttpError } from "./http.js";
import { DATASETS, parseCsv } from "./experiment.js";

const clip = (v, n) => String(v || "").trim().slice(0, n);
const PRIVATE = /^(localhost|.*\.local|.*\.internal|127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1|\[?f[cd])/i;

export const TITLES = {
  English: { ch1: "Chapter One: Introduction", ch2: "Chapter Two: Literature Review", ch3: "Chapter Three: Methodology", ch4: "Chapter Four: Results and Discussion", ch5: "Chapter Five: Summary, Conclusion and Recommendations", a: "Appendix A: Dataset", b: "Appendix B: Full Experimental Results", c: "Appendix C: Reproduction Script", d: "Appendix D: Experiment Settings" },
  Arabic: { ch1: "الفصل الأول: المقدمة", ch2: "الفصل الثاني: الإطار النظري والدراسات السابقة", ch3: "الفصل الثالث: منهجية البحث", ch4: "الفصل الرابع: النتائج ومناقشتها", ch5: "الفصل الخامس: الخلاصة والاستنتاجات والتوصيات", a: "الملحق (أ): البيانات", b: "الملحق (ب): النتائج التجريبية كاملة", c: "الملحق (ج): برنامج إعادة التجربة", d: "الملحق (د): إعدادات التجربة" },
  French: { ch1: "Chapitre 1 : Introduction", ch2: "Chapitre 2 : Revue de la littérature", ch3: "Chapitre 3 : Méthodologie", ch4: "Chapitre 4 : Résultats et discussion", ch5: "Chapitre 5 : Synthèse, conclusion et recommandations", a: "Annexe A : Données", b: "Annexe B : Résultats expérimentaux complets", c: "Annexe C : Script de reproduction", d: "Annexe D : Paramètres de l'expérience" },
};

/** Loads the dataset: the researcher's CSV text, a catalogue dataset, or an https link to a CSV. */
export async function loadDataset(spec = {}, fetcher = fetch) {
  if (spec.csv) return { name: clip(spec.name, 120) || "Researcher's dataset", data: parseCsv(String(spec.csv).slice(0, 15_000_000)), target: spec.target, cite: "", source: clip(spec.name, 120) || "data.csv" };
  const cat = DATASETS.find((d) => d.id === spec.id);
  const url = cat ? cat.url : clip(spec.url, 600);
  if (!url) throw new HttpError(400, "Choose a dataset, attach your own CSV, or paste a link to one.");
  let u; try { u = new URL(url); } catch { throw new HttpError(400, "That dataset link is not a valid address."); }
  if (u.protocol !== "https:" || PRIVATE.test(u.hostname)) throw new HttpError(400, "Use a public https link to a CSV file.");
  const res = await fetcher(u, { redirect: "follow", signal: AbortSignal.timeout(60_000), headers: { Accept: "text/csv,text/plain,*/*" } }).catch((e) => { throw new HttpError(502, `Couldn't download the dataset: ${e.message}.`); });
  if (!res.ok) throw new HttpError(502, `Couldn't download the dataset: the site answered ${res.status}.`);
  const text = await res.text();
  if (text.length > 15_000_000) throw new HttpError(413, "That dataset is larger than 15 MB. Use a smaller extract.");
  if (/^\s*<(!doctype|html)/i.test(text)) throw new HttpError(415, "That link opens a web page, not a CSV file.");
  return { name: cat?.title || u.pathname.split("/").pop(), data: parseCsv(text, { columns: cat?.columns || null }), target: spec.target || cat?.target, drop: cat?.drop || [], cite: cat?.cite || `Dataset retrieved from ${u.href}`, source: u.href, columns: cat?.columns || null };
}
