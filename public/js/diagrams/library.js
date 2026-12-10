// v2.22 Simrah's diagram library: clear, labelled scientific and technical diagrams drawn as SVG (crisp at any size,
// themed for light and dark mode through css/v222.css .dg-*). Used by the Practical Hub's workbench and by lessons in
// every school subject, JAMB and IJMB. Geometry is worked out (ray diagrams follow the lens formula, refraction uses
// Snell's law with n = 1.5, graphs are plotted from their equations), so the pictures can be trusted in an exam.
//
//   DIAGRAMS[id] = { title, subject, caption, keys: [keywords], draw: () => svg markup }
//   diagramSvg(id)                      an <svg> element
//   findDiagrams(text, { subject, max }) the best matches for a lesson or practical (by keywords)
const NS = "http://www.w3.org/2000/svg";
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// ---- tiny markup helpers ----
// Text is kept inside the 480-wide canvas: a label that would run off an edge is anchored to that edge instead.
const W = 480, PAD = 6;
const textWidth = (s, c) => String(s).length * (/dg-small/.test(c) ? 5.6 : 6.9);
function fit(x, s, a, c) {
  const w = textWidth(s, c);
  if (a === "start" && x + w > W - PAD) return [W - PAD, "end"];
  if (a === "end" && x - w < PAD) return [PAD, "start"];
  if (a === "middle" && x - w / 2 < PAD) return [PAD, "start"];
  if (a === "middle" && x + w / 2 > W - PAD) return [W - PAD, "end"];
  return [x, a];
}
const T = (x, y, s, a = "middle", c = "dg-label") => { const [fx, fa] = fit(x, s, a, c); return `<text x="${fx}" y="${y}" text-anchor="${fa}" class="${c}">${esc(s)}</text>`; };
/** A label with a leader line from the part (x, y) to the text (tx, ty). */
const L = (x, y, tx, ty, s, a = tx < x ? "end" : "start") => { const [fx, fa] = fit(tx, s, a, "dg-label"); const lx = fa === a ? tx + (a === "end" ? 4 : a === "start" ? -4 : 0) : tx; return `<line class="dg-lead" x1="${x}" y1="${y}" x2="${lx}" y2="${ty - 4}"/><circle class="dg-dot" cx="${x}" cy="${y}" r="2.4"/>${T(fx, ty, s, fa)}`; };
const line = (x1, y1, x2, y2, c = "dg-line") => `<line class="${c}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
const arrowHead = `<defs><marker id="dg-ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="dg-ahead"/></marker></defs>`;
const ray = (x1, y1, x2, y2, c = "dg-ray") => `<line class="${c}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" marker-end="url(#dg-ah)"/>`;
const flow = (d, c = "dg-flow") => `<path class="${c}" d="${d}" marker-end="url(#dg-ah)"/>`;

export const DIAGRAMS = {
  /* ================= Biology ================= */
  "animal-cell": { title: "Animal cell", subject: "biology", caption: "A typical animal cell as seen under the electron microscope. Animal cells have no cell wall, no chloroplasts and only small, temporary vacuoles.",
    keys: ["animal cell", "cell structure", "organelle", "mitochondri", "nucleus", "cytoplasm", "cell membrane", "ribosome", "golgi", "endoplasmic", "eukaryot"],
    draw: () => `<ellipse class="dg-fill-c dg-line" cx="240" cy="150" rx="172" ry="112"/>
<circle class="dg-fill-b dg-line" cx="225" cy="140" r="42"/><circle class="dg-fill-d" cx="236" cy="132" r="13"/>
<path class="dg-thin" d="M268 112 q20 8 14 22 q-6 14 14 22 M270 166 q18 4 10 18 q-8 12 10 20 M262 98 q22 -6 30 10"/>
<g class="dg-fill-a dg-line"><ellipse cx="335" cy="118" rx="30" ry="14" transform="rotate(-18 335 118)"/><ellipse cx="150" cy="215" rx="28" ry="13" transform="rotate(12 150 215)"/></g>
<path class="dg-thin" d="M312 124 q6 -12 12 0 q6 12 12 0 q6 -12 12 0 M128 214 q6 -10 12 0 q6 10 12 0 q6 -10 12 0"/>
<path class="dg-line dg-fill-e" d="M300 196 q30 -10 56 4 M304 207 q28 -9 50 4 M308 218 q24 -8 44 3"/>
<circle class="dg-fill-e dg-line" cx="150" cy="96" r="14"/>
<g class="dg-solid">${[[188, 86], [196, 200], [290, 150], [300, 90], [120, 150], [260, 228], [350, 160], [175, 250]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3"/>`).join("")}</g>
${L(240, 39, 70, 28, "Cell membrane")}${L(236, 132, 60, 120, "Nucleolus")}${L(200, 120, 60, 92, "Nucleus")}${L(150, 96, 60, 64, "Vacuole (small)")}${L(150, 215, 60, 260, "Mitochondrion")}
${L(335, 118, 430, 84, "Mitochondrion")}${L(286, 124, 430, 120, "Rough ER")}${L(330, 205, 430, 214, "Golgi body")}${L(350, 160, 430, 168, "Ribosome")}${L(380, 240, 430, 262, "Cytoplasm")}` },

  "plant-cell": { title: "Plant cell", subject: "biology", caption: "A typical plant (palisade) cell. Unlike animal cells, plant cells have a cellulose cell wall, chloroplasts for photosynthesis and a large permanent vacuole filled with cell sap.",
    keys: ["plant cell", "chloroplast", "cell wall", "vacuole", "cell sap", "cellulose", "palisade"],
    draw: () => `<rect class="dg-fill-wall dg-line" x="80" y="34" width="320" height="236" rx="14"/><rect class="dg-fill-c dg-line" x="90" y="44" width="300" height="216" rx="10"/>
