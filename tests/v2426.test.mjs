// v2.42.6: Simrah's on-phone engines: maths (math.js), dates (chrono-node), search (MiniSearch), Word (mammoth.js),
// photos (MediaPipe), and the text reader (Tesseract.js) on learning material uploads.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vm from "node:vm";
import { gunzipSync, brotliDecompressSync } from "node:zlib";

const root = new URL("..", import.meta.url).pathname;
const pub = (p) => join(root, "public", p);

// math.js is a classic browser script: run it in this realm so its objects are ordinary ones.
vm.runInThisContext(readFileSync(pub("vendor/mathjs/math.min.js"), "utf8"));
const M = await import("../public/js/chat/mathsolve.js");
const W = await import("../public/js/chat/when.js");
const chrono = await import("../public/vendor/chrono/chrono.min.mjs");
const S = await import("../public/js/search/phoneSearch.js");
const MiniSearch = (await import("../public/vendor/minisearch/minisearch.mjs")).default;
const { pickWriterHtml, textOf } = await import("../public/js/docs/word.js");
const { route } = await import("../public/js/chat/intents.js");

test("vendored engines are here with their licences", () => {
  for (const f of ["vendor/mathjs/math.min.js", "vendor/mathjs/LICENSE.txt", "vendor/minisearch/minisearch.mjs", "vendor/minisearch/LICENSE.txt", "vendor/chrono/chrono.min.mjs", "vendor/chrono/LICENSE.txt",
    "vendor/mammoth/mammoth.browser.min.js", "vendor/mammoth/LICENSE.txt", "vendor/mediapipe/vision_bundle.mjs", "vendor/mediapipe/wasm/vision_wasm_internal.js", "vendor/mediapipe/wasm/vision_wasm_internal.wasm",
    "vendor/mediapipe/models/blaze_face_short_range.tflite", "vendor/mediapipe/models/selfie_segmenter.tflite", "vendor/mediapipe/LICENSE.txt", "vendor/mediapipe/NOTICE.txt"]) assert.ok(existsSync(pub(f)), f);
  assert.match(readFileSync(pub("vendor/mathjs/LICENSE.txt"), "utf8"), /Apache License/);
  assert.match(readFileSync(pub("vendor/mammoth/LICENSE.txt"), "utf8"), /BSD|Redistribution/);
  assert.match(readFileSync(pub("vendor/minisearch/LICENSE.txt"), "utf8"), /MIT|Permission is hereby granted/);
  assert.match(readFileSync(pub("vendor/chrono/LICENSE.txt"), "utf8"), /MIT|Permission is hereby granted/);
  // no source-map comments pointing at files that aren't shipped
  for (const f of ["vendor/minisearch/minisearch.mjs", "vendor/mediapipe/vision_bundle.mjs", "vendor/mathjs/math.min.js"]) assert.doesNotMatch(readFileSync(pub(f), "utf8"), /sourceMappingURL/);
});

test("maths engine: equations, systems, calculus, statistics, units, matrices", () => {
  const ans = (q) => M.work(globalThis.math, q)?.md.split("\n")[0];
  assert.equal(ans("solve 2x + 3 = 11"), "**x = 4**");
  assert.equal(ans("x^2 - 5x + 6 = 0"), "**x = 2 or x = 3**");
  assert.equal(ans("x^2 + 1 = 0"), "**x = i or x = −i**");
  assert.equal(ans("x^3 - 6x^2 + 11x - 6 = 0"), "**x = 1 or x = 2 or x = 3**");
  assert.equal(ans("solve x+y=10, x-y=2"), "**x = 6, y = 4**");
  assert.equal(ans("differentiate x^2 sin(x)"), "**d/dx of x² sin(x) = 2x·sin(x) + x²·cos(x)**");
  assert.equal(ans("simplify (x+1)^2 - x^2"), "**(x+1)² - x² = 2x + 1**");
  assert.equal(ans("mean of 3, 5, 7, 9"), "Mean = **6**");
  assert.equal(ans("60 km/h to m/s"), "**60 km/h = 16.666667 m/s**");
  assert.equal(ans("determinant of [[1,2],[3,4]]"), "**Determinant = -2**");
  assert.equal(ans("sin 30°"), "**sin(30 deg) = 0.5**");
  assert.equal(ans("10C3"), "**10C3 = 120**");
  assert.equal(ans("hcf of 12, 18 and 30"), "**HCF of 12, 18, 30 = 6**");
  assert.match(M.work(globalThis.math, "solve 2x + 3 = 11").md, /Check: putting x = 4 back in, both sides equal 11/);
});

