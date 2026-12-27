// v3.4 Simrah's own replies in Reset & Rise, with no AI: from the guides, the drug reference and the craving tools that were
// written and checked for this space. Never a dose, never a plan for cutting down. Shared by the phone (offline) and the
// server (when the AI is off, over its budget, or doesn't answer). Pure.
import { COPING, GUIDES } from "./guides.js";
import { DRUGS, RISK } from "./drugs.js";
import { careText, inDanger, isCrisis, stayText } from "../care.js";

const flat = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ɗ/gi, "d").replace(/ƙ/gi, "k").replace(/ɓ/gi, "b").replace(/[’‘`]/g, "'").toLowerCase().replace(/\s+/g, " ");
const part = (id, lang, n, from = 0) => { const g = GUIDES.find((x) => x.id === id), l = (lang === "ha" && g.body.ha) || g.body.en; return l.slice(from, from + n).map(([t, d]) => `${t.replace(/^\d+\.\s*/, "")}\n${d}`).join("\n\n"); };
const drugIn = (t) => { let best = null; for (const d of DRUGS) for (const w of [d.name.replace(/ \(.*$/, ""), d.id, ...d.street]) { const x = flat(w); if (x.length >= 4 && new RegExp(`(?<![a-z])${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z])`).test(t) && x.length > (best?.n || 0)) best = { d, n: x.length }; } return best?.d || null; };

const TEXT = {
  en: {
    dose: "I can't help with amounts, mixing, where to get it, or cutting down by yourself. Only a doctor who sees you can decide that safely. The NDLEA helpline is free, private and open 24 hours: 0800 1020 3040.\n\nIf what you want is to stop or to get through a craving, tell me that and I'll stay on it with you.",
    family: "Telling them is hard, and it usually gets lighter once it is said.\n\nPick one person first, the calmest one, and a quiet time when you are sober.\n\nYou can say: \"I need to tell you something and I need you to listen first. I have been using, I want to stop, and I need your help.\" Then ask for one clear thing: to go with you to a doctor, to keep your money for a while, or to stay with you on bad evenings.\n\nThey may be angry or frightened at first. That is not the end of the talk. Who is the person you would tell first?",
    friends: "That is one of the hardest parts, because the place and the people start the craving before you even decide.\n\nFor the first weeks, stay away from the places where they use. You don't owe a speech: \"I'm not taking anything these days, doctor's advice\" is enough. Have a reason ready to leave, and a person to call when you do. Fill that same hour with something else: football, a walk, work, prayer, a relative's house.\n\nThe ones who care about you will still be there when they are sober. Which time of day is hardest?",
    hello: "I'm here with you. Tell me what is happening now: is it a craving, something that happened, or a question about stopping?",
    craving: "It will pass. A craving rises, peaks and goes, usually within 15 to 30 minutes. Do these with me now:",
    more: "Open Craving now for the timer and your own reasons. Where are you at this moment?",
    slip: "Which part feels heaviest right now?",
    stop: "You have taken the hardest step by saying it.",
    unsure: "I'm listening. I'm answering from my own guides just now, so tell me in a few words what you need: a craving, stopping safely, using again, telling your family, or finding treatment.\n\nIf you want to talk to a person, the NDLEA helpline is free and private, 24 hours: 0800 1020 3040.",
    doctor: "See a doctor or call NDLEA free on 0800 1020 3040 before you stop. What do you use, and how often?",
    thanks: "I'm glad it helped. One day at a time. Write to me any time, day or night.",
  },
  ha: {
    dose: "Ba zan iya taimakawa da adadi, haɗawa, inda ake samu, ko ragewa kai kaɗai ba. Sai likita da ya gan ka zai iya yanke wannan lafiya. Layin NDLEA kyauta ne, a asirce, awa 24: 0800 1020 3040.\n\nIdan so kake ka daina ko ka shawo kan sha'awa, gaya mini, zan zauna tare da kai.",
    family: "Gaya musu yana da wahala, amma yakan yi sauƙi da zarar an faɗa.\n\nKa fara da mutum ɗaya, wanda ya fi natsuwa, a lokacin da ba ka sha komai ba.\n\nKana iya cewa: \"Ina so in gaya maka wani abu, don Allah ka fara saurare ni. Ina shan wani abu, ina so in daina, kuma ina buƙatar taimakonka.\" Sannan ka nemi abu ɗaya: ya raka ka wurin likita, ko ya zauna tare da kai.\n\nWa za ka fara gaya wa?",
    friends: "Wannan yana daga cikin abubuwa mafi wahala, domin wuri da mutane suna tayar da sha'awa.\n\nA makonnin farko, ka nisanci wuraren da suke sha. Ka ce kawai: \"Likita ya hana ni.\" Ka shirya abin da zai cike wannan lokaci: ƙwallo, tafiya, aiki, addu'a, ko gidan ɗan'uwa.\n\nWane lokaci na rana ya fi wahala?",
    hello: "Ina nan tare da kai. Me ke faruwa yanzu: sha'awa ce, wani abu ya faru, ko tambaya ce game da dainawa?",
    craving: "Za ta wuce. Sha'awa tana tashi, ta kai kololuwa, sannan ta wuce, yawanci cikin minti 15 zuwa 30. Mu yi waɗannan yanzu:",
    more: "Buɗe Sha'awa yanzu don agogo da dalilanka. Ina kake a wannan lokaci?",
    slip: "Me ya fi damunka yanzu?",
    stop: "Faɗar haka shi ne mataki mafi wahala, kuma ka ɗauka.",
    unsure: "Ina saurare. Yanzu ina amsawa daga jagororina, don haka gaya mini a taƙaice: sha'awa, dainawa lafiya, sake sha, gaya wa iyali, ko neman magani.\n\nIdan kana son magana da mutum, layin NDLEA kyauta ne, awa 24: 0800 1020 3040.",
    doctor: "Ka ga likita ko ka kira NDLEA kyauta a 0800 1020 3040 kafin ka daina. Me kake sha, kuma sau nawa?",
    thanks: "Na ji daɗi da ya taimaka. Rana ɗaya bayan ɗaya. Ka rubuto mini a kowane lokaci.",
  },
};
/** { answer, crisis }. `lang` en or ha is used as it is; every other language is answered in English, with the crisis words in the person's own language where we have them. */
export function ownReply(question, lang = "en") {
  const L = lang === "ha" ? "ha" : "en", W = TEXT[L], t = flat(question), crisis = isCrisis(question);
  // the page shows the help card in English or Hausa with every crisis reply; in another language the words themselves are needed too
  if (crisis) return { crisis, answer: ["en", "ha"].includes(lang || "en") ? stayText(lang || "en") : careText(inDanger(question) || (/overdos|too (?:much|many)|breath|wake|unconscious|fitting|seizure|convuls/.test(t) ? "body" : "self"), lang) };
  const d = drugIn(t), say = (answer) => ({ crisis: false, answer });
  if (/\b(?:how (?:much|many)|dos(?:e|age)|mix(?:ing)?|taper|reduce (?:it|the|my)|cut(?:ting)? down|where (?:can|do) i (?:get|buy)|who sells|nawa zan sha|ina zan samu)\b/.test(t)) return say(W.dose);
  if (/\bcrav|\burges?\b|sha'?awa|\btempt|feel like (?:using|smoking|drinking|taking)|want to (?:use|smoke|drink|take (?:it|some))|body (?:dey|is) (?:hungry|ask)|need a fix/.test(t)) return say(`${W.craving}\n\n${COPING.filter((c) => ["delay", "breathe", "move"].includes(c.id)).map((c, i) => `${i + 1}. ${c[L].t}: ${c[L].d}`).join("\n\n")}\n\n${W.more}`);
  if (/\bused again|\brelaps|\bslipp?ed|\bsmoked again|\bdrank again|\btook (?:it )?again|fell back|went back|sake sha|na koma|i don take am again/.test(t)) return say(`${part("relapse", L, 3)}\n\n${W.slip}`);
  if (/\b(?:tell|telling|gaya)\b.*\b(?:famil\w+|parents?|mother|mum|father|dad|wife|husband|brother|sister|iyali\w*|mahaif\w+|mata|miji)/.test(t)) return say(W.family);
  if (/\b(?:my )?(?:son|daughter|brother|sister|husband|wife|child|friend) (?:is |has been |dey )?(?:us(?:es|ing)|smok(?:es|ing)|drink(?:s|ing)|tak(?:es|ing)|addicted)/.test(t)) return say(part("family", L, 3));
  if (/\bfriends?\b|\babokai/.test(t)) return say(W.friends);
  if (/\brehab|\btreatment|\bhospital|\bdoctor|\bcounsell?or|\bcentre|\bclinic|\bmagani|\basibiti|\blikita/.test(t) && !d) return say(part("treatment", L, 2));
  if (/\bwithdraw|\bwhat happens (?:when|if)|\bif i stop|\bafter (?:i )?stop|\bdangerous to stop|\bshak(?:ing|es)|me ke faruwa|idan (?:aka|na) daina/.test(t) || d && /\b(?:stop|quit|leave|daina)/.test(t)) {
    if (d) { const r = RISK[d.withdrawal.risk]; return say(L === "ha" ? `${d.name}\n${d.ha}\n\n${r.haLine}\n\n${W.doctor}` : `${d.name}: ${r.label.toLowerCase()}\n\n${d.withdrawal.text}\n\n${W.doctor}`); }
    return say(`${part("withdrawal", L, 2)}\n\n${W.doctor}`);
  }
  if (/\b(?:stop|quit|leave|start|daina)\b/.test(t)) return say(`${W.stop}\n\n${part("start", L, 3, 1)}`);
  if (d) return say(L === "ha" ? `${d.name}\n${d.ha}` : `${d.name}\n${d.what}\n\nWhat it does to the body over time: ${d.harms.join("; ")}.\n\n${RISK[d.withdrawal.risk].line}`);
  if (/^(?:thanks?|thank you|na gode|nagode|god bless)/.test(t)) return say(W.thanks);
  if (/^(?:hi|hello|hey|good (?:morning|afternoon|evening)|salam|assalamu|sannu|ina kwana|how far)\b/.test(t)) return say(W.hello);
  return say(W.unsure);
}
