// v1.23 My Deen: the azkar Simrah takes a learner through, one at a time: what to say, how many times, what it means
// and why. Taken from the Qur'an and the authentic Sunnah as gathered in Hisn al-Muslim (Sa'id al-Qahtani).
// Each item: ar (Arabic), tr (transliteration), en (meaning), n (times), src (reference), why (its virtue),
// say (what Simrah tells the learner before it), quran (surah and ayahs, for the reciter's audio), only (morning or evening).

const IKHLAS = ["قُلْ هُوَ اللَّهُ أَحَدٌ", "اللَّهُ الصَّمَدُ", "لَمْ يَلِدْ وَلَمْ يُولَدْ", "وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ"];
const FALAQ = ["قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ", "مِنْ شَرِّ مَا خَلَقَ", "وَمِنْ شَرِّ غَاسِقٍ إِذَا وَقَبَ", "وَمِنْ شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ", "وَمِنْ شَرِّ حَاسِدٍ إِذَا حَسَدَ"];
const NAS = ["قُلْ أَعُوذُ بِرَبِّ النَّاسِ", "مَلِكِ النَّاسِ", "إِلَٰهِ النَّاسِ", "مِنْ شَرِّ الْوَسْوَاسِ الْخَنَّاسِ", "الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ", "مِنَ الْجِنَّةِ وَالنَّاسِ"];
const BASMALA = "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ";
const NUM = (n) => String(n).replace(/\d/g, (x) => "٠١٢٣٤٥٦٧٨٩"[x]);
/** Verses joined with their numbers in the Qur'an's ornate brackets. */
export const verses = (list, from = 1) => list.map((v, i) => `${v} ﴿${NUM(from + i)}﴾`).join(" ");

const KURSI = {
  id: "kursi", title: "Ayat al-Kursi", n: 1, quran: { s: 2, a: [255, 255] },
  ar: "اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَنْ ذَا الَّذِي يَشْفَعُ عِنْدَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ",
  tr: "Allahu la ilaha illa huwal-Hayyul-Qayyum. La ta'khudhuhu sinatun wa la nawm. Lahu ma fis-samawati wa ma fil-ard. Man dhal-ladhi yashfa'u 'indahu illa bi-idhnih. Ya'lamu ma bayna aydihim wa ma khalfahum, wa la yuhituna bi-shay'im-min 'ilmihi illa bima sha'. Wasi'a kursiyyuhus-samawati wal-ard, wa la ya'uduhu hifzuhuma, wa huwal-'Aliyyul-'Azim.",
  en: "Allah: there is no god but Him, the Ever-Living, the Sustainer of all. Neither drowsiness nor sleep overtakes Him. To Him belongs whatever is in the heavens and the earth. Who could intercede with Him except by His permission? He knows what is before them and what is behind them, and they grasp nothing of His knowledge except what He wills. His Kursi extends over the heavens and the earth, and guarding them does not tire Him. He is the Most High, the Magnificent.",
  src: "Al-Baqarah 2:255", why: "Whoever says it in the morning is protected from the jinn until evening, and whoever says it in the evening is protected until morning (al-Hakim; an-Nasa'i).",
};
const QULS = [
  { id: "ikhlas", title: "Surah al-Ikhlas", quran: { s: 112, a: [1, 4] }, ar: `${BASMALA} ${verses(IKHLAS)}`,
    tr: "Bismillahir-Rahmanir-Rahim. Qul huwallahu ahad. Allahus-samad. Lam yalid wa lam yulad. Wa lam yakun lahu kufuwan ahad.",
    en: "In the name of Allah, the Most Merciful, the Especially Merciful. Say: He is Allah, the One. Allah, the Eternal Refuge. He neither begets nor was He begotten. And there is none comparable to Him." },
  { id: "falaq", title: "Surah al-Falaq", quran: { s: 113, a: [1, 5] }, ar: `${BASMALA} ${verses(FALAQ)}`,
    tr: "Bismillahir-Rahmanir-Rahim. Qul a'udhu bi-rabbil-falaq. Min sharri ma khalaq. Wa min sharri ghasiqin idha waqab. Wa min sharrin-naffathati fil-'uqad. Wa min sharri hasidin idha hasad.",
    en: "Say: I seek refuge in the Lord of the daybreak, from the evil of what He created, from the evil of the darkness when it settles, from the evil of those who blow on knots, and from the evil of an envier when he envies." },
  { id: "nas", title: "Surah an-Nas", quran: { s: 114, a: [1, 6] }, ar: `${BASMALA} ${verses(NAS)}`,
    tr: "Bismillahir-Rahmanir-Rahim. Qul a'udhu bi-rabbin-nas. Malikin-nas. Ilahin-nas. Min sharril-waswasil-khannas. Alladhi yuwaswisu fi sudurin-nas. Minal-jinnati wan-nas.",
    en: "Say: I seek refuge in the Lord of mankind, the King of mankind, the God of mankind, from the evil of the whisperer who withdraws, who whispers into the hearts of mankind, from among the jinn and mankind." },
];
const quls = (n, why) => QULS.map((q) => ({ ...q, n, src: `Surah ${q.title.replace("Surah ", "")}`, why }));
const QULS_WHY = "Say al-Ikhlas, al-Falaq and an-Nas three times in the morning and evening, and they will suffice you against everything (Abu Dawud 5082; at-Tirmidhi 3575).";

