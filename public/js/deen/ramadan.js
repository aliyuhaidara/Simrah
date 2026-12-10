// v1.24 Ramadan in My Deen: what a learner needs for the month of fasting, shared by the page and the server (which
// sends the suhoor, iftar and last-ten-nights notifications). From the Qur'an and the authentic Sunnah; where the
// schools differ it says so, with the Maliki view (most followed in northern Nigeria) first.

/** Du'as for the month. Each: id, title, ar, tr, en, src, when. */
export const RAMADAN_DUAS = [
  { id: "hilal", title: "On seeing the new moon", when: "When the crescent of Ramadan (or any month) is sighted.",
    ar: "اللَّهُمَّ أَهِلَّهُ عَلَيْنَا بِالْيُمْنِ وَالْإِيمَانِ، وَالسَّلَامَةِ وَالْإِسْلَامِ، رَبِّي وَرَبُّكَ اللَّهُ",
    tr: "Allahumma ahillahu 'alayna bil-yumni wal-iman, was-salamati wal-islam. Rabbi wa rabbukallah.",
    en: "O Allah, bring it over us with blessing and faith, with safety and Islam. My Lord and your Lord is Allah.", src: "at-Tirmidhi 3451" },
  { id: "iftar", title: "When breaking the fast", when: "After you break your fast at sunset.",
    ar: "ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوقُ، وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ",
    tr: "Dhahabaz-zama'u wabtallatil-'uruqu, wa thabatal-ajru in sha' Allah.",
    en: "The thirst has gone, the veins are moistened, and the reward is certain, if Allah wills.", src: "Abu Dawud 2357 (hasan)" },
  { id: "qadr", title: "In the last ten nights", when: "Laylat al-Qadr: the Prophet ﷺ taught 'A'ishah this du'a for it.",
    ar: "اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي",
    tr: "Allahumma innaka 'afuwwun tuhibbul-'afwa fa'fu 'anni.",
    en: "O Allah, You are the Pardoner and You love to pardon, so pardon me.", src: "at-Tirmidhi 3513; Ibn Majah 3850" },
  { id: "host", title: "When you break your fast with others", when: "Thanking the family that fed you.",
    ar: "أَفْطَرَ عِنْدَكُمُ الصَّائِمُونَ، وَأَكَلَ طَعَامَكُمُ الْأَبْرَارُ، وَصَلَّتْ عَلَيْكُمُ الْمَلَائِكَةُ",
    tr: "Aftara 'indakumus-sa'imun, wa akala ta'amakumul-abrar, wa sallat 'alaykumul-mala'ikah.",
    en: "May fasting people break their fast with you, may the righteous eat your food, and may the angels pray for you.", src: "Abu Dawud 3854" },
  { id: "saim", title: "If someone insults you while fasting", when: "Do not answer back. Say it, calmly.",
    ar: "إِنِّي صَائِمٌ", tr: "Inni sa'im.", en: "I am fasting.", src: "al-Bukhari 1904; Muslim 1151" },
  { id: "witr", title: "After the witr prayer", when: "Three times after witr, raising the voice on the third.",
    ar: "سُبْحَانَ الْمَلِكِ الْقُدُّوسِ", tr: "Subhanal-Malikil-Quddus.", en: "Glory be to the King, the Most Holy.", src: "Abu Dawud 1430; an-Nasa'i 1699" },
  { id: "atina", title: "A du'a for everything", when: "The du'a the Prophet ﷺ made most often. Good before iftar, when du'a is answered.",
    ar: "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ",
    tr: "Rabbana atina fid-dunya hasanatan wa fil-akhirati hasanatan wa qina 'adhaban-nar.",
    en: "Our Lord, give us good in this world and good in the Hereafter, and protect us from the punishment of the Fire.", src: "Al-Baqarah 2:201; al-Bukhari 6389" },
  { id: "takbir", title: "The takbir of Eid", when: "From the sighting of the Shawwal moon until the Eid prayer begins.",
    ar: "اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، لَا إِلَٰهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، وَلِلَّهِ الْحَمْدُ",
    tr: "Allahu akbar, Allahu akbar, la ilaha illallah, wallahu akbar, Allahu akbar, wa lillahil-hamd.",
    en: "Allah is the Greatest, Allah is the Greatest, there is no god but Allah. Allah is the Greatest, Allah is the Greatest, and to Allah belongs all praise.", src: "From Ibn Mas'ud (Ibn Abi Shaybah); Al-Baqarah 2:185" },
  { id: "eid", title: "The Eid greeting", when: "What the Companions said to each other on Eid.",
    ar: "تَقَبَّلَ اللَّهُ مِنَّا وَمِنْكُمْ", tr: "Taqabbalallahu minna wa minkum.", en: "May Allah accept from us and from you.", src: "Reported from the Companions; chain graded hasan by Ibn Hajar (Fath al-Bari)" },
];
export const ramadanDua = (id) => RAMADAN_DUAS.find((d) => d.id === id) || null;

