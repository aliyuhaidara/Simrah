// v1.23 My Deen: prayer times, the qibla and the Hijri date, worked out on the phone (and on the server for the azkar
// and prayer notifications). No library and no web service: the sun's position is calculated from the date and the
// learner's place, so it works offline and nobody's location leaves the app.

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const fix = (a, b) => { a -= b * Math.floor(a / b); return a < 0 ? a + b : a; };
const sin = (d) => Math.sin(rad(d));
const cos = (d) => Math.cos(rad(d));
const tan = (d) => Math.tan(rad(d));
const asin = (x) => deg(Math.asin(x));
const acos = (x) => deg(Math.acos(x));
const atan2 = (y, x) => deg(Math.atan2(y, x));
const acot = (x) => deg(Math.atan(1 / x));

/** Calculation methods: the sun's angle below the horizon for Fajr and Isha (or Isha a set time after Maghrib). */
export const METHODS = {
  mwl: { name: "Muslim World League", fajr: 18, isha: 17, note: "Used by most mosques and apps in Nigeria and West Africa." },
  egypt: { name: "Egyptian General Authority", fajr: 19.5, isha: 17.5, note: "A slightly earlier Fajr." },
  makkah: { name: "Umm al-Qura, Makkah", fajr: 18.5, ishaMin: 90, note: "Isha 90 minutes after Maghrib." },
  karachi: { name: "University of Islamic Sciences, Karachi", fajr: 18, isha: 18, note: "" },
  isna: { name: "Islamic Society of North America", fajr: 15, isha: 15, note: "For North America." },
};
/** Asr: the Maliki, Shafi'i and Hanbali time (shadow = object), or the Hanafi time (shadow = twice the object). */
export const ASR = { standard: { name: "Maliki, Shafi'i, Hanbali", factor: 1 }, hanafi: { name: "Hanafi (later)", factor: 2 } };
export const PRAYERS = [
  { id: "fajr", name: "Fajr", ar: "الفجر" },
  { id: "sunrise", name: "Sunrise", ar: "الشروق", notPrayer: true },
  { id: "dhuhr", name: "Dhuhr", ar: "الظهر" },
  { id: "asr", name: "Asr", ar: "العصر" },
  { id: "maghrib", name: "Maghrib", ar: "المغرب" },
  { id: "isha", name: "Isha", ar: "العشاء" },
];
export const FIVE = PRAYERS.filter((p) => !p.notPrayer).map((p) => p.id);

function julian(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
}
function sun(jd) {
  const D = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * D, 360);
  const q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * sin(g) + 0.02 * sin(2 * g), 360);
  const e = 23.439 - 0.00000036 * D;
  const ra = fix(atan2(cos(e) * sin(L), cos(L)) / 15, 24);
  return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - ra };
}

/**
 * The offset of a time zone from UTC in minutes on a given day (Africa/Lagos → 60). Falls back to the device's own
 * offset when the zone is unknown.
 */
export function zoneOffset(zone, date = new Date()) {
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone || undefined, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(date).filter((p) => p.type !== "literal").map((p) => [p.type, Number(p.value)]));
    const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute);
    return Math.round((asUtc - Math.floor(date.getTime() / 60000) * 60000) / 60000);
  } catch {
    return -date.getTimezoneOffset();
  }
}

/** The calendar day (y, m, d) in a time zone. */
export function dayIn(zone, date = new Date()) {
  const t = new Date(date.getTime() + zoneOffset(zone, date) * 60000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
export const dayKey = ({ y, m, d }) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/**
 * Prayer times for one day, as minutes after local midnight (fractions kept), for each of fajr, sunrise, dhuhr, asr,
 * maghrib and isha. `opts`: { method, asr, adjust: { fajr: +2, … } minutes, offset: minutes from UTC }.
 */
export function prayerTimes({ y, m, d }, lat, lng, { method = "mwl", asr = "standard", adjust = {}, offset = 60 } = {}) {
  const M = METHODS[method] || METHODS.mwl;
  const factor = (ASR[asr] || ASR.standard).factor;
  const jd = julian(y, m, d) - lng / (15 * 24);
  const noon = (t) => fix(12 - sun(jd + t).eqt, 24);
  const angleTime = (angle, t, before) => {
    const { decl } = sun(jd + t);
    const x = (-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat));
    if (x < -1 || x > 1) return NaN; // the sun never gets that low (far north or south)
    const T = acos(x) / 15;
    return noon(t) + (before ? -T : T);
  };
  const asrTime = (t) => { const { decl } = sun(jd + t); return angleTime(-acot(factor + tan(Math.abs(lat - decl))), t, false); };
  // Two passes: the first guess at each time refines the sun's position for the second.
  let t = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, maghrib: 18, isha: 18 };
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v / 24]));
    t = {
      fajr: angleTime(M.fajr, p.fajr, true),
      sunrise: angleTime(0.833, p.sunrise, true),
      dhuhr: noon(p.dhuhr),
      asr: asrTime(p.asr),
      maghrib: angleTime(0.833, p.maghrib, false),
      isha: M.ishaMin ? NaN : angleTime(M.isha, p.isha, false),
    };
  }
  if (M.ishaMin) t.isha = t.maghrib + M.ishaMin / 60;
  // Far from the equator in summer the sun may not reach the angle: use a seventh of the night instead.
  const night = 24 - (t.maghrib - t.sunrise);
  if (!Number.isFinite(t.fajr)) t.fajr = t.sunrise - night / 7;
  if (!Number.isFinite(t.isha)) t.isha = t.maghrib + night / 7;
  const shift = offset / 60 - lng / 15;
  const out = {};
  // Dhuhr a minute after the sun passes its highest point, as mosque timetables do.
  const extra = { dhuhr: 1 };
  for (const k of Object.keys(t)) out[k] = (t[k] + shift) * 60 + (extra[k] || 0) + (Number(adjust?.[k]) || 0);
  return out;
}

