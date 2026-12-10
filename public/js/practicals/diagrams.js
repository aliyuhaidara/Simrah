// Setup illustrations for the practical labs: one small SVG per diagram id used in the catalogue (labs-*.js).
// Everything is drawn with a tiny kit so the whole set shares one visual language (see css/practicals.css, .lab-d-*).
// No data, no state: DOM-only helpers, imported by the hub.

const NS = "http://www.w3.org/2000/svg";
const node = (tag, attrs = {}, text = "") => {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  if (text) el.textContent = text;
  return el;
};

/** A drawing kit bound to one <svg>. Colours come from CSS classes, so light and dark themes both work. */
function kit(svg) {
  const add = (tag, attrs, cls, text) => {
    const el = node(tag, { ...attrs, class: String(cls).split(" ").map((c) => `lab-d-${c}`).join(" ") }, text);
    svg.append(el);
    return el;
  };
  const k = {
    line: (x1, y1, x2, y2, c = "line") => add("line", { x1, y1, x2, y2 }, c),
    rect: (x, y, w, h, c = "glass", r = 4) => add("rect", { x, y, width: w, height: h, rx: r }, c),
    circle: (cx, cy, r, c = "glass") => add("circle", { cx, cy, r }, c),
    ellipse: (cx, cy, rx, ry, c = "glass") => add("ellipse", { cx, cy, rx, ry }, c),
    path: (d, c = "glass") => add("path", { d }, c),
    poly: (pts, c = "glass") => add("polygon", { points: pts.map((p) => p.join(",")).join(" ") }, c),
    text: (x, y, s, anchor = "middle", c = "label") => add("text", { x, y, "text-anchor": anchor }, c, s),
    polyline: (pts, c = "line") => add("polyline", { points: pts.map((p) => p.join(",")).join(" ") }, c),
  };
  return k;
}

// ---------- shared parts ----------
const beaker = (k, x, y, w, h, level = 0.55, liquid = "liquid") => {
  if (level) k.rect(x, y + h * (1 - level), w, h * level, liquid, 0);
  k.path(`M${x} ${y} L${x} ${y + h} L${x + w} ${y + h} L${x + w} ${y}`, "vessel");
};
const tube = (k, cx, top, h, level = 0.5, liquid = "liquid") => {
  const yl = top + h * (1 - level);
  if (level) k.path(`M${cx - 8} ${yl} L${cx - 8} ${top + h - 8} A8 8 0 0 0 ${cx + 8} ${top + h - 8} L${cx + 8} ${yl} Z`, liquid);
  k.path(`M${cx - 8} ${top} L${cx - 8} ${top + h - 8} A8 8 0 0 0 ${cx + 8} ${top + h - 8} L${cx + 8} ${top}`, "vessel");
};
const flask = (k, cx, top, w, h, level = 0.4, liquid = "liquid") => {
  const sh = top + h * 0.42, half = w / 2;
  if (level) {
    const yl = top + h * (1 - level), t = Math.max(0, (yl - sh) / (top + h - sh)), hw = 10 + (half - 10) * t;
    k.poly([[cx - hw, yl], [cx - half, top + h], [cx + half, top + h], [cx + hw, yl]], liquid);
  }
  k.path(`M${cx - 10} ${top} L${cx - 10} ${sh} L${cx - half} ${top + h} L${cx + half} ${top + h} L${cx + 10} ${sh} L${cx + 10} ${top}`, "vessel");
};
const meter = (k, cx, cy, letter, r = 15) => { k.circle(cx, cy, r, "glass"); k.text(cx, cy + 4.5, letter, "middle", "label bold"); };
const cell = (k, x, y) => { k.rect(x - 14, y - 9, 28, 18, "mask", 0); k.line(x - 12, y - 4, x + 12, y - 4, "bold"); k.line(x - 7, y + 5, x + 7, y + 5, "bold"); };
const stand = (k, x, base, top, arm) => { k.line(x - 22, base, x + 22, base, "bold"); k.line(x, base, x, top, "bold"); if (arm) k.line(x, top, x + arm, top, "bold"); };
const arrow = (k, x1, y1, x2, y2, c = "dash") => {
  k.line(x1, y1, x2, y2, c);
  const a = Math.atan2(y2 - y1, x2 - x1), s = 6;
  k.poly([[x2, y2], [x2 - s * Math.cos(a - 0.45), y2 - s * Math.sin(a - 0.45)], [x2 - s * Math.cos(a + 0.45), y2 - s * Math.sin(a + 0.45)]], "solid");
};
const ticks = (k, x, y, n, gap, long = 10, short = 6, vertical = false) => {
  for (let i = 0; i <= n; i++) {
    const len = i % 5 === 0 ? long : short, p = (vertical ? y : x) + i * gap;
    vertical ? k.line(x, p, x + len, p, "thin") : k.line(p, y, p, y + len, "thin");
  }
};
const stopwatch = (k, cx, cy, r = 24, label = "stopwatch") => {
  k.rect(cx - 4, cy - r - 9, 8, 7, "solid", 2); k.circle(cx, cy, r, "glass"); k.line(cx, cy, cx + r * 0.5, cy - r * 0.55, "bold"); k.circle(cx, cy, 2.5, "solid");
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; k.line(cx + (r - 5) * Math.sin(a), cy - (r - 5) * Math.cos(a), cx + (r - 2) * Math.sin(a), cy - (r - 2) * Math.cos(a), "thin"); }
  if (label) k.text(cx, cy + r + 15, label);
};
const bars = (k, x, y, heights, gap = 26, w = 16, base = 140) => heights.forEach((v, i) => k.rect(x + i * gap, base - v, w, v, i % 2 ? "fill" : "solid", 2));
const grid = (k, x, y, cols, rows, cw, ch, cls = "glass") => { for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) k.rect(x + c * cw, y + r * ch, cw, ch, cls, 0); };
const person = (k, x, base, h) => { k.circle(x, base - h + 7, 7, "glass"); k.line(x, base - h + 14, x, base - 16, "bold"); k.line(x, base - 16, x - 8, base, "bold"); k.line(x, base - 16, x + 8, base, "bold"); k.line(x, base - h + 22, x - 9, base - 28, "bold"); k.line(x, base - h + 22, x + 9, base - 28, "bold"); };

