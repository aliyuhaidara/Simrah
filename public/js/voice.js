// v1.22 Simrah's voice, for animated lessons, oral exams and read-aloud. Learners said the narration sounded robotic:
// the phone's speech was given whichever English voice came first (often the oldest, flattest one), the whole scene in
// one breath, with symbols read out letter by letter. Now:
//   - when the administrator has switched on a natural voice (Administration → Simrah → Voice), each line is spoken
//     by that speech service (made once on the server and kept), and the phone's voice takes over if it can't answer;
//   - otherwise the phone's most natural English voice is picked (Natural, Neural, Enhanced, Google voices first,
//     novelty and eSpeak voices last), or the one the learner chose;
//   - text is said the way a teacher would say it (₦500 is "500 naira", e.g. is "for example", 3 × 4 is "3 times 4"),
//     and spoken one sentence at a time with short pauses, which also stops Chrome cutting long speech off.

const PREF = "lwm-voice"; // "" = the best voice there is, or the voiceURI of a phone voice the learner chose
const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
let natural = false; // the server has a speech service switched on
// v2.91 Why the phone's plain voice sometimes answered instead of Simrah's: three slow or failed lines switched her voice
// off for the rest of the visit, a line had only 9 seconds to be made, long answers were asked for in big slow pieces, and
// one failed piece made the phone start the whole answer again. Now her voice only rests for a moment after repeated
// failures, pieces are short and the next one is made while the last is playing, and only what is left is handed over.
let strikes = 0, restUntil = 0;
let lastWhy = ""; // why the phone's voice was used last ("" = Simrah's own voice)
let cut = null; // ends the clip that is playing
let run = 0; // every say() and stop() moves this on, so an older line never carries on talking
let player = null;
let unlocked = false;

export const setNaturalVoice = (on) => { natural = !!on; strikes = 0; restUntil = 0; };
export const usesNatural = () => natural && Date.now() >= restUntil && choice() === "";
export const naturalOn = () => natural;
export const voiceWhy = () => lastWhy;
const rest = (ms) => { restUntil = Date.now() + ms; strikes = 0; };
/** Pure: how long her voice rests after a failure (ms). A switched-off voice or a used-up day rests longer. */
export const restFor = (status, count) => (status === 409 || status === 403 ? 600000 : status === 429 ? 900000 : count >= 3 ? 20000 : 0);
export const canSpeak = () => usesNatural() || !!synth;

// v1.22.1 Only the administrator chooses Simrah's voice (Administration → Simrah → Voice); a choice a learner saved
// under v1.22.0 is forgotten.
const choice = () => "";
try { localStorage.removeItem(PREF); } catch { /* private mode */ }
export function chooseVoice(uri) { try { uri ? localStorage.setItem(PREF, uri) : localStorage.removeItem(PREF); } catch { /* private mode */ } }

/* ---------- saying things the way a teacher would ---------- */

