// The Android app has no passkeys in its web view, so it builds the WebAuthn answer itself (Bio.java). This builds the
// same bytes here and checks that the server accepts them.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "bio-"));
process.env.APP_ORIGIN = "https://study.haidar.com.ng";
const { openDatabase, db, now } = await import("../src/db.js");
const { addOptions, addPasskey, signinOptions, checkPasskey } = await import("../src/passkeys.js");
openDatabase();

const sha = (b) => createHash("sha256").update(b).digest(), b64 = (b) => Buffer.from(b).toString("base64url");
const req = { headers: { host: "study.haidar.com.ng", "x-forwarded-proto": "https" }, socket: {} };
const head = (flags) => { const h = Buffer.alloc(37); sha("study.haidar.com.ng").copy(h); h[32] = flags; return h; };
const client = (type, challenge) => Buffer.from(JSON.stringify({ type, challenge, origin: "https://study.haidar.com.ng" }));

test("the app's fingerprint answer is accepted when added and when signing in", () => {
  db.run("INSERT INTO users (id,email,name,password_hash,created_at) VALUES ('u1','a@example.com','A','x',?)", now());
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" }), id = randomBytes(32);
  const data = Buffer.concat([head(0x45), Buffer.alloc(16), Buffer.from([0, 32]), id,
    Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20]), Buffer.from(jwk.x, "base64url"),
    Buffer.from([0x22, 0x58, 0x20]), Buffer.from(jwk.y, "base64url")]);
  const att = Buffer.concat([Buffer.from([0xa3, 0x63]), Buffer.from("fmt"), Buffer.from([0x64]), Buffer.from("none"), Buffer.from([0x67]), Buffer.from("attStmt"), Buffer.from([0xa0, 0x68]), Buffer.from("authData"), Buffer.from([0x59, data.length >> 8, data.length & 255]), data]);
  const add = addOptions(req, { id: "u1", email: "a@example.com", name: "A" });
  addPasskey(req, { id: "u1" }, { clientDataJSON: b64(client("webauthn.create", add.challenge)), attestationObject: b64(att), transports: ["internal"], label: "Phone" });
  for (let i = 0; i < 2; i++) {
    const o = signinOptions(req), c = client("webauthn.get", o.challenge), auth = head(0x05);
    assert.equal(checkPasskey(req, { id: b64(id), clientDataJSON: b64(c), authenticatorData: b64(auth), signature: b64(sign("sha256", Buffer.concat([auth, sha(c)]), privateKey)) }), "u1");
  }
});

test("3.6.1 /android shares the app file, and the file is sent as a download when the server has it", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  assert.match(read("public/js/main.js"), /\["\/android",/);
  assert.match(read("public/sw.js"), /startsWith\("\/download\/"\)/);
  assert.match(read("src/http.js"), /"\.apk": "application\/vnd\.android\.package-archive"/);
});
