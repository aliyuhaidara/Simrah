// Month 8: Halal and haram in daily life. Food, drink, the body and dress, the eyes, oaths, privacy and good manners.
import { L } from "./kit.js";

export default {
  id: "m08", n: 8, title: "Halal and haram in daily life", ar: "الْحَلَال وَالْحَرَام", ic: "shield", tone: "teal",
  blurb: "What we eat and drink, slaughter, drugs and smoking, dress for men and women, the gaze, oaths and vows, privacy, salam, eating, sleeping and medicine.",
  lessons: [
    L("halal-principle", "The default is halal", [
      ["A wide door", "“He created for you all that is on the earth” (al-Baqarah 2:29). In food, clothes, work and daily life, the starting point is that things are permitted."],
      ["Haram is spelled out", "“He has explained to you what He has forbidden you” (al-An'am 6:119). The forbidden list is short; the permitted list is huge."],
      ["The doubtful", "“The halal is clear and the haram is clear, and between them are doubtful matters. Whoever avoids the doubtful protects his religion and honour” (Sahih al-Bukhari 52)."],
      ["Don't invent rules", "Calling something halal or haram without knowledge is serious (an-Nahl 16:116). Ask people of knowledge."],
    ], [
      ["In daily life, the starting point is that things are…", "Permitted unless forbidden", ["Forbidden unless allowed", "Always doubtful", "Always disliked"], "Al-Baqarah 2:29."],
      ["When something is truly doubtful, it is best to…", "Avoid it", ["Do it twice", "Tell others it's halal", "Ignore the question"], "Sahih al-Bukhari 52."],
      ["Declaring things haram without knowledge is…", "Serious", ["Good caution", "Sunnah", "Fine"], "An-Nahl 16:116."],
    ], ["al-Baqarah 2:29", "al-An'am 6:119", "Sahih al-Bukhari 52"]),

    L("halal-food", "Forbidden foods", [
      ["The list", "Carrion, blood that pours out, pork, and what is slaughtered in a name other than Allah's (al-Ma'idah 5:3)."],
      ["Strangled and beaten", "Animals killed by strangling, a blow, a fall or goring, or eaten by a predator, unless you slaughter them while still alive (al-Ma'idah 5:3)."],
      ["Fangs and talons", "The Prophet ﷺ forbade eating every predator with fangs and every bird with talons (Sahih Muslim 1934)."],
      ["Necessity", "Someone starving with nothing else may eat what is forbidden, only enough to survive (al-Baqarah 2:173)."],
    ], [
      ["Which is forbidden?", "Pork", ["Rice", "Fish", "Beans"], "Al-Ma'idah 5:3."],
      ["A bird with talons, like a hawk, is…", "Forbidden to eat", ["Best meat", "Sunnah to eat", "Halal if roasted"], "Sahih Muslim 1934."],
      ["A starving person with nothing else may eat…", "Enough of the forbidden to survive", ["As much pork as he likes", "Nothing ever", "Only on Fridays"], "Al-Baqarah 2:173."],
    ], ["al-Ma'idah 5:3", "Sahih Muslim 1934", "al-Baqarah 2:173"]),

    L("halal-slaughter", "Halal slaughter", [
      ["Who slaughters", "A Muslim, or a Jew or Christian (al-Ma'idah 5:5), who says Bismillah."],
      ["What is cut (Maliki)", "In the Maliki school the whole windpipe and both jugular veins are cut, from the front of the neck, in one go."],
      ["With kindness", "“Allah has prescribed excellence in everything: when you slaughter, slaughter well. Sharpen your blade and spare the animal” (Sahih Muslim 1955). Don't sharpen the knife in front of it, and don't slaughter one in front of another."],
      ["Forgot bismillah", "If a Muslim forgets to say bismillah, the meat is still eaten. Leaving it on purpose makes it not halal (Maliki)."],
    ], [
      ["In the Maliki school, halal slaughter cuts…", "The windpipe and both jugular veins", ["Only the tail", "The back of the neck", "Any small cut"], "From the front, in one go."],
      ["Sharpening the knife in front of the animal is…", "Against the sunnah of kindness", ["Recommended", "Required", "Fine"], "Sahih Muslim 1955."],
      ["Meat slaughtered by a Christian with Allah's name is…", "Halal", ["Haram", "Doubtful always", "Only for travellers"], "Al-Ma'idah 5:5."],
    ], ["al-Ma'idah 5:5", "Sahih Muslim 1955"]),

    L("halal-sea", "Fish, the sea and locusts", [
      ["The sea", "“Its water is purifying and its dead are lawful” (Sunan Abi Dawud 83). Fish need no slaughter."],
      ["All of it (Maliki)", "In the Maliki school, everything that lives only in water is halal: fish, prawns, crabs and the like."],
      ["Locusts", "Locusts are halal, as the Companions ate them with the Prophet ﷺ (Sahih al-Bukhari 5495)."],
      ["Health", "Halal also means good (tayyib): don't eat spoiled fish or food that harms you."],
    ], [
      ["Does a fish need halal slaughter?", "No", ["Yes, always", "Only big fish", "Only on Fridays"], "Its dead are lawful."],
      ["In the Maliki school, prawns are…", "Halal", ["Haram", "Disliked always", "Only for the sick"], "Everything that lives only in water."],
      ["Locusts are…", "Halal", ["Haram", "Impure", "Poison"], "Sahih al-Bukhari 5495."],
    ], ["Sunan Abi Dawud 83", "Sahih al-Bukhari 5495", "al-Ma'idah 5:96"]),

    L("halal-buying", "Shopping and labels", [
      ["Read the label", "Look for pork, lard, bacon, ham, alcohol, wine or rum in ingredients. Gelatin can be from pork unless marked halal or from fish or beef."],
      ["Food of the People of the Book", "Their food and slaughter are halal for us (al-Ma'idah 5:5), but not pork or alcohol, whoever makes it."],
      ["Eating out", "In a Muslim area, trust that meat is halal unless you know otherwise. Abroad, choose fish, vegetables or halal-certified places."],
      ["Don't be harsh", "Do your best, avoid what you know is haram, and don't torment yourself or others with endless doubt."],
    ], [
      ["Which ingredient is haram?", "Lard", ["Sugar", "Salt", "Flour"], "Lard is pork fat."],
      ["Gelatin is safe when it is…", "Marked halal, fish or beef", ["Any kind", "From pork", "Unknown, always"], "Check its source."],
      ["In a Muslim area, meat is assumed…", "Halal unless you know otherwise", ["Haram", "Doubtful", "Poisoned"], "Don't torment yourself."],
    ], ["al-Ma'idah 5:5"]),

    L("halal-drinks", "Alcohol", [
      ["Clearly forbidden", "“Intoxicants, gambling, idols and divining arrows are filth from Satan's work, so avoid them” (al-Ma'idah 5:90)."],
      ["Every intoxicant", "“Every intoxicant is khamr, and every khamr is haram” (Sahih Muslim 2003). The name doesn't matter: beer, gin, burukutu or palm wine that intoxicates."],
      ["Even a little", "“Whatever intoxicates in a large amount, a small amount of it is haram” (Sunan Abi Dawud 3681)."],
      ["Ten cursed", "The one who drinks it, serves it, sells it, buys it, carries it, makes it and profits from it are all cursed (Jami' at-Tirmidhi 1295)."],
    ], [
      ["Fermented palm wine that intoxicates is…", "Haram", ["Halal because it's local", "Sunnah", "Fine in small amounts"], "Every intoxicant is khamr."],
      ["A small sip of something that intoxicates in large amounts is…", "Haram", ["Fine", "Recommended", "Disliked only"], "Sunan Abi Dawud 3681."],
      ["Selling alcohol is…", "Also cursed", ["Fine if you don't drink", "Sunnah", "Good business"], "Jami' at-Tirmidhi 1295."],
    ], ["al-Ma'idah 5:90", "Sahih Muslim 2003", "Jami' at-Tirmidhi 1295"]),

    L("halal-drugs", "Drugs and misused medicine", [
      ["The same rule", "Anything that intoxicates or destroys the mind is haram: cannabis, codeine syrup, tramadol misused, glue, or pills taken to get high."],
      ["The mind is protected", "Protecting the mind ('aql) is one of the five aims of the Shari'a. “Do not throw yourselves into destruction” (al-Baqarah 2:195)."],
      ["Medicine is different", "Medicine taken as a doctor prescribes is halal and good, even if strong."],
      ["Help, not shame", "If you or a friend is caught in drugs, repent and get help: family, an imam, a doctor or a rehabilitation centre. Allah forgives whoever turns back."],
    ], [
      ["Codeine syrup taken to get high is…", "Haram", ["Halal", "Sunnah", "Fine at night"], "It intoxicates."],
      ["Strong medicine taken as prescribed is…", "Halal", ["Haram", "Disliked", "Shirk"], "It is treatment."],
      ["A friend is addicted. The best help is…", "Get him help and encourage repentance", ["Mock him", "Leave him alone forever", "Share his secret online"], "Help, not shame."],
    ], ["al-Baqarah 2:195"]),

    L("halal-smoking", "Smoking, shisha and vaping", [
      ["Proven harm", "Smoking causes cancer, heart disease and early death, and harms people around you."],
      ["The rule", "“There should be no harm and no harming” (Sunan Ibn Majah 2341). Because of the harm, most scholars today say smoking is haram; others call it strongly disliked. None call it good."],
      ["Money", "It burns money that could feed your family, and Allah dislikes waste (al-Isra' 17:27)."],
      ["Quitting", "Make du'a, set a date, tell someone, avoid triggers, and replace the habit. Ramadan is a great time to quit."],
    ], [
      ["Most scholars today say smoking is…", "Haram because of its harm", ["Sunnah", "Required", "Good for health"], "No harm and no harming."],
      ["“No harm and no harming” is from…", "Sunan Ibn Majah 2341", ["A Nigerian proverb", "A tobacco company", "No source"], "A key principle."],
      ["A good time to quit is…", "Ramadan, or today", ["Never", "After death", "Only when sick"], "You already stop all day."],
    ], ["Sunan Ibn Majah 2341", "al-Baqarah 2:195", "al-Isra' 17:27"]),

    L("halal-body", "Your body is a trust", [
      ["Tattoos and extensions", "Allah cursed the woman who adds hair extensions and the one who has them added, the one who tattoos and the one who is tattooed (Sahih al-Bukhari 5937)."],
      ["Changing Allah's creation", "Plucking the eyebrows to reshape them and filing teeth for beauty are cursed in the hadith (Sahih al-Bukhari 4886)."],
      ["Bleaching", "Skin-lightening creams often contain mercury and steroids that damage the skin and organs. Scholars warn against them: harm and changing creation."],
      ["Allowed", "Treating a real defect or injury, henna, kohl, and taking care of your appearance are fine."],
    ], [
      ["Getting a tattoo is…", "Forbidden", ["Sunnah", "Fine", "Recommended"], "Sahih al-Bukhari 5937."],
      ["Fixing a defect after an accident is…", "Allowed", ["Haram", "Shirk", "Makruh always"], "Treatment is not changing creation for vanity."],
      ["Henna for women is…", "Allowed", ["Haram", "Shirk", "Only for widows"], "A permitted adornment."],
    ], ["Sahih al-Bukhari 5937", "Sahih al-Bukhari 4886", "an-Nisa' 4:119"]),

    L("halal-dress-men", "Dress for men", [
      ["The 'awrah", "A man covers from the navel to the knees at all times in front of others, and more in prayer."],
      ["Gold and silk", "“Gold and silk are permitted to the women of my ummah and forbidden to its men” (Jami' at-Tirmidhi 1720). A silver ring is fine."],
      ["Pride", "“Allah will not look at the one who drags his garment out of pride” (Sahih al-Bukhari 5784). Dress well, but humbly."],
      ["Men as men", "The Prophet ﷺ cursed men who imitate women and women who imitate men (Sahih al-Bukhari 5885)."],
    ], [
      ["A man's 'awrah is from…", "The navel to the knees", ["The neck to the feet", "Only the head", "The chest only"], "In front of others."],
      ["A gold ring for a man is…", "Forbidden", ["Sunnah", "Fine", "Required on Eid"], "Silver is fine."],
      ["The problem in dragging the garment is…", "Pride", ["The colour", "The price", "Nothing"], "Sahih al-Bukhari 5784."],
    ], ["Jami' at-Tirmidhi 1720", "Sahih al-Bukhari 5784", "Sahih al-Bukhari 5885"]),

    L("halal-dress-women", "Dress for women", [
      ["The command", "“Tell the believing women to lower their gaze, guard their chastity, not show their adornment except what normally appears, and draw their head covers over their chests” (an-Nur 24:31)."],
      ["What is covered (Maliki)", "In front of men who are not mahram, the whole body except the face and hands."],
      ["Conditions", "Loose, not see-through, not a display of beauty, not strong perfume outside, and not imitating men."],
      ["With dignity", "Hijab is worship and honour (al-Ahzab 33:59), not a prison. Wear it with confidence, in style and colour that remain modest."],
    ], [
      ["In the Maliki school a woman may show…", "Her face and hands", ["Her hair", "Her arms", "Her legs"], "In front of non-mahram men."],
      ["Which fails the hijab conditions?", "Tight, see-through clothes", ["Loose clothes", "A long dress", "A plain scarf"], "It must cover."],
      ["Hijab is described in al-Ahzab 33:59 as…", "Making believing women known and protected", ["A punishment", "Optional fashion", "Only for scholars"], "Honour, not a prison."],
    ], ["an-Nur 24:31", "al-Ahzab 33:59"]),

    L("halal-gaze", "Lowering the gaze", [
      ["For men and women", "“Tell the believing men to lower their gaze and guard their chastity: that is purer for them” (an-Nur 24:30), then the same for women."],
      ["The second look", "“The first glance is for you, the second is against you” (Sunan Abi Dawud 2149). Look away straight away."],
      ["Screens", "The gaze includes your phone: pornography and indecent videos are haram and they poison the heart and marriages."],
      ["If you slip", "Repent, block and delete, change your routine, keep the phone out of the bedroom, fast, and marry if you can."],
    ], [
      ["Lowering the gaze is commanded for…", "Both men and women", ["Only men", "Only women", "Only scholars"], "An-Nur 24:30-31."],
      ["The first accidental glance is…", "Forgiven, but the second counts against you", ["A big sin", "Recommended", "Nothing either way"], "Sunan Abi Dawud 2149."],
      ["Watching pornography is…", "Haram", ["Fine if alone", "Halal if online", "Makruh"], "The gaze includes screens."],
    ], ["an-Nur 24:30-31", "Sunan Abi Dawud 2149"]),

    L("halal-mixing", "Men, women and being alone", [
      ["Khalwah", "“No man is alone with a woman except with a mahram present” (Sahih al-Bukhari 5233). This protects both."],
      ["Online too", "Long private chats and late-night calls between a man and a woman who aren't married are the online form of being alone."],
      ["At work and school", "Working and studying together is possible: keep it professional, in open places, with modest speech (al-Ahzab 33:32)."],
      ["Want to marry?", "If you like someone, go the halal way: talk to the family and the wali, and make the proposal."],
    ], [
      ["A man and a woman who are not mahram alone in a closed room is…", "Forbidden khalwah", ["Fine", "Sunnah", "Required"], "Sahih al-Bukhari 5233."],
      ["Late-night private chats with a non-mahram are…", "A doorway to haram", ["Always fine", "Sunnah", "Worship"], "Online khalwah."],
      ["If you want to marry someone, you should…", "Approach the family and wali", ["Date secretly", "Do nothing ever", "Post about it"], "The halal way."],
    ], ["Sahih al-Bukhari 5233", "al-Ahzab 33:32"]),

    L("halal-fun", "Fun, sport and play", [
      ["Islam isn't joyless", "The Prophet ﷺ raced 'Aishah on foot: she won once, and he won later (Sunan Abi Dawud 2578)."],
      ["Watching sport", "He let 'Aishah watch the Abyssinians play with spears in the mosque on Eid (Sahih al-Bukhari 454)."],
      ["Good sports", "Swimming, archery, horse riding, football and exercise are good when they keep you strong."],
      ["The limits", "Not at prayer time, no betting, no showing the 'awrah, no insults, and not so much that it eats your life."],
    ], [
      ["Who did the Prophet ﷺ race on foot?", "'Aishah", ["Abu Jahl", "Pharaoh", "No one"], "Sunan Abi Dawud 2578."],
      ["Playing football is…", "Allowed within limits", ["Haram always", "Required", "Shirk"], "Keep prayer and modesty."],
      ["Betting on football matches is…", "Haram", ["Fine", "Sunnah", "Good business"], "That is gambling."],
    ], ["Sunan Abi Dawud 2578", "Sahih al-Bukhari 454"]),

    L("halal-oaths", "Oaths", [
      ["Only by Allah", "“Whoever swears, let him swear by Allah or keep silent” (Sahih al-Bukhari 6646). Not by your mother, the Qur'an's paper, or your life."],
      ["Lying on oath", "A deliberate false oath to take someone's right is a major sin (Sahih al-Bukhari 6675)."],
      ["A better choice", "If you swear to do something and see something better, do the better and expiate the oath (Sahih Muslim 1650)."],
      ["The kaffarah", "Feed ten poor people, or clothe them, or free a slave; if you can't, fast three days (al-Ma'idah 5:89)."],
    ], [
      ["We swear only by…", "Allah", ["Our parents", "The Prophet's grave", "Our phone"], "Sahih al-Bukhari 6646."],
      ["The expiation for a broken oath begins with…", "Feeding or clothing ten poor people", ["Fasting a month", "Paying the imam", "Nothing"], "Al-Ma'idah 5:89."],
      ["If you can't feed ten poor people, you…", "Fast three days", ["Fast one year", "Do nothing", "Swear again"], "Al-Ma'idah 5:89."],
    ], ["Sahih al-Bukhari 6646", "Sahih Muslim 1650", "al-Ma'idah 5:89"]),

    L("halal-vows", "Vows (nadhr)", [
      ["What a vow is", "Making something obligatory on yourself for Allah: “If I pass, I will fast three days.”"],
      ["Keep vows of obedience", "“Whoever vows to obey Allah, let him obey Him; whoever vows to disobey Allah, let him not disobey Him” (Sahih al-Bukhari 6696)."],
      ["Not a bargain", "The Prophet ﷺ discouraged vows: they don't change fate, they only take from the miser (Sahih al-Bukhari 6608). Do good freely."],
      ["Only for Allah", "Vows to graves, saints or spirits are shirk. A vow is worship, for Allah alone."],
    ], [
      ["If you vowed to give charity for Allah, you…", "Must fulfil it", ["Can forget it", "Must give double", "Need a new vow"], "Sahih al-Bukhari 6696."],
      ["A vow to do something sinful…", "Must not be fulfilled", ["Must be done", "Is sunnah", "Doubles reward"], "Never disobey Allah."],
      ["Vows to a grave or spirit are…", "Shirk", ["Sunnah", "Fine", "Culture only"], "A vow is worship."],
    ], ["Sahih al-Bukhari 6696", "Sahih al-Bukhari 6608", "al-Insan 76:7"]),

    L("halal-animals", "Kindness to animals", [
      ["The cat", "A woman entered the Fire because of a cat she locked up, neither feeding it nor letting it eat (Sahih al-Bukhari 3318)."],
      ["The dog", "A man gave water to a thirsty dog, Allah thanked him and forgave him. “There is reward in every living creature” (Sahih al-Bukhari 2363)."],
      ["No cruelty", "Don't overload donkeys and camels, don't use animals as targets, and don't brand or hit them on the face (Sahih Muslim 2117)."],
      ["Working animals", "Feed and rest your animals; they will testify on the Day of Judgment to how they were treated."],
    ], [
      ["A woman entered the Fire because she…", "Starved a cat", ["Fed a cat", "Owned a cat", "Saw a cat"], "Sahih al-Bukhari 3318."],
      ["A man was forgiven for…", "Giving water to a thirsty dog", ["Beating a dog", "Selling dogs", "Fearing dogs"], "Sahih al-Bukhari 2363."],
      ["Hitting an animal on the face is…", "Forbidden", ["Sunnah", "Fine", "Training"], "Sahih Muslim 2117."],
    ], ["Sahih al-Bukhari 3318", "Sahih al-Bukhari 2363", "Sahih Muslim 2117"]),

    L("halal-privacy", "Privacy: phones, homes and secrets", [
      ["No spying", "“Do not spy on one another” (al-Hujurat 49:12). Reading someone's messages or going through their phone without permission is spying."],
      ["Ask to enter", "“Do not enter houses other than your own until you ask permission and greet” (an-Nur 24:27). Knock three times; if there's no answer, leave (Sahih al-Bukhari 6245)."],
      ["Photos and screenshots", "Don't post photos of people, especially women, without their permission, and don't screenshot private chats to expose people."],
      ["Covering faults", "“Whoever covers a Muslim's fault, Allah will cover his faults in this world and the next” (Sahih Muslim 2699)."],
    ], [
      ["Going through someone's phone without permission is…", "Spying, which is forbidden", ["Care", "Sunnah", "Fine"], "Al-Hujurat 49:12."],
      ["If you knock three times with no answer, you…", "Leave", ["Break in", "Keep knocking all day", "Climb the wall"], "Sahih al-Bukhari 6245."],
      ["Covering a Muslim's fault leads to…", "Allah covering yours", ["Your shame", "Nothing", "Bad luck"], "Sahih Muslim 2699."],
    ], ["al-Hujurat 49:12", "an-Nur 24:27", "Sahih Muslim 2699"]),

    L("halal-salam", "The salam", [
      ["Spread it", "“You will not enter Paradise until you believe, and you won't believe until you love one another. Shall I tell you what makes you love one another? Spread the salam” (Sahih Muslim 54)."],
      ["To everyone", "Greet those you know and those you don't (Sahih al-Bukhari 12)."],
      ["Who starts", "The rider greets the walker, the walker greets the one sitting, the small group greets the large, the young greet the old (Sahih al-Bukhari 6232)."],
      ["Reply better", "“When you are greeted, greet back with better or at least the same” (an-Nisa' 4:86): wa 'alaykumus-salam wa rahmatullahi wa barakatuh."],
    ], [
      ["Spreading salam leads to…", "Love between people", ["Arguments", "Nothing", "Pride"], "Sahih Muslim 54."],
      ["Who greets first?", "The walker greets the one sitting", ["The sitting greets the walker", "Only the old", "No one"], "Sahih al-Bukhari 6232."],
      ["Replying to salam should be…", "Better or the same", ["Less", "Silence", "A nod only"], "An-Nisa' 4:86."],
    ], ["Sahih Muslim 54", "Sahih al-Bukhari 6232", "an-Nisa' 4:86"]),

    L("halal-eating", "Manners of eating", [
      ["Bismillah and the right hand", "“Say Bismillah, eat with your right hand, and eat from what is in front of you” (Sahih al-Bukhari 5376). If you forget, say: Bismillahi awwalahu wa akhirah."],
      ["A third", "“A third for food, a third for drink and a third for breath” (Jami' at-Tirmidhi 2380)."],
      ["Never complain", "The Prophet ﷺ never criticised food: if he liked it he ate it, if not he left it (Sahih al-Bukhari 5409)."],
      ["Don't waste", "“Eat and drink, but don't waste” (al-A'raf 7:31). End with Alhamdulillah."],
    ], [
      ["We eat with…", "The right hand", ["The left hand", "Either, it doesn't matter", "Two hands always"], "Sahih al-Bukhari 5376."],
      ["If the food isn't to his taste, the Prophet ﷺ…", "Left it without complaint", ["Complained loudly", "Threw it", "Scolded the cook"], "Sahih al-Bukhari 5409."],
      ["The stomach should be…", "A third food, a third drink, a third air", ["Full to the top", "Empty always", "Half drink"], "Jami' at-Tirmidhi 2380."],
    ], ["Sahih al-Bukhari 5376", "Jami' at-Tirmidhi 2380", "al-A'raf 7:31"]),

    L("halal-sleep", "Manners of sleep", [
      ["Before bed", "Make wudu, lie on your right side, and say: Bismika Allahumma amutu wa ahya, in Your name, O Allah, I die and I live (Sahih al-Bukhari 6312)."],
      ["Protection", "Recite Ayat al-Kursi: a guard from Allah stays with you and no devil comes near until morning (Sahih al-Bukhari 2311)."],
      ["The three Quls", "Blow into your hands, recite al-Ikhlas, al-Falaq and an-Nas, and wipe over your body three times (Sahih al-Bukhari 5017)."],
      ["Sleep early", "The Prophet ﷺ disliked talking long after 'Isha (Sahih al-Bukhari 568). Sleep early to wake for Fajr."],
    ], [
      ["The sunnah sleeping side is…", "The right side", ["The stomach", "The left side", "Sitting up"], "With wudu."],
      ["Reciting Ayat al-Kursi before sleep brings…", "A guard from Allah until morning", ["Bad dreams", "Nothing", "Insomnia"], "Sahih al-Bukhari 2311."],
      ["Long talk after 'Isha was…", "Disliked by the Prophet ﷺ", ["Sunnah", "Required", "Loved"], "Sleep early for Fajr."],
    ], ["Sahih al-Bukhari 6312", "Sahih al-Bukhari 2311", "Sahih al-Bukhari 5017"]),

    L("halal-medicine", "Illness and medicine", [
      ["Seek treatment", "“Allah has not sent down a disease without sending down its cure” (Sahih al-Bukhari 5678). Going to the doctor is part of tawakkul, not against it."],
      ["Halal treatment", "“Do not treat yourselves with what is haram” (Sunan Abi Dawud 3874). In real necessity with no halal alternative, scholars allow what is needed."],
      ["Opposite gender", "Prefer a doctor of the same gender when possible. When needed, treatment by any qualified doctor is allowed, ideally with someone present."],
      ["Ruqyah", "Reciting al-Fatihah, the Quls and the Prophet's du'as over the sick is sunnah. Avoid healers who use jinn, charms or strange words."],
    ], [
      ["Going to a doctor is…", "Part of trusting Allah", ["Against tawakkul", "Shirk", "Haram"], "Sahih al-Bukhari 5678."],
      ["A healer who uses charms and jinn should be…", "Avoided", ["Visited weekly", "Paid double", "Trusted"], "Ruqyah is with the Qur'an."],
      ["With no halal alternative, scholars allow…", "What is needed for treatment", ["Nothing ever", "Anything at all", "Only prayer"], "Necessity has its rules."],
    ], ["Sahih al-Bukhari 5678", "Sunan Abi Dawud 3874"]),
  ],
};
