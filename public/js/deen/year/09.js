// Month 9: Marriage and family. From choosing a spouse to divorce done rightly, parents, kin, orphans and inheritance.
import { L } from "./kit.js";
import { B } from "./base.js";

export default {
  id: "m09", n: 9, title: "Marriage and family", ar: "الأُسْرَة", ic: "family", tone: "rose",
  blurb: "Choosing a spouse, the proposal, mahr and walimah, living with kindness, conflict, talaq, khul' and 'iddah, custody, parents, kinship, orphans and inheritance.",
  lessons: [
    L("marriage-purpose", "Why we marry", [
      ["Tranquillity", "“He created for you spouses from among yourselves so that you may find tranquillity in them, and He placed between you love and mercy” (ar-Rum 30:21)."],
      ["A sunnah", "“O young people, whoever of you can afford to marry, let him marry: it lowers the gaze and guards chastity; whoever can't, let him fast” (Sahih al-Bukhari 5066)."],
      ["Worship together", "Marriage is a team for the Hereafter: helping each other pray, learn and raise good children."],
      ["Not a race", "Marry when you are ready to carry its responsibilities, not because of pressure or to compete with friends."],
    ], [
      ["Ar-Rum 30:21 says Allah placed between spouses…", "Love and mercy", ["Competition", "Fear", "Debt"], "And tranquillity."],
      ["A young man who can't yet afford marriage is advised to…", "Fast", ["Date secretly", "Borrow at interest", "Give up"], "Sahih al-Bukhari 5066."],
      ["Marriage is best seen as…", "A team for this life and the next", ["A contest", "A business deal only", "A burden"], "Worship together."],
    ], ["ar-Rum 30:21", "Sahih al-Bukhari 5066"]),

    L("marriage-choosing", "Choosing a spouse", [
      ["Four reasons", "“A woman is married for four things: her wealth, her lineage, her beauty and her religion. Choose the religious one and you will prosper” (Sahih al-Bukhari 5090)."],
      ["For the family of a bride", "“If someone whose religion and character please you comes to propose, marry him” (Jami' at-Tirmidhi 1084)."],
      ["Ask about character", "Ask people who know them: how they treat their parents, their temper, their prayer and their honesty with money."],
      ["Istikharah", "Pray istikharah, consult wise people, then decide and trust Allah."],
    ], [
      ["The Prophet ﷺ said the best reason to choose a spouse is…", "Religion", ["Wealth", "Beauty", "Lineage"], "Sahih al-Bukhari 5090."],
      ["A suitor should be judged mainly by his…", "Religion and character", ["Car", "Followers online", "Tribe only"], "Jami' at-Tirmidhi 1084."],
      ["Before deciding, it is sunnah to…", "Pray istikharah and consult", ["Ask a fortune teller", "Flip a coin", "Decide in anger"], "Then trust Allah."],
    ], ["Sahih al-Bukhari 5090", "Jami' at-Tirmidhi 1084"]),

    L("marriage-proposal", "The proposal (khitbah)", [
      ["Look", "“Look at her, for it is more likely to bring harmony between you” (Jami' at-Tirmidhi 1087). A suitor may see the woman's face and hands, with her family present."],
      ["Not on another's proposal", "Don't propose to a woman someone else has already proposed to, until he withdraws or is refused (Sahih al-Bukhari 5142)."],
      ["Engaged is not married", "During the engagement they are still strangers to each other: no being alone together and no intimacy."],
      ["Honest", "Both sides should be truthful about health, studies, work and expectations. Hiding big things causes problems later."],
    ], [
      ["Seeing the woman before marriage is…", "Sunnah, with her family present", ["Haram", "Required in private", "Not allowed at all"], "Jami' at-Tirmidhi 1087."],
      ["An engaged couple may…", "Not be alone together", ["Live together", "Travel alone", "Act as married"], "Engaged is not married."],
      ["Proposing to a woman already proposed to by someone else is…", "Not allowed until he withdraws", ["Fine", "Sunnah", "Required"], "Sahih al-Bukhari 5142."],
    ], ["Jami' at-Tirmidhi 1087", "Sahih al-Bukhari 5142"]),

    B["family-nikah"],

    L("marriage-mahr", "The mahr", [
      ["Her right", "“Give women their mahr as a free gift” (an-Nisa' 4:4). The mahr belongs to the bride, not her father or family."],
      ["Minimum (Maliki)", "In the Maliki school the least mahr is a quarter of a gold dinar or three silver dirhams. There's no maximum, but simplicity is best."],
      ["Easy is blessed", "The Prophet ﷺ told a poor man: “Look for something, even an iron ring” (Sahih al-Bukhari 5135)."],
      ["Culture", "Lefe, kayan daki and other customs are fine if affordable and agreed. Don't let costs stop marriages or push families into debt."],
    ], [
      ["The mahr belongs to…", "The bride", ["Her father", "The imam", "The groom's mother"], "An-Nisa' 4:4."],
      ["In the Maliki school the minimum mahr is…", "A quarter dinar or three dirhams", ["One million naira", "Nothing at all", "A house"], "Simplicity is best."],
      ["The Prophet ﷺ told a poor man to find even…", "An iron ring", ["A gold necklace", "A car", "A camel"], "Sahih al-Bukhari 5135."],
    ], ["an-Nisa' 4:4", "Sahih al-Bukhari 5135"]),

    L("marriage-walimah", "The walimah and the wedding", [
      ["Announce it", "Marriage is public, not secret. The walimah, a meal after the nikah, is a strong sunnah: “Give a walimah, even with one sheep” (Sahih al-Bukhari 5167)."],
      ["Accept the invitation", "When invited to a walimah, go (Sahih al-Bukhari 5173), unless there is something haram there."],
      ["Celebrate in halal", "Joy, the daff and good songs for the women are part of weddings. Avoid mixing, indecent dancing, and throwing money that could feed people."],
      ["No debt", "A wedding is one day; a marriage is a lifetime. Don't start it with loans for show."],
    ], [
      ["The walimah is…", "A meal after the nikah, a strong sunnah", ["Forbidden", "A secret ceremony", "Only for kings"], "Sahih al-Bukhari 5167."],
      ["When invited to a walimah you should…", "Go, unless there is haram", ["Always refuse", "Ask for money", "Send someone else"], "Sahih al-Bukhari 5173."],
      ["Borrowing heavily to impress at a wedding is…", "Unwise and against the sunnah of ease", ["Required", "Sunnah", "A sign of faith"], "No debt for show."],
    ], ["Sahih al-Bukhari 5167", "Sahih al-Bukhari 5173"]),

    B["family-rights"],

    L("marriage-kindness", "Living with kindness at home", [
      ["The best of you", "“The best of you is the best to his family, and I am the best of you to my family” (Jami' at-Tirmidhi 3895)."],
      ["He helped at home", "'Aishah said the Prophet ﷺ was in the service of his family, and when the prayer came he went out to pray (Sahih al-Bukhari 676)."],
      ["Character", "“The most complete believers in faith are those best in character, and the best of you are the best to their wives” (Jami' at-Tirmidhi 1162)."],
      ["Small things", "Thank each other, eat together, call each other by loving names, and keep your home's problems private."],
    ], [
      ["The best of you is…", "The best to his family", ["The richest", "The loudest", "The most famous"], "Jami' at-Tirmidhi 3895."],
      ["At home the Prophet ﷺ…", "Helped his family", ["Never helped", "Only gave orders", "Was always away"], "Sahih al-Bukhari 676."],
      ["Home problems should be…", "Kept private and solved together", ["Posted online", "Told to everyone", "Ignored forever"], "Protect each other."],
    ], ["Jami' at-Tirmidhi 3895", "Sahih al-Bukhari 676", "Jami' at-Tirmidhi 1162"]),

    L("marriage-intimacy", "Intimacy with dignity", [
      ["Halal and rewarded", "Intimacy between spouses is halal and even rewarded, as the Prophet ﷺ said (Sahih Muslim 1006)."],
      ["The du'a", "Bismillah, Allahumma jannibnash-shaytana wa jannibish-shaytana ma razaqtana (Sahih al-Bukhari 141)."],
      ["Limits", "Not during menstruation or nifas (al-Baqarah 2:222), and not in the forbidden way. Gentleness and care for each other's needs are part of good character."],
      ["Secrets stay secret", "Among the worst people is a man who shares the private matters between him and his wife (Sahih Muslim 1437). The same goes for wives."],
    ], [
      ["Intimacy between spouses is…", "Halal and rewarded", ["Shameful", "Makruh always", "Only for children"], "Sahih Muslim 1006."],
      ["Intimacy is not allowed during…", "Menstruation", ["Friday", "The night", "Winter"], "Al-Baqarah 2:222."],
      ["Sharing bedroom matters with friends is…", "Among the worst things", ["Fine", "Sunnah", "Good advice"], "Sahih Muslim 1437."],
    ], ["Sahih Muslim 1006", "Sahih al-Bukhari 141", "Sahih Muslim 1437"]),

    L("marriage-polygyny", "Polygyny and justice", [
      ["Allowed with conditions", "“Marry women of your choice, two, three or four; but if you fear you will not be just, then one” (an-Nisa' 4:3)."],
      ["Justice is required", "Equal nights, fair spending and housing for each wife. “Whoever has two wives and leans to one will come on the Day of Judgment with one side drooping” (Sunan Abi Dawud 2133)."],
      ["Ability", "A man who can't provide for or be fair to two households should not take a second wife."],
      ["With good manners", "Be honest, treat every wife and her children with kindness, and keep the families from rivalry and gossip."],
    ], [
      ["The maximum number of wives at once is…", "Four", ["Two", "Ten", "No limit"], "An-Nisa' 4:3."],
      ["A man who fears he can't be just should marry…", "One", ["Four", "Three", "None ever"], "An-Nisa' 4:3."],
      ["Justice between wives includes…", "Equal nights and fair spending", ["Only the first wife's needs", "Nothing", "Whatever he feels"], "Sunan Abi Dawud 2133."],
    ], ["an-Nisa' 4:3", "Sunan Abi Dawud 2133"]),

    L("marriage-conflict", "When couples disagree", [
      ["Look for the good", "“A believing man should not hate a believing woman: if he dislikes one trait in her, he will be pleased with another” (Sahih Muslim 1469)."],
      ["Talk early", "Talk calmly, at a good time, without insults, and never in front of the children."],
      ["Arbitrators", "“If you fear a breach between them, appoint an arbiter from his family and an arbiter from hers. If they want to reconcile, Allah will bring them together” (an-Nisa' 4:35)."],
      ["No abuse", "'Aishah said the Prophet ﷺ never struck a woman or a servant (Sahih Muslim 2328). Violence and insults are not Islam; seek help from family, scholars or the court."],
    ], [
      ["If you dislike one trait in your spouse…", "Remember the traits you like", ["Divorce at once", "Insult them", "Tell everyone"], "Sahih Muslim 1469."],
      ["An-Nisa' 4:35 advises…", "Arbitrators from both families", ["Social media posts", "Revenge", "Silence for years"], "To reconcile."],
      ["The Prophet ﷺ…", "Never struck a woman", ["Often hit his wives", "Told men to beat wives daily", "Allowed abuse"], "Sahih Muslim 2328."],
    ], ["Sahih Muslim 1469", "an-Nisa' 4:35", "Sahih Muslim 2328"]),

    L("divorce-talaq", "Talaq: divorce done rightly", [
      ["A last resort", "Divorce is allowed when living together is truly no longer possible, after trying to reconcile."],
      ["The sunnah way", "One talaq, said when she is pure and they haven't been intimate since her period ended, then she waits her 'iddah in the home."],
      ["Twice, then…", "“Divorce is twice: then keep her in kindness or release her in kindness” (al-Baqarah 2:229). During the 'iddah of a first or second talaq, he can take her back."],
      ["Three at once", "Saying three talaqs in one go is sinful; in the Maliki school it counts as three, and the marriage cannot be resumed without her marrying another. Never play with talaq in anger."],
    ], [
      ["The sunnah way is…", "One talaq while she is pure", ["Three at once", "Talaq by text in anger", "Talaq during her period"], "Then the 'iddah."],
      ["In the Maliki school, three talaqs said at once count as…", "Three", ["One", "None", "Two"], "That is why it is serious."],
      ["After a first talaq, during the 'iddah he…", "Can take her back", ["Can never return", "Must pay a new mahr first", "Must leave the town"], "Al-Baqarah 2:229."],
    ], ["al-Baqarah 2:229", "at-Talaq 65:1"]),

    L("divorce-khul", "Khul' and divorce by the court", [
      ["Khul'", "A wife who can't stay in the marriage may ask for release, returning the mahr or what they agree. The wife of Thabit ibn Qays did this and the Prophet ﷺ approved it (Sahih al-Bukhari 5273)."],
      ["Harm (Maliki)", "In the Maliki school, if a husband harms his wife, fails to provide or abandons her, the judge can dissolve the marriage."],
      ["Sharia courts", "In Nigeria, Sharia and Area courts handle khul' and dissolution. A woman doesn't need to stay in harm."],
      ["With dignity", "Even when it ends, “do not forget kindness between you” (al-Baqarah 2:237)."],
    ], [
      ["Khul' is when…", "The wife seeks release, returning the mahr", ["The husband marries again", "The imam divorces alone", "Nobody agrees"], "Sahih al-Bukhari 5273."],
      ["In the Maliki school a judge can end a marriage because of…", "Harm or no provision", ["Rain", "A bad dream", "Nothing ever"], "A woman doesn't need to stay in harm."],
      ["After separation, al-Baqarah 2:237 says…", "Don't forget kindness between you", ["Take revenge", "Never speak again", "Insult each other"], "With dignity."],
    ], ["Sahih al-Bukhari 5273", "al-Baqarah 2:237"]),

    L("divorce-iddah", "The 'iddah: the waiting period", [
      ["After divorce", "Three periods of purity (quru'), as the Maliki school understands it (al-Baqarah 2:228). For women who don't menstruate: three months."],
      ["Pregnant", "Until she gives birth (at-Talaq 65:4)."],
      ["Widow", "Four months and ten days (al-Baqarah 2:234), staying in her home and avoiding adornment and perfume."],
      ["Why", "To be sure of pregnancy, to give a chance to reconcile, and to honour the marriage. During a revocable 'iddah she stays in the home and he provides for her."],
    ], [
      ["A pregnant divorced woman's 'iddah ends…", "When she gives birth", ["After one week", "After a year", "Never"], "At-Talaq 65:4."],
      ["A widow's 'iddah is…", "Four months and ten days", ["Three days", "Forty days", "One year"], "Al-Baqarah 2:234."],
      ["During a revocable 'iddah the wife…", "Stays in the home with provision", ["Is thrown out", "Must remarry", "Pays rent"], "A chance to reconcile."],
    ], ["al-Baqarah 2:228", "al-Baqarah 2:234", "at-Talaq 65:4"]),

    L("family-custody", "Custody of children (hadanah)", [
      ["The mother first", "A woman said her son was hers to carry and nurse. The Prophet ﷺ said: “You have more right to him as long as you don't remarry” (Sunan Abi Dawud 2276)."],
      ["How long (Maliki)", "In the Maliki school the mother keeps custody of a boy until puberty and a girl until she marries, unless she remarries or is unfit."],
      ["The father provides", "Custody with the mother doesn't stop the father's duty: food, school fees, clothes and housing for his children."],
      ["The child comes first", "Never use children as weapons. Let them see both parents, speak well of each other, and keep their school and prayer steady."],
    ], [
      ["After divorce, young children usually stay with…", "Their mother", ["Nobody", "The imam", "An orphanage"], "Sunan Abi Dawud 2276."],
      ["While the children live with the mother, the father…", "Still provides for them", ["Pays nothing", "Never sees them", "Gets their zakat"], "His duty stays."],
      ["Using children against an ex-spouse is…", "Wrong", ["Smart", "Sunnah", "Fine"], "The child comes first."],
    ], ["Sunan Abi Dawud 2276", "al-Baqarah 2:233"]),

    B["family-children"],

    L("family-parents", "Honouring parents", [
      ["Next to tawhid", "“Your Lord has decreed that you worship none but Him, and that you be good to your parents… do not even say 'uff' to them” (al-Isra' 17:23)."],
      ["Your mother three times", "A man asked who most deserves his good company. “Your mother,” three times, then “your father” (Sahih al-Bukhari 5971)."],
      ["Even if not Muslim", "Keep good company with parents in this world even if they aren't Muslim, but don't obey them in sin (Luqman 31:15)."],
      ["After they die", "Pray for them, give charity for them, keep their promises and honour their friends."],
    ], [
      ["We must not even say ___ to our parents.", "“Uff”", ["Salam", "Thank you", "Good morning"], "Al-Isra' 17:23."],
      ["Who deserves our good company most?", "The mother, three times, then the father", ["The father first", "Friends", "Neighbours"], "Sahih al-Bukhari 5971."],
      ["If parents ask you to sin, you…", "Don't obey in the sin, but stay kind", ["Obey anyway", "Cut them off", "Insult them"], "Luqman 31:15."],
    ], ["al-Isra' 17:23-24", "Sahih al-Bukhari 5971", "Luqman 31:15"]),

    L("family-kinship", "Ties of kinship", [
      ["Longer life, more provision", "“Whoever would like his provision increased and his life extended, let him keep the ties of kinship” (Sahih al-Bukhari 5986)."],
      ["Cutting ties", "“The one who cuts ties of kinship will not enter Paradise” (Sahih al-Bukhari 5984)."],
      ["The real test", "“The one who keeps ties is not the one who repays kindness, but the one who reconnects when others cut him off” (Sahih al-Bukhari 5991)."],
      ["Simple ways", "A call, a visit, a WhatsApp message, a small gift, and showing up at their joys and sorrows."],
    ], [
      ["Keeping family ties brings…", "More provision and a longer life", ["Bad luck", "Nothing", "Poverty"], "Sahih al-Bukhari 5986."],
      ["The real keeper of ties is the one who…", "Reconnects when others cut him off", ["Only repays kindness", "Waits for them", "Ignores them"], "Sahih al-Bukhari 5991."],
      ["Cutting off relatives is…", "A major sin", ["Fine if busy", "Sunnah", "Good"], "Sahih al-Bukhari 5984."],
    ], ["Sahih al-Bukhari 5986", "Sahih al-Bukhari 5984", "Sahih al-Bukhari 5991"]),

    L("family-orphans", "Orphans and fostering", [
      ["Side by side", "“I and the one who sponsors an orphan will be like this in Paradise,” and he held up two fingers together (Sahih al-Bukhari 5304)."],
      ["Their wealth", "“Those who unjustly eat the wealth of orphans eat only fire into their bellies” (an-Nisa' 4:10)."],
      ["Fostering, not erasing", "Raising a child in need is a great deed, but the child keeps their own father's name and lineage (al-Ahzab 33:5)."],
      ["Today", "Sponsor an orphan's school fees, mentor one, or support a trusted orphanage."],
    ], [
      ["The sponsor of an orphan in Paradise is…", "Close to the Prophet ﷺ like two fingers", ["Far away", "Not mentioned", "Behind everyone"], "Sahih al-Bukhari 5304."],
      ["A fostered child takes…", "Their own father's name", ["The foster father's name", "No name", "Any name"], "Al-Ahzab 33:5."],
      ["Eating an orphan's wealth unjustly is like…", "Eating fire", ["A small error", "Fine", "Charity"], "An-Nisa' 4:10."],
    ], ["Sahih al-Bukhari 5304", "an-Nisa' 4:10", "al-Ahzab 33:5"]),

    L("family-elders", "Elders and in-laws", [
      ["Mercy and respect", "“He is not one of us who does not show mercy to our young and respect to our elders” (Jami' at-Tirmidhi 1919)."],
      ["Grandparents", "Visit them, listen to their stories, take care of their medicine, and let your children know them."],
      ["In-laws", "Treat your spouse's parents like your own: respect, gifts and patience. It strengthens your marriage."],
      ["Within limits", "In-laws who are not mahram, like a husband's brother, still follow the rules of modesty: “The in-law is death” warns against careless privacy (Sahih al-Bukhari 5232)."],
    ], [
      ["Respecting elders is…", "Part of being from the Prophet's people", ["Old fashioned", "Optional", "Only for kings"], "Jami' at-Tirmidhi 1919."],
      ["Your spouse's parents should be treated…", "Like your own parents", ["As enemies", "As strangers", "With no contact"], "It strengthens marriage."],
      ["A husband's brother and his sister-in-law…", "Still keep the rules of modesty", ["Can be alone freely", "Are mahram", "Must never meet"], "Sahih al-Bukhari 5232."],
    ], ["Jami' at-Tirmidhi 1919", "Sahih al-Bukhari 5232"]),

    L("inheritance-basics", "Inheritance: the basics", [
      ["Allah's division", "The shares are set by Allah in an-Nisa' 4:11-12 and 4:176. Dividing by them is obligatory, not a choice."],
      ["Before dividing", "First the funeral costs, then debts, then the will (up to a third, not to an heir), then the shares."],
      ["Who inherits first", "Children, parents and spouses always inherit something. Brothers, sisters and others may inherit depending on who is alive."],
      ["Fairness", "A son gets twice a daughter's share because he carries the duty to spend on the family. Denying daughters or widows their share is a grave injustice."],
    ], [
      ["Inheritance shares are set by…", "Allah in the Qur'an", ["The eldest son", "The town chief", "Family vote"], "An-Nisa' 4:11-12."],
      ["Before the shares are paid, you pay…", "Funeral costs, debts and the will", ["Nothing", "A party", "The imam first"], "In that order."],
      ["Who always inherits something?", "Children, parents and spouses", ["Friends", "Neighbours", "Cousins always"], "The core heirs."],
    ], ["an-Nisa' 4:11-12", "an-Nisa' 4:176"]),

    L("inheritance-shares", "Inheritance: the main shares", [
      ["Spouses", "Husband: half if she left no children, a quarter if she did. Wife: a quarter if he left no children, an eighth if he did (an-Nisa' 4:12)."],
      ["Parents", "Each parent: a sixth if the deceased left children. The mother gets a third if there are no children and no brothers or sisters (an-Nisa' 4:11)."],
      ["Children", "What remains goes to the children, a son taking two shares for each daughter's one. An only daughter takes half; two or more daughters share two-thirds."],
      ["Example", "A man leaves a wife, a son and a daughter: the wife takes 1/8; the rest is split in three parts, two for the son and one for the daughter. For real cases, ask a scholar or the Sharia court."],
    ], [
      ["A wife whose husband left children inherits…", "An eighth", ["A half", "Nothing", "Everything"], "An-Nisa' 4:12."],
      ["A husband whose wife left no children inherits…", "A half", ["An eighth", "A sixth", "Nothing"], "An-Nisa' 4:12."],
      ["Two or more daughters with no son share…", "Two-thirds", ["Everything", "One tenth", "Nothing"], "An-Nisa' 4:11."],
    ], ["an-Nisa' 4:11-12"]),
  ],
};
