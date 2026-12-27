// v2.95 Where a call is heard: at the ear, on the loudspeaker, or in a headset. Browsers differ:
//   • Chrome on Android sends call sound wherever the chosen MICROPHONE belongs ("Speakerphone", "Headset earpiece",
//     "Bluetooth headset"…), and lists no speakers at all, so the microphone is opened again on the wanted one;
//   • browsers that list speakers (audiooutput) are asked with setSinkId;
//   • Safari on iPhone is told this is a call (audioSession); some versions then choose the earpiece, others stay on
//     the speaker, and a page cannot tell. set() answers "" when nothing could be switched, so the screen never pretends.
const EAR = /earpiece|receiver|handset/i, LOUD = /speaker/i, HEAD = /bluetooth|wired|headphone|headset|airpod|buds|usb/i;
const isEar = (d) => EAR.test(d.label), isLoud = (d) => LOUD.test(d.label) && !HEAD.test(d.label), isHead = (d) => HEAD.test(d.label) && !isEar(d);
const VOICE = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };

/**
 * makeRoute({ mic(), useMic(track), players() })
 *   mic()          the microphone track being sent now
 *   useMic(track)  puts a new microphone track into the call
 *   players()      the audio/video elements the other people are heard from
 * set(loud, { auto }) → "speaker" | "ear" | "headset" | "" (this browser keeps its own choice)
 */
export function makeRoute({ mic, useMic, players }) {
  let line = Promise.resolve();
  const open = (audio) => navigator.mediaDevices.getUserMedia({ audio, video: false }).then((s) => s.getAudioTracks()[0]);
  async function go(loud, auto) {
    const all = await navigator.mediaDevices.enumerateDevices().catch(() => []), ins = all.filter((d) => d.kind === "audioinput"), outs = all.filter((d) => d.kind === "audiooutput");
    const plugged = ins.find(isHead) || outs.find(isHead), choose = (l) => (loud ? l.find(isLoud) : l.find(isHead) || l.find(isEar));
    if (auto && plugged && loud) loud = false; // a headset is connected: a video call doesn't jump to the loudspeaker by itself
    const phone = ins.some(isEar) || (ins.some(isLoud) && !outs.length), want = phone ? choose(ins) : null;
    try { if (navigator.audioSession) navigator.audioSession.type = "play-and-record"; } catch { /* older Safari */ }
    if (want) {
      const old = mic(), on = old ? old.enabled : true;
      if (old?.getSettings?.().deviceId !== want.deviceId) {
        old?.stop(); // Android gives the microphone to one route at a time
        let t = null; try { t = await open({ ...VOICE, deviceId: { exact: want.deviceId } }); } catch { t = await open(VOICE).catch(() => null); if (t) { t.enabled = on; await useMic(t); } return ""; }
        t.enabled = on; await useMic(t);
      }
      return loud ? "speaker" : isHead(want) ? "headset" : "ear";
    }
    const out = choose(outs), els = players().filter((e) => e?.setSinkId);
    if (out && els.length) { try { await Promise.all(els.map((e) => e.setSinkId(out.deviceId))); return loud ? "speaker" : isHead(out) ? "headset" : "ear"; } catch { /* not allowed here */ } }
    return "";
  }
  return { set: (loud, { auto = false } = {}) => (line = line.catch(() => {}).then(() => go(loud, auto)).catch(() => "")) };
}
export const onPhone = () => matchMedia("(pointer: coarse)").matches;
export const ROUTE_WORDS = { speaker: "Loudspeaker on", ear: "Sound is at your ear", headset: "Sound is in your headset" };
export const NO_ROUTE = "This phone's browser chooses where the sound plays. Use the volume keys, or switch it from the phone's own sound settings.";
