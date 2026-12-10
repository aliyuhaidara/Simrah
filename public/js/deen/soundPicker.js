// v1.30 choosing the sound of the prayer alarm and of the azkar reminders: voices, tones or the phone's own sound,
// each with a preview, plus "Save to my phone" to make it the phone's notification sound when the app is closed.
import { api } from "../api.js";
import { h, icon, sheet, toast } from "../ui.js";
import { FAJR_CALL, soundById, soundsFor } from "./alarmSounds.js";
import { playSound, soundFile, stopSound } from "./alarmPlayer.js";

const USE = { prayer: "Prayer alarm sound", azkar: "Azkar reminder sound" };
const isAndroid = () => /Android/i.test(navigator.userAgent);
const isApple = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);

/** Opens the picker. Resolves with the new choice { prayer, azkar, fajr } or null. */
export function pickSound(d, use) {
  const cur = { ...d.settings.sounds };
  return sheet(USE[use], (close) => {
    const list = h("div", { class: "snd-list", role: "radiogroup", "aria-label": USE[use] });
    const fajr = h("input", { type: "checkbox", checked: cur.fajr !== false });
    const draw = () => {
      const group = (kind, title) => {
        const items = soundsFor(use).filter((s) => s.kind === kind);
        return items.length ? [h("p", { class: "snd-h" }, title), ...items.map((s) => {
          const on = cur[use] === s.id;
          const hear = h("button", { class: "snd-play", type: "button", "aria-label": `Hear ${s.name}` }, icon("play"));
          hear.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); playSound(s.id, { buzz: true }); });
          return h("label", { class: "snd-row" + (on ? " on" : "") },
            h("input", { type: "radio", name: `snd-${use}`, checked: on, onchange: () => { cur[use] = s.id; draw(); playSound(s.id); } }),
            h("span", { class: "grow" }, h("b", null, s.name), s.ar ? h("small", { class: "snd-ar", dir: "rtl", lang: "ar" }, s.ar) : null, h("small", null, s.en)),
            s.kind === "phone" ? null : hear);
        })] : [];
      };
      list.replaceChildren(...group("voice", "Voices"), ...group("tone", "Tones"), ...group("phone", "Phone"));
    };
    draw();
    const save = h("button", { class: "btn block", type: "button" }, icon("check"), "Use this sound");
    save.addEventListener("click", async () => {
      save.disabled = true;
      try {
        const sounds = { ...cur, fajr: use === "prayer" ? fajr.checked : cur.fajr };
        const r = await api.put("/api/deen/settings", { sounds });
        d.settings.sounds = r.settings?.sounds || sounds;
        stopSound();
        toast(`${soundById(d.settings.sounds[use])?.name || "Sound"} it is`);
        close(d.settings.sounds);
      } catch (e) { save.disabled = false; toast(e.message); }
    });
    const keep = h("button", { class: "btn ghost small", type: "button" }, icon("download"), "Save this sound to my phone");
    keep.addEventListener("click", async () => {
      keep.disabled = true;
      try {
        const f = await soundFile(cur[use]);
        if (!f) { toast("That's already your phone's own sound."); return; }
        const a = h("a", { href: f.url, download: f.name, style: { display: "none" } });
        document.body.append(a); a.click(); a.remove();
        toast("Saved to your Downloads");
      } catch (e) { toast(e.message); } finally { keep.disabled = false; }
    });
    return h("div", { class: "stack snd-sheet" },
      list,
      use === "prayer" ? h("label", { class: "check-row snd-fajr" }, fajr, h("span", null, h("b", null, `At Fajr: "${FAJR_CALL.name}"`), h("small", { class: "muted", style: { display: "block" } }, `${FAJR_CALL.en}. Said instead of the voice you chose, at Fajr only.`))) : null,
      save,
      h("details", { class: "snd-how" },
        h("summary", null, icon("phone"), " Hear it when the app is closed"),
        h("p", { class: "small" }, "With the app open you hear the sound you chose. When it's closed, your phone plays its own notification sound, though each choice buzzes in its own pattern so you can tell it's a prayer alarm."),
        isApple() ? h("p", { class: "small muted" }, "On an iPhone, the sound of website notifications can't be changed. Keep the app open in the background, or rely on the buzz.")
          : h("ol", { class: "small snd-steps" },
            h("li", null, "Tap Save this sound to my phone (below)."),
            h("li", null, isAndroid() ? "Open your phone's Settings → Apps → Simrah (or Chrome) → Notifications." : "Open your phone's notification settings for this app."),
            h("li", null, "Choose the prayer reminders, tap Sound, and pick the saved file (simrah-…).")),
        isApple() ? null : keep));
  }, { cls: "snd-sheet-wrap" }).finally(stopSound);
}