/** "5:04 am" (or "05:04" with h24). */
export function fmtTime(min, h24 = false) {
  if (!Number.isFinite(min)) return "–";
  const total = Math.round(fix(min, 1440));
  const h = Math.floor(total / 60) % 24;
  const mm = String(total % 60).padStart(2, "0");
  if (h24) return `${String(h).padStart(2, "0")}:${mm}`;
  return `${((h + 11) % 12) + 1}:${mm} ${h < 12 ? "am" : "pm"}`;
}

/**
 * Today's times and the prayer that is next, for a place. `place`: { lat, lng, zone }. Returns
 * { day, times, next: { id, at (minutes), inMin }, current: id of the prayer whose time it is now }.
 */
export function today(place, settings = {}, now = new Date()) {
  const offset = zoneOffset(place.zone, now);
  const day = dayIn(place.zone, now);
  const times = prayerTimes(day, place.lat, place.lng, { ...settings, offset });
  const local = new Date(now.getTime() + offset * 60000);
  const nowMin = local.getUTCHours() * 60 + local.getUTCMinutes() + local.getUTCSeconds() / 60;
  const order = PRAYERS.map((p) => p.id);
  let next = order.find((id) => times[id] > nowMin);
  let nextAt = next ? times[next] : null;
  if (!next) {
    const tomorrow = dayIn(place.zone, new Date(now.getTime() + 86400000));
    next = "fajr";
    nextAt = prayerTimes(tomorrow, place.lat, place.lng, { ...settings, offset: zoneOffset(place.zone, new Date(now.getTime() + 86400000)) }).fajr + 1440;
  }
  const current = [...FIVE].reverse().find((id) => times[id] <= nowMin && !(id === "fajr" && nowMin >= times.sunrise)) || null;
  return { day, times, nowMin, next: { id: next, at: nextAt, inMin: Math.max(0, Math.round(nextAt - nowMin)) }, current };
}

/** "in 1 h 12 min", "in 8 min". */
export const countdown = (min) => (min < 1 ? "now" : min < 60 ? `in ${Math.round(min)} min` : `in ${Math.floor(min / 60)} h${Math.round(min % 60) ? ` ${Math.round(min % 60)} min` : ""}`);

/* ---------- the qibla ---------- */
export const KAABA = { lat: 21.4225, lng: 39.8262 };
/** Degrees clockwise from true north towards the Ka'bah. */
export function qibla(lat, lng) {
  const dl = rad(KAABA.lng - lng);
  const p1 = rad(lat), p2 = rad(KAABA.lat);
  return fix(deg(Math.atan2(Math.sin(dl), Math.cos(p1) * Math.tan(p2) - Math.sin(p1) * Math.cos(dl))), 360);
}
/** Kilometres to Makkah along the earth's surface. */
export function distanceToKaabah(lat, lng) {
  const p1 = rad(lat), p2 = rad(KAABA.lat), dp = p2 - p1, dl = rad(KAABA.lng - lng);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}
export const compassWord = (b) => ["north", "north-north-east", "north-east", "east-north-east", "east", "east-south-east", "south-east", "south-south-east", "south", "south-south-west", "south-west", "west-south-west", "west", "west-north-west", "north-west", "north-north-west"][Math.round(fix(b, 360) / 22.5) % 16];

/* ---------- the Hijri calendar ---------- */
export const HIJRI_MONTHS = ["Muharram", "Safar", "Rabi' al-Awwal", "Rabi' al-Thani", "Jumada al-Ula", "Jumada al-Akhirah", "Rajab", "Sha'ban", "Ramadan", "Shawwal", "Dhul-Qa'dah", "Dhul-Hijjah"];
export const HIJRI_MONTHS_AR = ["مُحَرَّم", "صَفَر", "رَبِيع الأَوَّل", "رَبِيع الثَّانِي", "جُمَادَى الأُولَى", "جُمَادَى الآخِرَة", "رَجَب", "شَعْبَان", "رَمَضَان", "شَوَّال", "ذُو القَعْدَة", "ذُو الحِجَّة"];

