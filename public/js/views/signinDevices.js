// v3.6 Profile → Sign-in and devices. Where the account is open (and closing any of them), the fingerprint or face, two-step
// sign-in with its backup codes, the password, and the last few sign-ins. The server side is src/routes/signin.js.
import { api } from "../api.js";
import { state } from "../main.js";
import { confirmDialog, h, icon, plural, sheet, toast } from "../ui.js";
import { addPasskey, canPasskey, forgetHere, passkeyError, passkeyName } from "../signin/passkey.js";
import { againButton, codeBox, errorLine, field } from "../signin/shell.js";

const HOW = { password: "with the password", code: "with a code by email", "two-step": "with the password and a code", passkey: "with fingerprint or face", google: "with Google", microsoft: "with Microsoft", signup: "when the account was made", reset: "after a new password", organisation: "through an organisation", admin: "by an administrator" };
const PIC = { phone: "phone", tablet: "phone", computer: "laptop" };
const ago = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000), d = new Date(iso); if (m < 2) return "just now"; if (m < 60) return `${m} min ago`; if (m < 1440 && d.getDate() === new Date().getDate()) return `today at ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`; if (m < 2880) return "yesterday"; return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) }); };
/** A row leaving the list: it slides out and the ones below close up. */
const leave = async (el) => { if (matchMedia("(prefers-reduced-motion: reduce)").matches || !el.animate) return; const s = { height: `${el.offsetHeight}px`, opacity: 1, transform: "none" }; el.style.overflow = "hidden"; await el.animate([s, { ...s, opacity: 0, transform: "translateX(40px)", offset: .45 }, { height: "0px", opacity: 0, transform: "translateX(40px)", paddingBlock: 0 }], { duration: 320, easing: "cubic-bezier(.3,.7,.3,1)" }).finished.catch(() => {}); };

