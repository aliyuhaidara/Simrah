// v2.96 Scam Shield: paste it, read the signs, know the next step. Everything happens on the phone.
import { h, icon } from "../ui.js";
import { act, frame } from "../everyday/kit.js";
import { checkScam, DONE } from "../everyday/scamRules.js";

const TRY = [["A blocked card", "Dear customer, your ATM card has been BLOCKED. Kindly call 0801 234 5678 now and give your 16 digit card number and PIN to update your BVN."], ["A quick job", "Work from home! Earn N15,000 daily liking videos. No experience needed. Pay N3,500 registration fee to start today."], ["A grant link", "FG Palliative Fund 2026: every citizen gets N50,000. Apply before it closes: https://palliative-grant.xyz/claim Forward to 10 groups to be approved."]];
const SAY = { high: ["Stop. This looks like a scam", "Don't reply, don't tap the link and don't pay."], care: ["Be careful with this one", "Check it another way before you do anything."], none: ["We found no known sign", "That doesn't prove it is real. New tricks appear all the time."] };

/** The words that gave it away, underlined in the message itself. */
function marked(text, signs) {
  const spots = signs.filter((s) => s.words).map((s) => { const i = text.replace(/\s/g, " ").indexOf(s.words); return i < 0 ? null : [i, i + s.words.length]; }).filter(Boolean).sort((a, b) => a[0] - b[0]), out = []; let at = 0;
  for (const [a, b] of spots) { if (a < at) continue; out.push(text.slice(at, a), h("mark", null, text.slice(a, b))); at = b; } out.push(text.slice(at)); return h("blockquote", { class: "sc-said" }, out);
}
export async function scam({ main, setTitle, query }) {
  setTitle("Scam Shield", "/apps"); frame(main, "scam");
  const box = h("textarea", { class: "input", rows: 5, id: "sc-text", maxlength: 8000, placeholder: "Paste the message, link, job offer or what the caller said" }), out = h("div", { "aria-live": "polite" });
  const check = () => {
    const text = box.value.trim(); if (!text) { box.focus(); return; } const r = checkScam(text), [t, d] = SAY[r.level], real = r.links.filter((l) => l.official);
    out.replaceChildren(h("section", { class: `sc-result ${r.level}`, tabindex: "-1" }, h("h2", null, t), h("p", null, d), r.signs.length ? marked(text, r.signs) : null,
      r.signs.length ? h("ul", { class: "sc-signs" }, r.signs.map((s) => h("li", null, h("b", null, s.seen), h("p", null, s.why)))) : null, real.length ? h("p", { class: "sc-real" }, `${real.map((l) => l.host).join(" and ")} is a real company address. That alone doesn't make the message genuine.`) : null,
      h("h3", null, "Before you act"), h("ol", { class: "ev-steps" }, h("li", null, "Ring the person or company on a number you already had, not one in the message."), h("li", null, "Never read out an OTP, PIN, password or CVV."), h("li", null, "Tell one person you trust. Scams fall apart when somebody else hears them."))));
    out.firstChild.focus({ preventScroll: true }); out.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };
  main.replaceChildren(h("header", { class: "ev-head" }, h("h1", null, "Is it a scam?"), h("p", null, "Paste it here. It is checked on your phone and never sent to us.")),
    h("div", { class: "ev-field" }, h("label", { for: "sc-text" }, "What did they send you?"), box),
    h("div", { class: "ev-row" }, act("Check it", check, { ic: "eye", cls: "ev-main" }), navigator.clipboard?.readText ? act("Paste", async () => { try { box.value = await navigator.clipboard.readText(); } catch { box.focus(); return; } check(); }, { cls: "soft", ic: "copy" }) : null), out,
    h("section", { class: "ev-sec" }, h("h2", null, "See how it works"), h("div", { class: "ev-chips" }, TRY.map(([t, x]) => h("button", { type: "button", onclick: () => { box.value = x; check(); } }, t)))),
    h("section", { class: "ev-sec" }, h("h2", null, "It already happened"), h("p", { class: "muted" }, "Minutes matter. Open the one that fits."), ...Object.values(DONE).map(([t, steps]) => h("details", { class: "ev-fold" }, h("summary", null, t), h("ol", { class: "ev-steps" }, steps.map((s) => h("li", null, s)))))),
    h("section", { class: "ev-sec" }, h("h2", null, "Report it"), h("a", { class: "ev-line", href: "https://nccc.npf.gov.ng/ereport", target: "_blank", rel: "noopener" }, icon("shield"), h("span", null, h("b", null, "Police National Cybercrime Centre"), h("small", null, "Report online at nccc.npf.gov.ng")), icon("next"))));
  if (query?.get("text")) { box.value = query.get("text").slice(0, 8000); check(); }
}
