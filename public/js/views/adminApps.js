// v1.41 Administration → Phone apps: what the Android app (Google Play) and the iPhone app (App Store) need from the
// server: Android's signing fingerprints, Apple's Team ID and push key, store links, and whether the apps sell plans.
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";

const copy = async (text, what = "Copied") => { try { await navigator.clipboard.writeText(text); toast(what); } catch { prompt("Copy this:", text); } };

export async function adminApps({ main, setTitle }) {
  setTitle("Phone apps", "/admin");
  main.className = "main wide admin-page";
  main.dataset.norename = "";
  let d = await api.get("/api/admin/apps");
  const origin = d.origin || location.origin;

  const save = async (body, btn, done = "Saved") => {
    if (btn) btn.disabled = true;
    try { d.settings = (await api.put("/api/admin/apps", body)).settings; toast(done); draw(); } catch (e) { toast(e.message); } finally { if (btn) btn.disabled = false; }
  };
  const field = (label, input, note) => h("label", { class: "field" }, h("span", null, label), input, note ? h("small", { class: "muted" }, note) : null);
  const check = (key, label, note) => {
    const c = h("input", { type: "checkbox", checked: !!d.settings[key] });
    c.addEventListener("change", () => save({ [key]: c.checked }));
    return h("label", { class: "check-row" }, c, h("span", null, h("b", null, label), note ? h("small", { class: "muted", style: { display: "block" } }, note) : null));
  };
  const status = (ok, yes, no) => h("span", { class: `pill ${ok ? "good" : "warn"}` }, ok ? yes : no);
  const fileLink = (path) => h("button", { class: "btn ghost small", type: "button", onclick: () => window.open(origin + path, "_blank", "noopener") }, icon("globe"), path.replace("/.well-known/", ""));

  function android() {
    const s = d.settings;
    const pkg = h("input", { class: "input", value: s.androidPackage });
    const shas = h("textarea", { class: "input", rows: 4, spellcheck: false, placeholder: "AB:CD:…" }, s.androidSha256.join("\n"));
    const link = h("input", { class: "input", value: s.androidLink, placeholder: "https://play.google.com/store/apps/details?id=…", inputmode: "url" });
    const btn = h("button", { class: "btn small", type: "button" }, "Save Android");
    btn.addEventListener("click", () => save({ androidPackage: pkg.value, androidSha256: shas.value, androidLink: link.value }, btn));
    return h("div", { class: "card stack" },
      h("div", { class: "row between wrap" }, h("h3", { class: "section-title", style: { margin: 0 } }, icon("phone"), " Android (Google Play)"), status(s.androidSha256.length, "Ready", "Needs a fingerprint")),
      h("p", { class: "small muted", style: { margin: 0 } }, "The Android app is Chrome showing this site full screen. Android only removes the address bar when the file below lists the app's signing keys. After the first upload to Google Play, add the ", h("b", null, "App signing key"), " fingerprint from Play Console → Test and release → App integrity → App signing. Keep the upload key's fingerprint too, for test copies installed by hand."),
      field("Package name", pkg),
      field("SHA-256 fingerprints (one a line)", shas),
      field("Google Play link (optional)", link, "Shown on the website's Get the app buttons once the app is live."),
      h("div", { class: "row wrap", style: { gap: "8px" } }, btn, fileLink("/.well-known/assetlinks.json")));
  }

  function androidPush() {
    const s = d.settings;
    const key = h("textarea", { class: "input", rows: 4, spellcheck: false, placeholder: s.fcmSet ? `A key is saved for the Firebase project ${s.fcmProject}. Paste a new one only to replace it.` : '{ "type": "service_account", "project_id": "…", … }' });
    const btn = h("button", { class: "btn small", type: "button" }, "Save Android notifications");
    btn.addEventListener("click", () => key.value.trim() ? save({ fcmServiceAccount: key.value }, btn) : toast("Paste the service-account file first."));
    const test = h("button", { class: "btn soft small", type: "button", disabled: !s.androidPushReady }, icon("bell"), "Send me a test");
    test.addEventListener("click", async () => {
      test.disabled = true;
      try { const r = await api.post("/api/admin/apps/test", { platform: "android" }); toast(`Sent to ${r.sent} Android phone${r.sent === 1 ? "" : "s"}`); } catch (e) { toast(e.message); } finally { test.disabled = false; }
    });
    return h("div", { class: "card stack" },
      h("div", { class: "row between wrap" }, h("h3", { class: "section-title", style: { margin: 0 } }, icon("bell"), " Android app notifications"), status(s.androidPushReady, "Ready", "Needs the Firebase key")),
      h("p", { class: "small muted", style: { margin: 0 } }, "The standalone Android app gets prayer alarms, azkar and study reminders through Firebase. In the Firebase console open Project settings → Service accounts → Generate new private key, open the downloaded .json file in Notepad and paste everything here."),
      field(s.fcmSet ? "Firebase service-account key: saved" : "Firebase service-account key", key, "Kept on the server only. It is never shown again or included in a blueprint."),
      h("div", { class: "row wrap", style: { gap: "8px" } }, btn, test, s.fcmSet ? h("button", { class: "btn ghost small", type: "button", onclick: () => save({ removeFcm: true }, null, "Firebase key removed") }, icon("trash"), "Remove the key") : null),
      h("small", { class: "muted" }, `${d.phones.android || 0} learner${d.phones.android === 1 ? " has" : "s have"} notifications on in the Android app.`));
  }

  function iphone() {
    const s = d.settings;
    const bundle = h("input", { class: "input", value: s.iosBundle });
    const team = h("input", { class: "input", value: s.iosTeam, placeholder: "e.g. A1B2C3D4E5", maxlength: 10 });
    const keyId = h("input", { class: "input", value: s.apnsKeyId, placeholder: "e.g. 9XYZ8ABC7D", maxlength: 10 });
    const key = h("textarea", { class: "input", rows: 4, spellcheck: false, placeholder: s.apnsKeySet ? "A key is saved. Paste a new one only to replace it." : "-----BEGIN PRIVATE KEY-----\n…\n-----END PRIVATE KEY-----" });
    const link = h("input", { class: "input", value: s.iosLink, placeholder: "https://apps.apple.com/app/id…", inputmode: "url" });
    const btn = h("button", { class: "btn small", type: "button" }, "Save iPhone");
    btn.addEventListener("click", () => save({ iosBundle: bundle.value, iosTeam: team.value, apnsKeyId: keyId.value, ...(key.value.trim() ? { apnsKey: key.value } : {}), iosLink: link.value }, btn));
    const test = h("button", { class: "btn soft small", type: "button", disabled: !s.iosPushReady }, icon("bell"), "Send me a test");
    test.addEventListener("click", async () => {
      test.disabled = true;
      try { const r = await api.post("/api/admin/apps/test", {}); toast(`Sent to ${r.sent} iPhone${r.sent === 1 ? "" : "s"}`); } catch (e) { toast(e.message); } finally { test.disabled = false; }
    });
    return h("div", { class: "card stack" },
      h("div", { class: "row between wrap" }, h("h3", { class: "section-title", style: { margin: 0 } }, icon("phone"), " iPhone and iPad (App Store)"), status(s.iosPushReady, "Notifications ready", s.iosTeam ? "Needs the push key" : "Needs the Team ID")),
      h("p", { class: "small muted", style: { margin: 0 } }, "Apple's web view has no web push, so the iPhone app gets study reminders, prayer alarms and azkar through Apple's push service. Make one key in your Apple developer account (Certificates, Identifiers & Profiles → Keys → +, tick Apple Push Notifications service), download the AuthKey_….p8 file once, open it in Notepad and paste it here. The Team ID is under Membership."),
      h("div", { class: "pe-grid" }, field("Bundle ID", bundle), field("Team ID", team)),
      h("div", { class: "pe-grid" }, field("Push Key ID", keyId), field("App Store link (optional)", link)),
      field(s.apnsKeySet ? "Push key (.p8): saved" : "Push key (.p8)", key, "Kept on the server only. It is never shown again or included in a blueprint."),
      check("apnsSandbox", "Apple test server (sandbox)", "Only for an app run from Xcode on your Mac. TestFlight and App Store copies use the normal server: leave this off."),
      h("div", { class: "row wrap", style: { gap: "8px" } }, btn, test, s.apnsKeySet ? h("button", { class: "btn ghost small", type: "button", onclick: () => save({ removeApnsKey: true }, null, "Push key removed") }, icon("trash"), "Remove the key") : null, fileLink("/.well-known/apple-app-site-association")),
      h("small", { class: "muted" }, `${d.phones.ios} learner${d.phones.ios === 1 ? " has" : "s have"} notifications on in the iPhone app; ${d.phones.web} on the website or the Android app.`));
  }

  function selling() {
    return h("div", { class: "card stack" },
      h("h3", { class: "section-title", style: { margin: 0 } }, icon("card"), " Plans in the apps"),
      h("p", { class: "small muted", style: { margin: 0 } }, "Google Play and the App Store only allow their own billing for subscriptions sold inside an app, and turn down apps that send people to pay elsewhere. So by default the apps show each learner their plan and allowance, with no prices, upgrade buttons or Paystack. Learners upgrade on the website, and their plan works in the app straight away."),
      check("sellInAndroid", "Show plans and Paystack in the Android app", "Only if Google allows it for your app (for example under its alternative billing programme)."),
      check("sellInIos", "Show plans and Paystack in the iPhone app", "Apple turns down apps that do this. Leave it off."));
  }

  function draw() {
    main.replaceChildren(
      h("h2", { class: "page-title" }, icon("phone"), " Phone apps"),
      h("p", { class: "lead" }, "Simrah on Google Play and the App Store. Both apps open this server, so every update you install here reaches them at once, with no new store release."),
      android(), androidPush(), iphone(), selling());
  }
  draw();
}
