// v2.94 Simchat: reading *bold*, _italic_, ~struck~, `code`, links and @names in a message (no page needed, so it is tested on its own).
const WORD = /[\p{L}\p{N}]/u;
const MARK = { "*": "strong", _: "em", "~": "s" };
/** Pure: a line as pieces: strings, or { tag, kids } / { url } / { code }. *bold* _italic_ ~struck~ `code`, links, @names. */
export function pieces(s, names = []) {
  const out = []; let text = ""; const push = (x) => { if (text) out.push(text); text = ""; out.push(x); };
  for (let i = 0; i < s.length; i++) {
    const c = s[i], open = i === 0 || !WORD.test(s[i - 1]);
    if (open && /^https?:\/\//i.test(s.slice(i, i + 8))) { const u = /^https?:\/\/[^\s<>"]+/i.exec(s.slice(i))[0].replace(/[.,;:!?)\]'*_~]+$/, ""); if (u.length > 10) { push({ url: u }); i += u.length - 1; continue; } }
    if (c === "`") { const e = s.indexOf("`", i + 1); if (e > i + 1) { push({ code: s.slice(i + 1, e) }); i = e; continue; } }
    if (MARK[c] && open && s[i + 1] && !/\s/.test(s[i + 1]) && s[i + 1] !== c) {
      let e = i + 1; while ((e = s.indexOf(c, e + 1)) > 0 && (/\s/.test(s[e - 1]) || (s[e + 1] && WORD.test(s[e + 1])))) { /* keep looking */ }
      if (e > i + 1) { push({ tag: MARK[c], kids: pieces(s.slice(i + 1, e), names) }); i = e; continue; }
    }
    if (c === "@" && open) { const n = names.find((x) => s.slice(i + 1, i + 1 + x.length) === x); if (n) { push({ at: n }); i += n.length; continue; } }
    text += c;
  }
  if (text) out.push(text); return out;
}
export const onlyEmoji = (s) => { const t = String(s).trim(); if (!t || t.length > 24 || /[\p{L}\p{N}]/u.test(t)) return false; const left = t.replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}\u200D\uFE0F\s]/gu, ""); return !left && [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(t.replace(/\s/g, ""))].length <= 3; };
/** The same words without their marks, for a one-line preview. */
export const plain = (s) => { const f = (p) => (typeof p === "string" ? p : p.url || p.code || (p.at ? `@${p.at}` : p.kids.map(f).join(""))); return pieces(String(s || "")).map(f).join(""); };
