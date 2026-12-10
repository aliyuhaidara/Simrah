// v1.60 Identify with Simrah: snap or upload a photo of a plant, insect, fish, bird, animal or mushroom. The phone
// shrinks it to 768 px before sending (and keeps a small picture for the collection), so a photo costs little data
// and one short AI call; the same photo again is free, and study facts are shared by species (src/identify.js).
import { api } from "../api.js";
import { go, state } from "../main.js";
import { confirmDialog, h, icon, toast } from "../ui.js";
import { heading, openExport } from "../export.js";

const KIND_EMOJI = { plant: "🌿", tree: "🌳", insect: "🐞", spider: "🕷️", fish: "🐟", bird: "🐦", reptile: "🦎", amphibian: "🐸", mammal: "🐐", fungus: "🍄", mollusc: "🐌", crustacean: "🦀", worm: "🪱", other: "🔎" };
const HINTS = [["", "Not sure"], ["plant", "🌿 Plant or tree"], ["insect", "🐞 Insect or spider"], ["fish", "🐟 Fish"], ["bird", "🐦 Bird"], ["animal", "🦎 Other animal"], ["mushroom", "🍄 Mushroom"]];
const SAFETY = "Never eat, touch or use as medicine any wild plant, mushroom or animal because an app identified it. Ask an expert first.";

/** A photo made small on the phone: 768 px for Simrah to look at, 200 px for the collection. */
async function shrink(file, max, q) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", q);
}

const confWord = (n) => (n >= 85 ? "Very sure" : n >= 65 ? "Fairly sure" : n >= 45 ? "Not very sure" : "Unsure");
const dangerBox = (r) => {
  const lv = r.danger?.level || "caution";
  const edible = { yes: "Eaten as food", no: "Not food", parts: "Some parts are eaten", unknown: "Not known to be food" }[r.edible] || "";
  return h("div", { class: `id-safety ${lv}` },
    h("b", null, lv === "danger" ? "⚠️ Dangerous" : lv === "caution" ? "⚠️ Take care" : "✓ Not known to be harmful"),
    r.danger?.what ? h("p", null, r.danger.what) : null,
    h("p", null, h("b", null, `${edible}. `), r.edible_note || ""),
    h("small", null, SAFETY));
};
const row = (k, v) => (v ? h("tr", null, h("th", null, k), h("td", null, v)) : null);
const listSec = (title, items) => (items?.length ? h("section", { class: "card stack id-sec" }, h("h3", null, title), h("ul", null, items.map((x) => h("li", null, x)))) : null);
const textSec = (title, text) => (text ? h("section", { class: "card stack id-sec" }, h("h3", null, title), h("p", null, text)) : null);

function referencePhotoCard(f) {
  const content = h("div", { class: "id-reference-content", "aria-live": "polite" }, h("p", { class: "small muted" }, "Looking for a matching free encyclopedia photo…"));
  const unsure = f.result.status === "unsure";
  const card = h("section", { class: "card stack id-sec id-reference" }, h("h3", null, unsure ? "Possible reference photo" : "Reference photo"), content);
  api.get(`/api/identify/${encodeURIComponent(f.id)}/reference-image`).then(({ image }) => {
    if (!image) {
      content.replaceChildren(h("p", { class: "small muted" }, "No matching free reference photo was found yet. Your identification and original photo are still available."));
      return;
    }
    content.replaceChildren(
      h("a", { class: "id-reference-source", href: image.sourceUrl, target: "_blank", rel: "noopener noreferrer", "aria-label": `Open source for ${image.title}` },
        h("img", { class: "id-reference-photo", src: image.imageUrl, alt: `Reference photo of ${f.result.common || f.result.scientific}`, loading: "lazy", referrerpolicy: "no-referrer" })),
      h("p", { class: "tiny muted" }, unsure ? "Possible match from an open encyclopedia. Compare carefully; Simrah isn't fully sure of the identification." : "Encyclopedia reference photo. The same species can look different by age, variety or location."),
      h("p", { class: "tiny id-reference-credit" }, h("a", { href: image.sourceUrl, target: "_blank", rel: "noopener noreferrer" }, `Source: Wikimedia Commons · ${image.title}`), " · ", image.creator, " · ",
        image.licenseUrl ? h("a", { href: image.licenseUrl, target: "_blank", rel: "noopener noreferrer" }, image.license) : image.license));
  }).catch(() => content.replaceChildren(h("p", { class: "small muted" }, "Reference photo unavailable right now. Try again while connected.")));
  return card;
}

