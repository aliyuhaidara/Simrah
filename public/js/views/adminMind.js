// v3.4 Administration → Simrah → Her mind: what Simrah answers by herself, what she has learned, and the say you have in it.
import { api } from "../api.js";
import { confirmDialog, h, icon, mdEl, sheet, skeleton, toast } from "../ui.js";

const many = (n, one, more = `${one}s`) => `${Number(n || 0).toLocaleString("en-GB")} ${n === 1 ? one : more}`;
const FROM = { admin: "Taught by you", ai: "From the AI", lesson: "From a lesson", built: "Came with Simrah" };
const day = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const TABS = [["wait", "Waiting for you"], ["gaps", "Couldn't answer"], ["taught", "Taught"], ["learned", "Learned"], ["built", "Built in"]];

export async function adminMind({ main, setTitle }) {
  setTitle("Her mind", "/admin"); const page = h("div", { class: "stack mi-page rise" }); main.replaceChildren(page); page.append(skeleton());
  let d = await api.get("/api/admin/mind", { noOffline: true }), tab = d.wait ? "wait" : d.gaps ? "gaps" : "taught", find = "", at = 0, items = [], more = false, last = "";
  const top = h("section", { class: "mi-top" }), list = h("div", { class: "mi-list" }), tabs = h("div", { class: "mi-tabs", role: "tablist" }), rules = h("details", { class: "mi-rules" });
  const say = (e) => toast(e.message, "bad"), set = (r) => { d = { ...d, ...r }; drawTop(); drawTabs(); drawRules(); };

  /* ---------- try her ---------- */
  const ask = h("input", { class: "input", placeholder: "Ask her anything, in any language", "aria-label": "Ask Simrah", enterkeyhint: "send", autocomplete: "off" }), out = h("div", { class: "mi-out", role: "status" });
  const tryIt = h("form", { class: "mi-try" }, h("label", null, h("b", null, "Try her with AI off"), h("div", { class: "row" }, ask, h("button", { class: "btn", type: "submit" }, "Ask"))), out);
  tryIt.addEventListener("submit", async (e) => {
    e.preventDefault(); const q = ask.value.trim(); if (!q) return ask.focus(); out.replaceChildren(h("p", { class: "muted" }, "Thinking…"));
    try {
      const r = await api.post("/api/admin/mind/try", { q, prev: last }), a = r.answer || r.loose; last = q; const how = !a ? "" : /^reasoning/.test(a.how) ? "She worked this out" : FROM[a.how] || "From what she knows";
      out.replaceChildren(a ? h("div", { class: "mi-ans" }, mdEl(a.md), h("p", { class: "muted small" }, `${how}, in ${r.ms < 1 ? "under a thousandth of a second" : `${Math.round(r.ms)} thousandths of a second`}.`, r.answer ? "" : " It is a close match, so she uses it only when the AI is off.")) : h("p", null, "She has no answer for this."),
        h("div", { class: "row wrap" }, h("button", { class: "btn small soft", type: "button", onclick: () => teach({ q, a: "" }) }, icon("pencil"), a ? "Teach a better answer" : "Teach her the answer")));
    } catch (err) { out.replaceChildren(); say(err); }
  });

  /* ---------- teach ---------- */
  function teach(x = {}) {
    let kind = x.kind || "answer"; const V = { q: x.q || "", also: (x.also || []).join("\n"), a: x.a || "", topic: x.topic || "" };
    sheet(x.id ? "Change what she knows" : "Teach Simrah", (close) => {
      const box = h("form", { class: "stack mi-teach" }), draw = () => {
        const F = { q: h("input", { class: "input", value: V.q, maxlength: 300 }), also: h("textarea", { class: "input", rows: 3 }, V.also), a: h("textarea", { class: "input", rows: kind === "answer" ? 8 : 3 }, V.a) }; for (const k in F) F[k].addEventListener("input", () => { V[k] = F[k].value; });
        const field = (label, el, hint) => h("label", { class: "field" }, h("span", null, label), el, hint ? h("small", { class: "muted" }, hint) : null), save = h("button", { class: "btn", type: "submit" }, x.id ? "Save the change" : "Teach her this");
        box.replaceChildren(x.id ? "" : h("div", { class: "mi-kinds", role: "radiogroup", "aria-label": "What to teach" }, ...[["answer", "An answer"], ["formula", "A formula"], ["word", "A word"]].map(([k, l]) => h("button", { type: "button", role: "radio", "aria-checked": String(kind === k), onclick: () => { kind = k; draw(); } }, l))),
          ...(kind === "answer" ? [field("Question people ask", F.q), field("Other ways of asking it", F.also, "One on each line. The more ways, the better she recognises it. Any language."), field("Her answer", F.a, "Use **bold** and lists with - if you like.")]
            : kind === "formula" ? [field("Name", F.q, "For example: Simple pension"), field("The formula", F.a, "Name | letter:its names:unit; … | rules. For example:  Pension | P:pension:₦; s:salary:₦; r:rate:% | P=s*r/100; s=P*100/r")]
              : [field("The word people use", F.q, "Several can be separated with commas. Any language."), field("What it means in plain English", F.a, "For example: zazzabin cizon sauro means malaria")]), save);
        box.onsubmit = async (e) => { e.preventDefault(); save.disabled = true; try { await api.post("/api/admin/mind/teach", { ...V, kind, id: x.id && /^m_/.test(x.id) ? x.id : "", gap: x.gap || "" }); toast("Simrah has learned it", "ok"); close(); set(await api.get("/api/admin/mind", { noOffline: true })); load(); } catch (err) { save.disabled = false; say(err); } };
      }; draw(); return box;
    });
  }
  const act = async (to, ids, ask1) => { if (ask1 && !(await confirmDialog(ask1[0], ask1[1], ask1[2]))) return; try { set(await api.post("/api/admin/mind/set", { to, ids })); toast({ on: "She uses it now", off: "Switched off", delete: "Deleted", wait: "Put aside" }[to], "ok"); load(); } catch (e) { say(e); } };

  /* ---------- the list ---------- */
  const bit = (ic, label, on, cls = "ghost") => h("button", { class: `btn small ${cls}`, type: "button", onclick: on }, ic ? icon(ic) : null, label);
  const entry = (x) => h("details", { class: "mi-item" + (x.status === "off" ? " is-off" : "") }, h("summary", null, h("b", { dir: "auto" }, x.q), h("small", null, [FROM[x.origin], x.langName, x.status === "off" ? "switched off" : "", x.uses ? `used ${many(x.uses, "time")}` : "", x.down ? `${many(x.down, "person", "people")} said wrong` : ""].filter(Boolean).join(", "))),
    h("div", { class: "mi-body" }, x.kind === "answer" ? mdEl(x.a) : h("p", null, x.kind === "word" ? `means ${x.a}` : h("code", null, x.a)), x.also?.length ? h("p", { class: "muted small", dir: "auto" }, `Also asked as: ${x.also.slice(0, 6).join("; ")}`) : null, x.source || x.at ? h("p", { class: "muted small" }, [x.source, x.at ? day(x.at) : "", x.asOf ? `checked ${day(x.asOf)}` : ""].filter(Boolean).join(", ")) : null,
      h("div", { class: "row wrap" }, x.status === "on" ? bit("eye", "Switch off", () => act("off", [x.id])) : bit("check", x.status === "wait" ? "Use it" : "Switch on", () => act("on", [x.id]), ""), bit("pencil", x.origin === "built" ? "Write my own version" : "Change", () => teach({ ...x, id: x.origin === "built" ? "" : x.id })), x.origin === "built" ? null : bit("trash", "Delete", () => act("delete", [x.id], ["Delete this answer?", "Simrah forgets it. You can undo this from the top of the page.", "Delete"])))));
  const gap = (x) => { const row = h("div", { class: "mi-gap" }, h("div", null, h("b", { dir: "auto" }, x.q), h("small", null, [`asked ${many(x.n, "time")}`, x.langName, `last on ${day(x.at)}`].filter(Boolean).join(", "))),
    h("div", { class: "row wrap" }, bit("pencil", "Answer it", () => teach({ q: x.q, gap: x.key }), ""), d.ai ? bit("sparkle", "Let the AI write it", async (e) => { const b = e.currentTarget; b.disabled = true; b.lastChild.textContent = "Writing…"; try { const r = await api.post("/api/admin/mind/gap", { key: x.key, act: "write" }); if (r.item) { row.replaceWith(entry(r.item)); toast("Written. Read it, then tap Use it.", "ok"); } else { row.remove(); toast("The AI found this question unclear, personal or changing with time, so it is left out."); } } catch (err) { b.disabled = false; b.lastChild.textContent = "Let the AI write it"; say(err); } }) : null, bit("x", "Leave out", async () => { try { await api.post("/api/admin/mind/gap", { key: x.key, act: "skip" }); row.remove(); } catch (err) { say(err); } }))); return row; };
  const EMPTY = { wait: "Nothing is waiting. When she learns something that needs your word, it comes here.", gaps: "No unanswered questions yet. When she has no answer for someone, the question comes here without their name.", taught: "You haven't taught her anything yet. Tap Teach her above.", learned: "She hasn't learned anything by herself yet. She reads new lessons every hour.", built: "Nothing matches." };
  async function load(next = false) {
    const mine = `${tab}|${find}`; if (!next) { at = 0; items = []; list.setAttribute("aria-busy", "true"); }
    let r; try { r = await api.get(`/api/admin/mind/list?tab=${tab}&page=${at}&q=${encodeURIComponent(find)}`, { noOffline: true }); } catch (e) { return say(e); } if (mine !== `${tab}|${find}`) return; items = items.concat(r.items); more = r.more; list.removeAttribute("aria-busy");
    list.replaceChildren(tab === "wait" && items.length > 1 ? h("div", { class: "mi-all" }, h("span", null, `${many(d.wait, "answer")} waiting. Open one to read it.`), bit("check", "Use them all", async () => { if (!(await confirmDialog(`Use all ${d.wait}?`, "Simrah starts answering with them at once. You can undo this.", "Use them all"))) return; try { set(await api.post("/api/admin/mind/all", {})); load(); } catch (e) { say(e); } })) : "",
      ...(items.length ? items.map(tab === "gaps" ? gap : entry) : [h("p", { class: "muted mi-none" }, find ? "Nothing matches that." : EMPTY[tab])]), more ? h("button", { class: "btn ghost", type: "button", onclick: () => { at++; load(true); } }, "Show more") : "");
  }

  /* ---------- the top, the tabs, the rules ---------- */
  function drawTop() {
    const w = d.week, all = w.free + w.ai, share = all ? Math.round(100 * w.free / all) : 0;
    top.replaceChildren(h("div", { class: "mi-now" }, h("p", null, all ? "Answered without AI in the last 7 days" : "What she knows by herself"), h("strong", null, all ? `${share}%` : (d.built.questions + d.built.concepts + d.built.countries + (d.built.dictionary || 0) + d.on).toLocaleString("en-GB")), all ? h("div", { class: "mi-bar", role: "img", "aria-label": `${w.free} without AI, ${w.ai} with AI` }, h("i", { style: { width: `${share}%` } })) : null, h("span", null, all ? `${many(w.free, "answer")} by Simrah herself and her tools, ${many(w.ai, "answer")} by the AI` : `Topics, answers, countries and word meanings, with ${d.built.formulas} formulas and step-by-step reasoning`)),
      h("dl", { class: "mi-facts" }, ...[["Taught and learned", d.on], ["Learned this week", w.learned], ["Said to be right", w.up], ["Said to be wrong", w.down]].map(([k, v]) => h("div", null, h("dt", null, k), h("dd", null, Number(v).toLocaleString("en-GB"))))),
      h("div", { class: "row wrap" }, h("button", { class: "btn", type: "button", onclick: () => teach() }, icon("plus"), "Teach her"), h("button", { class: "btn ghost", type: "button", onclick: bring }, icon("upload"), "Bring in a list"), h("button", { class: "btn ghost", type: "button", onclick: take }, icon("download"), "Save a copy"), d.undo ? h("button", { class: "btn ghost", type: "button", title: d.undo.what, onclick: async () => { if (!(await confirmDialog("Undo the last change?", d.undo.what, "Undo it"))) return; try { const r = await api.post("/api/admin/mind/undo", {}); set(r); toast(`Undone: ${r.undone}`, "ok"); load(); } catch (e) { say(e); } } }, icon("refresh"), "Undo") : null));
  }
  function drawTabs() { const n = { wait: d.wait, gaps: d.gaps }; tabs.replaceChildren(...TABS.map(([id, label]) => h("button", { type: "button", role: "tab", "aria-selected": String(id === tab), onclick: () => { tab = id; drawTabs(); load(); } }, label, n[id] ? h("span", null, n[id] > 999 ? "999+" : String(n[id])) : null))); }
  function drawRules() {
    const put = async (p) => { try { set(await api.put("/api/admin/mind", p)); toast("Saved", "ok"); } catch (e) { say(e); drawRules(); } }, open = rules.open, on = h("input", { type: "checkbox", class: "sw-plain", role: "switch", checked: d.rules.on, "aria-label": "Simrah answers by herself first" }); on.addEventListener("change", () => put({ on: on.checked }));
    const mail = h("input", { type: "checkbox", class: "sw-plain", role: "switch", checked: d.rules.mail, "aria-label": "Email me what she learns" }); mail.addEventListener("change", () => put({ mail: mail.checked }));
    const pick = (k) => h("div", { class: "mi-pick" }, h("span", { id: `mi-${k}` }, d.sources[k]), h("div", { class: "seg", role: "radiogroup", "aria-labelledby": `mi-${k}` }, ...[["off", "Off"], ["ask", "Ask me first"], ["use", "Use at once"]].map(([v, l]) => h("button", { type: "button", role: "radio", "aria-checked": String(d.rules[k] === v), class: d.rules[k] === v ? "on" : "", onclick: () => put({ [k]: v }) }, l))));
    const day1 = h("input", { class: "input", type: "number", min: 0, max: 200, value: d.rules.perDay, inputmode: "numeric" }); day1.addEventListener("change", () => put({ perDay: day1.value }));
    rules.replaceChildren(h("summary", null, h("b", null, "What she may learn from"), h("small", null, "Choose the sources, and whether you see it first")), h("div", { class: "stack" }, h("label", { class: "so-auto" }, h("span", null, h("b", null, "Answer by herself first"), h("small", null, "When this is off, every question goes straight to the AI")), on), h("label", { class: "so-auto" }, h("span", null, h("b", null, "Email me what she learns"), h("small", null, "Sent to administrators, at most once an hour, when something new was added")), mail), pick("ai"), pick("lesson"), pick("gap"), d.rules.gap !== "off" ? h("label", { class: "field mi-day" }, h("span", null, "Most answers the AI may write in a day"), day1) : null,
      h("p", { class: "muted small" }, "Only general questions are kept. Anything about the person asking, a name, a number, or something that changes with time, such as a price or the news, is never stored."), h("button", { class: "btn small ghost", type: "button", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { const r = await api.post("/api/admin/mind/learn", {}); set(r); toast(r.learned ? `She read ${many(r.read, "lesson")} and learned ${many(r.learned, "thing")}` : "There are no new lessons to read", "ok"); load(); } catch (err) { say(err); } b.disabled = false; } }, icon("book"), "Read the new lessons now"))); rules.open = open;
  }
  function bring() {
    sheet("Bring in a list", (close) => { const t = h("textarea", { class: "input", rows: 8, placeholder: "Q: What time does the office open?\nA: 8 in the morning, Monday to Friday." }), f = h("input", { type: "file", accept: ".csv,.txt,.json,.tsv" }), go = h("button", { class: "btn", type: "button" }, "Teach her all of them");
      f.addEventListener("change", async () => { if (f.files[0]) t.value = await f.files[0].text(); }); go.addEventListener("click", async () => { go.disabled = true; try { const r = await api.post("/api/admin/mind/import", { text: t.value }); set(r); toast(`${many(r.added, "answer")} added${r.bad.length ? `. ${r.bad.length} could not be read: ${r.bad[0]}` : ""}`, "ok"); close(); tab = "taught"; drawTabs(); load(); } catch (e) { go.disabled = false; say(e); } });
      return h("div", { class: "stack" }, h("p", { class: "muted" }, "Paste questions and answers, or choose a file: a spreadsheet saved as CSV with the question in the first column and the answer in the second, or a copy saved from this page."), t, f, go); });
  }
  async function take() { try { const r = await api.get("/api/admin/mind/export", { noOffline: true }), a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(r, null, 1)], { type: "application/json" })), download: `simrah-mind-${r.at.slice(0, 10)}.json` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } catch (e) { say(e); } }
  const search = h("input", { class: "input", type: "search", placeholder: "Search what she knows", "aria-label": "Search what she knows" }); let wait = 0; search.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(() => { find = search.value.trim(); load(); }, 250); });
  drawTop(); drawTabs(); drawRules(); page.replaceChildren(top, tryIt, rules, h("section", { class: "stack" }, tabs, search, list)); load();
}
