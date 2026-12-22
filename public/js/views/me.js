import { circlesCard } from "./circles.js";
import { mailOfferOn, setMailOffer } from "../mailOffer.js";
import { widgetOn, setWidgetOn, editFavs } from "../favDock.js";
import { connectSection } from "./connect.js";
import { api } from "../api.js";
import { inviteCard } from "./share.js";
import { myCertificates } from "./book.js";
import { go, isPro, learnerType, refreshUser, signOut, state, syncNow } from "../main.js";
import { online, pending, savedCourses } from "../offline.js";
import { avatar, h, icon, modal, plural, squarePhoto, toast } from "../ui.js";
import { okPhone } from "../profileRules.js";
import { allowanceMeter, pendingFor, requestMore } from "../quota.js";
import { phoneInput } from "../phoneInput.js";

const isStudentRole = () => ["secondary", "university", "tertiary", "both", "student"].includes(state.user?.profile?.role);
/** v2.93.3 where "Edit profile" goes: researchers have their own form, everyone else the full profile form. */
const editHref = () => (state.user?.profile?.role === "researcher" ? "/research/setup?edit=1" : "/welcome?edit=1");
/** v1.41 Deleting your own account (the app stores require it inside the app; it works on the website too). */
function deleteButton() {
  return h("button", { class: "btn ghost block me-delete", type: "button", onclick: async () => {
    const pw = h("input", { class: "input", type: "password", autocomplete: "current-password", placeholder: "Your password" });
    const yes = await modal("Delete your account?", h("div", { class: "stack" },
      h("p", null, "This removes your account and everything in it for good: your courses, lessons, progress, notes, certificates and My Deen records. It can't be undone."),
      h("p", { class: "small muted" }, "If you pay for a plan, it is cancelled first, so you won't be charged again."),
      h("label", { class: "field" }, h("span", null, "Type your password to confirm"), pw)),
    [{ label: "Keep my account", class: "ghost", value: false }, { label: "Delete for good", class: "danger", value: true }]);
    if (!yes) return;
    try {
      await api.post("/api/me/delete", { password: pw.value }, { noOffline: true });
      try { localStorage.clear(); } catch { /* private mode */ }
      toast("Your account has been deleted.");
      setTimeout(() => location.replace("/"), 900);
    } catch (e) { toast(e.message, "error"); }
  } }, icon("trash"), "Delete my account");
}

/** v1.43 Name, phone number, who sees it, and the exam date, in one sheet. The phone number is required. */
export async function editDetails(u) {
  const pr = u.profile || {};
  const name = h("input", { class: "input", value: u.name, maxlength: 80, autocomplete: "name" });
  const phone = phoneInput(pr.phone || "");
  const phone0 = phone.value;
  const share = h("select", { class: "input" },
    h("option", { value: "admin", selected: pr.phoneShare !== "circle" }, "Only me and the administrators"),
    h("option", { value: "circle", selected: pr.phoneShare === "circle" }, "Also my Nikah and Usrah circles"));
  const exam = h("input", { class: "input", type: "date", value: u.examDate || "" });
  const err = h("p", { class: "form-error", role: "alert" });
  const body = h("div", { class: "stack" },
    h("label", { class: "field" }, h("span", null, "Name"), name),
    h("label", { class: "field" }, h("span", null, "Phone number"), phone.el),
    h("label", { class: "field" }, h("span", null, "Who can see my number"), share, h("small", { class: "muted" }, "Study circles never show phone numbers.")),
    pr.role === "self-employed" ? null : h("label", { class: "field" }, h("span", null, "Main exam date (optional)"), exam, h("small", { class: "muted" }, "You can also set a date per course.")),
    err,
    // v2.34.1 Deleting the account lives here, with the rest of your personal details.
    h("div", { class: "me-danger" }, h("b", null, "Delete your account"), h("small", { class: "muted" }, "Removes your account and everything in it for good."), deleteButton()));
  for (;;) {
    if ((await modal("Personal details", body, [{ label: "Cancel", class: "ghost", value: false }, { label: "Save", value: true }])) !== true) return false;
    if (name.value.trim().length < 2) { err.textContent = "Enter your name."; continue; }
    const phoneChanged = phone.value !== phone0; // v2.93.3 a missing or old number never stops someone changing their name
    if (phoneChanged && (phone.input.value.trim() || pr.phone) && u.role !== "admin" && !okPhone(phone.value)) { err.textContent = "Enter a valid phone number for the selected country."; continue; }
    try {
      await api.patch("/api/me", { name: name.value, examDate: exam.value || null, profile: { ...(phoneChanged ? { phone: phone.value } : {}), phoneShare: share.value } });
      await refreshUser();
      toast("Saved");
      return true;
    } catch (e) { err.textContent = e.message; }
  }
}