function findDoc(f) {
  const r = f.result, x = f.facts;
  const blocks = [
    { t: "p", runs: [{ text: "Scientific name: ", b: true }, { text: r.scientific || "–", i: true }, { text: `   ${confWord(r.confidence)} (${r.confidence}%)` }] },
    localLine(r) ? { t: "p", runs: [{ text: "Local names: ", b: true }, { text: localLine(r) }] } : null,
    heading("Safety"), { t: "p", runs: [{ text: `${r.danger.what || "No known danger."} ${r.edible_note}` }] }, { t: "p", runs: [{ text: SAFETY, i: true }] },
  ].filter(Boolean);
  if (x) {
    blocks.push(heading("Classification"), { t: "table", rows: Object.entries(x.classification).filter(([, v]) => v).map(([k, v]) => ({ cells: [[{ text: k[0].toUpperCase() + k.slice(1), b: true }], [{ text: v }]] })) });
    for (const [t, v] of [["Summary", x.summary], ["Habitat", x.habitat], ["Life cycle", x.life_cycle], ["Feeding", x.feeds], ["Fact", x.fact], ["Exam tip", x.exam]]) if (v) blocks.push(heading(t), { t: "p", runs: [{ text: v }] });
    for (const [t, v] of [["Key features", x.features], ["Importance", x.importance], ["Harm and control", x.harm]]) if (v?.length) { blocks.push(heading(t)); v.forEach((y) => blocks.push({ t: "li", ordered: false, depth: 0, runs: [{ text: y }] })); }
  }
  if (r.lookalikes.length) { blocks.push(heading("Lookalikes")); r.lookalikes.forEach((l) => blocks.push({ t: "li", ordered: false, depth: 0, runs: [{ text: `${l.name}: `, b: true }, { text: l.tell }] })); }
  return { title: r.common || "My find", kind: "Identify with Simrah", blocks };
}
const localLine = (r) => [["Hausa", r.local.hausa], ["Yoruba", r.local.yoruba], ["Igbo", r.local.igbo], ["Also", r.local.other]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(" · ");

function drawFind(f, { photo = null, onAgain = null } = {}) {
  const r = f.result, x = f.facts;
  if (r.status === "person") return h("div", { class: "card stack id-result" }, h("h2", null, "That looks like a person"), h("p", null, `${state.config.assistantName} only identifies plants, animals and other living things, never people. Try a photo of just the plant or animal.`), onAgain ? h("button", { class: "btn", type: "button", onclick: onAgain }, icon("camera"), "Try another photo") : null);
  if (r.status === "not_living") return h("div", { class: "card stack id-result" }, h("h2", null, "No living thing found"), h("p", null, "Simrah couldn't see a plant or animal in this photo. Get closer so it fills most of the picture."), onAgain ? h("button", { class: "btn", type: "button", onclick: onAgain }, icon("camera"), "Try another photo") : null);
  const pic = photo || f.thumb;
  const unsure = r.status === "unsure";
  const ask = askBox(f);
  const reference = f.id && (r.common || r.scientific) ? referencePhotoCard(f) : null;
  return h("div", { class: "stack id-result" },
    h("section", { class: "id-head" + (unsure ? " unsure" : "") },
      pic ? h("img", { src: pic, alt: r.common || "Your photo", class: "id-photo" }) : h("div", { class: "id-photo id-emoji" }, KIND_EMOJI[r.kind] || "🔎"),
      h("div", { class: "id-head-text" },
        h("small", null, `${KIND_EMOJI[r.kind] || ""} ${f.kindName || r.kind}`),
        h("h2", null, unsure ? `Maybe: ${r.common || "not sure"}` : r.common),
        r.scientific ? h("p", { class: "id-sci" }, r.scientific) : null,
        h("div", { class: "id-conf", title: `${r.confidence}%` }, h("div", { class: "bar" }, h("i", { style: { width: `${r.confidence}%` } })), h("span", null, `${confWord(r.confidence)} · ${r.confidence}%`)))),
    localLine(r) ? h("p", { class: "id-local" }, localLine(r)) : null,
    unsure && r.better_photo ? h("p", { class: "notice info small" }, icon("camera"), " For a surer answer: ", r.better_photo) : null,
    reference,
    dangerBox(r),
    r.seen.length ? listSec("What Simrah saw in your photo", r.seen) : null,
    r.lookalikes.length ? h("section", { class: "card stack id-sec" }, h("h3", null, "Lookalikes"), h("ul", null, r.lookalikes.map((l) => h("li", null, h("b", null, l.name), l.tell ? `: ${l.tell}` : "")))) : null,
    x ? h("section", { class: "card stack id-sec" }, h("h3", null, "Classification"), h("table", { class: "id-class" }, h("tbody", null, Object.entries(x.classification).map(([k, v]) => row(k[0].toUpperCase() + k.slice(1), v))))) : null,
    x ? textSec("In short", x.summary) : null,
    x ? textSec("Where it lives", x.habitat) : null,
    x ? textSec("Life cycle", x.life_cycle) : null,
    x ? textSec("What it feeds on", x.feeds) : null,
    x ? listSec("Key features for exams", x.features) : null,
    x ? listSec("Uses and importance", x.importance) : null,
    x ? listSec("Harm and control", x.harm) : null,
    x?.fact ? h("p", { class: "id-fact" }, h("b", null, "Did you know? "), x.fact) : null,
    x?.exam ? h("p", { class: "id-exam" }, h("b", null, "Exam tip: "), x.exam) : null,
    r.topics?.length ? h("p", { class: "small muted" }, h("b", null, "Study topics: "), r.topics.join(" · ")) : null,
    ask,
    h("div", { class: "row wrap no-export", style: { gap: "8px" } },
      onAgain ? h("button", { class: "btn", type: "button", onclick: onAgain }, icon("camera"), "Identify another") : null,
      h("button", { class: "btn soft", type: "button", onclick: () => openExport(() => findDoc(f)) }, icon("download"), "PDF / Word"),
      h("button", { class: "btn soft", type: "button", onclick: () => open(`https://wa.me/?text=${encodeURIComponent(`I found ${r.common}${r.scientific ? ` (${r.scientific})` : ""} with Identify with Simrah! ${localLine(r)}`)}`, "_blank", "noopener") }, icon("whatsapp"), "Share"),
      h("a", { class: "btn ghost", href: "/identify/finds", "data-link": "" }, icon("library"), "My collection")));
}

function askBox(f) {
  if (!f.id) return null;
  const input = h("input", { class: "input", maxlength: 400, placeholder: "Ask about it: is it a pest? how does it breathe?", "aria-label": "Your question" });
  const out = h("div", { class: "stack", "aria-live": "polite" });
  const btn = h("button", { class: "btn soft", type: "submit" }, icon("send"), "Ask");
  const form = h("form", { class: "card stack id-sec no-export" }, h("h3", null, `Ask ${state.config.assistantName} about it`), out, h("div", { class: "row", style: { gap: "8px" } }, h("div", { class: "grow" }, input), btn),
    h("small", { class: "muted" }, "Counts as one question to Simrah."));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = input.value.trim(); if (q.length < 3) return;
    btn.disabled = true;
    const a = h("div", { class: "id-a" }, h("b", null, q), h("p", { class: "muted" }, "…"));
    out.append(a);
    try { const r = await api.post(`/api/identify/${f.id}/ask`, { q }); a.lastChild.replaceWith(h("p", null, r.answer)); input.value = ""; } catch (err) { a.lastChild.replaceWith(h("p", { class: "muted" }, err.message)); }
    btn.disabled = false;
  });
  return form;
}

