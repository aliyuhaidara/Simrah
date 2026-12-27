// v3.5: the parts of Simcut's engine that need no screen: the line of clips, captions, sound, music, and orders in plain words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as M from "../public/js/cut/model.js";
import * as C from "../public/js/cut/caps.js";
import * as D from "../public/js/cut/dsp.js";
import { MUSIC, SOUNDS, lengthOf, make } from "../public/js/cut/music.js";
import { EXAMPLES, understand } from "../public/js/cut/say.js";
import { GROUPS, READY, bed, slots } from "../public/js/cut/auto.js";
import { LOOKS, TRANS } from "../public/js/cut/gl.js";

const near = (a, b, d = 0.02) => assert.ok(Math.abs(a - b) <= d, `${a} is not near ${b}`), root = new URL("..", import.meta.url).pathname;
function three() { const p = M.newProject("Test"); p.media.v = { id: "v", kind: "video", dur: 30, w: 1920, h: 1080, audio: true }; for (const [i, d] of [[0, 4], [10, 6], [20, 5]]) M.insertMain(p, { id: M.uid("m"), kind: "video", media: "v", from: i, dur: d, speed: 1 }); return p; }

test("clips stay joined: cutting, trimming, moving and removing keep the line whole, and undo brings all of it back", () => {
  const p = three(); assert.equal(M.duration(p), 15); assert.deepEqual(M.starts(p), [0, 4, 10]);
  const before = JSON.stringify(p), H = new M.History(p), [a, b] = p.main.map((c) => c.id);
  M.split(p, b, 6); H.note(p); assert.equal(p.main.length, 4); assert.equal(M.duration(p), 15); near(p.main[1].dur, 2); near(p.main[2].from, 12);
  M.trim(p, a, "b", -1); near(M.duration(p), 14); M.moveMain(p, a, 3); assert.equal(p.main.at(-1).id, a); near(M.duration(p), 14);
  M.remove(p, a); near(M.duration(p), 11); H.note(p); assert.equal(H.undo().main.length, 4); assert.equal(JSON.stringify(H.undo()), before); assert.equal(H.undo(), null); assert.equal(H.redo().main.length, 4); near(M.duration(H.redo()), 11);
});
test("speed changes the length and never the pictures used; a frozen moment uses none", () => {
  const p = three(), c = p.main[0]; M.setSpeed(p, c.id, 2); near(c.dur, 2); near(M.used(c), 4); near(M.srcAt(c, 1), 2);
  M.setSpeed(p, c.id, 0.5); near(c.dur, 8); near(M.used(c), 4); const n = p.main.length; M.freeze(p, c.id, 3, 2); assert.ok(p.main.length > n); assert.equal(M.used(p.main.find((x) => x.freeze != null)), 0);
});
test("what lies on top moves with the clips when time is taken out, and stays when it is told to", () => {
  const p = three(), t = M.addItem(p, { kind: "text", text: "Hello", at: 11, dur: 2 }); M.cutOut(p, 4, 7); near(M.duration(p), 12); near(p.items.find((i) => i.id === t.id).at, 8);
  const q = three(); q.link = false; const u = M.addItem(q, { kind: "text", text: "Hello", at: 11, dur: 2 }); M.remove(q, q.main[0].id); near(q.items.find((i) => i.id === u.id).at, 11); const r = three(), w = M.addItem(r, { kind: "text", text: "Hello", at: 11, dur: 2 }); M.remove(r, r.main[0].id); near(r.items.find((i) => i.id === w.id).at, 7);
});
test("an export is made in pieces that are used again after a stop, and only a changed piece is made anew", () => {
  const p = three(), P = M.pieces(15, 30, M.starts(p)); assert.equal(P[0][0], 0); assert.equal(P.at(-1)[1], 450); for (let i = 1; i < P.length; i++) assert.equal(P[i][0], P[i - 1][1]);
  const out = { w: 720, h: 1280, fps: 30, q: 720 }, was = P.map((x) => M.pieceKey(p, x, out)); M.addItem(p, { kind: "text", text: "New", at: 13, dur: 1 }); const now = P.map((x) => M.pieceKey(p, x, out));
  assert.equal(now[0], was[0]); assert.notEqual(now.at(-1), was.at(-1));
});
test("captions are laid along the speech from the person's own words, and come out as a caption file and back", () => {
  const L = C.lines("Assalamu alaikum. Welcome to our shop in Kano, where we sell shoes, bags and children's clothes at a fair price! Call us today."); assert.ok(L.length >= 4); for (const l of L) assert.ok((l.text ?? l).length <= 40);
  const spans = [[0.5, 2], [2.6, 6], [6.8, 9]], c = C.lay(L, spans); assert.equal(c.length, L.length); assert.ok(c[0].at >= 0.3); assert.ok(c.at(-1).at + c.at(-1).dur <= 9.3); for (let i = 1; i < c.length; i++) assert.ok(c[i].at >= c[i - 1].at + c[i - 1].dur - 0.02, "no two at once");
  const back = C.readSubs(C.srt(c)); assert.equal(back.length, c.length); assert.equal(back[1].text, c[1].text); near(back[1].at, c[1].at, 0.01); assert.equal(C.readSubs(C.vtt(c)).length, c.length); assert.equal(C.readSubs("0:03 Sannu\n[0:07.5] Na gode").length, 2);
  const arabic = C.lines("السلام عليكم ورحمة الله وبركاته. أهلا وسهلا بكم في متجرنا"); assert.ok(arabic.length >= 1);
});
test("quiet parts, noise and the beat are found in the sound itself", () => {
  const sr = D.SR, x = new Float32Array(sr * 6); let s = 1; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < x.length; i++) { const t = i / sr, on = (t > 0.5 && t < 2) || (t > 3.4 && t < 5.4); x[i] = rnd() * 0.004 + (on ? 0.3 * Math.sin(2 * Math.PI * 180 * t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * t)) : 0); }
  const gaps = D.pauses(x, sr); assert.ok(gaps.some(([a, b]) => a > 1.9 && a < 2.4 && b > 3 && b < 3.45), JSON.stringify(gaps));
  const m = make("afro", 1), B = D.beats(m[0] || m.L || m, sr); const list = B.beats || B.list || B; assert.ok(list.length > 10, "beats in the drum music");
  const y = D.stretch(x, Math.round(x.length / 2), (i) => i * 2); assert.equal(y.length, Math.round(x.length / 2)); for (const k of Object.keys(D.VOICES)) { const v = D.voice(x.slice(0, sr), k); assert.ok(v.length >= sr * 0.5 && v.every(Number.isFinite), k); }
});
test("all the music and sounds are made by the app, so nobody can claim them", () => {
  assert.ok(Object.keys(MUSIC).length >= 20); assert.ok(Object.keys(SOUNDS).length >= 15); for (const k of ["calm", "daf", "ding", "whoosh"]) { const a = make(k, 1), L = a.L || a[0] || a; assert.ok(L.length > 1000 && Array.from(L.slice(0, 48000)).every(Number.isFinite), k); assert.ok(lengthOf(k) > 0); }
  const p = three(), b = bed(p, "calm"); assert.ok(b); near(b.dur, 15);
});
test("orders in plain words are understood in seven languages with no AI, and what isn't understood is said", () => {
  assert.ok(Object.keys(EXAMPLES).length >= 7); let n = 0, ok = 0; for (const [lang, L] of Object.entries(EXAMPLES)) for (const t of L) { n++; const r = understand(t); if (r.list.length && !r.lost.length) ok++; else console.log("not understood", lang, t); } assert.equal(ok, n);
  const r = understand("Cut the pauses, add calm music and make it for TikTok"); assert.deepEqual(r.list.map((o) => o.do), ["pauses", "music", "ratio"]); assert.equal(r.list[2].ratio, "9:16");
  assert.deepEqual(understand("remove the last 5 seconds").list.map(({ do: k, s }) => [k, s]), [["trimend", 5]]); assert.ok(understand("paint my cat green").lost.length);
});
test("every ready-made video has its cover, its group, and only music and looks that exist", () => {
  const ids = Object.keys(READY); assert.ok(ids.length >= 18); for (const id of ids) { const T = READY[id]; assert.ok(existsSync(`${root}public/brand/cut/${id}.webp`), id); assert.ok(GROUPS.includes(T.g), id); assert.ok(slots(id) >= 0); if (T.music) assert.ok(MUSIC[T.music], id); }
  assert.ok(Object.keys(LOOKS).length >= 20); assert.ok(Object.keys(TRANS).length >= 20);
});
test("the editor asks nothing of any other site, and carries the licences of what it uses", () => {
  for (const f of ["media", "export", "play", "gl", "say", "auto", "caps", "sight", "studio", "panels", "panels2", "rec", "file"]) { const s = readFileSync(`${root}public/js/cut/${f}.js`, "utf8"); assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(s.replace(/^\s*\/\/.*$/gm, "").replace(/\/\/ .*$/gm, "")), f); }
  for (const f of ["LICENSE.txt", "FFMPEG-LGPL.txt", "README.md"]) assert.ok(existsSync(`${root}public/vendor/mediabunny/${f}`)); assert.doesNotMatch(readFileSync(`${root}public/js/cut/export.js`, "utf8"), /watermark\s*\(/);
});
