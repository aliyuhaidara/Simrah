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
// v2.65 every voice carries style tags (melodious, emotional, calm, teaching, mujawwad, haram, westafrica, warsh,
// translation) and a gender ("m" unless "f"), so learners can browse by mood: "Emotional", "Women's voices"…
const T = (tags, r) => ({ ...r, tags });
const M = "https://cdn.mp3quran.net/audio/";
/** A full-surah voice from mp3quran with ayah timings (`read` is mp3quran's timing id; checked 2026-12-16). */
const mt = (id, folder, read, name, ar, note, tags, extra = {}) => ({ id, src: "mq", mode: "surah", server: `${M}${folder}/`, timing: read, name, ar, note, tags, ...extra });

export const RECITERS = [
  { id: "ar.alafasy", src: "in", mode: "ayah", name: "Mishary Rashid Alafasy", ar: "مشاري راشد العفاسي", kbps: [64, 128], note: "Kuwait · clear and melodious", tags: "melodious calm" },
  { id: "ar.abdurrahmaansudais", src: "in", mode: "ayah", name: "Abdur-Rahman as-Sudais", ar: "عبد الرحمن السديس", kbps: [64, 192], note: "Imam of the Haram, Makkah", tags: "haram emotional" },
  { id: "ar.saoodshuraym", src: "in", mode: "ayah", name: "Sa'ud ash-Shuraym", ar: "سعود الشريم", kbps: [64, 64], note: "Imam of the Haram, Makkah", tags: "haram" },
  { id: "ar.mahermuaiqly", src: "in", mode: "ayah", name: "Maher al-Mu'aiqly", ar: "ماهر المعيقلي", kbps: [64, 128], note: "Imam of the Haram, Makkah", tags: "haram melodious" },
  T("calm teaching", ea("ea.ghamadi", "Ghamadi_40kbps", "", "Saad al-Ghamdi", "سعد الغامدي", "Saudi Arabia · beloved for memorisation")),
  T("haram emotional melodious", ea("ea.dussary", "Yasser_Ad-Dussary_128kbps", "", "Yasser ad-Dossari", "ياسر الدوسري", "Imam of the Haram, Makkah")),
  T("emotional melodious", ea("ea.qatami", "Nasser_Alqatami_128kbps", "", "Nasser al-Qatami", "ناصر القطامي", "Saudi Arabia · moving and emotive")),
  { id: "ar.abdulbasitmurattal", src: "in", mode: "ayah", name: "Abdul Basit Abdus Samad (Murattal)", ar: "عبد الباسط عبد الصمد", kbps: [64, 192], note: "Egypt · much loved across Nigeria", tags: "melodious" },
  T("mujawwad melodious", ea("ea.basit.mujawwad", "Abdul_Basit_Mujawwad_128kbps", "", "Abdul Basit Abdus Samad (Mujawwad)", "عبد الباسط عبد الصمد (مجود)", "Egypt · the classic melodic style")),
  { id: "ar.husary", src: "in", mode: "ayah", name: "Mahmoud Khalil al-Husary", ar: "محمود خليل الحصري", kbps: [64, 128], note: "Egypt · slow and exact, good for learning", tags: "teaching" },
  T("mujawwad", ea("ea.husary.mujawwad", "Husary_128kbps_Mujawwad", "Husary_Mujawwad_64kbps", "Mahmoud Khalil al-Husary (Mujawwad)", "الحصري (مجود)", "Egypt · melodic")),
  T("teaching", ea("ea.husary.muallim", "Husary_Muallim_128kbps", "", "Al-Husary (Teacher, with repetition)", "الحصري (المعلم)", "For learning to recite")),
  { id: "ar.minshawi", src: "in", mode: "ayah", name: "Muhammad Siddiq al-Minshawi", ar: "محمد صديق المنشاوي", kbps: [128, 128], note: "Egypt · warm and moving", tags: "emotional" },
  T("mujawwad emotional", ea("ea.minshawi.mujawwad", "Minshawy_Mujawwad_192kbps", "Minshawy_Mujawwad_64kbps", "Al-Minshawi (Mujawwad)", "المنشاوي (مجود)", "Egypt · melodic")),
  T("haram melodious", ea("ea.juhany", "Abdullaah_3awwaad_Al-Juhaynee_128kbps", "", "Abdullah Awad al-Juhany", "عبد الله عواد الجهني", "Imam of the Haram, Makkah")),
  T("haram melodious", mq("mq.baleela", "https://cdn.mp3quran.net/audio/bandar-baleela/r1/", 217, "Bandar Baleela", "بندر بليلة", "Imam of the Haram, Makkah · full surahs")),
  T("haram calm", ea("ea.alijaber", "Ali_Jaber_64kbps", "", "Ali Jaber", "علي جابر", "Former imam of the Haram, Makkah")),
  T("calm", ea("ea.faresabbad", "Fares_Abbad_64kbps", "", "Fares Abbad", "فارس عباد", "Yemen · calm")),
  { id: "ar.hanirifai", src: "in", mode: "ayah", name: "Hani ar-Rifai", ar: "هاني الرفاعي", kbps: [64, 192], note: "Saudi Arabia · gentle", tags: "calm emotional" },
  T("melodious calm", mq("mq.abkar", "https://cdn.mp3quran.net/audio/idrees-abkar/r1/", 12, "Idris Abkar", "إدريس أبكر", "Saudi Arabia · full surahs")),
  T("calm", ea("ea.bukhatir", "Salaah_AbdulRahman_Bukhatir_128kbps", "", "Salah Bukhatir", "صلاح بو خاطر", "UAE")),
  { id: "ar.ahmedajamy", src: "in", mode: "ayah", name: "Ahmed al-Ajamy", ar: "أحمد العجمي", kbps: [64, 128], note: "Saudi Arabia", tags: "melodious" },
  { id: "ar.muhammadjibreel", src: "in", mode: "ayah", name: "Muhammad Jibreel", ar: "محمد جبريل", kbps: [128, 128], note: "Egypt", tags: "emotional" },
  T("mujawwad melodious", ea("ea.mustafaismail", "Mustafa_Ismail_48kbps", "", "Mustafa Ismail", "مصطفى إسماعيل", "Egypt · master of the maqamat")),
  { id: "ar.shaatree", src: "in", mode: "ayah", name: "Abu Bakr ash-Shatri", ar: "أبو بكر الشاطري", kbps: [64, 128], note: "Saudi Arabia", tags: "calm" },
  { id: "ar.abdullahbasfar", src: "in", mode: "ayah", name: "Abdullah Basfar", ar: "عبد الله بصفر", kbps: [64, 192], note: "Saudi Arabia · steady pace", tags: "teaching calm" },
  T("calm", ea("ea.akhdar", "Ibrahim_Akhdar_64kbps", "Ibrahim_Akhdar_32kbps", "Ibrahim al-Akhdar", "إبراهيم الأخضر", "Madinah · beautiful tajweed")),
  { id: "ar.muhammadayyoub", src: "in", mode: "ayah", name: "Muhammad Ayyub", ar: "محمد أيوب", kbps: [128, 128], note: "Madinah", tags: "calm" },
  T("emotional", ea("ea.qahtani", "Khaalid_Abdullaah_al-Qahtaanee_192kbps", "", "Khalid al-Qahtani", "خالد القحطاني", "Saudi Arabia")),
  T("haram calm", ea("ea.budair", "Salah_Al_Budair_128kbps", "", "Salah al-Budair", "صلاح البدير", "Imam of the Prophet's Mosque, Madinah")),
  T("melodious", mq("mq.sayegh", "https://cdn.mp3quran.net/audio/tawfeeq-sayegh/r1/", 17, "Tawfeeq as-Sayegh", "توفيق الصايغ", "Saudi Arabia · full surahs")),
  { id: "qa.patel", src: "qa", mode: "surah", server: "https://download.quranicaudio.com/quran/muhammad_patel/", name: "Muhammad Sulaiman Patel", ar: "محمد سليمان باتيل", note: "South Africa · full surahs", tags: "calm" },
  T("emotional melodious", mq("mq.kurdi", "https://cdn.mp3quran.net/audio/raad-kurdi/r1/", 221, "Raad al-Kurdi", "رعد الكردي", "Iraq · full surahs")),
  { id: "mq.balushi", src: "mq", mode: "surah", server: "https://cdn.mp3quran.net/audio/hazza-balushi/r1/", timing: 0, name: "Hazza al-Balushi", ar: "هزاع البلوشي", note: "Oman · full surahs (91 so far)", tags: "melodious calm" },
  { id: "ar.hudhaify", src: "in", mode: "ayah", name: "Ali al-Hudhaify", ar: "علي الحذيفي", kbps: [64, 128], note: "Imam of the Prophet's Mosque, Madinah", tags: "haram calm" },
  T("melodious", ea("ea.tablawi", "Mohammad_al_Tablaway_128kbps", "Mohammad_al_Tablaway_64kbps", "Muhammad at-Tablawi", "محمد الطبلاوي", "Egypt")),
  T("haram", ea("ea.muhsin", "Muhsin_Al_Qasim_192kbps", "", "Muhsin al-Qasim", "محسن القاسم", "Imam of the Prophet's Mosque, Madinah")),
  T("melodious", ea("ea.matroud", "Abdullah_Matroud_128kbps", "", "Abdullah al-Matroud", "عبد الله المطرود", "Saudi Arabia")),
  T("calm", ea("ea.tunaiji", "khalefa_al_tunaiji_64kbps", "", "Khalifa at-Tunaiji", "خليفة الطنيجي", "UAE")),
  T("calm", ea("ea.alaqimy", "Akram_AlAlaqimy_128kbps", "", "Akram al-Alaqimy", "أكرم العلاقمي", "Saudi Arabia")),
  T("emotional", ea("ea.sahlyassin", "Sahl_Yassin_128kbps", "", "Sahl Yassin", "سهل ياسين", "Saudi Arabia")),
  T("melodious", ea("ea.alili", "aziz_alili_128kbps", "", "Aziz Alili", "عزيز عليلي", "North Macedonia")),
  T("melodious", ea("ea.neana", "Ahmed_Neana_128kbps", "", "Ahmed Neana", "أحمد نعينع", "Egypt")),
  T("mujawwad", ea("ea.banna", "mahmoud_ali_al_banna_32kbps", "", "Mahmoud Ali al-Banna", "محمود علي البنا", "Egypt")),

  // ---------- v2.65 more melodious and emotional voices (mp3quran, every one with ayah timings, checked 2026-12-16) ----------
  mt("mq.islamsobhi", "islam-sobhi/r1", 253, "Islam Sobhi", "إسلام صبحي", "Egypt · deeply moving, loved by the young", "emotional melodious", { count: 109 }),
  mt("mq.luhaidan", "muhammad-luhaidan/r1", 107, "Muhammad al-Luhaidan", "محمد اللحيدان", "Saudi Arabia · the famous weeping recitation", "emotional"),
  mt("mq.muhaisni", "muhammad-muhaisni/r1", 108, "Muhammad al-Muhaisni", "محمد المحيسني", "Saudi Arabia · tearful qunut-style recitation", "emotional"),
  mt("mq.salimi", "mansour-salimi/r1", 245, "Mansour as-Salimi", "منصور السالمي", "Saudi Arabia · soft and heart-touching", "emotional melodious"),
  mt("mq.nufais", "ahmad-nufais/r1", 259, "Ahmad an-Nufais", "أحمد النفيس", "Kuwait · gentle and melodious", "melodious calm"),
  mt("mq.jalil", "khalid-jalil/r1", 20, "Khalid al-Jalil", "خالد الجليل", "Saudi Arabia · powerful and moving", "emotional melodious"),
  mt("mq.kamel", "abdullah-kamel/r1", 267, "Abdullah Kamel", "عبدالله كامل", "Egypt · warm young voice", "melodious emotional"),
  mt("mq.dukhain", "haitham-dukhain/r1", 273, "Haitham ad-Dukhain", "هيثم الدخين", "Saudi Arabia · featured recitation", "melodious"),
  mt("mq.kalbani", "adel-kalbani/r1", 160, "Adel al-Kalbani", "عادل الكلباني", "Former imam of the Haram · distinctive and moving", "haram emotional"),
  mt("mq.thubaiti", "abdulbari-thubaiti/r1", 49, "Abdulbari ath-Thubaiti", "عبدالبارئ الثبيتي", "Imam of the Prophet's Mosque, Madinah", "haram calm"),
  mt("mq.khayyat", "abdullah-khayyat/r1", 61, "Abdullah Khayyat", "عبدالله خياط", "Former imam of the Haram · the classic Makkan style", "haram calm"),
  mt("mq.yamani", "wadee-yamani/r1", 219, "Wadee al-Yamani", "وديع اليمني", "Yemen · melodious", "melodious"),
  mt("mq.qurashi", "yasser-qurashi/r1", 93, "Yasser al-Qurashi", "ياسر القرشي", "Saudi Arabia · clear and melodious", "melodious"),
  mt("mq.oosi", "abdulrahman-oosi/r1", 225, "Abdulrahman al-Oosi", "عبدالرحمن العوسي", "Saudi Arabia · emotive", "emotional melodious"),
  mt("mq.hashim", "salah-hashim/r1", 44, "Salah al-Hashim", "صلاح الهاشم", "Saudi Arabia · calm and heartfelt", "calm emotional"),
  mt("mq.qasim", "abdulmohsen-qasim/r1", 67, "Abdulmohsen al-Qasim", "عبدالمحسن القاسم", "Imam of the Prophet's Mosque, Madinah", "haram calm"),
  mt("mq.mousa", "abdullah-mousa/r1", 243, "Abdullah al-Mousa", "عبدالله الموسى", "Saudi Arabia · melodious", "melodious"),
  mt("mq.turki", "badr-turki/r1", 254, "Bader at-Turki", "بدر التركي", "Saudi Arabia · soft and calming", "calm melodious"),
  mt("mq.zahrani", "abdulaziz-zahrani/r1", 56, "Abdulaziz az-Zahrani", "عبدالعزيز الزهراني", "Saudi Arabia · moving", "emotional"),
  mt("mq.waer", "hatem-waer/r1", 163, "Hatem Fareed al-Waer", "حاتم فريد الواعر", "Iraq · emotional Iraqi maqam", "emotional melodious"),
  mt("mq.ashshahat", "abdulrahman-shahat/r1", 302, "Abdulrahman ash-Shahat", "عبدالرحمن الشحات", "Egypt · melodious", "melodious"),
  mt("mq.darweez", "omar-duraiwiz/r1", 260, "Omar ad-Duraiwiz", "عمر الدريويز", "Saudi Arabia · gentle", "calm melodious"),
  mt("mq.deban", "ahmad-deeban/r1", 265, "Ahmad Deban", "أحمد ديبان", "Saudi Arabia · melodious", "melodious"),
  mt("mq.zamil", "majed-zamil/r1", 139, "Majed az-Zamil", "ماجد الزامل", "Saudi Arabia · emotive", "emotional"),
  mt("mq.hawashi", "ahmad-hawashi/r1", 6, "Ahmad al-Hawashi", "أحمد الحواشي", "Saudi Arabia · melodious", "melodious"),
  mt("mq.mohanna", "khalid-mohanna/r1", 159, "Khalid al-Mohanna", "خالد المهنا", "Saudi Arabia · calm", "calm"),
  mt("mq.shareef", "muhammad-shareef/r1", 198, "Muhammad Rashad ash-Shareef", "محمد رشاد الشريف", "Palestine · al-Aqsa style", "melodious emotional"),
  mt("mq.habdan", "saleh-habdan/r1", 42, "Saleh al-Habdan", "صالح الهبدان", "Saudi Arabia · calm", "calm"),
  mt("mq.amer", "ahmad-amer/r1", 203, "Ahmad Amer", "أحمد عامر", "Egypt · emotive young voice", "emotional"),
  mt("mq.nmajed", "nasser-majed/r1", 251, "Nasser al-Majed", "ناصر الماجد", "Saudi Arabia · melodious", "melodious"),
  mt("mq.saber", "ahmad-saber/r1", 8, "Ahmad Saber", "أحمد صابر", "Saudi Arabia · melodious", "melodious"),
  mt("mq.haneef", "abdulwadood-haneef/r1", 71, "Abdulwadood Haneef", "عبدالودود حنيف", "Saudi Arabia · calm", "calm"),
  mt("mq.sufi", "abdulrasheed-sufi/r3", 258, "Abdulrasheed Sufi", "عبدالرشيد صوفي", "Somalia · smooth and melodious", "melodious"),
  mt("mq.ismail.mujawwad", "mustafa-ismail/r2", 288, "Mustafa Ismail (Mujawwad)", "مصطفى إسماعيل (مجود)", "Egypt · the master of the maqamat", "mujawwad melodious"),
  mt("mq.banna.mujawwad", "mahmoud-banna/r2", 122, "Mahmoud Ali al-Banna (Mujawwad)", "محمود علي البنا (مجود)", "Egypt · classic melodic style", "mujawwad melodious"),
  mt("mq.tablawi.mujawwad", "muhammad-tablawi/r2", 10912, "Muhammad at-Tablawi (Mujawwad)", "محمد الطبلاوي (مجود)", "Egypt · melodic", "mujawwad melodious"),
  mt("mq.minshawi.r4", "muhammad-minshawi/r4", 10924, "Al-Minshawi (recorded 1380s AH)", "المنشاوي (تسجيلات نادرة)", "Egypt · rare, heart-stirring recordings", "emotional mujawwad"),
  mt("mq.swaid", "ayman-rushdi-swaid/r1", 10925, "Ayman Suwayd (Teacher)", "أيمن رشدي سويد (المعلم)", "Syria · the tajweed teacher, for learning", "teaching"),
  // West Africa and Sudan: voices close to home
  mt("mq.sanankoua", "issa-sanankoua/r1", 303, "Issa Omar Sanankoua", "عيسى عمر سناكو", "Mali · West African voice", "westafrica melodious"),
  mt("mq.zain", "zain-ahmad/r1", 13, "Alzain Muhammad Ahmad", "الزين محمد أحمد", "Sudan · beloved across Africa", "westafrica melodious emotional"),
  mt("mq.junaid", "junaid-abdullah/r1", 10908, "Junaid Adam Abdullah", "جنيد آدم عبدالله", "Sudan · melodious", "westafrica melodious"),
  mt("mq.mukhtar", "mukhtar-haj/r1", 283, "Mukhtar al-Haj", "مختار الحاج", "Sudan · calm", "westafrica calm"),
  // Riwayat Warsh 'an Nafi', widely recited in Northern Nigeria and West Africa. The text shown is Hafs, so ayah following is off.
  { id: "mq.qazabri.warsh", src: "mq", mode: "surah", server: `${M}omar-kazabri/r1/`, timing: 0, riwayah: "Warsh", name: "Omar al-Qazabri (Warsh)", ar: "عمر القزابري (ورش)", note: "Morocco · Warsh 'an Nafi', as recited across West Africa", tags: "warsh westafrica emotional" },
  { id: "mq.kouchi.warsh", src: "mq", mode: "surah", server: `${M}laayoun-kouchi/r1/`, timing: 0, riwayah: "Warsh", name: "Al-Ayyun al-Kushi (Warsh)", ar: "العيون الكوشي (ورش)", note: "Morocco · Warsh 'an Nafi'", tags: "warsh westafrica melodious" },
  { id: "mq.yassin.warsh", src: "mq", mode: "surah", server: `${M}yassen-jazairi/r1/`, timing: 0, riwayah: "Warsh", name: "Yassin al-Jazairi (Warsh)", ar: "ياسين الجزائري (ورش)", note: "Algeria · Warsh 'an Nafi'", tags: "warsh westafrica" },
  { id: "mq.basit.warsh", src: "mq", mode: "surah", server: `${M}abdulbasit-abdulsamad/r2/`, timing: 0, riwayah: "Warsh", name: "Abdul Basit (Warsh)", ar: "عبد الباسط (ورش)", note: "Egypt · Warsh 'an Nafi'", tags: "warsh melodious" },
  // More ayah-by-ayah voices (everyayah)
  T("melodious", ea("ea.yasersalamah", "Yaser_Salamah_128kbps", "", "Yaser Salamah", "ياسر سلامة", "Saudi Arabia · melodious")),
  T("emotional", ea("ea.hajjaj", "Ali_Hajjaj_AlSuesy_128kbps", "", "Ali Hajjaj as-Suesy", "علي حجاج السويسي", "Egypt · emotive")),
  T("calm", ea("ea.abdulkareem", "Muhammad_AbdulKareem_128kbps", "", "Muhammad Abdulkareem", "محمد عبدالكريم", "Calm and clear")),
  T("teaching", ea("ea.sowaid", "Ayman_Sowaid_64kbps", "", "Ayman Suwayd (ayah by ayah)", "أيمن سويد", "Syria · a tajweed teacher")),
  // The meanings read aloud (translation audio): not the Qur'an itself, for understanding while listening.
  T("translation", { ...ea("ea.en.walk", "English/Sahih_Intnl_Ibrahim_Walk_192kbps", "", "English meaning · Ibrahim Walk", "الترجمة الإنجليزية", "Saheeh International, read in English"), kind: "translation" }),
  T("translation", { ...ea("ea.ur.hashmi", "translations/urdu_farhat_hashmi", "", "Dr. Farhat Hashmi · Urdu meaning", "د. فرحت هاشمي", "Woman's voice · the meanings in Urdu"), kind: "translation", gender: "f" }),
  // v2.89.5 voices not in the v2.65 list (every link checked by 2.89.5), tagged for the mood picker
  T("haram melodious", mq("mq.okasha", "https://cdn.mp3quran.net/audio/okasha-kameny/r2/", 296, "Okasha Kameny", "عكاشة كميني", "Makkah-trained · full surahs · reads al-Bazzi 'an Ibn Kathir (not Hafs), so some words differ from the text on screen")),
  T("melodious emotional", mq("mq.nabilrifai", "https://cdn.mp3quran.net/audio/nabil-rifai/r1/", 87, "Nabil ar-Rifai", "نبيل الرفاعي", "Syria · warm and melodious · full surahs")),
  T("calm", mq("mq.majed", "https://cdn.mp3quran.net/audio/abdulrahman-majed/r1/", 236, "Abdulrahman al-Majed", "عبد الرحمن الماجد", "Kuwait · calm and clear · full surahs")),
  T("melodious", mq("mq.abdulhakam", "https://cdn.mp3quran.net/audio/mahmoud-abdulhakam/r1/", 277, "Mahmoud Abdul Hakam", "محمود عبد الحكم", "Egypt · full surahs")),
  T("emotional melodious", mq("mq.peshawa", "https://cdn.mp3quran.net/audio/peshawa-kurdi/r1/", 268, "Peshawa Qadr al-Kurdi", "بيشةوا قادر الكردي", "Kurdistan · tender and widely shared · full surahs")),
  T("melodious", mq("mq.osfor", "https://cdn.mp3quran.net/audio/nasser-asfour/r1/", 248, "Nasser al-Osfor", "ناصر العصفور", "Saudi Arabia · full surahs")),
  T("melodious calm", mq("mq.maliki", "https://cdn.mp3quran.net/audio/nadhir-maliki/r1/", 271, "Nathier al-Malki", "ناظر المالكي", "Saudi Arabia · full surahs")),
];
export const DEFAULT_RECITER = "ar.alafasy";
export const reciterById = (id) => RECITERS.find((r) => r.id === id) || extra.find((r) => r.id === id) || RECITERS[0];
/** Reciters with one file per ayah: these can be the administrator's default (azkar, offline downloads, story videos). */
export const AYAH_RECITERS = RECITERS.filter((r) => r.mode === "ayah" && r.kind !== "translation");

