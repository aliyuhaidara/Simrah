// v3.4 Which questions may be remembered. Only general ones: nothing about the person asking, nobody's name, number or
// address, and nothing whose answer changes with time. The phone checks before sending, and the server checks again. Pure.
import { inDanger } from "../care.js";
const MINE = /\b(i|i'm|im|i've|i'd|i'll|me|my|mine|myself|we|our|ours|us|he|she|him|her|his|hers|remember|you said|earlier|above|attached|this (?:file|photo|picture|pdf|document|message|letter)|password|pin|otp|bvn|nin|account number|secret|private|nake|mini|matata|mijina|yarona|je|mon|mes|moi)\b/i;
const TIMELY = /\b(today|tonight|now|latest|current|currently|recent|recently|this (?:week|month|year|morning|evening)|yesterday|tomorrow|news|weather|score|scores|who won|exchange rate|dollar rate|price of|20[2-9]\d)\b/i;
const EXACT = /\S+@\S+\.\S+|https?:\/\/|\b\+?\d[\d\s-]{8,}\d\b/;
export function general(q) {
  const t = String(q || "").trim(); if (t.length < 6 || t.length > 300 || t.split(/\s+/).length > 45 || EXACT.test(t) || inDanger(t)) return false;
  if (/^(?:is|was|did|does|has|are)\s+\p{Lu}[\p{L}'-]+\s+\p{Lu}[\p{L}'-]+\s/u.test(t.replace(/^./, (c) => c.toLowerCase()))) return false; // about a named person
  return !MINE.test(t.replace(/\b(?:how (?:do|can|should|would|to) (?:i|we|you)|can i|should i|what (?:do|can|should) i|tell me|give me|show me|teach me|help me|let me know|explain to me|mi ni|ni mi)\b/gi, " ")) && !TIMELY.test(t);
}