<rect class="dg-fill-e dg-line" x="170" y="90" width="196" height="146" rx="34"/>
<circle class="dg-fill-b dg-line" cx="128" cy="92" r="26"/><circle class="dg-fill-d" cx="134" cy="88" r="8"/>
<g class="dg-fill-g dg-line">${[[122, 172], [124, 226], [210, 62], [290, 62], [372, 120], [370, 210], [240, 250]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="17" ry="9" transform="rotate(${i * 25} ${x} ${y})"/>`).join("")}</g>
<g class="dg-thin">${[[122, 172], [124, 226], [210, 62], [290, 62], [372, 120], [370, 210], [240, 250]].map(([x, y]) => `<line x1="${x - 8}" y1="${y}" x2="${x + 8}" y2="${y}"/>`).join("")}</g>
<ellipse class="dg-fill-a dg-line" cx="150" cy="130" rx="15" ry="8"/>
${L(80, 60, 30, 40, "Cell wall", "start")}${L(90, 150, 30, 150, "Cell membrane", "start")}${L(128, 92, 30, 96, "Nucleus", "start")}
${L(268, 160, 440, 160, "Vacuole (cell sap)", "end")}${L(372, 120, 440, 112, "Chloroplast", "end")}${L(150, 130, 30, 124, "Mitochondrion", "start")}${L(330, 246, 440, 262, "Cytoplasm", "end")}${L(190, 98, 440, 80, "Tonoplast", "end")}` },

  "heart": { title: "The human heart (front view)", subject: "biology", caption: "Deoxygenated blood (blue) enters the right atrium, passes to the right ventricle and is pumped to the lungs. Oxygenated blood (red) returns to the left atrium, then the thick-walled left ventricle pumps it round the body through the aorta.",
    keys: ["heart", "circulat", "ventricle", "atrium", "atria", "aorta", "vena cava", "pulmonary", "valve", "blood vessel", "double circulation"],
    draw: () => `${arrowHead}
<path class="dg-fill-b dg-line" d="M150 84 h78 v62 h-78 z"/><path class="dg-fill-b dg-line" d="M150 150 h78 v58 q-20 40 -60 40 q-22 -6 -18 -40 z"/>
<path class="dg-fill-a dg-line" d="M252 84 h78 v62 h-78 z"/><path class="dg-fill-a dg-line" d="M252 150 h86 v56 q-10 52 -86 56 z"/>
<rect class="dg-fill-a dg-line" x="246" y="150" width="14" height="108" rx="3"/>
<path class="dg-fill-b dg-line" d="M168 84 v-50 h22 v50"/><path class="dg-fill-b dg-line" d="M150 128 h-40 v22 h40"/>
<path class="dg-fill-b dg-line" d="M206 150 v-118 h30 q30 0 30 -16 h20 q0 36 -48 36 h-12 v98"/>
<path class="dg-fill-a dg-line" d="M262 84 v-60 q0 -14 40 -14 h60 v22 h-58 q-18 0 -18 12 v40"/>
<path class="dg-fill-a dg-line" d="M330 100 h52 v18 h-52"/>
<path class="dg-valve" d="M160 148 l14 6 l14 -6 l14 6 M262 148 l14 6 l14 -6 l14 6"/>
${flow("M120 139 h36")}${flow("M179 40 v40")}${flow("M190 170 v34")}${flow("M221 120 v-80")}${flow("M370 109 h-36")}${flow("M300 200 v-90", "dg-flow")}
${T(189, 118, "RA", "middle", "dg-label dg-bold")}${T(189, 186, "RV", "middle", "dg-label dg-bold")}${T(291, 118, "LA", "middle", "dg-label dg-bold")}${T(295, 186, "LV", "middle", "dg-label dg-bold")}
${L(179, 34, 70, 22, "Superior vena cava")}${L(110, 139, 70, 170, "Inferior vena cava")}${L(272, 18, 430, 18, "Aorta")}${L(250, 34, 140, 290, "Pulmonary artery (to lungs)", "end")}
${L(382, 109, 430, 98, "Pulmonary vein")}${L(174, 154, 70, 210, "Tricuspid valve")}${L(276, 154, 430, 150, "Bicuspid (mitral) valve")}${L(253, 230, 430, 234, "Septum")}${L(334, 220, 430, 270, "Thick muscular wall")}` },

  "flower": { title: "Parts of a flower (half-flower)", subject: "biology", caption: "The stamen (anther and filament) is the male part; the carpel or pistil (stigma, style and ovary) is the female part. Pollen lands on the stigma; fertilised ovules become seeds and the ovary becomes the fruit.",
    keys: ["flower", "pollination", "stamen", "anther", "carpel", "pistil", "stigma", "ovary", "petal", "sepal", "fertilisation in plants", "fertilization in plants"],
    draw: () => `<path class="dg-fill-g dg-line" d="M240 300 v-70"/><path class="dg-fill-g dg-line" d="M206 236 q34 -22 68 0 q-34 16 -68 0z"/>
<path class="dg-fill-g dg-line" d="M200 232 q-40 -10 -56 -44 q40 4 60 34z M280 232 q40 -10 56 -44 q-40 4 -60 34z"/>
<path class="dg-fill-p dg-line" d="M214 222 q-70 -30 -92 -130 q70 30 102 118z M266 222 q70 -30 92 -130 q-70 30 -102 118z"/>
<path class="dg-fill-c dg-line" d="M226 226 q-6 -30 0 -40 h28 q6 10 0 40 z"/>
<g class="dg-fill-e dg-line"><ellipse cx="236" cy="210" rx="5" ry="7"/><ellipse cx="244" cy="200" rx="5" ry="7"/></g>
<path class="dg-line" d="M240 186 v-74"/><ellipse class="dg-fill-d dg-line" cx="240" cy="106" rx="14" ry="8"/>
<path class="dg-line" d="M222 220 q-30 -60 -22 -112 M258 220 q30 -60 22 -112"/><g class="dg-fill-y dg-line"><ellipse cx="200" cy="100" rx="9" ry="14"/><ellipse cx="280" cy="100" rx="9" ry="14"/></g>
${L(240, 106, 330, 40, "Stigma")}${L(240, 150, 330, 66, "Style")}${L(240, 212, 400, 226, "Ovary")}${L(244, 200, 400, 196, "Ovule")}
${L(200, 100, 80, 52, "Anther")}${L(212, 150, 80, 90, "Filament")}${L(130, 110, 60, 140, "Petal")}${L(160, 200, 60, 196, "Sepal")}${L(240, 236, 80, 262, "Receptacle")}${L(240, 290, 80, 292, "Stalk (pedicel)")}
${T(400, 150, "Carpel (♀)", "start", "dg-label dg-bold")}${T(40, 22, "Stamen (♂)", "start", "dg-label dg-bold")}` },

  "microscope": { title: "The light microscope", subject: "biology", caption: "Magnification = eyepiece magnification × objective magnification. Focus first with the coarse knob on low power, then use only the fine knob on high power.",
    keys: ["microscope", "magnification", "objective lens", "eyepiece", "slide", "specimen"],
    draw: () => `<path class="dg-fill-c dg-line" d="M150 280 h170 l-12 -26 h-146 z"/>
<path class="dg-fill-c dg-line" d="M290 254 q20 -70 -10 -150 l-26 -10 q24 70 6 160 z"/>
<rect class="dg-fill-e dg-line" x="196" y="56" width="34" height="96" rx="4" transform="rotate(-12 213 104)"/>
<rect class="dg-fill-d dg-line" x="196" y="22" width="26" height="36" rx="3" transform="rotate(-12 209 40)"/>
<path class="dg-fill-c dg-line" d="M206 150 h56 v14 h-56 z"/><g class="dg-fill-d dg-line"><rect x="208" y="164" width="10" height="20" rx="2"/><rect x="226" y="164" width="12" height="26" rx="2"/><rect x="246" y="164" width="10" height="16" rx="2"/></g>
<rect class="dg-fill-c dg-line" x="166" y="196" width="140" height="10" rx="2"/><rect class="dg-fill-e dg-line" x="206" y="192" width="44" height="4"/>
<path class="dg-line" d="M176 196 l20 -6 M296 196 l-20 -6"/><rect class="dg-fill-c dg-line" x="214" y="206" width="28" height="10"/>
<ellipse class="dg-fill-y dg-line" cx="228" cy="236" rx="20" ry="6"/>
<circle class="dg-fill-d dg-line" cx="300" cy="150" r="16"/><circle class="dg-fill-d dg-line" cx="304" cy="186" r="9"/>
${L(209, 30, 90, 26, "Eyepiece lens")}${L(213, 104, 90, 80, "Body tube")}${L(234, 157, 90, 136, "Revolving nosepiece")}${L(232, 185, 90, 172, "Objective lenses")}${L(170, 200, 90, 204, "Stage and clips")}${L(228, 211, 90, 232, "Condenser")}${L(228, 236, 90, 262, "Mirror / lamp")}
${L(300, 150, 400, 130, "Coarse focus knob")}${L(304, 186, 400, 180, "Fine focus knob")}${L(282, 120, 400, 90, "Arm")}${L(260, 276, 400, 274, "Base")}` },

  "digestive-system": { title: "The human digestive system", subject: "biology", caption: "Food passes mouth → oesophagus → stomach → small intestine (duodenum and ileum, where digested food is absorbed) → large intestine (colon, where water is absorbed) → rectum → anus. The liver, gall bladder and pancreas are accessory organs.",
    keys: ["digestive", "digestion", "alimentary", "stomach", "intestine", "oesophagus", "esophagus", "liver", "pancreas", "ileum", "duodenum"],
    draw: () => `<path class="dg-fill-c dg-line" d="M220 20 q20 -6 40 0 q10 20 -20 30 q-30 -10 -20 -30z"/><path class="dg-line dg-tube" d="M240 44 v74"/>
<path class="dg-fill-p dg-line" d="M240 116 q40 -6 66 10 q22 26 -6 52 q-30 20 -56 4 q-14 -12 -4 -26 q18 -6 18 -20 q-8 -10 -18 -20z"/>
<path class="dg-fill-y dg-line" d="M118 118 q50 -18 112 0 q4 30 -20 40 q-60 10 -92 -8 z"/><ellipse class="dg-fill-g dg-line" cx="190" cy="164" rx="10" ry="7"/>
<path class="dg-fill-e dg-line" d="M240 186 q40 2 70 -6 q-4 10 -40 14 q-20 2 -30 -8z"/>
<path class="dg-fill-a dg-line" d="M142 280 v-90 q0 -12 14 -12 h170 q14 0 14 12 v90" fill-opacity=".5"/>
<path class="dg-line dg-tube" d="M182 204 q60 -6 116 0 q10 10 -6 16 q-60 8 -104 0 q-16 8 -4 18 q60 10 108 0 q12 10 -4 18 q-56 10 -100 0 q-12 8 0 16 q30 6 58 2"/>
<path class="dg-line dg-tube" d="M240 280 v18"/>
${L(240, 26, 120, 22, "Mouth")}${L(240, 80, 120, 70, "Oesophagus (gullet)")}${L(150, 130, 60, 110, "Liver")}${L(190, 164, 60, 160, "Gall bladder")}${L(290, 140, 420, 118, "Stomach")}${L(290, 186, 420, 172, "Pancreas")}
${L(240, 230, 420, 220, "Small intestine")}${L(142, 230, 60, 236, "Large intestine (colon)")}${L(240, 284, 120, 288, "Rectum and anus")}` },

  "eye": { title: "The human eye (cross-section)", subject: "biology", caption: "Light is refracted by the cornea and lens to form a real, inverted image on the retina. The ciliary muscles change the shape of the lens to focus (accommodation); the iris controls the size of the pupil.",
    keys: ["eye", "retina", "cornea", "iris", "pupil", "optic nerve", "accommodation", "vision", "long sight", "short sight"],
    draw: () => `<circle class="dg-fill-c dg-line" cx="250" cy="150" r="110"/><path class="dg-fill-e dg-line" d="M150 104 q-34 46 0 92 q-10 -46 0 -92z"/>
<path class="dg-retina" d="M210 48 a110 110 0 0 1 0 204"/><ellipse class="dg-fill-y dg-line" cx="176" cy="150" rx="16" ry="40"/>
<path class="dg-fill-d dg-line" d="M160 98 l12 14 M160 202 l12 -14"/><path class="dg-fill-b dg-line" d="M162 96 q-6 18 4 30 l10 -6 M162 204 q-6 -18 4 -30 l10 6"/>
<path class="dg-fill-d dg-line" d="M356 136 h60 v28 h-60 z"/><circle class="dg-solid" cx="358" cy="150" r="4"/>
${L(140, 150, 50, 150, "Cornea")}${L(162, 110, 60, 92, "Iris")}${L(150, 150, 60, 200, "Pupil")}${L(176, 130, 90, 50, "Lens")}${L(168, 98, 90, 30, "Ciliary muscle")}${L(250, 150, 250, 286, "Vitreous humour", "middle")}
${L(340, 100, 430, 70, "Retina")}${L(358, 150, 430, 120, "Fovea (yellow spot)")}${L(400, 150, 430, 190, "Optic nerve")}${L(320, 236, 430, 250, "Sclera")}` },

  /* ================= Physics ================= */
  "series-parallel-circuit": { title: "Series and parallel circuits", subject: "physics", caption: "In series, the same current flows through every component and the voltages add up. In parallel, each branch has the full supply voltage and the branch currents add up to the total. Ammeters go in series; voltmeters go in parallel.",
    keys: ["circuit", "series", "parallel", "ammeter", "voltmeter", "resistor", "ohm", "current", "potential difference", "electricity", "resistance"],
    draw: () => `${T(120, 22, "Series", "middle", "dg-label dg-bold")}${T(360, 22, "Parallel", "middle", "dg-label dg-bold")}
<path class="dg-wire" d="M40 70 h50 M110 70 h50 M196 70 h4 v170 h-160 v-170"/><g class="dg-wire"><line x1="90" y1="56" x2="90" y2="84"/><line x1="100" y1="62" x2="100" y2="78" stroke-width="5"/></g>
<path class="dg-wire" d="M160 70 l26 -12"/><circle class="dg-solid" cx="160" cy="70" r="3"/>
<g class="dg-fill-y dg-line"><circle cx="40" cy="140" r="14"/><circle cx="200" cy="140" r="14"/></g><path class="dg-line" d="M30 130 l20 20 M50 130 l-20 20 M190 130 l20 20 M210 130 l-20 20"/>
<circle class="dg-fill-c dg-line" cx="120" cy="240" r="14"/>${T(120, 245, "A", "middle", "dg-label dg-bold")}
<path class="dg-wire" d="M280 70 h50 M350 70 h90 v170 h-160 v-170 M280 120 h160 M280 180 h160"/><g class="dg-wire"><line x1="330" y1="56" x2="330" y2="84"/><line x1="340" y1="62" x2="340" y2="78" stroke-width="5"/></g>
<g class="dg-fill-y dg-line"><circle cx="360" cy="120" r="13"/><circle cx="360" cy="180" r="13"/></g><path class="dg-line" d="M351 111 l18 18 M369 111 l-18 18 M351 171 l18 18 M369 171 l-18 18"/>
<circle class="dg-fill-c dg-line" cx="360" cy="240" r="14"/>${T(360, 245, "A", "middle", "dg-label dg-bold")}
<path class="dg-wire" d="M330 180 v40 h0 M390 180 v40"/><circle class="dg-fill-c dg-line" cx="360" cy="220" r="0"/>
<path class="dg-wire" d="M320 150 h80"/><circle class="dg-fill-c dg-line" cx="360" cy="150" r="12"/>${T(360, 155, "V", "middle", "dg-label dg-bold")}<path class="dg-wire" d="M320 120 v30 M400 120 v30"/>
${L(95, 56, 60, 40, "Cell")}${L(172, 62, 200, 40, "Switch")}${L(40, 126, 10, 108, "Lamp", "start")}${L(134, 240, 180, 270, "Ammeter (in series)")}${L(372, 150, 470, 150, "Voltmeter (across)", "end")}${L(372, 180, 470, 200, "Lamps in branches", "end")}` },

  "convex-lens": { title: "Convex lens: object beyond 2F", subject: "physics", caption: "Three rules: a ray parallel to the axis passes through F′; a ray through the optical centre goes straight on; a ray through F leaves parallel. With the object beyond 2F, the image is real, inverted, diminished and between F′ and 2F′ (as in a camera or the eye).",
    keys: ["lens", "convex", "converging", "focal length", "principal focus", "ray diagram", "real image", "magnification", "optics", "refraction of light"],
    draw: () => `${arrowHead}<line class="dg-axis" x1="20" y1="150" x2="460" y2="150"/>
<path class="dg-fill-e dg-line" d="M240 70 q16 80 0 160 q-16 -80 0 -160z"/>
${[[120, "2F"], [180, "F"], [300, "F′"], [360, "2F′"]].map(([x, s]) => `<circle class="dg-solid" cx="${x}" cy="150" r="3"/>${T(x, 168, s)}`).join("")}
<line class="dg-object" x1="90" y1="150" x2="90" y2="100" marker-end="url(#dg-ah)"/><line class="dg-image" x1="340" y1="150" x2="340" y2="183.3" marker-end="url(#dg-ah)"/>
${ray(90, 100, 240, 100)}${ray(240, 100, 340, 183.3)}${ray(90, 100, 240, 150)}${ray(240, 150, 340, 183.3)}${ray(90, 100, 240, 183.3)}${ray(240, 183.3, 400, 183.3)}
${T(90, 92, "Object")}${T(352, 206, "Image (real, inverted, diminished)", "middle")}${T(240, 60, "Convex lens")}${T(450, 142, "Principal axis", "end", "dg-label dg-small")}${T(240, 284, "u = 150 mm, f = 60 mm → v = 100 mm (1/f = 1/u + 1/v)", "middle", "dg-label dg-small")}` },

  "plane-mirror": { title: "Reflection at a plane mirror", subject: "physics", caption: "The angle of incidence equals the angle of reflection, both measured from the normal, and the incident ray, reflected ray and normal lie in the same plane. The image is virtual, upright, the same size and as far behind the mirror as the object is in front.",
    keys: ["reflection", "plane mirror", "angle of incidence", "angle of reflection", "laws of reflection", "normal"],
    draw: () => `${arrowHead}<line class="dg-mirror" x1="80" y1="230" x2="400" y2="230"/><g class="dg-hatch">${Array.from({ length: 16 }, (_, i) => `<line x1="${86 + i * 20}" y1="232" x2="${76 + i * 20}" y2="246"/>`).join("")}</g>
<line class="dg-normal" x1="240" y1="40" x2="240" y2="230"/>${ray(110, 80, 240, 230)}${ray(240, 230, 370, 80)}
<path class="dg-thin" d="M240 180 a50 50 0 0 0 -33 12"/><path class="dg-thin" d="M240 180 a50 50 0 0 1 33 12"/>
${T(218, 172, "i")}${T(262, 172, "r")}${T(240, 30, "Normal")}${T(100, 70, "Incident ray", "start")}${T(380, 70, "Reflected ray", "end")}${T(240, 270, "Plane mirror  ·  ∠i = ∠r", "middle", "dg-label dg-bold")}` },

  "glass-block": { title: "Refraction through a glass block", subject: "physics", caption: "Light bends towards the normal entering glass and away from it leaving. The emergent ray is parallel to the incident ray but shifted sideways (lateral displacement). Refractive index n = sin i / sin r (here i = 55°, r = 33°, n = 1.5).",
    keys: ["refraction", "glass block", "refractive index", "snell", "lateral displacement", "angle of refraction"],
    draw: () => `${arrowHead}<rect class="dg-fill-e dg-line" x="140" y="90" width="200" height="120"/>
<line class="dg-normal" x1="200" y1="40" x2="200" y2="140"/><line class="dg-normal" x1="278" y1="160" x2="278" y2="260"/>
${ray(100, 20, 200, 90)}${ray(200, 90, 278, 210)}${ray(278, 210, 378, 280)}<line class="dg-dash" x1="278" y1="210" x2="348" y2="259"/>
<path class="dg-thin" d="M200 50 a40 40 0 0 0 -33 18"/><path class="dg-thin" d="M200 130 a40 40 0 0 0 22 -6"/>
${T(186, 52, "i")}${T(214, 140, "r")}${T(100, 14, "Incident ray", "start")}${T(392, 286, "Emergent ray", "end")}${T(330, 104, "Glass block (n = 1.5)", "end")}${T(212, 36, "Normal", "start")}${T(320, 252, "lateral displacement", "start", "dg-label dg-small")}` },

  "pendulum": { title: "Simple pendulum", subject: "physics", caption: "The period T is the time for one complete oscillation. For small swings T = 2π√(l/g), so a graph of T² against l is a straight line through the origin with gradient 4π²/g. Time 20 oscillations and divide by 20.",
    keys: ["pendulum", "oscillation", "period", "acceleration due to gravity", "simple harmonic", "bob", "swing"],
    draw: () => `<path class="dg-line" d="M60 280 h120 M110 280 v-250 h150"/><rect class="dg-fill-c dg-line" x="244" y="22" width="40" height="16" rx="3"/>
<line class="dg-line" x1="264" y1="38" x2="264" y2="230"/><line class="dg-dash" x1="264" y1="38" x2="330" y2="216"/>
<circle class="dg-fill-d dg-line" cx="264" cy="240" r="12"/><circle class="dg-fill-c dg-dash" cx="333" cy="224" r="12"/>
<path class="dg-dash" d="M200 226 q64 30 132 -2"/><path class="dg-thin" d="M264 90 a52 52 0 0 0 18 -3"/>
${T(276, 92, "θ", "start")}${L(264, 140, 170, 140, "Length l (to centre of bob)")}${L(264, 240, 170, 260, "Bob")}${L(284, 30, 380, 30, "Clamp / split cork")}${L(110, 180, 40, 180, "Retort stand", "start")}${T(380, 270, "T = 2π√(l / g)", "middle", "dg-label dg-bold")}` },

  "hookes-law": { title: "Hooke's law: stretching a spring", subject: "physics", caption: "Extension e = new length − original length. Within the elastic limit, force is proportional to extension: F = ke, where k is the spring constant (the gradient of the force–extension graph).",
    keys: ["hooke", "spring", "extension", "elastic", "spring constant", "elastic limit", "load"],
    draw: () => `<path class="dg-line" d="M60 280 h120 M110 280 v-250 h130"/><rect class="dg-fill-c dg-line" x="226" y="22" width="30" height="16"/>
<path class="dg-spring" d="M241 38 v10 ${Array.from({ length: 10 }, (_, i) => `l${i % 2 ? -14 : 14} 9`).join(" ")} l7 4.5 v10"/>
<line class="dg-line" x1="241" y1="150" x2="241" y2="166"/><path class="dg-fill-d dg-line" d="M228 166 h26 v12 h-26 z M232 178 h18 v10 h-18 z M232 188 h18 v10 h-18 z"/>
<rect class="dg-fill-y dg-line" x="296" y="30" width="22" height="200"/><g class="dg-thin">${Array.from({ length: 20 }, (_, i) => `<line x1="296" y1="${40 + i * 9.5}" x2="${i % 5 ? 304 : 310}" y2="${40 + i * 9.5}"/>`).join("")}</g>
<line class="dg-dash" x1="250" y1="120" x2="296" y2="120"/><line class="dg-dash" x1="250" y1="150" x2="296" y2="150"/><path class="dg-line" d="M330 120 v30 M326 120 h8 M326 150 h8"/>
${T(338, 140, "e", "start", "dg-label dg-bold")}${L(241, 90, 150, 76, "Spring")}${L(241, 180, 150, 200, "Slotted masses (load)")}${L(307, 200, 400, 210, "Metre rule")}${L(241, 152, 400, 160, "Pointer")}${T(380, 270, "F = k e", "middle", "dg-label dg-bold")}` },

  /* ================= Chemistry ================= */
  "titration": { title: "Acid–base titration", subject: "chemistry", caption: "Run acid from the burette into a known volume of alkali (measured with a pipette) containing a few drops of indicator, swirling, until one drop changes the colour (the end point). Read the burette at eye level from the bottom of the meniscus; repeat until two titres agree within 0.10 cm³.",
    keys: ["titration", "burette", "pipette", "end point", "indicator", "neutralisation", "neutralization", "volumetric", "titre", "acid base", "acid-base", "molarity"],
    draw: () => `<path class="dg-line" d="M60 286 h140 M100 286 v-266 h86"/><rect class="dg-fill-c dg-line" x="178" y="54" width="22" height="14"/>
<rect class="dg-fill-e dg-line" x="200" y="20" width="22" height="170" rx="3"/><rect class="dg-fill-a" x="202" y="56" width="18" height="132" opacity=".55"/>
<g class="dg-thin">${Array.from({ length: 16 }, (_, i) => `<line x1="200" y1="${30 + i * 10}" x2="${i % 5 ? 207 : 212}" y2="${30 + i * 10}"/>`).join("")}</g>
<path class="dg-line" d="M206 190 h10 v10 h-10 z"/><path class="dg-line" d="M196 195 h30"/><path class="dg-line" d="M211 200 v16"/><circle class="dg-solid" cx="211" cy="224" r="3"/>
<path class="dg-fill-c dg-line" d="M196 236 h30 l26 40 q2 8 -6 8 h-70 q-8 0 -6 -8 z"/><path class="dg-fill-p" d="M178 262 h66 l8 12 q2 8 -6 8 h-70 q-8 0 -6 -8 z" opacity=".7"/>
<rect class="dg-fill-w dg-line" x="150" y="284" width="122" height="8"/>
${L(211, 40, 300, 30, "Burette (acid)")}${L(222, 56, 300, 60, "Meniscus (eye level)")}${L(216, 195, 300, 196, "Tap")}${L(240, 270, 330, 250, "Conical flask")}${T(330, 266, "alkali + indicator", "start", "dg-label dg-small")}${L(150, 288, 60, 270, "White tile", "start")}${L(186, 61, 60, 60, "Clamp", "start")}${L(100, 200, 40, 200, "Retort stand", "start")}` },

  "distillation": { title: "Simple distillation", subject: "chemistry", caption: "The mixture is heated; the liquid with the lower boiling point vaporises, the vapour is cooled in the Liebig condenser (cold water enters at the bottom) and collects as the distillate. The thermometer bulb sits level with the side arm to read the vapour's boiling point.",
    keys: ["distillation", "condenser", "liebig", "distillate", "boiling point", "separation of mixtures", "fractional", "separating"],
    draw: () => `<circle class="dg-fill-c dg-line" cx="110" cy="190" r="46"/><path class="dg-fill-a" d="M70 210 a46 46 0 0 0 80 0 z" opacity=".5"/><rect class="dg-fill-c dg-line" x="100" y="100" width="20" height="48"/>
<line class="dg-line" x1="110" y1="60" x2="110" y2="124"/><circle class="dg-fill-a dg-line" cx="110" cy="126" r="4"/><rect class="dg-fill-c dg-line" x="104" y="54" width="12" height="10"/>
<path class="dg-line" d="M120 116 L320 196"/><path class="dg-fill-e dg-line" d="M160 118 L330 186 L322 206 L152 138 z"/>
<path class="dg-line" d="M200 150 v26 h-14 M282 168 v-26 h14"/><path class="dg-fill-c dg-line" d="M316 200 v40 M330 206 v34 M300 240 h46 l-6 46 h-34 z"/><path class="dg-fill-e" d="M304 262 h38 l-3 22 h-32 z" opacity=".7"/>
<path class="dg-flame" d="M110 252 q-14 -16 0 -30 q14 14 0 30z"/><path class="dg-line" d="M80 240 h60 M90 240 v46 M130 240 v46"/>
${L(110, 60, 40, 30, "Thermometer", "start")}${L(110, 200, 30, 200, "Distilling flask", "start")}${L(110, 245, 30, 266, "Heat", "start")}${L(240, 160, 250, 70, "Liebig condenser")}${L(186, 176, 150, 290, "Water in", "end")}${L(296, 142, 380, 110, "Water out")}${L(323, 270, 400, 270, "Distillate")}` },

  "filtration": { title: "Filtration", subject: "chemistry", caption: "Filtration separates an insoluble solid from a liquid. The solid left on the filter paper is the residue; the clear liquid that passes through is the filtrate.",
    keys: ["filtration", "filter", "residue", "filtrate", "insoluble"],
    draw: () => `<path class="dg-line" d="M60 286 h120 M100 286 v-246 h90"/><path class="dg-fill-c dg-line" d="M180 60 h120 l-50 70 v40 h-20 v-40 z"/><path class="dg-fill-w dg-line" d="M190 66 h100 l-50 62 z"/>
<path class="dg-fill-d" d="M216 100 h48 l-24 28 z" opacity=".75"/><path class="dg-fill-c dg-line" d="M200 190 h80 v90 h-80 z"/><rect class="dg-fill-e" x="202" y="240" width="76" height="38" opacity=".7"/>
<circle class="dg-solid" cx="240" cy="176" r="2.5"/><circle class="dg-solid" cx="240" cy="188" r="2"/>
${L(290, 70, 380, 56, "Filter funnel")}${L(270, 80, 380, 86, "Filter paper")}${L(240, 112, 380, 116, "Residue (solid)")}${L(270, 256, 380, 256, "Filtrate")}${L(200, 220, 120, 230, "Beaker", "end")}` },

  "electrolysis": { title: "Electrolysis", subject: "chemistry", caption: "Positive ions (cations) move to the cathode (−) and gain electrons (reduction); negative ions (anions) move to the anode (+) and lose electrons (oxidation). In dilute sulphuric acid, hydrogen forms at the cathode and oxygen at the anode in the ratio 2 : 1.",
    keys: ["electrolysis", "electrode", "anode", "cathode", "electrolyte", "cation", "anion", "electroplating", "faraday"],
    draw: () => `<path class="dg-fill-c dg-line" d="M120 120 h240 v150 h-240 z"/><rect class="dg-fill-e" x="122" y="140" width="236" height="128" opacity=".6"/>
<rect class="dg-fill-d dg-line" x="174" y="90" width="14" height="150"/><rect class="dg-fill-d dg-line" x="292" y="90" width="14" height="150"/>
<path class="dg-wire" d="M181 90 v-50 h56 M243 40 h56 v50"/><g class="dg-wire"><line x1="237" y1="32" x2="237" y2="48" stroke-width="5"/><line x1="245" y1="24" x2="245" y2="56"/></g>${T(228, 64, "−", "middle", "dg-label dg-bold")}${T(256, 64, "+", "middle", "dg-label dg-bold")}
<g class="dg-bubble">${[[170, 200], [192, 180], [168, 160], [194, 150], [290, 190], [310, 170]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4"/>`).join("")}</g>
${T(160, 112, "Cathode (−)", "end", "dg-label dg-bold")}${T(320, 112, "Anode (+)", "start", "dg-label dg-bold")}${T(222, 18, "Battery (d.c.)", "middle")}
${L(240, 230, 240, 292, "Electrolyte (ions free to move)", "middle")}${L(194, 160, 70, 170, "Cations gain e⁻", "end")}${L(310, 170, 420, 180, "Anions lose e⁻", "start")}` },

  "atom-bohr": { title: "Structure of an atom (carbon)", subject: "chemistry", caption: "The nucleus holds protons (+) and neutrons (no charge); electrons (−) occupy shells around it. Carbon has atomic number 6 and mass number 12: 6 protons, 6 neutrons and 6 electrons arranged 2, 4.",
    keys: ["atom", "atomic structure", "proton", "neutron", "electron", "shell", "electronic configuration", "atomic number", "mass number", "bohr"],
    draw: () => `<circle class="dg-orbit" cx="240" cy="150" r="62"/><circle class="dg-orbit" cx="240" cy="150" r="112"/>
