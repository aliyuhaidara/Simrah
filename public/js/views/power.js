// v2.96 Power Planner: tick what you use, see the inverter, batteries and panels it takes. Works with no internet.
import { h, icon, toast } from "../ui.js";
import { state } from "../main.js";
import { exportButton } from "../export.js";
import { amountOf, choose, field, frame, moneyInput, naira } from "../everyday/kit.js";
import { LAST, lighter, PLACES, planPower, THINGS } from "../everyday/powerPlan.js";

const START = [["bulb", 5, 6], ["fan", 2, 10], ["phone", 2, 3], ["tv", 1, 5], ["decoder", 1, 5]];
export async function power({ main, setTitle }) {
  setTitle("Power Planner", "/apps"); frame(main, "power");
  const KEY = `simrah.power.${state.user?.id || "guest"}`; let s; try { s = JSON.parse(localStorage.getItem(KEY)); } catch { /* first time */ }
  s = { items: START.map(([id, n, h]) => ({ id, n, h })), place: "west", last: "night", battery: "lithium", petrol: 1200, quote: 0, genHours: 6, ...(s || {}) }; const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window */ } };
  const list = h("div", { class: "pw-list" }), more = h("div", { class: "ev-chips" }), res = h("section", { class: "pw-result", "aria-live": "polite" });
  const step = (it, k, by, min, max) => { it[k] = Math.min(max, Math.max(min, Math.round((+it[k] + by) * 4) / 4)); if (k === "n" && it.n === 0) { s.items = s.items.filter((x) => x !== it); draw(); } else paint(); };
  const hoursText = (v) => (v < 1 ? `${Math.round(v * 60)} min` : `${v} h`);
  function row(it) {
    const t = THINGS.find((x) => x[0] === it.id), n = h("b"), hr = h("b"), w = h("input", { class: "input pw-w", inputmode: "numeric", value: it.w || t[3], "aria-label": `Watts of ${t[1]}` }); w.addEventListener("input", () => { it.w = Math.min(20000, +w.value.replace(/\D/g, "") || t[3]); result(); });
    const btn = (l, tx, f) => h("button", { type: "button", "aria-label": l, onclick: f }, tx), hs = () => (it.h >= 2 ? 1 : .25), el = h("div", { class: "pw-row" }, h("span", { class: "pw-name" }, icon(t[2]), h("b", null, t[1])), h("span", { class: "pw-step" }, btn(`Fewer ${t[1]}`, "−", () => step(it, "n", -1, 0, 99)), n, btn(`More ${t[1]}`, "+", () => step(it, "n", 1, 0, 99))), h("span", { class: "pw-step" }, btn(`Less time, ${t[1]}`, "−", () => step(it, "h", it.h <= 2 ? -.25 : -1, .25, 24)), hr, btn(`More time, ${t[1]}`, "+", () => step(it, "h", hs(), .25, 24))), h("label", { class: "pw-watts" }, w, "W"));
    el.paint = () => { n.textContent = `× ${it.n}`; hr.textContent = hoursText(it.h); }; el.paint(); return el;
  }
  const paint = () => { for (const r of list.children) r.paint?.(); result(); };
  function draw() { list.replaceChildren(...s.items.filter((i) => THINGS.some((t) => t[0] === i.id)).map(row)); more.replaceChildren(...THINGS.filter((t) => !s.items.some((i) => i.id === t[0])).map((t) => h("button", { type: "button", onclick: () => { s.items.push({ id: t[0], n: 1, h: t[6] }); draw(); toast(`${t[1]} added.`); } }, icon("plus"), t[1]))); result(); }
  function result() {
    save(); const p = planPower(s.items, s); if (!p) { res.replaceChildren(h("p", { class: "muted" }, "Add what you use above, and your plan appears here.")); return; }
    const top = p.rows[0].wh, less = p.heavy.length ? lighter(s.items, s) : null;
    res.replaceChildren(h("h2", null, "Your plan"), h("dl", { class: "pw-plan" }, h("div", null, h("dt", null, "Inverter"), h("dd", null, `${p.kva} kVA`, h("small", null, `${p.volts} V, pure sine wave`))), h("div", null, h("dt", null, "Battery"), h("dd", null, p.battery.kind === "lithium" ? `${p.battery.kwh} kWh` : `${p.battery.count} × 220 Ah`, h("small", null, p.battery.kind === "lithium" ? "Lithium (LiFePO₄)" : "12 V tubular"))), h("div", null, h("dt", null, "Panels"), h("dd", null, `${p.panels} × ${p.panel} W`, h("small", null, `${p.kwp} kW on the roof`)))),
      h("p", null, `You use about ${p.kwh} kWh a day, and ${p.load.toLocaleString()} W if everything is on together.`), less ? h("p", { class: "pw-tip" }, icon("bulb"), h("span", null, h("b", null, `Leave the ${p.heavy.join(" and ").toLowerCase()} for grid light`), ` and a ${less?.kva || 1} kVA inverter${less ? ` with ${less.panels} panel${less.panels === 1 ? "" : "s"}` : ""} is enough.`)) : null,
      h("h3", null, "What uses the most"), h("div", { class: "pw-bars" }, p.rows.slice(0, 5).map((r) => h("div", null, h("span", null, r.name), h("i", { style: { "--w": `${Math.max(3, Math.round(r.wh / top * 100))}%` } }), h("b", null, `${(r.wh / 1000).toFixed(1)} kWh`)))),
      h("h3", null, "Against a petrol generator"), h("p", null, p.month ? `A ${p.gen} kVA generator running ${p.hours} hours a day burns about ${p.litres} litres: ${naira(p.month)} a month at ${naira(s.petrol)} a litre.` : "Type the petrol price above to compare."), p.pays ? h("p", { class: "pw-pays" }, h("b", null, `The ${naira(s.quote)} quote pays for itself in about ${p.pays} month${p.pays === 1 ? "" : "s"} of petrol.`)) : null,
      h("div", { class: "ev-row" }, exportButton(() => ({ title: "My power plan", kind: "Power Planner", blocks: [{ t: "p", runs: [{ text: `Inverter: ${p.kva} kVA, ${p.volts} V, pure sine wave` }] }, { t: "p", runs: [{ text: `Battery: ${p.battery.text}` }] }, { t: "p", runs: [{ text: `Solar panels: ${p.panels} × ${p.panel} W` }] }, { t: "h", runs: [{ text: "What it must carry" }] }, ...p.rows.map((r) => ({ t: "li", runs: [{ text: `${r.n} × ${r.name}: ${r.w} W, ${hoursText(r.h)} a day` }] })), { t: "p", runs: [{ text: "Typical ratings were used. Let the installer confirm on site." }] }] }), { label: "Save for the installer", cls: "btn" })),
      h("p", { class: "ev-note" }, "A guide from typical ratings. Let a qualified electrician confirm it on site and do the wiring. Never run a generator indoors: its smoke kills quietly."));
  }
  const petrol = moneyInput({ value: s.petrol ? naira(s.petrol) : "" }), quote = moneyInput({ value: s.quote ? naira(s.quote) : "" }); petrol.addEventListener("input", () => { s.petrol = amountOf(petrol); result(); }); quote.addEventListener("input", () => { s.quote = amountOf(quote); result(); });
  const gen = h("select", { class: "input" }, [2, 4, 6, 8, 10, 12, 18, 24].map((x) => h("option", { value: x, selected: x === +s.genHours }, `${x} hours`))); gen.addEventListener("change", () => { s.genHours = +gen.value; result(); });
  const place = h("select", { class: "input" }, Object.entries(PLACES).map(([k, [t]]) => h("option", { value: k, selected: k === s.place }, t))); place.addEventListener("change", () => { s.place = place.value; result(); });
  main.replaceChildren(h("header", { class: "ev-head" }, h("h1", null, "What size do I need?"), h("p", null, "Set what you use. See the inverter, battery and panels before anybody sells you one.")),
    h("section", { class: "ev-sec" }, h("h2", null, "What you use"), h("div", { class: "pw-cols", "aria-hidden": "true" }, h("span", null, "How many"), h("span", null, "Each day"), h("span", null, "Watts")), list, h("h3", null, "Add more"), more),
    h("section", { class: "ev-sec" }, h("h2", null, "Your place"), field("Where are you?", place), h("div", { class: "ev-field" }, h("span", { class: "ev-label" }, "It should last"), choose("It should last", Object.entries(LAST).map(([k, [t]]) => [k, t]), s.last, (v) => { s.last = v; result(); })), h("div", { class: "ev-field" }, h("span", { class: "ev-label" }, "Battery"), choose("Battery", [["lithium", "Lithium, 10 years or so"], ["tubular", "Tubular, 3 to 5 years"]], s.battery, (v) => { s.battery = v; result(); })),
      h("div", { class: "ev-two" }, field("Petrol, a litre", petrol), field("Generator, each day", gen)), field("Solar quote you got", quote, "Optional. We work out how many months of petrol it equals.")), res); draw();
}