/** v2.65 the moods and groups learners browse by (each matches reciters whose tags include it). */
export const MOODS = [
  ["all", "All"], ["emotional", "Emotional"], ["melodious", "Melodious"], ["calm", "Calm"], ["haram", "Imams of the Haramain"],
  ["mujawwad", "Mujawwad"], ["teaching", "For learning"], ["westafrica", "Africa"], ["warsh", "Warsh"], ["women", "Women's voices"], ["translation", "Meanings"],
];
export const isFemale = (r) => r.gender === "f";
/** True when a reciter belongs to a mood chip. */
export function inMood(r, mood) {
  if (!mood || mood === "all") return r.kind !== "translation";
  if (mood === "women") return isFemale(r);
  return ` ${r.tags || ""} `.includes(` ${mood} `);
}
/**
 * v2.65 reciters an administrator added (Administration → My Deen → Reciters): full-surah voices from any https folder of
 * 001.mp3 … 114.mp3 files, male or female. Validated on the server (src/deen.js); merged into the list here.
 */
let extra = [];
export function setExtraReciters(list) {
  extra = (Array.isArray(list) ? list : []).filter((x) => x && /^https:\/\//.test(x.server || "") && x.name).slice(0, 40).map((x, i) => ({
    id: `x.${x.id || i}`, src: "x", mode: "surah", server: x.server.endsWith("/") ? x.server : `${x.server}/`, timing: 0, name: String(x.name).slice(0, 80),
    ar: String(x.ar || "").slice(0, 80), note: String(x.note || "Added by the school").slice(0, 120), gender: x.gender === "f" ? "f" : "m",
    tags: `${String(x.tags || "melodious").slice(0, 60)}${x.gender === "f" ? " women" : ""}`, custom: true,
  }));
}
export const allReciters = () => [...RECITERS, ...extra];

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