const BAQARAH_END = {
  id: "baqarah-end", title: "The last two ayahs of al-Baqarah", n: 1, quran: { s: 2, a: [285, 286] },
  ar: verses([
    "آمَنَ الرَّسُولُ بِمَا أُنْزِلَ إِلَيْهِ مِنْ رَبِّهِ وَالْمُؤْمِنُونَ ۚ كُلٌّ آمَنَ بِاللَّهِ وَمَلَائِكَتِهِ وَكُتُبِهِ وَرُسُلِهِ لَا نُفَرِّقُ بَيْنَ أَحَدٍ مِنْ رُسُلِهِ ۚ وَقَالُوا سَمِعْنَا وَأَطَعْنَا ۖ غُفْرَانَكَ رَبَّنَا وَإِلَيْكَ الْمَصِيرُ",
    "لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا ۚ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا اكْتَسَبَتْ ۗ رَبَّنَا لَا تُؤَاخِذْنَا إِنْ نَسِينَا أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِنْ قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ ۖ وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا ۚ أَنْتَ مَوْلَانَا فَانْصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ",
  ], 285),
  tr: "Amanar-rasulu bima unzila ilayhi mir-rabbihi wal-mu'minun. Kullun amana billahi wa mala'ikatihi wa kutubihi wa rusulih. La nufarriqu bayna ahadim-mir-rusulih. Wa qalu sami'na wa ata'na, ghufranaka rabbana wa ilaykal-masir. La yukallifullahu nafsan illa wus'aha. Laha ma kasabat wa 'alayha maktasabat. Rabbana la tu'akhidhna in nasina aw akhta'na. Rabbana wa la tahmil 'alayna isran kama hamaltahu 'alal-ladhina min qablina. Rabbana wa la tuhammilna ma la taqata lana bih. Wa'fu 'anna, waghfir lana, warhamna. Anta mawlana fansurna 'alal-qawmil-kafirin.",
  en: "The Messenger believes in what was sent down to him from his Lord, and so do the believers. Each believes in Allah, His angels, His books and His messengers: \"We make no distinction between any of His messengers.\" And they say, \"We hear and we obey. Your forgiveness, our Lord; to You is the return.\" Allah does not burden a soul beyond what it can bear. It gets the good it has earned and bears the evil it has earned. \"Our Lord, do not take us to task if we forget or make a mistake. Our Lord, do not place on us a burden like the one You placed on those before us. Our Lord, do not burden us with more than we can bear. Pardon us, forgive us and have mercy on us. You are our Protector, so help us against the disbelieving people.\"",
  src: "Al-Baqarah 2:285-286", why: "Whoever recites the last two ayahs of al-Baqarah at night, they will be enough for him (al-Bukhari 5009; Muslim 807).",
};