// The tabular (arithmetic) Islamic calendar: used only when the phone's calendar can't give the Umm al-Qura date.
function tabular(jd) {
  const z = Math.floor(jd + 0.5);
  const l0 = z - 1948440 + 10632;
  const n = Math.floor((l0 - 1) / 10631);
  const l1 = l0 - 10631 * n + 354;
  const j = Math.floor((10985 - l1) / 5316) * Math.floor((50 * l1) / 17719) + Math.floor(l1 / 5670) * Math.floor((43 * l1) / 15238);
  const l2 = l1 - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const m = Math.floor((24 * l2) / 709);
  return { y: 30 * n + j - 30, m, d: l2 - Math.floor((709 * m) / 24) };
}
let umalqura;
function fromIntl(y, m, d) {
  if (umalqura === undefined) {
    try {
      umalqura = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { timeZone: "UTC", day: "numeric", month: "numeric", year: "numeric" });
      if (!/islamic/.test(umalqura.resolvedOptions().calendar)) umalqura = null;
    } catch { umalqura = null; }
  }
  if (!umalqura) return null;
  const parts = Object.fromEntries(umalqura.formatToParts(new Date(Date.UTC(y, m - 1, d, 12))).filter((p) => ["year", "month", "day"].includes(p.type)).map((p) => [p.type, parseInt(p.value, 10)]));
  return parts.year && parts.month && parts.day ? { y: parts.year, m: parts.month, d: parts.day } : null;
}
/**
 * The Hijri date of a Gregorian day. `adjust` moves it by whole days, because Nigeria follows the moon sighted by the
 * Sultan of Sokoto, which can be a day after the Umm al-Qura calendar.
 */
export function hijri({ y, m, d }, adjust = 0) {
  const t = new Date(Date.UTC(y, m - 1, d) + (Number(adjust) || 0) * 86400000);
  const [Y, M, D] = [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
  const h = fromIntl(Y, M, D) || tabular(julian(Y, M, D));
  return { ...h, month: HIJRI_MONTHS[h.m - 1], monthAr: HIJRI_MONTHS_AR[h.m - 1], text: `${h.d} ${HIJRI_MONTHS[h.m - 1]} ${h.y} AH` };
}

/** Days in the Islamic year worth knowing, by Hijri month and day. */
export const EVENTS = [
  { m: 1, d: 1, name: "Islamic New Year", note: "1 Muharram, the start of the Hijri year." },
  { m: 1, d: 9, name: "Tasu'a", note: "Fasting the 9th with the 10th is sunnah.", fast: true },
  { m: 1, d: 10, name: "'Ashura", note: "Fasting it wipes out the sins of the year before (Muslim 1162).", fast: true },
  { m: 3, d: 12, name: "12 Rabi' al-Awwal", note: "Widely marked as the Prophet's birthday (Maulud). Scholars differ on celebrating it." },
  { m: 7, d: 27, name: "27 Rajab", note: "Many mark al-Isra' wal-Mi'raj, the Night Journey. The exact date is not certain." },
  { m: 8, d: 15, name: "15 Sha'ban", note: "The middle of Sha'ban. Prepare for Ramadan." },
  { m: 9, d: 1, name: "Ramadan begins", note: "The month of fasting, once the new moon is sighted." },
  { m: 9, d: 21, name: "The last ten nights", note: "Seek Laylat al-Qadr in the odd nights: 21, 23, 25, 27 and 29." },
  { m: 10, d: 1, name: "Eid al-Fitr", note: "Pay Zakat al-Fitr before the Eid prayer. Fasting on Eid is not allowed." },
  { m: 10, d: 2, name: "Six days of Shawwal", note: "Fasting six days of Shawwal after Ramadan is like fasting the whole year (Muslim 1164).", fast: true },
  { m: 12, d: 1, name: "The first ten days of Dhul-Hijjah", note: "The best days of the year for good deeds (Bukhari 969)." },
  { m: 12, d: 9, name: "Day of 'Arafah", note: "Fasting it wipes out the sins of the year before and the year after (Muslim 1162). Not for pilgrims.", fast: true },
  { m: 12, d: 10, name: "Eid al-Adha", note: "The Eid prayer and the sacrifice (layya). The days of tashreeq follow." },
];

/** The next Gregorian day (from `from`) whose Hijri date is month m, day d. Searches about a year ahead. */
export function nextHijriDay(m, d, from, adjust = 0) {
  let t = Date.UTC(from.y, from.m - 1, from.d);
  for (let i = 0; i < 390; i++, t += 86400000) {
    const g = new Date(t);
    const day = { y: g.getUTCFullYear(), m: g.getUTCMonth() + 1, d: g.getUTCDate() };
    const h = hijri(day, adjust);
    if (h.m === m && h.d === d) return { ...day, inDays: i };
  }
  return null;
}
