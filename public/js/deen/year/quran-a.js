// The Qur'an track, part one: living with the Qur'an, and tajweed from the makharij to stopping, with Warsh and Hafs.
import { L } from "./kit.js";

const part = (name, lessons) => lessons.map((l) => ({ ...l, part: name }));

export const LIVING = part("Living with the Qur'an", [
  L("quran-virtues", "The Qur'an's rank", [
    ["The best of you", "“The best of you are those who learn the Qur'an and teach it” (Sahih al-Bukhari 5027)."],
    ["Ten for each letter", "Whoever reads a letter of the Book of Allah gets a good deed, and each good deed is multiplied by ten. Alif-Lam-Mim is not one letter, but three (Jami' at-Tirmidhi 2910)."],
    ["A double reward", "“The one skilled in the Qur'an is with the noble, righteous scribes; the one who stumbles over it and finds it hard has two rewards” (Sahih Muslim 798)."],
    ["Intercessor", "“Read the Qur'an, for it will come on the Day of Judgment as an intercessor for its companions” (Sahih Muslim 804)."],
  ], [
    ["The best of you are those who…", "Learn the Qur'an and teach it", ["Are richest", "Have most followers", "Never ask questions"], "Sahih al-Bukhari 5027."],
    ["Someone who struggles to read the Qur'an gets…", "Two rewards", ["No reward", "Half a reward", "A sin"], "Sahih Muslim 798."],
    ["Alif-Lam-Mim counts as…", "Three letters, thirty good deeds", ["One letter", "Nothing", "A whole surah"], "Jami' at-Tirmidhi 2910."],
  ], ["Sahih al-Bukhari 5027", "Jami' at-Tirmidhi 2910", "Sahih Muslim 798", "Sahih Muslim 804"]),

  L("quran-adab", "Manners with the Qur'an", [
    ["Purity", "In the Maliki school, touching the mushaf needs wudu. Reciting from memory without wudu is fine, and a woman in her period may recite from memory."],
    ["Seek refuge", "“When you recite the Qur'an, seek refuge in Allah from Satan the outcast” (an-Nahl 16:98): A'udhu billahi minash-shaytanir-rajim, then Bismillah."],
    ["Slowly", "“Recite the Qur'an in measured, clear recitation (tartil)” (al-Muzzammil 73:4). Speed is not the goal."],
    ["Reflect", "“A blessed Book We sent down to you, so that they reflect on its verses” (Sad 38:29). Read the meaning in Hausa or English too."],
  ], [
    ["In the Maliki school, touching the mushaf requires…", "Wudu", ["Nothing", "Ghusl every time", "A teacher present"], "Reciting from memory doesn't."],
    ["Before reciting we say…", "A'udhu billahi minash-shaytanir-rajim", ["Ameen", "Allahu akbar", "Nothing"], "An-Nahl 16:98."],
    ["Tartil means…", "Measured, clear recitation", ["Fast reading", "Silent reading", "Singing with music"], "Al-Muzzammil 73:4."],
  ], ["an-Nahl 16:98", "al-Muzzammil 73:4", "Sad 38:29"]),

  L("quran-memorise", "Memorising and keeping it", [
    ["Recite and rise", "It will be said to the companion of the Qur'an: “Recite and rise, as you used to recite in the world; your rank is at the last verse you recite” (Jami' at-Tirmidhi 2914)."],
    ["It escapes", "“Keep refreshing the Qur'an: it escapes faster than camels from their ropes” (Sahih al-Bukhari 5033)."],
    ["A method", "Small portions daily, repeat each verse many times, recite new verses in your prayers, and revise old ones every week."],
    ["With a teacher", "Recite to a teacher who can correct you. Listening to a good reciter helps your ear."],
  ], [
    ["The Qur'an escapes from memory faster than…", "Camels from their ropes", ["Birds", "Water", "Nothing"], "Sahih al-Bukhari 5033."],
    ["A good way to keep what you memorise is to…", "Recite it in your prayers", ["Never revise", "Read once a year", "Only listen"], "Revise weekly."],
    ["In Paradise the companion of the Qur'an is told to…", "Recite and rise", ["Sleep", "Wait", "Stop"], "Jami' at-Tirmidhi 2914."],
  ], ["Jami' at-Tirmidhi 2914", "Sahih al-Bukhari 5033"]),

  L("quran-tafsir-how", "How tafsir works", [
    ["The order", "The Qur'an is explained first by the Qur'an, then by the sunnah, then by the Companions, then by the Arabic language as the early scholars understood it."],
    ["Trusted books", "At-Tabari, Ibn Kathir, al-Qurtubi (a great Maliki scholar) and Tafsir al-Jalalayn are widely trusted."],
    ["Our tradition", "Tafsir sessions in Hausa during Ramadan are a long tradition in northern Nigeria, and Shaykh Abubakar Gumi's Hausa translation of the meanings is widely read."],
    ["Careful", "Never explain the Qur'an by personal opinion without knowledge. Use trusted translations and ask scholars."],
  ], [
    ["The first source for explaining the Qur'an is…", "The Qur'an itself", ["Dreams", "Personal opinion", "Social media"], "Then the sunnah."],
    ["Al-Qurtubi was a scholar of the…", "Maliki school", ["Hanafi school", "No school", "Greek school"], "His tafsir is widely trusted."],
    ["Explaining the Qur'an by opinion without knowledge is…", "Forbidden", ["Encouraged", "Fine", "Sunnah"], "Ask scholars."],
  ]),
]);

