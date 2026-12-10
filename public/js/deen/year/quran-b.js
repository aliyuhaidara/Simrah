// The Qur'an track, part two: tafsir of the surahs we recite most, Juz 'Amma, and passages that shape a Muslim's life.
import { L } from "./kit.js";

const part = (name, lessons) => lessons.map((l) => ({ ...l, part: name }));

export const TAFSIR = part("Tafsir", [
  L("tafsir-fatihah-1", "Al-Fatihah: praise and the Day of Judgment", [
    ["The Mother of the Book", "Al-Fatihah is “the seven oft-repeated verses” (al-Hijr 15:87). “There is no prayer for whoever doesn't recite al-Fatihah” (Sahih al-Bukhari 756)."],
    ["A conversation", "Allah says: I have divided the prayer between Me and My servant. When he says “al-ḥamdu lillāhi rabbil-'ālamīn”, Allah says: My servant has praised Me (Sahih Muslim 395)."],
    ["Lord of the worlds", "Rabb means the One who creates, owns, provides and nurtures: humans, jinn, animals, every world."],
    ["Mercy and justice", "Ar-Raḥmān ar-Raḥīm: mercy for all creation and special mercy for believers. Then Māliki yawmid-dīn: Master of the Day of Judgment. Hope and accountability together."],
  ], [
    ["Al-Fatihah is called…", "The Mother of the Book", ["The heart of the Qur'an", "The last surah", "A du'a only"], "The seven oft-repeated verses."],
    ["When the servant praises Allah in al-Fatihah, Allah…", "Answers: My servant has praised Me", ["Is silent", "Turns away", "Nothing happens"], "Sahih Muslim 395."],
    ["“Māliki yawmid-dīn” means…", "Master of the Day of Judgment", ["King of Makkah", "Lord of the rain", "Owner of wealth"], "Accountability."],
  ], ["al-Hijr 15:87", "Sahih al-Bukhari 756", "Sahih Muslim 395"]),

  L("tafsir-fatihah-2", "Al-Fatihah: worship, help and guidance", [
    ["You alone", "“Iyyāka na'budu wa iyyāka nasta'īn”: You alone we worship, and You alone we ask for help. This is the heart of tawhid."],
    ["The straight path", "“Guide us to the straight path”: we ask for guidance in every prayer, because we need it every day."],
    ["Those You favoured", "The prophets, the truthful, the martyrs and the righteous (an-Nisa' 4:69)."],
    ["Two ways to go wrong", "“Not of those who earned anger nor those astray.” Scholars explain: knowing the truth but not acting, or acting without knowledge. We need both knowledge and action."],
  ], [
    ["“Iyyāka na'budu” means…", "You alone we worship", ["We worship many", "Guide us", "Forgive us"], "The heart of tawhid."],
    ["The people Allah favoured include…", "The prophets and the righteous", ["The richest", "The famous", "Kings only"], "An-Nisa' 4:69."],
    ["The end of al-Fatihah warns against…", "Knowing without acting and acting without knowing", ["Working", "Travelling", "Marriage"], "We need both."],
  ], ["an-Nisa' 4:69"]),

  L("tafsir-kursi", "Ayat al-Kursi", [
    ["The greatest verse", "The Prophet ﷺ asked Ubayy which verse is greatest. He said Ayat al-Kursi, and the Prophet ﷺ praised his knowledge (Sahih Muslim 810)."],
    ["Al-Ḥayy al-Qayyūm", "The Ever-Living who sustains everything. “Neither drowsiness nor sleep overtakes Him”."],
    ["Only by His permission", "No one intercedes with Him except by His permission. He knows what is before and behind them; they know only what He wills."],
    ["The Kursi", "His Kursi extends over the heavens and the earth, and guarding them doesn't tire Him. He is the Most High, the Most Great (al-Baqarah 2:255)."],
  ], [
    ["The greatest verse in the Qur'an is…", "Ayat al-Kursi", ["The first verse", "The last verse", "Al-Kawthar"], "Sahih Muslim 810."],
    ["Al-Qayyūm means the One who…", "Sustains everything", ["Sleeps", "Needs help", "Is far away"], "Ever-Living, Sustainer."],
    ["Intercession with Allah happens…", "Only by His permission", ["By anyone's wish", "Never", "Through money"], "Al-Baqarah 2:255."],
  ], ["al-Baqarah 2:255", "Sahih Muslim 810"]),

  L("tafsir-baqarah-end", "The last two verses of al-Baqarah", [
    ["Enough for the night", "“Whoever recites the last two verses of al-Baqarah at night, they will suffice him” (Sahih al-Bukhari 5009)."],
    ["The believers' creed", "The Messenger and the believers believe in Allah, His angels, books and messengers, without distinguishing between any of them, and say: “We hear and we obey” (2:285)."],
    ["Never beyond you", "“Allah does not burden a soul beyond its capacity” (2:286): every command is within your ability."],
    ["The du'a", "“Our Lord, don't take us to task if we forget or err… pardon us, forgive us, have mercy on us.” Make it yours every night."],
  ], [
    ["Reciting the last two verses of al-Baqarah at night…", "Suffices the one who recites them", ["Is forbidden", "Has no virtue", "Must be in Ramadan"], "Sahih al-Bukhari 5009."],
    ["Allah does not burden a soul…", "Beyond its capacity", ["At all", "Unless it's rich", "Only on Fridays"], "Al-Baqarah 2:286."],
    ["The believers say…", "“We hear and we obey”", ["“We hear and disobey”", "Nothing", "“Later”"], "Al-Baqarah 2:285."],
  ], ["al-Baqarah 2:285-286", "Sahih al-Bukhari 5009"]),

  L("tafsir-ikhlas", "Al-Ikhlas", [
    ["The question", "People asked the Prophet ﷺ to describe his Lord's lineage. Allah answered with this surah."],
    ["Aḥad and aṣ-Ṣamad", "He is One, unique. Aṣ-Ṣamad: the One everyone depends on, who depends on no one."],
    ["No child, no parent, no equal", "“He neither begets nor is born, and there is none comparable to Him.” This answers every false idea about God."],
    ["A third of the Qur'an", "The Prophet ﷺ said it equals a third of the Qur'an (Sahih al-Bukhari 5013), because it is pure tawhid."],
  ], [
    ["Aṣ-Ṣamad means…", "The One all depend on", ["The one with a son", "A created being", "The sleeper"], "He depends on no one."],
    ["Al-Ikhlas equals…", "A third of the Qur'an", ["The whole Qur'an", "A tenth", "Nothing special"], "Sahih al-Bukhari 5013."],
    ["“He neither begets nor is born” means…", "Allah has no child and no parent", ["Allah has a son", "Allah was created", "Allah is a man"], "Pure tawhid."],
  ], ["al-Ikhlas 112", "Sahih al-Bukhari 5013"]),

  L("tafsir-falaq-nas", "Al-Falaq and an-Nas", [
    ["Your protection", "Recite al-Ikhlas, al-Falaq and an-Nas three times morning and evening: they will suffice you against everything (Sunan Abi Dawud 5082)."],
    ["Al-Falaq", "Refuge in the Lord of daybreak from the evil of what He created, the darkness of night, those who blow on knots (magic), and the envier when he envies."],
    ["An-Nas", "Refuge in the Lord, King and God of mankind from the whisperer who withdraws (al-khannās): he whispers, then slips back when Allah is remembered."],
    ["Charms aren't needed", "The Prophet's protection was these surahs and du'a, not charms, rings or strings."],
  ], [
    ["Recite the three Quls morning and evening…", "Three times", ["Once a year", "Never", "Only at funerals"], "Sunan Abi Dawud 5082."],
    ["“Those who blow on knots” refers to…", "Magic", ["Sailors", "Weavers", "Doctors"], "Al-Falaq."],
    ["Al-khannās is the whisperer who…", "Withdraws when Allah is remembered", ["Never stops", "Is an angel", "Brings good"], "An-Nas."],
  ], ["al-Falaq 113", "an-Nas 114", "Sunan Abi Dawud 5082"]),

  L("tafsir-masad-nasr", "Al-Masad and an-Nasr", [
    ["Abu Lahab", "The Prophet's own uncle opposed him. Allah revealed that he and his wife, the carrier of thorns, would end in the Fire. He lived years after and never believed: a prophecy fulfilled."],
    ["Wealth won't save", "“His wealth and what he earned will not avail him”: lineage and money mean nothing without faith."],
    ["An-Nasr", "“When the victory of Allah comes and you see people entering Allah's religion in crowds, glorify your Lord with praise and seek His forgiveness.”"],
    ["A sign", "Ibn 'Abbas understood an-Nasr as a sign that the Prophet's life was nearing its end, and 'Umar agreed (Sahih al-Bukhari 4970). Success calls for humility, not pride."],
  ], [
    ["Al-Masad is about…", "Abu Lahab and his wife", ["Abu Talib", "Pharaoh", "The Companions"], "A prophecy fulfilled."],
    ["After victory, an-Nasr says to…", "Glorify Allah and seek forgiveness", ["Celebrate with pride", "Rest forever", "Take revenge"], "Humility in success."],
    ["Ibn 'Abbas saw an-Nasr as a sign of…", "The Prophet's life nearing its end", ["A new war", "A famine", "Nothing"], "Sahih al-Bukhari 4970."],
  ], ["al-Masad 111", "an-Nasr 110", "Sahih al-Bukhari 4970"]),

  L("tafsir-kafirun", "Al-Kafirun", [
    ["The offer", "Leaders of Quraysh offered: we worship your God for a year, you worship ours for a year. The surah was the answer."],
    ["Clear worship", "“I do not worship what you worship, nor do you worship what I worship.” There is no mixing in worship."],
    ["To you your religion", "“For you is your religion, and for me is mine.” Clarity about worship, with no compulsion (al-Baqarah 2:256)."],
    ["In the sunnah", "The Prophet ﷺ recited al-Kafirun and al-Ikhlas in the two rak'ahs before Fajr (Sahih Muslim 726)."],
  ], [
    ["Al-Kafirun was revealed in answer to…", "An offer to share worship", ["A question about fasting", "A war", "A marriage"], "Quraysh's proposal."],
    ["“For you is your religion and for me mine” teaches…", "No mixing in worship, and no compulsion", ["Hatred", "Fighting", "Mixing all religions"], "Clarity and peace."],
    ["The two rak'ahs before Fajr can be read with…", "Al-Kafirun and al-Ikhlas", ["Al-Baqarah", "Yasin", "Nothing"], "Sahih Muslim 726."],
  ], ["al-Kafirun 109", "Sahih Muslim 726"]),

  L("tafsir-kawthar-maun", "Al-Kawthar and al-Ma'un", [
    ["Al-Kawthar", "Allah gave the Prophet ﷺ al-Kawthar, a river in Paradise, promised to him (Sahih Muslim 400). Enemies called him “cut off” because his sons died; Allah said it is his hater who is cut off."],
    ["Pray and sacrifice", "“So pray to your Lord and sacrifice”: thank Allah with worship."],
    ["Al-Ma'un", "Who denies the Judgment? The one who pushes away the orphan and doesn't urge feeding the poor."],
    ["Careless prayer", "Woe to those heedless of their prayer, who show off, and withhold small kindnesses (al-ma'un), like lending a pot or salt."],
  ], [
    ["Al-Kawthar is…", "A river in Paradise", ["A mountain", "A city", "A star"], "Sahih Muslim 400."],
    ["Al-Ma'un warns those who…", "Push away the orphan", ["Feed the poor", "Pray on time", "Lend things"], "Denying the Judgment in action."],
    ["Al-ma'un means…", "Small everyday kindnesses", ["Big wealth", "Weapons", "Gold"], "Lending a pot or salt."],
  ], ["al-Kawthar 108", "al-Ma'un 107", "Sahih Muslim 400"]),

  L("tafsir-quraysh-fil", "Quraysh and al-Fil", [
    ["The elephant army", "Abrahah marched with an elephant to destroy the Ka'bah. Allah sent birds in flocks with stones of baked clay, and the army became like chewed straw (al-Fil 105)."],
    ["The same year", "This happened in the year the Prophet ﷺ was born: Allah protected His House."],
    ["Quraysh's blessings", "Quraysh had safe trade journeys in winter to Yemen and in summer to Syria."],
    ["So worship", "“Let them worship the Lord of this House, who fed them against hunger and made them safe from fear” (Quraysh 106). Food and safety are reasons to worship."],
  ], [
    ["Who tried to destroy the Ka'bah with an elephant?", "Abrahah", ["Abu Jahl", "Pharaoh", "Nimrod"], "Al-Fil."],
    ["Quraysh traded in winter and summer to…", "Yemen and Syria", ["India and China", "Egypt and Rome", "Nowhere"], "Safe journeys."],
    ["Surah Quraysh says Allah gave them…", "Food and safety", ["Gold and silver", "Armies", "Nothing"], "So worship Him."],
  ], ["al-Fil 105", "Quraysh 106"]),

  L("tafsir-humazah-takathur", "Al-Humazah and at-Takathur", [
    ["Al-Humazah", "Woe to every slanderer and mocker, who gathers wealth and counts it, thinking it will make him live forever. He'll be thrown into al-Ḥuṭamah, the crusher."],
    ["Competing for more", "“Competition for more distracts you, until you visit the graves” (at-Takathur 102:1-2): more money, more followers, more things."],
    ["You will see it", "You will surely see the Fire, then see it with certain sight."],
    ["Asked about blessings", "“Then you will be asked that Day about the blessings.” Even a meal of dates and cool water is a blessing we'll be asked about (Sahih Muslim 2038)."],
  ], [
    ["Al-Humazah warns the one who…", "Slanders and counts his wealth", ["Gives charity", "Prays", "Works hard"], "Thinking wealth makes him immortal."],
    ["At-Takathur says competing for more distracts us until…", "We reach the graves", ["We're rich", "We're happy", "We win"], "At-Takathur 102:1-2."],
    ["We will be asked about blessings, even…", "Dates and cool water", ["Only gold", "Nothing small", "Only cars"], "Sahih Muslim 2038."],
  ], ["al-Humazah 104", "at-Takathur 102", "Sahih Muslim 2038"]),

  L("tafsir-qariah-adiyat", "Al-Qari'ah and al-'Adiyat", [
    ["The Striking Hour", "On that Day people will be like scattered moths and mountains like carded wool."],
    ["The scales", "Whose scales are heavy will be in a pleasing life; whose scales are light, his home is the Pit, a blazing Fire (al-Qari'ah 101:6-11)."],
    ["The war horses", "Allah swears by charging horses panting and striking sparks, to say: man is ungrateful to his Lord, and fiercely loves wealth (al-'Adiyat 100:6-8)."],
    ["The secrets", "When the graves are emptied and what is in the hearts is brought out, their Lord will be fully aware of them."],
  ], [
    ["On the Day of Judgment people will be like…", "Scattered moths", ["Mountains", "Kings", "Stars"], "Al-Qari'ah."],
    ["Heavy scales lead to…", "A pleasing life", ["The Pit", "Nothing", "Return to earth"], "Al-Qari'ah 101:6-7."],
    ["Al-'Adiyat says man is…", "Ungrateful to his Lord", ["Always grateful", "An angel", "Perfect"], "Al-'Adiyat 100:6."],
  ], ["al-Qari'ah 101", "al-'Adiyat 100"]),

  L("tafsir-zalzalah", "Az-Zalzalah", [
    ["The earthquake", "When the earth is shaken with its final quake and throws out its burdens, and man asks: what is wrong with it?"],
    ["The earth speaks", "That Day it will report its news: what was done on it, by Allah's command."],
    ["An atom's weight", "“Whoever does an atom's weight of good will see it, and whoever does an atom's weight of evil will see it” (az-Zalzalah 99:7-8)."],
    ["Small deeds", "No good deed is too small: a smile, removing a thorn, a kind word. No sin is too small to ignore."],
  ], [
    ["On that Day the earth will…", "Report what was done on it", ["Stay silent", "Disappear first", "Praise sinners"], "By Allah's command."],
    ["An atom's weight of good will be…", "Seen", ["Lost", "Ignored", "Forgotten"], "Az-Zalzalah 99:7."],
    ["The lesson of az-Zalzalah is…", "No deed is too small", ["Only big deeds count", "Deeds don't matter", "Only prayer counts"], "Good or evil."],
  ], ["az-Zalzalah 99"]),

  L("tafsir-tin-sharh", "At-Tin and ash-Sharh", [
    ["Best form", "By the fig and olive, Mount Sinai and this secure city: “We created man in the best form, then reduced him to the lowest of the low, except those who believe and do good” (at-Tin 95:4-6)."],
    ["The choice", "Your shape is a gift; your rank depends on faith and deeds."],
    ["The opened chest", "“Did We not expand your chest, remove your burden… and raise your mention?” (ash-Sharh 94:1-4)."],
    ["Ease with hardship", "“Indeed, with hardship comes ease; indeed, with hardship comes ease.” Then: when you finish, work hard in worship, and turn to your Lord."],
  ], [
    ["At-Tin says man was created in…", "The best form", ["A weak shape only", "Animal form", "No form"], "At-Tin 95:4."],
    ["Ash-Sharh repeats that with hardship comes…", "Ease", ["More hardship", "Nothing", "Punishment"], "Twice for certainty."],
    ["Who escapes “the lowest of the low”?", "Those who believe and do good", ["The rich", "The strong", "Everyone"], "At-Tin 95:6."],
  ], ["at-Tin 95", "ash-Sharh 94"]),

  L("tafsir-duha", "Ad-Duha", [
    ["The pause", "Revelation paused for a while and enemies said his Lord had left him. Allah swore by the morning light: “Your Lord has not forsaken you, nor is He displeased.”"],
    ["Better to come", "“The Hereafter is better for you than the first life, and your Lord will give you and you will be pleased.”"],
    ["Remember", "“Did He not find you an orphan and shelter you, find you lost and guide you, find you poor and enrich you?” (ad-Duha 93:6-8)."],
    ["So", "Don't oppress the orphan, don't repel the one who asks, and speak of your Lord's blessings."],
  ], [
    ["Ad-Duha was revealed when people claimed…", "Allah had left the Prophet ﷺ", ["He was rich", "He was a poet", "He would win"], "A pause in revelation."],
    ["Allah found him an orphan and…", "Sheltered him", ["Left him", "Punished him", "Ignored him"], "Ad-Duha 93:6."],
    ["Ad-Duha tells us to…", "Speak of Allah's blessings", ["Hide every blessing", "Repel askers", "Oppress orphans"], "Gratitude."],
  ], ["ad-Duha 93"]),

  L("tafsir-layl-shams", "Al-Layl and ash-Shams", [
    ["Different efforts", "By the night and day: “Your efforts are diverse” (al-Layl 92:4)."],
    ["Two paths", "Whoever gives, fears Allah and believes in the best, Allah eases him to ease. Whoever is stingy, thinks he needs no one and denies the best, is eased to hardship."],
    ["Purify the soul", "Ash-Shams: after eleven oaths, “successful is the one who purifies it, and lost is the one who corrupts it” (91:9-10)."],
    ["Thamud", "Thamud killed the she-camel sent as a sign, and were destroyed: arrogance against clear signs is ruin."],
  ], [
    ["The one who gives and fears Allah is eased toward…", "Ease", ["Hardship", "Poverty", "Loss"], "Al-Layl 92:5-7."],
    ["Ash-Shams says success is for the one who…", "Purifies the soul", ["Gets famous", "Corrupts it", "Sleeps"], "Ash-Shams 91:9."],
    ["Thamud were destroyed after they…", "Killed the she-camel", ["Fed the poor", "Prayed", "Travelled"], "Arrogance against signs."],
  ], ["al-Layl 92", "ash-Shams 91"]),

  L("tafsir-ala", "Al-A'la", [
    ["Glorify", "“Glorify the name of your Lord, the Most High”: we say Subḥāna rabbiyal-a'lā in sujud."],
    ["Created and guided", "He created and proportioned, measured and guided, and brought out pasture then made it dry stubble."],
    ["Who succeeds", "Successful is the one who purifies himself, remembers his Lord and prays. “But you prefer the life of this world, while the Hereafter is better and more lasting” (87:16-17)."],
    ["Recited often", "The Prophet ﷺ recited al-A'la and al-Ghashiyah in Jumu'ah and Eid (Sahih Muslim 878)."],
  ], [
    ["In sujud we say…", "Subḥāna rabbiyal-a'lā", ["Allahu akbar only", "Ameen", "Nothing"], "From al-A'la."],
    ["Al-A'la says the Hereafter is…", "Better and more lasting", ["Shorter", "Unimportant", "Like this world"], "Al-A'la 87:17."],
    ["Al-A'la is recited in…", "Jumu'ah and Eid", ["Only funerals", "Never in prayer", "Only at night"], "Sahih Muslim 878."],
  ], ["al-A'la 87", "Sahih Muslim 878"]),

  L("tafsir-naba", "An-Naba'", [
    ["The great news", "“About what are they asking one another? About the great news”: the Resurrection."],
    ["Signs around you", "The earth spread out, mountains as pegs, you in pairs, sleep for rest, night as a covering, day for living, rain from the clouds (78:6-16)."],
    ["The Day of Sorting", "It has an appointed time: the Trumpet is blown, the heavens open, and the Fire lies in wait for the transgressors."],
    ["The regret", "For the righteous: gardens and a gift. For the disbeliever: “I wish I were dust” (78:40)."],
  ], [
    ["The “great news” is…", "The Resurrection", ["A war", "A market", "The weather"], "An-Naba' 78:2."],
    ["An-Naba' calls the mountains…", "Pegs", ["Clouds", "Rivers", "Walls"], "An-Naba' 78:7."],
    ["The disbeliever will say…", "“I wish I were dust”", ["“I am pleased”", "“I won”", "Nothing"], "An-Naba' 78:40."],
  ], ["an-Naba' 78"]),

  L("tafsir-mulk", "Al-Mulk", [
    ["It intercedes", "“A surah of thirty verses interceded for a man until he was forgiven: Tabarakalladhi biyadihil-mulk” (Jami' at-Tirmidhi 2891). Read it every night."],
    ["The test", "“He created death and life to test which of you is best in deed” (67:2): best, not most."],
    ["Look again", "Look at the sky: do you see any flaw? Look again and again; your sight returns tired (67:3-4)."],
    ["Regret", "The people of the Fire will say: “If only we had listened or reasoned, we wouldn't be among the people of the Blaze” (67:10)."],
  ], [
    ["Al-Mulk intercedes for its reader until…", "He is forgiven", ["He is rich", "He sleeps", "Nothing"], "Jami' at-Tirmidhi 2891."],
    ["Life and death were created to test who is…", "Best in deed", ["Most in deed", "Richest", "Strongest"], "Al-Mulk 67:2."],
    ["The people of the Fire regret not having…", "Listened and reasoned", ["Been rich", "Travelled", "Eaten more"], "Al-Mulk 67:10."],
  ], ["al-Mulk 67", "Jami' at-Tirmidhi 2891"]),

  L("tafsir-kahf", "Al-Kahf: four stories, four trials", [
    ["Protection", "“Whoever memorises the first ten verses of al-Kahf is protected from the Dajjal” (Sahih Muslim 809). Many read the whole surah on Fridays."],
    ["Faith and wealth", "The young men of the cave held to their faith and Allah protected them for over three hundred years. The owner of two gardens boasted and lost everything."],
    ["Knowledge and power", "Musa learned humility from al-Khiḍr: there is always someone who knows more. Dhul-Qarnayn had great power and used it to help the weak, saying “this is a mercy from my Lord”."],
    ["Insha'Allah", "“Never say of anything, I will do it tomorrow, without: if Allah wills” (18:23-24)."],
  ], [
    ["The first ten verses of al-Kahf protect from…", "The Dajjal", ["Hunger", "Rain", "Exams"], "Sahih Muslim 809."],
    ["Musa's journey with al-Khiḍr teaches…", "Humility in knowledge", ["Pride", "Laziness", "Magic"], "Someone always knows more."],
    ["Al-Kahf 18:23-24 teaches us to say…", "Insha'Allah about the future", ["Nothing", "I'll do it for sure", "Maybe"], "If Allah wills."],
  ], ["al-Kahf 18", "Sahih Muslim 809"]),

  L("tafsir-luqman", "Luqman's advice to his son", [
    ["No shirk", "“O my son, do not associate anything with Allah: shirk is a great injustice” (Luqman 31:13)."],
    ["A mustard seed", "Even a deed the size of a mustard seed, in a rock or the heavens or the earth, Allah will bring it out (31:16)."],
    ["Pray and be patient", "“Establish the prayer, command good, forbid evil, and be patient with what befalls you” (31:17)."],
    ["Manners", "Don't turn your cheek away from people in pride, don't walk arrogantly, be moderate in your walk, and lower your voice (31:18-19)."],
  ], [
    ["Luqman called shirk…", "A great injustice", ["A small mistake", "Culture", "Fine"], "Luqman 31:13."],
    ["Luqman told his son to be patient and…", "Establish the prayer", ["Get rich", "Become famous", "Argue"], "Luqman 31:17."],
    ["Luqman advised his son to…", "Lower his voice", ["Shout", "Walk proudly", "Turn away from people"], "Luqman 31:19."],
  ], ["Luqman 31:12-19"]),

  L("tafsir-hujurat", "Al-Hujurat: manners of the community", [
    ["Check the news", "“If a sinful person brings you news, verify it” (49:6)."],
    ["Make peace", "“The believers are brothers, so make peace between your brothers” (49:10)."],
    ["Mock, label, suspect, spy, backbite", "Don't mock or use insulting nicknames; avoid much suspicion; don't spy; don't backbite: would you eat your dead brother's flesh? (49:11-12)."],
    ["Peoples and tribes", "“We made you peoples and tribes so that you may know one another. The most noble of you with Allah is the most righteous” (49:13)."],
  ], [
    ["When you hear news from an unreliable source, you…", "Verify it", ["Share it", "Believe it", "Add to it"], "Al-Hujurat 49:6."],
    ["Backbiting is compared to…", "Eating your dead brother's flesh", ["Drinking water", "Giving charity", "Nothing"], "Al-Hujurat 49:12."],
    ["The most noble with Allah is…", "The most righteous", ["The richest tribe", "The tallest", "The loudest"], "Al-Hujurat 49:13."],
  ], ["al-Hujurat 49:6-13"]),

  L("tafsir-furqan", "The servants of the Most Merciful", [
    ["How they walk and speak", "They walk on the earth humbly, and when the ignorant address them, they say words of peace (al-Furqan 25:63)."],
    ["Their nights and money", "They spend the night in sujud and standing, and when they spend they are neither wasteful nor stingy (25:64-67)."],
    ["What they avoid", "They don't call on another god, don't kill unjustly, don't commit zina, and don't witness falsehood (25:68-72)."],
    ["Their du'a", "“Our Lord, grant us from our spouses and children the comfort of our eyes, and make us leaders of the righteous” (25:74). Whoever repents, Allah replaces their sins with good deeds (25:70)."],
  ], [
    ["When the ignorant address them, they say…", "Words of peace", ["Insults", "Nothing ever", "Curses"], "Al-Furqan 25:63."],
    ["Al-Furqan 25:70 says the sins of those who repent are…", "Replaced with good deeds", ["Doubled", "Kept forever", "Shown to everyone"], "Allah's generosity."],
    ["They ask Allah for spouses and children who are…", "The comfort of their eyes", ["Rich", "Famous", "Many"], "Al-Furqan 25:74."],
  ], ["al-Furqan 25:63-77"]),

  L("tafsir-isra", "Al-Isra': the commandments", [
    ["Allah and parents", "Worship none but Him, be good to parents, and say to them a gracious word (17:23-24)."],
    ["Give, without waste", "Give relatives, the poor and the traveller their right; don't waste, and don't be tight-fisted or so open-handed you're left with nothing (17:26-29)."],
    ["Protect life and honour", "Don't kill your children for fear of poverty, don't even approach zina, and don't kill a soul unjustly (17:31-33)."],
    ["Trust and knowledge", "Don't approach the orphan's wealth, keep your promises, give full measure, don't follow what you have no knowledge of, and don't walk arrogantly (17:34-37)."],
  ], [
    ["Al-Isra' says about zina…", "Don't even approach it", ["It's fine in secret", "Only avoid it in Ramadan", "Nothing"], "Al-Isra' 17:32."],
    ["Killing children for fear of poverty is…", "Forbidden", ["Allowed", "Wise", "Recommended"], "Al-Isra' 17:31."],
    ["“Do not follow what you have no knowledge of” is in…", "Al-Isra' 17:36", ["Al-Fatihah", "An-Nas", "Al-Kawthar"], "Hearing, sight and heart will be asked."],
  ], ["al-Isra' 17:23-37"]),

  L("tafsir-muminun", "The successful believers", [
    ["Success", "“Successful indeed are the believers” (al-Mu'minun 23:1). Then come their qualities."],
    ["In prayer and speech", "Humble in their prayer, and turning away from idle talk."],
    ["Wealth and chastity", "They pay zakat and guard their chastity except with their spouses."],
    ["Trusts and prayers", "They keep their trusts and promises, and guard their prayers. They will inherit al-Firdaws, forever (23:8-11)."],
  ], [
    ["The successful believers are humble in…", "Their prayer", ["Their business only", "Nothing", "Their arguments"], "Al-Mu'minun 23:2."],
    ["The successful believers turn away from…", "Idle talk", ["Prayer", "Zakat", "Family"], "Al-Mu'minun 23:3."],
    ["They will inherit…", "Al-Firdaws", ["Wealth", "Kingdoms", "Fame"], "Al-Mu'minun 23:11."],
  ], ["al-Mu'minun 23:1-11"]),

  L("tafsir-yusuf", "Yusuf: the best of stories", [
    ["The dream and the well", "Yusuf dreamt of eleven stars, the sun and moon bowing to him. His brothers' envy led them to throw him into a well."],
    ["The test of desire", "In Egypt, the wife of the 'Aziz tried to seduce him. He said: “I seek refuge in Allah” (12:23), and chose prison over sin (12:33)."],
    ["Da'wah in prison", "In prison he called his fellow prisoners to tawhid before interpreting their dreams (12:39-40). Then he interpreted the king's dream and planned for the famine."],
    ["Forgiveness", "When his brothers stood before him, he said: “No blame on you today. May Allah forgive you” (12:92)."],
  ], [
    ["Yusuf's brothers threw him in the well out of…", "Envy", ["Love", "Fear of wolves", "Hunger"], "Their father loved him."],
    ["When tempted, Yusuf said…", "“I seek refuge in Allah”", ["“Later”", "“Yes”", "Nothing"], "Yusuf 12:23."],
    ["When he met his brothers in power, Yusuf…", "Forgave them", ["Jailed them", "Punished them", "Ignored them"], "Yusuf 12:92."],
  ], ["Yusuf 12"]),

  L("tafsir-maryam", "Maryam and 'Isa", [
    ["A surah named after a woman", "Surah Maryam is the only surah named after a woman: Maryam, chosen above the women of the worlds (Al 'Imran 3:42)."],
    ["Zakariyya's prayer", "Old Zakariyya prayed quietly for a child and was given Yahya: nothing is hard for Allah."],
    ["The birth", "Maryam gave birth to 'Isa under a palm tree, and was told to shake its trunk for fresh dates. The baby spoke from the cradle: “I am the servant of Allah; He gave me the Book and made me a prophet” (19:30)."],
    ["Our belief", "Muslims love and honour 'Isa and Maryam. 'Isa is a mighty messenger and a servant of Allah, not God or the son of God (19:35)."],
  ], [
    ["Surah Maryam is the only surah named after…", "A woman", ["An animal", "A city", "A battle"], "Maryam."],
    ["The first words of baby 'Isa were…", "“I am the servant of Allah”", ["“I am God”", "Nothing", "“I am a king”"], "Maryam 19:30."],
    ["Muslims believe 'Isa is…", "A messenger and servant of Allah", ["God", "The son of God", "Not a prophet"], "Maryam 19:35."],
  ], ["Maryam 19", "Al 'Imran 3:42"]),

  L("tafsir-rahman", "Ar-Rahman", [
    ["Taught the Qur'an", "“The Most Merciful taught the Qur'an, created man, and taught him clear speech” (55:1-4)."],
    ["The balance", "He set up the balance: “do not transgress in the balance, and weigh with justice” (55:8-9)."],
    ["Which of the favours?", "“So which of the favours of your Lord will you deny?” is repeated thirty-one times, after each blessing and warning."],
    ["The answer", "When the Prophet ﷺ recited it to the jinn, they answered each time: “None of Your favours, our Lord, do we deny; to You is all praise” (Jami' at-Tirmidhi 3291). Say it too."],
  ], [
    ["Ar-Rahman says the Most Merciful first…", "Taught the Qur'an", ["Built cities", "Sent armies", "Made gold"], "Ar-Rahman 55:2."],
    ["The repeated question in ar-Rahman is…", "“Which of the favours of your Lord will you deny?”", ["“Who are you?”", "“Where is the river?”", "“When is the Hour?”"], "Thirty-one times."],
    ["The jinn answered the question with…", "“None of Your favours do we deny”", ["Silence", "“All of them”", "Laughter"], "Jami' at-Tirmidhi 3291."],
  ], ["ar-Rahman 55", "Jami' at-Tirmidhi 3291"]),
]);
