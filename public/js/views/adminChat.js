// v2.36 Administration → Simrah Chat & branding: watch how the chat is used, set its rules, and dress Simrah's
// portrait (glasses for everyone, a mortarboard in Research, or the plain "S" mark).
import { api } from "../api.js";
import { state, go } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { portraitDesigner } from "../portrait.js";

export async function adminChat({ main, setTitle }) {
  setTitle("Simrah AI Chat", "/admin");
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.95.0" }));
  main.className = "main";
  let d; try { d = await api.get("/api/admin/chat"); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; }
  const p = d.policy, totals = d.days.reduce((s, x) => ({ asks: s.asks + x.asks, tools: s.tools + x.tools, web: s.web + x.web, blocked: s.blocked + x.blocked }), { asks: 0, tools: 0, web: 0, blocked: 0 });
  const max = Math.max(1, ...d.days.map((x) => x.asks + x.tools));
  const chart = h("div", { class: "ac-chart", role: "img", "aria-label": `Chat use over the last 30 days: ${totals.asks} AI answers and ${totals.tools} tool answers` }, d.days.map((x) => { const col = h("span", { title: `${x.day}: ${x.asks} AI · ${x.tools} tools · ${x.people} people` }, h("i", { class: "ai" }), h("i", { class: "tl" })); col.firstChild.style.setProperty("--h", `${(x.asks / max) * 100}%`); col.lastChild.style.setProperty("--h", `${(x.tools / max) * 100}%`); return col; }));
  const stat = (n, label, ic) => h("div", { class: "ac-stat" }, icon(ic), h("b", null, Number(n).toLocaleString()), h("small", null, label));
  // rules
  const chk = (v) => h("input", { type: "checkbox", checked: v });
  const enabled = chk(p.enabled), web = chk(p.web), memory = chk(p.memory);
  // v2.41 saving AI costs
  const freeSources = chk(p.freeSources !== false), shareAnswers = chk(p.shareAnswers !== false), brief = chk(p.brief !== false);
  const model = h("select", { class: "input" }, [["auto", d.fastModel ? "Fast model for everyday messages, main model for files and documents (recommended)" : "Automatic (set a fast model in Keys & services to save more)"], ["fast", "Fast model for everything (cheapest)"], ["main", "Main model for everything"]].map(([v, l]) => h("option", { value: v, selected: v === (p.model || "auto") }, l)));
  const saveCost = h("button", { class: "btn", type: "button" }, icon("check"), "Save cost settings");
  saveCost.addEventListener("click", async () => { try { await api.put("/api/admin/chat", { freeSources: freeSources.checked, shareAnswers: shareAnswers.checked, brief: brief.checked, model: model.value }); toast("Saved. It applies to the next message."); } catch (e) { toast(e.message); } });
  const clearBtn = h("button", { class: "btn ghost small", type: "button" }, icon("trash"), "Clear saved answers");
  clearBtn.addEventListener("click", async () => { try { const r = await api.delete("/api/admin/chat/saved"); toast(`Removed ${r.removed} saved answers.`); } catch (e) { toast(e.message); } });
  const limit = h("input", { class: "input", type: "number", min: 0, max: 2000, value: p.dailyLimit }), hist = h("input", { class: "input", type: "number", min: 2, max: 30, value: p.maxHistory });
  const tone = h("select", { class: "input" }, [["warm", "Warm and natural"], ["concise", "Crisp"], ["formal", "Professional"], ["playful", "Light and playful"]].map(([v, l]) => h("option", { value: v, selected: v === p.tone }, l)));
  const instr = h("textarea", { class: "input", rows: 5, maxlength: 3000, placeholder: "e.g. Always mention our WhatsApp support line 0800… for payment problems. Don't give betting tips." }); instr.value = p.instructions || "";
  const blocked = h("textarea", { class: "input", rows: 3, placeholder: "One word or phrase per line; messages containing them are refused without using AI." }); blocked.value = (p.blocked || []).join("\n");
  const switchRow = (input, t, s) => h("label", { class: "switch-row" }, h("span", null, h("b", null, t), h("small", null, s)), h("span", { class: "switch" }, input, h("i")));
  const saveRules = h("button", { class: "btn", type: "button" }, icon("check"), "Save chat rules");
  saveRules.addEventListener("click", async () => { try { await api.put("/api/admin/chat", { enabled: enabled.checked, web: web.checked, memory: memory.checked, dailyLimit: Number(limit.value) || 0, maxHistory: Number(hist.value) || 12, tone: tone.value, instructions: instr.value, blocked: blocked.value.split("\n") }); toast("Chat rules saved."); } catch (e) { toast(e.message); } });
  // portrait
  const designer = portraitDesigner(h, d.portrait || {}, { admin: true });
  const savePt = h("button", { class: "btn", type: "button" }, icon("check"), "Save portrait");
  savePt.addEventListener("click", async () => { try { const r = await api.put("/api/admin/portrait", designer.cfg); state.config.portrait = r.portrait; toast("Saved. People see it the next time the app loads."); } catch (e) { toast(e.message); } });
  const resetPt = h("button", { class: "btn ghost", type: "button", onclick: async () => { try { const r = await api.put("/api/admin/portrait", { reset: true }); state.config.portrait = r.portrait; toast("Back to the default look."); go("/admin/chat", { replace: true }); } catch (e) { toast(e.message); } } }, "Reset to default");
  main.replaceChildren(h("div", { class: "ac" },
    h("section", { class: "card stack" }, h("h3", null, "Last 30 days"),
      h("div", { class: "ac-stats" }, stat(totals.asks, "AI answers", "sparkle"), stat(totals.tools, "Answered by tools (no AI)", "bolt"), stat(totals.web, "Web searches", "globe"), stat(totals.blocked, "Blocked messages", "shield"), stat(d.chatFirst, "Chose Chat first", "chat"), stat(d.classic, "Chose Classic app", "apps"), stat(d.memoryPeople, "People with memory", "bookmark")),
      chart, h("small", { class: "muted" }, h("span", { class: "ac-key ai" }), " AI answers  ", h("span", { class: "ac-key tl" }), " answered on the phone by tools"),
      d.top.length ? h("details", null, h("summary", null, "Most active this week"), h("table", { class: "ac-top" }, h("tr", null, h("th", null, "Person"), h("th", null, "AI"), h("th", null, "Tools")), d.top.map((t) => h("tr", null, h("td", null, t.name || t.email), h("td", null, t.asks), h("td", null, t.tools))))) : null),
    h("section", { class: "card stack" }, h("h3", null, "Saving AI costs"),
      h("p", { class: "small muted", style: { margin: 0 } }, d.saved ? `Last 30 days: ${Number(d.saved.free30 || 0).toLocaleString()} answers given free from saved answers and free sources. ${Number(d.saved.answers || 0).toLocaleString()} saved answers, used ${Number(d.saved.hits || 0).toLocaleString()} times.` : "Greetings, sums, dates, drafts and file jobs are always answered on the phone, with no AI."),
      switchRow(freeSources, "Answer from free sources first", "Definitions and \"who is / what is\" from the free encyclopedia, the dollar rate, news headlines and hadith, before asking the AI."),
      switchRow(shareAnswers, "Share saved answers", "A general first question with nothing personal in it is answered by the AI once, then given free to anyone who asks the same (kept 14 days)."),
      switchRow(brief, "Short answers by default", "Simrah keeps answers to about 120 words unless someone asks for detail, a document or slides. Output costs 3–4 times more than input."),
      h("label", { class: "field" }, h("span", null, "Which model answers"), model),
      h("div", { class: "row wrap", style: { gap: "8px" } }, saveCost, clearBtn)),
    h("section", { class: "card stack" }, h("h3", null, "Chat rules"),
      switchRow(enabled, "Simrah AI is on", "Off: the chat answers with tools only and the AI step is closed."),
      switchRow(web, "Web search for current information", "News, prices, results and other things that change."),
      switchRow(memory, "Let Simrah remember people", "Each person can still see, delete or switch off their memory."),
      h("div", { class: "row wrap" }, h("label", { class: "field" }, h("span", null, "Daily AI messages per person (0 = plan limits only)"), limit), h("label", { class: "field" }, h("span", null, "Messages of context sent"), hist)),
      h("label", { class: "field" }, h("span", null, "Simrah's tone"), tone),
      h("label", { class: "field" }, h("span", null, "Extra instructions Simrah always follows"), instr),
      h("label", { class: "field" }, h("span", null, "Blocked topics"), blocked), saveRules),
    h("section", { class: "card stack" }, h("h3", null, "Simrah's portrait"), h("small", { class: "muted" }, "Design how Simrah looks in the header and the chat, for everyone and in Research and Business. Changes preview live."), designer.el, h("div", { class: "row wrap" }, savePt, resetPt))));
}
