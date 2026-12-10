// v2.40 "Ask Simrah" inside every editor: one chat-style sheet where you say what you want. Simrah's own engine does it
// first (instant, free, "Done on your phone"); only what is beyond her goes to the AI, and you see which one answered.
import { h, icon, toast, sheet, mdEl } from "../ui.js";

/**
 * openAssistant({ title, hint, chips, local, ai, snapshot, restore })
 *  local(text)  → { say, ... } when her engine did it (it has already changed the document), or null
 *  ai(text)     → Promise<{ say?, text?, apply?() }>  (called only when local returned null; omit when AI is off)
 *  snapshot()   → a copy of the document before a change;  restore(snap) puts it back (Undo)
 *  chips        → [[label, instruction], …] one-tap examples
 */
export function openAssistant({ title = "Ask Simrah", hint = "", chips = [], local, ai, snapshot, restore, first = "" }) {
  return sheet(title, (close) => {
    const log = h("div", { class: "sb-log", "aria-live": "polite" });
    const input = h("input", { class: "input", placeholder: hint || "Tell Simrah what you want…", enterkeyhint: "send", autocomplete: "off", "aria-label": "Tell Simrah what you want" });
    const form = h("form", { class: "sb-form", onsubmit: (e) => { e.preventDefault(); const t = input.value.trim(); if (t) { input.value = ""; run(t); } } }, input, h("button", { class: "btn", type: "submit", "aria-label": "Send" }, icon("send")));
    const bubble = (who, ...kids) => { const b = h("div", { class: `sb-m ${who}` }, ...kids); log.append(b); log.scrollTop = log.scrollHeight; return b; };
    const badge = (t, ai2) => h("small", { class: `sb-badge${ai2 ? " ai" : ""}` }, icon(ai2 ? "sparkle" : "bolt"), t);
    const run = async (text) => {
      bubble("me", text);
      let snap = null; try { snap = snapshot?.(); } catch { /* no undo for this one */ }
      let r = null;
      try { r = (await local?.(text)) || null; } catch (e) { console.error("[simrah local]", e); r = null; }
      if (r) {
        if (r.close) setTimeout(close, 650);
        const undo = snap !== null && snap !== undefined && r.wrote !== false && restore ? h("button", { type: "button", class: "chip", onclick: (e) => { restore(snap); e.currentTarget.remove(); toast("Undone."); } }, icon("refresh"), "Undo") : null;
        bubble("bot", mdEl(r.say || "Done."), h("div", { class: "row wrap sb-row" }, badge("Done on your phone · no AI"), undo)); return;
      }
      if (!ai) { bubble("bot", mdEl("I can't do that one on the phone yet. Try putting it another way, or tap one of the examples.")); return; }
      const wait = bubble("bot", h("span", { class: "ch-dots" }, h("i"), h("i"), h("i")), h("small", { class: "muted" }, " That one needs Simrah's AI…"));
      try {
        const a = await ai(text);
        const kids = [];
        if (a.say) kids.push(mdEl(a.say));
        if (a.text) kids.push(h("div", { class: "sb-prev" }, mdEl(a.text)));
        const row = h("div", { class: "row wrap sb-row" }, badge("Simrah's AI", true));
        if (a.apply) row.append(h("button", { type: "button", class: "btn small", onclick: (e) => { let s2 = null; try { s2 = snapshot?.(); } catch { /* none */ } a.apply(); e.currentTarget.replaceWith(restore && s2 != null ? h("button", { type: "button", class: "chip", onclick: (ev) => { restore(s2); ev.currentTarget.remove(); toast("Undone."); } }, icon("refresh"), "Undo") : h("small", { class: "muted" }, "Done.")); } }, icon("check"), a.applyLabel || "Use it"));
        if (a.text) row.append(h("button", { type: "button", class: "chip", onclick: async () => { await navigator.clipboard?.writeText(a.text); toast("Copied."); } }, icon("copy"), "Copy"));
        wait.replaceChildren(...kids, row);
      } catch (e) { wait.replaceChildren(h("p", { class: "notice small" }, e.message || "Simrah couldn't do that just now.")); }
    };
    if (first) bubble("bot", mdEl(first));
    const chipRow = h("div", { class: "sb-chips" }, chips.map(([l, t]) => h("button", { type: "button", class: "chip", onclick: () => run(t || l) }, l)));
    setTimeout(() => input.focus(), 50);
    return h("div", { class: "sb" }, log, chips.length ? chipRow : null, form, h("small", { class: "muted sb-foot" }, "Simrah does everyday jobs on your phone for free. Only the hard ones use AI."));
  }, { cls: "dc-sheet sb-sheet" });
}
