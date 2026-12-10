// Simrah Medical Desk (was Health Desk; v2.30 revamp after comparing the leading medical apps, see
// the Medical Desk section of README.md): ask as a doctor, nurse, pharmacist, all three, or (for health workers) a clinician;
// a structured symptom check; medicines with an offline check for major interactions; lab results explained; a nursing
// hub; clinical calculators; first aid; personal readings.
// General information only. Your health notes stay in this browser and are sent only when you tick the box.
import { h, icon, toast, speak, stopSpeaking } from "../ui.js";
import { listen } from "../listen.js";
import { api } from "../api.js";
import { emergencyAdvice, emergencyReasons } from "./healthSafety.js";
import { exportButton } from "../export.js";
import { consultDoc, medicineDoc } from "./healthDoc.js";
import { symptomCheck, labs, nursing, calculators, readings, knownInteractions } from "./medicalTools.js";

const PKEY = "simrah.health.profile.v1", CKEY = "simrah.health.chat.v1", SKEY = "simrah.health.saved.v1", MAX_SAVED = 60;
const rd = (s, k, d) => { try { return JSON.parse(s.getItem(k)) ?? d; } catch { return d; } };
const wr = (s, k, v) => { try { s.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const uid = () => Math.random().toString(36).slice(2, 10);
const clip = (v, n) => String(v ?? "").slice(0, n);
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("Simrah took too long to answer. Check your connection and try again. If this is urgent, call 112.")), ms))]);
const download = (name, text, type = "text/plain") => { const a = h("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); };
/** Saved items live in this browser only. Anything unreadable is ignored rather than crashing the page. */
const loadSaved = () => { const v = rd(localStorage, SKEY, []); return Array.isArray(v) ? v.filter((x) => x && typeof x.id === "string" && (x.kind === "consult" || x.kind === "medicine")) : []; };
const storeSaved = (list) => { try { localStorage.setItem(SKEY, JSON.stringify(list.slice(0, MAX_SAVED))); return true; } catch { toast("This browser is out of space or blocks saving. Use Download to keep a copy."); return false; } };
const cleanMsgs = (m) => (Array.isArray(m) ? m.slice(-30).map((x) => ({ role: x?.role === "assistant" ? "assistant" : "user", content: clip(x?.content, 1500), reply: x?.reply && typeof x.reply === "object" ? x.reply : undefined, emergency: x?.emergency && Array.isArray(x.emergency.reasons) ? { reasons: x.emergency.reasons.map((r) => clip(r, 80)).slice(0, 8), advice: (x.emergency.advice || []).map((r) => clip(r, 300)).slice(0, 8) } : undefined })).filter((x) => x.content || x.reply || x.emergency) : []);
const copy = async (t) => { try { await navigator.clipboard.writeText(t); toast("Copied."); } catch { toast("Copy was blocked by the browser."); } };

const LENSES = [["team", "All three", "Doctor, nurse and pharmacist together"], ["doctor", "Doctor", "What could be going on and where to go"], ["nurse", "Nurse", "Home care, first aid and what to watch"], ["pharmacist", "Pharmacist", "Medicines, side effects and interactions"], ["clinician", "Clinician", "For health workers: differential, investigations and guideline-based management"]];
const EXAMPLES = ["I have had a headache and fever for two days", "How do I care for a wound that is red and swollen?", "Is it safe to take paracetamol with ibuprofen?", "What should I eat and avoid with high blood pressure?", "How do I know if my cough needs a doctor?"];
const URG = { emergency: ["Emergency", "em"], urgent: ["Urgent: same day", "ur"], soon: ["See someone soon", "so"], routine: ["Routine visit", "ro"], info: ["Information", "in"] };

const FIRST_AID = [
  ["Not breathing or unresponsive (CPR)", ["Check it is safe. Shake the person and shout. If there is no response and no normal breathing, call 112 or ask someone to call now.", "Lay them on a firm flat surface. Place the heel of your hand on the centre of the chest.", "Push hard and fast, about 5 to 6 cm deep, 100 to 120 times a minute. Let the chest rise fully between pushes.", "Keep going without stopping until help arrives, the person starts breathing, or you cannot continue. Use an AED if one is nearby and follow its voice."]],
  ["Severe bleeding", ["Call 112. Press firmly on the wound with a clean cloth or your hand.", "Do not remove soaked cloth. Add more on top and keep pressing.", "If no broken bone is suspected, raise the injured limb. Bandage firmly once bleeding slows.", "Lay the person down and keep them warm. Watch for pale, clammy skin or drowsiness, which mean shock."]],
  ["Burns and scalds", ["Cool the burn under running cool water for 20 minutes. Remove rings, watches and tight clothes before it swells.", "Cover loosely with a clean, non-fluffy cover such as cling film or a clean cloth.", "Do not use ice, butter, toothpaste or oil. Do not burst blisters.", "Get medical care for burns that are large, on the face, hands, feet or genitals, deep, chemical, electrical, or in children and older people."]],
  ["Choking (adult or child)", ["If they can cough, tell them to keep coughing.", "If they cannot cough, speak or breathe: give 5 firm back blows between the shoulder blades, then 5 abdominal thrusts (inward and upward above the navel). Repeat.", "Call 112 if it does not clear. If they become unresponsive, start CPR.", "Babies: lay face down along your forearm and give 5 back blows, then 5 chest thrusts with two fingers. No abdominal thrusts for babies."]],
  ["Seizure or convulsion", ["Stay calm. Note the time. Move hard objects away and cushion the head.", "Do not hold the person down. Never put anything in the mouth.", "When the shaking stops, turn them onto their side and stay until they are fully awake.", "Call 112 if it lasts more than 5 minutes, repeats, it is their first seizure, they are hurt, pregnant, or have trouble breathing afterwards."]],
  ["Fainting", ["Lay the person flat and raise their legs. Loosen tight clothing and give fresh air.", "Do not give food or drink until fully awake.", "Call 112 if they do not wake within a minute, were hurt, have chest pain, or are pregnant."]],
  ["Nosebleed", ["Sit up and lean forward. Pinch the soft part of the nose firmly for 10 to 15 minutes without letting go.", "Do not tilt the head back.", "Seek care if it lasts more than 20 minutes, follows a head injury, or happens often."]],
  ["Snakebite", ["Keep the person calm and still. Remove rings and tight items near the bite and keep the limb still at heart level.", "Get to a hospital with antivenom immediately. Call 112.", "Do not cut, suck, tie a tight band, apply ice, or use herbs or traditional remedies.", "If safe, note the snake's size and colour. Do not try to catch it."]],
  ["Poisoning or overdose", ["Call 112 immediately. Keep the container, pills or product to show the responders.", "Do not make the person vomit. This is especially dangerous with kerosene, bleach or petrol.", "If they are drowsy, lay them on their side. If not breathing, start CPR."]],
  ["Severe allergic reaction", ["Swollen face, lips or tongue, trouble breathing, widespread hives with dizziness: call 112 now.", "If they have a prescribed adrenaline auto-injector, use it as directed on the device.", "Lay them flat with legs raised unless breathing is easier sitting up. Stay with them."]],
  ["Heat exhaustion", ["Move to shade or a cool room. Loosen clothing and cool the skin with water and a fan.", "Give small sips of water if they are alert.", "Call 112 if they are confused, stop sweating with hot dry skin, or do not improve in 15 minutes."]],
  ["Sprains and strains", ["Protect the area and rest. Cool for 15 to 20 minutes every few hours with a cloth between ice and skin.", "Compress with a bandage that is snug, not tight, and raise the limb.", "See a clinician if you cannot put weight on it, it looks bent, or numbness or severe swelling develops."]],
  ["Fever and malaria signs", ["Fever with chills or sweats in Nigeria could be malaria. Get a malaria test before treating, and do not guess with leftover drugs.", "Drink fluids and rest. Check the temperature and note how long it has lasted.", "Go to hospital now for babies with fever, pregnant women, confusion, convulsions, repeated vomiting, yellow eyes, dark urine or trouble breathing."]],
  ["Diarrhoea and dehydration", ["Drink oral rehydration solution (ORS) made exactly as the packet says, in small frequent sips. Keep eating normally.", "Wash hands often and use clean water.", "Get care for blood in the stool, high fever, signs of dehydration (very dry mouth, little urine, sunken eyes, drowsiness), or any baby or older person who is unwell."]],
];

export async function healthDesk({ main, setTitle, query }) {
  setTitle("Medical Desk");
  if (!document.getElementById("hd-style")) document.head.append(h("link", { id: "hd-style", rel: "stylesheet", href: "/css/health.css?v=2.33.0" }));
  main.className = "main hd";
  let st = { ai: false };
  try { st = await api.get("/api/health-desk/status"); } catch (e) { main.replaceChildren(h("p", { class: "notice" }, e.message)); return; }

  let lens = rd(sessionStorage, "hd.lens", "team"), tab = query?.get("tab") || "home";
  let log = rd(sessionStorage, CKEY, []); // [{role, content, reply?, emergency?}]
  const profile = () => rd(localStorage, PKEY, {});

  const body = h("div", { class: "hd-body" }), tabs = h("div", { class: "hd-tabs", role: "tablist" });
  const TABS = [["home", "Home", "home"], ["consult", "Ask Simrah", "chat"], ["symptoms", "Symptom check", "stethoscope"], ["medicine", "Medicines", "pill"], ["labs", "Lab results", "droplet"], ["nursing", "Nursing", "clipboard"], ["tools", "Calculators", "calc"], ["aid", "First aid", "heart"], ["saved", "Saved", "bookmark"], ["me", "My health", "user"]];
  // v2.30 the new tools live in medicalTools.js; they share the safety card and can hand over to a consultation.
  const toConsult = (text) => { wr(sessionStorage, "hd.draft", text); show("consult"); };
  const ctx = () => ({ st, profile, emergencyCard, onConsult: toConsult });
  const VIEWS = { home, consult, medicine, aid, saved, me, symptoms: () => symptomCheck(ctx()), labs: () => labs(ctx()), nursing: () => nursing(ctx()), tools: () => calculators() };
  if (!VIEWS[tab]) tab = "home";
  const show = (t) => { tab = t; wr(sessionStorage, "hd.tab", t); tabs.replaceChildren(...TABS.map(([k, n, ic]) => h("button", { type: "button", role: "tab", class: k === t ? "on" : "", "aria-selected": String(k === t), onclick: () => show(k) }, icon(ic), n))); stopSpeaking(); body.replaceChildren(VIEWS[t]()); hero.hidden = safety.hidden = t === "home"; tabs.querySelector(".on")?.scrollIntoView({ block: "nearest", inline: "center" }); };

  /* ----- reply card ----- */
  const list = (title, arr, cls = "") => (arr?.length ? h("div", { class: "hd-blk " + cls }, h("b", null, title), h("ul", null, arr.map((x) => h("li", null, x)))) : null);
  function emergencyCard(e) {
    return h("div", { class: "hd-emerg", role: "alert" }, h("b", null, "This may be an emergency"), h("p", null, `Signs mentioned: ${e.reasons.join(", ")}.`), h("ul", null, e.advice.map((a) => h("li", null, a))), h("a", { class: "btn hd-call", href: "tel:112" }, "Call 112"));
  }
  function replyCard(r, emergency, onAsk) {
    const u = URG[r.urgency] || URG.info;
    return h("div", { class: "hd-reply" }, emergency ? emergencyCard(emergency) : null, h("span", { class: "hd-urg " + u[1] }, u[0]), r.headline ? h("p", { class: "hd-headline" }, r.headline) : null,
      r.simple ? h("p", { class: "hd-simple" }, h("b", null, "In simple words: "), r.simple) : null,
      ...(r.answer || "").split(/\n{1,}/).filter(Boolean).map((p) => h("p", null, p)),
      // v2.31 the fuller picture, in short sections, and medical words explained
      ...(r.details || []).map((d) => h("details", { class: "hd-detail", open: true }, h("summary", null, d.title), ...String(d.text).split(/\n+/).filter(Boolean).map((p) => h("p", null, p)))),
      r.terms?.length ? h("div", { class: "hd-blk" }, h("b", null, "Words explained"), h("ul", null, r.terms.map((t) => h("li", null, h("b", null, t.word), ` · ${t.meaning}`)))) : null,
      r.views?.length ? h("div", { class: "hd-views" }, r.views.map((v) => h("div", { class: "hd-view " + v.role }, h("b", null, { doctor: "Doctor", nurse: "Nurse", pharmacist: "Pharmacist" }[v.role]), h("p", null, v.say)))) : null,
      r.possibleCauses?.length ? h("div", { class: "hd-blk" }, h("b", null, "Possible causes (not a diagnosis)"), h("ul", null, r.possibleCauses.map((c) => h("li", null, h("b", null, c.name), c.why ? ` · ${c.why}` : "")))) : null,
      // v2.30 clinician mode
      r.differential?.length ? h("div", { class: "hd-blk" }, h("b", null, "Differential diagnosis"), h("div", { class: "hd-conds" }, r.differential.map((c) => h("div", { class: "hd-cond " + ({ high: "hi", moderate: "mid", low: "lo" }[c.likelihood] || "mid") }, h("div", { class: "hd-cond-top" }, h("b", null, c.name), h("span", null, c.likelihood)), c.for ? h("p", null, h("small", null, "For: "), c.for) : null, c.against ? h("p", null, h("small", null, "Against: "), c.against) : null)))) : null,
      list("Investigations", r.investigations), list("Management", r.management, "good"), r.guidelines?.length ? h("p", { class: "hd-note" }, `Based on: ${r.guidelines.join("; ")}. Verify doses against your local formulary.`) : null,
      list("What you can do now", r.doNow, "good"), list("Avoid", r.avoid, "warn"),
      r.medicines?.length ? h("div", { class: "hd-blk" }, h("b", null, "Medicines people commonly use"), h("ul", null, r.medicines.map((m) => h("li", null, h("b", null, m.name), m.use ? ` · ${m.use}` : "", m.caution ? h("small", null, ` Caution: ${m.caution}`) : null))), h("small", null, "Read the label, and ask a pharmacist before combining medicines.")) : null,
      list("Go to hospital now if", r.redFlags, "bad"),
      r.seek?.who && r.seek.who !== "none needed" ? h("p", { class: "hd-seek" }, h("b", null, "See: "), `${r.seek.who}${r.seek.when && r.seek.when !== "none" ? `, ${r.seek.when}` : ""}`) : null,
      r.askMe?.length ? h("div", { class: "hd-ask" }, h("small", null, "To help me advise better, tell me:"), h("div", { class: "hd-chips" }, r.askMe.map((q) => h("button", { type: "button", class: "chip", onclick: () => onAsk(q) }, q)))) : null,
      h("div", { class: "row wrap" }, exportButton(() => consultDoc([{ role: "assistant", reply: r, emergency }], { title: r.headline || "Simrah Medical Desk answer" }), { label: "Save this answer as PDF", only: "pdf" })));
  }

  /* ----- voice (v2.33): speak to Simrah and hear her answer ----- */
  // What is read aloud: the emergency steps first, then the headline, the plain-words summary, what to do now and when to go to hospital.
  const spoken = (r, emergency) => {
    const bits = [];
    if (emergency) bits.push(`This may be an emergency. ${emergency.advice.slice(0, 3).join(" ")} Call one one two now.`);
    if (r) {
      bits.push(r.headline, r.simple || (r.answer || "").split(/\n+/)[0]);
      if (r.doNow?.length) bits.push("What you can do now. " + r.doNow.slice(0, 3).join(". "));
      if (r.redFlags?.length) bits.push("Go to hospital now if " + r.redFlags.slice(0, 3).join(", or ") + ".");
      if (r.seek?.who && r.seek.who !== "none needed") bits.push(`See ${r.seek.who}${r.seek.when && r.seek.when !== "none" ? `, ${r.seek.when}` : ""}.`);
    }
    return bits.filter(Boolean).join(" ").replace(/\s+/g, " ").slice(0, 1200);
  };
  let voiceChat = rd(sessionStorage, "hd.voice", false); // spoken replies, and the microphone reopens after each one

  /* ----- consult ----- */
  let sid = rd(sessionStorage, "hd.sid", null); // id of the saved copy of this conversation, if any
  const transcript = (msgs, title) => {
    const lines = [title || "Simrah Medical Desk notes", `Date: ${new Date().toLocaleString()}`, "General information from an AI, not medical advice. For emergencies call 112.", ""];
    msgs.forEach((m) => {
      if (m.role === "user") lines.push(`Me: ${m.content}`);
      else if (m.reply) { const r = m.reply; lines.push(`Simrah (${(URG[r.urgency] || URG.info)[0]}): ${r.headline || ""}`, r.answer || "", ...(r.doNow || []).map((x) => `  - ${x}`), r.redFlags?.length ? `Go to hospital now if: ${r.redFlags.join("; ")}` : "", r.seek?.who ? `See: ${r.seek.who}${r.seek.when ? ", " + r.seek.when : ""}` : ""); }
      else if (m.emergency) lines.push(`Simrah: EMERGENCY SIGNS (${m.emergency.reasons.join(", ")}). ${m.emergency.advice[0] || ""}`);
      else if (m.content) lines.push(`Simrah: ${m.content}`);
      lines.push("");
    });
    return lines.filter((x, i, a) => x !== "" || a[i - 1] !== "").join("\n");
  };
  function consult() {
    const feed = h("div", { class: "hd-feed", "aria-live": "polite" }), box = h("textarea", { class: "input", rows: 3, maxlength: 1500, placeholder: "Describe what is happening: what, since when, how bad, who it is for (age).", "aria-label": "Your health question" });
    box.value = rd(sessionStorage, "hd.draft", "") || ""; box.addEventListener("input", () => wr(sessionStorage, "hd.draft", box.value));
    const useP = h("input", { type: "checkbox", checked: !!rd(sessionStorage, "hd.useP", false) }), hasP = Object.keys(profile()).some((k) => profile()[k]);
    useP.onchange = () => wr(sessionStorage, "hd.useP", useP.checked);
    const send = h("button", { class: "btn", type: "button", disabled: !st.ai }, icon("send"), st.ai ? "Ask" : "AI is off");
    // v2.33 speak to Simrah: the mic writes what you say into the box; with Voice chat on, she answers aloud and listens again.
    const mic = h("button", { class: "btn hd-mic", type: "button", "aria-pressed": "false", "aria-label": "Speak your question" }, icon("mic"), h("span", null, "Speak"));
    const vc = h("button", { class: "btn soft hd-vc" + (voiceChat ? " on" : ""), type: "button", "aria-pressed": String(!!voiceChat), title: "Hands-free: Simrah listens, answers aloud, then listens again" }, icon("speaker"), h("span", null, voiceChat ? "Voice chat on" : "Voice chat"));
    let hearing = null, base = "";
    const paintMic = () => { mic.classList.toggle("on", !!hearing); mic.setAttribute("aria-pressed", String(!!hearing)); mic.replaceChildren(icon(hearing ? "stop" : "mic"), h("span", null, hearing ? (voiceChat ? "Listening… tap to send" : "Listening… tap to stop") : "Speak")); };
    const alive = () => document.body.contains(box);
    async function toggleMic() {
      if (hearing) { hearing.stop(); return; }
      stopSpeaking(); base = box.value.trim() ? box.value.trim() + " " : "";
      mic.disabled = true;
      const h2 = await listen({ onText: (t, interim) => { box.value = (base + t + (interim ? " " + interim : "")).slice(0, 1500); wr(sessionStorage, "hd.draft", box.value); }, onStop: () => { hearing = null; paintMic(); if (voiceChat && box.value.trim() && alive()) ask(); }, alive });
      mic.disabled = false; hearing = h2 || null; paintMic();
    }
    mic.onclick = toggleMic;
    vc.onclick = () => { voiceChat = !voiceChat; wr(sessionStorage, "hd.voice", voiceChat); vc.classList.toggle("on", voiceChat); vc.setAttribute("aria-pressed", String(voiceChat)); vc.replaceChildren(icon("speaker"), h("span", null, voiceChat ? "Voice chat on" : "Voice chat")); if (voiceChat) { toast("Voice chat on. Tap Speak, ask, and Simrah will answer aloud."); } else { stopSpeaking(); hearing?.stop(); } paintMic(); };
    const saveBtn = h("button", { class: "btn soft small", type: "button" }, icon("bookmark"), "Save");
    let busy = false;
    const paintSave = () => { const has = log.some((m) => m.reply || m.emergency); saveBtn.hidden = !has; const saved = sid && loadSaved().some((x) => x.id === sid); saveBtn.replaceChildren(icon("bookmark"), saved ? "Update saved copy" : "Save this consultation"); };
    const draw = () => {
      feed.replaceChildren(...log.map((m, idx) => m.role === "user" ? h("div", { class: "hd-me" }, m.content) : h("div", { class: "hd-sim" }, h("span", { class: "hd-who" }, icon("heart"), " Simrah"),
        m.reply ? replyCard(m.reply, m.emergency, (q) => { box.value = q + " "; box.focus(); }) : m.emergency ? emergencyCard(m.emergency) : h("p", null, m.content),
        m.error ? h("div", { class: "row wrap" }, h("button", { class: "btn soft small", type: "button", onclick: () => { const q = m.retry; let u = idx; while (u > 0 && !(log[u].role === "user" && log[u].content === q)) u--; let e = idx + 1; log.splice(u, e - u); wr(sessionStorage, CKEY, log.slice(-20)); ask(q); } }, "Try again")) : null)));
      if (log.length) feed.lastChild.scrollIntoView({ block: "nearest" }); paintSave();
    };
    async function ask(text) {
      if (busy) return;
      text = clip((text ?? box.value).trim(), 1500); if (!text) return toast("Tell Simrah what is going on first.");
      busy = true; log.push({ role: "user", content: text }); box.value = ""; wr(sessionStorage, "hd.draft", "");
      // Emergency wording is recognised here too, so the warning shows at once, even offline or if the AI is slow.
      const reasons = emergencyReasons(text), local = reasons.length ? { reasons, advice: emergencyAdvice(reasons) } : null;
      const holder = { role: "assistant", content: "", emergency: local || undefined, pending: true }; if (local) log.push(holder);
      draw(); send.disabled = true; send.textContent = "Simrah is thinking…";
      const history = log.filter((m) => !m.pending && !m.error).map((m) => ({ role: m.role, content: m.role === "user" ? m.content : [m.reply?.headline, m.reply?.answer].filter(Boolean).join(" ") || "(advice given)" }));
      let failure = null;
      if (navigator.onLine === false) failure = "You seem to be offline. Reconnect and try again. The first aid tab still works offline.";
      else {
        try {
          const r = await withTimeout(api.post("/api/health-desk/chat", { role: lens, messages: history, profile: useP.checked ? profile() : null }), 70000);
          if (local) log.splice(log.indexOf(holder), 1);
          log.push({ role: "assistant", content: r.reply?.headline || "", reply: r.reply || undefined, emergency: r.emergency || local || undefined });
        } catch (e) { failure = e.message || "Simrah could not answer. Please try again."; }
      }
      if (failure) { if (local) log.splice(log.indexOf(holder), 1, { role: "assistant", content: "", emergency: local }); log.push({ role: "assistant", content: failure, error: true, retry: text }); }
      wr(sessionStorage, CKEY, log.filter((m) => !m.pending).slice(-20)); busy = false; draw(); send.disabled = !st.ai; send.replaceChildren(icon("send"), "Ask");
      // Spoken answer (Voice chat), then the microphone opens again for the next question. An emergency is always read out.
      const last = log[log.length - 1];
      if (alive() && last && !last.error && (voiceChat || last.emergency)) {
        const line = spoken(last.reply, last.emergency);
        if (line) speak(line, () => { if (voiceChat && alive() && !hearing) toggleMic(); });
      }
    }
    send.onclick = () => ask(); box.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); ask(); } });
    saveBtn.onclick = () => {
      const msgs = cleanMsgs(log.filter((m) => !m.error)); if (!msgs.length) return;
      const list = loadSaved(), first = msgs.find((m) => m.role === "user")?.content || "Consultation", old = list.find((x) => x.id === sid);
      const item = { id: old?.id || uid(), kind: "consult", title: old?.title || clip(first, 70), at: Date.now(), lens, note: old?.note || "", messages: msgs };
      if (!storeSaved([item, ...list.filter((x) => x.id !== item.id)])) return;
      sid = item.id; wr(sessionStorage, "hd.sid", sid); paintSave(); toast("Saved on this device. Find it under Saved.");
    };
    const lensRow = h("div", { class: "hd-lens", role: "radiogroup", "aria-label": "Who should answer" }, LENSES.map(([k, n, d]) => h("button", { type: "button", role: "radio", "aria-checked": String(k === lens), class: k === lens ? "on" : "", title: d, onclick: () => { lens = k; wr(sessionStorage, "hd.lens", k); show("consult"); } }, n)));
    const summary = () => {
      const p = profile(), head = useP.checked && Object.values(p).some(Boolean) ? `About me: ${[p.age && `age ${p.age}`, p.sex, p.pregnant && "pregnant or breastfeeding", p.conditions && `conditions: ${p.conditions}`, p.allergies && `allergies: ${p.allergies}`, p.meds && `medicines: ${p.meds}`].filter(Boolean).join("; ")}\n\n` : "";
      return head + transcript(log.filter((m) => !m.error), "Health notes to show my doctor or nurse");
    };
    draw();
    if (rd(sessionStorage, "hd.auto", false)) { wr(sessionStorage, "hd.auto", false); setTimeout(() => (box.value.trim() ? ask() : null), 120); }
    return h("div", { class: "hd-consult" }, lensRow, !log.length ? h("div", { class: "hd-chips" }, EXAMPLES.map((t) => h("button", { type: "button", class: "chip", onclick: () => { box.value = t; box.focus(); } }, t))) : null, feed, box,
      h("div", { class: "row wrap hd-actions" }, send, mic, vc, hasP ? h("label", { class: "tdl-check" }, useP, h("span", null, "Use my health info")) : h("small", { class: "muted" }, "Add your details in My health for better answers."), saveBtn,
        log.length ? exportButton(() => { const p = profile(); const about = useP.checked && Object.values(p).some(Boolean) ? [p.age && `age ${p.age}`, p.sex, p.pregnant && "pregnant or breastfeeding", p.conditions && `conditions: ${p.conditions}`, p.allergies && `allergies: ${p.allergies}`, p.meds && `medicines: ${p.meds}`].filter(Boolean).join("; ") : ""; const ms = log.filter((m) => !m.error && !m.pending); const first = ms.find((m) => m.role === "user")?.content || "Consultation"; return consultDoc(ms, { title: clip(first, 60), about, lens: LENSES.find((l) => l[0] === lens)?.[1] }); }, { label: "Save as PDF", only: "pdf" }) : null,
        log.length ? h("button", { class: "btn soft small", type: "button", onclick: () => copy(summary()) }, "Copy for my clinic visit") : null,
        log.length ? h("button", { class: "btn soft small", type: "button", onclick: () => download("health-notes.txt", summary()) }, "Download") : null,
        log.length ? h("button", { class: "btn ghost small", type: "button", onclick: () => { if (log.some((m) => m.reply) && !(sid && loadSaved().some((x) => x.id === sid)) && !confirm("Start over? This conversation is not saved. Press Cancel, then Save it first.")) return; log = []; sid = null; wr(sessionStorage, CKEY, []); wr(sessionStorage, "hd.sid", null); show("consult"); } }, "Start over") : null));
  }

  /* ----- medicines ----- */
  const SEV = { major: "bad", moderate: "warn", minor: "good", "none known": "good" };
  function medCard(r) {
    const items = Array.isArray(r.items) ? r.items : [];
    return h("div", { class: "hd-med" }, h("p", { class: "hd-headline" }, r.summary || ""),
      ...items.map((i) => h("section", { class: "hd-drug" }, h("h4", null, i.name, h("small", null, i.kind ? ` · ${i.kind}` : "")), i.uses ? h("p", null, h("b", null, "Used for: "), i.uses) : null, i.howTaken ? h("p", null, h("b", null, "How it is usually taken: "), i.howTaken) : null, list("Common side effects", i.sideEffects), list("Get urgent help for", i.serious, "bad"), list("Avoid or ask first if", i.avoidIf, "warn"))),
      items.length > 1 ? h("section", { class: "hd-drug" }, h("h4", null, "Interactions"), r.interactions?.length ? r.interactions.map((x) => h("div", { class: "hd-blk " + (SEV[x.severity] || "") }, h("b", null, `${(x.between || []).join(" + ")}: ${x.severity}`), h("p", null, x.note))) : h("p", null, "No interactions reported. Still confirm with a pharmacist.")) : null,
      list("Questions to ask your pharmacist", r.askPharmacist), r.fakeCheck ? h("p", { class: "hd-note" }, r.fakeCheck) : null,
      r.sources?.length ? h("div", { class: "hd-src" }, h("small", null, "Sources: "), r.sources.filter((x) => /^https:\/\//.test(x.url || "")).map((x) => h("a", { href: x.url, target: "_blank", rel: "noopener noreferrer" }, x.title || x.url))) : null);
  }
  const medText = (r) => ["Medicine check", `Date: ${new Date().toLocaleString()}`, r.summary || "", "", ...(r.items || []).flatMap((i) => [`${i.name} (${i.kind || ""})`, `Used for: ${i.uses || ""}`, `How taken: ${i.howTaken || ""}`, `Avoid or ask first if: ${(i.avoidIf || []).join("; ")}`, ""]), ...(r.interactions || []).map((x) => `${(x.between || []).join(" + ")}: ${x.severity}. ${x.note}`), "", "General information from an AI, not medical advice. Confirm with a pharmacist."].join("\n");
  function medicine() {
    const meds = h("input", { class: "input", placeholder: "One or more medicines, separated by commas: paracetamol, ibuprofen", maxlength: 300, "aria-label": "Medicine names" }), q = h("input", { class: "input", placeholder: "Anything specific? (optional) e.g. is it safe with alcohol?", maxlength: 300 });
    const out = h("div", { class: "hd-medout", "aria-live": "polite" }), useP = h("input", { type: "checkbox", checked: Object.keys(profile()).some((k) => profile()[k]) });
    const go = h("button", { class: "btn", type: "button", disabled: !st.ai }, st.ai ? "Check medicines" : "AI is off");
    let busy = false;
    const show1 = (r, names) => {
      out.replaceChildren(medCard(r), h("div", { class: "row wrap" },
        h("button", { class: "btn soft small", type: "button", onclick: () => { const l = loadSaved(); if (storeSaved([{ id: uid(), kind: "medicine", title: clip(names, 70), at: Date.now(), note: "", result: r }, ...l])) toast("Saved on this device. Find it under Saved."); } }, icon("bookmark"), "Save this check"),
        exportButton(() => medicineDoc(r, { title: clip(names, 60) || "Medicine check" }), { label: "Save as PDF", only: "pdf" }),
        h("button", { class: "btn soft small", type: "button", onclick: () => copy(medText(r)) }, "Copy"), h("button", { class: "btn soft small", type: "button", onclick: () => download("medicine-check.txt", medText(r)) }, "Download")));
    };
    // v2.30 well-known major interactions are shown at once, offline, before Simrah's full check.
    const offline = h("div", { class: "hd-offline", "aria-live": "polite" });
    const checkOffline = () => { const f = knownInteractions(meds.value); offline.replaceChildren(...(f.length ? [h("div", { class: "hd-blk bad" }, h("b", null, "Known interaction warning (checked on this phone)"), h("ul", null, f.map((x) => h("li", null, h("b", null, x.between.join(" + ")), `: ${x.note}`))), h("small", null, "Ask a pharmacist or doctor before taking these together."))] : [])); };
    meds.addEventListener("input", checkOffline);
    go.onclick = async () => {
      if (busy) return; if (!meds.value.trim()) return toast("Type a medicine name first."); checkOffline();
      if (navigator.onLine === false) return out.replaceChildren(h("p", { class: "notice" }, "You seem to be offline. Reconnect and try again, or ask a pharmacist."));
      busy = true; go.disabled = true; go.textContent = "Checking…";
      try { show1(await withTimeout(api.post("/api/health-desk/medicine", { meds: meds.value, question: q.value, profile: useP.checked ? profile() : null }), 70000), meds.value); }
      catch (e) { out.replaceChildren(h("p", { class: "notice" }, e.message), h("button", { class: "btn soft small", type: "button", onclick: () => go.click() }, "Try again")); }
      busy = false; go.disabled = !st.ai; go.textContent = "Check medicines";
    };
    meds.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go.click(); } });
    return h("div", { class: "hd-consult" }, h("p", { class: "hd-lead" }, "Learn what a medicine is for, its side effects, who should avoid it, and whether two medicines clash."), meds, offline, q, h("div", { class: "row wrap" }, go, h("label", { class: "tdl-check" }, useP, h("span", null, "Use my health info"))), out);
  }

  /* ----- saved (kept in this browser; back up with Export) ----- */
  function saved() {
    const find = h("input", { class: "input", type: "search", placeholder: "Search saved notes", "aria-label": "Search saved notes" }), box = h("div", { class: "hd-saved" });
    const draw = () => {
      const all = loadSaved(), t = find.value.trim().toLowerCase();
      const shown = all.filter((x) => !t || `${x.title} ${x.note || ""}`.toLowerCase().includes(t)).sort((a, b) => b.at - a.at);
      box.replaceChildren(...(shown.length ? shown.map((x) => {
        const del = () => { if (confirm(`Delete "${x.title}"?`)) { storeSaved(loadSaved().filter((y) => y.id !== x.id)); if (sid === x.id) { sid = null; wr(sessionStorage, "hd.sid", null); } draw(); } };
        const text = () => (x.kind === "medicine" ? medText(x.result || {}) : transcript(x.messages || [], x.title)) + (x.note ? `\n\nMy note: ${x.note}` : "");
        const open = x.kind === "consult" ? h("button", { class: "btn small", type: "button", onclick: () => { log = cleanMsgs(x.messages); sid = x.id; lens = x.lens || "team"; wr(sessionStorage, CKEY, log); wr(sessionStorage, "hd.sid", sid); wr(sessionStorage, "hd.lens", lens); show("consult"); } }, "Open and continue") : null;
        const note = h("textarea", { class: "input", rows: 2, maxlength: 600, placeholder: "My note, e.g. questions for the doctor" }); note.value = x.note || "";
        note.addEventListener("change", () => { const l = loadSaved(), it = l.find((y) => y.id === x.id); if (it) { it.note = clip(note.value, 600); storeSaved(l); toast("Note saved."); } });
        return h("details", { class: "hd-save" }, h("summary", null, h("span", { class: "hd-tag " + x.kind }, x.kind === "medicine" ? "Medicine" : "Consult"), h("b", null, x.title), h("small", null, new Date(x.at).toLocaleDateString())),
          x.kind === "medicine" ? medCard(x.result || {}) : h("div", { class: "hd-feed" }, (x.messages || []).map((m) => m.role === "user" ? h("div", { class: "hd-me" }, m.content) : h("div", { class: "hd-sim" }, m.reply ? replyCard(m.reply, m.emergency, () => {}) : m.emergency ? emergencyCard(m.emergency) : h("p", null, m.content)))),
          note, h("div", { class: "row wrap" }, open, h("button", { class: "btn soft small", type: "button", onclick: () => { const n = clip(prompt("Rename", x.title) || "", 70).trim(); if (n) { const l = loadSaved(), it = l.find((y) => y.id === x.id); if (it) { it.title = n; storeSaved(l); draw(); } } } }, "Rename"),
            exportButton(() => (x.kind === "medicine" ? medicineDoc(x.result || {}, { title: x.title }) : consultDoc(x.messages || [], { title: x.title, lens: LENSES.find((l) => l[0] === x.lens)?.[1] })), { label: "Save as PDF", only: "pdf" }),
            h("button", { class: "btn soft small", type: "button", onclick: () => copy(text()) }, "Copy"), h("button", { class: "btn soft small", type: "button", onclick: () => download(`${x.title.replace(/\W+/g, "-").slice(0, 40) || "health-note"}.txt`, text()) }, "Download"), h("button", { class: "btn ghost small", type: "button", onclick: del }, "Delete")));
      }) : [h("p", { class: "muted" }, all.length ? "Nothing matches that search." : "Nothing saved yet. Use Save on a consultation or a medicine check.")]));
    };
    find.addEventListener("input", draw);
    const picker = h("input", { type: "file", accept: ".json,application/json", hidden: true });
    picker.onchange = async () => {
      try {
        const f = picker.files[0]; if (!f || f.size > 4_000_000) return toast("Choose a backup file under 4 MB."); const j = JSON.parse(await f.text());
        if (j?.app !== "simrah-health" || !Array.isArray(j.items)) return toast("That is not a Medical Desk backup.");
        const have = new Set(loadSaved().map((x) => x.id)), add = j.items.filter((x) => x && typeof x.id === "string" && !have.has(x.id) && (x.kind === "consult" || x.kind === "medicine")).map((x) => ({ id: clip(x.id, 20), kind: x.kind, title: clip(x.title, 70) || "Saved note", at: Number(x.at) || Date.now(), lens: clip(x.lens, 12), note: clip(x.note, 600), messages: x.kind === "consult" ? cleanMsgs(x.messages) : undefined, result: x.kind === "medicine" && x.result && typeof x.result === "object" ? x.result : undefined })).filter((x) => x.kind === "medicine" ? x.result : x.messages.length);
        if (storeSaved([...add, ...loadSaved()])) { toast(`Imported ${add.length} item${add.length === 1 ? "" : "s"}.`); draw(); }
      } catch { toast("That file could not be read."); } picker.value = "";
    };
    draw();
    return h("div", { class: "hd-consult" }, h("p", { class: "hd-lead" }, "Your saved consultations and medicine checks. They stay in this browser, so download a backup if you change phones."), find, box,
      h("div", { class: "row wrap" }, h("button", { class: "btn soft small", type: "button", onclick: () => { const l = loadSaved(); if (!l.length) return toast("Nothing to back up yet."); download("simrah-health-backup.json", JSON.stringify({ app: "simrah-health", version: 1, exported: new Date().toISOString(), items: l }, null, 1), "application/json"); } }, "Export backup"),
        h("button", { class: "btn soft small", type: "button", onclick: () => picker.click() }, "Import backup"), h("button", { class: "btn ghost small", type: "button", onclick: () => { if (loadSaved().length && confirm("Delete ALL saved Medical Desk notes from this device?")) { storeSaved([]); draw(); } } }, "Delete all")), picker);
  }

  /* ----- first aid (works offline) ----- */
  function aid() {
    return h("div", { class: "hd-aid" }, h("p", { class: "hd-lead" }, "Simple first aid you can use before help arrives. It works without the internet or AI. In any doubt, call 112."),
      FIRST_AID.map(([t, steps]) => h("details", { class: "hd-card" }, h("summary", null, t), h("ol", null, steps.map((s) => h("li", null, s))))));
  }

  /* ----- home (v2.33): where the Medical Desk begins ----- */
  const TIPS = ["Sleep under a treated mosquito net every night. It is the simplest protection against malaria.", "Wash your hands with soap for 20 seconds before eating and after the toilet. It prevents most diarrhoea.", "Drink oral rehydration solution, made exactly as the packet says, at the first sign of diarrhoea or vomiting.", "Get your blood pressure checked at least once a year, even when you feel well. High blood pressure rarely gives warning signs.", "Finish a prescribed antibiotic course, and never take leftover antibiotics for a new illness.", "Most adults need 7 to 9 hours of sleep. Regular short sleep raises the risk of high blood pressure and diabetes.", "Walk briskly for 30 minutes on most days. It lowers blood pressure, blood sugar and stress.", "Eat vegetables and fruit at every meal, and go easy on salt, stock cubes and sugary drinks.", "Fever with chills in Nigeria can be malaria. Get a test before treating.", "Check on a mother in the last months of pregnancy: antenatal visits catch problems early.", "Keep medicines in their original packs, away from heat and out of children's reach.", "Do not share needles, razors or toothbrushes. They can carry hepatitis B and HIV.", "Check your skin and moles. See a clinician about any that grow, bleed or change colour.", "Take a break from screens every 20 minutes and look at something far away for 20 seconds.", "If a low mood lasts more than two weeks, talk to someone you trust and see a health worker. It is treatable.", "Boil or treat drinking water when you are not sure it is clean, and keep it covered."];
  const tipOfDay = TIPS[Math.floor(Date.now() / 86400000) % TIPS.length];
  const SIGNS = [["Stroke", "Face drooping, arm weak, speech slurred: call 112 at once."], ["Heart attack", "Chest pressure or pain spreading to the arm or jaw, with sweating or breathlessness."], ["Severe bleeding", "Press firmly and keep pressing. Call 112."], ["Breathing trouble", "Cannot speak in full sentences, blue lips, or noisy struggling breaths."], ["Convulsions", "A fit over 5 minutes, or a first fit, or one in pregnancy."], ["Baby with fever", "Any fever in a baby under 3 months, or a floppy, drowsy baby."]];
  const TILES = [["symptoms", "Symptom check", "Answer a few questions and see what to do next", "stethoscope", "#2563eb,#06b6d4"], ["medicine", "Medicines", "Check a drug, its side effects and interactions", "pill", "#059669,#34d399"], ["labs", "Lab results", "Understand your results in plain words", "droplet", "#be123c,#fb7185"], ["nursing", "Nursing hub", "Care plans, vital signs and nursing tools", "clipboard", "#7c3aed,#c084fc"], ["tools", "Calculators", "BMI, doses, due dates, fluids and more", "calc", "#d97706,#fbbf24"], ["aid", "First aid", "Step by step, works offline", "heart", "#dc2626,#f97316"]];
  function home() {
    const hour = new Date().getHours(), greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
    const first = String((rd(localStorage, PKEY, {}) || {}).name || "").split(" ")[0];
    const q = h("textarea", { class: "hd-q", rows: 2, maxlength: 1500, placeholder: "Tell Simrah what is going on, or ask a health question…", "aria-label": "Ask Simrah a health question" });
    q.value = rd(sessionStorage, "hd.draft", "") || "";
    const go1 = (text, auto = true) => { const t = clip(text ?? q.value, 1500).trim(); if (!t) return toast("Type or say what is going on first."); wr(sessionStorage, "hd.draft", t); wr(sessionStorage, "hd.auto", auto); show("consult"); };
    q.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); go1(); } });
    const mic = h("button", { class: "hd-hero-mic", type: "button", "aria-label": "Speak to Simrah" }, icon("mic"));
    let hearing = null;
    mic.onclick = async () => {
      if (hearing) { hearing.stop(); return; }
      stopSpeaking(); const base = q.value.trim() ? q.value.trim() + " " : "";
      mic.disabled = true;
      const l = await listen({ onText: (t, interim) => { q.value = (base + t + (interim ? " " + interim : "")).slice(0, 1500); }, onStop: () => { hearing = null; mic.classList.remove("on"); mic.replaceChildren(icon("mic")); if (q.value.trim() && document.body.contains(q)) { wr(sessionStorage, "hd.voice", true); voiceChat = true; go1(); } }, alive: () => document.body.contains(q) });
      mic.disabled = false; hearing = l || null; mic.classList.toggle("on", !!hearing); mic.replaceChildren(icon(hearing ? "stop" : "mic"));
    };
    const ask = h("button", { class: "btn hd-hero-ask", type: "button", disabled: !st.ai, onclick: () => go1() }, icon("send"), st.ai ? "Ask Simrah" : "AI is off");
    const saved = loadSaved().slice(0, 3), resume = log.filter((m) => m.role === "user").slice(-1)[0];
    return h("div", { class: "hd-home" },
      h("section", { class: "hd-hello" }, h("div", { class: "hd-hello-top" }, h("span", { class: "hd-hello-ico" }, icon("heart")), h("div", null, h("small", null, `${greet}${first ? `, ${first}` : ""}`), h("h1", null, "How can I help you today?"))),
        h("div", { class: "hd-askbox" }, q, h("div", { class: "hd-askbar" }, mic, h("span", { class: "grow" }), ask)),
        h("div", { class: "hd-chips" }, EXAMPLES.slice(0, 4).map((t) => h("button", { type: "button", class: "chip", onclick: () => go1(t) }, t))),
        h("p", { class: "hd-hello-note" }, icon("mic"), " Tap the microphone and just talk. Simrah answers aloud when you speak.")),
      h("a", { class: "hd-sos", href: "tel:112" }, h("span", { class: "hd-sos-ic" }, icon("alert")), h("span", null, h("b", null, "Emergency? Call 112"), h("small", null, "Do not wait for an answer here if someone is in danger.")), icon("next")),
      h("h2", { class: "hd-h2" }, "What would you like to do?"),
      h("div", { class: "hd-tiles" }, TILES.map(([k, t, d, ic, g]) => h("button", { type: "button", class: "hd-tile", style: { "--g1": g.split(",")[0], "--g2": g.split(",")[1] }, onclick: () => show(k) }, h("span", { class: "hd-tile-ic" }, icon(ic)), h("b", null, t), h("small", null, d)))),
      resume ? h("button", { type: "button", class: "hd-resume", onclick: () => show("consult") }, icon("chat"), h("span", null, h("small", null, "Pick up where you left off"), h("b", null, clip(resume.content, 80))), icon("next")) : null,
      h("section", { class: "hd-tip" }, h("span", { class: "hd-tip-ic" }, icon("bulb")), h("div", null, h("small", null, "Health tip for today"), h("p", null, tipOfDay))),
      h("h2", { class: "hd-h2" }, "Know the warning signs"),
      h("div", { class: "hd-signs" }, SIGNS.map(([t, d]) => h("div", { class: "hd-sign" }, h("b", null, t), h("small", null, d)))),
      saved.length ? h("div", null, h("h2", { class: "hd-h2" }, "Saved on this device"), h("div", { class: "hd-recent" }, saved.map((x) => h("button", { type: "button", class: "hd-rec", onclick: () => show("saved") }, h("span", { class: "hd-tag " + x.kind }, x.kind === "medicine" ? "Medicine" : "Consult"), h("b", null, clip(x.title, 60)), h("small", null, new Date(x.at).toLocaleDateString()))))) : null,
      h("div", { class: "row wrap" }, h("button", { type: "button", class: "btn soft small", onclick: () => show("me") }, icon("user"), "My health details"), h("button", { type: "button", class: "btn soft small", onclick: () => show("saved") }, icon("bookmark"), "Saved")),
      h("p", { class: "hd-fine" }, "Simrah is an AI, not your doctor. She gives general information and cannot examine you, diagnose or prescribe."));
  }

  /* ----- my health (kept in this browser) ----- */
  function me() {
    const p = profile(), f = (k, ph, rows) => { const el = rows ? h("textarea", { class: "input", rows, placeholder: ph }) : h("input", { class: "input", placeholder: ph }); el.value = p[k] || ""; return el; };
    const age = h("input", { class: "input", type: "number", min: 0, max: 120, inputmode: "numeric", placeholder: "Age" }); age.value = p.age || "";
    const sex = h("select", { class: "input" }, [["", "Prefer not to say"], ["female", "Female"], ["male", "Male"]].map(([v, n]) => h("option", { value: v, selected: v === (p.sex || "") }, n)));
    const preg = h("input", { type: "checkbox", checked: !!p.pregnant }), cond = f("conditions", "Long-term conditions, e.g. asthma, diabetes, sickle cell", 2), all = f("allergies", "Allergies, e.g. penicillin", 2), meds = f("meds", "Medicines you take now", 2);
    const save = () => { wr(localStorage, PKEY, { age: age.value, sex: sex.value, pregnant: preg.checked, conditions: cond.value, allergies: all.value, meds: meds.value }); toast("Saved on this device."); show("me"); };
    return h("div", { class: "hd-consult" }, h("p", { class: "hd-lead" }, "Optional. This stays in this browser and is shared with Simrah only when you tick \"Use my health info\"."),
      h("div", { class: "hd-two" }, h("label", { class: "field" }, h("span", null, "Age"), age), h("label", { class: "field" }, h("span", null, "Sex"), sex)),
      h("label", { class: "tdl-check" }, preg, h("span", null, "Pregnant or breastfeeding")), h("label", { class: "field" }, h("span", null, "Conditions"), cond), h("label", { class: "field" }, h("span", null, "Allergies"), all), h("label", { class: "field" }, h("span", null, "Current medicines"), meds),
      h("div", { class: "row wrap" }, h("button", { class: "btn", type: "button", onclick: save }, "Save"), h("button", { class: "btn ghost", type: "button", onclick: () => { if (confirm("Delete your saved health info from this device?")) { try { localStorage.removeItem(PKEY); } catch { /* ignore */ } show("me"); } } }, "Delete")),
      readings());
  }

  const hero = h("header", { class: "hd-hero" }, h("span", { class: "tt-ico" }, icon("heart")), h("div", null, h("p", { class: "eyebrow" }, "ASK · CHECK · UNDERSTAND · STAY SAFE"), h("h1", null, "Simrah Medical Desk"), h("p", { class: "muted" }, "Symptom checks, medicines and interactions, lab results, nursing tools, calculators and first aid. Ask as a doctor, nurse or pharmacist, or as a clinician if you are a health worker.")));
  const safety = h("div", { class: "hd-safety", role: "note" }, h("b", null, "Simrah is an AI, not your doctor."), " She gives general information and cannot examine you, diagnose or prescribe. For an emergency call ", h("a", { href: "tel:112" }, "112"), " or go to the nearest hospital.");
  main.replaceChildren(hero, safety, tabs, body);
  show(tab);
}