// Morning (asbahna) and evening (amsayna) wordings differ in a few words, so each has both.
const BOTH = [
  KURSI,
  ...quls(3, QULS_WHY),
  {
    id: "mulk", title: "The dominion belongs to Allah", n: 1, src: "Muslim 2723", why: "The Prophet ﷺ said this every morning and evening.",
    morning: {
      ar: "أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَٰذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَٰذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ",
      tr: "Asbahna wa asbahal-mulku lillah, wal-hamdu lillah, la ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamdu wa huwa 'ala kulli shay'in qadir. Rabbi as'aluka khayra ma fi hadhal-yawmi wa khayra ma ba'dah, wa a'udhu bika min sharri ma fi hadhal-yawmi wa sharri ma ba'dah. Rabbi a'udhu bika minal-kasali wa su'il-kibar. Rabbi a'udhu bika min 'adhabin fin-nari wa 'adhabin fil-qabr.",
      en: "We have reached the morning, and the whole dominion belongs to Allah. All praise is for Allah. There is no god but Allah alone, with no partner. His is the dominion and His is the praise, and He has power over all things. My Lord, I ask You for the good of this day and the good of what comes after it, and I seek refuge in You from the evil of this day and the evil of what comes after it. My Lord, I seek refuge in You from laziness and the misery of old age. My Lord, I seek refuge in You from punishment in the Fire and punishment in the grave.",
    },
    evening: {
      ar: "أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَٰذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَٰذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ",
      tr: "Amsayna wa amsal-mulku lillah, wal-hamdu lillah, la ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamdu wa huwa 'ala kulli shay'in qadir. Rabbi as'aluka khayra ma fi hadhihil-laylati wa khayra ma ba'daha, wa a'udhu bika min sharri ma fi hadhihil-laylati wa sharri ma ba'daha. Rabbi a'udhu bika minal-kasali wa su'il-kibar. Rabbi a'udhu bika min 'adhabin fin-nari wa 'adhabin fil-qabr.",
      en: "We have reached the evening, and the whole dominion belongs to Allah. All praise is for Allah. There is no god but Allah alone, with no partner. His is the dominion and His is the praise, and He has power over all things. My Lord, I ask You for the good of this night and the good of what comes after it, and I seek refuge in You from the evil of this night and the evil of what comes after it. My Lord, I seek refuge in You from laziness and the misery of old age. My Lord, I seek refuge in You from punishment in the Fire and punishment in the grave.",
    },
  },
  {
    id: "bika", title: "By You we live", n: 1, src: "At-Tirmidhi 3391; Abu Dawud 5068", why: "A morning and evening remembrance the Prophet ﷺ taught his companions.",
    morning: { ar: "اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ", tr: "Allahumma bika asbahna, wa bika amsayna, wa bika nahya, wa bika namutu, wa ilaykan-nushur.", en: "O Allah, by You we enter the morning and by You we enter the evening, by You we live and by You we die, and to You is the rising." },
    evening: { ar: "اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ", tr: "Allahumma bika amsayna, wa bika asbahna, wa bika nahya, wa bika namutu, wa ilaykal-masir.", en: "O Allah, by You we enter the evening and by You we enter the morning, by You we live and by You we die, and to You is the final return." },
  },
  {
    id: "sayyid", title: "The best way to ask forgiveness (Sayyid al-Istighfar)", n: 1, src: "Al-Bukhari 6306",
    why: "Whoever says it in the day with firm faith and dies that day before evening is among the people of Paradise, and the same for the night.",
    ar: "اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَٰهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَىٰ عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ",
    tr: "Allahumma anta rabbi la ilaha illa ant, khalaqtani wa ana 'abduk, wa ana 'ala 'ahdika wa wa'dika mastata't, a'udhu bika min sharri ma sana't, abu'u laka bi-ni'matika 'alayy, wa abu'u bi-dhanbi faghfir li, fa-innahu la yaghfirudh-dhunuba illa ant.",
    en: "O Allah, You are my Lord; there is no god but You. You created me and I am Your servant, and I keep Your covenant and my promise to You as much as I can. I seek refuge in You from the evil of what I have done. I acknowledge Your favours upon me, and I acknowledge my sins, so forgive me, for none forgives sins but You.",
  },
  {
    id: "afini", title: "Wellbeing in body, hearing and sight", n: 3, src: "Abu Dawud 5090", why: "The Prophet ﷺ said it three times every morning and evening.",
    ar: "اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَٰهَ إِلَّا أَنْتَ. اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لَا إِلَٰهَ إِلَّا أَنْتَ",
    tr: "Allahumma 'afini fi badani, Allahumma 'afini fi sam'i, Allahumma 'afini fi basari, la ilaha illa ant. Allahumma inni a'udhu bika minal-kufri wal-faqr, wa a'udhu bika min 'adhabil-qabr, la ilaha illa ant.",
    en: "O Allah, grant me wellbeing in my body. O Allah, grant me wellbeing in my hearing. O Allah, grant me wellbeing in my sight. There is no god but You. O Allah, I seek refuge in You from disbelief and poverty, and I seek refuge in You from the punishment of the grave. There is no god but You.",
  },
  {
    id: "afiyah", title: "Pardon and safety in this life and the next", n: 1, src: "Abu Dawud 5074; Ibn Majah 3871", why: "The Prophet ﷺ never left these words in the morning or the evening.",
    ar: "اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ، اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي دِينِي وَدُنْيَايَ وَأَهْلِي وَمَالِي، اللَّهُمَّ اسْتُرْ عَوْرَاتِي، وَآمِنْ رَوْعَاتِي، اللَّهُمَّ احْفَظْنِي مِنْ بَيْنِ يَدَيَّ، وَمِنْ خَلْفِي، وَعَنْ يَمِينِي، وَعَنْ شِمَالِي، وَمِنْ فَوْقِي، وَأَعُوذُ بِعَظَمَتِكَ أَنْ أُغْتَالَ مِنْ تَحْتِي",
    tr: "Allahumma inni as'alukal-'afwa wal-'afiyata fid-dunya wal-akhirah. Allahumma inni as'alukal-'afwa wal-'afiyata fi dini wa dunyaya wa ahli wa mali. Allahummastur 'awrati, wa amin raw'ati. Allahummahfazni min bayni yadayya, wa min khalfi, wa 'an yamini, wa 'an shimali, wa min fawqi, wa a'udhu bi-'azamatika an ughtala min tahti.",
    en: "O Allah, I ask You for pardon and wellbeing in this world and the Hereafter. O Allah, I ask You for pardon and wellbeing in my religion, my worldly life, my family and my wealth. O Allah, cover my faults and calm my fears. O Allah, protect me from in front of me and behind me, from my right and my left, and from above me, and I seek refuge in Your greatness from being struck down from beneath me.",
  },
  {
    id: "ghayb", title: "Knower of the unseen", n: 1, src: "Abu Dawud 5067; at-Tirmidhi 3392", why: "The Prophet ﷺ taught Abu Bakr to say it in the morning, the evening and when going to bed.",
    ar: "اللَّهُمَّ عَالِمَ الْغَيْبِ وَالشَّهَادَةِ، فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ، رَبَّ كُلِّ شَيْءٍ وَمَلِيكَهُ، أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا أَنْتَ، أَعُوذُ بِكَ مِنْ شَرِّ نَفْسِي، وَمِنْ شَرِّ الشَّيْطَانِ وَشِرْكِهِ، وَأَنْ أَقْتَرِفَ عَلَىٰ نَفْسِي سُوءًا، أَوْ أَجُرَّهُ إِلَىٰ مُسْلِمٍ",
    tr: "Allahumma 'alimal-ghaybi wash-shahadah, fatiras-samawati wal-ard, rabba kulli shay'in wa malikah, ash-hadu an la ilaha illa ant, a'udhu bika min sharri nafsi, wa min sharrish-shaytani wa shirkih, wa an aqtarifa 'ala nafsi su'an aw ajurrahu ila muslim.",
    en: "O Allah, Knower of the unseen and the seen, Creator of the heavens and the earth, Lord and Owner of everything: I bear witness that there is no god but You. I seek refuge in You from the evil of my own self, from the evil of Shaytan and his call to shirk, and from doing wrong to myself or bringing it upon a Muslim.",
  },
  {
    id: "layadurru", title: "Nothing can harm with His name", n: 3, src: "Abu Dawud 5088; at-Tirmidhi 3388", why: "Whoever says it three times in the morning and evening, nothing will harm him.",
    ar: "بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ",
    tr: "Bismillahil-ladhi la yadurru ma'asmihi shay'un fil-ardi wa la fis-sama'i wa huwas-Sami'ul-'Alim.",
    en: "In the name of Allah, with whose name nothing on earth or in the heavens can cause harm, and He is the All-Hearing, the All-Knowing.",
  },
  {
    id: "radeetu", title: "Pleased with Allah as my Lord", n: 3, src: "Abu Dawud 5072; at-Tirmidhi 3389", why: "Whoever says it three times in the morning and evening, Allah will surely please him on the Day of Resurrection.",
    ar: "رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا",
    tr: "Raditu billahi rabba, wa bil-Islami dina, wa bi-Muhammadin sallallahu 'alayhi wa sallama nabiyya.",
    en: "I am pleased with Allah as my Lord, with Islam as my religion and with Muhammad ﷺ as my Prophet.",
  },
  {
    id: "hayyu", title: "O Ever-Living, put all my affairs right", n: 1, src: "Al-Hakim; an-Nasa'i (al-Kubra)", why: "The Prophet ﷺ told Fatimah to say it in the morning and evening.",
    ar: "يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ، وَلَا تَكِلْنِي إِلَىٰ نَفْسِي طَرْفَةَ عَيْنٍ",
    tr: "Ya Hayyu ya Qayyum, bi-rahmatika astaghith, aslih li sha'ni kullah, wa la takilni ila nafsi tarfata 'ayn.",
    en: "O Ever-Living, O Sustainer of all, I call on Your mercy for help: put all my affairs right, and do not leave me to myself for even the blink of an eye.",
  },
  {
    id: "fitrah", title: "Upon the natural way of Islam", n: 1, src: "Ahmad (al-Musnad); an-Nasa'i, 'Amal al-Yawm wal-Laylah", why: "The Prophet ﷺ said it on reaching the morning and the evening.",
    morning: { ar: "أَصْبَحْنَا عَلَىٰ فِطْرَةِ الْإِسْلَامِ، وَعَلَىٰ كَلِمَةِ الْإِخْلَاصِ، وَعَلَىٰ دِينِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ، وَعَلَىٰ مِلَّةِ أَبِينَا إِبْرَاهِيمَ حَنِيفًا مُسْلِمًا وَمَا كَانَ مِنَ الْمُشْرِكِينَ", tr: "Asbahna 'ala fitratil-Islam, wa 'ala kalimatil-ikhlas, wa 'ala dini nabiyyina Muhammadin sallallahu 'alayhi wa sallam, wa 'ala millati abina Ibrahima hanifan musliman wa ma kana minal-mushrikin.", en: "We have reached the morning upon the natural way of Islam, the word of sincerity, the religion of our Prophet Muhammad ﷺ and the way of our father Ibrahim, who was upright and a Muslim, and was not one of those who associate partners with Allah." },
    evening: { ar: "أَمْسَيْنَا عَلَىٰ فِطْرَةِ الْإِسْلَامِ، وَعَلَىٰ كَلِمَةِ الْإِخْلَاصِ، وَعَلَىٰ دِينِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ، وَعَلَىٰ مِلَّةِ أَبِينَا إِبْرَاهِيمَ حَنِيفًا مُسْلِمًا وَمَا كَانَ مِنَ الْمُشْرِكِينَ", tr: "Amsayna 'ala fitratil-Islam, wa 'ala kalimatil-ikhlas, wa 'ala dini nabiyyina Muhammadin sallallahu 'alayhi wa sallam, wa 'ala millati abina Ibrahima hanifan musliman wa ma kana minal-mushrikin.", en: "We have reached the evening upon the natural way of Islam, the word of sincerity, the religion of our Prophet Muhammad ﷺ and the way of our father Ibrahim, who was upright and a Muslim, and was not one of those who associate partners with Allah." },
  },
  {
    id: "hasbi", title: "Allah is enough for me", n: 7, src: "Abu Dawud 5081", why: "Whoever says it seven times in the morning and evening, Allah will take care of whatever worries him.",
    ar: "حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ",
    tr: "Hasbiyallahu la ilaha illa huwa, 'alayhi tawakkaltu wa huwa rabbul-'arshil-'azim.",
    en: "Allah is enough for me. There is no god but Him. In Him I put my trust, and He is the Lord of the Mighty Throne.",
  },
  {
    id: "ilm", title: "Beneficial knowledge, good provision, accepted deeds", n: 1, only: "morning", src: "Ibn Majah 925", why: "The Prophet ﷺ said it after praying Fajr. A dua for every learner.",
    ar: "اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا",
    tr: "Allahumma inni as'aluka 'ilman nafi'a, wa rizqan tayyiba, wa 'amalan mutaqabbala.",
    en: "O Allah, I ask You for knowledge that benefits, provision that is good, and deeds that are accepted.",
  },
  {
    id: "adada", title: "Glory to Allah, as many as His creation", n: 3, only: "morning", src: "Muslim 2726", why: "The Prophet ﷺ told Juwayriyah these words outweigh everything she had said since the morning.",
    ar: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ",
    tr: "Subhanallahi wa bi-hamdih, 'adada khalqih, wa rida nafsih, wa zinata 'arshih, wa midada kalimatih.",
    en: "Glory be to Allah and praise be to Him, as many times as the number of His creation, as much as pleases Him, as much as the weight of His Throne, and as much as the ink of His words.",
  },
  {
    id: "kalimat", title: "Refuge in Allah's perfect words", n: 3, only: "evening", src: "Muslim 2709", why: "Whoever says it three times in the evening will not be harmed by any sting that night.",
    ar: "أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ",
    tr: "A'udhu bi-kalimatillahit-tammati min sharri ma khalaq.",
    en: "I seek refuge in the perfect words of Allah from the evil of what He has created.",
  },
  {
    id: "tahlil", title: "None has the right to be worshipped but Allah", n: 10, src: "Al-Bukhari 3293; Muslim 2691", why: "Ten times is like freeing four slaves from the children of Isma'il (Muslim 2693). A hundred times in a day protects you from Shaytan all day.",
    ar: "لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ",
    tr: "La ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamd, wa huwa 'ala kulli shay'in qadir.",
    en: "There is no god but Allah alone, with no partner. His is the dominion and His is the praise, and He has power over all things.",
  },
  {
    id: "subhan", title: "Glory and praise be to Allah", n: 100, src: "Muslim 2692; al-Bukhari 6405", why: "Whoever says it a hundred times in the morning and evening, no one brings anything better on the Day of Resurrection except someone who said the same or more. His sins are forgiven even if they are like the foam of the sea.",
    ar: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ", tr: "Subhanallahi wa bi-hamdih.", en: "Glory be to Allah, and praise be to Him.",
  },
  {
    id: "istighfar", title: "Seeking forgiveness", n: 100, src: "Al-Bukhari 6307; Muslim 2702", why: "The Prophet ﷺ sought Allah's forgiveness a hundred times every day.",
    ar: "أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ", tr: "Astaghfirullaha wa atubu ilayh.", en: "I seek Allah's forgiveness and I turn to Him in repentance.",
  },
  {
    id: "salawat", title: "Blessings on the Prophet ﷺ", n: 10, src: "Muslim 408 (the virtue); at-Tabarani", why: "Whoever sends blessings on the Prophet ﷺ once, Allah sends blessings on him ten times.",
    ar: "اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَىٰ نَبِيِّنَا مُحَمَّدٍ", tr: "Allahumma salli wa sallim 'ala nabiyyina Muhammad.", en: "O Allah, send Your blessings and peace upon our Prophet Muhammad.",
  },
];

