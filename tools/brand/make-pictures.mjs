// The moving badge and scenes as pictures: node tools/brand/make-pictures.mjs app             stills, and the badge for emails, into public/brand
//                                          node tools/brand/make-pictures.mjs gifs OUT [names] GIF copies on white, for other applications
// Run make-badge.mjs into public/brand/live and make-scenes.mjs into public/brand/scenes first. Needs Playwright and ffmpeg.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(join(process.env.PLAYWRIGHT_FROM || process.cwd(), "x.js"))("playwright");
const brand = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "public", "brand"), [what = "app", out = ".", names] = process.argv.slice(2);
const live = (n) => join(brand, "live", `${n}.svg`), scratch = mkdtempSync(join(tmpdir(), "badge-"));
const ff = (...a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]);
const browser = await chromium.launch(), page = await browser.newPage({ deviceScaleFactor: 1 });
async function open(file, w, h, bg, pad = 0) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>html,body{margin:0;background:${bg || "transparent"}}svg{display:block;box-sizing:border-box;width:${w}px;height:${h}px;padding:${pad}px}</style>${readFileSync(file, "utf8")}`);
  await page.evaluate(() => document.querySelector("svg").pauseAnimations());
}
const shot = (path, bg) => page.screenshot({ path, omitBackground: !bg });
/** Every frame of one loop. `from` is where the loop begins, so that a program showing only the first frame shows a good one. */
async function frames(file, seconds, { w, h, bg, fps = 20, from = 0, pad = 0 }) {
  const dir = mkdtempSync(join(scratch, "f-")), n = Math.round(seconds * fps);
  await open(file, w, h, bg, pad);
  for (let i = 0; i < n; i++) { await page.evaluate((t) => document.querySelector("svg").setCurrentTime(t), (from + i / fps) % seconds); await shot(join(dir, `${String(i).padStart(4, "0")}.png`), bg); }
  return [join(dir, "%04d.png"), fps];
}
const gif = ([src, fps], to, colours = 160) => ff("-framerate", String(fps), "-i", src, "-filter_complex", `split[a][b];[a]palettegen=max_colors=${colours}:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, "-loop", "0", to);

if (what === "app") {
  const still = async (from, to, w, h, bg, pad) => { await open(live(from), w, h, bg, pad); const png = join(scratch, "s.png"); await shot(png, bg); for (const f of [to].flat()) f.endsWith(".png") ? writeFileSync(join(brand, f), readFileSync(png)) : ff("-i", png, "-c:v", "libwebp", "-q:v", "86", join(brand, f)); };
  for (const w of [128, 256, 512]) await still("haidar-still", w === 256 ? ["haidar-badge-256.webp", "haidar-badge-256.png"] : w === 512 ? ["haidar-badge-512.webp", "haidar-badge-512.png"] : ["haidar-badge-128.webp", "haidar-badge-128.png"], w, Math.round(w * 1090 / 1075));
  await still("haidar-plain-still", "haidar-badge-plain-512.png", 512, 469);
  await still("haidar-mark", ["haidar-mark-400.png", "haidar-mark-400.webp"], 400, 260, "#fff", 12); // on white, because it also stands on navy
  await still("haidar-name", ["haidar-logo-wide.png", "haidar-logo-wide.webp"], 760, 183);
  await still("haidar-name", "haidar-logo-tab.png", 847, 220, "#fff", 26);
  gif(await frames(live("haidar-plain"), 10, { w: 280, h: 256, bg: "#fff", fps: 12.5, from: 5.8 }), join(brand, "live", "haidar-email.gif"), 96);
} else {
  const scenes = JSON.parse(readFileSync(join(brand, "scenes", "scenes.json"), "utf8")), want = names ? names.split(",") : ["badge", ...Object.keys(scenes)];
  mkdirSync(join(out, "gif"), { recursive: true });
  for (const n of want) {
    const isBadge = n === "badge", w = isBadge ? 640 : 480, h = isBadge ? 649 : 360, seconds = isBadge ? 10 : scenes[n].seconds, src = isBadge ? live("haidar") : join(brand, "scenes", `${n}.svg`), as = isBadge ? "haidar-badge" : n;
    gif(await frames(src, seconds, { w, h, bg: "#fff" }), join(out, "gif", `${as}.gif`));
    if (isBadge) { gif(await frames(live("haidar-dark"), seconds, { w, h, bg: "#062a4a" }), join(out, "gif", `${as}-dark.gif`)); gif(await frames(src, seconds, { w: 320, h: 324, bg: "#fff" }), join(out, "gif", `${as}-small.gif`), 128); }
    console.log(n);
  }
}
await browser.close();
