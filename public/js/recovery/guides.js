// Reset & Rise: the recovery guidance that needs no AI (shared by the phone and src/recovery.js).
// English and Hausa. The safety texts are fixed on purpose: they are shown as written, never rewritten by the AI.

/** Help contacts. Administrators can edit the list (Administration → Reset & Rise). */
export const DEFAULT_CONTACTS = [
  { name: "NDLEA drug helpline (free, 24 hours)", phone: "0800 1020 3040", note: "Free, private counselling by psychiatrists, psychologists and counsellors for people who use drugs and their families, in English, Pidgin, Hausa, Yoruba and Igbo, and referral to treatment. No airtime needed.", ha: "Layin NDLEA kyauta, awa 24: shawarwari a asirce da turawa wajen magani, har da Hausa.", kind: "drugs" },
  { name: "Emergency (police, ambulance, fire)", phone: "112", note: "Nigeria's free emergency number, from any phone.", ha: "Lambar gaggawa ta Najeriya, kyauta.", kind: "emergency" },
  { name: "SURPIN suicide and crisis line", phone: "0800 078 7746", note: "Suicide Research and Prevention Initiative: free line, 24 hours, with counsellors who speak Hausa, Igbo and Yoruba.", ha: "Layin kariya daga kashe kai, kyauta, awa 24, har da Hausa.", kind: "crisis" },
  { name: "Nigeria Suicide Prevention Initiative", phone: "0806 210 6493", note: "Crisis line, 24 hours (also 0809 210 6493).", ha: "Layin taimako ga masu tunanin kashe kai, awa 24.", kind: "crisis" },
];

/** Federal hospitals with drug treatment units (no phone numbers: they change; the NDLEA line refers to the nearest). */
export const CENTRES = [
  "Federal Neuro-Psychiatric Hospital, Yaba, Lagos (Drug Addiction Treatment, Education and Research unit, DATER)",
  "Neuropsychiatric Hospital, Aro, Abeokuta, Ogun",
  "Federal Neuro-Psychiatric Hospital, Barnawa, Kaduna",
  "Federal Neuro-Psychiatric Hospital, Kware, Sokoto",
  "Federal Neuro-Psychiatric Hospital, Maiduguri, Borno",
  "Federal Neuro-Psychiatric Hospital, Calabar, Cross River",
  "Federal Neuro-Psychiatric Hospital, Enugu",
  "Federal Neuro-Psychiatric Hospital, Benin City, Edo",
  "Psychiatry departments of federal teaching hospitals and federal medical centres in every state",
  "NDLEA counselling and rehabilitation units at its state commands",
];

/** Messages that mean someone may be in danger now. Checked on the phone and on the server, before any AI. */
export const CRISIS_RE = /\b(kill(ing)? my ?self|suicid|end (it all|my life)|take my (own )?life|want(ed)? to die|wan die|better off dead|no reason to live|hang my ?self|drink(ing)? sniper|took too (much|many)|overdos|can'?t breathe|not breathing|won'?t wake|unconscious|fitting|seizure|convuls|kashe kaina|kashe kai na|ina son mutuwa|zan mutu|ban son rayuwa|na sha da yawa)/i;

export const CRISIS = {
  en: {
    title: "If you or someone near you is in danger now",
    lines: [
      "If someone has collapsed, will not wake, is breathing very slowly or is fitting: call 112, or get them to the nearest hospital now. Lay them on their side, stay with them, and take the drug packet or bottle along.",
      "If you are thinking of ending your life: you deserve help today. Call SURPIN free on 0800 078 7746 (24 hours) or the NDLEA helpline free on 0800 1020 3040, or tell someone you trust right now and stay with them.",
      "Move away from anything you could use to harm yourself, including pills, drink and insecticide.",
    ],
  },
  ha: {
    title: "Idan kai ko wani kusa da kai yana cikin hadari yanzu",
    lines: [
      "Idan wani ya fadi, ba ya farkawa, numfashinsa ya yi kasa sosai ko yana farfadiya: kira 112, ko a kai shi asibiti mafi kusa yanzu. Kwantar da shi a gefe, ka zauna tare da shi, ka dauki kwalin ko kwalbar maganin.",
      "Idan kana tunanin kashe kanka: ka cancanci taimako yau. Kira SURPIN kyauta a 0800 078 7746 (awa 24) ko layin NDLEA kyauta a 0800 1020 3040, ko ka gaya wa wanda ka amince da shi yanzu, ka zauna tare da shi.",
      "Ka nisanci duk abin da za ka iya cutar da kanka da shi, har da kwayoyi, giya da maganin kwari.",
    ],
  },
};