// ---------- one drawing per diagram id ----------
const DRAW = {
  // ===== Physics =====
  pendulum: (k) => {
    stand(k, 60, 152, 22, 140); k.line(200, 22, 200, 112, "line"); k.line(200, 22, 245, 108, "dash"); k.circle(200, 125, 13, "solid"); k.circle(246, 118, 13, "dash");
    k.line(160, 22, 160, 125, "thin"); k.line(155, 22, 165, 22, "thin"); k.line(155, 125, 165, 125, "thin"); k.text(148, 78, "L", "end");
    k.text(200, 156, "bob"); k.text(100, 14, "clamp", "middle"); stopwatch(k, 340, 82, 26);
  },
  circuit: (k) => {
    k.polyline([[70, 40], [150, 40]]); k.line(180, 40, 350, 40); k.line(350, 40, 350, 140); k.line(350, 140, 70, 140); k.line(70, 140, 70, 40);
    meter(k, 165, 40, "A"); cell(k, 70, 90); k.rect(338, 68, 24, 46, "glass", 3);
    k.polyline([[350, 68], [392, 68], [392, 74]]); k.polyline([[350, 114], [392, 114], [392, 106]]); meter(k, 392, 90, "V", 15);
    k.line(190, 140, 205, 128, "bold"); k.circle(190, 140, 3, "solid"); k.circle(230, 140, 3, "solid");
    k.text(165, 20, "ammeter"); k.text(46, 126, "cell", "middle"); k.text(214, 160, "switch"); k.text(316, 92, "R", "end"); k.text(392, 130, "voltmeter");
  },
  bridge: (k) => {
    k.polyline([[40, 60], [70, 60]]); k.rect(70, 48, 72, 24, "glass", 3); k.line(142, 60, 280, 60); k.rect(280, 48, 72, 24, "glass", 3); k.line(352, 60, 380, 60);
    k.line(40, 60, 40, 118); k.line(380, 60, 380, 118); k.line(40, 118, 380, 118, "bold-wire");
    k.line(211, 60, 211, 77); meter(k, 211, 92, "G", 13); k.line(211, 105, 211, 116); k.poly([[205, 128], [217, 128], [211, 117]], "solid");
    k.line(40, 118, 40, 150); k.line(40, 150, 190, 150); cell(k, 205, 150); k.line(220, 150, 380, 150); k.line(380, 150, 380, 118);
    k.text(106, 44, "R (known)"); k.text(316, 44, "X (unknown)"); k.text(126, 112, "l", "middle", "label bold"); k.text(296, 112, "100 − l", "middle", "label bold"); k.text(211, 142, "jockey", "middle", "label small"); k.text(262, 94, "G");
  },
  density: (k) => {
    k.rect(66, 28, 52, 124, "plain", 6); k.rect(67, 84, 50, 67, "liquid", 0); k.path("M66 28 L66 150 L118 150 L118 28", "vessel");
    k.line(66, 84, 118, 84, "dash"); k.line(66, 62, 118, 62, "dash"); k.circle(92, 126, 12, "solid"); ticks(k, 66, 40, 11, 10, 10, 6, true);
    k.text(134, 88, "initial", "start"); k.text(134, 66, "final", "start"); k.text(92, 18, "measuring cylinder");
    k.rect(256, 30, 80, 28, "glass", 6); k.text(296, 49, "54.0 g", "middle", "label bold");
    k.line(296, 58, 296, 74, "bold"); k.line(256, 98, 336, 98, "bold"); k.line(296, 98, 296, 138, "bold"); k.rect(256, 138, 80, 10, "solid", 3); k.circle(296, 86, 11, "solid");
    k.text(296, 164, "balance: mass");
  },
  lens: (k) => {
    k.line(30, 95, 395, 95, "dash"); k.path("M190 40 Q166 95 190 150 Q214 95 190 40 Z", "glass"); k.line(60, 95, 60, 55, "bold"); k.poly([[60, 52], [55, 62], [65, 62]], "solid");
    k.line(60, 55, 190, 55); k.line(190, 55, 320, 135); k.line(60, 55, 320, 135); k.line(320, 50, 320, 150, "bold"); k.line(320, 95, 320, 135, "bold"); k.poly([[320, 138], [315, 128], [325, 128]], "solid");
    k.circle(125, 95, 2.5, "solid"); k.circle(255, 95, 2.5, "solid"); k.text(125, 112, "F"); k.text(255, 112, "F"); k.text(60, 154, "object"); k.text(190, 32, "convex lens"); k.text(335, 154, "screen"); k.text(125, 168, "u →", "middle", "label small"); k.text(255, 168, "v →", "middle", "label small");
  },
  spring: (k) => {
    stand(k, 50, 152, 20, 110); const pts = [[160, 20]]; for (let i = 0; i < 9; i++) pts.push([i % 2 ? 148 : 172, 28 + i * 8]); pts.push([160, 100]);
    k.polyline(pts, "bold"); k.line(160, 100, 160, 112); k.rect(140, 112, 40, 12, "solid", 2); k.rect(144, 124, 32, 12, "solid", 2); k.rect(148, 136, 24, 12, "solid", 2);
    k.rect(236, 24, 28, 128, "glass", 2); ticks(k, 236, 30, 22, 5.5, 12, 7, true); k.line(180, 112, 236, 112, "dash"); k.poly([[236, 112], [247, 107], [247, 117]], "solid");
    k.text(160, 14, "spring"); k.text(110, 148, "masses", "end"); k.text(250, 166, "ruler + pointer");
  },
  vernier: (k) => {
    k.rect(40, 40, 340, 26, "glass", 2); ticks(k, 40, 40, 33, 10, 12, 8); k.rect(40, 66, 12, 62, "solid", 2); k.rect(160, 66, 150, 24, "fill", 2); ticks(k, 160, 80, 10, 9, 10, 7);
    k.rect(160, 90, 12, 38, "solid", 2); k.rect(52, 98, 108, 30, "plain", 0); k.rect(52, 98, 108, 30, "solid", 3);
    k.text(210, 28, "main scale"); k.text(300, 108, "vernier scale", "start"); k.text(106, 118, "object", "middle", "label inverse"); k.text(46, 148, "fixed jaw"); k.text(172, 148, "sliding jaw", "start");
  },
  // ===== Chemistry =====
  titration: (k) => {
    k.line(70, 150, 70, 20, "bold"); k.line(40, 150, 100, 150, "bold"); k.line(70, 38, 186, 38, "bold");
    k.rect(188, 14, 14, 90, "glass", 0); k.rect(189, 44, 12, 59, "liquid", 0); ticks(k, 202, 20, 16, 5, 6, 4, true); k.line(195, 104, 195, 116); k.line(188, 108, 202, 108, "bold-wire"); k.circle(195, 120, 2.5, "solid");
    flask(k, 195, 126, 76, 38, 0.45); k.rect(150, 164, 90, 5, "plain", 1); k.rect(150, 164, 90, 5, "glass", 1);
    k.text(250, 54, "burette", "start"); k.text(250, 108, "tap", "start"); k.text(250, 152, "conical flask", "start"); k.text(150, 168, "white tile", "end", "label small");
  },
  rate: (k) => {
    flask(k, 100, 62, 84, 90, 0.42); k.circle(92, 138, 3, "solid"); k.rect(88, 52, 24, 12, "solid", 2);
    k.polyline([[100, 56], [100, 34], [200, 34], [200, 98], [214, 98]]);
    k.rect(214, 84, 112, 28, "glass", 6); [238, 262, 286, 310].forEach((x) => k.line(x, 86, x, 94, "thin")); k.rect(214, 85, 40, 26, "liquid", 0); k.line(326, 98, 368, 98, "bold"); k.rect(368, 88, 6, 20, "solid", 2);
    stopwatch(k, 340, 140, 17, ""); k.text(100, 168, "flask + acid + Mg"); k.text(270, 74, "gas syringe"); k.text(300, 148, "time", "end", "label small");
  },
  electrolysis: (k) => {
    beaker(k, 110, 70, 200, 80, 0.7); k.rect(150, 40, 14, 86, "solid", 2); k.rect(256, 40, 14, 86, "fill", 2); k.rect(256, 96, 14, 30, "warm", 2);
    k.polyline([[157, 40], [157, 20], [190, 20]]); k.polyline([[263, 40], [263, 20], [230, 20]]); cell(k, 210, 20); k.line(204, 14, 216, 14, "thin");
    k.text(157, 148, "anode (+)", "middle", "label small"); k.text(263, 148, "cathode (−)", "middle", "label small"); k.text(210, 106, "CuSO₄(aq)"); k.text(300, 108, "Cu coating", "start", "label small");
  },
  gas: (k) => {
    flask(k, 80, 72, 80, 80, 0.4); k.rect(68, 62, 24, 12, "solid", 2); k.polyline([[80, 66], [80, 40], [250, 40], [250, 110]]);
    k.rect(190, 126, 170, 30, "plain", 0); k.rect(190, 138, 170, 18, "liquid", 0); k.path("M190 126 L190 156 L360 156 L360 126", "vessel");
    k.path("M225 66 L225 138 L285 138 L285 66 Q255 56 225 66 Z", "glass"); k.circle(250, 100, 2, "dash"); k.circle(262, 90, 2, "dash"); k.circle(244, 82, 2, "dash");
    k.text(80, 168, "reagents"); k.text(255, 54, "gas jar over water", "middle", "label small"); k.text(340, 118, "delivery tube", "end", "label small"); k.text(275, 168, "trough", "middle", "label small");
  },
  tubes: (k) => {
    k.rect(70, 112, 280, 10, "solid", 3); [120, 210, 300].forEach((x, i) => { tube(k, x, 38, 92, 0.5, ["liquid", "warm", "fill"][i]); k.text(x, 28, ["Tube A", "Tube B", "Tube C"][i]); });
    k.text(210, 144, "sample + reagent: record colour, precipitate or gas"); k.text(210, 162, "(add reagents dropwise)", "middle", "label small");
  },
  filter: (k) => {
    k.line(60, 152, 360, 152, "bold"); k.line(110, 152, 110, 30, "bold"); k.line(110, 44, 190, 44, "bold");
    beaker(k, 170, 98, 90, 54, 0.3); k.poly([[168, 40], [262, 40], [235, 86], [195, 86]], "glass"); k.line(215, 86, 215, 100, "bold"); k.poly([[175, 42], [255, 42], [218, 82]], "fill");
    k.circle(205, 54, 3, "solid"); k.circle(226, 58, 3, "solid"); k.circle(214, 68, 3, "solid"); k.circle(215, 104, 1.8, "dash");
    k.text(300, 52, "filter paper + funnel", "start", "label small"); k.text(300, 64, "residue stays here", "start", "label small"); k.text(300, 130, "filtrate", "start"); k.text(215, 168, "beaker");
  },
  // ===== Biology =====
  microscope: (k) => {
    k.rect(140, 148, 140, 12, "solid", 4); k.path("M250 148 C300 140 304 70 262 40", "bold"); k.line(262, 40, 210, 24, "bold");
    k.poly([[196, 20], [222, 14], [226, 28], [200, 34]], "glass"); k.rect(188, 38, 22, 44, "glass", 2); k.rect(192, 82, 14, 12, "solid", 2);
    k.rect(150, 108, 100, 6, "solid", 2); k.rect(176, 103, 52, 5, "fill", 1); k.circle(200, 136, 9, "glass"); k.line(200, 114, 200, 127, "thin");
    k.text(150, 20, "eyepiece", "end"); k.text(176, 62, "tube", "end", "label small"); k.text(172, 92, "objective", "end"); k.text(142, 114, "stage + slide", "end"); k.text(200, 168, "mirror / lamp", "middle", "label small");
  },
  potato: (k) => {
    [105, 210, 315].forEach((x, i) => { beaker(k, x - 34, 50, 68, 90, [0.6, 0.6, 0.6][i], ["liquid", "fill", "warm"][i]); k.rect(x - 8, 72 + (i === 2 ? 14 : 0), 16, 52 - (i === 2 ? 14 : 0), i === 0 ? "solid" : "plain", 6); if (i) k.rect(x - 8, 72 + (i === 2 ? 14 : 0), 16, 52 - (i === 2 ? 14 : 0), "solid", 6); k.text(x, 38, ["dilute", "isotonic", "concentrated"][i]); });
    k.text(210, 160, "equal potato cylinders · same time · blot · reweigh");
  },
  potometer: (k) => {
    beaker(k, 40, 100, 80, 52, 0.5); k.line(80, 30, 80, 110, "bold"); k.path("M80 60 C60 52 54 38 56 28 C72 30 80 42 80 60 M80 50 C96 40 108 40 118 44 C110 58 96 62 80 62", "fill");
    k.polyline([[80, 110], [80, 132], [140, 132]], "line"); k.rect(140, 125, 200, 14, "glass", 7); ticks(k, 150, 139, 18, 10, 8, 5); k.circle(246, 132, 5, "plain"); k.text(246, 118, "air bubble", "middle", "label small");
    k.rect(340, 106, 28, 54, "liquid", 4); k.line(340, 132, 354, 132, "line"); k.text(80, 20, "leafy shoot"); k.text(354, 100, "reservoir"); k.text(240, 162, "bubble moves as water is lost");
  },
  leaf: (k) => {
    beaker(k, 40, 70, 110, 82, 0.55); tube(k, 95, 36, 84, 0.55, "warm"); k.path("M95 100 C80 92 80 80 95 74 C108 80 108 92 95 100 Z", "fill"); k.text(95, 24, "ethanol + leaf"); k.text(95, 166, "hot-water bath");
    k.rect(220, 120, 140, 8, "solid", 2); k.rect(220, 120, 140, 8, "plain", 2); k.path("M250 118 C250 78 300 56 340 62 C336 100 296 122 250 118 Z", "fill"); k.line(254, 114, 330, 68, "thin"); k.circle(300, 88, 6, "solid");
    k.text(290, 152, "white tile · add iodine drop"); k.text(290, 44, "blue-black = starch", "middle", "label small");
  },
  // ===== Basic science / technology =====
  beaker: (k) => {
    [90, 210, 330].forEach((x, i) => { beaker(k, x - 36, 56, 72, 84, 0.65, "warm"); if (i) k.rect(x - 40, 64, 80, 76, i === 1 ? "hatch" : "foil", 4); k.line(x + 10, 38, x + 10, 118, "bold"); k.circle(x + 10, 120, 4, "solid"); k.text(x, 160, ["control", "cotton wool", "foil"][i]); });
    k.text(210, 22, "equal volume of hot water · same start temperature");
  },
  bulb: (k) => {
    k.line(66, 42, 142, 42); k.line(218, 42, 355, 42); k.line(66, 42, 66, 130); k.line(66, 130, 355, 130); k.line(355, 130, 355, 42);
    k.rect(142, 30, 76, 24, "fill", 5); k.line(150, 42, 210, 42, "bold"); cell(k, 66, 86); k.circle(290, 42, 15, "glass"); k.line(280, 32, 300, 52, "thin"); k.line(300, 32, 280, 52, "thin");
    k.text(180, 22, "test material"); k.text(290, 78, "lamp"); k.text(40, 90, "cell", "end"); k.text(250, 156, "closed loop = current flows");
  },
  lever: (k) => {
    k.line(50, 100, 370, 100, "beam"); k.poly([[210, 100], [236, 148], [184, 148]], "solid"); k.line(90, 100, 90, 56); k.rect(74, 56, 32, 22, "solid", 3); k.line(330, 100, 330, 74); k.rect(318, 74, 24, 16, "solid", 3);
    k.line(90, 112, 210, 112, "thin"); k.line(210, 112, 330, 112, "thin"); k.text(150, 126, "load arm"); k.text(270, 126, "effort arm"); k.text(90, 44, "load"); k.text(330, 64, "effort"); k.text(210, 164, "pivot");
  },
  beam: (k) => {
    k.rect(70, 112, 36, 40, "solid", 2); k.rect(314, 112, 36, 40, "solid", 2); k.path("M88 108 Q210 134 332 108", "beam"); k.line(88, 108, 332, 108, "dash"); k.line(210, 121, 210, 138); k.rect(194, 138, 32, 14, "solid", 2);
    k.line(210, 112, 210, 70, "thin"); k.line(204, 70, 216, 70, "thin"); k.text(232, 94, "sag d", "start"); k.text(210, 22, "ruler supported at both ends, load at the middle"); k.text(88, 166, "support"); k.text(332, 166, "support"); k.text(210, 168, "mass", "middle", "label small");
  },
  ruler: (k) => {
    k.rect(194, 12, 32, 146, "glass", 2); ticks(k, 194, 18, 28, 5, 14, 8, true); k.rect(160, 54, 62, 10, "fill", 4); k.rect(160, 112, 62, 10, "fill", 4);
    k.line(160, 60, 194, 60, "thin"); k.text(120, 62, "start", "end", "label small"); k.text(120, 118, "catch", "end", "label small"); arrow(k, 270, 40, 270, 110, "dash"); k.text(290, 78, "distance fallen (cm)", "start", "label small"); k.text(210, 168, "hold at 0 · release without warning", "middle", "label small");
  },
  // ===== Agriculture, field and livestock =====
  seedling: (k) => {
    k.path("M130 120 L290 120 L274 156 L146 156 Z", "glass"); k.path("M134 120 Q210 108 286 120 L286 124 L134 124 Z", "warm"); k.line(210, 120, 210, 56, "bold"); k.path("M210 86 C182 82 170 62 168 48 C192 50 208 64 210 80 M210 72 C232 52 252 48 270 52 C262 76 238 88 210 90", "fill");
    k.rect(320, 30, 22, 128, "glass", 2); ticks(k, 320, 36, 22, 5.5, 12, 7, true); k.line(210, 52, 320, 52, "dash"); k.text(331, 168, "ruler"); k.text(210, 140, "soil", "middle", "label small");
  },
  seedtray: (k) => {
    k.rect(70, 70, 280, 80, "glass", 6); grid(k, 80, 80, 12, 3, 22.5, 22, "plain"); for (let r = 0; r < 3; r++) for (let c = 0; c < 12; c++) if ((r * 12 + c) % 3 !== 1) { const x = 91 + c * 22.5, y = 91 + r * 22; k.line(x, y + 5, x, y - 3, "bold"); k.circle(x - 3, y - 4, 2.5, "fill"); k.circle(x + 3, y - 4, 2.5, "fill"); }
    k.text(210, 54, "seeds sown in equal rows"); k.text(210, 168, "germination % = germinated ÷ sown × 100");
  },
  soil: (k) => {
    k.rect(100, 24, 56, 128, "plain", 6); k.rect(101, 118, 54, 33, "warm", 0); k.rect(101, 92, 54, 26, "solid", 0); k.rect(101, 72, 54, 20, "fill", 0); k.rect(101, 50, 54, 22, "liquid", 0); k.path("M100 24 L100 152 L156 152 L156 24", "vessel");
    k.text(176, 138, "sand", "start"); k.text(176, 106, "silt", "start"); k.text(176, 84, "clay", "start"); k.text(176, 62, "water", "start"); k.text(128, 16, "soil + water, shaken, left to settle", "middle", "label small");
    k.poly([[270, 40], [350, 40], [324, 86], [296, 86]], "glass"); k.circle(310, 96, 2, "dash"); k.circle(310, 112, 2, "dash"); beaker(k, 276, 120, 68, 34, 0.35); k.text(310, 30, "water retention", "middle", "label small");
  },
  field: (k) => {
    k.rect(70, 36, 250, 100, "fill", 4); for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) k.circle(94 + c * 26, 56 + r * 24, 3.5, "solid");
    k.rect(214, 72, 52, 48, "dash-box", 0); k.line(70, 150, 320, 150, "bold"); k.line(70, 144, 70, 156); k.line(320, 144, 320, 156); k.line(334, 36, 334, 136, "bold"); k.line(328, 36, 340, 36); k.line(328, 136, 340, 136);
    k.text(195, 168, "length (m)"); k.text(354, 90, "width (m)", "start"); k.text(240, 66, "quadrat", "middle", "label small");
  },
  animal: (k) => {
    k.ellipse(170, 84, 62, 32, "glass"); k.circle(102, 66, 18, "glass"); k.poly([[92, 52], [86, 34], [100, 46]], "solid"); k.poly([[110, 50], [118, 32], [118, 52]], "solid");
    [130, 150, 190, 210].forEach((x) => k.line(x, 108, x, 142, "bold")); k.path("M230 76 Q252 66 248 92", "line");
    k.rect(290, 134, 100, 12, "solid", 3); k.rect(318, 96, 46, 30, "glass", 4); k.text(341, 116, "kg", "middle", "label bold"); k.line(341, 126, 341, 134, "bold");
    k.text(341, 162, "weigh at the same time weekly", "middle", "label small"); k.text(150, 22, "check temperature, pulse and breathing", "middle", "label small"); k.text(170, 162, "livestock record", "middle", "label small");
  },
  rain: (k) => {
    k.poly([[130, 30], [230, 30], [212, 62], [148, 62]], "glass"); k.rect(148, 62, 64, 82, "glass", 2); k.rect(149, 112, 62, 32, "liquid", 0); ticks(k, 212, 66, 8, 10, 10, 6, true);
    k.line(180, 62, 180, 66); [[112, 12], [128, 6], [146, 14], [236, 10], [252, 18]].forEach(([x, y]) => k.line(x, y, x - 4, y + 12, "dash"));
    k.text(250, 50, "funnel", "start"); k.text(250, 112, "measuring scale (mm)", "start", "label small"); k.text(180, 162, "rain gauge in an open space", "middle", "label small");
    k.path("M300 150 L390 150", "bold"); k.text(345, 168, "level ground", "middle", "label small");
  },
  map: (k) => {
    k.rect(50, 20, 320, 112, "fill", 6); k.path("M80 110 Q130 70 170 92 T270 56 T340 40", "line"); k.circle(80, 110, 5, "solid"); k.circle(340, 40, 5, "solid"); k.polyline([[80, 110], [340, 40]], "dash");
    k.text(80, 128, "A"); k.text(344, 34, "B", "start"); k.rect(110, 28, 36, 22, "plain", 3); k.path("M240 114 Q262 100 290 108 Q310 114 330 100", "water");
    k.line(60, 152, 200, 152, "bold"); ticks(k, 60, 148, 7, 20, 10, 6); k.text(60, 168, "0", "middle", "label small"); k.text(200, 168, "scale: 1 cm = ? m", "start", "label small");
  },
  contour: (k) => {
    k.ellipse(130, 78, 92, 62, "glass"); k.ellipse(130, 78, 64, 42, "plain-line"); k.ellipse(130, 78, 36, 22, "plain-line"); k.circle(130, 78, 4, "solid");
    k.line(30, 78, 230, 78, "dash"); k.text(24, 72, "A", "end"); k.text(236, 72, "B", "start"); k.text(130, 22, "contour interval 10 m", "middle", "label small");
    k.path("M270 140 L270 60 M270 140 L400 140", "line"); k.path("M276 134 Q310 130 330 96 Q350 60 372 96 Q388 130 396 134", "bold-fill"); k.text(335, 160, "cross-section A → B", "middle", "label small");
  },
  river: (k) => {
    k.path("M20 30 Q120 20 210 36 T400 28 L400 130 Q300 138 210 122 T20 134 Z", "liquid"); k.line(20, 30, 400, 28, "thin"); k.line(20, 134, 400, 130, "thin");
    k.line(90, 18, 90, 146, "dash"); k.line(330, 18, 330, 146, "dash"); k.circle(120, 82, 7, "solid"); arrow(k, 134, 82, 190, 82, "bold"); k.circle(120, 82, 3, "plain");
    k.line(90, 156, 330, 156, "thin"); k.text(210, 150, "measured distance (m)", "middle", "label small"); k.text(90, 12, "start"); k.text(330, 12, "finish"); k.text(210, 96, "float", "middle", "label small"); stopwatch(k, 380, 70, 0, "");
  },
  rock: (k) => {
    k.poly([[60, 130], [78, 80], [120, 62], [170, 78], [186, 124], [130, 142]], "glass"); k.line(88, 88, 150, 110, "thin"); k.line(120, 66, 112, 132, "thin");
    k.rect(236, 100, 120, 34, "plain", 3); k.rect(236, 100, 120, 34, "glass", 3); k.line(248, 124, 344, 108, "bold-streak"); k.text(296, 152, "streak plate"); k.text(122, 156, "mineral sample");
    k.poly([[272, 40], [310, 28], [316, 36], [278, 52]], "solid"); k.text(300, 22, "scratch test", "middle", "label small");
  },
  solar: (k) => {
    k.circle(70, 44, 20, "warm"); [[70, 8, 70, 16], [104, 44, 96, 44], [36, 44, 44, 44], [94, 20, 88, 26], [46, 20, 52, 26]].forEach(([a, b, c, d]) => k.line(a, b, c, d, "bold-wire"));
    arrow(k, 96, 64, 190, 104, "dash"); k.line(150, 150, 360, 150, "bold");
    k.poly([[210, 120], [330, 80], [346, 112], [226, 152]], "glass"); [0.25, 0.5, 0.75].forEach((t) => k.line(210 + 120 * t + 4, 120 - 40 * t, 226 + 120 * t - 4, 152 - 40 * t, "thin"));
    k.line(226, 152, 346, 112, "thin"); k.line(226, 152, 346, 152, "dash"); k.path("M300 152 A28 28 0 0 0 292 132", "line"); k.text(316, 144, "θ", "start", "label bold");
    k.text(70, 80, "sunlight"); k.text(280, 70, "panel tilt"); k.text(210, 168, "measure output (V × A) at each angle", "middle", "label small");
  },
  // ===== Mathematics =====
  clino: (k) => {
    k.line(30, 140, 390, 140, "bold"); person(k, 80, 140, 70); k.rect(330, 30, 18, 110, "glass", 2); k.line(339, 30, 339, 20, "bold"); k.line(80, 90, 339, 30, "dash"); k.line(80, 90, 339, 90, "thin");
    k.path("M118 90 A38 38 0 0 0 112 80", "line"); k.text(128, 84, "θ", "start", "label bold"); k.line(80, 150, 339, 150, "thin"); k.text(210, 166, "distance d (m)"); k.text(360, 80, "height h", "start"); k.text(60, 70, "eye", "middle", "label small");
  },
  curve: (k) => {
    k.line(50, 140, 380, 140, "bold"); k.line(50, 140, 50, 20, "bold"); k.path("M50 140 Q200 130 330 24", "line-accent");
    [50, 122, 194, 266, 338].forEach((x) => { const t = (x - 50) / 288; const y = 140 - 116 * t * t; k.line(x, 140, x, y, "thin"); });
    for (let i = 0; i < 4; i++) { const x0 = 50 + i * 72, x1 = x0 + 72, y0 = 140 - 116 * ((x0 - 50) / 288) ** 2, y1 = 140 - 116 * ((x1 - 50) / 288) ** 2; k.poly([[x0, 140], [x0, y0], [x1, y1], [x1, 140]], "trap"); }
    k.text(50, 158, "0"); k.text(338, 158, "4"); k.text(205, 168, "x", "middle", "label bold"); k.text(36, 28, "y", "end", "label bold"); k.text(300, 70, "y = x²", "end", "label bold"); k.text(194, 18, "trapezium strips of width h", "middle", "label small");
  },
  dice: (k) => {
    k.rect(70, 52, 64, 64, "glass", 12); [[88, 70], [116, 70], [88, 98], [116, 98], [102, 84], [88, 84], [116, 84]].slice(0, 6).forEach(([x, y]) => k.circle(x, y, 4.5, "solid"));
    k.text(102, 140, "roll · tally · repeat"); k.rect(190, 36, 190, 100, "plain", 4); k.line(206, 36, 206, 120, "bold"); k.line(206, 120, 366, 120, "bold");
    [30, 22, 34, 28, 31].forEach((v, i) => k.rect(220 + i * 30, 120 - v * 2.2, 18, v * 2.2, i % 2 ? "fill" : "solid", 2)); k.line(206, 83, 372, 83, "dash"); k.text(374, 80, "1/6", "start", "label small"); k.text(285, 150, "relative frequency → 1/6", "middle", "label small");
  },
  survey: (k) => {
    k.line(60, 140, 380, 140, "bold"); k.line(60, 140, 60, 24, "bold"); bars(k, 86, 0, [40, 74, 98, 62, 28], 58, 36, 140); [0, 1, 2, 3, 4].forEach((i) => k.text(104 + i * 58, 156, ["A", "B", "C", "D", "E"][i], "middle", "label small"));
    ticks(k, 54, 24, 8, 14.5, 6, 6, true); k.text(220, 14, "tally → frequency → percentage", "middle", "label small");
  },
  ballot: (k) => {
    k.rect(120, 76, 120, 74, "glass", 6); k.rect(150, 72, 60, 8, "solid", 3); k.rect(160, 22, 40, 52, "plain", 2); k.rect(160, 22, 40, 52, "glass", 2); k.line(168, 36, 192, 36, "thin"); k.line(168, 46, 192, 46, "thin"); k.path("M170 56 l5 6 l11 -12", "bold-check");
    arrow(k, 180, 20, 180, 60, "dash"); k.text(180, 118, "ballot box", "middle", "label bold"); k.rect(290, 40, 90, 90, "plain", 4); [0, 1, 2].forEach((i) => { k.text(300, 66 + i * 26, ["A", "B", "C"][i], "start", "label bold"); k.rect(320, 56 + i * 26, [50, 30, 20][i], 12, i ? "fill" : "solid", 2); });
    k.text(335, 148, "count the votes");
  },
  // ===== Digital and technical =====
  binary: (k) => {
    [128, 64, 32, 16, 8, 4, 2, 1].forEach((v, i) => { k.rect(40 + i * 44, 60, 40, 44, "glass", 6); k.text(60 + i * 44, 88, String([1, 0, 1, 1, 0, 1, 0, 1][i]), "middle", "label bold big"); k.text(60 + i * 44, 52, String(v), "middle", "label small"); });
    k.text(200, 132, "place values (powers of 2) → add the columns with a 1"); k.text(200, 22, "decimal  ↔  binary", "middle", "label bold");
  },
  flow: (k) => {
    k.rect(150, 10, 120, 28, "fill", 14); k.text(210, 29, "Start"); k.line(210, 38, 210, 54); k.rect(140, 54, 140, 28, "glass", 4); k.text(210, 73, "Set total = 0"); k.line(210, 82, 210, 96);
    k.poly([[210, 96], [270, 120], [210, 144], [150, 120]], "glass"); k.text(210, 124, "x > 0 ?"); k.line(270, 120, 330, 120); k.text(300, 114, "Yes", "middle", "label small"); k.rect(330, 106, 80, 28, "glass", 4); k.text(370, 125, "Add x");
    k.line(210, 144, 210, 150); k.text(228, 150, "No", "start", "label small"); k.rect(170, 150, 80, 16, "fill", 8); k.text(210, 162, "End", "middle", "label tiny");
  },
  spreadsheet: (k) => {
    k.rect(50, 14, 200, 140, "plain", 6); grid(k, 60, 24, 4, 6, 44, 20, "cell"); ["A", "B", "C", "D"].forEach((c, i) => k.text(82 + i * 44, 38, c, "middle", "label small bold")); k.rect(60, 24, 176, 20, "fill", 0); ["A", "B", "C", "D"].forEach((c, i) => k.text(82 + i * 44, 38, c, "middle", "label small bold"));
    k.rect(60, 124, 176, 20, "solid", 0); k.text(148, 138, "=SUM(B2:B5)", "middle", "label inverse small");
    k.line(290, 140, 290, 40, "bold"); k.line(290, 140, 390, 140, "bold"); bars(k, 304, 0, [30, 50, 74, 96], 22, 14, 140); k.text(340, 158, "chart", "middle", "label small");
  },
  keyboard: (k) => {
    k.rect(40, 40, 300, 98, "glass", 8); [[0, 11], [1, 10], [2, 9]].forEach(([r, n]) => { for (let i = 0; i < n; i++) k.rect(50 + r * 12 + i * 24.5, 50 + r * 24, 21, 20, "plain-key", 4); });
    k.rect(100, 122, 150, 12, "plain-key", 4); k.rect(66, 74, 21, 20, "solid", 4); stopwatch(k, 372, 76, 22, ""); k.text(372, 118, "WPM", "middle", "label bold"); k.text(190, 24, "home row · eyes on the text", "middle", "label small"); k.text(190, 158, "speed = words ÷ minutes · accuracy = correct ÷ typed", "middle", "label small");
  },
  phone: (k) => {
    k.rect(150, 12, 92, 142, "glass", 14); k.rect(160, 28, 72, 102, "plain", 4); k.rect(180, 138, 32, 6, "solid", 3);
    k.text(196, 74, "low", "middle", "label bold"); k.text(196, 90, "battery", "middle", "label small");
    k.path("M196 148 C196 172 260 150 300 160", "bold"); k.rect(300, 150, 38, 20, "glass", 4); k.line(338, 156, 356, 156, "bold"); k.line(338, 164, 356, 164, "bold");
    k.text(82, 76, "check the cable,", "middle", "label small"); k.text(82, 90, "adapter and port", "middle", "label small"); k.text(330, 100, "test one part", "middle", "label small"); k.text(330, 114, "at a time", "middle", "label small");
  },
  multimeter: (k) => {
    k.rect(150, 14, 112, 148, "glass", 14); k.rect(166, 26, 80, 34, "plain", 4); k.text(206, 50, "4.98 V", "middle", "label bold"); k.circle(206, 102, 28, "plain"); k.line(206, 102, 222, 88, "bold"); [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => { const a = i * Math.PI / 4; k.line(206 + 31 * Math.sin(a), 102 - 31 * Math.cos(a), 206 + 36 * Math.sin(a), 102 - 36 * Math.cos(a), "thin"); });
    k.circle(176, 148, 6, "solid"); k.circle(206, 148, 6, "warm"); k.circle(236, 148, 6, "plain");
    k.path("M176 154 C150 170 100 150 80 130", "bold"); k.path("M206 154 C260 176 300 150 320 126", "bold"); k.poly([[76, 124], [88, 130], [80, 140]], "solid"); k.poly([[324, 120], [330, 134], [318, 132]], "solid");
    k.text(60, 120, "black probe", "middle", "label small"); k.text(350, 116, "red probe", "middle", "label small"); k.text(206, 8, "digital multimeter", "middle", "label small");
  },
  drawing: (k) => {
    k.poly([[60, 140], [190, 140], [190, 40]], "glass"); k.poly([[74, 134], [172, 134], [172, 62]], "plain"); k.rect(60, 146, 220, 14, "glass", 2); ticks(k, 66, 146, 20, 10.5, 9, 5);
    k.circle(300, 80, 46, "plain-line"); k.line(300, 80, 342, 62, "bold"); k.line(300, 80, 336, 28, "line"); k.circle(300, 80, 2.5, "solid");
    k.text(120, 24, "set square + ruler", "middle", "label small"); k.text(300, 142, "compass arc: radius from ruler", "middle", "label small");
  },
  workshop: (k) => {
    k.rect(70, 50, 230, 84, "glass", 3); k.line(70, 76, 300, 76, "dash"); k.line(70, 108, 300, 108, "dash"); k.line(120, 50, 120, 134, "dash"); k.line(250, 50, 250, 134, "dash"); k.circle(120, 76, 4, "solid"); k.circle(250, 108, 4, "solid");
    k.rect(310, 44, 60, 8, "solid", 2); k.rect(310, 44, 8, 60, "solid", 2); k.text(344, 128, "try square", "middle", "label small"); k.rect(70, 144, 230, 14, "glass", 2); ticks(k, 76, 144, 20, 10.5, 9, 5); k.text(185, 36, "mark out · measure twice · cut once", "middle", "label small");
  },
  // ===== Home, health, personal care, fashion =====
  plate: (k) => {
    k.circle(190, 88, 66, "glass"); k.circle(190, 88, 52, "plain-line"); k.path("M190 88 L190 36 A52 52 0 0 1 235 114 Z", "solid"); k.path("M190 88 L235 114 A52 52 0 0 1 145 114 Z", "fill"); k.path("M190 88 L145 114 A52 52 0 0 1 190 36 Z", "warm");
    k.text(222, 74, "energy", "middle", "label small inverse"); k.text(190, 130, "body-building", "middle", "label small"); k.text(158, 66, "protective", "middle", "label small"); k.line(300, 40, 300, 140, "bold"); k.line(284, 40, 284, 70, "line"); k.line(316, 40, 316, 70, "line"); k.path("M284 70 Q300 82 316 70", "line"); k.text(300, 158, "balanced plate", "middle", "label small");
  },
  scalepan: (k) => {
    k.rect(110, 140, 200, 16, "solid", 6); k.rect(190, 118, 40, 22, "glass", 2); k.line(150, 118, 270, 118, "bold"); k.path("M165 118 L165 96 Q210 80 255 96 L255 118", "glass"); k.rect(166, 100, 88, 16, "fill", 4);
    k.rect(150, 50, 120, 28, "plain", 6); k.text(210, 70, "350 g", "middle", "label bold"); k.text(210, 22, "weigh before and after cooking", "middle", "label small"); k.text(330, 112, "pot", "start", "label small"); k.text(210, 168, "kitchen scale · zero first", "middle", "label small");
  },
  bottle: (k) => {
    k.rect(90, 46, 62, 108, "glass", 14); k.rect(106, 26, 30, 22, "solid", 4); k.rect(98, 82, 46, 38, "plain", 3); k.line(104, 94, 138, 94, "thin"); k.line(104, 104, 134, 104, "thin"); k.line(104, 112, 130, 112, "thin");
    k.rect(190, 70, 70, 12, "solid", 4); k.path("M260 70 Q290 76 286 100 Q284 112 260 114 L190 114 L190 82 Z", "glass"); k.text(240, 140, "measuring spoon", "middle", "label small");
    k.rect(320, 30, 70, 96, "plain", 4); k.line(328, 52, 382, 52, "thin"); k.line(328, 66, 376, 66, "thin"); k.line(328, 80, 380, 80, "thin"); k.text(355, 44, "label", "middle", "label small bold"); k.text(355, 146, "warnings · expiry", "middle", "label small");
  },
  tape: (k) => {
    k.ellipse(130, 64, 34, 44, "glass"); k.rect(106, 100, 48, 60, "glass", 10); k.path("M90 100 C110 118 150 118 170 100", "bold"); ticks(k, 94, 100, 14, 5.2, 10, 6);
    k.rect(230, 30, 110, 22, "fill", 6); ticks(k, 238, 30, 20, 5, 12, 7); k.text(285, 70, "tape measure", "middle", "label small"); k.text(285, 100, "weight (kg) ÷ height² (m²)", "middle", "label small"); k.text(285, 118, "= BMI", "middle", "label bold"); k.text(130, 14, "body", "middle", "label small");
  },
  fabric: (k) => {
    k.rect(70, 30, 240, 110, "fill", 3); k.rect(86, 46, 208, 78, "dash-box", 0); k.line(86, 46, 294, 46, "bold"); k.line(86, 124, 294, 124, "bold");
    arrow(k, 70, 85, 86, 85, "bold"); k.text(78, 78, "1.5 cm", "middle", "label tiny"); k.text(190, 90, "pattern piece", "middle", "label bold"); k.text(190, 40, "seam allowance", "middle", "label small");
    k.rect(70, 148, 240, 14, "glass", 2); ticks(k, 76, 148, 22, 10.5, 9, 5); k.text(350, 90, "cut", "start", "label small"); k.text(350, 102, "on grain", "start", "label small");
  },
  pulse: (k) => {
    k.polyline([[30, 90], [100, 90], [118, 90], [130, 44], [144, 134], [158, 70], [172, 90], [260, 90], [278, 90], [290, 44], [304, 134], [318, 70], [332, 90], [392, 90]], "line-accent");
    k.text(210, 28, "count beats for 60 s: rest → activity → recovery", "middle", "label small"); k.circle(58, 142, 16, "glass"); k.text(58, 147, "60s", "middle", "label small bold"); k.text(160, 150, "pulse trace", "middle", "label small");
  },
  // ===== Arts and music =====
  still: (k) => {
    k.rect(50, 130, 320, 16, "glass", 4); k.ellipse(130, 112, 26, 22, "solid"); k.rect(190, 66, 40, 64, "glass", 8); k.rect(200, 50, 20, 18, "glass", 3); k.circle(290, 112, 22, "warm"); k.path("M290 90 q4 -10 12 -12", "line");
    k.rect(36, 16, 348, 118, "frame", 0); k.line(36, 75, 384, 75, "dash"); k.line(210, 16, 210, 134, "dash"); k.text(210, 164, "observe shapes, proportion, light and shade", "middle", "label small");
  },
  tint: (k) => {
    [0.12, 0.28, 0.44, 0.6, 0.76, 0.92].forEach((o, i) => { k.rect(50 + i * 54, 50, 48, 56, "swatch", 6).style.opacity = o; k.rect(50 + i * 54, 50, 48, 56, "frame", 6); k.text(75 + i * 54, 130, String(i + 1), "middle", "label small"); });
    k.text(75, 30, "tint", "middle", "label bold"); k.text(345, 30, "shade", "middle", "label bold"); k.line(90, 24, 330, 24, "dash"); k.text(210, 156, "tone scale: add white for a tint, black for a shade", "middle", "label small");
  },
  staff: (k) => {
    for (let i = 0; i < 5; i++) k.line(50, 60 + i * 14, 380, 60 + i * 14, "line"); k.line(50, 60, 50, 116); k.line(380, 60, 380, 116, "bold");
    k.path("M70 112 C62 92 90 84 84 68 C80 56 66 66 72 82 C76 94 88 100 80 110 C74 120 62 114 70 108", "line"); k.line(120, 60, 120, 116, "thin"); k.line(250, 60, 250, 116, "thin");
    [[148, 102, "solid"], [176, 88, "solid"], [204, 74, "plain-note"], [284, 88, "solid"], [316, 102, "solid"]].forEach(([x, y, c]) => { k.ellipse(x, y, 7, 5, c === "solid" ? "solid" : "glass"); k.line(x + 7, y, x + 7, y - 30, "bold"); });
    k.text(120, 140, "bar 1", "middle", "label small"); k.text(185, 140, "bar 2", "middle", "label small"); k.text(315, 140, "bar 3", "middle", "label small"); k.text(215, 20, "count the beats in each bar", "middle", "label small");
  },
  speech: (k) => {
    k.path("M60 30 H260 Q282 30 282 52 V90 Q282 112 260 112 H150 L110 142 L116 112 H82 Q60 112 60 90 V52 Q60 30 82 30 Z", "glass"); [[100, 4], [140, 8], [180, 6], [220, 4]].forEach(([x], i) => { k.circle(x, 68, i === 1 ? 7 : 4, i === 1 ? "solid" : "plain-dot"); });
    k.text(100, 92, "PRO", "middle", "label small"); k.text(140, 92, "NUN", "middle", "label small bold"); k.text(180, 92, "CI", "middle", "label small"); k.text(220, 92, "A", "middle", "label small"); k.text(171, 22, "stress the strong syllable", "middle", "label small");
    [0, 1, 2].forEach((i) => k.path(`M${310 + i * 20} ${50 - i * 8} Q${322 + i * 20} 70 ${310 + i * 20} ${90 + i * 8}`, "line")); k.text(340, 130, "listen and repeat", "middle", "label small");
  },
  book: (k) => {
    k.path("M210 38 C170 26 110 26 70 38 L70 138 C110 126 170 126 210 138 Z", "glass"); k.path("M210 38 C250 26 310 26 350 38 L350 138 C310 126 250 126 210 138 Z", "glass");
    [0, 1, 2, 3, 4].forEach((i) => { k.line(88, 56 + i * 15, 190, 56 + i * 15 - 2, "thin"); k.line(230, 54 + i * 15, 332, 56 + i * 15, "thin"); }); k.rect(230, 108, 50, 6, "solid", 2); k.text(210, 160, "read · mark · note the evidence", "middle", "label small");
  },
  timeline: (k) => {
    k.line(30, 90, 390, 90, "bold"); [[70, "event 1"], [150, "event 2"], [230, "event 3"], [310, "event 4"]].forEach(([x, t], i) => { k.circle(x, 90, 7, i % 2 ? "fill" : "solid"); k.line(x, 90, x, i % 2 ? 126 : 54, "thin"); k.rect(x - 34, i % 2 ? 126 : 28, 68, 26, "glass", 4); k.text(x, i % 2 ? 143 : 45, t, "middle", "label small"); });
    k.text(30, 112, "1900", "start", "label small"); k.text(390, 112, "now", "end", "label small"); k.text(210, 166, "dates in order · source · who wrote it, and why", "middle", "label small");
  },
  basin: (k) => {
    k.path("M120 104 Q210 144 300 104 L286 140 Q210 156 134 140 Z", "glass"); k.ellipse(210, 104, 90, 14, "liquid"); k.path("M60 60 Q60 36 96 36 L130 36 L130 40 Q150 40 146 60 L140 96 Q100 106 64 96 Z", "glass"); k.path("M146 50 L176 44 L182 54 L150 64", "line");
    [0, 1, 2].forEach((i) => k.circle(190 + i * 6, 70 + i * 14, 3, "drop")); k.text(210, 22, "ablution (wudu) with a basin", "middle", "label small"); k.text(100, 126, "jug", "middle", "label small"); k.text(210, 166, "wash in the correct order", "middle", "label small");
  },
  // ===== Business =====
  invoice: (k) => {
    k.rect(110, 12, 200, 148, "plain", 6); k.rect(110, 12, 200, 148, "glass", 6); k.rect(124, 24, 70, 12, "solid", 2); k.text(296, 33, "INVOICE", "end", "label bold small");
    [0, 1, 2].forEach((i) => { k.line(124, 62 + i * 18, 296, 62 + i * 18, "thin"); k.text(126, 58 + i * 18, ["Item A  4 × ₦250", "Item B  2 × ₦900", "Item C  1 × ₦1,200"][i], "start", "label tiny"); });
    k.line(210, 122, 296, 122, "bold"); k.text(296, 138, "Total ₦4,000", "end", "label bold small"); k.text(126, 138, "Discount · VAT", "start", "label tiny");
  },
  ledger: (k) => {
    k.rect(70, 16, 280, 138, "plain", 4); k.rect(70, 16, 280, 138, "glass", 4); k.line(70, 44, 350, 44, "bold"); k.line(210, 16, 210, 154, "bold"); k.text(140, 35, "Debit (Dr)", "middle", "label bold small"); k.text(280, 35, "Credit (Cr)", "middle", "label bold small");
    [0, 1, 2, 3].forEach((i) => { k.line(76, 66 + i * 22, 204, 66 + i * 22, "thin"); k.line(216, 66 + i * 22, 344, 66 + i * 22, "thin"); }); k.text(140, 62, "Cash   5 000", "middle", "label tiny"); k.text(280, 84, "Bank   2 000", "middle", "label tiny"); k.text(210, 170, "total debits = total credits", "middle", "label small");
  },
};

