// v1.30 the Knowledge Library of Deen Academy: every area of Islamic knowledge (from v1.48 each subject sits under a subject of the school).
// Each subject lists its lessons by title; a lesson is written by Simrah (the AI) the first time anyone opens it,
// from the Qur'an, the Sunnah and the classical books, the Maliki school first, then kept and shared with everyone.
// Shared with the server, which checks lesson ids against this list.
const S = (id, title, ar, ic, tone, blurb, lessons) => ({ id, title, ar, ic, tone, blurb, lessons: lessons.map((t) => ({ id: `${id}.${slug(t)}`, title: t, subject: id })) });
export const slug = (t) => t.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 48).replace(/-+$/, "");

/** v1.51 the surahs of the tafsir subject, with their numbers (the course already teaches al-Fatihah, most of Juz 'Amma and al-Mulk). */
const TAFSIR = [
  [79, "Surah an-Nazi'at: the ones who pull out"], [80, "Surah 'Abasa: he frowned"], [81, "Surah at-Takwir: the folding up"], [82, "Surah al-Infitar: the cleaving"],
  [83, "Surah al-Mutaffifin: those who cheat"], [84, "Surah al-Inshiqaq: the splitting"], [85, "Surah al-Buruj: the great stars"], [86, "Surah at-Tariq: the night star"],
  [88, "Surah al-Ghashiyah: the overwhelming"], [89, "Surah al-Fajr: the dawn"], [90, "Surah al-Balad: the city"], [96, "Surah al-'Alaq: the first revelation"],
  [97, "Surah al-Qadr: the Night of Decree"], [98, "Surah al-Bayyinah: the clear proof"], [103, "Surah al-'Asr: time"], [36, "Surah Ya-Sin: the heart of the Qur'an"],
  [56, "Surah al-Waqi'ah: the event"], [32, "Surah as-Sajdah: the prostration"], [62, "Surah al-Jumu'ah: Friday"], [73, "Surah al-Muzzammil: the night prayer"],
  [76, "Surah al-Insan: the reward of the righteous"], [59, "The last verses of Surah al-Hashr: the names of Allah"],
];
export const tafsirSurah = (lessonId) => SUBJECTS.find((s) => s.id === "tafsir").lessons.find((l) => l.id === lessonId)?.surah || null;

