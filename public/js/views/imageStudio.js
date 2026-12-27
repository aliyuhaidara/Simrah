import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";
import { state } from "../main.js";

function readDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("This image could not be read."));
    reader.readAsDataURL(blob);
  });
}

async function prepareImage(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Choose a PNG, JPEG or WebP image.");
  let source, release = () => {};
  if (globalThis.createImageBitmap) source = await createImageBitmap(file);
  else {
    source = new Image();
    const url = URL.createObjectURL(file); release = () => URL.revokeObjectURL(url); source.src = url;
    await new Promise((resolve, reject) => { source.onload = resolve; source.onerror = () => reject(new Error("This image could not be opened.")); });
  }
  try {
    const scale = Math.min(1, 2048 / Math.max(source.width, source.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(source.width * scale)); canvas.height = Math.max(1, Math.round(source.height * scale));
    canvas.getContext("2d", { alpha: true }).drawImage(source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.84));
    if (!blob) throw new Error("This image could not be resized on this device.");
    return await readDataUrl(blob);
  } finally { source.close?.(); release(); }
}

function naira(value) {
  const amount = Number(value);
  return `₦${(Number.isFinite(amount) ? amount : 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export async function imageStudio({ main, setTitle }) {
  setTitle("Image Studio", "/simrah");
  main.className = "main wide ai-studio-page";
  let status = {};
  try { status = await api.get("/api/ai-studio"); } catch { /* the page can still explain the provider requirement */ }
  let mode = "generate", inputImage = "", outputImage = "";
  const price = () => naira(status.wallet ? status.imageCreditNgn : status.imageNgn);
  const prompt = h("textarea", { class: "input", rows: 4, maxlength: 1200, placeholder: "Describe the image you want, or tell Simrah what to change." });
  const imageFile = h("input", { class: "input", type: "file", accept: "image/png,image/jpeg,image/webp", "aria-label": "Choose an optional reference image" });
  const uploadField = h("label", { class: "field image-upload-field" }, h("span", null, "Reference image (optional)"), imageFile,
    h("small", { class: "tiny muted" }, "Use a reference with Generate, or choose an image to edit or enhance. It is resized on this device; the original is not stored by Simrah."));
  const inputPreview = h("img", { class: "image-studio-preview", alt: "Selected image", hidden: true });
  const result = h("div", { class: "image-studio-result", hidden: true });
  const cost = h("p", { class: "notice small" }, status.wallet
    ? `One successful image uses about ${price()} of your Simrah AI credit. The credit rate is three times estimated provider cost to cover payment and service costs. A failed or safety-filtered request is not charged. Each generation, edit, or enhancement creates a new image; choosing and resizing a file is free.`
    : `One successful image costs Simrah about ${price()} at the current exchange rate. Each request returns at most one image. A failed or safety-filtered request is not billed. Each generation, edit, or enhancement creates a new image; choosing and resizing a file is free.`);
  const modes = h("div", { class: "seg image-studio-modes" }, ...[["generate", "Generate"], ["edit", "Edit"], ["enhance", "Enhance"]].map(([value, label]) => h("button", { type: "button", class: value === mode ? "on" : "", "aria-pressed": String(value === mode), onclick: () => chooseMode(value) }, label)));
  function chooseMode(value) {
    mode = value;
    modes.querySelectorAll("button").forEach((button, i) => { const current = ["generate", "edit", "enhance"][i] === mode; button.classList.toggle("on", current); button.setAttribute("aria-pressed", String(current)); });
    prompt.placeholder = value === "generate" ? "Describe the image you want Simrah to create." : value === "edit" ? "What should change? Keep anything else that matters." : "What should Simrah improve? e.g. brighten the photo and reduce noise.";
  }
  imageFile.addEventListener("change", async () => {
    const file = imageFile.files?.[0];
    if (!file) { inputImage = ""; inputPreview.hidden = true; return; }
    try { inputImage = await prepareImage(file); inputPreview.src = inputImage; inputPreview.hidden = false; }
    catch (e) { imageFile.value = ""; inputImage = ""; inputPreview.hidden = true; toast(e.message); }
  });
  const submit = h("button", { class: "btn big", type: "button", disabled: !status.image }, icon("sparkle"), status.image ? `Create image · about ${price()} if successful` : "Set up Meta Image API to continue");
  submit.addEventListener("click", async () => {
    if (!prompt.value.trim()) return toast("Describe the image or requested change.");
    if (mode !== "generate" && !inputImage) return toast("Choose an image first.");
    submit.disabled = true; submit.lastChild.textContent = "Simrah is creating your image…";
    result.hidden = false; result.replaceChildren(h("p", { class: "small muted" }, "Creating one image…"));
    try {
      const r = await api.post("/api/image-studio/create", { mode, prompt: prompt.value.trim(), imageDataUrl: inputImage });
      outputImage = r.imageDataUrl;
      import("./studio.js").then((s) => s.noteStudioUse("image", prompt.value.trim() || mode)).catch(() => {});
      const useAsInput = h("button", { class: "btn ghost small", type: "button", onclick: () => { inputImage = outputImage; inputPreview.src = inputImage; inputPreview.hidden = false; imageFile.value = ""; chooseMode("edit"); toast("Use the result as your next edit."); } }, "Edit this result");
      result.replaceChildren(h("img", { class: "image-studio-output", src: outputImage, alt: "Image generated by Simrah" }),
        h("div", { class: "row wrap" }, h("a", { class: "btn", href: outputImage, download: "simrah-image.webp" }, icon("download"), "Download image"), useAsInput),
        h("small", { class: "tiny muted" }, `Muse Image · ${r.chargedImages} successful output · about ${naira(status.wallet ? r.imageCreditNgn : r.imageNgn)}${status.wallet ? " Simrah credit" : " provider cost"}`));
    } catch (e) { result.replaceChildren(h("p", { class: "notice small" }, e.message)); }
    submit.disabled = !status.image; submit.lastChild.textContent = `Create image · about ${price()} if successful`;
  });

  main.replaceChildren(
    h("header", { class: "ai-studio-hero" }, h("span", { class: "tt-ico" }, icon("image")), h("div", null,
      h("p", { class: "eyebrow" }, "CREATE · EDIT · ENHANCE"), h("h1", null, "Image Studio"),
      h("p", { class: "muted" }, "Make a new image or refine a photo with Muse Image. Results are yours to download to this device."))),
    status.image ? cost : h("p", { class: "notice" }, state.user?.role === "admin" ? "Pictures need an image provider. In Administration → Keys & services, add Google (with GOOGLE_IMAGES=1) or the Meta Model API key." : "Making pictures is resting at the moment. You can still resize, crop and clean up your own photos in Image tools."),
    h("section", { class: "card stack" }, modes, uploadField, inputPreview,
      h("label", { class: "field" }, h("span", null, mode === "generate" ? "Image description" : "Changes to make"), prompt), submit, result),
    // v2.24 video generation lives only in Video Studio (it was repeated here).
    h("a", { class: "card flat row-link", href: "/studio/video", "data-link": "" }, h("span", { class: "tt-ico" }, icon("video")), h("span", { class: "grow" }, h("b", null, "Want a video instead?"), h("small", { class: "muted" }, "Video Studio makes short AI videos from a description.")), icon("next")));
}
