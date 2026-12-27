import { api } from "../api.js";
import { go, refreshUser, state } from "../main.js";
import { brand, h, icon, productOf } from "../ui.js";
import { okPhone } from "../profileRules.js";
import { phoneInput } from "../phoneInput.js";
import { lampScene } from "../lamp.js?v=2.16.2";

const POINTS = [
  ["bulb", "Understand it", "Lessons that explain the why, not just the what."],
  ["target", "Apply it", "Real-life scenarios and practice that make it stick."],
  ["share", "Teach it back", "Explain it in your own words and see what you really know."],
];

// v2.69 Research and Business have their own sign-in and sign-up pages: their words, their home, their account type
let ENV = "";
const ENVS = {
  research: { heading: ["Ask.", "Write.", "Defend."], sub: "From research question to defence, with real sources.", joinTitle: "Join Simrah Research", joinLead: "Theses, projects and journal papers with real, citable papers and a free trial.", loginTitle: "Welcome back, researcher", loginLead: "Sign in to Simrah Research and pick up your project.", trust: [["book", "Real, citable papers"], ["shield", "Private to you"], ["check", "Free trial"]], role: "researcher", home: "/research" },
  business: { heading: ["Sell.", "Track.", "Grow."], sub: "Invoices, stock, sales and branding from your phone.", joinTitle: "Join Simrah Business", joinLead: "Run your shop or company from your phone: invoices in Naira, stock, sales and a coach.", loginTitle: "Welcome back", loginLead: "Sign in to Simrah Business.", trust: [["briefcase", "Built for small business"], ["shield", "Private to you"], ["download", "Works offline"]], role: "self-employed", home: "/business" },
};
const envHome = () => ENVS[ENV]?.home || null;
function shell(main, title, lead, form, foot, mood = "login") {
  const E = ENVS[ENV];
  if (!document.querySelector("#lamp-style")) document.head.append(h("link", { id: "lamp-style", rel: "stylesheet", href: "/css/lamp.css?v=2.16.2" }));
  if (!document.querySelector("#auth3-style")) document.head.append(h("link", { id: "auth3-style", rel: "stylesheet", href: "/css/auth-v3.css?v=2.69.0" }));
  main.className = `auth2 lamp${E ? ` env-${ENV}` : ""}`;
  const focusForm = () => { if (matchMedia("(min-width: 900px)").matches) setTimeout(() => form.querySelector("input")?.focus(), 380); };
  // An invitation or a payment return goes straight to the form: no need to find the lamp first.
  const direct = /[?&](invite|ref|code|plan|reference|trxref)=/.test(location.search);
  main.replaceChildren(
    h("section", { class: "auth-hero hero3 calm" },
      h("div", { class: "mesh" }, h("i", { class: "o1" }), h("i", { class: "o2" })),
      productOf(state.config.company, { cls: "hero-by auth-hero-by", size: 128 }), // v2.43 visible on the hero too (phones see it first)
      h("div", { class: "hero-in" },
        lampScene(main, {
          brandNode: brand(state.config.appName, { cls: "hero-brand" }),
          heading: (E?.heading || ["Ask.", "Create.", "Done."]).flatMap((w, i) => [i ? " " : null, h("span", { class: `lw lw${i + 1}` }, w)]).filter(Boolean),
          sub: E?.sub || "One chat. Every tool. Even offline.",
          onLit: focusForm,
        }))),
    h("section", { class: "auth-sheet" },
      h("div", { class: "auth-form" },
        h("nav", { class: "auth-tabs", "aria-label": "Sign in or create an account" },
          h("a", { href: E ? `/${ENV}/login` : "/login", "data-link": "", class: mood === "login" ? "on" : "", ...(mood === "login" ? { "aria-current": "page" } : {}) }, "Sign in"),
          h("a", { href: E ? `/${ENV}/join` : "/join", "data-link": "", class: mood === "join" ? "on" : "", ...(mood === "join" ? { "aria-current": "page" } : {}) }, "Create account")),
        h("h2", null, title),
        h("p", { class: "lead" }, lead),
        form,
        foot,
        h("ul", { class: "auth-trust" }, ...(E?.trust || [["shield", "Private to you"], ["check", "Free to start"], ["download", "Works offline"]]).map(([ic, t]) => h("li", null, icon(ic), t))),
        productOf(state.config.company, { cls: "auth-by" }),
      ),
    ),
  );
  document.title = `${title} · ${state.config.appName}`;
  if (direct) { main.classList.add("is-lit"); main.querySelector(".auth-sheet")?.removeAttribute("inert"); main.querySelector(".lamp-wrapper")?.setAttribute("aria-pressed", "true"); }
}

