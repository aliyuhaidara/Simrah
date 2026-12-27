// v2.62 Pocket Simrah: the sheet where a learner downloads the model to this phone, turns "answer short questions on my
// phone first" on, or removes it. The download is about 390 MB, so on mobile data it asks first.
import { h, icon, sheet, toast, confirmDialog } from "../ui.js";
import { POCKET_SIZES, pocketAdvice, pocketChosen, pocketTest, pocketDownload, pocketInstalled, pocketPossible, pocketRemove, pocketStatus } from "./engine.js";

export function openPocketSheet({ onChange = () => {} } = {}) {
  return sheet("Pocket Simrah", (close) => {
    const body = h("div", { class: "stack" });
    const draw = async () => {
      const st = await pocketStatus(), have = pocketInstalled();
      if (!pocketPossible()) return body.replaceChildren(h("p", null, "This phone can't run Pocket Simrah (it needs a recent browser and a few GB of memory)."));
      const avail = (id) => (st.models ? !!st.models[id]?.ready : id === "big" && !!st.ready);
      if (!have && !avail("big") && !avail("small")) return body.replaceChildren(h("p", null, "Pocket Simrah isn't set up on the server yet. Ask your administrator to download the model."));
      const bar = h("progress", { max: 1, value: 0, hidden: true, style: { width: "100%" } }), msg = h("small", { class: "muted", role: "status" });
      /** One button per size; the one that suits this phone is marked. Picking again later switches size. */
      const choose = async (id, buttons) => {
        const z = POCKET_SIZES[id];
        try {
          const { onWifi } = await import("../datameter.js").catch(() => ({ onWifi: () => true }));
          if (!onWifi() && !(await confirmDialog("Download on mobile data?", `It is about ${z.mb} MB. Wi-Fi is better.`, "Download anyway"))) return;
          buttons.forEach((b) => { b.disabled = true; }); bar.hidden = false; msg.textContent = "Downloading… this browser can't download in the background, so keep Simrah open. If it stops, tap the button again: it carries on from where it stopped."; try { navigator.wakeLock?.request("screen").catch(() => {}); } catch { /* optional */ }
          // v2.64 the engine reports the size of the piece it is fetching, not of the whole file ("13 of 0 MB"): use the model's own size
          const whole = Math.max(Number(st.models?.[id]?.bytes) || 0, z.mb * 1048576);
          // v2.90.4 where the browser can, the download carries on with the app closed (Background Fetch); otherwise it resumes where it stopped
          const bg = await import("./background.js").catch(() => null);
          if (bg && (await bg.bgSupported()) && pocketPossible()) {
            const m = st.models?.[id] || st;
            if (pocketInstalled() && pocketChosen() !== id) await pocketRemove(); // switching size: free the other copy first (this clears the model store)
            msg.textContent = "Downloading in the background. You can close Simrah: the download carries on and finishes by itself.";
            await bg.bgDownload({ id, updated: m.updated, bytes: Number(m.bytes) || z.mb * 1048576 }, (f, loaded, total) => { bar.value = f || 0; const all = total || whole; msg.textContent = `${Math.round(loaded / 1048576)} of ${Math.round(all / 1048576)} MB · carries on if you close this page`; });
          } else
          await pocketDownload((f, loaded, total) => { const all = total > whole * 0.9 ? total : whole; const got = Math.min(loaded, all); bar.value = got / all; msg.textContent = `${Math.round(got / 1048576)} of ${Math.round(all / 1048576)} MB · ${Math.round((got / all) * 100)}%`; }, id);
          toast("Pocket Simrah is ready. It works with no connection."); onChange(); draw();
        } catch (e) { buttons.forEach((b) => { b.disabled = false; }); bar.hidden = true; msg.textContent = ""; toast(e.message || "The download didn't finish. Try again."); }
      };
      const picker = (ids, lead) => {
        const buttons = [];
        const rows = ids.filter(avail).map((id) => {
          const z = POCKET_SIZES[id], btn = h("button", { class: id === pocketAdvice() ? "btn big" : "btn ghost big", type: "button" }, icon("download"), `${z.name} · ${z.mb} MB${id === pocketAdvice() ? " · suits this phone" : ""}`);
          buttons.push(btn); btn.addEventListener("click", () => choose(id, buttons));
          return h("div", { class: "stack" }, btn, h("small", { class: "muted" }, z.note));
        });
        return [h("p", null, lead), ...rows, bar, msg];
      };
      if (!have) {
        return body.replaceChildren(
          h("p", null, "A small, private assistant that lives on your phone. It answers short questions, rewrites and explains simply with ", h("b", null, "no connection and no AI request"), "."),
          h("p", { class: "small muted" }, "Choose a size. It is a small model, so it can be wrong or too brief. Under each answer you can tap “Ask the AI instead”."),
          ...picker(["small", "big"], "Which one suits your phone?"));
      }
      const del = h("button", { class: "btn ghost", type: "button" }, icon("trash"), "Remove from this phone");
      del.addEventListener("click", async () => { if (await confirmDialog("Remove Pocket Simrah?", `It frees about ${POCKET_SIZES[pocketChosen()].mb} MB. You can download it again.`, "Remove", true)) { await pocketRemove(); toast("Removed."); onChange(); draw(); } });
      const out = h("p", { class: "small", role: "status" });
      const test = h("button", { class: "btn", type: "button" }, icon("bolt"), "Try it now");
      test.addEventListener("click", async () => {
        test.disabled = true; out.textContent = "Starting…";
        const r = await pocketTest((m) => { out.textContent = m; });
        test.disabled = false;
        out.replaceChildren(...(r.ok
          ? [h("b", null, "It works. "), `It said: “${r.text}” (loaded in ${(r.loadMs / 1000).toFixed(1)} s, answered in ${(r.askMs / 1000).toFixed(1)} s).`]
          : [h("b", null, `It stopped while ${r.stage}. `), r.error, h("br"), h("span", { class: "muted" }, `Details for your administrator: secure page ${r.secure ? "yes" : "no"}, workers ${r.worker ? "yes" : "no"}, memory ${r.memory ? r.memory + " GB" : "unknown"}. Removing and downloading again often fixes a damaged copy.`)]));
      });
      body.replaceChildren(
        h("p", null, icon("check"), ` Pocket Simrah (${POCKET_SIZES[pocketChosen()].name.toLowerCase()}, ${POCKET_SIZES[pocketChosen()].mb} MB) is on this phone. It answers only when you're offline. With a connection, Simrah's tools and the AI answer as usual.`),
        test, out,
        ...(avail(pocketChosen() === "big" ? "small" : "big") ? [h("details", null, h("summary", null, "Switch to the other size"), ...picker([pocketChosen() === "big" ? "small" : "big"], "This replaces the one on your phone."))] : []),
        del);
    };
    draw();
    return body;
  }, { cls: "ch-sheet" });
}
