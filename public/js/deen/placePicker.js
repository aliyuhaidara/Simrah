// v2.89 one place picker for the whole world: country, then town, or "Use my exact location". Used by My Deen's setup
// card, its settings and the "set up your prayer times" gate.
import { h, icon, toast } from "../ui.js";

export function locate() {
  return new Promise((ok, no) => {
    if (!navigator.geolocation) return no(new Error("This phone can't share its location here. Choose your country and town instead."));
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Lagos", label: "My location" }),
      (e) => no(new Error(e.code === 1 ? "Location is blocked for this site. Allow it in your browser settings, or choose your town." : "Your location couldn't be found just now. Choose your town instead.")),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
  });
}

/** countries: [[country, [[id, city], …]], …]; current: the saved place ({ id, … }) or null. → { el, value() } */
export function placePicker(countries, current) {
  let exact = current?.id === "here" ? current : null;
  const countryOf = (id) => countries.find(([, list]) => list.some(([i]) => i === id))?.[0] || "Nigeria";
  const country = h("select", { class: "input", "aria-label": "Your country" }, countries.map(([c]) => h("option", { value: c }, c)));
  const town = h("select", { class: "input", "aria-label": "Your town" });
  const fill = (c, pick) => {
    const list = (countries.find(([n]) => n === c) || countries[0])[1];
    town.replaceChildren(...list.map(([id, city]) => h("option", { value: id }, city)));
    if (pick && list.some(([id]) => id === pick)) town.value = pick;
  };
  country.value = current && current.id !== "here" ? countryOf(current.id) : "Nigeria";
  fill(country.value, current?.id);
  country.addEventListener("change", () => { exact = null; here.replaceChildren(icon("compass"), "Use my exact location"); fill(country.value); });
  town.addEventListener("change", () => { exact = null; here.replaceChildren(icon("compass"), "Use my exact location"); });
  const here = h("button", { class: "btn ghost small", type: "button" }, icon("compass"), exact ? `Using ${exact.label}` : "Use my exact location");
  here.addEventListener("click", async () => {
    here.disabled = true;
    try { exact = await locate(); here.replaceChildren(icon("check"), `Using ${exact.label}`); } catch (e) { toast(e.message); } finally { here.disabled = false; }
  });
  const el = h("div", { class: "place-picker" }, h("label", { class: "field" }, h("span", null, "Country"), country), h("label", { class: "field" }, h("span", null, "Town (for prayer times)"), town), here);
  return { el, value: () => exact || town.value };
}