function field(label, attrs, ic) {
  const input = h("input", { class: "input", ...attrs });
  const wrap = h("span", { class: "in-wrap" }, ic ? h("span", { class: "in-ico" }, icon(ic)) : null, input);
  if (attrs.type === "password") {
    const t = h("button", { type: "button", class: "in-eye", "aria-label": "Show password" }, icon("eye"));
    t.addEventListener("click", () => {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      t.replaceChildren(icon(show ? "eyeoff" : "eye"));
      t.setAttribute("aria-label", show ? "Hide password" : "Show password");
    });
    wrap.append(t);
  }
  return h("label", { class: "field" }, h("span", null, label), wrap);
}

async function submit(form, path, body, destination = null, after = null) {
  const err = form.querySelector(".form-error");
  const btn = form.querySelector("button[type=submit]");
  err.textContent = "";
  btn.disabled = true;
  try {
    await api.post(path, body);
    if (after) { try { await after(); } catch { /* the account exists; the place can be chosen later */ } }
    await refreshUser();
    destination ||= envHome();
    const next = new URLSearchParams(location.search).get("next");
    go(destination || (next && next.startsWith("/") && !next.startsWith("//") ? next : "/"), { replace: true });
  } catch (e) {
    err.textContent = e.message;
    btn.disabled = false;
  }
}

export async function login({ main, env = "" }) {
  ENV = ENVS[env] ? env : "";
  const learnerForm = h("form", { novalidate: true },
    field("Email", { type: "email", name: "email", autocomplete: "email", inputmode: "email", required: true, placeholder: "you@example.com" }, "mail"),
    field("Password", { type: "password", name: "password", autocomplete: "current-password", required: true, placeholder: "Your password" }, "lock"),
    h("p", { class: "forgot-link" }, h("a", { href: "/forgot", "data-link": "" }, "Forgot your password?")),
    h("p", { class: "form-error", role: "alert" }),
    h("button", { class: "btn block big", type: "submit" }, "Sign in"),
  );
  const organizationForm = h("form", { novalidate: true, hidden: true },
    field("Organization ID", { name: "organization", autocomplete: "organization", required: true, maxlength: 20, placeholder: "e.g. FUD-IJMB" }, "building"),
    field("Organization username or email", { name: "username", autocomplete: "username", required: true, placeholder: "Username or your existing email" }, "user"),
    h("div", { class: "organization-login-brand", hidden: true, "aria-live": "polite" }),
    field("Password", { type: "password", name: "password", autocomplete: "current-password", required: true, placeholder: "Your password" }, "lock"),
    h("p", { class: "form-error", role: "alert" }),
    h("button", { class: "btn block big", type: "submit" }, "Sign in to organization"),
  );
  learnerForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(learnerForm);
    submit(learnerForm, "/api/auth/login", { email: d.get("email"), password: d.get("password") });
  });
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
    const err = organizationForm.querySelector(".form-error"), button = organizationForm.querySelector('button[type="submit"]');
    err.textContent = ""; button.disabled = true;
    try {
      const result = await api.post("/api/auth/organization-login", { organization: code, username: d.get("username"), password: d.get("password") });
      await refreshUser();
      go(result.portal ? `/o/${encodeURIComponent(code)}` : `/p/${encodeURIComponent(code)}`, { replace: true });
    } catch (error) { err.textContent = error.message; button.disabled = false; }
  });
  // v2.37 the sign-in page is for personal accounts only (with Google or Microsoft when set up). Organisation
  // programmes sign in at /organization-login, linked from the homepage and the organisation's own pages.
  if (location.pathname === "/organization-login") {
    learnerForm.hidden = true; organizationForm.hidden = false; loadOrganizationBrand();
    shell(main, "Organisation sign-in", "For learners and staff of a school or company programme on Simrah. Use the organisation ID they gave you.", h("div", { class: "stack" }, organizationForm),
      h("p", { class: "auth-switch" }, "Have a personal account? ", h("a", { href: "/login", "data-link": "" }, "Sign in here")));
    return;
  }
  shell(main, ENVS[ENV]?.loginTitle || "Welcome back", ENVS[ENV]?.loginLead || "Sign in to pick up right where you left off.", h("div", { class: "stack" }, socialButtons("Sign in"), learnerForm),
    h("p", { class: "auth-switch" }, "New to Simrah? ", h("a", { href: ENV ? `/${ENV}/join` : "/join", "data-link": "" }, "Create your account")));
}

