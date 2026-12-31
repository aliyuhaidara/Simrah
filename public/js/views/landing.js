// v3.0 The front page. It follows the front page of the Haidar IT Solutions portal: say what Simrah is, let the visitor
// choose where they work on a board (it opens in place on a phone), search in their own words, and see each application.
import { state } from "../main.js";
import { askCompanion, toggle } from "../companion.js";
import { brand, h, icon, productOf } from "../ui.js";
import { downloadButtons, installApp, isStandalone, platform } from "../install.js";
import { COMPANY, SITE, slogan } from "../poweredBy.js";

/* The board. key: [who, icon, colour, dark icon?, title, text, [button, href], shot, tasks [[text, href, words to find it by]], also [[name, text, href]]] */
const PLACES = [
  ["school", "Secondary school", "school", "#1e7a46", "Simrah School", "Every topic from JSS 1 to SS 3, taught in short lessons with diagrams, then practised in the style of the real paper.", ["See WAEC, NECO and JAMB prep", "/features/waec-neco-jamb"],
    [["Practise a WAEC, NECO or JAMB paper", "/exam-kit", "past question cbt mock utme bece"], ["Snap a question and see the working", "/solve", "maths solve homework photo"], ["Do a practical before the exam", "/school/practicals", "lab laboratory physics chemistry biology"], ["Get your answers marked", "/mark", "mark essay theory"], ["Prepare for IJMB", "/ijmb", "a level direct entry jupeb"], ["Test yourself with friends", "/recall", "quiz game flashcards gizmo"]],
    [["Reads and Encyclopedia", "Books, summaries and answers from a library that explains itself.", "/features/past-questions"], ["Brain training", "Chess, draughts, word grid and puzzles for a rest that still counts.", "/games"]]],
  ["uni", "University or college", "cap", "#0a5a9c", "Your courses, from their codes", "Type a course code or upload your notes. Simrah turns them into lessons, revision cards and a mock exam.", ["See how courses work", "/features/university-courses"],
    [["Turn my notes into lessons", "/features/notes-to-lessons", "upload pdf slides handout lecture"], ["Find my department's courses", "/find-courses", "course code syllabus"], ["Work out my GPA and CGPA", "/cgpa", "gp class of degree"], ["Write and present a seminar", "/docs/slides", "powerpoint presentation slides"], ["Make a study timetable", "/record", "plan schedule reading"], ["Free courses to start with", "/courses", "free course list"]],
    [["Simrah Research", "Projects, papers and a writing room for the final year.", "/features/research"], ["CV Studio", "Fourteen designs, fitted to each job.", "/features/cv-studio"]]],
  ["work", "Working professional", "briefcase", "#a8324c", "Your work, your next promotion", "Timed papers for promotion and professional exams, a check of your payslip, and the letters, sheets and slides your office asks for.", ["See promotion exams", "/features/promotion-exams"],
    [["Practise a promotion exam", "/promotion", "civil service bank test"], ["Study for ICAN, ACCA or CIPM", "/certs", "certification licence nmcn bar cibn"], ["Check my payslip and tax", "/payslip", "salary paye pension"], ["Write a letter, memo or report", "/docs/write", "word document writer"], ["Send a document round for approval", "/office/documents#library", "sign stamp approve office"], ["Hold a video meeting", "/office/meet#today", "zoom teams call conference schedule"], ["Make a budget or a list", "/docs/sheet", "excel spreadsheet"], ["Write my CV and practise the interview", "/cv", "resume cover letter job"]],
    [["Simrah Docs", "Scan, sign, merge and convert papers on your phone.", "/features/docs-pdf"], ["Simrah Law", "Your rights and contracts in plain language.", "/features/law"]]],
  ["research", "Researcher", "flask", "#6a3a86", "Simrah Research", "Find the literature, collect answers in the field, analyse them, write the thesis and practise the defence, all in one project.", ["See Simrah Research", "/features/research"],
    [["Find papers on my topic", "/research/discover", "literature journal article"], ["Get my Chapter Four tables", "/insight", "statistics anova regression spss analysis"], ["Collect answers with a form", "/research", "survey questionnaire field data"], ["Write with correct references", "/research/projects", "citation apa bibliography thesis"], ["Choose a sample size", "/research/lab", "sampling yamane cochran"], ["Turn findings into slides", "/docs/slides", "defence powerpoint"]],
    [["Insight Studio", "Tests, forecasts and charts from your own data.", "/insight"], ["Simrah Translate", "Papers and interviews in 24 languages.", "/features/translate"]]],
  ["shop", "Shop or small business", "store", "#f2b32b", "Simrah Business", "Sell at the till, count stock, keep the debt book and see your profit, with or without internet. Simrah designs your logo, letterhead and flyers.", ["See Simrah Business", "/features/business"],
    [["Record a sale at the till", "/business/sell", "sell shop pos receipt"], ["See who owes me", "/business/money", "debt credit customers"], ["Send an invoice", "/business/sell", "quote bill payment"], ["Make a logo and letterhead", "/business/grow", "brand stamp design"], ["Write an advert for WhatsApp", "/business/grow", "marketing flyer post caption"], ["Make a video advert", "/simcut", "video editor edit cut capcut reel tiktok status"], ["Know what to buy next", "/business/sell", "stock inventory restock"]],
    [["Audit House", "Books and bank reconciliation when the business grows.", "/audit"], ["Open a Business account", "Free to start, on your phone or computer.", "/join?type=business"]]],
  ["data", "Accounts, audit and data", "chart", "#0b6b6b", "Insight Studio and Audit House", "Two applications by Haidar IT Solutions, inside Simrah. Their built-in engine reads your files on your own device, so they work with no internet and without AI.", ["Open Insight Studio", "/insight"],
    [["Turn a spreadsheet into a report", "/insight", "excel csv dashboard chart data analysis powerpoint"], ["Forecast the next months", "/insight", "predict trend sales"], ["Reconcile a bank statement", "/audit", "bank reconciliation cashbook"], ["Test a ledger for unusual entries", "/audit", "journal benford fraud audit"], ["Prepare accounts from a trial balance", "/audit", "financial statements ifrs bookkeeping"], ["Work out company tax and VAT", "/audit", "tax vat wht firs"]],
    [["Work", "Give Simrah several jobs in one message and she does them side by side — say what you need from a file, and get the finished paper.", "/features/ai-chat"], ["Sheets", "Open, edit and save Excel files on your phone.", "/features/office"]]],
  ["home", "Health, law and home", "heart", "#16c9c2", "Help for the day in front of you", "Understand a symptom, a medicine or a letter from a lawyer. Plan a meal from what is in the kitchen. Watch free television on little data.", ["See the Medical Desk", "/features/medical-desk"],
    [["Understand a symptom or a lab result", "/health", "sick medicine drug doctor hospital"], ["Know my rights before I sign", "/law", "contract tenancy legal letter lawyer"], ["Cook with what I have", "/chef", "food recipe meal"], ["Watch live TV and football", "/player?tab=tv", "television sports arewa24 radio"], ["Translate by typing, speaking or a photo", "/translate", "hausa yoruba igbo english language"], ["Edit a video for my status", "/simcut", "video editor cut join music captions capcut tiktok reels"], ["Message and call people", "/messages", "simchat chat call friends"]],
    [["Image and Video Studio", "Make, edit and improve pictures and clips.", "/features/image-video-studio"], ["Simrah Player", "Your own music and videos, with live radio.", "/player"]]],
  ["faith", "Faith and family", "crescent", "#8a4b12", "My Deen and My Faith", "Prayer times, the Qur'an with more than 100 reciters, hadith and a full academy for Muslims. The Bible, devotions and fellowship for Christians.", ["See My Deen", "/features/deen"],
    [["Read and listen to the Qur'an", "/features/quran", "quran recitation reciter surah"], ["Get prayer times and Qibla", "/deen", "salah adhan azkar"], ["Look up a hadith", "/features/islamic-library", "bukhari muslim fiqh tafsir book"], ["Work out Zakat", "/deen/zakat", "zakah charity gold"], ["Read the Bible with a plan", "/faith", "christian devotion prayer church"], ["Learn together as a family", "/deen/together", "marriage nikah usrah children"]],
    [["Islamic Library", "Hadith collections, tafsir, books and lectures by subject.", "/features/islamic-library"], ["Rawdatul Ilm Academy", "Every subject with lessons, exams and certificates.", "/deen/school"]]],
];
const DARK_ICON = new Set(["shop", "home"]);

