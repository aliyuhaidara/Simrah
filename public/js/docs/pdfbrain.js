// v2.40 Simrah's own PDF engine: turns "put a DRAFT watermark", "rotate page 3", "highlight invoice" into an action.
// Pure and testable (no browser needed). The reader carries the action out on the phone; only questions about what the
// PDF says and that she can't answer from its text go to the AI.

/** "2-4, 7", "page 3", "first page", "last page", "this page", "all pages" → { pages: [1-based…] } or null. */
export function pageSpec(t, n, cur = 1) {
  const s = String(t).toLowerCase();
  if (/\b(all|every|each)\b.*\bpages?\b|\bwhole (pdf|document|file)\b|\beverything\b/.test(s)) return { pages: Array.from({ length: n }, (_, i) => i + 1), all: true };
  if (/\b(odd)\b/.test(s)) return { pages: Array.from({ length: n }, (_, i) => i + 1).filter((p) => p % 2) };
  if (/\b(even)\b/.test(s)) return { pages: Array.from({ length: n }, (_, i) => i + 1).filter((p) => p % 2 === 0) };
  const out = new Set();
  if (/\bfirst page\b/.test(s)) out.add(1);
  if (/\blast page\b/.test(s)) out.add(n);
  if (/\b(this|current) page\b|\bhere\b/.test(s)) out.add(cur);
  const m = s.match(/\bpages?\s+([\d\s,\-–to&and]+)/) || s.match(/\bp\.?\s*(\d[\d,\-–\s]*)/);
  if (m) for (const part of m[1].split(/[,&]|\band\b/)) {
    const r = part.match(/(\d+)\s*(?:-|–|to)\s*(\d+)/), one = part.match(/\d+/);
    if (r) { const a = Math.min(+r[1], +r[2]), b = Math.max(+r[1], +r[2]); for (let p = a; p <= b && p - a < 500; p++) out.add(p); }
    else if (one) out.add(+one[0]);
  }
  const pages = [...out].filter((p) => p >= 1 && p <= n).sort((a, b) => a - b);
  return pages.length ? { pages } : null;
}

const quoted = (t) => { const m = String(t).match(/["“”'‘’]([^"“”'‘’]{1,80})["“”'‘’]/); return m ? m[1].trim() : ""; };
const STAMPS = ["approved", "paid", "draft", "confidential", "urgent", "received", "rejected", "copy", "original", "void", "final", "sample", "completed", "reviewed"];

/**
 * pdfCommand("put a DRAFT watermark", { pages: 12, cur: 3 }) → { do: "watermark", text: "DRAFT" }
 * Returns null when it's beyond her (a question about the contents, or something she doesn't recognise).
 */