/** v2.37 "Continue with Google / Microsoft" (shown only when an administrator set them up), and their error notes. */
const OAUTH_ERRORS = { cancelled: "Sign-in was cancelled.", expired: "That sign-in took too long. Please try again.", provider: "We couldn't confirm your account with that service. Try again, or use your email and password.", email: "That account has no verified email address.", paused: "This account is paused. Please contact support.", closed: "New accounts are closed at the moment.", invite: "Sign-ups need an invitation code at the moment. Enter yours below, then you can use Google next time." };
function socialButtons(verb) {
  const box = h("div", { class: "social-auth", hidden: true });
  const err = new URLSearchParams(location.search).get("error");
  const note = err && OAUTH_ERRORS[err] ? h("p", { class: "notice small" }, OAUTH_ERRORS[err]) : null;
  const next = new URLSearchParams(location.search).get("next") || envHome() || "/";
  api.get("/api/auth/providers", { noOffline: true }).then(({ providers }) => {
    if (!providers?.length) return;
    box.replaceChildren(...providers.map((p) => h("a", { class: `btn block big soc soc-${p.id}`, href: `/api/auth/${p.id}/start?next=${encodeURIComponent(next)}` }, h("span", { class: "soc-logo", "aria-hidden": "true" }), `${verb === "Sign in" ? "Continue" : "Sign up"} with ${p.label}`)), h("div", { class: "soc-or" }, h("span", null, "or with your email")));
    box.hidden = false;
  }).catch(() => {});
  return h("div", null, note, box);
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
  const organizationInput = h("input", { class: "input", name: "organization", list: "org-signup-list", autocomplete: "organization", placeholder: "Choose or type your organization ID" });
  const organizationOptions = h("datalist", { id: "org-signup-list" }, organizations.map((o) => h("option", { value: o.code, label: `${o.organization} · ${o.name}` })));
  const username = h("input", { class: "input", name: "username", autocomplete: "username", minlength: 3, maxlength: 32, placeholder: "Choose a username for this programme" });
  const signupCode = h("input", { class: "input", name: "organizationSignupCode", autocomplete: "off", autocapitalize: "characters", placeholder: "Enter the code your organization gave you" });
  const organizationFields = h("div", { class: "stack", hidden: true },
    h("label", { class: "field" }, h("span", null, "Organization (search or enter its ID)"), organizationInput, organizationOptions,
      h("small", { class: "muted" }, organizations.length ? `${organizations.length} available. You can also type an organization ID.` : "Type the organization ID supplied by your institution.")),
    h("label", { class: "field" }, h("span", null, "Programme username"), username),
    h("label", { class: "field" }, h("span", null, "Organization sign-up code (optional)"), signupCode,
      h("small", { class: "muted" }, "Use a code issued by your organization, or leave it blank and pay ₦3,000 for the full programme.")));
  const passwordField = field("Choose a password", { type: "password", name: "password", autocomplete: "new-password", minlength: 8, placeholder: "At least 8 characters" }, "lock");
  const confirmField = field("Confirm your password", { type: "password", name: "confirm", autocomplete: "new-password", minlength: 8, placeholder: "Type it again" }, "lock");
  const form = h("form", { novalidate: true },
    h("div", { class: "field account-type-field" }, h("span", null, "I am joining as"),
      h("div", { class: "choice-grid account-type-choices", role: "group", "aria-label": "Choose account type" },
        h("button", { class: "choice on", type: "button", "data-account-type": "personal", "aria-pressed": "true" }, h("span", { class: "choice-ico" }, icon("user")), h("span", { class: "choice-copy" }, h("b", null, "Personal"), h("small", null, "Your own Simrah account"))),
        h("button", { class: "choice", type: "button", "data-account-type": "organization", "aria-pressed": "false" }, h("span", { class: "choice-ico" }, icon("building")), h("span", { class: "choice-copy" }, h("b", null, "Organization"), h("small", null, "I have an organization ID or code")))),
      h("input", { type: "hidden", name: "joinType", value: "personal" })),
    name,
    email,
    h("label", { class: "field" }, h("span", null, "Phone number"), phone.el, h("small", { class: "muted" }, "Select your country. For an unlisted country, choose Other and enter the number with +country code.")),
    organizationFields,
    passwordField,
    confirmField,
    h("p", { class: "pw-match", "aria-live": "polite" }),
    !state.config.openSignup ? field("Invitation code", { name: "invite", value: query.get("code") || "", autocapitalize: "characters", placeholder: "ABCDE-FGHJK" }, "key") : null,
    h("p", { class: "org-payment-note notice info small", hidden: true }),
    h("p", { class: "form-error", role: "alert" }),
    h("button", { class: "btn block big", type: "submit" }, "Create my account"),
    h("button", { class: "btn block big soft org-pay-button", type: "button", hidden: true }, "Pay ₦3,000 and continue"),
  );
  const typeSelect = form.elements.joinType, payButton = form.querySelector(".org-pay-button"), paymentNote = form.querySelector(".org-payment-note");
  const accountTypes = [...form.querySelectorAll("[data-account-type]")];
  const accountButton = form.querySelector('button[type="submit"]'), err = form.querySelector(".form-error");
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
  // Say whether the two passwords match as they are typed, rather than after the form is sent.
  const [pw, again] = [password, confirm];
  const hint = form.querySelector(".pw-match");
  const meter = h("div", { class: "pw-meter", "aria-live": "polite" }, h("span", { class: "bars" }, h("i"), h("i"), h("i"), h("i")), h("small", null, ""));
  passwordField.append(meter);
  pw.addEventListener("input", () => {
    const v = pw.value; let n = 0;
    if (v.length >= 8) n++; if (v.length >= 12) n++; if (/[a-z]/.test(v) && /[A-Z]/.test(v)) n++; if (/\d/.test(v) && /[^A-Za-z0-9]/.test(v)) n++;
    if (!v) n = -1;
    meter.dataset.level = String(Math.max(0, n)); meter.hidden = !v;
    meter.querySelector("small").textContent = ["Too short or easy to guess", "Okay. Add more characters", "Good", "Strong", "Very strong"][Math.max(0, n)];
  });
  meter.hidden = true;
  const check = () => {
    const same = pw.value === again.value;
    hint.className = "pw-match" + (!again.value ? "" : same ? " ok" : " bad");
    hint.replaceChildren(...(!again.value ? [] : [icon(same ? "check" : "close"), same ? "Passwords match" : "These don't match yet"]));
    return same;
  };
  pw.addEventListener("input", check);
  again.addEventListener("input", check);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const d = new FormData(form);
    phone.sync();
    if (verifiedPayment && paidReference) {
      if (String(d.get("password")).length < 8) { err.textContent = "Choose a password of at least 8 characters."; return pw.focus(); }
      if (!check()) { err.textContent = "The two passwords don't match. Type the same password in both boxes."; return again.focus(); }
      submit(form, "/api/organizations/signup/complete", { reference: paidReference, password: d.get("password"), confirm: d.get("confirm") }, `/p/${encodeURIComponent(verifiedPayment.organizationId)}`);
      return;
    }
    const org = typeSelect.value === "organization", orgCode = String(organizationInput.value || "").trim().toUpperCase();
    if (!org && !okPhone(phone.value)) { err.textContent = "Enter a valid phone number for the selected country."; return phone.focus(); }
    if (org && !/^[a-z0-9_.-]{3,32}$/i.test(String(username.value || "").trim())) { err.textContent = "Choose a username with 3–32 letters, numbers, dots, dashes or underscores."; return username.focus(); }
    if (org && !okPhone(phone.value)) { err.textContent = "Enter a valid phone number for the selected country."; return phone.focus(); }
    if (String(d.get("password") || "").length < 8) { err.textContent = "Choose a password of at least 8 characters."; return pw.focus(); }
    if (!check()) { err.textContent = "The two passwords don't match. Type the same password in both boxes."; return again.focus(); }
    const body = { name: d.get("name"), email: d.get("email"), password: d.get("password"), confirm: d.get("confirm"), invite: d.get("invite"), ref, phone: phone.value };
    if (org) Object.assign(body, { organization: orgCode, username: d.get("username"), organizationSignupCode: d.get("organizationSignupCode") });
    // v2.69 from the Research or Business link: the account starts in that place (researcher, or business owner)
    const role = !org && ENVS[ENV]?.role;
    submit(form, "/api/auth/signup", body, org ? `/p/${encodeURIComponent(orgCode)}` : null, role ? () => api.patch("/api/me", { profile: { role } }) : null);
  });
  payButton.addEventListener("click", async () => {
    phone.sync(); err.textContent = "";
    if (nameInput.value.trim().length < 2) { err.textContent = "Enter your full name."; return nameInput.focus(); }
    if (!emailInput.validity.valid) { err.textContent = "Enter a valid email address."; return emailInput.focus(); }
    if (!organizationInput.value.trim()) { err.textContent = "Choose or type your organization ID."; return organizationInput.focus(); }
    if (!/^[a-z0-9_.-]{3,32}$/i.test(String(username.value || "").trim())) { err.textContent = "Choose a username with 3–32 letters, numbers, dots, dashes or underscores."; return username.focus(); }
    if (!okPhone(phone.value)) { err.textContent = "Enter a valid phone number for the selected country."; return phone.focus(); }
    payButton.disabled = true;
    try {
      const checkout = await api.post("/api/organizations/signup/checkout", { organization: organizationInput.value.trim(), name: nameInput.value, email: emailInput.value, username: username.value, phone: phone.value }, { noOffline: true });
      location.href = checkout.url;
    } catch (e) { err.textContent = e.message; payButton.disabled = false; }
  });
  if (ref) form.prepend(h("p", { class: "notice info small" }, icon("heart"), " A friend invited you. Finish your first lesson and you'll both get an extra course upload."));
  if (ENV) form.querySelector(".account-type-field")?.setAttribute("hidden", ""); // a Research or Business account is personal
  shell(main, orgJoin ? "Join your organisation" : ENVS[ENV]?.joinTitle || "Create your Simrah", orgJoin ? "For a school or company programme on Simrah, with the organisation ID they gave you." : ENVS[ENV]?.joinLead || "Your AI assistant with built-in tools for documents, pictures, work and life. Free to start, no card needed.", orgJoin ? form : h("div", { class: "stack" }, socialButtons("Sign up"), form),
    h("p", { class: "auth-switch" }, "Already have an account? ", h("a", { href: ENV ? `/${ENV}/login` : "/login", "data-link": "" }, "Sign in")), "join");
}
