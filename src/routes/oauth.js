// v2.37 Sign in with Google or Microsoft (OpenID Connect). Administrators paste the client ID and secret from Google
// Cloud / Microsoft Entra (Administration → Sign-in & security); nothing is hard-coded. The flow:
//   /api/auth/:p/start → the provider's sign-in page (with a one-time `state` kept in a short-lived cookie)
//   /api/auth/:p/callback → the code is exchanged on the server with the client secret; the ID token's audience,
//   issuer, expiry and verified email are checked; the matching account is signed in, or a new one is created when
//   sign-ups are open (invite-only and closed sign-ups are respected).
import { randomBytes, randomUUID } from "node:crypto";
import { db, now } from "../db.js";
import { HttpError, readJson } from "../http.js";
import { config } from "../config.js";
import { getSetting, putSetting } from "../settings.js";
import { signupMode } from "../control.js";
import { hashPassword, normalizeEmail, startSession } from "../auth.js";
import { addCookie } from "../devices.js";

const PROVIDERS = {
  google: { label: "Google", auth: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", scope: "openid email profile", iss: (i) => i === "https://accounts.google.com" || i === "accounts.google.com", extra: { prompt: "select_account" } },
  microsoft: { label: "Microsoft", auth: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize", token: "https://login.microsoftonline.com/common/oauth2/v2.0/token", scope: "openid email profile", iss: (i) => /^https:\/\/login\.microsoftonline\.com\/[0-9a-f-]{36}\/v2\.0$/.test(i), extra: { prompt: "select_account" } },
};
const cfg = () => getSetting("oauth", {}) || {};
const ready = (p) => { const c = cfg()[p]; return !!(c?.enabled && c.clientId && c.clientSecret); };
const origin = (req) => (config.origin || `${req.headers["x-forwarded-proto"] === "https" || req.socket?.encrypted ? "https" : "http"}://${req.headers.host}`).replace(/\/$/, "");
const redirectUri = (req, p) => `${origin(req)}/api/auth/${p}/callback`;
const cookies = (req) => Object.fromEntries(String(req.headers.cookie || "").split(";").map((c) => c.trim().split("=")).filter((x) => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join("="))]));
// v3.6 the cookie is added beside the session's, not in its place: writeHead would have dropped the session just opened.
const go = (ctx, to) => { addCookie(ctx.res, "sl_oauth=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Lax"); ctx.res.writeHead(302, { Location: to, "Cache-Control": "no-store" }); ctx.res.end(); };
const safeNext = (n) => (typeof n === "string" && n.startsWith("/") && !n.startsWith("//") && n.length < 300 ? n : "/");
const b64json = (s) => JSON.parse(Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));

