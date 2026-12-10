// Marketing Studio v2.26: a campaign, not a canvas. Fill one brief; Simrah writes the whole campaign (headline,
// captions for each channel, hashtags, a WhatsApp broadcast, an SMS and a 7-day plan) and every format is designed at
// once in your brand: square post, portrait post, story / WhatsApp status, cover banner and an A4 flyer. Add a product
// photo or AI background art, change the style, make a short video advert, and keep every campaign in a library.
// The designs are drawn on this device (they work offline); writing, artwork and AI video need a connection.
import { h, icon } from '../ui.js';
import { imageFile, download, share, pdfFromCanvases } from './export.js';
import { drawDesign, DESIGN_STYLES } from './brandstudio.js';

const GOALS = ["Product launch", "Offer or sale", "Festival or holiday greeting", "Business announcement", "New stock arrived", "Event", "Build trust", "Recruitment"];
const CHANNELS = [["instagram", "Instagram"], ["facebook", "Facebook"], ["whatsapp", "WhatsApp status"], ["tiktok", "TikTok"], ["x", "X"], ["linkedin", "LinkedIn"]];
const FORMATS = [["square", "Square post", 1080, 1080], ["portrait", "Portrait post", 1080, 1350], ["story", "Story / WhatsApp status", 1080, 1920], ["banner", "Cover banner", 1500, 500], ["a4", "A4 flyer", 1240, 1754]];
const txt = (s, n = 160) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const parseJson = (t) => { const m = String(t || "").match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch { return null; } };
const toBlob = (c, type = "image/png") => new Promise((r) => c.toBlob(r, type, .92));
const slug = (s) => txt(s, 30).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "campaign";

