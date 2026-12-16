// v2.65 The Islamic Encyclopedia: every science of Islam in one standard, structured reference that works offline.
// Each science has an overview, its core entries (a summary, the key points and the evidence), and the classical study
// path (the standard texts, level by level, with the Maliki books first for Nigeria and West Africa). A glossary holds
// the terms a learner meets everywhere. Pure data plus a search, so the library, the chat (offline answers) and the
// tests all share it. Written to the mainstream positions of Ahl as-Sunnah; where the schools differ it says so.
// Every entry ends with sources a learner can check; it is a guide to the subject, not a fatwa.

const E = (id, t, ar, s, p = [], e = [], extra = {}) => ({ id, t, ar, s, p, e, ...extra });

export const SCIENCES = [
  {
    id: "aqidah", title: "'Aqidah (Creed)", ar: "العقيدة", ic: "star", tone: "emerald", shelf: "aqidah",
    blurb: "What a Muslim believes about Allah, the unseen and the Hereafter: the foundation everything else is built on.",
    entries: [
      E("tawhid", "Tawhid: the oneness of Allah", "التوحيد", "Tawhid is to single out Allah alone in His lordship, in worship, and in His names and attributes. It is the message of every prophet and the first duty of every person.",
        ["Tawhid ar-Rububiyyah: Allah alone creates, owns, provides and controls all things.", "Tawhid al-Uluhiyyah: all worship (prayer, du'a, sacrifice, vows, reliance) is for Allah alone.", "Tawhid al-Asma' was-Sifat: affirming the names and attributes Allah affirmed for Himself, without distorting, denying, likening them to creation, or asking how.", "La ilaha illallah means: none has the right to be worshipped except Allah.", "Its opposite is shirk, the one sin Allah does not forgive for whoever dies upon it."],
        ["Qur'an 112:1-4", "Qur'an 21:25", "Qur'an 42:11", "Qur'an 4:48", "Sahih al-Bukhari 7372"]),
      E("arkan-iman", "The six pillars of faith", "أركان الإيمان", "Iman is belief in the heart, words on the tongue and deeds of the limbs; it increases with obedience and decreases with sin. Its pillars were taught by the Prophet ﷺ in the hadith of Jibril.",
        ["Belief in Allah.", "Belief in His angels (Jibril, Mika'il, Israfil, the angel of death, the recording angels and others).", "Belief in His books: the Suhuf of Ibrahim, the Tawrah, the Zabur, the Injil, and the Qur'an, which is preserved and supersedes them.", "Belief in His messengers, from Adam to Muhammad ﷺ, the seal of the prophets.", "Belief in the Last Day: the grave, the Resurrection, the Reckoning, the Scale, the Bridge, Paradise and the Fire.", "Belief in the decree (qadar), its good and its bad."],
        ["Sahih Muslim 8 (hadith of Jibril)", "Qur'an 2:285", "Qur'an 4:136"]),
      E("arkan-islam", "The five pillars of Islam", "أركان الإسلام", "Islam is built on five pillars: the two testimonies, prayer, zakat, fasting Ramadan and Hajj for whoever is able.",
        ["Shahadah: bearing witness that none deserves worship but Allah and that Muhammad ﷺ is His Messenger.", "Salah: the five daily prayers at their times.", "Zakat: the yearly due on wealth above the nisab.", "Sawm: fasting the month of Ramadan.", "Hajj: once in a lifetime for the adult who is physically and financially able."],
        ["Sahih al-Bukhari 8", "Sahih Muslim 16"]),
      E("ihsan", "Ihsan: excellence", "الإحسان", "Ihsan is the highest level of the religion: to worship Allah as though you see Him, and if you do not see Him, He sees you.",
        ["The three levels of the deen are Islam, Iman and Ihsan.", "Ihsan also means doing every deed well, even slaughtering an animal.", "It is the root of sincerity (ikhlas) and watchfulness (muraqabah)."],
        ["Sahih Muslim 8", "Sahih Muslim 1955"]),
      E("qadar", "Al-Qadar: the divine decree", "القدر", "Belief in the decree has four levels: Allah's knowledge of all things, His writing of it in the Preserved Tablet, His will (nothing happens except what He wills), and His creation of all things, including the deeds of His servants.",
        ["People have real choice and will, and are accountable for their deeds.", "The decree is not an excuse for sin, but a comfort in calamity.", "We strive with the means (asbab) and rely on Allah (tawakkul).", "Du'a is part of the decree and can change what is written as conditional."],
        ["Qur'an 54:49", "Qur'an 81:28-29", "Sahih Muslim 2653", "Sunan at-Tirmidhi 2144"]),
      E("shirk", "Shirk and its kinds", "الشرك", "Shirk is to give to anyone other than Allah what belongs to Him alone. It is the gravest sin.",
        ["Major shirk takes a person out of Islam: worshipping others, calling on the dead or saints for what only Allah can do, sacrificing or vowing to other than Allah.", "Minor shirk lessens tawhid: showing off (riya'), swearing by other than Allah, saying \"what Allah and you will\".", "Hidden shirk is in the heart, like riya'; the Prophet ﷺ feared it for his Ummah.", "Charms and amulets (laya, guru) worn to bring benefit or ward off harm are forbidden; ruqyah with the Qur'an and authentic du'as is allowed."],
        ["Qur'an 4:48", "Qur'an 31:13", "Musnad Ahmad 23630", "Sunan Abi Dawud 3883"]),
      E("prophethood", "Prophethood and the finality of Muhammad ﷺ", "النبوة", "Allah sent prophets to every nation; messengers brought a new law. Muhammad ﷺ is the last of them; there is no prophet after him.",
        ["Prophets are protected from major sin and from error in conveying the message.", "Their miracles prove their truth; the Qur'an is the lasting miracle of Muhammad ﷺ.", "Loving and obeying the Prophet ﷺ is part of iman.", "Whoever claims prophethood after him is a liar by consensus."],
        ["Qur'an 33:40", "Qur'an 16:36", "Sahih al-Bukhari 3535"]),
      E("akhirah", "The Last Day", "اليوم الآخر", "The Hereafter begins with death and the grave and continues to the Resurrection, the Gathering, the Reckoning, the Scale, the Bridge, the Pool, Paradise and the Fire.",
        ["The minor signs of the Hour (many already seen) and the major signs: the Dajjal, the descent of 'Isa, Ya'juj and Ma'juj, the sun rising from the west and others.", "The grave is either a garden of Paradise or a pit of the Fire.", "The intercession of the Prophet ﷺ is true.", "Paradise and the Fire exist now and are everlasting."],
        ["Qur'an 99", "Qur'an 101", "Sahih Muslim 2901", "Sahih al-Bukhari 1338"]),
      E("ahlussunnah", "Ahl as-Sunnah wal-Jama'ah", "أهل السنة والجماعة", "The people who hold to the Qur'an and the Sunnah as understood by the Companions and the early generations, and who keep to the united body of Muslims.",
        ["They take their creed from revelation, not from opinion over revelation.", "They love all the Companions and the Prophet's ﷺ family.", "They do not declare a Muslim a disbeliever for a sin short of shirk.", "They obey rightful authority in what is good and keep away from division."],
        ["Qur'an 4:115", "Sunan Abi Dawud 4607", "Sunan Ibn Majah 3992"]),
    ],
    path: [
      { level: "Beginner", books: ["Al-Usul ath-Thalathah (The Three Fundamental Principles), Muhammad ibn 'Abd al-Wahhab", "Al-Qawa'id al-Arba' (The Four Principles)", "The 'Aqidah section of al-Akhdari / Muqaddimat Ibn Abi Zayd (Maliki tradition)"] },
      { level: "Intermediate", books: ["Kitab at-Tawhid, Muhammad ibn 'Abd al-Wahhab", "Al-'Aqidah al-Wasitiyyah, Ibn Taymiyyah", "Lum'at al-I'tiqad, Ibn Qudamah"] },
      { level: "Advanced", books: ["Al-'Aqidah at-Tahawiyyah with the commentary of Ibn Abi al-'Izz", "Sharh Usul I'tiqad Ahl as-Sunnah, al-Lalaka'i", "Al-Hamawiyyah and at-Tadmuriyyah, Ibn Taymiyyah"] },
    ],
  },
  {
    id: "quran", title: "'Ulum al-Qur'an and Tafsir", ar: "علوم القرآن والتفسير", ic: "quran", tone: "gold", shelf: "quran",
    blurb: "How the Qur'an was revealed, written and preserved, and how it is understood.",
    entries: [
      E("wahy", "Revelation and its stages", "الوحي ونزول القرآن", "The Qur'an was sent down to the lowest heaven on Laylat al-Qadr, then revealed to the Prophet ﷺ in parts over about 23 years through the angel Jibril.",
        ["The first revelation: Iqra' (96:1-5) in the cave of Hira'.", "Makki surahs (before the Hijrah) focus on tawhid, the Hereafter and the prophets; Madani surahs add laws, the community and relations with others.", "Revelation came in parts to strengthen the Prophet's ﷺ heart and to answer events as they happened.", "The Qur'an has 114 surahs and 6,236 ayahs (the Kufan count)."],
        ["Qur'an 97:1", "Qur'an 25:32", "Sahih al-Bukhari 3"]),
      E("jam", "The compilation of the Qur'an", "جمع القرآن", "The Qur'an was memorised and written in the Prophet's ﷺ lifetime, gathered into one volume under Abu Bakr, and copied into standard mushafs under 'Uthman.",
        ["Under Abu Bakr, Zayd ibn Thabit gathered it after many huffaz were killed at Yamamah.", "Under 'Uthman, copies were sent to the cities to unite the Ummah on one written text.", "Allah promised to preserve it: not a letter has changed.", "Dots and vowel marks were added later to help non-Arabs read it correctly."],
        ["Qur'an 15:9", "Sahih al-Bukhari 4986", "Sahih al-Bukhari 4987"]),
      E("asbab", "Asbab an-Nuzul (occasions of revelation)", "أسباب النزول", "Many ayahs were revealed about a particular event or question. Knowing the occasion helps understanding, but the ruling is general: the lesson is in the general wording, not the specific cause.",
        ["Known only from authentic reports of the Companions.", "Example: the ayahs of li'an (24:6-9) came about Hilal ibn Umayyah.", "Classic works: al-Wahidi's Asbab an-Nuzul and as-Suyuti's Lubab an-Nuqul."]),
      E("naskh", "An-Naskh (abrogation)", "الناسخ والمنسوخ", "Some rulings were replaced by later ones, in stages that eased people into the law, as with the gradual prohibition of wine.",
        ["Abrogation is only by revelation and only in rulings, not in news or creed.", "The stages of wine: 2:219, then 4:43, then the final prohibition in 5:90.", "Scholars differ on how many cases there are; many later scholars count few."],
        ["Qur'an 2:106", "Qur'an 5:90-91"]),
      E("qiraat", "The Qira'at and riwayat", "القراءات", "The Qur'an was revealed in seven ahruf, and is recited today in ten authentic mass-transmitted readings, each with two main riwayat.",
        ["Hafs 'an 'Asim is the most widespread reading in the world.", "Warsh 'an Nafi' is recited across North and West Africa, including much of Northern Nigeria, alongside Qalun.", "All authentic readings are the Qur'an; their differences add meaning and never contradict.", "A reading must be mass-transmitted, agree with the 'Uthmani script and with Arabic."],
        ["Sahih al-Bukhari 4992"]),
      E("tafsir-methods", "Tafsir and its sources", "أصول التفسير", "The best tafsir explains the Qur'an by the Qur'an, then by the Sunnah, then by the words of the Companions, then the Successors, then the Arabic language.",
        ["Tafsir bil-ma'thur rests on reports; tafsir bir-ra'y is reasoned and is praised only when built on knowledge.", "Speaking about the Qur'an without knowledge is forbidden.", "Major works: at-Tabari, Ibn Kathir, al-Qurtubi, al-Baghawi, as-Sa'di, Tafsir al-Jalalayn (widely taught in Nigeria)."],
        ["Qur'an 16:44", "Muqaddimah fi Usul at-Tafsir, Ibn Taymiyyah"]),
      E("ijaz", "I'jaz: the inimitability of the Qur'an", "إعجاز القرآن", "The Qur'an challenged the Arabs, the masters of eloquence, to produce a surah like it, and they could not.",
        ["Its language, order and eloquence are beyond imitation.", "Its news of the unseen and of the past proved true.", "Its laws bring justice and mercy for every age."],
        ["Qur'an 2:23-24", "Qur'an 17:88"]),
    ],
    path: [
      { level: "Beginner", books: ["Tafsir Juz' 'Amma (as-Sa'di or Ibn Kathir)", "Tafsir al-Jalalayn"] },
      { level: "Intermediate", books: ["Taysir al-Karim ar-Rahman, as-Sa'di", "Mabahith fi 'Ulum al-Qur'an, Manna' al-Qattan", "Muqaddimah fi Usul at-Tafsir, Ibn Taymiyyah"] },
      { level: "Advanced", books: ["Tafsir Ibn Kathir", "Tafsir at-Tabari", "Al-Itqan fi 'Ulum al-Qur'an, as-Suyuti", "Tafsir al-Qurtubi (al-Jami' li-Ahkam al-Qur'an), Maliki"] },
    ],
  },
  {
    id: "tajweed", title: "Tajweed", ar: "التجويد", ic: "mic", tone: "gold", shelf: "quran",
    blurb: "Reciting the Qur'an as it was revealed: every letter from its place, with its qualities and rules.",
    entries: [
      E("tajweed-hukm", "Tajweed: its ruling and aim", "حكم التجويد", "Reciting with tajweed is obligatory in practice to the degree that avoids clear mistakes (lahn jali) that change letters or meanings; learning its detailed rules is a communal obligation.",
        ["Clear mistakes change a letter or a vowel and are sinful when done knowingly.", "Hidden mistakes (lahn khafi) miss finer rules like ghunnah and madd.", "Tajweed is learned by hearing and reciting to a qualified teacher."],
        ["Qur'an 73:4", "Al-Muqaddimah al-Jazariyyah"]),
      E("makharij", "Makharij: where letters come from", "مخارج الحروف", "There are five main areas of articulation: the empty space of the mouth and throat (madd letters), the throat, the tongue, the lips, and the nose (ghunnah).",
        ["Throat letters: ء ه (deepest), ع ح (middle), غ خ (nearest).", "Tongue letters include ق ك, ج ش ي, ض, ل ن ر, ط د ت, ص س ز, ظ ذ ث.", "Lip letters: ف, and ب م و.", "Find a letter's place by saying it with a sukun after a hamzah: أبْ."]),
      E("nun-sakinah", "Nun sakinah and tanwin", "أحكام النون الساكنة والتنوين", "A nun with sukun or tanwin has four rules depending on the next letter.",
        ["Izhar (clear) before the throat letters ء ه ع ح غ خ.", "Idgham (merging) before ي ر م ل و ن; with ghunnah in ي ن م و, without in ل ر.", "Iqlab (turning into mim) before ب.", "Ikhfa' (hiding with ghunnah) before the other fifteen letters."]),
      E("mim-sakinah", "Mim sakinah", "أحكام الميم الساكنة", "A mim with sukun is hidden before ب (ikhfa' shafawi), merged into a following م, and pronounced clearly before every other letter, especially و and ف."),
      E("madd", "Madd: lengthening", "المد", "Natural madd is two counts. Secondary madd lengthens for a hamzah or a sukun after the madd letter.",
        ["Muttasil (hamzah in the same word): 4-5 counts, obligatory.", "Munfasil (hamzah in the next word): 2, 4 or 5 counts by reading.", "'Arid lis-sukun (stopping): 2, 4 or 6.", "Lazim (a fixed sukun, as in الضالين or الم): 6 counts."]),
      E("qalqalah", "Qalqalah and stopping", "القلقلة والوقف", "The letters ق ط ب ج د echo when they carry a sukun (قطب جد), more strongly at a stop. The signs in the mushaf show where to stop (م must, لا do not, ج either, صلى continuing better, قلى stopping better)."),
    ],
    path: [
      { level: "Beginner", books: ["Al-Qa'idah an-Nuraniyyah (Nurani Qa'idah)", "Tuhfat al-Atfal, al-Jamzuri"] },
      { level: "Intermediate", books: ["Al-Muqaddimah al-Jazariyyah, Ibn al-Jazari", "Hidayat al-Mustafid"] },
      { level: "Advanced", books: ["An-Nashr fil-Qira'at al-'Ashr, Ibn al-Jazari", "Ash-Shatibiyyah (the seven readings)", "Reading the whole Qur'an to a teacher for an ijazah"] },
    ],
  },
  {
    id: "hadith", title: "Hadith and its sciences", ar: "الحديث وعلومه", ic: "scroll", tone: "teal", shelf: "hadith",
    blurb: "The words, deeds and approvals of the Prophet ﷺ, and the science that checks every report.",
    entries: [
      E("sunnah-status", "The Sunnah: the second source", "حجية السنة", "The Sunnah explains the Qur'an, details its rulings and adds rulings of its own. Obeying the Messenger ﷺ is obeying Allah.",
        ["How to pray, the amounts of zakat and the rites of Hajj are known from the Sunnah.", "Rejecting the authentic Sunnah is rejecting the Qur'an's command to follow it.", "Hadith: what is reported of the Prophet ﷺ: a saying, a deed, an approval or a description."],
        ["Qur'an 4:80", "Qur'an 59:7", "Qur'an 16:44"]),
      E("isnad", "Isnad and matn", "الإسناد والمتن", "Every hadith has a chain of narrators (isnad) and a text (matn). Scholars examined both: whether every narrator was upright and precise and heard from the one before, and whether the text is free of hidden defects.",
        ["\"The isnad is part of the religion; without it anyone could say what he wished.\" ('Abdullah ibn al-Mubarak)", "Jarh wa ta'dil: the science of grading narrators.", "This method is unique to the Muslim Ummah."],
        ["Muqaddimat Sahih Muslim"]),
      E("grades", "The grades of hadith", "أقسام الحديث", "A hadith is sahih (authentic), hasan (good), da'if (weak) or mawdu' (fabricated).",
        ["Sahih: a connected chain of upright, precise narrators, free of irregularity (shudhudh) and hidden defect ('illah).", "Hasan: like sahih but a narrator's precision is a little lighter.", "Da'if: missing a condition of acceptance; not used to establish rulings, and many scholars allow it only for encouraging good deeds with conditions.", "Mawdu': a lie against the Prophet ﷺ; narrating it knowingly without warning is a grave sin.", "Mutawatir: reported by so many at every level that lying is impossible; ahad: anything short of that."],
        ["Sahih al-Bukhari 110", "Muqaddimat Ibn as-Salah"]),
      E("collections", "The great collections", "كتب الحديث", "The six books (al-Kutub as-Sittah) are Sahih al-Bukhari, Sahih Muslim, and the Sunan of Abu Dawud, at-Tirmidhi, an-Nasa'i and Ibn Majah. The Muwatta' of Imam Malik is the earliest great collection and the root of the Maliki school.",
        ["Al-Bukhari and Muslim are the most authentic books after the Qur'an.", "The Musnad of Ahmad holds about 27,000 hadith.", "Riyad as-Salihin and the Forty of an-Nawawi are the best-loved starting books.", "Bulugh al-Maram gathers the hadith of rulings."]),
      E("forty", "An-Nawawi's Forty Hadith", "الأربعون النووية", "Forty-two hadith that scholars say contain the foundations of the religion, from \"actions are by intentions\" to \"Allah has prescribed excellence in everything\".",
        ["Hadith 1: actions are by intentions.", "Hadith 2: Islam, Iman and Ihsan.", "Hadith 6: the halal is clear and the haram is clear.", "Hadith 13: none of you believes until he loves for his brother what he loves for himself."],
        ["Al-Arba'un an-Nawawiyyah"]),
    ],
    path: [
      { level: "Beginner", books: ["Al-Arba'un an-Nawawiyyah", "'Umdat al-Ahkam, 'Abd al-Ghani al-Maqdisi"] },
      { level: "Intermediate", books: ["Riyad as-Salihin, an-Nawawi", "Bulugh al-Maram, Ibn Hajar", "Al-Bayquniyyah and Nukhbat al-Fikar (mustalah)"] },
      { level: "Advanced", books: ["Sahih al-Bukhari with Fath al-Bari", "Sahih Muslim with the commentary of an-Nawawi", "Al-Muwatta' of Imam Malik", "Muqaddimat Ibn as-Salah, Tadrib ar-Rawi"] },
    ],
  },
  {
    id: "usul", title: "Usul al-Fiqh and the madhhabs", ar: "أصول الفقه والمذاهب", ic: "scale", tone: "blue", shelf: "fiqh",
    blurb: "The principles by which rulings are derived, and the four great schools of law.",
    entries: [
      E("sources", "The sources of the Shari'ah", "مصادر التشريع", "The agreed sources are the Qur'an, the Sunnah, consensus (ijma') and analogy (qiyas).",
        ["Ijma': the agreement of the mujtahids of the Ummah on a ruling after the Prophet ﷺ.", "Qiyas: extending a ruling to a new case that shares its cause ('illah), e.g. every intoxicant is like wine.", "Debated sources: the practice of the people of Madinah ('amal ahl al-Madinah, used by Malik), public interest (maslahah), custom ('urf), blocking the means (sadd adh-dhara'i'), juristic preference (istihsan) and the presumption of continuity (istishab)."],
        ["Qur'an 4:59", "Qur'an 4:115"]),
      E("ahkam", "The five rulings", "الأحكام التكليفية", "Every action falls under one of five rulings.",
        ["Wajib / fard (obligatory): rewarded when done, sinful when left.", "Mandub / sunnah (recommended): rewarded when done, no sin when left.", "Mubah (permitted): neither.", "Makruh (disliked): rewarded when left, no sin when done.", "Haram (forbidden): sinful when done, rewarded when left for Allah."]),
      E("maqasid", "Maqasid ash-Shari'ah", "مقاصد الشريعة", "The law protects five necessities: religion, life, intellect, lineage and wealth (some add honour).",
        ["Rulings bring benefit and remove harm.", "Hardship brings ease (al-mashaqqah tajlib at-taysir).", "Harm is removed (ad-darar yuzal).", "Necessity makes the forbidden allowed, measured by its need.", "Ash-Shatibi's al-Muwafaqat is the classic work."]),
      E("madhhabs", "The four schools", "المذاهب الأربعة", "The four Sunni schools are named after Abu Hanifah (d. 150 AH), Malik (d. 179), ash-Shafi'i (d. 204) and Ahmad ibn Hanbal (d. 241). All are within Ahl as-Sunnah; their differences are in details, from different evidence and methods.",
        ["The Maliki school is followed across North and West Africa, including Nigeria, since the Sokoto scholars and before.", "The Shafi'i school is strong in Egypt, East Africa, Yemen and South-East Asia.", "The Hanafi school is the largest, in Turkey, South Asia and Central Asia.", "The Hanbali school is followed mainly in the Arabian Peninsula.", "Respectful difference (ikhtilaf) is a mercy; following a school with knowledge is valid, and the evidence is always the final judge."]),
      E("ijtihad", "Ijtihad and taqlid", "الاجتهاد والتقليد", "Ijtihad is a qualified scholar's full effort to derive a ruling; taqlid is following a scholar's ruling without knowing his evidence in detail.",
        ["A mujtahid who is right has two rewards, and one who errs has one.", "The ordinary Muslim asks trusted people of knowledge.", "Fatwa changes with time, place and circumstance only in what is built on custom."],
        ["Qur'an 16:43", "Sahih al-Bukhari 7352"]),
    ],
    path: [
      { level: "Beginner", books: ["Al-Waraqat, al-Juwayni", "Mabadi' al-Usul"] },
      { level: "Intermediate", books: ["Mudhakkirat Usul al-Fiqh, ash-Shinqiti", "Miftah al-Wusul, at-Tilimsani (Maliki)"] },
      { level: "Advanced", books: ["Ar-Risalah, ash-Shafi'i", "Al-Muwafaqat, ash-Shatibi", "Sharh Tanqih al-Fusul, al-Qarafi (Maliki)"] },
    ],
  },
  {
    id: "ibadat", title: "Fiqh of worship", ar: "فقه العبادات", ic: "mosque", tone: "blue", shelf: "fiqh",
    blurb: "Purification, prayer, zakat, fasting and Hajj, with the Maliki school first and the others noted.",
    entries: [
      E("taharah", "Purification and wudu", "الطهارة والوضوء", "Prayer is not valid without purity of body, clothes and place, and without wudu (or ghusl when it is due).",
        ["The obligations of wudu in the Maliki school (seven): intention, washing the face, the arms to the elbows, wiping the whole head, washing the feet to the ankles, rubbing (dalk) and continuity (muwalat).", "The Qur'an names four: the face, the arms, wiping the head and the feet (5:6).", "Wudu is broken by what leaves the two passages, deep sleep, losing consciousness, and (with differences between the schools) touching with desire and touching the private part.", "Ghusl is due after janabah, at the end of menstruation and postnatal bleeding, and for a new Muslim.", "Tayammum with clean earth replaces both when water is absent or harmful."],
        ["Qur'an 5:6", "Sahih al-Bukhari 135", "Mukhtasar al-Akhdari"]),
      E("salah", "Prayer (salah)", "الصلاة", "Five prayers a day are the second pillar and the first deed judged. They have fixed times, conditions, pillars and sunnahs.",
        ["Times: Fajr, Dhuhr, 'Asr, Maghrib and 'Isha'.", "Conditions: Islam, sanity, the time, purity, covering the 'awrah, facing the qiblah, and intention.", "Pillars include the opening takbir, standing, al-Fatihah, ruku', rising, sujud, sitting between the sujud, the final sitting and tashahhud, the taslim, and stillness (tuma'ninah).", "Forgetting is mended with the prostration of forgetfulness (sujud as-sahw): in the Maliki school before the salam for something missed, after it for something added.", "Congregation is greatly rewarded; Jumu'ah is obligatory for resident men.", "A traveller shortens the four-unit prayers to two."],
        ["Qur'an 4:103", "Sahih al-Bukhari 631", "Sahih al-Bukhari 757", "Al-Mukhtasar of Khalil"]),
      E("zakat", "Zakat", "الزكاة", "Zakat is due once a lunar year on wealth that reaches the nisab: 2.5% of cash, gold, silver and trade goods, with set amounts for livestock and crops.",
        ["Nisab of gold: 85 g; of silver: 595 g. Many scholars today use silver's nisab for cash, as the safer for the poor; others use gold.", "Crops: 10% when watered by rain, 5% when irrigated at cost, at harvest.", "Eight groups may receive it (9:60): the poor, the needy, its collectors, those whose hearts are being reconciled, freeing captives, debtors, in the path of Allah, and the stranded traveller.", "Zakat al-fitr: a sa' of the staple food (about 2.5-3 kg) for every member of the household, paid before the Eid prayer.", "Use the Zakat calculator in My Deen with today's gold and silver prices."],
        ["Qur'an 9:60", "Qur'an 9:103", "Sahih al-Bukhari 1454", "Sahih al-Bukhari 1503"]),
      E("sawm", "Fasting Ramadan", "الصيام", "Fasting is holding back from food, drink and intimacy from true dawn to sunset, with intention, in the month of Ramadan.",
        ["The Maliki school allows one intention at the start of Ramadan for the whole month; others renew it every night.", "Broken by eating, drinking, intimacy and deliberate vomiting; forgetting does not break it.", "Exempt: the sick, the traveller, the menstruating, the pregnant and nursing (with differences on making up or fidyah), and the very old (fidyah).", "Recommended: suhur, hastening iftar, the night prayer, i'tikaf in the last ten nights, and seeking Laylat al-Qadr.", "Voluntary fasts: six of Shawwal, 'Arafah, 'Ashura, Mondays and Thursdays, and the white days."],
        ["Qur'an 2:183-187", "Sahih al-Bukhari 1903", "Sahih Muslim 1164"]),
      E("hajj", "Hajj and 'Umrah", "الحج والعمرة", "Hajj is due once in a lifetime on the adult Muslim who is able. Its rites run from the 8th to the 13th of Dhul-Hijjah.",
        ["Pillars in the Maliki school: ihram, standing at 'Arafah, tawaf al-ifadah and sa'i.", "The three ways: ifrad (Hajj alone, preferred by the Maliki school), qiran and tamattu' (preferred by many others).", "The day of 'Arafah is the heart of Hajj: \"Hajj is 'Arafah\".", "'Umrah: ihram, tawaf, sa'i and shaving or shortening the hair.", "Women need a mahram or, in many opinions, safe company."],
        ["Qur'an 3:97", "Qur'an 2:196-203", "Sunan at-Tirmidhi 889"]),
      E("janazah", "Funerals", "الجنائز", "Washing, shrouding, praying over and burying the dead are communal obligations, done quickly and simply.",
        ["The funeral prayer has four takbirs, with no ruku' or sujud.", "Burial in the earth facing the qiblah; graves are not built up or decorated.", "Condolence for three days; wailing and tearing clothes are forbidden, while tears are a mercy.", "The 'iddah of the widow is four months and ten days."],
        ["Sahih al-Bukhari 1315", "Sahih al-Bukhari 1303"]),
    ],
    path: [
      { level: "Beginner", books: ["Mukhtasar al-Akhdari (purification and prayer)", "Al-'Ashmawiyyah", "Matn Ibn 'Ashir (al-Murshid al-Mu'in)"] },
      { level: "Intermediate", books: ["Ar-Risalah of Ibn Abi Zayd al-Qayrawani", "Aqrab al-Masalik, ad-Dardir", "Fiqh as-Sunnah, Sayyid Sabiq (comparative)"] },
      { level: "Advanced", books: ["Mukhtasar Khalil with its commentaries (ad-Dardir, ad-Dasuqi)", "Bidayat al-Mujtahid, Ibn Rushd (comparative)", "Al-Mudawwanah"] },
    ],
  },
  {
    id: "muamalat", title: "Money, trade and Islamic finance", ar: "فقه المعاملات والمالية الإسلامية", ic: "coins", tone: "blue", shelf: "fiqh",
    blurb: "Buying and selling, riba, contracts and the Islamic finance used in Nigeria today.",
    entries: [
      E("muamalat-basis", "The basis of transactions", "الأصل في المعاملات", "In dealings the default is permission, unless a text forbids. Contracts need mutual consent, a lawful object, a known price and the ability to deliver.",
        ["The main prohibitions are riba (usury), gharar (excessive uncertainty), maysir (gambling), cheating and selling the haram.", "Honest traders will be with the prophets and the truthful.", "Write down debts and take witnesses (2:282)."],
        ["Qur'an 2:275", "Qur'an 4:29", "Sunan at-Tirmidhi 1209"]),
      E("riba", "Riba (usury and interest)", "الربا", "Riba is forbidden in the strongest terms. Riba of loans is any agreed increase on a loan; riba of sales is in exchanging the six named goods (gold, silver, wheat, barley, dates, salt) unequally or with delay.",
        ["Interest on bank loans and savings is riba al-qurud by the decision of the major fiqh councils.", "Money (currencies) takes the ruling of gold and silver: exchanging naira for dollars must be hand to hand.", "Allah and His Messenger declared war on riba (2:279).", "Late-payment penalties that go to the lender are riba; charity penalties are allowed in many fatwas."],
        ["Qur'an 2:275-279", "Sahih Muslim 1587", "Sahih Muslim 1598"]),
      E("finance-products", "Islamic finance contracts", "عقود التمويل الإسلامي", "Islamic banks finance through trade, leasing and partnership instead of interest.",
        ["Murabahah: the bank buys the item and sells it to you at a stated profit, paid in instalments.", "Ijarah: leasing; ijarah muntahiya bit-tamlik ends with ownership.", "Musharakah: partnership in capital, sharing profit as agreed and loss by capital.", "Mudarabah: one side gives capital, the other work; profit shared, loss on the capital owner.", "Salam and istisna': paying now for goods delivered later (farming, manufacturing).", "Sukuk: certificates of ownership in assets; Nigeria's federal government has issued sovereign sukuk for roads since 2017.", "Takaful: cooperative insurance based on mutual donation.", "In Nigeria, non-interest banking is licensed by the Central Bank (e.g. Jaiz, TAJBank, Lotus Bank and windows of other banks)."]),
      E("halal-earning", "Halal earning and business ethics", "الكسب الحلال", "Seeking halal provision is worship. Fraud, hoarding to raise prices, bribery and lying about goods are forbidden.",
        ["\"Whoever cheats is not of us.\"", "Bribery (rashwah) is cursed, for giver and taker.", "Contracts must be fulfilled and wages paid before the sweat dries.", "Ponzi and pyramid schemes (often called \"investment\" platforms) combine gharar, riba and fraud."],
        ["Sahih Muslim 102", "Sunan Abi Dawud 3580", "Sunan Ibn Majah 2443", "Qur'an 5:1"]),
    ],
    path: [
      { level: "Beginner", books: ["The chapters of sales in ar-Risalah of Ibn Abi Zayd", "An Introduction to Islamic Finance, Muhammad Taqi Usmani"] },
      { level: "Intermediate", books: ["AAOIFI Shari'ah Standards", "Fiqh al-Mu'amalat al-Maliyyah"] },
      { level: "Advanced", books: ["Bidayat al-Mujtahid (book of sales)", "Al-Furuq, al-Qarafi", "Resolutions of the International Islamic Fiqh Academy"] },
    ],
  },
  {
    id: "family", title: "Marriage, family and inheritance", ar: "فقه الأسرة والمواريث", ic: "family", tone: "rose", shelf: "family",
    blurb: "Marriage, rights in the home, divorce, raising children, and the shares of inheritance.",
    entries: [
      E("nikah", "Marriage (nikah)", "النكاح", "Marriage is a firm covenant and a Sunnah of the prophets. Its pillars in the Maliki school are the guardian (wali), the mahr, the spouses free of impediments, and the offer and acceptance, with witnesses before consummation.",
        ["\"There is no marriage without a wali\" (the majority, including the Maliki school).", "The mahr belongs to the bride; the Prophet ﷺ encouraged keeping it easy.", "The walimah (wedding meal) is a Sunnah; extravagance and debt for display are not.", "Consent of the bride is required: \"a previously married woman is consulted, and a virgin's permission is asked\"."],
        ["Qur'an 4:21", "Qur'an 30:21", "Sunan Abi Dawud 2085", "Sahih al-Bukhari 5136"]),
      E("rights", "Rights of spouses", "الحقوق الزوجية", "Both have rights: \"They have rights like those over them, according to what is good.\"",
        ["The husband provides food, clothing, housing and kind treatment.", "The wife keeps the home's trust and does not let in whom he dislikes.", "\"The best of you are the best to their wives.\"", "Harm (darar) gives the wife the right to seek separation through the court."],
        ["Qur'an 2:228", "Qur'an 4:19", "Sunan at-Tirmidhi 3895"]),
      E("talaq", "Divorce, khul' and 'iddah", "الطلاق والخلع والعدة", "Divorce is allowed but disliked. It should be one pronouncement, in a period of purity without intimacy, followed by the 'iddah during which reconciliation is possible.",
        ["Two revocable divorces; the third is final until she marries another genuinely.", "Khul': the wife ends the marriage by returning the mahr or what is agreed.", "'Iddah: three menstrual cycles (or three months), until birth if pregnant, four months and ten days for the widow.", "Children's custody (hadanah) goes first to the mother while she has not remarried."],
        ["Qur'an 2:229-232", "Qur'an 65:1-4", "Sahih al-Bukhari 5273"]),
      E("children", "Raising children and family ties", "تربية الأولاد وصلة الرحم", "Children are a trust: a good name, 'aqiqah, teaching prayer from seven, education, and fairness between them.",
        ["Honouring parents comes right after tawhid in the Qur'an.", "Cutting family ties is a major sin; keeping them increases provision and life.", "Orphans' wealth is protected; the guardian of an orphan will be with the Prophet ﷺ in Paradise."],
        ["Qur'an 17:23-24", "Sunan Abi Dawud 495", "Sahih al-Bukhari 5986", "Sahih al-Bukhari 5304"]),
      E("mirath", "Inheritance (al-fara'id)", "علم الفرائض", "Allah Himself set the shares of the heirs in Surat an-Nisa'. After the funeral costs, debts and a will of up to one third (not to an heir), the estate is divided by fixed shares.",
        ["Husband: 1/2, or 1/4 if she left children.", "Wife: 1/4, or 1/8 if he left children (shared between wives).", "Daughter alone: 1/2; two or more: 2/3; with sons, each son takes twice a daughter's share.", "Mother: 1/6 with children or siblings, else 1/3. Father: 1/6 with children, plus the residue when no sons.", "Sons, brothers and other male relatives through males take the residue ('asabah).", "Use a qualified scholar or the Shari'ah court for real cases."],
        ["Qur'an 4:11-12", "Qur'an 4:176", "Sahih al-Bukhari 6732"]),
    ],
    path: [
      { level: "Beginner", books: ["The chapters of marriage in ar-Risalah of Ibn Abi Zayd", "Ar-Rahbiyyah (inheritance)"] },
      { level: "Intermediate", books: ["Fiqh as-Sunnah (marriage)", "Al-Fawa'id al-Jaliyyah fil-Mabahith al-Fara'idiyyah"] },
      { level: "Advanced", books: ["Mukhtasar Khalil (marriage and inheritance)", "Zad al-Ma'ad (the Prophet's ﷺ guidance in the home), Ibn al-Qayyim"] },
    ],
  },
  {
    id: "halal", title: "Halal and haram in daily life", ar: "الحلال والحرام", ic: "check", tone: "blue", shelf: "fiqh",
    blurb: "Food, drink, dress, adornment, entertainment and the everyday choices of a Muslim.",
    entries: [
      E("food", "Food and drink", "الأطعمة والأشربة", "All good things are halal except what Allah forbade: carrion, blood, pork, what is slaughtered to other than Allah, and every intoxicant.",
        ["Slaughter (dhakah): a Muslim or one of the People of the Book cuts the throat, windpipe and jugular veins, mentioning Allah's name.", "Seafood is halal; predators with fangs and birds with talons are forbidden by the majority (the Maliki school is lighter on some).", "Every intoxicant is khamr and every khamr is haram, in small or large amounts, including drugs like tramadol and codeine misuse."],
        ["Qur'an 5:3", "Qur'an 5:90", "Sahih Muslim 2003", "Sahih Muslim 1934"]),
      E("dress", "Dress and adornment", "اللباس والزينة", "Clothing covers the 'awrah, is modest, and does not imitate the other sex.",
        ["A man's 'awrah is from the navel to the knee; a woman's before non-mahrams is all but the face and hands (with differences).", "Gold and silk are forbidden for men, allowed for women.", "Garments below the ankles out of pride are forbidden for men.", "Tattoos and plucking the eyebrows are forbidden."],
        ["Qur'an 24:30-31", "Qur'an 33:59", "Sunan Abi Dawud 4057", "Sahih al-Bukhari 5785"]),
      E("speech", "The tongue", "آفات اللسان", "Most people are thrown into the Fire on their faces because of what their tongues reaped.",
        ["Backbiting (ghibah): mentioning your brother with what he dislikes, even if true.", "Tale-carrying (namimah) and lying are major sins.", "False accusations online are the same sin, multiplied by every share.", "\"Whoever believes in Allah and the Last Day, let him speak good or keep silent.\""],
        ["Qur'an 49:12", "Sunan at-Tirmidhi 2616", "Sahih al-Bukhari 6018"]),
    ],
    path: [
      { level: "All levels", books: ["Al-Halal wal-Haram fil-Islam, Yusuf al-Qaradawi (with care where scholars differ)", "Al-Kaba'ir (the major sins), adh-Dhahabi", "The chapter of 'what is permitted and forbidden' in ar-Risalah of Ibn Abi Zayd"] },
    ],
  },
  {
    id: "seerah", title: "Seerah: the life of the Prophet ﷺ", ar: "السيرة النبوية", ic: "compass", tone: "gold", shelf: "seerah",
    blurb: "From the Year of the Elephant to the Farewell Pilgrimage: the life every Muslim follows.",
    entries: [
      E("makkah-early", "Birth and early life", "المولد والنشأة", "Muhammad ibn 'Abdullah ﷺ was born in Makkah in the Year of the Elephant (about 570 CE), an orphan raised by his grandfather 'Abd al-Muttalib and his uncle Abu Talib.",
        ["Nursed among Banu Sa'd by Halimah.", "Known as al-Amin, the trustworthy.", "Married Khadijah at 25; she was his first and greatest support.", "Settled the dispute over the Black Stone at 35."]),
      E("bi'thah", "The revelation and the Makkan years", "البعثة والدعوة في مكة", "At forty the first revelation came in Hira'. Thirteen years of calling to tawhid followed, in secret and then openly, met with mockery, boycott and torture.",
        ["The first believers: Khadijah, Abu Bakr, 'Ali and Zayd.", "The persecution of Bilal, Sumayyah and the family of Yasir.", "The migrations to Abyssinia, where the just Negus gave them refuge.", "The Year of Sorrow: the deaths of Khadijah and Abu Talib.", "Ta'if, then the Night Journey and Ascension (al-Isra' wal-Mi'raj), when the five prayers were made obligatory."],
        ["Qur'an 96:1-5", "Qur'an 17:1", "Sahih al-Bukhari 3"]),
      E("hijrah", "The Hijrah", "الهجرة", "After the pledges of 'Aqabah, the Prophet ﷺ and Abu Bakr migrated to Madinah in 622 CE, the start of the Islamic calendar.",
        ["The cave of Thawr: \"Do not grieve; Allah is with us.\"", "The first mosque at Quba', then the Prophet's Mosque.", "Brotherhood between the Muhajirun and the Ansar.", "The Charter of Madinah organised the city's communities."],
        ["Qur'an 9:40", "Sahih al-Bukhari 3905"]),
      E("battles", "Badr, Uhud, the Trench and Hudaybiyah", "الغزوات", "The Madinan years saw the defence of the young community.",
        ["Badr (2 AH): 313 believers against about 1,000; a decisive victory.", "Uhud (3 AH): a lesson in obedience after the archers left their post.", "The Trench (5 AH): the confederates besieged Madinah and were turned back.", "Hudaybiyah (6 AH): a treaty Allah called a clear victory.", "Khaybar (7 AH), and the peaceful Conquest of Makkah (8 AH) with a general amnesty."],
        ["Qur'an 3:123", "Qur'an 33:9-27", "Qur'an 48:1"]),
      E("wada", "The Farewell Pilgrimage and his death", "حجة الوداع والوفاة", "In 10 AH the Prophet ﷺ performed Hajj and gave the Farewell Sermon. He passed away in Madinah in Rabi' al-Awwal 11 AH, aged 63.",
        ["The sermon: the sanctity of life, wealth and honour; the end of riba and blood feuds; kindness to women; the equality of all people.", "\"Today I have perfected your religion for you\" (5:3) was revealed at 'Arafah.", "Abu Bakr: \"Whoever worshipped Muhammad, Muhammad has died; whoever worships Allah, Allah is Ever-Living.\""],
        ["Qur'an 5:3", "Sahih Muslim 1218", "Sahih al-Bukhari 3667"]),
      E("shamail", "His character and description ﷺ", "الشمائل", "His character was the Qur'an. He was the most merciful, humble, generous and brave of people.",
        ["He mended his own shoes and helped at home.", "He never struck a servant or a woman.", "He smiled often and forgave those who harmed him.", "Ash-Shama'il of at-Tirmidhi describes him in detail."],
        ["Qur'an 68:4", "Qur'an 21:107", "Sahih Muslim 746"]),
    ],
    path: [
      { level: "Beginner", books: ["Ar-Rahiq al-Makhtum (The Sealed Nectar), al-Mubarakpuri", "Muhammad: His Life Based on the Earliest Sources, Martin Lings"] },
      { level: "Intermediate", books: ["Ash-Shama'il al-Muhammadiyyah, at-Tirmidhi", "Fiqh as-Sirah, al-Ghazali / al-Buti"] },
      { level: "Advanced", books: ["As-Sirah an-Nabawiyyah, Ibn Hisham", "Zad al-Ma'ad, Ibn al-Qayyim", "Al-Bidayah wan-Nihayah, Ibn Kathir"] },
    ],
  },
  {
    id: "prophets", title: "The prophets and messengers", ar: "قصص الأنبياء", ic: "book", tone: "gold", shelf: "seerah",
    blurb: "The twenty-five prophets named in the Qur'an and the lessons of their stories.",
    entries: [
      E("ulul-azm", "The five of firm resolve", "أولو العزم", "Nuh, Ibrahim, Musa, 'Isa and Muhammad ﷺ are the messengers of firm resolve, named together in the Qur'an.",
        ["Nuh called his people for 950 years.", "Ibrahim, the friend of Allah, broke the idols and built the Ka'bah with Isma'il.", "Musa faced Fir'awn and received the Tawrah.", "'Isa was born of Maryam without a father, was raised up alive, and will return before the Hour."],
        ["Qur'an 33:7", "Qur'an 42:13", "Qur'an 46:35"]),
      E("twenty-five", "The twenty-five named prophets", "الأنبياء الخمسة والعشرون", "Adam, Idris, Nuh, Hud, Salih, Ibrahim, Lut, Isma'il, Ishaq, Ya'qub, Yusuf, Ayyub, Shu'ayb, Musa, Harun, Dhul-Kifl, Dawud, Sulayman, Ilyas, al-Yasa', Yunus, Zakariyya, Yahya, 'Isa and Muhammad ﷺ.",
        ["Many more were sent whom Allah did not name to us.", "Yusuf's story is \"the best of stories\": patience, chastity and forgiveness.", "Yunus's du'a in the whale: la ilaha illa anta subhanaka inni kuntu minaz-zalimin."],
        ["Qur'an 6:83-86", "Qur'an 4:164", "Qur'an 12:3", "Qur'an 21:87"]),
    ],
    path: [{ level: "All levels", books: ["Qasas al-Anbiya', Ibn Kathir", "The stories in the Qur'an with Tafsir Ibn Kathir"] }],
  },
  {
    id: "history", title: "Islamic history and the Companions", ar: "التاريخ الإسلامي والصحابة", ic: "history", tone: "gold", shelf: "seerah",
    blurb: "The rightly guided caliphs, the great dynasties, and Islam in West Africa and Nigeria.",
    entries: [
      E("khulafa", "The rightly guided caliphs", "الخلفاء الراشدون", "Abu Bakr (11-13 AH), 'Umar (13-23), 'Uthman (23-35) and 'Ali (35-40) led the Ummah after the Prophet ﷺ.",
        ["Abu Bakr fought the apostasy and gathered the Qur'an.", "'Umar spread justice from Persia to Egypt and began the Hijri calendar.", "'Uthman united the Ummah on one mushaf.", "'Ali, the Prophet's ﷺ cousin and son-in-law, known for knowledge and courage."],
        ["Sunan Abi Dawud 4607"]),
      E("sahabah", "The Companions", "الصحابة", "A Companion met the Prophet ﷺ as a believer and died upon Islam. All of them are upright by Allah's praise; loving them is part of faith.",
        ["The ten promised Paradise, the people of Badr, the people of the Pledge under the Tree.", "The Mothers of the Believers, including Khadijah, 'A'ishah and Hafsah.", "Scholars among them: Ibn 'Abbas, Ibn Mas'ud, Mu'adh, Zayd ibn Thabit."],
        ["Qur'an 9:100", "Qur'an 48:18", "Sahih al-Bukhari 3673"]),
      E("dynasties", "The great dynasties", "الدول الإسلامية", "The Umayyads (41-132 AH), the 'Abbasids (132-656), al-Andalus, the Mamluks and the Ottomans (to 1924 CE) carried Islamic civilisation.",
        ["Baghdad's House of Wisdom and the golden age of science: al-Khwarizmi (algebra), Ibn Sina (medicine), Ibn al-Haytham (optics).", "Salah ad-Din retook Jerusalem in 583 AH (1187 CE).", "The Mongols sacked Baghdad in 656 AH (1258 CE)."]),
      E("west-africa", "Islam in West Africa and Nigeria", "الإسلام في غرب أفريقيا ونيجيريا", "Islam came to West Africa through trade and scholarship across the Sahara from the 8th-11th centuries CE.",
        ["Kanem-Borno: rulers accepted Islam in the 11th century (Mai Humai).", "Kano and Katsina: Islam spread in Hausaland from the 14th-15th centuries; al-Maghili advised Muhammad Rumfa of Kano.", "Mali: Mansa Musa's famous Hajj (1324) and the scholars of Timbuktu.", "The Sokoto Caliphate (1804): Shehu Usman dan Fodio, his brother Abdullahi and son Muhammad Bello renewed Islam and learning; Nana Asma'u taught women across the land.", "The Maliki school and the Qadiriyyah and Tijaniyyah orders shaped the region."]),
    ],
    path: [
      { level: "Beginner", books: ["The History of the Khulafa' ar-Rashidun", "Stories of the Sahabah"] },
      { level: "Intermediate", books: ["Al-Bidayah wan-Nihayah, Ibn Kathir (selections)", "The writings of Shehu Usman dan Fodio and Muhammad Bello (Infaq al-Maysur)"] },
      { level: "Advanced", books: ["Tarikh at-Tabari", "Siyar A'lam an-Nubala', adh-Dhahabi", "The Sokoto Caliphate, Murray Last"] },
    ],
  },
  {
    id: "tazkiyah", title: "Tazkiyah and akhlaq", ar: "التزكية والأخلاق", ic: "heart", tone: "violet", shelf: "heart",
    blurb: "Purifying the heart, good character, and the diseases of the heart and their cures.",
    entries: [
      E("ikhlas", "Sincerity (ikhlas)", "الإخلاص", "A deed is accepted only when it is sincerely for Allah and done as the Prophet ﷺ taught.",
        ["\"Actions are by intentions.\"", "Riya' (showing off) destroys the reward of a deed.", "Hide good deeds as you hide your sins."],
        ["Qur'an 98:5", "Sahih al-Bukhari 1", "Sahih Muslim 1905"]),
      E("tawbah", "Repentance (tawbah)", "التوبة", "Allah loves those who repent. Its conditions: stopping the sin, regret, resolving not to return, and returning people's rights.",
        ["The door is open until the soul reaches the throat or the sun rises from the west.", "Sayyid al-Istighfar is the master of seeking forgiveness.", "No sin is too great for Allah's mercy."],
        ["Qur'an 39:53", "Qur'an 66:8", "Sahih al-Bukhari 6306"]),
      E("sabr-shukr", "Patience and gratitude", "الصبر والشكر", "The believer's affair is all good: in ease he is grateful, in hardship he is patient.",
        ["Patience in obedience, in keeping from sin, and in the decree.", "Gratitude is with the heart, the tongue and the limbs.", "\"If you are grateful, I will surely increase you.\""],
        ["Qur'an 2:155-157", "Qur'an 14:7", "Sahih Muslim 2999"]),
      E("heart-diseases", "Diseases of the heart", "أمراض القلوب", "Envy, arrogance, love of this world, showing off and hatred corrupt the heart; the cure is knowledge, remembrance and humility.",
        ["Arrogance is rejecting the truth and looking down on people.", "Envy eats good deeds as fire eats wood.", "The heart is softened by the Qur'an, remembering death and visiting the sick."],
        ["Sahih Muslim 91", "Qur'an 13:28", "Sahih al-Bukhari 52"]),
      E("akhlaq", "Good character", "حسن الخلق", "Nothing is heavier on the Scale than good character.",
        ["Truthfulness, trustworthiness, keeping promises, humility, generosity, modesty (haya'), gentleness.", "Rights of neighbours, guests, the elderly and the young.", "Mercy to animals: a woman entered the Fire for a cat."],
        ["Sunan at-Tirmidhi 2002", "Sahih al-Bukhari 6014", "Sahih al-Bukhari 3318"]),
    ],
    path: [
      { level: "Beginner", books: ["Riyad as-Salihin (chapters of character)", "Al-Adab al-Mufrad, al-Bukhari"] },
      { level: "Intermediate", books: ["Mukhtasar Minhaj al-Qasidin, Ibn Qudamah", "Al-Wabil as-Sayyib, Ibn al-Qayyim"] },
      { level: "Advanced", books: ["Madarij as-Salikin, Ibn al-Qayyim", "Ihya' 'Ulum ad-Din, al-Ghazali (with care for its weak hadith)", "Jami' al-'Ulum wal-Hikam, Ibn Rajab"] },
    ],
  },
  {
    id: "dua", title: "Du'a and dhikr", ar: "الدعاء والأذكار", ic: "hands", tone: "violet", shelf: "heart",
    blurb: "Calling on Allah and remembering Him: the etiquette, the best times, and the daily adhkar.",
    entries: [
      E("dua-adab", "The etiquette of du'a", "آداب الدعاء", "Du'a is worship. Begin with praise of Allah and blessings on the Prophet ﷺ, face the qiblah if you can, raise the hands, be certain, and do not hurry.",
        ["Eat halal: the Prophet ﷺ mentioned a man whose food was haram and asked how he could be answered.", "Ask by Allah's beautiful names.", "Every du'a is answered: given, stored for the Hereafter, or a harm turned away."],
        ["Qur'an 40:60", "Qur'an 7:180", "Sahih Muslim 1015", "Musnad Ahmad 11133"]),
      E("dua-times", "When du'a is answered", "أوقات الإجابة", "The last third of the night, between the adhan and iqamah, in sujud, the last hour of Friday, the day of 'Arafah, while fasting and at iftar, while travelling, and the du'a of the oppressed and of parents.",
        [],
        ["Sahih al-Bukhari 1145", "Sahih Muslim 482", "Sunan at-Tirmidhi 3585"]),
      E("adhkar", "The daily adhkar", "الأذكار اليومية", "Morning and evening adhkar, after each prayer, before sleep and on waking protect the believer and fill the day with remembrance.",
        ["Ayat al-Kursi after each prayer and before sleep.", "The last three surahs three times morning and evening.", "SubhanAllah 33, alhamdulillah 33, Allahu akbar 34 after prayer.", "Use the Azkar in My Deen: Simrah reads each one with you."],
        ["Sahih al-Bukhari 2311", "Sunan Abi Dawud 5082", "Sahih Muslim 597"]),
      E("ruqyah", "Ruqyah: healing with the Qur'an", "الرقية الشرعية", "Ruqyah with al-Fatihah, Ayat al-Kursi, the last surahs and the Prophet's ﷺ du'as is allowed and blessed, with reliance on Allah and no shirk.",
        ["Allowed ruqyah is in understood words, from the Qur'an or authentic du'a.", "Amulets, cutting and spells by sorcerers are forbidden; visiting a fortune-teller voids forty days of prayer.", "Seek medical treatment too: Allah sent a cure for every disease."],
        ["Sahih Muslim 2200", "Sahih Muslim 2230", "Sahih al-Bukhari 5678"]),
    ],
    path: [{ level: "All levels", books: ["Hisn al-Muslim (Fortress of the Muslim), al-Qahtani", "Al-Adhkar, an-Nawawi", "Al-Kalim at-Tayyib, Ibn Taymiyyah"] }],
  },
  {
    id: "arabic", title: "Arabic language", ar: "اللغة العربية", ic: "book", tone: "violet", shelf: "arabic",
    blurb: "The language of the Qur'an: letters, words (sarf) and sentences (nahw).",
    entries: [
      E("arabic-why", "Why learn Arabic", "أهمية العربية", "Understanding the Qur'an and Sunnah directly depends on Arabic. 'Umar said: learn Arabic, for it is part of your religion.",
        ["Many Qur'anic words are repeated: learning about 300 roots covers most of the text.", "Start with the Qur'anic vocabulary of al-Fatihah and the short surahs."]),
      E("nahw", "Nahw: the grammar of sentences", "النحو", "Arabic words are nouns (ism), verbs (fi'l) or particles (harf). Endings change with their role: raf' (subject), nasb (object), jarr (after prepositions), jazm (some verbs).",
        ["The nominal sentence: mubtada' and khabar (Allahu ahad).", "The verbal sentence: verb, subject and object.", "Al-Ajurrumiyyah is the classic first book, taught across Nigeria's Islamiyya schools."]),
      E("sarf", "Sarf: the forms of words", "الصرف", "Most words come from three-letter roots placed into patterns (awzan): k-t-b gives kataba (he wrote), kitab (book), maktab (office), katib (writer).",
        ["Verb forms I-X each add a meaning (causing, intensity, seeking…).", "Learning patterns unlocks thousands of words."]),
      E("balaghah", "Balaghah: eloquence", "البلاغة", "The science of beauty in speech, in three parts: 'ilm al-ma'ani (meanings), al-bayan (imagery) and al-badi' (embellishment). It shows the Qur'an's inimitable eloquence."),
    ],
    path: [
      { level: "Beginner", books: ["Al-Qa'idah an-Nuraniyyah", "Durus al-Lughah al-'Arabiyyah (the Madinah books), V. 'Abdur-Rahim", "Al-Ajurrumiyyah"] },
      { level: "Intermediate", books: ["Qatr an-Nada, Ibn Hisham", "Mulhat al-I'rab, al-Hariri", "Shadha al-'Arf (sarf)"] },
      { level: "Advanced", books: ["Alfiyyat Ibn Malik with Ibn 'Aqil's commentary", "Al-Balaghah al-Wadihah"] },
    ],
  },
  {
    id: "calendar", title: "The Islamic year", ar: "التقويم الهجري والمناسبات", ic: "calendar", tone: "teal", shelf: "today",
    blurb: "The Hijri months, the sacred months, Ramadan, the Eids and the days of special merit.",
    entries: [
      E("hijri", "The Hijri calendar", "التقويم الهجري", "A lunar calendar of twelve months, counted from the Hijrah. Each month begins with the sighting of the new crescent.",
        ["Muharram, Safar, Rabi' al-Awwal, Rabi' ath-Thani, Jumada al-Ula, Jumada al-Akhirah, Rajab, Sha'ban, Ramadan, Shawwal, Dhul-Qa'dah, Dhul-Hijjah.", "The four sacred months: Dhul-Qa'dah, Dhul-Hijjah, Muharram and Rajab.", "In Nigeria the Sultan of Sokoto announces the sighting for Ramadan and the Eids."],
        ["Qur'an 9:36", "Qur'an 2:189"]),
      E("special-days", "Days of special merit", "الأيام الفاضلة", "Some days and nights carry extra reward.",
        ["The first ten days of Dhul-Hijjah: the best days of the year; fast 'Arafah (expiates two years).", "'Ashura (10 Muharram) with the 9th: expiates the past year.", "The last ten nights of Ramadan and Laylat al-Qadr, better than a thousand months.", "Friday: ghusl, Surat al-Kahf, many blessings on the Prophet ﷺ, and the hour of answer.", "Eid al-Fitr and Eid al-Adha: the two festivals; fasting on them is forbidden."],
        ["Sahih al-Bukhari 969", "Sahih Muslim 1162", "Qur'an 97:3"]),
    ],
    path: [{ level: "All levels", books: ["Lata'if al-Ma'arif, Ibn Rajab (the seasons of the year)"] }],
  },
  {
    id: "contemporary", title: "Islam and today's world", ar: "قضايا معاصرة", ic: "globe", tone: "teal", shelf: "today",
    blurb: "Medicine, technology, money, mental health, citizenship and the questions of our time, answered from the principles.",
    entries: [
      E("medical", "Medicine and bioethics", "القضايا الطبية", "Treatment is encouraged; necessity allows what is otherwise forbidden, measured by need.",
        ["Blood donation and organ donation from the living (without great harm) are allowed by most fiqh councils; donation after death is debated.", "IVF is allowed only between a married couple, with their own egg and sperm, during the marriage.", "Vaccination is allowed and often recommended to protect life.", "Ending a pregnancy after ensoulment (120 days) is forbidden except to save the mother's life."],
        ["Qur'an 5:32", "Sunan Abi Dawud 3855", "Resolutions of the International Islamic Fiqh Academy"]),
      E("digital", "Phones, the internet and social media", "التقنية ووسائل التواصل", "Technology takes the ruling of its use. Guard the eyes, the tongue and time.",
        ["Verify news before sharing: \"it is enough of a lie to pass on everything one hears.\"", "Online gambling, betting apps and loans with interest are haram.", "Cryptocurrencies: scholars differ; speculation and gharar make many dealings doubtful."],
        ["Qur'an 49:6", "Sahih Muslim 5", "Qur'an 17:36"]),
      E("mental-health", "Mental health", "الصحة النفسية", "Sadness, anxiety and depression are trials, not a sign of weak faith. Seeking treatment is part of taking the means.",
        ["The Prophet ﷺ sought refuge from worry and grief.", "Du'a, prayer and the Qur'an comfort the heart, alongside proper care.", "Suicide is forbidden; anyone thinking of it should speak to someone today."],
        ["Sahih al-Bukhari 6369", "Qur'an 13:28", "Qur'an 4:29"]),
      E("citizenship", "Living as a citizen and neighbour", "المواطنة والتعايش", "Muslims keep their covenants, obey just laws, deal justly with people of other faiths and work for the good of their land.",
        ["\"Allah does not forbid you from being kind and just to those who have not fought you.\"", "Protect life and property of all; harming a non-Muslim under covenant is a great sin.", "Corruption and violence in the name of religion are condemned by the scholars."],
        ["Qur'an 60:8", "Sahih al-Bukhari 3166", "Qur'an 5:8"]),
      E("environment", "The environment", "البيئة", "People are trustees (khulafa') on the earth: no waste, no corruption, care for animals and plants.",
        ["Do not waste water, even at a flowing river.", "Planting a tree is charity while anything eats from it.", "Allah does not love corruption on the earth."],
        ["Qur'an 7:31", "Sunan Ibn Majah 425", "Sahih al-Bukhari 2320"]),
    ],
    path: [{ level: "All levels", books: ["Resolutions of the International Islamic Fiqh Academy (Jeddah)", "Fatawa of the major councils on contemporary issues"] }],
  },
  {
    id: "dawah", title: "Da'wah and comparative religion", ar: "الدعوة ومقارنة الأديان", ic: "share", tone: "teal", shelf: "today",
    blurb: "Sharing Islam with wisdom, and answering common questions about it.",
    entries: [
      E("dawah-method", "The method of da'wah", "منهج الدعوة", "Call to the way of your Lord with wisdom and good advice, and argue in the best way.",
        ["Start with tawhid, as the prophets did.", "Be gentle: Musa was told to speak softly even to Fir'awn.", "Your character is the first da'wah.", "There is no compulsion in religion."],
        ["Qur'an 16:125", "Qur'an 20:44", "Qur'an 2:256"]),
      E("christianity", "Islam and Christianity", "الإسلام والنصرانية", "Muslims love and believe in 'Isa (Jesus) and his mother Maryam, but not that he is God or the son of God, nor that he was crucified.",
        ["Common ground: one God, the prophets, moral teachings (3:64).", "Surah Maryam tells his miraculous birth.", "Speak with respect and knowledge, especially in Nigeria's mixed communities."],
        ["Qur'an 3:64", "Qur'an 4:157-158", "Qur'an 19:16-36"]),
      E("common-questions", "Common questions answered", "شبهات وردود", "Questions about women, jihad, slavery, the Sunnah and science deserve calm, informed answers from scholars.",
        ["Women: equal in reward and dignity, with complementary roles; the first convert was a woman.", "Jihad: striving, including lawful defence under legitimate authority; killing innocents is forbidden.", "Ask Simrah or a scholar, and read the sources rather than social-media summaries."],
        ["Qur'an 33:35", "Qur'an 5:32", "Qur'an 4:124"]),
    ],
    path: [{ level: "All levels", books: ["Al-Jawab as-Sahih, Ibn Taymiyyah (advanced)", "The Choice, Ahmed Deedat", "Towards Understanding Islam, Mawdudi"] }],
  },
];

