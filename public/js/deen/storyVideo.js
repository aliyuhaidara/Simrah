import { state } from "../main.js";
import { h, icon, toast } from "../ui.js";

const SIZE = {
  "9:16": { "240p": [240, 426], "360p": [360, 640], "480p": [480, 854], "720p": [720, 1280], "1080p": [1080, 1920] },
  "1:1": { "240p": [240, 240], "360p": [360, 360], "480p": [480, 480], "720p": [720, 720], "1080p": [1080, 1080] },
  "16:9": { "240p": [426, 240], "360p": [640, 360], "480p": [854, 480], "720p": [1280, 720], "1080p": [1920, 1080] },
};
const safeName = (s) => String(s || "simrah-story").normalize("NFKD").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 54).toLowerCase() || "simrah-story";
const round = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
function wrap(ctx, value, maxWidth) {
  const lines = [];
  for (const paragraph of String(value || "").split(/\n+/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > maxWidth && line) { lines.push(line); line = word; }
      else line = next;
    }
    if (line) lines.push(line);
  }
  return lines;
}
const asset = async (src) => { const im = new Image(); im.src = src; await im.decode(); return im; };

function drawCard(ctx, { width: W, height: H, title, reference, arabic, text, mark, portrait, appName, tagline }, progress) {
  const portraitVideo = H > W;
  const scale = Math.min(W, H);
  const pad = scale * .075;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#06253d"); bg.addColorStop(.48, "#075b68"); bg.addColorStop(1, "#06372f");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * .78, H * .15, 2, W * .78, H * .15, scale * .72);
  glow.addColorStop(0, "rgba(84,232,210,.25)"); glow.addColorStop(1, "rgba(84,232,210,0)"); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  // A light geometric pattern gives the card a distinct Simrah look without competing with the verse.
  ctx.save(); ctx.strokeStyle = "rgba(226,207,151,.09)"; ctx.lineWidth = Math.max(1, scale * .0015);
  const tile = scale * .12;
  for (let y = tile * .8; y < H; y += tile) for (let x = tile * .8; x < W; x += tile) {
    ctx.beginPath(); ctx.arc(x, y, tile * .2, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(236,195,104,.52)"; ctx.lineWidth = Math.max(1.5, scale * .002); round(ctx, pad * .55, pad * .55, W - pad * 1.1, H - pad * 1.1, scale * .04); ctx.stroke();

  const headerY = pad * 1.55;
  const markSize = Math.max(34, scale * .075);
  ctx.drawImage(mark, pad, headerY - markSize * .7, markSize, markSize);
  ctx.fillStyle = "#fff"; ctx.font = `700 ${Math.max(19, scale * .033)}px system-ui, sans-serif`; ctx.fillText(appName || "Simrah", pad + markSize + scale * .025, headerY - 2);
  ctx.fillStyle = "#b8d1d8"; ctx.font = `${Math.max(13, scale * .022)}px system-ui, sans-serif`; ctx.fillText(tagline || "QUR’AN · A VERSE WORTH SHARING", pad + markSize + scale * .025, headerY + scale * .035);
  if (portrait) { const d = Math.max(38, scale * .078); ctx.save(); ctx.beginPath(); ctx.arc(W - pad - d / 2, headerY - d * .12, d / 2, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(portrait, W - pad - d, headerY - d * .62, d, d); ctx.restore(); }

  const refFont = Math.max(15, scale * .026);
  ctx.textAlign = "center"; ctx.direction = "ltr"; ctx.fillStyle = "#f1cd7d"; ctx.font = `600 ${refFont}px system-ui, sans-serif`;
  const refY = portraitVideo ? H * .27 : H * .33;
  ctx.fillText(reference || title, W / 2, refY);

  const contentTop = portraitVideo ? H * .34 : H * .4;
  const contentBottom = portraitVideo ? H * .78 : H * .82;
  const cardX = pad * .72, cardY = contentTop, cardW = W - pad * 1.44, cardH = contentBottom - contentTop;
  ctx.fillStyle = "rgba(255,255,255,.095)"; round(ctx, cardX, cardY, cardW, cardH, scale * .035); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.17)"; ctx.lineWidth = Math.max(1, scale * .0017); ctx.stroke();

  const inset = cardW * .09;
  const arSize = Math.max(31, Math.min(scale * (portraitVideo ? .067 : .065), cardW * .095));
  const enSize = Math.max(22, Math.min(scale * (portraitVideo ? .041 : .04), cardW * .059));
  ctx.fillStyle = "#fff2d5"; ctx.font = `${arSize}px "Noto Naskh Arabic", "Amiri", serif`; ctx.textAlign = "center"; ctx.direction = "rtl";
  const arLines = wrap(ctx, arabic, cardW - inset * 2);
  ctx.font = `${enSize}px Georgia, serif`;
  const enLines = wrap(ctx, text || "", cardW - inset * 2);
  const arStep = arSize * 1.48;
  const enStep = enSize * 1.34;
  // Paginate Arabic and translation together so long ayahs never collide or get cut off.
  const maxArLines = Math.max(1, Math.floor((cardH * .40) / arStep));
  const maxEnLines = Math.max(1, Math.floor((cardH * .25) / enStep));
  const pages = Math.max(1, Math.ceil(arLines.length / maxArLines), Math.ceil(enLines.length / maxEnLines));
  const page = Math.min(pages - 1, Math.floor(progress * pages));
  const arabicPage = arLines.slice(page * maxArLines, (page + 1) * maxArLines);
  const translationLines = enLines.slice(page * maxEnLines, (page + 1) * maxEnLines);
  const combinedHeight = arabicPage.length * arStep + (arabicPage.length && translationLines.length ? scale * .045 : 0) + translationLines.length * enStep;
  let y = cardY + (cardH - combinedHeight) / 2 + arSize;
  ctx.font = `${arSize}px "Noto Naskh Arabic", "Amiri", serif`;
  arabicPage.forEach((line) => { ctx.fillText(line, W / 2, y); y += arStep; });
  if (arabicPage.length && translationLines.length) {
    y += scale * .018; ctx.strokeStyle = "rgba(233,189,99,.42)"; ctx.beginPath(); ctx.moveTo(cardX + inset, y); ctx.lineTo(cardX + cardW - inset, y); ctx.stroke(); y += scale * .05;
  }
  ctx.fillStyle = "#fff"; ctx.font = `${enSize}px system-ui, sans-serif`; ctx.direction = "ltr"; ctx.textAlign = "center";
  translationLines.forEach((line) => { ctx.fillText(line, W / 2, y); y += enStep; });
  if (pages > 1) { ctx.fillStyle = "#d3e0df"; ctx.font = `${Math.max(13, scale * .019)}px system-ui, sans-serif`; ctx.fillText(`${page + 1} / ${pages}`, W / 2, cardY + cardH - scale * .045); }

  ctx.fillStyle = "#f1cd7d"; ctx.font = `700 ${Math.max(17, scale * .027)}px system-ui, sans-serif`; ctx.textAlign = "left"; ctx.fillText("SIMRAH", pad, H - pad * 1.2);
  ctx.fillStyle = "rgba(255,255,255,.32)"; round(ctx, pad, H - pad * .82, W - pad * 2, Math.max(3, scale * .006), scale * .004); ctx.fill();
  ctx.fillStyle = "#f1cd7d"; round(ctx, pad, H - pad * .82, (W - pad * 2) * Math.max(.02, progress), Math.max(3, scale * .006), scale * .004); ctx.fill();
  ctx.textAlign = "start"; ctx.direction = "ltr";
}

function buildVideo({ title, reference, arabic = "", text = "", audioUrl, endpoint, filename }) {
  const ratio = h("select", { class: "input small-select", "aria-label": "Video aspect ratio" }, [
    h("option", { value: "9:16", selected: true }, "Portrait · 9:16"), h("option", { value: "1:1" }, "Square · 1:1"), h("option", { value: "16:9" }, "Landscape · 16:9"),
  ]);
  const quality = h("select", { class: "input small-select", "aria-label": "Video resolution" }, [
    h("option", { value: "240p" }, "240p · smallest file"), h("option", { value: "360p" }, "360p · mobile"), h("option", { value: "480p", selected: true }, "480p · balanced"), h("option", { value: "720p" }, "720p · HD"), h("option", { value: "1080p" }, "1080p · Full HD"),
  ]);
  quality.value = "480p";
  const dimensions = h("small", { class: "muted" }, "480 × 854 pixels");
  const updateDimensions = () => dimensions.textContent = `${SIZE[ratio.value][quality.value][0]} × ${SIZE[ratio.value][quality.value][1]} pixels`;
  ratio.addEventListener("change", updateDimensions); quality.addEventListener("change", updateDimensions);
  const make = h("button", { class: "btn", type: "button" }, icon("sparkles"), "Create Simrah video");
  make.addEventListener("click", async () => {
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { toast("Video creation isn't supported by this browser. Try a recent version of Chrome."); return; }
    make.disabled = true; make.textContent = "Preparing your video…";
    let audioContext;
    try {
      const audioResponse = endpoint
        ? await fetch(endpoint, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) })
        : (("caches" in window && await caches.match(audioUrl)) || await fetch(audioUrl, { credentials: "same-origin", mode: "same-origin" }));
      if (!audioResponse.ok) throw new Error(endpoint ? await audioResponse.text() : "The recitation couldn't be downloaded. Check your connection and try again.");
      const bytes = await audioResponse.arrayBuffer();
      const [width, height] = SIZE[ratio.value][quality.value];
      const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext("2d", { alpha: false });
      const [mark, portrait] = await Promise.all([asset("/brand/mark.svg"), asset("/brand/companion-256.jpg").catch(() => null)]);
      audioContext = new AudioContext();
      const decoded = await audioContext.decodeAudioData(bytes.slice(0));
      if (!decoded.duration || decoded.duration > 180) throw new Error("This narration is longer than three minutes. Choose a shorter passage for a story video.");
      const dest = audioContext.createMediaStreamDestination();
      const source = audioContext.createBufferSource(); source.buffer = decoded; source.connect(dest);
      const stream = canvas.captureStream(24); dest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
      const mime = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type));
      if (!mime) throw new Error("This browser can't export a shareable video. Try the latest Chrome on Android or desktop.");
      const rate = { "240p": 250000, "360p": 450000, "480p": 750000, "720p": 1500000, "1080p": 3500000 }[quality.value] || 750000;
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: rate, audioBitsPerSecond: 96000 });
      const chunks = [];
      recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
      const stopped = new Promise((resolve, reject) => { recorder.onstop = resolve; recorder.onerror = () => reject(new Error("The video couldn't be recorded. Try again.")); });
      const startedAt = performance.now(); let frame;
      const paint = () => { const p = Math.min(1, (performance.now() - startedAt) / (decoded.duration * 1000)); drawCard(ctx, { width, height, title, reference, arabic, text, mark, portrait, appName: state.config?.appName, tagline: endpoint ? "HADITH · A WORD WORTH SHARING" : "QUR’AN · A VERSE WORTH SHARING" }, p); if (p < 1) frame = requestAnimationFrame(paint); };
      paint(); await audioContext.resume(); recorder.start(250); source.start();
      make.textContent = "Creating your video…";
      await new Promise((resolve) => setTimeout(resolve, decoded.duration * 1000 + 350));
      cancelAnimationFrame(frame); recorder.stop(); await stopped;
      stream.getTracks().forEach((track) => track.stop()); source.disconnect(); await audioContext.close(); audioContext = null;
      const ext = mime.includes("mp4") ? "mp4" : "webm";
      const blob = new Blob(chunks, { type: mime });
      const file = new File([blob], `${safeName(filename || title)}.${ext}`, { type: mime });
      const url = URL.createObjectURL(blob);
      const download = h("a", { class: "btn ghost", href: url, download: file.name }, icon("download"), "Download video");
      const share = h("button", { class: "btn", type: "button" }, icon("share"), "Share video");
      share.addEventListener("click", async () => {
        // v2.21 the caption goes on the clipboard too (many apps drop text shared with a file), and any failure that
        // isn't the learner cancelling ends with the video downloaded instead of a dead end.
        const caption = `${reference} · ${state.config?.appName || "Simrah"}\n${location.origin}`;
        try { await navigator.clipboard?.writeText(caption); } catch { /* optional */ }
        try {
          if (navigator.share && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title, text: caption });
          else { download.click(); toast("Video downloaded. Attach it to your WhatsApp status or post; the caption is copied."); }
        } catch (e) { if (e?.name !== "AbortError") { download.click(); toast("Sharing isn't available here, so the video was downloaded. The caption is copied."); } }
      });
      make.replaceWith(h("div", { class: "stack" }, h("video", { class: "story-preview", controls: true, playsinline: true, src: url, style: { width: "100%", maxHeight: "56vh", background: "#071d2b", borderRadius: "16px" } }),
        h("p", { class: "muted small" }, `Your Simrah video is ready at ${width} × ${height} (${quality.value}). Share or download it for WhatsApp and social media.`),
        h("div", { class: "row wrap" }, share, download)));
    } catch (e) { if (audioContext && audioContext.state !== "closed") await audioContext.close(); toast(e.message || "Couldn't create the story video."); make.disabled = false; make.replaceChildren(icon("sparkles"), "Create Simrah video"); }
  });
  return h("div", { class: "dn-story-settings" },
    h("div", { class: "dn-story-options" },
      h("label", { class: "field" }, h("span", null, "Video shape"), ratio),
      h("label", { class: "field" }, h("span", null, "Video size"), quality)),
    h("p", { class: "tiny muted dn-story-dimensions" }, dimensions), make);
}

export function quranStoryButton({ title, reference, arabic, text, audioUrl }) {
  return buildVideo({ title, reference, arabic, text, audioUrl, filename: `${title}-${reference}` });
}
export function hadithStoryButton({ title, reference, arabic, text }) {
  return buildVideo({ title, reference, arabic: "", text, endpoint: "/api/deen/story-voice", filename: `${title}-${reference}` });
}