/** Why the month matters: short, with the evidence. */
export const VIRTUES = [
  { t: "Fasting was written for you", d: "“O you who believe, fasting has been prescribed for you as it was prescribed for those before you, so that you may become mindful of Allah.”", src: "Al-Baqarah 2:183" },
  { t: "Your past sins forgiven", d: "Whoever fasts Ramadan with faith, hoping for its reward, has his past sins forgiven.", src: "al-Bukhari 38; Muslim 760" },
  { t: "The night prayer forgiven too", d: "Whoever stands in prayer in Ramadan with faith, hoping for its reward, has his past sins forgiven.", src: "al-Bukhari 37; Muslim 759" },
  { t: "The gates are open", d: "When Ramadan comes, the gates of Paradise are opened, the gates of the Fire are closed and the devils are chained.", src: "al-Bukhari 1899; Muslim 1079" },
  { t: "A reward only Allah counts", d: "Every deed of the son of Adam is for him except fasting: it is for Me and I reward it. The smell of the fasting person's mouth is better to Allah than musk.", src: "al-Bukhari 1904; Muslim 1151" },
  { t: "Ar-Rayyan", d: "In Paradise there is a gate called ar-Rayyan. Only those who fasted will enter through it.", src: "al-Bukhari 1896; Muslim 1152" },
  { t: "Better than a thousand months", d: "“The Night of Decree is better than a thousand months.” Whoever stands in prayer on it with faith, hoping for reward, has his past sins forgiven.", src: "Al-Qadr 97:3; al-Bukhari 1901" },
];

/** The rules of fasting, in sections. Each point: t (the point), d (detail), src. */
export const RULES = [
  { id: "who", title: "Who must fast", points: [
    { t: "Every Muslim who is adult, sane, healthy and at home", d: "Children are encouraged to fast as they grow, so they are used to it by puberty. The Companions taught their children to fast (al-Bukhari 1960)." },
    { t: "The intention", d: "Fasting needs an intention made before dawn: it is in the heart, not said aloud. The Maliki school holds that one intention at the start of Ramadan covers the whole month (renewed after a break such as illness or travel); the Shafi'i and Hanbali schools make it every night. Making it every night is safe in every school.", src: "Abu Dawud 2454; an-Nasa'i 2331" },
    { t: "From true dawn to sunset", d: "No food, drink or marital relations from the start of Fajr until the sun has set (Maghrib).", src: "Al-Baqarah 2:187" },
  ] },
  { id: "breaks", title: "What breaks the fast", points: [
    { t: "Eating or drinking on purpose", d: "Make the day up. In the Maliki and Hanafi schools, breaking a Ramadan fast on purpose by eating or drinking also needs the expiation (kaffarah); the Shafi'i and Hanbali schools require it only for marital relations." },
    { t: "Marital relations in the day", d: "The fast is broken and the expiation is due: freeing a slave, otherwise fasting sixty days in a row, otherwise feeding sixty poor people.", src: "al-Bukhari 1936; Muslim 1111" },
    { t: "Making yourself vomit", d: "Vomiting on purpose breaks the fast; vomiting that overcomes you does not.", src: "Abu Dawud 2380; at-Tirmidhi 720" },
    { t: "Menstruation and post-natal bleeding", d: "A sister does not fast in these days and makes them up later. It is not a sin: it is Allah's ease.", src: "Muslim 335" },
    { t: "Anything that reaches the stomach by mouth or nose", d: "Including smoking and nutritious drips. Schools differ on eye drops, ear drops and kohl: the Maliki school counts them if the taste reaches the throat, so avoid them in the day if you can." },
  ] },
  { id: "notbreak", title: "What does not break it", points: [
    { t: "Eating or drinking forgetfully", d: "“Whoever forgets while fasting and eats or drinks, let him complete his fast, for it was Allah who fed him and gave him drink.” In the Maliki school a Ramadan day eaten in forgetfulness is made up as a precaution, without sin; the other schools say no make-up is needed.", src: "al-Bukhari 1933; Muslim 1155" },
    { t: "Swallowing your own saliva, a bath, the miswak", d: "Brushing your teeth is fine if no water or paste is swallowed; many scholars prefer no toothpaste in the day." },
    { t: "Injections that are not food", d: "Most scholars today say a non-nutritive injection (for example insulin or a vaccine) does not break the fast. A blood test does not." },
    { t: "Waking up in a state of janabah", d: "The Prophet ﷺ sometimes reached dawn in that state and fasted; take the bath and pray.", src: "al-Bukhari 1926; Muslim 1109" },
  ] },
  { id: "excused", title: "Who may leave the fast", points: [
    { t: "The sick and the traveller", d: "They may break the fast and make up the days later.", src: "Al-Baqarah 2:184-185" },
    { t: "Pregnant or nursing", d: "If she fears for herself or the baby she may break the fast and make it up. The schools differ about also feeding a poor person (fidya): the Maliki school asks it of the nursing mother, not the pregnant one." },
    { t: "The very old and the chronically ill", d: "Those who can never fast or make it up feed one poor person for each day instead (fidya).", src: "Al-Baqarah 2:184" },
  ] },
  { id: "sunnah", title: "The sunnah of fasting", points: [
    { t: "Take suhoor, even a sip of water", d: "“Take suhoor, for in suhoor there is blessing.” Delay it towards dawn.", src: "al-Bukhari 1923; Muslim 1095" },
    { t: "Hurry to break the fast", d: "“People will remain upon good as long as they hasten to break the fast.” Break it with fresh dates, else dry dates, else water.", src: "al-Bukhari 1957; Abu Dawud 2356" },
    { t: "Make du'a before you eat", d: "Three people's du'a is not turned back, among them the fasting person until he breaks his fast.", src: "at-Tirmidhi 3598" },
    { t: "Guard the tongue", d: "“Whoever does not leave false speech and acting on it, Allah has no need of him leaving his food and drink.”", src: "al-Bukhari 1903" },
    { t: "Give, and feed others", d: "The Prophet ﷺ was the most generous of people, and most of all in Ramadan. Whoever gives a fasting person iftar has a reward like his.", src: "al-Bukhari 6; at-Tirmidhi 807" },
    { t: "I'tikaf in the last ten days", d: "Staying in the mosque for worship. The Prophet ﷺ did it every Ramadan until he died.", src: "al-Bukhari 2026; Muslim 1172" },
  ] },
];

