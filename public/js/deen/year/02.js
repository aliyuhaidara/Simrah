// Month 2: The Shari'a and seeking knowledge. Where rulings come from, the Qur'an and hadith, and Imam Malik's school.
import { L } from "./kit.js";
import { B } from "./base.js";

export default {
  id: "m02", n: 2, title: "The Shari'a and knowledge", ar: "الشَّرِيعَةُ وَالْعِلْم", ic: "scale", tone: "blue",
  blurb: "Seeking knowledge, the sources of the Shari'a, the Qur'an and hadith, Imam Malik and his school.",
  lessons: [
    L("knowledge-virtue", "The virtue of seeking knowledge", [
      ["The first word", "The first word revealed was Iqra': read (al-'Alaq 96:1). Allah told His Prophet ﷺ to ask: “My Lord, increase me in knowledge” (Ta-Ha 20:114)."],
      ["A sign of good", "“When Allah wants good for someone, He gives him understanding of the religion” (Sahih al-Bukhari 71)."],
      ["A road to Paradise", "“Whoever takes a path seeking knowledge, Allah makes easy for him a path to Paradise” (Sahih Muslim 2699)."],
      ["Rewards that continue", "When a person dies, their deeds end except three: continuing charity, beneficial knowledge, and a righteous child who prays for them (Sahih Muslim 1631). Teaching others keeps your reward flowing."],
    ], [
      ["The first word of the Qur'an revealed was…", "Iqra' (read)", ["Pray", "Fight", "Sleep"], "Al-'Alaq 96:1."],
      ["“Whoever takes a path seeking knowledge…”", "Allah eases for him a path to Paradise", ["Will be rich", "Will be famous", "Must travel abroad"], "Sahih Muslim 2699."],
      ["Which deed continues after death?", "Beneficial knowledge you left behind", ["Your phone contacts", "Your clothes", "Your house paint"], "Sahih Muslim 1631."],
    ], ["Ta-Ha 20:114", "Sahih al-Bukhari 71", "Sahih Muslim 2699"]),

    L("knowledge-fard", "What every Muslim must learn", [
      ["An obligation", "“Seeking knowledge is an obligation on every Muslim” (Sunan Ibn Majah 224), man and woman."],
      ["Fard 'ayn", "What you personally need: the basics of belief, how to purify yourself, pray and fast, and the rules of anything you do. A trader must know the rules of trade; a married person the rights of marriage."],
      ["Fard kifayah", "Knowledge the community needs some people to master: detailed fiqh, medicine, engineering, teaching. If enough do it, the rest are free of sin."],
      ["Start where you are", "Deen Academy follows this order: first belief, then purification and prayer, then fasting, zakat and Hajj, then family, money and character."],
    ], [
      ["Seeking knowledge is an obligation on…", "Every Muslim, man and woman", ["Only imams", "Only men", "Only the rich"], "Sunan Ibn Majah 224."],
      ["Knowing how to pray correctly is…", "Fard 'ayn: required of each person", ["Fard kifayah", "Optional", "Only for scholars"], "Everyone prays, so everyone must know how."],
      ["A Muslim doctor in a town fulfils a…", "Fard kifayah for the community", ["Sin", "Makruh act", "Nothing"], "Communal obligations."],
    ], ["Sunan Ibn Majah 224", "at-Tawbah 9:122"]),

    L("knowledge-adab", "Manners of a student", [
      ["Intention first", "Learn to please Allah, remove your own ignorance and benefit others, not to argue or show off. Warnings are severe for those who learn to impress people (Sunan Ibn Majah, the chapter on acting on knowledge)."],
      ["Respect the teacher", "Imam Malik's mother told him: learn your teacher's manners before his knowledge. Ash-Shafi'i turned pages gently in front of Malik out of respect."],
      ["Act on it", "Knowledge is a proof for you or against you. Ask about each thing: how do I live it today?"],
      ["Keep going", "Little and constant is better than a lot and stopping. “The most beloved deeds to Allah are the most regular, even if small” (Sahih al-Bukhari 6464)."],
    ], [
      ["What did Imam Malik's mother tell him to learn first?", "His teacher's manners", ["Poetry", "Trade", "Fighting"], "Adab before knowledge."],
      ["The best study habit according to the hadith is…", "Small but regular", ["Huge but rare", "Only before exams", "Only in Ramadan"], "Sahih al-Bukhari 6464."],
      ["Learning religion to show off is…", "Severely warned against", ["Recommended", "A sunnah", "Fine"], "Sincerity matters."],
    ], ["Sahih al-Bukhari 6464", "al-Mujadilah 58:11"]),

    B["shariah-meaning"],
    B["shariah-sources"],
    B["shariah-rulings"],

    L("shariah-doubtful", "Clear, forbidden, and in between", [
      ["The famous hadith", "“The halal is clear and the haram is clear, and between them are doubtful matters that many people do not know” (Sahih al-Bukhari 52, Sahih Muslim 1599)."],
      ["Protecting yourself", "“Whoever avoids the doubtful matters has protected his religion and his honour.” Like a shepherd who grazes near a private field: he may soon stray into it."],
      ["The heart", "The same hadith ends: “There is a piece of flesh in the body; if it is sound, the whole body is sound… it is the heart.”"],
      ["In practice", "When unsure about a job, a product or a deal, ask someone knowledgeable, and if still unsure, leave it. “Leave what makes you doubt for what does not” (Sunan at-Tirmidhi 2518)."],
    ], [
      ["Avoiding doubtful matters protects…", "Your religion and your honour", ["Only your money", "Nothing", "Only your health"], "Bukhari 52, Muslim 1599."],
      ["The hadith compares going near doubtful things to…", "A shepherd grazing near a private field", ["A bird flying", "A river", "A market"], "He may stray into it."],
      ["“Leave what makes you doubt for what does not” is in…", "Sunan at-Tirmidhi 2518", ["The Bible", "A proverb only", "Unknown"], "The hadith of al-Hasan ibn 'Ali."],
    ], ["Sahih al-Bukhari 52", "Sahih Muslim 1599", "Sunan at-Tirmidhi 2518"]),

    B["shariah-maqasid"],

    L("knowledge-intention", "Intention: the soul of every deed", [
      ["The first hadith", "“Actions are only by intentions, and every person gets what they intended” (Sahih al-Bukhari 1). Scholars place it first because it applies to everything."],
      ["Two people, one act", "Two students revise the same notes. One wants to show off; the other wants to serve his people and please Allah. Only the second is rewarded beyond the exam."],
      ["Where it lives", "The intention is in the heart. In the Maliki school you don't need to say it aloud for prayer or wudu; what matters is that you mean it."],
      ["Renew it", "Before study, work, sleep or food, renew a good intention: strength to obey Allah, to provide for family, to benefit people."],
    ], [
      ["Where is the intention?", "In the heart", ["On the tongue only", "In a book", "In the mosque only"], "Saying it aloud is not required in the Maliki school."],
      ["Which hadith do many scholars place first in their books?", "Actions are by intentions", ["The hadith of the camel", "The hadith of the Dajjal", "The hadith of the scale"], "Sahih al-Bukhari 1."],
      ["Eating can be rewarded when…", "You intend strength to obey Allah", ["You eat a lot", "You eat alone", "Never"], "Good intentions turn habits into worship."],
    ], ["Sahih al-Bukhari 1", "al-Bayyinah 98:5"]),

    L("quran-revelation", "How the Qur'an came to us", [
      ["Over 23 years", "The Qur'an was revealed bit by bit over about 23 years, beginning in Ramadan on Laylat al-Qadr (al-Qadr 97:1), so hearts could take it in and act on it."],
      ["Makkan and Madinan", "Makkan surahs mostly build belief: Allah, the Hereafter, the prophets. Madinan surahs add laws for worship, family, money and society."],
      ["Written and memorised", "It was memorised by many Companions and written down as it came. Abu Bakr had it gathered into one copy; 'Uthman had copies sent to the main cities."],
      ["114 surahs", "The Qur'an has 114 surahs and 6,236 verses, divided into 30 juz' and 60 hizb for reading. Many Nigerian children memorise it in the tsangaya and Islamiyya schools."],
    ], [
      ["Over how many years was the Qur'an revealed?", "About 23", ["One night", "Three", "Fifty"], "From the first revelation to the Prophet's death."],
      ["Who had the Qur'an gathered into one copy first?", "Abu Bakr", ["Mu'awiyah", "Harun ar-Rashid", "Salah ad-Din"], "After the battle of Yamamah."],
      ["Laws on family and money are mostly in the…", "Madinan surahs", ["Makkan surahs", "Last juz only", "Introduction"], "Madinah was the first Muslim society."],
    ], ["al-Qadr 97:1", "al-Isra' 17:106", "al-Hijr 15:9"]),

    L("quran-understanding", "Understanding the Qur'an", [
      ["Made for reflection", "“A blessed Book We sent down to you, that they may reflect on its verses” (Sad 38:29). Reading with understanding is part of worship."],
      ["Tafsir", "Tafsir explains the Qur'an: first by the Qur'an itself, then by the Sunnah, then by the Companions, then by the Arabic language. Well-known tafsirs include Ibn Kathir, at-Tabari and al-Qurtubi (a Maliki)."],
      ["Not by guesswork", "Explaining Allah's words by mere opinion without knowledge is not allowed. Use a reliable translation and tafsir, and ask a teacher."],
      ["A daily habit", "Read a few verses with meaning each day. In My Deen you can read the Qur'an with Hausa and English meanings, and ask Simrah about a verse."],
    ], [
      ["Explaining the Qur'an by guesswork is…", "Not allowed", ["Encouraged", "Required", "Sunnah"], "Tafsir needs knowledge."],
      ["The first way to explain the Qur'an is by…", "The Qur'an itself", ["Dreams", "Newspapers", "Poetry only"], "Then the Sunnah, the Companions and the language."],
      ["Which famous tafsir author was Maliki?", "Al-Qurtubi", ["Ibn Sina", "Al-Khwarizmi", "Ibn Battuta"], "Al-Jami' li-Ahkam al-Qur'an."],
    ], ["Sad 38:29", "Muhammad 47:24"]),

    L("quran-reading", "Reading the Qur'an well", [
      ["Every letter rewarded", "“Whoever reads a letter of the Book of Allah has a good deed, and a good deed is multiplied ten times” (Sunan at-Tirmidhi 2910)."],
      ["Two rewards for the struggling", "“The one skilled in the Qur'an is with the noble angels, and the one who reads it with difficulty, stumbling, has two rewards” (Sahih Muslim 798). Don't be shy to start."],
      ["Tajwid", "Tajwid is reading each letter correctly with its rules. “Recite the Qur'an with measured recitation” (al-Muzzammil 73:4). Learn from a teacher who can hear you."],
      ["Manners", "Be in wudu to touch the mushaf (the Maliki view), face the qiblah if you can, begin with seeking refuge, and listen silently when it is recited (al-A'raf 7:204)."],
    ], [
      ["Each letter of the Qur'an you read earns…", "A good deed multiplied ten times", ["Nothing", "One coin", "A sin"], "Sunan at-Tirmidhi 2910."],
      ["The one who reads with difficulty gets…", "Two rewards", ["No reward", "Half a reward", "A warning"], "Sahih Muslim 798."],
      ["When the Qur'an is recited, we should…", "Listen silently", ["Talk over it", "Play music", "Leave"], "Al-A'raf 7:204."],
    ], ["al-Muzzammil 73:4", "Sahih Muslim 798", "Sunan at-Tirmidhi 2910"]),

    L("hadith-what", "What a hadith is, and how it is checked", [
      ["Hadith and Sunnah", "A hadith is a report of what the Prophet ﷺ said, did or approved. The Sunnah is his way, known through authentic hadith."],
      ["The chain", "Every hadith has a chain of narrators (isnad) and a text (matn). Scholars checked each narrator's honesty and memory, and whether each actually met the next."],
      ["Grades", "Sahih (authentic), hasan (good) and da'if (weak). Mawdu' means fabricated: it must never be passed on as the Prophet's words."],
      ["A warning", "“Whoever lies about me deliberately, let him take his seat in the Fire” (Sahih al-Bukhari 110). Check before forwarding a “hadith” on WhatsApp."],
    ], [
      ["The chain of narrators is called…", "The isnad", ["The matn", "The mushaf", "The minbar"], "The matn is the text."],
      ["A fabricated hadith is called…", "Mawdu'", ["Sahih", "Hasan", "Mutawatir"], "It must not be attributed to the Prophet ﷺ."],
      ["Before forwarding a “hadith” you should…", "Check its source and grade", ["Forward quickly", "Add to it", "Change the words"], "Sahih al-Bukhari 110."],
    ], ["Sahih al-Bukhari 110", "al-Hujurat 49:6"]),

    L("hadith-books", "The great books of hadith", [
      ["Al-Muwatta'", "Imam Malik's Muwatta' is one of the earliest great books of hadith and fiqh. Ash-Shafi'i praised it as the soundest book after the Book of Allah in his time."],
      ["The two Sahihs", "Sahih al-Bukhari and Sahih Muslim are the most authentic collections, accepted by the ummah."],
      ["The Sunan", "The books of Abu Dawud, at-Tirmidhi, an-Nasa'i and Ibn Majah, with the two Sahihs, make the famous six books. They contain sahih, hasan and some weak reports, often graded by later scholars."],
      ["Where to start", "An-Nawawi's Forty Hadith and Riyad as-Salihin are loved worldwide and taught in many Nigerian schools: a perfect start."],
    ], [
      ["Which hadith book did Imam Malik write?", "Al-Muwatta'", ["Sahih al-Bukhari", "Riyad as-Salihin", "Sunan Abi Dawud"], "One of the earliest collections."],
      ["The most authentic hadith collections are…", "Sahih al-Bukhari and Sahih Muslim", ["Any website", "Poetry books", "History books"], "Accepted by the ummah."],
      ["A good first book of hadith is…", "An-Nawawi's Forty Hadith", ["A random forward", "A novel", "A newspaper"], "Short, central hadith."],
    ], ["Muwatta' Malik", "Sahih al-Bukhari", "Sahih Muslim"]),

    L("knowledge-checking", "Learning religion online", [
      ["Verify", "“If a wicked person brings you news, verify it” (al-Hujurat 49:6). Many viral posts misquote verses, invent hadith or twist rulings."],
      ["From whom you take it", "Ibn Sirin said: this knowledge is religion, so look at whom you take your religion from (Sahih Muslim, introduction)."],
      ["Signs of a reliable source", "Gives references (surah and verse, hadith book and number), studied under known scholars, speaks with good manners, and doesn't attack people."],
      ["Ask Simrah, then a scholar", "Simrah gives the evidence for general questions. For personal matters such as divorce, inheritance or a business deal, ask a qualified local scholar."],
    ], [
      ["Ibn Sirin said to look carefully at…", "Whom you take your religion from", ["Who has the most followers", "Who speaks the loudest", "Who is youngest"], "Sahih Muslim, introduction."],
      ["A sign of a reliable teacher is that they…", "Give references and speak respectfully", ["Insult others", "Never cite sources", "Want money for blessings"], "Knowledge with adab."],
      ["For a personal divorce question you should…", "Ask a qualified local scholar", ["Ask a random comment section", "Guess", "Do nothing"], "Personal rulings need a scholar."],
    ], ["al-Hujurat 49:6", "an-Nahl 16:43"]),

    L("sunnah-bidah", "Following the Sunnah in worship", [
      ["The rule in worship", "“Whoever introduces into this matter of ours something that is not from it, it is rejected” (Sahih Muslim 1718). We worship Allah as the Prophet ﷺ taught."],
      ["Worship, not worldly things", "This concerns acts of worship. New inventions such as phones, cars and new teaching methods are allowed; the default in worldly matters is permission."],
      ["Gentle, not harsh", "Scholars sometimes differ on whether something is a bid'ah. Give advice with wisdom, privately and kindly, and don't make it a reason to split the mosque."],
      ["Enough in the Sunnah", "The Sunnah is full: the azkar, the night prayer, fasting Mondays and Thursdays. Filling your day with what is authentic leaves little room for anything else."],
    ], [
      ["“Whoever introduces into this matter of ours what is not from it…”", "It is rejected", ["It is rewarded", "It is required", "It is a sunnah"], "Sahih Muslim 1718."],
      ["Is using a phone app to read the Qur'an a bid'ah?", "No, worldly tools are allowed", ["Yes", "Only on Friday", "Only for men"], "The rule is about worship itself."],
      ["When people differ about a practice, a Muslim should…", "Advise kindly and keep unity", ["Insult them", "Split the mosque", "Fight"], "Wisdom and good manners."],
    ], ["Sahih Muslim 1718", "an-Nahl 16:125"]),

    B["shariah-schools"],

    L("imam-malik", "Imam Malik, the Imam of Madinah", [
      ["Born in Madinah", "Malik ibn Anas was born in Madinah around 93 AH and lived there all his life, studying with the students of the Companions, such as Nafi', the freed slave of Ibn 'Umar."],
      ["Careful with knowledge", "He did not teach until seventy scholars agreed he was qualified. When asked forty-eight questions, he answered “I don't know” to thirty-two."],
      ["Respect for the Prophet ﷺ", "He would not ride an animal in Madinah out of respect for the ground where the Prophet ﷺ was buried, and he would bathe and wear his best clothes before teaching hadith."],
      ["Standing for truth", "He was flogged for a fatwa that displeased the rulers, and still forgave them. He died in Madinah in 179 AH and is buried in al-Baqi'."],
    ], [
      ["Where did Imam Malik live?", "Madinah", ["Baghdad", "Cairo", "Kano"], "He lived and taught there all his life."],
      ["What did Imam Malik often say when unsure?", "“I don't know”", ["Nothing", "Guess anyway", "Ask later"], "Honesty in knowledge."],
      ["Where is Imam Malik buried?", "Al-Baqi' in Madinah", ["Damascus", "Makkah", "Fes"], "He died in 179 AH."],
    ], ["Muwatta' Malik", "Tartib al-Madarik (Qadi 'Iyad)"]),

    L("maliki-books", "The Maliki books taught in Nigeria", [
      ["The Mudawwanah", "Sahnun's Mudawwanah records Imam Malik's answers as reported by his student Ibn al-Qasim. It is the base of the school's detailed rulings."],
      ["The Risalah", "Ibn Abi Zayd al-Qayrawani's Risalah begins with belief, then worship, family and dealings. It has been taught across West Africa for centuries."],
      ["For beginners", "Al-Akhdari teaches purification and prayer for every Muslim. Al-'Ashmawiyyah and Ibn 'Ashir's al-Murshid al-Mu'in are also common first books."],
      ["Mukhtasar Khalil", "Khalil ibn Ishaq's Mukhtasar is the summary the later school relies on for its preferred (mashhur) view, with many commentaries. When this Deen Academy says “the Maliki view”, it means that view."],
    ], [
      ["Which book is a common first book on purification and prayer?", "Al-Akhdari", ["Sahih Muslim", "Al-Muwatta'", "Tafsir al-Qurtubi"], "Short and practical."],
      ["Who wrote the Risalah?", "Ibn Abi Zayd al-Qayrawani", ["Imam Malik", "Al-Ghazali", "Ibn Khaldun"], "Taught across West Africa."],
      ["Which book records Imam Malik's answers through Ibn al-Qasim?", "The Mudawwanah", ["The Risalah", "The Akhdari", "Riyad as-Salihin"], "Compiled by Sahnun."],
    ], ["al-Risalah (Ibn Abi Zayd)", "Mukhtasar Khalil", "Matn al-Akhdari"]),

    L("shariah-custom", "Local custom ('urf) and the Shari'a", [
      ["Custom has weight", "The Maliki school gives real weight to custom ('urf): what people normally understand in their contracts, dowries, wages and gifts."],
      ["Good customs stay", "Hausa, Fulani, Kanuri and Yoruba customs in greetings, dress, food and celebration are fine as long as they don't contradict the Shari'a. Islam did not come to erase cultures."],
      ["Customs that must change", "A custom that involves shirk, injustice, cheating women of inheritance or forcing marriage is not allowed, however old it is."],
      ["Example", "Wedding gifts and the size of the mahr follow local custom, but the bride's consent and her right to her mahr are fixed by the Shari'a."],
    ], [
      ["Which school gives special weight to custom ('urf)?", "The Maliki school", ["None", "Only modern scholars", "Only kings"], "Custom shapes contracts and wages."],
      ["A custom that denies women their inheritance is…", "Not allowed", ["Fine", "Sunnah", "Required"], "Custom can't override the Qur'an."],
      ["Local greetings and dress are…", "Allowed if they don't contradict the Shari'a", ["Always forbidden", "Required everywhere", "Bid'ah"], "Islam respects good customs."],
    ], ["al-A'raf 7:199", "an-Nisa' 4:7"]),

    L("shariah-fatwa", "Asking scholars and following a school", [
      ["Ask those who know", "“Ask the people of knowledge if you do not know” (an-Nahl 16:43). Most Muslims follow a school and ask its scholars: this is normal and praiseworthy."],
      ["Choosing a scholar", "Ask someone known for knowledge and piety, preferably who knows your situation and your school. Don't shop around for the easiest answer to suit your desires."],
      ["Scholars can differ", "When reliable scholars differ, follow the one you trust most, and don't condemn people who follow another valid view."],
      ["A fatwa is for a situation", "A ruling given for one person's case may not fit yours. That is why Simrah gives the general principle and suggests a local scholar for personal cases."],
    ], [
      ["“Ask the people of knowledge if you do not know” is in…", "An-Nahl 16:43", ["Al-Fil 105:1", "Al-Ikhlas 112:1", "An-Nas 114:1"], "Also al-Anbiya' 21:7."],
      ["Shopping for the easiest fatwa to follow your desires is…", "Blameworthy", ["Recommended", "Required", "Smart"], "Seek the truth, not convenience."],
      ["Following the Maliki school's scholars is…", "Normal and praiseworthy", ["Forbidden", "Shirk", "Bid'ah"], "Following qualified scholars."],
    ], ["an-Nahl 16:43", "an-Nisa' 4:83"]),

    L("knowledge-worldly", "Science, work and the deen", [
      ["Reflect on creation", "“In the creation of the heavens and the earth and the alternation of night and day are signs for people of understanding” (Ali 'Imran 3:190)."],
      ["A Muslim heritage", "Muslim scholars led in medicine, mathematics, astronomy and chemistry: al-Khwarizmi gave us algebra, Ibn Sina medicine, al-Biruni geography."],
      ["Your degree can be worship", "Studying medicine, law, engineering or accounting with a good intention serves the ummah and is rewarded. Many are a fard kifayah."],
      ["Balance", "Islam joins this world and the next: “Our Lord, give us good in this world and good in the Hereafter” (al-Baqarah 2:201). That is the spirit of Simrah: study, career and deen together."],
    ], [
      ["Who is known for developing algebra?", "Al-Khwarizmi", ["Ibn Battuta", "Salah ad-Din", "Harun ar-Rashid"], "His book gave algebra its name."],
      ["Studying medicine with a good intention is…", "Rewarded, and a communal duty", ["Haram", "Useless", "Only worldly"], "Fard kifayah."],
      ["“Our Lord, give us good in this world and good in the Hereafter” is in…", "Al-Baqarah 2:201", ["Al-Kahf 18:1", "Yasin 36:1", "Al-Mulk 67:1"], "The balanced du'a."],
    ], ["Ali 'Imran 3:190-191", "al-Baqarah 2:201"]),
  ],
};
