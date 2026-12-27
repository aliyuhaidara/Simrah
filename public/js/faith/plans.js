// v2.92 reading plans. The long ones are worked out from the Bible's own chapters; the short ones follow a theme.
import { BOOKS, bookById } from "./books.js";
const chaptersOf = (ids) => ids.flatMap((id) => Array.from({ length: bookById[id].chapters }, (_, i) => `${id}.${i + 1}`));
const spread = (list, days) => Array.from({ length: days }, (_, d) => list.slice(Math.floor((d * list.length) / days), Math.floor(((d + 1) * list.length) / days)));
const OT = BOOKS.filter((b) => !b.nt && !["PSA", "PRO"].includes(b.id)).map((b) => b.id), NT = BOOKS.filter((b) => b.nt).map((b) => b.id);
const weave = (a, b) => a.map((x, i) => [...x, ...(b[i] || [])]);
const T = (id, name, icon, about, days) => ({ id, name, icon, about, days: days.map((d) => d.split(",").map((x) => x.trim())), short: true });
export const PLANS = [
  { id: "year", name: "The whole Bible in a year", icon: "book", about: "Old Testament, New Testament and a psalm or proverb: about 15 minutes a day.", days: weave(weave(spread(chaptersOf(OT), 365), spread(chaptersOf(NT), 365)), spread(chaptersOf(["PSA", "PRO"]), 365)) },
  { id: "nt90", name: "New Testament in 90 days", icon: "sparkle", about: "Three chapters a day, from Matthew to Revelation.", days: spread(chaptersOf(NT), 90) },
  { id: "gospels", name: "Walk with Jesus: the Gospels in 30 days", icon: "cross", about: "Matthew, Mark, Luke and John.", days: spread(chaptersOf(["MAT", "MRK", "LUK", "JHN"]), 30) },
  { id: "proverbs", name: "A proverb a day", icon: "bulb", about: "31 chapters, one for each day of the month.", days: spread(chaptersOf(["PRO"]), 31) },
  { id: "psalms", name: "The Psalms in 30 days", icon: "music", about: "Five psalms a day, for every mood.", days: spread(chaptersOf(["PSA"]), 30) },
  T("new", "New to the faith", "seed", "Two weeks to meet Jesus and begin well.", ["JHN.1", "JHN.3", "LUK.15", "EPH.2", "ROM.5", "ROM.8", "JHN.15", "MAT.6", "PSA.23", "ACT.2", "1CO.13", "PHP.4", "JAS.1", "1JN.1"]),
  T("peace", "Peace in anxious times", "leaf", "Seven days for a worried heart.", ["PHP.4", "PSA.46", "MAT.6", "ISA.41", "PSA.91", "JHN.14", "1PE.5"]),
  T("exam", "Exam season", "cap", "Seven days of wisdom, focus and calm.", ["PRO.2", "JAS.1", "DAN.1", "JOS.1", "PSA.121", "1KI.3", "PHP.4"]),
  T("work", "Faith at work", "briefcase", "Seven days on honest work and money.", ["GEN.41", "PRO.11", "COL.3", "MAT.25", "NEH.2", "ECC.3", "1TI.6"]),
  T("marriage", "Love and marriage", "ring", "Seven days, best read together.", ["GEN.2", "1CO.13", "EPH.5", "RUT.1, RUT.2", "RUT.3, RUT.4", "COL.3", "1PE.3"]),
  T("grief", "When you are grieving", "heart", "Seven gentle days.", ["PSA.34", "JHN.11", "PSA.23", "LAM.3", "1TH.4", "2CO.1", "REV.21"]),
  T("spirit", "The Holy Spirit", "dove", "Seven days with the Helper.", ["JHN.14", "JHN.16", "ACT.1", "ACT.2", "ROM.8", "GAL.5", "1CO.12"]),
  T("easter", "Holy Week", "cross", "Eight days, from Palm Sunday to Easter.", ["LUK.19", "MAT.21", "MAT.24", "MAT.26", "JHN.13", "JHN.18, JHN.19", "PSA.22", "JHN.20"]),
  T("christmas", "The Christmas story", "star", "Seven days to Bethlehem.", ["ISA.9", "MIC.5", "LUK.1", "MAT.1", "LUK.2", "MAT.2", "JHN.1"]),
];
export const planById = Object.fromEntries(PLANS.map((p) => [p.id, p]));
export const chapterName = (k) => { const [b, c] = k.split("."); return `${b === "PSA" ? "Psalm" : bookById[b].name} ${c}`; };
