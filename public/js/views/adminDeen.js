// Administration → My Deen (v1.23). The Hijri date as Nigeria sights the moon, the prices behind the Zakat calculator,
// the default method and town for prayer times, keeping the whole Qur'an on the server, and how learners use My Deen.
import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { openWho } from "../who.js";
import { hijri, dayIn } from "../deen/prayer.js";
import { PLACES } from "../deen/places.js";
import { METHODS } from "../deen/prayer.js";
import { AYAH_RECITERS, DEFAULT_RECITER, RECITERS, ayahFile } from "../deen/reciters.js";

export async function adminDeen({ main, setTitle, onCleanup }) {
  setTitle("My Deen", "/admin");
  main.className = "main narrow";
  let d = await api.get("/api/admin/deen");
  const s = d.settings;
  const today = dayIn("Africa/Lagos");
  const adj = h("select", { class: "input" }, [-2, -1, 0, 1, 2].map((n) => h("option", { value: n, selected: n === s.hijriAdjust }, `${n > 0 ? "+" : ""}${n} day${Math.abs(n) === 1 ? "" : "s"} · today is ${hijri(today, n).text}`)));
  const method = h("select", { class: "input" }, Object.entries(METHODS).map(([id, m]) => h("option", { value: id, selected: id === s.method }, m.name)));
  const place = h("select", { class: "input" }, PLACES.map((p) => h("option", { value: p.id, selected: p.id === s.place }, p.label)));
  const num = (v) => h("input", { class: "input", type: "number", min: 0, value: v });
  const gold = num(s.goldPerGram), silver = num(s.silverPerGram), fitr = num(s.fitrPerPerson), fidya = num(s.fidyaPerDay ?? 1500);
  const note = h("input", { type: "checkbox", checked: s.hadithNote !== false });
  // v1.46 where the hadith of the day comes from, and the two Sahihs on the server.
  const hadithSource = h("select", { class: "input" }, h("option", { value: "books", selected: s.hadithSource !== "selection" }, "Sahih al-Bukhari and Sahih Muslim (the whole books, a new one every day)"),
    h("option", { value: "selection", selected: s.hadithSource === "selection" }, "The short selection with \"What it teaches\" (about 60)"));
  const booksBox = h("div", { class: "stack" });
  let booksTimer = null;
  const drawBooks = (b) => {
    const j = b.job || {};
    // v2.22 fourteen books: load the missing ones, or tick the ones to download again.
    const missing = b.books.filter((x) => !x.hadith).length;
    const picks = new Set();
    const load = h("button", { class: "btn soft", type: "button", disabled: !!j.running }, icon("download"), missing ? `Load the ${missing} missing book${missing === 1 ? "" : "s"}` : "Download ticked books again");
    load.addEventListener("click", async () => { if (!missing && !picks.size) return toast("Tick the books to download again."); load.disabled = true; try { drawBooks(await api.post("/api/admin/hadith-books/load", picks.size ? { cols: [...picks] } : {})); } catch (e) { toast(e.message); load.disabled = false; } });
    const tick = (x) => h("input", { type: "checkbox", "aria-label": `Download ${x.name} again`, onchange: (e) => (e.target.checked ? picks.add(x.id) : picks.delete(x.id)) });
    const file = h("input", { type: "file", accept: ".gz,.json,application/gzip,application/json", hidden: true });
    const pick = h("button", { class: "btn ghost small", type: "button" }, icon("upload"), "Upload simrah-hadith-books.json.gz instead");
    pick.addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      const f = file.files?.[0]; if (!f) return;
      pick.disabled = true; pick.replaceChildren(icon("upload"), "Uploading…");
      try { const r = await api.upload("/api/admin/hadith-books/upload", f, (p) => pick.replaceChildren(icon("upload"), `Uploading… ${Math.round(p * 100)}%`)); toast("Both books are loaded."); drawBooks(r); }
      catch (e) { toast(e.message); pick.disabled = false; pick.replaceChildren(icon("upload"), "Upload simrah-hadith-books.json.gz instead"); }
    });
    booksBox.replaceChildren(
      h("ul", { class: "small", style: { margin: 0, listStyle: "none", paddingLeft: 0 } }, b.books.map((x) => h("li", null, h("label", { class: "row", style: { gap: "6px" } }, x.hadith ? tick(x) : h("span", { style: { width: "13px" } }), h("b", null, x.name), x.hadith ? ` · ${x.hadith.toLocaleString()} hadith in ${x.chapters} books` : " · not loaded yet")))),
      j.running ? h("p", { class: "small" }, icon("refresh"), ` ${j.step}…`) : j.error ? h("p", { class: "notice small" }, `Some books didn't download: ${j.error}. Try again, or upload the file.`) : null,
      b.loadedAt && !j.running ? h("small", { class: "muted" }, `Loaded ${new Date(b.loadedAt).toLocaleString()} (${b.from === "file" ? "from your file" : "from the internet"}).`) : null,
      h("div", { class: "row wrap", style: { gap: "8px" } }, load, pick, file),
      b.loaded ? h("a", { class: "small", href: "/deen/books", "data-link": "" }, "Open the books as learners see them ", icon("next")) : null);
    clearTimeout(booksTimer);
    if (j.running) booksTimer = setTimeout(async () => { if (!main.isConnected) return; drawBooks(await api.get("/api/admin/hadith-books").catch(() => b)); }, 3000);
  };
  // v1.47 Islamic books from the catalogue in Deen Academy. v1.48 every listed book is in, under its subject; move or leave out.
  const schoolBooksBox = h("div", { class: "stack" });
  const drawSchoolBooks = (sb) => {
    const out = new Set(sb.books.filter((b) => !b.included).map((b) => b.id));
    const moved = Object.fromEntries(sb.books.map((b) => [b.id, b.faculty]));
    const saveSb = h("button", { class: "btn soft", type: "button" }, icon("check"), "Save Deen Academy books");
    saveSb.addEventListener("click", async () => {
      saveSb.disabled = true;
      try { drawSchoolBooks(await api.put("/api/admin/deen/school-books", { exclude: [...out], faculty: moved })); toast("Saved. Learners find each book under its subject."); } catch (e) { toast(e.message); saveSb.disabled = false; }
    });
    schoolBooksBox.replaceChildren(
      h("p", { class: "small muted", style: { margin: 0 } }, "Every Islamic book listed in the Library goes into Deen Academy by itself, under the subject it teaches (al-Muwatta under fiqh), and is taught chapter by chapter like the school's own lessons. Learners need every book in the school to graduate. Change a book's subject, or untick it to leave it out."),
      sb.books.length ? h("div", { class: "dsb-list" }, sb.books.map((b) => {
        const box = h("input", { type: "checkbox", checked: !out.has(b.id), "aria-label": `${b.title} in Deen Academy` });
        box.addEventListener("change", () => { box.checked ? out.delete(b.id) : out.add(b.id); box.closest(".dsb-row")?.classList.toggle("off", !box.checked); });
        const sel = h("select", { class: "input", "aria-label": `Subject for ${b.title}` }, sb.subjects.map((x) => h("option", { value: x.id, selected: x.id === b.faculty }, x.title)));
        sel.addEventListener("change", () => { moved[b.id] = sel.value; });
        const adds = Number(b.adds) || 0;
        return h("div", { class: "dsb-row" + (out.has(b.id) ? " off" : "") },
          h("label", { class: "dsb-top" }, box, h("b", null, b.title)),
          h("small", null, `${b.lessons || 0} chapter${b.lessons === 1 ? "" : "s"}${b.topic ? ` · ${b.topic}` : ""} · ${adds === 0 ? "not added yet" : adds === 1 ? "added once" : `added ${adds} times`}`),
          h("label", { class: "dsb-sub" }, h("span", null, b.faculty === b.auto ? "Subject" : `Subject (you moved it; the app suggests ${sb.subjects.find((x) => x.id === b.auto)?.title || b.auto})`), sel));
      })) : h("p", { class: "small muted" }, "No Islamic books are listed in the Library yet. Build one in Administration → Islamic books; it joins Deen Academy by itself."),
      sb.books.length ? saveSb : null);
  };
  api.get("/api/admin/deen/school-books").then(drawSchoolBooks).catch((e) => schoolBooksBox.replaceChildren(h("p", { class: "small muted" }, e.message)));
  // v1.50 Simrah reviews Deen Academy: lessons that repeat each other, and untidy titles.
  const reviewBox = h("div", { class: "stack" });
  let reviewTimer = 0;
  const FROM = { course: "Course", library: "Knowledge Library", book: "Book" };
  const lessonLine = (l) => h("span", null, h("b", null, l.title), h("small", { class: "muted" }, ` · ${FROM[l.source] || ""}${l.group ? `: ${l.group}` : ""}`));
  const drawReview = (r) => {
    clearTimeout(reviewTimer);
    const j = r.job || {};
    const run = (useAi) => h("button", { class: useAi ? "btn" : "btn ghost", type: "button", disabled: !!j.running, onclick: async (e) => {
      e.currentTarget.disabled = true;
      try { drawReview(await api.post("/api/admin/deen/review", { useAi })); toast(useAi ? "Simrah is reviewing the school…" : "Matching lessons by title…"); } catch (err) { toast(err.message); e.currentTarget.disabled = false; }
    } }, icon(useAi ? "sparkle" : "search"), useAi ? `Let ${state.config.assistantName} review the school` : "Match by title only (no AI)");
    const parts = [
      h("p", { class: "small muted", style: { margin: 0 } }, `With the courses, the Knowledge Library and the books together, some lessons teach the same topic. ${state.config.assistantName} finds them subject by subject and keeps one lesson for each topic (a course lesson first); the others become optional, and a pass in any of them counts. She also tidies untidy titles. Nothing changes until you apply it.`),
      h("p", { class: "small", style: { margin: 0 } }, `${r.merged.length} lesson${r.merged.length === 1 ? " is" : "s are"} covered by another · ${r.titles} title${r.titles === 1 ? "" : "s"} tidied${r.appliedAt ? ` · last applied ${new Date(r.appliedAt).toLocaleDateString()}` : ""}`),
      j.running ? h("p", { class: "small" }, icon("refresh"), ` Reviewing ${j.step || ""}… ${j.done || 0} of ${j.total || 9} subjects`) : null,
      j.error && !j.running ? h("p", { class: "notice small" }, j.error) : null,
      h("div", { class: "row wrap", style: { gap: "8px" } }, run(true), run(false)),
    ];
    const p = r.pending;
    if (p && !j.running) {
      const pick = new Set(p.merges.map((m) => m.i));
      let tidy = true;
      const apply = h("button", { class: "btn", type: "button" }, icon("check"), "Apply the ticked suggestions");
      apply.addEventListener("click", async () => { apply.disabled = true; try { drawReview(await api.put("/api/admin/deen/review", { merges: [...pick], titles: tidy })); toast("Applied. Learners now study each topic once."); } catch (e) { toast(e.message); apply.disabled = false; } });
      const tidyBox = h("input", { type: "checkbox", checked: true });
      tidyBox.addEventListener("change", () => { tidy = tidyBox.checked; });
      parts.push(h("div", { class: "card flat stack dn-review" },
        h("b", null, `${p.ai ? state.config.assistantName + "'s" : "The title match's"} suggestions (${new Date(p.at).toLocaleString()})`),
        p.merges.length ? h("div", { class: "dsb-list" }, p.merges.map((m) => {
          const box = h("input", { type: "checkbox", checked: true, "aria-label": `Merge into ${m.keep.title}` });
          box.addEventListener("change", () => (box.checked ? pick.add(m.i) : pick.delete(m.i)));
          return h("div", { class: "dsb-row" },
            h("label", { class: "dsb-top" }, box, h("span", null, h("small", { class: "muted" }, `${m.subject} · keep`), h("br"), lessonLine(m.keep))),
            h("div", { class: "dsb-sub" }, h("span", null, `Covered by it: ${m.why}`), ...m.drop.map((d) => h("span", null, "• ", lessonLine(d)))));
        })) : h("p", { class: "small muted" }, "No lessons repeat each other."),
        p.titles.length ? h("label", { class: "dsb-top" }, tidyBox, h("span", null, `Also tidy ${p.titles.length} title${p.titles.length === 1 ? "" : "s"}`, h("details", null, h("summary", { class: "small" }, "See them"), h("ul", { class: "small" }, p.titles.slice(0, 200).map((t) => h("li", null, `${t.title} → `, h("b", null, t.to))))))) : null,
        h("div", { class: "row wrap", style: { gap: "8px" } }, apply,
          h("button", { class: "btn ghost", type: "button", onclick: async () => { try { drawReview(await api.put("/api/admin/deen/review", { discard: true })); } catch (e) { toast(e.message); } } }, "Discard"))));
    }
    if (r.merged.length) parts.push(h("details", { class: "card flat" }, h("summary", null, `Lessons covered by another (${r.merged.length})`),
      h("ul", { class: "stack small", style: { listStyle: "none", padding: 0 } }, r.merged.map((m) => h("li", { class: "row between", style: { gap: "8px" } },
        h("span", { class: "grow" }, lessonLine(m.drop), h("br"), h("small", { class: "muted" }, "→ covered by "), lessonLine(m.keep)),
        h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { drawReview(await api.put("/api/admin/deen/review", { undo: m.drop.id })); toast("Undone: that lesson is required again."); } catch (e) { toast(e.message); } } }, "Undo"))))));
    reviewBox.replaceChildren(...parts.filter(Boolean));
    if (j.running) reviewTimer = setTimeout(async () => { if (!main.isConnected) return; drawReview(await api.get("/api/admin/deen/review").catch(() => r)); }, 3000);
  };
  api.get("/api/admin/deen/review").then(drawReview).catch((e) => reviewBox.replaceChildren(h("p", { class: "small muted" }, e.message)));
  api.get("/api/admin/hadith-books").then(drawBooks).catch((e) => booksBox.replaceChildren(h("p", { class: "small muted" }, e.message)));
  const auto = h("input", { type: "checkbox", checked: s.autoPrices !== false });
  // v1.30 the Qur'an reciter learners hear. Listen plays the opening of al-Fatihah in each voice.
  let reciter = s.reciter || DEFAULT_RECITER;
  let sample = null;
  const reciterList = h("div", { class: "dn-reciters", role: "radiogroup", "aria-label": "Qur'an reciter" });
  const drawReciters = () => reciterList.replaceChildren(...AYAH_RECITERS.map((r) => {
    const play = h("button", { class: "btn ghost small", type: "button", "aria-label": `Listen to ${r.name}` }, icon("play"), "Listen");
    play.addEventListener("click", (e) => {
      e.preventDefault();
      sample?.pause();
      const a = new Audio(ayahFile(r, { g: 1, surah: 1, ayah: 1 }));
      a.addEventListener("ended", () => { if (sample === a && !a.dataset.second) { a.dataset.second = "1"; a.src = ayahFile(r, { g: 2, surah: 1, ayah: 2 }); a.play().catch(() => {}); } });
      sample = a;
      sample.play().catch(() => toast("Couldn't play that just now. Check the connection."));
    });
    return h("label", { class: "dn-reciter" + (r.id === reciter ? " on" : "") },
      h("input", { type: "radio", name: "reciter", value: r.id, checked: r.id === reciter, onchange: () => { reciter = r.id; drawReciters(); } }),
      h("span", { class: "grow" }, h("b", null, r.name), h("small", null, r.note), h("small", { class: "dn-reciter-ar", dir: "rtl", lang: "ar" }, r.ar)),
      play);
  }));
  drawReciters();
  onCleanup(() => sample?.pause());
  // v2.65 reciters the school adds itself (male or female voices): a folder of 001.mp3 … 114.mp3 on any https server.
  let extras = Array.isArray(s.extraReciters) ? s.extraReciters.map((x) => ({ ...x })) : [];
  const extraBox = h("div", { class: "stack" });
  const drawExtras = () => {
    const nm = h("input", { class: "input", placeholder: "Name, e.g. Hajjah Maria Ulfah", maxlength: 80 });
    const arIn = h("input", { class: "input", placeholder: "Name in Arabic (optional)", dir: "rtl", maxlength: 80 });
    const url = h("input", { class: "input", type: "url", placeholder: "https://…/ (the folder with 001.mp3 to 114.mp3)", maxlength: 300 });
    const note = h("input", { class: "input", placeholder: "A short note, e.g. Indonesia · tajweed", maxlength: 120 });
    const gender = h("select", { class: "input" }, h("option", { value: "f" }, "Woman's voice"), h("option", { value: "m" }, "Man's voice"));
    const tagSel = h("select", { class: "input" }, ["melodious", "emotional", "calm", "teaching", "westafrica"].map((t) => h("option", { value: t }, t)));
    const test = h("button", { type: "button", class: "btn ghost small" }, icon("play"), "Test al-Fatihah");
    test.addEventListener("click", () => { sample?.pause(); const u = url.value.trim(); if (!/^https:\/\//.test(u)) return toast("Enter an https link first."); sample = new Audio(`${u.replace(/\/?$/, "/")}001.mp3`); sample.play().catch(() => toast("That folder didn't play 001.mp3. Check the link.")); });
    const add = h("button", { type: "button", class: "btn soft small" }, icon("plus"), "Add reciter");
    add.addEventListener("click", () => {
      if (!nm.value.trim() || !/^https:\/\//.test(url.value.trim())) return toast("A name and an https folder link are needed.");
      extras.push({ id: `r${Date.now().toString(36)}`, name: nm.value.trim(), ar: arIn.value.trim(), note: note.value.trim(), server: url.value.trim(), gender: gender.value, tags: tagSel.value });
      drawExtras(); toast("Added. Press Save below to give it to everyone.");
    });
    extraBox.replaceChildren(
      ...extras.map((x) => h("div", { class: "row between", style: { gap: "8px" } }, h("span", { class: "grow" }, h("b", null, x.name), h("small", { class: "muted", style: { display: "block" } }, `${x.gender === "f" ? "Woman's voice" : "Man's voice"} · ${x.note || x.server}`)),
        h("button", { type: "button", class: "btn ghost small", onclick: () => { extras = extras.filter((y) => y !== x); drawExtras(); } }, icon("trash"), "Remove"))),
      h("div", { class: "grid two", style: { gap: "8px" } }, nm, arIn, url, note, gender, tagSel), h("div", { class: "row", style: { gap: "8px" } }, test, add));
  };
  drawExtras();
  const priceBox = h("div", { class: "dn-price-box" });
  const drawPrices = () => {
    const p = d.prices?.stored;
    const refresh = h("button", { class: "btn soft small", type: "button" }, icon("refresh"), "Update now");
    refresh.addEventListener("click", async () => {
      refresh.disabled = true;
      try { const r = await api.post("/api/admin/deen/prices", {}); d.prices = r.prices; drawPrices(); toast("Prices updated"); } catch (e) { toast(e.message); refresh.disabled = false; }
    });
    const when = p ? new Date(p.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
    priceBox.replaceChildren(
      p ? h("div", { class: "dn-price-live" },
        h("div", null, h("small", null, "Gold today"), h("b", null, `₦${p.goldPerGram.toLocaleString()}`), h("small", null, "per gram")),
        h("div", null, h("small", null, "Silver today"), h("b", null, `₦${p.silverPerGram.toLocaleString()}`), h("small", null, "per gram")),
        h("div", null, h("small", null, "Nisab (gold, 85 g)"), h("b", null, `₦${(p.goldPerGram * 85).toLocaleString()}`), h("small", null, `silver: ₦${(p.silverPerGram * 595).toLocaleString()}`)))
        : h("p", { class: "small muted", style: { margin: 0 } }, "No live price yet. It's fetched in the background within a few hours of the app starting; tap Update now to fetch it straight away."),
      h("div", { class: "row between wrap", style: { gap: "8px" } },
        h("small", { class: "muted" }, p ? `As of ${when} · $${p.goldUsdOz.toLocaleString()} an ounce of gold at ₦${p.usdNgn.toLocaleString()} to the dollar${d.prices.using ? "" : " (not in use)"}` : ""),
        refresh),
      d.prices?.lastError ? h("small", { class: "muted" }, `Last problem: ${d.prices.lastError}`) : null);
  };
  drawPrices();
  const save = h("button", { class: "btn block" }, "Save");
  save.addEventListener("click", async () => {
    save.disabled = true;
    try {
      await api.put("/api/admin/deen", { hijriAdjust: Number(adj.value), method: method.value, place: place.value, goldPerGram: Number(gold.value), silverPerGram: Number(silver.value), fitrPerPerson: Number(fitr.value), fidyaPerDay: Number(fidya.value), hadithNote: note.checked, hadithSource: hadithSource.value, autoPrices: auto.checked, reciter, extraReciters: extras });
      toast("Saved. Learners see it the next time they open My Deen.");
    } catch (e) { toast(e.message); } finally { save.disabled = false; }
  });
  const quranState = h("p", { class: "small" });
  const keep = h("button", { class: "btn soft", type: "button" }, icon("download"), "Keep the whole Qur'an on the server");
  const drawQuran = () => {
    const sv = d.quran.saving;
    quranState.textContent = sv?.running ? `Saving… ${sv.done} of 114 surahs${sv.failed ? `, ${sv.failed} failed` : ""}.` : `${d.quran.saved} of 114 surahs are saved on the server.${sv?.failed ? ` ${sv.failed} couldn't be fetched; try again.` : ""}`;
    keep.disabled = !!sv?.running || d.quran.saved >= 114;
  };
  let timer = 0;
  const poll = async () => {
    d = await api.get("/api/admin/deen").catch(() => d);
    drawQuran();
    if (d.quran.saving?.running) timer = setTimeout(poll, 3000);
  };
  keep.addEventListener("click", async () => {
    keep.disabled = true;
    try { const r = await api.post("/api/admin/deen/quran", {}); d.quran = { saved: r.saved, saving: r.saving }; drawQuran(); timer = setTimeout(poll, 2000); } catch (e) { toast(e.message); keep.disabled = false; }
  });
  onCleanup(() => clearTimeout(timer));
  drawQuran();
  const st = d.stats;
  // v1.33: every number that counts learners opens the list of who they are.
  const stat = (label, value, note, key) => h(key ? "button" : "div", { class: "stat-tile" + (key ? " tap" : ""), ...(key ? { type: "button", onclick: () => openWho(key, label), "aria-label": `${label}: ${value}. See who` } : {}) },
    h("span", { class: "st-label" }, label), h("b", { class: "st-value" }, String(value)), note ? h("small", { class: "st-note" }, note) : null, key ? h("small", { class: "st-who" }, "See who ›") : null);
  main.replaceChildren(
    h("div", { class: "stat-row" },
      stat("Set up My Deen", st.setUp, "learners", "deenSetUp"), stat("Active this week", st.activeWeek, "ticked something", "deenActive"),
      stat("Azkar today", st.azkarToday, "learners", "deenAzkar"), stat("Reminders sent today", st.sentToday, null, "deenSent"),
      stat("On reminders", st.reminders, "with notifications on a phone", "deenReminders"), stat("Questions asked", st.questions, "Ask Simrah", "deenQuestions"),
      stat("Hadith notes today", st.notesToday ?? 0, "written by Simrah", "deenNotes"), stat("Al-Kahf this week", st.kahfFriday ?? 0, "learners confirmed", "deenKahf"),
      stat("In Deen Academy", st.learners ?? 0, "learners", "deenSchool"), stat("Nikah & Usrah", st.circles ?? 0, "circles", "deenCircles"),
      // v1.30 enrolment and the Knowledge Library
      stat("Enrolled students", d.school?.enrolled ?? 0, "Deen Academy", "deenEnrolled"), stat("Library lessons written", `${d.school?.knowledgeReady ?? 0} of ${d.school?.knowledgeTotal ?? 0}`, `${d.school?.knowledgeDone ?? 0} read in all`, "deenLibrary")),
    h("a", { class: "card flat dn-admin-row", href: "/admin/deen/audio", "data-link": "" }, icon("mic"),
      h("div", { class: "grow" }, h("b", null, "Recordings"), h("small", null, `Record or upload the Arabic and a Hausa explanation of the azkar, duas, Names, hadith and lessons. ${d.audio?.stats?.count || 0} so far.`)), icon("next")),
    h("a", { class: "card flat dn-admin-row", href: "/admin/library/videos?scope=deen", "data-link": "" }, icon("play"),
      h("div", { class: "grow" }, h("b", null, "Deen Academy videos"), h("small", null, "Links, whole YouTube channels and playlists, or your own video files. Simrah sorts each into a subject, and keeps 240p and MP3 copies of the ones you have permission for.")), icon("next")),
    h("a", { class: "card flat dn-admin-row", href: "/admin/deen/subjects", "data-link": "" }, icon("layers"),
      h("div", { class: "grow" }, h("b", null, "Deen Academy subjects"), h("small", null, "Add a subject of your own with its lessons (Simrah writes each in full, with its exam), or take a subject out of the school.")), icon("next")),
    h("a", { class: "card flat dn-admin-row", href: "/admin/library?tab=islamic&from=deen", "data-link": "" }, icon("library"),
      h("div", { class: "grow" }, h("b", null, "Islamic book register"), h("small", null, "Deen book accessions, call numbers, missing details, duplicates and the register CSV. This same register is also in Administration → The Library.")), icon("next")),
    h("a", { class: "card flat dn-admin-row", href: "/admin/certificates?kind=deen", "data-link": "" }, icon("award"),
      h("div", { class: "grow" }, h("b", null, "Deen Academy, Nikah and Usrah certificates"), h("small", null, "See the certificates, change their wording, and see who has earned one.")), icon("next")),
    h("a", { class: "card flat dn-admin-row", href: "/deen/ramadan", "data-link": "" }, icon("lantern"),
      h("div", { class: "grow" }, h("b", null, "Preview Ramadan"), h("small", null, "Open Ramadan and pick any day of the month to see it as learners will.")), icon("next")),
    h("section", { class: "card stack" }, h("h3", null, "Hijri date"),
      h("label", { class: "field" }, h("span", null, "Move the Hijri date for everyone"), adj, h("small", { class: "muted" }, "The app starts from the Umm al-Qura calendar. When the Sultan of Sokoto announces the new moon a day later (or earlier), change this so Ramadan, the Eids and the white days match Nigeria. Learners can still set their own."))),
    h("section", { class: "card stack" }, h("h3", null, "Prayer times"),
      h("label", { class: "field" }, h("span", null, "Default method"), method),
      h("label", { class: "field" }, h("span", null, "Default town (before a learner chooses)"), place)),
    h("section", { class: "card stack" }, h("h3", null, "Qur'an reciter"),
      h("p", { class: "small muted", style: { margin: 0 } }, "Everyone hears this reciter in the Qur'an, the ayahs of the azkar and saved surahs. Tap Listen, choose, then Save below. (Learners will be able to choose their own later.)"),
      reciterList),
    h("section", { class: "card stack" }, h("h3", null, "Add reciters (including women's voices)"),
      h("p", { class: "small muted", style: { margin: 0 } }, "Add any reciter whose recitation is online as one file per surah (001.mp3 to 114.mp3), for example a qari'ah your school trusts. They appear in every learner's reciter list, under their mood and, for women, under Women's voices. Only add audio you are allowed to share."),
      extraBox),
    h("section", { class: "card stack" }, h("h3", null, "Zakat prices"),
      h("label", { class: "check-row" }, auto, h("span", null, h("b", null, "Let Simrah update the gold and silver prices"), h("small", { class: "muted", style: { display: "block" } }, "Worked out every few hours from the world price of gold and silver and the dollar rate, so the Zakat nisab stays right. Free, and no key needed."))),
      priceBox,
      h("p", { class: "small", style: { margin: "4px 0 0" } }, h("b", null, "Your own prices"), " (used if the automatic ones can't be fetched, or when automatic is off)"),
      h("label", { class: "field" }, h("span", null, "Gold, ₦ per gram"), gold), h("label", { class: "field" }, h("span", null, "Silver, ₦ per gram"), silver),
      h("label", { class: "field" }, h("span", null, "Zakat al-Fitr, ₦ per person (about 2.5 kg of rice or grain)"), fitr),
      h("label", { class: "field" }, h("span", null, "Fidya, ₦ per day (one meal for a poor person)"), fidya),
      h("small", { class: "muted" }, "Learners can still type today's price themselves in the Zakat calculator.")),
    h("section", { class: "card stack" }, h("h3", null, "Daily hadith"),
      h("label", { class: "field" }, h("span", null, "The hadith of the day comes from"), hadithSource),
      h("small", { class: "muted" }, "The hadith itself never uses the AI. Until the books below are loaded, the short selection is used. Only the personal note below costs anything: switch it off to have no AI cost here at all."),
      h("label", { class: "check-row" }, note, h("span", null, h("b", null, "Simrah's personal note on the daily hadith"), h("small", { class: "muted", style: { display: "block" } }, "One short AI note a day per learner who opens it (about ₦0.15 each on Muse Spark Contributor). Plans decide who gets it: App settings → Plans."))),
      h("small", { class: "muted" }, "Questions to Simrah about Islam are counted apart from the companion's, with a daily number per plan (App settings → Plans, and Allowances during the pilot).")),
    save,
    h("section", { class: "card stack" }, h("h3", null, "Books of Deen Academy"),
      schoolBooksBox),
    h("section", { class: "card stack" }, h("h3", null, "Review Deen Academy"), reviewBox),
    h("section", { class: "card stack" }, h("h3", null, "Hadith books: Sahih al-Bukhari and Sahih Muslim"),
      h("p", { class: "small muted", style: { margin: 0 } }, "The complete books in Arabic and English (about 15,000 hadith), kept on your server: learners read and search them in My Deen, Islamic books and Deen Academy, the hadith of the day comes from them, and when Simrah quotes al-Bukhari or Muslim the real text is shown beside it. No AI. The server downloads them once from the free, public-domain hadith collection on GitHub (about 26 MB, a minute or two). If your server can't reach it, upload the file instead."),
      booksBox),
    h("section", { class: "card stack" }, h("h3", null, "The Qur'an text"),
      h("p", { class: "small muted" }, "Each surah (Arabic, with the English of Saheeh International and the Hausa of Abubakar Mahmud Gumi) is fetched from the free Al Quran Cloud service the first time someone opens it, then kept on the server. Save it all now so the Qur'an never depends on that service. It takes a minute or two and about 5 MB."),
      quranState, keep));
}
