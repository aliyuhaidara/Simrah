// v2.97 Free lessons for secondary students have a daily and a weekly time. While a lesson is on the screen this tells
// the server once a minute; the server does the counting. Nothing runs for anyone else (lessonTime isn't in the lesson).
import { api } from "./api.js";
import { h, icon, toast } from "./ui.js";

export function startLessonTime(t, main, onCleanup) {
  if (!t.lessonTime) return;
  const chip = h("p", { class: "lt-chip", role: "status" }); let at = Infinity;
  const show = (x) => { chip.replaceChildren(icon("clock"), h("span", null, x.over ? "Free time is used. Finish this lesson; the next one opens tomorrow." : `${x.leftMinutes} min of free lessons left today`)); chip.classList.toggle("low", x.leftMinutes <= 10); if (x.leftMinutes <= 10 && at > 10) toast(x.over ? "That's your free lesson time. You can finish this one." : `${x.leftMinutes} minutes of free lessons left today.`); at = x.leftMinutes; };
  show(t.lessonTime); at = t.lessonTime.leftMinutes;
  const put = () => { if (!chip.isConnected && main.isConnected && main.firstElementChild) main.prepend(chip); };
  requestAnimationFrame(put);
  const beat = setInterval(async () => { put(); if (document.hidden || navigator.onLine === false) return; try { const r = await api.post("/api/lesson-time", { topicId: t.id }, { quiet: true, noOffline: true }); if (r.timed) show(r); else { clearInterval(beat); chip.remove(); } } catch { /* the next one counts it */ } }, 60_000);
  onCleanup(() => { clearInterval(beat); chip.remove(); });
}