<g>${[[-9, -8, "p"], [8, -9, "n"], [-11, 6, "n"], [5, 7, "p"], [0, -1, "p"], [14, 1, "n"], [-4, 15, "p"], [10, 14, "n"], [-14, -3, "p"], [-2, -15, "n"], [17, -10, "p"], [3, 24, "n"]].map(([x, y, k]) => `<circle class="${k === "p" ? "dg-fill-a" : "dg-fill-d"} dg-line" cx="${240 + x}" cy="${150 + y}" r="8"/>`).join("")}</g>
<g class="dg-fill-b dg-line">${[0, 180].map((a) => `<circle cx="${240 + 62 * Math.cos((a * Math.PI) / 180)}" cy="${150 + 62 * Math.sin((a * Math.PI) / 180)}" r="7"/>`).join("")}${[45, 135, 225, 315].map((a) => `<circle cx="${(240 + 112 * Math.cos((a * Math.PI) / 180)).toFixed(1)}" cy="${(150 + 112 * Math.sin((a * Math.PI) / 180)).toFixed(1)}" r="7"/>`).join("")}</g>
${L(232, 142, 60, 60, "Proton (+)")}${L(248, 141, 420, 60, "Neutron (0)")}${L(302, 150, 420, 150, "1st shell: 2 electrons")}${L(319, 229, 420, 262, "2nd shell: 4 electrons")}${T(240, 290, "¹²₆C · 6p, 6n, 6e⁻ · configuration 2, 4", "middle", "dg-label dg-bold")}` },

  /* ================= Geography ================= */
  "water-cycle": { title: "The water (hydrological) cycle", subject: "geography", caption: "The sun heats the sea: water evaporates (and transpires from plants), the vapour rises, cools and condenses into clouds, then falls as precipitation. It returns to the sea as surface run-off in rivers or soaks in (infiltration) to become groundwater.",
    keys: ["water cycle", "hydrological", "evaporation", "condensation", "precipitation", "rainfall", "transpiration", "run-off", "runoff", "infiltration", "groundwater"],
    draw: () => `${arrowHead}<circle class="dg-sun" cx="420" cy="44" r="24"/><path class="dg-fill-e" d="M0 230 h220 q40 0 60 20 v50 h-280 z"/>