/** A generic three-box diagram, used if a practical names a drawing that does not exist (so the lab never shows a blank). */
const generic = (k) => {
  [78, 210, 342].forEach((x, i) => { k.rect(x - 52, 56, 104, 52, "glass", 12); k.text(x, 87, ["SET UP", "OBSERVE", "RECORD"][i], "middle", "label bold"); });
  k.line(130, 82, 158, 82); k.line(262, 82, 290, 82); k.text(210, 140, "follow the method in order · include units and evidence", "middle", "label small");
};

/** The setup illustration for a practical. `id` is the spec's `diagram`; the title is used for the accessible name. */
export function apparatusDiagram(id, spec = {}) {
  const svg = node("svg", { class: "lab-diagram", viewBox: "0 0 420 170", role: "img", "aria-label": `${spec.title || "Practical"}: setup illustration` });
  const draw = DRAW[id] || generic;
  try { draw(kit(svg)); } catch { svg.replaceChildren(); generic(kit(svg)); }
  return svg;
}

/** Ids with a drawing (used by the tests to prove every practical has an illustration). */
export const DIAGRAM_IDS = Object.keys(DRAW);

// ---------- small illustration for one procedure step ----------
const STEP_KINDS = [
  [/measure|length|ruler|distance|diameter|scale|tape|height|width|weigh|mass|balance/, "measure"],
  [/add|dropwise|reagent|indicator|solution|titrat|mix|pour|dilute|water/, "pour"],
  [/connect|circuit|ammeter|voltmeter|wire|switch|probe|cable|plug/, "wire"],
  [/graph|plot|gradient|trend|chart|axis|axes/, "graph"],
  [/record|table|reading|observe|note|tally|enter|list|write/, "table"],
  [/focus|lens|microscope|specimen|slide|draw|sketch|shade/, "look"],
  [/heat|warm|boil|cook|bath/, "heat"],
  [/calculate|formula|divide|multiply|total|sum|mean|average|percentage/, "calc"],
];

