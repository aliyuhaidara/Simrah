import { api } from "../api.js";
import { state } from "../main.js";
import { askCompanion, toggle } from "../companion.js";
import { brand, h, icon, companionFace, productOf } from "../ui.js";
import { downloadButtons, installApp, isStandalone, platform } from "../install.js";

// v2.16 "Learn. Earn. Live." The home page of one app for everything: three worlds and one companion.
const WORLDS = {
  learn: { name: "Learn", tone: "teal", line: "School, exams and skills, explained until you get it.", tiles: [
    ["chat", "Simrah AI Chat", "Ask anything. She uses the app's tools for you, remembers you, and works offline."],
    ["scan", "Simrah Docs", "Scan, sign, merge, compress and convert PDF, Word, Excel and pictures on your phone."],
    ["school", "School, JAMB and IJMB", "JSS 1 to SS 3, WAEC, NECO, BECE, JAMB and IJMB, with labelled diagrams in every lesson."],
    ["flask", "Practical Hub", "A real lab workbench: diagrams, procedures, readings, graphs and exam drills."],
    ["sparkle", "Simrah tools", "Code, images, video, 3D Lab, Translate, Law, Medical Desk and more in one place."],
    ["cap", "University and college", "Turn your notes and past questions into lessons and mock exams."],
    ["bolt", "Simrah Gizmo", "Flashcards, quizzes and live group games from any notes or topic."],
    ["briefcase", "Professional exams", "ICAN, CIBN, ACCA, civil service and more."],
    ["cube", "Academic Research", "Projects, millions of papers, a real writing room and Word export."],
    ["library", "Reads and Encyclopedia", "Books, summaries and a library that explains itself."]] },
  earn: { name: "Earn", tone: "gold", line: "Run a business, find work and grow your income.", tiles: [
    ["store", "Business environment", "Invoices, stock, an executive overview, templates and an assets hub, offline."],
    ["palette", "Brand tools", "Logo, letterhead, stamp, flyer: tell Simrah about your business and it designs them."],
    ["rocket", "Marketing and social", "Posts, adverts and captions written for your customers."],
    ["sparkle", "Business coach", "Reads your numbers and tells you where the next naira is."],
    ["paper", "Office on your phone", "Writer, Sheets and Slides: open, edit and save Word, Excel and PowerPoint."],
    ["file", "Open any document", "PDF, Word, Excel, PowerPoint and text open in their own view, ready to edit, and Simrah can be your phone's default app for them."],
    ["image", "Image tools", "Passport photos, compress to any size, remove backgrounds, watermark."],
    ["compass", "CV Studio", "14 designs, tailored to each job, with a cover letter and interview practice."],
    ["scale", "Simrah Law", "Plain-language guidance on contracts, rights and paperwork."]] },
  live: { name: "Live", tone: "white", line: "Faith, health and home, looked after daily.", tiles: [
    ["quran", "The Qur'an", "Uthmani and IndoPak calligraphy, Mushaf mode and 100+ world-renowned reciters."],
    ["library", "Islamic Library", "Books on fiqh, seerah, aqidah and character, two tafsirs, the hadith collections and lectures, by subject."],
    ["mosque", "Deen Academy and Deen Tools", "Every Islamic subject with certificates; qibla, zakat, tasbih and duas."],
    ["heart", "Medical Desk", "Symptom checks, medicines, lab results and nursing tools in plain words."],
    ["flame", "Chef Simrah", "Meals from what you have, with prices that fit your budget."],
    ["tv", "Live TV, sports and radio", "Free news and documentaries, live football and every league, Arewa24, Saira Movies, Algaita TV and radio, with a player that adapts to your data."],
    ["globe", "Translate and Identify", "24 languages, and snap a plant, insect or fish to learn what it is."],
    ["group", "Together", "Study circles, marriage and family learning, and WhatsApp with Simrah."]] },
};
const ICON_FALLBACK = { bowl: "heart" };