<path class="dg-fill-g dg-line" d="M200 300 L330 110 L400 180 L480 120 V300 z"/><path class="dg-fill-c" d="M330 110 l18 26 l-36 0 z"/>
<path class="dg-cloud" d="M150 70 a22 22 0 0 1 40 -10 a26 26 0 0 1 46 12 a18 18 0 0 1 0 34 h-86 a18 18 0 0 1 0 -36z"/><path class="dg-cloud" d="M300 60 a18 18 0 0 1 34 -8 a22 22 0 0 1 38 10 a15 15 0 0 1 0 28 h-72 a15 15 0 0 1 0 -30z"/>
<g class="dg-rain">${Array.from({ length: 8 }, (_, i) => `<line x1="${314 + i * 8}" y1="96" x2="${308 + i * 8}" y2="112"/>`).join("")}</g>
${flow("M80 220 v-120")}${flow("M120 220 v-120")}${flow("M250 84 h40")}${flow("M340 120 q10 40 -20 80 q-40 60 -110 50", "dg-flow dg-water")}${flow("M300 240 q-30 40 -120 40", "dg-flow dg-dashflow")}
<path class="dg-fill-g dg-line" d="M444 300 v-50 M444 250 q-18 -6 -10 -26 q12 -14 22 0 q12 18 -12 26z"/>${flow("M452 220 v-60", "dg-flow dg-dashflow")}
${T(64, 150, "Evaporation", "end")}${T(270, 74, "Condensation")}${T(340, 140, "Precipitation", "start")}${T(220, 236, "Surface run-off", "middle")}${T(160, 292, "Infiltration → groundwater", "middle", "dg-label dg-small")}${T(464, 196, "Transpiration", "end", "dg-label dg-small")}${T(60, 266, "Sea / ocean", "middle", "dg-label dg-bold")}${T(420, 84, "Sun's heat", "middle")}` },

  "volcano": { title: "Cross-section of a composite volcano", subject: "geography", caption: "Magma rises from the magma chamber through the main vent and erupts as lava, ash and gases. A composite (strato) volcano is built of alternating layers of ash and lava; side (parasitic) cones form where magma escapes through secondary vents.",
    keys: ["volcano", "volcanic", "magma", "lava", "crater", "vent", "eruption", "igneous", "tectonic"],
    draw: () => `<path class="dg-fill-g dg-line" d="M20 270 L190 70 h40 L420 270 z"/><path class="dg-thin" d="M70 230 L200 92 M110 250 L206 120 M330 230 L222 100 M370 250 L230 130"/>