/** Shown on the home page and in the chat: what Simrah is and is not. */
export const SAFETY = {
  en: [
    "Simrah is a companion and a guide, not a doctor. She will never tell you doses, how to use, or how to cut down on a medicine.",
    "Stopping alcohol, sleeping pills (diazepam, Rohypnol, Exol-5) or opioids (codeine, tramadol, heroin, pentazocine) suddenly after heavy daily use can be dangerous, even deadly. Stop with a doctor or a treatment centre watching over you.",
    "After a break, your body cannot take what it used to. Using the old amount again is how many overdoses happen.",
  ],
  ha: [
    "Simrah aboki ce kuma jagora, ba likita ba. Ba za ta taba gaya maka adadin magani, yadda ake sha, ko yadda ake rage magani ba.",
    "Daina giya, kwayoyin barci (diazepam, Rohypnol, Exol-5) ko magungunan opioid (kodi, tramol, hodar iblis, penta) kwatsam bayan amfani mai yawa kullum na iya zama hadari, har ma mutuwa. Ka daina a karkashin kulawar likita ko cibiyar magani.",
    "Bayan ka huta, jikinka ba zai iya daukar abin da ya saba ba. Komawa ga adadin da, haka ne mutane da yawa ke mutuwa.",
  ],
};

/** Tools for a craving, used on the "Craving now" page. No AI. */
export const COPING = [
  { id: "delay", en: { t: "Wait 15 minutes", d: "A craving rises like a wave, peaks and passes, usually within 15 to 30 minutes. Promise yourself only this: not for the next 15 minutes. Start the timer and do one thing from your list." }, ha: { t: "Jira minti 15", d: "Sha'awa tana tashi kamar igiyar ruwa, ta kai kololuwa, sannan ta wuce, yawanci cikin minti 15 zuwa 30. Ka yi wa kanka alkawari: ba yanzu ba, sai bayan minti 15. Fara agogo, ka yi abu daya daga jerinka." } },
  { id: "breathe", en: { t: "Slow breathing", d: "Breathe in through the nose for 4, hold for 4, out through the mouth for 6. Ten times. A slow out-breath tells the body it is safe." }, ha: { t: "Numfashi a hankali", d: "Shaka ta hanci kana kirga 4, rike kirga 4, fitar da shi ta baki kirga 6. Sau goma. Fitar da numfashi a hankali yana gaya wa jiki cewa yana lafiya." } },
  { id: "ground", en: { t: "5, 4, 3, 2, 1", d: "Name 5 things you can see, 4 you can touch, 3 you can hear, 2 you can smell and 1 you can taste. It pulls the mind back from the craving to the room." }, ha: { t: "5, 4, 3, 2, 1", d: "Fadi abubuwa 5 da kake gani, 4 da kake iya tabawa, 3 da kake ji, 2 da kake kamshi, da 1 da kake dandana. Yana dawo da hankali daga sha'awa zuwa inda kake." } },
  { id: "halt", en: { t: "HALT: am I Hungry, Angry, Lonely or Tired?", d: "Cravings are often one of these in disguise. Eat something, drink water, say what is making you angry, call someone, or rest." }, ha: { t: "Ina jin yunwa, fushi, kadaici ko gajiya?", d: "Sha'awa sau da yawa daya daga cikin wadannan ce a boye. Ci wani abu, sha ruwa, fadi abin da ke bata maka rai, kira wani, ko ka huta." } },
  { id: "tape", en: { t: "Play the tape forward", d: "Don't stop at the first five minutes of the high. Picture tonight, tomorrow morning, your family's faces, your money and your body after. Then picture tomorrow if you don't use." }, ha: { t: "Ka yi tunanin abin da zai biyo baya", d: "Kada ka tsaya a mintuna biyar na farkon mayen. Ka yi tunanin daren yau, gobe da safe, fuskokin iyalinka, kudinka da jikinka bayan haka. Sannan ka yi tunanin gobe idan ba ka sha ba." } },
  { id: "move", en: { t: "Move and change place", d: "Leave the place where the craving started. Walk, wash your face with cold water, take a bath, sweep, or do 20 squats. The body and the mind calm down together." }, ha: { t: "Motsa jiki ka canza wuri", d: "Ka bar wurin da sha'awar ta fara. Yi tafiya, wanke fuska da ruwan sanyi, yi wanka, share gida, ko ka zauna ka tashi sau 20." } },
  { id: "call", en: { t: "Call one person", d: "Say it out loud: \"I'm craving, can you talk for ten minutes?\" A craving shared is much weaker. Your people are in My plan." }, ha: { t: "Kira mutum daya", d: "Fadi shi a fili: \"Ina jin sha'awa, za mu iya magana minti goma?\" Sha'awar da aka fada ta fi rauni. Mutanenka suna cikin Shirina." } },
  { id: "pray", en: { t: "Prayer and remembrance (if it helps you)", d: "Make wudu, pray two rak'ahs, or repeat a dhikr such as \"La hawla wa la quwwata illa billah\" slowly. For Christians, a short prayer or a psalm. Faith gives many people strength in recovery." }, ha: { t: "Addu'a da zikiri (idan yana taimaka maka)", d: "Yi alwala, sallaci raka'a biyu, ko maimaita zikiri kamar \"La hawla wa la quwwata illa billah\" a hankali. Imani yana ba mutane da yawa karfi wajen dainawa." } },
];