/** Thirty days, thirty reflections: a verse or hadith to sit with, and one small thing to do today. */
export const REFLECTIONS = [
  { t: "Why we fast", ref: "Al-Baqarah 2:183", q: "Fasting was prescribed so that you may become mindful of Allah (taqwa).", do: "Write one habit you want Ramadan to change in you." },
  { t: "He is near", ref: "Al-Baqarah 2:186", q: "When My servants ask you about Me, I am near. I answer the call of the caller when he calls on Me.", do: "Make one du'a today in your own words, before iftar." },
  { t: "The month of the Qur'an", ref: "Al-Baqarah 2:185", q: "Ramadan is the month in which the Qur'an was sent down, a guidance for people.", do: "Read your juz, and stop at one ayah that speaks to you." },
  { t: "Intention", ref: "al-Bukhari 1; Muslim 1907", q: "Actions are only by intentions, and each person gets what they intended.", do: "Renew your intention: fast for Allah, not for habit." },
  { t: "Patience", ref: "Az-Zumar 39:10", q: "Only the patient will be given their reward without measure.", do: "Be patient once today where you would usually complain." },
  { t: "The tongue", ref: "al-Bukhari 1903", q: "Whoever does not leave false speech, Allah has no need of him leaving his food and drink.", do: "One whole day with no backbiting and no lies, even jokes." },
  { t: "Gratitude", ref: "Ibrahim 14:7", q: "If you are grateful, I will surely give you more.", do: "At iftar, name three things you are thankful for." },
  { t: "Mercy at home", ref: "at-Tirmidhi 3895", q: "The best of you is the best to his family, and I am the best of you to my family.", do: "Help at home with suhoor or iftar without being asked." },
  { t: "Charity", ref: "Al-Baqarah 2:261", q: "Spending in Allah's way is like a grain that grows seven ears, each with a hundred grains.", do: "Give something today, however small." },
  { t: "Feeding the fasting", ref: "at-Tirmidhi 807", q: "Whoever gives a fasting person iftar has a reward like his.", do: "Share iftar with a neighbour, a student or a worker." },
  { t: "Repentance", ref: "Az-Zumar 39:53", q: "Do not despair of the mercy of Allah. Allah forgives all sins.", do: "Say astaghfirullah a hundred times today." },
  { t: "Prayer on time", ref: "An-Nisa 4:103", q: "Prayer has been written for the believers at fixed times.", do: "Pray all five on time, the first minutes if you can." },
  { t: "Knowledge", ref: "Ta-Ha 20:114", q: "Say: My Lord, increase me in knowledge.", do: "Finish one Deen Academy lesson." },
  { t: "Parents", ref: "Al-Isra 17:23-24", q: "Lower to them the wing of humility out of mercy, and say: My Lord, have mercy on them.", do: "Call or serve your parents, and make du'a for them." },
  { t: "Halfway: keep going", ref: "al-Bukhari 6465", q: "The deeds most loved by Allah are those done regularly, even if small.", do: "Pick one small deed to keep after Ramadan." },
  { t: "Honesty", ref: "al-Bukhari 6094", q: "Truthfulness leads to righteousness, and righteousness leads to Paradise.", do: "Be honest in your studies today: no copying, no shortcuts." },
  { t: "Badr", ref: "Al-Imran 3:123", q: "Allah had already given you victory at Badr when you were few.", do: "Read about the Battle of Badr (17 Ramadan) and what it teaches about trust." },
  { t: "Forgiving others", ref: "An-Nur 24:22", q: "Let them pardon and overlook. Do you not love that Allah should forgive you?", do: "Forgive someone in your heart, or message them." },
  { t: "Remembrance", ref: "Ar-Ra'd 13:28", q: "Surely in the remembrance of Allah do hearts find rest.", do: "Do your morning and evening azkar today." },
  { t: "Prepare for the last ten", ref: "al-Bukhari 2024", q: "When the last ten began, the Prophet ﷺ tightened his waist-wrap, gave life to the night and woke his family.", do: "Plan your nights: when you'll sleep, pray and read." },
  { t: "The night of power", ref: "Al-Qadr 97:1-5", q: "The Night of Decree is better than a thousand months. Peace it is, until the rise of dawn.", do: "Pray at least two rak'ahs tonight and say the du'a of 'A'ishah." },
  { t: "Seeking forgiveness", ref: "at-Tirmidhi 3513", q: "O Allah, You are the Pardoner and You love to pardon, so pardon me.", do: "Say this du'a many times tonight." },
  { t: "Sincerity in secret", ref: "al-Bukhari 660", q: "A man who gives charity so secretly that his left hand does not know what his right hand gave.", do: "Do one good deed today that no one will ever know of." },
  { t: "The Qur'an as a friend", ref: "Muslim 804", q: "Read the Qur'an, for it will come on the Day of Resurrection as an intercessor for its companions.", do: "Read an extra page tonight, slowly, with the meaning." },
  { t: "Night prayer", ref: "As-Sajdah 32:16", q: "Their sides leave their beds as they call on their Lord in fear and hope.", do: "Wake a little before suhoor for two rak'ahs of qiyam." },
  { t: "Hope", ref: "Muslim 2675", q: "I am as My servant thinks of Me.", do: "Think well of Allah: ask Him for something big." },
  { t: "The 27th", ref: "Muslim 762", q: "Ubayy ibn Ka'b swore it was the 27th night, by the signs the Prophet ﷺ described. Seek it in every odd night.", do: "Give charity tonight and stay up for worship." },
  { t: "Zakat al-Fitr", ref: "al-Bukhari 1503", q: "The Prophet ﷺ made Zakat al-Fitr obligatory: a sa' of food for every Muslim, to be given before the Eid prayer.", do: "Work out your family's Zakat al-Fitr and set it aside." },
  { t: "Steadfastness", ref: "Fussilat 41:30", q: "Those who say 'Our Lord is Allah' and then stand firm: the angels descend on them.", do: "Write the three habits you will keep after Ramadan." },
  { t: "Thank you, Ramadan", ref: "Al-Baqarah 2:185", q: "So that you complete the number of days and glorify Allah for guiding you, and so that you may be grateful.", do: "Learn the Eid takbir and teach it to someone younger." },
];
export const reflectionFor = (day) => REFLECTIONS[Math.max(0, Math.min(29, (Number(day) || 1) - 1))];