export const TAJWEED = part("Tajweed", [
  L("tajweed-intro", "What tajweed is", [
    ["Meaning", "Tajweed means giving every letter its right: its correct place of articulation, its qualities, and the rules between letters."],
    ["Its ruling", "Avoiding clear mistakes that change the meaning or a letter is obligatory. Perfecting the finer rules is the excellence of recitation."],
    ["Received, not invented", "The Qur'an was received from the Prophet ﷺ by listening, and taught the same way. Learn from a teacher with a chain (ijazah) if you can."],
    ["Start where you are", "Even if your reading is weak, start today: every letter you improve is rewarded."],
  ], [
    ["Tajweed means…", "Giving every letter its right", ["Reading fast", "Singing", "Translating"], "Place, qualities and rules."],
    ["A mistake that changes a letter or meaning is…", "Obligatory to avoid", ["Fine", "Recommended", "Unimportant"], "A clear mistake."],
    ["The best way to learn tajweed is…", "From a teacher, by listening and reciting", ["From guessing", "From reading only", "Never"], "It was received that way."],
  ], ["al-Muzzammil 73:4"]),

  L("tajweed-makharij", "The five areas of articulation", [
    ["Al-jawf", "The empty space of the mouth and throat: the long vowels, alif, waw and ya' of madd."],
    ["Al-halq", "The throat: six letters, from deep to near: ء and ه, ع and ح, غ and خ."],
    ["Al-lisan", "The tongue: most letters, from its back (ق, ك) to its tip (ت, د, ط, ل, ن, ر and others)."],
    ["Lips and nose", "Ash-shafatan, the lips: ف, ب, م, و. Al-khayshum, the nose: the ghunnah, the nasal sound of ن and م."],
  ], [
    ["The ghunnah comes from…", "The nose", ["The throat", "The lips", "The chest"], "Al-khayshum."],
    ["Which letters are from the lips?", "ف ب م و", ["ق ك", "ع ح", "ء ه"], "Ash-shafatan."],
    ["The long vowels come from…", "The empty space of the mouth (al-jawf)", ["The nose", "The teeth", "The lips"], "Alif, waw and ya' of madd."],
  ]),

  L("tajweed-throat", "The throat letters", [
    ["Deepest", "ء (hamzah) and ه (ha') from the deepest part of the throat."],
    ["Middle", "ع ('ayn) and ح (ha') from the middle. Don't turn ح into ه: “al-hamdu” must be a clear ح."],
    ["Nearest", "غ (ghayn) and خ (kha') from the top of the throat, near the mouth."],
    ["Practise", "Say each one with a sukun after a hamzah: أَعْ، أَحْ، أَغْ، أَخْ. Listen to how each one sits in the throat."],
  ], [
    ["Which pair comes from the middle of the throat?", "ع and ح", ["ء and ه", "غ and خ", "ق and ك"], "Wasat al-halq."],
    ["Turning the ح in al-hamdu into ه is…", "A clear mistake", ["Fine", "Better", "Warsh"], "It changes the letter."],
    ["How many throat letters are there?", "Six", ["Three", "Ten", "Two"], "ء ه ع ح غ خ."],
  ]),

  L("tajweed-tongue", "Tongue and lip letters", [
    ["Back of the tongue", "ق from the far back touching the soft palate; ك a little further forward."],
    ["Middle and sides", "ج ش ي from the middle of the tongue. ض from the side of the tongue against the upper molars: it is unique to Arabic."],
    ["The tip", "ل ن ر near the tip; ط د ت with the tip on the root of the upper teeth; ص س ز with the tip near the lower teeth; ظ ذ ث with the tip between the teeth."],
    ["Common slips", "Keep ث from becoming س, ذ from becoming ز, and ظ from becoming ز. These change meanings."],
  ], [
    ["The letter ض comes from…", "The side of the tongue against the molars", ["The lips", "The nose", "The throat"], "Unique to Arabic."],
    ["ظ ذ ث are said with the tongue tip…", "Between the teeth", ["Behind the throat", "On the lips", "Not used"], "Show the tip slightly."],
    ["Saying ذ as ز is…", "A mistake to avoid", ["Correct", "Sunnah", "Warsh"], "It changes the letter."],
  ]),

  L("tajweed-heavy-light", "Heavy and light letters", [
    ["Always heavy", "Seven letters are always heavy (tafkhim): خ ص ض غ ط ق ظ, gathered in “khuṣṣa ḍaghṭin qiẓ”."],
    ["Always light", "Most other letters are light (tarqiq): don't make س sound like ص or ت like ط."],
    ["The lam of Allah", "Heavy after a fathah or dammah (Allahu, rasulullah), light after a kasrah (bismillah)."],
    ["Alif follows", "An alif after a heavy letter is heavy (qala, ta'ala), and after a light letter it's light (kana)."],
  ], [
    ["Which letter is always heavy?", "ق", ["س", "ت", "ك"], "Khuṣṣa ḍaghṭin qiẓ."],
    ["The lam in “bismillah” is…", "Light", ["Heavy", "Silent", "Doubled"], "After a kasrah."],
    ["The lam in “qalallahu” is…", "Heavy", ["Light", "Silent", "Changed to ra'"], "After a fathah."],
  ]),

  L("tajweed-qalqalah", "Qalqalah: the echo", [
    ["Five letters", "ق ط ب ج د, gathered in “quṭbu jad”."],
    ["When", "When one of them has a sukun, it is said with a slight bounce, so it doesn't disappear: “yaqṭa'un”, “aḥad”."],
    ["Stronger at a stop", "The echo is clearest when you stop on the letter at the end of a verse: “al-falaq”, “aḥad”."],
    ["Not a vowel", "Don't turn the echo into an extra vowel. It's a bounce, not “aḥada”."],
  ], [
    ["The qalqalah letters are…", "ق ط ب ج د", ["س ص ز", "ء ه ع", "م ن و"], "Quṭbu jad."],
    ["Qalqalah happens when the letter has…", "A sukun", ["A fathah", "A kasrah", "A shaddah only"], "Or when stopping."],
    ["The qalqalah is strongest when…", "Stopping at the end of a verse", ["In the middle of a word", "Never", "With a fathah"], "Al-falaq, aḥad."],
  ]),

  L("tajweed-nun-izhar", "Nun sakinah and tanwin: izhar", [
    ["Four rules", "A nun with sukun (نْ) or tanwin is read in one of four ways depending on the next letter: izhar, idgham, iqlab or ikhfa'."],
    ["Izhar", "Before the six throat letters ء ه ع ح غ خ, the nun is pronounced clearly, with no ghunnah."],
    ["Examples", "“min ḥaythu”, “man āmana”, “'alīmun ḥakīm”."],
    ["Why", "The throat letters are far from the nun's place, so the nun stays clear."],
  ], [
    ["Izhar happens before…", "The six throat letters", ["The lip letters", "ب only", "Any letter"], "ء ه ع ح غ خ."],
    ["In izhar the nun is…", "Pronounced clearly", ["Hidden", "Changed to mim", "Dropped"], "No ghunnah."],
    ["“Min ḥaythu” is an example of…", "Izhar", ["Iqlab", "Ikhfa'", "Idgham"], "ح is a throat letter."],
  ]),

  L("tajweed-idgham", "Idgham: merging", [
    ["Six letters", "Before ي ر م ل و ن (“yarmalun”), the nun sakinah or tanwin merges into the next letter."],
    ["With ghunnah", "Into ي ن م و (“yanmu”), it merges with a nasal sound: “man ya'mal”, “min walī”."],
    ["Without ghunnah", "Into ل and ر, it merges fully with no ghunnah: “min rabbihim”, “hudan lil-muttaqin”."],
    ["Exception", "Inside one word there is no idgham: dunyā, bunyān, qinwān, ṣinwān keep the nun clear."],
  ], [
    ["Idgham without ghunnah happens before…", "ل and ر", ["ي and و", "م and ن", "ب"], "Full merging."],
    ["“Min rabbihim” is read…", "With the nun merged into the ra', no ghunnah", ["With a clear nun", "With mim", "With qalqalah"], "Idgham without ghunnah."],
    ["“Dunyā” has no idgham because…", "The nun and ya' are in one word", ["It's a name", "It's Warsh", "It's at the end"], "The exception."],
  ]),

  L("tajweed-iqlab-ikhfa", "Iqlab and ikhfa'", [
    ["Iqlab", "Before ب, the nun sakinah or tanwin turns into a hidden mim with ghunnah: “min ba'di” sounds like “mim ba'di”. Mushafs show a small mim."],
    ["Ikhfa'", "Before the remaining fifteen letters, the nun is hidden between clear and merged, with a ghunnah of two counts: “min qabli”, “anta”, “kuntum”."],
    ["The fifteen", "ت ث ج د ذ ز س ش ص ض ط ظ ف ق ك."],
    ["Shape the mouth", "In ikhfa', prepare your tongue for the next letter while the ghunnah sounds."],
  ], [
    ["Iqlab happens before…", "ب", ["ق", "ل", "ء"], "The nun becomes a hidden mim."],
    ["“Kuntum” has…", "Ikhfa'", ["Izhar", "Iqlab", "Idgham"], "ت is an ikhfa' letter."],
    ["How long is the ghunnah in ikhfa'?", "Two counts", ["Six counts", "None", "Ten counts"], "Hidden with a nasal sound."],
  ]),

  L("tajweed-mim", "Mim sakinah", [
    ["Ikhfa' shafawi", "Before ب, the mim sakinah is hidden with ghunnah: “tarmīhim bi-ḥijāratin”."],
    ["Idgham", "Before another م, it merges with ghunnah: “lakum mā”."],
    ["Izhar shafawi", "Before every other letter, the mim is clear: “lahum fīhā”, “'alaykum wa”."],
    ["Careful with و and ف", "Before و and ف, take extra care to keep the mim clear, as they come from the same lips."],
  ], [
    ["Mim sakinah before ب is…", "Hidden with ghunnah", ["Clear", "Dropped", "Changed to nun"], "Ikhfa' shafawi."],
    ["Mim sakinah before another م is…", "Merged with ghunnah", ["Clear", "Silent", "Bounced"], "Idgham."],
    ["“'Alaykum wa” needs…", "A clear mim", ["A hidden mim", "No mim", "Qalqalah"], "Izhar shafawi."],
  ]),

  L("tajweed-ghunnah", "Ghunnah on doubled nun and mim", [
    ["Always", "A nun or mim with shaddah (نّ مّ) always carries a ghunnah of two counts: “inna”, “thumma”, “ammā”."],
    ["Measure", "One count is about the time to fold or unfold a finger at a normal pace."],
    ["In al-Fatihah?", "Listen for it in “an-nās”, “inna”, and “min sharri l-waswāsi l-khannās”."],
    ["Don't overdo", "Keep it two counts, steady, without stretching or wobbling the sound."],
  ], [
    ["A nun with shaddah has…", "Ghunnah of two counts", ["No ghunnah", "Six counts", "Qalqalah"], "Always."],
    ["“Thumma” has ghunnah because of…", "The doubled mim", ["The tha'", "The fathah", "Nothing"], "مّ."],
    ["One count is about…", "Folding a finger", ["One minute", "A breath", "Ten seconds"], "A steady pace."],
  ]),

  L("tajweed-madd-1", "Madd: natural lengthening", [
    ["The three letters", "Alif after a fathah, waw sakinah after a dammah, ya' sakinah after a kasrah: “qāla”, “yaqūlu”, “qīla”."],
    ["Two counts", "The natural madd (madd tabi'i) is always two counts, no more, no less."],
    ["Don't cut it", "Reading “qala” short instead of “qāla” changes the word. Give every madd its two counts."],
    ["Small marks", "Small alifs, waws and ya's in the mushaf also show a natural madd: “hādhā”, “lahū”."],
  ], [
    ["How long is the natural madd?", "Two counts", ["Six counts", "One count", "Ten counts"], "Madd tabi'i."],
    ["Which is a madd letter in “yaqūlu”?", "The waw after a dammah", ["The qaf", "The lam", "The ya' at the start"], "Waw sakinah after dammah."],
    ["Shortening a madd can…", "Change the word", ["Make it better", "Do nothing", "Add reward"], "Give it its right."],
  ]),

  L("tajweed-madd-2", "Madd before hamzah", [
    ["Connected (muttasil)", "A madd letter followed by a hamzah in the same word: “jā'a”, “as-samā'u”, “sū'”. It is lengthened by all reciters: four or five counts in Hafs, six in Warsh."],
    ["Separated (munfasil)", "A madd letter at the end of a word and a hamzah at the start of the next: “yā ayyuhā”, “innā a'ṭaynāka”. In Hafs, four or five counts (or two in one way); in Warsh, six."],
    ["Be consistent", "Choose one length and keep it the same through your recitation."],
    ["Mushaf sign", "A wavy line (~) over the madd letter marks the extra length."],
  ], [
    ["“Jā'a” has…", "A connected madd", ["A separated madd", "No madd", "Qalqalah"], "Madd and hamzah in one word."],
    ["In Warsh the connected madd is…", "Six counts", ["Two counts", "None", "One count"], "Longer than Hafs."],
    ["The wavy sign over a letter means…", "Extra lengthening", ["Stop", "Silent letter", "Qalqalah"], "Madd."],
  ]),

  L("tajweed-madd-3", "Necessary and stopping madd", [
    ["Lazim", "A madd letter followed by a fixed sukun or shaddah: “aḍ-ḍāllīn”, “al-ḥāqqah”. Six counts, for all reciters."],
    ["Opening letters", "Letters at the start of surahs like Alif-Lam-Mim: “Lām” and “Mīm” are six counts."],
    ["'Arid lis-sukun", "When you stop on a word with a madd before the last letter, you may lengthen two, four or six counts: “ar-raḥīm”, “nasta'īn”."],
    ["Lin", "A waw or ya' sakinah after a fathah, when stopping: “khawf”, “bayt”: two, four or six."],
  ], [
    ["“Aḍ-ḍāllīn” in al-Fatihah has a madd of…", "Six counts", ["Two counts", "None", "Four counts only"], "Madd lazim."],
    ["Stopping on “ar-raḥīm”, the madd can be…", "Two, four or six counts", ["Only one count", "Forbidden", "Ten counts"], "'Arid lis-sukun."],
    ["In Alif-Lam-Mim, “Mīm” is…", "Six counts", ["Two counts", "Silent", "Skipped"], "Opening letters."],
  ]),

  L("tajweed-lam", "Al-: moon and sun letters", [
    ["Moon letters", "Before fourteen letters the lam of “al-” is pronounced: “al-qamar”, “al-ḥamd”. They're gathered in “ibghi ḥajjaka wa khaf 'aqīmah”."],
    ["Sun letters", "Before the other fourteen, the lam is silent and the next letter is doubled: “ash-shams”, “ar-raḥmān”, “an-nās”."],
    ["In the mushaf", "Moon letters: a sukun on the lam. Sun letters: no sukun on the lam, and a shaddah on the next letter."],
    ["Practise", "Read al-Fatihah and spot each one: al-ḥamdu (moon), ar-raḥmān (sun), al-'ālamīn (moon), aḍ-ḍāllīn (sun)."],
  ], [
    ["In “ash-shams” the lam is…", "Silent", ["Pronounced", "Doubled", "Changed to nun"], "A sun letter."],
    ["In “al-qamar” the lam is…", "Pronounced", ["Silent", "Merged", "Bounced"], "A moon letter."],
    ["“Ar-raḥmān” starts with a…", "Sun letter", ["Moon letter", "Throat letter", "Silent ra'"], "The ra' is doubled."],
  ]),

  L("tajweed-ra", "The letter ra'", [
    ["Heavy", "Ra' is heavy with a fathah or dammah: “rabbi”, “rusul”."],
    ["Light", "Ra' is light with a kasrah: “rijāl”, “rizq”."],
    ["With sukun", "After a kasrah it's light (“fir'awn”), unless a heavy letter follows it in the same word (“qirṭās”, “mirṣād”) or the kasrah is only for joining (“irji'ū”)."],
    ["Warsh", "Warsh makes the ra' light in more places, for example after a ya' sakinah or a kasrah: “khayran”, “baṣīran”. Follow your teacher's riwayah."],
  ], [
    ["The ra' in “rabbi” is…", "Heavy", ["Light", "Silent", "Doubled"], "With a fathah."],
    ["The ra' in “rizq” is…", "Light", ["Heavy", "Silent", "Bounced"], "With a kasrah."],
    ["The ra' in “qirṭās” is…", "Heavy", ["Light", "Silent", "Merged"], "A heavy letter follows."],
  ]),

  L("tajweed-waqf", "Stopping and starting", [
    ["The signs", "مـ: you must stop. لا: don't stop here. ج: stopping or continuing are both fine. صلى: continuing is better. قلى: stopping is better. ∴ ∴: stop at one of the two, not both."],
    ["Stopping on endings", "A word ending in tanwin with fathah: stop with an alif (“'alīman” → “'alīmā”). A ta' marbutah becomes ha' (“raḥmah”). Other vowels: stop with a sukun."],
    ["Bad stops", "Don't stop where the meaning becomes wrong, like “la ilaha” without “illallah”, or stopping on “do not approach the prayer” without the rest."],
    ["Breath", "If you run out of breath in a bad place, go back a little and continue from a good point."],
  ], [
    ["The sign لا means…", "Don't stop here", ["You must stop", "Stopping is better", "End of surah"], "It would harm the meaning."],
    ["Stopping on “raḥmatun”, you say…", "Raḥmah", ["Raḥmatun", "Raḥmatan", "Raḥmati"], "Ta' marbutah becomes ha'."],
    ["If you stop in a bad place, you should…", "Go back and continue from a good point", ["Carry on", "Start the surah again always", "Stop reading"], "Protect the meaning."],
  ]),

  L("tajweed-riwayah", "Warsh, Hafs and the readings", [
    ["Revealed in readings", "The Qur'an was revealed in several authentic modes of reading (Sahih al-Bukhari 4992), passed down by chains of reciters."],
    ["Warsh 'an Nafi'", "The reading of Imam Nafi' of Madinah, through his student Warsh, is the traditional reading in much of North and West Africa, including northern Nigeria."],
    ["Hafs 'an 'Asim", "The reading of 'Asim of Kufa, through Hafs, is the most widespread in the world today and in most printed mushafs."],
    ["All are Qur'an", "Differences are small, like madd lengths, some vowels and a few words, all authentic. Stick to one riwayah in a recitation and respect the others."],
  ], [
    ["The reading traditional in northern Nigeria is…", "Warsh 'an Nafi'", ["Hafs 'an 'Asim", "No reading", "A new reading"], "From Madinah."],
    ["Hafs 'an 'Asim is…", "The most widespread reading today", ["Not authentic", "Only for Hausa", "A translation"], "In most printed mushafs."],
    ["Differences between authentic readings are…", "Small and all part of the Qur'an", ["Errors", "Human changes", "Disagreements in belief"], "Sahih al-Bukhari 4992."],
  ], ["Sahih al-Bukhari 4992"]),

  L("tajweed-fatihah", "Reciting al-Fatihah correctly", [
    ["It must be right", "Al-Fatihah is recited in every rak'ah, so mistakes in it matter most."],
    ["Watch these", "Clear ح in “al-ḥamdu” and “ar-raḥīm”, a heavy ص in “ṣirāṭ”, a real ض in “aḍ-ḍāllīn”, and the doubled ي in “iyyāka”."],
    ["Don't drop the shaddah", "“Iyyāka” without the shaddah becomes a different word. Give every shaddah its weight."],
    ["Ameen", "Say Ameen after it, quietly or aloud, with the imam and the angels (Sahih al-Bukhari 780)."],
  ], [
    ["In “aḍ-ḍāllīn” you must pronounce…", "A real ض with six counts", ["A ز", "A د", "A short vowel"], "Madd lazim too."],
    ["“Iyyāka” needs…", "The shaddah on the ya'", ["No shaddah", "A long alif first", "Qalqalah"], "Without it the meaning changes."],
    ["Saying Ameen with the angels…", "Forgives past sins", ["Is forbidden", "Has no reward", "Breaks the prayer"], "Sahih al-Bukhari 780."],
  ], ["Sahih al-Bukhari 780"]),

  L("tajweed-practice", "A weekly practice plan", [
    ["Listen", "Pick one reciter in your riwayah and listen to the same short surah daily."],
    ["Record", "Record yourself reading it, then compare. Mark one mistake to fix this week."],
    ["Recite to someone", "Once a week recite to a teacher, a parent or a friend who reads well."],
    ["Read in prayer", "Use the surahs you're polishing in your sunnah and night prayers."],
  ], [
    ["A good way to find your mistakes is to…", "Record and compare", ["Never listen", "Read faster", "Skip hard words"], "One fix a week."],
    ["How often should you recite to someone?", "Once a week at least", ["Never", "Once a year", "Only at Eid"], "Correction matters."],
    ["Where can you use the surahs you practise?", "In your prayers", ["Nowhere", "Only in class", "Only at funerals"], "Sunnah and night prayers."],
  ]),
]);