/* The shelf: [name, text, colour from, colour to, picture, address, extra words] */
const SHELF = [
  ["Simrah AI", "Say what you need. She uses the right tool and gives you the finished work.", "#0b5d7a", "#062a4a", "chat", "/features/ai-chat"],
  ["Insight Studio", "Bring in your data, ask in your own words, and present the answer.", "#0a6a78", "#063a4c", "insight", "/insight"],
  ["Audit House", "Bookkeeping, bank reconciliation, audit and tax audit in one place.", "#0f4c78", "#062a4a", "audit", "/audit"],
  ["Office Desk", "Letters, approvals, tasks and staff, with messages and video meetings.", "#5a2d7d", "#2f1548", "office", "/office"],
  ["Simcut", "Edit videos on your phone: cut, music, captions and ready-made designs, with no watermark.", "#2a2410", "#0f0f13", "simcut", "/simcut"],
  ["Simrah School", "WAEC, NECO, JAMB and IJMB, taught and practised topic by topic.", "#1e7a46", "#0c3f24", "school", "/features/waec-neco-jamb"],
  ["Simrah Docs", "Scan, sign, write, count and present. Your files stay on your phone.", "#0a5a9c", "#062f57", "docs", "/features/docs-pdf"],
  ["Simrah Business", "The till, the stock, the debt book and the brand.", "#8a5a00", "#3f2900", "till", "/features/business"],
  ["Medical Desk", "Symptoms, medicines and lab results in plain words.", "#3b3a9c", "#1d1b57", "health", "/features/medical-desk"],
  ["The Qur'an", "Uthmani and IndoPak script, with more than 100 reciters.", "#14603a", "#08301d", "quran", "/features/quran"],
  ["Simrah Player", "Free live television, sport and radio, and your own music and videos.", "#7a1f36", "#3a0d19", "tv", "/player"],
];