<path class="dg-fill-a dg-line" d="M200 74 v176 q-60 10 -70 40 h160 q-10 -30 -70 -40 v-176 z"/><ellipse class="dg-fill-a dg-line" cx="210" cy="282" rx="96" ry="18"/>
<path class="dg-fill-a dg-line" d="M206 190 L300 160 L312 172 L216 206 z"/><path class="dg-fill-g dg-line" d="M290 166 l20 -26 l20 26"/>
<path class="dg-lava" d="M224 74 q30 40 40 110 M190 74 q-20 30 -46 64"/><path class="dg-ash" d="M190 66 q-30 -40 0 -54 q20 -20 40 0 q30 10 10 54z"/>
${L(210, 282, 340, 290, "Magma chamber")}${L(210, 160, 70, 130, "Main vent")}${L(210, 72, 80, 50, "Crater")}${L(214, 30, 340, 26, "Ash cloud and gases")}${L(250, 140, 400, 120, "Lava flow")}${L(310, 150, 420, 170, "Side vent / parasitic cone")}${L(100, 240, 30, 210, "Layers of ash and lava", "start")}` },

  "river-meander": { title: "River meanders and ox-bow lakes", subject: "geography", caption: "In a meander, the fastest current swings to the outside of the bend, eroding a river cliff; slower water on the inside deposits a slip-off slope. As the neck narrows, a flood cuts through it and the abandoned loop becomes an ox-bow lake.",
    keys: ["river", "meander", "ox-bow", "oxbow", "erosion", "deposition", "flood plain", "floodplain", "river cliff", "slip-off"],
    draw: () => `${arrowHead}<path class="dg-water-band" d="M20 60 q120 -10 140 80 q20 90 140 80 q110 -10 160 -90"/>
