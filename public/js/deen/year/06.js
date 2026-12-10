// Month 6: Fasting and Ramadan. The fast itself, voluntary fasts, and how to live the month and the last ten nights.
import { L } from "./kit.js";
import { B } from "./base.js";

export default {
  id: "m06", n: 6, title: "Fasting and Ramadan", ar: "الصِّيَام", ic: "moon", tone: "emerald",
  blurb: "Why we fast, the moon, the intention, a fasting day step by step, voluntary fasts, the Qur'an and taraweeh, the last ten nights, i'tikaf and Eid.",
  lessons: [
    L("sawm-virtue", "Why we fast", [
      ["So that you may have taqwa", "“O you who believe, fasting is prescribed for you as it was prescribed for those before you, so that you may become mindful of Allah” (al-Baqarah 2:183). Taqwa is the goal, not hunger."],
      ["It is for Me", "Allah says: “Every deed of the son of Adam is for him except fasting: it is for Me and I reward it” (Sahih al-Bukhari 1904). Fasting is a secret between you and Allah."],
      ["Forgiveness", "“Whoever fasts Ramadan out of faith and hoping for reward, his past sins are forgiven” (Sahih al-Bukhari 38)."],
      ["Ar-Rayyan", "Paradise has a gate called ar-Rayyan that only those who fast will enter (Sahih al-Bukhari 1896). Fasting is also a shield from sin and from the Fire (Sahih al-Bukhari 1894)."],
    ], [
      ["The goal of fasting named in al-Baqarah 2:183 is…", "Taqwa, mindfulness of Allah", ["Losing weight", "Saving money", "Being seen"], "“So that you may become mindful of Allah.”"],
      ["The gate of Paradise for those who fast is called…", "Ar-Rayyan", ["Al-Firdaws", "As-Salam", "Al-Kawthar"], "Sahih al-Bukhari 1896."],
      ["Fasting Ramadan with faith and hope of reward…", "Forgives past sins", ["Only counts if you are rich", "Has no special reward", "Replaces prayer"], "Sahih al-Bukhari 38."],
    ], ["al-Baqarah 2:183", "Sahih al-Bukhari 1904", "Sahih al-Bukhari 38"]),

    L("sawm-moon", "The moon: when Ramadan starts and ends", [
      ["Sighting", "“Fast when you see it and break your fast when you see it; if it is hidden from you, complete Sha'ban as thirty days” (Sahih al-Bukhari 1909)."],
      ["Lunar months", "An Islamic month is 29 or 30 days. Ramadan moves about 11 days earlier each year, so over a lifetime you fast it in every season."],
      ["Follow the authority", "In Nigeria the Sultan of Sokoto announces the start and end of Ramadan after sighting reports. Fasting with the Muslims of your land keeps the community united."],
      ["The day of doubt", "Don't fast the 30th of Sha'ban “just in case” as Ramadan when the moon wasn't sighted. Wait for the announcement."],
    ], [
      ["If the new moon is hidden by clouds on the 29th of Sha'ban…", "Complete Sha'ban as thirty days", ["Start fasting anyway", "Skip Ramadan", "Fast two days"], "Sahih al-Bukhari 1909."],
      ["An Islamic month has…", "29 or 30 days", ["Always 30 days", "31 days", "28 days"], "It follows the moon."],
      ["In Nigeria the start of Ramadan is announced by…", "The Sultan of Sokoto after sighting reports", ["Any WhatsApp group", "The weather service", "Each family alone"], "Fasting together keeps unity."],
    ], ["Sahih al-Bukhari 1909", "al-Baqarah 2:185"]),

    B["sawm-who"],

    L("sawm-intention", "The intention in the Maliki school", [
      ["At night", "The intention for an obligatory fast must be made at night, before Fajr: “Whoever does not intend the fast before dawn has no fast” (Sunan Abi Dawud 2454)."],
      ["One intention for the month", "In the Maliki school, one intention at the start of Ramadan covers all its days, as long as the fasting continues without a break."],
      ["When to renew", "If the run is broken, by travel, illness or menstruation, renew the intention each night once you start fasting again."],
      ["In the heart", "The intention is in the heart: knowing that tomorrow you are fasting Ramadan for Allah. Getting up for suhoor already shows it."],
    ], [
      ["In the Maliki school, for Ramadan you need…", "One intention at the start that covers the month", ["A new spoken intention every hour", "No intention at all", "An intention after Dhuhr"], "Unless the run is broken."],
      ["The intention for an obligatory fast must be made…", "At night, before Fajr", ["At 'Asr", "After iftar the next day", "Any time in the day"], "Sunan Abi Dawud 2454."],
      ["After days off for illness, you should…", "Renew the intention each night", ["Never fast again", "Fast without any intention", "Wait until next Ramadan"], "The run was broken."],
    ], ["Sunan Abi Dawud 2454"]),

    B["sawm-breakers"],

    L("sawm-day", "A fasting day, step by step", [
      ["Before Fajr", "Eat suhoor, even a sip of water, and stop at the true dawn (Fajr). Make du'a in the last part of the night: it is a time of answered prayer."],
      ["The day", "Pray each prayer on time, read Qur'an, keep your tongue clean, and work or study as normal. Fasting is not a reason to sleep through prayers."],
      ["Maghrib", "Break the fast as soon as the sun has set, with fresh or dry dates or water (Sunan Abi Dawud 2356). Then pray Maghrib."],
      ["The night", "Eat moderately, pray 'Isha and taraweeh, and sleep early enough to rise for suhoor."],
    ], [
      ["The fast ends…", "As soon as the sun has set", ["At 'Isha", "At midnight", "At 'Asr"], "Hasten the iftar."],
      ["The Prophet ﷺ broke his fast with…", "Dates, or water if there were none", ["Meat", "Bread only", "Nothing until 'Isha"], "Sunan Abi Dawud 2356."],
      ["Sleeping through Dhuhr and 'Asr while fasting is…", "Wrong: prayers must still be on time", ["Better", "Recommended", "Required"], "Fasting does not excuse prayer."],
    ], ["Sunan Abi Dawud 2356"]),

    B["sawm-sunnah"],

    L("sawm-limbs", "The fast of the eyes, ears and tongue", [
      ["More than food", "“Whoever does not give up false speech and acting on it, Allah has no need for him to give up his food and drink” (Sahih al-Bukhari 1903)."],
      ["Say: I am fasting", "“If someone fights or insults him, let him say: I am fasting” (Sahih al-Bukhari 1894)."],
      ["Eyes and phone", "Fast with your eyes too: lower your gaze, and fast from gossip, songs with bad words and endless scrolling."],
      ["Hunger that teaches", "Feel what the poor feel every day, and let it make you kinder and more generous."],
    ], [
      ["Someone insults you while fasting. The sunnah is to say…", "“I am fasting”", ["Insult back", "Break your fast", "Leave Islam"], "Sahih al-Bukhari 1894."],
      ["If a fasting person keeps lying, Allah…", "Has no need for him to leave food and drink", ["Doubles his reward", "Ignores it", "Accepts it fully"], "Sahih al-Bukhari 1903."],
      ["A complete fast also guards…", "The eyes, ears and tongue", ["Only the stomach", "Nothing else", "Only Fridays"], "The limbs fast too."],
    ], ["Sahih al-Bukhari 1903", "Sahih al-Bukhari 1894"]),

    L("sawm-sisters", "Sisters and the fast", [
      ["During the period", "A woman does not fast or pray during her period or nifas. She makes up the fasts later but not the prayers (Sahih Muslim 335)."],
      ["If bleeding stops", "If her bleeding stops before Fajr, she intends to fast and fasts that day, even if she makes ghusl after Fajr."],
      ["Pregnancy and breastfeeding", "If she fears for herself or the baby, she may break the fast and make it up later. In the Maliki school, a breastfeeding mother who breaks for the baby also feeds a poor person for each day."],
      ["No shame", "This is Allah's mercy, not a weakness. Spend those days in dhikr, du'a, charity and listening to the Qur'an."],
    ], [
      ["A woman who missed days because of her period…", "Makes up the fasts but not the prayers", ["Makes up both", "Makes up neither", "Makes up only prayers"], "Sahih Muslim 335."],
      ["If her period ends before Fajr, she…", "Fasts that day, even if ghusl is after Fajr", ["Can't fast that day", "Must wait a week", "Fasts half the day"], "Purity at Fajr is what counts."],
      ["During her period she can still…", "Make dhikr, du'a and give charity", ["Do nothing for Allah", "Only sleep", "Fast"], "Worship continues in other ways."],
    ], ["Sahih Muslim 335"]),

    L("sawm-children", "Teaching children to fast", [
      ["When it becomes fard", "Fasting is obligatory from puberty. Before that, children are trained gently, like with prayer."],
      ["The Companions' way", "The Companions made their young children fast and gave them toys of wool to play with until iftar (Sahih al-Bukhari 1960)."],
      ["Step by step", "Start with half days or weekends, praise every effort, and let them help prepare iftar and give food to neighbours."],
      ["Never harsh", "Don't force a sick or weak child. The goal is that they love Ramadan for life."],
    ], [
      ["Fasting becomes obligatory at…", "Puberty", ["Age 3", "Marriage", "Age 30"], "Before that it is training."],
      ["The Companions helped their fasting children by…", "Giving them toys until iftar", ["Beating them", "Hiding food", "Nothing"], "Sahih al-Bukhari 1960."],
      ["A good way to start a child is…", "Half days with praise", ["A full month at age 4", "Punishment", "Waiting until 20"], "Gradual and loving."],
    ], ["Sahih al-Bukhari 1960"]),

    B["sawm-qada"],

    L("sawm-voluntary", "Voluntary fasts through the year", [
      ["Mondays and Thursdays", "The Prophet ﷺ fasted Mondays and Thursdays and said deeds are presented to Allah on those days (Jami' at-Tirmidhi 747)."],
      ["Three days a month", "He advised fasting three days every month (Sahih al-Bukhari 1981), and the 13th, 14th and 15th, the white days, are best."],
      ["Six days of Shawwal", "“Whoever fasts Ramadan then follows it with six days of Shawwal, it is like fasting a lifetime” (Sahih Muslim 1164). Imam Malik was cautious lest people think they were part of Ramadan; many Maliki scholars say fast them, not straight after Eid and not as if obligatory."],
      ["Make up first", "If you owe Ramadan days, making them up comes first; it is a debt."],
    ], [
      ["The Prophet ﷺ regularly fasted on…", "Mondays and Thursdays", ["Fridays only", "Saturdays and Sundays", "Every day"], "Jami' at-Tirmidhi 747."],
      ["The white days are the…", "13th, 14th and 15th of the month", ["1st, 2nd and 3rd", "Last three days", "Any three"], "When the moon is full."],
      ["Fasting Ramadan and six of Shawwal is like…", "Fasting a lifetime", ["Fasting a week", "Nothing extra", "One Hajj"], "Sahih Muslim 1164."],
    ], ["Jami' at-Tirmidhi 747", "Sahih al-Bukhari 1981", "Sahih Muslim 1164"]),

    L("sawm-arafah-ashura", "'Arafah and 'Ashura", [
      ["The day of 'Arafah", "The 9th of Dhul-Hijjah. Fasting it “expiates the past year and the coming year” (Sahih Muslim 1162), for those not on Hajj."],
      ["'Ashura", "The 10th of Muharram, when Allah saved Musa from Pharaoh. Fasting it “expiates the past year” (Sahih Muslim 1162)."],
      ["Tasu'a", "The Prophet ﷺ intended to fast the 9th of Muharram as well (Sahih Muslim 1134), so fast the 9th and 10th."],
      ["The first ten of Dhul-Hijjah", "No days are better for good deeds than these ten (Sahih al-Bukhari 969): fast, give, make takbir and dhikr."],
    ], [
      ["Fasting the day of 'Arafah expiates…", "The past year and the coming year", ["Only one day", "Nothing", "Ten years"], "Sahih Muslim 1162."],
      ["'Ashura is on…", "The 10th of Muharram", ["The 9th of Dhul-Hijjah", "The 27th of Ramadan", "The 1st of Shawwal"], "Musa was saved on that day."],
      ["The best days of the year for good deeds are…", "The first ten of Dhul-Hijjah", ["The last ten of Sha'ban", "Any weekend", "The first ten of Safar"], "Sahih al-Bukhari 969."],
    ], ["Sahih Muslim 1162", "Sahih Muslim 1134", "Sahih al-Bukhari 969"]),

    L("sawm-forbidden", "Days you must not fast", [
      ["The two Eids", "Fasting on the day of Eid al-Fitr and Eid al-Adha is forbidden: they are days of celebration (Sahih al-Bukhari and Muslim)."],
      ["The days of tashriq", "The 11th, 12th and 13th of Dhul-Hijjah are “days of eating, drinking and remembering Allah” (Sahih Muslim 1141); only a pilgrim without a sacrifice may fast them."],
      ["Endless fasting", "Fasting every single day for life, without breaks, is not the sunnah. The best voluntary fast is the fast of Dawud: one day on, one day off (Sahih al-Bukhari 1976)."],
      ["A wife's voluntary fast", "A wife doesn't start a voluntary fast while her husband is present without his agreement (Sahih al-Bukhari 5195). This is about voluntary fasts, never Ramadan."],
    ], [
      ["Fasting on the day of Eid is…", "Forbidden", ["Recommended", "Obligatory", "Better than other days"], "Eid is for celebrating."],
      ["The days of tashriq are…", "The 11th to 13th of Dhul-Hijjah", ["The first three of Ramadan", "The 1st to 3rd of Muharram", "The last three of Sha'ban"], "Sahih Muslim 1141."],
      ["The best voluntary fast is…", "The fast of Dawud, a day on and a day off", ["Fasting every day for life", "Never fasting", "Fasting only on Eid"], "Sahih al-Bukhari 1976."],
    ], ["Sahih Muslim 1141", "Sahih al-Bukhari 1976", "Sahih al-Bukhari 5195"]),

    L("ramadan-quran", "Ramadan, the month of the Qur'an", [
      ["Revealed in Ramadan", "“The month of Ramadan in which the Qur'an was sent down, a guidance for people” (al-Baqarah 2:185)."],
      ["Jibril's review", "Jibril met the Prophet ﷺ every night of Ramadan and went over the Qur'an with him (Sahih al-Bukhari 6)."],
      ["Make a plan", "Four pages after each prayer finishes the Qur'an in a month. If that is too much, read a fixed amount daily with meaning, in Hausa or English."],
      ["Listen too", "Tafsir sessions in the mosque are a strong Nigerian tradition. Attend or listen, and write down one lesson each day."],
    ], [
      ["The Qur'an was sent down in…", "Ramadan", ["Rajab", "Shawwal", "Muharram"], "Al-Baqarah 2:185."],
      ["Every Ramadan, Jibril…", "Reviewed the Qur'an with the Prophet ﷺ", ["Stayed away", "Brought a new book", "Taught poetry"], "Sahih al-Bukhari 6."],
      ["Four pages after each prayer for 30 days…", "Completes the Qur'an", ["Completes one juz'", "Is too little to matter", "Is forbidden"], "Twenty pages a day."],
    ], ["al-Baqarah 2:185", "Sahih al-Bukhari 6"]),

    L("ramadan-taraweeh", "Taraweeh and standing at night", [
      ["Its reward", "“Whoever stands in prayer in Ramadan out of faith and hoping for reward, his past sins are forgiven” (Sahih al-Bukhari 37)."],
      ["In congregation", "'Umar gathered the people behind one imam, Ubayy ibn Ka'b, and the Muslims have prayed it together ever since (Sahih al-Bukhari 2010)."],
      ["How many rak'ahs", "The Prophet ﷺ prayed eleven at night (Sahih al-Bukhari 1147); twenty was prayed in 'Umar's time, and more in Madinah. All are valid: don't argue about the number."],
      ["Quality", "Pray two by two, calmly, with understanding. Finish with witr."],
    ], [
      ["Standing at night in Ramadan with faith…", "Forgives past sins", ["Is forbidden", "Has no reward", "Only counts at home"], "Sahih al-Bukhari 37."],
      ["Who gathered the people behind one imam for taraweeh?", "'Umar ibn al-Khattab", ["Abu Jahl", "Mu'awiyah", "Harun ar-Rashid"], "Sahih al-Bukhari 2010."],
      ["Eight or twenty rak'ahs of taraweeh are…", "Both valid, so don't argue", ["Only eight is valid", "Only twenty is valid", "Both wrong"], "The night prayer has no fixed limit."],
    ], ["Sahih al-Bukhari 37", "Sahih al-Bukhari 2010", "Sahih al-Bukhari 1147"]),

    L("ramadan-generosity", "Generosity in Ramadan", [
      ["Like the wind", "The Prophet ﷺ was the most generous of people, and most of all in Ramadan, “more generous than the blowing wind” (Sahih al-Bukhari 6)."],
      ["Feeding the fasting", "“Whoever gives iftar to a fasting person has a reward like his, without lessening his reward” (Jami' at-Tirmidhi 807)."],
      ["Close to home", "Start with relatives, neighbours, almajiri and widows nearby. A plate of food sent quietly is worth a lot."],
      ["Zakat al-Fitr", "Pay it before the Eid prayer for every member of your household, so the poor can celebrate too."],
    ], [
      ["In Ramadan the Prophet ﷺ was…", "More generous than the blowing wind", ["Less generous", "Only generous on Eid", "The same as always"], "Sahih al-Bukhari 6."],
      ["Giving iftar to a fasting person earns…", "A reward like his fast", ["Nothing", "A sin", "Half his reward taken"], "Jami' at-Tirmidhi 807."],
      ["Zakat al-Fitr is paid…", "Before the Eid prayer", ["A month after Eid", "Only by the rich", "Never"], "So the poor can celebrate."],
    ], ["Sahih al-Bukhari 6", "Jami' at-Tirmidhi 807"]),

    L("ramadan-last-ten", "The last ten nights", [
      ["Tighten the belt", "When the last ten began, the Prophet ﷺ tightened his waist-wrap, gave life to the night, and woke his family (Sahih al-Bukhari 2024)."],
      ["Wake the family", "Wake your spouse and children for at least part of the night: a few rak'ahs, a page of Qur'an, a du'a together."],
      ["Less of the world", "Cut down on markets, parties and phones in these nights. Shop for Eid earlier."],
      ["Finish strong", "“Deeds are by their endings.” Many people slow down at the end of Ramadan; this is when to speed up."],
    ], [
      ["In the last ten the Prophet ﷺ…", "Prayed through the night and woke his family", ["Rested more", "Travelled for trade", "Stopped fasting"], "Sahih al-Bukhari 2024."],
      ["The best time to do Eid shopping is…", "Before the last ten", ["During the odd nights", "On Laylat al-Qadr", "After 'Isha on the 27th"], "Keep the nights for worship."],
      ["The end of Ramadan is a time to…", "Increase worship", ["Slow down", "Give up", "Sleep more"], "Finish strong."],
    ], ["Sahih al-Bukhari 2024"]),

    L("ramadan-qadr", "Laylat al-Qadr", [
      ["Better than a thousand months", "“The Night of Decree is better than a thousand months” (al-Qadr 97:3): more than 83 years of worship."],
      ["When", "“Seek it in the odd nights of the last ten” (Sahih al-Bukhari 2017). Its date is hidden so we strive every night."],
      ["Its reward", "“Whoever stands in prayer on Laylat al-Qadr out of faith and hope of reward, his past sins are forgiven” (Sahih al-Bukhari 1901)."],
      ["The du'a", "'Aishah asked what to say. He taught: Allahumma innaka 'afuwwun tuhibbul-'afwa fa'fu 'anni, O Allah, You pardon and love to pardon, so pardon me (Jami' at-Tirmidhi 3513)."],
    ], [
      ["Laylat al-Qadr is better than…", "A thousand months", ["One week", "Ten days", "One month"], "Al-Qadr 97:3."],
      ["Seek it in…", "The odd nights of the last ten", ["The first night only", "Sha'ban", "Any month"], "Sahih al-Bukhari 2017."],
      ["The du'a taught for that night asks Allah for…", "Pardon", ["Wealth", "Fame", "A car"], "Allahumma innaka 'afuwwun…"],
    ], ["al-Qadr 97:1-5", "Sahih al-Bukhari 2017", "Jami' at-Tirmidhi 3513"]),

    L("ramadan-itikaf", "I'tikaf: staying in the mosque", [
      ["What it is", "Staying in the mosque with the intention of worship. The Prophet ﷺ did i'tikaf in the last ten of Ramadan until Allah took him (Sahih al-Bukhari 2026)."],
      ["Maliki conditions", "In the Maliki school i'tikaf is done in a mosque, while fasting, and the least is a day and a night. Ten days is best."],
      ["What breaks it", "Leaving the mosque without need, and intimacy with one's spouse (al-Baqarah 2:187). Going out for wudu, the toilet or food when no one can bring it is allowed."],
      ["Sisters", "A woman may make i'tikaf in a mosque with her husband's agreement and a safe, private place, as the Prophet's wives did."],
    ], [
      ["In the Maliki school, i'tikaf requires…", "Being in a mosque and fasting", ["Being at home", "Travel", "Nothing"], "A day and night at least."],
      ["Leaving the mosque to use the toilet…", "Is allowed, as a need", ["Breaks i'tikaf", "Is forbidden", "Needs a fine"], "Only leave for needs."],
      ["The Prophet ﷺ did i'tikaf in…", "The last ten of Ramadan", ["Muharram", "The first ten of Rajab", "Never"], "Sahih al-Bukhari 2026."],
    ], ["al-Baqarah 2:187", "Sahih al-Bukhari 2026"]),

    L("ramadan-eid", "Eid al-Fitr: the day of reward", [
      ["Takbir", "From sighting the moon until the prayer, say: Allahu akbar, Allahu akbar, la ilaha illallah, wallahu akbar, Allahu akbar wa lillahil-hamd (al-Baqarah 2:185)."],
      ["Before going out", "Make ghusl, wear your best clothes, pay zakat al-fitr, and eat an odd number of dates before the prayer (Sahih al-Bukhari 953)."],
      ["Two ways", "Go to the prayer one way and return another (Sahih al-Bukhari 986). Greet people: Taqabbalallahu minna wa minkum."],
      ["Halal joy", "Visit family, forgive old quarrels, and let children enjoy the day, without music with bad words, mixing or waste."],
    ], [
      ["Before the Eid al-Fitr prayer, the sunnah is to eat…", "An odd number of dates", ["Nothing", "Only meat", "A full feast"], "Sahih al-Bukhari 953."],
      ["Coming back from the Eid prayer, you…", "Take a different route", ["Use the same road", "Run", "Stay in the mosque all day"], "Sahih al-Bukhari 986."],
      ["A common Eid greeting is…", "Taqabbalallahu minna wa minkum", ["Happy new year", "Good luck", "Nothing"], "May Allah accept from us and you."],
    ], ["Sahih al-Bukhari 953", "Sahih al-Bukhari 986"]),

    L("ramadan-after", "After Ramadan: keeping the light", [
      ["Small and steady", "“The most beloved deeds to Allah are the most consistent, even if small” (Sahih Muslim 783)."],
      ["Keep one habit", "Choose one thing from Ramadan to keep: a page of Qur'an a day, two rak'ahs at night, or Monday fasts."],
      ["A sign of acceptance", "Scholars say one sign that a good deed was accepted is that another good deed follows it."],
      ["Don't undo it", "“Do not be like her who undoes her yarn after it was strongly spun” (an-Nahl 16:92). Don't go back to old sins after Ramadan."],
    ], [
      ["The most beloved deeds to Allah are…", "Consistent, even if small", ["Big but rare", "Seen by many", "Only in Ramadan"], "Sahih Muslim 783."],
      ["A sign a good deed was accepted is…", "Another good deed follows it", ["You feel proud", "You stop worshipping", "People praise you"], "Good leads to good."],
      ["After Ramadan the best plan is to…", "Keep one steady habit", ["Stop everything", "Wait for next Ramadan", "Only fast on Eid"], "Small and steady."],
    ], ["Sahih Muslim 783", "an-Nahl 16:92"]),
  ],
};
