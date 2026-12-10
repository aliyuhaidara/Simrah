// v1.30 the sounds a learner can choose for prayer alarms and azkar reminders (My Deen → Prayer alarms → Sound).
// Shared with the server, which sends the chosen sound and its own buzz with each notification.
//   voice  a short Arabic call, from the administrator's recording if there is one, else the server's male Arabic
//          voice (made once and kept for everyone), else the phone's own Arabic voice
//   tone   a plain tone kept in the app (/media/alarms), with no bells or music
//   phone  the phone's own notification sound
// A phone shows a notification with its own sound when the app is closed (browsers don't let a website choose it);
// the chosen sound plays whenever the app is open, and each sound has its own buzz so it can be told apart anyway.
// "Save to my phone" lets a learner set it as the notification sound in the phone's settings.
export const SOUNDS = [
  { id: "hayya", kind: "voice", for: ["prayer"], name: "Hayya 'ala as-salah", en: "Come to prayer", ar: "حَيَّ عَلَى الصَّلَاةِ، حَيَّ عَلَى الصَّلَاة", buzz: [300, 120, 300, 120, 700, 400, 300, 120, 300, 120, 700] },
  { id: "falah", kind: "voice", for: ["prayer"], name: "Hayya 'ala al-falah", en: "Come to success", ar: "حَيَّ عَلَى الْفَلَاحِ، حَيَّ عَلَى الْفَلَاح", buzz: [600, 200, 600, 200, 600, 400, 600] },
  { id: "takbir", kind: "voice", for: ["prayer"], name: "Allahu akbar", en: "Allah is the Greatest", ar: "اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَر", buzz: [900, 300, 900, 300, 900] },
  { id: "subhan", kind: "voice", for: ["azkar"], name: "Subhanallahi wa bihamdih", en: "Glory be to Allah, and His is the praise", ar: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ", buzz: [150, 100, 150, 100, 150, 400, 150, 100, 150] },
  { id: "tahlil", kind: "voice", for: ["azkar"], name: "La ilaha illallah", en: "None is worthy of worship but Allah", ar: "لَا إِلَٰهَ إِلَّا اللَّهُ", buzz: [400, 150, 400] },
  { id: "astaghfir", kind: "voice", for: ["azkar"], name: "Astaghfirullah", en: "I seek Allah's forgiveness", ar: "أَسْتَغْفِرُ اللَّهَ", buzz: [250, 150, 250, 150, 250] },
  { id: "dawn", kind: "tone", for: ["prayer", "azkar"], name: "Dawn", en: "A soft rising tone", buzz: [200, 100, 400, 100, 800] },
  { id: "breeze", kind: "tone", for: ["prayer", "azkar"], name: "Breeze", en: "A slow, calm swell", buzz: [1200, 400, 1200] },
  { id: "clear", kind: "tone", for: ["prayer", "azkar"], name: "Clear", en: "Two clear tones", buzz: [350, 80, 500, 450, 350, 80, 500] },
  { id: "pulse", kind: "tone", for: ["prayer", "azkar"], name: "Gentle pulse", en: "Three soft beeps", buzz: [160, 120, 160, 120, 160, 500, 160, 120, 160, 120, 160] },
  { id: "rise", kind: "tone", for: ["prayer", "azkar"], name: "Rise", en: "Quick rising beeps", buzz: [120, 50, 120, 50, 120, 50, 300] },
  { id: "phone", kind: "phone", for: ["prayer", "azkar"], name: "My phone's own sound", en: "The notification sound set on your phone", buzz: [500, 250, 500, 250, 500, 250, 900] },
];
/** The Fajr call, played instead of the chosen voice at Fajr when the learner wants it. */
export const FAJR_CALL = { id: "fajr", kind: "voice", name: "As-salatu khayrun min an-nawm", en: "Prayer is better than sleep", ar: "الصَّلَاةُ خَيْرٌ مِنَ النَّوْمِ، الصَّلَاةُ خَيْرٌ مِنَ النَّوْم", buzz: [300, 120, 300, 120, 700, 400, 300, 120, 300, 120, 700] };
export const DEFAULT_SOUNDS = { prayer: "hayya", azkar: "subhan", fajr: true };
export const soundById = (id) => (id === "fajr" ? FAJR_CALL : SOUNDS.find((s) => s.id === id) || null);
export const soundsFor = (use) => SOUNDS.filter((s) => s.for.includes(use));
/** Cleans a learner's choice: { prayer, azkar, fajr }. */
export function cleanSounds(x = {}, cur = DEFAULT_SOUNDS) {
  const pick = (use, v, d) => (soundsFor(use).some((s) => s.id === v) ? v : d);
  return { prayer: pick("prayer", x.prayer, cur.prayer), azkar: pick("azkar", x.azkar, cur.azkar), fajr: x.fajr === undefined ? cur.fajr !== false : !!x.fajr };
}
/** Where a tone lives in the app. */
export const toneUrl = (id) => `/media/alarms/${id}.mp3`;
