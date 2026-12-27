// v3.4 Administration → App → Link card: what people see when a link to Simrah is shared in WhatsApp, Facebook or LinkedIn. Choose a card,
// change its words, or use a picture of your own. The preview is drawn the way WhatsApp draws it.
import { api } from "../api.js";
import { confirmDialog, h, icon, toast } from "../ui.js";

/** A chosen picture, cut to 1200 by 630 (the size every app draws large) and small enough for WhatsApp to show. */
async function toCard(file) {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" }), W = 1200, H = 630, c = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = c.getContext("2d");
  const k = Math.max(W / img.width, H / img.height), w = img.width * k, t = img.height * k; x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = "high"; x.drawImage(img, (W - w) / 2, (H - t) / 2, w, t);
  let q = 0.88, out = c.toDataURL("image/jpeg", q); while (out.length > 380_000 && q > 0.5) out = c.toDataURL("image/jpeg", (q -= 0.08));
  return out;
}

export async function adminLinkCard({ main, setTitle }) {
  setTitle("Link card", "/admin");
  let d = await api.get("/api/admin/link-card", { noOffline: true }), look = d.use, saving = false;
  const box = h("div", { class: "lk-page" }); main.replaceChildren(box);
  const title = h("input", { class: "input", maxlength: "90", autocomplete: "off" }), text = h("textarea", { class: "input", rows: "4", maxlength: "300" });
  const shown = { pic: h("img", { alt: "" }), t: h("b"), p: h("span"), u: h("small") };
  const card = () => d.cards.find((c) => c.id === look) || d.cards[0], fallback = (c) => `${d.app}: ${c.title}`;
  const words = () => { const c = card(), mine = look === d.use; shown.t.textContent = (mine && title.value.trim()) || fallback(c); shown.p.textContent = (mine && text.value.trim()) || c.text; };
  title.addEventListener("input", words); text.addEventListener("input", words);
  const send = async (fn, said) => { if (saving) return; saving = true; try { d = await fn(); look = d.use; draw(); toast(said); } catch (e) { toast(e.message); } finally { saving = false; } };
  const file = h("input", { type: "file", accept: "image/*", hidden: true });
  file.addEventListener("change", () => { const f = file.files[0]; file.value = ""; if (f) send(async () => { let image; try { image = await toCard(f); } catch { throw new Error("That picture could not be opened. Try a JPG or PNG."); } return api.post("/api/admin/link-card/picture", { image }); }, "Your picture is the link card now."); });
  const share = async () => { const c = card(), url = c.id === d.use ? `${d.origin}/` : c.link; try { if (navigator.share) return await navigator.share({ url, title: fallback(c) }); await navigator.clipboard.writeText(url); toast("Link copied."); } catch (e) { if (e?.name !== "AbortError") toast(url); } };
  function draw() {
    const c = card(), mine = look === d.use;
    title.value = d.title; text.value = d.text; title.placeholder = fallback(d.cards.find((x) => x.id === d.use) || c); text.placeholder = (d.cards.find((x) => x.id === d.use) || c).text;
    shown.pic.src = c.path; shown.pic.className = c.height === c.width ? "sq" : ""; shown.u.textContent = d.origin.replace(/^https?:\/\//, ""); words();
    const use = h("button", { class: "btn", type: "button", disabled: mine }, icon("check"), mine ? "In use now" : "Use this card"); use.addEventListener("click", () => send(() => api.put("/api/admin/link-card", { use: look }), "That's the card for every link now."));
    const copy = h("button", { class: "btn soft", type: "button" }, icon("copy"), mine ? "Copy the link" : "Copy this card's own link"); copy.addEventListener("click", async () => { try { await navigator.clipboard.writeText(mine ? `${d.origin}/` : c.link); toast("Link copied."); } catch { toast(mine ? d.origin : c.link); } });
    const send1 = h("button", { class: "btn ghost", type: "button" }, icon("send"), "Send it"); send1.addEventListener("click", share);
    const save = h("button", { class: "btn soft", type: "button" }, "Save the words"); save.addEventListener("click", () => send(() => api.put("/api/admin/link-card", { title: title.value, text: text.value }), "Saved."));
    const pick = h("button", { class: "lk-own", type: "button", onclick: () => file.click() }, icon("image"), h("span", null, h("b", null, d.cards.some((x) => x.id === "own") ? "Change your picture" : "Use your own picture"), h("small", null, "Best at 1200 by 630. It is cut to fit.")));
    const drop = d.cards.some((x) => x.id === "own") ? h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (await confirmDialog("Remove your picture?", "Links go back to the first card.", "Remove it", true)) send(() => api.del("/api/admin/link-card/picture"), "Removed."); } }, icon("trash"), "Remove your picture") : null;
    box.replaceChildren(
      h("section", { class: "lk-now" }, h("div", { class: "lk-chat", "aria-label": "How it looks in WhatsApp" }, h("div", { class: "lk-bubble" }, shown.pic, h("div", null, shown.t, shown.p, shown.u), h("em", null, mine ? d.origin : c.link))), h("div", { class: "lk-do" }, use, copy, send1)),
      h("section", null, h("h2", null, "Choose a card"), h("div", { class: "lk-grid", role: "radiogroup", "aria-label": "Link cards" }, d.cards.map((x) => h("button", { type: "button", role: "radio", class: "lk-card" + (x.id === look ? " on" : ""), "aria-checked": String(x.id === look), onclick: () => { look = x.id; draw(); box.querySelector(".lk-chat")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); } }, h("img", { src: x.path, alt: "", loading: "lazy", class: x.width === x.height ? "sq" : "" }), h("span", null, x.name, x.id === d.use ? h("em", null, "In use") : null)))), h("div", { class: "lk-mine" }, pick, drop, file)),
      h("section", { class: "card" }, h("h2", null, "The words below the picture"), h("p", { class: "muted" }, "Leave a box empty to use the words that come with the card in use."), h("label", { class: "field" }, h("span", null, "Title"), title), h("label", { class: "field" }, h("span", null, "Description"), text), save),
      h("p", { class: "notice small" }, "WhatsApp keeps the card it first saw for a link, on the phone that sent it. If a chat still shows the old one, send the link of a card above: each has an address of its own, so its picture is fetched fresh."));
  }
  draw();
}
