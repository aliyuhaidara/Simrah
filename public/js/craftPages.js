// v3.0 Movement for the places people use most, on top of craft.js:
//   an app opens out of its own icon        Apps, Home, Profile, Docs, Medical Desk
//   a message leaves from the box it was typed in   Simrah chat and Simchat
//   a person's picture travels to the top of the conversation   Simchat
//   the small player grows into the big one, and shrinks back   Simrah Player
//   a control answers the press             chat, players, readers and editors
// Nothing here is needed for a page to work, and nothing moves with "reduce motion" or Smooth mode on.
const EASE = "cubic-bezier(.2, .8, .2, 1)", SPRING = "cubic-bezier(.3, 1.3, .45, 1)";
const now = () => performance.now();
/** Looks once a frame, for `ms` at most, until `find` answers. */
const until = (find, ms, then) => { const end = now() + ms, look = () => { const x = find(); if (x) return then(x); if (now() < end) requestAnimationFrame(look); }; requestAnimationFrame(look); };
const onScreen = (r) => r.width > 0 && r.bottom > 0 && r.top < innerHeight;

/** Moves `el` from where `from` was to where it now stands. */
export function travel(el, from, { ms = 340, round = "" } = {}) {
  const r = el.getBoundingClientRect(); if (!r.width || !from?.width || !onScreen(r)) return null;
  const end = getComputedStyle(el).borderRadius;
  return el.animate([{ transformOrigin: "0 0", transform: `translate(${from.left - r.left}px, ${from.top - r.top}px) scale(${from.width / r.width}, ${from.height / r.height})`, borderRadius: round || end }, { transformOrigin: "0 0", transform: "none", borderRadius: end }], { duration: ms, easing: EASE });
}

/* ---------- an app opens out of its icon ---------- */
const DOORS = [[".ap-tile", ".ap-ic"], [".hh-row", ".fp-ic"], [".me-tile", ".me-tile-ico"], [".me-page .row-link", ".tt-ico"], [".dc2-new", "span"], [".dc2-file", ".dc2-th"], [".fav-tray a", "span"]];
let lastDoor = null; // { href, sel } of the tile that was opened, so Back lands on it
function openDoor(e) {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const a = e.target.closest?.("a[href][data-link]"), kind = a && DOORS.find(([s]) => a.matches(s)), ic = kind && a.querySelector(kind[1]);
  if (!ic || a.closest(".cx-no")) return;
  const url = new URL(a.href); if (url.origin !== location.origin || url.pathname + url.search === location.pathname + location.search) return;
  const r = ic.getBoundingClientRect(), s = getComputedStyle(ic), old = document.getElementById("main"); if (!onScreen(r)) return;
  const veil = document.createElement("div"); veil.className = "cx-door"; veil.setAttribute("aria-hidden", "true");
  const solid = !/rgba\(.*, 0(\.\d+)?\)|transparent/.test(s.backgroundColor), painted = /gradient/.test(s.backgroundImage);
  veil.style.background = painted ? s.backgroundImage : solid ? s.backgroundColor : "var(--surface)"; veil.style.color = painted || solid ? s.color : "var(--primary)";
  const pic = (ic.querySelector("svg, img") || ic).cloneNode(true); pic.removeAttribute("id"); pic.classList.add("cx-door-ic"); veil.append(pic); document.body.append(veil);
  const from = `inset(${r.top}px ${Math.max(0, innerWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${r.left}px round ${s.borderRadius})`;
  veil.animate([{ clipPath: from }, { clipPath: "inset(0px 0px 0px 0px round 0px)" }], { duration: 300, easing: EASE, fill: "forwards" });
  const cx = r.left + r.width / 2 - innerWidth / 2, cy = r.top + r.height / 2 - innerHeight / 2;
  pic.animate([{ transform: `translate(${cx}px, ${cy}px) scale(.42)` }, { transform: "none" }], { duration: 300, easing: EASE, fill: "both" });
  lastDoor = { href: a.getAttribute("href"), sel: kind[0], ic: kind[1] };
  const t0 = now(); let gone = false;
  const leave = () => { if (gone) return; gone = true; const f = veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: Math.max(0, 240 - (now() - t0)), easing: "ease-out", fill: "forwards" }); f.onfinish = f.oncancel = () => veil.remove(); setTimeout(() => veil.remove(), 700); };
  until(() => { const m = document.getElementById("main"); return m && m !== old && m.childElementCount; }, 850, leave); setTimeout(leave, 900);
}
function landBack() {
  const d = lastDoor; if (!d) return;
  until(() => [...document.querySelectorAll(`${d.sel}[href="${CSS.escape(d.href)}"]`)].find((a) => onScreen(a.getBoundingClientRect())), 900, (a) => { lastDoor = null; a.querySelector(d.ic)?.animate([{ scale: 1.5, opacity: 0.35 }, { scale: 1, opacity: 1 }], { duration: 360, easing: SPRING }); });
}