test("maths engine leaves ordinary questions to Simrah", () => {
  for (const q of ["what is the capital of France", "how are you", "explain photosynthesis", "write a letter to my landlord", "find invoice in my documents", "2 + 2"]) assert.equal(M.looksMath(q), false, q);
});

test("dates: reminders become calendar files; date questions are answered", async () => {
  const now = new Date(2026, 11, 3, 9, 0); // Thursday 3 December 2026, 9am
  const r = await W.whenAnswer("remind me to submit the assignment next Friday at 4pm", now, chrono);
  assert.equal(r.kind, "remind");
  assert.equal(r.title, "Submit the assignment");
  assert.equal(r.start.getDate(), 11); assert.equal(r.start.getHours(), 16);
  assert.equal(r.file, "submit-the-assignment.ics");
  assert.match(r.ics, /BEGIN:VCALENDAR[\s\S]*SUMMARY:Submit the assignment[\s\S]*TRIGGER:-PT10M[\s\S]*END:VCALENDAR\r\n$/);
  const allDay = await W.whenAnswer("remind me to call Musa tomorrow", now, chrono);
  assert.equal(allDay.allDay, true); assert.match(allDay.ics, /DTSTART;VALUE=DATE:20261204/);
  assert.match((await W.whenAnswer("how many days until 25 December", now, chrono)).md, /^\*\*22 days\*\*/);
  assert.match((await W.whenAnswer("what date is it in 3 weeks", now, chrono)).md, /Thursday, 24 December 2026/);
  assert.equal(await W.whenAnswer("tell me about Friday", now, chrono), null);
  assert.match(W.icsFor({ title: "A; b, c", start: now }), /SUMMARY:A\\; b\\, c/);
});

test("search my phone: courses, docs, office files and chats, with typos forgiven", () => {
  const entries = S.entriesFrom({
    bundles: [{ packId: "p1", pack: { title: "Biology 101" }, topics: { t1: { id: "t1", title: "Photosynthesis", summary: "How plants make food from light", keyPoints: ["Chlorophyll absorbs light"] } }, sources: {}, cards: [{ id: "c1", front: "What is osmosis?", back: "Water moving across a membrane" }] }],
    docs: [{ id: "d1", title: "Tenancy agreement", pages: [{ text: "The tenant shall pay rent of 450,000 naira yearly" }], updated: 5 }],
    office: [{ id: "o1", kind: "sheet", title: "Budget", data: { sheets: [{ cells: { A1: "Rent", B1: "450000" } }] } }, { id: "o2", kind: "write", title: "Letter", data: { html: "<p>Dear <b>landlord</b></p>" } }],
    chats: [{ id: "h1", title: "Chat about mitochondria", messages: [{ content: "The mitochondria is the powerhouse of the cell" }] }],
  });
  assert.equal(entries.length, 6);
  const ms = S.buildIndex(MiniSearch, entries);
  const top = (q) => S.searchIndex(ms, q)[0];
  assert.equal(top("photosinthesis").href, "/topic/t1/learn"); // a typo
  assert.equal(top("osmosis").kind, "card");
  assert.equal(top("tenant rent").href, "/docs/d1");
  assert.equal(top("landlord").href, "/docs/write?f=o2");
  assert.equal(top("powerhouse").href, "/chat/h1");
  assert.ok(S.searchIndex(ms, "rent").length >= 2);
  assert.match(S.snippet("a long text about the tenant and the rent", ["rent"]), /rent/);
  assert.deepEqual(S.searchIndex(ms, "   "), []);
});

test("chat opens the phone search for 'search my notes for …'", () => {
  assert.deepEqual(route("search my notes for photosynthesis", {}).path, "/find?q=photosynthesis");
  assert.deepEqual(route("find invoice in my documents", {}).path, "/find?q=invoice");
  assert.equal(route("find the area of a circle", {})?.id === "find", false);
});

test("Writer keeps its own Word reading unless mammoth found clearly more", () => {
  assert.equal(pickWriterHtml("<p>Hello world</p>", "<p>Hello world</p>"), "<p>Hello world</p>");
  const more = "<p>Hello world</p><p>" + "Text from a text box that the first reader missed. ".repeat(5) + "</p>";
  assert.equal(pickWriterHtml("<p>Hello world</p>", more), more);
  assert.equal(pickWriterHtml("", "<p>x</p>"), "<p>x</p>");
  assert.equal(pickWriterHtml("<p>x</p>", ""), "<p>x</p>");
  assert.equal(textOf("<p>a&amp;b</p><p>c</p>"), "a b c");
});

