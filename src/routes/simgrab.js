// SIMGRAB is part of the Academic Research environment. Mirror its server-side access rules;
// the browser must never grant itself researcher access from editable profile state.
import { HttpError } from "../http.js";
import { parse } from "../db.js";
import { featureOn } from "../control.js";
import { researchSettings } from "./researchAdmin.js";

export function registerSimgrab(router, { requireUser }) {
  router.get("/api/simgrab/access", (ctx) => {
    const user = requireUser(ctx);
    if (!researchSettings().on && user.role !== "admin") throw new HttpError(403, "Academic research is switched off.");
    if (user.role !== "admin") {
      const profile = parse(user.profile || "{}", {});
      if (profile?.role !== "researcher") throw new HttpError(403, "SIMGRAB is available to authorised academic researchers.");
      if (!featureOn("research", user)) throw new HttpError(403, "Academic research is not enabled for this account.");
    }
    return { allowed: true, environment: "research", engine: "browser", gateway: false };
  });
}
