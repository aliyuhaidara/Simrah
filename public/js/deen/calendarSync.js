// v1.25.1 prayer times in the learner's own calendar, with the steps that work on a phone.
// Google Calendar can only add a calendar by link from its full (computer) page, and its app has no such button, so on a
// phone the learner copies the link, opens that page, pastes it, then turns on Sync in the app. Google shows the times of
// a linked calendar but doesn't ring for them, so Simrah's own prayer alarm does the ringing on Android. The iPhone
// calendar keeps the alarm when "Remove alerts" is off, and Samsung, Huawei and Outlook calendars import the file with it.
import { h, icon, sheet, toast } from "../ui.js";

const ADD_BY_URL = "https://calendar.google.com/calendar/u/0/r/settings/addbyurl";
const isPhone = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
const isApple = () => /iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent) && "ontouchend" in document;

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Link copied"); return true; }
  catch {
    // Older phones: select the text so a long press copies it.
    toast("Press and hold the link to copy it");
    return false;
  }
}

function step(n, title, ...body) {
  return h("li", { class: "cs-step" }, h("b", { class: "cs-n" }, String(n)), h("div", { class: "grow" }, h("b", null, title), ...body));
}

function googleSteps(url) {
  return sheet("Add to Google Calendar", (close) => {
    const link = h("input", { class: "input cs-link", readonly: true, value: url, onfocus: (e) => e.target.select() });
    return h("div", { class: "stack cs-sheet" },
      h("p", { class: "small muted", style: { margin: 0 } }, "Google only lets you add a calendar by link from its full page, not from the app. It takes a minute, once."),
      h("ol", { class: "cs-steps" },
        step(1, "Copy your link", link, h("button", { class: "btn soft small", type: "button", onclick: () => copy(url) }, icon("copy"), "Copy link")),
        step(2, "Open Google's \"From URL\" page",
          h("p", { class: "small muted" }, "Sign in with the same Google account as your phone. If Google opens its app or a small page instead, tap ⋮ in Chrome, tick \"Desktop site\" and tap this button again."),
          h("a", { class: "btn small", href: ADD_BY_URL, target: "_blank", rel: "noopener", onclick: () => copy(url) }, icon("calendar"), "Open Google Calendar")),
        step(3, "Paste and add", h("p", { class: "small muted" }, "Paste the link into \"URL of calendar\" and tap \"Add calendar\".")),
        step(4, "Turn on Sync in the app", h("p", { class: "small muted" }, "In the Google Calendar app: ☰ menu, Settings, \"Prayer times\", then turn on Sync. The prayers show within a few minutes and update by themselves."))),
      h("p", { class: "tiny muted cs-note" }, icon("bell"), " Google shows the times of a linked calendar but doesn't ring for them. Keep \"Prayer alarm\" on in these settings and Simrah rings at each prayer."),
      h("button", { class: "btn ghost", type: "button", onclick: () => close() }, "Done"));
  });
}

function appleSteps(webcal) {
  return sheet("Add to iPhone calendar", (close) => h("div", { class: "stack cs-sheet" },
    h("ol", { class: "cs-steps" },
      step(1, "Tap \"Subscribe\"", h("a", { class: "btn small", href: webcal }, icon("calendar"), "Open in Calendar")),
      step(2, "Keep the alarms", h("p", { class: "small muted" }, "On the next screen turn off \"Remove alerts\" (or set Alerts to keep), then tap Add. Your iPhone then rings at each prayer.")),
      step(3, "Done", h("p", { class: "small muted" }, "The prayers update by themselves every day."))),
    h("button", { class: "btn ghost", type: "button", onclick: () => close() }, "Done")));
}

export function prayerCalendarCard(d) {
  const cal = d.prayerCal;
  if (!cal?.url) return null;
  const webcal = cal.url.replace(/^https?:/, "webcal:");
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  const file = `${cal.path}?download=1`;
  const googleBtn = h("a", { class: "btn", href: google, target: "_blank", rel: "noopener" }, icon("calendar"), "Add to Google Calendar");
  // On a computer Google's own "add this calendar?" page works straight from the link; on a phone it needs the steps.
  googleBtn.addEventListener("click", (e) => { if (isPhone()) { e.preventDefault(); googleSteps(cal.url); } });
  const appleBtn = h("a", { class: "btn soft", href: webcal }, icon("phone"), "Add to iPhone calendar");
  appleBtn.addEventListener("click", (e) => { e.preventDefault(); appleSteps(webcal); });
  return h("section", { class: "card stack dn-calsync" },
    h("h3", null, icon("calendar"), " Prayer times in my calendar"),
    h("p", { class: "small muted", style: { margin: 0 } }, "See the five prayers in your phone's calendar. It updates itself for your town every day."),
    h("div", { class: "row wrap", style: { gap: "8px" } }, isApple() ? [appleBtn, googleBtn] : [googleBtn, appleBtn]),
    h("div", { class: "row wrap", style: { gap: "8px" } },
      h("a", { class: "btn ghost small", href: file, download: "prayer-times.ics" }, icon("download"), "Download 30 days (Samsung, Huawei, Outlook)"),
      h("button", { class: "btn ghost small", type: "button", onclick: () => copy(cal.url) }, icon("copy"), "Copy link")),
    h("small", { class: "muted" }, "The downloaded file rings at each prayer in calendars that import it; download it again after 30 days. Keep your link private: it shows your prayer times."));
}
