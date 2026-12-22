// v2.91 The built-in language lessons: 11 short units in Hausa, Yoruba, Igbo and Nigerian Pidgin, with proverbs. They are
// on the phone, so lessons open at once, work offline and cost nothing. Other languages follow the same units (UNITS),
// written once by the AI for everyone (src/learnLanguages.js). An entry is [phrase, note]; a list the same length as the
// unit's English. Pidgin has its own English, as many everyday words are the same in both: [english, phrase, note].
export const UNITS = [
  { id: "greet", icon: "👋", title: "Greetings", en: ["Good morning", "Good afternoon", "Good evening", "How are you?", "I am fine", "Thank you", "Goodbye", "Welcome"] },
  { id: "meet", icon: "🤝", title: "Meeting people", en: ["What is your name?", "My name is Amina", "Where are you from?", "I am from Nigeria", "I am happy to meet you", "Yes", "No", "Please"] },
  { id: "count", icon: "🔢", title: "Counting to ten", en: ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"] },
  { id: "family", icon: "🏠", title: "Family and home", en: ["father", "mother", "child", "husband", "wife", "friend", "family", "house"] },
  { id: "food", icon: "🍲", title: "Food", en: ["water", "food", "rice", "yam", "meat", "I am hungry", "I want to eat", "The food is delicious"] },
  { id: "market", icon: "🛒", title: "At the market", en: ["How much is it?", "It is too expensive", "Please reduce the price", "I want to buy this", "money", "market", "Give me two", "I don't have money"] },
  { id: "road", icon: "🚌", title: "On the road", en: ["Where is the market?", "right", "left", "Stop here", "I am going home", "road", "car", "Come here"] },
  { id: "time", icon: "⏰", title: "Time", en: ["today", "tomorrow", "yesterday", "now", "morning", "night", "What time is it?", "See you tomorrow"] },
  { id: "health", icon: "🩺", title: "Health and help", en: ["I am not well", "My head hurts", "hospital", "medicine", "doctor", "Help me", "Sorry (to comfort someone)", "Get well soon"] },
  { id: "feel", icon: "💬", title: "Feelings and talk", en: ["I love you", "I am happy", "I am tired", "Don't worry", "I don't understand", "Say it again", "Speak slowly", "Well done (to someone working)"] },
  { id: "school", icon: "📚", title: "School and work", en: ["book", "school", "teacher", "student", "work", "I am learning the language", "I want to study", "question"] },
];

export const LANGS = {
  ha: {
    name: "Hausa", hello: "Sannu! Ni ce Simrah. Yaya kake?", helloEn: "Hello! I am Simrah. How are you?", start: "Lafiya lau, na gode.", startEn: "I am fine, thank you.",
    tip: "ɓ, ɗ and ƙ are said with a small catch in the throat: ɗaya is not daya. Hausa speaks differently to a man (ka) and to a woman (ki).",
    units: {
      greet: [["Ina kwana?", "Word for word: “How was the night?” The answer is Lafiya lau."], ["Barka da rana"], ["Barka da yamma"], ["Yaya kake?", "To a woman: Yaya kike?"], ["Lafiya lau"], ["Na gode"], ["Sai an jima", "Word for word: “until a while later”."], ["Sannu da zuwa", "Sannu alone is “hello”."]],
      meet: [["Yaya sunanka?", "To a woman: Yaya sunanki?"], ["Sunana Amina"], ["Daga ina kake?", "To a woman: Daga ina kike?"], ["Daga Najeriya nake"], ["Na ji daɗin haɗuwa da kai", "To a woman: …da ke."], ["Eh"], ["A'a"], ["Don Allah", "Word for word: “for God's sake”; it is the everyday “please”."]],
      count: [["ɗaya"], ["biyu"], ["uku"], ["huɗu"], ["biyar"], ["shida"], ["bakwai"], ["takwas"], ["tara"], ["goma"]],
      family: [["uba"], ["uwa"], ["yaro", "A boy; a girl is yarinya."], ["miji"], ["mata"], ["aboki", "A female friend: ƙawa."], ["iyali"], ["gida"]],
      food: [["ruwa"], ["abinci"], ["shinkafa"], ["doya"], ["nama"], ["Ina jin yunwa", "Word for word: “I am feeling hunger”."], ["Ina so in ci abinci"], ["Abincin ya yi daɗi"]],
      market: [["Nawa ne?"], ["Ya yi tsada"], ["Don Allah a rage kuɗi"], ["Ina so in sayi wannan"], ["kuɗi"], ["kasuwa"], ["Ba ni biyu"], ["Ba ni da kuɗi", "Careful: Ba ni is “give me”; Ba ni da is “I don't have”."]],
      road: [["Ina kasuwa take?"], ["dama"], ["hagu"], ["Tsaya a nan"], ["Ina tafiya gida"], ["hanya"], ["mota"], ["Zo nan"]],
      time: [["yau"], ["gobe"], ["jiya"], ["yanzu"], ["safiya"], ["dare"], ["Ƙarfe nawa ne?"], ["Sai gobe"]],
      health: [["Ba ni da lafiya"], ["Kaina yana ciwo"], ["asibiti"], ["magani"], ["likita"], ["Taimake ni"], ["Sannu", "The same word greets and comforts."], ["Allah ya ba ka lafiya", "To a woman: …ba ki lafiya. “May God give you health.”"]],
      feel: [["Ina son ka", "To a man. To a woman: Ina son ki."], ["Ina farin ciki"], ["Na gaji"], ["Kada ka damu", "To a woman: Kada ki damu."], ["Ban gane ba"], ["Ka sake faɗa", "To a woman: Ki sake faɗa."], ["Yi magana a hankali"], ["Sannu da aiki", "Said to anyone you find working."]],
      school: [["littafi"], ["makaranta"], ["malami", "A female teacher: malama."], ["ɗalibi", "A female student: ɗaliba."], ["aiki"], ["Ina koyon Hausa"], ["Ina so in yi karatu"], ["tambaya"]],
    },
    proverbs: [["Sannu ba ta hana zuwa", "Going slowly does not stop you arriving."], ["Hannu ɗaya ba ya ɗaukar jinka", "One hand cannot lift a thatched roof."], ["Rashin sani ya fi dare duhu", "Not knowing is darker than the night."], ["Zama lafiya ya fi zama ɗan sarki", "Living in peace is better than being a prince."]],
  },
  yo: {
    name: "Yoruba", hello: "Ẹ káàbọ̀! Èmi ni Simrah. Ṣé dáadáa ni?", helloEn: "Welcome! I am Simrah. Are you well?", start: "Dáadáa ni, ẹ ṣeun.", startEn: "I am fine, thank you.",
    tip: "Tone changes the word: ọkọ is husband, ọkọ̀ is a car. á is high, à is low, a is in the middle. Ẹ is respectful: use it with elders and groups.",
    units: {
      greet: [["Ẹ káàárọ̀", "To a friend or someone younger: Káàárọ̀."], ["Ẹ káàsán"], ["Ẹ kúrọ̀lẹ́"], ["Ṣé dáadáa ni?"], ["Dáadáa ni"], ["Ẹ ṣeun", "To a friend: O ṣeun."], ["Ó dàbọ̀"], ["Ẹ káàbọ̀"]],
      meet: [["Kí ni orúkọ yín?", "To a friend: Kí ni orúkọ rẹ?"], ["Orúkọ mi ni Amina"], ["Níbo ni ẹ ti wá?", "To a friend: Níbo ni o ti wá?"], ["Mo wá láti Nàìjíríà"], ["Inú mi dùn láti pàdé yín"], ["Bẹ́ẹ̀ ni"], ["Rárá"], ["Ẹ jọ̀wọ́", "To a friend: Jọ̀wọ́."]],
      count: [["ọ̀kan", "When counting aloud people also start with ení."], ["èjì"], ["ẹ̀ta"], ["ẹ̀rin"], ["àrún"], ["ẹ̀fà"], ["èje"], ["ẹ̀jọ"], ["ẹ̀sán"], ["ẹ̀wá"]],
      family: [["bàbá"], ["ìyá"], ["ọmọ"], ["ọkọ", "Watch the tone: ọkọ̀ is a car."], ["ìyàwó"], ["ọ̀rẹ́"], ["ẹbí"], ["ilé"]],
      food: [["omi"], ["oúnjẹ"], ["ìrẹsì"], ["iṣu"], ["ẹran"], ["Ebi ń pa mí", "Word for word: “Hunger is beating me”."], ["Mo fẹ́ jẹun"], ["Oúnjẹ náà dùn"]],
      market: [["Èló ni?"], ["Ó ti wọ́n jù"], ["Ẹ jọ̀wọ́, ẹ dín owó rẹ̀ kù"], ["Mo fẹ́ ra èyí"], ["owó"], ["ọjà"], ["Ẹ fún mi ní méjì"], ["Mi ò ní owó"]],
      road: [["Níbo ni ọjà wà?"], ["ọ̀tún"], ["òsì"], ["Ẹ dúró níbí"], ["Mò ń lọ sílé"], ["ọ̀nà"], ["ọkọ̀", "Watch the tone: ọkọ is husband."], ["Ẹ wá síbí", "To a friend: Wá síbí."]],
      time: [["òní"], ["ọ̀la"], ["àná"], ["báyìí"], ["àárọ̀"], ["alẹ́"], ["Kí ni aago wí?", "Word for word: “What does the clock say?”"], ["Ó dọ̀la"]],
      health: [["Ara mi ò yá"], ["Orí ń fọ́ mi"], ["ilé ìwòsàn"], ["oògùn"], ["dókítà"], ["Ẹ ràn mí lọ́wọ́"], ["Ẹ pẹ̀lẹ́", "To a friend: Pẹ̀lẹ́."], ["Ara á yá", "Word for word: “The body will be well”."]],
      feel: [["Mo nífẹ̀ẹ́ rẹ"], ["Inú mi dùn", "Word for word: “My inside is sweet”."], ["Ó ti rẹ̀ mí"], ["Ẹ má ṣèyọnu", "To a friend: Má ṣèyọnu."], ["Kò yé mi"], ["Ẹ tún un sọ"], ["Ẹ sọ̀rọ̀ díẹ̀díẹ̀"], ["Ẹ kú iṣẹ́", "Yoruba has an “Ẹ kú…” greeting for nearly every moment."]],
      school: [["ìwé"], ["ilé ìwé", "Word for word: “house of books”."], ["olùkọ́"], ["akẹ́kọ̀ọ́"], ["iṣẹ́", "Watch the tone: ìṣẹ́ is poverty."], ["Mò ń kọ́ Yorùbá"], ["Mo fẹ́ kàwé"], ["ìbéèrè"]],
    },
    proverbs: [["Iṣẹ́ ni oògùn ìṣẹ́", "Work is the medicine for poverty."], ["Sùúrù ni baba ìwà", "Patience is the father of good character."], ["Àgbájọ ọwọ́ la fi ń sọ̀yà", "It is with fingers held together that we beat the chest: there is strength in unity."], ["Ilé là ń wò kí á tó sọmọ lórúkọ", "We look at the home before we name the child."]],
  },
  ig: {
    name: "Igbo", hello: "Nnọọ! Aha m bụ Simrah. Kedu ka ị mere?", helloEn: "Welcome! My name is Simrah. How are you?", start: "Adị m mma, daalụ.", startEn: "I am fine, thank you.",
    tip: "The dotted vowels ị, ọ, ụ are lighter than i, o, u, and a word usually keeps to one family of vowels. “gb” and “kp” are said as one sound.",
    units: {
      greet: [["Ụtụtụ ọma", "Many people also say Ị bọọla chi?"], ["Ehihie ọma"], ["Mgbede ọma"], ["Kedu ka ị mere?", "Kedu? alone is a friendly “How are you?”"], ["Adị m mma"], ["Daalụ", "Imela is also “thank you”."], ["Ka ọ dị"], ["Nnọọ"]],
      meet: [["Kedu aha gị?"], ["Aha m bụ Amina"], ["Ebee ka i si?"], ["Esi m Naịjirịa"], ["Obi dị m ụtọ izute gị"], ["Ee"], ["Mba"], ["Biko"]],
      count: [["otu"], ["abụọ"], ["atọ"], ["anọ"], ["ise"], ["isii"], ["asaa"], ["asatọ"], ["itoolu"], ["iri"]],
      family: [["nna"], ["nne"], ["nwa"], ["di"], ["nwunye"], ["enyi", "The same letters with another tone mean elephant."], ["ezinụlọ"], ["ụlọ"]],
      food: [["mmiri"], ["nri"], ["osikapa"], ["ji", "Yam is the king of crops, with its own festival: Iri ji."], ["anụ"], ["Agụụ na-agụ m"], ["Achọrọ m iri nri"], ["Nri a dị ụtọ"]],
      market: [["Ego ole ka ọ bụ?"], ["Ọ dị oke ọnụ"], ["Biko, wedata ọnụ ahịa ya"], ["Achọrọ m ịzụ nke a"], ["ego"], ["ahịa"], ["Nye m abụọ"], ["Enweghị m ego"]],
      road: [["Ebee ka ahịa dị?"], ["aka nri", "Aka is hand: “the eating hand”."], ["aka ekpe"], ["Kwụsị ebe a"], ["Ana m aga n'ụlọ"], ["ụzọ"], ["ụgbọ ala", "Word for word: “vessel of the land”."], ["Bịa ebe a"]],
      time: [["taa"], ["echi"], ["ụnyaahụ"], ["ugbu a"], ["ụtụtụ"], ["abalị"], ["Kedu ihe na-akụ?"], ["Ka ọ dị echi"]],
      health: [["Ahụ adịghị m mma"], ["Isi na-awa m"], ["ụlọ ọgwụ", "Word for word: “house of medicine”."], ["ọgwụ"], ["dọkịta"], ["Nyere m aka", "Word for word: “Give me a hand”."], ["Ndo"], ["Ka ahụ gbasie gị ike"]],
      feel: [["A hụrụ m gị n'anya", "Word for word: “I see you in the eye”."], ["Obi dị m ụtọ", "Word for word: “My heart is sweet”."], ["Ike gwụrụ m"], ["Echegbula"], ["Aghọtaghị m"], ["Kwuo ya ọzọ"], ["Kwuo ya nwayọọ nwayọọ"], ["Daalụ ọrụ"]],
      school: [["akwụkwọ"], ["ụlọ akwụkwọ"], ["onye nkuzi"], ["nwa akwụkwọ", "Word for word: “child of the book”."], ["ọrụ"], ["Ana m amụ Igbo"], ["Achọrọ m ịgụ akwụkwọ"], ["ajụjụ"]],
    },
    proverbs: [["Onye wetara ọjị wetara ndụ", "Whoever brings kola nut brings life."], ["Igwe bụ ike", "There is strength in numbers."], ["Egbe bere, ugo bere", "Let the kite perch and let the eagle perch: live and let live."], ["Nwata kwọchaa aka, o soro okenye rie nri", "A child who washes their hands eats with elders."]],
  },
  pcm: {
    name: "Nigerian Pidgin", hello: "How far! Na me be Simrah. How you dey?", helloEn: "Hi! I am Simrah. How are you?", start: "I dey kampe, thank you o.", startEn: "I am very well, thank you.",
    tip: "“Dey” is the small engine of Pidgin: I dey come (I am coming), I dey house (I am at home). “Don” is finished: I don chop (I have eaten).",
    units: {
      greet: [["Hi, how are things?", "How far?"], ["How are you?", "How you dey?"], ["I am fine", "I dey fine"], ["I am very well", "I dey kampe"], ["What is happening?", "Wetin dey happen?"], ["Welcome (you have arrived)", "You don come"], ["See you later", "I go see you later"], ["No problem", "No wahala"]],
      meet: [["What is your name?", "Wetin be your name?"], ["My name is Amina", "My name na Amina"], ["Where are you from?", "Which side you from come?"], ["I am from Nigeria", "I be Naija person"], ["I am happy to meet you", "E sweet me say I meet you"], ["Please", "Abeg"], ["It is true", "Na true"], ["I don't know", "I no sabi"]],
      count: [["trouble", "wahala"], ["boss", "oga"], ["to know", "sabi"], ["angry", "vex"], ["quickly", "sharp sharp"], ["a gift", "dash", "Dash me = give me for free."], ["to chat", "gist"], ["friend", "padi"], ["nonsense", "yeye"], ["plenty", "plenti plenti"]],
      family: [["child", "pikin"], ["my husband", "my oga for house"], ["my wife", "my madam"], ["my close friend", "my guy"], ["our family", "our people"], ["old person", "old papa or old mama"], ["Where is your house?", "Where your house dey?"], ["I am at home", "I dey house"]],
      food: [["to eat", "chop"], ["I am hungry", "Hunger dey catch me"], ["I want to eat", "I wan chop"], ["I have eaten", "I don chop"], ["The food is delicious", "The food sweet die"], ["Give me water", "Give me water make I drink"], ["I am full", "Belle don full me"], ["Is there food?", "Food dey?"]],
      market: [["How much is it?", "How much be this?"], ["It is too expensive", "E too cost"], ["Please reduce the price", "Abeg, comot small money"], ["I want to buy this", "I wan buy this one"], ["I don't have money", "I no get money"], ["Give me two", "Give me two"], ["What is the last price?", "How much last?"], ["Add something extra", "Put jara", "Jara is the little extra a kind seller adds."]],
      road: [["Where is the market?", "Where market dey?"], ["I am going home", "I dey go house"], ["Stop here", "Stop for here"], ["Come here", "Come here jare"], ["There is traffic", "Go-slow dey"], ["motorbike taxi", "okada"], ["I am on the way", "I dey road"], ["Get down (from a bus)", "Come down"]],
      time: [["now, at once", "now now"], ["later", "small time"], ["tomorrow", "tomoro"], ["yesterday", "yestaday"], ["What time is it?", "Wetin be the time?"], ["Wait a little", "Wait small"], ["I have finished", "I don finish"], ["I am coming", "I dey come"]],
      health: [["I am not well", "Body no dey sweet me"], ["My head hurts", "My head dey pain me"], ["Help me", "Abeg help me"], ["Sorry (to comfort someone)", "Sorry o"], ["Get well soon", "You go well sharp sharp"], ["What is wrong?", "Wetin do you?"], ["I am better now", "Body don better"], ["Take your medicine", "Drink your medicine"]],
      feel: [["I love you", "I love you die"], ["I am happy", "Belle dey sweet me"], ["I am tired", "I don tire"], ["Don't worry", "No worry yourself"], ["I don't understand", "I no understand"], ["Say it again", "Talk am again"], ["Speak slowly", "Talk am small small"], ["Well done (to someone working)", "You do well"]],
      school: [["I am learning", "I dey learn"], ["I want to study", "I wan read my book"], ["teacher", "ticha"], ["I have a question", "I get question"], ["He is very clever", "E get sense well well"], ["I passed the exam", "I don pass the exam"], ["Work is hard", "Work no easy"], ["You can do it", "You fit do am"]],
    },
    proverbs: [["Small small na im dey full basket", "Little by little fills the basket."], ["No condition is permanent", "Hard times pass."], ["Monkey no fine but im mama like am", "Every child is beautiful to their mother."], ["Na clap dey enter dance", "Things start small, then grow."]],
    titles: { count: "Words you hear every day" },
  },
};
/** Every language with lessons: Nigerian first. `ai` ones are written by the AI, once, for everyone. */
export const COURSES = [
  ["ha", "Hausa", "Hausa"], ["yo", "Yoruba", "Yorùbá"], ["ig", "Igbo", "Igbo"], ["pcm", "Nigerian Pidgin", "Naijá"], ["ff", "Fulfulde", "Fulfulde"], ["kr", "Kanuri", "Kanuri"], ["tiv", "Tiv", "Tiv"], ["efi", "Efik", "Efik"], ["igl", "Igala", "Igala"],
  ["ar", "Arabic", "العربية"], ["fr", "French", "Français"], ["sw", "Swahili", "Kiswahili"], ["tw", "Twi", "Twi"], ["es", "Spanish", "Español"], ["pt", "Portuguese", "Português"], ["de", "German", "Deutsch"], ["zh", "Chinese", "中文"], ["tr", "Turkish", "Türkçe"], ["it", "Italian", "Italiano"], ["hi", "Hindi", "हिन्दी"], ["ja", "Japanese", "日本語"], ["ko", "Korean", "한국어"], ["ru", "Russian", "Русский"], ["ur", "Urdu", "اردو"], ["en", "English", "English"],
].map(([code, name, own], i) => ({ code, name, own, ng: i < 9, ai: !LANGS[code] }));

/** A unit's phrases as [{ e, t, n }], or null when the language isn't built in. */
export function unitItems(lang, id) {
  const L = LANGS[lang], u = UNITS.find((x) => x.id === id), list = L?.units[id];
  if (!u || !list) return null;
  return lang === "pcm" ? list.map(([e, t, n = ""]) => ({ e, t, n })) : list.map(([t, n = ""], i) => ({ e: u.en[i], t, n }));
}
export const unitTitle = (lang, u) => LANGS[lang]?.titles?.[u.id] || u.title;

/** Letters without tones, dots or hooks, for comparing what was said or typed. */
export const plain = (s) => String(s || "").toLowerCase().replace(/[ɓɗƙƴŋ]/g, (c) => ({ ɓ: "b", ɗ: "d", ƙ: "k", ƴ: "y", ŋ: "n" }[c])).normalize("NFD").replace(/\p{M}/gu, "").replace(/\([^)]*\)/g, " ").replace(/['’‘]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** How alike two lines are, 0 to 1 (edit distance on the plain letters). */
export function alike(a, b) {
  const x = plain(a).replace(/ /g, ""), y = plain(b).replace(/ /g, ""); if (!x || !y) return 0;
  let row = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) { const next = [i]; for (let j = 1; j <= y.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)); row = next; }
  return 1 - row[y.length] / Math.max(x.length, y.length);
}

let book = null;
/** A phrase the lessons already know, translated at once on the phone: { t, n, from } or null. */
export function instant(text, to, from = "") {
  if (!book) { book = new Map(); for (const lang of Object.keys(LANGS)) for (const u of UNITS) for (const { e, t, n } of unitItems(lang, u.id)) { const a = `en>${lang}|${plain(e)}`, b = `${lang}>en|${plain(t)}`; if (!book.has(a)) book.set(a, { t, n, from: "en" }); if (!book.has(b)) book.set(b, { t: e, n: "", from: lang }); } }
  const p = plain(text); if (!p) return null;
  if (to !== "en") return !from || from === "en" ? book.get(`en>${to}|${p}`) || null : null;
  for (const l of from ? [from] : Object.keys(LANGS)) { const r = book.get(`${l}>en|${p}`); if (r) return r; }
  return null;
}
