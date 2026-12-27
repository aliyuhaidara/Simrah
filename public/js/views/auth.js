// Sign in and create account. v3.6: the form is there at once (the lamp is only a lamp now, see signin/shell.js), and there
// are more ways in: email, phone number or user ID with the password; a code by email; fingerprint or face; Google or
// Microsoft. Two-step sign-in, a wait that counts down, and one tap to use the fingerprint next time.
import { api } from "../api.js";
import { go, refreshUser, state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { okPhone } from "../profileRules.js";
import { phoneInput } from "../phoneInput.js";
import { againButton, codeBox, emailSlip, errorLine, field, keepWho, lastWho, shell } from "../signin/shell.js";
import { addPasskey, canPasskey, passkeyError, passkeyName, passkeySignIn, setHere, stopSuggesting } from "../signin/passkey.js";

// v2.69 Research and Business have their own sign-in and sign-up pages: their words, their home, their account type
let ENV = "";
const ENVS = {
  research: { heading: ["Ask.", "Write.", "Defend."], sub: "From research question to defence, with real sources.", joinTitle: "Join Simrah Research", joinLead: "Theses, projects and journal papers with real, citable papers and a free trial.", loginTitle: "Welcome back, researcher", loginLead: "Sign in to Simrah Research and pick up your project.", trust: [["book", "Real, citable papers"], ["shield", "Private to you"], ["check", "Free trial"]], role: "researcher", home: "/research" },
  business: { heading: ["Sell.", "Track.", "Grow."], sub: "Invoices, stock, sales and branding from your phone.", joinTitle: "Join Simrah Business", joinLead: "Run your shop or company from your phone: invoices in Naira, stock, sales and a coach.", loginTitle: "Welcome back", loginLead: "Sign in to Simrah Business.", trust: [["briefcase", "Built for small business"], ["shield", "Private to you"], ["download", "Works offline"]], role: "self-employed", home: "/business" },
};
const envHome = () => ENVS[ENV]?.home || null;
const place = (path) => (ENV ? `/${ENV}${path}` : path);
function page(main, title, lead, body, foot, mood = "login") {
  const E = ENVS[ENV];
  return shell(main, { title, lead, body, env: ENV, foot: h("div", { class: "si-foot" }, foot), ...(E ? { words: E.heading, sub: E.sub } : {}),
    tabs: [{ label: "Sign in", href: place("/login"), on: mood === "login" }, { label: "Create account", href: place("/join"), on: mood === "join" }],
    trust: E?.trust || [["shield", "Private to you"], ["check", "Free to start"], ["download", "Works offline"]] });
}
const nextPath = () => { const n = new URLSearchParams(location.search).get("next"); return n && n.startsWith("/") && !n.startsWith("//") ? n : ""; };
const digits = (e) => (e?.wait ? e.wait : 0);

/** Sends a form, and says what went wrong above its button. */
async function submit(form, path, body, destination = null, after = null) {
  const err = form.querySelector(".si-error"), btn = form.querySelector("button[type=submit]");
  err.show(""); btn.disabled = true;
  try {
    await api.post(path, body);
    if (after) { try { await after(); } catch { /* the account exists; the place can be chosen later */ } }
    await refreshUser();
    go(destination || envHome() || nextPath() || "/", { replace: true });
  } catch (e) { err.show(e.message); btn.disabled = false; }
}

const OAUTH_ERRORS = { cancelled: "Sign-in was cancelled.", expired: "That sign-in took too long. Please try again.", provider: "We couldn't confirm your account with that service. Try again, or use your email and password.", email: "That account has no verified email address.", paused: "This account is paused. Please contact support.", closed: "New accounts are closed at the moment.", invite: "Sign-ups need an invitation code at the moment. Enter yours below, then you can use Google next time." };
const oauthNote = () => { const e = OAUTH_ERRORS[new URLSearchParams(location.search).get("error")]; return e ? h("p", { class: "si-say" }, icon("info"), e) : null; };
const way = (id, ic, label, tap) => h(tap ? "button" : "a", { class: "si-way", "data-way": id, ...(tap ? { type: "button", onclick: tap } : {}) }, typeof ic === "string" ? icon(ic) : ic, h("span", null, label));
/** Google and Microsoft, shown only when an administrator set them up (v2.37). */
function services(box) {
  api.get("/api/auth/providers", { noOffline: true, quiet: true }).then(({ providers }) => {
    for (const p of providers || []) { const a = way(p.id, h("span", { class: "soc-logo", "aria-hidden": "true" }), `Continue with ${p.label}`); a.href = `/api/auth/${p.id}/start?next=${encodeURIComponent(nextPath() || envHome() || "/")}`; box.append(a); }
    if (providers?.length) { box.hidden = false; box.previousElementSibling?.classList.contains("si-or") && (box.previousElementSibling.hidden = false); }
  }).catch(() => {});
}

/** After signing in: where to, and once on each phone, the offer to use the fingerprint next time. */
async function enter(view, { offer = true } = {}) {
  await refreshUser();
  const to = envHome() && !nextPath() ? envHome() : nextPath() || "/";
  let asked = true; try { asked = !!localStorage.getItem("simrah.passkey.asked"); } catch { /* storage blocked */ }
  if (!offer || asked || !state.config.signin?.passkey || setHere() || !(await canPasskey())) return go(to, { replace: true });
  try { localStorage.setItem("simrah.passkey.asked", "1"); } catch { /* storage blocked */ }
  const err = errorLine(), name = passkeyName();
  const yes = h("button", { class: "btn block big", type: "button" }, "Turn it on"), no = h("button", { class: "btn block big soft", type: "button", onclick: () => go(to, { replace: true }) }, "Not now");
  yes.addEventListener("click", async () => { yes.disabled = true; err.show(""); try { await addPasskey(deviceName()); toast(`${name} is on for this device`); go(to, { replace: true }); } catch (e) { err.show(e?.name === "NotAllowedError" ? "It wasn't turned on. You can do it later in Profile, Sign-in and devices." : passkeyError(e)); yes.disabled = false; } });
  view.step(h("div", { class: "si-step" }, h("div", { class: "si-done" }, h("i", null, icon("fingerprint")), h("p", null, "It is quicker and safer than a password. Your fingerprint or face never leaves this device, and Simrah never sees it.")), err, yes, no), { title: `Use ${/^F/.test(name) ? name.toLowerCase().replace("face id", "Face ID").replace("touch id", "Touch ID") : name} next time?`, lead: "You're signed in." });
}
export const deviceName = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? (/Android[^;]*; ([^;)]+?)(?: Build|\))/.exec(u)?.[1]?.replace(/^K$/, "") || "Android phone").slice(0, 40) : /Windows/.test(u) ? "Windows computer" : /Mac/.test(u) ? "Mac" : "This device"; };

