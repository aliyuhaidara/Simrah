// v2.64 Simrah's saved facts: checked answers to the questions people ask most, kept on the phone. Pocket Simrah (a
// 135M–360M model) invents names and dates ("The first Nigerian president was Obasanjo, 1979 to 1993"), so fact
// questions never go to it: they are answered from here, or wait for the AI. Pure (tested in node).

const HEADS = [
  // [name, title, from, to, note]
  ["Nnamdi Azikiwe", "Governor-General", 1960, 1963, "the first Nigerian to hold the post"],
  ["Nnamdi Azikiwe", "President (ceremonial)", 1963, 1966, "Nigeria's first President, when it became a republic on 1 October 1963"],
  ["Abubakar Tafawa Balewa", "Prime Minister", 1960, 1966, "Nigeria's first and only Prime Minister, head of government at independence"],
  ["Johnson Aguiyi-Ironsi", "Military Head of State", 1966, 1966, "January to July 1966"],
  ["Yakubu Gowon", "Military Head of State", 1966, 1975, ""],
  ["Murtala Mohammed", "Military Head of State", 1975, 1976, ""],
  ["Olusegun Obasanjo", "Military Head of State", 1976, 1979, "handed power to an elected government in 1979"],
  ["Shehu Shagari", "President", 1979, 1983, "Nigeria's first executive (elected, full-power) President"],
  ["Muhammadu Buhari", "Military Head of State", 1983, 1985, ""],
  ["Ibrahim Babangida", "Military President", 1985, 1993, ""],
  ["Ernest Shonekan", "Head of the Interim National Government", 1993, 1993, "August to November 1993"],
  ["Sani Abacha", "Military Head of State", 1993, 1998, ""],
  ["Abdulsalami Abubakar", "Military Head of State", 1998, 1999, "handed power to an elected government in 1999"],
  ["Olusegun Obasanjo", "President", 1999, 2007, "elected; also military Head of State from 1976 to 1979"],
  ["Umaru Musa Yar'Adua", "President", 2007, 2010, "died in office in May 2010"],
  ["Goodluck Jonathan", "President", 2010, 2015, ""],
  ["Muhammadu Buhari", "President", 2015, 2023, "elected; also military Head of State from 1983 to 1985"],
  ["Bola Ahmed Tinubu", "President", 2023, null, "sworn in on 29 May 2023"],
];
export const NG_STATES = [["Abia", "Umuahia"], ["Adamawa", "Yola"], ["Akwa Ibom", "Uyo"], ["Anambra", "Awka"], ["Bauchi", "Bauchi"], ["Bayelsa", "Yenagoa"], ["Benue", "Makurdi"], ["Borno", "Maiduguri"], ["Cross River", "Calabar"], ["Delta", "Asaba"], ["Ebonyi", "Abakaliki"], ["Edo", "Benin City"], ["Ekiti", "Ado-Ekiti"], ["Enugu", "Enugu"], ["Gombe", "Gombe"], ["Imo", "Owerri"], ["Jigawa", "Dutse"], ["Kaduna", "Kaduna"], ["Kano", "Kano"], ["Katsina", "Katsina"], ["Kebbi", "Birnin Kebbi"], ["Kogi", "Lokoja"], ["Kwara", "Ilorin"], ["Lagos", "Ikeja"], ["Nasarawa", "Lafia"], ["Niger", "Minna"], ["Ogun", "Abeokuta"], ["Ondo", "Akure"], ["Osun", "Osogbo"], ["Oyo", "Ibadan"], ["Plateau", "Jos"], ["Rivers", "Port Harcourt"], ["Sokoto", "Sokoto"], ["Taraba", "Jalingo"], ["Yobe", "Damaturu"], ["Zamfara", "Gusau"]];
const US_STATES = "Alabama, Alaska, Arizona, Arkansas, California, Colorado, Connecticut, Delaware, Florida, Georgia, Hawaii, Idaho, Illinois, Indiana, Iowa, Kansas, Kentucky, Louisiana, Maine, Maryland, Massachusetts, Michigan, Minnesota, Mississippi, Missouri, Montana, Nebraska, Nevada, New Hampshire, New Jersey, New Mexico, New York, North Carolina, North Dakota, Ohio, Oklahoma, Oregon, Pennsylvania, Rhode Island, South Carolina, South Dakota, Tennessee, Texas, Utah, Vermont, Virginia, Washington, West Virginia, Wisconsin, Wyoming".split(", ");
// mean distance from the Sun, and the range of distance from Earth (million km)
const PLANETS = { mercury: [57.9, 77, 222], venus: [108.2, 38, 261], earth: [149.6, 0, 0], mars: [227.9, 54.6, 401], jupiter: [778.5, 588, 968], saturn: [1432, 1200, 1660], uranus: [2867, 2580, 3150], neptune: [4515, 4300, 4700] };
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const yrs = (a, b) => (b == null ? `since ${a}` : a === b ? `${a}` : `${a}–${b}`);
const norm = (t) => String(t || "").toLowerCase().replace(/[’']/g, "'").replace(/[?!.]+$/g, "").replace(/\s+/g, " ").trim();
const ngWord = /\b(nigeria|nigerian|naija)\b/;

/** A checked answer to a common fact question, or null. → { md, kind: "facts" } */
export function localFact(text) {
  const t = norm(text);
  if (!t || t.length > 160) return null;
  const done = (md) => ({ md, kind: "facts" });

  // Nigeria's leaders
  if (ngWord.test(t) && /\b(first|1st)\b.*\b(president|head of state|leader)\b|\b(president|head of state)\b.*\bfirst\b/.test(t)) {
    return done("**Nnamdi Azikiwe** was Nigeria's first President (1963–1966), a ceremonial post when Nigeria became a republic. He had been Governor-General from 1960.\n\n- First head of government (Prime Minister): **Abubakar Tafawa Balewa** (1960–1966).\n- First executive, elected President with full powers: **Shehu Shagari** (1979–1983).");
  }
  if (ngWord.test(t) && /\b(first|1st)\b.*\bprime minister\b/.test(t)) return done("**Abubakar Tafawa Balewa** was Nigeria's first (and only) Prime Minister, from independence in 1960 until January 1966.");
  if (ngWord.test(t) && /\b(current|present|who is the|now)\b.*\bpresident\b|\bpresident of nigeria\b/.test(t) && !/\b(first|list|all|past|former)\b/.test(t)) {
    return done("**Bola Ahmed Tinubu** has been President of Nigeria since 29 May 2023. (From Simrah's saved facts; ask the AI if you need the latest.)");
  }
  if (ngWord.test(t) && /\b(list|all|past|former|every|names? of)\b.*\b(presidents?|heads? of state|leaders|rulers)\b/.test(t)) {
    return done(`Nigeria's heads of state since independence:\n\n${HEADS.filter((x) => !/Prime Minister|Governor/.test(x[1])).map((x) => `- **${x[0]}**, ${x[1]}, ${yrs(x[2], x[3])}`).join("\n")}\n\nAbubakar Tafawa Balewa was Prime Minister (head of government) from 1960 to 1966.`);
  }
  const person = /^(who (is|was)|what about|tell me about|about)\s+(.+)$/.exec(t)?.[3]?.replace(/^(mr|dr|president|general|chief|alhaji)\.?\s+/, "");
  if (person && person.length >= 4) {
    const rows = HEADS.filter((x) => x[0].toLowerCase().split(/\s+/).some((w) => w.length > 3 && person.split(/\s+/).includes(w.replace(/'.*/, ""))) && (person.split(/\s+/).length === 1 ? true : x[0].toLowerCase().includes(person.split(/\s+/).slice(-1)[0])));
    const names = [...new Set(rows.map((x) => x[0]))];
    if (names.length === 1) return done(`**${names[0]}** (Nigeria):\n\n${rows.map((x) => `- ${x[1]}, ${yrs(x[2], x[3])}${x[4] ? `: ${x[4]}` : ""}`).join("\n")}`);
  }

  // Nigeria's states
  if (ngWord.test(t) && /\bhow many states\b/.test(t)) return done("Nigeria has **36 states** and the **Federal Capital Territory (Abuja)**.");
  if (/\b(name|list|mention|what are)\b.*\b(all )?(the )?(36 )?states\b/.test(t) && (ngWord.test(t) || /\b36 states\b/.test(t)) ) {
    return done(`Nigeria's 36 states and their capitals:\n\n${NG_STATES.map(([s, c], i) => `${i + 1}. ${s}: ${c}`).join("\n")}\n\nPlus the Federal Capital Territory, Abuja.`);
  }
  if (/\bcapital of nigeria\b|\bnigeria'?s capital\b/.test(t)) return done("**Abuja** is Nigeria's capital (since 12 December 1991; before that it was Lagos).");
  const capQ = /\bcapital (city )?of ([a-z -]+?)( state)?$/.exec(t) || /^(what is )?([a-z -]+?) state'?s? capital$/.exec(t);
  if (capQ) { const s = NG_STATES.find(([n]) => n.toLowerCase() === capQ[2].trim()); if (s) return done(`The capital of ${s[0]} State is **${s[1]}**.`); }
  if (ngWord.test(t) && /\bindependence\b/.test(t) && /\bwhen|date|year|day\b/.test(t)) return done("Nigeria became independent from Britain on **1 October 1960**, and a republic on 1 October 1963.");

  // the United States
  const us = /\b(america|american|usa|u\.s\.a?|united states|us)\b/.test(t);
  if (us && /\bhow many states\b/.test(t)) return done("The United States has **50 states** (plus Washington, D.C., which is not a state).");
  if (us && /\b(name|list|mention|what are)\b.*\bstates\b/.test(t)) return done(`The 50 states of the United States:\n\n${US_STATES.map((s, i) => `${i + 1}. ${s}`).join("\n")}`);

  // the planets
  const pls = Object.keys(PLANETS).filter((p) => new RegExp(`\\b${p}\\b`).test(t)), pl = pls.find((p) => p !== "earth") || pls[0];
  if (pl && /\b(far|distance|how far|away)\b/.test(t)) {
    const [sun, lo, hi] = PLANETS[pl];
    if (pl === "earth") return done("Earth is about **149.6 million km** from the Sun on average (one astronomical unit).");
    const fromSun = /\bsun\b/.test(t) && !/\bearth\b/.test(t);
    return done(fromSun ? `${cap(pl)} is about **${sun.toLocaleString("en")} million km** from the Sun on average.` : `${cap(pl)} is between about **${lo.toLocaleString("en")} and ${hi.toLocaleString("en")} million km** from Earth: the distance changes as both planets go round the Sun. On average it is about ${sun.toLocaleString("en")} million km from the Sun.`);
  }
  if (/\bhow far\b.*\bmoon\b|\bmoon\b.*\b(distance|far)\b/.test(t)) return done("The Moon is about **384,400 km** from Earth on average.");
  if (/\bhow many planets\b/.test(t)) return done("There are **8 planets** in our solar system: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune.");
  return null;
}

/** A question that needs real facts (names, dates, numbers, places). The small phone model must not guess these. */
export function needsFacts(text) {
  const t = norm(text);
  if (!t) return false;
  if (/^(hi|hello|hey|salam|assalamu|good (morning|afternoon|evening|night)|thanks?|thank you|ok|okay)\b/.test(t) && t.length < 40) return false;
  if (/^(rewrite|rephrase|paraphrase|simplify|shorten|correct|fix|summari[sz]e|make (it|this))\b/.test(t)) return false;
  return /^(who|when|where|which|whose|what about)\b|\blist of\b|\bwhat (year|date|day|time)\b|\bhow (many|much|far|old|long|tall|big|high|deep)\b|\b(name|list|mention) (all|the|some|every)\b|\b(tell me about|facts? about|history of|capital|president|governor|prime minister|minister|king|emir|population|founded|invented|discovered|born|died|distance|currency|exchange rate|price|cost|score|winner|won|champion|located|largest|smallest|biggest|tallest|longest|richest|first|last)\b/.test(t);
}
