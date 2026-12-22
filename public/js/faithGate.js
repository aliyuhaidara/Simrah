// v2.89 every signed-in person (all environments) chooses a faith once, and a Muslim then sets a prayer place anywhere
// in the world, so prayer times and azkar reminders work from the first day. Nothing to skip: both cards stay until done.
import { api } from "./api.js";
import { h, icon, toast } from "./ui.js";
import { state } from "./main.js";
import { placePicker } from "./deen/placePicker.js";

const FAITHS = [["islam", "Islam", "Prayer times, azkar, the Qur'an, Deen Library and Academy", "crescent"], ["christianity", "Christianity", "The Bible, daily devotions, prayer, reading plans and fellowship", "cross"], ["personal", "Prefer not to say", "Keep it private. Everything else works the same", "user"]];
let open = false;
const card = (...kids) => { const box = h("div", { class: "ng-back fg-back", role: "dialog", "aria-modal": "true" }, h("div", { class: "ng-card fg-card" }, ...kids)); document.body.append(box); open = true; return box; };

export async function faithGate() {
  const u = state.user;
  if (open || !u || u.role === "admin" || state.viewAs || u.organizationAdmin) return;
  if (!u.profile?.religion) return askFaith(u);
  if (u.profile.religion === "islam" && !u.deenSetup) return askPlace(u);
}

function askFaith(u) {
  let box;
  const pick = async (v, btn) => {
    btn.disabled = true;
    try {
      await api.patch("/api/me", { profile: { religion: v } });
      u.profile = { ...u.profile, religion: v };
      box.remove(); open = false;
      location.reload(); // the Deen tab appears for Muslims, so redraw the navigation
    } catch (e) { btn.disabled = false; toast(e.message); }
  };
  box = card(h("div", { class: "ng-ic" }, icon("heart")), h("h2", null, "Choose your faith"),
    h("p", { class: "muted small" }, "Simrah speaks to you and reminds you in a way that fits your faith. You can change it later in Me."),
    h("div", { class: "fg-opts" }, FAITHS.map(([v, t, d, ic]) => { const b = h("button", { class: "fg-opt", type: "button" }, h("span", { class: "fg-ic" }, icon(ic)), h("span", null, h("b", null, t), h("small", null, d))); b.addEventListener("click", () => pick(v, b)); return b; })));
}

async function askPlace(u) {
  let d; try { d = await api.get("/api/deen", { quiet: true, noOffline: true }); } catch { return; }
  if (d.settings?.setup) { u.deenSetup = true; return; }
  const picker = placePicker(d.countries || [["Nigeria", d.places.map((p) => [p.id, p.label])]], d.settings?.place);
  const go = h("button", { class: "btn", type: "button" }, icon("check"), "Save my prayer place");
  const box = card(h("div", { class: "ng-ic" }, icon("mosque")), h("h2", null, "Where do you pray?"),
    h("p", { class: "muted small" }, "Choose your country and town (anywhere in the world) so your prayer times, azkar and Qibla are right."), picker.el, go);
  go.addEventListener("click", async () => {
    go.disabled = true;
    try { await api.put("/api/deen/settings", { place: picker.value(), setup: true }); u.deenSetup = true; box.remove(); open = false; toast("Bismillah. Your prayer times are set."); }
    catch (e) { go.disabled = false; toast(e.message); }
  });
}
