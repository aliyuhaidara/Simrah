// Dependency-free syntax colouring, shared by SIMCODE and the Coding Agent chat. Output is escaped HTML.
export const extOf = (n) => (n.split(".").pop() || "").toLowerCase();
export const LANG = { js: "js", mjs: "js", ts: "js", jsx: "js", tsx: "js", json: "js", html: "html", htm: "html", css: "css", py: "py", sql: "sql", md: "md", txt: "txt", svg: "html", xml: "html" };
const KW = {
  js: "const let var function return if else for while do switch case break continue new class extends import export from default async await try catch finally throw typeof instanceof in of this super null undefined true false void yield delete interface type enum",
  py: "def return if elif else for while in not and or is None True False class import from as try except finally raise with lambda pass break continue yield global nonlocal async await",
  sql: "select from where insert into values update set delete create table drop alter join left right inner outer on group by order having limit as and or not null primary key foreign references distinct union count sum avg min max like in between case when then else end",
};
export const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export function tokenize(src, lang) {
  if (lang === "html") {
    return esc(src).replace(/(&lt;!--[\s\S]*?--&gt;)|(&lt;\/?)([a-zA-Z][\w-]*)([^&]*?)(\/?&gt;)/g, (m, c, o, tag, attrs, e) => c ? `<i class="tk-c">${c}</i>` :
      `<i class="tk-p">${o}</i><i class="tk-k">${tag}</i>${attrs.replace(/([\w:-]+)(=)(&quot;[^&]*?&quot;|"[^"]*"|'[^']*')/g, '<i class="tk-a">$1</i>$2<i class="tk-s">$3</i>')}<i class="tk-p">${e}</i>`);
  }
  if (lang === "css") {
    return esc(src).replace(/(\/\*[\s\S]*?\*\/)|("[^"\n]*"|'[^'\n]*')|(#[0-9a-fA-F]{3,8}\b)|(-?\d+\.?\d*(?:px|em|rem|%|vh|vw|s|ms|deg)?\b)|([\w-]+)(?=\s*:)|(@[\w-]+)/g, (m, c, s, hex, n, p, at) =>
      c ? `<i class="tk-c">${m}</i>` : s ? `<i class="tk-s">${m}</i>` : hex || n ? `<i class="tk-n">${m}</i>` : p ? `<i class="tk-a">${m}</i>` : `<i class="tk-k">${m}</i>`);
  }
  if (lang === "js" || lang === "py" || lang === "sql") {
    const kw = new RegExp(`\\b(?:${KW[lang].split(" ").join("|")})\\b`, lang === "sql" ? "gi" : "g");
    const cm = lang === "py" ? "#[^\\n]*" : lang === "sql" ? "--[^\\n]*" : "\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/";
    const rx = new RegExp(`(${cm})|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|(\\b\\d+\\.?\\d*\\b)|([A-Za-z_$][\\w$]*)(?=\\()|([A-Za-z_$][\\w$]*)`, "g");
    return esc(src).replace(rx, (m, c, s, n, fn, w) => c ? `<i class="tk-c">${m}</i>` : s ? `<i class="tk-s">${m}</i>` : n ? `<i class="tk-n">${m}</i>` : fn ? (kw.test(fn) ? (kw.lastIndex = 0, `<i class="tk-k">${m}</i>`) : `<i class="tk-f">${m}</i>`) : (kw.test(w) ? (kw.lastIndex = 0, `<i class="tk-k">${m}</i>`) : m));
  }
  return esc(src);
}
