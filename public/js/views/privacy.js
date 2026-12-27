// v1.41 The privacy policy: Google Play and the App Store ask for its address, and Me links to it. Written from what
// the app actually does; the administrator should read it and adjust it before publishing the store listings.
import { state } from "../main.js";
import { h } from "../ui.js";

export async function privacy({ main, setTitle }) {
  setTitle("Privacy policy", state.user ? "/me" : "/");
  const c = state.config;
  const company = c.company || "Haidar IT Solutions";
  const app = c.appName;
  const email = c.support?.email;
  const sec = (title, ...body) => h("section", null, h("h3", null, title), ...body.map((b) => (typeof b === "string" ? h("p", null, b) : b)));
  const list = (...items) => h("ul", null, items.map((i) => h("li", null, i)));
  main.className = "main privacy-page";
  main.replaceChildren(h("article", { class: "card stack", style: { maxWidth: "760px", margin: "0 auto" } },
    h("h2", { class: "page-title" }, "Privacy policy"),
    h("p", { class: "muted small" }, `${app} is a product of ${company}. This policy covers the website and the Android and iPhone apps, which open the same service.`),
    sec("What we keep",
      list(
        "Your account: name, email address, a scrambled form of your password (never the password itself), and a phone number if you add one.",
        "Your profile: the kind of learner you are, your school or work, your goals and preferences, so lessons and advice fit you.",
        "What you upload and make: course material, photos of questions, notes, answers, marks, progress, certificates, and My Deen records such as prayers you tick.",
        "Your chats with Simrah AI and what she remembers about you: compressed and encrypted with a key of your own, so they come back if you clear your browser. Nobody sees them in the app but you. When you ask something, the parts that help answer it go to the AI service with your question. Delete one chat, all chats or the whole memory in Simrah AI → Chat settings, or keep chats only on your phone.",
        "Payments, if you buy a plan on the website: Paystack handles your card or bank details. We keep the plan, the amount and the date, not your card.",
        "Basic records of use, such as when you were last active, to keep the service working and safe.")),
    sec("What stays on your phone",
      "Your location, used to work out prayer times and the qibla, is used on your phone and is not sent to us. Courses you keep for offline use are stored on your phone."),
    sec("Who else handles your data",
      list(
        c.ai?.enabled ? `The AI service that writes lessons and answers questions receives the text it needs for that.${c.ai.trains ? " That provider may use what it receives to improve its AI models, so leave out anything confidential." : ""}` : "AI features, when switched on, send the text they need to the AI service that answers.",
        "Speech to text: when you use a microphone button, your phone's speech service (Google on Android, Apple on iPhone) turns your words into text.",
        "Notifications go through Google (Android and the website) or Apple (iPhone) so they reach your phone.",
        "Email is sent through our mail provider. Payments go through Paystack.")),
    "We don't sell your data or show advertising.",
    sec("Who can see it",
      "Your files, lessons and answers are private to your account. Administrators can open them only to give support or remove content that breaks the rules, and every such access is logged. A course you choose to share in the Library shares its lessons and questions only, never your progress."),
    sec("Children",
      "Secondary school learners can use the app. A parent or guardian can receive a weekly progress report when the learner turns it on, and can stop it from the link in any report."),
    sec("Deleting your data",
      `Delete your whole account at any time from Profile → Personal details → Delete my account, in the app or on the website. This removes your account, uploads, progress and records for good, and cancels a paid plan first. Payment records are kept for accounting, without your name or email.${email ? ` You can also ask us at ${email}.` : ""}`),
    sec("Contact",
      `${company}${email ? ` · ${email}` : ""}${c.support?.phone ? ` · ${c.support.phone}` : ""}${c.support?.website ? ` · ${c.support.website}` : ""}`),
    h("p", { class: "tiny muted" }, "Last updated 23 December 2026.")));
}