const UNITS = { k: "thousand", m: "million", bn: "billion", b: "billion" };
const RULES = [
  [/```[\s\S]*?```/g, " "],
  [/\[([^\]]+)\]\([^)]+\)/g, "$1"],
  [/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, ""],
  [/(\d)\s*[×*]\s*(?=\d)/g, "$1 times "],
  [/[#*_`|~]|^>\s?/gm, ""],
  [/\be\.g\.,?/gi, "for example,"],
  [/\bi\.e\.,?/gi, "that is,"],
  [/\betc\.?(?=\s|$)/gi, "and so on."],
  [/\bvs\.?(?=\s)/gi, "versus"],
  [/\bapprox\.?(?=\s)/gi, "about"],
  [/₦\s?(\d[\d,]*(?:\.\d+)?)(?:\s?(k|m|bn|b|million|billion|thousand)\b)?/gi, (_, n, u) => `${n}${u ? " " + (UNITS[u.toLowerCase()] || u) : ""} naira`],
  [/\bN(\d{1,3}(?:,\d{3})+|\d{4,})\b/g, "$1 naira"],
  [/\$\s?(\d[\d,]*(?:\.\d+)?)/g, "$1 dollars"],
  [/£\s?(\d[\d,]*(?:\.\d+)?)/g, "$1 pounds"],
  [/(\d)\s?%/g, "$1 percent"],
  [/(\d)\s?°\s?C\b/g, "$1 degrees Celsius"],
  [/(\d)\s?°\s?F\b/g, "$1 degrees Fahrenheit"],
  [/(\d)\s?°/g, "$1 degrees"],
  [/\b(1\d|20)(\d{2})\s?[-–]\s?((?:1\d|20)?\d{2})\b/g, "$1$2 to $3"], // 1914–1960
  [/(\d)\s?x\s?(?=\d)/g, "$1 times "],
  [/÷/g, " divided by "],
  [/(?<![\d/])(\d+)\s*\/\s*(\d+)(?![\d/])/g, "$1 over $2"],
  [/(\d)\s*\+\s*(?=\d)/g, "$1 plus "],
  [/(\d)\s+[-−–]\s+(?=\d)/g, "$1 minus "],
  [/±/g, " plus or minus "], // v1.65.3 the symbols the cards now show, read as words
  [/\)\s*\/\s*(?=[\dA-Za-z(√])/g, ") all over "],
  [/(?<![A-Za-z])([A-Za-z0-9²³])\s*\/\s*(\d+[A-Za-z]{0,2}|[A-Za-z(√])(?![A-Za-z])/g, "$1 over $2"],
  // Names written together in a sum are read one by one: 4ac → 4 a c, Sx → S x (not "sex"); words and units (Sum, 4pm) stay.
  [/\b(\d*)([A-Za-z]{2,3})\b/g, (m, d, w, at, all) => {
    const sum = /[=+−×÷±(/]\s?$/.test(all.slice(Math.max(0, at - 2), at)) || /^(?:[²³]|\s*[=+−×÷±)/]|\s+(?:plus|minus|times|equals|over|squared)\b)/.test(all.slice(at + m.length, at + m.length + 9));
    return sum && (d || !/[aeiou]/i.test(w)) ? `${d} ${[...w].join(" ")}`.trim() : m;
  }],
  [/\s?−\s?/g, " minus "],
  [/\s?×\s?/g, " times "],
  [/(\w|[²³)])\s+\+\s+/g, "$1 plus "],
  [/[⁴⁵⁶⁷⁸⁹⁰¹ⁿ]+/g, (m) => ` to the power of ${[...m].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c) >= 0 ? "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c) : "n").join("")} `],
  [/∛\s?/g, " the cube root of "],
  [/[αβγθλπσωΔ]/g, (c) => ` ${{ α: "alpha", β: "beta", γ: "gamma", θ: "theta", λ: "lambda", π: "pi", σ: "sigma", ω: "omega", Δ: "delta" }[c]} `],
  [/\^2\b|²/g, " squared"],
  [/\^3\b|³/g, " cubed"],
  [/√\s?/g, " the square root of "],
  [/≈/g, " is about "],
  [/≠/g, " is not equal to "],
  [/≤/g, " is less than or equal to "],
  [/≥/g, " is greater than or equal to "],
  [/\s=\s|=/g, " equals "],
  [/\s?(?:→|⇒|->)\s?/g, " gives "],
  [/\s?&\s?/g, " and "],
  [/\s?(?:…|\.{3})\s?/g, ", "],
  [/\s?[—–]\s?/g, ", "],
  [/\s?\(([^()]{1,80})\)/g, ", $1,"], // a bracket is a small pause either side
  [/[()]/g, " "], // brackets inside brackets (a formula): not read out
  [/\s+/g, " "],
  [/\s+([,.;:!?])/g, "$1"],
  [/,\s*([,.;:!?])/g, "$1"],
  [/^[,\s]+/, ""],
];
/** Text as a person would read it aloud. */
export function forSpeech(text) {
  let t = String(text || "");
  for (const [re, to] of RULES) t = t.replace(re, to);
  return t.trim();
}

// No break after a title like "Dr." or "Prof.", or a single initial.
const SPLIT = /(?<!\b(?:Mr|Mrs|Ms|Dr|Prof|St|No|Fig|Engr|Alh|Hon|Sen|Gen|Col|Capt|Rev|Mt|[A-Z])\.)(?<=[.!?])\s+/;
const PAUSE = { ".": 170, "?": 260, "!": 210, ",": 60, ";": 110, ":": 140 };

/** Sentences, with long ones broken at a comma or a word, each with the pause that should follow it. */
export function phrases(text, max = 190) {
  const out = [];
  for (const s of forSpeech(text).split(SPLIT).map((x) => x.trim()).filter(Boolean)) {
    let rest = s;
    while (rest.length > max) {
      const head = rest.slice(0, max);
      let cut = Math.max(head.lastIndexOf(", "), head.lastIndexOf("; "), head.lastIndexOf(": "));
      if (cut < max * 0.4) cut = head.lastIndexOf(" ");
      if (cut < 20) cut = max - 1;
      out.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) out.push(rest);
  }
  return out.map((t) => ({ text: t, pause: PAUSE[t.slice(-1)] ?? 90 }));
}

/* ---------- the phone's own voices ---------- */

const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|\bfred\b|good news|hysterical|jester|junior|kathy|organ|ralph|superstar|trinoids|whisper|wobble|zarvox|eloquence|grandma|grandpa|rocko|shelley|\breed\b|sandy|\bflo\b/i;
const OLD_MS = /^microsoft (david|zira|mark|hazel|george|susan|james|catherine|linda|richard|heera|ravi|sean)\b(?!.*natural)/i;
const SOFT = /female|ezinne|\bava\b|emma|jenny|aria|sonia|libby|maisie|natasha|clara|samantha|serena|karen|moira|tessa|\bkate\b|stephanie|martha|fiona|victoria|allison|leah|asilia/i;
const isNaturalVoice = (v) => /natural|neural|wavenet|studio|journey|premium|enhanced|\bsiri\b/i.test(v?.name || "");

/** How natural a phone voice is likely to sound (higher is better; below zero, not English or best avoided). */
export function voiceScore(v) {
  const name = v?.name || "", lang = String(v?.lang || "").replace("_", "-");
  if (!/^en(-|$)/i.test(lang)) return -1000;
  let s = 0;
  if (/espeak|mbrola|pico/i.test(name)) s -= 200;
  if (NOVELTY.test(name)) s -= 150;
  if (/natural|neural|wavenet|studio|journey|polyglot/i.test(name)) s += 120;
  if (/premium|enhanced|\bsiri\b/i.test(name)) s += 90;
  if (/google/i.test(name)) s += 60;
  if (/online/i.test(name)) s += 30;
  if (/network/i.test(name) || /network/i.test(v.voiceURI || "")) s += 30;
  if (/compact|\blocal\b/i.test(name)) s -= 20;
  if (OLD_MS.test(name)) s -= 40;
  if (/en-NG/i.test(lang)) s += 35;
  else if (/en-GB/i.test(lang)) s += 22;
  else if (/en-(ZA|KE|GH|IE|AU|NZ)/i.test(lang)) s += 14;
  else if (/en-US/i.test(lang)) s += 12;
  else if (/en-IN/i.test(lang)) s += 6;
  if (SOFT.test(name)) s += 8; // Simrah is a woman's voice where the phone has one
  if (v.default) s += 2;
  return s;
}

/** English phone voices, the most natural first. */
export function phoneVoices() {
  if (!synth) return [];
  return synth.getVoices().map((v) => [v, voiceScore(v)]).filter(([, s]) => s > -1000).sort((a, b) => b[1] - a[1]).map(([v]) => v);
}
function phoneVoice(lang = "") {
  const list = phoneVoices();
  const want = choice();
  // v1.56 a Hausa line goes to a Hausa phone voice when the phone has one (few do; then the usual voice reads it)
  const own = lang && synth ? synth.getVoices().find((v) => String(v.lang || "").toLowerCase().replace("_", "-").startsWith(`${lang}-`) || String(v.lang || "").toLowerCase() === lang) : null;
  return own || (want && list.find((v) => v.voiceURI === want)) || list[0] || null;
}
/** Some browsers (Chrome) load their voices a moment after the page. */
export function voicesReady(ms = 1200) {
  if (!synth || synth.getVoices().length) return Promise.resolve();
  return new Promise((ok) => {
    const done = () => { synth.removeEventListener?.("voiceschanged", done); clearTimeout(t); ok(); };
    const t = setTimeout(done, ms);
    synth.addEventListener?.("voiceschanged", done);
  });
}
export function onVoicesChanged(fn) { synth?.addEventListener?.("voiceschanged", fn); return () => synth?.removeEventListener?.("voiceschanged", fn); }

function sayOnPhone(text, rate, mine, onPhrase, lang = "") {
  const parts = phrases(text);
  return new Promise((resolve) => {
    let i = 0;
    const next = () => {
      if (mine !== run) return resolve(false);
      if (i >= parts.length) return resolve(true);
      const p = parts[i++];
      onPhrase?.(p.text, i - 1, parts.length);
      const u = new SpeechSynthesisUtterance(p.text);
      const v = phoneVoice(lang);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-GB";
      u.rate = Math.max(0.5, Math.min(2, (isNaturalVoice(v) ? 1 : 0.94) * rate));
      u.pitch = 1;
      let finished = false;
      const fin = () => {
        if (finished) return;
        finished = true; clearTimeout(guard); clearInterval(keep);
        setTimeout(next, p.pause / rate);
      };
      u.onend = fin;
      u.onerror = fin;
      // Some phones never say the speech ended; Chrome on a computer goes quiet after ~15 s unless nudged.
      const guard = setTimeout(fin, (p.text.length / (11 * rate) + 3) * 1000);
      const keep = setInterval(() => { if (synth.paused) synth.resume(); }, 4000);
      synth.speak(u);
    };
    next();
  });
}

/* ---------- the natural voice from the server ---------- */

const clips = new Map(); // text → Promise of a blob: address
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
function fetchClip(text, lang = "") {
  const key = lang ? `${lang}|${text}` : text; // v1.54 a line in a chosen language is read by that language's voice
  if (clips.has(key)) return clips.get(key);
  const ask = async () => {
    const r = await fetch("/api/voice/say", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(lang ? { text, lang } : { text }) });
    if (!r.ok) { const e = new Error(`voice ${r.status}`); e.status = r.status; throw e; }
    return URL.createObjectURL(await r.blob());
  };
  // A dropped connection or a busy server is tried once more before anything else.
  const p = ask().catch(async (e) => { if (e.status && e.status < 500) throw e; if (navigator.onLine === false) throw e; await pause(500); return ask(); });
  p.catch(() => clips.delete(key));
  clips.set(key, p);
  if (clips.size > 60) { const [k, old] = clips.entries().next().value; clips.delete(k); old.then((u) => URL.revokeObjectURL(u)).catch(() => {}); }
  return p;
}
/** Lines cut between sentences: a short first piece so she starts speaking quickly, then longer ones. */
export function pieces(text, first = 200, more = 420) {
  const out = [];
  let cur = "";
  for (const { text: t } of phrases(text, 400)) {
    if (cur && cur.length + t.length > (out.length ? more : first)) { out.push(cur); cur = ""; }
    cur = cur ? `${cur} ${t}` : t;
  }
  if (cur) out.push(cur);
  return out;
}
/** Starts making the clips for a line that comes next, so it plays without a wait. */
export function prepare(text, lang = "") {
  if (!usesNatural() || !text) return;
  for (const p of pieces(text).slice(0, 2)) fetchClip(p, lang).catch(() => {});
}