/** The adhkar after every obligatory prayer, which make up the afternoon session (after Dhuhr). */
const AFTER_SALAH = [
  { id: "astaghfir3", title: "Ask forgiveness three times", n: 3, src: "Muslim 591", why: "The Prophet ﷺ said this three times as soon as he finished the prayer.",
    ar: "أَسْتَغْفِرُ اللَّهَ", tr: "Astaghfirullah.", en: "I seek Allah's forgiveness." },
  { id: "salam", title: "You are Peace", n: 1, src: "Muslim 591", why: "Said right after the three istighfar.",
    ar: "اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ", tr: "Allahumma antas-salam wa minkas-salam, tabarakta ya dhal-jalali wal-ikram.", en: "O Allah, You are Peace and from You comes peace. Blessed are You, O Owner of majesty and honour." },
  { id: "mani", title: "None can withhold what You give", n: 1, src: "Al-Bukhari 844; Muslim 593", why: "The Prophet ﷺ said it after every obligatory prayer.",
    ar: "لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ، اللَّهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا الْجَدِّ مِنْكَ الْجَدُّ",
    tr: "La ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamdu wa huwa 'ala kulli shay'in qadir. Allahumma la mani'a lima a'tayt, wa la mu'tiya lima mana't, wa la yanfa'u dhal-jaddi minkal-jadd.",
    en: "There is no god but Allah alone, with no partner. His is the dominion and His is the praise, and He has power over all things. O Allah, none can withhold what You give, none can give what You withhold, and the wealth of the wealthy cannot benefit him against You." },
  { id: "subhanallah33", title: "SubhanAllah", n: 33, src: "Muslim 597", why: "Whoever says these after every prayer, his sins are forgiven even if they are like the foam of the sea.",
    ar: "سُبْحَانَ اللَّهِ", tr: "SubhanAllah.", en: "Glory be to Allah." },
  { id: "alhamdulillah33", title: "Alhamdulillah", n: 33, src: "Muslim 597", why: "", ar: "الْحَمْدُ لِلَّهِ", tr: "Alhamdulillah.", en: "All praise is for Allah." },
  { id: "allahuakbar33", title: "Allahu Akbar", n: 33, src: "Muslim 597", why: "", ar: "اللَّهُ أَكْبَرُ", tr: "Allahu akbar.", en: "Allah is the Greatest." },
  { id: "tamam", title: "To complete the hundred", n: 1, src: "Muslim 597", why: "The hundredth, after the 33, 33 and 33.",
    ar: "لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ", tr: "La ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamdu wa huwa 'ala kulli shay'in qadir.", en: "There is no god but Allah alone, with no partner. His is the dominion and His is the praise, and He has power over all things." },
  { ...KURSI, why: "Whoever recites Ayat al-Kursi after every obligatory prayer, nothing stands between him and Paradise but death (an-Nasa'i, al-Kubra 9928)." },
  ...quls(1, "The Prophet ﷺ told 'Uqbah ibn 'Amir to recite the mu'awwidhat after every prayer (Abu Dawud 1523)."),
  { id: "aini", title: "Help me to remember You", n: 1, src: "Abu Dawud 1522", why: "The Prophet ﷺ told Mu'adh, \"I love you,\" and told him never to leave this after any prayer.",
    ar: "اللَّهُمَّ أَعِنِّي عَلَىٰ ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ", tr: "Allahumma a'inni 'ala dhikrika wa shukrika wa husni 'ibadatik.", en: "O Allah, help me to remember You, to thank You and to worship You well." },
  { id: "zidni", title: "A dua for your studies", n: 3, src: "Ta-Ha 20:114", why: "The only thing Allah told His Prophet to ask for more of was knowledge. Say it before you go back to your books.", quran: { s: 20, a: [114, 114] },
    ar: "رَبِّ زِدْنِي عِلْمًا", tr: "Rabbi zidni 'ilma.", en: "My Lord, increase me in knowledge." },
];