export async function signinDevices({ main, setTitle }) {
  setTitle("Sign-in and devices", "/me");
  if (!document.querySelector("#signin-style")) document.head.append(h("link", { id: "signin-style", rel: "stylesheet", href: "/css/signin.css?v=3.7.1" }));
  main.className = "main";
  const page = h("div", { class: "sd" }); main.replaceChildren(page);
  let d; try { d = await api.get("/api/me/signin", { noOffline: true }); } catch (e) { page.replaceChildren(h("p", { class: "notice" }, e.message)); return; }
  const here = await canPasskey();
  const part = (title, sub, ...kids) => h("section", { class: "sd-part" }, h("header", null, h("h2", null, title), sub ? h("p", null, sub) : null), ...kids);
  const list = (...rows) => h("div", { class: "sd-list" }, rows);
  const row = (ic, title, sub, end = null, cls = "") => h("div", { class: `sd-row ${cls}` }, h("span", { class: "sd-ico" }, icon(ic)), h("span", { class: "sd-text" }, h("b", null, title), sub ? h("small", null, sub) : null), end);
  const small = (label, tap, cls = "") => { const b = h("button", { class: `btn small ${cls || "soft"}`, type: "button" }, label); b.addEventListener("click", async () => { b.disabled = true; try { await tap(b); } catch (e) { toast(e.message); } b.disabled = false; }); return b; };

  /* ---------- devices ---------- */
  const devices = h("div");
  const drawDevices = () => {
    const now = d.devices.find((x) => x.current), rest = d.devices.filter((x) => !x.current);
    devices.replaceChildren(part("Where you're signed in", rest.length ? "Sign out any device you don't know or no longer use." : "Only on this device.",
      list(now ? row(PIC[now.kind], now.device, `Signed in ${ago(now.since)}`, h("span", { class: "sd-now" }, h("i"), "This device")) : null,
        ...rest.map((x) => { const el = row(PIC[x.kind], x.device, `Last used ${ago(x.last)}`, small("Sign out", async () => { const r = await api.del(`/api/me/sessions/${encodeURIComponent(x.id)}`); await leave(el); d.devices = r.devices; drawDevices(); toast(`${x.device} is signed out`); })); return el; })),
      rest.length > 1 ? h("button", { class: "btn soft block", type: "button", onclick: async () => { if (!(await confirmDialog(`Sign out of ${plural(rest.length, "other device")}?`, "You stay signed in here. The others need to sign in again.", "Sign them out", "hold"))) return; try { const r = await api.del("/api/me/sessions"); d.devices = r.devices; drawDevices(); toast(`Signed out of ${plural(r.ended, "device")}`); } catch (e) { toast(e.message); } } }, "Sign out everywhere else") : null));
  };

  /* ---------- fingerprint or face ---------- */
  const keys = h("div");
  const drawKeys = () => {
    if (!d.offers.passkey && !d.passkeys.length) return keys.replaceChildren();
    const add = here && d.offers.passkey ? small(d.passkeys.length ? "Add this device" : "Turn on", async () => { try { d.passkeys = (await addPasskey(await name())).passkeys; drawKeys(); toast("Done. Next time, choose it on the sign-in page"); } catch (e) { toast(passkeyError(e)); } }, "main") : null;
    keys.replaceChildren(part(passkeyName(), "Opens Simrah with your finger, your face or the screen lock, with nothing to type. It stays on your device.",
      list(...d.passkeys.map((k) => { const el = row("fingerprint", k.label, k.last ? `Last used ${ago(k.last)}` : `Added ${ago(k.added)}`, small("Remove", async () => { if (!(await confirmDialog("Remove it?", `${k.label} will need the password or a code from now on.`, "Remove", true))) return; const r = await api.del(`/api/me/passkeys/${encodeURIComponent(k.id)}`); await leave(el); d.passkeys = r.passkeys; if (!r.passkeys.length) forgetHere(); drawKeys(); })); return el; }),
        add ? row("plus", d.passkeys.length ? "Another device" : "Not set up yet", d.passkeys.length ? "Set it up on the one you are holding" : "Takes a few seconds", add) : !d.passkeys.length ? row("info", "Not available here", "This phone or browser doesn't offer it to web pages. Try Chrome or Safari on a phone with a screen lock.") : null)));
  };
  const name = async () => (await import("./auth.js?v=3.7.1")).deviceName();

  /* ---------- two steps ---------- */
  const two = h("div");
  const showCodes = (codes) => sheet("Your backup codes", (close) => h("div", { class: "sd-codes" }, h("p", null, "Each works once, when you can't open your email. Keep them somewhere other than this phone. They are shown only now."),
    h("ol", null, codes.map((c) => h("li", null, c))),
    h("div", { class: "row wrap" }, small("Copy", async (b) => { await navigator.clipboard.writeText(codes.join("\n")); b.replaceChildren(icon("check"), "Copied"); }), small("Save as a file", async () => { const a = h("a", { href: URL.createObjectURL(new Blob([`${state.config.appName} backup codes\n\n${codes.join("\n")}\n`], { type: "text/plain" })), download: "simrah-backup-codes.txt" }); document.body.append(a); a.click(); a.remove(); })),
    h("button", { class: "btn block", type: "button", onclick: () => close(true) }, "I've kept them")));
  /** Proves it is them: a fresh code by email, or the password. */
  const turnOn = () => sheet("Turn on two-step sign-in", (close) => {
    const err = errorLine(), slot = h("div", { class: "si-step" }), box = h("div", { class: "si si-inline" }, slot);
    const begin = async (b) => { b.disabled = true; try { const r = await api.post("/api/me/twostep/start", {}, { noOffline: true }); ask(r); } catch (e) { err.show(e.message); b.disabled = false; } };
    const ask = (r) => { let ticket = r.ticket; const code = codeBox(async (v) => { err.show(""); try { const x = await api.post("/api/me/twostep", { ticket, code: v }, { noOffline: true }); code.ok(); d.twoStep = x.twoStep; drawTwo(); setTimeout(() => { close(true); showCodes(x.codes); }, 350); } catch (e) { err.show(e.message); code.wrong(); } });
      const again = againButton(45, async () => { try { ticket = (await api.post("/api/me/twostep/start", {}, { noOffline: true })).ticket; again.start(45); toast("A new code is on its way"); } catch (e) { err.show(e.message); again.start(30); } });
      slot.replaceChildren(h("p", { class: "si-say" }, icon("mail"), h("span", null, `Type the code we sent to ${r.email}.`)), code, err, again); code.focus(); };
    const go = h("button", { class: "btn block", type: "button" }, "Send me a code"); go.addEventListener("click", () => begin(go));
    slot.replaceChildren(h("p", null, "On a device it hasn't seen, Simrah will ask for your password and then a code from your email. Someone who learns your password still can't get in."), h("p", { class: "muted small" }, "First, a code to be sure your email reaches you."), err, go); return box;
  });
  const sure = (title, text, label, run) => sheet(title, (close) => { const f = field("Your password", { type: "password", name: "password", autocomplete: "current-password" }, "lock"), err = errorLine();
    const form = h("form", { class: "si-step", onsubmit: async (e) => { e.preventDefault(); try { await run({ password: f.input.value }); close(true); } catch (x) { err.show(x.message); } } }, h("p", null, text), f, err, h("button", { class: "btn block", type: "submit" }, label)); return h("div", { class: "si si-inline" }, form); });
  const drawTwo = () => {
    const on = d.twoStep.on;
    two.replaceChildren(part("Two-step sign-in", "Your password, then a code from your email, on any device it hasn't seen before.",
      list(row("shield", on ? "On" : "Off", on ? `${plural(d.twoStep.backup, "backup code")} left` : d.mail ? "Recommended if you use the wallet or keep private notes" : "Needs this site's email to be set up first",
        on ? small("Turn off", () => sure("Turn off two-step sign-in", "Your password alone will be enough again.", "Turn it off", async (b) => { d.twoStep = (await api.post("/api/me/twostep/off", b, { noOffline: true })).twoStep; drawTwo(); toast("Two-step sign-in is off"); })) : d.mail ? small("Turn on", turnOn, "main") : null, on ? "is-on" : ""),
      on ? row("key", "Backup codes", "Making new ones stops the old ones", small("New codes", () => { let codes; return sure("Make new backup codes", "The old ones stop working.", "Make new codes", async (b) => { const r = await api.post("/api/me/twostep/backup", b, { noOffline: true }); d.twoStep = r.twoStep; codes = r.codes; drawTwo(); }).then((ok) => ok && codes && showCodes(codes)); })) : null)));
  };

  drawDevices(); drawKeys(); drawTwo();
  const pw = part("Password", null, list(h("button", { class: "sd-row", type: "button", onclick: async () => { const m = await import("./me.js"); if (await m.changePassword()) { d = await api.get("/api/me/signin", { noOffline: true }); drawDevices(); } } }, h("span", { class: "sd-ico" }, icon("lock")), h("span", { class: "sd-text" }, h("b", null, "Change your password"), h("small", null, "Every other device is signed out when you do")), icon("next"))));
  const recent = d.recent.length ? h("details", { class: "sd-recent" }, h("summary", null, "Recent sign-ins", icon("down")), h("ul", null, d.recent.map((r) => h("li", null, h("b", null, r.device), h("span", null, `${HOW[r.method] || ""}, ${ago(r.at)}`))))) : null;
  page.replaceChildren(...[devices, keys, two, pw, recent].filter(Boolean));
}
