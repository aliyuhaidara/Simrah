// v1.32.2 Some PDFs carry fonts without a proper character map, so the text comes out shifted: every character is 29
// places early ("0DDOLN V0XZDWWD" for "Maalik sMuwatta"). Simrah couldn't read such a book, so its chapters stayed in
// the basic version. This spots shifted text and puts it right. It never touches text that reads well already.
const COMMON = new Set(("the of and to in a is that it was he for on as with his be at by i this had not are but from or have an they which you " +
  "were her she there been one all we their has would when if so no will what can who more said about them may into then some him than " +
  "its upon these could only also other any should our shall over such those after most did do my your me us very how must before where " +
  "through say peace allah prophet messenger god book chapter narrated malik abu ibn said told heard man people").split(" "));

/** How much of a text is everyday English words (0 to 1). */
export function englishScore(text) {
  const words = String(text || "").toLowerCase().match(/[a-z]+/g) || [];
  return words.length ? words.filter((w) => COMMON.has(w)).length / words.length : 0;
}

/** Moves every shifted character 29 places on. A real space stays a space. */
export const unshift = (text) => String(text || "").replace(/[\x03-\x1f\x21-\x61]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 29));

const ascii = (s) => s.replace(/[^\x03-\x1f\x21-\x7e]/g, "");
/** One line looks shifted: once moved, its characters are nearly all letters, and they weren't lowercase before. */
function lineShifted(line) {
  const a = ascii(line);
  if (a.length < 2) return false;
  const lower = (a.match(/[a-z]/g) || []).length / a.length;
  const fixed = ascii(unshift(line));
  const letters = (fixed.match(/[A-Za-z]/g) || []).length / fixed.length;
  return lower < 0.4 && letters >= 0.75 && englishScore(unshift(line)) >= englishScore(line);
}

/** Whether a whole text (or a list of lines) was shifted. */
export function isShifted(lines) {
  const sample = (Array.isArray(lines) ? lines : String(lines || "").split("\n")).join(" ").slice(0, 20000);
  if (sample.replace(/\s/g, "").length < 8) return false;
  const before = englishScore(sample), after = englishScore(unshift(sample));
  return before < 0.06 && after >= 0.12;
}

/**
 * Puts shifted lines right. `shifted` is whether the document as a whole was (decided once for the whole book, so a
 * short heading is judged with the rest of its book). Lines that read well are left as they are.
 */
export function fixLines(lines, shifted = isShifted(lines)) {
  if (!shifted) return lines;
  return lines.map((l) => {
    // A chapter title Simrah split carries her own " (part 2)", which was never shifted.
    const [, head, tail] = /^(.*?)((?: \(part \d+\))?)$/.exec(l);
    return lineShifted(head) ? unshift(head) + tail : l;
  });
}

/** The same for a stored text: line by line. Returns the text unchanged when it wasn't shifted. */
export function fixText(text, shifted) {
  const lines = String(text || "").split("\n");
  return fixLines(lines, shifted ?? isShifted(lines)).join("\n");
}