export async function marketingStudio({ content, brand, api, notify, title, card, action, editable }) {
  if (!document.getElementById("v224-style")) document.head.append(h("link", { id: "v224-style", rel: "stylesheet", href: "/css/v224.css" }));
  const ai = async (purpose, prompt) => { editable(); if (!navigator.onLine) throw Error("Simrah needs a connection to write. Your designs still work offline."); return (await api.request("/business/ai/creative", { method: "POST", body: { purpose, prompt: prompt.slice(0, 11000) }, timeout: 90000 })).text; };
  const draft = (await api.get("studio:campaign-draft").catch(() => null)) || {};
  let library = (await api.get("studio:campaigns").catch(() => null)) || [];
  const c = { id: draft.id || crypto.randomUUID(), brief: { goal: GOALS[0], what: "", offer: "", audience: "", when: "", cta: "", contact: brand.phone || brand.website || "", language: "English", channels: ["instagram", "whatsapp"], ...(draft.brief || {}) }, copy: draft.copy || null, style: draft.style || "clean", primary: draft.primary || brand.accent, photo: draft.photo || "", usePhoto: draft.usePhoto !== false };
  const persist = () => api.put("studio:campaign-draft", { id: c.id, brief: c.brief, copy: c.copy, style: c.style, primary: c.primary, photo: c.photo, usePhoto: c.usePhoto }).catch(() => null);

  /* ---- 1. the brief ---- */
  const inp = (k, ph, n = 160) => { const x = h("input", { class: "bw-in", value: c.brief[k] || "", placeholder: ph, maxlength: n }); x.addEventListener("input", () => { c.brief[k] = x.value; persist(); }); return x; };
  const goal = h("select", { class: "bw-in" }, ...GOALS.map((g) => h("option", { value: g, selected: c.brief.goal === g }, g)));
  goal.addEventListener("change", () => { c.brief.goal = goal.value; persist(); });
  const lang = h("select", { class: "bw-in" }, ...[["English", "English"], ["Hausa", "Hausa"], ["Both", "English and Hausa"]].map(([v, l]) => h("option", { value: v, selected: c.brief.language === v }, l)));
  lang.addEventListener("change", () => { c.brief.language = lang.value; persist(); });
  const chans = h("div", { class: "mk-chans" }, ...CHANNELS.map(([k, l]) => { const b = h("button", { type: "button", class: "chip", "aria-pressed": String(c.brief.channels.includes(k)) }, l); b.addEventListener("click", () => { const on = !c.brief.channels.includes(k); c.brief.channels = on ? [...c.brief.channels, k] : c.brief.channels.filter((x) => x !== k); b.setAttribute("aria-pressed", String(on)); persist(); }); return b; }));
  const f = (label, node, hint) => h("label", { class: "bw-field" }, h("span", null, label), node, hint ? h("small", { class: "bw-muted" }, hint) : null);
  const status = h("p", { class: "bw-muted", role: "status" });
  const briefCard = card(h("h2", null, "1. Your campaign"), h("p", { class: "bw-muted" }, "Only what you write here goes on the designs. Simrah never invents prices, dates or contact details."),
    h("div", { class: "bw-grid two" }, f("Goal", goal), f("What are you promoting?", inp("what", "e.g. New school shoes, sizes 28 to 45")), f("The offer or price", inp("offer", "e.g. 20% off this weekend, from ₦8,500")), f("Who is it for?", inp("audience", "e.g. Parents in Kano")), f("When and where", inp("when", "e.g. Fri to Sun, 12 Zoo Road")), f("What should people do?", inp("cta", "e.g. WhatsApp to order")), f("Contact on the designs", inp("contact", "Phone, WhatsApp or website")), f("Language", lang)),
    f("Where will it go?", chans),
    h("div", { class: "bs-create" }, action("Write my campaign with Simrah", writeCampaign), action("Use my words as they are", async () => { c.copy = plain(); await persist(); drawCopy(); await drawDesigns(); notify("Designs made from your words."); }, true)), status);

  /* ---- 2. the words ---- */
  const plain = () => ({ headline: txt(c.brief.what || brand.name, 60), subhead: txt(c.brief.offer, 120), bullets: [c.brief.when].filter(Boolean), cta: txt(c.brief.cta || "Contact us today", 40), footer: txt(c.brief.contact, 80), captions: {}, hashtags: [], broadcast: "", sms: "", plan: [] });
  async function writeCampaign() {
    if (!c.brief.what.trim()) throw Error("Say what you are promoting first.");
    status.textContent = "Simrah is writing your campaign…";
    const prompt = `Return ONLY one JSON object, no markdown. Write a marketing campaign for a Nigerian business. Business: ${JSON.stringify({ name: brand.name, industry: brand.industry, customers: brand.customer })}. Brief (facts; use them exactly, never invent prices, dates, claims or contacts): ${JSON.stringify(c.brief)}. Language: ${c.brief.language === "Both" ? "write each text in English, then the same in Hausa" : c.brief.language}. JSON: {"headline":"max 6 words, punchy","subhead":"max 16 words","bullets":["up to 3 short benefits from the brief"],"cta":"max 5 words","footer":"the contact line from the brief","captions":{${c.brief.channels.map((k) => `"${k}":"caption for ${k}${k === "x" ? ", max 260 characters" : ""}"`).join(",")}},"hashtags":["5 relevant hashtags"],"broadcast":"a WhatsApp broadcast message, max 70 words","sms":"an SMS, max 160 characters","plan":["7 posting ideas, Day 1 to Day 7, each max 14 words"],"art":"one sentence describing a background photo with no text","style":"clean|bold|elegant|night|fresh|classic","primary":"#hex brand-fitting colour"}`;
    let r = null;
    try { r = parseJson(await ai("campaign", prompt)); } catch (e) { status.textContent = e.message + " Your designs use your own words for now."; }
    const p = plain();
    c.copy = r ? { headline: txt(r.headline, 70) || p.headline, subhead: txt(r.subhead, 140) || p.subhead, bullets: (r.bullets || []).map((x) => txt(x, 60)).filter(Boolean).slice(0, 3), cta: txt(r.cta, 40) || p.cta, footer: txt(r.footer, 90) || p.footer, captions: Object.fromEntries(Object.entries(r.captions || {}).map(([k, v]) => [k, String(v || "").trim().slice(0, 2200)])), hashtags: (r.hashtags || []).map((x) => "#" + String(x).replace(/^#/, "").replace(/\s+/g, "")).slice(0, 8), broadcast: String(r.broadcast || "").trim().slice(0, 800), sms: String(r.sms || "").trim().slice(0, 160), plan: (r.plan || []).map((x) => txt(x, 140)).slice(0, 7), art: txt(r.art, 200) } : p;
    if (r?.style && DESIGN_STYLES.some((s) => s.id === r.style)) c.style = r.style;
    if (/^#[0-9a-f]{6}$/i.test(r?.primary || "")) c.primary = r.primary;
    if (r) status.textContent = "Done. Check every detail before you post.";
    await persist(); drawCopy(); drawStyles(); await drawDesigns();
  }
  const copyBox = h("div", { class: "mk-copy" });
  const copyCard = card(h("h2", null, "2. The words"), h("p", { class: "bw-muted" }, "Edit anything; the designs follow."), copyBox);
  copyCard.hidden = true;
  function drawCopy() {
    if (!c.copy) return; copyCard.hidden = false;
    const ed = (k, label, n = 140) => { const x = h("input", { class: "bw-in", value: c.copy[k] || "", maxlength: n }); x.addEventListener("change", async () => { c.copy[k] = x.value; await persist(); await drawDesigns(); }); return f(label, x); };
    const copyBtn = (t) => h("button", { type: "button", class: "chip", onclick: async () => { try { await navigator.clipboard.writeText(t); notify("Copied."); } catch { notify("Select the text to copy it.", true); } } }, icon("copy"), "Copy");
    const block = (label, t) => (t ? h("div", { class: "mk-block" }, h("div", { class: "mk-block-h" }, h("b", null, label), copyBtn(t)), h("p", null, t)) : null);
    copyBox.replaceChildren(h("div", { class: "bw-grid two" }, ed("headline", "Headline", 70), ed("subhead", "Subheading", 140), ed("cta", "Call to action", 40), ed("footer", "Contact line", 90)),
      ...Object.entries(c.copy.captions || {}).map(([k, t]) => block((CHANNELS.find((x) => x[0] === k) || [k, k])[1] + " caption", `${t}${c.copy.hashtags?.length ? "\n\n" + c.copy.hashtags.join(" ") : ""}`)),
      block("WhatsApp broadcast", c.copy.broadcast), block("SMS", c.copy.sms),
      c.copy.plan?.length ? h("div", { class: "mk-block" }, h("div", { class: "mk-block-h" }, h("b", null, "Your week of posts"), copyBtn(c.copy.plan.join("\n"))), h("ol", null, ...c.copy.plan.map((x) => h("li", null, x)))) : null);
  }

  /* ---- 3. the designs ---- */
  const styleRow = h("div", { class: "bs-styles" });
  function drawStyles() { styleRow.replaceChildren(...DESIGN_STYLES.map((s) => h("button", { type: "button", class: "bs-style", "aria-pressed": String(s.id === c.style), onclick: async () => { c.style = s.id; drawStyles(); await persist(); await drawDesigns(); } }, h("span", { class: "bs-sw", style: { background: `linear-gradient(135deg,${s.sw[0]} 55%,${s.sw[1]} 55%)` } }), s.name))); }
  const colour = h("input", { type: "color", value: c.primary });
  colour.addEventListener("change", async () => { c.primary = colour.value; await persist(); await drawDesigns(); });
  const photoIn = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true });
  photoIn.addEventListener("change", async () => { try { c.photo = await imageFile(photoIn.files[0], 1600); c.usePhoto = true; usePhoto.checked = true; await persist(); await drawDesigns(); } catch (e) { notify(e.message, true); } photoIn.value = ""; });
  const usePhoto = h("input", { type: "checkbox", checked: c.usePhoto });
  usePhoto.addEventListener("change", async () => { c.usePhoto = usePhoto.checked; await persist(); await drawDesigns(); });
  const gallery = h("div", { class: "mk-gallery" });
  const designs = {};
  async function drawDesigns() {
    if (!c.copy) return;
    designCard.hidden = false; gallery.replaceChildren(h("p", { class: "bw-muted" }, "Designing every size…"));
    const spec = { headline: c.copy.headline, subhead: c.copy.subhead, bullets: c.copy.bullets, cta: c.copy.cta, footer: c.copy.footer };
    const tiles = [];
    for (const [k, label, w, hh] of FORMATS) {
      const cv = await drawDesign({ brand, spec, style: c.style, primary: c.primary, w, h: hh, background: c.usePhoto && c.photo ? c.photo : null });
      designs[k] = cv; cv.className = "mk-canvas";
      tiles.push(h("figure", { class: "mk-tile mk-f-" + k }, cv, h("figcaption", null, h("b", null, label), h("small", null, `${w} × ${hh}`),
        h("span", { class: "mk-tile-acts" },
          h("button", { type: "button", class: "chip", onclick: async () => download(await toBlob(cv), `${slug(brand.name)}-${k}.png`) }, icon("download"), "PNG"),
          k === "a4" ? h("button", { type: "button", class: "chip", onclick: async () => download(await pdfFromCanvases([cv]), `${slug(brand.name)}-flyer.pdf`) }, icon("file"), "PDF") : null,
          h("button", { type: "button", class: "chip", onclick: async () => { try { await share(await toBlob(cv), `${slug(brand.name)}-${k}.png`); } catch (e) { notify(e.message, true); } } }, icon("share"), "Share")))));
    }
    gallery.replaceChildren(...tiles);
  }
  const designCard = card(h("h2", null, "3. Your designs, every size"), h("p", { class: "bw-muted" }, "Drawn on this device in your brand. Change the style or colour and every size updates."),
    styleRow, h("div", { class: "mk-tools" }, f("Colour", colour), h("label", { class: "bs-check" }, usePhoto, h("span", null, "Use the photo as the background")),
      action(c.photo ? "Change product photo" : "Add a product photo", async () => photoIn.click(), true),
      action("Simrah makes background art", async () => {
        editable(); if (!navigator.onLine) throw Error("Artwork needs a connection.");
        const r = await api.request("/business/ai/image", { method: "POST", timeout: 120000, body: { kind: "generate", prompt: `${c.copy?.art || `${c.brief.goal}: ${c.brief.what}`}. Photographic, no text, no logos, clear space for a headline.` } });
        const src = r.image?.dataUrl || r.image || r.dataUrl; if (typeof src !== "string") throw Error("No artwork came back. Try again.");
        c.photo = src; c.usePhoto = true; usePhoto.checked = true; await persist(); await drawDesigns(); notify("Artwork added to every size.");
      }, true),
      action("Enhance my photo", async () => {
        editable(); if (!c.photo) throw Error("Add a product photo first."); if (!navigator.onLine) throw Error("Enhancing needs a connection.");
        const r = await api.request("/business/ai/image", { method: "POST", timeout: 120000, body: { kind: "edit", image: c.photo, prompt: "Enhance this product photo for an advert: better light, colour and sharpness, keep the product exactly as it is." } });
        const src = r.image?.dataUrl || r.image || r.dataUrl; if (typeof src !== "string") throw Error("No image came back. Try again.");
        c.photo = src; await persist(); await drawDesigns(); notify("Photo enhanced.");
      }, true)),
    photoIn, gallery,
    h("div", { class: "bw-toolbar" }, action("Download every size", async () => { for (const [k] of FORMATS) if (designs[k]) { download(await toBlob(designs[k]), `${slug(brand.name)}-${k}.png`); await new Promise((r) => setTimeout(r, 350)); } notify("Downloaded."); }),
      action("Save campaign to my library", saveCampaign, true)));
  designCard.hidden = true;

  /* ---- 4. video ---- */
  const scenes = h("input", { class: "bw-in", placeholder: "Scene 1 | Scene 2 | Scene 3 (leave empty to use your headline, offer and call to action)", maxlength: 300 });
  const videoState = h("p", { class: "bw-muted", "aria-live": "polite" });
  const videoLink = h("a", { class: "bw-link", hidden: true, target: "_blank", rel: "noopener" }, "Save the AI video (MP4)");
  let activeVideo = (await api.get("studio:video-job").catch(() => null)) || "", videoTimer;
  async function checkVideo() {
    if (!activeVideo) return;
    try {
      const job = await api.request("/business/ai/video/" + activeVideo);
      if (job.state === "complete") { videoState.textContent = "Your AI video is ready. Save a copy now."; videoLink.href = job.downloadUrl; videoLink.hidden = false; await api.remove("studio:video-job"); activeVideo = ""; }
      else if (job.state === "failed") { videoState.textContent = "The video could not be made. Nothing was charged."; await api.remove("studio:video-job"); activeVideo = ""; }
      else { videoState.textContent = "Making your video. You can leave this page and come back."; if (videoState.isConnected) videoTimer = setTimeout(checkVideo, 6000); }
    } catch (e) { videoState.textContent = e.message + " Tap Check again to retry."; }
  }
  if (activeVideo) setTimeout(checkVideo, 200);
  const videoCard = card(h("h2", null, "4. Video advert"), h("p", { class: "bw-muted" }, "A 12-second branded slideshow made on this device from your campaign (WebM), or a 5-second AI video made online."),
    f("Scenes", scenes),
    h("div", { class: "bw-toolbar" },
      action("Make my slideshow video", async () => {
        editable(); if (!c.copy) throw Error("Write or make your campaign first.");
        const cv = document.createElement("canvas"); cv.width = 1080; cv.height = 1920;
        if (!cv.captureStream || !window.MediaRecorder) throw Error("This browser cannot record video. Download the story design instead.");
        const type = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)); if (!type) throw Error("This browser cannot save WebM video.");
        const parts = scenes.value.split("|").map((s) => s.trim()).filter(Boolean); if (!parts.length) parts.push(c.copy.headline, c.copy.subhead || c.copy.headline, c.copy.cta);
        const frames = []; for (const p of parts.slice(0, 4)) frames.push(await drawDesign({ brand, spec: { headline: p, subhead: p === c.copy.headline ? c.copy.subhead : "", cta: c.copy.cta, footer: c.copy.footer }, style: c.style, primary: c.primary, w: 1080, h: 1920, background: c.usePhoto && c.photo ? c.photo : null }));
        const g = cv.getContext("2d"), stream = cv.captureStream(24), rec = new MediaRecorder(stream, { mimeType: type }), chunks = [];
        const done = new Promise((r) => { rec.ondataavailable = (e) => chunks.push(e.data); rec.onstop = r; });
        videoState.textContent = "Recording… keep this screen open."; rec.start();
        try { const per = 12000 / frames.length; for (const fr of frames) { const t0 = performance.now(); while (performance.now() - t0 < per) { const k = Math.min(1, (performance.now() - t0) / 600); g.globalAlpha = 1; g.fillStyle = "#000"; g.fillRect(0, 0, 1080, 1920); g.globalAlpha = k; const z = 1 + .04 * ((performance.now() - t0) / per); g.drawImage(fr, (1080 - 1080 * z) / 2, (1920 - 1920 * z) / 2, 1080 * z, 1920 * z); await new Promise((r) => requestAnimationFrame(r)); } } }
        finally { rec.stop(); await done; stream.getTracks().forEach((t) => t.stop()); }
        download(new Blob(chunks, { type }), `${slug(brand.name)}-advert.webm`); videoState.textContent = "Saved your video advert."; notify("Video advert saved.");
      }),
      action("Make a 5-second AI video", async () => {
        editable(); if (!navigator.onLine) throw Error("AI video needs a connection."); if (activeVideo) throw Error("A video is already being made. Check it first.");
        const what = [c.brief.goal, c.brief.what, c.copy?.art].filter(Boolean).join(". "); if (what.length < 12) throw Error("Describe your campaign first.");
        const job = await api.request("/business/ai/video", { method: "POST", id: crypto.randomUUID(), body: { prompt: `${what}. Business: ${brand.name}. Portrait advert, no text.` } });
        activeVideo = job.id; videoLink.hidden = true; await api.put("studio:video-job", job.id); videoState.textContent = "Video queued. You can come back later."; clearTimeout(videoTimer); videoTimer = setTimeout(checkVideo, 6000);
      }, true),
      action("Check the AI video", checkVideo, true)),
    videoState, videoLink);

  /* ---- 5. the library ---- */
  const libBox = h("div", { class: "mk-library" });
  async function saveCampaign() {
    editable(); if (!c.copy) throw Error("Make your campaign first.");
    const t = document.createElement("canvas"); const src = designs.square; t.width = 320; t.height = 320; if (src) t.getContext("2d").drawImage(src, 0, 0, 320, 320);
    const entry = { id: c.id, name: txt(c.copy.headline || c.brief.what, 60), at: Date.now(), brief: c.brief, copy: c.copy, style: c.style, primary: c.primary, thumb: src ? t.toDataURL("image/jpeg", .7) : "" };
    library = [entry, ...library.filter((x) => x.id !== c.id)].slice(0, 40); await api.put("studio:campaigns", library); drawLibrary(); notify("Saved to your campaign library.");
  }
  function drawLibrary() {
    libBox.replaceChildren(...(library.length ? library.map((x) => h("div", { class: "mk-lib-item" + (x.id === c.id ? " on" : "") }, x.thumb ? h("img", { src: x.thumb, alt: "" }) : h("span", { class: "mk-lib-ph" }, icon("image")),
      h("span", null, h("b", null, x.name || "Campaign"), h("small", null, new Date(x.at).toLocaleDateString("en-NG", { day: "numeric", month: "short" }))),
      h("span", { class: "mk-lib-acts" },
        h("button", { type: "button", class: "chip", onclick: async () => { Object.assign(c, { id: x.id, brief: { ...x.brief }, copy: x.copy, style: x.style, primary: x.primary }); await persist(); notify("Campaign opened."); content.replaceChildren(); await marketingStudio({ content, brand, api, notify, title, card, action, editable }); } }, "Open"),
        h("button", { type: "button", class: "chip", onclick: async () => { Object.assign(c, { id: crypto.randomUUID(), brief: { ...x.brief }, copy: x.copy, style: x.style, primary: x.primary }); await persist(); content.replaceChildren(); await marketingStudio({ content, brand, api, notify, title, card, action, editable }); notify("Copy made. Change what you need."); } }, "Duplicate"),
        h("button", { type: "button", class: "chip", onclick: async () => { library = library.filter((y) => y.id !== x.id); await api.put("studio:campaigns", library); drawLibrary(); } }, "Remove")))) : [h("p", { class: "bw-muted" }, "Campaigns you save appear here, ready to reuse.")]));
  }
  const newBtn = action("Start a new campaign", async () => { await api.remove("studio:campaign-draft").catch(() => null); content.replaceChildren(); await marketingStudio({ content, brand, api, notify, title, card, action, editable }); }, true);

  content.append(title("Marketing Studio", "One brief, a whole campaign: the words for every channel and a design for every size, in your brand."),
    h("nav", { class: "bs-nav", "aria-label": "Marketing" }, h("a", { href: "/business/marketing", "data-link": "", class: "bs-nav-a on" }, icon("rocket"), "Campaigns"), h("a", { href: "/business/social", "data-link": "", class: "bs-nav-a" }, "Social media planner"), h("a", { href: "/business/make-ad", "data-link": "", class: "bs-nav-a" }, "Ad copy"), h("a", { href: "/business/brand", "data-link": "", class: "bs-nav-a" }, icon("image"), "Brand Studio")),
    briefCard, copyCard, designCard, videoCard, card(h("div", { class: "mk-lib-h" }, h("h2", null, "Your campaigns"), newBtn), libBox));
  drawStyles(); drawLibrary();
  if (c.copy) { drawCopy(); await drawDesigns(); }
}
