// v3.4 The languages people talk to Simrah in, by voice or in writing, wherever she answers: her small chat window, Chef
// Simrah, the Nikah and Usrah lessons and Reset & Rise. One list for the phone and the server (src/answerLangs.js).
//   code, English name, its own name, the badge on the button, what a phone's own speech recogniser calls it
//   read: Simrah's voice can read it aloud. The others are shown as text.
export const TALK_LANGS = [
  { code: "en", name: "English", own: "English", tag: "EN", read: true },
  { code: "ha", name: "Hausa", own: "Hausa", tag: "HA", phone: "ha-NG", read: true },
  { code: "yo", name: "Yoruba", own: "Yorùbá", tag: "YO", phone: "yo-NG", read: true },
  { code: "ig", name: "Igbo", own: "Igbo", tag: "IG", phone: "ig-NG", read: true },
  { code: "pcm", name: "Nigerian Pidgin", own: "Naijá (Pidgin)", tag: "PCM", read: true },
  { code: "ff", name: "Fulfulde", own: "Fulfulde", tag: "FF", read: true },
  { code: "kr", name: "Kanuri", own: "Kanuri", tag: "KR" },
  { code: "tiv", name: "Tiv", own: "Tiv", tag: "TIV" },
  { code: "ibb", name: "Ibibio", own: "Ibibio", tag: "IBB" },
  { code: "efi", name: "Efik", own: "Efik", tag: "EFI" },
  { code: "bin", name: "Edo (Bini)", own: "Edo", tag: "EDO" },
  { code: "ijw", name: "Ijaw (Izon)", own: "Izon", tag: "IJO" },
  { code: "igl", name: "Igala", own: "Igala", tag: "IGL" },
  { code: "nup", name: "Nupe", own: "Nupe", tag: "NUP" },
  { code: "ar", name: "Arabic", own: "العربية", tag: "AR", phone: "ar-SA", read: true, rtl: true },
  { code: "fr", name: "French", own: "Français", tag: "FR", phone: "fr-FR", read: true },
  { code: "sw", name: "Swahili", own: "Kiswahili", tag: "SW", phone: "sw-KE" },
  { code: "ur", name: "Urdu", own: "اردو", tag: "UR", phone: "ur-PK", rtl: true },
];
export const TALK_BY = Object.fromEntries(TALK_LANGS.map((l) => [l.code, l]));
/** Heard by the phone itself; every other language but English is written down on the server. */
export const HEARD_BY_PHONE = ["ar", "fr", "sw", "ur"];
export const talkLang = (v) => (TALK_BY[v] ? v : "en");
export const canRead = (v) => !v || !!TALK_BY[v]?.read;
export const langLabel = (l) => (l.own === l.name ? l.name : `${l.own} · ${l.name}`);

// The few words around the microphone, in the languages we can write with care. The rest use plain English.
const WORDS = {
  en: { write: (n) => `Message ${n}…`, hear: "Listening… tap the mic when you're done", down: "Writing down what you said…", on: (n) => `${n} answers in English.`, type: "Or type it here…" },
  ha: { write: (n) => `Rubuta wa ${n}…`, hear: "Ina saurare… danna makirufo idan ka gama", down: "Ina rubuta abin da ka faɗa…", on: (n) => `Za ku yi magana da Hausa. ${n} za ta ba ku amsa da Hausa.`, type: "Ko ka rubuta a nan…" },
  yo: { write: (n) => `Kọ̀wé sí ${n}…`, hear: "Mò ń gbọ́… tẹ makirofóònù tí o bá parí", down: "Mò ń kọ ohun tí o sọ…", on: (n) => `${n} yóò dá ọ lóhùn ní Yorùbá.`, type: "Tàbí kọ ọ́ síbí…" },
  ig: { write: (n) => `Degara ${n}…`, hear: "Ana m ege ntị… pịa igwe okwu ma i mechaa", down: "Ana m ede ihe i kwuru…", on: (n) => `${n} ga-aza gị n'Igbo.`, type: "Ma ọ bụ dee ya ebe a…" },
  pcm: { write: (n) => `Write give ${n}…`, hear: "I dey hear you… press the mic when you finish", down: "I dey write wetin you talk…", on: (n) => `${n} go answer you for Pidgin.`, type: "Abi type am here…" },
  fr: { write: (n) => `Écrivez à ${n}…`, hear: "Je vous écoute… touchez le micro quand vous avez fini", down: "J'écris ce que vous avez dit…", on: (n) => `${n} vous répond en français.`, type: "Ou écrivez ici…" },
  ar: { write: (n) => `اكتب إلى ${n}…`, hear: "أستمع إليك… اضغط على الميكروفون عندما تنتهي", down: "أكتب ما قلته…", on: (n) => `ستجيبك ${n} بالعربية.`, type: "أو اكتب هنا…" },
};
export function talkWords(code) {
  if (WORDS[code]) return WORDS[code];
  const l = TALK_BY[code]; return l ? { ...WORDS.en, on: (n) => `${n} answers in ${l.name}.${l.read ? "" : ` She writes it; her voice can't read ${l.name} aloud yet.`}` } : WORDS.en;
}
/** Chef Simrah writes a recipe in the languages her voice can read, so the cook-along always speaks. Same list in src/chef.js. */
export const CHEF_LANGS = TALK_LANGS.filter((l) => l.read).map((l) => l.code);
/** The Rawdatul Ilm Academy's lessons ("" is English). Same codes as DEEN_LANGS in src/deenDeep.js. */
export const DEEN_LANG_NAMES = { "": "English", ha: "Hausa", yo: "Yorùbá", ig: "Igbo", pcm: "Pidgin", ff: "Fulfulde", igl: "Igala", fr: "Français" };
/** For a post or a campaign: [value, label]. The value goes to the AI as it is; "Both" is the older name for English and Hausa. */
export const COPY_LANGS = [...CHEF_LANGS.map((c) => [TALK_BY[c].name, TALK_BY[c].name]), ["Both", "English and Hausa"], ...["Yoruba", "Igbo", "Nigerian Pidgin", "French", "Arabic"].map((n) => [`English and ${n}`, `English and ${n}`])];
/** What the AI is told about it. */
export const copyLang = (v) => { const two = v === "Both" ? "Hausa" : /^English and (.+)$/.exec(v || "")?.[1]; return two ? `write each text in English, then the same in ${two}` : v || "English"; };
