// v2.33 Free trials, set by an administrator for each category of user (Administration → Free trials).
//   research : Academic Research environment (default 1 day; it was two weeks)
//   business : Business workspace (default 14 days)
//   learners : a taste of the Plus plan for learners on Starter while learners are charged (default 0 = off)
// A change applies to trials that start from now on, and to a trial that is still running and has not yet
// been extended by an administrator (see `trialEndsFor`).
import { getSetting, putSetting } from "./settings.js";
import { HttpError } from "./http.js";

export const TRIAL_CATEGORIES = {
  research: { label: "Academic Research", note: "Starts the first time a researcher opens the research environment.", default: 1 },
  business: { label: "Business", note: "Starts the first time a business owner opens the workspace.", default: 14 },
  learners: { label: "Learners (Plus plan taste)", note: "Only when learners are charged: new learners on Starter get Plus allowances for this long from sign-up. 0 turns it off.", default: 0 },
};
export const MAX_TRIAL_DAYS = 365;

/** Days of free trial for one category, with the administrator's change. */
export function trialDays(category) {
  const def = TRIAL_CATEGORIES[category]?.default ?? 0;
  const saved = (getSetting("trialDays", {}) || {})[category];
  return Number.isInteger(saved) && saved >= 0 && saved <= MAX_TRIAL_DAYS ? saved : def;
}
export const trialMs = (category) => trialDays(category) * 86_400_000;

export function allTrialDays() {
  return Object.entries(TRIAL_CATEGORIES).map(([id, c]) => ({ id, label: c.label, note: c.note, days: trialDays(id), default: c.default, max: MAX_TRIAL_DAYS }));
}
export function saveTrialDays(input = {}) {
  const saved = { ...(getSetting("trialDays", {}) || {}) };
  for (const id of Object.keys(TRIAL_CATEGORIES)) {
    if (input[id] === undefined || input[id] === "") continue;
    const n = Number(input[id]);
    if (!Number.isInteger(n) || n < 0 || n > MAX_TRIAL_DAYS) throw new HttpError(400, `${TRIAL_CATEGORIES[id].label}: free trial must be a whole number of days from 0 to ${MAX_TRIAL_DAYS}.`);
    saved[id] = n;
  }
  putSetting("trialDays", saved);
  return allTrialDays();
}
export const TRIAL_WORD = (days) => (days === 1 ? "one-day" : `${days}-day`);
// The Business workspace (a separate module) reads its trial length through this bridge.
globalThis.__simrahTrialDays = trialDays;
