import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";
import { forgetDeen, turnOnReminders } from "../views/deen.js";
import { soundById } from "./alarmSounds.js";
import { nativePushOn } from "../native.js";

/*
 * v1.29 prayer alarms on the main My Deen page (they used to be only under Tools → Settings).
 * v1.30: the calendar options are gone; the learner chooses the sound of the prayer alarm and of the azkar reminders
 * (voices such as "Hayya 'ala as-salah", plain tones, or the phone's own sound), and can hide the card, leaving a
 * slim line to bring it back.
 */
const here = () => { try { return nativePushOn() || (typeof Notification !== "undefined" && Notification.permission === "granted"); } catch { return false; } };

export function prayerSyncCard(d) {
  const box = h("div", { class: "dn-sync-wrap" });
  const setHidden = async (hide) => {
    d.settings.hideAlarms = hide;
    draw();
    try { await api.put("/api/deen/settings", { hideAlarms: hide }); forgetDeen(); } catch (e) { toast(e.message); }
  };
  const draw = () => {
    const on = !!d.subscribed;
    const thisPhone = on && here();
    const alarms = d.settings?.notify?.prayers !== false;
    const sounds = d.settings?.sounds || {};
    if (d.settings?.hideAlarms) {
      box.replaceChildren(h("button", { class: "dn-sync-slim", type: "button", onclick: () => setHidden(false) },
        icon("bell"), h("span", { class: "grow" }, "Prayer alarms", h("small", null, thisPhone ? (alarms ? " · on" : " · alarm off") : " · off on this phone")), h("span", { class: "dn-sync-show" }, "Show")));
      return;
    }

    const turnOn = h("button", { class: "btn small", type: "button" }, icon("bell"), thisPhone ? "On" : "Turn on");
    turnOn.disabled = thisPhone;
    turnOn.addEventListener("click", async () => { if (await turnOnReminders(d, turnOn)) draw(); });
    const hide = h("button", { class: "dn-sync-hide", type: "button", "aria-label": "Hide prayer alarms", title: "Hide", onclick: () => setHidden(true) }, icon("x"));

    const sw = h("input", { type: "checkbox", checked: alarms, disabled: !on, "aria-label": "Alarm at each prayer time" });
    sw.addEventListener("change", async () => {
      sw.disabled = true;
      try {
        await api.put("/api/deen/settings", { notify: { prayers: sw.checked } });
        d.settings.notify = { ...d.settings.notify, prayers: sw.checked };
        forgetDeen();
        toast(sw.checked ? "Prayer alarms are on" : "Prayer alarms are off. Azkar reminders stay on.");
      } catch (e) { sw.checked = !sw.checked; toast(e.message); }
      sw.disabled = false;
    });

    const soundBtn = (use, label) => h("button", { class: "dn-snd", type: "button", onclick: async () => {
      const { pickSound } = await import("./soundPicker.js");
      if (await pickSound(d, use)) { forgetDeen(); draw(); }
    } }, icon(use === "prayer" ? "mosque" : "sparkle"), h("span", { class: "grow" }, h("small", null, label), h("b", null, soundById(sounds[use])?.name || "Choose")), icon("next"));

    const test = on ? h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { await api.post("/api/deen/test-notify", { kind: "prayer" }); toast("Sent. Check your notifications."); } catch (e) { toast(e.message); } } }, icon("send"), "Send me a test") : null;

    box.replaceChildren(h("section", { class: "card dn-sync", "aria-label": "Prayer alarms" },
      h("div", { class: "dn-sync-top" },
        h("span", { class: "dn-sync-ico" + (thisPhone ? " on" : "") }, icon(thisPhone ? "check" : "bell")),
        h("div", { class: "grow" },
          h("b", null, "Prayer alarms"),
          h("small", null, thisPhone ? `On for this phone${d.subscribed > 1 ? ` and ${d.subscribed - 1} more` : ""}.`
            : on ? "On for another device. Turn them on here too." : "Off on this phone. Turn on for an alarm at each prayer and your azkar reminders.")),
        thisPhone ? null : turnOn, hide),
      h("label", { class: "dn-sync-row" + (on ? "" : " off") },
        h("span", { class: "grow" }, h("b", null, "Alarm at each prayer time"), h("small", null, on ? "Stays on screen until you tap it" : "Turn on notifications first")),
        h("span", { class: "switch" }, sw, h("i"))),
      h("div", { class: "dn-snds" }, soundBtn("prayer", "Prayer sound"), soundBtn("azkar", "Azkar sound")),
      h("div", { class: "dn-sync-acts" }, test,
        h("a", { class: "btn ghost small", href: "/deen/settings", "data-link": "" }, icon("sliders"), "All reminders"))));
  };
  draw();
  return box;
}