/** The last ten nights. */
export const LAST_TEN = {
  odd: [21, 23, 25, 27, 29],
  why: "Seek Laylat al-Qadr in the odd nights of the last ten.", src: "al-Bukhari 2017",
  plan: [
    "Pray 'Isha and Fajr in congregation: that alone is like praying the whole night (Muslim 656).",
    "Pray taraweeh with the imam until he finishes: it is written as a whole night (at-Tirmidhi 806).",
    "Read the Qur'an slowly, with the meaning.",
    "Say the du'a of 'A'ishah again and again.",
    "Give a little charity every night, so it falls on the Night of Decree.",
    "Wake your family: the Prophet ﷺ woke his (al-Bukhari 2024).",
    "Brothers who can: i'tikaf in the mosque, even for a night.",
  ],
  signs: "The morning after it, the sun rises without strong rays (Muslim 762). The night is calm and mild.",
};

/** Eid al-Fitr. */
export const EID = [
  { t: "Pay Zakat al-Fitr before the prayer", d: "It may be given a day or two before Eid. After the prayer it counts only as ordinary charity.", src: "al-Bukhari 1503, 1511; Abu Dawud 1609" },
  { t: "Take a bath and wear your best", d: "The Companions bathed for Eid and wore their best clothes.", src: "Muwatta Malik, the Book of the Two Eids; al-Bukhari 948" },
  { t: "Eat dates before going", d: "An odd number, before the Eid al-Fitr prayer.", src: "al-Bukhari 953" },
  { t: "Say the takbir on the way", d: "From the moon sighting until the prayer starts." },
  { t: "Everyone goes to the prayer", d: "Women and girls too, even those not praying, to witness the good and the du'a.", src: "al-Bukhari 324; Muslim 890" },
  { t: "Go one way, return another", d: "So you greet more people.", src: "al-Bukhari 986" },
  { t: "Greet, visit and forgive", d: "Taqabbalallahu minna wa minkum. Visit family and make peace where there was a quarrel." },
  { t: "Six days of Shawwal", d: "Fasting six days of Shawwal after Ramadan is like fasting the whole year. Not on the day of Eid.", src: "Muslim 1164" },
];