export function pdfCommand(text, ctx = {}) {
  const raw = String(text || "").trim(), t = raw.toLowerCase().replace(/\s+/g, " "), n = ctx.pages || 1, cur = ctx.cur || 1;
  if (!t) return null;
  const spec = () => pageSpec(t, n, cur);
  const q = quoted(raw);

  if (/\b(remove|delete|clear|take off|get rid of|no more)\b.*\bwater ?mark/.test(t)) return { do: "watermark", off: true, say: "Watermark removed." };
  if (/\bwater ?mark/.test(t)) {
    let w = q;
    if (!w) { const m = raw.match(/\b(?:put|add|place|stamp|make|insert)\s+(?:a\s+|an\s+|the\s+)?([A-Za-z0-9][^.,;!?]{0,30}?)\s+water ?mark/i) || raw.match(/\bwater ?mark(?:\s+(?:saying|that says|of|with|called|as|text))?\s*[:\-]?\s*([A-Za-z0-9][^.,;!?]{0,40})$/i); w = (m?.[1] || "").replace(/^(a|an|the)\s+/i, "").trim(); if (/^(on|to|in|across|over|for|it|this|every|all|each|the)\b/i.test(w) || /^(a|an|the)$/i.test(w)) w = ""; }
    if (!w) w = /confidential/.test(t) ? "CONFIDENTIAL" : /\bcopy\b/.test(t) ? "COPY" : "DRAFT";
    return { do: "watermark", text: w.toUpperCase().slice(0, 30), say: `Watermark “${w.toUpperCase().slice(0, 30)}” added across every page.` };
  }
  if (/\b(remove|delete|clear|take off|no more|hide)\b.*\bpage ?numbers?|\bunnumber\b/.test(t)) return { do: "numbers", off: true, say: "Page numbers removed." };
  if (/\bpage ?numbers?\b|\bnumber (the |all |my |every )?pages\b|\bpaginat/.test(t)) {
    const pos = /\btop\b/.test(t) ? "top" : "bottom", al = /\bleft\b/.test(t) ? "left" : /\bright\b/.test(t) ? "right" : "center";
    return { do: "numbers", pos, al, say: `Page numbers added at the ${pos} ${al}.` };
  }
  if (/\b(rotate|turn|flip)\b/.test(t) && !/\b(sign|text)\b/.test(t)) {
    const deg = /\b(180|upside)\b/.test(t) ? 180 : /\b(left|anti|counter|270)\b/.test(t) ? 270 : 90, sp = spec() || { pages: [cur] };
    return { do: "rotate", pages: sp.pages, deg, say: `Turned ${sp.all ? "every page" : sp.pages.length === 1 ? `page ${sp.pages[0]}` : `pages ${sp.pages.join(", ")}`}.` };
  }
  if (/\b(delete|remove|drop|discard|cut|get rid of)\b.*\bpages?\b/.test(t) || /\b(delete|remove) (the )?(first|last|this|current)\b/.test(t)) {
    const sp = spec(); if (!sp || sp.all) return { do: "say", say: "Which page? Say it like “delete page 3” or “delete pages 2-4”." };
    if (sp.pages.length >= n) return { do: "say", say: "That would remove every page. A PDF needs at least one." };
    return { do: "delete", pages: sp.pages, say: `Removed ${sp.pages.length === 1 ? `page ${sp.pages[0]}` : `pages ${sp.pages.join(", ")}`}. The original file isn't changed until you save.` };
  }
  if (/\b(extract|split|keep only|only keep|save only|pull out|separate)\b/.test(t)) {
    const sp = spec(); if (!sp || sp.all) return { do: "say", say: "Which pages? Say it like “extract pages 2-4”." };
    return { do: "extract", pages: sp.pages, say: `Made a new PDF with ${sp.pages.length === 1 ? `page ${sp.pages[0]}` : `pages ${sp.pages.join(", ")}`}.` };
  }
  if (/\b(merge|combine|join|append|attach)\b.*\b(pdf|file|document)s?\b|\badd (another|a) pdf\b/.test(t)) return { do: "merge", say: "Pick the PDF to add at the end." };
  if (/\b(add|insert|new)\b.*\b(blank|empty)\b.*\bpage|\bblank page\b/.test(t)) return { do: "blank", after: /\bfirst\b/.test(t) ? 1 : /\bthis\b|\bhere\b/.test(t) ? cur : n, say: "Added a blank page." };
  if (/\b(flatten|secure|safe|permanent(ly)?)\b.*\b(pdf|save|download|copy|redact)|\bflatten\b/.test(t)) return { do: "flatten", say: "Making a flattened copy where marked-out text can't be recovered." };
  if (/\b(redact|black ?out|hide|censor|cover|mask)\b/.test(t) && q) return { do: "mark", kind: "redact", find: q, say: `Blacked out “${q}” everywhere it appears.` };
  if (/\b(redact|black ?out|censor)\b/.test(t)) { const m = raw.match(/\b(?:redact|black ?out|censor|hide|cover|mask)\s+(?:the\s+|all\s+)?(?:word\s+)?(.{2,40})$/i); if (m) return { do: "mark", kind: "redact", find: m[1].trim(), say: `Blacked out “${m[1].trim()}” everywhere it appears.` }; }
  const rep = raw.match(/\b(?:replace|change|swap)\s+["“']?(.{1,60}?)["”']?\s+(?:with|to|by|into)\s+["“']?(.{1,60}?)["”']?\s*$/i);
  if (rep && !/\bpage|\bcolou?r\b/i.test(rep[1])) return { do: "replace", find: rep[1].trim(), to: rep[2].trim(), say: `Changed “${rep[1].trim()}” to “${rep[2].trim()}”.` };
  const mark = t.match(/\b(highlight|underline|strike ?through|strike out|cross out|mark)\b\s*(?:all |every |the |word |text |each )*(?:["“'])?(.{2,60}?)(?:["”'])?\s*$/);
  if (mark && !/\bpage\b/.test(mark[2])) {
    const kind = mark[1] === "underline" ? "ul" : /strike|cross/.test(mark[1]) ? "st" : "hl", colour = /\bgreen\b/.test(t) ? "#22c55e" : /\bpink\b/.test(t) ? "#f472b6" : /\bblue\b/.test(t) ? "#38bdf8" : /\bred\b/.test(t) ? "#ef4444" : "";
    const find = (q || mark[2]).replace(/\b(in|on)\s+(yellow|green|pink|blue|red)\b|\b(yellow|green|pink|blue|red)\b/g, "").replace(/\s+/g, " ").trim();
    if (find.length >= 2) return { do: "mark", kind, find, colour, say: `${kind === "hl" ? "Highlighted" : kind === "ul" ? "Underlined" : "Struck out"} “${find}” everywhere it appears.` };
  }
  for (const s of STAMPS) if (new RegExp(`\\b(stamp|mark|put|add|place)\\b.*\\b${s}\\b|\\b${s} stamp\\b`).test(t)) { const sp = spec() || { pages: [cur] }; return { do: "stamp", text: s.toUpperCase(), pages: sp.pages, say: `${s.toUpperCase()} stamped on ${sp.all ? "every page" : sp.pages.length === 1 ? `page ${sp.pages[0]}` : `pages ${sp.pages.join(", ")}`}.` }; }
  if (/\b(date stamp|stamp (the |today'?s )?date|add (the |today'?s )?date)\b/.test(t)) { const sp = spec() || { pages: [cur] }; return { do: "stamp", text: new Date().toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }), pages: sp.pages, say: "Date stamped." }; }
  if (/\b(sign|signature)\b/.test(t) && !/\bdesign\b/.test(t)) return { do: "sign", say: "Tap the page where your signature goes." };
  if (/\b(night|dark) (mode)?\b/.test(t)) return { do: "night", say: "Night mode toggled." };
  const go = t.match(/\b(?:go to|open|jump to|show|take me to|scroll to)\s+(?:the\s+)?(?:page\s+)?(\d+|first|last)\b(?:\s+page)?/);
  if (go) return { do: "goto", page: go[1] === "first" ? 1 : go[1] === "last" ? n : Math.min(n, Math.max(1, +go[1])), say: "Here it is." };
  const find = t.match(/^(?:find|search(?: for)?|look for|where (?:is|does|do)|locate)\s+["“']?(.{2,60}?)["”']?(?:\s+(?:appear|show|come up|in (?:this|the) (?:pdf|document|file)))?\s*\??$/);
  if (find && !/^(the )?(total|amount|date)/.test(find[1])) return { do: "find", q: find[1].trim(), say: `Searching for “${find[1].trim()}”.` };
  if (/\b(summar(y|ise|ize)|key (points|details)|what('s| is) (this|it) about|tl;?dr|overview)\b/.test(t)) return { do: "summary" };
  if (/\b(read|speak)\b.*\b(aloud|out loud|to me)\b|\bread (this|the) page\b/.test(t)) return { do: "aloud" };
  if (/\b(copy)\b.*\b(text)\b/.test(t)) return { do: "copy" };
  if (/\b(save|download|export)\b/.test(t) && !/\bonly\b/.test(t)) return { do: "save" };
  if (/\bundo\b/.test(t)) return { do: "undo" };
  if (/\b(how many pages|number of pages|page count)\b/.test(t)) return { do: "say", say: `This PDF has **${n} page${n === 1 ? "" : "s"}**.` };
  if (/\b(zoom in|bigger|larger|magnify)\b/.test(t)) return { do: "zoom", by: 1.25, say: "Zoomed in." };
  if (/\b(zoom out|smaller|shrink)\b/.test(t)) return { do: "zoom", by: 0.8, say: "Zoomed out." };
  return null;
}
