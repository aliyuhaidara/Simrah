// v2.65 Which Administration screens this administrator can open (the server decides; this only hides the links).
import { state } from "./main.js";

/** The area of an admin screen, from the list the server sends with the signed-in user. */
function areaOf(path, pages) {
  const p = String(path).split("?")[0].replace(/\/+$/, "");
  if (p === "/admin" || p.startsWith("/admin/alerts")) return "always";
  // The Coding Agent is part of the Developer area, even on older adminAccess payloads
  // whose pages list predates this screen.
  if (p === "/admin/coding" || p.startsWith("/admin/coding/")) return "developer";
  let best = null;
  for (const [id, list] of Object.entries(pages || {})) for (const x of list) if ((p === x || p.startsWith(x + "/")) && (!best || x.length > best.len)) best = { id, len: x.length };
  return best?.id || "unlisted";
}
export function canSeeAdmin(path) {
  const a = state.user?.adminAccess;
  if (state.user?.role !== "admin") return false;
  if (!a || a.level === "super") return true; // an older server sends no access: nothing is hidden
  const area = areaOf(path, a.pages);
  if (area === "always") return true;
  if (area === "unlisted") return a.level === "full";
  return a.areas.includes(area);
}
export const adminLevel = () => state.user?.adminAccess?.level || "super";
