// v1.28 My data and offline (Me → Data and offline): how much mobile data the app used today, this week and this month,
// what it saved by keeping things on the phone, the on-screen message and the data saver, and what is kept on this
// phone for offline use, including My Deen (the Qur'an text, the azkar recitations and chosen surahs).
import { state, syncNow } from "../main.js";
import { seesIslamic } from "../profileRules.js";
import { confirmDialog, h, icon, plural, toast } from "../ui.js";
import { dataSummary, fmtData, onWifi } from "../datameter.js";
import { DATA_MODES, dataPrefs, lowData, setDataPrefs } from "../dataMode.js"; // v2.90 new file: never stale
import { online, pending, savedCourses } from "../offline.js";
import { SURAHS } from "../deen/quran.js";
import { readyCard, waitingCard } from "./dataReady.js"; // v3.4
import { waiting as changesWaiting } from "../outbox.js";
import { clearDeenAudio, deenOfflineStatus, pendingDeen, removeSurahAudio, saveAzkarAudio, saveQuranText, saveSurahAudio, surahAudioSize } from "../deenOffline.js";

const KINDS = {
  app: ["Opening the app", "phone"], updates: ["App updates", "refresh"], study: ["Courses and lessons", "book"], simrah: [`Simrah's answers`, "sparkle"],
  deen: ["My Deen", "mosque"], audio: ["Qur'an recitations", "speaker"], pictures: ["Pictures", "image"], videos: ["Videos", "play"], uploads: ["Sending files", "upload"],
};

const switchRow = (title, sub, on, onChange) => {
  const input = h("input", { type: "checkbox", checked: !!on });
  input.addEventListener("change", () => onChange(input.checked));
  return h("label", { class: "switch-row" }, h("span", null, h("b", null, title), sub ? h("small", null, sub) : null), h("span", { class: "switch" }, input, h("i")));
};

/** A button that runs a long save with a progress bar under it. */
function saver(label, ico, run) {
  const bar = h("div", { class: "du-prog", hidden: true }, h("i"));
  const btn = h("button", { class: "btn soft small", type: "button" }, icon(ico), label);
  let ctrl = null;
  btn.addEventListener("click", async () => {
    if (ctrl) { ctrl.abort(); return; }
    if (!online()) return toast("You're offline. Connect (Wi-Fi is best) and try again.");
    ctrl = new AbortController();
    bar.hidden = false;
    btn.replaceChildren(icon("stop"), "Stop");
    try {
      await run({ signal: ctrl.signal, onProgress: (d, t) => { bar.firstChild.style.width = `${Math.round((d / Math.max(1, t)) * 100)}%`; } });
    } catch (e) { toast(e.message || "Couldn't save just now."); }
    ctrl = null;
    window.dispatchEvent(new CustomEvent("data-page"));
  });
  return h("div", { class: "du-save" }, btn, bar);
}

