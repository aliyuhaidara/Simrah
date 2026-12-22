// v2.91 Learn a language with Simrah (inside Simrah Translate): short lessons that play like a game, a gist with Simrah
// in the language, and a review of the phrases that were missed. Nigerian languages first, built into the app, so they
// open at once and work offline. Progress is kept on the phone and follows the learner to another one.
import { api } from "../api.js";
import { go, state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { canHearHausa, listen } from "../listen.js";
import { hasPhoneVoice, naturalOn, prepare, say, stop as stopVoice } from "../voice.js";
import { COURSES, LANGS, UNITS, alike, plain, unitItems, unitTitle } from "../learn/phrases.js";

const css = () => { if (!document.getElementById("learn-style")) document.head.append(h("link", { id: "learn-style", rel: "stylesheet", href: "/css/learn.css?v=2.91.0" })); };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or private */ } };
const mix = (a) => { const l = [...a]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const day = (back = 0) => { const d = new Date(Date.now() - back * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const GOAL = 30;
const me = () => state.user?.id || "guest";
const KEY = (lang) => `simrah-learn-${me()}-${lang}`;
const progress = (lang) => ({ xp: 0, units: {}, days: {}, weak: [], ...read(KEY(lang), {}) });
let syncing = 0;
function keep(lang, p) { write(KEY(lang), p); clearTimeout(syncing); syncing = setTimeout(() => api.put(`/api/translate/learn/${lang}`, p, { quiet: true, noOffline: true }).catch(() => {}), 1200); }
const earn = (lang, n) => { const p = progress(lang); p.xp += n; p.days[day()] = (p.days[day()] || 0) + n; keep(lang, p); return p; };
/** Days in a row, over every language; today counts once something is done, and yesterday keeps it alive. */
function streak() { const done = new Set(); for (const c of COURSES) for (const [d, n] of Object.entries(read(KEY(c.code), {}).days || {})) if (n) done.add(d); let n = 0, i = done.has(day()) ? 0 : 1; while (done.has(day(i))) { n++; i++; } return n; }

const canSay = (lang) => naturalOn() || hasPhoneVoice(lang);
let told = false;
async function speak(text, lang, rate = 1) {
  const r = await say(text, { lang, rate, own: lang !== "en" });
  if (r === null && !told) { told = true; toast("Simrah's voice can't read this just now, and this phone has no voice for the language. Try again in a moment."); }
}
const sound = (text, lang, cls = "") => h("span", { class: `lg-snd ${cls}` },
  h("button", { type: "button", "aria-label": `Listen: ${text}`, onclick: (e) => { e.stopPropagation(); speak(text, lang); } }, icon("speaker")),
  h("button", { type: "button", class: "slow", "aria-label": "Listen slowly", onclick: (e) => { e.stopPropagation(); speak(text, lang, 0.7); } }, "🐢"));
const speechCode = (lang) => ({ ar: "ar-SA", fr: "fr-FR", es: "es-ES", pt: "pt-PT", de: "de-DE", zh: "zh-CN", hi: "hi-IN", sw: "sw-KE", tw: "ak-GH", tr: "tr-TR", ru: "ru-RU", it: "it-IT", ja: "ja-JP", ko: "ko-KR", ur: "ur-PK", en: "" }[lang] ?? lang);
const NG = new Set(COURSES.filter((c) => c.ng).map((c) => c.code));
const canHear = (lang) => (NG.has(lang) ? canHearHausa() : !!(window.SpeechRecognition || window.webkitSpeechRecognition));

async function itemsFor(lang, id) {
  const own = unitItems(lang, id); if (own) return own;
  const k = `simrah-unit-${lang}-${id}`, had = read(k, null); if (had) return had;
  const r = await api.post("/api/translate/unit", { lang, unit: id }, { noOffline: true }); write(k, r.items); return r.items;
}

export async function learnLanguage({ main, setTitle, query, onCleanup }) {
  css(); onCleanup?.(() => stopVoice());
  const c = COURSES.find((x) => x.code === (query.get("lang") || read(`simrah-learn-${me()}`, "")));
  const unit = UNITS.find((u) => u.id === query.get("unit")), at = (q) => `/translate/learn?lang=${c.code}${q}`;
  setTitle(c ? `Learn ${c.name}` : "Learn a language", c && (unit || query.has("gist") || query.has("review")) ? `/translate/learn?lang=${c.code}` : "/translate");
  main.className = "main lg-main";
  if (!c || query.has("choose")) return choose(main);
  write(`simrah-learn-${me()}`, c.code);
  if (query.has("gist")) return gist(main, c, query.get("gist"));
  if (unit) {
    main.replaceChildren(h("div", { class: "lg-load" }, h("i"), h("p", null, `Opening ${unitTitle(c.code, unit)}…`)));
    let items; try { items = await itemsFor(c.code, unit.id); } catch (e) { if (main.isConnected) main.replaceChildren(h("p", { class: "notice" }, e.message), h("a", { class: "btn", href: at(""), "data-link": "" }, "Back")); return; }
    if (main.querySelector(".lg-load")) session(main, c, { title: unitTitle(c.code, unit), items, unit: unit.id });
    return;
  }
  if (query.has("review")) {
    const weak = new Set(progress(c.code).weak), all = UNITS.flatMap((u) => unitItems(c.code, u.id) || read(`simrah-unit-${c.code}-${u.id}`, []));
    const items = mix(all.filter((x) => weak.has(x.e))).slice(0, 8);
    if (items.length < 4) return go(at(""), { replace: true });
    return session(main, c, { title: "Review", items, all });
  }
  home(main, c, at);
}

/* ---------- choosing a language ---------- */
function choose(main) {
  const card = (c) => { const p = progress(c.code), n = Object.values(p.units).filter(Boolean).length; return h("a", { class: "lg-lang", href: `/translate/learn?lang=${c.code}`, "data-link": "" }, h("b", null, c.own), h("small", null, n ? `${c.name} · ${n} of ${UNITS.length} done` : c.name)); };
  main.replaceChildren(h("section", { class: "lg-hero" }, h("span", { class: "eyebrow" }, "Learn with Simrah"), h("h2", null, "Which language today?"), h("p", null, "Five minutes a day: hear it, play with it, then gist with Simrah.")),
    h("h3", null, "Languages of Nigeria"), h("div", { class: "lg-langs" }, COURSES.filter((c) => c.ng).map(card)), h("h3", null, "Around the world"), h("div", { class: "lg-langs" }, COURSES.filter((c) => !c.ng).map(card)));
}

/* ---------- a language's own page ---------- */
function home(main, c, at) {
  const draw = () => {
    const p = progress(c.code), today = p.days[day()] || 0, days = streak(), next = UNITS.find((u) => !p.units[u.id]) || UNITS[0], pv = LANGS[c.code]?.proverbs, prov = pv?.[Math.floor(Date.now() / 864e5) % pv.length];
    main.replaceChildren(
      h("section", { class: "lg-hero" }, h("div", { class: "row between" }, h("span", { class: "eyebrow" }, `Learning ${c.name}`), h("a", { class: "lg-change", href: "/translate/learn?choose=1", "data-link": "" }, "Change")),
        h("h2", { lang: c.code }, c.own),
        h("div", { class: "lg-stats" }, h("span", null, "🔥 ", h("b", null, String(days)), days === 1 ? " day" : " days"), h("span", null, "⭐ ", h("b", null, String(p.xp)), " points"), h("span", null, "🎯 ", h("b", null, `${Math.min(today, GOAL)}/${GOAL}`), " today")),
        h("progress", { class: "lg-goal", max: GOAL, value: Math.min(today, GOAL), "aria-label": "Today's goal" }),
        h("a", { class: "btn lg-go", href: at(`&unit=${next.id}`), "data-link": "" }, icon("play"), `${Object.keys(p.units).length ? "Carry on" : "Start"}: ${unitTitle(c.code, next)}`)),
      h("a", { class: "lg-gist", href: at("&gist=free"), "data-link": "" }, h("span", { class: "e", "aria-hidden": "true" }, "🗣️"), h("span", { class: "grow" }, h("b", null, "Gist with Simrah"), h("small", null, `Chat or talk in ${c.name}. She helps you when you're stuck.`)), icon("next")),
      p.weak.length >= 4 ? h("a", { class: "lg-gist alt", href: at("&review=1"), "data-link": "" }, h("span", { class: "e", "aria-hidden": "true" }, "🔁"), h("span", { class: "grow" }, h("b", null, "Review"), h("small", null, `${p.weak.length} phrases to make stick`)), icon("next")) : null,
      h("h3", null, "Lessons"),
      h("div", { class: "lg-path" }, UNITS.map((u) => { const s = p.units[u.id] || 0; return h("a", { class: "lg-unit" + (s ? " done" : u === next ? " next" : ""), href: at(`&unit=${u.id}`), "data-link": "" }, h("span", { class: "e", "aria-hidden": "true" }, u.icon), h("b", null, unitTitle(c.code, u)), h("small", { "aria-label": s ? `${s} of 3 stars` : "Not started" }, s ? "★".repeat(s) + "☆".repeat(3 - s) : u === next ? "Start here" : "New")); })),
      LANGS[c.code]?.tip ? h("p", { class: "lg-tip" }, h("b", null, "Good to know. "), LANGS[c.code].tip) : null,
      prov ? h("figure", { class: "lg-prov" }, h("figcaption", null, "Proverb of the day"), h("p", { lang: c.code }, prov[0], " ", sound(prov[0], c.code)), h("small", null, prov[1])) : null,
      c.ai ? h("p", { class: "small muted" }, `Simrah's AI writes the ${c.name} lessons, so check anything important with a native speaker.`) : null);
  };
  draw();
  api.get("/api/translate/learn", { quiet: true, noOffline: true }).then((d) => { // what was done on another phone
    const far = d?.progress?.[c.code]; if (!far) return; const p = progress(c.code), was = JSON.stringify(p);
    p.xp = Math.max(p.xp, far.xp || 0); for (const k of ["units", "days"]) for (const [i, v] of Object.entries(far[k] || {})) p[k][i] = Math.max(p[k][i] || 0, v); if (!p.weak.length) p.weak = far.weak || [];
    if (JSON.stringify(p) !== was) { write(KEY(c.code), p); if (main.querySelector(".lg-path")) draw(); }
  }).catch(() => {});
}

/* ---------- a lesson: meet a few phrases, then play with them ---------- */
function session(main, c, { title, items, unit = "", all = null }) {
  const lang = c.code, others = mix((all || UNITS.flatMap((u) => unitItems(lang, u.id) || [])).filter((x) => !items.some((y) => y.e === x.e || y.t === x.t)));
  const heard = canSay(lang), missed = new Set(); let right = 0, asked = 0, i = 0;
  const wrong = (x, key) => mix([...items.filter((y) => y.e !== x.e && y[key] !== x[key]), ...others.slice(0, 6)]).filter((y, n, l) => l.findIndex((z) => z[key] === y[key]) === n).slice(0, 3);
  const words = (t) => t.split(/\s+/).filter(Boolean);
  const game = (x, n) => { const k = n % 4; if (k === 1 && words(x.t).length > 1 && words(x.t).length < 8) return { k: "build", x }; if (k === 2 && heard) return { k: "hear", x }; return { k: k === 0 ? "mean" : "pick", x }; };
  const steps = [];
  if (unit) for (let a = 0; a < items.length; a += 4) { const set = items.slice(a, a + 4); steps.push(...set.map((x) => ({ k: "meet", x })), ...mix(set).map((x, n) => game(x, n + a / 4))); }
  else steps.push(...items.map((x, n) => game(x, n)));
  steps.push({ k: "match", set: mix(items).slice(0, 4) });
  const talk = mix(items.filter((x) => words(x.t).length > 1))[0] || items[0]; if (canHear(lang)) steps.push({ k: "say", x: talk });

  const bar = h("progress", { class: "lg-bar", max: steps.length, value: 0, "aria-label": "Lesson progress" }), stage = h("div", { class: "lg-stage" }), foot = h("div", { class: "lg-foot", "aria-live": "polite" });
  main.replaceChildren(h("div", { class: "lg-top" }, h("a", { class: "icon-btn", href: `/translate/learn?lang=${lang}`, "data-link": "", "aria-label": "Leave the lesson" }, icon("close")), bar), stage, foot);
  const button = (label, fn, cls = "") => h("button", { class: `btn big block ${cls}`, type: "button", onclick: fn }, label);
  const next = () => { stopVoice(); i++; bar.value = i; i < steps.length ? draw() : finish(); };
  const verdict = (ok, x, extra = "") => {
    asked++; if (ok) right++; else { missed.add(x.e); const s = steps[i]; if (!s.again) { steps.push({ ...s, again: true }); bar.max = steps.length; } }
    navigator.vibrate?.(ok ? 15 : [30, 40, 30]);
    foot.className = `lg-foot ${ok ? "ok" : "no"}`;
    foot.replaceChildren(h("div", { class: "grow" }, h("b", null, ok ? ["Correct!", "Well done!", "Sharp!", "You sabi!"][asked % 4] : "Not yet. It comes back at the end."), h("p", null, h("span", { lang }, x.t), " = ", x.e), extra || x.n ? h("small", null, extra || x.n) : null), h("button", { class: "btn", type: "button", onclick: next }, "Continue"));
    foot.querySelector("button").focus({ preventScroll: true });
  };
  const choice = (x, opts, key, show) => { let over = false; const right1 = x[key]; const els = mix([x, ...opts]).map((o) => h("button", { class: "lg-opt", type: "button", lang: key === "t" ? lang : null, onclick: (e) => { if (over) return; over = true; const ok = o[key] === right1; e.currentTarget.classList.add(ok ? "ok" : "no"); if (!ok) els.find((b) => b.textContent === right1)?.classList.add("ok"); if (show && heard) speak(x.t, lang); verdict(ok, x); } }, o[key])); return h("div", { class: "lg-opts" }, els); };

  function draw() {
    const s = steps[i], x = s.x; foot.className = "lg-foot"; foot.replaceChildren(); scrollTo(0, 0);
    for (const y of steps.slice(i + 1, i + 3)) if (y.x && heard) prepare(y.x.t, lang);
    const ask = (t) => h("p", { class: "lg-ask" }, t);
    if (s.k === "meet") {
      stage.replaceChildren(ask("New phrase"), h("div", { class: "lg-card" }, h("p", { class: "t", lang }, x.t), x.s ? h("p", { class: "s" }, x.s) : null, h("p", { class: "e" }, x.e), heard ? sound(x.t, lang, "big") : null, x.n ? h("small", null, x.n) : null)); foot.replaceChildren(button("Got it", next)); if (heard) speak(x.t, lang);
    } else if (s.k === "mean") { stage.replaceChildren(ask("What does this mean?"), h("div", { class: "lg-q" }, h("p", { lang }, x.t), heard ? sound(x.t, lang) : null), choice(x, wrong(x, "e"), "e")); if (heard) speak(x.t, lang); }
    else if (s.k === "pick") stage.replaceChildren(ask(`How do you say it in ${c.name}?`), h("div", { class: "lg-q" }, h("p", null, x.e)), choice(x, wrong(x, "t"), "t", true));
    else if (s.k === "hear") { stage.replaceChildren(ask("What do you hear?"), h("div", { class: "lg-q" }, sound(x.t, lang, "big")), choice(x, wrong(x, "t"), "t")); speak(x.t, lang); }
    else if (s.k === "build") {
      const mine = [], pool = mix([...words(x.t), ...mix(others.flatMap((o) => words(o.t))).filter((w) => !words(x.t).some((v) => plain(v) === plain(w))).slice(0, 2)].map((w, n) => ({ w, n }))), line = h("div", { class: "lg-line", "aria-label": "Your sentence" }), tray = h("div", { class: "lg-tiles" });
      const check = button("Check", () => { const ok = mine.map((m) => m.w).join(" ") === x.t; line.classList.add(ok ? "ok" : "no"); [...line.children, ...tray.children].forEach((b) => { b.disabled = true; }); if (heard) speak(x.t, lang); verdict(ok, x); });
      const paint = () => { const tile = (p, to) => h("button", { class: "lg-tile", type: "button", lang, onclick: to }, p.w); line.replaceChildren(...mine.map((p, n) => tile(p, () => { mine.splice(n, 1); paint(); }))); tray.replaceChildren(...pool.filter((p) => !mine.includes(p)).map((p) => tile(p, () => { mine.push(p); paint(); }))); check.disabled = !mine.length; };
      paint(); stage.replaceChildren(ask("Put the words in order"), h("div", { class: "lg-q" }, h("p", null, x.e)), line, tray); foot.replaceChildren(check);
    } else if (s.k === "match") {
      let pick = null, left = s.set.length, slips = 0; const side = (key) => mix(s.set).map((it) => { const b = h("button", { class: "lg-opt", type: "button", lang: key === "t" ? lang : null, onclick: () => {
        if (key === "t" && heard) speak(it.t, lang); if (pick?.b === b) { b.classList.remove("on"); pick = null; return; } if (!pick || pick.key === key) { pick?.b.classList.remove("on"); pick = { b, it, key }; b.classList.add("on"); return; }
        const ok = pick.it === it, a = pick.b; pick = null; a.classList.remove("on"); for (const z of [a, b]) z.classList.add(ok ? "ok" : "no"); if (ok) { a.disabled = b.disabled = true; if (!--left) { asked++; if (slips < 3) right++; foot.className = "lg-foot ok"; foot.replaceChildren(h("b", { class: "grow" }, "All matched!"), h("button", { class: "btn", type: "button", onclick: next }, "Continue")); } } else { slips++; setTimeout(() => { a.classList.remove("no"); b.classList.remove("no"); }, 450); }
      } }, it[key]); return b; });
      stage.replaceChildren(ask("Match the pairs"), h("div", { class: "lg-match" }, h("div", null, side("t")), h("div", null, side("e"))));
    } else sayIt(s, x);
  }
  function sayIt(s, x) {
    let live = null, tries = 0; const line = h("p", { class: "lg-heard" }, "Listen first, then tap the mic and say it."), mic = h("button", { class: "lg-mic", type: "button", "aria-label": "Speak" }, icon("mic")), skip = button("Skip", next, "ghost");
    mic.addEventListener("click", async () => {
      if (live) return live.stop(); stopVoice(); let got = "";
      live = await listen({ lang: speechCode(lang), alive: () => mic.isConnected, onText: (f, n) => { got = f; line.textContent = f || n || "Listening…"; }, onStop: () => {
        live = null; mic.classList.remove("on"); if (!mic.isConnected || !got.trim()) return; const near = alike(got, x.t); tries++;
        if (near >= 0.6) { mic.disabled = true; verdict(true, x, near > 0.85 ? "Clear as day!" : "I understood you. Listen once more for the finer sounds."); } else { line.textContent = `I heard “${got}”. Try again, a little slower.`; if (tries > 1) skip.textContent = "Carry on"; }
      } }); if (live) mic.classList.add("on");
    });
    stage.replaceChildren(h("p", { class: "lg-ask" }, "Now you say it"), h("div", { class: "lg-q" }, h("p", { lang }, x.t), heard ? sound(x.t, lang) : null, h("small", null, x.e)), h("div", { class: "lg-micw" }, mic), line); foot.replaceChildren(skip);
  }
  function finish() {
    const share = asked ? right / asked : 1, stars = share >= 0.9 ? 3 : share >= 0.7 ? 2 : 1, got = 10 + right, before = progress(lang).days[day()] || 0;
    const p = earn(lang, got); if (unit) p.units[unit] = Math.max(p.units[unit] || 0, stars);
    const ours = new Set(items.map((x) => x.e)); p.weak = [...p.weak.filter((e) => !ours.has(e)), ...missed].slice(-60); keep(lang, p);
    const after = UNITS[UNITS.findIndex((u) => u.id === unit) + 1], base = `/translate/learn?lang=${lang}`;
    main.replaceChildren(h("section", { class: "lg-end" }, h("div", { class: "e", "aria-hidden": "true" }, "🎉"), h("h2", null, `${title}: done!`), h("p", { class: "stars", "aria-label": `${stars} of 3 stars` }, "★".repeat(stars) + "☆".repeat(3 - stars)), h("p", null, `+${got} points · ${streak()} day streak${before < GOAL && p.days[day()] >= GOAL ? " · today's goal reached" : ""}`),
      missed.size ? h("p", { class: "muted small" }, `${missed.size} to review: ${[...missed].slice(0, 4).join(", ")}`) : h("p", { class: "muted small" }, "Not one mistake. Your teacher would be proud."),
      h("a", { class: "btn big block", href: `${base}&gist=free`, "data-link": "" }, icon("chat"), "Use it: gist with Simrah"), unit && after ? h("a", { class: "btn soft big block", href: `${base}&unit=${after.id}`, "data-link": "" }, `Next: ${unitTitle(lang, after)}`) : null, h("a", { class: "btn ghost block", href: base, "data-link": "" }, "All lessons")));
  }
  draw();
}

/* ---------- gist with Simrah ---------- */
const TOPICS = [["free", "Just gist", "💬"], ["market", "Bargain at the market", "🛒"], ["elder", "Greet an elder", "🙇"], ["transport", "Take a bus or keke", "🛺"], ["food", "Order food", "🍲"], ["family", "Family talk", "🏠"], ["school", "First day at school", "🎒"], ["party", "A wedding", "💃"], ["football", "Football talk", "⚽"], ["clinic", "At the clinic", "🩺"]];
async function gist(main, c, first) {
  const lang = c.code, L = LANGS[lang], prefs = { level: "new", voice: true, ...read("simrah-gist", {}) }; let topic = TOPICS.some(([t]) => t === first) ? first : "free", talkN = 0, busy = false, live = null; const past = [];
  const log = h("div", { class: "lg-log", "aria-live": "polite" }), hints = h("div", { class: "lg-hints" }), left = h("small", { class: "muted" });
  const box = h("textarea", { class: "input", rows: 1, maxlength: 400, placeholder: `Write in ${c.name}, or English if you're stuck…`, "aria-label": "Your message" });
  const mic = h("button", { class: "icon-btn lg-m", type: "button", "aria-label": "Speak", hidden: !canHear(lang) }, icon("mic")), send = h("button", { class: "icon-btn lg-s", type: "button", "aria-label": "Send" }, icon("send"));
  const chips = h("div", { class: "lg-chips", role: "group", "aria-label": "What to gist about" }), level = h("select", { class: "input", "aria-label": "Your level" }, [["new", "Beginner"], ["some", "I know a little"], ["good", "I speak it"]].map(([v, t]) => h("option", { value: v, selected: v === prefs.level }, t)));
  const voice = h("button", { class: "btn soft small", type: "button", "aria-pressed": String(prefs.voice) }), paintVoice = () => { voice.replaceChildren(icon(prefs.voice ? "speaker" : "mute"), prefs.voice ? "Voice on" : "Voice off"); voice.setAttribute("aria-pressed", String(prefs.voice)); };
  voice.addEventListener("click", () => { prefs.voice = !prefs.voice; if (!prefs.voice) stopVoice(); write("simrah-gist", prefs); paintVoice(); }); level.addEventListener("change", () => { prefs.level = level.value; write("simrah-gist", prefs); }); paintVoice();
  const down = () => requestAnimationFrame(() => scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }));
  const hers = (r, quiet) => { const mean = h("p", { class: "m", hidden: true }, r.meaning); log.append(h("div", { class: "lg-b her" }, h("p", { lang }, r.reply), mean, h("div", { class: "row" }, canSay(lang) ? sound(r.reply, lang) : null, r.meaning ? h("button", { class: "lg-x", type: "button", onclick: (e) => { mean.hidden = !mean.hidden; e.currentTarget.textContent = mean.hidden ? "Meaning" : "Hide"; } }, "Meaning") : null)));
    hints.replaceChildren(...(r.suggest || []).map((s) => h("button", { type: "button", onclick: () => post(s.t) }, h("b", { lang }, s.t), h("small", null, s.e)))); if (prefs.voice && !quiet && canSay(lang)) speak(r.reply, lang); down(); };
  async function ask(mineEl) {
    const n = talkN; busy = true; send.disabled = true; hints.replaceChildren(); const dots = h("div", { class: "lg-b her wait", "aria-label": "Simrah is thinking" }, h("i"), h("i"), h("i")); log.append(dots); down();
    try {
      const r = await api.post("/api/translate/gist", { lang, topic, level: prefs.level, messages: past.slice(-12) }, { noOffline: true }); if (n !== talkN || !log.isConnected) return; dots.remove(); past.push({ role: "assistant", content: r.reply });
      if (r.better && mineEl) mineEl.append(h("div", { class: "fix" }, h("b", { lang }, "✨ ", r.better), r.why ? h("small", null, r.why) : null)); left.textContent = r.left == null ? "" : `${r.left} messages left today`; hers(r);
    } catch (e) { if (n !== talkN) return; dots.remove(); if (mineEl) { const t = past.pop(); mineEl.append(h("button", { class: "lg-x", type: "button", onclick: () => { mineEl.remove(); post(t.content); } }, "Send again")); } toast(e.message); }
    finally { if (n === talkN) { busy = false; send.disabled = false; } }
  }
  function post(text) { const t = String(text || "").trim(); if (!t || busy) return; stopVoice(); box.value = ""; past.push({ role: "user", content: t }); const el = h("div", { class: "lg-b me" }, h("p", null, t)); log.append(el); const n = past.filter((m) => m.role === "user").length; if (n <= 20) earn(lang, 2); ask(el); }
  function begin() {
    talkN++; busy = false; send.disabled = false; past.length = 0; stopVoice(); log.replaceChildren(); hints.replaceChildren(); chips.replaceChildren(...TOPICS.map(([id, t, e]) => h("button", { type: "button", class: id === topic ? "on" : "", "aria-pressed": String(id === topic), onclick: () => { topic = id; begin(); } }, `${e} ${t}`)));
    if (topic === "free" && L) { past.push({ role: "assistant", content: L.hello }); hers({ reply: L.hello, meaning: L.helloEn, suggest: [{ t: L.start, e: L.startEn }] }, true); } else ask(null);
  }
  send.addEventListener("click", () => post(box.value)); box.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); post(box.value); } });
  mic.addEventListener("click", async () => { if (live) return live.stop(); stopVoice(); let got = ""; live = await listen({ lang: speechCode(lang), alive: () => mic.isConnected, onText: (f, n) => { got = f; box.value = f || ""; box.placeholder = f || n || "Listening…"; }, onStop: () => { live = null; mic.classList.remove("on"); box.placeholder = `Write in ${c.name}, or English if you're stuck…`; if (got.trim() && mic.isConnected) post(got); } }); if (live) mic.classList.add("on"); });
  main.replaceChildren(chips, h("div", { class: "row between lg-set" }, level, voice), log, h("div", { class: "lg-in" }, hints, h("div", { class: "row" }, box, mic, send), left));
  begin();
}