test("every relative import in the new modules points at a real file", () => {
  const files = ["js/uploadRead.js", "js/search/phoneSearch.js", "js/docs/vision.js", "js/docs/word.js", "js/chat/when.js", "js/chat/mathsolve.js", "js/views/find.js", "js/docs/ocr.js", "js/chat/imageops.js", "js/views/upload.js", "js/views/past.js", "js/docs/reader.js", "js/docs/office.js", "js/research/fileText.js", "js/views/solve.js", "js/views/chat.js", "js/docs/imagetools.js"];
  for (const f of files) {
    const src = readFileSync(pub(f), "utf8");
    for (const m of src.matchAll(/(?:import\(|from )\s*"((?:\.\.?|)\/[^"]+)"/g)) {
      const spec = m[1];
      const target = spec.startsWith("/") ? pub(spec.slice(1)) : join(pub(f), "..", spec);
      assert.ok(existsSync(target), `${f} imports ${spec}, which isn't there`);
    }
  }
});

test("the app wires the engines in", () => {
  const read = (p) => readFileSync(pub(p), "utf8");
  assert.match(read("js/views/chat.js"), /chat\/mathsolve\.js[\s\S]*solveMath/);
  assert.match(read("js/views/chat.js"), /chat\/when\.js[\s\S]*text\/calendar/);
  assert.match(read("js/views/solve.js"), /solve-local/);
  assert.match(read("js/main.js"), /\["\/find", \(\) => import\("\.\/views\/find\.js"\)/);
  assert.match(read("js/docs/reader.js"), /wordMd\(buf\)/);
  assert.match(read("js/docs/office.js"), /pickWriterHtml/);
  assert.match(read("js/research/fileText.js"), /wordText\(file\)/);
  assert.match(read("js/chat/imageops.js"), /findFace[\s\S]*cutPerson/);
  assert.match(read("js/docs/imagetools.js"), /personMask[\s\S]*applyMask/);
  // learning material: photos and scans read on the phone before upload (courses and past papers)
  assert.match(read("js/views/upload.js"), /readFirst\(r\.file/);
  assert.match(read("js/views/past.js"), /readFirst\(f,/);
  assert.match(read("js/uploadRead.js"), /readFileOnPhone/);
  assert.match(read("js/docs/ocr.js"), /export async function readFileOnPhone/);
  // the small engines are kept for offline; the big ones are never re-checked
  assert.match(read("js/offline.js"), /TOOL_LIBS = \[[^\]]*mathjs[^\]]*chrono[^\]]*minisearch[^\]]*mammoth/);
  assert.match(read("sw.js"), /\(tesseract\|mediapipe(\|[a-z]+)*\)/);
});

/* ---- the server: the photo engine's files ---- */
const dataDir = mkdtempSync(join(tmpdir(), "studyloop-v2426-"));
Object.assign(process.env, { DATA_DIR: dataDir, PORT: "0", HOST: "127.0.0.1" });
let server, base;
before(async () => {
  const { createServer } = await import("node:http");
  const { handle } = await import("../src/app.js");
  const { openDatabase } = await import("../src/db.js");
  openDatabase();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server?.close(); rmSync(dataDir, { recursive: true, force: true }); });

test("WebAssembly is served as application/wasm, compressed; models as binary", async () => {
  const { request } = await import("node:http");
  const get = (path, enc) => new Promise((ok, no) => { request(base + path, { headers: enc ? { "accept-encoding": enc } : {} }, (res) => { const c = []; res.on("data", (d) => c.push(d)); res.on("end", () => ok({ res, body: Buffer.concat(c) })); }).on("error", no).end(); });
  const wasm = await get("/vendor/mediapipe/wasm/vision_wasm_internal.wasm", "br, gzip");
  assert.equal(wasm.res.statusCode, 200);
  assert.equal(wasm.res.headers["content-type"], "application/wasm");
  assert.equal(wasm.res.headers["content-encoding"], "br");
  const size = statSync(pub("vendor/mediapipe/wasm/vision_wasm_internal.wasm")).size;
  assert.ok(wasm.body.length < size / 3, `compressed to ${wasm.body.length}`);
  assert.equal(brotliDecompressSync(wasm.body).length, size);
  const gz = await get("/vendor/mediapipe/wasm/vision_wasm_internal.wasm", "gzip");
  assert.equal(gunzipSync(gz.body).length, size);
  const model = await get("/vendor/mediapipe/models/selfie_segmenter.tflite");
  assert.equal(model.res.statusCode, 200);
  assert.equal(model.res.headers["content-type"], "application/octet-stream");
  const csp = String((await get("/")).res.headers["content-security-policy"] || "");
  assert.match(csp, /script-src 'self' 'wasm-unsafe-eval'/);
  assert.doesNotMatch(csp, /'unsafe-eval'/);
});
