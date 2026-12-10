// Emergency wording shared by the server and the browser, so urgent advice shows even offline or when the AI is down.
const EMERGENCY = [
  [/\b(chest (pain|pressure|tightness)|pain (in|across) (my |the )?chest|heart attack)\b/i, "chest pain or pressure"],
  [/\b(can'?t|cannot|struggl\w* to|hard to|difficult\w* to|trouble|short(ness)? of) breath\w*|\bgasping\b|\bchoking\b/i, "difficulty breathing or choking"],
  [/\b(stroke|face (is )?drooping|slurred speech|sudden (weakness|numbness)|can'?t (move|lift) (my |an? )?(arm|leg))\b/i, "possible stroke signs"],
  [/\b(unconscious|unresponsive|won'?t wake|not (waking|breathing)|passed out and)\b/i, "unconscious or not breathing"],
  [/\b(seizure|convulsion|fitting|fits)\b/i, "seizure"],
  [/\b(severe|heavy|uncontrolled|won'?t stop|profuse)\w* bleeding|\bbleeding (heavily|a lot|won'?t stop)|vomit\w* blood|cough\w* (up )?blood|blood in (my )?(stool|vomit)\b/i, "heavy or uncontrolled bleeding"],
  [/\b(overdos\w+|took too many (pills|tablets)|swallowed (poison|kerosene|bleach|pesticide|sniper|insecticide)|poison\w*)\b/i, "overdose or poisoning"],
  [/\b(anaphyla\w+|throat (is )?(closing|swelling)|swollen (tongue|lips|face) after)\b/i, "severe allergic reaction"],
  [/\b(snake ?bite|bitten by (a )?snake)\b/i, "snakebite"],
  [/\b(pregnan\w*|\d+ weeks)\b[\s\S]{0,80}\b(bleeding|severe (pain|headache)|fits|no movement|water broke)\b/i, "pregnancy warning signs"],
  [/\b(baby|infant|newborn|\d+ ?(day|week)s? old)\b[\s\S]{0,80}\b(fever|hot|not feeding|limp|blue|fast breathing|convuls\w+)\b/i, "a sick baby"],
  [/\b(suicid\w+|kill (my|him|her)self|want to die|end (my|it all)|self[- ]harm|hurt myself)\b/i, "thoughts of self-harm"],
];
const EM_ADVICE = {
  default: ["Call 112 (Nigeria's emergency number) or your local emergency number now, or go to the nearest hospital emergency room.", "If you are alone, ask someone nearby to help and to stay with the person.", "Do not wait for an online answer. Do not drive yourself if you feel faint or unwell.", "Tell the responders what happened, when it started, any medicines taken, and allergies."],
  "thoughts of self-harm": ["You deserve support right now. Please tell someone near you, a family member, friend, teacher or neighbour, that you need them to stay with you.", "Call 112 or go to the nearest hospital emergency room if you feel you might act on these thoughts.", "Put away anything you could use to hurt yourself and move to a place with other people.", "You are not a burden, and these feelings can change with help. A doctor or counsellor can help you."],
};
export function emergencyReasons(text) { const t = String(text || ""); return [...new Set(EMERGENCY.filter(([re]) => re.test(t)).map(([, why]) => why))]; }
export const emergencyAdvice = (reasons) => (reasons.includes("thoughts of self-harm") ? EM_ADVICE["thoughts of self-harm"] : EM_ADVICE.default);

