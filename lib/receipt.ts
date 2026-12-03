// Turning the AI's reading of a receipt into a bill draft. Pure functions, no network.
// The AI reads; this code checks the numbers. The person always reviews before saving.

import { z } from "zod";
import type { Currency } from "./types";

const money = z.coerce.number().min(-100000).max(1000000);
const optMoney = money.nullish();

/** What we ask the vision model to return (amounts in normal units, e.g. 12.50). */
export const ReceiptAI = z.object({
  merchant: z.string().max(80).nullish(),
  currency: z.string().max(5).nullish(),
  items: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        qty: z.coerce.number().int().min(1).max(999).nullish(),
        lineTotal: money,
      })
    )
    .max(80),
  subtotal: optMoney,
  serviceCharge: optMoney,
  tax: optMoney, // SST / GST / VAT
  discount: optMoney, // positive number = money off
  rounding: optMoney,
  total: money,
});
export type ReceiptAI = z.infer<typeof ReceiptAI>;

export interface ReceiptDraft {
  title: string;
  currency: Currency;
  items: { name: string; qty: number; lineCents: number }[];
  charges: { serviceCents: number; taxCents: number; roundingCents: number; otherCents: number };
  totalCents: number; // what the receipt says
  warnings: string[];
}

const KNOWN: Currency[] = ["MYR", "SGD", "THB", "JPY"];
const CURRENCY_HINTS: Record<string, Currency> = { RM: "MYR", MYR: "MYR", "S$": "SGD", SGD: "SGD", "฿": "THB", THB: "THB", "¥": "JPY", JPY: "JPY", YEN: "JPY" };

const cents = (n: number | null | undefined) => Math.round((n ?? 0) * 100);

export function toDraft(ai: ReceiptAI, fallbackCurrency: Currency): ReceiptDraft {
  const warnings: string[] = [];
  const code = (ai.currency ?? "").toUpperCase().trim();
  const currency = CURRENCY_HINTS[code] ?? (KNOWN.includes(code as Currency) ? (code as Currency) : fallbackCurrency);

  const items = ai.items
    .map((it) => ({ name: it.name.trim().slice(0, 80), qty: it.qty ?? 1, lineCents: cents(it.lineTotal) }))
    .filter((it) => it.name && it.lineCents !== 0);

  const charges = {
    serviceCents: cents(ai.serviceCharge),
    taxCents: cents(ai.tax),
    roundingCents: cents(ai.rounding),
    otherCents: cents(ai.discount) ? -Math.abs(cents(ai.discount)) : 0,
  };
  const totalCents = cents(ai.total);
  const itemsCents = items.reduce((a, i) => a + i.lineCents, 0);

  if (!items.length) warnings.push("No items were found. Please type them in.");
  if (ai.subtotal != null && Math.abs(cents(ai.subtotal) - itemsCents) > 1) {
    warnings.push(
      `The items add up to ${(itemsCents / 100).toFixed(2)}, but the receipt's subtotal is ${ai.subtotal.toFixed(2)}. An item may be missing or misread.`
    );
  }
  const computed = itemsCents + charges.serviceCents + charges.taxCents + charges.roundingCents + charges.otherCents;
  if (Math.abs(computed - totalCents) > 1) {
    warnings.push(
      `Items + charges = ${(computed / 100).toFixed(2)}, but the total on the receipt is ${(totalCents / 100).toFixed(2)}. Please check.`
    );
  }
  return { title: (ai.merchant ?? "").trim().slice(0, 80) || "Receipt", currency, items, charges, totalCents, warnings };
}

export const RECEIPT_PROMPT = `You read photos of receipts (restaurants, mamak, cafes, GrabFood, shops) for a bill-splitting app.
Return ONLY valid JSON, no markdown:
{"merchant":string|null,"currency":"MYR"|"SGD"|"THB"|"JPY"|null,"items":[{"name":string,"qty":number,"lineTotal":number}],"subtotal":number|null,"serviceCharge":number|null,"tax":number|null,"discount":number|null,"rounding":number|null,"total":number}
Rules:
- One entry per printed line item. lineTotal is the amount printed for that line (qty × unit price), in normal units (12.50, not 1250).
- Keep item names short, as printed (you may fix obvious OCR typos).
- serviceCharge = service charge amount (often 10%). tax = SST/GST/VAT amount. discount = money off as a positive number.
- rounding = rounding adjustment (can be negative). total = the final amount to pay.
- Do not include payment lines (cash, change, card, e-wallet) as items.
- If you cannot read a number, make your best guess; never invent extra items.`;
