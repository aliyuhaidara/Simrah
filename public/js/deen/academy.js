// v1.55 the Nikah Academy (a husband and wife) and the Usrah Academy (a family): each its own school, apart from the
// Deen Academy, with its own subjects in three stages. Every lesson is studied together in a session, written in full
// once by Simrah for every circle (src/deenDeep.js, kind "academy"), and each member then passes its exam. When the
// circle has studied every lesson together and each member has passed every exam, each gets the academy's diploma.
// Lesson ids are fixed: they are where the written lessons, the scores and the sessions are kept.

export const STAGES = [
  { n: 1, title: "Foundation", ar: "التأسيس" },
  { n: 2, title: "Building", ar: "البناء" },
  { n: 3, title: "Mastery", ar: "الإتقان" },
];

const subject = (prefix, id, stage, title, ar, ic, tone, blurb, titles) => ({
  id: `${prefix}-${id}`, stage, title, ar, ic, tone, blurb,
  lessons: titles.map((t, i) => ({ id: `${prefix}-${id}-${i + 1}`, title: t })),
});

const NIKAH = [
  subject("nk", "meaning", 1, "The meaning of marriage", "مقاصد النكاح", "rings", "rose", "Why Allah made marriage, what the contract is, and how to begin it right.", [
    "Marriage as worship and a Sunnah of the Prophets",
    "Tranquillity, love and mercy: the aims of marriage (Ar-Rum 30:21)",
    "Half of the deen: marriage, chastity and faith",
    "The nikah contract: its pillars and conditions in the Maliki school",
    "The mahr: the wife's right and its wisdom",
    "The walimah and a wedding that pleases Allah",
    "Renewing our intention: a marriage that leads to Jannah",
    "What the four schools share on marriage, and where they differ",
  ]),
  subject("nk", "rights", 1, "Rights and responsibilities", "الحقوق والواجبات", "scale", "gold", "What each spouse owes the other, and leadership as care.", [
    "\"They have rights like those upon them\": mutual rights (Al-Baqarah 2:228)",
    "The wife's rights: mahr, provision, housing and kind treatment",
    "The husband's rights: trust, cooperation and guarding the home",
    "Qiwamah: leadership as responsibility and care (An-Nisa 4:34)",
    "Living together in kindness: mu'asharah bil-ma'ruf (An-Nisa 4:19)",
    "Shura: deciding together in the home",
    "Justice between co-wives: the rulings and the weight of it",
    "When rights are neglected: patience, advice and remedies",
  ]),
  subject("nk", "love", 1, "Love, mercy and intimacy", "المودة والرحمة", "heart", "rose", "The Prophet ﷺ at home, showing love, and the fiqh of intimacy and purity.", [
    "The Prophet ﷺ as a husband: his life at home",
    "Showing love: words, gifts, time and touch",
    "Gratitude and appreciation between spouses",
    "Intimacy in Islam: its manners and its reward",
    "Purity for couples: ghusl, menstruation and postnatal bleeding",
    "Beautifying for each other and guarding the gaze",
    "Ghirah: healthy protectiveness and harmful jealousy",
    "Keeping love alive through the years",
  ]),
  subject("nk", "talk", 2, "Communication and resolving conflict", "الحوار وإصلاح ذات البين", "chat", "teal", "Speaking well, anger, forgiveness, and the Qur'an's steps when things go wrong.", [
    "The manners of speech in the home",
    "Listening to understand each other",
    "Anger: the Prophetic remedy",
    "Disagreeing without disrespect",
    "Forgiving and overlooking faults",
    "Guarding the secrets and privacy of the home",
    "Nushuz and the Qur'an's steps to reconciliation (An-Nisa 4:34-35, 4:128)",
    "Arbitration: bringing in family and scholars (the two arbiters)",
  ]),
  subject("nk", "worship", 2, "Worship together", "العبادة معًا", "crescent", "emerald", "Prayer, Qur'an, Ramadan and Hajj as a couple, helping each other to Allah.", [
    "Praying together: at home and at night",
    "The Qur'an in our home: reading and memorising together",
    "Dhikr and du'a for each other",
    "Ramadan as a couple",
    "Hajj and 'Umrah together, and the mahram",
    "Seeking knowledge together",
    "Charity and serving others as a couple",
    "Helping each other to obey Allah",
  ]),
  subject("nk", "money", 2, "Money and the home", "المال والبيت", "coins", "gold", "Provision, the wife's own wealth, halal earning, budgets, zakat and work.", [
    "Nafaqah: the husband's duty to provide",
    "The wife's own wealth and her independence",
    "Halal earning and keeping riba out of the home",
    "Budgeting, saving and debt the Islamic way",
    "Zakat in the household",
    "Work outside the home: rulings and balance",
    "Sharing the work of the home: the Sunnah of service",
    "Gifts, guests and the extended family's needs",
  ]),
  subject("nk", "parents", 3, "Becoming parents", "الأبوة والأمومة", "sparkle", "blue", "Children as a trust: pregnancy, the newborn, waiting with patience, and raising them as one.", [
    "Children: a trust (amanah) and a blessing",
    "Pregnancy and childbirth: the rulings and supporting each other",
    "Welcoming the newborn: the adhan, tahnik, the name and the 'aqiqah",
    "Breastfeeding and its rulings (Al-Baqarah 2:233)",
    "When children are slow to come: patience and permissible treatment",
    "Spacing children and family planning in fiqh",
    "Parenting together: one voice, shared values",
    "Raising children on tawhid and good character",
  ]),
  subject("nk", "family", 3, "In-laws, family and society", "الأهل والمجتمع", "family", "violet", "In-laws, kinship, polygyny, the community, social media and our customs.", [
    "In-laws: their rights and healthy boundaries",
    "Keeping ties with both families",
    "Polygyny: its conditions and its justice (An-Nisa 4:3, 4:129)",
    "Our home in the community: neighbours and guests",
    "Social media, privacy and our marriage",
    "Protecting the marriage from gossip, envy and harmful interference",
    "Friendships and dealing with the opposite sex",
    "Culture and Islam: weddings and customs in Nigeria",
  ]),
  subject("nk", "trials", 3, "Trials, separation and the end of life", "الابتلاء والفراق", "hands", "teal", "Hardship, a marriage in crisis, divorce done rightly, 'iddah, and the death of a spouse.", [
    "Patience together through illness, poverty and loss",
    "When the marriage is in crisis: where to seek help",
    "Talaq: its rulings and the Sunnah way",
    "Khul' and separation by a judge",
    "The 'iddah and its wisdom",
    "Taking back and remarrying: raj'ah and a new contract",
    "When a spouse dies: mourning (ihdad) and duties",
    "Wills and inheritance between spouses",
  ]),
];

