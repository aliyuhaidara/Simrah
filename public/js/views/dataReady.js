// v3.4 My data and offline: what is ready to open with no internet, and what was changed offline and waits to be sent.
import { confirmDialog, h, icon, plural, toast } from "../ui.js";
import { fmtData } from "../datameter.js";
import { online } from "../offline.js";
import { again, forget, list, sendAll } from "../outbox.js";
import { checkSaved, makeReady, partsFor, stateOf } from "../offlineReady.js";

const when = (t) => { const d = new Date(t), n = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5); return n <= 0 ? `today at ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : n === 1 ? "yesterday" : n < 14 ? `${n} days ago` : d.toLocaleDateString([], { day: "numeric", month: "short" }); };

/** The few words that tell one waiting change from another. */
const about = (x) => { const b = x.body || {}, t = b.items?.map((i) => i.item).join(", ") || b.text || b.title || b.ref || b.mood || (b.minutes ? `${b.minutes} minutes` : "") || (b.done === true ? "ticked" : b.done === false ? "unticked" : ""); return String(t).replace(/\s+/g, " ").slice(0, 60); };

export function readyCard({ user, features, courses = 0 }) {
  const parts = partsFor(user, features), rows = new Map(), info = new Map();
  const count = h("b", { class: "rd-n" }, "…"), line = h("p", { class: "rd-line" }), bar = h("div", { class: "rd-bar", hidden: true }, h("i")), all = h("button", { class: "btn block", type: "button" }), body = h("div", { class: "rd-list" });
  const ring = h("span", { class: "rd-ring", "aria-hidden": "true" }, count);
  const card = h("section", { class: "card rd" }, h("div", { class: "rd-top" }, ring, h("div", null, h("h3", null, "Ready without internet"), line)), bar, all, body);
  let ctrl = null;

  const summary = () => {
    const ready = parts.filter((p) => info.get(p.id)?.state === "ready"), left = parts.filter((p) => info.get(p.id)?.state !== "ready"), kb = left.reduce((n, p) => n + p.size, 0);
    count.textContent = `${ready.length}/${parts.length}`;
    ring.style.setProperty("--p", `${Math.round((ready.length / parts.length) * 100)}%`);
    line.textContent = !left.length ? `Every part of Simrah you use opens with no signal${courses ? `, and so do ${plural(courses, "course")}` : ""}.` : ready.length ? `${plural(ready.length, "part")} open with no signal. The rest need ${fmtData(kb * 1024)} once.` : `Get Simrah ready now, about ${fmtData(kb * 1024)}, and it opens with no signal.`;
    all.hidden = !left.length && !ctrl;
    all.replaceChildren(icon(ctrl ? "stop" : "download"), ctrl ? "Stop" : `Get everything ready (${fmtData(kb * 1024)})`);
    all.classList.toggle("ghost", !!ctrl);
  };
  const row = (p) => {
    const s = info.get(p.id) || { state: "none" }, el = h("div", { class: `rd-row ${s.state}` },
      h("span", { class: "rd-ic" }, icon(p.icon)),
      h("span", { class: "rd-t" }, h("b", null, p.name), h("small", null, s.busy ? s.busy : s.error || (s.state === "ready" && s.at ? `Fetched ${when(s.at)}` : p.note))),
      s.busy ? h("span", { class: "rd-spin", role: "status", "aria-label": "Fetching" })
        : s.state === "ready" ? h("span", { class: "rd-ok" }, icon("check"), "Ready")
          : h("button", { class: "btn soft small", type: "button", "aria-label": `Get ${p.name}`, onclick: () => get([p]) }, `Get ${fmtData(p.size * 1024)}`));
    rows.get(p.id)?.replaceWith(el); rows.set(p.id, el); return el;
  };
  const look = async (p) => { info.set(p.id, await stateOf(p)); row(p); };
  async function get(which) {
    if (!online()) return toast("You're offline. Connect once, best on Wi-Fi, and Simrah gets ready.");
    if (ctrl) return;
    ctrl = new AbortController(); bar.hidden = false; bar.firstChild.style.width = "0"; summary();
    let failed = 0;
    for (const [i, p] of which.entries()) {
      if (ctrl.signal.aborted) break;
      info.set(p.id, { ...info.get(p.id), busy: "Fetching…" }); row(p);
      try { await makeReady(p.id, { signal: ctrl.signal, onProgress: (d, t) => { bar.firstChild.style.width = `${Math.round(((i + d / Math.max(1, t)) / which.length) * 100)}%`; } }); await look(p); if (info.get(p.id).state !== "ready" && !ctrl.signal.aborted) { failed++; info.get(p.id).error = "Some of it couldn't be fetched. Try again."; row(p); } }
      catch (e) { if (ctrl.signal.aborted) { await look(p); break; } failed++; await look(p); info.get(p.id).error = e.message || "Couldn't be fetched just now."; row(p); }
      bar.firstChild.style.width = `${Math.round(((i + 1) / which.length) * 100)}%`; summary();
    }
    const stopped = ctrl.signal.aborted; ctrl = null; bar.hidden = true; summary();
    navigator.storage?.persist?.().catch(() => {});
    toast(stopped ? "Stopped. What was fetched stays." : failed ? `${plural(failed, "part")} couldn't be fetched in full. Try again later.` : which.length > 1 ? "Simrah is ready for a day with no internet" : `${which[0].name} is ready`, failed && !stopped ? "bad" : undefined);
  }
  all.onclick = () => (ctrl ? ctrl.abort() : get(parts.filter((p) => info.get(p.id)?.state !== "ready")));

  const fix = h("button", { class: "btn ghost small", type: "button", onclick: async () => {
    fix.disabled = true; fix.replaceChildren(icon("refresh"), "Checking…");
    try {
      const r = await checkSaved({ onProgress: (d, t) => { fix.lastChild.textContent = `Checking ${Math.round((d / t) * 100)}%`; } });
      toast(r.missing ? `${plural(r.missing, "file")} couldn't be fetched. Try again with a better signal.` : r.fetched || r.removed ? `Repaired: ${plural(r.fetched, "file")} fetched again, ${r.removed} broken copies removed` : `All ${r.looked} saved files are fine`, r.missing ? "bad" : undefined);
      for (const p of parts) await look(p); summary();
    } catch { toast("The check needs a connection. Try again when you're back online."); }
    fix.disabled = false; fix.replaceChildren(icon("shield"), "Check and repair");
  } }, icon("shield"), "Check and repair");
  const safe = h("small", { class: "muted" });
  navigator.storage?.persisted?.().then((on) => { safe.textContent = on ? "Your phone keeps these files even when it is nearly full." : "Your phone may clear these files when it is nearly full. Adding Simrah to the Home Screen helps keep them."; }).catch(() => {});
  (async () => {
    await Promise.all(parts.map(async (p) => info.set(p.id, await stateOf(p))));
    const done = parts.filter((p) => info.get(p.id).state === "ready"), left = parts.filter((p) => info.get(p.id).state !== "ready");
    const box = done.length ? h("details", { class: "rd-done", open: !left.length }, h("summary", null, icon("check"), h("span", null, plural(done.length, "part"), " ready"), icon("down")), ...done.map(row)) : null;
    body.replaceChildren(...left.map(row), ...(box ? [box] : []), h("div", { class: "rd-foot" }, fix, safe));
    summary();
  })();
  summary();
  return card;
}

