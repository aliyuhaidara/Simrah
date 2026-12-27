// v3.6 Simrah Player, the editor: a cut with nothing lost. The packets of the file are copied as they are, so a long video is ready in
// seconds and looks exactly like the original. A video can only begin where a whole picture is written, so a part may start a little early.
import { bunny } from "../cut/media.js";

/** Whether this file can be cut this way, and where each part would really begin. Gives { ok, why, parts, early }. */
export async function canCopy(file, parts, kind) {
  const B = await bunny(), input = new B.Input({ source: new B.BlobSource(file), formats: B.ALL_FORMATS });
  try {
    if (!(await input.canRead())) return { ok: false }; const vt = await input.getPrimaryVideoTrack(), at = await input.getPrimaryAudioTrack(), out = await formOf(B, input, vt, at, kind); if (!out) return { ok: false };
    if (!vt || kind === "sound") return { ok: true, parts, early: 0, ext: out.ext };
    const sink = new B.EncodedPacketSink(vt), real = []; let early = 0; for (const [a, b] of parts) { const k = await sink.getKeyPacket(a, { verifyKeyPackets: true }).catch(() => null) || (await sink.getFirstPacket()); if (!k) return { ok: false }; const s = Math.min(a, Math.max(0, k.timestamp)); early = Math.max(early, a - s); real.push([s, b]); }
    for (let i = 1; i < real.length; i++) if (real[i][0] < real[i - 1][1]) return { ok: false }; // the part between is too short to leave out this way
    return { ok: true, parts: real, early, ext: out.ext };
  } catch (e) { console.warn("[player]", e); return { ok: false }; } finally { input.dispose(); }
}
async function formOf(B, input, vt, at, kind) {
  const vc = kind === "sound" ? null : await vt?.getCodec?.() ?? vt?.codec ?? null, ac = (await at?.getCodec?.()) ?? at?.codec ?? null; if (kind !== "sound" && !vc) return null; if (kind === "sound" && !ac) return null;
  const F = kind === "sound" ? (ac === "mp3" ? [[new B.Mp3OutputFormat(), "mp3", "audio/mpeg"]] : ac === "aac" ? [[new B.Mp4OutputFormat({ fastStart: "in-memory" }), "m4a", "audio/mp4"]] : ac === "opus" || ac === "vorbis" ? [[new B.OggOutputFormat(), "ogg", "audio/ogg"]] : []) : [[new B.Mp4OutputFormat({ fastStart: "in-memory" }), "mp4", "video/mp4"], [new B.WebMOutputFormat(), "webm", "video/webm"], [new B.MkvOutputFormat(), "mkv", "video/x-matroska"]];
  for (const [format, ext, type] of F) { const C = format.getSupportedCodecs(); if ((!vc || C.includes(vc)) && (!ac || C.includes(ac))) return { format, ext, type, vc, ac }; } return null;
}

/** Writes the parts of the file into a new one. Gives { blob, ext, dur }. */
export async function copyParts(file, parts, { kind, name = "", onstep = () => {}, signal } = {}) {
  const B = await bunny(), input = new B.Input({ source: new B.BlobSource(file), formats: B.ALL_FORMATS });
  try {
    const vt = kind === "sound" ? null : await input.getPrimaryVideoTrack(), at = await input.getPrimaryAudioTrack(), form = await formOf(B, input, vt, at, kind); if (!form) throw new Error("This file can't be copied this way.");
    const output = new B.Output({ format: form.format, target: new B.BufferTarget() }), vs = vt && new B.EncodedVideoPacketSource(form.vc), as = at && new B.EncodedAudioPacketSource(form.ac);
    if (vs) output.addVideoTrack(vs, { rotation: (await vt.getRotation?.()) ?? vt.rotation ?? 0 }); if (as) output.addAudioTrack(as); output.setMetadataTags?.({ title: name }); await output.start();
    const vd = vt && (await vt.getDecoderConfig()), ad = at && (await at.getDecoderConfig()), all = parts.reduce((t, [a, b]) => t + b - a, 0); let base = 0, v1 = true, a1 = true, aEnd = -1; const stop = () => { if (signal?.aborted) throw Object.assign(new Error("Stopped"), { stopped: true }); };
    for (let [a, b] of parts) {
      const first = vs && ((await new B.EncodedPacketSink(vt).getKeyPacket(a, { verifyKeyPackets: true }).catch(() => null)) || (await new B.EncodedPacketSink(vt).getFirstPacket())); if (first) a = Math.min(a, Math.max(0, first.timestamp)); // from the whole picture before the cut
      let end = base + b - a;
      const video = async () => {
        if (!vs) return; const sink = new B.EncodedPacketSink(vt); let late = null, top = 0;
        for await (const q of sink.packets(first)) { stop(); if (late != null && (q.timestamp > late || q.type === "key")) break; if (q.timestamp >= b - 1e-4) { if (q.type === "key" || late != null) break; late = q.timestamp; } const t = base + Math.max(0, q.timestamp - a); top = Math.max(top, t + q.duration); await vs.add(q.clone({ timestamp: t }), v1 ? { decoderConfig: vd } : undefined); v1 = false; onstep(Math.min(0.98, t / all)); }
        end = Math.max(base + b - a, top);
      };
      const sound = async () => { if (!as) return; const sink = new B.EncodedPacketSink(at), k = (await sink.getPacket(a)) || (await sink.getFirstPacket()); if (!k) return; for await (const q of sink.packets(k)) { stop(); if (q.timestamp >= b - 1e-3) break; const t = Math.max(aEnd, base + q.timestamp - a); if (t < 0) continue; aEnd = t + q.duration * 0.5; await as.add(q.clone({ timestamp: t }), a1 ? { decoderConfig: ad } : undefined); a1 = false; if (!vs) onstep(Math.min(0.98, t / all)); } };
      await Promise.all([video(), sound()]); base = end;
    }
    vs?.close(); as?.close(); await output.finalize(); return { blob: new Blob([output.target.buffer], { type: form.type }), ext: form.ext, dur: base, exact: true };
  } finally { input.dispose(); }
}
