import { circlesCard } from "./circles.js";
import { mailOfferOn, setMailOffer } from "../mailOffer.js";
import { widgetOn, editFavs } from "../favDock.js";
import { getMode, setMode } from "../look.js";
import { calm } from "../scenes.js";
import { connectSection } from "./connect.js";
import { api } from "../api.js";
import { inviteCard } from "./share.js";
import { myCertificates } from "./book.js";
import { go, learnerType, refreshUser, signOut, state, syncNow } from "../main.js";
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
    // Deleting is under Profile, Help; a business account opens this sheet from its own shell, so it is here too.
    pr.role === "self-employed" ? h("div", { class: "me-danger" }, h("b", null, "Delete your account"), h("small", { class: "muted" }, "Removes your account and everything in it for good."), deleteButton()) : null);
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

export async function changePassword() {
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
      toast("Password changed. Your other devices are signed out"); return true;
    } catch (e) { err.textContent = e.message; }
  }
}

/**
 * v3.4 the profile, sorted: who you are at the top, then five short lists behind tabs (You, Plan, Simrah, Device, Help) and a
 * search box that finds any setting whichever list it is in. The tab's marker glides, the list follows it from the same
 * side, and /me?tab=device opens a list straight away. Before this it was one page of about thirty rows.
 */
const PF_TABS = [["you", "You", "user"], ["plan", "Plan", "star"], ["simrah", "Simrah", "sparkle"], ["device", "Device", "sliders"], ["help", "Help", "lifebuoy"]];
export async function me({ main, setTitle, query }) {
  setTitle("Profile");
  const u = await api.get("/api/me");
  const pr = u.profile || {}, feat = state.config.features || {};
  const role = pr.role, study = role !== "researcher" && role !== "self-employed"; // study allowances mean nothing in Research or Business (v2.41.3)

  /* ---------- who this is ---------- */
  const TYPE_LABEL = { secondary: "Secondary school", university: "University", tertiary: state.config.profileOptions?.tertiaryTypes?.find((x) => x.id === pr.institutionType)?.label || pr.institutionType || "Polytechnic / college", professional: "Working professional", both: "Working and studying" };
  const t = learnerType();
  const about = (t === "professional" ? [pr.jobTitle, pr.employer] : t === "secondary" ? [pr.schoolClass, pr.institution] : t === "both" ? [pr.programme, pr.jobTitle] : [pr.programme, pr.institution]).filter(Boolean).slice(0, 2);
  const head = h("section", { class: "pf-head" });
  const photoInput = h("input", { type: "file", accept: "image/*", class: "sr-only", id: "photo-input" });
  const newPhoto = (user) => { state.user = { ...state.user, avatarUrl: user.avatarUrl }; drawHead(user); document.querySelector(".top-avatar")?.replaceChildren(avatar(user, 34)); };
  const drawHead = (user) => {
    const id = u.userId ? h("button", { class: "pf-id", type: "button", "aria-label": `User ID ${u.userId}. Copy it` }, h("span", null, u.userId), icon("copy")) : null;
    id?.addEventListener("click", async () => { try { await navigator.clipboard.writeText(u.userId); toast("User ID copied"); } catch { toast(`Your user ID is ${u.userId}`); } });
    head.replaceChildren(
      h("label", { class: "pf-photo", for: "photo-input", title: user.avatarUrl ? "Change photo" : "Add photo" }, avatar(user, 72), h("span", { class: "pf-cam", "aria-hidden": "true" }, icon("camera")), h("span", { class: "sr-only" }, user.avatarUrl ? "Change photo" : "Add photo")),
      h("div", { class: "pf-who" }, h("b", null, user.name), h("p", null, about.length ? about.join(", ") : TYPE_LABEL[t] || u.email), id));
  };
  photoInput.addEventListener("change", async () => {
    const file = photoInput.files[0]; photoInput.value = ""; if (!file) return;
    try { newPhoto(await api.post("/api/me/avatar", { image: await squarePhoto(file) })); toast("Photo updated"); draw(); } catch (err) { toast(err.message || "That photo couldn't be used."); }
  });
  drawHead(u);

  /* ---------- the rows ---------- */
  const ico = (ic) => h("span", { class: "tt-ico" }, icon(ic));
  const text = (title, sub) => h("span", { class: "grow" }, h("b", null, title), sub ? h("small", null, sub) : null);
  const row = (href, ic, title, sub, cls = "") => h("a", { class: "row-link " + cls, href, "data-link": "" }, ico(ic), text(title, sub), icon("next"));
  const act = (ic, title, sub, onclick) => h("button", { class: "row-link", type: "button", onclick }, ico(ic), text(title, sub), icon("next"));
  const own = (ic, title, sub, control, cls = "") => h("div", { class: `row-link static ${cls}` }, ico(ic), text(title, sub), control);
  const seg = (label, list, on, pick, cls = "") => { const box = h("div", { class: `seg me-seg ${cls}`, role: "radiogroup", "aria-label": label }, list.map(([v, l]) => h("button", { type: "button", role: "radio", class: v === on ? "on" : "", "aria-checked": String(v === on), onclick: (e) => { pick(v); for (const b of box.children) { b.classList.toggle("on", b === e.currentTarget); b.setAttribute("aria-checked", String(b === e.currentTarget)); } } }, l))); return box; };
  const tick = (label, on, change) => h("input", { type: "checkbox", class: "sw-plain", role: "switch", checked: on, "aria-label": label, onchange: (e) => change(e.target.checked) });

  const saved = await savedCourses();
  const offlineBtn = h("button", { class: "btn soft small", type: "button", "aria-label": "Update the offline copies" }, icon("download"), "Update");
  offlineBtn.addEventListener("click", async () => {
    if (!online()) return toast("You're offline. Connect to update the saved copies.");
    offlineBtn.disabled = true; await syncNow({ force: true }); toast("Your courses are saved for offline use"); go("/me?tab=device", { replace: true });
  });
  const share = async () => {
    const msg = `I use ${state.config.appName}: an AI chat with built-in tools for documents, pictures, health, faith and more. Try it:`, url = location.origin;
    try { if (navigator.share) await navigator.share({ title: state.config.appName, text: msg, url }); else { await navigator.clipboard.writeText(`${msg} ${url}`); toast("Link copied. Paste it to a friend"); } } catch (e) { if (e?.name !== "AbortError") toast(url); }
  };
  const fold = (ic, title, sub, build) => { const body = h("div", { class: "fold-body" }); return h("details", { class: "me-fold", ontoggle: (e) => { if (e.currentTarget.open && !body.childElementCount) body.replaceChildren(...build().filter(Boolean)); } }, h("summary", { class: "row-link" }, ico(ic), text(title, sub), h("i", { class: "fold-caret", "aria-hidden": "true" })), body); };
  const progress = row("/progress", "chart", "Progress", "Your courses, lessons and answers");
  if (isStudentRole()) api.get("/api/insights").then((ins) => { const x = ins?.totals || {}, n = [[ins?.courses?.length, "course"], [x.lessons, "lesson"], [x.answered, "answer"]].filter(([k]) => k).map(([k, l]) => plural(k, l)); if (n.length) progress.querySelector("small").textContent = n.join(", "); }).catch(() => {});

  // The week's allowance, with the way to ask for more (only for plans that have one).
  const allowBox = h("div", { class: "pf-allow", hidden: true });
  const drawAllowance = (quota) => {
    if (!quota?.limited || !study) { allowBox.hidden = true; return; }
    const line = (kind, label) => {
      const wait = pendingFor(quota, kind), ask = h("button", { class: "btn ghost small", type: "button", disabled: !!wait }, wait ? "Request sent" : "Ask for more");
      ask.addEventListener("click", async () => { const fresh = await requestMore(quota, kind); if (fresh) drawAllowance(fresh); });
      return h("div", { class: "allow-line" }, h("div", { class: "grow" }, h("b", null, label), allowanceMeter(quota, kind, { compact: true, short: true })), ask);
    };
    allowBox.hidden = false; allowBox.replaceChildren(h("h3", null, quota.period === "month" ? "This month" : "This week"), line("courses", "Course uploads"), line("solves", "Quick Solve"));
  };
  api.get("/api/quota", { noOffline: true }).then(drawAllowance).catch(() => {});
  const chat = await import("./chat.js"), chatOn = feat.chat !== false;
  const examSub = u.examDate ? `exam ${new Date(u.examDate + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : null;
  const dropPhoto = act("trash", "Remove your photo", "Your initials show instead", async () => { newPhoto(await api.del("/api/me/avatar")); toast("Photo removed"); draw(); });

  /** [list, element, more words the search should know it by] */
  const ROWS = [
    ["you", row(editHref(), "pencil", "Edit profile", about.length ? about.join(", ") : "What you do, where and at what level"), "study work school programme employer class level institution change"],
    ["you", act("user", "Personal details", [pr.phone || "Add your phone number", examSub].filter(Boolean).join(", "), async () => { if (await editDetails(u)) go("/me", { replace: true }); }), "name phone number who can see exam date"],
    ["you", row("/me/signin", "lock", "Sign-in and devices", "Password, fingerprint, two steps, where you're signed in"), "password security passkey fingerprint face id two step 2fa code sessions phones sign out everywhere"],
    isStudentRole() && ["you", progress, "record insights results"],
    isStudentRole() && ["you", row("/guardian", "family", "Guardian", "Link a parent or guardian"), "parent"],
    ["you", fold("heart", "Certificates, circles and connections", "Your certificates, invites, WhatsApp", () => [myCertificates(), circlesCard(), inviteCard({ compact: true }), connectSection()]), "certificate nikah usrah invite whatsapp google connect"],
    ["you", dropPhoto, "picture avatar", () => !!state.user?.avatarUrl],
    ["plan", row("/plans", "star", state.config.billing ? "Your plan" : "Plans", "What each plan includes, and its price"), "subscription pay upgrade price billing"],
    ["plan", row("/wallet", "wallet", "Simrah wallet", "Top up, pay bills and send money"), "money airtime data electricity transfer"],
    ["plan", allowBox, "allowance limit uploads quick solve"],
    chatOn && ["simrah", own("chat", "How you use Simrah", "Chat first, or the classic app with menus", seg("How you use Simrah", [["chat", "Chat first"], ["app", "Classic app"]], chat.uiMode(), (v) => chat.setUiMode(v)), "me-uirow"), "layout menu home"],
    chatOn && ["simrah", row("/chat?memory=1", "bookmark", "What Simrah remembers", "See or delete what she has learnt about you"), "memory forget"],
    chatOn && ["simrah", row("/know-me", "user", "Know me", "What Simrah knows about you, in one page"), "about"],
    chatOn && ["simrah", row("/history", "history", "History", "Your past answers and chats"), "old chats"],
    ["simrah", row("/inbox", "bell", "Notifications", state.unread ? `${state.unread} unread` : "Nothing unread"), "alerts inbox"],
    ["simrah", row("/emails", "mail", "Emails and reminders", "Choose what reaches you, and where"), "push notification settings unsubscribe"],
    ["simrah", own("mail", "Offer to email my files", "After you save or export a file", tick("Offer to email my files", mailOfferOn(), setMailOffer)), "send to my email export"],
    ["device", own("moon", "Appearance", null, seg("Appearance", [["light", "Light"], ["dark", "Dark"], ["auto", "Match my phone"]], getMode(), setMode), "me-appear"), "dark mode light theme night"],
    ["device", row("/look", "palette", "Make it yours", "Colours, text size, movement and smooth mode"), "font size wallpaper animation slow"],
    ["device", own("star", "Favourites button", "Your favourite apps, one tap from any page", h("button", { class: "btn soft small", type: "button", onclick: () => editFavs() }, widgetOn() ? "Edit" : "Create")), "widget shortcut"],
    ["device", h("div", { class: "row-link static" }, ico("wifi"), h("a", { class: "grow me-inline-link", href: "/data", "data-link": "" }, h("b", null, "Data and offline"), h("small", null, [saved.size ? `${plural(saved.size, "course")} offline` : "Nothing offline yet", pending() ? `${plural(pending(), "thing")} to send` : null].filter(Boolean).join(", "))), offlineBtn), "internet save download storage"],
    ["device", row("/install", "download", "Get the app", "Computer, Android or iPhone", "install-only-browser"), "install apk play store"],
    feat.support !== false && ["help", row("/support", "lifebuoy", "Help and support", "Contact us or report a problem"), "contact complaint problem"],
    ["help", row("/messages", "chat", "Simchat", "Message the Simrah team and people you know"), "call message"],
    ["help", row("/guide", "play", "Quick tour", "Everything the app can do"), "how to manual"],
    ["help", act("share", "Tell a friend", "Share the app on WhatsApp", share), "invite"],
    ["help", row("/privacy", "shield", "Privacy", "What we keep about you"), "policy data terms"],
    ["help", act("trash", "Delete your account", "Removes everything in it for good", () => modal("Delete your account", h("div", { class: "stack" }, h("p", null, "Your courses, chats, files, progress and certificates are removed for good. If you only want fewer emails, change that under Emails and reminders."), deleteButton()), [{ label: "Keep my account", value: true }])), "close remove"],
  ].filter(Boolean).map(([list, el, words, when]) => ({ list, el, when, words: `${el.textContent} ${words}`.toLowerCase() }));

  /* ---------- the tabs and the search ---------- */
  let tab = PF_TABS.some(([k]) => k === query?.get("tab")) ? query.get("tab") : "you", term = "";
  const strip = h("div", { class: "pf-tabs", role: "tablist", "aria-label": "Profile" }), list = h("div", { class: "card rows pf-list", id: "pf-list", role: "tabpanel" });
  const find = h("input", { class: "input", type: "search", placeholder: "Find a setting", "aria-label": "Find a setting", autocomplete: "off" });
  const draw = (from = 0) => {
    const hit = ROWS.filter((r) => (!r.when || r.when()) && (term ? term.split(/\s+/).every((w) => r.words.includes(w)) : r.list === tab));
    for (const b of strip.children) { const on = !term && b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); b.tabIndex = on || (term && b.dataset.tab === tab) ? 0 : -1; }
    list.setAttribute("aria-label", term ? "Settings found" : PF_TABS.find(([k]) => k === tab)[1]);
    list.replaceChildren(...(hit.length ? hit.map((r) => r.el) : [h("p", { class: "pf-none" }, "No setting matches that. Try another word, or ask Simrah in chat.")]));
    if (from && !calm()) list.animate([{ opacity: 0, transform: `translateX(${from * 26}px)` }, { opacity: 1, transform: "none" }], { duration: 240, easing: "cubic-bezier(.2, .8, .2, 1)" });
  };
  const at = (k) => PF_TABS.findIndex(([x]) => x === k);
  const open = (k, focus) => { const from = Math.sign(at(k) - at(tab)); tab = k; term = find.value = ""; draw(from); history.replaceState(history.state, "", `${location.pathname}?tab=${k}`); if (focus) strip.children[at(k)].focus(); };
  strip.append(...PF_TABS.map(([k, label, ic]) => h("button", { type: "button", role: "tab", "data-tab": k, "aria-controls": "pf-list", onclick: () => open(k) }, icon(ic), h("span", null, label))));
  strip.addEventListener("keydown", (e) => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); open(PF_TABS[(at(tab) + d + PF_TABS.length) % PF_TABS.length][0], true); } });
  find.addEventListener("input", () => { term = find.value.trim().toLowerCase(); draw(); });

  const logout = h("button", { class: "btn ghost block" }, icon("logout"), "Sign out");
  logout.addEventListener("click", () => { logout.disabled = true; signOut(); });
  const moveBox = h("div"); import("../profileMove.js").then((m) => m.moveNotice()).then((n) => { if (n) moveBox.replaceChildren(n); }).catch(() => {}); // v2.87 a pending or decided type change
  main.className = "main me-page pf";
  main.replaceChildren(
    h("h2", { class: "page-title sr-only" }, "Profile"), head, photoInput, moveBox,
    u.role === "admin" ? h("a", { class: "card flat row-link admin-link", href: "/admin", "data-link": "" }, ico("shield"), text("Administration", "Users, settings, Simrah AI and developer tools"), icon("next")) : null,
    strip, h("label", { class: "pf-find" }, icon("search"), find), list,
    h("div", { class: "me-signout" }, logout),
    h("p", { class: "tiny muted center pf-foot" }, `${state.config.appName} ${state.config.version || ""}. Your files and chats stay private to you.`));
  draw();
}
