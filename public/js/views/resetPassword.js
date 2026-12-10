// v1.29 Forgot password: /forgot asks for the email and Simrah sends a reset link to it; /reset/:token chooses the new
// password and signs the learner in. Same look as the sign-in page.
import { api } from "../api.js";
import { go, refreshUser, state } from "../main.js";
import { brand, h, icon, productOf } from "../ui.js";

function shell(main, title, lead, body, foot) {
  main.className = "auth2";
  main.replaceChildren(
    h("section", { class: "auth-hero hero3 calm" },
      h("div", { class: "mesh" }, h("i", { class: "o1" }), h("i", { class: "o2" })),
      h("div", { class: "hero-in" },
        brand(state.config.appName, { cls: "hero-brand" }),
        h("div", { class: "hero-stage" },
          h("div", { class: "portrait" }, h("img", { src: "/brand/companion-portrait.jpg?v=3", alt: `${state.config.assistantName}, your study companion`, width: 456, height: 587 }))),
        h("h1", null, "Locked out? ", h("span", { class: "grad" }, "Let's fix it.")),
        h("p", { class: "hero-sub" }, `${state.config.assistantName} sends a link to your email to choose a new password.`))),
    h("section", { class: "auth-sheet" },
      h("div", { class: "auth-form" }, h("h2", null, title), h("p", { class: "lead" }, lead), body, foot, productOf(state.config.company, { cls: "auth-by" }))));
  document.title = `${title} · ${state.config.appName}`;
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
    });
    wrap.append(t);
  }
  return h("label", { class: "field" }, h("span", null, label), wrap);
}
const back = () => h("p", { class: "center small muted", style: { marginTop: "18px" } }, "Remembered it? ", h("a", { href: "/login", "data-link": "" }, "Sign in"));

export async function forgot({ main, query }) {
  const form = h("form", { novalidate: true },
    field("Email", { type: "email", name: "email", autocomplete: "email", inputmode: "email", required: true, placeholder: "you@example.com", value: query.get("email") || "" }, "mail"),
    h("p", { class: "form-error", role: "alert" }),
    h("button", { class: "btn block big", type: "submit" }, icon("send"), "Send me a reset link"));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = form.querySelector(".form-error");
    const btn = form.querySelector("button[type=submit]");
    err.textContent = "";
    btn.disabled = true;
    try {
      const r = await api.post("/api/auth/forgot", { email: form.elements.email.value });
      form.replaceWith(h("div", { class: "reset-sent" },
        h("span", { class: "reset-ico" }, icon("mail")),
        h("h3", null, "Check your email"),
        h("p", null, `If ${r.email} has an account, ${state.config.assistantName} has sent it a link to choose a new password. It works for one hour.`),
        h("p", { class: "small muted" }, "Not there after a few minutes? Look in Spam or Promotions. Still nothing? Use Help and support and an administrator will reset it for you."),
        r.mail ? null : h("p", { class: "notice small" }, "Email isn't set up on this site yet, so an administrator has been told instead. They will help you sign in."),
        h("a", { class: "btn soft block", href: "/support", "data-link": "" }, icon("lifebuoy"), "Help and support")));
    } catch (er) { err.textContent = er.message; btn.disabled = false; }
  });
  shell(main, "Forgot your password?", "Type the email you signed up with. We'll send a link to choose a new password.", form, back());
}

export async function resetPassword({ main, params }) {
  let who;
  try { who = await api.get(`/api/auth/reset/${encodeURIComponent(params.token)}`, { noOffline: true }); } catch (e) {
    shell(main, "This link can't be used", e.message, h("a", { class: "btn block big", href: "/forgot", "data-link": "" }, icon("send"), "Send me a new link"), back());
    return;
  }
  const form = h("form", { novalidate: true },
    field("New password", { type: "password", name: "password", autocomplete: "new-password", minlength: 8, required: true, placeholder: "At least 8 characters" }, "lock"),
    field("Type it again", { type: "password", name: "confirm", autocomplete: "new-password", minlength: 8, required: true, placeholder: "The same password" }, "lock"),
    h("p", { class: "form-error", role: "alert" }),
    h("button", { class: "btn block big", type: "submit" }, icon("check"), "Save and sign in"));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = form.querySelector(".form-error");
    const { password, confirm } = form.elements;
    if (password.value.length < 8) { err.textContent = "Choose a password of at least 8 characters."; return password.focus(); }
    if (password.value !== confirm.value) { err.textContent = "The two passwords don't match."; return confirm.focus(); }
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      await api.post("/api/auth/reset", { token: params.token, password: password.value, confirm: confirm.value });
      await refreshUser();
      go("/", { replace: true });
    } catch (er) { err.textContent = er.message; btn.disabled = false; }
  });
  shell(main, `Hello ${who.name}, choose a new password`, `For ${who.email}. You'll be signed out on other phones and signed in here.`, form, back());
}
