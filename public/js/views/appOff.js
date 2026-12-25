// v3.0 The page behind a switched-off app: it says which app, why, and where to go next.
import { state } from "../main.js";
import { h, icon, scene } from "../ui.js";
import { currentEnv } from "../featureHub.js";
import { appLabelFor } from "./apps.js";

export const appOff = (key) => async ({ main, setTitle }) => {
  const name = appLabelFor(key), plan = (state.config?.planLocks || []).includes(key), env = currentEnv(), f = state.config?.features || {};
  setTitle(name);
  const link = (href, label, soft) => h("a", { class: "btn" + (soft ? " soft" : ""), href, "data-link": "" }, label);
  main.replaceChildren(h("div", { class: "empty" }, scene(plan ? "payment" : "securing"),
    h("h2", null, plan ? `${name} is not in your plan` : `${name} is switched off`),
    h("p", { class: "muted" }, plan ? "Choose a plan that includes it to open it." : "An administrator has switched it off for now. Anything you saved in it is still there and comes back when it is switched on."),
    h("div", { class: "row wrap", style: { justifyContent: "center", gap: "8px" } },
      plan ? link(env === "business" ? "/business/plans" : "/plans", "See plans") : null,
      env === "business" || env === "research" ? (f.chat !== false ? link(`/${env}/chat`, "Open the chat", plan) : null) : link("/home", "Go to Home", plan),
      f.support !== false ? link(env === "business" ? "/business/support" : "/support", "Ask for it", true) : null)));
};
