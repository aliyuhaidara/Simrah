// Month 4: Prayer, part one. Its place, times, the call, dress, and how to pray, in the Maliki school.
import { L } from "./kit.js";
import { B } from "./base.js";

export default {
  id: "m04", n: 4, title: "Prayer, part one", ar: "الصَّلَاة ١", ic: "mosque", tone: "gold",
  blurb: "Why we pray, the times, the adhan, dress, and the whole prayer step by step, with its pillars, sunnahs and mistakes.",
  lessons: [
    L("salah-importance", "The prayer: the pillar of the religion", [
      ["First to be asked about", "“The first deed a servant will be asked about on the Day of Judgement is the prayer. If it is sound, the rest of his deeds will be sound” (Sunan at-Tirmidhi 413)."],
      ["The line", "“Between a man and disbelief is abandoning the prayer” (Sahih Muslim 82). The Companions saw no deed whose abandonment was disbelief except prayer."],
      ["Given in the heavens", "The five prayers were given on the night of the Mi'raj, directly, without an angel in between, first as fifty and lightened to five with the reward of fifty (Sahih al-Bukhari 349)."],
      ["A river at your door", "Five prayers wash away sins like a person bathing in a river at his door five times a day (Sahih al-Bukhari 528)."],
    ], [
      ["The first deed asked about on the Day of Judgement is…", "The prayer", ["Zakat", "Hajj", "Your job"], "Sunan at-Tirmidhi 413."],
      ["The five prayers carry the reward of…", "Fifty prayers", ["Five", "Ten", "A hundred"], "Sahih al-Bukhari 349."],
      ["The Prophet ﷺ compared the five prayers to…", "Bathing in a river five times a day", ["A heavy load", "A tax", "A game"], "Sahih al-Bukhari 528."],
    ], ["al-'Ankabut 29:45", "Sahih Muslim 82", "Sunan at-Tirmidhi 413"]),

    L("salah-times", "The five times (Maliki)", [
      ["Fajr and Dhuhr", "Fajr: from true dawn until sunrise. Dhuhr: from when the sun passes its highest point until an object's shadow equals its length (plus the noon shadow)."],
      ["Asr and Maghrib", "Asr: from the end of Dhuhr; its preferred time ends when the sun turns yellow, its last (necessary) time at sunset. Maghrib: at sunset; in the Maliki school its preferred time is short, so pray it promptly."],
      ["'Isha", "From the disappearance of the red twilight until a third of the night (its preferred time). Maghrib and 'Isha can still be prayed, late, until dawn."],
      ["Best at the start", "The Prophet ﷺ was asked the best deed: “Prayer at its time” (Sahih al-Bukhari 527). Delaying a prayer into its necessary time without excuse is sinful."],
    ], [
      ["In the Maliki school, Maghrib's preferred time is…", "Short, so pray promptly", ["Until midnight", "Until Fajr", "Any time"], "The Maliki view."],
      ["The preferred time of Asr ends when…", "The sun turns yellow", ["It rains", "Maghrib begins", "You finish work"], "Its last time is sunset."],
      ["The best deed, the Prophet ﷺ said, is…", "Prayer at its time", ["Sleeping", "Travel", "Trade"], "Sahih al-Bukhari 527."],
    ], ["an-Nisa' 4:103", "Sahih al-Bukhari 527", "Muwatta' Malik, Book of Times"]),

    L("salah-adhan", "The adhan and iqamah", [
      ["The Maliki adhan", "Allahu akbar twice; ashhadu an la ilaha illallah twice; ashhadu anna Muhammadan rasulullah twice; then both repeated aloud again (tarji'); hayya 'alas-salah twice; hayya 'alal-falah twice; Allahu akbar twice; la ilaha illallah once. At Fajr: as-salatu khayrun minan-nawm twice."],
      ["The iqamah", "In the Maliki school, the iqamah is said once each, with Allahu akbar at the start and end said twice, and qad qamatis-salah said once."],
      ["Answer the caller", "Repeat what the mu'adhdhin says, except at hayya 'ala… say la hawla wa la quwwata illa billah (Sahih Muslim 385)."],
      ["The du'a after", "Allahumma rabba hadhihid-da'watit-tammah… whoever says it is promised the Prophet's intercession (Sahih al-Bukhari 614). Du'a between adhan and iqamah is not rejected (Sunan at-Tirmidhi 212)."],
    ], [
      ["When the mu'adhdhin says “hayya 'alas-salah”, you say…", "La hawla wa la quwwata illa billah", ["Allahu akbar", "Nothing", "Amin"], "Sahih Muslim 385."],
      ["In the Maliki iqamah, “qad qamatis-salah” is said…", "Once", ["Twice", "Four times", "Not at all"], "The Maliki view."],
      ["Du'a between the adhan and iqamah is…", "Not rejected", ["Forbidden", "Makruh", "Pointless"], "Sunan at-Tirmidhi 212."],
    ], ["al-Ma'idah 5:58", "Sahih al-Bukhari 614", "Sahih Muslim 385"]),

    L("salah-dress", "Dressing for prayer", [
      ["Take your adornment", "“O children of Adam, take your adornment at every place of prayer” (al-A'raf 7:31). Clean, decent clothes, as if meeting someone honoured."],
      ["Brothers", "Cover from the navel to the knees as a minimum, and the shoulders when possible. Avoid tight or see-through clothes and clothes with pictures that distract."],
      ["Sisters", "Cover the whole body except the face and hands, including the hair, neck and feet, with clothes that are loose and not see-through."],
      ["If it shows during prayer (Maliki)", "If a small part of the 'awrah shows briefly and is covered at once, the prayer is fine. If you prayed with the 'awrah uncovered without knowing, the Maliki school says to repeat it within the time."],
    ], [
      ["“Take your adornment at every place of prayer” is in…", "Al-A'raf 7:31", ["Al-Fatihah", "Al-Kawthar", "An-Nasr"], "Dress well for prayer."],
      ["For sisters, what may be uncovered in prayer?", "The face and hands", ["The hair", "The arms", "The neck"], "The rest is covered."],
      ["For brothers, the minimum to cover is…", "From the navel to the knees", ["Only the chest", "Only the head", "Nothing"], "Shoulders covered when possible."],
    ], ["al-A'raf 7:31", "Sunan Abi Dawud 641"]),

    B["salah-conditions"],

    L("salah-places", "Where to pray", [
      ["The earth is a mosque", "“The earth has been made for me a place of prayer and a means of purification, so wherever prayer finds you, pray” (Sahih al-Bukhari 335)."],
      ["Places to avoid", "Toilets and bathrooms, rubbish dumps, slaughterhouses, the middle of the road, and graveyards. Pray on a clean mat if the ground is doubtful."],
      ["At work and school", "Find a clean corner, use a compass app or My Deen's Qibla, and pray. Ask politely for time: most employers in Nigeria understand."],
      ["Travelling by bus or plane", "Pray the obligatory prayer standing and facing the qiblah if you can. If you can't, pray as you are able and don't miss the time; the Maliki school allows a sunnah prayer on a moving vehicle facing its direction."],
    ], [
      ["“The earth has been made for me a place of prayer” means…", "You can pray anywhere clean", ["Only in mosques", "Only outdoors", "Only at home"], "Sahih al-Bukhari 335."],
      ["Which place should you avoid praying in?", "A bathroom", ["A clean office corner", "A field", "Your bedroom"], "Also graveyards and rubbish dumps."],
      ["On a long bus journey, you…", "Pray as well as you can within the time", ["Skip the prayer", "Pray three days later", "Wait for Friday"], "Don't miss the time."],
    ], ["Sahih al-Bukhari 335", "al-Baqarah 2:239"]),

    L("salah-how-1", "How to pray: standing and bowing", [
      ["Stand and begin", "Stand facing the qiblah with the intention in your heart. Raise your hands to your shoulders or ears and say Allahu akbar (takbirat al-ihram). In the Maliki school, the hands are raised only here."],
      ["Al-Fatihah", "Recite al-Fatihah, then in the first two rak'ahs a surah or some verses. In the Maliki school, the basmalah and the opening du'a are not recited in the obligatory prayer; other schools recite them."],
      ["Ruku'", "Say Allahu akbar and bow, hands on the knees, back straight and still. Say Subhana rabbiyal-'azim (Glory be to my Lord the Most Great)."],
      ["Rise", "Rise saying Sami'allahu liman hamidah (if you are the imam or alone), then Rabbana wa lakal-hamd. Stand fully still before going down."],
    ], [
      ["In the Maliki school, the hands are raised…", "Only at the opening takbir", ["At every movement", "Never", "Only at the end"], "The Maliki view; other schools raise more."],
      ["In ruku' you say…", "Subhana rabbiyal-'azim", ["Subhana rabbiyal-a'la", "Bismillah", "Amin"], "“A'la” is in sujud."],
      ["A follower rising from ruku' says…", "Rabbana wa lakal-hamd", ["Allahu akbar", "As-salamu 'alaykum", "Nothing"], "The imam says Sami'allahu liman hamidah."],
    ], ["Sahih al-Bukhari 757", "Muwatta' Malik"]),

    L("salah-how-2", "How to pray: prostrating and sitting", [
      ["Sujud", "Say Allahu akbar and go down. Prostrate on seven bones: the forehead with the nose, both hands, both knees and the toes of both feet (Sahih al-Bukhari 812). Say Subhana rabbiyal-a'la."],
      ["Closest to Allah", "“The closest a servant is to his Lord is when he is prostrating, so make much du'a” (Sahih Muslim 482)."],
      ["Between the two", "Rise saying Allahu akbar and sit still, then prostrate a second time. Then stand for the next rak'ah saying Allahu akbar."],
      ["Brothers and sisters (Maliki)", "Brothers keep the arms away from the sides and the belly off the thighs. Sisters draw themselves together, modestly."],
    ], [
      ["How many body parts touch the ground in sujud?", "Seven", ["Two", "Five", "Ten"], "Sahih al-Bukhari 812."],
      ["The closest a servant is to Allah is…", "In prostration", ["In the market", "When sleeping", "When eating"], "Sahih Muslim 482."],
      ["In sujud you say…", "Subhana rabbiyal-a'la", ["Subhana rabbiyal-'azim", "Sami'allahu liman hamidah", "Ameen"], "Glory be to my Lord the Most High."],
    ], ["Sahih al-Bukhari 812", "Sahih Muslim 482"]),

    L("salah-how-3", "How to pray: the tashahhud and salam", [
      ["Sitting", "After two rak'ahs, sit for the tashahhud. In the Maliki school, sit on the left hip with the left foot under the right shin and the right foot upright (tawarruk), in both sittings."],
      ["The Maliki tashahhud", "At-tahiyyatu lillah, az-zakiyatu lillah, at-tayyibatu as-salawatu lillah. As-salamu 'alayka ayyuhan-nabiyyu wa rahmatullahi wa barakatuh. As-salamu 'alayna wa 'ala 'ibadillahis-salihin. Ashhadu an la ilaha illallahu wahdahu la sharika lah, wa ashhadu anna Muhammadan 'abduhu wa rasuluh (taught by 'Umar, in the Muwatta')."],
      ["The finger", "Close the right hand except the index finger, and move it gently during the tashahhud (the Maliki view)."],
      ["Ending", "In the last sitting, add the salawat on the Prophet ﷺ and a du'a, then end with As-salamu 'alaykum. In the Maliki school, one salam is required; the imam and someone praying alone say one, turning slightly right."],
    ], [
      ["The Maliki tashahhud was taught by…", "'Umar ibn al-Khattab", ["Abu Lahab", "Imam Shafi'i", "Harun ar-Rashid"], "Recorded in the Muwatta'."],
      ["How many salams are required in the Maliki school?", "One", ["Two", "Three", "None"], "The imam and lone worshipper say one."],
      ["What comes before the salam in the last sitting?", "The salawat and a du'a", ["Ruku'", "Takbir", "The adhan"], "Then the salam."],
    ], ["Muwatta' Malik", "Sahih Muslim 402"]),

    B["salah-pillars"],

    L("salah-sunnah", "The sunnahs of prayer", [
      ["Confirmed sunnahs (Maliki)", "Reciting a surah after al-Fatihah in the first two rak'ahs, reciting aloud and quietly in their places, the takbirs besides the first, Sami'allahu liman hamidah, both tashahhuds and sitting for them."],
      ["Forgot one?", "Leaving two or more confirmed sunnahs by mistake is made up with the prostration of forgetfulness before the salam."],
      ["Recommended acts", "Saying Ameen after al-Fatihah (the follower, and the imam in the quiet prayers in the Maliki view), the tasbih in ruku' and sujud, du'a in sujud, and a longer first rak'ah."],
      ["Hands: sadl and qabd", "Both are found in the Maliki school. Many Maliki scholars hold the hands at the sides (sadl) in obligatory prayers; others fold them. Neither is a reason to argue."],
    ], [
      ["Reciting a surah after al-Fatihah in the first two rak'ahs is…", "A confirmed sunnah (Maliki)", ["A pillar", "Forbidden", "Only for imams"], "Forgetting it needs the prostration of forgetfulness."],
      ["Sadl and qabd are…", "Both found in the Maliki school", ["Reasons to fight", "Both forbidden", "Only for women"], "Pray in peace."],
      ["Leaving confirmed sunnahs by mistake is fixed by…", "The prostration of forgetfulness", ["Starting again always", "Paying money", "Nothing"], "Before the salam for a deficiency."],
    ], ["Matn al-Akhdari", "al-Risalah, chapter on prayer"]),

    L("salah-recitation", "What to recite, aloud or quietly", [
      ["Aloud", "Fajr, the first two rak'ahs of Maghrib and 'Isha, Jumu'ah, the Eids and the night prayer are recited aloud by the imam and the one praying alone (brothers)."],
      ["Quietly", "Dhuhr, Asr, the third rak'ah of Maghrib and the last two of 'Isha are recited quietly, moving the lips."],
      ["Al-Fatihah", "“There is no prayer for one who does not recite al-Fatihah” (Sahih al-Bukhari 756). In the Maliki school, the follower listens in the loud prayers and recites in the quiet ones."],
      ["Learn more surahs", "Memorise short surahs from Juz' 'Amma to vary your prayer: al-'Asr, al-Kawthar, al-Ikhlas, al-Falaq, an-Nas, al-Kafirun, an-Nasr."],
    ], [
      ["Which prayer is recited quietly?", "Dhuhr", ["Fajr", "Maghrib's first two rak'ahs", "Jumu'ah"], "Dhuhr and Asr are quiet."],
      ["In the Maliki school, in the loud prayers the follower…", "Listens to the imam", ["Recites loudly", "Talks", "Sits"], "And recites in the quiet prayers."],
      ["“There is no prayer for one who does not recite al-Fatihah” is in…", "Sahih al-Bukhari 756", ["A poem", "Unknown", "The Torah"], "Al-Fatihah is a pillar."],
    ], ["Sahih al-Bukhari 756", "al-A'raf 7:204"]),

    L("salah-dhikr", "What to say in ruku' and sujud", [
      ["Glorify", "In ruku': Subhana rabbiyal-'azim. In sujud: Subhana rabbiyal-a'la. Three times is a good number, more is fine."],
      ["Praise", "Subbuhun quddusun rabbul-mala'ikati war-ruh (Most Glorified, Most Holy, Lord of the angels and the Spirit) (Sahih Muslim 487)."],
      ["Du'a in sujud", "Ask Allah for anything good, for this world and the next. You may make du'a in your own language in voluntary prayers; in obligatory prayers prefer Arabic phrases you know."],
      ["Between the prostrations", "Rabbighfir li (My Lord, forgive me) (Sunan Ibn Majah 897)."],
    ], [
      ["Subhana rabbiyal-a'la is said in…", "Sujud", ["Ruku'", "Standing", "The adhan"], "The Most High."],
      ["Between the two prostrations a good du'a is…", "Rabbighfir li", ["Allahu akbar", "Bismillah", "Nothing allowed"], "Sunan Ibn Majah 897."],
      ["Where is the best place to make du'a in prayer?", "In sujud", ["While standing up", "During the salam", "Before wudu"], "Sahih Muslim 482."],
    ], ["Sahih Muslim 487", "Sahih Muslim 482"]),

    L("salah-breakers", "What breaks the prayer", [
      ["Speech and laughter", "Speaking on purpose about anything not part of the prayer, and laughing aloud, break it. Smiling does not."],
      ["Food and movement", "Eating or drinking, and a lot of movement that isn't part of the prayer, break it. A small movement, such as fixing clothes or stepping to fill a gap, does not."],
      ["Purity and pillars", "Losing wudu, turning away from the qiblah, uncovering the 'awrah, deliberately leaving a pillar, or adding a rak'ah on purpose."],
      ["Maliki detail", "Remembering impurity on your clothes during prayer breaks it in the Maliki school if you can remove it and time allows; take it off or leave and start again."],
    ], [
      ["Which breaks the prayer?", "Laughing aloud", ["Smiling", "Blinking", "Fixing your cap once"], "Smiling doesn't."],
      ["Stepping forward to fill a gap in the row…", "Doesn't break it", ["Breaks it", "Needs a new wudu", "Is forbidden"], "A small, purposeful movement."],
      ["Adding a whole rak'ah on purpose…", "Breaks the prayer", ["Is rewarded", "Is sunnah", "Is fine"], "By mistake, it's fixed with sujud as-sahw."],
    ], ["al-Baqarah 2:238", "Sahih Muslim 537"]),

    L("salah-makruh", "What to avoid in prayer", [
      ["Looking around", "It is a theft Satan steals from a servant's prayer (Sahih al-Bukhari 751). Keep your eyes on the place of prostration."],
      ["Hunger and the toilet", "“No prayer when food is served, nor while holding back the call of nature” (Sahih Muslim 560). Eat or relieve yourself first if time allows."],
      ["Distractions", "Avoid praying facing pictures or bright patterns, playing with clothes, cracking fingers, and yawning without covering the mouth."],
      ["Racing", "The worst thief is one who steals from his prayer: not completing the ruku' and sujud (Musnad Ahmad). Stillness is a pillar in the Maliki school."],
    ], [
      ["Looking around in prayer is described as…", "A theft by Satan", ["A sunnah", "Required", "Fine"], "Sahih al-Bukhari 751."],
      ["If dinner is served at prayer time and time allows, you…", "Eat first", ["Pray hungry", "Skip the prayer", "Pray half"], "Sahih Muslim 560."],
      ["The worst thief steals from…", "His prayer", ["A market", "A bank", "A neighbour"], "Rushing ruku' and sujud."],
    ], ["Sahih al-Bukhari 751", "Sahih Muslim 560"]),

    B["salah-sahw"],

    L("salah-khushu", "Khushu': a present heart", [
      ["The successful", "“Successful indeed are the believers, those who are humble in their prayers” (al-Mu'minun 23:1-2)."],
      ["Know what you say", "Learn the meanings of al-Fatihah and the short surahs. A prayer you understand is a conversation: Allah answers each verse of al-Fatihah (Sahih Muslim 395)."],
      ["Prepare", "Make a careful wudu, put the phone on silent, pray in a quiet place, and remind yourself: this may be my last prayer."],
      ["Small steps", "When your mind wanders, bring it back gently. Reward is according to the part of the prayer you are present for."],
    ], [
      ["Al-Mu'minun 23:1-2 praises believers who are…", "Humble in their prayers", ["Rich", "Loud", "Fast"], "Khushu'."],
      ["Allah answers each verse of al-Fatihah. This is in…", "Sahih Muslim 395", ["A dream", "No book", "A novel"], "The hadith qudsi on al-Fatihah."],
      ["A practical tip for khushu' is…", "Learning the meanings of what you recite", ["Praying faster", "Keeping notifications on", "Praying in a noisy place"], "Understanding brings presence."],
    ], ["al-Mu'minun 23:1-2", "Sahih Muslim 395"]),

    L("salah-after", "The remembrance after prayer", [
      ["Right after", "Say astaghfirullah three times, then: Allahumma antas-salam wa minkas-salam, tabarakta ya dhal-jalali wal-ikram (Sahih Muslim 591)."],
      ["Thirty-three", "SubhanAllah 33, alhamdulillah 33, Allahu akbar 33, completing a hundred with la ilaha illallahu wahdahu la sharika lah… Sins are forgiven even if like the foam of the sea (Sahih Muslim 597)."],
      ["Ayat al-Kursi", "Whoever recites Ayat al-Kursi after every obligatory prayer, nothing stands between him and Paradise except death (an-Nasa'i, as-Sunan al-Kubra)."],
      ["Then the sunnah", "Pray the sunnah prayers that go with Dhuhr, Maghrib and 'Isha, and the two rak'ahs before Fajr (the raghibah in the Maliki school)."],
    ], [
      ["How many times is astaghfirullah said right after the salam?", "Three", ["One", "Thirty-three", "Seven"], "Sahih Muslim 591."],
      ["SubhanAllah, alhamdulillah and Allahu akbar are each said…", "Thirty-three times", ["Three times", "Ten times", "Once"], "Sahih Muslim 597."],
      ["Ayat al-Kursi after every obligatory prayer…", "Leaves nothing between you and Paradise but death", ["Is forbidden", "Is only for imams", "Has no virtue"], "Reported by an-Nasa'i."],
    ], ["Sahih Muslim 591", "Sahih Muslim 597"]),

    L("salah-sutrah", "The sutrah, and passing in front", [
      ["A barrier", "The imam and someone praying alone should place a sutrah in front: a wall, a pillar, a bag or anything about a forearm high. The imam's sutrah covers the followers."],
      ["Don't pass in front", "“If the one passing in front of someone praying knew the sin, waiting forty would be better for him than passing” (Sahih al-Bukhari 510)."],
      ["Stop them gently", "If someone tries to pass between you and your sutrah, gently stop them with your hand."],
      ["In crowded places", "In the Haram in Makkah and very crowded mosques there is more allowance, but still avoid walking right in front of people."],
    ], [
      ["A sutrah is about…", "A forearm high", ["A metre high", "A finger high", "Any height"], "Something in front of you."],
      ["Passing in front of someone praying is…", "A sin to avoid", ["Fine", "Recommended", "A sunnah"], "Sahih al-Bukhari 510."],
      ["The followers' sutrah is…", "The imam's sutrah", ["Each other", "None needed", "The back wall"], "His covers them."],
    ], ["Sahih al-Bukhari 510", "Sahih Muslim 505"]),

    L("salah-missed", "Missed prayers (qada')", [
      ["Make them up", "“Whoever forgets a prayer or sleeps through it, its expiation is to pray it when he remembers” (Sahih Muslim 684)."],
      ["Straight away (Maliki)", "Missed obligatory prayers are made up promptly, at any time of day, even at times when voluntary prayer is disliked."],
      ["In order", "Pray them in their order. If only a few (five or fewer) are missed, pray them before the current prayer if its time allows."],
      ["Years of missed prayers", "Someone who neglected prayer for years should repent and make up as many as they can each day, for example one extra day's prayers with each day, until done."],
    ], [
      ["Someone who slept through a prayer should…", "Pray it when they wake", ["Skip it", "Wait for next week", "Pay money"], "Sahih Muslim 684."],
      ["In the Maliki school, missed obligatory prayers can be made up…", "At any time, promptly", ["Only at night", "Only on Friday", "Never"], "Even at disliked times."],
      ["A practical way to make up years of missed prayers is…", "Adding extra prayers each day until done", ["Ignoring them", "Praying them all in one night", "Paying someone"], "With repentance."],
    ], ["Sahih Muslim 684", "Ta-Ha 20:14"]),

    L("salah-sisters", "Sisters and the prayer", [
      ["Same pillars", "A sister prays the same prayer with the same pillars. She covers all but the face and hands, and recites quietly when men who aren't her mahram can hear."],
      ["The mosque", "“Do not prevent the female servants of Allah from the mosques of Allah” (Sahih Muslim 442). Her prayer at home is also rewarded fully, and is better for her (Sunan Abi Dawud 567)."],
      ["Leading", "Other schools allow a woman to lead other women, standing in the middle of the first row. The main Maliki view is that a woman does not lead the prayer; she prays behind a man or alone."],
      ["During her period", "No prayer and no making up. She can still make dhikr, du'a and (in the Maliki school) recite from memory, keeping her connection with Allah."],
    ], [
      ["“Do not prevent the female servants of Allah from the mosques” is in…", "Sahih Muslim 442", ["A newspaper", "Unknown", "The Torah"], "Also in al-Bukhari."],
      ["A sister's prayer at home is…", "Fully rewarded, and better for her", ["Not valid", "Half reward", "Forbidden"], "Sunan Abi Dawud 567."],
      ["During her period, a sister…", "Doesn't pray or make it up", ["Prays sitting", "Makes it up later", "Prays twice later"], "Dhikr and du'a continue."],
    ], ["Sahih Muslim 442", "Sunan Abi Dawud 567"]),

    L("salah-children", "Teaching children to pray", [
      ["At seven", "“Teach your children to pray at seven” (Sunan Abi Dawud 495). Start earlier by letting little ones pray beside you."],
      ["With love", "Children copy what they see: let them see you pray on time. Praise effort, keep it fun, and give them their own prayer mat."],
      ["Step by step", "Wudu first, then al-Fatihah and short surahs, then the movements. My Deen's guided azkar and Simrah's lessons can help."],
      ["Firmness at ten", "The hadith mentions firmness at ten, but scholars stress it is never harsh or harmful. Encouragement works better than fear."],
    ], [
      ["Children are taught to pray at…", "Seven", ["Fifteen", "Twenty", "Three"], "Sunan Abi Dawud 495."],
      ["The best way to teach children prayer is…", "Being an example and encouraging them", ["Shouting", "Fear only", "Waiting until they are grown"], "They copy you."],
      ["What do children usually learn first?", "Wudu", ["Fiqh of trade", "Inheritance", "Hajj rites"], "Then al-Fatihah and the movements."],
    ], ["Sunan Abi Dawud 495", "Ta-Ha 20:132"]),
  ],
};