/** What was changed offline: sent by itself when the internet is back, and shown here until then. Null when nothing waits. */
export async function waitingCard(redraw) {
  const items = await list().catch(() => []);
  if (!items.length) return null;
  const bad = items.filter((x) => x.failed).length;
  const send = h("button", { class: "btn small", type: "button", onclick: async () => {
    if (!online()) return toast("You're offline. These are sent by themselves when the internet is back.");
    send.disabled = true; const r = await sendAll();
    toast(r.stop === "server" ? "The server didn't answer. They stay here and are tried again." : r.sent ? `${plural(r.sent, "change")} sent` : "Nothing could be sent just now", r.sent ? undefined : "bad"); redraw();
  } }, icon("send"), "Send now");
  return h("section", { class: "card rd-wait" },
    h("div", { class: "rd-whead" }, h("h3", null, items.length > bad ? `${plural(items.length - bad, "change")} waiting to be sent` : `${plural(bad, "change")} not accepted`), items.length > bad ? send : null),
    h("p", { class: "muted small" }, "Made on this phone with no internet. They are sent in order when the internet is back, even if Simrah is closed on most Android phones."),
    ...items.map((x) => h("div", { class: "rd-w" + (x.failed ? " bad" : "") }, h("span", { class: "rd-t" }, h("b", null, x.title), h("small", null, x.failed ? `Not accepted: ${x.failed}` : `${about(x) ? about(x) + ", " : ""}changed ${when(x.at)}`.replace(/^./, (c) => c.toUpperCase()))),
      x.failed ? h("button", { class: "btn soft small", type: "button", onclick: async () => { if (!online()) return toast("You're offline. Try again when the internet is back."); await again(x.n); redraw(); } }, "Try again") : null,
      h("button", { class: "icon-btn", type: "button", "aria-label": `Remove this change: ${x.title}`, onclick: async () => { if (await confirmDialog("Remove this change?", `"${x.title}", changed ${when(x.at)}, will not be sent.`, "Remove", true)) { await forget(x.n); redraw(); } } }, icon("trash")))));
}