export const SUBJECTS = [
  S("aqidah", "Belief ('Aqidah)", "الْعَقِيدَة", "star", "emerald", "What a Muslim believes about Allah, His angels, books, messengers, the Last Day and the decree.", [
    "The six pillars of iman", "Tawhid and its three kinds", "The names and attributes of Allah", "Shirk and how to stay far from it",
    "Belief in the angels", "Belief in the revealed books", "Belief in the prophets and messengers", "The Last Day: the grave, the resurrection and the reckoning",
    "Paradise and Hell", "Qadar: the decree and our choices", "Iman increases and decreases", "Ahl as-Sunnah wal-Jama'ah: who they are"]),
  S("quran", "The Qur'an and its sciences", "عُلُوم الْقُرْآن", "quran", "gold", "How the Qur'an came down and was kept, its readings, its tafsir and how to live with it.", [
    "How the Qur'an was revealed", "How the Qur'an was gathered into one book", "The qira'at: Warsh, Hafs and the other readings", "Makki and Madani surahs",
    "Abrogation (naskh) explained simply", "Reasons for revelation (asbab an-nuzul)", "The great books of tafsir", "The miracle of the Qur'an",
    "Manners with the mushaf", "Memorising the Qur'an and keeping it", "The tafsir of Ayat al-Kursi", "The message of Juz 'Amma"]),
  S("hadith", "Hadith and the Sunnah", "الْحَدِيث وَالسُّنَّة", "scroll", "teal", "What the Sunnah is, how hadith were kept, how they are graded, and the great collections.", [
    "The Sunnah and its place in Islam", "How the hadith were preserved", "Sahih, hasan and da'if: grading a hadith", "The Muwatta of Imam Malik and the six books",
    "The great narrators among the Companions", "Fabricated hadith and how to be careful", "The Forty Hadith of an-Nawawi", "Hadith Jibril: Islam, iman and ihsan",
    "Actions are judged by intentions", "Sharing hadith responsibly online"]),
  S("taharah", "Purification (Taharah)", "الطَّهَارَة", "drop", "blue", "Water, wudu, ghusl, tayammum and keeping clean for prayer, the Maliki way first.", [
    "Water and its kinds", "Najasah: impurities and how to clean them", "Wudu step by step", "What breaks wudu",
    "Ghusl: when it is due and how to do it", "Tayammum: dry purification", "Wiping over khuffs and socks", "Istinja and the manners of the toilet",
    "Hayd, nifas and istihadah: an overview", "Clean clothes and a clean place to pray"]),
  S("salah", "Prayer (Salah)", "الصَّلَاة", "mosque", "emerald", "The five prayers, how to pray well, and every kind of prayer from Jumu'ah to the janazah.", [
    "The five prayers and their times", "Conditions, pillars and sunnahs of the prayer", "How to pray, step by step", "Mistakes in prayer and the prostration of forgetfulness",
    "Praying in congregation", "Jumu'ah: the Friday prayer", "The traveller's prayer: shortening and joining", "Making up missed prayers",
    "Witr, tahajjud and the sunnah prayers", "The two Eid prayers", "Khushu': a present heart in prayer", "Prayer for the sick"]),
  S("sawm", "Fasting (Sawm)", "الصِّيَام", "moon", "violet", "Ramadan and the fasts of the year: who fasts, what breaks it, making up and fidya.", [
    "Who must fast", "The intention for fasting", "What breaks the fast", "Those excused, and making up the days",
    "Fidya and kaffarah", "I'tikaf", "Laylat al-Qadr", "The sunnah fasts of the year", "Zakat al-Fitr", "Fasting and health"]),
  S("zakat", "Zakat and charity", "الزَّكَاة وَالصَّدَقَة", "coins", "gold", "Who pays zakat, on what, how much and to whom, and the reward of giving.", [
    "Who must pay zakat", "Nisab and the passing of a year", "Zakat on money, savings and gold", "Zakat on business stock",
    "Zakat on crops and livestock", "The eight who may receive zakat", "Sadaqah and its rewards", "Waqf: giving that lasts", "Paying zakat in Nigeria today"]),
  S("hajj", "Hajj and Umrah", "الْحَجّ وَالْعُمْرَة", "kaaba", "gold", "The pilgrimage step by step, the sacrifice of Eid al-Adha, and preparing from Nigeria.", [
    "Hajj: who must go", "Ihram and its rules", "The days of Hajj step by step", "Umrah step by step",
    "Common mistakes of pilgrims", "Visiting Madinah", "Udhiyah: the sacrifice of Eid al-Adha", "Preparing for Hajj from Nigeria"]),
  S("family", "Marriage and family", "الْأُسْرَة", "family", "rose", "Choosing a spouse, the nikah, rights in marriage, children, parents and kin.", [
    "Choosing a spouse", "The nikah: its pillars and conditions", "The rights of the wife", "The rights of the husband",
    "Kindness and settling disagreements", "More than one wife: the rules and justice", "Divorce (talaq) and the 'iddah", "Khul': when a wife asks to end the marriage",
    "Raising children in Islam", "The rights of parents", "Keeping the ties of kinship", "Caring for orphans and kafala"]),
  S("halal", "Halal and haram in daily life", "الْحَلَال وَالْحَرَام", "check", "teal", "Food, dress, media, the phone, medicine and more, with the views of the schools where they differ.", [
    "Halal and haram food and drink", "Slaughter and halal meat", "Dress and modesty for men and women", "Entertainment and media: what the scholars say",
    "Pictures, photos and art", "Gambling, lotteries and betting", "Alcohol, drugs and smoking", "Men and women: modesty and dealings",
    "Using the phone and the internet well", "Medicine and treatment"]),
  S("finance", "Money, trade and work", "الْمُعَامَلَات", "briefcase", "blue", "Earning halal, riba, non-interest banking, contracts, debts, inheritance and wills.", [
    "Earning a halal living", "Riba (interest) and why it is forbidden", "Non-interest banking in Nigeria", "Buying and selling: a valid sale",
    "Debts, and writing them down", "Partnerships: musharakah and mudarabah", "Rights and duties at work", "Fraud, bribery and \"settlement\"",
    "Inheritance: the shares made simple", "The will (wasiyyah)", "Insurance and takaful"]),
  S("seerah", "The life of the Prophet ﷺ", "السِّيرَة النَّبَوِيَّة", "heart", "emerald", "From Makkah to Madinah: the life, struggles and character of the Messenger of Allah ﷺ.", [
    "Arabia before Islam", "His birth and youth", "The first revelation", "The years in Makkah",
    "Ta'if, and the Night Journey", "The Hijrah to Madinah", "Building the community of Madinah", "The battle of Badr",
    "The battle of Uhud", "The battle of the Trench", "The treaty of Hudaybiyah", "The opening of Makkah",
    "The Farewell Hajj", "His passing and his legacy", "His character and his home"]),
  S("sahabah", "The Companions and the imams", "الصَّحَابَة وَالْأَئِمَّة", "group", "violet", "The men and women around the Prophet ﷺ, and the four imams of fiqh.", [
    "Abu Bakr as-Siddiq", "'Umar ibn al-Khattab", "'Uthman ibn 'Affan", "'Ali ibn Abi Talib",
    "The Mothers of the Believers", "Khadijah and Fatimah", "The ten promised Paradise", "The Muhajirun and the Ansar",
    "Love of the Companions", "Imam Malik and the Maliki school", "Abu Hanifah, ash-Shafi'i and Ahmad"]),
  S("history", "Islamic history and civilisation", "التَّارِيخ الْإِسْلَامِي", "compass", "gold", "From the caliphates to Timbuktu and Sokoto: the story of the ummah, and of Islam in Nigeria.", [
    "The rightly guided caliphs", "The Umayyads", "The Abbasids and the House of Wisdom", "Al-Andalus",
    "The Ottomans", "How Islam came to West Africa", "Kanem-Borno", "Mali, Songhai and Timbuktu",
    "Shehu Usman dan Fodio and the Sokoto Caliphate", "Nana Asma'u: scholar and teacher", "Islam in Nigeria today", "Muslim contributions to science"]),
  S("akhlaq", "Character and manners", "الْأَخْلَاق وَالْآدَاب", "sparkle", "rose", "Good character in the Sunnah: truth, trust, patience, the tongue and the manners of every day.", [
    "Good character in the Sunnah", "Truthfulness", "Trustworthiness (amanah)", "Patience",
    "Gratitude", "Humility", "Controlling anger", "Guarding the tongue: backbiting and gossip",
    "Neighbours", "The manners of eating and drinking", "Greeting and visiting", "Keeping promises"]),
  S("tazkiyah", "Purifying the heart", "تَزْكِيَة النَّفْس", "heart", "teal", "Sincerity, repentance, taqwa, trust in Allah, and the diseases of the heart and their cure.", [
    "Ikhlas: sincerity", "Tawbah: turning back to Allah", "Taqwa", "Hope and fear",
    "Loving Allah", "Tawakkul: trusting Allah", "Showing off and pride", "Envy",
    "Love of the world", "Remembering death", "Muhasabah: holding yourself to account", "Sadness and worry, and the believer"]),
  S("dua", "Du'a and dhikr", "الدُّعَاء وَالذِّكْر", "hands", "emerald", "Remembering Allah, the manners of du'a, the times it is answered, ruqyah and istikharah.", [
    "The virtue of dhikr", "The manners of du'a", "When du'a is answered", "The morning and evening adhkar",
    "Istighfar", "Salawat on the Prophet ﷺ", "Ruqyah from the Qur'an and Sunnah", "Istikharah: asking Allah to choose"]),
  S("janazah", "Death, the janazah and the hereafter", "الْجَنَائِز وَالْآخِرَة", "moon", "blue", "Visiting the sick, the last moments, washing, the janazah, grief, and what comes after.", [
    "Visiting the sick", "At the time of death", "Washing and shrouding", "The janazah prayer",
    "Burial and condolences", "Grief in Islam", "The life of the grave", "The Day of Judgement", "The intercession", "Paradise and its people"]),
  S("arabic", "Arabic for the Qur'an", "الْعَرَبِيَّة لِلْقُرْآن", "book", "violet", "Letters, sounds and the most common words of the Qur'an, to understand what you recite.", [
    "The letters and their sounds", "Reading with the vowels", "The most common words of the Qur'an", "Nouns and verbs",
    "The words of the prayer explained", "Al-Fatihah word by word", "Pronouns", "Little words: prepositions", "Simple sentences", "A plan to keep learning"]),
  S("dawah", "Da'wah and community", "الدَّعْوَة وَالْمُجْتَمَع", "flag", "teal", "Inviting with wisdom, unity, differences of opinion, neighbours of other faiths, and serving people.", [
    "Inviting to Islam with wisdom", "Being a good example", "The mosque and its place", "Unity, and avoiding division",
    "Differences of opinion among scholars", "Living with people of other faiths in Nigeria", "The rights of non-Muslims", "Serving the community"]),
  S("modern", "Islam and modern life", "الْإِسْلَام وَالْحَيَاة الْمُعَاصِرَة", "phone", "blue", "Faith and mental health, social media, women's rights, science, doubts and extremism.", [
    "Faith and mental health", "Social media and the believer", "Women's rights in Islam", "Work, rest and family",
    "Caring for the earth", "Islam and science", "Answering common doubts", "What Islam says about extremism", "Young Muslims and identity"]),
  // v1.51 the Qur'an in the academy: tajweed beyond the course's basics, and the tafsir of the surahs the course doesn't
  // cover (each opens the surah in the Qur'an reader to recite it, see TAFSIR_SURAH).
  S("tajweed", "Tajweed: reciting beautifully", "التَّجْوِيد", "quran", "emerald", "The qualities of the letters, the finer rules, the marks of the mushaf and the common mistakes, in the reading of Warsh and of Hafs.", [
    "Seeking refuge and the basmalah: how to begin", "The qualities of the letters (sifat al-huruf)", "Heavy and light in detail (tafkhim and tarqiq)", "The lam of the name Allah",
    "Idgham of like and near letters", "Hamzat al-wasl and hamzat al-qat'", "The marks of the mushaf and where to stop", "Clear and hidden mistakes (lahn jali and khafi)",
    "The prostrations of recitation (sujud at-tilawah)", "Warsh 'an Nafi': how it differs from Hafs", "Tartil: the pace of recitation", "Reciting in the prayer"]),
  S("tafsir", "Tafsir: the meanings of the surahs", "التَّفْسِير", "scroll", "gold", "The surahs explained passage by passage from the classical tafsirs: Ibn Kathir, at-Tabari, al-Qurtubi and al-Jalalayn.", TAFSIR.map(([, t]) => t)),
];
for (const l of SUBJECTS.find((s) => s.id === "tafsir").lessons) l.surah = TAFSIR.find(([, t]) => t === l.title)[0];

export const ALL_KNOWLEDGE = SUBJECTS.flatMap((s) => s.lessons);
const BY_ID = new Map(ALL_KNOWLEDGE.map((l) => [l.id, l]));
export const knowledgeById = (id) => BY_ID.get(id) || null;
export const subjectById = (id) => SUBJECTS.find((s) => s.id === id) || null;
