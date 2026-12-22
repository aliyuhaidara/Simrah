// v2.91 One picture → a finished page, start to end: find the page, straighten, clean, and make its files. It has no page
// or screen in it, so the background worker (page-worker.js) and an old phone without one (pagework.js) run the same code.
import { applyFilter, canvasOf, composeCard, decode, findPage, fullQuad, growQuad, rotate, sizeOf, splitSpread, thumbOf, toBlob, toCanvas, warp } from "./imaging.js";

const SRC = 3600, OUT = 2200;
const open = async (x) => (x instanceof Blob ? decode(x) : x);
const shut = (x) => { try { x?.close?.(); } catch { /* not a bitmap */ } };

async function files(c, src, extra) {
  return { src, img: await toBlob(c, "image/jpeg", 0.9), th: await thumbOf(c), w: c.width, h: c.height, quad: null, ...extra };
}
const JOBS = {
  /** A picture just taken → its page (two for an open book), with the cleaned picture, a thumbnail and the original. */
  async shot({ source, mode = "document", filter = "auto" }) {
    const pic = await open(source), size = sizeOf(pic);
    const found = mode === "photo" ? { quad: null, sharp: 99 } : findPage(pic);
    const quad = found.quad ? growQuad(found.quad, size.w, size.h) : null, blurry = found.sharp > 0 && found.sharp < 18;
    if (mode === "book" && size.w > size.h * 1.05) {
      const flat = warp(pic, quad || fullQuad(pic), 2900), pages = []; shut(pic);
      for (const half of splitSpread(flat)) pages.push(await files(applyFilter(half, filter), await toBlob(half, "image/jpeg", 0.92), { filter }));
      return { pages, blurry };
    }
    if (mode === "id") {
      const flat = warp(pic, quad || fullQuad(pic), 1400); shut(pic);
      return { pages: [await files(applyFilter(flat, filter), await toBlob(flat, "image/jpeg", 0.92), { filter })], blurry };
    }
    const small = source instanceof Blob && Math.max(size.w, size.h) <= SRC && source.type === "image/jpeg";
    const kept = small ? pic : toCanvas(pic, SRC), k = sizeOf(kept).w / size.w, q = quad ? quad.map(([x, y]) => [x * k, y * k]) : null;
    const clean = applyFilter(q ? warp(kept, q, OUT) : toCanvas(kept, OUT), filter);
    // a photo from the phone's own files is kept as it is; a camera frame is saved once
    const src = small ? source : await toBlob(kept.getContext ? kept : toCanvas(kept, SRC), "image/jpeg", 0.92); shut(pic);
    return { pages: [await files(clean, src, { quad: q, filter })], blurry };
  },
  /** A stored picture with its crop, clean-up and turn → the finished picture and thumbnail (or only a preview). */
  async render({ source, quad = null, filter = "original", rot = 0, maxSide = OUT, preview = false }) {
    const pic = await open(source);
    const c = rotate(applyFilter(quad ? warp(pic, quad, maxSide) : toCanvas(pic, maxSide), filter), rot); shut(pic);
    if (preview) return { img: await toBlob(c, "image/jpeg", 0.85), w: c.width, h: c.height };
    return files(c, null);
  },
  /** Front and back of a card on one A4 page. */
  async card({ front, back }) {
    const page = composeCard(toCanvas(await decode(front), 1400), back ? toCanvas(await decode(back), 1400) : null);
    return files(page, await toBlob(page, "image/jpeg", 0.92), { filter: "original" });
  },
};
export const runJob = (op, data) => JOBS[op](data);
export const canvasFrom = (src) => { const { w, h } = sizeOf(src), c = canvasOf(w, h); c.getContext("2d").drawImage(src, 0, 0); return c; };
