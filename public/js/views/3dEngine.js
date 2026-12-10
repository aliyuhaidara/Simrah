// Dependency-free 3D engine for the 3D Lab: depth-sorted, lit, solid shapes on a 2D canvas.
// Drag to orbit, wheel or pinch to zoom, keyboard arrows to turn. Reduced-motion users get no auto-spin.

export const MODELS = {
  cube: ["Cube", "Six equal square faces, 8 corners and 12 edges. Volume = side³."],
  sphere: ["Sphere", "Every surface point is the same distance from the centre. Volume = 4/3 πr³."],
  torus: ["Torus", "A ring made by spinning a circle around an axis. Like a doughnut or a tyre."],
  cylinder: ["Cylinder", "Two circular ends joined by a curved side. Volume = πr²h."],
  cone: ["Cone", "A circular base tapering to one point. Volume = ⅓πr²h."],
  pyramid: ["Pyramid", "A square base with four triangular faces meeting at the apex. Volume = ⅓ × base × height."],
  helix: ["DNA double helix", "Two sugar-phosphate strands twist around each other, joined by base-pair rungs (A–T, C–G)."],
  atom: ["Atom", "A nucleus of protons and neutrons, with electrons moving around it in shells."],
  solar: ["Solar system", "Planets orbit the Sun. Inner planets move faster than outer ones."],
  water: ["Water molecule (H₂O)", "One oxygen atom bonded to two hydrogens at about 104.5°, which makes the molecule polar."],
  crystal: ["Ionic crystal (NaCl)", "Sodium and chloride ions alternate in a cubic lattice, so every ion touches six opposite ions."],
};

const COL = { blue: [102, 184, 255], teal: [82, 223, 193], amber: [255, 198, 92], violet: [185, 154, 255], red: [244, 96, 96], white: [236, 244, 255], grey: [150, 165, 185], green: [90, 200, 120] };
const shade = (rgb, k) => `rgb(${Math.min(255, Math.round(rgb[0] * k))},${Math.min(255, Math.round(rgb[1] * k))},${Math.min(255, Math.round(rgb[2] * k))})`;
const TAU = Math.PI * 2;

// ---- geometry: each builder returns { faces, balls, lines, labels, tick? } in model space (about -2..2) ----
const quad = (a, b, c, d, col) => ({ p: [a, b, c, d], col });
function box(cx, cy, cz, s, col) {
  const v = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map(([x, y, z]) => [cx + x * s, cy + y * s, cz + z * s]);
  return [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]].map((f) => quad(v[f[0]], v[f[1]], v[f[2]], v[f[3]], col));
}
function ring(r, tilt, n = 72, cx = 0, cy = 0, cz = 0) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = (i / n) * TAU, x = r * Math.cos(t), z = r * Math.sin(t); pts.push([cx + x, cy + z * Math.sin(tilt), cz + z * Math.cos(tilt)]); }
  return pts;
}
const empty = () => ({ faces: [], balls: [], lines: [], labels: [] });

