// v2.89 One way to read a phone number, shared by sign-up, the profile, the database and contact matching:
// the number in international form (+2348031234567), or "" when it isn't a usable number.
// `homeCc` (digits, e.g. "234") lets a number typed the local way (0803…) be read for that country.
export const CALLING_CODES = ["1", "7", "20", "27", "30", "31", "32", "33", "34", "36", "39", "40", "41", "43", "44", "45", "46", "47", "48", "49", "51", "52", "53", "54", "55", "56", "57", "58", "60", "61", "62", "63", "64", "65", "66", "81", "82", "84", "86", "90", "91", "92", "93", "94", "95", "98", "211", "212", "213", "216", "218", "220", "221", "222", "223", "224", "225", "226", "227", "228", "229", "230", "231", "232", "233", "234", "235", "236", "237", "238", "239", "240", "241", "242", "243", "244", "245", "248", "249", "250", "251", "252", "253", "254", "255", "256", "257", "258", "260", "261", "262", "263", "264", "265", "266", "267", "268", "269", "351", "352", "353", "354", "355", "356", "357", "358", "359", "370", "371", "372", "373", "374", "375", "376", "377", "378", "380", "381", "385", "386", "387", "389", "420", "421", "423", "500", "501", "502", "503", "504", "505", "506", "507", "509", "591", "592", "593", "595", "597", "598", "673", "674", "675", "676", "679", "852", "853", "855", "856", "880", "886", "960", "961", "962", "963", "964", "965", "966", "967", "968", "970", "971", "972", "973", "974", "975", "976", "977", "992", "993", "994", "995", "996", "998"];
const CODES = new Set(CALLING_CODES);
/** The country calling code (digits) at the front of an international number, or "". */
export function callingCodeOf(e164) {
  const d = String(e164 || "").replace(/\D/g, "");
  for (const n of [3, 2, 1]) if (CODES.has(d.slice(0, n))) return d.slice(0, n);
  return "";
}
export function normalizePhone(v, homeCc = "234") {
  let d = String(v ?? "").trim().replace(/[\s().-]/g, "");
  if (!d) return "";
  if (d.startsWith("00")) d = "+" + d.slice(2);
  const cc = String(homeCc || "").replace(/\D/g, "");
  if (cc === "234" || !cc) {
    if (/^0\d{10}$/.test(d)) d = "+234" + d.slice(1);
    else if (/^234\d{10}$/.test(d)) d = "+" + d;
  } else if (/^0\d{6,12}$/.test(d)) d = "+" + cc + d.slice(1);
  return /^\+[1-9]\d{7,14}$/.test(d) ? d : "";
}