const WAIT = 20000; // how long a line may take to be made
const wait = (ms) => new Promise((_, no) => setTimeout(() => no(Object.assign(new Error("slow"), { slow: true })), ms));
/** Says the text; when a piece can't be said it throws, with `left` holding what hasn't been said yet. */
async function sayNatural(text, rate, mine, onPhrase, lang = "") {
  const list = pieces(text);
  for (let n = 0; n < list.length; n++) {
    const p = list[n], fail = (e) => Object.assign(e, { left: list.slice(n).join(" ") });
    let url;
    try { url = await Promise.race([fetchClip(p, lang), wait(WAIT)]); } catch (e) { throw fail(e); }
    if (mine !== run) return false;
    if (list[n + 1]) fetchClip(list[n + 1], lang).catch(() => {}); // the next piece is made while this one plays
    // Captions follow the voice: the sentence shown is the one the clip has reached, judged by its share of the words.
    const parts = phrases(p);
    const total = parts.reduce((k, x) => k + x.text.length, 0) || 1;
    let shown = -1, moved = Date.now(), at0 = 0;
    const follow = () => {
      if (player.currentTime !== at0) { at0 = player.currentTime; moved = Date.now(); }
      if (!onPhrase || !player.duration) return;
      let at = (player.currentTime / player.duration) * total, k = 0;
      while (k < parts.length - 1 && at > parts[k].text.length) at -= parts[k++].text.length;
      if (k !== shown) { shown = k; onPhrase(parts[k].text, k, parts.length); }
    };
    if (parts[0]) { shown = 0; onPhrase?.(parts[0].text, 0, parts.length); }
    let why = null, dog = 0;
    const ok = await new Promise((resolve) => {
      cut = () => resolve(false);
      player.ontimeupdate = follow;
      player.onended = () => resolve(true);
      player.onerror = () => resolve(null);
      player.src = url;
      player.playbackRate = rate;
      player.preservesPitch = true;
      player.play().catch((e) => { why = e; resolve(null); });
      // Another app (a call, a video) can take the sound away without a word: carry on instead of hanging.
      dog = setInterval(() => { if (Date.now() - moved > 6000) { if (player.paused && !document.hidden) { moved = Date.now(); player.play().catch(() => resolve(null)); } else if (!player.paused) resolve(null); } }, 1500);
    });
    clearInterval(dog); cut = null;
    if (mine !== run || ok === false) return false;
    if (ok === null) throw fail(Object.assign(new Error("couldn't play"), { blocked: why?.name === "NotAllowedError" }));
  }
  strikes = 0;
  return true;
}

