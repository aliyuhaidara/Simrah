// Month 10: Money and work. Trade, riba and its alternatives, debts, partnerships, work, bribery, Islamic banking and wills.
import { L } from "./kit.js";
import { B } from "./base.js";

export default {
  id: "m10", n: 10, title: "Money and work", ar: "الْمُعَامَلَات", ic: "briefcase", tone: "teal",
  blurb: "Fair trade, gharar, the kinds of riba, writing down debts, salam, partnerships, wages, bribery, hoarding, Islamic banking and takaful in Nigeria, and the will.",
  lessons: [
    L("money-view", "How Islam sees money", [
      ["A trust", "Wealth belongs to Allah; we are trustees. On the Day of Judgment every person is asked about his wealth: where he earned it and how he spent it (Jami' at-Tirmidhi 2417)."],
      ["Not evil, not everything", "“This wealth is green and sweet”: blessed for whoever takes it rightly, never satisfying for whoever takes it greedily (Sahih al-Bukhari 1472)."],
      ["The upper hand", "“The upper hand is better than the lower hand”: giving is better than asking (Sahih al-Bukhari 1472). Work hard so you can give."],
      ["Contentment", "“Richness is not having many things; richness is a content soul” (Sahih al-Bukhari 6446)."],
    ], [
      ["On the Day of Judgment we're asked about our wealth…", "Where it came from and how it was spent", ["Only how much we had", "Nothing", "Only our car"], "Jami' at-Tirmidhi 2417."],
      ["True richness is…", "A content soul", ["A big account", "Many houses", "Fame"], "Sahih al-Bukhari 6446."],
      ["The upper hand that is better is the one that…", "Gives", ["Takes", "Hides", "Begs"], "Sahih al-Bukhari 1472."],
    ], ["Jami' at-Tirmidhi 2417", "Sahih al-Bukhari 1472", "Sahih al-Bukhari 6446"]),

    B["muamalat-earning"],

    L("trade-rules", "What makes a sale valid", [
      ["Consent", "“Do not consume one another's wealth unjustly, but trade by mutual consent” (an-Nisa' 4:29). A sale under pressure or trickery is not fair."],
      ["Known and owned", "The goods and the price must be known, and you must own what you sell: “Do not sell what you do not have” (Sunan Abi Dawud 3503)."],
      ["Able to deliver", "You must be able to hand it over: not a runaway animal or goods you can't get."],
      ["Halal goods", "Selling something haram, like alcohol or stolen goods, is haram even if both agree."],
    ], [
      ["A valid sale needs…", "Mutual consent", ["Pressure", "Trickery", "A lie"], "An-Nisa' 4:29."],
      ["Selling a phone you don't own yet and can't get is…", "Not allowed", ["Fine", "Sunnah", "Smart"], "Sunan Abi Dawud 3503."],
      ["Selling stolen goods with agreement is…", "Haram", ["Halal if agreed", "Fine if cheap", "Makruh only"], "The goods must be halal."],
    ], ["an-Nisa' 4:29", "Sunan Abi Dawud 3503"]),

    L("trade-cheating", "Cheating, defects and false oaths", [
      ["Not of us", "The Prophet ﷺ put his hand into a pile of grain and found the inside wet. He said: “Whoever cheats is not of us” (Sahih Muslim 102)."],
      ["Weights", "“Woe to those who give short measure” (al-Mutaffifin 83:1-3): faulty scales, short litres of fuel, or a mudu that isn't full."],
      ["False oaths", "Allah will not speak to the one who sells his goods with false oaths on the Day of Judgment (Sahih Muslim 106)."],
      ["Show the defect", "Tell the buyer about every defect you know: a cracked screen, a car problem, an old date."],
    ], [
      ["Hiding wet grain under dry grain is…", "Cheating", ["Good marketing", "Fine", "Sunnah"], "Sahih Muslim 102."],
      ["Selling a phone with a hidden fault you know about is…", "Haram unless you tell the buyer", ["Fine", "Smart", "Halal"], "Show the defect."],
      ["Selling with false oaths leads to…", "Allah not speaking to you on the Last Day", ["More reward", "Nothing", "Blessing"], "Sahih Muslim 106."],
    ], ["Sahih Muslim 102", "al-Mutaffifin 83:1-3", "Sahih Muslim 106"]),

    L("trade-gharar", "Gharar: dangerous uncertainty", [
      ["The rule", "The Prophet ﷺ forbade the sale of gharar (Sahih Muslim 1513): deals where a key part is unknown or depends on chance."],
      ["Examples", "Fish still in the river, an unborn calf, fruit before it starts to ripen, or a sealed box with unknown contents for a high price."],
      ["Small is forgiven", "A little uncertainty that can't be avoided, like the inside of a watermelon or the foundation of a house, is fine."],
      ["Today", "Be careful with schemes where you don't know what you are buying or where your money goes, and with “guaranteed” returns."],
    ], [
      ["Gharar means…", "Uncertainty that makes a deal unfair", ["Profit", "Charity", "A contract"], "Sahih Muslim 1513."],
      ["Selling fish still in the river is…", "Gharar", ["Fine", "Recommended", "Salam"], "You can't know or deliver it."],
      ["Not knowing the inside of a watermelon is…", "Small uncertainty that is forgiven", ["Haram", "Riba", "Gambling"], "It can't be avoided."],
    ], ["Sahih Muslim 1513"]),

    B["muamalat-riba"],

    L("riba-types", "The two kinds of riba", [
      ["Riba of loans", "Any increase agreed on a loan: borrow ₦100,000, pay back ₦120,000. This is the riba the Qur'an declares war on (al-Baqarah 2:278-279)."],
      ["Riba in exchange", "Gold, silver, wheat, barley, dates and salt are exchanged like for like, equal and hand to hand (Sahih Muslim 1587). Scholars apply this to money: changing currencies must be on the spot."],
      ["Late fees", "Charging extra for late payment on a debt is riba. A buyer who pays late is reminded, not fined for profit."],
      ["The scholars' rule", "Any loan that brings the lender an agreed benefit is riba: a gift demanded, free rent, or a higher price."],
    ], [
      ["Borrowing ₦100,000 and agreeing to repay ₦120,000 is…", "Riba", ["Charity", "A gift", "Trade"], "Al-Baqarah 2:278-279."],
      ["Exchanging naira for dollars must be…", "On the spot", ["With a delay for profit", "Only by bank loan", "Forbidden"], "Hand to hand."],
      ["A fee for paying a debt late is…", "Riba", ["Halal", "Sunnah", "Zakat"], "Debts don't grow."],
    ], ["al-Baqarah 2:278-279", "Sahih Muslim 1587"]),

    L("money-loans", "Loans and writing down debts", [
      ["A good loan", "Lending without interest to help someone is a great charity, called qard hasan."],
      ["Write it down", "“When you take a debt for a fixed term, write it down” (al-Baqarah 2:282), the longest verse in the Qur'an, with witnesses."],
      ["Give time", "“If the debtor is in hardship, give him time until it is easy” (al-Baqarah 2:280). Forgiving it is even better."],
      ["Pay back", "“A believer's soul is held by his debt until it is paid” (Jami' at-Tirmidhi 1078). “A rich person delaying payment is injustice” (Sahih al-Bukhari 2400)."],
    ], [
      ["Al-Baqarah 2:282 tells us to…", "Write down debts", ["Forget debts", "Charge interest", "Hide loans"], "The longest verse."],
      ["If your debtor is in hardship…", "Give him time", ["Shame him online", "Add interest", "Take his house"], "Al-Baqarah 2:280."],
      ["A rich person who delays paying his debt is…", "Doing injustice", ["Smart", "Fine", "Patient"], "Sahih al-Bukhari 2400."],
    ], ["al-Baqarah 2:280-282", "Jami' at-Tirmidhi 1078", "Sahih al-Bukhari 2400"]),

    L("money-salam", "Salam, istisna' and murabahah", [
      ["Salam", "Paying now for goods delivered later, like paying a farmer before harvest. Allowed with a known amount, quality and date (Sahih al-Bukhari 2240)."],
      ["Istisna'", "Ordering something to be made, like furniture or a building, at an agreed price and description."],
      ["Murabahah", "The seller buys the item, owns it, then sells it to you at cost plus a known profit, often paid in instalments. Islamic banks use it for cars and equipment."],
      ["The key", "The seller must truly own and carry the risk of the item before selling it. Otherwise it is just a loan with interest in disguise."],
    ], [
      ["Paying a farmer now for maize delivered after harvest is…", "Salam", ["Riba", "Gharar", "Gambling"], "Sahih al-Bukhari 2240."],
      ["In murabahah the seller must…", "Own the item before selling it", ["Never see it", "Charge late fees", "Lend you cash"], "Or it's a hidden loan."],
      ["Ordering a wardrobe to be made is…", "Istisna'", ["Salam", "Ijarah", "Khul'"], "Made to order."],
    ], ["Sahih al-Bukhari 2240"]),

    L("money-partnership", "Partnerships: musharakah and mudarabah", [
      ["Musharakah", "Partners put in money (and often work); profit is shared by an agreed ratio, and loss by each one's share of the capital."],
      ["Mudarabah (qirad)", "One gives money, the other works. Profit is shared by an agreed percentage; if money is lost without negligence, the investor bears it. Imam Malik discusses qirad in al-Muwatta'."],
      ["No guarantees", "The working partner can't guarantee the capital or a fixed profit; that turns it into riba."],
      ["Write it", "Write the terms, choose honest partners, and keep clear records."],
    ], [
      ["In mudarabah, profit is shared by…", "An agreed percentage", ["A fixed amount always", "Whoever is louder", "The bank's rate"], "Never a fixed sum."],
      ["Promising the investor a fixed ₦50,000 a month regardless is…", "Riba, not partnership", ["Halal mudarabah", "Sunnah", "Takaful"], "No guarantees."],
      ["In musharakah, losses are shared by…", "Each partner's share of capital", ["The poorest partner", "Nobody", "The customers"], "Fair to all."],
    ], ["al-Muwatta' of Imam Malik"]),

    L("money-ijarah", "Renting and hiring (ijarah)", [
      ["Hiring", "A known job for a known wage. “Give the worker his wage before his sweat dries” (Sunan Ibn Majah 2443)."],
      ["Renting", "A house, shop or car rented for a known period and rent. The owner is responsible for major repairs; the tenant for careful use."],
      ["Leasing in Islamic banks", "Ijarah is used to lease equipment, cars and homes, sometimes ending with ownership."],
      ["Fair terms", "Agree everything at the start, and don't change the deal later by force."],
    ], [
      ["The worker should be paid…", "Before his sweat dries", ["Next year", "Whenever you like", "Never"], "Sunan Ibn Majah 2443."],
      ["Renting a shop needs…", "A known period and rent", ["No agreement", "Interest", "Only a handshake with no terms"], "Clear terms."],
      ["Ijarah means…", "Renting or hiring", ["Divorce", "Fasting", "Charity"], "Paying for use or work."],
    ], ["Sunan Ibn Majah 2443"]),

    L("work-employee", "A trustworthy worker", [
      ["Strong and trustworthy", "“The best you can hire is the strong and the trustworthy” (al-Qasas 28:26)."],
      ["Amanah", "Your time at work is paid: come on time, do the job well, and don't use work hours or property for yourself without permission."],
      ["No ghost work", "Ghost workers, fake receipts and padded contracts are theft from the public, a heavy sin."],
      ["Work is worship", "With the right intention, honest work to feed your family is worship."],
    ], [
      ["The best person to hire is…", "Strong and trustworthy", ["The richest", "A relative only", "The loudest"], "Al-Qasas 28:26."],
      ["Padding a contract is…", "Theft", ["Smart business", "Sunnah", "Fine"], "Public money is a trust."],
      ["Honest work for your family with good intention is…", "Worship", ["Worldly only", "Wasted", "Makruh"], "Intention changes it."],
    ], ["al-Qasas 28:26"]),

    L("work-employer", "A just employer", [
      ["Allah is against him", "Allah said: three I will oppose on the Day of Judgment, among them a man who hired a worker, got the work, and didn't pay him (Sahih al-Bukhari 2227)."],
      ["Your brothers", "“Your workers are your brothers… don't burden them beyond their ability, and if you do, help them” (Sahih al-Bukhari 30)."],
      ["House helps", "Feed house helps from what you eat, give them rest, let them pray, and never beat or insult them."],
      ["Fair pay", "Agree the wage clearly, pay on time, and don't cut it unfairly."],
    ], [
      ["Allah opposes the employer who…", "Doesn't pay the worker", ["Pays on time", "Gives a bonus", "Thanks his workers"], "Sahih al-Bukhari 2227."],
      ["Workers should not be burdened…", "Beyond their ability", ["Ever with work", "On Fridays only", "At all"], "Sahih al-Bukhari 30."],
      ["A house help should be…", "Fed, rested and treated kindly", ["Beaten when slow", "Kept from prayer", "Unpaid"], "They are brothers and sisters."],
    ], ["Sahih al-Bukhari 2227", "Sahih al-Bukhari 30"]),

    L("money-bribery", "Bribery and gifts to officials", [
      ["Cursed", "“Allah's curse is on the one who gives a bribe and the one who takes it” (Sunan Abi Dawud 3580)."],
      ["A gift to an official", "A collector said, “This is for you and this was gifted to me.” The Prophet ﷺ said: why didn't he sit in his parents' house and see if gifts came to him? (Sahih al-Bukhari 7174)."],
      ["Under any name", "Egunje, settlement, “something for the boys”: changing the name doesn't change the ruling."],
      ["When forced", "If you are forced to pay just to get your own clear right, many scholars say the sin is on the taker. Never pay to take someone else's right or to cheat."],
    ], [
      ["The one who gives a bribe and the one who takes it are…", "Both cursed", ["Both fine", "Only the taker is wrong", "Rewarded"], "Sunan Abi Dawud 3580."],
      ["Gifts given to an official because of his job are…", "Not his to keep", ["His salary", "Sunnah", "Zakat"], "Sahih al-Bukhari 7174."],
      ["Calling a bribe “settlement”…", "Doesn't change the ruling", ["Makes it halal", "Makes it charity", "Makes it sunnah"], "Names don't change reality."],
    ], ["Sunan Abi Dawud 3580", "Sahih al-Bukhari 7174"]),

    L("money-hoarding", "Hoarding and price-gouging", [
      ["The sinner", "“No one hoards except a sinner” (Sahih Muslim 1605): holding back food that people need so the price goes up."],
      ["In crisis", "Hiding fuel, rice or medicine during a shortage to sell at crazy prices harms the whole community."],
      ["Fair profit", "Profit is halal. Trade with mercy: “May Allah have mercy on a man who is easy when he buys, sells and asks for his due” (Sahih al-Bukhari 2076)."],
      ["Blessing", "Honest traders find barakah in small profits; cheats lose it even when they gain."],
    ], [
      ["Hoarding food to raise prices is…", "Sinful", ["Smart", "Sunnah", "Charity"], "Sahih Muslim 1605."],
      ["Allah has mercy on a trader who is…", "Easy in buying and selling", ["Harsh", "Greedy", "Deceptive"], "Sahih al-Bukhari 2076."],
      ["Normal profit in trade is…", "Halal", ["Haram", "Riba", "Gharar"], "Trade with mercy."],
    ], ["Sahih Muslim 1605", "Sahih al-Bukhari 2076"]),

    L("money-banking", "Islamic banking in Nigeria", [
      ["Non-interest banks", "Nigeria has full non-interest banks, such as Jaiz Bank, TAJBank and Lotus Bank, and non-interest windows in some other banks, overseen by Shari'ah boards."],
      ["How they earn", "Instead of interest they use murabahah, ijarah, musharakah and mudarabah: trade, leasing and partnership."],
      ["Sukuk", "Sukuk are Islamic bonds backed by real assets. The Federal Government has issued sukuk since 2017 to build roads."],
      ["Be wise", "Ask how a product works, read the terms, and prefer products approved by a credible Shari'ah board."],
    ], [
      ["Instead of interest, Islamic banks use…", "Trade, leasing and partnership", ["Higher interest", "Lotteries", "Nothing"], "Murabahah, ijarah, musharakah."],
      ["Sukuk are…", "Islamic bonds backed by assets", ["Loans with interest", "Lottery tickets", "Gold coins"], "Used to build roads in Nigeria."],
      ["Before using a product, you should…", "Ask how it works", ["Trust the name only", "Sign blindly", "Ignore the terms"], "Be wise."],
    ]),

    L("money-takaful", "Insurance and takaful", [
      ["The concern", "Many scholars say conventional insurance contains gharar and riba."],
      ["Takaful", "A cooperative fund: members contribute as donations to help whoever suffers a loss. The operator manages it for a fee or profit share. Nigeria has takaful operators."],
      ["When the law requires it", "Where the law requires insurance, like third-party motor insurance, scholars allow it."],
      ["Ask", "Insurance is a detailed topic. When in doubt, choose takaful and ask a qualified scholar."],
    ], [
      ["Takaful is based on…", "Members helping each other from a shared fund", ["Interest", "Betting", "Nothing"], "Cooperation."],
      ["Third-party motor insurance required by law is…", "Allowed by scholars", ["Always haram", "Required by the Qur'an", "Shirk"], "Necessity of law."],
      ["Many scholars' concern with conventional insurance is…", "Gharar and riba", ["Its colour", "Its name only", "Nothing"], "Choose takaful when possible."],
    ]),

    L("money-investing", "Halal saving and investing", [
      ["Save", "Planning for your family is wise: Yusuf stored grain in the good years for the hard years (Yusuf 12:47-48)."],
      ["Halal investments", "Shares in halal businesses, real estate, farming, trade partnerships, gold, and Islamic funds."],
      ["Screen it", "Avoid companies whose main business is alcohol, gambling, interest banking, pork or indecent entertainment."],
      ["Too good to be true", "“Double your money in 30 days” is almost always a Ponzi scheme or riba. Protect your family's money."],
    ], [
      ["Yusuf saved grain in the good years. This teaches…", "Planning ahead", ["Wasting", "Hoarding to cheat", "Laziness"], "Yusuf 12:47-48."],
      ["Shares in a beer company are…", "Not halal", ["Halal", "Sunnah", "Zakat-free"], "Screen the business."],
      ["“Double your money in 30 days” usually means…", "A scam or riba", ["Barakah", "A sure thing", "Zakat"], "Too good to be true."],
    ], ["Yusuf 12:47-48"]),

    L("money-debts-today", "Loan apps, cards and buy now pay later", [
      ["Loan apps", "Quick loan apps charge heavy interest and often shame borrowers to their contacts. Both the riba and the shaming are haram."],
      ["Credit cards", "A card is only safe if you never pay interest, and a debit card or a non-interest card is better."],
      ["Instalments", "Buying an item in instalments at a higher, fixed price agreed at the start is allowed. A price that grows when you pay late is riba."],
      ["Live within your means", "Before borrowing, ask: do I need it, or do I want to impress? Make du'a against debt: Allahumma inni a'udhu bika minal-ma'thami wal-maghram (Sahih al-Bukhari 832)."],
    ], [
      ["A loan app charging 30% interest is…", "Riba", ["Halal", "Takaful", "Charity"], "Avoid them."],
      ["A fixed higher price paid in instalments agreed at the start is…", "Allowed", ["Riba", "Gambling", "Haram always"], "It's a sale, not a loan."],
      ["The Prophet ﷺ sought refuge from…", "Sin and debt", ["Work", "Marriage", "Trade"], "Sahih al-Bukhari 832."],
    ], ["Sahih al-Bukhari 832"]),

    B["muamalat-betting"],

    L("money-spending", "Spending wisely", [
      ["The middle way", "The servants of the Most Merciful “are neither wasteful nor stingy, but in between” (al-Furqan 25:67)."],
      ["Family first", "Of a dinar spent in Allah's way, on a slave, on a poor person or on your family, “the greatest in reward is the one you spend on your family” (Sahih Muslim 995)."],
      ["Waste", "“The wasteful are brothers of the devils” (al-Isra' 17:27): food thrown away, money spent to show off."],
      ["Budget", "Plan a budget: needs first, then zakat and charity, then savings, then wants."],
    ], [
      ["The servants of the Most Merciful spend…", "In between waste and stinginess", ["As much as possible", "Nothing", "Only on themselves"], "Al-Furqan 25:67."],
      ["The money with the greatest reward is spent on…", "Your family", ["Showing off", "Gambling", "Nothing"], "Sahih Muslim 995."],
      ["In a budget, needs come…", "First", ["Last", "Never", "After wants"], "Then zakat and savings."],
    ], ["al-Furqan 25:67", "Sahih Muslim 995", "al-Isra' 17:27"]),

    L("money-wills", "The will (wasiyyah)", [
      ["Write it", "“It is not right for a Muslim with something to bequeath to spend two nights without his will written down” (Sahih al-Bukhari 2738)."],
      ["Up to a third", "Sa'd wanted to give away most of his wealth. The Prophet ﷺ said: “A third, and a third is a lot. Leaving your heirs rich is better than leaving them in need” (Sahih al-Bukhari 2742)."],
      ["Not to an heir", "“There is no will for an heir” (Sunan Abi Dawud 2870). Heirs get their Qur'an shares; the will is for others, like a poor relative, a mosque or a school."],
      ["What to include", "Debts owed and owed to you, trusts you hold, your wishes for a simple sunnah funeral, and who will carry out the will."],
    ], [
      ["A will can give away at most…", "A third of the estate", ["Everything", "Half", "Nothing"], "Sahih al-Bukhari 2742."],
      ["A will in favour of an heir is…", "Not allowed", ["Required", "Sunnah", "Best"], "Sunan Abi Dawud 2870."],
      ["A Muslim with something to bequeath should…", "Write his will", ["Never think of it", "Wait until sick", "Tell no one"], "Sahih al-Bukhari 2738."],
    ], ["Sahih al-Bukhari 2738", "Sahih al-Bukhari 2742", "Sunan Abi Dawud 2870"]),
  ],
};