const USRAH = [
  subject("us", "family", 1, "The family in Islam", "الأسرة في الإسلام", "family", "emerald", "What a Muslim family is for, each member's role, and a home built on taqwa.", [
    "The family in the Qur'an and the Sunnah",
    "\"Protect yourselves and your families from a Fire\" (At-Tahrim 66:6)",
    "Every one of you is a shepherd: responsibility at home",
    "Roles in the family: leading, caring and serving",
    "Mercy at home: the Prophet ﷺ with children",
    "A home built on taqwa",
    "Our family's goals: a shared vision",
    "The home: the first madrasah",
  ]),
  subject("us", "parents", 1, "Honouring parents", "بر الوالدين", "heart", "rose", "Birr al-walidayn, the mother's right, parents' duties, and fairness between children.", [
    "The rank of parents after Allah (Al-Isra 17:23-24)",
    "The mother's special right",
    "Serving parents in their old age",
    "How we speak to parents, and no obedience in sin",
    "Parents who are difficult or not Muslim (Luqman 31:15)",
    "Honouring parents after they die",
    "What parents owe their children",
    "Fairness between children in gifts and in love",
  ]),
  subject("us", "worship", 1, "Worship at home", "العبادة في البيت", "crescent", "emerald", "Prayer, purity, Qur'an, adhkar, Ramadan, the Eids and Friday as a family.", [
    "Teaching salah from seven, the gentle way",
    "Wudu and purity for the whole family",
    "A Qur'an circle at home",
    "Morning and evening adhkar together",
    "Ramadan as a family",
    "The two Eids and their Sunnah",
    "Friday: at home and at the masjid",
    "Making du'a for one another",
  ]),
  subject("us", "raising", 2, "Raising children, stage by stage", "التربية", "sun", "blue", "From the early years to the teenage years: love, teaching, discipline and modesty.", [
    "The early years (0 to 7): love, play and first lessons",
    "The middle years (7 to 14): teaching, discipline and responsibility",
    "Teenagers: friendship, trust and guidance",
    "Discipline without harshness",
    "Praise, rewards and motivation",
    "Teaching haya' (modesty) at home",
    "Growing up: what every child must know at puberty",
    "Raising daughters and sons: the reward",
  ]),
  subject("us", "manners", 2, "Character and manners at home", "الأخلاق والآداب", "star", "gold", "Truth, privacy, siblings, speech, meals, cleanliness and respect.", [
    "Truthfulness and trust in the family",
    "Asking permission and privacy at home (An-Nur 24:58-59)",
    "Brothers and sisters: love, rivalry and fairness",
    "Our words: no insults, no shouting",
    "The Sunnah of eating together",
    "Cleanliness and order in the home",
    "Generosity and sharing",
    "Respecting elders and being gentle with the young",
  ]),
  subject("us", "kin", 2, "Kinship and the wider family", "صلة الرحم", "globe", "violet", "Silat ar-rahim, grandparents, relatives, orphans, guardians and family disputes.", [
    "Silat ar-rahim: its reward and its warning",
    "Grandparents: their place and their wisdom",
    "Uncles, aunts and cousins",
    "Orphans and children in our care (kafalah)",
    "Guardians and fostering in Islam",
    "Settling disputes in the family",
    "Visiting the sick and supporting relatives",
    "Hospitality and guests",
  ]),
  subject("us", "money", 3, "Provision, the home and inheritance", "الرزق والميراث", "coins", "gold", "Who provides, teaching children about money, chores, zakat, inheritance and wills.", [
    "The father's duty to provide, and what each member gives",
    "Teaching children about money: halal, saving and charity",
    "Chores and responsibility for every member",
    "Zakat and sadaqah as a family",
    "Inheritance (mirath): what every family should know",
    "The wasiyyah: writing a will the Islamic way",
    "Gifts to children and fairness (the hadith of an-Nu'man)",
    "Debt and living within our means",
  ]),
  subject("us", "today", 3, "The family in today's world", "الأسرة في عالم اليوم", "phone", "teal", "Screens, social media, school and friends, safety, mental health, identity and ambition.", [
    "Phones, screens and the internet at home",
    "Social media and protecting our children",
    "School, friends and peer pressure",
    "Keeping children safe from abuse and harm",
    "Mental health and caring for feelings in Islam",
    "Being Muslim with confidence",
    "Time together: routines, meals and outings",
    "Education, careers and halal ambition",
  ]),
  subject("us", "trials", 3, "Hardship, illness and death", "الصبر والابتلاء", "hands", "teal", "Patience, caring for the sick and elderly, divorce and children, and when a loved one dies.", [
    "Patience and gratitude: the believer's two wings",
    "Illness in the family: care and the rulings",
    "Caring for elderly parents and family members with disabilities",
    "When parents divorce: protecting the children",
    "When someone dies: what the family does (ghusl, janazah, burial)",
    "Grief and condolence (ta'ziyah)",
    "The debts and duties of the one who died",
    "Together again in Jannah (At-Tur 52:21)",
  ]),
];