const BUILD = {
  cube() { const g = empty(); g.faces = box(0, 0, 0, 1.15, COL.blue); g.labels.push({ t: "8 corners · 12 edges", p: [0, 1.5, 0] }); return g; },
  sphere() {
    const g = empty(), A = 14, B = 28;
    for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) {
      const p = (la, lo) => [1.45 * Math.cos(la) * Math.cos(lo), 1.45 * Math.sin(la), 1.45 * Math.cos(la) * Math.sin(lo)];
      const a0 = -Math.PI / 2 + (i / A) * Math.PI, a1 = -Math.PI / 2 + ((i + 1) / A) * Math.PI, o0 = (j / B) * TAU, o1 = ((j + 1) / B) * TAU;
      g.faces.push(quad(p(a0, o0), p(a0, o1), p(a1, o1), p(a1, o0), (i + j) % 2 ? COL.teal : [70, 200, 175]));
    }
    return g;
  },
  torus() {
    const g = empty(), U = 30, V = 16, R = 1.15, r = .5;
    const p = (u, v) => [(R + r * Math.cos(v)) * Math.cos(u), r * Math.sin(v), (R + r * Math.cos(v)) * Math.sin(u)];
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
      const u0 = (i / U) * TAU, u1 = ((i + 1) / U) * TAU, v0 = (j / V) * TAU, v1 = ((j + 1) / V) * TAU;
      g.faces.push({ ...quad(p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1), (i + j) % 2 ? COL.violet : [160, 130, 240]), o: [R * Math.cos((u0 + u1) / 2), 0, R * Math.sin((u0 + u1) / 2)] });
    }
    return g;
  },
  cylinder() {
    const g = empty(), N = 36, h = 1.2, r = 1;
    const top = [], bot = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU, b = ((i + 1) / N) * TAU;
      g.faces.push(quad([r * Math.cos(a), -h, r * Math.sin(a)], [r * Math.cos(b), -h, r * Math.sin(b)], [r * Math.cos(b), h, r * Math.sin(b)], [r * Math.cos(a), h, r * Math.sin(a)], i % 2 ? COL.amber : [240, 180, 80]));
      top.push([r * Math.cos(a), h, r * Math.sin(a)]); bot.push([r * Math.cos(a), -h, r * Math.sin(a)]);
    }
    g.faces.push({ p: top.slice().reverse(), col: [255, 215, 130] }, { p: bot, col: [220, 160, 70] });
    g.labels.push({ t: "h", p: [r + .15, 0, 0] }, { t: "r", p: [.5, h + .22, 0] });
    return g;
  },
  cone() {
    const g = empty(), N = 36, h = 1.5, r = 1.1, apex = [0, h, 0], base = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU, b = ((i + 1) / N) * TAU, pa = [r * Math.cos(a), -h * .7, r * Math.sin(a)], pb = [r * Math.cos(b), -h * .7, r * Math.sin(b)];
      g.faces.push({ p: [pa, pb, apex], col: i % 2 ? COL.red : [230, 90, 90], tri: true }); base.push(pa);
    }
    g.faces.push({ p: base, col: [200, 70, 70] });
    return g;
  },
  pyramid() {
    const g = empty(), s = 1.25, a = [-s, -1, -s], b = [s, -1, -s], c = [s, -1, s], d = [-s, -1, s], t = [0, 1.4, 0];
    g.faces.push({ p: [d, c, b, a], col: [200, 150, 60] }, { p: [a, b, t], col: [245, 205, 110] }, { p: [b, c, t], col: [232, 185, 90] }, { p: [c, d, t], col: [215, 165, 70] }, { p: [d, a, t], col: [225, 175, 80] });
    g.labels.push({ t: "apex", p: [0, 1.7, 0] });
    return g;
  },
  helix() {
    const g = empty(), N = 22, tint = [COL.teal, COL.amber, COL.violet, COL.red];
    for (let i = 0; i < N; i++) {
      const y = -1.9 + (i / (N - 1)) * 3.8, t = i * .52, p1 = [Math.cos(t) * .85, y, Math.sin(t) * .85], p2 = [Math.cos(t + Math.PI) * .85, y, Math.sin(t + Math.PI) * .85];
      g.balls.push({ p: p1, r: .13, col: COL.blue }, { p: p2, r: .13, col: COL.blue });
      const k = i % 4; g.lines.push({ a: p1, b: p2, col: tint[k], w: 3 });
      if (i) { const q = g.balls[g.balls.length - 4].p, q2 = g.balls[g.balls.length - 3].p; g.lines.push({ a: q, b: p1, col: COL.blue, w: 2 }, { a: q2, b: p2, col: COL.blue, w: 2 }); }
    }
    g.labels.push({ t: "Base pair", p: [0, 0, 0] }, { t: "Sugar-phosphate backbone", p: [1.1, 1.6, 0] });
    return g;
  },
  atom() {
    const g = empty(), spots = [[.08, .08, .02], [-.1, .05, .08], [.02, -.1, .06], [-.04, .0, -.1], [.1, -.04, -.06], [-.08, -.08, -.02]];
    spots.forEach((s, i) => g.balls.push({ p: s.map((v) => v * 2), r: .2, col: i % 2 ? COL.red : COL.grey }));
    [[1.0, 0], [1.6, 1.05], [2.1, -1.05]].forEach(([r, tilt]) => g.lines.push({ poly: ring(r, tilt), col: COL.grey, w: 1 }));
    g.tick = (t, out) => { [[1.0, 0, 1.4, 2], [1.6, 1.05, 1, 4], [2.1, -1.05, .7, 3]].forEach(([r, tilt, sp, n]) => { for (let k = 0; k < n; k++) { const a = t * sp + (k / n) * TAU; out.push({ p: [r * Math.cos(a), r * Math.sin(a) * Math.sin(tilt), r * Math.sin(a) * Math.cos(tilt)], r: .1, col: COL.blue }); } }); };
    g.labels.push({ t: "Nucleus", p: [0, .45, 0] }, { t: "Electron shell", p: [1.0, .05, 0] });
    return g;
  },
  solar() {
    const g = empty(), P = [[.8, .09, COL.grey, 2.4, "Mercury"], [1.2, .13, COL.amber, 1.7, "Venus"], [1.65, .14, COL.blue, 1.2, "Earth"], [2.05, .11, COL.red, .9, "Mars"]];
    g.balls.push({ p: [0, 0, 0], r: .42, col: [255, 190, 60] });
    P.forEach(([r]) => g.lines.push({ poly: ring(r, 0), col: COL.grey, w: 1 }));
    g.tick = (t, out) => P.forEach(([r, rad, col, sp]) => { const a = t * sp; out.push({ p: [r * Math.cos(a), 0, r * Math.sin(a)], r: rad, col }); });
    g.labels.push({ t: "Sun", p: [0, .65, 0] }, { t: "Earth's orbit", p: [1.65, 0, 0] });
    return g;
  },
  water() {
    const g = empty(), O = [0, .1, 0], H1 = [-.95, -.55, 0], H2 = [.95, -.55, 0];
    g.balls.push({ p: O, r: .5, col: COL.red }, { p: H1, r: .3, col: COL.white }, { p: H2, r: .3, col: COL.white });
    g.lines.push({ a: O, b: H1, col: COL.white, w: 5 }, { a: O, b: H2, col: COL.white, w: 5 });
    g.labels.push({ t: "Oxygen (δ−)", p: [0, .8, 0] }, { t: "Hydrogen (δ+)", p: [-.95, -1, 0] }, { t: "104.5°", p: [0, -.45, 0] });
    return g;
  },
  crystal() {
    const g = empty(), n = 3, s = .85, o = -(n - 1) / 2 * s, at = (i, j, k) => [o + i * s, o + j * s, o + k * s];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
      const na = (i + j + k) % 2 === 0; g.balls.push({ p: at(i, j, k), r: na ? .24 : .34, col: na ? COL.violet : COL.green });
      if (i < n - 1) g.lines.push({ a: at(i, j, k), b: at(i + 1, j, k), col: COL.grey, w: 1 });
      if (j < n - 1) g.lines.push({ a: at(i, j, k), b: at(i, j + 1, k), col: COL.grey, w: 1 });
      if (k < n - 1) g.lines.push({ a: at(i, j, k), b: at(i, j, k + 1), col: COL.grey, w: 1 });
    }
    g.labels.push({ t: "Na⁺", p: at(0, 0, 0) }, { t: "Cl⁻", p: at(1, 0, 0) });
    return g;
  },
};

