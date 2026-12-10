import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { askCompanion, toggle } from "../companion.js";
import { breatheSheet } from "../breathe.js";

/*
 * v1.32 On the Dashboard:
 *   - "How are you feeling today?" once a day. On a hard day the plan gets lighter, Simrah is gentler, and there is
 *     two minutes of calm breathing and someone to talk to. Only the learner sees their answer.
 *   - The Exam Day Kit, two weeks before an exam.
 *   - Talk to Simrah: opens Simrah with the microphone already listening.
 */
const MOOD_ICONS = { great: "sun", okay: "check", stressed: "drop", overwhelmed: "bolt", tired: "bed" };
const REPLY = {
  great: "Lovely. Let's make the most of it: start with the hardest thing on today's plan.",
  okay: "Okay is fine. A steady day: follow the plan, one step at a time.",
  stressed: "Thank you for telling me. Feeling stressed is normal, and you are doing better than you think. Today's plan is lighter.",
  overwhelmed: "That's a lot to carry. You don't have to do it all today: one small step, then rest. Today's plan is lighter.",
  tired: "Rest is part of studying: a tired brain doesn't remember well. Today's plan is lighter, so finish early and sleep well.",
};
const on = (key) => state.config.features?.[key] !== false;

/** Opens Simrah and starts listening, when the phone can hear; otherwise just opens her. */
export function talkToSimrah() {
  toggle(true);
  setTimeout(() => document.querySelector(".mm-mic:not(.on)")?.click(), 250);
}

export function checkInCard(d) {
  if (!on("checkIn")) return null;
  const who = state.config.assistantName;
  const box = h("section", { class: "ci-card" });
  const send = async (body) => {
    try { await api.post("/api/wellbeing/mood", body); go("/", { replace: true }); } catch (e) { toast(e.message, "error"); }
  };
  const moods = [["great", "Great"], ["okay", "Okay"], ["stressed", "Stressed"], ["overwhelmed", "Too much"], ["tired", "Tired"]];
  const picker = (current) => h("div", { class: "ci-moods", role: "group", "aria-label": "How are you feeling?" }, moods.map(([id, label]) =>
    h("button", { class: "ci-mood m-" + id + (id === current ? " on" : ""), type: "button", "aria-pressed": String(id === current), onclick: () => send({ mood: id }) },
      h("span", { class: "ci-mood-ico" }, icon(MOOD_ICONS[id])), h("small", null, label))));

  const m = d.mood;
  if (!m) {
    box.append(h("div", { class: "ci-head" }, h("b", null, "How are you feeling today?"), h("small", null, `Only you see this. ${who} adjusts your day to fit.`)), picker(null));
    return box;
  }
  const talk = on("talk") ? h("button", { class: "btn soft small", type: "button", onclick: talkToSimrah }, icon("mic"), `Talk to ${who}`)
    : h("button", { class: "btn soft small", type: "button", onclick: () => askCompanion(`I'm feeling ${m.label.toLowerCase()} today.`) }, icon("chat"), `Talk to ${who}`);
  const change = h("details", { class: "ci-change" }, h("summary", null, "Change"), picker(m.mood));
  box.classList.add("said", "m-" + m.mood);
  box.append(
    h("div", { class: "ci-said" }, h("span", { class: "ci-mood-ico" }, icon(MOOD_ICONS[m.mood] || "heart")),
      h("p", null, h("b", null, `You feel ${m.label.toLowerCase()} today. `), REPLY[m.mood] || "")),
    h("div", { class: "row wrap ci-acts" },
      m.heavy ? h("button", { class: "btn soft small", type: "button", onclick: () => breatheSheet() }, icon("heart"), "Breathe for two minutes") : null,
      m.heavy ? talk : null,
      h("button", { class: "btn ghost small", type: "button", onclick: () => send({ mood: m.mood, lighter: !m.lighter }) }, m.lighter ? "Back to the full plan" : "Make today lighter")),
    change);
  return box;
}

export function examKitCard(exam) {
  if (!on("examKit") || !exam || exam.daysLeft > 14) return null;
  const when = exam.daysLeft === 0 ? "Today" : exam.daysLeft === 1 ? "Tomorrow" : `In ${exam.daysLeft} days`;
  return h("a", { class: "ek-card", href: "/exam-kit", "data-link": "" },
    h("span", { class: "ek-card-ico" }, icon("briefcase")),
    h("span", { class: "grow" }, h("small", null, `${when} · ${exam.pack}`), h("b", null, "Exam Day Kit"), h("span", null, "The night before, what to bring, calm, and the hall")),
    icon("next"));
}
