// v1.23 My Deen: learning the basics (wudu and salah step by step), a reminder for each day, and the notes that differ
// for brothers and sisters. Where the schools of law differ, both practices are given respectfully: in northern
// Nigeria many follow the Maliki school and many follow other well-founded practices.

export const WUDU = [
  { t: "Intention", d: "Intend in your heart to make wudu for prayer. Say \"Bismillah\"." },
  { t: "Hands", d: "Wash both hands up to the wrists, three times, between the fingers too." },
  { t: "Mouth and nose", d: "Rinse your mouth and sniff water into your nose and blow it out, three times." },
  { t: "Face", d: "Wash your whole face, from the hairline to the chin and ear to ear, three times." },
  { t: "Arms", d: "Wash your right arm up to and including the elbow, three times, then the left." },
  { t: "Head", d: "Wipe your head with wet hands, from the front to the back and back again, once." },
  { t: "Ears", d: "Wipe inside your ears with your index fingers and behind them with your thumbs, once." },
  { t: "Feet", d: "Wash your right foot up to and including the ankle, three times, between the toes too, then the left." },
  { t: "After", d: "Say the dua after wudu (it is in Duas → Wudu, the mosque and prayer). Wudu is broken by using the toilet, passing wind, deep sleep and losing consciousness." },
];

export const RAKAHS = [
  { id: "fajr", name: "Fajr", fard: 2, sunnah: "2 before (Raghibat al-Fajr)", loud: "Both aloud" },
  { id: "dhuhr", name: "Dhuhr", fard: 4, sunnah: "Before and after", loud: "All silent" },
  { id: "asr", name: "Asr", fard: 4, sunnah: "Before (optional)", loud: "All silent" },
  { id: "maghrib", name: "Maghrib", fard: 3, sunnah: "2 after", loud: "First two aloud" },
  { id: "isha", name: "Isha", fard: 4, sunnah: "2 after, then Shaf' and Witr", loud: "First two aloud" },
];