// Phones only let a page make sound in answer to a tap. The first say() usually runs inside one, so the player and the
// phone's speech are woken there, before anything waits for the network. v2.91 an iPhone also wakes the player on any tap
// (an answer spoken a while after the tap was refused, and the plain voice took over), and a refused wake is tried again.
const IOS = typeof navigator !== "undefined" && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
function wakePlayer() {
  const silent = new Uint8Array([82, 73, 70, 70, 38, 0, 0, 0, 87, 65, 86, 69, 102, 109, 116, 32, 16, 0, 0, 0, 1, 0, 1, 0, 64, 31, 0, 0, 128, 62, 0, 0, 2, 0, 16, 0, 100, 97, 116, 97, 2, 0, 0, 0, 0, 0]);
  try {
    player ||= new Audio();
    if (cut) return;
    player.src = URL.createObjectURL(new Blob([silent], { type: "audio/wav" }));
    player.play().then(() => { unlocked = true; }).catch((e) => { if (e?.name === "NotAllowedError") unlocked = false; });
  } catch { player = null; }
}
function unlock() {
  if (unlocked && player) return;
  unlocked = true;
  wakePlayer();
  try { if (synth) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; synth.speak(u); } } catch { /* fine */ }
}
if (IOS) {
  const tap = () => { if (!natural) return; if (!unlocked) unlock(); if (unlocked) removeEventListener("touchend", tap, true); };
  addEventListener("touchend", tap, { capture: true, passive: true });
}