/* ---------- a message leaves from where it was typed ---------- */
const COMPOSERS = [[".ch-send:not(.stop)", ".ch-msg.me", ".ch-send"], [".msg-sendbtn", ".msg-b.me", ".msg-send"]];
function launch([, bubble], box) {
  const from = box.getBoundingClientRect(), count = document.querySelectorAll(bubble).length, before = [...document.querySelectorAll(bubble)].at(-1);
  until(() => { const l = document.querySelectorAll(bubble), last = l[l.length - 1]; return last && last !== before && l.length >= Math.max(1, count) ? last : null; }, 900, (el) => {
    const t0 = now(); let run = null, on = null;
    const play = (x) => { on = x; const r = x.getBoundingClientRect(); if (!onScreen(r)) return; const dy = Math.max(-40, Math.min(260, from.top - r.top)); run = x.animate([{ transform: `translateY(${dy}px) scale(.94)`, opacity: 0.55 }, { transform: "none", opacity: 1 }], { duration: 360, easing: EASE }); run.currentTime = now() - t0; };
    play(el);
    // both chats draw their list again while a message is on its way: the new copy carries on from there
    const keep = () => { if (now() - t0 > 340) return; const last = [...document.querySelectorAll(bubble)].at(-1); if (last && last !== on) play(last); requestAnimationFrame(keep); }; requestAnimationFrame(keep);
  });
}
function watchSend(e) {
  const key = e.type === "keydown";
  if (key && (e.key !== "Enter" || e.shiftKey || e.isComposing)) return;
  for (const c of COMPOSERS) {
    const btn = key ? null : e.target.closest?.(c[0]); if (!key && !btn) continue;
    const ta = key ? e.target : (btn.closest("form") || btn.parentElement?.parentElement || document).querySelector("textarea");
    if (!ta?.matches?.("textarea") || !ta.value.trim() || (key && !(ta.closest("form, .ch-compose") || ta.parentElement)?.querySelector(c[0]))) continue;
    return launch(c, ta);
  }
}

/* ---------- pictures and players that travel ---------- */
function watchTravel(e) {
  const row = e.target.closest?.("a.msg-row"), av = row?.querySelector(".msg-av");
  if (av && innerWidth < 900) { const r = av.getBoundingClientRect(), old = document.querySelector(".msg-conv"); until(() => { const c = document.querySelector(".msg-conv"); return c && c !== old && c.querySelector(".msg-av"); }, 900, (x) => travel(x, r)); }
}
let screenAt = null; // where the big player stood while it was open
export function initCraftPages(calm) {
  document.addEventListener("click", (e) => { if (calm()) return; openDoor(e); watchTravel(e); watchViews(e); watchSend(e); answer(e); }, true);
  document.addEventListener("keydown", (e) => { if (!calm()) watchSend(e); }, true);
  addEventListener("popstate", () => { if (!calm()) landBack(); });
  document.addEventListener("pointerdown", () => { const s = document.querySelector(".smp-screen"); if (s) screenAt = { r: s.getBoundingClientRect(), t: now() }; }, true);
  new MutationObserver((list) => {
    for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains("smp-mini") && !calm() && screenAt && now() - screenAt.t < 1500) { travel(n, screenAt.r, { ms: 380, round: "18px" }); screenAt = null; }
  }).observe(document.body, { childList: true });
}

/* ---------- what a tab shows comes in from the side of that tab ---------- */
const VIEWS = [[".hd-tabs", ".hd-body"], [".smp-tabs", ".smp-body"], [".od-tabs", ".od-sheet"], [".of-tabs", ".of-grid"]];
function watchViews(e) {
  const tile = e.target.closest?.(".hd-tile"), tab = !tile && e.target.closest?.("[role=tab], .of-tab, .od-tab"), row = tab?.parentElement, pair = tile ? VIEWS[0] : row && VIEWS.find(([r]) => row.matches(r)); if (!pair?.[1]) return;
  const all = row ? [...row.children] : [], was = all.findIndex((x) => x.matches(".on, [aria-selected=true]")), at = all.indexOf(tab); if (!tile && (was < 0 || was === at)) return;
  const side = tile ? 0 : Math.sign(at - was) * 22, body = document.querySelector(pair[1]), old = body?.firstElementChild, r = tile?.getBoundingClientRect();
  until(() => { const b = document.querySelector(pair[1]); return b?.firstElementChild && (b !== body || b.firstElementChild !== old) ? b : null; }, 700, (b) => {
    const a = b.getBoundingClientRect();
    b.animate(tile ? [{ transformOrigin: `${r.left + r.width / 2 - a.left}px ${Math.max(0, r.top + r.height / 2 - a.top)}px`, transform: "scale(.9)", opacity: 0 }, { transformOrigin: `${r.left + r.width / 2 - a.left}px ${Math.max(0, r.top + r.height / 2 - a.top)}px`, transform: "none", opacity: 1 }] : [{ transform: `translateX(${side}px)`, opacity: 0.2 }, { transform: "none", opacity: 1 }], { duration: 260, easing: EASE });
  });
}

/* ---------- a control answers the press ---------- */
const PRESS = ".smp-btn, .smp-mini-open, .smp-big, .sp-btn, .sp-big, .ch-send, .ch-plus, .ch-hb, .ch-tools button, .msg-sendbtn, .msg-mic, .call-btn, .ap-pin, .of-tb, .od-tool, .od-tools button, .pr-b, .dc-cbtn, .dc-mode, .dc-cmode, .me-icon-btn, .hd-view button";
function answer(e) {
  const mini = e.target.closest?.(".smp-mini-open")?.closest(".smp-mini");
  if (mini) { const r = mini.getBoundingClientRect(); until(() => document.querySelector(".smp-screen"), 1200, (s) => travel(s, r, { ms: 400, round: "18px" })); return; }
  const btn = e.target.closest?.(PRESS); if (!btn) return;
  setTimeout(() => { const ic = btn.isConnected && btn.querySelector("svg"); ic?.animate([{ scale: 0.72 }, { scale: 1 }], { duration: 260, easing: SPRING }); }, 30); // after the icon has changed (play to pause)
}
