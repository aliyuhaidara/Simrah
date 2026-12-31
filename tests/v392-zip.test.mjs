import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { zipToText, isZip } from "../public/js/docs/zipChat.js";

function zip(files) {
  const local = [], central = []; let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const n = Buffer.from(name), raw = Buffer.from(body), data = deflateRawSync(raw), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(data.length, 18); l.writeUInt32LE(raw.length, 22); l.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    local.push(l, n, data); central.push(c, n); at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return new File([Buffer.concat([...local, dir, end])], "p.zip", { type: "application/zip" });
}

test("a zip is listed and read, without keys or junk", async () => {
  const f = zip({ "src/app.js": "const a = 1;", ".env": "PASSWORD=hunter2", "node_modules/x/i.js": "junk" });
  assert.ok(isZip(f));
  const text = await zipToText(f, async () => ({ text: "" }));
  assert.match(text, /src\/app\.js/);
  assert.match(text, /const a = 1;/);
  assert.doesNotMatch(text, /hunter2|junk/);
  await assert.rejects(zipToText(new File(["nope"], "bad.zip"), null), /damaged/);
});