const NIGHT = [
  { ...KURSI, why: "Whoever recites it when going to bed has a guard from Allah all night, and no devil comes near him until morning (al-Bukhari 2311)." },
  BAQARAH_END,
  ...quls(3, "Every night the Prophet ﷺ blew into his cupped hands, recited al-Ikhlas, al-Falaq and an-Nas, and wiped over as much of his body as he could, three times (al-Bukhari 5017).").map((q) => ({ ...q, say: `Cup your hands, recite ${q.title}, blow lightly into them, and wipe over your body, starting with your head and face.` })),
  { id: "tasbih-sleep", title: "SubhanAllah 33, Alhamdulillah 33, Allahu Akbar 34", n: 100, src: "Al-Bukhari 3705; Muslim 2727", why: "The Prophet ﷺ taught this to Fatimah and 'Ali at bedtime and said it is better for them than a servant.",
    ar: "سُبْحَانَ اللَّهِ (٣٣) — الْحَمْدُ لِلَّهِ (٣٣) — اللَّهُ أَكْبَرُ (٣٤)", tr: "SubhanAllah (33), Alhamdulillah (33), Allahu akbar (34).", en: "Glory be to Allah (33 times), all praise is for Allah (33 times), Allah is the Greatest (34 times)." },
  { id: "janbi", title: "In Your name I lie down", n: 1, src: "Al-Bukhari 6320; Muslim 2714", why: "Said when lying down to sleep.",
    ar: "بِاسْمِكَ رَبِّي وَضَعْتُ جَنْبِي، وَبِكَ أَرْفَعُهُ، فَإِنْ أَمْسَكْتَ نَفْسِي فَارْحَمْهَا، وَإِنْ أَرْسَلْتَهَا فَاحْفَظْهَا بِمَا تَحْفَظُ بِهِ عِبَادَكَ الصَّالِحِينَ",
    tr: "Bismika rabbi wada'tu janbi, wa bika arfa'uh, fa-in amsakta nafsi farhamha, wa in arsaltaha fahfazha bima tahfazu bihi 'ibadakas-salihin.",
    en: "In Your name, my Lord, I lie down, and by You I rise. If You take my soul, have mercy on it, and if You send it back, protect it as You protect Your righteous servants." },
  { id: "qini", title: "Protect me from Your punishment", n: 3, src: "Abu Dawud 5045; at-Tirmidhi 3398", why: "The Prophet ﷺ put his right hand under his cheek and said it three times when he went to sleep.",
    ar: "اللَّهُمَّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ عِبَادَكَ", tr: "Allahumma qini 'adhabaka yawma tab'athu 'ibadak.", en: "O Allah, protect me from Your punishment on the Day You raise Your servants." },
  { id: "amutu", title: "In Your name I die and I live", n: 1, src: "Al-Bukhari 6324", why: "The last words before sleep.",
    ar: "بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا", tr: "Bismika Allahumma amutu wa ahya.", en: "In Your name, O Allah, I die and I live." },
];