/** The words a learner meets everywhere. */
export const GLOSSARY = [
  ["Ahl al-Kitab", "أهل الكتاب", "The People of the Book: Jews and Christians."], ["'Amal", "عمل", "Deeds."], ["'Aqiqah", "عقيقة", "The sacrifice for a newborn on the seventh day."],
  ["'Awrah", "عورة", "The parts of the body that must be covered."], ["Bid'ah", "بدعة", "An innovation in religion with no basis in the Qur'an and Sunnah."],
  ["Da'if", "ضعيف", "A weak hadith."], ["Da'wah", "دعوة", "Inviting to Islam."], ["Dhikr", "ذكر", "Remembrance of Allah."], ["Du'a", "دعاء", "Supplication, calling on Allah."],
  ["Fard 'ayn", "فرض عين", "An obligation on every individual."], ["Fard kifayah", "فرض كفاية", "A communal obligation: if some do it, the rest are free."],
  ["Fatwa", "فتوى", "A scholar's answer to a question of law."], ["Fiqh", "فقه", "Understanding of the practical rulings of the Shari'ah."],
  ["Fitrah", "فطرة", "The natural disposition every person is born upon."], ["Ghusl", "غسل", "The full ritual bath."], ["Hadith", "حديث", "A report of the Prophet's ﷺ words, deeds or approvals."],
  ["Hafiz", "حافظ", "One who has memorised the whole Qur'an."], ["Halal", "حلال", "Permitted."], ["Haram", "حرام", "Forbidden."], ["Hijab", "حجاب", "Covering; a woman's modest dress."],
  ["Hijrah", "هجرة", "Migration; the Prophet's ﷺ migration to Madinah in 622 CE."], ["Ihram", "إحرام", "The sacred state for Hajj and 'Umrah."],
  ["Ijazah", "إجازة", "A teacher's licence to teach or narrate a text."], ["Ijma'", "إجماع", "Consensus of the scholars."], ["Ijtihad", "اجتهاد", "A qualified scholar's effort to reach a ruling."],
  ["Ikhlas", "إخلاص", "Sincerity for Allah alone."], ["Imam", "إمام", "One who leads the prayer, or a great scholar."], ["Iman", "إيمان", "Faith."],
  ["Isnad", "إسناد", "The chain of narrators of a hadith."], ["I'tikaf", "اعتكاف", "Staying in the mosque for worship."], ["Jahiliyyah", "جاهلية", "The age of ignorance before Islam."],
  ["Janabah", "جنابة", "Major impurity that requires ghusl."], ["Jihad", "جهاد", "Striving in the way of Allah."], ["Jinn", "جن", "Beings created from smokeless fire, accountable like humans."],
  ["Khutbah", "خطبة", "The sermon, as at Jumu'ah and the Eids."], ["Madhhab", "مذهب", "A school of law."], ["Mahr", "مهر", "The bride's marriage gift."], ["Mahram", "محرم", "A close relative one can never marry."],
  ["Makruh", "مكروه", "Disliked."], ["Masjid", "مسجد", "Mosque, place of prostration."], ["Mubah", "مباح", "Permitted, neutral."], ["Muhaddith", "محدث", "A scholar of hadith."],
  ["Mujtahid", "مجتهد", "A scholar qualified for ijtihad."], ["Mushaf", "مصحف", "A written copy of the Qur'an."], ["Mustahabb", "مستحب", "Recommended."],
  ["Nafl", "نفل", "Voluntary worship."], ["Nisab", "نصاب", "The minimum wealth on which zakat is due."], ["Niyyah", "نية", "Intention."],
  ["Qadar", "قدر", "The divine decree."], ["Qiblah", "قبلة", "The direction of the Ka'bah in prayer."], ["Qiyas", "قياس", "Analogy."], ["Raka'ah", "ركعة", "A unit of prayer."],
  ["Riba", "ربا", "Usury, interest."], ["Sadaqah", "صدقة", "Voluntary charity."], ["Sahih", "صحيح", "Authentic (of a hadith)."], ["Seerah", "سيرة", "The life of the Prophet ﷺ."],
  ["Shari'ah", "شريعة", "The law revealed by Allah."], ["Shirk", "شرك", "Associating partners with Allah."], ["Sunnah", "سنة", "The way of the Prophet ﷺ; also, a recommended act."],
  ["Surah", "سورة", "A chapter of the Qur'an."], ["Tafsir", "تفسير", "Explanation of the Qur'an."], ["Tajweed", "تجويد", "The rules of reciting the Qur'an."],
  ["Taqwa", "تقوى", "God-consciousness, guarding oneself from Allah's displeasure."], ["Tawakkul", "توكل", "Reliance on Allah."], ["Tawbah", "توبة", "Repentance."],
  ["Tawhid", "توحيد", "The oneness of Allah."], ["Ummah", "أمة", "The worldwide Muslim community."], ["Wajib", "واجب", "Obligatory."], ["Wali", "ولي", "A guardian (in marriage); a friend of Allah."],
  ["Wudu", "وضوء", "Ablution before prayer."], ["Zakat", "زكاة", "The obligatory annual alms."], ["Zuhd", "زهد", "Detachment from this world."],
];

