import { parseNaira } from "./money.mjs";
/** Deliberately narrow grammar. A draft always requires confirmation. */
export function parseInvoice(text) {
  if (typeof text !== "string" || text.length > 600) return { ok: false, error: "Use a short invoice instruction." };
  const match = /^\s*(invoice|quote)\s+(.{1,100}?)\s+(₦\s*|NGN\s+)([\d,]+(?:\.\d{1,2})?)\s+for\s+(.{1,240}?)\s*$/i.exec(text);
  if (!match) return { ok: false, error: "Example: Invoice Tunde ₦25,000 for website fix" };
  try {
    const amountKobo = parseNaira(match[4]);
    if (!amountKobo) throw new Error("Amount must be positive.");
    return { ok: true, needsConfirmation: true, kind: match[1].toLowerCase(), customer: match[2].trim(), currency: "NGN", lines: [{ description: match[5].trim(), quantity: 1, unitKobo: amountKobo }], totalKobo: amountKobo };
  } catch (error) { return { ok: false, error: error.message }; }
}