const shot = (n, alt) => h("img", { src: `/brand/shots/v3/${n}.webp?v=300`, alt, width: 390, height: 760, loading: "lazy", decoding: "async" });
const inside = (href) => (/^\/(features|courses)(\/|$)/.test(href) ? { href } : { href, "data-link": "" });
const css = (id, href) => { if (!document.getElementById(id)) document.head.append(h("link", { id, rel: "stylesheet", href })); };
const phoneNow = () => matchMedia("(max-width: 900px)").matches;

export async function landing({ main, onCleanup }) {
  const app = state.config.appName, who = state.config.assistantName, support = state.config.support || {};
  document.title = `${app} | Study, work, business and home in one app`;
  css("portal-fonts", "/css/portal-fonts.css?v=300"); css("front-css", "/css/front.css?v=330");
  main.className = "landing fp";
  const open = !!state.config.openSignup, join = open ? "Open a free account" : "Join with an invitation";
  const deenOn = state.config.features?.myDeen !== false, installed = isStandalone();
  const places = PLACES.filter(([k]) => deenOn || k !== "faith");
  const shelf = SHELF.filter(([n]) => deenOn || n !== "The Qur'an");

  /* top bar */
  const nav = h("nav", { "aria-label": "Main" }, [["#what", "What you can do"], ["#apps", "Applications"], ["#ai", "With or without AI"], ["/features", "All features"], ["/plans", "Plans"], ["/support", "Help"]].map(([href, t]) =>
    h("a", { href, ...(href === "/plans" || href === "/support" ? { "data-link": "" } : {}), onclick: () => shut() }, t)));
  const menu = h("button", { class: "fp-menu", type: "button", "aria-expanded": "false", onclick: () => { const on = nav.classList.toggle("on"); menu.setAttribute("aria-expanded", String(on)); menu.textContent = on ? "Close" : "Menu"; } }, "Menu");
  const shut = () => { nav.classList.remove("on"); menu.setAttribute("aria-expanded", "false"); menu.textContent = "Menu"; };
  const head = h("header", { class: "fp-head" }, h("div", null, brand(app, { cls: "fp-brand" }), menu, nav, h("a", { class: "fp-signin", href: "/login", "data-link": "" }, "Sign in")));

  /* the board: tabs beside a panel on a wide screen, rows that open in place on a phone */
  const board = h("div", { class: "fp-board" });
  const signs = [], rooms = [];
  const choose = (i, wanted) => {
    signs.forEach((s, n) => { const on = n === i && wanted; s.querySelector("button").setAttribute("aria-expanded", String(on)); rooms[n].classList.toggle("on", on); });
  };
  places.forEach(([k, label, ic, tone, title, text, [see, seeHref], jobs, also], i) => {
    const sign = h("h2", { class: "fp-sign" + (DARK_ICON.has(k) ? " k" : ""), style: { "--c": tone } }, h("button", { type: "button", "aria-expanded": "false", "aria-controls": `fp-r-${k}`, onclick: (e) => {
      const was = e.currentTarget.getAttribute("aria-expanded") === "true";
      if (!phoneNow()) return choose(i, true);
      const top = e.currentTarget.getBoundingClientRect().top;
      choose(i, !was);
      scrollBy({ top: sign.getBoundingClientRect().top - top, behavior: "instant" }); // the row you touched stays under your finger
    } }, h("span", { class: "fp-ic" }, icon(ic)), h("span", null, label), h("i", { "aria-hidden": "true" })));
    const room = h("div", { class: "fp-room", id: `fp-r-${k}`, style: { "--c": tone } },
      h("div", { class: "fp-lead" },
        h("div", null, h("h3", null, title), h("p", null, text), h("a", { class: "fp-btn", ...inside(seeHref) }, see),
          h("ul", { class: "fp-jobs" }, jobs.map(([t, href]) => h("li", null, h("a", inside(href), t))))),
        h("div", { class: "fp-hand", "aria-hidden": "true" }, shot({ school: "school", uni: "uni", work: "payslip", research: "research", shop: "till", data: "insight", home: "health", faith: "quran" }[k], ""))),
      h("div", { class: "fp-also" }, h("h4", null, "Also for you"), h("ul", null, also.map(([n, t, href]) => h("li", null, h("a", inside(href), h("b", null, n), h("span", null, t)))))));
    signs.push(sign); rooms.push(room); board.append(sign, room);
  });
  if (!phoneNow()) choose(0, true);

  /* find it in your own words */
  const found = h("div", { class: "fp-found", "aria-live": "polite" });
  const input = h("input", { id: "fp-q", type: "search", autocomplete: "off", enterkeyhint: "search", placeholder: "Pass JAMB, reconcile a bank statement, write a CV" });
  const jobsAll = places.flatMap(([, label, , , , , , jobs, also]) => [...jobs.map(([t, href, w = ""]) => ({ t, s: label, href, w: `${t} ${w} ${label}`.toLowerCase() })), ...also.map(([t, s, href]) => ({ t, s, href, w: `${t} ${s}`.toLowerCase() }))]);
  const STOP = new Set("a an the my me i to for of and or in on with how do can is it want need get make please help some from".split(" "));
  const askHer = (q) => (q ? askCompanion(q) : toggle(true));
  const search = () => {
    const q = input.value.trim().toLowerCase(), words = q.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !STOP.has(w));
    if (!words.length) return found.replaceChildren();
    const seen = new Set(), hit = jobsAll.map((j) => ({ j, n: words.reduce((n, w) => n + (new RegExp(`(^|[^\\p{L}])${w.replace(/[^\p{L}\p{N}]/gu, "")}`, "u").test(j.w) ? 2 : w.length > 4 && j.w.includes(w.slice(0, -2)) ? 1 : 0), 0) }))
      .filter((x) => x.n && !seen.has(x.j.t) && seen.add(x.j.t)).sort((a, b) => b.n - a.n).slice(0, 5);
    found.replaceChildren(
      hit.length ? h("ul", null, hit.map(({ j }) => h("li", null, h("a", inside(j.href), h("span", null, j.t), h("small", null, j.s))))) : h("p", null, "Nothing on this page matches those words."),
      h("button", { type: "button", class: "fp-line", onclick: () => askHer(input.value.trim()) }, icon("chat"), `Ask ${who} about “${input.value.trim().slice(0, 60)}”`));
  };
  input.addEventListener("input", search);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { const a = found.querySelector("a"); if (a) a.click(); else if (input.value.trim()) askHer(input.value.trim()); } });

  const start = h("section", { class: "fp-start", id: "what" },
    h("div", { class: "fp-say" }, productOf(state.config.company, { cls: "fp-by", size: 128 }), h("h1", null, `Tell ${who} what you need, and get it done`),
      h("p", null, "One app for study, office work, research, your shop and your home. Most of it works with no internet. Choose what you do."),
      h("p", { class: "fp-try" }, h("a", { class: "fp-btn", href: "/join", "data-link": "" }, join), h("span", null, open ? "Free to start, no card needed" : "Your school, employer or a friend can invite you"))),
    board,
    h("div", { class: "fp-find", id: "find" }, h("label", { for: "fp-q" }, "Not sure? Say what you need to do"), input, found));

  /* the shelf of applications */
  const row = h("ul", { tabindex: "-1" }, shelf.map(([n, t, a, b, pic, href]) => h("li", null, h("a", { ...inside(href), style: { "--a": a, "--b": b } },
    h("span", { class: "fp-pic" }, h("b", null, n), h("em", null, t), h("span", { class: "fp-tilt" }, shot(pic, ""))),
    h("span", { class: "fp-go" }, /^\/(insight|audit|office|simcut|player)$/.test(href) ? `Open ${n}` : `See ${n}`)))));
  const step = (d) => row.scrollBy({ left: d * (row.querySelector("li").offsetWidth + 18), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const show = h("section", { class: "fp-show", id: "apps" }, h("div", { class: "fp-top" }, h("div", null, h("h2", null, "The applications"), h("p", null, "Each one does its own work, and they all know each other.")),
    h("div", { class: "fp-mv" }, h("button", { type: "button", "aria-label": "Back", onclick: () => step(-1) }, icon("back")), h("button", { type: "button", "aria-label": "Next", onclick: () => step(1) }, icon("next")))), row);

  /* how it works, and the switch between the built-in engine and AI */
  const talk = h("div", { class: "fp-talk", "aria-live": "polite" });
  const SAID = {
    no: ["My gross pay is ₦330,000. What should reach my account?", "₦266,452 should reach your account.", ["Pension, 8%: ₦26,400", "Tax (PAYE): ₦37,148", "Your employer should also add at least ₦33,000 to your pension"], `Worked out on the phone by Simrah's built-in engine. No internet was used.`],
    ai: ["Write to my employer, their share is missing", "Here is a short letter you can send today.", ["It asks for the employer's pension share for each month that is missing", "It names the amount, ₦33,000 a month, and asks for a reply in writing", "It stays polite, and it is ready to sign"], "An example of what AI adds. Only then does your question leave the phone."],
  };
  const say = (k) => { const [q, a, li, n] = SAID[k]; for (const b of sw.children) b.setAttribute("aria-pressed", String(b.dataset.k === k)); talk.replaceChildren(h("p", { class: "q" }, q), h("p", null, h("b", null, a)), h("ul", null, li.map((x) => h("li", null, x))), h("small", null, n)); };
  const sw = h("div", { class: "fp-sw", role: "group", "aria-label": "Show an answer" }, [["no", "Without AI"], ["ai", "With AI"]].map(([k, t]) => h("button", { type: "button", "data-k": k, "aria-pressed": "false", onclick: () => say(k) }, t)));
  say("no");
  const how = h("section", { class: "fp-how", id: "ai" }, h("h2", null, "How it works"),
    h("ol", null, [["Open an account", open ? "It is free. Say who you are, and Simrah sets up the home page that fits you." : "Use the invitation you were given. Simrah then sets up the home page that fits you."], ["Ask, or choose a tool", "Type, speak, snap or bring in a file. The tools read it on your own phone."], ["Keep the finished paper", "Save it, print it or send it: Word, Excel, PowerPoint, PDF or a picture."]].map(([t, d]) => h("li", null, h("b", null, t), h("p", null, d)))),
    h("div", { class: "fp-ask" }, h("div", null, h("h2", null, "With AI, or without it"), h("p", null, "Simrah uses her own tools first. They work out the answer on your phone, even with no internet, and cost nothing."), h("p", null, "When a question needs more, AI gives a longer answer. You choose when to use it."), sw), talk));

  /* no internet */
  const offline = h("section", { class: "fp-off" }, h("div", null,
    h("h2", null, "No internet? Keep going"), h("p", null, "Simrah was made for real days: a long queue, a poor network, a data plan that has to last the month."),
    h("dl", null, [["At school", "Saved lessons, revision cards, past papers you have opened, the calculator and your timetable."], ["At work", "Scan and sign a document, write a letter, fill a spreadsheet, prepare slides, analyse a file."], ["In the shop", "Sell at the till, take payment, count stock and keep the debt book."], ["At home", "The Qur'an pages you saved, prayer times, medicine reminders and your own music."]].map(([t, d]) => h("div", null, h("dt", null, t), h("dd", null, d)))),
    installed ? h("a", { class: "fp-btn", href: "/join", "data-link": "" }, join) : h("div", { class: "fp-get", id: "get" }, h("h3", null, "Put Simrah on your phone"), h("p", null, "Under 1 MB, with no app store."), downloadButtons("on-dark"))),
    h("div", { class: "fp-phones", "aria-hidden": "true" }, shot("till", ""), shot("payslip", "")));

  const more = h("section", { class: "fp-docs" }, [["/features", "All features", "Every tool, explained on its own page."], ["/courses", "Free courses", "Ready lessons you can open today."], ["/join?type=business", "For your business", "The till, the books, the brand and a coach."], ["/organization-login", "For organisations", "Schools, employers and programmes sign in here."]].map(([href, t, d]) => h("a", inside(href), h("b", null, t), h("span", null, d))));

  const foot = h("footer", { class: "fp-foot" }, h("div", null,
    h("nav", { "aria-label": "More pages" }, ...[["/features/ai-chat", "AI chat in Hausa"], ["/features/waec-neco-jamb", "WAEC and JAMB prep"], ["/features/university-courses", "Course code lessons"], ["/features/docs-pdf", "PDF tools"], ["/features/cv-studio", "CV maker"], ["/features/research", "Research"], ["/plans", "Plans"], ["/support", "Help"], ["/privacy", "Privacy"], ["/join?org=1", "Join your organisation"]].map(([href, t]) => h("a", inside(href), t)),
      support.phone && h("a", { href: `tel:${support.phone.replace(/[^\d+]/g, "")}` }, support.phone), support.email && h("a", { href: `mailto:${support.email}` }, support.email)),
    h("small", null, `© ${new Date().getFullYear()} ${state.config.company || COMPANY}. ${slogan()} `, h("a", { href: `https://${SITE}`, target: "_blank", rel: "noopener" }, SITE))));

  /* the bar under the thumb, and the pill on a wide screen */
  const to = (id) => (e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); if (id === "find") setTimeout(() => input.focus({ preventScroll: true }), 350); };
  const dock = h("nav", { class: "fp-dock", "aria-label": "Quick links" },
    h("a", { href: "#apps", onclick: to("apps") }, icon("apps"), "Apps"), h("a", { href: "#find", onclick: to("find") }, icon("search"), "Find"),
    h("button", { type: "button", class: "ask", onclick: () => askHer("") }, icon("chat"), "Ask"),
    installed ? h("a", { href: "/courses" }, icon("book"), "Courses") : h("button", { type: "button", onclick: () => installApp() }, icon("download"), "Get app"),
    h("a", { href: "/plans", "data-link": "" }, icon("coins"), "Plans"));
  const pill = h("button", { class: "fp-pill", type: "button", onclick: () => askHer("") }, h("img", { src: "/brand/portrait-circle-160.png?v=6", alt: "", width: 36, height: 36 }), `Ask ${who}`);

  main.replaceChildren(h("a", { class: "fp-skip", href: "#what" }, "Skip to the page"), head, start, show, how, offline, more, foot, dock, pill);
  document.body.classList.add("fp-on");
  onCleanup?.(() => document.body.classList.remove("fp-on"));
}