export async function login({ main, env = "" }) {
  ENV = ENVS[env] ? env : "";
  if (location.pathname === "/organization-login") return organisation(main);
  const offers = state.config.signin || {}, known = lastWho();
  let using = known; // the account this phone remembers, until "Not you?"

  const who = field("Email, phone number or user ID", { type: "text", name: "email", autocomplete: "username webauthn", autocapitalize: "none", spellcheck: "false", inputmode: "email", required: true, placeholder: "you@example.com" }, "user");
  const pass = field("Password", { type: "password", name: "password", autocomplete: "current-password", required: true, placeholder: "Your password" }, "lock");
  const keep = h("input", { type: "checkbox", checked: true }), err = errorLine(), ways = h("div", { class: "si-ways", hidden: true }), or = h("div", { class: "si-or", hidden: true }, h("span", null, "or"));
  const button = h("button", { class: "btn block big", type: "submit" }, "Sign in");
  const chip = h("div", { class: "si-who", hidden: true });
  const form = h("form", { novalidate: true }, oauthNote(), chip, who, pass,
    h("div", { class: "si-row" }, h("label", { class: "si-tick" }, keep, "Keep me signed in"), h("a", { class: "si-link", href: "/forgot", "data-link": "" }, "Forgot password?")),
    err, button, or, ways);
  const drawWho = () => {
    chip.hidden = !using; who.hidden = !!using; who.input.value = using ? using.who : who.input.value;
    if (using) chip.replaceChildren(h("i", { "aria-hidden": "true" }, using.name.slice(0, 1).toUpperCase()), h("span", null, h("b", null, using.name), h("small", null, using.who)), h("button", { class: "si-link", type: "button", onclick: () => { using = null; keepWho(null); who.input.value = ""; drawWho(); who.input.focus(); } }, "Not you?"));
  };
  const slip = () => { const s = emailSlip(who.input.value); if (!s) return; who.say("Did you mean ", "warn"); who.querySelector(".si-note").append(h("button", { class: "si-fix", type: "button", onclick: () => { who.input.value = s; who.say(""); pass.input.focus(); } }, s), "?"); };
  who.input.addEventListener("change", slip);
  const typed = () => { if (who.input.value.trim().length < 5) { who.say("Type your email address, phone number or user ID."); who.input.focus(); return ""; } return who.input.value.trim(); };
  const remember = () => { if (!keep.checked) return keepWho(null); const u = state.user; if (u?.name) keepWho({ name: u.name.split(/\s+/)[0].slice(0, 30), who: using?.who || who.input.value.trim() || u.email }); };
  const finish = async (o) => { stopSuggesting(); await refreshUser(); remember(); await enter(view, o); };

  form.addEventListener("submit", async (e) => {
    e.preventDefault(); err.show(""); const id = typed(); if (!id) return;
    if (!pass.input.value) { pass.say("Type your password."); return pass.input.focus(); }
    button.disabled = true;
    try {
      const r = await api.post("/api/auth/login", { email: id, who: id, password: pass.input.value, keep: keep.checked }, { noOffline: true });
      if (r.step === "code") { button.disabled = false; return second(r); }
      await finish();
    } catch (x) {
      button.disabled = false; const w = digits(x.extra);
      if (w) { button.disabled = true; err.wait(offers.code ? "Too many wrong passwords. Use a code by email instead, or wait" : "Too many wrong passwords. Try again in", w, () => { button.disabled = false; }); return; }
      err.show(x.status === 0 ? "No connection. Check your data or Wi-Fi, then try again." : x.message); if (x.status === 400) { pass.input.select(); pass.input.focus(); }
    }
  });

  /* ---------- the code screens ---------- */
  const codeScreen = ({ ticket, text, trust = null, extra = null, resend, back = "Use your password" }) => {
    const e1 = errorLine(), box = codeBox(async (code) => {
      e1.show(""); box.classList.add("busy");
      try { await api.post("/api/auth/code/finish", { ticket, code, trust: !!trust?.checked }, { noOffline: true }); box.ok(); await finish(); }
      catch (x) { box.classList.remove("busy"); if (x.extra?.password) { home(true); err.show(x.message); return; } e1.show(x.message); box.wrong(); }
    });
    const again = againButton(45, async () => { try { ticket = await resend(); e1.show(""); box.wrong(); box.classList.remove("bad"); toast("A new code is on its way"); again.start(45); } catch (x) { e1.show(x.message); again.start(x.extra?.wait ? 60 : 5); } });
    return h("div", { class: "si-step" }, h("p", { class: "si-say" }, icon("mail"), h("span", null, text)), box, e1, trust ? h("label", { class: "si-tick" }, trust, "Don't ask again on this device for 30 days") : null,
      h("div", { class: "si-row" }, again, h("button", { class: "si-link", type: "button", onclick: () => home(true) }, back)), extra);
  };
  const home = (back) => { drawWho(); view.step(form, { title: titles[0], lead: titles[1], back }); };
  async function byCode() {
    const id = typed(); if (!id) return;
    err.show(""); let r; try { r = await api.post("/api/auth/code", { who: id, keep: keep.checked }, { noOffline: true }); } catch (x) { return err.show(x.message); }
    view.step(codeScreen({ ticket: r.ticket, text: "If that account exists, a code was sent to its email address. It works for ten minutes. Look in Spam too.", resend: async () => (await api.post("/api/auth/code", { who: id, keep: keep.checked }, { noOffline: true })).ticket }), { title: "Type the code", lead: "Six digits, from the email we just sent." });
  }
  function second(r) {
    const trust = h("input", { type: "checkbox" }); let ticket = r.ticket;
    const spare = h("button", { class: "si-link", type: "button", onclick: () => {
      const f = field("Backup code", { type: "text", name: "backup", autocomplete: "off", autocapitalize: "characters", maxlength: 11, placeholder: "ABCDE-FGHJK" }, "key"), e2 = errorLine();
      const s = h("form", { class: "si-step", onsubmit: async (e) => { e.preventDefault(); try { await api.post("/api/auth/code/finish", { ticket, code: f.input.value, trust: trust.checked }, { noOffline: true }); await finish(); } catch (x) { e2.show(x.message); } } }, f, e2, h("button", { class: "btn block big", type: "submit" }, "Sign in"), h("button", { class: "si-link", type: "button", onclick: () => home(true) }, "Start again"));
      view.step(s, { title: "Use a backup code", lead: "One of the eight you saved when you turned on two-step sign-in. Each works once." });
    } }, "Use a backup code");
    view.step(codeScreen({ ticket, trust, extra: spare, back: "Start again", text: r.sent ? `Your password is right. We sent a code to ${r.email}.` : `Your password is right, but the email to ${r.email} couldn't be sent. Try sending it again, or use a backup code.`, resend: async () => { ticket = (await api.post("/api/auth/code/again", { ticket }, { noOffline: true })).ticket; return ticket; } }), { title: "One more step", lead: "Two-step sign-in is on for this account." });
  }

  const titles = [ENVS[ENV]?.loginTitle || "Welcome back", ENVS[ENV]?.loginLead || ""];
  const view = page(main, titles[0], titles[1], form, h("p", null, "New to Simrah? ", h("a", { href: place("/join"), "data-link": "" }, "Create your account")));
  drawWho();
  const show = () => { ways.hidden = or.hidden = !ways.childElementCount; };
  if (offers.code) ways.append(way("code", "mail", "Email me a code", byCode)); show(); services(ways);
  if (offers.passkey && await canPasskey() && form.isConnected) {
    const use = way("passkey", "fingerprint", passkeyName(), async () => { err.show(""); use.disabled = true; try { if (await passkeySignIn({ keep: keep.checked })) await finish({ offer: false }); } catch (x) { err.show(passkeyError(x)); } use.disabled = false; });
    ways.prepend(use); show();
    if (setHere()) { use.classList.add("wide"); form.insertBefore(use, chip); } // this phone has one: it comes first
    // A saved one is also suggested by the keyboard, beside the saved passwords.
    passkeySignIn({ quiet: true }).then((ok) => ok && form.isConnected && finish({ offer: false })).catch(() => {});
  }
  if (matchMedia("(min-width: 980px)").matches) (using ? pass : who).input.focus({ preventScroll: true });
}

