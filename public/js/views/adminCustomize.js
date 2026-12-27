// v1.34 Administration → Customise: the app's own stylesheet, renaming things, rolling features out gradually, and
// beta testers.
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";
import { refreshUser } from "../main.js";
import { previewCss } from "../custom.js";

const SNIPPETS = [
  ["Rounder buttons", ".btn { border-radius: 999px; }"],
  ["Bigger headings", ".page-title { font-size: 1.9rem; letter-spacing: -.02em; }"],
  ["Brand colour", ":root { --primary: #0b7a5a; --primary-2: #0a5f47; }\n:root[data-theme=\"dark\"] { --primary: #34d399; }"],
  ["Hide the company sticker in the footer", ".app-foot { display: none; }"],
  ["Softer cards", ".card { box-shadow: none; border-width: 1px; }"],
  ["Highlight module cards", ".mod-card { border: 2px solid var(--t1); }"],
];
const localInput = (iso) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

export async function adminCustomize({ main, setTitle, onCleanup }) {
  setTitle("Customise", "/admin");
  main.className = "main wide admin-page";
  main.dataset.norename = "";
  const [c, ro] = await Promise.all([api.get("/api/admin/customize"), api.get("/api/admin/rollout")]);
  onCleanup(() => previewCss(""));

  /* the stylesheet */
  const css = h("textarea", { class: "input dev-sql", rows: 12, spellcheck: "false", placeholder: "/* Your CSS: it is added after the app's own, on every screen. */\n.btn { border-radius: 999px; }" }, c.css);
  const trying = h("small", { class: "muted" });
  const tryIt = h("button", { class: "btn soft small", type: "button" }, icon("eye"), "Try it on this phone");
  tryIt.addEventListener("click", () => { trying.textContent = previewCss(css.value) ? "Showing on this phone only, until you leave this page." : "This phone can't preview: save it to see it."; });
  const on = h("input", { type: "checkbox", checked: c.on !== false });
  const saveCss = h("button", { class: "btn", type: "button" }, icon("check"), "Save for everyone");
  saveCss.addEventListener("click", async () => {
    saveCss.disabled = true;
    try { await api.put("/api/admin/customize", { css: css.value, on: on.checked }); previewCss(""); await refreshUser(); toast("Saved: every phone gets it on its next screen."); } catch (e) { toast(e.message); } finally { saveCss.disabled = false; }
  });

  /* word changes */
  const rows = h("div", { class: "stack cz-words" });
  const words = c.words.length ? c.words.map((w) => ({ ...w })) : [];
  const drawWords = () => rows.replaceChildren(...words.map((w, i) => {
    const from = h("input", { class: "input", value: w.from, placeholder: "Quick Solve", "aria-label": "Words in the app" });
    const to = h("input", { class: "input", value: w.to, placeholder: "Snap & Solve", "aria-label": "Change to" });
    const cs = h("input", { type: "checkbox", checked: !!w.caseSensitive });
    from.addEventListener("input", () => (w.from = from.value));
    to.addEventListener("input", () => (w.to = to.value));
    cs.addEventListener("change", () => (w.caseSensitive = cs.checked));
    return h("div", { class: "cz-word" }, from, icon("next"), to,
      h("label", { class: "check-row tiny", title: "Only change it when the capital letters match too" }, cs, h("span", null, "Exact case")),
      h("button", { class: "icon-btn", type: "button", "aria-label": "Remove", onclick: () => { words.splice(i, 1); drawWords(); } }, icon("trash")));
  }), words.length ? null : h("p", { class: "small muted", style: { margin: 0 } }, "No word changes yet."));
  drawWords();
  const saveWords = h("button", { class: "btn", type: "button" }, icon("check"), "Save word changes");
  saveWords.addEventListener("click", async () => {
    saveWords.disabled = true;
    try { const r = await api.put("/api/admin/customize", { words }); words.splice(0, words.length, ...r.words); drawWords(); await refreshUser(); toast("Saved. Open another screen to see it."); } catch (e) { toast(e.message); } finally { saveWords.disabled = false; }
  });

  /* roll-out */
  const rules = structuredClone(ro.rules);
  const roBox = h("div", { class: "stack" });
  const drawRules = () => roBox.replaceChildren(...ro.features.map((f) => {
    const r = rules[f.id] || { mode: "all" };
    const mode = h("select", { class: "input" }, [["all", "Everyone"], ["beta", "Beta testers only"], ["percent", "A share of learners"]].map(([v, l]) => h("option", { value: v, selected: r.mode === v }, l)));
    const pct = h("input", { class: "input cz-pct", type: "number", min: 1, max: 100, value: r.percent ?? 10, hidden: r.mode !== "percent", "aria-label": "Per cent of learners" });
    const from = h("input", { class: "input", type: "datetime-local", value: localInput(r.from), "aria-label": "From" });
    const until = h("input", { class: "input", type: "datetime-local", value: localInput(r.until), "aria-label": "Until" });
    const update = () => {
      pct.hidden = mode.value !== "percent";
      rules[f.id] = { mode: mode.value, ...(mode.value === "percent" ? { percent: Number(pct.value) || 0 } : {}), from: from.value ? new Date(from.value).toISOString() : "", until: until.value ? new Date(until.value).toISOString() : "" };
      row.classList.toggle("on", mode.value !== "all" || !!from.value || !!until.value);
    };
    [mode, pct, from, until].forEach((el) => el.addEventListener("change", update));
    const row = h("details", { class: "cz-rule" + (rules[f.id] ? " on" : "") },
      h("summary", null, h("b", null, f.label), h("small", { class: "muted" }, rules[f.id] ? [r.mode === "beta" ? "Beta testers" : r.mode === "percent" ? `${r.percent}% of learners` : "Everyone", r.from ? `from ${new Date(r.from).toLocaleDateString("en-GB")}` : "", r.until ? `until ${new Date(r.until).toLocaleDateString("en-GB")}` : ""].filter(Boolean).join(" · ") : "Everyone")),
      h("div", { class: "pe-grid" }, h("label", { class: "field" }, h("span", null, "Who gets it"), h("div", { class: "row", style: { gap: "6px" } }, mode, pct)), h("label", { class: "field" }, h("span", null, "Switches on at (optional)"), from), h("label", { class: "field" }, h("span", null, "Switches off at (optional)"), until)));
    return row;
  }));
  drawRules();
  const saveRules = h("button", { class: "btn", type: "button" }, icon("check"), "Save roll-out");
  saveRules.addEventListener("click", async () => {
    saveRules.disabled = true;
    try { const r = await api.put("/api/admin/rollout", { rules }); Object.keys(rules).forEach((k) => delete rules[k]); Object.assign(rules, r.rules, Object.fromEntries(ro.features.filter((f) => !r.rules[f.id]).map((f) => [f.id, { mode: "all" }]))); ro.rules = r.rules; drawRules(); toast("Saved"); } catch (e) { toast(e.message); } finally { saveRules.disabled = false; }
  });

  /* beta testers */
  const testers = h("ul", { class: "cz-testers" });
  const drawTesters = () => testers.replaceChildren(...ro.testers.map((t) => h("li", null, h("span", { class: "grow" }, h("b", null, t.name), h("small", { class: "muted" }, ` ${t.email}`)),
    h("button", { class: "icon-btn", type: "button", "aria-label": `Remove ${t.name}`, onclick: async () => { try { await api.post("/api/admin/beta", { user: t.id, on: false }); ro.testers = ro.testers.filter((x) => x.id !== t.id); drawTesters(); } catch (e) { toast(e.message); } } }, icon("close")))),
  ro.testers.length ? null : h("li", { class: "muted small" }, "No beta testers yet."));
  drawTesters();
  const email = h("input", { class: "input", type: "email", placeholder: "Learner's email" });
  const addT = h("button", { class: "btn soft", type: "button" }, icon("plus"), "Add");
  addT.addEventListener("click", async () => {
    if (!email.value.trim()) return toast("Type their email.");
    try { const r = await api.post("/api/admin/beta", { email: email.value, on: true }); if (!ro.testers.some((x) => x.id === r.tester.id)) ro.testers.push(r.tester); email.value = ""; drawTesters(); toast(`${r.tester.name} is a beta tester`); } catch (e) { toast(e.message); }
  });

  /* v2.14 brand, colours and type, menus, announcement, export */
  const opts = await api.get("/api/admin/customize/options");
  const save = async (btn, body, msg) => { btn.disabled = true; try { await api.put("/api/admin/customize", body); await refreshUser(); toast(msg); } catch (e) { toast(e.message); } finally { btn.disabled = false; } };
  const field = (label, el) => h("label", { class: "field" }, h("span", null, label), el);
  const brand = c.brand || {};
  const bName = h("input", { class: "input", value: brand.name || "", maxlength: 40, placeholder: "Simrah" });
  const bTag = h("input", { class: "input", value: brand.tagline || "", maxlength: 120 });
  const bFoot = h("input", { class: "input", value: brand.footer || "", maxlength: 200 });
  const saveBrand = h("button", { class: "btn", type: "button" }, icon("check"), "Save name");
  saveBrand.addEventListener("click", () => save(saveBrand, { brand: { name: bName.value, tagline: bTag.value, footer: bFoot.value } }, "Saved. Reload to see the new name in the menus."));

  const theme = c.theme || { light: {}, dark: {}, font: "system", radius: 20, scale: 100 };
  const COLS = [["primary", "Main colour"], ["accent", "Accent"], ["bg", "Page background"], ["surface", "Cards"], ["text", "Text"]];
  const picks = {};
  const colourRow = (mode) => h("div", { class: "pe-grid" }, COLS.map(([k, l]) => {
    const cur = theme[mode]?.[k] || "";
    const i = h("input", { type: "color", value: cur || "#0879b9", "aria-label": `${l} (${mode})` });
    const used = h("input", { type: "checkbox", checked: !!cur, "aria-label": `Change ${l}` });
    picks[mode + k] = { i, used };
    return h("label", { class: "field" }, h("span", null, l), h("div", { class: "row", style: { gap: "8px" } }, used, i));
  }));
  const font = h("select", { class: "input" }, opts.fonts.map((f) => h("option", { value: f, selected: theme.font === f }, { system: "Standard (Inter)", serif: "Serif", rounded: "Rounded", mono: "Typewriter", arabic: "Arabic-friendly" }[f] || f)));
  const radius = h("input", { class: "input", type: "number", min: 0, max: 32, value: theme.radius ?? 20 });
  const scale = h("input", { class: "input", type: "number", min: 90, max: 125, value: theme.scale ?? 100 });
  const saveTheme = h("button", { class: "btn", type: "button" }, icon("check"), "Save look");
  saveTheme.addEventListener("click", () => {
    const grab = (mode) => Object.fromEntries(COLS.filter(([k]) => picks[mode + k].used.checked).map(([k]) => [k, picks[mode + k].i.value]));
    save(saveTheme, { theme: { light: grab("light"), dark: grab("dark"), font: font.value, radius: Number(radius.value), scale: Number(scale.value) } }, "Saved: every phone gets it on its next screen.");
  });
  const resetTheme = h("button", { class: "btn soft", type: "button" }, "Back to the app's own look");
  resetTheme.addEventListener("click", async () => { await save(resetTheme, { theme: {} }, "Look reset."); location.reload(); });

  const nav = c.nav || { hide: [], rename: {}, order: [] };
  const NAMES = { home: "Dashboard", library: "My courses", reads: "Simrah Reads", encyclopedia: "Encyclopedia", school: "School hub", ijmb: "IJMB", career: "Career tools", helpers: "Desk", law: "Simrah Law", games: "Brain training", translate: "Translate", identify: "Identify", chef: "Chef Simrah", newlife: "Reset & Rise", buildlab: "Build Lab", news: "News", records: "Study records", focus: "Focus", deen: "My Deen" };
  const order = [...nav.order, ...opts.nav.filter((x) => !nav.order.includes(x))];
  const navBox = h("div", { class: "stack" });
  const drawNav = () => navBox.replaceChildren(...order.map((id, i) => {
    const vis = h("input", { type: "checkbox", checked: !nav.hide.includes(id), "aria-label": `Show ${NAMES[id]}` });
    vis.addEventListener("change", () => { nav.hide = vis.checked ? nav.hide.filter((x) => x !== id) : [...nav.hide, id]; });
    const nm = h("input", { class: "input", value: nav.rename[id] || "", placeholder: NAMES[id], maxlength: 30, "aria-label": `Name for ${NAMES[id]}` });
    nm.addEventListener("input", () => { if (nm.value.trim()) nav.rename[id] = nm.value; else delete nav.rename[id]; });
    const mv = (d) => () => { const j = i + d; if (j < 0 || j >= order.length) return; [order[i], order[j]] = [order[j], order[i]]; drawNav(); };
    return h("div", { class: "cz-word" }, vis, h("b", { style: { minWidth: "110px" } }, NAMES[id]), nm,
      h("button", { class: "icon-btn", type: "button", "aria-label": "Move up", onclick: mv(-1) }, "↑"), h("button", { class: "icon-btn", type: "button", "aria-label": "Move down", onclick: mv(1) }, "↓"));
  }));
  drawNav();
  const saveNav = h("button", { class: "btn", type: "button" }, icon("check"), "Save menus");
  saveNav.addEventListener("click", () => save(saveNav, { nav: { hide: nav.hide, rename: nav.rename, order } }, "Saved. The order shows in the side bar on a computer."));

  const ban = c.banner || {};
  const bOn = h("input", { type: "checkbox", checked: !!ban.on });
  const bText = h("input", { class: "input", value: ban.text || "", maxlength: 240, placeholder: "Eid Mubarak! Lessons are free this week." });
  const bHref = h("input", { class: "input", value: ban.href || "", placeholder: "/plans (optional)" });
  const bLab = h("input", { class: "input", value: ban.label || "", maxlength: 40, placeholder: "Learn more" });
  const bTone = h("select", { class: "input" }, [["info", "Blue"], ["success", "Green"], ["warning", "Amber"]].map(([v, l]) => h("option", { value: v, selected: (ban.tone || "info") === v }, l)));
  const bFrom = h("input", { class: "input", type: "datetime-local", value: localInput(ban.from) });
  const bUntil = h("input", { class: "input", type: "datetime-local", value: localInput(ban.until) });
  const saveBan = h("button", { class: "btn", type: "button" }, icon("check"), "Save announcement");
  saveBan.addEventListener("click", () => save(saveBan, { banner: { on: bOn.checked, text: bText.value, href: bHref.value, label: bLab.value, tone: bTone.value, from: bFrom.value ? new Date(bFrom.value).toISOString() : "", until: bUntil.value ? new Date(bUntil.value).toISOString() : "" } }, "Saved."));

  const expo = h("button", { class: "btn soft", type: "button" }, icon("download"), "Download my customisations");
  expo.addEventListener("click", async () => {
    try { const f = await api.get("/api/admin/customize/export"); const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(f, null, 2)], { type: "application/json" })), download: "simrah-customise.json" }); document.body.append(a); a.click(); a.remove(); } catch (e) { toast(e.message); }
  });
  const pick = h("input", { type: "file", accept: "application/json,.json", hidden: true });
  pick.addEventListener("change", async () => {
    try { const f = JSON.parse(await pick.files[0].text()); if (!confirm("Replace your current styles, names, look, menus and announcement with this file?")) return; await api.post("/api/admin/customize/import", f); toast("Imported. Reloading…"); setTimeout(() => location.reload(), 600); } catch (e) { toast(e.message || "That file couldn't be read."); }
  });
  const impo = h("button", { class: "btn soft", type: "button", onclick: () => pick.click() }, icon("upload"), "Import a file");

  const extra = [
    h("h3", { class: "section-title" }, "Name and footer"),
    h("div", { class: "card stack" }, h("p", { class: "small muted", style: { margin: 0 } }, "Shown in the menus, the browser tab and the top bar. Leave empty for the app's own name."),
      h("div", { class: "pe-grid" }, field("App name", bName), field("Tagline", bTag), field("Footer line", bFoot)), h("div", null, saveBrand)),
    h("h3", { class: "section-title" }, "Colours, type and shape"),
    h("div", { class: "card stack" }, h("p", { class: "small muted", style: { margin: 0 } }, "Tick a colour to change it, then pick it. Light and dark screens are set separately."),
      h("b", null, "Light screens"), colourRow("light"), h("b", null, "Dark screens"), colourRow("dark"),
      h("div", { class: "pe-grid" }, field("Letters", font), field("Corner roundness (0–32)", radius), field("Text size % (90–125)", scale)),
      h("div", { class: "row wrap", style: { gap: "8px" } }, saveTheme, resetTheme)),
    h("h3", { class: "section-title" }, "Menus"),
    h("div", { class: "card stack" }, h("p", { class: "small muted", style: { margin: 0 } }, "Untick to hide a menu item for everyone, rename it, or move it. Solve and the account pages always stay."), navBox, h("div", null, saveNav)),
    h("h3", { class: "section-title" }, "Announcement bar"),
    h("div", { class: "card stack" }, h("label", { class: "check-row" }, bOn, h("span", null, "Show a bar across the top of every screen")),
      h("div", { class: "pe-grid" }, field("Message", bText), field("Link (optional)", bHref), field("Link words", bLab), field("Colour", bTone), field("Show from", bFrom), field("Hide at", bUntil)), h("div", null, saveBan)),
    h("h3", { class: "section-title" }, "Keep or move your customisations"),
    h("div", { class: "card stack" }, h("p", { class: "small muted", style: { margin: 0 } }, "One file holds your styles, word changes, name, look, menus and announcement."), h("div", { class: "row wrap", style: { gap: "8px" } }, expo, impo, pick)),
  ];

  main.replaceChildren(
    h("h2", { class: "page-title" }, icon("palette"), " Customise"),
    h("p", { class: "lead" }, "Make the app yours without an update: your own styles, your own names for things, features that reach a few learners before everyone, and a group of beta testers."),
    h("p", { class: "notice info small" }, icon("lifebuoy"), " If a style ever hides something you need, open the app with ", h("code", null, "?safe=1"), " at the end of the address: your styles and word changes are left out on that phone until you open it with ", h("code", null, "?safe=0"), "."),

    ...extra,
    h("h3", { class: "section-title" }, "Your stylesheet (CSS)"),
    h("div", { class: "card stack" },
      h("p", { class: "small muted", style: { margin: 0 } }, "Added after the app's own styles, on every screen and every phone. Useful names: ", h("code", null, "--primary"), ", ", h("code", null, "--accent"), ", ", h("code", null, ".card"), ", ", h("code", null, ".btn"), ", ", h("code", null, ".page-title"), ", ", h("code", null, ".dock"), ", ", h("code", null, ".mod-hero"), "."),
      h("div", { class: "dn-chips wrap" }, SNIPPETS.map(([l, s]) => h("button", { class: "chip", type: "button", onclick: () => { css.value = (css.value.trim() ? css.value.trimEnd() + "\n\n" : "") + `/* ${l} */\n${s}\n`; } }, icon("plus"), l))),
      css,
      h("label", { class: "check-row" }, on, h("span", null, "Use my stylesheet and word changes (untick to switch both off for everyone without losing them)")),
      h("div", { class: "row wrap", style: { gap: "8px" } }, tryIt, saveCss), trying),

    h("h3", { class: "section-title" }, "Change what things are called"),
    h("div", { class: "card stack" },
      h("p", { class: "small muted", style: { margin: 0 } }, "Every place the words appear on the app's screens (menus, buttons, titles) changes for everyone. Whole words only, and never what people type. For example ", h("b", null, "Quick Solve → Snap & Solve"), " or ", h("b", null, "Library → My Books"), "."),
      rows,
      h("div", { class: "row wrap", style: { gap: "8px" } }, h("button", { class: "btn soft small", type: "button", onclick: () => { words.push({ from: "", to: "", caseSensitive: false }); drawWords(); rows.querySelector(".cz-word:last-child input")?.focus(); } }, icon("plus"), "Add a change"), saveWords)),

    h("h3", { class: "section-title" }, "Roll features out gradually"),
    h("div", { class: "card stack" },
      h("p", { class: "small muted", style: { margin: 0 } }, "For any feature that is switched on in App settings: give it to your beta testers first, or to a share of learners (the same learners each time), and let it switch itself on and off at set times, for a holiday, a promotion or an exam season. Administrators always see everything."),
      roBox, h("div", null, saveRules)),

    h("h3", { class: "section-title" }, "Beta testers"),
    h("div", { class: "card stack" },
      h("p", { class: "small muted", style: { margin: 0 } }, "Learners who get features and modules marked \"beta testers\" before everyone else."),
      h("div", { class: "row", style: { gap: "8px" } }, email, addT), testers),
    h("p", { class: "tiny muted" }, c.updatedAt ? `Styles and words last saved ${new Date(c.updatedAt).toLocaleString("en-GB")}` : ""));
}