/** One phone, three real screens, captured from the running app. */
const SHOTS = { learn: "Simrah School: exam tutorials for WAEC, NECO, JAMB and IJMB", earn: "Simrah Business account home with sales, customers and tools", live: "Simrah My Deen with prayer times, azkar and the Qur'an" };
const SCREENS = Object.fromEntries(Object.entries(SHOTS).map(([k, alt]) => [k, () => h("img", { class: "sm-shot", src: `/brand/shots/${k}.jpg?v=2.16.2`, alt, width: 390, height: 844, decoding: "async" })]));

export async function landing({ main }) {
  const app = state.config.appName;
  const who = state.config.assistantName;
  document.title = `${app} | Your AI assistant, with the tools built in`;
  if (!document.querySelector("#landing-v3")) document.head.append(h("link", { id: "landing-v3", rel: "stylesheet", href: "/css/landing-v3.css?v=2.16.2" }));
  main.className = "landing sm";
  const join = state.config.openSignup ? "Start free" : "Join with an invitation";
  const support = state.config.support || {};
  const installed = isStandalone();
  const deenOn = state.config.features?.myDeen !== false;
  const getApp = (cls = "") => (installed ? null : h("button", { class: "btn " + cls, type: "button", onclick: () => installApp() }, icon("download"), "Get the app"));
  const plansBox = h("div", { class: "sm-plans" });
  const envBox = h("div", { class: "sm-envs" });
  if (!document.getElementById("v222-style")) document.head.append(h("link", { id: "v222-style", rel: "stylesheet", href: "/css/v222.css?v=2.22.0" }));

  // The switch: Learn, Earn, Live. It turns by itself every few seconds until someone taps it.
  const phone = h("div", { class: "sm-phone-body" });
  const tabs = h("div", { class: "sm-switch", role: "tablist", "aria-label": "See Simrah in each part of your life" });
  const hero = h("section", { class: "sm-hero" });
  let current = "learn", timer = 0;
  const show = (k, manual) => {
    current = k;
    if (manual) clearInterval(timer);
    hero.dataset.world = k;
    tabs.replaceChildren(...Object.entries(WORLDS).map(([id, w]) => h("button", { type: "button", role: "tab", class: id === k ? "on" : "", "aria-selected": String(id === k), onclick: () => show(id, true) }, w.name)));
    phone.replaceChildren(SCREENS[k]());
    phone.classList.remove("swap"); void phone.offsetWidth; phone.classList.add("swap");
  };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const order = ["learn", "earn", "live"];
  show("learn");
  if (!reduce) timer = setInterval(() => { if (!document.body.contains(hero)) return clearInterval(timer); show(order[(order.indexOf(current) + 1) % 3]); }, 4200);

  hero.append(
    h("div", { class: "sm-stars", "aria-hidden": "true" }),
    h("header", { class: "sm-nav" }, h("div", { class: "sm-wrap sm-nav-in" }, brand(app, { cls: "sm-brand" }),
      h("nav", null, h("a", { href: "#worlds", class: "sm-hide" }, "What's inside"), h("a", { href: "#business", class: "sm-hide" }, "For business"), 
        h("a", { href: "/login", "data-link": "", class: "sm-signin" }, "Sign in")))),
    h("div", { class: "sm-wrap sm-hero-grid" },
      h("div", { class: "sm-hero-text" },
        productOf(state.config.company, { cls: "hero-by", size: 128 }), // v2.43 the Haidar IT Solutions badge, back on top
        h("h1", { "aria-label": "Ask. Create. Done." }, h("span", { class: "w1" }, "Ask."), h("span", { class: "w2" }, "Create."), h("span", { class: "w3" }, "Done.")),
        h("p", { class: "sm-one" }, "One chat. Every tool. Even offline."),
        h("p", { class: "sm-lead" }, `Tell ${who} what you need. She scans and signs your documents, makes your passport photo, drafts your letters, builds your CV, answers your questions and runs your business tools, all in one chat that remembers you. Plus school and JAMB, Academic Research, a Business workspace, and the Qur'an with 100+ reciters.`),
        h("div", { class: "sm-cta" }, h("a", { class: "btn big sm-primary", href: "/join", "data-link": "" }, join, icon("next")), getApp("big sm-ghost")),
        h("ul", { class: "sm-trust" }, ["Free to start", "Tools work offline", "Files stay on your phone", "Made for Nigeria"].map((x) => h("li", null, icon("check"), x)))),
      h("div", { class: "sm-stage" },
        h("div", { class: "sm-glow", "aria-hidden": "true" }),
        h("div", { class: "sm-phone" }, phone),
        tabs,
        h("div", { class: "sm-face", "aria-hidden": "true" }, companionFace(64)))));

  const worldSection = h("section", { class: "sm-sec", id: "worlds" }, h("div", { class: "sm-wrap" },
    h("h2", { class: "sm-h2" }, "Everything you need, in one place"),
    h("p", { class: "sm-sub" }, "No more switching between apps. The same companion knows your school, your shop and your prayers."),
    ...Object.entries(WORLDS).map(([id, w]) => h("div", { class: `sm-world w-${id}` },
      h("div", { class: "sm-world-head" }, h("h3", null, w.name), h("p", null, w.line)),
      h("div", { class: "sm-tiles" }, w.tiles.filter(([, n]) => deenOn || !/Deen|Qur|Hadith/.test(n)).map(([ic, n, d]) => h("article", { class: "sm-tile" }, h("span", { class: "sm-tile-ic" }, icon(ICON_FALLBACK[ic] || ic)), h("div", null, h("b", null, n), h("small", null, d)))))))));

  const business = h("section", { class: "sm-biz", id: "business" }, h("div", { class: "sm-wrap sm-biz-grid" },
    h("div", null,
      h("h2", null, "Run your business with a companion that never sleeps"),
      h("p", { class: "sm-biz-lead" }, "Open a Business account and tell Simrah about your business once. It designs your logo, letterhead, stamp and flyers, writes your adverts and posts, keeps your books, and studies your numbers to find where the next naira is."),
      h("ul", { class: "sm-biz-list" }, [["chart", "Executive overview", "Revenue trend, margin, unpaid invoices, stock value, goals and usage at a glance."], ["file", "Templates and generators", "Pitch deck, SOP, 12-month cashflow planner, proposal, contract and marketing copy."], ["palette", "Brand items made for you", "Logo, letterhead, stamp and flyers designed to match your business."], ["crescent", "Deen and every Simrah feature", "Prayer times, the Qur'an and more, from one app switcher."]].map(([ic, t, d]) => h("li", null, h("span", { class: "sm-biz-ic" }, icon(ic)), h("span", null, h("b", null, t), h("small", null, d))))),
      h("a", { class: "btn big sm-gold", href: "/join?type=business", "data-link": "" }, "Open a Business account", icon("next"))),
    h("div", { class: "sm-brand-stack", "aria-hidden": "true" },
      h("div", { class: "sb-letter" }, h("i", null), h("b", null, "Amina Fabrics"), h("span", null), h("span", null), h("span", { class: "short" })),
      h("div", { class: "sb-stamp" }, h("b", null, "AMINA FABRICS"), h("small", null, "KANO · NIGERIA")),
      h("div", { class: "sb-flyer" }, h("small", null, "Eid collection"), h("b", null, "20% off every Ankara"), h("span", null, "Order on WhatsApp")))));

  const one = h("section", { class: "sm-sec sm-one-sec" }, h("div", { class: "sm-wrap sm-one-grid" },
    h("div", { class: "sm-one-copy" }, h("h2", { class: "sm-h2 left" }, "Just ask. It's done."), h("p", { class: "sm-sub left" }, `${who} answers with the app's own tools first, right on your phone, and uses AI only when it's needed. She remembers how you like things done, so you never start from zero.`),
      h("div", { class: "sm-cta" }, h("a", { class: "btn big sm-primary", href: "/join", "data-link": "" }, icon("chat"), `Start chatting with ${who}`))),
    h("div", { class: "sm-chat" }, [["me", "Compress my passport photo to 50 KB"], ["ai", "Done on your phone: passport-50kb.jpg (50 KB). Save or share it."], ["me", "Make these receipts one PDF"], ["ai", "Your 3-page PDF is ready, and saved in Simrah Docs."], ["me", "How much should I charge for 20 school bags?"], ["ai", "Your cost is ₦6,200 a bag. At 35% margin that is ₦9,500. Want a price list in Sheets?"]].map(([w, t]) => h("p", { class: "sm-msg " + w }, t)))));

  const plans = h("section", { class: "sm-sec", id: "plans" }, h("div", { class: "sm-wrap" },
    h("h2", { class: "sm-h2" }, "Simple plans"), h("p", { class: "sm-sub" }, "Everyone starts free. Upgrade when you need more."), plansBox,
    h("h3", { class: "sm-h3" }, "A plan for every environment"), envBox,
    h("p", { class: "sm-center" }, h("a", { href: "/plans", "data-link": "" }, "Compare all plans ", icon("next")))));

  const final = h("section", { class: "sm-final" }, h("div", { class: "sm-wrap" },
    h("h2", null, "Ask. Create. Done."), h("p", null, "Your AI assistant, with the tools built in."),
    h("div", { class: "sm-cta center" }, h("a", { class: "btn big sm-gold", href: "/join", "data-link": "" }, join, icon("next"))),
    installed ? null : h("div", { class: "sm-get" }, h("small", null, "Free, no app store, works offline"), downloadButtons("on-dark")),
    h("p", { class: "sm-small sm-seo" }, "Explore: ", ...[["/features/ai-chat", "AI chat in Hausa"], ["/features/waec-neco-jamb", "WAEC & JAMB prep"], ["/features/university-courses", "Course code lessons"], ["/features/docs-pdf", "PDF tools"], ["/features/cv-studio", "CV maker"], ["/features/research", "Research"], ["/features", "All features"], ["/courses", "Free courses"]].flatMap(([href, t], i) => [i ? " · " : "", h("a", { href }, t)])),
    h("p", { class: "sm-small" }, "Schools, employers and organisations: ", h("a", { href: "/organization-login", "data-link": "" }, "organisation sign-in"), " · ", h("a", { href: "/join?org=1", "data-link": "" }, "join your organisation"), " · ", h("a", { href: "/support", "data-link": "" }, "talk to us"))));

  const foot = h("footer", { class: "sm-foot" }, h("div", { class: "sm-wrap" },
    h("div", { class: "foot-brand" }, productOf(state.config.company), h("span", { class: "muted small" }, `© ${new Date().getFullYear()} ${state.config.company || "Haidar IT Solutions"} · ${app}`)),
    h("span", null, [h("a", { href: "/features" }, "All features"), h("a", { href: "/courses" }, "Free courses"), h("a", { href: "/support", "data-link": "" }, "Help"), h("a", { href: "/privacy", "data-link": "" }, "Privacy"), h("a", { href: "/organization-login", "data-link": "" }, "For organisations"), h("button", { class: "linklike", type: "button", onclick: () => askCompanion("How do I contact support?") }, `Ask ${who}`),
      support.phone && h("a", { href: `tel:${support.phone.replace(/[^\d+]/g, "")}` }, support.phone), support.email && h("a", { href: `mailto:${support.email}` }, support.email)].filter(Boolean).flatMap((x, i) => (i ? [" · ", x] : [x])))));

  // v2.24 plans are no longer on the home page (they stay on /plans and inside the app).
  void plans;
  main.replaceChildren(hero, worldSection, business, one, final, foot);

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
      h("p", { class: "tiny muted", style: { marginTop: "14px" } }, "Computer: Chrome or Edge. Android: Chrome, Samsung Internet or Edge. iPhone and iPad: Safari (iOS 16.4+ for reminders)."))));
}
