// Month 5: Prayer, part two. Congregation, Jumu'ah, travel and illness, the voluntary prayers, Eid, and the funeral.
import { L } from "./kit.js";
import { B } from "./base.js";

export default {
  id: "m05", n: 5, title: "Prayer, part two", ar: "الصَّلَاة ٢", ic: "mosque", tone: "gold",
  blurb: "Praying together, Jumu'ah, travel and illness, witr and the night prayer, istikharah, Eid, and the funeral prayer.",
  lessons: [
    L("jamaah-virtue", "Praying together", [
      ["Twenty-seven times", "“Prayer in congregation is better than prayer alone by twenty-seven degrees” (Sahih al-Bukhari 645)."],
      ["Fajr and 'Isha", "“Whoever prays 'Isha in congregation, it is as if he prayed half the night; and whoever prays Fajr in congregation, it is as if he prayed the whole night” (Sahih Muslim 656)."],
      ["Walking to the mosque", "Every step to the mosque raises a degree and removes a sin (Sahih Muslim 666). The angels pray for you while you wait for the prayer."],
      ["At home too", "If you can't reach the mosque, pray in congregation at home with family or friends: the reward of jama'ah is still there."],
    ], [
      ["Congregational prayer is better than praying alone by…", "Twenty-seven degrees", ["Two degrees", "Ten degrees", "No difference"], "Sahih al-Bukhari 645."],
      ["Praying Fajr and 'Isha in congregation is like…", "Praying the whole night", ["Fasting a year", "One rak'ah", "Nothing special"], "Sahih Muslim 656."],
      ["Each step to the mosque…", "Raises a degree and removes a sin", ["Is just exercise", "Is makruh", "Means nothing"], "Sahih Muslim 666."],
    ], ["Sahih al-Bukhari 645", "Sahih Muslim 656", "Sahih Muslim 666"]),

    L("jamaah-imam", "Who leads the prayer", [
      ["The best reciter", "“The one who leads people should be the best reciter of the Book of Allah; if equal, the most knowledgeable of the Sunnah” (Sahih Muslim 673). The house owner and the appointed imam have priority in their place."],
      ["Conditions (Maliki)", "A Muslim, male, adult, sane, who knows the rules of prayer and can recite al-Fatihah correctly."],
      ["Keep it light", "“When one of you leads people, let him make it light, for among them are the weak, the sick and the elderly” (Sahih al-Bukhari 703)."],
      ["Respect the imam", "Don't argue with the imam during prayer. Correct a mistake in recitation gently, and if he forgets an action, say SubhanAllah."],
    ], [
      ["Who should lead the prayer first?", "The best reciter of the Qur'an", ["The oldest", "The richest", "The tallest"], "Sahih Muslim 673."],
      ["The imam should make the prayer…", "Light, for the weak and elderly", ["As long as possible", "Silent always", "Without ruku'"], "Sahih al-Bukhari 703."],
      ["To alert the imam to a forgotten action, a man says…", "SubhanAllah", ["Hey!", "Stop!", "Nothing"], "Women clap lightly."],
    ], ["Sahih Muslim 673", "Sahih al-Bukhari 703"]),

    L("jamaah-rows", "Straight rows, joined hearts", [
      ["Straighten", "“Straighten your rows, for straightening the rows is part of completing the prayer” (Sahih al-Bukhari 723)."],
      ["Close the gaps", "Stand shoulder to shoulder and foot to foot, fill the front rows first, and don't leave gaps for Satan."],
      ["Order", "Men in front, then boys, then women, with women's best rows at the back (Sahih Muslim 440). Two people pray side by side, the follower on the imam's right."],
      ["Hearts follow bodies", "“Straighten your rows, or Allah will cause division between your hearts” (Sahih al-Bukhari 717)."],
    ], [
      ["Straightening the rows is part of…", "Completing the prayer", ["Nothing", "A different religion", "Only Jumu'ah"], "Sahih al-Bukhari 723."],
      ["When two pray together, the follower stands…", "On the imam's right", ["Behind, far away", "On the left", "In front"], "Side by side."],
      ["Crooked rows can lead to…", "Division between hearts", ["More reward", "Nothing", "Better sound"], "Sahih al-Bukhari 717."],
    ], ["Sahih al-Bukhari 717", "Sahih al-Bukhari 723", "Sahih Muslim 440"]),

    L("jamaah-following", "Following the imam", [
      ["The imam is to be followed", "“The imam is appointed to be followed. When he says Allahu akbar, say Allahu akbar; when he bows, bow” (Sahih al-Bukhari 722)."],
      ["Don't race him", "“Does the one who raises his head before the imam not fear that Allah will turn his head into a donkey's?” (Sahih al-Bukhari 691)."],
      ["After, not with", "Move after the imam has completed his movement, not at the same moment and not before. You will not finish the prayer any sooner."],
      ["If he errs", "If the imam stands for a fifth rak'ah, say SubhanAllah and don't follow him into it; wait seated and finish with him."],
    ], [
      ["The imam is appointed to be…", "Followed", ["Raced", "Ignored", "Corrected loudly"], "Sahih al-Bukhari 722."],
      ["Rising before the imam is warned against with the image of…", "A donkey's head", ["A lion", "A bird", "A fish"], "Sahih al-Bukhari 691."],
      ["If the imam stands for an extra rak'ah, you…", "Say SubhanAllah and don't follow", ["Follow him", "Leave", "Laugh"], "Wait and finish with him."],
    ], ["Sahih al-Bukhari 691", "Sahih al-Bukhari 722"]),

    L("jamaah-latecomer", "Arriving late (the masbuq)", [
      ["Walk calmly", "“When you hear the iqamah, walk to the prayer calmly. Pray what you catch and complete what you missed” (Sahih al-Bukhari 636)."],
      ["Join as you find him", "Say the opening takbir standing, then join the imam in whatever position he is in, even sujud."],
      ["When a rak'ah counts", "If you join before the imam rises from ruku' and bow with him, you have caught that rak'ah. If not, the rak'ah must be made up."],
      ["Completing", "When the imam says the salam, don't say it with him; stand and complete the rak'ahs you missed, then end with your own salam."],
    ], [
      ["When you hear the iqamah, you should…", "Walk calmly", ["Run", "Shout", "Wait outside"], "Sahih al-Bukhari 636."],
      ["You've caught a rak'ah if you…", "Bow with the imam before he rises from ruku'", ["Arrive during sujud", "Arrive at the salam", "Hear the adhan"], "The ruku' is the measure."],
      ["When the imam ends with the salam, the latecomer…", "Stands to complete what he missed", ["Also ends", "Leaves", "Starts again"], "Then his own salam."],
    ], ["Sahih al-Bukhari 636", "Sunan Abi Dawud 893"]),

    L("jumuah-virtue", "Friday: the best day", [
      ["The best day", "“The best day on which the sun rises is Friday: on it Adam was created, on it he entered Paradise, and on it the Hour will come” (Sahih Muslim 854)."],
      ["An hour of answers", "There is an hour on Friday in which a Muslim asks Allah for good and is given it (Sahih al-Bukhari 935). Many scholars hope for it in the last hour before Maghrib."],
      ["Its sunnahs", "Bathe, wear your best clothes and perfume (brothers), go early, read Surah al-Kahf, and send many salawat on the Prophet ﷺ."],
      ["Simrah reminds you", "My Deen reminds you to read al-Kahf through Friday until you tap “I've recited it”."],
    ], [
      ["Which day is the best day of the week?", "Friday", ["Monday", "Sunday", "Saturday"], "Sahih Muslim 854."],
      ["Many scholars hope for Friday's hour of answers…", "In the last hour before Maghrib", ["At midnight", "At sunrise only", "Never"], "Make du'a then."],
      ["Which surah is read on Friday?", "Al-Kahf", ["Al-Fil", "Al-Masad", "Quraysh"], "A light between two Fridays."],
    ], ["al-Jumu'ah 62:9-10", "Sahih Muslim 854", "Sahih al-Bukhari 935"]),

    L("jumuah-rules", "Who must attend Jumu'ah", [
      ["An obligation", "“O you who believe, when the call is made for the prayer on Friday, hasten to the remembrance of Allah and leave trade” (al-Jumu'ah 62:9)."],
      ["Who (Maliki)", "Obligatory on every free, adult, sane Muslim man who lives in or near the town, with no valid excuse such as illness or travel."],
      ["Don't miss three", "“Whoever misses three Jumu'ahs out of negligence, Allah seals his heart” (Sunan Abi Dawud 1052)."],
      ["Others may attend", "Women, travellers and boys aren't required to attend, but if they do, Jumu'ah counts in place of Dhuhr. Those who don't attend pray Dhuhr."],
    ], [
      ["Jumu'ah is obligatory on…", "Adult Muslim men in the town without excuse", ["Everyone including children", "Only imams", "Only women"], "The Maliki conditions."],
      ["Missing three Jumu'ahs out of negligence…", "Seals the heart", ["Is fine", "Is a sunnah", "Means nothing"], "Sunan Abi Dawud 1052."],
      ["If a woman attends Jumu'ah, she…", "Doesn't pray Dhuhr as well", ["Must still pray Dhuhr", "Sins", "Prays four"], "Jumu'ah replaces Dhuhr."],
    ], ["al-Jumu'ah 62:9", "Sunan Abi Dawud 1052"]),

    L("jumuah-khutbah", "The sermon: come early and listen", [
      ["Come early", "Going in the first hour is like offering a camel, then a cow, a ram, a hen and an egg; when the imam comes out, the angels close their records and listen (Sahih al-Bukhari 881)."],
      ["Silence", "“If you say to your companion 'be quiet' while the imam is speaking, you have spoken idly” (Sahih al-Bukhari 934). Phones away."],
      ["Greeting the mosque (Maliki)", "In the Maliki school, once the imam has sat on the minbar, you sit without praying the two rak'ahs of greeting. Other schools pray two light rak'ahs."],
      ["Then two rak'ahs", "Jumu'ah is two rak'ahs recited aloud after the two khutbahs, in place of Dhuhr."],
    ], [
      ["Arriving in the first hour is like offering…", "A camel", ["An egg", "Nothing", "A coin"], "Sahih al-Bukhari 881."],
      ["Telling someone “be quiet” during the khutbah…", "Is idle talk", ["Is rewarded", "Is required", "Is fine"], "Sahih al-Bukhari 934."],
      ["In the Maliki school, arriving after the imam sits on the minbar, you…", "Sit without praying", ["Pray four rak'ahs", "Leave", "Pray loudly"], "Other schools pray two light rak'ahs."],
    ], ["Sahih al-Bukhari 881", "Sahih al-Bukhari 934"]),

    B["salah-travel"],

    L("salah-sick", "Praying when ill", [
      ["As you are able", "“Pray standing; if you can't, sitting; if you can't, on your side” (Sahih al-Bukhari 1117)."],
      ["Bowing and prostrating", "If you can't bow or prostrate, lower your head, a little for ruku' and more for sujud. Don't put a pillow on the floor to prostrate on."],
      ["Purity", "If wudu is hard, ask for help or use tayammum. A patient with a catheter or constant leak prays as they are, after cleaning what they can."],
      ["Don't leave it", "As long as the mind is present, prayer remains due. The reward of the deeds you used to do when healthy continues while you are sick (Sahih al-Bukhari 2996)."],
    ], [
      ["If you can't stand, you pray…", "Sitting", ["Not at all", "Later", "Silently in your heart only"], "Sahih al-Bukhari 1117."],
      ["If you can't prostrate, you…", "Lower your head more than for ruku'", ["Skip it", "Clap", "Stand"], "As you are able."],
      ["When a regular worshipper falls sick, their usual reward…", "Continues", ["Stops", "Halves", "Is lost"], "Sahih al-Bukhari 2996."],
    ], ["Sahih al-Bukhari 1117", "Sahih al-Bukhari 2996", "at-Taghabun 64:16"]),

    L("salah-voluntary", "The sunnah prayers around the five", [
      ["Better than the world", "“The two rak'ahs before Fajr are better than the world and all it contains” (Sahih Muslim 725). The Maliki school calls them the raghibah."],
      ["A house in Paradise", "“Whoever prays twelve voluntary rak'ahs in a day and night, a house is built for him in Paradise” (Sahih Muslim 728)."],
      ["Around the prayers", "Pray before and after Dhuhr, before Asr, after Maghrib and after 'Isha. The Maliki school encourages these without fixing their number."],
      ["At home", "“The best prayer of a man is in his house, except the obligatory prayers” (Sahih al-Bukhari 731). It fills the home with blessing."],
    ], [
      ["The two rak'ahs before Fajr are better than…", "The world and all it contains", ["One day", "A coin", "Nothing"], "Sahih Muslim 725."],
      ["Twelve voluntary rak'ahs a day earn…", "A house in Paradise", ["A car", "A degree", "Nothing"], "Sahih Muslim 728."],
      ["The best place for voluntary prayers is…", "At home", ["Only in the mosque", "On the street", "In the market"], "Sahih al-Bukhari 731."],
    ], ["Sahih Muslim 725", "Sahih Muslim 728"]),

    L("salah-witr", "Shaf' and witr", [
      ["Witr", "“Allah is Witr (One) and loves the witr” (Sunan Abi Dawud 1416). In the Maliki school, witr is a confirmed sunnah, never to be left."],
      ["How (Maliki)", "After 'Isha, pray two rak'ahs (shaf') and end with the salam, then one rak'ah (witr) on its own."],
      ["What to recite", "In the shaf': al-A'la, then al-Kafirun. In the witr: al-Ikhlas, al-Falaq and an-Nas."],
      ["Best at night's end", "If you wake for the night prayer, make witr the last thing you pray. If not sure you'll wake, pray it before sleeping."],
    ], [
      ["In the Maliki school, witr is…", "A confirmed sunnah", ["Obligatory", "Disliked", "Optional and rare"], "Never leave it."],
      ["The Maliki witr is…", "One rak'ah after two (shaf')", ["Three joined with one tashahhud", "Eleven always", "Before Fajr only"], "Two, salam, then one."],
      ["In the witr rak'ah you recite…", "Al-Ikhlas, al-Falaq and an-Nas", ["Al-Baqarah", "Yasin", "Al-Kahf"], "After al-Fatihah."],
    ], ["Sunan Abi Dawud 1416", "Muwatta' Malik"]),

    L("salah-duha", "The forenoon prayer (duha)", [
      ["Charity for every joint", "Every morning, charity is due for each of your joints. Two rak'ahs of duha suffice for it all (Sahih Muslim 720)."],
      ["When", "From when the sun has risen a spear's length (about fifteen minutes after sunrise) until shortly before Dhuhr. Best when the heat rises."],
      ["How many", "At least two rak'ahs; the Prophet ﷺ prayed four, and eight on the day of the conquest of Makkah."],
      ["For students", "A short duha before work or lectures is a beautiful start: two minutes that cover your daily charity."],
    ], [
      ["Two rak'ahs of duha cover…", "The charity due for every joint", ["Zakat", "Hajj", "Nothing"], "Sahih Muslim 720."],
      ["Duha begins…", "About fifteen minutes after sunrise", ["At midnight", "After Asr", "At Fajr"], "Until just before Dhuhr."],
      ["The minimum of duha is…", "Two rak'ahs", ["Ten rak'ahs", "One rak'ah", "Twenty rak'ahs"], "Pray more if you can."],
    ], ["Sahih Muslim 720", "Sahih Muslim 721"]),

    L("salah-night", "The night prayer (qiyam al-layl)", [
      ["After the obligatory", "“The best prayer after the obligatory prayers is the night prayer” (Sahih Muslim 1163)."],
      ["Allah descends", "In the last third of every night, Allah says: “Who is calling upon Me that I may answer him? Who is asking of Me that I may give him?” (Sahih al-Bukhari 1145)."],
      ["How", "In twos, ending with witr. The Prophet ﷺ usually prayed eleven rak'ahs, long and beautiful (Sahih al-Bukhari 1147)."],
      ["Start small", "Two rak'ahs before Fajr, or before sleeping, then grow. Set an alarm twenty minutes before Fajr."],
    ], [
      ["The best prayer after the obligatory ones is…", "The night prayer", ["Duha", "Eid", "None"], "Sahih Muslim 1163."],
      ["Allah calls out to those asking in…", "The last third of the night", ["The afternoon", "The market", "Only Ramadan"], "Sahih al-Bukhari 1145."],
      ["The Prophet ﷺ usually prayed how many rak'ahs at night?", "Eleven", ["Three", "Forty", "Two"], "Sahih al-Bukhari 1147."],
    ], ["al-Muzzammil 73:1-4", "Sahih Muslim 1163", "Sahih al-Bukhari 1145"]),

    L("salah-mosque", "The mosque and its manners", [
      ["Greet it", "“When one of you enters the mosque, let him pray two rak'ahs before sitting” (Sahih al-Bukhari 444)."],
      ["Entering and leaving", "Enter with the right foot saying: Allahumma iftah li abwaba rahmatik. Leave with the left saying: Allahumma inni as'aluka min fadlik (Sahih Muslim 713)."],
      ["Respect", "No loud talk, trading or announcing lost things inside. Keep it clean and fragrant, and switch your phone to silent."],
      ["The house of Allah", "The most beloved places to Allah are the mosques (Sahih Muslim 671). Sitting in the mosque waiting for prayer counts as being in prayer."],
    ], [
      ["When entering a mosque you first…", "Pray two rak'ahs before sitting", ["Sleep", "Eat", "Announce things"], "Sahih al-Bukhari 444 (outside the Maliki Jumu'ah exception)."],
      ["You enter the mosque with…", "The right foot", ["The left foot", "Either", "A jump"], "And leave with the left."],
      ["The most beloved places to Allah are…", "The mosques", ["Markets", "Stadiums", "Palaces"], "Sahih Muslim 671."],
    ], ["Sahih al-Bukhari 444", "Sahih Muslim 713", "Sahih Muslim 671"]),

    L("salah-istikharah", "Istikharah: asking Allah to choose", [
      ["For every decision", "Jabir said the Prophet ﷺ taught them istikharah in all matters as he taught them a surah of the Qur'an (Sahih al-Bukhari 1162)."],
      ["How", "Pray two voluntary rak'ahs, then say the du'a: Allahumma inni astakhiruka bi'ilmik… naming your matter where it says “hadhal-amr”."],
      ["No dream required", "You don't need a dream or a sign. Make the decision that seems best after istikharah and advice; if it is good, Allah eases it, and if not, He turns it away."],
      ["Consult people too", "Istikharah with Allah and consultation with people: a choice of course, job or spouse needs both."],
    ], [
      ["Istikharah is…", "Two rak'ahs and a du'a asking Allah to choose", ["A dream", "Fortune telling", "Fasting"], "Sahih al-Bukhari 1162."],
      ["After istikharah, must you see a dream?", "No", ["Yes", "Always green", "Three dreams"], "Act on what seems best and Allah eases it."],
      ["Alongside istikharah you should…", "Seek advice from wise people", ["Ask a fortune-teller", "Flip a coin", "Do nothing"], "Shura (consultation)."],
    ], ["Sahih al-Bukhari 1162", "Ali 'Imran 3:159"]),

    L("salah-eid", "The Eid prayers", [
      ["A confirmed sunnah", "In the Maliki school, the Eid prayer is a confirmed sunnah, prayed in the morning, ideally on an open prayer ground (musalla), with no adhan or iqamah."],
      ["The takbirs (Maliki)", "Two rak'ahs: seven takbirs in the first, counting the opening one, and six in the second, besides the takbir of standing up. Then the recitation, aloud."],
      ["Then the khutbah", "The imam gives the sermon after the prayer. Eat dates before going on Eid al-Fitr (Sahih al-Bukhari 953); on Eid al-Adha, eat after the prayer from your sacrifice."],
      ["Sunnahs of the day", "Bathe, wear your best, say the takbir on the way, go one way and return another, and greet: Taqabbalallahu minna wa minkum."],
    ], [
      ["In the Maliki school, the first rak'ah of Eid has…", "Seven takbirs, counting the opening one", ["Three", "Twelve", "None"], "Six in the second besides the standing one."],
      ["On Eid al-Fitr you eat before the prayer…", "Dates", ["Nothing", "Meat only", "After the prayer only"], "Sahih al-Bukhari 953."],
      ["The Eid khutbah comes…", "After the prayer", ["Before the prayer", "The night before", "Never"], "Unlike Jumu'ah."],
    ], ["Sahih al-Bukhari 953", "Sahih al-Bukhari 956"]),

    L("salah-eclipse-rain", "Eclipse and rain prayers", [
      ["Signs, not omens", "“The sun and moon are two signs of Allah; they do not eclipse for anyone's death or life. When you see it, pray and make du'a” (Sahih al-Bukhari 1044)."],
      ["The eclipse prayer", "Two rak'ahs, each with two standings, two recitations and two ruku's, long and humble, followed by remembrance, charity and seeking forgiveness."],
      ["Praying for rain (istisqa')", "When rain is late, the people go out humbly to the prayer ground, pray two rak'ahs, and the imam gives a sermon and du'a. Repentance and charity come first."],
      ["For farmers", "In the north, where the rains decide the harvest, istisqa' joins the community in humility. Also say when it rains: Allahumma sayyiban nafi'a (Sahih al-Bukhari 1032)."],
    ], [
      ["Eclipses happen because of…", "Allah's signs, not anyone's death", ["A king's death", "Bad luck", "Magic"], "Sahih al-Bukhari 1044."],
      ["Each rak'ah of the eclipse prayer has…", "Two ruku's", ["No ruku'", "One sujud", "Five ruku's"], "Two standings and two bows."],
      ["When it rains, you can say…", "Allahumma sayyiban nafi'a", ["Nothing", "Bad luck!", "Go away!"], "Sahih al-Bukhari 1032."],
    ], ["Sahih al-Bukhari 1044", "Sahih al-Bukhari 1032"]),

    L("janazah-dying", "Visiting the sick, and the dying", [
      ["Visit them", "“Whoever visits a sick person is in the harvest of Paradise until he returns” (Sahih Muslim 2568). Keep the visit short and make du'a for them."],
      ["La ilaha illallah", "“Prompt your dying ones with la ilaha illallah” (Sahih Muslim 916): gently remind them, without pressing."],
      ["At death", "Close the eyes, make du'a for them, cover the body, and hurry with washing and burial. Pay their debts from their estate quickly."],
      ["Patience", "Say: Inna lillahi wa inna ilayhi raji'un, Allahumma'jurni fi musibati wakhluf li khayran minha (Sahih Muslim 918). Crying is mercy; wailing and tearing clothes are forbidden."],
    ], [
      ["Visiting the sick puts you…", "In the harvest of Paradise", ["In danger", "In debt", "Nowhere"], "Sahih Muslim 2568."],
      ["The dying are gently reminded of…", "La ilaha illallah", ["Their money", "Their mistakes", "Their enemies"], "Sahih Muslim 916."],
      ["Crying at a death is…", "A mercy, allowed", ["Forbidden", "Shirk", "Required loudly"], "Wailing is what's forbidden."],
    ], ["Sahih Muslim 916", "Sahih Muslim 918", "al-Baqarah 2:155-157"]),

    L("janazah-washing", "Washing and shrouding", [
      ["Who washes", "Men wash men, women wash women. A husband and wife may wash each other. Children may be washed by either."],
      ["How", "With intention and gentleness: remove impurity, give wudu, then wash the body an odd number of times with water and lotus or soap, camphor in the last wash (Sahih al-Bukhari 1253). Keep the 'awrah covered."],
      ["Shrouding", "White cloth, an odd number of pieces: three for a man, five for a woman is recommended. Not expensive or showy."],
      ["The martyr", "One killed in battle for Allah is not washed or prayed over in the Maliki school; he is buried in his clothes."],
    ], [
      ["Who may wash a deceased wife?", "Her husband, or women", ["Any man", "Only a stranger", "Nobody"], "Spouses may wash each other."],
      ["The shroud is preferably…", "White, an odd number of pieces", ["Gold-coloured", "Black", "Expensive silk"], "Simple and clean."],
      ["In the last wash, it is sunnah to add…", "Camphor", ["Salt", "Sugar", "Ink"], "Sahih al-Bukhari 1253."],
    ], ["Sahih al-Bukhari 1253", "Sahih al-Bukhari 1264"]),

    L("janazah-prayer", "The funeral prayer (Maliki)", [
      ["A communal duty", "Praying over a Muslim who has died is a fard kifayah. Whoever attends until the prayer is done has a qirat of reward, and until burial two, each like a mountain (Sahih al-Bukhari 1325)."],
      ["How (Maliki)", "Stand with the intention, four takbirs, raising the hands only at the first. After each takbir, make du'a for the deceased. In the Maliki school al-Fatihah is not recited; other schools recite it after the first."],
      ["The du'a", "Allahummaghfir lahu warhamhu wa 'afihi wa'fu 'anhu… (Sahih Muslim 963). For a child, ask that he be a reward and intercessor for his parents."],
      ["End", "After the fourth takbir, end with one salam. There is no ruku' or sujud."],
    ], [
      ["How many takbirs in the funeral prayer?", "Four", ["Two", "Seven", "Ten"], "Then one salam."],
      ["In the Maliki school, after each takbir you…", "Make du'a for the deceased", ["Recite al-Baqarah", "Bow", "Prostrate"], "Al-Fatihah isn't recited in the Maliki view."],
      ["Attending until burial earns…", "Two qirats, like mountains", ["Nothing", "A coin", "One good deed"], "Sahih al-Bukhari 1325."],
    ], ["Sahih al-Bukhari 1325", "Sahih Muslim 963"]),

    L("janazah-burial", "Burial, mourning and visiting graves", [
      ["Hurry", "“Hurry with the funeral” (Sahih al-Bukhari 1315). Lay the body on its right side facing the qiblah, saying: Bismillah wa 'ala millati rasulillah."],
      ["Simple graves", "Graves are raised only a little, not built up, plastered or decorated. Pray for the deceased after burial: ask Allah to keep him firm, for he is being questioned now (Sunan Abi Dawud 3221)."],
      ["Mourning", "Mourning is up to three days, except a widow's 'iddah of four months and ten days (al-Baqarah 2:234). Bring food to the family of the deceased (Sunan Abi Dawud 3132)."],
      ["Visiting graves", "“Visit the graves, for they remind you of the Hereafter” (Sahih Muslim 976). Greet them: As-salamu 'alaykum ahlad-diyar… and pray for them."],
    ], [
      ["The deceased is laid in the grave…", "On the right side facing the qiblah", ["On the back facing up", "Sitting", "Any way"], "With bismillah."],
      ["A widow's mourning period ('iddah) is…", "Four months and ten days", ["Three days", "One year", "Forty days"], "Al-Baqarah 2:234."],
      ["Visiting graves reminds you of…", "The Hereafter", ["Nothing", "Bad luck", "Business"], "Sahih Muslim 976."],
    ], ["Sahih al-Bukhari 1315", "Sunan Abi Dawud 3221", "Sahih Muslim 976"]),
  ],
};
