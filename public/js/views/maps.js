// v2.90.4 Simrah Maps. OpenStreetMap tiles drawn here (no map library), your live position with its accuracy, place search,
// "near me" search, and turn-by-turn directions by car or on foot. Simrah chat opens it with "directions to…" or "nearest pharmacy".
// Search is Nominatim, routes are OSRM (both free, from OpenStreetMap); nothing about you is sent to Simrah's server.
import { h, icon, toast } from "../ui.js";

const T = 256, RAD = Math.PI / 180;
const wx = (lon, z) => ((lon + 180) / 360) * T * 2 ** z;
const wy = (lat, z) => { const s = Math.sin(lat * RAD); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * T * 2 ** z; };
const ilon = (x, z) => (x / (T * 2 ** z)) * 360 - 180;
const ilat = (y, z) => { const n = Math.PI - (2 * Math.PI * y) / (T * 2 ** z); return Math.atan(Math.sinh(n)) / RAD; };
const km = (m) => (m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} km` : `${Math.round(m / 10) * 10} m`);
const mins = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.max(1, Math.round(s / 60))} min`);
const dist = (a, b) => { const dLat = (b[0] - a[0]) * RAD, dLon = (b[1] - a[1]) * RAD, x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(dLon / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };
const say = (st) => {
  const m = st.maneuver || {}, name = st.name ? ` onto ${st.name}` : "", mod = m.modifier ? m.modifier.replace("sharp ", "sharp ").replace("slight ", "slight ") : "";
  switch (m.type) {
    case "depart": return `Head ${m.bearing_after != null ? ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(m.bearing_after / 45) % 8] : "off"}${st.name ? ` on ${st.name}` : ""}`;
    case "arrive": return "You have arrived";
    case "roundabout": case "rotary": return `At the roundabout, take exit ${m.exit || ""}${name}`.trim();
    case "merge": return `Merge ${mod}${name}`.trim();
    case "fork": return `Keep ${mod || "straight"} at the fork${name}`;
    case "continue": return `Continue ${mod || "straight"}${st.name ? ` on ${st.name}` : ""}`;
    case "end of road": return `At the end of the road turn ${mod}${name}`;
    default: return mod === "uturn" ? "Make a U-turn" : mod === "straight" || !mod ? `Continue straight${st.name ? ` on ${st.name}` : ""}` : `Turn ${mod}${name}`;
  }
};
const ARROW = (st) => { const m = st.maneuver || {}; return m.type === "arrive" ? "📍" : m.type === "depart" ? "🚩" : /roundabout|rotary/.test(m.type) ? "⟳" : { left: "←", "sharp left": "↰", "slight left": "↖", right: "→", "sharp right": "↱", "slight right": "↗", uturn: "↩", straight: "↑" }[m.modifier] || "↑"; };

/** The full-page Maps view. */
export async function maps({ main, setTitle, onCleanup }) {
  setTitle("Maps", "/");
  main.className = "main maps-page";
  const card = mapCard(Object.fromEntries(new URLSearchParams(location.search)));
  main.replaceChildren(card.el);
  onCleanup?.(card.destroy);
}

/** The map itself, as one element: used by the Maps page and inline in Simrah's chat. opts: { go, near, compact }. */
export function mapCard(opts = {}) {
  if (!document.getElementById("maps-style")) document.head.append(h("link", { id: "maps-style", rel: "stylesheet", href: "/css/maps.css?v=2.90.4" }));
  const q = { get: (k) => (opts[k] ? String(opts[k]) : null) };
  let c = { lat: 9.0765, lon: 7.3986, z: 6 }; // Abuja until the phone says where you are
  let me = null, acc = 0, dest = null, route = null, mode = "driving", pins = [], watch = null, followMe = true, stepAt = -1;
  const tiles = new Map();
  const layer = h("div", { class: "mp-tiles" }), svgNS = "http://www.w3.org/2000/svg", svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "mp-svg");
  const view = h("div", { class: "mp-view", tabindex: 0, "aria-label": "Map" }, layer, svg);
  const input = h("input", { class: "input", type: "search", placeholder: "Search a place or address", "aria-label": "Search a place", enterkeyhint: "search", value: q.get("go") || q.get("near") || "" });
  const panel = h("div", { class: "mp-panel" });
  const status = h("div", { class: "mp-status", role: "status" });

  const size = () => ({ W: view.clientWidth || 360, H: view.clientHeight || 480 });
  const pt = (lat, lon) => { const { W, H } = size(); return [wx(lon, c.z) - wx(c.lon, c.z) + W / 2, wy(lat, c.z) - wy(c.lat, c.z) + H / 2]; };
  function draw() {
    const { W, H } = size(), tz = Math.max(2, Math.min(18, Math.floor(c.z))), s = 2 ** (c.z - tz), cx = wx(c.lon, tz) , cy = wy(c.lat, tz), n = 2 ** tz, want = new Set();
    const x0 = Math.floor((cx - W / 2 / s) / T), x1 = Math.floor((cx + W / 2 / s) / T), y0 = Math.max(0, Math.floor((cy - H / 2 / s) / T)), y1 = Math.min(n - 1, Math.floor((cy + H / 2 / s) / T));
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const key = `${tz}/${((x % n) + n) % n}/${y}/${x}`; want.add(key);
      let im = tiles.get(key);
      if (!im) { im = new Image(); im.className = "mp-tile"; im.alt = ""; im.draggable = false; im.decoding = "async"; im.src = `https://tile.openstreetmap.org/${tz}/${((x % n) + n) % n}/${y}.png`; tiles.set(key, im); layer.append(im); }
      im.style.cssText = `width:${T * s + 0.5}px;height:${T * s + 0.5}px;transform:translate(${(x * T - cx) * s + W / 2}px,${(y * T - cy) * s + H / 2}px)`;
    }
    for (const [k, im] of tiles) if (!want.has(k)) { im.remove(); tiles.delete(k); }
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.replaceChildren();
    const mk = (tag, a) => { const e = document.createElementNS(svgNS, tag); for (const k in a) e.setAttribute(k, a[k]); svg.append(e); return e; };
    if (route) { const pts = route.coords, step = Math.ceil(pts.length / 1500); const d = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((p, i) => { const [x, y] = pt(p[0], p[1]); return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; }).join(""); mk("path", { d, class: "mp-route-bg" }); mk("path", { d, class: "mp-route" }); }
    if (me) { const [x, y] = pt(me[0], me[1]), r = Math.max(8, acc / (156543 * Math.cos(me[0] * RAD) / 2 ** c.z)); mk("circle", { cx: x, cy: y, r: Math.min(r, 300), class: "mp-acc" }); mk("circle", { cx: x, cy: y, r: 8, class: "mp-me" }); }
    for (const p of pins) { const [x, y] = pt(p.lat, p.lon); const g = mk("g", { transform: `translate(${x} ${y})`, class: "mp-pin", "data-i": pins.indexOf(p) }); g.innerHTML = '<path d="M0 0C-9-12-12-18-12-24a12 12 0 0 1 24 0C12-18 9-12 0 0z"/><circle cy="-24" r="4.5"/>'; }
    if (dest) { const [x, y] = pt(dest.lat, dest.lon); const g = mk("g", { transform: `translate(${x} ${y})`, class: "mp-pin dest" }); g.innerHTML = '<path d="M0 0C-9-12-12-18-12-24a12 12 0 0 1 24 0C12-18 9-12 0 0z"/><circle cy="-24" r="4.5"/>'; }
  }
  const redraw = () => requestAnimationFrame(draw);
  const moveBy = (dx, dy) => { c.lon = ilon(wx(c.lon, c.z) - dx, c.z); c.lat = Math.max(-85, Math.min(85, ilat(wy(c.lat, c.z) - dy, c.z))); };
  const zoomAt = (nz, px, py) => { nz = Math.max(2, Math.min(19, nz)); const { W, H } = size(), ox = px - W / 2, oy = py - H / 2, lat = ilat(wy(c.lat, c.z) + oy, c.z), lon = ilon(wx(c.lon, c.z) + ox, c.z); c.z = nz; c.lon = ilon(wx(lon, nz) - ox, nz); c.lat = ilat(wy(lat, nz) - oy, nz); };
  // gestures: one finger pans, two pinch, wheel zooms, double-tap zooms in
  const ptr = new Map(); let last = 0, pinch0 = 0, moved = 0;
  view.addEventListener("pointerdown", (e) => { view.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; followMe = false; if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  view.addEventListener("pointermove", (e) => {
    const p = ptr.get(e.pointerId); if (!p) return;
    const rect = view.getBoundingClientRect();
    if (ptr.size === 1) { const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); moveBy(dx, dy); }
    else if (ptr.size === 2) { ptr.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch0) { zoomAt(c.z + Math.log2(d / pinch0), (a[0] + b[0]) / 2 - rect.left, (a[1] + b[1]) / 2 - rect.top); moved += 9; } pinch0 = d; }
    ptr.set(e.pointerId, [e.clientX, e.clientY]); redraw();
  });
  const up = (e) => {
    const was = ptr.has(e.pointerId); ptr.delete(e.pointerId); pinch0 = 0;
    if (!was || moved > 8 || e.type === "pointercancel") return;
    const rect = view.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top, pin = e.target.closest?.(".mp-pin:not(.dest)");
    if (pin) { choose(pins[Number(pin.dataset.i)]); return; }
    if (Date.now() - last < 320) { zoomAt(c.z + 1, x, y); redraw(); } else setDest({ lat: ilat(wy(c.lat, c.z) + (y - size().H / 2), c.z), lon: ilon(wx(c.lon, c.z) + (x - size().W / 2), c.z), name: "Dropped pin" }, false);
    last = Date.now();
  };
  view.addEventListener("pointerup", up); view.addEventListener("pointercancel", up);
  view.addEventListener("wheel", (e) => { e.preventDefault(); const r = view.getBoundingClientRect(); zoomAt(c.z - Math.sign(e.deltaY) * 0.5, e.clientX - r.left, e.clientY - r.top); redraw(); }, { passive: false });
  new ResizeObserver(redraw).observe(view);

  // ---- where you are
  function locate(fly = true) {
    if (!navigator.geolocation) { toast("This phone can't tell where you are."); return; }
    followMe = fly;
    if (watch != null) { if (me && fly) { c.lat = me[0]; c.lon = me[1]; c.z = Math.max(c.z, 15); redraw(); } return; }
    status.textContent = "Finding you…";
    watch = navigator.geolocation.watchPosition((p) => {
      me = [p.coords.latitude, p.coords.longitude]; acc = p.coords.accuracy || 0; status.textContent = acc ? `Your position is accurate to about ${Math.round(acc)} m.` : "";
      if (followMe) { c.lat = me[0]; c.lon = me[1]; c.z = Math.max(c.z, 15); }
      if (route) progress();
      redraw(); if (q.get("near") && !pins.length && !seenNear) { seenNear = true; search(q.get("near"), true); } if (q.get("go") && !dest && !seenGo) { seenGo = true; search(q.get("go"), false); }
    }, (e) => { status.textContent = e.code === 1 ? "Allow location in your browser settings so Simrah can show where you are." : "Couldn't get your position. Check that location is on."; if (q.get("go") && !seenGo) { seenGo = true; search(q.get("go"), false); } },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  }
  let seenNear = false, seenGo = false;

  // ---- search, nearby, directions
  async function search(text, nearby) {
    text = String(text || "").trim(); if (!text) return;
    status.textContent = "Searching…"; pins = [];
    try {
      const b = (lat, lon, d) => `${lon - d},${lat + d},${lon + d},${lat - d}`, at = me || [c.lat, c.lon];
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=${nearby ? 12 : 6}&addressdetails=0&q=${encodeURIComponent(text)}${nearby || me ? `&viewbox=${b(at[0], at[1], nearby ? 0.08 : 1.5)}${nearby ? "&bounded=1" : ""}` : ""}${/nigeria/i.test(text) ? "" : ""}`;
      const r = await fetch(url, { headers: { accept: "application/json" } });
      let list = (await r.json()).map((x) => ({ lat: +x.lat, lon: +x.lon, name: x.name || String(x.display_name).split(",")[0], addr: String(x.display_name || "") }));
      if (me) list.sort((a, b2) => dist(me, [a.lat, a.lon]) - dist(me, [b2.lat, b2.lon]));
      pins = list; status.textContent = list.length ? "" : "I couldn't find that. Try the town or street name too.";
      if (!list.length) { panel.replaceChildren(); return redraw(); }
      if (!nearby && list.length === 1) return choose(list[0]);
      fit(list.map((p) => [p.lat, p.lon]).concat(me ? [me] : []));
      showList(list); redraw();
    } catch { status.textContent = "Search needs a connection."; }
  }
  function fit(points) {
    const { W, H } = size(); if (!points.length) return;
    const la = points.map((p) => p[0]), lo = points.map((p) => p[1]), a = [Math.min(...la), Math.min(...lo)], b2 = [Math.max(...la), Math.max(...lo)];
    c.lat = (a[0] + b2[0]) / 2; c.lon = (a[1] + b2[1]) / 2;
    for (let z = 18; z >= 3; z--) { if (Math.abs(wx(b2[1], z) - wx(a[1], z)) < W * 0.8 && Math.abs(wy(a[0], z) - wy(b2[0], z)) < H * 0.55) { c.z = z; return; } }
    c.z = 3;
  }
  function showList(list) {
    panel.replaceChildren(h("ul", { class: "mp-list" }, ...list.map((p) => h("li", null, h("button", { type: "button", onclick: () => choose(p) }, h("b", null, p.name), h("small", null, me ? `${km(dist(me, [p.lat, p.lon]))} · ${p.addr.split(",").slice(1, 3).join(",").trim()}` : p.addr.split(",").slice(1, 3).join(",").trim()))))));
  }
  function choose(p) { pins = []; setDest(p, true); }
  function setDest(p, go) {
    dest = p; route = null; stepAt = -1; followMe = false; c.lat = p.lat; c.lon = p.lon; c.z = Math.max(c.z, 14);
    panel.replaceChildren(h("div", { class: "mp-dest" }, h("b", null, p.name || "Destination"), h("small", null, p.addr || `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`),
      h("div", { class: "mp-actions" }, h("button", { type: "button", class: "btn primary", onclick: () => directions() }, icon("map"), "Directions"), h("button", { type: "button", class: "btn", onclick: () => { dest = null; panel.replaceChildren(); redraw(); } }, "Clear"))));
    redraw(); if (go) directions();
  }
  async function directions() {
    if (!dest) return;
    if (!me) { status.textContent = "Waiting for your position…"; locate(false); await new Promise((r) => { const t = setInterval(() => { if (me) { clearInterval(t); r(); } }, 400); setTimeout(() => { clearInterval(t); r(); }, 12000); }); }
    if (!me) { status.textContent = "I need your position to give directions. Turn location on."; return; }
    status.textContent = "Finding the best route…";
    try {
      const base = mode === "walking" ? "https://routing.openstreetmap.de/routed-foot/route/v1/driving" : "https://router.project-osrm.org/route/v1/driving";
      const r = await fetch(`${base}/${me[1]},${me[0]};${dest.lon},${dest.lat}?overview=full&geometries=geojson&steps=true`), j = await r.json(), rt = j.routes?.[0];
      if (!rt) { status.textContent = "I couldn't find a road route between those places."; return; }
      const steps = rt.legs.flatMap((l) => l.steps).filter((s) => s.distance > 0 || s.maneuver?.type === "arrive");
      route = { coords: rt.geometry.coordinates.map(([lo, la]) => [la, lo]), steps, distance: rt.distance, duration: mode === "walking" ? rt.distance / 1.35 : rt.duration };
      status.textContent = ""; fit(route.coords.filter((_, i) => i % 5 === 0)); drawRoute(); redraw();
    } catch { status.textContent = "Directions need a connection."; }
  }
  function drawRoute() {
    const ext = `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lon}&travelmode=${mode === "walking" ? "walking" : "driving"}`, apple = `https://maps.apple.com/?daddr=${dest.lat},${dest.lon}&dirflg=${mode === "walking" ? "w" : "d"}`;
    panel.replaceChildren(h("div", { class: "mp-dest" }, h("b", null, `${mins(route.duration)} · ${km(route.distance)}`), h("small", null, `to ${dest.name || "your destination"}`),
      h("div", { class: "mp-actions" }, h("button", { type: "button", class: `btn${mode === "driving" ? " primary" : ""}`, onclick: () => { mode = "driving"; directions(); } }, "🚗 Drive"), h("button", { type: "button", class: `btn${mode === "walking" ? " primary" : ""}`, onclick: () => { mode = "walking"; directions(); } }, "🚶 Walk"),
        h("button", { type: "button", class: "btn", onclick: () => { followMe = true; if (me) { c.lat = me[0]; c.lon = me[1]; c.z = 17; redraw(); } } }, "Follow me")),
      h("div", { class: "mp-now", id: "mp-now" }), h("ol", { class: "mp-steps" }, ...route.steps.map((s, i) => h("li", { "data-i": i }, h("span", { class: "mp-ar" }, ARROW(s)), h("span", { class: "grow" }, say(s)), h("small", null, s.distance ? km(s.distance) : "")))),
      h("div", { class: "mp-ext" }, h("a", { href: ext, target: "_blank", rel: "noopener" }, "Open in Google Maps"), h("a", { href: apple, target: "_blank", rel: "noopener" }, "Open in Apple Maps"))));
    progress();
  }
  // "next turn in 300 m" from the live position
  function progress() {
    if (!route || !me) return; const now = panel.querySelector("#mp-now"); if (!now) return;
    let best = 0, bd = Infinity; route.steps.forEach((s, i) => { const m = s.maneuver?.location; if (!m) return; const d = dist(me, [m[1], m[0]]); if (i >= Math.max(0, stepAt) && d < bd) { bd = d; best = i; } });
    const nextIdx = Math.min(route.steps.length - 1, bd < 25 ? best + 1 : best), st = route.steps[nextIdx], loc = st.maneuver?.location, d = loc ? dist(me, [loc[1], loc[0]]) : 0; stepAt = nextIdx;
    now.textContent = st.maneuver?.type === "arrive" && d < 40 ? "You have arrived" : `In ${km(d)}: ${say(st)}`;
    panel.querySelectorAll(".mp-steps li").forEach((li) => li.classList.toggle("on", Number(li.dataset.i) === nextIdx));
    if (navigator.vibrate && navigator.userActivation?.hasBeenActive && bd < 25 && stepAt !== best) navigator.vibrate(120);
  }

  const form = h("form", { class: "mp-search", onsubmit: (e) => { e.preventDefault(); input.blur(); search(input.value, false); } }, input, h("button", { class: "btn primary", type: "submit", "aria-label": "Search" }, icon("search")));
  const chips = h("div", { class: "mp-chips" }, ...[["Pharmacy", "pharmacy"], ["Hospital", "hospital"], ["Fuel", "petrol station"], ["ATM", "atm"], ["Food", "restaurant"], ["Mosque", "mosque"], ["Market", "market"]].map(([l, t]) => h("button", { type: "button", class: "mp-chip", onclick: () => { input.value = t; search(t, true); } }, l)));
  const ctl = h("div", { class: "mp-zoom" }, h("button", { type: "button", "aria-label": "Zoom in", onclick: () => { const { W, H } = size(); zoomAt(c.z + 1, W / 2, H / 2); redraw(); } }, "+"), h("button", { type: "button", "aria-label": "Zoom out", onclick: () => { const { W, H } = size(); zoomAt(c.z - 1, W / 2, H / 2); redraw(); } }, "−"), h("button", { type: "button", "aria-label": "My location", class: "loc", onclick: () => locate(true) }, icon("map")));
  const root = h("div", { class: `mp${opts.compact ? " compact" : ""}` }, form, chips, h("div", { class: "mp-stage" }, view, ctl, h("small", { class: "mp-credit" }, "© OpenStreetMap contributors")), status, panel);
  locate(true);
  if (q.get("go") && !me) setTimeout(() => { if (!seenGo) { seenGo = true; search(q.get("go"), false); } }, 6000);
  return { el: root, destroy: () => { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; } };
}
