// v3.4 Formula skills. Each is plain data: a name, what it needs, and how to work out any one part from the rest. An
// administrator can teach Simrah a new one from the app (Administration → Simrah's mind → Teach) with no code. Pure.
import { calc, eq, near, parse, say } from "./num.js";

/** What people write after a number, and what it is worth in the formula's own unit. */
export const UNITS = {
  kg: { "kg|kilograms?|kilos?": 1, "g|grams?": 1e-3, "tonnes?|tons?": 1e3, "mg": 1e-6 }, g: { "g|grams?": 1, "kg|kilograms?": 1e3, "mg": 1e-3 }, N: { "n|newtons?": 1, "kn|kilonewtons?": 1e3 }, m: { "m|met(?:re|er)s?": 1, "cm|centimet(?:re|er)s?": 0.01, "mm|millimet(?:re|er)s?": 1e-3, "km|kilomet(?:re|er)s?": 1e3 },
  s: { "s|secs?|seconds?": 1, "mins?|minutes?": 60, "hours?|hrs?|h": 3600 }, h: { "hours?|hrs?|h": 1, "mins?|minutes?": 1 / 60 }, "m/s": { "m\\/s|ms-1|ms⁻¹|met(?:re|er)s? per second": 1, "km\\/hr?|kmph": 1 / 3.6 }, "m/s²": { "m\\/s²|m\\/s\\^2|m\\/s2|ms-2|ms⁻²|met(?:re|er)s? per second squared": 1 },
  J: { "j|joules?": 1, "kj|kilojoules?": 1e3 }, W: { "w|watts?": 1, "kw|kilowatts?": 1e3 }, V: { "v|volts?": 1 }, A: { "a|amps?|amperes?": 1, "ma": 1e-3 }, "Ω": { "ω|ohms?": 1, "kω|kilohms?": 1e3 }, C: { "c|coulombs?": 1 }, Hz: { "hz|hertz": 1, "khz": 1e3, "mhz": 1e6 }, Pa: { "pa|pascals?|n\\/m²|n\\/m2": 1, "kpa": 1e3 },
  "m²": { "m²|m\\^2|m2|square met(?:re|er)s?|sqm": 1, "cm²|cm\\^2|cm2": 1e-4 }, "m³": { "m³|m\\^3|m3|cubic met(?:re|er)s?": 1, "cm³|cm\\^3|cm3|ml": 1e-6, "litres?|liters?|l": 1e-3 }, "kg/m³": { "kg\\/m³|kg\\/m\\^3|kg\\/m3": 1, "g\\/cm³|g\\/cm\\^3|g\\/cm3": 1e3 }, "°C": { "°c|degrees?(?: celsius)?|°|celsius": 1 }, mol: { "mol|moles?": 1 }, "g/mol": { "g\\/mol": 1 }, dm3: { "dm³|dm\\^3|dm3|litres?|liters?|l": 1, "cm³|cm3|ml": 1e-3 }, "mol/dm³": { "mol\\/dm³|mol\\/dm3|m|molar": 1 },
  "₦": {}, "%": { "%|percent": 1 }, years: { "years?|yrs?": 1 }, units: { "units?|pieces?|items?": 1 }, kWh: { "kwh|units?": 1 }, Ah: { "ah": 1 }, "": {},
};
// name | ways to say it | letter:names:unit ; … | letter = expression ; …
const LIST = `
Newton's second law|F:force|net force:N; m:mass:kg; a:acceleration:m/s²|F=m*a; m=F/a; a=F/m
Weight|W:weight:N; m:mass:kg; g=9.8:gravity|acceleration due to gravity|gravitational field strength:m/s²|W=m*g; m=W/g
Density|D:density:kg/m³; m:mass:kg; V:volume:m³|D=m/V; m=D*V; V=m/D
Pressure|P:pressure:Pa; F:force|weight:N; A:area:m²|P=F/A; F=P*A; A=F/P
Pressure in a liquid|P:pressure:Pa; h:depth|height:m; d=1000:density:kg/m³; g=9.8:gravity:m/s²|P=h*d*g; h=P/(d*g)
Work done|W:work|work done|energy used:J; F:force:N; d:distance|displacement:m|W=F*d; F=W/d; d=W/F
Kinetic energy|E:kinetic energy|ke|k.e:J; m:mass:kg; v:speed|velocity:m/s|E=0.5*m*v^2; m=2*E/v^2; v=sqrt(2*E/m)
Potential energy|E:potential energy|pe|p.e|gravitational potential energy:J; m:mass:kg; h:height:m; g=9.8:gravity:m/s²|E=m*g*h; m=E/(g*h); h=E/(m*g)
Power|P:power:W; W:work|work done|energy:J; t:time:s|P=W/t; W=P*t; t=W/P
Electrical power|P:power|electrical power:W; I:current:A; V:voltage|potential difference|p.d:V|P=I*V; I=P/V; V=P/I
Ohm's law|V:voltage|potential difference|p.d|volts:V; I:current:A; R:resistance|resistor:Ω|V=I*R; I=V/R; R=V/I
Electric charge|Q:charge|quantity of electricity:C; I:current:A; t:time:s|Q=I*t; I=Q/t; t=Q/I
Wave speed|v:speed|velocity|wave speed:m/s; f:frequency:Hz; L:wavelength:m|v=f*L; f=v/L; L=v/f
Period and frequency|T:period:s; f:frequency:Hz|T=1/f; f=1/T
Momentum|p:momentum:kg m/s; m:mass:kg; v:velocity|speed:m/s|p=m*v; m=p/v; v=p/m
Acceleration|a:acceleration|deceleration:m/s²; v:final velocity|final speed|to|reaches|v:m/s; u:initial velocity|initial speed|from|starts at|u:m/s; t:time:s|a=(v-u)/t; v=u+a*t; t=(v-u)/a; u=v-a*t
Distance under acceleration|s:distance|distance covered|distance travelled|displacement:m; u:initial velocity|initial speed|u:m/s; a:acceleration:m/s²; t:time:s|s=u*t+0.5*a*t^2
Heat energy|Q:heat|heat energy|quantity of heat|energy:J; m:mass:kg; c=4200:specific heat capacity|s.h.c:J/kg°C; T:temperature change|change in temperature|temperature rise|rise in temperature:°C|Q=m*c*T; T=Q/(m*c); m=Q/(c*T)
Hooke's law|F:force|load|tension:N; k:spring constant|force constant|elastic constant|stiffness:N/m; e:extension:m|F=k*e; k=F/e; e=F/k
Moles from mass|n:number of moles|moles|amount:mol; m:mass:g; M:molar mass|relative molecular mass|molecular mass:g/mol|n=m/M; m=n*M; M=m/n
Concentration|C:concentration|molarity:mol/dm³; n:number of moles|moles:mol; V:volume:dm3|C=n/V; n=C*V; V=n/C
Boyle's law|Q:new pressure|final pressure:any; P:initial pressure|pressure:any; V:initial volume|volume:any; W:new volume|final volume:any|Q=P*V/W; W=P*V/Q
Body mass index (BMI)|B:bmi|body mass index:; w:weight|mass:kg; h:height|tall:m|B=w/h^2; w=B*h^2
Break-even|N:break even|break-even|break even point|break-even point|units to break even:units; F:fixed cost|fixed costs:₦; p:selling price|price:₦; v:variable cost|variable cost per unit|cost per unit:₦|N=F/(p-v)
Profit margin|M:profit margin|margin:%; p:profit|net profit:₦; s:sales|revenue|turnover:₦|M=p/s*100; p=M*s/100
Straight-line depreciation|D:depreciation|annual depreciation|yearly depreciation:₦; c:cost|purchase price:₦; s=0:scrap value|residual value|salvage value:₦; n:useful life|life|years:years|D=(c-s)/n
Cost of electricity|C:cost|bill|cost of electricity:₦; p:power|appliance|bulb|load:W; h:hours|time:h; r:tariff|rate|cost per kwh|cost per unit|per unit|per kwh:₦|C=p/1000*h*r
Battery backup time|t:backup time|how long|last|hours:h; b:battery|capacity:Ah; V=12:battery voltage|voltage:V; p:load|power:W|t=b*V*0.8/p
Population density|D:population density|density of population:people per km²; p:population:; a:area|land area:km²|D=p/a; p=D*a
`;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
/** One line of the list, or an administrator's formula in the same shape → a skill. Throws a plain message when it is not right. */
export function readSkill(line) {
  const at = line.indexOf("|"), end = line.lastIndexOf("|"); if (at < 1 || end === at) throw new Error("A formula needs a name, its parts and at least one rule."); const name = line.slice(0, at).trim(), vars = {}, rules = {};
  for (const p of line.slice(at + 1, end).split(";")) { const m = /^\s*([A-Za-z])(?:=([\d.]+))?:([^:]+):?(.*)$/.exec(p); if (!m) throw new Error(`I can't read the part "${p.trim()}".`); vars[m[1]] = { names: m[3].split("|").map((s) => s.trim().toLowerCase()).filter(Boolean), unit: m[4].trim(), std: m[2] === undefined ? undefined : Number(m[2]) }; }
  for (const r of line.slice(end + 1).split(";")) { const m = /^\s*([A-Za-z])\s*=\s*(.+)$/.exec(r); if (!m || !vars[m[1]]) throw new Error(`I can't read the rule "${r.trim()}".`); const map = Object.keys(vars), src = code(m[2], map), tree = parse(src, map.map((_, i) => `v${i}q`)); if (!tree) throw new Error(`I can't work out "${m[2].trim()}".`); rules[m[1]] = m[2].trim(); }
  return { name, vars, rules };
}
const code = (e, keys) => e.replace(/\b(sqrt|sin|cos|tan|log|ln|abs|pi)\b|([A-Za-z])/g, (w, f, l) => (f ? f : keys.includes(l) ? `v${keys.indexOf(l)}q` : w)); // letters keep their case (m and M differ)
export const SKILLS = LIST.trim().split("\n").map(readSkill);
const pretty = (e) => e.replace(/\*/g, " × ").replace(/\//g, " ÷ ").replace(/\^2/g, "²").replace(/\^3/g, "³").replace(/sqrt\(/g, "√(").replace(/-/g, " − ").replace(/\+/g, " + ").replace(/0\.5 × /g, "½").replace(/\s+/g, " ");

/** Works a formula out from a question that names what is wanted and gives the rest. */
export function skill({ t, nums }, more = []) {
  if (!nums.length || nums.length > 5) return null; const s = t.replace(/\bat rest\b|\bfrom rest\b/g, "from 0 m/s"), NN = "-?\\d+(?:\\.\\d+)?(?:\\s*[×x*]\\s*10\\^?-?\\d+)?";
  const want = /\b(?:what (?:is|will be|was|are)|find|calculate|determine|work out|how (?:much|many|long|fast|heavy|high)|compute|its|the)\b/.test(t); let best = null;
  for (const sk of [...more, ...SKILLS]) for (const [target, rule] of Object.entries(sk.rules)) {
    const V = sk.vars, ask = V[target].names.filter((n) => n.length > 2 || /^(ke|pe)$/.test(n)).map((n) => new RegExp(`\\b(?:what (?:is|will be|was|are)|find|calculate|determine|work out|compute|its|how (?:much|many)|and)\\s+(?:(?:the|its|his|her|my|a|an|is the)\\s+)*(?:[a-z-]+ (?=${esc(n)}))?${esc(n)}s?\\b(?!\\s*(?:is|of|=)?\\s*-?\\d)`).exec(t) || new RegExp(`^${esc(n)}s?\\b(?!\\s*(?:is|=)\\s*-?\\d)(?! of \\d+(?:\\.\\d+)? ?(?:n|j|w|v|a|pa|ohms?)\\b)`).exec(t)).find(Boolean); if (!ask || !want && ask.index > 0) continue;
    const keys = Object.keys(V).filter((k) => k !== target && rules(rule).includes(k)), val = {}, taken = []; const free = (i, n) => !taken.some(([a, b]) => i < b && i + n > a);
    const grab = (k, rx, unitAt) => { for (const m of s.matchAll(rx)) { const nm = new RegExp(NN).exec(m[0].slice(m[0].search(/-?\d/))), at = m.index + m[0].search(/-?\d/); if (!nm || !free(at, nm[0].length)) continue; const f = unitAt ? unitAt(m) : 1; if (f === null) continue; const raw = nm[0].replace(/\s*[×x*]\s*10\^?/, "e"); val[k] = near(Number(raw) * f); taken.push([at, at + nm[0].length]); return true; } return false; };
    const tables = (k) => Object.entries(UNITS[V[k].unit] || {}), after = (m, k, i) => { const rest = s.slice(m.index + m[0].search(/-?\d/) + new RegExp(NN).exec(m[0].slice(m[0].search(/-?\d/)))[0].length); for (const [u, f] of tables(k)) if (new RegExp(`^\\s*(?:${u})(?![\\w/²³^])`).test(rest)) return f; return tables(k).length && /^\s*[a-zω°µ%]+(?:\/|²|³|\b)/.test(rest) && !/^\s*(?:and|is|with|at|for|of|to|in|by|what|find|if|has|from|over|on|when|the|a|per)\b/.test(rest) ? null : 1; };
    for (const k of keys) for (const n of [...V[k].names].sort((a, b) => b.length - a.length)) if (!(k in val)) grab(k, new RegExp(`\\b${esc(n)}s?\\b(?:\\s*(?:is|of|=|:|was|as|at|being|the|in|a|an|about))*\\s*[₦$]?${NN}`, "g"), (m) => after(m, k));
    for (const k of keys) if (!(k in val)) for (const n of V[k].names) if (!(k in val)) for (const [u, f] of tables(k).length ? tables(k) : [["", 1]]) if (!(k in val) && (u || n.length > 2)) grab(k, new RegExp(`[₦$]?${NN}\\s*(?:${u || "(?:naira )?"})\\s*(?:of |as |in |the |a )*${esc(n)}\\b`, "g"), () => f);
    for (const k of keys) if (!(k in val)) for (const [u, f] of tables(k)) if (!(k in val)) grab(k, new RegExp(`${NN}\\s*(?:${u})(?![\\w/²³^⁻-])`, "g"), () => f);
    for (const k of keys) if (!(k in val) && V[k].std !== undefined) val[k] = V[k].std;
    if (keys.some((k) => !(k in val)) || taken.length !== (s.match(/\d+(?:\.\d+)?/g) || []).length - (s.match(/[×x*]\s*10\^?-?\d+/g) || []).length * 2) continue;
    const all = Object.keys(V), r = calc(code(rule, all), Object.fromEntries(all.map((k, i) => [`v${i}q`, val[k] ?? 0]))); if (r === null) continue; const unit = V[target].unit === "any" ? "" : V[target].unit, U = (v, u) => (u === "₦" ? `₦${say(v)}` : `${say(v, Math.abs(v) < 1 ? 5 : 2)}${u && u !== "any" ? (u === "%" ? "%" : ` ${u}`) : ""}`);
    const score = keys.length * 10 + ask[0].length - keys.filter((k) => V[k].std !== undefined && !taken.length).length; if (best && best.score >= score) continue;
    const sub = pretty(rule).replace(/[A-Za-z](?![a-z])/g, (c) => (c in val ? say(val[c], 5) : c)); const Nm = V[target].names[0];
    best = { score, used: nums.length, skill: sk.name, md: `**${Nm[0].toUpperCase() + Nm.slice(1)} ${eq(r, Math.abs(r) < 1 ? 5 : 2).replace(/ .*/, "")} ${U(r, unit)}**\n\n- ${sk.name}: ${target} = ${pretty(rule)}\n${keys.map((k) => `- ${k} is the ${V[k].names[0]}: ${U(val[k], V[k].unit)}${V[k].std === val[k] ? " (the usual value)" : ""}`).join("\n")}\n- ${target} = ${sub} ${eq(r, Math.abs(r) < 1 ? 5 : 2)}${/^Body mass/.test(sk.name) && target === "B" ? `\n- ${r < 18.5 ? "Below 18.5: underweight" : r < 25 ? "18.5 to 24.9: healthy weight" : r < 30 ? "25 to 29.9: overweight" : "30 or more: obese"}. It is a guide only; it does not suit pregnant women, children or very muscular people.` : ""}` };
  }
  return best;
}
const rules = (e) => (e.replace(/\b(sqrt|sin|cos|tan|log|ln|abs|pi)\b/g, "").match(/[A-Za-z]/g) || []);