/** The guides: short pages to read, no AI. `ha` is given where it matters most for safety. */
export const GUIDES = [
  {
    id: "start", icon: "compass", en: "Your first steps", ha: "Matakanka na farko",
    body: {
      en: [
        ["You have already started", "Asking for help is the hardest step, and you have taken it. Addiction is a health condition, not a curse or a weakness of character. People recover from it every day, in Nigeria and everywhere."],
        ["1. Be honest about what you use", "Write down everything: what, how much, how often and for how long. Include alcohol, pills and syrups. A doctor needs this to keep you safe, and it helps you see the whole picture."],
        ["2. Check if stopping could be dangerous", "If you use alcohol, sleeping pills (diazepam, Rohypnol, Exol-5) or opioids (codeine, tramadol, heroin, pentazocine) every day, do not stop suddenly on your own. See a doctor first. Call the NDLEA helpline free on 0800 1020 3040 to be referred."],
        ["3. Choose a start date", "A day within the next week, when you can rest. Tell one person you trust. Remove drugs, bottles and contacts of sellers from your home and phone."],
        ["4. Make your plan", "In My plan, write your reasons, your triggers, your warning signs, what you will do instead, and the people you will call. Look at it every morning for the first month."],
        ["5. Get support", "Treatment works best with people: a doctor or counsellor, a support group, your family, your religious leader. Simrah is here between those, any time of day or night."],
        ["6. Take it one day at a time", "Don't think about \"forever\". Think about today. Check in each day; it shows you your patterns and your progress."],
      ],
      ha: [
        ["Ka riga ka fara", "Neman taimako shi ne mataki mafi wahala, kuma ka dauka. Shaye-shaye cuta ce, ba la'ana ko raunin hali ba. Mutane suna warkewa kullum."],
        ["1. Ka fadi gaskiya game da abin da kake sha", "Rubuta komai: me, nawa, sau nawa da tun yaushe. Likita yana bukatar wannan don kare lafiyarka."],
        ["2. Duba ko dainawa na iya zama hadari", "Idan kana shan giya, kwayoyin barci ko opioid kullum, kada ka daina kwatsam kai kadai. Ka ga likita tukuna. Kira layin NDLEA kyauta a 0800 1020 3040."],
        ["3. Zabi ranar farawa", "Rana a cikin mako mai zuwa. Gaya wa mutum daya da ka amince da shi. Cire kwayoyi, kwalabe da lambobin masu sayarwa daga gidanka da wayarka."],
        ["4. Yi shirinka", "A cikin Shirina, rubuta dalilanka, abubuwan da ke tayar maka da sha'awa, alamomin gargadi, abin da za ka yi maimakon haka, da mutanen da za ka kira."],
        ["5. Nemi taimako", "Magani ya fi aiki tare da mutane: likita, mai ba da shawara, iyali, malamin addini. Simrah tana nan a tsakani, dare da rana."],
        ["6. Rana daya bayan daya", "Kada ka yi tunanin \"har abada\". Ka yi tunanin yau."],
      ],
    },
  },
  {
    id: "withdrawal", icon: "shield", en: "Withdrawal: staying safe", ha: "Alamomin dainawa: zaman lafiya",
    body: {
      en: [
        ["What withdrawal is", "When the body is used to a drug, it has adjusted to it. Without the drug, it over-reacts for a while: that is withdrawal. It passes, but some kinds are dangerous."],
        ["Dangerous to stop suddenly: get medical help", "Alcohol: shaking, sweating, fits and delirium tremens (confusion, seeing things, fever) from day 2 to 4, which can kill. Sleeping pills and tranquillisers (diazepam, Rohypnol, Lexotan, Exol-5, carisoprodol pills): anxiety, confusion and fits, sometimes days or weeks after stopping. Opioids (codeine, tramadol, heroin, pentazocine): vomiting, diarrhoea and dehydration; tramadol can also cause fits."],
        ["Simrah will not give a reduction plan", "How fast to reduce depends on your body, your other illnesses and your medicines. Only a doctor who sees you can decide it. A treatment centre can also give medicines that make withdrawal much safer and easier."],
        ["Go to hospital at once if", "Fits; confusion or seeing things; chest pain; vomiting that won't stop or no urine for a day; very high temperature; thoughts of ending your life."],
        ["What helps alongside medical care", "Water and oral rehydration salts, light food, rest, someone staying with you, a cool quiet room, and the craving tools. Don't drive. Don't be alone for the first days if you can help it."],
        ["Your tolerance drops", "After even a few days off, the old amount can kill. This is the most common time for a fatal overdose. If you do use again, don't use alone and don't use the old amount."],
      ],
      ha: [
        ["Menene alamomin dainawa", "Idan jiki ya saba da wani abu, yana wuce gona da iri idan aka daina. Yana wucewa, amma wasu nau'o'in suna da hadari."],
        ["Masu hadari idan aka daina kwatsam", "Giya: rawar jiki, gumi, farfadiya da rudewa daga rana ta 2 zuwa 4, wanda zai iya kashewa. Kwayoyin barci (diazepam, Rohypnol, Exol-5): damuwa, rudewa da farfadiya. Opioid (kodi, tramol, hodar iblis, penta): amai, gudawa da bushewar jiki; tramol na iya kawo farfadiya."],
        ["Simrah ba za ta ba da shirin ragewa ba", "Sai likita da ya gan ka zai iya yanke shawara. Cibiyar magani na iya ba da magungunan da ke saukaka dainawa."],
        ["Je asibiti nan take idan", "Farfadiya; rudewa ko ganin abin da babu; ciwon kirji; amai marar tsayawa; zazzabi mai tsanani; tunanin kashe kai."],
        ["Jikinka ba zai iya daukar adadin da ba", "Bayan kwanaki kadan, adadin da ka saba na iya kashe ka. Idan ka koma, kada ka sha kai kadai kuma kada ka sha adadin da."],
      ],
    },
  },
  {
    id: "relapse", icon: "refresh", en: "If you used again", ha: "Idan ka sake sha",
    body: {
      en: [
        ["A slip is not the end", "Most people who recover slip at least once. A slip does not erase the days you were clean or what you learned. It is information, not a verdict."],
        ["Right now", "Are you safe? If you used after a break, your tolerance is lower: don't use more, don't use alone, and don't mix with alcohol or pills. If anyone is very sleepy or breathing slowly, call 112."],
        ["Be kind to yourself", "Shame pushes people back to using. Talk to yourself the way you would talk to a friend who slipped: \"That happened. I'm still going.\""],
        ["Learn from it", "What happened in the hours before? Where were you, who were you with, what were you feeling? Which warning signs did you miss? Add them to My plan."],
        ["Start again today", "Press \"I used: start again\" on the home page. Your longest stretch is kept, because it is still yours. Tell your support person and call your counsellor or the helpline."],
      ],
      ha: [
        ["Zamewa ba karshe ba ne", "Yawancin wadanda suka warke sun zame akalla sau daya. Zamewa ba ta goge kwanakin da ka yi ba ko abin da ka koya."],
        ["Yanzu", "Kana lafiya? Idan ka sha bayan hutu, jikinka ba zai dauki adadin da ba: kada ka kara, kada ka sha kai kadai, kada ka hada da giya ko kwayoyi. Idan wani yana barci sosai ko numfashinsa ya yi kasa, kira 112."],
        ["Ka tausaya wa kanka", "Kunya tana mayar da mutane ga shaye-shaye. Ka yi wa kanka magana kamar yadda za ka yi wa aboki: \"Ya faru. Har yanzu ina tafiya.\""],
        ["Koyi daga gare shi", "Me ya faru a awoyin da suka gabata? Ina kake, tare da wa, me kake ji? Ka kara su a Shirina."],
        ["Fara sabo yau", "Danna \"Na sha: fara sabo\" a shafin farko. Ana ajiye mafi tsayin lokacinka, domin har yanzu naka ne."],
      ],
    },
  },
  {
    id: "overdose", icon: "bolt", en: "Overdose: what to do", ha: "Yawan sha: abin da za a yi",
    body: {
      en: [
        ["Signs", "Will not wake when you shout and rub the breastbone; breathing very slow, noisy or stopped; blue or grey lips; fitting; very hot and confused; chest pain."],
        ["What to do", "1. Call 112 or get them to the nearest hospital now. 2. If they are breathing, lay them on their side with the top knee bent so they won't choke. 3. If they are not breathing, start chest compressions (hard and fast in the centre of the chest) and keep going until help arrives. 4. Stay with them. 5. Take the drugs, bottles or packets with you so the doctors know what was taken."],
        ["Do not", "Put them in a cold bath, give salt water, milk, palm oil or anything by mouth, give more drugs to \"wake them\", or leave them alone to \"sleep it off\"."],
        ["Naloxone", "Naloxone reverses opioid overdose (codeine, tramadol, heroin, pentazocine) for a short time. Hospitals have it. Even after naloxone, the person must stay in hospital, because it wears off before the drug does."],
      ],
      ha: [
        ["Alamomi", "Ba ya farkawa ko an yi ihu; numfashi ya yi kasa sosai ko ya tsaya; lebe sun yi shudi; farfadiya; zafi mai tsanani da rudewa; ciwon kirji."],
        ["Abin da za a yi", "1. Kira 112 ko a kai shi asibiti yanzu. 2. Idan yana numfashi, kwantar da shi a gefe don kada ya shake. 3. Idan ba ya numfashi, fara danna kirjinsa da karfi da sauri har taimako ya zo. 4. Zauna tare da shi. 5. Dauki kwayoyin ko kwalabe zuwa asibiti."],
        ["Kada a", "Saka shi a ruwan sanyi, ba shi ruwan gishiri, madara, man ja ko wani abu ta baki, ko a bar shi shi kadai ya \"yi barci\"."],
      ],
    },
  },
  {
    id: "family", icon: "family", en: "For family and friends", ha: "Ga iyali da abokai",
    body: {
      en: [
        ["Addiction is an illness, not a disgrace", "Your loved one did not choose to become dependent, and they cannot simply \"stop if they loved you\". Shame, beating and public exposure push people deeper into using and away from help."],
        ["Talk at a calm time", "Not when they are high or in withdrawal. Use \"I\" words: \"I'm worried. I've noticed you're not sleeping and money is missing. I love you and I want to help.\" Listen more than you speak."],
        ["Get them to proper treatment", "Call the NDLEA helpline free on 0800 1020 3040 (it also counsels families), or go to a federal neuro-psychiatric hospital or a teaching hospital's psychiatry department. Be careful with unlicensed \"rehab\" and prayer homes: chaining, beating, starving or locking people up is abuse, is against the law, and does not cure addiction."],
        ["Be supportive, not a supplier", "Pay for food, school fees or treatment directly instead of giving cash. Don't buy drinks or pills \"to calm them\". Don't cover up crimes. Let them face the natural results of their choices while keeping your love clear."],
        ["Keep everyone safe", "Lock away medicines. Know the signs of overdose and call 112. If there is violence, protect yourself and the children first."],
        ["Look after yourself", "Families carry a heavy load. Talk to someone, rest, pray, and join a family support group if there is one near you. Your peace matters too."],
        ["When they relapse", "It is common. It doesn't mean treatment failed. Encourage them back to treatment without \"I told you so\"."],
      ],
    },
  },
  {
    id: "work", icon: "briefcase", en: "For employers and colleagues", ha: "Ga ma'aikata da abokan aiki",
    body: {
      en: [
        ["Why it matters at work", "Drug and alcohol problems show up as lateness, absence, mistakes, accidents, mood changes and money problems. Treating them as a health issue keeps a skilled person and protects everyone's safety."],
        ["Talk privately and fairly", "Talk about the work you have seen (missed days, errors, safety), not rumours. Ask if something is affecting them, and say that help is available. Keep it confidential: only those who must know should know."],
        ["Safety comes first", "Anyone who is intoxicated must not drive, operate machines, handle patients or money, or work at heights that day. Send them home safely, not alone behind a wheel."],
        ["Support treatment", "Allow time off for treatment or appointments as sick leave, with a return-to-work plan. Many people recover fully and become excellent, loyal staff."],
        ["Have a written policy", "A clear drug and alcohol policy that offers help before punishment, explains testing (if any) and protects privacy. Under Nigerian law drug possession is a crime, but an employer's role is safety and support, not investigation."],
        ["Colleagues", "Don't cover up or gossip. Say you've noticed and you care, encourage help, and tell a supervisor if there is a safety risk."],
      ],
    },
  },
  {
    id: "treatment", icon: "lifebuoy", en: "Getting treatment in Nigeria", ha: "Neman magani a Najeriya",
    body: {
      en: [
        ["Where to start", "The NDLEA helpline (free, 24 hours) on 0800 1020 3040 offers private counselling in English, Pidgin, Hausa, Yoruba and Igbo, and refers callers to treatment. Federal neuro-psychiatric hospitals and teaching hospitals' psychiatry departments have drug treatment services. Your general hospital can refer you."],
        ["What treatment looks like", "An assessment (what you use, your health, your mind); a safe withdrawal, often in hospital for alcohol, sleeping pills and opioids; counselling and therapy; medicines where they help; then months of follow-up and support groups. Treatment can be outpatient (you sleep at home) or residential."],
        ["Choosing a rehab centre", "Ask: Is it licensed, with doctors and nurses? Does it check your physical health? Does it treat withdrawal with medicine? What is the daily programme? What happens after you leave? Avoid any place that chains, beats, starves or locks people up, or promises a cure in days for a fee."],
        ["Your rights and the law", "The NDLEA Act makes possessing and dealing illegal drugs a crime. Seeking treatment is not. NDLEA says people who come forward for help are treated as patients. What you tell a doctor is confidential."],
        ["Cost", "Federal hospitals are usually cheaper than private centres. Ask about the NHIA (health insurance), state health insurance and religious or charity programmes."],
      ],
      ha: [
        ["Inda za a fara", "Layin NDLEA kyauta, awa 24: 0800 1020 3040, yana ba da shawarwari a asirce, har da Hausa, kuma yana turawa wajen magani. Asibitocin kwakwalwa na tarayya da sassan tabin hankali na asibitocin koyarwa suna da sashen magani."],
        ["Zabar cibiyar dainawa", "Tambayi: tana da lasisi da likitoci? Tana duba lafiyar jiki? Tana ba da magani lokacin dainawa? Ka guji duk wurin da ke daure mutane da sarka, duka, yunwa ko kulle su."],
      ],
    },
  },
];

