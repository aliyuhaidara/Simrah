// A .zip attached in chat becomes one text file: what is inside, then the contents of the readable files. All on the device.
import { readZip } from "./reader.js";

const TEXT = /\.(txt|md|markdown|csv|tsv|json|xml|html?|css|js|mjs|cjs|jsx|ts|tsx|py|java|kt|c|h|cpp|cs|php|rb|go|rs|swift|sql|sh|bat|ya?ml|toml|ini|cfg|conf|log|env\.example|vue|svelte|gradle|properties)$/i;
const DOC = /\.(pdf|docx|xlsx|pptx|odt|ods|odp|rtf|epub|doc|xls)$/i;
const JUNK = /(^|\/)(node_modules|\.git|__MACOSX|dist|build|vendor)\/|(^|\/)(\.DS_Store|Thumbs\.db)$|\.min\.(js|css)$|package-lock\.json$/i;
const SECRET = /(^|\/)(\.env|[^/]*\.(pem|key|p12|jks|keystore))$/i; // passwords and keys are never read out to the AI
const MAX_TOTAL = 60_000, MAX_EACH = 10_000, MAX_BYTES = 3 * 1048576, MAX_DOCS = 5;

export const isZip = (f) => /\.zip$/i.test(f.name || "") || /^application\/(zip|x-zip-compressed)$/.test(f.type || "");

export async function zipToText(file, openDoc) {
  let z;
  try { z = await readZip(await file.arrayBuffer()); } catch { throw new Error("This zip file is damaged or can't be opened."); }
  const names = z.names.filter((n) => !n.endsWith("/")), shown = names.filter((n) => !JUNK.test(n));
  if (!names.length) throw new Error("This zip file is empty.");
  const out = [`Contents of ${file.name} (${names.length} files${names.length > shown.length ? `, ${names.length - shown.length} build or system files left out` : ""}):`, ...shown.slice(0, 300).map((n) => `- ${n}`)];
  const skipped = []; let used = out.join("\n").length, docs = 0;
  for (const name of shown) {
    const text = TEXT.test(name), doc = DOC.test(name);
    if (!(text || doc) || SECRET.test(name) || used >= MAX_TOTAL || z.size(name) > MAX_BYTES || (doc && docs >= MAX_DOCS)) { skipped.push(name); continue; }
    try {
      let body;
      if (text) body = await z.text(name);
      else { docs++; body = String((await openDoc(new File([await z.get(name)], name.split("/").pop()))).text || ""); }
      body = body.replace(/\u0000/g, "");
      if (!body.trim()) { skipped.push(name); continue; }
      const part = body.slice(0, Math.min(MAX_EACH, MAX_TOTAL - used));
      out.push(`\n===== ${name} =====\n${part}${part.length < body.length ? "\n[cut short]" : ""}`); used += part.length;
    } catch { skipped.push(name); } // locked with a password, or a kind that can't be opened
  }
  if (skipped.length) out.push(`\nNot read (${skipped.length}): ${skipped.slice(0, 40).join(", ")}${skipped.length > 40 ? "…" : ""}`);
  return out.join("\n");
}
