// Month 1: Knowing Allah ('aqidah). What every Muslim believes, in the words agreed by Ahl as-Sunnah.
import { L } from "./kit.js";

export default {
  id: "m01", n: 1, title: "Knowing Allah", ar: "مَعْرِفَةُ اللَّه", ic: "sparkle", tone: "emerald",
  blurb: "Belief ('aqidah): the shahadah, Allah's oneness and names, the angels, books, messengers, the Last Day and the decree.",
  lessons: [
    L("aqidah-jibril", "Islam, iman and ihsan", [
      ["A visitor in white", "Angel Jibril came to the Prophet ﷺ as a man in very white clothes and asked him about Islam, iman, ihsan and the Hour, so the Companions could learn their religion (Sahih Muslim 8)."],
      ["Islam: what you do", "To testify that there is no god but Allah and Muhammad is His Messenger, establish the prayer, pay zakat, fast Ramadan and perform Hajj if you are able."],
      ["Iman: what you believe", "To believe in Allah, His angels, His books, His messengers, the Last Day, and the decree, its good and its bad."],
      ["Ihsan: how you do it", "To worship Allah as though you see Him, and though you do not see Him, He sees you. It is the highest level of the religion."],
    ], [
      ["How many pillars of Islam are there?", "Five", ["Three", "Six", "Seven"], "The shahadah, prayer, zakat, fasting and Hajj."],
      ["Belief in the decree (al-qadar) is a pillar of…", "Iman", ["Islam", "Ihsan", "Wudu"], "The six pillars of iman end with the decree."],
      ["Ihsan means to worship Allah…", "As though you see Him", ["Only in Ramadan", "Only in the mosque", "Without intention"], "And knowing that He sees you."],
    ], ["Sahih Muslim 8", "Sahih al-Bukhari 50"]),

    L("aqidah-shahadah", "The meaning of the shahadah", [
      ["Two sentences", "Ashhadu an la ilaha illallah, wa ashhadu anna Muhammadan rasulullah: I bear witness that there is no god but Allah, and that Muhammad is the Messenger of Allah."],
      ["No god but Allah", "It has two halves: a denial (no one deserves worship) and an affirmation (except Allah). Prayer, du'a, fear, hope and trust are for Him alone."],
      ["Muhammad is His Messenger", "We believe what he told us, obey what he commanded, avoid what he forbade, and worship Allah only in the way he taught."],
      ["A key with teeth", "Wahb ibn Munabbih was asked if la ilaha illallah is the key to Paradise. He said yes, but every key has teeth: the actions that follow the words (Sahih al-Bukhari, chapter on funerals)."],
    ], [
      ["“La ilaha” is the part of the shahadah that…", "Denies that anyone else deserves worship", ["Names the prophets", "Describes Paradise", "Gives the prayer times"], "Then “illallah” affirms it for Allah alone."],
      ["Believing Muhammad ﷺ is the Messenger means…", "Believing him, obeying him and worshipping Allah as he taught", ["Only loving him", "Only visiting Madinah", "Only saying it once"], "It is belief, obedience and following."],
      ["What are the “teeth” of the key to Paradise?", "Good actions", ["Gold", "Family name", "A long life"], "Words with deeds."],
    ], ["Muhammad 47:19", "Sahih al-Bukhari, Book of Funerals"]),

    L("aqidah-shahadah-conditions", "Living the shahadah", [
      ["Knowledge and certainty", "Know what it means, and say it without doubt. “Know that there is no god but Allah” (Muhammad 47:19)."],
      ["Sincerity and truthfulness", "Say it for Allah, not for show, with the heart agreeing with the tongue. The hypocrites said it with their tongues only."],
      ["Love, acceptance and submission", "Love Allah and what He loves, accept His rulings without arrogance, and submit to them in practice."],
      ["Scholars counted seven", "Scholars gathered these seven conditions from the Qur'an and Sunnah so that the shahadah is a life, not just a sentence."],
    ], [
      ["Which verse tells us to KNOW la ilaha illallah?", "Muhammad 47:19", ["Al-Fatihah 1:1", "Al-Kawthar 108:1", "An-Nas 114:1"], "“So know that there is no god but Allah.”"],
      ["Saying the shahadah only with the tongue, for show, is the way of…", "The hypocrites", ["The prophets", "The Companions", "The scholars"], "Sincerity and truthfulness are conditions."],
      ["Accepting Allah's rulings without arrogance is the condition of…", "Acceptance", ["Knowledge", "Certainty", "Love"], "Acceptance (qabul), then submission (inqiyad)."],
    ], ["Muhammad 47:19", "al-Bayyinah 98:5"]),

    L("aqidah-oneness", "Allah is One", [
      ["One Lord", "Allah alone creates, provides, gives life and death and runs every affair. Even the idol-worshippers of Makkah admitted Allah created the heavens and the earth (Luqman 31:25)."],
      ["One God to worship", "This is what every messenger called to: “Worship Allah; you have no god other than Him” (al-A'raf 7:59). All worship, inward and outward, is His right."],
      ["Perfect in His names", "His names and attributes are perfect and unlike any creature: “There is nothing like Him, and He is the All-Hearing, the All-Seeing” (ash-Shura 42:11)."],
      ["Surah al-Ikhlas", "“Say: He is Allah, One. Allah, the Eternal Refuge. He neither begets nor is born, and there is none comparable to Him.” The Prophet ﷺ said it equals a third of the Qur'an (Sahih al-Bukhari 5013)."],
    ], [
      ["What did every messenger call people to?", "Worship Allah alone", ["Build a palace", "Follow their tribe", "Worship angels"], "Al-A'raf 7:59 and many verses."],
      ["“There is nothing like Him” is in…", "Ash-Shura 42:11", ["Al-Baqarah 2:1", "Yasin 36:1", "Al-Mulk 67:1"], "Allah is unlike His creation."],
      ["Surah al-Ikhlas equals…", "A third of the Qur'an", ["Half the Qur'an", "One page", "The whole Qur'an"], "Sahih al-Bukhari 5013."],
    ], ["Surah al-Ikhlas 112", "ash-Shura 42:11", "Sahih al-Bukhari 5013"]),

    L("aqidah-names", "The beautiful names of Allah", [
      ["Ninety-nine names", "“Allah has ninety-nine names; whoever learns them (ahsaha) will enter Paradise” (Sahih al-Bukhari 2736, Sahih Muslim 2677). Learning them means knowing them, understanding them and living by them."],
      ["Call Him by them", "“To Allah belong the best names, so call upon Him by them” (al-A'raf 7:180). Ask for mercy by ar-Rahman, for provision by ar-Razzaq, for forgiveness by al-Ghafur."],
      ["They change you", "Knowing He is al-Basir (the All-Seeing) makes you careful in secret. Knowing He is al-Wadud (the Loving) fills you with hope."],
      ["Without twisting", "We affirm what Allah affirmed for Himself, without likening Him to creation and without denying what He said. Imam Malik said: the rising (istiwa') is known, its how is unknown, believing in it is obligatory."],
    ], [
      ["How many names of Allah are mentioned in the famous hadith?", "Ninety-nine", ["Seven", "Forty", "One thousand"], "Bukhari 2736, Muslim 2677."],
      ["When asking for provision, a fitting name is…", "Ar-Razzaq, the Provider", ["Al-Muntaqim, the Avenger", "Al-Mumit, who gives death", "Al-Akhir, the Last"], "Call Him by the name that fits the need."],
      ["Imam Malik said the “how” of Allah's rising over the Throne is…", "Unknown", ["Like a king", "Known to scholars", "Not important"], "We believe in it without asking how."],
    ], ["al-A'raf 7:180", "Sahih al-Bukhari 2736", "al-Hashr 59:22-24"]),

    L("aqidah-shirk", "Shirk: the one sin not forgiven", [
      ["What shirk is", "Giving any part of Allah's right to another: worshipping, praying to, sacrificing for, or putting complete trust in anything besides Him."],
      ["The greatest wrong", "Luqman told his son: “Do not associate anything with Allah; shirk is a great injustice” (Luqman 31:13). Allah forgives whatever He wills except shirk, if a person dies on it (an-Nisa' 4:48)."],
      ["Major and minor", "Major shirk takes a person out of Islam. Minor shirk does not, but is still very serious: showing off in worship (riya') and swearing by other than Allah."],
      ["The door of tawbah", "Anyone who repents before death is forgiven, even from shirk. Many Companions had worshipped idols before Islam."],
    ], [
      ["Allah does not forgive shirk if a person…", "Dies on it without repenting", ["Repents sincerely", "Was a child", "Never heard of it"], "An-Nisa' 4:48. Repentance before death is accepted."],
      ["Praying to impress people is called…", "Riya', minor shirk", ["Ihsan", "Tawakkul", "Sunnah"], "Showing off in worship."],
      ["Who told his son that shirk is a great injustice?", "Luqman", ["Fir'awn", "Qarun", "Abu Lahab"], "Luqman 31:13."],
    ], ["Luqman 31:13", "an-Nisa' 4:48", "az-Zumar 39:65"]),

    L("aqidah-charms", "Charms, fortune-tellers and ruqyah", [
      ["Amulets and charms", "Wearing a charm believing it protects you puts trust in a thing instead of Allah. The Prophet ﷺ warned: “Whoever hangs an amulet has committed shirk” (Musnad Ahmad)."],
      ["Fortune-tellers", "“Whoever goes to a fortune-teller and asks him about something, his prayer is not accepted for forty nights” (Sahih Muslim 2230). Believing them is worse. This includes horoscopes and “spiritual” people who claim to know the unseen."],
      ["Magic is real, and forbidden", "Sihr is real and harmful (al-Baqarah 2:102), and practising it or paying for it is a major sin."],
      ["The Muslim's protection", "Ruqyah with the Qur'an and authentic du'a is allowed as long as it contains no shirk (Sahih Muslim 2200). Recite Ayat al-Kursi, al-Ikhlas, al-Falaq and an-Nas, and keep your morning and evening azkar."],
    ], [
      ["The prayer of someone who asks a fortune-teller is not accepted for…", "Forty nights", ["One day", "A year", "Ever"], "Sahih Muslim 2230."],
      ["Ruqyah is allowed when it…", "Uses the Qur'an and du'a with no shirk", ["Uses secret names", "Needs blood", "Costs a lot"], "Sahih Muslim 2200."],
      ["Which of these protects a Muslim from harm?", "Morning and evening azkar", ["A charm on the arm", "A horoscope", "A ring from a boka"], "Trust in Allah and His remembrance."],
    ], ["al-Baqarah 2:102", "Sahih Muslim 2230", "Sahih Muslim 2200"]),

    L("aqidah-angels", "Believing in the angels", [
      ["Created from light", "Angels were created from light (Sahih Muslim 2996). They never disobey Allah and do what they are commanded (at-Tahrim 66:6)."],
      ["Some by name", "Jibril brings revelation. Mika'il is charged with rain and provision. Israfil will blow the Trumpet. The Angel of Death takes souls. Malik guards Hell."],
      ["With you all day", "Two noble scribes write your deeds (al-Infitar 82:10-12), and angels take turns guarding you (ar-Ra'd 13:11). Angels attend the Fajr and Asr prayers."],
      ["What it changes", "Knowing your words are written makes you careful with your tongue and your phone. Angels make du'a for those who sit waiting for the prayer and for those who seek knowledge."],
    ], [
      ["Angels were created from…", "Light", ["Fire", "Clay", "Water"], "Sahih Muslim 2996. Jinn from fire, humans from clay."],
      ["Which angel brought revelation to the prophets?", "Jibril", ["Mika'il", "Israfil", "Malik"], "Jibril (Gabriel)."],
      ["Who writes your deeds?", "Two noble angel scribes", ["Nobody", "The jinn", "Your parents"], "Al-Infitar 82:10-12."],
    ], ["at-Tahrim 66:6", "al-Infitar 82:10-12", "Sahih Muslim 2996"]),

    L("aqidah-jinn", "The jinn, and staying protected", [
      ["Another creation", "Jinn were created from smokeless fire (ar-Rahman 55:15). Like us, they are tested: some are Muslims, some are not (al-Jinn 72:11)."],
      ["Iblis", "Iblis was a jinn who refused to bow to Adam out of pride (al-Kahf 18:50). He and his followers whisper evil, but have no power over sincere servants of Allah (al-Hijr 15:42)."],
      ["Don't live in fear", "Most things blamed on jinn are illness, stress or ordinary problems. See a doctor as well as reciting ruqyah. Fear of jinn is not a reason to visit charm sellers."],
      ["Your shield", "Say bismillah on entering the house and eating, recite Ayat al-Kursi before sleep (Sahih al-Bukhari 2311), al-Baqarah in the home (Sahih Muslim 780), and the last two surahs."],
    ], [
      ["Jinn were created from…", "Smokeless fire", ["Light", "Clay", "Air"], "Ar-Rahman 55:15."],
      ["Iblis refused to bow to Adam because of…", "Pride", ["Fear", "Ignorance", "Illness"], "Al-Kahf 18:50 and al-A'raf 7:12."],
      ["Ayat al-Kursi before sleep gives…", "A guardian from Allah through the night", ["Riches", "Good marks automatically", "Nothing"], "Sahih al-Bukhari 2311."],
    ], ["ar-Rahman 55:15", "al-Jinn 72", "Sahih al-Bukhari 2311"]),

    L("aqidah-books", "Believing in the books", [
      ["Books before the Qur'an", "Allah sent the Suhuf to Ibrahim and Musa, the Tawrah to Musa, the Zabur to Dawud and the Injil to 'Isa (an-Nisa' 4:163, al-A'la 87:19). We believe they were true revelations."],
      ["What happened to them", "The earlier scriptures were changed and parts were lost over time (al-Baqarah 2:79). The Qur'an confirms the truth in them and stands as a guardian over them (al-Ma'idah 5:48)."],
      ["The Qur'an is protected", "“Indeed, We sent down the Reminder and We will guard it” (al-Hijr 15:9). Every copy in the world, from Kano to Jakarta, has the same text."],
      ["Our duty to it", "Read it, understand it, act on it, and teach it. “The best of you are those who learn the Qur'an and teach it” (Sahih al-Bukhari 5027)."],
    ], [
      ["The Zabur was given to…", "Dawud", ["Musa", "'Isa", "Ibrahim"], "An-Nisa' 4:163."],
      ["Who guards the Qur'an from change?", "Allah", ["Only printers", "Nobody", "The government"], "Al-Hijr 15:9."],
      ["“The best of you are those who…”", "Learn the Qur'an and teach it", ["Have the most money", "Speak the loudest", "Travel the most"], "Sahih al-Bukhari 5027."],
    ], ["an-Nisa' 4:163", "al-Ma'idah 5:48", "al-Hijr 15:9"]),

    L("aqidah-messengers", "Believing in the messengers", [
      ["To every nation", "“We sent to every nation a messenger: worship Allah and avoid false gods” (an-Nahl 16:36). Twenty-five are named in the Qur'an, from Adam to Muhammad ﷺ."],
      ["Five of firm resolve", "Nuh, Ibrahim, Musa, 'Isa and Muhammad ﷺ are called the messengers of firm resolve (al-Ahqaf 46:35, al-Ahzab 33:7)."],
      ["Human, chosen and protected", "They were human beings who ate, married and slept, chosen by Allah, truthful, and protected from major sin in conveying the message."],
      ["No difference in belief", "“We make no distinction between any of His messengers” (al-Baqarah 2:285): denying one is denying all. 'Isa ﷺ is a noble messenger of Allah, born to Maryam without a father, not God's son."],
    ], [
      ["How many prophets are named in the Qur'an?", "Twenty-five", ["Five", "One hundred", "Twelve"], "From Adam to Muhammad ﷺ."],
      ["Which of these is one of the five of firm resolve?", "Nuh", ["Yunus", "Hud", "Ayyub"], "Nuh, Ibrahim, Musa, 'Isa and Muhammad ﷺ."],
      ["Muslims believe 'Isa ﷺ is…", "A noble messenger of Allah", ["God's son", "A false prophet", "An angel"], "Born to Maryam by Allah's command."],
    ], ["an-Nahl 16:36", "al-Baqarah 2:285", "al-Ahqaf 46:35"]),

    L("aqidah-final-prophet", "Muhammad ﷺ, the final messenger", [
      ["The seal", "“Muhammad is not the father of any of your men, but he is the Messenger of Allah and the seal of the prophets” (al-Ahzab 33:40). No prophet comes after him."],
      ["For everyone", "Earlier prophets were sent to their own people; he was sent to all of humanity, and as a mercy to the worlds (al-Anbiya' 21:107, Saba' 34:28)."],
      ["Loving him", "“None of you truly believes until I am more beloved to him than his father, his child and all people” (Sahih al-Bukhari 15). Love shows in following his Sunnah."],
      ["Salawat", "“Whoever sends one blessing on me, Allah sends ten on him” (Sahih Muslim 408). Send many on Friday."],
    ], [
      ["“Seal of the prophets” is in…", "Al-Ahzab 33:40", ["Al-Fatihah", "Yusuf 12:1", "Al-Asr 103"], "No prophet after him."],
      ["Sending one salawat on the Prophet ﷺ brings…", "Ten blessings from Allah", ["One", "None", "A hundred coins"], "Sahih Muslim 408."],
      ["True love of the Prophet ﷺ shows in…", "Following his Sunnah", ["Only songs", "Only pictures", "Only his birthday"], "Ali 'Imran 3:31: follow me, Allah will love you."],
    ], ["al-Ahzab 33:40", "Ali 'Imran 3:31", "Sahih al-Bukhari 15"]),

    L("aqidah-grave", "Death and the grave", [
      ["Every soul", "“Every soul will taste death” (Ali 'Imran 3:185). No one knows when, so the wise prepare. “Remember often the destroyer of pleasures: death” (Sunan at-Tirmidhi 2307)."],
      ["The barzakh", "Between death and the resurrection is the barzakh. In the grave, two angels ask: Who is your Lord? What is your religion? Who is your prophet? (Sunan Abi Dawud 4753)."],
      ["A garden or a pit", "For the believer the grave is widened and filled with light; for others it is narrow. The Prophet ﷺ taught us to seek refuge from the punishment of the grave in every prayer (Sahih Muslim 588)."],
      ["What helps", "Prayer, fasting, charity and good character answer for a person. Surah al-Mulk protects from the punishment of the grave (Sunan at-Tirmidhi 2890)."],
    ], [
      ["What are the three questions in the grave?", "Your Lord, your religion and your prophet", ["Your job, your car and your house", "Your tribe, your town and your school", "Nothing is asked"], "Sunan Abi Dawud 4753."],
      ["The stage between death and resurrection is called…", "Al-Barzakh", ["Al-Kawthar", "As-Sirat", "Al-Firdaws"], "The barrier-life of the grave."],
      ["Which surah protects from the punishment of the grave?", "Al-Mulk", ["Al-Fil", "Al-Masad", "Quraysh"], "Sunan at-Tirmidhi 2890."],
    ], ["Ali 'Imran 3:185", "al-Mu'minun 23:99-100", "Sahih Muslim 588"]),

    L("aqidah-resurrection", "The Day of Judgement", [
      ["Raised again", "The Trumpet is blown and all are raised from their graves, gathered barefoot on a vast plain (Sahih al-Bukhari 6527). The sun comes close; people stand in their sweat by their deeds."],
      ["Shade that day", "Seven are shaded by Allah, among them a just leader, a young person who grew up worshipping Allah, and one whose heart is attached to the mosque (Sahih al-Bukhari 660)."],
      ["Books and the scale", "Each receives their book in the right hand or the left (al-Haqqah 69:19-25). Deeds are weighed on a just scale; not an atom of good is lost (al-Anbiya' 21:47, az-Zalzalah 99:7-8)."],
      ["The bridge", "The Sirat is set over Hell. People cross it at the speed of their deeds: like lightning, like wind, running, walking or crawling (Sahih Muslim 195)."],
    ], [
      ["Which of these is shaded by Allah on the Day of Judgement?", "A young person who grew up worshipping Allah", ["A famous singer", "A rich man who never gave", "A liar"], "Sahih al-Bukhari 660."],
      ["Who receives their book in the right hand?", "The people of success", ["Everyone", "Only prophets", "Nobody"], "Al-Haqqah 69:19."],
      ["How fast do people cross the Sirat?", "At the speed of their deeds", ["All at the same speed", "By car", "By their wealth"], "Sahih Muslim 195."],
    ], ["az-Zalzalah 99", "al-Haqqah 69:13-37", "Sahih al-Bukhari 660"]),

    L("aqidah-paradise", "Paradise", [
      ["Beyond imagination", "Allah says: “I have prepared for My righteous servants what no eye has seen, no ear has heard, and no heart has imagined” (Sahih al-Bukhari 3244, Sahih Muslim 2824)."],
      ["Levels", "Paradise has a hundred levels; the highest is al-Firdaws, beneath the Throne. “When you ask Allah, ask Him for al-Firdaws” (Sahih al-Bukhari 2790)."],
      ["No more sadness", "No illness, ageing, envy or tiredness. People will be met with: “Peace be upon you, enter it” (az-Zumar 39:73)."],
      ["The greatest gift", "The greatest joy of Paradise is seeing Allah (al-Qiyamah 75:22-23, Sahih Muslim 181), and His pleasure that never ends."],
    ], [
      ["The highest level of Paradise is…", "Al-Firdaws", ["Al-Barzakh", "As-Sirat", "Al-Mizan"], "Sahih al-Bukhari 2790."],
      ["What is the greatest joy of Paradise?", "Seeing Allah", ["Gold palaces", "Rivers of milk", "Fine clothes"], "Al-Qiyamah 75:22-23, Sahih Muslim 181."],
      ["Paradise has what “no eye has seen and no heart has imagined”. This is from…", "A hadith qudsi in Bukhari and Muslim", ["A poem", "A newspaper", "A dream"], "Bukhari 3244, Muslim 2824."],
    ], ["as-Sajdah 32:17", "Sahih al-Bukhari 3244", "Sahih Muslim 181"]),

    L("aqidah-hell-mercy", "Hell, and Allah's mercy", [
      ["A real warning", "Hell is real and its fire far hotter than ours (Sahih al-Bukhari 3265). Allah warns us of it out of mercy, so that we avoid it."],
      ["Mercy wins", "“My mercy prevails over My anger” (Sahih al-Bukhari 7404). Allah divided mercy into a hundred parts; one part is shared among all creation, ninety-nine are kept for the Day of Judgement (Sahih Muslim 2752)."],
      ["Intercession", "The Prophet ﷺ will intercede for his ummah, and believers with even an atom of faith will eventually be brought out of the Fire (Sahih al-Bukhari 7510)."],
      ["Hope and fear", "A believer flies with two wings: fear that keeps him from sin, and hope that keeps him from despair."],
    ], [
      ["“My mercy prevails over My anger” is in…", "Sahih al-Bukhari", ["A newspaper", "A song", "Nowhere"], "Sahih al-Bukhari 7404."],
      ["How many parts of mercy are kept for the Day of Judgement?", "Ninety-nine", ["One", "Ten", "None"], "Sahih Muslim 2752."],
      ["The believer's two “wings” are…", "Fear and hope", ["Money and fame", "Sleep and food", "Anger and pride"], "Balance between them."],
    ], ["at-Tahrim 66:6", "Sahih al-Bukhari 7404", "Sahih Muslim 2752"]),

    L("aqidah-signs-hour", "The signs of the Hour", [
      ["Only Allah knows when", "“They ask you about the Hour: its knowledge is with my Lord” (al-A'raf 7:187). Anyone who gives a date is lying."],
      ["Minor signs", "Barefoot shepherds competing in tall buildings, knowledge taken away, ignorance spreading, time passing quickly, and widespread killing (Sahih Muslim 8, Sahih al-Bukhari 85)."],
      ["Major signs", "The smoke, the Dajjal, the Beast, the sun rising from the west, the descent of 'Isa son of Maryam, Ya'juj and Ma'juj, three landslides, and a fire that drives people to their gathering (Sahih Muslim 2901)."],
      ["Protection from the Dajjal", "Memorise the first ten verses of Surah al-Kahf (Sahih Muslim 809) and seek refuge from his trial in every prayer."],
    ], [
      ["Who knows when the Hour will come?", "Only Allah", ["Astrologers", "Scientists", "The prophets were told the date"], "Al-A'raf 7:187."],
      ["Which of these is a MAJOR sign?", "The sun rising from the west", ["Tall buildings", "Time passing fast", "Many phones"], "Sahih Muslim 2901."],
      ["What protects from the Dajjal?", "The first ten verses of al-Kahf", ["A charm", "Staying awake", "Moving city"], "Sahih Muslim 809."],
    ], ["al-A'raf 7:187", "Sahih Muslim 2901", "Sahih Muslim 809"]),

    L("aqidah-qadar", "The decree (al-qadar)", [
      ["Part of faith", "Believing in the decree, its good and its bad, is the sixth pillar of iman (Sahih Muslim 8)."],
      ["Four things to believe", "Allah knows everything before it happens; He wrote it in the Preserved Tablet; nothing happens except by His will; and He created all things, including our actions (al-Hadid 57:22, as-Saffat 37:96)."],
      ["Choice is real", "We choose, and we are responsible for our choices. That is why there is reward and punishment. “And say: the truth is from your Lord; whoever wills, let him believe” (al-Kahf 18:29)."],
      ["Peace of heart", "“What reached you was never going to miss you, and what missed you was never going to reach you” (Sunan at-Tirmidhi 2516). This calms the heart in loss and humbles it in success."],
    ], [
      ["Belief in the decree is the ___ pillar of iman.", "Sixth", ["First", "Third", "Tenth"], "After Allah, angels, books, messengers and the Last Day."],
      ["Are we responsible for our choices?", "Yes, we choose and we are accountable", ["No, it was all written so it doesn't matter", "Only adults in Makkah", "Only on Fridays"], "Al-Kahf 18:29."],
      ["“What missed you was never going to reach you” helps a Muslim…", "Find peace after a loss", ["Stop working", "Blame others", "Give up prayer"], "Sunan at-Tirmidhi 2516."],
    ], ["al-Qamar 54:49", "al-Hadid 57:22-23", "Sunan at-Tirmidhi 2516"]),

    L("aqidah-qadar-effort", "Decree and effort: tie your camel", [
      ["Tie it, then trust", "A man asked: shall I leave my camel untied and trust in Allah? The Prophet ﷺ said: “Tie it, and trust in Allah” (Sunan at-Tirmidhi 2517)."],
      ["Means are part of the decree", "Studying is a means to passing; medicine is a means to cure. 'Umar said: we flee from the decree of Allah to the decree of Allah."],
      ["Don't use qadar as an excuse", "Missing prayer or cheating and then saying “it was written” is not acceptable. Use qadar for comfort after the event, not as an excuse before it."],
      ["The strong believer", "“The strong believer is better and more beloved to Allah than the weak believer… Strive for what benefits you, seek Allah's help, and do not give up” (Sahih Muslim 2664)."],
    ], [
      ["“Tie it and trust in Allah” teaches…", "Take the means, then rely on Allah", ["Never plan", "Only pray, don't work", "Trust only yourself"], "Sunan at-Tirmidhi 2517."],
      ["Is “it was written” a valid excuse for missing prayer?", "No", ["Yes", "Only for students", "Only on holidays"], "Qadar comforts after events; it isn't an excuse for sin."],
      ["“Strive for what benefits you, seek Allah's help and do not give up” is from…", "Sahih Muslim 2664", ["A football chant", "Unknown", "A proverb only"], "The hadith of the strong believer."],
    ], ["at-Talaq 65:3", "Sunan at-Tirmidhi 2517", "Sahih Muslim 2664"]),

    L("aqidah-iman-grows", "Faith grows and shrinks", [
      ["It rises", "“The believers are those whose hearts tremble when Allah is mentioned, and when His verses are recited their faith increases” (al-Anfal 8:2)."],
      ["Seventy-odd branches", "“Iman has seventy-odd branches. The highest is la ilaha illallah, the lowest is removing something harmful from the road, and modesty is a branch of iman” (Sahih Muslim 35)."],
      ["Why it drops", "Sin, bad company, too much distraction and neglecting prayer weaken iman. The Prophet ﷺ said faith wears out like clothes wear out, so ask Allah to renew it."],
      ["Boost it", "Pray on time, read some Qur'an daily, remember death, sit with good people, give in charity, and reflect on creation."],
    ], [
      ["According to al-Anfal 8:2, faith increases when…", "Allah's verses are recited", ["You buy something", "You sleep more", "You argue"], "Iman increases with the Qur'an and good deeds."],
      ["The lowest branch of iman is…", "Removing harm from the road", ["Saying nothing", "Eating", "Shouting"], "Sahih Muslim 35."],
      ["Which weakens iman?", "Neglecting prayer and bad company", ["Reading Qur'an", "Charity", "Remembering death"], "Guard your iman."],
    ], ["al-Anfal 8:2", "Sahih Muslim 35"]),

    L("aqidah-repentance-hope", "Never despair of Allah's mercy", [
      ["The most hopeful verse", "“Say: O My servants who have wronged themselves, do not despair of the mercy of Allah. Allah forgives all sins” (az-Zumar 39:53)."],
      ["Allah's joy", "Allah is more pleased with the repentance of His servant than a man who lost his camel with his food in the desert and then found it (Sahih Muslim 2747)."],
      ["How to repent", "Stop the sin, regret it, resolve not to return, and if it involved someone's right, return it or seek their pardon."],
      ["Again and again", "Every child of Adam sins, and the best sinners are those who repent (Sunan at-Tirmidhi 2499). The Prophet ﷺ sought forgiveness more than seventy times a day (Sahih al-Bukhari 6307)."],
    ], [
      ["Az-Zumar 39:53 tells sinners…", "Not to despair of Allah's mercy", ["To give up", "That only some sins are forgiven", "To hide forever"], "Allah forgives all sins for those who repent."],
      ["Which is NOT part of sincere repentance?", "Planning to do it again", ["Stopping the sin", "Regret", "Returning others' rights"], "Resolve not to return."],
      ["The Prophet ﷺ sought forgiveness more than ___ times a day.", "Seventy", ["Once", "Three", "Never"], "Sahih al-Bukhari 6307."],
    ], ["az-Zumar 39:53", "Sahih Muslim 2747", "Sunan at-Tirmidhi 2499"]),

    L("aqidah-unity", "One ummah: unity and respect", [
      ["Brothers and sisters", "“The believers are but brothers, so make peace between your brothers” (al-Hujurat 49:10). “Hold firmly to the rope of Allah, all together, and do not be divided” (Ali 'Imran 3:103)."],
      ["Careful with takfir", "“If a man says to his brother 'O disbeliever', it returns to one of them” (Sahih al-Bukhari 6104). Judging who is a disbeliever is for qualified scholars and courts, not for social media."],
      ["Respect the scholars", "Differences between Sunni scholars and groups are discussed with knowledge and good manners, not insults. Imam Malik said: everyone's words may be taken or left, except those of the one in this grave, pointing to the Prophet ﷺ."],
      ["Good to all", "“Allah does not forbid you from being kind and just to those who have not fought you” (al-Mumtahanah 60:8). Be a good neighbour to Muslims and non-Muslims alike."],
    ], [
      ["Calling a Muslim “disbeliever” without right…", "Returns on one of the two", ["Is a good joke", "Is a duty", "Means nothing"], "Sahih al-Bukhari 6104."],
      ["“Hold firmly to the rope of Allah and do not be divided” is in…", "Ali 'Imran 3:103", ["Al-Fil 105", "Quraysh 106", "Al-Kafirun 109"], "A call to unity."],
      ["With non-Muslim neighbours who are at peace, a Muslim should be…", "Kind and just", ["Rude", "Silent forever", "Unfair"], "Al-Mumtahanah 60:8."],
    ], ["al-Hujurat 49:10", "Ali 'Imran 3:103", "Sahih al-Bukhari 6104"]),
  ],
};
