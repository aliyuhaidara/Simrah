// v2.64.7 Languages for Simrah Next (same list as src/nigerianLanguages.js).
export const NG_LANGS = [
  ["en", "English", "English", true], ["ha", "Hausa", "Hausa", true], ["yo", "Yoruba", "Yoruba", true], ["ig", "Igbo", "Igbo", true],
  ["pcm", "Nigerian Pidgin", "Pidgin", true], ["ff", "Fulfulde (Fula)", "Fulfulde", true], ["kr", "Kanuri", "Kanuri", false],
  ["tiv", "Tiv", "Tiv", false], ["ibb", "Ibibio", "Ibibio", false], ["efi", "Efik", "Efik", false], ["bin", "Edo (Bini)", "Edo", false],
  ["ijw", "Ijaw (Izon)", "Ijaw", false], ["igl", "Igala", "Igala", false], ["nup", "Nupe", "Nupe", false],
]; // [code, full name, short name, Simrah can read it aloud]
export const REPLY_LANGS = Object.fromEntries(NG_LANGS.map(([c, n]) => [c, n]));
export const canSpeak = (code) => NG_LANGS.some(([c, , , s]) => c === code && s);