export function registerOAuth(router, { requireUser }) {
  router.get("/api/auth/providers", () => ({ providers: Object.entries(PROVIDERS).filter(([p]) => ready(p)).map(([id, p]) => ({ id, label: p.label })) }));

  router.get("/api/auth/:p/start", (ctx) => {
    const p = ctx.params.p, P = PROVIDERS[p]; if (!P || !ready(p)) throw new HttpError(404, "That sign-in option isn't set up.");
    const state = randomBytes(24).toString("hex"), next = safeNext(ctx.url.searchParams.get("next")), join = ctx.url.searchParams.get("join") === "1" ? "1" : "0";
    const q = new URLSearchParams({ client_id: cfg()[p].clientId, redirect_uri: redirectUri(ctx.req, p), response_type: "code", scope: P.scope, state, ...P.extra });
    const secure = origin(ctx.req).startsWith("https://") ? "; Secure" : "";
    ctx.res.writeHead(302, { Location: `${P.auth}?${q}`, "Cache-Control": "no-store", "Set-Cookie": `sl_oauth=${encodeURIComponent(`${p}|${state}|${join}|${next}`)}; Path=/api/auth; Max-Age=600; HttpOnly; SameSite=Lax${secure}` });
    ctx.res.end();
  });

  router.get("/api/auth/:p/callback", async (ctx) => {
    const p = ctx.params.p, P = PROVIDERS[p], back = (code) => go(ctx, `/login?error=${code}`);
    if (!P || !ready(p)) return back("provider");
    const [cp, cstate, join, next] = String(cookies(ctx.req).sl_oauth || "").split("|");
    const code = ctx.url.searchParams.get("code"), state = ctx.url.searchParams.get("state");
    if (ctx.url.searchParams.get("error")) return back("cancelled");
    if (!code || !state || cp !== p || state !== cstate) return back("expired");
    const c = cfg()[p];
    let idToken;
    try {
      const r = await fetch(P.token, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: c.clientId, client_secret: c.clientSecret, redirect_uri: redirectUri(ctx.req, p), grant_type: "authorization_code" }), signal: AbortSignal.timeout(15000) });
      const j = await r.json(); idToken = j.id_token; if (!r.ok || !idToken) throw new Error(j.error_description || j.error || "no token");
    } catch (e) { console.warn(`[oauth ${p}]`, e.message); return back("provider"); }
    let t; try { t = b64json(idToken.split(".")[1]); } catch { return back("provider"); }
    const aud = Array.isArray(t.aud) ? t.aud : [t.aud];
    if (!aud.includes(c.clientId) || !P.iss(t.iss) || !(t.exp * 1000 > Date.now())) return back("provider");
    const email = normalizeEmail(t.email || t.preferred_username || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (p === "google" && t.email_verified !== true)) return back("email");
    let user = db.get("SELECT id, suspended FROM users WHERE email=?", email);
    if (user?.suspended) return back("paused");
    if (!user) {
      const mode = signupMode();
      if (mode === "closed") return back("closed");
      if (mode === "invite") return go(ctx, `/join?error=invite&email=${encodeURIComponent(email)}`);
      const id = "u_" + randomUUID(), name = String(t.name || [t.given_name, t.family_name].filter(Boolean).join(" ") || email.split("@")[0]).slice(0, 80);
      db.run("INSERT INTO users (id, email, name, password_hash, role, plan, created_at) VALUES (?,?,?,?, 'learner', 'free', ?)", id, email, name, await hashPassword(randomBytes(24).toString("hex")), now());
      user = { id };
    }
    startSession(ctx.res, ctx.req, user.id, p);
    void join;
    go(ctx, safeNext(next));
  });

  /* administrators */
  const admin = (ctx) => { const u = requireUser(ctx); if (u.role !== "admin") throw new HttpError(403, "Administrators only."); return u; };
  router.get("/api/admin/oauth", (ctx) => { admin(ctx); const c = cfg(); return { providers: Object.entries(PROVIDERS).map(([id, P]) => ({ id, label: P.label, enabled: !!c[id]?.enabled, clientId: c[id]?.clientId || "", secretSet: !!c[id]?.clientSecret, redirectUri: redirectUri(ctx.req, id) })) }; });
  router.put("/api/admin/oauth/:p", async (ctx) => {
    admin(ctx); const p = ctx.params.p; if (!PROVIDERS[p]) throw new HttpError(404, "Unknown provider.");
    const b = await readJson(ctx.req), c = cfg(), cur = c[p] || {};
    const next = { enabled: typeof b.enabled === "boolean" ? b.enabled : !!cur.enabled, clientId: typeof b.clientId === "string" ? b.clientId.trim().slice(0, 300) : cur.clientId || "", clientSecret: typeof b.clientSecret === "string" && b.clientSecret.trim() ? b.clientSecret.trim().slice(0, 500) : cur.clientSecret || "" };
    if (next.enabled && (!next.clientId || !next.clientSecret)) throw new HttpError(400, "Add the client ID and secret before switching it on.");
    putSetting("oauth", { ...c, [p]: next });
    return { ok: true, enabled: next.enabled, secretSet: !!next.clientSecret };
  });
}
