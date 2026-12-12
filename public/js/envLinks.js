// v2.69 the sign-in and sign-up links of Research or Business, to copy and share (each shows its own preview card).
import { h, icon, toast } from "./ui.js";

export function envLinksCard(env, { cls = "ar-card" } = {}) {
  const name = env === "research" ? "Simrah Research" : "Simrah Business";
  const row = (label, path) => {
    const url = `${location.origin}${path}`;
    return h("div", { class: "env-link" }, h("span", null, h("b", null, label), h("code", null, url)),
      h("button", { class: "btn soft small", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(url); toast("Link copied."); } catch { prompt("Copy this link", url); } } }, icon("copy"), "Copy"),
      navigator.share ? h("button", { class: "btn ghost small", type: "button", "aria-label": `Share ${label}`, onclick: () => navigator.share({ title: name, url }).catch(() => {}) }, icon("share")) : null);
  };
  return h("section", { class: `${cls} env-links` }, h("h2", null, "Sign-up links"),
    h("p", { class: "small muted" }, `Share these on WhatsApp, Facebook or X: each shows its own ${name} preview card. A new account made from the sign-up link starts in ${name}.`),
    row("Create an account", `/${env}/join`), row("Sign in", `/${env}/login`),
    h("img", { class: "env-og", src: `/brand/og-${env}-1200x630.jpg?v=2750`, alt: `The ${name} link preview card`, loading: "lazy" }));
}