const pick = (list, time) => list.filter((x) => !x.only || x.only === time).map(({ morning, evening, only, ...x }) => ({ ...x, ...(time === "evening" ? evening : morning) }));

/** The four sessions of the day. `after` is the prayer it follows, for the reminders. */
export const SESSIONS = {
  morning: { id: "morning", name: "Morning azkar", ar: "أَذْكَارُ الصَّبَاحِ", icon: "sun", after: "fajr", when: "After Fajr, until the sun is well up", items: pick(BOTH, "morning") },
  afternoon: { id: "afternoon", name: "Afternoon azkar", ar: "الأَذْكَارُ بَعْدَ الصَّلَاةِ", icon: "clock", after: "dhuhr", when: "After you pray Dhuhr (and after every prayer)", items: AFTER_SALAH },
  evening: { id: "evening", name: "Evening azkar", ar: "أَذْكَارُ الْمَسَاءِ", icon: "moon", after: "asr", when: "After Asr, until Maghrib (or into the night)", items: pick(BOTH, "evening") },
  night: { id: "night", name: "Before sleep", ar: "أَذْكَارُ النَّوْمِ", icon: "bed", after: "isha", when: "When you go to bed", items: NIGHT },
};
export const SESSION_ORDER = ["morning", "afternoon", "evening", "night"];

