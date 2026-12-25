// Animated lessons ("Watch"): a lesson's storyboard played as short animated scenes (v1.25.2: the whole lesson), read aloud (v1.22: by Simrah's
// natural voice when the administrator has one on, otherwise the phone's most natural voice; see voice.js) with
// captions always on. Everything on screen is drawn here from a few kilobytes of JSON, so it costs no
// data to speak of and nothing to stream.
import { api } from "../api.js";
import { go } from "../main.js";
import { h, icon, scene, stopSpeaking, toast } from "../ui.js";
import { mathParts, mathText } from "../mathText.js";
import { canSpeak, prepare, say } from "../voice.js";
import { challengeFriend } from "./share.js";

const SPEEDS = [1, 1.25, 0.8];
const words = (t) => String(t || "").split(/\s+/).filter(Boolean).length;

// v1.65.3 Card text shows maths as it is written (x² − Sx + P = 0, a stacked −b/a), whatever the board says; the
// caption and the voice keep the spoken words.
const frac = (p) => h("span", { class: "mf" }, h("span", { class: "mf-n" }, p.num), h("span", { class: "mf-d" }, p.den));
const mx = (t) => mathParts(mathText(t)).map((p) => (typeof p === "string" ? p : frac(p)));

/** One scene's picture. `gap` is the seconds between items appearing, so they arrive as the narration reaches them. */
function drawScene(s, gap) {
  const el = drawKind(s, gap);
  // Long words on a phone: a little smaller and tighter, so the whole scene still fits the frame.
  const chars = (s.items || []).reduce((n, x) => n + (typeof x === "string" ? x.length : (x?.what || x?.text || "").length), 0);
  if (chars > 380) el.classList.add("dense");
  return el;
}
function drawKind(s, gap) {
  const d = (i) => ({ "--d": `${(0.25 + i * gap).toFixed(2)}s` });
  const heading = s.heading ? h("h3", { class: "wv-h wv-in", style: d(0) }, mx(s.heading)) : null;
  if (s.kind === "title")
    return h("div", { class: "wv-scene wv-title" }, h("div", { class: "wv-emoji wv-pop" }, s.emoji || "📘"), h("h2", { class: "wv-in", style: d(1) }, mx(s.heading)), s.sub ? h("p", { class: "wv-in", style: d(2) }, mx(s.sub)) : null);
  if (s.kind === "points")
    return h("div", { class: "wv-scene" }, heading, h("ul", { class: "wv-points" }, s.items.map((x, i) => h("li", { class: "wv-in", style: d(i + 1) }, h("span", { class: "wv-tick" }, icon("check")), h("span", null, mx(x))))));
  if (s.kind === "steps")
    return h("div", { class: "wv-scene" }, heading, h("ol", { class: "wv-steps" }, s.items.map((x, i) => h("li", { class: "wv-in", style: d(i + 1) }, h("b", null, String(i + 1)), h("span", { class: "wv-math" }, mx(x))))));
  if (s.kind === "cycle") {
    const n = s.items.length;
    return h("div", { class: "wv-scene" }, heading,
      h("div", { class: "wv-cycle" }, h("div", { class: "wv-ring" }),
        s.items.map((x, i) => {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2;
          return h("div", { class: "wv-node wv-pop", style: { left: `${50 + 38 * Math.cos(a)}%`, top: `${50 + 38 * Math.sin(a)}%`, ...d(i + 1) } }, h("small", null, String(i + 1)), mx(x));
        })));
  }
  if (s.kind === "timeline")
    return h("div", { class: "wv-scene" }, heading, h("div", { class: "wv-timeline" }, s.items.map((x, i) => h("div", { class: "wv-tl wv-in", style: d(i + 1) }, h("b", null, mx(x.when)), h("span", null, mx(x.what))))));
  if (s.kind === "compare")
    return h("div", { class: "wv-scene" }, heading,
      h("div", { class: "wv-compare" },
        h("div", { class: "wv-col wv-left wv-in", style: d(1) }, h("b", null, mx(s.left.label)), h("ul", null, s.left.items.map((x) => h("li", null, mx(x))))),
        h("div", { class: "wv-col wv-right wv-in", style: d(2) }, h("b", null, mx(s.right.label)), h("ul", null, s.right.items.map((x) => h("li", null, mx(x)))))));
  if (s.kind === "diagram")
    return h("div", { class: "wv-scene" }, heading,
      h("div", { class: "wv-diagram" }, h("div", { class: "wv-centre wv-pop", style: d(0) }, mx(s.centre || s.heading)),
        h("div", { class: "wv-parts" }, s.items.map((x, i) => {
          const [name, ...rest] = x.split(":");
          return h("div", { class: "wv-part wv-in", style: d(i + 1) }, rest.length ? [h("b", null, mx(name.trim())), h("span", null, mx(rest.join(":").trim()))] : h("span", null, mx(x)));
        }))));
  if (s.kind === "chart") {
    const max = Math.max(...s.items.map((x) => x.value), 1);
    return h("div", { class: "wv-scene" }, heading, h("div", { class: "wv-chart" }, s.items.map((x, i) => h("div", { class: "wv-bar" }, h("span", null, x.label),
      h("div", { class: "wv-track" }, h("i", { class: "wv-grow", style: { "--w": `${(x.value / max) * 100}%`, ...d(i + 1) } })), h("b", null, `${x.value}${s.unit ? " " + s.unit : ""}`)))));
  }
  if (s.kind === "chat")
    return h("div", { class: "wv-scene" }, heading, h("div", { class: "wv-chat" }, s.items.map((x, i) => h("div", { class: `wv-msg ${x.who} wv-in`, style: d(i) },
      x.who === "simrah" ? h("img", { src: "/brand/companion-128.jpg?v=6", alt: "", width: 34, height: 34 }) : h("span", { class: "wv-me" }, icon("user")),
      h("p", null, mx(x.text))))));
  return h("div", { class: "wv-scene" }, heading);
}

