// v1.30 the Qur'an reciters an administrator can choose from (Administration → My Deen → Reciter). Learners hear the
// chosen one everywhere: the Qur'an, the azkar's ayahs and saved surahs.
// v2.22 more than 40 world-renowned reciters, and each learner can pick their own in the Qur'an reader. Sources:
//   in  cdn.islamic.network, one file per ayah at [lighter, fuller] kbps (the original fourteen)
//   ea  everyayah.com, one file per ayah (SSSAAA.mp3), folders checked against everyayah's own list
//   mq  cdn.mp3quran.net, one file per surah with ayah timings from mp3quran's API (the player follows each ayah)
//   qa  download.quranicaudio.com, one file per surah (no timings: the reader shows the surah playing)
// Audio streams on demand; only the next ayah is preloaded. `mode` "ayah" reciters also serve the azkar and
// offline downloads; "surah" reciters are for listening in the reader.
const ea = (id, folder, low, name, ar, note) => ({ id, src: "ea", mode: "ayah", folder, low: low || folder, name, ar, note });
const mq = (id, server, timing, name, ar, note) => ({ id, src: "mq", mode: "surah", server, timing, name, ar, note });

export const RECITERS = [
  { id: "ar.alafasy", src: "in", mode: "ayah", name: "Mishary Rashid Alafasy", ar: "مشاري راشد العفاسي", kbps: [64, 128], note: "Kuwait · clear and melodious" },
  { id: "ar.abdurrahmaansudais", src: "in", mode: "ayah", name: "Abdur-Rahman as-Sudais", ar: "عبد الرحمن السديس", kbps: [64, 192], note: "Imam of the Haram, Makkah" },
  { id: "ar.saoodshuraym", src: "in", mode: "ayah", name: "Sa'ud ash-Shuraym", ar: "سعود الشريم", kbps: [64, 64], note: "Imam of the Haram, Makkah" },
  { id: "ar.mahermuaiqly", src: "in", mode: "ayah", name: "Maher al-Mu'aiqly", ar: "ماهر المعيقلي", kbps: [64, 128], note: "Imam of the Haram, Makkah" },
  ea("ea.ghamadi", "Ghamadi_40kbps", "", "Saad al-Ghamdi", "سعد الغامدي", "Saudi Arabia · beloved for memorisation"),
  ea("ea.dussary", "Yasser_Ad-Dussary_128kbps", "", "Yasser ad-Dossari", "ياسر الدوسري", "Imam of the Haram, Makkah"),
  ea("ea.qatami", "Nasser_Alqatami_128kbps", "", "Nasser al-Qatami", "ناصر القطامي", "Saudi Arabia · moving and emotive"),
  { id: "ar.abdulbasitmurattal", src: "in", mode: "ayah", name: "Abdul Basit Abdus Samad (Murattal)", ar: "عبد الباسط عبد الصمد", kbps: [64, 192], note: "Egypt · much loved across Nigeria" },
  ea("ea.basit.mujawwad", "Abdul_Basit_Mujawwad_128kbps", "", "Abdul Basit Abdus Samad (Mujawwad)", "عبد الباسط عبد الصمد (مجود)", "Egypt · the classic melodic style"),
  { id: "ar.husary", src: "in", mode: "ayah", name: "Mahmoud Khalil al-Husary", ar: "محمود خليل الحصري", kbps: [64, 128], note: "Egypt · slow and exact, good for learning" },
  ea("ea.husary.mujawwad", "Husary_128kbps_Mujawwad", "Husary_Mujawwad_64kbps", "Mahmoud Khalil al-Husary (Mujawwad)", "الحصري (مجود)", "Egypt · melodic"),
  ea("ea.husary.muallim", "Husary_Muallim_128kbps", "", "Al-Husary (Teacher, with repetition)", "الحصري (المعلم)", "For learning to recite"),
  { id: "ar.minshawi", src: "in", mode: "ayah", name: "Muhammad Siddiq al-Minshawi", ar: "محمد صديق المنشاوي", kbps: [128, 128], note: "Egypt · warm and moving" },
  ea("ea.minshawi.mujawwad", "Minshawy_Mujawwad_192kbps", "Minshawy_Mujawwad_64kbps", "Al-Minshawi (Mujawwad)", "المنشاوي (مجود)", "Egypt · melodic"),
  ea("ea.juhany", "Abdullaah_3awwaad_Al-Juhaynee_128kbps", "", "Abdullah Awad al-Juhany", "عبد الله عواد الجهني", "Imam of the Haram, Makkah"),
  mq("mq.baleela", "https://cdn.mp3quran.net/audio/bandar-baleela/r1/", 217, "Bandar Baleela", "بندر بليلة", "Imam of the Haram, Makkah · full surahs"),
  ea("ea.alijaber", "Ali_Jaber_64kbps", "", "Ali Jaber", "علي جابر", "Former imam of the Haram, Makkah"),
  ea("ea.faresabbad", "Fares_Abbad_64kbps", "", "Fares Abbad", "فارس عباد", "Yemen · calm"),
  { id: "ar.hanirifai", src: "in", mode: "ayah", name: "Hani ar-Rifai", ar: "هاني الرفاعي", kbps: [64, 192], note: "Saudi Arabia · gentle" },
  mq("mq.abkar", "https://cdn.mp3quran.net/audio/idrees-abkar/r1/", 12, "Idris Abkar", "إدريس أبكر", "Saudi Arabia · full surahs"),
  ea("ea.bukhatir", "Salaah_AbdulRahman_Bukhatir_128kbps", "", "Salah Bukhatir", "صلاح بو خاطر", "UAE"),
  { id: "ar.ahmedajamy", src: "in", mode: "ayah", name: "Ahmed al-Ajamy", ar: "أحمد العجمي", kbps: [64, 128], note: "Saudi Arabia" },
  { id: "ar.muhammadjibreel", src: "in", mode: "ayah", name: "Muhammad Jibreel", ar: "محمد جبريل", kbps: [128, 128], note: "Egypt" },
  ea("ea.mustafaismail", "Mustafa_Ismail_48kbps", "", "Mustafa Ismail", "مصطفى إسماعيل", "Egypt · master of the maqamat"),
  { id: "ar.shaatree", src: "in", mode: "ayah", name: "Abu Bakr ash-Shatri", ar: "أبو بكر الشاطري", kbps: [64, 128], note: "Saudi Arabia" },
  { id: "ar.abdullahbasfar", src: "in", mode: "ayah", name: "Abdullah Basfar", ar: "عبد الله بصفر", kbps: [64, 192], note: "Saudi Arabia · steady pace" },
  ea("ea.akhdar", "Ibrahim_Akhdar_64kbps", "Ibrahim_Akhdar_32kbps", "Ibrahim al-Akhdar", "إبراهيم الأخضر", "Madinah · beautiful tajweed"),
  { id: "ar.muhammadayyoub", src: "in", mode: "ayah", name: "Muhammad Ayyub", ar: "محمد أيوب", kbps: [128, 128], note: "Madinah" },
  ea("ea.qahtani", "Khaalid_Abdullaah_al-Qahtaanee_192kbps", "", "Khalid al-Qahtani", "خالد القحطاني", "Saudi Arabia"),
  ea("ea.budair", "Salah_Al_Budair_128kbps", "", "Salah al-Budair", "صلاح البدير", "Imam of the Prophet's Mosque, Madinah"),
  mq("mq.sayegh", "https://cdn.mp3quran.net/audio/tawfeeq-sayegh/r1/", 17, "Tawfeeq as-Sayegh", "توفيق الصايغ", "Saudi Arabia · full surahs"),
  { id: "qa.patel", src: "qa", mode: "surah", server: "https://download.quranicaudio.com/quran/muhammad_patel/", name: "Muhammad Sulaiman Patel", ar: "محمد سليمان باتيل", note: "South Africa · full surahs" },
  mq("mq.kurdi", "https://cdn.mp3quran.net/audio/raad-kurdi/r1/", 221, "Raad al-Kurdi", "رعد الكردي", "Iraq · full surahs"),
  { id: "mq.balushi", src: "mq", mode: "surah", server: "https://cdn.mp3quran.net/audio/hazza-balushi/r1/", timing: 0, name: "Hazza al-Balushi", ar: "هزاع البلوشي", note: "Oman · full surahs (91 so far)" },
  { id: "ar.hudhaify", src: "in", mode: "ayah", name: "Ali al-Hudhaify", ar: "علي الحذيفي", kbps: [64, 128], note: "Imam of the Prophet's Mosque, Madinah" },
  ea("ea.tablawi", "Mohammad_al_Tablaway_128kbps", "Mohammad_al_Tablaway_64kbps", "Muhammad at-Tablawi", "محمد الطبلاوي", "Egypt"),
  ea("ea.muhsin", "Muhsin_Al_Qasim_192kbps", "", "Muhsin al-Qasim", "محسن القاسم", "Imam of the Prophet's Mosque, Madinah"),
  ea("ea.matroud", "Abdullah_Matroud_128kbps", "", "Abdullah al-Matroud", "عبد الله المطرود", "Saudi Arabia"),
  ea("ea.tunaiji", "khalefa_al_tunaiji_64kbps", "", "Khalifa at-Tunaiji", "خليفة الطنيجي", "UAE"),
  ea("ea.alaqimy", "Akram_AlAlaqimy_128kbps", "", "Akram al-Alaqimy", "أكرم العلاقمي", "Saudi Arabia"),
  ea("ea.sahlyassin", "Sahl_Yassin_128kbps", "", "Sahl Yassin", "سهل ياسين", "Saudi Arabia"),
  ea("ea.alili", "aziz_alili_128kbps", "", "Aziz Alili", "عزيز عليلي", "North Macedonia"),
  ea("ea.neana", "Ahmed_Neana_128kbps", "", "Ahmed Neana", "أحمد نعينع", "Egypt"),
  ea("ea.banna", "mahmoud_ali_al_banna_32kbps", "", "Mahmoud Ali al-Banna", "محمود علي البنا", "Egypt"),
  // v2.89.5 newer and more melodious voices (every link checked): ayah-by-ayah from everyayah.com, whole surahs from mp3quran.net.
  ea("ea.yasersalamah", "Yaser_Salamah_128kbps", "", "Yaser Salamah", "ياسر سلامة", "Egypt · soft and very melodious"),
  ea("ea.hajjaj", "Ali_Hajjaj_AlSuesy_128kbps", "", "Ali Hajjaj as-Suesy", "علي حجاج السويسي", "Egypt · emotive, in the classic style"),
  ea("ea.abdulkareem", "Muhammad_AbdulKareem_128kbps", "", "Muhammad AbdulKareem", "محمد عبد الكريم", "Egypt · gentle"),
  ea("ea.sowaid", "Ayman_Sowaid_64kbps", "", "Ayman Sowaid", "أيمن سويد", "Madinah · a teacher of tajweed"),
  mq("mq.okasha", "https://cdn.mp3quran.net/audio/okasha-kameny/r2/", 296, "Okasha Kameny", "عكاشة كميني", "Makkah-trained · full surahs · reads al-Bazzi 'an Ibn Kathir (not Hafs), so some words differ from the text on screen"),
  mq("mq.islamsobhi", "https://cdn.mp3quran.net/audio/islam-sobhi/r1/", 253, "Islam Sobhi", "إسلام صبحي", "Egypt · a young voice loved for its tenderness (109 surahs so far)"),
  mq("mq.nabilrifai", "https://cdn.mp3quran.net/audio/nabil-rifai/r1/", 87, "Nabil ar-Rifai", "نبيل الرفاعي", "Syria · warm and melodious · full surahs"),
  mq("mq.majed", "https://cdn.mp3quran.net/audio/abdulrahman-majed/r1/", 236, "Abdulrahman al-Majed", "عبد الرحمن الماجد", "Kuwait · calm and clear · full surahs"),
  mq("mq.darweez", "https://cdn.mp3quran.net/audio/omar-duraiwiz/r1/", 260, "Omar ad-Darweez", "عمر الدريويز", "Saudi Arabia · new-generation voice · full surahs"),
  mq("mq.abdulhakam", "https://cdn.mp3quran.net/audio/mahmoud-abdulhakam/r1/", 277, "Mahmoud Abdul Hakam", "محمود عبد الحكم", "Egypt · full surahs"),
  mq("mq.turki", "https://cdn.mp3quran.net/audio/badr-turki/r1/", 254, "Bader at-Turki", "بدر التركي", "Saudi Arabia · soothing · full surahs"),
  mq("mq.peshawa", "https://cdn.mp3quran.net/audio/peshawa-kurdi/r1/", 268, "Peshawa Qadr al-Kurdi", "بيشةوا قادر الكردي", "Kurdistan · tender and widely shared · full surahs"),
  mq("mq.salimi", "https://cdn.mp3quran.net/audio/mansour-salimi/r1/", 245, "Mansour as-Salimi", "منصور السالمي", "Saudi Arabia · gentle · full surahs"),
  mq("mq.nufais", "https://cdn.mp3quran.net/audio/ahmad-nufais/r1/", 259, "Ahmad an-Nufais", "أحمد النفيس", "Kuwait · calm · full surahs"),
  mq("mq.osfor", "https://cdn.mp3quran.net/audio/nasser-asfour/r1/", 248, "Nasser al-Osfor", "ناصر العصفور", "Saudi Arabia · full surahs"),
  mq("mq.zahrani", "https://cdn.mp3quran.net/audio/abdulaziz-zahrani/r1/", 56, "Abdulaziz az-Zahrani", "عبد العزيز الزهراني", "Saudi Arabia · full surahs"),
  mq("mq.kamel", "https://cdn.mp3quran.net/audio/abdullah-kamel/r1/", 267, "Abdullah Kamel", "عبد الله كامل", "Egypt · moving · full surahs"),
  mq("mq.maliki", "https://cdn.mp3quran.net/audio/nadhir-maliki/r1/", 271, "Nathier al-Malki", "ناظر المالكي", "Saudi Arabia · full surahs"),
];
export const DEFAULT_RECITER = "ar.alafasy";
export const reciterById = (id) => RECITERS.find((r) => r.id === id) || RECITERS[0];
/** Reciters with one file per ayah: these can be the administrator's default (azkar, offline downloads, story videos). */
export const AYAH_RECITERS = RECITERS.filter((r) => r.mode === "ayah");

const pad = (n) => String(n).padStart(3, "0");
/**
 * The audio for one ayah from an ayah-by-ayah reciter. `g` is the ayah's number in the whole Qur'an (1 to 6236),
 * `surah`/`ayah` its place; `light` asks for the lighter file (data saver).
 */
export function ayahFile(r, { g, surah, ayah, light = false }) {
  if (r.src === "ea") return `https://everyayah.com/data/${light ? r.low : r.folder}/${pad(surah)}${pad(ayah)}.mp3`;
  const kbps = r.kbps || [64, 128];
  return `https://cdn.islamic.network/quran/audio/${light ? kbps[0] : kbps[1]}/${r.id}/${g}.mp3`;
}
/** The whole surah's file for a "surah" reciter. */
export const surahFile = (r, surah) => `${r.server}${pad(surah)}.mp3`;
