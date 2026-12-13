// Administration → Simrah AI → Voice (v1.22, moved to its own file in v2.65): which speech service reads lessons
// aloud (the phone's own voice when none is set), the voices on the key, one voice per language, a real Hausa voice,
// Simrah's own cloned voice, and the Arabic voice for My Deen.
import { api } from "../api.js";
import { refreshUser } from "../main.js";
import { h, icon, toast } from "../ui.js";

/** ctx: { d, who, select, field, section, saving, redraw(d) } from the Simrah AI hub. */
export function voiceSection(ctx) {
  const { who, select, field, section, saving } = ctx;
  let d = ctx.d;
  const draw = () => ctx.redraw(d);
  const v = d.voice, st = v.settings, P = v.providers;
  const label = (id) => `${P[id].name}${id === "azure" ? " (recommended: free tier, Nigerian voices)" : ""}${id !== "device" && !P[id].key ? " · no key yet" : ""}`;
  const provider = select(st.provider, { "": `Server setting (${P[v.env.provider]?.name || P.device.name})`, ...Object.fromEntries(Object.keys(P).map((id) => [id, label(id)])) });
  const list = h("datalist", { id: "voice-names" });
  const name = h("input", { class: "input", maxlength: 80, value: st.voice, list: "voice-names" });
  const model = h("input", { class: "input", maxlength: 80, value: st.model });
  const region = h("input", { class: "input", maxlength: 40, value: st.region, placeholder: v.env.region || "e.g. westeurope" });
  const style = h("textarea", { class: "input", rows: 3, maxlength: 400, placeholder: v.defaultStyle }, st.style);
  const rate = h("input", { type: "range", min: -20, max: 20, step: 2, value: st.rate });
  const rateNote = h("small", { class: "muted" });
  const fName = field("Voice", name), fModel = field("Model", model), fRegion = field("Azure region", region, "Shown next to the key in the Azure portal (Keys and Endpoint)."), fStyle = field("How she speaks", style, "Gemini and OpenAI follow this. Empty uses the warm-teacher style shown greyed.");
  const which = () => provider.value || v.env.provider || "device";
  const sync = () => {
    const id = P[which()] ? which() : "device";
    list.replaceChildren(...P[id].voices.map((x) => h("option", { value: x })));
    name.placeholder = P[id].voices[0] || "";
    model.placeholder = P[id].model || "";
    fName.hidden = id === "device"; fModel.hidden = id === "device" || id === "azure"; fRegion.hidden = id !== "azure"; fStyle.hidden = !["gemini", "openai"].includes(id);
    rateNote.textContent = `Speed: ${Number(rate.value) === 0 ? "normal" : `${rate.value > 0 ? "+" : ""}${rate.value}%`}`;
  };
  provider.addEventListener("change", () => {
    if (provider.value !== st.provider) { name.value = ""; model.value = ""; for (const k of Object.keys(byLang)) delete byLang[k]; loaded = null; browse.hidden = true; loadNote.textContent = ""; drawLangs(); }
    sync();
  });
  rate.addEventListener("input", sync);
  sync();
  // v1.44 every voice the key offers, in every language, and a voice for each language the app speaks.
  const SAMPLE = { en: `Hello! I'm ${who}. Let's learn how plants make their own food.`, ha: `Sannu! Ni ce ${who}. Bari mu koyi yadda tsirrai ke yin abincinsu.`, yo: `Ẹ n lẹ! Èmi ni ${who}. Ẹ jẹ́ ká kọ́ bí ewéko ṣe ń ṣe oúnjẹ wọn.`, ig: `Ndewo! Abụ m ${who}. Ka anyị mụta otú osisi si eme nri ha.`, pcm: `How far! Na me be ${who}. Make we learn how plant dey take make im own food.`, ar: "مرحبا! هيا نتعلم كيف تصنع النباتات غذاءها.", fr: `Bonjour ! Je suis ${who}. Apprenons comment les plantes fabriquent leur nourriture.` };
  const byLang = { ...(st.byLang || {}) };
  const langSel = new Map();
  let loaded = null;
  const langRows = h("div", { class: "stack vl-langs" });
  const drawLangs = () => langRows.replaceChildren(...v.langs.map(([id, label]) => {
    const ids = loaded ? loaded.suits[id] : [];
    const opts = loaded ? ids.map((x) => loaded.voices.find((vv) => vv.id === x)).filter(Boolean) : [];
    if (byLang[id] && !opts.some((o) => o.id === byLang[id])) opts.unshift({ id: byLang[id], name: byLang[id], langName: "" });
    const sel = h("select", { class: "input" }, h("option", { value: "" }, "Same as the main voice"),
      opts.map((o) => h("option", { value: o.id, selected: byLang[id] === o.id }, `${o.name}${o.langName ? ` · ${o.langName}` : ""}${o.gender ? ` · ${o.gender}` : ""}`)));
    sel.addEventListener("change", () => { if (sel.value) byLang[id] = sel.value; else delete byLang[id]; });
    langSel.set(id, sel);
    const hear = h("button", { class: "btn ghost small", type: "button", "aria-label": `Hear the ${label} voice` }, icon("speaker"));
    hear.addEventListener("click", () => play(hear, { voice: sel.value || name.value, text: SAMPLE[id], lang: id }));
    const none = loaded && !ids.length ? h("small", { class: "tiny muted" }, `No voice on this key speaks ${label}. The main voice (or the phone) reads it.`) : null;
    return h("div", { class: "vl-lang" }, h("b", null, label), h("div", { class: "row", style: { gap: "6px" } }, sel, hear), none);
  }));
  let sampleAudio = null;
  const play = async (btn, { voice: vv, text, lang = "" }) => {
    if (which() === "device") return toast("Choose a voice service first.");
    btn.disabled = true;
    try {
      const res = await fetch("/api/admin/simrah/voice/test", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body(), voice: vv, text, ...(lang ? { lang } : {}) }) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `The voice service said ${res.status}`);
      if (sampleAudio) URL.revokeObjectURL(sampleAudio.src);
      sampleAudio = new Audio(URL.createObjectURL(await res.blob()));
      await sampleAudio.play();
    } catch (e) { toast(e.message, "error"); }
    btn.disabled = false;
  };
  const filter = h("select", { class: "input", "aria-label": "Language" });
  const find = h("input", { class: "input", type: "search", placeholder: "Search voices", "aria-label": "Search voices" });
  const voiceList = h("ul", { class: "vl-list" });
  const drawList = () => {
    if (!loaded) return;
    const q = find.value.trim().toLowerCase();
    const rows = loaded.voices.filter((x) => (!filter.value || x.lang === filter.value) && (!q || `${x.name} ${x.id} ${x.langName}`.toLowerCase().includes(q))).slice(0, 150);
    voiceList.replaceChildren(...rows.map((x) => {
      const hear = h("button", { class: "icon-btn", type: "button", "aria-label": `Hear ${x.name}` }, icon("speaker"));
      const lang = (x.lang || "").split("-")[0];
      hear.addEventListener("click", () => play(hear, { voice: x.id, text: SAMPLE[lang] || SAMPLE.en }));
      const use = h("button", { class: "btn ghost small", type: "button" }, "Use as main");
      use.addEventListener("click", () => { name.value = x.id; toast(`${x.name} is the main voice. Save to keep it.`); });
      return h("li", null, h("span", { class: "grow" }, h("b", null, x.name), h("small", null, [x.langName, x.gender, x.multilingual ? "speaks several languages" : ""].filter(Boolean).join(" · "))), hear, use);
    }), rows.length ? null : h("li", { class: "muted small" }, "No voice matches."));
  };
  filter.addEventListener("change", drawList);
  find.addEventListener("input", drawList);
  const loadBtn = h("button", { class: "btn soft small", type: "button" }, icon("download"), "Load the voices on this key");
  const loadNote = h("small", { class: "muted" });
  loadBtn.addEventListener("click", async () => {
    if (which() === "device") return toast("Choose a voice service first.");
    loadBtn.disabled = true; loadNote.textContent = "Asking the service…";
    try {
      loaded = await api.get(`/api/admin/simrah/voice/list?provider=${encodeURIComponent(which())}&region=${encodeURIComponent(region.value || v.env.region || "")}`);
      filter.replaceChildren(h("option", { value: "" }, `Every language (${loaded.voices.length} voices)`), ...loaded.langs.map((l) => h("option", { value: l.id }, `${l.name} (${l.count})`)));
      list.replaceChildren(...loaded.voices.map((x) => h("option", { value: x.id }, `${x.name} · ${x.langName}`)));
      loadNote.textContent = `${loaded.voices.length} voices in ${loaded.langs.length} language${loaded.langs.length === 1 ? "" : "s"}.`;
      browse.hidden = false;
      drawList(); drawLangs();
    } catch (e) { loadNote.textContent = e.message; }
    loadBtn.disabled = false;
  });
  const browse = h("div", { class: "stack", hidden: true }, h("div", { class: "row wrap", style: { gap: "8px" } }, filter, find), voiceList);
  drawLangs();
  const voicesBox = h("div", { class: "stack", style: { marginTop: "12px" } },
    h("h3", { class: "small" }, "Voices on your key, and one for each language"),
    h("p", { class: "small muted", style: { margin: 0 } }, "Load the list to see every voice your speech key offers, in every language, and hear any of them. Then choose who reads each language: a line in Hausa, Yoruba, Igbo, Pidgin, Arabic or French is read by its own voice; everything else by the main voice."),
    h("div", { class: "row wrap", style: { gap: "8px", alignItems: "center" } }, loadBtn, loadNote), browse, langRows,
    // v1.56 hearing Hausa: phones can't turn Hausa speech into text, so the server writes it down
    h("div", { class: `notice ${v.hear?.on ? "ok" : ""}`, style: { marginTop: "8px" } }, icon("mic"), " ",
      v.hear?.on ? `Hausa listening is on: ${v.hear.name}, with the key from ${v.hear.from}. Learners can talk to ${who} in Hausa (up to ${v.hear.daily} turns a day each).`
        : h("span", null, `Hausa listening is off. Phones can't turn Hausa speech into text, so add a key under `, h("a", { href: "/admin/services", "data-link": "" }, "Keys & services → Simrah's voice"), " (OpenAI, Gemini or ElevenLabs). If the AI engine is Gemini or OpenAI, it is used and nothing is needed.")),
    libraryBox(), ownVoiceBox());
  // v1.58.1 Test key: which ElevenLabs key is used (its last four characters and where it was saved), the plan, the
  // characters left, voice cloning, and what the key may do.
  function keyTest() {
    const out = h("div", { class: "kt-out" });
    const btn = h("button", { class: "btn ghost small", type: "button" }, icon("key"), "Test my ElevenLabs key");
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      out.replaceChildren(h("p", { class: "small muted" }, "Asking ElevenLabs…"));
      try {
        const r = await api.get("/api/admin/simrah/voice/eleven-key");
        const c = r.characters;
        out.replaceChildren(h("div", { class: `notice ${r.ok ? "ok" : ""} small` },
          h("p", null, h("b", null, r.ok ? "✓ " : "✗ "), r.message),
          r.last4 ? h("p", { class: "tiny" }, `Key ending ${r.last4}, from ${r.from}.`) : null,
          r.plan ? h("p", { class: "tiny" }, `Plan: ${r.plan}${c?.limit ? ` · ${(c.limit - (c.used || 0)).toLocaleString()} of ${c.limit.toLocaleString()} characters left` : ""} · voice cloning ${r.cloning === true ? "included" : r.cloning === false ? "not allowed on this account" : "not stated"}${r.slots ? ` · voice slots ${r.slots.used ?? "?"} of ${r.slots.limit}` : ""}.`) : null,
          r.planNote ? h("p", { class: "tiny" }, r.planNote) : null,
          r.checks ? h("ul", { class: "tiny kt-checks" }, r.checks.map((x) => h("li", null, x.ok ? "✓ " : "✗ ", h("b", null, x.name), `: ${x.message}`))) : null,
          r.ok ? null : h("p", { class: "tiny" }, "To change it: ", h("a", { href: "/admin/services", "data-link": "" }, "Keys & services → Simrah's voice → ElevenLabs key"), ".")));
      } catch (e) { out.replaceChildren(h("p", { class: "small notice" }, e.message)); }
      btn.disabled = false;
    });
    return h("div", { class: "stack" }, btn, out);
  }
  // v1.58 Simrah's own voice: a few minutes of the speaker reading aloud, made into a voice on the admin's ElevenLabs account
  function ownVoiceBox() {
    const SCRIPT = [
      `Hello, I'm ${who}. I'm here to help you learn, a little every day. Let's take it step by step: first we read, then we practise, and then we check what we've understood. If something feels hard, that's fine. Ask me again, and we'll find another way.`,
      "Assalamu alaikum. Today we'll learn about patience. The Prophet, peace be upon him, said that whoever tries to be patient, Allah will make him patient. So when things are difficult, we breathe, we make du'a, and we keep going.",
      `Sannu da zuwa! Ni ce ${who}. Bari mu koyi wani sabon abu yau. Idan wani abu ya yi maka wuya, kada ka damu: za mu sake bi a hankali, mataki-mataki, har sai ka gane.`,
    ];
    const files = [];
    const fileList = h("ul", { class: "ov-files" });
    const drawFiles = () => fileList.replaceChildren(...files.map((f, i) => h("li", null, icon("mic"), h("span", { class: "grow" }, `${f.name} · ${(f.size / 1048576).toFixed(1)} MB`),
      h("button", { class: "icon-btn", type: "button", "aria-label": "Remove", onclick: () => { files.splice(i, 1); drawFiles(); } }, icon("x")))));
    const picker = h("input", { type: "file", accept: "audio/*", multiple: true, hidden: true });
    picker.addEventListener("change", () => { for (const f of picker.files) if (files.length < 5) files.push(f); picker.value = ""; drawFiles(); });
    const pickBtn = h("button", { class: "btn soft small", type: "button", onclick: () => picker.click() }, icon("upload"), "Add recordings");
    // Record here: the speaker reads the script aloud, in a quiet room
    let rec = null, chunks = [], started = 0, tick = 0;
    const recBtn = h("button", { class: "btn soft small", type: "button" }, icon("mic"), "Record here");
    const recTime = h("small", { class: "muted" });
    recBtn.addEventListener("click", async () => {
      if (rec) { rec.stop(); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
        const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
        rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 128000 } : undefined);
        chunks = [];
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        rec.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          clearInterval(tick);
          const blob = new Blob(chunks, { type: (rec.mimeType || "audio/webm").split(";")[0] });
          rec = null;
          recBtn.replaceChildren(icon("mic"), "Record here");
          recTime.textContent = "";
          if ((Date.now() - started) < 25000) return toast("That was short. Record at least 30 seconds, ideally one to two minutes.", "error");
          if (files.length < 5) files.push(new File([blob], `recording-${files.length + 1}.${/mp4/.test(blob.type) ? "m4a" : /ogg/.test(blob.type) ? "ogg" : "webm"}`, { type: blob.type }));
          drawFiles();
        };
        rec.start(1000);
        started = Date.now();
        tick = setInterval(() => { const t = Math.round((Date.now() - started) / 1000); recTime.textContent = `Recording ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; if (t >= 180) rec?.stop(); }, 500);
        recBtn.replaceChildren(icon("stop"), "Stop");
      } catch { toast("The microphone couldn't start. Allow it for this site, or add recordings made on the phone.", "error"); }
    });
    const speaker = h("input", { class: "input", maxlength: 60, placeholder: "e.g. Maryam Haidar" });
    const vname = h("input", { class: "input", maxlength: 80, placeholder: `${who}'s voice` });
    const consent = h("input", { type: "checkbox" });
    const main = h("input", { type: "checkbox", checked: true });
    const hausa = h("input", { type: "checkbox", checked: true });
    const noise = h("input", { type: "checkbox" });
    const make = h("button", { class: "btn", type: "button" }, icon("sparkle"), "Make the voice");
    const read = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = no; r.readAsDataURL(f); });
    make.addEventListener("click", async () => {
      if (!files.length) return toast("Add or record at least one recording.", "error");
      if (files.reduce((n, f) => n + f.size, 0) > 25 * 1048576) return toast("The recordings come to more than 25 MB. Use fewer or shorter ones.", "error");
      make.disabled = true;
      make.replaceChildren(icon("clock"), "Making the voice… (up to a minute)");
      try {
        const list = await Promise.all(files.map(async (f) => ({ name: f.name, mime: f.type || "audio/mpeg", data: await read(f) })));
        d = await api.post("/api/admin/simrah/voice/clone", { name: vname.value.trim(), speaker: speaker.value.trim(), files: list, consent: consent.checked, main: main.checked, hausa: hausa.checked, cleanNoise: noise.checked });
        toast(d.requiresVerification ? "Made. ElevenLabs asks you to verify the voice on elevenlabs.io before it can be used." : `Done! ${who} now speaks in this voice. Press "Try this voice" to hear her.`);
        draw();
      } catch (e) { toast(e.message, "error"); make.disabled = false; make.replaceChildren(icon("sparkle"), "Make the voice"); }
    });
    const on = which() === "elevenlabs" || P.elevenlabs?.key;
    const made = (v.clones || []).map((c) => h("li", null, icon("check"), h("span", { class: "grow" }, h("b", null, c.name), h("small", null, ` · ${c.speaker} · ${new Date(c.at).toLocaleDateString()}${st.voice === c.id ? " · in use" : ""}`)),
      st.voice === c.id ? null : h("button", { class: "btn ghost small", type: "button", onclick: (e) => saving(e.currentTarget, () => api.put("/api/admin/simrah/voice", { provider: "elevenlabs", voice: c.id, byLang: { ...st.byLang, ha: c.id } }), `${who} speaks in this voice again.`) }, "Use")));
    return h("details", { class: "ov-box", open: !(v.clones || []).length && on },
      h("summary", null, h("b", null, `${who}'s own voice`), h("small", null, " · make a voice from recordings of a real person")),
      !on ? h("p", { class: "small muted" }, "Needs an ElevenLabs key (Keys & services → Simrah's voice) on a plan with voice cloning (Starter or higher).") : h("div", { class: "stack" },
        keyTest(),
        made.length ? h("ul", { class: "ov-files" }, made) : null,
        h("p", { class: "small muted", style: { margin: 0 } }, "Give one to five recordings of the same person reading aloud, three minutes in total is ideal. They go once to your ElevenLabs account, which makes the voice; nothing is kept here. The voice then reads everything, and Hausa through Eleven v4."),
        h("ul", { class: "ov-tips small" },
          h("li", null, "A quiet room with soft things around (curtains, a bed), the phone a hand's width from the mouth."),
          h("li", null, "Read naturally, the way you would talk to a learner: warm, not too fast. No music, no other voices."),
          h("li", null, "Read the script below, then a little in Hausa, so the voice learns both.")),
        h("details", { class: "ov-script" }, h("summary", { class: "small" }, "A script to read"), SCRIPT.map((t) => h("p", { class: "small" }, t))),
        h("div", { class: "row wrap", style: { gap: "8px", alignItems: "center" } }, pickBtn, recBtn, recTime, picker), fileList,
        h("label", { class: "field" }, h("span", null, "Whose voice is it?"), speaker),
        h("label", { class: "field" }, h("span", null, "Name for the voice (optional)"), vname),
        h("label", { class: "check-row small ov-consent" }, consent, h("span", null, "I confirm that the person named above is the one speaking in these recordings, that they have agreed to their voice being used as ", who, "'s voice in this app, and that they know they can ask for it to be removed at any time.")),
        h("label", { class: "check-row small" }, main, h("span", null, `Make it ${who}'s main voice`)),
        h("label", { class: "check-row small" }, hausa, h("span", null, "Use it for Hausa too")),
        h("label", { class: "check-row small" }, noise, h("span", null, "Clean background noise (only if the recording is noisy)")),
        make));
  }
  // v1.57 a real Hausa voice: voices made by Hausa speakers in the ElevenLabs voice library, heard here and added in one tap
  function libraryBox() {
    let lang = "ha", audio = null;
    const out = h("div", { class: "stack" });
    const LANGS = [["ha", "Hausa"], ["yo", "Yoruba"], ["ig", "Igbo"], ["pcm", "Nigerian English / Pidgin"]];
    const pick = h("select", { class: "input" }, LANGS.map(([id, l]) => h("option", { value: id }, l)));
    pick.addEventListener("change", () => { lang = pick.value; });
    const find = h("button", { class: "btn soft", type: "button" }, icon("search"), "Find voices");
    find.addEventListener("click", async () => {
      find.disabled = true;
      out.replaceChildren(h("p", { class: "small muted" }, "Looking in the ElevenLabs voice library…"));
      try {
        const r = await api.get(`/api/admin/simrah/voice/library?lang=${lang}`);
        const label = LANGS.find(([id]) => id === lang)[1];
        out.replaceChildren(...(r.voices.length ? r.voices.map((x) => {
          const listen = h("button", { class: "btn ghost small", type: "button", "aria-label": `Hear ${x.name}`, disabled: !x.preview }, icon("speaker"));
          listen.addEventListener("click", () => { try { audio?.pause(); } catch { /* fine */ } audio = new Audio(x.preview); audio.play().catch(() => toast("That sample won't play here.")); });
          const use = h("button", { class: "btn small", type: "button" }, icon("check"), `Use for ${label}`);
          use.addEventListener("click", async () => {
            use.disabled = true;
            try { d = await api.post("/api/admin/simrah/voice/library", { owner: x.owner, id: x.id, name: x.name, lang }); toast(`${x.name} now reads ${label}. Press "Try this voice" or hear a ${label} line.`); draw(); }
            catch (e) { use.disabled = false; toast(e.message, "error"); }
          });
          return h("div", { class: "vl-lib" + (st.byLang?.[lang] === x.id ? " on" : "") },
            h("div", { class: "grow" }, h("b", null, x.name, x.match ? h("span", { class: "pill accent" }, `Speaks ${label}`) : h("span", { class: "pill" }, x.accent ? `${x.accent} accent` : "Any voice")),
              h("small", null, [x.gender, x.age, x.accent].filter(Boolean).join(" · ") || "—"), x.about ? h("p", { class: "tiny muted" }, x.about) : null),
            h("div", { class: "row", style: { gap: "6px" } }, listen, use));
        }) : [h("p", { class: "small muted" }, `The ElevenLabs library has no voices tagged ${label} just now. That's fine: with Eleven v4 any voice speaks ${label}. Load the list above and pick one of your voices for ${label} (press the speaker to hear it in ${label}), or paste a voice ID below.`)]),
          r.voices.length && !r.voices.some((x) => x.match) ? h("p", { class: "tiny muted" }, `None of these is tagged ${label}, but each of them speaks ${label} with Eleven v4.`) : null);
      } catch (e) { out.replaceChildren(h("p", { class: "small notice" }, e.message)); }
      find.disabled = false;
    });
    const on = which() === "elevenlabs" || P.elevenlabs?.key;
    return h("div", { class: "stack", style: { marginTop: "12px" } },
      h("h3", { class: "small" }, "A real Hausa voice"),
      h("p", { class: "small muted", style: { margin: 0 } }, on
        ? `Voices made by Hausa speakers in the ElevenLabs voice library. Hear a few, then tap Use: the voice is added to your ElevenLabs account and reads every Hausa line. ${who} speaks Hausa with Eleven v4, ElevenLabs' model that knows Hausa (its fast model reads Hausa words like English).`
        : "Needs an ElevenLabs key (Keys & services → Simrah's voice) and ElevenLabs chosen as the voice service."),
      on ? h("div", { class: "row", style: { gap: "8px" } }, pick, find) : null, out, on ? pasteBox() : null);
    // v1.57.1 a voice found on elevenlabs.io: "Add to my voices" there, copy its ID, paste it here
    function pasteBox() {
      const idIn = h("input", { class: "input", maxlength: 40, placeholder: "Voice ID, e.g. 21m00Tcm4TlvDq8ikWAM", "aria-label": "Voice ID" });
      const go = h("button", { class: "btn soft small", type: "button" }, icon("check"), "Use this ID");
      go.addEventListener("click", async () => {
        go.disabled = true;
        try { d = await api.post("/api/admin/simrah/voice/library", { id: idIn.value.trim(), lang, pasted: true }); toast("Saved. Hausa lines now use that voice."); draw(); }
        catch (e) { go.disabled = false; toast(e.message, "error"); }
      });
      return h("details", { class: "vl-paste" }, h("summary", { class: "small" }, "Found a voice on elevenlabs.io? Paste its ID"),
        h("p", { class: "tiny muted" }, "On elevenlabs.io → Voices → Explore, search Hausa or Nigerian, open a voice, tap Add to my voices, then copy its ID (the ⋯ menu → Copy voice ID)."),
        h("div", { class: "row", style: { gap: "8px" } }, idIn, go));
    }
  }
  const body = () => ({ provider: provider.value, voice: name.value, model: model.value, region: region.value, style: style.value, rate: Number(rate.value), byLang, ...(typeof arOn !== "undefined" ? { arabicOn: arOn.checked, arabicVoice: arName.value } : {}) });
  const tryIt = h("button", { class: "btn soft", type: "button" }, icon("speaker"), "Try this voice");
  let sample = null;
  tryIt.addEventListener("click", async () => {
    if (which() === "device") { const { say } = await import("../voice.js"); say(`Hello! I'm ${who}. This is the voice of this phone.`); return; }
    tryIt.disabled = true;
    try {
      const res = await fetch("/api/admin/simrah/voice/test", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body()) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `The voice service said ${res.status}`);
      if (sample) URL.revokeObjectURL(sample.src);
      sample = new Audio(URL.createObjectURL(await res.blob()));
      await sample.play();
    } catch (e) { toast(e.message, "error"); }
    tryIt.disabled = false;
  });
  // v1.24.1 the female Arabic voice for My Deen (needs only the Azure key and region).
  const ar = v.arabic;
  const arOn = h("input", { type: "checkbox", checked: ar.on });
  const arName = h("input", { class: "input", maxlength: 60, value: st.arabicVoice, placeholder: ar.voices[0], list: "voice-ar" });
  const arList = h("datalist", { id: "voice-ar" }, ar.voices.map((x) => h("option", { value: x })));
  const arTry = h("button", { class: "btn soft", type: "button" }, icon("speaker"), "Hear the Arabic voice");
  let arSample = null;
  arTry.addEventListener("click", async () => {
    arTry.disabled = true;
    try {
      await api.put("/api/admin/simrah/voice", { ...body(), arabicOn: arOn.checked, arabicVoice: arName.value });
      const res = await fetch("/api/admin/simrah/voice/test", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ arabic: true }) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `The voice service said ${res.status}`);
      if (arSample) URL.revokeObjectURL(arSample.src);
      arSample = new Audio(URL.createObjectURL(await res.blob()));
      await arSample.play();
    } catch (e) { toast(e.message, "error"); }
    arTry.disabled = false;
  });
  const arabic = h("div", { class: "stack", style: { marginTop: "12px" } },
    h("h3", { class: "small" }, "Arabic voice for My Deen"),
    ar.ready ? h("p", { class: "notice good small" }, `On: ${ar.voice}, a woman's voice. Azkar, duas, hadith and the Names use it until you record your own; Qur'an verses keep the real reciter.`)
      : h("p", { class: "notice info small" }, ar.on ? `Not ready: ${ar.problem} Until then each phone's own Arabic voice is used, where it has one.` : "Switched off: each phone's own Arabic voice is used, where it has one."),
    h("label", { class: "row small", style: { gap: "8px" } }, arOn, "Use a female Arabic voice from Azure (free tier, shared with the English voice above)"),
    field("Arabic voice", arName, "ar-SA-ZariyahNeural (Saudi, the clearest for duas), ar-EG-SalmaNeural (Egyptian), ar-AE-FatimaNeural. Needs the Azure key and region, even if the voice above is another service."), arList,
    arTry);
  const save = h("button", { class: "btn", type: "button" }, icon("check"), "Save voice");
  save.addEventListener("click", () => saving(save, async () => { const r = await api.put("/api/admin/simrah/voice", body()); refreshUser().catch(() => {}); return r; }, "Voice saved. Lessons use it straight away."));
  const s = v.stats;
  const status = v.active.provider === "device"
    ? h("p", { class: "notice info small" }, "Now: each learner's phone reads aloud, using its most natural English voice. A voice service sounds like a real person on every phone.")
    : v.problem ? h("p", { class: "notice error small" }, v.problem)
      : h("p", { class: "notice good small" }, `Now: ${P[v.active.provider].name}, voice ${v.active.voice}. Key from ${v.keyFrom}. Today: ${s.made} new clip${s.made === 1 ? "" : "s"} made, ${s.cached} played from the store${s.failed ? `, ${s.failed} failed` : ""}.`);
  return section("voice", "speaker", `${who}'s voice`, "Who reads animated lessons, oral exams and read-aloud. Each line is made once and kept, so a lesson costs the same however many learners watch it. If the service can't answer, the learner's phone reads instead.",
    status, s.lastError ? h("p", { class: "tiny muted" }, `Last problem: ${s.lastError}`) : null,
    field("Voice service", provider), list, fName, h("div", { class: "grid2" }, fModel, fRegion), fStyle,
    h("label", { class: "field" }, h("span", null, "Speed"), rate, rateNote),
    h("details", { class: "small muted" }, h("summary", null, "How to switch a voice service on"),
      h("ul", null,
        h("li", null, "Azure (free for 500,000 characters a month, about 1,500 lessons): in portal.azure.com create a Speech resource on the Free F0 tier. Copy Key 1 and the Location. In cPanel → Setup Node.js App add TTS_API_KEY = the key, then restart. Choose Azure here, type the location as the region, and pick en-NG-EzinneNeural (Nigerian, female) or en-NG-AbeoNeural (Nigerian, male)."),
        h("li", null, "Gemini: add a dedicated Google Gemini API key under Administration → Developer → Keys & services → Simrah's voice. It works even when another service writes lessons. If you leave it empty, Simrah can use the Gemini AI key or the shared speech service key. Clips are bigger to download (about 48 KB a second)."),
        h("li", null, "OpenAI or ElevenLabs: TTS_API_KEY with that service's key. ElevenLabs needs a voice id from its voice library."))),
    h("div", { class: "row wrap", style: { gap: "8px" } }, tryIt, save), voicesBox, arabic);
}
