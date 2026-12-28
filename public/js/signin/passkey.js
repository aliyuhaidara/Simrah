// v3.6 The browser's side of signing in with a fingerprint, face or screen lock (src/passkeys.js checks it). Nothing about
// the finger or face ever leaves the phone: it only signs a one-time question. An app window without this ability
// (some in-app browsers) simply never shows the option.
import { api } from "../api.js";

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const un64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const HERE = "simrah.passkey";
export const setHere = () => { try { return localStorage.getItem(HERE) === "1"; } catch { return false; } };
const mark = (on) => { try { on ? localStorage.setItem(HERE, "1") : localStorage.removeItem(HERE); } catch { /* storage blocked */ } };

/* v3.6.1 Simrah's Android app: its web view has no passkeys, so the app answers the same question itself (Bio.java). */
const app = () => { const b = window.SimrahAndroid; return b && typeof b.bio === "function" && b.bioCan() ? b : null; };
const asked = new Map();
function inApp(kind, challenge) {
  window.__simrahBio = (id, answer) => { asked.get(id)?.(answer); asked.delete(id); };
  return new Promise((done, fail) => {
    const id = String(Date.now()) + Math.random().toString(36).slice(2, 8);
    asked.set(id, (a) => {
      if (!a.error) return done(a);
      if (a.error === "cancelled") return fail(Object.assign(new Error("cancelled"), { name: "NotAllowedError" }));
      if (a.error === "none" || a.error === "changed") mark(false);
      fail(new Error(a.error === "failed" ? "That didn't work. Use your password." : "Sign in with your password once, then set up the fingerprint again under Profile, Sign-in and devices."));
    });
    app().bio(kind, id, challenge);
  });
}

/** Does this phone or computer have a fingerprint, face or screen lock a web page may use? */
export async function canPasskey() {
  if (app()) return true;
  try { return !!(window.isSecureContext && window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch { return false; }
}
/** What this device calls it, for the button. */
export const passkeyName = () => (app() ? "Fingerprint" : /iPhone|iPad|Mac/.test(navigator.userAgent) ? "Face ID or Touch ID" : /Windows/.test(navigator.userAgent) ? "Windows Hello" : "Fingerprint or face");

let waiting = null; // the quiet request that lets the keyboard suggest a saved passkey
export function stopSuggesting() { waiting?.abort(); waiting = null; }

/** Asks the device, then the server. quiet = true only adds passkeys to the keyboard's own suggestions. */
export async function passkeySignIn({ quiet = false, keep = true } = {}) {
  if (quiet && app()) return null; // no keyboard suggestions inside the app
  if (quiet && !(await PublicKeyCredential.isConditionalMediationAvailable?.())) return null;
  stopSuggesting(); const stop = new AbortController(); if (quiet) waiting = stop;
  const o = await api.post("/api/auth/passkey/options", {}, { noOffline: true, quiet: true });
  if (stop.signal.aborted) return null;
  if (app()) { await api.post("/api/auth/passkey", { ...(await inApp("in", o.challenge)), keep }, { noOffline: true }); mark(true); return true; }
  const c = await navigator.credentials.get({ publicKey: { challenge: un64(o.challenge), rpId: o.rpId, userVerification: "required", timeout: 120_000 }, signal: stop.signal, ...(quiet ? { mediation: "conditional" } : {}) });
  if (!c) return null;
  await api.post("/api/auth/passkey", { id: c.id, clientDataJSON: b64(c.response.clientDataJSON), authenticatorData: b64(c.response.authenticatorData), signature: b64(c.response.signature), keep }, { noOffline: true });
  mark(true); return true;
}
export async function addPasskey(label) {
  const o = await api.post("/api/me/passkeys/options", {}, { noOffline: true });
  if (app()) { const made = await api.post("/api/me/passkeys", { ...(await inApp("add", o.challenge)), transports: ["internal"], label: label || "Simrah app on this phone" }, { noOffline: true }); mark(true); return made; }
  const c = await navigator.credentials.create({ publicKey: { challenge: un64(o.challenge), rp: o.rp, user: { ...o.user, id: un64(o.user.id) }, pubKeyCredParams: o.algs.map((alg) => ({ type: "public-key", alg })), excludeCredentials: o.exclude.map((id) => ({ type: "public-key", id: un64(id) })),
    authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "required", requireResidentKey: true, userVerification: "required" }, attestation: "none", timeout: 120_000 } });
  const r = await api.post("/api/me/passkeys", { clientDataJSON: b64(c.response.clientDataJSON), attestationObject: b64(c.response.attestationObject), transports: c.response.getTransports?.() || [], label }, { noOffline: true });
  mark(true); return r;
}
export const forgetHere = () => mark(false);
/** The device's own refusals, in plain words. */
export function passkeyError(e) {
  if (e?.name === "NotAllowedError" || e?.name === "AbortError") return "Nothing was chosen. If you haven't set this up yet, sign in another way first, then open Profile, Sign-in and devices.";
  if (e?.name === "InvalidStateError") return "This device is already set up.";
  if (e?.name === "SecurityError") return "This only works on Simrah's own address.";
  return e?.message || "That didn't work. Use your password.";
}