/** Getting ready, in Sha'ban. */
export const PREPARE = [
  { t: "Make up missed fasts", d: "Days owed from last Ramadan should be made up before the next one ('A'ishah made hers up in Sha'ban, al-Bukhari 1950)." },
  { t: "Fast some of Sha'ban", d: "The Prophet ﷺ fasted more in Sha'ban than in any month but Ramadan (al-Bukhari 1969). Not the last day or two, unless it is your habit." },
  { t: "Learn the rules", d: "Read the rules of fasting and finish Deen Academy fasting track." },
  { t: "Plan your Qur'an", d: "One juz a day finishes it in the month: about four pages after each prayer." },
  { t: "Plan your studies", d: "Move your hardest study to after suhoor and Fajr, when the mind is clear. Simrah's timetable can help." },
  { t: "Set aside sadaqah", d: "Decide what you'll give each day, even ₦100." },
];

/** Thirty days, thirty juz: day n is juz n. */
export const JUZ_PLAN_NOTE = "One juz a day is about 20 pages: four pages after each of the five prayers.";

/** Suggestions for the tracker. */
export const TARAWEEH_RAKAHS = [8, 11, 20, 23];

/** What a learner's Ramadan day can hold (the server checks these). */
export const RAMADAN_FIELDS = ["fasted", "taraweeh", "juz", "sadaqah", "qiyam"];

/** Notification words. `ar` is the Arabic shown in the notification. */
export function ramadanWords(kind, { first = "", day = 0, time = "", night = 0 } = {}) {
  const hi = first ? `, ${first}` : "";
  if (kind === "suhoor") return { title: "السَّحُور · Suhoor 🌙", body: `تَسَحَّرُوا فَإِنَّ فِي السَّحُورِ بَرَكَةً\nTime for suhoor${hi}. Fajr is at ${time}. Eat, drink water and make your intention.`, url: "/deen/ramadan" };
  if (kind === "iftar") return { title: `الإفطار · Iftar, day ${day} 🌅`, body: `ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوقُ وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ\nThe sun has set${hi}. Break your fast with dates or water, and make du'a.`, url: "/deen/ramadan" };
  if (kind === "qadr") return { title: `Night ${night} · لَيْلَةُ الْقَدْر ✨`, body: `اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي\nThis could be the Night of Decree${hi}. Pray, read and make du'a.`, url: "/deen/ramadan/nights" };
  if (kind === "fitr") return { title: "Zakat al-Fitr · زَكَاةُ الْفِطْر", body: `Eid is near${hi}. Give Zakat al-Fitr for yourself and your family before the Eid prayer.`, url: "/deen/ramadan/eid" };
  if (kind === "eid") return { title: "عِيد مُبَارَك · Eid Mubarak 🎉", body: `تَقَبَّلَ اللَّهُ مِنَّا وَمِنْكُمْ\nEat a few dates, say the takbir, and go to the Eid prayer${hi}.`, url: "/deen/ramadan/eid" };
  return null;
}