<path class="dg-oxbow" d="M300 220 q80 0 80 -50 q0 -40 -60 -40"/>
${flow("M60 54 q60 -2 90 40", "dg-flow")}${L(170, 150, 60, 200, "River cliff (erosion on the outside)")}${L(130, 128, 40, 120, "Slip-off slope (deposition inside)", "start")}${L(380, 170, 440, 250, "Ox-bow lake", "end")}${T(240, 40, "Flood plain", "middle", "dg-label dg-bold")}${T(420, 280, "Fast current on the outer bend", "end", "dg-label dg-small")}` },

  "globe-latlong": { title: "Latitude and longitude", subject: "geography", caption: "Lines of latitude run east–west and measure distance north or south of the Equator (0°); lines of longitude run from pole to pole and measure distance east or west of the Prime (Greenwich) Meridian (0°). Nigeria lies roughly between 4° and 14° N and 3° and 15° E.",
    keys: ["latitude", "longitude", "equator", "meridian", "greenwich", "tropic", "arctic circle", "hemisphere", "time zone", "globe"],
    draw: () => `<circle class="dg-fill-e dg-line" cx="240" cy="150" r="120"/>
${[["Arctic Circle 66½°N", 66.5], ["Tropic of Cancer 23½°N", 23.5], ["Equator 0°", 0], ["Tropic of Capricorn 23½°S", -23.5], ["Antarctic Circle 66½°S", -66.5]].map(([s, d]) => { const y = 150 - 120 * Math.sin((d * Math.PI) / 180), w = 120 * Math.cos((d * Math.PI) / 180); return `<ellipse class="${d === 0 ? "dg-line dg-bold" : "dg-dash"}" cx="240" cy="${y.toFixed(1)}" rx="${w.toFixed(1)}" ry="${(w * 0.12).toFixed(1)}" fill="none"/>${T(370, y + 4, s, "start", "dg-label dg-small")}`; }).join("")}
${[0, 30, 60].map((a) => `<ellipse class="${a === 0 ? "dg-line" : "dg-thin"}" cx="240" cy="150" rx="${(120 * Math.sin(((90 - a) * Math.PI) / 180) * (a ? 1 : 0.02)).toFixed(1)}" ry="120" fill="none"/>`).join("")}<line class="dg-line dg-bold" x1="240" y1="30" x2="240" y2="270"/>
${T(240, 22, "North Pole 90°N")}${T(240, 290, "South Pole 90°S")}${T(110, 26, "Prime Meridian 0°", "middle", "dg-label dg-small")}<line class="dg-lead" x1="150" y1="30" x2="236" y2="60"/>` },

  /* ================= Mathematics ================= */
  "pythagoras": { title: "Pythagoras' theorem", subject: "mathematics", caption: "In a right-angled triangle the square on the hypotenuse equals the sum of the squares on the other two sides: c² = a² + b². Here 3² + 4² = 9 + 16 = 25 = 5².",
    keys: ["pythagoras", "pythagorean", "hypotenuse", "right angle", "right-angled triangle", "right angled triangle"],
    draw: () => { const s = 24, A = [150, 190], B = [150 + 4 * s, 190], C = [150, 190 - 3 * s];
      return `<polygon class="dg-fill-c dg-line" points="${A} ${B} ${C}"/><polygon class="dg-fill-e dg-line" points="${A} ${B} ${B[0]},${A[1] + 4 * s} ${A[0]},${A[1] + 4 * s}" opacity=".9"/>
<polygon class="dg-fill-y dg-line" points="${A} ${C} ${C[0] - 3 * s},${C[1]} ${A[0] - 3 * s},${A[1]}"/>
<polygon class="dg-fill-p dg-line" points="${C} ${B} ${B[0] + 3 * s},${B[1] - 4 * s} ${C[0] + 3 * s},${C[1] - 4 * s}"/>
<path class="dg-line" d="M150 176 h14 v14"/>${T(114, 158, "a² = 9", "middle", "dg-label dg-bold")}${T(198, 242, "b² = 16", "middle", "dg-label dg-bold")}${T(234, 110, "c² = 25", "middle", "dg-label dg-bold")}${T(156, 160, "a = 3", "start", "dg-label dg-small")}${T(198, 184, "b = 4", "middle", "dg-label dg-small")}${T(206, 146, "c = 5", "start", "dg-label dg-small")}${T(400, 290, "c² = a² + b²", "end", "dg-label dg-bold")}`; } },

  "circle-parts": { title: "Parts of a circle", subject: "mathematics", caption: "Radius (centre to circumference), diameter (= 2 × radius), chord (a line joining two points on the circle), tangent (touches the circle at one point and is perpendicular to the radius there), arc, sector (between two radii) and segment (between a chord and an arc).",
    keys: ["circle", "radius", "diameter", "chord", "tangent", "arc", "sector", "segment", "circumference", "circle theorem"],
    draw: () => { const c = [220, 150], r = 110, pt = (a) => [c[0] + r * Math.cos((a * Math.PI) / 180), c[1] - r * Math.sin((a * Math.PI) / 180)].map((v) => +v.toFixed(1));
      const [p30, p90, p200, p250, p300, p340] = [30, 90, 200, 250, 300, 340].map(pt);
      return `<path class="dg-fill-y" d="M${c} L${p30} A${r} ${r} 0 0 0 ${p90} Z"/><path class="dg-fill-p" d="M${p250} A${r} ${r} 0 0 0 ${p300} Z" opacity=".8"/>