export const scienceById = (id) => SCIENCES.find((s) => s.id === id) || null;
/** Every entry with its science, for lists and search. */
export const ALL_ENTRIES = SCIENCES.flatMap((s) => s.entries.map((e) => ({ ...e, science: s.id, scienceTitle: s.title })));
export const entryById = (id) => ALL_ENTRIES.find((e) => e.id === id) || null;
export const ENCYCLOPEDIA_STATS = { sciences: SCIENCES.length, entries: ALL_ENTRIES.length, books: SCIENCES.reduce((k, s) => k + s.path.reduce((j, p) => j + p.books.length, 0), 0), terms: GLOSSARY.length };

const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[’'`ʿʾ-]/g, "").replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
const STOP = new Set(["the", "and", "what", "is", "are", "of", "in", "a", "an", "to", "how", "do", "does", "i", "me", "about", "tell", "explain", "islam", "islamic", "on", "for", "with", "my", "we", "our", "can", "you", "please", "meaning", "mean"]);
const tokens = (s) => norm(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w));
const wordsOf = (s) => new Set(norm(s).split(" "));
// Words that are themselves Islamic terms (entry ids and glossary terms): a title match on one of these is enough.
let TERMS = null;
const termWords = () => TERMS || (TERMS = new Set([...ALL_ENTRIES.flatMap((e) => e.id.split("-")), ...GLOSSARY.flatMap(([t]) => norm(t).split(" "))].filter((w) => w.length > 2)));
const ISLAMIC = /\b(islam\w*|muslims?|allah|quran|qur'?an|prophet|sunnah|hadith|halal|haram|deen|din|fiqh|shari'?a\w*|imam|sheikh|scholars?|madhhab|maliki|hanafi|shafi'?i|hanbali|ramadan|eid|hajj|umrah|mosque|masjid|salah|salat|sahab\w*|caliph\w*|sokoto|dan fodio)\b/i;
const has = (set, w) => set.has(w) || (w.length >= 5 && [...set].some((x) => x.startsWith(w) || (x.length >= 5 && w.startsWith(x))));
/** Search entries and the glossary: [{ kind: "entry"|"term", score, ... }], best first. Pure, works offline. */
export function searchEncyclopedia(q, limit = 12) {
  const qt = tokens(q); if (!qt.length) return [];
  const out = [];
  for (const e of ALL_ENTRIES) {
    const title = wordsOf(`${e.t} ${e.ar} ${e.id.replace(/-/g, " ")}`), body = wordsOf(`${e.s} ${e.p.join(" ")} ${e.scienceTitle}`);
    let score = 0, inTitle = 0, found = 0, rare = 0;
    let term = 0;
    for (const w of qt) { if (has(title, w)) { score += 3; inTitle++; found++; if (has(termWords(), w)) term++; } else if (has(body, w)) { score += 1; found++; if (w.length >= 6) rare++; } }
    if (score) out.push({ kind: "entry", score: score / qt.length, inTitle, term, all: found === qt.length, rare, entry: e });
  }
  for (const [term, ar, def] of GLOSSARY) {
    const t = norm(term); let score = 0;
    for (const w of qt) { if (t === w || t.split(" ").includes(w)) score += 3.5; else if (has(wordsOf(def), w)) score += 0.5; }
    if (score) out.push({ kind: "term", score: score / qt.length, inTitle: score >= 3.5 ? 1 : 0, all: false, rare: 0, term, ar, def });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Markdown for one entry (the reader page, the chat and PDF export all use it). */
export function entryMarkdown(e) {
  return [`**${e.t}** (${e.ar})`, e.s, e.p.length ? e.p.map((x) => `- ${x}`).join("\n") : "", e.e.length ? `*Evidence:* ${e.e.join("; ")}` : ""].filter(Boolean).join("\n\n");
}

const ASKING = /^(what|who|when|why|how|explain|define|meaning|tell me|is it|are|can|do|does)\b|\?$/i;
/** v2.65 an Islamic question answered from the encyclopedia, with no AI (offline too), or null. */
export function deenLocalAnswer(text) {
  const t = String(text || "").trim();
  if (t.length < 4 || t.length > 160 || !ASKING.test(t)) return null;
  const hits = searchEncyclopedia(t, 6);
  // A strong entry (its title names the subject, or every word is found and one is a rare word) beats a glossary line.
  const asksIslam = ISLAMIC.test(t);
  const good = (x) => x.kind === "entry" && ((x.inTitle && x.score >= 1.5 && (x.term || asksIslam)) || (x.all && x.rare && x.score >= 1));
  const top = hits.find(good) || (hits[0]?.kind === "term" && hits[0].score >= 3 ? hits[0] : null);
  if (!top) return null;
  if (top.kind === "term") return { md: `**${top.term}** (${top.ar}): ${top.def}\n\n*From the Islamic Encyclopedia in Simrah.*`, followups: [`Explain ${top.term} in detail`] };
  const e = top.entry;
  return { md: `${entryMarkdown(e)}\n\n*From the Islamic Encyclopedia in Simrah (${e.scienceTitle}). For a ruling on your own situation, ask a trusted scholar.*`, path: `/deen/library/learn/${e.science}/${e.id}`, followups: hits.filter((x) => x.kind === "entry" && x.entry.id !== e.id).slice(0, 2).map((x) => `Tell me about ${x.entry.t.replace(/^The /, "the ")}`) };
}
