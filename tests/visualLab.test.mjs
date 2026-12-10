import test from "node:test";
import assert from "node:assert/strict";

const page = (title, extra = {}) => ({ title: `File:${title}`, imageinfo: [{ mime: "image/jpeg", width: 1600, thumburl: `https://upload.wikimedia.org/thumb/${encodeURIComponent(title)}`, descriptionurl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(title)}`, extmetadata: { LicenseShortName: { value: "CC BY-SA 4.0" }, Artist: { value: "<a href='x'>Jane Doe</a>" }, ImageDescription: { value: "A cutaway diagram of a pickup truck" }, LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0" } }, ...extra }] });

test("commonsImages returns relevant, credited, https-only images and caches", async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return { ok: true, json: async () => ({ query: { pages: [
    page("Pickup truck cutaway diagram.jpg"),
    page("Unrelated sunset.jpg", { extmetadata: { LicenseShortName: { value: "CC0" }, ImageDescription: { value: "A sunset" } } }),
    { title: "File:Tiny pickup truck.jpg", imageinfo: [{ mime: "image/jpeg", width: 120, thumburl: "https://upload.wikimedia.org/x", descriptionurl: "https://commons.wikimedia.org/wiki/File:x", extmetadata: { LicenseShortName: { value: "CC0" } } }] },
    { title: "File:Pickup truck evil.jpg", imageinfo: [{ mime: "image/jpeg", width: 900, thumburl: "http://evil.example/x.jpg", descriptionurl: "https://commons.wikimedia.org/wiki/File:y", extmetadata: { LicenseShortName: { value: "CC0" } } }] },
  ] } }) }; };
  const { commonsImages } = await import("../src/visualLab.js");
  const out = await commonsImages(["pickup truck cutaway diagram"], 6);
  assert.equal(out.length, 1, "only the relevant, large, https image remains");
  assert.match(out[0].attribution, /Jane Doe · CC BY-SA 4.0 · Wikimedia Commons/);
  assert.ok(out[0].imageUrl.startsWith("https://upload.wikimedia.org/"));
  assert.equal(out[0].licenseUrl, "https://creativecommons.org/licenses/by-sa/4.0");
  const again = await commonsImages(["pickup truck cutaway diagram"], 6);
  assert.deepEqual(again, out); assert.equal(calls, 1, "second call is served from the cache");
});

test("commonsImages fails soft when Commons is unreachable", async () => {
  globalThis.fetch = async () => { throw new Error("offline"); };
  const { commonsImages } = await import("../src/visualLab.js");
  assert.deepEqual(await commonsImages(["something never searched before xyz"]), []);
});

import { parseVideoUrl } from "../src/lessonVideos.js";
test("admin lesson videos accept only safe links", () => {
  assert.equal(parseVideoUrl("https://youtu.be/dQw4w9WgXcQ").embed, "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(parseVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ").kind, "youtube");
  assert.equal(parseVideoUrl("https://vimeo.com/123456789").embed, "https://player.vimeo.com/video/123456789");
  assert.equal(parseVideoUrl("https://cdn.example.com/a/heart.mp4").kind, "file");
  assert.equal(parseVideoUrl("http://youtu.be/dQw4w9WgXcQ"), null);
  assert.equal(parseVideoUrl("https://evil.example.com/page.html"), null);
  assert.equal(parseVideoUrl("javascript:alert(1)"), null);
});

import { findVideo } from "../src/aiVideo.js";
test("findVideo reads inline and uri videos from an Interactions response", () => {
  assert.deepEqual(findVideo({ steps: [{ type: "model_output", content: [{ type: "video", mime_type: "video/mp4", data: "QUJD" }] }] }), { data: "QUJD", uri: undefined });
  assert.equal(findVideo({ steps: [{ content: [{ type: "video", uri: "https://x/v1beta/files/abc123" }] }] }).uri, "https://x/v1beta/files/abc123");
  assert.equal(findVideo({ steps: [{ content: [{ type: "text", text: "hi" }] }] }), null);
});

import { emergencyReasons } from "../src/routes/healthDesk.js";
test("health desk spots emergencies without the AI and stays quiet on ordinary questions", () => {
  assert.ok(emergencyReasons("I have chest pain and can't breathe").length >= 2);
  assert.deepEqual(emergencyReasons("my 3 week old baby has a fever"), ["a sick baby"]);
  assert.deepEqual(emergencyReasons("she took too many tablets"), ["overdose or poisoning"]);
  assert.deepEqual(emergencyReasons("I want to kill myself"), ["thoughts of self-harm"]);
  assert.deepEqual(emergencyReasons("I have had a mild headache since morning"), []);
});
