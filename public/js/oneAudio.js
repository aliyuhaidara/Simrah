// v2.90.2 — one recitation, lesson or voice at a time.
// When any sound starts, whatever else is sounding pauses, so two players never talk over each other
// (a reciter preview over the Qur'an player, a lesson over azkar, a voice note over a recitation).
// Left alone: muted media (the reader's silent next-ayah loader, muted background videos) and live
// call streams (srcObject), which are never paused by something else starting. A call that connects
// does quieten a recitation, though.
const playing = new Set();
const tracked = new WeakSet();

const exempt = (el) => !el || el.muted || !!el.srcObject || el.dataset?.mix === "1";

function track(el) {
  if (tracked.has(el)) return;
  tracked.add(el);
  // These events can arrive late (after a new source was set and play() called again), so look at the state, not the event.
  const drop = () => { if (el.paused) playing.delete(el); };
  el.addEventListener("pause", drop);
  el.addEventListener("ended", drop);
  el.addEventListener("emptied", drop);
}

/** Called when `el` is about to sound: pause every other sounding player. */
export function claim(el) {
  if (!el || el.muted || el.dataset?.mix === "1") return;
  const live = !!el.srcObject;
  if (!live) track(el);
  for (const m of document.querySelectorAll("audio, video")) if (!m.paused && !exempt(m)) playing.add(m);
  for (const other of [...playing]) {
    if (other === el) continue;
    if (exempt(other) || other.paused) { playing.delete(other); continue; }
    try { other.pause(); } catch { /* already gone */ }
    playing.delete(other);
  }
  if (!live) playing.add(el);
}

/** How many unmuted players are sounding right now (used by tests). */
export const soundingCount = () => [...playing].filter((el) => !el.paused && !exempt(el)).length;

if (typeof HTMLMediaElement !== "undefined" && !HTMLMediaElement.prototype.__oneAudio) {
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function oneAudioPlay(...args) {
    try { claim(this); } catch { /* never block playback */ }
    return play.apply(this, args);
  };
  Object.defineProperty(HTMLMediaElement.prototype, "__oneAudio", { value: true });
  // Native controls (voice notes, lesson videos) start without calling play() from our code.
  document.addEventListener("play", (e) => { if (e.target instanceof HTMLMediaElement) claim(e.target); }, true);
  // Unmuting a player that is already going counts as starting it.
  document.addEventListener("volumechange", (e) => { const el = e.target; if (el instanceof HTMLMediaElement && !el.paused && !el.muted) claim(el); }, true);
  window.__soundingCount = soundingCount;
}
