// v3.6 Sign-in routes: codes by email, the second step, fingerprint or face, and a person's own list of devices.
//
//   POST /api/auth/code            { who, keep }                 sends a code (same answer for every address)
//   POST /api/auth/code/finish     { ticket, code, trust }       signs in with it, or with a backup code
//   POST /api/auth/code/again      { ticket }                    another code for the second step
//   POST /api/auth/passkey/options · POST /api/auth/passkey      signs in with a fingerprint or face
//   GET  /api/me/signin                                          devices, passkeys, two-step, recent sign-ins
//   DELETE /api/me/sessions/:id · DELETE /api/me/sessions        signs one device out, or every other one
//   POST /api/me/passkeys/options · POST /api/me/passkeys · DELETE /api/me/passkeys/:id
//   POST /api/me/twostep/start · POST /api/me/twostep · POST /api/me/twostep/off · POST /api/me/twostep/backup
//   GET·PUT /api/admin/signin                                    which of these people are offered
//   POST /api/admin/users/:id/twostep-off                        for someone who lost their email or phone
import { db } from "../db.js";
import { HttpError, clientIp, readJson } from "../http.js";
import { endOthers, endSession, listSessions } from "../devices.js";
import { addOptions, addPasskey, checkPasskey, listPasskeys, removePasskey, signinOptions } from "../passkeys.js";
import { askCode, backupCodes, confirmTwoStep, finishCode, open, recentSignins, resendTwoStep, saveSigninSettings, signinSettings, startTwoStep, stopTwoStep, twoStepOf } from "../signin.js";
import { mailEnabled } from "../notify/mailer.js";
import { notifyUser } from "../inbox.js";
import { checkPassword } from "../auth.js";

export function registerSignin(router, { requireUser, requireAdmin, adminLog }) {
  const body = (ctx) => readJson(ctx.req, 90_000);
  router.post("/api/auth/code", async (ctx) => { const b = await body(ctx); return askCode(b.who, clientIp(ctx.req), { keep: b.keep !== false }); });
  router.post("/api/auth/code/again", async (ctx) => resendTwoStep((await body(ctx)).ticket));
  router.post("/api/auth/code/finish", async (ctx) => finishCode(ctx.req, ctx.res, await body(ctx), clientIp(ctx.req)));

  const passkeys = () => { if (!signinSettings().passkey) throw new HttpError(400, "Fingerprint and face sign-in is switched off on this site."); };
  router.post("/api/auth/passkey/options", (ctx) => { passkeys(); return signinOptions(ctx.req); });
  router.post("/api/auth/passkey", async (ctx) => {
    passkeys(); const b = await body(ctx), id = checkPasskey(ctx.req, b);
    open(ctx.req, ctx.res, db.get("SELECT id, name, email FROM users WHERE id=?", id), { method: "passkey", keep: b.keep !== false });
    return { ok: true };
  });

  router.get("/api/me/signin", (ctx) => {
    const u = requireUser(ctx);
    return { devices: listSessions(u.id, ctx.req), passkeys: listPasskeys(u.id), twoStep: twoStepOf(u.id), recent: recentSignins(u.id), mail: mailEnabled(), offers: signinSettings() };
  });
  router.delete("/api/me/sessions/:id", (ctx) => { const u = requireUser(ctx); if (!endSession(u.id, ctx.params.id)) throw new HttpError(404, "That device is already signed out."); return { devices: listSessions(u.id, ctx.req) }; });
  router.delete("/api/me/sessions", (ctx) => { const u = requireUser(ctx), ended = endOthers(u.id, ctx.req); return { ended, devices: listSessions(u.id, ctx.req) }; });

  router.post("/api/me/passkeys/options", (ctx) => { passkeys(); return addOptions(ctx.req, requireUser(ctx)); });
  router.post("/api/me/passkeys", async (ctx) => {
    passkeys(); const u = requireUser(ctx), added = addPasskey(ctx.req, u, await body(ctx));
    notifyUser(u.id, { kind: "security", title: "Fingerprint or face sign-in was added", body: `${added.label}. If this wasn't you, remove it in Sign-in and devices and change your password.`, href: "/me/signin" });
    return { passkeys: listPasskeys(u.id) };
  });
  router.delete("/api/me/passkeys/:id", (ctx) => { const u = requireUser(ctx); if (!removePasskey(u.id, ctx.params.id)) throw new HttpError(404, "It is already removed."); return { passkeys: listPasskeys(u.id) }; });

  router.post("/api/me/twostep/start", (ctx) => startTwoStep(requireUser(ctx)));
  router.post("/api/me/twostep", async (ctx) => { const u = requireUser(ctx); confirmTwoStep(u, await body(ctx)); return { codes: backupCodes(u.id), twoStep: twoStepOf(u.id) }; });
  const sure = async (ctx) => { const u = requireUser(ctx), b = await body(ctx); if (b.ticket) confirmTwoStep(u, b); else if (!(await checkPassword(u.id, b.password))) throw new HttpError(400, "That password isn't right."); return u; };
  router.post("/api/me/twostep/off", async (ctx) => { const u = await sure(ctx); stopTwoStep(u.id); return { twoStep: twoStepOf(u.id) }; });
  router.post("/api/me/twostep/backup", async (ctx) => { const u = await sure(ctx); if (!twoStepOf(u.id).on) throw new HttpError(400, "Turn on two-step sign-in first."); return { codes: backupCodes(u.id), twoStep: twoStepOf(u.id) }; });

  router.get("/api/admin/signin", (ctx) => { requireAdmin(ctx); return { ...signinSettings(), mail: mailEnabled() }; });
  router.put("/api/admin/signin", async (ctx) => { const a = requireAdmin(ctx), next = saveSigninSettings(await body(ctx)); adminLog(a, "signin-settings", null, Object.entries(next).map(([k, v]) => `${k}:${v ? "on" : "off"}`).join(", ")); return { ...next, mail: mailEnabled() }; });
  router.post("/api/admin/users/:id/twostep-off", (ctx) => {
    const a = requireAdmin(ctx), u = db.get("SELECT id, email FROM users WHERE id=?", ctx.params.id); if (!u) throw new HttpError(404, "No such account.");
    stopTwoStep(u.id); adminLog(a, "twostep-off", u.id, u.email); return { ok: true };
  });
}
