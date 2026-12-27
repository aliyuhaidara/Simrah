// v3.6 The stronger sign-in: phone number or user ID, tries left, a code by email, two steps, fingerprint or face, the list of
// devices, a note about a new device, and Google sign-in keeping the session it opens.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer as createTcp } from "node:net";
import { createServer as createHttp } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "v360signin-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "", NODE_ENV: "test" });

// A fake SMTP server that records messages.
const mails = [];
const smtp = createTcp((sock) => {
  let data = false, body = "", buf = "";
  sock.write("220 test ESMTP\r\n");
  sock.on("data", (d) => {
    buf += d.toString();
    let i;
    while ((i = buf.indexOf("\r\n")) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (data) {
        if (line === ".") { data = false; mails.push(body); body = ""; sock.write("250 queued\r\n"); } else body += line + "\r\n";
        continue;
      }
      if (/^EHLO/i.test(line)) sock.write("250-test\r\n250 AUTH PLAIN LOGIN\r\n");
      else if (/^AUTH PLAIN/i.test(line)) sock.write("235 ok\r\n");
      else if (/^(MAIL|RCPT)/i.test(line)) sock.write("250 ok\r\n");
      else if (/^DATA/i.test(line)) { data = true; sock.write("354 go\r\n"); }
      else if (/^QUIT/i.test(line)) { sock.write("221 bye\r\n"); sock.end(); }
      else sock.write("500 ?\r\n");
    }
  });
});
await new Promise((r) => smtp.listen(0, "127.0.0.1", r));
Object.assign(process.env, { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.address().port), SMTP_SECURE: "none", SMTP_USER: "simrah@example.com", SMTP_PASS: "x", MAIL_FROM: "Simrah <simrah@example.com>" });



