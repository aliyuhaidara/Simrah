import { api } from "../api.js";
import { applyFaculties } from "./faculties.js";

// v1.54 Deen Academy's subjects that the administrator added, fetched once per visit so the pages can find them.
let done = null;
export function syncFaculties(force = false) {
  if (!done || force) done = api.get("/api/deen/faculties").then((r) => applyFaculties(r.faculties || [], { keep: true })).catch(() => { done = null; });
  return done;
}
