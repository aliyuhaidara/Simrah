// v2.65 Simrah notifications, made over. Every push passes through polishPush() before it is sent, so whatever part of
// the app wrote it (study reminders, nudges, prayer alarms, al-Kahf, the inbox, the verse of the day), it arrives looking
// the same and reading well on a lock screen:
//   - a kind (study, prayer, quran, azkar, deen, chat, business, money, news) chosen from the tag and the link, which picks
//     Simrah's round portrait with the kind as a small coloured badge (/notify/simrah-<kind>.png) and a monochrome status-bar badge (/notify/badge.png),
//     in place of the old full portrait that took half the card;
//   - short titles: a leading emoji is dropped (Android already shows the icon), long titles are cut at a word and the
//     rest moves to the body, so "📖 Time for your 9pm study, Aliyu" no longer shows as "📖 Time for…";
//   - tidy bodies: no wrapping quotes, no doubled spaces, at most 150 characters ending on a word;
//   - two useful buttons when the sender gave none ("Start now" and "Not now" for study, "Read" and "Listen" for the
//     Qur'an, "Open" for the rest), a timestamp, and a group per kind so several of the same kind stack together.
// Pure (no I/O), tested in tests/v265.test.mjs.

export const PUSH_KINDS = {
  study: { label: "Study", color: "#2563eb" },
  prayer: { label: "Prayer", color: "#0b6b4f" },
  quran: { label: "Qur'an", color: "#b98b1f" },
  azkar: { label: "Azkar", color: "#0e7c86" },
  deen: { label: "My Deen", color: "#0b6b4f" },
  chat: { label: "Messages", color: "#7c3aed" },
  call: { label: "Calls", color: "#16a34a" }, // v2.90 Simchat calls (2.89): keep Answer / Decline, no extra buttons
  business: { label: "Business", color: "#147d72" },
  money: { label: "Payments", color: "#b45309" },
  news: { label: "Simrah", color: "#0f172a" },
};

/** Which kind a notification is, from what the sender gave. */
export function pushKind(d = {}) {
  const tag = String(d.tag || "").toLowerCase(), url = String(d.url || "").toLowerCase(), text = `${d.title || ""} ${d.body || ""}`.toLowerCase();
  if (d.kind && PUSH_KINDS[d.kind]) return d.kind;
  if (tag.startsWith("call-") || /[?&]call=/.test(url)) return "call";
  if (tag.startsWith("office") || /^\/(office|meeting)/.test(url)) return "business"; // v3.4 Office Desk
  if (/prayer|adhan|deen-p-|salah|iqamah/.test(tag) || /\b(fajr|dhuhr|zuhr|asr|maghrib|isha)\b/.test(text)) return "prayer";
  if (/kahf|quran|verse/.test(tag) || url.startsWith("/deen/quran")) return "quran";
  if (/azkar|adhkar|dhikr/.test(tag) || url.startsWith("/deen/azkar")) return "azkar";
  if (tag.startsWith("deen") || tag.startsWith("usrah") || url.startsWith("/deen")) return "deen";
  if (/pay|wallet|invoice|billing|plan|referral|topup|refund/.test(tag) || /^\/(plans|wallet|billing)/.test(url)) return "money";
  if (tag.startsWith("biz") || url.startsWith("/business")) return "business";
  if (/chat|inbox|message|circle|support|sticker/.test(tag) || /^\/(chat|inbox|messages)/.test(url)) return "chat";
  if (/slot|study|nudge|streak|review|lesson|exam|reminder|challenge|games/.test(tag) || /^\/(today|study|topic|review|quiz|module)/.test(url)) return "study";
  return "news";
}

const EMOJI = /^(?:[\p{Extended_Pictographic}\p{Emoji_Presentation}\u200d\ufe0f\u{1F3FB}-\u{1F3FF}]+\s*)+/u;
const EMOJI_END = /(?:\s*[\p{Extended_Pictographic}\p{Emoji_Presentation}\u200d\ufe0f\u{1F3FB}-\u{1F3FF}]+)+$/u;
const squash = (s) => String(s || "").replace(/\s+/g, " ").trim();
/** Cuts at a word, adding "…", so nothing ends mid-word. */
export function clipWords(s, max) {
  s = squash(s);
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1), at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,;:·–-]+$/, "")}…`;
}

const DEFAULT_ACTIONS = {
  study: [{ action: "open", title: "Start now" }, { action: "dismiss", title: "Not now" }],
  quran: [{ action: "open", title: "Read" }, { action: "listen", title: "Listen" }],
  azkar: [{ action: "open", title: "Begin" }, { action: "dismiss", title: "Later" }],
  chat: [{ action: "open", title: "Reply" }],
  business: [{ action: "open", title: "Open" }],
  money: [{ action: "open", title: "View" }],
};

/** The notification as it should be sent. Keeps every field the sender gave that it doesn't improve. */
export function polishPush(input = {}) {
  const d = { ...input };
  const kind = pushKind(d);
  let title = squash(d.title).replace(EMOJI, "").replace(EMOJI_END, "");
  let body = squash(squash(d.body).replace(EMOJI, "").replace(EMOJI_END, "")).replace(/^["“'‘]+|["”'’]+$/g, "").replace(/[“”]/g, "").trim();
  // A title that won't fit on one line: keep its first part, move the rest to the start of the body.
  if (title.length > 44) {
    const at = title.slice(0, 44).search(/[,:·–—-]\s[^,:·–—-]*$/);
    if (at > 12) { const rest = title.slice(at + 1).replace(/^[\s,:·–—-]+/, ""); title = title.slice(0, at).trim(); body = rest ? `${rest}. ${body}`.trim() : body; }
    else title = clipWords(title, 44);
  }
  title = title || PUSH_KINDS[kind].label;
  body = clipWords(body, 150);
  const actions = Array.isArray(d.actions) && d.actions.length ? d.actions : DEFAULT_ACTIONS[kind] || [];
  return {
    ...d, kind, title, body,
    icon: `/notify/simrah-${kind}.png`, badge: "/notify/badge.png", // v2.90 Simrah herself, with the kind as a small badge
    actions: actions.filter((a) => a && a.action && a.title).slice(0, 2).map((a) => ({ action: String(a.action).slice(0, 20), title: clipWords(a.title, 20) })),
    group: kind, timestamp: Number(d.timestamp) || Date.now(),
  };
}
