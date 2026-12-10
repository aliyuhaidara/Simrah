import { h } from "./ui.js";

// Nigeria is the default; select another country when a learner is registering from abroad.
const COUNTRIES = [
  ["NG", "Nigeria", "234"], ["GH", "Ghana", "233"], ["KE", "Kenya", "254"], ["ZA", "South Africa", "27"],
  ["GB", "United Kingdom", "44"], ["US", "United States", "1"], ["CA", "Canada", "1"], ["AE", "United Arab Emirates", "971"],
  ["IN", "India", "91"], ["EG", "Egypt", "20"], ["CM", "Cameroon", "237"], ["SN", "Senegal", "221"],
  ["TZ", "Tanzania", "255"], ["UG", "Uganda", "256"], ["RW", "Rwanda", "250"], ["ET", "Ethiopia", "251"],
  ["MA", "Morocco", "212"], ["FR", "France", "33"], ["DE", "Germany", "49"], ["AU", "Australia", "61"],
  ["NL", "Netherlands", "31"], ["IE", "Ireland", "353"], ["PK", "Pakistan", "92"], ["SA", "Saudi Arabia", "966"],
  ["OTHER", "Other country · enter full international number", ""],
];

const digits = (s) => String(s || "").replace(/\D/g, "");

/** A country-aware phone field that stores international E.164, including Nigeria's +234 by default. */
export function phoneInput(value = "", { name = "", required = false } = {}) {
  let selected = COUNTRIES[0];
  const source = String(value || "").trim();
  const raw = digits(source.startsWith("00") ? source.slice(2) : source);
  let national = raw;
  if (source.startsWith("+") || source.startsWith("00")) {
    const candidate = [...COUNTRIES].filter((c) => c[2]).sort((a, b) => b[2].length - a[2].length).find((c) => raw.startsWith(c[2]));
    if (candidate) { selected = candidate; national = raw.slice(candidate[2].length); }
    else { selected = COUNTRIES.find((c) => c[0] === "OTHER"); national = source.startsWith("00") ? `+${raw}` : source; }
  }

  const country = h("select", { class: "input phone-country", "aria-label": "Country code", autocomplete: "tel-country-code" },
    ...COUNTRIES.map((c) => h("option", { value: c[0], selected: c === selected }, c[2] ? `${c[1]} +${c[2]}` : c[1])));
  const number = h("input", { class: "input phone-number", type: "tel", inputmode: "tel", autocomplete: "tel-national", placeholder: selected[0] === "NG" ? "803 123 4567" : selected[0] === "OTHER" ? "+ country code and number" : "Phone number", maxlength: 22, required, "aria-label": "Phone number" });
  number.value = national;
  const hidden = name ? h("input", { type: "hidden", name, value: "" }) : null;
  const el = h("div", { class: "phone-control" }, country, number, hidden);

  const choose = () => { selected = COUNTRIES.find((c) => c[0] === country.value) || COUNTRIES[0]; };
  const setPlaceholder = () => { number.placeholder = selected[0] === "NG" ? "803 123 4567" : selected[0] === "OTHER" ? "+ country code and number" : "Phone number"; };
  const normalize = () => {
    let n = digits(number.value);
    if (!n) return "";
    // Pasting a complete international number updates the selector and strips its country code.
    if (/^\s*(?:\+|00)/.test(number.value)) {
      const sourceDigits = digits(number.value.replace(/^\s*00/, ""));
      const match = [...COUNTRIES].filter((c) => c[2]).sort((a, b) => b[2].length - a[2].length).find((c) => sourceDigits.startsWith(c[2]));
      if (match) {
        selected = match;
        country.value = match[0];
        setPlaceholder();
        n = sourceDigits.slice(match[2].length);
      } else {
        selected = COUNTRIES.find((c) => c[0] === "OTHER");
        country.value = selected[0];
        setPlaceholder();
        return `+${sourceDigits}`;
      }
    } else {
      if (selected[0] === "OTHER") return "";
      const dial = selected[2];
      if (n.startsWith(dial) && n.length > dial.length + 6) n = n.slice(dial.length);
      // National trunk zero is not part of the international number.
      if (n.startsWith("0") && n.length > 7) n = n.slice(1);
    }
    return n ? `+${selected[2]}${n}` : "";
  };
  const sync = () => { if (hidden) hidden.value = normalize(); };
  country.addEventListener("change", () => { choose(); setPlaceholder(); sync(); });
  number.addEventListener("input", sync);
  sync();
  return { el, input: number, country, focus: () => number.focus(), sync, get value() { return normalize(); } };
}
