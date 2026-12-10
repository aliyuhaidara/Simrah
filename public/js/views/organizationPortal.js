// Simrah organization workspace v2.17: a small app of its own for an organization's administrator.
// Five tabs: Home, Learners, Services, Share and Account. No learner profile, no learner navigation.
import { api } from "../api.js";
import { go, signOut, state } from "../main.js";
import { h, icon, sheet, toast } from "../ui.js";
import { copyText, linkCard } from "../orgShare.js";

const money = (n) => `₦${Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const when = (iso) => iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
const initials = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const TABS = [["home", "Home", "home"], ["learners", "Learners", "group"], ["services", "Services", "sparkle"], ["share", "Share", "share"], ["account", "Account", "user"]];

export async function organizationPortal({ main, params, query }) {
  const token = location.hash.slice(1);
  const code = encodeURIComponent(params.code);
  const signedIn = !!state.user;
  const isSimrahAdmin = state.user?.role === "admin";
  main.className = "main oa-main";
  document.title = `Organization workspace · ${state.config?.appName || "Simrah"}`;
  let data, tab = TABS.some((t) => t[0] === params.tab) ? params.tab : "home", message = "";
  const load = async () => { data = await api.post(`/api/organizations/${code}/portal`, { token }, { noOffline: true }); };
  try { await load(); }
  catch (e) {
    main.replaceChildren(h("div", { class: "oa-gate" }, h("section", { class: "og-card empty" }, icon("shield"), h("h1", { class: "h3" }, "Organization access required"),
      h("p", { class: "muted" }, token ? e.message : "Sign in with your organization ID and the username and password your Simrah administrator gave you."),
      h("a", { class: "btn", href: "/login", "data-link": "" }, "Sign in"))));
    return;
  }

  const pending = () => data.requests.filter((r) => r.status === "pending");
  const refresh = async (quiet) => { try { await load(); draw(); if (!quiet) toast("Up to date."); } catch (e) { toast(e.message); } };
  const show = (next) => {
    tab = next; draw(); window.scrollTo(0, 0);
    history.replaceState(history.state, "", `/o/${code}${next === "home" ? "" : "/" + next}${token ? "#" + token : ""}`);
  };
  const act = async (button, fn) => { button.disabled = true; try { await fn(); } catch (e) { toast(e.message); } finally { button.disabled = false; } };
  const logo = (p, cls) => p.logoUrl || p.logo ? h("img", { class: cls, src: p.logoUrl || p.logo, alt: `${p.organization} logo` }) : h("span", { class: cls }, icon("building"));
  const bar = (pct) => h("div", { class: "og-bar", role: "progressbar", "aria-valuenow": String(pct), "aria-valuemin": "0", "aria-valuemax": "100" }, h("i", { style: { width: `${pct}%` } }));
  const pctOf = (l) => l.totalLessons ? Math.round(l.completedLessons / l.totalLessons * 100) : 0;

  /* ---------- sheets: add a learner, issue a code, buy seats ---------- */
  const addLearner = () => sheet("Add a learner", (close) => {
    const p = data.program, note = h("div");
    const f = (label, attrs) => { const input = h("input", { class: "input", required: true, ...attrs }); return [h("label", { class: "field" }, h("span", null, label), input), input]; };
    const [a, name] = f("Full name", { maxlength: 80, autocomplete: "off", placeholder: "Learner's full name" });
    const [b, email] = f("Email", { type: "email", maxlength: 200, autocomplete: "off", placeholder: "learner@example.com" });
    const [c, user] = f("Username", { minlength: 3, maxlength: 32, autocomplete: "off", placeholder: "Used with the organization ID to sign in" });
    const [d, phone] = f("Phone", { type: "tel", autocomplete: "off", placeholder: "+234 803 123 4567" });
    const go_ = h("button", { class: "btn big", type: "button", disabled: p.seatCredits < 1 }, icon("user"), "Create account");
    go_.addEventListener("click", () => {
      if (![name, email, user, phone].every((i) => i.reportValidity())) return;
      act(go_, async () => {
        const r = await api.post(`/api/organizations/${code}/create-learner`, { token, name: name.value, email: email.value, username: user.value, phone: phone.value }, { noOffline: true });
        const details = `Organization ID: ${r.learner.organizationId}\nUsername: ${r.learner.username}\nTemporary password: ${r.learner.temporaryPassword}`;
        note.replaceChildren(h("div", { class: "og-notice" }, h("b", null, "Account created. Copy these details now"), h("pre", { class: "oa-pre" }, details),
          h("button", { class: "btn soft", type: "button", onclick: async () => toast((await copyText(details)) ? "Sign-in details copied." : "Select the details above and copy them.") }, icon("copy"), "Copy details")));
        name.value = email.value = user.value = phone.value = "";
        await load(); draw();
      });
    });
    return h("div", { class: "stack" }, h("p", { class: "small muted" }, p.seatCredits < 1 ? "There are no prepaid seats left. Buy seats first." : `Uses one prepaid seat (${p.seatCredits} left). The temporary password is shown once.`), a, b, c, d, go_, note);
  });
  const issueCode = () => sheet("One-use sign-up code", (close) => {
    const p = data.program, out = h("div");
    const make = h("button", { class: "btn big", type: "button", disabled: p.seatCredits < 1 }, icon("key"), "Issue a code");
    make.addEventListener("click", () => act(make, async () => {
      const r = await api.post(`/api/organizations/${code}/signup-codes`, { token }, { noOffline: true });
      out.replaceChildren(h("div", { class: "og-notice" }, h("b", { class: "oa-code" }, r.code), h("span", null, `Expires ${when(r.expiresAt)}`),
        h("button", { class: "btn soft", type: "button", onclick: async () => toast((await copyText(r.code)) ? "Code copied." : "Select the code and copy it.") }, icon("copy"), "Copy code")));
      await load(); draw();
    }));
    return h("div", { class: "stack" }, h("p", { class: "small muted" }, `Reserves one seat, works once and expires after 30 days. ${p.activeSignupCodes || 0} unused code${p.activeSignupCodes === 1 ? "" : "s"} · ${p.seatCredits} seat${p.seatCredits === 1 ? "" : "s"} left.`), make, out);
  });
  const buySeats = () => sheet("Buy learner seats", (close) => {
    const p = data.program;
    const email = h("input", { class: "input", type: "email", required: true, maxlength: 180, placeholder: "Billing email for the receipt", value: state.user?.email || "" });
    const count = h("input", { class: "input", type: "number", min: 1, max: 500, step: 1, value: 1, required: true, "aria-label": "Number of seats" });
    const pay = h("button", { class: "btn big", type: "button", disabled: !data.billingEnabled }, icon("card"), "Pay for seats");
    pay.addEventListener("click", () => { if (!email.reportValidity() || !count.reportValidity()) return; act(pay, async () => { const r = await api.post(`/api/organizations/${code}/seats`, { token, email: email.value, seats: Number(count.value) }, { noOffline: true }); location.href = r.url; }); });
    return h("div", { class: "stack" }, h("p", { class: "small muted" }, `Each seat is a one-off ${money(p.seatPriceNgn)} for the full programme and includes starter AI credit.`),
      !data.billingEnabled ? h("div", { class: "og-notice" }, "Payments are not enabled during the free pilot. Learners can still use this programme.") : null,
      h("label", { class: "field" }, h("span", null, "Billing email"), email), h("label", { class: "field" }, h("span", null, `Seats · ${money(p.seatPriceNgn)} each`), count), pay);
  });

  /* ---------- tabs ---------- */
  const homeTab = () => {
    const p = data.program, L = data.learners, funded = L.filter((l) => l.seatFunded).length;
    const done = L.reduce((n, l) => n + l.completedLessons, 0), all = L.reduce((n, l) => n + l.totalLessons, 0);
    const avg = all ? Math.round(done / all * 100) : 0, finished = L.filter((l) => l.courseCount && l.completedCourses === l.courseCount).length;
    const first = (state.user?.name || "").split(/\s+/)[0];
    const todo = [];
    if (pending().length) todo.push(["sparkle", `${pending().length} access request${pending().length === 1 ? "" : "s"} waiting`, "Learners asked for more Simrah features.", () => show("services"), "warn"]);
    if (!L.length) todo.push(["group", "Add your first learner", "Create an account or share the learner link.", addLearner, ""]);
    if (p.seatCredits < 1) todo.push(["card", "No prepaid seats left", "Buy seats so new learners can join.", buySeats, "warn"]);
    const unfunded = L.filter((l) => !l.seatFunded).length;
    if (unfunded && p.seatCredits > 0) todo.push(["check", `${unfunded} learner${unfunded === 1 ? " has" : "s have"} no seat`, "Assign a seat to unlock their AI credit.", () => show("learners"), ""]);
    return h("div", { class: "oa-stack" },
      h("header", { class: "og-hero oa-hero" },
        h("div", { class: "og-hero-top" }, logo(p, "og-logo"), h("div", { class: "grow" }, h("p", { class: "eyebrow" }, first ? `Welcome, ${first}` : "Organization workspace"), h("h1", null, p.organization), h("p", { class: "og-sub" }, p.name))),
        h("div", { class: "og-chips" }, h("span", { class: "og-chip" }, icon("book"), `${p.courses.length} subject${p.courses.length === 1 ? "" : "s"}`), h("span", { class: "og-chip" }, icon("card"), `${p.seatCredits} seat${p.seatCredits === 1 ? "" : "s"} left`))),
      h("section", { class: "og-stats four" }, [[p.enrolled, "learners"], [funded, "seats in use"], [`${avg}%`, "average progress"], [finished, "completed"]].map(([n, l]) => h("div", { class: "og-stat" }, h("b", null, String(n)), h("span", null, l)))),
      h("section", { class: "oa-quick" }, [["user", "Add learner", addLearner], ["key", "Sign-up code", issueCode], ["share", "Share link", () => show("share")], ["card", "Buy seats", buySeats]].map(([ic, label, fn]) =>
        h("button", { class: "oa-q", type: "button", onclick: fn }, h("span", null, icon(ic)), label))),
      todo.length ? h("section", { class: "oa-stack" }, h("h2", { class: "oa-h" }, "Needs your attention"), ...todo.map(([ic, t, s, fn, tone]) => h("button", { class: `oa-todo ${tone}`, type: "button", onclick: fn }, h("span", { class: "og-ico" }, icon(ic)), h("span", null, h("b", null, t), h("small", null, s)), icon("next")))) : null,
      L.length ? h("section", { class: "oa-stack" }, h("div", { class: "og-head" }, h("h2", { class: "oa-h" }, "Learner progress"), h("button", { class: "oa-more", type: "button", onclick: () => show("learners") }, "See all")),
        h("div", { class: "og-card oa-list" }, ...L.slice(0, 5).map((l) => h("div", { class: "oa-row" }, h("span", { class: "og-av", "aria-hidden": "true" }, initials(l.name)), h("div", { class: "grow" }, h("b", null, l.name), bar(pctOf(l))), h("span", { class: "oa-pct" }, `${pctOf(l)}%`))))) : null,
      message ? h("div", { class: "og-notice" }, message) : null);
  };

  const search = h("input", { class: "input og-search", type: "search", placeholder: "Search learners", "aria-label": "Search learners" });
  const roster = h("div", { class: "og-roster" });
  const drawRoster = () => {
    const q = search.value.trim().toLowerCase();
    const rows = data.learners.filter((l) => !q || `${l.name} ${l.email} ${l.username || ""}`.toLowerCase().includes(q));
    roster.replaceChildren(...(rows.length ? rows.map((l) => {
      const assign = h("button", { class: "btn soft small", type: "button", disabled: l.seatFunded || data.program.seatCredits < 1 }, icon("plus"), l.seatFunded ? "Seat assigned" : data.program.seatCredits < 1 ? "Buy seats to fund" : "Assign a seat");
      assign.addEventListener("click", () => act(assign, async () => { data = await api.post(`/api/organizations/${code}/allocate`, { token, userId: l.id }, { noOffline: true }); draw(); toast("Seat assigned."); }));
      return h("article", { class: "og-person" },
        h("div", { class: "og-person-top" }, h("span", { class: "og-av", "aria-hidden": "true" }, initials(l.name)), h("div", { class: "grow" }, h("b", null, l.name), h("small", null, `${l.username || l.email}`)), h("span", { class: `og-pill ${l.seatFunded ? "good" : "warn"}` }, l.seatFunded ? "Seat" : "No seat")),
        bar(pctOf(l)), h("p", { class: "og-small og-muted" }, `${pctOf(l)}% · ${l.completedLessons}/${l.totalLessons} lessons · ${l.completedCourses}/${l.courseCount} subjects · ${l.wallet ? money(l.wallet.balanceNgn) + " AI credit" : "no AI credit"} · joined ${when(l.joinedAt)}`), assign);
    }) : [h("div", { class: "og-empty" }, icon("group"), h("b", null, data.learners.length ? "No learner matches" : "No learners yet"), h("span", null, data.learners.length ? "Try a different name." : "Add a learner or share the learner link."))]));
  };
  search.oninput = drawRoster;
  const learnersTab = () => {
    drawRoster();
    return h("div", { class: "oa-stack" }, h("div", { class: "og-head" }, h("div", null, h("h1", { class: "oa-title" }, "Learners"), h("p", { class: "og-small og-muted" }, `${data.learners.length} enrolled · ${data.program.seatCredits} seat${data.program.seatCredits === 1 ? "" : "s"} left`))),
      h("div", { class: "oa-two" }, h("button", { class: "btn", type: "button", onclick: addLearner }, icon("user"), "Add learner"), h("button", { class: "btn soft", type: "button", onclick: issueCode }, icon("key"), "Sign-up code")),
      search, roster);
  };

  const servicesTab = () => {
    const p = data.program, reqs = data.requests, open = pending();
    const request = (r) => {
      const yes = h("button", { class: "btn small", type: "button" }, icon("check"), "Approve"), no = h("button", { class: "btn ghost small", type: "button" }, "Decline");
      const decide = (decision) => (e) => act(e.currentTarget, async () => { data = await api.post(`/api/organizations/${code}/requests/${encodeURIComponent(r.id)}`, { token, decision }, { noOffline: true }); draw(); toast(decision === "approve" ? "Approved. The learner can now use it." : "Declined."); });
      yes.addEventListener("click", decide("approve")); no.addEventListener("click", decide("decline"));
      return h("article", { class: "og-person" }, h("div", { class: "og-person-top" }, h("span", { class: "og-av", "aria-hidden": "true" }, initials(r.name)), h("div", { class: "grow" }, h("b", null, r.name), h("small", null, `${r.featureName} · ${when(r.createdAt)}`)),
        r.status === "pending" ? null : h("span", { class: `og-pill ${r.status === "approved" ? "good" : "warn"}` }, r.status === "approved" ? "Approved" : "Declined")),
        r.note ? h("p", { class: "og-small" }, `“${r.note}”`) : null, r.aiRequired && r.status === "pending" ? h("p", { class: "og-small og-muted" }, "This feature uses AI. The learner also needs to add AI credit.") : null,
        r.status === "pending" ? h("div", { class: "oa-two" }, yes, no) : null);
    };
    return h("div", { class: "oa-stack" }, h("h1", { class: "oa-title" }, "Services"),
      h("section", { class: "og-card" }, h("h2", { class: "oa-h" }, "Subscribed by your organization"),
        h("div", { class: "og-tools" }, p.modules.map((m) => h("div", { class: "og-tool" }, h("span", { class: "og-ico" }, icon("check")), h("span", null, h("b", null, m.name), h("small", null, "Included")))),
          data.services.map((s) => h("div", { class: "og-tool" }, h("span", { class: "og-ico" }, icon("check")), h("span", null, h("b", null, s.name), h("small", null, s.aiRequired ? "Included · uses AI credit" : "Included"))))),
        !p.modules.length && !data.services.length ? h("p", { class: "og-small og-muted" }, "No extra services. Your learners have the subjects below.") : null),
      h("section", { class: "og-card" }, h("h2", { class: "oa-h" }, "Subjects"), p.courses.length ? h("ul", { class: "oa-ul" }, p.courses.map((c) => h("li", null, c.title))) : h("p", { class: "og-small og-muted" }, "No specific subjects selected."),
        h("p", { class: "og-small og-muted" }, `Certificate: ${p.certificateTitle || "Certificate of completion"} · ${p.certificateIssuer || p.organization}`)),
      h("section", { class: "oa-stack" }, h("div", { class: "og-head" }, h("h2", { class: "oa-h" }, "Access requests"), h("span", { class: "og-count" }, open.length ? `${open.length} waiting` : "None waiting")),
        reqs.length ? h("div", { class: "og-roster" }, reqs.map(request)) : h("div", { class: "og-empty" }, icon("sparkle"), h("b", null, "No requests yet"), h("span", null, "Learners can see every Simrah feature and ask you for access. Their requests appear here."))));
  };

  const shareTab = () => {
    const p = data.program, learnerUrl = `${location.origin}/p/${encodeURIComponent(p.code)}?share=${encodeURIComponent(p.updatedAt || "1")}`, orgUrl = `${location.origin}/o/${encodeURIComponent(p.code)}`;
    return h("div", { class: "oa-stack" }, h("h1", { class: "oa-title" }, "Share"),
      linkCard({ icon: "group", title: "Learner link", note: "Learners open this to join and learn.", url: learnerUrl, shareText: `Join ${p.organization}: ${p.name} on Simrah.` }),
      linkCard({ icon: "shield", title: "Organization link", note: "For organization administrators only. Sign in required.", url: orgUrl, shareText: `Manage ${p.organization} on Simrah.` }),
      h("section", { class: "og-card" }, h("h2", { class: "oa-h" }, "How people sign in"),
        h("div", { class: "oa-id" }, h("small", null, "Organization ID"), h("b", null, p.code), h("button", { class: "btn soft small", type: "button", onclick: async () => toast((await copyText(p.code)) ? "Organization ID copied." : p.code) }, icon("copy"), "Copy")),
        h("ol", { class: "oa-ul og-small" }, h("li", null, "Open Simrah and tap Sign in."), h("li", null, "Choose Organization."), h("li", null, "Enter the organization ID, then the username and password.")),
        h("div", { class: "oa-two" }, h("button", { class: "btn", type: "button", onclick: issueCode }, icon("key"), "Sign-up code"), h("button", { class: "btn soft", type: "button", onclick: addLearner }, icon("user"), "Add learner"))));
  };

  const accountTab = () => {
    const u = state.user, p = data.program;
    const cur = h("input", { class: "input", type: "password", autocomplete: "current-password", placeholder: "Current password" }), next = h("input", { class: "input", type: "password", autocomplete: "new-password", placeholder: "New password (8 or more characters)" }), conf = h("input", { class: "input", type: "password", autocomplete: "new-password", placeholder: "Type the new password again" });
    const save = h("button", { class: "btn", type: "button" }, icon("lock"), "Change password");
    save.addEventListener("click", () => act(save, async () => { await api.post("/api/me/password", { current: cur.value, next: next.value, confirm: conf.value }); cur.value = next.value = conf.value = ""; toast("Password changed."); }));
    return h("div", { class: "oa-stack" }, h("h1", { class: "oa-title" }, "Account"),
      h("section", { class: "og-card oa-me" }, h("span", { class: "og-av big", "aria-hidden": "true" }, initials(u?.name || p.organization)),
        h("div", null, h("b", null, u?.name || "Organization access link"), h("small", null, u?.email || "Signed in with the organization link"))),
      h("section", { class: "og-card" }, h("h2", { class: "oa-h" }, "Organization"), h("dl", { class: "oa-dl" }, h("dt", null, "Organization"), h("dd", null, p.organization), h("dt", null, "Programme"), h("dd", null, p.name), h("dt", null, "Organization ID"), h("dd", null, p.code), u?.organizationAdmin?.username ? h("dt", null, "Your username") : null, u?.organizationAdmin?.username ? h("dd", null, u.organizationAdmin.username) : null)),
      signedIn ? h("section", { class: "og-card" }, h("h2", { class: "oa-h" }, "Change password"), cur, next, conf, save) : null,
      isSimrahAdmin ? h("a", { class: "btn soft", href: "/admin/training-programs", "data-link": "" }, icon("back"), "Back to administration") : null,
      signedIn ? h("button", { class: "btn ghost", type: "button", onclick: () => signOut() }, icon("logout"), "Sign out") : null,
      h("p", { class: "og-small og-muted oa-foot" }, `${state.config?.appName || "Simrah"} · Organization workspace`));
  };

  const BODY = { home: homeTab, learners: learnersTab, services: servicesTab, share: shareTab, account: accountTab };
  function draw() {
    const p = data.program;
    main.style.setProperty("--og-accent", p.accent || "#2dd4bf");
    const nav = h("nav", { class: "oa-nav", "aria-label": "Organization" }, TABS.map(([id, label, ic]) =>
      h("button", { class: id === tab ? "on" : "", type: "button", "aria-current": id === tab ? "page" : null, onclick: () => show(id) },
        h("span", { class: "oa-nav-ic" }, icon(ic), id === "services" && pending().length ? h("b", { class: "badge-dot" }, String(pending().length)) : null), label)));
    const head = h("header", { class: "oa-bar" }, logo(p, "oa-bar-logo"), h("div", { class: "grow" }, h("b", null, p.organization), h("small", null, "Organization workspace")),
      h("button", { class: "icon-btn", type: "button", "aria-label": "Refresh", onclick: () => refresh() }, icon("refresh")));
    main.replaceChildren(h("div", { class: "oa" }, head, h("div", { class: "oa-body" }, BODY[tab]()), nav));
  }

  const reference = query?.get("reference") || query?.get("trxref");
  if (reference) {
    try {
      const r = await api.post(`/api/organizations/${code}/verify`, { token, reference }, { noOffline: true });
      message = r.status === "success" ? `${r.seats} learner seat${r.seats === 1 ? "" : "s"} added. You now have ${r.available} available.` : "Paystack is still confirming the payment. Refresh in a moment.";
      await load(); history.replaceState(history.state, "", `/o/${code}${token ? "#" + token : ""}`);
    } catch (e) { message = `Payment confirmation is still pending. Keep the receipt and refresh later. ${e.message}`; }
  }
  draw();
}
