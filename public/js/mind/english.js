// v3.4 English help with no AI: "correct this sentence", "is this correct", "which is right". Every change is explained.
import { fixText } from "../docs/writebrain.js";

const says = (md, title) => ({ md, title, how: "english", followups: [] });
export function english(raw) {
  const s = String(raw).trim(); let m = /^(?:please |kindly |can you |help me )*(?:correct|fix|check|proofread|edit)(?: (?:the|this|my|these|following|grammar|english|sentences?|mistakes?|errors?|spelling|text|for me|in|of|and|punctuation))*\s*[:\-–]\s*([^]{6,1200})$/i.exec(s) || /^(?:please |kindly |can you |help me )*(?:correct|fix|check|proofread) (?:this|my|the)(?: following)? (?:sentence|grammar|english|text)[:,]?\s+["“']?([^]{8,1200}?)["”']?$/i.exec(s), ask = false;
  if (!m) { m = /^(?:is (?:this|the) (?:sentence|english|grammar) (?:correct|right|ok(?:ay)?)|is it correct to say|is this correct|can i say)\s*[?:,\-–]*\s*["“']?([^]{6,400}?)["”']?\s*\??$/i.exec(s); ask = !!m; }
  if (!m) { const w = /^(?:which (?:one )?is (?:correct|right)|which (?:sentence )?is correct)\s*[?:,\-–]*\s*["“']?([^]{4,200}?)["”']?\s+or\s+["“']?([^]{4,200}?)["”']?\s*\??$/i.exec(s); if (!w) return null; const n = (x) => fixText(x.trim()).notes?.length || 0, a = n(w[1]), b = n(w[2]); if ((a === 0) === (b === 0)) return null; const good = a === 0 ? w[1] : w[2], bad = fixText((a === 0 ? w[2] : w[1]).trim()); return says(`**${good.trim()}**\n\n${bad.notes.map((x) => `- ${x.why}.`).join("\n")}`, "Which is correct"); }
  const src = m[1].trim(), r = fixText(src), notes = r.notes || []; if (!r.changes) return says(ask ? "I see no mistake in it." : `I found nothing to change:\n\n> ${src}`, "Checked");
  const small = !notes.length; return says(`${ask ? (small ? "The grammar is right. With the small things put right:" : "Not quite. It should be:") : "**Corrected:**"}\n\n> ${r.text.split("\n").join("\n> ")}${notes.length ? `\n\n${notes.slice(0, 12).map((x) => `- *${x.from}* → **${x.to}**: ${x.why}.`).join("\n")}` : "\n\nOnly spelling, capitals or punctuation needed changing."}`, "Corrected");
}
