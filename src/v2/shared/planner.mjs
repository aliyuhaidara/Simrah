const PRAYERS = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
function integer(value, low, high, name) {
  if (!Number.isInteger(value) || value < low || value > high) throw new TypeError(`Invalid ${name}.`);
  return value;
}
export function minute(value) {
  if (Number.isInteger(value)) return integer(value, 0, 1440, "minute");
  if (!/^\d{2}:\d{2}$/.test(value)) throw new TypeError("Use HH:MM or local minutes.");
  const [hour, min] = value.split(":").map(Number);
  integer(hour, 0, 23, "hour"); integer(min, 0, 59, "minute");
  return hour * 60 + min;
}
const overlap = (a, b) => a.start < b.end && b.start < a.end;
function merge(blocks) {
  const out = [];
  for (const block of [...blocks].sort((a, b) => a.start - b.start || a.end - b.end)) {
    const last = out.at(-1);
    if (last && block.start <= last.end) last.end = Math.max(last.end, block.end);
    else out.push({ start: block.start, end: block.end });
  }
  return out;
}
/**
 * Calculation is injected from the EXISTING prayer engine: no duplicate astronomy.
 * Wall-clock minutes are local to date/timeZone. Cross-midnight work is split
 * explicitly into two dated requests. No UTC conversion or DST guessing occurs.
 */
export function scheduleDay({ date, timeZone, prayerParameters = {}, prayerTimes, calculatePrayers, routines = [], commitments = [], dayStart = "00:00", dayEnd = 1440, paddingBefore = 5, prayerDuration = 20 }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(`${date}T00:00:00Z`).toISOString().slice(0,10) !== date) throw new TypeError("Use a valid local YYYY-MM-DD date.");
  if(typeof timeZone!=="string"||!timeZone)throw new TypeError("Supply an explicit IANA time zone.");
  new Intl.DateTimeFormat("en", { timeZone }).format();
  const start = minute(dayStart), end = minute(dayEnd);
  if (start >= end) throw new TypeError("Day end must follow day start.");
  integer(paddingBefore, 0, 60, "prayer padding"); integer(prayerDuration, 1, 120, "prayer duration");
  const times = prayerTimes || calculatePrayers?.({ ...prayerParameters, date, timeZone });
  if (!times || typeof times.then === "function") throw new TypeError("Supply five calculated local prayer times synchronously.");
  let previous = -1;
  const prayers = PRAYERS.map(name => {
    const at = minute(times[name]);
    if (at <= previous) throw new TypeError("Prayer times must follow local daily order.");
    previous = at;
    return { id: name, kind: "prayer", start: Math.max(0, at - paddingBefore), end: Math.min(1440, at + prayerDuration) };
  });
  const fixed = commitments.map((x, i) => {
    const item = { id: String(x.id || `fixed-${i}`), kind: "commitment", start: minute(x.start), end: minute(x.end) };
    if (item.start >= item.end) throw new TypeError("Commitments cannot cross midnight.");
    return item;
  });
  const fixedConflicts = [];
  const allFixed = [...prayers, ...fixed];
  for (let i = 0; i < allFixed.length; i++) for (let j = i + 1; j < allFixed.length; j++) if (overlap(allFixed[i], allFixed[j])) fixedConflicts.push([allFixed[i].id, allFixed[j].id]);
  let blocked = merge(allFixed);
  if (!Array.isArray(routines) || routines.length > 100) throw new TypeError("Too many routines.");
  const ids = new Set();
  const jobs = routines.map((x, index) => {
    const id = String(x.id || "");
    if (!id || ids.has(id)) throw new TypeError("Routine IDs must be unique."); ids.add(id);
    const duration = integer(x.duration, 1, 1440, "duration");
    const earliest = Math.max(start, minute(x.earliest ?? start));
    const latest = Math.min(end, minute(x.latest ?? end));
    return { id, duration, earliest, latest, priority: integer(x.priority ?? 0, 0, 100, "priority"), index };
  }).sort((a,b) => b.priority - a.priority || a.latest - b.latest || a.index - b.index);
  const scheduled = [], unscheduled = [];
  for (const job of jobs) {
    let cursor = job.earliest;
    for (const block of blocked) {
      if (block.end <= cursor) continue;
      if (cursor + job.duration <= block.start) break;
      cursor = Math.max(cursor, block.end);
    }
    if (cursor + job.duration > job.latest) { unscheduled.push({ id: job.id, reason: "No collision-free slot within the requested window." }); continue; }
    const placed = { id: job.id, kind: "routine", start: cursor, end: cursor + job.duration };
    scheduled.push(placed); blocked = merge([...blocked, placed]);
  }
  return { date, timeZone, prayers, commitments: fixed, scheduled: scheduled.sort((a,b) => a.start-b.start), unscheduled, fixedConflicts };
}