/**
 * Says a line. Resolves true when it was said to the end, false when something else was said or stop() was called.
 * `rate` is the learner's speed (1 = normal). `own: true` never uses the phone's plain voice (language learning: an
 * English voice reading Yoruba teaches the wrong sound); it resolves null when Simrah's voice can't say it.
 */
export async function say(text, { rate = 1, onPhrase = null, lang = "", own = false } = {}) {
  stop();
  const mine = ++run;
  if (!String(text || "").trim()) return true;
  unlock();
  lastWhy = "";
  let left = text;
  if (usesNatural() && player) {
    try { return await sayNatural(text, rate, mine, onPhrase, lang); } catch (e) {
      if (mine !== run) return false;
      left = e.left || text;
      lastWhy = e.blocked ? "blocked" : e.slow ? "slow" : e.status ? `error ${e.status}` : "network";
      if (e.blocked) unlocked = false; // the phone refused the sound, not the voice: woken again at the next tap
      else { const ms = restFor(e.status, ++strikes); if (ms) rest(ms); }
    }
  } else lastWhy = natural ? "resting" : "off";
  if (!synth) return own ? null : false;
  await voicesReady();
  if (mine !== run) return false;
  if (own && !hasPhoneVoice(lang)) return null;
  return sayOnPhone(left, rate, mine, onPhrase, lang);
}
/** Does this phone have a real voice for the language? (Few have Hausa, Yoruba or Igbo.) */
export const hasPhoneVoice = (lang) => !lang || lang === "en" || lang === "pcm" || !!synth?.getVoices().some((v) => String(v.lang || "").toLowerCase().split(/[-_]/)[0] === lang);

export function stop() {
  run++;
  cut?.(); cut = null;
  if (player) { try { player.pause(); player.onended = player.onerror = player.ontimeupdate = null; } catch { /* fine */ } }
  if (synth) synth.cancel();
}

/** For the voice picker: the choices on this phone. */
export function voiceChoices() {
  const list = phoneVoices();
  const best = list[0];
  return [
    { id: "", label: natural ? "Simrah's natural voice" : `Best on this phone${best ? ` (${best.name.replace(/^(Microsoft|Google)\s+/, "").replace(/\s*\(.*\)$/, "")})` : ""}` },
    ...list.slice(0, 14).map((v) => ({ id: v.voiceURI, label: `${v.name.replace(/\s*-\s*English.*$/, "")} · ${v.lang}` })),
  ];
}
export const currentChoice = choice;