/** Shareable /install page: one big button plus the steps for this phone. */
export async function installPage({ main, setTitle }) {
  if (setTitle && document.querySelector(".topbar")) setTitle("Get the app", "/me");
  main.className = document.querySelector(".topbar") ? "main" : "landing";
  const p = platform();
  main.replaceChildren(h("div", { class: document.querySelector(".topbar") ? "" : "l-wrap", style: { padding: "28px 0 110px" } },
    h("div", { class: "card install-card" },
      h("img", { src: "/icons/icon-512.png?v=3", alt: "", width: 96, height: 96 }),
      h("h2", null, `Get ${state.config.appName}`),
      h("p", { class: "muted" }, "Pick your device. It installs straight from the web — no app store, under 1 MB, and it opens full-screen like any app."),
      isStandalone() ? h("p", { class: "notice info" }, "You're already using the installed app 🎉") : null,
      // v1.12.3: opened from "Download for Android" in another app's browser: one big button to finish installing.
      !isStandalone() && new URLSearchParams(location.search).has("get") ? h("button", { class: "btn big block", type: "button", style: { marginBottom: "14px" }, onclick: () => installApp() }, icon("download"), "Install the app now") : null,
      downloadButtons(),
      h("a", { class: "btn ghost block", href: "/android", "data-link": "", style: { marginTop: "10px" } }, icon("download"), "Android app file, with fingerprint sign-in"),
      h("p", { class: "tiny muted", style: { marginTop: "14px" } }, "Computer: Chrome or Edge. Android: Chrome, Samsung Internet or Edge. iPhone and iPad: Safari (iOS 16.4+ for reminders)."))));
}

