// v2.22 "All Simrah features": the app switcher Business and Academic Research users open from their navigation.
// The list comes from simrahFeatures.js; what each environment may open is set by administrators
// (Administration → Features → Business & Research access) and arrives with /api/config as `envApps`.
import { state, go } from "./main.js";
import { h, icon, sheet, toast } from "./ui.js";
import { seesChristian, seesIslamic } from "./profileRules.js";
import { APP_GROUPS, SIMRAH_APPS, appForPath, envOf } from "./simrahFeatures.js";

const TONES = { deen: ["#0b6b4f", "#c9a227"], create: ["#6d28d9", "#ec4899"], study: ["#1f6fb2", "#38a3d1"], grow: ["#b45309", "#f59e0b"] };

/** The environment of the signed-in person: "business", "research", or "" for standard learners. */
export const currentEnv = () => envOf(state.user?.profile);
const isAdmin = () => state.user?.role === "admin" && !state.viewAs;

/** Is one catalogue app open to this person? Standard learners and administrators: their usual rules apply. */
export function appAllowed(id) {
  if (isAdmin()) return true;
  const env = currentEnv();
  if (!env) return true;
  const apps = state.config?.envApps?.apps;
  if (!apps) return SIMRAH_APPS.find((a) => a.id === id)?.env?.[env] ?? false;
  // v2.32 an app added in an update isn't in a settings copy cached before it: use its default until fresh settings arrive.
  if (apps[id] === undefined) return SIMRAH_APPS.find((a) => a.id === id)?.env?.[env] ?? false;
  return !!apps[id];
}
// v2.92 each person sees their own faith's place only (administrators see both).
const myFaithOnly = (a) => (a.id === "pro" ? state.user?.profile?.role !== "secondary" || state.user?.role === "admin" : a.id === "faith" ? seesChristian(state.user?.profile, state.user?.role) : a.group === "deen" ? seesIslamic(state.user?.profile, state.user?.role) : true);
export const allowedApps = () => SIMRAH_APPS.filter((a) => appAllowed(a.id) && myFaithOnly(a));

/** For Business / Research users: may this address be opened? Unlisted addresses keep their usual rules. */
export function pathAllowed(path) {
  const env = currentEnv();
  if (!env || isAdmin()) return true;
  const app = appForPath(path);
  return !app || appAllowed(app.id);
}

const homeOf = (env) => (env === "business" ? ["/business", "Business home", "briefcase"] : env === "research" ? ["/research", "Research home", "home"] : ["/", "Home", "home"]);

/** Opens the drawer. */
export function openFeatureHub() {
  const env = currentEnv();
  const apps = allowedApps();
  const [home, homeLabel, homeIc] = homeOf(env);
  sheet("All Simrah features", (close) => {
    const q = h("input", { class: "input fh-search", type: "search", placeholder: "Search features, e.g. Qur'an, image, hadith", "aria-label": "Search Simrah features" });
    const out = h("div", { class: "fh-groups" });
    const here = appForPath(location.pathname)?.id;
    const draw = () => {
      const t = q.value.trim().toLowerCase();
      const blocks = APP_GROUPS.map(([gid, label, sub]) => {
        const list = apps.filter((a) => a.group === gid && (!t || `${a.label} ${a.sub}`.toLowerCase().includes(t)));
        if (!list.length) return null;
        const [t1, t2] = TONES[gid] || TONES.study;
        return h("section", { class: "fh-group" }, h("h3", null, label, h("small", null, sub)),
          h("div", { class: "fh-grid" }, list.map((a) => h("a", { class: "fh-app" + (a.id === here ? " here" : ""), href: a.href, "data-link": "", style: { "--t1": t1, "--t2": t2 }, onclick: () => close() },
            h("span", { class: "fh-ic" }, icon(a.icon)), h("span", { class: "fh-tx" }, h("b", null, a.label), h("small", null, a.sub))))));
      }).filter(Boolean);
      out.replaceChildren(...(blocks.length ? blocks : [h("p", { class: "muted small fh-none" }, apps.length ? "Nothing matches that. Try a shorter word." : "No extra features are switched on for your account yet. An administrator can add them.")]));
    };
    q.addEventListener("input", draw);
    draw();
    return h("div", { class: "fh" },
      h("a", { class: "fh-home", href: home, "data-link": "", onclick: () => close() }, h("span", { class: "fh-ic" }, icon(homeIc)), h("span", null, h("b", null, `Back to ${homeLabel}`), h("small", null, env === "business" ? "Your business workspace" : env === "research" ? "Your projects and research tools" : "Your dashboard")), icon("next")),
      q, out,
      isAdmin() ? h("a", { class: "btn ghost small fh-admin", href: "/admin/features", "data-link": "", onclick: () => close() }, icon("sliders"), "Choose what Business and Research users see") : null);
  }, { cls: "fh-sheet" });
  ensureStyle();
}

/** A round button that opens the drawer, for top bars and headers. */
export function featureHubButton(cls = "icon-btn fh-btn") {
  return h("button", { class: cls, type: "button", "aria-label": "All Simrah features", title: "All Simrah features", onclick: openFeatureHub }, icon("apps"));
}

/** Called by the router for Business / Research users: true when the address was refused (and they were sent home). */
export function guardPath(path) {
  if (pathAllowed(path)) return false;
  const [home] = homeOf(currentEnv());
  toast("That feature isn't switched on for your account. Open All Simrah features to see what you can use.");
  go(home, { replace: true });
  return true;
}

function ensureStyle() {
  if (document.getElementById("feature-hub-style")) return;
  document.head.append(h("link", { id: "feature-hub-style", rel: "stylesheet", href: "/css/v222.css?v=2.22.0" }));
}
ensureStyle();
