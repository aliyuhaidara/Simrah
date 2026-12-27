// v2.96 Power Planner's arithmetic. No internet, no AI. Ratings are typical ones; the label on the appliance is always better.
// [id, name, icon, watts while running, start surge (times), share of the time it really draws power, usual hours a day]
export const THINGS = [
  ["bulb", "LED bulb", "bulb", 10, 1, 1, 6], ["fan", "Standing or ceiling fan", "refresh", 70, 1.5, 1, 10], ["phone", "Phone charging", "phone", 15, 1, 1, 3], ["laptop", "Laptop", "laptop", 65, 1, 1, 5],
  ["tv", "TV (32 to 43 inch)", "tv", 80, 1, 1, 5], ["decoder", "Decoder", "video", 25, 1, 1, 5], ["router", "Router or MiFi", "wifi", 12, 1, 1, 24], ["fridge", "Fridge", "box", 150, 4, .4, 24], ["freezer", "Deep freezer", "box", 200, 4, .45, 24],
  ["ac1", "Air conditioner, 1 hp", "wifi", 900, 3, .7, 5], ["ac1i", "Inverter AC, 1 hp", "wifi", 750, 1.2, .55, 5], ["pump", "Water pump, 1 hp", "drop", 750, 4, 1, .5], ["wash", "Washing machine", "refresh", 500, 3, .6, .5],
  ["iron", "Pressing iron", "flame", 1200, 1, .6, .25], ["blender", "Blender", "drop", 400, 2, 1, .1], ["micro", "Microwave", "flame", 1200, 1.3, 1, .25], ["pc", "Desktop computer", "laptop", 200, 1.2, 1, 6], ["printer", "Printer", "printer", 300, 1.5, .2, 1], ["clipper", "Barbing clipper", "sliders", 15, 1, 1, 8], ["dryer", "Hair dryer", "flame", 1500, 1, .8, 1], ["pos", "POS machine charging", "card", 10, 1, 1, 4],
];
export const PLACES = { south: ["Coast and South-South", 3.8], west: ["South-West and South-East", 4.2], middle: ["Middle Belt and Abuja", 4.8], north: ["Far North", 5.6] };
export const LAST = { night: ["Through the night", .6], day: ["A full day without sun", 1], two: ["Two cloudy days", 2] };
const KVA = [1, 1.5, 2.5, 3.5, 5, 7.5, 10, 15, 20, 30], LITHIUM = [1.2, 2.4, 5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100];
const up = (list, v) => list.find((x) => x >= v) ?? Math.ceil(v / 10) * 10, one = (n) => Math.round(n * 10) / 10;

/** items: [{ id, n, h, w }]; opts: { place, last, battery: "lithium" | "tubular", panel, petrol, quote } */
export function planPower(items, { place = "west", last = "night", battery = "lithium", panel = 550, petrol = 0, quote = 0, genHours = 6 } = {}) {
  const rows = items.map((it) => { const t = THINGS.find((x) => x[0] === it.id), n = Math.max(0, Math.round(+it.n || 0)), h = Math.min(24, Math.max(0, +it.h || 0)), w = Math.max(1, +it.w || t?.[3] || 100), duty = t?.[5] ?? 1; return { id: it.id, name: t?.[1] || it.name || "Other", n, h, w, load: w * n, surge: n ? w * ((t?.[4] ?? 1) - 1) : 0, wh: w * n * h * duty }; }).filter((r) => r.n && r.h);
  if (!rows.length) return null;
  const load = rows.reduce((s, r) => s + r.load, 0), surge = load + Math.max(...rows.map((r) => r.surge)), wh = rows.reduce((s, r) => s + r.wh, 0);
  // room for a quarter more than everything at once; most inverters carry twice their size for the second a motor needs to start
  const kva = up(KVA, Math.max((load * 1.25) / .8, surge / .8 / 2) / 1000), sun = PLACES[place]?.[1] || 4.2, keep = LAST[last]?.[1] || .6;
  const need = (wh * keep) / .9 / 1000; let batt, volts = kva <= 1.5 ? 12 : kva <= 3.5 ? 24 : 48;
  if (battery === "tubular") { const per = 2.64 * .5, string = volts / 12, count = Math.max(string, Math.ceil(need / per / string) * string); batt = { kind: "tubular", count, kwh: one(count * 2.64), text: `${count} × 220 Ah 12 V tubular` }; }
  else { const kwh = up(LITHIUM, need / .85); if (kwh >= 10) volts = 48; else if (kwh >= 5) volts = Math.max(24, volts); batt = { kind: "lithium", count: 1, kwh, text: `${kwh} kWh lithium (${volts} V)` }; }
  const kwp = wh / 1000 / sun / .72, panels = Math.max(1, Math.ceil((kwp * 1000) / panel)), gen = up([1.2, 2.5, 3.5, 5, 7.5, 10, 15, 20], Math.max(load, surge / 1.2) / .8 / 1000);
  // a small petrol generator burns some fuel just turning, and more with the load on it
  const hours = Math.min(24, Math.max(1, +genHours || 6)), mean = (load * .6) / 1000, litres = (.12 * gen * .8 + .36 * mean) * hours, month = petrol > 0 ? Math.round((litres * petrol * 30) / 100) * 100 : 0;
  const heavy = rows.filter((r) => ["iron", "dryer", "micro", "ac1", "pump"].includes(r.id)), top = [...rows].sort((a, b) => b.wh - a.wh);
  return { rows: top, load: Math.round(load), surge: Math.round(surge), kwh: one(wh / 1000), kva, volts, battery: batt, need: one(need), panels, panel, kwp: one((panels * panel) / 1000), sun, gen, hours, litres: one(litres), month, pays: quote > 0 && month > 0 ? Math.ceil(quote / month) : 0, heavy: heavy.map((r) => r.name) };
}
/** The same plan without the hungriest heating things, to show what using them on grid light would save. */
export const lighter = (items, opts) => planPower(items.filter((i) => !["iron", "dryer", "micro", "pump"].includes(i.id)), opts);