async function changePassword() {
  const inp = (label, name, ac) => h("label", { class: "field" }, h("span", null, label), h("input", { class: "input", type: "password", name, autocomplete: ac, minlength: 8 }));
  const form = h("form", { class: "stack", onsubmit: (e) => e.preventDefault() },
    inp("Current password", "current", "current-password"), inp("New password", "next", "new-password"), inp("Confirm new password", "confirm", "new-password"),
    h("p", { class: "form-error", role: "alert" }));
  const err = form.querySelector(".form-error");
  for (;;) {
    if ((await modal("Change password", form, [{ label: "Cancel", class: "ghost", value: false }, { label: "Change password", value: true }])) !== true) return;
    const d = new FormData(form);
    if (d.get("next") !== d.get("confirm")) { err.textContent = "The two new passwords don't match."; continue; }
    try {
      await api.post("/api/me/password", { current: d.get("current"), next: d.get("next"), confirm: d.get("confirm") });
      return toast("Password changed");
    } catch (e) { err.textContent = e.message; }
  }
}

/**
 * v1.43 the profile, made simpler for every learner: the card at the top, four quick places, then two short lists
 * (your account, help). Places that now live in the Study and Grow trays (My Path, School, Timetable, Study record,
 * Helpers) are no longer repeated here, and the edit forms open as sheets instead of long folds.
 */