export function stepIllustration(description) {
  const text = String(description || "").toLowerCase();
  const svg = node("svg", { class: "lab-step-illustration", viewBox: "0 0 360 92", role: "img", "aria-label": `Illustration: ${description}` });
  const k = kit(svg);
  const kind = (STEP_KINDS.find(([re]) => re.test(text)) || [])[1] || "flow";
  if (kind === "measure") {
    k.rect(36, 38, 288, 22, "glass", 2); ticks(k, 44, 38, 22, 12.6, 14, 8); k.circle(204, 20, 9, "solid"); k.line(204, 29, 204, 38, "thin"); k.text(180, 84, "zero at the edge · eye level · units", "middle", "label small");
  } else if (kind === "pour") {
    k.line(100, 10, 100, 40); k.line(92, 10, 108, 10); k.circle(100, 50, 3.5, "solid"); flask(k, 100, 42, 54, 40, 0.5); flask(k, 250, 18, 64, 64, 0.5, "warm"); arrow(k, 140, 50, 206, 50, "dash"); k.text(180, 88, "add slowly · swirl · observe", "middle", "label small");
  } else if (kind === "wire") {
    k.polyline([[50, 24], [160, 24]]); k.line(200, 24, 310, 24); k.line(50, 24, 50, 66); k.line(50, 66, 310, 66); k.line(310, 66, 310, 24); meter(k, 180, 24, "A", 13); k.circle(180, 66, 3, "solid"); k.line(180, 66, 196, 54, "bold"); k.text(180, 88, "complete circuit · check polarity first", "middle", "label small");
  } else if (kind === "graph") {
    k.line(60, 10, 60, 66, "bold"); k.line(60, 66, 310, 66, "bold"); k.line(82, 58, 288, 20, "dash"); [[100, 54], [150, 46], [200, 36], [250, 28]].forEach(([x, y]) => k.circle(x, y, 4, "solid")); k.text(185, 86, "label axes with units · plot · best-fit line", "middle", "label small");
  } else if (kind === "table") {
    k.rect(90, 8, 180, 64, "glass", 6); k.line(90, 28, 270, 28); k.line(150, 8, 150, 72); k.line(210, 8, 210, 72); k.line(90, 50, 270, 50); k.text(120, 22, "item", "middle", "label tiny"); k.text(180, 22, "unit", "middle", "label tiny"); k.text(240, 22, "value", "middle", "label tiny"); k.text(180, 86, "write it down as you go · headings and units", "middle", "label small");
  } else if (kind === "look") {
    k.rect(140, 10, 20, 44, "glass", 2); k.rect(144, 54, 12, 10, "solid", 2); k.rect(120, 66, 60, 5, "solid", 2); k.circle(250, 38, 22, "plain"); k.circle(250, 38, 14, "fill"); k.text(180, 88, "focus slowly · centre · draw only what you see", "middle", "label small");
  } else if (kind === "heat") {
    beaker(k, 130, 14, 76, 52, 0.6, "warm"); k.path("M146 76 q4 -8 0 -14 M168 76 q4 -8 0 -14 M190 76 q4 -8 0 -14", "dash"); k.text(240, 40, "water bath", "start", "label small"); k.text(180, 90, "never heat directly · teacher supervision", "middle", "label small");
  } else if (kind === "calc") {
    k.rect(110, 8, 140, 64, "glass", 8); k.text(180, 36, "Σ  ÷  ×", "middle", "label bold big"); k.text(180, 58, "formula → substitute → answer + unit", "middle", "label tiny"); k.text(180, 86, "show every line of working", "middle", "label small");
  } else {
    [72, 180, 288].forEach((x, i) => { k.rect(x - 38, 22, 76, 36, "glass", 10); k.text(x, 45, ["SET UP", "OBSERVE", "RECORD"][i], "middle", "label small bold"); });
    k.line(110, 40, 142, 40); k.line(218, 40, 250, 40); k.text(180, 82, "follow the method in order · units and evidence", "middle", "label small");
  }
  return svg;
}
