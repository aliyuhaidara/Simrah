// v1.24: related destinations share clear, touch-friendly tabs across the top of their pages.
import { state } from "./main.js";
import { h, icon } from "./ui.js";
import { DESK_NAME, superAdmin } from "./navroles.js";

const on = (k) => state.config?.features?.[k] !== false;
function groups() {
  return [
    { id: "library", name: "Study & courses", parts: [["/library", "My courses", "library"], ["/catalogue", "The Library", "book"], on("examKit") ? ["/exam-kit", "Exam Day Kit", "briefcase"] : null, on("askNotes") ? ["/notes", "Ask my notes", "search"] : null] },
    { id: "records", name: "Study records", parts: [["/record", "Study record", "paper"], ["/timetable", "Timetable", "calendar"], ["/review", "Mastery", "cards"], ["/mistakes", "Mistakes", "target"], ["/saved-questions", "Saved work", "bookmark"], ["/progress", "Progress & insights", "chart"]] },
    { id: "desk", name: DESK_NAME(), parts: [on("helpers") ? ["/helpers", "Helpers", "sparkle"] : null, on("knowMe") ? ["/know-me", "Know me", "heart"] : null, ["/history", "History", "clock"]] },
    { id: "solve", name: "Solve", parts: [on("quickSolve") ? ["/solve", "Quick Solve", "scan"] : null, on("marking") || superAdmin() ? ["/mark", "Mark my answer", "pencil"] : null] },
  ].map((g) => ({ ...g, parts: g.parts.filter(Boolean) }));
}

/** The tabs for the page at `path`, or null when it isn't part of a merged place (or only one part is on). */
export function sectionTabs(path) {
  const g = groups().find((x) => x.parts.some(([href]) => path === href));
  if (!g || g.parts.length < 2) return null;
  const list = h("div", { class: "section-list" }, g.parts.map(([href, label, ic]) => h("a", { href, "data-link": "", class: path === href ? "on" : "", "aria-current": path === href ? "page" : null }, icon(ic), h("span", null, label))));
  const more = h("button", { class: "section-more", type: "button", hidden: true, "aria-label": "Show more sections" }, h("span", null, "More"), icon("next"));
  const updateMore = () => {
    const overflow = list.scrollWidth > list.clientWidth + 3;
    more.hidden = !overflow;
    const atEnd = list.scrollLeft + list.clientWidth >= list.scrollWidth - 4;
    more.setAttribute("aria-label", atEnd ? "Show previous sections" : "Show more sections");
    more.replaceChildren(h("span", null, atEnd ? "Back" : "More"), icon(atEnd ? "back" : "next"));
  };
  more.addEventListener("click", () => {
    const atEnd = list.scrollLeft + list.clientWidth >= list.scrollWidth - 4;
    list.scrollBy({ left: Math.max(150, list.clientWidth * .78) * (atEnd ? -1 : 1), behavior: "smooth" });
  });
  list.addEventListener("scroll", updateMore, { passive: true });
  requestAnimationFrame(updateMore);
  return h("nav", { class: `section-tabs s-${g.id}`, "aria-label": g.name },
    h("span", { class: "section-name" }, g.name),
    list, more);
}
