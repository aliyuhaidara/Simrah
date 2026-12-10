// v1.25 Nikah and Usrah become a year: 52 weekly sessions each, in twelve months, the first twelve of v1.24 among them
// (their ids are kept, so what a circle finished still counts). A circle that finishes all 52 earns a certificate.
import { COUPLE_SESSIONS, FAMILY_SESSIONS } from "./together.js";
import { COUPLE_MORE, COUPLE_MONTHS } from "./year/couple-year.js";
import { FAMILY_MORE, FAMILY_MONTHS } from "./year/family-year.js";

const index = new Map([...COUPLE_SESSIONS, ...FAMILY_SESSIONS, ...COUPLE_MORE, ...FAMILY_MORE].map((s) => [s.id, s]));
const build = (months) => months.map((m) => ({ n: m.n, title: m.title, sessions: m.ids.map((id) => index.get(id)) }));
export const YEAR = { couple: build(COUPLE_MONTHS), family: build(FAMILY_MONTHS) };
const LISTS = { couple: YEAR.couple.flatMap((m) => m.sessions), family: YEAR.family.flatMap((m) => m.sessions) };

/** The 52 sessions of a circle's year, in order. */
export const curriculum = (kind) => (kind === "couple" ? LISTS.couple : LISTS.family);
export const sessionById = (id) => index.get(id) || null;
/** The months of the year for a kind of circle: [{ n, title, sessions }]. */
export const monthsFor = (kind) => (kind === "couple" ? YEAR.couple : YEAR.family);
/** Which month a session is in (1 to 12). */
export const monthOf = (kind, id) => monthsFor(kind).find((m) => m.sessions.some((s) => s.id === id))?.n || null;
export const ALL_TOGETHER = [...index.values()];