/** v3.6.1 /android, the address to share for the Android app file: one download button, and why the phone asks first. */
export async function androidPage({ main, setTitle }) {
  if (setTitle && document.querySelector(".topbar")) setTitle("Android app", "/me");
  main.className = document.querySelector(".topbar") ? "main" : "landing";
  const step = (n, t) => h("li", null, h("b", null, String(n)), h("span", null, t));
  main.replaceChildren(h("div", { class: document.querySelector(".topbar") ? "" : "l-wrap", style: { padding: "28px 0 110px" } },
    h("div", { class: "card install-card install-steps" },
      h("img", { src: "/icons/icon-512.png?v=3", alt: "", width: 96, height: 96 }),
      h("h2", null, `${state.config.appName} for Android`),
      h("p", { class: "muted" }, "The app file from Haidar IT Solutions. It opens without a browser and lets you sign in with your fingerprint (Android 9 and newer)."),
      h("a", { class: "btn big block", href: "/download/simrah.apk", download: "Simrah.apk" }, icon("download"), "Download the app"),
      h("h3", null, "Installing it"),
      h("ol", null,
        step(1, "Tap Download, then open the file when it finishes."),
        step(2, "If the phone says it can't install from this source, tap Settings, turn on Allow from this source for your browser, then go back."),
        step(3, "Tap Install. If Play Protect asks, choose More details, then Install anyway.")),
      h("p", { class: "tiny muted" }, "Why the phone asks: it says this for every app that does not come from the Play Store. It is not a fault in the app. Only install Simrah from this page."))));
}
