// v3.4 Administration → Developer → Storage: what Simrah's files take up on the server, and Tidy up, which makes them smaller.
import { api } from "../api.js";
import { confirmDialog, h, icon, toast } from "../ui.js";

export const size = (n) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(n >= 10737418240 ? 0 : 1)} GB` : n >= 1048576 ? `${(n / 1048576).toFixed(n >= 10485760 ? 0 : 1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} bytes`);
const when = (iso) => new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const many = (n, one, more = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : more}`;

/** What the last tidy-up did, one line for each thing that made a difference. */
const story = (d) => [
  d.texts?.texts ? `${many(d.texts.texts, "long text")} packed, ${size(Math.max(0, d.texts.saved))} smaller` : "",
  d.files?.files ? `${many(d.files.files, "repeated file")} now stored once, ${size(d.files.saved)} saved` : "",
  d.backups?.files ? `${many(d.backups.files, "backup")} compressed, ${size(d.backups.saved)} saved` : "",
  d.leftovers?.files ? `${many(d.leftovers.files, "leftover file")} cleared, ${size(d.leftovers.saved)} saved` : "",
  d.database?.done && d.database.saved ? `${size(d.database.saved)} given back by the database` : "", d.database?.why || "",
].filter(Boolean);

export async function adminStorage({ main, setTitle, onLeave }) {
  setTitle("Storage", "/admin");
  const page = h("div", { class: "stack so-page rise" }); main.replaceChildren(page);
  let d = await api.get("/api/admin/storage", { noOffline: true }), timer = 0, gone = false;
  onLeave?.(() => { gone = true; clearTimeout(timer); });

  const steps = (job) => { const at = job.steps.findIndex((s) => s.id === job.step); return h("ol", { class: "so-steps", role: "status" }, job.steps.map((s, i) => h("li", { class: i < at ? "done" : i === at ? "on" : "" }, h("span", { "aria-hidden": "true" }, i < at ? icon("check") : null), h("b", null, s.name), i === at && job.count > 0 ? h("small", null, `${job.count.toLocaleString("en-GB")} so far`) : null))); };
  async function watch() {
    if (gone || !page.isConnected) return;
    let r; try { r = await api.get("/api/admin/storage/job", { noOffline: true }); } catch { timer = setTimeout(watch, 3000); return; }
    if (r.job.on) { d.job = r.job; page.querySelector(".so-steps")?.replaceWith(steps(r.job)); timer = setTimeout(watch, 900); return; }
    if (r.job.error) toast(`The tidy-up stopped: ${r.job.error}`, "bad"); else if (r.last) toast(r.last.saved > 1024 ? `${size(r.last.saved)} given back` : "Everything was already tidy", "ok");
    try { d = await api.get("/api/admin/storage", { noOffline: true }); } catch { /* the next visit shows it */ } draw();
  }
  function draw() {
    const top = Math.max(1, ...d.areas.map((a) => a.bytes)), last = d.care.last, did = last ? story(last.did || {}) : [];
    const go = h("button", { class: "btn", type: "button" }, icon("sparkle"), "Tidy up now");
    go.addEventListener("click", async () => { go.disabled = true; try { const r = await api.post("/api/admin/storage/tidy", {}); d.job = r.job; draw(); watch(); } catch (e) { go.disabled = false; toast(e.message, "bad"); } });
    const auto = h("input", { type: "checkbox", class: "sw-plain", role: "switch", checked: d.care.auto, "aria-label": "Tidy up by itself every week" });
    auto.addEventListener("change", async () => { try { d.care = (await api.put("/api/admin/storage/auto", { auto: auto.checked })).care; toast(auto.checked ? "Simrah will tidy up every week" : "Weekly tidy-up is off", "ok"); } catch (e) { auto.checked = !auto.checked; toast(e.message, "bad"); } });
    const plain = h("button", { class: "btn ghost small", type: "button" }, "Unpack the texts"); plain.addEventListener("click", async () => { if (!(await confirmDialog("Unpack every text?", "The database goes back to its larger size and the weekly tidy-up is switched off. Only do this before you put back a release older than 3.4 by hand. Undo on the Developer page does it for you.", "Unpack"))) return; plain.disabled = true; try { const r = await api.post("/api/admin/storage/unpack", {}); toast(`${many(r.texts, "text")} unpacked`, "ok"); d = await api.get("/api/admin/storage", { noOffline: true }); draw(); } catch (e) { plain.disabled = false; toast(e.message, "bad"); } });
    page.replaceChildren(
      h("section", { class: "so-now" }, h("div", null, h("p", null, "Simrah's own files"), h("strong", null, size(d.total)), d.disk ? h("span", null, `${size(d.disk.free)} free on the server's disk. Your hosting plan may allow less.`) : null), d.job.on ? steps(d.job) : go),
      last ? h("section", { class: "so-last" }, h("h2", null, "Last tidy-up"), h("p", null, last.saved > 1024 ? `${size(last.before)} became ${size(last.after)} on ${when(last.at)}.` : `Nothing needed doing on ${when(last.at)}.`), did.length ? h("ul", null, did.map((x) => h("li", null, x))) : null)
        : h("p", { class: "muted so-say" }, "Tidy up packs long texts, compresses backups, stores repeated files once and gives back space the database no longer uses. Nothing a person wrote or uploaded is removed, and everything opens as before."),
      h("label", { class: "so-auto" }, h("span", null, h("b", null, "Tidy up by itself every week"), h("small", null, "Between 2 and 4 in the morning, Nigerian time")), auto),
      h("section", null, h("h2", null, "Where the space goes"), h("ul", { class: "so-areas" }, d.areas.filter((a) => a.bytes).map((a) => h("li", null, h("div", null, h("b", null, a.name), h("span", null, size(a.bytes))), h("i", { "aria-hidden": "true" }, h("i", { style: { width: `${Math.max(1, (a.bytes / top) * 100)}%` } })), h("small", null, [a.about, a.files > 1 ? many(a.files, "file") : "", a.id === "database" && d.unused > 1048576 ? `${size(d.unused)} unused inside` : ""].filter(Boolean).join(", ")))))),
      d.largest.length ? h("details", { class: "so-big" }, h("summary", null, "Largest files"), h("ul", null, d.largest.map((f) => h("li", null, h("span", null, f.path), h("b", null, size(f.size))))), h("p", { class: "muted small" }, "To remove one yourself, open ", h("a", { href: "/admin/code?tab=data", "data-link": "" }, "Code & files, Data folder"), ".")) : null,
      h("details", { class: "so-big" }, h("summary", null, "Going back to a release before 3.4"), h("p", { class: "muted small" }, "Older releases can't read packed texts. Undo on the Developer page unpacks them first. If you put the old files back another way, unpack here before you do."), plain));
  }
  draw(); if (d.job.on) watch();
}
