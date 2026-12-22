// v2.64.7 The languages Simrah Next listens to and answers in. One list for the server; the phone keeps a copy in
// public/js/next/langs.js (a test checks the two agree).
//   scribe / whisper: the code the speech service wants, when it has the language (otherwise it is left to work it out)
//   speak: Simrah's natural voice can read it aloud (voice.js); the others are shown as text
export const NG_LANGS = [
  { code: "en", name: "English", short: "English", speak: true },
  { code: "ha", name: "Hausa", short: "Hausa", scribe: "hau", whisper: "ha", speak: true },
  { code: "yo", name: "Yoruba", short: "Yoruba", scribe: "yor", whisper: "yo", speak: true },
  { code: "ig", name: "Igbo", short: "Igbo", scribe: "ibo", whisper: "ig", speak: true },
  { code: "pcm", name: "Nigerian Pidgin", short: "Pidgin", speak: true },
  { code: "ff", name: "Fulfulde (Fula)", short: "Fulfulde", speak: true },
  { code: "kr", name: "Kanuri", short: "Kanuri" },
  { code: "tiv", name: "Tiv", short: "Tiv" },
  { code: "ibb", name: "Ibibio", short: "Ibibio" },
  { code: "efi", name: "Efik", short: "Efik" },
  { code: "bin", name: "Edo (Bini)", short: "Edo" },
  { code: "ijw", name: "Ijaw (Izon)", short: "Ijaw" },
  { code: "igl", name: "Igala", short: "Igala" }, // v2.94
  { code: "nup", name: "Nupe", short: "Nupe" },
];
export const NG_LANG_BY = Object.fromEntries(NG_LANGS.map((l) => [l.code, l]));