export async function me({ main, setTitle }) {
  setTitle("Profile");
  const u = await api.get("/api/me");
  const who = state.config.assistantName;

  // Appearance: three choices, changed in place.
  const theme = h("div", { class: "seg me-seg" });
  let current = document.documentElement.dataset.theme || "light";
  const drawTheme = () => theme.replaceChildren(...[["light", "Light"], ["dark", "Dark"], ["auto", "Match my phone"]].map(([v, l]) => {
    const b = h("button", { class: v === current ? "on" : "", type: "button", "aria-pressed": String(v === current) }, l);
    b.addEventListener("click", () => {
      current = v;
      if (v === "light") delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = v;
      try { v === "light" ? localStorage.removeItem("theme") : localStorage.setItem("theme", v); } catch { /* ignore */ }
      window.dispatchEvent(new Event("themechange")); // the phone's status bar follows
      drawTheme();
    });
    return b;
  }));
  drawTheme();

  const logout = h("button", { class: "btn ghost block" }, icon("logout"), "Sign out");
  logout.addEventListener("click", () => { logout.disabled = true; signOut(); });

  // Courses kept on this device so they work with no connection.
  const saved = await savedCourses();
  const offlineBtn = h("button", { class: "btn soft small", type: "button", "aria-label": "Update the offline copies" }, icon("download"), "Update");
  offlineBtn.addEventListener("click", async () => {
    if (!online()) return toast("You're offline — connect to update the saved copies.");
    offlineBtn.disabled = true;
    await syncNow({ force: true });
    toast("Your courses are saved for offline use");
    go("/me", { replace: true });
  });

  const pr = u.profile || {};
  // One line about who this is: what they study, where, at what level.
  const TYPE_LABEL = { secondary: "Secondary school", university: "University", tertiary: state.config.profileOptions?.tertiaryTypes?.find((x) => x.id === pr.institutionType)?.label || pr.institutionType || "Polytechnic / college", professional: "Working professional", both: "Working and studying" };
  const t = learnerType();
  const about = (t === "professional" ? [pr.jobTitle, pr.employer]
    : t === "secondary" ? [pr.schoolClass, pr.institution]
    : t === "both" ? [pr.programme, pr.jobTitle]
    : [pr.programme, pr.institution]).filter(Boolean).slice(0, 2);
  if (t) about.unshift(TYPE_LABEL[t]);
  const photoBox = h("div", { class: "me-hero-in" });
  const photoInput = h("input", { type: "file", accept: "image/*", class: "sr-only", id: "photo-input" });
  const figs = h("div", { class: "me-figs" });
  api.get("/api/insights").then((ins) => {
    const tt = ins?.totals || {};
    figs.replaceChildren(...[[ins?.courses?.length || 0, "courses"], [tt.lessons || 0, "lessons"], [tt.answered || 0, "answers"]]
      .map(([n, l]) => h("div", null, h("b", null, Number(n).toLocaleString()), h("small", null, l))));
  }).catch(() => figs.remove());
  const drawPhoto = (user) => {
    const remove = user.avatarUrl ? h("button", { class: "me-icon-btn", type: "button", "aria-label": "Remove photo", title: "Remove photo" }, icon("trash")) : null;
    remove?.addEventListener("click", async () => {
      const next = await api.del("/api/me/avatar");
      state.user = { ...state.user, avatarUrl: next.avatarUrl };
      drawPhoto(next);
      document.querySelector(".top-avatar")?.replaceChildren(avatar(next, 34));
      toast("Photo removed");
    });
    photoBox.replaceChildren(
      h("div", { class: "me-cover", "aria-hidden": "true" }, h("i"), h("i"), h("i")),
      h("label", { class: "me-avatar", for: "photo-input", title: user.avatarUrl ? "Change photo" : "Add photo" }, avatar(user, 92), h("span", { class: "me-cam", "aria-hidden": "true" }, icon("camera")), h("span", { class: "sr-only" }, user.avatarUrl ? "Change photo" : "Add photo")),
      h("div", { class: "me-id" }, h("b", { class: "me-name" }, user.name), h("p", { class: "me-email" }, u.email),
        about.length ? h("div", { class: "me-chips" }, about.map((x, i) => h("span", { class: i === 0 ? "lead" : "" }, x))) : null),
      // v2.36 study figures and the study profile are for students; everyone else edits who they are in one tap.
      isStudentRole() ? figs : null,
      h("div", { class: "me-hero-actions" }, h("a", { class: "btn small me-edit", href: editHref(), "data-link": "" }, icon("pencil"), "Edit profile"), remove));
  };
  photoInput.addEventListener("change", async () => {
    const file = photoInput.files[0];
    photoInput.value = "";
    if (!file) return;
    try {
      const next = await api.post("/api/me/avatar", { image: await squarePhoto(file) });
      state.user = { ...state.user, avatarUrl: next.avatarUrl };
      drawPhoto(next);
      document.querySelector(".top-avatar")?.replaceChildren(avatar(next, 34));
      toast("Photo updated");
    } catch (err) {
      toast(err.message || "That photo couldn't be used.");
    }
  });
  drawPhoto(u);

  // The week's allowance, with the way to ask for more (only for plans that have one).
  const q = await api.get("/api/quota", { noOffline: true }).catch(() => null);
  const allowBox = h("div");
  const drawAllowance = (quota) => {
    if (!quota?.limited || ["researcher", "self-employed"].includes(state.user?.profile?.role)) return allowBox.replaceChildren(); // v2.41.3 study allowances mean nothing in Research or Business
    const line = (kind, label) => {
      const wait = pendingFor(quota, kind);
      const ask = h("button", { class: "btn ghost small", type: "button", disabled: !!wait }, wait ? "Request sent" : "Ask for more");
      ask.addEventListener("click", async () => { const fresh = await requestMore(quota, kind); if (fresh) drawAllowance(fresh); });
      return h("div", { class: "allow-line" }, h("div", { class: "grow" }, h("b", null, label), allowanceMeter(quota, kind, { compact: true, short: true })), ask);
    };
    allowBox.replaceChildren(h("h3", { class: "section-title" }, quota.period === "month" ? "This month" : "This week"),
      h("div", { class: "card rows" }, line("courses", "Course uploads"), line("solves", "Quick Solve")));
  };
  drawAllowance(q);

  const ico = (ic) => h("span", { class: "tt-ico" }, icon(ic));
  const text = (title, sub) => h("span", { class: "grow" }, h("b", null, title), sub ? h("small", null, sub) : null);
  const row = (href, ic, title, sub, cls = "") => h("a", { class: "row-link " + cls, href, "data-link": "" }, ico(ic), text(title, sub), icon("next"));
  const act = (ic, title, sub, onclick) => h("button", { class: "row-link", type: "button", onclick }, ico(ic), text(title, sub), icon("next"));
  const tile = (href, ic, label, badge) => h("a", { class: "me-tile", href, "data-link": "" }, h("span", { class: "me-tile-ico" }, icon(ic), badge ? h("b", { class: "badge-dot" }, badge > 99 ? "99+" : badge) : null), h("span", null, label));
  const extras = [inviteCard({ compact: true }), myCertificates(), circlesCard(), connectSection()].filter(Boolean);
  const detailsSub = [pr.phone || "Add your phone number", u.examDate ? `exam ${new Date(u.examDate + "T12:00").toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : null].filter(Boolean).join(" · ");
  const planLabel = state.config.billing ? "Your plan" : "Plans";

  main.className = "main me-page";
  // v2.36 a calmer Profile: four tiles, then three short groups (You, Simrah, Help), the rest folded away.
  const uiNow = (await import("./chat.js")).uiMode();
  const uiSeg = h("div", { class: "seg me-seg me-uiseg", role: "radiogroup", "aria-label": "How you use Simrah" }, [["chat", "Chat first"], ["app", "Classic app"]].map(([v, l]) => h("button", { type: "button", class: v === uiNow ? "on" : "", "aria-checked": String(v === uiNow), role: "radio", onclick: async (e) => { (await import("./chat.js")).setUiMode(v); uiSeg.querySelectorAll("button").forEach((b) => { b.classList.toggle("on", b === e.currentTarget); b.setAttribute("aria-checked", String(b === e.currentTarget)); }); toast(v === "chat" ? "Simrah AI is now your home." : "The classic app is now your home."); } }, l)));
  const student = ["secondary", "university", "tertiary", "both", "student"].includes(pr.role);
  const moveBox = h("div"); import("../profileMove.js").then((m) => m.moveNotice()).then((n) => { if (n) moveBox.replaceChildren(n); }).catch(() => {}); // v2.87 a pending or decided type change
  main.replaceChildren(
    h("h2", { class: "page-title sr-only" }, "Profile"),
    h("section", { class: "me-hero" }, photoBox, photoInput),
    moveBox,
    u.role === "admin" ? h("a", { class: "card flat row-link admin-link", href: "/admin", "data-link": "" }, ico("shield"), text("Administration", "Users, settings, Simrah AI, the AI and developer tools"), icon("next")) : null,
    h("nav", { class: "me-quick", "aria-label": "Quick links" },
      tile("/plans", "star", planLabel),
      tile("/inbox", "bell", "Notifications", state.unread),
      tile("/look", "palette", "Make it yours"),
      student ? tile("/progress", "chart", "Progress") : tile("/docs", "scan", "My documents")),
    allowBox,

    h("h3", { class: "section-title" }, "You"),
    h("div", { class: "card rows" },
      act("user", "Personal details", `${detailsSub} · delete account`, async () => { if (await editDetails(u)) go("/me", { replace: true }); }),
      act("lock", "Password", "Change the password you sign in with", changePassword),
      row("/wallet", "wallet", "Simrah wallet", "Top up, pay bills and send money"), // v2.81
      row("/messages", "chat", "Simchat", "Message and call people on Simrah and the Simrah team"), // v2.81
      student ? row("/guardian", "family", "Guardian", "Link a parent or guardian") : null,
      h("div", { class: "row-link static me-appear" }, ico("moon"), text("Appearance"), theme),
      h("div", { class: "row-link static" }, ico("wifi"),
        h("a", { class: "grow me-inline-link", href: "/data", "data-link": "" }, h("b", null, "Data and offline"),
          h("small", null, [saved.size ? `${plural(saved.size, "course")} offline` : "Nothing offline yet", pending() ? `${plural(pending(), "thing")} to sync` : null].filter(Boolean).join(" · "))),
        offlineBtn)),

    state.config.features?.chat !== false ? h("h3", { class: "section-title" }, "Simrah") : null,
    state.config.features?.chat !== false ? h("div", { class: "card rows" },
      h("div", { class: "row-link static me-uirow" }, ico("chat"), text("How you use Simrah", "Chat first, or the classic app with menus"), uiSeg),
      h("div", { class: "row-link static" }, ico("star"), text("Favourites widget", "A small see-through icon on the edge of your screen with your favourite apps"), h("button", { class: "btn small", type: "button", onclick: () => editFavs() }, widgetOn() ? "Edit" : "Create")),
      h("label", { class: "row-link static" }, ico("mail"), text("Offer to email my files", "After you save or export a file, show “Send to my email”"), h("input", { type: "checkbox", checked: mailOfferOn(), "aria-label": "Offer to email my files", onchange: (e) => setMailOffer(e.target.checked) })),
      row("/chat?memory=1", "bookmark", "What Simrah remembers about you", "See or delete what she has learnt, or switch memory off in chat settings"),
      row("/know-me", "user", "Know me", "What Simrah knows about you, in one page"),
      row("/history", "history", "History", "Your past answers and chats")) : null,

    extras.length ? h("details", { class: "card fold me-fold" },
      h("summary", null, ico("heart"), text("Invites, certificates and connections", "Tell friends, your certificates, WhatsApp"), h("i", { class: "fold-caret", "aria-hidden": "true" })),
      h("div", { class: "fold-body" }, ...extras)) : null,

    h("h3", { class: "section-title" }, "Help"),
    h("div", { class: "card rows" },
      state.config.features?.support !== false ? row("/support", "lifebuoy", "Help and support", "Contact us or report a problem") : null,
      row("/guide", "play", "Quick tour", "Everything the app can do"),
      row("/privacy", "shield", "Privacy", "What we keep, and deleting your account"),
      row("/install", "download", "Get the app", "Computer, Android or iPhone", "install-only-browser"),
      act("share", "Tell a friend", "Share the app on WhatsApp", async () => {
        const msg = `I use ${state.config.appName}: an AI chat with built-in tools for documents, pictures, health, faith and more. Try it:`;
        const url = location.origin;
        try {
          if (navigator.share) await navigator.share({ title: state.config.appName, text: msg, url });
          else { await navigator.clipboard.writeText(`${msg} ${url}`); toast("Link copied. Paste it to a friend"); }
        } catch (e) { if (e?.name !== "AbortError") toast(url); }
      })),
    h("div", { class: "me-signout" }, logout),
    h("p", { class: "tiny muted center", style: { marginTop: "14px" } }, `${state.config.appName} ${state.config.version || ""} · your files and chats stay private to you.`),
  );
}