export class Engine {
  constructor(canvas, { onChange } = {}) {
    this.canvas = canvas; this.ctx = canvas.getContext("2d"); this.onChange = onChange;
    this.model = "cube"; this.material = "standard"; this.speed = .7; this.running = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.labels = true; this.grid = true; this.scene = null;
    this.yaw = .7; this.pitch = .38; this.zoom = 1; this.vYaw = 0; this.vPitch = 0; this.t = 0; this.geo = BUILD.cube(); this.pointers = new Map(); this.drag = false;
    this.last = performance.now(); this.visible = true;
    this.resize = new ResizeObserver(() => this.draw()); this.resize.observe(canvas);
    this.io = "IntersectionObserver" in window ? new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }) : null; this.io?.observe(canvas);
    this.bind(); this.loop = this.loop.bind(this); this.raf = requestAnimationFrame(this.loop);
  }
  setModel(m) { if (!BUILD[m]) return; this.model = m; this.geo = BUILD[m](); }
  reset() { this.yaw = .7; this.pitch = .38; this.zoom = 1; this.vYaw = this.vPitch = 0; }
  bind() {
    const c = this.canvas; c.style.touchAction = "none"; c.tabIndex = 0;
    c.addEventListener("pointerdown", (e) => { c.setPointerCapture(e.pointerId); this.pointers.set(e.pointerId, [e.clientX, e.clientY]); this.drag = true; this.vYaw = this.vPitch = 0; c.classList.add("grab"); });
    c.addEventListener("pointermove", (e) => {
      const prev = this.pointers.get(e.pointerId); if (!prev) return;
      if (this.pointers.size === 2) {
        const ids = [...this.pointers.keys()], a = this.pointers.get(ids[0]), b = this.pointers.get(ids[1]), before = Math.hypot(a[0] - b[0], a[1] - b[1]);
        this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
        const a2 = this.pointers.get(ids[0]), b2 = this.pointers.get(ids[1]), after = Math.hypot(a2[0] - b2[0], a2[1] - b2[1]);
        if (before > 0) this.zoom = Math.max(.5, Math.min(2.6, this.zoom * (after / before)));
        return;
      }
      const dx = e.clientX - prev[0], dy = e.clientY - prev[1]; this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
      this.yaw += dx * .008; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + dy * .008)); this.vYaw = dx * .008; this.vPitch = 0;
    });
    const end = (e) => { this.pointers.delete(e.pointerId); if (!this.pointers.size) { this.drag = false; c.classList.remove("grab"); } };
    c.addEventListener("pointerup", end); c.addEventListener("pointercancel", end);
    c.addEventListener("wheel", (e) => { e.preventDefault(); this.zoom = Math.max(.5, Math.min(2.6, this.zoom * (e.deltaY < 0 ? 1.08 : .925))); }, { passive: false });
    c.addEventListener("dblclick", () => this.reset());
    c.addEventListener("keydown", (e) => {
      const k = { ArrowLeft: () => this.yaw -= .12, ArrowRight: () => this.yaw += .12, ArrowUp: () => this.pitch = Math.min(1.45, this.pitch + .12), ArrowDown: () => this.pitch = Math.max(-1.45, this.pitch - .12), "+": () => this.zoom = Math.min(2.6, this.zoom * 1.1), "=": () => this.zoom = Math.min(2.6, this.zoom * 1.1), "-": () => this.zoom = Math.max(.5, this.zoom / 1.1), 0: () => this.reset() }[e.key];
      if (k) { e.preventDefault(); k(); }
    });
  }
  loop(now) {
    if (!this.canvas.isConnected) return this.destroy();
    const dt = Math.min(.05, (now - this.last) / 1000); this.last = now;
    if (this.visible) {
      this.t += dt * (this.running ? this.speed : 0);
      if (!this.drag) { this.yaw += this.vYaw; this.vYaw *= .94; if (this.running) this.yaw += this.speed * dt * .5; }
      this.draw();
    }
    this.raf = requestAnimationFrame(this.loop);
  }
  // model space -> camera space
  rot([x, y, z]) {
    const ca = Math.cos(this.yaw), sa = Math.sin(this.yaw), cb = Math.cos(this.pitch), sb = Math.sin(this.pitch);
    const x1 = x * ca + z * sa, z1 = -x * sa + z * ca;
    return [x1, y * cb - z1 * sb, y * sb + z1 * cb];
  }
  proj([x, y, z]) { const s = this.scale / (5 - z); return [this.w / 2 + x * s, this.h / 2 - y * s, z, s]; }
  draw() {
    const r = this.canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); if (!r.width || !r.height) return;
    this.w = r.width; this.h = r.height; this.scale = Math.min(r.width, r.height) * .78 * this.zoom;
    if (this.canvas.width !== Math.round(r.width * d) || this.canvas.height !== Math.round(r.height * d)) { this.canvas.width = Math.round(r.width * d); this.canvas.height = Math.round(r.height * d); }
    const c = this.ctx; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, r.width, r.height); c.lineJoin = "round"; c.lineCap = "round";
    if (this.grid) this.floor(c);
    const wire = this.material === "wireframe", toon = this.material === "toon", items = [];
    const base = this.geo, showBase = !this.scene || this.scene.objects?.length < 3 ? true : "ghost";
    const alpha = showBase === "ghost" ? .22 : 1;
    // faces
    for (const f of base.faces) {
      const pts = f.p.map((p) => this.rot(p)); if (pts.length < 3) continue;
      const ux = pts[1][0] - pts[0][0], uy = pts[1][1] - pts[0][1], uz = pts[1][2] - pts[0][2], vx = pts[2][0] - pts[0][0], vy = pts[2][1] - pts[0][1], vz = pts[2][2] - pts[0][2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
      // Orient the normal away from the solid's centre (or the face's own `o` reference point), so winding never matters.
      const ref = this.rot(f.o || [0, 0, 0]), cen = [0, 1, 2].map((i) => pts.reduce((a, p) => a + p[i], 0) / pts.length);
      if (nx * (cen[0] - ref[0]) + ny * (cen[1] - ref[1]) + nz * (cen[2] - ref[2]) < 0) { nx = -nx; ny = -ny; nz = -nz; }
      if (!wire && nz < 0) continue;
      let k = Math.max(0, nx * -.35 + ny * .6 + nz * .72); k = .38 + .72 * k; if (toon) k = k > .85 ? 1.05 : k > .6 ? .78 : .52;
      items.push({ z: pts.reduce((a, p) => a + p[2], 0) / pts.length, draw: () => { c.globalAlpha = alpha; const q = pts.map((p) => this.proj(p)); c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); if (!wire) { c.fillStyle = shade(f.col, k); c.fill(); c.strokeStyle = toon ? "rgba(8,19,32,.85)" : shade(f.col, k * .8); c.lineWidth = toon ? 1.6 : .6; c.stroke(); } else { c.strokeStyle = shade(f.col, 1); c.lineWidth = 1.1; c.stroke(); } c.globalAlpha = 1; } });
    }
    const balls = base.balls.slice(); base.tick?.(this.t, balls);
    for (const b of balls) { const p = this.rot(b.p); items.push({ z: p[2], draw: () => this.ball(c, p, b.r, b.col, wire, toon, alpha) }); }
    for (const l of base.lines) {
      if (l.poly) { const pts = l.poly.map((p) => this.rot(p)); items.push({ z: pts.reduce((a, p) => a + p[2], 0) / pts.length - .2, draw: () => { const q = pts.map((p) => this.proj(p)); c.globalAlpha = .45 * alpha; c.strokeStyle = shade(l.col, 1); c.lineWidth = l.w; c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); c.globalAlpha = 1; } }); }
      else { const a = this.rot(l.a), b = this.rot(l.b); items.push({ z: (a[2] + b[2]) / 2, draw: () => { const p = this.proj(a), q = this.proj(b); c.globalAlpha = (l.w > 1 ? .9 : .5) * alpha; c.strokeStyle = shade(l.col, 1); c.lineWidth = l.w; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); c.globalAlpha = 1; } }); }
    }
    if (this.scene?.objects?.length >= 3) this.addScene(items, c, wire, toon);
    items.sort((a, b) => a.z - b.z).forEach((i) => i.draw());
    if (this.labels && !this.scene?.objects?.length) for (const lb of base.labels) this.label(c, lb.t, this.proj(this.rot(lb.p)));
    this.axes(c);
  }
  ball(c, p, rad, col, wire, toon, alpha = 1) {
    const q = this.proj(p), R = Math.max(2, rad * q[3]); c.globalAlpha = alpha;
    if (wire) { c.strokeStyle = shade(col, 1); c.lineWidth = 1.2; c.beginPath(); c.arc(q[0], q[1], R, 0, TAU); c.stroke(); c.globalAlpha = 1; return; }
    if (toon) { c.fillStyle = shade(col, .8); c.strokeStyle = "rgba(8,19,32,.85)"; c.lineWidth = 1.6; c.beginPath(); c.arc(q[0], q[1], R, 0, TAU); c.fill(); c.stroke(); c.fillStyle = shade(col, 1.15); c.beginPath(); c.arc(q[0] - R * .3, q[1] - R * .3, R * .45, 0, TAU); c.fill(); c.globalAlpha = 1; return; }
    const g = c.createRadialGradient(q[0] - R * .35, q[1] - R * .38, R * .1, q[0], q[1], R); g.addColorStop(0, shade(col, 1.35)); g.addColorStop(.55, shade(col, .95)); g.addColorStop(1, shade(col, .45));
    c.fillStyle = g; c.beginPath(); c.arc(q[0], q[1], R, 0, TAU); c.fill(); c.globalAlpha = 1;
  }
  label(c, text, q) {
    c.save(); c.font = "600 12px system-ui,sans-serif"; c.textAlign = "center"; const w = c.measureText(text).width + 12;
    c.fillStyle = "rgba(8,19,32,.72)"; c.beginPath(); c.roundRect ? c.roundRect(q[0] - w / 2, q[1] - 11, w, 20, 8) : c.rect(q[0] - w / 2, q[1] - 11, w, 20); c.fill();
    c.fillStyle = "#f4f8ff"; c.fillText(text, q[0], q[1] + 4, 160); c.restore();
  }
  addScene(items, c, wire, toon) {
    const objs = this.scene.objects, pts = objs.map((o) => this.rot([o.x, o.y, o.z]));
    for (const [a, b] of this.scene.connections || []) {
      const p = pts[a], q = pts[b]; if (!p || !q) continue;
      items.push({ z: (p[2] + q[2]) / 2 - .05, draw: () => { const P = this.proj(p), Q = this.proj(q); c.strokeStyle = "rgba(174,204,232,.55)"; c.lineWidth = 2; c.beginPath(); c.moveTo(P[0], P[1]); c.lineTo(Q[0], Q[1]); c.stroke(); const f = (this.t * .8 + a * .17) % 1; c.fillStyle = "#fff2ba"; c.shadowColor = "#ffd76a"; c.shadowBlur = 8; c.beginPath(); c.arc(P[0] + (Q[0] - P[0]) * f, P[1] + (Q[1] - P[1]) * f, 3.6, 0, TAU); c.fill(); c.shadowBlur = 0; } });
    }
    objs.forEach((o, i) => {
      const col = COL[o.color] || COL.blue, p = pts[i];
      if (o.kind === "cube") { for (const f of box(o.x, o.y, o.z, .2, col)) { const fp = f.p.map((v) => this.rot(v)); const ux = fp[1][0] - fp[0][0], uy = fp[1][1] - fp[0][1], uz = fp[1][2] - fp[0][2], vx = fp[2][0] - fp[0][0], vy = fp[2][1] - fp[0][1], vz = fp[2][2] - fp[0][2]; const nz = ux * vy - uy * vx, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, L = Math.hypot(nx, ny, nz) || 1; const cen = [0, 1, 2].map((q) => fp.reduce((a, v) => a + v[q], 0) / 4), oc = this.rot([o.x, o.y, o.z]), flip = nx * (cen[0] - oc[0]) + ny * (cen[1] - oc[1]) + nz * (cen[2] - oc[2]) < 0 ? -1 : 1; if (nz * flip < 0 && !wire) continue; const k = .45 + .6 * Math.max(0, flip * (nx * -.35 + ny * .6 + nz * .72) / L); items.push({ z: p[2] + .01, draw: () => { const q = fp.map((v) => this.proj(v)); c.beginPath(); q.forEach((v, j) => (j ? c.lineTo(v[0], v[1]) : c.moveTo(v[0], v[1]))); c.closePath(); if (!wire) { c.fillStyle = shade(col, k); c.fill(); } c.strokeStyle = toon ? "#081320" : shade(col, 1.2); c.lineWidth = 1.2; c.stroke(); } }); } }
      else if (o.kind === "ring") { const poly = ring(.3, this.t * .4 + i).map((v) => this.rot([v[0] + o.x, v[1] + o.y, v[2] + o.z])); items.push({ z: p[2], draw: () => { const q = poly.map((v) => this.proj(v)); c.strokeStyle = shade(col, 1.1); c.lineWidth = 2.4; c.beginPath(); q.forEach((v, j) => (j ? c.lineTo(v[0], v[1]) : c.moveTo(v[0], v[1]))); c.stroke(); } }); }
      else items.push({ z: p[2], draw: () => this.ball(c, p, .24, col, wire, toon) });
      items.push({ z: p[2] + 5, draw: () => { if (this.labels) { const q = this.proj(p); this.label(c, o.label, [q[0], q[1] + Math.max(22, .3 * q[3])]); } } });
    });
  }
  floor(c) {
    c.save(); c.strokeStyle = "rgba(150,190,230,.13)"; c.lineWidth = 1;
    for (let i = -4; i <= 4; i++) {
      const a = this.proj(this.rot([i * .5, -1.9, -2])), b = this.proj(this.rot([i * .5, -1.9, 2])), e = this.proj(this.rot([-2, -1.9, i * .5])), f = this.proj(this.rot([2, -1.9, i * .5]));
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.moveTo(e[0], e[1]); c.lineTo(f[0], f[1]); c.stroke();
    }
    c.restore();
  }
  axes(c) {
    const o = [38, this.h - 34], L = 20; c.save(); c.font = "700 10px system-ui"; c.lineWidth = 2;
    [[[1, 0, 0], "#ff7a7a", "x"], [[0, 1, 0], "#7aff9c", "y"], [[0, 0, 1], "#7ab8ff", "z"]].forEach(([v, col, n]) => { const r = this.rot(v); c.strokeStyle = col; c.fillStyle = col; c.beginPath(); c.moveTo(o[0], o[1]); c.lineTo(o[0] + r[0] * L, o[1] - r[1] * L); c.stroke(); c.fillText(n, o[0] + r[0] * (L + 7) - 3, o[1] - r[1] * (L + 7) + 3); });
    c.restore();
  }
  png() { this.draw(); return this.canvas.toDataURL("image/png"); }
  destroy() { cancelAnimationFrame(this.raf); this.resize.disconnect(); this.io?.disconnect(); }
}