export const SALAH = [
  { t: "Stand facing the qibla", d: "With wudu, clean clothes and a clean place. Intend in your heart which prayer you are praying.",
    note: "Hands: many in the Maliki school pray with the hands at the sides (sadl); others fold the right hand over the left on the chest (qabd). Both are practised by sound scholars; follow what you were taught and respect others." },
  { t: "Takbir", ar: "اللَّهُ أَكْبَرُ", tr: "Allahu akbar", en: "Allah is the Greatest", d: "Raise your hands to your shoulders or ears and say it. You are now in prayer." },
  { t: "Al-Fatihah", ar: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ﴿١﴾ الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ ﴿٢﴾ الرَّحْمَٰنِ الرَّحِيمِ ﴿٣﴾ مَالِكِ يَوْمِ الدِّينِ ﴿٤﴾ إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ ﴿٥﴾ اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ ﴿٦﴾ صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ ﴿٧﴾",
    tr: "Bismillahir-Rahmanir-Rahim. Al-hamdu lillahi rabbil-'alamin. Ar-Rahmanir-Rahim. Maliki yawmid-din. Iyyaka na'budu wa iyyaka nasta'in. Ihdinas-siratal-mustaqim. Siratal-ladhina an'amta 'alayhim, ghayril-maghdubi 'alayhim wa lad-dallin. (Amin)",
    en: "In the name of Allah, the Most Merciful, the Especially Merciful. All praise is for Allah, Lord of the worlds, the Most Merciful, the Especially Merciful, Master of the Day of Judgement. You alone we worship and You alone we ask for help. Guide us to the straight path: the path of those You have blessed, not of those who earned Your anger, nor of those who went astray.",
    d: "Recite it in every rak'ah. Without al-Fatihah there is no prayer (al-Bukhari 756). In the first two rak'ahs, recite another surah after it, for example al-Ikhlas." },
  { t: "Ruku' (bowing)", ar: "سُبْحَانَ رَبِّيَ الْعَظِيمِ", tr: "Subhana rabbiyal-'azim (3 times)", en: "Glory be to my Lord, the Magnificent", d: "Say \"Allahu akbar\" and bow, hands on your knees, back straight." },
  { t: "Rise", ar: "سَمِعَ اللَّهُ لِمَنْ حَمِدَهُ — رَبَّنَا وَلَكَ الْحَمْدُ", tr: "Sami'allahu liman hamidah. Rabbana wa lakal-hamd.", en: "Allah hears whoever praises Him. Our Lord, to You belongs all praise.", d: "Stand up straight and be still for a moment." },
  { t: "Sujud (prostration)", ar: "سُبْحَانَ رَبِّيَ الْأَعْلَىٰ", tr: "Subhana rabbiyal-a'la (3 times)", en: "Glory be to my Lord, the Most High", d: "Say \"Allahu akbar\" and go down: forehead and nose, both palms, both knees and the toes of both feet on the ground. This is where you are closest to Allah, so make dua." },
  { t: "Sit between the two sujud", ar: "رَبِّ اغْفِرْ لِي", tr: "Rabbighfir li", en: "My Lord, forgive me", d: "Sit up with \"Allahu akbar\", be still, then make the second sujud the same way. That completes one rak'ah." },
  { t: "Tashahhud", ar: "التَّحِيَّاتُ لِلَّهِ وَالصَّلَوَاتُ وَالطَّيِّبَاتُ، السَّلَامُ عَلَيْكَ أَيُّهَا النَّبِيُّ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ، السَّلَامُ عَلَيْنَا وَعَلَىٰ عِبَادِ اللَّهِ الصَّالِحِينَ، أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ، وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ",
    tr: "At-tahiyyatu lillahi was-salawatu wat-tayyibat. As-salamu 'alayka ayyuhan-nabiyyu wa rahmatullahi wa barakatuh. As-salamu 'alayna wa 'ala 'ibadillahis-salihin. Ash-hadu an la ilaha illallah, wa ash-hadu anna Muhammadan 'abduhu wa rasuluh.",
    en: "All greetings, prayers and good things are for Allah. Peace be upon you, O Prophet, and the mercy of Allah and His blessings. Peace be upon us and upon the righteous servants of Allah. I bear witness that there is no god but Allah, and I bear witness that Muhammad is His servant and Messenger.",
    d: "After every second rak'ah, sit and say it (al-Bukhari 831).", note: "The Maliki school uses the tashahhud taught by 'Umar (at-tahiyyatu lillah, az-zakiyatu lillah, at-tayyibatus-salawatu lillah…). Both are authentic." },
  { t: "Blessings on the Prophet ﷺ", ar: "اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّدٍ، كَمَا صَلَّيْتَ عَلَىٰ إِبْرَاهِيمَ وَعَلَىٰ آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ، اللَّهُمَّ بَارِكْ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّدٍ، كَمَا بَارَكْتَ عَلَىٰ إِبْرَاهِيمَ وَعَلَىٰ آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ",
    tr: "Allahumma salli 'ala Muhammadin wa 'ala ali Muhammad, kama sallayta 'ala Ibrahima wa 'ala ali Ibrahim, innaka Hamidun Majid. Allahumma barik 'ala Muhammadin wa 'ala ali Muhammad, kama barakta 'ala Ibrahima wa 'ala ali Ibrahim, innaka Hamidun Majid.",
    en: "O Allah, send prayers on Muhammad and the family of Muhammad, as You sent prayers on Ibrahim and the family of Ibrahim; You are Praiseworthy, Glorious. O Allah, bless Muhammad and the family of Muhammad, as You blessed Ibrahim and the family of Ibrahim; You are Praiseworthy, Glorious.",
    d: "In the last sitting, after the tashahhud (al-Bukhari 3370). Then make any dua you like." },
  { t: "Taslim", ar: "السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ", tr: "As-salamu 'alaykum wa rahmatullah", en: "Peace be upon you and the mercy of Allah", d: "Turn your head to the right and say it, then to the left. Your prayer is complete. Stay for the adhkar after prayer (My Deen → Afternoon azkar)." },
];

/** Notes that differ for brothers and sisters (all are agreed upon by the scholars unless a difference is mentioned). */
export const FOR = {
  male: [
    { t: "Jumu'ah", d: "Jumu'ah prayer at the mosque is obligatory on every adult Muslim man who is not travelling or sick. Have a bath (ghusl), wear clean clothes, use perfume and go early." },
    { t: "Pray in congregation", d: "Prayer in congregation is 27 times better than praying alone (al-Bukhari 645). Try to pray the five at the mosque, Fajr and Isha most of all." },
    { t: "Your 'awrah", d: "From the navel to the knees must be covered in prayer, and the shoulders should not be bare." },
  ],
  female: [
    { t: "Your prayer at home", d: "Your prayer at home is complete and full of reward. You may also pray at the mosque; the Prophet ﷺ said, \"Do not stop the female servants of Allah from the mosques of Allah\" (al-Bukhari 900)." },
    { t: "Jumu'ah", d: "Jumu'ah is not obligatory on women. If you pray it at the mosque it replaces Dhuhr; otherwise pray Dhuhr. Read Surah al-Kahf and send blessings on the Prophet ﷺ as on any Friday." },
    { t: "Days you don't pray", d: "During menstruation and postnatal bleeding (nifas) you don't pray and don't make those prayers up. You don't fast either, but you make up the fasts of Ramadan later. Switch on \"Days off\" in My Deen so your streak waits for you. You can still make dhikr, dua and listen to the Qur'an." },
    { t: "Your 'awrah in prayer", d: "Everything except the face and hands is covered in prayer (some scholars also allow the feet). Loose clothes that don't show the shape of the body." },
  ],
};

