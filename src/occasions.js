/*
 * Special days the administrator can send a greeting for. Fixed days repeat every year; moving days (Easter and the
 * Islamic festivals) are listed for the next few years. Islamic dates depend on the moon being sighted, so they can
 * be a day out: the administrator confirms the date before scheduling.
 *
 * {name} in a title or message becomes each learner's first name.
 */
const FIXED = [
  { id: "new-year", name: "New Year", month: 1, day: 1, icon: "sparkle", title: "Happy New Year, {name}! 🎉", body: "A new year, a fresh start. Small steps every day add up to big results. Let's make this your best study year yet.", url: "/" },
  { id: "education-day", name: "International Day of Education", month: 1, day: 24, icon: "book", title: "Happy Education Day, {name} 📚", body: "Learning changes everything. Thank you for choosing to grow a little every day. Keep going.", url: "/" },
  { id: "workers-day", name: "Workers' Day", month: 5, day: 1, icon: "briefcase", title: "Happy Workers' Day, {name}!", body: "Your effort matters, at work and in your studies. Enjoy the day, and come back refreshed.", url: "/" },
  { id: "childrens-day", name: "Children's Day", month: 5, day: 27, icon: "heart", title: "Happy Children's Day! 🎈", body: "Every great learner started with curiosity. Keep asking questions, {name}.", url: "/" },
  { id: "democracy-day", name: "Democracy Day", month: 6, day: 12, icon: "flag", title: "Happy Democracy Day, {name}", body: "Wishing you a restful public holiday. A short revision session is a good way to end the day.", url: "/" },
  { id: "youth-day", name: "International Youth Day", month: 8, day: 12, icon: "star", title: "Happy Youth Day, {name}! ⭐", body: "Your energy and ideas are the future. Keep learning, keep building.", url: "/" },
  { id: "independence", name: "Independence Day", month: 10, day: 1, icon: "flag", title: "Happy Independence Day, {name}! 🇳🇬", body: "Wishing you a joyful holiday. Proud of every step you are taking in your learning.", url: "/" },
  { id: "teachers-day", name: "World Teachers' Day", month: 10, day: 5, icon: "user", title: "Happy Teachers' Day! 🍎", body: "To every teacher and lecturer, and everyone who helps others learn: thank you.", url: "/" },
  { id: "christmas", name: "Christmas", month: 12, day: 25, icon: "heart", title: "Merry Christmas, {name}! 🎄", body: "Wishing you and your family joy, peace and rest. Thank you for learning with us this year.", url: "/" },
  { id: "boxing-day", name: "Boxing Day", month: 12, day: 26, icon: "heart", title: "Enjoy Boxing Day, {name}", body: "Rest well today. When you're ready, a quick revision keeps things fresh.", url: "/" },
];
// Moving days. approx = depends on the moon, confirm before sending.
const MOVING = [
  { id: "good-friday", name: "Good Friday", dates: ["2026-04-03", "2027-03-26", "2028-04-14"], icon: "heart", title: "Blessed Good Friday, {name}", body: "Wishing you a peaceful and reflective day.", url: "/" },
  { id: "easter", name: "Easter", dates: ["2026-04-05", "2027-03-28", "2028-04-16"], icon: "sparkle", title: "Happy Easter, {name}! 🐣", body: "Wishing you joy, hope and a restful holiday with the people you love.", url: "/" },
  { id: "ramadan", name: "Start of Ramadan", approx: true, dates: ["2026-02-18", "2027-02-08", "2028-01-28"], icon: "star", title: "Ramadan Mubarak, {name} 🌙", body: "Wishing you a blessed month of peace, reflection and strength. Your study plan can be as light as you need it to be.", url: "/timetable" },
  { id: "eid-fitr", name: "Eid al-Fitr", approx: true, dates: ["2026-03-20", "2027-03-10", "2028-02-27"], icon: "star", title: "Eid Mubarak, {name}! 🌙", body: "Wishing you and your family a joyful Eid filled with blessings. Enjoy the celebration, you've earned it.", url: "/" },
  { id: "eid-adha", name: "Eid al-Adha", approx: true, dates: ["2026-05-27", "2027-05-17", "2028-05-05"], icon: "star", title: "Eid al-Adha Mubarak, {name}! 🌙", body: "Wishing you a blessed Eid of generosity, family and peace.", url: "/" },
  { id: "islamic-new-year", name: "Islamic New Year", approx: true, dates: ["2026-06-16", "2027-06-06", "2028-05-26"], icon: "calendar", title: "Happy Islamic New Year, {name}", body: "Wishing you a blessed new year of growth and good health.", url: "/" },
  { id: "mawlid", name: "Mawlid (Eid-el-Maulud)", approx: true, dates: ["2026-08-25", "2027-08-14", "2028-08-03"], icon: "star", title: "Blessed Mawlid, {name}", body: "Wishing you a peaceful and blessed day with family and friends.", url: "/" },
];

const pad = (n) => String(n).padStart(2, "0");

/** The next `count` occasions on or after `from` (a Date), soonest first. */
export function upcomingOccasions(from = new Date(), count = 12) {
  const today = `${from.getUTCFullYear()}-${pad(from.getUTCMonth() + 1)}-${pad(from.getUTCDate())}`;
  const out = [];
  for (const o of FIXED) {
    for (const y of [from.getUTCFullYear(), from.getUTCFullYear() + 1]) {
      const date = `${y}-${pad(o.month)}-${pad(o.day)}`;
      if (date >= today) { out.push({ id: o.id, name: o.name, date, approx: false, icon: o.icon, title: o.title, body: o.body, url: o.url }); break; }
    }
  }
  for (const o of MOVING) {
    const date = o.dates.find((d) => d >= today);
    if (date) out.push({ id: o.id, name: o.name, date, approx: !!o.approx, icon: o.icon, title: o.title, body: o.body, url: o.url });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, count);
}
