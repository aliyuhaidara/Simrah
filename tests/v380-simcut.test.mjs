import test from "node:test";
import assert from "node:assert/strict";
import { READY, slots } from "../public/js/cut/auto.js";
import { fromLink } from "../public/js/cut/link.js";

test("v3.8: the new ready-made videos are complete", () => {
  for (const id of ["opening", "hiring", "menu", "savings", "fraud", "birthday", "condolence", "ramadan", "admission", "tips"]) {
    const T = READY[id]; assert.ok(T, id); assert.equal(slots(id), 3);
    const shown = new Set(T.s.flatMap((s) => (s.t || []).map((t) => t[0])));
    for (const k of Object.keys(T.w)) assert.ok(shown.has(k), `${id}: ${k} is written but never shown`);
  }
});
test("v3.8: import from a link takes media only, over https", async () => {
  const reply = (type, body = "x", ok = true) => async () => ({ ok, status: ok ? 200 : 404, headers: new Headers({ "content-type": type }), blob: async () => new Blob([body], { type }) });
  assert.equal((await fromLink("https://example.org/a/photo", reply("image/png"))).name, "photo.png");
  await assert.rejects(fromLink("http://example.org/a.mp4", reply("video/mp4")), /https/);
  await assert.rejects(fromLink("https://example.org/page", reply("text/html")), /web page/);
  await assert.rejects(fromLink("https://example.org/a.mp4", async () => { throw new TypeError("cors"); }), /does not let other apps/);
});
