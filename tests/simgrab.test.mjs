import test from "node:test";
import assert from "node:assert/strict";
import { cleanHeaders, isBlocked, targetUrl } from "../src/routes/simgrab.js";

test("SIMGRAB accepts standard public HTTP and HTTPS targets", () => {
  assert.equal(targetUrl("https://example.com/path?q=1").hostname, "example.com");
  assert.equal(targetUrl("http://example.com/resource").protocol, "http:");
});

test("SIMGRAB rejects non-web schemes and embedded credentials", () => {
  assert.throws(() => targetUrl("file:///etc/passwd"), /HTTP\(S\)/);
  assert.throws(() => targetUrl("https://user:pass@example.com/"), /credentials/);
});

test("SIMGRAB restricts outbound ports to standard web ports", () => {
  assert.throws(() => targetUrl("https://example.com:8443/file"), /standard HTTP and HTTPS ports/);
});

test("SIMGRAB rejects local, private, link-local and reserved IPv4 ranges", () => {
  for (const ip of ["0.0.0.0","10.2.3.4","100.64.0.1","127.0.0.1","169.254.1.1","172.16.0.1","192.168.1.1","198.18.0.1","203.0.113.4","224.0.0.1"]) {
    assert.equal(isBlocked(ip,4), true, ip);
  }
  assert.equal(isBlocked("8.8.8.8",4), false);
});

test("SIMGRAB rejects local and special IPv6 ranges", () => {
  for (const ip of ["::","::1","fc00::1","fe80::1","ff02::1","2001:db8::1","2002::1","::ffff:127.0.0.1"]) {
    assert.equal(isBlocked(ip,6), true, ip);
  }
  assert.equal(isBlocked("2606:4700:4700::1111",6), false);
});

test("SIMGRAB gateway permits research headers but never forwards credentials", () => {
  assert.deepEqual(cleanHeaders({ Accept: "*/*", Range: "bytes=0-10", "If-Range": '"etag"' }), { Accept: "*/*", Range: "bytes=0-10", "If-Range": '"etag"' });
  assert.throws(() => cleanHeaders({ Authorization: "Bearer secret" }), /not allowed/);
  assert.throws(() => cleanHeaders({ Cookie: "session=secret" }), /not allowed/);
  assert.throws(() => cleanHeaders({ Host: "127.0.0.1" }), /not allowed/);
});

test("public addresses are reachable and private ones are not, in both families", () => {
  for (const [a, f] of [["8.8.8.8", 4], ["93.184.216.34", 4], ["2606:4700:4700::1111", 6]]) assert.equal(isBlocked(a, f), false, a);
  for (const [a, f] of [["127.0.0.1", 4], ["10.1.1.1", 4], ["169.254.169.254", 4], ["::1", 6], ["::7f00:1", 6], ["::ffff:127.0.0.1", 6], ["64:ff9b:1::a00:1", 6]]) assert.equal(isBlocked(a, f), true, a);
});

test("every SIMGRAB screen file parses", async () => {
  const { spawnSync } = await import("node:child_process"), { readFileSync } = await import("node:fs");
  for (const f of ["public/js/views/simgrab.js", "public/js/views/adminResearch.js", "public/js/views/researchShell.js", "public/js/cut/sources.js", "public/js/cut/panels.js"]) {
    const r = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: readFileSync(new URL(`../${f}`, import.meta.url)) });
    assert.equal(r.status, 0, `${f}: ${r.stderr}`);
  }
});