export const guideById = (id) => GUIDES.find((g) => g.id === id) || null;

/** Moods for the daily check-in (1 = very bad, 5 = very good). */
export const MOODS = [
  { v: 1, en: "Very low", ha: "Ba dadi sosai" },
  { v: 2, en: "Low", ha: "Ba dadi" },
  { v: 3, en: "Okay", ha: "Ba laifi" },
  { v: 4, en: "Good", ha: "Lafiya" },
  { v: 5, en: "Strong", ha: "Da karfi" },
];

/** Common triggers to tick in the check-in and the plan. */
export const TRIGGERS = [
  ["stress", "Stress", "Damuwa"], ["money", "Money worries", "Matsalar kudi"], ["friends", "Friends who use", "Abokan da ke sha"],
  ["place", "A place I used to use", "Wurin da na saba sha"], ["lonely", "Loneliness", "Kadaici"], ["anger", "Anger or a fight", "Fushi ko fada"],
  ["bored", "Boredom", "Rashin abin yi"], ["tired", "No sleep, tiredness", "Rashin barci, gajiya"], ["pain", "Pain", "Ciwo"],
  ["party", "A party or celebration", "Biki"], ["work", "Hard work, long shifts", "Aiki mai wahala"], ["sad", "Sadness, grief", "Bakin ciki"],
];