/** For learners and staff of a school or company programme: the organisation's ID, then their own name and password. */
async function organisation(main) {
  const organizationForm = h("form", { novalidate: true },
    field("Organisation ID", { name: "organization", autocomplete: "organization", autocapitalize: "characters", required: true, maxlength: 20, placeholder: "e.g. FUD-IJMB" }, "building"),
    h("div", { class: "si-org organization-login-brand", hidden: true, "aria-live": "polite" }),
    field("Username or email", { name: "username", autocomplete: "username", autocapitalize: "none", required: true, placeholder: "The username they gave you, or your email" }, "user"),
    field("Password", { type: "password", name: "password", autocomplete: "current-password", required: true, placeholder: "Your password" }, "lock"),
    errorLine(), h("button", { class: "btn block big", type: "submit" }, "Sign in"));
  const organizationId = organizationForm.querySelector('[name="organization"]');
  const organizationBrand = organizationForm.querySelector(".organization-login-brand");
  let organizationBrandTimer = 0, organizationBrandRequest = 0, organizationBrandCode = "";
  const loadOrganizationBrand = async () => {
    const code = String(organizationId.value || "").trim().toUpperCase();
    if (organizationBrandCode === code && !organizationBrand.hidden) return;
    const request = ++organizationBrandRequest;
    organizationBrand.hidden = true;
    organizationBrand.replaceChildren();
    if (!/^[A-Z0-9][A-Z0-9-]{2,19}$/.test(code)) return;
    try {
      const { organization } = await api.get(`/api/organizations/${encodeURIComponent(code)}/identity`, { noOffline: true });
      if (request !== organizationBrandRequest) return;
      organizationBrandCode = code;
      organizationBrand.replaceChildren(
        (organization.logoUrl || organization.logo) ? h("img", { class: "training-program-logo-small", src: organization.logoUrl || organization.logo, alt: `${organization.name} logo`, onerror: (e) => { if (organization.logo && e.currentTarget.src !== organization.logo) e.currentTarget.src = organization.logo; else e.currentTarget.hidden = true; } }) : null,
        h("span", { class: "grow" }, h("b", null, organization.name), h("small", { class: "muted", style: { display: "block" } }, organization.programName)),
      );
      organizationBrand.hidden = false;
    } catch { /* An invalid or unpublished ID stays editable without an error until submit. */ }
  };
  organizationId.addEventListener("input", () => {
    organizationId.value = organizationId.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20);
    clearTimeout(organizationBrandTimer);
    organizationBrandTimer = setTimeout(loadOrganizationBrand, 250);
  });
  organizationId.addEventListener("blur", loadOrganizationBrand);
  organizationForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = new FormData(organizationForm), code = String(d.get("organization") || "").trim().toUpperCase();
    const err = organizationForm.querySelector(".si-error"), button = organizationForm.querySelector('button[type="submit"]');
    err.show(""); button.disabled = true;
    try {
      const result = await api.post("/api/auth/organization-login", { organization: code, username: d.get("username"), password: d.get("password") });
      await refreshUser();
      go(result.portal ? `/o/${encodeURIComponent(code)}` : `/p/${encodeURIComponent(code)}`, { replace: true });
    } catch (error) { err.show(error.message); button.disabled = false; }
  });
  loadOrganizationBrand();
  shell(main, { title: "Organisation sign-in", lead: "For learners and staff of a school or company programme on Simrah. Use the ID they gave you.", body: organizationForm, foot: h("div", { class: "si-foot" }, h("p", null, "Have a personal account? ", h("a", { href: "/login", "data-link": "" }, "Sign in here"))) });
}