export async function dataUse({ main, setTitle, onCleanup }) {
  setTitle("My data and offline", "/me");
  main.className = "main du";
  const deenOn = seesIslamic(state.user?.profile, state.user?.role) && state.config.features?.myDeen !== false;

  const draw = async () => {
    const s = dataSummary();
    const p = dataPrefs();
    const t = s.today;
    const est = await navigator.storage?.estimate?.().catch(() => null);
    const courses = await savedCourses();
    const deen = deenOn ? await deenOfflineStatus() : null;

    // Today, in big numbers, and the week and month beside it.
    const hero = h("section", { class: "du-hero" },
      h("div", { class: "du-hero-top" }, h("span", { class: "du-hero-ico" }, icon("wifi")), h("small", null, "Mobile data used by the app today")),
      h("p", { class: "du-big" }, fmtData(t.net)),
      t.saved ? h("p", { class: "du-saved" }, icon("check"), ` ${fmtData(t.saved)} saved by using what's already on your phone`) : null,
      h("div", { class: "du-trio" },
        h("div", null, h("b", null, fmtData(s.week.net)), h("small", null, "Last 7 days")),
        h("div", null, h("b", null, fmtData(s.month.net)), h("small", null, "Last 30 days")),
        h("div", null, h("b", null, fmtData(s.month.saved)), h("small", null, "Saved in 30 days"))),
      h("small", { class: "du-mode" }, icon(lowData() ? "drop" : "bolt"), lowData() ? " Data saver is on" : onWifi() ? " On Wi-Fi" : " Data saver is off"));

    // The last 14 days, as bars.
    const max = Math.max(1, ...s.days.map((d) => d.net));
    const chart = s.days.length > 1 ? h("div", { class: "card du-chart" },
      h("h3", null, "The last two weeks"),
      h("div", { class: "du-bars", role: "img", "aria-label": "Data used each day" }, s.days.map((d) => h("div", { class: "du-bar", title: `${d.day}: ${fmtData(d.net)}` },
        h("i", { style: { height: `${Math.max(3, Math.round((d.net / max) * 100))}%` } }),
        h("small", null, String(Number(d.day.slice(8))))))),
      h("small", { class: "muted" }, `Busiest day: ${fmtData(max)}`)) : null;

    // What it was used for this week.
    const kinds = Object.entries(s.week.kinds).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    const top = Math.max(1, ...kinds.map(([, n]) => n));
    const uses = kinds.length ? h("div", { class: "card du-uses" },
      h("h3", null, "What it was used for (7 days)"),
      ...kinds.map(([k, n]) => {
        const [label, ico] = KINDS[k] || [k, "more"];
        return h("div", { class: "du-use" }, h("span", { class: "du-use-ico" }, icon(ico)),
          h("span", { class: "grow" }, h("span", { class: "row between" }, h("b", null, label.replace("Simrah", state.config.assistantName)), h("small", null, fmtData(n))), h("span", { class: "du-line" }, h("i", { style: { width: `${Math.round((n / top) * 100)}%` } }))));
      })) : null;

    // The message on screen and the data saver.
    // v2.65 four data modes, chosen by the learner: Automatic, Full, Data saver and Offline first.
    const seg = h("div", { class: "du-modes", role: "radiogroup", "aria-label": "Data mode" }, DATA_MODES.map((m) => {
      const b = h("button", { type: "button", class: "du-modebtn" + (p.saver === m.id ? " on" : ""), role: "radio", "aria-checked": String(p.saver === m.id) }, icon(m.ic), h("b", null, m.label), h("small", null, m.note));
      b.addEventListener("click", () => { setDataPrefs({ saver: m.id }); draw(); toast(`Data mode: ${m.label}.`); });
      return b;
    }));
    const settings = h("div", { class: "card du-set" },
      h("h3", null, "Settings"),
      switchRow("Show today's data on screen", "A small note when you open the app, and after every 5 MB. Tap it to come here.", p.meter, (on) => { setDataPrefs({ meter: on }); toast(on ? "You'll see today's data use on screen" : "The on-screen note is off. This page still counts."); }),
      h("div", { class: "field" }, h("span", null, "Data mode"), seg,
        h("small", { class: "muted" }, p.saver === "auto" ? "On by itself when your phone is on mobile data or asks to save data, off on Wi-Fi." : p.saver === "on" ? "Always using less data, even on Wi-Fi." : p.saver === "offline" ? "Offline first: the least data of all. Save surahs, the Qur'an text and courses while on Wi-Fi." : "Off: the best quality all the time."),
        h("small", { class: "muted" }, "With the saver on: Qur'an recitations stream at half the data, courses already on your phone are refreshed at most once a day, and the app checks for updates less often.")));

    // Kept on this phone.
    const syncBtn = h("button", { class: "btn soft small", type: "button" }, icon("download"), "Save all my courses now");
    syncBtn.addEventListener("click", async () => {
      if (!online()) return toast("You're offline. Connect and try again.");
      syncBtn.disabled = true;
      await syncNow({ force: true });
      toast("Your courses are saved on this phone");
      draw();
    });
    const waiting = pending() + pendingDeen() + changesWaiting();
    const queue = await waitingCard(draw), ready = readyCard({ user: state.user, features: state.config.features, courses: courses.size });
    const phone = h("div", { class: "card du-phone" },
      h("h3", null, "Saved on this phone"),
      est?.usage != null ? h("p", { class: "du-store" }, h("b", null, fmtData(est.usage)), ` used for offline copies${est.quota ? ` · about ${fmtData(Math.max(0, est.quota - est.usage))} free for the app` : ""}`) : null,
      h("div", { class: "du-row" }, h("span", { class: "tt-ico" }, icon("saved")),
        h("span", { class: "grow" }, h("b", null, courses.size ? `${plural(courses.size, "course")} work offline` : "No course saved yet"), h("small", null, "Lessons, flashcards, quizzes and mock exams, with no connection")),
        syncBtn),
      h("div", { class: "du-row" }, h("span", { class: "tt-ico" }, icon(waiting ? "clock" : "check")),
        h("span", { class: "grow" }, h("b", null, waiting ? `${plural(waiting, "thing")} waiting to be sent` : "Everything is sent"), h("small", null, "What you do offline is kept here and sent when you're back online"))));

    // My Deen offline.
    let deenCard = null;
    if (deen) {
      const pick = h("select", { "aria-label": "Surah" }, SURAHS.map((x, i) => h("option", { value: i + 1 }, `${i + 1}. ${x.name} (${x.ayahs} ayahs, about ${fmtData(surahAudioSize(i + 1))})`)));
      pick.value = "18";
      const surahSave = saver("Save its recitation", "download", async (o) => {
        const n = Number(pick.value);
        const r = await saveSurahAudio(n, o);
        toast(r.failed ? `Saved, but ${r.failed} ayah${r.failed === 1 ? "" : "s"} couldn't be fetched. Try again later.` : `${SURAHS[n - 1].name} will play with no connection`);
      });
      deenCard = h("div", { class: "card du-deen" },
        h("h3", null, icon("mosque"), " My Deen offline"),
        h("p", { class: "small muted" }, "Prayer times, azkar, duas and the tasbih already work with no connection. Save these too, best on Wi-Fi:"),
        await import("./deenCampus.js").then((m) => m.schoolOfflineCard({ compact: true })).catch(() => null),
        h("div", { class: "du-row" }, h("span", { class: "tt-ico" }, icon("quran")),
          h("span", { class: "grow" }, h("b", null, deen.text >= 114 ? "The whole Qur'an text is saved" : `The Qur'an text: ${deen.text} of 114 surahs saved`), h("small", null, "Arabic, English and Hausa. About 2 MB.")),
          deen.text >= 114 ? icon("check") : saver("Save all", "download", async (o) => { const r = await saveQuranText(o); toast(r.failed ? "Most of it is saved. Try again to finish." : "The whole Qur'an text is on your phone"); })),
        h("div", { class: "du-row" }, h("span", { class: "tt-ico" }, icon("speaker")),
          h("span", { class: "grow" }, h("b", null, deen.azkar ? "Azkar recitations are saved" : "Azkar recitations"), h("small", null, "Ayat al-Kursi, the last ayahs of al-Baqarah, the three Quls and your teacher's recordings. About 3 MB.")),
          deen.azkar ? icon("check") : saver("Save", "download", async (o) => { const d = await import("./deen.js").then((m) => m.deenData()).catch(() => null); const r = await saveAzkarAudio({ map: d?.audio || {}, ...o }); toast(r.failed ? "Some couldn't be fetched. Try again later." : "The azkar will play with no connection"); })),
        h("div", { class: "du-surah" }, h("label", { class: "field" }, h("span", null, "Listen to a surah with no connection"), pick), surahSave),
        deen.audioSurahs.length ? h("div", { class: "du-kept" }, h("small", { class: "muted" }, "Recitations on this phone:"),
          h("div", { class: "chips" }, deen.audioSurahs.map((n) => {
            const c = h("button", { class: "chip", type: "button", title: "Remove" }, SURAHS[n - 1].name, icon("x"));
            c.addEventListener("click", async () => { await removeSurahAudio(n); toast(`${SURAHS[n - 1].name} removed from this phone`); draw(); });
            return c;
          }))) : null,
        deen.clips ? h("small", { class: "muted" }, `${plural(deen.clips, "Arabic voice clip")} kept after the first listen, so they play offline.`) : null,
        deen.audioFiles || deen.clips ? h("button", { class: "btn ghost small", type: "button", onclick: async () => {
          if (!(await confirmDialog("Remove saved recitations?", "The recitations and voice clips on this phone are removed to free space. The Qur'an text stays.", "Remove", true))) return;
          await clearDeenAudio(); toast("Removed"); draw();
        } }, icon("trash"), "Remove saved recitations") : null);
    }

    const clearLog = h("button", { class: "btn ghost small", type: "button" }, icon("refresh"), "Start counting again");
    clearLog.addEventListener("click", async () => {
      if (!(await confirmDialog("Start counting again?", "Today's, this week's and this month's figures go back to zero on this phone.", "Reset"))) return;
      try { localStorage.removeItem("lwm-data-log"); } catch { /* blocked */ }
      draw();
    });

    main.replaceChildren(...[queue, ready, hero, chart, uses, settings, phone, deenCard].filter(Boolean),
      h("p", { class: "tiny muted du-foot" }, "Counted on this phone, so it can differ a little from your network's figure. Nothing here is sent to anyone."),
      h("div", { class: "row center" }, clearLog));
  };
  await draw();
  const again = () => { if (main.isConnected) draw(); };
  window.addEventListener("data-page", again);
  onCleanup(() => window.removeEventListener("data-page", again));
}
