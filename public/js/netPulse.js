// v2.99 How many requests are on their way, and how far an upload has got, so a pressed button can show it (craft.js).
// No imports and nothing from the page, so api.js can use it anywhere.
const heard = new Set();
export const pulse = { open: 0, part: null, failed: false };
const tell = () => { for (const f of heard) f(pulse); };
export const onPulse = (f) => { heard.add(f); return () => heard.delete(f); };

/** A request leaves. Call what this returns when it is over: done(true) if it worked, done(false) if not. */
export function sent() {
  if (!pulse.open) { pulse.failed = false; pulse.part = null; }
  pulse.open++; tell();
  let over = false;
  return (ok = true) => {
    if (over) return; over = true;
    pulse.open--; if (!ok) pulse.failed = true; if (!pulse.open) pulse.part = null;
    tell();
  };
}
/** The part of a file that has really gone, 0 to 1. */
export function portion(p) { pulse.part = Math.max(0, Math.min(1, p)); tell(); }
