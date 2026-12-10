// Month 3: Purification (taharah), in the Maliki school, with brothers' and sisters' rulings.
import { L } from "./kit.js";
import { B } from "./base.js";

export default {
  id: "m03", n: 3, title: "Purification", ar: "الطَّهَارَة", ic: "drop", tone: "blue",
  blurb: "Water and impurity, the toilet, wudu step by step, socks and bandages, ghusl, tayammum, and periods.",
  lessons: [
    L("taharah-why", "Purity is half of faith", [
      ["Half of iman", "“Purity is half of faith” (Sahih Muslim 223). No prayer is accepted without it (Sahih Muslim 224)."],
      ["Two kinds", "Purity from hadath: the state that needs wudu or ghusl. Purity from khabath: physical impurity (najasah) on the body, clothes or place."],
      ["Allah loves it", "“Allah loves those who repent and loves those who purify themselves” (al-Baqarah 2:222)."],
      ["Sins wash away", "When a believer washes his face in wudu, every sin his eyes looked at leaves with the water, and so on for the hands and feet (Sahih Muslim 244)."],
    ], [
      ["“Purity is half of faith” is in…", "Sahih Muslim", ["A proverb only", "Sahih al-Bukhari only", "Nowhere"], "Sahih Muslim 223."],
      ["The state that needs wudu or ghusl is called…", "Hadath", ["Khabath", "Najasah on clothes", "Siwak"], "Ritual impurity."],
      ["Physical impurity on clothes is called…", "Najasah (khabath)", ["Hadath", "Ihram", "Niyyah"], "It is washed away."],
    ], ["al-Baqarah 2:222", "Sahih Muslim 223", "Sahih Muslim 244"]),

    B["taharah-water"],

    L("taharah-najasah", "What is impure (Maliki)", [
      ["Impure", "Human urine and faeces, the urine and dung of animals whose meat is not eaten, flowing blood, pus, vomit that has changed, the pig, alcohol (khamr), and the dead body of a land animal with flowing blood that wasn't slaughtered."],
      ["Pure in the Maliki school", "Every living animal, including the dog. The urine and dung of animals we eat, such as cows, sheep and goats. Dead sea creatures, and dead insects with no flowing blood such as flies and locusts."],
      ["Fluids", "Semen and madhy (pre-seminal fluid) are impure in the Maliki school. Madhy requires washing the private part and wudu, not ghusl. Human sweat, tears and saliva are pure."],
      ["The dog's bowl", "A water bowl a dog drank from is washed seven times. In the Maliki school this is an act of obedience (ta'abbudi), as the living dog itself is pure."],
    ], [
      ["In the Maliki school, cow dung is…", "Pure, because cows are eaten", ["Impure", "Haram to touch", "Makruh"], "The waste of animals we eat is pure."],
      ["A dead fly that falls in water…", "Doesn't make it impure", ["Makes it impure", "Makes it haram", "Must be thrown away with the pot"], "Insects with no flowing blood are pure."],
      ["Madhy (pre-seminal fluid) requires…", "Washing and wudu", ["Ghusl", "Nothing", "Tayammum only"], "Not ghusl."],
    ], ["al-Mudawwanah", "al-Risalah, chapter on purity", "Sahih Muslim 279"]),

    L("taharah-removing", "Removing impurity from body and clothes", [
      ["Wash until it's gone", "Wash impurity with water until its substance, colour and smell are removed as far as you can. A stain that won't come out after washing is forgiven."],
      ["Before prayer", "Your body, clothes and place of prayer must be free of impurity when you know of it and are able to remove it."],
      ["Noticed afterwards", "If you prayed and only noticed impurity afterwards, or forgot it, the Maliki school says it is recommended to repeat the prayer if its time has not passed."],
      ["What is forgiven", "Blood smaller than a coin (a dirham), what is hard to avoid (a wound that keeps bleeding, a nursing mother with a baby's urine she can't avoid), and mud on the road in the rainy season."],
    ], [
      ["Impurity is washed until…", "Its substance, colour and smell are gone as far as possible", ["You count to three", "It is wet", "It dries"], "A stubborn stain left after washing is forgiven."],
      ["If you only noticed impurity after praying (Maliki)…", "Repeat the prayer if its time remains (recommended)", ["You must fast", "You are a disbeliever", "Nothing ever"], "The Maliki view."],
      ["Which is forgiven?", "Blood smaller than a coin", ["A cup of urine", "Wine on the shirt", "Dog's dung"], "Small amounts of blood."],
    ], ["al-Muddaththir 74:4", "Sahih al-Bukhari 216"]),

    L("taharah-istinja", "Toilet manners and istinja", [
      ["Entering", "Enter with the left foot and say: Allahumma inni a'udhu bika minal-khubuthi wal-khaba'ith (O Allah, I seek refuge in You from the male and female devils) (Sahih al-Bukhari 142). Leave with the right foot saying: Ghufranak (Your forgiveness)."],
      ["Cleaning", "Clean with water (istinja'), or with stones, tissue and the like (istijmar), using an odd number and at least three wipes. Water is best, and both together are better. Use the left hand."],
      ["The qiblah", "In the Maliki school, don't face or turn your back to the qiblah when relieving yourself in the open; inside a building or toilet it is allowed."],
      ["Care with urine", "The Prophet ﷺ passed two graves whose people were punished; one did not protect himself from urine (Sahih al-Bukhari 216). Sit if you can, and don't hurry."],
    ], [
      ["Which foot do you enter the toilet with?", "Left", ["Right", "Either", "Both together"], "Leave with the right."],
      ["What do you say when leaving the toilet?", "Ghufranak", ["Bismillah", "Allahu akbar", "Nothing"], "Asking Allah's forgiveness."],
      ["In the Maliki school, facing the qiblah in a building's toilet is…", "Allowed", ["Forbidden", "Required", "Shirk"], "It is forbidden in the open."],
    ], ["Sahih al-Bukhari 142", "Sahih al-Bukhari 216", "Sunan at-Tirmidhi 7"]),

    L("taharah-fitrah", "The natural way (fitrah)", [
      ["Five of the fitrah", "Circumcision, removing pubic hair, trimming the moustache, clipping the nails, and plucking the armpit hair (Sahih al-Bukhari 5889, Sahih Muslim 257)."],
      ["Not longer than forty days", "Anas said a limit was set for us: no more than forty nights for the moustache, nails, armpits and pubic hair (Sahih Muslim 258)."],
      ["The beard", "Men are told to let the beard grow and trim the moustache (Sahih al-Bukhari 5892)."],
      ["Simple care", "Clip nails without wasting time on rituals about the day or order. Bury or throw away hair and nails respectfully. There is no superstition in it."],
    ], [
      ["Which is one of the five of the fitrah?", "Clipping the nails", ["Tattoos", "Dyeing teeth", "Piercing the nose"], "Bukhari 5889, Muslim 257."],
      ["The longest you should leave nails and body hair is…", "Forty nights", ["A year", "Ninety days", "No limit"], "Sahih Muslim 258."],
      ["Men are told to…", "Let the beard grow and trim the moustache", ["Shave the beard and grow the moustache", "Dye everything black", "Nothing"], "Sahih al-Bukhari 5892."],
    ], ["Sahih al-Bukhari 5889", "Sahih Muslim 258"]),

    B["taharah-wudu"],

    L("taharah-wudu-steps", "Wudu, step by step", [
      ["Begin", "Intend wudu in your heart and say bismillah. Wash your hands to the wrists three times."],
      ["Mouth, nose, face", "Rinse the mouth, sniff water into the nose and blow it out, three times each. Wash the face three times, from the hairline to the chin and ear to ear, passing water through a light beard."],
      ["Arms and head", "Wash the right arm then the left up to and including the elbows, three times. Wipe the whole head once, front to back and back to front, then wipe the ears inside and out with fresh water."],
      ["Feet, then du'a", "Wash the right foot then the left up to and including the ankles, rubbing between the toes. Then say: Ashhadu an la ilaha illallahu wahdahu la sharika lah, wa ashhadu anna Muhammadan 'abduhu wa rasuluh. The eight gates of Paradise are opened (Sahih Muslim 234)."],
    ], [
      ["How much of the head is wiped in the Maliki school?", "The whole head", ["Three hairs", "Only the forehead", "None"], "Wiping the whole head is a fard in the Maliki school."],
      ["The arms are washed up to…", "And including the elbows", ["The wrists", "The shoulders", "Halfway"], "Al-Ma'idah 5:6."],
      ["Saying the shahadah after wudu opens…", "The eight gates of Paradise", ["Nothing", "One door", "The mosque"], "Sahih Muslim 234."],
    ], ["al-Ma'idah 5:6", "Sahih al-Bukhari 159", "Sahih Muslim 234"]),

    L("taharah-wudu-mistakes", "Common wudu mistakes", [
      ["Dry heels", "The Prophet ﷺ saw people with dry heels and called out: “Woe to the heels from the Fire!” (Sahih al-Bukhari 60). Make sure water reaches the heels, elbows and behind the ears."],
      ["Barriers", "Nail polish, thick paint, glue or wax stop water reaching the skin, so wudu isn't valid until they are removed. Henna leaves only a colour and does not block water."],
      ["Wasting water", "The Prophet ﷺ made wudu with about a mudd (two handfuls) and ghusl with a sa' (Sahih al-Bukhari 201). Don't leave the tap running."],
      ["Washing more than three", "Washing more than three times is going beyond the Sunnah. Doubting over and over is from Satan's whispering: ignore it."],
    ], [
      ["“Woe to the heels from the Fire” warns about…", "Leaving parts dry", ["Washing too well", "Wudu at home", "Wiping the head"], "Sahih al-Bukhari 60."],
      ["Does henna block wudu?", "No, it only leaves a colour", ["Yes", "Only on Friday", "Only for men"], "Nail polish does block it."],
      ["The Prophet ﷺ made wudu with about…", "A mudd of water", ["A bucket", "A drum", "A river"], "Sahih al-Bukhari 201."],
    ], ["Sahih al-Bukhari 60", "Sahih al-Bukhari 201"]),

    L("taharah-wudu-for", "When wudu is needed", [
      ["Required", "Wudu is required for prayer (obligatory, sunnah, funeral prayer and prostration of recitation), for tawaf around the Ka'bah, and in the Maliki school for touching the mushaf."],
      ["Students and teachers", "The Maliki school allows a child learning the Qur'an, and a teacher, to touch the mushaf or a tablet without wudu, because of the need."],
      ["Recommended", "Before sleeping, before dhikr and du'a, before reading the Qur'an from memory, when angry, and before entering the mosque."],
      ["Staying in wudu", "The Prophet ﷺ heard Bilal's footsteps ahead of him in Paradise; Bilal said he prayed after every wudu (Sahih al-Bukhari 1149)."],
    ], [
      ["In the Maliki school, touching the mushaf needs…", "Wudu", ["Nothing", "Ghusl only", "Shoes off only"], "Except for learners and teachers who need it."],
      ["Reading the Qur'an from memory without wudu is…", "Allowed, with wudu recommended", ["Forbidden", "Shirk", "Makruh in all cases"], "Wudu isn't required to recite from memory."],
      ["Bilal reached a high place because he…", "Prayed after every wudu", ["Was rich", "Was loud", "Lived in Makkah"], "Sahih al-Bukhari 1149."],
    ], ["al-Waqi'ah 56:79", "Sahih al-Bukhari 1149"]),

    B["taharah-breakers"],

    L("taharah-khuffayn", "Wiping over leather socks", [
      ["A Sunnah ease", "The Prophet ﷺ wiped over his khuffs (leather socks) instead of washing his feet (Sahih al-Bukhari 206)."],
      ["Conditions", "Put them on after a complete wudu; they are leather and cover the feet to the ankles; they are pure, not torn so much that most of the foot shows."],
      ["How", "Wipe the top of each sock with wet hands, and in the Maliki school also the underside. Wipe once."],
      ["Time and cloth socks", "The Maliki school sets no fixed time limit, though it's recommended to take them off each Friday. Ordinary cloth socks cannot be wiped in the Maliki school unless covered with leather; other schools allow it with conditions."],
    ], [
      ["Khuffs must be put on…", "After a complete wudu", ["Before wudu", "Any time", "Only after ghusl"], "Purity first."],
      ["In the Maliki school, ordinary cloth socks…", "Can't be wiped unless covered with leather", ["Can always be wiped", "Must be burned", "Make wudu invalid"], "Other schools differ."],
      ["Is there a fixed time limit for wiping in the Maliki school?", "No, but remove them each Friday (recommended)", ["One hour", "Three days always", "Never allowed"], "The Maliki view."],
    ], ["Sahih al-Bukhari 206", "Sahih Muslim 274"]),

    L("taharah-bandage", "Wounds, plasters and casts", [
      ["Wipe over it", "If washing a wound or a cast would cause harm, wipe over the bandage, plaster or cast with a wet hand instead (mash 'ala al-jabirah)."],
      ["Wash the rest", "Wash every other part of wudu normally. If most of the body is injured and water would harm, use tayammum."],
      ["When it comes off", "When the bandage is removed and the wound has healed, wash that part (in wudu or ghusl) and carry on with your purity."],
      ["Ease", "“Allah does not want to place hardship on you” (al-Ma'idah 5:6). Follow your doctor's advice about water."],
    ], [
      ["If water would harm a wound in wudu, you…", "Wipe over the bandage", ["Skip prayer", "Wash it anyway", "Pray without wudu"], "Wiping over the jabirah."],
      ["The rest of wudu is…", "Done normally", ["Skipped", "Done with sand", "Done once a week"], "Only the wounded part is wiped."],
      ["If most of the body is hurt and water would harm, you…", "Use tayammum", ["Never pray", "Wait for months", "Pray without purity"], "Ease in the Shari'a."],
    ], ["al-Ma'idah 5:6", "al-Baqarah 2:185"]),

    B["taharah-ghusl"],

    L("taharah-ghusl-steps", "Ghusl, step by step", [
      ["The Sunnah way", "Intend ghusl, say bismillah, wash the hands, wash the private parts, then make a full wudu (Sahih al-Bukhari 248)."],
      ["Head", "Pour water over the head three times, running the fingers through the hair to the roots. Sisters do not have to undo tight braids if water reaches the scalp (Sahih Muslim 330)."],
      ["Body", "Pour water over the whole body, right side then left, rubbing as you go, including the navel, armpits, behind the knees and between the toes."],
      ["Maliki essentials", "The fara'id are the intention, water reaching the whole body, rubbing (dalk) and continuity. Rinsing the mouth and nose and wiping the ear holes are sunnah."],
    ], [
      ["Ghusl begins, after the intention, with…", "Washing the hands and private parts, then wudu", ["The feet", "The hair only", "Perfume"], "Sahih al-Bukhari 248."],
      ["Sisters with tight braids…", "Don't undo them if water reaches the scalp", ["Must always undo them", "Skip the head", "Use tayammum"], "Sahih Muslim 330."],
      ["Which is a fard of ghusl in the Maliki school?", "Rubbing (dalk)", ["Using soap", "Warm water", "Counting to ten"], "With the intention, covering and continuity."],
    ], ["Sahih al-Bukhari 248", "Sahih Muslim 330", "al-Ma'idah 5:6"]),

    L("taharah-ghusl-sunnah", "Recommended baths", [
      ["Jumu'ah", "“When one of you comes to Jumu'ah, let him bathe” (Sahih al-Bukhari 877). In the Maliki school it's a sunnah connected to going to the prayer, so do it shortly before going."],
      ["Eid and ihram", "A bath is recommended before the Eid prayers, before entering ihram for Hajj or 'Umrah, and before entering Makkah."],
      ["After washing the dead", "It is recommended for someone who washed a dead person to take a bath."],
      ["Reverts", "Someone who accepts Islam bathes; the Maliki school requires it if they had been in janabah, which is usual for adults."],
    ], [
      ["In the Maliki school, the Jumu'ah bath should be…", "Close to going to the prayer", ["The night before", "After the prayer", "On Thursday morning"], "It is for the prayer."],
      ["A bath is recommended before…", "Entering ihram", ["Eating", "Sleeping every night", "Shopping"], "Also before Eid and entering Makkah."],
      ["A new Muslim who had been in janabah…", "Takes a ghusl", ["Never bathes", "Only makes du'a", "Fasts three days"], "The Maliki view."],
    ], ["Sahih al-Bukhari 877", "Sahih Muslim 846"]),

    L("taharah-junub", "Rules while in janabah", [
      ["Forbidden", "Prayer, tawaf, touching the mushaf, staying in the mosque, and reciting the Qur'an, except a verse or two for protection, ruqyah or as evidence (Maliki)."],
      ["Allowed", "Dhikr, du'a, eating, sleeping and going about your day. A person in janabah is not “dirty”: “The believer does not become impure” (Sahih al-Bukhari 283)."],
      ["Before sleeping", "If you sleep in janabah, it's recommended to make wudu first (Sahih al-Bukhari 288)."],
      ["Don't delay prayer", "Ghusl can wait, but not past the prayer time. Missing Fajr because of laziness to bathe is a sin."],
    ], [
      ["In janabah, reciting the Qur'an (Maliki) is…", "Not allowed, except a little for protection", ["Required", "Allowed freely", "Rewarded double"], "Unlike menstruation in the Maliki school."],
      ["“The believer does not become impure” means…", "A person in janabah is not dirty", ["Ghusl is never needed", "Wudu is useless", "Nothing"], "Sahih al-Bukhari 283."],
      ["Before sleeping in janabah it's recommended to…", "Make wudu", ["Eat", "Pray", "Shower in cold water"], "Sahih al-Bukhari 288."],
    ], ["an-Nisa' 4:43", "Sahih al-Bukhari 283", "Sahih al-Bukhari 288"]),

    L("taharah-tayammum", "Tayammum in detail", [
      ["When", "When there is no water, when water would harm you (illness), when you fear for your life getting it, or when the water you have is needed for drinking (an-Nisa' 4:43)."],
      ["With what", "Clean earth: soil, sand, stone, or anything of the earth's surface (sa'id) in the Maliki school."],
      ["How (Maliki)", "Intend it, strike the earth with both palms, wipe the face, then the hands to the wrists: this is the fard. A second strike for the arms up to the elbows is sunnah."],
      ["One per prayer", "In the Maliki school, tayammum is made after the prayer's time has begun, and one tayammum is for one obligatory prayer (you may pray sunnah prayers after it). Finding water before praying ends it."],
    ], [
      ["Tayammum is made with…", "Clean earth, sand or stone", ["Perfume", "Milk", "Oil"], "Sa'id: the earth's surface."],
      ["The fard of tayammum in the Maliki school wipes the face and hands…", "To the wrists", ["To the shoulders", "Only fingertips", "Only the feet"], "To the elbows is sunnah."],
      ["One tayammum in the Maliki school is for…", "One obligatory prayer", ["A whole week", "A whole day", "Three prayers"], "Sunnah prayers can follow it."],
    ], ["an-Nisa' 4:43", "al-Ma'idah 5:6", "Sahih al-Bukhari 338"]),

    L("taharah-hayd", "For sisters: the period (hayd)", [
      ["A natural thing", "“This is something Allah has decreed for the daughters of Adam” (Sahih al-Bukhari 294). It is not a punishment and not shameful."],
      ["How long (Maliki)", "There is no minimum for worship: any blood in its time counts. The maximum is fifteen days; bleeding beyond that is istihadah (irregular bleeding)."],
      ["Not allowed during it", "Prayer, fasting, tawaf, intercourse, and touching the mushaf. In the Maliki school she may recite the Qur'an from memory, so she doesn't forget it."],
      ["After", "When it ends (dryness or the white discharge), she bathes and prays. She makes up missed fasts but not missed prayers (Sahih Muslim 335)."],
    ], [
      ["After the period, a sister makes up…", "Missed fasts, not prayers", ["Missed prayers and fasts", "Nothing", "Prayers only"], "Sahih Muslim 335."],
      ["In the Maliki school, can she recite the Qur'an from memory during her period?", "Yes", ["No, never", "Only Fridays", "Only in Ramadan"], "So she does not forget it."],
      ["The maximum length of a period in the Maliki school is…", "Fifteen days", ["Three days", "Forty days", "Two months"], "Beyond it is istihadah."],
    ], ["al-Baqarah 2:222", "Sahih al-Bukhari 294", "Sahih Muslim 335"]),

    L("taharah-nifas", "For sisters: after childbirth (nifas)", [
      ["What it is", "The bleeding after giving birth. Its rules are like the period: no prayer, fasting or intercourse, and the missed fasts are made up."],
      ["How long (Maliki)", "At most sixty days. If the bleeding stops earlier, even after a few days, she bathes and prays: there is no need to wait forty days."],
      ["Miscarriage", "Bleeding after a miscarriage where the foetus had formed is nifas; before that it is treated like the period or irregular bleeding. Ask a scholar for your case."],
      ["Ease and care", "A new mother may need help with wudu and ghusl; her husband and family should support her. Prayer missed during nifas is not made up."],
    ], [
      ["In the Maliki school, the maximum of nifas is…", "Sixty days", ["Seven days", "Forty days always", "One year"], "Many think forty is a fixed wait; it isn't."],
      ["If the bleeding stops after ten days, she…", "Bathes and prays", ["Waits until forty days", "Fasts a month", "Does nothing"], "Purity begins when it stops."],
      ["Prayers missed during nifas are…", "Not made up", ["Made up double", "Paid for in money", "Prayed by her husband"], "Like the period."],
    ], ["Sunan Abi Dawud 311", "al-Baqarah 2:222"]),

    L("taharah-istihadah", "Irregular bleeding (istihadah)", [
      ["Not a period", "Bleeding outside the period, or beyond its maximum, is istihadah. The Prophet ﷺ told Fatimah bint Abi Hubaysh: “That is a vein, not menstruation” (Sahih al-Bukhari 228)."],
      ["She prays and fasts", "A woman with istihadah prays, fasts and may be intimate with her husband. She washes the blood and uses a pad."],
      ["Wudu", "In the Maliki school, constant bleeding doesn't break wudu; making wudu for each prayer is recommended."],
      ["Knowing which is which", "Learn your habit and the colour and smell of the blood. Brown or yellow discharge within the days of the period is part of it; outside it, it is not. Ask a female scholar or a teacher if unsure."],
    ], [
      ["During istihadah a sister…", "Prays and fasts", ["Stops praying", "Stops fasting", "Must stay home"], "It is not menstruation."],
      ["“That is a vein, not menstruation” was said to…", "Fatimah bint Abi Hubaysh", ["Khadijah", "Aishah", "Maryam"], "Sahih al-Bukhari 228."],
      ["In the Maliki school, constant bleeding…", "Doesn't break wudu (wudu each prayer recommended)", ["Requires ghusl each hour", "Cancels prayer", "Means no fasting"], "The Maliki view."],
    ], ["Sahih al-Bukhari 228", "Sahih al-Bukhari 306"]),

    L("taharah-cleanliness", "Clean, fresh and ready", [
      ["The siwak", "“Were it not hard on my ummah, I would have ordered them to use the siwak at every prayer” (Sahih al-Bukhari 887). A toothbrush also fulfils the purpose."],
      ["Good smell", "Avoid coming to the mosque after eating raw onion or garlic (Sahih al-Bukhari 855). Brothers are encouraged to wear perfume on Friday; sisters keep perfume for home."],
      ["Clean clothes", "“Allah is beautiful and loves beauty” (Sahih Muslim 91). Clean, modest clothes are part of good religion, not vanity."],
      ["Shared spaces", "Keep the mosque's wudu area, the toilet and your street clean. Removing harm from the road is a branch of faith."],
    ], [
      ["The Prophet ﷺ would have ordered siwak at…", "Every prayer", ["Only Eid", "Never", "Only Ramadan"], "Sahih al-Bukhari 887."],
      ["Before coming to the mosque, avoid…", "Raw onion and garlic smell", ["Perfume", "Clean clothes", "Wudu"], "Sahih al-Bukhari 855."],
      ["“Allah is beautiful and loves beauty” is in…", "Sahih Muslim", ["A song", "The Torah", "Unknown"], "Sahih Muslim 91."],
    ], ["Sahih al-Bukhari 887", "Sahih Muslim 91"]),
  ],
};
