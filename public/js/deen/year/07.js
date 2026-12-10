// Month 7: Zakat, charity, Hajj and sacrifice. Wealth that is purified, and the journey of a lifetime.
import { L } from "./kit.js";
import { B } from "./base.js";

export default {
  id: "m07", n: 7, title: "Zakat, Hajj and sacrifice", ar: "الزَّكَاة وَالْحَجّ", ic: "kaaba", tone: "gold",
  blurb: "Zakat on money, trade, livestock and crops with real examples, sadaqah and waqf, Hajj and 'Umrah step by step, the udhiyah and the 'aqiqah.",
  lessons: [
    L("zakat-pillar", "Zakat, the third pillar", [
      ["Purification", "“Take from their wealth a charity to purify them and cause them to grow” (at-Tawbah 9:103). Zakat cleans your money and your heart from greed."],
      ["Beside the prayer", "In the Qur'an, zakat is mentioned with the prayer again and again: “Establish the prayer and give the zakat” (al-Baqarah 2:43)."],
      ["A right, not a favour", "Zakat is the right of the poor in your wealth. Abu Bakr fought those who refused to pay it, saying he would not separate prayer from zakat (Sahih al-Bukhari 1400)."],
      ["A warning", "Those who hoard gold and silver and don't spend it in Allah's way are warned of a painful punishment (at-Tawbah 9:34-35)."],
    ], [
      ["Zakat is the ___ pillar of Islam.", "Third", ["First", "Fifth", "Second"], "After the shahadah and the prayer."],
      ["At-Tawbah 9:103 says zakat…", "Purifies and grows", ["Makes you poor", "Is optional", "Is only for kings"], "It cleans wealth and hearts."],
      ["Zakat is…", "The right of the poor in your wealth", ["A favour you may skip", "A tax for the government only", "A gift to the rich"], "It is owed."],
    ], ["at-Tawbah 9:103", "al-Baqarah 2:43", "Sahih al-Bukhari 1400"]),

    B["zakat-who"],

    L("zakat-gold-cash", "Zakat on gold, silver and money", [
      ["The nisab", "The minimum is 20 dinars of gold, about 85 g, or 200 dirhams of silver, about 595 g. Money, naira, dollars or savings, is measured against it; many scholars today use the gold value. Ask your local zakat body which they follow."],
      ["A year", "Zakat is due when your wealth stays at or above the nisab for a full lunar year (hawl)."],
      ["2.5%", "Pay one fortieth: 2.5% of the total, not just the profit."],
      ["Jewellery (Maliki)", "In the Maliki school, gold a woman wears for permitted adornment has no zakat. Gold kept as savings or for trade does."],
    ], [
      ["The gold nisab is about…", "85 g", ["10 g", "1 kg", "500 g"], "Twenty dinars."],
      ["Zakat on money is…", "2.5% after a lunar year at nisab", ["10% every month", "50% once", "Nothing"], "One fortieth."],
      ["In the Maliki school, gold jewellery a woman wears…", "Has no zakat", ["Has 10% zakat", "Must be sold", "Is haram"], "Gold kept as savings does."],
    ], ["Sunan Abi Dawud 1573", "al-Muwatta' of Imam Malik"]),

    L("zakat-trade", "Zakat on business and trade goods", [
      ["Trade goods", "Goods bought to sell, like stock in a shop, are zakatable. At the end of the year, value them at today's selling price, add your cash and money owed to you, and pay 2.5%."],
      ["The steady trader (Maliki)", "A trader who buys and sells all the time (mudir) picks one day each year, values everything and pays."],
      ["The one who waits (Maliki)", "Someone who buys and holds, waiting for a good price (muhtakir), pays zakat for one year when the goods are finally sold."],
      ["Not your tools", "Your shop building, machines, car and fridge used for the business are not counted, only the goods for sale."],
    ], [
      ["Trade goods are valued for zakat at…", "Today's selling price", ["The price you hope for in 10 years", "Zero", "Half the cost"], "On the zakat day."],
      ["A shop's freezer used to keep drinks cold is…", "Not counted", ["Counted at 10%", "Counted at 2.5%", "Must be sold"], "Only goods for sale."],
      ["A Maliki trader who buys land and waits for the price to rise pays…", "One year's zakat when he sells", ["Every month", "Nothing ever", "Double"], "The muhtakir rule."],
    ], ["al-Muwatta' of Imam Malik"]),

    L("zakat-livestock", "Zakat on livestock", [
      ["Which animals", "Camels, cattle, sheep and goats kept for a full year, once they reach the nisab."],
      ["Sheep and goats", "40 to 120: one sheep. 121 to 200: two. 201 to 399: three. Then one for every hundred (Sahih al-Bukhari 1454)."],
      ["Cattle", "From 30 cattle: a young calf (tabi'). From 40: an older cow (musinnah). The count rises in the same pattern (Sunan Abi Dawud, from Mu'adh)."],
      ["Fair choosing", "The collector takes an average animal, not the best and not the worst."],
    ], [
      ["Zakat on goats starts at…", "40", ["5", "1", "100"], "One sheep for 40 to 120."],
      ["For 150 sheep the zakat is…", "Two sheep", ["One sheep", "Five sheep", "Nothing"], "121 to 200 is two."],
      ["The animal given should be…", "Average", ["The very best", "The sickest", "The smallest"], "Fair to both sides."],
    ], ["Sahih al-Bukhari 1454", "Sunan Abi Dawud, the hadith of Mu'adh"]),

    L("zakat-crops", "Zakat on crops and harvests", [
      ["At harvest", "“Give its due on the day of its harvest” (al-An'am 6:141). Crops have no year to wait."],
      ["10% or 5%", "Rain-fed crops: one tenth. Crops watered by irrigation or pumps at cost: one twentieth (Sahih al-Bukhari 1483)."],
      ["Which crops (Maliki)", "Staple foods that are stored, like millet, sorghum, maize, rice, beans and wheat, and dates, raisins and oil crops like olives."],
      ["The nisab", "Five wasq, roughly 650 kg of the crop. Below that, no zakat on it."],
    ], [
      ["Crop zakat is paid…", "At harvest", ["After a year", "Only in Ramadan", "Never"], "Al-An'am 6:141."],
      ["A rain-fed millet farm pays…", "10%", ["2.5%", "5%", "50%"], "Watered by the sky."],
      ["A farm watered by a paid pump pays…", "5%", ["10%", "20%", "0%"], "Half, because of the cost."],
    ], ["al-An'am 6:141", "Sahih al-Bukhari 1483"]),

    L("zakat-calc", "Working out your zakat", [
      ["Step 1", "Pick your zakat day, one date each lunar year."],
      ["Step 2", "Add up cash at home, bank balances, savings, gold and silver not worn, trade goods at selling price, and money people owe you that you expect to get back."],
      ["Step 3", "Subtract debts due now that you must pay. If what's left is at or above the nisab, pay 2.5%."],
      ["Example", "Savings ₦1,800,000 + stock ₦1,200,000 − a debt due ₦200,000 = ₦2,800,000. If that is above the nisab on the day, zakat is ₦70,000."],
    ], [
      ["Which is counted for zakat?", "Money in the bank", ["Your house you live in", "Your clothes", "Your car for personal use"], "Personal use items are not counted."],
      ["2.5% of ₦2,800,000 is…", "₦70,000", ["₦7,000", "₦280,000", "₦28,000"], "2,800,000 ÷ 40."],
      ["A debt you must pay now is…", "Subtracted first", ["Added", "Ignored", "Doubled"], "Then check the nisab."],
    ]),

    B["zakat-who-receives"],

    L("zakat-pay", "Paying zakat the right way", [
      ["Intention", "Intend zakat when you hand it over or set it aside. Calling it a gift is fine; the receiver doesn't need to know."],
      ["Locally first", "Give in your own town first, to the people in the eight groups (at-Tawbah 9:60)."],
      ["Relatives", "You can give to relatives who are not your dependants, like a poor brother or aunt: it is charity and family ties together."],
      ["Don't delay", "Pay it on time. Delaying zakat with no reason is a sin, and the poor are waiting."],
    ], [
      ["Must the poor person be told it is zakat?", "No, your intention is enough", ["Yes, always", "Only in writing", "Only in the mosque"], "The intention is yours."],
      ["Can zakat go to a poor brother you don't support?", "Yes", ["Never", "Only on Eid", "Only half"], "Not to your dependants."],
      ["Zakat should first go to…", "Deserving people where you live", ["Rich friends", "Anyone abroad first", "Your children"], "Local need first."],
    ], ["at-Tawbah 9:60"]),

    B["zakat-fitr"],

    L("sadaqah-virtue", "The power of sadaqah", [
      ["It never decreases", "“Charity does not decrease wealth” (Sahih Muslim 2588)."],
      ["Shade", "Among the seven shaded on the Day of Judgment is one who gives so secretly that his left hand doesn't know what his right gave (Sahih al-Bukhari 1423)."],
      ["Everyone can give", "“Your smile to your brother is charity” (Jami' at-Tirmidhi 1956). Removing harm from the road is charity too."],
      ["Protection", "“Protect yourselves from the Fire, even with half a date” (Sahih al-Bukhari 1417)."],
    ], [
      ["Charity…", "Does not decrease wealth", ["Always makes you poor", "Is only for the rich", "Is useless"], "Sahih Muslim 2588."],
      ["A smile to your brother is…", "Charity", ["Weakness", "Wasted", "Pride"], "Jami' at-Tirmidhi 1956."],
      ["“Protect yourselves from the Fire even with…”", "Half a date", ["A house", "A camel", "Gold only"], "Sahih al-Bukhari 1417."],
    ], ["Sahih Muslim 2588", "Sahih al-Bukhari 1423", "Sahih al-Bukhari 1417"]),

    L("sadaqah-jariyah", "Charity that keeps flowing, and waqf", [
      ["Three things", "“When a person dies, his deeds end except three: ongoing charity, knowledge that benefits, or a righteous child who prays for him” (Sahih Muslim 1631)."],
      ["Waqf", "'Umar had valuable land at Khaybar. The Prophet ﷺ told him: keep the land and give its produce in charity. It couldn't be sold, gifted or inherited (Sahih al-Bukhari 2737). That is a waqf."],
      ["Ideas today", "A borehole, a classroom, Qur'ans or textbooks, a shop whose rent feeds orphans, or sharing beneficial knowledge."],
      ["Small together", "Many people contributing a little to a well or a school share the reward."],
    ], [
      ["Which keeps rewarding after death?", "Ongoing charity like a well", ["A party", "Unpaid debts", "A big house for show"], "Sahih Muslim 1631."],
      ["A waqf is property whose…", "Benefit is given forever while the asset is kept", ["Owner sells it quickly", "Profit goes to the rich", "Use is forbidden"], "Like 'Umar's land."],
      ["Who can share in sadaqah jariyah?", "Anyone, even with a small share", ["Only millionaires", "Only scholars", "Only men"], "Small together."],
    ], ["Sahih Muslim 1631", "Sahih al-Bukhari 2737"]),

    L("sadaqah-adab", "How to give", [
      ["No reminders", "“Do not cancel your charities with reminders and hurt” (al-Baqarah 2:264). Never embarrass the receiver."],
      ["Give what you love", "“You will not attain righteousness until you spend from what you love” (Al 'Imran 3:92). Don't give only what you would throw away."],
      ["Secret is better", "Giving openly is good, but giving secretly to the poor is better for you (al-Baqarah 2:271)."],
      ["Start at home", "Spending on your family with the right intention is charity too (Sahih al-Bukhari 55)."],
    ], [
      ["Reminding someone of your gift…", "Cancels the reward", ["Doubles it", "Is sunnah", "Is fine"], "Al-Baqarah 2:264."],
      ["Righteousness comes when you give…", "From what you love", ["Only leftovers", "Only to be seen", "Nothing"], "Al 'Imran 3:92."],
      ["Spending on your family with good intention is…", "Charity", ["Waste", "Not worship", "Forbidden"], "Sahih al-Bukhari 55."],
    ], ["al-Baqarah 2:264", "Al 'Imran 3:92", "al-Baqarah 2:271"]),

    L("hajj-pillar", "Hajj: the fifth pillar", [
      ["Once in a lifetime", "“Pilgrimage to the House is a duty owed to Allah by everyone who is able to make the way” (Al 'Imran 3:97). It is obligatory once (Sahih Muslim 1337)."],
      ["Conditions", "Muslim, adult, sane, free, and able: healthy enough, with money for the journey and for the family left behind, and a safe route."],
      ["Sisters", "A woman travels with a husband or mahram. For the obligatory Hajj, the Maliki school also allows a trustworthy group of women when no mahram is available. Follow the rules of the Hajj authorities."],
      ["The reward", "“An accepted Hajj has no reward except Paradise” (Sahih al-Bukhari 1773)."],
    ], [
      ["Hajj is obligatory…", "Once in a lifetime for those able", ["Every year", "Never", "Only for the old"], "Sahih Muslim 1337."],
      ["Someone who would leave his family with nothing to eat…", "Is not yet able", ["Must go anyway", "Must borrow at interest", "Must sell the house"], "Ability includes their needs."],
      ["The reward of an accepted Hajj is…", "Paradise", ["A certificate", "Money", "Nothing"], "Sahih al-Bukhari 1773."],
    ], ["Al 'Imran 3:97", "Sahih Muslim 1337", "Sahih al-Bukhari 1773"]),

    L("hajj-pillars", "The pillars of Hajj in the Maliki school", [
      ["Four pillars", "Ihram, sa'y between Safa and Marwah, standing at 'Arafah, and tawaf al-ifadah. Miss one and the Hajj is not complete."],
      ["'Arafah is Hajj", "“Hajj is 'Arafah” (Jami' at-Tirmidhi 889). Missing the standing at 'Arafah means missing Hajj that year."],
      ["The wajibat", "Other duties, like staying at Muzdalifah, stoning, shaving and tawaf al-qudum, are made up with a sacrifice (dam) if missed."],
      ["Sunnahs", "Ghusl for ihram, the talbiyah, raml in the first tawaf, and much du'a."],
    ], [
      ["Which is a pillar of Hajj in the Maliki school?", "Standing at 'Arafah", ["Visiting Madinah", "Buying gifts", "Staying in a hotel"], "“Hajj is 'Arafah.”"],
      ["A missed wajib like staying at Muzdalifah is made up by…", "A sacrifice (dam)", ["Nothing", "Repeating Hajj", "Fasting a year"], "Pillars cannot be replaced."],
      ["How many pillars of Hajj in the Maliki school?", "Four", ["Two", "Seven", "Ten"], "Ihram, sa'y, 'Arafah, tawaf al-ifadah."],
    ], ["Jami' at-Tirmidhi 889"]),

    L("hajj-ihram", "Ihram and its rules", [
      ["The miqat", "Pilgrims enter ihram at set points. On flights from Nigeria, the crew announces the miqat; many put on the ihram clothes before boarding and make the intention when announced."],
      ["Clothes", "Men wear two plain white sheets and no head covering. Women wear their normal modest clothes but no niqab or gloves."],
      ["Talbiyah", "Labbayk Allahumma labbayk, labbayk la sharika laka labbayk, innal-hamda wan-ni'mata laka wal-mulk, la sharika lak (Sahih al-Bukhari 1549)."],
      ["Forbidden in ihram", "Perfume, cutting hair or nails, hunting, intimacy, and making a marriage contract; for men, also sewn clothes and covering the head."],
    ], [
      ["Men in ihram wear…", "Two plain white sheets", ["Any suit", "A cap and gown", "Black clothes"], "No head covering."],
      ["In ihram, which is forbidden?", "Perfume", ["Drinking water", "Praying", "Making du'a"], "Also hair and nails."],
      ["A woman in ihram doesn't wear…", "Niqab or gloves", ["Hijab", "Modest clothes", "Shoes"], "Otherwise normal modest dress."],
    ], ["Sahih al-Bukhari 1549", "al-Baqarah 2:197"]),

    L("hajj-types", "Three ways to do Hajj", [
      ["Ifrad", "Hajj alone. In the Maliki school this is the best way."],
      ["Tamattu'", "'Umrah first in the Hajj months, leave ihram, then a new ihram for Hajj. A sacrifice (hady) is due."],
      ["Qiran", "'Umrah and Hajj together in one ihram. A hady is due too."],
      ["Choose with your group", "All three are valid. Many Nigerian pilgrims do tamattu' because of long stays. Follow your group's scholars and plan the hady."],
    ], [
      ["In the Maliki school, the best type is…", "Ifrad", ["Tamattu'", "Qiran", "None"], "Hajj alone."],
      ["'Umrah, then leaving ihram, then a new ihram for Hajj is…", "Tamattu'", ["Ifrad", "Qiran", "Tawaf"], "A hady is due."],
      ["Are all three types valid?", "Yes", ["Only ifrad", "Only qiran", "None"], "Choose with your group."],
    ], ["al-Baqarah 2:196", "Sahih Muslim 1211"]),

    L("hajj-days", "The days of Hajj, step by step", [
      ["8th: Mina", "Go to Mina, pray Dhuhr to Fajr there, shortening the four-rak'ah prayers."],
      ["9th: 'Arafah", "After noon, stand at 'Arafah in du'a until sunset. Then go to Muzdalifah, pray Maghrib and 'Isha together and rest; collect small pebbles."],
      ["10th: Eid", "Stone Jamrat al-'Aqabah with seven pebbles, sacrifice if due, shave or cut the hair, then tawaf al-ifadah and sa'y if not done."],
      ["11th to 13th", "Stay in Mina and stone the three jamarat each day after noon, smallest to largest. Leave after the 12th or 13th, and make the farewell tawaf before going home."],
    ], [
      ["The day of 'Arafah is the…", "9th of Dhul-Hijjah", ["8th", "10th", "1st"], "Stand in du'a until sunset."],
      ["On the 10th, the first thing done at Mina is…", "Stoning Jamrat al-'Aqabah", ["The farewell tawaf", "Going to 'Arafah", "Sleeping"], "Then sacrifice, shave, tawaf."],
      ["The last thing before leaving Makkah is…", "The farewell tawaf", ["Shopping", "Stoning", "Ihram"], "Tawaf al-wada'."],
    ], ["Sahih Muslim 1218"]),

    L("hajj-umrah", "'Umrah, step by step", [
      ["Its ruling", "In the Maliki school 'Umrah is a strong sunnah once in a lifetime. It can be done any time of the year."],
      ["Steps", "Ihram from the miqat, tawaf of seven circuits around the Ka'bah, two rak'ahs behind Maqam Ibrahim, sa'y of seven between Safa and Marwah, then shave or cut the hair."],
      ["In Ramadan", "“'Umrah in Ramadan is equal to a Hajj” in reward (Sahih al-Bukhari 1782). It does not replace the obligatory Hajj."],
      ["Between two", "“One 'Umrah to the next expiates what is between them” (Sahih al-Bukhari 1773)."],
    ], [
      ["How many circuits in tawaf?", "Seven", ["Three", "Five", "Ten"], "Starting from the Black Stone."],
      ["'Umrah in Ramadan…", "Equals a Hajj in reward, but doesn't replace it", ["Replaces Hajj", "Is forbidden", "Has no reward"], "Sahih al-Bukhari 1782."],
      ["'Umrah ends with…", "Shaving or cutting the hair", ["Stoning", "'Arafah", "A sacrifice always"], "Then ihram is over."],
    ], ["Sahih al-Bukhari 1782", "Sahih al-Bukhari 1773"]),

    L("hajj-madinah", "Madinah and the Prophet's mosque", [
      ["Its mosque", "“A prayer in this mosque of mine is better than a thousand prayers elsewhere, except al-Masjid al-Haram” (Sahih al-Bukhari 1190)."],
      ["The Rawdah", "“Between my house and my pulpit is a garden of the gardens of Paradise” (Sahih al-Bukhari 1196)."],
      ["Greeting", "Pilgrims greet the Prophet ﷺ and his two Companions Abu Bakr and 'Umar with salam, calmly and with respect, and make du'a to Allah."],
      ["Quba'", "Praying two rak'ahs in Masjid Quba' is like an 'Umrah in reward (Sunan Ibn Majah 1412)."],
    ], [
      ["A prayer in the Prophet's mosque is better than…", "A thousand elsewhere", ["Ten", "None", "A million"], "Except al-Masjid al-Haram."],
      ["The Rawdah is…", "Between the Prophet's house and pulpit", ["In Makkah", "At 'Arafah", "In Jerusalem"], "A garden of Paradise."],
      ["Visiting Madinah is…", "A blessed visit, not a pillar of Hajj", ["A pillar of Hajj", "Forbidden", "Required before 'Arafah"], "Hajj is complete without it."],
    ], ["Sahih al-Bukhari 1190", "Sahih al-Bukhari 1196"]),

    L("udhiyah", "The Eid sacrifice (udhiyah)", [
      ["Ruling", "In the Maliki school the udhiyah is a strong sunnah for whoever can afford it. One animal can be for a man and his household."],
      ["The animal", "Sheep or goat at least a year old, a cow about three, a camel five. Not one-eyed, clearly sick, clearly lame or very thin (Sunan Abi Dawud 2802)."],
      ["The time", "After the imam's Eid prayer and sacrifice on the 10th, until sunset on the 12th. Slaughtering before the prayer doesn't count (Sahih al-Bukhari 5545)."],
      ["Hair and nails, and sharing", "Whoever will sacrifice avoids cutting hair and nails from the 1st of Dhul-Hijjah (Sahih Muslim 1977). Eat some, gift some and give some to the poor; don't sell any part, not even the skin."],
    ], [
      ["In the Maliki school, the udhiyah is…", "A strong sunnah for those able", ["Obligatory for the poor", "Forbidden", "Only for pilgrims"], "One animal for the household."],
      ["A sacrifice before the Eid prayer…", "Doesn't count as udhiyah", ["Is best", "Counts double", "Is fine"], "Sahih al-Bukhari 5545."],
      ["Which part may be sold?", "None, not even the skin", ["The skin", "The head", "Half the meat"], "Give it away."],
    ], ["Sunan Abi Dawud 2802", "Sahih al-Bukhari 5545", "Sahih Muslim 1977"]),

    L("aqiqah", "The 'aqiqah and naming", [
      ["The seventh day", "“Every child is held in pledge for his 'aqiqah, sacrificed for him on the seventh day; his head is shaved and he is named” (Sunan Abi Dawud 2838)."],
      ["Maliki way", "One sheep for a boy or a girl, with the same conditions as the udhiyah. The day of birth isn't counted if the baby was born after Fajr."],
      ["Hair and charity", "Shave the baby's head and give the weight of the hair in silver to charity. Give the child a good name with a good meaning."],
      ["Suna", "The Hausa naming day can follow the sunnah: a simple gathering, the name announced, du'a, and food shared with the poor, without debts or waste."],
    ], [
      ["The 'aqiqah is on the…", "Seventh day", ["Fortieth day", "First birthday", "Wedding day"], "Sunan Abi Dawud 2838."],
      ["In the Maliki school, a boy's 'aqiqah is…", "One sheep", ["Two cows", "Nothing", "A camel only"], "Same for a girl."],
      ["The weight of the baby's hair is given in…", "Silver, to charity", ["Food to the rich", "Gold to the parents", "Nothing"], "With a good name."],
    ], ["Sunan Abi Dawud 2838"]),
  ],
};
