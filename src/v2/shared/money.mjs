export const MAX_KOBO = 9_000_000_000_000;
export function kobo(value, { signed = false, positive = false } = {}) {
  if (!Number.isSafeInteger(value) || Math.abs(value) > MAX_KOBO || (!signed && value < 0) || (positive && value <= 0))
    throw new TypeError("Use an integer amount in kobo within the supported range.");
  return value;
}
// Decimal parsing never passes through floating-point Naira arithmetic.
export function parseNaira(value) {
  const text = String(value).trim().replace(/^(?:₦|NGN)\s*/i, "");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(text)) throw new TypeError("Enter a Naira amount with at most two decimal places.");
  const [whole, fraction = ""] = text.replaceAll(",", "").split(".");
  const amount = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  if (amount > BigInt(MAX_KOBO)) throw new TypeError("Amount exceeds the supported range.");
  return Number(amount);
}
export function totalLines(lines) {
  if (!Array.isArray(lines) || !lines.length || lines.length > 100) throw new TypeError("Provide 1–100 line items.");
  let total = 0n;
  const clean = lines.map(line => {
    const description = String(line.description || "").trim();
    if (!description || description.length > 240 || !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 1_000_000) throw new TypeError("Invalid line description or quantity.");
    const unitKobo = kobo(line.unitKobo);
    total += BigInt(unitKobo) * BigInt(line.quantity);
    if (total > BigInt(MAX_KOBO)) throw new TypeError("Total exceeds the supported range.");
    return { description, quantity: line.quantity, unitKobo };
  });
  if (total <= 0n) throw new TypeError("Total must be positive.");
  return { lines: clean, totalKobo: Number(total) };
}
export function formatKobo(value) {
  kobo(value, { signed: true });
  const amount = BigInt(value), abs = amount < 0n ? -amount : amount;
  return `${amount < 0n ? "−" : ""}₦${(abs / 100n).toLocaleString("en-NG")}.${String(abs % 100n).padStart(2, "0")}`;
}