export const ACADEMIES = {
  couple: { kind: "couple", id: "nikah", name: "Nikah Academy", short: "Nikah", ar: "أكاديمية النكاح", ic: "rings", tone: "rose", diploma: "Diploma of the Nikah Academy",
    blurb: "For husband and wife: every part of Islam as it touches a marriage, studied together lesson by lesson.", subjects: NIKAH },
  family: { kind: "family", id: "usrah", name: "Usrah Academy", short: "Usrah", ar: "أكاديمية الأسرة", ic: "family", tone: "teal", diploma: "Diploma of the Usrah Academy",
    blurb: "For the whole family: parents, children and grandparents learning Islam for the home, together.", subjects: USRAH },
};

const BY_LESSON = new Map(), BY_SUBJECT = new Map();
for (const a of Object.values(ACADEMIES)) for (const s of a.subjects) {
  BY_SUBJECT.set(s.id, { subject: s, academy: a });
  s.lessons.forEach((l, i) => BY_LESSON.set(l.id, { lesson: l, subject: s, academy: a, n: i + 1 }));
}
export const academyOf = (kind) => ACADEMIES[kind] || null;
/** { lesson, subject, academy, n } for a lesson id, or null. */
export const academyLesson = (id) => BY_LESSON.get(String(id || "")) || null;
export const academySubject = (id) => BY_SUBJECT.get(String(id || "")) || null;
/** Every lesson of an academy, subject by subject, in teaching order. */
export const academyLessons = (kind) => (ACADEMIES[kind]?.subjects || []).flatMap((s) => s.lessons.map((l) => ({ ...l, subject: s.id })));