/** What Simrah says before an item: exactly what to recite and how many times. */
export function instruction(item) {
  if (item.say) return item.say;
  const times = item.n === 1 ? "once" : item.n === 2 ? "twice" : `${item.n} times`;
  return `Say ${item.title.replace(/^Surah /, "Surah ")}, ${times}.`;
}

/**
 * v2.89 The words of a reminder notification. No Arabic any more: each session tells the learner why it matters, what
 * it is worth and what it earns, then offers "Let's do it together" (opens the guided session) and "I've done it"
 * (ticks it in My Deen and answers with a dua).
 */
const WHY = {
  morning: {
    why: "Your morning azkar are your shield for the day: they set your heart toward Allah before the world pulls at it.",
    sig: "The Prophet \ufdfa taught them as a daily habit: 100 times of Subhanallahi wa bihamdihi, Ayat al-Kursi and the three Quls.",
    reward: "Whoever says Subhanallahi wa bihamdihi 100 times in the morning and evening, no one brings anything better on the Day of Rising (Muslim 2692). The Quls three times suffice you against everything (Abu Dawud 5082).",
    dua: "May Allah accept your azkar, protect you today, and put barakah in everything you do. Ameen.",
  },
  afternoon: {
    why: "Right after prayer is when the heart is closest to its Lord, so the dhikr after salah is never skipped.",
    sig: "SubhanAllah 33, Alhamdulillah 33, Allahu Akbar 34, then La ilaha illallah wahdahu la sharika lah.",
    reward: "Whoever says them after every prayer, his sins are forgiven even if they are like the foam of the sea (Muslim 597).",
    dua: "May Allah forgive your sins, accept your prayer, and raise your rank. Ameen.",
  },
  evening: {
    why: "Evening azkar close the day under Allah's protection, as the morning ones open it.",
    sig: "Say the Quls, Ayat al-Kursi, and A'udhu bikalimatillahit-tammati min sharri ma khalaq three times.",
    reward: "Whoever says A'udhu bikalimatillahit-tammati three times in the evening, no harm reaches him that night (at-Tirmidhi 3604).",
    dua: "May Allah keep you safe tonight, forgive you, and wake you to a better day. Ameen.",
  },
  night: {
    why: "Sleep is a small death, so the Prophet \ufdfa never slept without remembering Allah.",
    sig: "Ayat al-Kursi, the Quls blown into your hands, and the last two ayahs of al-Baqarah.",
    reward: "Whoever recites Ayat al-Kursi before sleeping, Allah keeps a guardian over him until morning (al-Bukhari 2311).",
    dua: "May Allah guard you through the night, forgive you, and let you wake in iman. Ameen.",
  },
};
export const REMINDER_ACTIONS = [{ action: "together", title: "Let's do it together" }, { action: "done", title: "I've done it \u2713" }];
export function reminderWords(id, first = "") {
  const s = SESSIONS[id];
  if (!s) return null;
  const w = WHY[id] || WHY.morning;
  return {
    title: `\ud83e\udd32 ${s.name}${first ? ` \u00b7 ${first}` : ""}`,
    body: `${w.why}\n${w.sig}\nReward: ${w.reward}`,
    url: `/deen/azkar/${id}`,
    actions: REMINDER_ACTIONS,
    requireInteraction: false,
    done: `/api/deen/azkar/${id}/done`,
    doneMsg: { title: "Alhamdulillah \ud83e\udd0d", body: w.dua },
  };
}