<circle class="dg-line" cx="${c[0]}" cy="${c[1]}" r="${r}" fill="none"/><circle class="dg-solid" cx="${c[0]}" cy="${c[1]}" r="3.5"/>${T(c[0] - 8, c[1] + 18, "O")}
<line class="dg-line" x1="${c[0]}" y1="${c[1]}" x2="${p30[0]}" y2="${p30[1]}"/><line class="dg-line" x1="${c[0]}" y1="${c[1]}" x2="${p90[0]}" y2="${p90[1]}"/>
<line class="dg-line" x1="${pt(160)[0]}" y1="${pt(160)[1]}" x2="${p340[0]}" y2="${p340[1]}"/><line class="dg-line" x1="${p250[0]}" y1="${p250[1]}" x2="${p300[0]}" y2="${p300[1]}"/>
<line class="dg-line" x1="${p200[0] - 60 * Math.sin((200 * Math.PI) / 180)}" y1="${p200[1] - 60 * Math.cos((200 * Math.PI) / 180)}" x2="${p200[0] + 60 * Math.sin((200 * Math.PI) / 180)}" y2="${p200[1] + 60 * Math.cos((200 * Math.PI) / 180)}"/>
${L(250, 110, 380, 60, "Radius")}${L(330, 186, 400, 200, "Diameter")}${L(260, 154, 400, 110, "Sector")}${L(244, 248, 380, 280, "Segment")}${L(220, 258, 120, 290, "Chord", "end")}${L(p200[0] - 30, p200[1] + 8, 40, 120, "Tangent", "start")}${L(p90[0] + 40, p90[1] + 8, 380, 30, "Arc")}`; } },

  "quadratic-graph": { title: "Graph of y = x² − 2x − 3", subject: "mathematics", caption: "The roots (where the curve cuts the x-axis) are x = −1 and x = 3, the y-intercept is −3, and the turning point (minimum) is at (1, −4), on the line of symmetry x = 1.",
    keys: ["quadratic", "parabola", "roots", "turning point", "graph of", "x-intercept", "line of symmetry", "minimum point", "curve"],
    draw: () => { const X = (x) => 60 + (x + 3) * 45, Y = (y) => 250 - (y + 5) * 18; const pts = []; for (let x = -2.4; x <= 4.41; x += 0.1) pts.push(`${X(x).toFixed(1)},${Y(x * x - 2 * x - 3).toFixed(1)}`);
      return `<g class="dg-grid">${Array.from({ length: 9 }, (_, i) => `<line x1="${X(i - 3)}" y1="${Y(-5)}" x2="${X(i - 3)}" y2="${Y(8)}"/>`).join("")}${Array.from({ length: 14 }, (_, i) => `<line x1="${X(-3)}" y1="${Y(i - 5)}" x2="${X(5)}" y2="${Y(i - 5)}"/>`).join("")}</g>
<line class="dg-axis" x1="${X(-3)}" y1="${Y(0)}" x2="${X(5)}" y2="${Y(0)}"/><line class="dg-axis" x1="${X(0)}" y1="${Y(-5)}" x2="${X(0)}" y2="${Y(8)}"/>
${[-2, -1, 1, 2, 3, 4].map((x) => T(X(x), Y(0) + 14, String(x), "middle", "dg-label dg-small")).join("")}${[-4, -2, 2, 4, 6].map((y) => T(X(0) - 6, Y(y) + 4, String(y), "end", "dg-label dg-small")).join("")}
<polyline class="dg-curve" points="${pts.join(" ")}"/><line class="dg-dash" x1="${X(1)}" y1="${Y(-5)}" x2="${X(1)}" y2="${Y(8)}"/>
${[[-1, 0], [3, 0], [0, -3], [1, -4]].map(([x, y]) => `<circle class="dg-solid" cx="${X(x)}" cy="${Y(y)}" r="4"/>`).join("")}
${L(X(-1), Y(0), 60, 30, "Root x = −1", "start")}${L(X(3), Y(0), 440, 40, "Root x = 3", "end")}${L(X(1), Y(-4), 420, 260, "Minimum (1, −4)", "end")}${L(X(0), Y(-3), 60, 262, "y-intercept −3", "start")}${T(X(1) + 6, Y(7.5), "x = 1", "start", "dg-label dg-small")}${T(X(5) - 4, Y(0) - 6, "x", "end")}${T(X(0) + 8, Y(8) + 10, "y", "start")}`; } },

  "sohcahtoa": { title: "Trigonometric ratios (SOH CAH TOA)", subject: "mathematics", caption: "For the angle θ in a right-angled triangle: sin θ = opposite ÷ hypotenuse, cos θ = adjacent ÷ hypotenuse, tan θ = opposite ÷ adjacent. The hypotenuse is always the longest side, opposite the right angle.",
    keys: ["trigonometry", "sine", "cosine", "tangent ratio", "sohcahtoa", "sin", "cos", "tan", "angle of elevation", "angle of depression", "bearing"],
    draw: () => `<polygon class="dg-fill-c dg-line" points="80,240 380,240 380,60"/><path class="dg-line" d="M364 240 v-16 h16"/><path class="dg-thin" d="M140 240 a60 60 0 0 0 -8 -34"/>
${T(150, 228, "θ", "start", "dg-label dg-bold")}${T(230, 262, "Adjacent", "middle")}${T(392, 154, "Opposite", "start")}${T(210, 136, "Hypotenuse", "middle")}
${T(60, 40, "sin θ = Opposite / Hypotenuse  (SOH)", "start", "dg-label dg-bold")}${T(60, 62, "cos θ = Adjacent / Hypotenuse  (CAH)", "start", "dg-label dg-bold")}${T(60, 84, "tan θ = Opposite / Adjacent  (TOA)", "start", "dg-label dg-bold")}` },

  "parallel-lines": { title: "Angles and parallel lines", subject: "mathematics", caption: "When a transversal cuts two parallel lines: corresponding angles are equal (F shape), alternate angles are equal (Z shape), and co-interior (allied) angles add up to 180° (C or U shape). Vertically opposite angles are equal.",
    keys: ["parallel lines", "transversal", "alternate angle", "corresponding angle", "co-interior", "allied angle", "vertically opposite", "angles on a straight line"],
    draw: () => `<line class="dg-line" x1="40" y1="100" x2="440" y2="100"/><line class="dg-line" x1="40" y1="210" x2="440" y2="210"/><path class="dg-line" d="M226 104 l8 -4 l-8 -4 M226 214 l8 -4 l-8 -4"/>
<line class="dg-line" x1="150" y1="20" x2="330" y2="290"/>
<path class="dg-fill-y" d="M203 100 L231 100 A28 28 0 0 1 218.5 123.3 Z"/><path class="dg-fill-y" d="M276.3 210 L304 210 A28 28 0 0 1 291.6 233.3 Z"/>
<path class="dg-fill-p" d="M276.3 210 L248 210 A28 28 0 0 1 260.5 186.7 Z"/>
${T(250, 128, "a", "start", "dg-label dg-bold")}${T(320, 238, "b", "start", "dg-label dg-bold")}${T(238, 196, "c", "end", "dg-label dg-bold")}
${T(40, 260, "a = b (corresponding)", "start")}${T(40, 280, "a = c (alternate)", "start")}${T(440, 280, "co-interior angles add to 180°", "end")}` },

  /* ================= Economics ================= */
  "demand-supply": { title: "Demand, supply and equilibrium", subject: "economics", caption: "Demand slopes down (people buy more at lower prices); supply slopes up (firms offer more at higher prices). Where they cross is the equilibrium price P* and quantity Q*. Above P* there is excess supply (a surplus); below it, excess demand (a shortage).",
    keys: ["demand", "supply", "equilibrium", "price mechanism", "market", "surplus", "shortage", "elasticity", "law of demand"],
    draw: () => `<line class="dg-axis" x1="70" y1="40" x2="70" y2="260"/><line class="dg-axis" x1="70" y1="260" x2="440" y2="260"/>
