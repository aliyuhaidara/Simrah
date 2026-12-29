import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fromPhone } from "../public/js/fileInbox.js";

test("files sent from another Android app are put back together and handed to Simrah once", async () => {
  const body = Buffer.from("%PDF-1.4 hello from another app"), pieces = [body.subarray(0, 10), body.subarray(10)].map((b) => b.toString("base64"));
  let done = 0;
  const app = { sharedList: () => JSON.stringify([{ name: "a.pdf", type: "application/pdf", size: body.length }, { name: "gone.mp4", type: "video/mp4", size: 5 }]),
    sharedRead: (n) => (n ? null : pieces.shift() ?? ""), sharedDone: () => done++ };
  const got = await fromPhone(app);
  assert.equal(got.length, 1); assert.equal(got[0].file.name, "a.pdf"); assert.equal(got[0].file.type, "application/pdf");
  assert.equal(await got[0].file.text(), body.toString()); assert.equal(done, 1);
  assert.deepEqual(await fromPhone({}), []);
});

test("the Android app offers itself for documents, PDFs, pictures and videos", () => {
  const xml = readFileSync(new URL("../mobile/android/app/src/main/AndroidManifest.xml", import.meta.url), "utf8");
  for (const want of ["action.VIEW", "action.SEND_MULTIPLE", "application/pdf", "wordprocessingml", "image/*", "video/*"]) assert.ok(xml.includes(want), want);
});
