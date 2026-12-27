// v3.4 Sums told in words, worked out step by step on the phone: percentages, prices, sharing, stories, travel, interest,
// savings, loans, tax, proportion. Every solver must use every number in the question, or it says nothing: a wrong answer
// is worse than none. Pure.
import { eq, frac, gcd, isRound, near, round, say } from "./num.js";

const NUM = "([₦$£€]?\\s?-?\\d+(?:\\.\\d+)?(?:\\s*[×*]\\s*\\d+(?:\\.\\d+)?)?)";
export const val = (s) => { const t = String(s).replace(/[₦$£€\s]/g, "").split(/[×*]/).map(Number); return near(t.reduce((a, b) => a * b, 1)); };
/** An amount of money: whole, or with both decimal places. */
export const kobo = (v, d) => { const r = round(v, 2); return Number.isInteger(r) ? say(r, d) : r.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
/** What the question holds: its words, its numbers, and whether they are money. */
export function look(t) {
  const nums = (t.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  const cur = /[£€$]/.exec(t)?.[0] || (/\bdollars?\b/.test(t) ? "$" : /\bpounds?\b(?! (?:of|weight))/.test(t) && /\b(cost|price|pay|buy|sell|sold)/.test(t) ? "£" : "");
  const money = !!cur || /₦|\bnaira\b|\b(salary|price|priced|costs?|sold|sells?|selling|bought|buys?|pay|paid|pays|discount|profit|loss|interest|loan|sav(?:e|es|ed|ing|ings)|rent|vat|tax|earns?|income|budget|debt|owes?|owing|spen[dt]s?|wages?|fees?|invest(?:ed|s|ment)?|deposit(?:ed)?|money|cash|change)\b/.test(t);
  return { t, nums, money, cur: cur || (money ? "₦" : ""), $: (v, d) => (money ? `${cur || "₦"}${kobo(v, d)}` : say(v, d)) };
}
const re = (s, f = "") => new RegExp(s.replace(/#/g, NUM), f);
const out = (used, head, steps = [], extra = {}) => ({ used, md: `**${head}**${steps.length ? `\n\n${steps.map((s) => `- ${s}`).join("\n")}` : ""}`, ...extra });
const many = (n, w) => `${say(n)} ${w}${n === 1 ? "" : "s"}`;

/* ---------- percentages ---------- */
const PC = "\\s*(?:%|percent|per cent)";
function percent(q) {
  const { t, $ } = q; let m;
  if ((m = re(`(?:cost|bought|buys?|purchased)[^\\d]{0,40}?#[^\\d]{0,60}?(?:sold|sells?|selling|resold)[^\\d]{0,40}?#(?![^]*%)`).exec(t)) || (m = re(`(?:sold|sells?|selling(?: price)?)[^\\d]{0,30}?#[^\\d]{0,40}?(?:cost|bought)[^\\d]{0,30}?#(?![^]*%)`).exec(t)) && (m = [m[0], m[2], m[1]])) {
    const c = val(m[1]), s = val(m[2]), d = s - c, up = d >= 0, w = up ? "profit" : "loss"; if (!c) return null;
    if (/\b(percent|percentage|%|per cent|profit|loss|gain|lost|made)\b/.test(t)) return out(2, /percent|%|per cent/.test(t) ? `${say(Math.abs(d) / c * 100)}% ${w}` : `${up ? "Profit" : "Loss"}: ${$(Math.abs(d))}`, [`${up ? "Profit = selling price − cost price" : "Loss = cost price − selling price"} = ${up ? `${$(s)} − ${$(c)}` : `${$(c)} − ${$(s)}`} = **${$(Math.abs(d))}**`, `Percentage ${w} = ${w} ÷ cost price × 100 = ${$(Math.abs(d))} ÷ ${$(c)} × 100 = **${say(Math.abs(d) / c * 100)}%**`]);
  }
  if ((m = re(`(?:sold|sells?|selling)[^\\d]{0,40}?#[^\\d]{0,30}?(profit|gain|loss) of (?:about )?#${PC}`).exec(t)) || (m = re(`(?:sold|sells?|selling)[^\\d]{0,40}?#[^\\d]{0,30}?#${PC} (profit|gain|loss)`).exec(t)) && (m = [m[0], m[1], m[3], m[2]])) if (/\b(cost|bought|buy|paid|original)\b/.test(t)) {
    const s = val(m[1]), p = val(m[3]), up = m[2] !== "loss", k = 1 + (up ? p : -p) / 100; if (k <= 0) return null;
    return out(2, `The cost price was ${$(s / k)}`, [`Selling price = ${say(k * 100)}% of the cost price`, `Cost price = ${$(s)} ÷ ${say(k, 4)} = **${$(s / k)}**`, `${up ? "Profit" : "Loss"} = ${$(Math.abs(s - s / k))}`]);
  }
  // the price before a discount or an increase
  if (/\b(original|initial|first|before|marked|old|usual|normal|start(?:ing)?)\b/.test(t) && (m = re(`#[^\\d%]{0,60}?(?:after|with|at|following|is|a)[^\\d]{0,20}?#${PC}[^\\d]{0,12}(discount|off|reduction|decrease|increase|rise|vat|tax|profit|added)`).exec(t) || (m = re(`#${PC}[^\\d]{0,12}(discount|off|reduction|decrease|increase|rise|vat|tax|profit|added)[^\\d]{0,60}?#`).exec(t)) && [m[0], m[3], m[1], m[2]])) {
    const now = val(m[1]), p = val(m[2]), down = /disc|off|reduc|decr/.test(m[3]), k = 1 + (down ? -p : p) / 100; if (k <= 0) return null;
    return out(2, `The original was ${$(now / k)}`, [`After ${down ? "taking off" : "adding"} ${say(p)}%, what is left is ${say(k * 100)}% of the original.`, `Original = ${$(now)} ÷ ${say(k, 4)} = **${$(now / k)}**`, `Check: ${$(now / k)} ${down ? "−" : "+"} ${say(p)}% = ${$(now)}`]);
  }
  if ((m = re(`(?:cost(?:s|ing)?|bought|buys?|cost price)[^\\d]{0,40}?#[^\\d]{0,60}?#${PC}[^\\d]{0,20}(profit|gain|loss|margin|mark-?up)`).exec(t)) || (m = re(`#${PC}[^\\d]{0,20}(profit|gain|loss|margin|mark-?up)[^\\d]{0,60}?#`).exec(t)) && (m = [m[0], m[3], m[1], m[2]])) {
    const c = val(m[1]), p = val(m[2]), up = m[3] !== "loss", s = c * (1 + (up ? p : -p) / 100);
    return out(2, `Sell at ${$(s)}`, [`${up ? "Profit" : "Loss"} = ${say(p)}% of ${$(c)} = ${$(c * p / 100)}`, `Selling price = ${$(c)} ${up ? "+" : "−"} ${$(c * p / 100)} = **${$(s)}**`]);
  }
  if ((m = re(`#${PC}\\s*(?:off|discount|reduction)[^\\d]{0,30}?#`).exec(t)) || (m = re(`#[^\\d%]{0,60}?#${PC}\\s*(?:off|discount|reduction|reduced|less)`).exec(t)) && (m = [m[0], m[2], m[1]])) {
    const p = val(m[1]), v = val(m[2]); return out(2, `${$(v * (1 - p / 100))} after ${say(p)}% off`, [`Discount = ${say(p)}% of ${$(v)} = ${$(v * p / 100)}`, `You pay ${$(v)} − ${$(v * p / 100)} = **${$(v * (1 - p / 100))}**`]);
  }
  if ((m = re(`(increas|rais|add|grow|decreas|reduc|lower|subtract|cut)[a-z]*\\s[^\\d]{0,20}?#[^\\d]{0,15}?(?:by|with)\\s*#${PC}`).exec(t)) || (m = re(`#[^\\d]{0,20}?(increas|rais|grow|grew|decreas|reduc|rises?|falls?|drops?)[a-z]*\\s[^\\d]{0,15}?by\\s*#${PC}`).exec(t)) && (m = [m[0], m[2], m[1], m[3]])) {
    const v = val(m[2]), p = val(m[3]), up = !/decr|reduc|lower|subtr|cut|fall|drop/.test(m[1]), r = v * (1 + (up ? p : -p) / 100);
    return out(2, $(r), [`${say(p)}% of ${$(v)} = ${$(v * p / 100)}`, `${$(v)} ${up ? "+" : "−"} ${$(v * p / 100)} = **${$(r)}**`]);
  }
  if ((m = re(`(?:increase|decrease|change|rose|rise|fell|fall|grew|growth|drop(?:ped)?|went)[^\\d]{0,40}?#\\s*(?:to|and)\\s*#$`).exec(t)) && /percent|%|per cent/.test(t)) {
    const a = val(m[1]), b = val(m[2]); if (!a) return null; const c = (b - a) / a * 100; return out(2, `${say(Math.abs(c))}% ${c >= 0 ? "increase" : "decrease"}`, [`Change = ${$(b)} − ${$(a)} = ${$(b - a)}`, `${$(Math.abs(b - a))} ÷ ${$(a)} × 100 = **${say(Math.abs(c))}%**`]);
  }
  if ((m = re(`what (?:percent(?:age)?|%)(?: of)? (?:is )?#(?: of)?[^\\d]{0,12}(?:is|of|out of)\\s*#`).exec(t))) {
    const first = val(m[1]), second = val(m[2]), of = new RegExp(`what (?:percent(?:age)?|%) of`).test(t), part = of ? second : first, whole = of ? first : second; if (!whole) return null;
    return out(2, `${say(part / whole * 100)}%`, [`${say(part)} ÷ ${say(whole)} × 100 = **${say(part / whole * 100)}%**`]);
  }
  if ((m = re(`#\\s*(?:is what|as a|as)\\s*(?:percent(?:age)?|%)\\s*of\\s*#`).exec(t) || re(`#\\s*(?:out of|over|/)\\s*#[^\\d]{0,20}(?:percent|%|per cent)`).exec(t) || re(`(?:scored?|got|percent(?:age)? of|percentage)[^\\d]{0,20}#\\s*(?:out of|over)\\s*#`).exec(t)) && val(m[2])) {
    const a = val(m[1]), b = val(m[2]); return out(2, `${say(a / b * 100)}%`, [`${say(a)} ÷ ${say(b)} × 100 = **${say(a / b * 100)}%**`]);
  }
  if ((m = re(`#${PC}\\s*(?:of|on)\\s*(?:a |the |my |his |her )?(?:[a-z]+ (?:of )?){0,3}#`).exec(t)) || (m = re(`(?:find|what is|calculate)?\\s*#${PC}\\s*of\\s*#`).exec(t))) { const p = val(m[1]), v = val(m[2]); return out(2, $(v * p / 100), [`${say(p)} ÷ 100 × ${$(v)} = **${$(v * p / 100)}**`, `What remains: ${$(v * (1 - p / 100))}`]); }
  if ((m = re(`#\\s*(?:is|are)\\s*#${PC}\\s*of (?:what|which|a)`).exec(t)) && val(m[2])) { const v = val(m[1]) / (val(m[2]) / 100); return out(2, $(v), [`${$(val(m[1]))} ÷ ${say(val(m[2]) / 100, 4)} = **${$(v)}**`]); }
  if ((m = re(`\\b(?:vat|value added tax)\\b[^\\d]{0,30}#|#[^\\d]{0,30}\\bvat\\b`).exec(t)) && q.nums.length === 1) { const v = val(m[1] || m[2]); if (/\b(inclusive|includ(?:es|ing|ed)|before vat|without vat|remove)\b/.test(t)) return out(1, `${q.cur || "₦"}${say(v / 1.075)} before VAT`, [`${say(v)} ÷ 1.075 = ${say(v / 1.075)}`, `VAT inside it: ${say(v - v / 1.075)}`]); return out(1, `VAT: ${$(v * 0.075)}`, [`7.5% of ${$(v)} = **${$(v * 0.075)}**`, `Total with VAT: ${$(v * 1.075)}`]); }
  return null;
}

/* ---------- prices, change, sharing ---------- */
const THING = "((?:[a-z'-]+ ){0,5}?)";
function price(q) {
  const { t, $ } = q; let m;
  if ((m = /(?:ratio)?[^\d]{0,30}(\d+(?:\s*:\s*\d+)+)/.exec(t)) && /\b(share|shared|divide|divided|split|ratio)\b/.test(t)) {
    const parts = m[1].split(":").map(Number), rest = t.replace(m[1], " ").match(/\d+(?:\.\d+)?/g) || [];
    if (rest.length === 1) { const v = Number(rest[0]), s = parts.reduce((a, b) => a + b, 0); if (!s) return null; return out(parts.length + 1, parts.map((p) => $(v * p / s)).join(", "), [`Add the parts: ${parts.join(" + ")} = ${s}`, `One part = ${$(v)} ÷ ${s} = ${$(v / s)}`, ...parts.map((p, i) => `Share ${i + 1}: ${p} × ${$(v / s)} = **${$(v * p / s)}**`)]); }
    if (!rest.length && /simpl|lowest|reduce/.test(t)) { const g = parts.reduce(gcd); return out(parts.length, parts.map((p) => p / g).join(" : "), [`Divide each by ${g}`]); }
  }
  // if 4 pens cost 600, how much do 7 cost
  if ((m = re(`(?:if )?#\\s+${THING}(?:costs?|sells? for|is|are|for)\\s*(?:sold (?:for|at) )?#[^\\d]{0,60}?(?:how much|cost of|what (?:is|will|would)|price of|find)[^\\d]{0,40}?#`).exec(t)) && !/%|percent|\b(each|per|km|hours?|days?|men|workers?|people)\b/.test(t)) {
    const n = val(m[1]), c = val(m[3]), k = val(m[4]); if (!n) return null; q = look(`${t} price`); return out(3, q.$(c / n * k), [`One costs ${q.$(c)} ÷ ${say(n)} = ${q.$(c / n)}`, `${say(k)} cost ${say(k)} × ${q.$(c / n)} = **${q.$(c / n * k)}**`]);
  }
  // several things, each at its own price: "3 bags at 85000 each and 2 cartons at 9000 each"
  const lines = [...t.matchAll(re(`#\\s+${THING}(?:of [a-z]+ )?(?:at|for|costing|cost|@|which cost|that cost|priced at|worth|sold (?:at|for))\\s*#(?:\\s*naira)?\\s*(each|per [a-z]+|a piece|apiece|for one|one)?`, "g"))].filter((x) => val(x[1]) < 1e6);
  if (lines.length && lines.length * 2 <= q.nums.length && (lines.some((l) => l[4]) || /\b(each|per|apiece)\b/.test(t)) && /\b(how much|total|cost|pay|spend|altogether|amount|change|balance|price|bill)\b/.test(t) && !/%|percent|\b(km|hours?|days?|months?|weeks?)\b/.test(t)) {
    const sum = lines.reduce((a, l) => a + val(l[1]) * val(l[3]), 0), left = lines.reduce((s, l) => s.replace(l[0], " "), t), gave = re("(?:gave|give|gives|paid|pays?|with|had|have|has|note)[^\\d]{0,30}#|#[^\\d]{0,12}note").exec(left);
    const steps = lines.map((l) => `${say(val(l[1]))} × ${$(val(l[3]))} = ${$(val(l[1]) * val(l[3]))}`);
    if (gave && /\b(change|balance|left|remain)/.test(t)) { const g = val(gave[1] || gave[2]); return out(lines.length * 2 + 1, g >= sum ? `Change: ${$(g - sum)}` : `Not enough: ${$(sum - g)} more is needed`, [...steps, lines.length > 1 ? `Total = ${$(sum)}` : "", `${$(g)} − ${$(sum)} = **${$(g - sum)}**`].filter(Boolean)); }
    if (!(left.match(/\d/g) || []).length) return out(lines.length * 2, $(sum), lines.length > 1 ? [...steps, `Total = **${$(sum)}**`] : [`${say(val(lines[0][1]))} × ${$(val(lines[0][3]))} = **${$(sum)}**`]);
  }
  if ((m = re(`how many[^\\d]{0,50}(?:buy|get|afford|purchase)[^\\d]{0,20}#[^\\d]{0,60}?#`).exec(t))) { const a = val(m[1]), p = val(m[2]); if (!p) return null; return out(2, many(Math.floor(a / p), "piece").replace(/ pieces?$/, ""), [`${$(a)} ÷ ${$(p)} ${eq(a / p)}`, a % p ? `So ${Math.floor(a / p)}, with ${$(near(a % p))} left` : "Nothing is left over"]); }
  if ((m = re(`(?:share[sd]?|divided?|split|distribut\\w+)[^\\d]{0,25}#[^\\d]{0,40}?(?:among|amongst|between|by|to|for|into|with)[^\\d]{0,20}#`).exec(t) || re(`#[^\\d]{0,40}?(?:shared?|divided|split)[^\\d]{0,20}(?:among|amongst|between|by|into)[^\\d]{0,20}#`).exec(t)) && !/:|ratio/.test(t)) {
    const a = val(m[1]), n = val(m[2]); if (!n) return null; const whole = !q.money && Number.isInteger(a) && Number.isInteger(n) && a % n && /\b(children|people|students|pupils|boys|girls|friends|persons|goats|mangoes|oranges|sweets|eggs|books|biscuits)\b/.test(t);
    return out(2, whole ? `${Math.floor(a / n)} each, ${a % n} left over` : `${$(a / n)} each`, [`${$(a)} ÷ ${say(n)} ${eq(a / n)}`]);
  }
  return null;
}

/* ---------- a story: she had, gave away, bought more ---------- */
const PLUS = /\b(buys?|bought|gets?|got|receives?|received|finds?|found|picks?|picked|adds?|added|earns?|earned|wins?|won|collects?|collected|is given|was given|gave (?:her|him|me|them|us)|gives? (?:her|him|me|them|us)|more (?:came|come|join|joined)|joins?|joined|enters?|entered|borrows?|borrowed|deposits?|deposited|makes?|made|harvests?|harvested|laid|lays|saves?|saved)\b/;
const MINUS = /\b(gives?|gave|gives? away|gave away|loses?|lost|eats?|ate|sells?|sold|spends?|spent|uses?|used|breaks?|broke|died?|dies|throws?|threw|leaves?|left|leave|withdraws?|withdrew|pays?|paid|donates?|donated|drops?|dropped|remov(?:es?|ed)|takes? (?:away|out)|took|got (?:off|down|broken|spoil(?:t|ed))|got spoil\w*|spoil(?:t|ed|s)?|rotten|stolen|stole|flew away|ran away|escaped|sends?|sent|lends?|lent)\b/;
function story(q) {
  const { t, $ } = q; if (q.nums.length < 2 || q.nums.length > 7 || /%|percent|\b(each|per|every|times|twice|ratio|average|km|kg|hours?|minutes?|days?|weeks?|months?|years?|interest|speed|area)\b/.test(t)) return null;
  if (!/\bhow (?:many|much)\b/.test(t) || !/\b(left|have|has|remain\w*|now|altogether|in all|total|still|balance)\b/.test(t)) return null;
  const body = t.split(/\bhow (?:many|much)\b/)[0]; if (body.length < 12) return null;
  const parts = body.split(/[.,;]| and | then | but | after (?:that|which) /).filter((p) => /\d/.test(p)); let sum = null, used = 0; const steps = [];
  for (const p of parts) {
    const ns = (p.match(/\d+(?:\.\d+)?/g) || []).map(Number); if (ns.length !== 1) return null; const v = ns[0]; used++;
    if (sum === null) { if (MINUS.test(p) && !/\b(had|has|have|there (?:are|were|is|was)|bought|contains?)\b/.test(p)) return null; sum = v; steps.push(`Start: ${$(v)}`); continue; }
    const give = /\b(?:gave|gives?) (?:her|him|me|them|us)\b/.test(p), up = give || (!MINUS.test(p) && PLUS.test(p)) || /\b(?:more|another)\b/.test(p) && !MINUS.test(p), down = !up && MINUS.test(p);
    if (!up && !down) { if (/\b(also|and)?\s*\d+ [a-z]+/.test(p) && /\b(altogether|in all|total)\b/.test(t)) { sum += v; steps.push(`Add ${$(v)}: ${$(sum)}`); continue; } return null; }
    sum = near(sum + (up ? v : -v)); steps.push(`${up ? "Add" : "Take away"} ${$(v)}: ${$(sum)}`);
  }
  if (sum === null || used < 2 || sum < 0) return null;
  return out(used, $(sum), steps);
}

/* ---------- travel ---------- */
const HRS = { h: 1, hr: 1, hrs: 1, hour: 1, hours: 1, min: 1 / 60, mins: 1 / 60, minute: 1 / 60, minutes: 1 / 60, s: 1 / 3600, sec: 1 / 3600, secs: 1 / 3600, second: 1 / 3600, seconds: 1 / 3600 }, DIST = { km: 1, kilometre: 1, kilometres: 1, kilometer: 1, kilometers: 1, m: 0.001, metre: 0.001, metres: 0.001, meter: 0.001, meters: 0.001, mile: 1.609344, miles: 1.609344 };
const clock = (h) => { const m = Math.round(h * 60); return m < 60 ? many(m, "minute") : `${many(Math.floor(m / 60), "hour")}${m % 60 ? ` ${many(m % 60, "minute")}` : ""}`; };
function travel(q) {
  const { t } = q; if (!/\b(speed|travel\w*|drives?|driving|drove|distance|km\/h|kmph|m\/s|mph|per hour|per second|walks?|runs?|ran|cycl\w+|journey|trip|how (?:long|far|fast)|cover(?:s|ed)?)\b/.test(t)) return null;
  const sp = [...t.matchAll(/(\d+(?:\.\d+)?)\s*(km\/h|km\/hr|kmph|kph|km per hour|kilomet(?:re|er)s? per hour|km an hour|kilomet(?:re|er)s? an hour|m\/s|met(?:re|er)s? per second|mph|miles per hour)\b/g)], rest = sp.reduce((s, m) => s.replace(m[0], " "), t);
  const ti = [...rest.matchAll(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|seconds?|secs?|s)\b/g)], di = [...rest.matchAll(/(\d+(?:\.\d+)?)\s*(km|kilomet(?:re|er)s?|met(?:re|er)s?|m|miles?)\b/g)];
  const si = (m) => (/^m\/s|^met/.test(m[2]) ? 3.6 : /^mph|^mil/.test(m[2]) ? 1.609344 : 1), used = sp.length + ti.length + di.length + (/\b2 (?:cars|trains|buses|lorries|cyclists|men|people|boys|friends|vehicles|planes|bikes)\b/.test(t) ? 1 : 0);
  const hours = ti.reduce((a, m) => a + Number(m[1]) * HRS[m[2]], 0), kms = di.reduce((a, m) => a + Number(m[1]) * DIST[m[2]], 0), ms = /m\/s|per second/.test(t) || (di[0] && /^m(et|$)/.test(di[0][2]) && ti[0] && /^s/.test(ti[0][2]));
  if (sp.length === 2 && di.length === 1 && /\b(towards?|meet|opposite)\b/.test(t) && si(sp[0]) === si(sp[1])) { const a = Number(sp[0][1]), b = Number(sp[1][1]), apart = /opposite directions?/.test(t) && !/meet|toward/.test(t), h = kms / (a + b) / si(sp[0]); return out(used, `${apart ? "After" : "They meet after"} ${clock(h)}`, [`Together they cover ${say(a)} + ${say(b)} = ${say(a + b)} ${sp[0][2]}`, `Time = ${say(kms)} km ÷ ${say((a + b) * si(sp[0]))} km/h ${eq(h)} hours`]); }
  if (di.length === 1 && ti.length >= 1 && !sp.length && /\b(speed|fast|velocity)\b/.test(t)) { const v = ms ? kms * 1000 / (hours * 3600) : kms / hours; if (!hours) return null; const D = ms ? `${say(kms * 1000)} m` : `${say(kms)} km`, H = ms ? `${say(hours * 3600)} s` : `${say(hours)} h`, U = ms ? "m/s" : "km/h"; return out(used, `${say(v)} ${U}`, ["Speed = distance ÷ time", `${D} ÷ ${H} = **${say(v)} ${U}**`, ms ? `That is ${say(v * 3.6)} km/h` : `That is ${say(v / 3.6)} m/s`]); }
  if (sp.length === 1 && di.length === 1 && !ti.length) { const v = Number(sp[0][1]) * si(sp[0]), h = kms / v; if (!v) return null; return out(used, clock(h), ["Time = distance ÷ speed", ms ? `${say(kms * 1000)} m ÷ ${sp[0][1]} m/s = **${say(kms * 1000 / Number(sp[0][1]))} seconds**` : `${di[0][1]} ${di[0][2]} ÷ ${sp[0][1]} ${sp[0][2]} = **${say(h)} hours**`]); }
  if (sp.length === 1 && ti.length >= 1 && !di.length) { const v = Number(sp[0][1]); return out(used, ms ? `${say(v * hours * 3600)} m` : `${say(v * hours)} ${/mile|mph/.test(sp[0][2]) ? "miles" : "km"}`, ["Distance = speed × time", ms ? `${say(v)} m/s × ${say(hours * 3600)} s = **${say(v * hours * 3600)} m**` : `${say(v)} × ${say(hours)} h = **${say(v * hours)}**`]); }
  return null;
}

/* ---------- interest, loans, savings, tax ---------- */
const YEARS = (t) => { const m = /(\d+(?:\.\d+)?)\s*(years?|yrs?|months?|weeks?)\b/.exec(t); return m ? [Number(m[1]) / (/^m/.test(m[2]) ? 12 : /^w/.test(m[2]) ? 52 : 1), m] : null; };
function interest(q) {
  const { t, $ } = q; const pc = /(\d+(?:\.\d+)?)\s*(?:%|percent|per cent)/.exec(t), y = YEARS(t); if (!/\b(interest|loan|borrow\w*|lend|lent|invest\w*|deposit\w*|principal)\b/.test(t)) return null;
  const rest = [pc, y?.[1]].filter(Boolean).reduce((s, m) => s.replace(m[0], " "), t), ns = (rest.match(/\d+(?:\.\d+)?/g) || []).map(Number); let m;
  if (/\bsimple interest\b|\binterest\b/.test(t) && !/compound/.test(t) && ns.length === 2) { // find the missing one
    const I = (m = /interest (?:of|is|was|earned (?:is|was)|=)[^\d]{0,12}(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?) (?:as |in |of )?(?:simple )?interest/.exec(rest)) ? Number(m[1] || m[2]) : null, P = ns.find((n) => n !== I) ?? ns[1]; if (I === null || !P) return null;
    if (pc && !y && /\b(how long|time|years?|when)\b/.test(t)) { const T = 100 * I / (P * Number(pc[1])); return out(3, `${say(T)} years`, ["T = 100 × I ÷ (P × R)", `100 × ${$(I)} ÷ (${$(P)} × ${pc[1]}) = **${say(T)} years**`]); }
    if (y && !pc && /\brate\b|percent/.test(t)) { const R = 100 * I / (P * y[0]); return out(3, `${say(R)}% a year`, ["R = 100 × I ÷ (P × T)", `100 × ${$(I)} ÷ (${$(P)} × ${say(y[0])}) = **${say(R)}%**`]); }
  }
  if (pc && y && ns.length === 1) {
    const P = ns[0], r = Number(pc[1]), T = y[0], monthly = /(?:%|percent|per cent)\s*(?:per|a|every|each|monthly)\s*month|monthly interest|%\s*monthly/.test(t);
    if (/\b(month(?:ly)? (?:payment|repayment|instal+ment)|pay (?:back )?(?:every|each|per|a) month|repay\w* monthly|instal+ments?|emi)\b/.test(t)) { const n = Math.round(T * 12), i = (monthly ? r : r / 12) / 100, A = i ? P * i / (1 - (1 + i) ** -n) : P / n; return out(3, `${$(A)} a month`, [`Loan ${$(P)}, ${say(r)}% a ${monthly ? "month" : "year"}, ${n} equal payments (interest on what is still owed)`, `Total paid back: ${$(A * n)}`, `Interest in all: ${$(A * n - P)}`]); }
    if (/\bcompound(?:ed)?\b/.test(t)) { const per = monthly ? 0 : /\b(?:semi-?annual|half[- ]?year)/.test(t) ? 2 : /\bquarterly\b/.test(t) ? 4 : /\bcompounded monthly\b/.test(t) ? 12 : 1, n = monthly ? T * 12 : T * per, i = r / 100 / (monthly ? 1 : per), A = P * (1 + i) ** n; return out(3, `Compound interest: ${$(A - P)}`, [`Amount = P × (1 + R/100)ⁿ = ${$(P)} × ${say(1 + i, 6)}^${say(n)} = **${$(A)}**`, `Interest = ${$(A)} − ${$(P)} = **${$(A - P)}**`, `Simple interest would be ${$(P * r * (monthly ? T * 12 : T) / 100)}`]); }
    const k = monthly ? T * 12 : T, I = P * r * k / 100; return out(3, `Interest: ${$(I)}`, ["Simple interest = P × R × T ÷ 100", `${$(P)} × ${say(r)} × ${say(k)} ÷ 100 = **${$(I)}**`, `Total to pay back: ${$(P + I)}`, /simple/.test(t) ? "" : `If it is compound interest, it is ${$(P * (1 + r / 100) ** k - P)}.`].filter(Boolean)); }
  return null;
}
function saving(q) {
  const { t, $ } = q; if (!/\b(sav(?:e|es|ing|ings)|salary|earns?|income|paid|put aside|keep|contribut\w+)\b/.test(t)) return null;
  const pc = /(\d+(?:\.\d+)?)\s*(?:%|percent|per cent)/.exec(t), T = /(?:after|in|for|over|within) (?:the next )?(\d+(?:\.\d+)?)\s*(months?|years?|weeks?|days?)\b|(\d+(?:\.\d+)?)\s*(months?|years?|weeks?|days?)(?: time)?$/.exec(t); let m;
  const per = /\b(?:every|per|each|a|an)\s+(day|week|month|year)\b|\b(daily|weekly|monthly|yearly)\b/.exec(t), unit = (per?.[1] || per?.[2]?.replace(/ly$/, "").replace("dai", "day") || "month"), IN = { day: 365, week: 52, month: 12, year: 1 };
  if (T) {
    const n = Number(T[1] || T[3]), u = (T[2] || T[4]).replace(/s$/, ""), times = near(n * IN[unit] / IN[u]), k = u === "month" && unit === "week" ? n * 52 / 12 : times, rest = [pc?.[0], T[0]].filter(Boolean).reduce((s, x) => s.replace(x, " "), t), ns = (rest.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    if (ns.length !== 1 || !/\bhow much|total|will i have\b/.test(t)) return null; const v = ns[0], s = pc ? v * Number(pc[1]) / 100 : v;
    return out(pc ? 3 : 2, $(s * k), [pc ? `${pc[1]}% of ${$(v)} = ${$(s)} a ${unit}` : `${$(s)} a ${unit}`, `${$(s)} × ${say(k)} ${unit}s = **${$(s * k)}**`]);
  }
  if ((m = re("(?:how long|how many (?:days|weeks|months|years))[^]*?#[^\\d]{1,60}#").exec(t)) || (m = re("#[^\\d]{1,60}#[^\\d]*how (?:long|many (?:days|weeks|months|years))").exec(t))) { const a = val(m[1]), b = val(m[2]), goal = Math.max(a, b), s = Math.min(a, b); if (!s || pc) return null; const n = Math.ceil(near(goal / s)); return out(2, many(n, unit), [`${$(goal)} ÷ ${$(s)} ${eq(goal / s)}`, goal % s ? `So ${n} ${unit}s, rounding up` : ""].filter(Boolean)); }
  return null;
}
const BANDS = [[800000, 0], [2200000, 15], [9000000, 18], [13000000, 21], [25000000, 23], [Infinity, 25]];
function tax(q) {
  const { t } = q; if (!/\b(tax|paye)\b/.test(t) || /\bvat\b|value added|company|companies|withholding|%|percent/.test(t) || q.nums.length !== 1) return null;
  const v = q.nums[0], monthly = /\b(month|monthly)\b/.test(t), year = monthly ? v * 12 : v; if (v < 30000) return null; const N = (x) => `₦${say(round(x))}`; let left = year, sum = 0; const steps = [];
  for (const [w, r] of BANDS) { if (left <= 0) break; const p = Math.min(left, w); sum += p * r / 100; steps.push(`${N(p)} at ${r}% = ${N(p * r / 100)}`); left -= p; }
  return out(1, `About ${N(sum)} a year${sum ? ` (${N(sum / 12)} a month)` : ""}`, [monthly ? `${N(v)} × 12 = ${N(year)} a year` : `Income: ${N(year)} a year`, ...steps, "This is before reliefs such as pension, national housing fund, health insurance and rent, which make the tax smaller. Minimum-wage earners pay none."]);
}

/* ---------- proportion ---------- */
function proportion(q) {
  const { t } = q; const m = /(\d+)\s+(men|women|workers?|labourers?|people|persons|masons|bricklayers|farmers|tailors|machines?|taps?|pipes?|carpenters|painters|tractors|boys|girls)\b[^\d]{0,60}?(\d+(?:\.\d+)?)\s*(days?|hours?|weeks?|minutes?|months?)\b[^\d]{0,80}?(\d+)\s+(?:men|women|workers?|labourers?|people|persons|masons|bricklayers|farmers|tailors|machines?|taps?|pipes?|carpenters|painters|tractors|boys|girls)\b/.exec(t);
  if (m && q.nums.length === 3) { const a = Number(m[1]), d = Number(m[3]), b = Number(m[5]); if (!b) return null; const r = a * d / b; return out(3, `${say(r)} ${m[4].replace(/s$/, "")}${r === 1 ? "" : "s"}`, ["More hands take less time, so the total work stays the same.", `Total work = ${a} × ${d} = ${say(a * d)} ${m[2].replace(/s$/, "").replace(/^men$/, "man").replace(/^women$/, "woman").replace("people", "person")}-${m[4].replace(/s$/, "")}s`, `${say(a * d)} ÷ ${b} = **${say(r)} ${m[4]}**`]); }
  const f = /(\d+(?:\.\d+)?)\s*(litres?|liters?|l)\b[^\d]{0,40}?(\d+(?:\.\d+)?)\s*(km|kilomet(?:re|er)s?)\b[^\d]{0,80}?(\d+(?:\.\d+)?)\s*(km|kilomet(?:re|er)s?)\b/.exec(t);
  if (f && q.nums.length === 3) { const r = Number(f[1]) / Number(f[3]) * Number(f[5]); return out(3, `${say(r)} litres`, [`One litre covers ${f[3]} ÷ ${f[1]} = ${say(Number(f[3]) / Number(f[1]))} km`, `${f[5]} ÷ ${say(Number(f[3]) / Number(f[1]))} = **${say(r)} litres**`]); }
  return null;
}
function twoNumbers(q) {
  const m = /sum of (?:the )?(?:two|2) numbers is (-?\d+(?:\.\d+)?)[^\d-]{0,40}difference (?:between them )?is (-?\d+(?:\.\d+)?)/.exec(q.t); if (!m) return null; const s = Number(m[1]), d = Number(m[2]);
  return out(q.nums.length, `${say((s + d) / 2)} and ${say((s - d) / 2)}`, [`Larger = (${s} + ${d}) ÷ 2 = ${say((s + d) / 2)}`, `Smaller = (${s} − ${d}) ÷ 2 = ${say((s - d) / 2)}`]);
}

export const SUMS = [["interest", interest], ["tax", tax], ["saving", saving], ["percentage", percent], ["proportion", proportion], ["travel", travel], ["price", price], ["story", story], ["two-numbers", twoNumbers]];
export { frac, isRound };