const { handle } = await import("../src/app.js");
const { openDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const { putSetting } = await import("../src/settings.js");
const { cbor } = await import("../src/passkeys.js");
let server, base;
before(async () => { openDatabase(); server = createHttp(handle); await new Promise((r) => server.listen(0, "localhost", r)); base = `http://localhost:${server.address().port}`; });
after(() => { server.close(); smtp.close(); rmSync(dataDir, { recursive: true, force: true }); });

const PHONE = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36", PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36 Edg/130.0";
/** A browser: it keeps its cookies like a real one. */
function client(ua = PHONE) {
  const jar = new Map(), c = { jar, last: [] };
  c.call = async (method, path, body, opts = {}) => {
    const res = await fetch(base + path, { method, redirect: "manual", headers: { origin: base, "user-agent": ua, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, ...opts });
    c.last = res.headers.getSetCookie();
    for (const s of c.last) { const [kv] = s.split(";"), i = kv.indexOf("="); if (/Max-Age=0/.test(s)) jar.delete(kv.slice(0, i)); else jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    return { status: res.status, data: res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text(), location: res.headers.get("location") };
  };
  return c;
}
let nth = 0;
async function person(ua) {
  db.run("DELETE FROM auth_attempts"); nth++;
  const c = client(ua), email = `ada${nth}@example.com`, phone = `080312345${String(nth).padStart(2, "0")}`;
  const r = await c.call("POST", "/api/auth/signup", { email, name: "Ada Test", password: "studyhard123", confirm: "studyhard123", phone, invite: createInvite({}) }); assert.equal(r.status, 200, JSON.stringify(r.data));
  return { c, email, phone, id: db.get("SELECT id FROM users WHERE email=?", email).id };
}
const mailTo = async (email, word, from = 0) => { for (let i = 0; i < 60; i++) { const m = mails.slice(from).filter((x) => x.includes(email)).map((x) => x + Buffer.from((/base64\r\n\r\n([A-Za-z0-9+/=\r\n]+)/.exec(x)?.[1] || "").replace(/\s/g, ""), "base64").toString("utf8")).find((x) => word.test(x)); if (m) return m; await new Promise((r) => setTimeout(r, 25)); } return ""; };
const codeIn = async (email, from) => /Subject: (\d{6}) is your/.exec(await mailTo(email, /Subject: \d{6} is your/, from))?.[1];

test("the password works with the email, the phone number however it is written, or the user ID", async () => {
  const p = await person(), no = db.get("SELECT member_no FROM users WHERE id=?", p.id).member_no;
  for (const who of [p.email.toUpperCase(), p.phone, `+234 ${p.phone.slice(1)}`, `SIM-${String(no).padStart(5, "0")}`]) assert.equal((await client().call("POST", "/api/auth/login", { who, password: "studyhard123" })).status, 200, who);
  assert.equal((await client().call("POST", "/api/auth/login", { email: p.email, password: "studyhard123" })).status, 200, "an older copy of the app still signs in");
});
test("a wrong password says how many tries are left, then how long to wait, for a real account and an unknown one alike", async () => {
  const p = await person(); db.run("DELETE FROM auth_attempts");
  for (const who of [p.email, "nobody@example.com"]) {
    const left = []; for (let i = 0; i < 5; i++) { const r = await client().call("POST", "/api/auth/login", { who, password: "wrong" + i }); assert.equal(r.status, 400); left.push(r.data.left); }
    assert.deepEqual(left, [4, 3, 2, 1, 0]); const r = await client().call("POST", "/api/auth/login", { who, password: "studyhard123" }); assert.equal(r.status, 429); assert.ok(r.data.wait > 800 && r.data.wait <= 900); assert.match(r.data.error, /15 minutes/);
  }
});
test("a code by email signs in once, wrong codes run out, and nobody learns who has an account", async () => {
  const p = await person(), from = mails.length, c = client();
  const a = await c.call("POST", "/api/auth/code", { who: p.phone }); assert.equal(a.status, 200); const code = await codeIn(p.email, from); assert.match(code, /^\d{6}$/);
  const wrong = code === "000000" ? "111111" : "000000", w = await c.call("POST", "/api/auth/code/finish", { ticket: a.data.ticket, code: wrong }); assert.equal(w.status, 400); assert.equal(w.data.left, 4);
  assert.equal((await c.call("POST", "/api/auth/code/finish", { ticket: a.data.ticket, code: `${code.slice(0, 3)} ${code.slice(3)}` })).status, 200); assert.equal((await c.call("GET", "/api/me")).data.email, p.email);
  assert.equal((await client().call("POST", "/api/auth/code/finish", { ticket: a.data.ticket, code })).status, 410, "used once");
  const none = await client().call("POST", "/api/auth/code", { who: "nobody2@example.com" }); assert.deepEqual(Object.keys(none.data), Object.keys(a.data)); assert.equal((await client().call("POST", "/api/auth/code/finish", { ticket: none.data.ticket, code: "123456" })).data.left, 4);
  for (let i = 0; i < 4; i++) await client().call("POST", "/api/auth/code/finish", { ticket: none.data.ticket, code: "123456" }); assert.equal((await client().call("POST", "/api/auth/code/finish", { ticket: none.data.ticket, code: "123456" })).status, 429);
});
test("two steps: the password alone is not enough, a backup code works once, and a remembered device is not asked again", async () => {
  const p = await person(); let from = mails.length;
  const s = await p.c.call("POST", "/api/me/twostep/start", {}), on = await p.c.call("POST", "/api/me/twostep", { ticket: s.data.ticket, code: await codeIn(p.email, from) }); assert.equal(on.status, 200, JSON.stringify(on.data)); assert.equal(on.data.codes.length, 8);
  from = mails.length; const pc = client(PC), a = await pc.call("POST", "/api/auth/login", { who: p.email, password: "studyhard123" }); assert.equal(a.data.step, "code"); assert.equal(pc.jar.has("sl_session"), false, "not signed in yet"); assert.doesNotMatch(a.data.email, new RegExp(p.email.split("@")[0]));
  assert.equal((await pc.call("POST", "/api/auth/code/finish", { ticket: a.data.ticket, code: await codeIn(p.email, from), trust: true })).status, 200); assert.equal((await pc.call("GET", "/api/me")).status, 200);
  await pc.call("POST", "/api/auth/logout", {}); assert.equal((await pc.call("POST", "/api/auth/login", { who: p.email, password: "studyhard123" })).data.step, undefined, "remembered for 30 days");
  const other = client(), b = await other.call("POST", "/api/auth/login", { who: p.email, password: "studyhard123" }); assert.equal((await other.call("POST", "/api/auth/code/finish", { ticket: b.data.ticket, code: on.data.codes[0].toLowerCase() })).status, 200);
  const third = client(), d = await third.call("POST", "/api/auth/login", { who: p.email, password: "studyhard123" }); assert.equal((await third.call("POST", "/api/auth/code/finish", { ticket: d.data.ticket, code: on.data.codes[0] })).status, 400, "a backup code works once");
  from = mails.length; const only = client(), e = await only.call("POST", "/api/auth/code", { who: p.email }), r = await only.call("POST", "/api/auth/code/finish", { ticket: e.data.ticket, code: await codeIn(p.email, from) }); assert.equal(r.status, 409); assert.equal(r.data.password, true);
  assert.equal((await p.c.call("POST", "/api/me/twostep/off", { password: "nope" })).status, 400); assert.equal((await p.c.call("POST", "/api/me/twostep/off", { password: "studyhard123" })).data.twoStep.on, false);
});
test("the list of devices shows where the account is open, and closes any of them", async () => {
  const p = await person(), from = mails.length, pc = client(PC); await pc.call("POST", "/api/auth/login", { who: p.email, password: "studyhard123", keep: false });
  assert.doesNotMatch(pc.last.find((x) => x.startsWith("sl_session")), /Max-Age/, "not kept: it ends with the browser"); assert.match(await mailTo(p.email, /new device/i, from), /Edge on Windows computer/);
  let d = (await p.c.call("GET", "/api/me/signin")).data; assert.deepEqual(d.devices.map((x) => [x.device, x.kind, x.current]), [["Chrome on Android phone", "phone", true], ["Edge on Windows computer", "computer", false]]);
  await p.c.call("DELETE", `/api/me/sessions/${d.devices[1].id}`); assert.equal((await pc.call("GET", "/api/me")).status, 401); assert.equal((await p.c.call("GET", "/api/me")).status, 200);
  const quiet = mails.length; await pc.call("POST", "/api/auth/login", { who: p.email, password: "studyhard123" }); assert.equal((await p.c.call("GET", "/api/me/signin")).data.devices.length, 2, "one line for each device"); await new Promise((r) => setTimeout(r, 120)); assert.equal(mails.slice(quiet).filter((m) => m.includes(p.email) && /new device/i.test(m)).length, 0, "a device already seen is not news");
  const ch = await p.c.call("POST", "/api/me/password", { current: "studyhard123", next: "studyharder123", confirm: "studyharder123" }); assert.equal(ch.data.ended, 1); assert.equal((await pc.call("GET", "/api/me")).status, 401, "a new password signs the others out"); assert.equal((await p.c.call("GET", "/api/me")).status, 200);
});

/* ---------- a pretend fingerprint reader ---------- */
const enc = (v) => { const head = (k, n) => (n < 24 ? Buffer.from([(k << 5) | n]) : n < 256 ? Buffer.from([(k << 5) | 24, n]) : Buffer.from([(k << 5) | 25, n >> 8, n & 255]));
  if (typeof v === "number") return v >= 0 ? head(0, v) : head(1, -1 - v); if (Buffer.isBuffer(v)) return Buffer.concat([head(2, v.length), v]); if (typeof v === "string") return Buffer.concat([head(3, Buffer.byteLength(v)), Buffer.from(v)]);
  return Buffer.concat([head(5, v.size), ...[...v].flatMap(([k, x]) => [enc(k), enc(x)])]); };
const sha = (b) => createHash("sha256").update(b).digest(), b64 = (b) => Buffer.from(b).toString("base64url");
function reader() {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" }), jwk = publicKey.export({ format: "jwk" }), id = randomBytes(32); let n = 0;
  const auth = (flags, extra = Buffer.alloc(0)) => { const c = Buffer.alloc(4); c.writeUInt32BE(++n); return Buffer.concat([sha("localhost"), Buffer.from([flags]), c, extra]); };
  const client = (type, challenge, origin = base) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  return {
    add: (challenge, flags = 0x45) => { const key = enc(new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x, "base64url")], [-3, Buffer.from(jwk.y, "base64url")]])), a = auth(flags, Buffer.concat([Buffer.alloc(16), Buffer.from([0, 32]), id, key]));
      return { clientDataJSON: b64(client("webauthn.create", challenge)), attestationObject: b64(enc(new Map([["fmt", "none"], ["attStmt", new Map()], ["authData", a]]))), label: "My phone", transports: ["internal"] }; },
    use: (challenge, { origin, flags = 5, back = 0 } = {}) => { n -= back; const cd = client("webauthn.get", challenge, origin), a = auth(flags); return { id: b64(id), clientDataJSON: b64(cd), authenticatorData: b64(a), signature: b64(sign("sha256", Buffer.concat([a, sha(cd)]), privateKey)) }; },
  };
}
test("fingerprint or face: added once, then it opens the account with nothing typed; copies, other sites and old questions are refused", async () => {
  const p = await person(), r = reader(), opt = (await p.c.call("POST", "/api/me/passkeys/options", {})).data; assert.equal(opt.rp.id, "localhost");
  assert.equal((await p.c.call("POST", "/api/me/passkeys", r.add(opt.challenge, 0x41))).status, 400, "the phone must check it is the person");
  const opt2 = (await p.c.call("POST", "/api/me/passkeys/options", {})).data, added = await p.c.call("POST", "/api/me/passkeys", r.add(opt2.challenge)); assert.equal(added.status, 200, JSON.stringify(added.data)); assert.equal(added.data.passkeys[0].label, "My phone");
  const c = client(), ask = async () => (await c.call("POST", "/api/auth/passkey/options", {})).data.challenge;
  const q = await ask(), answer = r.use(q); assert.equal((await c.call("POST", "/api/auth/passkey", answer)).status, 200); assert.equal((await c.call("GET", "/api/me")).data.email, p.email);
  assert.equal((await client().call("POST", "/api/auth/passkey", answer)).status, 400, "the same answer twice");
  assert.equal((await client().call("POST", "/api/auth/passkey", r.use(await ask(), { origin: "https://evil.example" }))).status, 400); assert.equal((await client().call("POST", "/api/auth/passkey", r.use(await ask(), { flags: 1 }))).status, 400);
  const bent = r.use(await ask()); bent.signature = b64(randomBytes(70)); assert.equal((await client().call("POST", "/api/auth/passkey", bent)).status, 400);
  assert.equal((await client().call("POST", "/api/auth/passkey", r.use(await ask(), { back: 5 }))).status, 400, "a copied key counts backwards"); assert.equal((await client().call("POST", "/api/auth/passkey", reader().use(await ask()))).status, 400);
  await p.c.call("DELETE", `/api/me/passkeys/${added.data.passkeys[0].id}`); assert.equal((await client().call("POST", "/api/auth/passkey", r.use(await ask()))).status, 400);
  assert.throws(() => cbor(Buffer.from([0x5a, 0xff, 0xff, 0xff, 0xff])));
});
test("an administrator chooses what is offered, and can turn off two steps for someone locked out", async () => {
  const p = await person(), adm = await person(); db.run("UPDATE users SET role='admin' WHERE id=?", adm.id);
  assert.equal((await p.c.call("PUT", "/api/admin/signin", { code: false })).status, 403); assert.deepEqual((await client().call("GET", "/api/config")).data.signin, { code: true, passkey: true });
  await adm.c.call("PUT", "/api/admin/signin", { code: false, passkey: false }); assert.deepEqual((await client().call("GET", "/api/config")).data.signin, { code: false, passkey: false }); assert.equal((await client().call("POST", "/api/auth/code", { who: p.email })).status, 400); assert.equal((await client().call("POST", "/api/auth/passkey/options", {})).status, 400);
  await adm.c.call("PUT", "/api/admin/signin", { code: true, passkey: true }); db.run("INSERT INTO signin_prefs (user_id, two_step, backup) VALUES (?,1,'[]')", p.id); assert.equal((await adm.c.call("POST", `/api/admin/users/${p.id}/twostep-off`, {})).status, 200);
  assert.equal((await client().call("POST", "/api/auth/login", { who: p.email, password: "studyhard123" })).data.step, undefined);
});
test("Google sign-in keeps the session it opens", async () => {
  putSetting("oauth", { google: { enabled: true, clientId: "cid", clientSecret: "s" } }); const p = await person(), c = client(PC), real = globalThis.fetch;
  const go = await c.call("GET", "/api/auth/google/start?next=/chat"), st = new URL(go.location).searchParams.get("state");
  globalThis.fetch = (u, o) => (String(u).startsWith("https://oauth2.googleapis.com") ? Promise.resolve(new Response(JSON.stringify({ id_token: `x.${b64(JSON.stringify({ aud: "cid", iss: "accounts.google.com", exp: Date.now() / 1000 + 600, email: p.email, email_verified: true }))}.x` }))) : real(u, o));
  try { const r = await c.call("GET", `/api/auth/google/callback?code=1&state=${st}`); assert.equal(r.status, 302); assert.equal(r.location, "/chat"); assert.equal((await c.call("GET", "/api/me")).data.email, p.email); assert.equal(c.jar.has("sl_oauth"), false); } finally { globalThis.fetch = real; }
});