export async function join({ main, query, env = "" }) {
  ENV = ENVS[env] ? env : "";
  // Came from a friend's invitation link: remembered for this phone in case they look around first.
  let ref = query.get("ref") || "";
  try { if (ref) localStorage.setItem("lws-ref", ref); else ref = localStorage.getItem("lws-ref") || ""; } catch { /* storage blocked */ }
  const phone = phoneInput("", { name: "phone", required: true });
  let organizations = [], paidReference = query.get("reference") || query.get("trxref") || "", verifiedPayment = null;
  try { organizations = (await api.get("/api/organizations", { noOffline: true })).organizations || []; } catch { /* manual organization ID remains available */ }
  const name = field("Your name", { name: "name", autocomplete: "name", required: true, maxlength: 80, placeholder: "Your full name" }, "user");
  const email = field("Email", { type: "email", name: "email", autocomplete: "email", inputmode: "email", required: true, placeholder: "you@example.com" }, "mail");
  const organizationInput = h("input", { class: "input", name: "organization", autocapitalize: "characters", list: "org-signup-list", autocomplete: "organization", placeholder: "Choose or type your organization ID" });
  const organizationOptions = h("datalist", { id: "org-signup-list" }, organizations.map((o) => h("option", { value: o.code, label: `${o.organization} · ${o.name}` })));
  const username = h("input", { class: "input", name: "username", autocomplete: "username", minlength: 3, maxlength: 32, placeholder: "Choose a username for this programme" });
  const signupCode = h("input", { class: "input", name: "organizationSignupCode", autocomplete: "off", autocapitalize: "characters", placeholder: "Enter the code your organization gave you" });
  const organizationFields = h("div", { class: "si-step", hidden: true },
    h("label", { class: "si-field" }, h("span", { class: "si-label" }, "Organization (search or enter its ID)"), organizationInput, organizationOptions,
      h("small", { class: "si-note" }, organizations.length ? `${organizations.length} available. You can also type an organization ID.` : "Type the organization ID supplied by your institution.")),
    h("label", { class: "si-field" }, h("span", { class: "si-label" }, "Programme username"), username),
    h("label", { class: "si-field" }, h("span", { class: "si-label" }, "Organization sign-up code (optional)"), signupCode,
      h("small", { class: "si-note" }, "Use a code issued by your organization, or leave it blank and pay ₦3,000 for the full programme.")));
  const passwordField = field("Choose a password", { type: "password", name: "password", autocomplete: "new-password", minlength: 8, placeholder: "At least 8 characters" }, "lock");
  const confirmField = field("Confirm your password", { type: "password", name: "confirm", autocomplete: "new-password", minlength: 8, placeholder: "Type it again" }, "lock");
  const form = h("form", { novalidate: true },
    h("div", { class: "si-field account-type-field" }, h("span", { class: "si-label" }, "I am joining as"),
      h("div", { class: "choice-grid account-type-choices", role: "group", "aria-label": "Choose account type" },
        h("button", { class: "choice on", type: "button", "data-account-type": "personal", "aria-pressed": "true" }, h("span", { class: "choice-ico" }, icon("user")), h("span", { class: "choice-copy" }, h("b", null, "Personal"), h("small", null, "Your own Simrah account"))),
        h("button", { class: "choice", type: "button", "data-account-type": "organization", "aria-pressed": "false" }, h("span", { class: "choice-ico" }, icon("building")), h("span", { class: "choice-copy" }, h("b", null, "Organization"), h("small", null, "I have an organization ID or code")))),
      h("input", { type: "hidden", name: "joinType", value: "personal" })),
    name,
    email,
    h("label", { class: "si-field" }, h("span", { class: "si-label" }, "Phone number"), phone.el, h("small", { class: "si-note" }, "Select your country. For an unlisted country, choose Other and enter the number with +country code.")),
    organizationFields,
    passwordField,
    confirmField,
        !state.config.openSignup ? field("Invitation code", { name: "invite", value: query.get("code") || "", autocapitalize: "characters", placeholder: "ABCDE-FGHJK" }, "key") : null,
    h("p", { class: "org-payment-note notice info small", hidden: true }),
    errorLine(),
    h("button", { class: "btn block big", type: "submit" }, "Create my account"),
    h("button", { class: "btn block big soft org-pay-button", type: "button", hidden: true }, "Pay ₦3,000 and continue"),
  );
  const typeSelect = form.elements.joinType, payButton = form.querySelector(".org-pay-button"), paymentNote = form.querySelector(".org-payment-note");
  const accountTypes = [...form.querySelectorAll("[data-account-type]")];
  const accountButton = form.querySelector('button[type="submit"]'), err = form.querySelector(".si-error");
  const password = form.elements.password, confirm = form.elements.confirm;
  const nameInput = form.elements.name, emailInput = form.elements.email, inviteInput = form.elements.invite;
  const setPaidState = (payment) => {
    verifiedPayment = payment;
    typeSelect.value = "organization";
    organizationFields.hidden = false;
    organizationInput.value = payment.organizationId;
    username.value = payment.username;
    nameInput.value = payment.name;
    emailInput.value = payment.email;
    signupCode.value = "";
    password.required = confirm.required = true;
    organizationInput.readOnly = username.readOnly = nameInput.readOnly = emailInput.readOnly = true;
    phone.input.disabled = true;
    paymentNote.hidden = false;
    paymentNote.textContent = `Payment confirmed for ${payment.organization}. Set a password to finish joining this programme.`;
    payButton.hidden = true;
    accountButton.hidden = false;
    accountButton.textContent = "Finish sign-up";
  };
  if (paidReference) {
    typeSelect.value = "organization";
    organizationFields.hidden = false;
    organizationInput.value = query.get("org") || "";
    accountButton.hidden = true;
    payButton.hidden = true;
    paymentNote.hidden = false; paymentNote.textContent = "Checking your programme payment…";
    try {
      const payment = await api.post("/api/organizations/signup/verify", { reference: paidReference }, { noOffline: true });
      if (payment.status === "success") {
        if (payment.organization) setPaidState(payment);
        else { verifiedPayment = payment; typeSelect.value = "organization"; organizationFields.hidden = false; organizationInput.value = payment.organizationId; username.value = payment.username; nameInput.value = payment.name; emailInput.value = payment.email; password.required = confirm.required = true; paymentNote.textContent = `Payment confirmed for ${payment.organizationId}. Set a password to finish sign-up.`; accountButton.textContent = "Finish sign-up"; payButton.hidden = true; }
      } else if (payment.status === "completed") {
        paymentNote.textContent = "This payment has already been used. Sign in with your organization ID and username.";
        accountButton.hidden = true; payButton.hidden = true;
      } else {
        paymentNote.textContent = "Paystack is still confirming the payment. Use the button below to check again.";
        const verify = h("button", { class: "btn soft small", type: "button", onclick: async () => { try { const p = await api.post("/api/organizations/signup/verify", { reference: paidReference }, { noOffline: true }); if (p.status === "success") setPaidState(p); else toast("Payment is still pending. Try again shortly."); } catch (e) { toast(e.message); } } }, "Check payment");
        paymentNote.append(" ", verify);
      }
    } catch (e) { paymentNote.textContent = e.message; }
  }
  const updateJoinMode = () => {
    const org = typeSelect.value === "organization";
    accountTypes.forEach((choice) => { const selected = choice.dataset.accountType === typeSelect.value; choice.classList.toggle("on", selected); choice.setAttribute("aria-pressed", String(selected)); });
    organizationFields.hidden = !org;
    organizationInput.required = username.required = org;
    signupCode.required = false;
    password.required = confirm.required = !paidReference;
    if (org && !paidReference) {
      const useCode = !!signupCode.value.trim();
      payButton.hidden = useCode;
      accountButton.hidden = !useCode;
      accountButton.textContent = useCode ? "Create account with organization code" : "";
    } else if (!paidReference) { payButton.hidden = true; accountButton.hidden = false; accountButton.textContent = "Create my account"; }
  };
  accountTypes.forEach((button) => button.addEventListener("click", () => {
    typeSelect.value = button.dataset.accountType;
    accountTypes.forEach((choice) => { const selected = choice === button; choice.classList.toggle("on", selected); choice.setAttribute("aria-pressed", String(selected)); });
    updateJoinMode();
  }));
  organizationInput.addEventListener("input", updateJoinMode);
  signupCode.addEventListener("input", updateJoinMode);
  // v2.37 joining an organisation programme happens at /join?org=1 (linked from the homepage and the organisation's
  // pages); the everyday sign-up page has no account-type choice.
  const orgJoin = query.get("org") === "1" || !!paidReference;
  if (orgJoin) typeSelect.value = "organization"; else form.querySelector(".account-type-field").hidden = true;
  if (query.get("email") && !emailInput.value) emailInput.value = query.get("email");
  updateJoinMode();
  // How strong the password is and whether the two match, said as they are typed rather than after the form is sent.
  const [pw, again] = [password, confirm];
  const meter = h("div", { class: "si-meter", "aria-live": "polite", hidden: true }, h("span", null, h("i"), h("i"), h("i"), h("i")), h("small")); passwordField.append(meter);
  const strength = () => {
    const v = pw.value, own = [nameInput.value, emailInput.value.split("@")[0]].join(" ").toLowerCase().split(/\s+/).filter((x) => x.length > 3), kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((k) => k.test(v)).length;
    if (!v) return [0, ""]; if (v.length < 8) return [1, `${8 - v.length} more character${v.length === 7 ? "" : "s"}`];
    if (/^(.)\1+$|^(?:0?123456789?0?|password\d*|qwerty\w*|abcd\w*|simrah\d*)$/i.test(v) || own.some((x) => v.toLowerCase().includes(x) && v.length < x.length + 5)) return [1, "Too easy to guess"];
    return v.length >= 14 || (v.length >= 11 && kinds >= 3) ? [4, "Very strong"] : v.length >= 11 || kinds >= 3 ? [3, "Strong"] : [2, "Good enough. Longer is stronger"];
  };
  const check = () => { const same = pw.value === again.value; if (again.value) confirmField.say(same ? "The passwords match" : "These don't match yet", same ? "ok" : again.value.length >= pw.value.length ? "bad" : "warn"); else confirmField.say(""); return same; };
  pw.addEventListener("input", () => { const [n, t] = strength(); meter.hidden = !n; meter.dataset.n = String(n); meter.querySelector("small").textContent = t; check(); });
  again.addEventListener("input", check);
  // Each box is checked when it is left, so nothing waits for the button to say it is wrong.
  nameInput.addEventListener("blur", () => { if (nameInput.value && nameInput.value.trim().length < 2) name.say("Enter your full name."); });
  emailInput.addEventListener("blur", () => { const v = emailInput.value.trim(); if (!v) return; if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return email.say("This email address isn't complete."); const s = emailSlip(v); if (s) { email.say("Did you mean ", "warn"); email.querySelector(".si-note").append(h("button", { class: "si-fix", type: "button", onclick: () => { emailInput.value = s; email.say(""); } }, s), "?"); } });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(form);
    phone.sync();
    if (verifiedPayment && paidReference) {
      if (String(d.get("password")).length < 8) { err.show("Choose a password of at least 8 characters."); return pw.focus(); }
      if (!check()) { err.show("The two passwords don't match. Type the same password in both boxes."); return again.focus(); }
      submit(form, "/api/organizations/signup/complete", { reference: paidReference, password: d.get("password"), confirm: d.get("confirm") }, `/p/${encodeURIComponent(verifiedPayment.organizationId)}`);
      return;
    }
    const org = typeSelect.value === "organization", orgCode = String(organizationInput.value || "").trim().toUpperCase();
    if (!org && !okPhone(phone.value)) { err.show("Enter a valid phone number for the selected country."); return phone.focus(); }
    if (org && !/^[a-z0-9_.-]{3,32}$/i.test(String(username.value || "").trim())) { err.show("Choose a username with 3–32 letters, numbers, dots, dashes or underscores."); return username.focus(); }
    if (org && !okPhone(phone.value)) { err.show("Enter a valid phone number for the selected country."); return phone.focus(); }
    if (String(d.get("password") || "").length < 8) { err.show("Choose a password of at least 8 characters."); return pw.focus(); }
    if (!check()) { err.show("The two passwords don't match. Type the same password in both boxes."); return again.focus(); }
    const body = { name: d.get("name"), email: d.get("email"), password: d.get("password"), confirm: d.get("confirm"), invite: d.get("invite"), ref, phone: phone.value };
    if (org) Object.assign(body, { organization: orgCode, username: d.get("username"), organizationSignupCode: d.get("organizationSignupCode") });
    // v2.69 from the Research or Business link: the account starts in that place (researcher, or business owner)
    const role = !org && ENVS[ENV]?.role;
    submit(form, "/api/auth/signup", body, org ? `/p/${encodeURIComponent(orgCode)}` : null, role ? () => api.patch("/api/me", { profile: { role } }) : null);
  });
  payButton.addEventListener("click", async () => {
    phone.sync(); err.show("");
    if (nameInput.value.trim().length < 2) { err.show("Enter your full name."); return nameInput.focus(); }
    if (!emailInput.validity.valid) { err.show("Enter a valid email address."); return emailInput.focus(); }
    if (!organizationInput.value.trim()) { err.show("Choose or type your organization ID."); return organizationInput.focus(); }
    if (!/^[a-z0-9_.-]{3,32}$/i.test(String(username.value || "").trim())) { err.show("Choose a username with 3–32 letters, numbers, dots, dashes or underscores."); return username.focus(); }
    if (!okPhone(phone.value)) { err.show("Enter a valid phone number for the selected country."); return phone.focus(); }
    payButton.disabled = true;
    try {
      const checkout = await api.post("/api/organizations/signup/checkout", { organization: organizationInput.value.trim(), name: nameInput.value, email: emailInput.value, username: username.value, phone: phone.value }, { noOffline: true });
      location.href = checkout.url;
    } catch (e) { err.show(e.message); payButton.disabled = false; }
  });
  if (ref) form.prepend(h("p", { class: "si-say" }, icon("heart"), " A friend invited you. Finish your first lesson and you'll both get an extra course upload."));
  if (ENV) form.querySelector(".account-type-field")?.setAttribute("hidden", ""); // a Research or Business account is personal
  const note = oauthNote(); if (note) form.prepend(note);
  if (!orgJoin) { const or = h("div", { class: "si-or", hidden: true }, h("span", null, "or")), ways = h("div", { class: "si-ways", hidden: true }); form.append(or, ways); services(ways); }
  page(main, orgJoin ? "Join your organisation" : ENVS[ENV]?.joinTitle || "Create your Simrah", orgJoin ? "For a school or company programme on Simrah, with the organisation ID they gave you." : ENVS[ENV]?.joinLead || "Free to start. No card needed.", form,
    h("p", null, "Already have an account? ", h("a", { href: place("/login"), "data-link": "" }, "Sign in")), "join");
}
