// v2.96 The floating buttons (Simrah's portrait, the Qur'an) never sit on top of what you are reading or tapping. When something is
// under one of them it slips to the edge of the screen; where the page is empty it comes back out.
const FABS = ".chat-fab, .dn-quran-fab, .mm-fab, .bw-companion";
const BUSY = "a, button, input, select, textarea, label, summary, canvas, video, audio, iframe, [role=button], [role=tab], img, svg";
let timer = 0, on = false;

function covers(el) {
  // measured where it stands when it is out, not where it has slipped to
  const was = el.classList.contains("rest"); if (was) el.classList.remove("rest"); const r = el.getBoundingClientRect(); if (was) el.classList.add("rest");
  if (!r.width) return false;
  const pts = [[.5, .5], [.15, .2], [.85, .2], [.15, .85], [.85, .85], [.5, .1], [.1, .5]];
  return pts.some(([x, y]) => {
    const px = r.left + r.width * x, py = r.top + r.height * y;
    const hit = document.elementsFromPoint(px, py).find((n) => !n.closest(FABS + ", .fav-widget, .admin-fab, #toast"));
    if (!hit || hit === document.body || hit === document.documentElement) return false;
    if (hit.closest(BUSY)) return true;
    // words count only where the letters are, not in the empty end of a line
    for (const n of hit.childNodes) if (n.nodeType === 3 && n.data.trim()) { const g = document.createRange(); g.selectNodeContents(n); for (const b of g.getClientRects()) if (px > b.left - 6 && px < b.right + 6 && py > b.top - 4 && py < b.bottom + 4) return true; }
    return false;
  });
}
function look() { timer = 0; if (document.hidden) return; for (const el of document.querySelectorAll(FABS)) { const c = covers(el); if (el.classList.contains("rest") !== c) el.classList.toggle("rest", c); } }
const soon = (ms = 120) => { if (!timer) timer = setTimeout(look, ms); };
export function restFabs() {
  soon(60); setTimeout(soon, 900); setTimeout(soon, 2500);
  if (on) return; on = true;
  addEventListener("scroll", () => soon(), { passive: true, capture: true }); addEventListener("resize", () => soon()); addEventListener("click", () => setTimeout(soon, 350), true);
}
