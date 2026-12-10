// Browser walkthrough (not part of `npm test`; needs Playwright). Usage: node tests/e2e-browser.mjs <baseUrl> <inviteCode> <shotsDir>
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");

const [base, code, shots = "/tmp/shots"] = process.argv.slice(2);
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
const shot = (n) => page.screenshot({ path: `${shots}/${n}.png` });
const step = (s) => console.log("•", s);

step("join");
await page.goto(`${base}/join?code=${code}`);
await page.fill("input[name=name]", "Amina Yakubu");
await page.fill("input[name=email]", `amina${Date.now()}@example.com`);
await page.fill("input[name=password]", "studyhard123");
await page.fill("input[name=confirm]", "studyhard123");
await shot("01-join");
await page.click("button[type=submit]");
await page.waitForSelector(".onboard");
await shot("01-welcome");
// The welcome questions are covered by the API tests; here the profile is filled in directly to get to the app.
await page.request.patch(`${base}/api/me`, { headers: { origin: base }, data: { profile: { onboarded: true, role: "student", institution: "The Open University", programme: "BSc Accounting and Finance" } } });
await page.evaluate(() => { try { localStorage.setItem("guide-seen", "1"); localStorage.setItem("install-dismissed", "1"); } catch {} });
await page.goto(`${base}/`);
await page.waitForSelector(".hello");
await shot("02-today-empty");

step("upload");
await page.click("text=Upload study material");
await page.fill("input.input", "ACC 101 — Principles of Accounting");
await page.setInputFiles("#file-input", ["tests/fixtures/accounting.pdf", "tests/fixtures/psychology.docx", "tests/fixtures/research-methods.pptx"]);
await page.waitForFunction(() => document.querySelectorAll(".file-row svg").length === 3, null, { timeout: 20000 });
await shot("03-upload");
if (await page.locator(".organise .opt").count()) await page.locator(".organise .opt").first().click(); // three files, one course
await page.click("button:has-text('Build my lessons')");
await page.waitForSelector(".build-live");
await shot("04-building");
// The build screen ends on "Your course is ready", with what the upload turned into.
await page.waitForSelector(".build-live.ready", { timeout: 60000 });
await shot("04b-ready");
await page.click("text=See the whole course");
await page.waitForSelector(".topic-row");
await shot("05-pack");

step("read a topic");
await page.click(".topic-row >> nth=1");
await page.waitForSelector(".lesson-head");
await shot("06-topic-read");
await page.click("text=Test yourself: key terms");
await page.locator(".term summary").first().click();
await page.screenshot({ path: `${shots}/07-topic-terms.png`, fullPage: false });

step("bite lesson");
await page.click("text=Start bite-size lesson");
await page.waitForSelector(".player");
await shot("08-bite-intro");
const seen = new Set();
for (let n = 0; n < 60; n++) {
  if (await page.locator(".celebrate").count()) break;
  const type = await page.locator(".bite").getAttribute("class").then((c) => (c.match(/t-(\w+)/) || [])[1] || "?");
  if (!seen.has(type)) { seen.add(type); await shot(`09-bite-${type}`); }
  if (type === "match") {
    for (let guard = 0; guard < 40 && (await page.locator(".match-item.term:not(.done)").count()); guard++) {
      const label = await page.locator(".match-item.term:not(.done)").first().textContent();
      const term = page.locator(".match-item.term", { hasText: label });
      const defs = await page.locator(".match-item.def:not(.done)").count();
      for (let d = 0; d < defs; d++) {
        await term.click();
        await page.locator(".match-item.def:not(.done)").nth(d).click();
        await page.waitForTimeout(450);
        if (await term.evaluate((el) => el.classList.contains("done"))) break;
      }
    }
  } else if (type === "order") {
    for (let k = 0; k < 8 && (await page.locator(".order-pool .chip").count()); k++) await page.locator(".order-pool .chip").nth(k % (await page.locator(".order-pool .chip").count())).click();
  } else if (type === "teachback") {
    if (process.env.SHOT_AI) { await page.fill("textarea", "Everything a business owns was paid for by the owner or by someone it owes, so assets equal liabilities plus equity."); await page.click("text=Check my explanation"); await page.waitForSelector(".stars"); await shot("09-teachback-feedback"); }
    else await page.click("text=Skip for now");
  } else {
    const opt = page.locator(".option:not([disabled])").first();
    if (await opt.count()) { await opt.click(); await page.waitForSelector(".feedback"); }
  }
  const btn = page.locator(".player-foot button");
  if (!(await btn.count())) break;
  await page.waitForFunction(() => !document.querySelector(".player-foot button")?.disabled, null, { timeout: 5000 }).catch(() => {});
  await btn.click();
  await page.waitForTimeout(120);
}
console.log("   steps seen:", [...seen].join(", "));
await page.waitForSelector(".celebrate");
await shot("10-lesson-done");

step("quiz");
await page.click("text=Quiz me on this");
await page.waitForSelector(".option, .question input, .q-write textarea");
await shot("11-quiz-question");
for (let n = 0; n < 10; n++) {
  const fill = page.locator(".question form input");
  const write = page.locator(".q-write textarea");
  if (await write.count()) { await write.fill("Every asset was financed by the owner or a lender, so both sides always balance."); await page.locator(".q-write button").first().click(); }
  else if (await fill.count()) { await fill.fill("asset"); await page.click(".question button[type=submit]"); }
  else await page.locator(".option").first().click();
  await page.waitForSelector(".feedback");
  if (n === 0) await shot("12-quiz-feedback");
  const next = page.locator(".player-foot button");
  const label = await next.textContent();
  await next.click();
  if (/results/i.test(label)) break;
}
await page.waitForSelector(".result-hero");
await shot("13-quiz-results");

step("review cards");
await page.goto(`${base}/review`);
await page.waitForSelector(".flash");
await shot("14-flashcard-front");
await page.click("text=Show answer");
await page.waitForTimeout(500);
await shot("15-flashcard-back");
await page.click(".g-good");

step("speed round");
const packUrl = await page.evaluate(async () => (await (await fetch("/api/packs")).json())[0].id);
await page.goto(`${base}/play/speed/${packUrl}`);
await page.click("button:has-text('Start')");
await page.waitForSelector(".option");
await page.locator(".option").first().click();
await page.waitForTimeout(400);
await shot("16-speed");

step("exam");
await page.goto(`${base}/play/exam/${packUrl}?count=10&minutes=10`);
await page.waitForSelector(".exam-nav", { state: "attached" });
await page.locator(".option").first().click();
await shot("17-exam");

step("tutor");
await page.goto(`${base}/pack/${packUrl}/tutor`);
await page.fill(".composer input", "What is a trial balance?");
await page.click(".composer button");
await page.waitForSelector(".msg.assistant .prose", { timeout: 15000 });
await shot("18-tutor");

step("progress, today, desktop");
await page.goto(`${base}/progress`);
await page.waitForSelector(".heat");
await shot("19-progress");
await page.goto(`${base}/`);
await page.waitForSelector(".next-card");
await shot("20-today");
await page.setViewportSize({ width: 1280, height: 860 });
await page.goto(`${base}/pack/${packUrl}`);
await page.waitForSelector(".topic-row");
await shot("21-desktop-pack");
await page.emulateMedia({ colorScheme: "dark" });
await page.goto(`${base}/`);
await page.waitForSelector(".next-card");
await shot("22-desktop-dark");

console.log(errors.length ? "CONSOLE ERRORS:\n" + errors.join("\n") : "No console errors.");
await browser.close();