export async function watch({ main, setTitle, params, onCleanup }) {
  const t = await api.get(`/api/topics/${params.id}`);
  setTitle(t.packTitle, `/topic/${t.id}`);
  main.className = "main watch-main";
  main.replaceChildren(h("div", { class: "empty" }, h("div", { class: "typing" }, h("span"), h("span"), h("span")), h("p", { class: "muted" }, "Simrah is getting your animated lesson ready…")));
  let data;
  try { data = await api.get(`/api/topics/${t.id}/storyboard`); } catch (e) {
    return main.replaceChildren(h("div", { class: "empty" }, scene("searching"), h("h3", null, "No animated lesson here"), h("p", { class: "muted" }, e.message), h("a", { class: "btn soft", href: `/topic/${t.id}`, "data-link": "" }, "Back to the lesson")));
  }
  const board = data.board;
  const scenes = board.scenes;
  let at = 0, playing = false, speed = 1, timer = null, alive = true, token = 0, player = null, isFullNow = () => false;
  let voiceOn = canSpeak();

  const stage = h("div", { class: "wv-stage", "aria-live": "polite" });
  const caption = h("p", { class: "wv-caption", "aria-live": "polite" });
  const dots = h("div", { class: scenes.length > 16 ? "wv-dots many" : "wv-dots" }, scenes.map((_, i) => h("button", { type: "button", "aria-label": `Scene ${i + 1}`, onclick: () => { show(i); if (playing) narrate(); } })));
  const playBtn = h("button", { class: "wv-ctl big", type: "button", "aria-label": "Play" }, icon("play"));
  const speedBtn = h("button", { class: "wv-ctl", type: "button", "aria-label": "Speed" }, "1×");
  const voiceBtn = h("button", { class: "wv-ctl", type: "button", "aria-label": "Voice on or off" }, icon(voiceOn ? "speaker" : "stop"));
  const fullBtn = h("button", { class: "wv-ctl", type: "button", "aria-label": "Full screen", title: "Full screen" }, icon("expand"));
  const end = h("div", { class: "wv-end", hidden: true });
  const frame = h("div", { class: "wv-frame" }, stage, end);
  const counter = h("span", { class: "wv-count tiny" });

  const halt = () => { token++; clearTimeout(timer); timer = null; stopSpeaking(); stopCountdown(); };
  const setPlaying = (on) => { playing = on; playBtn.replaceChildren(icon(on ? "pause" : "play")); playBtn.setAttribute("aria-label", on ? "Pause" : "Play"); player?.classList.toggle("playing", on); };

  function show(i) {
    halt();
    at = Math.max(0, Math.min(scenes.length - 1, i));
    const s = scenes[at];
    const secs = Math.max(3, words(s.say) / (2.6 * speed));
    const n = s.items?.length || 2;
    stage.replaceChildren(drawScene(s, Math.min(1.4, (secs * 0.7) / (n + 1))));
    caption.textContent = s.say || "";
    caption.scrollTop = 0;
    [...dots.children].forEach((d, k) => d.classList.toggle("on", k <= at));
    counter.textContent = `${at + 1} / ${scenes.length}`;
    end.hidden = true;
    stage.hidden = false;
    fit();
  }

  // v1.22.1 The scene always fits the frame: drawn at full size, then shrunk (never enlarged) until all of it shows.
  function fit() {
    const sc = stage.firstElementChild;
    if (!sc || stage.hidden) return;
    sc.style.scale = "";
    const cs = getComputedStyle(stage);
    const room = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const wide = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const k = Math.min(1, room / Math.max(1, sc.scrollHeight), wide / Math.max(1, sc.scrollWidth));
    if (k < 1) sc.style.scale = String(Math.max(0.45, k * 0.98));
  }

  function nextScene() {
    if (!alive || !playing) return;
    if (at < scenes.length - 1) { show(at + 1); narrate(); } else finish();
  }

  function narrate() {
    const s = scenes[at];
    const mine = ++token; // a late "speech ended" from an earlier scene must not move this one on
    const after = () => { if (alive && playing && mine === token) timer = setTimeout(nextScene, 700 / speed); };
    if (voiceOn && s.say) {
      let done = false;
      const once = () => { if (!done && mine === token) { done = true; after(); } };
      say(s.say, { rate: speed, onPhrase: (line) => { if (mine === token) caption.textContent = line; } }).then((said) => { if (said) once(); });
      prepare(scenes[at + 1]?.say); // the next scene's voice is ready before it is needed
      // Some phones never report the end of speech: move on anyway once the line should long have finished.
      timer = setTimeout(once, (words(s.say) / (2 * speed) + 12) * 1000);
    } else {
      timer = setTimeout(after, Math.max(3, words(s.say) / (2.6 * speed)) * 1000);
    }
  }

  // v1.22.2 Up next: the next lesson of the course starts by itself after a short countdown (or straight away with
  // a tap), in full screen if this one was. Any tap on the end screen other than "Watch now" stops the countdown.
  let countdown = null;
  const stopCountdown = () => { clearInterval(countdown); countdown = null; };
  function goNext() {
    stopCountdown();
    try { sessionStorage.setItem("wv-next", JSON.stringify({ full: isFullNow(), at: Date.now() })); } catch { /* private mode */ }
    go(`/topic/${t.next.id}/watch`);
  }
  function upNext() {
    if (!t.next) return { el: null, start() {} };
    const left = h("b", null, "");
    const bar = h("i", { class: "wv-up-bar" });
    const cancel = h("button", { class: "btn ghost small", type: "button", hidden: true }, "Stay here");
    const el = h("div", { class: "wv-up" },
      h("small", null, "Up next"),
      h("b", { class: "wv-up-title" }, t.next.title),
      h("div", { class: "wv-up-track" }, bar),
      h("div", { class: "row wrap", style: { gap: "8px", justifyContent: "center" } },
        h("button", { class: "btn", type: "button", onclick: goNext }, icon("play"), "Watch next lesson", h("span", { class: "wv-up-left" }, left)),
        cancel));
    cancel.addEventListener("click", () => { stopCountdown(); cancel.hidden = true; left.textContent = ""; bar.style.width = "0"; });
    return {
      el,
      start(secs = 8) {
        stopCountdown();
        let n = secs;
        cancel.hidden = false;
        const tick = () => { left.textContent = ` · ${n}`; bar.style.width = `${((secs - n) / secs) * 100}%`; if (n-- <= 0) goNext(); };
        tick();
        countdown = setInterval(() => { if (!alive) return stopCountdown(); tick(); }, 1000);
      },
    };
  }

  function finish() {
    halt();
    setPlaying(false);
    stage.hidden = true;
    caption.textContent = "That's the lesson!";
    const c = board.check;
    const quiz = h("a", { class: "btn", href: `/play/quiz/${t.packId}?topic=${t.id}`, "data-link": "" }, icon("target"), "Quiz me on this");
    const again = h("button", { class: "btn soft", type: "button", onclick: () => { show(0); setPlaying(true); narrate(); } }, icon("refresh"), "Watch again");
    const friend = h("button", { class: "btn ghost", type: "button", onclick: () => challengeFriend(t.id) }, icon("share"), "Challenge a friend");
    const actions = h("div", { class: "row wrap", style: { gap: "8px", marginTop: "14px", justifyContent: "center" } }, quiz, again, friend);
    const up = upNext();
    if (!c) { end.replaceChildren(h("div", { class: "wv-emoji" }, "🎉"), h("h3", null, "That's the lesson!"), up.el || h("p", { class: "muted" }, "Now lock it in with a few questions."), actions); end.hidden = false; up.start(); return; }
    const why = h("p", { class: "small", hidden: true });
    end.replaceChildren(h("h3", null, "Quick check"), h("p", { class: "wv-q" }, mx(c.q)),
      h("div", { class: "wv-opts" }, c.options.map((o, i) => {
        const b = h("button", { class: "wv-opt", type: "button" }, mx(o));
        b.addEventListener("click", () => {
          end.querySelectorAll(".wv-opt").forEach((x, k) => { x.disabled = true; x.classList.toggle("right", k === c.answer); });
          if (i !== c.answer) b.classList.add("wrong");
          why.textContent = (i === c.answer ? "Correct! " : "Not quite. ") + mathText(c.why || "");
          why.hidden = false;
          up.start(12); // time to read why, then on to the next lesson
        });
        return b;
      })), why, up.el, actions);
    end.hidden = false;
  }

  playBtn.addEventListener("click", () => {
    if (playing) { halt(); setPlaying(false); return; }
    if (!end.hidden) show(0);
    setPlaying(true);
    narrate();
  });
  speedBtn.addEventListener("click", () => {
    speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    speedBtn.textContent = `${speed}×`;
    if (playing) { show(at); narrate(); }
  });
  voiceBtn.addEventListener("click", () => {
    if (!canSpeak()) return toast("This browser can't read aloud. Captions are always on.");
    voiceOn = !voiceOn;
    voiceBtn.replaceChildren(icon(voiceOn ? "speaker" : "stop"));
    if (playing) { show(at); narrate(); }
  });
  const prev = h("button", { class: "wv-ctl", type: "button", "aria-label": "Previous scene", onclick: () => { show(at - 1); if (playing) narrate(); } }, icon("back"));
  const next = h("button", { class: "wv-ctl", type: "button", "aria-label": "Next scene", onclick: () => { if (at < scenes.length - 1) { show(at + 1); if (playing) narrate(); } else finish(); } }, icon("next"));

  // Administrators: a shared school storyboard can be written again or hidden (learners then get the free version).
  const adminBar = data.admin && data.source !== "lesson" ? h("div", { class: "row wrap", style: { gap: "8px", marginTop: "12px" } },
    h("span", { class: "tiny muted" }, data.hidden ? "Hidden from learners." : "Shared with every learner of this topic."),
    ...[["rewrite", "Write it again"], [data.hidden ? "show" : "hide", data.hidden ? "Show it" : "Hide it"]].map(([action, label]) => h("button", { class: "btn ghost small", type: "button", onclick: async (e) => {
      e.target.disabled = true;
      try { await api.post(`/api/admin/storyboards/${t.id}`, { action }); toast("Done"); go(`/topic/${t.id}/watch`, { replace: true }); } catch (err) { toast(err.message); e.target.disabled = false; }
    } }, label))) : null;

  // v1.22.1 A light player: the frame, caption and controls always fit the screen, and it can go full screen. Phones
  // that can't put a page element full screen (iPhone) get the same thing by covering the page.
  player = h("div", { class: "wv-player" }, frame, caption, h("div", { class: "wv-progress" }, dots, counter),
    h("div", { class: "wv-controls" }, speedBtn, prev, playBtn, next, voiceBtn, fullBtn));
  let cover = false;
  const native = () => (document.fullscreenElement || document.webkitFullscreenElement) === player;
  const isFull = () => cover || native();
  isFullNow = isFull;
  function sync() {
    const on = isFull();
    player.classList.toggle("wv-full", on);
    document.documentElement.classList.toggle("wv-locked", on);
    fullBtn.replaceChildren(icon(on ? "shrink" : "expand"));
    fullBtn.setAttribute("aria-label", on ? "Leave full screen" : "Full screen");
    size();
  }
  async function enterFull() {
    const ask = player.requestFullscreen || player.webkitRequestFullscreen;
    if (ask) { try { await ask.call(player, { navigationUI: "hide" }); return; } catch { /* not allowed here: cover the page instead */ } }
    cover = true; sync();
  }
  function leaveFull() {
    if (cover) { cover = false; sync(); return; }
    if (native()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
  }
  fullBtn.addEventListener("click", () => (isFull() ? leaveFull() : enterFull()));
  frame.addEventListener("click", (e) => { // a tap on the picture plays or pauses, like any video
    if (e.target.closest("button, a, .wv-end")) return;
    playBtn.click();
  });
  frame.addEventListener("dblclick", () => (isFull() ? leaveFull() : enterFull()));
  // Outside full screen the player takes the height left between the top bar and the bottom menu.
  function size() {
    if (!player.isConnected) return;
    if (isFull()) player.style.height = "";
    else {
      const dock = document.querySelector(".dock");
      const r = dock?.getBoundingClientRect();
      const bottom = r && r.height && r.top < innerHeight ? r.top - 10 : innerHeight - 12;
      const top = player.getBoundingClientRect().top + scrollY; // where it sits with the page scrolled to the top
      player.style.height = `${Math.round(Math.max(380, Math.min(860, bottom - Math.max(top, 0))))}px`;
    }
    requestAnimationFrame(fit);
  }
  const onKey = (e) => {
    if (e.target.closest?.("input, textarea, select") || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === " " || e.key === "k") { e.preventDefault(); playBtn.click(); }
    else if (e.key === "ArrowRight") next.click();
    else if (e.key === "ArrowLeft") prev.click();
    else if (e.key === "f") isFull() ? leaveFull() : enterFull();
    else if (e.key === "Escape" && cover) leaveFull();
  };
  const onResize = () => size();
  document.addEventListener("fullscreenchange", sync);
  document.addEventListener("webkitfullscreenchange", sync);
  document.addEventListener("keydown", onKey);
  addEventListener("resize", onResize);
  addEventListener("orientationchange", onResize);

  main.replaceChildren(
    h("div", { class: "wv" },
      h("div", { class: "wv-top" }, h("b", null, board.title || t.title), h("span", { class: "tiny muted" }, data.source === "lesson" ? "Made from your lesson" : "Animated by Simrah")),
      player,
      adminBar));
  show(0);
  size();
  // Arrived from "Up next": carry on in full screen (covering the page; a phone only allows real full screen after a
  // tap) and start playing. The voice was already woken by the tap that started the first lesson.
  let arrived = null;
  try { arrived = JSON.parse(sessionStorage.getItem("wv-next") || "null"); sessionStorage.removeItem("wv-next"); } catch { /* private mode */ }
  if (arrived && Date.now() - arrived.at < 30_000) {
    if (arrived.full) { cover = true; sync(); }
    setPlaying(true);
    narrate();
  }
  onCleanup(() => {
    alive = false; halt();
    if (native()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
    document.documentElement.classList.remove("wv-locked");
    document.removeEventListener("fullscreenchange", sync);
    document.removeEventListener("webkitfullscreenchange", sync);
    document.removeEventListener("keydown", onKey);
    removeEventListener("resize", onResize);
    removeEventListener("orientationchange", onResize);
  });
}