<line class="dg-curve" x1="100" y1="60" x2="400" y2="240"/><line class="dg-curve dg-curve2" x1="100" y1="240" x2="400" y2="60"/>
<line class="dg-dash" x1="70" y1="150" x2="250" y2="150"/><line class="dg-dash" x1="250" y1="150" x2="250" y2="260"/><circle class="dg-solid" cx="250" cy="150" r="5"/>
${T(410, 246, "D", "start", "dg-label dg-bold")}${T(410, 60, "S", "start", "dg-label dg-bold")}${T(262, 144, "E (equilibrium)", "start")}${T(62, 154, "P*", "end", "dg-label dg-bold")}${T(250, 276, "Q*")}${T(40, 40, "Price", "middle")}${T(440, 284, "Quantity", "end")}
<line class="dg-thin" x1="140" y1="100" x2="350" y2="100"/>${T(245, 94, "surplus above P*", "middle", "dg-label dg-small")}<line class="dg-thin" x1="150" y1="200" x2="350" y2="200"/>${T(250, 216, "shortage below P*", "middle", "dg-label dg-small")}` },
};

export const DIAGRAM_LIST = Object.entries(DIAGRAMS).map(([id, d]) => ({ id, title: d.title, subject: d.subject }));

/** One diagram as an <svg>. */
export function diagramSvg(id) {
  const d = DIAGRAMS[id];
  if (!d) return null;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 480 300");
  svg.setAttribute("class", "dg");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `${d.title}. ${d.caption}`);
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  try { svg.innerHTML = `<title>${esc(d.title)}</title>${d.draw()}`; } catch { svg.innerHTML = `<title>${esc(d.title)}</title>${T(240, 150, d.title)}`; }
  return svg;
}

const SUBJECT_HINTS = { biology: /bio|life|health|agric|anatomy|physiology|basic science/i, physics: /phys|basic science|technology/i, chemistry: /chem|basic science/i, geography: /geog|social|environment/i, mathematics: /math|further|numer|statistic/i, economics: /econ|commerce|business|account/i };
const escRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Whole words only: "classification" must never match the "cation" of electrolysis (v2.24 fix).
const keyRx = new Map();
const hasKey = (text, k) => { if (!keyRx.has(k)) keyRx.set(k, new RegExp(`(^|[^a-z])${escRx(k)}`, "i")); return keyRx.get(k).test(text); };
/** Which subject a free-text subject or course name is, or "" when it doesn't say. */
const subjectOf = (s) => Object.entries(SUBJECT_HINTS).filter(([, re]) => re.test(String(s || ""))).map(([k]) => k);
/**
 * The diagrams that fit a lesson (or a practical, or a subject's topic list), most relevant first.
 * v2.24 stricter, so a lesson never shows a diagram of something else:
 *   - a key must appear as a whole word in the TITLE (the lesson's own topic), not just somewhere in its body;
 *   - when the subject is known, the diagram must belong to it (a biology lesson never gets a chemistry diagram);
 *   - the body only breaks ties.
 */
export function findDiagrams(text, { title = "", subject = "", max = 2 } = {}) {
  const body = ` ${String(text || "").toLowerCase()} `, head = ` ${String(title || "").toLowerCase()} `;
  const subs = subjectOf(subject);
  const scored = [];
  for (const [id, d] of Object.entries(DIAGRAMS)) {
    if (subs.length && !subs.includes(d.subject)) continue;
    const inTitle = d.keys.filter((k) => hasKey(head, k)).length;
    if (!inTitle) continue;
    const inBody = d.keys.filter((k) => hasKey(body, k)).length;
    scored.push([id, inTitle * 3 + Math.min(4, inBody)]);
  }
  return scored.sort((a, b) => b[1] - a[1]).slice(0, max).map(([id]) => id);
}
/** v2.24 the practical drawings (public/js/practicals/diagrams.js ids) that have an accurate library diagram. */
export const PRACTICAL_DIAGRAM = { titration: "titration", still: "distillation", filter: "filtration", electrolysis: "electrolysis", pendulum: "pendulum", spring: "hookes-law", lens: "convex-lens", circuit: "series-parallel-circuit", microscope: "microscope" };

/** A ready figure: the diagram, its title and caption, with zoom (tap to enlarge) handled by the caller's CSS/JS. */
export function diagramFigure(id, { onOpen } = {}) {
  const d = DIAGRAMS[id];
  const svg = diagramSvg(id);
  if (!svg) return null;
  const fig = document.createElement("figure");
  fig.className = "dg-figure";
  fig.dataset.diagram = id;
  const cap = document.createElement("figcaption");
  cap.innerHTML = `<b>${esc(d.title)}</b><span>${esc(d.caption)}</span>`;
  const zoom = document.createElement("button");
  zoom.type = "button"; zoom.className = "dg-zoom"; zoom.setAttribute("aria-label", `Enlarge: ${d.title}`); zoom.textContent = "⤢";
  zoom.addEventListener("click", () => (onOpen ? onOpen(id) : openDiagram(id)));
  svg.addEventListener("click", () => (onOpen ? onOpen(id) : openDiagram(id)));
  fig.append(svg, zoom, cap);
  return fig;
}

/** Full-screen viewer with zoom and pan (pinch, wheel, buttons, drag), and a labels on/off switch for self-testing. */
export function openDiagram(id) {
  const d = DIAGRAMS[id];
  if (!d) return;
  const back = document.createElement("div");
  back.className = "dg-viewer";
  back.setAttribute("role", "dialog"); back.setAttribute("aria-modal", "true"); back.setAttribute("aria-label", d.title);
  back.innerHTML = `<div class="dg-v-top"><b>${esc(d.title)}</b><span class="dg-v-tools"><button type="button" data-z="-" aria-label="Zoom out">−</button><button type="button" data-z="0" aria-label="Reset zoom">100%</button><button type="button" data-z="+" aria-label="Zoom in">+</button><button type="button" data-l aria-pressed="true">Labels</button><button type="button" data-x aria-label="Close">✕</button></span></div><div class="dg-v-stage"></div><p class="dg-v-cap">${esc(d.caption)}</p>`;
  const stage = back.querySelector(".dg-v-stage");
  const svg = diagramSvg(id);
  stage.append(svg);
  let z = 1, x = 0, y = 0;
  const set = () => { svg.style.transform = `translate(${x}px, ${y}px) scale(${z})`; back.querySelector("[data-z='0']").textContent = `${Math.round(z * 100)}%`; };
  const zoomBy = (f) => { z = Math.max(1, Math.min(5, z * f)); if (z === 1) { x = 0; y = 0; } set(); };
  back.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) { if (e.target === back) close(); return; }
    if (b.dataset.x !== undefined) close();
    else if (b.dataset.l !== undefined) { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(on)); stage.classList.toggle("dg-nolabels", !on); }
    else if (b.dataset.z === "+") zoomBy(1.4); else if (b.dataset.z === "-") zoomBy(1 / 1.4); else { z = 1; x = 0; y = 0; set(); }
  });
  stage.addEventListener("wheel", (e) => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
  const pts = new Map(); let pinch = 0, start = null;
  stage.addEventListener("pointerdown", (e) => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); start = [e.clientX - x, e.clientY - y]; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  stage.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()]; const dd = Math.hypot(a[0] - b[0], a[1] - b[1]); zoomBy(dd / pinch); pinch = dd; }
    else if (pts.size === 1 && z > 1 && start) { x = e.clientX - start[0]; y = e.clientY - start[1]; set(); }
  });
  const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; };
  stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
  // Labels quiz: with labels off, tap a dot to reveal its name.
  stage.addEventListener("click", (e) => { if (!stage.classList.contains("dg-nolabels")) return; const t = e.target.closest(".dg-dot"); if (!t) return; let n = t.nextElementSibling; if (n?.tagName === "text") n.classList.toggle("dg-peek"); });
  const onKey = (e) => { if (e.key === "Escape") close(); if (e.key === "+" || e.key === "=") zoomBy(1.4); if (e.key === "-") zoomBy(1 / 1.4); };
  const prev = document.activeElement;
  function close() { back.remove(); document.removeEventListener("keydown", onKey); document.documentElement.classList.remove("dg-open"); prev?.focus?.(); }
  document.addEventListener("keydown", onKey);
  document.documentElement.classList.add("dg-open");
  document.body.append(back);
  back.querySelector("[data-x]").focus();
}