export async function identifyHome({ main, setTitle }) {
  setTitle("Identify with Simrah", "/");
  main.className = "main id-main";
  const d = await api.get("/api/identify");
  let hint = "";
  const cam = h("input", { type: "file", accept: "image/*", capture: "environment", hidden: true });
  const pick = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/heic,image/*", hidden: true });
  const place = h("input", { class: "input", maxlength: 120, placeholder: "Where did you find it? (optional) e.g. school farm in Zaria", "aria-label": "Where you found it" });
  const hints = h("div", { class: "id-hints", role: "group", "aria-label": "What is it?" });
  const drawHints = () => hints.replaceChildren(...HINTS.map(([v, label]) => h("button", { type: "button", class: "chef-chip" + (hint === v ? " on" : ""), "aria-pressed": String(hint === v), onclick: () => { hint = v; drawHints(); } }, label)));
  drawHints();
  const leftLine = h("p", { class: "small muted center", style: { margin: 0 } });
  const drawLeft = (n) => { leftLine.textContent = n == null ? "" : n ? `${n} photo${n === 1 ? "" : "s"} left today. A photo you identified before is free.` : "That's today's photos used. More open up as the day goes on."; };
  drawLeft(d.left);
  const stage = h("div", { "aria-live": "polite" });
  const start = h("div", { class: "stack" },
    h("section", { class: "id-hero" }, h("div", { class: "id-hero-art", "aria-hidden": "true" }, "🔬"),
      h("div", { class: "grow" }, h("span", { class: "eyebrow" }, "Identify with Simrah"), h("h2", null, "What is this?"),
        h("p", null, "Snap a plant, insect, fish, bird, animal or mushroom. Simrah tells you what it is, its Hausa, Yoruba and Igbo names, whether it's dangerous, and what to know for Biology and Agric."))),
    h("div", { class: "id-snap" },
      h("button", { class: "btn big", type: "button", onclick: () => cam.click() }, icon("camera"), "Take a photo"),
      h("button", { class: "btn soft big", type: "button", onclick: () => pick.click() }, icon("image"), "Upload")),
    leftLine,
    h("details", { class: "card id-more" }, h("summary", null, "Help Simrah (optional)"), h("div", { class: "stack", style: { marginTop: "10px" } }, hints, place)),
    h("div", { class: "card id-tips" }, h("b", null, "For the best answer"),
      h("ul", null, h("li", null, "Get close so it fills the photo, in good light."), h("li", null, "Plants: a leaf and the flower or fruit. Fish: the whole side. Insects: from above."), h("li", null, "Don't touch anything that might sting or bite. Keep people out of the photo: photos are sent to the AI service to be identified."))),
    d.total ? h("a", { class: "card id-coll", href: "/identify/finds", "data-link": "" }, h("span", { class: "id-coll-n" }, String(d.species)), h("span", { class: "grow" }, h("b", null, "My collection"), h("small", null, `${d.species} species from ${d.total} find${d.total === 1 ? "" : "s"}`)), icon("next")) : null);
  const again = () => { main.replaceChildren(start, stage); stage.replaceChildren(); scrollTo(0, 0); };
  const run = async (file) => {
    if (!file) return;
    let image, thumb;
    try { image = await shrink(file, 768, 0.75); thumb = await shrink(file, 200, 0.7); } catch { return toast("That photo couldn't be opened. Try a JPG or PNG."); }
    main.replaceChildren(h("div", { class: "card id-looking stack" }, h("img", { src: image, alt: "", class: "id-photo big" }), h("div", { class: "id-scan", "aria-hidden": "true" }), h("b", null, `${state.config.assistantName} is looking closely…`)));
    try {
      const r = await api.post("/api/identify", { image, thumb, place: place.value, hint });
      drawLeft(r.left);
      main.replaceChildren(drawFind({ ...r, kindName: d.kinds[r.result?.kind] }, { photo: image, onAgain: again }));
      scrollTo(0, 0);
      if (r.cached) toast("Found before: no photo used today.");
    } catch (e) { again(); toast(e.message); }
  };
  cam.addEventListener("change", () => { run(cam.files[0]); cam.value = ""; });
  pick.addEventListener("change", () => { run(pick.files[0]); pick.value = ""; });
  main.replaceChildren(start, stage);
  main.append(cam, pick);
  if (!d.ai) start.prepend(h("p", { class: "notice small" }, icon("shield"), " Identifying needs the AI, which isn't switched on yet."));
}

export async function identifyFind({ main, setTitle, params }) {
  setTitle("My find", "/identify/finds");
  main.className = "main id-main";
  const [f, d] = await Promise.all([api.get(`/api/identify/${encodeURIComponent(params.id)}`), api.get("/api/identify")]);
  const del = h("button", { class: "btn ghost small", type: "button" }, icon("trash"), "Remove from my collection");
  del.addEventListener("click", async () => { if (await confirmDialog("Remove this find?", "It will be taken out of your collection.", "Remove", true)) { await api.del(`/api/identify/${f.id}`); go("/identify/finds"); } });
  main.replaceChildren(drawFind({ ...f, kindName: d.kinds[f.kind] }, { onAgain: () => go("/identify") }), h("p", { class: "small muted" }, `Found ${new Date(f.at).toLocaleDateString()}${f.place ? ` · ${f.place}` : ""}`), del);
}

export async function identifyFinds({ main, setTitle, query }) {
  setTitle("My collection", "/identify");
  main.className = "main id-main";
  let kind = query.get("kind") || "";
  const d = await api.get("/api/identify");
  const grid = h("div", { class: "id-grid" });
  const chips = h("div", { class: "id-hints" });
  const draw = async () => {
    const r = kind ? await api.get(`/api/identify?kind=${kind}`) : d;
    chips.replaceChildren(h("button", { type: "button", class: "chef-chip" + (!kind ? " on" : ""), onclick: () => { kind = ""; draw(); } }, `All (${d.total})`),
      ...Object.entries(d.byKind).map(([k, n]) => h("button", { type: "button", class: "chef-chip" + (kind === k ? " on" : ""), onclick: () => { kind = k; draw(); } }, `${KIND_EMOJI[k] || ""} ${d.kinds[k] || k} (${n})`)));
    grid.replaceChildren(...(r.finds.length ? r.finds.map((f) => h("a", { class: "id-card", href: `/identify/find/${f.id}`, "data-link": "" },
      f.thumb ? h("img", { src: f.thumb, alt: "", loading: "lazy" }) : h("span", { class: "id-card-emoji" }, KIND_EMOJI[f.kind] || "🔎"),
      h("b", null, f.status === "unsure" ? `Maybe ${f.common || "?"}` : f.common || "Unknown"), f.scientific ? h("i", null, f.scientific) : null,
      f.danger === "danger" ? h("span", { class: "id-card-warn" }, "⚠️") : null))
      : [h("p", { class: "muted" }, "Nothing here yet.")]));
  };
  await draw();
  main.replaceChildren(
    h("section", { class: "id-hero small" }, h("div", { class: "id-hero-art", "aria-hidden": "true" }, "🗂️"),
      h("div", { class: "grow" }, h("span", { class: "eyebrow" }, "My collection"), h("h2", null, `${d.species} species found`), h("p", null, `${d.total} photo${d.total === 1 ? "" : "s"} identified. Keep exploring!`))),
    h("a", { class: "btn block", href: "/identify", "data-link": "" }, icon("camera"), "Identify something new"),
    chips, grid);
}