/** One reminder for each day: an ayah or an authentic hadith. */
export const DAILY = [
  { text: "Actions are only by intentions, and every person will have only what they intended.", src: "Al-Bukhari 1; Muslim 1907" },
  { text: "Whoever follows a path seeking knowledge, Allah will make easy for him a path to Paradise.", src: "Muslim 2699" },
  { text: "So surely with hardship comes ease. Surely with hardship comes ease.", src: "Ash-Sharh 94:5-6" },
  { text: "The best of you are those who learn the Qur'an and teach it.", src: "Al-Bukhari 5027" },
  { text: "Allah does not burden a soul beyond what it can bear.", src: "Al-Baqarah 2:286" },
  { text: "None of you truly believes until he loves for his brother what he loves for himself.", src: "Al-Bukhari 13; Muslim 45" },
  { text: "Truly, in the remembrance of Allah do hearts find rest.", src: "Ar-Ra'd 13:28" },
  { text: "The deeds most loved by Allah are those done regularly, even if they are small.", src: "Al-Bukhari 6464; Muslim 783" },
  { text: "Whoever believes in Allah and the Last Day, let him say what is good or stay silent.", src: "Al-Bukhari 6018; Muslim 47" },
  { text: "And whoever puts his trust in Allah, He is enough for him.", src: "At-Talaq 65:3" },
  { text: "The strong person is not the one who wrestles others down; the strong person is the one who controls himself when angry.", src: "Al-Bukhari 6114; Muslim 2609" },
  { text: "Make things easy and do not make them hard; give good news and do not drive people away.", src: "Al-Bukhari 69; Muslim 1734" },
  { text: "So remember Me; I will remember you. Be grateful to Me and do not be ungrateful.", src: "Al-Baqarah 2:152" },
  { text: "Allah does not look at your appearance or your wealth, but He looks at your hearts and your deeds.", src: "Muslim 2564" },
  { text: "The strong believer is better and more beloved to Allah than the weak believer, and there is good in both. Strive for what benefits you, ask Allah for help and do not give up.", src: "Muslim 2664" },
  { text: "Say: O My servants who have wronged themselves, do not despair of the mercy of Allah. Allah forgives all sins.", src: "Az-Zumar 39:53" },
  { text: "When a person dies, his deeds end except three: ongoing charity, knowledge that benefits others, and a righteous child who prays for him.", src: "Muslim 1631" },
  { text: "Smiling in the face of your brother is charity.", src: "At-Tirmidhi 1956" },
  { text: "Be mindful of Allah and He will protect you. Be mindful of Allah and you will find Him before you. When you ask, ask Allah; when you seek help, seek help from Allah.", src: "At-Tirmidhi 2516" },
  { text: "And those who strive for Us, We will surely guide them to Our ways.", src: "Al-'Ankabut 29:69" },
  { text: "Whoever does not thank people has not thanked Allah.", src: "Abu Dawud 4811; at-Tirmidhi 1954" },
  { text: "Purity is half of faith.", src: "Muslim 223" },
  { text: "A Muslim is the one from whose tongue and hand other Muslims are safe.", src: "Al-Bukhari 10" },
  { text: "My Lord, increase me in knowledge.", src: "Ta-Ha 20:114" },
  { text: "Allah helps His servant as long as the servant helps his brother.", src: "Muslim 2699" },
  { text: "The prayer of a Muslim for his brother in his absence is answered.", src: "Muslim 2733" },
  { text: "Indeed, prayer prevents shameful and wrong deeds, and the remembrance of Allah is greater.", src: "Al-'Ankabut 29:45" },
  { text: "Religion is sincerity.", src: "Muslim 55" },
  { text: "Seek help through patience and prayer.", src: "Al-Baqarah 2:45" },
  { text: "Take five before five: your youth before your old age, your health before your sickness, your wealth before your poverty, your free time before you are busy, and your life before your death.", src: "Al-Hakim 7846" },
];
export const dailyFor = (dayNumber) => DAILY[((dayNumber % DAILY.length) + DAILY.length) % DAILY.length];
